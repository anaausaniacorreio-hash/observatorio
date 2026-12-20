import { CalendarDays, ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import type { Country } from "@/lib/atlas-types";
import { formatElectionDate } from "@/lib/atlas-types";
import { Flag } from "./Flag";

interface SearchPanelProps {
  countries: Country[];
  allCountries: Country[];
  query: string;
  region: string;
  electionOnly: boolean;
  selectedIso: string | null;
  regions: string[];
  onQueryChange: (value: string) => void;
  onRegionChange: (value: string) => void;
  onElectionOnlyChange: (value: boolean) => void;
  onSelect: (country: Country) => void;
}

export function SearchPanel({
  countries,
  allCountries,
  query,
  region,
  electionOnly,
  selectedIso,
  regions,
  onQueryChange,
  onRegionChange,
  onElectionOnlyChange,
  onSelect,
}: SearchPanelProps) {
  const hasFilters = Boolean(query || region || electionOnly);

  return (
    <section className="search-panel" aria-label="Buscar países">
      <div className="search-panel__header">
        <div>
          <p className="eyebrow">Diretório mundial</p>
          <h2>
            Países <span>{allCountries.length}</span>
          </h2>
        </div>
        {hasFilters && (
          <button
            type="button"
            className="text-button"
            onClick={() => {
              onQueryChange("");
              onRegionChange("");
              onElectionOnlyChange(false);
            }}
          >
            Limpar <X aria-hidden="true" />
          </button>
        )}
      </div>
      <label className="search-field">
        <Search aria-hidden="true" />
        <span className="sr-only">Busque por país ou líder</span>
        <input
          id="country-search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="País ou líder…"
          type="search"
        />
        {query && (
          <button type="button" onClick={() => onQueryChange("")} aria-label="Limpar busca">
            <X aria-hidden="true" />
          </button>
        )}
      </label>
      <div className="search-panel__filters">
        <label className="select-field">
          <SlidersHorizontal aria-hidden="true" />
          <span className="sr-only">Filtrar por região</span>
          <select value={region} onChange={(event) => onRegionChange(event.target.value)}>
            <option value="">Todas as regiões</option>
            {regions.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden="true" />
        </label>
        <button
          type="button"
          className={`election-filter ${electionOnly ? "election-filter--active" : ""}`}
          aria-pressed={electionOnly}
          onClick={() => onElectionOnlyChange(!electionOnly)}
        >
          <CalendarDays aria-hidden="true" /> Com data eleitoral
        </button>
      </div>
      <p className="search-panel__results" aria-live="polite">
        {countries.length === allCountries.length
          ? "Todos os países"
          : `${countries.length} ${countries.length === 1 ? "resultado" : "resultados"}`}
      </p>
      <div className="country-list">
        {countries.map((country) => {
          const leader = country.headsOfGovernment[0] ?? country.headsOfState[0];
          return (
            <button
              key={country.iso3}
              type="button"
              className={`country-row ${selectedIso === country.iso3 ? "country-row--selected" : ""}`}
              onClick={() => onSelect(country)}
              aria-pressed={selectedIso === country.iso3}
            >
              <Flag iso2={country.iso2} className="country-row__flag" />
              <span className="country-row__main">
                <strong>{country.name}</strong>
                <small>{leader?.name ?? "Liderança não registrada"}</small>
              </span>
              {country.nextElection && (
                <time dateTime={country.nextElection.date}>
                  {formatElectionDate(country.nextElection, "short")}
                </time>
              )}
            </button>
          );
        })}
        {!countries.length && (
          <div className="country-list__empty">
            <Search aria-hidden="true" />
            <strong>Nenhum país encontrado</strong>
            <p>Tente outro nome ou remova os filtros.</p>
          </div>
        )}
      </div>
    </section>
  );
}
