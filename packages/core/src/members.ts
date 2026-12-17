import type { Post, Role } from './types';

/** O que eu posso fazer com outro membro do clube. A mesma regra vale no banco. */
export type MemberAction = 'promover' | 'rebaixar' | 'presidencia' | 'remover';

export const memberActions = (myRole: Role, target: { role: Role; userId: string }, me: string): MemberAction[] => {
  if (target.userId === me || target.role === 'presidente') return [];
  if (myRole === 'presidente') return [target.role === 'membro' ? 'promover' : 'rebaixar', 'presidencia', 'remover'];
  if (myRole === 'diretor' && target.role === 'membro') return ['remover'];
  return [];
};

/** Presidente com outros membros ativos precisa passar a presidência antes de sair. */
export const mustTransferBeforeLeaving = (myRole: Role, activeMembers: number): boolean => myRole === 'presidente' && activeMembers > 1;

/** Só quem publicou edita o texto; quem publicou ou um diretor apaga. Avisos e check-ins não têm texto para editar. */
export const canEditPost = (post: Pick<Post, 'authorId' | 'kind'>, me: string): boolean =>
  post.authorId === me && (post.kind === 'foto' || post.kind === 'role');

export const canDeletePost = (post: Pick<Post, 'authorId'>, me: string, isDirector: boolean): boolean => post.authorId === me || isDirector;
