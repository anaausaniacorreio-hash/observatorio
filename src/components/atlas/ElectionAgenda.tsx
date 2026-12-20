import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import type { Country, Election } from "@/lib/atlas-types";
import { Flag } from "./Flag";

interface ElectionAgendaProps {
  countries: Country[];
  onSelect: (country: Country) => void;
}

interface CalendarEntry {
  country: Country;
  election: Election;
  year: number;
  /** 0 a 11. */
  month: number;
  /** null quando a fonte só informa o mês. */
  day: number | null;
  tentative: boolean;
}

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MONTHS = Array.from({ length: 12 }, (_, month) =>
  new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(2026, month, 1)),
  ),
);
const MAX_CHIPS = 2;

function toEntries(countries: Country[]): CalendarEntry[] {
  const entries: CalendarEntry[] = [];
  for (const country of countries) {
    const election = country.nextElection;
    if (!election) continue;
    const precision = election.precision ?? "day";
    // Só o ano não cabe num calendário mensal; a data aparece na ficha do país.
    if (precision === "year") continue;
    const [year, month, day] = election.date.split("-").map(Number);
    if (!year || !month) continue;
    entries.push({
      country,
      election,
      year,
      month: month - 1,
      day: precision === "day" && day ? day : null,
      tentative: election.dateStatus === "tentative" || precision !== "day",
    });
  }
  return entries.sort((a, b) => a.election.date.localeCompare(b.election.date));
}

/** Dias do mês com os espaços da primeira semana (semana começa no domingo). */
function monthGrid(year: number, month: number): (number | null)[] {
  const firstWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (number | null)[] = Array.from({ length: firstWeekday }, () => null);
  for (let day = 1; day <= days; day += 1) cells.push(day);
  while (cells.length % 7) cells.push(null);
  return cells;
}

export function ElectionAgenda({ countries, onSelect }: ElectionAgendaProps) {
  const entries = useMemo(() => toEntries(countries), [countries]);
  const first = entries[0];
  // Começa no mês da próxima eleição: depende só dos dados, então servidor e navegador concordam.
  const start = { year: first?.year ?? 2026, month: first?.month ?? 0 };
  const [view, setView] = useState(start);
  const [today, setToday] = useState<{ year: number; month: number; day: number } | null>(null);

  useEffect(() => {
    const now = new Date();
    setToday({ year: now.getFullYear(), month: now.getMonth(), day: now.getDate() });
  }, []);

  const years = useMemo(() => {
    const known = entries.map((entry) => entry.year);
    const from = Math.min(start.year, ...known);
    const to = Math.max(start.year + 2, ...known);
    return Array.from({ length: to - from + 1 }, (_, index) => from + index);
  }, [entries, start.year]);

  const countByMonth = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of entries) {
      const key = `${entry.year}-${entry.month}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [entries]);

  const monthEntries = entries.filter(
    (entry) => entry.year === view.year && entry.month === view.month,
  );
  const byDay = new Map<number, CalendarEntry[]>();
  for (const entry of monthEntries) {
    if (entry.day === null) continue;
    byDay.set(entry.day, [...(byDay.get(entry.day) ?? []), entry]);
  }
  const undated = monthEntries.filter((entry) => entry.day === null);
  const yearTotal = entries.filter((entry) => entry.year === view.year).length;
  const minYear = years[0] ?? view.year;
  const maxYear = years[years.length - 1] ?? view.year;

  function shift(months: number) {
    setView((current) => {
      const index = current.year * 12 + current.month + months;
      const year = Math.min(maxYear, Math.max(minYear, Math.floor(index / 12)));
      const month = index < minYear * 12 ? 0 : index > maxYear * 12 + 11 ? 11 : index % 12;
      return { year, month };
    });
  }

  const monthLabel = `${MONTHS[view.month] ?? ""} de ${view.year}`;
  const atStart = view.year === minYear && view.month === 0;
  const atEnd = view.year === maxYear && view.month === 11;

  return (
    <section className="agenda-section" aria-labelledby="agenda-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">
            <CalendarDays aria-hidden="true" /> Agenda eleitoral
          </p>
          <h2 id="agenda-title">Próximas idas às urnas</h2>
        </div>
        <p>
          Eleições nacionais segundo o IFES ElectionGuide. Datas com borda tracejada ainda são
          provisórias.
        </p>
      </div>

      <div className="election-calendar">
        <div className="election-calendar__toolbar">
          <div className="election-calendar__nav">
            <button
              type="button"
              onClick={() => shift(-1)}
              disabled={atStart}
              aria-label="Mês anterior"
            >
              <ChevronLeft aria-hidden="true" />
            </button>
            <h3 aria-live="polite">{monthLabel}</h3>
            <button
              type="button"
              onClick={() => shift(1)}
              disabled={atEnd}
              aria-label="Próximo mês"
            >
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
          <div className="election-calendar__pickers">
            <label>
              <span className="sr-only">Mês</span>
              <select
                value={view.month}
                onChange={(event) => setView({ ...view, month: Number(event.target.value) })}
              >
                {MONTHS.map((name, month) => (
                  <option key={name} value={month}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Ano</span>
              <select
                value={view.year}
                onChange={(event) => setView({ ...view, year: Number(event.target.value) })}
              >
                {years.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="election-calendar__reset"
              onClick={() => setView(start)}
              disabled={view.year === start.year && view.month === start.month}
            >
              <RotateCcw aria-hidden="true" /> Próxima eleição
            </button>
          </div>
        </div>

        <div
          className="election-calendar__months"
          role="group"
          aria-label={`Meses de ${view.year}`}
        >
          <span>
            {view.year}
            <small>
              {yearTotal} {yearTotal === 1 ? "eleição" : "eleições"}
            </small>
          </span>
          {MONTHS.map((name, month) => {
            const count = countByMonth.get(`${view.year}-${month}`) ?? 0;
            const active = month === view.month;
            return (
              <button
                key={name}
                type="button"
                className={active ? "is-active" : ""}
                aria-pressed={active}
                aria-label={`${name} de ${view.year}: ${count} ${count === 1 ? "eleição" : "eleições"}`}
                onClick={() => setView({ ...view, month })}
              >
                {name.slice(0, 3)}
                <b className={count ? "" : "is-empty"}>{count}</b>
              </button>
            );
          })}
        </div>

        <div className="election-calendar__body">
          <div className="election-calendar__grid" aria-label={`Calendário de ${monthLabel}`}>
            {WEEKDAYS.map((weekday) => (
              <span key={weekday} className="election-calendar__weekday">
                {weekday}
              </span>
            ))}
            {monthGrid(view.year, view.month).map((day, index) => {
              if (day === null)
                return <span key={`blank-${index}`} className="election-calendar__day is-blank" />;
              const dayEntries = byDay.get(day) ?? [];
              const isToday =
                today?.year === view.year && today.month === view.month && today.day === day;
              return (
                <div
                  key={day}

                  className={`election-calendar__day ${dayEntries.length ? "has-election" : ""} ${isToday ? "is-today" : ""}`}
                >
                  <span className="election-calendar__number">{day}</span>
                  {dayEntries.slice(0, MAX_CHIPS).map((entry) => (
                    <button
                      key={entry.election.id}
                      type="button"
                      className={`election-chip ${entry.tentative ? "is-tentative" : ""}`}
                      onClick={() => onSelect(entry.country)}
                      title={`${entry.country.name}: ${entry.election.kind}${entry.tentative ? " (data provisória)" : ""}`}
                    >
                      <Flag iso2={entry.country.iso2} className="election-chip__flag" />
                      <span>{entry.country.name}</span>
                    </button>
                  ))}
                  {dayEntries.length > MAX_CHIPS && (
                    <span className="election-chip__more">+{dayEntries.length - MAX_CHIPS}</span>
                  )}
                </div>
              );
            })}
          </div>

          <aside className="election-calendar__list" aria-label={`Eleições em ${monthLabel}`}>
            <h4>
              {monthEntries.length
                ? `${monthEntries.length} ${monthEntries.length === 1 ? "eleição" : "eleições"} em ${MONTHS[view.month]}`
                : `Nenhuma eleição em ${MONTHS[view.month]}`}
            </h4>
            {!monthEntries.length && (
              <p>
                O calendário público do IFES ElectionGuide cobre cerca de seis meses à frente. Use
                as setas ou a faixa de meses para ver outros períodos.
              </p>
            )}
            <ul>
              {[...monthEntries.filter((entry) => entry.day !== null), ...undated].map((entry) => (
                <li key={entry.election.id}>
                  <button type="button" onClick={() => onSelect(entry.country)}>
                    <span className="election-calendar__list-date">
                      <strong>{entry.day ?? "—"}</strong>
                      <small>{entry.tentative ? "provisória" : "confirmada"}</small>
                    </span>
                    <Flag iso2={entry.country.iso2} className="election-calendar__list-flag" />
                    <span className="election-calendar__list-text">
                      <strong>{entry.country.name}</strong>
                      <small>{entry.election.kind}</small>
                    </span>
                    <ArrowRight aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </div>
    </section>
  );
}
