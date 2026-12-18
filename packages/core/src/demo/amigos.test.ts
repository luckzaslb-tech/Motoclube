import { describe, expect, it } from 'vitest';
import type { RideInput } from '../schemas';
import { DemoApi, memoryStore } from './demoApi';

const now = new Date('2026-12-15T10:00:00');
const make = () => new DemoApi(memoryStore(), { now: () => now });

const friendRide = (title = 'Rolê da turma'): RideInput => ({
  clubId: null,
  title,
  date: '2026-12-27',
  days: 1,
  coverUrl: null,
  note: null,
  roadType: 'asfalto',
  checkinsEnabled: true,
  familyLinkEnabled: true,
  stops: [
    { kind: 'saida', name: 'Posto da Serra, Petrópolis', km: 0, time: '8:00', stayMin: null, photoUrl: null },
    { kind: 'chegada', name: 'Itaipava', km: 30, time: '9:00', stayMin: null, photoUrl: null }
  ]
});

describe('rolê entre amigos', () => {
  it('quem não tem clube cria, chama pelo link e o amigo entra', async () => {
    const api = make();
    await api.signInWithEmail('ana@exemplo.com');
    const ride = await api.createRide(friendRide());
    expect(ride.clubId).toBeNull();
    expect(ride.inviteToken).toBeTruthy();

    await api.signInWithEmail('beto@exemplo.com');
    // Sem o link, o rolê não aparece.
    expect(await api.getRide(ride.id)).toBeNull();
    expect(await api.listFriendRides()).toEqual([]);

    const preview = await api.friendRidePreview(ride.inviteToken!);
    expect(preview).toMatchObject({ title: 'Rolê da turma', route: 'Petrópolis a Itaipava', km: 30, going: 1, organizer: { firstName: 'ana' } });

    expect(await api.joinFriendRide(ride.inviteToken!)).toBe(ride.id);
    const seen = await api.getRide(ride.id);
    expect(seen?.rsvps.map((r) => [r.userId, r.status])).toEqual([
      ['anaexemplocom', 'vou'],
      ['betoexemplocom', 'vou']
    ]);
    expect((await api.listRidePeople(ride.id)).map((p) => p.id).sort()).toEqual(['anaexemplocom', 'betoexemplocom']);
    // Entrar de novo não duplica.
    await api.joinFriendRide(ride.inviteToken!);
    expect((await api.getRide(ride.id))?.rsvps).toHaveLength(2);
  });

  it('só quem organizou edita e cancela; ninguém publica no feed', async () => {
    const api = make();
    await api.signInWithEmail('ana@exemplo.com');
    const ride = await api.createRide(friendRide());
    await api.signInWithEmail('beto@exemplo.com');
    await api.joinFriendRide(ride.inviteToken!);
    await expect(api.cancelRide(ride.id)).rejects.toThrow('Só quem organizou');
    await expect(api.rideMedicalCards(ride.id)).rejects.toThrow('Só quem organizou');

    await api.signInWithEmail('ana@exemplo.com');
    const posts = api.snapshot.posts.length;
    await api.cancelRide(ride.id, 'Chuva');
    expect(api.snapshot.posts.length).toBe(posts);
    await api.signInWithEmail('carla@exemplo.com');
    await expect(api.joinFriendRide(ride.inviteToken!)).rejects.toThrow('cancelado');
  });

  it('não entra no ranking do clube e não aparece na lista do clube', async () => {
    const api = make();
    api.signInAs('juliana');
    const turma = (await api.listFriendRides()).map((r) => r.id);
    expect(turma).toEqual(['turma-lumiar']);
    expect((await api.listRides('lobos')).some((r) => r.id === 'turma-lumiar')).toBe(false);
  });

  it('o link da família funciona sem clube', async () => {
    const api = make();
    api.signInAs('juliana');
    const token = await api.familyLink('turma-lumiar');
    expect((await api.familyView(token))?.clubName).toBe('Rolê entre amigos');
  });

  it('a Beatriz, que ainda espera aprovação no clube, já vê o rolê da turma', async () => {
    const api = make();
    api.signInAs('bia');
    expect((await api.listFriendRides()).map((r) => r.id)).toEqual(['turma-lumiar']);
    await api.setRsvp('turma-lumiar', 'talvez');
    expect((await api.getRide('turma-lumiar'))?.rsvps.find((r) => r.userId === 'bia')?.status).toBe('talvez');
  });
});

describe('ficha de emergência e carteirinha', () => {
  it('cada um salva a própria ficha', async () => {
    const api = make();
    await api.signInWithEmail('ana@exemplo.com');
    expect(await api.getMedicalCard()).toBeNull();
    const card = await api.saveMedicalCard({ bloodType: 'AB-', emergencyName: 'Mãe', emergencyPhone: '(24) 98888-7777' });
    expect(card).toMatchObject({ bloodType: 'AB-', emergencyPhone: '24988887777' });
    expect((await api.getMedicalCard())?.bloodType).toBe('AB-');
  });

  it('só a diretoria vê as fichas do clube, com a CNH da garagem', async () => {
    const api = make();
    api.signInAs('juliana');
    await expect(api.clubMedicalCards('lobos')).rejects.toThrow('diretores');
    api.signInAs('marcos');
    const cards = await api.clubMedicalCards('lobos');
    expect(cards).toHaveLength(22);
    expect(cards.find((c) => c.userId === 'rafael')).toMatchObject({ card: { bloodType: 'A+' }, cnhDue: expect.any(String) });
    expect(cards.find((c) => c.userId === 'luiz')?.card).toBeNull();
  });

  it('quem organiza vê as fichas de quem vai no rolê', async () => {
    const api = make();
    api.signInAs('juliana');
    const cards = await api.rideMedicalCards('turma-lumiar');
    expect(cards.map((c) => c.userId).sort()).toEqual(['bia', 'juliana', 'tiago']);
    // Diretor vê as do rolê do clube.
    api.signInAs('rafael');
    expect((await api.rideMedicalCards('estrada-real')).length).toBe(14);
  });

  it('o QR da carteirinha confere quem é do clube', async () => {
    const api = make();
    api.signInAs('juliana');
    const token = await api.memberCardToken('lobos');
    expect(await api.memberCardToken('lobos')).toBe(token);
    await api.signOut();
    expect(await api.checkMemberCard(token)).toMatchObject({ firstName: 'Juliana', clubName: 'Lobos da Serra MC', role: 'membro', active: true });
    expect(await api.checkMemberCard('nada')).toBeNull();

    // Saiu do clube: o QR mostra que não é mais membro.
    api.signInAs('juliana');
    await api.leaveClub('lobos');
    expect((await api.checkMemberCard(token))?.active).toBe(false);
  });

  it('quem não é membro ativo não tem carteirinha', async () => {
    const api = make();
    api.signInAs('bia');
    await expect(api.memberCardToken('lobos')).rejects.toThrow('Só membros');
  });

  it('o clube guarda desde quando cobra mensalidade', async () => {
    const api = make();
    await api.signInWithEmail('ana@exemplo.com');
    const id = await api.createClub({ name: 'Turma do Asfalto', city: null, code: 'ASFA1' });
    const c = await api.updateDues(id, { amountCents: 3000, dueDay: 5, pixKey: null });
    expect(c.dues.since).toBe('2026-12');
  });
});
