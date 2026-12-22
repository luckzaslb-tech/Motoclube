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
    /** null: rolê entre amigos, sem clube. */
    clubId: z.string().min(1).nullable(),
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
  nickname: z.string().trim().max(30).nullable().optional().transform((s) => s || null),
  style: z.enum(['trail', 'bigtrail', 'naked', 'esportiva', 'custom', 'touring', 'scooter']).nullable().optional().transform((s) => s ?? null),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullable().optional().transform((s) => s ?? null),
  year: z.number().int().min(1900).max(2100).nullable(),
  odometerKm: z.number().int().min(0).max(2_000_000).nullable(),
  photoUrl: z.string().nullable(),
  plan: z
    .partialRecord(
      z.enum(['oleo', 'corrente', 'relacao', 'pneus', 'freio', 'revisao']),
      z.object({ km: z.number().int().min(100).max(200_000).nullable(), months: z.number().int().min(1).max(120).nullable() })
    )
    .nullable()
    .optional()
    .transform((p) => p ?? null)
});
export type MotoInput = z.input<typeof motoInput>;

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

/** Conta do rolê. O total é a soma das partes; quem salva é quem pagou. */
export const billInput = z.object({
  rideId: z.string().min(1),
  title: z.string().trim().min(2, 'Do que foi a conta?').max(40, 'Nome longo demais'),
  pixKey: z.string().trim().max(77, 'Chave Pix longa demais').nullable(),
  shares: z
    .array(z.object({ userId: z.string().min(1), people: z.number().int().min(1).max(20), amountCents: cents }))
    .min(1, 'Escolha quem divide a conta')
    .max(200)
    .refine((s) => new Set(s.map((x) => x.userId)).size === s.length, 'Tem gente repetida na conta')
});
export type BillInput = z.input<typeof billInput>;

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida');
const maintItem = z.enum(['oleo', 'corrente', 'relacao', 'pneus', 'freio', 'revisao']);

export const entryInput = z
  .object({
    id: z.string().nullable(),
    motoId: z.string().min(1),
    kind: z.enum(['abastecimento', 'manutencao', 'gasto']),
    date: ymd,
    odometerKm: z.number().int().min(0).max(2_000_000).nullable(),
    costCents: z.number().int().min(0).max(100_000_000).nullable(),
    liters: z.number().min(0.1).max(100).nullable(),
    fullTank: z.boolean(),
    items: z.array(maintItem).max(6),
    note: z.string().trim().max(200).nullable().transform((s) => s || null)
  })
  .superRefine((v, ctx) => {
    if (v.kind === 'abastecimento' && v.liters == null) ctx.addIssue({ code: 'custom', message: 'Quantos litros?', path: ['liters'] });
    if (v.kind === 'manutencao' && v.items.length === 0 && !v.note) ctx.addIssue({ code: 'custom', message: 'Marque o que foi feito', path: ['items'] });
    if (v.kind === 'gasto' && !v.note) ctx.addIssue({ code: 'custom', message: 'Com o que foi o gasto?', path: ['note'] });
  });
export type EntryInput = z.input<typeof entryInput>;

export const docInput = z
  .object({
    id: z.string().nullable(),
    motoId: z.string().nullable(),
    kind: z.enum(['ipva', 'licenciamento', 'seguro', 'cnh', 'outro']),
    title: z.string().trim().max(40).nullable().transform((s) => s || null),
    dueDate: ymd,
    note: z.string().trim().max(200).nullable().transform((s) => s || null)
  })
  .superRefine((v, ctx) => {
    if (v.kind === 'outro' && !v.title) ctx.addIssue({ code: 'custom', message: 'Dê um nome para o documento', path: ['title'] });
  });
export type DocInput = z.input<typeof docInput>;

export const commuteInput = z.object({
  id: z.string().nullable(),
  motoId: z.string().min(1, 'Escolha a moto'),
  name: z.string().trim().min(1, 'Dê um nome ao trajeto').max(40),
  kmPerDay: z.number().int('Use km inteiros').min(1, 'Quantos km por dia?').max(2000),
  days: z.array(z.number().int().min(0).max(6)).max(7),
  remindAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida'),
  active: z.boolean(),
  stops: z
    .array(z.object({ name: z.string().trim().min(1, 'Dê um nome ao lugar').max(80), lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }))
    .max(8, 'São no máximo 8 lugares')
    .refine((s) => s.length !== 1, 'Escolha a saída e a chegada')
    .default([]),
  roundTrip: z.boolean().default(true),
  departAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida').nullable().default(null),
  minutes: z.number().int().min(0).max(6000).nullable().default(null)
});
export type CommuteInput = z.input<typeof commuteInput>;
export const inviteCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{4,8}$/, 'Código de 4 a 8 letras ou números');

/** Telefone brasileiro: 10 ou 11 dígitos com DDD (aceita +55, espaços, traços e parênteses). */
export const phoneDigits = (text: string): string | null => {
  let d = text.replace(/\D/g, '');
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
  return d.length === 10 || d.length === 11 ? d : null;
};

const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((s) => s || null);

export const medicalCardInput = z
  .object({
    bloodType: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']).nullish().transform((v) => v ?? null),
    health: optText(300),
    emergencyName: optText(60),
    emergencyPhone: z
      .string()
      .trim()
      .nullish()
      .transform((v, ctx) => {
        if (!v) return null;
        const d = phoneDigits(v);
        if (!d) {
          ctx.addIssue({ code: 'custom', message: 'Telefone com DDD, ex.: (24) 99999-1234' });
          return z.NEVER;
        }
        return d;
      }),
    birthDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida')
      .nullish()
      .transform((v) => v || null),
    healthPlan: optText(60)
  })
  .superRefine((v, ctx) => {
    if (v.emergencyPhone && !v.emergencyName) ctx.addIssue({ code: 'custom', message: 'De quem é o telefone de emergência?', path: ['emergencyName'] });
  });
export type MedicalCardInput = z.input<typeof medicalCardInput>;
