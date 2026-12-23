// Das Training eines Tages (Uebungen, Ausruestung, 3 Ziele) und das Lauftagebuch.
//   zustand.trainingsTage: { iso: {uebungen:{id:true}, ausruestung:{id:true}, ziele:[]} }
//   zustand.laeufe:        [ {id, datum, km, sekunden, notiz} ]

import { neueId } from './plan.js';
import { ausIso, zuIso, tagVerschieben, tageDazwischen, montagDerWoche } from './zeit.js';
import { istWorkoutErledigt, schalteWorkout } from './workout.js';

// ---------------------------------------------------------------------------
// Der Trainingstag
// ---------------------------------------------------------------------------

/** Immer vollstaendig, mit genau 3 Zielen. */
export function trainingsTag(zustand, iso) {
  const tag = zustand.trainingsTage?.[iso];
  return {
    uebungen: { ...(tag?.uebungen ?? {}) },
    ausruestung: { ...(tag?.ausruestung ?? {}) },
    ziele: [0, 1, 2].map((i) => ({
      text: typeof tag?.ziele?.[i]?.text === 'string' ? tag.ziele[i].text : '',
      erledigt: Boolean(tag?.ziele?.[i]?.erledigt),
    })),
  };
}

function mitTag(zustand, iso, tag) {
  return { ...zustand, trainingsTage: { ...(zustand.trainingsTage ?? {}), [iso]: tag } };
}

/** Setzt oder entfernt Haken in "uebungen" bzw. "ausruestung". */
function setzeHaken(zustand, iso, feld, ids, wert) {
  const tag = trainingsTag(zustand, iso);
  for (const id of ids) {
    if (wert) tag[feld][id] = true;
    else delete tag[feld][id];
  }
  return mitTag(zustand, iso, tag);
}

export function schalteUebung(zustand, iso, id) {
  return setzeHaken(zustand, iso, 'uebungen', [id], !trainingsTag(zustand, iso).uebungen[id]);
}

export function schalteAusruestung(zustand, iso, id) {
  return setzeHaken(zustand, iso, 'ausruestung', [id], !trainingsTag(zustand, iso).ausruestung[id]);
}

export function setzeTrainingsZiel(zustand, iso, index, teil) {
  if (![0, 1, 2].includes(index)) return zustand;
  const tag = trainingsTag(zustand, iso);
  tag.ziele[index] = { ...tag.ziele[index], ...teil };
  return mitTag(zustand, iso, tag);
}

export function workoutFortschritt(zustand, iso, workout) {
  const uebungen = workout.uebungen ?? [];
  const haken = trainingsTag(zustand, iso).uebungen;
  const gesamt = uebungen.length;
  const fertig = uebungen.filter((u) => haken[u.id]).length;
  return { gesamt, fertig, anteil: gesamt === 0 ? 0 : fertig / gesamt };
}

function setzeWorkoutHaken(zustand, iso, id, wert) {
  return istWorkoutErledigt(zustand, iso, id) === wert ? zustand : schalteWorkout(zustand, iso, id);
}

/** Uebung umschalten und den Workout-Haken passend mitziehen. */
export function schalteUebungMitAbschluss(zustand, iso, workout, uebungId) {
  const neu = schalteUebung(zustand, iso, uebungId);
  if (!trainingsTag(neu, iso).uebungen[uebungId]) return setzeWorkoutHaken(neu, iso, workout.id, false);
  const { gesamt, fertig } = workoutFortschritt(neu, iso, workout);
  return gesamt > 0 && fertig === gesamt ? setzeWorkoutHaken(neu, iso, workout.id, true) : neu;
}

/** Das ganze Workout abhaken (oder wieder oeffnen) - samt allen Uebungen. */
export function schalteWorkoutGanz(zustand, iso, workout) {
  const wert = !istWorkoutErledigt(zustand, iso, workout.id);
  const ids = (workout.uebungen ?? []).map((u) => u.id);
  return setzeHaken(schalteWorkout(zustand, iso, workout.id), iso, 'uebungen', ids, wert);
}

/** Wirft leere und zu alte Trainingstage weg. */
export function raeumeTrainingsTageAuf(zustand, heuteIso, tage = 400) {
  const behalten = {};
  for (const [iso, tag] of Object.entries(zustand.trainingsTage ?? {})) {
    const leer =
      Object.keys(tag?.uebungen ?? {}).length === 0 &&
      Object.keys(tag?.ausruestung ?? {}).length === 0 &&
      !(tag?.ziele ?? []).some((z) => z?.text || z?.erledigt);
    if (!leer && tageDazwischen(iso, heuteIso) <= tage) behalten[iso] = tag;
  }
  return { ...zustand, trainingsTage: behalten };
}

// ---------------------------------------------------------------------------
// Laeufe
// ---------------------------------------------------------------------------

export function neuerLauf(teil = {}) {
  return {
    id: teil.id ?? neueId(),
    datum: teil.datum ?? zuIso(new Date()),
    km: Number.isFinite(teil.km) ? teil.km : 0,
    sekunden: Number.isFinite(teil.sekunden) ? teil.sekunden : 0,
    notiz: teil.notiz ?? '',
  };
}

/** @returns {string|null} Fehlertext oder null. */
export function pruefeLauf(lauf) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lauf.datum ?? '') || zuIso(ausIso(lauf.datum)) !== lauf.datum) {
    return 'Bitte wähle ein gültiges Datum.';
  }
  if (!(Number.isFinite(lauf.km) && lauf.km > 0)) return 'Wie viele Kilometer bist du gelaufen?';
  if (lauf.km > 200) return 'Mehr als 200 km? Bitte prüfe die Strecke.';
  if (!(Number.isFinite(lauf.sekunden) && lauf.sekunden > 0)) return 'Bitte trage deine Zeit ein.';
  return null;
}

/** Neueste zuerst; am selben Tag der zuletzt eingetragene oben. */
export function alleLaeufe(zustand) {
  const liste = Array.isArray(zustand.laeufe) ? zustand.laeufe : [];
  return [...liste].reverse().sort((a, b) => b.datum.localeCompare(a.datum));
}

export function speichereLauf(zustand, lauf) {
  const liste = zustand.laeufe ?? [];
  const gibtEsSchon = liste.some((l) => l.id === lauf.id);
  return {
    ...zustand,
    laeufe: gibtEsSchon ? liste.map((l) => (l.id === lauf.id ? lauf : l)) : [...liste, lauf],
  };
}

export function loescheLauf(zustand, id) {
  return { ...zustand, laeufe: (zustand.laeufe ?? []).filter((l) => l.id !== id) };
}

const zweistellig = (n) => String(n).padStart(2, '0');

/** 1685 -> "28:05", 3723 -> "1:02:03" */
export function dauerText(sekunden) {
  const s = Math.max(0, Math.round(sekunden) || 0);
  const std = Math.floor(s / 3600);
  const min = Math.floor((s % 3600) / 60);
  const rest = zweistellig(s % 60);
  return std > 0 ? `${std}:${zweistellig(min)}:${rest}` : `${min}:${rest}`;
}

/** Minuten je Kilometer, z. B. "5:32". Ohne sinnvolle Werte "". */
export function tempoText(km, sekunden) {
  return km > 0 && sekunden > 0 ? dauerText(sekunden / km) : '';
}

/** "28" (Minuten), "28:05" oder "1:02:03" -> Sekunden, sonst null. */
export function leseDauer(text) {
  const sauber = String(text ?? '').trim();
  if (!/^(\d{1,3}|\d{1,3}:[0-5]\d|\d{1,2}:[0-5]\d:[0-5]\d)$/.test(sauber)) return null;
  const teile = sauber.split(':').map(Number);
  let sekunden;
  if (teile.length === 1) sekunden = teile[0] * 60;
  else sekunden = teile.reduce((summe, t) => summe * 60 + t, 0);
  return sekunden > 0 ? sekunden : null;
}

const runde = (km) => Math.round(km * 100) / 100;

/** Kilometer je Woche (Mo-So), aelteste zuerst. */
export function wochenKilometer(zustand, heuteIso, wochen = 8) {
  const letzter = montagDerWoche(heuteIso);
  return Array.from({ length: wochen }, (_, i) => {
    const montag = tagVerschieben(letzter, -7 * (wochen - 1 - i));
    const km = alleLaeufe(zustand)
      .filter((l) => montagDerWoche(l.datum) === montag)
      .reduce((summe, l) => summe + l.km, 0);
    return { montag, km: runde(km) };
  });
}

const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

/**
 * Kilometer der laufenden Woche (je Tag), des Monats (je Tag) oder des Jahres (je Monat).
 * @returns {Array<{kurz:string, lang:string, km:number, jetzt:boolean}>}
 */
export function kilometerVerlauf(zustand, heuteIso, art = 'woche') {
  const laeufe = alleLaeufe(zustand);
  const summe = (passt) => runde(laeufe.filter(passt).reduce((s, l) => s + l.km, 0));
  const tag = (iso, kurz) => ({ kurz, lang: ausIso(iso).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }), km: summe((l) => l.datum === iso), jetzt: iso === heuteIso });
  const [jahr, monat] = heuteIso.split('-').map(Number);

  if (art === 'jahr') {
    return MONATE.map((name, i) => ({ kurz: name[0], lang: name, km: summe((l) => l.datum.startsWith(`${jahr}-${zweistellig(i + 1)}`)), jetzt: i + 1 === monat }));
  }
  if (art === 'monat') {
    return Array.from({ length: new Date(jahr, monat, 0).getDate() }, (_, i) => tag(`${jahr}-${zweistellig(monat)}-${zweistellig(i + 1)}`, i % 7 === 0 ? `${i + 1}.` : ''));
  }
  const montag = montagDerWoche(heuteIso);
  return ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((name, i) => tag(tagVerschieben(montag, i), name));
}

/** Laengster und schnellster Lauf (Tempo) sowie die Summen. */
export function laufRekorde(zustand) {
  const laeufe = alleLaeufe(zustand);
  const bester = (liste, besser) =>
    liste.reduce((b, l) => (b === null || besser(l, b) ? l : b), null);
  return {
    laengster: bester(laeufe, (a, b) => a.km > b.km),
    schnellster: bester(
      laeufe.filter((l) => l.km > 0 && l.sekunden > 0),
      (a, b) => a.sekunden / a.km < b.sekunden / b.km,
    ),
    gesamtKm: runde(laeufe.reduce((summe, l) => summe + l.km, 0)),
    anzahl: laeufe.length,
  };
}
