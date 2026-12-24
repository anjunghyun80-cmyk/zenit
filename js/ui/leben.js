// Alles, was sich beim Scrollen und Beruehren bewegt:
//  - Karten kippen beim Reinscrollen nach oben, Zahlen zaehlen hoch, Balken fuellen sich
//  - beim Seitenwechsel kommen sie aus der Richtung, in die man geht
//  - die Held-Karte klappt beim Rausscrollen weg, ihr Lichtschliff folgt dem Finger
//  - Ziffern drehen sich weiter wie in einem Zaehlwerk
//  - beim Abhaken springen Funken
//  - die Kopfzeile bleibt oben stehen, ihr Titel schrumpft
//  - die Tab-Leiste macht sich klein und laesst sich mit dem Finger durchfahren

import { el, id, amHandy, wenigerBewegung } from './dom.js';

// ---------------------------------------------------------------------------
// Zahlen, die hochzaehlen, und Ziffern, die weiterdrehen
// ---------------------------------------------------------------------------

const zaehler = new WeakMap();
/** Am Handy zaehlt erst los, wenn die Karte steht: Beides zugleich ruckelt. */
const WARTE = amHandy ? 300 : 0;
const DAUER = amHandy ? 800 : 1100;

/** Zeigt eine Zahl. Kommt ihre Karte ins Bild, zaehlt sie von 0 hoch. */
export function zahl(knoten, wert, format = (n) => String(Math.round(n))) {
  knoten.textContent = format(wert);
  knoten.dataset.zaehlt = '';
  zaehler.set(knoten, { wert, format });
  return knoten;
}

/** Laesst alles Zaehlbare einer Karte loslaufen: Zahlen zaehlen hoch, Ziffern rollen als Walzen ein. */
export function zaehleHoch(karte) {
  for (const k of [karte, ...karte.querySelectorAll('[data-rollt]')]) if (gerollt.has(k)) walze(k);
  for (const k of [karte, ...karte.querySelectorAll('[data-zaehlt]')]) {
    const z = zaehler.get(k);
    if (!z || !z.wert) continue;
    const start = performance.now() + WARTE;
    if (WARTE) k.textContent = z.format(0);
    const bild = (jetzt) => {
      if (jetzt < start) { requestAnimationFrame(bild); return; }
      const t = Math.min(1, (jetzt - start) / DAUER);
      const aktuell = zaehler.get(k); // kann sich unterdessen geaendert haben
      k.textContent = aktuell.format(aktuell.wert * (1 - (1 - t) ** 4));
      if (t < 1 && k.isConnected) requestAnimationFrame(bild); else k.textContent = aktuell.format(aktuell.wert);
    };
    requestAnimationFrame(bild);
  }
}

const gerollt = new WeakMap();

/** Setzt einen Text Ziffer fuer Ziffer. Nur was sich aendert, dreht sich weiter. */
export function rolle(knoten, text) {
  const alt = gerollt.get(knoten);
  if (alt === text) return;
  gerollt.set(knoten, text);
  knoten.dataset.rollt = '';
  knoten.setAttribute('aria-label', text);
  if (alt?.length !== text.length) {
    knoten.replaceChildren(...[...text].map((z) => el('span', { class: 'z', text: z, 'aria-hidden': 'true' })));
    return;
  }
  const ruhig = wenigerBewegung();
  [...knoten.children].forEach((s, i) => {
    if (alt[i] === text[i]) return;
    if (s.classList.contains('walzt')) { // rollt noch: nur das Ergebnis austauschen
      s.firstChild.data = text[i];
      s.lastChild.firstChild.textContent = text[i];
      return;
    }
    s.textContent = text[i];
    if (!ruhig) s.animate([{ transform: 'translateY(-20%)', opacity: 0.15 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(.32,.72,0,1)' });
  });
}

/** Jede Ziffer rollt wie an einem Spielautomaten ein und rastet nacheinander ein. */
function walze(knoten) {
  if (wenigerBewegung() || !CSS.supports('height', '1lh')) return;
  [...knoten.children].forEach((s, i) => {
    if (s.classList.contains('walzt') || !/^\d$/.test(s.textContent)) return;
    const ziffer = Number(s.textContent); const n = amHandy ? 6 + i * 2 : 10 + i * 3;
    const w = el('i', { class: 'walze' }, Array.from({ length: n }, (_, k) => el('b', { text: String((((ziffer - k) % 10) + 10) % 10) })));
    s.classList.add('walzt');
    s.append(w);
    const fertig = () => { w.remove(); s.classList.remove('walzt'); };
    w.animate([{ transform: `translateY(${(-100 * (n - 1)) / n}%)` }, { transform: 'none' }], { duration: amHandy ? 760 + i * 90 : 1000 + i * 150, easing: 'cubic-bezier(.1,.85,.2,1)' }).finished.then(fertig, fertig);
  });
}

// ---------------------------------------------------------------------------
// Reinkommen
// ---------------------------------------------------------------------------

let beobachter = null;

/** Von wo die Karten kommen. Beim Seitenwechsel drehen sie sich herein, beim Start aus der Tiefe. */
const HERKUNFT = amHandy ? {
  rechts: { '--vx': '54px', '--vy': '0px' },
  links: { '--vx': '-54px', '--vy': '0px' },
  tiefe: { '--vy': '34px', '--vs': '.86' },
} : {
  rechts: { '--vx': '150px', '--vy': '0px', '--vz': '-240px', '--vr': '0deg', '--vd': '48deg' },
  links: { '--vx': '-150px', '--vy': '0px', '--vz': '-240px', '--vr': '0deg', '--vd': '-48deg' },
  tiefe: { '--vy': '150px', '--vz': '-640px', '--vr': '-44deg' },
};

/**
 * Laesst alle Karten (.auf) einer Seite auftreten, sobald sie ins Bild kommen.
 * @param {{von?:'rechts'|'links'|'tiefe'|null, ohne?:string|null}} o  ohne: was stehen bleibt
 */
export function belebe(seite, { von = null, ohne = null } = {}) {
  beobachter?.disconnect();
  beobachter = null;
  if (wenigerBewegung() || !('IntersectionObserver' in window)) return;
  beobachter = new IntersectionObserver((eintraege, b) => {
    eintraege.filter((e) => e.isIntersecting).map((e) => e.target)
      .sort((a, c) => a.getBoundingClientRect().top - c.getBoundingClientRect().top)
      .forEach((k, i) => {
        b.unobserve(k);
        setTimeout(() => {
          k.classList.add('da');
          zaehleHoch(k);
          setTimeout(() => k.classList.remove('kommt', 'da'), 1900);
        }, i * (amHandy ? 34 : 55));
      });
  }, { rootMargin: '0px 60px -4% 60px' });
  lasseKommen(seite, von, ohne);
}

/** Dasselbe fuer Karten, die spaeter dazukommen (z. B. Ziele eines anderen Jahres). */
export function lasseKommen(bereich, von = null, ohne = null) {
  if (!beobachter) return;
  const werte = Object.entries(HERKUNFT[von] ?? {});
  for (const [k, w] of werte) bereich.style.setProperty(k, w);
  // Was erst spaeter ins Bild gescrollt wird, kommt wieder von unten.
  if (werte.length) setTimeout(() => { for (const [k] of werte) bereich.style.removeProperty(k); }, 800);
  for (const k of bereich.querySelectorAll('.auf')) {
    if (ohne && k.matches(ohne)) continue;
    k.classList.add('kommt');
    beobachter.observe(k);
  }
}

// ---------------------------------------------------------------------------
// Funken beim Abhaken
// ---------------------------------------------------------------------------

export function funken(ziel) {
  const r = ziel?.getBoundingClientRect();
  if (!r?.width || wenigerBewegung() || r.top < 0 || r.top > innerHeight) return;
  const wolke = el('div', { class: 'funken', 'aria-hidden': 'true', style: { left: `${r.right - 20}px`, top: `${r.top + r.height / 2}px` } },
    Array.from({ length: 12 }, (_, i) => el('i', { style: { '--w': `${i * 30 + (i % 2) * 9}deg`, '--r': `${30 + (i % 3) * 11}px` } })));
  document.body.append(wolke);
  setTimeout(() => wolke.remove(), 800);
}

// ---------------------------------------------------------------------------
// Scrollen
// ---------------------------------------------------------------------------

const abstandOben = (k) => { let y = 0; for (let n = k; n; n = n.offsetParent) y += n.offsetTop; return y; };

/** Ab hier klebt die Kopfzeile oben: der Titel wird klein, darunter laeuft der Inhalt weich aus. */
export const istUnten = () => window.scrollY > 20;

export function starteScrollen() {
  let wartet = false; let vorher = 0;
  // Nur schreiben, was sich aendert: sonst rechnet das Handy bei jedem Bild die ganze Karte neu.
  const setze = (k, name, wert) => { if (k.style.getPropertyValue(name) !== wert) k.style.setProperty(name, wert); };
  const bild = () => {
    wartet = false;
    // Erst alles messen, dann alles schreiben.
    const roh = window.scrollY;
    const y = Math.max(0, roh);
    const unten = y + innerHeight > document.documentElement.scrollHeight - 60;
    const ruhig = wenigerBewegung();
    const karten = ruhig ? [] : [...document.querySelectorAll('#inhalt .held')].map((k) => [k, (y - abstandOben(k) + 60) / k.offsetHeight]);

    document.querySelector('#inhalt .titelzeile')?.classList.toggle('klein', istUnten());
    const tabs = id('tabs');
    if (y < 50 || y < vorher - 5 || unten) tabs.classList.remove('klein');
    else if (y > vorher + 5) tabs.classList.add('klein');
    vorher = y;
    if (ruhig) return;
    setze(id('licht'), '--tiefe', Math.min(1, y / 700).toFixed(2));
    for (const [k, raus] of karten) {
      setze(k, '--raus', Math.min(1, Math.max(0, raus)).toFixed(amHandy ? 2 : 3));
      // Ueber den Anfang hinaus gezogen (iPhone): die Karte dehnt sich mit.
      setze(k, '--zug', (Math.min(140, Math.max(0, -roh)) / 1600).toFixed(4));
    }
  };
  window.addEventListener('scroll', () => { if (!wartet) { wartet = true; requestAnimationFrame(bild); } }, { passive: true });
}

// ---------------------------------------------------------------------------
// Neigen: die Karte kippt zum Finger, das Licht wandert mit
// ---------------------------------------------------------------------------

export function starteNeigen() {
  let karte = null;
  const RUHE = { '--rx': '0deg', '--ry': '0deg', '--gr': '1', '--strahl': '0deg' };
  const los = () => { for (const [k, w] of Object.entries(RUHE)) karte?.style.setProperty(k, w); karte = null; };
  const neige = (e, druck) => {
    const ziel = wenigerBewegung() ? null : e.target.closest?.('.neig') ?? null;
    if (ziel !== karte) los();
    if (!ziel) return;
    karte = ziel;
    const r = ziel.getBoundingClientRect();
    const [x, y] = [(e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5];
    ziel.style.setProperty('--rx', `${y * -8}deg`);
    ziel.style.setProperty('--ry', `${x * 8}deg`);
    ziel.style.setProperty('--strahl', `${x * 64}deg`);
    if (druck) ziel.style.setProperty('--gr', '.97');
  };
  document.addEventListener('pointerdown', (e) => neige(e, true), { passive: true });
  document.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) neige(e, e.buttons > 0); }, { passive: true });
  for (const art of ['pointerup', 'pointercancel']) document.addEventListener(art, los, { passive: true });
  document.documentElement.addEventListener('pointerleave', los);
}

// ---------------------------------------------------------------------------
// Tab-Leiste: Finger auflegen und durchfahren
// ---------------------------------------------------------------------------

/**
 * Die Auswahl klebt am Finger. Bewegt wird nur sie selbst, nicht die ganze Leiste.
 * @param {HTMLElement} leiste
 * @param {HTMLElement} wahl  die gleitende Flaeche, ihr Platz steht in --i
 * @param {number} anzahl
 * @param {{beiNah:(i:number)=>void, beiWahl:(i:number)=>void}} o
 */
export function macheGleitend(leiste, wahl, anzahl, { beiNah, beiWahl }) {
  let zug = null; let gezogen = -1000;
  const platz = (e) => {
    const { r } = zug;
    const anteil = r.width > r.height ? (e.clientX - r.left - 4) / (r.width - 8) : (e.clientY - r.top - 4) / (r.height - 8);
    return Math.min(anzahl - 1, Math.max(0, anteil * anzahl - 0.5));
  };
  leiste.addEventListener('pointerdown', (e) => {
    const r = leiste.getBoundingClientRect(); // einmal messen reicht, waehrend des Wischens steht die Leiste still
    const jetzt = Number(wahl.style.getPropertyValue('--i')) || 0;
    zug = { r, x: e.clientX, y: e.clientY, an: false, nah: Math.round(jetzt), versatz: 0, jetzt };
  });
  leiste.addEventListener('pointermove', (e) => {
    if (!zug) return;
    if (!zug.an) {
      if (Math.hypot(e.clientX - zug.x, e.clientY - zug.y) < 6) return;
      zug.an = true;
      leiste.setPointerCapture(e.pointerId);
      leiste.classList.add('zieht');
      // Startet der Finger auf der Auswahl, bleibt sie genau unter ihm. Sonst gleitet sie zu ihm.
      const unterschied = zug.jetzt - platz(e);
      zug.versatz = Math.abs(unterschied) < 0.6 ? unterschied : 0;
    }
    const i = Math.min(anzahl - 1, Math.max(0, platz(e) + zug.versatz));
    wahl.style.setProperty('--i', i.toFixed(3));
    if (Math.round(i) !== zug.nah) { zug.nah = Math.round(i); beiNah(zug.nah); }
  });
  const ende = (e) => {
    const war = zug; zug = null;
    if (!war?.an) return;
    gezogen = e.timeStamp;
    leiste.classList.remove('zieht');
    beiWahl(e.type === 'pointerup' ? war.nah : -1);
  };
  for (const art of ['pointerup', 'pointercancel']) leiste.addEventListener(art, ende);
  // Nach dem Wischen darf das Loslassen nicht auch noch als Antippen zaehlen.
  leiste.addEventListener('click', (e) => { if (e.timeStamp - gezogen < 400) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
}
