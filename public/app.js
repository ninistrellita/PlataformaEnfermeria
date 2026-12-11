const $=s=>document.querySelector(s);
let googleEnabled=false;
let data,user,requests=[],modules=[],lessons=[],students=[],page='inicio',detail='',lessonChoice='',registering=false,weekOffset=0;
const teacherView=()=>user?.role==='teacher';
const adminView=()=>user?.role==='admin';
const roleName={admin:'Administración',teacher:'Docente',student:'Estudiante'};
const attendanceStatus=(time,l)=>{
  const mins=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));
  if(time>l.end)return 'Inasistencia';
  return mins(time)<=mins(l.start)+15?'A tiempo':'Llegada tarde';
};
const grade=(base,bonus)=>base==null?null:Math.min(100,Math.round((base+bonus)*100)/100);
const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=d=>new Intl.DateTimeFormat('es-CO',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const moduleName=id=>e(modules.find(m=>m.id===id)?.name);
const person=id=>students.find(s=>s.id===id)?.name??'';
const btn=(label,target,id='',secondary=false)=>`<button class="btn ${secondary?'secondary':''}" data-page="${target}" data-id="${e(id)}">${label}</button>`;
const panel=(title,content)=>`<section class="panel"><h2>${title}</h2>${content}</section>`;
const empty=message=>`<p class="empty">${message}</p>`;
const select=(name,items,label)=>`<label>${label}<select name="${name}" required>${items.map(([id,text])=>`<option value="${e(id)}">${e(text)}</option>`).join('')}</select></label>`;
const mod=()=>select('module',modules.map(m=>[m.id,m.name]),'Módulo');
const student=()=>select('student',students.map(s=>[s.id,`${s.name} · ${s.id}`]),'Estudiante');
const session=()=>select('lesson',lessons.map(l=>[l.id,`${date(l.day)} · ${l.name}`]),'Clase');
const input=(name,label,type='text',attrs='')=>`<label>${label}<input name="${name}" type="${type}" ${attrs} required></label>`;
const area=(name,label,required=true)=>`<label>${label}<textarea name="${name}" maxlength="4000" ${required?'required':''}></textarea></label>`;
const submit=label=>`<div><button class="btn">${label}</button></div>`;
const form=(action,body)=>`<form data-action="${action}">${body}</form>`;
const title=(heading,desc)=>`<header class="title"><h1>${heading}</h1><p>${desc}</p></header>`;
const brand=`<div class="brand"><img src="logo.png" alt="Logo IETDH Medical Duarte"><div>IETDH Medical Duarte<small>Aula de Enfermería</small></div></div>`;
const pulse=`<svg class="heartbeat" viewBox="0 0 430 125" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" d="M0 69h91l16-16 17 16h35l19-43 23 88 27-112 22 67h47l16-15 16 15h101"/><path fill="none" stroke="currentColor" opacity=".25" d="M0 20h430M0 44h430M0 93h430M0 118h430"/></svg>`;
const navigation=[
  ['inicio','⌂','Inicio'],['cursos','▤','Cursos'],['calendario','▦','Calendario'],['asistencia','✓','Asistencias'],
  ['evaluacion','◉','Quices'],['actividad','▧','Actividades'],['examen','✎','Exámenes'],
  ['notas','▥','Notas del curso'],['caritas','☺','Puntos de clase'],['skills','◇','Skills'],['perfil','◯','Mi perfil']
];
const visibleNav=()=>adminView()
  ?[['inicio','▤','Solicitudes'+(requests.some(r=>r.status==='pending')?' ('+requests.filter(r=>r.status==='pending').length+')':'')],['contenido','▧','Contenido'],['perfil','◯','Mi perfil']]
  :navigation.filter(([id])=>id!=='skills'||!teacherView()).map(row=>teacherView()&&row[0]==='cursos'?[row[0],row[1],'Módulos del curso']:row)
    .concat(teacherView()?[['grupo','◉','Estudiantes']]:[]);
const notification=message=>{const n=$('#notice');n.textContent=message;clearTimeout(notification.timer);notification.timer=setTimeout(()=>n.textContent='',4200);};

const readCount=(s,m)=>m.lessons.filter(l=>data.read[`${s}/${l.id}`]).length;
const statusColor={'A tiempo':'green','Llegada tarde':'blue','Inasistencia':'red'};
function attendanceRow(l,s){
  const record=data.attendance.find(r=>r.student===s&&r.lesson===l.id);
  const status=record?(record.status||attendanceStatus(record.time,l)):ended(l)?'Inasistencia':'Pendiente';
  return {status,time:record?.time||'—'};
}
function ended(l){
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Bogota',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());
  return today()>l.day||today()===l.day&&parts>l.end;
}
function table(headers,rows){
  return `<div class="table"><table><thead><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(c=>`<td>${c}</td>`).join('')+'</tr>').join('')}</tbody></table></div>`;
}
function login(){
  const link=(intent,label)=>`<a class="btn google-link" href="/auth/google?intent=${intent}">${label}</a>`;
  return `<div class="login"><section class="login-side login-visual">${brand}<div><span class="eyebrow">Fundación IETDH Medical Duarte</span><h1>Aula de Enfermería</h1><p>Consulta las clases y sigue el avance académico del programa.</p></div>${pulse}</section>
    <main class="login-form"><h2>Bienvenido al Aula de Enfermería</h2>
      <section class="auth-option"><h3>¿Ya tienes acceso?</h3><p>Ingresa con la cuenta de Google que administración aprobó.</p>${link('login','Iniciar sesión con Google')}</section>
      <section class="auth-option"><h3>¿Aún no tienes acceso?</h3><p>${registering?'Elige el rol que necesitas. Administración revisará tu solicitud.':'Solicita acceso al curso para que administración revise tu cuenta.'}</p>
        ${registering?`<div class="stack">${link('student','Solicitar como estudiante con Google')}${link('teacher','Solicitar como docente con Google')}</div>`:'<button class="btn secondary" id="toggle-registration">Solicitar acceso al curso</button>'}
      </section>
      ${googleEnabled?'':'<p class="auth-status">El acceso con Google aún no está configurado en este servidor.</p>'}
    </main></div>`;
}
function dashboard(){
  if(teacherView())return teacherDashboard();
  const own=data.feedback.filter(f=>f.student===user.id);
  const rows=lessons.map(l=>attendanceRow(l,user.id));
  const pending=data.quizzes.filter(q=>!data.scores[q.id+'/'+user.id]).length+
    data.assignments.filter(a=>!data.submissions[a.id+'/'+user.id]&&!data.scores[a.id+'/'+user.id]).length;
  const metrics=teacherView()
    ?[[students.length,'Estudiantes'],[lessons.length,'Sesiones'],[data.attendance.length,'Registros de asistencia'],[data.assignments.length+data.quizzes.length,'Evaluaciones publicadas']]
    :[[rows.filter(r=>r.status==='A tiempo').length,'Asistencias a tiempo'],[own.filter(r=>r.kind==='happy').length,'Caritas felices'],[own.filter(r=>r.kind==='sad').length,'Caritas tristes'],[pending,'Evaluaciones pendientes']];
  const next=lessons.filter(l=>l.day>=today());
  return `<section class="hero"><div><span class="eyebrow">${teacherView()?'Panel docente':'Portal del estudiante'}</span><h1>Hola, ${e(user.name.split(' ')[0])}</h1><p>${teacherView()?'Gestiona las clases y el seguimiento de tu grupo de Enfermería.':'Consulta tus clases y tu avance en el programa de Enfermería.'}</p>${teacherView()?btn('Tomar asistencia','asistencia'):btn('Ver mis cursos','cursos')}</div>${pulse}</section>
  <div class="grid">${metrics.map(([n,label])=>`<div class="metric"><span>${label}</span><strong>${n}</strong></div>`).join('')}</div>
  <div class="grid">${panel('Próximas clases',next.length?next.slice(0,3).map(classRow).join(''):empty('No hay clases próximas. Consulta el calendario completo.')+btn('Ver calendario','calendario'))}
  ${panel(teacherView()?'Cursos a cargo':'Cursos matriculados',modules.map(m=>`<div class="row listrow"><strong>${e(m.name)}</strong>${btn('Abrir','cursos',m.id,true)}</div>`).join(''))}</div>`;
}
function classRow(l){
  return `<div class="row listrow"><div><strong>${e(l.name)}</strong><p>${date(l.day)} · ${l.start} a ${l.end}</p></div>${btn('Ver clase','clase',l.id,true)}</div>`;
}
function courses(){
  if(teacherView())return teacherCourses();
  const m=modules.find(item=>item.id===detail);
  if(m)return title(e(m.name),e(m.desc))+panel('Sesiones del módulo',lessons.filter(l=>l.module===m.id).map(classRow).join(''))+`<div>${btn('Todos los cursos','cursos','',true)}</div>`;
  return title('Cursos','Consulta los módulos, horarios y materiales de Enfermería.')+`<div class="grid">${modules.map(m=>`<article class="panel stack"><span class="pill blue">${m.icon} Enfermería</span><h2>${e(m.name)}</h2><p>${e(m.desc)}</p>${!teacherView()?`<label>Clases revisadas ${readCount(user.id,m)}/${m.lessons.length}<progress value="${readCount(user.id,m)}" max="${Math.max(1,m.lessons.length)}"></progress></label>`:''}<div>${btn('Ver módulo','cursos',m.id)}</div></article>`).join('')}</div>`;
}
function lessonView(){
  if(teacherView())return teacherLesson();
  const l=lessons.find(x=>x.id===detail);
  if(!l)return courses();
  return `<div>${btn('Volver al módulo','cursos',l.module,true)}</div>`+title(e(l.name),`${moduleName(l.module)} · ${date(l.day)} · ${l.start} a ${l.end}`)+l.topics.map(t=>panel(e(t.name),`<p>${e(t.text)}</p>`)).join('')+
    (teacherView()?`<div>${btn('Tomar asistencia','asistencia',l.id)}</div>`:data.read[user.id+'/'+l.id]?'<div><span class="pill green">Clase revisada</span></div>':`<div>${form('read',submit('Marcar clase como revisada'))}</div>`);
}
function attendance(){
  const l=lessons.find(x=>x.id===lessonChoice)||lessons[0];
  const badge=status=>`<span class="pill ${statusColor[status]||''}">${status}</span>`;
  const legend=`<div class="row">${badge('A tiempo')} ${badge('Llegada tarde')} ${badge('Inasistencia')}</div>`;
  if(!teacherView())return title('Mis asistencias',`Tu código de estudiante es ${user.id}.`)+panel('Historial',table(['Clase','Fecha','Hora registrada','Estado'],lessons.map(x=>{const r=attendanceRow(x,user.id);return [e(x.name),date(x.day),r.time,badge(r.status)];})));
  if(!l)return title('Asistencias','Todavía no hay sesiones programadas.');
  return title('Asistencias','Registra la llegada de cada estudiante con su código.')+
    panel('Seleccionar clase',`<div class="stack">${session()}<p>Horario de ${l.start} a ${l.end} · Los primeros 15 minutos se consideran a tiempo.</p>${legend}</div>`.replace('name="lesson"','id="attendance-lesson" name="lesson"'))+
    panel('Registrar llegada',form('attendance',`<div class="grid">${input('code','Código del estudiante','text','placeholder="ENF-…" maxlength="40"')}${input('time','Hora de llegada','time')}</div>`+submit('Guardar asistencia')))+
    panel('Registro del grupo',table(['Estudiante','Código','Hora','Estado'],students.map(s=>{const r=attendanceRow(l,s.id);return [e(s.name),s.id,r.time,badge(r.status)];})));
}


function feedback(){
  const rows=data.feedback.filter(f=>teacherView()||f.student===user.id).slice().reverse();
  return title('Puntos de clase','Consulta los reconocimientos y las observaciones de cada clase.')+
    (teacherView()?panel('Asignar carita',form('feedback',`<div class="grid">${student()}${session()}${select('kind',[['happy','☺ Feliz'],['sad','☹ Triste']],'Tipo')}</div><label>Motivo<select name="reason" id="reasons" required></select></label>${area('note','Detalle de la observación',false)}${submit('Guardar carita')}`)):'')+
    panel('Historial',rows.length?rows.map(f=>`<div class="listrow"><span class="pill ${f.kind==='happy'?'green':'red'}">${f.kind==='happy'?'☺ Feliz':'☹ Triste'}</span> <strong>${e(f.reason)}</strong><p>${teacherView()?e(person(f.student))+' · ':''}${e(lessons.find(l=>l.id===f.lesson)?.name)}</p>${f.note?`<p>${e(f.note)}</p>`:''}</div>`).join(''):empty('Todavía no hay observaciones.'));
}
const reasons={happy:['Participación en clase','Realización de una actividad','Trabajo en equipo','Puntualidad','Otro'],sad:['Mal comportamiento','Falta de respeto','Uso de distractores','Otro']};
const scoreKey=(id,s)=>`${id}/${s}`;
function evalView(type){
  const items=data.assignments.filter(a=>a.type===type);
  const a=items.find(x=>x.id===detail);
  const route=type==='Actividad'?'actividad':'examen';
  if(a){
    return `<div>${btn('Volver al listado',route,'',true)}</div>`+title(e(a.title),moduleName(a.module))+
      panel('Instrucciones',`<p>${e(a.description).replaceAll('\n','<br>')}</p>`)+
      (teacherView()?panel('Entregas y calificación',students.map(s=>{
        const k=scoreKey(a.id,s.id),delivery=data.submissions[k],score=data.scores[k];
        return `<section class="listrow stack"><h3>${e(s.name)}</h3>${delivery?`<p>${e(delivery.text)}</p><small>Entregado el ${e(delivery.date)}</small>`:empty('Sin entrega registrada.')}${form('score',`<input type="hidden" name="student" value="${s.id}">${input('score','Nota sobre 100','number',`min="0" max="100" step="0.01" value="${score?.value??''}"`)}${area('comment','Comentario del docente',false)}${score?.comment?`<p>Comentario actual: ${e(score.comment)}</p>`:''}${submit('Guardar nota')}`)}</section>`;
      }).join('')):(()=>{
        const k=scoreKey(a.id,user.id),delivery=data.submissions[k],score=data.scores[k];
        return panel('Mi entrega',delivery?`<p>${e(delivery.text)}</p><small>Entregado el ${e(delivery.date)}</small>`:score?empty('Calificada por el docente.'):form('deliver',area('text','Escribe tu respuesta o pega el enlace a tu evidencia')+submit('Enviar entrega')))+(score?panel('Calificación',`<span class="pill green">${score.value} / 100</span>${score.comment?`<p>${e(score.comment)}</p>`:''}`):'');
      })());
  }
  return title(type==='Actividad'?'Actividades':'Exámenes',teacherView()?'Publica consignas y registra las calificaciones.':'Revisa las evaluaciones asignadas y el estado de tus entregas.')+
    (teacherView()?panel('Publicar '+type.toLowerCase(),form('assign',`<input type="hidden" name="type" value="${type}"><div class="grid">${mod()}${input('title','Título','text','maxlength="100"')}</div>${area('description','Descripción e instrucciones')}${submit('Publicar')}`)):'')+
    panel('Publicados',items.length?items.map(a=>{const k=scoreKey(a.id,user.id);const score=data.scores[k];return `<div class="row listrow"><div><strong>${e(a.title)}</strong><p>${moduleName(a.module)}${teacherView()?'':score?' · '+score.value+'/100':data.submissions[k]?' · Entregada':' · Pendiente'}</p></div>${btn('Abrir',route,a.id,true)}</div>`;}).join(''):empty('Todavía no hay evaluaciones de este tipo.'));
}
function quiz(){
  const q=data.quizzes.find(x=>x.id===detail);
  if(q){
    const score=data.scores[scoreKey(q.id,user.id)];
    return `<div>${btn('Volver a quices','evaluacion','',true)}</div>`+title(e(q.title),moduleName(q.module))+
      (teacherView()?panel('Resultados del grupo',table(['Estudiante','Nota sobre 100'],students.map(s=>[e(s.name),data.scores[scoreKey(q.id,s.id)]?.value??'Pendiente'])))
      :score?panel('Resultado',`<span class="pill green">${score.value} / 100</span><p>${score.correct} de ${q.questions.length} respuestas correctas.</p>`)
      :panel('Preguntas',form('quiz-answer',q.questions.map((item,i)=>`<fieldset><legend>${i+1}. ${e(item.text)}</legend><div class="stack">${item.options.map((option,j)=>`<label class="option"><input type="radio" name="answer-${i}" value="${j}" required>${e(option)}</label>`).join('')}</div></fieldset>`).join('')+submit('Enviar respuestas'))));
  }
  return title('Quices',teacherView()?'Elige las clases y los temas para publicar preguntas de selección única.':'Responde los quices publicados y consulta tus resultados.')+
    (teacherView()?panel('Crear quiz',form('quiz-create',input('title','Título','text','maxlength="100"')+mod()+`<div id="topic-options" class="stack"></div>${input('count','Cantidad de preguntas','number','min="1" step="1"')}<p id="question-limit"></p>${submit('Publicar quiz')}`)):'')+
    panel('Quices publicados',data.quizzes.length?data.quizzes.map(q=>`<div class="row listrow"><div><strong>${e(q.title)}</strong><p>${moduleName(q.module)} · ${q.questions.length} preguntas${!teacherView()&&data.scores[scoreKey(q.id,user.id)]?' · Resuelto':''}</p></div>${btn('Abrir quiz','evaluacion',q.id,true)}</div>`).join(''):empty('Todavía no hay quices publicados.'));
}
function grades(){
  const ids=teacherView()?students:[user];
  const evaluations=[...data.assignments,...data.quizzes.map(q=>({...q,type:'Quiz'}))];
  const rows=ids.flatMap(s=>modules.map(m=>{
    const k=scoreKey(m.id,s.id),base=data.bases[k],bonus=data.bonuses[k]?.points??0;
    return [...(teacherView()?[e(s.name)]:[]),e(m.name),base??'Pendiente',bonus,grade(base,bonus)??'Pendiente'];
  }));
  return title('Notas del curso','Consulta las calificaciones, la nota base y los puntos adicionales por módulo.')+
    (teacherView()?panel('Nota base del módulo',form('base',`<div class="grid">${student()}${mod()}${input('base','Nota base sobre 100','number','min="0" max="100" step="0.01"')}</div>${submit('Guardar nota base')}`))+
    panel('Puntos adicionales al cierre',form('bonus',`<div class="grid">${student()}${mod()}${input('points','Puntos adicionales (0 a 10)','number','min="0" max="10" step="0.01"')}</div>${area('reason','Motivo')}${submit('Guardar puntos')}`)):'')+
    panel('Resumen por módulo',table([...(teacherView()?['Estudiante']:[]),'Módulo','Nota base','Puntos adicionales','Nota final'],rows))+
    panel('Historial de puntos adicionales',Object.entries(data.bonuses).filter(([k])=>teacherView()||k.endsWith('/'+user.id)).map(([k,b])=>{const [m,s]=k.split('/');return `<div class="listrow"><strong>${moduleName(m)}${teacherView()?' · '+e(person(s)):''} · +${b.points}</strong><p>${e(b.reason)}</p></div>`;}).join('')||empty('No hay puntos adicionales registrados.'))+
    panel('Detalle por evaluación',table([...(teacherView()?['Estudiante']:[]),'Evaluación','Tipo','Nota sobre 100'],evaluations.flatMap(a=>ids.map(s=>[...(teacherView()?[e(s.name)]:[]),e(a.title),a.type,data.scores[scoreKey(a.id,s.id)]?.value??'Pendiente']))));
}
function skills(){
  return title('Skills de enfermería','El progreso se calcula con las clases que marcas como revisadas.')+
    panel('Mis competencias',`<label>Buscar competencia<input id="skill-search" type="search" placeholder="Ej. bioseguridad"></label><div id="skill-list">${modules.map(m=>{
      const n=readCount(user.id,m),percent=m.lessons.length?Math.round(n/m.lessons.length*100):0;
      return `<article class="listrow stack" data-skill="${e(m.name.toLowerCase())}"><div class="row"><strong>${e(m.name)}</strong>${btn('Ver módulo','cursos',m.id,true)}</div><label>${percent}% · ${n} de ${m.lessons.length} clases revisadas<progress value="${n}" max="${Math.max(1,m.lessons.length)}"></progress></label></article>`;
    }).join('')}<p id="skill-empty" hidden>No se encontraron competencias.</p></div>`);
}
function render(){
  if(!user){$('#app').innerHTML=login();return;}
  const content={inicio:adminView()?adminDashboard:dashboard,contenido:adminContent,grupo:groupView,cursos:courses,clase:lessonView,calendario:()=>teacherView()?title('Calendario de clases','Selecciona una sesión para consultar sus detalles.')+weeklyCalendar():title('Calendario','Horarios de clase en Colombia.')+panel('Sesiones programadas',lessons.map(classRow).join('')),asistencia:attendance,caritas:feedback,evaluacion:quiz,actividad:()=>evalView('Actividad'),examen:()=>evalView('Examen'),notas:grades,skills,perfil:()=>title('Mi perfil','Datos de tu cuenta del curso.')+panel(e(user.name),`<p>${e(user.email)}</p><p>${roleName[user.role]+(user.role==='student'?' · '+e(user.id):'')}</p>`)};
  const active=page==='clase'?'cursos':page;
  $('#app').innerHTML=`<div class="shell ${teacherView()?'teacher-shell':''}"><aside class="sidebar">${brand}<nav aria-label="Navegación principal">${visibleNav().map(([id,icon,label])=>`<button class="nav ${id===active?'active':''}" ${id===active?'aria-current="page"':''} data-page="${id}"><span aria-hidden="true">${icon}</span>${label}</button>`).join('')}</nav><footer><small>Fundación IETDH Medical Duarte</small></footer></aside><div><header class="top"><strong class="portal-name">${roleName[user.role]}</strong><div class="profile"><span class="avatar" aria-hidden="true">${e(user.name.split(/\s+/).slice(0,2).map(n=>n[0]).join(''))}</span><div><strong>${e(user.name)}</strong><small>${roleName[user.role]+(user.role==='student'?' · '+e(user.id):'')}</small></div></div><button class="btn secondary" id="logout">Cerrar sesión</button></header><main id="main">${(content[page]||dashboard)()}</main></div></div>`;
  if($('#attendance-lesson'))$('#attendance-lesson').value=lessonChoice;
  if($('#reasons'))updateReasons();
  if($('#topic-options'))updateTopics();
}
function updateReasons(){
  const f=$('[data-action=feedback]');
  $('#reasons').innerHTML=reasons[f.elements.kind.value].map(r=>`<option>${r}</option>`).join('');
}
function updateTopics(){
  const f=$('[data-action=quiz-create]');
  const m=modules.find(m=>m.id===f.elements.module.value);
  $('#topic-options').innerHTML=(m?.lessons||[]).map(l=>`<fieldset><legend>${date(l.day)} · ${e(l.name)}</legend>${l.topics.map((t,i)=>`<label class="option"><input type="checkbox" name="topic" value="${l.id}/${i}">${e(t.name)} (${t.q.length})</label>`).join('')}</fieldset>`).join('');
  f.elements.count.value='';
  updateLimit();
}
function bank(f){
  return new FormData(f).getAll('topic').flatMap(value=>{
    const [id,index]=value.split('/');
    return lessons.find(l=>l.id===id&&l.module===f.elements.module.value)?.topics[index]?.q||[];
  });
}
function updateLimit(){
  const f=$('[data-action=quiz-create]'),limit=bank(f).length;
  f.elements.count.max=limit;
  f.elements.count.disabled=!limit;
  f.querySelector('button').disabled=!limit;
  $('#question-limit').textContent=limit?`Máximo disponible: ${limit} preguntas.`:'Selecciona uno o más temas.';
}



function weekDays(){
  const monday=new Date(today()+'T12:00:00Z');
  monday.setUTCDate(monday.getUTCDate()-((monday.getUTCDay()+6)%7)+weekOffset*7);
  return Array.from({length:7},(_,i)=>{
    const day=new Date(monday);
    day.setUTCDate(day.getUTCDate()+i);
    return day.toISOString().slice(0,10);
  });
}
function weeklyCalendar(){
  const days=weekDays();
  return `<section class="panel agenda"><div class="row"><h2>Horario semanal</h2><div class="row">
    <button class="btn secondary" data-week="-1">Semana anterior</button><button class="btn secondary" data-week="0">Hoy</button><button class="btn secondary" data-week="1">Semana siguiente</button>
    </div></div><p>${date(days[0])} al ${date(days[6])} · Hora de Colombia</p>
    <div class="week">${days.map(d=>`<section class="week-day ${d===today()?'current':''}"><h3>${new Intl.DateTimeFormat('es-CO',{weekday:'short',day:'numeric',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'))}</h3>${lessons.filter(l=>l.day===d).map(l=>`<button class="slot" data-page="clase" data-id="${e(l.id)}"><small>${l.start}–${l.end}</small><strong>${e(l.name)}</strong></button>`).join('')||'<small>Sin clase</small>'}</section>`).join('')}</div></section>`;
}
function teacherDashboard(){
  return `<section class="teacher-heading"><span class="eyebrow">Programa de Enfermería</span><h1>Portal docente</h1><p>Consulta el horario y abre una sesión para gestionar tu grupo.</p></section>
    ${weeklyCalendar()}${panel('Módulos del curso',moduleCards())}`;
}
function moduleCards(){
  return modules.map(m=>{
    const dates=m.lessons.map(l=>l.day).sort();
    return `<article class="module-row"><span class="module-mark">${m.icon}</span><div><h3>${e(m.name)}</h3><p>${e(m.desc)}</p></div><div class="module-info"><span>${m.lessons.length} sesiones</span>${dates.length?`<small>${date(dates[0])} – ${date(dates.at(-1))}</small>`:''}</div>${btn('Abrir módulo','cursos',m.id,true)}</article>`;
  }).join('')||empty('Todavía no hay módulos publicados.');
}
function teacherCourses(){
  const m=modules.find(x=>x.id===detail);
  return m?`<div>${btn('Módulos del curso','cursos','',true)}</div>`+title(e(m.name),e(m.desc))+panel('Sesiones programadas',lessons.filter(l=>l.module===m.id).map(classRow).join('')||empty('Todavía no hay sesiones.'))
    :title('Módulos del curso','Abre un módulo para consultar sus sesiones y materiales.')+panel('Enfermería',moduleCards());
}
function teacherLesson(){
  const l=lessons.find(x=>x.id===detail);
  if(!l)return teacherCourses();
  const rows=students.map(s=>{
    const record=attendanceRow(l,s.id);
    const points=data.feedback.filter(r=>r.lesson===l.id&&r.student===s.id);
    return [e(s.name),e(s.id),`<span class="pill ${statusColor[record.status]||''}">${record.status}</span>`,record.time,
      `<span class="pill green">☺ ${points.filter(p=>p.kind==='happy').length}</span> <span class="pill red">☹ ${points.filter(p=>p.kind==='sad').length}</span>`,
      `<button class="btn secondary" data-feedback="${e(s.id)}">Asignar carita</button>`];
  });
  return `<div>${btn('Volver al módulo','cursos',l.module,true)}</div>`+
  title(e(l.name),`${moduleName(l.module)} · ${date(l.day)} · ${l.start} a ${l.end}`)+
  `<div class="row">${btn('Tomar asistencia','asistencia',l.id)}<button class="btn secondary" id="open-material">Ver contenido</button></div>`+
  panel('Estudiantes de la sesión',rows.length?`<label>Buscar estudiante<input id="roster-search" type="search" placeholder="Nombre o código"></label><div id="roster">${table(['Estudiante','Código','Asistencia','Hora','Puntos de clase','Acción'],rows)}</div>`:empty('Todavía no hay estudiantes aprobados.'))+
  `<section id="session-material" class="stack" hidden>${l.topics.map(t=>panel(e(t.name),`<p class="preserve">${e(t.text)}</p>`)).join('')}</section>`+
  `<dialog class="drawer" id="feedback-dialog"><div class="row"><h2>Asignar carita</h2><button class="btn secondary" id="close-feedback">Cerrar</button></div><p id="feedback-person"></p>${feedbackForm(`<input type="hidden" name="student"><input type="hidden" name="lesson" value="${e(l.id)}">`)}</dialog>`;
}
function feedbackForm(fields){
  return form('feedback',fields+select('kind',[['happy','☺ Feliz'],['sad','☹ Triste']],'Tipo')+
    '<label>Motivo<select name="reason" id="reasons" required></select></label>'+area('note','Detalle de la observación',false)+submit('Guardar carita'));
}
function groupView(){
  return title('Estudiantes del curso','Listado de estudiantes con acceso aprobado.')+panel('Grupo de Enfermería',
    students.length?`<label>Buscar estudiante<input id="roster-search" type="search" placeholder="Nombre o código"></label><div id="roster">${table(['Estudiante','Código'],students.map(s=>[e(s.name),e(s.id)]))}</div>`:empty('Todavía no hay estudiantes aprobados.'));
}
const statusName={pending:'Pendiente',approved:'Aprobada',rejected:'Rechazada'};
function adminDashboard(){
  const pending=requests.filter(r=>r.status==='pending');
  return title('Solicitudes de acceso','Revisa las solicitudes del curso de Enfermería y confirma el rol antes de dar acceso.')+
    panel('Bandeja de administración',`<div class="row"><p>${pending.length} solicitudes pendientes</p><button class="btn secondary" id="refresh-requests">Actualizar bandeja</button></div>`+
    (pending.map(r=>`<article class="listrow request"><div><h3>${e(r.name)}</h3><p>${e(r.email)} · Solicita acceso como ${roleName[r.requested_role]}</p></div>${form('review',`<input type="hidden" name="id" value="${e(r.id)}">
      ${select('role',[[r.requested_role,roleName[r.requested_role]], ...Object.entries(roleName).filter(([k])=>k!=='admin'&&k!==r.requested_role)],'Rol que se asignará')}
      <div class="row"><button class="btn" name="status" value="approved">Aprobar</button><button class="btn danger" name="status" value="rejected">Rechazar</button></div>`)}</article>`).join('')||empty('No hay solicitudes pendientes.')))+
    panel('Historial de decisiones',requests.some(r=>r.status!=='pending')?table(['Nombre','Correo','Rol','Estado'],requests.filter(r=>r.status!=='pending').map(r=>[e(r.name),e(r.email),roleName[r.role],statusName[r.status]])):empty('Todavía no hay solicitudes revisadas.'));
}
const filled=(n,label,value='',type='text',attrs='')=>input(n,label,type,`value="${e(value)}" ${attrs}`);
function topicRow(t={name:'',text:'',q:[]}){
  return `<fieldset class="stack topic-editor"><legend>Tema</legend>${filled('topic-name','Nombre',t.name,'text','maxlength="100"')}
    <label>Contenido<textarea name="topic-text" maxlength="4000" required>${e(t.text)}</textarea></label>
    <div class="questions stack">${t.q.map(questionRow).join('')}</div>
    <div class="row"><button type="button" class="btn secondary" data-editor="question-add">Agregar pregunta</button><button type="button" class="btn danger" data-editor="topic-remove">Quitar tema</button></div></fieldset>`;
}
function questionRow(q=['','','','']){
  const labels=['Enunciado','Respuesta correcta','Primera opción incorrecta','Segunda opción incorrecta'];
  return `<fieldset class="question-editor"><legend>Pregunta de selección única</legend><div class="grid">${q.map((v,i)=>filled('q'+i,labels[i],v,'text','maxlength="220"')).join('')}</div><button type="button" class="btn danger" data-editor="question-remove">Quitar pregunta</button></fieldset>`;
}
const hidden=(name,value)=>`<input type="hidden" name="${name}" value="${e(value)}">`;
function adminContent(){
  const [moduleId,lessonId]=detail.split('/');
  const m=modules.find(m=>m.id===moduleId);
  const l=m?.lessons.find(l=>l.id===lessonId);
  if(m&&lessonId){
    return `<div>${btn('Volver al módulo','contenido',m.id,true)}</div>`+title(l?'Editar sesión':'Crear sesión',e(m.name))+
      panel('Horario y material',form('lesson-save',hidden('module',m.id)+hidden('lesson',l?.id||'')+
      filled('name','Nombre de la sesión',l?.name,'text','maxlength="100"')+
      `<div class="grid">${filled('day','Fecha',l?.day||today(),'date')}${filled('start','Hora inicial',l?.start||'14:00','time')}${filled('end','Hora final',l?.end||'17:00','time')}</div>
      <div id="topics-editor" class="stack">${(l?.topics||[undefined]).map(topicRow).join('')}</div><div><button type="button" class="btn secondary" data-editor="topic-add">Agregar tema</button></div>`+submit('Guardar sesión')))+
      (l?panel('Eliminar sesión',form('lesson-delete',hidden('lesson',l.id)+hidden('module',m.id)+'<div><button class="btn danger">Eliminar sesión</button></div>')):'');
  }
  const moduleForm=form('module-save',hidden('module',m?.id||'')+filled('name','Nombre del módulo',m?.name,'text','maxlength="100"')+filled('desc','Descripción',m?.desc,'text','maxlength="500"')+submit(m?'Guardar módulo':'Crear módulo'));
  if(m)return `<div>${btn('Todos los módulos','contenido','',true)}</div>`+title(e(m.name),'Administra las sesiones y el contenido del módulo.')+
    panel('Información del módulo',moduleForm)+panel('Sesiones',`<div>${btn('Agregar sesión','contenido',m.id+'/nueva')}</div>`+lessons.filter(l=>l.module===m.id).map(l=>`<div class="row listrow"><div><strong>${e(l.name)}</strong><p>${date(l.day)} · ${l.start}–${l.end}</p></div>${btn('Editar sesión','contenido',m.id+'/'+l.id,true)}</div>`).join(''))+
    panel('Eliminar módulo',form('module-delete',hidden('module',m.id)+'<div><button class="btn danger">Eliminar módulo</button></div>'));
  return title('Contenido del curso','Publica los módulos, sesiones, temas y bancos de preguntas de Enfermería.')+
    panel('Módulos publicados',modules.map(m=>`<div class="row listrow"><strong>${e(m.name)}</strong>${btn('Administrar módulo','contenido',m.id,true)}</div>`).join('')||empty('Aún no hay módulos.'))+
    panel('Nuevo módulo',moduleForm);
}
function receive(result){
  user=result.user;
  if(typeof result.googleEnabled==='boolean')googleEnabled=result.googleEnabled;
  data=result.data;
  requests=result.requests||[];
  modules=data?.modules||[];
  students=data?.students||[];
  lessons=modules.flatMap(m=>m.lessons.map(l=>({...l,module:m.id}))).sort((a,b)=>(a.day+a.start).localeCompare(b.day+b.start));
  if(!lessons.some(l=>l.id===lessonChoice))lessonChoice=lessons[0]?.id||'';
}
async function api(path,values){
  const response=await fetch('/api/'+path,values===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(values)});
  const result=await response.json();
  if(!response.ok){
    if(response.status===401&&user){receive({user:null});render();}
    throw new Error(result.message);
  }
  return result;
}
function go(target,id){
  page=target;detail=id||'';
  if(target==='asistencia'&&id)lessonChoice=id;
  render();window.scrollTo(0,0);
}
document.addEventListener('click',async event=>{
  const b=event.target.closest('button');
  if(!b)return;
  if(b.dataset.page&&user){go(b.dataset.page,b.dataset.id);return;}
  if(b.id==='toggle-registration'){registering=!registering;render();}
  if(b.id==='logout'||b.id==='refresh-requests'){
    try{
      receive(await api(b.id==='logout'?'logout':'state',b.id==='logout'?{}:undefined));
      go('inicio');
    }catch(error){notification(error.message);}
  }
  if(b.dataset.week!==undefined){weekOffset=Number(b.dataset.week)===0?0:weekOffset+Number(b.dataset.week);render();}
  if(b.id==='open-material'){
    const content=$('#session-material');
    content.hidden=!content.hidden;
    b.textContent=content.hidden?'Ver contenido':'Ocultar contenido';
    if(!content.hidden)content.scrollIntoView({block:'nearest'});
  }
  if(b.dataset.feedback){
    const dialog=$('#feedback-dialog');
    dialog.querySelector('form').reset();
    dialog.querySelector('[name=student]').value=b.dataset.feedback;
    $('#feedback-person').textContent=students.find(s=>s.id===b.dataset.feedback)?.name;
    updateReasons();
    dialog.showModal();
  }
  if(b.id==='close-feedback')$('#feedback-dialog').close();
  switch(b.dataset.editor){
    case 'topic-add': $('#topics-editor').insertAdjacentHTML('beforeend',topicRow());break;
    case 'topic-remove': if(document.querySelectorAll('.topic-editor').length>1)b.closest('.topic-editor').remove();else notification('Debe quedar al menos un tema.');break;
    case 'question-add': b.closest('.topic-editor').querySelector('.questions').insertAdjacentHTML('beforeend',questionRow());break;
    case 'question-remove': b.closest('.question-editor').remove();break;
  }
});
document.addEventListener('change',event=>{
  const target=event.target;
  if(target.id==='attendance-lesson'){lessonChoice=target.value;render();}
  const action=target.form?.dataset.action;
  if(action==='feedback'&&target.name==='kind')updateReasons();
  if(action==='quiz-create'&&target.name==='module')updateTopics();
  if(action==='quiz-create'&&target.name==='topic')updateLimit();
});
document.addEventListener('input',event=>{
  const term=event.target.value.trim().toLowerCase();
  if(event.target.id==='roster-search')document.querySelectorAll('#roster tbody tr').forEach(row=>row.hidden=!row.textContent.toLowerCase().includes(term));
  if(event.target.id==='skill-search'){
    let matches=0;
    document.querySelectorAll('[data-skill]').forEach(a=>{a.hidden=!a.dataset.skill.includes(term);if(!a.hidden)matches++;});
    $('#skill-empty').hidden=matches>0;
  }
});
document.addEventListener('submit',async event=>{
  const f=event.target,action=f.dataset.action;
  if(!action)return;
  event.preventDefault();
  if(action.endsWith('-delete')&&!window.confirm('¿Eliminar este contenido del curso?'))return;
  const fields=new FormData(f,event.submitter);
  const values={...Object.fromEntries(fields),action};
  if(action==='attendance')values.lesson=lessonChoice;
  if(['score','read','deliver','quiz-answer'].includes(action))values.id=detail;
  if(action==='quiz-create')values.topic=fields.getAll('topic');
  if(action==='lesson-save')values.topics=JSON.stringify([...f.querySelectorAll('.topic-editor')].map(t=>({
    name:t.querySelector('[name=topic-name]').value,text:t.querySelector('[name=topic-text]').value,
    q:[...t.querySelectorAll('.question-editor')].map(q=>[0,1,2,3].map(i=>q.querySelector('[name=q'+i+']').value))
  })));
  const buttons=[...f.querySelectorAll('button[type=submit],button:not([type])')];
  buttons.forEach(b=>b.disabled=true);
  try{
    const result=await api(action==='review'?'review':'action',values);
    receive(result);
    if(action==='module-delete'||action==='module-save'&&!values.module)go('contenido');
    else if(action.startsWith('lesson-'))go('contenido',values.module);
    else render();
    if(result.message)notification(result.message);
  }catch(error){notification(error.message);buttons.forEach(b=>b.disabled=false);}
});
try{receive(await api('state'));}catch(error){notification(error.message);}
render();
const authStatus=new URLSearchParams(location.search).get('auth');
const authMessage={
  pending:'Tu solicitud está en la bandeja de administración. Podrás entrar después de que la aprueben.',
  rejected:'Tu solicitud fue rechazada por administración.',
  unregistered:'Esta cuenta no tiene acceso. Selecciona Solicitar acceso al curso.',
  invalid:'No se pudo verificar la cuenta. Usa Gmail o una cuenta institucional de Google Workspace.',
  cancelled:'Cancelaste el ingreso con Google.',
  unavailable:'El ingreso con Google está pendiente de configuración.',
  error:'El intento de inicio de sesión venció. Vuelve a seleccionar tu cuenta.'
};
if(Object.hasOwn(authMessage,authStatus)){
  notification(authMessage[authStatus]);
  const status=document.createElement('p');
  status.setAttribute('role','status');
  status.textContent=authMessage[authStatus];
  $('.login-form')?.append(status);
  history.replaceState(null,'',location.pathname);
}
