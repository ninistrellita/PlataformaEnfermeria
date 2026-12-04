import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('Google registra una solicitud, bloquea el acceso y deja entrar después de la aprobación', {timeout:20000},async t=>{
  const folder=mkdtempSync(join(tmpdir(),'aula-oauth-'));
  const clientId='test.apps.googleusercontent.com';
  const preload=`
    import {generateKeyPairSync,sign} from 'node:crypto';
    const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
    const original=globalThis.fetch;
    globalThis.fetch=async(url,options)=>{
      if(url==='https://www.googleapis.com/oauth2/v3/certs')return Response.json({keys:[{...publicKey.export({format:'jwk'}),kid:'integration'}]});
      if(url!=='https://oauth2.googleapis.com/token')return original(url,options);
      const [nonce,email]=options.body.get('code').split(':');
      const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
      const message=encode({kid:'integration',alg:'RS256'})+'.'+encode({nonce,email,sub:email,iss:'https://accounts.google.com',aud:process.env.GOOGLE_CLIENT_ID,exp:Date.now()/1000+60,email_verified:true});
      return Response.json({id_token:message+'.'+sign('RSA-SHA256',Buffer.from(message),privateKey).toString('base64url')});
    };
  `;
  const configuredOrigin='http://localhost:3000';
  const child=spawn(process.execPath,['--import','data:text/javascript;base64,'+Buffer.from(preload).toString('base64'),'server.js'],{
    env:{...process.env,NODE_ENV:'test',ENABLE_TEST_PASSWORD_AUTH:'0',APP_ORIGIN:configuredOrigin,HOST:'127.0.0.1',PORT:'0',DATABASE_PATH:join(folder,'test.sqlite'),ADMIN_EMAIL:'admin@gmail.com',GOOGLE_CLIENT_ID:clientId,GOOGLE_CLIENT_SECRET:'test-secret'},
    stdio:['ignore','pipe','inherit']
  });
  const exited=once(child,'exit');
  t.after(async()=>{child.kill();await exited;rmSync(folder,{recursive:true,force:true});});
  const [line]=await Promise.race([once(child.stdout,'data'),exited.then(()=>{throw Error('El servidor no arrancó.');})]);
  const origin='http://127.0.0.1:'+String(line).trim().split(' ').at(-1);
  const request=(path,options={})=>fetch(origin+path,{redirect:'manual',...options});
  const auth=async(intent,email)=>{
    const started=await request('/auth/google?intent='+intent);
    const chooser=new URL(started.headers.get('location'));
    assert.equal(chooser.hostname,'accounts.google.com');
    assert.equal(chooser.searchParams.get('prompt'),'select_account');
    const cookie=started.headers.getSetCookie()[0].split(';')[0];
    const state=chooser.searchParams.get('state'),nonce=chooser.searchParams.get('nonce');
    const query=new URLSearchParams({state,code:nonce+':'+email});
    const callback='/auth/google/callback?'+query;
    if(intent==='student'){
      assert.equal((await request(callback)).headers.get('location'),'/?auth=error');
      assert.equal((await request(callback.replace(state,'wrong'),{headers:{Cookie:cookie}})).headers.get('location'),'/?auth=error');
    }
    const completed=await request(callback,{headers:{Cookie:cookie}});
    assert.equal((await request(callback,{headers:{Cookie:cookie}})).headers.get('location'),'/?auth=error');
    return {location:completed.headers.get('location'),session:completed.headers.getSetCookie().find(c=>c.startsWith('aula='))?.split(';')[0]};
  };
  const getState=async cookie=>(await request('/api/state',{headers:{Cookie:cookie||''}})).json();
  const admin=await auth('login','admin@gmail.com');
  assert.equal((await getState(admin.session)).user.role,'admin');
  assert.equal((await auth('login','student@gmail.com')).location,'/?auth=unregistered');
  assert.equal((await auth('student','student@gmail.com')).location,'/?auth=pending');
  assert.equal((await auth('login','student@gmail.com')).session,undefined);
  const [pending]=(await getState(admin.session)).requests;
  assert.equal(pending.email,'student@gmail.com');
  assert.equal((await request('/api/review',{method:'POST',headers:{Cookie:admin.session,Origin:configuredOrigin,'Content-Type':'application/json'},body:JSON.stringify({id:pending.id,status:'approved',role:'student'})})).status,200);
  const student=await auth('login','student@gmail.com');
  assert.equal(student.location,'/');
  assert.equal((await getState(student.session)).user.role,'student');
});
