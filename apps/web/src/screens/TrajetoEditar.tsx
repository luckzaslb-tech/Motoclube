import {
  commuteEstimate,
  commuteStops,
  daysText,
  fmt,
  moneyShort,
  WEEKDAY_INITIALS,
  WEEKDAY_NAMES,
  type Commute,
  type CommutePoint
} from '@role/core';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CommuteHistorySheet } from '../components/GarageSheets';
import { Icon } from '../components/Icon';
import { CommuteWeather } from '../components/CommuteWeather';
import { LiveMap } from '../components/RouteMap';
import { ConfirmSheet } from '../components/Sheets';
import { Chevron, ErrorNote, Loading, NavBar, Sheet, Switch } from '../components/ui';
import { api } from '../lib/api';
import { routeLegs, searchPlaces, type Place } from '../lib/geo';
import { enableReminders, notificationState } from '../lib/notify';
import { useCommutes, useEntries, useMotos } from '../lib/queries';
import { useMe } from '../lib/session';

const NAMES = ['Trabalho', 'Faculdade', 'Academia', 'Casa da família'];
const ROLE = (i: number, n: number) => (i === 0 ? 'De onde você sai' : i === n - 1 ? 'Para onde vai' : 'Passando por');

export function TrajetoEditar() {
  const { id } = useParams();
  const { me } = useMe();
  const commutes = useCommutes(me);
  const motos = useMotos(me);
  if (commutes.isLoading || motos.isLoading) return <Loading />;
  const current = id ? commutes.data?.find((c) => c.id === id) : undefined;
  if (id && !current) {
    return (
      <div className="page no-tabs">
        <NavBar solid title="Trajeto" left={<Link className="nav-link" to="/trajetos">Voltar</Link>} />
        <div className="empty"><strong>Trajeto não encontrado</strong>Ele pode ter sido apagado em outro aparelho.</div>
      </div>
    );
  }
  if (!motos.data?.length) {
    return (
      <div className="page no-tabs">
        <NavBar solid title="Novo trajeto" left={<Link className="nav-link" to="/trajetos">Voltar</Link>} />
        <div className="empty">
          <strong>Primeiro, cadastre sua moto</strong>
          É no odômetro dela que os km do trajeto entram.
          <Link className="btn" to="/garagem" style={{ marginTop: 10 }}>Ir para a Garagem</Link>
        </div>
      </div>
    );
  }
  return <Form key={current?.id ?? 'novo'} current={current} all={commutes.data ?? []} />;
}

function Form({ current, all }: { current?: Commute; all: Commute[] }) {
  const { me } = useMe();
  const nav = useNavigate();
  const qc = useQueryClient();
  const motos = useMotos(me).data ?? [];
  const entries = useEntries(me).data ?? [];
  const [name, setName] = useState(current?.name ?? '');
  // Saída e chegada sempre têm linha; vazias até a pessoa escolher.
  const [points, setPoints] = useState<Array<CommutePoint | null>>(current?.stops.length ? current.stops : [null, null]);
  const [roundTrip, setRoundTrip] = useState(current?.roundTrip ?? true);
  const [km, setKm] = useState(current ? String(current.roundTrip ? current.kmPerDay / 2 : current.kmPerDay).replace('.', ',') : '');
  const [minutes, setMinutes] = useState<number | null>(current?.minutes ?? null);
  const [days, setDays] = useState<number[]>(current?.days ?? [1, 2, 3, 4, 5]);
  const [departAt, setDepartAt] = useState(current ? current.departAt ?? '' : '07:00');
  const [remindAt, setRemindAt] = useState(current?.remindAt ?? '18:30');
  const [active, setActive] = useState(current?.active ?? true);
  const [motoId, setMotoId] = useState(current?.motoId ?? (motos.find((m) => m.primary) ?? motos[0])!.id);
  const [picking, setPicking] = useState<number | null>(null);
  const [sheet, setSheet] = useState<'dias' | 'apagar' | null>(null);
  const [route, setRoute] = useState<'parado' | 'calculando' | 'ok' | 'erro'>('parado');
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const filled = points.filter((p): p is CommutePoint => !!p);
  const complete = filled.length === points.length;
  const pathKey = complete ? filled.map((p) => `${p.lat},${p.lon}`).join(';') : '';
  const savedKey = current?.stops.map((p) => `${p.lat},${p.lon}`).join(';');

  // Escolheu os lugares: km e tempo saem da estrada.
  useEffect(() => {
    if (!pathKey) return setRoute('parado');
    if (current && pathKey === savedKey && !retry) {
      setKm(String(current.roundTrip ? current.kmPerDay / 2 : current.kmPerDay).replace('.', ','));
      setMinutes(current.minutes);
      return setRoute('parado');
    }
    const ctrl = new AbortController();
    setRoute('calculando');
    routeLegs(filled, ctrl.signal)
      .then((legs) => {
        const total = legs.reduce((s, l) => s + l.km, 0);
        setKm(String(Math.max(0.5, Math.round(total * 2) / 2)).replace('.', ','));
        setMinutes(Math.round(legs.reduce((s, l) => s + l.min, 0)));
        setRoute('ok');
      })
      .catch(() => {
        if (ctrl.signal.aborted) return;
        setMinutes(null);
        setRoute('erro');
      });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathKey, retry]);

  const oneWay = Number(km.replace(',', '.')) || 0;
  const kmPerDay = Math.round(oneWay * (roundTrip ? 2 : 1));
  const est = commuteEstimate({ motoId, kmPerDay, days }, entries);
  const missing = filled.length > 0 && !complete ? 'Escolha todos os lugares do caminho.' : kmPerDay < 1 ? 'Escolha a saída e a chegada, ou preencha os km.' : !name.trim() ? 'Dê um nome ao trajeto.' : null;

  // "Casa" já usada em outro trajeto aparece pronta para escolher.
  const known = useMemo(() => {
    const m = new Map<string, CommutePoint>();
    for (const c of all) for (const p of c.stops) if (!m.has(p.name)) m.set(p.name, p);
    return [...m.values()];
  }, [all]);

  // Antes da primeira escolha o mapa abre perto da pessoa: um lugar já usado ou o
  // GPS, mas só se ela já tinha liberado (abrir a tela não pede permissão).
  const [here, setHere] = useState<{ lat: number; lon: number } | null>(null);
  useEffect(() => {
    if (known.length || current?.stops.length || !navigator.permissions || !navigator.geolocation) return;
    let on = true;
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((p) => {
        if (on && p.state === 'granted') navigator.geolocation.getCurrentPosition((g) => on && setHere({ lat: g.coords.latitude, lon: g.coords.longitude }), () => undefined, { maximumAge: 600_000, timeout: 8000 });
      })
      .catch(() => undefined);
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const base = known[0] ?? here;
  const center = base ? { lat: base.lat, lon: base.lon, zoom: 12 } : { lat: -15.8, lon: -47.9, zoom: 4 };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.saveCommute({ id: current?.id ?? null, motoId, name, kmPerDay, days, remindAt, active, stops: filled, roundTrip, departAt: (days.length && departAt) || null, minutes });
      await qc.invalidateQueries({ queryKey: ['commutes', me] });
      const n = notificationState();
      if (days.length && (n === 'default' || n === 'granted')) await enableReminders().catch(() => undefined);
      nav('/trajetos', { replace: true });
    } catch (e) {
      const issues = (e as { issues?: Array<{ message: string }> }).issues;
      setError(issues?.[0] ? new Error(issues[0].message) : e);
      setBusy(false);
    }
  };

  const setPoint = (i: number, p: CommutePoint) => {
    setPoints((ps) => ps.map((x, j) => (j === i ? p : x)));
    if (i === points.length - 1 && !name.trim()) setName(p.name.slice(0, 40));
    setPicking(null);
  };

  return (
    <div className="page with-bottom">
      <NavBar solid title={current ? 'Editar trajeto' : 'Novo trajeto'} left={<Link className="nav-link tap" to="/trajetos">Cancelar</Link>} />
      <div className="stack gap-12 pad" style={{ paddingTop: 12 }}>
        <section className="card points" aria-label="Caminho">
          <LiveMap
            stops={commuteStops({ stops: filled }).map((s, i) => ({ ...s, lat: filled[i]!.lat, lon: filled[i]!.lon }))}
            center={center}
            label={filled.length ? `Mapa do trajeto: ${filled.map((p) => p.name).join(', ')}` : 'Mapa, ainda sem lugares'}
            hint={!filled.length ? 'Escolha os lugares e o caminho aparece aqui' : !complete ? 'Falta escolher um lugar' : undefined}
          />
          {points.map((p, i) => (
            <div key={i} className="row">
              <span className={`point-dot ${i === points.length - 1 ? 'end' : ''}`} aria-hidden="true" />
              <button className="grow stack" style={{ gap: 1, minHeight: 60, justifyContent: 'center', border: 0, background: 'none', padding: 0, textAlign: 'left' }} onClick={() => setPicking(i)}>
                <span className="row-sub">{ROLE(i, points.length)}</span>
                <span style={{ fontSize: 17, fontWeight: 600, color: p ? undefined : 'var(--label3)' }}>{p?.name ?? 'Escolher lugar'}</span>
              </button>
              {i > 0 && i < points.length - 1 ? (
                <button className="close-btn tap" aria-label={`Tirar ${p?.name ?? 'parada'}`} onClick={() => setPoints((ps) => ps.filter((_, j) => j !== i))}>
                  <Icon name="close" size={11} />
                </button>
              ) : (
                <Chevron />
              )}
            </div>
          ))}
          {complete && points.length < 8 && (
            <button
              className="row"
              style={{ fontWeight: 600 }}
              onClick={() => {
                setPoints((ps) => [...ps.slice(0, -1), null, ...ps.slice(-1)]);
                setPicking(points.length - 1);
              }}
            >
              <Icon name="plus" size={18} />
              <span className="grow">Passar por outro lugar</span>
            </button>
          )}
        </section>

        {/* Já abre com o tempo de onde a pessoa costuma sair; muda junto com o caminho. */}
        {(filled.length > 0 || base) && (
          <section className="card">
            <CommuteWeather title={filled.length ? undefined : known[0] ? `Tempo perto de ${known[0].name}` : 'Tempo onde você está'} commute={{ stops: filled.length ? filled : [{ name: '', lat: base!.lat, lon: base!.lon }], days, departAt: (days.length && departAt) || null, minutes, roundTrip }} days={3} />
          </section>
        )}

        <section className="card" aria-label="Distância">
          <label className="row" style={{ minHeight: 60 }}>
            <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
              <span className="row-title">{roundTrip ? 'Km da ida' : 'Km do trajeto'}</span>
              <span className="row-sub" role="status">
                {route === 'calculando' ? 'Calculando pela estrada…' : route === 'erro' ? 'Não deu para calcular. Preencha os km.' : minutes ? `Uns ${minutes} min pela estrada` : 'Calculado quando você escolhe os lugares'}
              </span>
            </span>
            <input className="inline-input" inputMode="decimal" value={km} placeholder="0" onChange={(e) => setKm(e.target.value.replace(/[^\d,.]/g, '').slice(0, 6))} style={{ width: 80, height: 44, fontSize: 20, fontWeight: 700 }} />
            <span className="value">km</span>
          </label>
          {route === 'erro' && (
            <button className="row" style={{ fontWeight: 600 }} onClick={() => setRetry((r) => r + 1)}>
              <Icon name="refresh" size={18} />
              <span className="grow">Tentar calcular de novo</span>
            </button>
          )}
          <div className="row" style={{ minHeight: 56 }}>
            <label htmlFor="volta" className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
              <span className="row-title">Ida e volta</span>
              <span className="row-sub">{kmPerDay ? `${fmt.number(kmPerDay)} km por dia` : 'Conta a volta também'}</span>
            </label>
            <Switch id="volta" checked={roundTrip} onChange={setRoundTrip} />
          </div>
        </section>

        <section className="stack gap-10" aria-label="Nome">
          <label className="caption" htmlFor="nome" style={{ margin: '12px 0 0' }}>Nome</label>
          <input id="nome" className="field" value={name} maxLength={40} placeholder="Trabalho" onChange={(e) => setName(e.target.value)} />
          {!current && (
            <div className="chip-pick" role="group" aria-label="Sugestões de nome">
              {NAMES.map((n) => (
                <button key={n} className="chip tap" onClick={() => setName(n)}>{n}</button>
              ))}
            </div>
          )}
        </section>

        <section className="stack gap-10" aria-label="Dias">
          <h2 className="caption" style={{ margin: '12px 0 0' }}>{days.length ? daysText(days) : 'Sem dia fixo'}</h2>
          <div className="weekdays" role="group" aria-label="Dias da semana">
            {WEEKDAY_INITIALS.map((l, d) => (
              <button key={d} type="button" className="tap" aria-pressed={days.includes(d)} aria-label={WEEKDAY_NAMES[d]} onClick={() => setDays((ds) => (ds.includes(d) ? ds.filter((x) => x !== d) : [...ds, d]))}>
                {l}
              </button>
            ))}
          </div>
          {days.length === 0 && <p className="muted" style={{ fontSize: 14, margin: 0 }}>Sem dias marcados o app não pergunta. Toque em "Rodei hoje" quando fizer.</p>}
          {days.length > 0 && (
            <div className="card">
              <label className="row" style={{ minHeight: 54 }}>
                <span className="grow row-title">Saio às</span>
                <input className="inline-input" type="time" value={departAt} onChange={(e) => setDepartAt(e.target.value)} style={{ height: 44 }} />
              </label>
              <label className="row" style={{ minHeight: 54 }}>
                <span className="grow row-title">Perguntar se rodei às</span>
                <input className="inline-input" type="time" value={remindAt} onChange={(e) => e.target.value && setRemindAt(e.target.value)} style={{ height: 44 }} />
              </label>
            </div>
          )}
        </section>

        {motos.length > 1 && (
          <section className="stack gap-10" aria-label="Moto">
            <h2 className="caption" style={{ margin: '12px 0 0' }}>Moto</h2>
            <div className="chip-pick" role="radiogroup" aria-label="Moto do trajeto">
              {motos.map((m) => (
                <button key={m.id} role="radio" aria-checked={m.id === motoId} className="chip tap" onClick={() => setMotoId(m.id)}>{m.nickname ?? m.model}</button>
              ))}
            </div>
          </section>
        )}

        {current && (
          <section className="card" aria-label="Este trajeto" style={{ marginTop: 12 }}>
            <button className="row" style={{ minHeight: 54 }} onClick={() => setSheet('dias')}>
              <Icon name="calendar" size={20} />
              <span className="grow row-title">Dias rodados</span>
              <Chevron />
            </button>
            <div className="row" style={{ minHeight: 54 }}>
              <label htmlFor="ativo" className="grow row-title">Trajeto ativo</label>
              <Switch id="ativo" checked={active} onChange={setActive} />
            </div>
            <button className="row" style={{ minHeight: 54, color: 'var(--red)' }} onClick={() => setSheet('apagar')}>
              <Icon name="trash" size={20} />
              <span className="grow">Apagar trajeto</span>
            </button>
          </section>
        )}
      </div>

      <div className="bottom-bar">
        <ErrorNote error={error} />
        <span className="center" style={{ fontSize: 15 }}>
          {missing ?? (days.length ? <><b>{fmt.number(est.kmPerMonth)} km por mês</b>{est.costPerMonthCents != null && `, uns ${moneyShort(est.costPerMonthCents)} de combustível`}</> : <b>{fmt.number(kmPerDay)} km por vez</b>)}
        </span>
        <button className="btn lg" disabled={busy || !!missing || route === 'calculando'} onClick={() => void save()}>
          {busy ? 'Salvando…' : 'Salvar trajeto'}
        </button>
      </div>

      {picking != null && <PlaceSheet title={ROLE(picking, points.length)} value={points[picking] ?? null} known={known} near={filled[0] ?? known[0] ?? (here && { name: '', ...here })} onPick={(p) => setPoint(picking, p)} onClose={() => { if (points[picking] == null && picking > 0 && picking < points.length - 1) setPoints((ps) => ps.filter((_, j) => j !== picking)); setPicking(null); }} />}
      {sheet === 'dias' && current && <CommuteHistorySheet commute={current} onClose={() => setSheet(null)} />}
      {sheet === 'apagar' && current && (
        <ConfirmSheet
          title="Apagar trajeto"
          confirm="Apagar trajeto"
          onClose={() => setSheet(null)}
          onConfirm={async () => {
            await api.deleteCommute(current.id);
            await Promise.all([qc.invalidateQueries({ queryKey: ['commutes', me] }), qc.invalidateQueries({ queryKey: ['commuteLogs', me] })]);
            nav('/trajetos', { replace: true });
          }}
        >
          Apaga {current.name} e os dias marcados. Os km que já entraram no odômetro ficam. Não dá para desfazer.
        </ConfirmSheet>
      )}
    </div>
  );
}

/** Escolhe um lugar: os já usados, a posição atual ou a busca. Depois dá um nome curto a ele. */
function PlaceSheet({ title, value, known, near, onPick, onClose }: { title: string; value: CommutePoint | null; known: CommutePoint[]; near: CommutePoint | null; onPick: (p: CommutePoint) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Place[] | null>(null);
  const [state, setState] = useState<'' | 'buscando' | 'gps' | 'erro' | 'gps-erro'>('');
  const [chosen, setChosen] = useState<CommutePoint | null>(value);
  const [label, setLabel] = useState(value?.name ?? '');

  useEffect(() => {
    const text = q.trim();
    if (text.length < 3) {
      setResults(null);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setState('buscando');
      searchPlaces(text, near, ctrl.signal)
        .then((r) => {
          setResults(r);
          setState('');
        })
        .catch(() => !ctrl.signal.aborted && setState('erro'));
    }, 350);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const choose = (p: CommutePoint) => {
    setChosen(p);
    setLabel(p.name);
  };
  const here = () => {
    setState('gps');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setState('');
        choose({ name: 'Casa', lat: pos.coords.latitude, lon: pos.coords.longitude });
      },
      () => setState('gps-erro'),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 }
    );
  };

  if (chosen) {
    return (
      <Sheet title={title} onClose={onClose}>
        <label className="stack gap-8" style={{ fontSize: 15 }}>
          Como você chama esse lugar?
          <input className="field" value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} />
        </label>
        <div className="chip-pick" role="group" aria-label="Nomes comuns">
          {['Casa', 'Trabalho', 'Faculdade', 'Academia'].map((n) => (
            <button key={n} className="chip tap" onClick={() => setLabel(n)}>{n}</button>
          ))}
        </div>
        <button className="btn lg" disabled={!label.trim()} onClick={() => onPick({ ...chosen, name: label.trim() })}>Usar este lugar</button>
        <button className="link-btn tap" onClick={() => setChosen(null)}>Escolher outro lugar</button>
      </Sheet>
    );
  }

  return (
    <Sheet title={title} onClose={onClose}>
      <label htmlFor="lugar" className="visually-hidden">Buscar lugar</label>
      <input id="lugar" className="field" autoFocus autoComplete="off" placeholder="Rua, bairro, empresa…" value={q} onChange={(e) => setQ(e.target.value)} />
      <span className="muted" role="status" style={{ fontSize: 14, minHeight: 20 }}>
        {state === 'buscando' ? 'Buscando…' : state === 'gps' ? 'Pegando sua localização…' : state === 'erro' ? 'A busca não respondeu. Confira a internet e tente de novo.' : state === 'gps-erro' ? 'Não deu para usar o GPS. Libere a localização ou busque pelo nome.' : results?.length === 0 ? 'Nada encontrado. Tente a rua com o nome da cidade.' : ''}
      </span>
      <div className="card" style={{ minHeight: 60 }}>
        {!results && 'geolocation' in navigator && (
          <button className="row" style={{ minHeight: 60, fontWeight: 600 }} onClick={here} disabled={state === 'gps'}>
            <Icon name="navigate" size={18} />
            <span className="grow">Onde estou agora</span>
          </button>
        )}
        {!results && known.map((p) => (
          <button key={p.name} className="row" style={{ minHeight: 60 }} onClick={() => onPick(p)}>
            <Icon name="pinCheck" size={20} />
            <span className="grow" style={{ fontWeight: 600 }}>{p.name}</span>
          </button>
        ))}
        {results?.map((p, i) => (
          <button key={`${p.lat},${p.lon},${i}`} className="row" style={{ minHeight: 60 }} onClick={() => choose({ name: p.label.slice(0, 80), lat: p.lat, lon: p.lon })}>
            <Icon name="pinCheck" size={20} />
            <span className="grow stack" style={{ gap: 1, padding: '8px 0' }}>
              <span style={{ fontWeight: 600 }}>{p.label}</span>
              {p.detail && <span className="row-sub">{p.detail}</span>}
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
