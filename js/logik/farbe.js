// Eine Farbe fuer die ganze App. Aus einem einzigen Farbton (0-359) entstehen
// hier alle Toene: Held-Karte, Knoepfe, Diagramme, Schrift. Gerechnet wird in
// OKLCH, weil dort gleiche Helligkeit auch gleich hell aussieht.

/** Die fertigen Farben. l = Helligkeit der grossen Farbflaeche, kraft = wie satt. Die ersten zwoelf stehen vorne. */
export const FARBEN = [
  { id: 'nacht', name: 'Nachtblau', h: 262, l: 0.39, kraft: 0.8 },
  { id: 'blau', name: 'Blau', h: 260, l: 0.55 },
  { id: 'cyan', name: 'Himmelblau', h: 232 },
  { id: 'tuerkis', name: 'Türkis', h: 186 },
  { id: 'gruen', name: 'Grün', h: 150 },
  { id: 'limette', name: 'Limette', h: 124 },
  { id: 'gelb', name: 'Gelb', h: 92 },
  { id: 'orange', name: 'Orange', h: 52 },
  { id: 'rot', name: 'Rot', h: 26 },
  { id: 'pink', name: 'Pink', h: 356 },
  { id: 'lila', name: 'Lila', h: 298 },
  { id: 'graphit', name: 'Graphit', h: 264, l: 0.34, grau: true },

  { id: 'koenig', name: 'Königsblau', h: 264, l: 0.46 },
  { id: 'eis', name: 'Eisblau', h: 218, l: 0.86, kraft: 0.55 },
  { id: 'stahl', name: 'Stahlblau', h: 245, l: 0.5, kraft: 0.5 },
  { id: 'petrol', name: 'Petrol', h: 205, l: 0.42, kraft: 0.9 },
  { id: 'mint', name: 'Mint', h: 165, l: 0.87, kraft: 0.5 },
  { id: 'smaragd', name: 'Smaragd', h: 160, l: 0.52 },
  { id: 'wald', name: 'Waldgrün', h: 148, l: 0.37, kraft: 0.8 },
  { id: 'oliv', name: 'Oliv', h: 115, l: 0.48, kraft: 0.7 },
  { id: 'gold', name: 'Gold', h: 82, l: 0.75, kraft: 0.85 },
  { id: 'pfirsich', name: 'Pfirsich', h: 52, l: 0.82, kraft: 0.62 },
  { id: 'braun', name: 'Schokolade', h: 52, l: 0.37, kraft: 0.7 },
  { id: 'koralle', name: 'Koralle', h: 28, l: 0.69, kraft: 0.9 },
  { id: 'wein', name: 'Weinrot', h: 16, l: 0.36, kraft: 0.9 },
  { id: 'rosa', name: 'Rosa', h: 355, l: 0.82, kraft: 0.6 },
  { id: 'beere', name: 'Beere', h: 345, l: 0.42, kraft: 0.9 },
  { id: 'magenta', name: 'Magenta', h: 328, l: 0.6 },
  { id: 'flieder', name: 'Flieder', h: 312, l: 0.76, kraft: 0.6 },
  { id: 'lavendel', name: 'Lavendel', h: 290, l: 0.74, kraft: 0.6 },
  { id: 'indigo', name: 'Indigo', h: 280, l: 0.4, kraft: 0.9 },
  { id: 'aubergine', name: 'Aubergine', h: 325, l: 0.34, kraft: 0.7 },
  { id: 'schiefer', name: 'Schiefer', h: 250, l: 0.42, kraft: 0.25 },
  { id: 'sand', name: 'Sand', h: 80, l: 0.84, kraft: 0.35 },
  { id: 'silber', name: 'Silber', h: 264, l: 0.8, grau: true },
  { id: 'schwarz', name: 'Schwarz', h: 264, l: 0.26, grau: true },
];

/** Alle 36 als Faecher: sechs Reihen, jede eine Farbfamilie. */
export const FAECHER = [
  'nacht', 'koenig', 'blau', 'cyan', 'eis', 'stahl',
  'petrol', 'tuerkis', 'mint', 'smaragd', 'gruen', 'wald',
  'oliv', 'limette', 'gelb', 'gold', 'orange', 'pfirsich',
  'braun', 'koralle', 'rot', 'wein', 'rosa', 'pink',
  'beere', 'magenta', 'flieder', 'lavendel', 'lila', 'indigo',
  'aubergine', 'schiefer', 'sand', 'silber', 'graphit', 'schwarz',
];

const begrenze = (x) => Math.min(1, Math.max(0, x));

/** OKLCH -> lineares sRGB (kann ausserhalb von 0..1 liegen). */
function linear(l, c, h) {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.7076147010 * S,
  ];
}

/** Die kraeftigste Farbe, die ein Bildschirm bei diesem Ton noch zeigen kann. */
export function maxBuntheit(l, h) {
  let [unten, oben] = [0, 0.4];
  for (let i = 0; i < 22; i += 1) {
    const c = (unten + oben) / 2;
    if (linear(l, c, h).every((x) => x >= -0.0005 && x <= 1.0005)) unten = c; else oben = c;
  }
  return unten;
}

/** kraft 0..1: wie viel der moeglichen Buntheit genutzt wird. */
export function hex(l, kraft, h) {
  return `#${linear(l, maxBuntheit(l, h) * kraft, h).map((x) => {
    const v = begrenze(x);
    const s = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.round(begrenze(s) * 255).toString(16).padStart(2, '0');
  }).join('')}`;
}

function leuchtdichte(farbe) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(farbe.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Kontrast nach WCAG, 1 bis 21. Fuer Text sollen es mindestens 4,5 sein. */
export function kontrast(a, b) {
  const [hell, dunkel] = [leuchtdichte(a), leuchtdichte(b)].sort((x, y) => y - x);
  return (hell + 0.05) / (dunkel + 0.05);
}

// Gelb wirkt nur hell, Blau nur dunkel satt - deshalb hat jeder Ton seine eigene Helligkeit.
const HELLIGKEIT = [[0, 0.57], [28, 0.58], [48, 0.74], [92, 0.86], [126, 0.85], [150, 0.76], [190, 0.78], [226, 0.74], [246, 0.6], [264, 0.53], [300, 0.52], [335, 0.56], [360, 0.57]];

export function tonHelligkeit(h) {
  const i = HELLIGKEIT.findIndex(([grad]) => grad >= h);
  if (i <= 0) return HELLIGKEIT[0][1];
  const [[h0, l0], [h1, l1]] = [HELLIGKEIT[i - 1], HELLIGKEIT[i]];
  return l0 + ((l1 - l0) * (h - h0)) / (h1 - h0);
}

const WEISS = '#ffffff';
const DUNKEL = '#05060a';
const lesbar = (flaeche) => (kontrast(WEISS, flaeche) >= 4.5 ? WEISS : DUNKEL);

/**
 * Loest eine Wahl in Farbton, Kraft und Helligkeit auf.
 * @param {{id?:string, h?:number, k?:number, l?:number}} wahl  fertige Farbe (id) oder gemischt (h, dazu k und l)
 * @returns {{h:number, k:number, l:number}}
 */
export function mischung(wahl) {
  const frei = Number.isFinite(wahl?.h);
  const f = FARBEN.find((x) => x.id === wahl?.id) ?? (frei ? null : FARBEN[0]);
  const h = f?.h ?? ((wahl.h % 360) + 360) % 360;
  if (f) return { h, k: f.grau ? 0 : f.kraft ?? 1, l: f.l ?? tonHelligkeit(h) };
  return { h, k: Number.isFinite(wahl.k) ? begrenze(wahl.k) : 1, l: Number.isFinite(wahl.l) ? Math.min(0.88, Math.max(0.26, wahl.l)) : tonHelligkeit(h) };
}

/** Alle CSS-Variablen zu einer Wahl (siehe mischung). */
export function farbstil(wahl) {
  const { h, k: bunt, l } = mischung(wahl);
  const grau = bunt < 0.06;
  const zart = bunt < 0.65 ? bunt : 1; // blasse Farben faerben auch Schrift und Hintergrund nur zart

  const a1 = hex(l, bunt * 0.92, h);
  const auf = lesbar(a1);
  // Das dunkle Ende des Verlaufs: so tief wie moeglich, aber die Schrift bleibt lesbar.
  let tief = auf === WEISS ? Math.max(0.2, l - 0.17) : l - 0.12;
  while (kontrast(auf, hex(tief, bunt * 0.9, h)) < 4.5) tief += 0.01;

  const fest = grau ? hex(0.93, 0, h) : hex(Math.max(l, 0.52), bunt * 0.95, h);
  return {
    '--h': String(h),
    '--t': grau ? '0.12' : String(Math.round(Math.min(1, zart + 0.2) * 100) / 100),
    '--a1': a1,
    '--a2': hex(tief, bunt * 0.9, h),
    '--auf': auf,
    '--fest-d': fest,
    '--auf-fest-d': lesbar(fest),
    '--ton-d': grau ? hex(0.9, 0, h) : hex(Math.max(0.78, l), 0.92 * zart, h),
    '--ton-l': grau ? hex(0.3, 0, h) : hex(0.47, 0.92 * zart, h),
  };
}

export const alsText = (stil) => Object.entries(stil).map(([k, w]) => `${k}:${w}`).join(';');
