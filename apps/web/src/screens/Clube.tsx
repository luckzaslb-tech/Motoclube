import { brl, duesState, fmt, isFinished, midStops, monthKey, monthLabel, rideDistance, routeLabel } from '@role/core';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { InviteSheet } from '../components/InviteSheet';
import { Avatar, CalBadge, Chevron, Faces, NavBar, Photo } from '../components/ui';
import { useCashSummary, useDues, useMemberMap, usePosts, useRides } from '../lib/queries';
import { useClub } from '../lib/session';

export function Clube() {
  const { club: m, clubId, isDirector, me } = useClub();
  const club = m.club;
  const [inviting, setInviting] = useState(false);
  const rides = useRides(clubId);
  const posts = usePosts(clubId);
  const { data: members = [], map } = useMemberMap(clubId);
  const dues = useDues(clubId);
  const cash = useCashSummary(clubId);

  const now = new Date();
  const upcoming = (rides.data ?? []).filter((r) => !isFinished(r, now));
  const [next, ...later] = upcoming;
  const photos = (posts.data ?? []).flatMap((p) => p.photos).slice(0, 6);
  const goingOf = (r: (typeof upcoming)[number]) => r.rsvps.filter((x) => x.status === 'vou');

  return (
    <div className="page flush">
      <NavBar
        over
        threshold={200}
        title={club.name}
        right={
          <button className="circle-btn tap" onClick={() => setInviting(true)} aria-label="Compartilhar convite" style={{ marginRight: 4 }}>
            <Icon name="share" size={18} strokeWidth={2.1} />
          </button>
        }
      />
      <Photo url={club.coverUrl} position="50% 42%" style={{ height: 'calc(260px + var(--top))' }} />

      <div className="enter pad stack">
        <span className="club-badge" style={{ width: 88, height: 88, marginTop: -44, borderRadius: 24, border: '4px solid var(--bg)', fontSize: 30, position: 'relative' }}>
          {club.initials}
        </span>
        <h1 style={{ marginTop: 12, fontSize: 30, lineHeight: 1.1, fontWeight: 700, letterSpacing: '-0.025em' }}>{club.name}</h1>
        <p className="muted" style={{ marginTop: 6, fontSize: 15 }}>
          {[club.city, fmt.plural(members.length, 'membro', 'membros'), club.foundedYear && `desde ${club.foundedYear}`].filter(Boolean).join(' · ')}
        </p>
        {club.description && <p style={{ marginTop: 10, fontSize: 16, lineHeight: 1.45 }}>{club.description}</p>}
        <div className="stats two" style={{ gap: 10, marginTop: 16 }}>
          <span className="btn sm fill" style={{ pointerEvents: 'none' }}>
            <Icon name="check" size={16} />
            Você é {fmt.roleLabel(m.role).toLowerCase()}
          </span>
          <button className="btn sm" onClick={() => setInviting(true)}>
            <Icon name="addPerson" size={17} />
            Convidar
          </button>
        </div>

        <CashCard
          charging={club.dues.amountCents != null}
          dueDay={club.dues.dueDay}
          payment={(dues.data ?? []).find((p) => p.userId === me && p.month === monthKey(now))}
          balance={cash.data?.balanceCents}
          isDirector={isDirector}
          pending={(dues.data ?? []).filter((p) => p.status === 'informado').length}
        />

        <div className="h-section">
          <h2>Próximos rolês</h2>
          <Link className="tap" to="/roles">Ver todos</Link>
        </div>

        {!next && !rides.isLoading && (
          <div className="card r18 empty">
            <strong>Nenhum rolê marcado</strong>
            Que tal combinar o próximo?
            <Link className="btn pill" to="/roles/novo" style={{ marginTop: 6 }}>
              <Icon name="plus" size={16} />
              Criar rolê
            </Link>
          </div>
        )}

        {next && (
          <Link className="lift card r18" to={`/roles/${next.id}`}>
            <div style={{ position: 'relative', height: 176 }}>
              <Photo url={next.coverUrl} position="50% 55%" style={{ position: 'absolute', inset: 0 }} />
              <span className="chip white" style={{ position: 'absolute', left: 12, top: 12 }}>{fmt.relativeDays(next.startsAt, now)}</span>
            </div>
            <div className="stack" style={{ padding: '14px 16px 16px', gap: 4 }}>
              <span className="kicker">{fmt.rideKicker(next.startsAt)}</span>
              <span style={{ fontSize: 19, fontWeight: 700, letterSpacing: '-0.01em' }}>{next.title}</span>
              <span className="muted" style={{ fontSize: 15 }}>
                {routeLabel(next)} · {fmt.km(rideDistance(next))} · {fmt.plural(midStops(next).length, 'parada', 'paradas')}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
                <Faces
                  size={26}
                  people={goingOf(next).slice(0, 4).map((r) => ({ name: map.get(r.userId)?.profile.name ?? '?', url: map.get(r.userId)?.profile.avatarUrl ?? null }))}
                />
                <span className="muted" style={{ fontSize: 14 }}>{fmt.plural(goingOf(next).length, 'confirmado', 'confirmados')}</span>
              </div>
            </div>
          </Link>
        )}

        {later.length > 0 && (
          <div className="card r18" style={{ marginTop: 12 }}>
            {later.slice(0, 2).map((r) => (
              <Link key={r.id} className="list-item" to={`/roles/${r.id}`}>
                <CalBadge iso={r.startsAt} />
                <span className="body">
                  <span className="grow stack" style={{ gap: 2 }}>
                    <span style={{ fontSize: 16, fontWeight: 600 }}>{r.title}</span>
                    <span className="muted" style={{ fontSize: 14 }}>
                      {fmt.weekdayShort(r.startsAt)} · {fmt.time(r.startsAt)} · {fmt.km(rideDistance(r))}
                    </span>
                  </span>
                  <Chevron />
                </span>
              </Link>
            ))}
          </div>
        )}

        <div className="h-section">
          <h2>Membros</h2>
          <Link className="tap" to={isDirector ? '/painel' : '/clube/membros'}>Ver os {members.length}</Link>
        </div>
      </div>

      <div className="hscroll">
        {members.slice(0, 12).map((mb) => (
          <div key={mb.userId} className="stack" style={{ alignItems: 'center', gap: 6, width: 68, flexShrink: 0 }}>
            <Avatar name={mb.profile.name} url={mb.profile.avatarUrl} size={64} />
            <span style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' }}>{fmt.firstName(mb.profile.name)}</span>
            <span className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap', marginTop: -4 }}>{fmt.roleLabel(mb.role)}</span>
          </div>
        ))}
      </div>

      <div className="pad">
        {photos.length > 0 && (
          <>
            <div className="h-section">
              <h2>Fotos dos rolês</h2>
              <Link className="tap" to="/feed">Abrir feed</Link>
            </div>
            <Link to="/feed" className="photo-grid" aria-label="Abrir as fotos no feed">
              {photos.map((u, i) => (
                <Photo key={i} url={u} />
              ))}
            </Link>
          </>
        )}

        {isDirector && (
          <div className="card r16" style={{ marginTop: 28 }}>
            <Link className="row" to="/painel">
              <span className="icon-tile" style={{ background: '#636366' }}>
                <Icon name="sliders" size={18} />
              </span>
              <span className="grow row-title">Painel do clube</span>
              <span className="value" style={{ fontSize: 15 }}>{fmt.roleLabel(m.role)}</span>
              <Chevron />
            </Link>
          </div>
        )}
      </div>

      {inviting && <InviteSheet club={club} onClose={() => setInviting(false)} />}
    </div>
  );
}

/** Sua mensalidade do mês e o saldo do clube, numa linha. Leva para o caixa. */
function CashCard({ charging, dueDay, payment, balance, isDirector, pending }: { charging: boolean; dueDay: number; payment?: Parameters<typeof duesState>[0]; balance?: number; isDirector: boolean; pending: number }) {
  const now = new Date();
  const state = duesState(payment, monthKey(now), dueDay, now);
  const month = monthLabel(monthKey(now), now.getFullYear());
  const line = !charging
    ? 'Entradas e saídas do clube'
    : state === 'pago'
      ? `Mensalidade de ${month} paga`
      : state === 'informado'
        ? 'Pagamento avisado, falta confirmar'
        : `Mensalidade de ${month} ${state === 'atrasado' ? 'atrasada' : `vence dia ${dueDay}`}`;
  return (
    <Link className="card r16 row" to="/caixa" style={{ marginTop: 16, minHeight: 60 }}>
      <span className="icon-tile" style={{ background: charging && state === 'atrasado' ? 'var(--red)' : 'var(--go)' }}>
        <Icon name="cash" size={19} />
      </span>
      <span className="grow stack" style={{ gap: 1, padding: '10px 0' }}>
        <span className="row-title">Caixa{balance != null ? ` · ${brl(balance)}` : ''}</span>
        <span className="row-sub" style={{ color: charging && state === 'atrasado' ? 'var(--red)' : undefined }}>
          {line}
          {isDirector && pending > 0 ? ` · ${pending} para confirmar` : ''}
        </span>
      </span>
      {charging && state !== 'pago' && state !== 'informado' && <span style={{ fontSize: 15, color: 'var(--tint)', fontWeight: 600 }}>Pagar</span>}
      <Chevron />
    </Link>
  );
}
