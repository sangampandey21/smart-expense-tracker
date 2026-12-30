'use strict';
/* Local full-stack server: static UI, account API, SQLite and optional OCR. */
const http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {openStore,SESSION_MS}=require('./database.cjs');
const OCR=require('./ocr.cjs');
const COOKIE='smartspend_session';
const assets=new Map([
 ['/',['index.html','text/html; charset=utf-8']],['/index.html',['index.html','text/html; charset=utf-8']],
 ['/styles.css',['styles.css','text/css; charset=utf-8']],['/core.js',['core.js','text/javascript; charset=utf-8']],
 ['/app.js',['app.js','text/javascript; charset=utf-8']],['/account.js',['account.js','text/javascript; charset=utf-8']],
 ['/smart.js',['smart.js','text/javascript; charset=utf-8']],['/intelligence.js',['intelligence.js','text/javascript; charset=utf-8']]
]);
const baseHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
 'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"};
const failure=(status,message)=>Object.assign(Error(message),{status});
function cookie(value){return COOKIE+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(value?Math.floor(SESSION_MS/1000):0);}
function token(req){return (req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='))?.slice(COOKIE.length+1)||'';}
async function bytes(req,max){
 if(Number(req.headers['content-length'])>max)throw failure(413,'File or request is too large.');
 const chunks=[];let length=0;
 for await(const c of req){length+=c.length;if(length>max)throw failure(413,'File or request is too large.');chunks.push(c);}
 return Buffer.concat(chunks);
}
async function jsonBody(req,max=16384){
 if((req.headers['content-type']||'').split(';')[0].trim()!=='application/json')throw failure(415,'Send JSON data.');
 try{return JSON.parse((await bytes(req,max)).toString('utf8'));}catch(e){if(e.status)throw e;throw failure(400,'Invalid JSON.');}
}
function createServer({dbPath=process.env.SMARTSPEND_DB_PATH||path.join(__dirname,'data','smartspend.sqlite'),ocrEnabled=OCR.available()}={}){
 const store=openStore(dbPath),limits=new Map();
 let ocrBusy=false;
 function rate(key,count,period){
  const now=Date.now();
  for(const [k,v] of limits)if(v.until<=now)limits.delete(k);
  const item=limits.get(key)||{count:0,until:now+period};
  if(item.count>=count)throw failure(429,'Too many attempts. Wait and try again.');
  item.count++;limits.set(key,item);
 }
 const server=http.createServer(async(req,res)=>{
  const send=(status,data,headers={})=>{res.writeHead(status,{...baseHeaders,'Content-Type':'application/json; charset=utf-8',...headers});res.end(JSON.stringify(data));};
  try{
   // The server binds to loopback only. Reject unexpected hostnames to block DNS rebinding.
   const host=req.headers.host||'';
   if(!/^(127\.0\.0\.1|localhost)(:\d{1,5})?$/.test(host))throw failure(403,'Use this local server through localhost.');
   const url=new URL(req.url,'http://'+host),route=url.pathname;
   if(route.startsWith('/api/')){
    if(!['GET','POST','PUT'].includes(req.method))throw failure(405,'Method not allowed.');
    if(req.method!=='GET'&&req.headers.origin!=='http://'+host)throw failure(403,'Cross-origin request blocked.');
    if(route==='/api/status'&&req.method==='GET')return send(200,{accounts:true,ocr:ocrEnabled,storage:'SQLite'});
    if(route==='/api/session'&&req.method==='GET'){const u=store.session(token(req));return send(200,{user:u?{username:u.username}:null});}
    if((route==='/api/register'||route==='/api/login')&&req.method==='POST'){
     rate('auth:'+req.socket.remoteAddress,20,10*60*1000);
     const body=await jsonBody(req);
     const username=String(body?.username??'').toLowerCase().slice(0,32);
     rate('auth-user:'+username,10,10*60*1000);
     const user=route.endsWith('register')?await store.register(body):await store.login(body);
     store.revoke(token(req));
     const session=store.issueSession(user.id);
     return send(route.endsWith('register')?201:200,{user:{username:user.username},...store.workspace(user.id)},{'Set-Cookie':cookie(session)});
    }
    if(route==='/api/logout'&&req.method==='POST'){await jsonBody(req);store.revoke(token(req));return send(200,{ok:true},{'Set-Cookie':cookie('')});}
    if(route==='/api/ocr'&&req.method==='POST'){
     if(!ocrEnabled)throw failure(503,'Install Tesseract with English language data on the computer running SmartSpend.');
     rate('ocr:'+req.socket.remoteAddress,12,10*60*1000);
     if(ocrBusy)throw failure(429,'Another receipt is being read. Please wait.');
     ocrBusy=true;
     try{
      const type=(req.headers['content-type']||'').split(';')[0].trim();
      if(!['image/png','image/jpeg'].includes(type))throw failure(415,'Choose a PNG or JPEG image.');
      const data=await bytes(req,5*1024*1024);
      try{OCR.dimensions(data,type);}catch(e){throw failure(400,e.message);}
      let text;try{text=await OCR.recognize(data,type);}catch(e){throw failure(422,e.message);}return send(200,{text});
     }finally{ocrBusy=false;}
    }
    if(route==='/api/workspace'){
     const u=store.session(token(req));if(!u)throw failure(401,'Sign in again to access your account.');
     if(req.method==='GET')return send(200,store.workspace(u.id));
     if(req.method==='PUT'){const body=await jsonBody(req,10*1024*1024);return send(200,store.saveWorkspace(u.id,body?.state,body?.revision));}
    }
    throw failure(404,'API route not found.');
   }
   if(!['GET','HEAD'].includes(req.method))throw failure(405,'Method not allowed.');
   const asset=assets.get(route);if(!asset)throw failure(404,'Not found.');
   const data=await fs.readFile(path.join(__dirname,asset[0]));
   res.writeHead(200,{...baseHeaders,'Content-Type':asset[1]});res.end(req.method==='HEAD'?undefined:data);
  }catch(e){if(!res.headersSent)send(e.status||500,{error:e.status?e.message:'The local server could not complete the request.'});else res.end();}
 });
 server.on('close',()=>store.close());
 return server;
}
if(require.main===module){
 const port=Number(process.env.PORT||8000);
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('Set PORT to a valid port number.');
 const server=createServer();
 server.listen(port,'127.0.0.1',()=>console.log('SmartSpend: http://127.0.0.1:'+port+' (local only)'));
}
module.exports={createServer};
