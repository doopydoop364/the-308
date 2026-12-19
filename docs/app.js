'use strict';
const $=id=>document.getElementById(id), KINDS={weekday:'The 3:08',weekend:'Weekend'}, KEEP={weekday:5,weekend:3};
const store={get(k,d){try{return JSON.parse(localStorage.getItem('app:'+k))??d}catch{return d}},set(k,v){localStorage.setItem('app:'+k,JSON.stringify(v))}};
const BASE=new URL('./',location.href), issueURL=(id,p)=>new URL('issue/'+id+'/'+p,BASE).href;
let lib=store.get('lib',{}), cur=null, view='page', touched=false, busy=false, note='';
const isPage=p=>!p.startsWith('video/');
const list=k=>Object.values(lib).filter(i=>!k||i.kind===k).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
const saved=(i,p)=>i.have[p]===i.files[p]?.h, hasVideo=i=>!!i.files['video/index.html'];
const full=i=>Object.keys(i.files).every(p=>saved(i,p));
const nice=d=>new Date(d+'T12:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});

/* ---- crypto: each file is sealed to the reader's key; the host only ever holds scrambled data ---- */
const b64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)), te=new TextEncoder();
async function readerKey(code,pub){const [x,y]=pub.split('.');return crypto.subtle.importKey('jwk',{kty:'EC',crv:'P-256',x,y,d:code,ext:true},{name:'ECDH',namedCurve:'P-256'},false,['deriveBits'])}
async function open(key,buf,aad){buf=new Uint8Array(buf);
 const eph=await crypto.subtle.importKey('raw',buf.slice(0,65),{name:'ECDH',namedCurve:'P-256'},false,[]);
 const bits=await crypto.subtle.deriveBits({name:'ECDH',public:eph},key,256);
 const hk=await crypto.subtle.importKey('raw',bits,'HKDF',false,['deriveKey']);
 const k=await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:buf.slice(0,65),info:te.encode('308-reader')},hk,{name:'AES-GCM',length:256},false,['decrypt']);
 return crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(65,77),additionalData:te.encode(aad)},k,buf.slice(77))}

/* ---- changes made to a saved page so it behaves inside the app ---- */
const SHIM=id=>`<style>.bar select{-webkit-appearance:none;appearance:none;min-width:0;flex:0 1 auto}.bar button{white-space:nowrap;flex:none;padding:0 7px!important}</style><script>(()=>{const P=${JSON.stringify(id+':')},S=Storage.prototype,g=S.getItem,s=S.setItem,r=S.removeItem;
S.getItem=function(k){return g.call(this,P+k)};S.setItem=function(k,v){return s.call(this,P+k,v)};S.removeItem=function(k){return r.call(this,P+k)};
addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[href^="http"]');if(a){a.target='_blank';a.rel='noopener noreferrer'}},true);
for(const t of['pointerdown','scroll','keydown'])addEventListener(t,()=>{try{parent.postMessage('touched','*')}catch{}},{capture:true,passive:true});
addEventListener('DOMContentLoaded',()=>{for(const i of['fb','lt']){const f=document.getElementById(i);if(!f)continue;const p=document.createElement('p');p.style.cssText='color:#6B6A63';p.textContent='Feedback can\\u2019t be sent from the offline app. Open this paper in Claude to send it.';f.replaceWith(p)}})})()<\/script>`;
const prep=(id,html)=>/<head[^>]*>/i.test(html)?html.replace(/<head[^>]*>/i,m=>m+SHIM(id)):SHIM(id)+html;
async function keep(id,path,type,buf){const c=await caches.open('issues');let body=buf;
 if(path==='index.html')body=te.encode(prep(id,new TextDecoder().decode(buf)));
 await c.put(issueURL(id,path),new Response(body,{headers:{'Content-Type':type,'Content-Length':String(body.byteLength)}}))}

/* ---- screen ---- */
function paint(){const k=cur?.kind||'weekday', all=list();
 for(const b of document.querySelectorAll('nav [data-k]'))b.setAttribute('aria-pressed',b.dataset.k===k);
 $('issues').replaceChildren(...list(k).map(i=>new Option(nice(i.date),i.id,false,i.id===cur?.id)));
 $('issues').hidden=!cur;$('video').hidden=!(cur&&cur.kind==='weekend'&&hasVideo(cur));$('video').textContent=view==='video'?'Paper':'Video';
 const newer=cur&&list(cur.kind)[0], s=$('status');s.className='';s.dataset.do='sync';
 if(cur&&newer.id!==cur.id&&newer.fresh){s.textContent='New issue ready';s.className='act';s.dataset.do='new'}
 else if(cur?.stale){s.textContent='Updated, tap to reload';s.className='act';s.dataset.do='reload'}
 else if(busy)s.textContent=note||'Checking…';
 else if(cur)s.textContent=note||(full(cur)?'Saved offline':'Video not saved');
 else s.textContent=note;
 document.querySelector('nav').hidden=document.querySelector('header').hidden=!cur&&!store.get('key');
 $('paper').hidden=!cur;const e=$('empty');e.hidden=!!cur;if(cur)return;
 const locked=!store.get('key');$('unlock').hidden=!locked;
 $('eh').textContent=locked?'Unlock your papers':all.length?'':'No papers saved yet';
 $('ep').textContent=locked?'Paste the code once on each device. After that the app opens straight to the latest issue.':'Connect to the internet and they will download here.'}
function show(i,v='page'){cur=i;view=v;if(i){i.fresh=false;i.stale=false;$('paper').src=issueURL(i.id,v==='video'?'video/index.html':'index.html');store.set('lib',lib)}paint()}

/* ---- download ---- */
async function pull(url,ms){const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(ms)});if(!r.ok)throw Error('HTTP '+r.status);return r}
const getIndex=async()=>(await pull('index.json',12000)).json();
async function file(key,i,p){const f=i.files[p];for(let n=0;;n++)try{
  const buf=await open(key,await(await pull('data/'+f.h+'.bin',90000)).arrayBuffer(),i.id+'/'+p);
  await keep(i.id,p,f.t,buf);i.have[p]=f.h;store.set('lib',lib);return}catch(e){if(n>=2||!navigator.onLine)throw e;await new Promise(r=>setTimeout(r,800*2**n))}}
async function sync(){if(busy||!store.get('key'))return;busy=true;note='';paint();
 try{const ix=await getIndex(),key=await readerKey(store.get('key'),ix.pub);
  const want=Object.keys(KINDS).flatMap(k=>ix.issues.filter(i=>i.kind===k).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,KEEP[k])).sort((a,b)=>b.date.localeCompare(a.date));
  const next=want.map(w=>({...w,have:{...(lib[w.id]?.have)},fresh:lib[w.id]?.fresh??true}));
  // Reading comes first: every paper's text downloads before any video.
  for(const pages of[true,false])for(const i of next){const todo=Object.keys(i.files).filter(p=>isPage(p)===pages&&!saved(i,p));
   if(!pages&&!lib[i.id])continue;
   if(todo.length){note=pages?'Getting '+nice(i.date)+'…':'Getting video…';paint()}
   for(const p of todo){await file(key,i,p)}
   if(pages){const was=lib[i.id];lib[i.id]=i;if(cur?.id===i.id){cur=i;if(todo.length&&was)i.stale=true}store.set('lib',lib);
    if(!cur||(!touched&&i.date>cur.date))show(i);else paint()}
   else if(todo.length&&cur?.id===i.id)reviveVideo()}
  const c=await caches.open('issues');
  for(const i of list())if(!want.some(w=>w.id===i.id)&&i.id!==cur?.id){delete lib[i.id];for(const r of await c.keys())if(r.url.startsWith(issueURL(i.id,'')))await c.delete(r);
   for(const k of Object.keys(localStorage))if(k.startsWith(i.id+':'))localStorage.removeItem(k)}
  store.set('lib',lib);note=''}
 catch(e){console.warn('sync',e);note=cur?(full(cur)?'Offline, saved':'Offline, text saved'):'Can’t connect';if(e.name==='QuotaExceededError')note='Storage is full'}
 busy=false;paint()}
function reviveVideo(){try{if(view==='video')return void($('paper').src=$('paper').src);const f=$('paper').contentDocument.querySelector('iframe.vid');if(f&&f.contentDocument.documentElement.dataset.missing)f.contentWindow.location.reload()}catch{}}

/* ---- events ---- */
addEventListener('message',e=>{if(e.data==='touched'&&e.origin===location.origin)touched=true});
$('issues').onchange=e=>{touched=true;show(lib[e.target.value])};
$('video').onclick=()=>show(cur,view==='video'?'page':'video');
for(const b of document.querySelectorAll('nav [data-k]'))b.onclick=()=>{touched=true;const i=list(b.dataset.k)[0];if(i&&!(cur?.kind===b.dataset.k&&view==='page'&&cur.id===i.id))show(i)};
$('status').onclick=e=>{const d=e.currentTarget.dataset.do;if(d==='new')show(list(cur.kind)[0]);else if(d==='reload')show(cur,view);else sync()};
$('unlock').onsubmit=async e=>{e.preventDefault();const v=$('code').value.trim();$('uerr').textContent='';
 let ix;try{ix=await getIndex()}catch{$('uerr').textContent='Can’t connect. Unlocking needs the internet the first time.';return}
 try{await open(await readerKey(v,ix.pub),b64(ix.check),'check')}catch{$('uerr').textContent='That code doesn’t match. Copy the whole code and try again.';return}
 store.set('key',v);$('code').value='';navigator.storage?.persist?.();paint();sync()};
addEventListener('online',sync);setInterval(()=>{if(!document.hidden||matchMedia('(min-width:800px)').matches)sync()},10*60*1000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
(async()=>{const start=list()[0];
 if(!('serviceWorker'in navigator)){$('empty').hidden=false;$('eh').textContent='This browser can’t save papers';$('ep').textContent='Use Safari on iPhone, or Chrome, Edge or Brave on a computer, with private browsing off.';return}
 paint();await navigator.serviceWorker.register('sw.js');await navigator.serviceWorker.ready;if(start)show(start);sync()})();
