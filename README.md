# Plataforma de Enfermería

Portal académico de IETDH Medical Duarte con tres roles. El servidor Node.js 24 guarda las cuentas, sesiones y registros académicos en SQLite. Los módulos iniciales contienen material de ejemplo.

## Ejecutar en Windows

Desde la carpeta del proyecto, con Node.js 24 instalado, configura la primera cuenta de administración:

```powershell
$env:ADMIN_EMAIL = 'administracion@example.com'
$env:ADMIN_PASSWORD = Read-Host 'Contraseña inicial de administración (mínimo 12 caracteres)' -MaskInput
npm start
```

Abre http://127.0.0.1:3000 e inicia sesión con esa cuenta. El servidor crea el administrador en el primer arranque. En siguientes arranques usa la cuenta que quedó en SQLite. La contraseña se guarda como un hash con sal.

Los aspirantes usan **Solicitar acceso al curso**, indican su correo y piden el rol de estudiante o docente. La bandeja de administración muestra las solicitudes y permite confirmar el rol, aprobarlas o rechazarlas. La revisión se realiza dentro del portal y el acceso queda habilitado al aprobar la solicitud. Esta versión no envía mensajes automáticos ni verifica la titularidad del correo.

En **Contenido**, administración puede crear y editar módulos, horarios, temas y bancos de preguntas. Se pueden eliminar sesiones y módulos sin historial académico. El docente gestiona asistencia por código, observaciones, quices y calificaciones. El estudiante consulta sus propios registros.

## Pruebas

```powershell
npm test
```

La prueba arranca un servidor local y usa una base temporal independiente.

## Alojamiento

Ejecuta el servidor en un alojamiento compatible con Node.js 24 y almacenamiento persistente para SQLite. Configura `NODE_ENV=production`, `APP_ORIGIN` con el origen HTTPS exacto, `HOST=0.0.0.0` si el alojamiento lo requiere y `DATABASE_PATH` dentro del volumen persistente. Haz copias de seguridad de la base de datos. Los datos de autenticación, bases locales y capturas de referencia se mantienen fuera del código fuente. GitHub Pages sirve archivos estáticos y no ejecuta este servidor.
