// Feiertage (NRW und Korea) und Schulferien NRW. Reine Funktionen.

import { MONDDATEN_KR, FESTE_KR, FERIEN_NRW } from '../daten/feiertagsdaten.js';
import { ausIso, zuIso, tagVerschieben } from './zeit.js';

export { FERIEN_NRW };

const ISO_MUSTER = /^\d{4}-\d{2}-\d{2}$/;

const nachDatum = (a, b) => a.iso.localeCompare(b.iso);

/** Ostersonntag (gregorianisch, Formel von Meeus/Jones/Butcher). */
function ostersonntag(jahr) {
  const a = jahr % 19;
  const b = Math.floor(jahr / 100);
  const c = jahr % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return zuIso(new Date(jahr, Math.floor(n / 31) - 1, (n % 31) + 1));
}

/** Gesetzliche Feiertage in NRW, nach Datum sortiert. */
export function feiertageDE(jahr) {
  const ostern = ostersonntag(Number(jahr));
  const liste = [
    [`${jahr}-01-01`, 'Neujahr'],
    [tagVerschieben(ostern, -2), 'Karfreitag'],
    [tagVerschieben(ostern, 1), 'Ostermontag'],
    [`${jahr}-05-01`, 'Tag der Arbeit'],
    [tagVerschieben(ostern, 39), 'Christi Himmelfahrt'],
    [tagVerschieben(ostern, 50), 'Pfingstmontag'],
    [tagVerschieben(ostern, 60), 'Fronleichnam'],
    [`${jahr}-10-03`, 'Tag der Deutschen Einheit'],
    [`${jahr}-11-01`, 'Allerheiligen'],
    [`${jahr}-12-25`, '1. Weihnachtstag'],
    [`${jahr}-12-26`, '2. Weihnachtstag'],
  ];
  return liste.map(([iso, name]) => ({ iso, name, land: 'de' })).sort(nachDatum);
}

/** Festtage, die im Kalender stehen sollen, aber keine gesetzlichen Feiertage sind. */
export function festtageDE(jahr) {
  const ostern = ostersonntag(Number(jahr));
  return [[ostern, 'Ostersonntag'], [tagVerschieben(ostern, 49), 'Pfingstsonntag'], [`${jahr}-12-24`, 'Heiligabend'], [`${jahr}-12-31`, 'Silvester']]
    .map(([iso, name]) => ({ iso, name, land: 'de', gesetzlich: false }));
}

/**
 * Koreanische Feiertage 2026-2032 samt Ersatzfeiertagen (sonst leer).
 * Einmalige Wahltage sind nicht enthalten.
 */
export function feiertageKR(jahr) {
  const mond = MONDDATEN_KR[jahr];
  if (!mond) return [];

  const roh = FESTE_KR.map((f) => ({
    iso: `${jahr}-${f.tag}`,
    name: f.name,
    koreanisch: f.koreanisch,
    ersatzBei: f.ersatzBei,
  }));
  const dazu = (iso, name, koreanisch, ersatzBei) => roh.push({ iso, name, koreanisch, ersatzBei });

  for (const n of [-1, 0, 1]) {
    dazu(
      tagVerschieben(mond.seollal, n),
      n === 0 ? 'Seollal (Neujahr)' : 'Seollal-Feiertag',
      n === 0 ? '설날' : '설날 연휴',
      'sonntag',
    );
    dazu(
      tagVerschieben(mond.chuseok, n),
      n === 0 ? 'Chuseok' : 'Chuseok-Feiertag',
      n === 0 ? '추석' : '추석 연휴',
      'sonntag',
    );
  }
  dazu(mond.buddha, 'Buddhas Geburtstag', '부처님오신날', 'wochenende');
  roh.sort(nachDatum);

  // Ersatzfeiertage: hoechstens einer je betroffenem Datum.
  const belegt = new Set(roh.map((f) => f.iso));
  const erledigt = new Set();
  const ersatz = [];

  for (const f of roh) {
    if (!f.ersatzBei || erledigt.has(f.iso)) continue;
    const wt = ausIso(f.iso).getDay();
    const ueberschneidet = roh.filter((x) => x.iso === f.iso).length > 1;
    const faelltAus = wt === 0 || (wt === 6 && f.ersatzBei === 'wochenende') || (wt !== 6 && ueberschneidet);
    if (!faelltAus) continue;
    erledigt.add(f.iso);

    let iso = tagVerschieben(f.iso, 1);
    while (belegt.has(iso) || ausIso(iso).getDay() % 6 === 0) iso = tagVerschieben(iso, 1);
    belegt.add(iso);

    const anlass = f.name.replace(' (Neujahr)', '').replace('-Feiertag', '');
    ersatz.push({ iso, name: `Ersatzfeiertag (${anlass})`, koreanisch: '대체공휴일', ersatz: true });
  }

  return [
    ...roh.map(({ iso, name, koreanisch }) => ({ iso, name, koreanisch, ersatz: false })),
    ...ersatz,
  ]
    .map((f) => ({ iso: f.iso, name: f.name, koreanisch: f.koreanisch, land: 'kr', ersatz: f.ersatz }))
    .sort(nachDatum);
}

const gemerkt = new Map();
/** Alle Feiertage und Festtage eines Jahres nach Auswahl. Gemerkt, weil der Kalender fuer jeden Tag fragt. */
function feiertageImJahr(jahr, { de = true, kr = true } = {}) {
  const schluessel = `${jahr}${de ? 'd' : ''}${kr ? 'k' : ''}`;
  if (!gemerkt.has(schluessel)) gemerkt.set(schluessel, rechneJahr(jahr, de, kr));
  return gemerkt.get(schluessel);
}
function rechneJahr(jahr, de, kr) {
  return [...(de ? [...feiertageDE(jahr), ...festtageDE(jahr)] : []), ...(kr ? feiertageKR(jahr) : [])].sort(nachDatum);
}

/** Feiertage an diesem Datum (leer, wenn keiner). */
export function feiertageAm(iso, optionen = {}) {
  if (!ISO_MUSTER.test(String(iso))) return [];
  return feiertageImJahr(Number(iso.slice(0, 4)), { de: optionen.de, kr: optionen.kr }).filter((f) => f.iso === iso);
}

/** Die naechsten Feiertage ab (inklusive) abIso. */
export function naechsteFeiertage(abIso, anzahl, optionen = {}) {
  if (!ISO_MUSTER.test(String(abIso)) || !(anzahl > 0)) return [];
  const start = Number(abIso.slice(0, 4));
  const treffer = [];
  // Obergrenze, damit die Suche auch ohne passende Daten endet.
  for (let jahr = start; jahr < start + 50 && treffer.length < anzahl; jahr += 1) {
    treffer.push(...feiertageImJahr(jahr, optionen).filter((f) => f.iso >= abIso));
  }
  return treffer.slice(0, anzahl);
}

/** Die Ferien, in denen dieses Datum liegt - oder null. */
export function ferienAm(iso) {
  const treffer = FERIEN_NRW.find((f) => iso >= f.von && iso <= f.bis);
  return treffer ? { ...treffer } : null;
}

/**
 * Schulfrei wegen Ferien oder deutschem Feiertag? Wochenenden zaehlen nicht.
 * @returns {null|{grund:string, bis:string}}
 */
export function istSchulfrei(iso) {
  const ferien = ferienAm(iso);
  if (ferien) return { grund: ferien.name, bis: ferien.bis };
  const feiertag = feiertageAm(iso, { de: true, kr: false }).find((f) => f.gesetzlich !== false);
  return feiertag ? { grund: feiertag.name, bis: iso } : null;
}
