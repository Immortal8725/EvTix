"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";

export type OsmPin = {
  slug: string;
  title: string;
  lat: number;
  lng: number;
  interested?: number;
};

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

function cssVar(name: string, fallback: string) {
  if (typeof document === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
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
  // Source-over with dark bronze. "Lighter" would wash out on pale map tiles.
  ctx.globalCompositeOperation = "source-over";
  const max = spots.reduce((peak, spot) => Math.max(peak, spot.weight), 1);
  for (const spot of spots) {
    const pt = map.latLngToContainerPoint([spot.lat, spot.lng]);
    const radius = 52 + Math.min(64, spot.weight * 4);
    const hot = Math.min(1, spot.weight / max);
    const glow = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, radius);
    const hotStop = hot > 0.75 ? cssVar("--heat-hot", "#3E2708") : hot > 0.45 ? cssVar("--heat-high", "#5C3A0C") : cssVar("--heat-low", "#8A5A12");
    glow.addColorStop(0, hexAlpha(hotStop, 0.55 + hot * 0.35));
    glow.addColorStop(0.62, hexAlpha(cssVar("--heat-mid", "#6B4A10"), 0.28));
    glow.addColorStop(1, `rgba(${cssVar("--heat-edge", "138, 90, 18")}, 0)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function OsmMap({
  centerLat,
  centerLng,
  pins,
  heat = [],
  draft,
  onPick,
  onOpen,
}: {
  centerLat: number;
  centerLng: number;
  pins: OsmPin[];
  heat?: HeatSpot[];
  draft?: { lat: number; lng: number } | null;
  onPick?: (lat: number, lng: number) => void;
  onOpen?: (slug: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const layerRef = useRef<import("leaflet").LayerGroup | null>(null);
  const libRef = useRef<LeafletNS | null>(null);
  const heatCanvas = useRef<HTMLCanvasElement | null>(null);
  const onPickRef = useRef(onPick);
  const onOpenRef = useRef(onOpen);
  const [ready, setReady] = useState(false);
  const [theme, setTheme] = useState("gold");

  useEffect(() => {
    const read = () => setTheme(document.documentElement.dataset.theme === "navy" ? "navy" : "gold");
    read();
    const obs = new MutationObserver(read);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    onPickRef.current = onPick;
    onOpenRef.current = onOpen;
  }, [onPick, onOpen]);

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
      libRef.current = null;
      heatCanvas.current = null;
    };
    // The map is created once. Later effects move it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const placeKey = `${centerLat},${centerLng}|${draft ? `${draft.lat},${draft.lng}` : ""}|${pins
    .map((pin) => `${pin.slug}:${pin.lat}:${pin.lng}`)
    .join(";")}`;
  const markerKey = pins.map((pin) => `${pin.slug}:${pin.interested ?? 0}:${pin.title}`).join(";");
  const placeKeyRef = useRef("");

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    const L = libRef.current;
    if (!map || !group || !L) return;
    group.clearLayers();
    const points: [number, number][] = [];
    for (const pin of pins) {
      points.push([pin.lat, pin.lng]);
      const count = pin.interested ?? 0;
      const icon = L.divIcon({
        className: "evtix-pin",
        html: `<span style="position:relative;display:block;width:16px;height:16px"><span style="display:block;width:16px;height:16px;border-radius:999px;background:${cssVar("--pin", "#0B0B0B")};border:3px solid ${cssVar("--pin-ring", "#D4AF37")};box-shadow:0 0 0 2px ${cssVar("--pin", "#0B0B0B")}"></span><span style="position:absolute;left:22px;top:-10px;background:${cssVar("--pin-ring", "#D4AF37")};color:${cssVar("--on-pin", "#0B0B0B")};border:1px solid ${cssVar("--pin", "#0B0B0B")};border-radius:999px;font:700 11px/1.2 Outfit,sans-serif;padding:1px 4px;white-space:nowrap">${count}</span></span>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });
      const marker = L.marker([pin.lat, pin.lng], { icon, zIndexOffset: 500 });
      marker.bindTooltip(`${pin.title} · ${count} interested`, { direction: "top" });
      marker.on("click", (event) => {
        if (event.originalEvent) L.DomEvent.stopPropagation(event.originalEvent);
        onOpenRef.current?.(pin.slug);
      });
      marker.addTo(group);
    }
    if (draft) {
      points.push([draft.lat, draft.lng]);
      L.circleMarker([draft.lat, draft.lng], {
        radius: 9,
        color: cssVar("--pin", "#0B0B0B"),
        weight: 3,
        fillColor: cssVar("--pin-ring", "#D4AF37"),
        fillOpacity: 1,
      }).addTo(group);
    }
    const moved = placeKey !== placeKeyRef.current;
    placeKeyRef.current = placeKey;
    if (!moved) return;
    if (onPickRef.current && draft) {
      map.panTo([draft.lat, draft.lng]);
    } else if (points.length > 1) {
      map.fitBounds(L.latLngBounds(points).pad(0.25), { maxZoom: 14 });
    } else if (points.length === 1) {
      map.setView(points[0], 14);
    } else {
      map.setView([centerLat, centerLng], 12);
    }
    // placeKey and markerKey cover the pin data used above
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeKey, markerKey, ready, theme]);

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
  }, [heatKey, ready, theme]);

  return (
    <div className="relative z-0 h-[420px] overflow-hidden rounded-2xl border border-[var(--line)]">
      <div ref={host} className="h-full w-full" />
    </div>
  );
}
