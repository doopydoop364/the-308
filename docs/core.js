'use strict';
/* Shared by the page and the background worker, so both can download and save issues. */
const KINDS={weekday:'The 3:08',weekend:'Weekend'}, KEEP={weekday:5,weekend:3}, BASE=new URL('./',self.location).href;
const issueURL=(id,p)=>new URL('issue/'+id+'/'+p,BASE).href, isPage=p=>!p.startsWith('video/'), saved=(i,p)=>i.have[p]===i.files[p]?.h;
const te=new TextEncoder(), b64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const db=()=>new Promise((ok,no)=>{const r=indexedDB.open('the308',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const kv={async get(k,d){const c=await db();try{return await new Promise((ok,no)=>{const r=c.transaction('kv').objectStore('kv').get(k);r.onsuccess=()=>ok(r.result??d);r.onerror=()=>no(r.error)})}finally{c.close()}},
 async set(k,v){const c=await db();try{await new Promise((ok,no)=>{const t=c.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=ok;t.onerror=t.onabort=()=>no(t.error)})}finally{c.close()}}};

/* Each file is sealed to the reader's key; the host only ever holds scrambled data. */
async function readerKey(code,pub){const [x,y]=pub.split('.');return crypto.subtle.importKey('jwk',{kty:'EC',crv:'P-256',x,y,d:code,ext:true},{name:'ECDH',namedCurve:'P-256'},false,['deriveBits'])}
async function unseal(key,buf,aad){buf=new Uint8Array(buf);
 const eph=await crypto.subtle.importKey('raw',buf.slice(0,65),{name:'ECDH',namedCurve:'P-256'},false,[]);
 const bits=await crypto.subtle.deriveBits({name:'ECDH',public:eph},key,256);
 const hk=await crypto.subtle.importKey('raw',bits,'HKDF',false,['deriveKey']);
 const k=await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:buf.slice(0,65),info:te.encode('308-reader')},hk,{name:'AES-GCM',length:256},false,['decrypt']);
 return crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(65,77),additionalData:te.encode(aad)},k,buf.slice(77))}

/* Small changes so a saved page behaves inside the app. */
// SV changes whenever SHIM changes, so papers saved with an older one are prepared again.
const SV=3;
// Feedback and letters forms: in the app the page hands the answers to the app, which keeps them in an
// outbox and sends them to the letters inbox (worker/) as soon as there is signal. The inbox address and
// key come from the paper's sealed settings, never from the public files.
const SHIM=id=>{const kind=id.replace(/^\d{4}-\d\d-\d\d-/,''),date=id.slice(0,10);return `<style>.bar select{-webkit-appearance:none;appearance:none;min-width:0;flex:0 1 auto}.bar button{white-space:nowrap;flex:none;padding:0 7px!important}</style><script>(()=>{const P=${JSON.stringify(id+':')},S=Storage.prototype,g=S.getItem,s=S.setItem,r=S.removeItem;
S.getItem=function(k){return g.call(this,P+k)};S.setItem=function(k,v){return s.call(this,P+k,v)};S.removeItem=function(k){return r.call(this,P+k)};
addEventListener('click',e=>{const v=e.target.closest&&e.target.closest('.fvid a');if(v){e.preventDefault();e.stopPropagation();parent.postMessage('video','*');return}const a=e.target.closest&&e.target.closest('a[href^="http"]');if(a){a.target='_blank';a.rel='noopener noreferrer'}},true);
for(const t of['pointerdown','scroll','keydown'])addEventListener(t,()=>{try{parent.postMessage('touched','*')}catch{}},{capture:true,passive:true});
const K=${JSON.stringify(kind)},D=${JSON.stringify(date)};
const txt=n=>n?[...n.childNodes].filter(c=>c.nodeType===3).map(c=>c.textContent).join(' ').replace(/\\s+/g,' ').trim():'';
const forms={};addEventListener('message',e=>{const m=e.data;if(e.source!==parent||!m||m.t!=='letter-state'||!forms[m.id])return;const{f,say}=forms[m.id];
 if(m.state==='sent'){say('Sent. The next edition will read it.','#1F6B3A');f.reset()}else if(m.state==='queued'){say('Saved. It will send by itself once you have signal.','#1F6B3A');f.reset()}else say('This paper needs a quick update first. Open the app once with signal, then try again.','#B3261E')});
addEventListener('submit',e=>{const f=e.target;if(!f||(f.id!=='fb'&&f.id!=='lt'))return;e.preventDefault();e.stopImmediatePropagation();
 const st=f.querySelector('[role=status]'),say=(t,c)=>{if(st){st.style.color=c||'#6B6A63';st.textContent=t}},out=[];
 for(const el of f.elements){const ty=(el.type||'').toLowerCase();if(el.tagName==='FIELDSET'||el.tagName==='BUTTON'||ty==='submit'||ty==='button')continue;
  if((ty==='radio'||ty==='checkbox')&&!el.checked)continue;const fs=el.closest('fieldset'),lg=fs&&fs.querySelector('legend');
  let v=el.tagName==='SELECT'?(el.options[el.selectedIndex]||{}).text:el.value,lab;v=String(v||'').trim();if(!v)continue;
  if(ty==='radio'||ty==='checkbox'){lab=lg?lg.textContent.trim():el.name;v=(el.closest('label')||{}).textContent||v}
  else lab=txt(el.closest('label'))||(lg&&lg.textContent.trim())||el.placeholder||el.name||el.id;
  out.push([lab,String(v).trim()])}
 if(!out.length)return say('Nothing to send yet.');
 const id=(crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random().toString(36).slice(2)).replace(/[^\\w-]/g,'');forms[id]={f,say};say('Sending…');
 parent.postMessage({t:'letter',rec:{id,paper:K,edition:D,at:new Date().toISOString(),fields:out}},location.origin)},true)})()<\/script>`};
const prep=(id,html)=>/<head[^>]*>/i.test(html)?html.replace(/<head[^>]*>/i,m=>m+SHIM(id)):SHIM(id)+html;
async function keep(id,path,type,buf){const c=await caches.open('issues');let body=buf;
 if(path==='index.html')body=te.encode(prep(id,new TextDecoder().decode(buf)));
 await c.put(issueURL(id,path),new Response(body,{headers:{'Content-Type':type,'Content-Length':String(body.byteLength)}}))}

async function pull(url,ms){const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(ms)});if(!r.ok)throw Error('HTTP '+r.status);return r}
const getIndex=async()=>(await pull('index.json',12000)).json();
/* on.step(text), on.page(issue, changed, isNew, reprepared), on.video(issue), on.hold() = id to keep even if it has aged out */
// A code can open one paper or both: the key for each is checked separately.
async function matchCode(text,ix){const parts=text.trim().split('.').filter(Boolean),got={};if(!parts.length)return null;
 for(const p of parts){let hit=false;for(const k of Object.keys(KINDS))try{await unseal(await readerKey(p,ix.keys[k].pub),b64(ix.keys[k].check),'check');got[k]=p;hit=true}catch{}if(!hit)return null}return got}
// Small sealed settings per paper (the feedback address). Failing here never stops a download.
async function settings(ix,key){try{const cfg={};for(const k in key){const c=ix.cfg?.[k];if(c)cfg[k]=JSON.parse(new TextDecoder().decode(await unseal(key[k],await(await pull('data/'+c.h+'.bin',20000)).arrayBuffer(),'cfg/'+k)))}await kv.set('cfg',cfg)}catch(e){console.warn('settings',e)}}
// Letters waiting for signal. Each keeps its own id, so a resend never makes a second copy.
async function sendLetters(){return(self.navigator.locks?navigator.locks.request('letters',go):go());
 async function go(){const box=await kv.get('outbox',[]);if(!box.length)return{};const cfg=await kv.get('cfg',{}),done={};
  for(const r of box){const c=cfg[r.paper];if(!c?.url||!c?.key)continue;
   try{const res=await fetch(c.url,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({...r,key:c.key}),signal:AbortSignal.timeout(15000)});
    if(res.ok)done[r.id]='sent';else if(res.status===400||res.status===413)done[r.id]='dropped'}catch{}}
  if(Object.keys(done).length){const now=await kv.get('outbox',[]);await kv.set('outbox',now.filter(r=>!done[r.id]))}return done}}
async function queueLetter(r){const cfg=await kv.get('cfg',{});if(!cfg[r.paper]?.url)return'nocfg';const box=await kv.get('outbox',[]);box.push(r);await kv.set('outbox',box);
 const d=await sendLetters();return d[r.id]==='sent'?'sent':'queued'}
async function download(on={}){const code=await kv.get('key');if(!code)return null;const lib=await kv.get('lib',{});
 const ix=await getIndex(),key={};for(const k in code)key[k]=await readerKey(code[k],ix.keys[k].pub);
 const want=Object.keys(code).flatMap(k=>ix.issues.filter(i=>i.kind===k).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,KEEP[k])).sort((a,b)=>b.date.localeCompare(a.date)).map(w=>{const o=lib[w.id],have={...(o?.have)},re=!!o&&o.sv!==SV&&have['index.html']===w.files['index.html']?.h;if(o?.sv!==SV)delete have['index.html'];return{...w,have,re}});
 await settings(ix,key);
 const file=async(i,p)=>{const f=i.files[p];for(let n=0;;n++)try{await keep(i.id,p,f.t,await unseal(key[i.kind],await(await pull('data/'+f.h+'.bin',90000)).arrayBuffer(),i.id+'/'+p));i.have[p]=f.h;return}
  catch(e){if(n>=2||!navigator.onLine)throw e;await new Promise(r=>setTimeout(r,800*2**n))}};
 // Reading comes first: every paper's text downloads before any video.
 for(const pages of[true,false])for(const i of want){const todo=Object.keys(i.files).filter(p=>isPage(p)===pages&&!saved(i,p)),isNew=!lib[i.id];
  if(todo.length)on.step?.(pages?i:null);
  for(const p of todo){await file(i,p);if(!pages)await kv.set('lib',lib)}
  if(pages){const re=i.re&&todo.length===1;delete i.re;i.sv=SV;lib[i.id]=i;await kv.set('lib',lib);on.page?.(i,todo.length>0&&!re,isNew,re)}else if(todo.length)on.video?.(i)}
 const c=await caches.open('issues'),hold=on.hold?.();
 for(const id of Object.keys(lib))if(!want.some(w=>w.id===id)&&id!==hold){delete lib[id];for(const r of await c.keys())if(r.url.startsWith(issueURL(id,'')))await c.delete(r)}
 await kv.set('lib',lib);return lib}
// Only one download at a time, whether the page or the background worker started it.
const locked=f=>self.navigator.locks?navigator.locks.request('download',f):f();
