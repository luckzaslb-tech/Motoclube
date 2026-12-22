// Dados de demonstração: o Lobos da Serra MC das telas aprovadas.
// As datas são relativas a "agora", para o demo sempre ter um próximo rolê.

import { addMinutes } from '../rides';
import { addMonths, monthKey } from '../finance';
import type { Bill, BillShare, CashEntry, Checkin, Club, Comment, Commute, CommuteLog, DuesPayment, FamilyLink, MedicalCard, Membership, Moto, MotoDoc, MotoEntry, Post, Profile, Ride, RsvpRow, Stop } from '../types';

export interface DemoDb {
  version: number;
  me: string | null;
  profiles: Profile[];
  motos: Moto[];
  clubs: Club[];
  memberships: Membership[];
  rides: Ride[];
  rsvps: RsvpRow[];
  checkins: Checkin[];
  posts: Post[];
  familyLinks: FamilyLink[];
  duesPayments: DuesPayment[];
  cashEntries: CashEntry[];
  entries: MotoEntry[];
  docs: MotoDoc[];
  commutes: Commute[];
  commuteLogs: CommuteLog[];
  medicalCards: MedicalCard[];
  bills: Bill[];
  /** Código do QR da carteirinha de cada membro em cada clube. */
  cardTokens: Array<{ token: string; clubId: string; userId: string }>;
}

export const DEMO_VERSION = 11;

const photo = (base: string, name: string) => `${base}demo/${name}.jpg`;

/** PRNG determinístico, para o demo ser igual em toda máquina. */
const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

const atDay = (now: Date, offsetDays: number, hhmm: string): Date => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays, h, m);
};

/** Próximo sábado com pelo menos `minDays` de distância. */
const nextSaturday = (now: Date, minDays: number): number => {
  for (let d = minDays; d < minDays + 7; d++) if (atDay(now, d, '0:00').getDay() === 6) return d;
  return minDays;
};


// Coordenadas dos lugares do demo, para o mapa de verdade e a previsão do tempo.
const COORDS: Record<string, [number, number]> = {
  'Posto na BR-040, Petrópolis': [-22.4905, -43.1689],
  'Praça da Liberdade, Petrópolis': [-22.5129, -43.1793],
  'Posto da Serra, Petrópolis': [-22.4958, -43.1734],
  Petrópolis: [-22.505, -43.1786],
  Areal: [-22.2311, -43.1053],
  'Juiz de Fora': [-21.7642, -43.3496],
  'São João del-Rei': [-21.1356, -44.2614],
  Tiradentes: [-21.11, -44.1781],
  'Mirante da Estrada União e Indústria': [-22.4612, -43.1482],
  Itaipava: [-22.3897, -43.1346],
  Penedo: [-22.43, -44.5228],
  'Visconde de Mauá': [-22.3333, -44.5333],
  'Angra dos Reis': [-23.0067, -44.3181],
  Paraty: [-23.2178, -44.7131],
  Teresópolis: [-22.4165, -42.9752],
  'Mirante do Soberbo': [-22.458, -42.986],
  Araras: [-22.428, -43.244],
  Vassouras: [-22.4039, -43.6628],
  'Miguel Pereira': [-22.4542, -43.4689],
  'Paty do Alferes': [-22.4286, -43.4189],
  'Três Rios': [-22.1167, -43.2089],
  Conservatória: [-22.2867, -43.93],
  Lumiar: [-22.3536, -42.3236],
  'Nova Friburgo': [-22.2819, -42.5311],
  'Barra do Piraí': [-22.47, -43.8256],
  Valença: [-22.2456, -43.7],
  Sana: [-22.35, -42.19],
  Secretário: [-22.39, -43.09],
  'Pedro do Rio': [-22.33, -43.13],
  'Paraíba do Sul': [-22.1619, -43.2925]
};
const coordsOf = (name: string): { lat: number; lon: number } | null => {
  const key = COORDS[name] ? name : name.replace(/^(Café|Almoço|Abastecer|Pousada) em /, '');
  const c = COORDS[key];
  return c ? { lat: c[0], lon: c[1] } : null;
};

export const buildSeed = (assetBase = '/', now = new Date()): DemoDb => {
  const P = (name: string) => photo(assetBase, name);
  const people: Array<[string, string, string | null, string, Membership['role']]> = [
    ['marcos', 'Marcos Lima', P('marcos'), 'BMW R 1250 GS', 'presidente'],
    ['rafael', 'Rafael Moreira', P('rafael'), 'Triumph Tiger 900 GT', 'diretor'],
    ['juliana', 'Juliana Alves', P('juliana'), 'Honda CB 500X', 'membro'],
    ['tiago', 'Tiago Prado', P('tiago'), 'Royal Enfield Himalayan', 'membro'],
    ['carla', 'Carla Souza', P('carla'), 'Yamaha Ténéré 700', 'membro'],
    ['pedro', 'Pedro Nunes', P('pedro'), 'Harley-Davidson Fat Boy', 'membro'],
    ['luiz', 'Luiz Fernando', null, 'Honda Africa Twin', 'membro'],
    ['renata', 'Renata Dias', null, 'Kawasaki Versys 650', 'membro'],
    ['gustavo', 'Gustavo Ramos', null, 'BMW F 850 GS', 'membro'],
    ['paula', 'Paula Mendes', null, 'Triumph Street Twin', 'membro'],
    ['diego', 'Diego Carvalho', null, 'Yamaha XJ6', 'membro'],
    ['fernanda', 'Fernanda Lopes', null, 'Honda NC 750X', 'membro'],
    ['rodrigo', 'Rodrigo Teixeira', null, 'Ducati Multistrada V2', 'membro'],
    ['aline', 'Aline Barros', null, 'Royal Enfield Interceptor', 'membro'],
    ['marcelo', 'Marcelo Pinto', null, 'Harley-Davidson Road King', 'membro'],
    ['camila', 'Camila Freitas', null, 'Suzuki V-Strom 650', 'membro'],
    ['eduardo', 'Eduardo Santana', null, 'BMW R 1200 RT', 'membro'],
    ['vanessa', 'Vanessa Rocha', null, 'Honda CB 650R', 'membro'],
    ['jorge', 'Jorge Almeida', null, 'Triumph Tiger 800', 'membro'],
    ['simone', 'Simone Castro', null, 'Yamaha MT-03', 'membro'],
    ['bruno', 'Bruno Moraes', null, 'Kawasaki Z900', 'membro'],
    ['helena', 'Helena Vieira', null, 'Honda XRE 300', 'membro']
  ];
  const pending: Array<[string, string, string | null, string, string]> = [
    ['andre', 'André Castro', null, 'Honda NC 750X', 'Pediu pelo link'],
    ['bia', 'Beatriz Rocha', null, 'Yamaha MT-07', 'Indicada pela Juliana']
  ];

  const clubId = 'lobos';
  const yearStart = new Date(now.getFullYear(), 0, 1);
  const profiles: Profile[] = [...people, ...pending].map(([id, name, avatar]) => ({
    id,
    name,
    city: 'Petrópolis, RJ',
    avatarUrl: avatar
  }));
  const motos: Moto[] = [...people, ...pending].map(([id, , , model], i) => ({
    id: `moto-${id}`,
    userId: id,
    model,
    nickname: null,
    style: null,
    color: null,
    year: 2016 + (i % 8),
    odometerKm: id === 'rafael' ? 31200 : 8000 + i * 3100,
    photoUrl: id === 'rafael' ? P('adv') : null,
    primary: true,
    plan: null
  }));
  const rafaelMoto = motos.find((m) => m.userId === 'rafael');
  if (rafaelMoto) Object.assign(rafaelMoto, { year: 2023, nickname: 'Tigrona', style: 'bigtrail', color: '#E8710A' });
  // O Rafael tem uma segunda moto, para a garagem do demo ter mais de uma.
  motos.push({ id: 'moto-rafael-2', userId: 'rafael', model: 'Honda CG 160 Titan', nickname: 'Titanzinha', style: 'naked', color: '#D93025', year: 2015, odometerKm: 104300, photoUrl: null, primary: false, plan: null });

  const memberships: Membership[] = [
    ...people.map(([id, , , , role], i) => ({
      clubId,
      userId: id,
      role,
      status: 'ativo' as const,
      joinedAt: new Date(2014 + (i % 10), i % 12, 1).toISOString(),
      note: null
    })),
    ...pending.map(([id, , , moto, note]) => ({
      clubId,
      userId: id,
      role: 'membro' as const,
      status: 'pendente' as const,
      joinedAt: atDay(now, -1, '19:30').toISOString(),
      note: `${note} · ${moto}`
    }))
  ];

  const club: Club = {
    id: clubId,
    name: 'Lobos da Serra MC',
    initials: 'LS',
    city: 'Petrópolis, RJ',
    foundedYear: 2014,
    description: 'Rolês de fim de semana pela serra fluminense e por Minas. Café cedo, estrada boa e todo mundo junto.',
    coverUrl: P('group'),
    badgeColor: null,
    inviteCode: 'LOBOS7',
    rules: { approveJoins: true, ridesMembersOnly: true, familyLinks: true },
    planName: 'Clube · até 50 membros',
    planRenewsAt: new Date(now.getFullYear() + (now.getMonth() === 11 ? 1 : 0), (now.getMonth() + 1) % 12, 15).toISOString(),
    dues: { amountCents: 5000, dueDay: 10, pixKey: 'lobosdaserra@email.com', since: addMonths(monthKey(now), -3) }
  };

  const rides: Ride[] = [];
  const rsvps: RsvpRow[] = [];
  const memberIds = people.map(([id]) => id);

  type StopDef = [Stop['kind'], string, number, string, number | null];
  const makeRide = (
    id: string,
    title: string,
    start: Date,
    stops: StopDef[],
    opts: Partial<Pick<Ride, 'coverUrl' | 'note' | 'roadType' | 'createdBy'>> & { days?: number } = {}
  ): Ride => {
    const last = stops[stops.length - 1];
    const end = new Date(start);
    end.setDate(end.getDate() + (opts.days ?? 1) - 1);
    const [eh = 18, em = 0] = (last?.[3] ?? '18:00').split(':').map(Number);
    end.setHours(eh, em, 0, 0);
    const ride: Ride = {
      id,
      clubId,
      title,
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      coverUrl: opts.coverUrl ?? null,
      createdBy: opts.createdBy ?? 'marcos',
      note: opts.note ?? null,
      roadType: opts.roadType ?? 'asfalto',
      checkinsEnabled: true,
      familyLinkEnabled: true,
      closedAt: null,
      stops: stops.map(([kind, name, km, time, stayMin], i) => ({
        id: `${id}-s${i}`,
        kind,
        position: i,
        name,
        km,
        time,
        stayMin,
        photoUrl: null,
        lat: coordsOf(name)?.lat ?? null,
        lon: coordsOf(name)?.lon ?? null
      }))
    };
    rides.push(ride);
    return ride;
  };

  const rsvp = (rideId: string, ids: string[], status: RsvpRow['status']) => {
    for (const userId of ids) rsvps.push({ rideId, userId, status, attended: null, updatedAt: now.toISOString() });
  };

  // Próximos rolês
  const sat = nextSaturday(now, 4);
  const estrada = makeRide(
    'estrada-real',
    'Estrada Real',
    atDay(now, sat, '7:00'),
    [
      ['saida', 'Posto na BR-040, Petrópolis', 0, '7:00', null],
      ['parada', 'Café em Areal', 52, '8:00', 20],
      ['parada', 'Almoço em Juiz de Fora', 140, '11:30', 60],
      ['parada', 'Abastecer em São João del-Rei', 285, '15:00', 15],
      ['chegada', 'Tiradentes', 310, '16:00', null]
    ],
    {
      coverUrl: P('curve'),
      note: 'Saída pontual às 7h. Tanque cheio, capa de chuva na bolsa e documento em dia. Quem quiser café antes, 6h30 no posto.'
    }
  );
  rsvp(estrada.id, ['marcos', 'juliana', 'tiago', 'carla', 'pedro', 'luiz', 'renata', 'gustavo', 'paula', 'diego', 'fernanda', 'rodrigo', 'aline', 'marcelo'], 'vou');
  rsvp(estrada.id, ['camila', 'eduardo', 'vanessa'], 'talvez');

  const cafe = makeRide('cafe-itaipava', 'Café em Itaipava', atDay(now, sat + 15, '8:00'), [
    ['saida', 'Praça da Liberdade, Petrópolis', 0, '8:00', null],
    ['parada', 'Mirante da Estrada União e Indústria', 18, '8:30', 10],
    ['chegada', 'Café em Itaipava', 30, '9:00', null]
  ], { coverUrl: P('lone') });
  // O rolê de café é ida e volta: 60 km no total
  const cafeEnd = cafe.stops[cafe.stops.length - 1];
  if (cafeEnd) cafeEnd.km = 60;
  rsvp(cafe.id, ['marcos', 'juliana', 'tiago', 'luiz', 'renata', 'paula', 'diego', 'aline', 'helena'], 'vou');

  const maua = makeRide('visconde-maua', 'Visconde de Mauá', atDay(now, sat + 28, '7:30'), [
    ['saida', 'Posto na BR-040, Petrópolis', 0, '7:30', null],
    ['parada', 'Café em Penedo', 150, '10:00', 30],
    ['chegada', 'Pousada em Visconde de Mauá', 210, '12:30', null]
  ], { coverUrl: P('misty'), days: 2, note: 'Pousada reservada para 12. Confirme até quarta.' });
  const mauaEnd = maua.stops[maua.stops.length - 1];
  if (mauaEnd) mauaEnd.km = 420;
  rsvp(maua.id, ['marcos', 'rafael', 'juliana', 'tiago', 'carla', 'gustavo', 'rodrigo', 'marcelo', 'eduardo', 'jorge', 'bruno'], 'vou');

  const paraty = makeRide('paraty', 'Serra do Mar até Paraty', atDay(now, sat + 56, '6:30'), [
    ['saida', 'Posto na BR-040, Petrópolis', 0, '6:30', null],
    ['parada', 'Café em Angra dos Reis', 190, '10:00', 30],
    ['chegada', 'Paraty', 260, '11:30', null]
  ], { coverUrl: P('adv') });
  rsvp(paraty.id, ['marcos', 'carla', 'pedro', 'renata', 'simone', 'bruno'], 'vou');

  // Rolê entre amigos: a Juliana chamou o Tiago e a Beatriz (que ainda nem é do clube).
  const turma = makeRide('turma-lumiar', 'Cachoeira em Lumiar', atDay(now, sat + 8, '7:30'), [
    ['saida', 'Praça da Liberdade, Petrópolis', 0, '7:30', null],
    ['parada', 'Café em Nova Friburgo', 110, '9:40', 30],
    ['chegada', 'Lumiar', 140, '10:40', null]
  ], { createdBy: 'juliana', coverUrl: P('misty'), note: 'Sem pressa: café em Friburgo e o resto do dia na cachoeira. Levem toalha.' });
  turma.clubId = null;
  turma.inviteToken = 'turmalumiar';
  rsvp(turma.id, ['juliana', 'tiago', 'bia'], 'vou');

  // Rolês anteriores, com fotos e posts
  const serra = makeRide('serra-orgaos', 'Volta pela Serra dos Órgãos', atDay(now, -8, '7:00'), [
    ['saida', 'Posto da Serra, Petrópolis', 0, '7:00', null],
    ['parada', 'Café em Teresópolis', 48, '8:10', 20],
    ['parada', 'Mirante do Soberbo', 70, '9:00', 15],
    ['parada', 'Almoço em Itaipava', 150, '12:30', 60],
    ['chegada', 'Petrópolis', 186, '14:30', null]
  ], { coverUrl: P('lone') });
  rsvp(serra.id, ['marcos', 'rafael', 'juliana', 'tiago', 'carla', 'luiz', 'renata', 'gustavo', 'diego', 'rodrigo', 'aline', 'jorge'], 'vou');

  const soberbo = makeRide('mirante-soberbo', 'Mirante do Soberbo', atDay(now, -16, '8:00'), [
    ['saida', 'Praça da Liberdade, Petrópolis', 0, '8:00', null],
    ['parada', 'Mirante do Soberbo', 46, '9:00', 30],
    ['chegada', 'Petrópolis', 92, '11:00', null]
  ], { coverUrl: P('curve') });
  rsvp(soberbo.id, ['marcos', 'rafael', 'juliana', 'tiago', 'carla', 'pedro', 'luiz', 'paula', 'fernanda', 'marcelo', 'camila', 'eduardo', 'vanessa', 'simone', 'helena'], 'vou');

  const penedo = makeRide('penedo-maua', 'Penedo e Mauá', atDay(now, -30, '7:00'), [
    ['saida', 'Posto na BR-040, Petrópolis', 0, '7:00', null],
    ['parada', 'Penedo', 150, '10:00', 60],
    ['chegada', 'Petrópolis', 380, '17:00', null]
  ], { coverUrl: P('misty') });
  rsvp(penedo.id, ['marcos', 'rafael', 'juliana', 'tiago', 'gustavo', 'rodrigo', 'jorge', 'bruno', 'eduardo', 'renata'], 'vou');

  const araras = makeRide('cafe-araras', 'Café em Araras', atDay(now, -36, '8:00'), [
    ['saida', 'Praça da Liberdade, Petrópolis', 0, '8:00', null],
    ['chegada', 'Café em Araras', 48, '9:00', null]
  ], { coverUrl: P('group') });
  rsvp(araras.id, memberIds.slice(0, 18), 'vou');

  // Histórico do ano (só para km e ranking ficarem com cara de ano inteiro)
  const rand = rng(2014);
  const places = ['Itaipava', 'Teresópolis', 'Juiz de Fora', 'Vassouras', 'Miguel Pereira', 'Paty do Alferes', 'Três Rios', 'Conservatória', 'Lumiar', 'Nova Friburgo', 'Penedo', 'Barra do Piraí', 'Valença', 'Sana', 'Secretário', 'Pedro do Rio', 'Paraíba do Sul', 'Areal'];
  const daysBack = Math.floor((atDay(now, -40, '0:00').getTime() - yearStart.getTime()) / 86_400_000);
  const historyCount = Math.max(0, Math.min(30, Math.floor(daysBack / 7)));
  for (let i = 0; i < historyCount; i++) {
    const offset = -40 - Math.floor((i * daysBack) / Math.max(1, historyCount));
    const place = places[i % places.length] ?? 'Itaipava';
    const kmTotal = 60 + Math.round(rand() * 34) * 10;
    const start = atDay(now, offset, '7:30');
    const r = makeRide(`hist-${i}`, `Rolê até ${place}`, start, [
      ['saida', 'Posto na BR-040, Petrópolis', 0, '7:30', null],
      ['parada', place, Math.round(kmTotal / 2), addMinutes('7:30', Math.round(kmTotal * 0.7)), 45],
      ['chegada', 'Petrópolis', kmTotal, addMinutes('7:30', Math.round(kmTotal * 1.5) + 45), null]
    ]);
    // Os mais assíduos vão mais; Rafael vai em cerca de 70%.
    const going = memberIds.filter((id, idx) => rand() < (id === 'rafael' ? 0.72 : 0.85 - idx * 0.03));
    rsvp(r.id, going, 'vou');
  }

  const checkins: Checkin[] = [
    { id: 'ck1', rideId: serra.id, stopId: `${serra.id}-s0`, userId: 'juliana', at: atDay(now, -8, '7:12').toISOString() },
    { id: 'ck2', rideId: serra.id, stopId: `${serra.id}-s1`, userId: 'tiago', at: atDay(now, -8, '8:14').toISOString() }
  ];

  const c = (id: string, postId: string, authorId: string, text: string, at: Date): Comment => ({
    id,
    postId,
    authorId,
    text,
    createdAt: at.toISOString()
  });

  const posts: Post[] = [
    {
      id: 'p-checkin-tiago',
      clubId,
      authorId: 'tiago',
      kind: 'checkin',
      rideId: serra.id,
      stopId: `${serra.id}-s1`,
      title: null,
      text: null,
      place: 'Café em Teresópolis',
      photos: [],
      createdAt: atDay(now, -8, '8:14').toISOString(),
      likedBy: [],
      comments: []
    },
    {
      id: 'p-checkin-juliana',
      clubId,
      authorId: 'juliana',
      kind: 'checkin',
      rideId: serra.id,
      stopId: `${serra.id}-s0`,
      title: null,
      text: null,
      place: 'Posto da Serra',
      photos: [],
      createdAt: atDay(now, -8, '7:12').toISOString(),
      likedBy: [],
      comments: []
    },
    {
      id: 'p-serra',
      clubId,
      authorId: 'marcos',
      kind: 'role',
      rideId: serra.id,
      stopId: null,
      title: 'Volta pela Serra dos Órgãos',
      text: 'Saída com neblina e chegada com sol. Melhor trecho depois de Teresópolis.',
      place: null,
      photos: [P('lone'), P('group'), P('adv'), P('curve'), P('misty')],
      createdAt: atDay(now, -8, '18:20').toISOString(),
      likedBy: memberIds.slice(2, 25).filter((id) => id !== 'rafael'),
      comments: [
        c('c1', 'p-serra', 'juliana', 'Que dia! Aquele trecho depois de Teresópolis valeu tudo.', atDay(now, -8, '19:02')),
        c('c2', 'p-serra', 'tiago', 'Bora repetir em março.', atDay(now, -8, '20:40'))
      ]
    },
    {
      id: 'p-carla',
      clubId,
      authorId: 'carla',
      kind: 'foto',
      rideId: soberbo.id,
      stopId: null,
      title: null,
      text: 'Parada no mirante antes da neblina fechar tudo.',
      place: 'Mirante do Soberbo',
      photos: [P('misty')],
      createdAt: atDay(now, -16, '9:20').toISOString(),
      likedBy: memberIds.filter((id) => id !== 'rafael' && id !== 'carla').slice(0, 19),
      comments: [c('c3', 'p-carla', 'marcos', 'Neblina perfeita. Foto de capa do clube.', atDay(now, -16, '10:05'))]
    }
  ];

  return {
    version: DEMO_VERSION,
    me: null,
    profiles,
    motos,
    clubs: [club],
    memberships,
    rides,
    rsvps,
    checkins,
    posts,
    familyLinks: [],
    medicalCards: medicalSeed(now),
    cardTokens: [],
    bills: billSeed(now),
    ...duesSeed(clubId, memberIds, now),
    ...careSeed(now)
  };
};

/** Mensalidades dos últimos meses e alguns lançamentos no caixa, para o demo ter números. */
const duesSeed = (clubId: string, memberIds: string[], now: Date): Pick<DemoDb, 'duesPayments' | 'cashEntries'> => {
  const current = monthKey(now);
  const duesPayments: DuesPayment[] = [];
  for (let back = 3; back >= 0; back--) {
    const month = addMonths(current, -back);
    memberIds.forEach((userId, i) => {
      // Mês atual: metade já confirmada, dois avisaram que pagaram, o resto em aberto.
      if (back === 0 && i % 2 === 1) {
        if (i === 3 || i === 7) duesPayments.push({ clubId, userId, month, amountCents: 5000, status: 'informado', informedAt: now.toISOString(), confirmedAt: null });
        return;
      }
      if (back === 1 && i % 7 === 6) return; // alguém atrasado no mês passado
      const at = new Date(`${month}-08T12:00:00`).toISOString();
      duesPayments.push({ clubId, userId, month, amountCents: 5000, status: 'confirmado', informedAt: at, confirmedAt: at });
    });
  }
  const day = (offset: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const entry = (id: string, kind: CashEntry['kind'], amountCents: number, description: string, offset: number): CashEntry => ({
    id,
    clubId,
    kind,
    amountCents,
    description,
    date: day(offset),
    createdBy: 'marcos',
    createdAt: new Date(now.getTime() + offset * 86_400_000).toISOString()
  });
  return {
    duesPayments,
    cashEntries: [
      entry('cx1', 'entrada', 96000, 'Venda de camisetas do clube', -40),
      entry('cx2', 'saida', 45000, 'Patches bordados (30 un.)', -33),
      entry('cx3', 'saida', 18000, 'Gasolina do carro de apoio · Estrada Real', -12),
      entry('cx4', 'saida', 32000, 'Churrasco de aniversário do clube', -5)
    ]
  };
};

/**
 * Diário e documentos do Rafael, para a garagem do demo ter o que mostrar:
 * óleo e revisão perto de vencer, corrente atrasada, kit relação sem registro
 * e IPVA vencendo em 20 dias.
 */
const careSeed = (now: Date): Pick<DemoDb, 'entries' | 'docs' | 'commutes' | 'commuteLogs'> => {
  const ymd = (daysAgo: number) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const entries: MotoEntry[] = [];
  let n = 0;
  const add = (motoId: string, e: Omit<MotoEntry, 'id' | 'userId' | 'motoId' | 'createdAt' | 'liters' | 'fullTank' | 'items' | 'note'> & Partial<MotoEntry>) =>
    entries.push({ id: `e${++n}`, userId: 'rafael', motoId, liters: null, fullTank: false, items: [], note: null, createdAt: now.toISOString(), ...e });

  const tiger = 'moto-rafael';
  // 14 abastecimentos, ~350 km cada, o mais recente há 2 dias. Um parcial no meio.
  for (let i = 13; i >= 0; i--) {
    const odo = 31200 - i * 350;
    const partial = i === 6;
    const liters = partial ? 8 : Math.round((16.4 + ((i * 7) % 10) / 10) * 10) / 10;
    add(tiger, { kind: 'abastecimento', date: ymd(2 + i * 9), odometerKm: odo, liters, fullTank: !partial, costCents: Math.round(liters * 639), note: partial ? 'Posto na estrada' : null });
  }
  add(tiger, { kind: 'manutencao', date: ymd(168), odometerKm: 27000, items: ['oleo'], costCents: 48000, note: 'Oficina do Zé' });
  add(tiger, { kind: 'manutencao', date: ymd(21), odometerKm: 29900, items: ['corrente'], costCents: 0, note: 'Eu mesmo' });
  add(tiger, { kind: 'manutencao', date: ymd(425), odometerKm: 20000, items: ['pneus'], costCents: 210000, note: 'Par de pneus mistos' });
  add(tiger, { kind: 'manutencao', date: ymd(335), odometerKm: 22000, items: ['revisao', 'freio'], costCents: 135000, note: 'Revisão na concessionária' });
  add(tiger, { kind: 'gasto', date: ymd(5), odometerKm: null, costCents: 39000, note: 'Bolsa de tanque' });
  add(tiger, { kind: 'gasto', date: ymd(64), odometerKm: null, costCents: 22000, note: 'Capa de chuva' });

  const titan = 'moto-rafael-2';
  add(titan, { kind: 'manutencao', date: ymd(40), odometerKm: 103000, items: ['oleo'], costCents: 6500, note: null });
  add(titan, { kind: 'abastecimento', date: ymd(26), odometerKm: 103990, liters: 9.2, fullTank: true, costCents: 5880 });
  add(titan, { kind: 'abastecimento', date: ymd(12), odometerKm: 104300, liters: 9.5, fullTank: true, costCents: 6070 });

  const docs: MotoDoc[] = [
    { id: 'd1', userId: 'rafael', motoId: tiger, kind: 'ipva', title: null, dueDate: ymd(-20), note: 'Cota única com desconto' },
    { id: 'd2', userId: 'rafael', motoId: tiger, kind: 'licenciamento', title: null, dueDate: ymd(-125), note: null },
    { id: 'd3', userId: 'rafael', motoId: tiger, kind: 'seguro', title: null, dueDate: ymd(-215), note: 'Apólice 4471-22' },
    { id: 'd4', userId: 'rafael', motoId: null, kind: 'cnh', title: null, dueDate: ymd(-820), note: null }
  ];
  // Trajeto do trabalho na CG: respondido nas últimas semanas, ontem ficou sem resposta.
  const commutes: Commute[] = [
    { id: 'cm1', userId: 'rafael', motoId: titan, name: 'Casa → Trabalho', kmPerDay: 46, days: [1, 2, 3, 4, 5], remindAt: '18:30', active: true, startsOn: ymd(30), roundTrip: true, departAt: '07:20', minutes: 34,
      stops: [{ name: 'Casa', lat: -22.5112, lon: -43.1779 }, { name: 'Posto da Quitandinha', lat: -22.5297, lon: -43.2131 }, { name: 'Trabalho', lat: -22.4025, lon: -43.1339 }] },
    { id: 'cm2', userId: 'rafael', motoId: titan, name: 'Academia', kmPerDay: 9, days: [], remindAt: '20:00', active: true, startsOn: ymd(30), roundTrip: true, departAt: null, minutes: 11,
      stops: [{ name: 'Casa', lat: -22.5112, lon: -43.1779 }, { name: 'Academia', lat: -22.5051, lon: -43.2033 }] }
  ];
  const commuteLogs: CommuteLog[] = [];
  for (let back = 2; back <= 30; back++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
    if (d.getDay() === 0 || d.getDay() === 6) continue;
    const done = back !== 9;
    commuteLogs.push({ id: `cl${back}`, commuteId: 'cm1', userId: 'rafael', date: ymd(back), done, km: done ? 46 : 0 });
  }
  return { entries, docs, commutes, commuteLogs };
};

/** Duas contas do último rolê: uma que o Rafael deve, outra que ele pagou. */
const billSeed = (now: Date): Bill[] => {
  const at = (h: string) => atDay(now, -8, h).toISOString();
  const people = ['marcos', 'rafael', 'juliana', 'tiago', 'carla', 'luiz', 'renata', 'gustavo', 'diego', 'rodrigo', 'aline', 'jorge'];
  const make = (id: string, title: string, payerId: string, each: number, ids: string[], createdAt: string, pixKey: string, state: Record<string, BillShare['status']>): Bill => {
    const shares = ids.map((userId): BillShare => ({ userId, people: 1, amountCents: each, status: userId === payerId ? 'confirmado' : state[userId] ?? 'aberto' }));
    return { id, rideId: 'serra-orgaos', title, payerId, pixKey, totalCents: each * ids.length, createdAt, remindedAt: null, shares };
  };
  const ok = 'confirmado' as const;
  return [
    make('conta-almoco', 'Almoço em Itaipava', 'marcos', 7000, people, at('13:40'), 'marcos@email.com', { juliana: ok, tiago: ok, carla: ok, luiz: ok, renata: 'informado', gustavo: ok, diego: ok }),
    make('conta-cafe', 'Café em Teresópolis', 'rafael', 1850, people.slice(0, 6), at('8:35'), 'rafael@email.com', { marcos: ok, juliana: 'informado', carla: ok })
  ];
};

/** Algumas fichas preenchidas, para a diretoria ter o que ver. */
const medicalSeed = (now: Date): MedicalCard[] => {
  const at = now.toISOString();
  const m = now.getMonth() + 1;
  const bday = (year: number, month: number, day: number) => `${year}-${String(((month - 1 + 12) % 12) + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return [
    { userId: 'marcos', bloodType: 'O+', health: 'Hipertenso, toma losartana.', emergencyName: 'Sandra (esposa)', emergencyPhone: '24999810022', birthDate: bday(1972, m, 28), healthPlan: 'Unimed', updatedAt: at },
    { userId: 'rafael', bloodType: 'A+', health: null, emergencyName: 'Lúcia (mãe)', emergencyPhone: '24998127744', birthDate: bday(1988, 3, 14), healthPlan: null, updatedAt: at },
    { userId: 'juliana', bloodType: 'B-', health: 'Alergia a dipirona.', emergencyName: 'Carlos (irmão)', emergencyPhone: '21987001234', birthDate: bday(1993, m, 6), healthPlan: 'Bradesco Saúde', updatedAt: at },
    { userId: 'tiago', bloodType: 'O-', health: null, emergencyName: 'Paula', emergencyPhone: '24992003311', birthDate: bday(1990, 7, 2), healthPlan: null, updatedAt: at },
    { userId: 'carla', bloodType: null, health: null, emergencyName: 'Roberto (marido)', emergencyPhone: '24999554411', birthDate: null, healthPlan: null, updatedAt: at }
  ];
};
