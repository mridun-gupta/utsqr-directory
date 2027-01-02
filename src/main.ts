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
history.scrollRestoration = "manual";
const detail = el<HTMLElement>("detail");

let stations: Station[] = [];
let byCode = new Map<string, Station>();
const TITLE = document.title;
// Where the list was when a station was opened, so Back returns there.
let listScroll = 0;
let opener: HTMLElement | null = null;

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

/** Station codes must not be "translated" by the browser. */
function code(station: Station): HTMLSpanElement {
  const span = node("span", "code", station.code);
  span.translate = false;
  return span;
}

function row(station: Station, extra = ""): HTMLLIElement {
  const item = node("li");
  const button = node("button", "row");
  button.type = "button";
  const label = node("span", "row-name", station.name || station.code);
  label.append(node("small", "", [station.stateName, extra, station.hasQr ? "" : "no QR yet"].filter(Boolean).join(" · ")));
  button.append(code(station), label);
  button.addEventListener("click", () => open(station));
  item.append(button);
  return item;
}

/** While searching, results sit right under the bar: the open station and the heading make way. */
function searching(on: boolean): void {
  document.body.classList.toggle("searching", on);
  if (!on || detail.hidden) return;
  listScroll = 0;
  opener = null;
  const opened = (history.state as { opened?: boolean } | null)?.opened;
  hide();
  if (opened) {
    history.back();
  } else {
    const url = new URL(location.href);
    url.search = "";
    history.replaceState(null, "", url);
  }
  scrollTo(0, 0);
}

function renderResults(): void {
  searching(Boolean(query.value.trim() || stateSelect.value));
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
        const chip = node("button", "chip");
        chip.type = "button";
        chip.append(code(station), node("span", "", station.name || station.stateName));
        chip.addEventListener("click", () => open(station));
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

function stationUrl(station: Station): URL {
  const url = new URL(location.href);
  url.search = new URLSearchParams({ state: station.state, station: station.code }).toString();
  return url;
}

/** Opens a station from a tap: one history entry, so Back closes it. */
function open(station: Station): void {
  // The list stays below the card; only the heading comes back.
  document.body.classList.remove("searching");
  opener = document.activeElement as HTMLElement | null;
  if (detail.hidden) {
    listScroll = scrollY;
    history.pushState({ opened: true }, "", stationUrl(station));
  } else {
    history.replaceState(history.state, "", stationUrl(station));
  }
  render(station);
  const title = detail.querySelector("h2");
  title?.focus({ preventScroll: true });
  detail.scrollIntoView({ block: "start" });

  const rest = load(RECENT).filter((r) => !isSame(r, station));
  save(RECENT, [{ stateCode: station.state, stationCode: station.code }, ...rest].slice(0, 6));
  renderSaved();
}

function hide(): void {
  el<HTMLDialogElement>("fullscreen").close();
  detail.hidden = true;
  detail.replaceChildren();
  document.title = TITLE;
}

function close(): void {
  if ((history.state as { opened?: boolean } | null)?.opened) {
    history.back();
    return;
  }
  // Arrived from a shared link, so there is no list to go back to.
  const url = new URL(location.href);
  url.search = "";
  history.replaceState(null, "", url);
  hide();
  query.focus();
}

function enlarge(station: Station): void {
  const dialog = el<HTMLDialogElement>("fullscreen");
  const image = node("img");
  image.src = qrPath(station);
  image.alt = `Station QR code for ${station.name || station.code}`;
  const back = node("button", "button", "Close");
  back.type = "button";
  back.addEventListener("click", () => dialog.close());
  dialog.replaceChildren(node("p", "", `${station.name || station.code} (${station.code})`), image, back);
  dialog.showModal();
}

function render(station: Station): void {
  const url = stationUrl(station);
  document.title = `${station.name || station.code} (${station.code}) QR | UTS QR Finder`;

  const title = node("h2", "", station.name || station.code);
  title.tabIndex = -1;
  const board = node("div", "board");
  const plate = node("p", "board-code", station.code);
  plate.translate = false;
  board.append(title, node("p", "board-state", station.stateName), plate);
  const children: Node[] = [board];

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
  if (station.hasQr) {
    const download = node("a", "button", "Save image");
    download.href = qrPath(station);
    download.download = `${station.code}-station-qr.png`;
    actions.append(
      action("Full screen", () => enlarge(station)),
      download,
    );
  }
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
  const dismiss = action("Close", close);
  dismiss.classList.add("dismiss");
  children.push(actions, dismiss);

  detail.replaceChildren(...children);
  detail.hidden = false;
}

function findNearby(): void {
  if (!navigator.geolocation) {
    status.textContent = "This browser cannot share your location.";
    return;
  }
  status.textContent = "Finding stations near you…";
  searching(true);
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

/** The station named in the address, if any. */
const linked = () => byCode.get((new URLSearchParams(location.search).get("station") ?? "").toUpperCase());

// Wired before the station list arrives, so typing and Enter are never lost.
query.addEventListener("input", () => stations.length && renderResults());
el<HTMLFormElement>("search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const [first] = search(stations, query.value, stateSelect.value, 1);
  if (first) open(first);
});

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

  stateSelect.addEventListener("change", renderResults);
  el("near").addEventListener("click", findNearby);
  window.addEventListener("popstate", () => {
    const station = linked();
    if (station) {
      render(station);
      return;
    }
    hide();
    scrollTo(0, listScroll);
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  });

  renderResults();
  renderSaved();

  const shared = linked();
  if (shared) render(shared);
  else if (matchMedia("(pointer: fine)").matches) query.focus();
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

document.getElementById("year")!.textContent = String(new Date().getFullYear());
