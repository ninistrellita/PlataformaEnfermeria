# Plataforma de Enfermería

Portal académico de IETDH Medical Duarte con tres roles. El servidor Node.js 24 guarda las cuentas, sesiones y registros académicos en SQLite. Los módulos iniciales contienen material de ejemplo.

## Configurar el ingreso con Google

En [Google Auth Platform](https://console.cloud.google.com/auth/clients), configura la pantalla de consentimiento y crea un cliente OAuth de tipo **Aplicación web**. Para una prueba local, añade esta **URI de redireccionamiento autorizada**:

```text
http://localhost:3000/auth/google/callback
```

Si la aplicación está en modo de prueba, agrega los correos de los participantes como usuarios de prueba en Google Auth Platform. Para alojamiento público, añade la URI de callback del dominio HTTPS que usarás.

Desde la carpeta del proyecto, con Node.js 24 instalado, configura el servidor en PowerShell:

```powershell
$env:APP_ORIGIN = 'http://localhost:3000'
$env:ADMIN_EMAIL = Read-Host 'Correo de Google de administración'
$env:GOOGLE_CLIENT_ID = Read-Host 'ID del cliente OAuth'
$env:GOOGLE_CLIENT_SECRET = Read-Host 'Secret del cliente OAuth' -MaskInput
npm start
```

Abre [el portal local](http://localhost:3000). Usa el correo exacto configurado en `ADMIN_EMAIL` cuando el selector de Google aparezca. Esa variable inicializa la cuenta en una base nueva. En una base existente se conserva el correo del administrador registrado.

Los aspirantes usan **Solicitar acceso al curso**, eligen el rol y seleccionan su cuenta de Gmail o Google Workspace. Google verifica la identidad y el portal registra la solicitud. El administrador confirma el rol y decide si la aprueba o la rechaza desde su bandeja. Solo las cuentas aprobadas pueden iniciar sesión. Una cuenta académica anterior sin vínculo con Google vuelve a revisión al vincularse por primera vez.

En **Contenido**, administración puede crear y editar módulos, horarios, temas y bancos de preguntas. Se pueden eliminar sesiones y módulos sin historial académico. El docente gestiona asistencia por código, observaciones, quices y calificaciones. El estudiante consulta sus propios registros.

## Pruebas

```powershell
npm test
```

Las pruebas usan una base temporal y simulan las respuestas de Google con credenciales firmadas de prueba. La autenticación local por contraseña se habilita únicamente en el entorno automatizado de pruebas.

## Alojamiento

Ejecuta el servidor en un alojamiento compatible con Node.js 24 y almacenamiento persistente para SQLite. Configura `NODE_ENV=production`, `APP_ORIGIN` con el origen HTTPS exacto, `HOST=0.0.0.0` si el alojamiento lo requiere y `DATABASE_PATH` dentro del volumen persistente. Usa los secretos del alojamiento para las credenciales OAuth. GitHub Pages sirve archivos estáticos y no ejecuta este servidor.
