// Das Drehrad wie bei Apple: antippen, drehen, es laeuft nach, klickt bei jeder
// Zahl und rastet ein.
//
// Aufbau: Unsichtbar oben liegt eine echte Scrollflaeche ("bahn"). So macht das
// iPhone Schwung, Gummi und Einrasten selbst, genau wie ueberall sonst. Zu sehen
// ist darunter eine Walze aus nur neun Zahlen, die sich passend dazu dreht.

import { el, amHandy, wenigerBewegung } from './dom.js';
import { rast } from './ton.js';
import { rastruck } from './gefuehl.js';
import { rest, naechsteStelle, ziffernVon, ausZiffern, mitZehntel, zehntelVon, tageImMonat, datumAus } from '../logik/rad.js';
import { ausIso, tageDazwischen, tagVerschieben } from '../logik/zeit.js';

const HOEHE = 40; // eine Zahl; steht auch im CSS
const RADIUS = 104;
const WINKEL = HOEHE / RADIUS;
const SEHEN = 4; // Zahlen ueber und unter der Mitte

let letzterKlick = 0;
/** Klick und Ruck zugleich, bei schnellem Drehen hoechstens alle 28 ms - so klingt es wie eine Ratsche. stark: eine tiefere Raste. */
export function klicke(stark = false) {
  const jetzt = performance.now();
  if (jetzt - letzterKlick < 28) return;
  letzterKlick = jetzt;
  rast(stark);
  if (amHandy) rastruck();
}

/**
 * Ein einzelnes Rad.
 * @param {{anzahl:number, wert:number, name:string, text?:(i:number)=>string, endlos?:boolean, beiWahl?:(i:number)=>void}} o
 *   wert und beiWahl sprechen in Stellen (0 bis anzahl-1), text macht daraus die Beschriftung.
 */
export function rad({ anzahl, wert, name, text = String, endlos = false, beiWahl = () => {} }) {
  const runden = endlos ? Math.max(3, Math.ceil(300 / anzahl) | 1) : 1;
  const stellen = anzahl * runden;
  const mitte = Math.floor(runden / 2) * anzahl;

  const zahlen = Array.from({ length: SEHEN * 2 + 1 }, () => el('span'));
  const bahn = el('div', { class: 'bahn', tabindex: '-1' }, Array.from({ length: stellen }, () => el('i')));
  const knoten = el('div', { class: 'rad', tabindex: '0', role: 'spinbutton', 'aria-label': name, 'aria-valuemin': '0', 'aria-valuemax': String(anzahl - 1) }, [el('div', { class: 'walze', 'aria-hidden': 'true' }, zahlen), bahn]);

  let ort = mitte + Math.min(anzahl - 1, Math.max(0, wert)); // wo das Rad steht, auch zwischen zwei Zahlen
  let stelle = ort; // die Zahl in der Mitte
  let bereit = false; // liegt die Scrollflaeche schon richtig?
  let faehrt = 0; // das Rad dreht sich gerade aus dem Code heraus
  let finger = false;
  let ruheUhr = 0;

  const male = () => {
    const nah = Math.round(ort);
    for (let k = -SEHEN; k <= SEHEN; k += 1) {
      const i = nah + k;
      const z = zahlen[rest(i, zahlen.length)];
      if (z.stelle !== i) { z.stelle = i; const da = i >= 0 && i < stellen; z.style.visibility = da ? '' : 'hidden'; if (da) z.textContent = text(rest(i, anzahl)); }
      const w = (i - ort) * WINKEL;
      const c = Math.max(0, Math.cos(w));
      const lupe = 1 + 0.14 * Math.max(0, 1 - Math.abs(i - ort)); // unter dem Glas in der Mitte etwas groesser
      z.style.transform = `translate3d(0,${(Math.sin(w) * RADIUS).toFixed(2)}px,${((c - 1) * RADIUS).toFixed(2)}px) rotateX(${(-w).toFixed(4)}rad) scale(${lupe.toFixed(3)})`;
      z.style.opacity = c < 0.08 ? '0' : (0.12 + c * 0.88).toFixed(3);
      z.classList.toggle('an', k === 0);
    }
  };
  /** Setzt das Rad auf einen Ort. laut: Klick und Meldung, wenn eine neue Zahl in die Mitte kommt. */
  const drehe = (neu, laut = true) => {
    ort = neu;
    const s = Math.min(stellen - 1, Math.max(0, Math.round(ort)));
    if (s !== stelle) {
      stelle = s;
      const w = rest(s, anzahl);
      knoten.setAttribute('aria-valuenow', String(w));
      knoten.setAttribute('aria-valuetext', text(w));
      if (laut) { klicke(); beiWahl(w); }
    }
    male();
  };

  // --- Scrollflaeche und Walze gehoeren zusammen ---
  const lege = () => { bahn.scrollTop = Math.round(ort) * HOEHE; };
  let bestellt = false;
  bahn.addEventListener('scroll', () => {
    if (!bereit || faehrt) return;
    if (!bestellt) { bestellt = true; requestAnimationFrame(() => { bestellt = false; if (!faehrt) drehe(bahn.scrollTop / HOEHE); }); }
    clearTimeout(ruheUhr);
    ruheUhr = setTimeout(ruhe, 170);
  }, { passive: true });
  /** Steht das Rad, wird ein endloses Rad unbemerkt wieder in die Mitte gelegt. */
  const ruhe = () => {
    if (finger || faehrt) return;
    if (Math.abs(ort - stelle) > 0.03) { gleite(stelle); return; }
    if (endlos && Math.abs(stelle - mitte) > stellen / 4) { stelle = mitte + rest(stelle, anzahl); ort = stelle; male(); lege(); }
  };
  bahn.addEventListener('touchstart', () => { finger = true; halte(); }, { passive: true });
  for (const art of ['touchend', 'touchcancel']) bahn.addEventListener(art, () => { finger = false; clearTimeout(ruheUhr); ruheUhr = setTimeout(ruhe, 170); }, { passive: true });

  // --- Drehen aus dem Code heraus: Antippen, Maus, Tasten ---
  const halte = () => { if (!faehrt) return; cancelAnimationFrame(faehrt); faehrt = 0; lege(); bahn.style.scrollSnapType = ''; };
  const gleite = (ziel, { laut = true, dauer } = {}) => {
    const nach = Math.min(stellen - 1, Math.max(0, ziel));
    cancelAnimationFrame(faehrt);
    if (wenigerBewegung() || Math.abs(nach - ort) < 0.001) { faehrt = 0; drehe(nach, laut); lege(); bahn.style.scrollSnapType = ''; return; }
    const von = ort; const t0 = performance.now(); const zeit = dauer ?? Math.min(900, 220 + 90 * Math.sqrt(Math.abs(nach - von)));
    bahn.style.scrollSnapType = 'none';
    const bild = (t) => {
      const p = Math.min(1, Math.max(0, (t - t0) / zeit));
      drehe(von + (nach - von) * (1 - (1 - p) ** 3), laut);
      if (p < 1) { faehrt = requestAnimationFrame(bild); return; }
      lege();
      faehrt = requestAnimationFrame(() => { faehrt = 0; bahn.style.scrollSnapType = ''; ruheUhr = setTimeout(ruhe, 170); });
    };
    faehrt = requestAnimationFrame(bild);
  };

  let gezogen = false;
  bahn.addEventListener('click', (e) => {
    if (gezogen) { gezogen = false; return; }
    const k = knoten.getBoundingClientRect();
    const y = Math.max(-1, Math.min(1, (e.clientY - k.top - k.height / 2) / RADIUS));
    const um = Math.round(Math.asin(y) / WINKEL);
    if (um) gleite(stelle + um);
  });
  // Am Laptop laesst sich das Rad mit gedrueckter Maus anfassen und werfen.
  bahn.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button) return;
    halte();
    const [y0, von] = [e.clientY, ort]; let spur = [[e.timeStamp, e.clientY]]; gezogen = false;
    const zieh = (m) => {
      if (!gezogen && Math.abs(m.clientY - y0) < 4) return;
      if (!gezogen) { gezogen = true; faehrt ||= -1; bahn.setPointerCapture(e.pointerId); knoten.classList.add('gefasst'); }
      spur = [...spur.filter((s) => m.timeStamp - s[0] < 90), [m.timeStamp, m.clientY]];
      let o = von - (m.clientY - y0) / HOEHE;
      if (o < 0) o *= 0.35; else if (o > stellen - 1) o = stellen - 1 + (o - stellen + 1) * 0.35;
      drehe(o);
    };
    const los = (m) => {
      bahn.removeEventListener('pointermove', zieh); bahn.removeEventListener('pointerup', los); bahn.removeEventListener('pointercancel', los);
      knoten.classList.remove('gefasst');
      if (!gezogen) return;
      const [t, y] = spur[0]; const tempo = m.timeStamp - t > 0 && m.timeStamp - spur.at(-1)[0] < 60 ? (y - m.clientY) / (m.timeStamp - t) : 0; // px je ms
      faehrt = 0;
      const weit = (tempo * 260) / HOEHE;
      gleite(Math.round(ort + weit), { dauer: Math.min(1500, 260 + Math.abs(weit) * 55) });
      setTimeout(() => { gezogen = false; }, 0);
    };
    bahn.addEventListener('pointermove', zieh); bahn.addEventListener('pointerup', los); bahn.addEventListener('pointercancel', los);
  });
  // Mausrad: eine Raste, eine Zahl. Touchpad: frei drehen und dann einrasten.
  let ziel = null;
  bahn.addEventListener('wheel', (e) => {
    if (e.ctrlKey) return;
    e.preventDefault();
    if (e.deltaMode || Math.abs(e.deltaY) >= 60) {
      ziel = Math.min(stellen - 1, Math.max(0, (faehrt && ziel !== null ? ziel : stelle) + Math.sign(e.deltaY)));
      gleite(ziel, { dauer: 190 });
      return;
    }
    halte(); ziel = null;
    faehrt = -1;
    drehe(Math.min(stellen - 1, Math.max(0, ort + e.deltaY / HOEHE)));
    clearTimeout(ruheUhr);
    ruheUhr = setTimeout(() => { faehrt = 0; gleite(stelle, { dauer: 200 }); }, 110);
  }, { passive: false });

  let getippt = ''; let tippUhr = 0;
  knoten.addEventListener('keydown', (e) => {
    const um = { ArrowUp: -1, ArrowDown: 1, PageUp: -10, PageDown: 10 }[e.key];
    if (um) { e.preventDefault(); gleite((faehrt && ziel !== null ? ziel : stelle) + um, { dauer: 170 }); return; }
    if (!/^\d$/.test(e.key)) return;
    getippt += e.key;
    clearTimeout(tippUhr); tippUhr = setTimeout(() => { getippt = ''; }, 900);
    for (const versuch of [getippt, e.key]) {
      const i = Array.from({ length: anzahl }, (_, n) => n).find((n) => Number(text(n)) === Number(versuch));
      if (i !== undefined) { getippt = versuch; gleite(endlos ? naechsteStelle(stelle, i, anzahl) : i); break; }
    }
  });

  /** Dreht auf einen Wert, ohne zu klicken oder zu melden. sanft: sichtbar dorthin laufen. */
  knoten.setze = (w, sanft = false) => {
    const nach = endlos ? naechsteStelle(stelle, w, anzahl) : Math.min(anzahl - 1, Math.max(0, w));
    if (nach === stelle) return;
    if (sanft && bereit) gleite(nach, { laut: false }); else { drehe(nach, false); if (bereit) lege(); }
  };
  /** Kleiner Schwung beim Aufklappen: zeigt, dass sich hier etwas drehen laesst. */
  knoten.schwinge = (versatz = 5) => {
    if (wenigerBewegung()) return;
    const nach = stelle; const von = nach - versatz >= 0 ? nach - versatz : Math.min(stellen - 1, nach + versatz);
    drehe(von, false);
    gleite(nach, { laut: false, dauer: 620 });
  };
  Object.defineProperty(knoten, 'stelle', { get: () => rest(stelle, anzahl) });

  knoten.setAttribute('aria-valuenow', String(rest(stelle, anzahl)));
  knoten.setAttribute('aria-valuetext', text(rest(stelle, anzahl)));
  male();
  // Scrollen geht erst, wenn das Rad auf der Seite steht.
  const warte = () => { if (!knoten.isConnected || !bahn.clientHeight) return false; if (!faehrt) lege(); requestAnimationFrame(() => { bereit = true; }); return true; };
  requestAnimationFrame(() => { if (!warte()) { const w = new ResizeObserver(() => { if (warte()) w.disconnect(); }); w.observe(bahn); } });
  return knoten;
}

/**
 * Mehrere Raeder nebeneinander mit der Leiste in der Mitte.
 * Spalte: alles von rad() und dazu
 *   einheit: steht fest neben der Zahl (km, Std) | trenner: Zeichen links davor (, oder :)
 *   seite: 'rechts' | 'links' ruecken die Zahlen an den Nachbarn | breit: Anteil an der Breite
 */
export function raeder(spalten, { klasse = '' } = {}) {
  const alle = spalten.map((s) => rad(s));
  const knoten = el('div', { class: `raeder ${klasse}`, role: 'group' }, [el('i', { class: 'lupe' }), ...spalten.map((s, i) => el('div', { class: `radfeld ${s.seite ?? ''} ${s.einheit ? 'mit' : ''}`, style: { flexGrow: String(s.breit ?? 1) } }, [
    alle[i], s.trenner ? el('span', { class: 'trenner', text: s.trenner, 'aria-hidden': 'true' }) : null, s.einheit ? el('span', { class: 'radname', text: s.einheit, 'aria-hidden': 'true' }) : null,
  ]))]);
  knoten.raeder = alle;
  knoten.schwinge = () => alle.forEach((r, i) => r.schwinge(4 + i * 2));
  return knoten;
}

// ---------------------------------------------------------------------------
// Fertige Raeder: Zahl, Dauer, Uhrzeit, Datum. Jedes meldet seinen Wert an beiWahl(wert)
// und laesst sich mit .setze(wert, sanft) stellen.
// ---------------------------------------------------------------------------

const zwei = (n) => String(n).padStart(2, '0');

/** Zahl von 0 bis max. komma: eine Stelle dahinter. Grosse Zahlen bekommen ein Rad je Ziffer, wie ein Zahlenschloss. */
export function zahlrad({ wert, max, komma = false, einheit = '', name, beiWahl }) {
  const hoch = Math.max(max, Math.ceil(wert || 0));
  const teile = () => { const w = alle.map((r) => r.stelle); return komma ? [w.slice(0, -1), w.at(-1)] : [w, 0]; };
  const melde = () => { const [vorn, zehntel] = teile(); beiWahl(mitZehntel(ausZiffern(vorn), zehntel)); };
  const hinten = komma ? [{ anzahl: 10, wert: zehntelVon(wert), name: `${name}, Zehntel`, endlos: true, trenner: ',', seite: 'links', einheit, beiWahl: melde }] : [];
  const schloss = hoch > 400;
  const vorn = schloss
    ? ziffernVon(wert, String(hoch).length).map((z, i, l) => ({ anzahl: 10, wert: z, name: `${name}, Stelle ${i + 1} von ${l.length}`, endlos: true, beiWahl: melde }))
    : [{ anzahl: hoch + 1, wert: Math.floor(wert || 0), name, seite: komma ? 'rechts' : '', einheit: komma ? '' : einheit, beiWahl: melde }];
  const knoten = raeder([...vorn, ...hinten], { klasse: schloss ? 'schloss-raeder' : '' });
  const alle = knoten.raeder;
  return knoten;
}

/** Stunden, Minuten, Sekunden. */
export function dauerrad({ sekunden, beiWahl }) {
  const melde = () => { const [h, m, s] = knoten.raeder.map((r) => r.stelle); beiWahl(h * 3600 + m * 60 + s); };
  const s = Math.max(0, Math.round(sekunden || 0));
  const knoten = raeder([
    { anzahl: 24, wert: Math.floor(s / 3600), name: 'Stunden', einheit: 'Std', beiWahl: melde },
    { anzahl: 60, wert: Math.floor(s / 60) % 60, name: 'Minuten', einheit: 'Min', endlos: true, beiWahl: melde },
    { anzahl: 60, wert: s % 60, name: 'Sekunden', einheit: 'Sek', endlos: true, beiWahl: melde },
  ]);
  return knoten;
}

/** Uhrzeit "HH:MM". */
export function uhrzeitrad({ wert, beiWahl }) {
  const [h, m] = wert.split(':').map(Number);
  const melde = () => beiWahl(knoten.raeder.map((r) => zwei(r.stelle)).join(':'));
  const knoten = raeder([
    { anzahl: 24, wert: h, name: 'Stunde', text: zwei, endlos: true, seite: 'rechts', beiWahl: melde },
    { anzahl: 60, wert: m, name: 'Minute', text: zwei, endlos: true, seite: 'links', trenner: ':', beiWahl: melde },
  ]);
  knoten.setze = (neu, sanft) => neu.split(':').forEach((t, i) => knoten.raeder[i].setze(Number(t), sanft));
  return knoten;
}

const MONATE = Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat('de-DE', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, i, 1))));

/** Tag, Monat, Jahr. */
export function datumsrad({ wert, beiWahl }) {
  const [jahr, monat, tag] = wert.split('-').map(Number);
  const [von, bis] = [Math.min(1950, jahr), Math.max(2060, jahr)];
  const melde = () => {
    const [t, m, j] = knoten.raeder.map((r) => r.stelle);
    const letzter = tageImMonat(j + von, m + 1);
    beiWahl(datumAus(j + von, m + 1, t + 1));
    clearTimeout(uhr);
    if (t + 1 > letzter) uhr = setTimeout(() => knoten.raeder[0].setze(tageImMonat(knoten.raeder[2].stelle + von, knoten.raeder[1].stelle + 1) - 1, true), 260); // den 31. Februar gibt es nicht
  };
  let uhr = 0;
  const knoten = raeder([
    { anzahl: 31, wert: tag - 1, name: 'Tag', text: (i) => `${i + 1}.`, endlos: true, breit: 0.7, seite: 'rechts', beiWahl: melde },
    { anzahl: 12, wert: monat - 1, name: 'Monat', text: (i) => MONATE[i], endlos: true, breit: 1.3, seite: 'links', beiWahl: melde },
    { anzahl: bis - von + 1, wert: jahr - von, name: 'Jahr', text: (i) => String(i + von), breit: 0.9, beiWahl: melde },
  ]);
  return knoten;
}

const TAG_KURZ = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
const TAG_JAHR = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
/** "Heute", "Gestern", "Di., 22. Dez." oder mit Jahr, wenn es ein anderes ist. */
export function tagName(iso, heute) {
  const vor = tageDazwischen(iso, heute);
  if (vor === 0) return 'Heute';
  if (vor === 1) return 'Gestern';
  return (iso.slice(0, 4) === heute.slice(0, 4) ? TAG_KURZ : TAG_JAHR).format(ausIso(iso));
}
/** Ein Tag in der Vergangenheit bis heute, in einem einzigen Rad. */
export function tagesrad({ wert, heute, beiWahl }) {
  const zurueck = Math.max(400, tageDazwischen(wert, heute) + 30);
  const iso = (i) => tagVerschieben(heute, i - zurueck);
  return raeder([{ anzahl: zurueck + 1, wert: zurueck - tageDazwischen(wert, heute), name: 'Tag', text: (i) => tagName(iso(i), heute), beiWahl: (i) => beiWahl(iso(i)) }]);
}

// ---------------------------------------------------------------------------
// Zeile, die ihr Rad aufklappt
// ---------------------------------------------------------------------------

/**
 * Name links, Wert rechts. Antippen klappt das Rad darunter auf und das vorige zu.
 * @param {{text:()=>string, bau:()=>HTMLElement, beiAuf?:()=>void, unten?:HTMLElement}} o
 *   text: der Wert als Text, leer = noch nichts gewaehlt. beiAuf: laeuft vor dem Aufklappen, etwa um einen Vorschlag einzusetzen.
 */
export function radzeile(name, { text, bau, beiAuf, unten }) {
  const wert = el('span', { class: 'radwert' });
  const innen = el('div', {}, [unten]);
  const kopf = el('button', { class: 'zeile formzeile', type: 'button', 'aria-expanded': 'false', onclick: () => huelle.klappe(!huelle.classList.contains('offen')) }, [el('span', { text: name }), wert]);
  const huelle = el('div', { class: 'radzeile' }, [kopf, el('div', { class: 'klappe' }, [innen])]);

  huelle.rad = null;
  huelle.frische = () => { const t = text(); wert.textContent = t || 'Wählen'; wert.classList.toggle('ohne', !t); };
  huelle.klappe = (auf, sofort = false) => {
    if (auf) {
      if (/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '')) document.activeElement.blur(); // Tastatur weg
      huelle.closest('.sheet-inhalt')?.querySelectorAll('.radzeile.offen').forEach((z) => { if (z !== huelle) z.klappe(false); });
      beiAuf?.();
      huelle.frische();
      huelle.rad?.remove();
      huelle.rad = bau();
      innen.prepend(huelle.rad);
      if (!sofort) huelle.rad.schwinge();
      setTimeout(() => { if (huelle.classList.contains('offen')) huelle.scrollIntoView({ block: 'nearest', behavior: wenigerBewegung() ? 'auto' : 'smooth' }); }, 430);
    }
    huelle.classList.toggle('offen', auf);
    kopf.setAttribute('aria-expanded', String(auf));
  };
  huelle.frische();
  return huelle;
}

/** Start und Ende als zwei Zeilen. Verschiebt sich der Start, zieht das Ende mit, damit die Dauer bleibt. */
export function zeitpaar(start, ende) {
  const minuten = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const uhr = (n) => `${zwei(Math.floor(rest(n, 1440) / 60))}:${zwei(rest(n, 1440) % 60)}`;
  const w = { start: start || '08:00', ende: ende || '09:00' };
  const a = radzeile('Start', { text: () => w.start, bau: () => uhrzeitrad({ wert: w.start, beiWahl: (neu) => {
    const dauer = rest(minuten(w.ende) - minuten(w.start), 1440);
    w.start = neu; w.ende = uhr(minuten(neu) + dauer);
    a.frische(); e.frische();
  } }) });
  const e = radzeile('Ende', { text: () => w.ende, bau: () => uhrzeitrad({ wert: w.ende, beiWahl: (neu) => { w.ende = neu; e.frische(); } }) });
  return { zeilen: [a, e], wert: w };
}
