// Was die Drehraeder rechnen muessen - ohne Bildschirm, damit es sich testen laesst.

/** Rest, der auch bei negativen Zahlen im Bereich 0..n-1 bleibt. */
export const rest = (n, durch) => ((n % durch) + durch) % durch;

/**
 * Ein endloses Rad wiederholt seine Werte. Welche Stelle mit diesem Wert liegt am naechsten?
 * naechsteStelle(130, 5, 60) -> 125
 */
export function naechsteStelle(stelle, wert, anzahl) {
  const weit = rest(wert - stelle, anzahl);
  return stelle + (weit > anzahl / 2 ? weit - anzahl : weit);
}

/** 300 -> [0, 0, 3, 0, 0]: eine Ziffer je Rad. Passt die Zahl nicht, kommen Stellen dazu. */
export function ziffernVon(zahl, stellen) {
  const text = String(Math.max(0, Math.floor(Number(zahl) || 0)));
  return [...text.padStart(stellen, '0')].map(Number);
}
export const ausZiffern = (ziffern) => ziffern.reduce((summe, z) => summe * 10 + z, 0);

/** Zahl aus dem Rad vor und dem Rad hinter dem Komma, ohne Rechenrest wie 5.300000001. */
export const mitZehntel = (ganz, zehntel) => Math.round(ganz * 10 + zehntel) / 10;
export const zehntelVon = (zahl) => Math.floor(Math.round((Number(zahl) || 0) * 100) / 10) % 10;

const STUFEN = {
  Wdh: [[1, 100, 1], [105, 300, 5]],
  Sek: [[5, 60, 5], [70, 180, 10], [210, 600, 30]],
  Min: [[1, 60, 1], [65, 180, 5]],
  m: [[25, 100, 5], [125, 1000, 25], [1100, 5000, 100]],
};
/** Sinnvolle Schritte je Einheit. Ein Wert, der nicht dabei ist, wird einsortiert und geht so nie verloren. */
export function mengenStufen(einheit, wert) {
  const liste = (STUFEN[einheit] ?? STUFEN.Wdh).flatMap(([von, bis, schritt]) => Array.from({ length: Math.floor((bis - von) / schritt) + 1 }, (_, i) => von + i * schritt));
  if (wert > 0 && !liste.includes(wert)) liste.push(wert);
  return liste.sort((a, b) => a - b);
}
/** Womit das Rad anfaengt, wenn man die Einheit wechselt. */
export const MENGE_START = { Wdh: 12, Sek: 30, Min: 10, m: 100, km: 1 };

/** Haelt an jeder ganzen Zahl kurz fest und springt dazwischen schneller weiter: So fuehlt sich eine Raste an. */
export function rasten(ort) {
  const nah = Math.round(ort); const ab = ort - nah;
  return nah + (Math.sign(ab) * (2 * Math.abs(ab)) ** 1.7) / 2;
}

export const tageImMonat = (jahr, monat) => new Date(Date.UTC(jahr, monat, 0)).getUTCDate();
/** Datum aus drei Raedern. Den 31. Februar gibt es nicht: dann der letzte Tag des Monats. */
export function datumAus(jahr, monat, tag) {
  const zwei = (n) => String(n).padStart(2, '0');
  return `${String(jahr).padStart(4, '0')}-${zwei(monat)}-${zwei(Math.min(tag, tageImMonat(jahr, monat)))}`;
}

/** Vermutete Zeit fuer eine Strecke: im Tempo des letzten Laufs, sonst 6 Minuten je Kilometer. Auf 10 Sekunden gerundet. */
export function vermuteteZeit(km, letzterLauf) {
  const tempo = letzterLauf?.km > 0 && letzterLauf?.sekunden > 0 ? letzterLauf.sekunden / letzterLauf.km : 360;
  return Math.max(60, Math.round((km * tempo) / 10) * 10);
}
