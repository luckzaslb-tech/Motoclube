import type { Stop } from '@role/core';
import { describe, expect, it } from 'vitest';
import { stopNear } from './nearby';

const stop = (id: string, lat: number | null, lon: number | null): Stop => ({ id, kind: 'parada', position: 0, name: id, km: 0, time: '08:00', stayMin: null, photoUrl: null, lat, lon });

describe('stopNear', () => {
  const stops = [stop('posto', -22.4905, -43.1689), stop('cafe', -22.43, -44.5228), stop('sem-mapa', null, null)];

  it('acha a parada a menos de 250 m', () => {
    expect(stopNear(stops, { lat: -22.4312, lon: -44.5222 })?.id).toBe('cafe');
  });

  it('longe de tudo não sugere nada', () => {
    expect(stopNear(stops, { lat: -22.46, lon: -44.0 })).toBeNull();
  });

  it('ignora parada sem coordenadas', () => {
    expect(stopNear([stop('sem-mapa', null, null)], { lat: 0, lon: 0 })).toBeNull();
  });
});
