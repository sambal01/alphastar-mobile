(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.AlphaExaminationForms=factory();})(typeof window!=="undefined"?window:globalThis,function(){
  "use strict";
  const commonPersonal = [
    ["lastName",24,306,182,20],["firstName",216,306,201,20],["middleName",428,306,208,20],["ageSex",648,306,96,20],
    ["dateOfBirth",24,354,182,21],["placeOfBirth",216,354,201,21],["civilStatus",428,354,208,21],["religion",648,354,96,21],
    ["contactNumber",24,404,182,21],["emailAddress",216,404,201,21],["relationship",216,455,257,21]
  ];
  const vitals = [["height",24,116],["weight",148,93],["bloodPressure",249,135],["pulseRate",392,88],["respiratoryRate",488,121],["temperature",617,127]];
  return {
    smape:{label:"SMAPE",title:"Student Medical & Physical Examination",image:"SMAPE.jpg",width:765,height:1024,
      personal:commonPersonal.concat([["school",428,404,316,21],["guardianName",24,455,182,21],["guardianContactNumber",484,455,260,21]]),
      history:{top:555,row:24.8,centers:[39,77,397,435],height:23},remarks:[565,855,178,20],vitals:vitals.map(v=>[v[0],v[1],968,v[2],26])},
    mape:{label:"MAPE",title:"Medical & Physical Examination",image:"MAPE.jpg",width:765,height:1024,
      personal:commonPersonal.map(v=>[v[0],v[1],v[2]>400?v[2]-3:v[2],v[3],v[4]]).concat([["companyOccupation",428,401,316,21],["emergencyContactName",24,452,182,21],["emergencyContactNumber",484,452,260,21]]),
      history:{top:550,row:25.5,centers:[38,77,402,441],height:24},remarks:[565,858,179,21],vitals:vitals.map(v=>[v[0],v[1],987,v[2],20])}
  };
});
