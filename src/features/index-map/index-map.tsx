"use client";

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import type { FeatureCollection, MultiPolygon } from "geojson";
import type { FilterSpecification } from "maplibre-gl";
import { parseAsInteger, useQueryStates } from "nuqs";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Layer, type MapLayerMouseEvent, NavigationControl, Popup, Source } from "react-map-gl/maplibre";
import { AtlasMapLazy } from "@/features/map/atlas-map-lazy";
import { boundsOf } from "@/features/region/region-layers";
import { useRegions } from "@/features/region/region-picker";
import { api } from "@/lib/api";
import { call, RequestFailed } from "@/lib/api/request";
import { fillColorExpression, formatIndex, indexColor, noIndexColor } from "./color-scale";
import { IndexHistory } from "./index-history";
import { IndexLegend } from "./index-legend";
import { addNoIndexHatch, noIndexHatch } from "./no-index-hatch";
import { RegionCard } from "./region-card";
import styles from "./index-map.module.css";

type Phenomenon = components["schemas"]["Phenomenon"];
type Category = components["schemas"]["Category"];
type PhenomenonIndex = components["schemas"]["PhenomenonIndex"];

/** How often an open map asks for a newer computation. The shortest refresh interval is 5 minutes. */
const indexRefetchMs = 60_000;

/** A saved computation, which never changes once made. */
const snapshotQuery = (phenomenonId: number, snapshotId: number) => ({
  queryKey: ["phenomena", phenomenonId, "index", "history", snapshotId],
  queryFn: () =>
    call(() => api.GET("/phenomena/{phenomenonId}/index/history/{snapshotId}", { params: { path: { phenomenonId, snapshotId } } })),
  staleTime: Number.POSITIVE_INFINITY,
});

export const indexFillLayer = "index-fill";
const hasNoIndex: FilterSpecification = ["!=", ["typeof", ["get", "value"]], "number"];

interface Hover {
  regionId: number;
  longitude: number;
  latitude: number;
}

/**
 * The home page: the current partition painted by one published phenomenon's last index. A
 * category is chosen first, then one of its phenomena, which is the one layer shown. A slider
 * under the map goes back through the index's past computations (ADR 0023).
 */
export function IndexMap() {
  const [selection, setSelection] = useQueryStates(
    { category: parseAsInteger, phenomenon: parseAsInteger, at: parseAsInteger },
    { history: "replace" },
  );
  const queryClient = useQueryClient();
  const { municipalities, partition } = useRegions();
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: () => call(() => api.GET("/categories")),
  });
  const phenomena = useQuery({
    queryKey: ["phenomena", "published"],
    queryFn: () => call(() => api.GET("/phenomena", { params: { query: { status: "published" } } })),
  });

  // Only categories with something to show; their phenomena by name, as the API lists them.
  const layers = useMemo(() => {
    const byCategory = new Map<number, Phenomenon[]>();
    for (const phenomenon of phenomena.data?.items ?? []) {
      if (phenomenon.categoryId !== undefined) {
        byCategory.set(phenomenon.categoryId, [...(byCategory.get(phenomenon.categoryId) ?? []), phenomenon]);
      }
    }
    return (categories.data?.items ?? [])
      .filter((category) => byCategory.has(category.id))
      .map((category) => ({ category, phenomena: byCategory.get(category.id)! }));
  }, [categories.data, phenomena.data]);

  // A phenomenon in the URL decides its category; otherwise the category in the URL, or the first.
  const chosen = layers.flatMap((layer) => layer.phenomena).find((phenomenon) => phenomenon.id === selection.phenomenon);
  const group = layers.find((layer) => layer.category.id === (chosen?.categoryId ?? selection.category)) ?? layers[0];
  const phenomenon = chosen && group?.phenomena.includes(chosen) ? chosen : group?.phenomena[0];

  const index = useQuery({
    queryKey: ["phenomena", phenomenon?.id, "index"],
    queryFn: async (): Promise<PhenomenonIndex | null> => {
      try {
        return await call(() => api.GET("/phenomena/{phenomenonId}/index", { params: { path: { phenomenonId: phenomenon!.id } } }));
      } catch (error) {
        // Not computed yet: a map with no index, not a failure.
        if (error instanceof RequestFailed && error.code === "index_not_computed") {
          return null;
        }
        throw error;
      }
    },
    enabled: phenomenon !== undefined,
    refetchInterval: indexRefetchMs,
  });
  const history = useQuery({
    queryKey: ["phenomena", phenomenon?.id, "index", "history"],
    queryFn: () => call(() => api.GET("/phenomena/{phenomenonId}/index/history", { params: { path: { phenomenonId: phenomenon!.id } } })),
    enabled: phenomenon !== undefined,
    refetchInterval: indexRefetchMs,
  });

  // The computations before the current one: the slider's last step is the index itself.
  const past = useMemo(() => {
    const now = index.data?.computedAt;
    return (history.data?.items ?? []).filter((item) => now === undefined || item.computedAt < now);
  }, [history.data, index.data]);
  const pastShown = selection.at === null ? undefined : past.find((item) => item.snapshotId === selection.at);
  const snapshot = useQuery({
    ...snapshotQuery(phenomenon?.id ?? 0, pastShown?.snapshotId ?? 0),
    enabled: phenomenon !== undefined && pastShown !== undefined,
    // While the next one loads, the map keeps the one before rather than flashing.
    placeholderData: keepPreviousData,
  });
  const position = pastShown ? past.indexOf(pastShown) : past.length;
  // The computation before the one shown, to tell whether a region's risk went up or down.
  const before = past[position - 1];
  const previous = useQuery({
    ...snapshotQuery(phenomenon?.id ?? 0, before?.snapshotId ?? 0),
    enabled: phenomenon !== undefined && before !== undefined,
  });

  // A moment that is gone, thinned or from before the phenomenon's last change, is now.
  const gone = selection.at !== null && ((history.isSuccess && !pastShown) || snapshot.isError);
  useEffect(() => {
    if (gone) {
      void setSelection({ at: null });
    }
  }, [gone, setSelection]);

  // The neighbours, so that stepping or playing never waits.
  useEffect(() => {
    if (!phenomenon) {
      return;
    }
    for (const neighbour of [past[position - 1], past[position + 1]]) {
      if (neighbour) {
        void queryClient.prefetchQuery(snapshotQuery(phenomenon.id, neighbour.snapshotId));
      }
    }
  }, [queryClient, phenomenon, past, position]);

  // A moment is kept with its phenomenon, so that a link to it says what it shows.
  const showPosition = useCallback(
    (next: number) => void setSelection({ category: phenomenon?.categoryId ?? null, phenomenon: phenomenon?.id ?? null, at: past[next]?.snapshotId ?? null }),
    [past, phenomenon, setSelection],
  );

  if (partition.isError) {
    const notLoaded = partition.error instanceof RequestFailed && partition.error.code === "partition_not_loaded";
    return (
      <p className={styles.problem} role="alert">
        {notLoaded ? "The atlas has no regions yet. Once an admin loads them, the map appears here." : "The map could not be loaded. Reload the page to try again."}
      </p>
    );
  }
  if (categories.isError || phenomena.isError) {
    return (
      <p className={styles.problem} role="alert">
        The phenomena could not be loaded. Reload the page to try again.
      </p>
    );
  }
  if (!partition.data || !categories.data || !phenomena.data) {
    return <p className={styles.loading}>Loading the map...</p>;
  }

  return (
    <>
      {group && phenomenon ? (
        <LayerPicker
          layers={layers}
          category={group.category}
          phenomenon={phenomenon}
          onCategory={(category) => void setSelection({ category, phenomenon: null, at: null })}
          onPhenomenon={(id) => void setSelection({ category: group.category.id, phenomenon: id, at: null })}
        />
      ) : (
        <p className={styles.lead}>No phenomenon is published yet. Once an admin publishes one, its map appears here.</p>
      )}
      <IndexMapView
        partition={partition.data}
        municipalities={municipalities.data}
        phenomenon={phenomenon}
        index={pastShown ? (snapshot.data ?? index.data) : index.data}
        indexState={index.isError ? "failed" : index.isPending ? "loading" : "ready"}
        past={pastShown !== undefined}
        previous={before ? previous.data : undefined}
      />
      {phenomenon && history.data && past.length > 0 && (
        <IndexHistory past={past} nowComputedAt={index.data?.computedAt} since={history.data.since} position={position} onPosition={showPosition} />
      )}
    </>
  );
}

interface LayerPickerProps {
  layers: { category: Category; phenomena: Phenomenon[] }[];
  category: Category;
  phenomenon: Phenomenon;
  onCategory: (id: number) => void;
  onPhenomenon: (id: number) => void;
}

/** The category, then one of its phenomena: the layer the map shows. */
function LayerPicker({ layers, category, phenomenon, onCategory, onPhenomenon }: LayerPickerProps) {
  const phenomena = layers.find((layer) => layer.category.id === category.id)?.phenomena ?? [];
  return (
    <>
      <div className={styles.controls}>
        <div className={styles.control}>
          <label htmlFor="map-category" className={styles.controlLabel}>Category</label>
          <select id="map-category" className={styles.select} value={category.id} onChange={(event) => onCategory(Number(event.target.value))} data-testid="map-category">
            {layers.map((layer) => (
              <option key={layer.category.id} value={layer.category.id}>
                {layer.category.name}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.control}>
          <span id="map-phenomenon-label" className={styles.controlLabel}>Phenomenon</span>
          <div className={styles.chips} role="radiogroup" aria-labelledby="map-phenomenon-label" data-testid="map-phenomena">
            {phenomena.map((candidate) => (
              <label key={candidate.id} className={styles.chip}>
                <input type="radio" name="map-phenomenon" value={candidate.id} checked={candidate.id === phenomenon.id} onChange={() => onPhenomenon(candidate.id)} />
                <span>{candidate.name}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
      {phenomenon.description && <p className={styles.description}>{phenomenon.description}</p>}
    </>
  );
}

interface IndexMapViewProps {
  partition: components["schemas"]["RegionPartition"];
  municipalities: components["schemas"]["MunicipalityCollection"] | undefined;
  phenomenon: Phenomenon | undefined;
  /** Null before the first computation, undefined while loading. */
  index: PhenomenonIndex | null | undefined;
  indexState: "loading" | "failed" | "ready";
  /** Whether `index` is a past computation rather than the current one. */
  past: boolean;
  /** The computation before `index`, if there is one and it has loaded. */
  previous: PhenomenonIndex | undefined;
}

function IndexMapView({ partition, municipalities, phenomenon, index, indexState, past, previous }: IndexMapViewProps) {
  const [hover, setHover] = useState<Hover>();
  const [selectedId, setSelectedId] = useState<number>();
  const closeCard = useCallback(() => setSelectedId(undefined), []);
  const stops = phenomenon?.indexColorStops ?? null;

  // Regions are matched by id: right after a partition change the index may still be on the
  // previous version, and a current region it lacks has no index.
  const data = useMemo<FeatureCollection<MultiPolygon>>(() => {
    const values = new Map(index?.regions.map((region) => [region.regionId, region.value]));
    const municipalityNames = new Map(municipalities?.features.map((feature) => [feature.id, feature.properties.name]));
    return {
      type: "FeatureCollection",
      features: partition.features.map((region) => ({
        type: "Feature",
        geometry: region.geometry as MultiPolygon,
        properties: {
          id: region.id,
          name: region.properties.name,
          municipality: municipalityNames.get(region.properties.municipalityCode) ?? "",
          value: values.get(region.id) ?? null,
        },
      })),
    };
  }, [partition, municipalities, index]);
  const bounds = useMemo(() => boundsOf(partition.features.map((region) => region.geometry)), [partition]);
  // Room for the legend, which sits over the bottom-left corner: beside the regions on a wide
  // screen, under them on a narrow one. Read once, as the initial view is.
  const [padding] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(max-width: 560px)").matches ? { top: 24, right: 24, bottom: 190, left: 24 } : { top: 32, right: 56, bottom: 32, left: 330 },
  );

  let note: string | undefined;
  if (phenomenon && !stops) {
    note = "This map has no colour scale yet.";
  } else if (indexState === "failed") {
    note = "The index could not be loaded. It will be tried again shortly.";
  } else if (index === null) {
    note = "The index has not been computed yet.";
  }

  const hovered = hover && data.features.find((feature) => feature.properties?.id === hover.regionId)?.properties;
  const track = (event: MapLayerMouseEvent) => {
    const regionId = event.features?.[0]?.properties?.id as number | undefined;
    setHover(regionId === undefined ? undefined : { regionId, longitude: event.lngLat.lng, latitude: event.lngLat.lat });
  };
  // A click on a region opens its card; a click beside the regions closes it.
  const select = (event: MapLayerMouseEvent) => {
    track(event);
    setSelectedId(event.features?.[0]?.properties?.id as number | undefined);
  };
  const selected = selectedId === undefined ? undefined : data.features.find((feature) => feature.properties?.id === selectedId)?.properties;
  const previousValue = useMemo(
    () => (previous && selectedId !== undefined ? (previous.regions.find((region) => region.regionId === selectedId)?.value ?? null) : undefined),
    [previous, selectedId],
  );

  return (
    <div className={styles.mapFrame} data-testid="index-map">
      <AtlasMapLazy
        initialViewState={{ bounds, fitBoundsOptions: { padding } }}
        dragRotate={false}
        touchPitch={false}
        style={{ width: "100%", height: "100%" }}
        interactiveLayerIds={[indexFillLayer]}
        cursor={hover ? "pointer" : "grab"}
        onLoad={(event) => addNoIndexHatch(event.target)}
        onMouseMove={track}
        onClick={select}
        onMouseLeave={() => setHover(undefined)}
      >
        <NavigationControl position="top-right" showCompass={false} />
        <Source id="index-regions" type="geojson" data={data}>
          <Layer
            id={indexFillLayer}
            type="fill"
            paint={{ "fill-color": stops ? fillColorExpression(stops) : noIndexColor, "fill-opacity": 0.85 }}
          />
          <Layer id="index-no-index" type="fill" filter={hasNoIndex} paint={{ "fill-pattern": noIndexHatch, "fill-opacity": 0.85 }} />
          <Layer id="index-outline" type="line" paint={{ "line-color": "#ffffff", "line-width": 1, "line-opacity": 0.9 }} />
          <Layer
            id="index-selected"
            type="line"
            filter={["==", ["get", "id"], selectedId ?? -1]}
            paint={{ "line-color": "#16191f", "line-width": 3.5 }}
          />
          <Layer
            id="index-hovered"
            type="line"
            filter={["==", ["get", "id"], hover?.regionId ?? -1]}
            paint={{ "line-color": "#16191f", "line-width": 2.5 }}
          />
        </Source>
        {municipalities && (
          <Source id="index-municipalities" type="geojson" data={municipalities as unknown as FeatureCollection}>
            <Layer id="index-municipalities-border" type="line" paint={{ "line-color": "#16191f", "line-width": 1.6, "line-opacity": 0.6 }} />
          </Source>
        )}
        {hover && hovered && hover.regionId !== selectedId && (
          <Popup longitude={hover.longitude} latitude={hover.latitude} closeButton={false} closeOnClick={false} offset={12} maxWidth="240px">
            <div className={styles.tooltip} data-testid="region-tooltip">
              <strong>{hovered.name as string}</strong>
              {hovered.municipality ? <span className={styles.tooltipMuted}>{hovered.municipality as string}</span> : null}
              {phenomenon && (
                <span className={styles.tooltipValue}>
                  <span
                    className={styles.tooltipSwatch}
                    data-no-index={hovered.value === null || undefined}
                    style={{ background: stops ? indexColor(stops, hovered.value as number | null) : noIndexColor }}
                    aria-hidden="true"
                  />
                  {hovered.value === null ? "No index" : `Index ${formatIndex(hovered.value as number)}`}
                </span>
              )}
            </div>
          </Popup>
        )}
      </AtlasMapLazy>
      {/* The left column: the chosen region's card on top, the legend at the bottom. */}
      <div className={styles.mapSide}>
        {phenomenon && selected && (
          <RegionCard
            name={selected.name as string}
            municipality={selected.municipality as string}
            phenomenon={phenomenon}
            value={selected.value as number | null}
            computedAt={index?.computedAt}
            previous={previous && previousValue !== undefined ? { value: previousValue, computedAt: previous.computedAt } : undefined}
            onClose={closeCard}
          />
        )}
        {phenomenon && <IndexLegend name={phenomenon.name} stops={stops} computedAt={index?.computedAt} past={past} note={note} />}
      </div>
    </div>
  );
}
