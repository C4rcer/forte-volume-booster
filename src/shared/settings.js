// Settings shared by background, popup and options (ES module).
// The content script is a classic script, so it receives what it needs from
// the background in its hello reply instead of importing this.

export const MAX_GAIN = 6; // 600 %
export const BANDS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
export const BAND_LIMIT = 12; // dB either way

export const EQ_PRESETS = {
  flat: { label: "Flat (off)", gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  voice: { label: "Voice / dialogue", gains: [-6, -5, -3, -1, 1, 3, 4.5, 4, 2, 0] },
  bass: { label: "Bass boost", gains: [6, 5.5, 4.5, 2.5, 0.5, 0, 0, 0, 0, 0] },
  bassReduce: { label: "Bass reduce", gains: [-6, -5, -4, -2, 0, 0, 0, 0, 0, 0] },
  treble: { label: "Treble boost", gains: [0, 0, 0, 0, 0, 0.5, 2, 4, 5.5, 6] },
  trebleReduce: { label: "Treble reduce", gains: [0, 0, 0, 0, 0, -0.5, -2, -4, -5.5, -6] },
  loudness: { label: "Loudness", gains: [5, 4, 2, 0, -1, -1, 0, 2, 4, 5] },
  laptop: { label: "Laptop / small speakers", gains: [-8, -6, -2, 2, 3, 2, 1, 2, 3, 2] },
  rock: { label: "Rock", gains: [4.5, 3.5, 2, 0.5, -1, -0.5, 1.5, 3, 3.5, 4] },
  pop: { label: "Pop", gains: [-1, 0, 1.5, 3, 4, 3, 1.5, 0, -0.5, -1] },
  electronic: { label: "Electronic", gains: [5, 4, 1.5, 0, -1.5, 1, 0.5, 1.5, 4, 5] },
  classical: { label: "Classical", gains: [4, 3, 2, 1.5, -0.5, -0.5, 0, 2, 3, 3.5] },
  acoustic: { label: "Acoustic", gains: [4, 3.5, 2.5, 1, 1.5, 1.5, 3, 3.5, 3, 2] },
};

// YouTube and Twitch. Up to 0.1.3 Forte stayed off on these unless the user
// opted in, to keep out of the way of add-ons made for them (YouTube/Twitch
// Enhancer, Enhancer for YouTube, ...). That cost every new user their first
// try, and it is not needed: the content script leaves a player alone that
// something else has already routed, and says so. It has to check for that
// itself, because Firefox lets a second add-on route the same player and then
// plays the sound twice (rule 3 at the top of content/forte.js).
// What is left here: the site's name for the popup, and the hosts that the
// one-time 0.1.x migration looks at (see legacyQuietHosts).
export const CLASH_SITES = { "youtube.com": "YouTube", "twitch.tv": "Twitch" };
// Hosts of those sites, spelled as siteKey() returns them (no "www.").
export const CLASH_HOSTS = {
  "youtube.com": ["youtube.com", "m.youtube.com", "music.youtube.com", "tv.youtube.com"],
  "twitch.tv": ["twitch.tv", "m.twitch.tv", "clips.twitch.tv"],
};

export const DEFAULT_AUDIO = {
  gain: 1,
  preset: "flat",
  bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  compressor: false,
  mono: false,
  balance: 0,
};

export const DEFAULTS = {
  enabled: true,
  remember: "site", // site | global | off
  defaultGain: 1,
  defaultPreset: "flat",
  limiter: true,
  showBadge: true,
  toast: true, // say the new volume on the page when a keyboard shortcut changes it
  blockedSites: [],
  myPresets: [], // equalizer curves the user saved: [{ name, gains }]
};

export const MY_PRESETS_MAX = 20;
export const PRESET_NAME_MAX = 24;

// Pages where Firefox never lets extensions run.
export const RESTRICTED_HOSTS = new Set([
  "addons.mozilla.org", "accounts.firefox.com", "accounts-static.cdn.mozilla.net",
  "addons.cdn.mozilla.net", "api.accounts.firefox.com", "content.cdn.mozilla.net",
  "discovery.addons.mozilla.org", "install.mozilla.org", "oauth.accounts.firefox.com",
  "profile.accounts.firefox.com", "support.mozilla.org", "sync.services.mozilla.com",
]);

export function clampGain(g) {
  const n = Number(g);
  if (!Number.isFinite(n)) return 1;
  return Math.min(MAX_GAIN, Math.max(0, Math.round(n * 100) / 100));
}

export function formatGain(g) {
  return Math.round(clampGain(g) * 100) + "%";
}

function clampBand(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.min(BAND_LIMIT, Math.max(-BAND_LIMIT, Math.round(n * 10) / 10));
}

/** The user's saved equalizer presets, made safe: names trimmed and unique, ten gains each in range. */
export function cleanPresets(list) {
  const out = [];
  const seen = new Set();
  for (const p of Array.isArray(list) ? list : []) {
    if (!p || typeof p.name !== "string" || !Array.isArray(p.gains) || p.gains.length !== BANDS.length) continue;
    const name = p.name.replace(/\s+/g, " ").trim().slice(0, PRESET_NAME_MAX);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push({ name, gains: p.gains.map(clampBand) });
    if (out.length >= MY_PRESETS_MAX) break;
  }
  return out;
}

/** Index of the saved preset with exactly these band gains, or -1. */
export function presetIndex(presets, bands) {
  return (presets || []).findIndex((p) => p.gains.length === bands.length && p.gains.every((g, i) => g === bands[i]));
}

/**
 * The next volume for "louder" (dir 1) or "quieter" (dir -1): the next whole
 * 10 % that way. Shared by the popup's buttons and the keyboard shortcuts.
 */
export function stepGain(gain, dir) {
  const pct = Math.round(clampGain(gain) * 100);
  const next = dir > 0 ? Math.floor(pct / 10) * 10 + 10 : Math.ceil(pct / 10) * 10 - 10;
  return clampGain(Math.min(MAX_GAIN * 100, Math.max(0, next)) / 100);
}

/** Normalise a stored/received audio config (unknown keys dropped). */
export function cleanAudio(a) {
  const src = a || {};
  const out = { ...DEFAULT_AUDIO };
  out.gain = clampGain(src.gain != null ? src.gain : 1);
  out.preset = src.preset === "custom" || EQ_PRESETS[src.preset] ? src.preset : "flat";
  const bands = Array.isArray(src.bands) && src.bands.length === BANDS.length
    ? src.bands.map(clampBand)
    : (EQ_PRESETS[out.preset] || EQ_PRESETS.flat).gains.slice();
  out.bands = out.preset !== "custom" && EQ_PRESETS[out.preset] ? EQ_PRESETS[out.preset].gains.slice() : bands;
  out.compressor = !!src.compressor;
  out.mono = !!src.mono;
  const b = Number(src.balance);
  out.balance = Number.isFinite(b) ? Math.min(1, Math.max(-1, Math.round(b * 100) / 100)) : 0;
  return out;
}

export function isNeutral(a) {
  return Math.abs(a.gain - 1) < 0.001 && a.bands.every((x) => x === 0) && !a.compressor && !a.mono && a.balance === 0;
}

export function defaultAudio(settings) {
  return cleanAudio({ gain: settings.defaultGain, preset: settings.defaultPreset });
}

/**
 * The audio config Forte starts a site with: what was remembered for it (or
 * for every site), else the default. `sites` and `globalAudio` are the stored
 * values of those keys.
 */
export function rememberedFrom(settings, site, sites, globalAudio) {
  if (settings.remember === "site" && site && sites && sites[site]) return cleanAudio(sites[site]);
  if (settings.remember === "global" && globalAudio) return cleanAudio(globalAudio);
  return defaultAudio(settings);
}

/** Hostname used for per-site memory and blocking ("" when not a web page). */
export function siteKey(url) {
  try {
    const u = new URL(url);
    if (u.protocol === "file:") return "file";
    if (!/^https?:$/.test(u.protocol)) return "";
    return u.hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** The CLASH_SITES key a hostname belongs to ("" if none). */
export function clashSite(host) {
  const h = String(host || "").toLowerCase();
  for (const d of Object.keys(CLASH_SITES)) if (h === d || h.endsWith("." + d)) return d;
  return "";
}

export function mergeSettings(stored) {
  const s = { ...DEFAULTS, ...(stored || {}) };
  if (!Array.isArray(s.blockedSites)) s.blockedSites = [];
  delete s.clashOptIn; // 0.1.x opt-in list for YouTube and Twitch, no longer used
  if (!["site", "global", "off"].includes(s.remember)) s.remember = "site";
  s.defaultGain = clampGain(s.defaultGain);
  if (!EQ_PRESETS[s.defaultPreset]) s.defaultPreset = "flat";
  s.toast = s.toast !== false;
  s.myPresets = cleanPresets(s.myPresets);
  return s;
}

export async function getSettings() {
  const { settings } = await browser.storage.local.get("settings");
  return mergeSettings(settings);
}

export async function saveSettings(patch) {
  const next = mergeSettings({ ...(await getSettings()), ...patch });
  await browser.storage.local.set({ settings: next });
  return next;
}

/** Why Forte stays out of a page, or "" when it may run. */
export function offReason(settings, site) {
  if (!settings.enabled) return "paused";
  if (site && settings.blockedSites.includes(site)) return "blocked";
  return "";
}

/**
 * One-time step when updating from 0.1.x, where Forte was off on YouTube and
 * Twitch unless the user opted in. Returns the hosts of the sites they had
 * NOT opted in on which Forte would now start changing the sound by itself
 * (a volume kept for every site, one left over for that host, or a
 * non-default volume for new sites). The caller puts them on the "Forte is
 * off on" list, where the popup's site switch turns them back on: an update
 * must never make somebody's video louder.
 * `stored` is the raw stored settings object (it still has clashOptIn).
 */
export function legacyQuietHosts(stored, sites, globalAudio) {
  const optedIn = stored && Array.isArray(stored.clashOptIn) ? stored.clashOptIn : [];
  const settings = mergeSettings(stored);
  const out = [];
  for (const [domain, hosts] of Object.entries(CLASH_HOSTS)) {
    if (optedIn.includes(domain)) continue;
    for (const host of hosts) {
      if (!isNeutral(rememberedFrom(settings, host, sites, globalAudio))) out.push(host);
    }
  }
  return out;
}
