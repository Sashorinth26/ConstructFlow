'use strict';
// LOCAL, single-user teaching demo. Never expose to the internet.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const E=require('./engine');
const store=path.join(__dirname,'demo-data.json');
const index=path.join(__dirname,'ConstructFlow_Working_Prototype.html');
let state;
try {state=JSON.parse(fs.readFileSync(store,'utf8'));if(state.version!==1)throw new Error('version');} catch{state=E.seed();}
function save(next){const tmp=store+'.tmp';fs.writeFileSync(tmp,JSON.stringify(next,null,2),{mode:0o600});fs.renameSync(tmp,store);state=next;}
function send(res,status,body,type='application/json; charset=utf-8'){res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(type.startsWith('application/json')?JSON.stringify(body):body);}
async function jsonBody(req){if(!String(req.headers['content-type']||'').startsWith('application/json'))throw new E.AppError('Use application/json.',415,'MEDIA_TYPE');let chunks=[],n=0;for await(const c of req){n+=c.length;if(n>32000)throw new E.AppError('Request too large.',413,'TOO_LARGE');chunks.push(c)}try{return JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new E.AppError('Malformed JSON.',400,'INVALID_JSON')}}
const server=http.createServer(async(req,res)=>{
 try{
  // Protect the local-demo origin; this is not production auth or a public-facing server.
  const allowed=new Set(['127.0.0.1:4173','localhost:4173']);
  if(!allowed.has(req.headers.host))return send(res,403,{error:{message:'Local demo only.'}});
  if(req.headers.origin&&!['http://127.0.0.1:4173','http://localhost:4173'].includes(req.headers.origin))return send(res,403,{error:{message:'Unexpected origin.'}});
  const url=new URL(req.url,'http://127.0.0.1:4173');
  if(req.method==='GET'&&(url.pathname==='/'||url.pathname==='/ConstructFlow_Working_Prototype.html'))return send(res,200,fs.readFileSync(index),'text/html; charset=utf-8');
  if(req.method==='GET'&&url.pathname==='/api/state')return send(res,200,{state});
  if(req.method==='POST'&&url.pathname==='/api/action'){
   const b=await jsonBody(req);
   if(!b||typeof b.action!=='string'||!['All','Procurement','Inventory','Site','Finance'].includes(b.role))throw new E.AppError('Invalid demo action or role.');
   // Each request after body parsing executes synchronously. Only commit after validation succeeds.
   const out=E.apply(state,b.action,b.payload,b.role);save(out.state);return send(res,200,{state,record:out.record});
  }
  if(req.method==='POST'&&url.pathname==='/api/reset'){await jsonBody(req);save(E.seed());return send(res,200,{state});}
  send(res,404,{error:{message:'Route not found.',code:'NOT_FOUND'}});
 }catch(e){const known=e instanceof E.AppError;if(!known)console.error('Demo error:',e.message);if(!res.headersSent)send(res,known?e.status:500,{error:{message:known?e.message:'Unexpected demo backend error.',code:known?e.code:'INTERNAL_ERROR'}});}
});
server.listen(4173,'127.0.0.1',()=>console.log('ConstructFlow local demo: http://127.0.0.1:4173\nSynthetic demo only. Press Ctrl+C to stop.'));
