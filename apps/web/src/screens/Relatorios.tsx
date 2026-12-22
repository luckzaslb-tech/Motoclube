import { addMonths, attendanceReport, brl, csvMoney, duesDebts, fmt, monthKey, monthLabel, monthStatement, toCsv, type Member } from '@role/core';
import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Avatar, BackLink, Chevron, ErrorNote, NavBar, Segmented, Skeleton } from '../components/ui';
import { downloadCsv, slug } from '../lib/download';
import { useCash, useDues, useMembers, useRides } from '../lib/queries';
import { useClub } from '../lib/session';

type Tab = 'mensalidade' | 'frequencia' | 'contas';

/** Relatórios da diretoria: quem deve, quem anda sumido e a prestação de contas do mês. */
export function Relatorios() {
  const { club, clubId, isDirector } = useClub();
  const [tab, setTab] = useState<Tab>('mensalidade');
  const members = useMembers(clubId);
  if (!isDirector) return <Navigate to="/clube" replace />;
  const byId = new Map((members.data ?? []).map((m) => [m.userId, m]));

  return (
    <div className="page no-tabs">
      <NavBar title="Relatórios" left={<BackLink to="/painel" label="Painel" />} />
      <h1 className="large-title">Relatórios</h1>
      <p className="large-sub">{club.club.name}</p>
      <div className="pad stack gap-12">
        <Segmented
          label="Relatório"
          value={tab}
          onChange={setTab}
          options={[
            ['mensalidade', 'Mensalidade'],
            ['frequencia', 'Frequência'],
            ['contas', 'Contas']
          ]}
        />
        {members.isLoading && <Skeleton hero={false} rows={4} />}
        {members.isSuccess && tab === 'mensalidade' && <Mensalidade members={members.data} />}
        {members.isSuccess && tab === 'frequencia' && <Frequencia members={members.data} />}
        {members.isSuccess && tab === 'contas' && <Contas byId={byId} />}
      </div>
    </div>
  );
}

function ExportButton({ onClick, label = 'Baixar planilha' }: { onClick: () => void; label?: string }) {
  return (
    <button className="btn card" style={{ height: 48, fontSize: 16 }} onClick={onClick}>
      <Icon name="doc" size={18} />
      {label}
    </button>
  );
}

/* ------------------------------ Mensalidade ------------------------------ */

function Mensalidade({ members }: { members: Member[] }) {
  const { club, clubId } = useClub();
  const dues = useDues(clubId);
  const settings = club.club.dues;
  if (settings.amountCents == null) {
    return (
      <Link className="card r16 row" to="/caixa" style={{ minHeight: 64, color: 'inherit' }}>
        <span className="grow stack" style={{ gap: 2, padding: '10px 0' }}>
          <span className="row-title">O clube não cobra mensalidade</span>
          <span className="row-sub">Defina o valor e o vencimento no Caixa para acompanhar quem pagou.</span>
        </span>
        <Chevron />
      </Link>
    );
  }
  if (dues.isLoading) return <Skeleton hero={false} rows={4} />;
  const today = new Date();
  const debts = duesDebts(members, dues.data ?? [], settings, today);
  const owing = debts.filter((d) => d.overdue.length > 0);
  const informed = debts.filter((d) => d.informed.length > 0 && d.overdue.length === 0);
  const total = owing.reduce((s, d) => s + d.owedCents, 0);
  const byId = new Map(members.map((m) => [m.userId, m]));
  const year = today.getFullYear();
  const months = (ms: string[]) => ms.map((m) => monthLabel(m, year)).join(', ');

  const exportCsv = () =>
    downloadCsv(
      `mensalidade-${slug(club.club.name)}-${monthKey(today)}.csv`,
      toCsv([
        ['Membro', 'Meses em atraso', 'Quais', 'Valor devido (R$)', 'Aguardando confirmação'],
        ...debts.map((d) => [byId.get(d.userId)?.profile.name ?? '?', d.overdue.length, months(d.overdue), csvMoney(d.owedCents), months(d.informed)])
      ])
    );

  return (
    <>
      <div className="stats two">
        <div className="stat">
          <span className="k">Em atraso</span>
          <span className="v" style={{ color: owing.length ? 'var(--red)' : 'var(--go)' }}>
            {owing.length}
            <small> de {members.length}</small>
          </span>
        </div>
        <div className="stat">
          <span className="k">A receber</span>
          <span className="v" style={{ fontSize: 20 }}>{brl(total)}</span>
        </div>
      </div>
      <p className="footnote" style={{ margin: '0 16px' }}>
        Desde {monthLabel(settings.since ?? monthKey(today), year)}, quando o clube começou a cobrar (ou desde que a pessoa entrou). O mês atual só conta depois do dia {settings.dueDay}.
      </p>

      {informed.length > 0 && (
        <Link className="card r16 row" to="/caixa" style={{ minHeight: 56, color: 'inherit', boxShadow: 'inset 0 0 0 1.5px var(--maybe)' }}>
          <Icon name="clock" size={20} color="var(--maybe)" />
          <span className="grow row-title">{fmt.plural(informed.length, 'pessoa avisou que pagou', 'pessoas avisaram que pagaram')}. Confira no Caixa.</span>
          <Chevron />
        </Link>
      )}

      <h2 className="caption tight">Quem está devendo</h2>
      <div className="card r16">
        {owing.map((d, i) => {
          const m = byId.get(d.userId);
          return (
            <div key={d.userId} className="row" style={{ minHeight: 60, gap: 12, boxShadow: i ? 'inset 0 0.5px 0 var(--sep)' : undefined }}>
              <Avatar name={m?.profile.name ?? '?'} url={m?.profile.avatarUrl} size={34} />
              <span className="grow stack" style={{ gap: 1, padding: '9px 0', minWidth: 0 }}>
                <span className="row-title">{m?.profile.name}</span>
                <span className="row-sub">{months(d.overdue)}</span>
              </span>
              <span className="stack" style={{ alignItems: 'flex-end', gap: 1 }}>
                <strong style={{ fontSize: 15, color: 'var(--red)' }}>{brl(d.owedCents)}</strong>
                <span className="muted" style={{ fontSize: 12 }}>{fmt.plural(d.overdue.length, 'mês', 'meses')}</span>
              </span>
            </div>
          );
        })}
        {owing.length === 0 && <p className="muted" style={{ padding: 16, margin: 0, fontSize: 15 }}>Ninguém em atraso. Mensalidade em dia.</p>}
      </div>
      <ExportButton onClick={() => void exportCsv()} />
    </>
  );
}

/* ------------------------------ Frequência ------------------------------ */

function Frequencia({ members }: { members: Member[] }) {
  const { club, clubId } = useClub();
  const rides = useRides(clubId);
  const [months, setMonths] = useState<'3' | '6' | '12'>('6');
  const [min, setMin] = useState<'25' | '50' | '75'>('50');
  if (rides.isLoading) return <Skeleton hero={false} rows={4} />;
  const today = new Date();
  const from = new Date(today.getFullYear(), today.getMonth() - Number(months), today.getDate());
  const report = attendanceReport(members, rides.data ?? [], from, today);
  const byId = new Map(members.map((m) => [m.userId, m]));
  const below = report.filter((r) => r.pct != null && r.pct < Number(min));
  const counted = report.filter((r) => r.pct != null);
  const avg = counted.length ? Math.round(counted.reduce((s, r) => s + (r.pct ?? 0), 0) / counted.length) : null;
  const total = Math.max(0, ...report.map((r) => r.possible));

  const exportCsv = () =>
    downloadCsv(
      `frequencia-${slug(club.club.name)}-${months}m.csv`,
      toCsv([
        ['Membro', 'Rolês que foi', 'Rolês no período', 'Presença (%)', 'Último rolê'],
        ...report.map((r) => [byId.get(r.userId)?.profile.name ?? '?', r.went, r.possible, r.pct ?? '', r.lastRide ? new Date(r.lastRide).toLocaleDateString('pt-BR') : 'nunca'])
      ])
    );

  return (
    <>
      <div className="stack gap-8">
        <Segmented label="Período" value={months} onChange={setMonths} options={[['3', '3 meses'], ['6', '6 meses'], ['12', '12 meses']]} />
        <Segmented label="Presença mínima" value={min} onChange={setMin} options={[['25', 'Mín. 25%'], ['50', 'Mín. 50%'], ['75', 'Mín. 75%']]} />
      </div>
      <div className="stats">
        <div className="stat">
          <span className="k">Rolês no período</span>
          <span className="v">{total}</span>
        </div>
        <div className="stat">
          <span className="k">Presença média</span>
          <span className="v">{avg == null ? '—' : `${avg}%`}</span>
        </div>
        <div className="stat">
          <span className="k">Abaixo de {min}%</span>
          <span className="v" style={{ color: below.length ? 'var(--red)' : undefined }}>{below.length}</span>
        </div>
      </div>

      <div className="card r16">
        {report.map((r, i) => {
          const m = byId.get(r.userId);
          const low = r.pct != null && r.pct < Number(min);
          return (
            <div key={r.userId} className="row" style={{ minHeight: 64, gap: 12, boxShadow: i ? 'inset 0 0.5px 0 var(--sep)' : undefined }}>
              <Avatar name={m?.profile.name ?? '?'} url={m?.profile.avatarUrl} size={34} />
              <span className="grow stack" style={{ gap: 4, padding: '9px 0', minWidth: 0 }}>
                <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <span className="row-title ellipsis">{m?.profile.name}</span>
                  <strong style={{ fontSize: 15, color: low ? 'var(--red)' : 'var(--label)' }}>{r.pct == null ? '—' : `${r.pct}%`}</strong>
                </span>
                <span aria-hidden="true" style={{ height: 6, borderRadius: 3, background: 'var(--fill)', overflow: 'hidden' }}>
                  <span style={{ display: 'block', height: '100%', width: `${r.pct ?? 0}%`, background: low ? 'var(--red)' : 'var(--go)', borderRadius: 3 }} />
                </span>
                <span className="row-sub">
                  {r.possible ? `${r.went} de ${r.possible} rolês` : 'Entrou depois dos rolês do período'}
                  {r.lastRide ? ` · último em ${fmt.dayLabel(r.lastRide).split(', ')[1]}` : ' · nunca foi'}
                </span>
              </span>
            </div>
          );
        })}
      </div>
      <p className="footnote" style={{ margin: '0 16px' }}>
        Conta os rolês do clube que já aconteceram (cancelados não entram), a partir de quando cada um entrou. Vale a presença corrigida em "Quem foi".
      </p>
      <ExportButton onClick={() => void exportCsv()} />
    </>
  );
}

/* --------------------------- Prestação de contas --------------------------- */

function Contas({ byId }: { byId: Map<string, Member> }) {
  const { club, clubId } = useClub();
  const cash = useCash(clubId);
  const dues = useDues(clubId);
  const current = monthKey(new Date());
  const [month, setMonth] = useState(current);
  if (cash.isLoading || dues.isLoading) return <Skeleton hero={false} rows={4} />;
  if (cash.error || dues.error) return <ErrorNote error={cash.error ?? dues.error} />;
  const s = monthStatement(month, cash.data ?? [], dues.data ?? []);
  const year = new Date().getFullYear();
  const title = monthLabel(month, year);

  const exportMonth = () =>
    downloadCsv(
      `contas-${slug(club.club.name)}-${month}.csv`,
      toCsv([
        [`Prestação de contas · ${club.club.name} · ${monthLabel(month)}`],
        [],
        ['Saldo inicial', '', csvMoney(s.openingCents)],
        ...s.lines.map((l) => [new Date(`${l.date}T12:00:00`).toLocaleDateString('pt-BR'), l.description, csvMoney(l.kind === 'entrada' ? l.amountCents : -l.amountCents)]),
        ['Saldo final', '', csvMoney(s.closingCents)]
      ])
    );
  const exportAll = () =>
    downloadCsv(
      `caixa-${slug(club.club.name)}-completo.csv`,
      toCsv([
        ['Data', 'Tipo', 'Descrição', 'Valor (R$)', 'Membro'],
        ...(cash.data ?? []).map((e) => [e.date.split('-').reverse().join('/'), e.kind === 'entrada' ? 'Entrada' : 'Saída', e.description, csvMoney(e.kind === 'entrada' ? e.amountCents : -e.amountCents), '']),
        ...(dues.data ?? [])
          .filter((p) => p.status === 'confirmado')
          .map((p) => [
            p.confirmedAt ? new Date(p.confirmedAt).toLocaleDateString('pt-BR') : '',
            'Mensalidade',
            `Mensalidade de ${monthLabel(p.month)}`,
            csvMoney(p.amountCents),
            byId.get(p.userId)?.profile.name ?? '?'
          ])
      ])
    );

  return (
    <>
      <div className="card r16 row" style={{ minHeight: 52, justifyContent: 'space-between' }}>
        <button className="link-btn tap" aria-label="Mês anterior" onClick={() => setMonth((m) => addMonths(m, -1))} style={{ height: 40, padding: '0 8px' }}>
          <Icon name="back" size={10} style={{ width: 10, height: 16 }} />
        </button>
        <strong style={{ fontSize: 17, textTransform: 'capitalize' }}>{title}</strong>
        <button className="link-btn tap" aria-label="Próximo mês" disabled={month >= current} onClick={() => setMonth((m) => addMonths(m, 1))} style={{ height: 40, padding: '0 8px', opacity: month >= current ? 0.3 : 1 }}>
          <Icon name="chevron" size={10} style={{ width: 10, height: 16 }} />
        </button>
      </div>

      <div className="card r16">
        <Line k="Saldo no início do mês" v={brl(s.openingCents)} />
        <Line k={`Mensalidades (${s.duesCount})`} v={`+ ${brl(s.duesCents)}`} color="var(--go)" />
        <Line k="Outras entradas" v={`+ ${brl(s.inCents)}`} color="var(--go)" />
        <Line k="Saídas" v={`− ${brl(s.outCents)}`} color="var(--red)" />
        <div className="row" style={{ height: 56, boxShadow: 'inset 0 0.5px 0 var(--sep)' }}>
          <strong className="grow">Saldo no fim do mês</strong>
          <strong style={{ fontSize: 18 }}>{brl(s.closingCents)}</strong>
        </div>
      </div>

      <h2 className="caption tight">Lançamentos</h2>
      <div className="card r16">
        {s.lines.map((l, i) => (
          <div key={`${l.date}-${i}`} className="row" style={{ minHeight: 52, boxShadow: i ? 'inset 0 0.5px 0 var(--sep)' : undefined }}>
            <span className="muted" style={{ width: 44, fontSize: 14 }}>{l.date.slice(8)}/{l.date.slice(5, 7)}</span>
            <span className="grow row-title">{l.description}</span>
            <span style={{ fontWeight: 600, color: l.kind === 'entrada' ? 'var(--go)' : 'var(--red)' }}>
              {l.kind === 'entrada' ? '+' : '−'} {brl(l.amountCents)}
            </span>
          </div>
        ))}
        {s.lines.length === 0 && <p className="muted" style={{ padding: 16, margin: 0, fontSize: 15 }}>Nada entrou nem saiu em {title}.</p>}
      </div>
      <p className="footnote" style={{ margin: '0 16px' }}>
        Mensalidade conta no mês em que a diretoria confirmou o pagamento.
      </p>
      <div className="stats two" style={{ gap: 10 }}>
        <ExportButton onClick={() => void exportMonth()} label="Planilha do mês" />
        <ExportButton onClick={() => void exportAll()} label="Caixa completo" />
      </div>
    </>
  );
}

function Line({ k, v, color }: { k: string; v: string; color?: string }) {
  return (
    <div className="row" style={{ height: 50 }}>
      <span className="grow row-title">{k}</span>
      <span className="value" style={{ color, fontWeight: 600 }}>{v}</span>
    </div>
  );
}
