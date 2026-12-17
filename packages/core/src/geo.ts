// Contas de geografia sem dependências (usadas por rides.ts e route.ts).

export interface LatLon {
  lat: number;
  lon: number;
}

/** Distância em linha reta, em km. */
export const straightKm = (a: LatLon, b: LatLon): number => {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
};
