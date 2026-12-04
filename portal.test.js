
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('el curso protege los roles y conserva el flujo académico', {timeout:20000}, async t=>{
  const folder=mkdtempSync(join(tmpdir(),'aula-enfermeria-'));
  const password='Prueba-local-12!';
  const child=spawn(process.execPath,['server.js'],{
    env:{...process.env,NODE_ENV:'test',ENABLE_TEST_PASSWORD_AUTH:'1',GOOGLE_CLIENT_ID:'',GOOGLE_CLIENT_SECRET:'',APP_ORIGIN:'',HOST:'127.0.0.1',PORT:'0',DATABASE_PATH:join(folder,'test.sqlite'),ADMIN_EMAIL:'admin@example.test',ADMIN_PASSWORD:password},
    stdio:['ignore','pipe','inherit']
  });
  const exited=once(child,'exit');
  t.after(async()=>{child.kill();await exited;rmSync(folder,{recursive:true,force:true});});
  const [line]=await Promise.race([once(child.stdout,'data'),exited.then(()=>{throw Error('El servidor no arrancó.');})]);
  const origin='http://127.0.0.1:'+String(line).trim().split(' ').at(-1);
  const request=async(path,input,cookie)=>{
    const response=await fetch(origin+'/api/'+path,{method:input?'POST':'GET',
      headers:{...(input?{'Content-Type':'application/json',Origin:origin}:{}),...(cookie?{Cookie:cookie}:{})},
      body:input?JSON.stringify(input):undefined});
    return {status:response.status,...await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
  };
  const login=(email)=>request('login',{email,password});
  const initial=await fetch(origin);
  assert.match(await initial.text(),/Aula de Enfermería/);
  assert.equal((await request('action',{action:'module-save'})).status,401);
  const users=[['student','Aprendiz'],['teacher','Docente'],['student','Rechazada'],['student','Otra']];
  for(const [role,name] of users){
    const email=name.toLowerCase()+'@example.test';
    assert.equal((await request('register',{name,email,password,role})).status,202);
    assert.equal((await login(email)).status,403);
  }
  const admin=await login('admin@example.test');
  assert.equal(admin.user.role,'admin');
  assert.equal(admin.requests.length,4);
  for(const r of admin.requests){
    const status=r.name==='Rechazada'?'rejected':'approved';
    assert.equal((await request('review',{id:r.id,role:r.requested_role,status},admin.cookie)).status,200);
  }
  assert.equal((await login('rechazada@example.test')).status,403);
  const student=await login('aprendiz@example.test'),teacher=await login('docente@example.test'),other=await login('otra@example.test');
  assert.equal(student.user.role,'student');
  assert.equal(teacher.user.role,'teacher');
  const act=(client,action,values={})=>request('action',{action,...values},client.cookie);
  assert.equal((await request('review',{},student.cookie)).status,403);
  assert.equal((await act(teacher,'module-save')).status,403);
  assert.equal((await act(student,'attendance')).status,403);
  const added=await act(admin,'module-save',{name:'Práctica',desc:'Módulo de prueba'});
  const module=added.data.modules.at(-1).id;
  const updated=await act(admin,'module-save',{module,name:'Práctica actualizada',desc:'Módulo de prueba'});
  assert.equal(updated.data.modules.at(-1).name,'Práctica actualizada');
  const created=await act(admin,'lesson-save',{module,name:'Taller',day:'2026-12-04',start:'14:00',end:'17:00',topics:JSON.stringify([{name:'Tema',text:'Material',q:[['¿Pregunta?','Correcta','Opción B','Opción C']]}])});
  assert.equal(created.status,200);
  const lesson=created.data.modules.at(-1).lessons[0].id;
  const updatedLesson=await act(admin,'lesson-save',{module,lesson,name:'Taller actualizado',day:'2026-12-04',start:'14:00',end:'17:00',topics:JSON.stringify([{name:'Tema actualizado',text:'Material',q:[]}])});
  assert.equal(updatedLesson.data.modules.at(-1).lessons[0].name,'Taller actualizado');
  assert.equal((await act(admin,'lesson-delete',{module,lesson})).status,200);
  assert.equal((await act(admin,'module-delete',{module})).status,200);
  for(const [time,status] of [['14:00','A tiempo'],['14:15','A tiempo'],['14:16','Llegada tarde'],['17:00','Llegada tarde'],['17:01','Inasistencia']]){
    const r=await act(teacher,'attendance',{code:student.user.id,lesson:'hig',time});
    assert.equal(r.data.attendance[0].status,status);
  }
  assert.equal((await request('state',null,other.cookie)).data.attendance.length,0);
  assert.equal((await act(teacher,'feedback',{student:student.user.id,lesson:'hig',kind:'happy',reason:'Puntualidad'})).status,200);
  const quiz=await act(teacher,'quiz-create',{module:'bio',topic:['hig/0'],count:'1',title:'Quiz'});
  assert.equal(quiz.status,200);
  const q=(await request('state',null,student.cookie)).data.quizzes[0];
  assert.equal(Object.hasOwn(q.questions[0],'correct'),false);
  assert.deepEqual((await request('state',null,student.cookie)).data.modules[0].lessons[0].topics[0].q,[null,null,null,null]);
  assert.equal((await act(student,'quiz-answer',{id:q.id,'answer-0':'0'})).status,200);
  assert.equal((await act(student,'quiz-answer',{id:q.id,'answer-0':'0'})).status,409);
  assert.equal((await act(teacher,'base',{module:'bio',student:student.user.id,base:80})).status,200);
  assert.equal((await act(teacher,'bonus',{module:'bio',student:student.user.id,points:11,reason:'Cierre'})).status,400);
  assert.equal((await act(teacher,'bonus',{module:'bio',student:student.user.id,points:5,reason:'Cierre'})).status,200);
  assert.equal((await request('state',null,student.cookie)).data.bonuses['bio/'+student.user.id].points,5);
  await request('logout',{},student.cookie);
  assert.equal((await request('state',null,student.cookie)).user,null);
});
