// Alle Symbole als Inline-SVG, im Stil der iOS-Symbole gezeichnet:
// 24er-Raster, runde Enden, gleiche Strichstaerke.

const P = {
  bogen: '<path d="M3 17a9 9 0 0 1 18 0"/><circle cx="12" cy="8" r="2.9" fill="currentColor" stroke="none"/><path d="M2 20.5h20"/>',
  heute: '<rect class="f" x="3.500" y="3.500" width="7.500" height="9" rx="2.400"/><rect class="f" x="13.800" y="3.500" width="6.700" height="5.500" rx="2.200"/><rect class="f" x="3.500" y="15.300" width="7.500" height="5.200" rx="2.200"/><rect class="f" x="13.800" y="11.800" width="6.700" height="8.700" rx="2.400"/>',
  kalender: '<rect class="f" x="3" y="4.5" width="18" height="16.5" rx="4"/><path d="M3 10h18M8 2.5v4M16 2.5v4"/>',
  ziel: '<circle class="f" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
  hantel: '<path d="M7.85 9.1 6.7 5.600A2.100 2.100 0 0 1 8.700 2.900h6.600a2.100 2.100 0 0 1 2 2.700L16.150 9.100"/><path class="f" d="M9.200 20.900a6.900 6.900 0 1 1 5.600 0z"/>',
  timer: '<circle class="f" cx="12" cy="13.5" r="8"/><path class="zeiger" d="M12 13.5V9"/><path d="M9.5 2.5h5M18.6 6.4l1.3-1.3"/>',
  zahnrad: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  kreuz: '<path d="M6 6l12 12M18 6L6 18"/>',
  frage: '<path d="M8.800 9a3.300 3.300 0 1 1 4.900 2.900c-1.100.6-1.700 1.300-1.700 2.600"/><path d="M12 18h.01"/>',
  haken: '<path d="M5 12.8l4.6 4.6L19.2 7"/>',
  pfeil: '<path d="M9 5l7 7-7 7"/>',
  links: '<path d="M15 5l-7 7 7 7"/>',
  rechts: '<path d="M9 5l7 7-7 7"/>',
  schloss: '<rect x="5" y="10.5" width="14" height="10" rx="3" fill="currentColor" stroke="none"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5" stroke-width="2.4"/>',
  flamme: '<path d="M12 21.5c-4 0-7-2.8-7-6.7 0-2.6 1.4-4.3 2.8-5.9.4 1.3 1 2.1 1.9 2.6C9.400 7.600 10.600 4.600 13.600 2.500c.1 3 1.500 4.500 3 6.300 1.300 1.500 2.400 3.300 2.400 6 0 3.900-3 6.700-7 6.700z" fill="currentColor" stroke="none"/>',
  glocke: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.500l1.500 2h-15z"/><path d="M10 21.200h4"/>',
  glockeaus: '<path d="M8 6.600A6 6 0 0 1 18 11v4.500M6 10.500v6l-1.500 2H17M10 21.200h4M3.500 3.500l17 17"/>',
  geschenk: '<rect x="4" y="11" width="16" height="10" rx="2.500"/><path d="M3 7.500h18V11H3zM12 7.500V21M12 7.500c-1-3.500-5.500-5-5.500-2S10 7.500 12 7.500zM12 7.500c1-3.500 5.500-5 5.500-2S14 7.500 12 7.500z"/>',
  buch: '<path d="M12 6.500C10 4.800 7 4.300 3.500 4.500v14c3.500-.2 6.500.3 8.500 2 2-1.700 5-2.200 8.500-2v-14C17 4.300 14 4.800 12 6.500zM12 6.500v14"/>',
  stern: '<path d="M12 3l2.700 5.700 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8z"/>',
  punkt: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
  pokal: '<path d="M7 3.500h10V10a5 5 0 0 1-10 0zM7 5.500H3.500c0 3.500 1.500 5 3.700 5.300M17 5.500h3.500c0 3.500-1.500 5-3.700 5.300M12 15v3M8 21h8M9.500 21c0-2 1-3 2.500-3s2.500 1 2.500 3"/>',
  koffer: '<rect x="3" y="7.500" width="18" height="13" rx="3.500"/><path d="M8.500 7.500V5.500a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v2M8 7.500v13M16 7.500v13"/>',
  flagge: '<path d="M5 21.500V3.500c4-2 8 2 14 0V14c-6 2-10-2-14 0"/>',
  sonne: '<circle cx="12" cy="12" r="4.200"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400"/>',
  mond: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z"/>',
  ton: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>',
  hoch: '<path d="M12 15.500V3.500M7.500 7.500L12 3l4.500 4.500M5 12.500V18a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-5.500"/>',
  runter: '<path d="M12 3v12M7.500 11l4.500 4.500L16.500 11M5 13.500V18a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-4.500"/>',
  korb: '<path d="M4 6.500h16M9 6.500V4.500a1.500 1.500 0 0 1 1.500-1.500h3A1.500 1.500 0 0 1 15 4.500v2M6 6.500l1 12a2.500 2.500 0 0 0 2.500 2.300h5a2.500 2.500 0 0 0 2.500-2.300l1-12"/>',
  laufen: '<circle cx="14.500" cy="4.300" r="2"/><path d="M5 10.500l4-3 4 1.500-2.500 5 4 2.500v5M10.500 14L8.500 18l-5 1M13 9l2.500 3.500 4-.5"/>',
  handy: '<rect x="6.500" y="2.500" width="11" height="19" rx="3"/><path d="M10.500 18.500h3"/>',
  tanne: '<path d="M12 2.800l4.200 5.200h-2.300l3.900 5h-2.500l3.700 5H5l3.700-5H6.200l3.900-5H7.800zM12 18v3.200"/>',
  ei: '<path d="M12 2.800c3.600 0 6.500 5.300 6.500 10a6.500 6.500 0 0 1-13 0c0-4.700 2.900-10 6.500-10z"/><path d="M5.700 11.200l2.500 2 2.500-2 2.600 2 2.500-2 2.500 2"/>',
  blume: '<path d="M12 11.500c-3 0-5-2.200-5-5V3.300l2.700 2.200L12 2.800l2.300 2.700L17 3.300v3.200c0 2.800-2 5-5 5zM12 11.500v9.700M12 19.500c0-3 1.900-5 5-5 0 3-1.900 5-5 5z"/>',
  blatt: '<path d="M6 18.200C2.800 11.500 8 3.800 20 4c.4 11.800-7 17.300-14 14.200z"/><path d="M3.800 20.800C6.300 16 9.700 12.300 14.500 9.500"/>',
  rucksack: '<path d="M5.800 10.500a6.200 6.200 0 0 1 12.400 0v7.700a3 3 0 0 1-3 3H8.800a3 3 0 0 1-3-3z"/><path d="M9.300 4.800V4.300a1.500 1.500 0 0 1 1.500-1.500h2.400a1.500 1.500 0 0 1 1.500 1.500v.5M9.800 9.500h4.400M8.900 21v-4.700a1.800 1.800 0 0 1 1.800-1.800h2.600a1.800 1.800 0 0 1 1.800 1.800V21"/>',
  mikro: '<rect x="8.800" y="2.800" width="6.400" height="11.400" rx="3.200"/><path d="M5.200 11.200a6.800 6.800 0 0 0 13.600 0M12 18v3.200"/>',
  wiederholen: '<path d="M4.500 11.500V10a4 4 0 0 1 4-4h10.500M16 3l3 3-3 3M19.500 12.500V14a4 4 0 0 1-4 4H5M8 21l-3-3 3-3"/>',
  rueckgaengig: '<path d="M8.500 4.500L4 9l4.500 4.500"/><path d="M4.500 9H14a5.500 5.500 0 0 1 0 11h-3.500"/>',
  senden: '<path d="M12 20V4.500M5.500 11L12 4.500 18.500 11"/>',
  essen: '<path d="M4.5 3v4.5a2.600 2.600 0 0 0 5.200 0V3M7.100 3v18M17.500 21v-7.500M17.500 13.500c-2.200 0-3.300-1.500-3.300-4 0-3.500 1.300-5.800 3.300-6.500z"/>',
  weg: '<rect x="5" y="3.500" width="14" height="14.500" rx="3.200"/><path d="M5 11.500h14M8.500 18v2.500M15.500 18v2.500M8.500 14.800h.01M15.500 14.800h.01"/>',
  gruppe: '<circle cx="9" cy="8" r="3.300"/><path d="M3 19.500c0-3.400 2.500-5.300 6-5.300s6 1.900 6 5.300M15.800 4.900a3.300 3.300 0 0 1 0 6.200M17.800 14.600c2 .7 3.200 2.400 3.200 4.900"/>',
  farbe: '<path d="M12 3c3.700 4 6.300 7.100 6.300 10.700a6.300 6.300 0 0 1-12.600 0C5.700 10.100 8.300 7 12 3z"/>',
  liste: '<path d="M9 6.500h11M9 12h11M9 17.500h11"/><circle cx="4.500" cy="6.500" r="1.300" fill="currentColor" stroke="none"/><circle cx="4.500" cy="12" r="1.300" fill="currentColor" stroke="none"/><circle cx="4.500" cy="17.500" r="1.300" fill="currentColor" stroke="none"/>',
};

/** Baut ein Symbol. Der Inhalt stammt nur aus der Tabelle oben, nie von Eingaben. */
export function icon(name, groesse = 22, strich = 1.9) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const werte = { viewBox: '0 0 24 24', width: groesse, height: groesse, fill: 'none', stroke: 'currentColor', 'stroke-width': strich, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' };
  for (const [k, w] of Object.entries(werte)) svg.setAttribute(k, w);
  svg.dataset.n = name; // daran erkennt klaenge.js, was ein Knopf tut
  svg.innerHTML = P[name] ?? '';
  return svg;
}
