// Die 3D-Medaille fuer eine volle Woche (und die grossen Meilensteine).
// Eine Muenze aus Metall in der gewaehlten Farbe, live im Grafikchip gerechnet:
// Strahlen treffen auf eine Muenzform, die Praegung kommt aus einem gemalten
// Hoehenbild. Mit dem Finger drehbar.

import { el, wenigerBewegung } from './dom.js';
import { knopf } from './bausteine.js';
import { fanfare, klick } from './ton.js';
import { konfetti, feuerwerk } from './feier.js';
import { muenze } from './fortschritt.js';

const ECKEN = `#version 300 es
void main(){ vec2 v = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(v*2.-1., 0., 1.); }`;

const FLAECHE = `#version 300 es
precision highp float;
out vec4 o;
uniform float px, zeit, blitz;
uniform mat3 dreh;
uniform vec3 farbe;
uniform sampler2D bild;
const float R = 1., D = .085, K = .032;

float form(vec3 p){
  vec2 d = vec2(length(p.xy) - (R-K), abs(p.z) - (D-K));
  return min(max(d.x,d.y),0.) + length(max(d,0.)) - K;
}
// Hoehe der Praegung. Linke Bildhaelfte = Vorderseite, rechte = Rueckseite.
float hoehe(vec2 p, float seite){
  vec2 u = vec2(seite > 0. ? p.x : -p.x, -p.y)*.5 + .5;
  return textureLod(bild, vec2(u.x*.5 + (seite > 0. ? 0. : .5), u.y), 1.2).r;
}
// Das Studio, das sich im Metall spiegelt.
vec3 raum(vec3 r){
  vec3 f = mix(vec3(.05), vec3(.34), smoothstep(-1., 1., r.y));
  f += 1.9*smoothstep(.52, .80, dot(r, normalize(vec3(-.55,.75,.55))));
  f += .95*smoothstep(.78, .92, dot(r, normalize(vec3(.92,.05,.45))));
  f += .50*smoothstep(.10,.0, abs(r.x*.8 + r.y*.5 - .22));
  f += farbe*.55*smoothstep(.1, 1., -r.y);
  float s = r.x*.75 + r.y*.55 + 1.9 - blitz*3.8;      // Lichtstreifen, der einmal drueberlaeuft
  f += vec3(1.7)*exp(-s*s*46.);
  return f;
}
vec3 schatte(vec3 p){
  vec3 n; float seite = sign(p.z); float h = 1.;
  float rand = length(p.xy);
  if(abs(p.z) > D - K*.35 && rand < R - K*.6){
    float e = .0046;
    vec2 g = vec2(hoehe(p.xy+vec2(e,0.),seite) - hoehe(p.xy-vec2(e,0.),seite), hoehe(p.xy+vec2(0.,e),seite) - hoehe(p.xy-vec2(0.,e),seite)) / (2.*e);
    h = hoehe(p.xy, seite);
    n = normalize(vec3(-g*.062 + p.xy*.20, seite));
  } else {
    vec2 q = normalize(p.xy);
    float zk = clamp((abs(p.z) - (D-K))/K, 0., 1.);
    float a = atan(p.y, p.x);
    vec2 t = vec2(-q.y, q.x);
    n = normalize(vec3(q*(1.02-zk) + t*sin(a*110.)*.42*(1.-zk), zk*seite));
  }
  n = n*dreh;                                            // zurueck in den Raum
  vec3 v = vec3(0.,0.,1.);
  vec3 r = reflect(-v, n);
  float fr = pow(1. - max(dot(n,v),0.), 5.);
  float oben = smoothstep(.45, .8, h);
  vec3 metall = mix(farbe, vec3(1.), mix(.04, .46, oben));
  vec3 glatt = raum(r);
  vec3 matt = mix(vec3(.10), vec3(.62), smoothstep(-.6, 1., n.y*.7 + n.z*.3 - n.x*.3));
  vec3 spiegel = mix(matt, glatt, mix(.42, 1., smoothstep(.35,.75,h)));
  vec3 f = spiegel*mix(metall, vec3(1.), fr)*1.28;
  f *= mix(.40, 1.12, oben);                            // Grund dunkel, Praegung glaenzt
  return f;
}
void main(){
  vec2 p = (gl_FragCoord.xy*2. - px)/px*1.24;
  vec3 ro = dreh*vec3(0.,0.,5.2), rd = dreh*normalize(vec3(p, -5.2));
  float t = 3.9, naechste = 1e9, tn = 0.; bool traf = false;
  for(int i=0;i<64;i++){
    float d = form(ro + rd*t);
    if(d < naechste){ naechste = d; tn = t; }
    if(d < .0007){ traf = true; break; }
    t += d*.95; if(t > 6.6) break;
  }
  float a = traf ? 1. : clamp(1. - naechste/(2.48/px*1.1), 0., 1.);
  if(a <= 0.){ o = vec4(0.); return; }
  vec3 f = schatte(ro + rd*(traf ? t : tn));
  f = f*(1.+f*.12)/(1.+f*.62);
  o = vec4(pow(clamp(f*1.22,0.,1.), vec3(1./2.2))*a, a);
}`;

/** Malt das Hoehenbild: hell = erhaben. */
function praegung(tage) {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = S * 2; c.height = S;
  const x = c.getContext('2d');
  x.fillStyle = '#3c3c3c'; x.fillRect(0, 0, S * 2, S);
  const schrift = getComputedStyle(document.documentElement).getPropertyValue('--schrift-gross');
  for (const seite of [0, 1]) {
    x.save();
    x.translate(S * seite + S / 2, S / 2);
    // feine Strahlen vom Mittelpunkt
    x.strokeStyle = '#4a4a4a'; x.lineWidth = 3;
    for (let i = 0; i < 90; i += 1) { const w = (i / 90) * Math.PI * 2; x.beginPath(); x.moveTo(Math.cos(w) * 250, Math.sin(w) * 250); x.lineTo(Math.cos(w) * 400, Math.sin(w) * 400); x.stroke(); }
    // Rand und Perlenkranz
    x.strokeStyle = '#fff'; x.lineWidth = 54; x.beginPath(); x.arc(0, 0, S / 2 - 30, 0, 7); x.stroke();
    x.fillStyle = '#d8d8d8';
    for (let i = 0; i < 60; i += 1) { const w = (i / 60) * Math.PI * 2; x.beginPath(); x.arc(Math.cos(w) * 425, Math.sin(w) * 425, 9, 0, 7); x.fill(); }
    x.fillStyle = '#fff'; x.strokeStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.lineCap = 'round';
    if (seite === 0) {
      const text = String(tage);
      const groesse = { 1: 620, 2: 500, 3: 360 }[text.length] ?? 260;
      x.font = `800 ${groesse}px ${schrift}`;
      x.fillText(text, -groesse * 0.015, groesse * 0.36 - 62);
      x.font = `800 118px ${schrift}`;
      x.fillText('TAGE', 0, 296);
    } else { // Rueckseite: das Zeichen der App
      x.lineWidth = 34; x.beginPath(); x.arc(0, 260, 340, Math.PI * 1.16, Math.PI * 1.84); x.stroke();
      x.beginPath(); x.arc(0, -80, 96, 0, 7); x.fill();
      x.font = `800 118px ${schrift}`; x.fillText('ZENIT', 0, 300);
    }
    x.restore();
  }
  return c;
}

const linear = (hex) => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });

/** Drehmatrix aus Drehung um die senkrechte (y) und die waagerechte (x) Achse, spaltenweise. */
function matrix(y, x) {
  const [cy, sy, cx, sx] = [Math.cos(y), Math.sin(y), Math.cos(x), Math.sin(x)];
  return [cy, sx * sy, cx * sy, 0, cx, -sx, -sy, sx * cy, cx * cy];
}

/** Startet die Muenze auf der Leinwand. Gibt false zurueck, wenn 3D nicht geht. */
function starte3d(c, tage, { grau, einflug }) {
  const gl = c.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return false;
  const teil = (art, text) => { const s = gl.createShader(art); gl.shaderSource(s, text); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, teil(gl.VERTEX_SHADER, ECKEN));
  gl.attachShader(prog, teil(gl.FRAGMENT_SHADER, FLAECHE));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('Medaille:', gl.getProgramInfoLog(prog)); return false; }
  gl.useProgram(prog);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, praegung(tage));
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  for (const achse of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, achse, gl.CLAMP_TO_EDGE);

  const u = Object.fromEntries(['px', 'zeit', 'blitz', 'dreh', 'farbe'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  const stil = getComputedStyle(document.documentElement);
  gl.uniform3fv(u.farbe, grau ? [0.2, 0.21, 0.23] : linear(stil.getPropertyValue('--ton-d').trim()).map((v, i) => v * 0.3 + linear(stil.getPropertyValue('--fest-d').trim())[i] * 0.7));

  const groesse = Math.round(Math.min(900, c.clientWidth * Math.min(2, devicePixelRatio || 1)));
  c.width = groesse; c.height = groesse;
  gl.viewport(0, 0, groesse, groesse);
  gl.uniform1f(u.px, groesse);

  // Drehen mit dem Finger, mit Schwung; danach dreht sie sich wieder nach vorn.
  let [y, x, vy, vx] = [0, 0, 0, 0]; let finger = null;
  c.addEventListener('pointerdown', (e) => { finger = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId); klick(); });
  c.addEventListener('pointermove', (e) => {
    if (!finger) return;
    vy = (e.clientX - finger[0]) * 0.0125; vx = (e.clientY - finger[1]) * 0.009;
    y += vy; x += vx; finger = [e.clientX, e.clientY];
  });
  for (const art of ['pointerup', 'pointercancel']) c.addEventListener(art, () => { finger = null; });

  const start = performance.now(); let vorher = start;
  const bild = (jetzt) => {
    if (!c.isConnected) { gl.getExtension('WEBGL_lose_context')?.loseContext(); return; }
    const t = (jetzt - start) / 1000; const dt = Math.min(3, (jetzt - vorher) / 16.7); vorher = jetzt;
    if (!finger) {
      y += vy * dt; x += vx * dt; vy *= 0.965 ** dt; vx *= 0.94 ** dt;
      const ziel = Math.round(y / (Math.PI * 2)) * Math.PI * 2;
      if (Math.abs(vy) < 0.03) y += (ziel - y) * 0.035 * dt;
      x += (0 - x) * 0.05 * dt;
    }
    const e = einflug ? 1 - (1 - Math.min(1, t / 2)) ** 4 : 1;
    const wippe = Math.min(1, t / 2.4);
    c.style.transform = einflug && e < 1 ? `translateY(${(1 - e) * 60}%) scale(${0.12 + 0.88 * e})` : '';
    c.style.opacity = einflug ? String(Math.min(1, t * 4)) : '1';
    gl.uniform1f(u.zeit, t);
    gl.uniform1f(u.blitz, Math.max(0, ((t - (einflug ? 1.5 : 0.4)) % 5) / 1.5));
    gl.uniformMatrix3fv(u.dreh, false, matrix(y + (1 - e) * -Math.PI * 7 + Math.sin(t * 0.9) * 0.42 * wippe, Math.max(-1.1, Math.min(1.1, x)) + Math.sin(t * 1.25) * 0.12 * wippe));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!wenigerBewegung() || t < 0.1) requestAnimationFrame(bild);
  };
  requestAnimationFrame(bild);
  return true;
}

const TEXTE = { 7: 'Deine erste volle Woche.', 14: 'Zwei Wochen ohne Pause.', 30: 'Ein ganzer Monat. Das schaffen die wenigsten.', 50: 'Halb zur Hundert.', 100: 'Dreistellig. Das ist jetzt ein Teil von dir.', 365: 'Ein ganzes Jahr. Unglaublich.' };

/**
 * @param {number} tage
 * @param {'neu'|'ansehen'|number} art  neu = gerade verdient; Zahl = so viele Tage fehlen noch
 */
export function zeigeMedaille(tage, art = 'neu') {
  if (document.querySelector('.medaille, .klingelt')) return;
  const neu = art === 'neu';
  const fehlt = typeof art === 'number' ? art : 0;
  const c = el('canvas', { class: 'drei', role: 'img', 'aria-label': `Medaille für ${tage} Tage` });
  const buehne = el('div', { class: 'buehne' }, [...(neu ? [el('i', { class: 'welle' }), el('i', { class: 'welle' })] : []), c]);
  const vorher = document.activeElement;
  const zu = () => {
    flaeche.remove();
    document.removeEventListener('keydown', taste, true);
    if (!document.querySelector('.blende')) document.body.classList.remove('fest');
    vorher?.focus?.({ preventScroll: true });
  };
  const taste = (e) => { if (e.key === 'Escape') { e.stopPropagation(); zu(); } };
  const flaeche = el('div', { class: `medaille ${neu ? '' : 'ruhig'}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': `${tage}-Tage-Medaille` }, [
    buehne, el('h2', { text: fehlt ? `${tage} Tage` : `${tage} Tage in Folge` }),
    el('p', { text: fehlt ? `Noch ${fehlt} ${fehlt === 1 ? 'Tag' : 'Tage'}, dann gehört sie dir.` : TEXTE[tage] ?? `${tage / 7} Wochen ohne Pause.` }), knopf('Weiter', zu),
  ]);
  document.body.append(flaeche);
  document.body.classList.add('fest');
  document.addEventListener('keydown', taste, true);
  flaeche.querySelector('.knopf').focus({ preventScroll: true });

  if (!starte3d(c, tage, { grau: false, einflug: neu && !wenigerBewegung() })) { // Handy ohne 3D: flache Muenze
    const flach = muenze(tage, !fehlt);
    flach.style.setProperty('--mg', '240px');
    c.replaceWith(flach);
  }
  if (neu) setTimeout(() => { fanfare(); konfetti(flaeche); feuerwerk(flaeche); }, 1350);
}
