// Der Assistent: antippen, sprechen, fertig. Der runde Knopf neben der Tab-Leiste ist auf
// jeder Seite da. Was ein Satz bedeutet, rechnet js/logik/assistent.js aus, das Zuhoeren
// macht hoeren.js. Hier wird gezeigt, ausgefuehrt und auf Wunsch zurueckgenommen.

import { el, id, svgEl } from './dom.js';
import { icon } from './icons.js';
import { rund, pille, feld, etwasOffen, sheet, gruppe, knopf, fuss, toast } from './bausteine.js';
import { klang } from './ton.js';
import { fuehlbar } from './gefuehl.js';
import { farbwelle } from './zauber.js';
import { hoere, kannHoeren, safari } from './hoeren.js';
import { verstehe, satzOffen, deutungen } from '../logik/assistent.js';
import { eigenerTimer, starteTimer, haltTimer, weiterTimer, loescheTimer, stelleTimer } from './wecker.js';
import { merke, erinnere } from '../speicher.js';

/** Was man auf dieser Seite gut sagen kann. */
const BEISPIELE = {
  heute: ['Ich gehe heute ins Kino', 'Pass meinen Plan für die Ferien an', 'Joggen eine Stunde später'],
  kalender: ['Zahnarzt am 20. um 15 Uhr', 'Mathearbeit am 21.', 'Oma hat am 12. März Geburtstag'],
  ziele: ['Neues Jahresziel 300 Kilometer laufen', 'Mein Ziel heute ist Mathe lernen', 'Was steht heute an?'],
  training: ['Ich bin 5 Kilometer in 28 Minuten gelaufen', 'Liegestütze 4 mal 20', 'Wochenziel 20 Kilometer'],
  timer: ['Timer 10 Minuten', 'Stoppuhr starten', 'Mach die Farbe dunkelgrün'],
};

/** Was gesagt wurde und was daraus wurde, nur auf diesem Geraet. Hilft, wenn etwas nicht klappt. */
const schreibeAuf = (e) => merke('assistent', [...erinnere('assistent', []), e].slice(-40));
const warFalsch = () => { const l = erinnere('assistent', []); if (l.length) { l.at(-1).falsch = true; merke('assistent', l); } };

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

/** Springt dorthin, wo man die Aenderung sieht. */
function zeige(app, z) {
  if (z.tag) app.zeigeTag(z.tag);
  else if (z.kalender) { app.kalenderTag = z.kalender; app.kalenderAnsicht = 'monat'; if (app.seite === 'kalender') app.zeichne({ auftritt: true }); else app.geheZu('kalender'); } else if (z.jahr) app.oeffneJahr(z.jahr);
  else if (z.seite) { if (z.ansicht) app.trainingAnsicht = z.ansicht; if (app.seite === z.seite) app.zeichne({ auftritt: true }); else app.geheZu(z.seite); }
}

export function oeffneAssistent(app) {
  if (offen || etwasOffen()) return;
  const vorher = document.activeElement;
  const gesagt = el('p', { class: 'gesagt', 'aria-live': 'polite' });
  const ergebnis = el('div', { class: 'ergebnis', role: 'status' });
  const eingabe = feld({ placeholder: 'Oder schreib es', 'aria-label': 'Dem Assistenten schreiben', maxlength: 300, enterkeyhint: 'send' });
  const senden = rund('senden', 'Ausführen', () => { const t = eingabe.value; eingabe.value = ''; tippt(); eingabe.blur(); mache(t); }, 'voll');
  const tippt = () => { zeile.classList.toggle('tippt', Boolean(eingabe.value.trim())); };
  const rest = svgEl('svg', { class: 'restring', viewBox: '0 0 100 100', 'aria-hidden': 'true' }); rest.append(svgEl('circle', { cx: 50, cy: 50, r: 47, pathLength: 100 }));
  const mikro = fuehlbar(el('button', { class: 'mikro', type: 'button', 'aria-label': 'Sprechen' }, [el('i'), el('i'), icon('mikro', 30, 1.9), icon('haken', 32, 2.4), rest]));
  const unterMikro = el('p', { class: 'mikrotext' });
  const zeile = el('div', { class: 'schreibzeile' }, [eingabe, senden]);
  const blatt = el('section', { class: 'assistent', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Assistent' }, [
    el('div', { class: 'assistent-kopf' }, [el('span', { class: 'griffleiste' }), rund('kreuz', 'Schließen', () => zu())]),
    gesagt, ergebnis, mikro, unterMikro, zeile,
  ]);
  const grund = el('div', { class: 'blende assistent-grund' }, [blatt]);
  let ohr = null; let angefangen = ''; let schauUhr = 0;

  const zu = () => {
    if (!offen) return;
    offen = null; ohr?.halt(); ohr = null; clearTimeout(schauUhr);
    document.removeEventListener('keydown', taste);
    grund.classList.add('zu');
    setTimeout(() => { grund.remove(); if (!etwasOffen()) document.body.classList.remove('fest'); vorher?.focus?.({ preventScroll: true }); }, 260);
  };
  const taste = (e) => { if (e.key === 'Escape') zu(); };

  const sage = (text, leise = false) => { gesagt.textContent = text; gesagt.classList.toggle('leise', leise); };
  const vorschlaege = (liste, fn) => el('div', { class: 'vorschlaege' }, liste.map((v) => pille(v.text, () => fn(v))));
  const zeigeBeispiele = () => ergebnis.replaceChildren(vorschlaege((BEISPIELE[app.seite] ?? BEISPIELE.heute).map((text) => ({ text, befehl: text })), (v) => mache(v.befehl)));

  const frage = (text) => verstehe(text, { zustand: app.zustand, heute: app.heute(), jetzt: app.jetzt(), tag: app.seite === 'heute' ? app.tag : undefined, seite: app.seite, farbe: app.farbe(), timerLaeuft: Boolean(eigenerTimer()), letzter });

  /** Waehrend des Sprechens: So verstehe ich das bis jetzt. Geaendert wird noch nichts. */
  const schaue = (text) => {
    clearTimeout(schauUhr);
    schauUhr = setTimeout(() => {
      if (!ohr || !offen) return;
      const r = satzOffen(text) ? null : frage(text);
      if (r?.schritte.length) ergebnis.replaceChildren(el('div', { class: 'vorschau' }, r.schritte.map(karte)));
      else if (!ergebnis.querySelector('.vorschau')) ergebnis.replaceChildren();
    }, 140);
  };

  const mache = (text, { gesprochen = false, protokoll } = {}) => {
    if (!text.trim()) return;
    angefangen = '';
    sage(`„${text.trim()}“`);
    const alt = stand(app);
    const r = frage(text);
    letzter = r.letzter;
    schreibeAuf({ zeit: app.jetzt().toISOString(), seite: app.seite, text: text.trim(), getan: [...r.schritte.map((s) => s.text), ...(r.frage ? [`? ${r.frage}`] : [])].join(' / '), ...(gesprochen ? { ohr: protokoll } : {}) });

    if (r.effekte.some((e) => e.zurueck)) {
      const ging = stelleHer(app);
      klang(ging ? 'zurueck' : 'frage');
      ergebnis.replaceChildren(karte({ symbol: 'rueckgaengig', text: ging ? 'Rückgängig gemacht' : 'Es gibt nichts zum Zurücknehmen.' }));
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
    const ziel = r.schritte.find((s) => s.zeig)?.zeig;
    ergebnis.replaceChildren(...r.schritte.map(karte), ...(r.frage ? [el('p', { class: 'rueckfrage', text: r.frage })] : []),
      vorschlaege([
        ...(geaendert ? [{ text: 'Rückgängig', tu: () => nichtSo(text) }] : []),
        ...(ziel && geaendert ? [{ text: 'Ansehen', tu: () => { zu(); setTimeout(() => zeige(app, ziel), 120); } }] : []),
        ...r.auswahl.map((a) => ({ text: a.text, tu: () => { if (a.statt) stelleHer(app); mache(a.befehl); } })),
      ], (v) => v.tu()));
  };

  /** Zurueck, und gleich fragen, wie es gemeint war. */
  const nichtSo = (text) => {
    stelleHer(app); warFalsch(); klang('zurueck');
    const wahl = deutungen(text, app.heute());
    ergebnis.replaceChildren(el('p', { class: 'rueckfrage', text: wahl.length ? 'Rückgängig gemacht. War es anders gemeint?' : 'Rückgängig gemacht.' }), vorschlaege(wahl, (v) => mache(v.befehl)));
  };
  const karte = (s) => el('div', { class: 'antwort' }, [el('span', { class: 'symbolfeld' }, [icon(s.symbol, 19)]), el('div', {}, [el('b', { text: s.text }), ...(s.zeilen ?? []).map((z) => el('span', { class: 'antwort-zeile' }, [el('span', { text: z.uhr }), z.text]))])]);

  const AUS = {
    taub: 'Ich höre gerade nichts. Tipp unten ins Feld und nimm das Mikrofon der Tastatur.',
    verboten: 'Ich darf nicht zuhören. Tipp unten ins Feld und nimm das Mikrofon der Tastatur, oder erlaube das Mikrofon in den iPhone-Einstellungen.',
    netz: 'Zum Zuhören brauche ich Internet. Schreiben geht auch ohne.',
    leer: 'Ich habe nichts gehört. Tipp auf das Mikrofon und sprich noch mal.',
  };
  const still = () => { ohr = null; blatt.classList.remove('hoert', 'endet'); mikro.setAttribute('aria-label', 'Sprechen'); unterMikro.textContent = ''; };
  const sprich = () => {
    if (ohr) { ohr.fertig(); return; } // zweiter Tipp: Ich bin fertig
    if (!kannHoeren()) { sage(AUS.taub, true); zeile.classList.add('wichtig'); eingabe.focus(); return; }
    klang('hoert');
    sage(angefangen ? `${angefangen} …` : 'Ich höre zu …', !angefangen);
    zeile.classList.remove('wichtig');
    blatt.classList.add('hoert'); mikro.setAttribute('aria-label', 'Fertig'); unterMikro.textContent = 'Sprich in Ruhe. Tipp, wenn du fertig bist.';
    const ganz = (text) => [angefangen, text].filter(Boolean).join(' ');
    ohr = hoere({
      // Klingt der Satz fertig, reichen gut 2 Sekunden Stille. Fehlt noch etwas, wartet er laenger.
      pause: (text) => (satzOffen(ganz(text)) ? 6000 : frage(ganz(text)).schritte.length ? 2300 : 3600),
      beiText: (text) => { if (!offen) return; sage(ganz(text)); schaue(ganz(text)); },
      beiRest: (ms) => { blatt.classList.toggle('endet', ms !== null); if (ms !== null) mikro.style.setProperty('--rest', `${ms}ms`); },
      beiStill: () => { if (offen) sage('Ich höre noch nichts. Sprich ruhig etwas lauter.', true); },
      beiEnde: (wie, text, protokoll) => {
        still(); clearTimeout(schauUhr);
        if (!offen || wie === 'zu') return;
        const alles = ganz(text);
        if (wie !== 'ok') { schreibeAuf({ zeit: app.jetzt().toISOString(), seite: app.seite, text: '', getan: `nichts gehört (${wie})`, ohr: protokoll }); sage(AUS[wie] ?? AUS.leer, true); klang('hinweis'); zeile.classList.toggle('wichtig', wie !== 'leer'); return; }
        if (satzOffen(alles) && !frage(alles).schritte.length) { // mitten im Satz: nichts tun, sondern weiterreden lassen
          angefangen = alles; klang('frage'); sage(`${alles} …`);
          ergebnis.replaceChildren(el('p', { class: 'rueckfrage', text: 'Und weiter? Tipp auf das Mikrofon und sprich den Rest.' }), vorschlaege([{ text: 'Neu anfangen', tu: () => { angefangen = ''; zeigeBeispiele(); sprich(); } }], (v) => v.tu()));
          return;
        }
        mache(alles, { gesprochen: true, protokoll });
      },
    });
    if (!ohr) still();
  };

  mikro.addEventListener('click', sprich);
  eingabe.addEventListener('input', tippt);
  eingabe.addEventListener('focus', () => { ohr?.halt(); });
  eingabe.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); senden.click(); } });
  grund.addEventListener('pointerdown', (e) => { if (e.target === grund) { klang('zu'); zu(); } });
  document.addEventListener('keydown', taste);

  offen = { zu };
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
  const alsText = () => [`Zenit-Assistent, Safari ${safari() || 'nein'}, als App: ${matchMedia('(display-mode: standalone)').matches || navigator.standalone === true ? 'ja' : 'nein'}`, ...liste.map((e) => `${e.falsch ? 'FALSCH ' : ''}${zeit.format(new Date(e.zeit))} „${e.text}“ -> ${e.getan}${e.ohr ? ` [${e.ohr.join(', ')}]` : ''}`)].join('\n');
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
