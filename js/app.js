// Startpunkt: Zustand laden, Seiten zeigen, jede Sekunde nachsehen, was dran ist.
// Gerechnet wird in js/logik/*, gezeichnet in js/ui/*.

import { el, leere, id, amHandy, nachBild, wenigerBewegung } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { toast, etwasOffen, passeFelder } from './ui/bausteine.js';
import { belebe, zaehleHoch, starteScrollen, starteNeigen, macheGleitend } from './ui/leben.js';
import { abgang, verwandle } from './ui/zauber.js';
import { bespanne, faerbe, setzeTempo, starteSeide } from './ui/seide.js';
import { ruck, fuehlbar, starteGefuehl } from './ui/gefuehl.js';
import { farbstil, alsText, hex } from './logik/farbe.js';
import { ladeZustand, speichereZustand, bitteUmDauerhaftenSpeicher, merke, erinnere } from './speicher.js';
import { logischerTag } from './logik/zeit.js';
import { naechsterTakt } from './logik/timer.js';
import { holeTagesplan, oeffneTag, frischeHeuteAuf, raeumeSnapshotsAuf } from './logik/snapshot.js';
import { erledigtFuer, zieleFuer, merkePlanAenderung } from './logik/zustand.js';
import { leseWoche, setzeWocheEin } from './logik/woche.js';
import { aufgabenFuer, raeumeAufgabenAuf } from './logik/aufgaben.js';
import { workoutsAlsAufgaben, raeumeWorkoutLogAuf } from './logik/workout.js';
import { raeumeTrainingsTageAuf } from './logik/training.js';
import { standardJahr } from './logik/jahresziele.js';

import { seiteHeute } from './ui/heute.js';
import { seiteKalender } from './ui/kalender.js';
import { seiteZiele } from './ui/ziele.js';
import { seiteTraining } from './ui/training.js';
import { seiteTimer } from './ui/timer.js';
import { pruefeWecker, inselText, pflegeWach, eigenerTimer, beiTimerWechsel } from './ui/wecker.js';
import { freischalten, bereiteTonVor, toeneNur, klingeltonAus, klang } from './ui/ton.js';
import { starteKlaenge } from './ui/klaenge.js';
import { willkommen } from './ui/einstellungen.js';
import { wocheIstDa } from './ui/wochenplan.js';
import { starteAssistent } from './ui/assistent.js';

const SEITEN = [
  { name: 'heute', titel: 'Heute', symbol: 'heute', bau: seiteHeute },
  { name: 'kalender', titel: 'Kalender', symbol: 'kalender', bau: seiteKalender },
  { name: 'ziele', titel: 'Ziele', symbol: 'ziel', bau: seiteZiele },
  { name: 'training', titel: 'Training', symbol: 'hantel', bau: seiteTraining },
  { name: 'timer', titel: 'Timer', symbol: 'timer', bau: seiteTimer },
];

const geladen = ladeZustand();

export const app = {
  zustand: geladen.zustand,
  seite: 'heute',
  toast,
  jetzt: () => new Date(),
  /** Laeuft jede Sekunde, solange die Seite sichtbar ist. Setzt die Seite selbst. */
  proSekunde: null,
};

app.heute = () => logischerTag(app.jetzt());
/** Der auf "Heute" gewaehlte Tag. */
app.tag = app.heute();
app.trainingsTag = app.heute();
app.kalenderTag = app.heute();
app.jahr = standardJahr(app.heute());
/** 'menue' zeigt die Uebersicht, 'jahr' die Ziele eines Jahres. */
app.zieleAnsicht = 'menue';

/** Neuen Zustand setzen und speichern. still = nicht neu zeichnen (die Seite macht es selbst). */
app.setze = (neu, { still = false } = {}) => {
  app.zustand = neu;
  if (!speichereZustand(neu)) toast('Speichern hat nicht geklappt. Ist der Speicher voll?', 4000);
  if (!still) app.zeichne();
};

app.bloecke = (iso) => holeTagesplan(app.zustand, iso);

/** Alles Abhakbare eines Tages - fuer Fortschritt, Serie und Feier. */
app.tagDaten = (iso) => ({
  bloecke: app.bloecke(iso),
  erledigt: erledigtFuer(app.zustand, iso),
  aufgaben: aufgabenFuer(app.zustand, iso),
  workouts: workoutsAlsAufgaben(app.zustand, iso),
  ziele: zieleFuer(app.zustand, iso),
});

/** Friert den Plan des Tages ein, damit spaetere Aenderungen ihn nicht umschreiben. */
app.oeffneTag = (iso) => {
  const { zustand, neuAngelegt } = oeffneTag(app.zustand, iso, app.heute());
  if (neuAngelegt) app.setze(zustand, { still: true });
};

/** Neue Daten von aussen (Backup): alles einmal frisch aufbauen. */
app.uebernimm = (zustand) => {
  app.setze(frischeHeuteAuf(zustand, app.heute()), { still: true });
  app.oeffneTag(app.heute());
  app.zeichne({ auftritt: true });
};

/** Setzt die eigene Woche aus dem QR-Code ein. Gibt die Zahl der Aenderungen zurueck, null = kein Code. */
app.nimmWoche = (text, { still = false } = {}) => {
  const eintraege = leseWoche(text);
  if (!eintraege) return null;
  const { zustand, geaendert } = setzeWocheEin(app.zustand, eintraege);
  if (geaendert) app.setze(merkePlanAenderung(zustand), { still });
  return geaendert;
};

// ---------------------------------------------------------------------------
// Zeichnen und Seitenwechsel
// ---------------------------------------------------------------------------

/**
 * auftritt:   Karten kommen animiert herein (sonst wird nur still aufgefrischt)
 * von:        'rechts' oder 'links' - die alte Seite dreht sich zur anderen Seite hinaus
 * nurKarten:  Titel und Wochenleiste bleiben stehen (Tageswechsel)
 * morph:      {aus, zu} - die Karte aus waechst zur Karte, die zu() auf der neuen Seite findet
 */
app.zeichne = ({ morph = null, ...o } = {}) => {
  if (morph && amHandy) zeichneJetzt({ von: 'tiefe', ...o }); // am Handy springt die neue Seite auf, das bleibt fluessig
  else if (morph) verwandle(morph.aus, () => zeichneJetzt({ ...o, zu: morph.zu }), morph.zu);
  else zeichneJetzt(o);
};

function zeichneJetzt({ auftritt = false, von = null, nurKarten = false, zu = null }) {
  const inhalt = id('inhalt');
  const oben = window.scrollY;
  const startet = Boolean(id('start'));
  app.proSekunde = null;
  const seite = SEITEN.find((s) => s.name === app.seite);
  const knoten = seite.bau(app);
  knoten.classList.add('seite');
  if (auftritt && !nurKarten) knoten.querySelector('.titelzeile')?.classList.remove('klein'); // faengt oben an
  if (auftritt && von && !nurKarten && !startet) abgang(inhalt.firstChild, von);
  leere(inhalt);
  inhalt.append(knoten);
  passeFelder([...knoten.querySelectorAll('.wachs')]); // sofort richtig hoch, sonst ruckt der Rest nach
  window.scrollTo(0, auftritt && !nurKarten ? 0 : oben);
  bespanne(knoten.querySelector('.held') ?? knoten.querySelector('.jahrkarte.dieses')); // misst, deshalb vor allem, was etwas veraendert
  const ziel = zu?.();
  ziel?.closest('.auf')?.classList.remove('auf'); // sie waechst schon, da braucht sie keinen eigenen Auftritt
  // Waehrend der Startanimation wartet der Auftritt, bis der Vorhang aufgeht.
  if (auftritt && !startet) belebe(knoten, { von, ohne: nurKarten ? '.titelzeile, .streifen' : null });
  if (ziel) zaehleHoch(ziel);
  zeichneTabs();
  sekunde();
}

const platz = (name) => SEITEN.findIndex((s) => s.name === name);

function zeichneTabs() {
  const leiste = id('tabs');
  if (!leiste.firstChild) {
    leiste.append(el('i'), ...SEITEN.map((s) => fuehlbar(el('button', { class: 'tab', type: 'button', dataset: { seite: s.name }, onclick: () => tippeTab(s.name) }, [icon(s.symbol, 25, 1.8), el('span', { text: s.titel })]))));
    macheGleitend(leiste, leiste.firstChild, SEITEN.length, {
      beiNah: (i) => { klang(SEITEN[i].name); ruck(); markiereTab(SEITEN[i].name); },
      beiWahl: (i) => { if (i >= 0 && SEITEN[i].name !== app.seite) tippeTab(SEITEN[i].name); else zeichneTabs(); },
    });
  }
  zeigeTab(app.seite);
}

/** Schiebt die Auswahl der Leiste (und das Licht dahinter) zu dieser Seite. */
function zeigeTab(name) {
  id('tabs').firstChild.style.setProperty('--i', String(platz(name)));
  id('licht').style.setProperty('--ort', String(platz(name) - 2));
  markiereTab(name);
}

function markiereTab(name) {
  for (const t of id('tabs').querySelectorAll('.tab')) {
    if (t.dataset.seite === name) t.setAttribute('aria-current', 'page');
    else t.removeAttribute('aria-current');
  }
}

/** Ein Tab wurde gewaehlt: Symbol bewegt sich kurz, dann geht es zur Seite. */
function tippeTab(name) {
  const tab = id('tabs').querySelector(`[data-seite="${name}"]`);
  tab.classList.remove('tippt');
  void tab.offsetWidth;
  tab.classList.add('tippt');
  setTimeout(() => tab.classList.remove('tippt'), 900);
  const los = () => {
    if (name === 'ziele' && app.seite !== 'ziele') app.zieleAnsicht = 'menue';
    app.geheZu(name);
  };
  if (!amHandy || name === app.seite) { los(); return; }
  // Erst rutscht die Auswahl los, dann wird die Seite gebaut. Zaehlt nur der letzte Tipp.
  zeigeTab(name);
  geplant = name;
  nachBild(() => { if (geplant === name) { geplant = null; los(); } });
}
let geplant = null;

const heldKarte = () => document.querySelector('#inhalt .held');

/** Oeffnet die Ziele eines Jahres. aus: die angetippte Karte, sie waechst zur Kopfkarte. */
app.oeffneJahr = (jahr, aus) => {
  app.jahr = jahr;
  app.zieleAnsicht = 'jahr';
  if (app.seite === 'ziele') app.zeichne({ auftritt: true, morph: { aus, zu: heldKarte } });
  else app.geheZu('ziele', aus);
};
app.schliesseJahr = () => {
  app.zieleAnsicht = 'menue';
  app.zeichne({ auftritt: true, morph: { aus: heldKarte(), zu: () => document.querySelector(`.jahrkarte[data-jahr="${app.jahr}"]`) } });
};

/** aus: Karte, die zur Kopfkarte der neuen Seite wachsen soll. */
app.geheZu = (name, aus = null) => {
  if (name === app.seite && name === 'ziele' && app.zieleAnsicht === 'jahr') {
    app.schliesseJahr();
    return;
  }
  if (name === app.seite) { // nochmal tippen: zurueck auf heute und nach oben
    const heute = app.heute();
    const warWoanders = app.tag !== heute || app.trainingsTag !== heute || app.kalenderTag !== heute;
    app.tag = heute; app.trainingsTag = heute; app.kalenderTag = heute; app.kalenderAnsicht = 'monat'; app.trainingAnsicht = 'heute';
    if (warWoanders) app.zeichne({ auftritt: true });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  const von = platz(name) > platz(app.seite) ? 'rechts' : 'links';
  app.seite = name;
  app.zeichne(aus ? { auftritt: true, morph: { aus, zu: heldKarte } } : { auftritt: true, von });
};

/** Zeigt einen bestimmten Tag auf der Heute-Seite. */
app.zeigeTag = (iso) => { app.tag = iso; app.seite = 'heute'; app.oeffneTag(iso); app.zeichne({ auftritt: true }); };

// ---------------------------------------------------------------------------
// Aussehen
// ---------------------------------------------------------------------------

app.thema = () => erinnere('thema', 'dunkel');
app.setzeThema = (wahl) => {
  merke('thema', wahl);
  const hell = wahl === 'hell' || (wahl === 'system' && matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.dataset.modus = hell ? 'hell' : 'dunkel';
  faerbeLeiste();
};

/** Die eine Farbe der App: {id} aus der Auswahl oder {h} frei gewaehlt. */
app.farbe = () => erinnere('farbe', { id: 'nacht' });
app.setzeFarbe = (wahl) => {
  merke('farbe', wahl);
  const stil = farbstil(wahl);
  merke('farbstil', alsText(stil)); // damit index.html beim naechsten Start sofort richtig faerbt
  for (const [k, w] of Object.entries(stil)) document.documentElement.style.setProperty(k, w);
  faerbe(stil);
  faerbeLeiste();
};
function faerbeLeiste() {
  const stil = farbstil(app.farbe());
  const [h, t] = [Number(stil['--h']), Number(stil['--t']) * (app.look().grund === 'rein' ? 0 : 1)];
  document.querySelector('meta[name="theme-color"]').content = document.documentElement.dataset.modus === 'hell' ? hex(0.96, 0.25 * t, h) : hex(t ? 0.115 : 0, 0.24 * t, h);
}
/** Alles andere am Aussehen. index.html setzt dieselben Werte schon vor dem ersten Bild. */
const LOOK = { groesse: 'normal', grund: 'getoent', ecken: 'rund', fluss: 'normal', ruhe: 'aus' };
app.look = () => ({ ...LOOK, ...erinnere('look', {}) });
app.setzeLook = (name, wert) => { merke('look', { ...app.look(), [name]: wert }); wendeLookAn(); };
function wendeLookAn() {
  const look = app.look();
  for (const n of ['grund', 'ecken', 'ruhe']) document.documentElement.dataset[n] = look[n];
  window.zenitGroesse?.(look.groesse);
  setzeTempo({ ruhig: 0.45, lebhaft: 1.9 }[look.fluss] ?? 1);
  passeSchrift();
  faerbeLeiste();
}
/** Ab Textgroesse "xxL" (iPhone-Einstellungen) ordnet das CSS Nebeneinander untereinander an. */
function passeSchrift() {
  const wurzel = document.documentElement;
  wurzel.dataset.schrift = parseFloat(getComputedStyle(wurzel).fontSize) >= 21 ? 'gross' : 'normal';
}
app.schalterfarbe = () => erinnere('schalter') === 'farbe';
app.setzeSchalterfarbe = (an) => { merke('schalter', an ? 'farbe' : null); document.documentElement.dataset.schalter = an ? 'farbe' : 'gruen'; };
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => app.setzeThema(app.thema()));

// ---------------------------------------------------------------------------
// Takt
// ---------------------------------------------------------------------------

let letzterTag = app.heute();
let letzteMinute = -1;

function sekunde() {
  if (document.visibilityState !== 'visible') return;
  const jetzt = app.jetzt();

  // Um Mitternacht beginnt ein neuer Tag: mitwandern, wenn "heute" offen war.
  const heute = app.heute();
  if (heute !== letzterTag) {
    if (app.tag === letzterTag) app.tag = heute;
    if (app.trainingsTag === letzterTag) app.trainingsTag = heute;
    if (app.kalenderTag === letzterTag) app.kalenderTag = heute;
    letzterTag = heute;
    app.oeffneTag(heute);
    if (!etwasOffen()) { app.zeichne(); return; }
  }

  const neueMinute = jetzt.getMinutes() !== letzteMinute;
  letzteMinute = jetzt.getMinutes();
  app.proSekunde?.(jetzt, neueMinute);
  pruefeWecker(app, jetzt);

  const insel = id('insel');
  const text = app.seite === 'timer' ? null : inselText(jetzt);
  insel.hidden = !text;
  if (text) {
    if (!insel.firstChild) insel.append(icon('timer', 19, 2.2), el('span'));
    insel.lastChild.textContent = text;
    insel.setAttribute('aria-label', `Timer läuft, noch ${text}`);
  }
}

let taktUhr = 0;
/** Ruft sekunde() immer genau dann, wenn eine Sekunde umspringt. */
function takt() {
  clearTimeout(taktUhr);
  taktUhr = setTimeout(() => { try { sekunde(); } finally { takt(); } }, naechsterTakt(Date.now(), eigenerTimer()?.endeUm));
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

function start() {
  const heute = app.heute();
  let z = app.zustand;
  for (const raeume of [raeumeSnapshotsAuf, raeumeAufgabenAuf, raeumeWorkoutLogAuf, raeumeTrainingsTageAuf]) z = raeume(z, heute);
  if (geladen.herkunft === 'mein-tag') z = frischeHeuteAuf(z, heute);
  app.zustand = z;
  app.oeffneTag(heute);
  const woche = app.nimmWoche(location.hash, { still: true });
  window.addEventListener('hashchange', () => { const n = app.nimmWoche(location.hash); if (n !== null) wocheIstDa(app, n); });

  wendeLookAn();
  app.setzeFarbe(app.farbe());
  app.setzeThema(app.thema());
  app.setzeSchalterfarbe(app.schalterfarbe());
  toeneNur(() => app.zustand.einstellungen.toeneAn !== false, () => app.zustand.einstellungen.klangArt);
  starteKlaenge();
  klingeltonAus(() => ({ art: app.zustand.einstellungen.klingelton, laut: { leise: 0.35, laut: 1.9 }[app.zustand.einstellungen.klingelLaut] ?? 1 }));
  for (const art of ['pointerdown', 'touchend', 'keydown']) document.addEventListener(art, freischalten, { passive: true });
  id('insel').addEventListener('click', () => app.geheZu('timer'));

  const erste = app.zustand.einstellungen.startseite;
  if (SEITEN.some((s) => s.name === erste)) app.seite = erste;
  const erstesMal = geladen.herkunft === 'neu' && !erinnere('begruesst');
  app.zeichne({ auftritt: true });
  beendeStart(() => { if (woche !== null) wocheIstDa(app, woche); else if (erstesMal) willkommen(app); else if (geladen.herkunft === 'mein-tag') toast('Deine Daten aus „Mein Tag“ sind da.', 3600); });

  starteGefuehl();
  starteAssistent(app);
  starteScrollen();
  starteNeigen();
  starteSeide();

  beiTimerWechsel(() => { pflegeWach(app); takt(); });
  takt();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    passeSchrift();
    app.oeffneTag(app.heute());
    if (!etwasOffen() && !tippt()) app.zeichne();
    pflegeWach(app);
    takt();
  });
  window.addEventListener('orientationchange', () => setTimeout(wendeLookAn, 200));

  bitteUmDauerhaftenSpeicher();
  starteServiceWorker();
}

/** Laesst die Startanimation zu Ende laufen und gibt dann die App frei. */
function beendeStart(danach) {
  const schirm = id('start');
  if (!schirm) { danach(); return; }
  const ruhig = wenigerBewegung();
  const rest = ruhig ? 0 : Math.max(0, (amHandy ? 980 : 1120) - performance.now());
  const inhalt = id('inhalt');
  setTimeout(() => {
    // Das Band blitzt auf, reisst ein Loch in den Vorhang, und die Karten fliegen aus der Tiefe herein. Am Handy federt das Symbol wie unter
    // einem Finger ein und springt dann zur App auf.
    schirm.classList.add('weg');
    setTimeout(() => { schirm.classList.add('offen'); belebe(inhalt.firstChild, { von: 'tiefe' }); }, ruhig ? 0 : amHandy ? 230 : 70);
    setTimeout(() => { schirm.remove(); danach(); setTimeout(bereiteTonVor, 600); }, ruhig ? 60 : amHandy ? 760 : 1050);
  }, rest);
}

const tippt = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '') && document.activeElement.type !== 'checkbox';

/** Offline arbeiten und neue Fassungen holen. Geladen wird nie mitten im Tippen. */
function starteServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  // Beim Entwickeln am PC stoert der Zwischenspeicher nur (zum Testen: ?offline).
  if (['localhost', '127.0.0.1'].includes(location.hostname) && !location.search.includes('offline')) {
    navigator.serviceWorker.getRegistrations().then((alle) => alle.forEach((a) => a.unregister()));
    return;
  }
  const hatteSchonEinen = Boolean(navigator.serviceWorker.controller);
  let laedt = false;
  const neuLaden = () => {
    if (tippt() || etwasOffen() || inselText(app.jetzt())) { setTimeout(neuLaden, 3000); return; }
    location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hatteSchonEinen || laedt) return;
    laedt = true;
    neuLaden();
  });
  navigator.serviceWorker.register('sw.js').then((anmeldung) => {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') anmeldung.update().catch(() => {}); });
  }).catch((fehler) => console.warn('Offline-Betrieb nicht verfügbar:', fehler));
}

start();
