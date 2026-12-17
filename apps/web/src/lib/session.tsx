import type { Club, Membership, Session } from '@role/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from './api';
import { clearOfflineData, offlineCopy } from './offline';

interface SessionState {
  ready: boolean;
  session: Session | null;
  memberships: Array<Membership & { club: Club }>;
  /** Clube ativo do membro (o primeiro em que está ativo). */
  club: (Membership & { club: Club }) | null;
  pending: (Membership & { club: Club }) | null;
  isDirector: boolean;
  setClubId: (id: string) => void;
}

const Ctx = createContext<SessionState | null>(null);
const CLUB_KEY = 'role.clube';

export function SessionProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [clubId, setClubIdState] = useState<string | null>(() => localStorage.getItem(CLUB_KEY));

  useEffect(() => {
    let alive = true;
    api.getSession().then((s) => {
      if (!alive) return;
      setSession(s);
      setReady(true);
    });
    const off = api.onSessionChange((s) => {
      if (!s) clearOfflineData();
      setSession(s);
      setReady(true);
      qc.invalidateQueries();
    });
    return () => {
      alive = false;
      off();
    };
  }, [qc]);

  const memberships = useQuery({
    queryKey: ['memberships', session?.userId],
    queryFn: () => offlineCopy(`memberships.${session?.userId}`, () => api.myMemberships()),
    enabled: !!session
  });

  const value = useMemo<SessionState>(() => {
    const list = memberships.data ?? [];
    const active = list.filter((m) => m.status === 'ativo');
    const club = active.find((m) => m.clubId === clubId) ?? active[0] ?? null;
    return {
      ready: ready && (!session || memberships.isFetched),
      session,
      memberships: list,
      club,
      pending: list.find((m) => m.status === 'pendente') ?? null,
      isDirector: !!club && club.role !== 'membro',
      setClubId: (id) => {
        localStorage.setItem(CLUB_KEY, id);
        setClubIdState(id);
      }
    };
  }, [ready, session, memberships.data, memberships.isFetched, clubId]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error('SessionProvider ausente');
  return v;
}

/** Para telas dentro do clube: garante que existe um clube ativo. */
export function useClub() {
  const s = useSession();
  if (!s.club || !s.session) throw new Error('Sem clube ativo');
  return { ...s, club: s.club, session: s.session, clubId: s.club.clubId, me: s.session.userId };
}

/**
 * Para telas pessoais (garagem, perfil): basta ter conta. Quem ainda não
 * entrou em nenhum clube usa o app assim; clubId fica null.
 */
export function useMe() {
  const s = useSession();
  if (!s.session) throw new Error('Sem conta');
  return { ...s, session: s.session, me: s.session.userId, clubId: s.club?.clubId ?? null };
}
