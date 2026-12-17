// Busca de lugares, distância pela estrada e fotos do lugar.
// Tudo com serviços abertos e sem chave, chamados direto do navegador:
// - Photon (komoot), sobre o OpenStreetMap: busca de lugar enquanto digita.
// - OSRM: rota de carro entre as paradas (km e tempo de cada trecho).
//   O servidor de demonstração do projeto OSRM é o principal; o da FOSSGIS é o reserva.
// - Wikimedia Commons e Wikipedia: fotos tiradas perto do lugar.

import type { LatLon, Leg } from '@role/core';

export interface Place extends LatLon {
  /** "Vista Chinesa, Rio de Janeiro": vai para o nome da parada. */
  label: string;
  /** "Estrada da Vista Chinesa · Tijuca · RJ": linha de apoio na lista. */
  detail: string;
  /** Cidade, bairro ou região inteira (e não um ponto). */
  area: boolean;
}

const AREA_TYPES = new Set(['city', 'town', 'village', 'district', 'county', 'state', 'locality', 'suburb']);
const UF: Record<string, string> = {
  Acre: 'AC', Alagoas: 'AL', Amapá: 'AP', Amazonas: 'AM', Bahia: 'BA', Ceará: 'CE', 'Distrito Federal': 'DF',
  'Espírito Santo': 'ES', Goiás: 'GO', Maranhão: 'MA', 'Mato Grosso': 'MT', 'Mato Grosso do Sul': 'MS',
  'Minas Gerais': 'MG', Pará: 'PA', Paraíba: 'PB', Paraná: 'PR', Pernambuco: 'PE', Piauí: 'PI',
  'Rio de Janeiro': 'RJ', 'Rio Grande do Norte': 'RN', 'Rio Grande do Sul': 'RS', Rondônia: 'RO', Roraima: 'RR',
  'Santa Catarina': 'SC', 'São Paulo': 'SP', Sergipe: 'SE', Tocantins: 'TO'
};

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: Record<string, string | undefined>;
}

const uniq = (parts: Array<string | undefined>) => parts.filter((p, i, a): p is string => !!p && a.indexOf(p) === i);

const toPlace = (f: PhotonFeature): Place | null => {
  const p = f.properties;
  const [lon, lat] = f.geometry.coordinates;
  const street = p.street ? uniq([p.street, p.housenumber]).join(', ') : undefined;
  const title = p.name ?? street;
  if (!title) return null;
  const city = p.city ?? p.town ?? p.village ?? p.county;
  const uf = p.state ? (UF[p.state] ?? p.state) : undefined;
  const area = AREA_TYPES.has(p.type ?? '');
  const label = uniq([title, area ? uf : city]).join(', ');
  const detail = uniq([p.name ? street : undefined, p.district, area ? undefined : city, area ? p.country : uf]).join(' · ');
  return { lat, lon, label, detail, area };
};

/** Lugares que batem com o texto, puxando para perto de `near` quando houver. */
export const searchPlaces = async (q: string, near: LatLon | null, signal?: AbortSignal): Promise<Place[]> => {
  const params = new URLSearchParams({ q, limit: '7', lang: 'default' });
  if (near) {
    params.set('lat', String(near.lat));
    params.set('lon', String(near.lon));
  } else {
    // Sem referência ainda: puxa para o Brasil.
    params.set('lat', '-15.8');
    params.set('lon', '-47.9');
    params.set('zoom', '4');
  }
  const r = await fetch(`https://photon.komoot.io/api/?${params}`, { signal });
  if (!r.ok) throw new Error('A busca de lugares não respondeu.');
  const j = (await r.json()) as { features: PhotonFeature[] };
  const out: Place[] = [];
  for (const f of j.features) {
    const place = toPlace(f);
    if (place && !out.some((o) => o.label === place.label && o.detail === place.detail)) out.push(place);
  }
  return out;
};

const ROUTERS = [
  'https://router.project-osrm.org/route/v1/driving/',
  'https://routing.openstreetmap.de/routed-car/route/v1/driving/'
];

/** Trechos pela estrada entre os pontos, na ordem. */
export const routeLegs = async (points: LatLon[], signal?: AbortSignal): Promise<Leg[]> => {
  const path = points.map((p) => `${p.lon.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
  let lastError: unknown = null;
  for (const base of ROUTERS) {
    try {
      const r = await fetch(`${base}${path}?overview=false`, { signal });
      const j = (await r.json()) as { code: string; routes?: Array<{ legs: Array<{ distance: number; duration: number }> }> };
      const legs = j.routes?.[0]?.legs;
      if (j.code === 'Ok' && legs) return legs.map((l) => ({ km: l.distance / 1000, min: l.duration / 60 }));
      if (j.code === 'NoRoute') throw new Error('Não achamos caminho de estrada entre essas paradas.');
      lastError = new Error('A rota não foi calculada.');
    } catch (e) {
      if (signal?.aborted) throw e;
      lastError = e;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('A rota não foi calculada.');
};

interface WikiPage {
  index?: number;
  title: string;
  thumbnail?: { source: string; width: number; height: number };
  imageinfo?: Array<{ thumburl?: string; thumbwidth?: number; thumbheight?: number; mime?: string }>;
}

const wiki = async (host: string, params: Record<string, string>, signal?: AbortSignal): Promise<WikiPage[]> => {
  const r = await fetch(`https://${host}/w/api.php?${new URLSearchParams({ ...params, format: 'json', origin: '*' })}`, { signal });
  if (!r.ok) return [];
  const j = (await r.json()) as { query?: { pages?: Record<string, WikiPage> } };
  return Object.values(j.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
};

// Mapas, brasões, bandeiras e desenhos não servem de foto do lugar.
const NOT_A_PHOTO = /\b(map|mapa|locator|localiza|bras[aã]o|bandeira|flag|coat|logo|diagram|planta|svg)\b/i;

/** Fotos tiradas perto do lugar: primeiro as do Commons, depois a foto da página da Wikipedia. */
export const placePhotos = async (place: LatLon & { area?: boolean }, signal?: AbortSignal): Promise<string[]> => {
  const coord = `${place.lat}|${place.lon}`;
  const [commons, wp] = await Promise.all([
    wiki('commons.wikimedia.org', {
      action: 'query', generator: 'geosearch', ggsnamespace: '6', ggscoord: coord,
      ggsradius: place.area ? '3000' : '800', ggslimit: '20',
      prop: 'imageinfo', iiprop: 'url|mime', iiurlwidth: '1000'
    }, signal).catch(() => []),
    wiki('pt.wikipedia.org', {
      action: 'query', generator: 'geosearch', ggscoord: coord,
      ggsradius: place.area ? '5000' : '2000', ggslimit: '8',
      prop: 'pageimages', piprop: 'thumbnail', pithumbsize: '1000'
    }, signal).catch(() => [])
  ]);
  const urls: string[] = [];
  for (const p of commons) {
    const info = p.imageinfo?.[0];
    if (!info?.thumburl || info.mime !== 'image/jpeg' || NOT_A_PHOTO.test(p.title)) continue;
    if ((info.thumbwidth ?? 0) < (info.thumbheight ?? 0) * 0.9) continue; // deitadas ficam melhor na capa
    urls.push(info.thumburl);
  }
  for (const p of wp) {
    const t = p.thumbnail;
    if (!t || !/\.jpe?g/i.test(t.source) || NOT_A_PHOTO.test(t.source)) continue;
    urls.push(t.source);
  }
  return [...new Set(urls)].slice(0, 8);
};

const geometryCache = new Map<string, Array<[number, number]>>();

/** Desenho da estrada entre os pontos, em [lat, lon], para o mapa. Sem rota, liga os pontos em linha reta. */
export const routeGeometry = async (points: LatLon[], signal?: AbortSignal): Promise<Array<[number, number]>> => {
  const straight = points.map((p): [number, number] => [p.lat, p.lon]);
  if (points.length < 2) return straight;
  const path = points.map((p) => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
  const hit = geometryCache.get(path);
  if (hit) return hit;
  for (const base of ROUTERS) {
    try {
      const r = await fetch(`${base}${path}?overview=full&geometries=geojson`, { signal });
      const j = (await r.json()) as { code: string; routes?: Array<{ geometry: { coordinates: Array<[number, number]> } }> };
      const coords = j.routes?.[0]?.geometry.coordinates;
      if (j.code === 'Ok' && coords?.length) {
        const line = coords.map(([lon, lat]): [number, number] => [lat, lon]);
        geometryCache.set(path, line);
        return line;
      }
    } catch (e) {
      if (signal?.aborted) throw e;
    }
  }
  return straight;
};
