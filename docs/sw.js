/* Keeps the app and every saved issue working with no connection. */
const SHELL='shell-615af52bd0', FILES=['./','app.css','app.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
const SCOPE=new URL('./',self.location).href;
self.addEventListener('install',e=>e.waitUntil(caches.open(SHELL).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('shell-')&&n!==SHELL).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||!u.href.startsWith(SCOPE))return;
 const p=u.href.slice(SCOPE.length).split(/[?#]/)[0];
 if(p.startsWith('data/')||p==='index.json')return;
 if(p.startsWith('issue/'))return e.respondWith(issue(e.request,SCOPE+p));
 e.respondWith(caches.open(SHELL).then(c=>c.match(p===''||p==='index.html'?SCOPE:SCOPE+p)).then(r=>r||fetch(e.request)))});
async function issue(req,url){const r=await(await caches.open('issues')).match(url);
 if(!r)return new Response(url.endsWith('.html')?'<!doctype html><html data-missing=1><meta name=viewport content="width=device-width"><body style="font:16px/1.5 -apple-system,sans-serif;color:#6B6A63;text-align:center;padding:60px 24px">This video hasn’t downloaded yet. It will appear here when you’re back online.':'',{status:200,headers:{'Content-Type':'text/html; charset=utf-8'}});
 // Safari only plays audio when the server answers range requests.
 const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range')||'');if(!m)return r;
 const b=await r.blob(),n=b.size;let s,t;if(m[1]===''){s=Math.max(0,n-+m[2]);t=n-1}else{s=+m[1];t=m[2]?Math.min(+m[2],n-1):n-1}
 if(s>t||s>=n)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+n}});
 return new Response(b.slice(s,t+1),{status:206,headers:{'Content-Type':r.headers.get('Content-Type'),'Content-Range':`bytes ${s}-${t}/${n}`,'Content-Length':String(t-s+1),'Accept-Ranges':'bytes'}})}
