import type { Stop } from '@role/core';
import { useEffect, useRef, useState } from 'react';

type LatLon = { lat: number; lon: number };

/** Distância em linha reta, em km (haversine). */
const straightKm = (a: LatLon, b: LatLon): number => {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
};

/** Até quantos metros da parada conta como "chegou". Posto e restaurante têm pátio grande. */
export const NEAR_METERS = 250;
/** Leitura do GPS com erro maior que isso é ignorada (ex.: posição só pela rede). */
const MAX_ERROR_METERS = 400;

const PREF = 'role.gps.cheguei';

export const geoSupported = () => typeof navigator !== 'undefined' && 'geolocation' in navigator;

/** O piloto ligou "Avisar quando eu chegar" neste aparelho? */
export const gpsCheckinOn = () => localStorage.getItem(PREF) === '1';
export const setGpsCheckin = (on: boolean) => (on ? localStorage.setItem(PREF, '1') : localStorage.removeItem(PREF));

/** A parada com coordenadas mais perto da posição, se estiver dentro do raio. */
export function stopNear(stops: Stop[], pos: { lat: number; lon: number }, meters = NEAR_METERS): Stop | null {
  let best: Stop | null = null;
  let bestKm = Infinity;
  for (const s of stops) {
    if (s.lat == null || s.lon == null) continue;
    const km = straightKm(pos, { lat: s.lat, lon: s.lon });
    if (km < bestKm) {
      best = s;
      bestKm = km;
    }
  }
  return best && bestKm * 1000 <= meters ? best : null;
}

export type GpsState = 'off' | 'waiting' | 'on' | 'denied' | 'error';

/**
 * Com o app aberto, acompanha a posição e devolve a parada em que o piloto está
 * (entre as que ainda não têm check-in). Não faz check-in sozinho: só sugere.
 * Vibra uma vez ao chegar em cada parada.
 */
export function useArrivedStop(stops: Stop[], enabled: boolean): { stop: Stop | null; state: GpsState } {
  const [pos, setPos] = useState<{ lat: number; lon: number } | null>(null);
  const [state, setState] = useState<GpsState>('off');
  const buzzed = useRef(new Set<string>());

  useEffect(() => {
    if (!enabled || !geoSupported()) {
      setState('off');
      return;
    }
    setState('waiting');
    const id = navigator.geolocation.watchPosition(
      (p) => {
        if (p.coords.accuracy > MAX_ERROR_METERS) return;
        setState('on');
        setPos({ lat: p.coords.latitude, lon: p.coords.longitude });
      },
      (err) => setState(err.code === err.PERMISSION_DENIED ? 'denied' : 'error'),
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: 60_000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled]);

  const stop = enabled && pos ? stopNear(stops, pos) : null;

  useEffect(() => {
    if (stop && !buzzed.current.has(stop.id)) {
      buzzed.current.add(stop.id);
      navigator.vibrate?.([120, 80, 120]);
    }
  }, [stop]);

  return { stop, state };
}
