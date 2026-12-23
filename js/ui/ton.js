// Alle Toene der App - selbst erzeugt, keine Dateien.
// Das iPhone erlaubt Ton erst nach dem ersten Tippen, deshalb freischalten().

let kontext = null;
let takt = null;
let schluss = null;
let erlaubt = () => true;

/** Sagt, ob die kleinen Bedientoene an sind (Einstellung). Der Wecker klingelt immer. */
export function toeneNur(fn) { erlaubt = fn; }

export function freischalten() {
  const Klasse = window.AudioContext || window.webkitAudioContext;
  if (!Klasse) return;
  kontext ??= new Klasse();
  if (kontext.state !== 'running') kontext.resume().catch(() => {});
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
/** Tag komplett: ein Akkord, der sich aufbaut. */
export const fanfare = () => spiele((t) => [523, 659, 784, 1046].forEach((f, i) => ton(f, t + i * 0.1, 0.9 - i * 0.1, 0.07)));

function muster() {
  if (!kontext) return;
  if (kontext.state !== 'running') kontext.resume().catch(() => {});
  const t = kontext.currentTime + 0.03;
  [988, 1319, 988, 1319].forEach((f, i) => { ton(f, t + i * 0.17, 0.16, 0.3); ton(f * 2, t + i * 0.17, 0.1, 0.08); });
}

/** Klingelt, bis stoppeKlingeln() kommt - hoechstens zwei Minuten. */
export function starteKlingeln() {
  stoppeKlingeln();
  // Wie ein echter Wecker: auch bei Stummschalter.
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* aeltere iPhones */ }
  muster();
  takt = setInterval(muster, 1300);
  schluss = setTimeout(stoppeKlingeln, 120000);
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* egal */ }
}

export function stoppeKlingeln() {
  clearInterval(takt);
  clearTimeout(schluss);
  try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch { /* egal */ }
}
