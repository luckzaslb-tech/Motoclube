import type { JoinResult, PushSubscriptionInput, RideWithRsvps, RoleApi, Session } from '../api';
import { buildFamilyView } from '../family';
import { firstName, initials } from '../format';
import { isFinished, kmCredits as computeCredits, rideDistance, rideWindow, routeLabel } from '../rides';
import { cashSummary as computeCash, monthKey } from '../finance';
import { billInput, cashEntryInput, commuteInput, docInput, duesSettingsInput, entryInput, inviteCode, medicalCardInput, monthInput, motoInput, postInput, profileInput, rideInput } from '../schemas';
import type { BillInput, CashEntryInput, CommuteInput, DocInput, DuesSettingsInput, EntryInput, MedicalCardInput, MotoInput, PostInput, ProfileInput, RideInput } from '../schemas';
import { DEFAULT_NOTIFY_PREFS, type Bill, type CardCheck, type FriendRidePreview, type MedicalCard, type MemberCard, type Profile, type CashEntry, type Checkin, type Club, type ClubRules, type Member, type Membership, type NotifyPrefs, type Post, type Ride, type RsvpStatus } from '../types';
import { buildSeed, DEMO_VERSION, type DemoDb } from './seed';

export interface KeyValueStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

export const memoryStore = (): KeyValueStore => {
  const m = new Map<string, string>();
  return { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v), remove: (k) => void m.delete(k) };
};

const KEY = 'role.demo.db';

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export class DemoError extends Error {}

/**
 * Backend falso, guardado no aparelho. Serve para testar o app inteiro sem
 * servidor e é a referência de comportamento para o SupabaseApi.
 */
export class DemoApi implements RoleApi {
  readonly mode = 'demo' as const;
  private db: DemoDb;
  private listeners = new Set<(s: Session | null) => void>();

  constructor(
    private store: KeyValueStore,
    private opts: { assetBase?: string; now?: () => Date; fileToUrl?: (b: Blob) => Promise<string> } = {}
  ) {
    const saved = store.get(KEY);
    const parsed = saved ? (JSON.parse(saved) as DemoDb) : null;
    this.db = parsed && parsed.version === DEMO_VERSION ? parsed : buildSeed(opts.assetBase, this.now());
    this.save();
  }

  private now = () => this.opts.now?.() ?? new Date();
  private save() {
    this.store.set(KEY, JSON.stringify(this.db));
  }
  private me(): string {
    if (!this.db.me) throw new DemoError('Entre na sua conta primeiro.');
    return this.db.me;
  }
  private membership(clubId: string, userId = this.me()) {
    return this.db.memberships.find((m) => m.clubId === clubId && m.userId === userId);
  }
  private requireMember(clubId: string) {
    const m = this.membership(clubId);
    if (!m || m.status !== 'ativo') throw new DemoError('Só membros do clube podem fazer isso.');
    return m;
  }
  private requireDirector(clubId: string) {
    const m = this.requireMember(clubId);
    if (m.role === 'membro') throw new DemoError('Só diretores podem fazer isso.');
    return m;
  }
  private club(clubId: string): Club {
    const c = this.db.clubs.find((x) => x.id === clubId);
    if (!c) throw new DemoError('Clube não encontrado.');
    return c;
  }
  private ride(rideId: string): Ride {
    const r = this.db.rides.find((x) => x.id === rideId);
    if (!r) throw new DemoError('Rolê não encontrado.');
    return r;
  }
  /** Rolê de clube: só membros. Rolê entre amigos: quem organizou e quem entrou pelo link. */
  private requireRide(r: Ride) {
    if (r.clubId) return void this.requireMember(r.clubId);
    const me = this.me();
    if (r.createdBy !== me && !this.db.rsvps.some((x) => x.rideId === r.id && x.userId === me)) throw new DemoError('Rolê não encontrado.');
  }
  private withRsvps(r: Ride): RideWithRsvps {
    return {
      ...r,
      rsvps: this.db.rsvps.filter((x) => x.rideId === r.id),
      checkins: this.db.checkins.filter((x) => x.rideId === r.id)
    };
  }
  private emit() {
    const s = this.sessionNow();
    for (const l of this.listeners) l(s);
  }
  private sessionNow(): Session | null {
    return this.db.me ? { userId: this.db.me, email: `${this.db.me}@demo.role` } : null;
  }

  /** Só no demo: entrar como um dos membros de exemplo. */
  signInAs(userId: string) {
    this.db.me = userId;
    this.save();
    this.emit();
  }

  /** Só no demo: volta tudo ao estado inicial. */
  reset() {
    this.db = buildSeed(this.opts.assetBase, this.now());
    this.save();
    this.emit();
  }

  async getSession() {
    return this.sessionNow();
  }
  onSessionChange(cb: (s: Session | null) => void) {
    this.listeners.add(cb);
    return () => void this.listeners.delete(cb);
  }
  async signInWithEmail(email: string) {
    // No demo o e-mail vira um usuário novo, sem clube.
    const id = email.trim().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20) || uid();
    if (!this.db.profiles.some((p) => p.id === id)) {
      this.db.profiles.push({ id, name: firstName(email.split('@')[0] ?? 'Piloto'), city: null, avatarUrl: null });
    }
    this.signInAs(id);
  }
  async signUpWithPassword(email: string) {
    await this.signInWithEmail(email);
    return { needsConfirmation: false };
  }
  async signInWithPassword(email: string) {
    await this.signInWithEmail(email);
  }
  async sendPasswordReset() {}
  async updatePassword() {}
  async signInWithGoogle() {
    this.signInAs('rafael');
  }
  async signOut() {
    this.db.me = null;
    this.save();
    this.emit();
  }

  async getProfile(userId: string) {
    return this.db.profiles.find((p) => p.id === userId) ?? null;
  }
  async updateProfile(input: ProfileInput) {
    const v = profileInput.parse(input);
    const me = this.me();
    const p = this.db.profiles.find((x) => x.id === me);
    if (!p) throw new DemoError('Perfil não encontrado.');
    Object.assign(p, v);
    this.save();
    return { ...p };
  }
  async listMotos(userId: string) {
    return this.db.motos.filter((m) => m.userId === userId);
  }
  async saveMoto(input: MotoInput) {
    const v = motoInput.parse(input);
    const me = this.me();
    let moto = v.id ? this.db.motos.find((m) => m.id === v.id && m.userId === me) : undefined;
    const fields = { model: v.model, nickname: v.nickname, style: v.style, color: v.color, year: v.year, odometerKm: v.odometerKm, photoUrl: v.photoUrl, plan: v.plan };
    if (!moto) {
      moto = { id: uid(), userId: me, ...fields, primary: !this.db.motos.some((m) => m.userId === me) };
      this.db.motos.push(moto);
    } else {
      Object.assign(moto, fields);
    }
    this.save();
    return { ...moto };
  }
  async setPrimaryMoto(motoId: string) {
    const me = this.me();
    if (!this.db.motos.some((m) => m.id === motoId && m.userId === me)) throw new DemoError('Moto não encontrada.');
    for (const m of this.db.motos) if (m.userId === me) m.primary = m.id === motoId;
    this.save();
  }
  async deleteMoto(motoId: string) {
    const me = this.me();
    const moto = this.db.motos.find((m) => m.id === motoId && m.userId === me);
    if (!moto) throw new DemoError('Moto não encontrada.');
    this.db.motos = this.db.motos.filter((m) => m !== moto);
    this.db.entries = this.db.entries.filter((e) => e.motoId !== motoId);
    this.db.docs = this.db.docs.filter((d) => d.motoId !== motoId);
    const gone = new Set(this.db.commutes.filter((c) => c.motoId === motoId).map((c) => c.id));
    this.db.commutes = this.db.commutes.filter((c) => !gone.has(c.id));
    this.db.commuteLogs = this.db.commuteLogs.filter((l) => !gone.has(l.commuteId));
    const rest = this.db.motos.filter((m) => m.userId === me);
    if (moto.primary && rest[0] && !rest.some((m) => m.primary)) rest[0].primary = true;
    this.save();
  }

  async listEntries() {
    const me = this.me();
    return this.db.entries.filter((e) => e.userId === me).map((e) => ({ ...e, items: [...e.items] }));
  }
  async saveEntry(input: EntryInput) {
    const v = entryInput.parse(input);
    const me = this.me();
    const moto = this.db.motos.find((m) => m.id === v.motoId && m.userId === me);
    if (!moto) throw new DemoError('Moto não encontrada.');
    const fields = {
      motoId: v.motoId,
      kind: v.kind,
      date: v.date,
      odometerKm: v.odometerKm,
      costCents: v.costCents,
      liters: v.kind === 'abastecimento' ? v.liters : null,
      fullTank: v.kind === 'abastecimento' ? v.fullTank : false,
      items: v.kind === 'manutencao' ? v.items : [],
      note: v.note
    };
    let entry = v.id ? this.db.entries.find((e) => e.id === v.id && e.userId === me) : undefined;
    if (!entry) {
      entry = { id: uid(), userId: me, createdAt: this.now().toISOString(), ...fields };
      this.db.entries.push(entry);
    } else {
      Object.assign(entry, fields);
    }
    if (v.odometerKm != null && (moto.odometerKm == null || v.odometerKm > moto.odometerKm)) moto.odometerKm = v.odometerKm;
    this.save();
    return { ...entry, items: [...entry.items] };
  }
  async deleteEntry(entryId: string) {
    const me = this.me();
    this.db.entries = this.db.entries.filter((e) => !(e.id === entryId && e.userId === me));
    this.save();
  }
  async listDocs() {
    const me = this.me();
    return this.db.docs.filter((d) => d.userId === me).map((d) => ({ ...d }));
  }
  async saveDoc(input: DocInput) {
    const v = docInput.parse(input);
    const me = this.me();
    if (v.motoId && !this.db.motos.some((m) => m.id === v.motoId && m.userId === me)) throw new DemoError('Moto não encontrada.');
    const fields = { motoId: v.kind === 'cnh' ? null : v.motoId, kind: v.kind, title: v.kind === 'outro' ? v.title : null, dueDate: v.dueDate, note: v.note };
    let doc = v.id ? this.db.docs.find((d) => d.id === v.id && d.userId === me) : undefined;
    if (!doc) {
      doc = { id: uid(), userId: me, ...fields };
      this.db.docs.push(doc);
    } else {
      Object.assign(doc, fields);
    }
    this.save();
    return { ...doc };
  }
  async deleteDoc(docId: string) {
    const me = this.me();
    this.db.docs = this.db.docs.filter((d) => !(d.id === docId && d.userId === me));
    this.save();
  }

  async listCommutes() {
    const me = this.me();
    return this.db.commutes.filter((c) => c.userId === me).map((c) => ({ ...c, days: [...c.days] }));
  }
  async saveCommute(input: CommuteInput) {
    const v = commuteInput.parse(input);
    const me = this.me();
    if (!this.db.motos.some((m) => m.id === v.motoId && m.userId === me)) throw new DemoError('Moto não encontrada.');
    const fields = { motoId: v.motoId, name: v.name, kmPerDay: v.kmPerDay, days: [...new Set(v.days)].sort(), remindAt: v.remindAt, active: v.active, stops: v.stops, roundTrip: v.roundTrip, departAt: v.departAt, minutes: v.minutes };
    let c = v.id ? this.db.commutes.find((x) => x.id === v.id && x.userId === me) : undefined;
    if (!c) {
      const t = this.now();
      const startsOn = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
      c = { id: uid(), userId: me, startsOn, ...fields };
      // Do mais novo para o mais antigo, como o banco devolve.
      this.db.commutes.unshift(c);
    } else {
      Object.assign(c, fields);
    }
    this.save();
    return { ...c, days: [...c.days] };
  }
  async deleteCommute(commuteId: string) {
    const me = this.me();
    this.db.commutes = this.db.commutes.filter((c) => !(c.id === commuteId && c.userId === me));
    this.db.commuteLogs = this.db.commuteLogs.filter((l) => l.commuteId !== commuteId);
    this.save();
  }
  async listCommuteLogs() {
    const me = this.me();
    return this.db.commuteLogs.filter((l) => l.userId === me).map((l) => ({ ...l }));
  }
  async answerCommute(commuteId: string, date: string, done: boolean) {
    const me = this.me();
    const c = this.db.commutes.find((x) => x.id === commuteId && x.userId === me);
    if (!c) throw new DemoError('Trajeto não encontrado.');
    const moto = this.db.motos.find((m) => m.id === c.motoId && m.userId === me);
    let log = this.db.commuteLogs.find((l) => l.commuteId === commuteId && l.date === date);
    // Tira o que a resposta anterior tinha somado e soma o da nova.
    const before = log?.km ?? 0;
    const km = done ? c.kmPerDay : 0;
    if (moto && moto.odometerKm != null) moto.odometerKm = Math.max(0, moto.odometerKm - before + km);
    if (!log) {
      log = { id: uid(), commuteId, userId: me, date, done, km };
      this.db.commuteLogs.push(log);
    } else {
      Object.assign(log, { done, km });
    }
    this.save();
    return { ...log };
  }

  // No demo não há servidor para mandar push; o lembrete fica no app.
  async savePushSubscription(_sub: PushSubscriptionInput) {}
  async deletePushSubscription(_endpoint: string) {}
  private prefs = new Map<string, NotifyPrefs>();
  async getNotifyPrefs(): Promise<NotifyPrefs> {
    return { ...(this.prefs.get(this.me()) ?? DEFAULT_NOTIFY_PREFS) };
  }
  async saveNotifyPrefs(prefs: NotifyPrefs) {
    this.prefs.set(this.me(), { ...prefs });
  }

  async deleteAccount() {
    const me = this.me();
    for (const m of this.db.memberships.filter((x) => x.userId === me && x.role === 'presidente')) {
      const others = this.db.memberships.filter((x) => x.clubId === m.clubId && x.status === 'ativo' && x.userId !== me);
      if (others.length) throw new DemoError(`Passe a presidência do ${this.club(m.clubId).name} para outro membro antes de apagar a conta.`);
      this.dropClub(m.clubId);
    }
    for (const r of this.db.rides.filter((x) => x.createdBy === me)) {
      const pres = this.db.memberships.find((x) => x.clubId === r.clubId && x.role === 'presidente' && x.userId !== me);
      if (pres) r.createdBy = pres.userId;
    }
    this.db.rides = this.db.rides.filter((r) => r.createdBy !== me);
    const rideIds = new Set(this.db.rides.map((r) => r.id));
    this.db.profiles = this.db.profiles.filter((p) => p.id !== me);
    this.db.motos = this.db.motos.filter((m) => m.userId !== me);
    this.db.memberships = this.db.memberships.filter((m) => m.userId !== me);
    this.db.rsvps = this.db.rsvps.filter((x) => x.userId !== me && rideIds.has(x.rideId));
    this.db.checkins = this.db.checkins.filter((x) => x.userId !== me && rideIds.has(x.rideId));
    this.db.familyLinks = this.db.familyLinks.filter((x) => x.userId !== me);
    this.db.medicalCards = this.db.medicalCards.filter((x) => x.userId !== me);
    this.db.cardTokens = this.db.cardTokens.filter((x) => x.userId !== me);
    this.db.bills = this.db.bills.filter((b) => b.payerId !== me && rideIds.has(b.rideId));
    for (const b of this.db.bills) b.shares = b.shares.filter((s) => s.userId !== me);
    this.db.posts = this.db.posts.filter((p) => p.authorId !== me);
    for (const p of this.db.posts) {
      p.likedBy = p.likedBy.filter((u) => u !== me);
      p.comments = p.comments.filter((c) => c.authorId !== me);
    }
    this.db.me = null;
    this.save();
    this.emit();
  }
  private dropClub(clubId: string) {
    const rideIds = new Set(this.db.rides.filter((r) => r.clubId === clubId).map((r) => r.id));
    this.db.clubs = this.db.clubs.filter((c) => c.id !== clubId);
    this.db.memberships = this.db.memberships.filter((m) => m.clubId !== clubId);
    this.db.rides = this.db.rides.filter((r) => !rideIds.has(r.id));
    this.db.rsvps = this.db.rsvps.filter((x) => !rideIds.has(x.rideId));
    this.db.checkins = this.db.checkins.filter((x) => !rideIds.has(x.rideId));
    this.db.posts = this.db.posts.filter((p) => p.clubId !== clubId);
    this.db.bills = this.db.bills.filter((b) => !rideIds.has(b.rideId));
  }
  /** Quem sai do clube deixa de constar nos rolês que ainda não aconteceram. */
  private dropFromUpcoming(clubId: string, userId: string) {
    const now = this.now().getTime();
    const upcoming = new Set(this.db.rides.filter((r) => r.clubId === clubId && !r.closedAt && Date.parse(r.endsAt) > now).map((r) => r.id));
    this.db.rsvps = this.db.rsvps.filter((x) => !(x.userId === userId && upcoming.has(x.rideId)));
    this.db.familyLinks = this.db.familyLinks.filter((x) => !(x.userId === userId && upcoming.has(x.rideId)));
  }

  async myMemberships() {
    const me = this.db.me;
    if (!me) return [];
    return this.db.memberships
      .filter((m) => m.userId === me)
      // Cópia: o objeto guardado muda no lugar, e a tela precisa ver um novo para atualizar.
      .map((m) => {
        const c = this.club(m.clubId);
        return { ...m, club: { ...c, rules: { ...c.rules } } };
      });
  }
  async getClub(clubId: string) {
    const c = this.db.clubs.find((x) => x.id === clubId);
    return c ? { ...c, rules: { ...c.rules } } : null;
  }
  async invitePreview(code: string) {
    const club = this.db.clubs.find((c) => c.inviteCode === code.trim().toUpperCase());
    if (!club) return null;
    const active = this.db.memberships.filter((m) => m.clubId === club.id && m.status === 'ativo');
    const profiles = active
      .map((m) => this.db.profiles.find((p) => p.id === m.userId))
      .filter((p): p is NonNullable<typeof p> => !!p)
      .filter((p) => p.avatarUrl);
    const now = this.now();
    const next = this.db.rides
      .filter((r) => r.clubId === club.id && !isFinished(r, now))
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
    const president = active.find((m) => m.role === 'presidente');
    const inviter = president ? this.db.profiles.find((p) => p.id === president.userId) : undefined;
    return {
      club: { id: club.id, name: club.name, initials: club.initials, city: club.city, foundedYear: club.foundedYear, description: club.description, coverUrl: club.coverUrl, badgeColor: club.badgeColor },
      memberCount: active.length,
      memberPreview: profiles.slice(2, 6).map((p) => ({ firstName: firstName(p.name), avatarUrl: p.avatarUrl })),
      nextRide: next ? { title: next.title, startsAt: next.startsAt } : null,
      inviter: inviter ? { name: inviter.name, avatarUrl: inviter.avatarUrl } : null
    };
  }
  async joinClub(code: string, note: string | null = null): Promise<JoinResult> {
    const me = this.me();
    const club = this.db.clubs.find((c) => c.inviteCode === code.trim().toUpperCase());
    if (!club) throw new DemoError('Esse código não é de nenhum clube.');
    const existing = this.membership(club.id, me);
    if (existing) return { clubId: club.id, status: existing.status };
    const status: Membership['status'] = club.rules.approveJoins ? 'pendente' : 'ativo';
    this.db.memberships.push({ clubId: club.id, userId: me, role: 'membro', status, joinedAt: this.now().toISOString(), note: note ?? 'Pediu pelo link' });
    this.save();
    return { clubId: club.id, status };
  }
  async createClub(input: { name: string; city: string | null; code: string }) {
    const me = this.me();
    const code = inviteCode.parse(input.code);
    if (this.db.clubs.some((c) => c.inviteCode === code)) throw new DemoError('Esse código já é de outro clube.');
    const id = uid();
    this.db.clubs.push({
      id,
      name: input.name.trim(),
      initials: initials(input.name),
      city: input.city,
      foundedYear: this.now().getFullYear(),
      description: null,
      coverUrl: null,
      badgeColor: null,
      inviteCode: code,
      rules: { approveJoins: true, ridesMembersOnly: true, familyLinks: true },
      planName: 'Clube · até 50 membros',
      planRenewsAt: null,
      dues: { amountCents: null, dueDay: 10, pixKey: null }
    });
    this.db.memberships.push({ clubId: id, userId: me, role: 'presidente', status: 'ativo', joinedAt: this.now().toISOString(), note: null });
    this.save();
    return id;
  }
  async listMembers(clubId: string, status: Membership['status'] = 'ativo'): Promise<Member[]> {
    this.requireMember(clubId);
    const order = { presidente: 0, diretor: 1, membro: 2 };
    return this.db.memberships
      .filter((m) => m.clubId === clubId && m.status === status)
      .map((m) => ({
        ...m,
        profile: this.db.profiles.find((p) => p.id === m.userId) ?? { id: m.userId, name: '?', city: null, avatarUrl: null },
        moto: this.db.motos.find((x) => x.userId === m.userId && x.primary) ?? null
      }))
      .sort((a, b) => order[a.role] - order[b.role] || a.joinedAt.localeCompare(b.joinedAt));
  }
  async approveMember(clubId: string, userId: string) {
    this.requireDirector(clubId);
    const m = this.membership(clubId, userId);
    if (m) {
      m.status = 'ativo';
      m.joinedAt = this.now().toISOString();
    }
    this.save();
  }
  async declineMember(clubId: string, userId: string) {
    this.requireDirector(clubId);
    this.db.memberships = this.db.memberships.filter((m) => !(m.clubId === clubId && m.userId === userId && m.status === 'pendente'));
    this.save();
  }
  async removeMember(clubId: string, userId: string) {
    const me = this.me();
    const target = this.membership(clubId, userId);
    if (!target) return;
    if (userId === me) throw new DemoError('Para sair do clube, use Sair do clube no perfil.');
    const mine = this.requireDirector(clubId);
    if (target.status === 'ativo') {
      if (target.role === 'presidente') throw new DemoError('O presidente não pode ser tirado do clube.');
      if (target.role === 'diretor' && mine.role !== 'presidente') throw new DemoError('Só o presidente tira um diretor.');
    }
    this.db.memberships = this.db.memberships.filter((m) => m !== target);
    this.dropFromUpcoming(clubId, userId);
    this.save();
  }
  private requirePresident(clubId: string) {
    const m = this.requireMember(clubId);
    if (m.role !== 'presidente') throw new DemoError('Só o presidente pode fazer isso.');
  }
  private activeTarget(clubId: string, userId: string) {
    if (userId === this.me()) throw new DemoError('Escolha outro membro.');
    const t = this.membership(clubId, userId);
    if (!t || t.status !== 'ativo') throw new DemoError('Membro não encontrado.');
    return t;
  }
  async setMemberRole(clubId: string, userId: string, role: 'diretor' | 'membro') {
    this.requirePresident(clubId);
    this.activeTarget(clubId, userId).role = role;
    this.save();
  }
  async transferPresidency(clubId: string, userId: string) {
    this.requirePresident(clubId);
    this.activeTarget(clubId, userId).role = 'presidente';
    const mine = this.membership(clubId);
    if (mine) mine.role = 'diretor';
    this.save();
  }
  async leaveClub(clubId: string) {
    const me = this.me();
    const mine = this.membership(clubId);
    if (!mine) return;
    if (mine.role === 'presidente') {
      if (this.db.memberships.some((m) => m.clubId === clubId && m.status === 'ativo' && m.userId !== me)) {
        throw new DemoError('Passe a presidência para outro membro antes de sair.');
      }
      this.dropClub(clubId);
    } else {
      this.db.memberships = this.db.memberships.filter((m) => m !== mine);
      this.dropFromUpcoming(clubId, me);
    }
    this.save();
  }
  async updateDues(clubId: string, settings: DuesSettingsInput) {
    this.requireDirector(clubId);
    const v = duesSettingsInput.parse(settings);
    const c = this.club(clubId);
    // O primeiro mês cobrado fica guardado: antes dele ninguém deve nada.
    const since = c.dues.since ?? (v.amountCents != null ? monthKey(this.now()) : null);
    c.dues = { amountCents: v.amountCents, dueDay: v.dueDay, pixKey: v.pixKey, since };
    this.save();
    return { ...c };
  }
  async listDues(clubId: string, month?: string) {
    const m = this.requireMember(clubId);
    return this.db.duesPayments
      .filter((p) => p.clubId === clubId && (!month || p.month === month) && (m.role !== 'membro' || p.userId === m.userId))
      .map((p) => ({ ...p }))
      .sort((a, b) => b.month.localeCompare(a.month));
  }
  async informDuesPaid(clubId: string, month: string) {
    const me = this.me();
    this.requireMember(clubId);
    const amount = this.club(clubId).dues.amountCents;
    if (amount == null) throw new DemoError('O clube ainda não definiu a mensalidade.');
    const mk = monthInput.parse(month);
    if (this.db.duesPayments.some((p) => p.clubId === clubId && p.userId === me && p.month === mk)) return;
    this.db.duesPayments.push({ clubId, userId: me, month: mk, amountCents: amount, status: 'informado', informedAt: this.now().toISOString(), confirmedAt: null });
    this.save();
  }
  async setDuesPaid(clubId: string, userId: string, month: string, paid: boolean) {
    this.requireDirector(clubId);
    const mk = monthInput.parse(month);
    const t = this.membership(clubId, userId);
    if (!t || t.status !== 'ativo') throw new DemoError('Membro não encontrado.');
    const i = this.db.duesPayments.findIndex((p) => p.clubId === clubId && p.userId === userId && p.month === mk);
    if (!paid) {
      if (i >= 0) this.db.duesPayments.splice(i, 1);
    } else {
      const amount = this.db.duesPayments[i]?.amountCents ?? this.club(clubId).dues.amountCents;
      if (amount == null) throw new DemoError('Defina o valor da mensalidade primeiro.');
      const row = { clubId, userId, month: mk, amountCents: amount, status: 'confirmado' as const, informedAt: this.db.duesPayments[i]?.informedAt ?? null, confirmedAt: this.now().toISOString() };
      if (i >= 0) this.db.duesPayments[i] = row;
      else this.db.duesPayments.push(row);
    }
    this.save();
  }
  async listCash(clubId: string) {
    this.requireMember(clubId);
    return this.db.cashEntries
      .filter((e) => e.clubId === clubId)
      .map((e) => ({ ...e }))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }
  async addCashEntry(input: CashEntryInput) {
    const v = cashEntryInput.parse(input);
    this.requireDirector(v.clubId);
    const e: CashEntry = { id: uid(), clubId: v.clubId, kind: v.kind, amountCents: v.amountCents, description: v.description, date: v.date, createdBy: this.me(), createdAt: this.now().toISOString() };
    this.db.cashEntries.push(e);
    this.save();
    return { ...e };
  }
  async deleteCashEntry(entryId: string) {
    const e = this.db.cashEntries.find((x) => x.id === entryId);
    if (!e) return;
    this.requireDirector(e.clubId);
    this.db.cashEntries = this.db.cashEntries.filter((x) => x !== e);
    this.save();
  }
  async cashSummary(clubId: string) {
    this.requireMember(clubId);
    return computeCash(
      this.db.cashEntries.filter((e) => e.clubId === clubId),
      this.db.duesPayments.filter((p) => p.clubId === clubId)
    );
  }

  async updateRules(clubId: string, rules: ClubRules) {
    this.requireDirector(clubId);
    const c = this.club(clubId);
    c.rules = { ...rules };
    this.save();
    return { ...c };
  }

  async updateClubBadge(clubId: string, color: string | null) {
    this.requireDirector(clubId);
    if (color != null && !/^#[0-9a-fA-F]{6}$/.test(color)) throw new DemoError('Cor inválida.');
    const c = this.club(clubId);
    c.badgeColor = color;
    this.save();
    return { ...c };
  }

  async listRides(clubId: string) {
    this.requireMember(clubId);
    return this.db.rides
      .filter((r) => r.clubId === clubId)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .map((r) => this.withRsvps(r));
  }
  async getRide(rideId: string) {
    const r = this.db.rides.find((x) => x.id === rideId);
    if (!r) return null;
    // Rolê entre amigos de que a pessoa não participa: como se não existisse.
    if (!r.clubId && r.createdBy !== this.me() && !this.db.rsvps.some((x) => x.rideId === r.id && x.userId === this.db.me)) return null;
    this.requireRide(r);
    return this.withRsvps(r);
  }
  async createRide(input: RideInput) {
    const v = rideInput.parse(input);
    const me = this.me();
    if (v.clubId) this.requireMember(v.clubId);
    const { startsAt, endsAt } = rideWindow(v);
    const id = uid();
    const ride: Ride = {
      id,
      clubId: v.clubId,
      title: v.title,
      startsAt,
      endsAt,
      coverUrl: v.coverUrl,
      createdBy: me,
      note: v.note,
      roadType: v.roadType,
      checkinsEnabled: v.checkinsEnabled,
      familyLinkEnabled: v.familyLinkEnabled,
      closedAt: null,
      cancelledAt: null,
      inviteToken: v.clubId ? null : uid() + uid(),
      stops: v.stops.map((s, i) => ({ ...s, id: `${id}-s${i}`, position: i }))
    };
    this.db.rides.push(ride);
    // Quem cria o rolê vai nele.
    this.db.rsvps.push({ rideId: id, userId: me, status: 'vou', attended: null, updatedAt: this.now().toISOString() });
    this.save();
    return ride;
  }
  async setRsvp(rideId: string, status: RsvpStatus) {
    const me = this.me();
    const r = this.ride(rideId);
    this.requireRide(r);
    const row = this.db.rsvps.find((x) => x.rideId === rideId && x.userId === me);
    if (row) Object.assign(row, { status, updatedAt: this.now().toISOString() });
    else this.db.rsvps.push({ rideId, userId: me, status, attended: null, updatedAt: this.now().toISOString() });
    this.save();
  }
  private canManage(r: Ride) {
    if (!r.clubId) {
      if (r.createdBy !== this.me()) throw new DemoError('Só quem organizou pode fazer isso.');
      return;
    }
    const m = this.requireMember(r.clubId);
    if (r.createdBy !== m.userId && m.role === 'membro') throw new DemoError('Só quem organizou ou um diretor pode fazer isso.');
  }
  async setAttendance(rideId: string, userId: string, attended: boolean | null) {
    const r = this.ride(rideId);
    this.canManage(r);
    const row = this.db.rsvps.find((x) => x.rideId === rideId && x.userId === userId);
    if (row) row.attended = attended;
    else if (attended) this.db.rsvps.push({ rideId, userId, status: 'nao', attended, updatedAt: this.now().toISOString() });
    this.save();
  }
  async updateRide(rideId: string, input: RideInput, notice?: string | null) {
    const v = rideInput.parse(input);
    const r = this.ride(rideId);
    this.canManage(r);
    if (r.closedAt || isFinished(r, this.now())) throw new DemoError('Esse rolê já terminou ou foi cancelado.');
    const { startsAt, endsAt } = rideWindow(v);
    const kept = new Set(v.stops.map((s) => s.id).filter(Boolean));
    Object.assign(r, {
      title: v.title,
      startsAt,
      endsAt,
      coverUrl: v.coverUrl,
      note: v.note,
      roadType: v.roadType,
      checkinsEnabled: v.checkinsEnabled,
      familyLinkEnabled: v.familyLinkEnabled,
      stops: v.stops.map((s, i) => ({ ...s, id: s.id || `${rideId}-${uid()}`, position: i }))
    });
    this.db.checkins = this.db.checkins.filter((c) => c.rideId !== rideId || kept.has(c.stopId));
    for (const l of this.db.familyLinks) if (l.rideId === rideId) l.expiresAt = endsAt;
    if (notice?.trim()) this.notice(r, `Rolê remarcado: ${v.title}`, notice.trim().slice(0, 300));
    this.save();
  }
  async cancelRide(rideId: string, reason?: string | null) {
    const r = this.ride(rideId);
    this.canManage(r);
    if (r.closedAt || isFinished(r, this.now())) throw new DemoError('Esse rolê já terminou ou foi cancelado.');
    const now = this.now().toISOString();
    r.cancelledAt = now;
    r.closedAt = now;
    r.cancelReason = reason?.trim().slice(0, 300) || null;
    this.notice(r, `Rolê cancelado: ${r.title}`, r.cancelReason);
    this.save();
  }
  private notice(r: Ride, title: string, text: string | null) {
    // Rolê entre amigos não tem feed; o aviso vai só por push.
    if (!r.clubId) return;
    this.db.posts.push({
      id: uid(),
      clubId: r.clubId,
      authorId: this.me(),
      kind: 'aviso',
      rideId: r.id,
      stopId: null,
      title,
      text,
      place: null,
      photos: [],
      createdAt: this.now().toISOString(),
      likedBy: [],
      comments: []
    });
  }
  async closeRide(rideId: string) {
    const r = this.ride(rideId);
    this.canManage(r);
    r.closedAt = this.now().toISOString();
    this.save();
  }
  async checkin(rideId: string, stopId: string, at?: string): Promise<Checkin> {
    const me = this.me();
    const r = this.ride(rideId);
    this.requireRide(r);
    // Sem sinal, o app manda depois com a hora do toque; vale se o toque foi antes de encerrar.
    const when = at && new Date(at) < this.now() ? new Date(at) : this.now();
    if (r.closedAt && when >= new Date(r.closedAt)) throw new DemoError('O check-in só vale durante o rolê.');
    const stop = r.stops.find((s) => s.id === stopId);
    if (!stop) throw new DemoError('Parada não encontrada.');
    const existing = this.db.checkins.find((c) => c.rideId === rideId && c.stopId === stopId && c.userId === me);
    if (existing) return existing;
    const ck: Checkin = { id: uid(), rideId, stopId, userId: me, at: when.toISOString() };
    this.db.checkins.push(ck);
    if (r.clubId) this.db.posts.push({
      id: uid(),
      clubId: r.clubId,
      authorId: me,
      kind: 'checkin',
      rideId,
      stopId,
      title: null,
      text: null,
      place: stop.name,
      photos: [],
      createdAt: ck.at,
      likedBy: [],
      comments: []
    });
    this.save();
    return ck;
  }
  async undoCheckin(rideId: string, stopId: string) {
    const me = this.me();
    const r = this.ride(rideId);
    this.requireRide(r);
    if (r.closedAt || this.now() >= new Date(r.endsAt)) throw new DemoError('O rolê já terminou.');
    this.db.checkins = this.db.checkins.filter((c) => !(c.rideId === rideId && c.stopId === stopId && c.userId === me));
    this.db.posts = this.db.posts.filter((p) => !(p.kind === 'checkin' && p.rideId === rideId && p.stopId === stopId && p.authorId === me));
    this.save();
  }
  async kmCredits(clubId: string) {
    this.requireMember(clubId);
    const rides = this.db.rides.filter((r) => r.clubId === clubId);
    const ids = new Set(rides.map((r) => r.id));
    return computeCredits(rides, this.db.rsvps.filter((r) => ids.has(r.rideId)), this.now());
  }

  async listPosts(clubId: string) {
    this.requireMember(clubId);
    return this.db.posts
      .filter((p) => p.clubId === clubId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((p) => ({ ...p, likedBy: [...p.likedBy], comments: [...p.comments] }));
  }
  async createPost(input: PostInput): Promise<Post> {
    const v = postInput.parse(input);
    const me = this.me();
    this.requireMember(v.clubId);
    const post: Post = {
      id: uid(),
      clubId: v.clubId,
      authorId: me,
      kind: v.rideId && v.title ? 'role' : 'foto',
      rideId: v.rideId,
      stopId: null,
      title: v.title,
      text: v.text,
      place: v.place,
      photos: v.photos,
      createdAt: this.now().toISOString(),
      likedBy: [],
      comments: []
    };
    this.db.posts.push(post);
    this.save();
    return post;
  }
  async toggleLike(postId: string) {
    const me = this.me();
    const p = this.db.posts.find((x) => x.id === postId);
    if (!p) return;
    this.requireMember(p.clubId);
    p.likedBy = p.likedBy.includes(me) ? p.likedBy.filter((x) => x !== me) : [...p.likedBy, me];
    this.save();
  }
  async addComment(postId: string, text: string) {
    const me = this.me();
    const p = this.db.posts.find((x) => x.id === postId);
    const t = text.trim();
    if (!p || !t) return;
    this.requireMember(p.clubId);
    p.comments.push({ id: uid(), postId, authorId: me, text: t.slice(0, 500), createdAt: this.now().toISOString() });
    this.save();
  }

  async editPost(postId: string, text: string) {
    const me = this.me();
    const p = this.db.posts.find((x) => x.id === postId);
    if (!p || p.authorId !== me || (p.kind !== 'foto' && p.kind !== 'role')) throw new DemoError('Só quem publicou edita o post.');
    if (text.length > 1000) throw new DemoError('Texto muito longo.');
    p.text = text.trim() || null;
    p.editedAt = this.now().toISOString();
    this.save();
  }
  async deletePost(postId: string) {
    const me = this.me();
    const p = this.db.posts.find((x) => x.id === postId);
    if (!p) return;
    const m = this.requireMember(p.clubId);
    if (p.authorId !== me && m.role === 'membro') throw new DemoError('Só quem publicou ou um diretor apaga o post.');
    this.db.posts = this.db.posts.filter((x) => x !== p);
    this.save();
  }
  private findComment(commentId: string) {
    for (const p of this.db.posts) {
      const c = p.comments.find((x) => x.id === commentId);
      if (c) return { p, c };
    }
    return null;
  }
  async editComment(commentId: string, text: string) {
    const f = this.findComment(commentId);
    const t = text.trim();
    if (!f || f.c.authorId !== this.me()) throw new DemoError('Só quem escreveu edita o comentário.');
    if (!t || t.length > 500) throw new DemoError('O comentário precisa ter de 1 a 500 letras.');
    f.c.text = t;
    f.c.editedAt = this.now().toISOString();
    this.save();
  }
  async deleteComment(commentId: string) {
    const f = this.findComment(commentId);
    if (!f) return;
    const m = this.requireMember(f.p.clubId);
    if (f.c.authorId !== this.me() && m.role === 'membro') throw new DemoError('Só quem escreveu ou um diretor apaga o comentário.');
    f.p.comments = f.p.comments.filter((x) => x !== f.c);
    this.save();
  }

  async uploadPhoto(file: Blob) {
    if (this.opts.fileToUrl) return this.opts.fileToUrl(file);
    throw new DemoError('Envio de fotos indisponível aqui.');
  }

  async familyLink(rideId: string) {
    const me = this.me();
    const r = this.ride(rideId);
    this.requireRide(r);
    if ((r.clubId && !this.club(r.clubId).rules.familyLinks) || !r.familyLinkEnabled) throw new DemoError('O link para a família está desligado neste rolê.');
    const existing = this.db.familyLinks.find((l) => l.rideId === rideId && l.userId === me);
    if (existing) return existing.token;
    const token = uid() + uid();
    this.db.familyLinks.push({ token, rideId, userId: me, createdAt: this.now().toISOString(), expiresAt: r.endsAt });
    this.save();
    return token;
  }
  async familyView(token: string) {
    const link = this.db.familyLinks.find((l) => l.token === token);
    if (!link) return null;
    const ride = this.db.rides.find((r) => r.id === link.rideId);
    const rider = this.db.profiles.find((p) => p.id === link.userId);
    if (!ride || !rider) return null;
    const others = this.db.rsvps
      .filter((x) => x.rideId === ride.id && x.status === 'vou' && x.userId !== link.userId)
      .map((x) => this.db.profiles.find((p) => p.id === x.userId))
      .filter((p): p is NonNullable<typeof p> => !!p);
    return buildFamilyView(
      {
        ride,
        riderName: rider.name,
        riderAvatar: rider.avatarUrl,
        clubName: ride.clubId ? this.club(ride.clubId).name : 'Rolê entre amigos',
        checkins: this.db.checkins.filter((c) => c.rideId === ride.id && c.userId === link.userId),
        companions: { count: others.length, avatars: others.map((p) => p.avatarUrl).filter((a): a is string => !!a).slice(0, 3) },
        expiresAt: link.expiresAt
      },
      this.now()
    );
  }

  /* ------------------------- Ficha e carteirinha ------------------------- */

  async getMedicalCard() {
    const me = this.me();
    const c = this.db.medicalCards.find((x) => x.userId === me);
    return c ? { ...c } : null;
  }
  async saveMedicalCard(input: MedicalCardInput) {
    const v = medicalCardInput.parse(input);
    const me = this.me();
    const card: MedicalCard = { userId: me, ...v, updatedAt: this.now().toISOString() };
    this.db.medicalCards = [...this.db.medicalCards.filter((x) => x.userId !== me), card];
    this.save();
    return { ...card };
  }
  private memberCard(userId: string): MemberCard {
    const p = this.db.profiles.find((x) => x.id === userId);
    const card = this.db.medicalCards.find((x) => x.userId === userId);
    const cnh = this.db.docs.filter((d) => d.userId === userId && d.kind === 'cnh').sort((a, b) => b.dueDate.localeCompare(a.dueDate))[0];
    return { userId, name: p?.name ?? '?', avatarUrl: p?.avatarUrl ?? null, card: card ? { ...card } : null, cnhDue: cnh?.dueDate ?? null };
  }
  async clubMedicalCards(clubId: string) {
    this.requireDirector(clubId);
    return this.db.memberships
      .filter((m) => m.clubId === clubId && m.status === 'ativo')
      .map((m) => this.memberCard(m.userId))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  async rideMedicalCards(rideId: string) {
    const r = this.ride(rideId);
    this.canManage(r);
    return this.db.rsvps
      .filter((x) => x.rideId === rideId && x.status === 'vou')
      .map((x) => this.memberCard(x.userId))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  async memberCardToken(clubId: string) {
    const me = this.me();
    this.requireMember(clubId);
    const found = this.db.cardTokens.find((t) => t.clubId === clubId && t.userId === me);
    if (found) return found.token;
    const token = uid() + uid();
    this.db.cardTokens.push({ token, clubId, userId: me });
    this.save();
    return token;
  }
  async checkMemberCard(token: string): Promise<CardCheck | null> {
    const t = this.db.cardTokens.find((x) => x.token === token);
    if (!t) return null;
    const club = this.db.clubs.find((c) => c.id === t.clubId);
    const p = this.db.profiles.find((x) => x.id === t.userId);
    if (!club || !p) return null;
    const m = this.membership(t.clubId, t.userId);
    return {
      firstName: firstName(p.name),
      avatarUrl: p.avatarUrl,
      clubName: club.name,
      clubInitials: club.initials,
      badgeColor: club.badgeColor,
      role: m?.role ?? 'membro',
      memberSince: m?.joinedAt ?? '',
      active: m?.status === 'ativo'
    };
  }

  /* --------------------------- Rolê entre amigos --------------------------- */

  /** Só quem pagou e quem divide enxergam a conta. */
  private bill(billId: string): Bill {
    const me = this.me();
    const b = this.db.bills.find((x) => x.id === billId && (x.payerId === me || x.shares.some((s) => s.userId === me)));
    if (!b) throw new DemoError('Conta não encontrada.');
    return b;
  }
  private myBill(billId: string): Bill {
    const b = this.bill(billId);
    if (b.payerId !== this.me()) throw new DemoError('Só quem pagou a conta pode fazer isso.');
    return b;
  }
  async listBills(rideId?: string): Promise<Bill[]> {
    const me = this.me();
    return this.db.bills
      .filter((b) => (!rideId || b.rideId === rideId) && (b.payerId === me || b.shares.some((s) => s.userId === me)))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((b) => ({ ...b, shares: b.shares.map((s) => ({ ...s })) }));
  }
  async createBill(input: BillInput): Promise<Bill> {
    const v = billInput.parse(input);
    const me = this.me();
    const r = this.ride(v.rideId);
    this.requireRide(r);
    if (!v.shares.some((s) => s.userId !== me)) throw new DemoError('Escolha pelo menos mais uma pessoa.');
    const inRide = (u: string) =>
      r.createdBy === u || this.db.rsvps.some((x) => x.rideId === r.id && x.userId === u) || (!!r.clubId && this.membership(r.clubId, u)?.status === 'ativo');
    if (!v.shares.every((s) => inRide(s.userId))) throw new DemoError('Tem gente na conta que não é deste rolê.');
    const b: Bill = {
      id: uid(),
      rideId: v.rideId,
      title: v.title,
      payerId: me,
      pixKey: v.pixKey || null,
      totalCents: v.shares.reduce((s, x) => s + x.amountCents, 0),
      createdAt: this.now().toISOString(),
      remindedAt: null,
      shares: v.shares.map((s) => ({ ...s, status: s.userId === me ? 'confirmado' : 'aberto' }))
    };
    this.db.bills.push(b);
    this.save();
    return { ...b, shares: b.shares.map((s) => ({ ...s })) };
  }
  async informBillPaid(billId: string, paid: boolean) {
    const me = this.me();
    const s = this.bill(billId).shares.find((x) => x.userId === me);
    if (!s) throw new DemoError('Você não está nesta conta.');
    if (s.status === 'confirmado') return;
    s.status = paid ? 'informado' : 'aberto';
    this.save();
  }
  async setBillPaid(billId: string, userId: string, paid: boolean) {
    const b = this.myBill(billId);
    const s = b.shares.find((x) => x.userId === userId && userId !== b.payerId);
    if (!s) throw new DemoError('Pessoa não encontrada nesta conta.');
    s.status = paid ? 'confirmado' : 'aberto';
    this.save();
  }
  async remindBill(billId: string) {
    const b = this.myBill(billId);
    if (b.remindedAt && this.now().getTime() - Date.parse(b.remindedAt) < 12 * 3_600_000) throw new DemoError('Você já lembrou o pessoal hoje. Espere um pouco para mandar outro aviso.');
    const n = b.shares.filter((s) => s.status === 'aberto').length;
    if (n) b.remindedAt = this.now().toISOString();
    this.save();
    return n;
  }
  async deleteBill(billId: string) {
    const b = this.myBill(billId);
    this.db.bills = this.db.bills.filter((x) => x !== b);
    this.save();
  }

  async listFriendRides() {
    const me = this.me();
    return this.db.rides
      .filter((r) => !r.clubId && (r.createdBy === me || this.db.rsvps.some((x) => x.rideId === r.id && x.userId === me)))
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .map((r) => this.withRsvps(r));
  }
  async listRidePeople(rideId: string): Promise<Profile[]> {
    const r = this.ride(rideId);
    this.requireRide(r);
    const ids = new Set([r.createdBy, ...this.db.rsvps.filter((x) => x.rideId === rideId).map((x) => x.userId)]);
    return this.db.profiles.filter((p) => ids.has(p.id)).map((p) => ({ ...p }));
  }
  private byInvite(token: string) {
    return this.db.rides.find((r) => !r.clubId && r.inviteToken && r.inviteToken === token.trim());
  }
  async friendRidePreview(token: string): Promise<FriendRidePreview | null> {
    const r = this.byInvite(token);
    if (!r) return null;
    const org = this.db.profiles.find((p) => p.id === r.createdBy);
    return {
      rideId: r.id,
      title: r.title,
      startsAt: r.startsAt,
      route: routeLabel(r),
      km: rideDistance(r),
      coverUrl: r.coverUrl,
      organizer: { firstName: firstName(org?.name ?? 'Alguém'), avatarUrl: org?.avatarUrl ?? null },
      going: this.db.rsvps.filter((x) => x.rideId === r.id && x.status === 'vou').length,
      finished: isFinished(r, this.now())
    };
  }
  async joinFriendRide(token: string) {
    const me = this.me();
    const r = this.byInvite(token);
    if (!r) throw new DemoError('Esse convite não é de nenhum rolê.');
    if (r.cancelledAt) throw new DemoError('Esse rolê foi cancelado.');
    if (isFinished(r, this.now())) throw new DemoError('Esse rolê já terminou.');
    if (!this.db.rsvps.some((x) => x.rideId === r.id && x.userId === me)) {
      this.db.rsvps.push({ rideId: r.id, userId: me, status: 'vou', attended: null, updatedAt: this.now().toISOString() });
      this.save();
    }
    return r.id;
  }

  /** Para testes. */
  get snapshot(): Readonly<DemoDb> {
    return this.db;
  }
}
