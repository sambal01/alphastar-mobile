import type { MedicalRecord } from "./api";
import { examinationForms, examinationType, type ExaminationType } from "./examinations";
export type ExaminationPrintData = {
  examinationType?: ExaminationType;
  personalBackground: Partial<NonNullable<MedicalRecord["personalBackground"]>>;
  medicalHistory: Record<string,string|undefined>;
  medicalHistoryDetails: Record<string,string|undefined>;
  physicalAssessment: Partial<NonNullable<MedicalRecord["physicalAssessment"]>>;
};
const escape = (value:unknown) => String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
export function examinationEntries(data:ExaminationPrintData) {
  const form=examinationForms[examinationType(data)], personal=data.personalBackground;
  const birth=/^\d{4}-\d{2}-\d{2}$/.test(personal.dateOfBirth||"")?new Date(personal.dateOfBirth+"T00:00:00Z"):null;
  const values:Record<string,unknown>={...personal,ageSex:[personal.age,personal.sex].filter(value=>value!==undefined&&value!==null&&String(value).trim()).join(" / "),
    dateOfBirth:birth&&Number.isFinite(birth.getTime())?new Intl.DateTimeFormat("en-US",{dateStyle:"medium",timeZone:"UTC"}).format(birth):personal.dateOfBirth};
  return form.personal.map(([key,x,y,width,height])=>({key,value:String(values[key]??"").trim(),x,y,width,height}));
}
export function buildExaminationPrintHtml(data:ExaminationPrintData, templateBase64:string, questions:readonly (readonly [string,string])[]) {
  const form=examinationForms[examinationType(data)], width=595,height=width*form.height/form.width;
  const notes:[string,string][]=[];
  const pct=(n:number,total:number)=>(n/total*100).toFixed(4)+"%";
  const entry=(raw:unknown,x:number,y:number,w:number,h:number,kind="entry",label="")=>{
    const value=String(raw??"").trim();if(!value)return "";
    const units=[...value].reduce((n,c)=>n+(/[MW@%]/.test(c)?1:/[ilI1.,' :;!|]/.test(c)?.32:.66),0);
    const fits=units*8<=w/form.width*width-3&&!/[\r\n]/.test(value);
    const shown=fits?value:"See notes";if(!fits)notes.push([label||"Form answer",value]);
    return '<div class="'+kind+'" style="left:'+pct(x,form.width)+';top:'+pct(y,form.height)+';width:'+pct(w,form.width)+';height:'+pct(h,form.height)+'">'+escape(shown)+'</div>';
  };
  const personal=examinationEntries(data).map(v=>entry(v.value,v.x,v.y,v.width,v.height,"entry",v.key)).join("");
  const marks=questions.map(([key,label],i)=>{
    const answer=data.medicalHistory[key];const detail=data.medicalHistoryDetails[key];
    if(detail?.trim())notes.push([label,detail.trim()]);
    if(answer!=="yes"&&answer!=="no")return "";
    const column=i>=13?2:0,row=i>=13?i-13:i,center=form.history.centers[column+(answer==="no"?1:0)];
    return entry("X",center-9,form.history.top+row*form.history.row,18,form.history.height,"mark");
  }).join("");
  const vitals=form.vitals.map(([key,x,y,w,h])=>entry(data.physicalAssessment[key as keyof typeof data.physicalAssessment],x,y,w,h,"vital",key)).join("");
  if(data.medicalHistory.otherMedicalCondition==="yes")notes.push(["Additional information",data.medicalHistoryDetails.otherMedicalCondition||"Yes"]);
  if(data.physicalAssessment.remarks?.trim())notes.push(["Assessment remarks",data.physicalAssessment.remarks.trim()]);
  const [rx,ry,rw,rh]=form.remarks;
  const remarks=notes.length?entry("See notes",rx,ry,rw,rh):"";
  const continuation=notes.length?'<section class="notes"><h1>'+form.label+' Notes</h1><dl>'+notes.map(([label,value])=>'<dt>'+escape(label)+'</dt><dd>'+escape(value)+'</dd>').join("")+'</dl></section>':"";
  return '<!doctype html><html><head><meta charset="utf-8"><title>Alphastar '+form.label+'</title><style>@page{size:'+width+'pt '+height+'pt;margin:0}*{box-sizing:border-box}body{margin:0;font:10pt Arial;color:#151515}.page{position:relative;width:'+width+'pt;height:'+height+'pt;overflow:hidden;background:#fff}.template{position:absolute;inset:0;width:100%;height:100%}.entry,.mark,.vital{position:absolute;display:flex;align-items:center;font:8pt/1.08 Arial;white-space:nowrap;overflow:hidden}.mark,.vital{justify-content:center;font-weight:600}.notes{break-before:page;padding:24pt}.notes h1{font-size:14pt}.notes dt{font-weight:700;break-after:avoid}.notes dd{margin:4pt 0 12pt;white-space:pre-wrap;overflow-wrap:anywhere}</style></head><body><main class="page"><img class="template" src="data:image/jpeg;base64,'+templateBase64+'" alt="Alphastar '+form.label+' form">'+personal+marks+remarks+vitals+'</main>'+continuation+'</body></html>';
}
