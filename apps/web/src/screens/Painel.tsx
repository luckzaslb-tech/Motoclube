import { fmt, isCancelled, isFinished, memberActions, type ClubRules, type Member } from '@role/core';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { InviteSheet } from '../components/InviteSheet';
import { ActionSheet, ConfirmSheet } from '../components/Sheets';
import { Avatar, BackLink, Chevron, CLUB_COLORS, ClubBadge, ErrorNote, NavBar, ToggleRow } from '../components/ui';
import { api } from '../lib/api';
import { useMembers, usePosts, useRides } from '../lib/queries';
import { useClub } from '../lib/session';

export function Painel() {
  const { club, clubId, isDirector, me } = useClub();
  const qc = useQueryClient();
  const members = useMembers(clubId);
  const pending = useMembers(clubId, 'pendente');
  const rides = useRides(clubId);
  const posts = usePosts(clubId);
  const [q, setQ] = useState('');
  const [inviting, setInviting] = useState(false);
  const [approved, setApproved] = useState<string[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [picked, setPicked] = useState<Member | null>(null);
  const [confirming, setConfirming] = useState<{ m: Member; kind: 'remover' | 'presidencia' | 'recusar' } | null>(null);

  if (!isDirector) return <Navigate to="/clube" replace />;

  const c = club.club;
  const now = new Date();
  const monthAgo = now.getTime() - 30 * 86_400_000;
  const activeIds = new Set<string>();
  for (const r of rides.data ?? []) {
    if (new Date(r.startsAt).getTime() < monthAgo) continue;
    for (const x of r.rsvps) if (x.status === 'vou') activeIds.add(x.userId);
  }
  for (const p of posts.data ?? []) if (new Date(p.createdAt).getTime() >= monthAgo) activeIds.add(p.authorId);
  const ridesYear = (rides.data ?? []).filter((r) => new Date(r.startsAt).getFullYear() === now.getFullYear() && isFinished(r, now) && !isCancelled(r)).length;

  const all = members.data ?? [];
  const list = all.filter((m) => !q.trim() || m.profile.name.toLowerCase().includes(q.trim().toLowerCase()));

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['members', clubId] });
    qc.invalidateQueries({ queryKey: ['memberships'] });
  };
  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      refresh();
    } catch (e) {
      setError(e);
    }
  };
  const setRule = (k: keyof ClubRules, v: boolean) => run(() => api.updateRules(clubId, { ...c.rules, [k]: v }));

  return (
    <div className="page no-tabs">
      <NavBar title="Painel do clube" left={<BackLink to="/clube" label="Clube" />} />
      <h1 className="large-title">Painel do clube</h1>
      <p className="large-sub" style={{ marginBottom: 16 }}>Só diretores veem esta área</p>

      <div className="enter pad stack">
        <div className="card r18 p16" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <ClubBadge club={c} size={56} radius={16} fontSize={20} />
          <span className="grow stack" style={{ gap: 2 }}>
            <span style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.01em' }}>{c.name}</span>
            <span className="muted" style={{ fontSize: 14 }}>
              Plano Clube{c.planRenewsAt ? ` · renova em ${fmt.dayLabel(c.planRenewsAt).split(', ')[1]}` : ''}
            </span>
          </span>
          <span className="chip go">Ativo</span>
        </div>

        <div className="stats" style={{ marginTop: 12 }}>
          <Stat v={String(all.length)} k="membros" />
          <Stat v={String([...activeIds].filter((id) => all.some((m) => m.userId === id)).length)} k="ativos no mês" />
          <Stat v={String(ridesYear)} k="rolês no ano" />
        </div>

        <h2 className="caption" style={{ margin: '26px 16px 8px' }}>Escudo</h2>
        <div className="card r16 p16 stack" style={{ gap: 12 }}>
          <span className="muted" style={{ fontSize: 14 }}>A cor do escudo aparece no clube, no painel e nos convites.</span>
          <div className="swatches" role="radiogroup" aria-label="Cor do escudo">
            {CLUB_COLORS.map(([color, name]) => (
              <button
                key={name}
                type="button"
                role="radio"
                aria-checked={(c.badgeColor ?? null) === color}
                aria-label={name}
                className="swatch tap"
                style={{ background: color ?? 'var(--badge)' }}
                onClick={() => run(() => api.updateClubBadge(clubId, color))}
              />
            ))}
          </div>
        </div>

        <h2 className="caption" style={{ margin: '26px 16px 8px' }}>Convites</h2>
        <div className="card r16">
          <button className="row" onClick={() => setInviting(true)}>
            <span className="icon-tile" style={{ background: 'var(--tint)' }}>
              <Icon name="qr" size={18} strokeWidth={2} />
            </span>
            <span className="grow row-title">Link e QR code do clube</span>
            <Chevron />
          </button>
          {(pending.data ?? []).map((m) => (
            <div key={m.userId} className="list-item fade" style={{ boxShadow: 'inset 0 0.5px 0 var(--sep)' }}>
              <Avatar name={m.profile.name} url={m.profile.avatarUrl} size={36} style={{ alignSelf: 'center' }} />
              <span className="body" style={{ padding: '10px 12px 10px 0' }}>
                <span className="grow stack" style={{ gap: 1 }}>
                  <span style={{ fontSize: 16, fontWeight: 600 }}>{m.profile.name}</span>
                  <span className="muted" style={{ fontSize: 13 }}>{m.note ?? 'Pediu para entrar'}</span>
                </span>
                <button
                  className="close-btn"
                  aria-label={`Recusar ${m.profile.name}`}
                  style={{ width: 34, height: 34 }}
                  onClick={() => setConfirming({ m, kind: 'recusar' })}
                >
                  <Icon name="close" size={12} />
                </button>
                <button
                  className="btn pill"
                  style={{ fontSize: 14 }}
                  onClick={() =>
                    run(async () => {
                      await api.approveMember(clubId, m.userId);
                      setApproved((a) => [...a, m.userId]);
                    })
                  }
                >
                  Aprovar
                </button>
              </span>
            </div>
          ))}
        </div>
        {approved.length > 0 && (
          <p className="footnote fade" style={{ margin: '8px 16px 0' }}>
            {approved.length === 1 ? '1 pessoa aprovada agora. Ela já aparece na lista de membros.' : `${approved.length} pessoas aprovadas agora. Elas já aparecem na lista de membros.`}
          </p>
        )}
        <ErrorNote error={error} />

        <h2 className="caption" style={{ margin: '26px 16px 8px' }}>Membros</h2>
        <label className="search" style={{ marginBottom: 10 }}>
          <Icon name="search" size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar membro" aria-label="Buscar membro" />
        </label>
        <div className="card r16">
          {list.map((m) => {
            const isNew = approved.includes(m.userId);
            const can = memberActions(club.role, m, me).length > 0;
            return (
              <button
                key={m.userId}
                className="list-item"
                disabled={!can}
                onClick={() => setPicked(m)}
                aria-label={can ? `Opções para ${m.profile.name}` : undefined}
                style={{ width: '100%', border: 0, background: 'none', textAlign: 'left', font: 'inherit', color: 'inherit', cursor: can ? 'pointer' : 'default' }}
              >
                <Avatar name={m.profile.name} url={m.profile.avatarUrl} size={36} style={{ alignSelf: 'center' }} />
                <span className="body" style={{ padding: '10px 16px 10px 0' }}>
                  <span className="grow stack" style={{ gap: 1 }}>
                    <span style={{ fontSize: 16 }}>{m.profile.name}</span>
                    <span className="muted" style={{ fontSize: 13 }}>{m.moto?.model ?? 'Sem moto cadastrada'}</span>
                  </span>
                  <span style={{ fontSize: 14, color: isNew ? 'var(--go)' : 'var(--label2)', fontWeight: isNew ? 600 : 400 }}>
                    {isNew ? 'Novo' : m.userId === me ? 'Você' : fmt.roleLabel(m.role)}
                  </span>
                  {can && <Chevron />}
                </span>
              </button>
            );
          })}
          {list.length === 0 && <p className="muted" style={{ padding: 16, fontSize: 15 }}>Ninguém com esse nome no clube.</p>}
        </div>
        <p className="footnote" style={{ margin: '8px 16px 0' }}>
          Mostrando {list.length} de {all.length} membros.{' '}
          {club.role === 'presidente' ? 'Toque em alguém para mudar o cargo, passar a presidência ou tirar do clube.' : 'Toque em um membro para tirar do clube. Cargos, só o presidente muda.'}
        </p>

        <h2 className="caption" style={{ margin: '26px 16px 8px' }}>Diretoria</h2>
        <div className="card r16">
          <Link className="row" to="/relatorios">
            <span className="icon-tile" style={{ background: 'var(--tint)' }}>
              <Icon name="stack" size={18} />
            </span>
            <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
              <span className="row-title">Relatórios</span>
              <span className="row-sub">Quem está devendo, frequência nos rolês e contas do mês</span>
            </span>
            <Chevron />
          </Link>
          <Link className="row row-sep" to="/painel/fichas">
            <span className="icon-tile" style={{ background: 'var(--red)' }}>
              <Icon name="heart" size={18} />
            </span>
            <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
              <span className="row-title">Fichas dos membros</span>
              <span className="row-sub">Tipo sanguíneo, contato de emergência, CNH e aniversários</span>
            </span>
            <Chevron />
          </Link>
        </div>

        <h2 className="caption" style={{ margin: '26px 16px 8px' }}>Dinheiro</h2>
        <div className="card r16">
          <Link className="row" to="/caixa">
            <span className="icon-tile" style={{ background: 'var(--go)' }}>
              <Icon name="cash" size={19} />
            </span>
            <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
              <span className="row-title">Mensalidade e caixa</span>
              <span className="row-sub">{c.dues.amountCents != null ? `Quem pagou, saldo e lançamentos` : 'Definir mensalidade e lançar entradas e saídas'}</span>
            </span>
            <Chevron />
          </Link>
        </div>

        <h2 className="caption" style={{ margin: '26px 16px 8px' }}>Regras do clube</h2>
        <div className="card r16">
          <ToggleRow id="sw-approve" label="Aprovar quem entra" text="Novos membros esperam um diretor" checked={c.rules.approveJoins} onChange={(v) => setRule('approveJoins', v)} />
          <div className="row-sep">
            <ToggleRow id="sw-private" label="Rolês só para membros" text="Quem não é do clube não vê a rota" checked={c.rules.ridesMembersOnly} onChange={(v) => setRule('ridesMembersOnly', v)} disabled />
          </div>
          <div className="row-sep">
            <ToggleRow id="sw-family" label="Link para a família" text="Membros podem mandar a página do rolê" checked={c.rules.familyLinks} onChange={(v) => setRule('familyLinks', v)} />
          </div>
        </div>
        <p className="footnote" style={{ margin: '8px 16px 0' }}>Na v1 os rolês são sempre só para membros.</p>

        <h2 className="caption" style={{ margin: '26px 16px 8px' }}>Plano e cobrança</h2>
        <div className="card r16">
          <Line k="Plano" v={c.planName} />
          <Line k="Membros pagam" v="Nada" />
          <Line k="Forma de pagamento" v="Pix mensal" />
          <Line k="Próxima cobrança" v={c.planRenewsAt ? fmt.dayLabel(c.planRenewsAt).split(', ')[1] ?? '—' : '—'} />
        </div>
        <p className="footnote" style={{ margin: '8px 16px 0' }}>O clube paga o plano e cada membro usa de graça. O valor do plano ainda vai ser definido.</p>
      </div>

      {inviting && <InviteSheet club={c} onClose={() => setInviting(false)} />}

      {picked && (
        <ActionSheet
          title={picked.profile.name}
          onClose={() => setPicked(null)}
          actions={memberActions(club.role, picked, me).map((a) => {
            const m = picked;
            if (a === 'promover') return { label: 'Tornar diretor', onClick: () => { setPicked(null); run(() => api.setMemberRole(clubId, m.userId, 'diretor')); } };
            if (a === 'rebaixar') return { label: 'Voltar a membro', onClick: () => { setPicked(null); run(() => api.setMemberRole(clubId, m.userId, 'membro')); } };
            if (a === 'presidencia') return { label: 'Passar a presidência', onClick: () => { setPicked(null); setConfirming({ m, kind: 'presidencia' }); } };
            return { label: 'Tirar do clube', danger: true, onClick: () => { setPicked(null); setConfirming({ m, kind: 'remover' }); } };
          })}
        />
      )}

      {confirming?.kind === 'remover' && (
        <ConfirmSheet
          title="Tirar do clube"
          confirm={`Tirar ${fmt.firstName(confirming.m.profile.name)}`}
          onClose={() => setConfirming(null)}
          onConfirm={async () => {
            await api.removeMember(clubId, confirming.m.userId);
            refresh();
          }}
        >
          {confirming.m.profile.name} deixa de ver os rolês e o feed do {c.name} e sai da lista dos próximos rolês. O que já publicou e os km dos rolês feitos ficam. Para voltar, precisa de um convite novo.
        </ConfirmSheet>
      )}

      {confirming?.kind === 'recusar' && (
        <ConfirmSheet
          title="Recusar pedido"
          confirm={`Recusar ${fmt.firstName(confirming.m.profile.name)}`}
          onClose={() => setConfirming(null)}
          onConfirm={async () => {
            await api.declineMember(clubId, confirming.m.userId);
            refresh();
          }}
        >
          O pedido de {confirming.m.profile.name} sai da lista. Para entrar no {c.name}, vai precisar pedir de novo pelo convite.
        </ConfirmSheet>
      )}

      {confirming?.kind === 'presidencia' && (
        <ConfirmSheet
          title="Passar a presidência"
          confirm={`Passar para ${fmt.firstName(confirming.m.profile.name)}`}
          danger={false}
          onClose={() => setConfirming(null)}
          onConfirm={async () => {
            await api.transferPresidency(clubId, confirming.m.userId);
            refresh();
          }}
        >
          {confirming.m.profile.name} vira presidente do {c.name} e você passa a diretor. Só o novo presidente consegue devolver.
        </ConfirmSheet>
      )}
    </div>
  );
}

function Stat({ v, k }: { v: string; k: string }) {
  return (
    <div className="stat" style={{ borderRadius: 14 }}>
      <span className="v" style={{ fontSize: 24 }}>{v}</span>
      <span className="k">{k}</span>
    </div>
  );
}

function Line({ k, v }: { k: string; v: string }) {
  return (
    <div className="row" style={{ height: 52 }}>
      <span className="grow row-title">{k}</span>
      <span className="value">{v}</span>
    </div>
  );
}
