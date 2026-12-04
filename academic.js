
import { randomUUID, randomInt } from 'node:crypto';
import { attendanceStatus } from './course.js';

export const reasons={
  happy:['Participación en clase','Realización de una actividad','Trabajo en equipo','Puntualidad','Otro'],
  sad:['Mal comportamiento','Falta de respeto','Uso de distractores','Otro']
};
export function fail(message,status=400){throw Object.assign(new Error(message),{status});}
export function text(value,max=4000){
  if(typeof value!=='string'||value.trim().length>max)return '';
  return value.trim();
}
const needed=(value,max)=>text(value,max)||fail('Completa los campos requeridos.');
const number=(raw,min,max)=>{
  if(!['string','number'].includes(typeof raw)||String(raw).trim()===''||!Number.isFinite(Number(raw))||Number(raw)<min||Number(raw)>max)fail(`Ingresa un número entre ${min} y ${max}.`);
  return Number(raw);
};
const time=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const day=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&new Date(d).toJSON()?.slice(0,10)===d;
const remove=(items,id)=>items.splice(items.findIndex(item=>item.id===id),1);
const lessons=d=>d.modules.flatMap(m=>m.lessons.map(l=>({...l,module:m.id})));
const recordKey=(a,b)=>`${a}/${b}`;
export function emptyState(modules){
  return {modules,attendance:[],feedback:[],assignments:[],quizzes:[],submissions:{},scores:{},bases:{},bonuses:{},read:{}};
}
export function view(d,user,students){
  const modules=d.modules.map(m=>({...m,lessons:m.lessons.map(l=>({...l,topics:l.topics.map(t=>({...t,q:user.role==='admin'?t.q:t.q.map(()=>null)}))}))}));
  if(user.role==='admin')return {...emptyState(modules),students:[]};
  const quizzes=d.quizzes.map(q=>({...q,questions:q.questions.map(({text,options})=>({text,options}))}));
  if(user.role==='teacher')return {...d,modules,quizzes,students};
  const own=items=>items.filter(x=>x.student===user.id);
  const ownMap=map=>Object.fromEntries(Object.entries(map).filter(([k])=>k.endsWith('/'+user.id)));
  return {...d,modules,quizzes,students:[],attendance:own(d.attendance),feedback:own(d.feedback),
    scores:ownMap(d.scores),submissions:ownMap(d.submissions),bases:ownMap(d.bases),bonuses:ownMap(d.bonuses),
    read:Object.fromEntries(Object.entries(d.read).filter(([k])=>k.startsWith(user.id+'/')))};
}
function topics(raw){
  let parsed;
  try{parsed=JSON.parse(needed(raw,22000));}catch{fail('Los temas deben tener el formato JSON indicado.');}
  if(!Array.isArray(parsed)||!parsed.length||parsed.length>20)fail('Incluye entre 1 y 20 temas.');
  return parsed.map(t=>{
    if(!t||!Array.isArray(t.q)||t.q.length>30)fail('Cada tema necesita un banco de hasta 30 preguntas, que puede estar vacío.');
    return {name:needed(t.name,100),text:needed(t.text,4000),q:t.q.map(q=>{
      if(!Array.isArray(q)||q.length!==4)fail('Cada pregunta requiere un enunciado, una respuesta correcta y dos distractores.');
      const parts=q.map(s=>needed(s,220));
      if(new Set(parts.slice(1)).size!==3)fail('Las opciones deben ser diferentes.');
      return parts;
    })};
  });
}
function manage(d,a,v){
  const m=d.modules.find(x=>x.id===v.module);
  if(a==='module-save'){
    const fields={name:needed(v.name,100),desc:needed(v.desc,500)};
    if(v.module&&!m)fail('El módulo ya no existe.',404);
    if(m)Object.assign(m,fields);
    else d.modules.push({id:randomUUID(),icon:'✚',lessons:[],...fields});
  }else{
    if(!m)fail('Selecciona un módulo válido.',404);
    const l=m.lessons.find(x=>x.id===v.lesson);
    if(a==='module-delete'){
      if(m.lessons.length||d.assignments.some(x=>x.module===m.id)||d.quizzes.some(x=>x.module===m.id)||Object.keys(d.bases).some(k=>k.startsWith(m.id+'/')))fail('El módulo contiene sesiones o evaluaciones. Elimina primero las sesiones sin historial.');
      remove(d.modules,m.id);
    }else if(a==='lesson-delete'){
      if(!l)fail('La sesión ya no existe.',404);
      if(d.attendance.some(x=>x.lesson===l.id)||d.feedback.some(x=>x.lesson===l.id)||Object.keys(d.read).some(k=>k.endsWith('/'+l.id))||d.quizzes.some(q=>q.lessonIds?.includes(l.id)))fail('La sesión tiene historial académico y no se puede eliminar.');
      remove(m.lessons,l.id);
    }else{
      if(v.lesson&&!l)fail('La sesión ya no existe.',404);
      if(!day(v.day)||!time(v.start)||!time(v.end)||v.start>=v.end)fail('Ingresa una fecha válida y un horario con inicio anterior al fin.');
      const fields={name:needed(v.name,100),day:v.day,start:v.start,end:v.end,topics:topics(v.topics)};
      if(l)Object.assign(l,fields);
      else m.lessons.push({id:randomUUID(),...fields});
    }
  }
  return 'Contenido actualizado.';
}
const permissions={
  admin:new Set(['module-save','module-delete','lesson-save','lesson-delete']),
  teacher:new Set(['attendance','feedback','assign','score','quiz-create','base','bonus']),
  student:new Set(['read','deliver','quiz-answer'])
};
function shuffled(items){
  const result=[...items];
  for(let i=result.length-1;i>0;i--){const j=randomInt(i+1);[result[i],result[j]]=[result[j],result[i]];}
  return result;
}
export function apply(d,user,students,a,v){
  if(!permissions[user.role]?.has(a))fail('Tu cuenta no tiene permiso para esta acción.',403);
  if(user.role==='admin')return manage(d,a,v);
  const all=lessons(d),l=all.find(x=>x.id===v.lesson),m=d.modules.find(x=>x.id===v.module);
  const student=students.find(s=>s.id===v.student);
  const k=recordKey(v.id,user.id),sk=recordKey(v.id,student?.id),mk=recordKey(m?.id,student?.id);
  switch(a){
    case 'attendance':{
      const s=students.find(x=>x.id===text(v.code,40).toUpperCase());
      if(!s||!l||!time(v.time)||!attendanceStatus(v.time,l))fail('Verifica el código, la clase y la hora de llegada.');
      d.attendance=d.attendance.filter(r=>r.lesson!==l.id||r.student!==s.id);
      d.attendance.push({lesson:l.id,student:s.id,time:v.time,status:attendanceStatus(v.time,l)});
      return 'Asistencia guardada.';
    }
    case 'feedback':{
      const note=text(v.note);
      if(!student||!l||!reasons[v.kind]?.includes?.(v.reason)||(v.reason==='Otro'&&!note))fail('Selecciona el estudiante, la sesión y un motivo válido.');
      d.feedback.push({student:student.id,lesson:l.id,kind:v.kind,reason:v.reason,note});
      return 'Carita registrada.';
    }
    case 'assign':
      if(!m||!['Actividad','Examen'].includes(v.type))fail('Selecciona el módulo y el tipo de evaluación.');
      d.assignments.push({id:randomUUID(),module:m.id,type:v.type,title:needed(v.title,100),description:needed(v.description)});
      return 'Evaluación publicada.';
    case 'score':
      if(!student||!d.assignments.some(x=>x.id===v.id))fail('La evaluación o el estudiante no existe.',404);
      d.scores[sk]={value:number(v.score,0,100),comment:text(v.comment)};
      return 'Calificación guardada.';
    case 'read':
      if(!all.some(x=>x.id===v.id))fail('La sesión no existe.',404);
      d.read[recordKey(user.id,v.id)]=true;
      return 'Clase marcada como revisada.';
    case 'deliver':
      if(!d.assignments.some(x=>x.id===v.id))fail('La evaluación no existe.',404);
      if(d.submissions[k]||d.scores[k])fail('Esta evaluación ya tiene un registro.',409);
      d.submissions[k]={text:needed(v.text),date:new Intl.DateTimeFormat('es-CO',{dateStyle:'medium',timeZone:'America/Bogota'}).format(new Date())};
      return 'Entrega registrada.';
    case 'quiz-create':{
      if(!m||!Array.isArray(v.topic)||v.topic.length>600)fail('Selecciona los temas del quiz.');
      const selected=[...new Set(v.topic)];
      const bank=selected.flatMap(key=>{
        if(typeof key!=='string')fail('Tema inválido.');
        const [id,index]=key.split('/');
        const topic=m.lessons.find(l=>l.id===id)?.topics.find((_,i)=>String(i)===index);
        if(!topic)fail('Uno de los temas ya no está disponible.');
        return topic.q;
      });
      const count=number(v.count,1,bank.length);
      if(!Number.isInteger(count))fail('Ingresa un número entero.');
      const questions=shuffled(bank).slice(0,count).map(([text,answer,...wrong])=>{
        const options=shuffled([answer,...wrong]);
        return {text,options,correct:options.indexOf(answer)};
      });
      d.quizzes.push({id:randomUUID(),title:needed(v.title,100),module:m.id,lessonIds:[...new Set(selected.map(s=>s.split('/')[0]))],questions});
      return 'Quiz publicado.';
    }
    case 'quiz-answer':{
      const q=d.quizzes.find(x=>x.id===v.id);
      if(!q)fail('El quiz no existe.',404);
      if(d.scores[k])fail('El quiz ya fue respondido.',409);
      const answers=q.questions.map((_,i)=>number(v['answer-'+i],0,2));
      if(!answers.every(Number.isInteger))fail('Selecciona una opción por pregunta.');
      const correct=q.questions.filter((item,i)=>item.correct===answers[i]).length;
      d.scores[k]={value:Math.round(correct/q.questions.length*10000)/100,correct};
      return 'Quiz calificado.';
    }
    case 'base':
    case 'bonus':
      if(!student||!m)fail('Selecciona un estudiante y un módulo.');
      if(a==='base')d.bases[mk]=number(v.base,0,100);
      else{
        if(d.bases[mk]==null)fail('Guarda primero la nota base.');
        d.bonuses[mk]={points:number(v.points,0,10),reason:needed(v.reason)};
      }
      return 'Nota del módulo actualizada.';
  }
}
