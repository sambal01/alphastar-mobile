"use strict";
// Re-layout documentation artifacts only. Never loads application or patient data.
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "output", "flowcharts-landscape");
const original = require.main === module ? JSON.parse(fs.readFileSync(path.join(ROOT, "output", "flowcharts", "manifest.json"), "utf8")) : null;
const W = 1600, H = 1000, STEP = 10, COLS = 161, ROWS = 101;
const xs = [180, 490, 800, 1110, 1420], ys = [220, 510, 800];
const esc = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&apos;"}[c]));

// Explicit layouts preserve the established workflow rather than rotating its text.
const layouts = {
  "website-overview": {start:[0,1],open:[1,1],choose:[2,1],info:[3,0],help:[3,1],download:[3,2],continue:[4,1],close:[4,2],end:[1110,910]},
  "website-help": {start:[0,1],question:[1,1],supported:[2,1],answer:[3,0],fallback:[3,2],more:[4,1],end:[4,2]},
  "website-download": {start:[0,1],link:[1,1],open:[2,0],missing:[2,2],end:[4,1]},
  "mobile-access": {start:[0,0],account:[1,0],register:[1,1],signin:[2,0],allowed:[3,0],checks:[4,0],passed:[4,1],dashboard:[4,2],logout:[2,2],end:[1,2],"allowed-error":[3,1],"passed-error":[3,2]},
  "mobile-registration": {start:[0,0],details:[1,0],valid:[2,0],send:[3,0],otp:[4,0],verified:[4,1],pin:[4,2],create:[3,2],saved:[2,2],end:[0,2],"valid-error":[2,1],"verified-error":[3,1],"saved-error":[1,1]},
  "mobile-home-service": {start:[0,0],select:[1,0],details:[2,0],review:[3,0],submit:[4,0],cancel:[4,1],save:[3,1],saved:[2,1],pending:[1,1],end:[0,1],"saved-error":[2,2]},
  "mobile-schedule": {start:[0,0],view:[1,0],change:[2,0],back:[2,1],action:[3,0],allowed:[4,0],confirm:[4,1],save:[3,1],result:[3,2],end:[2,2],"allowed-error":[4,2]},
  "mobile-smpe": {start:[0,1],task:[1,1],answers:[2,0],validate:[3,0],saved:[4,0],pending:[4,1],endnew:[4,2],view:[2,2],approved:[3,2],pdf:[3,1],status:[2,1],endview:[1,2]},
  "mobile-profile-security": {start:[0,1],choose:[1,1],profile:[2,0],security:[2,2],save:[3,0],verify:[3,2],result:[4,1],end:[4,2]},
  "mobile-help-notices": {start:[0,1],choose:[1,1],notice:[2,0],linked:[3,0],ask:[2,2],reply:[3,2],agent:[4,2],support:[4,1],end:[4,0]},
  "desktop-access": {start:[0,0],signin:[1,0],allowed:[2,0],pin:[3,0],passed:[4,0],role:[4,1],admin:[3,1],staff:[3,2],logout:[2,2],end:[1,2],"allowed-error":[2,1],"passed-error":[4,2]},
  "desktop-home-service": {start:[0,0],list:[1,0],select:[2,0],action:[3,0],confirm:[4,0],save:[4,1],saved:[3,1],status:[2,1],end:[1,1],"saved-error":[3,2]},
  "desktop-queue": {start:[0,0],entry:[1,0],add:[2,0],saved:[3,0],call:[4,0],cancel:[4,1],cancelled:[1,1],complete:[3,2],more:[2,2],finish:[1,2],end:[0,2],"saved-error":[3,1]},
  "desktop-smpe": {start:[0,0],view:[1,0],edit:[2,0],vitals:[3,0],latest:[4,0],review:[4,1],approve:[3,1],saved:[2,1],history:[1,1],end:[0,1],"saved-error":[2,2]},
  "desktop-inventory": {start:[0,0],view:[1,0],change:[2,0],valid:[3,0],confirm:[4,0],save:[4,2],saved:[3,2],refresh:[2,2],end:[1,2],"valid-error":[3,1],"saved-error":[2,1]},
  "desktop-accounts": {start:[0,0],view:[1,0],security:[2,0],verify:[3,0],draft:[4,0],savechoice:[4,1],cancel:[4,2],save:[3,1],saved:[2,1],end:[1,1],"saved-error":[2,2]},
  "desktop-reports": {start:[0,1],choose:[1,1],period:[2,0],logs:[2,2],generate:[3,0],logview:[3,2],preview:[4,1],export:[4,2],viewonly:[0,2],save:[3,1],end:[2,1]},
  "desktop-admin-controls": {start:[0,1],choose:[1,1],account:[2,0],slots:[2,2],create:[3,0],configure:[3,2],result:[4,1],end:[4,2]}
};
const labels = {
  "website-overview": {info:"View clinic\ninformation",continue:"Keep\nbrowsing?",close:"Leave website"},
  "website-help": {question:"Enter question\nor topic",supported:"Supported\ntopic?",more:"Ask\nanother?",end:"Back to website"},
  "website-download": {start:"Choose\nDownload App",link:"Official link\nready?",open:"Open official\napp link",missing:"Show download\nunavailable",end:"Back to website"},
  "mobile-access": {account:"Have an\naccount?",signin:"Email / Google\nsign-in",allowed:"Account\nallowed?",checks:"Profile + PIN\nOptional 2FA",passed:"Checks\npassed?",dashboard:"Patient\ndashboard",logout:"Log out?",end:"Signed out"},
  "mobile-registration": {start:"Create email\naccount",details:"Enter account\ndetails",valid:"Details\nvalid?",send:"Send email\nOTP",verified:"OTP\nverified?",pin:"Create +\nconfirm PIN",create:"Create account\n+ save PIN",saved:"Account\ncreated?",end:"Success\nBack to sign-in", "verified-error":"Retry /\nresend OTP", "saved-error":"Show error / retry"},
  "mobile-home-service": {start:"Open home\nservices",select:"Select service\n+ time slot",details:"Enter visit\ndetails",review:"Review request",submit:"Submit\nrequest?",cancel:"Back without\nsaving",save:"Validate +\nsave request",saved:"Request\nsaved?",pending:"Pending clinic\nconfirmation",end:"Back to\ndashboard"},
  "mobile-schedule": {start:"Open\nMy Schedule",view:"View own\nrequests",change:"Change a\nrequest?",back:"Back to\ndashboard",action:"Cancel / request\nreschedule",allowed:"Change\nallowed?",confirm:"Confirm\nchange?",save:"Validate +\nsave change",result:"Show actual\nresult",end:"Back to\nrequest list"},
  "mobile-smpe": {start:"Open medical\nrecords",task:"Choose task",answers:"Complete patient\nsections",validate:"Validate + submit\nconfirmed form",saved:"Form\nsaved?",pending:"Pending clinic\nreview",endnew:"Back to\nrecords",view:"Open own form",approved:"Approved?",pdf:"View / save PDF",status:"View current\nstatus",endview:"Back to\nrecords"},
  "mobile-profile-security": {security:"Password / PIN /\nauthenticator",save:"Validate + save\nconfirmed edit",verify:"Verify + save\nsecurity change",result:"Show actual\nresult",end:"Back to profile"},
  "mobile-help-notices": {start:"Patient\ndashboard",notice:"Read notices",linked:"Mark read /\nopen linked item",reply:"Show guidance\nor fallback",agent:"Agent help\nrequested?",support:"Open Tawk.to\nAgent Support",end:"Back to\ndashboard"},
  "desktop-access": {signin:"Enter clinic\ncredentials",allowed:"Access\nallowed?",pin:"Set up /\nverify PIN",passed:"PIN\naccepted?",role:"Admin?",admin:"Admin\nworkspace",staff:"Staff\nworkspace",end:"Signed out"},
  "desktop-home-service": {start:"Open\nAppointments",list:"View requests\nand history",select:"Select request",action:"Choose allowed\naction",confirm:"Confirm\naction?",saved:"Changes\nsaved?",status:"Update status\nand notices",end:"Back to\nrequest list"},
  "desktop-queue": {start:"Open Queue\nMonitoring",entry:"Choose patient\nand services",add:"Validate +\nadd ticket",saved:"Ticket\nsaved?",call:"Call / start\nservice",cancel:"Cancel\nconfirmed?",cancelled:"Save\ncancellation",complete:"Save service\ncompletion",more:"More\nservices?",finish:"Complete\nqueue ticket",end:"Queue history\nupdated"},
  "desktop-smpe": {start:"Open SMPE\nApproval",view:"Read submitted\nform",edit:"Edit vital\nsigns?",vitals:"Edit + save\nvalid vital signs",latest:"Reload latest\nform",review:"Acknowledge\nreview",approve:"Approve +\nComplete",saved:"Approval\nsaved?",history:"Approved /\nhistory updated",end:"Back to\nrecords"},
  "desktop-inventory": {view:"View stock\nand history",change:"Enter stock /\nmedicine change",valid:"Details\nvalid?",confirm:"Confirm\nchange?",save:"Save stock /\nmovement",saved:"Changes\nsaved?",refresh:"Refresh stock\nand alerts",end:"Back to\ninventory"},
  "desktop-accounts": {start:"Open allowed\naccount view",view:"View / edit\nallowed details",security:"Security\nchange?",verify:"Verify matching\npassword / PIN",draft:"Keep unsaved\ndraft",savechoice:"Save\nChanges?",cancel:"Cancel /\ndiscard draft",save:"Validate +\nsave account",saved:"Changes\nsaved?",end:"Show result /\nreturn"},
  "desktop-reports": {start:"Open Reports /\nSystem Logs",period:"Choose period\nand date",logs:"Filter logs",generate:"Generate\nsummary",logview:"Load matching\nlogs",preview:"Preview result",export:"Export PDF /\nExcel?",viewonly:"Back without\nexport",save:"Choose location\n+ confirm Save",end:"Back to view"},
  "desktop-admin-controls": {start:"Open Admin\ncontrols",account:"Enter clinic\naccount details",slots:"Choose service,\ntime + capacity",create:"Verify + create\nclinic account",configure:"Validate + save\nbooking slots",result:"Show actual\nresult",end:"Back to Admin\nworkspace"}
};

class Heap {
  constructor() { this.a = []; }
  push(v) { let i = this.a.length; this.a.push(v); while (i) { const j=(i-1)>>1; if(this.a[j].score<=v.score)break; this.a[i]=this.a[j]; i=j; } this.a[i]=v; }
  pop() { const head=this.a[0], v=this.a.pop(); if(this.a.length){let i=0;while(i*2+1<this.a.length){let j=i*2+1;if(j+1<this.a.length&&this.a[j+1].score<this.a[j].score)j++;if(v.score<=this.a[j].score)break;this.a[i]=this.a[j];i=j;}this.a[i]=v;} return head; }
}
const dirs = { e:[1,0],s:[0,1],w:[-1,0],n:[0,-1] };
const opposite = {e:"w",w:"e",n:"s",s:"n"};
function port(node, side) {
  const slant=node.type==="input"?10:0;
  return {n:[node.x+node.width/2,node.y],s:[node.x+node.width/2,node.y+node.height],w:[node.x+slant,node.cy],e:[node.x+node.width-slant,node.cy]}[side];
}
function gridIndex(x,y) { return Math.round(y/STEP)*COLS+Math.round(x/STEP); }
function clean(points) {
  const result=[];
  for(const p of points){if(result.length&&result.at(-1)[0]===p[0]&&result.at(-1)[1]===p[1])continue;result.push(p);while(result.length>2){const [a,b,c]=result.slice(-3);if((a[0]===b[0]&&b[0]===c[0])||(a[1]===b[1]&&b[1]===c[1]))result.splice(-2,1);else break;}}
  return result;
}
function findPath(start, end, blocked, usedH, usedV, initialDir, finalDir) {
  const sx=Math.round(start[0]/STEP),sy=Math.round(start[1]/STEP),tx=Math.round(end[0]/STEP),ty=Math.round(end[1]/STEP);
  const startCell=sy*COLS+sx,endCell=ty*COLS+tx;
  const costs=new Float64Array(COLS*ROWS*4);costs.fill(Infinity);
  const prev=new Int32Array(costs.length);prev.fill(-1);
  const heap=new Heap(), di=Object.keys(dirs).indexOf(initialDir), endDi=Object.keys(dirs).indexOf(finalDir);
  const first=startCell*4+di;costs[first]=0;heap.push({key:first,cost:0,score:Math.abs(sx-tx)+Math.abs(sy-ty)});
  const steps=[[1,0],[0,1],[-1,0],[0,-1]];
  while(heap.a.length){
    const current=heap.pop();if(current.cost!==costs[current.key])continue;
    const cell=current.key>>2, direction=current.key%4,x=cell%COLS,y=(cell/COLS)|0;
    if(cell===endCell){
      let k=current.key;const points=[];while(k!==-1){const c=k>>2;points.push([(c%COLS)*STEP,((c/COLS)|0)*STEP]);k=prev[k];}points.reverse();
      return {points:clean(points),cost:current.cost+(direction===endDi?0:8)};
    }
    for(let d=0;d<4;d++){
      const nx=x+steps[d][0],ny=y+steps[d][1];
      if(nx<2||nx>158||ny<11||ny>94)continue;
      const nc=ny*COLS+nx;if(blocked[nc]&&nc!==endCell)continue;
      const horizontal=d%2===0, same=horizontal?usedH[nc]:usedV[nc], cross=horizontal?usedV[nc]:usedH[nc];
      const cost=current.cost+1+(direction!==d?7:0)+same*95+cross*38;
      const key=nc*4+d;if(cost>=costs[key])continue;
      costs[key]=cost;prev[key]=current.key;
      heap.push({key,cost,score:cost+Math.abs(nx-tx)+Math.abs(ny-ty)});
    }
  }
  return null;
}
function segmentHits(a,b,r,padding=0) {
  const x=r.x-padding,y=r.y-padding,w=r.width+padding*2,h=r.height+padding*2;
  return a[0]===b[0] ? a[0]>x&&a[0]<x+w&&Math.max(a[1],b[1])>y&&Math.min(a[1],b[1])<y+h : a[1]>y&&a[1]<y+h&&Math.max(a[0],b[0])>x&&Math.min(a[0],b[0])<x+w;
}
function rectOverlap(a,b,pad=0) { return a.x<b.x+b.width+pad&&a.x+a.width+pad>b.x&&a.y<b.y+b.height+pad&&a.y+a.height+pad>b.y; }
function labelHitsNode(box,node) {
  if(node.type!=="decision"&&node.type!=="terminal")return rectOverlap(box,node,6);
  const nearestX=Math.max(box.x-6,Math.min(node.cx,box.x+box.width+6));
  const nearestY=Math.max(box.y-6,Math.min(node.cy,box.y+box.height+6));
  const dx=Math.abs(nearestX-node.cx)/(node.width/2),dy=Math.abs(nearestY-node.cy)/(node.height/2);
  return node.type==="decision"?dx+dy<1:dx*dx+dy*dy<1;
}
function placeLabel(p,e,edges,labelBoxes) {
  const width=Math.max(34,e.label.length*11)+8,height=34,candidates=[];
  for(let i=1;i<e.points.length;i++){
    const a=e.points[i-1],b=e.points[i],len=Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1]);
    if(len<25)continue;
    for(const fraction of [.5,.3,.7])for(const sign of [-1,1])for(const offset of [10,28,45]){
      const horizontal=a[1]===b[1],cx=a[0]+(b[0]-a[0])*fraction+(horizontal?0:sign*(width/2+offset)),cy=a[1]+(b[1]-a[1])*fraction+(horizontal?sign*(18+offset):0);
      const box={x:cx-width/2,y:cy-height/2,width,height};
      if(box.x<10||box.x+width>W-10||box.y<100||box.y+height>950)continue;
      if(p.nodes.some(n=>labelHitsNode(box,n))||labelBoxes.some(n=>rectOverlap(box,n,6)))continue;
      if(edges.some(other=>other.points&&other.points.slice(1).some((v,j)=>segmentHits(other.points[j],v,box,3))))continue;
      candidates.push({box,at:[cx,cy],score:i*10+Math.abs(fraction-.5)*5+offset/4});
    }
  }
  if(!candidates.length)for(let i=1;i<e.points.length;i++)for(const fraction of [.5,.2,.8,.35,.65]){
    const a=e.points[i-1],b=e.points[i],cx=a[0]+(b[0]-a[0])*fraction,cy=a[1]+(b[1]-a[1])*fraction;
    const box={x:cx-width/2,y:cy-height/2,width,height};
    if(box.x<10||box.x+width>W-10||box.y<100||box.y+height>950||p.nodes.some(n=>labelHitsNode(box,n))||labelBoxes.some(n=>rectOverlap(box,n,6)))continue;
    if(edges.some(other=>other!==e&&other.points&&other.points.slice(1).some((v,j)=>segmentHits(other.points[j],v,box,3))))continue;
    candidates.push({box,at:[cx,cy],score:i*10,inline:true});
  }
  candidates.sort((a,b)=>a.score-b.score);
  if(!candidates.length)throw Error(`${p.slug}: cannot place ${e.from} ${e.label} label`);
  e.labelAt=candidates[0].at;e.labelBox=candidates[0].box;labelBoxes.push(e.labelBox);
}
function route(p) {
  const blocked=new Uint8Array(COLS*ROWS),usedH=new Uint16Array(COLS*ROWS),usedV=new Uint16Array(COLS*ROWS), ports=new Map(), outPorts=new Set();
  const labelBoxes=[];
  const degree=id=>p.edges.filter(e=>e.from===id||e.to===id).length;
  for(const n of p.nodes)for(let y=Math.floor((n.y-18)/STEP);y<=Math.ceil((n.y+n.height+18)/STEP);y++)for(let x=Math.floor((n.x-18)/STEP);x<=Math.ceil((n.x+n.width+18)/STEP);x++)blocked[y*COLS+x]=1;
  // Draw close connections first; reserve outer routing lanes for longer return paths.
  const edges=p.edges.map((e,i)=>({...e,index:i})).sort((a,b)=>{
    const distance=e=>{const s=p.nodes.find(n=>n.id===e.from),t=p.nodes.find(n=>n.id===e.to);return Math.abs(s.cx-t.cx)+Math.abs(s.cy-t.cy);};return distance(a)-distance(b)||a.index-b.index;
  });
  for(const e of edges){
    const source=p.nodes.find(n=>n.id===e.from),target=p.nodes.find(n=>n.id===e.to);
    const manualReturn=p.slug==="website-overview"&&e.from==="continue"&&e.to==="choose";
    const manualDownload=p.slug==="website-overview"&&e.from==="download"&&e.to==="continue";
    const manual=manualReturn||manualDownload;
    let best=manualReturn?{cost:0,points:[[1550,510],[1580,510],[1580,120],[640,120],[640,470],[735,470]],sourcePort:"e",targetPort:"nw"}:manualDownload?{cost:0,points:[[1110,750],[1110,630],[1355,630],[1355,550]],sourcePort:"n",targetPort:"sw"}:null;
    const dx=target.cx-source.cx,dy=target.cy-source.cy;
    const preferred=Math.abs(dx)>=Math.abs(dy)?(dx>0?"e":"w"):(dy>0?"s":"n");
    const pairs=Object.keys(dirs).flatMap(s=>Object.keys(dirs).map(t=>({s,t,penalty:(ports.get(`${source.id}/${s}`)||0)*100+(ports.get(`${target.id}/${t}`)||0)*100+(s===preferred?0:5)+(t===opposite[preferred]?0:5)}))).sort((a,b)=>a.penalty-b.penalty);
    for(const pair of manual?[]:pairs){
      if(p.slug==="website-overview"&&target.id==="continue"&&["e","s"].includes(pair.t))continue;
      if(outPorts.has(`${source.id}/${pair.s}`))continue;
      if(degree(source.id)<=4&&ports.has(`${source.id}/${pair.s}`))continue;
      if(degree(target.id)<=4&&ports.has(`${target.id}/${pair.t}`))continue;
      if(best&&pair.penalty>best.cost)continue;
      const a=port(source,pair.s),b=port(target,pair.t),ds=dirs[pair.s],dt=dirs[pair.t];
      // Prefer direct aligned connections; adjacent boxes need no artificial detour.
      if((a[0]===b[0]||a[1]===b[1])&&pair.s===preferred&&pair.t===opposite[preferred]&&!p.nodes.some(n=>n.id!==source.id&&n.id!==target.id&&segmentHits(a,b,n,10))&&!labelBoxes.some(box=>segmentHits(a,b,box,3))){
        const horizontal=a[1]===b[1],count=(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1]))/STEP;
        let overlap=0;
        for(let k=0;k<=count;k++){const idx=gridIndex(a[0]+(b[0]-a[0])*k/Math.max(count,1),a[1]+(b[1]-a[1])*k/Math.max(count,1));overlap+=(horizontal?usedH[idx]:usedV[idx])*95;}
        const cost=count+pair.penalty+overlap;
        if(!best||cost<best.cost)best={cost,points:[a,b],sourcePort:pair.s,targetPort:pair.t};
      }
      const start=[Math.round((a[0]+ds[0]*30)/STEP)*STEP,Math.round((a[1]+ds[1]*30)/STEP)*STEP];
      const end=[Math.round((b[0]+dt[0]*30)/STEP)*STEP,Math.round((b[1]+dt[1]*30)/STEP)*STEP];
      if(start[0]<20||start[0]>1580||end[0]<20||end[0]>1580||start[1]<110||start[1]>940||end[1]<110||end[1]>940)continue;
      if(blocked[gridIndex(...start)]||blocked[gridIndex(...end)])continue;
      const result=findPath(start,end,blocked,usedH,usedV,pair.s,opposite[pair.t]);if(!result)continue;
      const points=clean([a,...result.points,b]);
      const bad=points.slice(1).some((b,i)=>points[i][0]!==b[0]&&points[i][1]!==b[1]);if(bad)continue;
      const cost=result.cost+pair.penalty;
      if(!best||cost<best.cost)best={cost,points,sourcePort:pair.s,targetPort:pair.t};
    }
    if(!best)throw Error(`${p.slug}: cannot route ${e.from} -> ${e.to}`);
    Object.assign(e,best);
    ports.set(`${source.id}/${e.sourcePort}`,(ports.get(`${source.id}/${e.sourcePort}`)||0)+1);
    ports.set(`${target.id}/${e.targetPort}`,(ports.get(`${target.id}/${e.targetPort}`)||0)+1);
    outPorts.add(`${source.id}/${e.sourcePort}`);
    if(e.label){
      placeLabel(p,e,edges,labelBoxes);
      const box=e.labelBox;
      for(let y=Math.floor((box.y-4)/STEP);y<=Math.ceil((box.y+box.height+4)/STEP);y++)for(let x=Math.floor((box.x-4)/STEP);x<=Math.ceil((box.x+box.width+4)/STEP);x++)blocked[y*COLS+x]=1;
    }
    for(let i=1;i<e.points.length;i++){
      const a=e.points[i-1],b=e.points[i],horizontal=a[1]===b[1];
      const count=Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]))/STEP;
      for(let k=0;k<=count;k++){
        const x=a[0]+(b[0]-a[0])*k/Math.max(count,1),y=a[1]+(b[1]-a[1])*k/Math.max(count,1),idx=gridIndex(x,y);
        if(horizontal)usedH[idx]++;else usedV[idx]++;
      }
    }
  }
  p.edges=edges.sort((a,b)=>a.index-b.index);
}
function shape(a) {
  const {x,y,width:w,height:h,type}=a;
  if(type==="decision")return `<polygon points="${x+w/2},${y} ${x+w},${y+h/2} ${x+w/2},${y+h} ${x},${y+h/2}"/>`;
  if(type==="terminal"||type==="connector")return `<ellipse cx="${a.cx}" cy="${a.cy}" rx="${w/2}" ry="${h/2}"/>`;
  if(type==="input")return `<polygon points="${x+20},${y} ${x+w},${y} ${x+w-20},${y+h} ${x},${y+h}"/>`;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`+(type==="subprocess"?`<path d="M${x+13} ${y}V${y+h}M${x+w-13} ${y}V${y+h}"/>`:"");
}
function svg(p,index,total) {
  const lines=p.edges.map(e=>{const points=e.points.map(v=>v.join(",")).join(" ");return `<g><polyline class="line-halo" points="${points}"/><polyline class="edge" points="${points}" marker-end="url(#arrow)"/></g>`;}).join("");
  const nodes=p.nodes.map(n=>{const text=n.text.split("\n"),lh=32,top=n.cy-(text.length-1)*lh/2;return `<g class="node" data-id="${n.id}" data-kind="${n.type}">${shape(n)}<text data-node="${n.id}" text-anchor="middle" dominant-baseline="central" font-size="${n.type==="decision"?24:26}">${text.map((t,i)=>`<tspan x="${n.cx}" y="${top+i*lh}">${esc(t)}</tspan>`).join("")}</text></g>`;}).join("");
  const edgeLabels=p.edges.filter(e=>e.label).map(e=>`<g><rect x="${e.labelBox.x}" y="${e.labelBox.y}" width="${e.labelBox.width}" height="${e.labelBox.height}" fill="#fff"/><text class="edge-label" text-anchor="middle" dominant-baseline="central" x="${e.labelAt[0]}" y="${e.labelAt[1]}">${esc(e.label)}</text></g>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="title"><title id="title">${esc(p.title)}</title><defs><marker id="arrow" markerWidth="12" markerHeight="10" refX="10" refY="5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0L10 5L0 10Z" fill="#111"/></marker></defs><style>text{font-family:Arial,Helvetica,sans-serif;fill:#111}.node{fill:#fff;stroke:#111;stroke-width:2.2}.node text{stroke:none}.edge{fill:none;stroke:#111;stroke-width:2.2;stroke-linejoin:round}.line-halo{fill:none;stroke:#fff;stroke-width:9;stroke-linejoin:round}.edge-label{font-size:24px}</style><rect width="1600" height="1000" fill="#fff"/><text x="800" y="44" text-anchor="middle" font-size="34" font-weight="600">${esc(p.title)}</text><text x="800" y="80" text-anchor="middle" font-size="23">${esc(p.subtitle)}</text>${lines}${nodes}${edgeLabels}<text x="800" y="978" text-anchor="middle" font-size="20">Alphastar Clinic | ${esc(p.platform[0].toUpperCase()+p.platform.slice(1))} | Sheet ${index+1} of ${total}</text></svg>`;
}
function drawio(group) {
  const shapes={process:"rounded=0;",input:"shape=parallelogram;",decision:"rhombus;",terminal:"ellipse;",subprocess:"shape=process;",connector:"ellipse;aspect=fixed;"};
  const ports={n:[.5,0],s:[.5,1],w:[0,.5],e:[1,.5],nw:[.25,.25],sw:[.25,.75],ne:[.75,.25],nl:[.25,0],nr:[.75,0],sl:[.25,1],sr:[.75,1],dnl:[.25,.25],dnr:[.75,.25],dsl:[.25,.75],dsr:[.75,.75],b1:[.2,1],b2:[.4,1],b3:[.6,1],b4:[.8,1]};
  return `<?xml version="1.0" encoding="UTF-8"?><mxfile host="app.diagrams.net" type="device">${group.map(p=>`<diagram name="${esc(p.title)}" id="${p.slug}"><mxGraphModel page="1" pageScale="1" pageWidth="1600" pageHeight="1000" grid="1" gridSize="10"><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="title" value="${esc(p.title)}" style="text;html=0;align=center;fontFamily=Arial;fontSize=34;fontStyle=1;" vertex="1" parent="1"><mxGeometry x="20" y="12" width="1560" height="45" as="geometry"/></mxCell><mxCell id="subtitle" value="${esc(p.subtitle)}" style="text;html=0;align=center;fontFamily=Arial;fontSize=23;" vertex="1" parent="1"><mxGeometry x="20" y="60" width="1560" height="30" as="geometry"/></mxCell>${p.nodes.map(n=>`<mxCell id="${n.id}" value="${esc(n.text)}" style="${shapes[n.type]}whiteSpace=wrap;html=0;fontFamily=Arial;fontSize=${n.type==="decision"?24:26};fillColor=#ffffff;strokeColor=#111111;fontColor=#111111;strokeWidth=2.2;" vertex="1" parent="1"><mxGeometry x="${n.x}" y="${n.y}" width="${n.width}" height="${n.height}" as="geometry"/></mxCell>`).join("")}${p.edges.map((e,i)=>`<mxCell id="edge-${i}" style="edgeStyle=none;rounded=0;html=0;endArrow=block;endFill=1;strokeColor=#111111;strokeWidth=2.2;exitX=${ports[e.sourcePort][0]};exitY=${ports[e.sourcePort][1]};entryX=${ports[e.targetPort][0]};entryY=${ports[e.targetPort][1]};" edge="1" parent="1" source="${e.from}" target="${e.to}"><mxGeometry relative="1" as="geometry"><Array as="points">${e.points.slice(1,-1).map(v=>`<mxPoint x="${v[0]}" y="${v[1]}"/>`).join("")}</Array></mxGeometry></mxCell>`+(e.label?`<mxCell id="edge-label-${i}" value="${esc(e.label)}" style="text;html=0;align=center;fontFamily=Arial;fontSize=24;" vertex="1" parent="1"><mxGeometry x="${e.labelBox.x}" y="${e.labelBox.y}" width="${e.labelBox.width}" height="${e.labelBox.height}" as="geometry"/></mxCell>`:"")).join("")}</root></mxGraphModel></diagram>`).join("")}</mxfile>`;
}
function check(p) {
  const issues=[];
  for(const n of p.nodes){
    if(n.x<15||n.x+n.width>W-15||n.y<110||n.y+n.height>955)issues.push(`${n.id}: outside figure`);
    for(const other of p.nodes)if(n.id<other.id&&rectOverlap(n,other,14))issues.push(`${n.id} overlaps ${other.id}`);
    const exits=p.edges.filter(e=>e.from===n.id);
    if(n.type==="decision"&&exits.some(e=>!e.label))issues.push(`${n.id}: unlabeled choice`);
    if(n.type!=="terminal"&&n.connectorRole!=="out"&&!exits.length)issues.push(`${n.id}: no onward path`);
  }
  for(const e of p.edges)for(let i=1;i<e.points.length;i++){
    const a=e.points[i-1],b=e.points[i];
    if(a[0]!==b[0]&&a[1]!==b[1])issues.push(`${e.from}->${e.to}: non-orthogonal`);
    for(const n of p.nodes)if(n.id!==e.from&&n.id!==e.to&&segmentHits(a,b,n))issues.push(`${e.from}->${e.to}: crosses ${n.id}`);
    for(const other of p.edges)if(other!==e&&other.labelBox&&segmentHits(a,b,other.labelBox))issues.push(`${e.from}->${e.to}: crosses ${other.from} choice label`);
  }
  for(const n of p.nodes.filter(n=>n.type==="decision")){
    const exits=p.edges.filter(e=>e.from===n.id);
    if(new Set(exits.map(e=>e.sourcePort)).size!==exits.length)issues.push(`${n.id}: decisions share an exit`);
  }
  return issues;
}

if (require.main === module) {
fs.mkdirSync(OUT,{recursive:true});
const manifest={width:W,height:H,scale:3,orientation:"landscape",platforms:[],geometryIssues:[]};
for(const old of original.platforms){
  const folder=path.join(OUT,old.platform);fs.mkdirSync(folder,{recursive:true});
  const group=old.pages.map(source=>{
    const p={platform:old.platform,slug:source.slug,title:source.title,subtitle:source.title==="Mobile - Email Registration"?"Email signup; Google follows its own sign-in and profile checks":original.platforms.flatMap(g=>g.pages).find(a=>a.slug===source.slug)?.subtitle||"",notes:source.notes,nodes:[],edges:source.edges.map(e=>({from:e.from,to:e.to,label:e.label}))};
    // The original manifest omits subtitles; retain short scope statements explicitly.
    const subtitles={"website-overview":"Public information, help and Android app download","website-help":"Rule-based public guidance","website-download":"Official Android app link","mobile-access":"Patient accounts and required access checks","mobile-home-service":"Home-service requests await clinic confirmation","mobile-schedule":"Own requests and permitted changes","mobile-smpe":"Patient submission and own-record viewing","mobile-profile-security":"Only verified and successfully saved changes take effect","mobile-help-notices":"Notices, rule-based help and optional staff support","desktop-access":"Authorized Admin and Staff only","desktop-home-service":"Home-service decisions are separate from in-clinic queues","desktop-queue":"On-site patient services and queue progress","desktop-smpe":"Latest form review; patient answers remain read-only","desktop-inventory":"Staff stock movements; Admin medicine-detail controls","desktop-accounts":"Role-based changes; verification is followed by Save Changes","desktop-reports":"Admin only; reports are generated outputs","desktop-admin-controls":"Admin only; clinic accounts and home-service slots"};
    p.subtitle=subtitles[p.slug]||p.subtitle;
    for(const oldNode of source.nodes){
      const location=layouts[p.slug]?.[oldNode.id];if(!location)throw Error(`Missing layout ${p.slug}/${oldNode.id}`);
      const [cx,cy]=location[0]<5?[xs[location[0]],ys[location[1]]]:location;
      const width=oldNode.type==="decision"?260:240;
      const text=labels[p.slug]?.[oldNode.id]||oldNode.text;
      const height=oldNode.type==="decision"?160:oldNode.type==="terminal"&&!text.includes("\n")?80:100;
      p.nodes.push({id:oldNode.id,text,type:oldNode.type,x:cx-width/2,y:cy-height/2,width,height,cx,cy});
    }
    route(p);manifest.geometryIssues.push(...check(p).map(s=>`${p.slug}: ${s}`));return p;
  });
  const entries=group.map((p,i)=>{const filename=path.join(folder,`${p.slug}-landscape.svg`);fs.writeFileSync(filename,svg(p,i,group.length));return {...p,svg:path.relative(ROOT,filename),png:path.relative(ROOT,filename.replace(/\.svg$/,".png"))};});
  fs.writeFileSync(path.join(OUT,`alphastar-${old.platform}-landscape.drawio`),drawio(group));
  fs.writeFileSync(path.join(OUT,`alphastar-${old.platform}-landscape.html`),`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Alphastar ${old.platform} landscape flowcharts</title><style>@page{size:A4 landscape;margin:0}*{box-sizing:border-box}html,body{margin:0;background:#fff}.sheet{width:297mm;height:210mm;padding:8mm;display:flex;align-items:center;justify-content:center;break-after:page}.sheet:last-child{break-after:auto}.sheet svg{width:100%;height:100%;object-fit:contain}@media screen{.sheet{max-width:100%;width:1600px;height:auto;padding:0;border-bottom:1px solid #ddd}.sheet svg{height:auto}}</style></head><body>${group.map((p,i)=>`<section class="sheet">${svg(p,i,group.length)}</section>`).join("")}</body></html>`);
  manifest.platforms.push({platform:old.platform,pages:entries});
}
fs.writeFileSync(path.join(OUT,"manifest.json"),JSON.stringify(manifest,null,2));
console.log(JSON.stringify({landscape:true,pages:manifest.platforms.map(g=>({platform:g.platform,count:g.pages.length})),geometryIssues:manifest.geometryIssues},null,2));
if(manifest.geometryIssues.length)process.exitCode=1;
}
module.exports={svg,drawio,check,placeLabel,rectOverlap,segmentHits,clean,route};
