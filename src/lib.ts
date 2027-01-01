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
  /** Old or other names, searched but not shown. */
  other: string;
}

export type Row = [string, string, number, string, number | null, number | null, string?];

export interface StationData {
  states: Record<string, string>;
  stations: Row[];
}

export function toStations(data: StationData): Station[] {
  return data.stations.map(([code, state, hasQr, name, lat, lon, other = ""]) => ({
    code,
    state,
    stateName: data.states[state] ?? state,
    hasQr: hasQr === 1,
    name,
    lat,
    lon,
    other,
  }));
}

// Renamed cities: a search for either name finds both.
const RENAMED: [string, string][] = [
  ["bombay", "mumbai"], ["madras", "chennai"], ["calcutta", "kolkata"], ["bangalore", "bengaluru"],
  ["mysore", "mysuru"], ["poona", "pune"], ["baroda", "vadodara"], ["trivandrum", "thiruvananthapuram"],
  ["cochin", "kochi"], ["gauhati", "guwahati"], ["allahabad", "prayagraj"], ["mangalore", "mangaluru"],
  ["belgaum", "belagavi"], ["vizag", "visakhapatnam"], ["trichy", "tiruchchirappalli"], ["gurgaon", "gurugram"],
];

const split = (text: string): string[] => text.toLowerCase().match(/[a-z0-9]+/g) ?? [];

const cache = new WeakMap<Station, string[]>();
function words(station: Station): string[] {
  let list = cache.get(station);
  if (!list) cache.set(station, (list = split(`${station.name} ${station.other} ${station.code}`)));
  return list;
}

/** The typed word plus the other name of a renamed city it starts to spell. */
function variants(word: string): string[] {
  if (word.length < 4) return [word];
  return [word, ...RENAMED.flatMap(([a, b]) => (a.startsWith(word) ? [b] : b.startsWith(word) ? [a] : []))];
}

/** Whether `typed` is within `max` edits of the start of `word`. */
function near(typed: string, word: string, max: number): boolean {
  let row = Array.from({ length: word.length + 1 }, (_, i) => i);
  for (let i = 1; i <= typed.length; i++) {
    const next = [i];
    for (let j = 1; j <= word.length; j++) {
      next[j] = Math.min(next[j - 1]! + 1, row[j]! + 1, row[j - 1]! + (typed[i - 1] === word[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return Math.min(...row) <= max;
}

function score(station: Station, query: string, tokens: string[][]): number {
  const code = station.code.toLowerCase();
  const name = station.name.toLowerCase();
  if (code === query) return 0;
  if (name === query) return 1;
  if (code.startsWith(query)) return 2;
  if (name.startsWith(query)) return 3;
  if (name.includes(` ${query}`)) return 4;
  if (query.length > 2 && name.includes(query)) return 5;
  // Every typed word starts some word of the station, in any order.
  const list = words(station);
  return tokens.length && tokens.every((forms) => forms.some((f) => list.some((w) => w.startsWith(f)))) ? 6 : -1;
}

/** Spelling mistakes: one wrong letter in a word of 4 or more, two in 8 or more. The first letter must be right. */
function close(station: Station, tokens: string[][]): boolean {
  const list = words(station);
  return tokens.every((forms) =>
    forms.some((f) => {
      const max = f.length >= 8 ? 2 : f.length >= 4 ? 1 : 0;
      return list.some((w) => w.startsWith(f) || (max > 0 && w[0] === f[0] && near(f, w, max)));
    }),
  );
}

export function search(stations: Station[], input: string, state = "", limit = 30): Station[] {
  const query = input.trim().replace(/\s+/g, " ").toLowerCase();
  if (!query && !state) return [];
  const pool = state ? stations.filter((s) => s.state === state) : stations;
  const tokens = split(query).map(variants);
  const hits: { station: Station; rank: number }[] = [];
  for (const station of pool) {
    const rank = query ? score(station, query, tokens) : 0;
    if (rank >= 0) hits.push({ station, rank });
  }
  // Only guess at spelling when nothing matches as typed.
  if (!hits.length && tokens.length) {
    for (const station of pool) if (close(station, tokens)) hits.push({ station, rank: 7 });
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
