# CEABIEN · Sistema de Gestión Institucional

Aplicación React + Vite preparada para Netlify como PWA y conectada a Supabase.

## 1. Requisitos
- Node.js 20 o superior
- Proyecto de Supabase
- Cuenta de Netlify

## 2. Configurar Supabase
1. Crea un proyecto en https://supabase.com.
2. En Authentication > Providers, habilita Phone.
3. Configura un proveedor SMS si vas a exigir verificación del número.
4. En Authentication > URL Configuration, registra la URL local y la URL final de Netlify.
5. Abre SQL Editor y ejecuta `supabase/schema.sql`.
6. En Project Settings > API copia Project URL y la publishable key (o anon key heredada).
7. Crea un bucket privado llamado `ceabien-archivos` si vas a usar almacenamiento de documentos. Configura políticas de Storage antes de subir archivos.

**Importante:** el primer usuario que se registre será administrador y quedará aprobado automáticamente. Los siguientes quedan como miembros pendientes. Registra primero el correo del administrador. El trigger asigna el primer rol en el servidor; no confíes en datos enviados por el navegador para decidir roles.

## 3. Ejecutar localmente
```bash
npm install
cp .env.example .env
```
Edita `.env` con:
```env
VITE_SUPABASE_URL=https://TU-PROYECTO.supabase.co
VITE_SUPABASE_ANON_KEY=TU_PUBLISHABLE_O_ANON_KEY
```
Después:
```bash
npm run dev
```

## 4. Publicar en Netlify
1. Sube este proyecto a un repositorio Git.
2. En Netlify selecciona Add new site > Import an existing project.
3. Build command: `npm run build`
4. Publish directory: `dist`
5. En Site configuration > Environment variables agrega `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
6. Vuelve a desplegar.

El archivo `netlify.toml` ya contiene la configuración de build y el fallback de rutas SPA.

## 5. Notas de alcance de esta primera entrega
Incluye:
- Login y registro por correo electrónico + contraseña.
- Bloqueo de acceso hasta aprobación.
- Panel institucional adaptable.
- Resumen de tareas, integrantes y avisos.
- Consulta de tareas y creación administrativa.
- Formularios iniciales de bitácora, calendario, encuestas, avisos, directorio y recursos enlazados.
- PWA instalable y estilos institucionales.

Antes de usarlo con información real, completar y probar los flujos de votación (insertar/consultar resultados sin revelar votos anónimos), carga de archivos a Storage, edición de estados/asignaciones de tareas, calendario mensual/semanal, validación de permisos y políticas Storage. El SQL aplica seguridad base, pero debe revisarse con cuentas de prueba admin/miembro/no aprobado.

## 6. Seguridad
- Nunca pongas `service_role` en variables `VITE_*` ni en el navegador.
- Las tablas usan RLS.
- El límite de cinco integrantes debe validarse también en el servidor antes de producción; el frontend no es un control de seguridad.
- El flujo de primer administrador debe probarse con registro simultáneo y con usuarios eliminados.
- Para cuentas telefónicas, Supabase Auth requiere formato E.164, por ejemplo `+529511234567`.


## Migrar una instalación existente de celular a correo
Si ya ejecutaste el SQL anterior en Supabase, NO vuelvas a ejecutar todo `schema.sql`.
En su lugar, abre `supabase/migration_email_login.sql` y ejecútalo una sola vez en Supabase > SQL Editor.
Después, sube los archivos actualizados a GitHub para que Netlify vuelva a compilar.
