CEABIEN - paquete fuente preparado para Netlify

IMPORTANTE: Este ZIP contiene el CODIGO FUENTE, no una carpeta dist ya compilada.
No lo subas directamente a Netlify Drop, porque Drop publica archivos estaticos y no ejecuta npm build.

Para publicarlo sin usar tu computadora:
1. Descomprime este ZIP.
2. Sube la carpeta del proyecto a un repositorio GitHub.
3. En Netlify: Add new site > Import an existing project > GitHub.
4. Build command: npm run build
5. Publish directory: dist
6. Conserva las variables VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en Netlify.
7. Pulsa Deploy.

La configuracion netlify.toml ya define npm run build y dist.
El archivo .env incluido es para compilacion local; las variables de Netlify son preferibles para despliegues.
La clave sb_publishable es una clave publica. Nunca incluyas una secret key ni service_role en el frontend.
