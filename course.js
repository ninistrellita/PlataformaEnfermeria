export const modules = [
  {id:'bio',name:'Bioseguridad y prevención',desc:'Identificación de riesgos y cultura de seguridad.',icon:'✚',lessons:[
    {id:'hig',day:'2026-12-02',name:'Higiene de manos',topics:[
      {name:'Momentos de higiene',text:'La higiene de manos forma parte de la prevención de infecciones. El modelo de cinco momentos incluye realizarla antes de tocar al paciente, antes de una tarea limpia o aséptica, después de exposición a líquidos corporales, después de tocar al paciente y después de tocar su entorno.',q:[
        ['¿Qué acción antecede a tocar al paciente?','Higiene de manos','Registrar la asistencia','Retirar el material'],
        ['¿Qué momento corresponde al contacto con objetos del entorno del paciente?','Después de tocar su entorno','Solo antes de salir del edificio','Únicamente al iniciar el turno'],
        ['¿Cuántos momentos incluye el modelo revisado?','Cinco','Tres','Siete'],
        ['¿Cuándo se contempla la higiene respecto a una tarea limpia o aséptica?','Antes de la tarea','Solo al final del turno','Durante el registro de notas']]},
      {name:'Guantes y manos',text:'El uso de guantes no sustituye la higiene de manos. En la simulación, el estudiante identifica las oportunidades de higiene y explica su relación con la prevención de infecciones.',q:[
        ['¿Los guantes sustituyen la higiene de manos?','No','Sí','Solo cuando son nuevos'],
        ['¿Cuál es el propósito de identificar oportunidades de higiene?','Prevenir infecciones','Calcular la asistencia','Clasificar calificaciones']]}
    ]},
    {id:'ppe',day:'2026-12-03',name:'Protección personal y reporte',topics:[
      {name:'Riesgos y protección personal',text:'El equipo de protección personal se selecciona según el riesgo de exposición y el protocolo institucional. En una práctica simulada conviene identificar la tarea y sus riesgos antes de elegir el equipo.',q:[
        ['¿Qué guía la elección del equipo?','El riesgo y el protocolo','El color del uniforme','La duración del descanso'],
        ['¿Qué se identifica antes de elegir el equipo?','La tarea y sus riesgos','La nota del módulo','El horario de almuerzo']]},
      {name:'Reporte de incidentes',text:'Un reporte académico describe los hechos observados de manera objetiva, con fecha y contexto. Para los ejercicios del aula se emplean casos ficticios y se evitan datos personales de pacientes.',q:[
        ['¿Cómo se describen los hechos?','De manera objetiva','Como rumores','Sin contexto'],
        ['¿Qué casos se emplean en el aula?','Casos ficticios','Historias identificables','Expedientes reales completos']]}
    ]}
  ]},
  {id:'cui',name:'Fundamentos del cuidado',desc:'Registro y comunicación durante la práctica simulada.',icon:'♡',lessons:[
    {id:'sign',day:'2026-12-04',name:'Registro de signos vitales',topics:[
      {name:'Registro objetivo',text:'En la simulación se observan temperatura, pulso, respiración y presión arterial. El registro incluye el valor, la unidad y la hora de la medición. Se comunica cualquier hallazgo al responsable de la práctica siguiendo el protocolo del centro.',q:[
        ['¿Qué acompaña al valor registrado?','Unidad y hora','Número de salón','Nota del módulo'],
        ['¿A quién se comunica un hallazgo en la práctica?','Al responsable de la práctica','A un grupo público','A otros cursos'],
        ['¿Cuál es un signo revisado en la sesión?','Pulso','Estatura','Grupo sanguíneo']]}
    ]},
    {id:'com',day:'2026-12-07',name:'Comunicación del cuidado',topics:[
      {name:'Escucha y privacidad',text:'La comunicación respetuosa incorpora escucha activa y lenguaje claro. Durante la actividad se practica explicar una instrucción y pedir a la otra persona que la exprese con sus palabras. La información se maneja según las pautas de privacidad institucionales.',q:[
        ['¿Qué ayuda a comprobar la comprensión?','Pedir que explique con sus palabras','Repetir más rápido','Cambiar de tema'],
        ['¿Qué forma parte de la comunicación respetuosa?','Escucha activa','Interrumpir','Usar jerga innecesaria']]}
    ]}
  ]}
];
export const lessons=modules.flatMap(m=>m.lessons.map(l=>({...l,module:m.id,start:'14:00',end:'17:00'})));
export function attendanceStatus(time, lesson){
  const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));
  const arrival=minutes(time),start=minutes(lesson.start),end=minutes(lesson.end);
  if(arrival<start)return '';
  if(arrival>end)return 'Inasistencia';
  return arrival<=start+15?'A tiempo':'Llegada tarde';
}
export function grade(base,bonus){
  return base==null?null:Math.min(100,Math.round((base+bonus)*100)/100);
}
