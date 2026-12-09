"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";

export type OsmPin = {
  slug: string;
  title: string;
  lat: number;
  lng: number;
  interested?: number;
  /** More than one event at this venue point: the pin shows how many. */
  events?: number;
  slugs?: string[];
};

export type OsmBubble = { city: string; lat: number; lng: number; count: number };

/** Azantix lavender ramp: soft lavender, violet, then a warm spark where it is hottest. */
const HEAT_LOW = "#b58ae6";
const HEAT_MID = "#8a3fc9";
const HEAT_HOT = "#ff6a2d";
const LAV = "#e7ccff";
const INK = "#1a1020";
const VIOLET = "#6a35a8";

export type HeatSpot = {
  lat: number;
  lng: number;
  weight: number;
};

type LeafletNS = typeof import("leaflet");

function hexAlpha(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawHeat(L: LeafletNS, map: import("leaflet").Map, canvas: HTMLCanvasElement, spots: HeatSpot[]) {
  const size = map.getSize();
  const topLeft = map.containerPointToLayerPoint([0, 0]);
  L.DomUtil.setPosition(canvas, topLeft);
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, size.x) * dpr;
  canvas.height = Math.max(1, size.y) * dpr;
  canvas.style.width = `${size.x}px`;
  canvas.style.height = `${size.y}px`;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size.x, size.y);
  if (!spots.length) return;
  // Events that land on the same screen cell add together, so a busy city glows hotter than a quiet one
  // and the picture stays readable from the whole-country view down to a street.
  const CELL = 18;
  const cells = new Map<string, { x: number; y: number; weight: number }>();
  for (const spot of spots) {
    const pt = map.latLngToContainerPoint([spot.lat, spot.lng]);
    if (pt.x < -160 || pt.y < -160 || pt.x > size.x + 160 || pt.y > size.y + 160) continue;
    const key = `${Math.round(pt.x / CELL)}:${Math.round(pt.y / CELL)}`;
    const cell = cells.get(key);
    if (cell) {
      cell.weight += spot.weight;
    } else {
      cells.set(key, { x: pt.x, y: pt.y, weight: spot.weight });
    }
  }
  const list = [...cells.values()];
  if (!list.length) return;
  const max = list.reduce((peak, cell) => Math.max(peak, cell.weight), 1);
  list.sort((a, b) => a.weight - b.weight);
  for (const cell of list) {
    const radius = 34 + Math.min(58, Math.sqrt(cell.weight) * 8);
    const hot = Math.min(1, cell.weight / max);
    const core = hot > 0.7 ? HEAT_HOT : hot > 0.35 ? HEAT_MID : HEAT_LOW;
    const glow = ctx.createRadialGradient(cell.x, cell.y, 0, cell.x, cell.y, radius);
    glow.addColorStop(0, hexAlpha(core, 0.42 + hot * 0.4));
    glow.addColorStop(0.5, hexAlpha(HEAT_MID, 0.1 + hot * 0.2));
    glow.addColorStop(1, hexAlpha(HEAT_LOW, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cell.x, cell.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function moved0(prev: string, next: string) {
  return prev !== next;
}

export function OsmMap({
  centerLat,
  centerLng,
  pins,
  heat = [],
  draft,
  onPick,
  onOpen,
  onGroup,
  radiusKm,
  bubbles = [],
  cityZoom = 9,
  onCity,
  bounds,
  heightClass = "h-[420px]",
}: {
  centerLat: number;
  centerLng: number;
  pins: OsmPin[];
  heat?: HeatSpot[];
  draft?: { lat: number; lng: number } | null;
  onPick?: (lat: number, lng: number) => void;
  onOpen?: (slug: string) => void;
  /** A pin with several events: receives all their slugs. Without it, the map zooms in on the pin. */
  onGroup?: (slugs: string[]) => void;
  /** Draws the search radius around the centre. */
  radiusKm?: number | null;
  /** City bubbles for the zoomed-out country view. Venue pins take over from cityZoom. */
  bubbles?: OsmBubble[];
  cityZoom?: number;
  onCity?: (city: string) => void;
  /** Fit the whole of this box (for example South Africa) whenever it changes. */
  bounds?: [[number, number], [number, number]] | null;
  heightClass?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const layerRef = useRef<import("leaflet").LayerGroup | null>(null);
  const libRef = useRef<LeafletNS | null>(null);
  const heatCanvas = useRef<HTMLCanvasElement | null>(null);
  const onPickRef = useRef(onPick);
  const onOpenRef = useRef(onOpen);
  const onGroupRef = useRef(onGroup);
  const onCityRef = useRef(onCity);
  const pinLayerRef = useRef<import("leaflet").LayerGroup | null>(null);
  const bubbleLayerRef = useRef<import("leaflet").LayerGroup | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    onPickRef.current = onPick;
    onOpenRef.current = onOpen;
    onGroupRef.current = onGroup;
    onCityRef.current = onCity;
  }, [onPick, onOpen, onGroup, onCity]);

  useEffect(() => {
    let dead = false;
    (async () => {
      const L = await import("leaflet");
      if (dead || !host.current || mapRef.current) return;
      const map = L.map(host.current, { zoomControl: true }).setView([centerLat, centerLng], 12);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap",
      }).addTo(map);
      const canvas = L.DomUtil.create("canvas", "evtix-heat") as HTMLCanvasElement;
      canvas.style.pointerEvents = "none";
      map.getPanes().overlayPane.appendChild(canvas);
      heatCanvas.current = canvas;
      const group = L.layerGroup().addTo(map);
      pinLayerRef.current = L.layerGroup();
      bubbleLayerRef.current = L.layerGroup();
      map.on("click", (event) => {
        onPickRef.current?.(event.latlng.lat, event.latlng.lng);
      });
      mapRef.current = map;
      layerRef.current = group;
      libRef.current = L;
      setReady(true);
      window.setTimeout(() => map.invalidateSize(), 80);
    })();
    return () => {
      dead = true;
      mapRef.current?.remove();
      mapRef.current = null;
      layerRef.current = null;
      pinLayerRef.current = null;
      bubbleLayerRef.current = null;
      libRef.current = null;
      heatCanvas.current = null;
    };
    // The map is created once. Later effects move it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const boundsKey = bounds ? bounds.flat().join(",") : "";
  const placeKey = `${centerLat},${centerLng}|${radiusKm ?? ""}|${boundsKey}|${draft ? `${draft.lat},${draft.lng}` : ""}|${pins
    .map((pin) => `${pin.slug}:${pin.lat}:${pin.lng}`)
    .join(";")}`;
  const markerKey = pins.map((pin) => `${pin.slug}:${pin.interested ?? 0}:${pin.events ?? 1}:${pin.title}`).join(";");
  const bubbleKey = bubbles.map((b) => `${b.city}:${b.lat}:${b.lng}:${b.count}`).join(";");
  const placeKeyRef = useRef("");
  const showBubblesRef = useRef<() => void>(() => {});

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    const pinLayer = pinLayerRef.current;
    const bubbleLayer = bubbleLayerRef.current;
    const L = libRef.current;
    if (!map || !group || !pinLayer || !bubbleLayer || !L) return;
    group.clearLayers();
    pinLayer.clearLayers();
    bubbleLayer.clearLayers();
    const points: [number, number][] = [];
    for (const pin of pins) {
      points.push([pin.lat, pin.lng]);
      const many = (pin.events ?? 1) > 1;
      const label = many ? `${pin.events}` : `${pin.interested ?? 0}`;
      const icon = L.divIcon({
        className: "evtix-pin",
        html: `<span style="position:relative;display:block;width:16px;height:16px"><span style="display:block;width:16px;height:16px;border-radius:${many ? "5px" : "999px"};background:${INK};border:3px solid ${LAV}"></span><span style="position:absolute;left:18px;top:-10px;background:${LAV};color:${INK};border:1px solid ${INK};border-radius:999px;font:700 11px/1.2 Outfit,sans-serif;padding:1px 4px;white-space:nowrap">${label}</span></span>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });
      const labelText = many ? `${pin.title} · ${pin.events} events here` : `${pin.title} · ${pin.interested ?? 0} interested`;
      const marker = L.marker([pin.lat, pin.lng], { icon, title: labelText, zIndexOffset: 500 });
      const tooltip = document.createElement("span");
      tooltip.textContent = labelText;
      marker.bindTooltip(tooltip, { direction: "top" });
      marker.on("click", (event) => {
        if (event.originalEvent) L.DomEvent.stopPropagation(event.originalEvent);
        if (many) {
          if (onGroupRef.current) onGroupRef.current(pin.slugs || []);
          else map.setView([pin.lat, pin.lng], Math.min(18, map.getZoom() + 3));
        } else {
          onOpenRef.current?.(pin.slug);
        }
      });
      marker.addTo(pinLayer);
    }
    for (const bubble of bubbles) {
      const size = Math.min(64, 34 + Math.sqrt(bubble.count) * 4);
      const icon = L.divIcon({
        className: "evtix-pin",
        html: `<span style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:999px;background:${INK};color:${LAV};border:3px solid ${LAV};font:700 13px/1.1 Outfit,sans-serif;text-align:center">${bubble.count}</span>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });
      const labelText = `${bubble.city} · ${bubble.count} upcoming event${bubble.count === 1 ? "" : "s"}`;
      const marker = L.marker([bubble.lat, bubble.lng], { icon, title: labelText, zIndexOffset: 400 });
      const tooltip = document.createElement("span");
      tooltip.textContent = labelText;
      marker.bindTooltip(tooltip, { direction: "top" });
      marker.on("click", (event) => {
        if (event.originalEvent) L.DomEvent.stopPropagation(event.originalEvent);
        if (onCityRef.current) onCityRef.current(bubble.city);
        else map.setView([bubble.lat, bubble.lng], Math.max(cityZoom, 10));
      });
      marker.addTo(bubbleLayer);
    }
    const showBubbles = () => {
      const zoomedOut = bubbles.length > 0 && map.getZoom() < cityZoom;
      if (zoomedOut) {
        if (map.hasLayer(pinLayer)) map.removeLayer(pinLayer);
        if (!map.hasLayer(bubbleLayer)) bubbleLayer.addTo(map);
      } else {
        if (map.hasLayer(bubbleLayer)) map.removeLayer(bubbleLayer);
        if (!map.hasLayer(pinLayer)) pinLayer.addTo(map);
      }
    };
    showBubbles();
    map.off("zoomend", showBubblesRef.current);
    showBubblesRef.current = showBubbles;
    map.on("zoomend", showBubbles);
    if (radiusKm) {
      const ring = L.circle([centerLat, centerLng], {
        radius: radiusKm * 1000,
        color: VIOLET,
        weight: 2,
        fillColor: LAV,
        fillOpacity: 0.12,
        interactive: false,
      }).addTo(group);
      L.circleMarker([centerLat, centerLng], { radius: 5, color: INK, weight: 2, fillColor: "#ffffff", fillOpacity: 1, interactive: false }).addTo(group);
      if (moved0(placeKeyRef.current, placeKey)) {
        map.fitBounds(ring.getBounds(), { maxZoom: 14 });
        placeKeyRef.current = placeKey;
        return;
      }
    }
    if (draft) {
      points.push([draft.lat, draft.lng]);
      L.circleMarker([draft.lat, draft.lng], {
        radius: 9,
        color: INK,
        weight: 2,
        fillColor: LAV,
        fillOpacity: 1,
      }).addTo(group);
    }
    const moved = placeKey !== placeKeyRef.current;
    placeKeyRef.current = placeKey;
    if (!moved) return;
    if (bounds) {
      map.fitBounds(bounds, { maxZoom: 14 });
    } else if (onPickRef.current && draft) {
      map.panTo([draft.lat, draft.lng]);
    } else if (points.length > 1) {
      map.fitBounds(L.latLngBounds(points).pad(0.25), { maxZoom: 14 });
    } else if (points.length === 1) {
      map.setView(points[0], 14);
    } else {
      map.setView([centerLat, centerLng], 12);
    }
    // placeKey, markerKey and bubbleKey cover the pin data used above
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeKey, markerKey, bubbleKey, ready]);

  const heatKey = heat.map((spot) => `${spot.lat},${spot.lng},${spot.weight}`).join(";");

  useEffect(() => {
    const map = mapRef.current;
    const L = libRef.current;
    const canvas = heatCanvas.current;
    if (!map || !L || !canvas) return;
    const draw = () => drawHeat(L, map, canvas, heat);
    draw();
    map.on("move zoom moveend zoomend", draw);
    return () => {
      map.off("move zoom moveend zoomend", draw);
    };
    // heatKey tracks the spots
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heatKey, ready]);

  return (
    <div className={`relative z-0 ${heightClass} overflow-hidden rounded-2xl border border-[var(--line)]`}>
      <div ref={host} className="h-full w-full" />
    </div>
  );
}
