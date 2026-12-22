import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { JoinResult, PushSubscriptionInput, RideWithRsvps, RoleApi, Session } from '../api';
import { buildFamilyView } from '../family';
import { DEFAULT_NOTIFY_PREFS, type Bill, type NotifyPrefs } from '../types';
import { rideWindow, routeLabel } from '../rides';
import { billInput, cashEntryInput, commuteInput, docInput, duesSettingsInput, entryInput, inviteCode, medicalCardInput, monthInput, motoInput, postInput, profileInput, rideInput } from '../schemas';
import type { BillInput, CashEntryInput, CommuteInput, DocInput, DuesSettingsInput, EntryInput, MedicalCardInput, MotoInput, PostInput, ProfileInput, RideInput } from '../schemas';
import type {
  CardCheck,
  FriendRidePreview,
  MedicalCard,
  MemberCard,
  CashEntry,
  CashSummary,
  Checkin,
  DuesPayment,
  Club,
  ClubRules,
  FamilyView,
  InvitePreview,
  KmCredit,
  Member,
  Membership,
  Moto,
  MotoDoc,
  Commute,
  CommuteLog,
  MotoEntry,
  Post,
  Profile,
  Ride,
  RsvpRow,
  RsvpStatus,
  Stop
} from '../types';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const toProfile = (r: Row): Profile => ({ id: r.id, name: r.name, city: r.city, avatarUrl: r.avatar_url });
const toMoto = (r: Row): Moto => ({
  id: r.id,
  userId: r.user_id,
  model: r.model,
  nickname: r.nickname ?? null,
  style: r.style ?? null,
  color: r.color ?? null,
  year: r.year,
  odometerKm: r.odometer_km,
  photoUrl: r.photo_url,
  primary: r.is_primary,
  plan: r.plan ?? null
});
const toEntry = (r: Row): MotoEntry => ({
  id: r.id,
  motoId: r.moto_id,
  userId: r.user_id,
  kind: r.kind,
  date: r.date,
  odometerKm: r.odometer_km,
  costCents: r.cost_cents,
  liters: r.liters == null ? null : Number(r.liters),
  fullTank: r.full_tank,
  items: r.items ?? [],
  note: r.note,
  createdAt: r.created_at
});
const toDoc = (r: Row): MotoDoc => ({
  id: r.id,
  userId: r.user_id,
  motoId: r.moto_id,
  kind: r.kind,
  title: r.title,
  dueDate: r.due_date,
  note: r.note
});
const toCommute = (r: Row): Commute => ({
  id: r.id,
  userId: r.user_id,
  motoId: r.moto_id,
  name: r.name,
  kmPerDay: r.km_per_day,
  days: r.days ?? [],
  remindAt: String(r.remind_at).slice(0, 5),
  active: r.active,
  startsOn: r.starts_on,
  stops: r.stops ?? [],
  roundTrip: r.round_trip ?? true,
  departAt: r.depart_at ? String(r.depart_at).slice(0, 5) : null,
  minutes: r.minutes ?? null
});
const toCommuteLog = (r: Row): CommuteLog => ({
  id: r.id,
  commuteId: r.commute_id,
  userId: r.user_id,
  date: r.date,
  done: r.done,
  km: r.km
});
const toClub = (r: Row): Club => ({
  id: r.id,
  name: r.name,
  initials: r.initials,
  city: r.city,
  foundedYear: r.founded_year,
  description: r.description,
  coverUrl: r.cover_url,
  badgeColor: r.badge_color ?? null,
  inviteCode: r.invite_code,
  rules: { approveJoins: r.approve_joins, ridesMembersOnly: r.rides_members_only, familyLinks: r.family_links },
  planName: r.plan_name,
  planRenewsAt: r.plan_renews_at,
  dues: { amountCents: r.dues_cents ?? null, dueDay: r.dues_day ?? 10, pixKey: r.pix_key ?? null, since: r.dues_since ?? null }
});
const toBill = (r: Row): Bill => ({
  id: r.id,
  rideId: r.ride_id,
  title: r.title,
  payerId: r.payer_id,
  pixKey: r.pix_key,
  totalCents: r.total_cents,
  createdAt: r.created_at,
  remindedAt: r.reminded_at,
  shares: ((r.bill_shares ?? []) as Row[]).map((s) => ({ userId: s.user_id, people: s.people, amountCents: s.amount_cents, status: s.status }))
});
const toDues = (r: Row): DuesPayment => ({
  clubId: r.club_id,
  userId: r.user_id,
  month: r.month,
  amountCents: r.amount_cents,
  status: r.status,
  informedAt: r.informed_at,
  confirmedAt: r.confirmed_at
});
const toCash = (r: Row): CashEntry => ({
  id: r.id,
  clubId: r.club_id,
  kind: r.kind,
  amountCents: r.amount_cents,
  description: r.description,
  date: r.date,
  createdBy: r.created_by,
  createdAt: r.created_at
});
const toMembership = (r: Row): Membership => ({
  clubId: r.club_id,
  userId: r.user_id,
  role: r.role,
  status: r.status,
  joinedAt: r.joined_at,
  note: r.note
});
const toStop = (r: Row): Stop => ({
  id: r.id,
  kind: r.kind,
  position: r.position,
  name: r.name,
  km: r.km,
  time: r.time,
  stayMin: r.stay_min,
  photoUrl: r.photo_url,
  lat: r.lat ?? null,
  lon: r.lon ?? null
});
const toRsvp = (r: Row): RsvpRow => ({
  rideId: r.ride_id,
  userId: r.user_id,
  status: r.status,
  attended: r.attended,
  updatedAt: r.updated_at
});
const toCheckin = (r: Row): Checkin => ({ id: r.id, rideId: r.ride_id, stopId: r.stop_id, userId: r.user_id, at: r.at });
const toRide = (r: Row): RideWithRsvps => ({
  id: r.id,
  clubId: r.club_id,
  title: r.title,
  startsAt: r.starts_at,
  endsAt: r.ends_at,
  coverUrl: r.cover_url,
  createdBy: r.created_by,
  note: r.note,
  roadType: r.road_type,
  checkinsEnabled: r.checkins_enabled,
  familyLinkEnabled: r.family_link_enabled,
  closedAt: r.closed_at,
  cancelledAt: r.cancelled_at ?? null,
  cancelReason: r.cancel_reason ?? null,
  inviteToken: r.invite_token ?? null,
  stops: ((r.ride_stops ?? []) as Row[]).map(toStop).sort((a, b) => a.position - b.position),
  rsvps: ((r.rsvps ?? []) as Row[]).map(toRsvp),
  checkins: ((r.checkins ?? []) as Row[]).map(toCheckin)
});

const toCard = (r: Row): MedicalCard => ({
  userId: r.user_id,
  bloodType: r.blood_type ?? null,
  health: r.health ?? null,
  emergencyName: r.emergency_name ?? null,
  emergencyPhone: r.emergency_phone ?? null,
  birthDate: r.birth_date ?? null,
  healthPlan: r.health_plan ?? null,
  updatedAt: r.updated_at ?? null
});
const toMemberCard = (r: Row): MemberCard => ({
  userId: r.userId,
  name: r.name ?? '?',
  avatarUrl: r.avatarUrl ?? null,
  card: r.card ? toCard(r.card) : null,
  cnhDue: r.cnhDue ?? null
});

const RIDE_SELECT = '*, ride_stops(*), rsvps(*), checkins(*)';

// Sem tipos gerados do banco ainda (`supabase gen types`), as linhas chegam como any.
const must = (res: { data?: any; error: { message: string } | null }): any => {
  if (res.error) throw new Error(res.error.message);
  return res.data ?? null;
};

// Mensagens do Supabase Auth em português.
const AUTH_MESSAGES: Array<[RegExp, string]> = [
  [/invalid login credentials/i, 'E-mail ou senha errados. Se você entrava só pelo link, toque em "Esqueci a senha" para criar uma.'],
  [/email not confirmed/i, 'Falta confirmar o e-mail: abra o link que mandamos quando você criou a conta.'],
  [/user already registered/i, 'Esse e-mail já tem conta. Use "Entrar".'],
  [/password should be at least/i, 'A senha precisa ter pelo menos 6 caracteres.'],
  [/new password should be different/i, 'A nova senha precisa ser diferente da atual.'],
  [/rate limit|security purposes/i, 'Muitas tentativas seguidas. Espere um minuto e tente de novo.']
];
const authMust = (res: { data?: any; error: { message: string } | null }): any => {
  if (res.error) {
    const hit = AUTH_MESSAGES.find(([re]) => re.test(res.error!.message));
    throw new Error(hit ? hit[1] : res.error.message);
  }
  return res.data ?? null;
};

export class SupabaseApi implements RoleApi {
  readonly mode = 'supabase' as const;
  readonly client: SupabaseClient;

  constructor(url: string, anonKey: string, client?: SupabaseClient) {
    this.client = client ?? createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  }

  private async uid(): Promise<string> {
    const s = await this.getSession();
    if (!s) throw new Error('Entre na sua conta primeiro.');
    return s.userId;
  }

  async getSession(): Promise<Session | null> {
    const { data } = await this.client.auth.getSession();
    const u = data.session?.user;
    return u ? { userId: u.id, email: u.email ?? null } : null;
  }
  onSessionChange(cb: (s: Session | null) => void) {
    const { data } = this.client.auth.onAuthStateChange((_e, session) =>
      cb(session?.user ? { userId: session.user.id, email: session.user.email ?? null } : null)
    );
    return () => data.subscription.unsubscribe();
  }
  async signInWithEmail(email: string, redirectTo: string) {
    must(await this.client.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } }));
  }
  async signUpWithPassword(email: string, password: string, redirectTo: string) {
    const data = authMust(await this.client.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } }));
    // Com confirmação ligada, um e-mail já cadastrado volta sem erro e sem identidades.
    if (data?.user && data.user.identities?.length === 0) {
      throw new Error('Esse e-mail já tem conta. Use "Entrar" ou "Esqueci a senha" para criar uma senha.');
    }
    return { needsConfirmation: !data?.session };
  }
  async signInWithPassword(email: string, password: string) {
    authMust(await this.client.auth.signInWithPassword({ email, password }));
  }
  async sendPasswordReset(email: string, redirectTo: string) {
    authMust(await this.client.auth.resetPasswordForEmail(email, { redirectTo }));
  }
  async updatePassword(password: string) {
    authMust(await this.client.auth.updateUser({ password }));
  }
  async signInWithGoogle(redirectTo: string) {
    must(await this.client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } }));
  }
  async signOut() {
    must(await this.client.auth.signOut());
  }

  async getProfile(userId: string) {
    const r = must(await this.client.from('profiles').select('*').eq('id', userId).maybeSingle());
    return r ? toProfile(r) : null;
  }
  async updateProfile(input: ProfileInput) {
    const v = profileInput.parse(input);
    const id = await this.uid();
    const r = must(
      await this.client.from('profiles').update({ name: v.name, city: v.city, avatar_url: v.avatarUrl }).eq('id', id).select().single()
    );
    return toProfile(r);
  }
  async listMotos(userId: string) {
    return must(await this.client.from('motos').select('*').eq('user_id', userId).order('created_at')).map(toMoto);
  }
  async saveMoto(input: MotoInput) {
    const v = motoInput.parse(input);
    const userId = await this.uid();
    const row = {
      user_id: userId,
      model: v.model,
      nickname: v.nickname,
      style: v.style,
      color: v.color,
      year: v.year,
      odometer_km: v.odometerKm,
      photo_url: v.photoUrl,
      plan: v.plan
    };
    if (v.id) return toMoto(must(await this.client.from('motos').update(row).eq('id', v.id).select().single()));
    const count = must(await this.client.from('motos').select('id').eq('user_id', userId)).length;
    return toMoto(must(await this.client.from('motos').insert({ ...row, is_primary: count === 0 }).select().single()));
  }
  async setPrimaryMoto(motoId: string) {
    must(await this.client.rpc('set_primary_moto', { p_moto: motoId }));
  }
  async deleteMoto(motoId: string) {
    must(await this.client.rpc('delete_moto', { p_moto: motoId }));
  }

  // O odômetro da moto sobe sozinho por um gatilho no banco (moto_entries_odometer).
  async listEntries() {
    const userId = await this.uid();
    return must(await this.client.from('moto_entries').select('*').eq('user_id', userId).order('date', { ascending: false })).map(toEntry);
  }
  async saveEntry(input: EntryInput) {
    const v = entryInput.parse(input);
    const userId = await this.uid();
    const row = {
      user_id: userId,
      moto_id: v.motoId,
      kind: v.kind,
      date: v.date,
      odometer_km: v.odometerKm,
      cost_cents: v.costCents,
      liters: v.kind === 'abastecimento' ? v.liters : null,
      full_tank: v.kind === 'abastecimento' ? v.fullTank : false,
      items: v.kind === 'manutencao' ? v.items : [],
      note: v.note
    };
    const q = v.id ? this.client.from('moto_entries').update(row).eq('id', v.id) : this.client.from('moto_entries').insert(row);
    return toEntry(must(await q.select().single()));
  }
  async deleteEntry(entryId: string) {
    must(await this.client.from('moto_entries').delete().eq('id', entryId));
  }
  async listDocs() {
    const userId = await this.uid();
    return must(await this.client.from('moto_docs').select('*').eq('user_id', userId).order('due_date')).map(toDoc);
  }
  async saveDoc(input: DocInput) {
    const v = docInput.parse(input);
    const userId = await this.uid();
    const row = {
      user_id: userId,
      moto_id: v.kind === 'cnh' ? null : v.motoId,
      kind: v.kind,
      title: v.kind === 'outro' ? v.title : null,
      due_date: v.dueDate,
      note: v.note
    };
    const q = v.id ? this.client.from('moto_docs').update(row).eq('id', v.id) : this.client.from('moto_docs').insert(row);
    return toDoc(must(await q.select().single()));
  }
  async deleteDoc(docId: string) {
    must(await this.client.from('moto_docs').delete().eq('id', docId));
  }

  // Trajetos fixos: privados e fora de qualquer ranking (não geram km_credits).
  async listCommutes() {
    const userId = await this.uid();
    return must(await this.client.from('commutes').select('*').eq('user_id', userId).order('created_at', { ascending: false })).map(toCommute);
  }
  async saveCommute(input: CommuteInput) {
    const v = commuteInput.parse(input);
    const userId = await this.uid();
    const row = {
      user_id: userId,
      moto_id: v.motoId,
      name: v.name,
      km_per_day: v.kmPerDay,
      days: [...new Set(v.days)].sort(),
      remind_at: v.remindAt,
      active: v.active,
      stops: v.stops,
      round_trip: v.roundTrip,
      depart_at: v.departAt,
      minutes: v.minutes,
      // O lembrete por push sai na hora local de quem cadastrou.
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo'
    };
    const q = v.id ? this.client.from('commutes').update(row).eq('id', v.id) : this.client.from('commutes').insert(row);
    return toCommute(must(await q.select().single()));
  }
  async deleteCommute(commuteId: string) {
    must(await this.client.from('commutes').delete().eq('id', commuteId));
  }
  async listCommuteLogs() {
    const userId = await this.uid();
    return must(await this.client.from('commute_logs').select('*').eq('user_id', userId).order('date', { ascending: false }).limit(400)).map(toCommuteLog);
  }
  // A função no banco grava a resposta e acerta o odômetro na mesma transação.
  async answerCommute(commuteId: string, date: string, done: boolean) {
    return toCommuteLog(must(await this.client.rpc('answer_commute', { p_commute: commuteId, p_date: date, p_done: done }).single()));
  }

  async savePushSubscription(sub: PushSubscriptionInput) {
    const userId = await this.uid();
    must(await this.client.from('push_subscriptions').upsert({ user_id: userId, endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth }, { onConflict: 'endpoint' }));
  }
  async deletePushSubscription(endpoint: string) {
    must(await this.client.from('push_subscriptions').delete().eq('endpoint', endpoint));
  }
  async getNotifyPrefs(): Promise<NotifyPrefs> {
    const userId = await this.uid();
    const r = must(await this.client.from('notify_prefs').select('rides, club, commute, bills').eq('user_id', userId).maybeSingle());
    return r ? { rides: r.rides, club: r.club, commute: r.commute, bills: r.bills } : { ...DEFAULT_NOTIFY_PREFS };
  }
  async saveNotifyPrefs(prefs: NotifyPrefs) {
    const userId = await this.uid();
    must(
      await this.client
        .from('notify_prefs')
        .upsert({ user_id: userId, rides: prefs.rides, club: prefs.club, commute: prefs.commute, bills: prefs.bills, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    );
  }

  async deleteAccount() {
    must(await this.client.rpc('delete_account'));
    await this.client.auth.signOut();
  }

  async myMemberships() {
    const userId = (await this.getSession())?.userId;
    if (!userId) return [];
    const rows = must(await this.client.from('memberships').select('*, clubs(*)').eq('user_id', userId));
    return rows.filter((r: Row) => r.clubs).map((r: Row) => ({ ...toMembership(r), club: toClub(r.clubs) }));
  }
  async getClub(clubId: string) {
    const r = must(await this.client.from('clubs').select('*').eq('id', clubId).maybeSingle());
    return r ? toClub(r) : null;
  }
  async invitePreview(code: string): Promise<InvitePreview | null> {
    return must(await this.client.rpc('invite_preview', { p_code: code })) as InvitePreview | null;
  }
  async joinClub(code: string, note: string | null = null): Promise<JoinResult> {
    return must(await this.client.rpc('join_club', { p_code: code, p_note: note })) as JoinResult;
  }
  async createClub(input: { name: string; city: string | null; code: string }) {
    return must(await this.client.rpc('create_club', { p_name: input.name.trim(), p_city: input.city, p_code: inviteCode.parse(input.code) })) as string;
  }
  async listMembers(clubId: string, status: Membership['status'] = 'ativo'): Promise<Member[]> {
    const rows = must(await this.client.from('memberships').select('*, profiles(*)').eq('club_id', clubId).eq('status', status));
    const ids = rows.map((r: Row) => r.user_id);
    const motos: Moto[] = ids.length
      ? must(await this.client.from('motos').select('*').in('user_id', ids).eq('is_primary', true)).map(toMoto)
      : [];
    const order = { presidente: 0, diretor: 1, membro: 2 } as const;
    return rows
      .map((r: Row) => ({
        ...toMembership(r),
        profile: r.profiles ? toProfile(r.profiles) : { id: r.user_id, name: '?', city: null, avatarUrl: null },
        moto: motos.find((m) => m.userId === r.user_id) ?? null
      }))
      .sort((a: Member, b: Member) => order[a.role] - order[b.role] || a.joinedAt.localeCompare(b.joinedAt));
  }
  async approveMember(clubId: string, userId: string) {
    must(await this.client.rpc('approve_member', { p_club: clubId, p_user: userId }));
  }
  async declineMember(clubId: string, userId: string) {
    must(await this.client.rpc('remove_member', { p_club: clubId, p_user: userId }));
  }
  async removeMember(clubId: string, userId: string) {
    must(await this.client.rpc('remove_member', { p_club: clubId, p_user: userId }));
  }
  async setMemberRole(clubId: string, userId: string, role: 'diretor' | 'membro') {
    must(await this.client.rpc('set_member_role', { p_club: clubId, p_user: userId, p_role: role }));
  }
  async transferPresidency(clubId: string, userId: string) {
    must(await this.client.rpc('transfer_presidency', { p_club: clubId, p_user: userId }));
  }
  async leaveClub(clubId: string) {
    must(await this.client.rpc('leave_club', { p_club: clubId }));
  }
  async updateClubBadge(clubId: string, color: string | null) {
    return toClub(must(await this.client.from('clubs').update({ badge_color: color }).eq('id', clubId).select().single()));
  }
  async updateRules(clubId: string, rules: ClubRules) {
    const r = must(
      await this.client
        .from('clubs')
        .update({ approve_joins: rules.approveJoins, rides_members_only: rules.ridesMembersOnly, family_links: rules.familyLinks })
        .eq('id', clubId)
        .select()
        .single()
    );
    return toClub(r);
  }

  async updateDues(clubId: string, settings: DuesSettingsInput) {
    const v = duesSettingsInput.parse(settings);
    const r = must(await this.client.from('clubs').update({ dues_cents: v.amountCents, dues_day: v.dueDay, pix_key: v.pixKey }).eq('id', clubId).select().single());
    return toClub(r);
  }
  async listDues(clubId: string, month?: string) {
    let q = this.client.from('dues_payments').select('*').eq('club_id', clubId);
    if (month) q = q.eq('month', monthInput.parse(month));
    return must(await q.order('month', { ascending: false })).map(toDues);
  }
  async informDuesPaid(clubId: string, month: string) {
    must(await this.client.rpc('inform_dues', { p_club: clubId, p_month: monthInput.parse(month) }));
  }
  async setDuesPaid(clubId: string, userId: string, month: string, paid: boolean) {
    must(await this.client.rpc('set_dues_paid', { p_club: clubId, p_user: userId, p_month: monthInput.parse(month), p_paid: paid }));
  }
  async listCash(clubId: string) {
    return must(await this.client.from('cash_entries').select('*').eq('club_id', clubId).order('date', { ascending: false }).order('created_at', { ascending: false })).map(toCash);
  }
  async addCashEntry(input: CashEntryInput) {
    const v = cashEntryInput.parse(input);
    const userId = await this.uid();
    const r = must(
      await this.client
        .from('cash_entries')
        .insert({ club_id: v.clubId, kind: v.kind, amount_cents: v.amountCents, description: v.description, date: v.date, created_by: userId })
        .select()
        .single()
    );
    return toCash(r);
  }
  async deleteCashEntry(entryId: string) {
    must(await this.client.from('cash_entries').delete().eq('id', entryId));
  }
  async cashSummary(clubId: string): Promise<CashSummary> {
    const r = must(await this.client.rpc('club_cash', { p_club: clubId }));
    return { balanceCents: r.balance, duesCents: r.dues, inCents: r.in, outCents: r.out };
  }

  async listRides(clubId: string) {
    return must(await this.client.from('rides').select(RIDE_SELECT).eq('club_id', clubId).order('starts_at')).map(toRide);
  }
  async getRide(rideId: string) {
    const r = must(await this.client.from('rides').select(RIDE_SELECT).eq('id', rideId).maybeSingle());
    return r ? toRide(r) : null;
  }
  async createRide(input: RideInput): Promise<Ride> {
    const v = rideInput.parse(input);
    const { startsAt, endsAt } = rideWindow(v);
    const id = must(
      await this.client.rpc('create_ride', {
        p: { ...v, startsAt, endsAt }
      })
    ) as string;
    const ride = await this.getRide(id);
    if (!ride) throw new Error('Rolê criado, mas não consegui abrir.');
    return ride;
  }
  async updateRide(rideId: string, input: RideInput, notice?: string | null) {
    const v = rideInput.parse(input);
    const { startsAt, endsAt } = rideWindow(v);
    must(await this.client.rpc('update_ride', { p_ride: rideId, p: { ...v, startsAt, endsAt, notice: notice ?? null } }));
  }
  async cancelRide(rideId: string, reason?: string | null) {
    must(await this.client.rpc('cancel_ride', { p_ride: rideId, p_reason: reason ?? null }));
  }
  async setRsvp(rideId: string, status: RsvpStatus) {
    const userId = await this.uid();
    must(await this.client.from('rsvps').upsert({ ride_id: rideId, user_id: userId, status }, { onConflict: 'ride_id,user_id' }));
  }
  async setAttendance(rideId: string, userId: string, attended: boolean | null) {
    const existing = must(await this.client.from('rsvps').select('user_id').eq('ride_id', rideId).eq('user_id', userId));
    if (existing.length) must(await this.client.from('rsvps').update({ attended }).eq('ride_id', rideId).eq('user_id', userId));
    else if (attended) must(await this.client.from('rsvps').insert({ ride_id: rideId, user_id: userId, status: 'nao', attended }));
  }
  async closeRide(rideId: string) {
    must(await this.client.from('rides').update({ closed_at: new Date().toISOString() }).eq('id', rideId));
  }
  async checkin(rideId: string, stopId: string, at?: string) {
    return toCheckin(must(await this.client.rpc('checkin', at ? { p_ride: rideId, p_stop: stopId, p_at: at } : { p_ride: rideId, p_stop: stopId })) as Row);
  }
  async undoCheckin(rideId: string, stopId: string) {
    must(await this.client.rpc('undo_checkin', { p_ride: rideId, p_stop: stopId }));
  }
  async kmCredits(clubId: string): Promise<KmCredit[]> {
    const rows = must(await this.client.from('km_credits').select('*').eq('club_id', clubId));
    return rows.map((r: Row) => ({ userId: r.user_id, rideId: r.ride_id, km: r.km, date: r.date }));
  }

  async listPosts(clubId: string): Promise<Post[]> {
    const rows = must(
      await this.client
        .from('posts')
        .select('*, post_likes(user_id), comments(*)')
        .eq('club_id', clubId)
        .order('created_at', { ascending: false })
        .limit(100)
    );
    return rows.map((r: Row) => ({
      id: r.id,
      clubId: r.club_id,
      authorId: r.author_id,
      kind: r.kind,
      rideId: r.ride_id,
      stopId: r.stop_id,
      title: r.title,
      text: r.text,
      place: r.place,
      photos: r.photos ?? [],
      createdAt: r.created_at,
      editedAt: r.edited_at ?? null,
      likedBy: ((r.post_likes ?? []) as Row[]).map((l) => l.user_id),
      comments: ((r.comments ?? []) as Row[])
        .map((c) => ({ id: c.id, postId: c.post_id, authorId: c.author_id, text: c.text, createdAt: c.created_at, editedAt: c.edited_at ?? null }))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    }));
  }
  async createPost(input: PostInput): Promise<Post> {
    const v = postInput.parse(input);
    const userId = await this.uid();
    const r = must(
      await this.client
        .from('posts')
        .insert({
          club_id: v.clubId,
          author_id: userId,
          kind: v.rideId && v.title ? 'role' : 'foto',
          ride_id: v.rideId,
          title: v.title,
          text: v.text,
          place: v.place,
          photos: v.photos
        })
        .select()
        .single()
    );
    return {
      id: r.id,
      clubId: r.club_id,
      authorId: r.author_id,
      kind: r.kind,
      rideId: r.ride_id,
      stopId: r.stop_id,
      title: r.title,
      text: r.text,
      place: r.place,
      photos: r.photos ?? [],
      createdAt: r.created_at,
      likedBy: [],
      comments: []
    };
  }
  async toggleLike(postId: string) {
    const userId = await this.uid();
    const del = must(await this.client.from('post_likes').delete().eq('post_id', postId).eq('user_id', userId).select());
    if (!del.length) must(await this.client.from('post_likes').insert({ post_id: postId, user_id: userId }));
  }
  async addComment(postId: string, text: string) {
    const userId = await this.uid();
    must(await this.client.from('comments').insert({ post_id: postId, author_id: userId, text: text.trim().slice(0, 500) }));
  }

  async editPost(postId: string, text: string) {
    must(await this.client.rpc('edit_post', { p_post: postId, p_text: text }));
  }
  async deletePost(postId: string) {
    must(await this.client.from('posts').delete().eq('id', postId));
  }
  async editComment(commentId: string, text: string) {
    must(await this.client.rpc('edit_comment', { p_comment: commentId, p_text: text }));
  }
  async deleteComment(commentId: string) {
    must(await this.client.from('comments').delete().eq('id', commentId));
  }

  async uploadPhoto(file: Blob, folder: 'avatars' | 'motos' | 'rides' | 'posts' | 'stops') {
    const userId = await this.uid();
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `${folder}/${userId}/${crypto.randomUUID()}.${ext}`;
    must(await this.client.storage.from('photos').upload(path, file, { contentType: file.type || 'image/jpeg', upsert: false }));
    return this.client.storage.from('photos').getPublicUrl(path).data.publicUrl;
  }

  async getMedicalCard() {
    const userId = await this.uid();
    const r = must(await this.client.from('medical_cards').select('*').eq('user_id', userId).maybeSingle());
    return r ? toCard(r) : null;
  }
  async saveMedicalCard(input: MedicalCardInput) {
    const v = medicalCardInput.parse(input);
    const userId = await this.uid();
    const r = must(
      await this.client
        .from('medical_cards')
        .upsert(
          {
            user_id: userId,
            blood_type: v.bloodType,
            health: v.health,
            emergency_name: v.emergencyName,
            emergency_phone: v.emergencyPhone,
            birth_date: v.birthDate,
            health_plan: v.healthPlan,
            updated_at: new Date().toISOString()
          },
          { onConflict: 'user_id' }
        )
        .select()
        .single()
    );
    return toCard(r);
  }
  async clubMedicalCards(clubId: string) {
    return ((must(await this.client.rpc('club_medical_cards', { p_club: clubId })) ?? []) as Row[]).map(toMemberCard);
  }
  async rideMedicalCards(rideId: string) {
    return ((must(await this.client.rpc('ride_medical_cards', { p_ride: rideId })) ?? []) as Row[]).map(toMemberCard);
  }
  async memberCardToken(clubId: string) {
    return must(await this.client.rpc('member_card_token', { p_club: clubId })) as string;
  }
  async checkMemberCard(token: string): Promise<CardCheck | null> {
    return must(await this.client.rpc('check_member_card', { p_token: token })) as CardCheck | null;
  }

  async listFriendRides() {
    return must(await this.client.from('rides').select(RIDE_SELECT).is('club_id', null).order('starts_at')).map(toRide);
  }
  // As políticas do banco já devolvem só as contas em que a pessoa está.
  async listBills(rideId?: string): Promise<Bill[]> {
    let q = this.client.from('bills').select('*, bill_shares(user_id, people, amount_cents, status)');
    if (rideId) q = q.eq('ride_id', rideId);
    return ((must(await q.order('created_at', { ascending: false }).limit(200)) ?? []) as Row[]).map(toBill);
  }
  async createBill(input: BillInput): Promise<Bill> {
    const v = billInput.parse(input);
    const id = must(await this.client.rpc('create_bill', { p: v })) as string;
    return toBill(must(await this.client.from('bills').select('*, bill_shares(user_id, people, amount_cents, status)').eq('id', id).single()));
  }
  async informBillPaid(billId: string, paid: boolean) {
    must(await this.client.rpc('inform_bill', { p_bill: billId, p_paid: paid }));
  }
  async setBillPaid(billId: string, userId: string, paid: boolean) {
    must(await this.client.rpc('set_bill_paid', { p_bill: billId, p_user: userId, p_paid: paid }));
  }
  async remindBill(billId: string) {
    return must(await this.client.rpc('remind_bill', { p_bill: billId })) as number;
  }
  async deleteBill(billId: string) {
    must(await this.client.from('bills').delete().eq('id', billId));
  }

  async listRidePeople(rideId: string): Promise<Profile[]> {
    return ((must(await this.client.rpc('ride_people', { p_ride: rideId })) ?? []) as Row[]).map(toProfile);
  }
  async friendRidePreview(token: string): Promise<FriendRidePreview | null> {
    const raw = must(await this.client.rpc('friend_ride_preview', { p_token: token.trim() })) as Row | null;
    if (!raw) return null;
    const { stops = [], ...rest } = raw;
    const list = (stops as Row[]).map((x) => ({ ...x, stayMin: null, photoUrl: null }) as Stop);
    return { ...rest, route: routeLabel({ stops: list }) } as FriendRidePreview;
  }
  async joinFriendRide(token: string) {
    return must(await this.client.rpc('join_friend_ride', { p_token: token.trim() })) as string;
  }

  async familyLink(rideId: string) {
    return must(await this.client.rpc('family_link', { p_ride: rideId })) as string;
  }
  async familyView(token: string): Promise<FamilyView | null> {
    const raw = must(await this.client.rpc('family_view', { p_token: token })) as Row | null;
    if (!raw) return null;
    if (raw.expired) {
      return {
        state: 'expirado',
        rider: { firstName: raw.riderName, avatarUrl: null },
        ride: { title: raw.rideTitle, startsAt: '', endsAt: '', origin: '', destination: '' },
        clubName: '',
        stops: [],
        companions: { count: 0, avatars: [] },
        lastUpdate: null
      };
    }
    const ride: Ride = {
      id: raw.ride.id,
      clubId: '',
      title: raw.ride.title,
      startsAt: raw.ride.startsAt,
      endsAt: raw.ride.endsAt,
      closedAt: raw.ride.closedAt,
      coverUrl: null,
      createdBy: '',
      note: null,
      roadType: 'asfalto',
      checkinsEnabled: true,
      familyLinkEnabled: true,
      stops: (raw.stops as Row[]).map((s) => ({ ...s, stayMin: null, photoUrl: null }) as Stop)
    };
    return buildFamilyView({
      ride,
      riderName: raw.riderName,
      riderAvatar: raw.riderAvatar,
      clubName: raw.clubName,
      checkins: (raw.checkins as Row[]).map((c) => ({ id: c.id, rideId: ride.id, stopId: c.stopId, userId: '', at: c.at })),
      companions: raw.companions,
      expiresAt: raw.expiresAt
    });
  }
}
