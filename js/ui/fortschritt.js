// Serie, Medaillen und Statistik - oeffnet sich ueber die Flamme.

import { el } from './dom.js';
import { sheet, gruppe, gruppenTitel, zeile, fuss } from './bausteine.js';
import { zeigeMedaille } from './medaille.js';
import { berechneTagesStreak, berechneHabitStreak, MEDAILLEN } from '../logik/streak.js';
import { heatmap } from '../logik/statistik.js';
import { tagVerschieben } from '../logik/zeit.js';
import { HABITS } from '../daten/standardplan.js';

/** Der aelteste Tag mit Daten. Davor gab es die App nicht - er zaehlt nicht als verpasst. */
const ersterTag = (app) => Object.keys(app.zustand.snapshots ?? {}).sort()[0] ?? app.heute();

const lesen = (app) => {
  const ab = ersterTag(app);
  return (iso) => (iso < ab ? { bloecke: [], erledigt: {}, aufgaben: [], workouts: [], ziele: [] } : app.tagDaten(iso));
};

export const tagesSerie = (app) => berechneTagesStreak(lesen(app), app.heute(), app.zustand.einstellungen.streakSchwelle);

/** Kleine Muenze fuer Kachel und Regal. */
export const muenze = (zahl, hat) => el('span', { class: `muenze ${hat ? '' : 'zu'}`, 'aria-hidden': 'true' }, [el('span', { text: String(zahl) })]);

export function fortschrittBlatt(app) {
  const heute = app.heute();
  const hole = lesen(app);
  const serie = tagesSerie(app);
  const kennzahl = (wert, text) => el('div', {}, [el('b', { text: wert }), el('span', { text })]);
  const gewohnheiten = HABITS.map((h) => ({ ...h, ...berechneHabitStreak(hole, heute, h.titel) })).filter((h) => h.laengste > 0);

  sheet('Dein Fortschritt', () => [
    el('div', { class: 'kennzahlen' }, [
      kennzahl(String(serie.aktuell), serie.aktuell === 1 ? 'Tag in Folge' : 'Tage in Folge'),
      kennzahl(String(serie.laengste), 'längste Serie'),
    ]),
    el('div', {}, [
      gruppenTitel('Medaillen'),
      gruppe([el('div', { class: 'regal' }, MEDAILLEN.map((tage) => {
        const hat = serie.laengste >= tage;
        const fehlt = tage - serie.aktuell;
        return el('button', { type: 'button', 'aria-label': `${tage}-Tage-Medaille ${hat ? 'ansehen' : `, noch ${fehlt} Tage`}`, onclick: () => zeigeMedaille(tage, hat ? 'ansehen' : fehlt) }, [
          muenze(tage, hat), el('span', {}, [`${tage} Tage`, el('small', { text: hat ? 'Geschafft' : `noch ${fehlt}` })]),
        ]);
      }))]),
      fuss('Tippe auf eine Medaille, dann kannst du sie in 3D drehen.'),
    ]),
    el('div', {}, [
      gruppenTitel('Die letzten 12 Wochen'),
      gruppe([el('div', { class: 'heat', role: 'img', 'aria-label': `Von ${tagVerschieben(heute, -83)} bis heute` }, heatmap(hole, heute, 12).flat().map((t) => el('i', {
        class: t.zukunft || !t.gesamt ? 'nichts' : '', style: { '--w': `${t.prozent}%` }, title: t.zukunft ? null : `${t.iso}: ${t.prozent} %`,
      })))]),
      fuss(`Ein Tag zählt für die Serie, wenn du mindestens ${app.zustand.einstellungen.streakSchwelle} Prozent schaffst.`),
    ]),
    gewohnheiten.length ? el('div', {}, [gruppenTitel('Gewohnheiten'), gruppe(gewohnheiten.map((h) => zeile({ titel: h.name, unter: `Rekord ${h.laengste}`, wert: `${h.aktuell}× in Folge` })))]) : null,
  ]);
}
