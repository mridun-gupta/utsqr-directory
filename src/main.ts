import "./styles.css";
import { nearest, qrPath, search, toStations, type Station, type StationData } from "./lib";

// Same keys and shape as version 1, so saved favourites carry over.
const FAVORITES = "utsqr_favorites";
const RECENT = "utsqr_recent";
interface Saved {
  stateCode: string;
  stationCode: string;
}

function el<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const query = el<HTMLInputElement>("query");
const stateSelect = el<HTMLSelectElement>("state");
const results = el<HTMLUListElement>("results");
const status = el<HTMLParagraphElement>("status");
const detail = el<HTMLElement>("detail");

let stations: Station[] = [];
let byCode = new Map<string, Station>();

function load(key: string): Saved[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(value)
      ? value.filter((v): v is Saved => typeof v?.stateCode === "string" && typeof v?.stationCode === "string")
      : [];
  } catch {
    return [];
  }
}

function save(key: string, list: Saved[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    status.textContent = "This browser is not allowing saved stations.";
  }
}

const isSame = (a: Saved, s: Station) => a.stationCode === s.code && a.stateCode === s.state;

function node<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  text = "",
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function row(station: Station, extra = ""): HTMLLIElement {
  const item = node("li");
  const button = node("button", "row");
  button.type = "button";
  const label = node("span", "row-name", station.name || station.code);
  label.append(node("small", "", [station.stateName, extra, station.hasQr ? "" : "no QR yet"].filter(Boolean).join(" · ")));
  button.append(node("span", "code", station.code), label);
  button.addEventListener("click", () => show(station));
  item.append(button);
  return item;
}

function renderResults(): void {
  const hits = search(stations, query.value, stateSelect.value);
  results.replaceChildren(...hits.map((s) => row(s)));
  status.textContent = !query.value.trim() && !stateSelect.value
    ? `${stations.length.toLocaleString("en-IN")} station codes. Type a name or code.`
    : hits.length
      ? `${hits.length === 30 ? "First 30" : hits.length} ${hits.length === 1 ? "match" : "matches"}.`
      : "No station matches. Check the spelling or try the station code.";
}

function renderSaved(): void {
  for (const [key, id] of [[FAVORITES, "favorites"], [RECENT, "recent"]] as const) {
    const found = load(key).flatMap((saved) => {
      const station = byCode.get(saved.stationCode);
      return station && isSame(saved, station) ? [station] : [];
    });
    el(id).hidden = found.length === 0;
    el(`${id}-list`).replaceChildren(
      ...found.map((station) => {
        const chip = node("button", "chip", station.code);
        chip.type = "button";
        chip.title = station.name || station.stateName;
        chip.addEventListener("click", () => show(station));
        return chip;
      }),
    );
  }
}

function action(text: string, onClick: (button: HTMLButtonElement) => void): HTMLButtonElement {
  const button = node("button", "button", text);
  button.type = "button";
  button.addEventListener("click", () => onClick(button));
  return button;
}

function show(station: Station, remember = true): void {
  const url = new URL(location.href);
  url.search = new URLSearchParams({ state: station.state, station: station.code }).toString();
  history.replaceState(null, "", url);

  const title = node("h2", "", station.name || station.code);
  const sub = node("p", "muted", `${station.code} · ${station.stateName}`);
  const children: Node[] = [title, sub];

  if (station.hasQr) {
    const image = node("img", "qr");
    image.src = qrPath(station);
    image.alt = `Station QR code for ${station.name || station.code}`;
    image.width = image.height = 280;
    image.addEventListener("error", () => image.replaceWith(node("p", "warn", "The image could not be loaded.")));
    children.push(image);
  } else {
    const ask = node("p", "warn", "No QR code for this station yet. ");
    const link = node("a", "", "Send one");
    link.href = `https://github.com/mridun-gupta/utsqr-directory/issues/new?title=${encodeURIComponent(
      `Add QR code for ${station.code} (${station.state})`,
    )}`;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    ask.append(link);
    children.push(ask);
  }

  const saved = () => load(FAVORITES).some((f) => isSame(f, station));
  const actions = node("div", "actions");
  actions.append(
    action(saved() ? "★ Saved" : "☆ Save", (button) => {
      const rest = load(FAVORITES).filter((f) => !isSame(f, station));
      save(FAVORITES, saved() ? rest : [{ stateCode: station.state, stationCode: station.code }, ...rest].slice(0, 16));
      button.textContent = saved() ? "★ Saved" : "☆ Save";
      renderSaved();
    }),
    action("Copy link", (button) => {
      navigator.clipboard.writeText(url.toString()).then(
        () => (button.textContent = "Link copied"),
        () => (button.textContent = "Could not copy"),
      );
    }),
  );
  if (station.lat !== null && station.lon !== null) {
    const map = node("a", "button", "Map");
    map.href = `https://www.openstreetmap.org/?mlat=${station.lat}&mlon=${station.lon}#map=16/${station.lat}/${station.lon}`;
    map.target = "_blank";
    map.rel = "noopener noreferrer";
    actions.append(map);
  }
  children.push(actions);

  detail.replaceChildren(...children);
  detail.hidden = false;
  detail.scrollIntoView({ behavior: "smooth", block: "nearest" });

  if (remember) {
    const rest = load(RECENT).filter((r) => !isSame(r, station));
    save(RECENT, [{ stateCode: station.state, stationCode: station.code }, ...rest].slice(0, 6));
    renderSaved();
  }
}

function findNearby(): void {
  if (!navigator.geolocation) {
    status.textContent = "This browser cannot share your location.";
    return;
  }
  status.textContent = "Finding stations near you…";
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      query.value = "";
      stateSelect.value = "";
      const near = nearest(stations, coords.latitude, coords.longitude);
      results.replaceChildren(...near.map(({ station, km }) => row(station, `${km.toFixed(1)} km`)));
      status.textContent = "Nearest stations.";
    },
    () => (status.textContent = "Location was not shared. Search by name or code instead."),
    { timeout: 10000, maximumAge: 60000 },
  );
}

async function start(): Promise<void> {
  try {
    const response = await fetch("data/stations.json");
    if (!response.ok) throw new Error(String(response.status));
    const data = (await response.json()) as StationData;
    stations = toStations(data);
    byCode = new Map(stations.map((s) => [s.code, s]));
    for (const [code, name] of Object.entries(data.states).sort((a, b) => a[1].localeCompare(b[1]))) {
      stateSelect.append(new Option(name, code));
    }
  } catch {
    status.textContent = "Station list could not be loaded. Check your connection and reload.";
    return;
  }

  query.disabled = false;
  query.addEventListener("input", renderResults);
  stateSelect.addEventListener("change", renderResults);
  el("near").addEventListener("click", findNearby);
  el<HTMLFormElement>("search-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const [first] = search(stations, query.value, stateSelect.value, 1);
    if (first) show(first);
  });

  renderResults();
  renderSaved();

  const shared = byCode.get((new URLSearchParams(location.search).get("station") ?? "").toUpperCase());
  if (shared) show(shared, false);
}

let installPrompt: (Event & { prompt: () => Promise<void> }) | null = null;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event as typeof installPrompt;
  el("install").hidden = false;
});
el("install").addEventListener("click", () => {
  void installPrompt?.prompt();
  el("install").hidden = true;
});

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("sw.js").catch(() => undefined);
}

void start();
