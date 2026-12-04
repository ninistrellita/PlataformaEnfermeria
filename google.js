import {createHash,createPublicKey,randomBytes,verify} from 'node:crypto';

const authorization='https://accounts.google.com/o/oauth2/v2/auth';
const tokenEndpoint='https://oauth2.googleapis.com/token';
const jwksEndpoint='https://www.googleapis.com/oauth2/v3/certs';
const ttl=10*60*1000;
export const opaque=()=>randomBytes(32).toString('base64url');

export function createGoogle(clientId,clientSecret,origin,{fetcher=fetch,now=Date.now}={}){
  const redirectUri=new URL('/auth/google/callback',origin).href;
  let cache;
  async function keys(refresh=false){
    if(!refresh&&cache&&cache.until>now())return cache.jwks;
    const response=await fetcher(jwksEndpoint,{signal:AbortSignal.timeout(8000),redirect:'error'});
    if(!response.ok)throw Error('Google JWKS unavailable');
    const {keys:jwks}=await response.json();
    if(!Array.isArray(jwks))throw Error('Invalid Google JWKS');
    const maxAge=Number(/\bmax-age=(\d+)/.exec(response.headers.get('cache-control')||'')?.[1]||0);
    cache={jwks,until:now()+Math.min(maxAge,3600)*1000};
    return jwks;
  }
  function start(intent){
    const state=opaque(),nonce=opaque(),verifier=opaque();
    const codeChallenge=createHash('sha256').update(verifier).digest('base64url');
    const url=new URL(authorization);
    url.search=new URLSearchParams({
      client_id:clientId,redirect_uri:redirectUri,response_type:'code',scope:'openid email profile',
      prompt:'select_account',state,nonce,code_challenge:codeChallenge,code_challenge_method:'S256'
    });
    return {url,state,nonce,verifier,intent,expires:now()+ttl};
  }
  async function exchange(code,flow){
    const response=await fetcher(tokenEndpoint,{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
      body:new URLSearchParams({code,client_id:clientId,client_secret:clientSecret,
        redirect_uri:redirectUri,grant_type:'authorization_code',code_verifier:flow.verifier})
    });
    if(!response.ok)throw Error('Google rejected authorization code');
    const {id_token:token}=await response.json();
    if(typeof token!=='string'||token.length>12000)throw Error('Invalid ID token');
    const chunks=token.split('.');
    if(chunks.length!==3)throw Error('Invalid ID token');
    const [header,payload,signature]=chunks;
    const {kid,alg}=JSON.parse(Buffer.from(header,'base64url'));
    if(alg!=='RS256'||typeof kid!=='string')throw Error('Invalid ID token header');
    const find=items=>items.find(k=>k.kid===kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig'));
    const key=find(await keys())||find(await keys(true));
    if(!key||!verify('RSA-SHA256',Buffer.from(header+'.'+payload),createPublicKey({key,format:'jwk'}),Buffer.from(signature,'base64url')))throw Error('Invalid signature');
    const claims=JSON.parse(Buffer.from(payload,'base64url'));
    const email=typeof claims.email==='string'?claims.email.trim().toLowerCase():'';
    const authoritative=email.endsWith('@gmail.com')||(typeof claims.hd==='string'&&claims.hd.length>0);
    if(!['https://accounts.google.com','accounts.google.com'].includes(claims.iss)||claims.aud!==clientId||
      (claims.azp!==undefined&&claims.azp!==clientId)||!Number.isFinite(claims.exp)||claims.exp<=now()/1000||
      claims.nonce!==flow.nonce||typeof claims.sub!=='string'||!claims.sub||claims.sub.length>255||
      claims.email_verified!==true||!authoritative||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
      throw Error('Google account claims rejected');
    }
    return {sub:claims.sub,email,name:typeof claims.name==='string'?claims.name.trim().slice(0,100)||email:email};
  }
  return {start,exchange};
}
