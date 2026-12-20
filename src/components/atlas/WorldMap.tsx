import { useEffect, useMemo } from "react";
import { CircleMarker, GeoJSON, MapContainer, ZoomControl, useMap } from "react-leaflet";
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

function meanLongitude(ring: Position[] | undefined): number {
  if (!ring?.length) return 0;
  return ring.reduce((sum, point) => sum + (point[0] ?? 0), 0) / ring.length;
}

function shiftPolygon(polygon: Position[][], delta: number): Position[][] {
  return polygon.map((ring) =>
    ring.map((point) => [(point[0] ?? 0) + delta, point[1] ?? 0, ...point.slice(2)] as Position),
  );
}

// Países com partes dos dois lados da linha de 180° (Quiribati, EUA, Nova Zelândia, Rússia, Fiji):
// cada ilha é deslocada 360° para ficar do mesmo lado da maior delas. Sem isso o país aparece
// partido nas duas pontas do mapa e o enquadramento abre o mundo inteiro.
function joinAcrossAntimeridian(polygons: Position[][][]): Position[][][] {
  if (polygons.length < 2) return polygons;
  const reference = polygons.reduce((largest, polygon) =>
    (polygon[0]?.length ?? 0) > (largest[0]?.length ?? 0) ? polygon : largest,
  );
  const referenceLon = meanLongitude(reference[0]);
  return polygons.map((polygon) => {
    const turns = Math.round((referenceLon - meanLongitude(polygon[0])) / 360);
    return turns ? shiftPolygon(polygon, turns * 360) : polygon;
  });
}

// Leaflet otherwise draws a straight line across the whole map when a ring
// jumps between +180 and -180 degrees (Russia, Fiji and Antarctica).
const unwrappedWorld: FeatureCollection = {
  ...world,
  features: world.features.map((item) => {
    const crossesRing = ["010", "242", "643"].includes(numericId(item));
    const geometry = item.geometry;
    if (geometry.type === "Polygon") {
      return crossesRing
        ? { ...item, geometry: { ...geometry, coordinates: geometry.coordinates.map(unwrapRing) } }
        : item;
    }
    if (geometry.type === "MultiPolygon") {
      const rings = crossesRing
        ? geometry.coordinates.map((polygon) => polygon.map(unwrapRing))
        : geometry.coordinates;
      return { ...item, geometry: { ...geometry, coordinates: joinAcrossAntimeridian(rings) } };
    }
    return item;
  }),
};

function numericId(item: Feature): string {
  return String(item.id ?? "").padStart(3, "0");
}

// Países ausentes do contorno 1:50 milhões do Natural Earth: um ponto na capital (Tuvalu: Funafuti).
const POINT_ONLY: Record<string, [number, number]> = { TUV: [-8.52, 179.2] };
// Abaixo desta área somada (graus²), as ilhas somem no mapa: cada uma ganha um círculo de destaque.
const SMALL_AREA = 6;
const MAX_MARKERS = 40;

function polygonsOf(shape: Feature): Position[][][] {
  if (shape.geometry.type === "Polygon") return [shape.geometry.coordinates];
  if (shape.geometry.type === "MultiPolygon") return shape.geometry.coordinates;
  return [];
}

/** Centro de cada ilha de um país pequeno demais para ser visto; vazio para os demais. */
function smallCountryMarkers(shape: Feature): [number, number][] {
  const boxes = polygonsOf(shape).map((polygon) => {
    const ring = polygon[0] ?? [];
    const lons = ring.map((point) => point[0] ?? 0);
    const lats = ring.map((point) => point[1] ?? 0);
    const [west, east, south, north] = [
      Math.min(...lons),
      Math.max(...lons),
      Math.min(...lats),
      Math.max(...lats),
    ];
    return {
      center: [(south + north) / 2, (west + east) / 2] as [number, number],
      area: (east - west) * (north - south),
    };
  });
  const total = boxes.reduce((sum, box) => sum + box.area, 0);
  return total < SMALL_AREA ? boxes.slice(0, MAX_MARKERS).map((box) => box.center) : [];
}

function MapController({
  countries,
  selectedIso,
  resetKey,
}: Pick<WorldMapProps, "countries" | "selectedIso" | "resetKey">) {
  const map = useMap();
  const country = countries.find((item) => item.iso3 === selectedIso);
  const shape = country
    ? unwrappedWorld.features.find((item) => numericId(item) === country.numeric)
    : undefined;
  const point = country ? POINT_ONLY[country.iso3] : undefined;
  const markers = useMemo<[number, number][]>(
    () => (shape ? smallCountryMarkers(shape) : point ? [point] : []),
    [shape, point],
  );

  useEffect(() => {
    if (shape) {
      map.flyToBounds(L.geoJSON(shape).getBounds(), {
        padding: [45, 45],
        maxZoom: 5,
        duration: 0.65,
      });
    } else if (point) {
      map.flyTo(point, 5, { duration: 0.65 });
    }
  }, [map, shape, point]);

  useEffect(() => {
    if (resetKey > 0) map.flyTo([24, 12], 2, { duration: 0.65 });
  }, [map, resetKey]);

  return (
    <>
      {markers.map((center) => (
        <CircleMarker
          key={`${selectedIso}-${center.join(",")}`}
          center={center}
          radius={10}
          interactive={false}
          pathOptions={{
            className: "atlas-small-marker",
            color: "var(--map-selected-stroke)",
            weight: 2,
            fillColor: "var(--map-hover)",
            fillOpacity: 0.25,
          }}
        />
      ))}
    </>
  );
}

export default function WorldMap({
  countries,
  visibleIsos,
  selectedIso,
  resetKey,
  onSelect,
}: WorldMapProps) {
  const countryByNumeric = useMemo(
    () => new Map(countries.map((country) => [country.numeric, country])),
    [countries],
  );
  const visible = useMemo(() => new Set(visibleIsos), [visibleIsos]);

  const styleFor = (item?: Feature): PathOptions => {
    const country = countryByNumeric.get(item ? numericId(item) : "");
    const isVisible = !country || visible.has(country.iso3);
    const isSelected = country?.iso3 === selectedIso;
    let fill = "var(--map-unknown)";
    if (country?.collective) fill = "var(--map-collective)";
    else if (country?.sameLeader) fill = "var(--map-executive)";
    else if (country && country.headsOfState.length && country.headsOfGovernment.length)
      fill = "var(--map-separated)";
    return {
      color: isSelected ? "var(--map-selected-stroke)" : "var(--map-boundary)",
      weight: isSelected ? 2 : 0.7,
      opacity: isVisible ? 1 : 0.25,
      fillColor: fill,
      fillOpacity: isSelected ? 1 : isVisible ? 0.95 : 0.12,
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
      <MapContainer
        center={[24, 12]}
        zoom={2}
        minZoom={2}
        maxZoom={7}
        zoomControl={false}
        attributionControl={false}
        worldCopyJump
        maxBounds={[
          [-85, -220],
          [85, 220],
        ]}
        maxBoundsViscosity={0.7}
        className="world-map"
      >
        <GeoJSON
          key={`${selectedIso ?? "none"}-${visibleIsos.join("-")}`}
          data={unwrappedWorld as FeatureCollection<Geometry>}
          style={styleFor}
          onEachFeature={onEachFeature}
        />
        <ZoomControl position="bottomright" />
        <MapController countries={countries} selectedIso={selectedIso} resetKey={resetKey} />
      </MapContainer>
      <div className="map-legend" aria-label="Legenda do mapa">
        <span>
          <i className="legend-dot legend-dot--separated" />
          Chefias distintas
        </span>
        <span>
          <i className="legend-dot legend-dot--executive" />
          Mesmo líder nos dois cargos
        </span>
        <span>
          <i className="legend-dot legend-dot--collective" />
          Chefia coletiva
        </span>
        <span>
          <i className="legend-dot legend-dot--unknown" />
          Dados incompletos
        </span>
      </div>
      <p className="map-credit">
        Fronteiras:{" "}
        <a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">
          Natural Earth
        </a>
        . As cores descrevem a estrutura dos cargos, não ideologias.
      </p>
    </div>
  );
}
