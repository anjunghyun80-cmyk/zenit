// Alles, was das Aussehen aendert: Farben (fertig oder selbst gemischt), Groesse,
// Hintergrund, Ecken und wie lebhaft sich die Kopfkarte bewegt.

import { el, amHandy } from './dom.js';
import { icon } from './icons.js';
import { klick } from './ton.js';
import { FARBEN, FAECHER, farbstil, mischung } from '../logik/farbe.js';
import { sheet, gruppe, gruppenTitel, formzeile, schalter, segment, zeile, fuss, pille } from './bausteine.js';
import { farbkreis } from './farbkreis.js';
import { farbwelle } from './zauber.js';

/** Farbpunkte zum Antippen. zeige() setzt den Haken an die aktuelle Farbe. */
function farbpunkte(app, farben, beiWahl) {
  const knoepfe = farben.map((f) => {
    const s = farbstil({ id: f.id });
    return el('button', { type: 'button', 'aria-label': f.name, title: f.name, dataset: { id: f.id }, onclick: () => { klick(); farbwelle(() => { app.setzeFarbe({ id: f.id }); beiWahl(); }); } }, [
      el('i', { style: { '--x1': f.grau || (f.l ?? 1) < 0.52 ? s['--a1'] : s['--fest-d'], '--x2': s['--a2'], '--x3': s['--auf'] } }, [icon('haken', 20, 3)]),
    ]);
  });
  const knoten = el('div', { class: 'farbwahl', role: 'group', 'aria-label': 'Farbe der App' }, knoepfe);
  knoten.zeige = () => { for (const k of knoepfe) k.setAttribute('aria-pressed', String(k.dataset.id === app.farbe()?.id)); };
  knoten.zeige();
  return knoten;
}

/** Vorne in den Einstellungen: zwoelf Farben, der Rest liegt eine Ebene tiefer. */
export function farbwahl(app) {
  const punkte = farbpunkte(app, FARBEN.slice(0, 12), () => punkte.zeige());
  return gruppe([punkte, zeile({ titel: 'Farbkreis', hinten: el('i', { class: 'farbpunkt' }), pfeil: true, onclick: () => alleFarben(app, punkte.zeige) })]);
}

function alleFarben(app, beiZu) {
  const punkte = farbpunkte(app, FAECHER.map((id) => FARBEN.find((f) => f.id === id)), () => zeige());

  // Der Kreis folgt dem Finger sofort. Die ganze App umzufaerben kostet mehr, das passiert
  // am Handy ein paar Mal pro Sekunde und am Ende noch einmal genau.
  let uhr = 0; let neu = null;
  const faerbe = () => { uhr = 0; if (neu) app.setzeFarbe(neu); neu = null; };
  const kreis = farbkreis(mischung(app.farbe()), (wahl, fertig) => {
    neu = wahl;
    if (fertig) { clearTimeout(uhr); faerbe(); punkte.zeige(); } else if (!uhr) uhr = setTimeout(faerbe, amHandy ? 110 : 16);
  });
  const zeige = () => { kreis.setze(mischung(app.farbe())); punkte.zeige(); };

  const zufall = () => { klick(); farbwelle(() => { app.setzeFarbe({ h: Math.floor(Math.random() * 360), k: 0.55 + Math.random() * 0.45, l: 0.34 + Math.random() * 0.5 }); zeige(); }); };
  sheet('Farbkreis', () => [
    el('div', {}, [kreis, el('div', { class: 'mitte' }, [pille('Überrasch mich', zufall, { symbol: 'farbe' })])]),
    el('div', {}, [gruppenTitel('Fertige Farben'), gruppe([punkte])]),
  ], { beiZu });
}

export function aussehen(app) {
  const look = app.look();
  const wahl = (titel, name, optionen, wechsel = (tu) => tu()) => el('div', {}, [gruppenTitel(titel), segment(optionen, look[name], (w) => wechsel(() => app.setzeLook(name, w)))]);
  sheet('Aussehen', () => [
    // Am PC gibt es keine Anzeigegroesse, dort zoomt der Browser selbst.
    amHandy ? wahl('Größe', 'groesse', [{ wert: 'klein', name: 'Klein' }, { wert: 'normal', name: 'Normal' }, { wert: 'gross', name: 'Groß' }]) : null,
    wahl('Hintergrund', 'grund', [{ wert: 'getoent', name: 'In meiner Farbe' }, { wert: 'rein', name: 'Neutral' }], farbwelle),
    wahl('Ecken', 'ecken', [{ wert: 'rund', name: 'Rund' }, { wert: 'mittel', name: 'Mittel' }, { wert: 'kantig', name: 'Kantig' }]),
    wahl('Bewegung der großen Karte', 'fluss', [{ wert: 'ruhig', name: 'Ruhig' }, { wert: 'normal', name: 'Normal' }, { wert: 'lebhaft', name: 'Lebhaft' }]),
    el('div', {}, [gruppe([formzeile('Weniger Animationen', schalter({ an: look.ruhe === 'an', name: 'Weniger Animationen', beiWechsel: (an) => app.setzeLook('ruhe', an ? 'an' : 'aus') }))]), fuss('Hilft auf älteren Handys und spart Akku.')]),
  ]);
}
