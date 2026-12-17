import { describe, expect, it } from 'vitest';
import { DemoApi, memoryStore } from './demoApi';

const now = new Date('2026-12-15T10:00:00');
const make = () => new DemoApi(memoryStore(), { now: () => now });
const roleOf = async (api: DemoApi, id: string) => (await api.listMembers('lobos')).find((m) => m.userId === id)?.role;

describe('membros do clube', () => {
  it('presidente promove, rebaixa e passa a presidência', async () => {
    const api = make();
    api.signInAs('marcos');
    await api.setMemberRole('lobos', 'juliana', 'diretor');
    expect(await roleOf(api, 'juliana')).toBe('diretor');
    await api.setMemberRole('lobos', 'juliana', 'membro');
    expect(await roleOf(api, 'juliana')).toBe('membro');
    await api.transferPresidency('lobos', 'rafael');
    expect(await roleOf(api, 'rafael')).toBe('presidente');
    expect(await roleOf(api, 'marcos')).toBe('diretor');
    await expect(api.setMemberRole('lobos', 'juliana', 'diretor')).rejects.toThrow('presidente');
  });

  it('diretor não muda cargos nem tira outro diretor, mas tira membro', async () => {
    const api = make();
    api.signInAs('rafael');
    await expect(api.setMemberRole('lobos', 'rafael', 'diretor')).rejects.toThrow('presidente');
    await expect(api.transferPresidency('lobos', 'rafael')).rejects.toThrow('presidente');
    await expect(api.removeMember('lobos', 'marcos')).rejects.toThrow('presidente não pode');
    await api.setRsvp('estrada-real', 'vou');
    api.signInAs('juliana');
    await api.setRsvp('estrada-real', 'vou');
    api.signInAs('rafael');
    await api.removeMember('lobos', 'juliana');
    expect(await roleOf(api, 'juliana')).toBeUndefined();
    const ride = await api.getRide('estrada-real');
    expect(ride?.rsvps.some((r) => r.userId === 'juliana')).toBe(false);
  });

  it('membro sai; presidente só sai depois de passar a presidência', async () => {
    const api = make();
    api.signInAs('juliana');
    await expect(api.removeMember('lobos', 'carla')).rejects.toThrow('diretores');
    await api.leaveClub('lobos');
    expect(await api.myMemberships()).toEqual([]);
    api.signInAs('marcos');
    await expect(api.leaveClub('lobos')).rejects.toThrow('Passe a presidência');
  });

  it('apagar conta: presidente precisa passar a presidência; membro some de tudo', async () => {
    const api = make();
    api.signInAs('marcos');
    await expect(api.deleteAccount()).rejects.toThrow('Passe a presidência');
    api.signInAs('carla');
    await api.deleteAccount();
    expect(await api.getSession()).toBeNull();
    api.signInAs('rafael');
    expect(await roleOf(api, 'carla')).toBeUndefined();
    expect((await api.listPosts('lobos')).some((p) => p.authorId === 'carla')).toBe(false);
  });
});

describe('corrigir o que fez', () => {
  it('editar e apagar post e comentário', async () => {
    const api = make();
    api.signInAs('carla');
    await api.editPost('p-carla', 'Legenda nova');
    let post = (await api.listPosts('lobos')).find((p) => p.id === 'p-carla')!;
    expect(post.text).toBe('Legenda nova');
    expect(post.editedAt).toBeTruthy();
    await api.addComment('p-carla', 'oi');
    const cid = (await api.listPosts('lobos')).find((p) => p.id === 'p-carla')!.comments.at(-1)!.id;
    await api.editComment(cid, 'olá');
    api.signInAs('juliana');
    await expect(api.editPost('p-carla', 'x')).rejects.toThrow('Só quem publicou');
    await expect(api.deleteComment(cid)).rejects.toThrow('Só quem escreveu');
    await expect(api.deletePost('p-carla')).rejects.toThrow('Só quem publicou');
    api.signInAs('rafael');
    await api.deleteComment(cid);
    post = (await api.listPosts('lobos')).find((p) => p.id === 'p-carla')!;
    expect(post.comments.some((c) => c.id === cid)).toBe(false);
    await api.deletePost('p-carla');
    expect((await api.listPosts('lobos')).some((p) => p.id === 'p-carla')).toBe(false);
  });

  it('desfazer check-in tira o check-in e o post', async () => {
    const api = make();
    api.signInAs('rafael');
    await api.checkin('estrada-real', 'estrada-real-s1');
    await api.undoCheckin('estrada-real', 'estrada-real-s1');
    const ride = await api.getRide('estrada-real');
    expect(ride?.checkins.some((c) => c.userId === 'rafael' && c.stopId === 'estrada-real-s1')).toBe(false);
    expect((await api.listPosts('lobos')).some((p) => p.kind === 'checkin' && p.authorId === 'rafael' && p.stopId === 'estrada-real-s1')).toBe(false);
  });

  it('tirar moto da garagem passa a principal para a próxima', async () => {
    const api = make();
    api.signInAs('rafael');
    const extra = await api.saveMoto({ id: null, model: 'Honda CG 160', year: 2020, odometerKm: null, photoUrl: null });
    const primary = (await api.listMotos('rafael')).find((m) => m.primary)!;
    await api.deleteMoto(primary.id);
    const left = await api.listMotos('rafael');
    expect(left.map((m) => m.id)).not.toContain(primary.id);
    expect(left.map((m) => m.id)).toContain(extra.id);
    expect(left.filter((m) => m.primary)).toHaveLength(1);
  });
});
