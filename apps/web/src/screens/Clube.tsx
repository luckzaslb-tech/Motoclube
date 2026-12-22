import { brl, duesState, fmt, isCancelled, isFinished, monthKey, monthLabel, rideDistance, type Post } from '@role/core';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PendingBills } from '../components/Bills';
import { FirstSteps } from '../components/FirstSteps';
import { Icon } from '../components/Icon';
import { InviteSheet } from '../components/InviteSheet';
import { NextRideCard } from '../components/NextRideCard';
import { RsvpButton } from '../components/RsvpButton';
import { PushPrompt } from '../components/PushPrompt';
import { Avatar, CalBadge, Chevron, ClubBadge, NavBar, Photo } from '../components/ui';
import { useCashSummary, useDues, useMemberMap, usePosts, useRides } from '../lib/queries';
import { useClub } from '../lib/session';

export function Clube() {
  const { club: m, clubId, isDirector, me } = useClub();
  const club = m.club;
  const [inviting, setInviting] = useState(false);
  const rides = useRides(clubId);
  const posts = usePosts(clubId);
  const { data: members = [] } = useMemberMap(clubId);
  const dues = useDues(clubId);
  const cash = useCashSummary(clubId);

  const now = new Date();
  const upcoming = (rides.data ?? []).filter((r) => !isFinished(r, now) && !isCancelled(r));
  const [next, ...later] = upcoming;
  const photos = (posts.data ?? []).flatMap((p) => p.photos).slice(0, 6);

  return (
    <div className="page flush">
      <NavBar
        over
        threshold={200}
        title={club.name}
        right={
          <button className="circle-btn tap" data-tour="convidar" onClick={() => setInviting(true)} aria-label="Convidar para o clube" style={{ marginRight: 4 }}>
            <Icon name="addPerson" size={18} strokeWidth={2.1} />
          </button>
        }
      />
      <div style={{ position: 'relative' }}>
        <Photo url={club.coverUrl} position="50% 42%" style={{ height: 'calc(190px + var(--top))' }} />
        {/* Escurece o topo para o botão de compartilhar aparecer em capas claras. */}
        <div className="gradient-top" style={{ height: 'calc(110px + var(--top))' }} />
      </div>

      <div className="enter pad stack">
        <ClubBadge club={club} size={76} radius={18} fontSize={26} style={{ marginTop: -38, border: '4px solid var(--bg)', position: 'relative' }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
          <h1 style={{ fontSize: 30, lineHeight: 1.1 }}>{club.name}</h1>
        </div>
        <p className="muted" style={{ marginTop: 6, fontSize: 15, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span>{[club.city, fmt.plural(members.length, 'membro', 'membros'), club.foundedYear && `desde ${club.foundedYear}`].filter(Boolean).join(' · ')}</span>
          {/* Cargo é informação, não ação: pílula discreta, longe do botão. */}
          <span className="role-pill">{fmt.roleLabel(m.role)}</span>
        </p>
        <div style={{ marginTop: 20 }}>
          <FirstSteps />
          <PushPrompt />
        </div>

        <div className="h-section">
          <h2>Próximo rolê</h2>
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

        {next && <NextRideCard ride={next} clubId={clubId} action={<RsvpButton ride={next} me={me} clubId={clubId} />} />}

        <PendingBills me={me} />
        <FeedCard post={(posts.data ?? []).find((p) => p.kind === 'foto' || p.kind === 'role')} author={(id) => members.find((x) => x.userId === id)?.profile.name} />
        <CashCard
          charging={club.dues.amountCents != null}
          dueDay={club.dues.dueDay}
          payment={(dues.data ?? []).find((p) => p.userId === me && p.month === monthKey(now))}
          balance={cash.data?.balanceCents}
          isDirector={isDirector}
          pending={(dues.data ?? []).filter((p) => p.status === 'informado').length}
        />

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
          <Link className="tap" to={isDirector ? '/painel' : '/clube/membros'}>{members.length === 1 ? 'Ver' : `Ver os ${members.length}`}</Link>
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

        {club.description && (
          <>
            <h2 className="caption" style={{ marginLeft: 0 }}>Sobre o clube</h2>
            <p style={{ fontSize: 16, lineHeight: 1.45 }}>{club.description}</p>
          </>
        )}

        {isDirector && (
          <div className="card r16" style={{ marginTop: 28 }}>
            <Link className="row" to="/painel" data-tour="painel">
              <span className="icon-tile">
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

/** Porta do feed: quem publicou por último e a foto. */
function FeedCard({ post, author }: { post?: Post; author: (id: string) => string | undefined }) {
  const name = post && author(post.authorId);
  return (
    <Link className="card r16 row" to="/feed" data-tour="feed" style={{ marginTop: 12, minHeight: 64 }}>
      <span className="icon-tile">
        <Icon name="feed" size={18} />
      </span>
      <span className="grow stack" style={{ gap: 1, padding: '10px 0' }}>
        <span className="row-title">Feed</span>
        <span className="row-sub">{post ? `${name ? fmt.firstName(name) : 'Alguém'} publicou ${agoText(post.createdAt)}` : 'Publique as fotos do último rolê'}</span>
      </span>
      {post?.photos[0] && <Photo url={post.photos[0]} className="feed-thumb" />}
      <Chevron />
    </Link>
  );
}

/** "há 2 h" ou "em 14 de dez". */
const agoText = (iso: string) => {
  const t = fmt.ago(iso);
  return /^(agora|há|ontem)/i.test(t) ? t.toLowerCase() : `em ${t.replace(/^\S+,\s*/, '')}`;
};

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
    <Link className="card r16 row" to="/caixa" style={{ marginTop: 12, minHeight: 60 }}>
      <span className="icon-tile" style={charging && state === 'atrasado' ? { background: 'var(--red)' } : undefined}>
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
