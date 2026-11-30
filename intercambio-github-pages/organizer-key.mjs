import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { token } from './core.mjs';
export async function organizerKey() {
  if (process.env.ORGANIZER_KEY) {
    if (!/^[A-Za-z0-9_-]{32,128}$/.test(process.env.ORGANIZER_KEY)) throw new Error('ORGANIZER_KEY debe tener entre 32 y 128 caracteres aleatorios.');
    return process.env.ORGANIZER_KEY;
  }
  const file = join(dirname(process.env.DATABASE_PATH || './data/intercambio.sqlite'), 'organizer-key');
  await mkdir(dirname(file), { recursive: true, mode: 0o700 });
  try { return (await readFile(file, 'utf8')).trim(); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const key = token();
    try { await writeFile(file, key + '\n', { flag: 'wx', mode: 0o600 }); return key; }
    catch (error) { if (error.code === 'EEXIST') return (await readFile(file, 'utf8')).trim(); throw error; }
  }
}
