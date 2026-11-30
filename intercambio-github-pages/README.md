# Entre nosotros — Intercambio familiar

App en español para un intercambio familiar. Solo el organizador carga la lista y hace el sorteo. Cada persona da y recibe exactamente una vez, sin autoasignaciones. Los participantes abren su enlace de WhatsApp y descubren únicamente su resultado.

## Publicar en GitHub Pages

Este proyecto está preparado para **GitHub Pages + Cloudflare Workers y D1**:

- **GitHub Pages:** pantallas de la app, publicadas desde `public/` mediante GitHub Actions.
- **Cloudflare D1:** nombre de familia, participantes, teléfonos, sorteo y avance manual de invitaciones.
- **Cloudflare Worker:** ejecuta el sorteo, verifica el acceso del organizador y devuelve el resultado de cada invitación.

**Empieza por [DESPLIEGUE.md](DESPLIEGUE.md).** Subir los archivos a GitHub no crea ni configura Cloudflare automáticamente. No se ha publicado este proyecto en Internet ni se ha conectado a una base D1 real.

El ZIP es de código fuente: descomprímelo y sube su contenido al repositorio, incluidos `.github/` y `.gitignore` en la raíz del repositorio (fuera de esta carpeta). No subas únicamente el ZIP. Las pantallas, por sí solas, no pueden sortear ni guardar datos sin la API de Cloudflare configurada.

## Flujo del organizador

1. Abre tu enlace privado `URL_DE_LA_APP/#organizer=TU_CLAVE`.
2. Escribe **Nombre de la familia**, por ejemplo `Familia García`.
3. Pega la lista completa. Un nombre y un teléfono mexicano de 10 dígitos por renglón:

```text
Ana García, 5512345678
Luis Pérez, 3312345678
María López, 8112345678
```

También puedes pegar dos columnas de Excel. Se admiten comas, punto y coma, tabuladores, barras verticales o espacios entre nombre y teléfono. No necesitas escribir +52.

4. Pulsa **Revisar lista**. Corrige los renglones con nombres repetidos o números incorrectos. Se admiten de 2 a 100 personas. Si editas la lista, debes volver a revisarla.
5. Revisa nombres y teléfonos y pulsa **Hacer el sorteo** una vez.
6. Comprueba las asignaciones con **Ver quién le regala a quién**.
7. Usa **Abrir WhatsApp de…**, confirma el envío dentro de WhatsApp y vuelve para pulsar **Ya lo envié · siguiente**. El avance se guarda en la base de datos.

El nombre de la familia aparece en el panel, el historial, la pantalla de cada participante y el mensaje de WhatsApp. Los sorteos antiguos sin nombre conservan sus enlaces y muestran `Intercambio familiar`.

El botón de WhatsApp prepara un mensaje con el enlace individual; no revela el resultado en el texto ni envía mensajes automáticamente. Las marcas de enviado son tu confirmación manual, no acuses de entrega. Los participantes no necesitan registrarse ni instalar una app.

## Datos y acceso

No se guardan nombres, teléfonos ni resultados en localStorage, sessionStorage, IndexedDB o cookies. El borrador anterior al sorteo está en memoria y se pierde al recargar; los datos se guardan al pulsar **Hacer el sorteo**.

El acceso principal del organizador permite crear sorteos y recuperar los 20 intercambios más recientes. Un enlace de organización de un intercambio permite revisar sus resultados y gestionar sus invitaciones, pero no crear otros sorteos. Cada enlace individual permite consultar solo la asignación de esa persona. Quien tenga un enlace puede usar sus permisos: conserva el tuyo y comparte solo cada invitación individual.

La clave del organizador permanece en los secretos del Worker y no se publica en Pages ni GitHub. D1 se conecta internamente al Worker mediante el binding `DB`: el navegador no recibe acceso directo a la base de datos. La API exige el token del organizador para crear sorteos y un token individual para consultar una asignación.

El plan gratuito de Workers y D1 tiene límites de uso. Esta configuración evita la pausa semanal por inactividad de Supabase y no necesita tareas que hagan consultas de mantenimiento. No es una garantía de disponibilidad perpetua: se aplican las condiciones vigentes del proveedor. Para 40 familiares, el uso normal esperado está muy por debajo de los límites gratuitos. Exporta una copia de los datos que quieras conservar.

## Probar en esta computadora

Requiere Node.js 22.18 o posterior. No hay dependencias de la app que instalar.

```sh
node --env-file-if-exists=.env server.mjs
```

Abre http://127.0.0.1:3000. Tu clave local se crea una vez en `data/organizer-key`; abre `http://127.0.0.1:3000/#organizer=TU_CLAVE` para acceder a tu panel. La versión local usa SQLite en `data/intercambio.sqlite`. Conserva ese archivo si quieres conservar los sorteos de prueba. Los datos locales no se migran automáticamente a D1.

En modo local, WhatsApp permanece deshabilitado porque los enlaces de 127.0.0.1 no abren en otros teléfonos. Los participantes no pueden crear sorteos ni siquiera llamando directamente a la API sin la clave del organizador.

El servidor local Node usa SQLite para pruebas. La versión publicada usa el Worker y D1; no necesitas dejar tu computadora encendida. No hay transferencia automática de los datos locales.

## Verificación

```sh
node --test
```

Pruebas: importación y límites de listas, validación de nombres y teléfonos, 3,500 sorteos sin repeticiones ni autoasignaciones, privacidad de invitaciones, bloqueo de creación sin acceso del organizador, reintentos concurrentes, persistencia después de reiniciar, nombre de familia, avance de envíos, CORS y enlaces bajo la ruta de un repositorio de Pages. También se comprueba que el paquete de Pages contenga solo archivos estáticos y la URL pública de la API.

Se prueban el Worker y sus consultas SQL con un grupo de 40 personas, incluyendo persistencia y permisos. El paquete del Worker se compila con Wrangler. La configuración y el funcionamiento contra tu proyecto real de Cloudflare deben validarse después del despliegue.

## Estructura

- `public/`: pantallas, validación de listas y mensajes de WhatsApp.
- `api.mjs`, `core.mjs`: lógica compartida entre el servidor local y el Worker.
- `cloudflare/worker.mjs`, `cloudflare/d1-store.mjs`: API y persistencia D1.
- `cloudflare/schema.sql`, `wrangler.jsonc`: esquema y configuración, sin datos personales.
- `.github/workflows/pages.yml`: prueba y publicación del frontend.
- `scripts/build-pages.mjs`: genera el sitio estático en `dist/`.
- `server.mjs`, `store.mjs`, `organizer-key.mjs`: ejecución local opcional.
- `test/`: pruebas automatizadas.
