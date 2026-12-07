import { ArrowRight, CalendarDays } from "lucide-react";
import type { Country } from "@/lib/atlas-types";
import { flagEmoji } from "@/lib/atlas-types";

interface ElectionAgendaProps {
  countries: Country[];
  onSelect: (country: Country) => void;
}

export function ElectionAgenda({ countries, onSelect }: ElectionAgendaProps) {
  const upcoming = countries.slice(0, 6);
  if (!upcoming.length) return null;

  return (
    <section className="agenda-section" aria-labelledby="agenda-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow"><CalendarDays aria-hidden="true" /> Agenda eleitoral</p>
          <h2 id="agenda-title">Próximas idas às urnas</h2>
        </div>
        <p>Datas nacionais confirmadas e verificadas pela fonte.</p>
      </div>
      <div className="election-timeline">
        {upcoming.map((country) => {
          const election = country.nextElection;
          if (!election) return null;
          const date = new Date(`${election.date}T12:00:00Z`);
          const day = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", timeZone: "UTC" }).format(date);
          const month = new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" }).format(date).replace(".", "");
          const year = new Intl.DateTimeFormat("pt-BR", { year: "numeric", timeZone: "UTC" }).format(date);
          return (
            <button key={election.id} type="button" className="timeline-card" onClick={() => onSelect(country)}>
              <span className="timeline-card__date"><strong>{day}</strong><span>{month}</span><small>{year}</small></span>
              <span className="timeline-card__country"><span aria-hidden="true">{flagEmoji(country.iso2)}</span><strong>{country.name}</strong><small>{election.kind}</small></span>
              <ArrowRight aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </section>
  );
}
