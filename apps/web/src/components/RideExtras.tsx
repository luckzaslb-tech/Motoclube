import { DEFAULT_FUEL_CENTS, DEFAULT_KML, FALLBACK_KML, fuelStats, lastFuelPrice, litersText, money, parseMoney, rideCost, rideDistance, weatherLabel, type Ride } from '@role/core';
import { useState } from 'react';
import { useEntries, useMotos } from '../lib/queries';
import { useRideForecast } from '../lib/weather';

const shortName = (name: string) => name.split(',')[0]?.trim() ?? name;
const hhmm = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Previsão do tempo em cada parada, no horário em que o grupo passa por ela. */
export function RideWeather({ ride }: { ride: Ride }) {
  const q = useRideForecast(ride);
  const f = q.data;
  if (ride.cancelledAt) return null;
  if (f && (f.status === 'passou' || f.status === 'sem-lugar')) return null;
  return (
    <section aria-label="Previsão do tempo" className="card r18" style={{ overflow: 'hidden' }}>
      <h2 className="caption" style={{ margin: 0, padding: '16px 16px 8px' }}>Tempo no caminho</h2>
      {q.isLoading && <p className="muted" role="status" style={{ padding: '0 16px 16px', margin: 0, fontSize: 14 }}>Carregando a previsão…</p>}
      {q.isError && <p className="muted" style={{ padding: '0 16px 16px', margin: 0, fontSize: 14 }}>Não deu para carregar a previsão agora.</p>}
      {f?.status === 'cedo' && (
        <p className="muted" style={{ padding: '0 16px 16px', margin: 0, fontSize: 14, lineHeight: 1.45 }}>
          A previsão aparece 16 dias antes do rolê ({f.daysUntil === 1 ? 'falta 1 dia' : `faltam ${f.daysUntil} dias`} para sair).
        </p>
      )}
      {f?.status === 'ok' && f.summary && (
        <>
          <p className={`wx-alert ${f.summary.alert ? 'warn' : ''}`} role="status">
            {f.summary.alert ??
              `Tempo bom para rodar: entre ${Math.round(f.summary.minTemp)}° e ${Math.round(f.summary.maxTemp)}°, chuva até ${f.summary.maxRainChance}%.`}
          </p>
          {f.items.map(({ moment, w }) => {
            const l = weatherLabel(w.code);
            return (
              <div key={moment.stop.id} className="wx-row">
                <span className="wx-icon" aria-hidden="true">{l.icon}</span>
                <span className="grow stack" style={{ gap: 1, minWidth: 0 }}>
                  <span className="row-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{shortName(moment.stop.name)}</span>
                  <span className="row-sub">
                    {hhmm(moment.at)} · {l.text} · chuva {w.rainChance}%{w.wind >= 25 ? ` · vento ${Math.round(w.wind)} km/h` : ''}
                  </span>
                </span>
                <span className="wx-temp">{Math.round(w.temp)}°</span>
              </div>
            );
          })}
          <p className="footnote" style={{ margin: 0, padding: '8px 16px 12px' }}>Previsão do Open-Meteo. Atualiza sozinha perto do dia.</p>
        </>
      )}
    </section>
  );
}

const COST_KEY = 'role.custo-rolê';
const loadCost = (): { price?: string; kmL?: string; other?: Record<string, string> } => {
  try {
    return JSON.parse(localStorage.getItem(COST_KEY) ?? '{}');
  } catch {
    return {};
  }
};
const saveCost = (v: ReturnType<typeof loadCost>) => {
  try {
    localStorage.setItem(COST_KEY, JSON.stringify(v));
  } catch {
    // sem espaço: segue sem guardar
  }
};
const centsText = (c: number) => (c / 100).toFixed(2).replace('.', ',');
const decimal = (s: string) => s.replace(/[^\d,.]/g, '').slice(0, 8);

/** Quanto o rolê deve custar para o piloto: combustível pela moto dele + pedágio e outros. */
export function RideCostCard({ ride, me }: { ride: Ride; me: string }) {
  const motos = useMotos(me);
  const entries = useEntries(me);
  const saved = loadCost();
  const moto = (motos.data ?? []).find((m) => m.primary) ?? motos.data?.[0] ?? null;
  const stats = moto ? fuelStats(moto.id, entries.data ?? []) : null;
  const autoKmL = stats?.avgKmL ?? stats?.lastKmL ?? (moto?.style ? DEFAULT_KML[moto.style] : FALLBACK_KML);
  const kmLSource = stats?.avgKmL ? 'média dos seus abastecimentos' : stats?.lastKmL ? 'seu último tanque' : moto ? 'média para o tipo da sua moto' : 'média de referência';
  const lastPrice = moto ? lastFuelPrice(moto.id, entries.data ?? []) : null;
  const autoPrice = lastPrice ?? DEFAULT_FUEL_CENTS;

  const [price, setPrice] = useState(saved.price ?? '');
  const [kmL, setKmL] = useState(saved.kmL ?? '');
  const [other, setOther] = useState(saved.other?.[ride.id] ?? '');

  const priceCents = parseMoney(price) ?? autoPrice;
  const kmLN = Number(kmL.replace(',', '.')) || autoKmL;
  const otherCents = parseMoney(other) ?? 0;
  const km = rideDistance(ride);
  const c = rideCost({ km, kmL: kmLN, priceCents, otherCents });

  const persist = (patch: { price?: string; kmL?: string; other?: string }) => {
    const cur = loadCost();
    saveCost({
      price: patch.price ?? cur.price,
      kmL: patch.kmL ?? cur.kmL,
      other: patch.other != null ? { ...(cur.other ?? {}), [ride.id]: patch.other } : cur.other
    });
  };

  if (!km || ride.cancelledAt) return null;
  const inputStyle = { textAlign: 'right' as const, color: 'var(--label)', width: 90 };
  return (
    <section aria-label="Gastos previstos" className="card r18">
      <h2 className="caption" style={{ margin: 0, padding: '16px 16px 4px' }}>Gastos previstos</h2>
      <div style={{ padding: '4px 16px 12px', display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em' }}>{money(c.totalCents)}</span>
        <span className="muted" style={{ fontSize: 14 }}>para você{moto ? ` com a ${moto.nickname ?? moto.model}` : ''}</span>
      </div>
      <div className="row" style={{ minHeight: 50 }}>
        <span className="grow stack" style={{ gap: 1, padding: '8px 0' }}>
          <span className="row-title">Combustível</span>
          <span className="row-sub">{litersText(Math.round(c.liters * 10) / 10)} L para {km} km</span>
        </span>
        <span className="value" style={{ color: 'var(--label)', fontWeight: 600 }}>{money(c.fuelCents)}</span>
      </div>
      <label className="row row-sep" style={{ minHeight: 50 }}>
        <span className="grow stack" style={{ gap: 1, padding: '8px 0' }}>
          <span className="row-title">Consumo</span>
          <span className="row-sub">{kmL ? 'você ajustou' : kmLSource}</span>
        </span>
        <input
          className="inline-input"
          style={inputStyle}
          inputMode="decimal"
          placeholder={autoKmL.toFixed(1).replace('.', ',')}
          value={kmL}
          aria-label="Consumo em km por litro"
          onChange={(e) => {
            setKmL(decimal(e.target.value));
            persist({ kmL: decimal(e.target.value) });
          }}
        />
        <span className="muted">km/l</span>
      </label>
      <label className="row row-sep" style={{ minHeight: 50 }}>
        <span className="grow stack" style={{ gap: 1, padding: '8px 0' }}>
          <span className="row-title">Preço do litro</span>
          <span className="row-sub">{price ? 'você ajustou' : lastPrice ? 'do seu último abastecimento' : 'média de referência'}</span>
        </span>
        <span className="muted">R$</span>
        <input
          className="inline-input"
          style={inputStyle}
          inputMode="decimal"
          placeholder={centsText(autoPrice)}
          value={price}
          aria-label="Preço do litro"
          onChange={(e) => {
            setPrice(decimal(e.target.value));
            persist({ price: decimal(e.target.value) });
          }}
        />
      </label>
      <label className="row row-sep" style={{ minHeight: 50 }}>
        <span className="grow stack" style={{ gap: 1, padding: '8px 0' }}>
          <span className="row-title">Pedágio, comida e outros</span>
          <span className="row-sub">Só neste rolê</span>
        </span>
        <span className="muted">R$</span>
        <input
          className="inline-input"
          style={inputStyle}
          inputMode="decimal"
          placeholder="0,00"
          value={other}
          aria-label="Pedágio, comida e outros gastos"
          onChange={(e) => {
            setOther(decimal(e.target.value));
            persist({ other: decimal(e.target.value) });
          }}
        />
      </label>
      <p className="footnote" style={{ margin: 0, padding: '8px 16px 14px' }}>Estimativa. Os valores que você ajustar ficam guardados neste aparelho.</p>
    </section>
  );
}

/** Linha curta do tempo no dia, para o cartão do próximo rolê. */
export function WeatherLine({ ride }: { ride: Ride }) {
  const q = useRideForecast(ride);
  const s = q.data?.status === 'ok' ? q.data.summary : null;
  if (!s) return null;
  const first = q.data!.items[0];
  const icon = first ? weatherLabel(first.w.code).icon : '';
  return (
    <span className="muted" style={{ fontSize: 14, color: s.alert ? 'var(--maybe)' : undefined }}>
      {icon} {Math.round(s.minTemp)}°–{Math.round(s.maxTemp)}° · chuva até {s.maxRainChance}%
    </span>
  );
}
