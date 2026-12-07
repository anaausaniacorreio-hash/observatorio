import { ArrowUpRight, CalendarDays, MapPin, Vote, X } from "lucide-react";
import type { Country } from "@/lib/atlas-types";
import { flagEmoji, formatDate, getCountryRegion } from "@/lib/atlas-types";
import { LeaderCard } from "./LeaderCard";

interface CountryPanelProps {
  country: Country | null;
  onClose: () => void;
}

export function CountryPanel({ country, onClose }: CountryPanelProps) {
  if (!country) {
    return (
      <aside className="country-panel country-panel--empty" aria-label="Detalhes do país">
        <div className="country-panel__empty-icon"><MapPin aria-hidden="true" /></div>
        <p className="eyebrow">Explore o atlas</p>
        <h2>Escolha um país no mapa</h2>
        <p>Conheça quem ocupa os principais cargos, seus partidos e a próxima eleição nacional.</p>
        <div className="country-panel__hint"><span aria-hidden="true">↖</span> Você também pode usar a busca</div>
      </aside>
    );
  }

  const sameLeader = country.sameLeader && country.headsOfState[0];
  const verifiedAt = country.nextElection?.verifiedAt?.slice(0, 10) ?? null;

  return (
    <aside className="country-panel" aria-label={`Detalhes de ${country.name}`}>
      <div className="country-panel__topline">
        <span className="country-panel__code">{country.iso3}</span>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Fechar detalhes do país">
          <X aria-hidden="true" />
        </button>
      </div>
      <div className="country-panel__heading">
        <span className="country-panel__flag" role="img" aria-label={`Bandeira de ${country.name}`}>
          {flagEmoji(country.iso2)}
        </span>
        <div>
          <p>{getCountryRegion(country)}</p>
          <h2>{country.name}</h2>
        </div>
      </div>

      <div className="country-panel__leaders">
        {sameLeader ? (
          <LeaderCard leader={sameLeader} role="both" />
        ) : (
          <>
            <LeaderGroup title="Chefe de Estado" leaders={country.headsOfState} role="state" />
            <LeaderGroup title="Chefe de Governo" leaders={country.headsOfGovernment} role="government" />
          </>
        )}
      </div>

      <section className="election-card" aria-labelledby={`election-${country.iso3}`}>
        <div className="election-card__label">
          <CalendarDays aria-hidden="true" />
          <h3 id={`election-${country.iso3}`}>Próxima eleição nacional</h3>
        </div>
        {country.nextElection ? (
          <>
            <p className="election-card__kind">{country.nextElection.kind}</p>
            <time dateTime={country.nextElection.date} className="election-card__date">
              {formatDate(country.nextElection.date)}
            </time>
            <p className="election-card__verified">Data verificada em {formatDate(verifiedAt, "short")}</p>
            <a href={country.nextElection.url} target="_blank" rel="noreferrer">
              Consultar fonte eleitoral <ArrowUpRight aria-hidden="true" />
            </a>
          </>
        ) : (
          <div className="election-card__unknown">
            <Vote aria-hidden="true" />
            <strong>Data ainda não confirmada</strong>
            <p>Não há uma data nacional futura registrada na fonte consultada.</p>
          </div>
        )}
      </section>

      <a href={`https://www.wikidata.org/wiki/${country.wikidata}`} target="_blank" rel="noreferrer" className="country-panel__country-source">
        Dados políticos de {country.name} <ArrowUpRight aria-hidden="true" />
      </a>
    </aside>
  );
}

function LeaderGroup({ title, leaders, role }: { title: string; leaders: Country["headsOfState"]; role: "state" | "government" }) {
  if (!leaders.length) {
    return (
      <div className="leader-missing">
        <span>{title}</span>
        <strong>Não registrado na fonte</strong>
        <p>O país pode não ter um cargo distinto ou o dado ainda não foi atualizado.</p>
      </div>
    );
  }
  return <>{leaders.map((leader) => <LeaderCard key={leader.id} leader={leader} role={role} />)}</>;
}
