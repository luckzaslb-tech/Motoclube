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

export interface Moto {
  id: string;
  userId: string;
  model: string;
  year: number | null;
  odometerKm: number | null;
  photoUrl: string | null;
  primary: boolean;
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
  inviteCode: string;
  rules: ClubRules;
  planName: string;
  planRenewsAt: string | null;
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
}

export interface Ride {
  id: string;
  clubId: string;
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
  /** Encerrado manualmente pelo organizador. */
  closedAt: string | null;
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

export type PostKind = 'foto' | 'role' | 'checkin';

export interface Comment {
  id: string;
  postId: string;
  authorId: string;
  text: string;
  createdAt: string;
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
  stops: Array<Pick<Stop, 'id' | 'kind' | 'name' | 'km' | 'time'> & { checkedAt: string | null }>;
  companions: { count: number; avatars: string[] };
  lastUpdate: string | null;
}

/** Prévia pública do convite (quem ainda não é membro vê só isto). */
export interface InvitePreview {
  club: Pick<Club, 'id' | 'name' | 'initials' | 'city' | 'foundedYear' | 'description' | 'coverUrl'>;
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
