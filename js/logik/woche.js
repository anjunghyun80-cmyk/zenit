// Die eigene Woche per QR-Code. Der Code der App ist oeffentlich, deshalb stehen
// im Beispielplan nur allgemeine Titel. Die echten Titel stecken hinter dem "#"
// im Link des QR-Codes: Diesen Teil schickt ein Browser nie an einen Server.
//
// Aufbau: #woche=<base64url>, darin eine Zeile pro Block: "mo1730 Titel|Notiz"

import { baueStandardplan } from './plan.js';
import { WOCHENTAGE } from '../daten/standardplan.js';
import { wochentagVonIso } from './zeit.js';

/** So heissen die Termine im Beispielplan. */
const PLATZHALTER = /^(Fahrt zum |Weg zum )?(Verein|Training|Unterricht|Kurs|Sportverein|Samstagskurs)$/;

/** Steht im Plan noch der Beispielplan statt der eigenen Woche? */
export const istBeispielwoche = (plan) => Object.values(plan ?? {}).flat().filter((b) => PLATZHALTER.test(b.titel)).length >= 6;

const inText = (code) => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (z) => z.charCodeAt(0)));
const inCode = (text) => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Alles, was in diesem Plan anders heisst als im Beispielplan, als kurzer Code. */
export function packeWoche(plan) {
  const vorlage = baueStandardplan();
  const zeilen = WOCHENTAGE.flatMap((tag) => (plan[tag] ?? [])
    .filter((b) => vorlage[tag].some((v) => v.start === b.start && (v.titel !== b.titel || v.notiz !== b.notiz)))
    .map((b) => `${tag}${b.start.replace(':', '')} ${b.titel}${b.notiz ? `|${b.notiz}` : ''}`));
  return inCode(zeilen.join('\n'));
}

/**
 * Sucht den Code in einem Link oder Text.
 * @returns {Array<{tag, start, titel, notiz}>|null} null, wenn nichts Brauchbares drinsteht
 */
export function leseWoche(text) {
  const code = /#woche=([\w-]{8,4000})/.exec(String(text ?? ''))?.[1];
  if (!code) return null;
  try {
    const zeilen = inText(code).split('\n').map((z) => /^(mo|di|mi|do|fr|sa|so)([0-2]\d)([0-5]\d) ([^|]{1,60})(?:\|(.{0,120}))?$/.exec(z));
    if (zeilen.some((z) => !z)) return null;
    return zeilen.map(([, tag, h, m, titel, notiz]) => ({ tag, start: `${h}:${m}`, titel, notiz: notiz ?? '' }));
  } catch { return null; }
}

/**
 * Setzt die echten Titel ein, aber nur dort, wo noch der Titel aus dem
 * Beispielplan steht. Was selbst geaendert oder geloescht wurde, bleibt so -
 * deshalb darf derselbe Link beliebig oft geoeffnet werden.
 * @returns {{zustand:object, geaendert:number}}
 */
export function setzeWocheEin(zustand, eintraege) {
  const vorlage = baueStandardplan();
  let geaendert = 0;
  const setzeTag = (bloecke, tag, zaehlt) => bloecke.map((b) => {
    const neu = eintraege.find((e) => e.tag === tag && e.start === b.start);
    const alt = vorlage[tag].find((v) => v.start === b.start);
    if (!neu || !alt || b.titel !== alt.titel || (b.titel === neu.titel && b.notiz === neu.notiz)) return b;
    if (zaehlt) geaendert += 1;
    return { ...b, titel: neu.titel, notiz: neu.notiz };
  });
  const plan = Object.fromEntries(Object.entries(zustand.plan).map(([tag, l]) => [tag, setzeTag(l, tag, true)]));
  if (!geaendert) return { zustand, geaendert };
  const snapshots = Object.fromEntries(Object.entries(zustand.snapshots ?? {}).map(([iso, l]) => [iso, setzeTag(l, wochentagVonIso(iso), false)]));
  return { zustand: { ...zustand, plan, snapshots }, geaendert };
}
