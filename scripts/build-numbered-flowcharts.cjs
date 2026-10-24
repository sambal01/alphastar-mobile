"use strict";
// Document-only on-page continuation circles. Existing versions remain unchanged.
const fs=require("node:fs"),path=require("node:path");
const {svg,drawio,check,placeLabel,rectOverlap,segmentHits,clean}=require("./build-landscape-flowcharts.cjs");
const ROOT=path.resolve(__dirname,".."),OUT=path.join(ROOT,"output","flowcharts-landscape-numbered");
const source=JSON.parse(fs.readFileSync(path.join(ROOT,"output","flowcharts-landscape","manifest.json"),"utf8"));
const selections={
  "website-overview":[["continue","choose"]],
  "website-help":[["more","question"]],
  "mobile-access":[["allowed-error","signin"],["passed-error","checks"],["logout","dashboard"]],
  "mobile-registration":[["valid-error","details"],["verified-error","otp"],["saved-error","pin"]],
  "mobile-home-service":[["saved-error","details"]],
  "mobile-schedule":[["allowed-error","view"],["confirm","view"]],
  "mobile-smpe":[["saved","answers"],["pdf","endview"],["status","endview"]],
  "mobile-help-notices":[["agent","end"]],
  "desktop-access":[["allowed-error","signin"],["passed-error","pin"],["logout","role"]],
  "desktop-home-service":[["confirm","list"],["saved-error","list"]],
  "desktop-queue":[["saved-error","entry"],["more","call"],["cancelled","end"]],
  "desktop-smpe":[["saved-error","latest"]],
  "desktop-inventory":[["valid-error","change"],["saved-error","view"],["confirm","view"]],
  "desktop-accounts":[["saved-error","view"],["security","draft"]],
  "desktop-reports":[["export","viewonly"]]
};
const radius=23;
const length=(a,b)=>Math.abs(b[0]-a[0])+Math.abs(b[1]-a[1]);
const side=(dx,dy)=>dx>0?"e":dx<0?"w":dy>0?"s":"n";
const opposite={e:"w",w:"e",s:"n",n:"s"};
function localCircle(p,e,fromStart,existing) {
  const n=p.nodes.find(n=>n.id===(fromStart?e.from:e.to));
  const anchors=[
    {name:"n",x:n.cx,y:n.y,dx:0,dy:-1},{name:"s",x:n.cx,y:n.y+n.height,dx:0,dy:1},
    {name:"w",x:n.x,y:n.cy,dx:-1,dy:0},{name:"e",x:n.x+n.width,y:n.cy,dx:1,dy:0},
    ...[-1,1].flatMap(sign=>[
      {name:sign<0?"nl":"nr",x:n.cx+sign*n.width/4,y:n.y,dx:0,dy:-1},
      {name:sign<0?"sl":"sr",x:n.cx+sign*n.width/4,y:n.y+n.height,dx:0,dy:1}
    ])
  ];
  for(const anchor of anchors){
    if(n.type==="decision"&&["nl","nr","sl","sr"].includes(anchor.name)){
      anchor.y=n.cy+(anchor.dy*n.height/4);anchor.name=`d${anchor.name}`;
    }
    if(p.edges.some(edge=>edge.from===n.id&&edge.sourcePort===anchor.name||edge.to===n.id&&edge.targetPort===anchor.name))continue;
    for(const distance of [80,100,120,150]){
      const cx=anchor.x+anchor.dx*distance,cy=anchor.y+anchor.dy*distance;
      const node={x:cx-radius,y:cy-radius,width:radius*2,height:radius*2,cx,cy,type:"connector"};
      if(node.x<16||node.x+node.width>1584||node.y<130||node.y+node.height>945)continue;
      if(p.nodes.some(other=>rectOverlap(node,other,14))||existing.some(other=>rectOverlap(node,other,20)))continue;
      const a=[anchor.x,anchor.y],b=[cx-anchor.dx*radius,cy-anchor.dy*radius];
      if(p.edges.some(other=>other.points.slice(1).some((v,j)=>segmentHits(other.points[j],v,node,7))))continue;
      if(p.edges.some(other=>other.labelBox&&(rectOverlap(node,other.labelBox,8)||segmentHits(a,b,other.labelBox,4))))continue;
      if(p.nodes.some(other=>other.id!==n.id&&segmentHits(a,b,other,7)))continue;
      if(p.edges.some(other=>other.points.slice(1).some((v,j)=>{const c=other.points[j],d=v;return a[0]===b[0]&&c[0]===d[0]&&a[0]===c[0]&&Math.min(Math.max(a[1],b[1]),Math.max(c[1],d[1]))>Math.max(Math.min(a[1],b[1]),Math.min(c[1],d[1]))||a[1]===b[1]&&c[1]===d[1]&&a[1]===c[1]&&Math.min(Math.max(a[0],b[0]),Math.max(c[0],d[0]))>Math.max(Math.min(a[0],b[0]),Math.min(c[0],d[0]));})))continue;
      return {node,points:fromStart?[a,b]:[b,a],port:opposite[side(anchor.dx,anchor.dy)],shapePort:anchor.name,distance};
    }
  }
  throw Error(`${p.slug}: no local connector space for ${e.from}->${e.to}`);
}
function circle(p,e,fromStart,existing) {
  const points=fromStart?e.points:[...e.points].reverse();
  let traveled=0;const candidates=[];
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],len=length(a,b),dx=Math.sign(b[0]-a[0]),dy=Math.sign(b[1]-a[1]);
    for(let d=radius+4;d<len-radius-3;d+=10){
      const total=traveled+d;if(total<75||total>600)continue;
      const cx=a[0]+dx*d,cy=a[1]+dy*d;
      const node={x:cx-radius,y:cy-radius,width:radius*2,height:radius*2,cx,cy,type:"connector"};
      if(node.x<16||node.x+node.width>1584||node.y<130||node.y+node.height>945)continue;
      if(p.nodes.some(n=>rectOverlap(node,n,14))||existing.some(n=>rectOverlap(node,n,20)))continue;
      if(p.edges.some(other=>other.points.slice(1).some((v,j)=>segmentHits(other.points[j],v,node,7))))continue;
      if(p.edges.some(other=>other.labelBox&&rectOverlap(node,other.labelBox,8)))continue;
      const boundary=[cx-dx*radius,cy-dy*radius];
      const route=clean([...points.slice(0,i),boundary]);
      candidates.push({node,points:fromStart?route:route.reverse(),port:fromStart?opposite[side(dx,dy)]:opposite[side(dx,dy)],distance:total});
    }
    traveled+=len;
  }
  candidates.sort((a,b)=>a.distance-b.distance);
  if(!candidates.length)return localCircle(p,e,fromStart,existing);
  try {
    const local=localCircle(p,e,fromStart,existing);
    if(local.distance<candidates[0].distance-20)return local;
  } catch { /* The established routed path remains valid when local space is full. */ }
  return candidates[0];
}
function addConnectors(p) {
  const selected=(selections[p.slug]||[]).map(([from,to])=>{
    const e=p.edges.find(e=>e.from===from&&e.to===to);if(!e)throw Error(`Missing edge ${p.slug}/${from}/${to}`);
    return structuredClone(e);
  });
  p.originalEdges=p.edges.map(e=>({from:e.from,to:e.to,label:e.label}));
  p.edges=p.edges.filter(e=>!selected.some(a=>a.from===e.from&&a.to===e.to));
  p.connectorPairs=[];
  for(const [index,e] of selected.entries()){
    // The right page margin cannot contain a circle; use the free upper diamond side.
    if(p.slug==="website-overview"){
      e.points=[[1485,470],[1485,350],[800,350],[800,430]];
      e.sourcePort="ne";e.targetPort="n";
    }
    const number=String(index+1),out=circle(p,e,true,[]),incoming=circle(p,e,false,[out.node]);
    out.node.id=`continuation-${number}-out`;out.node.text=number;out.node.connectorRole="out";
    incoming.node.id=`continuation-${number}-in`;incoming.node.text=number;incoming.node.connectorRole="in";
    p.nodes.push(out.node,incoming.node);
    const first={from:e.from,to:out.node.id,label:e.label,sourcePort:out.shapePort||e.sourcePort,targetPort:out.port,points:out.points};
    const last={from:incoming.node.id,to:e.to,label:"",sourcePort:incoming.port,targetPort:incoming.shapePort||e.targetPort,points:incoming.points};
    p.edges.push(first,last);
    p.connectorPairs.push({number,from:e.from,to:e.to,label:e.label,out:out.node.id,in:incoming.node.id});
    if(first.label)placeLabel(p,first,p.edges,p.edges.filter(a=>a!==first&&a.labelBox).map(a=>a.labelBox));
  }
}
function semanticCheck(p) {
  const issues=[];
  for(const pair of p.connectorPairs){
    const nodes=p.nodes.filter(n=>n.type==="connector"&&n.text===pair.number);
    if(nodes.length!==2)issues.push(`Connector ${pair.number} is not paired`);
    if(p.edges.filter(e=>e.to===pair.out).length!==1||p.edges.some(e=>e.from===pair.out))issues.push(`Connector ${pair.number}: invalid incoming half`);
    if(p.edges.filter(e=>e.from===pair.in).length!==1||p.edges.some(e=>e.to===pair.in))issues.push(`Connector ${pair.number}: invalid outgoing half`);
  }
  const logical=p.edges.filter(e=>!p.nodes.find(n=>n.id===e.from)?.connectorRole&&!p.nodes.find(n=>n.id===e.to)?.connectorRole).map(e=>[e.from,e.to,e.label]);
  logical.push(...p.connectorPairs.map(e=>[e.from,e.to,e.label]));
  const sorted=a=>a.map(v=>JSON.stringify(v)).sort().join("\n");
  if(sorted(logical)!==sorted(p.originalEdges.map(e=>[e.from,e.to,e.label])))issues.push("Continuation paths alter the workflow");
  return issues;
}
const legend=p=>p.connectorPairs.length?"Same number = continue at its matching circle on this sheet. Arrows show direction.":"Short paths connect directly; continuation circles are not needed on this sheet.";
function numberedSvg(p,i,total){
  const key=p.connectorPairs.length?"Matching numbers continue the same path on this sheet":"Short paths use direct arrows";
  return svg(p,i,total).replace(/<text x="800" y="978"[^>]*>[^<]*<\/text>/,`<text x="800" y="978" text-anchor="middle" font-size="19">Alphastar Clinic | ${p.platform} | Sheet ${i+1} of ${total} | ${key}</text>`);
}
fs.mkdirSync(OUT,{recursive:true});
const manifest={width:1600,height:1000,scale:3,orientation:"landscape",numberedConnectors:true,platforms:[],geometryIssues:[],connectorIssues:[]};
for(const group of source.platforms){
  const pages=structuredClone(group.pages);
  for(const p of pages){addConnectors(p);manifest.geometryIssues.push(...check(p).map(s=>`${p.slug}: ${s}`));manifest.connectorIssues.push(...semanticCheck(p).map(s=>`${p.slug}: ${s}`));}
  const folder=path.join(OUT,group.platform);fs.mkdirSync(folder,{recursive:true});
  for(const [i,p] of pages.entries()){
    const filename=path.join(folder,`${p.slug}-landscape-numbered.svg`);
    fs.writeFileSync(filename,numberedSvg(p,i,pages.length));
    p.svg=path.relative(ROOT,filename);p.png=path.relative(ROOT,filename.replace(/\.svg$/,".png"));
  }
  let index=0;
  const xml=drawio(pages).replace(/<\/root>/g,()=>{const p=pages[index++];return `<mxCell id="continuation-legend" value="${legend(p)}" style="text;html=0;align=center;fontFamily=Arial;fontSize=19;" vertex="1" parent="1"><mxGeometry x="20" y="964" width="1560" height="25" as="geometry"/></mxCell></root>`;});
  fs.writeFileSync(path.join(OUT,`alphastar-${group.platform}-landscape-numbered.drawio`),xml);
  const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Alphastar ${group.platform} - numbered connectors</title><style>@page{size:A4 landscape;margin:8mm}html,body{margin:0;background:white}.sheet{break-after:page}.sheet:last-child{break-after:auto}svg{display:block;width:100%;height:auto}</style></head><body>${pages.map((p,i)=>`<section class="sheet">${numberedSvg(p,i,pages.length)}</section>`).join("")}</body></html>`;
  fs.writeFileSync(path.join(OUT,`alphastar-${group.platform}-landscape-numbered.html`),html);
  manifest.platforms.push({platform:group.platform,pages});
}
fs.writeFileSync(path.join(OUT,"manifest.json"),JSON.stringify(manifest,null,2));
console.log(JSON.stringify({pages:manifest.platforms.reduce((n,g)=>n+g.pages.length,0),pairs:manifest.platforms.flatMap(g=>g.pages).reduce((n,p)=>n+p.connectorPairs.length,0),geometryIssues:manifest.geometryIssues,connectorIssues:manifest.connectorIssues},null,2));
if(manifest.geometryIssues.length||manifest.connectorIssues.length)process.exitCode=1;
