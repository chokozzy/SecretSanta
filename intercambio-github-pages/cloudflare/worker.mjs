import { createApi } from '../api.mjs';
import { d1Store } from './d1-store.mjs';
export default {
  async fetch(request, env) {
    if (!env.DB || !env.ORGANIZER_KEY || !env.PUBLIC_BASE_URL) return Response.json({ error: 'Falta configurar la base D1, la clave del organizador o la URL pública.' }, { status: 503 });
    try {
      const handle = createApi({ store: d1Store(env.DB), organizerSecret: env.ORGANIZER_KEY, publicBaseUrl: env.PUBLIC_BASE_URL, allowedOrigin: new URL(env.PUBLIC_BASE_URL).origin });
      return await handle(request);
    } catch { return Response.json({ error: 'La configuración del servidor no es válida.' }, { status: 503 }); }
  }
};
