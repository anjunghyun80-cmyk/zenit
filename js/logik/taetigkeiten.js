// Was man so macht: wie lange es meistens dauert, wann es gut passt und wohin damit im
// Tagesplan. So muss niemand eine Uhrzeit sagen. Dazu der Plan fuer Ferientage.

import { neuerBlock, neueId, schaffePlatz, sortiereBloecke, mitLuecken, PLAN_ENDE_MIN } from './plan.js';
import { holeTagesplan } from './snapshot.js';
import { wechsleSchule } from './freieTage.js';
import { merkePlanAenderung } from './zustand.js';
import { blockStart, blockEnde, zuRohText, wochentagVonIso } from './zeit.js';

/** [Woran man es erkennt, Kategorie, Minuten, fruehestens, spaetestens zu Ende, abhakbar, nur dann]. Der erste Treffer zaehlt.
 *  nur dann: geht wirklich nur zu dieser Tageszeit (Kino), dann rueckt eher etwas anderes zur Seite. */
const ARTEN = [
  [/frühstück/i, 'essen', 20, 360, 720, true, true], [/mittag(?:essen)?|lunch/i, 'essen', 30, 690, 900, true], [/abendessen|abendbrot|dinner/i, 'essen', 40, 1050, 1230, true, true], [/restaurant|brunch|essen gehen|eis ?essen|café|cafe/i, 'essen', 90, 690, 1290, false, true], [/kochen|backen/i, 'essen', 60, 660, 1230, true], [/(?<!\p{L})essen(?!\p{L})/iu, 'essen', 60, 690, 1260, false, true],
  [/kino|konzert|theater|party|feier|disco/i, 'frei', 150, 960, 1350, false, true], [/film|serie|netflix|fernseh|youtube/i, 'frei', 120, 1080, 1350, false, true],
  [/hausaufgabe|hausi|lernen|mathe|deutsch|englisch|latein|französisch|physik|chemie|bio(?:logie)?|geschichte|vokabel|referat|präsentation|schulaufgabe|klassenarbeit|klausur/i, 'schule', 60, 540, 1200, true], [/lesen|buch/i, 'schule', 30, 540, 1290, true],
  [/schwimm|freibad|hallenbad/i, 'sport', 90, 600, 1200, true], [/fu(?:ß|ss)ball|basketball|handball|volleyball|tennis|tischtennis|federball|klettern|bouldern|skaten|ski|eislauf/i, 'sport', 90, 600, 1230, true], [/jogg|laufen|lauftraining|rennen/i, 'sport', 40, 480, 1230, true],
  [/training|workout|gym|fitness|kraft|sport|boxen|karate|judo|yoga|dehnen|liegestütz|trainieren|fahrrad|rad ?fahren|radtour/i, 'sport', 60, 480, 1260, true], [/spazier|wandern/i, 'sport', 45, 540, 1260, true],
  [/zahnarzt|arzt|ärztin|friseur|impf|behörde|bürgeramt|bank|post|tierarzt/i, 'weg', 60, 540, 1080, true], [/einkauf|shoppen|stadt|supermarkt|besorg/i, 'weg', 75, 600, 1170, true], [/fahrt|hinfahren|abholen|bahnhof|flughafen/i, 'weg', 45, 480, 1260, false],
  [/klavier|geige|gitarre|schlagzeug|flöte|musik|instrument|chor|probe|(?<!\p{L})üben/iu, 'kurs', 60, 600, 1200, true], [/unterricht|nachhilfe|kurs|verein|ag\b/i, 'kurs', 60, 780, 1200, true],
  [/aufräum|putz|staubsaug|wäsche|zimmer|haushalt|müll|abwasch|spülmaschine|bügeln|packen/i, 'routine', 40, 540, 1230, true], [/dusch|baden|zähne|bett machen|fertig machen/i, 'routine', 20, 360, 1290, true], [/meditier|tagebuch/i, 'routine', 15, 360, 1320, true],
  [/freund|kumpel|treffen|besuch|oma|opa|familie|cousin|chill|abhäng/i, 'frei', 180, 780, 1260, false, true], [/zock|gaming|spielen|playstation|ps5|minecraft|fortnite|switch|computer/i, 'frei', 90, 840, 1290, false],
  [/mittagsschlaf|nickerchen|ausruhen|pause|entspannen/i, 'frei', 30, 720, 1200, false], [/programmier|projekt|video|schneiden|zeichnen|malen|basteln|bauen|schreiben|arbeiten|skill/i, 'schule', 90, 600, 1260, true],
];

/** @returns {{kategorie:string, dauer:number, von:number, bis:number, abhakbar:boolean, eng:boolean, bekannt:boolean}} */
export function taetigkeit(titel) {
  const a = ARTEN.find(([muster]) => muster.test(titel));
  return a ? { kategorie: a[1], dauer: a[2], von: a[3], bis: a[4], abhakbar: a[5], eng: Boolean(a[6]), bekannt: true } : { kategorie: 'frei', dauer: 60, von: 600, bis: 1260, abhakbar: true, eng: false, bekannt: false };
}
export const istAbends = (titel) => /kino|party|konzert|film|serie|abend|dinner|disco|theater|ins bett|schlafen/i.test(titel);

// ---------------------------------------------------------------------------
// Ein freier Platz
// ---------------------------------------------------------------------------

/** Diese Bloecke sind nur Fuellung: Dort darf etwas hinein. */
const istFrei = (b) => b.luecke || (b.kategorie === 'frei' && /^(frei|freizeit|freier tag|skill|ausruhen|chillen)|freizeit/i.test(b.titel));
const auf5 = (m) => Math.ceil(m / 5) * 5;

/** Zusammenhaengende freie Zeiten [[von, bis]] */
export function freieZeiten(bloecke) {
  const r = [];
  for (const b of mitLuecken(bloecke, 5)) {
    if (!istFrei(b)) continue;
    if (r.length && r.at(-1)[1] >= blockStart(b)) r.at(-1)[1] = Math.max(r.at(-1)[1], blockEnde(b)); else r.push([blockStart(b), blockEnde(b)]);
  }
  if (!bloecke.length) r.push([540, 1260]);
  return r;
}

/** Wie ungern eine Minute davon wegfaellt. */
const WERT = { weg: 0.3, routine: 1, sport: 1, essen: 3, kurs: 2, frei: 3, schule: 6, schlaf: 8 };
/** Der Platz, an dem am wenigsten Wichtiges weichen muss. */
function verdraenge(bloecke, dauer, von, bis) {
  let bester = null;
  for (let s = auf5(von); s + dauer <= bis; s += 5) {
    const preis = bloecke.reduce((p, b) => p + (istFrei(b) ? 0 : Math.max(0, Math.min(blockEnde(b), s + dauer) - Math.max(blockStart(b), s)) * (/bett/i.test(b.titel) && blockStart(b) >= 1140 ? 2.5 : WERT[b.kategorie] ?? 1)), 0);
    if (!bester || preis < bester.preis - 0.01) bester = { preis, start: s };
  }
  return bester && bester.preis <= dauer * 2.4 ? { start: bester.start, ende: bester.start + dauer, gekuerzt: false } : null;
}

/**
 * Sucht einen Platz: erst dort, wo es gut passt, dann irgendwo am Tag, zuletzt weicht etwas anderes.
 * @param {{von:number, bis:number, ab?:number, eng?:boolean}} o  ab: nicht vor dieser Minute (jetzt, oder nach
 *   etwas anderem). eng: nur zwischen von und bis, dafuer darf gleich etwas weichen ("heute Abend", Kino)
 * @returns {{start:number, ende:number, gekuerzt:boolean}|null}
 */
export function findePlatz(bloecke, dauer, { von, bis, ab = 0, eng = false }) {
  const frei = freieZeiten(bloecke);
  const suche = (a, z, lang) => { for (const [s, e] of frei) { const start = auf5(Math.max(s, a, ab)); if (Math.min(e, z) - start >= lang) return start; } return null; };
  const start = suche(von, bis, dauer) ?? (eng ? null : suche(480, 1320, dauer));
  if (start !== null) return { start, ende: start + dauer, gekuerzt: false };
  const statt = verdraenge(bloecke, dauer, Math.max(von, ab), eng ? Math.max(bis, von + dauer) : bis);
  if (statt) return statt;
  const groesste = frei.map(([s, e]) => [auf5(Math.max(s, ab, 480)), Math.min(e, 1320)]).filter(([s, e]) => e - s >= Math.max(15, dauer / 2)).sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0];
  return groesste ? { start: groesste[0], ende: Math.min(groesste[1], groesste[0] + dauer), gekuerzt: groesste[1] - groesste[0] < dauer } : null;
}

// ---------------------------------------------------------------------------
// Aendern
// ---------------------------------------------------------------------------

/** Aendert nur diesen einen Tag, der Wochenplan bleibt. */
export const aendereTag = (zustand, iso, fn) => ({ ...zustand, snapshots: { ...(zustand.snapshots ?? {}), [iso]: sortiereBloecke(fn(holeTagesplan(zustand, iso).map((b) => ({ ...b })))) } });

/** Aendert jeden solchen Wochentag, auch schon geoeffnete Tage ab heute. */
export function aendereWoche(zustand, heute, tag, fn) {
  const snapshots = { ...(zustand.snapshots ?? {}) };
  for (const d of Object.keys(snapshots)) if (d >= heute && wochentagVonIso(d) === tag) snapshots[d] = sortiereBloecke(fn(snapshots[d].map((b) => ({ ...b }))));
  return merkePlanAenderung({ ...zustand, plan: { ...zustand.plan, [tag]: sortiereBloecke(fn((zustand.plan[tag] ?? []).map((b) => ({ ...b })))) }, snapshots });
}

/** Ein neuer Block; was dort steht, macht Platz. */
export const setzeEin = (bloecke, block) => ohneLeereWege(bloecke, ohneStummel(bloecke, [...schaffePlatz(bloecke.filter((b) => b.id !== block.id), block), block]));

/** Bleibt von Kurs oder Sport weniger als die Haelfte uebrig, faellt er ganz aus. */
function ohneStummel(vorher, nachher) {
  const lang = new Map(vorher.filter((b) => ['kurs', 'sport'].includes(b.kategorie)).map((b) => [b.id, blockEnde(b) - blockStart(b)]));
  return nachher.filter((b) => { const ganz = lang.get(b.id) ?? lang.get(b.id.replace(/-2+$/, '')); return !ganz || blockEnde(b) - blockStart(b) >= ganz / 2; });
}

/** Faellt ein Kurs weg, braucht es auch Hin- und Rueckweg nicht mehr. */
export function ohneLeereWege(vorher, nachher) {
  const da = new Set(nachher.map((b) => b.id));
  const weg = vorher.filter((b) => b.kategorie === 'kurs' && !da.has(b.id));
  return nachher.filter((b) => b.kategorie !== 'weg' || !weg.some((k) => blockEnde(b) === blockStart(k) || blockStart(b) === blockEnde(k)));
}
export function baueBlock({ titel, start, ende, id = neueId(), ...mehr }) {
  const art = taetigkeit(titel);
  return neuerBlock({ id, titel, start: zuRohText(start), ende: zuRohText(ende), kategorie: art.kategorie, abhakbar: art.abhakbar, ...mehr });
}

// ---------------------------------------------------------------------------
// Schlafen und Ferien
// ---------------------------------------------------------------------------

const istSchlaf = (b) => b.kategorie === 'schlaf';
const istBettzeit = (b) => blockStart(b) >= 1140 && (istSchlaf(b) || /bett/i.test(b.titel));

/** Ausschlafen: Die Morgenroutine rueckt als Ganzes nach hinten. */
export function schlafeBis(bloecke, um) {
  const alle = sortiereBloecke(bloecke);
  const frueh = [];
  for (const b of alle) { if (blockStart(b) >= 720 || (frueh.length && blockStart(b) > blockEnde(frueh.at(-1)) + 5) || ['weg', 'kurs', 'schule'].includes(b.kategorie) && !/ziel/i.test(b.titel)) break; frueh.push(b); }
  const routine = frueh.filter((b) => !istSchlaf(b));
  const schlaf = frueh.find(istSchlaf);
  let rest = alle.filter((b) => !frueh.includes(b));
  const um5 = Math.min(780, Math.max(300, um));
  const erster = routine.length ? blockStart(routine[0]) : um5;
  const neu = routine.map((b) => ({ ...b, start: zuRohText(blockStart(b) - erster + um5), ende: zuRohText(blockEnde(b) - erster + um5) }));
  if (um5 > 300) neu.unshift({ ...(schlaf ?? neuerBlock({ titel: 'Ausschlafen', kategorie: 'schlaf', abhakbar: false })), start: '05:00', ende: zuRohText(um5) });
  const schule = rest.find((b) => blockStart(b) < 720 && b.kategorie === 'schule' && /schule/i.test(b.titel)); // die Schule wartet nicht, der Weg dorthin auch nicht
  const fest = schule ? rest.filter((b) => b === schule || (b.kategorie === 'weg' && blockEnde(b) === blockStart(schule))) : [];
  for (const b of [...neu, ...fest]) rest = setzeEin(rest, b);
  return sortiereBloecke(rest);
}

/** Was morgens nach dem Aufstehen der Reihe nach dran ist: Bad, Fruehstueck, Morgensport. Ohne den Schlaf davor. */
export function morgenroutine(bloecke) {
  const r = [];
  for (const b of sortiereBloecke(bloecke)) {
    if (istSchlaf(b) && !r.length) continue;
    if (blockStart(b) >= 780 || (r.length && blockStart(b) > blockEnde(r.at(-1)) + 5) || !(['routine', 'essen', 'sport'].includes(b.kategorie) || /ziel/i.test(b.titel))) break;
    r.push(b);
  }
  return r;
}

/**
 * "Den Rest weg": Uebrig bleiben die Morgenroutine, das Schlafen und was in behalte steht.
 * @param {{ab?:number, behalte?:(b:object)=>boolean, routine?:boolean, essen?:boolean}} o  ab: was davor liegt, ist schon vorbei
 */
export function raeumeRest(bloecke, { ab = 0, behalte = () => false, routine = true, essen = false } = {}) {
  const frueh = new Set(routine ? morgenroutine(bloecke).map((b) => b.id) : []);
  return bloecke.filter((b) => blockStart(b) < ab || istSchlaf(b) || istBettzeit(b) || frueh.has(b.id) || behalte(b) || (essen && b.kategorie === 'essen'));
}

/** "Alles eine Stunde spaeter": Alles rueckt, auch das Zubettgehen. Die Schule wartet nicht. ohne: bleibt, wo es ist. */
export function verschiebeAlles(bloecke, um, { ab = 0, ohne = () => false } = {}) {
  const alle = sortiereBloecke(bloecke); const schule = (b) => b.kategorie === 'schule' && /schule/i.test(b.titel);
  const fest = alle.filter((b) => blockStart(b) < ab || ohne(b) || (istSchlaf(b) && blockStart(b) < 720)); const rueckt = alle.filter((b) => !fest.includes(b) && !schule(b));
  let r = fest;
  for (const b of rueckt) {
    const von = Math.max(300, blockStart(b) + um); const bis = istSchlaf(b) ? PLAN_ENDE_MIN : Math.min(PLAN_ENDE_MIN, blockEnde(b) + um);
    if (bis - von >= 5) r = setzeEin(r, { ...b, start: zuRohText(von), ende: zuRohText(bis) });
  }
  for (const b of alle.filter((x) => schule(x) && !fest.includes(x))) r = setzeEin(r, b);
  r = sortiereBloecke(r); const erster = r[0];
  return um > 0 && ab <= 300 && erster && blockStart(erster) > 300 && blockStart(alle[0]) === 300 && !istSchlaf(erster) ? [neuerBlock({ titel: 'Ausschlafen', kategorie: 'schlaf', abhakbar: false, start: '05:00', ende: erster.start }), ...r] : r;
}

/** Ins Bett um: Bettfertig machen davor, Schlafen danach. */
export function insBettUm(bloecke, um) {
  const alle = sortiereBloecke(bloecke);
  const schlaf = alle.find((b) => istSchlaf(b) && blockStart(b) >= 1140) ?? neuerBlock({ titel: 'Schlafen', kategorie: 'schlaf', start: '21:00', ende: '29:00', abhakbar: false });
  const fertig = alle.find((b) => /bett/i.test(b.titel) && blockStart(b) >= 1140 && !istSchlaf(b));
  const lang = fertig ? blockEnde(fertig) - blockStart(fertig) : 0;
  let rest = alle.filter((b) => b !== schlaf && b !== fertig);
  if (fertig) rest = setzeEin(rest, { ...fertig, start: zuRohText(um - lang), ende: zuRohText(um) });
  return sortiereBloecke(setzeEin(rest, { ...schlaf, start: zuRohText(um), ende: '29:00' }));
}

/** Etwas geht bis in die Bettzeit: Dann rueckt das Zubettgehen nach hinten, statt wegzufallen. @returns {{bloecke:Array, schlafen:number|null}} */
export function setzeAbendsEin(bloecke, block) {
  const [s, e] = [blockStart(block), blockEnde(block)];
  const schlaf = bloecke.find((b) => istSchlaf(b) && blockStart(b) >= 1140); const fertig = bloecke.find((b) => /bett/i.test(b.titel) && blockStart(b) >= 1140 && !istSchlaf(b));
  const ab = Math.min(...[schlaf, fertig].filter(Boolean).map(blockStart));
  if (!schlaf || block.kategorie === 'schlaf' || s < 1020 || s >= 1500 || e <= ab || e > 1560) return { bloecke: setzeEin(bloecke, block), schlafen: null };
  const um = Math.max(blockStart(schlaf), e + (fertig ? blockEnde(fertig) - blockStart(fertig) : 0));
  return { bloecke: sortiereBloecke(setzeEin(insBettUm(bloecke, um), block)), schlafen: um > blockStart(schlaf) ? um : null };
}

/** Ein Ferientag aus dem normalen Tag: ohne Schule, spaeter aufstehen, frueher Mittag, eine Stunde laenger wach. */
export function ferienTag(zustand, iso, { wecken = 540 } = {}) {
  const ohne = wechsleSchule(zustand, iso, false);
  return aendereTag(ohne, iso, (bloecke) => {
    if (['sa', 'so'].includes(wochentagVonIso(iso))) return bloecke;
    let tag = schlafeBis(bloecke, wecken);
    const mittag = tag.find((b) => b.kategorie === 'essen' && blockStart(b) >= 780 && blockStart(b) < 930);
    if (mittag && freieZeiten(tag).some(([s, e]) => s <= 780 && e >= 780 + blockEnde(mittag) - blockStart(mittag))) tag = setzeEin(tag.filter((b) => b !== mittag), { ...mittag, start: '13:00', ende: zuRohText(780 + blockEnde(mittag) - blockStart(mittag)) });
    const schlaf = tag.find((b) => istSchlaf(b) && blockStart(b) >= 1140);
    return schlaf && blockStart(schlaf) <= 1290 ? insBettUm(tag, blockStart(schlaf) + 60) : tag;
  });
}

/** Raeumt nur einen Teil des Tages frei. Essen bleibt. */
export const raeumeZeit = (bloecke, von, bis) => bloecke.filter((b) => blockStart(b) < von || blockStart(b) >= bis || ['essen', 'schlaf'].includes(b.kategorie));

/** Raeumt den Tag fuer etwas anderes frei: Essen, Bad und Schlafen bleiben. ab: erst ab dieser Minute. */
export const raeumeFrei = (bloecke, ab = 0) => bloecke.filter((b) => blockStart(b) < ab || ['essen', 'schlaf'].includes(b.kategorie) || istBettzeit(b) || (b.kategorie === 'routine' && blockStart(b) < 780));
