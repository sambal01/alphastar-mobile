(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(require("./examination-forms"));else root.AlphaExaminationExport=factory(root.AlphaExaminationForms);})(typeof window!=="undefined"?window:globalThis,function(forms){
  "use strict";
  const escape=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const displayReference=value=>String(value??"").replace(/^SMPE-/i,"SMAPE-");
  const units=value=>[...value].reduce((sum,c)=>sum+(/[ilI1.,' :;!|]/.test(c)?.34:/[MW@%]/.test(c)?1.05:c.charCodeAt(0)>255?1.1:.68),0);
  function wrap(value,width,font=11){
    const lines=[];
    for(const paragraph of String(value??"").trim().split(/\r?\n/)){
      let line="";
      for(const word of paragraph.split(/\s+/).filter(Boolean)){
        if(line&&units(line+" "+word)*font>width){lines.push(line);line="";}
        for(const character of word){if(line&&units(line+character)*font>width){lines.push(line);line="";}line+=character;}
        line+=" ";
      }
      lines.push(line.trimEnd());
    }
    return lines;
  }
  function layout(data,questions){
    const form=forms[data.examinationType==="mape"?"mape":"smape"],p=data.personalBackground||{},physical=data.physicalAssessment||{};
    const birth=/^\d{4}-\d{2}-\d{2}$/.test(p.dateOfBirth||"")?new Date(p.dateOfBirth+"T00:00:00Z"):null;
    const values={...p,ageSex:[p.age,p.sex].filter(v=>v!==undefined&&v!==null&&String(v).trim()).join(" / "),dateOfBirth:birth&&Number.isFinite(birth.getTime())?new Intl.DateTimeFormat("en-US",{dateStyle:"medium",timeZone:"UTC"}).format(birth):p.dateOfBirth};
    const entries=form.personal.map(([key,x,y,width,height])=>({key,value:String(values[key]??"").trim(),x,y,width,height,kind:"entry",font:11}));
    const detailLines=questions.flatMap(([key,label],i)=>String(data.medicalHistoryDetails?.[key]||"").trim()?[`${i+1}. ${label}: ${String(data.medicalHistoryDetails[key]).trim()}`]:[]);
    const legacy=String(data.medicalHistoryDetails?.otherMedicalCondition||"").trim();if(legacy)detailLines.push(legacy);
    const remarks=[String(physical.remarks||"").trim(),...detailLines].filter(Boolean).join("\n");
    const [rx,ry,rw,rh]=form.remarks;
    entries.push({key:"remarks",value:remarks,x:rx,y:ry,width:rw,height:rh,kind:"remarks",font:11});
    for(const [key,x,y,width,height]of form.vitals)entries.push({key,value:String(physical[key]??"").trim(),x,y,width,height,font:11,kind:"vital"});
    const rows=form.expanseRows.map(row=>({...row,extra:0}));
    rows.push({start:form.vitals[0][2]-2,end:form.label==="SMAPE"?997:1009,borders:[19,130,245,388,480,628,form.label==="SMAPE"?748:750],extra:0});
    for(const row of rows){
      const cells=entries.filter(e=>e.y>=row.start&&e.y<row.end);
      for(const cell of cells){cell.lines=wrap(cell.value,cell.width-4,cell.font);row.extra=Math.max(row.extra,Math.max(0,Math.ceil(cell.lines.length*cell.font*1.15+4-cell.height)));}
    }
    const shift=y=>rows.reduce((sum,row)=>sum+(y>=row.end?row.extra:0),0);
    for(const cell of entries){const row=rows.find(r=>cell.y>=r.start&&cell.y<r.end);cell.y+=shift(cell.y);cell.height+=row?.extra||0;cell.lines||=wrap(cell.value,cell.width-4,cell.font);}
    questions.forEach(([key],i)=>{
      const answer=String(data.medicalHistory?.[key]||"").toLowerCase();if(!["yes","no"].includes(answer))return;
      const column=i>=13?2:0,row=i>=13?i-13:i,y=form.history.top+row*form.history.row,center=form.history.centers[column+(answer==="no"?1:0)];
      entries.push({key,value:"X",lines:["X"],x:center-9,y:y+shift(y),width:18,height:form.history.height,font:12,kind:"mark"});
    });
    const bands=[];let source=0,offset=0;
    for(const row of rows.filter(r=>r.extra>0)){
      const cut=row.end-1;
      bands.push({source,top:source+offset,height:cut-source});
      bands.push({top:cut+offset,height:row.extra,borders:row.borders});
      source=cut;offset+=row.extra;
    }
    bands.push({source,top:source+offset,height:form.height-source});
    return {form,entries,bands,height:form.height+offset};
  }
  function buildHtml(data,templateDataUrl,questions){
    if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(templateDataUrl))throw Error("The medical form image is unavailable.");
    const result=layout(data,questions),{form,height,entries,bands}=result;
    const widthPt=595.27559,scale=widthPt/form.width,pageHeight=Math.max(841.88976,height*scale);
    const background=bands.map(b=>b.source!==undefined?'<div class="image-band" style="top:'+b.top+'px;height:'+b.height+'px"><img src="'+templateDataUrl+'" style="top:-'+b.source+'px" alt=""></div>':'<div class="extension" style="top:'+b.top+'px;height:'+b.height+'px">'+b.borders.map(x=>'<i style="left:'+x+'px"></i>').join("")+'</div>').join("");
    const fields=entries.filter(e=>e.value).map(e=>'<div data-form-field="'+escape(e.key)+'" aria-label="'+escape(e.value)+'" class="answer '+e.kind+'" style="left:'+e.x+'px;top:'+e.y+'px;width:'+e.width+'px;height:'+e.height+'px;font-size:'+e.font+'px">'+e.lines.map(escape).join("<br>")+'</div>').join("");
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:"><title>'+form.label+'</title><style>@page{size:'+widthPt+'pt '+pageHeight+'pt;margin:0}*{box-sizing:border-box}html,body{margin:0;background:#fff}main{position:relative;width:'+widthPt+'pt;height:'+(height*scale)+'pt;break-inside:avoid}.form{position:absolute;left:0;top:0;width:'+form.width+'px;height:'+height+'px;transform:scale('+(scale*96/72)+');transform-origin:top left}.image-band{position:absolute;left:0;width:100%;overflow:hidden}.image-band img{position:absolute;left:0;width:'+form.width+'px;height:'+form.height+'px}.extension{position:absolute;left:0;width:100%;background:white}.extension i{position:absolute;top:0;bottom:0;width:1px;background:#151515}.answer{position:absolute;display:flex;flex-direction:column;justify-content:center;padding:1px 2px;color:#111;font-family:Arial,Helvetica,sans-serif;font-weight:500;line-height:1.15;overflow-wrap:anywhere}.mark,.vital{text-align:center;font-weight:600}</style></head><body><main aria-label="'+form.label+' form"><div class="form">'+background+fields+'</div></main></body></html>';
  }
  return {layout,buildHtml,wrap,displayReference};
});
