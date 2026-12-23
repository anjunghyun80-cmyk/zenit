// Jahresziele.
// zustand.jahresziele: { '2027': [ {id, titel, warum, bereich, art,
//   schritte:[{id,text,erledigt}], ziel, stand, einheit, erledigt} ] }

import { neueId } from './plan.js';
import { tageDazwischen } from './zeit.js';

export const BEREICHE = {
  schule: 'Schule',
  sport: 'Sport',
  business: 'Business',
  kopf: 'Kopf & Lernen',
  familie: 'Familie & Freunde',
  sonst: 'Sonstiges',
};

const zahl = (wert) => (Number.isFinite(wert) ? wert : 0);

/** Alle Ziele eines Jahres (nie undefined). */
export function zieleImJahr(zustand, jahr) {
  const liste = zustand.jahresziele?.[jahr];
  return Array.isArray(liste) ? liste : [];
}

export function neuesJahresziel(teil = {}) {
  return {
    id: teil.id ?? neueId(),
    titel: teil.titel ?? '',
    warum: teil.warum ?? '',
    bereich: teil.bereich ?? 'sonst',
    art: teil.art ?? 'schritte',
    schritte: (teil.schritte ?? []).map((s) => ({
      id: s.id ?? neueId(),
      text: s.text ?? '',
      erledigt: Boolean(s.erledigt),
    })),
    ziel: zahl(teil.ziel),
    stand: zahl(teil.stand),
    einheit: teil.einheit ?? '',
    erledigt: Boolean(teil.erledigt),
  };
}

/** @returns {string|null} Fehlertext oder null. */
export function pruefeJahresziel(ziel) {
  if (!String(ziel.titel ?? '').trim()) return 'Gib deinem Ziel einen Namen.';
  if (!BEREICHE[ziel.bereich]) return 'Diesen Bereich kenne ich nicht.';
  if (ziel.art !== 'schritte' && ziel.art !== 'zahl') return 'Diese Zielart kenne ich nicht.';
  if (ziel.art === 'zahl') {
    if (!(Number.isFinite(ziel.ziel) && ziel.ziel > 0)) return 'Die Zielzahl muss größer als 0 sein.';
    if (!(zahl(ziel.stand) >= 0)) return 'Der Stand darf nicht negativ sein.';
  }
  return null;
}

function mitListe(zustand, jahr, liste) {
  return { ...zustand, jahresziele: { ...(zustand.jahresziele ?? {}), [jahr]: liste } };
}

/** Aendert genau ein Ziel ueber eine Funktion. */
function aendere(zustand, jahr, id, fn) {
  const liste = zieleImJahr(zustand, jahr);
  if (!liste.some((z) => z.id === id)) return zustand;
  return mitListe(zustand, jahr, liste.map((z) => (z.id === id ? fn(z) : z)));
}

export function speichereJahresziel(zustand, jahr, ziel) {
  const liste = zieleImJahr(zustand, jahr);
  const gibtEsSchon = liste.some((z) => z.id === ziel.id);
  return mitListe(
    zustand,
    jahr,
    gibtEsSchon ? liste.map((z) => (z.id === ziel.id ? ziel : z)) : [...liste, ziel],
  );
}

export function loescheJahresziel(zustand, jahr, id) {
  return mitListe(zustand, jahr, zieleImJahr(zustand, jahr).filter((z) => z.id !== id));
}

export function schalteSchritt(zustand, jahr, zielId, schrittId) {
  return aendere(zustand, jahr, zielId, (z) => ({
    ...z,
    schritte: (z.schritte ?? []).map((s) => (s.id === schrittId ? { ...s, erledigt: !s.erledigt } : s)),
  }));
}

export function setzeStand(zustand, jahr, zielId, stand) {
  const wert = Number(stand);
  if (!Number.isFinite(wert)) return zustand;
  return aendere(zustand, jahr, zielId, (z) => ({ ...z, stand: Math.max(0, wert) }));
}

export function schalteJahresziel(zustand, jahr, id) {
  return aendere(zustand, jahr, id, (z) => ({ ...z, erledigt: !z.erledigt }));
}

/** richtung: -1 nach oben, +1 nach unten. */
export function verschiebeJahresziel(zustand, jahr, id, richtung) {
  const liste = [...zieleImJahr(zustand, jahr)];
  const von = liste.findIndex((z) => z.id === id);
  const nach = von + richtung;
  if (von === -1 || nach < 0 || nach >= liste.length) return zustand;
  [liste[von], liste[nach]] = [liste[nach], liste[von]];
  return mitListe(zustand, jahr, liste);
}

/** 0..1 */
export function fortschritt(ziel) {
  if (ziel.erledigt) return 1;
  if (ziel.art === 'zahl') {
    if (!(ziel.ziel > 0)) return 0;
    return Math.min(1, Math.max(0, zahl(ziel.stand) / ziel.ziel));
  }
  const schritte = ziel.schritte ?? [];
  return schritte.length === 0 ? 0 : schritte.filter((s) => s.erledigt).length / schritte.length;
}

export function jahresFortschritt(zustand, jahr) {
  const werte = zieleImJahr(zustand, jahr).map(fortschritt);
  return {
    anzahl: werte.length,
    geschafft: werte.filter((w) => w === 1).length,
    anteil: werte.length === 0 ? 0 : werte.reduce((s, w) => s + w, 0) / werte.length,
  };
}

/** Wie weit ist das Jahr? Heute selbst zaehlt noch als "uebrig". */
export function jahresLage(jahr, heuteIso) {
  const start = `${jahr}-01-01`;
  const tageGesamt = tageDazwischen(start, `${Number(jahr) + 1}-01-01`);
  const seitStart = tageDazwischen(start, heuteIso);
  const tageVorbei = Math.min(tageGesamt, Math.max(0, seitStart));
  return {
    tageGesamt,
    tageVorbei,
    tageUebrig: tageGesamt - tageVorbei,
    anteil: tageVorbei / tageGesamt,
    tageBisStart: Math.max(0, -seitStart),
  };
}

/** Ab November plant man schon das naechste Jahr. */
export function standardJahr(heuteIso) {
  const [jahr, monat] = heuteIso.split('-').map(Number);
  return monat >= 11 ? jahr + 1 : jahr;
}

/** Die Jahre im Jahresziele-Menue: dieses und die naechsten drei, dazu alle mit Zielen. */
export function jahresAuswahl(zustand, heuteIso) {
  const dieses = Number(heuteIso.slice(0, 4));
  const mitZielen = Object.keys(zustand.jahresziele ?? {}).map(Number).filter((j) => zieleImJahr(zustand, j).length);
  return [...new Set([0, 1, 2, 3].map((i) => dieses + i).concat(mitZielen))].sort((a, b) => a - b);
}
