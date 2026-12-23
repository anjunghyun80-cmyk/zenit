// Speichern auf dem Geraet - mehr passiert nicht. Kein Server, kein Login.
// Alles liegt im localStorage des Browsers.

import { normalisiere, leererZustand } from './logik/zustand.js';

const SCHLUESSEL = 'zenit/zustand/v1';
/** Die Vorgaenger-App. Liegt sie auf derselben Adresse, uebernehmen wir ihre Daten. */
const ALT = 'mein-tag/zustand/v1';

/** Laedt den Zustand. @returns {{zustand:object, herkunft:'zenit'|'mein-tag'|'neu'}} */
export function ladeZustand() {
  for (const [schluessel, herkunft] of [[SCHLUESSEL, 'zenit'], [ALT, 'mein-tag']]) {
    try {
      const text = localStorage.getItem(schluessel);
      if (text) return { zustand: normalisiere(JSON.parse(text)), herkunft };
    } catch (fehler) {
      console.warn('Konnte den Zustand nicht laden:', fehler);
      // Kaputte Daten nie stillschweigend ueberschreiben: Kopie behalten.
      try { localStorage.setItem(`${schluessel}/defekt`, localStorage.getItem(schluessel)); } catch { /* voll */ }
    }
  }
  return { zustand: leererZustand(), herkunft: 'neu' };
}

/** Speichert den Zustand. Gibt zurueck, ob es geklappt hat. */
export function speichereZustand(zustand) {
  try {
    localStorage.setItem(SCHLUESSEL, JSON.stringify(zustand));
    return true;
  } catch (fehler) {
    console.warn('Konnte den Zustand nicht speichern:', fehler);
    return false;
  }
}

/** Kleine Werte neben dem Zustand (Timer, Aussehen). */
export function merke(name, wert) {
  try {
    if (wert === null) localStorage.removeItem(`zenit/${name}`);
    else localStorage.setItem(`zenit/${name}`, typeof wert === 'string' ? wert : JSON.stringify(wert));
  } catch { /* privater Modus */ }
}
export function erinnere(name, ersatz = null) {
  try {
    const text = localStorage.getItem(`zenit/${name}`);
    if (text === null) return ersatz;
    try { return JSON.parse(text); } catch { return text; }
  } catch { return ersatz; }
}

/** Bittet darum, dass iOS die Daten nicht bei Platzmangel wegraeumt. */
export async function bitteUmDauerhaftenSpeicher() {
  try {
    if (!navigator.storage?.persist) return false;
    return (await navigator.storage.persisted?.()) || (await navigator.storage.persist());
  } catch { return false; }
}
