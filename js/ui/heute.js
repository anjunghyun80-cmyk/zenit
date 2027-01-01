// Die Heute-Seite: was gerade laeuft (held.js), Ferien und Schule (schulkarte.js), 3 Ziele, vier Kacheln, der Plan mit Aufgaben.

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
import { held } from './held.js';
import { schulkarte, spanne } from './schulkarte.js';
import { TERMIN_SYMBOLE } from './symbole.js';
import { merke, erinnere } from '../speicher.js';
import { teileDesTages, mitLuecken } from '../logik/plan.js';

import { blockStart, blockEnde, zuText, zuRohText, formatiereDatumLang, formatiereDauer, tagVerschieben, montagDerWoche, tageDazwischen, minutenImLogischenTag } from '../logik/zeit.js';
import { setzeErledigt, istErledigt, darfAbhaken, zieleFuer, setzeZiel, autoAbhakenZieleBlock, uebernehmeOffeneZiele, schonGefeiert, markiereGefeiert } from '../logik/zustand.js';
import { fuegeAufgabeHinzu, aufgabenFuer, schalteAufgabe, loescheAufgabe, offeneVonGestern, uebernimmOffeneAufgaben } from '../logik/aufgaben.js';
import { tagesBilanz, sollFeiern } from '../logik/tagesabschluss.js';
import { feiertageAm } from '../logik/feiertage.js';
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
      el('div', { class: 'spalte' }, [wenn('woche', streifen), held(ctx, (tag) => wechsleTag(app, tag)), wocheFehlt(app), schulkarte(ctx, { zeigt: (name) => zeigtHeute(app, name) }), wenn('hinweise', hinweise), wenn('ziele', tagesziele), kacheln(ctx, (name) => zeigtHeute(app, name))]),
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
// Hinweise: Feiertage und Geburtstage (die Ferien stehen in schulkarte.js)
// ---------------------------------------------------------------------------

/** Eine schmale Zeile pro Anlass: was es ist, rechts das Wichtigste dazu. */
function hinweise({ app, iso }) {
  const e = app.zustand.einstellungen;
  const anlass = (symbol, titel, wert) => el('div', { class: 'zeile' }, [icon(symbol, 20, 2.1), el('span', { class: 'zeile-text' }, [el('b', { text: titel })]), el('span', { class: 'wert', text: wert })]);
  // Feiern beide Laender dasselbe (Neujahr), reicht eine Zeile.
  const feste = new Map();
  for (const f of feiertageAm(iso, { de: e.feiertageDE, kr: e.feiertageKR })) feste.set(f.name, [...(feste.get(f.name) ?? []), landName(f)].filter(Boolean));
  const alle = [
    ...termineAm(app.zustand, iso).map((t) => anlass(TERMIN_SYMBOLE[t.art], t.titel, t.uhrzeit ? `${t.uhrzeit} Uhr` : t.alter ? `wird ${t.alter}` : '')),
    ...[...feste].map(([name, laender]) => anlass('stern', name, laender.join(' und '))),
  ];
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
  const teile = teileDesTages(mitLuecken(bloecke)); // ohne Loecher: Auch freie Zeit steht mit von und bis da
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

  const zeitfeld = (b) => el('span', { class: 'uhr' }, [el('b', { text: zuText(blockStart(b)) }), el('span', { text: zuText(blockEnde(b)) })]);

  /** Freie Zeit: antippen legt dort einen Block an. */
  const baueFrei = (b) => {
    const [von, bis] = [Math.max(blockStart(b), istHeute ? Math.min(Math.ceil(minutenImLogischenTag(app.jetzt()) / 15) * 15, blockEnde(b) - 10) : 0), blockEnde(b)];
    const mehr = el('span', { text: formatiereDauer(blockEnde(b) - blockStart(b)) });
    const zeile = el('button', { class: 'zeile still freizeit', type: 'button', dataset: { block: b.id }, 'aria-label': `Frei von ${spanne(b)}, Block hinzufügen`, onclick: () => blockBlatt(app, iso, null, { zeiten: { start: zuRohText(von), ende: zuRohText(Math.min(bis, von + 60)) } }) },
      [zeitfeld(b), el('span', { class: 'strich' }), el('span', { class: 'zeile-text' }, [el('b', { text: 'Frei' }), mehr]), icon('plus', 20, 2.1)]);
    zeilen.push({ b, zeile, mehr, s: null });
    return zeile;
  };

  const baue = (b) => {
    if (b.luecke) return baueFrei(b);
    const fertig = istErledigt(app.zustand, iso, b.id);
    const s = b.abhakbar ? schalter({ an: fertig, name: `${b.titel} erledigt`, beiWechsel: (an) => { markiere(zeile, an); geaendert(setzeErledigt(app.zustand, iso, b.id, an)); } }) : null;
    const mehr = el('span'); // nur beim laufenden Block zu sehen: wie lange noch
    const zeile = el('div', {
      class: `zeile tippbar ${b.abhakbar ? '' : 'still'} ${fertig ? 'fertig' : ''}`, role: 'button', tabindex: '0', dataset: { block: b.id },
      onclick: () => blockBlatt(app, iso, b),
      onkeydown: (e) => { if (e.target === zeile && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); blockBlatt(app, iso, b); } },
    }, [
      zeitfeld(b), el('span', { class: 'strich' }), el('span', { class: 'zeile-text' }, [el('b', { text: b.titel }), mehr]), s,
    ]);
    zeilen.push({ b, zeile, mehr, s });
    return wischbar(zeile, () => loescheBlockMitFrage(app, iso, b));
  };

  const karten = teile.map((t) => {
    const abhakbar = t.bloecke.filter((b) => b.abhakbar);
    const teil = klappteil(t.name, t.bloecke.map(baue), { ...merkeKlapp(t.name), unter: `${zuText(blockStart(t.bloecke[0]))} – ${zuText(blockEnde(t.bloecke.at(-1)))}` });
    if (t.bloecke.every((b) => b.luecke)) teil.stand('Frei');
    teil.frische = () => { if (abhakbar.length) teil.stand(...vonText(abhakbar.filter((b) => istErledigt(app.zustand, iso, b.id)).length, abhakbar.length)); };
    return teil;
  });

  const frische = (jetzt = app.jetzt()) => {
    const minute = minutenImLogischenTag(jetzt);
    for (const { b, zeile, mehr, s } of zeilen) {
      const laeuft = istHeute && minute >= blockStart(b) && minute < blockEnde(b);
      zeile.classList.toggle('jetzt', laeuft);
      if (laeuft) mehr.textContent = [`noch ${formatiereDauer(blockEnde(b) - minute)}`, b.notiz].filter(Boolean).join(', ');
      else if (b.luecke) mehr.textContent = formatiereDauer(blockEnde(b) - blockStart(b));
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

  return abschnitt('Mein Plan', [
    bloecke.length ? null : el('div', { class: 'leer' }, [el('h2', { text: 'Noch nichts geplant' }), pille('Block hinzufügen', () => blockBlatt(app, iso, null), { symbol: 'plus', klasse: 'voll' })]),
    gruppe([...karten, zeigtHeute(app, 'aufgaben') ? aufgaben(ctx, merkeKlapp('Aufgaben')) : null], 'plan'),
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
