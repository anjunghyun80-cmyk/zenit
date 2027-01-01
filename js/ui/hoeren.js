// Zuhoeren: gesprochenes Deutsch wird Text. Das macht der Browser selbst (am iPhone Apples
// Spracherkennung). Hier steht, wann jemand fertig ist und wie man mit Safaris Eigenheiten
// umgeht:
//
//  - Menschen machen Pausen. Deshalb hoert es durchgehend zu (continuous) und wartet nach
//    dem letzten Wort so lange, wie pause(text) sagt: kurz, wenn der Satz fertig klingt,
//    lange, wenn er offen ist ("heute um ..."). Oder bis jemand auf "Fertig" tippt.
//  - Endet die Erkennung von selbst, obwohl noch gesprochen wird, geht es nahtlos weiter.
//  - Es darf immer nur eine Erkennung laufen: Eine neue startet erst, wenn die alte zu ist.
//  - Seit iOS 27 bleibt sie manchmal taub: Sie startet, liefert aber nie etwas und meldet
//    auch keinen Fehler (WebKit-Fehler 321436). Es hilft, wenn das iPhone direkt davor kurz
//    selbst etwas sagt, und wenn man sie nie mittendrin abbricht. Dort endet jeder Abschnitt
//    deshalb von selbst nach einer Sprechpause.

import { horche } from './ton.js';

const Erkennung = typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition;

/** Safari-Version, 0 = anderer Browser. Das iPhone nennt im Text nur noch diese richtig. */
export const safari = () => (/iPhone|iPad|Macintosh/.test(navigator.userAgent) && !/Chrome|CriOS|Edg/.test(navigator.userAgent) ? Number(/Version\/(\d+)/.exec(navigator.userAgent)?.[1] ?? 0) : 0);
const heikel = () => safari() >= 27;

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

let aktiv = null; // die Erkennung, die gerade wirklich laeuft
let sitzung = null; // das laufende Zuhoeren
let beimFreiwerden = null;

/**
 * Hoert zu, bis der Satz fertig ist.
 * @param {{beiText:(text:string)=>void, pause?:(text:string)=>number, beiRest?:(ms:number|null)=>void, beiStill?:()=>void, beiEnde:(grund:string, text:string, protokoll:string[])=>void}} o
 *   pause: so lange (ms) darf nach diesem Text Stille sein. beiRest: gleich ist Schluss, in so vielen ms (null = doch nicht).
 *   beiStill: seit einer Weile ist gar nichts zu hoeren. grund: ok | leer | taub | verboten | netz
 * @returns {{fertig:()=>void, halt:()=>void}|null}
 */
export function hoere({ beiText, pause = () => 2200, beiRest = () => {}, beiStill = () => {}, beiEnde }) {
  if (!Erkennung || sitzung) return null;
  const ende27 = heikel(); const t0 = performance.now(); const protokoll = [];
  const notiere = (was) => { if (protokoll.length < 40) protokoll.push(`${((performance.now() - t0) / 1000).toFixed(1)} ${was}`); };
  let fest = ''; let jetzt = ''; let vorbei = false; let gehoert = false; let neustarts = 0;
  const uhren = {}; const stelle = (name, fn, ms) => { clearTimeout(uhren[name]); uhren[name] = setTimeout(fn, ms); };
  const text = () => fuegeZusammen([fest, jetzt]);
  let schliesst = false;
  /** Fertig gesprochen: Die Erkennung schickt jetzt noch ihre endgueltige Fassung, darauf lohnt es sich kurz zu warten. */
  const beende = () => {
    if (vorbei || schliesst) return;
    if (!aktiv || ende27) { schluss(text() ? 'ok' : 'leer'); return; }
    schliesst = true; clearTimeout(uhren.ende); clearTimeout(uhren.rest); beiRest(null); notiere('fertig');
    try { aktiv.stop(); } catch { /* war schon zu */ }
    stelle('letzte', () => schluss(text() ? 'ok' : 'leer'), 900);
  };

  const schluss = (grund) => {
    if (vorbei) return;
    vorbei = true; sitzung = null; horche(false); beiRest(null);
    for (const u of Object.values(uhren)) clearTimeout(u);
    notiere(`Schluss: ${grund}`);
    if (aktiv && !ende27 && !schliesst) { try { aktiv.stop(); } catch { /* war schon zu */ } } // ab iOS 27 nie abbrechen, sie geht von selbst zu
    beiEnde(grund, text(), protokoll);
  };
  /** Nach jedem Wort faengt das Warten neu an. Die letzten 1,5 Sekunden sieht man ablaufen. */
  const warte = () => {
    beiRest(null);
    const ms = pause(text()); const sichtbar = Math.min(1500, ms * 0.6);
    stelle('rest', () => beiRest(sichtbar), ms - sichtbar);
    stelle('ende', beende, ms);
  };

  const starte = () => {
    if (vorbei) return;
    if (aktiv) { beimFreiwerden = starte; stelle('frei', () => { if (beimFreiwerden === starte) { beimFreiwerden = null; aktiv = null; starte(); } }, ende27 ? 5000 : 1500); return; }
    const e = new Erkennung();
    e.lang = 'de-DE'; e.interimResults = true; e.continuous = !ende27; e.maxAlternatives = 1;
    let fehler = null;
    e.onresult = (m) => {
      if (vorbei) return;
      const neu = fuegeZusammen([...m.results].map((r) => r[0].transcript));
      if (!neu || neu === jetzt) return;
      if (!gehoert) notiere('erstes Wort'); gehoert = true; clearTimeout(uhren.still); clearTimeout(uhren.taub);
      jetzt = neu; beiText(text()); if (!schliesst) warte();
    };
    e.onspeechstart = () => { notiere('Stimme'); clearTimeout(uhren.still); };
    e.onerror = (f) => { fehler = f.error; notiere(`Fehler ${f.error}`); if (['not-allowed', 'service-not-allowed'].includes(f.error)) schluss('verboten'); else if (f.error === 'network') schluss(text() ? 'ok' : 'netz'); };
    e.onend = () => {
      if (aktiv === e) aktiv = null;
      const naechste = beimFreiwerden; beimFreiwerden = null; naechste?.();
      if (vorbei) return;
      if (schliesst) { schluss(text() ? 'ok' : 'leer'); return; }
      notiere('Erkennung zu'); fest = text(); jetzt = '';
      if (ende27) { schluss(fest ? 'ok' : fehler === 'no-speech' ? 'leer' : 'taub'); return; }
      neustarts += 1;
      if (neustarts > 12) schluss(fest ? 'ok' : 'leer'); else setTimeout(starte, 60); // nahtlos weiter
    };
    try { aktiv = e; e.start(); notiere('hoert'); } catch (f) { aktiv = null; notiere(`Start: ${f.name}`); stelle('nochmal', starte, 400); }
  };

  const los = () => {
    horche(true); starte();
    stelle('still', () => { if (!gehoert) { notiere('noch nichts'); beiStill(); } }, 6000);
    stelle('taub', () => { if (!gehoert) schluss('taub'); }, 15000);
  };
  if (ende27 && 'speechSynthesis' in window) {
    // Das iPhone sagt kurz etwas, danach hoert es wieder zu.
    const s = new SpeechSynthesisUtterance('Ja, bitte?'); s.lang = 'de-DE'; s.rate = 1.1; let weiter = false;
    const dann = () => { if (!weiter && !vorbei) { weiter = true; los(); } };
    s.onend = dann; s.onerror = dann; setTimeout(dann, 2800);
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(s); notiere('sagt Ja bitte');
  } else los();

  sitzung = { fertig: beende, halt: () => schluss('zu') };
  return sitzung;
}
