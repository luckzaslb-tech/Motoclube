import { cardComplete, DEFAULT_NOTIFY_PREFS, fmt, isFinished, levelFor, memberStats, mustTransferBeforeLeaving, ranking, type NotifyPrefs } from '@role/core';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { ConfirmSheet } from '../components/Sheets';
import { CreateClubSheet } from './CreateClubSheet';
import { Icon } from '../components/Icon';
import { NextRideCard } from '../components/NextRideCard';
import { Avatar, Chevron, NavBar, Photo, Segmented, Switch, useToast } from '../components/ui';
import { useEffect, useState } from 'react';
import { api, appUrl, demo } from '../lib/api';
import { useKmCredits, useMedicalCard, useMemberMap, useMotos, useProfile, useRides, useRsvp } from '../lib/queries';
import { disableReminders, enableReminders, notificationState, pushAvailable, remindersOn, useNotifyPrefs, useSaveNotifyPrefs } from '../lib/notify';
import { shareOrCopy } from '../lib/share';
import { TEXT_SIZES, useTextSize } from '../lib/textSize';
import { useClub, useMe, useSession } from '../lib/session';
import { startTour } from '../lib/tour';

export function Perfil() {
  const { club } = useSession();
  return club ? <PerfilClube /> : <PerfilSolo />;
}

/** Perfil de quem ainda não está em nenhum clube: dados, garagem, ajustes e conta. */
function PerfilSolo() {
  const { me, pending } = useMe();
  const nav = useNavigate();
  const qc = useQueryClient();
  const profile = useProfile(me);
  const motos = useMotos(me);
  const [sheet, setSheet] = useState<'apagar' | 'criar' | null>(null);
  const garage = [...(motos.data ?? [])].sort((a, b) => Number(b.primary) - Number(a.primary));
  const p = profile.data;

  return (
    <div className="page">
      <NavBar
        title="Perfil"
        right={
          <Link className="nav-link tap" to="/perfil/editar" style={{ paddingRight: 12 }}>
            Editar
          </Link>
        }
      />
      <h1 className="large-title" style={{ marginBottom: 14 }}>Perfil</h1>

      <div className="enter stack">
        <div className="card inset p16" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <Avatar name={p?.name ?? ''} url={p?.avatarUrl} size={68} />
          <div className="stack" style={{ gap: 2, minWidth: 0 }}>
            <span style={{ fontSize: 21, fontWeight: 700, letterSpacing: '-0.015em' }}>{p?.name}</span>
            <span className="muted" style={{ fontSize: 15 }}>{pending ? `Esperando aprovação no ${pending.club.name}` : 'Sem clube por enquanto'}</span>
            {p?.city && <span className="muted" style={{ fontSize: 15 }}>{p.city}</span>}
          </div>
        </div>

        <h2 className="caption">Garagem</h2>
        <Link to="/garagem" className="card inset lift" style={{ display: 'block' }}>
          {garage[0]?.photoUrl && <Photo url={garage[0].photoUrl} label={`Foto da ${garage[0].model}`} position="50% 62%" style={{ height: 150 }} />}
          <span className="row" style={{ minHeight: 60 }}>
            <span className="icon-tile" style={{ background: garage[0]?.color ?? 'var(--tint)' }}>
              <Icon name="garagem" size={20} strokeWidth={2} />
            </span>
            <span className="grow stack" style={{ gap: 1 }}>
              <span style={{ fontSize: 16, fontWeight: 600 }}>{garage[0] ? garage[0].nickname ?? garage[0].model : 'Cadastrar sua moto'}</span>
              <span className="row-sub">{garage.length ? `${garage.length} ${garage.length === 1 ? 'moto' : 'motos'}` : 'Monte sua garagem e ganhe conquistas'}</span>
            </span>
            <Chevron />
          </span>
        </Link>

        <Safety me={me} />

        <h2 className="caption">Clube</h2>
        <div className="card inset r16">
          <Link className="row" to="/convite" style={{ color: 'var(--tint)', fontWeight: 600 }}>
            <Icon name="qr" size={20} />
            <span className="grow">Entrar num clube</span>
          </Link>
          <button className="row" onClick={() => setSheet('criar')} style={{ color: 'var(--tint)', fontWeight: 600 }}>
            <Icon name="plus" size={20} />
            <span className="grow" style={{ textAlign: 'left' }}>Criar um clube</span>
          </button>
        </div>

        <Ajustes tour={false} />

        <div className="card inset r16" style={{ marginTop: 28 }}>
          <button className="row" onClick={() => api.signOut()} style={{ color: 'var(--red)' }}>
            <Icon name="logout" size={20} />
            <span className="grow">Sair da conta</span>
          </button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', margin: '14px 16px 0' }}>
          <button className="link-btn tap" style={{ color: 'var(--label2)', fontSize: 15 }} onClick={() => setSheet('apagar')}>
            Apagar conta
          </button>
        </div>
      </div>

      {sheet === 'criar' && <CreateClubSheet onClose={() => setSheet(null)} />}
      {sheet === 'apagar' && (
        <ConfirmSheet
          title="Apagar conta"
          confirm="Apagar minha conta"
          onClose={() => setSheet(null)}
          onConfirm={async () => {
            await api.deleteAccount();
            qc.clear();
            nav('/', { replace: true });
          }}
        >
          Apaga seu perfil, suas motos e tudo o que está na sua garagem. Não dá para desfazer.
        </ConfirmSheet>
      )}
    </div>
  );
}

function PerfilClube() {
  const { club, clubId, me, memberships, setClubId } = useClub();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [sheet, setSheet] = useState<'sair' | 'apagar' | 'criar' | null>(null);
  const { map, data: members = [] } = useMemberMap(clubId);
  const credits = useKmCredits(clubId);
  const rides = useRides(clubId);
  const motos = useMotos(me);
  const toast = useToast();
  const now = new Date();
  const ids = members.map((m) => m.userId);
  const self = map.get(me);
  const stats = memberStats(credits.data ?? [], me, now.getFullYear(), ids);
  const [period, setPeriod] = useState<'mes' | 'ano'>('mes');
  const board = ranking(credits.data ?? [], period === 'mes' ? { year: now.getFullYear(), month: now.getMonth() } : { year: now.getFullYear() }, ids);
  const myRow = board.find((r) => r.userId === me);
  const top = board.slice(0, 5);
  const rows = myRow && !top.some((r) => r.userId === me) ? [...top.slice(0, 4), myRow] : top;
  const next = (rides.data ?? []).find((r) => !isFinished(r, now));
  const garage = [...(motos.data ?? [])].sort((a, b) => Number(b.primary) - Number(a.primary));
  const level = levelFor((credits.data ?? []).filter((c) => c.userId === me).reduce((s, c) => s + c.km, 0));

  return (
    <div className="page">
      {toast.node}
      <NavBar
        title="Perfil"
        right={
          <Link className="nav-link tap" to="/perfil/editar" style={{ paddingRight: 12 }}>
            Editar
          </Link>
        }
      />
      <h1 className="large-title" style={{ marginBottom: 14 }}>Perfil</h1>

      <div className="enter stack">
        <div className="card inset p16" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <Avatar name={self?.profile.name ?? ''} url={self?.profile.avatarUrl} size={68} />
          <div className="stack" style={{ gap: 2, minWidth: 0 }}>
            <span style={{ fontSize: 21, fontWeight: 700, letterSpacing: '-0.015em' }}>{self?.profile.name}</span>
            <span className="muted" style={{ fontSize: 15 }}>{club.club.name} · {fmt.roleLabel(club.role)}</span>
            {self?.profile.city && <span className="muted" style={{ fontSize: 15 }}>{self.profile.city}</span>}
          </div>
        </div>

        <div className="stats inset" style={{ marginTop: 12 }}>
          <div className="stat">
            <span className="k">Este ano</span>
            <span className="v">{fmt.number(stats.kmYear)} <small>km</small></span>
          </div>
          <div className="stat">
            <span className="k">Rolês</span>
            <span className="v">{stats.ridesYear}</span>
          </div>
          <div className="stat">
            <span className="k">No clube</span>
            <span className="v">{stats.positionYear ? `${stats.positionYear}º lugar` : '—'}</span>
          </div>
        </div>

        <h2 className="caption">Garagem</h2>
        <Link to="/garagem" className="card inset lift" style={{ display: 'block' }}>
          {garage[0]?.photoUrl && <Photo url={garage[0].photoUrl} label={`Foto da ${garage[0].model}`} position="50% 62%" style={{ height: 150 }} />}
          <span className="row" style={{ minHeight: 60 }}>
            <span className="icon-tile" style={{ background: garage[0]?.color ?? 'var(--tint)' }}>
              <Icon name="garagem" size={20} strokeWidth={2} />
            </span>
            <span className="grow stack" style={{ gap: 1 }}>
              <span style={{ fontSize: 16, fontWeight: 600 }}>{garage[0] ? garage[0].nickname ?? garage[0].model : 'Cadastrar sua moto'}</span>
              <span className="row-sub">
                {garage.length ? `Nível ${level.level} · ${level.title} · ${garage.length} ${garage.length === 1 ? 'moto' : 'motos'}` : 'Monte sua garagem e ganhe conquistas'}
              </span>
            </span>
            <Chevron />
          </span>
        </Link>

        <Safety me={me} club={club.club.name} />

        {next && <NextRide ride={next} me={me} clubId={clubId} onCopied={() => toast.show('Link da família copiado')} familyOn={club.club.rules.familyLinks && next.familyLinkEnabled} />}

        <h2 className="caption">Ranking do clube · {period === 'mes' ? fmt.monthName(now.getMonth()) : now.getFullYear()}</h2>
        <div style={{ margin: '0 16px 10px' }}>
          <Segmented label="Período do ranking" value={period} onChange={setPeriod} options={[['mes', 'Este mês'], ['ano', 'Este ano']]} />
        </div>
        <div className="card inset">
          {rows.map((r, i) => {
            const mb = map.get(r.userId);
            const isMe = r.userId === me;
            return (
              <div key={r.userId} style={{ display: 'flex', alignItems: 'stretch', gap: 12, paddingLeft: 16, background: isMe ? 'var(--tint-soft)' : 'transparent' }}>
                <span style={{ width: 18, alignSelf: 'center', fontSize: 15, fontWeight: 600, color: 'var(--label2)' }}>{r.position}</span>
                <Avatar name={mb?.profile.name ?? '?'} url={mb?.profile.avatarUrl} size={34} style={{ alignSelf: 'center' }} />
                <span style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, padding: '13px 16px 13px 0', boxShadow: i ? 'inset 0 0.5px 0 var(--sep)' : undefined, minWidth: 0 }}>
                  <span className="grow" style={{ fontSize: 16, fontWeight: isMe ? 700 : 400 }}>{isMe ? 'Você' : mb?.profile.name}</span>
                  <span style={{ fontSize: 16, fontWeight: isMe ? 700 : 400, color: isMe ? 'var(--tint)' : 'var(--label2)' }}>{fmt.km(r.km)}</span>
                </span>
              </div>
            );
          })}
        </div>
        <p className="footnote">Quilômetros dos rolês do clube em que você foi, contados quando o rolê termina.</p>

        <h2 className="caption">Seus clubes</h2>
        <div className="card inset r16">
          {memberships.map((m) => {
            const current = m.clubId === clubId;
            const pending = m.status === 'pendente';
            return (
              <button
                key={m.clubId}
                className="row"
                disabled={current || pending}
                onClick={() => {
                  setClubId(m.clubId);
                  nav('/clube');
                }}
                style={{ minHeight: 56 }}
              >
                <span className="club-badge" style={{ width: 34, height: 34, borderRadius: 10, fontSize: 13 }}>{m.club.initials}</span>
                <span className="grow stack" style={{ gap: 1, padding: '9px 0', textAlign: 'left' }}>
                  <span className="row-title">{m.club.name}</span>
                  <span className="row-sub">{pending ? 'Esperando aprovação' : fmt.roleLabel(m.role)}</span>
                </span>
                {current ? <Icon name="check" size={18} color="var(--tint)" /> : !pending && <span style={{ fontSize: 15, color: 'var(--tint)' }}>Trocar</span>}
              </button>
            );
          })}
          <Link className="row" to="/convite" style={{ color: 'var(--tint)', fontWeight: 600 }}>
            <Icon name="qr" size={20} />
            <span className="grow">Entrar em outro clube</span>
          </Link>
          <button className="row" onClick={() => setSheet('criar')} style={{ color: 'var(--tint)', fontWeight: 600 }}>
            <Icon name="plus" size={20} />
            <span className="grow" style={{ textAlign: 'left' }}>Criar um clube</span>
          </button>
        </div>

        <Ajustes />

        <div className="card inset r16" style={{ marginTop: 28 }}>
          <button className="row" onClick={() => api.signOut()} style={{ color: 'var(--red)' }}>
            <Icon name="logout" size={20} />
            <span className="grow">Sair da conta</span>
          </button>
          {demo && (
            <button className="row" onClick={() => demo?.reset()} style={{ color: 'var(--label2)' }}>
              <Icon name="refresh" size={20} />
              <span className="grow">Recomeçar o demo</span>
            </button>
          )}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 24, margin: '14px 16px 0' }}>
          <button className="link-btn tap" style={{ color: 'var(--label2)', fontSize: 15 }} onClick={() => setSheet('sair')}>
            Sair do {club.club.name}
          </button>
          <button className="link-btn tap" style={{ color: 'var(--label2)', fontSize: 15 }} onClick={() => setSheet('apagar')}>
            Apagar conta
          </button>
        </div>
      </div>

      {sheet === 'criar' && <CreateClubSheet onClose={() => setSheet(null)} />}

      {sheet === 'sair' &&
        (mustTransferBeforeLeaving(club.role, members.length) ? (
          <ConfirmSheet title="Sair do clube" confirm="Ir para o painel" danger={false} onClose={() => setSheet(null)} onConfirm={async () => nav('/painel')}>
            Você é o presidente do {club.club.name}. Antes de sair, passe a presidência para outro membro no painel do clube (toque no nome da pessoa).
          </ConfirmSheet>
        ) : (
          <ConfirmSheet
            title="Sair do clube"
            confirm={club.role === 'presidente' ? 'Sair e apagar o clube' : 'Sair do clube'}
            onClose={() => setSheet(null)}
            onConfirm={async () => {
              await api.leaveClub(clubId);
              await qc.invalidateQueries({ queryKey: ['memberships'] });
              nav('/', { replace: true });
            }}
          >
            {club.role === 'presidente'
              ? `Você é o único membro do ${club.club.name}. Saindo, o clube é apagado com os rolês e o feed. Não dá para desfazer.`
              : `Você deixa de ver os rolês e o feed do ${club.club.name} e sai da lista dos próximos rolês. O que já publicou fica. Para voltar, precisa de um convite novo.`}
          </ConfirmSheet>
        ))}

      {sheet === 'apagar' && (
        <ConfirmSheet
          title="Apagar conta"
          confirm="Apagar minha conta"
          onClose={() => setSheet(null)}
          onConfirm={async () => {
            await api.deleteAccount();
            qc.clear();
            nav('/', { replace: true });
          }}
        >
          Apaga seu perfil, suas motos, seus posts, comentários, check-ins e presenças em todos os clubes. Os rolês que você organizou passam para o presidente do clube. Não dá para desfazer.
          {memberships.some((m) => m.role === 'presidente') && ' Se você é presidente de um clube com outros membros, passe a presidência antes.'}
        </ConfirmSheet>
      )}
    </div>
  );
}

function NextRide({ ride, me, clubId, onCopied, familyOn }: { ride: NonNullable<ReturnType<typeof useRides>['data']>[number]; me: string; clubId: string; onCopied: () => void; familyOn: boolean }) {
  const rsvp = useRsvp(ride.id, clubId);
  const mine = rsvp.isPending ? rsvp.variables : ride.rsvps.find((r) => r.userId === me)?.status;
  const confirmed = mine === 'vou';
  return (
    <>
      <h2 className="caption">Próximo rolê</h2>
      <div className="inset">
        <NextRideCard
          ride={ride}
          clubId={clubId}
          footer={
            <>
              <button key={String(confirmed)} className={`btn ${confirmed ? 'fill tinted pop' : ''}`} onClick={() => rsvp.mutate(confirmed ? 'talvez' : 'vou')}>
                {confirmed && <Icon name="check" size={18} />}
                {confirmed ? 'Presença confirmada' : 'Confirmar presença'}
              </button>
              {familyOn && (
                <button
                  className="link-btn tap"
                  style={{ height: 40 }}
                  onClick={async () => {
                    const token = await api.familyLink(ride.id);
                    const r = await shareOrCopy({ title: `Meu rolê ${ride.title}`, text: `Acompanhe meu rolê ${ride.title}.`, url: appUrl(`/familia/${token}`) });
                    if (r === 'copied') onCopied();
                  }}
                >
                  Enviar link para a família
                </button>
              )}
            </>
          }
        />
      </div>
    </>
  );
}

/** Ajustes do aparelho: tamanho do texto e avisos. */
/** O tour é do clube; sem clube não aparece. */
function Ajustes({ tour = true }: { tour?: boolean }) {
  const [size, setSize] = useTextSize();
  const { me, club, isDirector } = useMe();
  const [notif, setNotif] = useState(notificationState);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const prefs = useNotifyPrefs(me);
  const savePrefs = useSaveNotifyPrefs(me);
  const server = pushAvailable();
  useEffect(() => {
    void remindersOn().then(setOn);
  }, []);
  const toggle = async (v: boolean) => {
    setBusy(true);
    try {
      if (v) setNotif(await enableReminders());
      else await disableReminders();
      setOn(await remindersOn());
    } finally {
      setBusy(false);
    }
  };
  const p = prefs.data ?? DEFAULT_NOTIFY_PREFS;
  const kinds: Array<[keyof NotifyPrefs, string, string]> = [
    ...(server && club ? [['rides', 'Rolês do clube', 'Rolê novo, remarcado, cancelado e 2 h antes da saída'] as [keyof NotifyPrefs, string, string]] : []),
    ...(server && isDirector ? [['club', 'Pedidos e mensalidade', 'Quem pediu para entrar e quem avisou que pagou'] as [keyof NotifyPrefs, string, string]] : []),
    ['commute', 'Lembrete do trajeto', 'Pergunta no fim do dia se você rodou']
  ];
  const sep = { boxShadow: 'inset 0 0.5px 0 var(--sep)' };
  return (
    <>
      <h2 className="caption">Ajustes</h2>
      <div className="card inset">
        <div className="row" style={{ minHeight: 60, gap: 12 }}>
          <span className="icon-tile" style={{ background: '#636366' }}><Icon name="text" size={18} strokeWidth={2} /></span>
          <span className="grow row-title">Tamanho do texto</span>
        </div>
        <div style={{ padding: '0 16px 14px' }}>
          <Segmented label="Tamanho do texto" value={size} onChange={setSize} options={TEXT_SIZES} />
        </div>
        {notif !== 'unsupported' && (
          <div className="row" style={{ minHeight: 60, gap: 12, ...sep }}>
            <span className="icon-tile" style={{ background: '#475569' }}><Icon name="bell" size={17} strokeWidth={2} /></span>
            <label htmlFor="notif" className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
              <span className="row-title">Avisos no celular</span>
              <span className="row-sub">
                {notif === 'denied' ? 'Bloqueado nos ajustes do celular' : server ? 'Chegam mesmo com o app fechado' : 'Com o app aberto ou em segundo plano'}
              </span>
            </label>
            {notif === 'denied' ? null : <Switch id="notif" checked={on} onChange={(v) => void toggle(v)} disabled={busy} />}
          </div>
        )}
        {on &&
          kinds.map(([k, title, sub]) => (
            <div key={k} className="row" style={{ minHeight: 56, gap: 12, paddingLeft: 60, ...sep }}>
              <label htmlFor={`notif-${k}`} className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
                <span className="row-title">{title}</span>
                <span className="row-sub">{sub}</span>
              </label>
              <Switch id={`notif-${k}`} checked={p[k]} onChange={(v) => void savePrefs({ ...p, [k]: v })} />
            </div>
          ))}
        {tour && <button className="row" onClick={startTour} style={{ minHeight: 60, gap: 12, boxShadow: 'inset 0 0.5px 0 var(--sep)' }}>
          <span className="icon-tile" style={{ background: 'var(--tint)' }}><Icon name="navigate" size={17} strokeWidth={2} /></span>
          <span className="grow stack" style={{ gap: 1, padding: '9px 0', textAlign: 'left' }}>
            <span className="row-title">Rever o tour</span>
            <span className="row-sub">Mostra de novo onde fica cada coisa</span>
          </span>
          <Chevron />
        </button>}
      </div>
    </>
  );
}
/** Ficha de emergência (todos) e carteirinha (quem é de clube). */
function Safety({ me, club }: { me: string; club?: string }) {
  const card = useMedicalCard(me);
  const done = cardComplete(card.data);
  return (
    <>
      <h2 className="caption">Segurança</h2>
      <div className="card inset">
        <Link className="row" to="/perfil/ficha" style={{ minHeight: 60, gap: 12, color: 'inherit' }}>
          <span className="icon-tile" style={{ background: 'var(--red)' }}><Icon name="heart" size={18} /></span>
          <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
            <span className="row-title">Ficha de emergência</span>
            <span className="row-sub" style={{ color: card.isSuccess && !done ? 'var(--maybe)' : undefined }}>
              {done ? `Tipo ${card.data?.bloodType} · contato: ${card.data?.emergencyName ?? 'salvo'}` : 'Tipo sanguíneo e quem avisar num acidente'}
            </span>
          </span>
          <Chevron />
        </Link>
        {club && (
          <Link className="row" to="/carteirinha" style={{ minHeight: 60, gap: 12, color: 'inherit', boxShadow: 'inset 0 0.5px 0 var(--sep)' }}>
            <span className="icon-tile" style={{ background: '#1C1C1E' }}><Icon name="qr" size={18} /></span>
            <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
              <span className="row-title">Carteirinha do clube</span>
              <span className="row-sub">Com QR para conferir que você é do {club}</span>
            </span>
            <Chevron />
          </Link>
        )}
      </div>
    </>
  );
}
