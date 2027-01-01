// Die Trainingsseite mit drei Ansichten:
//   Heute     - was ich mache, was ich brauche, was ich erreichen will
//   Laufen    - Kilometer nach Woche, Monat und Jahr, Wochenziel, Rekorde
//   Wochenplan- welches Training an welchem Tag

import { el } from './dom.js';
import { icon } from './icons.js';
import { schalter, markiere, abschnitt, gruppe, zeile, rund, pille, sheet, feld, wachsfeld, chips, knopf, wischbar, gruppenTitel, segment, ring, titelzeile, klappteil, vonText } from './bausteine.js';
import { tick, klick, klang } from './ton.js';
import { konfetti, feuerwerk } from './feier.js';
import { zahl } from './leben.js';
import { raeder, zahlrad, dauerrad, tagesrad, tagName, radzeile, zeitpaar } from './rad.js';
import { mengenStufen, MENGE_START, mitZehntel, zehntelVon, vermuteteZeit } from '../logik/rad.js';
import { WOCHENTAGE, WOCHENTAG_KURZ, WOCHENTAG_NAMEN } from '../daten/standardplan.js';
import { montagDerWoche, tagVerschieben, formatiereDatumLang, formatiereDatumMittel, formatiereDauer, wochentagVonIso } from '../logik/zeit.js';
import { setzeEinstellung } from '../logik/zustand.js';
import { WORKOUT_ARTEN, EINHEITEN, neuesWorkout, neueUebung, neuesTeil, uebungText, pruefeWorkout, speichereWorkout, loescheWorkout, workoutsFuerTag, alleWorkouts, istWorkoutErledigt, vorschlaegeAusPlan, minutenProWoche } from '../logik/workout.js';
import { trainingsTag, schalteAusruestung, setzeTrainingsZiel, workoutFortschritt, schalteUebungMitAbschluss, schalteWorkoutGanz, neuerLauf, pruefeLauf, alleLaeufe, speichereLauf, loescheLauf, tempoText, dauerText, kilometerVerlauf, laufRekorde } from '../logik/training.js';

const KM = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
export const km = (n) => KM.format(Math.round(n * 10) / 10);
const symbolFuer = (w) => ({ cardio: 'laufen', verein: 'pokal' }[w.art] ?? 'hantel');

export function seiteTraining(app) {
  app.trainingAnsicht ??= 'heute';
  const ansicht = { heute: tagesansicht, laufen: laufansicht, woche: wochenansicht }[app.trainingAnsicht];
  // Auf "Heute" kein Plus: geaendert wird direkt an der Uebungsliste.
  const knoepfe = { laufen: () => rund('plus', 'Lauf eintragen', () => laufBlatt(app, null), 'voll'), woche: () => rund('plus', 'Neues Training', () => workoutBlatt(app, null), 'voll') }[app.trainingAnsicht]?.() ?? [];
  return el('div', {}, [
    titelzeile('Training', null, knoepfe),
    segment([{ wert: 'heute', name: 'Heute' }, { wert: 'laufen', name: 'Laufen' }, { wert: 'woche', name: 'Wochenplan' }], app.trainingAnsicht, (w) => {
      const reihe = ['heute', 'laufen', 'woche'];
      const von = reihe.indexOf(w) > reihe.indexOf(app.trainingAnsicht) ? 'rechts' : 'links';
      app.trainingAnsicht = w;
      setTimeout(() => app.zeichne({ auftritt: true, von }), 180);
    }),
    ansicht(app),
  ]);
}

// ---------------------------------------------------------------------------
// Heute
// ---------------------------------------------------------------------------

function tagesansicht(app) {
  const iso = app.trainingsTag;
  const workouts = workoutsFuerTag(app.zustand, iso);
  const kopf = held(app, iso, workouts);
  const ctx = { app, iso, zukunft: iso > app.heute(), frische: kopf.frische };
  return el('div', { class: 'spalten' }, [
    el('div', { class: 'spalte' }, [wochentage(app, iso), kopf.knoten, ...workouts.map((w) => uebungsliste(ctx, w))]),
    el('div', { class: 'spalte' }, [el('div', { class: 'auf' }, [gruppe([workouts.length ? packliste(ctx, workouts) : null, ziele(ctx)])])]),
  ]);
}

function held(app, iso, workouts) {
  const balken = el('i');
  const stand = el('b');
  const riesig = el('div', { class: 'riesig' });
  const erstes = workouts.find((w) => !istWorkoutErledigt(app.zustand, iso, w.id)) ?? workouts[0];
  const wann = iso === app.heute() ? 'Heute' : WOCHENTAG_NAMEN[wochentagVonIso(iso)];
  if (!erstes) {
    return { frische: () => {}, knoten: el('div', { class: 'auf' }, [el('header', { class: 'held neig' }, [
      el('div', { class: 'held-oben' }, [wann]), el('div', { class: 'riesig lang', text: 'Ruhetag' }),
      el('div', { style: { marginTop: '14px' } }, [pilleHeld('Training planen', () => workoutBlatt(app, null))]),
    ])]) };
  }

  const frische = () => {
    const teile = workouts.map((w) => {
      const f = workoutFortschritt(app.zustand, iso, w);
      return f.gesamt ? f : { gesamt: 1, fertig: istWorkoutErledigt(app.zustand, iso, w.id) ? 1 : 0 };
    });
    const gesamt = teile.reduce((s, t) => s + t.gesamt, 0);
    const fertig = teile.reduce((s, t) => s + t.fertig, 0);
    balken.style.setProperty('--p', `${(fertig / gesamt) * 100}%`);
    zahl(riesig, (fertig / gesamt) * 100, (n) => `${Math.round(n)} %`);
    stand.textContent = fertig === gesamt ? 'Training geschafft' : `${fertig} von ${gesamt} erledigt`;
  };
  frische();
  return { frische, knoten: el('div', { class: 'auf' }, [el('header', { class: 'held neig' }, [
    el('div', { class: 'held-oben' }, [`${wann}, ${erstes.start} bis ${erstes.ende}`, icon(symbolFuer(erstes), 24)]),
    el('h2', { text: erstes.name }), riesig,
    el('div', { class: 'balken', style: { marginTop: '14px' } }, [balken]),
    el('div', { class: 'held-unten' }, [el('div', {}, [stand])]),
  ])]) };
}
const pilleHeld = (text, fn) => el('button', { class: 'pille', type: 'button', style: { background: 'var(--auf)', color: 'var(--a1)', minHeight: '44px' }, onclick: fn }, [text]);

function wochentage(app, iso) {
  const montag = montagDerWoche(iso);
  return el('nav', { class: 'streifen auf', 'aria-label': 'Tag wählen' }, WOCHENTAGE.map((t, i) => {
    const tag = tagVerschieben(montag, i);
    const w = workoutsFuerTag(app.zustand, tag);
    const fertig = w.filter((x) => istWorkoutErledigt(app.zustand, tag, x.id)).length;
    const r = ring(w.length ? fertig / w.length : 0);
    r.append(el('span', { style: { position: 'relative' } }, [w.length ? icon(symbolFuer(w[0]), 18, 2.1) : '·']));
    return el('button', { type: 'button', class: tag === app.heute() ? 'heute' : '', 'aria-current': tag === iso ? 'date' : null, 'aria-label': `${formatiereDatumLang(tag)}${w.length ? `, ${w.map((x) => x.name).join(', ')}` : ', kein Training'}`, onclick: () => { klick(); app.trainingsTag = tag; app.zeichne(); } }, [el('span', { text: WOCHENTAG_KURZ[t] }), r]);
  }));
}

function uebungsliste({ app, iso, zukunft, frische }, w) {
  const sperre = zukunft ? 'Der Tag kommt erst noch' : null;
  const liste = [];
  const alles = schalter({ an: istWorkoutErledigt(app.zustand, iso, w.id), name: `${w.name} komplett`, gesperrt: sperre, beiWechsel: () => { app.setze(schalteWorkoutGanz(app.zustand, iso, w), { still: true }); gleich(true); } });
  const alleZeile = el('div', { class: 'zeile' }, [
    el('span', { class: 'zeile-text' }, [el('b', { text: 'Training gemacht' })]), alles,
  ]);
  const gleich = (feiern = false) => {
    const tag = trainingsTag(app.zustand, iso);
    for (const { u, s, z } of liste) {
      const an = Boolean(tag.uebungen[u.id]);
      s.setze(an);
      if (z.classList.contains('fertig') !== an) { if (feiern) markiere(z, an); else z.classList.toggle('fertig', an); }
    }
    const fertig = istWorkoutErledigt(app.zustand, iso, w.id);
    alles.setze(fertig);
    if (alleZeile.classList.contains('fertig') !== fertig) { alleZeile.classList.toggle('fertig', fertig); if (fertig && feiern) { markiere(alleZeile, true); konfetti(); } }
    frische();
  };
  const zeilen = w.uebungen.map((u) => {
    const s = schalter({ an: false, name: `${u.name} erledigt`, gesperrt: sperre, beiWechsel: () => { app.setze(schalteUebungMitAbschluss(app.zustand, iso, w, u.id), { still: true }); gleich(true); } });
    const z = el('div', { class: 'zeile' }, [el('span', { class: 'zeile-text' }, [el('b', { text: u.name })]), el('span', { class: 'wert zahl', text: uebungText(u) }), s]);
    liste.push({ u, s, z });
    return z;
  });
  gleich();
  const mehrere = workoutsFuerTag(app.zustand, iso).length > 1;
  return abschnitt(mehrere ? w.name : 'Was ich mache', gruppe(zeilen.length ? zeilen : [alleZeile]), pille('Ändern', () => workoutBlatt(app, w)));
}

const merkeKlapp = (app, name) => ({ offen: app.trainingOffen?.has(name), beiKlapp: (an) => { app.trainingOffen ??= new Set(); if (an) app.trainingOffen.add(name); else app.trainingOffen.delete(name); } });

function packliste({ app, iso }, workouts) {
  const teile = workouts.flatMap((w) => w.ausruestung);
  const an = (a) => Boolean(trainingsTag(app.zustand, iso).ausruestung[a.id]);
  const zeilen = teile.map((a) => {
    const z = el('button', { class: `zeile ${an(a) ? 'fertig' : ''}`, type: 'button', role: 'checkbox', 'aria-checked': String(an(a)), onclick: () => {
      app.setze(schalteAusruestung(app.zustand, iso, a.id), { still: true });
      if (an(a)) tick(); else klang('zurueck');
      markiere(z, an(a));
      z.setAttribute('aria-checked', String(an(a)));
      frische();
    } }, [el('span', { class: 'haken' }, [icon('haken', 16, 3)]), el('span', { class: 'zeile-text' }, [el('b', { text: a.name })])]);
    return z;
  });
  const teil = klappteil('Was ich brauche', teile.length ? zeilen : [zeile({ symbol: 'plus', titel: 'Packliste anlegen', onclick: () => workoutBlatt(app, workouts[0]) })], merkeKlapp(app, 'brauche'));
  const frische = () => (teile.length ? teil.stand(...vonText(teile.filter(an).length, teile.length)) : teil.stand('Leer'));
  frische();
  return teil;
}

function ziele({ app, iso, zukunft }) {
  const beispiele = ['30 Liegestütze am Stück', 'Ohne Pause laufen', '10 Minuten dehnen'];
  const sperre = (text) => (!text.trim() ? 'Schreib erst dein Ziel auf' : zukunft ? 'Der Tag kommt erst noch' : null);
  const frische = () => {
    const alle = trainingsTag(app.zustand, iso).ziele.filter((z) => z.text.trim());
    if (alle.length) teil.stand(...vonText(alle.filter((z) => z.erledigt).length, alle.length)); else teil.stand('Noch kein Ziel');
  };
  const teil = klappteil('Was ich erreichen will', trainingsTag(app.zustand, iso).ziele.map((z, i) => {
    const s = schalter({ an: z.erledigt, name: `Trainingsziel ${i + 1} erreicht`, gesperrt: sperre(z.text), beiWechsel: (an) => { markiere(knoten, an); app.setze(setzeTrainingsZiel(app.zustand, iso, i, { erledigt: an }), { still: true }); frische(); } });
    const f = wachsfeld({ value: z.text, placeholder: beispiele[i], maxlength: 90, 'aria-label': `Trainingsziel ${i + 1}`, enterkeyhint: 'done' });
    f.addEventListener('input', () => {
      const leer = !f.value.trim();
      s.sperre(sperre(f.value));
      if (leer) { s.setze(false); knoten.classList.remove('fertig'); }
      app.setze(setzeTrainingsZiel(app.zustand, iso, i, leer ? { text: '', erledigt: false } : { text: f.value }), { still: true });
      frische();
    });
    f.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); f.blur(); } });
    const knoten = el('div', { class: `zeile ${z.erledigt ? 'fertig' : ''}` }, [el('span', { class: 'nummer', text: String(i + 1), 'aria-hidden': 'true' }), f, s]);
    return knoten;
  }), merkeKlapp(app, 'ziele'));
  frische();
  return teil;
}

// ---------------------------------------------------------------------------
// Laufen
// ---------------------------------------------------------------------------

function laufansicht(app) {
  const r = laufRekorde(app.zustand);
  const laeufe = alleLaeufe(app.zustand);
  const gezeigt = app.alleLaeufeZeigen ? laeufe : laeufe.slice(0, 5);
  return el('div', { class: 'spalten' }, [
    el('div', { class: 'spalte' }, [kilometerHeld(app), wochenziel(app)]),
    el('div', { class: 'spalte' }, [
      r.anzahl ? el('div', { class: 'dreier auf' }, [
        el('div', {}, [el('b', { text: `${km(r.gesamtKm)} km` }), el('span', { text: 'insgesamt' })]),
        el('div', {}, [el('b', { text: `${km(r.laengster.km)} km` }), el('span', { text: 'längster Lauf' })]),
        el('div', {}, [el('b', { text: r.schnellster ? tempoText(r.schnellster.km, r.schnellster.sekunden) : '0:00' }), el('span', { text: 'bestes Tempo' })]),
      ]) : null,
      laeufe.length ? abschnitt('Meine Läufe', gruppe(gezeigt.map((l) => wischbar(
        zeile({ titel: `${km(l.km)} km`, unter: formatiereDatumMittel(l.datum), wert: `${tempoText(l.km, l.sekunden)} /km`, onclick: () => laufBlatt(app, l) }),
        () => app.setze(loescheLauf(app.zustand, l.id)),
      ))), laeufe.length > gezeigt.length ? pille(`Alle ${laeufe.length}`, () => { app.alleLaeufeZeigen = true; app.zeichne(); }) : null) : el('div', { class: 'leer auf' }, [
        el('h2', { text: 'Noch kein Lauf' }), knopf('Lauf eintragen', () => laufBlatt(app, null), '', 'plus'),
      ]),
    ]),
  ]);
}

function kilometerHeld(app) {
  app.laufZeitraum ??= 'woche';
  const wort = el('span');
  const wert = el('span');
  const flaeche = el('div');
  const zeige = () => {
    const teile = kilometerVerlauf(app.zustand, app.heute(), app.laufZeitraum);
    const summe = teile.reduce((s, t) => s + t.km, 0);
    const max = Math.max(1, ...teile.map((t) => t.km));
    const grund = { woche: 'Diese Woche', monat: 'Dieser Monat', jahr: String(app.heute().slice(0, 4)) }[app.laufZeitraum];
    let gewaehlt = null;
    wort.textContent = grund;
    zahl(wert, summe, km);
    const saeulen = el('div', { class: `saeulen ${teile.length > 12 ? 'eng' : ''}` }, teile.map((t) => {
      const k = el('button', { type: 'button', class: t.jetzt ? 'jetzt' : '', 'aria-pressed': 'false', 'aria-label': `${t.lang}: ${km(t.km)} Kilometer`, onclick: () => {
        klick();
        gewaehlt = gewaehlt === t ? null : t;
        for (const b of saeulen.children) b.setAttribute('aria-pressed', String(b === k && gewaehlt !== null));
        wort.textContent = gewaehlt ? t.lang : grund;
        zahl(wert, gewaehlt ? t.km : summe, km);
      } }, [el('i', { style: { '--b': `${(t.km / max) * 100}%` } }), el('span', { text: t.kurz })]);
      return k;
    }));
    flaeche.replaceChildren(saeulen);
  };
  zeige();
  return el('div', { class: 'auf' }, [el('header', { class: 'held' }, [
    el('div', { class: 'held-oben' }, [wort]),
    el('div', { class: 'riesig' }, [wert, el('small', { text: 'km' })]), flaeche,
    el('div', { style: { marginTop: '14px' } }, [segment([{ wert: 'woche', name: 'Woche' }, { wert: 'monat', name: 'Monat' }, { wert: 'jahr', name: 'Jahr' }], app.laufZeitraum, (w) => { app.laufZeitraum = w; zeige(); })]),
  ])]);
}

function wochenziel(app) {
  const summe = kilometerVerlauf(app.zustand, app.heute(), 'woche').reduce((s, t) => s + t.km, 0);
  const soll = app.zustand.einstellungen.wochenKm ?? 10;
  return el('div', { class: 'gruppe auf' }, [el('button', { class: 'zeile', type: 'button', onclick: () => wochenzielBlatt(app) }, [
    ring(Math.min(1, summe / soll), { groesse: 40, dicke: 4.6 }), el('span', { class: 'zeile-text' }, [el('b', { text: 'Wochenziel' })]),
    el('span', { class: 'wert zahl', text: summe >= soll ? `${soll} km geschafft` : `noch ${km(soll - summe)} km` }), el('span', { class: 'pfeil' }, [icon('pfeil', 16, 2.4)]),
  ])]);
}

function wochenzielBlatt(app) {
  let soll = app.zustand.einstellungen.wochenKm ?? 10;
  const rad = raeder([{ anzahl: 200, wert: soll - 1, name: 'Kilometer pro Woche', text: (i) => String(i + 1), einheit: 'km', beiWahl: (i) => { soll = i + 1; } }]);
  sheet('Wochenziel', () => [gruppe([rad])], { sichern: () => { app.setze(setzeEinstellung(app.zustand, 'wochenKm', soll)); } });
  rad.schwinge();
}

export function laufBlatt(app, lauf) {
  const letzter = alleLaeufe(app.zustand)[0];
  // Ein neuer Lauf faengt bei der Strecke vom letzten Mal an.
  const l = lauf ? { ...lauf } : { ...neuerLauf({ datum: app.heute() }), km: letzter ? mitZehntel(Math.floor(letzter.km), zehntelVon(letzter.km)) || 5 : 5 };
  const notiz = feld({ value: l.notiz, placeholder: 'Wie war es?', maxlength: 100, 'aria-label': 'Notiz' });
  const tempo = el('p', { class: 'fuss', role: 'status' });
  const fehler = el('p', { class: 'fehler', role: 'alert', hidden: true });
  const frisch = () => { const t = tempoText(l.km, l.sekunden); tempo.textContent = t ? `Tempo: ${t} Minuten pro Kilometer` : ''; fehler.hidden = true; };
  const strecke = radzeile('Strecke', { text: () => (l.km ? `${String(l.km).replace('.', ',')} km` : ''), bau: () => zahlrad({ wert: l.km, max: 200, komma: true, einheit: 'km', name: 'Kilometer', beiWahl: (n) => { l.km = n; strecke.frische(); frisch(); } }) });
  const zeit = radzeile('Zeit', { text: () => (l.sekunden ? dauerText(l.sekunden) : ''), beiAuf: () => { l.sekunden ||= vermuteteZeit(l.km, letzter); frisch(); }, bau: () => dauerrad({ sekunden: l.sekunden, beiWahl: (n) => { l.sekunden = n; zeit.frische(); frisch(); } }) });
  const datum = radzeile('Datum', { text: () => tagName(l.datum, app.heute()), bau: () => tagesrad({ wert: l.datum, heute: app.heute(), beiWahl: (d) => { l.datum = d; datum.frische(); } }) });
  if (!lauf) strecke.klappe(true, true);
  frisch();
  sheet(lauf ? 'Lauf ändern' : 'Lauf eintragen', (zu) => [
    el('div', {}, [gruppe([strecke, zeit, datum, el('div', { class: 'zeile' }, [notiz])]), fehler, tempo]),
    lauf ? knopf('Lauf löschen', () => { zu(); app.setze(loescheLauf(app.zustand, l.id)); }, 'gefahr') : null,
  ], { sichern: () => {
    const fertig = { ...l, notiz: notiz.value.trim() };
    const problem = pruefeLauf(fertig);
    if (problem) { fehler.textContent = problem; fehler.hidden = false; if (!l.sekunden) zeit.klappe(true); fehler.hidden = false; return false; }
    const vorher = laufRekorde(app.zustand).laengster;
    app.setze(speichereLauf(app.zustand, fertig));
    if (!lauf && vorher && fertig.km > vorher.km) { konfetti(); feuerwerk(); app.toast('Neuer Rekord: dein längster Lauf!'); } else app.toast('Lauf gesichert');
    return true;
  } });
  if (!lauf) strecke.rad.schwinge();
}

// ---------------------------------------------------------------------------
// Wochenplan
// ---------------------------------------------------------------------------

function wochenansicht(app) {
  const alle = alleWorkouts(app.zustand);
  const heute = wochentagVonIso(app.heute());
  const proTag = (t) => alle.filter((w) => w.tage.includes(t)).sort((a, b) => a.start.localeCompare(b.start));
  const tage = WOCHENTAGE.filter((t) => proTag(t).length).length;
  const minuten = minutenProWoche(app.zustand);
  const ideen = alle.length ? [] : vorschlaegeAusPlan(app.zustand.plan);

  return el('div', { class: 'spalten' }, [
    el('div', { class: 'spalte' }, [
      el('div', { class: 'auf' }, [el('header', { class: 'held neig' }, [
        el('div', { class: 'held-oben' }, ['Mein Wochenplan']),
        el('div', { class: 'riesig' }, [zahl(el('span'), tage), el('small', { text: tage === 1 ? 'Trainingstag' : 'Trainingstage' })]),
        el('div', { class: 'held-unten' }, [el('div', { class: 'leise', text: alle.length ? `${formatiereDauer(minuten)} Training pro Woche` : 'Leg fest, was du an welchem Tag trainierst.' })]),
      ])]),
      ideen.length ? el('div', { class: 'leer auf' }, [
        el('h2', { text: 'Schnell starten' }), el('p', { text: `In deinem Tagesplan stehen schon ${ideen.length} Sporteinheiten.` }), knopf('Übernehmen', () => app.setze({ ...app.zustand, workouts: ideen }), '', 'runter'),
      ]) : null,
    ]),
    el('div', { class: 'spalte' }, [
      el('div', { class: 'gruppe wochenplan auf' }, WOCHENTAGE.map((t) => {
        const w = proTag(t);
        const klasse = `${t === heute ? 'heute' : ''} ${w.length ? 'hat' : 'ruhe'}`;
        const kopf = () => el('span', { class: 'tag', text: WOCHENTAG_KURZ[t], 'aria-label': WOCHENTAG_NAMEN[t] });
        if (!w.length) return el('button', { class: `zeile ${klasse}`, type: 'button', onclick: () => workoutBlatt(app, null, t) }, [kopf(), el('span', { class: 'zeile-text' }, [el('b', { text: 'Ruhetag' })]), el('span', { class: 'pfeil' }, [icon('plus', 20, 2.2)])]);
        return w.map((x, i) => el('button', { class: `zeile ${klasse}`, type: 'button', onclick: () => workoutBlatt(app, x) }, [
          i === 0 ? kopf() : el('span', { style: { width: '44px' } }),
          el('span', { class: 'zeile-text' }, [el('b', { text: x.name }), el('span', { text: `${x.start} bis ${x.ende}` })]),
          el('span', { class: 'pfeil' }, [icon('pfeil', 16, 2.4)]),
        ]));
      }).flat()),
    ]),
  ]);
}

// ---------------------------------------------------------------------------
// Training anlegen und aendern
// ---------------------------------------------------------------------------

function workoutBlatt(app, workout, tag = wochentagVonIso(app.trainingsTag)) {
  const w = neuesWorkout(workout ? structuredClone(workout) : { tage: [tag] });
  const name = feld({ value: w.name, placeholder: 'Name, z. B. Krafttraining', klasse: 'gross', maxlength: 40, 'aria-label': 'Name' });
  const zeiten = zeitpaar(w.start, w.ende);
  const notiz = feld({ value: w.notiz, placeholder: 'Notiz', maxlength: 140, 'aria-label': 'Notiz' });
  const fehler = el('p', { class: 'fehler', role: 'alert', hidden: true });
  const uebungen = el('div'); const packen = el('div');

  const ohne = (u) => { w.uebungen = w.uebungen.filter((x) => x !== u); zeichneUebungen(); };
  const zeichneUebungen = () => uebungen.replaceChildren(gruppe([
    ...w.uebungen.map((u) => wischbar(zeile({ titel: u.name, unter: uebungText(u), pfeil: true, onclick: () => uebungBlatt(u, () => zeichneUebungen(), { weg: () => ohne(u) }) }), () => ohne(u))),
    zeile({ symbol: 'plus', titel: 'Übung hinzufügen', onclick: () => { const u = neueUebung({ saetze: 3, wiederholungen: 12 }); uebungBlatt(u, () => { w.uebungen.push(u); zeichneUebungen(); }, { neu: true }); } }),
  ]));
  const teil = feld({ placeholder: 'Zum Beispiel Trinkflasche', maxlength: 40, 'aria-label': 'Neues Teil für die Packliste', enterkeyhint: 'done' });
  const teilDazu = () => { if (!teil.value.trim()) { teil.focus(); return; } w.ausruestung.push(neuesTeil(teil.value.trim())); teil.value = ''; zeichnePacken(); teil.focus(); };
  teil.addEventListener('keydown', (e) => { if (e.key === 'Enter') teilDazu(); });
  const zeichnePacken = () => packen.replaceChildren(gruppe([
    ...w.ausruestung.map((a) => el('div', { class: 'zeile' }, [el('span', { class: 'zeile-text' }, [el('b', { text: a.name })]), rund('kreuz', `${a.name} entfernen`, () => { w.ausruestung = w.ausruestung.filter((x) => x !== a); zeichnePacken(); })])),
    el('div', { class: 'zeile' }, [teil, rund('plus', 'Hinzufügen', teilDazu)]),
  ]));
  zeichneUebungen(); zeichnePacken();

  sheet(workout ? 'Training ändern' : 'Neues Training', (zu) => [
    gruppe([el('div', { class: 'zeile' }, [name])]),
    el('div', {}, [gruppenTitel('An diesen Tagen'), chips(WOCHENTAGE.map((t) => ({ wert: t, name: WOCHENTAG_KURZ[t], lang: WOCHENTAG_NAMEN[t] })), w.tage, (t) => { w.tage = t; }, { mehrfach: true, klasse: 'tagwahl' })]),
    segment(Object.entries(WORKOUT_ARTEN).map(([wert, a]) => ({ wert, name: { beweglich: 'Dehnen', verein: 'Verein' }[wert] ?? a.name })), w.art, (a) => { w.art = a; }),
    el('div', {}, [gruppe([...zeiten.zeilen, el('div', { class: 'zeile' }, [notiz])]), fehler]),
    el('div', {}, [gruppenTitel('Was ich mache'), uebungen]),
    el('div', {}, [gruppenTitel('Was ich brauche'), packen]),
    workout ? knopf('Training löschen', () => { zu(); app.setze(loescheWorkout(app.zustand, w.id)); app.toast(`„${w.name}“ gelöscht`); }, 'gefahr') : null,
  ], { sichern: () => {
    if (teil.value.trim()) { w.ausruestung.push(neuesTeil(teil.value.trim())); teil.value = ''; }
    const fertig = { ...w, name: name.value.trim(), ...zeiten.wert, notiz: notiz.value.trim() };
    const problem = pruefeWorkout(fertig);
    if (problem) { fehler.textContent = problem; fehler.hidden = false; fehler.scrollIntoView({ block: 'center' }); return false; }
    app.setze(speichereWorkout(app.zustand, fertig));
    app.toast(workout ? 'Gesichert' : 'Training angelegt');
    return true;
  } });
  if (!workout) setTimeout(() => name.focus(), 350);
}

/** weg: loescht die Uebung wieder (nur bei vorhandenen) */
function uebungBlatt(u, fertig, { neu = false, weg } = {}) {
  const name = feld({ value: u.name, placeholder: 'Übung', klasse: 'gross', maxlength: 40, 'aria-label': 'Übung' });
  let { saetze, wiederholungen: menge, einheit } = u;
  const platz = el('div');
  const baue = (schwung) => {
    const komma = einheit === 'km';
    const liste = komma ? null : mengenStufen(einheit, menge);
    const text = (i) => String(liste[i]).replace('.', ',');
    const rad = raeder([
      { anzahl: Math.max(20, saetze) + 1, wert: saetze, name: 'Sätze', einheit: 'Sätze', beiWahl: (i) => { saetze = i; } },
      ...(komma ? [
        { anzahl: Math.max(50, Math.ceil(menge)) + 1, wert: Math.floor(menge), name: 'Kilometer', seite: 'rechts', breit: 0.6, beiWahl: (i) => { menge = mitZehntel(i, zehntelVon(menge)); } },
        { anzahl: 10, wert: zehntelVon(menge), name: 'Zehntel', endlos: true, seite: 'links', trenner: ',', einheit, breit: 0.8, beiWahl: (i) => { menge = mitZehntel(Math.floor(menge), i); } },
      ] : [{ anzahl: liste.length, wert: Math.max(0, liste.indexOf(menge)), name: 'Menge pro Satz', text, einheit, beiWahl: (i) => { menge = liste[i]; } }]),
    ]);
    if (!komma) menge = liste[Math.max(0, liste.indexOf(menge))];
    platz.replaceChildren(rad);
    if (schwung) rad.schwinge();
  };
  baue();
  sheet(neu ? 'Neue Übung' : 'Übung', (zu) => [
    gruppe([el('div', { class: 'zeile' }, [name])]),
    neu ? chips(['Liegestütze', 'Kniebeugen', 'Plank', 'Klimmzüge', 'Sit-ups', 'Joggen'].map((n) => ({ wert: n, name: n })), null, (n) => { name.value = n; }) : null,
    gruppe([platz]),
    segment(EINHEITEN.map((e) => ({ wert: e, name: e })), einheit, (e) => { if (e === einheit) return; einheit = e; menge = e === u.einheit && u.wiederholungen ? u.wiederholungen : MENGE_START[e]; baue(true); }),
    weg ? knopf('Übung löschen', () => { zu(); weg(); }, 'gefahr') : null,
  ], { sichern: () => {
    if (!name.value.trim()) { name.focus(); return false; }
    Object.assign(u, { name: name.value.trim(), saetze, wiederholungen: menge, einheit });
    fertig();
    return true;
  } });
}
