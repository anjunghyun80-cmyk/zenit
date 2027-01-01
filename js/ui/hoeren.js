// Zuhoeren: gesprochenes Deutsch wird Text. Das macht der Browser selbst (am iPhone Apples
// Spracherkennung). Es hoert zu, bis jemand "Fertig" sagt, egal wie lange das dauert und wie
// oft man dazwischen nachdenkt:
//
//  - Eine Sprechpause beendet nie etwas. Nach 90 Sekunden ganz ohne Worte geht nur das
//    Mikrofon aus, der Text bleibt stehen (Grund "pause").
//  - Endet die Erkennung von selbst, geht es mit einer neuen weiter, der Text davor bleibt.
//  - Es darf immer nur eine Erkennung laufen: Eine neue startet erst, wenn die alte zu ist.
//  - Seit iOS 27 wird sie taub, wenn man sie einmal abgebrochen hat, und hoert erst nach etwa
//    einer Minute wieder (WebKit-Fehler 321436). Deshalb bricht "Fertig" sie am iPhone nicht ab:
//    Sie laeuft weiter, bis das Blatt zugeht, und der naechste Satz nimmt dieselbe. Endet sie
//    dort von selbst, muss das iPhone kurz etwas sagen, bevor die naechste hoert.

import { horche } from './ton.js';
import { merke, erinnere } from '../speicher.js';

const Erkennung = typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition;

/** Safari-Version, 0 = anderer Browser oder nicht zu erkennen. Das iPhone nennt im Text nur noch diese richtig. */
export const safari = () => (/iPhone|iPad|Macintosh/.test(navigator.userAgent) && !/Chrome|CriOS|Edg/.test(navigator.userAgent) ? Number(/Version\/(\d+)/.exec(navigator.userAgent)?.[1] ?? 0) : 0);
const handy = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
/** iOS 27 oder neuer? Als App vom Home-Bildschirm fehlt die Version vielleicht, dann verraet es etwas, das erst Safari 27 kann. */
export const abIos27 = () => handy() && (safari() ? safari() >= 27 : CSS.supports('appearance', 'base-select'));

export const kannHoeren = () => Boolean(Erkennung);

/** Fuegt die Stuecke der Erkennung zusammen. Manche Browser schicken jedes Mal alles von vorn, dann zaehlt nur das Laengste. */
export function fuegeZusammen(stuecke) {
  let text = '';
  for (const roh of stuecke) {
    const s = String(roh).replace(/\s+/g, ' ').trim();
    if (!s) continue;
    text = s.toLowerCase().startsWith(text.toLowerCase()) ? s : text.toLowerCase().endsWith(s.toLowerCase()) ? text : `${text} ${s}`;
  }
  return text;
}

/** Was nach dem schon Bekannten neu dazukam. Hat die Erkennung vorn noch ein Wort verbessert, zaehlen die Woerter. */
export function ohneAnfang(ganz, anfang) {
  if (!anfang) return ganz;
  return (ganz.toLowerCase().startsWith(anfang.toLowerCase()) ? ganz.slice(anfang.length) : ganz.split(' ').slice(anfang.split(' ').length).join(' ')).trim();
}

let ohr = null; // die Erkennung, die gerade laeuft: { e, roh, seit, fehler, geht }
let sitzung = null; // wer gerade zuhoert
let beimFreiwerden = null;
let warmUhr = 0;

function oeffneOhr() {
  const e = new Erkennung(); const o = { e, roh: '', seit: performance.now(), fehler: null, geht: false };
  e.lang = 'de-DE'; e.interimResults = true; e.continuous = true; e.maxAlternatives = 1;
  e.onresult = (m) => { const neu = fuegeZusammen([...m.results].map((r) => r[0].transcript)); if (neu && neu !== o.roh) { o.roh = neu; if (ohr === o) sitzung?.neues(o); } };
  e.onspeechstart = () => { if (ohr === o) sitzung?.stimme(); };
  e.onerror = (f) => { o.fehler = f.error; if (ohr === o) sitzung?.fehler(f.error); };
  e.onend = () => {
    if (ohr !== o) return;
    ohr = null; merke('ohrZu', Date.now()); clearTimeout(warmUhr);
    const naechste = beimFreiwerden; beimFreiwerden = null;
    if (naechste) naechste(); else if (sitzung) sitzung.zuEnde(o); else horche(false);
  };
  ohr = o; e.start();
}

/** Mikrofon aus. */
export function schliesseOhr() {
  clearTimeout(warmUhr);
  if (!ohr) { horche(false); return; }
  ohr.geht = true;
  try { ohr.e.stop(); } catch { /* war schon zu */ }
}

/** Das iPhone sagt ein Wort, danach hoert es wieder zu. */
const sage = (wort, dann) => {
  if (!('speechSynthesis' in window)) { dann(); return; }
  const s = new SpeechSynthesisUtterance(wort); s.lang = 'de-DE'; s.rate = 1.1; let fertig = false;
  const weiter = () => { if (!fertig) { fertig = true; dann(); } };
  s.onend = weiter; s.onerror = weiter; setTimeout(weiter, 2800);
  window.speechSynthesis.cancel(); window.speechSynthesis.speak(s);
};

/**
 * Hoert zu, bis fertig() gerufen wird.
 * @param {{beiText:(text:string)=>void, beiStill?:(wann:string)=>void, beiWarten?:(an:boolean)=>void, beiEnde:(grund:string, text:string, protokoll:string[])=>void}} o
 *   beiStill: 'anfang' = noch gar nichts gehoert, 'pause' = seit einer Weile kein neues Wort. beiWarten: Es hoert gerade kurz nicht zu.
 *   grund: ok (fertig gerufen) | pause (Mikrofon aus, Text bleibt) | leer | taub | verboten | netz | zu (halt gerufen)
 * @returns {{fertig:()=>void, halt:()=>void}|null}
 */
export function hoere({ beiText, beiStill = () => {}, beiWarten = () => {}, beiEnde }) {
  if (!Erkennung || sitzung) return null;
  const neu27 = abIos27(); const amHandy = handy(); const t0 = performance.now(); const protokoll = [];
  const notiere = (was) => { if (protokoll.length < 40) protokoll.push(`${((performance.now() - t0) / 1000).toFixed(1)} ${was}`); };
  let fest = ''; let jetzt = ''; let ab = ''; let vorbei = false; let schliesst = false; let gehoert = false; let leer = 0;
  const uhren = {}; const stelle = (name, fn, ms) => { clearTimeout(uhren[name]); uhren[name] = setTimeout(fn, ms); };
  const text = () => fuegeZusammen([fest, jetzt]);

  const schluss = (grund) => {
    if (vorbei) return;
    vorbei = true; sitzung = null; for (const u of Object.values(uhren)) clearTimeout(u);
    document.removeEventListener('visibilitychange', verdeckt); notiere(`Schluss: ${grund}`);
    // Am iPhone bleibt das Ohr offen, bis das Blatt zugeht, hoechstens eine Dreiviertelminute.
    if (grund === 'ok' && amHandy && ohr) { clearTimeout(warmUhr); warmUhr = setTimeout(schliesseOhr, 45000); } else schliesseOhr();
    beiEnde(grund, text(), protokoll);
  };
  const ende = () => schluss(text() ? 'ok' : 'leer');
  const verdeckt = () => { if (document.hidden) schluss(text() ? 'pause' : 'zu'); }; // andere App vorn: Dort hoert das iPhone nicht zu

  /** Fertig gesprochen. Die letzten Worte kommen etwas spaeter an, darauf lohnt es sich kurz zu warten. */
  const fertig = () => {
    if (vorbei || schliesst) return;
    schliesst = true; notiere('fertig');
    if (!ohr) { ende(); return; }
    if (amHandy) { stelle('letzte', ende, 500); stelle('spaetestens', ende, 1500); return; }
    try { ohr.e.stop(); } catch { /* war schon zu */ }
    stelle('letzte', ende, 900);
  };

  const starte = () => {
    if (vorbei) return;
    if (ohr && !ohr.geht) { ab = ohr.roh; notiere('hoert weiter zu'); return; }
    if (ohr) { // die alte ist noch nicht ganz zu
      beimFreiwerden = starte;
      stelle('frei', () => { if (beimFreiwerden === starte) { beimFreiwerden = null; ohr = null; starte(); } }, 2500);
      return;
    }
    ab = '';
    try { oeffneOhr(); notiere('hoert'); } catch (f) { ohr = null; notiere(`Start: ${f.name}`); stelle('nochmal', starte, 400); }
  };

  sitzung = {
    neues(o) {
      const neu = ohneAnfang(o.roh, ab); if (!neu || neu === jetzt) return;
      if (!gehoert) notiere('erstes Wort');
      gehoert = true; leer = 0; clearTimeout(uhren.taub); jetzt = neu; beiText(text());
      if (schliesst) { if (amHandy) stelle('letzte', ende, 500); return; }
      stelle('still', () => beiStill('pause'), 9000); stelle('lang', () => schluss('pause'), 90000);
    },
    stimme() { notiere('Stimme'); if (!gehoert) clearTimeout(uhren.still); },
    fehler(art) { notiere(`Fehler ${art}`); if (['not-allowed', 'service-not-allowed'].includes(art)) schluss('verboten'); else if (art === 'network') schluss(text() ? 'pause' : 'netz'); },
    zuEnde(o) {
      if (vorbei) return;
      if (schliesst) { ende(); return; }
      notiere('Erkennung zu'); leer = jetzt ? 0 : leer + 1; fest = text(); jetzt = ''; ab = '';
      if (leer > (performance.now() - o.seit < 1500 ? 4 : neu27 ? 1 : 8)) { schluss(fest ? 'pause' : 'taub'); return; }
      if (neu27) { beiWarten(true); sage('Weiter', () => { if (!vorbei) { beiWarten(false); starte(); } }); } else stelle('weiter', starte, 60); // nahtlos weiter
    },
  };
  document.addEventListener('visibilitychange', verdeckt);

  const los = () => {
    if (vorbei) return;
    beiWarten(false); horche(true); starte();
    stelle('still', () => { if (!gehoert) { notiere('noch nichts'); beiStill('anfang'); } }, 6000);
    stelle('taub', () => { if (!gehoert) schluss('taub'); }, 15000);
  };
  clearTimeout(warmUhr);
  // Ab iOS 27: Lief gerade erst eine Erkennung, hoert die naechste nur, wenn das iPhone vorher etwas sagt.
  if (neu27 && !(ohr && !ohr.geht) && Date.now() - (erinnere('ohrZu') ?? 0) < 75000) { horche(true); beiWarten(true); notiere('sagt Ja bitte'); sage('Ja, bitte?', los); } else los();
  return { fertig, halt: () => schluss('zu') };
}
