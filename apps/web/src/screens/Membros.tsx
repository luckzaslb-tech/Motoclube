import { useState } from 'react';
import { Icon } from '../components/Icon';
import { Avatar, BackLink, NavBar } from '../components/ui';
import { fmt } from '@role/core';
import { useMembers } from '../lib/queries';
import { useClub } from '../lib/session';

/** Lista de membros para quem não é diretor (diretor usa o painel). */
export function Membros() {
  const { clubId, club } = useClub();
  const { data = [] } = useMembers(clubId);
  const [q, setQ] = useState('');
  const list = data.filter((m) => !q.trim() || m.profile.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="page no-tabs">
      <NavBar title="Membros" left={<BackLink to="/clube" label="Clube" />} />
      <h1 className="large-title">Membros</h1>
      <p className="large-sub">{club.club.name}</p>
      <div className="pad">
        <label className="search" style={{ marginBottom: 10 }}>
          <Icon name="search" size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar membro" aria-label="Buscar membro" />
        </label>
        <MemberList members={list} />
        <p className="footnote" style={{ margin: '8px 16px 0' }}>
          Mostrando {list.length} de {data.length} membros
        </p>
      </div>
    </div>
  );
}

export function MemberList({ members }: { members: ReturnType<typeof useMembers>['data'] & {} }) {
  return (
    <div className="card r16">
      {members.map((m) => (
        <div key={m.userId} className="list-item">
          <Avatar name={m.profile.name} url={m.profile.avatarUrl} size={36} style={{ alignSelf: 'center' }} />
          <span className="body" style={{ padding: '10px 16px 10px 0' }}>
            <span className="grow stack" style={{ gap: 1 }}>
              <span style={{ fontSize: 16 }}>{m.profile.name}</span>
              <span className="muted" style={{ fontSize: 13 }}>{m.moto?.model ?? 'Sem moto cadastrada'}</span>
            </span>
            <span className="muted" style={{ fontSize: 14 }}>{fmt.roleLabel(m.role)}</span>
          </span>
        </div>
      ))}
      {members.length === 0 && <p style={{ padding: 16, fontSize: 15 }} className="muted">Ninguém com esse nome no clube.</p>}
    </div>
  );
}
