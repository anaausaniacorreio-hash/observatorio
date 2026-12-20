import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Crown,
  Database,
  Globe2,
  LayoutGrid,
  Map as MapIcon,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  ShieldCheck,
  UserRound,
  Users,
  Vote,
} from "lucide-react";
import initialData from "@/data/atlas.json";
import type { AtlasSnapshot, Country } from "@/lib/atlas-types";
import { countrySearchText, getCountryRegion, isMonarchy, nextElections } from "@/lib/atlas-types";
import { getAtlasSnapshot } from "@/lib/atlas-snapshot.functions";
import { SearchPanel } from "@/components/atlas/SearchPanel";
import { CountryPanel, type ProfileRow } from "@/components/atlas/CountryPanel";
import { ElectionAgenda } from "@/components/atlas/ElectionAgenda";
import { ThemeToggle } from "@/components/atlas/ThemeToggle";

const WorldMap = lazy(() => import("@/components/atlas/WorldMap"));
const bundledSnapshot = initialData as AtlasSnapshot;

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Observatório — Quem governa o mundo" },
      {
        name: "description",
        content:
          "Explore um mapa mundial com chefes de Estado e de governo e próximas eleições nacionais em 195 países, com fontes oficiais.",
      },
      { property: "og:title", content: "Observatório — Quem governa o mundo" },
      {
        property: "og:description",
        content: "Líderes atuais e eleições nacionais em um mapa interativo de 195 países.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: async () => {
    const latest = await getAtlasSnapshot();
    return (
      latest ?? { snapshot: bundledSnapshot, refreshedAt: bundledSnapshot.generatedAt, live: false }
    );
  },
  component: Index,
});

function Index() {
  const { snapshot, refreshedAt, live } = Route.useLoaderData();
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState("");
  const [electionOnly, setElectionOnly] = useState(false);
  const [selectedIso, setSelectedIso] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  // Menu lateral começa escondido para o mapa ocupar a largura; a escolha fica salva no navegador.
  const [navOpen, setNavOpen] = useState(false);
  useEffect(() => {
    if (window.localStorage.getItem("observatorio-nav") === "open") setNavOpen(true);
  }, []);
  function toggleNav(open: boolean) {
    setNavOpen(open);
    window.localStorage.setItem("observatorio-nav", open ? "open" : "closed");
  }

  const regions = useMemo(
    () =>
      Array.from(new Set(snapshot.countries.flatMap((country) => country.continents))).sort(
        (a, b) => a.localeCompare(b, "pt-BR"),
      ),
    [snapshot.countries],
  );
  const filteredCountries = useMemo(() => {
    const normalizedQuery = query
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("pt-BR")
      .trim();
    return snapshot.countries.filter((country) => {
      if (normalizedQuery && !countrySearchText(country).includes(normalizedQuery)) return false;
      if (region && getCountryRegion(country) !== region) return false;
      if (electionOnly && !country.nextElection) return false;
      return true;
    });
  }, [electionOnly, query, region, snapshot.countries]);

  const selectedCountry =
    snapshot.countries.find((country) => country.iso3 === selectedIso) ?? null;
  const elections = useMemo(() => nextElections(snapshot.countries), [snapshot.countries]);
  // As abas mostram só regiões que têm países (a mesma regra do filtro: a primeira região de cada país).
  const tabRegions = useMemo(
    () =>
      regions.filter((item) =>
        snapshot.countries.some((country) => getCountryRegion(country) === item),
      ),
    [regions, snapshot.countries],
  );
  const profile = useMemo(() => buildProfile(snapshot.countries), [snapshot.countries]);
  const upcoming = useMemo(
    () =>
      elections
        .filter(
          (country) =>
            country.nextElection?.dateStatus !== "tentative" &&
            (country.nextElection?.precision ?? "day") === "day",
        )
        .slice(0, 5),
    [elections],
  );
  const updatedLabel = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(refreshedAt));

  function selectCountry(country: Country) {
    setSelectedIso(country.iso3);
    if (window.matchMedia("(max-width: 1279px)").matches) {
      window.setTimeout(
        () =>
          document
            .getElementById("country-details")
            ?.scrollIntoView({ behavior: "smooth", block: "start" }),
        120,
      );
    }
  }

  function focusSearch() {
    const input = document.getElementById("country-search");
    input?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => input?.focus({ preventScroll: true }), 250);
  }

  return (
    <div className={`app-shell ${navOpen ? "app-shell--nav-open" : "app-shell--nav-closed"}`}>
      <button
        type="button"
        className="nav-toggle"
        onClick={() => toggleNav(true)}
        aria-label="Abrir menu lateral"
        aria-expanded={navOpen}
        hidden={navOpen}
      >
        <PanelLeftOpen aria-hidden="true" />
      </button>
      <aside className="side-nav" aria-label="Menu lateral" inert={!navOpen}>
        <button
          type="button"
          className="side-nav__close"
          onClick={() => toggleNav(false)}
          aria-label="Esconder menu lateral"
        >
          <PanelLeftClose aria-hidden="true" />
        </button>
        <a href="#top" className="side-nav__brand" aria-label="Observatório — início">
          <span className="side-nav__logo">
            <Globe2 aria-hidden="true" />
            <strong>Observatório</strong>
          </span>
          <small>Política global</small>
        </a>
        <nav className="side-nav__links" aria-label="Seções">
          <button type="button" onClick={focusSearch}>
            <Search aria-hidden="true" /> Buscar
          </button>
          <a href="#atlas">
            <MapIcon aria-hidden="true" /> Mapa mundial
          </a>
          <a href="#painel">
            <LayoutGrid aria-hidden="true" /> Panorama
          </a>
          <a href="#agenda-title">
            <CalendarDays aria-hidden="true" /> Agenda eleitoral
          </a>
          <a href="#fontes">
            <BookOpen aria-hidden="true" /> Fontes e método
          </a>
        </nav>
        <div className="side-nav__footer">
          <ThemeToggle className="theme-toggle--side" />
          <p>
            <span className="live-dot" /> Dados de {updatedLabel}
          </p>
        </div>
      </aside>

      <header className="site-header">
        <div className="header-inner">
          <a href="#top" className="brand" aria-label="Observatório — início">
            <span className="brand__mark">
              <Globe2 aria-hidden="true" />
            </span>
            <span>
              <strong>Observatório</strong>
              <small>Política global, em perspectiva</small>
            </span>
          </a>
          <nav className="header-nav" aria-label="Navegação principal">
            <a href="#atlas">Explorar mapa</a>
            <a href="#agenda-title">Eleições</a>
            <a href="#fontes">Fontes e método</a>
          </nav>
          <ThemeToggle />
          <a href="#atlas" className="header-cta">
            Abrir atlas <ArrowDown aria-hidden="true" />
          </a>
        </div>
      </header>

      <main id="top">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero__copy">
            <p className="eyebrow">
              <span className="live-dot" /> Panorama político global
            </p>
            <h1 id="hero-title">
              Quem governa
              <br />o mundo, <em>hoje.</em>
            </h1>
            <p className="hero__description">
              Um mapa vivo para conhecer chefes de Estado, chefes de governo e as próximas eleições
              nacionais, com fontes oficiais e atualização semanal.
            </p>
            <a href="#atlas" className="hero__link">
              Comece pela busca ou escolha um país <ArrowDown aria-hidden="true" />
            </a>
          </div>
        </section>

        <section id="atlas" className="atlas-section" aria-label="Mapa político mundial">
          <div className="atlas-toolbar">
            <div className="atlas-toolbar__status">
              <ShieldCheck aria-hidden="true" />
              <span>
                Dados consultados em <strong>{updatedLabel}</strong>
              </span>
              <i /> <span>{live ? "Versão mais recente salva" : "Primeira versão publicada"}</span>
            </div>
            <span className="atlas-toolbar__hint">
              <Search aria-hidden="true" /> Busque também pelo nome do líder
            </span>
          </div>
          <div className="atlas-workspace">
            <SearchPanel
              countries={filteredCountries}
              allCountries={snapshot.countries}
              query={query}
              region={region}
              electionOnly={electionOnly}
              selectedIso={selectedIso}
              regions={regions}
              onQueryChange={setQuery}
              onRegionChange={setRegion}
              onElectionOnlyChange={setElectionOnly}
              onSelect={selectCountry}
            />
            <section className="map-panel" aria-label="Mapa interativo">
              <div className="map-panel__topbar">
                <div>
                  <p className="eyebrow">Mapa político</p>
                  <h2>O mundo em perspectiva</h2>
                </div>
                <button
                  type="button"
                  className="reset-button"
                  onClick={() => {
                    setResetKey((value) => value + 1);
                    setSelectedIso(null);
                  }}
                >
                  <RotateCcw aria-hidden="true" /> Reenquadrar
                </button>
              </div>
              <ClientOnly
                fallback={
                  <div className="map-loading">
                    <Globe2 aria-hidden="true" />
                    <span>Desenhando o mapa mundial…</span>
                  </div>
                }
              >
                <Suspense
                  fallback={
                    <div className="map-loading">
                      <Globe2 aria-hidden="true" />
                      <span>Desenhando o mapa mundial…</span>
                    </div>
                  }
                >
                  <WorldMap
                    countries={snapshot.countries}
                    visibleIsos={filteredCountries.map((country) => country.iso3)}
                    selectedIso={selectedIso}
                    resetKey={resetKey}
                    onSelect={selectCountry}
                  />
                </Suspense>
              </ClientOnly>
              <div className="region-tabs" role="group" aria-label="Filtrar por região">
                <span className="region-tabs__title">Regiões</span>
                <button
                  type="button"
                  aria-pressed={!region}
                  className={!region ? "is-active" : ""}
                  onClick={() => setRegion("")}
                >
                  Todas
                </button>
                {tabRegions.map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={region === item}
                    className={region === item ? "is-active" : ""}
                    onClick={() => setRegion(region === item ? "" : item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </section>
            <div id="country-details" className="country-details-anchor">
              <CountryPanel
                country={selectedCountry}
                onClose={() => setSelectedIso(null)}
                upcoming={upcoming}
                profile={profile}
                onSelect={selectCountry}
              />
            </div>
          </div>

          <section id="painel" className="theme-tiles" aria-labelledby="painel-title">
            <h2 id="painel-title" className="panel-bar">
              Panorama
            </h2>
            <div className="theme-tiles__grid">
              <div>
                <Globe2 aria-hidden="true" />
                <strong>{snapshot.countries.length}</strong>
                <span>Países e Estados</span>
              </div>
              <div>
                <Users aria-hidden="true" />
                <strong>{profile[0]?.count ?? 0}</strong>
                <span>Chefias distintas</span>
              </div>
              <div>
                <UserRound aria-hidden="true" />
                <strong>{profile[1]?.count ?? 0}</strong>
                <span>Mesmo líder nos dois cargos</span>
              </div>
              <div>
                <Crown aria-hidden="true" />
                <strong>{profile[4]?.count ?? 0}</strong>
                <span>Monarquias</span>
              </div>
              <button
                type="button"
                aria-pressed={electionOnly}
                className={electionOnly ? "is-active" : ""}
                onClick={() => setElectionOnly(!electionOnly)}
              >
                <Vote aria-hidden="true" />
                <strong>{elections.length}</strong>
                <span>Com eleição marcada</span>
              </button>
            </div>
          </section>
        </section>

        <div className="content-wrap">
          <ElectionAgenda countries={elections} onSelect={selectCountry} />

          <section id="fontes" className="method-section" aria-labelledby="method-title">
            <div className="method-section__intro">
              <p className="eyebrow">
                <BookOpen aria-hidden="true" /> Fontes e método
              </p>
              <h2 id="method-title">
                Informação política,
                <br />
                <em>sem caixa-preta.</em>
              </h2>
              <p>
                Só fontes oficiais: nada vem da Wikipédia, do Wikidata ou de sites que dependem
                deles. Cada ficha leva ao registro original. Quando uma fonte não informa um dado, o
                atlas mostra a lacuna em vez de completá-la com suposições.
              </p>
            </div>
            <div className="method-grid">
              <article>
                <span>
                  <Database aria-hidden="true" />
                </span>
                <h3>Líderes</h3>
                <p>
                  Diretório oficial "World Leaders" da CIA, revisado semanalmente, com o cargo de
                  cada chefe de Estado e de governo. Os EUA, fora do diretório, vêm da Casa Branca.
                  A fonte não informa partido, foto nem data de posse, e o atlas não completa esses
                  campos com outras fontes. Cada ficha mostra quando foi revisada. O sistema de
                  governo vem da última edição do CIA World Factbook, encerrado pela CIA em 2026.
                </p>
                <a href={snapshot.sources.leadersUrl} target="_blank" rel="noreferrer">
                  Consultar o diretório <ArrowUpRight aria-hidden="true" />
                </a>
              </article>
              <article>
                <span>
                  <CalendarDays aria-hidden="true" />
                </span>
                <h3>Calendário eleitoral</h3>
                <p>
                  Próximas eleições nacionais do IFES ElectionGuide, que usa fontes oficiais como as
                  autoridades eleitorais de cada país. O calendário público cobre cerca de seis
                  meses. Datas ainda não oficializadas aparecem como provisórias, e referendos ficam
                  de fora. Dados usados de forma não comercial, com atribuição ao IFES.
                </p>
                <a href={snapshot.sources.electionsUrl} target="_blank" rel="noreferrer">
                  Consultar a fonte <ArrowUpRight aria-hidden="true" />
                </a>
              </article>
              <article>
                <span>
                  <RotateCcw aria-hidden="true" />
                </span>
                <h3>Revisão semanal</h3>
                <p>
                  Uma nova consulta é salva toda segunda-feira. Se uma fonte estiver indisponível, a
                  última versão completa permanece no ar.
                </p>
                <span className="method-grid__meta">Próxima atualização: segunda, 09:00 UTC</span>
              </article>
            </div>
          </section>
        </div>
      </main>

      <footer className="site-footer">
        <div>
          <span className="brand__mark">
            <Globe2 aria-hidden="true" />
          </span>
          <strong>Observatório</strong>
        </div>
        <p>
          Líderes: CIA World Leaders e Casa Branca. Eleições: IFES ElectionGuide. Sistemas de
          governo: CIA World Factbook. Nomes de países: Unicode CLDR.
        </p>
        <a href="#top">
          Voltar ao topo <ArrowUpRight aria-hidden="true" />
        </a>
      </footer>
    </div>
  );
}

// Contagens do painel direito e da faixa "Panorama". A ordem importa: os blocos usam os índices 0, 1 e 4.
function buildProfile(countries: Country[]): ProfileRow[] {
  let separated = 0;
  let executive = 0;
  let collective = 0;
  let unknown = 0;
  let monarchies = 0;
  for (const country of countries) {
    if (country.collective) collective += 1;
    else if (country.sameLeader) executive += 1;
    else if (country.headsOfState.length && country.headsOfGovernment.length) separated += 1;
    else unknown += 1;
    if (isMonarchy(country)) monarchies += 1;
  }
  return [
    { label: "Chefias distintas", count: separated, tone: "separated" },
    { label: "Mesmo líder nos dois cargos", count: executive, tone: "executive" },
    { label: "Chefia coletiva", count: collective, tone: "collective" },
    { label: "Dados incompletos", count: unknown, tone: "unknown" },
    { label: "Monarquias", count: monarchies },
  ];
}
