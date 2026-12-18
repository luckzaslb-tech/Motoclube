import { careAlerts, pendingCommutes, type Member, type RsvpStatus } from '@role/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from './api';
import { offlineCopy } from './offline';

export const useMembers = (clubId: string, status: 'ativo' | 'pendente' = 'ativo', enabled = true) =>
  useQuery({ queryKey: ['members', clubId, status], queryFn: () => offlineCopy(`members.${clubId}.${status}`, () => api.listMembers(clubId, status)), enabled: enabled && !!clubId });

/** Mapa userId → membro, para mostrar nome e foto em qualquer lugar. */
export const useMemberMap = (clubId: string, enabled = true) => {
  const q = useMembers(clubId, 'ativo', enabled);
  const map = new Map<string, Member>((q.data ?? []).map((m) => [m.userId, m]));
  return { ...q, map };
};

export const useRides = (clubId: string | null) =>
  useQuery({ queryKey: ['rides', clubId], queryFn: () => offlineCopy(`rides.${clubId}`, () => api.listRides(clubId!)), enabled: !!clubId });

export const useRide = (rideId: string) => useQuery({ queryKey: ['ride', rideId], queryFn: () => offlineCopy(`ride.${rideId}`, () => api.getRide(rideId)) });

export const usePosts = (clubId: string) => useQuery({ queryKey: ['posts', clubId], queryFn: () => api.listPosts(clubId) });

export const useKmCredits = (clubId: string | null) =>
  useQuery({ queryKey: ['km', clubId], queryFn: () => api.kmCredits(clubId!), enabled: !!clubId });

export const useProfile = (userId: string) => useQuery({ queryKey: ['profile', userId], queryFn: () => api.getProfile(userId) });

export const useMotos = (userId: string) => useQuery({ queryKey: ['motos', userId], queryFn: () => api.listMotos(userId) });

export const useDues = (clubId: string, month?: string) =>
  useQuery({ queryKey: ['dues', clubId, month ?? 'todos'], queryFn: () => api.listDues(clubId, month) });

export const useCash = (clubId: string) => useQuery({ queryKey: ['cash', clubId], queryFn: () => api.listCash(clubId) });

export const useCashSummary = (clubId: string) => useQuery({ queryKey: ['cash-summary', clubId], queryFn: () => api.cashSummary(clubId) });
/** Diário e documentos são sempre do próprio piloto; a chave leva o id para trocar de conta no demo. */
export const useEntries = (me: string) => useQuery({ queryKey: ['entries', me], queryFn: () => api.listEntries() });
export const useDocs = (me: string) => useQuery({ queryKey: ['docs', me], queryFn: () => api.listDocs() });

/** Quantas coisas da garagem pedem atenção. Vai como bolinha na aba. */
export const useCommutes = (me: string) => useQuery({ queryKey: ['commutes', me], queryFn: () => api.listCommutes() });
export const useCommuteLogs = (me: string) => useQuery({ queryKey: ['commuteLogs', me], queryFn: () => api.listCommuteLogs() });

/** Dias de trajeto fixo esperando "fez ou não fez". Recalcula a cada minuto, por causa da hora do lembrete. */
export const usePendingCommutes = (me: string) => {
  const commutes = useCommutes(me);
  const logs = useCommuteLogs(me);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  return pendingCommutes(commutes.data ?? [], logs.data ?? [], now);
};

/** Responder um dia de trajeto: atualiza respostas e o odômetro das motos. */
export const useAnswerCommute = (me: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { commuteId: string; date: string; done: boolean }) => api.answerCommute(v.commuteId, v.date, v.done),
    onSettled: () =>
      Promise.all([qc.invalidateQueries({ queryKey: ['commuteLogs', me] }), qc.invalidateQueries({ queryKey: ['motos', me] })])
  });
};

export const useCareAlerts = (me: string) => {
  const motos = useMotos(me);
  const entries = useEntries(me);
  const docs = useDocs(me);
  const pending = usePendingCommutes(me);
  return careAlerts(motos.data ?? [], entries.data ?? [], docs.data ?? []) + pending.length;
};

/** Depois de mexer na garagem: motos (odômetro), diário, documentos e membros (moto principal). */
export const useRefreshGarage = (me: string, clubId?: string | null) => {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['motos', me] }),
      qc.invalidateQueries({ queryKey: ['entries', me] }),
      qc.invalidateQueries({ queryKey: ['docs', me] }),
      qc.invalidateQueries({ queryKey: ['commutes', me] }),
      qc.invalidateQueries({ queryKey: ['commuteLogs', me] }),
      clubId ? qc.invalidateQueries({ queryKey: ['members', clubId] }) : Promise.resolve()
    ]);
};

export const useRsvp = (rideId: string, clubId: string | null) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (status: RsvpStatus) => api.setRsvp(rideId, status),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ride', rideId] });
      qc.invalidateQueries({ queryKey: clubId ? ['rides', clubId] : ['friend-rides'] });
    }
  });
};

/* ------------------------------ Rolê entre amigos ------------------------------ */

export const useFriendRides = (me: string) =>
  useQuery({ queryKey: ['friend-rides', me], queryFn: () => offlineCopy(`friend-rides.${me}`, () => api.listFriendRides()) });

/** Quem está num rolê sem clube, no formato de membro (para reaproveitar as listas). */
export const useRidePeople = (rideId: string, enabled: boolean) => {
  const q = useQuery({
    queryKey: ['ride-people', rideId],
    queryFn: () => offlineCopy(`ride-people.${rideId}`, () => api.listRidePeople(rideId)),
    enabled
  });
  const list = (q.data ?? []).map((profile) => ({ userId: profile.id, profile }));
  return { ...q, list, map: new Map(list.map((m) => [m.userId, m])) };
};

/* ------------------------------ Ficha e carteirinha ------------------------------ */

export const useMedicalCard = (me: string) =>
  useQuery({ queryKey: ['medical-card', me], queryFn: () => offlineCopy(`medical-card.${me}`, () => api.getMedicalCard()) });

export const useClubCards = (clubId: string) => useQuery({ queryKey: ['club-cards', clubId], queryFn: () => api.clubMedicalCards(clubId) });

export const useRideCards = (rideId: string, enabled: boolean) =>
  useQuery({ queryKey: ['ride-cards', rideId], queryFn: () => offlineCopy(`ride-cards.${rideId}`, () => api.rideMedicalCards(rideId)), enabled });
