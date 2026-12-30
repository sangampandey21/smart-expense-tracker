'use strict';
const {DatabaseSync}=require('node:sqlite');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {promisify}=require('node:util');
const C=require('./core.js');
const scrypt=promisify(crypto.scrypt);
const SESSION_MS=7*24*60*60*1000;
const hashToken=token=>crypto.createHash('sha256').update(token).digest('hex');
const passwordKey=(password,salt)=>scrypt(password,salt,32,{N:16384,r:8,p:1,maxmem:64*1024*1024});
function credentials(input){
 const username=typeof input?.username==='string'?input.username.trim():'';
 const password=typeof input?.password==='string'?input.password:'';
 if(!/^[A-Za-z0-9][A-Za-z0-9_.-]{2,31}$/.test(username))throw Object.assign(Error('Choose a username of 3–32 letters, numbers, dots, underscores or hyphens.'),{status:400});
 if(password.length<10||password.length>128)throw Object.assign(Error('Use a password of 10–128 characters.'),{status:400});
 return {username,password};
}
const tables={
 transactions:{table:'transactions',columns:['id','type','amount','category','date','description']},
 budgets:{table:'budgets',columns:['id','month','category','limit']},
 goals:{table:'goals',columns:['id','name','target','saved','targetDate']},
 recurring:{table:'recurring',columns:['id','name','type','category','amount','nextDate','frequency','preferredDay']}
};
function openStore(filename){
 if(filename!==':memory:'){fs.mkdirSync(path.dirname(filename),{recursive:true,mode:0o700});}
 const db=new DatabaseSync(filename);
 if(filename!==':memory:')try{fs.chmodSync(filename,0o600);}catch{}
 db.exec(`
 PRAGMA foreign_keys=ON;
 PRAGMA busy_timeout=5000;
 PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS users (
   id INTEGER PRIMARY KEY, username TEXT NOT NULL COLLATE NOCASE UNIQUE,
   salt TEXT NOT NULL, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL
 );
 CREATE TABLE IF NOT EXISTS sessions (
   token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   expires_at INTEGER NOT NULL
 );
 CREATE INDEX IF NOT EXISTS session_owner_idx ON sessions(user_id);
 CREATE TABLE IF NOT EXISTS workspaces (
   user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, revision INTEGER NOT NULL DEFAULT 0,
   theme TEXT NOT NULL CHECK(theme IN ('dark','light')), demo INTEGER NOT NULL CHECK(demo IN (0,1))
 );
 CREATE TABLE IF NOT EXISTS transactions (
   user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, position INTEGER NOT NULL, id TEXT NOT NULL,
   type TEXT NOT NULL CHECK(type IN ('income','expense')), amount INTEGER NOT NULL CHECK(amount>0), category TEXT NOT NULL,
   date TEXT NOT NULL, description TEXT NOT NULL, PRIMARY KEY(user_id,id)
 );
 CREATE INDEX IF NOT EXISTS txn_owner_date_idx ON transactions(user_id,date);
 CREATE TABLE IF NOT EXISTS budgets (
   user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, position INTEGER NOT NULL, id TEXT NOT NULL,
   month TEXT NOT NULL, category TEXT NOT NULL, "limit" INTEGER NOT NULL CHECK("limit">0),
   PRIMARY KEY(user_id,id), UNIQUE(user_id,month,category)
 );
 CREATE TABLE IF NOT EXISTS goals (
   user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, position INTEGER NOT NULL, id TEXT NOT NULL,
   name TEXT NOT NULL, target INTEGER NOT NULL CHECK(target>0), saved INTEGER NOT NULL CHECK(saved>=0),
   targetDate TEXT NOT NULL, PRIMARY KEY(user_id,id)
 );
 CREATE TABLE IF NOT EXISTS recurring (
   user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, position INTEGER NOT NULL, id TEXT NOT NULL,
   name TEXT NOT NULL, type TEXT NOT NULL CHECK(type IN ('income','expense')), category TEXT NOT NULL,
   amount INTEGER NOT NULL CHECK(amount>0), nextDate TEXT NOT NULL, frequency TEXT NOT NULL CHECK(frequency IN ('weekly','monthly','yearly')),
   preferredDay INTEGER NOT NULL CHECK(preferredDay BETWEEN 1 AND 31), PRIMARY KEY(user_id,id)
 );
 `);
 const userByName=db.prepare('SELECT id, username, salt, password_hash FROM users WHERE username=? COLLATE NOCASE');
 function registerUser(username,salt,key){
  db.exec('BEGIN IMMEDIATE');
  try{
   const inserted=db.prepare('INSERT INTO users(username,salt,password_hash,created_at) VALUES(?,?,?,?)').run(username,salt.toString('hex'),key.toString('hex'),Date.now());
   const id=Number(inserted.lastInsertRowid);
   db.prepare('INSERT INTO workspaces(user_id,theme,demo) VALUES(?,?,?)').run(id,'dark',0);
   db.exec('COMMIT');return {id,username};
  }catch(e){db.exec('ROLLBACK');if(userByName.get(username))throw Object.assign(Error('That username is already registered.'),{status:409});throw e;}
 }
 async function register(input){const {username,password}=credentials(input);const salt=crypto.randomBytes(16),key=await passwordKey(password,salt);return registerUser(username,salt,key);}
 async function login(input){
  let parsed;try{parsed=credentials(input);}catch{throw Object.assign(Error('Incorrect username or password.'),{status:401});}
  const user=userByName.get(parsed.username);
  const salt=user?Buffer.from(user.salt,'hex'):Buffer.alloc(16,42);
  const key=await passwordKey(parsed.password,salt),target=user?Buffer.from(user.password_hash,'hex'):Buffer.alloc(32,83);
  if(!crypto.timingSafeEqual(key,target)||!user)throw Object.assign(Error('Incorrect username or password.'),{status:401});
  return {id:user.id,username:user.username};
 }
 function issueSession(id){
  const token=crypto.randomBytes(32).toString('base64url'),expiry=Date.now()+SESSION_MS;
  db.prepare('DELETE FROM sessions WHERE expires_at<=?').run(Date.now());
  db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').run(hashToken(token),id,expiry);
  return token;
 }
 function session(token){
  if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))return null;
  return db.prepare('SELECT u.id,u.username FROM sessions s JOIN users u ON u.id=s.user_id WHERE token_hash=? AND expires_at>?').get(hashToken(token),Date.now())||null;
 }
 function revoke(token){if(typeof token==='string'&&/^[A-Za-z0-9_-]{43}$/.test(token))db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hashToken(token));}
 const quote=x=>'"'+x+'"';
 const readStatements=Object.fromEntries(Object.entries(tables).map(([k,v])=>[k,db.prepare('SELECT '+v.columns.map(quote).join(',')+' FROM '+v.table+' WHERE user_id=? ORDER BY position')]));
 const writeStatements=Object.fromEntries(Object.entries(tables).map(([k,v])=>[k,db.prepare('INSERT INTO '+v.table+' (user_id,position,'+v.columns.map(quote).join(',')+') VALUES('+Array(v.columns.length+2).fill('?').join(',')+')')]));
 function workspace(userId){
  const meta=db.prepare('SELECT revision,theme,demo FROM workspaces WHERE user_id=?').get(userId);
  if(!meta)throw Object.assign(Error('Workspace not found.'),{status:404});
  const state={version:2,theme:meta.theme,demo:!!meta.demo};
  for(const k of Object.keys(tables))state[k]=readStatements[k].all(userId).map(x=>({...x}));
  return {revision:meta.revision,state:C.validateState(state)};
 }
 function saveWorkspace(userId,input,revision){
  if(!Number.isSafeInteger(revision)||revision<0)throw Object.assign(Error('Invalid workspace revision.'),{status:400});
  let state;try{state=C.validateState(input);}catch(e){throw Object.assign(Error(e.message),{status:400});}
  db.exec('BEGIN IMMEDIATE');
  try{
   const updated=db.prepare('UPDATE workspaces SET revision=revision+1,theme=?,demo=? WHERE user_id=? AND revision=?').run(state.theme,Number(state.demo),userId,revision);
   if(updated.changes!==1)throw Object.assign(Error('Workspace changed in another tab. Reload before saving again.'),{status:409});
   for(const [k,v] of Object.entries(tables)){
    db.prepare('DELETE FROM '+v.table+' WHERE user_id=?').run(userId);
    state[k].forEach((x,i)=>writeStatements[k].run(userId,i,...v.columns.map(c=>x[c])));
   }
   db.exec('COMMIT');return {revision:revision+1,state};
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 return {db,register,login,issueSession,session,revoke,workspace,saveWorkspace,close:()=>db.close()};
}
module.exports={openStore,SESSION_MS};
