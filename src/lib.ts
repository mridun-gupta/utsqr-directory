/** Pure search and location logic, kept free of the DOM so it can be tested. */

export interface Station {
  code: string;
  state: string;
  stateName: string;
  hasQr: boolean;
  /** Empty when OpenStreetMap has no name for the code. */
  name: string;
  lat: number | null;
  lon: number | null;
}

export type Row = [string, string, number, string, number | null, number | null];

export interface StationData {
  states: Record<string, string>;
  stations: Row[];
}

export function toStations(data: StationData): Station[] {
  return data.stations.map(([code, state, hasQr, name, lat, lon]) => ({
    code,
    state,
    stateName: data.states[state] ?? state,
    hasQr: hasQr === 1,
    name,
    lat,
    lon,
  }));
}

function score(station: Station, query: string): number {
  const code = station.code.toLowerCase();
  const name = station.name.toLowerCase();
  if (code === query) return 0;
  if (name === query) return 1;
  if (code.startsWith(query)) return 2;
  if (name.startsWith(query)) return 3;
  if (name.includes(` ${query}`)) return 4;
  if (query.length > 2 && name.includes(query)) return 5;
  return -1;
}

export function search(stations: Station[], input: string, state = "", limit = 30): Station[] {
  const query = input.trim().replace(/\s+/g, " ").toLowerCase();
  if (!query && !state) return [];
  const hits: { station: Station; rank: number }[] = [];
  for (const station of stations) {
    if (state && station.state !== state) continue;
    const rank = query ? score(station, query) : 0;
    if (rank >= 0) hits.push({ station, rank });
  }
  hits.sort((a, b) => a.rank - b.rank || a.station.code.localeCompare(b.station.code));
  return hits.slice(0, limit).map((hit) => hit.station);
}

/** Great-circle distance in kilometres. */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

export function nearest(stations: Station[], lat: number, lon: number, limit = 8): { station: Station; km: number }[] {
  return stations
    .flatMap((station) =>
      station.lat === null || station.lon === null
        ? []
        : [{ station, km: distanceKm(lat, lon, station.lat, station.lon) }],
    )
    .sort((a, b) => a.km - b.km)
    .slice(0, limit);
}

const RESERVED = /^(CON|PRN|AUX|NUL|COM\d|LPT\d)$/;

export function qrPath(station: Pick<Station, "state" | "code">): string {
  return `qr_codes/${station.state}/${station.code}${RESERVED.test(station.code) ? "_" : ""}.png`;
}
