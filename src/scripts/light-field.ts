/**
 * The field of light on /beyond/ (John's reference, 2026-12-27: a red field
 * of particles turning around a bright core). Nothing in it is invented. The
 * eight light plates of the One light series are read once, their lit pixels
 * become the points, and each point keeps the color it had in its photograph.
 *
 * A warped disc turns under a fixed camera, faster toward the core, on a few
 * hundred tracks so the points string into lines. Points are added in linear
 * light and spilled once, the way film spills a bright source: halation.
 *
 * Name a photograph and its points leave the disc, land on the pixels they
 * came from, and the photograph comes up under them. Once, when the field is
 * first reached, the lanterns do it on their own. It draws only in view.
 * Reduced motion or no graphics card: the still, and the names show the
 * photographs directly.
 */
import { prefersReducedMotion } from '../lib/motion';

const GROUPS = 8;
/** Core to rim: lanterns, sparks, chandelier, tower, stairwell, storm, dawn, alley. */
const BAND = new Float32Array([0, 5, 4, 2, 3, 7, 6, 1]);
const TRAVEL = 2100;
const FIRST = 3600;
const STAY = 5200;

const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec2 home;layout(location=1) in vec4 seed;layout(location=2) in vec4 tint;
uniform float T,aspect,px,go[8],out_[8],band[8];uniform vec4 frame;uniform vec2 look,core;uniform float zoom;
out vec3 c;
mat3 rx(float a){float s=sin(a),k=cos(a);return mat3(1,0,0,0,k,s,0,-s,k);}
mat3 ry(float a){float s=sin(a),k=cos(a);return mat3(k,0,-s,0,1,0,s,0,k);}
mat3 rz(float a){float s=sin(a),k=cos(a);return mat3(k,s,0,-s,k,0,0,0,1);}
void main(){
 int g=int(tint.a*255.+.5);
 float loose=step(.93,seed.z);
 // Each photograph keeps its own band of the disc, warm at the core, so the
 // color changes outward the way the light does.
 float at=clamp((band[g]+seed.x*1.9-.45)/8.,0.,1.);
 float track=(floor(at*240.)+(seed.w-.5)*.16)/240.;
 float r=mix(.035+seed.w*.09*exp(-track*26.)+pow(max(track,0.),1.25)*3.3,.4+seed.x*5.,loose);
 float a=seed.y*6.28319+T*.13/pow(r+.10,1.4);
 float turn=2.*a-4.1*log(r+.03)-T*.04;
 float arm=pow(max(.5+.5*cos(turn),0.),2.6);
 float vein=.55+.45*sin(track*240.*1.7+3.*sin(a+track*9.));
 vec3 p=vec3(r*cos(a),0,r*sin(a));
 p.y=.24*sin(a+.7+r*.8)*smoothstep(.3,2.6,r)-.075/(r+.10)+(seed.w-.5)*mix(.006+.03*r,2.2,loose);
 p=rz(-.42)*rx(-1.18+look.y*.08)*ry(look.x*.14+.9)*p;
 float z=2.55-p.z;
 vec2 q=core+vec2(p.x/aspect,p.y)*zoom*2.55/max(z,.2);
 float near=clamp(2.55/max(z,.2),0.,6.);
 float bright=mix((.012+arm*vein)*(.30+3.6*exp(-r*2.4)),.09,loose)*smoothstep(.2,.6,z);
 float e=clamp(go[g]*1.55-seed.w*.55,0.,1.);e=e*e*e*(e*(e*6.-15.)+10.);
 vec2 h=frame.xy+home*frame.zw;
 vec2 d=h-q;vec2 bend=vec2(-d.y,d.x*aspect)*.22*sin(3.14159*e)*(seed.z-.2);
 gl_Position=vec4(mix(q,h,e)+bend,0,1);
 if(z<.25&&e<.01)gl_Position=vec4(3,3,0,1);
 gl_PointSize=mix(clamp(px*(.8+seed.w*.7)*(.5+.6*near),1.,px*5.),px*1.35,e);
 float spark=step(.985,seed.z*.5+seed.w*.5);
 c=pow(tint.rgb,vec3(2.2))*mix(bright*(1.+5.*spark),.62,e)*out_[g];
}`;
const DOT = `#version 300 es
precision mediump float;in vec3 c;out vec4 o;
void main(){vec2 d=gl_PointCoord*2.-1.;float k=max(0.,1.-dot(d,d));o=vec4(min(c*k,vec3(24.)),1);}`;
const FULL = `#version 300 es
out vec2 u;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);u=p*.5+.5;gl_Position=vec4(p,0,1);}`;
const SPILL = `#version 300 es
precision highp float;in vec2 u;out vec4 o;uniform sampler2D t;uniform vec2 d;
void main(){vec3 s=vec3(0);float w=0.;for(int i=-9;i<=9;i++){float x=float(i)/3.6;float g=exp(-.5*x*x);s+=texture(t,u+d*float(i)).rgb*g;w+=g;}o=vec4(s/w,1);}`;
const PRINT = `#version 300 es
precision highp float;in vec2 u;out vec4 o;uniform sampler2D t,b,w;uniform float gain;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){vec3 c=texture(t,u).rgb*gain+texture(b,u).rgb*gain*.7+texture(w,u).rgb*gain*.38;
 vec2 e=smoothstep(vec2(0.),vec2(.34,.2),u)*smoothstep(vec2(0.),vec2(.10,.14),1.-u);c*=mix(.22,1.,e.x)*e.y;
 // Bright gold stays gold: the exposure is taken on the strongest channel,
 // with a little of each channel's own so the hottest points still whiten.
 float M=max(c.r,max(c.g,c.b));c=mix(c*(1.-exp(-M))/max(M,1e-4),1.-exp(-c),.6);c=pow(c,vec3(1./2.2));o=vec4(c+(h(gl_FragCoord.xy)-.5)/255.,1);}`;

let end: (() => void) | null = null;

const breathe = () => new Promise<void>((done) => {
  if ('requestIdleCallback' in window) window.requestIdleCallback(() => done(), { timeout: 400 });
  else setTimeout(done, 40);
});

/** The lit pixels of one plate, picked by how lit they are. */
async function readPlate(src: string, count: number, across: number): Promise<{ xy: Float32Array; rgb: Uint8Array; ratio: number } | null> {
  const img = new Image();
  img.src = src;
  try { await img.decode(); } catch { return null; }
  const w = Math.min(across, img.naturalWidth);
  const h = Math.round((w * img.naturalHeight) / img.naturalWidth);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  if (!x) return null;
  x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data;
  const sum = new Float32Array(w * h);
  let total = 0;
  for (let i = 0; i < sum.length; i += 1) {
    const l = Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    // The more color a lit pixel holds, the likelier it is to be one of them.
    const c = (l - Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])) / (l || 1);
    total += l > 60 ? l * (0.03 + c) ** 3 : 0;
    sum[i] = total;
  }
  if (!total) return null;
  const xy = new Float32Array(count * 2);
  const rgb = new Uint8Array(count * 3);
  for (let n = 0; n < count; n += 1) {
    const want = ((n + Math.random()) / count) * total;
    let lo = 0;
    let hi = sum.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sum[m] < want) lo = m + 1; else hi = m; }
    xy[n * 2] = ((lo % w) + Math.random()) / w - 0.5;
    xy[n * 2 + 1] = 0.5 - (Math.floor(lo / w) + Math.random()) / h;
    rgb.set(d.subarray(lo * 4, lo * 4 + 3), n * 3);
  }
  return { xy, rgb, ratio: w / h };
}

function makeField(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, failIfMajorPerformanceCaveat: true, powerPreference: 'high-performance' });
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null;
  const program = (v: string, f: string) => {
    const p = gl.createProgram() as WebGLProgram;
    for (const [type, text] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as Array<[number, string]>) {
      const s = gl.createShader(type) as WebGLShader;
      gl.shaderSource(s, text);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
    const seen = new Map<string, WebGLUniformLocation | null>();
    return { p, u: (n: string) => { if (!seen.has(n)) seen.set(n, gl.getUniformLocation(p, n)); return seen.get(n) ?? null; } };
  };
  const dots = program(VERT, DOT);
  const spill = program(FULL, SPILL);
  const print = program(FULL, PRINT);
  const fb = gl.createFramebuffer();
  const empty = gl.createVertexArray();
  const cloud = gl.createVertexArray();
  let count = 0;
  let W = 1;
  let H = 1;
  let tex: Array<{ t: WebGLTexture; w: number; h: number }> = [];
  const target = (w: number, h: number) => {
    const t = gl.createTexture() as WebGLTexture;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return { t, w, h };
  };
  const into = (to: { t: WebGLTexture; w: number; h: number } | null) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? fb : null);
    if (to) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to.t, 0);
    gl.viewport(0, 0, to ? to.w : W, to ? to.h : H);
  };
  const read = (p: ReturnType<typeof program>, name: string, unit: number, t: WebGLTexture) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform1i(p.u(name), unit);
  };
  return {
    pour(home: Float32Array, seed: Float32Array, tint: Uint8Array) {
      count = home.length / 2;
      gl.bindVertexArray(cloud);
      const put = (at: number, data: ArrayBufferView, size: number, type: number, norm: boolean) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, size, type, norm, 0, 0);
      };
      put(0, home, 2, gl.FLOAT, false);
      put(1, seed, 4, gl.FLOAT, false);
      put(2, tint, 4, gl.UNSIGNED_BYTE, true);
    },
    size(w: number, h: number) {
      W = canvas.width = w;
      H = canvas.height = h;
      tex.forEach((x) => gl.deleteTexture(x.t));
      const s = (k: number) => [Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k))] as const;
      tex = [target(w, h), target(...s(4)), target(...s(4)), target(...s(12)), target(...s(12))];
    },
    paint(s: { t: number; go: Float32Array; out: Float32Array; frame: number[]; look: number[]; core: number[]; zoom: number; px: number; gain: number }) {
      into(tex[0]);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(dots.p);
      gl.bindVertexArray(cloud);
      gl.uniform1f(dots.u('T'), s.t);
      gl.uniform1f(dots.u('aspect'), W / H);
      gl.uniform1f(dots.u('px'), s.px);
      gl.uniform1f(dots.u('zoom'), s.zoom);
      gl.uniform1fv(dots.u('go'), s.go);
      gl.uniform1fv(dots.u('band'), BAND);
      gl.uniform1fv(dots.u('out_'), s.out);
      gl.uniform4fv(dots.u('frame'), s.frame);
      gl.uniform2fv(dots.u('look'), s.look);
      gl.uniform2fv(dots.u('core'), s.core);
      gl.drawArrays(gl.POINTS, 0, count);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(empty);
      // Averaged down before it is spilled, so a single spark does not flicker.
      gl.bindTexture(gl.TEXTURE_2D, tex[0].t);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.useProgram(spill.p);
      const pass = (from: number, to: number, x: number, y: number) => {
        into(tex[to]);
        read(spill, 't', 0, tex[from].t);
        gl.uniform2f(spill.u('d'), x / tex[to].w, y / tex[to].h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      pass(0, 1, 0.75, 0); pass(1, 2, 0, 0.75);
      pass(2, 3, 1.1, 0); pass(3, 4, 0, 1.1);
      into(null);
      gl.useProgram(print.p);
      read(print, 't', 0, tex[0].t);
      read(print, 'b', 1, tex[2].t);
      read(print, 'w', 2, tex[4].t);
      gl.uniform1f(print.u('gain'), s.gain);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    end() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}

function init(): void {
  end?.();
  const root = document.querySelector<HTMLElement>('[data-field]');
  const stage = root?.querySelector<HTMLElement>('[data-field-stage]');
  const names = root?.querySelector<HTMLElement>('[data-field-names]');
  if (!root || !stage || !names) return;
  const photo = document.createElement('img');
  photo.className = 'field__photo';
  photo.decoding = 'async';

  const ctl = new AbortController();
  const { signal } = ctl;
  const calm = prefersReducedMotion();
  const buttons = Array.from(names.querySelectorAll<HTMLButtonElement>('button'));
  names.hidden = false;

  let field: ReturnType<typeof makeField> = null;
  let canvas: HTMLCanvasElement | null = null;
  let raf = 0;
  let last = 0;
  let clock = 40;
  let seen = false;
  let facing = false;
  let chosen = -1;
  let shown = -1;
  let asked = false;
  let watched = 0;
  const go = new Float32Array(GROUPS);
  const lit = new Float32Array(GROUPS).fill(1);
  const look = [0, 0];
  const aim = [0, 0];
  let aside = 0;
  let slow = 0;
  let grade = 1;
  let frame = [0, 0, 1, 1];

  /** Where a photograph hangs on the stage, in the picture and in the shader. */
  const hang = (i: number) => {
    const b = buttons[i];
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    const wide = W >= 768;
    const ratio = Number(b.dataset.w) / Number(b.dataset.h);
    const h = Math.min(H * (wide ? 0.8 : 0.9), (W * (wide ? 0.5 : 0.92)) / ratio);
    const x = wide ? 0.68 : 0.5;
    const y = wide ? 0.47 : 0.5;
    photo.style.setProperty('--fx', String(x));
    photo.style.setProperty('--fy', String(y));
    photo.style.setProperty('--fw', `${(h * ratio).toFixed(1)}px`);
    photo.style.setProperty('--fh', `${h.toFixed(1)}px`);
    frame = [x * 2 - 1, 1 - y * 2, (2 * h * ratio) / W, (2 * h) / H];
  };
  const bring = async (i: number) => {
    const b = buttons[i];
    shown = i;
    if (!photo.isConnected) stage.appendChild(photo);
    photo.classList.remove('is-home');
    photo.sizes = '(max-width: 767px) 92vw, 50vw';
    photo.srcset = b.dataset.set || '';
    photo.src = b.dataset.src || '';
    photo.alt = b.dataset.alt || '';
    await photo.decode().catch(() => {});
  };
  const choose = (i: number) => {
    chosen = i;
    buttons.forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)));
    photo.classList.remove('is-home');
    if (i < 0) { photo.alt = ''; if (!field) root.classList.remove('is-live'); return; }
    hang(i);
    void bring(i).then(() => {
      if (signal.aborted || chosen !== i) return;
      if (!field) { photo.classList.add('is-home'); root.classList.add('is-live'); }
    });
    wake();
  };

  const step = (t: number) => {
    raf = 0;
    if (signal.aborted || !field) return;
    const raw = t - last;
    const dt = Math.min(50, raw);
    last = t;
    // A machine that cannot keep up gets fewer pixels, then the still.
    slow = raw > 55 && raw < 1000 ? slow + 1 : Math.max(0, slow - 0.2);
    if (slow > 24) {
      slow = 0;
      if (grade > 0.5) { grade = 0.5; fit(); } else { retire(); return; }
    }
    clock += dt / 1000;
    if (!asked) {
      // The lanterns wait until the reader is actually in front of the field.
      if (facing || watched > FIRST) watched += dt;
      if (chosen < 0 && watched > FIRST && watched < FIRST + STAY) choose(0);
      else if (watched >= FIRST + STAY) { asked = true; choose(-1); }
    }
    for (let i = 0; i < GROUPS; i += 1) {
      const to = i === chosen ? 1 : 0;
      go[i] = to ? Math.min(1, go[i] + dt / TRAVEL) : Math.max(0, go[i] - dt / (TRAVEL * 0.8));
      const want = chosen < 0 ? 1 : i === chosen ? (photo.classList.contains('is-home') ? 0.16 : 1) : 0.3;
      lit[i] += (want - lit[i]) * (1 - Math.exp(-dt / 420));
    }
    if (chosen >= 0 && go[chosen] >= 1 && shown === chosen && photo.complete) photo.classList.add('is-home');
    look[0] += (aim[0] - look[0]) * (1 - Math.exp(-dt / 500));
    look[1] += (aim[1] - look[1]) * (1 - Math.exp(-dt / 500));
    // The disc moves over to make room for the photograph.
    aside += ((chosen < 0 ? 0 : 1) - aside) * (1 - Math.exp(-dt / 900));
    const wide = stage.clientWidth >= 768;
    field.paint({
      t: clock, go, out: lit, frame, look,
      core: wide ? [0.2 - 0.24 * aside, 0.08] : [0.02, 0.1],
      zoom: wide ? 1.62 : 0.9,
      px: (canvas!.width / stage.clientWidth) * (wide ? 0.95 : 0.8),
      gain: wide ? 5.6 : 4.4,
    });
    if (seen) raf = window.requestAnimationFrame(step);
  };
  function wake() {
    if (raf || !seen || !field || signal.aborted) return;
    last = performance.now();
    raf = window.requestAnimationFrame(step);
  }

  names.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b) return;
    asked = true;
    const i = Number(b.dataset.group);
    choose(i === chosen ? -1 : i);
  }, { signal });

  const fit = () => {
    if (!field || !canvas) return;
    const wide = stage.clientWidth >= 768;
    const d = Math.min(window.devicePixelRatio || 1, wide ? 1.5 : 2) * grade;
    field.size(Math.round(stage.clientWidth * d), Math.round(stage.clientHeight * d));
    if (chosen >= 0) hang(chosen);
  };

  /** Back to the still; the names go on showing the photographs. */
  const retire = () => {
    field?.end();
    field = null;
    canvas?.remove();
    canvas = null;
    root.classList.remove('is-live');
    if (chosen >= 0) choose(chosen);
  };

  const start = async () => {
    const wide = stage.clientWidth >= 768;
    const each = wide ? 26000 : 9000;
    // After the page has settled, one plate at a time, so nothing else waits.
    if (document.readyState !== 'complete') await new Promise((r) => { window.addEventListener('load', r, { once: true, signal }); });
    const plates: Array<Awaited<ReturnType<typeof readPlate>>> = [];
    for (const b of buttons) {
      await breathe();
      if (signal.aborted) return;
      plates.push(await readPlate(b.dataset.light || '', each, wide ? 420 : 260));
    }
    await breathe();
    if (signal.aborted) return;
    canvas = document.createElement('canvas');
    canvas.className = 'field__live';
    canvas.setAttribute('aria-hidden', 'true');
    try { field = makeField(canvas); } catch { field = null; }
    if (!field) { canvas = null; return; }
    const n = each * GROUPS;
    const home = new Float32Array(n * 2);
    const seed = new Float32Array(n * 4);
    const tint = new Uint8Array(n * 4);
    plates.forEach((p, g) => {
      for (let i = 0; i < each; i += 1) {
        const k = g * each + i;
        if (!p) { tint[k * 4 + 3] = g; continue; }
        home[k * 2] = p.xy[i * 2] / 1;
        home[k * 2 + 1] = p.xy[i * 2 + 1];
        tint.set(p.rgb.subarray(i * 3, i * 3 + 3), k * 4);
        tint[k * 4 + 3] = g;
      }
    });
    for (let i = 0; i < seed.length; i += 1) seed[i] = Math.random();
    field.pour(home, seed, tint);
    stage.insertBefore(canvas, photo.isConnected ? photo : null);
    fit();
    canvas.addEventListener('webglcontextlost', () => { if (field) retire(); }, { signal });
    const ro = new ResizeObserver(fit);
    ro.observe(stage);
    signal.addEventListener('abort', () => ro.disconnect(), { once: true });
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      root.addEventListener('pointermove', (e) => {
        aim[0] = (e.clientX / window.innerWidth) * 2 - 1;
        aim[1] = (e.clientY / window.innerHeight) * 2 - 1;
      }, { passive: true, signal });
    }
    root.classList.add('is-live');
    const io = new IntersectionObserver((entries) => {
      const now = entries[entries.length - 1];
      seen = now.isIntersecting;
      facing = now.intersectionRatio >= 0.6;
      if (seen) wake(); else { window.cancelAnimationFrame(raf); raf = 0; }
    }, { threshold: [0.12, 0.6] });
    io.observe(stage);
    signal.addEventListener('abort', () => io.disconnect(), { once: true });
  };

  if (!calm) {
    const soon = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      soon.disconnect();
      void start();
    }, { rootMargin: '300px 0px' });
    soon.observe(stage);
    signal.addEventListener('abort', () => soon.disconnect(), { once: true });
  }

  end = () => {
    ctl.abort();
    window.cancelAnimationFrame(raf);
    field?.end();
    canvas?.remove();
    photo.remove();
    root.classList.remove('is-live');
    end = null;
  };
}

const w = window as Window & { __lightField?: boolean };
if (!w.__lightField) {
  w.__lightField = true;
  document.addEventListener('astro:before-swap', () => end?.());
  document.addEventListener('astro:after-swap', init);
}
init();
