import { addMinutes, applyLegs, bestInsertIndex, fmt, isFinished, isRoundTrip, lockManualTimes, rideInput, rideWindow, type LatLon, type Leg, type RideWithRsvps, type RoadType, type Stop, type StopInput, sortStops } from '@role/core';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { PhotoPicker } from '../components/PhotoPicker';
import { RouteMap } from '../components/RouteMap';
import { ErrorNote, Loading, NavBar, Photo, Segmented, Sheet, ToggleRow } from '../components/ui';
import { api } from '../lib/api';
import { placePhotos, routeLegs, searchPlaces, type Place } from '../lib/geo';
import { useMembers, useRide } from '../lib/queries';
import { useMe } from '../lib/session';
import { FriendInviteSheet } from '../components/FriendInvite';

const nextSaturday = () => {
  const d = new Date();
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7));
  return d.toISOString().slice(0, 10);
};

type Draft = StopInput & {
  key: string;
  /** Lugar escolhido na busca: dá o km e o horário pela estrada. */
  place?: Place;
  /** Horário escrito à mão: a conta da rota não mexe nele. */
  timeLocked?: boolean;
};
const key = () => Math.random().toString(36).slice(2);
const RETURN_KEY = '__volta';
const toMin = (t: string) => {
  const [h = 0, m = 0] = t.split(':').map(Number);
  return h * 60 + m;
};
const minutesBetween = (a: string, b: string) => (toMin(b) - toMin(a) + 1440) % 1440;
const located = (s: Draft): s is Draft & { place: Place } => !!s.place;

/** "YYYY-MM-DD" no fuso de quem está usando. */
const localDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Parada salva → rascunho. O horário fica como estava (o organizador pode ter ajustado). */
const fromStop = (s: Stop): Draft => ({
  key: s.id,
  id: s.id,
  kind: s.kind,
  name: s.name,
  km: s.km,
  time: s.time,
  stayMin: s.stayMin,
  photoUrl: s.photoUrl,
  timeLocked: s.kind !== 'saida',
  place: s.lat != null && s.lon != null ? { lat: s.lat, lon: s.lon, label: s.name, detail: '', area: false } : undefined
});

export function CriarRole() {
  return <RideForm />;
}

/** Rolê entre amigos: sem clube, quem vê é quem entra pelo link. */
export function CriarRoleAmigos() {
  return <RideForm friends />;
}

/** Editar: só quem organizou ou um diretor, e só antes de o rolê terminar. */
export function EditarRole() {
  const { id = '' } = useParams();
  const { me, club } = useMe();
  const ride = useRide(id);
  if (ride.isLoading) return <Loading />;
  const r = ride.data;
  const director = !!r?.clubId && club?.clubId === r.clubId && club.role !== 'membro';
  if (!r || isFinished(r) || (r.createdBy !== me && !director)) return <Navigate to={`/roles/${id}`} replace />;
  return <RideForm ride={r} friends={!r.clubId} />;
}

function RideForm({ ride, friends = false }: { ride?: RideWithRsvps; friends?: boolean }) {
  const { club: myClub } = useMe();
  // Rolê entre amigos não tem clube; rolê de clube só nasce com clube ativo.
  const club = friends ? null : myClub;
  const clubId = club?.clubId ?? null;
  const familyRule = friends || !!club?.club.rules.familyLinks;
  const back = friends ? '/amigos' : '/roles';
  const nav = useNavigate();
  const qc = useQueryClient();
  const members = useMembers(clubId ?? '', 'ativo', !!clubId);
  const [cover, setCover] = useState<string | null>(ride?.coverUrl ?? null);
  const [title, setTitle] = useState(ride?.title ?? '');
  const [date, setDate] = useState(ride ? localDate(ride.startsAt) : nextSaturday());
  const [days, setDays] = useState(ride ? Math.round((Date.parse(localDate(ride.endsAt)) - Date.parse(localDate(ride.startsAt))) / 86_400_000) + 1 : 1);
  const [road, setRoad] = useState<RoadType>(ride?.roadType ?? 'asfalto');
  const [note, setNote] = useState(ride?.note ?? '');
  const [checkins, setCheckins] = useState(ride?.checkinsEnabled ?? true);
  const [family, setFamily] = useState(ride ? ride.familyLinkEnabled : familyRule);
  // Bate e volta: no formulário fica só a ida (saída → destino). A volta para a
  // saída entra sozinha no fim do roteiro, contando no km e na chegada.
  const loadedRound = !!ride && isRoundTrip(ride);
  const [roundTrip, setRoundTrip] = useState(loadedRound);
  const [returnStopId] = useState(() => (loadedRound && ride ? sortStops(ride.stops).at(-1)?.id ?? null : null));
  const [stops, setStops] = useState<Draft[]>(
    ride
      ? loadedRound
        ? sortStops(ride.stops)
            .slice(0, -1)
            .map((s, i, list) => fromStop(i === list.length - 1 ? { ...s, kind: 'chegada' } : s))
      : ride.stops.map(fromStop)
      : [
          { key: key(), kind: 'saida', name: '', km: 0, time: '7:00', stayMin: null, photoUrl: null },
          { key: key(), kind: 'chegada', name: '', km: 0, time: '16:00', stayMin: null, photoUrl: null }
        ]
  );
  const [editing, setEditing] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [published, setPublished] = useState<RideWithRsvps | null>(null);
  const [inviting, setInviting] = useState(false);

  const [route, setRoute] = useState<{ sig: string; legs: Leg[] } | null>(null);
  const [routeStatus, setRouteStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const calibrated = useRef(!ride);

  const ordered = [...stops].sort((a, b) => (a.kind === 'saida' ? -1 : b.kind === 'saida' ? 1 : a.kind === 'chegada' ? 1 : b.kind === 'chegada' ? -1 : a.km - b.km));
  const destKey = ordered[ordered.length - 1]?.key;
  // Roteiro completo: no bate e volta o destino vira parada e a volta para a saída fecha a conta.
  const full: Draft[] = (() => {
    const start = ordered[0];
    const dest = ordered[ordered.length - 1];
    if (!roundTrip || !start || !dest || ordered.length < 2) return ordered;
    const stay = dest.stayMin ?? 60;
    const out = minutesBetween(start.time, dest.time);
    return [
      ...ordered.slice(0, -1),
      { ...dest, kind: 'parada', stayMin: stay },
      {
        key: RETURN_KEY,
        id: returnStopId,
        kind: 'chegada',
        name: start.name,
        place: start.place,
        photoUrl: start.photoUrl,
        stayMin: null,
        // Sem a rota pela estrada: a volta leva o mesmo que a ida.
        km: Math.max(dest.km + 1, dest.km * 2),
        time: addMinutes(dest.time, stay + out)
      }
    ];
  })();
  // Com todas as paradas no mapa, km e horários vêm da estrada.
  const allLocated = full.every(located);
  const sig = allLocated ? full.map((s) => `${s.place?.lon.toFixed(5)},${s.place?.lat.toFixed(5)}`).join(';') : '';
  const routed = !!sig && route?.sig === sig;
  const sorted = routed && route ? applyLegs(full, route.legs) : full;
  const near: LatLon | null = [...ordered].reverse().find(located)?.place ?? null;

  useEffect(() => {
    if (!sig || route?.sig === sig) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setRouteStatus('loading');
      const points = sig.split(';').map((p) => {
        const [lon = 0, lat = 0] = p.split(',').map(Number);
        return { lat, lon };
      });
      routeLegs(points, ctrl.signal)
        .then((legs) => {
          setRoute({ sig, legs });
          setRouteStatus('idle');
          // Guarda o km da estrada nas paradas, para a ordem delas seguir a rota.
          // Rolê salvo, na primeira conta: só fica travado o horário que não bate com a estrada.
          const base = calibrated.current ? full : lockManualTimes(full, legs);
          calibrated.current = true;
          setStops((list) => {
            const keys = full.map((s) => s.key);
            const next = applyLegs(base, legs);
            return list.map((s) => {
              const i = keys.indexOf(s.key);
              const n = next[i];
              return n ? { ...s, km: n.km, timeLocked: base[i]?.timeLocked } : s;
            });
          });
        })
        .catch(() => !ctrl.signal.aborted && setRouteStatus('error'));
    }, 300);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [sig, route?.sig]);

  const autoCover = cover ? null : (ordered[ordered.length - 1]?.photoUrl ?? ordered.find((s) => s.photoUrl)?.photoUrl ?? null);
  const coverShown = cover ?? autoCover;
  const arrival = sorted[sorted.length - 1];
  const mids = sorted.filter((s) => s.kind === 'parada' && s.key !== destKey);
  const memberCount = members.data?.length ?? 0;

  const input = {
    clubId,
    title,
    date,
    days,
    coverUrl: coverShown,
    note: note.trim() || null,
    roadType: road,
    checkinsEnabled: checkins,
    familyLinkEnabled: family,
    stops: sorted.map(({ id, kind, name, km, time, stayMin, photoUrl, place }) => ({ id: id ?? null, kind, name, km, time, stayMin, photoUrl, lat: place?.lat ?? null, lon: place?.lon ?? null }))
  };
  const check = rideInput.safeParse(input);
  const firstIssue = check.success ? null : check.error.issues[0]?.message;

  const publish = async () => {
    if (!check.success) return setError(new Error(firstIssue ?? 'Confira o roteiro.'));
    setBusy(true);
    setError(null);
    try {
      if (ride) {
        // Mudou o dia ou a hora da saída: o clube recebe um aviso no celular.
        const { startsAt } = rideWindow(check.data);
        const moved = Date.parse(startsAt) !== Date.parse(ride.startsAt);
        const notice = moved ? `Nova saída: ${fmt.dayLabel(startsAt)}, às ${fmt.time(startsAt)}.` : null;
        await api.updateRide(ride.id, check.data, notice);
        await Promise.all([
          qc.invalidateQueries({ queryKey: ['ride', ride.id] }),
          qc.invalidateQueries({ queryKey: clubId ? ['rides', clubId] : ['friend-rides'] }),
          clubId ? qc.invalidateQueries({ queryKey: ['posts', clubId] }) : Promise.resolve()
        ]);
        nav(`/roles/${ride.id}`, { replace: true });
        return;
      }
      const created = await api.createRide(check.data);
      await qc.invalidateQueries({ queryKey: clubId ? ['rides', clubId] : ['friend-rides'] });
      setPublished({ ...created, rsvps: [], checkins: [] });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const saveStop = (d: Draft) => {
    const isNew = !stops.some((s) => s.key === d.key);
    let next = d;
    // Parada nova com lugar: entra no trecho da rota em que ela fica no caminho.
    if (isNew && d.kind === 'parada' && d.place && allLocated) {
      // No bate e volta a parada nova fica na ida.
      const way = sorted.slice(0, ordered.length);
      const i = bestInsertIndex(way.map((s) => s.place as LatLon), d.place);
      const before = way[i - 1];
      const after = way[i];
      const lo = before && before.kind !== 'saida' ? before.km : 0;
      const hi = after && after.kind !== 'chegada' ? after.km : lo + 2;
      next = { ...d, km: (lo + hi) / 2 };
    }
    // O destino abre na folha como parada (para mostrar o tempo lá); no estado ele segue chegada.
    if (d.key === destKey) next = { ...next, kind: 'chegada' };
    setStops((list) => (isNew ? [...list, next] : list.map((s) => (s.key === d.key ? next : s))));
    setEditing(null);
  };

  let n = 0;
  return (
    <div className="page no-tabs">
      <NavBar
        solid
        title={ride ? 'Editar rolê' : 'Novo rolê'}
        left={
          <Link className="nav-link tap" to={ride ? `/roles/${ride.id}` : back}>
            Cancelar
          </Link>
        }
        right={
          <button className="btn pill" onClick={publish} disabled={!title.trim() || busy} style={{ marginRight: 4 }}>
            {busy ? (ride ? 'Salvando…' : 'Publicando…') : ride ? 'Salvar' : 'Publicar'}
          </button>
        }
      />

      <div className="pad stack gap-12" style={{ paddingTop: 12 }}>
        <div style={{ position: 'relative', height: 196, borderRadius: 20, overflow: 'hidden', background: 'var(--fill)' }}>
          {coverShown && <Photo className="fade" url={coverShown} position="50% 55%" style={{ position: 'absolute', inset: 0 }} />}
          {!coverShown && (
            <span className="muted" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, padding: 24, textAlign: 'center' }}>
              Foto de capa do rolê. Se você não escolher, usamos a foto do destino.
            </span>
          )}
          {autoCover && (
            <span className="chip white" style={{ position: 'absolute', left: 12, top: 12 }}>
              Foto do destino
            </span>
          )}
          <div style={{ position: 'absolute', right: 12, bottom: 12 }}>
            <PhotoPicker folder="rides" onUploaded={([u]) => u && setCover(u)} className="btn pill" style={{ background: 'rgba(255,255,255,0.92)', color: '#0B0B0C', fontSize: 14, gap: 6 }}>
              {(b) => (
                <>
                  <Icon name="photo" size={16} />
                  {b ? 'Enviando…' : cover ? 'Trocar foto' : 'Escolher foto'}
                </>
              )}
            </PhotoPicker>
          </div>
        </div>

        <label htmlFor="nome" className="visually-hidden">Nome do rolê</label>
        <input id="nome" className="field title-field" placeholder="Nome do rolê" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} />

        <div className="card r16">
          <label className="row" style={{ height: 50 }}>
            <span className="grow row-title">Data</span>
            <input className="inline-input" type="date" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="row" style={{ height: 50 }}>
            <span className="grow row-title">Duração</span>
            <select className="inline-input" value={days} onChange={(e) => setDays(Number(e.target.value))} style={{ appearance: 'none' }}>
              {[1, 2, 3, 4, 5, 7].map((d) => (
                <option key={d} value={d}>{d === 1 ? '1 dia' : `${d} dias`}</option>
              ))}
            </select>
          </label>
          <div className="row" style={{ height: 50 }}>
            <span className="grow row-title">Quem vê</span>
            <span className="value">{friends ? 'Quem você chamar' : 'Membros do clube'}</span>
          </div>
        </div>

        <h2 className="caption tight">Rota e paradas</h2>
        <section className="card r16">
          <RouteMap stops={sorted.map((s, i) => ({ ...s, position: i, lat: s.place?.lat ?? null, lon: s.place?.lon ?? null }))} label="Desenho da rota com as paradas" />
          <div className="stats" style={{ gap: 0, borderBottom: '0.5px solid var(--sep)' }}>
            <Mini k="Distância" v={fmt.km(arrival?.km ?? 0)} />
            <Mini k="Paradas" v={String(mids.length)} border />
            <Mini k={roundTrip ? 'Volta' : 'Chegada'} v={arrival?.time ?? '—'} border />
          </div>
          <p className="muted" role="status" style={{ margin: 0, padding: '8px 16px', fontSize: 13, borderBottom: '0.5px solid var(--sep)' }}>
            {!allLocated
              ? 'Busque cada lugar pelo nome: o km e os horários saem da estrada.'
              : routeStatus === 'loading' || !routed
                ? routeStatus === 'error'
                  ? 'Não deu para calcular a rota agora. Preencha o km à mão ou tente de novo daqui a pouco.'
                  : 'Calculando a rota…'
                : 'Km e horários pela estrada, no ritmo de um grupo de motos.'}
          </p>
          {sorted.map((s) => {
            if (s.key === RETURN_KEY) {
              return (
                <div key={s.key} className="list-item fade">
                  <span className="tl-dot end" style={{ alignSelf: 'center' }}>S</span>
                  <span className="body" style={{ padding: '10px 12px 10px 0' }}>
                    <span className="grow stack" style={{ gap: 1 }}>
                      <span style={{ fontSize: 16, fontWeight: 600, color: s.name ? 'var(--label)' : 'var(--label3)' }}>{s.name ? `Volta para ${s.name}` : 'Volta para a saída'}</span>
                      <span className="muted" style={{ fontSize: 13 }}>Chegada · km {s.km} · {s.time}</span>
                    </span>
                  </span>
                </div>
              );
            }
            const end = s.kind !== 'parada' || s.key === destKey;
            const label = s.kind === 'saida' ? 'S' : s.key === destKey ? 'C' : String(++n);
            if (s.key === destKey && roundTrip) {
              return (
                <div key={s.key} className="list-item fade">
                  <span className="tl-dot end" style={{ alignSelf: 'center' }}>{label}</span>
                  <span className="body" style={{ padding: '10px 12px 10px 0' }}>
                    <button className="grow stack" onClick={() => setEditing(s)} style={{ gap: 1, border: 0, background: 'none', padding: 0, textAlign: 'left' }}>
                      <span style={{ fontSize: 16, fontWeight: 600, color: s.name ? 'var(--label)' : 'var(--label3)' }}>{s.name || 'Destino'}</span>
                      <span className="muted" style={{ fontSize: 13 }}>Destino · km {s.km} · {s.time} · {s.stayMin ?? 0} min lá</span>
                    </button>
                    {s.photoUrl && <Photo url={s.photoUrl} style={{ width: 36, height: 36, borderRadius: 8 }} />}
                    <button className="link-btn tap" style={{ height: 30, fontSize: 15, fontWeight: 500 }} onClick={() => setEditing(s)}>
                      Editar
                    </button>
                  </span>
                </div>
              );
            }
            return (
              <div key={s.key} className="list-item fade">
                <span className={`tl-dot ${end ? 'end' : ''}`} style={{ alignSelf: 'center' }}>{label}</span>
                <span className="body" style={{ padding: '10px 12px 10px 0' }}>
                  <button className="grow stack" onClick={() => setEditing(s)} style={{ gap: 1, border: 0, background: 'none', padding: 0, textAlign: 'left' }}>
                    <span style={{ fontSize: 16, fontWeight: 600, color: s.name ? 'var(--label)' : 'var(--label3)' }}>
                      {s.name || (s.kind === 'saida' ? 'Ponto de saída' : s.kind === 'chegada' ? 'Destino' : 'Parada')}
                    </span>
                    <span className="muted" style={{ fontSize: 13 }}>
                      {s.kind === 'saida' ? `Saída · ${s.time}` : s.kind === 'chegada' ? `Chegada · km ${s.km} · ${s.time}` : `km ${s.km} · ${s.time}${s.stayMin ? ` · ${s.stayMin} min` : ''}`}
                    </span>
                  </button>
                  {s.photoUrl && <Photo url={s.photoUrl} style={{ width: 36, height: 36, borderRadius: 8 }} />}
                  {s.kind === 'parada' ? (
                    <button
                      className="btn"
                      onClick={() => setStops((l) => l.filter((x) => x.key !== s.key))}
                      aria-label={`Remover ${s.name || 'parada'}`}
                      style={{ width: 30, height: 30, padding: 0, borderRadius: '50%', background: 'var(--fill)', color: 'var(--red)' }}
                    >
                      <Icon name="minusSmall" size={12} />
                    </button>
                  ) : (
                    <button className="link-btn tap" style={{ height: 30, fontSize: 15, fontWeight: 500 }} onClick={() => setEditing(s)}>
                      Editar
                    </button>
                  )}
                </span>
              </div>
            );
          })}
          <button
            className="row"
            style={{ color: 'var(--tint)', fontWeight: 600, boxShadow: 'inset 0 0.5px 0 var(--sep)' }}
            onClick={() => {
              const prev = mids[mids.length - 1] ?? sorted[0];
              setEditing({ key: key(), kind: 'parada', name: '', km: (prev?.km ?? 0) + 50, time: prev?.time ?? '8:00', stayMin: 20, photoUrl: null });
            }}
          >
            <span style={{ width: 26, height: 26, borderRadius: '50%', background: 'var(--placa)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="plusSmall" size={12} />
            </span>
            Adicionar parada
          </button>
          <div className="row-sep">
            <ToggleRow
              id="tg-volta"
              label="Volta para a saída"
              text="Conta a volta no km e na chegada"
              checked={roundTrip}
              onChange={(on) => {
                setRoundTrip(on);
                if (on) setStops((l) => l.map((s) => (s.key === destKey ? { ...s, stayMin: s.stayMin ?? 60 } : s)));
              }}
            />
          </div>
        </section>

        <h2 className="caption tight">Estrada</h2>
        <Segmented label="Tipo de estrada" value={road} onChange={setRoad} options={[['asfalto', 'Asfalto'], ['misto', 'Misto'], ['terra', 'Terra']]} />

        <h2 className="caption tight">Recado para o grupo</h2>
        <label htmlFor="recado" className="visually-hidden">Recado para o grupo</label>
        <textarea id="recado" className="field" value={note} maxLength={600} placeholder="Ex.: saída pontual, tanque cheio, capa de chuva na bolsa." onChange={(e) => setNote(e.target.value)} />

        <h2 className="caption tight">Durante o rolê</h2>
        <div className="card r16">
          <ToggleRow id="tg-checkin" label="Check-in nas paradas" text={friends ? 'Cada um toca em Cheguei e a turma vê quem já chegou' : 'Quem tocar em Cheguei aparece no feed'} checked={checkins} onChange={setCheckins} />
          <div className="row-sep">
            <ToggleRow
              id="tg-family"
              label="Link para a família"
              text={familyRule ? 'Página sem conta com o roteiro e os check-ins' : 'Desligado nas regras do clube'}
              checked={family && familyRule}
              disabled={!familyRule}
              onChange={setFamily}
            />
          </div>
        </div>
        <ErrorNote error={error} />
        {!error && firstIssue && title.trim() && <p className="footnote" style={{ margin: '0 16px' }}>{firstIssue}.</p>}
        <p className="footnote" style={{ margin: '0 16px' }}>
          {friends
            ? ride
              ? 'As mudanças aparecem na hora para quem está no rolê. Se a data ou a hora da saída mudar, a turma recebe um aviso no celular.'
              : 'Depois de publicar, mande o link para os amigos. Quem abrir entra no rolê, mesmo sem clube.'
            : ride
              ? 'As mudanças aparecem na hora para o clube. Se a data ou a hora da saída mudar, o clube recebe um aviso no celular.'
              : `Os ${memberCount} membros veem o rolê quando você publicar.`}
        </p>
      </div>

      {editing && (
        <StopSheet
          draft={sorted.find((s) => s.key === editing.key) ?? editing}
          isDestination={editing.key === destKey}
          near={near}
          kmFromRoute={routed}
          onSave={saveStop}
          onClose={() => setEditing(null)}
        />
      )}

      {published && (
        <>
          <div className="scrim" />
          <section className="sheet" role="dialog" aria-modal="true" aria-label="Rolê publicado" style={{ padding: '28px 20px calc(28px + var(--bottom))', alignItems: 'center', textAlign: 'center', gap: 10 }}>
            <span className="pop" style={{ width: 64, height: 64, borderRadius: '50%', background: 'var(--go)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="check" size={30} strokeWidth={2.8} />
            </span>
            <h2 style={{ marginTop: 6, fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em' }}>{title.trim()} publicado</h2>
            <p className="muted" style={{ marginBottom: 8, fontSize: 16, lineHeight: 1.45 }}>
              {club
                ? `O rolê já aparece para os ${memberCount} membros do ${club.club.name}. Quem confirmar aparece na página do rolê.`
                : 'Agora chame a turma: quem abrir o link entra no rolê e aparece na página dele.'}
            </p>
            {!club && published.inviteToken && (
              <button className="btn block" style={{ height: 52 }} onClick={() => setInviting(true)}>
                <Icon name="addPerson" size={18} />
                Chamar amigos
              </button>
            )}
            <button className={`btn block ${club ? '' : 'fill'}`} style={{ height: 52 }} onClick={() => nav(`/roles/${published.id}`, { replace: true })}>
              Ver o rolê
            </button>
            <Link className="link-btn tap" to={back} replace>
              Voltar para os rolês
            </Link>
          </section>
          {inviting && published.inviteToken && <FriendInviteSheet title={published.title} token={published.inviteToken} onClose={() => setInviting(false)} />}
        </>
      )}
    </div>
  );
}

function Mini({ k, v, border }: { k: string; v: string; border?: boolean }) {
  return (
    <span className="stack" style={{ padding: '10px 16px', gap: 1, borderLeft: border ? '0.5px solid var(--sep)' : undefined }}>
      <span className="muted" style={{ fontSize: 12 }}>{k}</span>
      <span style={{ fontSize: 17, fontWeight: 700 }}>{v}</span>
    </span>
  );
}

function StopSheet({
  draft,
  isDestination,
  near,
  kmFromRoute,
  onSave,
  onClose
}: {
  draft: Draft;
  /** No bate e volta o destino chega aqui como parada, com o tempo de permanência. */
  isDestination?: boolean;
  near: LatLon | null;
  kmFromRoute: boolean;
  onSave: (d: Draft) => void;
  onClose: () => void;
}) {
  const [d, setD] = useState(draft);
  const [results, setResults] = useState<Place[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [photos, setPhotos] = useState<string[] | null>(null);
  const kind = isDestination ? 'chegada' : d.kind;
  const title = kind === 'saida' ? 'Saída' : kind === 'chegada' ? (d.kind === 'parada' ? 'Destino' : 'Chegada') : 'Parada';
  const ok = d.name.trim().length >= 2 && /^([01]?\d|2[0-3]):[0-5]\d$/.test(d.time);
  const query = d.name.trim();
  const autoKm = !!d.place && kmFromRoute && draft.place === d.place;

  // Busca enquanto digita (depois de uma pausa), puxando para perto da rota.
  useEffect(() => {
    if (query.length < 3 || query === d.place?.label) {
      setResults(null);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setSearching(true);
      searchPlaces(query, d.place ?? near, ctrl.signal)
        .then(setResults)
        .catch(() => !ctrl.signal.aborted && setResults([]))
        .finally(() => !ctrl.signal.aborted && setSearching(false));
    }, 350);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  // Fotos tiradas perto do lugar escolhido.
  const lat = d.place?.lat;
  const lon = d.place?.lon;
  useEffect(() => {
    if (lat == null || lon == null) return setPhotos(null);
    const ctrl = new AbortController();
    setPhotos(null);
    placePhotos({ lat, lon, area: d.place?.area }, ctrl.signal)
      .then((list) => {
        setPhotos(list);
        // Sem foto ainda: já fica a primeira sugestão.
        setD((x) => (x.photoUrl || !list[0] ? x : { ...x, photoUrl: list[0] }));
      })
      .catch(() => !ctrl.signal.aborted && setPhotos([]));
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lat, lon]);

  const pick = (p: Place) => {
    // Lugar novo: a foto sugerida do lugar anterior sai, a enviada pela pessoa fica.
    const ownPhoto = d.photoUrl && !photos?.includes(d.photoUrl) ? d.photoUrl : null;
    setD({ ...d, name: p.label, place: p, photoUrl: ownPhoto });
    setResults(null);
  };

  return (
    <Sheet title={title} onClose={onClose}>
      <div style={{ position: 'relative' }}>
        <label htmlFor="stop-name" className="visually-hidden">Lugar</label>
        <input
          id="stop-name"
          className="field"
          autoFocus
          autoComplete="off"
          placeholder={kind === 'saida' ? 'Busque: posto, praça, endereço…' : kind === 'chegada' ? 'Busque: cidade, pousada, mirante…' : 'Busque: café, restaurante, posto…'}
          value={d.name}
          onChange={(e) => setD({ ...d, name: e.target.value })}
          aria-autocomplete="list"
          aria-controls="stop-results"
        />
        {searching && (
          <span className="muted" style={{ position: 'absolute', right: 14, top: 16, fontSize: 13 }}>
            Buscando…
          </span>
        )}
      </div>

      {results && (
        <div id="stop-results" className="card r16" role="listbox" aria-label="Lugares encontrados">
          {results.length === 0 && !searching && (
            <p className="muted" style={{ margin: 0, padding: '12px 16px', fontSize: 14 }}>
              Nada encontrado. Tente o nome da cidade junto, ou deixe o nome assim e preencha o km à mão.
            </p>
          )}
          {results.map((p, i) => (
            <button
              key={`${p.lat},${p.lon},${i}`}
              role="option"
              aria-selected={false}
              className="row"
              onClick={() => pick(p)}
              style={{ width: '100%', border: 0, background: 'none', textAlign: 'left', gap: 12, minHeight: 54, boxShadow: i ? 'inset 0 0.5px 0 var(--sep)' : undefined }}
            >
              <Icon name="pinCheck" size={20} color="var(--tint)" />
              <span className="grow stack" style={{ gap: 1, padding: '8px 0', minWidth: 0 }}>
                <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--label)' }}>{p.label}</span>
                {p.detail && <span className="muted" style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.detail}</span>}
              </span>
            </button>
          ))}
        </div>
      )}

      {d.place && !results && (
        <div className="row" style={{ gap: 8, minHeight: 0, padding: '0 4px' }}>
          <Icon name="pinCheck" size={16} color="var(--go)" />
          <span className="muted grow" style={{ fontSize: 13 }}>
            No mapa: {d.place.label}
            {d.place.detail ? ` · ${d.place.detail}` : ''}
          </span>
          <button className="link-btn tap" style={{ height: 28, fontSize: 13 }} onClick={() => setD({ ...d, place: undefined })}>
            Tirar
          </button>
        </div>
      )}

      <div className="card r16">
        {d.kind !== 'saida' && (
          <label className="row" style={{ height: 50 }}>
            <span className="grow row-title">Quilômetro</span>
            {autoKm ? (
              <span className="value">km {d.km} · pela estrada</span>
            ) : d.place ? (
              <span className="value">Calculado ao salvar</span>
            ) : (
              <>
                <input className="inline-input" type="number" inputMode="numeric" min={0} value={Math.round(d.km)} onChange={(e) => setD({ ...d, km: Math.max(0, Math.round(Number(e.target.value) || 0)) })} style={{ width: 90 }} />
                <span className="value">km</span>
              </>
            )}
          </label>
        )}
        <label className="row" style={{ height: 50 }}>
          <span className="grow row-title">{kind === 'saida' ? 'Horário de saída' : kind === 'chegada' ? 'Chegada prevista' : 'Horário previsto'}</span>
          <input
            className="inline-input"
            type="time"
            value={d.time.padStart(5, '0')}
            onChange={(e) => setD({ ...d, time: e.target.value.replace(/^0(\d)/, '$1'), timeLocked: d.kind !== 'saida' })}
          />
        </label>
        {d.kind !== 'saida' && d.place && (
          <div className="row" style={{ minHeight: 36, gap: 8 }}>
            <span className="muted grow" style={{ fontSize: 13 }}>
              {d.timeLocked ? 'Horário seu. As paradas seguintes contam a partir dele.' : 'Horário calculado pela estrada e pelo tempo nas paradas.'}
            </span>
            {d.timeLocked && (
              <button className="link-btn tap" style={{ height: 28, fontSize: 13 }} onClick={() => setD({ ...d, timeLocked: false })}>
                Calcular
              </button>
            )}
          </div>
        )}
        {d.kind === 'parada' && (
          <label className="row" style={{ height: 50 }}>
            <span className="grow row-title">{isDestination ? 'Tempo no destino' : 'Tempo parado'}</span>
            <input className="inline-input" type="number" inputMode="numeric" min={0} value={d.stayMin ?? 0} onChange={(e) => setD({ ...d, stayMin: Math.max(0, Math.round(Number(e.target.value) || 0)) })} style={{ width: 70 }} />
            <span className="value">min</span>
          </label>
        )}
        <div className="row" style={{ height: 56 }}>
          {d.photoUrl ? <Photo url={d.photoUrl} style={{ width: 36, height: 36, borderRadius: 8 }} /> : <Icon name="photo" size={22} color="var(--label3)" />}
          <span className="grow row-title">Foto do lugar</span>
          <PhotoPicker folder="stops" onUploaded={([u]) => u && setD((x) => ({ ...x, photoUrl: u }))} className="link-btn tap" style={{ height: 36, fontSize: 15 }}>
            {(b) => (b ? 'Enviando…' : 'Enviar a sua')}
          </PhotoPicker>
        </div>
        {d.place && (
          <div style={{ padding: '0 16px 14px' }}>
            {photos === null && <p className="muted" style={{ margin: 0, fontSize: 13 }}>Procurando fotos do lugar…</p>}
            {photos?.length === 0 && <p className="muted" style={{ margin: 0, fontSize: 13 }}>Não achamos fotos desse lugar. Envie uma sua, se quiser.</p>}
            {!!photos?.length && (
              <>
                <div role="radiogroup" aria-label="Fotos sugeridas" style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2 }}>
                  {photos.map((u, i) => {
                    const on = d.photoUrl === u;
                    return (
                      <button
                        key={u}
                        role="radio"
                        aria-checked={on}
                        aria-label={`Foto sugerida ${i + 1}`}
                        onClick={() => setD({ ...d, photoUrl: on ? null : u })}
                        style={{ flex: '0 0 auto', width: 76, height: 76, padding: 0, border: 0, borderRadius: 12, overflow: 'hidden', outline: on ? '3px solid var(--tint)' : 'none', outlineOffset: -3, background: 'var(--fill)' }}
                      >
                        <Photo url={u} style={{ width: '100%', height: '100%' }} />
                      </button>
                    );
                  })}
                </div>
                <p className="muted" style={{ margin: '6px 0 0', fontSize: 12 }}>Fotos do Wikimedia Commons tiradas perto do lugar. Toque para escolher.</p>
              </>
            )}
          </div>
        )}
      </div>
      <button className="btn" disabled={!ok} onClick={() => onSave({ ...d, name: d.name.trim() })} style={{ height: 52 }}>
        Salvar
      </button>
    </Sheet>
  );
}
