// Modelo de dados do Rolê. Os mesmos tipos servem à PWA e, depois, ao app Expo.

export type Role = 'presidente' | 'diretor' | 'membro';
export type MemberStatus = 'pendente' | 'ativo';
export type RsvpStatus = 'vou' | 'talvez' | 'nao';
export type StopKind = 'saida' | 'parada' | 'chegada';
export type RoadType = 'asfalto' | 'terra' | 'misto';

export interface Profile {
  id: string;
  name: string;
  city: string | null;
  avatarUrl: string | null;
}

export type MotoStyle = 'trail' | 'bigtrail' | 'naked' | 'esportiva' | 'custom' | 'touring' | 'scooter';

export interface Moto {
  id: string;
  userId: string;
  model: string;
  /** Apelido que o piloto dá para a moto ("Tigrona"). */
  nickname: string | null;
  style: MotoStyle | null;
  /** Cor do cartão na garagem, "#RRGGBB". */
  color: string | null;
  year: number | null;
  odometerKm: number | null;
  photoUrl: string | null;
  primary: boolean;
  /** Intervalos de manutenção que o piloto ajustou. O que faltar usa o padrão. */
  plan: MaintenancePlan | null;
}

export type MaintItem = 'oleo' | 'corrente' | 'relacao' | 'pneus' | 'freio' | 'revisao';
export type MaintenancePlan = Partial<Record<MaintItem, { km: number | null; months: number | null }>>;

export type EntryKind = 'abastecimento' | 'manutencao' | 'gasto';

/** Um registro do diário da moto: abastecimento, manutenção ou outro gasto. */
export interface MotoEntry {
  id: string;
  motoId: string;
  userId: string;
  kind: EntryKind;
  /** YYYY-MM-DD */
  date: string;
  odometerKm: number | null;
  /** Valor em centavos. */
  costCents: number | null;
  /** Abastecimento: litros e se completou o tanque (para calcular o consumo). */
  liters: number | null;
  fullTank: boolean;
  /** Manutenção: o que foi feito. */
  items: MaintItem[];
  note: string | null;
  createdAt: string;
}

export type DocKind = 'ipva' | 'licenciamento' | 'seguro' | 'cnh' | 'outro';

/** Documento com vencimento. CNH é da pessoa (motoId null); os outros, da moto. */
export interface MotoDoc {
  id: string;
  userId: string;
  motoId: string | null;
  kind: DocKind;
  /** Nome livre quando kind = 'outro'. */
  title: string | null;
  /** YYYY-MM-DD */
  dueDate: string;
  note: string | null;
}

export interface CommutePoint {
  /** Como a pessoa chama o lugar: "Casa", "Trabalho". */
  name: string;
  lat: number;
  lon: number;
}

/**
 * Trajeto fixo do dia a dia (casa-trabalho, por exemplo). É privado e não
 * entra em ranking, nível nem conquistas do clube: só soma no odômetro da
 * moto quando a pessoa confirma que rodou.
 */
export interface Commute {
  id: string;
  userId: string;
  motoId: string;
  name: string;
  /** Km rodados num dia de trajeto (ida e volta já somadas). */
  kmPerDay: number;
  /** Dias da semana: 0 = domingo … 6 = sábado. Vazio = sem dia fixo, a pessoa marca quando roda. */
  days: number[];
  /** Hora do lembrete, HH:MM. */
  remindAt: string;
  active: boolean;
  /** YYYY-MM-DD: dias antes disso não são cobrados. */
  startsOn: string;
  /** Lugares na ordem da ida. Vazio quando só o km foi informado. */
  stops: CommutePoint[];
  roundTrip: boolean;
  /** Hora de sair, HH:MM. */
  departAt: string | null;
  /** Minutos da ida, pela estrada. */
  minutes: number | null;
}

/** Resposta a um dia de trajeto. `km` guarda o que foi somado ao odômetro. */
export interface CommuteLog {
  id: string;
  commuteId: string;
  userId: string;
  /** YYYY-MM-DD */
  date: string;
  done: boolean;
  km: number;
}
export interface ClubRules {
  /** Novos membros esperam um diretor aprovar. */
  approveJoins: boolean;
  /** Quem não é do clube não vê a rota. */
  ridesMembersOnly: boolean;
  /** Membros podem mandar a página do rolê para a família. */
  familyLinks: boolean;
}

export interface Club {
  id: string;
  name: string;
  initials: string;
  city: string | null;
  foundedYear: number | null;
  description: string | null;
  coverUrl: string | null;
  /** Cor do escudo (#RRGGBB). null = cor padrão do app. */
  badgeColor: string | null;
  inviteCode: string;
  rules: ClubRules;
  planName: string;
  planRenewsAt: string | null;
  dues: DuesSettings;
}

/** Mensalidade do clube. Valores sempre em centavos. */
export interface DuesSettings {
  /** null: o clube não cobra mensalidade. */
  amountCents: number | null;
  /** Dia do mês em que vence (1 a 28). */
  dueDay: number;
  /** Chave Pix que aparece para os membros. */
  pixKey: string | null;
  /** Primeiro mês cobrado ("YYYY-MM"). Antes dele ninguém deve nada. */
  since?: string | null;
}

/** Pagamento da mensalidade de um mês ("YYYY-MM"). O membro informa; a diretoria confirma. */
export interface DuesPayment {
  clubId: string;
  userId: string;
  month: string;
  amountCents: number;
  status: 'informado' | 'confirmado';
  informedAt: string | null;
  confirmedAt: string | null;
}

/** Lançamento no caixa do clube, fora as mensalidades (que entram sozinhas). */
export interface CashEntry {
  id: string;
  clubId: string;
  kind: 'entrada' | 'saida';
  amountCents: number;
  description: string;
  /** "YYYY-MM-DD" */
  date: string;
  createdBy: string | null;
  createdAt: string;
}

export interface CashSummary {
  balanceCents: number;
  duesCents: number;
  inCents: number;
  outCents: number;
}

export interface Membership {
  clubId: string;
  userId: string;
  role: Role;
  status: MemberStatus;
  joinedAt: string;
  /** Como a pessoa chegou: "Pediu pelo link", "Indicada pela Juliana"... */
  note: string | null;
}

export interface Member extends Membership {
  profile: Profile;
  moto: Moto | null;
}

export interface Stop {
  id: string;
  kind: StopKind;
  position: number;
  name: string;
  /** Quilômetro acumulado desde a saída. */
  km: number;
  /** Horário previsto, "HH:MM". */
  time: string;
  /** Tempo parado, em minutos. */
  stayMin: number | null;
  photoUrl: string | null;
  /** Coordenadas do lugar, quando ele foi escolhido na busca. */
  lat?: number | null;
  lon?: number | null;
}

export interface Ride {
  id: string;
  /** null: rolê entre amigos, sem clube. Quem vê é quem entrou pelo link. */
  clubId: string | null;
  title: string;
  /** Data e hora de saída (ISO). */
  startsAt: string;
  /** Fim previsto (ISO). Depois disso o rolê conta km e o link da família expira. */
  endsAt: string;
  coverUrl: string | null;
  createdBy: string;
  note: string | null;
  roadType: RoadType;
  checkinsEnabled: boolean;
  familyLinkEnabled: boolean;
  /** Encerrado manualmente pelo organizador (ou cancelado). */
  closedAt: string | null;
  /** Cancelado antes de acontecer: não conta km. */
  cancelledAt?: string | null;
  cancelReason?: string | null;
  /** Rolê entre amigos: código do link de convite (só quem está no rolê vê). */
  inviteToken?: string | null;
  stops: Stop[];
}

export interface RsvpRow {
  rideId: string;
  userId: string;
  status: RsvpStatus;
  /** Presença corrigida pelo organizador. null = vale o RSVP. */
  attended: boolean | null;
  updatedAt: string;
}

export interface Checkin {
  id: string;
  rideId: string;
  stopId: string;
  userId: string;
  at: string;
}

/** aviso: rolê cancelado ou remarcado, publicado em nome de quem mudou. */
export type PostKind = 'foto' | 'role' | 'checkin' | 'aviso';

export interface Comment {
  id: string;
  postId: string;
  authorId: string;
  text: string;
  createdAt: string;
  editedAt?: string | null;
}

export interface Post {
  id: string;
  clubId: string;
  authorId: string;
  kind: PostKind;
  rideId: string | null;
  stopId: string | null;
  title: string | null;
  text: string | null;
  place: string | null;
  photos: string[];
  createdAt: string;
  editedAt?: string | null;
  likedBy: string[];
  comments: Comment[];
}

export interface FamilyLink {
  token: string;
  rideId: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

/** O que a página pública da família recebe. Nada além disso sai do banco. */
export interface FamilyView {
  state: 'antes' | 'na-estrada' | 'chegou' | 'expirado';
  rider: { firstName: string; avatarUrl: string | null };
  ride: { title: string; startsAt: string; endsAt: string; origin: string; destination: string };
  clubName: string;
  stops: Array<Pick<Stop, 'id' | 'kind' | 'name' | 'km' | 'time' | 'lat' | 'lon'> & { checkedAt: string | null }>;
  companions: { count: number; avatars: string[] };
  lastUpdate: string | null;
}

/** Prévia pública do convite (quem ainda não é membro vê só isto). */
export interface InvitePreview {
  club: Pick<Club, 'id' | 'name' | 'initials' | 'city' | 'foundedYear' | 'description' | 'coverUrl'> & { badgeColor?: string | null };
  memberCount: number;
  memberPreview: Array<{ firstName: string; avatarUrl: string | null }>;
  nextRide: { title: string; startsAt: string } | null;
  inviter: { name: string; avatarUrl: string | null } | null;
}

/** Um rolê concluído que conta quilômetros para um piloto. */
export interface KmCredit {
  userId: string;
  rideId: string;
  km: number;
  date: string;
}

/** Avisos por push que a pessoa quer receber. */
/** Uma conta do rolê (almoço, pedágio) que alguém pagou e o grupo divide. */
export interface Bill {
  id: string;
  rideId: string;
  title: string;
  /** Quem pagou no lugar e recebe dos outros. */
  payerId: string;
  /** Chave Pix de quem pagou, no formato do banco. null: combinam por fora. */
  pixKey: string | null;
  totalCents: number;
  createdAt: string;
  /** Último "Lembrar quem falta". */
  remindedAt: string | null;
  shares: BillShare[];
}

export interface BillShare {
  userId: string;
  /** Quantas pessoas esta parte cobre. */
  people: number;
  amountCents: number;
  /** aberto → "Já paguei" (informado) → quem recebeu confirma. */
  status: 'aberto' | 'informado' | 'confirmado';
}

export interface NotifyPrefs {
  /** Rolê novo, remarcado, cancelado e o lembrete antes da saída. */
  rides: boolean;
  /** Pedidos para entrar e "Já paguei" (para a diretoria). */
  club: boolean;
  /** Lembrete do trajeto fixo. */
  commute: boolean;
  /** Contas divididas: sua parte, quem pagou e lembretes. */
  bills: boolean;
}

export const DEFAULT_NOTIFY_PREFS: NotifyPrefs = { rides: true, club: true, commute: true, bills: true };

export type BloodType = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';
export const BLOOD_TYPES: BloodType[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

/**
 * Ficha de emergência do piloto. Quem vê: a própria pessoa, a diretoria dos
 * clubes em que ela está e quem organiza um rolê em que ela marcou Vou.
 */
export interface MedicalCard {
  userId: string;
  bloodType: BloodType | null;
  /** Alergias, remédios, condições (diabetes, marcapasso...). */
  health: string | null;
  emergencyName: string | null;
  emergencyPhone: string | null;
  /** YYYY-MM-DD */
  birthDate: string | null;
  /** Plano de saúde, para o socorro. */
  healthPlan: string | null;
  updatedAt: string | null;
}

/** Ficha de alguém vista pela diretoria ou pelo organizador do rolê. */
export interface MemberCard {
  userId: string;
  name: string;
  avatarUrl: string | null;
  card: MedicalCard | null;
  /** Vencimento da CNH cadastrada na garagem, se houver. */
  cnhDue: string | null;
}

/** O que a página pública da carteirinha mostra para quem escaneia o QR. */
export interface CardCheck {
  firstName: string;
  avatarUrl: string | null;
  clubName: string;
  clubInitials: string;
  badgeColor: string | null;
  role: Role;
  memberSince: string;
  active: boolean;
}

/** Prévia do convite para um rolê entre amigos. */
export interface FriendRidePreview {
  rideId: string;
  title: string;
  startsAt: string;
  route: string;
  km: number;
  coverUrl: string | null;
  organizer: { firstName: string; avatarUrl: string | null };
  going: number;
  finished: boolean;
}
