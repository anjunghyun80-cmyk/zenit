// Der Assistent: macht aus einem gesprochenen Satz eine Aenderung in der App.
// Alles laeuft auf dem Geraet und ohne Internet: feste Regeln, kein Sprachmodell.
//
// verstehe(text, ctx) -> { ok, schritte, zustand, effekte, frage, auswahl }
//   schritte: was getan wurde [{symbol, text, zeilen?, zeig?}]
//   effekte:  was nicht im Zustand steht (Timer, Farbe, Seite wechseln), macht assistent.js in js/ui
//   auswahl:  Knoepfe zum Weitermachen [{text, befehl}]

import { Satz, W, glaette, ohneFloskeln, korrigiere, nimmTage, nimmUhr, nimmDauer, nimmTageszeit, nimmVerschiebung, tagText, wannText, uhrText, finde, naehe, titelAus } from './sprache.js';
import { taetigkeit, istAbends, findePlatz, aendereTag, aendereWoche, setzeEin, setzeAbendsEin, baueBlock, ohneLeereWege, schlafeBis, insBettUm, ferienTag, raeumeFrei, raeumeZeit } from './taetigkeiten.js';
import { blockStart, blockEnde, zuRohText, zuMinuten, tagVerschieben, wochentagVonIso, tageDazwischen, formatiereDauer, findeJetztUndNaechstes, spanne } from './zeit.js';
import { holeTagesplan } from './snapshot.js';
import { wechsleSchule, istSchultag } from './freieTage.js';
import { setzeErledigt, zieleFuer, setzeZiel, setzeEinstellung } from './zustand.js';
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
  const allein = /^ (?:stelle?|starte?|mach|mache|noch)? ?(?:einen |auf |mal )*\d+(?:,\d+)? ?(?:minuten?|sekunden?|stunden?)(?: ab)? $/i.test(s.t);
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
  if (!s.hat('ferien\\p{L}*') || !s.hat('\\p{L}*plan|\\p{L}*pla?ne|pass\\p{L}*|anpass\\p{L}*|umstell\\p{L}*|mach\\p{L}*|änder\\p{L}*|stell\\p{L}*|ferientage?|ablauf') || s.hat('kalender|trag\\p{L}*|timer|wann')) return null;
  const nurHeute = s.hat('nur heute|heute nur|nur für heute'); const genannt = s.hat('heute|morgen') && !s.hat('ganze\\p{L}*|restliche\\p{L}*|alle|für die ferien|in den ferien|die ferien');
  const wecken = weckzeit(new Satz(s.t)) ?? 540;
  const t = new Satz(s.t.replace(/ferien(?:tags?|ablaufs?)?plan\p{L}*/giu, ' ')); const tage = nimmTage(t, c.heute);
  const alle = nurHeute ? [c.heute] : genannt ? (tage?.tage.length ? tage.tage : [c.heute]) : tage?.ferien || tage?.tage.length > 1 ? tage.tage : nimmTage(new Satz('in den Ferien'), c.heute)?.tage ?? [c.heute];
  let z = c.zustand;
  for (const iso of alle) z = ferienTag(z, iso, { wecken });
  const text = alle.length === 1 ? `${gross(tagText(alle[0], c.heute))} ist Ferienplan: ausschlafen bis ${uhrText(wecken)}, keine Schule, eine Stunde länger wach.` : `Ferienplan ${wannText({ tage: alle }, c.heute)}: ausschlafen bis ${uhrText(wecken)}, keine Schule, eine Stunde länger wach.`;
  return fertig({ ...c, zustand: z }, schritt('sonne', text, { zeig: { tag: alle[0] } }), null, alle.length > 1 ? [{ text: 'Doch nur heute', befehl: 'Ferienplan nur für heute', statt: true }, { text: 'Länger schlafen', befehl: `Ferienplan bis ${Math.min(13, wecken / 60 + 1)} Uhr schlafen`, statt: true }] : []);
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
  const u = nimmUhr(s, { tageszeit: { name: 'frueh' } });
  return u.ende ?? u.start;
}

function schlafen(s, c) {
  const bett = s.hat('ins bett|schlafen gehen|schlafenszeit|bettzeit|(?:gehe|geh) (?:ich )?(?:\\p{L}+ )*(?:um .* )?schlafen|(?:um|ab) .* schlafen');
  const auf = s.hat('ausschlafen|länger schlafen|bis .* schlafen|schlafen bis|aufsteh\\p{L}*|aufwach\\p{L}*|steh\\p{L}* .* auf');
  if (!bett && !auf) return null;
  if (s.hat('jetzt|gleich') && !/\d/.test(s.t)) return fertig(c, schritt('mond', 'Schlaf gut!'));
  const w = nimmTage(s, c.heute);
  const tun = (fn, text) => {
    if (w?.jede) { let z = c.zustand; for (const t of w.jede) z = aendereWoche(z, c.heute, t, fn); return fertig({ ...c, zustand: z }, schritt('mond', `${gross(wannText(w, c.heute))}: ${text}`)); }
    const tage = w?.tage.length ? w.tage : [auf && !bett && c.minute > 600 ? tagVerschieben(c.heute, 1) : c.heute];
    let z = c.zustand; for (const iso of tage) z = aendereTag(z, iso, fn);
    return fertig({ ...c, zustand: z }, schritt('mond', `${gross(wannText({ tage }, c.heute))}: ${text}`, { zeig: { tag: tage[0] } }));
  };
  if (auf && !(bett && !s.hat('bis|ausschlafen|auf'))) { const um = weckzeit(new Satz(s.t)) ?? 540; c = { ...c, ab: um + 5 }; return tun((b) => schlafeBis(b, um), `Aufstehen um ${uhrText(um)}, die Morgenroutine rückt mit.`); }
  const u = nimmUhr(s, { tageszeit: { name: 'abend' } }); let um = u.start ?? u.ende ?? 1320; if (um < 720) um += 1440;
  return tun((b) => insBettUm(b, um), `Schlafen ab ${uhrText(um)}.`);
}

// ===========================================================================
// Training
// ===========================================================================

const SAETZE = '(\\d+) ?(?:x|×|mal|sätze?(?: ?(?:à|a|mit|zu je|je|von|zu))?) ?(\\d+)(?: ?(sekunden|sek|minuten|min|meter|m|km|kilometer|wiederholungen|wdh))?';
const EINHEIT = { sekunden: 'Sek', sek: 'Sek', minuten: 'Min', min: 'Min', meter: 'm', m: 'm', km: 'km', kilometer: 'km' };

function laufen(s, c) {
  if (s.hat('wochenziel|jahresziel|ziel|insgesamt')) return null;
  const km = /(\d+(?:,\d+)?) ?(?:km|kilometer)(?![\p{L}])/iu.exec(s.t);
  if (!km || !s.hat('gelaufen|gejoggt|gerannt|lauf|laufen|joggen|eintragen|trag\\p{L}*') || s.hat('will|möchte|werde|morgen|plan|um \\d+')) return null;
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
const LOESCH = 'lösch\\p{L}*|entfern\\p{L}*|streich\\p{L}*|weg|raus|nimm .* raus|wegnehmen|rausnehmen|ausfallen|fällt .*(?:aus|weg)|absag\\p{L}*|sag\\p{L}* .* ab|abgesagt|kein(?:e|en)? .* mehr|kein(?:e|en)? (?:bock|lust|zeit) (?:mehr )?(?:auf|für|zum)|räum\\p{L}* .* (?:frei|leer)|frei ?räumen|habe? ich (?:heute |morgen )?kein(?:e|en)?|lass\\p{L}* .* (?:weg|ausfallen)|ohne';

function uebung(s, c) {
  const m = new RegExp(`(?<![\\p{L}\\d])${SAETZE}(?![\\p{L}])`, 'iu').exec(s.t);
  const da = finde(alleUebungen(c.zustand), s.t, (x) => x.u.name, 0.7);
  if (da && s.hat(LOESCH) && !s.hat('heute')) {
    return fertig({ ...c, zustand: speichereWorkout(c.zustand, { ...da.eintrag.w, uebungen: da.eintrag.w.uebungen.filter((u) => u.id !== da.eintrag.u.id) }) }, schritt('hantel', `${da.eintrag.u.name} ist aus ${da.eintrag.w.name} gelöscht.`, { zeig: { seite: 'training' } }));
  }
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

function tagesziele(s, c) {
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
  const was = suche(c, `${links.t} ${rechts.t}`, iso) ?? suche(c, links.t, tagMit(c, links.t) ?? iso);
  if (!was) return /verschieb|verleg/i.test(s.t) ? fertig(c, schritt('punkt', `„${titelAus(links.t.replace(W('verschieb\\p{L}*|verleg\\p{L}*'), ' ')) || 'Das'}“ finde ich nicht im Plan oder Kalender.`)) : null;
  const art = was.block ? { abends: istAbends(was.block.titel) } : {};
  const u = nimmUhr(rechts, { tageszeit, ...art, ab: !nachTag && iso === c.heute ? c.minute : undefined });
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
  let start = um !== null ? blockStart(b) + um : u.start;
  if (start === null && ziel === was.iso && !tageszeit) return rueckfrage(c, `Auf wann soll ich ${b.titel} verschieben?`, [{ text: '1 Stunde später', befehl: `${b.titel} 1 Stunde später` }, { text: 'Morgen', befehl: `Verschieb ${b.titel} auf morgen` }]);
  let z = aendereTag(c.zustand, was.iso, (l) => (ziel === was.iso ? l.filter((x) => x.id !== b.id) : ohneLeereWege(l, l.filter((x) => x.id !== b.id))));
  if (start === null && !tageszeit && (ziel !== c.heute || blockStart(b) > c.minute) && !holeTagesplan(z, ziel).some((x) => ['schule', 'kurs', 'schlaf'].includes(x.kategorie) && blockStart(x) < blockEnde(b) && blockEnde(x) > blockStart(b))) start = blockStart(b);
  if (start === null) { const t = taetigkeit(b.titel); start = findePlatz(holeTagesplan(z, ziel), lang, { ...t, ...(tageszeit ?? {}), eng: Boolean(tageszeit), ab: ziel === c.heute ? c.minute : 0 })?.start ?? blockStart(b); }
  if (start < 300) start += 1440;
  const neu = { ...b, start: zuRohText(start), ende: zuRohText(Math.min(1740, start + lang)) };
  z = aendereTag(z, ziel, (l) => setzeEin(l, neu));
  return fertig({ ...c, zustand: z, letzter: { art: 'block', id: b.id, iso: ziel } }, schritt('punkt', `${b.titel}: jetzt ${tagText(ziel, c.heute)}, ${spanne(neu)}.`, { zeig: { tag: ziel } }));
}
/** Der naechste Tag, an dem so etwas im Plan steht. */
function tagMit(c, text) { for (let i = 0; i < 8; i += 1) { const iso = tagVerschieben(c.heute, i); if (finde(holeTagesplan(c.zustand, iso), text, auchSo)) return iso; } return null; }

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
  const schwach = !s.hat(LOESCH) && !nichts; // nur "kein Joggen": gilt, wenn es so etwas gibt
  if (schwach && !s.hat('kein(?:e|en|er)?')) return null;
  const w = nimmTage(s, c.heute); const iso = w?.tage[0] ?? c.tag ?? c.heute;
  const t = s.t.replace(W(`${LOESCH.replace(/ \.\* /g, ' ')}|kein(?:e|en|er)?`, 'g'), ' ');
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
const ANDERS = 'was anderes|etwas anderes|alles anders|(?:mein\\p{L}* |den )?(?:tag |heute |morgen )+anders(?: planen| machen)?|anders planen|(?:ganzen |kompletten |gesamten )?\\p{L}*plan (?:\\p{L}+ )*neu(?: machen)?|neuen? (?:tages)?plan|statt (?:de[ms] )?(?:\\p{L}+ )?(?:plans?|regulären|normalen)(?: \\p{L}*plans?)?|anstatt|(?:ganzen|kompletten|gesamten) plan|nicht de[nr] normale[nr]? plan|plan (?:\\p{L}+ )*(?:um|ändern|anpassen)';

function einplanen(s, c) {
  const roh = s.t;
  if (/(?<![\p{L}])(?:habe?|bin|war|hatte)(?![\p{L}]).*(?<![\p{L}])(?:\p{Ll}{0,6}ge\p{Ll}{2,}(?:t|en)|gewesen|geschlafen)(?![\p{L}])/u.test(roh.replace(/^ (\p{L})/u, (x) => x.toLowerCase())) && !/verschoben/i.test(roh)) return null; // schon vorbei
  const w = nimmTage(s, c.heute); const tageszeit = nimmTageszeit(s);
  if (w?.tage.length === 1 && s.nimm('(?:im |in den |in meinen |für den )?wochenplan') && /(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)/i.test(roh)) Object.assign(w, { jede: [wochentagVonIso(w.tage[0])], tage: [] });
  const nach = s.nimm('(nach|vor) (?:de[mr]|meine[mr]) ([\\p{L}-]+)'); const gleich = s.nimm('(?:ab )?(?:jetzt|sofort|gleich)(?! (?:mal|noch))') && !w?.jede;
  const inZeit = /(?<![\p{L}])in (?=\d)/iu.test(s.t) ? (() => { const t = new Satz(s.t); const d = t.nimm('in (\\d+(?:,\\d+)?) ?(stunden?|minuten?)'); if (!d) return null; s.t = t.t; return Math.round(zahl(d[1]) * (/^st/i.test(d[2]) ? 60 : 1)); })() : null;
  const ganzerTag = Boolean(s.nimm('(?:de[nr] |für den )?ganzen? tag(?: lang)?|ganztägig|ganztags'));
  const lang = nimmDauer(s);
  const ab = c.ab; const heuteDabei = w ? w.tage.includes(c.heute) : true;
  const u = nimmUhr(s, { tageszeit, abends: istAbends(s.t), ab: heuteDabei && !w?.jede && !(w?.tage.length > 1) ? c.minute : undefined });
  const titel = titelAus(s.t).replace(/^Schule$/, 'Für die Schule lernen'); const art = artVon(c, titel || roh);
  if (!titel || (!art.bekannt && !w && u.start === null && !tageszeit && !lang && !c.imPlan && !/(?<![\p{L}])(?:ich|wir|plan\p{L}*|block)(?![\p{L}])/iu.test(roh))) return null;
  const min = lang ? Math.max(5, Math.round(lang / 60)) : art.dauer;
  if (ganzerTag) { u.start = 540; u.ende = 1230; }
  if (/^mehr (?:freizeit|zeit|pausen?|frei)$/i.test(titel)) {
    const dran = holeTagesplan(c.zustand, w?.tage[0] ?? c.heute).filter((b) => ['sport', 'kurs', 'schule'].includes(b.kategorie) && (w?.tage[0] > c.heute || blockStart(b) > c.minute)).slice(0, 4);
    return rueckfrage(c, dran.length ? 'Gern. Was soll dafür wegfallen?' : 'Da ist schon alles frei.', dran.map((b) => ({ text: b.titel, befehl: `Streich ${tagText(w?.tage[0] ?? c.heute, c.heute)} ${b.titel}` })));
  }
  const fest = u.start ?? (inZeit !== null ? c.minute + inZeit : gleich ? Math.ceil(c.minute / 5) * 5 : null);
  const einsetzen = (bloecke, iso) => {
    let start = fest; let ende = u.ende; let kurz = false;
    if (start === null && ende !== null) start = ende - min;
    if (start === null && nach) { const b = finde(bloecke, nach[2], auchSo)?.eintrag; if (b) start = nach[1].toLowerCase() === 'nach' ? blockEnde(b) : blockStart(b) - min; }
    if (start === null) {
      const p = findePlatz(bloecke, min, { von: tageszeit?.von ?? (ab ? 0 : art.von), bis: tageszeit?.bis ?? (ab ? 1380 : art.bis), eng: Boolean(tageszeit) || (art.eng && !ab), ab: Math.max(iso === c.heute ? c.minute + 5 : 0, ab ?? 0) });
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
  const schonDa = (bloecke) => bloecke.find((b) => naehe(b.titel, titel) >= 0.82 && naehe(titel, b.titel) >= 0.82);

  if (w?.jede) {
    let z = c.zustand; let erster = null;
    for (const tag of w.jede) { const r = einsetzen(z.plan[tag] ?? [], null); if (!r) continue; erster ??= r.block; z = aendereWoche(z, c.heute, tag, (l) => setzeEin(l, r.block)); }
    return erster ? fertig({ ...c, zustand: z }, schritt('kalender', `${titel}: ${wannText(w, c.heute)}, ${spanne(erster)} im Wochenplan.`)) : rueckfrage(c, `Um wie viel Uhr ist ${titel}?`, []);
  }
  let tage = w?.tage.length ? w.tage : [c.planTag ?? c.heute];
  if (tage.length > 1 && tage[0] === c.heute && fest !== null && fest < c.minute) tage = [...tage.slice(1), ...(w.ferien ? [] : [tagVerschieben(tage.at(-1), 1)])]; // heute ist es dafuer zu spaet
  const alt = tage.length === 1 && !c.imPlan ? schonDa(holeTagesplan(c.zustand, tage[0])) : null;
  if (alt && fest === null && u.ende === null && !lang && !tageszeit && !nach) return fertig({ ...c, letzter: { art: 'block', id: alt.id, iso: tage[0] } }, schritt('punkt', `${alt.titel} steht ${tagText(tage[0], c.heute)} schon im Plan: ${spanne(alt)}.`, { zeig: { tag: tage[0] } }), null, [{ text: '1 Stunde später', befehl: `${alt.titel} 1 Stunde später` }]);
  let z = alt ? aendereTag(c.zustand, tage[0], (l) => l.filter((b) => b.id !== alt.id)) : c.zustand; let erster = null;
  for (const iso of tage) { const r = einsetzen(holeTagesplan(z, iso), iso); if (!r) continue; erster ??= { ...r, iso }; z = aendereTag(z, iso, () => r.bloecke); }
  if (!erster) return rueckfrage(c, `${gross(tagText(tage[0], c.heute))} ist nichts mehr frei. Um wie viel Uhr soll ${titel} sein?`, []);
  const { block: b, weg, kurz, schlafen } = erster;
  const art2 = tage.length > 1 ? `${wannText({ tage }, c.heute)}, ${spanne(b)}` : `${tagText(erster.iso, c.heute)}, ${spanne(b)}`;
  const neu = { ...c, zustand: z, ab: blockEnde(b), planTag: erster.iso, imPlan: true, letzter: { art: 'block', id: b.id, iso: erster.iso } };
  const morgen = fest === null && u.ende === null ? [{ text: 'Später', befehl: `${titel} 1 Stunde später` }, ...(tage.length === 1 && erster.iso === c.heute ? [{ text: 'Lieber morgen', befehl: `Verschieb ${titel} auf morgen` }] : [])] : [];
  return fertig(neu, schritt('punkt', `${titel}: ${art2}.${weg.length ? ` Dafür fällt ${weg.slice(0, 2).join(' und ')} weg.` : ''}${schlafen ? ` Schlafen dann ab ${uhrText(schlafen)}.` : ''}${kurz ? ' Mehr Platz war nicht.' : ''}`, { zeig: { tag: erster.iso } }), null, morgen);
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

const BEFEHLE = [timer, aussehen, wohin, fragen, ferienplan, wochenziel, laufen, tagesziele, jahresziel, uebung, schule, training, kalender, aufgabe, tauschen, verschieben, abhaken, loeschen, schlafen, einplanen];

const VERB = '(?:trag|mach|setz|stell|lösch|streich|änder|verschieb|füg|pack|plan|leg|erinner|hak|öffne|zeig|geh|fahr|treff|lern|les|spiel|koch|ess|schwimm|jogg|lauf|üb|putz|räum|kauf|schau|guck|zock|trainier|besuch|arbeit|schreib|will|möchte|muss|werde|soll|bin|hab|pass|start|stopp|bau|schlaf|telefonier|chill)\\p{L}*';
/** "10 Uhr Fruehstueck 11 Uhr Schwimmen": vor jeder weiteren Uhrzeit faengt etwas Neues an. */
function nachUhr(t) {
  const uhr = /(?<![\p{L}\d:.])(?:um )?\d{1,2}(?:[:.]\d\d)? ?uhr(?: \d\d(?!\d| ?uhr))?/giu; const treffer = [...t.matchAll(uhr)];
  if (treffer.length < 2 || W('bis|statt|nein|von|zwischen|auf').test(t) || !/^(?:(?:mein\p{L}* |de[nr] )?(?:tages)?plan |für |heute |morgen |übermorgen |am \p{L}+tag |ist |:)*$/iu.test(t.slice(0, treffer[0].index).trimStart())) return t;
  return treffer.slice(1).reduceRight((x, m) => `${x.slice(0, m.index).trimEnd()}, ${x.slice(m.index)}`, t);
}
/** Steht hier ein Tag und dazu etwas Eigenes? ("am 20. Januar Englisch Test") */
const tagMitInhalt = (t) => { const s = new Satz(t); return Boolean(nimmTage(s, '2026-01-05')) && titelAus(s.t).length > 2; };
/** Trennt "und", "dann", Komma und Punkt - aber nur dort, wo wirklich etwas Neues anfaengt. */
export function zerlege(text) {
  const t = nachUhr(glaette(text)); const teile = []; let rest = t;
  const grenze = /(?:[.!;]\s+|,(?!\d)\s*|\s+)(?:(und dann|und danach|und anschließend|danach|anschließend|dann|und später|außerdem|und außerdem|und|sowie)(?![\p{L}])\s*)?/giu;
  let ab = 0; let m; let vorher = '';
  const neuesVerb = W(VERB); const eigen = (x) => neuesVerb.test(x) || W('timer|farbe|ziele?|termin|aufgabe|um \\d|von \\d+ bis|lernen|schwimmen|joggen|laufen|lesen|kochen|aufräumen|einkaufen|spielen|trainieren|duschen|zocken|kino|\\d+ (?:stunden?|minuten)').test(x);
  while ((m = grenze.exec(t))) {
    if (!m[1] && /^\s+$/.test(m[0])) continue;
    const [links, rechts] = [t.slice(ab, m.index), t.slice(m.index + m[0].length)];
    const punkt = /[.!;]/.test(m[0]) && !/\d[.]/.test(t.slice(m.index - 1, m.index + 1)); const folge = m[1] && !/^(und|sowie)$/i.test(m[1]);
    const stueck = rechts.split(/,|;|(?<!\d)[.!] |(?<![\p{L}])(?:und|dann|danach)(?![\p{L}])/iu)[0];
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
  const text = korrigiere(ohneFloskeln(gesprochen));
  const jetzt = ctx.jetzt ?? new Date();
  let c = { zufall: Math.random, seite: 'heute', ...ctx, jetzt, minute: jetzt.getHours() * 60 + jetzt.getMinutes(), imPlan: /(?<![\p{L}])(?:in|auf) (?:meinen|den) (?:tages)?plan(?![\p{L}])/iu.test(gesprochen) };
  // "danach noch eine Stunde Gitarre": nach dem, worum es eben ging
  const davor = ctx.letzter?.art === 'block' && /^(?:und )?(?:danach|dann|anschließend|hinterher)(?![\p{L}])/iu.test(text) ? holeTagesplan(c.zustand, ctx.letzter.iso).find((b) => b.id === ctx.letzter.id) : null;
  if (davor) c = { ...c, ab: blockEnde(davor), planTag: ctx.letzter.iso };
  const ganz = new Satz(text); const schritte = []; const effekte = []; let auswahl = []; let frage = null;
  const ende = () => ({ ok: schritte.length > 0, schritte, effekte, frage, auswahl, zustand: c.zustand, letzter: c.letzter ?? null });
  if (!ganz.t.trim()) return ende();
  if (ganz.hat('(?:mach|mache|nimm)? ?(?:das |es |alles )?(?:wieder )?(?:rückgängig|zurück(?:nehmen)?)|undo|doch nicht') && ganz.t.trim().split(' ').length <= 7) { effekte.push({ zurueck: true }); schritte.push(schritt('rueckgaengig', 'Rückgängig gemacht')); return ende(); }
  if (/^ (?:hallo|hi|hey|guten (?:morgen|tag|abend)|moin|servus)(?: zenit)?[ .!]*$/i.test(ganz.t)) { frage = 'Hallo! Was soll ich für dich machen?'; auswahl = hilfe(c).auswahl; return ende(); }
  if (/^ (?:danke\p{L}*|vielen dank|super|cool|perfekt|ok(?:ay)?|passt|gut)(?: zenit| dir)?[ .!]*$/iu.test(ganz.t)) { schritte.push(schritt('haken', 'Gern!')); return ende(); }
  if (ganz.hat('hilfe|was kannst du|was geht')) { const h = hilfe(c); frage = h.frage; auswahl = h.auswahl; return ende(); }
  const nimm = (r) => { c = r.c; if (r.schritt) schritte.push(r.schritt); if (r.effekt) effekte.push(r.effekt); auswahl = r.auswahl ?? []; if (r.frage) frage = r.frage; };

  // Listen gehoeren zusammen, auch wenn "und" darin steht.
  if (ganz.hat('\\p{L}*ziele|\\d (?:sachen|dinge)') && !ganz.hat('und (?:mach|stell|trag|lösch)\\p{L}*')) { const r = tagesziele(new Satz(text), c); if (r) { nimm(r); return ende(); } }
  const ganzerFerienplan = ferienplan(new Satz(text), c);
  let teile = zerlege(text);
  if (ganzerFerienplan) { nimm(ganzerFerienplan); teile = teile.filter((t) => !new Satz(t.text).hat('ferien\\p{L}*|plan\\p{L}*|anders|anderes|schlafen|anpass\\p{L}*|pass')); } else if (ganz.hat(ANDERS)) {
    // Erst Platz schaffen, dann der Reihe nach einplanen.
    const inhalt = teile.map((t) => ({ ...t, text: new Satz(t.text).t.replace(W(`(?:ich |wir |mach\\p{L}* |bitte |mir |mein\\p{L}* |de[nmr] |heute |für heute |morgen )*(?:${ANDERS})(?: (?:für )?(?:heute|morgen|machen|bitte|und zwar))*`, 'g'), ' ').trim() })).filter((t) => titelAus(new Satz(t.text).t.replace(W('heute|morgen', 'g'), ' ')).length > 2);
    const tag = nimmTage(new Satz(text), c.heute)?.tage[0] ?? c.heute;
    if (!inhalt.length) {
      if (ferienAm(tag)) { nimm(ferienplan(new Satz(tag === c.heute ? 'Ferienplan nur für heute' : 'Ferienplan morgen'), c)); return ende(); }
      frage = 'Was möchtest du stattdessen machen? Sag es einfach der Reihe nach.'; return ende();
    }
    c = { ...c, planTag: tag, imPlan: true, zustand: aendereTag(istSchultag(c.zustand, tag) && !ganz.hat('nach der schule') ? c.zustand : c.zustand, tag, (l) => raeumeFrei(l, tag === c.heute ? c.minute : 0)) };
    teile = inhalt.map((t) => ({ ...t, folge: 'danach' }));
  }
  for (const t of teile) {
    if (!t.folge && !davor) c = { ...c, ab: undefined };
    const tag = nimmTage(new Satz(t.text), c.heute); if (tag?.tage.length === 1) c = { ...c, planTag: tag.tage[0] }; // "morgen ... und danach": auch das ist morgen
    const klar = t.text.replace(/ (?:an)?statt (?:um |erst )?\d{1,2}(?:[:.]\d\d)?(?: ?uhr(?: \d\d)?)?(?![\p{L}\d])/iu, ' ');
    for (const b of BEFEHLE) { const r = b(new Satz(klar), c); if (r) { nimm(r); break; } }
  }
  if (!schritte.length && !frage) {
    const titel = titelAus(ganz.t);
    frage = titel ? `Was soll ich mit „${titel}“ machen?` : 'Das habe ich nicht verstanden.';
    auswahl = titel ? [{ text: 'Heute in den Plan', befehl: `Ich mache heute ${titel}` }, { text: 'Als Aufgabe', befehl: `Aufgabe: ${titel}` }, { text: 'Als Tagesziel', befehl: `Tagesziel: ${titel}` }] : [{ text: 'Was kannst du?', befehl: 'Hilfe' }];
  }
  if (teile.length > 1 && schritte.length > 1) auswahl = [];
  return ende();
}
