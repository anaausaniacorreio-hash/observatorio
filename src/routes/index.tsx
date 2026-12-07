import { lazy, Suspense, useMemo, useState } from "react";
import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { ArrowDown, ArrowUpRight, BookOpen, CalendarDays, Database, Globe2, RotateCcw, Search, ShieldCheck } from "lucide-react";
import initialData from "@/data/atlas.json";
import type { AtlasSnapshot, Country } from "@/lib/atlas-types";
import { countrySearchText, getCountryRegion, nextElections } from "@/lib/atlas-types";
import { getAtlasSnapshot } from "@/lib/atlas-snapshot.functions";
import { SearchPanel } from "@/components/atlas/SearchPanel";
import { CountryPanel } from "@/components/atlas/CountryPanel";
import { ElectionAgenda } from "@/components/atlas/ElectionAgenda";

const WorldMap = lazy(() => import("@/components/atlas/WorldMap"));
const bundledSnapshot = initialData as AtlasSnapshot;

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Atlas do Poder — Quem governa o mundo" },
      { name: "description", content: "Explore um mapa mundial com chefes de Estado e de Governo, partidos políticos e próximas eleições nacionais em 195 países." },
      { property: "og:title", content: "Atlas do Poder — Quem governa o mundo" },
      { property: "og:description", content: "Líderes atuais, partidos e eleições nacionais em um mapa interativo de 195 países." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: async () => {
    const latest = await getAtlasSnapshot();
    return latest ?? { snapshot: bundledSnapshot, refreshedAt: bundledSnapshot.generatedAt, live: false };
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

  const regions = useMemo(() => Array.from(new Set(snapshot.countries.flatMap((country) => country.continents))).sort((a, b) => a.localeCompare(b, "pt-BR")), [snapshot.countries]);
  const filteredCountries = useMemo(() => {
    const normalizedQuery = query.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
    return snapshot.countries.filter((country) => {
      if (normalizedQuery && !countrySearchText(country).includes(normalizedQuery)) return false;
      if (region && getCountryRegion(country) !== region) return false;
      if (electionOnly && !country.nextElection) return false;
      return true;
    });
  }, [electionOnly, query, region, snapshot.countries]);

  const selectedCountry = snapshot.countries.find((country) => country.iso3 === selectedIso) ?? null;
  const elections = useMemo(() => nextElections(snapshot.countries), [snapshot.countries]);
  const updatedLabel = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(refreshedAt));

  function selectCountry(country: Country) {
    setSelectedIso(country.iso3);
    if (window.matchMedia("(max-width: 1279px)").matches) {
      window.setTimeout(() => document.getElementById("country-details")?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
    }
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="header-inner">
          <a href="#top" className="brand" aria-label="Atlas do Poder — início">
            <span className="brand__mark"><Globe2 aria-hidden="true" /></span>
            <span><strong>Atlas do Poder</strong><small>Política global, em perspectiva</small></span>
          </a>
          <nav className="header-nav" aria-label="Navegação principal">
            <a href="#atlas">Explorar mapa</a>
            <a href="#agenda-title">Eleições</a>
            <a href="#fontes">Fontes e método</a>
          </nav>
          <a href="#atlas" className="header-cta">Abrir atlas <ArrowDown aria-hidden="true" /></a>
        </div>
      </header>

      <main id="top">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero__copy">
            <p className="eyebrow"><span className="live-dot" /> Panorama político global</p>
            <h1 id="hero-title">Quem governa<br />o mundo, <em>hoje.</em></h1>
            <p className="hero__description">Um mapa vivo para conhecer líderes, partidos e eleições nacionais — com contexto, fontes e atualização semanal.</p>
            <a href="#atlas" className="hero__link">Comece pela busca ou escolha um país <ArrowDown aria-hidden="true" /></a>
          </div>
          <div className="hero__stats" aria-label="Resumo dos dados">
            <div><strong>{snapshot.countries.length}</strong><span>países e Estados</span></div>
            <div><strong>{elections.length}</strong><span>eleições com data</span></div>
            <div><strong>7</strong><span>dias entre atualizações</span></div>
          </div>
        </section>

        <section id="atlas" className="atlas-section" aria-label="Mapa político mundial">
          <div className="atlas-toolbar">
            <div className="atlas-toolbar__status"><ShieldCheck aria-hidden="true" /><span>Dados consultados em <strong>{updatedLabel}</strong></span><i /> <span>{live ? "Versão mais recente salva" : "Primeira versão publicada"}</span></div>
            <span className="atlas-toolbar__hint"><Search aria-hidden="true" /> Busque também por nome de líder ou partido</span>
          </div>
          <div className="atlas-workspace">
            <SearchPanel countries={filteredCountries} allCountries={snapshot.countries} query={query} region={region} electionOnly={electionOnly} selectedIso={selectedIso} regions={regions} onQueryChange={setQuery} onRegionChange={setRegion} onElectionOnlyChange={setElectionOnly} onSelect={selectCountry} />
            <section className="map-panel" aria-label="Mapa interativo">
              <div className="map-panel__topbar">
                <div><p className="eyebrow">Mapa político</p><h2>O mundo em perspectiva</h2></div>
                <button type="button" className="reset-button" onClick={() => { setResetKey((value) => value + 1); setSelectedIso(null); }}><RotateCcw aria-hidden="true" /> Reenquadrar</button>
              </div>
              <ClientOnly fallback={<div className="map-loading"><Globe2 aria-hidden="true" /><span>Desenhando o mapa mundial…</span></div>}>
                <Suspense fallback={<div className="map-loading"><Globe2 aria-hidden="true" /><span>Desenhando o mapa mundial…</span></div>}>
                  <WorldMap countries={snapshot.countries} visibleIsos={filteredCountries.map((country) => country.iso3)} selectedIso={selectedIso} resetKey={resetKey} onSelect={selectCountry} />
                </Suspense>
              </ClientOnly>
            </section>
            <div id="country-details" className="country-details-anchor">
              <CountryPanel country={selectedCountry} onClose={() => setSelectedIso(null)} />
            </div>
          </div>
        </section>

        <div className="content-wrap">
          <ElectionAgenda countries={elections} onSelect={selectCountry} />

          <section id="fontes" className="method-section" aria-labelledby="method-title">
            <div className="method-section__intro">
              <p className="eyebrow"><BookOpen aria-hidden="true" /> Fontes e método</p>
              <h2 id="method-title">Informação política,<br /><em>sem caixa-preta.</em></h2>
              <p>Cada ficha leva ao registro original. Quando uma fonte não informa um cargo ou data, o atlas mostra a lacuna em vez de completá-la com suposições.</p>
            </div>
            <div className="method-grid">
              <article><span><Database aria-hidden="true" /></span><h3>Líderes e partidos</h3><p>Dados estruturados do Wikidata. Mandatos sem encerramento são comparados pela data de início; chefias coletivas são preservadas.</p><a href={snapshot.sources.leadersUrl} target="_blank" rel="noreferrer">Consultar o projeto <ArrowUpRight aria-hidden="true" /></a></article>
              <article><span><CalendarDays aria-hidden="true" /></span><h3>Calendário eleitoral</h3><p>Eleições nacionais futuras com data confirmada pelo Global Election Index, licenciado sob CC BY 4.0. Pleitos regionais são excluídos.</p><a href={snapshot.sources.electionsUrl} target="_blank" rel="noreferrer">Consultar a fonte <ArrowUpRight aria-hidden="true" /></a></article>
              <article><span><RotateCcw aria-hidden="true" /></span><h3>Revisão semanal</h3><p>Uma nova consulta é salva toda segunda-feira. Se uma fonte estiver indisponível, a última versão completa permanece no ar.</p><span className="method-grid__meta">Próxima atualização: segunda, 09:00 UTC</span></article>
            </div>
          </section>
        </div>
      </main>

      <footer className="site-footer">
        <div><span className="brand__mark"><Globe2 aria-hidden="true" /></span><strong>Atlas do Poder</strong></div>
        <p>Informação cívica aberta para entender quem governa.</p>
        <a href="#top">Voltar ao topo <ArrowUpRight aria-hidden="true" /></a>
      </footer>
    </div>
  );
}
