import type { MotoInput, PostInput, ProfileInput, RideInput } from './schemas';
import type {
  Checkin,
  Club,
  ClubRules,
  FamilyView,
  InvitePreview,
  KmCredit,
  Member,
  Membership,
  Moto,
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
