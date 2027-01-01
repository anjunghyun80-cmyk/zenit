// Schule an oder aus: In Ferien und an Feiertagen fallen die Schulbloecke von selbst aus
// dem Tagesplan. Mit dem Schalter auf "Heute" geht beides auch von Hand, an jedem Tag.

import { istSchulfrei } from './feiertage.js';
import { schaffePlatz, sortiereBloecke } from './plan.js';
import { wochentagVonIso, tagVerschieben } from './zeit.js';

const SCHUL_KATEGORIEN = ['schule', 'weg', 'routine', 'frei'];
const SCHUL_TITEL = [
  'schule',
  'schulweg',
  'hausaufgaben',
  'mit freunden chillen',
  'für die schule fertig machen',
];
/** Fehlt an einem Tag die Schule (Wochenende), kommt sie vom naechstliegenden Schultag. */
const LEIHT_VON = { sa: ['fr', 'do', 'mi', 'di', 'mo'], so: ['mo', 'di', 'mi', 'do', 'fr'] };
const SCHULTAGE = ['mo', 'di', 'mi', 'do', 'fr'];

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

const schulbloecke = (bloecke) => bloecke.filter((b) => istNurSchule(b, bloecke));
const ohneSchule = (bloecke) => bloecke.filter((b) => !istNurSchule(b, bloecke));
const eigenerPlan = (zustand, iso) => zustand.plan?.[wochentagVonIso(iso)] ?? [];

/** Die Schulbloecke fuer dieses Datum, notfalls von einem anderen Wochentag geliehen. */
function schuleFuer(zustand, iso) {
  const tag = wochentagVonIso(iso);
  for (const t of [tag, ...(LEIHT_VON[tag] ?? SCHULTAGE)]) {
    const gefunden = schulbloecke(zustand.plan?.[t] ?? []);
    if (gefunden.length) return gefunden;
  }
  return [];
}

/** Setzt Schulbloecke in einen Tag ein. Was dort schon steht, rueckt zur Seite. */
const mitSchule = (bloecke, schule) => schule.reduce((liste, b) => sortiereBloecke([...schaffePlatz(liste.filter((x) => x.id !== b.id), b), { ...b }]), bloecke);

/** Waere an diesem Datum von selbst Schule? */
export function schuleAutomatisch(zustand, iso) {
  const bloecke = eigenerPlan(zustand, iso);
  if (!schulbloecke(bloecke).length) return false;
  return zustand.einstellungen?.ferienBeachten === false || !istSchulfrei(iso);
}

/** Ist an diesem Datum Schule? Der Schalter geht vor. */
export const istSchultag = (zustand, iso) => zustand.schultagTrotzdem?.[iso] ?? schuleAutomatisch(zustand, iso);

/** Die Bloecke des Wochenplans, wie sie an genau diesem Datum gelten. */
export function planFuerDatum(zustand, iso) {
  const bloecke = eigenerPlan(zustand, iso);
  if (!istSchultag(zustand, iso)) return ohneSchule(bloecke);
  return schulbloecke(bloecke).length ? bloecke : mitSchule(bloecke, schuleFuer(zustand, iso));
}

/** Merkt sich den Schalter fuer ein Datum. Entspricht er dem, was ohnehin gilt, bleibt nichts stehen. */
export function setzeSchultagTrotzdem(zustand, iso, wert) {
  const neu = { ...(zustand.schultagTrotzdem ?? {}) };
  if (Boolean(wert) === schuleAutomatisch(zustand, iso)) delete neu[iso];
  else neu[iso] = Boolean(wert);
  return { ...zustand, schultagTrotzdem: neu };
}

const kurz = (bloecke) => JSON.stringify(sortiereBloecke(bloecke).map((b) => [b.id, b.start, b.ende, b.titel]));

/**
 * Legt den Schalter um und baut den Tag um. Hat der Tag eigene Aenderungen ("Nur dieser
 * Tag"), bleiben sie stehen: Dann kommen nur die Schulbloecke dazu oder verschwinden.
 */
export function wechsleSchule(zustand, iso, an) {
  const neu = setzeSchultagTrotzdem(zustand, iso, an);
  const tag = zustand.snapshots?.[iso];
  if (!tag) return neu;
  const unveraendert = kurz(tag) === kurz(planFuerDatum(zustand, iso));
  const bloecke = unveraendert ? planFuerDatum(neu, iso) : an ? mitSchule(tag, schuleFuer(zustand, iso)) : ohneSchule(tag);
  return { ...neu, snapshots: { ...zustand.snapshots, [iso]: bloecke.map((b) => ({ ...b })) } };
}

/**
 * Von wann bis wann Schule ist (nur der Unterricht, ohne Wege).
 * @returns {{start:string, ende:string}|null}
 */
export function schulzeit(zustand, iso) {
  const alle = istSchultag(zustand, iso) ? zustand.snapshots?.[iso] ?? planFuerDatum(zustand, iso) : schuleFuer(zustand, iso);
  const schule = alle.filter((b) => b.kategorie === 'schule' && istNurSchule(b, alle) && klein(b.titel) !== 'hausaufgaben');
  const kern = schule.filter((b) => klein(b.titel) === 'schule');
  const sortiert = sortiereBloecke(kern.length ? kern : schule);
  return sortiert.length ? { start: sortiert[0].start, ende: sortiert.at(-1).ende } : null;
}

/** Der erste Tag nach diesem Datum, an dem von selbst wieder Schule ist - oder null. */
export function naechsterSchultag(zustand, iso) {
  for (let i = 1; i <= 70; i += 1) {
    const tag = tagVerschieben(iso, i);
    if (schulbloecke(eigenerPlan(zustand, tag)).length && !istSchulfrei(tag)) return tag;
  }
  return null;
}
