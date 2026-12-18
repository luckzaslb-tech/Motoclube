import { describe, expect, it } from 'vitest';
import { ageOn, attendanceReport, birthdaysIn, cardComplete, duesDebts, formatPhone, monthStatement, toCsv } from './reports';
import { medicalCardInput, phoneDigits } from './schemas';
import type { CashEntry, DuesPayment, Ride, RsvpRow } from './types';

const today = new Date('2026-12-15T10:00:00');
const dues = { amountCents: 5000, dueDay: 10, pixKey: null, since: '2026-10' };
const pay = (userId: string, month: string, status: DuesPayment['status'] = 'confirmado', confirmedAt: string | null = `${month}-08T12:00:00`): DuesPayment => ({
  clubId: 'c',
  userId,
  month,
  amountCents: 5000,
  status,
  informedAt: null,
  confirmedAt: status === 'confirmado' ? confirmedAt : null
});

describe('duesDebts', () => {
  it('conta os meses vencidos desde que o clube começou a cobrar', () => {
    const r = duesDebts([{ userId: 'a', joinedAt: '2020-01-01T00:00:00' }], [pay('a', '2026-10')], dues, today);
    // Novembro vencido e dezembro já passou do dia 10.
    expect(r[0]?.overdue).toEqual(['2026-11', '2026-12']);
    expect(r[0]?.owedCents).toBe(10000);
  });

  it('quem entrou depois não deve os meses de antes', () => {
    const r = duesDebts([{ userId: 'b', joinedAt: '2026-12-02T00:00:00' }], [], dues, today);
    expect(r[0]?.overdue).toEqual(['2026-12']);
  });

  it('o mês atual antes do vencimento não conta, e "Já paguei" aparece à parte', () => {
    const early = new Date('2026-12-05T10:00:00');
    const r = duesDebts([{ userId: 'a', joinedAt: '2020-01-01T00:00:00' }], [pay('a', '2026-10'), pay('a', '2026-11', 'informado')], dues, early);
    expect(r[0]?.overdue).toEqual([]);
    expect(r[0]?.informed).toEqual(['2026-11']);
  });

  it('clube sem mensalidade não tem ninguém devendo', () => {
    expect(duesDebts([{ userId: 'a', joinedAt: '2020-01-01' }], [], { ...dues, amountCents: null }, today)).toEqual([]);
  });

  it('põe quem deve mais no topo', () => {
    const r = duesDebts(
      [
        { userId: 'em-dia', joinedAt: '2020-01-01' },
        { userId: 'devendo', joinedAt: '2020-01-01' }
      ],
      ['2026-10', '2026-11', '2026-12'].map((m) => pay('em-dia', m)),
      dues,
      today
    );
    expect(r.map((x) => x.userId)).toEqual(['devendo', 'em-dia']);
  });
});

const ride = (id: string, startsAt: string, rsvps: Array<[string, RsvpRow['status'], boolean | null]>, extra: Partial<Ride> = {}): Ride & { rsvps: RsvpRow[] } => ({
  id,
  clubId: 'c',
  title: id,
  startsAt,
  endsAt: startsAt.replace('T08', 'T18'),
  coverUrl: null,
  createdBy: 'a',
  note: null,
  roadType: 'asfalto',
  checkinsEnabled: true,
  familyLinkEnabled: true,
  closedAt: null,
  stops: [],
  rsvps: rsvps.map(([userId, status, att]) => ({ rideId: id, userId, status, attended: att, updatedAt: startsAt })),
  ...extra
});

describe('attendanceReport', () => {
  const rides = [
    ride('r1', '2026-10-03T08:00:00', [['a', 'vou', null], ['b', 'vou', false]]),
    ride('r2', '2026-11-07T08:00:00', [['a', 'nao', true]]),
    ride('r3', '2026-11-21T08:00:00', [['b', 'vou', null]], { cancelledAt: '2026-11-20T10:00:00', closedAt: '2026-11-20T10:00:00' }),
    ride('futuro', '2026-12-20T08:00:00', [['a', 'vou', null], ['b', 'vou', null]])
  ];
  const members = [
    { userId: 'a', joinedAt: '2020-01-01T00:00:00' },
    { userId: 'b', joinedAt: '2020-01-01T00:00:00' },
    { userId: 'novo', joinedAt: '2026-12-01T00:00:00' }
  ];

  it('conta só rolês que aconteceram, com a presença corrigida', () => {
    const r = attendanceReport(members, rides, new Date('2026-09-01'), today);
    const a = r.find((x) => x.userId === 'a');
    const b = r.find((x) => x.userId === 'b');
    expect(a).toMatchObject({ went: 2, possible: 2, pct: 100, lastRide: '2026-11-07T08:00:00' });
    // b marcou vou em r1 mas o organizador corrigiu; r3 foi cancelado.
    expect(b).toMatchObject({ went: 0, possible: 2, pct: 0 });
  });

  it('quem entrou depois dos rolês fica sem porcentagem, no fim da lista', () => {
    const r = attendanceReport(members, rides, new Date('2026-09-01'), today);
    expect(r.at(-1)).toMatchObject({ userId: 'novo', possible: 0, pct: null });
    expect(r[0]?.userId).toBe('b');
  });

  it('respeita o início do período', () => {
    const r = attendanceReport(members, rides, new Date('2026-11-01'), today);
    expect(r.find((x) => x.userId === 'a')).toMatchObject({ went: 1, possible: 1 });
  });
});

describe('monthStatement', () => {
  const cash: CashEntry[] = [
    { id: '1', clubId: 'c', kind: 'entrada', amountCents: 10000, description: 'Camisetas', date: '2026-11-03', createdBy: null, createdAt: '' },
    { id: '2', clubId: 'c', kind: 'saida', amountCents: 3000, description: 'Patches', date: '2026-12-02', createdBy: null, createdAt: '' },
    { id: '3', clubId: 'c', kind: 'entrada', amountCents: 2000, description: 'Rifa', date: '2026-12-09', createdBy: null, createdAt: '' }
  ];
  const payments = [pay('a', '2026-11'), pay('b', '2026-11', 'confirmado', '2026-12-01T10:00:00'), pay('a', '2026-12'), pay('c', '2026-12', 'informado')];

  it('saldo inicial, movimento e saldo final do mês', () => {
    const s = monthStatement('2026-12', cash, payments);
    expect(s.openingCents).toBe(15000); // camisetas + mensalidade de a em novembro
    expect(s.duesCount).toBe(2); // a (dez) e b (confirmada em dezembro); "informado" não entra
    expect(s.duesCents).toBe(10000);
    expect(s.inCents).toBe(2000);
    expect(s.outCents).toBe(3000);
    expect(s.closingCents).toBe(24000);
    expect(s.lines.map((l) => l.description)).toEqual(['Patches', 'Mensalidades (2)', 'Rifa']);
  });
});

describe('toCsv', () => {
  it('usa ponto e vírgula e protege o que precisa de aspas', () => {
    expect(toCsv([['Nome', 'Valor'], ['Rifa; sorteio', 12.5], ['Disse "oi"', null]])).toBe('Nome;Valor\r\n"Rifa; sorteio";12,5\r\n"Disse ""oi""";');
  });
});

describe('ficha de emergência', () => {
  it('telefone com DDD em qualquer formato', () => {
    expect(phoneDigits('(24) 99999-1234')).toBe('24999991234');
    expect(phoneDigits('+55 24 2222-3333')).toBe('2422223333');
    expect(phoneDigits('9999-1234')).toBeNull();
    expect(formatPhone('24999991234')).toBe('(24) 99999-1234');
  });

  it('valida a ficha e pede o nome de quem atende', () => {
    expect(medicalCardInput.safeParse({ bloodType: 'O+', emergencyPhone: '24 99999-1234' }).success).toBe(false);
    const ok = medicalCardInput.parse({ bloodType: 'O+', emergencyName: 'Ana (esposa)', emergencyPhone: '24 99999-1234', health: '  ' });
    expect(ok).toMatchObject({ emergencyPhone: '24999991234', health: null });
    expect(medicalCardInput.safeParse({ emergencyName: 'Ana', emergencyPhone: '123' }).success).toBe(false);
  });

  it('completa, idade e aniversariantes', () => {
    expect(cardComplete({ bloodType: 'A+', emergencyPhone: '24999991234' })).toBe(true);
    expect(cardComplete({ bloodType: null, emergencyPhone: '24999991234' })).toBe(false);
    expect(ageOn('1990-12-16', today)).toBe(35);
    expect(ageOn('1990-12-15', today)).toBe(36);
    const b = birthdaysIn([{ birthDate: '1980-12-20' }, { birthDate: '1985-01-02' }, { birthDate: '1990-12-03' }, { birthDate: null }], 11);
    expect(b.map((x) => x.birthDate)).toEqual(['1990-12-03', '1980-12-20']);
  });
});
