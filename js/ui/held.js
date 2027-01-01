// Die Kopfkarte von "Heute": was gerade laeuft, von wann bis wann, und wie lange noch.
// Ueber die Leiste darunter laesst sich mit dem Finger durch den ganzen Tag fahren.

import { el, amHandy, wenigerBewegung } from './dom.js';
import { schalter, beiWischen } from './bausteine.js';
import { rolle, funken } from './leben.js';
import { energie } from './zauber.js';
import { klicke } from './rad.js';
import { mitLuecken } from '../logik/plan.js';
import { blockStart, blockEnde, zuText, tagVerschieben, findeJetztUndNaechstes, minutenImLogischenTag, formatiereDauer } from '../logik/zeit.js';
import { zeitpunkt, restText } from '../logik/timer.js';
import { setzeErledigt, istErledigt } from '../logik/zustand.js';
import { tagesBilanz } from '../logik/tagesabschluss.js';

/** Zwei grosse Uhrzeiten, dazwischen die Strecke mit dem Punkt, an dem es gerade steht. */
function vonBis() {
  const [von, bis] = [el('span'), el('span')];
  const strecke = el('i', { class: 'zeitstrecke' }, [el('u')]);
  const knoten = el('div', { class: 'vonbis' }, [von, strecke, bis]);
  knoten.setze = (b, anteil = null) => {
    rolle(von, zuText(blockStart(b)));
    rolle(bis, zuText(blockEnde(b)));
    knoten.anteil(anteil);
  };
  /** anteil: 0 bis 1, null = laeuft nicht */
  knoten.anteil = (a) => { strecke.classList.toggle('laeuft', a !== null); strecke.style.setProperty('--p', String(a === null ? 0 : Math.min(1, Math.max(0, a)))); };
  return knoten;
}

/** Ein Titel soll in eine Zeile passen. Ist er zu lang, wird er etwas kleiner, erst danach bricht er um. */
function passeTitel(h) {
  if (!h.clientWidth) return;
  h.style.setProperty('--pass', '1');
  h.classList.add('einzeilig');
  const noetig = h.clientWidth / h.scrollWidth;
  h.style.setProperty('--pass', String(Math.max(0.74, Math.min(1, noetig * 0.995))));
  h.classList.toggle('einzeilig', noetig >= 0.74);
}

/** @param ctx  siehe tagesKontext in heute.js   @param {(iso:string)=>void} wechsleTag */
export function held(ctx, wechsleTag) {
  const { app, iso, istHeute, bloecke, beiAenderung, beiSekunde } = ctx;
  const teile = mitLuecken(bloecke);
  const links = el('span', { class: 'stand' });
  const rest = el('span', { class: 'rest', role: istHeute ? 'timer' : null });
  const was = el('h2');
  const gross = el('div', { class: 'riesig' });
  const zeiten = vonBis();
  const nadel = el('u', { class: 'nadel' });
  const stuecke = teile.map((b) => el('i', { class: b.abhakbar ? '' : 'duenn', dataset: { block: b.id }, style: { '--d': String(Math.min(150, Math.max(15, blockEnde(b) - blockStart(b)))) } }, [el('s')]));
  const leiste = el('div', { class: 'tagesleiste', role: 'slider', tabindex: '0', 'aria-label': 'Durch den Tag fahren', 'aria-valuemin': '1', 'aria-valuemax': String(teile.length) }, stuecke);
  const fertig = el('b');
  const danach = el('span', { class: 'leise' });
  const haken = el('span', { class: 'platz' });
  const karte = el('header', { class: 'held neig tagheld' }, [
    el('div', { class: 'held-oben' }, [links, rest]), was, gross, zeiten, leiste,
    el('div', { class: 'held-unten' }, [el('div', {}, [fertig, danach]), haken]),
  ]);

  let laufend = null; // was gerade laeuft oder als Naechstes kommt
  let schaut = null; // dieser Block wird gerade angeschaut (Stelle in teile)
  let zurueck = 0;

  const schreibe = (titel) => { if (was.textContent !== titel) { was.textContent = titel; passeTitel(was); } };
  const zeigeZeiten = (an) => { zeiten.hidden = !an; gross.hidden = an; };
  /** Setzt die Nadel in ein Stueck der Leiste. */
  const stelle = (i, anteil) => {
    const s = stuecke[i];
    if (!s) { nadel.remove(); return; }
    if (nadel.parentNode !== s) s.append(nadel);
    nadel.style.left = `${Math.min(100, Math.max(0, anteil * 100))}%`;
  };

  // --- Der normale Zustand: jetzt ---
  const frische = (jetzt = app.jetzt()) => {
    laufend = istHeute ? findeJetztUndNaechstes(app.bloecke, jetzt) : null;
    const bilanz = tagesBilanz(app.tagDaten(iso));
    stuecke.forEach((s, i) => s.classList.toggle('fertig', istErledigt(app.zustand, iso, teile[i].id)));
    fertig.textContent = bilanz.gesamt ? `${bilanz.fertig} von ${bilanz.gesamt} erledigt` : 'Nichts abzuhaken';
    if (schaut !== null) return;

    haken.replaceChildren();
    links.classList.toggle('live', Boolean(laufend?.aktuell));
    if (!istHeute) {
      const kommt = iso > app.heute();
      zeigeZeiten(false);
      links.textContent = kommt ? 'Geplant' : 'Rückblick';
      rest.textContent = '';
      schreibe(kommt ? `${bloecke.length} Blöcke im Plan` : 'So lief der Tag');
      rolle(gross, `${bilanz.prozent} %`);
      danach.textContent = '';
      nadel.remove();
      return;
    }
    const { aktuell, aktuellTag, naechster } = laufend;
    const block = aktuell ?? naechster;
    zeigeZeiten(Boolean(block));
    links.textContent = aktuell ? 'Jetzt' : naechster ? 'Als Nächstes' : 'Fertig für heute';
    schreibe(block?.titel ?? 'Nichts mehr geplant');
    if (!block) { rolle(gross, zuText(minutenImLogischenTag(jetzt))); rest.textContent = ''; danach.textContent = ''; return; }
    zeiten.setze(block);
    danach.textContent = aktuell && naechster ? `Danach um ${zuText(blockStart(naechster))} ${naechster.titel}` : '';
    if (aktuell?.abhakbar) {
      haken.append(schalter({ an: istErledigt(app.zustand, aktuellTag, aktuell.id), name: `${aktuell.titel} erledigt`, beiWechsel: (an) => { if (an) { funken(haken); energie(haken, aktuell.id); } ctx.geaendert(setzeErledigt(app.zustand, aktuellTag, aktuell.id, an)); } }));
    }
    sekunde(jetzt);
  };

  const sekunde = (jetzt) => {
    if (!istHeute || schaut !== null) return;
    const { aktuell, aktuellTag, naechster, naechsterTag } = laufend;
    const minute = minutenImLogischenTag(jetzt);
    const i = teile.findIndex((b) => minute >= blockStart(b) && minute < blockEnde(b));
    stuecke.forEach((s, n) => s.classList.toggle('jetzt', n === i));
    stelle(i, i < 0 ? 0 : (minute - blockStart(teile[i])) / (blockEnde(teile[i]) - blockStart(teile[i])));
    leiste.setAttribute('aria-valuenow', String(i + 1));
    leiste.setAttribute('aria-valuetext', fertig.textContent);
    if (aktuell) {
      const [von, bis] = [zeitpunkt(aktuellTag, blockStart(aktuell)), zeitpunkt(aktuellTag, blockEnde(aktuell))];
      rest.textContent = `noch ${restText(bis - jetzt.getTime())}`;
      zeiten.anteil((jetzt.getTime() - von) / (bis - von));
    } else if (naechster) rest.textContent = `in ${restText(zeitpunkt(naechsterTag, blockStart(naechster)) - jetzt.getTime())}`;
  };

  // --- Mit dem Finger durch den Tag ---
  /** Zeigt einen anderen Block. anteil: wo in seinem Stueck der Finger liegt. */
  const schaue = (i, anteil = 0.5) => {
    clearTimeout(zurueck);
    stelle(i, anteil);
    if (i === schaut) return;
    const b = teile[i];
    schaut = i;
    karte.classList.add('schaut');
    klicke();
    const minute = minutenImLogischenTag(app.jetzt());
    const laeuft = istHeute && minute >= blockStart(b) && minute < blockEnde(b);
    const vorbei = iso < app.heute() || (istHeute && minute >= blockEnde(b));
    stuecke.forEach((s, n) => s.classList.toggle('jetzt', n === i));
    links.classList.toggle('live', laeuft);
    links.textContent = laeuft ? 'Jetzt' : vorbei ? (istErledigt(app.zustand, iso, b.id) ? 'Erledigt' : 'Vorbei') : 'Später';
    rest.textContent = formatiereDauer(blockEnde(b) - blockStart(b));
    schreibe(b.titel);
    zeigeZeiten(true);
    zeiten.setze(b, laeuft ? (minute - blockStart(b)) / (blockEnde(b) - blockStart(b)) : null);
    const n = teile[i + 1];
    danach.textContent = n ? `Danach um ${zuText(blockStart(n))} ${n.titel}` : '';
    leiste.setAttribute('aria-valuenow', String(i + 1));
    leiste.setAttribute('aria-valuetext', `${b.titel}, ${zuText(blockStart(b))} bis ${zuText(blockEnde(b))} Uhr`);
  };
  /** Kurz stehen lassen, damit man es in Ruhe lesen kann, dann zurueck zu jetzt. */
  const lasse = (ms = 1900) => { clearTimeout(zurueck); zurueck = setTimeout(() => { if (schaut === null) return; schaut = null; karte.classList.remove('schaut'); frische(); if (!wenigerBewegung()) klicke(); }, ms); };

  let orte = null;
  const platz = (x) => {
    let i = orte.findIndex((o) => x < o.r + 1.5);
    if (i < 0) i = orte.length - 1;
    return [i, Math.min(1, Math.max(0, (x - orte[i].l) / (orte[i].r - orte[i].l)))];
  };
  leiste.addEventListener('pointerdown', (e) => {
    if (e.button || !teile.length) return;
    e.stopPropagation(); // sonst wechselt das Wischen den Tag
    orte = stuecke.map((s) => { const r = s.getBoundingClientRect(); return { l: r.left, r: r.right }; });
    leiste.setPointerCapture(e.pointerId);
    schaue(...platz(e.clientX));
  });
  leiste.addEventListener('pointermove', (e) => { if (orte) schaue(...platz(e.clientX)); });
  for (const art of ['pointerup', 'pointercancel']) leiste.addEventListener(art, (e) => { if (!orte) return; e.stopPropagation(); orte = null; lasse(); });
  leiste.addEventListener('keydown', (e) => {
    const um = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!um || !teile.length) return;
    e.preventDefault();
    const von = schaut ?? Math.max(0, stuecke.findIndex((s) => s.classList.contains('jetzt')));
    schaue(Math.min(teile.length - 1, Math.max(0, von + um)));
    lasse(4000);
  });

  beiAenderung.push(() => frische());
  beiSekunde.push((jetzt, neueMinute) => { if (neueMinute) frische(jetzt); else sekunde(jetzt); });
  beiWischen(karte, (r) => wechsleTag(tagVerschieben(iso, r)));
  frische();
  requestAnimationFrame(() => passeTitel(was)); // erst auf der Seite laesst sich messen
  if (!amHandy) leiste.title = 'Ziehen, um durch den Tag zu fahren';
  return el('div', { class: 'auf' }, [karte]);
}
