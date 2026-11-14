"use strict";
function examinationPhoto(value) {
  if (value === undefined) return undefined; // Older mobile clients preserve an existing photo.
  if (value === "" || value === null) return "";
  const match = typeof value === "string" && value.length <= 180000 && value.match(/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/);
  const bytes = match && Buffer.from(match[2], "base64");
  if (!match || bytes.length < 24 || bytes.toString("base64") !== match[2] ||
    (match[1] === "png" ? bytes.subarray(0,8).toString("hex") !== "89504e470d0a1a0a" : bytes.subarray(0,3).toString("hex") !== "ffd8ff")) {
    const error = new Error("Choose a valid, smaller JPEG or PNG patient photo."); error.status = 400; error.code = "INVALID_PATIENT_PHOTO"; throw error;
  }
  let width=0,height=0;
  if(match[1]==="png"){
    if(bytes.subarray(12,16).toString()==="IHDR"){width=bytes.readUInt32BE(16);height=bytes.readUInt32BE(20);}
  }else{
    let i=2;
    while(i+4<bytes.length){
      if(bytes[i++]!==0xff)break;
      while(bytes[i]===0xff)i++;
      const marker=bytes[i++];if(marker===0xd9||marker===0xda||i+2>bytes.length)break;
      const length=bytes.readUInt16BE(i);if(length<2||i+length>bytes.length)break;
      if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)&&length>=7){height=bytes.readUInt16BE(i+3);width=bytes.readUInt16BE(i+5);break;}
      i+=length;
    }
  }
  if(!width||width!==height||width>600){
    const error=new Error("Choose a square patient photo up to 600 pixels.");error.status=400;error.code="INVALID_PATIENT_PHOTO";throw error;
  }
  return value;
}
module.exports = { examinationPhoto };
