"use strict";
// Documentation-only, one portrait overview per platform. No application or patient data is loaded.
const fs=require("node:fs"),path=require("node:path");
const ROOT=path.resolve(__dirname,".."),OUT=path.join(ROOT,"output","flowcharts-portrait-one-page");
const W=1000,H=1500,pages=[];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
const ports={n:[.5,0],s:[.5,1],w:[0,.5],e:[1,.5],b1:[.2,1],b2:[.5,1],b3:[.8,1]};
function page(platform,title,subtitle){const p={platform,slug:`alphastar-${platform}-portrait`,title,subtitle,nodes:[],edges:[],notes:[]};pages.push(p);return p;}
function node(p,id,text,cx,cy,type="process",width=360,height=80){const a={id,text,cx,cy,type,width,height,x:cx-width/2,y:cy-height/2};p.nodes.push(a);return a;}
function anchor(p,id,side){const a=p.nodes.find(a=>a.id===id);if(!a)throw Error(`Unknown node ${id}`);const relative=ports[side],slant=a.type==="input"&&["e","w"].includes(side)?(side==="e"?-10:10):0;return[a.x+relative[0]*a.width+slant,a.y+relative[1]*a.height];}
function edge(p,from,to,label="",opts={}){const sourcePort=opts.from||"s",targetPort=opts.to||"n";p.edges.push({from,to,label,sourcePort,targetPort,points:[anchor(p,from,sourcePort),...(opts.via||[]),anchor(p,to,targetPort)],labelAt:opts.at});}
function segmentHits(a,b,r,pad=0){const x=r.x-pad,y=r.y-pad,w=r.width+pad*2,h=r.height+pad*2;return a[0]===b[0]?a[0]>x&&a[0]<x+w&&Math.max(a[1],b[1])>y&&Math.min(a[1],b[1])<y+h:a[1]>y&&a[1]<y+h&&Math.max(a[0],b[0])>x&&Math.min(a[0],b[0])<x+w;}
function overlap(a,b){return a.x<b.x+b.width+8&&a.x+a.width+8>b.x&&a.y<b.y+b.height+8&&a.y+a.height+8>b.y;}
function check(p){
  const issues=[];
  for(const a of p.nodes){
    if(a.x<30||a.x+a.width>970||a.y<88||a.y+a.height>1425)issues.push(`${a.id}: outside page margins`);
    if(a.type==="connector"||/^\d+$/.test(a.text))issues.push(`${a.id}: numbered connector`);
    for(const b of p.nodes)if(a.id<b.id&&overlap(a,b))issues.push(`${a.id} overlaps ${b.id}`);
    const exits=p.edges.filter(e=>e.from===a.id);
    if(a.type!=="terminal"&&!exits.length)issues.push(`${a.id}: missing output`);
    if(a.type==="decision"&&(exits.length!==2||exits.some(e=>!e.label)))issues.push(`${a.id}: incomplete decision`);
  }
  for(const e of p.edges){
    for(let i=1;i<e.points.length;i++){
      const a=e.points[i-1],b=e.points[i];
      if(a[0]!==b[0]&&a[1]!==b[1])issues.push(`${e.from}->${e.to}: diagonal connector`);
      for(const n of p.nodes)if(n.id!==e.from&&n.id!==e.to&&segmentHits(a,b,n))issues.push(`${e.from}->${e.to}: crosses ${n.id}`);
    }
    if(e.label&&!e.labelAt)issues.push(`${e.from}: missing label position`);
  }
  const start=p.nodes.find(n=>n.id==="start"),reachable=new Set([start.id]);let added=true;
  while(added){added=false;for(const e of p.edges)if(reachable.has(e.from)&&!reachable.has(e.to)){reachable.add(e.to);added=true;}}
  for(const n of p.nodes)if(!reachable.has(n.id))issues.push(`${n.id}: unreachable`);
  return issues;
}
function shape(n){
  const {x,y,width:w,height:h,type}=n;
  if(type==="terminal")return `<ellipse cx="${n.cx}" cy="${n.cy}" rx="${w/2}" ry="${h/2}"/>`;
  if(type==="decision")return `<polygon points="${n.cx},${y} ${x+w},${n.cy} ${n.cx},${y+h} ${x},${n.cy}"/>`;
  if(type==="input")return `<polygon points="${x+20},${y} ${x+w},${y} ${x+w-20},${y+h} ${x},${y+h}"/>`;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`+(type==="subprocess"?`<path d="M${x+13} ${y}V${y+h}M${x+w-13} ${y}V${y+h}"/>`:"");
}
function svg(p){
  const edges=p.edges.map(e=>`<polyline points="${e.points.map(v=>v.join(",")).join(" ")}" marker-end="url(#arrow)"/>`).join("");
  const nodes=p.nodes.map(n=>{const lines=n.text.split("\n"),lineH=31,top=n.cy-(lines.length-1)*lineH/2;return `<g class="node" data-kind="${n.type}">${shape(n)}<text data-node="${n.id}" text-anchor="middle" dominant-baseline="central" font-size="${n.type==="decision"?25:26}">${lines.map((s,i)=>`<tspan x="${n.cx}" y="${top+i*lineH}">${esc(s)}</tspan>`).join("")}</text></g>`;}).join("");
  const labels=p.edges.filter(e=>e.label).map(e=>`<text class="flow-label" x="${e.labelAt[0]}" y="${e.labelAt[1]}" text-anchor="middle" dominant-baseline="central">${esc(e.label)}</text>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="title"><title id="title">${esc(p.title)}</title><defs><marker id="arrow" markerWidth="11" markerHeight="10" refX="9" refY="5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0L9 5L0 10Z" fill="#111"/></marker></defs><style>text{font-family:Arial,Helvetica,sans-serif;fill:#111}.node{fill:white;stroke:#111;stroke-width:2}.node text{stroke:none}.edges{fill:none;stroke:#111;stroke-width:2;stroke-linejoin:round}.flow-label{font-size:24px}</style><rect width="1000" height="1500" fill="#fff"/><text x="500" y="43" text-anchor="middle" font-size="33" font-weight="600">${esc(p.title)}</text><text x="500" y="75" text-anchor="middle" font-size="21">${esc(p.subtitle)}</text><g class="edges">${edges}</g>${nodes}${labels}<text x="500" y="1465" text-anchor="middle" font-size="20">Double-sided boxes summarize detailed steps</text></svg>`;
}
function drawio(p){
  const styles={terminal:"ellipse;",process:"rounded=0;",subprocess:"shape=process;",input:"shape=parallelogram;",decision:"rhombus;"};
  return `<?xml version="1.0" encoding="UTF-8"?><mxfile host="app.diagrams.net" type="device"><diagram id="${p.slug}" name="${esc(p.title)}"><mxGraphModel page="1" pageScale="1" pageWidth="1000" pageHeight="1500" grid="1" gridSize="10"><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="title" value="${esc(p.title)}" style="text;html=0;fontFamily=Arial;fontSize=33;fontStyle=1;align=center;" vertex="1" parent="1"><mxGeometry x="20" y="12" width="960" height="42" as="geometry"/></mxCell><mxCell id="subtitle" value="${esc(p.subtitle)}" style="text;html=0;fontFamily=Arial;fontSize=21;align=center;" vertex="1" parent="1"><mxGeometry x="20" y="57" width="960" height="30" as="geometry"/></mxCell>${p.nodes.map(n=>`<mxCell id="${n.id}" value="${esc(n.text)}" style="${styles[n.type]}whiteSpace=wrap;html=0;fontFamily=Arial;fontSize=${n.type==="decision"?25:26};fillColor=#ffffff;strokeColor=#111111;fontColor=#111111;strokeWidth=2;" vertex="1" parent="1"><mxGeometry x="${n.x}" y="${n.y}" width="${n.width}" height="${n.height}" as="geometry"/></mxCell>`).join("")}${p.edges.map((e,i)=>`<mxCell id="edge-${i}" edge="1" parent="1" source="${e.from}" target="${e.to}" style="edgeStyle=none;rounded=0;html=0;endArrow=block;endFill=1;strokeColor=#111111;strokeWidth=2;exitX=${ports[e.sourcePort][0]};exitY=${ports[e.sourcePort][1]};entryX=${ports[e.targetPort][0]};entryY=${ports[e.targetPort][1]};"><mxGeometry relative="1" as="geometry"><Array as="points">${e.points.slice(1,-1).map(v=>`<mxPoint x="${v[0]}" y="${v[1]}"/>`).join("")}</Array></mxGeometry></mxCell>`+(e.label?`<mxCell id="edge-label-${i}" value="${esc(e.label)}" vertex="1" parent="1" style="text;html=0;align=center;fontFamily=Arial;fontSize=24;"><mxGeometry x="${e.labelAt[0]-35}" y="${e.labelAt[1]-16}" width="70" height="32" as="geometry"/></mxCell>`:"")).join("")}<mxCell id="legend" value="Double-sided boxes summarize detailed steps" vertex="1" parent="1" style="text;html=0;align=center;fontFamily=Arial;fontSize=20;"><mxGeometry x="20" y="1445" width="960" height="32" as="geometry"/></mxCell></root></mxGraphModel></diagram></mxfile>`;
}

// Public website: a single information/help/download selection, not a patient portal.
{
  const p=page("website","Alpha Star Website Flowchart","Public information, help and app download");
  node(p,"start","Start",500,140,"terminal",240,70);
  node(p,"open","Open website",500,280,"process",330,80);
  node(p,"choose","Choose feature",500,440,"input",360,80);
  node(p,"info","Clinic information\nServices / hours\nFAQs / contacts",200,700,"subprocess",250,150);
  node(p,"help","Help Bot\nRule-based replies\nor fallback",500,700,"subprocess",250,150);
  node(p,"download","App download\nCheck official\nAndroid link",800,700,"subprocess",250,150);
  node(p,"result","Show information /\nactual outcome",500,940,"process",360,90);
  node(p,"again","Keep browsing?",500,1120,"decision",320,130);
  node(p,"end","Leave website",500,1320,"terminal",330,90);
  edge(p,"start","open");edge(p,"open","choose");
  edge(p,"choose","info","",{from:"b1",via:[[392,550],[200,550]]});
  edge(p,"choose","help","",{from:"b2"});
  edge(p,"choose","download","",{from:"b3",via:[[608,550],[800,550]]});
  for(const id of ["info","help","download"]){const n=p.nodes.find(n=>n.id===id);edge(p,id,"result","",{via:[[n.cx,840],[500,840]]});}
  edge(p,"result","again");
  edge(p,"again","choose","Yes",{from:"w",to:"w",via:[[40,1120],[40,440]],at:[285,1090]});
  edge(p,"again","end","No",{at:[530,1230]});
  p.notes=["The website provides public clinic information, rule-based guidance/fallback and the configured official Android app link.","The download subprocess checks availability; it does not claim successful installation or account creation.","No patient login, private records, appointment booking or persistent chat store is invented."];
}

function accountOverview(platform,modules){
  const mobile=platform==="mobile",p=page(platform,`Alpha Star ${mobile?"Mobile":"Desktop"} Flowchart`,mobile?"Patient access and clinic-service functions":"Admin and Staff access and permitted clinic functions");
  node(p,"start",mobile?"Open mobile app":"Open desktop app",500,125,"terminal",340,60);
  node(p,"access",mobile?"Sign in / register\nEmail or Google":"Clinic sign-in\nAdmin / Staff",500,230,"subprocess",360,80);
  node(p,"security",mobile?"Profile + PIN checks\n2FA if enabled":"Verify account + PIN\nApply assigned role",500,350,"subprocess",360,80);
  node(p,"allowed","Access allowed?",500,470,"decision",300,110);
  node(p,"error","Show error /\nverified recovery",810,470,"process",250,80);
  node(p,"choose",mobile?"Patient dashboard\nChoose one function":"Clinic workspace\nChoose allowed function",500,610,"input",360,76);
  node(p,"result","Show actual result /\nupdated view",500,1240,"process",360,76);
  node(p,"logout","Log out?",500,1370,"decision",300,100);
  node(p,"end","End session",800,1370,"terminal",250,70);
  edge(p,"start","access");edge(p,"access","security");edge(p,"security","allowed");
  edge(p,"allowed","error","No",{from:"e",to:"w",at:[668,408]});
  edge(p,"error","access","",{from:"n",to:"e",via:[[810,230]]});
  edge(p,"allowed","choose","Yes",{at:[535,550]});
  const rows=mobile?[750,920,1090]:[740,870,1000,1130];
  for(const [i,m] of modules.entries()){
    const left=i%2===0,cx=left?265:735,cy=rows[Math.floor(i/2)];
    node(p,m.id,m.text,cx,cy,"subprocess",350,mobile?120:104);
    // Outer rails offer alternatives; inner rails merge completed task outcomes.
    edge(p,"choose",m.id,"",{from:"s",to:left?"w":"e",via:[[500,670],[left?50:950,670],[left?50:950,cy]]});
    edge(p,m.id,"result","",{from:left?"e":"w",to:"n",via:[[left?470:530,cy],[left?470:530,1190],[500,1190]]});
  }
  edge(p,"result","logout");
  edge(p,"logout","end","Yes",{from:"e",to:"w",at:[665,1310]});
  edge(p,"logout","choose","No",{from:"w",to:"w",via:[[20,1370],[20,610]],at:[285,1340]});
  return p;
}
{
  const p=accountOverview("mobile",[
    {id:"appointments",text:"Home-service requests\nBook / manage\nPending confirmation"},
    {id:"smpe",text:"SMPE records\nSubmit / view\nPDF if approved"},
    {id:"profile",text:"Profile + security\nVerified changes"},
    {id:"notices",text:"Notifications\nRead / mark read"},
    {id:"help",text:"Rule-based Help Bot\nAsk / view guidance"},
    {id:"agent",text:"Agent Support\nOptional Tawk.to"}
  ]);
  p.notes=["Registration is summarized inside the access subprocess. Email signup validates details, verifies email OTP and enrolls the matched PIN; Google uses its own provider/profile route. Required access gates cannot be bypassed.","Profile completion and account PIN setup/unlock are required where applicable. Authenticator verification is required only when enabled. Recovery is a verified subprocess, not automatic access.","Home-service requests include service/slot, contact and visit-address validation, pending clinic confirmation, current status/history and permitted changes. Confirmed visits are rescheduled by clinic staff.","Patients submit/view their own SMPE forms; staff perform review/approval separately. PDF printing/saving is available after approval.","Profile/security saves require applicable verification and successful saving. Notifications support read state and supported linked items. Tawk.to staff support is optional; agent availability is not guaranteed.","All module arrows represent alternatives, not a sequence requiring every feature. Each subprocess handles its validation, cancellation, save failure and retry; the common result box shows the real outcome.","Mobile live queue tracking and clinic-visit booking are not added."];
}
{
  const p=accountOverview("desktop",[
    {id:"appointments",text:"Home-service requests\nConfirm / update"},
    {id:"queue",text:"In-clinic queues\nRegister / serve"},
    {id:"smpe",text:"Patient + SMPE\nVitals / review /\napproval"},
    {id:"inventory",text:"Medicine inventory\nStock / alerts"},
    {id:"accounts",text:"Profile + accounts\nRole-limited edits"},
    {id:"notices",text:"Notifications\nRead / mark read"},
    {id:"admin",text:"Admin: setup\nAccounts / slots"},
    {id:"reports",text:"Admin: reports\nLogs + exports"}
  ]);
  p.notes=["Access requires an active permitted clinic account and required PIN setup/verification. A Doctor account type may use the Staff role; no patient desktop login is invented.","Only allowed modules/actions are available under the assigned role. Staff can edit their own profile; patient-account access is read-only. Admin handles clinic/patient account controls and booking-slot/capacity setup.","Home-service decisions are separate from clinic queue registration. Queue subprocesses validate patient/service data and support calling/starting, ordered service completion, confirmed cancellation, queue history and Now Serving updates.","The patient/SMPE subprocess retrieves the latest form, permits allowed contact/vital-sign changes, saves valid vital signs before acknowledged review/approval and preserves review history. Patient-entered answers remain read-only.","Inventory covers permitted stock movements, saved quantities/history and low-stock/expiry status. Medicine metadata is Admin-only.","Account creation includes required email verification. Staged password/PIN changes still require final Save Changes; cancel discards the unsaved draft.","Admin reports are derived daily/weekly/monthly summaries and optional PDF/Excel output; System Logs and exports are Admin-only. Canceling a save dialog creates no export file.","Modules are alternatives, not sequential mandatory tasks. Subprocesses handle their own permission, confirmation, validation, failure and retry paths; the common result reports the actual outcome."];
}

fs.mkdirSync(OUT,{recursive:true});
const manifest={width:W,height:H,scale:3,orientation:"portrait",onePagePerPlatform:true,numberedConnectors:false,platforms:[],geometryIssues:[]};
for(const p of pages){
  manifest.geometryIssues.push(...check(p).map(s=>`${p.platform}: ${s}`));
  const folder=path.join(OUT,p.platform);fs.mkdirSync(folder,{recursive:true});
  const vector=svg(p),svgFile=path.join(folder,`${p.slug}.svg`);
  fs.writeFileSync(svgFile,vector);fs.writeFileSync(path.join(OUT,`${p.slug}.drawio`),drawio(p));
  fs.writeFileSync(path.join(OUT,`${p.slug}.html`),`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(p.title)}</title><style>@page{size:A4 portrait;margin:12mm}html,body{margin:0;background:white}svg{display:block;width:100%;height:auto;max-height:270mm}</style></head><body>${vector}</body></html>`);
  manifest.platforms.push({platform:p.platform,pages:[{...p,svg:path.relative(ROOT,svgFile),png:path.relative(ROOT,svgFile.replace(/\.svg$/,".png"))}]});
}
fs.writeFileSync(path.join(OUT,"manifest.json"),JSON.stringify(manifest,null,2));
console.log(JSON.stringify({portrait:true,pages:pages.length,geometryIssues:manifest.geometryIssues},null,2));
if(manifest.geometryIssues.length)process.exitCode=1;
