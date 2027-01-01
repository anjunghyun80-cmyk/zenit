// Der Assistent: antippen, sprechen, OK. Der runde Knopf neben der Tab-Leiste ist auf
// jeder Seite da. Was ein Satz bedeutet, rechnet js/logik/assistent.js aus, das Zuhoeren
// macht hoeren.js. Hier wird gezeigt, ausgefuehrt und auf Wunsch zurueckgenommen.

import { el, id, wenigerBewegung } from './dom.js';
import { icon } from './icons.js';
import { rund, pille, wachsfeld, etwasOffen, sheet, gruppe, knopf, fuss, toast } from './bausteine.js';
import { klang } from './ton.js';
import { fuehlbar } from './gefuehl.js';
import { farbwelle } from './zauber.js';
import { hoere, kannHoeren, schliesseOhr, safari, abIos27 } from './hoeren.js';
import { verstehe, satzOffen, deutungen } from '../logik/assistent.js';
import { eigenerTimer, starteTimer, haltTimer, weiterTimer, loescheTimer, stelleTimer } from './wecker.js';
import { merke, erinnere } from '../speicher.js';

/** Was man auf dieser Seite gut sagen kann. */
const BEISPIELE = {
  heute: ['Morgen um 6 aufstehen und den Rest löschen', 'Jeden Tag 5 Kilometer laufen als Tagesziel', 'Ich gehe heute ins Kino'],
  kalender: ['Zahnarzt am 20. um 15 Uhr', 'Mathearbeit am 21.', 'Oma hat am 12. März Geburtstag'],
  ziele: ['Jeden Tag 5 Kilometer laufen als Tagesziel', 'Neues Jahresziel 300 Kilometer laufen', 'Mein Ziel heute ist Mathe lernen'],
  training: ['Ich bin 5 Kilometer in 28 Minuten gelaufen', 'Liegestütze 4 mal 20', 'Wochenziel 20 Kilometer'],
  timer: ['Timer 10 Minuten', 'Stoppuhr starten', 'Mach die Farbe dunkelgrün'],
};

/** Was gesagt wurde und was daraus wurde, nur auf diesem Geraet. Hilft, wenn etwas nicht klappt. */
const schreibeAuf = (e) => merke('assistent', [...erinnere('assistent', []), e].slice(-40));
const warFalsch = () => { const l = erinnere('assistent', []); if (l.length) { l.at(-1).falsch = true; merke('assistent', l); } };

/** Wer die Haende voll hat, sagt am Ende einfach "Das war's". */
const DAS_WARS = /[ ,.]*(?:und )?(?:(?:das|dass) (?:war|wär|wäre|ist)(?:['’]?s| es)?(?: (?:alles|dann|jetzt))?|das wars|ok(?:ay)? fertig|und fertig|so fertig)[ .!]*$/iu;

let offen = null; // das geoeffnete Blatt
let letzter = null; // worum es zuletzt ging, fuer "das" und "der"
const davor = []; // Stand vor jeder Aenderung, zum Zuruecknehmen

/** Merkt sich alles, was ein Befehl aendern kann. */
const stand = (app) => ({ zustand: app.zustand, farbe: app.farbe(), thema: app.thema(), look: app.look(), timer: eigenerTimer() });

function stelleHer(app) {
  const s = davor.pop();
  if (!s) return false;
  const aussehen = JSON.stringify([s.farbe, s.thema, s.look]) !== JSON.stringify([app.farbe(), app.thema(), app.look()]);
  if (aussehen) farbwelle(() => { app.setzeFarbe(s.farbe); app.setzeThema(s.thema); for (const [k, w] of Object.entries(s.look)) if (app.look()[k] !== w) app.setzeLook(k, w); });
  if (!s.timer && eigenerTimer()) loescheTimer();
  app.setze(s.zustand, { still: true });
  setTimeout(() => app.zeichne(), aussehen ? 60 : 0);
  return true;
}

/** Fuehrt aus, was nicht im Zustand steht. */
function bewirke(app, e) {
  if (e.timer === 'start') { starteTimer(e.ms); app.timerArt = 'timer'; }
  if (e.timer === 'weg') loescheTimer();
  const t = eigenerTimer();
  if (e.timer === 'halt' && t?.endeUm) haltTimer();
  if (e.timer === 'weiter' && t && !t.endeUm) weiterTimer();
  if (e.timer === 'mehr' && t) { const ms = (t.endeUm ? t.endeUm - Date.now() : t.rest) + e.ms; if (ms > 0) stelleTimer(ms); else loescheTimer(); }
  if (e.stoppuhr) {
    const s = erinnere('stoppuhr', { start: null, vorher: 0, runden: [] });
    if (e.stoppuhr === 'start' && !s.start) s.start = Date.now();
    if (e.stoppuhr === 'halt' && s.start) { s.vorher += Date.now() - s.start; s.start = null; }
    merke('stoppuhr', e.stoppuhr === 'null' ? null : s);
    app.timerArt = 'stopp';
  }
  if (e.farbe || e.thema || e.look) farbwelle(() => { if (e.farbe) app.setzeFarbe(e.farbe); if (e.thema) app.setzeThema(e.thema); if (e.look) app.setzeLook(...e.look); });
}

/** Springt dorthin, wo man die Aenderung sieht. zumPlan: gleich hinunter zum Tagesplan. */
function zeige(app, z, zumPlan = false) {
  if (z.tag) {
    app.zeigeTag(z.tag);
    if (zumPlan) setTimeout(() => { const p = document.querySelector('#inhalt .plan')?.closest('.abschnitt'); if (p && app.seite === 'heute') window.scrollTo({ top: p.getBoundingClientRect().top + window.scrollY - Math.round(window.innerHeight * 0.12), behavior: wenigerBewegung() ? 'auto' : 'smooth' }); }, 420);
  }
  else if (z.kalender) { app.kalenderTag = z.kalender; app.kalenderAnsicht = 'monat'; if (app.seite === 'kalender') app.zeichne({ auftritt: true }); else app.geheZu('kalender'); } else if (z.jahr) app.oeffneJahr(z.jahr);
  else if (z.seite) { if (z.ansicht) app.trainingAnsicht = z.ansicht; if (app.seite === z.seite) app.zeichne({ auftritt: true }); else app.geheZu(z.seite); }
}

export function oeffneAssistent(app) {
  if (offen || etwasOffen()) return;
  const vorher = document.activeElement;
  const gesagt = el('p', { class: 'gesagt', 'aria-live': 'polite' });
  const ergebnis = el('div', { class: 'ergebnis', role: 'status' });
  const eingabe = wachsfeld({ placeholder: 'Oder schreib es', 'aria-label': 'Dem Assistenten schreiben', maxlength: 4000, enterkeyhint: 'send' });
  const senden = rund('senden', 'Ausführen', () => { const t = eingabe.value; eingabe.value = ''; eingabe.dispatchEvent(new Event('input')); eingabe.blur(); mache(t); }, 'voll');
  const tippt = () => { zeile.classList.toggle('tippt', Boolean(eingabe.value.trim())); };
  const mikro = fuehlbar(el('button', { class: 'mikro', type: 'button', 'aria-label': 'Sprechen' }, [el('i'), el('i'), icon('mikro', 30, 1.9)]));
  const mikroWort = el('b'); const mikroHilfe = el('span'); const unterMikro = el('p', { class: 'mikrotext' }, [mikroWort, mikroHilfe]);
  const zeile = el('div', { class: 'schreibzeile' }, [eingabe, senden]);
  // OK steht immer an derselben Stelle: beim Sprechen heisst es "mach das", danach "zeig es mir".
  let beiOk = null; const ok = knopf('OK', () => { if (eingabe.value.trim()) senden.click(); else beiOk?.(); }, 'ok');
  const tasten = el('div', { class: 'tasten' }, [mikro, ok]);
  const setzeOk = (fn) => { beiOk = fn; ok.hidden = !fn; tasten.classList.toggle('mit-ok', Boolean(fn)); };
  const blatt = el('section', { class: 'assistent', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Assistent' }, [
    el('div', { class: 'assistent-kopf' }, [el('span', { class: 'griffleiste' }), rund('kreuz', 'Schließen', () => zu())]),
    gesagt, ergebnis, unterMikro, tasten, zeile,
  ]);
  const grund = el('div', { class: 'blende assistent-grund' }, [blatt]);
  let ohr = null; let angefangen = ''; let schauUhr = 0; let warsUhr = 0;

  const zu = () => {
    if (!offen) return;
    offen = null; ohr?.halt(); ohr = null; schliesseOhr(); clearTimeout(schauUhr); clearTimeout(warsUhr);
    document.removeEventListener('keydown', taste);
    grund.classList.add('zu');
    setTimeout(() => { grund.remove(); if (!etwasOffen()) document.body.classList.remove('fest'); vorher?.focus?.({ preventScroll: true }); }, 260);
  };
  const taste = (e) => { if (e.key === 'Escape') zu(); };

  const sage = (text, leise = false) => { gesagt.textContent = text; gesagt.classList.toggle('leise', leise); gesagt.classList.toggle('lang', text.length > 90); gesagt.scrollTop = gesagt.scrollHeight; };
  const vorschlaege = (liste, fn) => el('div', { class: 'vorschlaege' }, liste.map((v) => pille(v.text, () => fn(v))));
  const zeigeBeispiele = () => ergebnis.replaceChildren(vorschlaege((BEISPIELE[app.seite] ?? BEISPIELE.heute).map((text) => ({ text, befehl: text })), (v) => mache(v.befehl)));

  const frage = (text) => verstehe(text, { zustand: app.zustand, heute: app.heute(), jetzt: app.jetzt(), tag: app.seite === 'heute' ? app.tag : undefined, seite: app.seite, farbe: app.farbe(), timerLaeuft: Boolean(eigenerTimer()), letzter });

  /** Waehrend des Sprechens: So verstehe ich das bis jetzt. Geaendert wird noch nichts. */
  const schaue = (text) => {
    clearTimeout(schauUhr);
    schauUhr = setTimeout(() => {
      if (!ohr || !offen) return;
      const r = satzOffen(text) && text.split(' ').length < 6 ? null : frage(text); const schritte = r?.schritte.filter((s) => !s.amEnde && s.symbol !== 'frage') ?? [];
      if (schritte.length) { const v = el('div', { class: 'karten vorschau' }, schritte.map(karte)); ergebnis.replaceChildren(v); v.scrollTop = v.scrollHeight; unter('Passt das?', 'Dann tipp auf OK. Oder rede einfach weiter.'); } else if (!ergebnis.querySelector('.vorschau')) ergebnis.replaceChildren();
    }, 200);
  };

  const mache = (text, { gesprochen = false, protokoll } = {}) => {
    if (!text.trim()) return;
    angefangen = ''; setzeOk(null); unter('', '');
    sage(`„${text.trim()}“`);
    const alt = stand(app);
    const r = frage(text);
    letzter = r.letzter;
    schreibeAuf({ zeit: app.jetzt().toISOString(), seite: app.seite, text: text.trim(), getan: [...r.schritte.map((s) => s.text), ...(r.frage ? [`? ${r.frage}`] : [])].join(' / '), ...(gesprochen ? { ohr: protokoll } : {}) });

    if (r.effekte.some((e) => e.zurueck)) {
      const ging = stelleHer(app);
      klang(ging ? 'zurueck' : 'frage');
      ergebnis.replaceChildren(karte({ symbol: 'rueckgaengig', text: ging ? 'Rückgängig gemacht' : 'Es gibt nichts zum Zurücknehmen.' })); setzeOk(zu);
      return;
    }
    const geaendert = r.zustand !== app.zustand || r.effekte.some((e) => !e.seite && !e.tag);
    if (geaendert) { davor.push(alt); if (davor.length > 20) davor.shift(); }
    if (r.zustand !== app.zustand) app.setze(r.zustand, { still: true });
    for (const e of r.effekte) bewirke(app, e);
    const wohin = r.effekte.find((e) => e.seite || e.tag);
    if (wohin) { klang('auf'); zu(); setTimeout(() => zeige(app, wohin), 120); return; }
    if (geaendert) setTimeout(() => app.zeichne(), r.effekte.some((e) => e.farbe || e.thema) ? 60 : 0);

    klang(r.frage ? 'frage' : 'verstanden');
    const wo = r.schritte.find((s) => s.zeig); const ziel = wo?.zeig; const zumPlan = Boolean(ziel?.tag) && !['ziel', 'liste', 'rucksack'].includes(wo.symbol);
    ergebnis.replaceChildren(...(r.schritte.length ? [el('div', { class: 'karten' }, r.schritte.map(karte))] : []), ...(r.frage ? [el('p', { class: 'rueckfrage', text: r.frage })] : []),
      vorschlaege([
        ...(geaendert ? [{ text: 'Rückgängig', tu: () => nichtSo(text) }] : []),
        ...r.auswahl.map((a) => ({ text: a.text, tu: () => { if (a.statt) stelleHer(app); mache(a.befehl); } })),
      ], (v) => v.tu()));
    if (geaendert) unter('Erledigt', ziel ? 'Mit OK siehst du es.' : '');
    if (geaendert || !r.frage) setzeOk(() => { klang('zu'); zu(); if (ziel && geaendert) setTimeout(() => zeige(app, ziel, zumPlan), 120); });
  };

  /** Zurueck, und gleich fragen, wie es gemeint war. */
  const nichtSo = (text) => {
    stelleHer(app); warFalsch(); klang('zurueck'); unter('', ''); setzeOk(zu);
    const wahl = deutungen(text, app.heute());
    ergebnis.replaceChildren(el('p', { class: 'rueckfrage', text: wahl.length ? 'Rückgängig gemacht. War es anders gemeint?' : 'Rückgängig gemacht.' }), vorschlaege(wahl, (v) => mache(v.befehl)));
  };
  const karte = (s) => el('div', { class: 'antwort' }, [el('span', { class: 'symbolfeld' }, [icon(s.symbol, 19)]), el('div', {}, [el('b', { text: s.text }), ...(s.zeilen ?? []).map((z) => el('span', { class: 'antwort-zeile' }, [el('span', { text: z.uhr }), z.text]))])]);

  const AUS = {
    taub: 'Das iPhone gibt mir das Mikrofon gerade nicht. Tipp unten ins Feld und nimm das Mikrofon der Tastatur, oder versuch es in einer Minute noch mal.',
    verboten: 'Ich darf nicht zuhören. Tipp unten ins Feld und nimm das Mikrofon der Tastatur, oder erlaube das Mikrofon in den iPhone-Einstellungen.',
    netz: 'Zum Zuhören brauche ich Internet. Schreiben geht auch ohne.',
    leer: 'Ich habe nichts gehört. Tipp auf das Mikrofon und sprich noch mal.',
  };
  const unter = (wort, hilfe) => { mikroWort.textContent = wort; mikroHilfe.textContent = hilfe; unterMikro.hidden = !wort; };
  const still = () => { ohr = null; blatt.classList.remove('hoert', 'wartet'); mikro.setAttribute('aria-label', 'Sprechen'); unter('', ''); setzeOk(null); };
  const HILFE = 'Sprich, so lange du willst. Dann tipp auf OK.';
  /** Der Text steht da, ausgefuehrt ist noch nichts: weiterreden, ausfuehren oder neu. */
  const halteFest = (text, hinweis, ausfuehren) => {
    angefangen = text; sage(`${text} …`);
    ergebnis.replaceChildren(el('p', { class: 'rueckfrage', text: hinweis }), vorschlaege([
      { text: 'Weiterreden', tu: () => sprich() },
      { text: 'Neu anfangen', tu: () => { angefangen = ''; zeigeBeispiele(); sprich(); } }], (v) => v.tu()));
    setzeOk(ausfuehren ? () => mache(text, { gesprochen: true }) : null);
  };
  const sprich = () => {
    if (ohr) { ohr.fertig(); return; } // zweiter Tipp: Ich bin fertig
    if (!kannHoeren()) { sage(AUS.taub, true); zeile.classList.add('wichtig'); eingabe.focus(); return; }
    klang('hoert');
    sage(angefangen ? `${angefangen} …` : 'Ich höre zu …', !angefangen);
    zeile.classList.remove('wichtig');
    blatt.classList.add('hoert'); mikro.setAttribute('aria-label', 'Fertig'); unter('Ich höre zu', HILFE); setzeOk(() => ohr?.fertig());
    const ganz = (text) => [angefangen, text].filter(Boolean).join(' ');
    ohr = hoere({
      beiText: (text) => {
        if (!offen) return;
        const alles = ganz(text); sage(alles); schaue(alles.replace(DAS_WARS, '')); if (!ergebnis.querySelector('.vorschau')) unter('Ich höre zu', HILFE);
        clearTimeout(warsUhr); if (DAS_WARS.test(alles)) warsUhr = setTimeout(() => ohr?.fertig(), 1300);
      },
      beiWarten: (an) => { blatt.classList.toggle('wartet', an); if (an) unter('Einen Moment …', ''); else unter('Jetzt sprechen', HILFE); },
      beiStill: (wann) => { if (!offen) return; if (wann === 'anfang') sage('Ich höre noch nichts. Sprich ruhig etwas lauter.', true); else unter('Ich höre noch zu', 'War das alles? Dann tipp auf OK.'); },
      beiEnde: (wie, text, protokoll) => {
        still(); clearTimeout(schauUhr); clearTimeout(warsUhr);
        if (!offen || wie === 'zu') return;
        const alles = ganz(text).replace(DAS_WARS, '').trim();
        if (wie === 'pause' && alles) { klang('frage'); halteFest(alles, 'Das Mikrofon ist aus, dein Text ist noch da.', true); return; }
        if (wie !== 'ok' || !alles) { schreibeAuf({ zeit: app.jetzt().toISOString(), seite: app.seite, text: '', getan: `nichts gehört (${wie})`, ohr: protokoll }); sage(AUS[wie] ?? AUS.leer, true); klang('hinweis'); zeile.classList.toggle('wichtig', !['leer', 'ok'].includes(wie)); return; }
        if (satzOffen(alles) && !frage(alles).schritte.length) { klang('frage'); halteFest(alles, 'Und weiter?', false); return; } // mitten im Satz: nichts tun, sondern weiterreden lassen
        mache(alles, { gesprochen: true, protokoll });
      },
    });
    if (!ohr) still();
  };

  mikro.addEventListener('click', sprich);
  eingabe.addEventListener('input', tippt);
  eingabe.addEventListener('focus', () => { ohr?.halt(); schliesseOhr(); }); // die Tastatur hat ein eigenes Mikrofon
  eingabe.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); senden.click(); } });
  grund.addEventListener('pointerdown', (e) => {
    if (e.target !== grund) return;
    if (ohr && !gesagt.classList.contains('leise')) { ok.animate?.([{ scale: 1 }, { scale: 1.05 }, { scale: 1 }], { duration: 320, easing: 'ease-out' }); return; } // schon etwas gesagt: nicht aus Versehen wegtippen
    klang('zu'); zu();
  });
  document.addEventListener('keydown', taste);

  setzeOk(null); offen = { zu };
  document.body.append(grund);
  document.body.classList.add('fest');
  zeigeBeispiele();
  sprich(); // gleich los: Der Tipp auf den Knopf erlaubt das Mikrofon
  if (!kannHoeren()) mikro.hidden = true;
}

/** Einstellungen, Assistent: was er zuletzt verstanden hat, zum Nachsehen und Weitergeben. */
export function verlaufBlatt() {
  const liste = erinnere('assistent', []).slice().reverse();
  const zeit = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
  let fassung = '?'; globalThis.caches?.keys().then((k) => { fassung = k.join(' ') || '?'; }).catch(() => {});
  const alsText = () => [`Zenit-Assistent, Fassung ${fassung}, Safari ${safari() || '?'}, iOS 27: ${abIos27() ? 'ja' : 'nein'}, als App: ${matchMedia('(display-mode: standalone)').matches || navigator.standalone === true ? 'ja' : 'nein'}`, ...liste.map((e) => `${e.falsch ? 'FALSCH ' : ''}${zeit.format(new Date(e.zeit))} „${e.text}“ -> ${e.getan}${e.ohr ? ` [${e.ohr.join(', ')}]` : ''}`)].join('\n');
  sheet('Assistent', (zu) => [
    liste.length ? gruppe(liste.map((e) => el('div', { class: 'zeile' }, [el('span', { class: 'zeile-text' }, [el('b', { text: e.text ? `„${e.text}“` : 'Nichts gehört' }), el('span', { text: `${e.falsch ? 'Zurückgenommen: ' : ''}${e.getan}` })])]))) : el('p', { class: 'leise mitte', text: 'Hier steht, was du zu ihm gesagt hast.' }),
    liste.length ? el('div', {}, [
      knopf('Kopieren', async () => { try { await navigator.clipboard.writeText(alsText()); toast('Kopiert'); } catch { toast('Kopieren hat nicht geklappt'); } }, '', 'liste'),
      el('div', { style: { marginTop: '8px' } }, [knopf('Liste leeren', () => { merke('assistent', null); zu(); }, 'zweit')]),
      fuss('Die Liste bleibt auf diesem Gerät. Klappt etwas nicht, kopier sie und schick sie mit.'),
    ]) : null,
  ]);
}

/** Der runde Knopf neben der Tab-Leiste. */
export function starteAssistent(app) {
  const k = id('sprich');
  k.append(icon('mikro', 27, 1.9));
  fuehlbar(k);
  k.addEventListener('click', () => oeffneAssistent(app));
}
