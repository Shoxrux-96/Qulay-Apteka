import { useEffect, useRef, useState, useCallback } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Layers, Navigation, Loader2 } from "lucide-react";

// Fix default marker icon
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
  iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
  shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
});

const userIcon = L.divIcon({
  className: "user-location-marker",
  html: `<div style="width:14px;height:14px;background:hsl(217,91%,60%);border:2px solid white;border-radius:50%;box-shadow:0 0 6px rgba(59,130,246,0.5);"></div>`,
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

const osmTile = {
  url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  attr: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>',
};
const satTile = {
  url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  attr: '&copy; <a href="https://www.esri.com/">Esri</a>',
};

interface Props {
  latitude: number | null;
  longitude: number | null;
  onChange: (lat: number, lng: number) => void;
}

const LocationPicker = ({ latitude, longitude, onChange }: Props) => {
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [isSatellite, setIsSatellite] = useState(false);
  const [locating, setLocating] = useState(false);

  const defaultCenter: [number, number] = [41.2995, 69.2401];

  // Init map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const center: [number, number] = latitude && longitude ? [latitude, longitude] : defaultCenter;
    const map = L.map(containerRef.current, { zoomControl: false }).setView(center, latitude ? 15 : 6);

    L.control.zoom({ position: "bottomright" }).addTo(map);

    tileRef.current = L.tileLayer(osmTile.url, { attribution: osmTile.attr, maxZoom: 19 }).addTo(map);

    if (latitude && longitude) {
      markerRef.current = L.marker([latitude, longitude]).addTo(map);
    }

    map.on("click", (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      if (markerRef.current) {
        markerRef.current.setLatLng([lat, lng]);
      } else {
        markerRef.current = L.marker([lat, lng]).addTo(map);
      }
      onChange(lat, lng);
    });

    mapRef.current = map;
    setTimeout(() => map.invalidateSize(), 300);

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      userMarkerRef.current = null;
    };
  }, []);

  // Satellite toggle
  useEffect(() => {
    if (!tileRef.current) return;
    const t = isSatellite ? satTile : osmTile;
    tileRef.current.setUrl(t.url);
  }, [isSatellite]);

  // Sync marker externally
  useEffect(() => {
    if (!mapRef.current) return;
    if (latitude && longitude) {
      if (markerRef.current) {
        markerRef.current.setLatLng([latitude, longitude]);
      } else {
        markerRef.current = L.marker([latitude, longitude]).addTo(mapRef.current);
      }
    }
  }, [latitude, longitude]);

  // Locate user
  const handleLocate = useCallback(() => {
    if (!navigator.geolocation || !mapRef.current) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const coords: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        mapRef.current!.setView(coords, 15);

        if (userMarkerRef.current) {
          userMarkerRef.current.setLatLng(coords);
        } else {
          userMarkerRef.current = L.marker(coords, { icon: userIcon, interactive: false }).addTo(mapRef.current!);
        }
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, []);

  return (
    <div className="relative rounded-lg overflow-hidden border border-border" style={{ height: 250, width: "100%" }}>
      <div ref={containerRef} className="absolute inset-0" />

      {/* Left controls */}
      <div className="absolute top-2 left-2 z-[1000] flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => setIsSatellite(!isSatellite)}
          className="w-8 h-8 rounded-lg bg-card/90 backdrop-blur border border-border shadow-sm flex items-center justify-center hover:bg-accent transition-colors"
          title={isSatellite ? "Oddiy xarita" : "Sputnik"}
        >
          <Layers className="w-3.5 h-3.5 text-foreground" />
        </button>
      </div>

      {/* Right controls */}
      <div className="absolute top-2 right-2 z-[1000] flex flex-col gap-1.5">
        <button
          type="button"
          onClick={handleLocate}
          disabled={locating}
          className="w-8 h-8 rounded-lg bg-card/90 backdrop-blur border border-border shadow-sm flex items-center justify-center hover:bg-accent transition-colors disabled:opacity-50"
          title="Joylashuvimni aniqlash"
        >
          {locating ? (
            <Loader2 className="w-3.5 h-3.5 text-foreground animate-spin" />
          ) : (
            <Navigation className="w-3.5 h-3.5 text-foreground" />
          )}
        </button>
      </div>
    </div>
  );
};

export default LocationPicker;
