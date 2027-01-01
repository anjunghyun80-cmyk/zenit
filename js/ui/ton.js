// Alle Toene der App - selbst erzeugt, keine Dateien.
// Das iPhone erlaubt Ton erst nach dem ersten Tippen, deshalb freischalten().

let kontext = null;
let takt = null;
let schluss = null;
let erlaubt = () => true;

/** Sagt, ob die kleinen Bedientoene an sind (Einstellung). Der Wecker klingelt immer. */
export function toeneNur(fn) { erlaubt = fn; }

/** Legt den Ton an. Das dauert kurz, deshalb passiert es nach dem Start in Ruhe und nicht erst beim ersten Tippen. */
export function bereiteTonVor() {
  const Klasse = window.AudioContext || window.webkitAudioContext;
  try { if (Klasse) kontext ??= new Klasse(); } catch { /* dann eben beim naechsten Tippen */ }
}

export function freischalten() {
  bereiteTonVor();
  if (!kontext) return;
  // Nach einem Anruf oder langer Pause laesst sich der alte Ton manchmal nicht mehr wecken: dann neu anfangen.
  if (kontext.state !== 'running') kontext.resume().catch(() => { kontext = null; });
}

export const tonBereit = () => kontext?.state === 'running';

function ton(frequenz, start, dauer, lautstaerke, form = 'sine') {
  const o = kontext.createOscillator();
  const g = kontext.createGain();
  o.type = form;
  o.frequency.value = frequenz;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(lautstaerke, start + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dauer);
  o.connect(g).connect(kontext.destination);
  o.start(start);
  o.stop(start + dauer + 0.02);
}

const spiele = (fn) => {
  if (!erlaubt() || !tonBereit()) return;
  try { fn(kontext.currentTime + 0.005); } catch { /* kein Ton ist kein Drama */ }
};

/** Erledigt: zwei helle, kurze Toene nach oben. */
export const tick = () => spiele((t) => { ton(1046, t, 0.09, 0.07); ton(1568, t + 0.06, 0.16, 0.06); });
/** Ganz leiser Klick fuer Auswahlen. */
export const klick = () => spiele((t) => ton(420, t, 0.03, 0.03, 'triangle'));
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
let klang = () => ({ art: 'klassisch', laut: 1 });
/** Sagt, welcher Klingelton gewaehlt ist: fn() gibt { art, laut }. */
export function klingeltonAus(fn) { klang = fn; }

function muster() {
  if (!kontext) return;
  if (kontext.state !== 'running') kontext.resume().catch(() => {});
  const { art, laut } = klang();
  (KLAENGE[art] ?? KLAENGE.klassisch).spiel(kontext.currentTime + 0.03, laut);
}

/** Klingelt, bis stoppeKlingeln() kommt - hoechstens zwei Minuten. */
export function starteKlingeln() {
  stoppeKlingeln();
  // Wie ein echter Wecker: auch bei Stummschalter.
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* aeltere iPhones */ }
  muster();
  takt = setInterval(muster, (KLAENGE[klang().art] ?? KLAENGE.klassisch).alle);
  schluss = setTimeout(stoppeKlingeln, 120000);
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* egal */ }
}

export function stoppeKlingeln() {
  clearInterval(takt);
  clearTimeout(schluss);
  try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch { /* egal */ }
}
