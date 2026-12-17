import { describe, expect, it } from 'vitest';
import { canDeletePost, canEditPost, memberActions, mustTransferBeforeLeaving } from './members';

describe('memberActions', () => {
  const membro = { role: 'membro' as const, userId: 'm' };
  const diretor = { role: 'diretor' as const, userId: 'd' };
  const presidente = { role: 'presidente' as const, userId: 'p' };

  it('presidente promove, rebaixa, passa a presidência e tira', () => {
    expect(memberActions('presidente', membro, 'p')).toEqual(['promover', 'presidencia', 'remover']);
    expect(memberActions('presidente', diretor, 'p')).toEqual(['rebaixar', 'presidencia', 'remover']);
  });
  it('diretor só tira membro comum', () => {
    expect(memberActions('diretor', membro, 'd2')).toEqual(['remover']);
    expect(memberActions('diretor', diretor, 'd2')).toEqual([]);
    expect(memberActions('diretor', presidente, 'd2')).toEqual([]);
  });
  it('membro não mexe em ninguém; ninguém mexe em si mesmo', () => {
    expect(memberActions('membro', membro, 'x')).toEqual([]);
    expect(memberActions('presidente', { role: 'diretor', userId: 'p' }, 'p')).toEqual([]);
  });
  it('presidente com mais gente no clube passa a presidência antes de sair', () => {
    expect(mustTransferBeforeLeaving('presidente', 5)).toBe(true);
    expect(mustTransferBeforeLeaving('presidente', 1)).toBe(false);
    expect(mustTransferBeforeLeaving('diretor', 5)).toBe(false);
  });
});

describe('posts', () => {
  it('só o autor edita foto ou relato; autor ou diretor apaga', () => {
    expect(canEditPost({ authorId: 'a', kind: 'foto' }, 'a')).toBe(true);
    expect(canEditPost({ authorId: 'a', kind: 'checkin' }, 'a')).toBe(false);
    expect(canEditPost({ authorId: 'a', kind: 'foto' }, 'b')).toBe(false);
    expect(canDeletePost({ authorId: 'a' }, 'b', true)).toBe(true);
    expect(canDeletePost({ authorId: 'a' }, 'b', false)).toBe(false);
  });
});
