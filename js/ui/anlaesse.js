// Die schmalen Zeilen unter der Kopfkarte von "Heute": Termine, Feiertage, Ferien und
// immer die Schule mit ihren Zeiten und einem Schalter. Bewusst ruhig gehalten.

import { el, wenigerBewegung } from './dom.js';
import { icon } from './icons.js';
import { gruppe, schalter } from './bausteine.js';
import { landName } from './kalender.js';
import { TERMIN_SYMBOLE, ferienSymbol } from './symbole.js';
import { feiertageAm, ferienAm } from '../logik/feiertage.js';
import { istSchultag, wechsleSchule, schulzeit } from '../logik/freieTage.js';
import { termineAm } from '../logik/termine.js';
import { ausIso, spanne } from '../logik/zeit.js';

const TAG_MONAT = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long' });

/** Eine Zeile pro Anlass: was es ist, rechts das Wichtigste dazu. */
const anlass = (symbol, titel, wert, hinten = null) => el('div', { class: 'zeile' }, [
  icon(symbol, 20, 2.1), el('span', { class: 'zeile-text' }, [el('b', { text: titel })]), el('span', { class: 'wert zahl', text: wert }), hinten,
]);

/** @param ctx  siehe tagesKontext   @param {(name:string)=>boolean} zeigt  ist der Teil in den Einstellungen an? */
export function anlaesse(ctx, zeigt) {
  const alle = [...(zeigt('hinweise') ? besonderes(ctx) : []), zeigt('schule') ? schule(ctx) : null].filter(Boolean);
  return alle.length ? el('div', { class: 'auf' }, [gruppe(alle, 'hinweise')]) : null;
}

function besonderes({ app, iso }) {
  const e = app.zustand.einstellungen;
  // Feiern beide Laender dasselbe (Neujahr), reicht eine Zeile.
  const feste = new Map();
  for (const f of feiertageAm(iso, { de: e.feiertageDE, kr: e.feiertageKR })) feste.set(f.name, [...(feste.get(f.name) ?? []), landName(f)].filter(Boolean));
  const ferien = ferienAm(iso);
  return [
    ...termineAm(app.zustand, iso).map((t) => anlass(TERMIN_SYMBOLE[t.art], t.titel, t.uhrzeit ? `${t.uhrzeit} Uhr` : t.alter ? `wird ${t.alter}` : '')),
    ...[...feste].map(([name, laender]) => anlass('stern', name, laender.join(' und '))),
    // Das Enddatum statt "noch 14 Tage": Das klang, als waeren die Ferien erst in 14 Tagen.
    ferien ? anlass(ferienSymbol(ferien.name), ferien.name, iso === ferien.bis ? 'letzter Tag' : `bis ${TAG_MONAT.format(ausIso(ferien.bis))}`) : null,
  ];
}

/** Ist Schule, stehen die Zeiten da, sonst "Frei". Der Schalter nimmt sie fuer diesen Tag in den Plan oder heraus. */
function schule({ app, iso, bloecke }) {
  const zeit = schulzeit(app.zustand, iso);
  if (!zeit) return null;
  const an = istSchultag(app.zustand, iso);
  return anlass('rucksack', 'Schule', an ? spanne(zeit) : 'Frei', schalter({ an, name: `Schule im Plan, ${spanne(zeit)} Uhr`, beiWechsel: (w) => {
    const vorher = new Set(bloecke.map((b) => b.id));
    // Erst legt sich der Schalter um, dann baut sich der Tag neu auf.
    setTimeout(() => {
      app.setze(wechsleSchule(app.zustand, iso, w));
      zeigeNeue(vorher);
      app.toast(w ? `Schule steht im Plan, ${spanne(zeit)}` : 'Schule ist aus dem Plan');
    }, 260);
  } }));
}

/** Was gerade neu in den Plan gekommen ist, kommt einzeln herein. */
function zeigeNeue(vorher) {
  if (wenigerBewegung()) return;
  let n = 0;
  for (const k of document.querySelectorAll('#inhalt .plan [data-block], #inhalt .tagesleiste [data-block]')) {
    if (vorher.has(k.dataset.block) || k.dataset.block.startsWith('frei-')) continue;
    const stueck = k.closest('.tagesleiste');
    k.animate(stueck ? [{ transform: 'scaleY(0)', opacity: 0 }, { transform: 'none', opacity: 1 }] : [{ opacity: 0, transform: 'translate3d(0,-14px,0)' }, { opacity: 1, transform: 'none' }], { duration: 400, delay: n * 40, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'backwards' });
    n += 1;
  }
}
