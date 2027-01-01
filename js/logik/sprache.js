// Deutsch verstehen, erster Teil: Zahlen, Uhrzeiten, Dauern und Tage, so wie man sie
// sagt ("halb vier", "anderthalb Stunden", "am sechsten", "die naechsten drei Tage").
// Reine Funktionen, kein Internet. Was ein Satz bedeutet, entscheidet assistent.js.

import { ausIso, zuIso, tagVerschieben, montagDerWoche, wochentagVonIso, zuText } from './zeit.js';
import { ferienAm, FERIEN_NRW } from './feiertage.js';

/** Ganzes Wort, auch mit Umlauten am Rand. */
export const W = (quelle, mehr = '') => new RegExp(`(?<![\\p{L}\\d])(?:${quelle})(?![\\p{L}\\d])`, `iu${mehr}`);

// ---------------------------------------------------------------------------
// Aufraeumen: Zahlwoerter werden Ziffern, Bruchteile werden Minuten
// ---------------------------------------------------------------------------

const EINER = { ein: 1, eins: 1, zwei: 2, zwo: 2, drei: 3, vier: 4, 'fünf': 5, sechs: 6, sieben: 7, acht: 8, neun: 9 };
const ZAHLEN = { ...EINER, null: 0, zehn: 10, elf: 11, 'zwölf': 12, dreizehn: 13, vierzehn: 14, 'fünfzehn': 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19 };
const ZEHNER = { zwanzig: 20, 'dreißig': 30, dreissig: 30, vierzig: 40, 'fünfzig': 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90 };
for (const [z, w] of Object.entries(ZEHNER)) { ZAHLEN[z] = w; for (const [e, n] of Object.entries(EINER)) if (e !== 'eins' && e !== 'zwo') ZAHLEN[`${e}und${z}`] = w + n; }
ZAHLEN.hundert = 100; ZAHLEN.zweihundert = 200; ZAHLEN.dreihundert = 300; ZAHLEN['fünfhundert'] = 500; ZAHLEN.tausend = 1000;
delete ZAHLEN.ein; // meist ein Artikel, siehe unten

/** "sechsten" -> 6 */
const ORDNUNG = { ersten: 1, zweiten: 2, dritten: 3, siebten: 7, siebenten: 7, achten: 8 };
for (const [w, n] of Object.entries(ZAHLEN)) if (n > 3 && n < 32 && n !== 7 && n !== 8) ORDNUNG[`${w}${n < 20 ? 'ten' : 'sten'}`] = n;

const MONATE = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
const MONAT = `(?:${MONATE.join('|')}|jan|feb|apr|aug|sept?|okt|nov|dez)\\.?`;
const nachLaenge = (o) => Object.keys(o).sort((a, b) => b.length - a.length).join('|');
const ZAHLWORT = W(nachLaenge(ZAHLEN), 'g');
const TAGWORT = new RegExp(`(?<![\\p{L}\\d])(am|den|dem|vom|zum|der)\\s+(${nachLaenge(ORDNUNG)})(?![\\p{L}])`, 'giu');

/** Macht aus gesprochenem Text einen, in dem Zahlen Ziffern sind. Gross und klein bleibt. */
export function glaette(text) {
  return ` ${String(text ?? '')} `
    .replace(/[„“"”»«]/g, ' ').replace(/[–—]/g, '-').replace(/\s+/g, ' ')
    .replace(TAGWORT, (_, davor, wort) => `${davor} ${ORDNUNG[wort.toLowerCase()]}.`)
    .replace(W('anderthalb|eineinhalb', 'g'), '1,5').replace(W('(zwei|drei|vier|fünf)einhalb', 'g'), (m) => `${EINER[m.toLowerCase().replace('einhalb', '')]},5`)
    .replace(W('(?:einer?n? )?dreiviertel ?stunden?', 'g'), '45 Minuten').replace(W('(?:einer?n? )?viertel ?stunde', 'g'), '15 Minuten').replace(W('(?:einer?n? )?halben? ?stunde', 'g'), '30 Minuten')
    .replace(W('(ein|eine|einer|einen|einem)(?= (?:stunde|minute|sekunde|woche|tag|uhr|kilometer|km)(?!\\p{L}))', 'g'), '1')
    .replace(ZAHLWORT, (w) => String(ZAHLEN[w.toLowerCase()]))
    .replace(/(\d)\s*(?:komma|,)\s*(\d)/giu, '$1,$2')
    .replace(new RegExp(`(?<![\\d,.:])(\\d{1,2}) (?=${MONAT}(?![\\p{L}]))`, 'giu'), '$1. ').replace(/(?<=(?:^|\s)am )(\d{1,2})(?= (?:um|ist|hab|habe|ein|eintragen|kommt|von|dass|einen|mit)(?![\p{L}])|$)/giu, '$1.')
    .replace(/\s+/g, ' ').trim();
}

// Fuellwoerter stehen beim Sprechen ueberall, auch mitten in "eine aehm Stunde".
const ZAEHLT = '\\d|ein|eins|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|\\p{L}+zehn|\\p{L}+zig|hundert|noch|erst|jedes|nächste[sn]?|letztes|zweites|erstes|paar|viele?|wie ?viele?';
const FUELLWORT = new RegExp(`(?<![\\p{L}\\d'’])(?:äh+m*|öh+m*|ehm+|hm+|mhm|irgendwie|einfach|eben|sozusagen|quasi|bitte|ja|sag ich (?:mal|jetzt)|glaube? ich|weißt du|keine ahnung|hör(?: mal| mir)* zu|pass(?: mal)? auf|ne|halt(?! (?:mal |bitte |den |die |das |de[nm] )*(?:timer|stoppuhr|die uhr|an)(?!\\p{L}))|mal(?= (?:uhr|stunden?|minuten?|bis|und)(?!\\p{L}))|(?<=(?<![\\p{L}])(?:bis|ab|um|von|so|gegen|zwischen) )mal|(?<!(?<![\\p{L}])(?:${ZAEHLT}) )mal|(?:jetzt|noch|so)(?= (?:später|früher|uhr|ferien|tag|stunden?|minuten?|routine|sachen|ende)(?!\\p{L})))(?![\\p{L}\\d])[,.]?`, 'giu');
/** Nimmt heraus, was man beim Sprechen nur so sagt. Bleibt nichts uebrig, war genau das gemeint ("ja"). */
export function ohneFuellwoerter(text) {
  const t = String(text ?? '').replace(/(?<![\p{L}])(?<!(?:\d|die|der|den|eine?|halbe|zwei|drei|vier|fünf|sechs|paar) )['’]?n(?:e|en|er)? (?=(?:(?:halbe|dreiviertel|ganze) ?)?(?:stunde|viertelstunde|minute|woche)(?!\p{L}))/giu, 'eine ').replace(FUELLWORT, ' ').replace(FUELLWORT, ' ').replace(/\s+([,.])/g, '$1').replace(/\s+/g, ' ').replace(/^[ ,.]+|[ ,]+$/g, '');
  return /[\p{L}\d]/u.test(t) ? t : String(text ?? '');
}

const ANREDE = new RegExp(`^(?:(?:hey|hi|hallo|ok|okay|also|so|ja|ähm?|hm|pass auf|hör mal|du|bitte|zenit|assistent|ich wollte sagen|und|na ja)(?![\\p{L}])[ ,.!]*)+(?=\\S+ \\S)`, 'iu');
const AUFTRAG = /(?<![\p{L}])(?:trag|schreib|pack|plan|setz|nimm|merk|mach)\p{L}* (?:das|es|dir das|mir das) (?:bitte |mal |so |auch )*(?:(?:in|auf) (?:meinen|den|die|meine) (?:tages)?(?:plan|liste|kalender) ?)?(?:ein|auf|rein|hinein|an)?(?![\p{L}])/iu;
/** Nimmt weg, was nur Hoeflichkeit ist. */
export function ohneFloskeln(text) {
  const t = glaette(text).replace(ANREDE, ''); const kurz = t.replace(AUFTRAG, ' ').replace(/^[ ,.]+|[ ,]+$/g, '').replace(/\s+/g, ' ');
  return kurz.split(' ').length > 1 ? kurz : t;
}

/**
 * "um vier, nein, um fuenf": Was danach kommt, ersetzt, was davor falsch war. Ist es ein
 * ganzer neuer Satz, zaehlt nur der.
 */
export function korrigiere(text) {
  const m = /^(.*\S)[ ,.]+(?:ach )?(?:nein|nee|quatsch|stopp|falsch|ich meine?|ich meinte|besser gesagt|sorry|entschuldigung|warte|moment)(?![\p{L}])[ ,.]*(?:ich meine? |ich meinte |doch |lieber |besser |erst |sondern )*(.+)$/iu.exec(text);
  if (!m || !/[\p{L}\d]/u.test(m[2])) return text;
  const [links, rechts] = [korrigiere(m[1].replace(/[ ,]+(?:ach|ähm?|oh|na)$/iu, '')), m[2].trim()];
  const r = new Satz(rechts); const l = new Satz(links);
  const zahl = /^(?:auf |um )?(\d+(?:,\d+)?)(?: (?:minuten?|uhr|stunden?|km|kilometer|mal))?$/i.exec(r.t.trim());
  if (zahl) { const letzte = [...links.matchAll(/\d+(?:,\d+)?/g)].at(-1); if (letzte) return `${links.slice(0, letzte.index)}${zahl[1]}${links.slice(letzte.index + letzte[0].length)}`; }
  const [uR, tR] = [nimmUhr(r, {}), nimmTage(r, '2026-01-05')];
  if (!/\p{L}{3}/u.test(titelAus(r.t))) { // nur eine andere Zeit oder ein anderer Tag
    if (uR.start !== null || uR.ende !== null) nimmUhr(l, {});
    if (tR) nimmTage(l, '2026-01-05');
    return `${l.t.trim()} ${rechts}`;
  }
  return rechts.split(' ').length >= 3 ? rechts : text;
}

/** Ein Satz, aus dem man Stueck fuer Stueck herausnimmt, was verstanden ist. Uebrig bleibt der Titel. */
export class Satz {
  constructor(text) { this.t = ` ${glaette(text)} `; }

  hat(muster) { return (muster instanceof RegExp ? muster : W(muster)).test(this.t); }

  /** Nimmt den ersten Treffer heraus und gibt ihn zurueck (oder null). */
  nimm(muster) {
    const m = (muster instanceof RegExp ? muster : W(muster)).exec(this.t);
    if (m) this.t = `${this.t.slice(0, m.index)} ${this.t.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ');
    return m;
  }
}

// ---------------------------------------------------------------------------
// Dauer
// ---------------------------------------------------------------------------

const ZAHL = '\\d+(?:,\\d+)?';
const wert = (s) => Number(String(s).replace(',', '.'));
const STD = '(?:stunden?|std\\.?|h)'; const MIN = '(?:minuten?|min\\.?)'; const SEK = '(?:sekunden?|sek\\.?)';
const DAUER = `(?:(${ZAHL}) ?${STD}(?: (?:und )?(\\d+) ?${MIN})?|(${ZAHL}) ?${MIN}(?: (?:und )?(\\d+)(?: ?${SEK})?(?!\\s*(?:uhr|\\.|${STD})))?|(\\d+) ?${SEK})`;

/** Dauer in Sekunden aus einem Treffer von DAUER, ab Gruppe i. */
const sekundenAus = (m, i = 1) => (m[i] ? wert(m[i]) * 3600 + (m[i + 1] ? Number(m[i + 1]) * 60 : 0) : m[i + 2] ? wert(m[i + 2]) * 60 + (m[i + 3] ? Number(m[i + 3]) : 0) : Number(m[i + 4]));

/** Nimmt "(fuer) 1 Stunde 20 Minuten (lang)" heraus. @returns {number|null} Sekunden */
export function nimmDauer(satz) {
  const m = satz.nimm(`(?:für |etwa |ungefähr |circa |ca\\.? |so |in |auf |von )*${DAUER}(?: lang)?`);
  return m ? Math.round(sekundenAus(m)) : null;
}

/** "eine Stunde spaeter", "30 Minuten nach vorne": Verschiebung in Minuten. */
export function nimmVerschiebung(satz) {
  const m = satz.nimm(`(?:um )?${DAUER} (später|nach hinten|früher|nach vorne?|eher)`);
  return m ? Math.round(sekundenAus(m) / 60) * (/später|hinten/i.test(m[6]) ? 1 : -1) : null;
}

// ---------------------------------------------------------------------------
// Uhrzeit
// ---------------------------------------------------------------------------

const KEIN_REST = '(?! ?(?:(?:min(?:uten?)?|sek(?:unden?)?|std|stunden?|uhr|km|kilo\\p{L}*|mal|x)(?!\\p{L})|\\.|\\d))';
const UHR = `(?:halb \\d{1,2}|(?:\\d{1,2}|viertel) (?:vor|nach) (?:halb )?\\d{1,2}|(?:drei)?viertel \\d{1,2}|\\d{1,2}[:.]\\d{2}|\\d{1,2} ?uhr \\d{2}${KEIN_REST}|\\d{1,2})(?: ?uhr)?`;
/** Dasselbe, aber ohne blosse Zahl: steht auch ohne "um" fuer eine Uhrzeit. */
const UHR_SICHER = `(?:(?:halb \\d{1,2}|(?:\\d{1,2}|viertel) (?:vor|nach) (?:halb )?\\d{1,2}|(?:drei)?viertel \\d{1,2})(?: ?uhr)?|\\d{1,2}:\\d{2}(?: ?uhr)?|\\d{1,2}(?:[:.]\\d{2})? ?uhr(?: \\d{2}${KEIN_REST})?)`;
const KEINE_EINHEIT = `(?! ?(?:(?:${STD}|${MIN}|${SEK}|km|kilometer|meter|mal|x|tage?n?|wochen?|monate?|jahre?|prozent|sätze?|wdh|wiederholung\\p{L}*|seiten?|bücher)(?!\\p{L})|%|\\.|,\\d))`;

/** @returns {{min:number, klar:boolean}|null} klar: keine Frage, ob morgens oder nachmittags */
export function leseUhr(text) {
  const t = text.toLowerCase().replace(/\s+/g, ' ').trim();
  let m = /^halb (\d{1,2})/.exec(t);
  if (m) return ganz((Number(m[1]) || 24) * 60 - 30, Number(m[1]) > 13);
  m = /^(\d{1,2}|viertel) (vor|nach) (halb )?(\d{1,2})/.exec(t);
  if (m) { const um = (m[1] === 'viertel' ? 15 : Number(m[1])) * (m[2] === 'vor' ? -1 : 1); return ganz(Number(m[4]) * 60 - (m[3] ? 30 : 0) + um, Number(m[4]) > 13); }
  m = /^(drei)?viertel (\d{1,2})/.exec(t);
  if (m) return ganz(Number(m[2]) * 60 - (m[1] ? 15 : 45), Number(m[2]) > 13);
  m = /^(\d{1,2})(?:[:.](\d{2})| ?uhr (\d{2}))?/.exec(t);
  if (!m || Number(m[1]) > 24 || Number(m[2] ?? m[3] ?? 0) > 59) return null;
  return ganz(Number(m[1]) * 60 + Number(m[2] ?? m[3] ?? 0), Number(m[1]) > 12 || /^0\d/.test(t) || m[1] === '0');
}
const ganz = (min, klar) => (min >= 0 && min <= 1440 ? { min, klar } : null);

const TAGESZEITEN = [
  ['frueh', 'morgens|(?:ganz )?früh(?: ?morgens)?|in der früh|am (?:frühen )?morgen', 360, 600], ['vormittag', '(?:am |diesen )?vormittags?', 480, 720], ['mittag', '(?:am |zu )?mittags?', 690, 840],
  ['nachmittag', '(?:am |diesen )?(?:späten )?nachmittags?', 780, 1110], ['abend', '(?:am |diesen )?(?:späten )?abends?', 1080, 1350], ['nacht', '(?:in der |diese )?nachts?', 1260, 1560],
];
/** "nachmittags", "heute Abend". @returns {{name:string, von:number, bis:number}|null} */
export function nimmTageszeit(satz) {
  for (const [name, muster, von, bis] of TAGESZEITEN) if (satz.nimm(muster)) return { name, von, bis };
  return null;
}

/** Morgens oder nachmittags? "um 3" ist 15 Uhr, "um 7 ins Kino" ist 19 Uhr. */
function einordnen(u, { tageszeit, abends, ab }) {
  if (!u) return null;
  let { min } = u;
  if (u.klar || min >= 780) return min === 0 ? 1440 : min;
  const z = tageszeit?.name;
  if (z === 'nacht') return min < 360 || min >= 1440 ? min % 1440 + 1440 : min + 720;
  if (z === 'nachmittag' || z === 'abend') return min < 720 ? min + 720 : z === 'abend' && min < 780 ? min + 720 : min;
  if (z === 'mittag') return min < 360 ? min + 720 : min;
  if (z) return min;
  if (min < 360) min += 720;
  else if (min < 720 && (abends || (ab !== undefined && min < ab && min + 720 > ab))) min += 720;
  return min;
}

/**
 * Nimmt Uhrzeiten heraus: "von 15 bis 17 Uhr", "um halb vier", "ab 10", "bis 18 Uhr".
 * @param {{tageszeit?:object, abends?:boolean, ab?:number}} o  ab: jetzt in Minuten, wenn es um heute geht
 * @returns {{start:number|null, ende:number|null}}
 */
export function nimmUhr(satz, o = {}) {
  let m = satz.nimm(`(?:(?:von|zwischen) )?(${UHR})(?: bis| und| -|-)(?: um)? ?(${UHR_SICHER})`) ?? satz.nimm(`(?:von|zwischen) (${UHR}) (?:bis|und) (${UHR})${KEINE_EINHEIT}`);
  if (m) {
    const [a, b] = [leseUhr(m[1]), leseUhr(m[2])];
    if (a && b) {
      let ende = einordnen(b, o); let start = einordnen({ min: a.min, klar: a.klar || (b.klar && a.min < 720 && a.min + 720 > ende) }, o);
      if (start > ende && start - 720 < ende && start - 720 >= 300) start -= 720;
      if (ende <= start) ende += ende + 720 > start && ende < 720 ? 720 : 1440;
      return { start, ende };
    }
  }
  m = satz.nimm(`(?:so |etwa |ungefähr )?(?:um|gegen|ab|seit|so um) (?:etwa |ca\\.? |circa |punkt )?(${UHR})${KEINE_EINHEIT}`) ?? satz.nimm(`(?<!bis |bis um )(${UHR_SICHER})`);
  const start = m ? einordnen(leseUhr(m[1]), o) : null;
  const e = satz.nimm(`bis(?: um)? (${UHR})${KEINE_EINHEIT}`);
  let ende = e ? einordnen(leseUhr(e[1]), { ...o, ab: start ?? o.ab }) : null;
  if (start !== null && ende !== null && ende <= start) ende += 720;
  return { start, ende };
}

/** Wo stehen in diesem Text Uhrzeiten? "von 9 bis 11" ist eine, "bis 11" allein keine. @returns {{ab:number, bis:number}[]} */
export function uhrStellen(text) {
  const muster = W(`(?:von|zwischen) ${UHR} (?:bis|und) (?:um )?${UHR}|(?:so )?(?:um|gegen|ab) (?:etwa |circa |punkt )?${UHR}${KEINE_EINHEIT}(?: bis (?:um )?${UHR}${KEINE_EINHEIT})?|(?<!bis )(?<!bis um )${UHR_SICHER}(?: bis (?:um )?${UHR}${KEINE_EINHEIT})?`, 'g');
  return [...text.matchAll(muster)].map((m) => ({ ab: m.index, bis: m.index + m[0].length }));
}

// ---------------------------------------------------------------------------
// Tage
// ---------------------------------------------------------------------------

const TAGE = { montag: 'mo', dienstag: 'di', mittwoch: 'mi', donnerstag: 'do', freitag: 'fr', samstag: 'sa', sonnabend: 'sa', sonntag: 'so' };
const TAG = `(?:${Object.keys(TAGE).join('|')})`;
const REIHE = ['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'];
const monatNr = (t) => { const i = MONATE.findIndex((m) => m.startsWith(t.toLowerCase().replace('.', '').slice(0, 3))); return t.toLowerCase().startsWith('jul') ? 7 : t.toLowerCase().startsWith('jun') ? 6 : i + 1; };
const zwei = (n) => String(n).padStart(2, '0');

/** Das naechste Datum mit diesem Tag (und Monat), ab heute. */
function datum(heute, tag, monat, jahr) {
  const [j, m, t] = heute.split('-').map(Number);
  const gibtEs = (a, b, c) => { const iso = `${a}-${zwei(b)}-${zwei(c)}`; return zuIso(ausIso(iso)) === iso ? iso : null; };
  if (jahr) return gibtEs(jahr < 100 ? 2000 + jahr : jahr, monat, tag);
  if (monat) return (monat > m || (monat === m && tag >= t) ? gibtEs(j, monat, tag) : null) ?? gibtEs(j + 1, monat, tag);
  for (let i = 0; i < 4; i += 1) { const mm = ((m - 1 + i + (tag < t ? 1 : 0)) % 12) + 1; const iso = gibtEs(mm < m ? j + 1 : j, mm, tag); if (iso) return iso; }
  return null;
}
const naechster = (heute, wt, auchHeute = false) => { for (let i = auchHeute ? 0 : 1; i < 8; i += 1) { const iso = tagVerschieben(heute, i); if (wochentagVonIso(iso) === wt) return iso; } return heute; };
const spanneTage = (von, bis) => { const r = []; for (let d = von; d <= bis && r.length < 60; d = tagVerschieben(d, 1)) r.push(d); return r; };
/** Die Ferien, in denen wir sind, sonst die naechsten. Mit Namen ("Osterferien") genau die. */
const ferienNamens = (heute, name) => (name ? FERIEN_NRW.find((x) => x.bis >= heute && x.name.toLowerCase().startsWith(name.toLowerCase())) : null) ?? ferienAm(heute) ?? FERIEN_NRW.find((x) => x.von > heute);
const ferienTage = (heute, name) => { const f = ferienNamens(heute, name); return f ? spanneTage(f.von > heute ? f.von : heute, f.bis) : null; };
/** Ein Zeitraum, der schon feststeht, reist als Marke im Text mit: "§2027-01-02,2027-01-03§", "§jede:mo,di§". */
export const marke = ({ tage, jede, ab }) => `§${jede ? `jede:${jede.join()}${ab ? `|${ab}` : ''}` : tage.join()}§`;
const ausMarke = (m) => { if (!m.startsWith('jede:')) return { tage: m.split(','), jede: null, ferien: true }; const [jede, ab] = m.slice(5).split('|'); return { tage: [], jede: jede.split(','), ...(ab ? { ab } : {}) }; };

const DATUM = `(\\d{1,2})\\.(?: ?(?:(\\d{1,2})\\.(?: ?(\\d{4}|\\d{2})(?! ?uhr))?|(${MONAT})(?: (\\d{4}))?))?`;
const ausTreffer = (heute, m, i) => datum(heute, Number(m[i]), m[i + 1] ? Number(m[i + 1]) : m[i + 3] ? monatNr(m[i + 3]) : null, m[i + 2] ? Number(m[i + 2]) : m[i + 4] ? Number(m[i + 4]) : null);

/** Ein einzelner Tag. @returns {string|null} ISO */
function nimmEinenTag(satz, heute) {
  let m;
  if (satz.nimm('(?:ab |für |von )?übermorgen')) return tagVerschieben(heute, 2);
  if (satz.nimm('vorgestern')) return tagVerschieben(heute, -2);
  if (satz.nimm('(?:ab |für |von )?heute?|heutigen?|am heutigen tag')) return heute;
  if (satz.nimm(/(?<![\p{L}\d])(?<!(?:am|jeden|guten|diesen|nächsten|frühen) )(?:(?:ab|für|von) )?morgen(?![\p{L}])/iu)) return tagVerschieben(heute, 1);
  if (satz.nimm('gestern')) return tagVerschieben(heute, -1);
  if ((m = satz.nimm(`(?:(?:am|den|dem|vom|zum|für den|ab dem) )?(?:${TAG},? (?:de[nm] )?)?${DATUM}(?! ?(?:uhr|\\d))`))) { const d = ausTreffer(heute, m, 1); if (d) return d; }
  if ((m = satz.nimm(`(?:am |de[nr] )?(${TAG}) (?:der )?(?:nächste[rn]?|kommende[rn]?) woche|(?:nächste|kommende) woche (?:am |de[nr] )?(${TAG})`))) return tagVerschieben(montagDerWoche(heute), 7 + REIHE.indexOf(TAGE[(m[1] ?? m[2]).toLowerCase()]));
  if ((m = satz.nimm(`(?:(?:am|ab|für|den|zum|vom) )?(nächsten |kommenden |diesen )?(${TAG})`))) return naechster(heute, TAGE[m[2].toLowerCase()], /diesen/i.test(m[1] ?? ''));
  if ((m = satz.nimm('in (\\d+) (tag|tagen|woche|wochen)'))) return tagVerschieben(heute, Number(m[1]) * (/woche/i.test(m[2]) ? 7 : 1));
  return null;
}

/**
 * Nimmt alle Tage heraus.
 * @returns {{tage:string[], jede:string[]|null, ferien?:boolean}|null}
 *   tage: einzelne Daten. jede: Wochentage, die sich wiederholen ("jeden Montag").
 */
export function nimmTage(satz, heute) {
  let m;
  if ((m = satz.nimm(/§([^§]+)§/u))) return ausMarke(m[1]);
  if ((m = satz.nimm('jeden (morgen|vormittag|mittag|nachmittag|abend)'))) satz.t = ` jeden Tag${satz.t}${m[1].toLowerCase()}s `; // ein Tag und eine Tageszeit
  // Immer wieder
  const ab = (r) => { satz.nimm('ab (?:heute|jetzt|sofort)'); const t = satz.hat(`ab (?:übermorgen|morgen|dem \\d|\\d+\\.|${TAG}|nächste[rn]? woche)`) ? (satz.nimm('ab nächste[rn]? woche') ? tagVerschieben(montagDerWoche(heute), 7) : nimmEinenTag(satz, heute)) : null; return t ? { ...r, ab: t } : r; };
  if (satz.nimm('(?:immer )?(?:jeden (?:einzelnen )?tag|täglich|an jedem tag|alle tage)') && !satz.hat(`(?:nächsten|kommenden) \\d+ tage|\\d+ (?:tage|wochen)|diese woche|nächste woche|\\p{L}*ferien|bis (?:zum )?(?:${TAG}|\\d+\\.)`)) return ab({ tage: [], jede: [...REIHE] });
  if (satz.nimm('unter der woche|werktags|jeden schultag|an schultagen|jeden wochentag')) return { tage: [], jede: REIHE.slice(0, 5) };
  if (satz.nimm('jedes wochenende|immer am wochenende|an wochenenden')) return { tage: [], jede: ['sa', 'so'] };
  if ((m = satz.nimm(`(?:(?:immer|jeden|jede woche|nur noch|nur) )+(?:am |den )?(${TAG}s?(?:(?:,| und|, und| sowie)? (?:immer |jeden |am )?${TAG}s?)*)`) ?? satz.nimm(`(?:immer )?(${TAG}s(?:(?:,| und|, und)? ${TAG}s?)*)`))) {
    return ab({ tage: [], jede: REIHE.filter((t) => [...m[1].toLowerCase().matchAll(new RegExp(TAG, 'g'))].some((x) => TAGE[x[0]] === t)) });
  }
  if (satz.hat(`${TAG} bis (?:einschließlich |zum )?${TAG}`)) satz.nimm('(?:für |in |während |über )*(?:der |die |den |meine |meinen )?(?:ganzen |restlichen )?\\p{L}*ferien'); // "in den Ferien von Montag bis Mittwoch"
  // Ferien. "Heute sind ja Ferien" ist nur eine Feststellung.
  satz.nimm('(?:heute|jetzt|wir|es) (?:sind|haben|ist) (?:ja |doch |gerade |noch |schon |jetzt )*ferien|(?:sind|haben) (?:heute |ja |doch |gerade |jetzt |wir )*ferien');
  if ((m = satz.nimm('(?:von |ab )?(?:jetzt )?bis (?:zum |zu den |zur )?(ende |schluss )?(?:der |den |von den |meiner |die )?(\\p{L}*)ferien(ende)?(?: (?:vorbei|zu ende|aus|um|rum) sind)?'))) {
    const f = ferienNamens(heute, m[2]); const von = nimmEinenTag(satz, heute) ?? heute; const z = f && (m[1] || m[3] || f.von <= heute ? f.bis : tagVerschieben(f.von, -1));
    if (z && z >= von) return { tage: spanneTage(von, z), jede: null, ferien: true };
  }
  if ((m = satz.nimm('(?:für |in |während |über |den rest )*(?:der |die |den |meine |meinen )?(?:ganzen |ganze |restlichen |kompletten |gesamten |nächsten )?(\\p{L}*)ferien(?:zeit|tage|tagen)?'))) {
    const tage = ferienTage(heute, m[1]); const von = satz.hat(`ab (?:übermorgen|morgen|${TAG}|dem \\d|\\d+\\.)`) ? nimmEinenTag(satz, heute) : null;
    if (tage) return { tage: von ? tage.filter((d) => d >= von) : tage, jede: null, ferien: true };
  }
  if ((m = satz.nimm('(heute|morgen) und (morgen|übermorgen)'))) return { tage: [tagVerschieben(heute, /heute/i.test(m[1]) ? 0 : 1), tagVerschieben(heute, /über/i.test(m[2]) ? 2 : 1)], jede: null };
  // Spannen
  if ((m = satz.nimm(`(?:vom|von dem|zwischen dem) ${DATUM} (?:bis|und) (?:zum |dem )?${DATUM}`))) {
    const ende = ausTreffer(heute, m, 6); const start = m[2] || m[4] ? ausTreffer(heute, m, 1) : ende && datum(heute, Number(m[1]), Number(ende.slice(5, 7)), Number(ende.slice(0, 4)));
    if (start && ende && start <= ende) return { tage: spanneTage(start, ende), jede: null };
  }
  if ((m = satz.nimm(`(?:von )?(${TAG}) bis (?:einschließlich |zum )?(${TAG})`))) { const a = naechster(heute, TAGE[m[1].toLowerCase()], true); return { tage: spanneTage(a, naechster(a, TAGE[m[2].toLowerCase()])), jede: null }; }
  if (satz.nimm('(?:für )?(?:die |den rest )?(?:nächste|kommende) (?:ganze )?woche(?! (?:am |de[nr] )?' + TAG + ')')) { const a = tagVerschieben(montagDerWoche(heute), 7); return { tage: spanneTage(a, tagVerschieben(a, 6)), jede: null }; }
  if (satz.nimm('(?:für )?(?:diese|die ganze|die restliche) woche|(?:den )?rest der woche')) return { tage: spanneTage(heute, tagVerschieben(montagDerWoche(heute), 6)), jede: null };
  if (satz.nimm('(?:für |am |übers |über das |dieses |das )*(?:ganze |nächste |kommende )?wochenende')) { const so = tagVerschieben(montagDerWoche(heute), 6); return { tage: [tagVerschieben(so, -1), so].filter((d) => d >= heute), jede: null }; }
  m = satz.nimm('(?:für )?(?:die )?(?:nächsten|kommenden) (\\d+) (tage|wochen)|(?<!in )(?:für )?(\\d+) (tage|wochen)(?: lang)?(?! (?:später|früher))');
  const lang = m ? Number(m[1] ?? m[3]) * (/woche/i.test(m[2] ?? m[4]) ? 7 : 1) : null;
  const bis = lang ? null : satz.nimm(`(?:ab heute |von heute |von jetzt )?bis (?:zum |nächsten |kommenden |einschließlich )*(?:(${TAG})|${DATUM})(?! ?uhr)`);
  const ersterTag = nimmEinenTag(satz, heute);
  if (lang) { const a = ersterTag ?? heute; return { tage: spanneTage(a, tagVerschieben(a, Math.min(60, lang) - 1)), jede: null }; }
  if (bis) { const a = ersterTag ?? heute; const z = bis[1] ? naechster(a, TAGE[bis[1].toLowerCase()]) : ausTreffer(a, bis, 2); if (z && z >= a) return { tage: spanneTage(a, z), jede: null }; }
  if (!ersterTag) return null;
  // "am Montag und Mittwoch"
  const tage = [ersterTag];
  while ((m = satz.nimm(`(?:,|und) (?:auch )?(?:am |den )?(?:(${TAG})|übermorgen|morgen(?! früh))`))) tage.push(m[1] ? naechster(heute, TAGE[m[1].toLowerCase()]) : tagVerschieben(heute, /über/i.test(m[0]) ? 2 : 1));
  return { tage: [...new Set(tage)].sort(), jede: null };
}

// ---------------------------------------------------------------------------
// Ausgeben
// ---------------------------------------------------------------------------

const LANG = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
const KURZ = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long' });
const NAMEN = { mo: 'Montag', di: 'Dienstag', mi: 'Mittwoch', do: 'Donnerstag', fr: 'Freitag', sa: 'Samstag', so: 'Sonntag' };

export const tagText = (iso, heute) => ({ [heute]: 'heute', [tagVerschieben(heute, 1)]: 'morgen', [tagVerschieben(heute, -1)]: 'gestern' }[iso] ?? `am ${LANG.format(ausIso(iso))}`);
/** "heute", "vom 1. bis 6. Januar", "jeden Montag und Mittwoch" */
export function wannText({ tage, jede, ab }, heute) {
  if (jede && ab && ab > heute) return `ab ${tagText(ab, heute).replace(/^am /, '')} ${wannText({ jede }, heute)}`;
  if (jede) {
    if (jede.length === 7) return 'jeden Tag';
    if (jede.join() === 'mo,di,mi,do,fr') return 'von Montag bis Freitag';
    const n = jede.map((t) => NAMEN[t]); return `jeden ${n.length > 1 ? `${n.slice(0, -1).join(', ')} und ${n.at(-1)}` : n[0]}`;
  }
  if (tage.length === 1) return tagText(tage[0], heute);
  const [a, z] = [tage[0], tage.at(-1)];
  if (tage.length === 2) return `${tagText(a, heute)} und ${tagText(z, heute)}`;
  const ende = KURZ.format(ausIso(z));
  return a === heute ? `ab heute bis ${ende}` : `vom ${a.slice(0, 7) === z.slice(0, 7) ? `${Number(a.slice(8))}.` : KURZ.format(ausIso(a))} bis ${ende}`;
}
export const uhrText = (min) => zuText(min);

// ---------------------------------------------------------------------------
// Aehnliche Woerter: "Klavier Unterricht" ist "Klavierunterricht"
// ---------------------------------------------------------------------------

const einfach = (t) => String(t ?? '').toLowerCase().replace(/ß/g, 'ss').replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/[^a-z0-9]/g, '');
function abstand(a, b) {
  let vor = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) { const neu = [i]; for (let j = 1; j <= b.length; j += 1) neu[j] = Math.min(vor[j] + 1, neu[j - 1] + 1, vor[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); vor = neu; }
  return vor[b.length];
}
const FUELL = new Set(['und', 'mit', 'fur', 'die', 'der', 'das', 'den', 'zum', 'zur', 'von', 'vom', 'auf', 'aus', 'ein', 'eine', 'mein', 'meine', 'meinen', 'bett', 'weg', 'nach', 'machen', 'gehen', 'heute', 'morgen', 'ca', 'am', 'im']);

/** 0 bis 1: Wie sehr steckt dieser Name in dem Text? */
export function naehe(name, text) {
  const [n, t] = [einfach(name), einfach(text)];
  if (!n || !t) return 0;
  if (n === t) return 1;
  if (n.length > 3 && t.includes(n)) return 0.95;
  if (t.length > 3 && n.includes(t)) return 0.6 + 0.3 * (t.length / n.length);
  const worte = (x) => String(x).split(/[^\p{L}\d]+/u).map(einfach).filter((w) => w.length > 2 && !FUELL.has(w));
  const [wn, wt] = [worte(name), worte(text)];
  if (!wn.length || !wt.length) return 0;
  const passt = (w) => Math.max(...wt.map((x) => (x === w ? 1 : w.length > 4 && x.length > 4 && (x.startsWith(w.slice(0, -1)) || w.startsWith(x.slice(0, -1))) ? 0.9 : Math.min(w.length, x.length) > 3 && (x.includes(w) || w.includes(x)) ? 0.75 : Math.min(w.length, x.length) > 4 && abstand(w, x) <= 1 + Math.floor(w.length / 8) ? 0.8 : 0)));
  const summe = wn.reduce((s, w) => s + passt(w), 0) / wn.length;
  return summe * 0.93;
}

/** Der beste Treffer in einer Liste. name darf mehrere Namen liefern. @returns {{eintrag:any, wert:number}|null} */
export function finde(liste, text, name = (x) => x, ab = 0.55) {
  let bester = null;
  for (const e of liste) { const w = Math.max(...[].concat(name(e)).map((n) => naehe(n, text))); if (w >= ab && (!bester || w > bester.wert + 1e-9)) bester = { eintrag: e, wert: w }; }
  return bester;
}

// ---------------------------------------------------------------------------
// Was uebrig bleibt, wird ein Titel
// ---------------------------------------------------------------------------

/** "lerne ich Mathe" -> "Mathe lernen" */
const VERBEN = { lerne: 'lernen', lern: 'lernen', lese: 'lesen', les: 'lesen', treffe: 'treffen', treff: 'treffen', spiele: 'spielen', spiel: 'spielen', schwimme: 'schwimmen', jogge: 'joggen', laufe: 'laufen', lauf: 'laufen', koche: 'kochen', esse: 'essen', schaue: 'schauen', schau: 'schauen', gucke: 'gucken', guck: 'gucken', 'übe': 'üben', zocke: 'zocken', trainiere: 'trainieren', putze: 'putzen', kaufe: 'kaufen', telefoniere: 'telefonieren', arbeite: 'arbeiten', besuche: 'besuchen', bastle: 'basteln', baue: 'bauen', schreibe: 'schreiben', zeichne: 'zeichnen', male: 'malen', meditiere: 'meditieren', chille: 'chillen', backe: 'backen', singe: 'singen', tanze: 'tanzen', programmiere: 'programmieren', wasche: 'waschen', fahre: 'fahren', fahr: 'fahren', dusche: 'duschen', 'frühstücke': 'frühstücken', dehne: 'dehnen', 'räume': 'räumen', 'räum': 'räumen' };
const KANN = '(?:will|wollen|möchte|möchten|muss|müssen|soll|sollte|sollen|werde|werden|würde|kann|darf|habe|hab|haben|gehe|geh|gehen|mache|mach|machen|bin|hätte|wollte|brauche?|tue)';
const FLICK = '(?:bitte|mal|noch|auch|dann|danach|anschließend|also|ja|halt|eigentlich|gern|gerne|jetzt|einfach|so|doch|vielleicht|wieder|irgendwie|irgendwann|unbedingt|später|zuerst|erst|als erstes|als nächstes|nochmal|sozusagen|ähm|äh|quasi|außerdem|dafür|stattdessen|direkt|nur|immer|jeweils)';
const BEFEHL = '(?:trage?|schreibe?|setze?|packe?|füge?|plane?|lege?|nimm|mache?|baue?|gib|tu|stelle?|erstelle?|notiere?|merke?|ergänze?|ändere?|speichere?|schiebe?)';

export function titelAus(rest) {
  let t = ` ${rest.replace(/[.!?;:]+/g, ' ').replace(/ ,|, /g, ' ').replace(/\s+/g, ' ').trim()} `;
  const weg = (muster, global = false) => { t = ` ${t.replace(W(muster, global ? 'g' : ''), ' ').replace(/\s+/g, ' ').trim()} `; };
  t = t.replace(/(?<![\p{L}])(zu|bei|mit) (?:meine[rmn]|eine[rm]|de[rmn]) (?=\p{Lu})/gu, '$1 ');
  t = t.replace(/(?<=^ |vornehmen |vorgenommen )((?:\d+ \S+ )?)zu (?=\p{Ll}+n )/u, '$1');
  weg('(?:kannst|könntest|würdest) du'); weg('(?:mir |uns )?vor(?:ge)?nehmen|(?:mir )?vorgenommen'); weg('ich (?:will|möchte|hätte gern),? dass du');
  weg(`(?:in|auf|zu|aus) (?:meine[nmr]?|de[nmr]|die) (?:heutigen |morgigen |normalen |regulären )?(?:tages|wochen)?(?:plan|kalender|liste|ablauf)(?: rein)?`, true); weg('(?:im|am) (?:kalender|plan|tagesplan)|ins? kalender', true);
  weg(FLICK, true);
  weg('hinzu ?füg\\p{L}*|(?:ein|rein) ?(?:trägst|setzt|packst|machst|planst|schreibst|tust)', true);
  weg('(?:füg|trag|träg|setz|pack|schreib|plan|leg|nimm|mach|bau|stell)(?:e|st|t)? (?:(?:du|mir|uns|da|dort|bitte|das|es|noch) ?)+|(?:füge?|fügst|trägst|packst|setzt) ');
  weg(`(?:ich|wir) (?:${FLICK} )*${KANN}|${KANN} (?:${FLICK} )*(?:ich|wir)`); weg(`^ ?${BEFEHL}(?: (?:mir|uns|da|dort|das|es|bitte|mal|noch|auch))*`);
  t = ` ${t.trim().replace(new RegExp(`^${BEFEHL}(?![\\p{L}])(?: (?:mir|uns|da|dort|das|bitte|mal|noch|auch)(?![\\p{L}]))*`, 'iu'), '').trim()} `;
  // Taetigkeitswort nach hinten: "treffe Freunde" -> "Freunde treffen"
  let verb = ''; t = t.replace(/^ (\p{Ll}+en) wir (.+) $/u, ' $2 $1 ');
  const m = new RegExp(`(?<![\\p{L}])(?:(?:ich|wir) )?(${Object.keys(VERBEN).join('|')})(?![\\p{L}])(?: (?:ich|wir|mich|uns)(?![\\p{L}]))?`, 'u').exec(t.replace(/^ (\p{L})/u, (x) => x.toLowerCase()));
  if (m) { verb = VERBEN[m[1]]; t = ` ${`${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim()} `; if (/^räum/.test(m[1]) && W('auf').test(t)) { verb = 'aufräumen'; weg('auf'); } }
  for (let i = 0; i < 8; i += 1) {
    const davor = t;
    t = ` ${t.trim().replace(/^(?:,|und|uhr|(?:füg|trag|setz|pack|leg)e?|hinzu(?:fügen)?|dazu|du|soll(?:te|en)?|kommt|steht|dass|ob|daran|an(?! (?:mein|der|dem|einem|unser))|jeden?s?|vornehmen|(?:ein|auf)tragen|eintrag|notieren|aufschreiben|reinschreiben|ich|wir|mir|mich|uns|da|es|zum|zur|ins|in die|in den|in das|in der|auf den|auf die|aufs|beim|bei der|am|im|in|den|die|das|der|dem|ein|eine|einen|einem|einer|etwas|mein|meine|meinen|meinem|um|für|von|bis|neue[nrs]?|termine?|block|eintrag|aufgabe|training namens|sind|ist|lautet|heißt|so was wie|was|auf(?= \d)|nach|statt|zu(?! (?:hause|\p{L}+$))|hab|habe|gehe|geh|mache|mach|will|muss|möchte)(?![\p{L}])\s*/iu, '')
      .replace(/(?:^|\s)(?:,|und|ein|rein|an|hinzu|dazu|hinein|drin|stehen|kommt|kommen|eintragen|reintragen|einplanen|planen|eintrag|hinzufügen|anlegen|machen|gehen|haben|habe|hab|hätte|stattfindet|statt|wird|werden|ist|sind|sein|tun|vor|muss|will|möchte|soll|kann|mit|um|am|für|ab|bis|auf|zu|dass|ich|wir|da|dabei|findet|finden|von|zur|zum|im|in)$/iu, '').trim()} `;
    if (t === davor) break;
  }
  const fertig = `${t.trim().replace(/^zu (?=\p{Ll}+n$)/u, '')}${verb ? ` ${verb}` : ''}`.trim()
    .replace(/(?<![\p{L}])(ab|an|auf|aus|ein|zurück|mit|vor|weg)zu(\p{L}{4,}n)(?![\p{L}])/giu, '$1$2').replace(/ zu (\p{Ll}+en)$/u, ' $1')
    .replace(/^mit (.+?) (?:ins?|in den|in die|zum|zur|im|auf den|auf die|aufs) (\p{Lu}.*)$/iu, '$2 mit $1').replace(/^mit (.+) treffen$/iu, 'Treffen mit $1');
  return fertig ? fertig[0].toUpperCase() + fertig.slice(1) : '';
}
