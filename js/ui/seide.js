// Die Kopfkarte lebt: Seide in der gewaehlten Farbe, live im Grafikchip gerechnet.
// Sie fliesst langsam, gibt unter dem Finger nach und schlaegt Wellen, wenn man
// tippt oder eine Lichtkugel (zauber.js) einschlaegt.
// Es gibt nur EINE Leinwand. Sie wandert bei jedem Zeichnen in die neue Karte.
// Ohne WebGL2 oder bei "Bewegung reduzieren" bleibt der ruhige Verlauf aus dem CSS.

import { el, amHandy, wenigerBewegung } from './dom.js';

const ECKEN = `#version 300 es
void main(){ vec2 v = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(v*2.-1., 0., 1.); }`;

const STOFF = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 px;
uniform float zeit, dunkel;      // dunkel = 1: helle Farbe mit dunkler Schrift
uniform vec3 hell, tief, finger; // finger: x, y, Druck
uniform vec4 wellen[6];          // x, y, Startzeit, Staerke

float falten(vec2 p){
  float t = zeit*.17;
  vec2 q = p + .42*vec2(sin(p.y*1.7 + t*1.3), cos(p.x*1.3 - t));
  q += .20*vec2(sin(q.y*2.9 - t*1.7 + 1.), cos(q.x*2.5 + t*1.2));
  float f = sin(q.x*1.5 + q.y*2.4 + t);
  f += .42*sin(q.x*3.3 - q.y*1.7 - t*1.4 + f*1.3);
  f += .12*sin(q.y*6.5 + q.x*3.6 + f*2.4);
  return f*.5;
}
float hoehe(vec2 p){
  float h = falten(p);
  for(int i=0;i<6;i++){
    vec4 w = wellen[i];
    float alter = zeit - w.z;
    if(w.w <= 0. || alter > 2.6) continue;
    float r = distance(p, w.xy) - alter*1.25;
    h += w.w*.15*sin(r*21.)*exp(-r*r*26.)*exp(-alter*1.5);
  }
  vec2 d = p - finger.xy;
  return h - finger.z*.42*exp(-dot(d,d)*7.);
}
void main(){
  vec2 uv = gl_FragCoord.xy/px;
  vec2 p = gl_FragCoord.xy/px.x*2.2;
  const float e = .014;
  float h = hoehe(p);
  vec3 n = normalize(vec3(h - hoehe(p+vec2(e,0.)), h - hoehe(p+vec2(0.,e)), e*1.15));
  vec3 licht = normalize(vec3(-.45 + finger.z*(finger.x-1.1)*.5, .72, .62));
  float an = dot(n, licht);
  vec3 grund = mix(tief*mix(.5, 1., dunkel), hell, smoothstep(-.35, .98, an)*.86 + .14*uv.y);
  // Glanz: rechts und oben kraeftig, unter der Schrift zart, damit sie lesbar bleibt
  float wo = mix(.16, 1., smoothstep(.30, 1., uv.x*.75 + uv.y*.35));
  float spitze = pow(max(dot(n, normalize(licht + vec3(0.,0.,1.))), 0.), 46.);
  float kante = pow(1. - max(n.z, 0.), 3.);
  vec3 f = grund + (vec3(1.)*.30 + hell*.5)*spitze*wo + hell*kante*.35*wo;
  float korn = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453) - .5;
  o = vec4(clamp(f + korn*.012, 0., 1.), 1.);
}`;

let c = null; let gl = null; let u = null; let karte = null;
let kaputt = false; let sichtbar = true; let laeuft = false; let tempo = 1; let guete = 0.75; let langsam = 0;
let zeit = 0; let vorher = 0; let letzteSpur = 0; let letzteWelle = -9; let steht = 0;
const finger = [1.1, 0.8, 0]; let druck = 0;
const wellen = new Float32Array(24); let naechste = 0;
const farbe = { hell: null, tief: null, dunkel: 0 }; let ziel = null;

function baue() {
  c = el('canvas', { class: 'seide', 'aria-hidden': 'true' });
  gl = c.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) { kaputt = true; c = null; return false; }
  const teil = (art, text) => { const s = gl.createShader(art); gl.shaderSource(s, text); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, teil(gl.VERTEX_SHADER, ECKEN));
  gl.attachShader(prog, teil(gl.FRAGMENT_SHADER, STOFF));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('Seide:', gl.getProgramInfoLog(prog)); kaputt = true; c = null; return false; }
  gl.useProgram(prog);
  u = Object.fromEntries(['px', 'zeit', 'dunkel', 'hell', 'tief', 'finger', 'wellen'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  // Das iPhone nimmt Apps im Hintergrund manchmal den Grafikchip weg: dann neu anfangen.
  c.addEventListener('webglcontextlost', () => { const k = karte; c?.remove(); c = null; karte = null; k?.classList.remove('lebt'); setTimeout(() => { if (k?.isConnected && !document.hidden) bespanne(k); }, 400); });
  new ResizeObserver(() => { if (miss()) male(); }).observe(c);
  new IntersectionObserver((e) => { sichtbar = e.at(-1).isIntersecting; los(); }).observe(c);
  return true;
}

function miss() {
  if (!c?.clientWidth) return false;
  const f = Math.min(2, devicePixelRatio || 1) * guete;
  const [b, h] = [Math.round(c.clientWidth * f), Math.round(c.clientHeight * f)];
  if (c.width !== b || c.height !== h) { c.width = b; c.height = h; gl.viewport(0, 0, b, h); }
  return true;
}

function male() {
  if (!farbe.hell) return;
  gl.uniform2f(u.px, c.width, c.height);
  gl.uniform1f(u.zeit, zeit);
  gl.uniform1f(u.dunkel, farbe.dunkel);
  gl.uniform3fv(u.hell, farbe.hell);
  gl.uniform3fv(u.tief, farbe.tief);
  gl.uniform3fv(u.finger, finger);
  gl.uniform4fv(u.wellen, wellen);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function bild(jetzt) {
  laeuft = false;
  if (!c?.isConnected || !sichtbar || document.hidden) return;
  los();
  // 120-Hz-Bildschirme: jedes zweite Bild reicht. Am Handy fliesst sie von allein mit 30 Bildern: Das sieht
  // bei dem langsamen Tempo gleich aus und laesst dem Rest der App Luft. Unter dem Finger geht es volle Fahrt.
  const gemach = amHandy && !druck && finger[2] < 0.02 && zeit - letzteWelle > 2.6;
  if (jetzt - vorher < (gemach ? 30 : 12) || jetzt < steht) return;
  const wandert = ziel && farbe.hell.some((w, i) => Math.abs(w - ziel.hell[i]) > 0.004);
  // Unter einem offenen Blatt sieht man sie nur verschwommen: stehen lassen, dann gleitet das Blatt sauber.
  if (!wandert && document.body.classList.contains('fest')) { vorher = jetzt; return; }
  const dt = Math.min(0.05, (jetzt - vorher) / 1000); vorher = jetzt;
  zeit += dt * tempo;
  // Kommt das Handy nicht mit, wird die Seide etwas groeber gerechnet. Das sieht man kaum, Ruckeln schon.
  langsam = Math.max(0, langsam + (dt > (gemach ? 0.045 : 0.021) ? 1 : -0.5));
  if (langsam > 40 && guete > 0.5) { guete = 0.5; langsam = 0; miss(); }
  finger[2] += (druck - finger[2]) * Math.min(1, dt * 9);
  if (wandert) for (const n of ['hell', 'tief']) farbe[n] = farbe[n].map((w, i) => w + (ziel[n][i] - w) * Math.min(1, dt * 7));
  male();
}
function los() { if (!laeuft && c?.isConnected && sichtbar && !document.hidden) { laeuft = true; requestAnimationFrame(bild); } }

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/** Haelt die Seide kurz an, waehrend sich die ganze Seite bewegt. */
export function ruhe(ms) { steht = performance.now() + ms; }

/** Wie schnell die Seide fliesst: 1 = normal. */
export function setzeTempo(t) { tempo = t; }

/** Neue Farbe der App: die Seide faerbt sich weich um. */
export function faerbe(stil) {
  ziel = { hell: rgb(stil['--a1']), tief: rgb(stil['--a2']) };
  farbe.dunkel = stil['--auf'] === '#ffffff' ? 0 : 1;
  if (!farbe.hell) { farbe.hell = ziel.hell; farbe.tief = ziel.tief; }
  los();
}

/** Spannt die Seide auf eine Karte (oder nimmt sie weg, wenn es keine gibt). */
export function bespanne(neu) {
  if (wenigerBewegung()) { karte?.classList.remove('lebt'); karte = null; c?.remove(); return; }
  if (kaputt || (!neu && !c)) return;
  if (!neu) { c.remove(); karte = null; return; }
  if (!c && !baue()) return;
  karte?.classList.remove('lebt');
  karte = neu;
  karte.prepend(c);
  karte.classList.add('lebt');
  sichtbar = true;
  if (miss()) male();
  los();
}

/** Laesst ein Standbild in der alten Karte zurueck, damit sie beim Wegfliegen nicht kahl wird. */
export function hinterlasse() {
  if (!c?.isConnected || !c.width || !farbe.hell) return;
  male(); // im selben Atemzug malen und abnehmen, sonst ist das Bild schon wieder weg
  const bild = el('canvas', { class: 'seide' });
  bild.width = c.width; bild.height = c.height;
  bild.getContext('2d').drawImage(c, 0, 0);
  c.replaceWith(bild);
  karte = null;
}

const ort = (x, y) => { const r = c.getBoundingClientRect(); return [((x - r.left) / r.width) * 2.2, ((r.bottom - y) / r.width) * 2.2]; };

/** Laesst an einer Stelle des Bildschirms eine Welle durch die Seide laufen. */
export function tropfe(x, y, staerke = 1) {
  if (!c?.isConnected) return;
  const [a, b] = ort(x, y);
  wellen.set([a, b, zeit, staerke], naechste * 4);
  naechste = (naechste + 1) % 6;
  letzteWelle = zeit;
  los();
}

export function starteSeide() {
  const trifft = (e) => karte?.isConnected && e.target.closest?.('.lebt') === karte;
  document.addEventListener('pointerdown', (e) => {
    if (!trifft(e)) return;
    [finger[0], finger[1]] = ort(e.clientX, e.clientY);
    druck = 1;
    tropfe(e.clientX, e.clientY, 1);
  }, { passive: true });
  document.addEventListener('pointermove', (e) => {
    if (!trifft(e)) { druck = 0; return; }
    const [x, y] = ort(e.clientX, e.clientY);
    finger[0] += (x - finger[0]) * 0.5; finger[1] += (y - finger[1]) * 0.5;
    druck = e.buttons ? 1 : 0.35;
    if (e.buttons && e.timeStamp - letzteSpur > 110) { letzteSpur = e.timeStamp; tropfe(e.clientX, e.clientY, 0.35); }
    los();
  }, { passive: true });
  for (const art of ['pointerup', 'pointercancel']) document.addEventListener(art, () => { druck = 0; }, { passive: true });
  document.addEventListener('visibilitychange', los);
}
