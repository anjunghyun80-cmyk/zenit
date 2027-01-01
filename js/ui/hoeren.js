// Zuhoeren: gesprochenes Deutsch wird Text. Das macht der Browser selbst (am iPhone Apples
// Spracherkennung). Sie ist eigen, deshalb steht alles dazu nur hier:
//
//  - Bis iOS 26 klappt es auch in der App vom Home-Bildschirm.
//  - Seit iOS 27 bleibt sie manchmal taub: Sie startet, liefert aber nie etwas und meldet
//    auch keinen Fehler (WebKit-Fehler 321436). Es hilft, wenn das iPhone direkt davor kurz
//    selbst etwas sagt, und wenn man sie nie mittendrin abbricht.
//  - Bleibt sie trotzdem taub, merkt es die Uhr unten, und die Tastatur uebernimmt. Ihr
//    Mikrofon geht immer.

const Erkennung = typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition;

/** Safari-Version, 0 = anderer Browser. Das iPhone nennt im Text nur noch diese richtig. */
const safari = () => (/iPhone|iPad|Macintosh/.test(navigator.userAgent) && !/Chrome|CriOS|Edg/.test(navigator.userAgent) ? Number(/Version\/(\d+)/.exec(navigator.userAgent)?.[1] ?? 0) : 0);
const brauchtWeckruf = () => safari() >= 27 && 'speechSynthesis' in window;

export const kannHoeren = () => Boolean(Erkennung);

let laeuft = null;

/**
 * Hoert einen Satz lang zu.
 * @param {{beiText:(text:string, fertig:boolean)=>void, beiStimme?:()=>void, beiEnde:(grund:'ok'|'leer'|'taub'|'verboten'|'netz')=>void}} o
 *   beiText: waehrend des Sprechens immer wieder, am Ende mit fertig = true.
 * @returns {{halt:()=>void}|null}
 */
export function hoere({ beiText, beiStimme = () => {}, beiEnde }) {
  if (!Erkennung || laeuft) return null;
  const e = new Erkennung();
  e.lang = 'de-DE'; e.interimResults = true; e.continuous = false; e.maxAlternatives = 1;
  let text = ''; let vorbei = false; let uhr = 0; let still = 0;
  const ende = (grund) => { if (vorbei) return; vorbei = true; clearTimeout(uhr); clearTimeout(still); laeuft = null; beiEnde(grund); };
  const fertig = () => { if (vorbei) return; if (text) beiText(text, true); ende(text ? 'ok' : 'leer'); };

  e.onresult = (m) => {
    clearTimeout(uhr);
    text = [...m.results].map((r) => r[0].transcript).join(' ').replace(/\s+/g, ' ').trim();
    if (vorbei) return;
    beiText(text, false); beiStimme();
    // Safari meldet das Satzende oft erst spaet. Nach einer kleinen Sprechpause reicht es.
    clearTimeout(still); still = setTimeout(fertig, [...m.results].at(-1)?.isFinal && safari() === 0 ? 250 : 1300);
  };
  e.onspeechstart = () => { clearTimeout(uhr); uhr = setTimeout(() => ende('taub'), 9000); beiStimme(); };
  e.onerror = (f) => {
    if (['not-allowed', 'service-not-allowed'].includes(f.error)) ende('verboten');
    else if (f.error === 'network') ende('netz');
    else if (f.error !== 'aborted' || !text) fertig();
  };
  e.onend = () => fertig();

  const los = () => { if (vorbei) return; try { e.start(); uhr = setTimeout(() => ende('taub'), 7000); } catch { ende('taub'); } };
  if (brauchtWeckruf()) {
    // Das iPhone sagt kurz etwas, danach hoert es wieder zu.
    const s = new SpeechSynthesisUtterance('Ja, bitte?'); s.lang = 'de-DE'; s.rate = 1.15; let weiter = false;
    const dann = () => { if (!weiter) { weiter = true; los(); } };
    s.onend = dann; s.onerror = dann; setTimeout(dann, 2600);
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(s);
  } else los();

  // Nie abort(): Ein abgebrochenes Zuhoeren macht Safari auch beim naechsten Mal taub.
  laeuft = { halt: () => { if (vorbei) return; if (text) fertig(); else ende('leer'); if (!safari()) { try { e.stop(); } catch { /* war schon aus */ } } } };
  return laeuft;
}
