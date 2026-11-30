# GitHub Pages + Cloudflare Workers y D1

El sitio usa GitHub Pages para las pantallas, un Worker para sortear y verificar permisos, y D1 para conservar familia, participantes y resultados. Esta configuración evita la pausa semanal de Supabase. No hay que programar visitas ni consultas para mantenerla activa.

**Este paquete todavía no está desplegado.** Requiere una cuenta de GitHub y una de Cloudflare. Usa los planes gratuitos; no necesitas contratar un dominio. Se aplican los límites y condiciones vigentes de cada servicio.

## 1. Preparar GitHub

1. Crea un repositorio en GitHub, con rama `main`. Para usar Pages con GitHub Free puedes utilizar un repositorio público.
2. El código vive en la carpeta `intercambio-github-pages/`. En la **raíz** del repositorio deben estar `.gitignore` y `.github/workflows/pages.yml` (el workflow ya trabaja dentro de esa carpeta). Usa Git para subirlos: la subida desde la web suele omitir las carpetas y archivos que empiezan con punto. Los comandos de `npm`/`wrangler` de esta guía se ejecutan dentro de `intercambio-github-pages/`.
3. En **Settings → Pages → Build and deployment**, selecciona **GitHub Actions**.
4. Tu dirección habitual será `https://TU_USUARIO.github.io/TU_REPOSITORIO/`. Conserva la ruta del repositorio y la barra final.

El primer workflow puede fallar porque todavía falta configurar `API_BASE_URL`. Se volverá a ejecutar al terminar los siguientes pasos.

## 2. Crear D1

Instala Node.js 22.18 o posterior. Abre una terminal dentro de la carpeta descomprimida y ejecuta:

```sh
npm install
npx wrangler login
npx wrangler d1 create intercambio-familiar
```

El último comando mostrará el `database_id` de la base creada. Abre `wrangler.jsonc` y:

- Reemplaza `REEMPLAZAR_CON_DATABASE_ID` con ese identificador.
- Reemplaza `PUBLIC_BASE_URL` por tu URL real de GitHub Pages, por ejemplo `https://TU_USUARIO.github.io/TU_REPOSITORIO/`.

El identificador de la base y la URL pública pueden permanecer en ese archivo. Tu clave del organizador no debe escribirse ahí.

Crea las tablas en D1 remoto:

```sh
npx wrangler d1 execute intercambio-familiar --remote --file cloudflare/schema.sql
```

El script crea `exchanges` y `deliveries` sin datos personales. No borra tablas existentes. No omitas `--remote`: sin esa opción configurarías una base de prueba local.

## 3. Publicar el Worker y proteger el sorteo

```sh
npx wrangler deploy
```

Conserva la URL que indique Wrangler, por ejemplo `https://intercambio-familiar-api.TU_SUBDOMINIO.workers.dev`. No necesitas un dominio propio.

Ahora agrega tu clave privada:

```sh
npx wrangler secret put ORGANIZER_KEY
```

Cuando lo pida, pega una clave aleatoria de entre 32 y 128 caracteres (letras, números, guiones o guiones bajos). Puedes generar una con:

```sh
node -e "console.log(require('node:crypto').randomBytes(24).toString('base64url'))"
```

Guárdala para ti. También puedes conservar tu acceso usando la clave que ya tienes en `data/organizer-key`, **sin subir ese archivo**. No pongas la clave en GitHub, `public/`, `wrangler.jsonc` ni en las variables del frontend. Antes de configurar el secreto, el Worker responde 503 y no permite sortear.

Comprueba esta dirección pública:

```text
https://intercambio-familiar-api.TU_SUBDOMINIO.workers.dev/api/health
```

Debe responder `{"ok":true,"storage":"D1"}`. Esto comprueba que el manejador esté configurado; la lectura y escritura reales se validan con un intercambio de prueba.

## 4. Conectar GitHub Pages

En GitHub ve a **Settings → Secrets and variables → Actions → Variables → New repository variable**.

Crea esta variable pública:

| Nombre | Valor |
| --- | --- |
| `API_BASE_URL` | La URL del Worker, por ejemplo `https://intercambio-familiar-api.TU_SUBDOMINIO.workers.dev` |

No agregues `/api` ni ninguna clave. Esta variable es solo la dirección pública del servidor.

Ve a **Actions → Publicar en GitHub Pages → Run workflow** y selecciona `main`. El workflow ejecuta las pruebas, genera la configuración pública y publica solo las pantallas. Los siguientes cambios que subas a `main` volverán a publicar Pages.

Los cambios del backend requieren ejecutar de nuevo `npx wrangler deploy`. No necesitas volver a crear la base ni cambiar el secreto en cada actualización.

## 5. Probar el flujo completo

1. Abre `https://TU_USUARIO.github.io/TU_REPOSITORIO/#organizer=TU_CLAVE_PRIVADA`.
2. Escribe el nombre de tu familia, pega dos o más participantes de prueba y revisa los datos.
3. Sortea y confirma las asignaciones en tu panel.
4. Copia una invitación individual y ábrela en otro dispositivo. Debe mostrar la familia y permitir descubrir solo su asignación; no debe permitir sortear ni cargar listas.
5. Recarga y comprueba que los resultados sigan iguales y las marcas de enviado se conserven.
6. Prueba WhatsApp con un número tuyo antes de usar los números de tu familia. El mensaje debe incluir solo la invitación individual, sin revelar la asignación ni el acceso del organizador.

## Seguridad del enlace del organizador

Al abrir `#organizer=TU_CLAVE`, la app guarda la clave solo en esa pestaña y la **borra de la URL** de inmediato, para que no quede en el historial, marcadores ni capturas. Si cierras la pestaña, vuelve a abrir el enlace con la clave. Aun así, no lo abras en dispositivos compartidos. Si crees que se filtró, cámbiala con `npx wrangler secret put ORGANIZER_KEY`.

El enlace de organización de cada intercambio (`#exchange=…` o `#admin=…`) permite ver todos los teléfonos y asignaciones: trátalo como contraseña.

## Borrar los datos al terminar

Cuando termine el intercambio, borra nombres, teléfonos y asignaciones de D1:

```sh
npm run db:purge
```

Es irreversible. Haz antes una copia privada si la necesitas.

## Inactividad, límites y copias

A diferencia del plan gratuito de Supabase utilizado en el paquete anterior, aquí no se configura una base que se pause después de una semana sin consultas. No hay cron, pings ni visitas automáticas.

Workers Free admite actualmente 100,000 solicitudes al día. D1 Free tiene límites diarios de lectura y escritura y límites de almacenamiento. Para 40 familiares, el flujo normal representa una fracción de esas cuotas. Si un día se alcanzan las cuotas de D1, las consultas fallan hasta el siguiente reinicio del límite; los datos guardados no se ven afectados. Los proveedores pueden cambiar sus condiciones; esto no promete disponibilidad perpetua.

D1 ofrece recuperación Time Travel según el plan. También puedes crear una copia manual en una carpeta privada y conservarla fuera de GitHub:

```sh
mkdir backups
npx wrangler d1 export intercambio-familiar --remote --output backups/intercambio.sql
```

La carpeta `backups/` está excluida por `.gitignore`. Las copias contienen datos personales y enlaces privados; no las publiques.

## Problemas comunes

- **503 por configuración:** verifica el binding `DB`, `ORGANIZER_KEY` y `PUBLIC_BASE_URL` en el Worker.
- **Origen no permitido o CORS:** actualiza `PUBLIC_BASE_URL` con la dirección real de Pages y vuelve a desplegar el Worker.
- **No such table:** ejecuta `cloudflare/schema.sql` con `--remote` sobre la base correcta.
- **404 en scripts o invitaciones:** publica con el workflow incluido y conserva la ruta del repositorio en la URL.
- **El workflow falla por API_BASE_URL:** agrega la variable del paso 4 y vuelve a ejecutar el workflow.

## Documentación oficial

- [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)
- [Primeros pasos con Cloudflare D1](https://developers.cloudflare.com/d1/get-started/)
- [Secretos de Workers](https://developers.cloudflare.com/workers/configuration/secrets/)
- [Límites de Workers](https://developers.cloudflare.com/workers/platform/limits/)
- [Precio y cuotas de D1](https://developers.cloudflare.com/d1/platform/pricing/)
- [Qué sucede al superar las cuotas gratuitas de D1](https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/)
