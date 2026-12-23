// Eigene Markierungen im Kalender: Geburtstage, Klassenarbeiten, Termine ...
// zustand.termine: [{id, datum, titel, art, jaehrlich, uhrzeit, notiz}]

import { neueId } from './plan.js';
import { ausIso, zuIso, tageDazwischen } from './zeit.js';

export const TERMIN_ARTEN = {
  geburtstag: { name: 'Geburtstag', jaehrlich: true },
  arbeit: { name: 'Klassenarbeit', jaehrlich: false },
  termin: { name: 'Termin', jaehrlich: false },
  wichtig: { name: 'Wichtiger Tag', jaehrlich: false },
  sport: { name: 'Wettkampf', jaehrlich: false },
  reise: { name: 'Reise & Ausflug', jaehrlich: false },
};

/** Baut einen vollstaendigen Termin. "jaehrlich" folgt sonst der Art. */
export function neuerTermin(teil = {}) {
  const art = teil.art ?? 'termin';
  return {
    id: teil.id ?? neueId(),
    datum: teil.datum ?? '',
    titel: teil.titel ?? '',
    art,
    jaehrlich: typeof teil.jaehrlich === 'boolean' ? teil.jaehrlich : Boolean(TERMIN_ARTEN[art]?.jaehrlich),
    uhrzeit: teil.uhrzeit ?? '',
    notiz: teil.notiz ?? '',
  };
}

/** @returns {string|null} Fehlertext oder null. */
export function pruefeTermin(termin) {
  if (!String(termin.titel ?? '').trim()) return 'Bitte gib dem Termin einen Titel.';
  if (!TERMIN_ARTEN[termin.art]) return 'Diese Terminart kenne ich nicht.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(termin.datum ?? '') || zuIso(ausIso(termin.datum)) !== termin.datum) {
    return 'Bitte wähle ein gültiges Datum.';
  }
  if (termin.uhrzeit && !/^([01]\d|2[0-3]):[0-5]\d$/.test(termin.uhrzeit)) {
    return 'Die Uhrzeit muss im Format HH:MM stehen, z. B. 14:30.';
  }
  return null;
}

const nachZeitUndTitel = (a, b) =>
  String(a.uhrzeit ?? '').localeCompare(String(b.uhrzeit ?? '')) ||
  String(a.titel ?? '').localeCompare(String(b.titel ?? ''), 'de');

/** Alle Termine, nach Datum sortiert (nie undefined). */
export function alleTermine(zustand) {
  const liste = Array.isArray(zustand.termine) ? zustand.termine : [];
  return [...liste].sort((a, b) => a.datum.localeCompare(b.datum) || nachZeitUndTitel(a, b));
}

/** Legt einen Termin an oder ersetzt ihn. */
export function speichereTermin(zustand, termin) {
  const liste = zustand.termine ?? [];
  const gibtEsSchon = liste.some((t) => t.id === termin.id);
  return {
    ...zustand,
    termine: gibtEsSchon ? liste.map((t) => (t.id === termin.id ? termin : t)) : [...liste, termin],
  };
}

export function loescheTermin(zustand, id) {
  return { ...zustand, termine: (zustand.termine ?? []).filter((t) => t.id !== id) };
}

const istSchaltjahr = (j) => (j % 4 === 0 && j % 100 !== 0) || j % 400 === 0;

/** Datum eines jaehrlichen Termins in diesem Jahr (29.02. -> sonst 28.02.). */
function imJahr(datum, jahr) {
  const tag = datum.slice(5);
  return `${jahr}-${tag === '02-29' && !istSchaltjahr(jahr) ? '02-28' : tag}`;
}

/** Alter beim Vorkommen am Datum iso - nur bei Geburtstagen mit echtem Jahr. */
function alterAm(termin, iso) {
  const ursprung = Number(termin.datum.slice(0, 4));
  const differenz = Number(iso.slice(0, 4)) - ursprung;
  return termin.art === 'geburtstag' && ursprung >= 1900 && differenz > 0 ? differenz : null;
}

/** Alle Termine an diesem Datum: [{...termin, alter}]. */
export function termineAm(zustand, iso) {
  const jahr = Number(iso.slice(0, 4));
  return alleTermine(zustand)
    .filter((t) =>
      t.jaehrlich
        ? jahr >= Number(t.datum.slice(0, 4)) && imJahr(t.datum, jahr) === iso
        : t.datum === iso,
    )
    .map((t) => ({ ...t, alter: alterAm(t, iso) }))
    .sort(nachZeitUndTitel);
}

/** Was steht in den naechsten `tage` Tagen an? [{termin, iso, inTagen, alter}] */
export function kommendeTermine(zustand, heuteIso, tage = 60) {
  const treffer = [];

  for (const termin of alleTermine(zustand)) {
    let iso = termin.datum;
    if (termin.jaehrlich) {
      const jahr = Math.max(Number(heuteIso.slice(0, 4)), Number(termin.datum.slice(0, 4)));
      iso = imJahr(termin.datum, jahr);
      if (iso < heuteIso) iso = imJahr(termin.datum, jahr + 1);
    }
    const inTagen = tageDazwischen(heuteIso, iso);
    if (inTagen >= 0 && inTagen <= tage) {
      treffer.push({ termin, iso, inTagen, alter: alterAm(termin, iso) });
    }
  }

  return treffer.sort((a, b) => a.iso.localeCompare(b.iso) || nachZeitUndTitel(a.termin, b.termin));
}
