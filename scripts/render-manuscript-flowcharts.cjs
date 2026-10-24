"use strict";
// Run using the existing desktop Electron binary, not Node. All windows stay hidden.
if (!process.versions.electron) {
  const { spawn } = require("node:child_process");
  const renderEnv = { ...process.env };
  delete renderEnv.ELECTRON_RUN_AS_NODE;
  const renderer = spawn("C:/capstone/alphastar-desktop/node_modules/electron/dist/electron.exe", ["--no-error-dialogs", __filename, ...process.argv.slice(2)], { env: renderEnv, stdio: "inherit", windowsHide: true });
  renderer.on("error", error => { console.error(error); process.exitCode = 1; });
  renderer.on("exit", code => process.exit(code ?? 1));
  return;
}
const {app,BrowserWindow}=require("electron");
const fs=require("node:fs");
const path=require("node:path");
const ROOT=path.resolve(__dirname,"..");
const landscape=process.argv.includes("--landscape");
const numbered=process.argv.includes("--numbered-connectors");
const simple=process.argv.includes("--simple");
const onePage=process.argv.includes("--one-page-portrait");
const reference=process.argv.includes("--reference-portrait");
const OUT=path.join(ROOT,"output",reference?"flowcharts-reference-portrait":onePage?"flowcharts-portrait-one-page":simple?"flowcharts-simple":numbered?"flowcharts-landscape-numbered":landscape?"flowcharts-landscape":"flowcharts");
const manifest=JSON.parse(fs.readFileSync(path.join(OUT,"manifest.json"),"utf8"));
const renderProfile=path.join(ROOT,"tmp","pdfs",reference?"reference-portrait-renderer":onePage?"one-page-portrait-renderer":simple?"simple-flowchart-renderer":numbered?"numbered-flowchart-renderer":landscape?"landscape-flowchart-renderer":"flowchart-renderer");
fs.mkdirSync(renderProfile,{recursive:true});
app.setPath("userData",renderProfile);
app.setPath("sessionData",renderProfile);
app.disableHardwareAcceleration();
app.commandLine.appendSwitch("disable-gpu");
app.commandLine.appendSwitch("no-sandbox");
const issues=[];
app.whenReady().then(async()=>{
  const win=new BrowserWindow({show:false,width:800,height:1180,useContentSize:true,webPreferences:{offscreen:true,contextIsolation:true,nodeIntegration:false,sandbox:true}});
  for(const platform of manifest.platforms){
    if(platform.pdf){
    await win.loadFile(path.join(OUT,`alphastar-${platform.platform}-flowcharts.html`));
    await win.webContents.executeJavaScript("document.fonts.ready.then(()=>true)");
    const pdf=await win.webContents.printToPDF({printBackground:true,preferCSSPageSize:true,displayHeaderFooter:false,pageSize:"A4",margins:{top:0,bottom:0,left:0,right:0},generateTaggedPDF:true});
    fs.writeFileSync(path.join(ROOT,platform.pdf),pdf);
    }
    for(const page of platform.pages){
      win.setContentSize(manifest.width*3,manifest.height*3);
      const vector=fs.readFileSync(path.join(ROOT,page.svg),"utf8");
      await win.loadURL("data:text/html;charset=utf-8,"+encodeURIComponent(`<!doctype html><html><head><style>html,body{margin:0;width:100%;height:100%;background:white}svg{display:block;width:100%;height:100%}</style></head><body>${vector}</body></html>`));
      await win.webContents.executeJavaScript("document.fonts.ready.then(()=>true)");
      const textIssues=await win.webContents.executeJavaScript(`Array.from(document.querySelectorAll('[data-node]')).flatMap(t=>{
        const b=t.getBBox(),shape=t.parentElement.querySelector('rect,ellipse,polygon'),s=shape.getBBox(),kind=t.parentElement.dataset.kind;
        const mx=kind==='subprocess'?16:kind==='input'?17:7;
        let bad=b.x<s.x+mx||b.x+b.width>s.x+s.width-mx||b.y<s.y+5||b.y+b.height>s.y+s.height-5;
        if(kind==='decision'||kind==='terminal') for(const span of t.querySelectorAll('tspan')){const r=span.getBBox();for(const x of [r.x,r.x+r.width])for(const y of [r.y,r.y+r.height]){const dx=Math.abs(x-(s.x+s.width/2))/(s.width/2),dy=Math.abs(y-(s.y+s.height/2))/(s.height/2);if(kind==='decision'?dx+dy>0.97:dx*dx+dy*dy>0.97)bad=true;}}
        return bad?[{id:t.dataset.node,text:t.textContent,b:{x:b.x,y:b.y,w:b.width,h:b.height},s:{x:s.x,y:s.y,w:s.width,h:s.height}}]:[];
      })`);
      issues.push(...textIssues.map(v=>({page:page.slug,...v})));
      // Rasterize the complete vector explicitly; offscreen screenshots can capture
      // partially composited tiles at manuscript export resolutions.
      const raster=await win.webContents.executeJavaScript(`(async()=>{
        const vector=new XMLSerializer().serializeToString(document.querySelector('svg'));
        const url=URL.createObjectURL(new Blob([vector],{type:'image/svg+xml;charset=utf-8'}));
        try {
          const image=new Image();image.src=url;await image.decode();
          const canvas=document.createElement('canvas');canvas.width=${manifest.width*3};canvas.height=${manifest.height*3};
          const context=canvas.getContext('2d');context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
          context.drawImage(image,0,0,canvas.width,canvas.height);
          return canvas.toDataURL('image/png').split(',')[1];
        } finally {URL.revokeObjectURL(url);}
      })()`);
      fs.writeFileSync(path.join(ROOT,page.png),Buffer.from(raster,'base64'));
      if(page.jpg){
        const jpeg=await win.webContents.executeJavaScript(`(async()=>{
          const vector=new XMLSerializer().serializeToString(document.querySelector('svg'));
          const url=URL.createObjectURL(new Blob([vector],{type:'image/svg+xml;charset=utf-8'}));
          try{const image=new Image();image.src=url;await image.decode();const canvas=document.createElement('canvas');canvas.width=${manifest.width*3};canvas.height=${manifest.height*3};const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/jpeg',0.97).split(',')[1];}finally{URL.revokeObjectURL(url);}
        })()`);
        fs.writeFileSync(path.join(ROOT,page.jpg),Buffer.from(jpeg,'base64'));
      }
      console.log(JSON.stringify({page:page.slug,size:{width:manifest.width*3,height:manifest.height*3},textIssues:textIssues.length}));
    }
  }
  fs.writeFileSync(path.join(OUT,"render-checks.json"),JSON.stringify({textIssues:issues},null,2));
  for(const platform of manifest.platforms){
    const {pathToFileURL}=require('node:url');
    const thumbs=platform.pages.map(page=>`<img alt="${page.slug}" src="${pathToFileURL(path.join(ROOT,page.png)).href}"/>`).join('');
    const columns=reference||simple||onePage?Math.min(3,platform.pages.length):platform.pages.length<=3?3:4, rows=Math.ceil(platform.pages.length/columns);
    const thumbW=landscape?640:520,thumbH=reference||onePage?780:landscape?400:767;
    win.setContentSize(columns*thumbW,rows*thumbH);
    const contactHtml=path.join(OUT,`${platform.platform}-contact-sheet.html`);
    fs.writeFileSync(contactHtml,`<html><head><style>html,body{margin:0;background:white}.grid{display:grid;grid-template-columns:repeat(${columns},${thumbW}px)}img{width:${thumbW}px;height:${thumbH}px;object-fit:contain}</style></head><body><div class="grid">${thumbs}</div></body></html>`);
    await win.loadFile(contactHtml);
    await win.webContents.executeJavaScript('Promise.all(Array.from(document.images).map(i=>i.decode().catch(()=>{}))).then(()=>true)');
    const contact=await win.webContents.executeJavaScript(`(()=>{
      const canvas=document.createElement('canvas');canvas.width=${columns*thumbW};canvas.height=${rows*thumbH};
      const context=canvas.getContext('2d');context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
      Array.from(document.images).forEach((img,i)=>context.drawImage(img,(i%${columns})*${thumbW},Math.floor(i/${columns})*${thumbH},${thumbW},${thumbH}));
      return canvas.toDataURL('image/png').split(',')[1];
    })()`);
    fs.writeFileSync(path.join(OUT,`${platform.platform}-contact-sheet.png`),Buffer.from(contact,'base64'));
  }
  fs.writeFileSync(path.join(OUT,"render-checks.json"),JSON.stringify({textIssues:issues},null,2));
  console.log(JSON.stringify({done:true,pdfs:manifest.platforms.filter(p=>p.pdf).length,pngs:manifest.platforms.reduce((count,p)=>count+p.pages.length,0),textIssues:issues},null,2));
  win.destroy();app.exit(issues.length?1:0);
}).catch(error=>{console.error(String(error.message||error).split(" loading ")[0]);app.exit(1)});
