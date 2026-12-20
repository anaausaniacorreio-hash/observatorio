import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Landmark,
  CalendarDays,
  MapPin,
  ShieldCheck,
  Vote,
  X,
} from "lucide-react";
import type { Country } from "@/lib/atlas-types";
import { formatDate, formatElectionDate, getCountryRegion } from "@/lib/atlas-types";
import { Flag } from "./Flag";
import { LeaderCard } from "./LeaderCard";

export interface ProfileRow {
  label: string;
  count: number;
  tone?: "separated" | "executive" | "collective" | "unknown";
}

interface CountryPanelProps {
  country: Country | null;
  onClose: () => void;
  upcoming: Country[];
  profile: ProfileRow[];
  onSelect: (country: Country) => void;
}

export function CountryPanel({ country, onClose, upcoming, profile, onSelect }: CountryPanelProps) {
  if (!country) {
    return (
      <aside className="country-panel country-panel--empty" aria-label="Detalhes do país">
        <p className="country-panel__intro">
          <MapPin aria-hidden="true" /> Clique no mapa para ver os dados de cada país.
        </p>

        <h2 className="panel-bar">Próximas eleições</h2>
        <ul className="report-list">
          {upcoming.map((item) => {
            const election = item.nextElection;
            if (!election) return null;
            return (
              <li key={election.id}>
                <button type="button" onClick={() => onSelect(item)}>
                  <span className="report-list__kicker">
                    {election.kind}
                    <time dateTime={election.date}>{formatElectionDate(election, "short")}</time>
                  </span>
                  <strong>
                    <Flag iso2={item.iso2} className="report-list__flag" />
                    {item.name}
                  </strong>
                </button>
              </li>
            );
          })}
        </ul>

        <h2 className="panel-bar panel-bar--icon">
          <Activity aria-hidden="true" /> Perfil dos governos
        </h2>
        <ul className="profile-list">
          {profile.map((row) => (
            <li key={row.label}>
              <span>
                {row.tone && (
                  <i className={`legend-dot legend-dot--${row.tone}`} aria-hidden="true" />
                )}
                {row.label}
              </span>
              <b>{row.count}</b>
            </li>
          ))}
        </ul>
      </aside>
    );
  }

  // Mesmas pessoas nos dois cargos; numa chefia coletiva (San Marino, Nicarágua) são todas elas.
  const sameLeader = country.sameLeader && country.headsOfState.length > 0;
  const verifiedAt = country.nextElection?.verifiedAt?.slice(0, 10) ?? null;
  const sourceName = country.sourceUrl?.includes("whitehouse.gov")
    ? "Casa Branca"
    : "diretório da CIA";
  // Fichas sem revisão há mais de um ano podem não refletir trocas recentes de governo.
  const staleSince = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);
  const stale = Boolean(country.sourceUpdatedAt && country.sourceUpdatedAt < staleSince);

  return (
    <aside className="country-panel" aria-label={`Detalhes de ${country.name}`}>
      <div className="country-panel__topline">
        <span className="country-panel__code">{country.iso3}</span>
        <button
          type="button"
          className="icon-button"
          onClick={onClose}
          aria-label="Fechar detalhes do país"
        >
          <X aria-hidden="true" />
        </button>
      </div>
      <div className="country-panel__heading">
        <Flag
          iso2={country.iso2}
          label={`Bandeira de ${country.name}`}
          className="country-panel__flag"
        />
        <div>
          <p>{getCountryRegion(country)}</p>
          <h2>{country.name}</h2>
        </div>
      </div>

      <section className="government-type" aria-labelledby={`government-${country.iso3}`}>
        <h3 id={`government-${country.iso3}`}>
          <Landmark aria-hidden="true" /> Sistema de governo
        </h3>
        {country.government ? (
          <>
            <strong>{country.government.label}</strong>
            <small title={country.government.original}>
              CIA World Factbook, última edição · “{country.government.original}”
            </small>
          </>
        ) : (
          <strong className="government-type__unknown">Não informado na fonte</strong>
        )}
      </section>

      {country.officialCheck ? (
        <p className="country-panel__freshness">
          <ShieldCheck aria-hidden="true" />
          <span>
            Liderança conferida em {formatDate(country.officialCheck.checkedAt, "short")} no site
            oficial:{" "}
            <a href={country.officialCheck.url} target="_blank" rel="noreferrer">
              {country.officialCheck.source}
            </a>
            . A ficha do {sourceName} está atrasada.
          </span>
        </p>
      ) : (
        country.sourceUpdatedAt && (
          <p
            className={`country-panel__freshness ${stale ? "country-panel__freshness--stale" : ""}`}
          >
            {stale && <AlertTriangle aria-hidden="true" />}
            Ficha do {sourceName} revisada em {formatDate(country.sourceUpdatedAt, "short")}
            {stale && ". Pode não refletir mudanças recentes de governo."}
          </p>
        )
      )}

      <div className="country-panel__leaders">
        {sameLeader ? (
          country.headsOfState.map((leader) => (
            <LeaderCard key={leader.id} leader={leader} role="both" />
          ))
        ) : (
          <>
            <LeaderGroup title="Chefe de Estado" leaders={country.headsOfState} role="state" />
            <LeaderGroup
              title="Chefe de Governo"
              leaders={country.headsOfGovernment}
              role="government"
            />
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
            <time
              dateTime={country.nextElection.date.slice(
                0,
                country.nextElection.precision === "year"
                  ? 4
                  : country.nextElection.precision === "month"
                    ? 7
                    : 10,
              )}
              className="election-card__date"
            >
              {formatElectionDate(country.nextElection)}
            </time>
            <p className="election-card__verified">
              {verifiedAt
                ? `Data verificada em ${formatDate(verifiedAt, "short")}`
                : country.nextElection.dateStatus === "tentative"
                  ? "Data provisória: ainda não confirmada oficialmente"
                  : (country.nextElection.precision ?? "day") === "day"
                    ? "Data confirmada pela fonte"
                    : "Data prevista: a fonte ainda não fixou o dia"}
              {" · "}Fonte: {country.nextElection.source ?? "IFES ElectionGuide"}
            </p>
            <a href={country.nextElection.url} target="_blank" rel="noreferrer">
              Consultar fonte eleitoral <ArrowUpRight aria-hidden="true" />
            </a>
          </>
        ) : (
          <div className="election-card__unknown">
            <Vote aria-hidden="true" />
            <strong>Sem eleição nos próximos meses</strong>
            <p>
              O calendário público do IFES ElectionGuide, que cobre cerca de seis meses à frente,
              não tem eleição nacional marcada para este país.
            </p>
          </div>
        )}
      </section>

      <SourceList country={country} sourceName={sourceName} />
    </aside>
  );
}

function LeaderGroup({
  title,
  leaders,
  role,
}: {
  title: string;
  leaders: Country["headsOfState"];
  role: "state" | "government";
}) {
  if (!leaders.length) {
    return (
      <div className="leader-missing">
        <span>{title}</span>
        <strong>Não registrado na fonte</strong>
        <p>O país pode não ter um cargo distinto ou o dado ainda não foi atualizado.</p>
      </div>
    );
  }
  return (
    <>
      {leaders.map((leader) => (
        <LeaderCard key={leader.id} leader={leader} role={role} />
      ))}
    </>
  );
}

function siteHost(url: string): string {
  return new URL(url).hostname.replace(/^www\./, "");
}

// Fontes do país: site oficial do governo (principal), base de dados e veículos de imprensa (secundárias).
function SourceList({ country, sourceName }: { country: Country; sourceName: string }) {
  const sites = country.officialSites ?? [];
  const confirmed = sites.find((site) => site.confirmed);
  const leaderNames = [...country.headsOfState, ...country.headsOfGovernment].map(
    (leader) => leader.name,
  );
  const englishName =
    new Intl.DisplayNames(["en"], { type: "region" }).of(country.iso2.toUpperCase()) ??
    country.name;
  const cnnQuery = leaderNames[0] ? `${leaderNames[0]} ${englishName}` : englishName;

  return (
    <section className="source-list" aria-labelledby={`sources-${country.iso3}`}>
      <h3 id={`sources-${country.iso3}`}>Fontes</h3>

      <div className="source-list__group">
        <span className="source-list__label">Principal · site oficial do governo</span>
        {sites.length ? (
          <>
            <ul>
              {sites.map((site) => (
                <li key={site.url}>
                  <a href={site.url} target="_blank" rel="noreferrer">
                    {siteHost(site.url)} <ArrowUpRight aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
            {confirmed ? (
              <p className="source-list__status source-list__status--ok">
                <ShieldCheck aria-hidden="true" />
                Nome do líder atual encontrado em {siteHost(confirmed.url)}
                {confirmed.checkedAt && ` em ${formatDate(confirmed.checkedAt, "short")}`}.
              </p>
            ) : (
              <p className="source-list__status">
                {sites.some((site) => site.checkedAt)
                  ? "O site respondeu, mas a página inicial não cita o líder; confira pelo link."
                  : "O site não respondeu à conferência automática; confira pelo link."}
              </p>
            )}
          </>
        ) : (
          <p className="source-list__status">
            Não encontramos um site oficial do governo acessível para este país.
          </p>
        )}
      </div>

      <div className="source-list__group">
        <span className="source-list__label">Base de dados</span>
        {country.sourceUrl ? (
          <a href={country.sourceUrl} target="_blank" rel="noreferrer">
            Ficha de {country.name} no {sourceName} <ArrowUpRight aria-hidden="true" />
          </a>
        ) : (
          <p className="source-list__status">Nenhuma base usada pelo atlas cobre este país.</p>
        )}
      </div>

      <div className="source-list__group">
        <span className="source-list__label">Secundárias · imprensa</span>
        <ul>
          <li>
            <a
              href={`https://www.bbc.co.uk/search?q=${encodeURIComponent(`${englishName} country profile`)}`}
              target="_blank"
              rel="noreferrer"
            >
              BBC · perfil do país <ArrowUpRight aria-hidden="true" />
            </a>
          </li>
          <li>
            <a
              href={`https://edition.cnn.com/search?q=${encodeURIComponent(cnnQuery)}`}
              target="_blank"
              rel="noreferrer"
            >
              CNN · notícias do governo <ArrowUpRight aria-hidden="true" />
            </a>
          </li>
        </ul>
      </div>
    </section>
  );
}
