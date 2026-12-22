import { attended, destination, fmt, googleMapsUrl, isCancelled, isFinished, isLive, isRoundTrip, MAPS_MAX_WAYPOINTS, midStops, nextStop, rideDistance, routeLabel, wazeUrl, type RideWithRsvps, type RsvpStatus } from '@role/core';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { RideBills } from '../components/Bills';
import { RideCostCard, RideWeather } from '../components/RideExtras';
import { Placa, placaRows } from '../components/Placa';
import { RouteMap } from '../components/RouteMap';
import { Timeline } from '../components/Timeline';
import { Avatar, ErrorNote, Faces, NavBar, Photo, Sheet, Skeleton, Switch, useToast } from '../components/ui';
import { api, appUrl } from '../lib/api';
import { geoSupported, gpsCheckinOn, setGpsCheckin, useArrivedStop } from '../lib/nearby';
import { isNetworkError, queueCheckin, unqueueCheckin, useQueuedCheckins, withTimeout } from '../lib/offline';
import { useMemberMap, useRide, useRidePeople, useRsvp } from '../lib/queries';
import { shareOrCopy } from '../lib/share';
import { useMe } from '../lib/session';
import { RideCardsSheet } from '../components/RideCards';
import { FriendInviteSheet } from '../components/FriendInvite';

const ROAD = { asfalto: 'Asfalto', terra: 'Terra', misto: 'Misto' } as const;

/** Abre o roteiro no app de navegação do celular. */
function Navigate({ ride, me }: { ride: RideWithRsvps; me: string }) {
  const gmaps = googleMapsUrl(ride.stops);
  const next = nextStop(ride, ride.checkins.filter((c) => c.userId === me));
  const tooMany = midStops(ride).length > MAPS_MAX_WAYPOINTS;
  return (
    <section aria-label="Navegar" className="card r18">
      <h2 className="caption" style={{ margin: 0, padding: '16px 16px 6px' }}>Navegar</h2>
      {gmaps && (
        <a className="row" style={{ minHeight: 56, color: 'inherit', textDecoration: 'none' }} href={gmaps} target="_blank" rel="noopener noreferrer">
          <span className="icon-tile">
            <Icon name="pin" size={18} />
          </span>
          <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
            <span className="row-title">Google Maps</span>
            <span className="row-sub">{tooMany ? `A rota com as ${MAPS_MAX_WAYPOINTS} primeiras paradas` : 'A rota inteira, com as paradas'}</span>
          </span>
          <Icon name="chevron" size={8} style={{ width: 8, height: 14, color: 'var(--label3)' }} />
        </a>
      )}
      {next && (
        <a className="row row-sep" style={{ minHeight: 56, color: 'inherit', textDecoration: 'none' }} href={wazeUrl(next)} target="_blank" rel="noopener noreferrer">
          <span className="icon-tile">
            <Icon name="navigate" size={16} />
          </span>
          <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
            <span className="row-title">Waze</span>
            <span className="row-sub">Até {next.name}</span>
          </span>
          <Icon name="chevron" size={8} style={{ width: 8, height: 14, color: 'var(--label3)' }} />
        </a>
      )}
    </section>
  );
}

export function DetalheRole() {
  const { id = '' } = useParams();
  const { me, club: myClub } = useMe();
  const qc = useQueryClient();
  const ride = useRide(id);
  // Rolê de clube usa a lista de membros; rolê entre amigos, quem está nele.
  const rideClub = ride.data?.clubId ?? null;
  const friends = !!ride.data && !rideClub;
  const club = myClub && rideClub === myClub.clubId ? myClub : null;
  const clubId = club?.clubId ?? null;
  const isDirector = !!club && club.role !== 'membro';
  const clubMembers = useMemberMap(clubId ?? '', !!clubId);
  const people = useRidePeople(id, friends);
  const map: Map<string, { userId: string; profile: { name: string; avatarUrl: string | null } }> = friends ? people.map : clubMembers.map;
  const members = friends ? people.list : clubMembers.data ?? [];
  const rsvp = useRsvp(id, clubId);
  const [sheet, setSheet] = useState<'fichas' | 'convidar' | null>(null);
  const toast = useToast();
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [pop, setPop] = useState(0);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [undoing, setUndoing] = useState<string | null>(null);
  const [gps, setGps] = useState(gpsCheckinOn);
  const queued = useQueuedCheckins(id, me);
  const queuedIds = new Set(queued.map((c) => c.stopId));
  const rd = ride.data;
  const gpsWanted =
    gps && !!rd && isLive(rd) && rd.checkinsEnabled && rd.rsvps.some((x) => x.userId === me && x.status === 'vou');
  const doneIds = new Set([...(rd?.checkins ?? []).filter((c) => c.userId === me).map((c) => c.stopId), ...queuedIds]);
  const arrival = useArrivedStop((rd?.stops ?? []).filter((s) => !doneIds.has(s.id)), gpsWanted);

  if (ride.isLoading) return <div className="page no-tabs" style={{ paddingTop: 0 }}><span className="skel" style={{ height: 380, borderRadius: 0 }} /><div style={{ marginTop: 16 }}><Skeleton inset hero={false} rows={4} /></div></div>;
  const r = ride.data;
  if (!r) {
    return (
      <div className="page no-tabs">
        <NavBar solid left={<Link className="nav-link" to={myClub ? '/roles' : '/amigos'}>Rolês</Link>} />
        <div className="empty"><strong>Rolê não encontrado</strong></div>
      </div>
    );
  }

  const now = new Date();
  const finished = isFinished(r, now);
  const cancelled = isCancelled(r);
  const live = isLive(r, now);
  const mine = r.rsvps.find((x) => x.userId === me);
  const status = changing ? undefined : rsvp.isPending ? rsvp.variables : mine?.status;
  const going = r.rsvps.filter((x) => x.status === 'vou');
  const maybe = r.rsvps.filter((x) => x.status === 'talvez');
  const organizer = map.get(r.createdBy);
  const canManage = r.createdBy === me || isDirector;
  const myCheckins = new Map([...r.checkins.filter((c) => c.userId === me).map((c) => [c.stopId, c.at] as const), ...queued.map((c) => [c.stopId, c.at] as const)]);
  const canCheckin = live && r.checkinsEnabled && mine?.status === 'vou';
  const familyOn = r.familyLinkEnabled && (friends || !!club?.club.rules.familyLinks) && !finished;
  const back = friends ? '/amigos' : '/roles';
  const person = (uid: string) => ({ name: map.get(uid)?.profile.name ?? '?', url: map.get(uid)?.profile.avatarUrl ?? null });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['ride', id] });
    if (clubId) {
      qc.invalidateQueries({ queryKey: ['rides', clubId] });
      qc.invalidateQueries({ queryKey: ['km', clubId] });
      qc.invalidateQueries({ queryKey: ['posts', clubId] });
    } else qc.invalidateQueries({ queryKey: ['friend-rides'] });
  };
  const act = async (fn: () => Promise<unknown>, msg?: string) => {
    setError(null);
    try {
      await fn();
      refresh();
      if (msg) toast.show(msg);
    } catch (e) {
      setError(e);
    }
  };
  /** "Cheguei": sem sinal (ou com sinal fraco demais), entra na fila e vai sozinho depois. */
  const doCheckin = async (stopId: string, name: string) => {
    setError(null);
    const item = { rideId: r.id, stopId, userId: me, at: new Date().toISOString() };
    if (!navigator.onLine) {
      queueCheckin(item);
      toast.show(`Sem sinal: o check-in em ${name} vai quando a internet voltar`);
      return;
    }
    try {
      // Com sinal, vale a hora do servidor; a hora do toque só vai no envio da fila.
      await withTimeout(api.checkin(r.id, stopId), 12_000);
      refresh();
      toast.show(`Check-in em ${name}`);
    } catch (e) {
      if (isNetworkError(e)) {
        queueCheckin(item);
        toast.show(`Sinal fraco: o check-in em ${name} vai quando a internet voltar`);
      } else setError(e);
    }
  };
  const answer = (s: RsvpStatus) => {
    setChanging(false);
    setPop((p) => p + 1);
    rsvp.mutate(s);
  };
  const sendFamily = () =>
    act(async () => {
      const token = await api.familyLink(r.id);
      const res = await shareOrCopy({
        title: `${fmt.firstName(map.get(me)?.profile.name ?? '')} no rolê ${r.title}`,
        text: `Acompanhe meu rolê ${r.title} (${routeLabel(r)}). O link para de funcionar quando o rolê termina.`,
        url: appUrl(`/familia/${token}`)
      });
      if (res === 'copied') toast.show('Link da família copiado');
    });

  const labels: Record<RsvpStatus, [string, string]> = {
    vou: ['Você vai', 'var(--go)'],
    talvez: ['Você marcou talvez', 'var(--maybe)'],
    nao: ['Você não vai', 'var(--label2)']
  };

  return (
    <div className={`page flush ${finished ? 'no-tabs' : 'with-bottom'}`}>
      <NavBar
        over
        threshold={260}
        title={r.title}
        left={
          <Link className="circle-btn tap" to={back} aria-label="Voltar para rolês" style={{ marginLeft: 4 }}>
            <Icon name="back" size={10} style={{ width: 10, height: 16 }} />
          </Link>
        }
        right={
          <button
            className="circle-btn tap"
            aria-label="Compartilhar o rolê"
            style={{ marginRight: 4 }}
            onClick={async () => {
              if (friends) return setSheet('convidar');
              const res = await shareOrCopy({ title: r.title, url: appUrl(`/roles/${r.id}`) });
              if (res === 'copied') toast.show('Link do rolê copiado');
            }}
          >
            <Icon name="share" size={18} strokeWidth={2.1} />
          </button>
        }
      />
      {toast.node}

      <header style={{ position: 'relative', height: 'calc(330px + var(--top))', color: '#fff' }}>
        <Photo url={r.coverUrl} position="50% 55%" style={{ position: 'absolute', inset: 0 }} />
        <div className="gradient-top" style={{ height: 120, background: 'linear-gradient(rgba(0,0,0,0.3), rgba(0,0,0,0))' }} />
        <div className="gradient-bottom" style={{ height: 260, background: 'linear-gradient(rgba(0,0,0,0), rgba(0,0,0,0.7))' }} />
        <div className="enter stack" style={{ position: 'absolute', left: 20, right: 20, bottom: 22, gap: 6 }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: 'rgba(255,255,255,0.9)' }}>
            {cancelled
              ? `${fmt.dayLabel(r.startsAt)}, cancelado`
              : finished
                ? `${fmt.dayLabel(r.startsAt)}, concluído`
                : fmt.rideKicker(r.startsAt)}
          </span>
          <h1 style={{ fontSize: 40, lineHeight: 1.02, fontWeight: 700, letterSpacing: '-0.03em' }}>{r.title}</h1>
          <span style={{ fontSize: 17, color: 'rgba(255,255,255,0.92)' }}>{routeLabel(r)}</span>
          {organizer && (
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, fontSize: 15, color: 'rgba(255,255,255,0.92)' }}>
              <Avatar name={organizer.profile.name} url={organizer.profile.avatarUrl} size={26} style={{ border: '1.5px solid rgba(255,255,255,0.9)' }} />
              Organizado por {organizer.profile.name}
            </span>
          )}
        </div>
      </header>

      <div className="stack gap-12" style={{ padding: 16 }}>
        {cancelled && (
          <section aria-label="Rolê cancelado" className="card r18 p16 stack" style={{ gap: 4, boxShadow: 'inset 0 0 0 1.5px var(--red)' }}>
            <strong style={{ color: 'var(--red)', fontSize: 17 }}>Rolê cancelado</strong>
            <span style={{ fontSize: 15, lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>
              {r.cancelReason ?? 'O organizador cancelou este rolê.'}
            </span>
            <span className="muted" style={{ fontSize: 13 }}>
              {r.cancelledAt ? `Cancelado em ${fmt.dayLabel(r.cancelledAt)}, às ${fmt.time(r.cancelledAt)}. ` : ''}Ninguém ganha km por ele.
            </span>
          </section>
        )}
        <Placa
          label={`${routeLabel(r)}, ${fmt.km(rideDistance(r))}`}
          rows={placaRows(r.stops)}
          foot={
            <>
              <span>{destination(r)?.time ? `Chegada às ${destination(r)!.time}` : fmt.km(rideDistance(r))}{isRoundTrip(r) ? `, ${fmt.km(rideDistance(r))} com a volta` : ''}</span>
              <span>{fmt.plural(midStops(r).length, 'parada', 'paradas')}, {ROAD[r.roadType].toLowerCase()}</span>
            </>
          }
        />
        <section aria-label="Quem vai" className="card r18 p16" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Faces size={36} overlap={10} people={going.slice(0, 5).map((x) => person(x.userId))} />
          <span className="stack" style={{ gap: 1 }}>
            <span style={{ fontSize: 16, fontWeight: 600 }}>
              {cancelled
                ? fmt.plural(going.length, 'tinha confirmado', 'tinham confirmado')
                : finished
                  ? fmt.plural(r.rsvps.filter(attended).length, 'piloto foi', 'pilotos foram')
                  : fmt.plural(going.length, 'confirmado', 'confirmados')}
            </span>
            <span className="muted" style={{ fontSize: 14 }}>
              {cancelled
                ? 'Não conta no ranking'
                : finished
                  ? friends
                    ? `${fmt.km(rideDistance(r))} para cada um`
                    : `${fmt.km(rideDistance(r))} para cada um no ranking`
                  : friends
                    ? `${maybe.length} talvez · rolê entre amigos`
                    : `${maybe.length} talvez · ${members.length} membros no clube`}
            </span>
          </span>
        </section>

        {/* No rolê e depois dele a conta é o assunto; antes, fica mais abaixo. */}
        {!cancelled && (live || finished) && <RideBills rideId={r.id} me={me} />}

        {queued.length > 0 && (
          <section aria-label="Check-in esperando sinal" className="card r18 p16" style={{ display: 'flex', gap: 12, alignItems: 'center', boxShadow: 'inset 0 0 0 1.5px var(--maybe)' }}>
            <Icon name="wifiOff" size={22} style={{ color: 'var(--maybe)', flexShrink: 0 }} />
            <span className="stack" style={{ gap: 2 }}>
              <strong style={{ fontSize: 15 }}>{fmt.plural(queued.length, 'check-in esperando sinal', 'check-ins esperando sinal')}</strong>
              <span className="muted" style={{ fontSize: 14, lineHeight: 1.4 }}>Ficou guardado com a hora em que você tocou. Vai sozinho quando a internet voltar.</span>
            </span>
          </section>
        )}

        <section aria-label="Rota e paradas" className="card r18">
          <RouteMap stops={r.stops} label={`Rota de ${routeLabel(r)} com ${midStops(r).length} paradas`} />
          <Timeline
            stops={r.stops}
            sub={(s) => (s.kind === 'saida' ? 'Saída · km 0' : s.kind === 'chegada' ? `Chegada · km ${s.km}` : `km ${s.km}${s.stayMin ? ` · ${s.stayMin} min parado` : ''}`)}
            extra={(s) => {
              const here = r.checkins.filter((c) => c.stopId === s.id).sort((a, b) => a.at.localeCompare(b.at));
              if (!here.length) return null;
              const names = here.map((c) => (c.userId === me ? 'você' : fmt.firstName(person(c.userId).name)));
              return (
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                  <Faces people={here.slice(0, 5).map((c) => person(c.userId))} size={22} overlap={6} />
                  <span style={{ fontSize: 13, color: 'var(--go)', fontWeight: 600 }}>
                    {names.length <= 2 ? names.join(' e ') : `${names.slice(0, 2).join(', ')} e mais ${names.length - 2}`} {names.length === 1 ? 'chegou' : 'chegaram'}
                  </span>
                </span>
              );
            }}
            trailing={(s) => {
              const at = myCheckins.get(s.id);
              if (at && undoing === s.id)
                return (
                  <span className="fade" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button className="link-btn tap" style={{ fontSize: 14, height: 30, color: 'var(--label2)' }} onClick={() => setUndoing(null)}>
                      Manter
                    </button>
                    <button
                      className="btn pill"
                      style={{ background: 'var(--red)', fontSize: 14 }}
                      onClick={() => {
                        setUndoing(null);
                        if (queuedIds.has(s.id)) {
                          unqueueCheckin(r.id, s.id, me);
                          toast.show('Check-in desfeito');
                        } else act(() => api.undoCheckin(r.id, s.id), 'Check-in desfeito');
                      }}
                    >
                      Desfazer
                    </button>
                  </span>
                );
              if (at)
                return (
                  <button
                    className="tap"
                    disabled={!live}
                    onClick={() => setUndoing(s.id)}
                    aria-label={
                      queuedIds.has(s.id)
                        ? `Check-in às ${fmt.time(at)}, esperando sinal para enviar. Tocar para desfazer`
                        : live
                          ? `Check-in às ${fmt.time(at)}. Tocar para desfazer`
                          : undefined
                    }
                    style={{ display: 'flex', alignItems: 'center', gap: 4, color: queuedIds.has(s.id) ? 'var(--maybe)' : 'var(--go)', fontSize: 15, fontWeight: 600, border: 0, background: 'none', padding: 0, font: 'inherit' }}
                  >
                    <Icon name={queuedIds.has(s.id) ? 'clock' : 'check'} size={16} />
                    {fmt.time(at)}
                  </button>
                );
              if (canCheckin)
                return (
                  <button className="btn pill" style={{ background: 'var(--go)', fontSize: 14 }} onClick={() => void doCheckin(s.id, s.name)}>
                    Cheguei
                  </button>
                );
              return <span style={{ fontSize: 16, fontWeight: 600 }}>{s.time}</span>;
            }}
          />
        </section>

        {!finished && !cancelled && <RideWeather ride={r} />}
        {!finished && !cancelled && <RideCostCard ride={r} me={me} />}

        {!finished && !cancelled && <Navigate ride={r} me={me} />}
        {!cancelled && !live && !finished && <RideBills rideId={r.id} me={me} />}

        {friends && !finished && !cancelled && (
          <section aria-label="Chamar amigos" className="card r18">
            <button className="row" style={{ minHeight: 60, width: '100%', border: 0, background: 'none', textAlign: 'left' }} onClick={() => setSheet('convidar')}>
              <span className="icon-tile">
                <Icon name="addPerson" size={18} />
              </span>
              <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
                <span className="row-title">Chamar amigos</span>
                <span className="row-sub">Quem abrir o link entra no rolê, mesmo sem clube</span>
              </span>
              <span style={{ fontSize: 15, color: 'var(--tint)' }}>Link</span>
            </button>
          </section>
        )}

        {canManage && !cancelled && going.length > 0 && (
          <section aria-label="Fichas de emergência" className="card r18">
            <button className="row" style={{ minHeight: 60, width: '100%', border: 0, background: 'none', textAlign: 'left' }} onClick={() => setSheet('fichas')}>
              <span className="icon-tile" style={{ background: 'var(--red)' }}>
                <Icon name="heart" size={18} />
              </span>
              <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
                <span className="row-title">Fichas de emergência</span>
                <span className="row-sub">Tipo sanguíneo e contato de quem vai. Funciona sem sinal depois de aberto.</span>
              </span>
              <Icon name="chevron" size={8} style={{ width: 8, height: 14, color: 'var(--label3)' }} />
            </button>
          </section>
        )}

        {!finished && (r.checkinsEnabled || familyOn) && (
          <section aria-label="Durante o rolê" className="card r18">
            <h2 className="caption" style={{ margin: 0, padding: '16px 16px 6px' }}>Durante o rolê</h2>
            {r.checkinsEnabled && (
              <div className="row" style={{ minHeight: 56 }}>
                <span className="icon-tile">
                  <Icon name="pinCheck" size={18} />
                </span>
                <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
                  <span className="row-title">Check-in nas paradas</span>
                  <span className="row-sub">{canCheckin ? 'Toque em Cheguei em cada parada' : 'No dia, toque em Cheguei ao chegar em cada parada'}</span>
                </span>
              </div>
            )}
            {r.checkinsEnabled && geoSupported() && r.stops.some((s) => s.lat != null && s.lon != null) && (
              <div className="row row-sep" style={{ minHeight: 56 }}>
                <span className="icon-tile">
                  <Icon name="navigate" size={16} />
                </span>
                <label htmlFor="gps-cheguei" className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
                  <span className="row-title">Avisar quando eu chegar</span>
                  <span className="row-sub">
                    {arrival.state === 'denied'
                      ? 'Localização bloqueada nos ajustes do celular'
                      : gps && arrival.state === 'waiting'
                        ? 'Procurando o GPS…'
                        : 'Com o app aberto, o GPS sugere o Cheguei em cada parada'}
                  </span>
                </label>
                <Switch
                  id="gps-cheguei"
                  checked={gps}
                  onChange={(v) => {
                    setGpsCheckin(v);
                    setGps(v);
                  }}
                />
              </div>
            )}
            {familyOn && (
              <button className="row" style={{ minHeight: 56 }} onClick={sendFamily}>
                <span className="icon-tile">
                  <Icon name="home" size={18} />
                </span>
                <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
                  <span className="row-title">Página para a família</span>
                  <span className="row-sub">Quem recebe vê o roteiro e por onde você passou</span>
                </span>
                <span style={{ fontSize: 15, color: 'var(--tint)' }}>Enviar</span>
              </button>
            )}
          </section>
        )}

        {r.note && organizer && (
          <section aria-label="Recado do organizador" className="card r18 p16" style={{ display: 'flex', gap: 12 }}>
            <Avatar name={organizer.profile.name} url={organizer.profile.avatarUrl} size={36} />
            <div className="stack" style={{ gap: 3 }}>
              <span className="muted" style={{ fontSize: 14 }}>
                <strong style={{ color: 'var(--label)', fontWeight: 600 }}>{fmt.firstName(organizer.profile.name)}</strong> · recado
              </span>
              <span style={{ fontSize: 16, lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>{r.note}</span>
            </div>
          </section>
        )}

        {canManage && (finished || live) && !cancelled && (
          <section aria-label="Quem foi" className="card r18">
            <h2 className="caption" style={{ margin: 0, padding: '16px 16px 2px' }}>Quem foi</h2>
            <p className="muted" style={{ padding: '0 16px 8px', fontSize: 13, lineHeight: 1.45 }}>
              {friends
                ? 'Conta quem marcou Vou. Corrija aqui quem faltou ou foi sem avisar.'
                : 'Conta quem marcou Vou. Corrija aqui quem faltou ou foi sem avisar: os km do ranking seguem esta lista.'}
            </p>
            {members.map((mb) => {
              const row = r.rsvps.find((x) => x.userId === mb.userId);
              const went = row ? attended(row) : false;
              return (
                <div key={mb.userId} className="row" style={{ minHeight: 52 }}>
                  <Avatar name={mb.profile.name} url={mb.profile.avatarUrl} size={30} />
                  <span className="grow row-title">{mb.profile.name}</span>
                  {row?.attended !== null && row?.attended !== undefined && <span className="row-sub">corrigido</span>}
                  <Switch label={`${mb.profile.name} foi`} checked={went} onChange={(v) => act(() => api.setAttendance(r.id, mb.userId, v === (row?.status === 'vou') ? null : v))} />
                </div>
              );
            })}
          </section>
        )}

        {canManage && live && (
          <button className="btn fill" style={{ color: 'var(--red)' }} onClick={() => act(() => api.closeRide(r.id), 'Rolê encerrado')}>
            Encerrar rolê agora
          </button>
        )}
        {canManage && !finished && (
          <section aria-label="Organizar" className="card r18">
            <Link className="row" to={`/roles/${r.id}/editar`} style={{ minHeight: 52, color: 'var(--tint)', fontWeight: 600 }}>
              <span className="grow">Editar rolê</span>
              <Icon name="chevron" size={8} style={{ width: 8, height: 14, color: 'var(--label3)' }} />
            </Link>
            <button className="row row-sep" style={{ minHeight: 52, width: '100%', border: 0, background: 'none', textAlign: 'left', color: 'var(--red)', fontWeight: 600 }} onClick={() => setCancelling(true)}>
              Cancelar rolê
            </button>
          </section>
        )}
        <ErrorNote error={error} />
      </div>

      {sheet === 'fichas' && <RideCardsSheet rideId={r.id} title={r.title} onClose={() => setSheet(null)} />}
      {sheet === 'convidar' && r.inviteToken && <FriendInviteSheet title={r.title} token={r.inviteToken} onClose={() => setSheet(null)} />}

      {cancelling && (
        <Sheet title="Cancelar rolê" onClose={() => setCancelling(false)}>
          <p className="muted" style={{ margin: 0, fontSize: 15, lineHeight: 1.45 }}>
            {r.title} fica como cancelado na agenda, ninguém ganha km por ele e {friends ? 'quem ia' : 'o clube'} recebe um aviso no celular.
            {going.length > 0 ? ` ${fmt.plural(going.length, 'pessoa tinha', 'pessoas tinham')} confirmado.` : ''} Não dá para desfazer.
          </p>
          <label htmlFor="motivo" className="visually-hidden">Motivo</label>
          <textarea
            id="motivo"
            className="field"
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Motivo, para o aviso (opcional). Ex.: previsão de chuva forte na serra."
          />
          <button
            className="btn"
            style={{ height: 52, background: 'var(--red)' }}
            onClick={async () => {
              setCancelling(false);
              await act(() => api.cancelRide(r.id, reason.trim() || null), 'Rolê cancelado');
            }}
          >
            Cancelar o rolê
          </button>
          <button className="link-btn tap" onClick={() => setCancelling(false)}>
            Voltar
          </button>
        </Sheet>
      )}

      {!finished && (
        <div className="bottom-bar">
          {canCheckin && arrival.stop && (
            <div className="pop" role="status" style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44 }}>
              <Icon name="pinCheck" size={20} style={{ color: 'var(--go)', flexShrink: 0 }} />
              <span className="grow" style={{ fontSize: 15, fontWeight: 600 }}>Chegou em {arrival.stop.name}?</span>
              <button className="btn pill" style={{ background: 'var(--go)', fontSize: 14 }} onClick={() => arrival.stop && void doCheckin(arrival.stop.id, arrival.stop.name)}>
                Cheguei
              </button>
            </div>
          )}
          {!status && (
            <>
              <span className="center" style={{ fontSize: 15, fontWeight: 600 }}>Você vai nesse rolê?</span>
              <div className="stats">
                <button className="btn" onClick={() => answer('vou')}>Vou</button>
                <button className="btn fill" onClick={() => answer('talvez')}>Talvez</button>
                <button className="btn fill" onClick={() => answer('nao')}>Não vou</button>
              </div>
            </>
          )}
          {status && (
            <>
              <div key={pop} className={pop ? 'pop' : ''} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 36 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16, fontWeight: 600, color: labels[status][1] }}>
                  <span className="dot" style={{ width: 9, height: 9, background: labels[status][1] }} />
                  {labels[status][0]}
                </span>
                <button className="link-btn tap" style={{ fontWeight: 400, height: 36 }} onClick={() => setChanging(true)}>
                  Mudar
                </button>
              </div>
              {status === 'vou' && familyOn && (
                <button className="btn" style={{ height: 52 }} onClick={sendFamily}>
                  <Icon name="home" size={18} />
                  Enviar link para a família
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

