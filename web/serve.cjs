'use strict';
/* Dependency-free local static server. This is not a financial API or database. */
const http=require('node:http');
const path=require('node:path');
const fs=require('node:fs/promises');
const port=Number(process.env.PORT||8000);
const assets=new Map([
  ['/',['index.html','text/html; charset=utf-8']],
  ['/index.html',['index.html','text/html; charset=utf-8']],
  ['/styles.css',['styles.css','text/css; charset=utf-8']],
  ['/core.js',['core.js','text/javascript; charset=utf-8']],
  ['/app.js',['app.js','text/javascript; charset=utf-8']]
]);
http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405,{Allow:'GET, HEAD'});return res.end('Method not allowed');}
  const asset=assets.get(url.pathname);
  if(!asset){res.writeHead(404);return res.end('Not found');}
  try{
    const data=await fs.readFile(path.join(__dirname,asset[0]));
    res.writeHead(200,{'Content-Type':asset[1],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});
    res.end(req.method==='HEAD'?undefined:data);
  }catch{res.writeHead(500);res.end('Unable to read app file');}
}).listen(port,'127.0.0.1',()=>console.log('Smart Expense Tracker: http://127.0.0.1:'+port));
