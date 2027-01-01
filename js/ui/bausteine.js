// Die Bausteine, aus denen jede Seite besteht: Schalter, Zeilen, Gruppen,
// Blaetter von unten, Rueckfragen. Alles hier kennt keine Daten der App.

import { el, id, svgEl } from './dom.js';
import { icon } from './icons.js';
import { tick, klick, klang } from './ton.js';
import { funken, istUnten } from './leben.js';
import { energie } from './zauber.js';
import { fuehlbar } from './gefuehl.js';

// ---------------------------------------------------------------------------
// Schalter
// ---------------------------------------------------------------------------

/**
 * Der gruene Schalter. Ein echtes Kontrollkaestchen liegt unsichtbar darueber:
 * So funktionieren Tastatur und Vorlesen, und neuere iPhones geben beim
 * Umlegen von selbst einen kleinen Ruck (Attribut "switch").
 * @param {{an:boolean, name:string, gesperrt?:string|null, stumm?:boolean, beiWechsel:(an:boolean)=>void}} o
 *   gesperrt: Text, der erklaert, warum es noch nicht geht.
 */
export function schalter(o) {
  const eingabe = el('input', { type: 'checkbox', switch: true, role: 'switch', 'aria-label': o.name });
  eingabe.checked = Boolean(o.an);
  const huelle = el('span', { class: 'schalter' }, [eingabe, el('i'), el('span', { class: 'schloss' }, [icon('schloss', 13)])]);

  huelle.sperre = (text) => {
    huelle.gesperrt = text || null;
    huelle.classList.toggle('zu', Boolean(text));
    if (text) eingabe.setAttribute('aria-disabled', 'true');
    else eingabe.removeAttribute('aria-disabled');
  };
  huelle.setze = (an) => { eingabe.checked = an; };
  huelle.sperre(o.gesperrt);

  huelle.addEventListener('click', (e) => e.stopPropagation());
  eingabe.addEventListener('click', (e) => {
    if (!huelle.gesperrt) return;
    e.preventDefault();
    huelle.classList.remove('schuettelt');
    void huelle.offsetWidth; // Animation neu starten
    huelle.classList.add('schuettelt');
    klang('gesperrt');
    toast(huelle.gesperrt);
  });
  eingabe.addEventListener('change', () => {
    if (!o.stumm) { if (eingabe.checked) tick(); else klang('zurueck'); }
    o.beiWechsel(eingabe.checked);
  });
  return huelle;
}

/** Faerbt eine Zeile gruen (mit kurzem Aufleuchten) oder wieder zurueck. */
export function markiere(zeile, fertig) {
  zeile.classList.toggle('fertig', fertig);
  zeile.classList.remove('leuchtet');
  if (!fertig) return;
  void zeile.offsetWidth;
  zeile.classList.add('leuchtet');
  const haken = zeile.querySelector('.schalter, .haken');
  funken(haken);
  energie(haken, zeile.dataset.block);
  setTimeout(() => zeile.classList.remove('leuchtet'), 950);
}

// ---------------------------------------------------------------------------
// Zeilen und Gruppen
// ---------------------------------------------------------------------------

/** Abschnitt mit grosser Ueberschrift und optionalem Knopf rechts. */
export function abschnitt(titel, kinder, aktion = null) {
  return el('section', { class: 'abschnitt auf' }, [
    titel ? el('div', { class: 'abschnitt-kopf' }, [el('h2', { text: titel }), aktion]) : null,
    ...[].concat(kinder),
  ]);
}

export const gruppe = (kinder, klasse = '') => el('div', { class: `gruppe ${klasse}` }, kinder);
export const gruppenTitel = (text) => el('h3', { class: 'gruppe-titel', text });
export const fuss = (text) => el('p', { class: 'fuss', text });

/** Kopf jeder Seite: grosser Titel, Zeile darunter, Knoepfe rechts. zurueck: Pfeil links. Bleibt beim Scrollen oben. */
export const titelzeile = (titel, unter, rechts = [], zurueck = null) => el('div', { class: `titelzeile auf ${zurueck ? 'tief' : ''} ${istUnten() ? 'klein' : ''}` }, [zurueck ? rund('links', 'Zurück', zurueck) : null, el('h1', {}, [el('span', { text: titel }), unter ? el('small', { text: unter }) : null]), ...[].concat(rechts)]);

/** Fortschrittsring. ring.setze(0..1) aendert ihn. */
export function ring(p, { groesse, dicke, inhalt } = {}) {
  const svg = svgEl('svg', { viewBox: '0 0 44 44', 'aria-hidden': 'true' });
  svg.append(...['', 'lauf'].map((k) => svgEl('circle', { class: k, cx: 22, cy: 22, r: 19.5, pathLength: 100 })));
  const knoten = el('span', { class: 'ring', style: { ...(groesse ? { '--g': `${groesse}px` } : {}), ...(dicke ? { '--s': String(dicke) } : {}) } }, [svg, inhalt ? el('span', { style: { position: 'relative' }, text: inhalt }) : null]);
  knoten.setze = (wert) => { knoten.style.setProperty('--p', String(wert)); knoten.classList.toggle('null', !(wert > 0)); };
  knoten.setze(p);
  return knoten;
}

/**
 * Ein Teil einer Liste, der sich auf- und zuklappen laesst (Plan, Training).
 * teil.stand('2 von 5') setzt den Text rechts, teil.stand('Fertig', true) hebt ihn hervor.
 * unter: kleine Zeile unter dem Namen, etwa "05:00 – 07:00".
 */
export function klappteil(name, kinder, { offen = false, beiKlapp, unter = null } = {}) {
  const stand = el('span', { class: 'stand' });
  const kopf = el('button', { class: 'teilkopf', type: 'button', 'aria-expanded': String(offen), onclick: () => {
    const an = teil.classList.toggle('offen');
    teil.classList.toggle('klappt', an); // die Zeilen fallen nacheinander herein
    kopf.setAttribute('aria-expanded', String(an));
    beiKlapp?.(an);
  } }, [el('b', {}, [name, unter ? el('small', { text: unter }) : null]), stand, icon('pfeil', 17, 2.4)]);
  const teil = el('div', { class: `teil ${offen ? 'offen' : ''}` }, [kopf, el('div', { class: 'klappe' }, [el('div', {}, kinder)])]);
  teil.stand = (text, fertig = false) => { stand.textContent = text; stand.classList.toggle('gut', fertig); };
  return teil;
}
/** "2 von 5" oder "Fertig" fuer teil.stand(). */
export const vonText = (fertig, gesamt) => (gesamt && fertig === gesamt ? ['Fertig', true] : [`${fertig} von ${gesamt}`]);

/** Allgemeine Zeile. Mit onclick wird sie ein Knopf. */
export function zeile({ symbol, titel, unter, wert, hinten, onclick, klasse = '', pfeil }) {
  return el(onclick ? 'button' : 'div', { class: `zeile ${klasse}`, type: onclick ? 'button' : null, onclick }, [
    symbol ? el('span', { class: 'symbolfeld' }, [icon(symbol, 19)]) : null,
    el('span', { class: 'zeile-text' }, [el('b', { text: titel }), unter ? el('span', { text: unter }) : null]),
    wert ? el('span', { class: 'wert zahl', text: wert }) : null,
    hinten,
    pfeil ? el('span', { class: 'pfeil' }, [icon('pfeil', 16, 2.4)]) : null,
  ]);
}

/** Zeile in einem Formular: Name links, Eingabe rechts. */
export function formzeile(name, eingabe) {
  const kennung = eingabe.id || `f-${Math.random().toString(36).slice(2, 8)}`;
  if (eingabe.matches?.('input,textarea,select')) eingabe.id = kennung;
  return el('div', { class: 'zeile formzeile' }, [
    eingabe.id ? el('label', { for: kennung, text: name }) : el('span', { text: name }),
    eingabe,
  ]);
}

/** Runder oder laenglicher Knopf mit Symbol. */
export const rund = (symbol, name, onclick, klasse = '') =>
  el('button', { class: `rund ${klasse}`, type: 'button', 'aria-label': name, onclick }, [icon(symbol, 21, 2.1)]);
export const pille = (text, onclick, { symbol, klasse = '' } = {}) =>
  el('button', { class: `pille ${klasse}`, type: 'button', onclick }, [symbol ? icon(symbol, 16, 2.4) : null, el('span', { text })]);
export const knopf = (text, onclick, klasse = '', symbol = null) =>
  el('button', { class: `knopf ${klasse}`, type: 'button', onclick }, [symbol ? icon(symbol, 19, 2.2) : null, el('span', { text })]);

/** Umschalter mit gleitender Flaeche. */
export function segment(optionen, wert, beiWahl) {
  const flaeche = el('i');
  const huelle = el('div', { class: 'segment', role: 'group', style: { '--n': String(optionen.length) } }, [flaeche]);
  const setze = (w) => {
    huelle.style.setProperty('--i', String(Math.max(0, optionen.findIndex((o) => o.wert === w))));
    for (const k of huelle.querySelectorAll('button')) k.setAttribute('aria-pressed', String(k.dataset.wert === String(w)));
  };
  for (const o of optionen) {
    huelle.append(fuehlbar(el('button', { type: 'button', dataset: { wert: String(o.wert) }, onclick: () => { klick(); setze(o.wert); beiWahl(o.wert); } }, [o.name])));
  }
  setze(wert);
  return huelle;
}

/** Auswahl aus Kapseln. mehrfach=true erlaubt mehrere; beiWahl bekommt dann eine Liste. */
export function chips(optionen, wert, beiWahl, { mehrfach = false, klasse = 'chips' } = {}) {
  let gewaehlt = mehrfach ? new Set(wert) : wert;
  const huelle = el('div', { class: klasse });
  for (const o of optionen) {
    const an = () => (mehrfach ? gewaehlt.has(o.wert) : gewaehlt === o.wert);
    const k = el('button', { class: 'chip', type: 'button', 'aria-pressed': String(an()), 'aria-label': o.lang ?? null, onclick: () => {
      klick();
      if (mehrfach) { if (gewaehlt.has(o.wert)) gewaehlt.delete(o.wert); else gewaehlt.add(o.wert); }
      else gewaehlt = o.wert;
      [...huelle.children].forEach((c, i) => c.setAttribute('aria-pressed', String(mehrfach ? gewaehlt.has(optionen[i].wert) : gewaehlt === optionen[i].wert)));
      beiWahl(mehrfach ? optionen.map((x) => x.wert).filter((x) => gewaehlt.has(x)) : gewaehlt);
    } }, [o.symbol ? icon(o.symbol, 17, 2.1) : null, el('span', { text: o.name })]);
    huelle.append(k);
  }
  return huelle;
}

/** Eingabefeld. */
export const feld = (attribute) => el(attribute.mehrzeilig ? 'textarea' : 'input', {
  class: `feld ${attribute.klasse ?? ''}`, autocomplete: 'off', type: attribute.mehrzeilig ? null : attribute.type ?? 'text',
  ...Object.fromEntries(Object.entries(attribute).filter(([k]) => !['mehrzeilig', 'klasse', 'type'].includes(k))),
});

/** Neuere Browser lassen Textfelder von selbst mitwachsen (field-sizing), aeltere brauchen Hilfe. */
const WAECHST = CSS.supports('field-sizing', 'content');
/** Alle Felder zusammen: erst alles zuruecksetzen, dann alles messen, dann alles setzen. So wird die Seite nur einmal vermessen. */
export function passeFelder(felder) {
  if (WAECHST) return;
  for (const f of felder) f.style.height = 'auto';
  const hoehen = felder.map((f) => f.scrollHeight);
  felder.forEach((f, i) => { if (hoehen[i]) { f.style.height = `${hoehen[i]}px`; f.gepasst = true; } });
}

/** Textfeld, das mitwaechst: lange Ziele brechen um statt abgeschnitten zu werden. */
export function wachsfeld(attribute) {
  const f = feld({ ...attribute, mehrzeilig: true, klasse: 'wachs', rows: 1 });
  f.value = attribute.value ?? '';
  f.addEventListener('input', () => { if (f.value.includes('\n')) f.value = f.value.replace(/\n+/g, ' '); passeFelder([f]); });
  requestAnimationFrame(() => { if (!f.gepasst) passeFelder([f]); }); // auf den Seiten macht das schon app.js
  return f;
}

// ---------------------------------------------------------------------------
// Wischen
// ---------------------------------------------------------------------------

/** Nach links wischen legt "Löschen" frei, ganz weit wischen loescht sofort. */
export function wischbar(inhalt, beiLoeschen) {
  const weg = el('button', { class: 'wisch-weg', type: 'button', tabindex: '-1', text: 'Löschen', onclick: () => loesche() });
  const huelle = el('div', { class: 'wisch' }, [weg, inhalt]);
  let x0 = 0; let y0 = 0; let basis = 0; let x = 0; let zieht = false; let bewegt = false;

  const lege = (wert) => { x = wert; huelle.classList.toggle('weit', wert !== 0); inhalt.style.transform = wert ? `translateX(${wert}px)` : ''; };
  const loesche = () => {
    huelle.style.height = `${huelle.offsetHeight}px`;
    lege(-huelle.offsetWidth);
    huelle.classList.add('geht');
    setTimeout(beiLoeschen, 300);
  };

  inhalt.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.schalter, input, textarea')) return;
    x0 = e.clientX; y0 = e.clientY; basis = x; zieht = true; bewegt = false;
  });
  inhalt.addEventListener('pointermove', (e) => {
    if (!zieht) return;
    const dx = e.clientX - x0;
    if (!bewegt) {
      if (Math.abs(dx) < 9) return;
      if (Math.abs(e.clientY - y0) > Math.abs(dx)) { zieht = false; return; }
      bewegt = true;
      huelle.classList.add('zieht');
      inhalt.setPointerCapture(e.pointerId);
    }
    lege(Math.min(0, basis + dx));
  });
  const ende = () => {
    if (!zieht) return;
    zieht = false;
    huelle.classList.remove('zieht');
    if (!bewegt) return;
    if (x < -huelle.offsetWidth * 0.55) loesche();
    else lege(x < -46 ? -92 : 0);
  };
  inhalt.addEventListener('pointerup', ende);
  inhalt.addEventListener('pointercancel', ende);
  // Nach dem Wischen darf das Loslassen nicht auch noch als Antippen zaehlen.
  inhalt.addEventListener('click', (e) => {
    if (bewegt || x !== 0) { e.stopImmediatePropagation(); e.preventDefault(); if (!bewegt) lege(0); bewegt = false; }
  }, true);
  return huelle;
}

/** Waagerechtes Wischen auf einer Flaeche: fn(+1) nach links, fn(-1) nach rechts. */
export function beiWischen(knoten, fn) {
  let x0 = null; let y0 = 0;
  knoten.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; });
  knoten.addEventListener('pointerup', (e) => {
    if (x0 === null) return;
    const dx = e.clientX - x0; const dy = e.clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.6) fn(dx < 0 ? 1 : -1);
  });
  knoten.addEventListener('pointercancel', () => { x0 = null; });
}

// ---------------------------------------------------------------------------
// Blatt von unten
// ---------------------------------------------------------------------------

/** Ist gerade ein Blatt, eine Rueckfrage oder der Wecker offen? */
export const etwasOffen = () => Boolean(document.querySelector('.blende:not(.zu), .klingelt, .feier, .medaille'));

function oeffneBlende(kind, beiZu) {
  const vorher = document.activeElement;
  const blende = el('div', { class: 'blende' }, [kind]);
  const schliesse = () => {
    if (blende.classList.contains('zu')) return;
    blende.classList.add('zu');
    document.removeEventListener('keydown', taste);
    setTimeout(() => {
      blende.remove();
      if (!etwasOffen()) document.body.classList.remove('fest');
      vorher?.focus?.({ preventScroll: true });
    }, 270);
    beiZu?.();
  };
  const taste = (e) => {
    if ([...document.querySelectorAll('.blende:not(.zu)')].at(-1) !== blende) return;
    if (e.key === 'Escape') schliesse();
    if (e.key === 'Tab') { // Fokus bleibt im Blatt
      const ziele = [...blende.querySelectorAll('button, input, textarea, select')].filter((x) => x.offsetParent && x.tabIndex >= 0);
      const [a, z] = [ziele[0], ziele.at(-1)];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z?.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a?.focus(); }
    }
  };
  blende.addEventListener('pointerdown', (e) => { if (e.target === blende) schliesse(); });
  document.addEventListener('keydown', taste);
  document.body.append(blende);
  // Die Seite dahinter tritt einen Schritt zurueck, um die Bildschirmmitte herum.
  id('inhalt').style.transformOrigin = `50% ${window.scrollY + innerHeight / 2}px`;
  document.body.classList.add('fest');
  return schliesse;
}

/**
 * Blatt von unten. bau(schliesse) liefert die Inhalte.
 * @param {{sichern?:()=>(boolean|void), beiZu?:Function}} o  sichern: Haken oben rechts;
 *   gibt es false zurueck, bleibt das Blatt offen.
 */
export function sheet(titel, bau, { sichern, beiZu } = {}) {
  let schliesse = () => {};
  const zu = () => schliesse();
  const kopf = el('div', { class: 'sheet-kopf' }, [
    rund('kreuz', sichern ? 'Abbrechen' : 'Schließen', zu),
    el('h2', { text: titel }),
    sichern ? rund('haken', 'Sichern', () => { if (sichern() !== false) zu(); }, 'ja') : el('span'),
  ]);
  const blatt = el('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': titel }, [
    kopf, el('div', { class: 'sheet-inhalt' }, bau(zu)),
  ]);

  // Am Kopf nach unten ziehen schliesst.
  let y0 = null;
  kopf.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) { y0 = e.clientY; kopf.setPointerCapture(e.pointerId); blatt.style.animation = 'none'; blatt.style.transition = 'none'; } });
  kopf.addEventListener('pointermove', (e) => { if (y0 !== null) blatt.style.transform = `translateY(${Math.max(0, e.clientY - y0)}px)`; });
  const los = (e) => {
    if (y0 === null) return;
    const weit = e.clientY - y0; y0 = null;
    blatt.style.transition = 'transform .3s cubic-bezier(.32,.72,0,1)';
    if (weit > 110) { blatt.style.transform = 'translateY(100%)'; zu(); } else blatt.style.transform = '';
  };
  kopf.addEventListener('pointerup', los);
  kopf.addEventListener('pointercancel', los);

  schliesse = oeffneBlende(blatt, beiZu);
  // Was wenig Platz braucht, schwebt als Glas ueber der Seite. Klebt oben eine Leiste, muss das Blatt deckend sein.
  blatt.classList.toggle('kurz', blatt.offsetHeight < innerHeight * 0.78 && !blatt.querySelector('.klebt'));
  return zu;
}

/** Rueckfrage in der Bildschirmmitte. knoepfe: [{text, fn, klasse}] */
export function frage(titel, text, knoepfe) {
  let schliesse = () => {};
  const karte = el('div', { class: 'frage', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': titel }, [
    el('h2', { text: titel }), text ? el('p', { text }) : null,
    ...knoepfe.map((k) => fuehlbar(knopf(k.text, () => { schliesse(); k.fn?.(); }, k.klasse ?? 'zweit'))),
  ]);
  schliesse = oeffneBlende(karte);
  // Bei etwas Unwiderruflichem ist nie der Loeschknopf vorgewaehlt.
  [...karte.querySelectorAll('button')].at(karte.querySelector('.gefahr') ? -1 : 0)?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------------------
// Kurze Meldung
// ---------------------------------------------------------------------------

let toastUhr = null;
export function toast(text, dauer = 2400) {
  const k = id('toast');
  k.textContent = text;
  k.classList.add('da');
  clearTimeout(toastUhr);
  toastUhr = setTimeout(() => k.classList.remove('da'), dauer);
}
