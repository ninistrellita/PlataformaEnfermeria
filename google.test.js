import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {createGoogle} from './google.js';

test('el selector de Google vincula estado, nonce y PKCE a la credencial verificada',async()=>{
  const client='client.apps.googleusercontent.com';
  const origin='http://localhost:3000';
  const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  const key={...publicKey.export({format:'jwk'}),kid:'test-key',use:'sig',alg:'RS256'};
  const now=Date.now();
  let claims={};
  let tokenBody;
  const jwt=()=>{
    const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
    const message=encode({kid:key.kid,alg:'RS256'})+'.'+encode(claims);
    return message+'.'+sign('RSA-SHA256',Buffer.from(message),privateKey).toString('base64url');
  };
  const google=createGoogle(client,'test-secret',origin,{now:()=>now,fetcher:async(url,options)=>{
    if(url.endsWith('/certs'))return Response.json({keys:[key]},{headers:{'cache-control':'max-age=600'}});
    tokenBody=options.body;
    return Response.json({id_token:jwt()});
  }});
  const flow=google.start('teacher');
  assert.equal(flow.url.searchParams.get('prompt'),'select_account');
  assert.equal(flow.url.searchParams.get('redirect_uri'),origin+'/auth/google/callback');
  assert.equal(flow.url.searchParams.get('state'),flow.state);
  assert.equal(flow.url.searchParams.get('code_challenge'),createHash('sha256').update(flow.verifier).digest('base64url'));
  const valid={iss:'https://accounts.google.com',aud:client,exp:now/1000+60,nonce:flow.nonce,sub:'123',email:'estudiante@gmail.com',email_verified:true,name:'Estudiante'};
  claims=valid;
  assert.deepEqual(await google.exchange('code',flow),{sub:'123',email:'estudiante@gmail.com',name:'Estudiante'});
  assert.equal(tokenBody.get('code_verifier'),flow.verifier);
  for(const changes of [{email_verified:false},{aud:'other'},{nonce:'other'},{exp:0},{iss:'https://example.com'},{email:'someone@example.com'}]){
    claims={...valid,...changes};
    await assert.rejects(google.exchange('code',flow),/claims rejected/);
  }
  claims={...valid,email:'someone@school.edu',hd:'school.edu'};
  assert.equal((await google.exchange('code',flow)).email,'someone@school.edu');
});
