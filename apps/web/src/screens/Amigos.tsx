import { fmt, isCancelled, isFinished, rideDistance, routeLabel, type RideWithRsvps } from '@role/core';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { BackLink, NavBar, Photo, Skeleton } from '../components/ui';
import { useFriendRides } from '../lib/queries';
import { useMe } from '../lib/session';

/**
 * Rolês entre amigos: sem clube, sem diretoria. Quem organiza manda o link;
 * quem abre entra. Serve para quem não tem clube e para chamar gente de fora.
 */
export function Amigos() {
  const { me, club } = useMe();
  const q = useFriendRides(me);
  const now = new Date();
  const all = q.data ?? [];
  const next = all.filter((r) => !isFinished(r, now) && !isCancelled(r));
  const past = all.filter((r) => isFinished(r, now) || isCancelled(r)).reverse();

  return (
    <div className="page no-tabs">
      <NavBar
        title="Com os amigos"
        left={<BackLink to={club ? '/roles' : '/inicio'} label={club ? 'Rolês' : 'Início'} />}
        right={
          <Link className="circle-btn tap create-btn" to="/amigos/novo" aria-label="Criar rolê com os amigos" style={{ marginRight: 6 }}>
            <Icon name="plus" size={18} strokeWidth={2.6} />
          </Link>
        }
      />
      <h1 className="large-title">Com os amigos</h1>
      <p className="large-sub">Rolês fora do clube. Quem você chamar pelo link entra, mesmo sem clube.</p>

      {q.isLoading && <Skeleton inset rows={2} />}
      {q.isSuccess && next.length === 0 && (
        <div className="enter card inset empty">
          <span className="add-plus"><Icon name="addPerson" size={24} /></span>
          <strong>Nenhum rolê marcado</strong>
          Monte o roteiro, mande o link no grupo e veja quem vai. Tem check-in nas paradas e página para a família.
          <Link className="btn pill" to="/amigos/novo" style={{ marginTop: 6 }}>
            <Icon name="plus" size={16} />
            Criar rolê
          </Link>
        </div>
      )}
      {next.length > 0 && (
        <div className="enter stack gap-12 inset">
          {next.map((r) => (
            <FriendRideCard key={r.id} ride={r} me={me} />
          ))}
        </div>
      )}

      {past.length > 0 && (
        <>
          <h2 className="caption">Anteriores</h2>
          <div className="card inset r16">
            {past.map((r, i) => (
              <Link key={r.id} className="row" to={`/roles/${r.id}`} style={{ minHeight: 60, boxShadow: i ? 'inset 0 0.5px 0 var(--sep)' : undefined, color: 'inherit' }}>
                <Photo url={r.coverUrl} style={{ width: 44, height: 44, borderRadius: 10, flexShrink: 0 }} />
                <span className="grow stack" style={{ gap: 1, padding: '8px 0', minWidth: 0 }}>
                  <span className="row-title ellipsis">{r.title}</span>
                  <span className="row-sub">
                    {fmt.dayLabel(r.startsAt)} · {isCancelled(r) ? 'cancelado' : fmt.km(rideDistance(r))}
                  </span>
                </span>
                <Icon name="chevron" size={8} style={{ width: 8, height: 14, color: 'var(--label3)' }} />
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function FriendRideCard({ ride, me }: { ride: RideWithRsvps; me: string }) {
  const going = ride.rsvps.filter((x) => x.status === 'vou').length;
  const mine = ride.rsvps.find((x) => x.userId === me)?.status;
  return (
    <Link className="card r18 lift" to={`/roles/${ride.id}`} style={{ display: 'block', color: 'inherit' }}>
      <div style={{ position: 'relative', height: 150 }}>
        <Photo url={ride.coverUrl} position="50% 55%" style={{ position: 'absolute', inset: 0 }} />
        <span className="chip white" style={{ position: 'absolute', left: 12, top: 12 }}>{fmt.relativeDays(ride.startsAt)}</span>
        {ride.createdBy === me && (
          <span className="chip white" style={{ position: 'absolute', right: 12, top: 12 }}>Você organiza</span>
        )}
      </div>
      <div className="stack" style={{ padding: '12px 16px 14px', gap: 3 }}>
        <span className="kicker">{fmt.rideKicker(ride.startsAt)}</span>
        <span style={{ fontSize: 18, fontWeight: 700 }}>{ride.title}</span>
        <span className="muted" style={{ fontSize: 15 }}>
          {routeLabel(ride)} · {fmt.km(rideDistance(ride))}
        </span>
        <span style={{ fontSize: 14, marginTop: 4, color: mine === 'vou' ? 'var(--go)' : 'var(--label2)', fontWeight: mine === 'vou' ? 600 : 400 }}>
          {mine === 'vou' ? 'Você vai' : mine === 'talvez' ? 'Você marcou talvez' : mine === 'nao' ? 'Você não vai' : ''}
          {mine ? ' · ' : ''}
          {going} {going === 1 ? 'vai' : 'vão'}
        </span>
      </div>
    </Link>
  );
}
