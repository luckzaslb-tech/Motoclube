import { describe, expect, it } from 'vitest';
import { DemoApi, memoryStore } from './demoApi';

const now = new Date('2026-12-15T10:00:00');
const make = () => new DemoApi(memoryStore(), { now: () => now });

describe('DemoApi', () => {
  it('pede login antes de mexer em dados do clube', async () => {
    await expect(make().listRides('lobos')).rejects.toThrow('Entre na sua conta');
  });

  it('convite mostra a prévia e quem entra fica pendente quando o clube aprova', async () => {
    const api = make();
    const preview = await api.invitePreview('lobos7');
    expect(preview?.club.name).toBe('Lobos da Serra MC');
    expect(preview?.memberCount).toBe(22);
    expect(preview?.nextRide?.title).toBe('Estrada Real');

    await api.signInWithEmail('nova@exemplo.com');
    const res = await api.joinClub('LOBOS7');
    expect(res.status).toBe('pendente');
    await expect(api.listRides('lobos')).rejects.toThrow('Só membros');
  });

  it('diretor aprova e o novo membro passa a ver os rolês', async () => {
    const api = make();
    await api.signInWithEmail('nova@exemplo.com');
    await api.joinClub('LOBOS7');
    api.signInAs('rafael');
    const pending = await api.listMembers('lobos', 'pendente');
    expect(pending.map((m) => m.profile.name)).toContain('André Castro');
    await api.approveMember('lobos', 'novaexemplocom');
    api.signInAs('novaexemplocom');
    expect((await api.listRides('lobos')).length).toBeGreaterThan(4);
  });

  it('membro comum não aprova ninguém', async () => {
    const api = make();
    api.signInAs('juliana');
    await expect(api.approveMember('lobos', 'andre')).rejects.toThrow('diretores');
  });

  it('confirmar presença muda a contagem do rolê', async () => {
    const api = make();
    api.signInAs('rafael');
    const before = (await api.getRide('estrada-real'))!.rsvps.filter((r) => r.status === 'vou').length;
    await api.setRsvp('estrada-real', 'vou');
    const after = (await api.getRide('estrada-real'))!.rsvps.filter((r) => r.status === 'vou').length;
    expect(before).toBe(14);
    expect(after).toBe(15);
  });

  it('criar rolê com paradas: quem cria já vai', async () => {
    const api = make();
    api.signInAs('juliana');
    const ride = await api.createRide({
      clubId: 'lobos',
      title: 'Bate e volta em Vassouras',
      date: '2027-01-10',
      days: 1,
      coverUrl: null,
      note: null,
      roadType: 'asfalto',
      checkinsEnabled: true,
      familyLinkEnabled: true,
      stops: [
        { kind: 'saida', name: 'Petrópolis', km: 0, time: '7:00', stayMin: null, photoUrl: null },
        { kind: 'parada', name: 'Café em Paty', km: 60, time: '8:10', stayMin: 20, photoUrl: null },
        { kind: 'chegada', name: 'Vassouras', km: 110, time: '9:30', stayMin: null, photoUrl: null }
      ]
    });
    const full = await api.getRide(ride.id);
    expect(full?.stops).toHaveLength(3);
    expect(full?.rsvps).toEqual([expect.objectContaining({ userId: 'juliana', status: 'vou' })]);
  });

  it('check-in vira post no feed e aparece para a família', async () => {
    const api = make();
    api.signInAs('rafael');
    await api.setRsvp('estrada-real', 'vou');
    const token = await api.familyLink('estrada-real');
    let view = await api.familyView(token);
    expect(view?.state).toBe('antes');
    expect(view?.rider.firstName).toBe('Rafael');
    expect(view?.companions.count).toBe(14);

    await api.checkin('estrada-real', 'estrada-real-s1');
    const posts = await api.listPosts('lobos');
    expect(posts[0]).toMatchObject({ kind: 'checkin', authorId: 'rafael', place: 'Café em Areal' });
    view = await api.familyView(token);
    expect(view?.state).toBe('na-estrada');
    expect(view?.stops.find((s) => s.id === 'estrada-real-s1')?.checkedAt).not.toBeNull();
  });

  it('km do ano vêm dos rolês concluídos', async () => {
    const api = make();
    api.signInAs('rafael');
    const credits = await api.kmCredits('lobos');
    expect(credits.every((c) => c.km > 0)).toBe(true);
    expect(credits.some((c) => c.rideId === 'estrada-real')).toBe(false);
    expect(credits.some((c) => c.rideId === 'serra-orgaos' && c.userId === 'rafael')).toBe(true);
  });

  it('curtir e comentar', async () => {
    const api = make();
    api.signInAs('rafael');
    await api.toggleLike('p-carla');
    await api.addComment('p-carla', 'Que foto!');
    const post = (await api.listPosts('lobos')).find((p) => p.id === 'p-carla')!;
    expect(post.likedBy).toContain('rafael');
    expect(post.comments.at(-1)?.text).toBe('Que foto!');
    await api.toggleLike('p-carla');
    expect((await api.listPosts('lobos')).find((p) => p.id === 'p-carla')!.likedBy).not.toContain('rafael');
  });
});
