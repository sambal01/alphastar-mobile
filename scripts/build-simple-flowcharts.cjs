"use strict";
// Five manuscript overviews. Detailed workflows are summarized, not removed from the application.
const fs=require("node:fs"),path=require("node:path");
const {svg,drawio,check,placeLabel,route}=require("./build-landscape-flowcharts.cjs");
const ROOT=path.resolve(__dirname,".."),OUT=path.join(ROOT,"output","flowcharts-simple");
const pages=[];
function page(platform,slug,title,subtitle){const p={platform,slug,title,subtitle,section:slug.replace(`${platform}-`,""),nodes:[],edges:[],notes:[]};pages.push(p);return p;}
function node(p,id,text,cx,cy,type="process",width=300,height=100){
  const n={id,text,cx,cy,type,width,height,x:cx-width/2,y:cy-height/2};p.nodes.push(n);return n;
}
function anchor(p,id,side){
  const n=p.nodes.find(n=>n.id===id);if(!n)throw Error(`Unknown ${id}`);
  const slant=n.type==="input"?10:0;
  const ports={n:[n.cx,n.y],s:[n.cx,n.y+n.height],e:[n.x+n.width-slant,n.cy],w:[n.x+slant,n.cy]};
  for(let i=1;i<=4;i++)ports[`b${i}`]=[n.x+n.width*.2*i,n.y+n.height];
  return ports[side];
}
function edge(p,from,to,label="",opts={}){
  const sourcePort=opts.from||"s",targetPort=opts.to||"n";
  p.edges.push({from,to,label,sourcePort,targetPort,points:[anchor(p,from,sourcePort),...(opts.via||[]),anchor(p,to,targetPort)]});
}
function labels(p){const occupied=[];for(const e of p.edges.filter(e=>e.label))placeLabel(p,e,p.edges,occupied);}

// WEBSITE: retain public navigation, summarize bot and download detail on one sheet.
{
  const p=page("website","website-overview","Website - Public Access and Help","Clinic information, public guidance and the Android app link");
  const definitions=[
    ["start","Start",180,510,"terminal",80],
    ["open","Open website",490,510,"process",100],
    ["choose","Choose feature",800,510,"decision",160],
    ["info","Services / hours /\nFAQs + contacts",1110,220,"process",100],
    ["help","Rule-based\nHelp Bot",1110,510,"subprocess",100],
    ["download","Check official\nAndroid app link",1110,800,"subprocess",100],
    ["continue","Keep\nbrowsing?",1420,510,"decision",160],
    ["close","Leave website",1420,800,"process",100],
    ["end","End",1110,910,"terminal",80]
  ];
  for(const [id,text,x,y,type,height] of definitions)node(p,id,text,x,y,type,type==="decision"?260:240,height);
  p.edges=[["start","open",""],["open","choose",""],["choose","info","Information"],["choose","help","Help"],["choose","download","App"],["info","continue",""],["help","continue",""],["download","continue",""],["continue","choose","Yes"],["continue","close","No"],["close","end",""]].map(([from,to,label])=>({from,to,label}));
  route(p);p.slug="website-public-overview";
  p.notes=["Public information includes clinic services, hours, FAQs, location and contact details.","Help Bot displays supported public guidance or fallback/contact information.","Download checks the configured official Android app link and displays unavailability when it is missing.","The website does not introduce patient login, private records or direct booking in this overview."];
}
// MOBILE ACCESS: retain failure gates while grouping security/registration detail.
{
  const p=page("mobile","mobile-access","Mobile - Access and Security","Patient accounts and required access checks");
  const definitions=[
    ["start","Start",180,220,"terminal",80],
    ["account","Have an\naccount?",490,220,"decision",160],
    ["register","Register patient\naccount",490,510,"subprocess",100],
    ["signin","Email / Google\nsign-in",800,220,"input",100],
    ["allowed","Account\nallowed?",1110,220,"decision",160],
    ["checks","Profile + PIN\nOptional 2FA",1420,220,"subprocess",100],
    ["passed","Checks\npassed?",1420,510,"decision",160],
    ["dashboard","Patient\ndashboard",1420,800,"subprocess",100],
    ["logout","Log out?",800,800,"decision",160],
    ["end","Signed out",490,800,"terminal",80],
    ["allowed-error","Show error",1110,510,"process",100],
    ["passed-error","Retry / recover",1110,800,"process",100]
  ];
  for(const [id,text,x,y,type,height] of definitions)node(p,id,text,x,y,type,type==="decision"?260:240,height);
  p.edges=[["start","account",""],["account","register","No"],["register","signin",""],["account","signin","Yes"],["signin","allowed",""],["allowed","allowed-error","No"],["allowed-error","signin",""],["allowed","checks","Yes"],["checks","passed",""],["passed","passed-error","No"],["passed-error","checks",""],["passed","dashboard","Yes"],["dashboard","logout",""],["logout","dashboard","No"],["logout","end","Yes"]].map(([from,to,label])=>({from,to,label}));
  route(p);p.slug="mobile-access-security";
  p.notes=["Email registration validates details, verifies email OTP, creates/confirms the account PIN, and returns to sign-in after success.","Google sign-in uses its own provider/profile-completion route rather than the email-signup OTP route.","The profile/PIN subprocess requires profile completion where needed, optional enrolled authenticator verification, then saved PIN setup/unlock. A failed gate cannot reach the dashboard.","Recovery is an abstracted verified subprocess; it does not bypass access checks."];
}

// Shared function overview: four balanced branches, a common actual result and a direct return loop.
function functionOverview(platform,slug,title,subtitle,branches){
  const p=page(platform,slug,title,subtitle);
  p.mergeBus=true;
  node(p,"start",platform==="mobile"?"Patient dashboard":"Clinic workspace",800,160,"terminal",300,80);
  node(p,"choose","Choose function",800,280,"input",300,80);
  node(p,"result","Show actual result /\nupdated view",800,770,"process",320,80);
  node(p,"again","Another task?",800,890,"decision",260,110);
  node(p,"end","Back to workspace",1400,890,"terminal",280,80);
  edge(p,"start","choose");
  const columns=[200,600,1000,1400];
  for(const [i,b] of branches.entries()){
    const cx=columns[i],busY=i===0||i===3?345:365;
    node(p,b.id,b.title,cx,440,b.type||"process",300,100);
    node(p,`${b.id}-task`,b.action,cx,610,"subprocess",300,100);
    edge(p,"choose",b.id,b.label,{from:`b${i+1}`,via:[[650+60*(i+1),busY],[cx,busY]]});
    edge(p,b.id,`${b.id}-task`);
    edge(p,`${b.id}-task`,"result","",{via:[[cx,700],[800,700]]});
  }
  edge(p,"result","again");
  edge(p,"again","choose","Yes",{from:"w",to:"w",via:[[20,890],[20,280]]});
  edge(p,"again","end","No",{from:"e",to:"w"});
  labels(p);return p;
}
{
  const p=functionOverview("mobile","mobile-patient-services","Mobile - Patient Services","Home-service appointments, SMPE records, profile, notices and help",[
    {id:"appointments",title:"Home-service\nappointments",action:"Book / manage\npermitted requests",label:"Home service"},
    {id:"smpe",title:"SMPE forms\nSubmit / view",action:"View review status /\nPDF after approval",label:"SMPE"},
    {id:"profile",title:"Profile + security",action:"Verify + save\npermitted changes",label:"Profile"},
    {id:"help",title:"Notifications +\nHelp Bot",action:"Read / ask / optional\nAgent Support",label:"Help / notices"}
  ]);
  p.nodes.find(n=>n.id==="end").text="Back to dashboard";
  p.notes=["A home-service request includes service, available slot, contact and visit-address details. Validate and save before reporting success; a new request is pending clinic confirmation.","Appointment history/status, allowed cancellation and allowed reschedule are grouped in the appointment subprocess. Confirmed visits are rescheduled by clinic staff.","SMPE submission validates patient sections and preserves failed drafts; review and approval belong to clinic staff. An approved form can be printed/saved as PDF.","Only allowed and verified profile/security edits are saved; cancel does not save a draft.","Notifications support reading/read state and supported linked items. Help is rule-based guidance with optional Tawk.to agent support; availability is not promised.","A failed save shows the actual failure and allows the relevant retry; it never reports success. No mobile live queue or clinic-visit booking is added."];
}
{
  const p=functionOverview("desktop","desktop-clinic-operations","Desktop - Clinic Operations","Admin and Staff functions, limited by assigned permissions",[
    {id:"appointments",title:"Home-service\nrequests",action:"Confirm / update\npermitted requests",label:"Home service"},
    {id:"queue",title:"In-clinic queues",action:"Register / call /\ncomplete or cancel",label:"Queue"},
    {id:"smpe",title:"Patient +\nSMPE records",action:"Save vitals / review\n+ approve latest form",label:"SMPE"},
    {id:"inventory",title:"Medicine inventory",action:"Validate + save\npermitted stock edits",label:"Inventory"}
  ]);
  p.notes=["This sheet starts after authorized clinic access; authentication and administration are on the separate access/administration sheet.","Home-service requests are managed independently of in-clinic queue tickets. Clinic decisions depend on the current request status.","Queue registration validates patient/service details. Calling/starting, ordered service completion, confirmation before cancellation, ticket history and Now Serving display updates are grouped in the queue subprocess.","The patient/SMPE subprocess includes permitted contact changes, latest-revision retrieval, valid vital-sign save and acknowledged review/approval. Patient-entered form answers remain read-only.","Staff can record permitted stock movements; medicine-detail changes are Admin-only. Successful changes update quantities/history and low-stock/expiry information.","All subprocesses show real validation/save results. Failed or conflicting changes return to their relevant task rather than showing completion."];
}
// DESKTOP ACCESS / ADMINISTRATION: one role-filtered menu, no fictional staff Admin privileges.
{
  const p=page("desktop","desktop-access-administration","Desktop - Access and Administration","Staff: own profile | Admin: account controls, slots, reports and logs");
  p.mergeBus=true;
  node(p,"start","Start",180,200,"terminal",240,80);
  node(p,"credentials","Enter clinic\ncredentials",490,200,"input",240,100);
  node(p,"verify","Check account\n+ saved PIN",800,200,"subprocess",240,100);
  node(p,"allowed","Access allowed?",1110,200,"decision",260,160);
  node(p,"workspace","Role-based\nworkspace",1420,200,"process",240,100);
  node(p,"error","Show error /\nverified recovery",1110,370,"process",240,80);
  node(p,"choose","Choose allowed\nfunction",800,450,"input",300,80);
  node(p,"result","Show actual result",800,770,"process",320,80);
  node(p,"logout","Log out?",800,890,"decision",260,110);
  node(p,"end","End session",1420,890,"terminal",240,80);
  edge(p,"start","credentials","",{from:"e",to:"w"});
  edge(p,"credentials","verify","",{from:"e",to:"w"});
  edge(p,"verify","allowed","",{from:"e",to:"w"});
  edge(p,"allowed","workspace","Yes",{from:"e",to:"w"});
  edge(p,"allowed","error","No");
  edge(p,"error","credentials","",{from:"w",to:"s",via:[[490,370]]});
  edge(p,"workspace","choose","",{from:"s",to:"e",via:[[1420,450]]});
  const tasks=[
    {id:"profile",title:"Own profile /\nrole-limited accounts",label:"Accounts",cx:200},
    {id:"admin",title:"Admin: clinic accounts\n+ home-service slots",label:"Admin setup",cx:600},
    {id:"reports",title:"Admin: reports /\nSystem Logs + exports",label:"Reports / logs",cx:1000},
    {id:"notices",title:"Notifications\nRead / mark read",label:"Notices",cx:1400}
  ];
  for(const [i,t] of tasks.entries()){
    const busY=i===0||i===3?515:535;
    node(p,t.id,t.title,t.cx,620,"subprocess",300,100);
    edge(p,"choose",t.id,t.label,{from:`b${i+1}`,via:[[650+60*(i+1),busY],[t.cx,busY]]});
    edge(p,t.id,"result","",{via:[[t.cx,700],[800,700]]});
  }
  edge(p,"result","logout");
  edge(p,"logout","choose","No",{from:"w",to:"w",via:[[20,890],[20,450]]});
  edge(p,"logout","end","Yes",{from:"e",to:"w"});
  labels(p);
  p.notes=["Clinic access requires an active permitted Admin/Staff account and successful PIN setup/verification. A Doctor account type can use the Staff role. A failed check never reaches the workspace.","The role-based workspace also provides the clinic functions shown on the clinic-operations sheet; this is not a separate database or a required sequential visit to both figures.","Staff can edit their own profile; patient account access is read-only. Admin-only clinic/patient account controls, clinic account creation/verification and home-service slot/capacity configuration are grouped in authorized subprocesses.","Password/PIN verification is followed by final Save Changes; cancel discards the staged account draft.","Daily/weekly/monthly reports and PDF/Excel exports are calculated outputs. Reports and System Logs are Admin-only; canceling a save dialog creates no export file.","Notification changes are limited to supported read-state actions. All tasks report actual successful or failed outcomes."];
}

fs.mkdirSync(OUT,{recursive:true});
const manifest={width:1600,height:1000,scale:3,orientation:"landscape",compact:true,numberedConnectors:false,platforms:[],geometryIssues:[]};
for(const platform of ["website","mobile","desktop"]){
  const group=pages.filter(p=>p.platform===platform),folder=path.join(OUT,platform);fs.mkdirSync(folder,{recursive:true});
  const entries=group.map((p,i)=>{
    manifest.geometryIssues.push(...check(p).map(s=>`${p.slug}: ${s}`));
    if(p.nodes.some(n=>n.type==="connector"||/^\d+$/.test(n.text)))throw Error("Numbered connectors are not allowed");
    const filename=path.join(folder,`${p.slug}-simple.svg`);
    let vector=svg(p,i,group.length).replace(/<text x="800" y="978"[^>]*>[^<]*<\/text>/,`<text x="800" y="978" text-anchor="middle" font-size="19">Alphastar Clinic | ${platform} | Double-sided boxes summarize detailed steps</text>`);
    if(p.mergeBus)vector=vector.replace(/<polyline class="line-halo"[^>]*\/>/g,"");
    fs.writeFileSync(filename,vector);
    return {...p,svg:path.relative(ROOT,filename),png:path.relative(ROOT,filename.replace(/\.svg$/,".png"))};
  });
  fs.writeFileSync(path.join(OUT,`alphastar-${platform}-simple.drawio`),drawio(group));
  fs.writeFileSync(path.join(OUT,`alphastar-${platform}-simple.html`),`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Alphastar ${platform} - simple flowcharts</title><style>@page{size:A4 landscape;margin:8mm}html,body{margin:0;background:white}.sheet{break-after:page}.sheet:last-child{break-after:auto}svg{width:100%;height:auto;display:block}</style></head><body>${entries.map(p=>`<section class="sheet">${fs.readFileSync(path.join(ROOT,p.svg),"utf8")}</section>`).join("")}</body></html>`);
  manifest.platforms.push({platform,pages:entries});
}
fs.writeFileSync(path.join(OUT,"manifest.json"),JSON.stringify(manifest,null,2));
console.log(JSON.stringify({sheets:manifest.platforms.map(g=>({platform:g.platform,count:g.pages.length})),geometryIssues:manifest.geometryIssues},null,2));
if(manifest.geometryIssues.length)process.exitCode=1;
