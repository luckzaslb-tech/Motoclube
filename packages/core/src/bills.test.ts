import { describe, expect, it } from 'vitest';
import { billStatus, billTask, normalizePix, pixCode, pixKindOf, pixText, splitBill, splitCents } from './bills';
import { DemoApi, memoryStore } from './demo/demoApi';

const part = (userId: string, people = 1, fixedCents: number | null = null) => ({ userId, people, fixedCents });

describe('divisão', () => {
  it('não perde centavo e respeita o peso', () => {
    expect(splitCents(10000, [1, 1, 1])).toEqual([3334, 3333, 3333]);
    expect(splitCents(84000, [1, 2, 1])).toEqual([21000, 42000, 21000]);
    expect(splitCents(5, [0, 1, 1])).toEqual([0, 3, 2]);
    expect(splitCents(500, [])).toEqual([]);
  });
  it('pelo total: quem tem valor à parte sai da divisão', () => {
    const r = splitBill('total', 30000, [part('a'), part('b', 2), part('c', 1, 6000)]);
    expect(r.shares.map((s) => s.amountCents)).toEqual([8000, 16000, 6000]);
    expect(r).toMatchObject({ totalCents: 30000, eachCents: 8000, diffCents: 0 });
  });
  it('por pessoa: R$ 70 cada, casal paga 140', () => {
    const r = splitBill('cada', 7000, [part('a'), part('b', 2)]);
    expect(r).toMatchObject({ totalCents: 21000, eachCents: 7000 });
    expect(r.shares[1]?.amountCents).toBe(14000);
  });
  it('avisa quando os valores à parte não fecham com o total', () => {
    expect(splitBill('total', 10000, [part('a', 1, 12000), part('b')]).diffCents).toBe(-2000);
    expect(splitBill('total', 10000, [part('a', 1, 4000), part('b', 1, 5000)]).diffCents).toBe(1000);
    expect(splitBill('total', 9000, [part('a', 1, 4000), part('b', 1, 5000)]).diffCents).toBe(0);
  });
});

describe('Pix', () => {
  it('gera o mesmo código do exemplo do manual do Banco Central', () => {
    expect(pixCode({ key: '123e4567-e12b-12d1-a456-426655440000', name: 'Fulano de Tal', city: 'BRASILIA' })).toBe(
      '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D'
    );
  });
  it('põe o valor e tira acento do nome', () => {
    const c = pixCode({ key: '+5524999991234', name: 'João Conceição', city: 'Petrópolis, RJ', amountCents: 7000 });
    expect(c).toContain('6010Petropolis62');
    expect(c).toContain('540570.00');
    expect(c).toContain('5914Joao Conceicao6010Petropolis');
  });
  it('valida e arruma cada tipo de chave', () => {
    expect(normalizePix('celular', '(24) 99999-1234')).toBe('+5524999991234');
    expect(normalizePix('celular', '+55 24 99999-1234')).toBe('+5524999991234');
    expect(normalizePix('celular', '2433331234')).toBeNull();
    expect(normalizePix('cpf', '529.982.247-25')).toBe('52998224725');
    expect(normalizePix('cpf', '529.982.247-26')).toBeNull();
    expect(normalizePix('cpf', '11.222.333/0001-81')).toBe('11222333000181');
    expect(normalizePix('email', ' Rafa@Email.com ')).toBe('rafa@email.com');
    expect(normalizePix('aleatoria', 'abc')).toBeNull();
    expect(pixText('+5524999991234')).toBe('(24) 99999-1234');
    expect(pixKindOf('52998224725')).toBe('cpf');
  });
});

describe('conta no rolê (demo)', () => {
  let now = new Date('2026-12-15T10:00:00');
  const make = () => {
    now = new Date('2026-12-15T10:00:00');
    return new DemoApi(memoryStore(), { now: () => now });
  };
  const input = (ids: string[]) => ({ rideId: 'serra-orgaos', title: 'Pedágio', pixKey: 'rafael@email.com', shares: ids.map((userId) => ({ userId, people: 1, amountCents: 1000 })) });

  it('do rateio à confirmação', async () => {
    const api = make();
    api.signInAs('rafael');
    const b = await api.createBill(input(['rafael', 'juliana', 'tiago']));
    expect(b.totalCents).toBe(3000);
    expect(billStatus(b)).toMatchObject({ paid: 0, openCents: 2000, done: false });
    api.signInAs('juliana');
    const find = async () => (await api.listBills('serra-orgaos')).find((x) => x.id === b.id)!;
    expect(billTask(await find(), 'juliana')).toBe('pagar');
    await api.informBillPaid(b.id, true);
    expect(billTask(await find(), 'juliana')).toBeNull();
    await expect(api.setBillPaid(b.id, 'juliana', true)).rejects.toThrow('Só quem pagou');
    api.signInAs('rafael');
    expect(billTask(await find(), 'rafael')).toBe('confirmar');
    await api.setBillPaid(b.id, 'juliana', true);
    await api.setBillPaid(b.id, 'tiago', true);
    expect(billStatus(await find())).toMatchObject({ paid: 2, openCents: 0, done: true });
    // Confirmado não volta atrás por quem deve.
    api.signInAs('juliana');
    await api.informBillPaid(b.id, false);
    expect((await find()).shares.find((s) => s.userId === 'juliana')?.status).toBe('confirmado');
  });

  it('quem não está na conta não vê, nem a diretoria', async () => {
    const api = make();
    api.signInAs('rafael');
    const b = await api.createBill(input(['rafael', 'juliana']));
    api.signInAs('marcos');
    expect((await api.listBills()).some((x) => x.id === b.id)).toBe(false);
    await expect(api.informBillPaid(b.id, true)).rejects.toThrow('não encontrada');
    await expect(api.deleteBill(b.id)).rejects.toThrow('não encontrada');
  });

  it('recusa gente de fora do rolê, repetida ou conta só comigo', async () => {
    const api = make();
    api.signInAs('rafael');
    await expect(api.createBill(input(['rafael', 'bia']))).rejects.toThrow('não é deste rolê');
    await expect(api.createBill(input(['rafael']))).rejects.toThrow('mais uma pessoa');
    await expect(api.createBill(input(['juliana', 'juliana']))).rejects.toThrow();
  });

  it('lembra só quem falta, uma vez a cada 12 h', async () => {
    const api = make();
    api.signInAs('rafael');
    const b = await api.createBill(input(['rafael', 'juliana', 'tiago']));
    await api.setBillPaid(b.id, 'tiago', true);
    expect(await api.remindBill(b.id)).toBe(1);
    await expect(api.remindBill(b.id)).rejects.toThrow('já lembrou');
    now = new Date('2026-12-16T10:00:00');
    expect(await api.remindBill(b.id)).toBe(1);
  });
});
