// Ferien und Feiertage: Schulbloecke fallen dann aus dem Tagesplan.

import { istSchulfrei } from './feiertage.js';
import { wochentagVonIso } from './zeit.js';

const SCHUL_KATEGORIEN = ['schule', 'weg', 'routine', 'frei'];
const SCHUL_TITEL = [
  'schule',
  'schulweg',
  'hausaufgaben',
  'mit freunden chillen',
  'für die schule fertig machen',
];

const klein = (titel) => String(titel ?? '').trim().toLowerCase();

/** Gibt es diesen Block nur an Schultagen? */
export function istNurSchule(block, blockeDesTages = []) {
  if (typeof block.nurSchule === 'boolean') return block.nurSchule;
  if (SCHUL_KATEGORIEN.includes(block.kategorie) && SCHUL_TITEL.includes(klein(block.titel))) {
    return true;
  }
  // Der Heimweg direkt nach der Schule.
  return (
    block.kategorie === 'weg' &&
    blockeDesTages.some((b) => klein(b.titel) === 'schule' && b.ende === block.start)
  );
}

/** Die Bloecke des Wochenplans, wie sie an genau diesem Datum gelten. */
export function planFuerDatum(zustand, iso) {
  const bloecke = zustand.plan?.[wochentagVonIso(iso)] ?? [];
  if (zustand.einstellungen?.ferienBeachten === false) return bloecke;
  if (zustand.schultagTrotzdem?.[iso] || !istSchulfrei(iso)) return bloecke;
  return bloecke.filter((b) => !istNurSchule(b, bloecke));
}

/** "An diesem freien Tag habe ich trotzdem Schule." */
export function setzeSchultagTrotzdem(zustand, iso, wert) {
  const neu = { ...(zustand.schultagTrotzdem ?? {}) };
  if (wert) neu[iso] = true;
  else delete neu[iso];
  return { ...zustand, schultagTrotzdem: neu };
}
