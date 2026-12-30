'use strict';
const {execFile,spawnSync}=require('node:child_process');
const {promisify}=require('node:util');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const run=promisify(execFile);
const PNG=Buffer.from([137,80,78,71,13,10,26,10]);
const SOF=new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf]);
function dimensions(buffer,type){
 let w,h;
 if(type==='image/png'){
  if(buffer.length<33||!buffer.subarray(0,8).equals(PNG)||buffer.toString('ascii',12,16)!=='IHDR')throw Error('Invalid PNG image.');
  w=buffer.readUInt32BE(16);h=buffer.readUInt32BE(20);
 }else if(type==='image/jpeg'){
  if(buffer.length<4||buffer[0]!==0xff||buffer[1]!==0xd8)throw Error('Invalid JPEG image.');
  let p=2;
  while(p+3<buffer.length){
   if(buffer[p++]!==0xff)break;
   while(buffer[p]===0xff)p++;
   const marker=buffer[p++];if(marker===0xda||marker===0xd9)break;
   if(marker===0x01||(marker>=0xd0&&marker<=0xd7))continue;
   if(p+2>buffer.length)break;
   const size=buffer.readUInt16BE(p);if(size<2||p+size>buffer.length)break;
   if(SOF.has(marker)&&size>=8){h=buffer.readUInt16BE(p+3);w=buffer.readUInt16BE(p+5);break;}
   p+=size;
  }
 }else throw Error('Choose a PNG or JPEG image.');
 if(!w||!h||w>6000||h>6000||w*h>18000000)throw Error('Image must be valid and at most 18 megapixels (6000 pixels per side).');
 return {w,h};
}
function available(){
 try{const result=spawnSync('tesseract',['--list-langs'],{timeout:4000,encoding:'utf8'});return result.status===0&&/^eng$/m.test(result.stdout.trim());}
 catch{return false;}
}
async function recognize(image,type){
 dimensions(image,type);
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'smartspend-ocr-'));
 try{
  const input=path.join(dir,type==='image/png'?'receipt.png':'receipt.jpg');
  await fs.writeFile(input,image,{mode:0o600});
  const {stdout}=await run('tesseract',[input,'stdout','-l','eng','--psm','6'],{timeout:20000,maxBuffer:1024*1024,encoding:'utf8',env:{...process.env,OMP_THREAD_LIMIT:'2'}});
  return stdout.trim().slice(0,30000);
 }catch(e){if(e.code==='ENOENT')throw Error('Tesseract OCR is not installed on this computer.');throw Error('Receipt recognition failed or timed out. Try a clearer, smaller image.');}
 finally{await fs.rm(dir,{recursive:true,force:true});}
}
module.exports={available,recognize,dimensions};
