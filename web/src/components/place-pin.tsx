"use client";

import { OsmMap } from "@/components/osm-map";
import { cityCenter, fromPlace } from "@/lib/nearby";
import { Field, Input } from "@/components/ui";

export function PlacePin({
  city,
  address,
  onAddress,
  pin,
  onPin,
}: {
  city: string;
  address: string;
  onAddress: (value: string) => void;
  pin: { lat: number; lng: number } | null;
  onPin: (pin: { lat: number; lng: number }) => void;
}) {
  const [centerLat, centerLng] = pin ? [pin.lat, pin.lng] : cityCenter(city);

  return (
    <div className="space-y-3">
      <Field label="Address or Google place">
        <Input
          value={address}
          placeholder="44 Jorissen Street, or a Google Maps link"
          onChange={(e) => {
            const value = e.target.value;
            onAddress(value);
            const found = fromPlace(value);
            if (found) onPin({ lat: found[0], lng: found[1] });
          }}
        />
      </Field>
      <p className="text-sm text-paper/70">
        A typed address is enough when the place is already on the map. If it is not, drop one pin. That pin replaces any earlier one.
      </p>
      <OsmMap
        centerLat={centerLat}
        centerLng={centerLng}
        pins={[]}
        draft={pin}
        onPick={(lat, lng) => onPin({ lat, lng })}
      />
      <p className="text-xs text-paper/70">{pin ? "One pin is set for this event." : "No pin yet. Until you drop one, the event glows at its city centre on the map."}</p>
    </div>
  );
}
