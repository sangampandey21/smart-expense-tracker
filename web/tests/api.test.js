'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {createServer}=require('../serve.cjs');
const C=require('../core.js');
async function start(dbPath){
 const server=createServer({dbPath,ocrEnabled:false});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const origin='http://127.0.0.1:'+server.address().port;
 async function call(route,{method='GET',body,cookie='',withOrigin=true}={}){
  const headers={};if(cookie)headers.Cookie=cookie;if(method!=='GET'&&withOrigin)headers.Origin=origin;
  if(body!==undefined)headers['Content-Type']='application/json';
  const r=await fetch(origin+route,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
  return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]||'',setCookie:r.headers.get('set-cookie')};
 }
 const close=()=>new Promise(resolve=>server.close(resolve));
 return {call,close,origin};
}
test('HTTP account registration, isolation, revision control, persistence and logout',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'smartspend-test-'));
 const db=path.join(dir,'db.sqlite');let api=await start(db);
 try{
 const A=await api.call('/api/register',{method:'POST',body:{username:'alice',password:'alice-test-123456'}});
 assert.equal(A.status,201);assert.match(A.setCookie,/HttpOnly/);assert.match(A.setCookie,/SameSite=Strict/);
 assert.equal(A.body.revision,0);assert.equal(A.body.state.transactions.length,0);
 const B=await api.call('/api/register',{method:'POST',body:{username:'bob',password:'bob-test-123456'}});
 assert.equal(B.status,201);
 assert.equal((await api.call('/api/register',{method:'POST',body:{username:'ALICE',password:'another-long-password'}})).status,409);
 assert.equal((await api.call('/api/login',{method:'POST',body:{username:'alice',password:'wrong-password-123'}})).status,401);
 const session=await api.call('/api/session',{cookie:A.cookie});assert.equal(session.body.user.username,'alice');
 assert.equal((await api.call('/api/workspace')).status,401);
 const state={...A.body.state,transactions:[C.transaction({type:'income',amount:'100.12',category:'Salary',date:'2026-12-01',description:'Test income'})]};
 const put=await api.call('/api/workspace',{method:'PUT',cookie:A.cookie,body:{state,revision:0}});
 assert.equal(put.status,200);assert.equal(put.body.revision,1);
 assert.equal((await api.call('/api/workspace',{cookie:B.cookie})).body.state.transactions.length,0);
 assert.equal((await api.call('/api/workspace',{method:'PUT',cookie:A.cookie,body:{state,revision:0}})).status,409);
 assert.equal((await api.call('/api/workspace',{method:'PUT',cookie:A.cookie,body:{state:{...state,transactions:[{...state.transactions[0],amount:-1}]},revision:1}})).status,400);
 assert.equal((await api.call('/api/workspace',{method:'PUT',cookie:A.cookie,body:{state,revision:1},withOrigin:false})).status,403);
 await api.close();api=await start(db);
 const L=await api.call('/api/login',{method:'POST',body:{username:'alice',password:'alice-test-123456'}});
 assert.equal(L.status,200);assert.equal(L.body.state.transactions[0].amount,10012);assert.equal(L.body.revision,1);
 assert.equal((await api.call('/api/logout',{method:'POST',cookie:L.cookie,body:{}})).status,200);
 assert.equal((await api.call('/api/workspace',{cookie:L.cookie})).status,401);
 }finally{await api.close();await fs.rm(dir,{recursive:true,force:true});}
});
test('local static server exposes assets but never database or internal source',async()=>{
 const api=await start(':memory:');
 try{
 for(const route of ['/','/styles.css','/app.js','/core.js','/account.js','/smart.js','/intelligence.js'])assert.equal((await fetch(api.origin+route)).status,200);
 for(const route of ['/data/smartspend.sqlite','/database.cjs','/serve.cjs','/tests/api.test.js'])assert.equal((await fetch(api.origin+route)).status,404);
 assert.equal((await api.call('/api/status')).body.accounts,true);
 }finally{await api.close();}
});
