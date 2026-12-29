// The opening of Home. Every photograph comes up out of black by its own light:
// a lamp from its middle, a cloud from its brightest edge, and the dark around
// them last. Nothing is added to a photograph: each point is either shown as it
// was printed or held back. Scrolling rolls them through; pointing at a name
// brings its photograph at once, and letting go gives the page back.
import { prefersReducedMotion } from '../lib/motion';

const STAY = 0.5;
const RISE = 2800;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const soft = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };

/** How much of each of `n` photographs shows at `p` (0 to 1), each from 0 (black) to 1 (whole). */
export function shown(p: number, n: number): number[] {
  const x = clamp(p) * (n - 1 + STAY);
  const k = Math.min(n - 1, Math.floor(x));
  const t = k === n - 1 ? 0 : clamp((x - k - STAY) / (1 - STAY));
  return Array.from({ length: n }, (_, i) => (i === k ? 1 - soft(t / 0.85) : i === k + 1 ? soft((t - 0.15) / 0.85) : 0));
}

const VERT = '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D photo; uniform vec4 box; uniform float tall, shown, heart;
out vec4 o;
const vec3 Y=vec3(.299,.587,.114);
float noise(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  vec2 p=vec2(gl_FragCoord.x,tall-gl_FragCoord.y), uv=(p-box.xy)/box.zw;
  vec3 c=texture(photo,uv).rgb;
  if(shown>.999){o=vec4(c,1.);return;}
  float tone=mix(dot(c,Y),max(c.r,max(c.g,c.b)),.5), near=0.;
  for(float l=5.;l<10.;l++) near+=dot(textureLod(photo,uv,l).rgb,Y)*.2;
  float order=(tone*.3+near*.7)/heart, gate=mix(1.,-.3,pow(shown,.8));
  float k=smoothstep(gate,gate+.3,order);
  o=vec4(max(vec3(0.),c*k+(noise(p)-.5)/255.*step(.002,k)),1.);
}`;

function init(): void {
  const root = document.querySelector<HTMLElement>('[data-stage]');
  if (!root || root.dataset.init) return;
  root.dataset.init = '1';
  const hourImg = document.getElementById('hour-img') as HTMLImageElement;
  const ready = () => root.classList.add('is-ready');
  if (hourImg.complete && hourImg.naturalWidth) ready();
  else { hourImg.addEventListener('load', ready, { once: true }); setTimeout(ready, 4000); }
  const plain = () => root.classList.add('is-plain');
  if (prefersReducedMotion()) return plain();
  const canvas = root.querySelector('canvas')!;
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  if (!gl) return plain();
  const shader = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return plain();
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  // Where two lights meet, the brighter shows, as in one exposure.
  gl.enable(gl.BLEND);
  gl.blendEquation(gl.MAX);
  const u = Object.fromEntries(['box', 'tall', 'shown', 'heart'].map((n) => [n, gl.getUniformLocation(prog, n)]));

  const done = new AbortController();
  const { signal } = done;
  const pin = root.querySelector<HTMLElement>('.stage__pin')!;
  const says = root.querySelector<HTMLElement>('[data-says]')!;
  const links = [...root.querySelectorAll<HTMLAnchorElement>('.stage__index a')];
  const hour = hourImg.dataset.set;
  // A body whose cover is already showing as the hour is not rolled through twice.
  const photos = [...root.querySelectorAll<HTMLElement>('.stage__pic')]
    .map((el, i) => ({ img: el.querySelector('img')!, link: links[i], file: el.dataset.file!, box: [0, 0, 0, 0], heart: 1, cur: 0, tex: null as WebGLTexture | null, src: '' }))
    .filter((p, i) => i === 0 || p.file !== hour);
  const n = photos.length;
  root.style.setProperty('--n', String(n - 1));
  root.classList.add('is-followed');

  let raf = 0, begun = 0, last = 0, up = 0, lit = 0, pick = -1, sized = false;
  // A computer that draws slowly gets fewer points while the light moves, and all of them once it rests.
  let slow = 0, scale = 1, rested = false;
  const small = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }).getContext('2d', { willReadFrequently: true })!;
  /** Where the light begins: the brightest place once the photograph is seen small. */
  const heartOf = (img: HTMLImageElement) => {
    const near = new Float32Array(4096);
    for (let s = 64; s >= 4; s /= 2) {
      small.drawImage(img, 0, 0, s, s);
      const d = small.getImageData(0, 0, s, s).data;
      for (let i = 0; i < 4096; i++) {
        const at = 4 * (Math.floor(((i >> 6) * s) / 64) * s + Math.floor(((i & 63) * s) / 64));
        near[i] += (0.299 * d[at] + 0.587 * d[at + 1] + 0.114 * d[at + 2]) / 1275;
      }
    }
    return 0.3 + 0.7 * Math.max(...near);
  };
  const place = (p: (typeof photos)[number]) => {
    const r = p.img.naturalWidth / p.img.naturalHeight, w = canvas.width, h = canvas.height, pw = Math.max(w, h * r), ph = pw / r;
    const [x, y] = getComputedStyle(p.img).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
    p.box = [(w - pw) * x, (h - ph) * y, pw, ph];
  };
  const upload = (p: (typeof photos)[number]) => {
    if (!p.img.complete || !p.img.naturalWidth || p.src === p.img.currentSrc) return;
    p.src = p.img.currentSrc;
    if (p.tex) gl.deleteTexture(p.tex);
    p.heart = heartOf(p.img);
    p.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, p.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, p.img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    place(p);
  };
  const light = (k: number) => {
    if (k === lit) return;
    lit = k;
    photos.forEach((p, i) => p.link.classList.toggle('is-lit', i === k));
    says.classList.add('is-turning');
    setTimeout(() => { says.textContent = photos[lit].link.dataset.say!; says.classList.remove('is-turning'); }, 250);
  };
  const frame = (time: number) => {
    raf = 0;
    const gap = time - (last || time), dt = Math.min(64, gap);
    slow = gap > 40 ? slow + 1 : 0;
    if (slow > 2 && scale > 0.25) { scale /= 2; slow = 0; sized = false; }
    if (!sized) measure();
    last = time;
    const r = root.getBoundingClientRect();
    if (r.bottom < 0) { last = 0; return; }
    const goal = pick >= 0 ? photos.map((_, i) => (i === pick ? 1 : 0)) : shown(-r.top / Math.max(1, r.height - innerHeight), n);
    light(goal.indexOf(Math.max(...goal)));
    photos.forEach((p, i) => { if (goal[i] > 0 || (up > 0 && i <= lit + 1)) { p.img.loading = 'eager'; upload(p); } });
    // The first comes up by itself; the last goes down as the page leaves it.
    if (photos[0].tex && up < 1) { begun ||= time; up = clamp((time - begun) / RISE); }
    const ease = 1 - Math.exp(-dt / (pick >= 0 ? 260 : 110));
    let still = up === 1;
    const down = 1 - soft((innerHeight - r.bottom) / (innerHeight * 0.7));
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(u.tall, canvas.height);
    photos.forEach((p, i) => {
      // One that has not arrived holds the last one where it is.
      p.cur += (goal[i] - p.cur) * (p.tex ? ease : 0);
      if (Math.abs(goal[i] - p.cur) < 0.002) p.cur = p.tex ? goal[i] : 0;
      if (p.cur !== goal[i]) still = false;
      const part = p.cur * (i ? 1 : soft(up)) * down;
      if (!p.tex || part <= 0) return;
      gl.bindTexture(gl.TEXTURE_2D, p.tex);
      gl.uniform4f(u.box, p.box[0], p.box[1], p.box[2], p.box[3]);
      gl.uniform1f(u.shown, part);
      gl.uniform1f(u.heart, p.heart);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
    if (rested === still || scale === 1) { if (!still) kick(); else last = 0; return; }
    rested = still;
    sized = false;
    last = 0;
    kick();
  };
  const kick = () => { raf ||= requestAnimationFrame(frame); };
  const measure = () => {
    const ratio = Math.min(2, devicePixelRatio || 1) * (rested ? 1 : scale);
    canvas.width = Math.round(pin.clientWidth * ratio);
    canvas.height = Math.round(pin.clientHeight * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    for (const p of photos) if (p.tex) place(p);
    sized = true;
  };

  const point = (k: number) => { pick = k; kick(); };
  photos.forEach((p, k) => {
    p.img.addEventListener('load', kick, { signal });
    if (matchMedia('(hover: hover)').matches) p.link.addEventListener('pointerenter', () => point(k), { signal });
    p.link.addEventListener('focus', () => { if (p.link.matches(':focus-visible')) point(k); }, { signal });
    p.link.addEventListener('blur', () => point(-1), { signal });
  });
  links[0].closest('ul')!.addEventListener('pointerleave', () => point(-1), { signal });
  addEventListener('scroll', () => { if (pick >= 0 && !links.some((a) => a.matches(':hover, :focus-visible'))) pick = -1; kick(); }, { passive: true, signal });
  const ro = new ResizeObserver(() => { sized = false; kick(); });
  ro.observe(pin);
  const stop = () => { done.abort(); ro.disconnect(); cancelAnimationFrame(raf); };
  canvas.addEventListener('webglcontextlost', () => { stop(); root.classList.remove('is-followed'); plain(); }, { signal });
  document.addEventListener('astro:before-swap', () => { stop(); gl.getExtension('WEBGL_lose_context')?.loseContext(); }, { once: true });
  kick();
}

document.addEventListener('astro:page-load', init);
