import { isHomePoint } from './homeLocation';

type Location = { lat(): number; lng(): number };
export type HomeSearchResult = { place_id: string; formatted_address: string; geometry: { location: Location } };
type Place = { id: string; formattedAddress?: string; location?: Location };
export type HomeSearchSDK = {
  importLibrary(name: string): Promise<{
    Geocoder: new () => { geocode(request: object): Promise<{ results: HomeSearchResult[] }> };
    Place: { searchByText(request: object): Promise<{ places: Place[] }> };
  }>;
};

// Search the user's text without adding their registered district: their home
// can be elsewhere, and repeating district names can obscure small villages.
export async function searchHomeAddress(sdk: HomeSearchSDK, address: string): Promise<HomeSearchResult[]> {
  const query = address.trim();
  if (!query) return [];
  const valid = (results: HomeSearchResult[]) => results.filter(result =>
    isHomePoint(result.geometry.location.lat(), result.geometry.location.lng()));
  let completed = false;
  try {
    const { Place } = await sdk.importLibrary('places');
    const response = await Place.searchByText({ textQuery: query, fields: ['id', 'formattedAddress', 'location'],
      locationRestriction: { south: 5.7, north: 10, west: 79, east: 82.2 }, region: 'LK', language: 'en', maxResultCount: 5 });
    completed = true;
    const found = valid(response.places.filter(place => place.location).map(place => ({
      place_id: place.id, formatted_address: place.formattedAddress || query, geometry: { location: place.location! },
    })));
    if (found.length) return found;
  } catch { /* Geocoding also supports residential addresses when Places is unavailable. */ }
  try {
    const { Geocoder } = await sdk.importLibrary('geocoding');
    return valid((await new Geocoder().geocode({ address: query, componentRestrictions: { country: 'LK' }, region: 'LK' })).results);
  } catch {
    if (completed) return [];
    throw new Error('Home address search is unavailable');
  }
}
