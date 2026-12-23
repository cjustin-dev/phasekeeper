// Replays the white screen of 2026-12-23: an update taken while a deploy was still rolling out, and the recovery from it.
// BUILDS is a folder with four copies of dist: old (a8c5531), bad (the commit before public/sw-heal.js), fix (that commit), next (any later change).
// Then: BUILDS=... PLAYWRIGHT=/path/to/playwright node tools/rollout.mjs chromium (or firefox), and read the nine lines: only line 3 may say WHITE, and the open page must be left alone.
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const root = process.env.BUILDS;
let dir='old', hole=null, spa=true; const T={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const srv=http.createServer((q,r)=>{ let u=new URL(q.url,'http://x').pathname; if(u.startsWith('/api/')){r.writeHead(200,{'content-type':'application/json'});return r.end(u.endsWith('unlock')?'{"ok":true}':'{"seq":0,"more":false,"docs":[]}');} if(u==='/')u='/index.html'; let f=path.join(root,dir,u); if(hole&&hole.test(u)||!fs.existsSync(f)){ if(!spa){r.writeHead(404);return r.end('Not found');} f=path.join(root,dir,'index.html'); } r.writeHead(200,{'content-type':T[path.extname(f)],'cache-control':'public, max-age=0, must-revalidate'}); r.end(fs.readFileSync(f)); }).listen(8790);
const b=await pw[process.argv[2]].launch(); const c=await b.newContext({viewport:{width:412,height:883}}); let p=await c.newPage();
const see=async()=>{ try{return (await p.innerText('body')).includes('New game')?'app':'WHITE';}catch{return 'WHITE';} }; const w=(ms)=>new Promise(r=>setTimeout(r,ms)); const U='http://localhost:8790/';
const js=()=>p.evaluate(()=>document.querySelector('script[src*=index]')?.src.split('/').pop()).catch(()=>'?');
await p.goto(U); await w(2500); await p.fill('#passcode','x'); await p.getByRole('button',{name:'Unlock',exact:true}).click(); await w(800); await p.reload(); await w(1000); console.log('1 old version          ', await see(), await js());
dir='bad'; hole=/assets\/index-.*\.js$/; await p.reload(); await w(2500); const up=p.getByText('A new version is ready'); console.log('2 offered update        ', await up.count()); await up.click({timeout:5000}); await w(2500);
hole=null; await p.reload(); await w(1500); console.log('3 updated mid-rollout  ', await see(), '(the reported bug)');
dir='fix'; spa=false; await p.reload().catch(()=>{}); await w(5000); console.log('4 fixed version, one reload, then wait', await see(), await js());
await p.reload(); await w(1500); console.log('5 reload again         ', await see(), await js());
dir='next'; hole=/assets\/index-.*\.js$/; await p.reload(); await w(2500); console.log('6 next, file missing   ', await see(), 'offered', await p.getByText('A new version is ready').count());
spa=true; await p.reload(); await w(2500); console.log('7 next, wrong contents ', await see(), 'offered', await p.getByText('A new version is ready').count());
hole=null; spa=false; await p.evaluate(()=>{window.__same=1; return navigator.serviceWorker.getRegistration().then((r)=>r.update())}); await w(3000); console.log('  the open page was   ', await p.evaluate(()=>window.__same?'left alone':'RELOADED')); const u2=p.getByText('A new version is ready'); console.log('8 next, all there      ', await see(), 'offered', await u2.count()); await u2.click({timeout:5000}); await w(2500); console.log('9 updated              ', await see(), await js());
await b.close(); srv.close();
