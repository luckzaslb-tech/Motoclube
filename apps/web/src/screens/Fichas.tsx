import { birthdaysIn, cardComplete, fmt } from '@role/core';
import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { CardRow } from '../components/RideCards';
import { Avatar, BackLink, ErrorNote, NavBar, Segmented, Skeleton } from '../components/ui';
import { useClubCards } from '../lib/queries';
import { useClub } from '../lib/session';

/** Diretoria: fichas de emergência de todos os membros, CNH vencida e aniversariantes. */
export function Fichas() {
  const { club, clubId, isDirector } = useClub();
  const q = useClubCards(clubId);
  const [filter, setFilter] = useState<'todos' | 'faltando' | 'cnh'>('todos');
  const [search, setSearch] = useState('');
  if (!isDirector) return <Navigate to="/clube" replace />;

  const all = q.data ?? [];
  const today = new Date();
  const cnhBad = (due: string | null) => !!due && Date.parse(`${due}T23:59:59`) - today.getTime() < 30 * 86_400_000;
  const filled = all.filter((m) => cardComplete(m.card)).length;
  const cnhCount = all.filter((m) => cnhBad(m.cnhDue)).length;
  const list = all
    .filter((m) => (filter === 'faltando' ? !cardComplete(m.card) : filter === 'cnh' ? cnhBad(m.cnhDue) : true))
    .filter((m) => !search.trim() || m.name.toLowerCase().includes(search.trim().toLowerCase()));
  const birthdays = birthdaysIn(
    all.map((m) => ({ ...m, birthDate: m.card?.birthDate ?? null })),
    today.getMonth()
  );

  return (
    <div className="page no-tabs">
      <NavBar title="Fichas" left={<BackLink to="/painel" label="Painel" />} />
      <h1 className="large-title">Fichas dos membros</h1>
      <p className="large-sub">{club.club.name}</p>

      <div className="pad stack gap-12">
        {q.isLoading && <Skeleton hero={false} rows={4} />}
        <ErrorNote error={q.error} />
        {q.isSuccess && (
          <>
            <div className="stats two">
              <div className="stat">
                <span className="k">Fichas completas</span>
                <span className="v">
                  {filled}
                  <small> de {all.length}</small>
                </span>
              </div>
              <div className="stat">
                <span className="k">CNH vencendo</span>
                <span className="v" style={{ color: cnhCount ? 'var(--red)' : undefined }}>{cnhCount}</span>
              </div>
            </div>

            {birthdays.length > 0 && (
              <section aria-label="Aniversariantes do mês" className="card r16 p16 stack" style={{ gap: 10 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                  <Icon name="star" size={18} color="var(--maybe)" />
                  Aniversariantes de {fmt.monthName(today.getMonth())}
                </span>
                {birthdays.map((m) => (
                  <span key={m.userId} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 15 }}>
                    <Avatar name={m.name} url={m.avatarUrl} size={28} />
                    <span className="grow">{m.name}</span>
                    <span className="muted">dia {Number(m.birthDate?.slice(8))}</span>
                  </span>
                ))}
              </section>
            )}

            <Segmented
              label="Filtrar fichas"
              value={filter}
              onChange={setFilter}
              options={[
                ['todos', 'Todos'],
                ['faltando', `Incompletas · ${all.length - filled}`],
                ['cnh', 'CNH']
              ]}
            />
            <label className="search">
              <Icon name="search" size={16} />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar membro" aria-label="Buscar membro" />
            </label>
            <div className="card r16">
              {list.map((m, i) => (
                <CardRow key={m.userId} m={m} sep={i > 0} />
              ))}
              {list.length === 0 && <p className="muted" style={{ padding: 16, margin: 0, fontSize: 15 }}>Ninguém aqui.</p>}
            </div>
            <p className="footnote" style={{ margin: '0 16px' }}>
              Cada membro preenche a própria ficha em Perfil → Ficha de emergência. A validade da CNH vem da garagem de cada um. Só presidente e diretores veem esta lista.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
