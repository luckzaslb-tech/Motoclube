import type { CommuteInput, DocInput, EntryInput, MotoInput, PostInput, ProfileInput, RideInput } from './schemas';
import type {
  Checkin,
  Commute,
  CommuteLog,
  Club,
  ClubRules,
  FamilyView,
  InvitePreview,
  KmCredit,
  Member,
  Membership,
  Moto,
  MotoDoc,
  MotoEntry,
  Post,
  Profile,
  Ride,
  RsvpRow,
  RsvpStatus
} from './types';

export interface Session {
  userId: string;
  email: string | null;
}

export interface RideWithRsvps extends Ride {
  rsvps: RsvpRow[];
  checkins: Checkin[];
}

/** Inscrição de push do navegador (PushSubscription.toJSON()). */
export interface PushSubscriptionInput {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface JoinResult {
  clubId: string;
  status: Membership['status'];
}

/**
 * Tudo o que as telas pedem ao backend. Há duas implementações:
 * DemoApi (dados locais, para testar sem servidor) e SupabaseApi.
 */
export interface RoleApi {
  readonly mode: 'demo' | 'supabase';

  // Conta
  getSession(): Promise<Session | null>;
  onSessionChange(cb: (s: Session | null) => void): () => void;
  signInWithEmail(email: string, redirectTo: string): Promise<void>;
  signInWithGoogle(redirectTo: string): Promise<void>;
  signOut(): Promise<void>;

  // Perfil e garagem
  getProfile(userId: string): Promise<Profile | null>;
  updateProfile(input: ProfileInput): Promise<Profile>;
  listMotos(userId: string): Promise<Moto[]>;
  saveMoto(input: MotoInput): Promise<Moto>;
  /** Marca uma moto do próprio piloto como principal (a que aparece no clube). */
  setPrimaryMoto(motoId: string): Promise<void>;
  /** Tira a moto da garagem. Se era a principal, a mais antiga que sobrar vira principal. */
  deleteMoto(motoId: string): Promise<void>;
  /** Diário das motos do próprio piloto (abastecimentos, manutenções, gastos). Privado. */
  listEntries(): Promise<MotoEntry[]>;
  /** Salva um registro. Se o odômetro do registro for maior, atualiza o da moto. */
  saveEntry(input: EntryInput): Promise<MotoEntry>;
  deleteEntry(entryId: string): Promise<void>;
  /** Documentos com vencimento do próprio piloto. Privado. */
  listDocs(): Promise<MotoDoc[]>;
  saveDoc(input: DocInput): Promise<MotoDoc>;
  deleteDoc(docId: string): Promise<void>;
  /** Trajetos fixos do próprio piloto. Privados; nunca entram em ranking. */
  listCommutes(): Promise<Commute[]>;
  saveCommute(input: CommuteInput): Promise<Commute>;
  deleteCommute(commuteId: string): Promise<void>;
  listCommuteLogs(): Promise<CommuteLog[]>;
  /**
   * Responde se o trajeto aconteceu num dia. Feito = soma os km no odômetro
   * da moto; desfazer uma resposta tira o que tinha sido somado.
   */
  answerCommute(commuteId: string, date: string, done: boolean): Promise<CommuteLog>;
  /** Guarda o aparelho para receber lembretes com o app fechado. */
  savePushSubscription(sub: PushSubscriptionInput): Promise<void>;
  deletePushSubscription(endpoint: string): Promise<void>;

  // Clube
  myMemberships(): Promise<Array<Membership & { club: Club }>>;
  getClub(clubId: string): Promise<Club | null>;
  invitePreview(code: string): Promise<InvitePreview | null>;
  joinClub(code: string, note?: string | null): Promise<JoinResult>;
  /** Cria um clube; quem cria vira presidente. */
  createClub(input: { name: string; city: string | null; code: string }): Promise<string>;
  listMembers(clubId: string, status?: Membership['status']): Promise<Member[]>;
  approveMember(clubId: string, userId: string): Promise<void>;
  declineMember(clubId: string, userId: string): Promise<void>;
  updateRules(clubId: string, rules: ClubRules): Promise<Club>;
  /** Cor do escudo do clube (só diretores). null volta para a cor padrão. */
  updateClubBadge(clubId: string, color: string | null): Promise<Club>;

  // Rolês
  listRides(clubId: string): Promise<RideWithRsvps[]>;
  getRide(rideId: string): Promise<RideWithRsvps | null>;
  createRide(input: RideInput): Promise<Ride>;
  setRsvp(rideId: string, status: RsvpStatus): Promise<void>;
  setAttendance(rideId: string, userId: string, attended: boolean | null): Promise<void>;
  closeRide(rideId: string): Promise<void>;
  checkin(rideId: string, stopId: string): Promise<Checkin>;
  kmCredits(clubId: string): Promise<KmCredit[]>;

  // Feed
  listPosts(clubId: string): Promise<Post[]>;
  createPost(input: PostInput): Promise<Post>;
  toggleLike(postId: string): Promise<void>;
  addComment(postId: string, text: string): Promise<void>;

  // Fotos
  uploadPhoto(file: Blob, folder: 'avatars' | 'motos' | 'rides' | 'posts' | 'stops'): Promise<string>;

  // Família
  familyLink(rideId: string): Promise<string>;
  familyView(token: string): Promise<FamilyView | null>;
}
