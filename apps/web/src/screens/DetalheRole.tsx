import { attended, destination, fmt, isFinished, isLive, midStops, rideDistance, routeLabel, type RsvpStatus } from '@role/core';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { RouteMap } from '../components/RouteMap';
import { Timeline } from '../components/Timeline';
import { Avatar, ErrorNote, Faces, Loading, NavBar, Photo, Switch, useToast } from '../components/ui';
import { api, appUrl } from '../lib/api';
import { useMemberMap, useRide, useRsvp } from '../lib/queries';
import { shareOrCopy } from '../lib/share';
import { useClub } from '../lib/session';

const ROAD = { asfalto: 'Asfalto', terra: 'Terra', misto: 'Misto' } as const;

export function DetalheRole() {
  const { id = '' } = useParams();
  const { clubId, me, isDirector, club } = useClub();
  const qc = useQueryClient();
  const ride = useRide(id);
  const { map, data: members = [] } = useMemberMap(clubId);
  const rsvp = useRsvp(id, clubId);
  const toast = useToast();
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [pop, setPop] = useState(0);

  if (ride.isLoading) return <Loading />;
  const r = ride.data;
  if (!r) {
    return (
      <div className="page no-tabs">
        <NavBar solid left={<Link className="nav-link" to="/roles">Rolês</Link>} />
        <div className="empty"><strong>Rolê não encontrado</strong></div>
      </div>
    );
  }

  const now = new Date();
  const finished = isFinished(r, now);
  const live = isLive(r, now);
  const mine = r.rsvps.find((x) => x.userId === me);
  const status = changing ? undefined : rsvp.isPending ? rsvp.variables : mine?.status;
  const going = r.rsvps.filter((x) => x.status === 'vou');
  const maybe = r.rsvps.filter((x) => x.status === 'talvez');
  const organizer = map.get(r.createdBy);
  const canManage = r.createdBy === me || isDirector;
  const myCheckins = new Map(r.checkins.filter((c) => c.userId === me).map((c) => [c.stopId, c.at]));
  const canCheckin = live && r.checkinsEnabled && mine?.status === 'vou';
  const familyOn = r.familyLinkEnabled && club.club.rules.familyLinks && !finished;
  const person = (uid: string) => ({ name: map.get(uid)?.profile.name ?? '?', url: map.get(uid)?.profile.avatarUrl ?? null });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['ride', id] });
    qc.invalidateQueries({ queryKey: ['rides', clubId] });
    qc.invalidateQueries({ queryKey: ['km', clubId] });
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
        threshold={380}
        title={r.title}
        left={
          <Link className="circle-btn tap" to="/roles" aria-label="Voltar para rolês" style={{ marginLeft: 4 }}>
            <Icon name="back" size={10} style={{ width: 10, height: 16 }} />
          </Link>
        }
        right={
          <button
            className="circle-btn tap"
            aria-label="Compartilhar o rolê"
            style={{ marginRight: 4 }}
            onClick={async () => {
              const res = await shareOrCopy({ title: r.title, url: appUrl(`/roles/${r.id}`) });
              if (res === 'copied') toast.show('Link do rolê copiado');
            }}
          >
            <Icon name="share" size={18} strokeWidth={2.1} />
          </button>
        }
      />
      {toast.node}

      <header style={{ position: 'relative', height: 'calc(460px + var(--top))', color: '#fff' }}>
        <Photo url={r.coverUrl} position="50% 55%" style={{ position: 'absolute', inset: 0 }} />
        <div className="gradient-top" style={{ height: 120, background: 'linear-gradient(rgba(0,0,0,0.3), rgba(0,0,0,0))' }} />
        <div className="gradient-bottom" style={{ height: 260, background: 'linear-gradient(rgba(0,0,0,0), rgba(0,0,0,0.7))' }} />
        <div className="enter stack" style={{ position: 'absolute', left: 20, right: 20, bottom: 22, gap: 6 }}>
          <span style={{ fontSize: 14, fontWeight: 600, letterSpacing: '0.03em', color: 'rgba(255,255,255,0.9)' }}>
            {finished ? `${fmt.dayLabel(r.startsAt).toUpperCase()} · CONCLUÍDO` : fmt.rideKicker(r.startsAt)}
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
        <section aria-label="Quem vai" className="card r18 p16" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Faces size={36} overlap={10} people={going.slice(0, 5).map((x) => person(x.userId))} />
          <span className="stack" style={{ gap: 1 }}>
            <span style={{ fontSize: 16, fontWeight: 600 }}>
              {finished ? fmt.plural(r.rsvps.filter(attended).length, 'piloto foi', 'pilotos foram') : fmt.plural(going.length, 'confirmado', 'confirmados')}
            </span>
            <span className="muted" style={{ fontSize: 14 }}>
              {finished ? `${fmt.km(rideDistance(r))} para cada um no ranking` : `${maybe.length} talvez · ${members.length} membros no clube`}
            </span>
          </span>
        </section>

        <div className="stats two">
          <Big k="Distância" v={fmt.number(rideDistance(r))} unit="km" />
          <Big k="Chegada prevista" v={destination(r)?.time ?? '—'} />
          <Big k="Paradas" v={String(midStops(r).length)} />
          <Big k="Estrada" v={ROAD[r.roadType]} />
        </div>

        <section aria-label="Rota e paradas" className="card r18">
          <RouteMap stops={r.stops} label={`Rota de ${routeLabel(r)} com ${midStops(r).length} paradas`} />
          <Timeline
            stops={r.stops}
            sub={(s) => (s.kind === 'saida' ? 'Saída · km 0' : s.kind === 'chegada' ? `Chegada · km ${s.km}` : `km ${s.km}${s.stayMin ? ` · ${s.stayMin} min parado` : ''}`)}
            trailing={(s) => {
              const at = myCheckins.get(s.id);
              if (at)
                return (
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--go)', fontSize: 15, fontWeight: 600 }}>
                    <Icon name="check" size={16} />
                    {fmt.time(at)}
                  </span>
                );
              if (canCheckin)
                return (
                  <button className="btn pill" style={{ background: 'var(--go)', fontSize: 14 }} onClick={() => act(() => api.checkin(r.id, s.id), `Check-in em ${s.name}`)}>
                    Cheguei
                  </button>
                );
              return <span style={{ fontSize: 16, fontWeight: 600 }}>{s.time}</span>;
            }}
          />
        </section>

        {!finished && (
          <section aria-label="Durante o rolê" className="card r18">
            <h2 className="caption" style={{ margin: 0, padding: '16px 16px 6px' }}>Durante o rolê</h2>
            {r.checkinsEnabled && (
              <div className="row" style={{ minHeight: 56 }}>
                <span className="icon-tile" style={{ background: 'var(--go)' }}>
                  <Icon name="pinCheck" size={18} />
                </span>
                <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
                  <span className="row-title">Check-in nas paradas</span>
                  <span className="row-sub">{canCheckin ? 'Toque em Cheguei em cada parada' : 'No dia, toque em Cheguei ao chegar em cada parada'}</span>
                </span>
              </div>
            )}
            {familyOn && (
              <button className="row" style={{ minHeight: 56 }} onClick={sendFamily}>
                <span className="icon-tile" style={{ background: 'var(--maybe)' }}>
                  <Icon name="home" size={18} />
                </span>
                <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
                  <span className="row-title">Página para a família</span>
                  <span className="row-sub">Quem recebe vê o roteiro e por onde você passou</span>
                </span>
                <span style={{ fontSize: 15, color: 'var(--tint)' }}>Enviar</span>
              </button>
            )}
            <div className="row" style={{ minHeight: 56, opacity: 0.55 }}>
              <span className="icon-tile" style={{ background: 'var(--tint)' }}>
                <Icon name="navigate" size={16} />
              </span>
              <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
                <span className="row-title">Localização a cada 20 min</span>
                <span className="row-sub">Chega com o app para celular</span>
              </span>
              <span className="chip">Em breve</span>
            </div>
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

        {canManage && (finished || live) && (
          <section aria-label="Quem foi" className="card r18">
            <h2 className="caption" style={{ margin: 0, padding: '16px 16px 2px' }}>Quem foi</h2>
            <p className="muted" style={{ padding: '0 16px 8px', fontSize: 13, lineHeight: 1.45 }}>
              Conta quem marcou Vou. Corrija aqui quem faltou ou foi sem avisar: os km do ranking seguem esta lista.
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
        <ErrorNote error={error} />
      </div>

      {!finished && (
        <div className="bottom-bar">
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

function Big({ k, v, unit }: { k: string; v: string; unit?: string }) {
  return (
    <div className="stat big">
      <span className="k">{k}</span>
      <span className="v">
        {v} {unit && <small>{unit}</small>}
      </span>
    </div>
  );
}
