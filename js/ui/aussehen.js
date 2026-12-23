// Alles, was das Aussehen aendert: Farben (fertig oder selbst gemischt), Groesse,
// Hintergrund, Ecken und wie lebhaft sich die Kopfkarte bewegt.

import { el } from './dom.js';
import { icon } from './icons.js';
import { klick } from './ton.js';
import { FARBEN, FAECHER, farbstil, mischung } from '../logik/farbe.js';
import { sheet, gruppe, gruppenTitel, formzeile, schalter, segment, zeile, fuss, pille } from './bausteine.js';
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
  return gruppe([punkte, zeile({ titel: 'Alle Farben', hinten: el('i', { class: 'farbpunkt' }), pfeil: true, onclick: () => alleFarben(app, punkte.zeige) })]);
}

function alleFarben(app, beiZu) {
  const punkte = farbpunkte(app, FAECHER.map((id) => FARBEN.find((f) => f.id === id)), () => zeige());
  const m = mischung(app.farbe());

  // Hoechstens einmal pro Bild umfaerben, sonst ruckelt das Schieben.
  let wartet = false;
  const faerbe = () => {
    if (wartet) return;
    wartet = true;
    requestAnimationFrame(() => { wartet = false; app.setzeFarbe({ h: m.h, k: m.k, l: m.l }); punkte.zeige(); verlaeufe(); });
  };
  const regler = (feld, name, min, max, step) => {
    const r = el('input', { type: 'range', id: `misch-${feld}`, min, max, step });
    r.addEventListener('input', () => { m[feld] = Number(r.value); faerbe(); });
    r.zeile = el('div', { class: 'regler' }, [el('label', { for: r.id, text: name }), r]);
    return r;
  };
  const ton = regler('h', 'Farbton', 0, 359, 1);
  const kraft = regler('k', 'Kräftig', 0, 1, 0.01);
  const hell = regler('l', 'Hell', 0.26, 0.88, 0.01);
  const bogen = (r, n, wahl) => r.style.setProperty('--bogen', `linear-gradient(90deg, ${Array.from({ length: n }, (_, i) => farbstil(wahl(i / (n - 1)))['--a1']).join(', ')})`);
  const verlaeufe = () => {
    bogen(ton, 19, (t) => ({ h: t * 359, k: Math.max(0.3, m.k), l: m.l }));
    bogen(kraft, 5, (t) => ({ h: m.h, k: t, l: m.l }));
    bogen(hell, 7, (t) => ({ h: m.h, k: m.k, l: 0.26 + t * 0.62 }));
  };
  const zeige = () => {
    Object.assign(m, mischung(app.farbe()));
    ton.value = String(m.h); kraft.value = String(m.k); hell.value = String(m.l);
    punkte.zeige(); verlaeufe();
  };
  zeige();

  const zufall = () => { klick(); farbwelle(() => { app.setzeFarbe({ h: Math.floor(Math.random() * 360), k: 0.55 + Math.random() * 0.45, l: 0.34 + Math.random() * 0.5 }); zeige(); }); };
  sheet('Farben', () => [
    gruppe([punkte]),
    el('div', {}, [gruppenTitel('Selbst mischen'), gruppe([ton.zeile, kraft.zeile, hell.zeile], 'mischer')]),
    el('div', { class: 'mitte' }, [pille('Überrasch mich', zufall, { symbol: 'farbe' })]),
  ], { beiZu });
}

export function aussehen(app) {
  const look = app.look();
  const wahl = (titel, name, optionen, wechsel = (tu) => tu()) => el('div', {}, [gruppenTitel(titel), segment(optionen, look[name], (w) => wechsel(() => app.setzeLook(name, w)))]);
  sheet('Aussehen', () => [
    // Am PC gibt es keine Anzeigegroesse, dort zoomt der Browser selbst.
    matchMedia('(pointer: coarse)').matches ? wahl('Größe', 'groesse', [{ wert: 'klein', name: 'Klein' }, { wert: 'normal', name: 'Normal' }, { wert: 'gross', name: 'Groß' }]) : null,
    wahl('Hintergrund', 'grund', [{ wert: 'getoent', name: 'In meiner Farbe' }, { wert: 'rein', name: 'Neutral' }], farbwelle),
    wahl('Ecken', 'ecken', [{ wert: 'rund', name: 'Rund' }, { wert: 'mittel', name: 'Mittel' }, { wert: 'kantig', name: 'Kantig' }]),
    wahl('Bewegung der großen Karte', 'fluss', [{ wert: 'ruhig', name: 'Ruhig' }, { wert: 'normal', name: 'Normal' }, { wert: 'lebhaft', name: 'Lebhaft' }]),
    el('div', {}, [gruppe([formzeile('Weniger Animationen', schalter({ an: look.ruhe === 'an', name: 'Weniger Animationen', beiWechsel: (an) => app.setzeLook('ruhe', an ? 'an' : 'aus') }))]), fuss('Hilft auf älteren Handys und spart Akku.')]),
  ]);
}
