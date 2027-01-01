// Deutsch verstehen, zweiter Teil: Wer frei spricht, sagt dasselbe auf viele Arten und ohne
// Punkt und Komma. Hier wird daraus einheitlicher Text ("zeitversetzt" ist "spaeter", "alles
// andere" ist "Rest", "ich wache um 6 auf" ist "um 6 aufstehen") und dann ein Satz nach dem
// anderen. Reine Funktionen.

import { W, glaette, Satz, nimmTage, titelAus, uhrStellen } from './sprache.js';

const D = '(\\d+(?:,\\d+)? ?(?:stunden?|std|minuten?|min)(?: (?:und )?\\d+ ?(?:minuten?|min))?)';
const ERSETZE = [
  // Was die Spracherkennung manchmal auseinanderschreibt
  ['morgens?[ -]routinen?|morgendliche[nr]? routine|routine (?:am morgen|morgens)|morgenroutinen|morgen(?:programm|ablauf)', 'Morgenroutine'],
  ['tages[ -]ziel(e|en|s)?', 'Tagesziel$1'], ['tägliche[nsr]? (?:tages)?ziel(e|en|s)?', 'Tagesziel$1 jeden Tag'], ['ferien[ -]plan', 'Ferienplan'],
  ['alles,? was ich (?:immer |normal(?:erweise)? |sonst )*(?:morgens|am morgen|in der früh|früh)(?: immer| so| normal(?:erweise)?| sonst)* (?:mache?|tue?)', 'Morgenroutine'],
  // Zeitraum
  ['(?:für |in |im |über |während |den |dem |der )*(?:ganzen |gesamten |kompletten )?rest (?:der|von den|meiner|von meinen) (\\p{L}*ferien)', 'in den $1'],
  ['(?:für |in |während |über )*(?:den |die |der |meine[nr]? )?(?:restlichen|übrigen|verbleibenden) (\\p{L}*ferien)', 'in den $1'],
  ['solange (?:ich |noch |wir )*ferien (?:sind|habe|haben)|solange (?:noch )?(?:die )?ferien (?:noch )?(?:sind|gehen|dauern)', 'in den Ferien'],
  ['(?:für |den |im )*rest (?:der|dieser|von der) woche|(?:in |für )*(?:der |die )?restliche[nr]? woche', 'diese Woche'],
  ['(?:für |den |im )*rest (?:des|vom|von dem) (?:heutigen )?tag(?:es)?', 'heute den Rest'],
  // Umwege: "mach es so, dass ich ..."
  ['(?:ich (?:will|möchte|hätte gerne?|wünsche mir)|und zwar|mach(?:e|en)?|sorg(?:e|en)? dafür|schau|stell(?:e)? (?:es |das )?ein)(?: bitte| mal| es| das| einfach)*(?: so)?,? dass ich', '; ich'],
  ['(?:ich (?:will|möchte|hätte gerne?)|kannst du machen),? dass du(?: bitte| mir| mal)*', ' '],
  ['oder so(?: was| ähnlich| etwas)?|und so weiter|sag ich mal|keine ahnung|weißt du|natürlich|sozusagen|quasi|einfach|irgendwie', ' '],
  // Aufstehen
  ['auf ?(?:wach|steh)(?:e|en|t|st)?|aufgewacht|aufzu(?:wachen|stehen)|wach (?:werden|sein|werde|bin)|geweckt werden|aufgeweckt(?: werden)?|aus dem bett(?: kommen| gehen)?', 'aufstehen'],
  ['(?:wache|wach|wachen|stehe|steh|stehen)((?: (?:\\d+\\.|[^ .,;]+)){1,12}?) auf', '$1 aufstehen'],
  // Verschieben
  [`(?:um |etwa |so )*${D} (?:(?:zeit(?:lich)? ?)?(?:versetzt|verzögert|verschoben)|nach hinten(?: (?:verschoben|verschieben|schieben|gerückt|rücken|versetzt|versetzen))?)`, '$1 später'],
  [`(?:zeit(?:lich)? ?)?(?:versetzt|verzögert|verschoben)(?: machen)? (?:um |auf )?${D}(?! (?:später|früher|nach))`, '$1 später'],
  [`(?:um |etwa )*${D} (?:nach vorne?(?: (?:verschoben|verschieben|schieben|ziehen))?|vorgezogen|vorziehen)`, '$1 früher'],
  [`um ${D} verschieb(?:en|t)`, '$1 später'],
  [`((?:verschieb|schieb|rück)\\p{L}*(?: \\S+){0,7}?) um ${D}(?! (?:später|früher|nach|kürzer|länger))`, '$1 $2 später'],
  ['zeit(?:lich)? ?versetzt(?: (?:machen|gemacht|stattfinden))?', ' '],
  // Der Rest. Soll er bleiben, ist dafuer nichts zu tun.
  ['(?:und |aber )*(?:lass|lasse|lassen|behalt|behalte)(?: bitte| auch)*((?: heute| morgen| in den \\p{L}*ferien)?)(?: auch)? (?:alles andere|alles übrige|de[nr] rest|das andere|alles)(?: (?:bitte|so|gleich|normal|wie|er|es|ist|immer|sonst|drin|stehen))*,?(?: aber| nur| und)?', '$1 '],
  ['(?:und |aber )*(?:alles andere|alles übrige|de[nr] rest|das andere)(?: (?:soll|kann|darf|bitte|auch|so|gleich|normal|wie|er|es|ist|immer|dann|sonst|drin|stehen))* (?:bleib\\p{L}*|lassen)(?: (?:so|gleich|normal|wie|er|es|ist|immer|bitte|drin))*', ' '],
  ['alles (?:was )?(?:nach|ab|hinter) (?:der |meiner )?morgenroutine(?: kommt| ist)?|alles (?:was )?danach(?: kommt)?|danach alles|(?:das |mein )?ganze[ns]? programm danach|alles (?:andere|übrige|restliche|weitere|sonstige)|alle anderen(?: (?:sachen|dinge|blöcke|termine))?|(?:(?:de[nr]|das|die|dem) )?(?:ganze[nr]? |komplette[nr]? |gesamte[nr]? )?rest|sonst alles|alles sonst|das (?:übrige|restliche|andere)|die anderen (?:sachen|dinge|blöcke)', 'Rest'],
  // "Mach das als Tagesziel" gehoert zu dem, was davor steht
  ['(?:und )?(?:mach|nimm|setz|trag|schreib|pack)(?:e|en)? (?:mir |bitte )*(?:das|es|dies)(?: bitte| mal| auch| mir| dann)* (?:als|zu|zum|zu meinem|zu einem|in meine|in die|bei den|auf die|zu meinen) (?:mein\\p{L}* |ein\\p{L}* )?((?:tages)?ziel\\p{L}*)(?: ein| rein| auf)?', 'als $1'],
  ['(?:und )?das (?:soll|sollte|ist|wäre|kommt|gehört)(?: (?:dann|auch|bitte|mir|bei|in|zu|zum|unter|als|mein\\p{L}*|den|die|ein))* ((?:tages)?ziel\\p{L}*)(?: (?:stehen|rein|sein|werden|kommen|drin))*', 'als $1'],
].map(([m, neu]) => [W(m, 'g'), neu]);

const LEER = W('und|zwar|das|alles|ganze|gilt|soll|gelten|machen|bitte|so|auch|immer|für|dann|jeweils|jetzt', 'g');

/** Vielerlei Umschreibungen werden ein Wort. Zahlen sind danach Ziffern. */
export function klarer(text) {
  let t = ` ${glaette(text)} `;
  for (const [muster, neu] of ERSETZE) t = t.replace(muster, neu).replace(/\s+/g, ' ');
  t = t.replace(/(Morgenroutine|Rest|alles)(?: (?:ist|soll|sollte|wird|geht|kommt|auch|dann|danach|halt|mit|bitte|sein|ganz|sich|verschieb\p{L}*))+ (?=\d+(?:,\d+)? ?(?:stunden?|std|minuten?|min)[^;,.]{0,16} (?:später|früher))/giu, '$1 ').replace(/^[ ;,]+|[ ;,]+$/g, '');
  // "..., und zwar fuer den Rest der Ferien": Der Zeitraum am Ende gilt fuer alles davor.
  const m = /^(.*\S)[ ,.]+(?:und zwar|und das|das alles|das ganze|und alles)((?: (?:gilt|soll|bitte|dann|so|alles|ganze))* .+)$/iu.exec(t);
  if (m) { const s = new Satz(m[2]); if (nimmTage(s, '2026-01-05') && !s.t.replace(LEER, ' ').trim()) t = `${m[2].trim()} ${m[1]}`; }
  return t;
}

/** Das ist noch kein Inhalt, sondern nur die Einleitung: "mein Plan fuer die Ferien soll so sein". */
export const VORREDE = '(?:ich (?:will|möchte|brauche|hätte gerne?) )?(?:de[nr] |mein\\p{L}* |ein(?:en)? |neue[nr]? )*(?:tages|ferien)?plan(?: (?:soll|sollte|ist|sieht|so|folgendermaßen|wie|folgt|aus|sein|aussehen|dann|lautet|wird|für|neu|machen|und|zwar))*';
const inhalt = (t) => { const s = new Satz(t); nimmTage(s, '2026-01-05'); return titelAus(s.t.replace(W(VORREDE, 'g'), ' ')).length > 2; };
const ohneBindewort = (t) => t.replace(/(?:[ ,;]+(?:und|dann|danach|anschließend))*[ ,;]*$/iu, '');

const BINDE = /(?:^|[ ,])(?:,|und dann|und danach|und|dann|danach|aber|also|dafür)(?![\p{L}])/giu;
/** "um 8 Fruehstueck um 9 lernen bis 11" sind zwei Dinge, "Fruehstueck um 8 lernen um 9" auch. */
function trenneUhren(t) {
  if (W('(?:an)?statt|nein|(?:verschieb|verleg|verschob)\\p{L}*|auf (?:um )?\\d|timer').test(t)) return [t];
  const u = uhrStellen(t);
  if (u.length < 2) return [t];
  const davor = t.slice(0, u[0].ab).split(/,|(?<![\p{L}])(?:und|dann|danach|aber|also|dafür|so|zwar)(?![\p{L}])/iu).at(-1);
  const zuerstUhr = !inhalt(davor);
  const schnitte = [];
  for (let i = 1; i < u.length; i += 1) {
    const [von, bis] = [u[i - 1].bis, u[i].ab]; const mitte = t.slice(von, bis);
    // Steht dazwischen ein Bindewort, trennt es: "um 8 joggen und dusche um 9", "aufstehen und am Wochenende um 8"
    const binde = [...mitte.matchAll(BINDE)].at(-1);
    if (binde && (inhalt(mitte.slice(0, binde.index)) || !zuerstUhr)) { schnitte.push(von + binde.index); continue; }
    if (!inhalt(mitte)) continue;
    schnitte.push(zuerstUhr ? bis : von);
  }
  const teile = []; let ab = 0;
  for (const s of [...schnitte, t.length]) { const x = ohneBindewort(t.slice(ab, s)).replace(/^[ ,;]*(?:(?:und|dann|danach|aber|also|dafür)(?![\p{L}])[ ,;]*)*/iu, '').trim(); if (x) teile.push(x); ab = s; }
  // "... und am Wochenende erst um 8": Was gemeint ist, steht im Teil davor
  return teile.map((x, i) => { if (!i || inhalt(ohneUhr(x))) return x; const s = new Satz(ohneUhr(teile[i - 1])); nimmTage(s, '2026-01-05'); return `${x} ${titelAus(s.t.replace(W(VORREDE, 'g'), ' ')).toLowerCase()}`; });
}
const ohneUhr = (t) => uhrStellen(t).reduceRight((x, u) => `${x.slice(0, u.ab)} ${x.slice(u.bis)}`, t);

const ZIEL = W('(?:tages)?ziel(?:e|en|s)?'); const VOR_ZIEL = W('keine?n?|mehr|alle|lösch\\p{L}*|streich\\p{L}*|entfern\\p{L}*|nimm|änder\\p{L}*|ersetz\\p{L}*|wiederhol\\p{L}*|erneuer\\p{L}*|hake?|öffne|zeige?|neu|mach\\p{L}*|mir|setz\\p{L}*|trag\\p{L}*|schreib\\p{L}*|als|mein\\p{L}*|neue\\p{L}*|ein\\p{L}*|das|die|der|den|jeden|tag|für|heute|morgen|ich|will|möchte|du|dass|bitte|soll|in|ferien|kannst|noch|auch|und|dann|von|erste[sn]?|zweite[sn]?|dritte[sn]?|\\d+\\.?', 'g');

const BEFEHL = '(?:Morgenroutine|Rest|aufstehen|später|früher|timer|stoppuhr|farbe|kalender|lösch\\p{L}*|streich\\p{L}*|weg(?:machen)?|eintragen)';
const ohneTage = (t) => { const s = new Satz(t); while (nimmTage(s, '2026-01-05')) { /* alle Tage weg */ } return s.t; };
/** Ein Ziel steht fuer sich: "um 6 aufstehen ; als Tagesziel lesen", "Rest loeschen ; 5 Kilometer laufen als Tagesziel". */
function trenneZiel(t) {
  const z = ZIEL.exec(t);
  if (!z) return t;
  const links = t.slice(0, z.index); let rechts = t.slice(z.index);
  // Dahinter kommt schon wieder etwas anderes
  for (const m of rechts.matchAll(BINDE)) if (W(BEFEHL).test(rechts.slice(m.index).split(/,|(?<![\p{L}])und(?![\p{L}])/iu)[1] ?? '')) { rechts = `${rechts.slice(0, m.index)} ; ${rechts.slice(m.index + m[0].length).trim()}`; break; }
  if (inhalt(rechts.split(' ; ')[0].slice(z[0].length).replace(VOR_ZIEL, ' '))) {
    const m = /(?: und| dann| außerdem| noch)*(?: (?:als|mein\p{L}*|neue[sn]?|ein\p{L}*|das|die|setz\p{L}*|mach\p{L}*|trag\p{L}*|mir|noch|bitte|auch|für|jeden|tag|soll|im|ist|ich|will|möchte|du|dass|wir|gern|gerne|heute|morgen|kannst|in den \p{L}*ferien))*\s*$/iu.exec(links);
    return ohneTage(links.slice(0, m.index)).replace(VOR_ZIEL, ' ').replace(/[^\p{L}\d]/gu, '').length > 2 ? `${links.slice(0, m.index)} ; ${links.slice(m.index).trim()} ${rechts}` : links + rechts;
  }
  // Das Ziel steht davor: Es beginnt nach dem letzten Auftrag
  const auftrag = [...links.matchAll(W(BEFEHL, 'g'))].at(-1);
  if (!auftrag) return links + rechts;
  const ab = auftrag.index + auftrag[0].length; const rest = links.slice(ab);
  return inhalt(rest.replace(VOR_ZIEL, ' ')) ? `${links.slice(0, ab)} ; ${rest.replace(/^[ ,]*(?:(?:und|dann|danach|dafür|stattdessen|außerdem|noch)(?![\p{L}])[ ,]*)*/iu, '')} ${rechts}` : links + rechts;
}

/** Trennt dort, wo beim Sprechen kein Komma und kein "und" steht. @returns {string[]} */
export function absaetze(text) {
  let t = text.replace(/(?<!\d)[.!]+\s+(?=\S)/g, ' ; ').replace(/[ ,;.!]+$/, (x) => (/\d\.$/.test(text) ? x : '')); // Punkte setzt nur die Tastatur
  // Nach dem Aufstehen kommt etwas Neues: "um 6 aufstehen Morgenroutine ..."
  t = t.replace(/(\d(?: ?uhr)?(?: \d\d)?(?: [^ .,;]+)? aufstehen) (?!und |dann |danach |um |am |in |ab |für |statt|anstatt|soll|will|möchte|muss|kann|jeden |immer|bis |morgen |heute |werde|würde|gehen|aber |also |sondern )(?=[\p{L}\d])/giu, '$1 ; ');
  t = t.replace(/((?:später|früher|aufstehen|Morgenroutine|uhr|ist|sein|machen)) (?=Rest )/giu, '$1 ; ');
  // Ein Auftrag mitten im Text faengt neu an: "... auf gruen mach einen Timer ..."
  t = t.replace(/(?<=\S)(?<!(?:^|[ ;])(?:ich|wir|und|dann|bitte|mal|du|jetzt|danach|aber|noch|das|es|ja|auch|so|also|da|dafür|heute|morgen|übermorgen|ferien|woche|;|,))(?<![,;]) (?=(?:mach|stell|trag|lösch|verschieb|streich|setz|erinner|nimm|pack|füg|öffne|zeig|änder)e? (?!ich |wir |und |dann |$))/giu, ' ; ');
  t = t.split(/\s*;\s+/).map(trenneZiel).join(' ; ');
  return t.split(/\s*;\s+/).flatMap((x) => (ZIEL.test(x) ? [x] : trenneUhren(x))).map((x) => x.replace(/^(?:[ ,]*(?:und|dann)(?![\p{L}]))+\s*/iu, '').trim()).filter((x) => /[\p{L}\d]/u.test(x));
}
