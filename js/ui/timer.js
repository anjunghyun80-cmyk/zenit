// Die Timer-Seite: laufender Block, eigener Timer, Stoppuhr.

import { el, svgEl } from './dom.js';
import { segment, gruppe, zeile, pille, schalter, formzeile, titelzeile } from './bausteine.js';
import { klick } from './ton.js';
import { rolle, lasseKommen } from './leben.js';
import { aktuellerTimer, eigenerTimer, starteTimer, haltTimer, weiterTimer, loescheTimer, istStumm, schalteStumm } from './wecker.js';
import { countdownText, uhrzeitText, zeitpunkt } from '../logik/timer.js';
import { findeJetztUndNaechstes, blockStart, blockEnde, zuText } from '../logik/zeit.js';
import { setzeEinstellung } from '../logik/zustand.js';
import { merke, erinnere } from '../speicher.js';

const UMFANG = 2 * Math.PI * 94;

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

function ringuhr() {
  // Der Bogen und ein breiter, zarter Hof darunter - ein Filter waere auf dem Handy zu teuer.
  const [hof, lauf] = ['lauf hof', 'lauf'].map((k) => svgEl('circle', { class: k, cx: 100, cy: 100, r: 94, 'stroke-dasharray': UMFANG, 'stroke-dashoffset': 0 }));
  const svg = svgEl('svg', { viewBox: '0 0 200 200', 'aria-hidden': 'true' });
  // pathLength = 60 bzw. 12: ein Strich pro Minute, ein kraeftiger alle fuenf.
  svg.append(
    svgEl('circle', { cx: 100, cy: 100, r: 94, style: 'stroke-width:5.5' }), hof, lauf,
    svgEl('circle', { class: 'striche', cx: 100, cy: 100, r: 83.5, pathLength: 60, 'stroke-dasharray': '.09 .91', transform: 'rotate(-.27 100 100)' }),
    svgEl('circle', { class: 'striche stark', cx: 100, cy: 100, r: 82.5, pathLength: 12, 'stroke-dasharray': '.026 .974', transform: 'rotate(-.39 100 100)' }),
  );
  // Der Komet sitzt am Ende des Rings und zieht mit.
  const komet = svgEl('g', { class: 'komet' });
  komet.append(svgEl('circle', { class: 'schein', cx: 194, cy: 100, r: 11 }), svgEl('circle', { class: 'kern', cx: 194, cy: 100, r: 4.6 }));
  svg.append(komet);
  const anzeige = el('div', { class: 'anzeige', role: 'timer' });
  const oben = el('p', { class: 'titel' });
  const unten = el('p');
  const knoten = el('div', { class: 'ringuhr' }, [svg, el('div', {}, [oben, anzeige, unten])]);
  return {
    knoten, oben, unten,
    setze(anteil, text) {
      const da = anteil > 0.002 ? '' : '0';
      for (const b of [hof, lauf]) { b.setAttribute('stroke-dashoffset', String(UMFANG * (1 - Math.min(1, Math.max(0, anteil))))); b.style.opacity = da; }
      komet.style.opacity = da;
      komet.style.transform = `rotate(${Math.min(1, Math.max(0, anteil)) * 360}deg)`;
      rolle(anzeige, text);
      anzeige.classList.toggle('lang', text.length > 5);
    },
  };
}

// ---------------------------------------------------------------------------
// Jetzt: der Block, der gerade laeuft
// ---------------------------------------------------------------------------

function blockTimer(app, neu) {
  const { aktuell, aktuellTag, naechster } = findeJetztUndNaechstes(app.bloecke, app.jetzt());
  const e = app.zustand.einstellungen;
  const uhr = ringuhr();
  const kennung = aktuell?.id ?? null;
  uhr.oben.textContent = aktuell?.titel ?? 'Gerade frei';

  if (aktuell) {
    const von = zeitpunkt(aktuellTag, blockStart(aktuell));
    const bis = zeitpunkt(aktuellTag, blockEnde(aktuell));
    uhr.unten.textContent = `bis ${zuText(blockEnde(aktuell))} Uhr`;
    app.proSekunde = (jetzt, neueMinute) => {
      if (neueMinute && (findeJetztUndNaechstes(app.bloecke, jetzt).aktuell?.id ?? null) !== kennung) { neu(); return; }
      uhr.setze((bis - jetzt.getTime()) / (bis - von), countdownText(bis - jetzt.getTime()));
    };
  } else {
    uhr.unten.textContent = naechster ? '' : 'Nichts geplant';
    app.proSekunde = (jetzt, neueMinute) => {
      if (neueMinute && findeJetztUndNaechstes(app.bloecke, jetzt).aktuell) { neu(); return; }
      uhr.setze(0, uhrzeitText(jetzt.getTime()));
    };
  }

  // Entweder der Schalter fuer diesen Block oder, wenn alles aus ist, der grosse.
  const t = aktuellerTimer(app);
  const zeilen = [
    naechster ? zeile({ titel: aktuell ? `Danach ${naechster.titel}` : naechster.titel, wert: zuText(blockStart(naechster)) }) : null,
    t ? formzeile(`Klingelt um ${uhrzeitText(t.klingelnUm)}`, schalter({ an: !istStumm(t.schluessel), name: 'Timer für diesen Block', beiWechsel: () => schalteStumm(t.schluessel) })) : null,
    e.timerAn ? null : formzeile('Vor Blockende klingeln', schalter({ an: false, name: 'Automatisch vor Blockende klingeln', beiWechsel: (an) => { app.setze(setzeEinstellung(app.zustand, 'timerAn', an), { still: true }); neu(); } })),
  ].filter(Boolean);
  return [uhr.knoten, zeilen.length ? el('div', { style: { width: '100%' } }, [gruppe(zeilen)]) : ''];
}

// ---------------------------------------------------------------------------
// Eigener Timer mit Drehraedern
// ---------------------------------------------------------------------------

function kreis(text, klasse, fn, aus = false) {
  const k = el('button', { class: `kreis ${klasse}`, type: 'button', text, onclick: () => { klick(); fn(); } });
  k.disabled = aus;
  return k;
}

function eigen(app, neu) {
  const t = eigenerTimer();
  if (t) {
    const uhr = ringuhr();
    const laeuft = Boolean(t.endeUm);
    uhr.oben.textContent = laeuft ? '' : 'Angehalten';
    uhr.unten.textContent = laeuft ? `fertig um ${uhrzeitText(t.endeUm)}` : `von ${countdownText(t.dauer)}`;
    app.proSekunde = (jetzt) => { const rest = laeuft ? t.endeUm - jetzt.getTime() : t.rest; uhr.setze(rest / t.dauer, countdownText(rest)); };
    return [uhr.knoten, el('div', { class: 'zweiknoepfe' }, [
      kreis('Löschen', '', () => { loescheTimer(); neu(); }),
      laeuft ? kreis('Pause', 'halt', () => { haltTimer(); neu(); }) : kreis('Weiter', 'los', () => { weiterTimer(); neu(); }),
    ])];
  }

  const wahl = erinnere('raeder', [0, 25, 0]);
  const start = kreis('Start', 'los', () => { merke('raeder', wahl); starteTimer((wahl[0] * 3600 + wahl[1] * 60 + wahl[2]) * 1000); neu('tiefe'); });
  const pruefe = () => { start.disabled = wahl.every((w) => !w); };
  const raeder = el('div', { class: 'raeder' }, [[24, 'Std'], [60, 'Min'], [60, 'Sek']].flatMap(([n, name], i) => [
    rad(n, wahl[i], name, (w) => { wahl[i] = w; pruefe(); }), el('span', { class: 'radname', style: { '--s': String(i) }, text: name, 'aria-hidden': 'true' }),
  ]));
  pruefe();
  return [
    raeder,
    el('div', { class: 'chips vorlagen' }, [[5, '5 Min'], [15, '15 Min'], [25, '25 Min'], [45, '45 Min']].map(([m, name]) => pille(name, () => { starteTimer(m * 60000); neu('tiefe'); }))),
    el('div', { class: 'zweiknoepfe' }, [kreis('Löschen', '', () => { merke('raeder', [0, 0, 0]); neu(); }, wahl.every((w) => !w)), start]),
  ];
}

/** Drehrad wie in der Uhr-App: scrollt und rastet ein, geht auch mit Pfeiltasten. */
function rad(anzahl, wert, name, beiWahl) {
  const HOEHE = 42;
  const zeilen = Array.from({ length: anzahl }, (_, i) => el('div', { text: String(i) }));
  const r = el('div', { class: 'rad', tabindex: '0', role: 'spinbutton', 'aria-label': name, 'aria-valuemin': '0', 'aria-valuemax': String(anzahl - 1) }, zeilen);
  let jetzt = -1;
  const setze = (w, melden = true) => {
    if (w === jetzt) return;
    zeilen[jetzt]?.classList.remove('an');
    zeilen[w].classList.add('an');
    if (melden && jetzt >= 0) { klick(); beiWahl(w); }
    jetzt = w;
    r.setAttribute('aria-valuenow', String(w));
  };
  const lies = () => Math.min(anzahl - 1, Math.max(0, Math.round(r.scrollTop / HOEHE)));
  setze(wert, false);
  requestAnimationFrame(() => { r.scrollTop = wert * HOEHE; r.addEventListener('scroll', () => setze(lies()), { passive: true }); });
  r.addEventListener('click', (e) => { const i = zeilen.indexOf(e.target); if (i >= 0) r.scrollTo({ top: i * HOEHE, behavior: 'smooth' }); });
  r.addEventListener('keydown', (e) => {
    const d = { ArrowUp: -1, ArrowDown: 1, PageUp: -10, PageDown: 10 }[e.key];
    if (!d) return;
    e.preventDefault();
    r.scrollTo({ top: Math.min(anzahl - 1, Math.max(0, jetzt + d)) * HOEHE });
  });
  return r;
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
  const bild = () => {
    if (!anzeige.isConnected && anzeige.dataset.war) return;
    anzeige.dataset.war = '1';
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
