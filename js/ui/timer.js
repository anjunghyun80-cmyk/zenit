// Die Timer-Seite: laufender Block, eigener Timer, Stoppuhr. Aufgebaut wie die Uhr am
// iPhone: Gestellt wird mit Drehraedern, beim Laufen wird ein duenner Ring leerer.

import { el } from './dom.js';
import { segment, gruppe, zeile, pille, schalter, formzeile, titelzeile } from './bausteine.js';
import { klick } from './ton.js';
import { fuehlbar } from './gefuehl.js';
import { lasseKommen } from './leben.js';
import { dauerrad } from './rad.js';
import { zeituhr } from './uhr.js';
import { aktuellerTimer, eigenerTimer, starteTimer, haltTimer, weiterTimer, loescheTimer, stelleTimer, istStumm, schalteStumm } from './wecker.js';
import { countdownText, uhrzeitText, zeitpunkt } from '../logik/timer.js';
import { findeJetztUndNaechstes, blockStart, blockEnde, spanne } from '../logik/zeit.js';
import { setzeEinstellung } from '../logik/zustand.js';
import { merke, erinnere } from '../speicher.js';

/** Auf der Uhr ist eine Minute 6 Grad, eine Runde eine Stunde - wie bei einer Kuechenuhr. */
const gradVon = (ms) => (ms / 60000) * 6;

export function seiteTimer(app) {
  app.timerArt ??= eigenerTimer() ? 'timer' : 'block';
  const flaeche = el('div', { class: 'timerseite' });
  const inhalt = el('div', { class: 'auf', style: { width: '100%', display: 'grid', justifyItems: 'center' } });
  /** von: Auftritt mit Bewegung, siehe lasseKommen */
  const zeige = (von = null) => {
    app.proSekunde = null;
    inhalt.replaceChildren(...({ block: blockTimer, timer: eigen, stopp: stoppuhr }[app.timerArt])(app, zeige).filter(Boolean));
    app.proSekunde?.(app.jetzt(), true);
    if (von) lasseKommen(flaeche, von);
  };
  const wahl = segment([{ wert: 'block', name: 'Jetzt' }, { wert: 'timer', name: 'Timer' }, { wert: 'stopp', name: 'Stoppuhr' }], app.timerArt, (w) => {
    const reihe = ['block', 'timer', 'stopp'];
    const von = reihe.indexOf(w) > reihe.indexOf(app.timerArt) ? 'rechts' : 'links';
    app.timerArt = w;
    zeige(von);
  });
  flaeche.append(inhalt);
  zeige();
  return el('div', { style: { maxWidth: '520px' } }, [titelzeile('Timer'), wahl, flaeche]);
}

// ---------------------------------------------------------------------------
// Jetzt: der Block, der gerade laeuft
// ---------------------------------------------------------------------------

function blockTimer(app, neu) {
  const { aktuell, aktuellTag, naechster } = findeJetztUndNaechstes(app.bloecke, app.jetzt());
  const e = app.zustand.einstellungen;
  const uhr = zeituhr();
  const kennung = aktuell?.id ?? null;
  uhr.oben.textContent = aktuell?.titel ?? 'Gerade frei';

  if (aktuell) {
    const von = zeitpunkt(aktuellTag, blockStart(aktuell));
    const bis = zeitpunkt(aktuellTag, blockEnde(aktuell));
    uhr.unten.append(el('span', { text: 'übrig' }), el('b', { class: 'spanne', text: spanne(aktuell) }));
    app.proSekunde = (jetzt, neueMinute) => {
      if (neueMinute && (findeJetztUndNaechstes(app.bloecke, jetzt).aktuell?.id ?? null) !== kennung) { neu(); return; }
      uhr.setze(Math.min(360, ((bis - jetzt.getTime()) / (bis - von)) * 360), countdownText(bis - jetzt.getTime()));
    };
  } else {
    uhr.unten.append(el('span', { text: naechster ? 'Uhr' : 'Uhr, nichts geplant' }));
    app.proSekunde = (jetzt, neueMinute) => {
      if (neueMinute && findeJetztUndNaechstes(app.bloecke, jetzt).aktuell) { neu(); return; }
      uhr.setze(0, uhrzeitText(jetzt.getTime()));
    };
  }

  // Entweder der Schalter fuer diesen Block oder, wenn alles aus ist, der grosse.
  const t = aktuellerTimer(app);
  const zeilen = [
    naechster ? zeile({ titel: aktuell ? `Danach ${naechster.titel}` : naechster.titel, wert: spanne(naechster) }) : null,
    t ? formzeile(`Klingelt um ${uhrzeitText(t.klingelnUm)}`, schalter({ an: !istStumm(t.schluessel), name: 'Timer für diesen Block', beiWechsel: () => schalteStumm(t.schluessel) })) : null,
    e.timerAn ? null : formzeile('Vor Blockende klingeln', schalter({ an: false, name: 'Automatisch vor Blockende klingeln', beiWechsel: (an) => { app.setze(setzeEinstellung(app.zustand, 'timerAn', an), { still: true }); neu(); } })),
  ].filter(Boolean);
  return [uhr.knoten, zeilen.length ? el('div', { style: { width: '100%' } }, [gruppe(zeilen)]) : ''];
}

// ---------------------------------------------------------------------------
// Eigener Timer
// ---------------------------------------------------------------------------

function kreis(text, klasse, fn, aus = false) {
  const k = el('button', { class: `kreis ${klasse}`, type: 'button', text, onclick: () => { klick(); fn(); } });
  k.disabled = aus;
  return fuehlbar(k);
}

const fertigUm = (app, ms) => `fertig um ${uhrzeitText(app.jetzt().getTime() + ms)}`;

function eigen(app, neu) {
  const t = eigenerTimer();
  return t ? laufender(app, neu, t) : stelle(app, neu);
}

/** Stellen: am Rad drehen oder eine Kapsel antippen, dann dreht es sich von selbst dorthin. */
function stelle(app, neu) {
  const wahl = erinnere('raeder', [0, 25, 0]);
  let sekunden = wahl[0] * 3600 + wahl[1] * 60 + wahl[2];
  const teile = (s) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60];
  const zeit = el('p', { class: 'fertigum' });
  const zeige = () => { zeit.textContent = sekunden ? fertigUm(app, sekunden * 1000) : ' '; start.disabled = !sekunden; weg.disabled = !sekunden; };
  const rad = dauerrad({ sekunden, beiWahl: (s) => { sekunden = s; zeige(); } });
  rad.classList.add('frei');
  const drehe = (s) => { sekunden = s; merke('raeder', teile(s)); teile(s).forEach((w, i) => rad.raeder[i].setze(w, true)); zeige(); };
  const start = kreis('Start', 'los', () => { merke('raeder', teile(sekunden)); starteTimer(sekunden * 1000); neu('tiefe'); });
  const weg = kreis('Löschen', '', () => drehe(0));
  zeige();
  app.proSekunde = (jetzt, neueMinute) => { if (neueMinute) zeige(); };
  return [
    rad, zeit,
    el('div', { class: 'chips vorlagen' }, [5, 15, 25, 45].map((m) => pille(`${m} Min`, () => drehe(m * 60)))),
    el('div', { class: 'zweiknoepfe' }, [weg, start]),
  ];
}

/** Er laeuft: Der Ring wird leerer. Wer am Punkt zieht, verlaengert oder verkuerzt. */
function laufender(app, neu, t) {
  const laeuft = Boolean(t.endeUm);
  const rest = (jetzt = app.jetzt()) => Math.max(0, laeuft ? t.endeUm - jetzt.getTime() : t.rest);
  let dreht = false;
  const uhr = zeituhr({
    beiDreh: (m, fertig) => {
      dreht = !fertig;
      uhr.schreibe(countdownText(m * 60000));
      uhr.unten.firstChild.textContent = laeuft ? fertigUm(app, m * 60000) : 'angehalten';
      if (!fertig) return;
      if (m) stelleTimer(m * 60000); else loescheTimer();
      neu();
    },
  });
  uhr.unten.append(el('span', { text: laeuft ? `fertig um ${uhrzeitText(t.endeUm)}` : 'angehalten' }));
  app.proSekunde = (jetzt) => { if (!dreht) uhr.setze(gradVon(rest(jetzt)), countdownText(rest(jetzt))); };
  return [uhr.knoten, el('div', { class: 'zweiknoepfe' }, [
    kreis('Löschen', '', () => { loescheTimer(); neu(); }),
    laeuft ? kreis('Pause', 'halt', () => { haltTimer(); neu(); }) : kreis('Weiter', 'los', () => { weiterTimer(); neu(); }),
  ])];
}

// ---------------------------------------------------------------------------
// Stoppuhr:  { start, vorher, runden }  start = null: angehalten
// ---------------------------------------------------------------------------

function stoppText(ms) {
  const h = Math.floor(ms / 10);
  const zwei = (n) => String(n).padStart(2, '0');
  const std = Math.floor(h / 360000);
  return `${std ? `${std}:` : ''}${zwei(Math.floor(h / 6000) % 60)}:${zwei(Math.floor(h / 100) % 60)},${zwei(h % 100)}`;
}

function stoppuhr(app, neu) {
  const s = erinnere('stoppuhr', { start: null, vorher: 0, runden: [] });
  const zeit = () => s.vorher + (s.start ? Date.now() - s.start : 0);
  const sichere = () => { merke('stoppuhr', s); neu(); };
  const anzeige = el('div', { class: 'stopp', role: 'timer', text: stoppText(zeit()) });
  let war = false;
  const bild = () => {
    if (!anzeige.isConnected && war) return;
    war ||= anzeige.isConnected;
    anzeige.textContent = stoppText(zeit());
    if (s.start) requestAnimationFrame(bild);
  };
  if (s.start) requestAnimationFrame(bild);

  const zeiten = s.runden.map((r, i) => r - (s.runden[i - 1] ?? 0));
  const [min, max] = [Math.min(...zeiten), Math.max(...zeiten)];
  return [
    anzeige,
    el('div', { class: 'zweiknoepfe' }, [
      s.start ? kreis('Runde', '', () => { s.runden.push(zeit()); sichere(); }) : kreis('Zurück', '', () => { merke('stoppuhr', null); neu(); }, zeit() === 0),
      s.start ? kreis('Stopp', 'halt', () => { s.vorher = zeit(); s.start = null; sichere(); }) : kreis(s.vorher ? 'Weiter' : 'Start', 'los', () => { s.start = Date.now(); sichere(); }),
    ]),
    zeiten.length ? el('div', { class: 'runden' }, [gruppe(zeiten.map((z, i) => zeile({ titel: `Runde ${i + 1}`, wert: stoppText(z), unter: zeiten.length > 2 ? (z === min ? 'Schnellste' : z === max ? 'Langsamste' : null) : null })).reverse())]) : null,
  ];
}
