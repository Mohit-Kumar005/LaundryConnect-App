import { useEffect, useRef, useState } from "react";
import { Crosshair, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

const DEFAULT_CENTER: [number, number] = [12.9716, 77.5946]; // Bengaluru

export interface PickedLocation {
  lat: number;
  lng: number;
}

/**
 * Free OpenStreetMap-based picker (Leaflet, no API key). The customer clicks
 * the map or drags the pin to set their address location. Rendered only on
 * the client — Leaflet is imported dynamically after mount.
 */
export function LocationPicker({
  value,
  onChange,
}: {
  value: PickedLocation | null;
  onChange: (loc: PickedLocation) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const markerRef = useRef<import("leaflet").Marker | null>(null);
  const placeRef = useRef<(lat: number, lng: number) => void>(() => {});
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = await import("leaflet");
      await import("leaflet/dist/leaflet.css");
      if (cancelled || !containerRef.current || mapRef.current) return;

      const start = value ? ([value.lat, value.lng] as [number, number]) : DEFAULT_CENTER;
      const map = L.map(containerRef.current, { attributionControl: true }).setView(start, 13);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);

      const icon = L.icon({
        iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
        iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
        shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
        iconSize: [25, 41],
        iconAnchor: [12, 41],
      });

      const place = (lat: number, lng: number) => {
        if (markerRef.current) {
          markerRef.current.setLatLng([lat, lng]);
        } else {
          markerRef.current = L.marker([lat, lng], { draggable: true, icon }).addTo(map);
          markerRef.current.on("dragend", () => {
            const p = markerRef.current!.getLatLng();
            onChangeRef.current({ lat: p.lat, lng: p.lng });
          });
        }
        onChangeRef.current({ lat, lng });
      };

      map.on("click", (e: { latlng: { lat: number; lng: number } }) => {
        place(e.latlng.lat, e.latlng.lng);
      });

      placeRef.current = place;
      if (value) place(value.lat, value.lng);

      mapRef.current = map;
      setReady(true);
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const locateMe = () => {
    if (!navigator.geolocation) {
      toast.error("Your browser does not support location access");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        mapRef.current?.setView([latitude, longitude], 16);
        placeRef.current(latitude, longitude);
      },
      () => toast.error("Location permission denied — you can still tap the map to place the pin"),
      { timeout: 8000 },
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <MapPin className="size-3.5" /> Tap the map to drop a pin at your doorstep (optional)
        </p>
        <Button type="button" variant="outline" size="sm" onClick={locateMe}>
          <Crosshair className="size-3.5" /> Use my location
        </Button>
      </div>
      <div
        ref={containerRef}
        className="h-56 w-full rounded-lg border border-border"
        aria-label="Map to pick your address location"
      />
      {!ready ? <p className="text-xs text-muted-foreground">Loading map…</p> : null}
      {value ? (
        <p className="text-xs text-muted-foreground">
          Pin set at {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
        </p>
      ) : null}
    </div>
  );
}
