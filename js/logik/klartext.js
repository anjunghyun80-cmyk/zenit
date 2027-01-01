// Deutsch verstehen, zweiter Teil: Wer frei spricht, sagt dasselbe auf viele Arten und ohne
// Punkt und Komma. Hier wird daraus einheitlicher Text ("zeitversetzt" ist "spaeter", "der
// sonstige Tag" ist "Rest", "ich wache um 6 auf" ist "um 6 aufstehen") und dann ein Satz nach
// dem anderen. Reine Funktionen.

import { W, glaette, Satz, nimmTage, titelAus, uhrStellen } from './sprache.js';

const D = '(\\d+(?:,\\d+)? ?(?:stunden?|std|minuten?|min)(?: (?:und )?\\d+ ?(?:minuten?|min))?)';
const TAGNAME = '(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag)';
const ERSETZE = [
  // Fuellwoerter, die den Sinn nicht aendern
  ['erst ?mal|erst einmal|vorerst|fürs erste|zunächst(?: mal)?|einstweilen', ' '],
  ['oder so(?: was| ähnlich| etwas)?|und so weiter(?: und so fort)?|sag ich mal|keine ahnung|weißt du|natürlich|sozusagen|quasi|einfach|irgendwie', ' '],
  ['am (?:besten|liebsten)|wenn(?:s| es)? geht', ' '],
  ['(?:für |an |in )?(?:alle[nr]?|jede[mnr]?) ferientage?n?', 'in den Ferien'],
  [`(?:und )?zwar (?:für )?${D}`, 'für $1'],
  ['alles(?: was)?((?: (?!nach )\\S+){0,3}?) nach (\\d{1,2}(?:[:.]\\d\\d)?(?: ?uhr)?)(?: (?:ist|kommt|steht|liegt))?', 'alles$1 ab $2'],
  ['(nur|außer|bis auf)(?: mit)? ((?:de[nr]|die|meine[nr]?) )?morgen ?routine ((?:um|ab) (?:halb )?\\d{1,2}(?:[:.]\\d\\d)?(?: ?uhr)?)', '$1 Morgenroutine ; Morgenroutine $3'],
  ['(?:komplett |ganz |alles |den ganzen tag )*frei (?=(?:außer|bis auf) )', 'alles weg '],
  // Was die Spracherkennung manchmal auseinanderschreibt
  ['morgens?[ -]routinen?|morgendliche[nr]? routine|routine (?:am morgen|morgens)|morgenroutinen|morgen(?:programm|ablauf)|früh ?routine', 'Morgenroutine'],
  ['(?:(?:die|der|meine[r]?|ganze[n]?|komplette[n]?|gesamte[n]?|normale[n]?|übliche[n]?) )+Morgenroutine', 'Morgenroutine'],
  ['tages[ -]ziel(e|en|s)?', 'Tagesziel$1'], ['tägliche[nsr]? (?:tages)?ziel(e|en|s)?', 'Tagesziel$1 jeden Tag'], ['ferien[ -]plan', 'Ferienplan'],
  ['(?:weg|raus|rein) (machen|nehmen|tun|lassen|räumen)', (x) => x.replace(' ', '')],
  ['alles,? was ich (?:immer |normal(?:erweise)? |sonst )*(?:morgens|am morgen|in der früh|früh)(?: immer| so| normal(?:erweise)?| sonst)* (?:mache?|tue?)', 'Morgenroutine'],
  ['(?:ich |wir |es )?(?:hab(?:e|en)?|sind)(?: (?:noch|jetzt|gerade|doch|ich|wir|auch))* ferien(?= bis)', ' '], ['(?:und )?da (?=(?:will|möchte|soll|muss|kannst|mach\\p{L}*) )', ' '],
  // "nicht um 5 aufstehen, sondern um 6"
  ['nicht (?:mehr |erst |schon )?(?:um|ab|gegen|bis|von) (?:halb )?\\d{1,2}(?:[:.]\\d\\d)?(?: ?uhr)?((?: (?!sondern)\\p{L}+){0,3}?),? sondern (?:erst |schon |lieber )?(um|ab|gegen|bis|von) ((?:halb )?\\d{1,2}(?:[:.]\\d\\d)?(?: ?uhr)?)', '$2 $3$1'],
  // Zeitraum
  [`bis (?:die |meine |wieder )*schule (?:wieder |dann |erst )*(?:anfängt|beginnt|los ?geht|startet|ist|weiter ?geht)|bis (?:zum |zur )?schul(?:anfang|beginn|start)|bis (?:ich |wir )?(?:wieder )?(?:schule haben?|(?:in die|zur) schule (?:muss|gehen?|müssen))`, 'bis Ende der Ferien'],
  ['bis (?:zum |zu )?(?:die |den |der |meine[rn]? )?(\\p{L}*)ferien ?(?:ende|schluss)|bis (?:die |meine |der |den )?(\\p{L}*)ferien (?:vorbei|zu ende|zuende|aus|um|rum|fertig|beendet|enden|aufhören)(?: sind| gehen| ist)?|bis (?:zum )?(?:ende|schluss) (?:von |vom )?(?:den |der |meiner )?(\\p{L}*)ferien', (x, a, b, c) => `bis Ende der ${a ?? b ?? c ?? ''}ferien`],
  ['(?:für |über )*(?:die )?(?:ganzen? )?ferien (?:über|lang|durch|hindurch)|(?:für )?die ganze ferienzeit', 'in den Ferien'],
  ['(?:für |in |im |über |während |den |dem |der )*(?:ganzen |gesamten |kompletten )?rest (?:der|von den|meiner|von meinen) (\\p{L}*ferien)', 'in den $1'],
  ['(?:für |in |während |über )*(?:den |die |der |meine[nr]? )?(?:restlichen|übrigen|verbleibenden) (\\p{L}*ferien)', 'in den $1'],
  ['solange (?:ich |noch |wir )*ferien (?:sind|habe|haben)|solange (?:noch )?(?:die )?ferien (?:noch )?(?:sind|gehen|dauern)|solange ich (?:noch )?frei habe', 'in den Ferien'],
  ['(?:für |den |im )*rest (?:der|dieser|von der) woche|(?:in |für )*(?:der |die )?restliche[nr]? woche', 'diese Woche'],
  // Umwege: "mach es so, dass ich ..."
  ['(?:ich (?:will|möchte|hätte gerne?|wünsche mir)|und zwar|mach(?:e|en)?|sorg(?:e|en)? dafür|schau|stell(?:e)? (?:es |das )?ein)(?: bitte| mal| es| das| einfach)*(?: so)?,? dass ich', '; ich'],
  ['(?:ich (?:will|möchte|hätte gerne?)|kannst du machen),? dass du(?: bitte| mir| mal)*', ' '],
  ['(?:ich (?:will|möchte|hätte gerne?)|mach(?:e)?)(?: bitte| mal| das| es)*(?: so)?,? dass(?! (?:ich|du|wir)(?!\\p{L}))', ' '],
  ['(?:füg|trag|trage|setz|pack|schreib)e? (?:bitte |mir |noch |auch |da |mal )*(?:hinzu|ein|dazu|rein|auf),? dass(?: ich)?', '; ich'],
  ['(?<!was |wie |wo |wann )(?:kannst|könntest|würdest) du(?: bitte| mir| mal)*', ' '],
  // Dazu: "zwischen 14 und 16 Uhr", "Montag Dienstag und Mittwoch"
  ['zwischen (\\d{1,2}(?:[:.]\\d\\d)?(?: ?uhr(?: \\d\\d)?)?) und (\\d{1,2})', 'von $1 bis $2'],
  [`(${TAGNAME}s?)(?= (?:am )?${TAGNAME})`, '$1,'],
  // Aufstehen
  ['auf ?(?:wach|steh)(?:e|en|t|st)?|aufgewacht|aufzu(?:wachen|stehen)|wach (?:werden|sein|werde|bin)|geweckt werden|aufgeweckt(?: werden)?|aus dem bett(?: kommen| gehen)?', 'aufstehen'],
  ['(?<!drin )(?:wache|wach|wachen|stehe|steh|stehen)((?: (?!(?:wache?|stehe?|und) )(?:\\d+\\.|[^ .,;]+)){1,12}?) auf', '$1 aufstehen'],
  // Verschieben
  ['(später|früher) als (?:sonst|normal(?:erweise)?|immer|üblich|gewöhnlich|bisher|jetzt|vorher|gewohnt)', '$1'],
  ['(?:verschiebst|verschiebe|schiebst|schiebe|rückst|rücke|verlegst)(?: du)?', 'verschieb'],
  [`(?:um |etwa |so |auf )*${D} (?:(?:zeit(?:lich)? ?)?(?:versetzt|verzögert|verschoben)|nach hinten(?: (?:verschoben|verschieb\\p{L}*|schieben|gerückt|rücken|versetzt|versetzen|stellen|legen|setzen))?)`, '$1 später'],
  [`(?:zeit(?:lich)? ?)?(?:versetzt|verzögert|verschoben)(?: machen)? (?:um |auf )?${D}(?! (?:später|früher|nach))`, '$1 später'],
  [`(?:um |etwa )*${D} (?:nach vorne?(?: (?:verschoben|verschieb\\p{L}*|schieben|ziehen|legen))?|vorgezogen|vorziehen|vorverlegen|vorverlegt)`, '$1 früher'],
  [`(?:um |auf )?${D} (?:verschieb(?:en|t)?|verzögern|versetzen)(?![ ]+(?:\\p{L}+ ){0,6}${D})`, '$1 später'],
  [`((?:verschieb|schieb|rück)\\p{L}*(?: \\S+){0,7}?) (?:um |auf )?${D}(?! (?:später|früher|nach|kürzer|länger|lang))`, '$1 $2 später'],
  [`(?:um |auf )${D} (später|früher)`, '$1 $2'],
  [`${D} später aufstehen|${D} länger (?:schlafen|pennen|ausschlafen|liegen ?bleiben|im bett(?: bleiben)?)`, (x, a, b) => `Morgenroutine ${a ?? b} später`],
  [`${D} früher aufstehen`, 'Morgenroutine $1 früher'],
  ['zeit(?:lich)? ?versetzt(?: (?:machen|gemacht|stattfinden))?', ' '],
  // Der Rest. Soll er bleiben, ist dafuer nichts zu tun.
  ['(?:und |aber )*(?:lass|lasse|lassen|behalt|behalte)(?: bitte| auch)*((?: heute| morgen| in den \\p{L}*ferien)?)(?: auch)? (?:alles andere|alles übrige|de[nr] rest|das andere|alles)(?: (?:bitte|so|gleich|normal|wie|er|es|ist|immer|sonst|drin|stehen))*,?(?: aber| nur| und)?', '$1 '],
  ['(?:und |aber )*(?:alles andere|alles übrige|de[nr] rest|das andere)(?: (?:soll|kann|darf|bitte|auch|so|gleich|normal|wie|er|es|ist|immer|dann|sonst|drin|stehen))* (?:bleib\\p{L}*|lassen)(?: (?:so|gleich|normal|wie|er|es|ist|immer|bitte|drin))*', ' '],
  ['(?:für |den |im )*rest (?:des|vom|von dem) heutigen tag(?:es)?', 'heute den Rest'],
  ['(?:(?:de[nmr]|das|die|mein\\p{L}*) )?(?:ganze[nr]? |komplette[nr]? |gesamte[nr]? )?(?:sonstige|restliche|übrige|andere|weitere)[nrs]? (?:(?:ganze[nr]? )?tag(?:es)?(?:plan|ablauf|programm)?|plan|ablauf|programm|sachen|dinge|termine|zeugs?|kram|blöcke|punkte|aktivitäten|einträge|zeit)(?: (?:vom|am|im|des) (?:tag(?:es)?|plan))?', 'Rest'],
  ['alles (?:was )?(?:nach|ab|hinter) (?:der |meiner )?morgenroutine(?: kommt| ist)?|alles (?:was )?danach(?: kommt)?|danach alles|(?:das |mein )?ganze[ns]? programm danach|(?:de[nr] )?(?:ganzen? )?tag danach|alles (?:andere|übrige|restliche|weitere|sonstige)|alle anderen(?: (?:sachen|dinge|blöcke|termine))?|(?:(?:de[nr]|das|die|dem) )?(?:ganze[nr]? |komplette[nr]? |gesamte[nr]? )?rest|sonst alles|alles sonst|das (?:übrige|restliche|andere|sonstige)|die anderen (?:sachen|dinge|blöcke)|(?:was|alles was) (?:sonst|danach) (?:noch )?(?:da ?)?(?:ist|kommt|steht|drin ?steht)', 'Rest'],
  ['Rest,? (?:(?:des|vom|von dem|von|am|im|an|für de[nm]) )?(?:ganzen? )?(?:tages|tage?|tagesplans?|plan(?:e?s)?|tagesablaufs?|programms?)', 'Rest'],
  // "Mach das als Tagesziel" gehoert zu dem, was davor steht
  ['(?:und )?(?:mach|nimm|setz|trag|schreib|pack)(?:e|en)? (?:mir |bitte )*(?:das|es|dies)(?: bitte| mal| auch| mir| dann)* (?:als|zu|zum|zu meinem|zu einem|in meine|in die|bei den|auf die|zu meinen) (?:mein\\p{L}* |ein\\p{L}* )?((?:tages)?ziel\\p{L}*)(?: ein| rein| auf)?', 'als $1'],
  ['(?:und )?das (?:soll|sollte|ist|wäre|kommt|gehört)(?: (?:dann|auch|bitte|mir|bei|in|zu|zum|unter|als|mein\\p{L}*|den|die|ein))* ((?:tages)?ziel\\p{L}*)(?: (?:stehen|rein|sein|werden|kommen|drin))*', 'als $1'],
].map(([m, neu]) => [W(m, 'g'), neu]);

/** Nur, wenn es um die Morgenroutine geht: Was heisst "sonst nichts", "heisst nur ...", "und die eine Stunde spaeter"? */
const UMBAU = [
  // "Lass die Morgenroutine so, aber eine Stunde spaeter"
  ['(?:lass|lasse|lassen|behalt|behalte) Morgenroutine(?: (?:so|wie|sie|es|ist|normal|drin|da|gleich|stehen|an))*(?:,? (?:aber|und|nur|dann))*', 'Morgenroutine'],
  // "den sonstigen Tag weg, heisst nur die Morgenroutine"
  ['(?:,? ?(?:das|was|also) )?(?:heißt|bedeutet|sprich|meint)(?: also| dass| das)*,?(?= (?:\\S+ ){0,3}(?:Morgenroutine|nur|Rest))', ' ; '],
  ['(?:und |aber |, ?)*(?:ansonsten|sonst|danach|dann|außerdem|weiter)(?: (?:soll|sollte|will|möchte|ich|ist|kommt|mache?|steht|da|dann|es|bitte))*(?: (?:gar|überhaupt|noch))* nichts(?: (?:mehr|anderes|weiteres|weiter|sein|kommen|machen|haben|stehen|drin|drinstehen|geplant|passieren|da|dazu|ich|sonst))*|(?:und )?(?:mehr nicht|nichts (?:anderes|weiter|sonst|mehr|danach)(?: (?:machen|haben|sein))?)', ' ; Rest weg'],
  [`(Morgenroutine(?:(?! ; |später|früher).){0,80}?)(?: und|,| aber)+(?: zwar)?(?: (?:die|das|sie|es|diese|dann|auch|bitte|soll|sollte|will|möchte|ich|du|verschieb|mach\\p{L}*|aber|nur|noch|halt))* (${D} (?:später|früher))(?: (?:sein|machen|haben|anfangen|beginnen|starten))?`, '$1 ; Morgenroutine $2'],
  // "alles weg, nur die Morgenroutine bleibt"
  ['((?:alles|(?:ganze[nr]?|komplette[nr]?) (?:tag|plan))(?:(?! ; |Morgenroutine).){0,40}?)(?: ; | und |, | aber )(?:nur |bis auf |außer )(?:(?:die|meine|noch|ganze) )*Morgenroutine(?: (?:bleib\\p{L}*|lassen|drin|soll|kann|stehen|haben|da|noch))*', '$1 außer Morgenroutine'],
].map(([m, neu]) => [W(m, 'g'), neu]);

const SCHLUSS = /(?:[ ,.!]*(?<![\p{L}])(?:(?:und )?das (?:war|wär|wäre|ist)(?:['’]?s| es)?(?: (?:alles|dann|jetzt|auch|schon|so))*|(?:und|okay|ok) fertig|und gut|okay|ok|bitte|danke|vielen dank|das wars))+[ ,.!]*$/iu;
const LEER = W('und|zwar|das|alles|ganze|gilt|soll|gelten|machen|bitte|so|auch|immer|für|dann|jeweils|jetzt', 'g');

/** Vielerlei Umschreibungen werden ein Wort. Zahlen sind danach Ziffern. */
export function klarer(text) {
  let t = ` ${glaette(text)} `.replace(SCHLUSS, ' ').replace(/^ (.+?) (?:ersetzt|tauschst|tauscht) du (?=(?:durch|gegen|mit) )/iu, ' ersetz $1 ');
  for (const [muster, neu] of ERSETZE) t = t.replace(muster, neu).replace(/\s+/g, ' ');
  if (/Morgenroutine|aufstehen/.test(t)) { for (const [muster, neu] of UMBAU) t = t.replace(muster, neu).replace(/\s+/g, ' '); t = t.replace(/(?<![\p{L}])(?:verschieb|schieb|rück)\p{L}* (?=(?:dann |bitte |auch )*Morgenroutine (?:\S+ ){0,5}?\d)/giu, ''); }
  t = t.replace(/(Morgenroutine|Rest|alles)(?: (?:ist|soll|sollte|wird|geht|kommt|auch|dann|danach|halt|mit|bitte|sein|ganz|sich|nur|verschieb\p{L}*))+ (?=\d+(?:,\d+)? ?(?:stunden?|std|minuten?|min)[^;,.]{0,16} (?:später|früher))/giu, '$1 ').replace(/^[ ;,]+|[ ;,]+$/g, '');
  // "..., und zwar fuer den Rest der Ferien": Der Zeitraum am Ende gilt fuer alles davor.
  const m = /^(.*\S)[ ,.]+(?:und zwar|und das|das alles|das ganze|und alles)((?: (?:gilt|soll|bitte|dann|so|alles|ganze))* .+)$/iu.exec(t);
  if (m) { const s = new Satz(m[2]); if (nimmTage(s, '2026-01-05') && !s.t.replace(LEER, ' ').trim()) t = `${m[2].trim()} ${m[1]}`; }
  return t;
}

/** Das ist noch kein Inhalt, sondern nur die Einleitung: "mein Plan fuer die Ferien soll so sein". */
export const VORREDE = '(?:ich (?:will|möchte|brauche|hätte gerne?) )?(?:de[nr] |mein\\p{L}* |ein(?:en)? |neue[nr]? )*(?:tages|ferien)?plan(?: (?:soll|sollte|ist|sieht|so|folgendermaßen|wie|folgt|aus|sein|aussehen|dann|lautet|wird|für|neu|machen|und|zwar))*';
const inhalt = (t) => { const s = new Satz(t); nimmTage(s, '2026-01-05'); return titelAus(s.t.replace(W(VORREDE, 'g'), ' ')).length > 2; };
const ohneBindewort = (t) => t.replace(/(?:[ ,;]+(?:und|dann|danach|anschließend))*[ ,;]*$/iu, '');

const BINDE = /(?:,(?!\d)|(?:^| )(?:und dann|und danach|und|dann|danach|aber|also|dafür)(?![\p{L}]))/giu;
/** "um 8 Fruehstueck um 9 lernen bis 11" sind zwei Dinge, "Fruehstueck um 8 lernen um 9" auch. */
function trenneUhren(t) {
  if (W('(?:an)?statt|nein|(?:verschieb|verleg|verschob)\\p{L}*|auf (?:um )?\\d|timer').test(t)) return [t];
  const u = uhrStellen(t).map((x) => ({ ...x, bis: x.bis + (/^ (?:für |etwa )?\d+(?:,\d+)? ?(?:stunden?|std|minuten?|min)(?: (?:und )?\d+ ?(?:minuten?|min))?(?![\p{L}])(?! (?:später|früher))/iu.exec(t.slice(x.bis))?.[0].length ?? 0) })); // "um 10 Uhr fuer eine Stunde" gehoert zusammen
  if (u.length < 2) return [t];
  const schnitte = []; const davor = (i) => t.slice(schnitte.at(-1) ?? 0, u[i - 1].ab).replace(new RegExp(`(?:am |für |den |jeden )?${TAGNAME}s?(?:(?:,| und|, und)? (?:am |den |für )?${TAGNAME}s?)*(?![\\p{L}])`, 'giu'), ' ').split(/,|(?<![\p{L}])(?:und|dann|danach|aber|also|dafür|so|zwar)(?![\p{L}])/iu).at(-1);
  for (let i = 1; i < u.length; i += 1) {
    const [von, bis] = [u[i - 1].bis, u[i].ab]; const mitte = t.slice(von, bis); const zuerstUhr = !inhalt(davor(i));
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

/** "Fueg um 10 Mathe hinzu um 12 Kochen": Nach "hinzu" faengt etwas Neues an, wenn die Uhrzeit schon da war. */
function trenneHinzu(t) {
  let ab = 0; let aus = '';
  for (const m of t.matchAll(/(?<![\p{L}])(?:hinzu(?:fügen)?|dazu|rein|eintragen|ein)(?=,? (?!und |dann |danach |bitte |für \d|; ))/giu)) {
    const ende = m.index + m[0].length; const teil = t.slice(ab, ende).split(' ; ').at(-1);
    if (uhrStellen(teil).length && (uhrStellen(t.slice(ende)).length || /rest|morgenroutine/i.test(t.slice(ende)))) { aus += `${t.slice(ab, ende)} ; `; ab = ende + (t[ende] === ',' ? 2 : 1); }
  }
  return aus + t.slice(ab);
}

/** Steht seit der letzten Trennung nur ein Auftrag und ein Zeitraum da? */
const nurVerb = (t) => !ohneTage(t.split(' ; ').at(-1)).replace(W('(?:verschieb|schieb|rück|lösch|streich|nimm|mach|räum|entfern|lass)\\p{L}*|ich|will|möchte|bitte|mir|du|dass|also|und|dann|auch|den|die|das|für', 'g'), ' ').replace(/[^\p{L}\d]/gu, '');

/** Trennt dort, wo beim Sprechen kein Komma und kein "und" steht. @returns {string[]} */
export function absaetze(text) {
  let t = text.replace(/(?<!\d)[.!]+\s+(?=\S)/g, ' ; ').replace(/[ ,;.!]+$/, (x) => (/\d\.$/.test(text) ? x : '')); // Punkte setzt nur die Tastatur
  // Nach dem Aufstehen kommt etwas Neues: "um 6 aufstehen Morgenroutine ..."
  t = t.replace(/(\d(?: ?uhr)?(?: \d\d)?(?: [^ .,;]+)? aufstehen) (?!und |dann |danach |um |am |in |ab |für |statt|anstatt|soll|will|möchte|muss|kann|jeden |immer|bis |während |solange |morgen |heute |werde|würde|gehen|aber |also |sondern )(?=[\p{L}\d])/giu, '$1 ; ');
  t = t.replace(/((?:später|früher|aufstehen|Morgenroutine|uhr|ist|sein|machen|ferien|januar|woche|immer|anfangen|beginnen|starten|haben|weg|an)) (?=(?:nur )?Rest(?![\p{L}]))/giu, (x, a, wo) => (nurVerb(t.slice(0, wo + a.length)) ? x : `${a} ; `)); // "verschieb in den Ferien den Rest ..." bleibt zusammen
  // "... eine Stunde spaeter Morgenroutine ...", "Rest weg Morgenroutine eine Stunde spaeter", "Rest weg um 10 Uhr Mathe"
  t = t.replace(/(?<=Morgenroutine [^;]*(?:später|früher)) (?=Morgenroutine )|(?<=Rest [^;]*?(?:weg(?:machen|nehmen|lassen|tun)?|löschen|frei|raus|entfernen|streichen|leer)(?: haben| sein| machen)?) (?=(?:um|von|ab) \d)/giu, ' ; ');
  const umbau = /Morgenroutine|(?<![\p{L}])(?:Rest|(?:fällt|fallen) .*aus|lösch\p{L}*|streich\p{L}*|entfern\p{L}*|weg|raus|ausfallen|absagen)(?![\p{L}])/iu.test(t); if (umbau) t = t.replace(/[ ,]+(?:und )?(?:dafür|stattdessen|außerdem|zusätzlich)(?: noch| auch| bitte)*(?= )/giu, ' ;');
  const DAVOR = '(?:(?:und|dann|aber|nur|noch|auch|es|ich|will|soll|sollte|sollst|möchte|dass|das|lass|lasse|verschieb|schieb|mach|setz|rück|stell|bitte|also|du) )*';
  t = t.replace(new RegExp(`((?<![\\p{L}])Rest(?:(?! ; |Morgenroutine).)*?)(?<! (?:nach|außer|auf|ab|hinter|ohne|vor)) (?=${DAVOR}Morgenroutine)`, 'giu'), '$1 ; ');
  t = t.replace(new RegExp(`(Morgenroutine(?:(?! ; |Morgenroutine).)*?)(?<! (?:nach|außer|auf|ab|hinter|ohne|vor|für)) (?=${DAVOR}Morgenroutine)`, 'giu'), '$1 ; ');
  t = t.replace(new RegExp(`((?:Morgenroutine (?:(?! ; ).)*?(?:später|früher)|aufstehen)(?:(?! ; ).)*?) (?=${DAVOR}(?:(?:nimm|streich|lösch|entfern|räum|hau)e? )?(?:Rest(?![\\p{L}])|alles (?:\\S+ ){0,3}?(?:außer|bis auf|weg)|nur Morgenroutine))`, 'giu'), '$1 ; ');
  t = t.replace(new RegExp(`((?:(?<![\\p{L}])Rest|(?:außer|bis auf|nur) Morgenroutine)(?:(?! ; |aufstehen).)*?) (?=${DAVOR}(?:(?:immer|jeden tag|erst|schon) )*(?:(?:um|gegen|ab) )?(?:halb |viertel (?:vor|nach) )?\\d{1,2}(?:[:.]\\d\\d)?(?: uhr)?(?: \\d\\d)?(?: [^ ;]+){0,3}? aufstehen)`, 'giu'), '$1 ; ');
  t = trenneHinzu(t);
  // Ein Auftrag mitten im Text faengt neu an: "... auf gruen mach einen Timer ..."
  t = t.replace(/(?<=\S)(?<!(?:^|[ ;])(?:ich|wir|und|dann|bitte|mal|du|jetzt|danach|aber|noch|das|es|ja|auch|so|also|da|dafür|heute|morgen|übermorgen|ferien|woche|;|,))(?<![,;]) (?=(?:mach|stell|trag|lösch|verschieb|streich|setz|erinner|nimm|pack|füg|öffne|zeig|änder)e? (?!ich |wir |und |dann |$))/giu, ' ; ');
  t = t.split(/\s*;\s+/).map(trenneZiel).join(' ; ');
  return t.split(/\s*;\s+/).flatMap((x) => (ZIEL.test(x) ? [x] : trenneUhren(x))).map((x) => x.replace(/^(?:[ ,]*(?:und|dann)(?![\p{L}]))+\s*/iu, '').trim()).filter((x) => /[\p{L}\d]/u.test(x));
}
