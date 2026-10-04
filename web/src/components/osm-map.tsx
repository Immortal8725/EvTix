"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";

export type OsmPin = {
  slug: string;
  title: string;
  lat: number;
  lng: number;
};

type LeafletNS = typeof import("leaflet");

export function OsmMap({
  centerLat,
  centerLng,
  pins,
  draft,
  onPick,
  onOpen,
}: {
  centerLat: number;
  centerLng: number;
  pins: OsmPin[];
  draft?: { lat: number; lng: number } | null;
  onPick?: (lat: number, lng: number) => void;
  onOpen?: (slug: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const layerRef = useRef<import("leaflet").LayerGroup | null>(null);
  const libRef = useRef<LeafletNS | null>(null);
  const onPickRef = useRef(onPick);
  const onOpenRef = useRef(onOpen);
  const [ready, setReady] = useState(false);
  onPickRef.current = onPick;
  onOpenRef.current = onOpen;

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
    };
    // The map is created once. Later effects move it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signature = `${centerLat},${centerLng}|${draft ? `${draft.lat},${draft.lng}` : ""}|${pins
    .map((pin) => `${pin.slug}:${pin.lat}:${pin.lng}`)
    .join(";")}`;

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    const L = libRef.current;
    if (!map || !group || !L) return;
    group.clearLayers();
    const icon = L.divIcon({
      className: "evtix-pin",
      html: '<span style="display:block;width:16px;height:16px;border-radius:999px;background:#e4b93b;border:2px solid #0c0906"></span>',
      iconSize: [16, 16],
      iconAnchor: [8, 8],
    });
    const points: [number, number][] = [];
    for (const pin of pins) {
      points.push([pin.lat, pin.lng]);
      const marker = L.marker([pin.lat, pin.lng], { icon });
      marker.bindTooltip(pin.title, { direction: "top" });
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
        color: "#0c0906",
        weight: 2,
        fillColor: "#e4b93b",
        fillOpacity: 1,
      }).addTo(group);
    }
    if (onPickRef.current && draft) {
      map.panTo([draft.lat, draft.lng]);
    } else if (points.length > 1) {
      map.fitBounds(L.latLngBounds(points).pad(0.25), { maxZoom: 14 });
    } else if (points.length === 1) {
      map.setView(points[0], 14);
    } else {
      map.setView([centerLat, centerLng], 12);
    }
    // signature covers center, draft, and pins
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, ready]);

  return (
    <div className="relative z-0 h-[420px] overflow-hidden rounded-2xl border border-[var(--line)]">
      <div ref={host} className="h-full w-full" />
    </div>
  );
}
