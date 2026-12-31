const rad = (d: number) => (d * Math.PI) / 180;
export interface Point { lat: number; lng: number }
/** Kilometres between two places in a straight line over the ground. The same rule as backend/bloodbridge/rules.py. */
export function distanceKm(a: Point, b: Point) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)));
}
