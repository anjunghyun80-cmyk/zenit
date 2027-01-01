// Einstellungen, Backup und die Begruessung beim ersten Start.

import { el } from './dom.js';
import { farbwahl, aussehen } from './aussehen.js';
import { zeigtHeute } from './heute.js';
import { wochenplan, fuegeWocheEin } from './wochenplan.js';
import { sheet, gruppe, gruppenTitel, formzeile, schalter, segment, chips, zeile, fuss, frage, knopf } from './bausteine.js';
import { pflegeWach, wachBleibenMoeglich } from './wecker.js';
import { starteKlingeln, stoppeKlingeln, KLANG_WAHL, KLANGARTEN, klang } from './ton.js';
import { setzeEinstellung, merkeKalenderExport, kalenderVeraltet, leererZustand } from '../logik/zustand.js';
import { VORLAUF_WAHL } from '../logik/timer.js';
import { erzeugeBackup, backupDateiname, leseBackup } from '../logik/backup.js';
import { erzeugeIcs, icsDateiname } from '../logik/ics.js';
import { frischeHeuteAuf } from '../logik/snapshot.js';
import { gibDateiHeraus, leseDateiAus, istStandalone } from '../dateien.js';
import { merke } from '../speicher.js';
import { farbwelle } from './zauber.js';
import { verlaufBlatt } from './assistent.js';

async function backupLaden(app) {
  const text = await leseDateiAus();
  if (text === null) return false;
  const e = leseBackup(text);
  if (!e.ok) { app.toast(e.fehler, 3600); return false; }
  app.uebernimm(e.zustand);
  app.toast('Alles da: Plan und Daten übernommen');
  return true;
}

let probeUhr = 0;

export function oeffneEinstellungen(app) {
  const e = () => app.zustand.einstellungen;
  const setze = (name, wert) => app.setze(setzeEinstellung(app.zustand, name, wert), { still: true });
  const an = (text, name, danach) => formzeile(text, schalter({ an: e()[name], name: text, beiWechsel: (w) => { setze(name, w); danach?.(w); } }));

  const abhaken = () => sheet('Schalter und Töne', () => [
    gruppe([an('Erst abhaken, wenn es losgeht', 'erstAbStart'), formzeile('Schalter in meiner Farbe', schalter({ an: app.schalterfarbe(), name: 'Schalter in meiner Farbe statt Grün', beiWechsel: app.setzeSchalterfarbe })), an('Kleine Töne', 'toeneAn')]),
    el('div', {}, [gruppenTitel('Klang'), segment(KLANGARTEN, e().klangArt, (w) => { setze('klangArt', w); setTimeout(() => klang('verstanden'), 60); }), fuss('Jeder Knopf klingt anders, je nachdem, was er tut und wo er steht.')]),
  ]);
  const heute = () => sheet('Heute-Seite', () => [
    el('div', {}, [gruppenTitel('Das steht auf Heute'), gruppe([['woche', 'Wochenleiste'], ['schule', 'Schule mit Schalter'], ['hinweise', 'Ferien, Feiertage, Termine'], ['ziele', '3 Tagesziele'], ['laufen', 'Laufen'], ['training', 'Training'], ['jahresziele', 'Jahresziele'], ['aufgaben', 'Aufgaben']]
      .map(([name, text]) => formzeile(text, schalter({ an: zeigtHeute(app, name), name: text, beiWechsel: (w) => setze('heuteAus', [...(e().heuteAus ?? []).filter((x) => x !== name), ...(w ? [] : [name])]) }))))]),
    el('div', {}, [gruppenTitel('Damit geht Zenit auf'), chips([['heute', 'Heute'], ['kalender', 'Kalender'], ['ziele', 'Ziele'], ['training', 'Training'], ['timer', 'Timer']].map(([wert, name]) => ({ wert, name })), e().startseite, (w) => setze('startseite', w))]),
    el('div', {}, [gruppenTitel('Ein Tag zählt für die Serie ab'), segment([50, 60, 80, 100].map((p) => ({ wert: p, name: `${p} %` })), e().streakSchwelle, (w) => setze('streakSchwelle', w))]),
  ]);
  const probe = () => { clearTimeout(probeUhr); starteKlingeln(); probeUhr = setTimeout(stoppeKlingeln, 2400); };
  const timer = () => sheet('Timer', () => [
    gruppe([an('Vor Blockende klingeln', 'timerAn'), wachBleibenMoeglich() ? an('Bildschirm immer anlassen', 'wachBleiben', () => pflegeWach(app)) : null]),
    el('div', {}, [gruppenTitel('Klingelton'), segment(KLANG_WAHL, e().klingelton, (w) => { setze('klingelton', w); probe(); })]),
    el('div', {}, [gruppenTitel('Lautstärke'), segment([{ wert: 'leise', name: 'Leise' }, { wert: 'normal', name: 'Normal' }, { wert: 'laut', name: 'Laut' }], e().klingelLaut, (w) => { setze('klingelLaut', w); probe(); })]),
    el('div', {}, [gruppenTitel('So lange vorher'), segment(VORLAUF_WAHL.map((m) => ({ wert: m, name: `${m} Min` })), e().timerVorlauf, (m) => setze('timerVorlauf', m)),
      fuss('Klingelt, solange Zenit offen ist. Bei einem Timer, den du selbst startest, bleibt der Bildschirm von allein an.')]),
  ]);
  const kalender = () => sheet('Kalender', () => [
    gruppe([an('Feiertage in NRW', 'feiertageDE'), an('Feiertage in Korea', 'feiertageKR'),
      an('Schule in den Ferien ausblenden', 'ferienBeachten', () => app.setze(frischeHeuteAuf(app.zustand, app.heute()), { still: true }))]),
    gruppe([zeile({ symbol: 'glocke', titel: 'In den iPhone-Kalender', unter: kalenderVeraltet(app.zustand) ? 'Dein Plan hat sich geändert, bitte neu übernehmen' : 'Erinnert auch, wenn Zenit zu ist', onclick: async () => {
      const wie = await gibDateiHeraus(icsDateiname(), 'text/calendar', erzeugeIcs(app.zustand.plan, { vorlaufMinuten: e().vorlaufMinuten, jetzt: app.jetzt() }), 'Zenit Erinnerungen');
      if (wie !== 'abgebrochen') app.setze(merkeKalenderExport(app.zustand), { still: true });
    } })]),
  ]);
  const daten = (alleZu) => sheet('Meine Daten', (zu) => [
    el('div', {}, [gruppe([
      zeile({ symbol: 'hoch', titel: 'Backup sichern', onclick: async () => { const wie = await gibDateiHeraus(backupDateiname(app.jetzt()), 'application/json', erzeugeBackup(app.zustand, app.jetzt()), 'Zenit Backup'); if (wie === 'geladen') app.toast('Backup gespeichert'); } }),
      zeile({ symbol: 'runter', titel: 'Backup laden', onclick: () => frage('Backup laden?', 'Alles, was gerade in Zenit steht, wird ersetzt.', [{ text: 'Datei auswählen', klasse: '', fn: async () => { if (await backupLaden(app)) { zu(); alleZu(); } } }, { text: 'Abbrechen' }]) }),
      zeile({ symbol: 'liste', titel: 'Meine Woche einfügen', onclick: () => fuegeWocheEin(app) }),
    ]), fuss('Alles liegt nur auf diesem Gerät. Mach ab und zu ein Backup.')]),
    gruppe([zeile({ symbol: 'korb', titel: 'Alles löschen', klasse: 'rot', onclick: () => frage('Wirklich alles löschen?', 'Plan, Ziele, Training und Kalender sind dann weg. Das lässt sich nicht rückgängig machen.', [{ text: 'Alles löschen', klasse: 'gefahr', fn: () => { zu(); alleZu(); app.uebernimm(leererZustand()); app.toast('Alles gelöscht'); } }, { text: 'Behalten' }]) })]),
  ]);

  sheet('Einstellungen', (zu) => [
    el('div', {}, [gruppenTitel('Farbe'), farbwahl(app)]),
    el('div', {}, [gruppenTitel('Helligkeit'), segment([{ wert: 'dunkel', name: 'Dunkel' }, { wert: 'hell', name: 'Hell' }, { wert: 'system', name: 'Wie iPhone' }], app.thema(), (w) => farbwelle(() => app.setzeThema(w)))]),
    gruppe([
      zeile({ symbol: 'liste', titel: 'Wochenplan', pfeil: true, onclick: () => wochenplan(app) }),
      zeile({ symbol: 'farbe', titel: 'Aussehen', pfeil: true, onclick: () => aussehen(app) }),
      zeile({ symbol: 'heute', titel: 'Heute-Seite', pfeil: true, onclick: heute }),
      zeile({ symbol: 'haken', titel: 'Schalter und Töne', pfeil: true, onclick: abhaken }),
      zeile({ symbol: 'timer', titel: 'Timer', pfeil: true, onclick: timer }),
      zeile({ symbol: 'kalender', titel: 'Kalender', pfeil: true, onclick: kalender }),
      zeile({ symbol: 'mikro', titel: 'Assistent', pfeil: true, onclick: verlaufBlatt }),
      zeile({ symbol: 'hoch', titel: 'Meine Daten', pfeil: true, onclick: () => daten(zu) }),
    ]),
    istStandalone() ? null : fuss('Als App: in Safari auf Teilen tippen, dann „Zum Home-Bildschirm“.'),
  ], { beiZu: () => setTimeout(() => app.zeichne(), 280) });
}

/** Begruessung beim allerersten Start. */
export function willkommen(app) {
  sheet('Willkommen bei Zenit', (zu) => [
    el('div', { style: { textAlign: 'center', padding: '6px 10px 0' } }, [
      el('img', { src: 'icons/zenit-192.png', alt: '', width: '96', height: '96', style: { borderRadius: '23px' } }),
      el('h2', { class: 'gruss' }, ['Dein Tag. ', el('span', { class: 'leise', text: 'Dein Jahr. Dein Training.' })]),
      el('p', { class: 'leise', text: 'Alles an einem Ort, nur für dich und nur auf diesem Gerät.' }),
    ]),
    gruppe([
      zeile({ symbol: 'heute', titel: 'Alles auf einen Blick', unter: 'Plan, 3 Tagesziele, Kilometer und Serie' }),
      zeile({ symbol: 'kalender', titel: 'Feiertage und Ferien', unter: 'NRW und Korea stehen schon drin' }),
      zeile({ symbol: 'farbe', titel: 'Deine Farbe', unter: 'In den Einstellungen färbst du die ganze App um' }),
    ]),
    el('div', {}, [
      knopf('Plan aus „Mein Tag“ laden', async () => { if (await backupLaden(app)) zu(); }, '', 'runter'),
      el('div', { style: { marginTop: '8px' } }, [knopf('Mit Beispielplan starten', zu, 'zweit')]),
      fuss('Das Backup bekommst du in „Mein Tag“ oben über die zwei Schieberegler, dann „Backup exportieren“.'),
    ]),
  ], { beiZu: () => merke('begruesst', '1') });
}
