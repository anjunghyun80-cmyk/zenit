// Einstellungen, Backup und die Begruessung beim ersten Start.

import { el } from './dom.js';
import { icon } from './icons.js';
import { klick } from './ton.js';
import { FARBEN, farbstil } from '../logik/farbe.js';
import { sheet, gruppe, gruppenTitel, formzeile, schalter, segment, zeile, fuss, frage, knopf } from './bausteine.js';
import { setzeWachBleiben, wachBleibenMoeglich } from './wecker.js';
import { starteKlingeln, stoppeKlingeln } from './ton.js';
import { setzeEinstellung, merkeKalenderExport, kalenderVeraltet, leererZustand } from '../logik/zustand.js';
import { VORLAUF_WAHL } from '../logik/timer.js';
import { erzeugeBackup, backupDateiname, leseBackup } from '../logik/backup.js';
import { erzeugeIcs, icsDateiname } from '../logik/ics.js';
import { frischeHeuteAuf } from '../logik/snapshot.js';
import { gibDateiHeraus, leseDateiAus, istStandalone } from '../dateien.js';
import { merke } from '../speicher.js';
import { farbwelle } from './zauber.js';

/** Farbauswahl: fertige Farben und ein Regler fuer jeden Ton dazwischen. Faerbt sofort um. */
function farbwahl(app) {
  const knoepfe = FARBEN.map((f) => {
    const s = farbstil({ id: f.id });
    return el('button', { type: 'button', 'aria-label': f.name, title: f.name, dataset: { id: f.id }, onclick: () => { klick(); farbwelle(() => { app.setzeFarbe({ id: f.id }); regler.value = String(f.h); zeige(); }); } }, [
      el('i', { style: { '--x1': f.id === 'nacht' || f.grau ? s['--a1'] : s['--fest-d'], '--x2': s['--a2'], '--x3': s['--auf'] } }, [icon('haken', 20, 3)]),
    ]);
  });
  const bogen = `linear-gradient(90deg, ${Array.from({ length: 19 }, (_, i) => farbstil({ h: i * 20 })['--fest-d']).join(', ')})`;
  const regler = el('input', { type: 'range', id: 'farbregler', min: 0, max: 359, step: 1, style: { '--bogen': bogen } });
  regler.addEventListener('input', () => { app.setzeFarbe({ h: Number(regler.value) }); zeige(); });
  const zeige = () => { for (const k of knoepfe) k.setAttribute('aria-pressed', String(k.dataset.id === app.farbe()?.id)); };
  regler.value = String(app.farbe()?.h ?? FARBEN.find((f) => f.id === app.farbe()?.id)?.h ?? FARBEN[0].h);
  zeige();
  return gruppe([
    el('div', { class: 'farbwahl', role: 'group', 'aria-label': 'Farbe der App' }, knoepfe),
    el('div', { class: 'regler' }, [el('label', { for: 'farbregler', text: 'Oder eine eigene Farbe' }), regler]),
  ]);
}

async function backupLaden(app) {
  const text = await leseDateiAus();
  if (text === null) return false;
  const e = leseBackup(text);
  if (!e.ok) { app.toast(e.fehler, 3600); return false; }
  app.uebernimm(e.zustand);
  app.toast('Alles da: Plan und Daten übernommen');
  return true;
}

export function oeffneEinstellungen(app) {
  const e = () => app.zustand.einstellungen;
  const setze = (name, wert) => app.setze(setzeEinstellung(app.zustand, name, wert), { still: true });
  const an = (text, name, danach) => formzeile(text, schalter({ an: e()[name], name: text, beiWechsel: (w) => { setze(name, w); danach?.(w); } }));

  const abhaken = () => sheet('Schalter und Töne', () => [
    gruppe([an('Erst abhaken, wenn es losgeht', 'erstAbStart'), formzeile('Schalter in meiner Farbe', schalter({ an: app.schalterfarbe(), name: 'Schalter in meiner Farbe statt Grün', beiWechsel: app.setzeSchalterfarbe })), an('Kleine Töne', 'toeneAn')]),
  ]);
  const timer = () => sheet('Timer', () => [
    gruppe([an('Vor Blockende klingeln', 'timerAn'), wachBleibenMoeglich() ? an('Bildschirm anlassen', 'wachBleiben', setzeWachBleiben) : null,
      zeile({ titel: 'Klingelton testen', onclick: () => { starteKlingeln(); setTimeout(stoppeKlingeln, 1500); } })]),
    el('div', {}, [gruppenTitel('So lange vorher'), segment(VORLAUF_WAHL.map((m) => ({ wert: m, name: `${m} Min` })), e().timerVorlauf, (m) => setze('timerVorlauf', m)),
      fuss('Klingelt nur, solange Zenit offen und das iPhone nicht gesperrt ist.')]),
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
    ]), fuss('Alles liegt nur auf diesem Gerät. Mach ab und zu ein Backup.')]),
    gruppe([zeile({ symbol: 'korb', titel: 'Alles löschen', klasse: 'rot', onclick: () => frage('Wirklich alles löschen?', 'Plan, Ziele, Training und Kalender sind dann weg. Das lässt sich nicht rückgängig machen.', [{ text: 'Alles löschen', klasse: 'gefahr', fn: () => { zu(); alleZu(); app.uebernimm(leererZustand()); app.toast('Alles gelöscht'); } }, { text: 'Behalten' }]) })]),
  ]);

  sheet('Einstellungen', (zu) => [
    el('div', {}, [gruppenTitel('Farbe'), farbwahl(app)]),
    el('div', {}, [gruppenTitel('Helligkeit'), segment([{ wert: 'dunkel', name: 'Dunkel' }, { wert: 'hell', name: 'Hell' }, { wert: 'system', name: 'Wie iPhone' }], app.thema(), (w) => farbwelle(() => app.setzeThema(w)))]),
    gruppe([
      zeile({ symbol: 'haken', titel: 'Schalter und Töne', pfeil: true, onclick: abhaken }),
      zeile({ symbol: 'timer', titel: 'Timer', pfeil: true, onclick: timer }),
      zeile({ symbol: 'kalender', titel: 'Kalender', pfeil: true, onclick: kalender }),
      zeile({ symbol: 'hoch', titel: 'Meine Daten', pfeil: true, onclick: () => daten(zu) }),
    ]),
    istStandalone() ? null : fuss('Als App: in Safari auf Teilen tippen, dann „Zum Home-Bildschirm“.'),
  ], { beiZu: () => setTimeout(() => app.zeichne(), 280) });
}

/** Begruessung beim allerersten Start. */
export function willkommen(app) {
  sheet('Willkommen bei Zenit', (zu) => [
    el('div', { style: { textAlign: 'center', padding: '6px 10px 0' } }, [
      el('img', { src: 'icons/icon-192.png', alt: '', width: '96', height: '96', style: { borderRadius: '23px' } }),
      el('h2', { style: { font: '700 30px/1.1 var(--schrift-gross)', letterSpacing: '-.03em', margin: '18px 0 8px' } }, ['Dein Tag. ', el('span', { class: 'leise', text: 'Dein Jahr. Dein Training.' })]),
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
      fuss('Das Backup bekommst du in „Mein Tag“ über Zahnrad, Backup und „Backup exportieren“.'),
    ]),
  ], { beiZu: () => merke('begruesst', '1') });
}
