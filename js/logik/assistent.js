// Der Assistent: macht aus einem gesprochenen Satz eine Aenderung in der App.
// Alles laeuft auf dem Geraet und ohne Internet: feste Regeln, kein Sprachmodell.
//
// verstehe(text, ctx) -> { ok, schritte, zustand, effekte, frage, auswahl }
//   schritte: was getan wurde [{symbol, text, zeilen?, zeig?}]
//   effekte:  was nicht im Zustand steht (Timer, Farbe, Seite wechseln), macht assistent.js in js/ui
//   auswahl:  Knoepfe zum Weitermachen [{text, befehl, statt?}], statt: vorher alles zuruecknehmen, 'ganz' = der ganze Satz noch einmal

import { Satz, W, glaette, ohneFuellwoerter, ohneFloskeln, korrigiere, nimmTage, nimmUhr, nimmDauer, nimmTageszeit, nimmVerschiebung, uhrStellen, tagText, wannText, uhrText, finde, naehe, titelAus, marke } from './sprache.js';
import { klarer, absaetze, VORREDE } from './klartext.js';
import { taetigkeit, istAbends, findePlatz, aendereTag, aendereWoche, setzeEin, setzeAbendsEin, baueBlock, ohneLeereWege, schlafeBis, insBettUm, ferienTag, raeumeFrei, raeumeZeit, morgenroutine, raeumeRest, verschiebeAlles } from './taetigkeiten.js';
import { blockStart, blockEnde, zuRohText, zuMinuten, tagVerschieben, wochentagVonIso, tageDazwischen, formatiereDauer, findeJetztUndNaechstes, spanne } from './zeit.js';
import { holeTagesplan } from './snapshot.js';
import { wechsleSchule } from './freieTage.js';
import { setzeErledigt, zieleFuer, setzeZiel, setzeEinstellung, setzeDauerziel, beendeDauerziel } from './zustand.js';
import { aufgabenFuer, fuegeAufgabeHinzu, loescheAufgabe, schalteAufgabe } from './aufgaben.js';
import { neuerTermin, speichereTermin, loescheTermin, kommendeTermine, termineAm } from './termine.js';
import { zieleImJahr, neuesJahresziel, speichereJahresziel, loescheJahresziel, setzeStand, schalteJahresziel } from './jahresziele.js';
import { alleWorkouts, neuesWorkout, neueUebung, speichereWorkout, loescheWorkout, istWorkoutErledigt, uebungText, workoutsFuerTag } from './workout.js';
import { neuerLauf, speichereLauf, schalteWorkoutGanz, dauerText, kilometerVerlauf, alleLaeufe } from './training.js';
import { vermuteteZeit } from './rad.js';
import { naechsteFeiertage, ferienAm, FERIEN_NRW } from './feiertage.js';
import { FARBEN, mischung } from './farbe.js';

const TAGNAME = { mo: 'Montag', di: 'Dienstag', mi: 'Mittwoch', do: 'Donnerstag', fr: 'Freitag', sa: 'Samstag', so: 'Sonntag' };
const gross = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const zahl = (t) => Number(String(t).replace(',', '.'));
const zahlText = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
const schritt = (symbol, text, mehr = {}) => ({ symbol, text, ...mehr });
/** Blocktitel, die auch anders heissen. */
const auchSo = (b) => [b.titel, ...(/jogg/i.test(b.titel) ? ['laufen'] : []), ...(/hausaufgaben/i.test(b.titel) ? ['Hausis', 'Hausi'] : []), ...(/duschen/i.test(b.titel) ? ['Dusche'] : [])];
/** Was ist das fuer eine Taetigkeit? Der eigene Wochenplan weiss es am besten: Dort steht, wie lange es wirklich dauert. */
function artVon(c, titel) {
  const art = taetigkeit(titel);
  const b = Object.values(c.zustand.plan).flat().find((x) => !['weg', 'schlaf'].includes(x.kategorie) && naehe(x.titel, titel) >= 0.9 && naehe(titel, x.titel) >= 0.6);
  return b ? { ...art, kategorie: b.kategorie, dauer: blockEnde(b) - blockStart(b), abhakbar: b.abhakbar, bekannt: true } : art;
}
const passtZu = (namen, text) => Math.max(...[].concat(namen).map((n) => naehe(n, text)));

// ===========================================================================
// Timer
// ===========================================================================

function timer(s, c) {
  if (s.hat('stoppuhr')) {
    const was = s.hat('stopp(?:e|en)?|halte?|anhalten|aus|beende[n]?|pause') ? 'halt' : s.hat('zurück(?:setzen)?|null|lösch\\p{L}*|reset') ? 'null' : 'start';
    return fertig(c, schritt('timer', { halt: 'Stoppuhr angehalten', null: 'Stoppuhr auf null', start: 'Stoppuhr läuft' }[was]), { stoppuhr: was });
  }
  if (s.hat('weck(?:e|st)? mich|wecker')) return fertig(c, schritt('glocke', 'Wecken kann ich nicht, wenn das iPhone gesperrt ist. Nimm dafür den Wecker von Apple.'));
  const allein = c.allein !== false && /^ (?:stelle?|starte?|mach|mache|noch)? ?(?:einen |auf |mal )*\d+(?:,\d+)? ?(?:minuten?|sekunden?|stunden?)(?: ab)? $/i.test(s.t);
  if (!s.hat('timer|teimer|taimer|countdown|eieruhr') && !allein) return null;
  const laeuft = c.timerLaeuft;
  const mehr = s.hat('länger|verlänger\\p{L}*|mehr|dazu|drauf|plus|zusätzlich'); const kuerzer = s.hat('kürzer|weniger|minus|verkürz\\p{L}*');
  const sek = nimmDauer(s);
  if (sek && laeuft && (mehr || kuerzer)) return fertig(c, schritt('timer', `Timer ${mehr ? 'verlängert' : 'verkürzt'} um ${dauer(sek)}`), { timer: 'mehr', ms: (mehr ? 1 : -1) * sek * 1000 });
  if (sek) return fertig(c, schritt('timer', `Timer läuft: ${dauer(sek)}`, { zeig: { seite: 'timer' } }), { timer: 'start', ms: sek * 1000 });
  if (s.hat('stopp\\p{L}*|lösch\\p{L}*|aus|abbrechen|brich|beende\\p{L}*|weg|aufhören')) return fertig(c, schritt('timer', laeuft ? 'Timer gelöscht' : 'Es läuft gerade kein Timer'), laeuft ? { timer: 'weg' } : null);
  if (s.hat('pause|pausier\\p{L}*|halte?|anhalten')) return fertig(c, schritt('timer', 'Timer angehalten'), { timer: 'halt' });
  if (s.hat('weiter\\p{L}*|fortsetzen')) return fertig(c, schritt('timer', 'Timer läuft weiter'), { timer: 'weiter' });
  return rueckfrage(c, 'Wie lange soll der Timer laufen?', [5, 10, 25, 45].map((m) => ({ text: `${m} Min`, befehl: `Timer ${m} Minuten` })));
}
const dauer = (sek) => (sek < 60 ? `${sek} Sek` : sek % 60 ? `${formatiereDauer(Math.floor(sek / 60))} ${sek % 60} Sek` : formatiereDauer(sek / 60));

// ===========================================================================
// Aussehen und Toene
// ===========================================================================

const FARBWORT = { dunkelblau: 'nacht', marineblau: 'nacht', hellblau: 'cyan', himmelblau: 'cyan', 'dunkelgrün': 'wald', 'hellgrün': 'limette', violett: 'lila', purpur: 'magenta', dunkelrot: 'wein', bordeaux: 'wein', hellrot: 'koralle', lachs: 'koralle', grau: 'graphit', dunkelgrau: 'graphit', hellgrau: 'silber', 'weiß': 'silber', beige: 'sand', creme: 'sand', dunkellila: 'aubergine', helllila: 'flieder', hellrosa: 'rosa', dunkelrosa: 'beere', braun: 'braun', 'grün': 'gruen', 'türkis': 'tuerkis', golden: 'gold', silbern: 'silber', knallrot: 'rot', neonpink: 'magenta', apricot: 'pfirsich' };
for (const f of FARBEN) FARBWORT[f.name.toLowerCase()] ??= f.id;
const FARBMUSTER = `(${Object.keys(FARBWORT).sort((a, b) => b.length - a.length).join('|')})(?:e|en|er|es|em|n)?`;

function aussehen(s, c) {
  const app = '(?:app|alles|zenit|es|design|oberfläche|hintergrund|handy|display|bildschirm|das|hauptfarbe|knöpfe)';
  if (s.hat('dunkel ?modus|nacht ?modus|dark ?mode|dunkle[sn]? (?:modus|design)|dunklen modus') || s.hat(`mach\\p{L}* (?:mir )?(?:die |den )?${app}(?: bitte)? (?:wieder )?dunkel`)) return fertig(c, schritt('mond', 'Dunkles Design'), { thema: 'dunkel' });
  if (s.hat('hell ?modus|tag ?modus|light ?mode|helle[sn]? (?:modus|design)|hellen modus') || s.hat(`mach\\p{L}* (?:mir )?(?:die |den )?${app}(?: bitte)? (?:wieder )?hell`)) return fertig(c, schritt('sonne', 'Helles Design'), { thema: 'hell' });
  if (s.hat('(?:hell|dunkel|design|modus|aussehen).* wie (?:das |mein )?iphone')) return fertig(c, schritt('handy', 'Hell und dunkel wie dein iPhone'), { thema: 'system' });
  const ton = s.hat('töne?|ton|sounds?|klänge?|geräusche?');
  if (ton && s.hat('aus|weg|ab|stumm|ausschalten|ausmachen|leise')) return fertig({ ...c, zustand: setzeEinstellung(c.zustand, 'toeneAn', false) }, schritt('ton', 'Töne sind aus'));
  if (ton && s.hat('an|ein|einschalten|anmachen|wieder')) return fertig({ ...c, zustand: setzeEinstellung(c.zustand, 'toeneAn', true) }, schritt('ton', 'Töne sind an'));
  const art = ton && /(?<!\p{L})(glas|holz|weich)/iu.exec(s.t);
  if (art) return fertig({ ...c, zustand: setzeEinstellung(c.zustand, 'klangArt', art[1].toLowerCase()) }, schritt('ton', `Klang: ${gross(art[1].toLowerCase())}`));
  if (s.hat('animation\\p{L}*|bewegung\\p{L}*') && s.hat('aus|weniger|weg|an|mehr|ein')) { const aus = s.hat('aus|weniger|weg'); return fertig(c, schritt('zahnrad', aus ? 'Weniger Animationen' : 'Animationen sind an'), { look: ['ruhe', aus ? 'an' : 'aus'] }); }

  const farbe = s.hat('\\p{L}*farbe\\p{L}*|färb\\p{L}*|umfärben');
  const m = new RegExp(`(?<![\\p{L}])${FARBMUSTER}(?![\\p{L}])`, 'iu').exec(s.t);
  if (m && (farbe || s.hat('app|zenit|design|oberfläche|knöpfe|hintergrund') || s.hat(`(?:mach|ändere?|stell|wechsel)\\p{L}* (?:mir |bitte |mal )*(?:die |den |das )?${app}`) || s.t.trim().split(' ').length <= 2)) {
    const id = FARBWORT[m[1].toLowerCase()]; const f = FARBEN.find((x) => x.id === id);
    return fertig(c, schritt('farbe', `Farbe: ${f.name}`), { farbe: { id } });
  }
  if (farbe && s.hat('zufäll\\p{L}*|zufall|überrasch\\p{L}*|irgendeine|andere|neue')) return fertig(c, schritt('farbe', 'Eine neue Farbe für dich'), { farbe: { h: Math.floor(c.zufall() * 360), k: 0.6 + c.zufall() * 0.4, l: 0.36 + c.zufall() * 0.4 } });
  if (farbe && s.hat('heller|dunkler|kräftiger|blasser|satter')) {
    const a = mischung(c.farbe); const l = s.hat('heller') ? 0.1 : s.hat('dunkler') ? -0.1 : 0; const k = s.hat('kräftiger|satter') ? 0.2 : s.hat('blasser') ? -0.25 : 0;
    return fertig(c, schritt('farbe', `Farbe ${s.hat('heller') ? 'heller' : s.hat('dunkler') ? 'dunkler' : k > 0 ? 'kräftiger' : 'blasser'}`), { farbe: { h: a.h, k: Math.min(1, Math.max(0.1, a.k + k)), l: Math.min(0.88, Math.max(0.26, a.l + l)) } });
  }
  if (farbe) return rueckfrage(c, 'Welche Farbe möchtest du?', ['Dunkelblau', 'Grün', 'Rot', 'Lila'].map((f) => ({ text: f, befehl: `Farbe ${f}` })));
  return null;
}

// ===========================================================================
// Wohin, und Fragen
// ===========================================================================

const SEITEN = { heute: 'heute|startseite|tagesplan|mein plan', kalender: 'kalender', ziele: 'ziele|jahresziele', training: 'training|trainingsplan|laufen', timer: 'timer|stoppuhr' };
function wohin(s, c) {
  if (!s.hat('öffne|zeige?|geh|gehe|wechs\\p{L}+|spring\\p{L}*|ich will .* sehen')) return null;
  const t = new Satz(s.t); t.nimm('öffne|zeige?|gehe?|wechs\\p{L}+|spring\\p{L}*'); while (t.nimm('mir|bitte|mal|zu[mr]?|auf|in|den|die|das|der|seite|zurück|plan|an|meinen|meine|nach|von')) { /* Fuellwoerter */ }
  for (const [name, muster] of Object.entries(SEITEN)) { const u = new Satz(t.t); if (u.nimm(muster) && !u.t.trim()) return fertig(c, schritt(name === 'ziele' ? 'ziel' : name === 'training' ? 'hantel' : name, `${gross(name)} ist offen`), { seite: name }); }
  const w = nimmTage(t, c.heute);
  return w?.tage.length === 1 && !t.t.trim() ? fertig(c, schritt('kalender', `Das ist ${tagText(w.tage[0], c.heute).replace(/^am /, '')}`), { tag: w.tage[0] }) : null;
}

const planZeile = (b) => ({ uhr: spanne(b), text: b.titel });

function fragen(s, c) {
  if (!/\?|^ (?:was|wann|wie|wo|welche[rsn]?|hab(?:e)? ich|steht|ist|sind|gibt|um wie ?viel)(?![\p{L}])/iu.test(s.t)) return null;
  if (!s.t.includes('?') && c.ab && s.hat('hab(?:e)? ich') && s.hat('frei')) return null; // "... und dann habe ich frei"
  if (s.hat('kannst du|geht alles|sind deine')) return hilfe(c);
  const t = new Satz(s.t.replaceAll('?', ' '));
  if (t.hat('wann|wie lange|wie viele tage') && t.hat('\\p{L}*ferien')) {
    const f = ferienAm(c.heute); const n = FERIEN_NRW.find((x) => x.von > c.heute);
    if (t.hat('bis')) return fertig(c, schritt('sonne', `Noch ${tageDazwischen(c.heute, n.von)} Tage bis zu den ${n.name.replace(/ferien$/, 'ferien')}, sie beginnen ${tagText(n.von, c.heute)}.`));
    return fertig(c, schritt('sonne', f ? `Gerade sind ${f.name}, ${wannText({ tage: [c.heute, c.heute, f.bis] }, c.heute).replace('ab heute ', '')}.${n ? ` Danach kommen die ${n.name} ab ${tagText(n.von, c.heute).replace('am ', '')}.` : ''}` : `Die ${n.name} beginnen ${tagText(n.von, c.heute)}.`));
  }
  if (t.hat('feiertag')) { const f = naechsteFeiertage(c.heute, 1, { de: true, kr: false })[0]; return fertig(c, schritt('stern', `${f.name} ist ${tagText(f.iso, c.heute)}.`)); }
  if (t.hat('kilometer|km') || (t.hat('gelaufen') && t.hat('viel|weit'))) {
    const art = t.hat('jahr') ? 'jahr' : t.hat('monat') ? 'monat' : 'woche'; const km = kilometerVerlauf(c.zustand, c.heute, art).reduce((x, y) => x + y.km, 0);
    return fertig(c, schritt('laufen', `${{ jahr: 'Dieses Jahr', monat: 'Diesen Monat', woche: 'Diese Woche' }[art]} bist du ${zahlText(km)} km gelaufen.`));
  }
  if (t.hat('wie spät|wie viel uhr|uhrzeit')) return fertig(c, schritt('punkt', `Es ist ${uhrText(c.minute)} Uhr.`));
  if (t.hat('welcher tag|welches datum|der wievielte')) return fertig(c, schritt('kalender', `Heute ist ${tagText(c.heute, '').replace('am ', '')}.`));
  const danach = /(?:nach|vor) (?:de[mr] |meine[mr] )?(.+)/iu.exec(t.t);
  if (danach && t.hat('was')) {
    const plan = holeTagesplan(c.zustand, nimmTage(new Satz(t.t), c.heute)?.tage[0] ?? c.heute); const b = finde(plan, danach[1], auchSo)?.eintrag; const vor = / vor /i.test(t.t);
    const n = b && (vor ? plan.filter((x) => blockEnde(x) <= blockStart(b)).at(-1) : plan.find((x) => blockStart(x) >= blockEnde(b)));
    if (n) return fertig(c, schritt('punkt', `${vor ? 'Vor' : 'Nach'} ${b.titel} kommt ${n.titel}.`, { zeilen: [planZeile(n)] }));
  }
  if (t.hat('wann') && t.hat('bett|schlafen')) { const iso = nimmTage(new Satz(t.t), c.heute)?.tage[0] ?? c.heute; const b = holeTagesplan(c.zustand, iso).filter((x) => x.kategorie === 'schlaf').at(-1); if (b) return fertig(c, schritt('mond', `${gross(tagText(iso, c.heute))} um ${uhrText(blockStart(b))} Uhr.`)); }
  if (t.hat('jetzt|gerade|als nächstes|nächste[sr]?') || (t.hat('wie lange') && t.hat('noch'))) {
    const { aktuell, naechster } = findeJetztUndNaechstes((iso) => holeTagesplan(c.zustand, iso), c.jetzt);
    if (aktuell || naechster) return fertig(c, schritt('punkt', aktuell ? `Gerade ist ${aktuell.titel} dran.` : 'Gerade ist frei.', { zeilen: [aktuell, naechster].filter(Boolean).map(planZeile) }));
  }
  const tage = nimmTage(t, c.heute);
  if (t.hat('wann')) {
    while (t.nimm('wann|habe?|ich|ist|sind|beginnt|fängt|an|mein\\p{L}*|d(?:er|ie|as)|das nächste mal|wieder|findet|statt|muss|gehe?|nächste[rsn]?')) { /* uebrig bleibt, worum es geht */ }
    const treffer = [];
    for (const k of kommendeTermine(c.zustand, c.heute, 366)) if (naehe(k.termin.titel, t.t) >= 0.55) treffer.push([k.iso, k.termin.titel, k.termin.uhrzeit ? `${k.termin.uhrzeit} Uhr` : '']);
    for (let i = 0; i < 8 && treffer.length < 4; i += 1) { const iso = tagVerschieben(c.heute, i); for (const b of holeTagesplan(c.zustand, iso)) if (passtZu(auchSo(b), t.t) >= 0.55 && (i || blockEnde(b) > c.minute)) treffer.push([iso, b.titel, spanne(b)]); for (const w of workoutsFuerTag(c.zustand, iso)) if (naehe(w.name, t.t) >= 0.55) treffer.push([iso, w.name, `${w.start} – ${w.ende}`]); }
    if (!treffer.length) return fertig(c, schritt('punkt', 'Dazu finde ich nichts im Plan oder Kalender.'));
    const [iso, name, uhr] = treffer[0];
    return fertig(c, schritt('kalender', `${name}: ${tagText(iso, c.heute)}${uhr ? `, ${uhr}` : ''}.`, { zeig: { tag: iso } }));
  }
  if (tage || t.hat('steht|plan|mache|habe|hab|vor|an|los')) {
    const iso = tage?.tage[0] ?? c.tag ?? c.heute;
    const zeilen = [...termineAm(c.zustand, iso).map((x) => ({ uhr: x.uhrzeit || 'Ganztags', text: x.titel })), ...holeTagesplan(c.zustand, iso).filter((b) => !['schlaf', 'routine', 'weg'].includes(b.kategorie) && !/^(frei|freizeit)/i.test(b.titel) && (iso !== c.heute || blockEnde(b) > c.minute)).map(planZeile)].slice(0, 8);
    return fertig(c, schritt('kalender', zeilen.length ? `Das steht ${tagText(iso, c.heute)} an:` : `${gross(tagText(iso, c.heute))} steht nichts Besonderes an.`, { zeilen, zeig: { tag: iso } }));
  }
  return null;
}

function hilfe(c) {
  return rueckfrage(c, 'Sag einfach, was du willst. Zum Beispiel:', ['Ich gehe heute mit Freunden ins Kino', 'Pass meinen Plan für die Ferien an', 'Trag am 6. ein, dass der Kurs verschoben wird', 'Mach die Farbe dunkelgrün'].map((t) => ({ text: t, befehl: t })));
}

// ===========================================================================
// Ferien, Schule, Schlafen
// ===========================================================================

function ferienplan(s, c) {
  if (/^ (?:was|wann|wie|wo|welche\p{L}*|sind|haben)(?![\p{L}])/iu.test(s.t)) return null;
  if (!s.hat('\\p{L}*ferien\\p{L}*') || !s.hat('\\p{L}*plan|\\p{L}*pla?ne|pass\\p{L}*|anpass\\p{L}*|(?:um)?stell\\p{L}* .*um|umstell\\p{L}*|ferientage?|ablauf') || s.hat('kalender|trag\\p{L}*|timer|wann')) return null;
  if (!s.hat('ferien(?:tage?s?|ablaufs?)?plan\\p{L}*') && (c.routineGenannt || s.hat('Morgenroutine|Rest|(?:tages)?ziele?|leer\\p{L}*|nur|nichts|nicht mehr|außer|später|früher|jeden tag') || eigenes(s.t, c).length > 3)) return null; // da will jemand etwas Bestimmtes
  const nurHeute = s.hat('nur heute|heute nur|nur für heute'); const genannt = s.hat('heute|morgen') && !s.hat('ganze\\p{L}*|restliche\\p{L}*|alle|für die ferien|in den ferien|die ferien');
  const wecken = weckzeit(new Satz(s.t)) ?? 540;
  const t = new Satz(s.t.replace(/ferien(?:tags?|ablaufs?)?plan\p{L}*/giu, ' ')); const tage = nimmTage(t, c.heute);
  const alle = nurHeute ? [c.heute] : genannt ? (tage?.tage.length ? tage.tage : [c.heute]) : tage?.ferien || tage?.tage.length > 1 ? tage.tage : nimmTage(new Satz('in den Ferien'), c.heute)?.tage ?? [c.heute];
  let z = c.zustand;
  for (const iso of alle) z = ferienTag(z, iso, { wecken });
  const text = alle.length === 1 ? `${gross(tagText(alle[0], c.heute))} ist Ferienplan: ausschlafen bis ${uhrText(wecken)}, keine Schule, eine Stunde länger wach.` : `Ferienplan ${wannText({ tage: alle }, c.heute)}: ausschlafen bis ${uhrText(wecken)}, keine Schule, eine Stunde länger wach.`;
  return fertig({ ...c, zustand: z }, schritt('sonne', text, { zeig: { tag: alle[0] } }), null, alle.length > 1 ? [{ text: 'Doch nur heute', befehl: 'Ferienplan nur für heute', statt: true }, { text: 'Länger schlafen', befehl: `Ferienplan bis ${Math.min(13, wecken / 60 + 1)} Uhr schlafen`, statt: true }] : []);
}

/** Was steht in einem Satz ueber den Plan noch ausser "Plan", "Ferien", "anpassen" und "aufstehen"? */
function eigenes(text, c) {
  const s = new Satz(text.replace(W('(?:heute|jetzt|wir|es) (?:sind|haben|ist) (?:ja |doch |gerade |noch |schon |jetzt )*\\p{L}*ferien', 'g'), ' ')); nimmUhr(s, {}); while (nimmTage(s, c.heute)) { /* alle Tage weg */ }
  return titelAus(s.t.replace(W(`${ANDERS}|diesen|meinen|den|einen|neuen|mein|der|ein|ganzen|kompletten|\\p{L}*plan|pass\\p{L}*|an(?:passen|gepasst)?|um(?:stellen)?|ändere?\\p{L}*|mach\\p{L}*|stell\\p{L}*|aufstehen|ausschlafen|schlafen|länger|anders|bitte|für|die|das|heute|morgen|ja|auch|\\p{L}*ferien\\p{L}*|und|dann|ich|will|möchte|soll|bis|um|uhr`, 'g'), ' '));
}

function schule(s, c) {
  const aus = s.hat('(?:keine|ohne) schule|schulfrei|schule (?:\\p{L}+ )*(?:aus|weg|frei)|schule .*(?:nicht|ausblenden|rausnehmen)|(?:bin|ist|war) (?:\\p{L}+ )*krank|krankgeschrieben|hitzefrei|studientag');
  const an = !aus && s.hat('(?:doch|wieder|normal|heute ist|morgen ist|mit) schule|schule (?:\\p{L}+ )*(?:an|ein|einblenden|normal|wieder)');
  if (!aus && !an) return null;
  if (s.hat('kalender|trag\\p{L}*|nach der schule|für die schule|in der schule') || nimmDauer(new Satz(s.t))) return null;
  const w = nimmTage(s, c.heute); const tage = w?.tage.length ? w.tage : [c.heute];
  let z = c.zustand; for (const iso of tage) z = wechsleSchule(z, iso, an);
  return fertig({ ...c, zustand: z }, schritt('rucksack', `${gross(wannText({ tage }, c.heute))} ${an ? 'steht Schule im Plan' : 'ist keine Schule'}.`, { zeig: { tag: tage[0] } }));
}

/** "bis 10 schlafen", "um 9 aufstehen" -> Minuten */
function weckzeit(s) {
  if (!s.hat('schlaf\\p{L}*|ausschlafen|aufsteh\\p{L}*|aufwach\\p{L}*|steh\\p{L}* .* auf')) return null;
  const u = nimmUhr(s, { tageszeit: { name: 'frueh' } }); const nackt = /(?<![\d.,])(\d{1,2}) aufstehen/i.exec(s.t);
  return u.ende ?? u.start ?? (nackt && Number(nackt[1]) < 13 ? Number(nackt[1]) * 60 : null);
}

function schlafen(s, c) {
  const bett = s.hat('ins bett|schlafen gehen|schlafenszeit|bettzeit|(?:gehe|geh) (?:ich )?(?:\\p{L}+ )*(?:um .* )?schlafen|(?:um|ab) .* schlafen');
  const auf = s.hat('ausschlafen|länger schlafen|bis .* schlafe?n?|schlafe?n? bis|aufsteh\\p{L}*|aufwach\\p{L}*|steh\\p{L}* .* auf');
  if (!bett && !auf) return null;
  if (s.hat('jetzt|gleich') && !/\d/.test(s.t)) return fertig(c, schritt('mond', 'Schlaf gut!'));
  const w = bereichAus(s, c, { frueh: auf && !bett }) ?? { tage: [auf && !bett && c.minute > 600 ? tagVerschieben(c.heute, 1) : c.heute], jede: null };
  const tun = (fn, text) => {
    const { zustand, weg } = wendeAn(c, w, fn);
    return fertig({ ...c, zustand, bereich: w.voll ?? w }, schritt('mond', `${gross(wannText(w, c.heute))}: ${text}${faelltWeg(weg)}`, { zeig: schau(c, w) }));
  };
  if (auf && !(bett && !s.hat('bis|ausschlafen|auf'))) { const um = weckzeit(new Satz(s.t)) ?? 540; c = { ...c, ab: um + 5, geweckt: um }; return tun((b) => schlafeBis(b, um), `Aufstehen um ${uhrText(um)}, die Morgenroutine rückt mit.`); }
  const u = nimmUhr(s, { tageszeit: { name: 'abend' } }); let um = u.start ?? u.ende ?? 1320; if (um < 720) um += 1440;
  return tun((b) => insBettUm(b, um), `Schlafen ab ${uhrText(um)}.`);
}

// ===========================================================================
// Ein ganzer Tag, oder viele auf einmal: Morgenroutine, "den Rest weg", "alles eine Stunde spaeter"
// ===========================================================================

const ALLE_TAGE = Object.keys(TAGNAME);
/** Fuer welche Tage gilt es? Auch "ab jetzt immer". frueh: Es geht um den Morgen, und der ist heute schon vorbei. */
function bereichAus(s, c, { frueh = false } = {}) {
  const offen = s.hat('ab (?:übermorgen|morgen|dem \\d|\\d+\\.|nächste[nr]? |(?:mon|diens|donners|frei|sams|sonn)tag|mittwoch)');
  const w = nimmTage(s, c.heute); const vorbei = frueh && c.minute > 600; const morgen = tagVerschieben(c.heute, 1);
  if (offen && w?.tage.length === 1 && (s.nimm('(?:für )?immer|dauerhaft|jeden tag') || frueh)) return { tage: [], jede: ALLE_TAGE, ab: w.tage[0] }; // "ab Montag": von da an
  if (c.heuteBleibt && w?.tage.length > 1 && w.tage[0] === c.heute) w.tage.shift(); // "heute bleibt, wie es ist"
  if (w?.jede) return vorbei && !w.ab ? { ...w, ab: morgen, voll: w } : w;
  if (vorbei && c.geerbt && w?.tage.length === 1 && w.tage[0] === c.heute) return { ...w, tage: [morgen], voll: w };
  if (w?.tage.length) return vorbei && w.tage.length > 1 && w.tage[0] === c.heute ? { ...w, tage: w.tage.slice(1), voll: w } : w;
  return s.nimm('(?:ab (?:jetzt|sofort|heute) )?(?:(?:für )?immer|dauerhaft|künftig|generell|grundsätzlich|in zukunft|jedes mal)|ab (?:jetzt|sofort)') ? { tage: [], jede: ALLE_TAGE, ab: vorbei ? morgen : c.heute } : null;
}

/** Aendert alle Tage eines Zeitraums auf dieselbe Art. fn(bloecke, iso|null). weg: was dabei am ersten Tag verloren geht. */
function wendeAn(c, w, fn) {
  let zustand = c.zustand; let weg = null;
  const merke = (vorher, nachher) => { const da = new Set(nachher.map((b) => b.id)); weg ??= vorher.filter((b) => !da.has(b.id) && !['frei', 'weg', 'schlaf'].includes(b.kategorie)).map((b) => b.titel); return nachher; };
  if (w.jede && w.ab > c.heute) for (let d = c.heute, n = 0; d < w.ab && n < 62; d = tagVerschieben(d, 1), n += 1) if (!zustand.snapshots?.[d]) zustand = aendereTag(zustand, d, (l) => l); // bis dahin bleibt es, wie es ist
  if (w.jede) for (const t of w.jede) zustand = aendereWoche(zustand, w.ab ?? c.heute, t, (l) => merke(l, fn(l, null)));
  else for (const iso of w.tage) zustand = aendereTag(zustand, iso, (l) => merke(l, fn(l, iso)));
  return { zustand, weg: weg ?? [] };
}
const faelltWeg = (weg) => (weg.length ? ` Dafür ${weg.length > 1 ? 'fallen' : 'fällt'} ${weg.slice(0, 2).map((x) => `„${x}“`).join(' und ')}${weg.length > 2 ? ' und mehr' : ''} weg.` : '');
/** Der Tag, an dem man die Aenderung am besten sieht: der erste ganze. */
const schauTag = (c, w) => (w.tage.length > 1 ? w.tage.find((d) => d > c.heute) : null) ?? w.tage[0];
const schau = (c, w) => (w.jede ? undefined : { tag: schauTag(c, w) });
/** Der Plan an diesem Tag. */
const ersterTag = (c, w) => (w.jede ? c.zustand.plan[w.jede[0]] ?? [] : holeTagesplan(c.zustand, schauTag(c, w)));
/** Wann ist die Morgenroutine? Nicht an jedem Tag gleich, also nach Tagen zusammengefasst. */
function routineZeiten(c, w) {
  const KURZ = { mo: 'Mo', di: 'Di', mi: 'Mi', do: 'Do', fr: 'Fr', sa: 'Sa', so: 'So' }; const gruppen = new Map();
  for (const t of w.jede ?? w.tage) {
    const r = morgenroutine(w.jede ? c.zustand.plan[t] ?? [] : holeTagesplan(c.zustand, t)); if (!r.length) continue;
    const zeit = `${uhrText(blockStart(r[0]))} bis ${uhrText(blockEnde(r.at(-1)))}`; gruppen.set(zeit, [...(gruppen.get(zeit) ?? []), KURZ[w.jede ? t : wochentagVonIso(t)]]);
  }
  const g = [...gruppen].map(([zeit, tage]) => ({ uhr: [...new Set(tage)].join(', '), text: zeit }));
  return g.length === 1 ? { text: `, von ${g[0].text}` } : { text: '', zeilen: g.length ? g : undefined };
}

const WEG = `${'lösch\\p{L}*|entfern\\p{L}*|streich\\p{L}*|gestrichen|gelöscht|weg(?:machen|tun|nehmen|lassen|fallen|fällt|hauen|gemacht)?|raus(?:nehmen|machen|schmeißen|werfen|genommen)?|leer(?:en|machen)?|frei(?:machen|räumen|haben|sein)?|ausfallen|nichts'}`;
const nurWorte = (t, worte) => !t.replace(W(worte, 'g'), ' ').replace(/[^\p{L}\d]/gu, '');

/** Hat ein Tag keine Morgenroutine (der freie Sonntag), bekommt er die vom ersten Wochentag, ohne die Schule. */
function mitMorgenroutine(c, bloecke, ab = null) {
  if (morgenroutine(bloecke).length) return bloecke;
  const vorlage = ALLE_TAGE.map((t) => morgenroutine(c.zustand.plan[t] ?? [])).find((r) => r.length > 1)?.filter((b) => !/schule/i.test(b.titel)) ?? [];
  if (!vorlage.length) return bloecke;
  const um = ab === null ? c.umRoutine ?? 0 : ab - blockStart(vorlage[0]);
  const neu = vorlage.map((b) => baueBlock({ titel: b.titel, kategorie: b.kategorie, abhakbar: b.abhakbar, start: blockStart(b) + um, ende: blockEnde(b) + um }));
  return neu.reduce((l, b) => setzeEin(l, b), bloecke.filter((b) => b.kategorie !== 'frei' || blockStart(b) >= blockEnde(neu.at(-1))).concat(bloecke.filter((b) => b.kategorie === 'frei' && blockStart(b) < blockEnde(neu.at(-1)) && blockEnde(b) > blockEnde(neu.at(-1))).map((b) => ({ ...b, start: neu.at(-1).ende }))));
}

function umbau(s, c) {
  const routine = s.hat('Morgenroutine'); const rest = s.hat('Rest');
  const alles = s.hat('alles|(?:ganze[nr]?|komplette[nr]?|gesamte[nr]?) (?:\\p{L}*tag|\\p{L}*plan|tagesablauf|ablauf|programm)|(?:mein\\p{L}* |de[nr] )?(?:tages)?plan');
  const t = new Satz(s.t); const AUSSER = '(?:außer|bis auf|ausgenommen|abgesehen von|nur nicht) (.+)'; const genannt = nimmTage(new Satz(s.t), c.heute);
  const raeumt = rest || t.hat(AUSSER) || (routine && t.hat('nur') && nimmVerschiebung(new Satz(t.t)) === null); // das gilt heute ab jetzt, die Morgenroutine ist schon vorbei
  const w = bereichAus(t, c, { frueh: routine && !raeumt }) ?? { tage: [(routine && !raeumt && c.minute > 600 && !c.bereich ? tagVerschieben(c.heute, 1) : null) ?? c.planTag ?? c.tag ?? c.heute], jede: null };
  const ausser = t.nimm(AUSSER); // erst der Zeitraum: "ausser der Morgenroutine bis Ende der Ferien"
  const wann = gross(wannText(w, c.heute)); const zeig = schau(c, w);
  const ab = (iso) => (iso === c.heute ? c.minute : 0);
  const gut = (r, symbol, text, mehr = {}) => ({ ...fertig({ ...c, zustand: r.zustand, bereich: w.voll ?? w, gross: true, ...mehr.c }, schritt(symbol, text, { zeig, zeilen: mehr.zeilen }), null, mehr.auswahl ?? []) });
  const mitHeute = !w.jede && w.tage.length > 1 && w.tage[0] === c.heute; // heute zaehlt ab jetzt mit
  const wahl = (ohneEssen) => [...(ohneEssen ? [{ text: 'Essen behalten', befehl: `${c.ganz} und das Essen bleibt`, statt: 'ganz' }] : []), ...(mitHeute ? [{ text: 'Heute nicht ändern', befehl: `${c.ganz} und heute bleibt wie es ist`, statt: 'ganz' }] : [])];

  // "... und danach frei": Ab hier ist nichts mehr.
  if (c.ab && !routine && !rest && nurWorte(t.t, 'dann|danach|ist|hab\\p{L}*|ich|es|alles|nur|noch|wieder|sonst|frei|freizeit|nichts|mehr|sein|machen|soll|und|den|ganzen|tag|komplett|für|drin|stehen|steht|kommt|kommen|geplant') && t.hat('frei|freizeit|nichts')) {
    const r = morgenroutine(ersterTag(c, w)); const von = c.geweckt !== undefined && r.length ? Math.max(c.ab, blockEnde(r.at(-1))) : c.ab; // die Morgenroutine nach dem Aufstehen bleibt
    return gut(wendeAn(c, w, (l) => raeumeRest(l, { ab: von, routine: c.geweckt !== undefined, essen: true })), 'sonne', `${wann} ist ab ${uhrText(von)} frei. Essen und Schlafen bleiben.`);
  }
  // "Morgen ab 15 Uhr frei", "am Nachmittag alles loeschen"
  if (!routine && !rest && !ausser && (t.hat('alles') ? t.hat(WEG) : t.hat('frei|nichts'))) {
    const s2 = new Satz(t.t); const tz = nimmTageszeit(s2); const u = nimmUhr(s2, { tageszeit: tz ?? undefined });
    const von = u.start ?? tz?.von ?? null; const bis = u.ende ?? (u.start === null ? tz?.bis : null) ?? 1740;
    if ((von !== null || u.ende !== null) && nurWorte(s2.t, `${WEG}|dann|ist|hab\\p{L}*|ich|es|du|alles|nur|noch|sein|machen|soll|und|den|ganzen|für|mir|bitte|mehr|will|möchte|kannst|kann|mach\\p{L}*|nimm|komplett|was|da|am|geplant|steht|tun|haben|gar`)) {
      const r = wendeAn(c, w, (l, iso) => l.filter((b) => blockStart(b) < Math.max(von ?? 0, ab(iso)) || blockStart(b) >= bis || ['essen', 'schlaf'].includes(b.kategorie) || (blockStart(b) >= 1140 && /bett/i.test(b.titel))).map((b) => (von !== null && blockStart(b) < von && blockEnde(b) > von && !['essen', 'schlaf'].includes(b.kategorie) ? { ...b, ende: zuRohText(von) } : b)));
      return gut(r, 'sonne', `${wann} ist ${bis >= 1740 ? `ab ${uhrText(von ?? 0)}` : `${von !== null ? `von ${uhrText(von)} ` : ''}bis ${uhrText(bis)}`} frei. Essen und Schlafen bleiben.`);
    }
  }
  const blossSpaeter = c.geweckt !== undefined && t.hat('später|früher') && nurWorte(t.t, 'das|dann|und|ist|machen|mach\\p{L}*|soll|ich|es|um|später|früher|stunden?|minuten?|\\d+(?:,\\d+)?');
  if (!blossSpaeter && !routine && !rest && !(alles && (ausser || t.hat('später|früher'))) && !ausser && !(t.hat('nur') && t.hat('sonst nichts'))) return null;
  if (t.hat('(?:tages)?ziele?|timer|farbe|kalender')) return null;

  if (routine && c.geweckt !== undefined && !t.hat(`${WEG}|keine|ohne`)) c = { ...c, zustand: wendeAn(c, w, (l) => mitMorgenroutine(c, l, c.geweckt)).zustand };
  const neu = (b) => Boolean(c.neu?.has(b.id)); // was in diesem Satz schon dazugekommen ist
  const um = nimmVerschiebung(t);
  const anfang = (() => { const r = morgenroutine(ersterTag(c, w)); return r.length ? { von: blockStart(r[0]), bis: blockEnde(r.at(-1)) } : null; })();
  const bleibt = (o) => [anfang && o.routine !== false ? 'die Morgenroutine' : '', o.essen ? 'das Essen' : '', 'das Schlafen'].filter(Boolean);
  const aufzaehlung = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} und ${l.at(-1)}` : l[0]);

  // "Alles ausser Lesen weg", "nur die Morgenroutine und sonst nichts"
  const nur = !ausser && /(?<![\p{L}])nur (?:noch )?(.+?)(?: (?:machen|haben|und sonst nichts|sonst nichts)(?![\p{L}]).*)?$/iu.exec(t.t);
  if ((ausser && (alles || rest || t.hat('nichts|keine?|lösch\\p{L}*'))) || (nur && um === null && (routine || t.hat('sonst nichts')))) {
    const namen = (ausser ? ausser[1] : nur[1]).split(/,|(?<![\p{L}])und(?![\p{L}])/iu).map((x) => x.replace(W('alles|lösch\\p{L}*|weg|sonst nichts|nur|haben|machen|soll|ist|sein|bleib\\p{L}*', 'g'), ' ')).map((x) => (/Morgenroutine/i.test(x) ? 'Morgenroutine' : titelAus(x))).filter(Boolean);
    const mitRoutine = namen.includes('Morgenroutine'); const eigene = namen.filter((n) => n !== 'Morgenroutine');
    if (c.geraeumt && mitRoutine && !eigene.length) return { c: { ...c, bereich: w.voll ?? w }, still: true }; // "... also nur die Morgenroutine": schon geschehen
    const ist = (b) => neu(b) || eigene.some((n) => passtZu(auchSo(b), n) >= 0.6);
    const r = wendeAn(c, w, (l, iso) => raeumeRest(mitRoutine && !ab(iso) ? mitMorgenroutine(c, l) : l, { ab: ab(iso), behalte: ist, routine: mitRoutine }));
    let neuC = { ...c, zustand: r.zustand, bereich: w, imPlan: true };
    const text = `${wann} ist alles weg bis auf ${aufzaehlung([...(mitRoutine ? ['die Morgenroutine'] : []), ...eigene.filter((n) => !/^schlafen$/i.test(n)), 'das Schlafen'])}.`;
    for (const n of eigene) if (!ersterTag(neuC, w).some((b) => passtZu(auchSo(b), n) >= 0.6)) { const e = einplanen(new Satz(`${marke(w)} ${n}`), neuC); if (e?.schritt) neuC = e.c; }
    return gut({ zustand: neuC.zustand }, 'korb', text, { c: { neu: neuC.neu, geraeumt: true }, auswahl: wahl(false) });
  }

  // "... eine Stunde spaeter"
  if (um !== null) {
    if (c.geweckt !== undefined && nurWorte(t.t, 'das|alles|dann|und|ist|machen|mach\\p{L}*|soll|ich|es')) return { c: { ...c, bereich: w.voll ?? w }, still: true };
    const wieviel = `${formatiereDauer(Math.abs(um))} ${um > 0 ? 'später' : 'früher'}`;
    if (routine && !rest) {
      if (c.geweckt !== undefined || c.verschoben) return { c: { ...c, bereich: w.voll ?? w, ab: anfang?.bis ?? c.ab }, still: true }; // mit dem Aufstehen ist sie schon gerueckt
      if (!anfang) return fertig(c, schritt('punkt', `${wann} gibt es keine Morgenroutine.`));
      const r = wendeAn(c, w, (l) => { const m = morgenroutine(l); return m.length ? schlafeBis(l, blockStart(m[0]) + um) : l; });
      const nun = { heute: c.heute, zustand: r.zustand }; const jetzt = morgenroutine(ersterTag(nun, w)); const zeit = routineZeiten(nun, w);
      return gut(r, 'mond', `${wann}: Morgenroutine ${wieviel}${zeit.text}.${faelltWeg(r.weg)}`, { zeilen: zeit.zeilen, c: { verschoben: true, umRoutine: um, ab: jetzt.length ? blockEnde(jetzt.at(-1)) : undefined } });
    }
    if (rest || alles) {
      const schon = c.geweckt !== undefined || c.verschoben;
      const r = wendeAn(c, w, (l, iso) => { const m = new Set(schon || rest ? morgenroutine(l).map((b) => b.id) : []); return verschiebeAlles(l, um, { ab: ab(iso), ohne: (b) => m.has(b.id) || neu(b) }); });
      return gut(r, 'punkt', `${wann} ist ${schon || rest ? 'auch der Rest' : 'alles'} ${wieviel}.`, { c: { verschoben: true } });
    }
  }

  // "Den Rest weg", "nach der Morgenroutine alles frei"
  const nach = t.hat('(?:nach|ab|hinter) (?:der |meiner )?Morgenroutine');
  if (t.hat(WEG) && (rest || (nach && (alles || t.hat('frei|nichts'))))) {
    if (c.geraeumt) return { c: { ...c, bereich: w.voll ?? w }, still: true };
    const essen = Boolean(c.essenBleibt); const spaeter = genannt?.tage.length === 1 && genannt.tage[0] === c.heute;
    const r = wendeAn(c, w, (l, iso) => raeumeRest(c.routineGenannt && !ab(iso) ? mitMorgenroutine(c, l) : l, { ab: ab(iso), behalte: neu, essen }));
    const stehen = [...(c.neu?.size ? ['das Neue'] : []), ...bleibt({ essen, routine: !(w.tage.length === 1 && ab(w.tage[0]) > 600) })];
    return gut(r, 'korb', `${wann} ist ${spaeter ? 'ab jetzt ' : ''}der Rest weg. ${gross(aufzaehlung(stehen))} ${stehen.length > 1 ? 'bleiben' : 'bleibt'}.`, { c: { geraeumt: true }, auswahl: wahl(!essen) });
  }
  if (routine && t.hat(`${WEG}|keine|ohne`) && !nach) {
    const r = wendeAn(c, w, (l, iso) => { const m = new Set(morgenroutine(l).map((b) => b.id)); return l.filter((b) => !m.has(b.id) || blockStart(b) < ab(iso)); });
    return gut(r, 'korb', `${wann} ist ohne Morgenroutine.`);
  }

  // "Morgenroutine um 7", "dann Morgenroutine bis 8"
  if (routine && !nach) {
    const u = nimmUhr(t, { tageszeit: { name: 'frueh' } });
    if (u.start !== null && u.start !== c.geweckt) {
      const r = wendeAn(c, w, (l) => schlafeBis(l, u.start)); const nun = { heute: c.heute, zustand: r.zustand }; const jetzt = morgenroutine(ersterTag(nun, w));
      return gut(r, 'mond', `${wann}: Morgenroutine ab ${uhrText(u.start)}${w.tage.length === 1 && jetzt.length ? ` bis ${uhrText(blockEnde(jetzt.at(-1)))}` : ''}.${faelltWeg(r.weg)}`, { c: { verschoben: true, ab: u.ende ?? (jetzt.length ? blockEnde(jetzt.at(-1)) : undefined) } });
    }
    if (nurWorte(t.t, 'die|meine|ganze|komplette|normale|Morgenroutine|mach\\p{L}*|ich|dann|und|soll|sich|mit|verschieb\\p{L}*|rück\\p{L}*|auch|bleib\\p{L}*|wie|immer|so|ist|kommt|normal|ganz|danach|bis|uhr|\\d+|will|möchte|direkt|dran|zuerst|erst')) {
      if (!anfang) return c.allein ? fertig(c, schritt('punkt', `${wann} gibt es keine Morgenroutine.`)) : { c, still: true };
      const weiter = { ...c, bereich: w.voll ?? w, ab: u.ende ?? anfang.bis };
      return c.allein ? fertig(weiter, schritt('punkt', `${wann}: Die Morgenroutine geht von ${uhrText(anfang.von)} bis ${uhrText(anfang.bis)}.`, { zeig }), null, [{ text: '1 Stunde später', befehl: 'Morgenroutine 1 Stunde später' }]) : { c: weiter, still: true };
    }
  }
  return null;
}

// ===========================================================================
// Training
// ===========================================================================

const SAETZE = '(\\d+) ?(?:x|×|mal|sätze?(?: ?(?:à|a|mit|zu je|je|von|zu))?) ?(\\d+)(?: ?(sekunden|sek|minuten|min|meter|m|km|kilometer|wiederholungen|wdh))?';
const EINHEIT = { sekunden: 'Sek', sek: 'Sek', minuten: 'Min', min: 'Min', meter: 'm', m: 'm', km: 'km', kilometer: 'km' };

function laufen(s, c) {
  if (s.hat('wochenziel|jahresziel|ziel|insgesamt')) return null;
  const km = /(\d+(?:,\d+)?) ?(?:km|kilometer)(?![\p{L}])/iu.exec(s.t);
  const war = s.hat('gelaufen|gejoggt|gerannt'); const lauf = s.hat('lauf|laufen|joggen|eintragen|trag\\p{L}*');
  if (!km || !(war || (lauf && (s.hat('eintragen|trag\\p{L}* .*ein|lauf') || nimmDauer(new Satz(s.t)))))) return null;
  if (!war && (s.hat('will|möchte|werde|morgen|plan|um \\d+|soll\\p{L}*|muss|ziele?|dass|übermorgen|nächste[nr]?|ab (?:jetzt|morgen)|\\p{L}*ferien|täglich') || nimmTage(new Satz(s.t), c.heute)?.jede)) return null;
  const strecke = zahl(km[1]); s.nimm('\\d+(?:,\\d+)? ?(?:km|kilometer)');
  const sek = nimmDauer(s); const w = nimmTage(s, c.heute); const datum = w?.tage[0] ?? c.heute;
  const sekunden = sek ?? vermuteteZeit(strecke, alleLaeufe(c.zustand)[0]);
  if (!(strecke > 0 && strecke <= 200) || datum > c.heute) return null;
  return fertig({ ...c, zustand: speichereLauf(c.zustand, neuerLauf({ datum, km: strecke, sekunden })) }, schritt('laufen', `Lauf eingetragen: ${zahlText(strecke)} km in ${dauerText(sekunden)}${datum === c.heute ? '' : `, ${tagText(datum, c.heute)}`}.${sek ? '' : ' Die Zeit habe ich geschätzt.'}`, { zeig: { seite: 'training', ansicht: 'laufen' } }));
}

function wochenziel(s, c) {
  if (!s.hat('wochenziel') && !(s.hat('pro woche|jede woche|in der woche') && s.hat('kilometer|km') && s.hat('ziel|will|möchte'))) return null;
  const m = /(\d+(?:,\d+)?)/.exec(s.t);
  if (!m) return rueckfrage(c, 'Wie viele Kilometer pro Woche?', [10, 20, 30].map((n) => ({ text: `${n} km`, befehl: `Wochenziel ${n} Kilometer` })));
  return fertig({ ...c, zustand: setzeEinstellung(c.zustand, 'wochenKm', zahl(m[1])) }, schritt('laufen', `Wochenziel: ${zahlText(zahl(m[1]))} km.`, { zeig: { seite: 'training', ansicht: 'laufen' } }));
}

const alleUebungen = (z) => alleWorkouts(z).flatMap((w) => (w.uebungen ?? []).map((u) => ({ w, u })));
const LOESCH = 'lösch\\p{L}*|entfern\\p{L}*|streich\\p{L}*|weg|raus|nimm .* raus|wegnehmen|rausnehmen|ausfallen|fällt .*(?:aus|weg)|absag\\p{L}*|sag\\p{L}* .* ab|abgesagt|kein(?:e|en)? .* mehr|kein(?:e|en)? (?:bock|lust|zeit) (?:mehr )?(?:auf|für|zum)|räum\\p{L}* .* (?:frei|leer)|frei ?räumen|habe? ich (?:heute |morgen )?kein(?:e|en)?|lass\\p{L}* .* (?:weg|ausfallen)|ohne|leer(?:en|machen)?';

function uebung(s, c) {
  const m = new RegExp(`(?<![\\p{L}\\d])${SAETZE}(?![\\p{L}])`, 'iu').exec(s.t);
  const da = finde(alleUebungen(c.zustand), s.t, (x) => x.u.name, 0.7);
  if (da && s.hat(LOESCH) && !s.hat('heute')) {
    return fertig({ ...c, zustand: speichereWorkout(c.zustand, { ...da.eintrag.w, uebungen: da.eintrag.w.uebungen.filter((u) => u.id !== da.eintrag.u.id) }) }, schritt('hantel', `${da.eintrag.u.name} ist aus ${da.eintrag.w.name} gelöscht.`, { zeig: { seite: 'training' } }));
  }
  if (!m && !s.hat('übung') && uhrStellen(s.t).length) return null; // "fueg um 17 Uhr Krafttraining hinzu" ist ein Block im Plan
  if (!m && !s.hat('übung') && !(s.hat('hinzu\\p{L}*|dazu|füg\\p{L}*') && s.hat('training|workout|\\p{L}+training'))) return null;
  const menge = m ? { saetze: Number(m[1]), wiederholungen: Number(m[2]), einheit: EINHEIT[m[3]?.toLowerCase()] ?? 'Wdh' } : { saetze: 3, wiederholungen: 12, einheit: 'Wdh' };
  if (da && m) {
    const u = { ...da.eintrag.u, ...menge };
    return fertig({ ...c, zustand: speichereWorkout(c.zustand, { ...da.eintrag.w, uebungen: da.eintrag.w.uebungen.map((x) => (x.id === u.id ? u : x)) }) }, schritt('hantel', `${u.name}: jetzt ${uebungText(u)}.`, { zeig: { seite: 'training' } }));
  }
  const alle = alleWorkouts(c.zustand);
  const ziel = finde(alle, s.t, (w) => w.name, 0.6)?.eintrag ?? alle.find((w) => w.art === 'kraft') ?? alle[0];
  if (!ziel) return rueckfrage(c, 'Dafür brauchst du zuerst ein Training.', [{ text: 'Krafttraining anlegen', befehl: 'Neues Krafttraining jeden Montag, Mittwoch und Freitag um 17 Uhr' }]);
  s.nimm(SAETZE); s.nimm(`(?:zu |in |bei |beim |zum |für )?(?:mein\\p{L}* |de[nmr] |das )?${ziel.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`); s.nimm('(?:zu |in |bei |beim |zum |ins )?(?:mein\\p{L}* |de[nmr] |das )?(?:training|workout)(?: dazu)?'); s.nimm('(?:als |eine |neue |die )*übung(?: namens)?'); s.nimm('hinzu|dazu'); s.nimm('bei(?: de[nr]| meine[nr])?(?= \\p{L})');
  const name = titelAus(s.t);
  if (!name) return rueckfrage(c, 'Welche Übung?', []);
  const u = neueUebung({ name, ...menge });
  return fertig({ ...c, zustand: speichereWorkout(c.zustand, { ...ziel, uebungen: [...(ziel.uebungen ?? []), u] }) }, schritt('hantel', `${name} (${uebungText(u)}) steht jetzt in ${ziel.name}.`, { zeig: { seite: 'training' } }));
}

function training(s, c) {
  const alle = alleWorkouts(c.zustand);
  const da = s.hat('neue[snr]?') || c.imPlan ? null : finde(alle, s.t, (w) => w.name, s.hat('ab jetzt|ab sofort|immer|nur noch|künftig|verschieb\\p{L}*|änder\\p{L}*') ? 0.6 : 0.9)?.eintrag ?? (alle.length === 1 && s.hat('(?:mein|das|dem|beim) training|trainiere?') ? alle[0] : null);
  // "Trainingsplan: Montag Brust, Mittwoch Beine"
  const paare = s.hat('\\p{L}*training\\p{L}*') ? [...s.t.matchAll(/(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)s? ([\p{L} ]+?)(?=,|;| und | (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|\s*$)/giu)].map((m) => [m[1].toLowerCase().slice(0, 2), titelAus(m[2])]).filter(([, n]) => n) : [];
  if (paare.length > 1) {
    const u = nimmUhr(s, {}); const start = u.start ?? 1020; let z = c.zustand;
    for (const [tag, name] of paare) z = speichereWorkout(z, neuesWorkout({ name, tage: [tag], start: zuRohText(start), ende: zuRohText(u.ende ?? start + 60) }));
    return fertig({ ...c, zustand: z }, schritt('hantel', `${paare.length} Trainings angelegt, je um ${uhrText(start)}.`, { zeilen: paare.map(([tag, text]) => ({ uhr: TAGNAME[tag], text })), zeig: { seite: 'training', ansicht: 'woche' } }));
  }
  const w = nimmTage(s, c.heute); const tageszeit = nimmTageszeit(s);
  if (da && w?.tage.length && s.hat(LOESCH) && !finde(holeTagesplan(c.zustand, w.tage[0]), s.t, auchSo)) return fertig(c, schritt('hantel', `${da.name} steht fest in deinem Trainingsplan. Einen einzelnen Tag kann ich dort nicht streichen, hak es einfach nicht ab.`));
  const lang = nimmDauer(s); const u = nimmUhr(s, { tageszeit });
  if (da && !s.hat('heute') && !(w?.tage.length)) {
    if (s.hat(LOESCH) && (s.hat('trainingsplan|training|workout|ganz|immer|plan') || w?.jede) && !(w?.jede && w.jede.length < da.tage.length)) return fertig({ ...c, zustand: loescheWorkout(c.zustand, da.id) }, schritt('hantel', `${da.name} ist aus deinem Trainingsplan gelöscht.`, { zeig: { seite: 'training' } }));
    if (w?.jede || u.start !== null || lang) {
      const start = u.start ?? zuMinuten(da.start); const dauerMin = u.ende !== null ? u.ende - start : lang ? lang / 60 : zuMinuten(da.ende) - zuMinuten(da.start);
      const tage = !w?.jede ? da.tage : s.hat(LOESCH) ? da.tage.filter((t) => !w.jede.includes(t)) : s.hat('auch|zusätzlich|dazu') ? [...new Set([...da.tage, ...w.jede])] : w.jede;
      const neu = { ...da, tage, start: zuRohText(start), ende: zuRohText(start + dauerMin) };
      return fertig({ ...c, zustand: speichereWorkout(c.zustand, neu) }, schritt('hantel', `${da.name}: ${wannText({ jede: neu.tage }, c.heute)}, ${neu.start} – ${neu.ende}.`, { zeig: { seite: 'training', ansicht: 'woche' } }));
    }
    return null;
  }
  if (!da && w?.jede && (s.hat('\\p{L}*training|workout|trainingsplan') || (c.seite === 'training' && !s.hat('plan')))) {
    s.nimm('(?:in |auf )?(?:mein\\p{L}* |de[nm] )?trainingsplan'); s.nimm('neue[sn]?'); s.nimm('(?:ein )?(?:training|workout)(?: namens)?(?= \\p{L}{3})');
    const name = titelAus(s.t) || 'Training'; const art = taetigkeit(name);
    const start = u.start ?? 1020; const ende = u.ende ?? start + (lang ? lang / 60 : art.kategorie === 'sport' ? art.dauer : 60);
    const neu = neuesWorkout({ name, tage: w.jede, start: zuRohText(start), ende: zuRohText(ende), art: /lauf|jogg|schwimm|rad|ausdauer|cardio/i.test(name) ? 'cardio' : /yoga|dehn/i.test(name) ? 'beweglich' : /verein|fußball|basketball|boxen|judo|karate|tennis/i.test(name) ? 'verein' : 'kraft' });
    return fertig({ ...c, zustand: speichereWorkout(c.zustand, neu) }, schritt('hantel', `${name}: ${wannText(w, c.heute)}, ${neu.start} – ${neu.ende}.`, { zeig: { seite: 'training', ansicht: 'woche' } }), null, [{ text: 'Übung dazu', befehl: 'Füg Liegestütze 3 mal 12 hinzu' }]);
  }
  return null;
}

// ===========================================================================
// Ziele
// ===========================================================================

const STELLE = { erstes: 0, 'erste': 0, ersten: 0, '1.': 0, zweites: 1, zweite: 1, zweiten: 1, '2.': 1, drittes: 2, dritte: 2, dritten: 2, '3.': 2 };
/** "Mathe lernen Zimmer aufraeumen": Nach einem Taetigkeitswort faengt etwas Neues an, ausser es geht mit "mit", "fuer" ... weiter. */
const nachVerb = (t) => t.replace(/(?<![\p{L}])(lernen|üben|aufräumen|lesen|spielen|kochen|schwimmen|joggen|putzen|einkaufen|duschen|zocken|schreiben|malen|trainieren|telefonieren|laufen) (?!(?:mit|für|um|am|an|bei|beim|in|im|nach|vor|von|bis|auf|und|oder|gehen|will|möchte|dann|danach|ist|sind|heute|morgen|eine?|noch|ab|zu)(?![\p{L}])|\d)(?=\p{L})/giu, '$1, ');
const trenne = (t) => nachVerb(t).split(/,|;|(?<![\p{L}])(?:und dann|und|sowie|dann|als (?:erstes|zweites|drittes)|zweitens|drittens|erstens)(?![\p{L}])/iu).map((x) => titelAus(x)).filter(Boolean);

/** Was ist das Ziel, wenn "mach mir", "Tagesziel", "ich soll" und so weiter weg sind? */
const zielWorte = (t) => t
  .replace(W('(?:ein|auf|rein|hin)?(?:schreibst|trägst|setzt|stellst|machst|packst)', 'g'), ' ')
  .replace(W('(?:als |mein\\p{L}* |ein(?:e|en|s)? |neue[snr]? |das |die |der |den |dem |für |zu )*(?:tages)?ziele?[ns]?(?: (?:für|von) (?:mich|mir))?', 'g'), ' ')
  .replace(W('mach(?:e|en|st|t)?(?= (?:mir|dass|für|das|ich)| $|,)|machst|setz(?:e|en|t|st)?|erstell\\p{L}*|trag\\p{L}*|schreib\\p{L}*(?= (?:mir|für|auf|das|dass|rein))|füg\\p{L}*|hinzu\\p{L}*|(?:ein|auf|rein) ?(?:tragen|schreiben)|(?:drin ?|da ?)?stehen|(?:ich |du |er |es )?(?:soll|sollst|sollen|sollte|muss|will|möchte|kann|kannst|werde)(?: ich| du| er)?|dass(?: ich| du)?|mir|und zwar|bitte|sein|ist|sind|lautet|lauten|drin|rein|immer|jeweils|auch|noch|du|ich|ab (?:jetzt|sofort)|davon|gern|gerne', 'g'), ' ')
  .replace(/:/g, ' ').replace(/\s+/g, ' ');

/** "Jeden Tag 5 Kilometer laufen", "in den Ferien als Tagesziel lesen": kommt von allein wieder. */
function dauerziel(s, c, { gemeint = true } = {}) {
  const alle = (c.zustand.dauerziele ?? []).filter((z) => !z.bis || z.bis >= c.heute); const da = finde(alle, s.t, (z) => z.text, 0.6)?.eintrag;
  if (s.hat('nicht mehr|(?:keine?|alle|alles) (?:\\p{L}+ )*(?:tages)?ziele?|lösch\\p{L}*|entfern\\p{L}*|streich\\p{L}*|weg|beend\\p{L}*|stopp\\p{L}*|aufhören')) {
    const weg = da ? [da] : s.hat('alle|alles|keine') || alle.length === 1 ? alle : [];
    if (!weg.length) return alle.length ? rueckfrage(c, 'Welches tägliche Ziel soll weg?', alle.slice(0, 5).map((z) => ({ text: z.text, befehl: `Lösch das Tagesziel jeden Tag ${z.text}` }))) : fertig(c, schritt('ziel', 'Du hast gerade kein Ziel, das wiederkommt.'));
    return fertig({ ...c, zustand: weg.reduce((z, d) => beendeDauerziel(z, c.heute, d.id), c.zustand) }, schritt('korb', `${weg.map((z) => `„${z.text}“`).join(' und ')} kommt nicht mehr von allein.`, { zeig: { tag: c.heute } }));
  }
  const t = new Satz(s.t); const w = nimmTage(t, c.heute); const von = w.jede ? w.ab ?? c.heute : w.tage[0];
  const heutige = zieleFuer(c.zustand, c.heute).map((z) => z.text).filter((x) => x.trim());
  const nochmal = s.hat('wiederhol\\p{L}*|übernimm|übernehm\\p{L}*|kopier\\p{L}*|von heute');
  const texte = (nochmal ? heutige : trenne(zielWorte(t.t))).slice(0, 3).map((x) => x.slice(0, 90));
  if (!texte.length) return gemeint ? rueckfrage(c, nochmal ? 'Heute steht noch kein Ziel da. Was soll es sein?' : `Was soll ${wannText(w, c.heute)} dein Ziel sein?`, []) : null;
  const bereich = { tage: w.jede ?? [...new Set(w.tage.map(wochentagVonIso))], von, bis: w.jede ? null : w.tage.at(-1) };
  let z = c.zustand; for (const text of texte) z = setzeDauerziel(z, { text, ...bereich });
  const voll = von === c.heute && bereich.tage.includes(wochentagVonIso(c.heute)) && texte.some((x) => !zieleFuer(z, c.heute).some((y) => naehe(x, y.text) > 0.9));
  const wann = gross(wannText(w, c.heute));
  return fertig({ ...c, zustand: z, bereich: c.bereich ?? w }, schritt('ziel', `${wann}: ${texte.length > 1 ? `${texte.length} Tagesziele, sie kommen von allein wieder.` : `Tagesziel „${texte[0]}“, es kommt von allein wieder.`}${voll ? ' Heute sind schon drei Ziele da, es geht morgen los.' : ''}`, { zeilen: texte.length > 1 ? texte.map((text, k) => ({ uhr: String(k + 1), text })) : undefined, zeig: { tag: von } }), null,
    gemeint ? [] : [{ text: 'Lieber in den Plan', befehl: `Plan ${w.jede ? wannText(w, c.heute) : marke(w)} ${texte.join(' und ')} in den Plan`, statt: true }]);
}
const MENGE = /(?<![\d,])\d+(?:,\d+)? ?(?:km|kilometer|liegestütze?n?|klimmzüge|kniebeugen|sit-?ups|burpees|seiten?|liter|schritte|vokabeln|gläser)(?![\p{L}])/iu;

function tagesziele(s, c) {
  const wb = nimmTage(new Satz(s.t), c.heute); const wieder = wb && (wb.jede || wb.tage.length > 1);
  const ziel = s.hat('(?:tages)?ziele?') && !s.hat('\\p{L}*jahre?s?(?:ziel\\p{L}*)?|20\\d\\d|wochenziel|vorsatz') && !/§/.test(s.t.replace(/^ ?§[^§]+§/u, ''));
  if (wieder && ziel && !s.hat('ersetz\\p{L}*|tausch\\p{L}*')) return dauerziel(s, c);
  // "Ich soll jeden Tag 5 Kilometer laufen": eine Menge ohne Uhrzeit ist ein Ziel, kein Termin
  if (wieder && !c.geerbt && MENGE.test(s.t) && !/\d ?(?:x|mal|sätze) ?\d/i.test(s.t) && nimmUhr(new Satz(s.t), {}).start === null && !s.hat('\\p{L}*plan|training|workout|trainier\\p{L}*|übung|gelaufen|lösch\\p{L}*|nicht mehr')) return dauerziel(s, c, { gemeint: false });
  const genannt = s.hat('tagesziele?|heutige[nsr]? ziele?|ziele? (?:für |von |ist |sind |ist für )?(?:heute|morgen|den tag|diesen tag)|(?:heute|morgen) (?:ist |sind )?(?:mein|meine) (?:\\d+ )?ziele?|3 ziele|\\d (?:sachen|dinge) (?:schaffen|erledigen|machen)|heute .*schaffen');
  const nr = /(?<![\p{L}\d])(erste[sn]?|zweite[sn]?|dritte[sn]?|[123]\.) ziel|ziel (?:nummer )?([123])(?![\p{L}\d])/iu.exec(s.t);
  if (!genannt && !nr && !(s.hat('ziele?') && s.hat('heute|morgen') && !s.hat('jahr\\p{L}*'))) return null;
  const w = nimmTage(s, c.heute); const iso = w?.tage[0] ?? c.heute;
  const i = nr ? (nr[2] ? Number(nr[2]) - 1 : STELLE[nr[1].toLowerCase()]) : null;
  const jetzt = zieleFuer(c.zustand, iso); const tag = gross(tagText(iso, c.heute)); const zeig = { tag: iso };
  if (s.hat('erledigt|geschafft|fertig|erreicht|abhaken')) {
    const j = i ?? jetzt.findIndex((z) => z.text && naehe(z.text, s.t) > 0.5); const welche = j >= 0 ? [j] : s.hat('alle') ? [0, 1, 2] : [];
    const zu = welche.filter((k) => jetzt[k].text); if (!zu.length) return fertig(c, schritt('ziel', 'Welches Ziel meinst du? Sag zum Beispiel: Ziel 1 erledigt.'));
    return fertig({ ...c, zustand: zu.reduce((z, k) => setzeZiel(z, iso, k, { erledigt: true }), c.zustand) }, schritt('haken', `Geschafft: ${zu.map((k) => jetzt[k].text).join(', ')}.`, { zeig }));
  }
  if (s.hat('lösch\\p{L}*|entfern\\p{L}*|leer\\p{L}*|weg') && !s.hat('und (?:setz|trag|schreib)')) {
    const welche = i !== null ? [i] : [0, 1, 2];
    return fertig({ ...c, zustand: welche.reduce((z, k) => setzeZiel(z, iso, k, { text: '', erledigt: false }), c.zustand) }, schritt('ziel', i !== null ? `Ziel ${i + 1} ist leer.` : `${tag}: Tagesziele sind leer.`, { zeig }));
  }
  const alleNeu = s.hat('neue ziele|erneuer\\p{L}*|änder\\p{L}*|ersetz\\p{L}*|(?:ziele|ziel) (?:für (?:heute|den tag) )?(?:sind|lauten)|meine 3 ziele');
  let t = s.t.replace(W('(?:ich )?(?:will |möchte |muss )?(?:ich )?(?:heute )?\\d (?:sachen|dinge) (?:schaffen|erledigen|machen)|(?:will|möchte|muss) ich|schaffen', 'g'), ' ').replace(/[123]\.(?= ziel)/g, ' ').replace(W('erste[sn]?|zweite[sn]?|dritte[sn]?(?= ziel)', 'g'), ' ');
  t = t.replace(W('(?:als |meine?[ns]? |die |das |ein(?:en|s)? |neue[sn]? |\\d+ |heutige[ns]? |für heute |von heute )*(?:tages)?ziele?(?: (?:nummer )?[123](?!\\d))?(?: (?:für (?:heute|den tag|diesen tag)|heute))?(?: (?:sind|ist|lauten|lautet|soll|sollen|wird|auf|zu))?(?: (?:sein|dass))?', 'g'), ' ').replace(W('erneuer\\p{L}*|änder\\p{L}*|ersetz\\p{L}*', 'g'), ' ').replace(/:/g, ' ');
  const neu = trenne(t).slice(0, 3);
  if (!neu.length) return rueckfrage(c, i !== null ? `Was soll Ziel ${i + 1} sein?` : 'Was sind deine Ziele für heute?', []);
  let z = c.zustand;
  if (i !== null) z = setzeZiel(z, iso, i, { text: neu[0].slice(0, 90), erledigt: false });
  else if (alleNeu || neu.length > 1) [0, 1, 2].forEach((k) => { z = setzeZiel(z, iso, k, { text: (neu[k] ?? '').slice(0, 90), erledigt: false }); });
  else { const frei = [jetzt.findIndex((x) => !x.text.trim()), jetzt.findIndex((x) => x.erledigt), 2].find((k) => k >= 0); z = setzeZiel(z, iso, frei, { text: neu[0].slice(0, 90), erledigt: false }); }
  return fertig({ ...c, zustand: z }, schritt('ziel', neu.length > 1 ? `${tag}: ${neu.length} Tagesziele gesetzt.` : `${tag}: Tagesziel „${neu[0]}“.`, { zeilen: neu.length > 1 ? neu.map((text, k) => ({ uhr: String(k + 1), text })) : undefined, zeig }));
}

const BEREICH = [['sport', /lauf|jogg|km|kilometer|sport|training|liegestütz|klimmz|abnehm|muskel|kilo|schwimm|marathon|fußball/i], ['schule', /schule|note|schnitt|abi|mathe|englisch|lernen|zeugnis|klausur|vokabel/i], ['business', /geld|euro|verdien|business|kunden|follower|abonnent|verkauf|spare/i], ['kopf', /buch|bücher|lesen|sprache|meditier|klavier|gitarre|instrument/i], ['familie', /familie|freund|oma|opa|mama|papa/i]];

function jahresziel(s, c) {
  const jahr = /(?<!\d)(20\d\d)(?!\d)/.exec(s.t)?.[1]; const dieses = Number(c.heute.slice(0, 4));
  const j = jahr ? Number(jahr) : s.hat('nächste[sn]? jahr') ? dieses + 1 : dieses;
  const alle = zieleImJahr(c.zustand, j); const da = finde(alle, s.t, (z) => z.titel, 0.6)?.eintrag;
  const wort = s.hat('jahresziele?|ziele? (?:für |von )?(?:dieses |das |nächste[sn]? )?(?:jahr|20\\d\\d)|(?:dieses|diesem|nächstes|nächsten|im|für das) jahr|für 20\\d\\d|vorsatz|vorsätze');
  if (!wort && !da && c.seite !== 'ziele' && s.hat('ziele?')) {
    const t = titelAus(s.t.replace(W('(?:mein\\p{L}* |ein(?:en|s)? |neue[snr]? |das |die |als )*ziele?(?: (?:ist|sind|auf|zu))?|(?:ich )?(?:will|möchte)|(?:ver)?änder\\p{L}*|erneuer\\p{L}*|setz\\p{L}*', 'g'), ' '));
    if (!t) return rueckfrage(c, 'Welche Ziele meinst du?', [{ text: 'Tagesziele ansehen', befehl: 'Öffne heute' }, { text: 'Jahresziele ansehen', befehl: 'Öffne Ziele' }]);
    return rueckfrage(c, `„${t}“: für heute oder für ${j}?`, [{ text: 'Für heute', befehl: `Tagesziel: ${t}` }, { text: `Für ${j}`, befehl: `Jahresziel ${j}: ${t}` }]);
  }
  if (!wort && !(da && s.hat('ziele?')) && !(da?.art === 'zahl' && s.hat('plus|mehr|dazu|weitere[sn]?|gelesen|geschafft|stand')) && !(c.seite === 'ziele' && s.hat('ziele?'))) return null;
  const zeig = { jahr: j };
  s.nimm('(?:für |von |in |im jahr )?20\\d\\d'); s.nimm('(?:für |in |bis ende )?(?:dieses|nächstes|das|diesem|nächsten) jahr(?:es)?|im jahr');
  const tausch = /(?:ersetz\p{L}*|tausch\p{L}*|änder\p{L}*|mach\p{L}*) (.+?) (?:durch|gegen|zu|in) (.+)/iu.exec(s.t);
  if (tausch && da && !/^\s*\d+(?:,\d+)?\s*$/.test(tausch[2])) { const titel = titelAus(tausch[2].replace(W('ziele?', 'g'), ' ')); return fertig({ ...c, zustand: speichereJahresziel(c.zustand, j, { ...da, titel, ...zahlAus(titel), erledigt: false }) }, schritt('ziel', `Aus „${da.titel}“ wird „${titel}“.`, { zeig })); }
  if (da && s.hat(LOESCH)) return fertig({ ...c, zustand: loescheJahresziel(c.zustand, j, da.id) }, schritt('ziel', `„${da.titel}“ ist gelöscht.`, { zeig }));
  if (da) {
    const m = /(?<![\d,])(\d+(?:,\d+)?)(?![\d,])/g; const zahlen = [...s.t.matchAll(m)].map((x) => zahl(x[1])).filter((n) => !(da.titel.match(/\d+(?:,\d+)?/g) ?? []).includes(zahlText(n)));
    if (s.hat('erledigt|geschafft|fertig|erreicht|abgehakt') && !zahlen.length) return fertig({ ...c, zustand: da.erledigt ? c.zustand : schalteJahresziel(c.zustand, j, da.id) }, schritt('pokal', `Jahresziel geschafft: ${da.titel}!`, { zeig }));
    if (da.art === 'zahl') {
      const n = zahlen.at(-1);
      if (s.hat('plus|mehr|dazu|weitere[sn]?|noch|gelesen|hab\\p{L}*') && !s.hat('ziel (?:auf|ist)|änder\\p{L}*')) { const stand = da.stand + (n ?? 1); return fertig({ ...c, zustand: setzeStand(c.zustand, j, da.id, stand) }, schritt('ziel', `${da.titel}: ${zahlText(stand)} von ${zahlText(da.ziel)} ${da.einheit}.`, { zeig })); }
      if (n !== undefined && s.hat('stand|stehe|steht|bin bei|sind es')) return fertig({ ...c, zustand: setzeStand(c.zustand, j, da.id, n) }, schritt('ziel', `${da.titel}: ${zahlText(n)} von ${zahlText(da.ziel)} ${da.einheit}.`, { zeig }));
      if (n !== undefined) { const titel = da.titel.replace(new RegExp(`(?<!\\d)${String(da.ziel).replace('.', ',')}(?!\\d)`), zahlText(n)); return fertig({ ...c, zustand: speichereJahresziel(c.zustand, j, { ...da, titel, ziel: n, erledigt: false }) }, schritt('ziel', `Neues Ziel: ${titel}${titel === da.titel ? ` (${zahlText(n)} ${da.einheit})` : ''}.`, { zeig })); }
    }
    if (!s.hat('neue[sn]?')) return fertig(c, schritt('ziel', `„${da.titel}“ steht schon bei deinen Zielen für ${j}.`, { zeig }));
  }
  const titel = titelAus(s.t.replace(W('(?:als |mein\\p{L}* |ein(?:en|s)? |neue[snr]? |das |die )*(?:jahres)?ziele?(?: (?:ist|sind|für))?(?: dass| es,?)?|vorsatz|vorsätze|erneuer\\p{L}*|hinzu|insgesamt', 'g'), ' ').replace(/:/g, ' '));
  if (!titel) return rueckfrage(c, `Was ist dein Ziel für ${j}?`, []);
  const neu = neuesJahresziel({ titel, bereich: BEREICH.find(([, m]) => m.test(titel))?.[0] ?? 'sonst', ...zahlAus(titel) });
  return fertig({ ...c, zustand: speichereJahresziel(c.zustand, j, neu) }, schritt('ziel', `Neues Ziel für ${j}: ${titel}.`, { zeig }));
}
/** "300 km laufen" ist ein Ziel zum Zaehlen. */
function zahlAus(titel) {
  const m = /(?<![\d,])(\d+(?:,\d+)?) ?(km|kilometer|bücher|euro|€|stunden|mal|kilo|kg|seiten|tage|\p{Lu}\p{L}+)/u.exec(titel);
  return m && zahl(m[1]) > 1 ? { art: 'zahl', ziel: zahl(m[1]), einheit: { kilometer: 'km', mal: 'Mal', euro: '€' }[m[2].toLowerCase()] ?? m[2] } : {};
}

// ===========================================================================
// Kalender
// ===========================================================================

const ARTWORT = [['geburtstag', /geburtstag(?!s?-?(?:party|feier))/i], ['arbeit', /klassenarbeit|klausur|schularbeit|vokabeltest|\btest\b|prüfung|mathearbeit|deutscharbeit|englischarbeit|\p{L}+arbeit\b/iu], ['reise', /urlaub|reise|flug|ausflug|klassenfahrt|fliege/i], ['sport', /wettkampf|turnier|spiel gegen|marathon|meisterschaft/i]];
const TERMINWORT = '\\p{L}*arzt\\p{L}*|friseur\\p{L}*|klassenarbeit|klausur|schularbeit|\\p{L}+test|test|prüfung|\\p{L}+arbeit|urlaub|ausflug|klassenfahrt|turnier|wettkampf|hochzeit|konzert|impf\\p{L}*|vorspiel|elternabend|elternsprechtag|geburtstag\\p{L}*|abgabe|taufe|konfirmation|flug';

function kalender(s, c) {
  const klar = s.hat('kalender|termine?|markier\\p{L}*|geburtstag\\p{L}*');
  if (!klar && !s.hat(TERMINWORT) && s.hat('trag\\p{L}*') && (c.imPlan || (taetigkeit(s.t).bekannt && uhrStellen(s.t).length))) return null; // "trag um 9 Fruehstueck ein" gehoert in den Plan
  const probe = new Satz(s.t); const wann0 = nimmTage(probe, c.heute); const spaeter = wann0?.tage.length && wann0.tage[0] > c.heute;
  const fach = spaeter && /(?<![\p{L}])schreiben? (?:ich |wir )?.*?(?<![\p{L}])(mathe|deutsch|englisch|französisch|latein|spanisch|physik|chemie|bio|biologie|geschichte|erdkunde|politik|religion|musik|informatik)(?![\p{L}])/iu.exec(s.t);
  const eintragen = Boolean(fach) || s.hat('trag\\p{L}* .*ein|eintragen|notier\\p{L}*|merk\\p{L}*|schreib\\p{L}* .*(?:auf|ein)') && spaeter && !s.hat('\\p{L}*plan');
  if (!klar && !eintragen && !(spaeter && s.hat(TERMINWORT) && !s.hat('\\p{L}*plan|lern\\p{L}*|üben|für die'))) return null;
  if (s.hat(LOESCH) || (s.hat('verschieb\\p{L}*|verleg\\p{L}*') && !s.hat('dass|trag\\p{L}*|eintragen|schreib\\p{L}*'))) return null;
  const w = nimmTage(s, c.heute);
  const art = fach ? 'arbeit' : ARTWORT.find(([, m]) => m.test(s.t))?.[0] ?? 'termin';
  const tageszeit = nimmTageszeit(s); nimmDauer(s); const u = nimmUhr(s, { tageszeit });
  let titel;
  if (fach && !/(?:arbeit|test|klausur)/i.test(s.t)) titel = `${gross(fach[1])}arbeit`;
  else if (art === 'geburtstag') {
    s.t = s.t.replace(/(\p{Lu}\p{L}{2,}?)(?<!a|u|i|s)s geburtstag/iu, '$1 Geburtstag');
    s.nimm('geburtstag(?:s(?:feier|party))? (?:von|für) '); s.nimm('(?:hat |ist |feiert )?(?:der |ihren |seinen |ein(?:en)? )?geburtstag'); while (s.nimm('hat|feiert|ist|wird|von')) { /* uebrig bleibt der Name */ }
    const name = titelAus(s.t); titel = name ? `Geburtstag ${name.replace(/^(Mein|Meine|Meiner|Meinem) /, '')}` : 'Geburtstag';
  } else titel = (art === 'termin' ? (x) => x : (x) => x.replace(/ (?:fahren|schreiben|fliegen|machen)$/, ''))(titelAus(s.t.replace(W('markier\\p{L}*|(?:neue[nr]? |ein(?:en)? )?(?:termin|eintrag)', 'g'), ' ')));
  if (!w || !w.tage.length) return titel && w?.jede ? null : rueckfrage(c, titel ? `An welchem Tag ist ${titel}?` : 'Was soll in den Kalender, und wann?', titel ? [{ text: 'Heute', befehl: `Trag im Kalender heute ein: ${titel}` }, { text: 'Morgen', befehl: `Trag im Kalender morgen ein: ${titel}` }] : []);
  if (!titel) return rueckfrage(c, `Was ist ${tagText(w.tage[0], c.heute)}?`, []);
  const [a, z] = [w.tage[0], w.tage.at(-1)]; const lang = w.tage.length > 1;
  const neu = neuerTermin({ datum: a, titel: titel.slice(0, 60), art, uhrzeit: u.start !== null && u.start < 1440 ? uhrText(u.start) : '', notiz: lang ? `bis ${tagText(z, '').replace('am ', '')}` : '' });
  const auchPlan = u.start !== null && art !== 'geburtstag' && !lang && a !== c.heute;
  return fertig({ ...c, zustand: speichereTermin(c.zustand, neu), letzter: { art: 'termin', id: neu.id } }, schritt('kalender', `${titel}: ${wannText(w, c.heute)}${neu.uhrzeit ? `, ${neu.uhrzeit} Uhr` : ''} im Kalender.`, { zeig: { kalender: a } }), null, auchPlan ? [{ text: 'Auch in den Plan', befehl: `Plan ${tagDatum(a)} um ${neu.uhrzeit} ${titel}` }] : []);
}
const tagDatum = (iso) => `am ${Number(iso.slice(8))}.${Number(iso.slice(5, 7))}.${iso.slice(0, 4)}`;

// ===========================================================================
// Aufgaben
// ===========================================================================

function aufgabe(s, c) {
  if (!s.hat('erinner\\p{L}*|aufgaben?|to ?-?do\\p{L}*|nicht vergessen|vergiss nicht|darf .* nicht vergessen|daran denken|einkaufsliste') || s.hat(LOESCH)) return null;
  const w = nimmTage(s, c.heute); const iso = w?.tage[0] ?? c.heute; const tageszeit = nimmTageszeit(s);
  const u = nimmUhr(s, { tageszeit, ab: iso === c.heute ? c.minute : undefined });
  const texte = trenneAufgaben(s.t.replace(W('erinner\\p{L}*(?: mich)?(?: bitte)?(?: daran)?|(?:als |neue |eine |auf (?:die|meine) )*(?:aufgaben?|to ?-?do\\p{L}*)(?:liste)?|nicht vergessen|vergiss nicht|ich darf|einkaufsliste', 'g'), ' ').replace(/:/g, ' '));
  if (!texte.length) return rueckfrage(c, 'Was soll auf die Liste?', []);
  if (u.start !== null) {
    const b = baueBlock({ titel: texte.join(', '), start: u.start, ende: u.ende ?? u.start + 10, abhakbar: true, erinnerung: true });
    return fertig({ ...c, zustand: aendereTag(c.zustand, iso, (l) => setzeEin(l, b)) }, schritt('glocke', `${b.titel}: ${tagText(iso, c.heute)} um ${uhrText(u.start)} im Plan.`, { zeig: { tag: iso } }));
  }
  let z = c.zustand; for (const t of texte) z = fuegeAufgabeHinzu(z, iso, t).zustand;
  return fertig({ ...c, zustand: z }, schritt('liste', `${texte.join(', ')}: steht ${tagText(iso, c.heute)} bei den Aufgaben.`, { zeig: { tag: iso } }));
}
const trenneAufgaben = (t) => t.split(/,|;/).flatMap((x) => (/(?<![\p{L}])und(?![\p{L}])/iu.test(x) && x.trim().split(' ').length > 5 ? x.split(/(?<![\p{L}])und(?![\p{L}])/iu) : [x])).map((x) => titelAus(x)).filter(Boolean);

// ===========================================================================
// Verschieben, Loeschen, Abhaken
// ===========================================================================

/** Sucht, was gemeint ist: Block an diesem Tag, Termin oder Training. */
function suche(c, text, iso, { ab = 0.55 } = {}) {
  if (c.letzter && W('das|es|ihn|sie|er|der|die|den termin').test(text) && titelAus(text.replace(W(`verschieb\\p{L}*|verleg\\p{L}*|schieb\\p{L}*|${LOESCH}`, 'g'), ' ')).length < 4) {
    if (c.letzter.art === 'termin') { const t = c.zustand.termine.find((x) => x.id === c.letzter.id); if (t) return { termin: t }; }
    if (c.letzter.art === 'weg') return { block: c.letzter.block, iso: c.letzter.iso }; // eben gestrichen: "der ist jetzt am Freitag"
    if (c.letzter.art === 'block') { const b = holeTagesplan(c.zustand, c.letzter.iso).find((x) => x.id === c.letzter.id); if (b) return { block: b, iso: c.letzter.iso }; }
  }
  const block = finde(holeTagesplan(c.zustand, iso), text, auchSo, ab);
  const termin = finde(kommendeTermine(c.zustand, c.heute, 366), text, (k) => k.termin.titel, ab);
  const workout = finde(alleWorkouts(c.zustand), text, (w) => w.name, 0.6);
  if (termin && (!block || termin.wert > block.wert || W('termin|kalender').test(text))) return { termin: termin.eintrag.termin, am: termin.eintrag.iso };
  if (block) return { block: block.eintrag, iso };
  return workout ? { workout: workout.eintrag } : null;
}

function verschieben(s, c) {
  const um = nimmVerschiebung(s);
  if (um === null && !s.hat('verschieb\\p{L}*|verschoben|verleg\\p{L}*|verlegt|schieb\\p{L}*|rück\\p{L}*|statt um|erst um|doch (?:lieber |erst )?(?:um|am)|ist jetzt (?:um|am)|(?:der|die|das|er|sie|es) (?:ist|findet|kommt) (?:jetzt |dafür |dann |erst )?(?:am|um)|auf \\d{1,2}(?::\\d\\d)? uhr')) return null;
  // Links steht, was und woher, rechts wohin.
  const m = /^(.*?)(?<![\p{L}])(?:auf|nach|zu|lieber|jetzt|erst|doch|dafür|ist)(?![\p{L}])(?!.*(?<![\p{L}])auf(?![\p{L}]))(.*)$/iu.exec(s.t);
  const [links, rechts] = um === null && m ? [new Satz(m[1]), new Satz(m[2])] : [new Satz(s.t), new Satz('')];
  const von = nimmTage(links, c.heute); nimmUhr(links, {}); const nachTag = nimmTage(rechts, c.heute); const tageszeit = nimmTageszeit(rechts) ?? nimmTageszeit(links);
  const iso = von?.tage[0] ?? (nachTag?.tage.length && !holeTagesplan(c.zustand, c.heute).some((b) => passtZu(auchSo(b), s.t) > 0.55) ? tagMit(c, links.t) : null) ?? c.heute;
  const was = suche(c, `${links.t} ${rechts.t}`, iso) ?? (von ? null : suche(c, links.t, tagMit(c, links.t) ?? iso)); // steht es an dem genannten Tag nicht, dann auch nicht woanders aendern
  if (!was) return /verschieb|verleg/i.test(s.t) ? fertig(c, schritt('punkt', `„${titelAus(links.t.replace(W('verschieb\\p{L}*|verleg\\p{L}*'), ' ')) || 'Das'}“ finde ich nicht im Plan oder Kalender.`)) : null;
  const art = was.block ? { abends: istAbends(was.block.titel) } : {};
  const u = nimmUhr(rechts, { tageszeit, ...art, ab: !nachTag && iso === c.heute && !von?.jede && !(von?.tage.length > 1) ? c.minute : undefined });
  if (was.termin) {
    const neu = { ...was.termin, datum: nachTag?.tage[0] ?? was.termin.datum, uhrzeit: um !== null && was.termin.uhrzeit ? uhrText(zuMinuten(was.termin.uhrzeit) + um) : u.start !== null ? uhrText(u.start) : was.termin.uhrzeit };
    if (neu.datum === was.termin.datum && neu.uhrzeit === was.termin.uhrzeit) return rueckfrage(c, `Auf wann soll ich ${was.termin.titel} verschieben?`, []);
    return fertig({ ...c, zustand: speichereTermin(c.zustand, neu) }, schritt('kalender', `${neu.titel}: jetzt ${tagText(neu.datum, c.heute)}${neu.uhrzeit ? `, ${neu.uhrzeit} Uhr` : ''}.`, { zeig: { kalender: neu.datum } }));
  }
  if (was.workout) {
    if (u.start === null && um === null) return null;
    const start = um !== null ? zuMinuten(was.workout.start) + um : u.start; const neu = { ...was.workout, start: zuRohText(start), ende: zuRohText(start + zuMinuten(was.workout.ende) - zuMinuten(was.workout.start)) };
    return fertig({ ...c, zustand: speichereWorkout(c.zustand, neu) }, schritt('hantel', `${neu.name}: jetzt ${neu.start} – ${neu.ende}.`, { zeig: { seite: 'training', ansicht: 'woche' } }));
  }
  const b = was.block; const lang = blockEnde(b) - blockStart(b); const ziel = nachTag?.tage[0] ?? was.iso;
  if ((von?.tage.length > 1 || von?.jede) && !nachTag && (um !== null || u.start !== null)) {
    const r = wendeAn(c, von, (l, tag) => { const x = finde(l, b.titel, (y) => y.titel, 0.9)?.eintrag; if (!x) return l; const a = um !== null ? blockStart(x) + um : u.start; if (tag === c.heute && Math.min(a, blockStart(x)) < c.minute) return l; return setzeEin(l.filter((y) => y.id !== x.id), { ...x, start: zuRohText(a), ende: zuRohText(Math.min(1740, a + blockEnde(x) - blockStart(x))) }); });
    const a = um !== null ? blockStart(b) + um : u.start;
    return fertig({ ...c, zustand: r.zustand, bereich: von }, schritt('punkt', `${b.titel}: ${wannText(von, c.heute)}, ${uhrText(a)} – ${uhrText(a + lang)}.`, { zeig: von.jede ? undefined : { tag: von.tage[0] } }));
  }
  let start = um !== null ? blockStart(b) + um : u.start;
  if (start === null && ziel === was.iso && !tageszeit) return rueckfrage(c, `Auf wann soll ich ${b.titel} verschieben?`, [{ text: '1 Stunde später', befehl: `${b.titel} 1 Stunde später` }, { text: 'Morgen', befehl: `Verschieb ${b.titel} auf morgen` }]);
  let z = aendereTag(c.zustand, was.iso, (l) => (ziel === was.iso ? l.filter((x) => x.id !== b.id) : ohneLeereWege(l, l.filter((x) => x.id !== b.id))));
  if (start === null && !tageszeit && (ziel !== c.heute || blockStart(b) > c.minute) && !holeTagesplan(z, ziel).some((x) => ['schule', 'kurs', 'schlaf'].includes(x.kategorie) && blockStart(x) < blockEnde(b) && blockEnde(x) > blockStart(b))) start = blockStart(b);
  if (start === null) { const t = taetigkeit(b.titel); start = findePlatz(holeTagesplan(z, ziel), lang, { ...t, ...(tageszeit ?? {}), eng: Boolean(tageszeit), ab: ziel === c.heute ? c.minute : 0 })?.start ?? blockStart(b); }
  if (start < 300) start += 1440;
  const neu = { ...b, start: zuRohText(start), ende: zuRohText(Math.min(1740, start + lang)) };
  z = aendereTag(z, ziel, (l) => setzeEin(l, neu));
  return fertig({ ...c, zustand: z, ab: blockEnde(neu), planTag: ziel, letzter: { art: 'block', id: b.id, iso: ziel } }, schritt('punkt', `${b.titel}: jetzt ${tagText(ziel, c.heute)}, ${spanne(neu)}.`, { zeig: { tag: ziel } }));
}
/** Der naechste Tag, an dem so etwas im Plan steht. */
function tagMit(c, text) { for (let i = 0; i < 8; i += 1) { const iso = tagVerschieben(c.heute, i); if (finde(holeTagesplan(c.zustand, iso), text, auchSo)) return iso; } return null; }

/** "Joggen eine halbe Stunde laenger" */
function laenge(s, c) {
  if (!s.hat('länger|kürzer')) return null;
  const sek = nimmDauer(s); if (!sek) return null;
  const um = Math.round(sek / 60) * (s.hat('kürzer') ? -1 : 1); s.nimm('länger|kürzer');
  const w = nimmTage(s, c.heute); if (w?.jede) return null;
  const tage = w?.tage.length ? w.tage : [c.planTag ?? c.tag ?? c.heute]; const was = suche(c, s.t, tage[0]); if (!was?.block) return null;
  let z = c.zustand; let neu = null;
  for (const d of tage) { const da = holeTagesplan(z, d); const b = finde(da, was.block.titel, (x) => x.titel, 0.9)?.eintrag; if (!b) continue; const n = { ...b, ende: zuRohText(Math.min(1740, Math.max(blockStart(b) + 5, blockEnde(b) + um))) }; neu ??= n; z = aendereTag(z, d, (l) => setzeEin(l.filter((x) => x.id !== b.id), n)); }
  return neu && fertig({ ...c, zustand: z, letzter: { art: 'block', id: neu.id, iso: tage[0] } }, schritt('punkt', `${neu.titel}: ${wannText({ tage }, c.heute)}, ${spanne(neu)}.`, { zeig: { tag: tage[0] } }));
}

/** "statt Joggen gehe ich schwimmen", "ersetz Joggen durch Schwimmen", "mach aus Joggen Lesen" */
function tauschen(s, c) {
  const m = /(?:ersetz\p{L}*|tausch\p{L}*) (.+?) (?:durch|gegen|mit) (.+)/iu.exec(s.t) ?? /mach\p{L}* aus (?:de[mr] |meine[mr] )?(.+?) (?:jetzt |lieber |ein(?:e|en)? )(.+)/iu.exec(s.t) ?? /(?:an)?statt (?:de[ms] |zum |zu )?(\S+(?: \S+)??),? ((?:lieber |heute |morgen |will |möchte |gehe? |mache? |ich |wir |lern|les|schwimm|spiel|treff).+)/iu.exec(s.t);
  const sondern = /(?:nicht|kein(?:e|en)?) (.+?),? sondern (.+)/iu.exec(s.t);
  const aus = m ? null : /mach\p{L}* aus (?:de[mr] |meine[mr] )?(.+)/iu.exec(s.t);
  if (aus) { const worte = aus[1].trim().split(' '); for (let i = worte.length - 1; i > 0; i -= 1) { const b = finde(holeTagesplan(c.zustand, nimmTage(new Satz(s.t), c.heute)?.tage[0] ?? c.heute), worte.slice(0, i).join(' '), auchSo, 0.9); if (b) return tauschen(new Satz(`ersetz ${worte.slice(0, i).join(' ')} durch ${worte.slice(i).join(' ')}`), c); } }
  const n = m ? null : sondern ? [s.t, sondern[2], sondern[1]] : /(.+?) (?:an)?statt (?:de[ms] |zum |zu )?(.+)/iu.exec(s.t);
  if (!m && !n) return null;
  const [altText, neuText] = m ? [m[1], m[2]] : [n[2], n[1]];
  const w = nimmTage(new Satz(s.t), c.heute); const iso = w?.tage[0] ?? c.heute;
  const alt = finde(holeTagesplan(c.zustand, iso), altText, auchSo)?.eintrag;
  const t = new Satz(neuText); nimmTage(t, c.heute); const lang = nimmDauer(t); const u = nimmUhr(t, { ab: iso === c.heute ? c.minute : undefined }); const titel = titelAus(t.t);
  if (!alt || !titel) return null;
  const start = u.start ?? blockStart(alt); const art = artVon(c, titel);
  const neu = baueBlock({ titel, kategorie: art.kategorie, abhakbar: art.abhakbar, start, ende: u.ende ?? start + (lang ? Math.round(lang / 60) : u.start !== null ? art.dauer : blockEnde(alt) - blockStart(alt)) });
  return fertig({ ...c, zustand: aendereTag(c.zustand, iso, (l) => setzeEin(ohneLeereWege(l, l.filter((x) => x.id !== alt.id)), neu)), letzter: { art: 'block', id: neu.id, iso } }, schritt('punkt', `${titel} statt ${alt.titel}: ${tagText(iso, c.heute)}, ${spanne(neu)}.`, { zeig: { tag: iso } }));
}

function loeschen(s, c) {
  const nichts = s.hat('(?:gar )?nichts (?:machen|tun|vor\\p{L}*)|gar nichts|nichts(?: mehr)?(?= $)|(?:ganz|komplett) frei (?:haben|machen|nehmen)|faulenzen');
  if (s.hat('(?:geh|ging|fahr|spiel|will|möchte|treff)\\p{L}* .*(?:raus|weg)') && !s.hat('lösch\\p{L}*|streich\\p{L}*|entfern\\p{L}*|nimm|mach\\p{L}*|soll|ausfallen|haben')) return null; // "ich gehe mit Freunden raus"
  const schwach = !s.hat(LOESCH) && !nichts; // nur "kein Joggen": gilt, wenn es so etwas gibt
  if (schwach && !s.hat('kein(?:e|en|er)?|nicht(?: mehr)?')) return null;
  const w = nimmTage(s, c.heute); const iso = w?.tage[0] ?? c.tag ?? c.heute;
  const t = s.t.replace(W('(?:fällt|fallen|fiel) (.*?) ?(?:aus|weg)'), '$1').replace(W(`${LOESCH.replace(/ \.\* /g, ' ')}|kein(?:e|en|er)?|nicht(?: mehr)?`, 'g'), ' ');
  const mehrere = t.split(/,|(?<![\p{L}])und(?![\p{L}])/iu).filter((x) => titelAus(x).length > 2); // "Joggen und Verein raus"
  if (mehrere.length > 1 && !nichts && !s.hat('alles|ziele?|aufgaben?|termine?')) {
    const tage = w?.jede ? null : w?.tage.length ? w.tage : [iso]; const weg = new Set(); let z = c.zustand;
    const ohne = (l) => l.filter((b) => { const m = mehrere.some((x) => passtZu(auchSo(b), x) >= 0.6); if (m && b.kategorie !== 'weg') weg.add(b.titel); return !m; });
    if (tage) for (const d of tage) z = aendereTag(z, d, (l) => ohneLeereWege(l, ohne(l))); else for (const d of w.jede) z = aendereWoche(z, w.ab ?? c.heute, d, (l) => ohneLeereWege(l, ohne(l)));
    if (weg.size > 1) return fertig({ ...c, zustand: z }, schritt('korb', `${[...weg].join(' und ')}: ${wannText(tage ? { tage } : w, c.heute)} gestrichen.`, { zeig: tage ? { tag: tage[0] } : undefined }));
  }
  if (s.hat('(?:kein(?:en)?|ohne|allen?) sport')) {
    const tage = w?.tage.length ? w.tage : [iso]; let z = c.zustand; for (const d of tage) z = aendereTag(z, d, (l) => l.filter((b) => b.kategorie !== 'sport' || blockStart(b) < (d === c.heute ? c.minute : 0)));
    return fertig({ ...c, zustand: z }, schritt('korb', `${gross(wannText({ tage }, c.heute))} ist kein Sport im Plan.`, { zeig: { tag: tage[0] } }));
  }
  if (s.hat('alle[sn]?|ganze[nr]?|komplette[nr]?') && s.hat('aufgaben')) { let z = c.zustand; for (const a of aufgabenFuer(z, iso)) z = loescheAufgabe(z, iso, a.id); return fertig({ ...c, zustand: z }, schritt('korb', `Alle Aufgaben ${tagText(iso, c.heute)} gelöscht.`)); }
  const zeitraum = nichts ? nimmTageszeit(new Satz(s.t)) : null;
  if (zeitraum) {
    const d = w?.tage[0] ?? c.heute;
    return fertig({ ...c, zustand: aendereTag(c.zustand, d, (l) => raeumeZeit(l, Math.max(zeitraum.von, d === c.heute ? c.minute : 0), zeitraum.bis)) }, schritt('korb', `${gross(tagText(d, c.heute))} ist von ${uhrText(zeitraum.von)} bis ${uhrText(zeitraum.bis)} frei.`, { zeig: { tag: d } }));
  }
  if (nichts || s.hat('alles|räum\\p{L}* .* (?:frei|leer)|frei ?räumen|(?:ganze[nr]?|komplette[nr]?) (?:tag|plan)') && !s.hat('aufgaben|ziele|termine')) {
    const tage = w?.tage.length ? w.tage : [iso]; let z = c.zustand; for (const d of tage) z = aendereTag(z, d, (l) => raeumeFrei(l, d === c.heute ? c.minute : 0));
    return fertig({ ...c, zustand: z }, schritt('korb', `${gross(wannText({ tage }, c.heute))} ist frei geräumt. Essen, Bad und Schlafen bleiben.`, { zeig: { tag: tage[0] } }));
  }
  const auf = s.hat('aufgabe') || !s.hat('termin|kalender|ziel') ? finde(aufgabenFuer(c.zustand, iso), t, (a) => a.text, 0.6) : null;
  if (w?.jede) {
    const treffer = w.jede.map((d) => [d, finde(c.zustand.plan[d] ?? [], t, auchSo)?.eintrag]).filter(([, b]) => b);
    if (treffer.length) { let z = c.zustand; for (const [d, b] of treffer) z = aendereWoche(z, c.heute, d, (l) => ohneLeereWege(l, l.filter((x) => x.id !== b.id))); return fertig({ ...c, zustand: z }, schritt('korb', `${treffer[0][1].titel} ist ${wannText({ jede: treffer.map(([d]) => d) }, c.heute)} gestrichen.`)); }
  }
  const was = suche(c, t, iso);
  if (auf && (!was || s.hat('aufgabe'))) return fertig({ ...c, zustand: loescheAufgabe(c.zustand, iso, auf.eintrag.id) }, schritt('korb', `Aufgabe „${auf.eintrag.text}“ gelöscht.`));
  if (was?.termin) return fertig({ ...c, zustand: loescheTermin(c.zustand, was.termin.id) }, schritt('korb', `${was.termin.titel} ist aus dem Kalender gelöscht.`));
  if (was?.block) {
    const tage = (w?.tage.length ? w.tage : [was.iso]).filter((d) => finde(holeTagesplan(c.zustand, d), was.block.titel, (b) => b.titel, 0.9));
    let z = c.zustand; for (const d of tage) { const b = finde(holeTagesplan(z, d), was.block.titel, (x) => x.titel, 0.9).eintrag; z = aendereTag(z, d, (l) => ohneLeereWege(l, l.filter((x) => x.id !== b.id))); }
    return fertig({ ...c, zustand: z, letzter: { art: 'weg', block: was.block, iso: tage[0] } }, schritt('korb', `${was.block.titel} ist ${wannText({ tage }, c.heute)} gestrichen.`, { zeig: { tag: tage[0] } }), null, tage.length === 1 && (c.zustand.plan[wochentagVonIso(tage[0])] ?? []).some((b) => b.id === was.block.id) ? [{ text: 'Jede Woche streichen', befehl: `Lösch jeden ${TAGNAME[wochentagVonIso(tage[0])]} ${was.block.titel}` }] : []);
  }
  const ziel = finde(zieleImJahr(c.zustand, Number(c.heute.slice(0, 4))), t, (z) => z.titel, 0.6)?.eintrag;
  if (ziel) return fertig({ ...c, zustand: loescheJahresziel(c.zustand, Number(c.heute.slice(0, 4)), ziel.id) }, schritt('korb', `Ziel „${ziel.titel}“ gelöscht.`));
  return schwach ? null : fertig(c, schritt('punkt', `„${titelAus(t) || 'Das'}“ finde ich ${tagText(iso, c.heute)} nicht.`));
}
function abhaken(s, c) {
  const klar = s.hat('erledigt|geschafft|abhaken|hake?\\p{L}* .* ab|abgehakt|(?:bin|ist|sind) (?:\\p{L}+ )*fertig');
  if (!klar && !s.hat('hab(?:e)? (?:ich )?.*(?:gemacht|gegessen|geduscht|aufgeräumt|gelernt|trainiert|geputzt)|gemacht')) return null;
  if (s.hat('nicht|will|muss|möchte')) return null;
  const iso = nimmTage(s, c.heute)?.tage[0] ?? c.heute; const bloecke = holeTagesplan(c.zustand, iso).filter((b) => b.abhakbar);
  const weg = (text, z) => fertig({ ...c, zustand: z }, schritt('haken', text, { zeig: { tag: iso } }));
  if (s.hat('alles|alle') && klar) {
    const bis = bloecke.filter((b) => iso < c.heute || blockStart(b) <= c.minute);
    return weg(`${bis.length} Blöcke bis jetzt abgehakt.`, bis.reduce((z, b) => setzeErledigt(z, iso, b.id, true), c.zustand));
  }
  const kandidaten = [
    ...bloecke.map((b) => ({ name: auchSo(b), sag: b.titel, tu: (z) => setzeErledigt(z, iso, b.id, true), spaet: iso === c.heute && blockStart(b) > c.minute })),
    ...aufgabenFuer(c.zustand, iso).filter((a) => !a.erledigt).map((a) => ({ name: a.text, sag: a.text, tu: (z) => schalteAufgabe(z, iso, a.id) })),
    ...zieleFuer(c.zustand, iso).map((x, i) => ({ name: x.text, sag: x.text, tu: (z) => setzeZiel(z, iso, i, { erledigt: true }) })).filter((x) => x.name),
    ...workoutsFuerTag(c.zustand, iso).map((w) => ({ name: w.name, sag: w.name, tu: (z) => (istWorkoutErledigt(z, iso, w.id) ? z : schalteWorkoutGanz(z, iso, w)) })),
  ];
  const t = s.t.replace(W('erledigt|geschafft|abhaken|hake?\\p{L}*|abgehakt|fertig|gemacht|habe?|ich|ab|bin|ist|mit', 'g'), ' ');
  const treffer = finde(kandidaten, t, (x) => x.name);
  if (treffer) return weg(`Erledigt: ${treffer.eintrag.sag}.`, treffer.eintrag.tu(c.zustand));
  if (!t.trim() || /^\s*(das|es|jetzt|hier)\s*$/i.test(t)) { const b = bloecke.find((x) => blockStart(x) <= c.minute && blockEnde(x) > c.minute); if (b) return weg(`Erledigt: ${b.titel}.`, setzeErledigt(c.zustand, iso, b.id, true)); }
  return klar ? fertig(c, schritt('punkt', `„${titelAus(t) || 'Das'}“ finde ich ${tagText(iso, c.heute)} nicht zum Abhaken.`)) : null;
}

// ===========================================================================
// Der Tagesplan
// ===========================================================================

/** "was anderes", "Plan neu": Der normale Tag macht Platz fuer das, was danach kommt. */
const ANDERS = '\\p{L}*plan (?:\\p{L}+ ){0,4}soll (?:so |folgendermaßen |wie folgt )?(?:sein|aussehen)|(?:mein|der) plan (?:\\p{L}+ ){0,4}(?:ist|sieht so aus|geht so)(?= um \\d| \\d)|was anderes|etwas anderes|alles anders|(?:mein\\p{L}* |den )?(?:tag |heute |morgen )+anders(?: planen| machen)?|anders planen|(?:ganzen |kompletten |gesamten )?\\p{L}*plan (?:\\p{L}+ )*neu(?: machen)?|neuen? (?:tages)?plan|statt (?:de[ms] )?(?:\\p{L}+ )?(?:plans?|regulären|normalen)(?: \\p{L}*plans?)?|anstatt|(?:ganzen|kompletten|gesamten) plan|nicht de[nr] normale[nr]? plan|plan (?:\\p{L}+ )*(?:um(?! (?:\\d|halb|viertel))|ändern|anpassen)|plan änder\\p{L}*(?: und zwar)?';
/** Hier soll Altes Platz machen. "Aendern" allein heisst das noch nicht. */
const NEU = ANDERS.split('|plan (?:\\p{L}+ )*(?:um(')[0];

function einplanen(s, c) {
  const roh = s.t.replace(/§[^§]*§/gu, ' ');
  if (/(?<![\p{L}])(?:habe?|bin|war|hatte)(?![\p{L}]).*(?<![\p{L}])(?:\p{Ll}{0,6}ge\p{Ll}{2,}(?:t|en)|gewesen|geschlafen)(?![\p{L}])/u.test(roh.replace(/^ (\p{L})/u, (x) => x.toLowerCase())) && !/verschoben/i.test(roh)) return null; // schon vorbei
  const w = nimmTage(s, c.heute); const tageszeit = nimmTageszeit(s);
  if (w?.tage.length === 1 && s.nimm('(?:im |in den |in meinen |für den )?wochenplan') && /(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)/i.test(roh)) Object.assign(w, { jede: [wochentagVonIso(w.tage[0])], tage: [] });
  const nach = s.nimm('(nach|vor) (?:(?:de[mr]|meine[mr]) |(?=Morgenroutine))([\\p{L}-]+)'); const gleich = s.nimm('(?:ab )?(?:jetzt|sofort|gleich)(?! (?:mal|noch))') && !w?.jede && !nach;
  const inZeit = /(?<![\p{L}])in (?=\d)/iu.test(s.t) ? (() => { const t = new Satz(s.t); const d = t.nimm('in (\\d+(?:,\\d+)?) ?(stunden?|minuten?)'); if (!d) return null; s.t = t.t; return Math.round(zahl(d[1]) * (/^st/i.test(d[2]) ? 60 : 1)); })() : null;
  const ganzerTag = Boolean(s.nimm('(?:de[nr] |für den )?ganzen? tag(?: lang)?|ganztägig|ganztags'));
  const lang = nimmDauer(s);
  const ab = c.ab; const heuteDabei = w ? w.tage.includes(c.heute) : (c.planTag ?? c.heute) === c.heute;
  const uhrText0 = s.t; const u = nimmUhr(s, { tageszeit, abends: istAbends(s.t), ab: heuteDabei && !w?.jede && !(w?.tage.length > 1) ? c.minute : undefined });
  const titel = titelAus(s.t).replace(/^Schule$/, 'Für die Schule lernen'); const art = artVon(c, titel || roh);
  if (heuteDabei && !w && !c.planTag && u.start !== null && !tageszeit && !istAbends(titel)) { // "um 10 lernen", und es ist schon 13 Uhr: nicht 22 Uhr, sondern morgen um 10
    const frueher = nimmUhr(new Satz(uhrText0), { abends: false });
    if (frueher.start !== null && frueher.start < c.minute - 30 && u.start >= 720 && u.start !== frueher.start && u.start + Math.min(60, art.dauer) > Math.min(1290, art.bis)) { Object.assign(u, frueher); c = { ...c, planTag: tagVerschieben(c.heute, 1) }; }
  }
  if ((titel.split(' ').length > 6 && !art.bekannt) || /(?<![\p{L}])(?:rest|morgenroutine)(?![\p{L}])|^(?:(?:alles|nichts|keine?|soll|weg|raus|nur)(?![\p{L}])|mehr$)|(?<![\p{L}])(?:wegmachen|löschen|verschieben)$|^(?:(?:so|stehen|gleich) )?(?:lassen|bleiben|kommen|stehen|rein)$/iu.test(titel)) return null; // so heisst nichts, da habe ich etwas nicht verstanden
  if (!titel || (!art.bekannt && (!w || c.geerbt) && u.start === null && !tageszeit && !lang && !c.imPlan && !/(?<![\p{L}])(?:ich|wir|plan\p{L}*|block)(?![\p{L}])/iu.test(roh))) return null;
  const min = lang ? Math.max(5, Math.round(lang / 60)) : art.dauer;
  if (ganzerTag) { u.start = 540; u.ende = 1230; }
  if (/^(?:brauche )?mehr (?:freizeit|zeit|pausen?|frei)$/i.test(titel)) {
    const dran = holeTagesplan(c.zustand, w?.tage[0] ?? c.heute).filter((b) => ['sport', 'kurs', 'schule'].includes(b.kategorie) && (w?.tage[0] > c.heute || blockStart(b) > c.minute)).slice(0, 4);
    return rueckfrage(c, dran.length ? 'Gern. Was soll dafür wegfallen?' : 'Da ist schon alles frei.', dran.map((b) => ({ text: b.titel, befehl: `Streich ${tagText(w?.tage[0] ?? c.heute, c.heute)} ${b.titel}` })));
  }
  // "dann fruehstuecken": Nach dem Aufstehen gehoert das schon zur Morgenroutine
  if (c.geweckt !== undefined && u.start === null && u.ende === null && !lang) {
    const r = morgenroutine(w?.jede ? c.zustand.plan[w.jede[0]] ?? [] : holeTagesplan(c.zustand, w?.tage[0] ?? c.planTag ?? c.heute));
    if (r.some((b) => naehe(titel, b.titel) >= 0.75)) return { c: { ...c, ab: blockEnde(r.at(-1)) }, still: true };
  }
  const reihe = ab && !w?.jede && u.ende === null && !tageszeit && (/(?<![\p{L}])direkt(?![\p{L}])/iu.test(roh) || (c.geweckt !== undefined && c.folge)); // "um 6 aufstehen und dann joggen": gleich danach, nicht erst am Nachmittag
  const fest = u.start ?? (inZeit !== null ? c.minute + inZeit : gleich ? Math.ceil(c.minute / 5) * 5 : reihe && holeTagesplan(c.zustand, w?.tage[0] ?? c.planTag ?? c.heute).some((b) => naehe(b.titel, titel) >= 0.82) ? Math.max(ab, ...morgenroutine(holeTagesplan(c.zustand, w?.tage[0] ?? c.planTag ?? c.heute)).map(blockEnde)) : null);
  const vieleTage = Boolean(w?.jede) || w?.tage.length > 1; // dann lieber an einem Tag anders legen, als dort etwas zu streichen
  const einsetzen = (bloecke, iso) => {
    let start = fest; let ende = u.ende; let kurz = false;
    if (start === null && ende !== null) start = ab && ab < ende && !lang ? ab : ende - min; // "dann lernen bis 10"
    if (start === null && nach) { const r = /morgenroutine/i.test(nach[2]) ? morgenroutine(bloecke) : []; const b = r.length ? (/^nach/i.test(nach[1]) ? r.at(-1) : r[0]) : finde(bloecke, nach[2], auchSo)?.eintrag; if (b) start = nach[1].toLowerCase() === 'nach' ? blockEnde(b) : blockStart(b) - min; }
    if (start === null) {
      const p = findePlatz(bloecke, min, { von: tageszeit?.von ?? (ab ? 0 : art.von), bis: tageszeit?.bis ?? (ab ? 1380 : art.bis), eng: !vieleTage && (Boolean(tageszeit) || (art.eng && !ab)), ab: Math.max(iso === c.heute ? c.minute + 5 : 0, ab ?? 0) });
      if (p) ({ start, ende } = p); else if (ab && ab + min <= 1470) start = ab; else return null; // "danach" gilt, auch wenn es spaet wird
      kurz = Boolean(p?.gekuerzt);
    }
    if (start < 300) start += 1440;
    ende ??= start + min; if (ende <= start) ende += 1440;
    const block = baueBlock({ titel: titel.slice(0, 60), kategorie: art.kategorie, abhakbar: art.abhakbar, start, ende: Math.min(1740, ende) });
    const { bloecke: nachher, schlafen } = setzeAbendsEin(bloecke, block); const da = new Set(nachher.map((b) => b.id));
    const weg = bloecke.filter((b) => !da.has(b.id) && !['frei', 'weg'].includes(b.kategorie)).map((b) => b.titel);
    return { bloecke: nachher, block, weg, kurz, schlafen };
  };
  // Steht es schon im Plan? Dann rueckt es nur, statt doppelt dazustehen.
  const schonDa = (bloecke) => (s.hat('nochmal|noch (?:mal|ein\\p{L}*)|zweites mal') ? undefined : bloecke.find((b) => !c.neu?.has(b.id) && naehe(b.titel, titel) >= 0.82 && naehe(titel, b.titel) >= 0.82));
  const neu = new Set(c.neu ?? []);

  if (w?.jede) {
    let z = c.zustand; let erster = null;
    for (const tag of w.jede) { const da = z.plan[tag] ?? []; const a = fest !== null ? schonDa(da) : null; const r = einsetzen(da.filter((b) => b !== a), null); if (!r) continue; erster ??= r.block; neu.add(r.block.id); z = aendereWoche(z, w.ab ?? c.heute, tag, (l) => setzeEin(l.filter((b) => b.id !== a?.id), r.block)); }
    return erster ? fertig({ ...c, zustand: z, neu, ab: blockEnde(erster) }, schritt('kalender', `${titel}: ${wannText(w, c.heute)}, ${spanne(erster)} im Wochenplan.`)) : rueckfrage(c, `Um wie viel Uhr ist ${titel}?`, []);
  }
  let tage = w?.tage.length ? w.tage : [c.planTag ?? c.heute];
  if (tage.length > 1 && tage[0] === c.heute && fest !== null && fest < c.minute) tage = [...tage.slice(1), ...(w.ferien ? [] : [tagVerschieben(tage.at(-1), 1)])]; // heute ist es dafuer zu spaet
  if (tage.length > 1 && tage[0] === c.heute && fest === null && tageszeit && tageszeit.bis < c.minute + min) tage = tage.slice(1);
  const alt = schonDa(holeTagesplan(c.zustand, tage[0]));
  if (alt && fest === null && u.ende === null && !lang && !tageszeit && !nach) return fertig({ ...c, ab: blockEnde(alt), letzter: { art: 'block', id: alt.id, iso: tage[0] } }, schritt('punkt', `${alt.titel} steht ${tagText(tage[0], c.heute)} schon im Plan: ${spanne(alt)}.`, { zeig: { tag: tage[0] } }), null, [{ text: '1 Stunde später', befehl: `${alt.titel} 1 Stunde später` }]);
  let z = c.zustand; let erster = null; const zeiten = [];
  for (const iso of tage) {
    const da = holeTagesplan(z, iso); const a = schonDa(da); // steht schon da: Es bekommt nur die neue Zeit oder Laenge
    const r = a && fest === null && u.ende === null && lang && !tageszeit && !nach ? (() => { const b = { ...a, ende: zuRohText(Math.min(1740, blockStart(a) + min)) }; return { bloecke: setzeEin(da.filter((y) => y !== a), b), block: b, weg: [] }; })() : einsetzen(da.filter((b) => b !== a), iso);
    if (!r || (tage.length > 1 && iso === c.heute && blockStart(r.block) < c.minute)) continue; // heute ist das schon vorbei
    erster ??= { ...r, iso }; neu.add(r.block.id); zeiten.push([iso, spanne(r.block)]); z = aendereTag(z, iso, () => r.bloecke);
  }
  if (!erster) return rueckfrage(c, `${gross(tagText(tage[0], c.heute))} ist nichts mehr frei. Um wie viel Uhr soll ${titel} sein?`, []);
  const { block: b, weg, kurz, schlafen } = erster;
  const verschieden = new Set(zeiten.map(([, x]) => x)).size > 1; // nicht an jedem Tag ist zur selben Zeit Platz
  const art2 = verschieden ? `${wannText({ tage }, c.heute)}, jeden Tag dort, wo Platz ist` : tage.length > 1 ? `${wannText({ tage }, c.heute)}, ${spanne(b)}` : `${tagText(erster.iso, c.heute)}, ${spanne(b)}`;
  const weiter = { ...c, zustand: z, neu, ab: blockEnde(b), planTag: erster.iso, imPlan: true, letzter: { art: 'block', id: b.id, iso: erster.iso } };
  const morgen = fest === null && u.ende === null ? [{ text: 'Später', befehl: `${titel} 1 Stunde später` }, ...(tage.length === 1 && erster.iso === c.heute ? [{ text: 'Lieber morgen', befehl: `Verschieb ${titel} auf morgen` }] : [])] : [];
  return fertig(weiter, schritt('punkt', `${titel}: ${art2}.${weg.length ? ` Dafür fällt ${weg.slice(0, 2).join(' und ')} weg.` : ''}${schlafen ? ` Schlafen dann ab ${uhrText(schlafen)}.` : ''}${kurz ? ' Mehr Platz war nicht.' : ''}`, { zeilen: verschieden ? zeiten.slice(0, 7).map(([iso, uhr]) => ({ uhr, text: TAGNAME[wochentagVonIso(iso)] })) : undefined, zeig: { tag: erster.iso } }), null, morgen);
}

// ===========================================================================
// Ist der Satz schon zu Ende?
// ===========================================================================

const OFFEN = 'und|oder|dann|danach|um|am|an|im|in|ins|auf|für|von|bis|mit|zu|zum|zur|der|die|das|den|dem|ein|eine|einen|einem|einer|mein|meine|meinen|meinem|meiner|dass|weil|wenn|nach|vor|gegen|ab|ohne|statt|noch|ich|wir|will|möchte|muss|soll|kann|gehe|mache|habe|hab|bitte|also|äh|ähm|nein|sondern|nächste|nächsten|nächste[rsn]?|jede[nsr]?|neue[snr]?|stell|stelle|trag|trage|mach|setz|verschieb|lösch|streich|füg|änder|plan';
/** "Ich gehe heute um": Da kommt noch etwas. Dann wartet das Zuhoeren laenger. */
export function satzOffen(text) {
  const t = glaette(text).replace(/[.,!?]+$/, '');
  if (/^(?:was|wann|wie|wo|welche\p{L}*) /iu.test(t) && t.split(' ').length > 2) return false;
  return !t || W(`(?:${OFFEN})$`).test(t) || /(?:^|\s)von \d{1,2}(?: uhr)?$/i.test(t) || /^(?:ich|wir|heute|morgen|kannst du|hey zenit)(?: \S+)?$/i.test(t) && t.split(' ').length < 3 && !/(?:joggen|schlafen|krank|lernen|lesen|schwimmen)$/i.test(t);
}

/** War es falsch verstanden? Dann dieselben Worte als Plan, Termin, Aufgabe oder Ziel. */
export function deutungen(text, heute) {
  const s = new Satz(korrigiere(ohneFloskeln(text))); const w = nimmTage(s, heute); const tageszeit = nimmTageszeit(s); const lang = nimmDauer(s); const u = nimmUhr(s, { tageszeit });
  const titel = titelAus(s.t); if (!titel) return [];
  const tag = w?.tage.length ? tagDatum(w.tage[0]) : 'heute'; const uhr = u.start !== null ? ` um ${uhrText(u.start)} Uhr` : ''; const dauerText2 = lang ? ` ${Math.round(lang / 60)} Minuten` : '';
  return [{ text: 'In den Plan', befehl: `Pack ${tag}${uhr}${dauerText2} ${titel} in den Plan` }, { text: 'In den Kalender', befehl: `Trag ${tag}${uhr} in den Kalender ein: ${titel}` }, { text: 'Als Aufgabe', befehl: `Aufgabe ${tag}: ${titel}` }, { text: 'Als Tagesziel', befehl: `Tagesziel: ${titel}` }];
}

// ===========================================================================
// Der Ablauf
// ===========================================================================

/** Ergebnis eines Befehls. c traegt den neuen Zustand weiter zum naechsten. */
const fertig = (c, s, effekt = null, auswahl = []) => ({ c, schritt: s, effekt, auswahl });
const rueckfrage = (c, text, auswahl = []) => ({ c, frage: text, auswahl });

/** Diese Befehle haben mit Tagen nichts zu tun: Fuer sie gilt der Zeitraum davor nicht. */
const OHNE_TAG = new Set([timer, aussehen, wohin, fragen, wochenziel, laufen, jahresziel, uebung]);
const BEFEHLE = [timer, aussehen, wohin, fragen, umbau, ferienplan, wochenziel, laufen, tagesziele, jahresziel, uebung, schule, training, kalender, aufgabe, laenge, tauschen, verschieben, abhaken, loeschen, schlafen, einplanen];

const VERB = '(?:trag|mach|setz|stell|lösch|streich|änder|verschieb|füg|pack|plan|leg|erinner|hak|öffne|zeig|geh|fahr|treff|lern|les|spiel|koch|ess|schwimm|jogg|lauf|üb|putz|räum|kauf|schau|guck|zock|trainier|besuch|arbeit|schreib|will|möchte|muss|werde|soll|bin|hab|pass|start|stopp|bau|schlaf|telefonier|chill)\\p{L}*';
/** "10 Uhr Fruehstueck 11 Uhr Schwimmen": vor jeder weiteren Uhrzeit faengt etwas Neues an. */
function nachUhr(t) {
  const uhr = /(?<![\p{L}\d:.])(?:um )?\d{1,2}(?:[:.]\d\d)? ?uhr(?: \d\d(?!\d| ?uhr))?/giu; const treffer = [...t.matchAll(uhr)];
  if (treffer.length < 2 || W('bis|statt|nein|von|zwischen|auf').test(t) || !/^(?:(?:mein\p{L}* |de[nr] )?(?:tages)?plan |für |heute |morgen |übermorgen |am \p{L}+tag |ist |:)*$/iu.test(t.slice(0, treffer[0].index).trimStart())) return t;
  return treffer.slice(1).reduceRight((x, m) => `${x.slice(0, m.index).trimEnd()}, ${x.slice(m.index)}`, t);
}
/** "Morgenroutine eine Stunde spaeter und den Rest weg bis Ende der Ferien": Der Zeitraum kommt oft erst am Schluss und gilt fuer alles davor. */
const UMBAUWORT = W('Morgenroutine|Rest|aufstehen|ausschlafen|alles|nichts'); const OHNE_ZEITRAUM = W('timer|stoppuhr|\\p{L}*farbe|wochenziel|\\p{L}*jahres?ziele?|gelaufen|modus');
const KOPFWORTE = 'ich|will|möchte|dass|du|also|hey|bitte|mal|für|dann|und|ja|okay|ok|so|mach\\p{L}*|es|das|jetzt|soll|plan|mein\\p{L}*|den|der|die|gilt|alles|aber|noch|auch|in|am|ab|erst|zwar';
function hebe(teile, c) {
  const tage = (t) => nimmTage(new Satz(t), c.heute);
  const i = teile.findIndex((t) => { const w = tage(t.text); return w && (w.jede || w.tage.length > 1); });
  const letzter = teile.length - 1; const wl = letzter > 0 && i < 0 ? tage(teile[letzter].text) : null;
  if (wl?.tage.length === 1 && teile.slice(0, -1).every((t) => !tage(t.text) && uhrStellen(t.text).length && !OHNE_ZEITRAUM.test(t.text))) { const x = new Satz(teile[letzter].text); nimmTage(x, c.heute); if (glaette(teile[letzter].text).startsWith(x.t.trim())) return teile.map((t, k) => (k < letzter ? { ...t, text: `${marke(wl)} ${t.text}` } : t)); }
  if (i < 1) return teile;
  const s = new Satz(teile[i].text); const w = nimmTage(s, c.heute); const umbau = UMBAUWORT.test(teile[i].text);
  const allein = nurWorte(s.t, KOPFWORTE); // nur der Zeitraum, als Nachsatz
  const amEnde = i === teile.length - 1 && !w.jede && (allein || (s.t.trim().length > 3 && glaette(teile[i].text).startsWith(s.t.trim())));
  return teile.map((t, k) => (k < i && !tage(t.text) && !OHNE_ZEITRAUM.test(t.text) && (amEnde || (umbau && UMBAUWORT.test(t.text))) ? { ...t, text: `${marke(w)} ${t.text}` } : t));
}
/** Steht hier ein Tag und dazu etwas Eigenes? ("am 20. Januar Englisch Test") */
const tagMitInhalt = (t) => { const s = new Satz(t); return Boolean(nimmTage(s, '2026-01-05')) && titelAus(s.t).length > 2; };
const TAG_ENDE = /(?:(?:mon|diens|mittwoch|donners|frei|sams|sonn)(?:tag)?s?|heute|morgen)$/i; const TAG_ANFANG = /^(?:am |jeden |den )?(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|übermorgen|morgen)s?(?![\p{L}])/iu;
/** Trennt "und", "dann", Komma und Punkt - aber nur dort, wo wirklich etwas Neues anfaengt. */
export function zerlege(text) {
  const t = nachUhr(glaette(text)); const teile = []; let rest = t;
  const grenze = /(?:[.!;]\s+|,(?!\d)\s*|\s+)(?:(und dann|und danach|und anschließend|danach|anschließend|dann|und später|außerdem|und außerdem|und zwar|und|sowie|aber|also)(?![\p{L}])\s*)?/giu;
  let ab = 0; let m; let vorher = '';
  const neuesVerb = W(VERB); const eigen = (x) => neuesVerb.test(x) || W('Morgenroutine|Rest|aufstehen|timer|farbe|ziele?|termin|aufgabe|(?:um|ab|gegen) \\d+|von \\d+ bis|von \\d+ uhr|lernen|schwimmen|joggen|laufen|lesen|kochen|aufräumen|einkaufen|spielen|trainieren|duschen|zocken|kino|\\d+ (?:stunden?|minuten)').test(x);
  while ((m = grenze.exec(t))) {
    if (!m[1] && /^\s+$/.test(m[0])) continue;
    const [links, rechts] = [t.slice(ab, m.index), t.slice(m.index + m[0].length)];
    if (m[0][0] === '.' && /\d$/.test(links) && !m[1]) continue; // "am 5. Januar"
    const punkt = /[.!;]/.test(m[0]) && !/\d[.]/.test(t.slice(m.index - 1, m.index + 1)); const folge = m[1] && !/^(und|sowie|und zwar|aber|also)$/i.test(m[1]);
    const stueck = rechts.split(/,|;|(?<!\d)[.!] |(?<![\p{L}])(?:und|dann|danach)(?![\p{L}])/iu)[0];
    if (TAG_ENDE.test(links) && TAG_ANFANG.test(rechts)) continue; // "jeden Samstag und Sonntag"
    if (/\d ?(?:stunden?|std|minuten?|min)$/i.test(links) && /^\d+ ?(?:min|sek)/i.test(rechts)) continue; // "1 Stunde und 20 Minuten"
    if (!links.trim() || !(punkt || folge || (eigen(links) && eigen(stueck) && !/^\s*(?:dass|ob|wenn|weil|sondern|statt|nicht)(?![\p{L}])/iu.test(stueck)) || (m[1] && /^(?:am |den |morgen |übermorgen )/i.test(stueck) && tagMitInhalt(links) && tagMitInhalt(stueck)))) continue;
    teile.push({ text: links.trim(), folge: vorher }); vorher = folge || /^und$/i.test(m[1] ?? '') ? 'danach' : ''; ab = m.index + m[0].length; rest = rechts;
  }
  teile.push({ text: (ab ? rest : t).trim(), folge: vorher });
  return teile.filter((x) => x.text.replace(/[^\p{L}\d]/gu, '').length > 1);
}

/**
 * @param {string} text
 * @param {{zustand:object, heute:string, jetzt:Date, tag?:string, seite?:string, farbe?:object, timerLaeuft?:boolean, letzter?:object, zufall?:()=>number}} ctx
 */
export function verstehe(gesprochen, ctx) {
  let text = klarer(korrigiere(ohneFloskeln(ohneFuellwoerter(gesprochen)))) || glaette(gesprochen);
  const jetzt = ctx.jetzt ?? new Date();
  let c = { zufall: Math.random, seite: 'heute', ...ctx, ganz: text, neu: new Set(), jetzt, minute: jetzt.getHours() * 60 + jetzt.getMinutes(), imPlan: /(?<![\p{L}])(?:in|auf) (?:meinen|den) (?:tages)?plan(?![\p{L}])/iu.test(gesprochen) };
  const essen = W('(?:und |aber )*(?:das |mein )?(?:mittag|abend)?essen (?:soll |darf |kann |bitte |aber )*(?:bleib\\p{L}*|behalten|drin ?(?:lassen|bleiben)|stehen ?lassen)');
  const heute = W('(?:und |aber |nur )*heute (?:soll |darf |kann |bitte |aber |auch )*(?:bleibt?|lassen)(?: (?:so|alles|normal|gleich|wie|es|er|ist|bitte|noch))+|(?:und |aber )?heute nicht (?:ändern|anfassen)');
  if (heute.test(text)) { text = text.replace(heute, ' ').trim(); c.heuteBleibt = true; }
  c.routineGenannt = /Morgenroutine/.test(text);
  if (essen.test(text)) { text = text.replace(essen, ' ').trim(); c.essenBleibt = true; c.ganz = text; }
  // "danach noch eine Stunde Gitarre": nach dem, worum es eben ging
  const davor = ctx.letzter?.art === 'block' && /^(?:und )?(?:danach|dann|anschließend|hinterher)(?![\p{L}])/iu.test(text) ? holeTagesplan(c.zustand, ctx.letzter.iso).find((b) => b.id === ctx.letzter.id) : null;
  if (davor) c = { ...c, ab: blockEnde(davor), planTag: ctx.letzter.iso };
  const ganz = new Satz(text); const schritte = []; const effekte = []; let auswahl = []; let frage = null;
  const ende = () => ({ ok: schritte.length > 0, schritte, effekte, frage, auswahl, zustand: c.zustand, letzter: c.letzter ?? null });
  if (!ganz.t.trim()) return ende();
  if (ganz.hat('(?:mach|mache|nimm)? ?(?:das |es |alles )?(?:wieder )?(?:rückgängig|zurück(?:nehmen)?)|undo|doch nicht') && ganz.t.trim().split(' ').length <= 7) { effekte.push({ zurueck: true }); schritte.push(schritt('rueckgaengig', 'Rückgängig gemacht')); return ende(); }
  if (/^ (?:hallo|hi|hey|guten (?:morgen|tag|abend)|moin|servus)(?: zenit)?[ .!]*$/i.test(ganz.t)) { frage = 'Hallo! Was soll ich für dich machen?'; auswahl = hilfe(c).auswahl; return ende(); }
  if (/^ (?:(?:ja|danke\p{L}*|vielen dank|super|cool|perfekt|ok(?:ay)?|passt(?: so)?|gut|genau(?: so)?|richtig|stimmt|mach das|so ist es|alles klar)[ ,.!]*)+(?: zenit| dir)?[ .!]*$/iu.test(ganz.t)) { schritte.push(schritt('haken', 'Gern!')); return ende(); }
  if (ganz.hat('hilfe|was kannst du|was geht')) { const h = hilfe(c); frage = h.frage; auswahl = h.auswahl; return ende(); }
  const nimm = (r) => { c = r.c; if (r.schritt) schritte.push(r.schritt); if (r.effekt) effekte.push(r.effekt); if (!r.still) auswahl = [...auswahl.filter((x) => x.statt === 'ganz'), ...(r.auswahl ?? [])]; if (r.frage) frage = r.frage; };

  // Listen gehoeren zusammen, auch wenn "und" darin steht.
  const absatz = absaetze(text); const zielListe = (t) => new Satz(t).hat('(?:tages)?ziele?[ns]?|\\d (?:sachen|dinge)');
  if (absatz.length === 1 && zielListe(text) && !ganz.hat('und (?:mach|stell|trag|lösch)\\p{L}*')) { const r = tagesziele(new Satz(text), c); if (r) { nimm(r); return ende(); } }
  const ganzerFerienplan = ferienplan(new Satz(text), c);
  let teile = absatz.flatMap((t, i) => (zielListe(t) && !new Satz(t).hat('und (?:mach|stell|trag|lösch)\\p{L}*') ? [{ text: t, folge: '' }] : zerlege(t).map((x, j) => (i && !j ? { ...x, folge: 'danach' } : x))));
  const frueh = ganz.hat('aufstehen|ausschlafen|Morgenroutine');
  if (ganzerFerienplan) { nimm(ganzerFerienplan); teile = teile.filter((t) => eigenes(t.text, c).length > 3); } else if (ganz.hat(ANDERS) && !(ganz.hat('leer(?:en|machen)?|lösch\\p{L}*|frei ?räumen') && ganz.hat('(?:ganze[nr]?|komplette[nr]?|gesamte[nr]?) \\p{L}*plan'))) {
    // Erst Platz schaffen, dann der Reihe nach einplanen.
    const ohneVorrede = (t) => new Satz(t).t.replace(W(`(?:ich |wir |will |möchte |mach\\p{L}* |bitte |mir |für |mein\\p{L}* |de[nmr] |heute |für heute |morgen )*(?:${ANDERS})(?: (?:für )?(?:heute|morgen|machen|bitte|und zwar))*|${VORREDE}`, 'g'), ' ').trim();
    const inhalt = teile.map((t) => ({ ...t, text: ohneVorrede(t.text) })).filter((t) => { const s = new Satz(t.text); nimmTage(s, c.heute); return titelAus(s.t.replace(W('heute|morgen', 'g'), ' ')).length > 2; });
    const w = bereichAus(new Satz(text), c, { frueh }); const tage = w?.tage.length ? w.tage : w?.jede ? null : [frueh && c.minute > 600 ? tagVerschieben(c.heute, 1) : c.heute]; const tag = tage?.[0] ?? c.heute;
    if (!inhalt.length) {
      if (ferienAm(tag)) { nimm(ferienplan(new Satz(tag === c.heute ? 'Ferienplan nur für heute' : 'Ferienplan morgen'), c)); return ende(); }
      frage = 'Was möchtest du stattdessen machen? Sag es einfach der Reihe nach.'; return ende();
    }
    const bereich = tage ? { tage, jede: null } : w; const nurAendern = !ganz.hat(NEU);
    if (!nurAendern) c = { ...c, zustand: wendeAn(c, bereich, (l, iso) => raeumeFrei(l, iso === c.heute ? c.minute : 0)).zustand, gross: true };
    c = { ...c, planTag: tag, bereich, imPlan: true };
    teile = inhalt.map((t) => ({ ...t, folge: 'danach' }));
  }
  teile = hebe(teile, c);
  const unklar = []; c.allein = teile.length === 1;
  for (const t of teile) {
    c = { ...c, folge: t.folge, ...(!t.folge && !davor ? { ab: undefined } : {}) };
    const klar = t.text.replace(/ (?:an)?statt (?:um |erst )?\d{1,2}(?:[:.]\d\d)?(?: ?uhr(?: \d\d)?)?(?![\p{L}\d])/iu, ' ');
    const ohne = klar.replace(/§[^§]*§ ?/gu, ''); const s0 = new Satz(klar); const tag = bereichAus(s0, c, { frueh }); const eigen = tag && (tag.jede || tag.tage.length) && nimmTage(new Satz(klar), c.heute) ? tag.voll ?? tag : null;
    // "In den Ferien ...", "Morgen: ...": Nur ein Zeitraum, er gilt fuer alles danach
    if (eigen && teile.length > 1 && nurWorte(s0.t, KOPFWORTE)) { c = { ...c, bereich: eigen, gemeint: eigen, ...(eigen.tage.length === 1 ? { planTag: eigen.tage[0] } : {}) }; continue; }
    if (eigen?.tage.length === 1) c = { ...c, planTag: eigen.tage[0] }; // "morgen ... und danach": auch das ist morgen
    // Ein Zeitraum gilt auch fuer alles, was danach kommt: "in den Ferien um 6 aufstehen und um 10 Mathe lernen"
    const vorher = s0.hat('da|dort|in der zeit|an (?:dem|diesem|den|diesen) tag(?:en)?') ? c.gemeint ?? c.bereich : c.bereich;
    const geerbt = !eigen && vorher ? `${marke(vorher)} ${klar}` : null; if (eigen) c = { ...c, gemeint: eigen };
    let getan = false;
    for (const b of BEFEHLE) {
      const mit = geerbt && !OHNE_TAG.has(b);
      const r = b(new Satz(mit ? geerbt : OHNE_TAG.has(b) ? ohne : klar), mit ? { ...c, geerbt: true } : c);
      if (!r) continue;
      nimm(r); c = { ...c, geerbt: false }; getan = true;
      if (eigen && !OHNE_TAG.has(b) && b !== kalender && b !== aufgabe && !(r.c.bereich && r.c.bereich !== eigen)) c = { ...c, bereich: eigen };
      break;
    }
    if (!getan && titelAus(klar).length > 2) unklar.push(t.text);
  }
  if (!schritte.length && !frage) {
    const titel = titelAus(ganz.t); const lang = titel.split(' ').length > 8;
    frage = titel && !lang ? `Was soll ich mit „${titel}“ machen?` : 'Das habe ich nicht verstanden. Sag es in kürzeren Schritten, eins nach dem anderen.';
    auswahl = titel && !lang ? [{ text: 'Heute in den Plan', befehl: `Ich mache heute ${titel}` }, { text: 'Als Aufgabe', befehl: `Aufgabe: ${titel}` }, { text: 'Als Tagesziel', befehl: `Tagesziel: ${titel}` }] : [{ text: 'Was kannst du?', befehl: 'Hilfe' }];
    return ende();
  }
  // Ein grosser Umbau: zeigen, wie der Tag jetzt aussieht.
  if (c.gross && c.bereich) {
    const plan = ersterTag(c, c.bereich).filter((b) => b.kategorie !== 'schlaf' && (c.bereich.jede || schauTag(c, c.bereich) !== c.heute || blockEnde(b) > c.minute)); const wo = c.bereich.jede ? `jeden ${TAGNAME[c.bereich.jede[0]]}` : tagText(schauTag(c, c.bereich), c.heute);
    if (plan.length) schritte.push(schritt('liste', `So sieht es ${wo} aus:`, { amEnde: true, zeilen: plan.slice(0, 20).map(planZeile), zeig: schau(c, c.bereich) }));
  }
  for (const u of unklar) schritte.push(schritt('frage', `Nicht verstanden: „${u.replace(/§[^§]*§/gu, ' ').trim()}“`));
  auswahl = auswahl.filter((x, i) => auswahl.findIndex((y) => y.text === x.text) === i);
  if (teile.length > 1 && schritte.length > 1) auswahl = auswahl.filter((x) => x.statt === 'ganz');
  return ende();
}
