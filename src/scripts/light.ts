// The light itself. Every photograph on this page comes up out of black by its
// own light, the brightest parts first and the dark around them last. As the
// page moves, one falls back to its brightest parts while the next rises from
// them. Nothing is added to a photograph: each point is either shown as it was
// printed or held back.
const STAY = 0.45;
const RISE = 3200;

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
uniform sampler2D photo; uniform vec4 box; uniform float tall, shown;
out vec4 o;
float noise(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  vec2 p=vec2(gl_FragCoord.x,tall-gl_FragCoord.y);
  vec2 uv=(p-box.xy)/box.zw;
  if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) discard;
  vec3 c=texture(photo,uv).rgb;
  float tone=mix(dot(c,vec3(.299,.587,.114)),max(c.r,max(c.g,c.b)),.5);
  float gate=mix(1.02,-.3,pow(shown,.8));
  float k=smoothstep(gate,gate+.3,tone);
  o=vec4(max(vec3(0.),c*k+(noise(p)-.5)/255.*step(.002,k)),1.);
}`;

function init(): void {
  const root = document.querySelector<HTMLElement>('[data-light]');
  if (!root || root.dataset.init || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.dataset.init = '1';
  const canvas = root.querySelector('canvas')!;
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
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
  // Where two lights meet, the brighter shows, as in one exposure.
  gl.enable(gl.BLEND);
  gl.blendEquation(gl.MAX);
  const u = Object.fromEntries(['box', 'tall', 'shown'].map((n) => [n, gl.getUniformLocation(prog, n)]));

  const done = new AbortController();
  const { signal } = done;
  const stage = canvas.parentElement!;
  const says = root.querySelector<HTMLElement>('[data-says]')!;
  const photos = [...root.querySelectorAll<HTMLElement>('.light__photo')].map((el) => {
    const img = el.querySelector('img')!;
    const [x, y] = el.dataset.at!.split(' ').map(Number);
    return { img, r: Number(img.getAttribute('width')) / Number(img.getAttribute('height')), hang: Number(el.dataset.hang) || 0, x, y, says: el.querySelector('figcaption')!.textContent!, box: [0, 0, 0, 0], tex: null as WebGLTexture | null };
  });
  root.classList.add('is-followed');

  let raf = 0, begun = 0, up = 0, now = -1;
  const measure = () => {
    const ratio = Math.min(2, devicePixelRatio || 1), w = stage.clientWidth, h = stage.clientHeight;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const wide = w > h;
    for (const p of photos) {
      // A wide screen is filled, or holds the photograph where it was hung; an upright one shows every photograph whole.
      const pw = !wide ? Math.min(w, h * 0.78 * p.r) : p.hang ? h * p.hang * p.r : Math.max(w, h * p.r);
      const ph = pw / p.r;
      p.box = [(w - pw) * (wide ? p.x : 0.5), (h - ph) * (wide ? p.y : 0.4), pw, ph].map((v) => v * ratio);
    }
    kick();
  };
  const upload = (p: (typeof photos)[number]) => {
    if (p.tex || !p.img.complete || !p.img.naturalWidth) return;
    p.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, p.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, p.img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  };
  const frame = (time: number) => {
    raf = 0;
    const r = root.getBoundingClientRect();
    if (r.bottom < 0) return;
    const p = -r.top / Math.max(1, r.height - innerHeight);
    const parts = shown(p, photos.length);
    // It comes up by itself, and goes down as the page leaves it.
    if (photos[0].tex && up < 1) { begun ||= time; up = clamp((time - begun) / RISE); kick(); }
    const down = 1 - soft((innerHeight - r.bottom) / (innerHeight * 0.7));
    const most = parts.indexOf(Math.max(...parts));
    if (most !== now) { now = most; says.textContent = photos[most].says; }
    stage.style.setProperty('--title', String(clamp(1 - p * 22)));
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(u.tall, canvas.height);
    photos.forEach((f, i) => {
      if (Math.abs(i - most) < 2) { f.img.loading = 'eager'; upload(f); }
      else if (f.tex) { gl.deleteTexture(f.tex); f.tex = null; }
      const part = parts[i] * (i ? 1 : soft(up)) * down;
      if (!f.tex || part <= 0) return;
      gl.bindTexture(gl.TEXTURE_2D, f.tex);
      gl.uniform4f(u.box, f.box[0], f.box[1], f.box[2], f.box[3]);
      gl.uniform1f(u.shown, part);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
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
