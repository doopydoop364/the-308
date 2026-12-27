'use strict';
const $=id=>document.getElementById(id);
const local={get(k,d){try{return JSON.parse(localStorage.getItem('app:'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('app:'+k,JSON.stringify(v))}catch{}}};
let worker=false, turn=0, urls=[], lib={}, keys=null, hasKey=false, cur=null, view='page', touched=false, busy=false, note='', seen=local.get('seen',{}), stale=false;
const list=k=>Object.values(lib).filter(i=>!k||i.kind===k).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
const hasVideo=i=>!!i.files['video/index.html'], full=i=>Object.keys(i.files).every(p=>saved(i,p));
const nice=d=>new Date(d+'T12:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});

function paint(){const k=cur?.kind||'weekday', both=!!(keys?.weekday&&keys?.weekend);
 document.querySelectorAll('nav [data-k]').forEach(b=>b.hidden=!both);$('auto').hidden=!keys?.weekday||!worker;
 for(const b of document.querySelectorAll('nav [data-k]'))b.setAttribute('aria-pressed',b.dataset.k===k);
 $('issues').replaceChildren(...list(k).map(i=>new Option(nice(i.date),i.id,false,i.id===cur?.id)));
 $('issues').hidden=!cur;$('video').hidden=!(cur&&cur.kind==='weekend'&&hasVideo(cur));$('video').textContent=view==='video'?'Paper':'Video';
 const newer=cur&&list(cur.kind)[0], s=$('status');s.className='';s.dataset.do='sync';
 if(cur&&newer.id!==cur.id&&!seen[newer.id]){s.textContent='New issue ready';s.className='act';s.dataset.do='new'}
 else if(cur&&stale){s.textContent='Updated, tap to reload';s.className='act';s.dataset.do='reload'}
 else if(busy)s.textContent=note||'Checking…';
 else if(cur)s.textContent=note||(!worker?'Needs internet here':full(cur)?'Saved offline':'Video not saved');
 else s.textContent=note;
 document.querySelector('header').hidden=!cur&&!hasKey;document.querySelector('nav').hidden=!hasKey||(!both&&$('video').hidden);
 $('paper').hidden=!cur;$('empty').hidden=!!cur;if(cur)return;
 $('unlock').hidden=hasKey;$('eh').textContent=hasKey?'No papers saved yet':'Unlock your papers';
 $('ep').textContent=hasKey?'Connect to the internet and they will download here.':'Paste the code once on each device. After that the app opens straight to the latest issue.'}
function show(i,v='page'){cur=i;view=v;if(i){stale=false;seen[i.id]=1;local.set('seen',seen);if(worker){$('paper').removeAttribute('srcdoc');$('paper').src=issueURL(i.id,v==='video'?'video/index.html':'index.html')}else direct(i,v)}paint()}
// Some browsers block the background worker. Then show the saved copy straight from storage.
async function direct(i,v){const t=++turn,c=await caches.open('issues'),get=p=>c.match(issueURL(i.id,p)),made=[];
 const media=async p=>{const r=await get(p);if(!r)return'';const u=URL.createObjectURL(await r.blob());made.push(u);return u};
 const video=async()=>{const r=await get('video/index.html');if(!r||!saved(i,'video/audio/voice.mp3')||!saved(i,'video/audio/music.mp3'))return'<p style="font:16px/1.5 sans-serif;color:#6B6A63;text-align:center;padding:60px 24px">This video hasn’t downloaded yet.</p>';
  const a=await media('video/audio/voice.mp3'),b=await media('video/audio/music.mp3');return(await r.text()).replace('src="audio/voice.mp3"',()=>`src="${a}"`).replace('src="audio/music.mp3"',()=>`src="${b}"`)};
 let h;if(v==='video')h=await video();else{h=await(await get('index.html'))?.text()??'';
  if(h.includes('src="video/index.html#embed"')){const x=(await video()).replace("location.hash=='#embed'",'true').replace(/&/g,'&amp;').replace(/"/g,'&quot;');h=h.replace('src="video/index.html#embed"',()=>`srcdoc="${x}"`)}}
 if(t!==turn)return made.forEach(URL.revokeObjectURL);urls.forEach(URL.revokeObjectURL);urls=made;$('paper').srcdoc=h}

async function sync(){sendLetters().catch(()=>{});if(busy||!hasKey)return;busy=true;note='';paint();
 try{await locked(async()=>{lib=await download({hold:()=>cur?.id,
   step:i=>{note=i?'Getting '+nice(i.date)+'…':'Getting video…';paint()},
   page:(i,changed,isNew,re)=>{lib[i.id]=i;if(cur?.id===i.id){cur=i;if(re&&!touched)return show(i,view);if(changed&&!isNew||re)stale=true}if(!cur||(!touched&&i.date>cur.date))show(i);else paint()},
   video:i=>{if(cur?.id===i.id)reviveVideo()}})||lib});
  if(cur&&lib[cur.id])cur=lib[cur.id];
  for(const k of Object.keys(localStorage)){const m=/^(\d{4}-\d\d-\d\d-week\w+):/.exec(k);if(m&&!lib[m[1]])localStorage.removeItem(k)}
  for(const id of Object.keys(seen))if(!lib[id])delete seen[id];local.set('seen',seen);note=''}
 catch(e){console.warn('sync',e);note=cur?(full(cur)?'Offline, saved':'Offline, text saved'):'Can’t connect';if(e.name==='QuotaExceededError')note='Storage is full'}
 busy=false;paint()}
function reviveVideo(){if(!worker){if(touched){stale=true;paint()}else show(cur,view);return}try{if(view==='video')return void($('paper').src=$('paper').src);const f=$('paper').contentDocument.querySelector('iframe.vid');if(f&&f.contentDocument.documentElement.dataset.missing)f.contentWindow.location.reload()}catch{}}

/* ---- saving in the background: a push message wakes the worker, which downloads the new issue ---- */
const REPO='https://github.com/doopydoop364/the-308/settings/secrets/actions/new', b64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
async function autoPanel(msg=''){const ready='PushManager'in window&&'Notification'in window, a=await kv.get('auto');
 const sub=ready?await(await navigator.serviceWorker.ready).pushManager.getSubscription():null, on=!!(a&&sub&&sub.endpoint===a.e);
 $('aon').hidden=!ready||on||Notification.permission==='denied';$('acode').hidden=!on;
 if(on){$('code2').value=b64u(te.encode(JSON.stringify(a)));$('sname').textContent=ios?'PUSH_PHONE':'PUSH_DESKTOP';$('slink').href=REPO}
 $('ap').textContent=!ready?(ios?'Add the app to your Home Screen and open it from there. Then this can be turned on.':'This browser can’t save papers in the background.'):on?'This device is ready. Give GitHub this code once so it knows where to send new issues.':Notification.permission==='denied'?'Notifications are blocked for this app. Allow them in your device’s settings, then come back here.':'When a new paper is out, you’ll get a notification and it will save itself, even if the app is closed.';
 $('amsg').textContent=msg}
$('auto').onclick=()=>{$('adlg').showModal();autoPanel()};
$('aon').onclick=async()=>{try{if(await Notification.requestPermission()!=='granted')return autoPanel('Notifications weren’t allowed, so nothing was turned on.');
  const k=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign']),j=await crypto.subtle.exportKey('jwk',k.privateKey),raw=await crypto.subtle.exportKey('raw',k.publicKey),pm=(await navigator.serviceWorker.ready).pushManager;
  await(await pm.getSubscription())?.unsubscribe();const sub=await pm.subscribe({userVisibleOnly:true,applicationServerKey:new Uint8Array(raw)});
  await kv.set('auto',{e:sub.endpoint,x:j.x,y:j.y,d:j.d});autoPanel()}catch(e){console.warn(e);autoPanel('That didn’t work. Check your connection and try again.')}};
$('acopy').onclick=async()=>{try{await navigator.clipboard.writeText($('code2').value);$('amsg').textContent='Copied.'}catch{$('code2').select();$('amsg').textContent='Select the code and copy it.'}};

/* ---- events ---- */
addEventListener('message',e=>{if(e.origin!==location.origin)return;if(e.data?.t==='letter'&&e.source){const src=e.source,id=e.data.rec?.id;queueLetter(e.data.rec).then(state=>src.postMessage({t:'letter-state',id,state},location.origin)).catch(()=>src.postMessage({t:'letter-state',id,state:'queued'},location.origin));return}if(e.data==='touched')touched=true;if(e.data==='video'&&cur&&hasVideo(cur))show(cur,'video')});
$('issues').onchange=e=>{touched=true;show(lib[e.target.value])};
$('video').onclick=()=>show(cur,view==='video'?'page':'video');
for(const b of document.querySelectorAll('nav [data-k]'))b.onclick=()=>{touched=true;const i=list(b.dataset.k)[0];if(i&&!(cur?.kind===b.dataset.k&&view==='page'&&cur.id===i.id))show(i)};
$('status').onclick=e=>{const d=e.currentTarget.dataset.do;if(d==='new')show(list(cur.kind)[0]);else if(d==='reload')show(cur,view);else sync()};
async function unlock(v){$('uerr').textContent='';
 let ix;try{ix=await getIndex()}catch{$('uerr').textContent='Can’t connect. Unlocking needs the internet the first time.';return}
 const got=await matchCode(v,ix);if(!got){$('uerr').textContent='That code doesn’t match. Copy the whole code and try again.';return}
 await kv.set('key',got);keys=got;hasKey=true;$('code').value='';navigator.storage?.persist?.();paint();sync()}
$('unlock').onsubmit=e=>{e.preventDefault();unlock($('code').value)};
addEventListener('online',sync);document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
setInterval(()=>{if(!document.hidden||matchMedia('(min-width:800px)').matches)sync()},10*60*1000);
(async()=>{
 if(!('serviceWorker'in navigator)){$('empty').hidden=false;$('eh').textContent='This browser can’t save papers';$('ep').textContent='Use Safari on iPhone, or Chrome, Edge or Brave on a computer, with private browsing off.';return}
 navigator.serviceWorker.onmessage=async e=>{if(e.data==='saved'){lib=await kv.get('lib',{});const n=list()[0];if(cur&&lib[cur.id])cur=lib[cur.id];if(n&&(!cur||(!touched&&n.date>cur.date)))show(n);else paint()}};
 lib=await kv.get('lib',{});keys=await kv.get('key');hasKey=!!keys;paint();
 try{await navigator.serviceWorker.register('sw.js');await navigator.serviceWorker.ready;worker=true}catch(e){console.warn('worker',e);worker=!!(await navigator.serviceWorker.getRegistration().catch(()=>null))?.active}
 const n=list()[0];if(n)show(n);
 // A family link carries its code after the #, which browsers never send to the website.
 const m=/^#code=([\w.-]+)$/.exec(location.hash);if(m&&!hasKey)await unlock(m[1]);else sync();
 if(m&&!ios)history.replaceState(null,'',location.pathname+location.search)})();
