import { cp, mkdir, writeFile, rm, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
export async function buildPages(apiBaseUrl, output = new URL('../dist/', import.meta.url)) {
  const url = new URL(apiBaseUrl || 'missing:');
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('Configura API_BASE_URL con la URL HTTPS de tu Worker de Cloudflare (sin /api).');
  await rm(output, {recursive:true,force:true}); await mkdir(output,{recursive:true});
  await cp(new URL('../public/', import.meta.url),output,{recursive:true});
  const base = new URL('./', output instanceof URL ? output : new URL(output.endsWith('/') ? output : output+'/', 'file:///'));
  await writeFile(new URL('config.mjs',base), `// Configuración pública; no contiene secretos.\nexport const config = ${JSON.stringify({apiBaseUrl:url.href.replace(/\/$/,'')})};\n`);
  await writeFile(new URL('.nojekyll',base),'');
  // GitHub Pages no permite headers propios: la CSP va en <meta> y debe permitir solo el origen exacto de la API.
  const htmlFile=new URL('index.html',base); const html=await readFile(htmlFile,'utf8');
  const marker="connect-src 'self';";
  if(!html.includes(marker)) throw new Error('index.html no tiene la CSP esperada.');
  await writeFile(htmlFile, html.replace(marker, `connect-src 'self' ${url.origin};`));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await buildPages(process.env.API_BASE_URL);
  console.log('GitHub Pages: archivos estáticos listos en dist/.');
}
