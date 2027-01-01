// Der Assistent: antippen, sprechen, fertig. Der runde Knopf neben der Tab-Leiste ist auf
// jeder Seite da. Was ein Satz bedeutet, rechnet js/logik/assistent.js aus, das Zuhoeren
// macht hoeren.js. Hier wird gezeigt, ausgefuehrt und auf Wunsch zurueckgenommen.

import { el, id } from './dom.js';
import { icon } from './icons.js';
import { rund, pille, feld, etwasOffen } from './bausteine.js';
import { klang } from './ton.js';
import { fuehlbar } from './gefuehl.js';
import { farbwelle } from './zauber.js';
import { hoere, kannHoeren } from './hoeren.js';
import { verstehe } from '../logik/assistent.js';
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
  const mikro = fuehlbar(el('button', { class: 'mikro', type: 'button', 'aria-label': 'Sprechen' }, [el('i'), el('i'), icon('mikro', 30, 1.9)]));
  const zeile = el('div', { class: 'schreibzeile' }, [eingabe, senden]);
  const blatt = el('section', { class: 'assistent', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Assistent' }, [
    el('div', { class: 'assistent-kopf' }, [el('span', { class: 'griffleiste' }), rund('kreuz', 'Schließen', () => zu())]),
    gesagt, ergebnis, mikro, zeile,
  ]);
  const grund = el('div', { class: 'blende assistent-grund' }, [blatt]);
  let ohr = null; let zuUhr = 0;

  const zu = () => {
    if (!offen) return;
    offen = null; ohr?.halt(); ohr = null; clearTimeout(zuUhr);
    document.removeEventListener('keydown', taste);
    grund.classList.add('zu');
    setTimeout(() => { grund.remove(); if (!etwasOffen()) document.body.classList.remove('fest'); vorher?.focus?.({ preventScroll: true }); }, 260);
  };
  const taste = (e) => { if (e.key === 'Escape') zu(); };

  const sage = (text, leise = false) => { gesagt.textContent = text; gesagt.classList.toggle('leise', leise); };
  const vorschlaege = (liste, fn) => el('div', { class: 'vorschlaege' }, liste.map((v) => pille(v.text, () => fn(v))));
  const zeigeBeispiele = () => ergebnis.replaceChildren(vorschlaege((BEISPIELE[app.seite] ?? BEISPIELE.heute).map((text) => ({ text, befehl: text })), (v) => mache(v.befehl)));

  const mache = (text) => {
    if (!text.trim()) return;
    clearTimeout(zuUhr);
    sage(`„${text.trim()}“`);
    const alt = stand(app);
    const r = verstehe(text, { zustand: app.zustand, heute: app.heute(), jetzt: app.jetzt(), tag: app.seite === 'heute' ? app.tag : undefined, seite: app.seite, farbe: app.farbe(), timerLaeuft: Boolean(eigenerTimer()), letzter });
    letzter = r.letzter;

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
        ...(geaendert ? [{ text: 'Rückgängig', tu: () => { stelleHer(app); klang('zurueck'); sage('Rückgängig gemacht', true); zeigeBeispiele(); } }] : []),
        ...(ziel && geaendert ? [{ text: 'Ansehen', tu: () => { zu(); setTimeout(() => zeige(app, ziel), 120); } }] : []),
        ...r.auswahl.map((a) => ({ text: a.text, tu: () => { if (a.statt) stelleHer(app); mache(a.befehl); } })),
      ], (v) => v.tu()));
  };
  const karte = (s) => el('div', { class: 'antwort' }, [el('span', { class: 'symbolfeld' }, [icon(s.symbol, 19)]), el('div', {}, [el('b', { text: s.text }), ...(s.zeilen ?? []).map((z) => el('span', { class: 'antwort-zeile' }, [el('span', { text: z.uhr }), z.text]))])]);

  const AUS = {
    taub: 'Ich höre gerade nichts. Tipp unten ins Feld und nimm das Mikrofon der Tastatur.',
    verboten: 'Ich darf nicht zuhören. Tipp unten ins Feld und nimm das Mikrofon der Tastatur, oder erlaube das Mikrofon in den iPhone-Einstellungen.',
    netz: 'Zum Zuhören brauche ich Internet. Schreiben geht auch ohne.',
    leer: 'Ich habe nichts gehört. Tipp auf das Mikrofon und sprich noch mal.',
  };
  const sprich = () => {
    clearTimeout(zuUhr);
    if (ohr) { ohr.halt(); return; }
    if (!kannHoeren()) { sage(AUS.taub, true); zeile.classList.add('wichtig'); eingabe.focus(); return; }
    klang('hoert');
    sage('Ich höre zu …', true);
    zeile.classList.remove('wichtig');
    blatt.classList.add('hoert'); blatt.classList.remove('stimme');
    ohr = hoere({
      beiStimme: () => blatt.classList.add('stimme'),
      beiText: (text, fertig) => { if (!offen) return; sage(text); if (fertig) { ohr = null; blatt.classList.remove('hoert', 'stimme'); mache(text); } },
      beiEnde: (wie) => { ohr = null; blatt.classList.remove('hoert', 'stimme'); if (!offen || wie === 'ok') return; sage(AUS[wie], true); klang('hinweis'); zeile.classList.toggle('wichtig', wie !== 'leer'); },
    });
    if (!ohr) blatt.classList.remove('hoert');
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

/** Der runde Knopf neben der Tab-Leiste. */
export function starteAssistent(app) {
  const k = id('sprich');
  k.append(icon('mikro', 27, 1.9));
  fuehlbar(k);
  k.addEventListener('click', () => oeffneAssistent(app));
}
