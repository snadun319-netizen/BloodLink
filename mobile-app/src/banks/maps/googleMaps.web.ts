export type Point = { lat: number; lng: number };
export type WebMap = { fitBounds(bounds: Bounds, padding?: number): void; panTo(point: Point): void; setZoom(zoom: number): void };
type Bounds = { extend(point: Point): void };
export type WebMarker = { map: WebMap | null; addEventListener(event: string, handler: () => void): void; removeEventListener(event: string, handler: () => void): void };
export type GoogleMaps = {
  Map: new (element: HTMLElement, options: object) => WebMap;
  LatLngBounds: new () => Bounds;
  marker: { AdvancedMarkerElement: new (options: object) => WebMarker };
};
type MapsWindow = Window & { google?: { maps: GoogleMaps }; bloodlinkMobileMapReady?: () => void; gm_authFailure?: () => void };
let work: Promise<GoogleMaps> | null = null;

export function loadGoogleMaps(): Promise<GoogleMaps> {
  const host = window as MapsWindow;
  if (host.google?.maps.marker) return Promise.resolve(host.google.maps);
  if (work) return work;
  const key = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
  if (!key?.trim()) return Promise.reject(new Error('The map is unavailable right now. You can still open directions from the blood bank list.'));
  work = new Promise<GoogleMaps>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => { clearTimeout(timer); script.remove(); reject(new Error('The map could not load. Check your connection and try again.')); };
    const timer = setTimeout(fail, 20000);
    host.bloodlinkMobileMapReady = () => { clearTimeout(timer); resolve(host.google!.maps); };
    host.gm_authFailure = () => { window.dispatchEvent(new Event('bloodlink-mobile-map-error')); fail(); };
    script.onerror = fail;
    script.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({ key, v: 'weekly', loading: 'async', libraries: 'marker', language: 'en', region: 'LK', callback: 'bloodlinkMobileMapReady' })}`;
    script.async = true;
    document.head.appendChild(script);
  }).catch(error => { work = null; throw error; });
  return work;
}
