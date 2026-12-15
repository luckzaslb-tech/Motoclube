import { fmt, isFinished, memberStats, rideDistance, ranking, routeLabel } from '@role/core';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { RouteMap } from '../components/RouteMap';
import { Avatar, Chevron, NavBar, Photo, Segmented, useToast } from '../components/ui';
import { useState } from 'react';
import { api, appUrl, demo } from '../lib/api';
import { useKmCredits, useMemberMap, useMotos, useRides, useRsvp } from '../lib/queries';
import { shareOrCopy } from '../lib/share';
import { useClub } from '../lib/session';

export function Perfil() {
  const { club, clubId, me } = useClub();
  const { map, data: members = [] } = useMemberMap(clubId);
  const credits = useKmCredits(clubId);
  const rides = useRides(clubId);
  const motos = useMotos(me);
  const toast = useToast();
  const now = new Date();
  const ids = members.map((m) => m.userId);
  const self = map.get(me);
  const stats = memberStats(credits.data ?? [], me, now.getFullYear(), ids);
  const [period, setPeriod] = useState<'mes' | 'ano'>('mes');
  const board = ranking(credits.data ?? [], period === 'mes' ? { year: now.getFullYear(), month: now.getMonth() } : { year: now.getFullYear() }, ids);
  const myRow = board.find((r) => r.userId === me);
  const top = board.slice(0, 5);
  const rows = myRow && !top.some((r) => r.userId === me) ? [...top.slice(0, 4), myRow] : top;
  const next = (rides.data ?? []).find((r) => !isFinished(r, now));
  const garage = [...(motos.data ?? [])].sort((a, b) => Number(b.primary) - Number(a.primary));

  return (
    <div className="page">
      {toast.node}
      <NavBar
        title="Perfil"
        right={
          <Link className="nav-link tap" to="/perfil/editar" style={{ paddingRight: 12 }}>
            Editar
          </Link>
        }
      />
      <h1 className="large-title" style={{ marginBottom: 14 }}>Perfil</h1>

      <div className="enter stack">
        <div className="card inset p16" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <Avatar name={self?.profile.name ?? ''} url={self?.profile.avatarUrl} size={68} />
          <div className="stack" style={{ gap: 2, minWidth: 0 }}>
            <span style={{ fontSize: 21, fontWeight: 700, letterSpacing: '-0.015em' }}>{self?.profile.name}</span>
            <span className="muted" style={{ fontSize: 15 }}>{club.club.name} · {fmt.roleLabel(club.role)}</span>
            {self?.profile.city && <span className="muted" style={{ fontSize: 15 }}>{self.profile.city}</span>}
          </div>
        </div>

        <div className="stats inset" style={{ marginTop: 12 }}>
          <div className="stat">
            <span className="k">Este ano</span>
            <span className="v">{fmt.number(stats.kmYear)} <small>km</small></span>
          </div>
          <div className="stat">
            <span className="k">Rolês</span>
            <span className="v">{stats.ridesYear}</span>
          </div>
          <div className="stat">
            <span className="k">No clube</span>
            <span className="v">{stats.positionYear ? `${stats.positionYear}º lugar` : '—'}</span>
          </div>
        </div>

        <h2 className="caption">Garagem</h2>
        {garage.length === 0 && (
          <Link to="/perfil/editar" className="card inset row" style={{ height: 56 }}>
            <Icon name="plus" size={18} color="var(--tint)" />
            <span className="grow" style={{ color: 'var(--tint)', fontWeight: 600 }}>Adicionar sua moto</span>
          </Link>
        )}
        {garage.map((m) => (
          <div key={m.id} className="card inset" style={{ marginBottom: 8 }}>
            {m.photoUrl && <Photo url={m.photoUrl} label={`Foto da ${m.model}`} position="50% 62%" style={{ height: 180 }} />}
            <div style={{ padding: '12px 16px 14px', display: 'flex', alignItems: 'center', gap: 12 }}>
              <span className="grow stack" style={{ gap: 2 }}>
                <span style={{ fontSize: 17, fontWeight: 700 }}>{m.model}</span>
                <span className="muted" style={{ fontSize: 14 }}>
                  {[m.year, m.odometerKm != null && `${fmt.number(m.odometerKm)} km no odômetro`].filter(Boolean).join(' · ')}
                </span>
              </span>
              {m.primary && <span className="chip">Principal</span>}
            </div>
          </div>
        ))}

        {next && <NextRide ride={next} me={me} clubId={clubId} memberCount={members.length} onCopied={() => toast.show('Link da família copiado')} familyOn={club.club.rules.familyLinks && next.familyLinkEnabled} />}

        <h2 className="caption">Ranking do clube · {period === 'mes' ? fmt.monthName(now.getMonth()) : now.getFullYear()}</h2>
        <div style={{ margin: '0 16px 10px' }}>
          <Segmented label="Período do ranking" value={period} onChange={setPeriod} options={[['mes', 'Este mês'], ['ano', 'Este ano']]} />
        </div>
        <div className="card inset">
          {rows.map((r, i) => {
            const mb = map.get(r.userId);
            const isMe = r.userId === me;
            return (
              <div key={r.userId} style={{ display: 'flex', alignItems: 'stretch', gap: 12, paddingLeft: 16, background: isMe ? 'var(--tint-soft)' : 'transparent' }}>
                <span style={{ width: 18, alignSelf: 'center', fontSize: 15, fontWeight: 600, color: 'var(--label2)' }}>{r.position}</span>
                <Avatar name={mb?.profile.name ?? '?'} url={mb?.profile.avatarUrl} size={34} style={{ alignSelf: 'center' }} />
                <span style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, padding: '13px 16px 13px 0', boxShadow: i ? 'inset 0 0.5px 0 var(--sep)' : undefined, minWidth: 0 }}>
                  <span className="grow" style={{ fontSize: 16, fontWeight: isMe ? 700 : 400 }}>{isMe ? 'Você' : mb?.profile.name}</span>
                  <span style={{ fontSize: 16, fontWeight: isMe ? 700 : 400, color: isMe ? 'var(--tint)' : 'var(--label2)' }}>{fmt.km(r.km)}</span>
                </span>
              </div>
            );
          })}
        </div>
        <p className="footnote">Quilômetros dos rolês do clube em que você foi, contados quando o rolê termina.</p>

        <div className="card inset r16" style={{ marginTop: 28 }}>
          <button className="row" onClick={() => api.signOut()} style={{ color: 'var(--red)' }}>
            <Icon name="logout" size={20} />
            <span className="grow">Sair</span>
          </button>
          {demo && (
            <button className="row" onClick={() => demo?.reset()} style={{ color: 'var(--label2)' }}>
              <Icon name="refresh" size={20} />
              <span className="grow">Recomeçar o demo</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function NextRide({ ride, me, clubId, memberCount, onCopied, familyOn }: { ride: NonNullable<ReturnType<typeof useRides>['data']>[number]; me: string; clubId: string; memberCount: number; onCopied: () => void; familyOn: boolean }) {
  const rsvp = useRsvp(ride.id, clubId);
  const mine = rsvp.isPending ? rsvp.variables : ride.rsvps.find((r) => r.userId === me)?.status;
  const confirmed = mine === 'vou';
  const going = ride.rsvps.filter((r) => r.status === 'vou' && r.userId !== me).length + (confirmed ? 1 : 0);
  return (
    <>
      <h2 className="caption">Próximo rolê</h2>
      <div className="card inset">
        <Link className="row" to={`/roles/${ride.id}`} style={{ display: 'block', padding: 0 }}>
          <RouteMap stops={ride.stops} label={`Mapa da rota ${routeLabel(ride)}`} />
          <span style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="grow stack" style={{ gap: 2 }}>
              <span style={{ fontSize: 17, fontWeight: 700 }}>{ride.title}</span>
              <span className="muted" style={{ fontSize: 15 }}>
                {fmt.dayLabel(ride.startsAt)} · {fmt.time(ride.startsAt)} · {fmt.km(rideDistance(ride))}
              </span>
            </span>
            <Chevron />
          </span>
        </Link>
        <div className="stack gap-10" style={{ padding: '0 16px 16px' }}>
          <span className="muted" style={{ fontSize: 13 }}>{going} confirmados de {memberCount} membros</span>
          <button key={String(confirmed)} className={`btn ${confirmed ? 'fill tinted pop' : ''}`} onClick={() => rsvp.mutate(confirmed ? 'talvez' : 'vou')}>
            {confirmed && <Icon name="check" size={18} />}
            {confirmed ? 'Presença confirmada' : 'Confirmar presença'}
          </button>
          {familyOn && (
            <button
              className="link-btn tap"
              style={{ height: 40 }}
              onClick={async () => {
                const token = await api.familyLink(ride.id);
                const r = await shareOrCopy({ title: `Meu rolê ${ride.title}`, text: `Acompanhe meu rolê ${ride.title}.`, url: appUrl(`/familia/${token}`) });
                if (r === 'copied') onCopied();
              }}
            >
              Enviar link para a família
            </button>
          )}
        </div>
      </div>
    </>
  );
}
