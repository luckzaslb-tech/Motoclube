import { z } from 'zod';

const hhmm = z.string().regex(/^([01]?\d|2[0-3]):[0-5]\d$/, 'Horário no formato 7:00');

export const stopInput = z.object({
  /** Ao editar: a parada que já existe (mantém os check-ins). */
  id: z.string().nullish(),
  kind: z.enum(['saida', 'parada', 'chegada']),
  name: z.string().trim().min(2, 'Dê um nome para a parada').max(80),
  km: z.number().int().min(0).max(5000),
  time: hhmm,
  stayMin: z.number().int().min(0).max(24 * 60).nullable(),
  photoUrl: z.string().nullable(),
  lat: z.number().min(-90).max(90).nullish(),
  lon: z.number().min(-180).max(180).nullish()
});
export type StopInput = z.infer<typeof stopInput>;

export const rideInput = z
  .object({
    clubId: z.string().min(1),
    title: z.string().trim().min(2, 'Dê um nome para o rolê').max(60),
    /** YYYY-MM-DD */
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    /** Dias de duração: 1 = bate e volta. */
    days: z.number().int().min(1).max(15),
    coverUrl: z.string().nullable(),
    note: z.string().trim().max(600).nullable(),
    roadType: z.enum(['asfalto', 'terra', 'misto']),
    checkinsEnabled: z.boolean(),
    familyLinkEnabled: z.boolean(),
    stops: z.array(stopInput).min(2)
  })
  .superRefine((v, ctx) => {
    const first = v.stops[0];
    const last = v.stops[v.stops.length - 1];
    if (first?.kind !== 'saida' || last?.kind !== 'chegada') {
      ctx.addIssue({ code: 'custom', message: 'O roteiro precisa de saída e chegada', path: ['stops'] });
    }
    for (let i = 1; i < v.stops.length; i++) {
      if ((v.stops[i]?.km ?? 0) < (v.stops[i - 1]?.km ?? 0)) {
        ctx.addIssue({ code: 'custom', message: 'A quilometragem das paradas tem que crescer', path: ['stops', i, 'km'] });
      }
    }
  });
export type RideInput = z.infer<typeof rideInput>;

export const postInput = z
  .object({
    clubId: z.string().min(1),
    rideId: z.string().nullable(),
    title: z.string().trim().max(80).nullable(),
    text: z.string().trim().max(1000).nullable(),
    place: z.string().trim().max(80).nullable(),
    photos: z.array(z.string()).max(10)
  })
  .refine((v) => v.photos.length > 0 || !!v.text, { message: 'Escreva algo ou adicione uma foto' });
export type PostInput = z.infer<typeof postInput>;

export const profileInput = z.object({
  name: z.string().trim().min(2, 'Seu nome').max(60),
  city: z.string().trim().max(60).nullable(),
  avatarUrl: z.string().nullable()
});
export type ProfileInput = z.infer<typeof profileInput>;

export const motoInput = z.object({
  id: z.string().nullable(),
  model: z.string().trim().min(2, 'Qual é a moto?').max(60),
  year: z.number().int().min(1900).max(2100).nullable(),
  odometerKm: z.number().int().min(0).max(2_000_000).nullable(),
  photoUrl: z.string().nullable()
});
export type MotoInput = z.infer<typeof motoInput>;

const cents = z.number().int().min(1, 'Informe um valor').max(10_000_000, 'Valor alto demais');
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mês inválido');

export const duesSettingsInput = z.object({
  amountCents: cents.nullable(),
  dueDay: z.number().int().min(1).max(28),
  pixKey: z
    .string()
    .trim()
    .max(140, 'Chave Pix longa demais')
    .nullish()
    .transform((v) => v || null)
});
export type DuesSettingsInput = z.input<typeof duesSettingsInput>;

export const cashEntryInput = z.object({
  clubId: z.string().min(1),
  kind: z.enum(['entrada', 'saida']),
  amountCents: cents,
  description: z.string().trim().min(2, 'Descreva o lançamento').max(120, 'Descrição longa demais'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida')
});
export type CashEntryInput = z.input<typeof cashEntryInput>;
export const monthInput = month;

export const inviteCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{4,8}$/, 'Código de 4 a 8 letras ou números');
