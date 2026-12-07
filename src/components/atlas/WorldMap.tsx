import { useEffect, useMemo } from "react";
import { GeoJSON, MapContainer, ZoomControl, useMap } from "react-leaflet";
import L, { type Layer, type PathOptions } from "leaflet";
import { feature } from "topojson-client";
import type { Feature, FeatureCollection, Geometry, Position } from "geojson";
import type { GeometryCollection, Topology } from "topojson-specification";
import worldData from "world-atlas/countries-50m.json";
import type { Country } from "@/lib/atlas-types";
import "leaflet/dist/leaflet.css";

interface WorldMapProps {
  countries: Country[];
  visibleIsos: string[];
  selectedIso: string | null;
  resetKey: number;
  onSelect: (country: Country) => void;
}

const topology = worldData as unknown as Topology<{ countries: GeometryCollection }>;
const world = feature(topology, topology.objects.countries) as FeatureCollection;

function unwrapRing(ring: Position[]): Position[] {
  let offset = 0;
  return ring.map((point, index) => {
    const longitude = point[0] ?? 0;
    const latitude = point[1] ?? 0;
    if (index > 0) {
      const previous = ring[index - 1]?.[0] ?? longitude;
      const delta = longitude - previous;
      if (delta > 180) offset -= 360;
      else if (delta < -180) offset += 360;
    }
    return [longitude + offset, latitude, ...point.slice(2)] as Position;
  });
}

// Leaflet otherwise draws a straight line across the whole map when a ring
// jumps between +180 and -180 degrees (Russia, Fiji and Antarctica).
const unwrappedWorld: FeatureCollection = {
  ...world,
  features: world.features.map((item) => {
    if (!["010", "242", "643"].includes(numericId(item))) return item;
    const geometry = item.geometry;
    if (geometry.type === "Polygon") return { ...item, geometry: { ...geometry, coordinates: geometry.coordinates.map(unwrapRing) } };
    if (geometry.type === "MultiPolygon") return { ...item, geometry: { ...geometry, coordinates: geometry.coordinates.map((polygon) => polygon.map(unwrapRing)) } };
    return item;
  }),
};

function numericId(item: Feature): string {
  return String(item.id ?? "").padStart(3, "0");
}

function MapController({ countries, selectedIso, resetKey }: Pick<WorldMapProps, "countries" | "selectedIso" | "resetKey">) {
  const map = useMap();

  useEffect(() => {
    if (!selectedIso) return;
    const country = countries.find((item) => item.iso3 === selectedIso);
    const shape = unwrappedWorld.features.find((item) => numericId(item) === country?.numeric);
    if (!shape) return;
    const bounds = L.geoJSON(shape).getBounds();
    map.flyToBounds(bounds, { padding: [45, 45], maxZoom: 5, duration: 0.65 });
  }, [countries, map, selectedIso]);

  useEffect(() => {
    if (resetKey > 0) map.flyTo([24, 12], 2, { duration: 0.65 });
  }, [map, resetKey]);

  return null;
}

export default function WorldMap({ countries, visibleIsos, selectedIso, resetKey, onSelect }: WorldMapProps) {
  const countryByNumeric = useMemo(() => new Map(countries.map((country) => [country.numeric, country])), [countries]);
  const visible = useMemo(() => new Set(visibleIsos), [visibleIsos]);

  const styleFor = (item?: Feature): PathOptions => {
    const country = countryByNumeric.get(item ? numericId(item) : "");
    const isVisible = !country || visible.has(country.iso3);
    const isSelected = country?.iso3 === selectedIso;
    let fill = "var(--map-unknown)";
    if (country?.collective) fill = "var(--map-collective)";
    else if (country?.sameLeader) fill = "var(--map-executive)";
    else if (country && country.headsOfState.length && country.headsOfGovernment.length) fill = "var(--map-separated)";
    return {
      color: isSelected ? "var(--map-selected-stroke)" : "var(--map-boundary)",
      weight: isSelected ? 2 : 0.7,
      opacity: isVisible ? 1 : 0.25,
      fillColor: fill,
      fillOpacity: isSelected ? 1 : isVisible ? 0.82 : 0.12,
      className: "atlas-country-shape",
    };
  };

  const onEachFeature = (item: Feature, layer: Layer) => {
    const country = countryByNumeric.get(numericId(item));
    if (!country || !("bindTooltip" in layer)) return;
    const path = layer as L.Path & L.Tooltip;
    path.bindTooltip(country.name, { direction: "auto", opacity: 1, className: "atlas-tooltip" });
    path.on("add", () => {
      const element = path.getElement();
      if (!element) return;
      element.setAttribute("data-country", country.iso3);
      element.setAttribute("role", "button");
      element.setAttribute("tabindex", "0");
      element.setAttribute("aria-label", `Abrir dados de ${country.name}`);
      element.addEventListener("keydown", (event: Event) => {
        const keyboardEvent = event as KeyboardEvent;
        if (keyboardEvent.key === "Enter" || keyboardEvent.key === " ") {
          event.preventDefault();
          onSelect(country);
        }
      });
    });
    path.on({
      mouseover: () => {
        path.setStyle({ weight: 1.8, color: "var(--map-hover)", fillOpacity: 1 });
        path.bringToFront();
      },
      mouseout: () => path.setStyle(styleFor(item)),
      click: () => onSelect(country),
    });
  };

  return (
    <div className="map-shell">
      <MapContainer center={[24, 12]} zoom={2} minZoom={2} maxZoom={7} zoomControl={false} attributionControl={false} worldCopyJump maxBounds={[[-85, -220], [85, 220]]} maxBoundsViscosity={0.7} className="world-map">
        <GeoJSON key={`${selectedIso ?? "none"}-${visibleIsos.join("-")}`} data={unwrappedWorld as FeatureCollection<Geometry>} style={styleFor} onEachFeature={onEachFeature} />
        <ZoomControl position="bottomright" />
        <MapController countries={countries} selectedIso={selectedIso} resetKey={resetKey} />
      </MapContainer>
      <div className="map-legend" aria-label="Legenda do mapa">
        <span><i className="legend-dot legend-dot--separated" />Chefias distintas</span>
        <span><i className="legend-dot legend-dot--executive" />Mesmo líder nos dois cargos</span>
        <span><i className="legend-dot legend-dot--collective" />Chefia coletiva</span>
        <span><i className="legend-dot legend-dot--unknown" />Dados incompletos</span>
      </div>
      <p className="map-credit">Fronteiras: <a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">Natural Earth</a>. As cores descrevem a estrutura dos cargos, não ideologias.</p>
    </div>
  );
}
