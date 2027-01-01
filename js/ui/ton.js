// Alle Toene der App - selbst erzeugt, keine Dateien.
// Das iPhone erlaubt Ton erst nach dem ersten Tippen, deshalb freischalten().
//
// Jede Handlung hat ihren eigenen kleinen Klang (KLANG unten). Alle stehen auf derselben
// Tonleiter und laufen durch denselben leisen Raum, damit sie zusammen wie ein
// Instrument klingen. Links getippt klingt es links, rechts getippt rechts.
// Welcher Knopf welchen Klang bekommt, steht in klaenge.js.

let kontext = null;
let takt = null;
let schluss = null;
let erlaubt = () => true;
let instrument = () => 'glas';

/** Sagt, ob die kleinen Bedientoene an sind (Einstellung) und wie sie klingen. Der Wecker klingelt immer. */
export function toeneNur(fn, art = () => 'glas') { erlaubt = fn; instrument = art; }

/** Legt den Ton an. Das dauert kurz, deshalb passiert es nach dem Start in Ruhe und nicht erst beim ersten Tippen. */
export function bereiteTonVor() {
  const Klasse = window.AudioContext || window.webkitAudioContext;
  try { if (Klasse) kontext ??= new Klasse(); } catch { /* dann eben beim naechsten Tippen */ }
}

/** Waehrend das Mikrofon lauscht, schweigt die App und fasst den Ton nicht an: Safari nimmt ihr sonst das Mikrofon weg. */
let lauscht = false;
export const horche = (an) => { lauscht = an; };

export function freischalten() {
  if (lauscht) return;
  bereiteTonVor();
  if (!kontext) return;
  // Nach einem Anruf oder langer Pause laesst sich der alte Ton manchmal nicht mehr wecken: dann neu anfangen.
  if (kontext.state !== 'running') kontext.resume().catch(() => { kontext = null; });
}

export const tonBereit = () => kontext?.state === 'running';

// ---------------------------------------------------------------------------
// Das Instrument
// ---------------------------------------------------------------------------

/** Ein Ton besteht aus Teiltoenen [Vielfaches, Staerke, wie lange]. an = Anschlag in Sekunden, lang = wie lange er nachklingt. */
const INSTRUMENTE = {
  glas: { teile: [[1, 1, 1], [2.76, 0.26, 0.45], [5.4, 0.09, 0.2]], an: 0.002, lang: 1, laut: 1 },
  holz: { teile: [[1, 1, 1], [3.93, 0.34, 0.3], [9.2, 0.1, 0.12]], an: 0.001, lang: 0.5, laut: 1.25 },
  weich: { teile: [[1, 1, 1], [2, 0.16, 0.7]], an: 0.014, lang: 1.5, laut: 1.05 },
};
export const KLANGARTEN = [{ wert: 'glas', name: 'Glas' }, { wert: 'holz', name: 'Holz' }, { wert: 'weich', name: 'Weich' }];

/** Fuenftonleiter: Darin passt jeder Ton zu jedem. stufe(0) = C5 */
const stufe = (n) => 523.25 * 2 ** (([0, 2, 4, 7, 9][((n % 5) + 5) % 5] + 12 * Math.floor(n / 5)) / 12);

let raum = null; let rauschen = null; // gehoeren zu einem Tonwerk
/** Ein kleiner Raum: etwas Hall und eine Bremse, damit viele Klaenge zugleich nie uebersteuern. */
function eingang() {
  if (raum?.kontext === kontext) return raum.ein;
  const r = kontext.sampleRate;
  const ein = kontext.createGain(); const bremse = kontext.createDynamicsCompressor(); const hall = kontext.createConvolver(); const anteil = kontext.createGain();
  const puffer = kontext.createBuffer(2, Math.ceil(r * 0.5), r);
  for (let s = 0; s < 2; s += 1) { const d = puffer.getChannelData(s); for (let i = 0; i < d.length; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2; }
  ein.gain.value = 2.2; hall.buffer = puffer; anteil.gain.value = 0.1; bremse.threshold.value = -14; bremse.ratio.value = 5;
  ein.connect(bremse); ein.connect(hall).connect(anteil).connect(bremse); bremse.connect(kontext.destination);
  raum = { kontext, ein };
  const n = kontext.createBuffer(1, Math.ceil(r * 0.4), r); const d = n.getChannelData(0); for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
  rauschen = n;
  return ein;
}

/** Wo zuletzt getippt wurde: -1 ganz links, 1 ganz rechts. */
let ort = 0;
if (typeof document !== 'undefined') document.addEventListener('pointerdown', (e) => { ort = Math.max(-1, Math.min(1, (e.clientX / innerWidth) * 2 - 1)); }, { passive: true, capture: true });
function platz(lage = ort) {
  if (!kontext.createStereoPanner) return eingang();
  const p = kontext.createStereoPanner(); p.pan.value = lage * 0.55; p.connect(eingang());
  return p;
}

const huelle = (g, t, an, dauer, laut) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(laut, t + an); g.gain.exponentialRampToValueAtTime(0.0001, t + an + dauer); };

/** Ein Anschlag auf dem gewaehlten Instrument. */
function note(t, f, { laut = 0.06, dauer = 0.22, lage } = {}) {
  const art = INSTRUMENTE[instrument()] ?? INSTRUMENTE.glas; const ziel = platz(lage);
  for (const [mal, stark, lang] of art.teile) {
    if (f * mal > 14000) continue;
    const o = kontext.createOscillator(); const g = kontext.createGain(); const d = dauer * lang * art.lang;
    o.frequency.value = f * mal; huelle(g, t, art.an, d, laut * stark * art.laut); o.connect(g).connect(ziel); o.start(t); o.stop(t + art.an + d + 0.02);
  }
}
/** Ein Ton, der gleitet: Blase, Plumps. */
function gleit(t, von, nach, { laut = 0.07, dauer = 0.09, form = 'sine', lage } = {}) {
  const o = kontext.createOscillator(); const g = kontext.createGain();
  o.type = form; o.frequency.setValueAtTime(von, t); o.frequency.exponentialRampToValueAtTime(nach, t + dauer);
  huelle(g, t, 0.004, dauer, laut); o.connect(g).connect(platz(lage)); o.start(t); o.stop(t + dauer + 0.04);
}
/** Luft: gefiltertes Rauschen, das heller oder dunkler wird. wandert: zieht von einer Seite zur anderen. */
function luft(t, von, nach, { laut = 0.05, dauer = 0.16, eng = 1.1, wandert = 0 } = {}) {
  const q = kontext.createBufferSource(); const f = kontext.createBiquadFilter(); const g = kontext.createGain(); const p = platz(wandert ? -wandert * 1.4 : ort);
  eingang(); q.buffer = rauschen; f.type = 'bandpass'; f.Q.value = eng; f.frequency.setValueAtTime(von, t); f.frequency.exponentialRampToValueAtTime(nach, t + dauer);
  huelle(g, t, dauer * 0.35, dauer * 0.75, laut); q.connect(f).connect(g).connect(p); if (wandert && p.pan) p.pan.linearRampToValueAtTime(wandert * 0.77, t + dauer);
  q.start(t, Math.random() * 0.1); q.stop(t + dauer * 1.15);
}

// ---------------------------------------------------------------------------
// Die Klaenge: einer je Handlung.  n = welche Stelle (Tab, Wochentag, Auswahl)
// ---------------------------------------------------------------------------

const KLANG = {
  // Jede Seite hat ihre eigene Erkennung
  heute: (t) => { note(t, stufe(0)); note(t + 0.07, stufe(3), { laut: 0.045 }); },
  kalender: (t) => { luft(t, 2600, 900, { laut: 0.05, dauer: 0.1 }); note(t + 0.05, stufe(1)); },
  ziele: (t) => { note(t, stufe(5), { laut: 0.045, dauer: 0.12 }); note(t + 0.055, stufe(7), { laut: 0.055, dauer: 0.4 }); },
  training: (t) => { gleit(t, 190, 72, { laut: 0.17, dauer: 0.11 }); note(t + 0.02, stufe(-2), { laut: 0.04 }); },
  timer: (t) => { note(t, 1650, { laut: 0.035, dauer: 0.035 }); note(t + 0.11, 1180, { laut: 0.04, dauer: 0.045 }); },

  klick: (t) => note(t, stufe(6), { laut: 0.03, dauer: 0.03 }),
  wahl: (t, n) => note(t, stufe(n), { laut: 0.042, dauer: 0.09 }),
  kapsel: (t, n) => { gleit(t, 300 + n * 45, 940 + n * 70, { laut: 0.06, dauer: 0.075 }); luft(t + 0.03, 1400, 3200, { laut: 0.016, dauer: 0.05 }); },
  tag: (t, n) => note(t, stufe(n - 2), { laut: 0.055, dauer: 0.16 }),
  blaettern: (t, n) => { luft(t, n < 0 ? 900 : 2600, n < 0 ? 2600 : 900, { laut: 0.075, dauer: 0.17, wandert: n < 0 ? -1 : 1 }); note(t + 0.1, stufe(n < 0 ? 0 : 2), { laut: 0.026, dauer: 0.08 }); },
  auf: (t) => { luft(t, 480, 2300, { laut: 0.05, dauer: 0.17 }); note(t + 0.04, stufe(3), { laut: 0.03, dauer: 0.16 }); },
  zu: (t) => { luft(t, 2100, 420, { laut: 0.045, dauer: 0.15 }); note(t + 0.02, stufe(0), { laut: 0.03, dauer: 0.12 }); },
  karte: (t) => { gleit(t, 230, 120, { laut: 0.09, dauer: 0.08 }); luft(t + 0.02, 600, 2600, { laut: 0.04, dauer: 0.2 }); },
  klappeAuf: (t) => [0, 1, 2].forEach((i) => note(t + i * 0.035, stufe(i + 1), { laut: 0.03, dauer: 0.06 })),
  klappeZu: (t) => [2, 1, 0].forEach((i, k) => note(t + k * 0.035, stufe(i + 1), { laut: 0.03, dauer: 0.06 })),
  neu: (t) => { gleit(t, 360, 920, { laut: 0.07, dauer: 0.07 }); note(t + 0.07, stufe(4), { laut: 0.045, dauer: 0.24 }); },
  sichern: (t) => { note(t, stufe(2), { laut: 0.05 }); note(t + 0.075, stufe(4), { laut: 0.05 }); note(t + 0.15, stufe(7), { laut: 0.045, dauer: 0.4 }); },
  weg: (t) => { gleit(t, 330, 95, { laut: 0.11, dauer: 0.17, form: 'triangle' }); luft(t, 1500, 260, { laut: 0.07, dauer: 0.18, eng: 0.7 }); },
  einstellung: (t) => [0, 0.045, 0.1].forEach((d, i) => note(t + d, 1350 + i * 210, { laut: 0.03, dauer: 0.028 })),
  flamme: (t) => { luft(t, 300, 1500, { laut: 0.09, dauer: 0.26, eng: 0.6 }); note(t + 0.08, stufe(4), { laut: 0.03, dauer: 0.3 }); },
  farbe: (t, n) => [0, 2, 4].forEach((i, k) => note(t + k * 0.045, stufe(5 + ((n + i) % 7)), { laut: 0.028, dauer: 0.3 })),
  erledigt: (t, n) => { note(t, stufe(4 + n), { laut: 0.065, dauer: 0.11 }); note(t + 0.07, stufe(6 + n), { laut: 0.06, dauer: 0.34 }); },
  zurueck: (t) => { note(t, stufe(3), { laut: 0.045, dauer: 0.08 }); note(t + 0.06, stufe(1), { laut: 0.04, dauer: 0.12 }); },
  gesperrt: (t) => [0, 0.09].forEach((d) => gleit(t + d, 150, 105, { laut: 0.14, dauer: 0.05, form: 'triangle' })),
  start: (t) => { gleit(t, 210, 420, { laut: 0.08, dauer: 0.13 }); note(t + 0.1, stufe(5), { laut: 0.065, dauer: 0.5 }); },
  halt: (t) => { note(t, stufe(3), { laut: 0.055, dauer: 0.1 }); note(t + 0.09, stufe(-1), { laut: 0.055, dauer: 0.3 }); },
  runde: (t) => note(t, stufe(8), { laut: 0.05, dauer: 0.14 }),
  // Der Assistent
  hoert: (t) => { note(t, stufe(2), { laut: 0.05, dauer: 0.16, lage: 0 }); note(t + 0.11, stufe(5), { laut: 0.055, dauer: 0.4, lage: 0 }); },
  verstanden: (t) => [0, 2, 4, 7].forEach((n, i) => note(t + i * 0.055, stufe(n), { laut: 0.045, dauer: 0.3 + i * 0.1, lage: 0 })),
  frage: (t) => { note(t, stufe(3), { laut: 0.05, lage: 0 }); note(t + 0.12, stufe(4), { laut: 0.05, dauer: 0.3, lage: 0 }); },
  hinweis: (t) => { note(t, stufe(2), { laut: 0.045, lage: 0 }); note(t + 0.12, stufe(0), { laut: 0.045, dauer: 0.3, lage: 0 }); },
};
export const KLANGNAMEN = Object.keys(KLANG);

const spiele = (fn) => {
  if (lauscht || !erlaubt() || !tonBereit()) return;
  try { fn(kontext.currentTime + 0.005); } catch { /* kein Ton ist kein Drama */ }
};

let zuletzt = -1000;
/** Spielt den Klang einer Handlung. */
export function klang(name, n = 0) { zuletzt = performance.now(); spiele((t) => KLANG[name]?.(t, n)); }
/** Ganz leiser Klick. Hat der Knopf gerade schon seinen eigenen Klang gespielt, bleibt er stumm. */
export const klick = () => { if (performance.now() - zuletzt > 70) klang('klick'); };

/** Erledigt: zwei Toene nach oben. Wer mehreres hintereinander abhakt, steigt die Leiter hoch. */
let kette = 0; let letzterHaken = -10000;
export const tick = () => { const jetzt = performance.now(); kette = jetzt - letzterHaken < 9000 ? Math.min(6, kette + 1) : 0; letzterHaken = jetzt; klang('erledigt', kette); };

/** Fuer Tests: spielt einen Klang in ein anderes Tonwerk (OfflineAudioContext). */
export function spieleIn(anderes, name, n = 0, art = 'glas') {
  const [k, i, r] = [kontext, instrument, raum]; kontext = anderes; instrument = () => art; raum = null;
  try { KLANG[name](0.01, n); } finally { kontext = k; instrument = i; raum = r; }
}

/** Eine Raste im Drehrad: ein trockener, sehr kurzer Schlag wie bei einem feinen Uhrwerk. Einmal berechnet, dann nur noch abgespielt. */
let raste = null;
export const rast = (stark = false) => spiele(() => {
  if (raste?.kontext !== kontext) {
    const r = kontext.sampleRate; const puffer = kontext.createBuffer(1, Math.ceil(r * 0.022), r); const d = puffer.getChannelData(0);
    for (let i = 0; i < d.length; i += 1) { const t = i / r; d[i] = Math.min(1, t / 0.0004) * (Math.sin(2 * Math.PI * 2350 * t) * 0.6 * Math.exp(-t / 0.0022) + Math.sin(2 * Math.PI * 640 * t) * 0.55 * Math.exp(-t / 0.0045) + (Math.random() * 2 - 1) * 0.35 * Math.exp(-t / 0.0009)); }
    raste = { kontext, puffer };
  }
  const q = kontext.createBufferSource(); const g = kontext.createGain();
  q.buffer = raste.puffer; q.playbackRate.value = (stark ? 0.7 : 0.97) + Math.random() * 0.06; g.gain.value = stark ? 0.26 : 0.16;
  q.connect(g).connect(kontext.destination); q.start();
});

function ton(frequenz, start, dauer, lautstaerke, form = 'sine') {
  const o = kontext.createOscillator();
  const g = kontext.createGain();
  o.type = form;
  o.frequency.value = frequenz;
  huelle(g, start, 0.008, dauer - 0.008, lautstaerke);
  o.connect(g).connect(kontext.destination);
  o.start(start);
  o.stop(start + dauer + 0.02);
}
/** Tag komplett: ein Akkord, der sich aufbaut. */
export const fanfare = () => spiele((t) => [523, 659, 784, 1046].forEach((f, i) => ton(f, t + i * 0.1, 0.9 - i * 0.1, 0.07)));

/** Die Klingeltoene: alle = Abstand in ms, spiel(t, v) legt eine Runde ab Zeit t mit Lautstaerke v an. */
const KLAENGE = {
  klassisch: { alle: 1300, spiel: (t, v) => [988, 1319, 988, 1319].forEach((f, i) => { ton(f, t + i * 0.17, 0.16, 0.3 * v); ton(f * 2, t + i * 0.17, 0.1, 0.08 * v); }) },
  sanft: { alle: 2600, spiel: (t, v) => [523, 659, 784, 1046].forEach((f, i) => ton(f, t + i * 0.3, 1.3, 0.2 * v)) },
  digital: { alle: 1000, spiel: (t, v) => [0, 0.12, 0.24, 0.36].forEach((d) => ton(1865, t + d, 0.07, 0.12 * v, 'square')) },
  gong: { alle: 3200, spiel: (t, v) => [[220, 0.3, 3], [331, 0.16, 2.4], [554, 0.1, 1.6], [880, 0.05, 1]].forEach(([f, g, d]) => ton(f, t, d, g * v)) },
};
export const KLANG_WAHL = [{ wert: 'klassisch', name: 'Klassisch' }, { wert: 'sanft', name: 'Sanft' }, { wert: 'digital', name: 'Digital' }, { wert: 'gong', name: 'Gong' }];
let klingel = () => ({ art: 'klassisch', laut: 1 });
/** Sagt, welcher Klingelton gewaehlt ist: fn() gibt { art, laut }. */
export function klingeltonAus(fn) { klingel = fn; }

function muster() {
  if (!kontext) return;
  if (kontext.state !== 'running') kontext.resume().catch(() => {});
  const { art, laut } = klingel();
  (KLAENGE[art] ?? KLAENGE.klassisch).spiel(kontext.currentTime + 0.03, laut);
}

/** Klingelt, bis stoppeKlingeln() kommt - hoechstens zwei Minuten. */
export function starteKlingeln() {
  stoppeKlingeln();
  // Wie ein echter Wecker: auch bei Stummschalter.
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* aeltere iPhones */ }
  muster();
  takt = setInterval(muster, (KLAENGE[klingel().art] ?? KLAENGE.klassisch).alle);
  schluss = setTimeout(stoppeKlingeln, 120000);
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* egal */ }
}

export function stoppeKlingeln() {
  clearInterval(takt);
  clearTimeout(schluss);
  try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch { /* egal */ }
}
