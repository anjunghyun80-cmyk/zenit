// Zeitrechnung fuer "Mein Tag".
// Dieses Modul kennt kein DOM und keinen Browser - es besteht nur aus reinen
// Funktionen und laesst sich deshalb mit `node --test` pruefen.
//
// Zwei Ideen muss man kennen:
//
// 1. "Minuten seit Mitternacht": "07:15" -> 435. Zeiten duerfen ueber 24:00
//    hinausgehen: "29:00" -> 1740 bedeutet 05:00 Uhr am naechsten Morgen.
//
// 2. Der Tag wechselt um Mitternacht, wie im Kalender. Frueher blieb bis 04:00 Uhr der
//    Vortag stehen, und nachts stand unter "Heute" das falsche Datum. Was ueber
//    Mitternacht laeuft ("Schlafen" bis 29:00), gehoert weiter zum Vortag.

/** Frueheste Startzeit im Plan: 05:00. */
export const PLAN_START_MIN = 5 * 60;

/** Ein voller Tag in Minuten. */
export const TAG_MIN = 24 * 60;

// ---------------------------------------------------------------------------
// Zeitstrings
// ---------------------------------------------------------------------------

/**
 * "07:15" -> 435, "29:00" -> 1740.
 * Wirft einen Fehler bei unbrauchbaren Eingaben, damit Tippfehler auffallen.
 */
export function zuMinuten(text) {
  const treffer = /^(\d{1,2}):(\d{2})$/.exec(String(text).trim());
  if (!treffer) throw new Error(`Ungültige Zeit: ${text}`);
  const stunden = Number(treffer[1]);
  const minuten = Number(treffer[2]);
  if (minuten > 59) throw new Error(`Ungültige Minuten: ${text}`);
  if (stunden > 47) throw new Error(`Ungültige Stunde: ${text}`);
  return stunden * 60 + minuten;
}

/**
 * 435 -> "07:15". Zeiten ueber 24:00 werden fuer die Anzeige umgerechnet:
 * 1740 -> "05:00".
 */
export function zuText(minuten) {
  const m = ((minuten % TAG_MIN) + TAG_MIN) % TAG_MIN;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** 1740 -> "29:00". Wird im Plan-Editor gebraucht, wo 29:00 erlaubt ist. */
export function zuRohText(minuten) {
  const m = Math.max(0, Math.round(minuten));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Startminute eines Blocks. */
export function blockStart(block) {
  return zuMinuten(block.start);
}

/** Endminute eines Blocks. */
export function blockEnde(block) {
  return zuMinuten(block.ende);
}

/** "07:55 – 13:15", bleibt beim Umbrechen immer in einer Zeile zusammen. */
export const spanne = (block) => `${zuText(blockStart(block))}\u00a0–\u2060\u00a0${zuText(blockEnde(block))}`;

/** Dauer eines Blocks in Minuten. */
export function blockDauer(block) {
  return blockEnde(block) - blockStart(block);
}

// ---------------------------------------------------------------------------
// Datum als ISO-Text ("2026-09-20")
// ---------------------------------------------------------------------------

/** Date -> "2026-09-20" (lokale Zeit, nicht UTC!). */
export function zuIso(datum) {
  const j = datum.getFullYear();
  const m = String(datum.getMonth() + 1).padStart(2, '0');
  const t = String(datum.getDate()).padStart(2, '0');
  return `${j}-${m}-${t}`;
}

/** "2026-09-20" -> Date (lokal, 00:00 Uhr). */
export function ausIso(iso) {
  const [j, m, t] = iso.split('-').map(Number);
  return new Date(j, m - 1, t);
}

/** Verschiebt ein ISO-Datum um n Tage: ("2026-09-20", 1) -> "2026-09-21". */
export function tagVerschieben(iso, n) {
  const d = ausIso(iso);
  d.setDate(d.getDate() + n);
  return zuIso(d);
}

/** Wie viele Tage liegen zwischen zwei ISO-Daten? (b - a) */
export function tageDazwischen(isoA, isoB) {
  // Ueber UTC rechnen, damit die Sommerzeit-Umstellung nicht stoert.
  const [ja, ma, ta] = isoA.split('-').map(Number);
  const [jb, mb, tb] = isoB.split('-').map(Number);
  const a = Date.UTC(ja, ma - 1, ta);
  const b = Date.UTC(jb, mb - 1, tb);
  return Math.round((b - a) / 86400000);
}

const KUERZEL = ['so', 'mo', 'di', 'mi', 'do', 'fr', 'sa'];

/** "2026-09-20" -> "sa" */
export function wochentagVonIso(iso) {
  return KUERZEL[ausIso(iso).getDay()];
}

/** Montag der Woche, in der dieses Datum liegt. */
export function montagDerWoche(iso) {
  const d = ausIso(iso);
  const tag = d.getDay(); // 0 = Sonntag
  const abstand = tag === 0 ? -6 : 1 - tag;
  return tagVerschieben(iso, abstand);
}

// ---------------------------------------------------------------------------
// Der heutige Tag
// ---------------------------------------------------------------------------

/** Das Datum dieses Zeitpunkts. */
export function logischerTag(jetzt = new Date()) {
  return zuIso(jetzt);
}

/** So viele Minuten ist der Tag schon alt. */
export function minutenImLogischenTag(jetzt = new Date()) {
  return jetzt.getHours() * 60 + jetzt.getMinutes();
}

// ---------------------------------------------------------------------------
// Aktueller und naechster Block
// ---------------------------------------------------------------------------

/** Liegt die Minute innerhalb des Blocks? Start zaehlt dazu, Ende nicht. */
export function istInBlock(block, minuten) {
  return minuten >= blockStart(block) && minuten < blockEnde(block);
}

/** Der Block, der zu dieser Minute laeuft - oder null. */
export function findeAktuellenBlock(bloecke, minuten) {
  return bloecke.find((b) => istInBlock(b, minuten)) ?? null;
}

/** Der erste Block, der spaeter beginnt - oder null. */
export function findeNaechstenBlock(bloecke, minuten) {
  const spaeter = bloecke
    .filter((b) => blockStart(b) > minuten)
    .sort((a, b) => blockStart(a) - blockStart(b));
  return spaeter[0] ?? null;
}

/**
 * Findet aktuellen und naechsten Block - auch ueber Mitternacht hinweg.
 *
 * Warum das noetig ist: Der Plan beginnt erst um 05:00. Von Mitternacht bis dahin
 * laeuft noch der Plan des Vortags (sein Schlafblock geht bis "29:00" = 05:00).
 *
 * @param {(iso:string)=>Array} holeBloecke  liefert die Bloecke eines Tages
 * @param {Date} jetzt
 * @returns {{tag, minuten, aktuell, aktuellTag, naechster, naechsterTag}}
 */
export function findeJetztUndNaechstes(holeBloecke, jetzt = new Date()) {
  const tag = logischerTag(jetzt);
  const minuten = minutenImLogischenTag(jetzt);

  // Kandidaten in der Reihenfolge, in der wir sie pruefen.
  const kandidaten = [];
  if (minuten < PLAN_START_MIN) {
    // Nachts zuerst im Vortag nachsehen, dort laeuft "Schlafen".
    kandidaten.push({ tagIso: tagVerschieben(tag, -1), min: minuten + TAG_MIN });
  }
  kandidaten.push({ tagIso: tag, min: minuten });

  let aktuell = null;
  let aktuellTag = tag;
  let trefferMin = minuten;

  for (const k of kandidaten) {
    const gefunden = findeAktuellenBlock(holeBloecke(k.tagIso), k.min);
    if (gefunden) {
      aktuell = gefunden;
      aktuellTag = k.tagIso;
      trefferMin = k.min;
      break;
    }
  }

  // Der naechste Block: zuerst im selben Tag suchen, sonst im Folgetag. Laeuft nachts
  // gerade nichts, kann im Vortag noch etwas kommen (ein Block ab 01:00 etwa).
  let basisTag = aktuell ? aktuellTag : tag;
  let naechster = null;
  if (!aktuell && kandidaten.length > 1) {
    naechster = findeNaechstenBlock(holeBloecke(kandidaten[0].tagIso), kandidaten[0].min);
    if (naechster) basisTag = kandidaten[0].tagIso;
  }
  naechster ??= findeNaechstenBlock(holeBloecke(basisTag), aktuell ? trefferMin : minuten);
  let naechsterTag = basisTag;

  if (!naechster) {
    const folgetag = tagVerschieben(basisTag, 1);
    const bloecke = [...holeBloecke(folgetag)].sort((a, b) => blockStart(a) - blockStart(b));
    naechster = bloecke[0] ?? null;
    naechsterTag = folgetag;
  }

  return { tag, minuten, aktuell, aktuellTag, naechster, naechsterTag };
}

/** Restzeit des Blocks in Minuten (nie negativ). */
export function restzeitMinuten(block, minuten) {
  return Math.max(0, blockEnde(block) - minuten);
}

// ---------------------------------------------------------------------------
// Anzeige-Hilfen
// ---------------------------------------------------------------------------

/** 85 -> "1 Std 25 Min", 25 -> "25 Min", 60 -> "1 Std" */
export function formatiereDauer(minuten) {
  const m = Math.max(0, Math.round(minuten));
  const std = Math.floor(m / 60);
  const rest = m % 60;
  if (std === 0) return `${rest} Min`;
  if (rest === 0) return `${std} Std`;
  return `${std} Std ${rest} Min`;
}

// Einmal anlegen und behalten: jedes Mal neu waere beim Seitenwechsel spuerbar.
const LANG = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
const KURZ = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
/** "Do., 24. Dez." */
export const formatiereDatumMittel = (iso) => KURZ.format(ausIso(iso));

/** "2026-09-20" -> "Samstag, 20. September" */
export function formatiereDatumLang(iso) {
  return LANG.format(ausIso(iso));
}

/** "2026-09-20" -> "20.09." */
export function formatiereDatumKurz(iso) {
  const d = ausIso(iso);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.`;
}
