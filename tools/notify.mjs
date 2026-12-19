// Tells each device that a new issue is out. Codes come from repository secrets (PUSH_PHONE, PUSH_DESKTOP).
import {webcrypto as C} from 'node:crypto';
const u=b=>Buffer.from(b).toString('base64url'),SUB='https://doopydoop364.github.io/the-308/';let sent=0,bad=0;
for(const name of['PUSH_PHONE','PUSH_DESKTOP']){const code=process.env[name]?.trim();if(!code){console.log(name,'not set up');continue}
 try{const {e,x,y,d}=JSON.parse(Buffer.from(code,'base64url')),url=new URL(e);if(url.protocol!=='https:'&&!process.env.PUSH_TEST)throw Error('bad address');
  const key=await C.subtle.importKey('jwk',{kty:'EC',crv:'P-256',x,y,d},{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  const body=u(JSON.stringify({typ:'JWT',alg:'ES256'}))+'.'+u(JSON.stringify({aud:url.origin,exp:Math.floor(Date.now()/1000)+12*3600,sub:SUB}));
  const jwt=body+'.'+u(await C.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,Buffer.from(body)));
  const pub=Buffer.concat([Buffer.from([4]),Buffer.from(x,'base64url'),Buffer.from(y,'base64url')]).toString('base64url');
  const r=await fetch(url,{method:'POST',headers:{Authorization:`vapid t=${jwt}, k=${pub}`,TTL:'43200',Urgency:'high'},signal:AbortSignal.timeout(20000)});
  if(r.ok){sent++;console.log(name,'sent')}else{bad++;console.log(name,r.status,r.status===404||r.status===410?'expired: open the app, turn saving on again and update the secret':(await r.text()).slice(0,200))}}
 catch(err){bad++;console.log(name,'failed:',err instanceof SyntaxError?'the code is incomplete':err.message)}}
console.log('sent',sent);if(bad)process.exit(1);
