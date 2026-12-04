
import {createServer} from 'node:http';
import {createHash,randomBytes,scrypt as derive,timingSafeEqual,randomUUID} from 'node:crypto';
import {promisify} from 'node:util';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {createGoogle,opaque} from './google.js';
import {modules as starter} from './course.js';
import {apply,emptyState,fail,text,view} from './academic.js';

const scrypt=promisify(derive);
const digest=token=>createHash('sha256').update(token).digest('hex');
const emailOf=value=>text(value,254).toLowerCase();
const validEmail=value=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const validPassword=value=>typeof value==='string'&&value.length>=12&&value.length<=128;
const maxAge=12*60*60;
const dbPath=process.env.DATABASE_PATH||'data/aula.sqlite';
const secure=process.env.NODE_ENV==='production';
const origin=process.env.APP_ORIGIN;
const localAuth=process.env.NODE_ENV==='test'&&process.env.ENABLE_TEST_PASSWORD_AUTH==='1';
const googleId=process.env.GOOGLE_CLIENT_ID,googleSecret=process.env.GOOGLE_CLIENT_SECRET;
if((googleId||googleSecret)&&(!googleId||!googleSecret||!origin))throw Error('Configura GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET y APP_ORIGIN.');
const google=googleId?createGoogle(googleId,googleSecret,origin):null;
if(secure&&(!origin||!origin.startsWith('https://')))throw new Error('Configura APP_ORIGIN con el origen HTTPS del portal.');
mkdirSync(dirname(resolve(dbPath)),{recursive:true});
const db=new DatabaseSync(dbPath);
db.exec(`
  PRAGMA busy_timeout=5000;
  PRAGMA foreign_keys=ON;
  PRAGMA journal_mode=WAL;
  CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL, role TEXT NOT NULL, requested_role TEXT NOT NULL,
    status TEXT NOT NULL, created TEXT NOT NULL, reviewed TEXT
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id), expires INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS oauth_flows (
    token TEXT PRIMARY KEY, state TEXT NOT NULL, nonce TEXT NOT NULL,
    verifier TEXT NOT NULL, intent TEXT NOT NULL, expires INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS academic (id INTEGER PRIMARY KEY, payload TEXT NOT NULL);
`);
const run=(sql,...args)=>db.prepare(sql).run(...args);
const get=(sql,...args)=>db.prepare(sql).get(...args);
const all=(sql,...args)=>db.prepare(sql).all(...args);
const stamp=()=>new Date().toISOString();
if(!all('PRAGMA table_info(accounts)').some(column=>column.name==='google_sub')){
  db.exec('ALTER TABLE accounts ADD COLUMN google_sub TEXT');
}
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS accounts_google_sub ON accounts(google_sub) WHERE google_sub IS NOT NULL");
async function passwordHash(password){
  const salt=randomBytes(16).toString('hex');
  return `${salt}:${(await scrypt(password,salt,64)).toString('hex')}`;
}
async function matches(password,encoded){
  const [salt,hash]=encoded.split(':');
  return timingSafeEqual(await scrypt(password,salt,64),Buffer.from(hash,'hex'));
}
const admin=get("SELECT id FROM accounts WHERE role='admin'");
if(!admin){
  const email=emailOf(process.env.ADMIN_EMAIL),password=process.env.ADMIN_PASSWORD;
  if(!validEmail(email))throw new Error('Configura ADMIN_EMAIL con el correo de Google del administrador.');
  if(localAuth&&!validPassword(password))throw new Error('La cuenta de prueba requiere ADMIN_PASSWORD.');
  run("INSERT INTO accounts (id,name,email,password,role,requested_role,status,created) VALUES (?,?,?,?,?,?,?,?)",
    randomUUID(),'Administración académica',email,localAuth?await passwordHash(password):'','admin','admin','approved',stamp());
}
run('INSERT OR IGNORE INTO academic VALUES (1,?)',JSON.stringify(emptyState(starter.map(m=>({...m,lessons:m.lessons.map(l=>({...l,start:'14:00',end:'17:00'}))})))));
const dummyHash=localAuth?await passwordHash(randomUUID()):null;
const load=()=>JSON.parse(get('SELECT payload FROM academic WHERE id=1').payload);
const roster=()=>all("SELECT id,name FROM accounts WHERE role='student' AND status='approved' ORDER BY name,id");
const requests=()=>all("SELECT id,name,email,requested_role,status,role,created,reviewed FROM accounts WHERE role!='admin' ORDER BY created DESC");
const account=a=>({id:a.id,name:a.name,email:a.email,role:a.role});
function snapshot(a,d=load()){
  return {user:account(a),data:view(d,a,roster()),requests:a.role==='admin'?requests():[]};
}
function transact(task){
  db.exec('BEGIN IMMEDIATE');
  try{const value=task();db.exec('COMMIT');return value;}
  catch(error){db.exec('ROLLBACK');throw error;}
}
const files=Object.fromEntries(Object.entries({
  '/':['index.html','text/html; charset=utf-8'],
  '/app.js':['app.js','text/javascript; charset=utf-8'],
  '/style.css':['style.css','text/css; charset=utf-8'],
  '/logo.png':['logo.png','image/png']
}).map(([url,[name,type]])=>[url,{content:readFileSync(new URL(`./public/${name}`,import.meta.url)),type}]));
const limits=new Map();
function limit(ip){
  const now=Date.now();
  for(const [key,entry] of limits)if(entry.until<=now)limits.delete(key);
  const entry=limits.get(ip)||{count:0,until:now+60_000};
  if(++entry.count>20)fail('Espera un minuto antes de volver a intentar.',429);
  limits.set(ip,entry);
}
async function body(req){
  if(req.headers['content-type']?.split(';')[0]!=='application/json')fail('Formato de solicitud inválido.',415);
  let size=0;
  const chunks=[];
  for await(const chunk of req){
    size+=chunk.length;
    if(size>160_000)fail('La solicitud es demasiado grande.',413);
    chunks.push(chunk);
  }
  try{
    const value=JSON.parse(Buffer.concat(chunks));
    if(!value||Array.isArray(value)||typeof value!=='object')throw new Error();
    return value;
  }catch{fail('Solicitud inválida.');}
}
const sessionToken=req=>req.headers.cookie?.match(/(?:^|;\s*)aula=([0-9a-f]{64})(?:;|$)/)?.[1];
const cookie=(token,age)=>`aula=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure?'; Secure':''}`;
function send(res,status,result){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(result));
}
function establishSession(res,id,session){
  const credential=randomBytes(32).toString('hex');
  transact(()=>{
    run('DELETE FROM sessions WHERE expires<=?',Date.now());
    if(session)run('DELETE FROM sessions WHERE token=?',session);
    run('INSERT INTO sessions VALUES (?,?,?)',digest(credential),id,Date.now()+maxAge*1000);
  });
  res.appendHeader('Set-Cookie',cookie(credential,maxAge));
}
function redirect(res,location){
  res.writeHead(303,{Location:location,'Cache-Control':'no-store'});
  res.end();
}
const flowCookie=(token,age)=>`aula_google=${token}; Path=/auth/google/callback; HttpOnly; SameSite=Lax; Max-Age=${age}${secure||origin?.startsWith('https:')?'; Secure':''}`;
function resolveGoogleAccount(identity,intent){
  return transact(()=>{
    const linked=get('SELECT * FROM accounts WHERE google_sub=?',identity.sub);
    if(linked)return linked;
    const existing=get('SELECT * FROM accounts WHERE email=?',identity.email);
    if(existing){
      if(existing.google_sub)return null;
      const status=existing.role==='admin'||existing.status==='rejected'?existing.status:'pending';
      run('UPDATE accounts SET google_sub=?,password=?,status=? WHERE id=?',identity.sub,'',status,existing.id);
      return get('SELECT * FROM accounts WHERE id=?',existing.id);
    }
    if(intent==='login')return null;
    const id='ENF-'+randomBytes(5).toString('hex').toUpperCase();
    run('INSERT INTO accounts (id,name,email,password,role,requested_role,status,created,google_sub) VALUES (?,?,?,?,?,?,?,?,?)',
      id,identity.name,identity.email,'','student',intent,'pending',stamp(),identity.sub);
    return get('SELECT * FROM accounts WHERE id=?',id);
  });
}
async function googleRoute(req,res,path,session){
  if(!google)return redirect(res,'/?auth=unavailable');
  const params=new URL(req.url,origin).searchParams;
  if(path==='/auth/google'){
    limit(req.socket.remoteAddress);
    const intent=params.get('intent')||'login';
    if(!['login','student','teacher'].includes(intent))return redirect(res,'/?auth=error');
    const flow=google.start(intent),token=opaque();
    transact(()=>{
      run('DELETE FROM oauth_flows WHERE expires<=?',Date.now());
      run('INSERT INTO oauth_flows VALUES (?,?,?,?,?,?)',digest(token),flow.state,flow.nonce,flow.verifier,flow.intent,flow.expires);
    });
    res.appendHeader('Set-Cookie',flowCookie(token,600));
    return redirect(res,flow.url.href);
  }
  const token=req.headers.cookie?.match(/(?:^|;\s*)aula_google=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1];
  const state=params.get('state'),code=params.get('code');
  if(!token||!state)return redirect(res,'/?auth=error');
  const flow=transact(()=>{
    const row=get('SELECT * FROM oauth_flows WHERE token=? AND state=? AND expires>?',digest(token),state,Date.now());
    if(row)run('DELETE FROM oauth_flows WHERE token=?',row.token);
    return row;
  });
  if(!flow)return redirect(res,'/?auth=error');
  res.appendHeader('Set-Cookie',flowCookie('',0));
  if(!code)return redirect(res,'/?auth=cancelled');
  let identity;
  try{identity=await google.exchange(code,flow);}
  catch{return redirect(res,'/?auth=invalid');}
  const target=resolveGoogleAccount(identity,flow.intent);
  if(!target)return redirect(res,'/?auth=unregistered');
  if(target.status!=='approved')return redirect(res,'/?auth='+target.status);
  establishSession(res,target.id,session);
  return redirect(res,'/');
}
export const server=createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  const path=(req.url||'/').split('?')[0];
  try{
    if(req.method==='GET'&&Object.hasOwn(files,path)){
      const {content,type}=files[path];
      res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache'});
      return res.end(content);
    }
    const token=sessionToken(req);
    const session=token&&digest(token);
    const candidate=session&&get("SELECT a.* FROM accounts a JOIN sessions s ON a.id=s.account WHERE s.token=? AND s.expires>? AND a.status='approved'",session,Date.now());
    const a=candidate&&(localAuth||candidate.google_sub)?candidate:null;
    if(req.method==='GET'&&['/auth/google','/auth/google/callback'].includes(path))return await googleRoute(req,res,path,session);
    if(req.method==='GET'&&path==='/api/state')return send(res,200,a?snapshot(a):{user:null,googleEnabled:Boolean(google)});
    if(['/api/register','/api/login'].includes(path)&&!localAuth)fail('El acceso al portal se realiza con Google.',404);
    if(req.method!=='POST')fail('Ruta no disponible.',404);
    if(req.headers.origin!==(origin||`http://${req.headers.host}`))fail('Origen de solicitud inválido.',403);
    if(['/api/register','/api/login'].includes(path))limit(req.socket.remoteAddress);
    const v=await body(req);
    if(path==='/api/register'){
      const email=emailOf(v.email),name=text(v.name,100),role=v.role;
      if(!validEmail(email)||!name||!validPassword(v.password)||!['student','teacher'].includes(role))fail('Ingresa un nombre, un correo, un rol válido y una contraseña de al menos 12 caracteres.');
      const hashed=await passwordHash(v.password);
      run("INSERT INTO accounts (id,name,email,password,role,requested_role,status,created) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING",
        ('ENF-'+randomBytes(5).toString('hex').toUpperCase()),name,email,hashed,'student',role,'pending',stamp());
      return send(res,202,{message:'Si el correo es nuevo, la solicitud quedó en la bandeja de administración.'});
    }
    if(path==='/api/login'){
      const target=get('SELECT * FROM accounts WHERE email=?',emailOf(v.email));
      const verified=validPassword(v.password)&&await matches(v.password,target?.password||dummyHash);
      if(!target||!verified)fail('Correo o contraseña incorrectos.',401);
      const fresh=get('SELECT * FROM accounts WHERE id=?',target.id);
      if(fresh.status!=='approved')fail(fresh.status==='pending'?'Tu solicitud está pendiente de aprobación.':'Tu solicitud fue rechazada.',403);
      establishSession(res,fresh.id,session);
      return send(res,200,snapshot(fresh));
    }
    if(path==='/api/logout'){
      if(session)run('DELETE FROM sessions WHERE token=?',session);
      res.setHeader('Set-Cookie',cookie('',0));
      return send(res,200,{user:null});
    }
    if(!a)fail('Inicia sesión para continuar.',401);
    if(path==='/api/review'){
      if(a.role!=='admin')fail('Esta acción es exclusiva de administración.',403);
      if(!['approved','rejected'].includes(v.status)||!['student','teacher'].includes(v.role)||typeof v.id!=='string')fail('Decisión inválida.');
      const result=run("UPDATE accounts SET status=?,role=?,reviewed=? WHERE id=? AND status='pending'",v.status,v.role,stamp(),v.id);
      if(!result.changes)fail('La solicitud ya fue revisada o no existe.',409);
      return send(res,200,{...snapshot(a),message:'Decisión registrada.'});
    }
    if(path==='/api/action'){
      const result=transact(()=>{
        const d=load(),message=apply(d,a,roster(),v.action,v);
        run('UPDATE academic SET payload=? WHERE id=1',JSON.stringify(d));
        return {...snapshot(a,d),message};
      });
      return send(res,200,result);
    }
    fail('Ruta no disponible.',404);
  }catch(error){
    if(!error.status)console.error(error);
    if(!res.headersSent)send(res,error.status||500,{message:error.status?error.message:'No se pudo completar la solicitud.'});
  }
});
server.listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1',()=>console.log(`Aula disponible en el puerto ${server.address().port}`));
