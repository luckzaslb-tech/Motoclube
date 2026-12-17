import type { JoinResult, PushSubscriptionInput, RideWithRsvps, RoleApi, Session } from '../api';
import { buildFamilyView } from '../family';
import { firstName, initials } from '../format';
import { isFinished, kmCredits as computeCredits, rideWindow } from '../rides';
import { commuteInput, docInput, entryInput, inviteCode, motoInput, postInput, profileInput, rideInput } from '../schemas';
import type { CommuteInput, DocInput, EntryInput, MotoInput, PostInput, ProfileInput, RideInput } from '../schemas';
import type { Checkin, Club, ClubRules, Member, Membership, Post, Ride, RsvpStatus } from '../types';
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
    const fields = { motoId: v.motoId, name: v.name, kmPerDay: v.kmPerDay, days: [...new Set(v.days)].sort(), remindAt: v.remindAt, active: v.active };
    let c = v.id ? this.db.commutes.find((x) => x.id === v.id && x.userId === me) : undefined;
    if (!c) {
      const t = this.now();
      const startsOn = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
      c = { id: uid(), userId: me, startsOn, ...fields };
      this.db.commutes.push(c);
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
      planRenewsAt: null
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
    this.requireMember(r.clubId);
    return this.withRsvps(r);
  }
  async createRide(input: RideInput) {
    const v = rideInput.parse(input);
    const me = this.me();
    this.requireMember(v.clubId);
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
    this.requireMember(r.clubId);
    const row = this.db.rsvps.find((x) => x.rideId === rideId && x.userId === me);
    if (row) Object.assign(row, { status, updatedAt: this.now().toISOString() });
    else this.db.rsvps.push({ rideId, userId: me, status, attended: null, updatedAt: this.now().toISOString() });
    this.save();
  }
  private canManage(r: Ride) {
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
  async closeRide(rideId: string) {
    const r = this.ride(rideId);
    this.canManage(r);
    r.closedAt = this.now().toISOString();
    this.save();
  }
  async checkin(rideId: string, stopId: string): Promise<Checkin> {
    const me = this.me();
    const r = this.ride(rideId);
    this.requireMember(r.clubId);
    const stop = r.stops.find((s) => s.id === stopId);
    if (!stop) throw new DemoError('Parada não encontrada.');
    const existing = this.db.checkins.find((c) => c.rideId === rideId && c.stopId === stopId && c.userId === me);
    if (existing) return existing;
    const ck: Checkin = { id: uid(), rideId, stopId, userId: me, at: this.now().toISOString() };
    this.db.checkins.push(ck);
    this.db.posts.push({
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

  async uploadPhoto(file: Blob) {
    if (this.opts.fileToUrl) return this.opts.fileToUrl(file);
    throw new DemoError('Envio de fotos indisponível aqui.');
  }

  async familyLink(rideId: string) {
    const me = this.me();
    const r = this.ride(rideId);
    this.requireMember(r.clubId);
    if (!this.club(r.clubId).rules.familyLinks || !r.familyLinkEnabled) throw new DemoError('O link para a família está desligado neste rolê.');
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
        clubName: this.club(ride.clubId).name,
        checkins: this.db.checkins.filter((c) => c.rideId === ride.id && c.userId === link.userId),
        companions: { count: others.length, avatars: others.map((p) => p.avatarUrl).filter((a): a is string => !!a).slice(0, 3) },
        expiresAt: link.expiresAt
      },
      this.now()
    );
  }

  /** Para testes. */
  get snapshot(): Readonly<DemoDb> {
    return this.db;
  }
}
