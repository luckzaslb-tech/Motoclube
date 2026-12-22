/**
 * Tour guiado da primeira vez: passa por cada aba, destaca a função e explica
 * para que serve. Aparece uma vez por pessoa (neste aparelho) e só para quem
 * entrou no clube há pouco; dá para rever em Perfil → Ajustes.
 */

export interface TourStep {
  id: string;
  /** Tela em que o passo acontece. Sem rota, fica na tela atual. */
  route?: string;
  /** Valor de data-tour do elemento destacado. Sem alvo, o balão fica no meio. */
  target?: string;
  title: string;
  text: string;
}

export function tourSteps({ clubName, isDirector }: { clubName: string; isDirector: boolean }): TourStep[] {
  const steps: TourStep[] = [
    {
      id: 'oi',
      route: '/clube',
      title: `Bem-vindo ao ${clubName}`,
      text: 'Em menos de um minuto eu te mostro onde fica cada coisa. Dá para pular quando quiser.'
    },
    {
      id: 'clube',
      route: '/clube',
      target: 'tab-clube',
      title: 'Clube',
      text: 'A casa do clube: o próximo rolê, quem faz parte, as fotos mais recentes e o caixa.'
    },
    {
      id: 'convidar',
      route: '/clube',
      target: 'convidar',
      title: 'Chamar o pessoal',
      text: 'Mande o link ou mostre o QR do convite. Quem entra já cai no clube certo.'
    },
    {
      id: 'feed',
      route: '/clube',
      target: 'feed',
      title: 'Feed',
      text: 'Fotos e relatos dos rolês, aqui dentro do Clube. Publique as suas e comente as do pessoal.'
    },
    {
      id: 'roles',
      route: '/roles',
      target: 'tab-roles',
      title: 'Rolês',
      text: 'A agenda do clube. Abra um rolê e toque em "Vou" para confirmar. Seus km contam quando o rolê termina.'
    },
    {
      id: 'criar',
      route: '/roles',
      target: 'criar-role',
      title: 'Marcar um rolê',
      text: 'Monte o roteiro com as paradas: km e horários saem da estrada sozinhos, e o clube todo fica sabendo.'
    },
    {
      id: 'trajetos',
      route: '/trajetos',
      target: 'tab-trajetos',
      title: 'Trajetos',
      text: 'O caminho do trabalho, da faculdade, da academia. Mostra o mapa, o tempo previsto, os km e o gasto, sem criar rolê. Só você vê.'
    },
    {
      id: 'garagem',
      route: '/garagem',
      target: 'tab-garagem',
      title: 'Garagem',
      text: 'O painel da sua moto: odômetro, saúde, o que vence e quando, gastos e documentos. A bolinha vermelha avisa o que está vencendo.'
    },
    {
      id: 'perfil',
      route: '/perfil',
      target: 'tab-perfil',
      title: 'Perfil',
      text: 'Seus km, o ranking do clube e os ajustes: lembretes, tamanho do texto e o botão para rever este tour.'
    }
  ];
  if (isDirector) {
    steps.push({
      id: 'painel',
      route: '/clube',
      target: 'painel',
      title: 'Painel da diretoria',
      text: 'Só a diretoria vê: aprovar quem pediu para entrar, cargos, regras do clube, cor do escudo e a mensalidade.'
    });
  }
  steps.push({
    id: 'fim',
    route: '/clube',
    title: 'Pronto, é isso',
    text: 'Agora é com você. Comece pelos "Primeiros passos" aqui no Clube: sua foto, sua moto e o próximo rolê.'
  });
  return steps;
}

const DONE = (me: string) => `role.tour.feito.${me}`;
/** Quem está no clube há mais tempo que isso já conhece o app: não ganha o tour sozinho. */
export const NEW_MEMBER_DAYS = 30;

export function shouldStartTour(opts: { done: boolean; joinedAt: string; demo: boolean; now?: Date }): boolean {
  if (opts.done) return false;
  if (opts.demo) return true;
  const joined = Date.parse(opts.joinedAt);
  if (Number.isNaN(joined)) return true;
  return (opts.now ?? new Date()).getTime() - joined < NEW_MEMBER_DAYS * 86_400_000;
}

export const tourDone = (me: string) => localStorage.getItem(DONE(me)) === '1';
export const markTourDone = (me: string) => localStorage.setItem(DONE(me), '1');

/** Perfil → "Rever o tour" chama isto; o componente Tour escuta. */
export const TOUR_EVENT = 'role:tour';
export const startTour = () => window.dispatchEvent(new Event(TOUR_EVENT));

/** Onde o balão fica: embaixo do alvo se ele está na metade de cima da tela, senão em cima. */
export function bubblePlacement(target: { top: number; bottom: number; left: number; width: number } | null, view: { width: number; height: number }, bubbleWidth: number) {
  const width = Math.min(bubbleWidth, view.width - 32);
  if (!target) return { width, left: (view.width - width) / 2, top: null as number | null, bottom: null as number | null, center: true };
  const cx = target.left + target.width / 2;
  const left = Math.min(Math.max(cx - width / 2, 16), view.width - width - 16);
  const below = target.top + (target.bottom - target.top) / 2 < view.height / 2;
  return below
    ? { width, left, top: target.bottom + 14, bottom: null, center: false }
    : { width, left, top: null, bottom: view.height - target.top + 14, center: false };
}
