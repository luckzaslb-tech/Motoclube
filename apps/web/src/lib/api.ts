import { DemoApi, SupabaseApi, type KeyValueStore, type RoleApi } from '@role/core';
import { resizeImage } from './image';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

const local: KeyValueStore = {
  get: (k) => localStorage.getItem(k),
  set: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      // Sem espaço (fotos grandes no demo): segue só em memória.
    }
  },
  remove: (k) => localStorage.removeItem(k)
};

const blobToDataUrl = async (b: Blob) => {
  const small = await resizeImage(b, 1200, 0.78);
  return await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(small);
  });
};

/** Sem Supabase configurado, o app roda inteiro em modo demo. */
export const api: RoleApi =
  url && key
    ? new SupabaseApi(url, key)
    : new DemoApi(local, { assetBase: import.meta.env.BASE_URL, fileToUrl: blobToDataUrl });

export const demo = api instanceof DemoApi ? api : null;

// Só no demo: um link com ?demo=rafael (ou marcos, juliana) já entra como essa
// pessoa e abre a tela do link, sem passar por "Entrar". Ex.: /garagem?demo=rafael
if (demo) {
  const params = new URLSearchParams(window.location.search);
  const who = params.get('demo');
  if (who && ['rafael', 'marcos', 'juliana'].includes(who)) {
    demo.signInAs(who);
    params.delete('demo');
    const rest = params.toString();
    window.history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash);
  }
}

export const appUrl = (path: string) => new URL(path, window.location.origin).toString();
