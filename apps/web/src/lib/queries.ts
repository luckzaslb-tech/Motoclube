import type { Member, RsvpStatus } from '@role/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';

export const useMembers = (clubId: string, status: 'ativo' | 'pendente' = 'ativo') =>
  useQuery({ queryKey: ['members', clubId, status], queryFn: () => api.listMembers(clubId, status) });

/** Mapa userId → membro, para mostrar nome e foto em qualquer lugar. */
export const useMemberMap = (clubId: string) => {
  const q = useMembers(clubId);
  const map = new Map<string, Member>((q.data ?? []).map((m) => [m.userId, m]));
  return { ...q, map };
};

export const useRides = (clubId: string) => useQuery({ queryKey: ['rides', clubId], queryFn: () => api.listRides(clubId) });

export const useRide = (rideId: string) => useQuery({ queryKey: ['ride', rideId], queryFn: () => api.getRide(rideId) });

export const usePosts = (clubId: string) => useQuery({ queryKey: ['posts', clubId], queryFn: () => api.listPosts(clubId) });

export const useKmCredits = (clubId: string) =>
  useQuery({ queryKey: ['km', clubId], queryFn: () => api.kmCredits(clubId) });

export const useProfile = (userId: string) => useQuery({ queryKey: ['profile', userId], queryFn: () => api.getProfile(userId) });

export const useMotos = (userId: string) => useQuery({ queryKey: ['motos', userId], queryFn: () => api.listMotos(userId) });

export const useDues = (clubId: string, month?: string) =>
  useQuery({ queryKey: ['dues', clubId, month ?? 'todos'], queryFn: () => api.listDues(clubId, month) });

export const useCash = (clubId: string) => useQuery({ queryKey: ['cash', clubId], queryFn: () => api.listCash(clubId) });

export const useCashSummary = (clubId: string) => useQuery({ queryKey: ['cash-summary', clubId], queryFn: () => api.cashSummary(clubId) });

export const useRsvp = (rideId: string, clubId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (status: RsvpStatus) => api.setRsvp(rideId, status),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ride', rideId] });
      qc.invalidateQueries({ queryKey: ['rides', clubId] });
    }
  });
};
