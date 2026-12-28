// The light itself. Everything on the page is dark except one light. As the
// page moves, the photograph opens around that light, the brightest tones
// first and the nearest before the far; then it falls back in the same order
// until only the light is left, and the light crosses the dark to where the
// next one stands. Nothing is added to a photograph: each point is either
// shown as it was printed or held back.
const OPEN = 1.35, STAY = 0.75, CLOSE = 1, CROSS = 0.7;
const UNIT = OPEN + STAY + CLOSE + CROSS;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const soft = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };

export interface Moment { i: number; open: number; cross: number; begun: boolean }
/** Which photograph the page is at, how far it is open, and how far its light
 *  has gone on, for `p` from 0 to 1. The last light has nowhere to go. */
export function moment(p: number, n: number): Moment {
  const x = clamp(p) * (n * UNIT - CROSS);
  const i = Math.min(n - 1, Math.floor(x / UNIT));
  const q = x - i * UNIT;
  const open = q < OPEN ? q / OPEN : q < OPEN + STAY ? 1 : clamp(1 - (q - OPEN - STAY) / CLOSE);
  return { i, open, cross: i < n - 1 ? clamp((q - OPEN - STAY - CLOSE) / CROSS) : 0, begun: x > OPEN };
}

const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FRAG = `precision highp float;
uniform sampler2D photo; uniform vec4 box; uniform vec2 light; uniform float tall, open, near, far, on;
float noise(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  vec2 p=vec2(gl_FragCoord.x,tall-gl_FragCoord.y);
  vec2 uv=(p-box.xy)/box.zw;
  if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) discard;
  vec3 c=texture2D(photo,uv).rgb;
  float tone=mix(dot(c,vec3(.299,.587,.114)),max(c.r,max(c.g,c.b)),.6);
  float shut=1.-open;
  float gate=.5*pow(shut,1.7)-.24*open*open;
  float bright=smoothstep(gate,gate+.24,tone);
  float reach=mix(near,far,pow(open,2.4));
  float within=1.-smoothstep(reach*.35,reach,distance(p,light));
  within=mix(within,1.,smoothstep(.8,1.,open));
  float k=bright*within*on;
  gl_FragColor=vec4(c*k+(noise(p)-.5)/255.*step(.001,k),1.);
}`;

function init(): void {
  const root = document.querySelector<HTMLElement>('[data-light]');
  if (!root || root.dataset.init || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.dataset.init = '1';
  const canvas = root.querySelector('canvas')!;
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return;
  const shader = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const u = Object.fromEntries(['box', 'light', 'tall', 'open', 'near', 'far', 'on'].map((n) => [n, gl.getUniformLocation(prog, n)]));

  const done = new AbortController();
  const { signal } = done;
  const stage = canvas.parentElement!;
  const photos = [...root.querySelectorAll<HTMLElement>('.light__photo')].map((el) => {
    const [x, y] = el.dataset.at!.split(' ').map(Number);
    return { el, img: el.querySelector('img')!, x, y, r: Number(el.dataset.r), box: [0, 0, 0, 0], tex: null as WebGLTexture | null, set: '' };
  });
  type Photo = (typeof photos)[number];
  root.classList.add('is-followed');

  let ratio = 1, raf = 0, lit = 0, begun = 0;
  const measure = () => {
    ratio = Math.min(2, devicePixelRatio || 1);
    const s = stage.getBoundingClientRect();
    canvas.width = Math.round(s.width * ratio);
    canvas.height = Math.round(s.height * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    for (const p of photos) {
      const r = p.img.getBoundingClientRect();
      p.box = [r.left - s.left, r.top - s.top, r.width, r.height].map((v) => v * ratio);
    }
    kick();
  };
  const upload = (p: Photo) => {
    if (p.tex || !p.img.complete || !p.img.naturalWidth) return;
    p.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, p.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, p.img);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  };
  /** Draw one photograph as much as it is open, its light at (lx, ly). */
  const draw = (p: Photo, open: number, lx: number, ly: number, near: number, on: number) => {
    if (!p.tex || on <= 0) return;
    const [x, y, w, h] = p.box;
    gl.bindTexture(gl.TEXTURE_2D, p.tex);
    gl.uniform4f(u.box, lx - p.x * w, ly - p.y * h, w, h);
    gl.uniform2f(u.light, lx, ly);
    gl.uniform1f(u.tall, canvas.height);
    gl.uniform1f(u.open, open);
    gl.uniform1f(u.near, near);
    gl.uniform1f(u.far, Math.hypot(w, h) * 1.6);
    gl.uniform1f(u.on, on);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const spot = (p: Photo) => ({ x: p.box[0] + p.x * p.box[2], y: p.box[1] + p.y * p.box[3], r: p.r * p.box[3] });

  const frame = (now: number) => {
    raf = 0;
    const r = root.getBoundingClientRect();
    if (r.bottom < 0) return;
    const { i, open, cross, begun: gone } = moment(-r.top / Math.max(1, r.height - innerHeight), photos.length);
    for (const j of [i, i + 1, i - 1]) if (photos[j]) { photos[j].img.loading = 'eager'; upload(photos[j]); }
    for (const [j, p] of photos.entries()) {
      // Far photographs leave the graphics memory again.
      if (p.tex && Math.abs(j - i) > 2) { gl.deleteTexture(p.tex); p.tex = null; }
      const o = j === i ? clamp((open - 0.92) / 0.08).toFixed(3) : '0';
      if (p.set !== o) { p.set = o; p.el.style.setProperty('--open', o); }
    }
    stage.style.setProperty('--title', gone ? '0' : String(clamp(1 - open * 5)));
    // The first light comes on by itself.
    if (photos[0].tex && lit < 1) { begun ||= now; lit = soft((now - begun) / 1800); kick(); }
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const here = photos[i], next = photos[i + 1], a = spot(here);
    // The last light goes out as the page leaves it.
    const out = next ? 1 : 1 - soft((innerHeight - r.bottom) / (innerHeight * 0.55));
    if (!cross) draw(here, open, a.x, a.y, a.r, i ? out : lit);
    else {
      const b = spot(next), t = soft(cross), x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, near = a.r + (b.r - a.r) * t, turn = soft((cross - 0.25) * 2);
      draw(here, 0, x, y, near, 1 - turn);
      draw(next, 0, x, y, near, turn);
    }
  };
  const kick = () => { raf ||= requestAnimationFrame(frame); };

  for (const p of photos) if (!p.img.complete) p.img.addEventListener('load', kick, { signal });
  addEventListener('scroll', kick, { passive: true, signal });
  const ro = new ResizeObserver(measure);
  ro.observe(stage);
  canvas.addEventListener('webglcontextlost', () => { done.abort(); ro.disconnect(); root.classList.remove('is-followed'); }, { signal });
  document.addEventListener('astro:before-swap', () => { done.abort(); ro.disconnect(); cancelAnimationFrame(raf); gl.getExtension('WEBGL_lose_context')?.loseContext(); }, { once: true });
  measure();
}

document.addEventListener('astro:page-load', init);
