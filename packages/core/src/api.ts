import type { BillInput, CashEntryInput, CommuteInput, DocInput, DuesSettingsInput, EntryInput, MedicalCardInput, MotoInput, PostInput, ProfileInput, RideInput } from './schemas';
import type {
  CardCheck,
  CashEntry,
  CashSummary,
  Checkin,
  Commute,
  CommuteLog,
  Bill,
  DuesPayment,
  Club,
  ClubRules,
  FamilyView,
  FriendRidePreview,
  InvitePreview,
  KmCredit,
  MedicalCard,
  Member,
  MemberCard,
  Membership,
  Moto,
  NotifyPrefs,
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
  /** Cria a conta com senha. Se o servidor pede confirmação, manda o e-mail uma vez só. */
  signUpWithPassword(email: string, password: string, redirectTo: string): Promise<{ needsConfirmation: boolean }>;
  signInWithPassword(email: string, password: string): Promise<void>;
  /** Manda um link para criar ou trocar a senha (serve também para quem só entrava por link). */
  sendPasswordReset(email: string, redirectTo: string): Promise<void>;
  updatePassword(password: string): Promise<void>;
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
  /** Que avisos a pessoa quer receber. Sem nada salvo, todos ligados. */
  getNotifyPrefs(): Promise<NotifyPrefs>;
  saveNotifyPrefs(prefs: NotifyPrefs): Promise<void>;
  /** Apaga a conta e tudo o que é da pessoa. Presidente passa a presidência antes. */
  deleteAccount(): Promise<void>;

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
  /** Presidente tira qualquer um (menos ele); diretor tira membros. */
  removeMember(clubId: string, userId: string): Promise<void>;
  /** Só o presidente: promove a diretor ou volta a membro. */
  setMemberRole(clubId: string, userId: string, role: 'diretor' | 'membro'): Promise<void>;
  /** Quem recebe vira presidente; quem passa vira diretor. */
  transferPresidency(clubId: string, userId: string): Promise<void>;
  /** Sai do clube. Presidente sozinho: o clube é apagado. */
  leaveClub(clubId: string): Promise<void>;
  updateRules(clubId: string, rules: ClubRules): Promise<Club>;
  /** Cor do escudo do clube (só diretores). null volta para a cor padrão. */
  updateClubBadge(clubId: string, color: string | null): Promise<Club>;

  // Rolês
  listRides(clubId: string): Promise<RideWithRsvps[]>;
  getRide(rideId: string): Promise<RideWithRsvps | null>;
  createRide(input: RideInput): Promise<Ride>;
  /** Muda um rolê que ainda não terminou. `notice` vira aviso no feed (ex.: data nova). */
  updateRide(rideId: string, input: RideInput, notice?: string | null): Promise<void>;
  /** Cancela: o rolê sai dos próximos, não conta km e o clube recebe um aviso no feed. */
  cancelRide(rideId: string, reason?: string | null): Promise<void>;
  setRsvp(rideId: string, status: RsvpStatus): Promise<void>;
  setAttendance(rideId: string, userId: string, attended: boolean | null): Promise<void>;
  closeRide(rideId: string): Promise<void>;
  /** `at`: hora em que o piloto tocou, para o check-in feito sem sinal e enviado depois. */
  checkin(rideId: string, stopId: string, at?: string): Promise<Checkin>;
  /** Desfaz o próprio check-in enquanto o rolê não termina. */
  undoCheckin(rideId: string, stopId: string): Promise<void>;
  kmCredits(clubId: string): Promise<KmCredit[]>;

  // Feed
  listPosts(clubId: string): Promise<Post[]>;
  createPost(input: PostInput): Promise<Post>;
  toggleLike(postId: string): Promise<void>;
  addComment(postId: string, text: string): Promise<void>;
  editPost(postId: string, text: string): Promise<void>;
  deletePost(postId: string): Promise<void>;
  editComment(commentId: string, text: string): Promise<void>;
  deleteComment(commentId: string): Promise<void>;

  // Fotos
  uploadPhoto(file: Blob, folder: 'avatars' | 'motos' | 'rides' | 'posts' | 'stops'): Promise<string>;

  // Mensalidade e caixa (o app registra; o dinheiro passa pelo Pix do clube)
  /** Diretoria: valor, dia de vencimento e chave Pix. */
  updateDues(clubId: string, settings: DuesSettingsInput): Promise<Club>;
  /** Diretoria vê de todos; o membro, só os próprios. */
  listDues(clubId: string, month?: string): Promise<DuesPayment[]>;
  /** O membro avisa que pagou o mês; a diretoria confirma depois. */
  informDuesPaid(clubId: string, month: string): Promise<void>;
  /** Diretoria marca (ou desmarca) o mês de alguém como pago. */
  setDuesPaid(clubId: string, userId: string, month: string, paid: boolean): Promise<void>;
  listCash(clubId: string): Promise<CashEntry[]>;
  addCashEntry(input: CashEntryInput): Promise<CashEntry>;
  deleteCashEntry(entryId: string): Promise<void>;
  /** Saldo do caixa, que todo membro vê (sem ver quem pagou). */
  cashSummary(clubId: string): Promise<CashSummary>;

  // Rachar a conta (só quem está na conta vê)
  /** As contas em que a pessoa está; com `rideId`, só as daquele rolê. Da mais nova para a mais antiga. */
  listBills(rideId?: string): Promise<Bill[]>;
  /** Quem chama é quem pagou a conta. A parte dela já nasce confirmada. */
  createBill(input: BillInput): Promise<Bill>;
  /** Quem deve avisa que pagou, ou desfaz o aviso enquanto não foi confirmado. */
  informBillPaid(billId: string, paid: boolean): Promise<void>;
  /** Quem recebe confirma (ou desmarca) a parte de alguém. */
  setBillPaid(billId: string, userId: string, paid: boolean): Promise<void>;
  /** Avisa quem ainda não pagou. No máximo uma vez a cada 12 h. Devolve quantas pessoas. */
  remindBill(billId: string): Promise<number>;
  deleteBill(billId: string): Promise<void>;

  // Família
  familyLink(rideId: string): Promise<string>;
  familyView(token: string): Promise<FamilyView | null>;

  // Ficha de emergência e carteirinha
  /** A própria ficha. null: ainda não preencheu. */
  getMedicalCard(): Promise<MedicalCard | null>;
  saveMedicalCard(input: MedicalCardInput): Promise<MedicalCard>;
  /** Diretoria: as fichas dos membros ativos do clube. */
  clubMedicalCards(clubId: string): Promise<MemberCard[]>;
  /** Quem organizou o rolê (ou a diretoria): as fichas de quem marcou Vou. */
  rideMedicalCards(rideId: string): Promise<MemberCard[]>;
  /** Código do QR da carteirinha do próprio membro no clube. */
  memberCardToken(clubId: string): Promise<string>;
  /** Página pública que confere a carteirinha. null: código que não existe. */
  checkMemberCard(token: string): Promise<CardCheck | null>;

  // Rolê entre amigos (sem clube)
  /** Rolês sem clube em que a pessoa está (organizou ou entrou pelo link). */
  listFriendRides(): Promise<RideWithRsvps[]>;
  /** Perfis de quem está num rolê (para nomes e fotos fora de um clube). */
  listRidePeople(rideId: string): Promise<Profile[]>;
  /** Prévia do convite, também sem conta. */
  friendRidePreview(token: string): Promise<FriendRidePreview | null>;
  /** Entra no rolê pelo link (já como "vou"). Devolve o id do rolê. */
  joinFriendRide(token: string): Promise<string>;
}
