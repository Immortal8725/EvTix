import { useEffect } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

type Dot = { id: string; name: string; lat: number; lng: number; buyers: number; strong: boolean };
type Pin = { slug: string; name: string; lat: number; lng: number };

function Fly({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo(center, 11, { duration: 0.6 });
  }, [center, map]);
  return null;
}

export function CityMap({
  center,
  dots,
  pins,
}: {
  center: [number, number];
  dots: Dot[];
  pins: Pin[];
}) {
  return (
    <MapContainer center={center} zoom={11} scrollWheelZoom={false} className="h-80 w-full" aria-label="City map of buyer clusters and venues">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
      />
      <Fly center={center} />
      {dots.map((dot) => (
        <CircleMarker
          key={dot.id}
          center={[dot.lat, dot.lng]}
          radius={dot.strong ? 18 : 12}
          pathOptions={{ color: "#d4a23a", fillColor: "#e8c36a", fillOpacity: dot.strong ? 0.55 : 0.35, weight: 1 }}
        >
          <Popup>
            {dot.name}
            <br />
            about {Math.round(dot.buyers / 10) * 10} buyers
          </Popup>
        </CircleMarker>
      ))}
      {pins.map((pin) => (
        <CircleMarker key={pin.slug} center={[pin.lat, pin.lng]} radius={7} pathOptions={{ color: "#f4efe6", fillColor: "#1a1408", fillOpacity: 1, weight: 2 }}>
          <Popup>{pin.name}</Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
