import {
  commuteDayLabel,
  commuteEstimate,
  commuteKmInMonth,
  commuteStops,
  commuteWeek,
  daysText,
  fmt,
  googleMapsUrl,
  moneyShort,
  nextCommute,
  toYmd,
  WEEKDAY_INITIALS,
  WEEKDAY_NAMES,
  type Commute
} from '@role/core';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CommutePrompt } from '../components/CommutePrompt';
import { CommuteWeather } from '../components/CommuteWeather';
import { Icon } from '../components/Icon';
import { Placa } from '../components/Placa';
import { RouteMap } from '../components/RouteMap';
import { Chevron, ErrorNote, NavBar, Skeleton, useToast } from '../components/ui';
import { routeLegs } from '../lib/geo';
import { useAnswerCommute, useCommuteLogs, useCommutes, useEntries, useMotos } from '../lib/queries';
import { useMe } from '../lib/session';

/** Km acumulado em cada lugar do trajeto. Sem rota, só o total (no destino). */
function useLegs(c: Commute | null) {
  return useQuery({
    queryKey: ['commute-legs', c?.stops.map((s) => `${s.lat},${s.lon}`).join(';')],
    queryFn: ({ signal }) => routeLegs(c!.stops, signal),
    enabled: !!c && c.stops.length > 2,
    staleTime: Infinity
  });
}

const oneWay = (c: Commute) => (c.roundTrip ? Math.round(c.kmPerDay / 2) : c.kmPerDay);

/** A placa do trajeto: por onde passa e quantos km até lá. */
export function CommutePlaca({ commute: c, foot }: { commute: Commute; foot?: React.ReactNode }) {
  const legs = useLegs(c);
  const total = oneWay(c);
  const stops = commuteStops(c, legs.data?.map((l) => l.km));
  const rows = stops.length
    ? stops.slice(1).map((s, i, all) => ({ name: s.name, km: i === all.length - 1 ? total : legs.data ? s.km : null }))
    : [{ name: c.name, km: total }];
  return <Placa label={`${c.name}: ${total} km`} rows={rows} foot={foot} />;
}

/** Aba Trajetos: os caminhos do dia a dia, sem precisar criar um rolê. */
export function Trajetos() {
  const { me } = useMe();
  const commutes = useCommutes(me);
  const logs = useCommuteLogs(me);
  const motos = useMotos(me);
  const entries = useEntries(me);
  const answer = useAnswerCommute(me);
  const toast = useToast();
  const now = new Date();
  const today = toYmd(now);
  const list = commutes.data ?? [];
  const allLogs = logs.data ?? [];
  const hero = nextCommute(list, allLogs, now);
  const c = hero?.commute ?? null;
  const ranToday = (x: Commute) => allLogs.some((l) => l.commuteId === x.id && l.date === today && l.done);
  const doneToday = !!c && ranToday(c);
  const week = commuteWeek(allLogs, now);
  const kmMonth = commuteKmInMonth(allLogs, now);
  const cost = list.filter((x) => x.active && x.days.length).map((x) => commuteEstimate(x, entries.data ?? [], now).costPerMonthCents);
  const monthCost = cost.length && cost.every((x) => x != null) ? cost.reduce<number>((s, x) => s + (x ?? 0), 0) : null;
  const motoName = (id: string) => {
    const m = (motos.data ?? []).find((x) => x.id === id);
    return m ? m.nickname ?? m.model : null;
  };
  const maps = c ? googleMapsUrl(commuteStops(c)) : null;

  const mark = (x: Commute, done: boolean) =>
    answer.mutate(
      { commuteId: x.id, date: today, done },
      {
        onSuccess: () => {
          if (done) navigator.vibrate?.(12);
          toast.show(done ? `${fmt.number(x.kmPerDay)} km no odômetro` : 'Desfeito');
        }
      }
    );

  return (
    <div className="page">
      {toast.node}
      <NavBar
        title="Trajetos"
        right={
          <Link className="circle-btn tap create-btn" to="/trajetos/novo" aria-label="Criar trajeto" style={{ marginRight: 6 }}>
            <Icon name="plus" size={18} strokeWidth={2.6} />
          </Link>
        }
      />
      <h1 className="large-title">Trajetos</h1>

      {(commutes.isLoading || logs.isLoading) && <Skeleton inset rows={3} />}
      <div className="pad"><ErrorNote error={commutes.error ?? logs.error ?? answer.error} /></div>

      {commutes.isSuccess && list.length === 0 && (
        <div className="enter inset stack gap-14">
          <Placa label="Exemplo de trajeto" rows={[{ name: 'Padaria', km: 4 }, { name: 'Trabalho', km: 23 }]} foot={<><span>Ida e volta, seg a sex</span><span>Exemplo</span></>} />
          <p style={{ fontSize: 17, lineHeight: 1.45 }}>
            Monte o caminho que você faz sempre: trabalho, faculdade, academia. O app calcula os km pela estrada e quanto você gasta, e soma tudo no odômetro da moto.
          </p>
          <Link className="btn lg" to="/trajetos/novo">Criar meu primeiro trajeto</Link>
          <p className="muted" style={{ fontSize: 14 }}>Só você vê seus trajetos. Eles não entram no ranking do clube.</p>
        </div>
      )}

      {list.length > 0 && logs.isSuccess && (
        <div className="enter stack">
          <CommutePrompt me={me} motos={motos.data ?? []} />

          {c && hero && (
            <section className="inset" aria-label="Trajeto em destaque">
              <CommutePlaca
                commute={c}
                foot={
                  <>
                    <span>
                      {c.days.length === 0 ? c.name : hero.date === today ? 'Hoje' : hero.date === toYmd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)) ? 'Amanhã' : commuteDayLabel(hero.date, now)}
                      {c.departAt && c.days.length > 0 ? `, saída às ${c.departAt}` : ''}
                    </span>
                    {c.minutes ? <span>{fmt.number(c.minutes)} min de ida</span> : null}
                  </>
                }
              />
              <div className="next-acts" style={maps ? undefined : { gridTemplateColumns: '1fr' }}>
                {maps && (
                  <a className="btn fill" href={maps} target="_blank" rel="noopener noreferrer">
                    <Icon name="navigate" size={16} />
                    Navegar
                  </a>
                )}
                <button className={`btn ${doneToday ? 'going' : ''}`} disabled={answer.isPending} onClick={() => mark(c, !doneToday)}>
                  {doneToday && <Icon name="check" size={17} />}
                  {doneToday ? 'Rodado hoje' : 'Rodei hoje'}
                </button>
              </div>
            </section>
          )}

          {c && c.stops.length > 1 && (
            <div className="card inset" style={{ marginTop: 12, overflow: 'hidden' }}>
              <RouteMap stops={commuteStops(c)} height={180} label={`Mapa do trajeto ${c.name}`} />
              <CommuteWeather commute={c} days={3} />
            </div>
          )}

          <div className="caption-row">
            <h2 className="caption">Esta semana</h2>
            <span className="caption-side">{fmt.number(week.reduce((s, d) => s + d.km, 0))} km</span>
          </div>
          <div className="card inset week">
            {week.map((d, i) => (
              <span key={d.date} className={`${d.km ? 'on' : ''} ${d.date === today ? 'today' : ''}`} aria-label={`${WEEKDAY_NAMES[i]}: ${d.km} km`}>
                {WEEKDAY_INITIALS[i]}
                <b>{d.km || ''}</b>
              </span>
            ))}
          </div>
          <div className="stats two inset" style={{ marginTop: 12 }}>
            <div className="stat">
              <span className="k">Rodados este mês</span>
              <span className="v">{fmt.number(kmMonth)} <small>km</small></span>
            </div>
            <div className="stat">
              <span className="k">Combustível por mês</span>
              <span className="v">{monthCost != null ? `~${moneyShort(monthCost)}` : '—'}</span>
            </div>
          </div>
          {monthCost == null && <p className="footnote">O gasto aparece depois de dois abastecimentos de tanque cheio na Garagem.</p>}

          <h2 className="caption">Meus trajetos</h2>
          <div className="card inset">
            {list.map((x) => (
              <div key={x.id} className="row" style={{ minHeight: 68 }}>
              <Link className="grow" to={`/trajetos/${x.id}`} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 68 }}>
                <span className="grow stack" style={{ gap: 2, padding: '10px 0', opacity: x.active ? 1 : 0.6 }}>
                  <span style={{ fontSize: 17, fontWeight: 600 }}>{x.name}</span>
                  <span className="row-sub">{[fmt.km(x.kmPerDay), x.active ? daysText(x.days).toLowerCase() : 'pausado', (motos.data?.length ?? 0) > 1 ? motoName(x.motoId) : null].filter(Boolean).join(', ')}</span>
                </span>
                {(!x.active || x.id === c?.id) && <Chevron />}
              </Link>
              {x.active && x.id !== c?.id && (
                <button className={`btn sm ${ranToday(x) ? 'going' : 'fill'}`} disabled={answer.isPending} aria-label={`${ranToday(x) ? 'Rodado hoje' : 'Rodei hoje'}: ${x.name}`} onClick={() => mark(x, !ranToday(x))}>
                  {ranToday(x) && <Icon name="check" size={15} />}
                  {ranToday(x) ? 'Rodado' : 'Rodei hoje'}
                </button>
              )}
              </div>
            ))}
            <Link className="row" to="/trajetos/novo" style={{ minHeight: 54, fontWeight: 600 }}>
              <Icon name="plus" size={18} />
              <span className="grow">Criar trajeto</span>
            </Link>
          </div>
          <p className="footnote">Só você vê seus trajetos. Os km vão para o odômetro e contam na manutenção, sem entrar no ranking do clube.</p>
        </div>
      )}
    </div>
  );
}
