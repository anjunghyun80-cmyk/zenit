// Die vier Kacheln auf "Heute": Kilometer, Training und die Ziele zweier Jahre.
// Alle gleich gebaut: wovon es handelt, ein grosser Wert, eine Zeile dazu.

import { el } from './dom.js';
import { icon } from './icons.js';
import { rund } from './bausteine.js';
import { zahl } from './leben.js';
import { laufBlatt } from './training.js';
import { tagVerschieben, wochentagVonIso } from '../logik/zeit.js';
import { WOCHENTAG_NAMEN } from '../daten/standardplan.js';
import { kilometerVerlauf } from '../logik/training.js';
import { workoutsFuerTag, alleWorkouts, istWorkoutErledigt } from '../logik/workout.js';
import { jahresFortschritt } from '../logik/jahresziele.js';

const km = (n) => (Math.round(n * 10) / 10).toLocaleString('de-DE', { maximumFractionDigits: 1 });

/** Die ganze Karte ist ein Knopf, nur "rechts" liegt darueber. onclick bekommt die Kachel. */
function kachel({ symbol, titel, wert, unter, name, onclick, rechts = null }) {
  return el('div', { class: 'auf', style: { display: 'grid' } }, [el('section', { class: 'kachel neig' }, [
    el('button', { class: 'drauf', type: 'button', 'aria-label': name, onclick: (e) => onclick(e.currentTarget.closest('.kachel')) }),
    el('div', { class: 'kachel-kopf' }, [icon(symbol, 18, 2.2), titel, rechts]),
    typeof wert === 'string' ? el('div', { class: 'wert wort', text: wert }) : wert,
    el('div', { class: 'unter', text: unter }),
  ])]);
}

/** zeigt(name): Ist die Kachel in den Einstellungen eingeschaltet? */
export function kacheln(ctx, zeigt) {
  const jahr = Number(ctx.app.heute().slice(0, 4));
  const alle = [
    zeigt('laufen') && laufkachel(ctx), zeigt('training') && trainingskachel(ctx),
    ...(zeigt('jahresziele') ? [zielkachel(ctx, jahr), zielkachel(ctx, jahr + 1)] : []),
  ].filter(Boolean);
  return alle.length ? el('div', { class: 'kacheln' }, alle) : null;
}

function laufkachel({ app }) {
  const summe = kilometerVerlauf(app.zustand, app.heute(), 'woche').reduce((s, t) => s + t.km, 0);
  return kachel({
    symbol: 'laufen', titel: 'Laufen', name: `Laufen: ${km(summe)} Kilometer diese Woche`,
    wert: el('div', { class: 'wert' }, [zahl(el('span'), summe, km), el('small', { text: 'km' })]), unter: 'diese Woche',
    onclick: (k) => { app.trainingAnsicht = 'laufen'; app.geheZu('training', k); },
    rechts: rund('plus', 'Lauf eintragen', () => laufBlatt(app, null), 'voll'),
  });
}

function trainingskachel({ app, iso }) {
  const art = { symbol: 'hantel', titel: 'Training' };
  const auf = (ansicht) => (k) => { app.trainingAnsicht = ansicht; app.trainingsTag = iso; app.geheZu('training', k); };
  if (!alleWorkouts(app.zustand).length) return kachel({ ...art, wert: 'Noch kein Plan', unter: 'Tippen und anlegen', name: 'Trainingsplan anlegen', onclick: auf('woche') });

  const heute = workoutsFuerTag(app.zustand, iso);
  const w = heute.find((x) => !istWorkoutErledigt(app.zustand, iso, x.id)) ?? heute[0];
  if (w) return kachel({ ...art, wert: w.name, unter: istWorkoutErledigt(app.zustand, iso, w.id) ? 'Geschafft' : `${w.start} Uhr`, name: `Training: ${w.name}`, onclick: auf('heute') });

  let naechstes = '';
  for (let i = 1; i < 8 && !naechstes; i += 1) {
    const tag = tagVerschieben(iso, i);
    const n = workoutsFuerTag(app.zustand, tag)[0];
    if (n) naechstes = `${i === 1 ? 'Morgen' : WOCHENTAG_NAMEN[wochentagVonIso(tag)]}: ${n.name}`;
  }
  return kachel({ ...art, wert: 'Ruhetag', unter: naechstes, name: 'Trainingsplan ansehen', onclick: auf('woche') });
}

function zielkachel({ app }, jahr) {
  const f = jahresFortschritt(app.zustand, jahr);
  return kachel({
    symbol: 'ziel', titel: 'Ziele', name: `Jahresziele ${jahr}`,
    wert: el('div', { class: 'wert', text: String(jahr) }), unter: f.anzahl ? `${f.geschafft} von ${f.anzahl} geschafft` : 'Noch kein Ziel',
    onclick: (k) => app.oeffneJahr(jahr, k),
  });
}
