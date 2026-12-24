// Die Heute-Seite: was gerade laeuft, 3 Ziele, vier Kacheln, der Plan mit Aufgaben.

import { el } from './dom.js';
import { icon } from './icons.js';
import { schalter, markiere, abschnitt, gruppe, zeile, rund, pille, feld, wachsfeld, wischbar, beiWischen, ring, titelzeile, klappteil, vonText, frage } from './bausteine.js';
import { blockBlatt, loescheBlockMitFrage } from './blockblatt.js';
import { wochenplan, wocheFehlt } from './wochenplan.js';
import { landName } from './kalender.js';
import { fortschrittBlatt, tagesSerie } from './fortschritt.js';
import { oeffneEinstellungen } from './einstellungen.js';
import { kacheln } from './kacheln.js';
import { feiere } from './feier.js';
import { zeigeMedaille } from './medaille.js';
import { rolle, funken } from './leben.js';
import { energie } from './zauber.js';
import { TERMIN_SYMBOLE } from './symbole.js';
import { merke, erinnere } from '../speicher.js';
import { teileDesTages } from '../logik/plan.js';

import { blockStart, blockEnde, zuText, formatiereDatumLang, tagVerschieben, montagDerWoche, findeJetztUndNaechstes, tageDazwischen, minutenImLogischenTag, ausIso } from '../logik/zeit.js';
import { countdownText, uhrzeitText, zeitpunkt } from '../logik/timer.js';
import { setzeErledigt, istErledigt, darfAbhaken, zieleFuer, setzeZiel, autoAbhakenZieleBlock, uebernehmeOffeneZiele, schonGefeiert, markiereGefeiert } from '../logik/zustand.js';
import { fuegeAufgabeHinzu, aufgabenFuer, schalteAufgabe, loescheAufgabe, offeneVonGestern, uebernimmOffeneAufgaben } from '../logik/aufgaben.js';
import { tagesBilanz, sollFeiern } from '../logik/tagesabschluss.js';
import { feiertageAm, ferienAm, istSchulfrei } from '../logik/feiertage.js';
import { setzeSchultagTrotzdem } from '../logik/freieTage.js';
import { frischeHeuteAuf } from '../logik/snapshot.js';
import { termineAm } from '../logik/termine.js';
import { istMeilenstein } from '../logik/streak.js';

const KURZ = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/** Alles, was die Karten eines Tages teilen: Plan, Haken setzen, Serie, Feier. */
export function tagesKontext(app, iso) {
  const heute = app.heute();
  const istHeute = iso === heute;
  const bloecke = app.bloecke(iso);
  /** Alle, die nach einem Haken etwas neu zeichnen muessen. */
  const beiAenderung = [];
  /** Alles, was jede Sekunde weiterlaeuft. */
  const beiSekunde = [];
  let serie = tagesSerie(app).aktuell;

  const geaendert = (neu) => {
    app.setze(neu, { still: true });
    for (const fn of beiAenderung) fn();
    const jetzt = tagesSerie(app).aktuell;
    const medaille = istHeute && jetzt > serie && istMeilenstein(jetzt) && erinnere('medaille') !== `${iso}/${jetzt}`;
    serie = jetzt;
    const feier = istHeute && sollFeiern(app.tagDaten(iso), schonGefeiert(app.zustand, iso));
    if (feier) app.setze(markiereGefeiert(app.zustand, iso), { still: true });
    if (medaille) { merke('medaille', `${iso}/${jetzt}`); setTimeout(() => zeigeMedaille(jetzt), 650); }
    else if (feier) setTimeout(() => feiere(iso, jetzt), 650);
  };
  return { app, iso, heute, istHeute, bloecke, beiAenderung, beiSekunde, geaendert };
}

/** Ist dieser Teil der Heute-Seite eingeschaltet? */
export const zeigtHeute = (app, name) => !(app.zustand.einstellungen.heuteAus ?? []).includes(name);

export function seiteHeute(app) {
  const wenn = (name, baue) => (zeigtHeute(app, name) ? baue(ctx) : null);
  const ctx = tagesKontext(app, app.tag);
  const { iso, heute, beiSekunde } = ctx;
  app.proSekunde = (jetzt, neueMinute) => { for (const fn of beiSekunde) fn(jetzt, neueMinute); };
  return el('div', {}, [
    titelzeile(tagesName(iso, heute), formatiereDatumLang(iso), [serieKnopf(ctx), rund('zahnrad', 'Einstellungen', () => oeffneEinstellungen(app))]),
    el('div', { class: 'spalten' }, [
      el('div', { class: 'spalte' }, [wenn('woche', streifen), held(ctx), wocheFehlt(app), wenn('hinweise', hinweise), wenn('ziele', tagesziele), kacheln(ctx, (name) => zeigtHeute(app, name))]),
      el('div', { class: 'spalte' }, [plan(ctx)]),
    ]),
  ]);
}

function tagesName(iso, heute) {
  return { '-1': 'Gestern', 0: 'Heute', 1: 'Morgen' }[tageDazwischen(heute, iso)] ?? formatiereDatumLang(iso).split(',')[0];
}

function serieKnopf({ app, beiAenderung }) {
  const stand = el('span');
  const k = el('button', { class: 'pille serie', type: 'button', onclick: () => fortschrittBlatt(app) }, [icon('flamme', 20), stand]);
  const frische = () => {
    const s = tagesSerie(app).aktuell;
    stand.textContent = String(s);
    k.setAttribute('aria-label', `Serie: ${s} Tage. Fortschritt ansehen`);
  };
  frische();
  beiAenderung.push(frische);
  return k;
}

function wechsleTag(app, iso) {
  if (iso === app.tag) return;
  const von = iso > app.tag ? 'rechts' : 'links';
  app.tag = iso;
  app.oeffneTag(iso);
  app.zeichne({ auftritt: true, von, nurKarten: true });
}

// ---------------------------------------------------------------------------
// Wochenstreifen
// ---------------------------------------------------------------------------

function streifen({ app, iso, heute, beiAenderung }) {
  const montag = montagDerWoche(iso);
  const ringe = [];
  const huelle = el('nav', { class: 'streifen auf', 'aria-label': 'Woche' }, KURZ.map((name, i) => {
    const tag = tagVerschieben(montag, i);
    const r = ring(0, { inhalt: String(Number(tag.slice(8))) });
    ringe.push([r, tag]);
    return el('button', { type: 'button', class: tag === heute ? 'heute' : '', 'aria-current': tag === iso ? 'date' : null, 'aria-label': `${formatiereDatumLang(tag)}${tag === heute ? ', heute' : ''}`, onclick: () => wechsleTag(app, tag) }, [el('span', { text: name }), r]);
  }));
  const frische = () => { for (const [r, tag] of ringe) r.setze(tag > heute ? 0 : tagesBilanz(app.tagDaten(tag)).prozent / 100); };
  frische();
  beiAenderung.push(frische);
  beiWischen(huelle, (r) => wechsleTag(app, tagVerschieben(iso, r * 7)));
  return huelle;
}

// ---------------------------------------------------------------------------
// Held-Karte: was gerade laeuft und wie weit der Tag ist
// ---------------------------------------------------------------------------

function held(ctx) {
  const { app, iso, istHeute, bloecke, beiAenderung, beiSekunde } = ctx;
  const abhakbar = bloecke.filter((b) => b.abhakbar);
  const links = el('span');
  const was = el('h2');
  const uhr = el('div', { class: 'riesig', role: istHeute ? 'timer' : null });
  const leiste = el('div', { class: 'tagesleiste', role: 'img' }, abhakbar.map((b) => el('i', { dataset: { block: b.id }, style: { '--d': String(Math.max(15, blockEnde(b) - blockStart(b))) } })));
  const stand = el('b');
  const danach = el('span', { class: 'leise' });
  const haken = el('span');
  const karte = el('header', { class: 'held neig' }, [
    el('div', { class: 'held-oben' }, [links]), was, uhr, leiste,
    el('div', { class: 'held-unten' }, [el('div', {}, [stand, danach]), haken]),
  ]);
  let laufend = null;

  const frische = (jetzt = app.jetzt()) => {
    laufend = istHeute ? findeJetztUndNaechstes(app.bloecke, jetzt) : null;
    const { aktuell, aktuellTag, naechster } = laufend ?? {};
    const bilanz = tagesBilanz(app.tagDaten(iso));
    [...leiste.children].forEach((s, i) => {
      s.classList.toggle('fertig', istErledigt(app.zustand, iso, abhakbar[i].id));
      s.classList.toggle('jetzt', aktuell?.id === abhakbar[i].id && aktuellTag === iso);
    });
    leiste.setAttribute('aria-label', `${bilanz.fertig} von ${bilanz.gesamt} erledigt`);
    stand.textContent = bilanz.gesamt ? `${bilanz.fertig} von ${bilanz.gesamt} erledigt` : 'Nichts abzuhaken';
    haken.replaceChildren();

    if (!istHeute) {
      links.textContent = iso > app.heute() ? 'Geplant' : 'Rückblick';
      was.textContent = iso > app.heute() ? `${bloecke.length} Blöcke im Plan` : 'So lief der Tag';
      rolle(uhr, `${bilanz.prozent} %`);
      danach.textContent = '';
      return;
    }
    if (aktuell) {
      links.textContent = `Jetzt, bis ${zuText(blockEnde(aktuell))} Uhr`;
      was.textContent = aktuell.titel;
      danach.textContent = naechster ? `Danach ${naechster.titel}, ${zuText(blockStart(naechster))}` : 'Danach nichts mehr';
      if (aktuell.abhakbar && aktuellTag === iso) {
        haken.append(schalter({ an: istErledigt(app.zustand, iso, aktuell.id), name: `${aktuell.titel} erledigt`, beiWechsel: (an) => { if (an) { funken(haken); energie(haken, aktuell.id); } ctx.geaendert(setzeErledigt(app.zustand, iso, aktuell.id, an)); } }));
      }
    } else {
      links.textContent = naechster ? `Als Nächstes um ${zuText(blockStart(naechster))} Uhr` : 'Fertig für heute';
      was.textContent = naechster?.titel ?? 'Nichts mehr geplant';
      danach.textContent = '';
    }
    sekunde(jetzt);
  };

  const sekunde = (jetzt) => {
    if (!istHeute) return;
    const { aktuell, aktuellTag, naechster, naechsterTag } = laufend;
    const bis = aktuell ? zeitpunkt(aktuellTag, blockEnde(aktuell)) : naechster ? zeitpunkt(naechsterTag ?? iso, blockStart(naechster)) : null;
    const text = bis ? countdownText(bis - jetzt.getTime()) : uhrzeitText(jetzt.getTime());
    rolle(uhr, text);
    uhr.classList.toggle('lang', text.length > 5);
  };

  beiAenderung.push(() => frische());
  beiSekunde.push((jetzt, neueMinute) => { if (neueMinute) frische(jetzt); else sekunde(jetzt); });
  beiWischen(karte, (r) => wechsleTag(app, tagVerschieben(iso, r)));
  frische();
  return el('div', { class: 'auf' }, [karte]);
}

// ---------------------------------------------------------------------------
// Hinweise: Ferien, Feiertage, Geburtstage
// ---------------------------------------------------------------------------

const imSchulfrei = (app, iso) => {
  const frei = istSchulfrei(iso);
  const wochentag = new Date(`${iso}T12:00`).getDay();
  return frei && app.zustand.einstellungen.ferienBeachten !== false && wochentag >= 1 && wochentag <= 5 ? frei : null;
};

/** Eine schmale Zeile pro Anlass: was es ist, rechts das Wichtigste dazu. */
function hinweise({ app, iso }) {
  const e = app.zustand.einstellungen;
  const anlass = (symbol, titel, wert) => el('div', { class: 'zeile' }, [icon(symbol, 20, 2.1), el('span', { class: 'zeile-text' }, [el('b', { text: titel })]), el('span', { class: 'wert', text: wert })]);
  const ferien = e.ferienBeachten === false ? null : ferienAm(iso);
  const alle = [
    ...termineAm(app.zustand, iso).map((t) => anlass(TERMIN_SYMBOLE[t.art], t.titel, t.uhrzeit ? `${t.uhrzeit} Uhr` : t.alter ? `wird ${t.alter}` : '')),
    ...feiertageAm(iso, { de: e.feiertageDE, kr: e.feiertageKR }).map((f) => anlass('stern', f.name, landName(f))),
    // Das Enddatum statt "noch 14 Tage": Das klang, als waeren die Ferien erst in 14 Tagen.
    ferien ? anlass('frei', ferien.name, iso === ferien.bis ? 'letzter Tag' : `bis ${ausIso(ferien.bis).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}`) : null,
  ].filter(Boolean);
  return alle.length ? el('div', { class: 'auf' }, [gruppe(alle, 'hinweise')]) : null;
}

// ---------------------------------------------------------------------------
// Die 3 Ziele des Tages
// ---------------------------------------------------------------------------

export function tagesziele({ app, iso, istHeute, geaendert, bloecke, beiAenderung }) {
  const gestern = tagVerschieben(iso, -1);
  const offen = uebernehmeOffeneZiele(app.zustand, gestern, iso).uebernommen;
  const stand = el('span', { class: 'stand' });
  const frische = () => {
    const alle = zieleFuer(app.zustand, iso).filter((z) => z.text.trim());
    stand.textContent = alle.length ? `${alle.filter((z) => z.erledigt).length} von ${alle.length}` : 'Noch kein Ziel';
  };
  const liste = gruppe(zieleFuer(app.zustand, iso).map((z, i) => {
    const s = schalter({
      an: z.erledigt, name: `Ziel ${i + 1} erreicht`, gesperrt: z.text.trim() ? null : 'Schreib erst dein Ziel auf',
      beiWechsel: (an) => { markiere(zeile, an); geaendert(setzeZiel(app.zustand, iso, i, { erledigt: an })); },
    });
    const eingabe = wachsfeld({ value: z.text, placeholder: ['Das wichtigste Ziel', 'Zweites Ziel', 'Drittes Ziel'][i], 'aria-label': `Ziel ${i + 1}`, maxlength: 90, enterkeyhint: i < 2 ? 'next' : 'done' });
    eingabe.addEventListener('input', () => {
      const text = eingabe.value;
      s.sperre(text.trim() ? null : 'Schreib erst dein Ziel auf');
      app.setze(setzeZiel(app.zustand, iso, i, text.trim() ? { text } : { text: '', erledigt: false }), { still: true });
      if (!text.trim()) { s.setze(false); zeile.classList.remove('fertig'); }
      frische();
    });
    eingabe.addEventListener('blur', () => geaendert(autoAbhakenZieleBlock(app.zustand, iso, bloecke)));
    eingabe.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const naechste = [...liste.querySelectorAll('.feld')][i + 1];
      if (naechste) naechste.focus(); else eingabe.blur();
    });
    const zeile = el('div', { class: `zeile ${z.erledigt ? 'fertig' : ''}` }, [el('span', { class: 'nummer', text: String(i + 1), 'aria-hidden': 'true' }), eingabe, s]);
    return zeile;
  }));
  frische();
  beiAenderung.push(frische);
  return abschnitt(istHeute ? 'Meine 3 Tagesziele' : '3 Tagesziele', liste,
    offen ? pille(`${offen} von gestern`, () => app.setze(uebernehmeOffeneZiele(app.zustand, gestern, iso).zustand), { symbol: 'runter' }) : stand);
}

// ---------------------------------------------------------------------------
// Der Plan: Morgenroutine, Vormittag, Nachmittag, Abend und Aufgaben zum Aufklappen
// ---------------------------------------------------------------------------

function plan(ctx) {
  const { app, iso, istHeute, bloecke, beiAenderung, beiSekunde, geaendert } = ctx;
  const teile = teileDesTages(bloecke);
  const zeilen = [];

  // Aufgeklappt ist, was gerade dran ist, und die Morgenroutine, solange sie nicht fertig
  // ist. Die eigene Wahl gilt, bis der Tag wechselt.
  if (app.planOffen?.iso !== iso) {
    const minute = minutenImLogischenTag(app.jetzt());
    const dran = istHeute ? teile.find((t) => t.bloecke.some((b) => blockEnde(b) > minute)) : teile[0];
    const routine = teile.find((t) => t.name === 'Morgenroutine' && t.bloecke.some((b) => b.abhakbar && !istErledigt(app.zustand, iso, b.id)));
    app.planOffen = { iso, teile: new Set([routine?.name, (dran ?? teile.at(-1))?.name]) };
  }

  const merkeKlapp = (name) => ({ offen: app.planOffen.teile.has(name), beiKlapp: (an) => { if (an) app.planOffen.teile.add(name); else app.planOffen.teile.delete(name); } });

  const baue = (b) => {
    const fertig = istErledigt(app.zustand, iso, b.id);
    const s = b.abhakbar ? schalter({ an: fertig, name: `${b.titel} erledigt`, beiWechsel: (an) => { markiere(zeile, an); geaendert(setzeErledigt(app.zustand, iso, b.id, an)); } }) : null;
    const mehr = el('span', { text: [`bis ${zuText(blockEnde(b))}`, b.notiz].filter(Boolean).join(', ') }); // nur beim laufenden Block zu sehen
    const zeile = el('div', {
      class: `zeile tippbar ${b.abhakbar ? '' : 'still'} ${fertig ? 'fertig' : ''}`, role: 'button', tabindex: '0', dataset: { block: b.id },
      onclick: () => blockBlatt(app, iso, b),
      onkeydown: (e) => { if (e.target === zeile && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); blockBlatt(app, iso, b); } },
    }, [
      el('span', { class: 'uhr', text: zuText(blockStart(b)) }), el('span', { class: 'strich' }), el('span', { class: 'zeile-text' }, [el('b', { text: b.titel }), mehr]), s,
    ]);
    zeilen.push({ b, zeile, s });
    return wischbar(zeile, () => loescheBlockMitFrage(app, iso, b));
  };

  const karten = teile.map((t) => {
    const abhakbar = t.bloecke.filter((b) => b.abhakbar);
    const teil = klappteil(t.name, t.bloecke.map(baue), merkeKlapp(t.name));
    teil.frische = () => { if (abhakbar.length) teil.stand(...vonText(abhakbar.filter((b) => istErledigt(app.zustand, iso, b.id)).length, abhakbar.length)); };
    return teil;
  });

  const frische = (jetzt = app.jetzt()) => {
    const minute = minutenImLogischenTag(jetzt);
    for (const { b, zeile, s } of zeilen) {
      const laeuft = istHeute && minute >= blockStart(b) && minute < blockEnde(b);
      zeile.classList.toggle('jetzt', laeuft);
      zeile.style.setProperty('--p', laeuft ? `${((minute - blockStart(b)) / (blockEnde(b) - blockStart(b))) * 100}%` : '0%');
      if (!s) continue;
      const an = istErledigt(app.zustand, iso, b.id);
      s.setze(an);
      if (zeile.classList.contains('fertig') !== an) markiere(zeile, an);
      s.sperre(darfAbhaken(app.zustand, iso, b, jetzt) ? null : istHeute ? `Geht ab ${zuText(blockStart(b))} Uhr` : 'Der Tag kommt erst noch');
    }
    for (const k of karten) k.frische();
  };
  frische();
  beiAenderung.push(() => frische());
  beiSekunde.push((jetzt, neueMinute) => { if (neueMinute) frische(jetzt); });

  const frei = imSchulfrei(app, iso);
  const trotzdem = Boolean(app.zustand.schultagTrotzdem?.[iso]);
  return abschnitt('Mein Plan', [
    bloecke.length ? null : el('div', { class: 'leer' }, [el('h2', { text: 'Noch nichts geplant' }), pille('Block hinzufügen', () => blockBlatt(app, iso, null), { symbol: 'plus', klasse: 'voll' })]),
    gruppe([...karten, zeigtHeute(app, 'aufgaben') ? aufgaben(ctx, merkeKlapp('Aufgaben')) : null], 'plan'),
    frei ? el('div', { class: 'mitte' }, [pille(trotzdem ? 'Schule ausblenden' : 'Schule einblenden', () => app.setze(frischeHeuteAuf(setzeSchultagTrotzdem(app.zustand, iso, !trotzdem), iso)))]) : null,
  ], el('span', { class: 'knoepfe' }, [rund('liste', 'Ganze Woche ändern', () => wochenplan(app)), rund('plus', 'Block hinzufügen', () => blockBlatt(app, iso, null))]));
}

// ---------------------------------------------------------------------------
// Eigene Aufgaben
// ---------------------------------------------------------------------------

function aufgaben({ app, iso, geaendert }, klapp) {
  const liste = el('div');
  const teil = klappteil('Aufgaben', [liste], klapp);
  const gestern = offeneVonGestern(app.zustand, iso).length;
  const vonGestern = gestern ? zeile({ symbol: 'runter', titel: `${gestern} von gestern übernehmen`, onclick: () => app.setze(uebernimmOffeneAufgaben(app.zustand, tagVerschieben(iso, -1), iso).zustand) }) : null;

  const zeichne = () => {
    const alle = aufgabenFuer(app.zustand, iso);
    if (alle.length) teil.stand(...vonText(alle.filter((a) => a.erledigt).length, alle.length)); else teil.stand(gestern ? `${gestern} von gestern` : 'Keine');
    liste.replaceChildren(...alle.map((a) => {
      const weg = () => { geaendert(loescheAufgabe(app.zustand, iso, a.id)); zeichne(); };
      const z = el('div', { class: `zeile ${a.erledigt ? 'fertig' : ''}` }, [
        el('button', { class: 'zeile-text', type: 'button', 'aria-label': `${a.text}, löschen`, onclick: () => frage(a.text, '', [{ text: 'Aufgabe löschen', klasse: 'gefahr', fn: weg }, { text: 'Behalten' }]) }, [el('b', { text: a.text })]),
        schalter({ an: a.erledigt, name: `${a.text} erledigt`, beiWechsel: (an) => { markiere(z, an); geaendert(schalteAufgabe(app.zustand, iso, a.id)); teil.stand(...vonText(aufgabenFuer(app.zustand, iso).filter((x) => x.erledigt).length, alle.length)); } }),
      ]);
      return wischbar(z, weg);
    }), ...[vonGestern, neueZeile].filter(Boolean));
  };
  const eingabe = feld({ placeholder: 'Neue Aufgabe', 'aria-label': 'Neue Aufgabe', maxlength: 120, enterkeyhint: 'done' });
  const anlegen = () => {
    const { zustand, fehler } = fuegeAufgabeHinzu(app.zustand, iso, eingabe.value);
    if (fehler) { eingabe.focus(); return; }
    eingabe.value = '';
    geaendert(zustand);
    zeichne();
    eingabe.focus();
  };
  eingabe.addEventListener('keydown', (e) => { if (e.key === 'Enter') anlegen(); });
  const neueZeile = el('div', { class: 'zeile' }, [eingabe, rund('plus', 'Aufgabe anlegen', anlegen)]);
  zeichne();
  return teil;
}
