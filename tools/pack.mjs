// Publishes an issue into the app. No packages needed (Node 20+).
//   node tools/pack.mjs init <site> <private-code-file>      makes the unlock codes (once)
//   node tools/pack.mjs add  <site> <weekday|weekend> <YYYY-MM-DD> <folder>
//   node tools/pack.mjs stamp <site>                         after changing app files
//   node tools/pack.mjs config <site> <weekday|weekend> <file.json>   seals that paper's small settings (the feedback address)
// "add" needs only the public key in index.json, so whatever runs it never holds the unlock code.
import fs from 'node:fs';import path from 'node:path';import {webcrypto as C,createHash} from 'node:crypto';
const [,,cmd,site,...a]=process.argv,te=new TextEncoder(),EC={name:'ECDH',namedCurve:'P-256'},ixf=path.join(site||'','index.json');
const read=()=>JSON.parse(fs.readFileSync(ixf)),write=o=>fs.writeFileSync(ixf,JSON.stringify(o,null,1)+'\n');
const TYPES={'.html':'text/html; charset=utf-8','.mp3':'audio/mpeg','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.js':'text/javascript','.css':'text/css'};
async function seal(pub,buf,aad){const [x,y]=pub.split('.'),to=await C.subtle.importKey('jwk',{kty:'EC',crv:'P-256',x,y},EC,false,[]);
 const e=await C.subtle.generateKey(EC,false,['deriveBits']),raw=new Uint8Array(await C.subtle.exportKey('raw',e.publicKey));
 const hk=await C.subtle.importKey('raw',await C.subtle.deriveBits({name:'ECDH',public:to},e.privateKey,256),'HKDF',false,['deriveKey']);
 const k=await C.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:raw,info:te.encode('308-reader')},hk,{name:'AES-GCM',length:256},false,['encrypt']);
 const iv=C.getRandomValues(new Uint8Array(12));return Buffer.concat([raw,iv,new Uint8Array(await C.subtle.encrypt({name:'AES-GCM',iv,additionalData:te.encode(aad)},k,buf))])}
const walk=(d,b=d)=>fs.readdirSync(d,{withFileTypes:true}).flatMap(f=>f.isDirectory()?walk(path.join(d,f.name),b):[path.relative(b,path.join(d,f.name)).split(path.sep).join('/')]);
if(cmd==='init'){if(fs.existsSync(ixf))throw Error('already set up');const keys={},code={};
 for(const kind of['weekday','weekend']){const k=await C.subtle.generateKey(EC,true,['deriveBits']),j=await C.subtle.exportKey('jwk',k.privateKey),pub=j.x+'.'+j.y;code[kind]=j.d;keys[kind]={pub,check:(await seal(pub,te.encode('308'),'check')).toString('base64')}}
 fs.writeFileSync(a[0],`both ${code.weekday}.${code.weekend}\nweekend ${code.weekend}\n`,{mode:0o600,flag:'wx'});write({v:2,keys,issues:[]});console.log('unlock codes written to',a[0])}
else if(cmd==='add'){const [kind,date,dir]=a;if(!/^week(day|end)$/.test(kind)||!/^\d{4}-\d\d-\d\d$/.test(date)||!dir)throw Error('usage: add <site> <weekday|weekend> <YYYY-MM-DD> <folder>');
 const ix=read(),id=date+'-'+kind,files={};if(!fs.existsSync(path.join(dir,'index.html')))throw Error('no index.html in '+dir);fs.mkdirSync(path.join(site,'data'),{recursive:true});
 for(const p of walk(dir)){const t=TYPES[path.extname(p)];if(!t)throw Error('unexpected file '+p);const buf=fs.readFileSync(path.join(dir,p)),h=createHash('sha256').update(id+'/'+p+'\0').update(buf).digest('hex').slice(0,24),out=path.join(site,'data',h+'.bin');
  if(!fs.existsSync(out))fs.writeFileSync(out,await seal(ix.keys[kind].pub,buf,id+'/'+p));files[p]={h,t,n:buf.length}}
 ix.issues=ix.issues.filter(i=>i.id!==id).concat({id,kind,date,files});
 const keep={weekday:5,weekend:3};ix.issues=Object.keys(keep).flatMap(k=>ix.issues.filter(i=>i.kind===k).sort((x,y)=>y.date.localeCompare(x.date)).slice(0,keep[k]));
 const used=new Set(ix.issues.flatMap(i=>Object.values(i.files).map(f=>f.h+'.bin')).concat(Object.values(ix.cfg||{}).map(c=>c.h+'.bin')));for(const f of fs.readdirSync(path.join(site,'data')))if(!used.has(f))fs.unlinkSync(path.join(site,'data',f));
 write(ix);console.log('added',id,Object.keys(files).length,'files')}
else if(cmd==='stamp'){const h=createHash('sha256');for(const f of['index.html','app.css','app.js','core.js','manifest.webmanifest','weekend.webmanifest'])h.update(fs.readFileSync(path.join(site,f)));const v=h.digest('hex').slice(0,10),f=path.join(site,'sw.js');fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace(/shell-[\w]+'/,`shell-${v}'`));console.log('version',v)}
else if(cmd==='config'){const [kind,file]=a;if(!/^week(day|end)$/.test(kind)||!file)throw Error('usage: config <site> <weekday|weekend> <file.json>');
 const ix=read(),buf=fs.readFileSync(file);JSON.parse(buf);const h=createHash('sha256').update('cfg/'+kind+'\0').update(buf).digest('hex').slice(0,24);fs.mkdirSync(path.join(site,'data'),{recursive:true});
 const old=ix.cfg?.[kind]?.h;fs.writeFileSync(path.join(site,'data',h+'.bin'),await seal(ix.keys[kind].pub,buf,'cfg/'+kind));(ix.cfg??={})[kind]={h};
 if(old&&old!==h&&!ix.issues.some(i=>Object.values(i.files).some(f=>f.h===old)))fs.rmSync(path.join(site,'data',old+'.bin'),{force:true});write(ix);console.log('sealed settings for',kind)}
else throw Error('init, add, config or stamp');
