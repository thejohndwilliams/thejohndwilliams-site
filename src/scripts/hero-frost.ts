/**
 * The opening (John, 2026-12-26). Home arrives as light behind frosted glass
 * and clears from the photograph's brightest point outward, once. When it has
 * opened, the pane is removed and the photograph stands untouched.
 *
 * The frost is not a tint. Two blurs of the photograph itself, taken in
 * linear light with the highlights allowed to spill, are mixed back into the
 * sharp frame by how clear the glass is at each point. A pointer over the pane
 * clears it sooner; scrolling or typing hurries it.
 *
 * Under the frost the hour may change: index.astro still chooses the visitor's
 * hour and commits it once, and the frost dissolves to the new light before it
 * opens.
 *
 * Live glass is for a pointer and a real graphics card. Phones, software
 * graphics and pages without script get the same opening from two stills and
 * CSS (home.css), which costs the main thread nothing. Reduced motion, reduced
 * transparency and any later visit in the same page life get the photograph
 * alone. A background tab waits until it is looked at.
 */
import { prefersReducedMotion } from '../lib/motion';

export const GW = 96;
export const GH = 54;
const BW = 480;
const HOLD = 350;
const SPREAD = 1550;
const SOFT = 1650;
const TURN = 1300;

const VERT = `#version 300 es
out vec2 u;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);u=p*.5+.5;gl_Position=vec4(p,0,1);}`;
const HEAD = `#version 300 es
precision highp float;in vec2 u;out vec4 o;
vec3 lin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 enc(vec3 c){c=max(c,0.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
`;
const BASE = `uniform sampler2D t;uniform vec4 fit;
void main(){vec3 c=lin(texture(t,vec2(u.x,1.-u.y)*fit.xy+fit.zw).rgb);float l=max(c.r,max(c.g,c.b));o=vec4(c*(1.+5.*l*l*l),1);}`;
const BLUR = `uniform sampler2D t;uniform vec2 d;
void main(){vec3 s=vec3(0);float w=0.;for(int i=-12;i<=12;i++){float x=float(i)/5.;float g=exp(-.5*x*x);s+=texture(t,u+d*x).rgb*g;w+=g;}o=vec4(s/w,1);}`;
const PANE = `uniform sampler2D t,b1,b2,b3,p2,p3,f;uniform vec4 fit;uniform vec2 res,cell;uniform float turn,kind;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),k=fract(p);k=k*k*(3.-2.*k);return mix(mix(h(i),h(i+vec2(1,0)),k.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),k.x),k.y);}
float ice(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
// Undo the highlight lift: a flat tone returns unchanged, only spilled light shows.
vec3 tm(vec3 c){float M=max(c.r,max(c.g,c.b)),x=min(M,1.);for(int i=0;i<5;i++){float q=x*x*x;x-=(x*(1.+5.*q)-M)/(1.+20.*q);}return c*(x/max(M,1e-5));}
float field(vec2 p){vec2 e=.75*cell;return(texture(f,p+e).r+texture(f,p-e).r+texture(f,p+vec2(e.x,-e.y)).r+texture(f,p+vec2(-e.x,e.y)).r)*.25;}
// Glass blocks and reeded glass (/beyond/): each cell is a lens that turns the
// view inside it, softens it a little, and catches light along its edges. A
// block clears whole; a reed clears along its length.
vec3 seen(vec2 v,float k,vec3 s){vec3 A=tm(texture(b1,v).rgb),B=tm(texture(b2,v).rgb),C=tm(texture(b3,v).rgb);return k<1.?mix(s,A,k):k<2.?mix(A,B,k-1.):mix(B,B*.55+C*.45,k-2.);}
vec3 lens(){
 bool reed=kind>1.5;float n0=reed?46.:7.;vec2 size=reed?vec2(res.x/n0,res.y):vec2(res.y/n0);
 vec2 g=u*res/size;if(!reed)g.x+=.5*fract(res.x/size.x);vec2 id=floor(g),f0=fract(g)-.5;
 vec2 mid=(id+.5)*size/res;if(!reed)mid.x-=.5*fract(res.x/size.x)*size.x/res.x;else mid.y=u.y;
 float c=smoothstep(.16,.62,field(reed?vec2(mid.x,u.y):mid));
 vec2 bend=reed?vec2(sin(f0.x*3.14159)*.95*size.x/res.x,0.):f0*(-.35+1.5*dot(f0,f0))*size/res;
 vec2 v=u-(reed?bend*2.1:bend*1.5)*(1.-c)+(vec2(h(floor(u*res)),h(floor(u*res)+71.3))-.5)*(1.-c)*vec2(.004,.004*res.x/res.y);
 vec3 s=lin(texture(t,vec2(v.x,1.-v.y)*fit.xy+fit.zw).rgb);
 vec3 o0=seen(v,(1.-c)*(reed?1.15:1.9),s);
 vec2 e=reed?vec2(.5-abs(f0.x),.5):vec2(.5)-abs(f0);float w0=1.4*max(res.x,1.)/1500.;
 float rim=1.-smoothstep(0.,w0*2.4,min(e.x*size.x,reed?9.:e.y*size.y));
 vec3 near=tm(texture(b2,u).rgb);
 float lit=reed?.5-.5*f0.x*2.:.5+.5*sign(f0.y*step(e.y,e.x)-f0.x*step(e.x,e.y));
 o0*=1.+(1.-c)*(reed?.30*f0.x:.16*f0.y);
 o0+=near*rim*(.18+.75*lit)*(reed?.22:.8)*mix(.35,1.,1.-c);
 return o0*(1.-(reed?0.:.25*rim*(1.-lit)));
}
void main(){
 if(kind>.5){vec3 k=lens();if(turn<1.){vec3 P=tm(texture(p2,u).rgb)*.55+tm(texture(p3,u).rgb)*.45;k=mix(P,k,turn);}o=vec4(enc(min(k,1.))+(h(u*res+3.)-.5)*.014,1);return;}
 vec2 px=u*res;float c0=field(u);float g0=ice(px/26.)-.5,g1=ice(px/5.)-.5;float edge=4.*c0*(1.-c0);
 float c=smoothstep(.10,.92,c0+(g0*.15+g1*.03)*edge);float fr=1.-c;
 vec3 s=lin(texture(t,vec2(u.x,1.-u.y)*fit.xy+fit.zw).rgb);
 vec2 v=u+(vec2(h(floor(px)),h(floor(px)+71.3))-.5)*fr*vec2(.010,.010*res.x/res.y);
 vec3 A=tm(texture(b1,v).rgb),B=tm(texture(b2,v).rgb),C=tm(texture(b3,v).rgb);
 float k=fr*3.;vec3 g=k<1.?mix(s,A,k):k<2.?mix(A,B,k-1.):mix(B,B*.55+C*.45,k-2.);
 if(turn<1.){vec3 P=tm(texture(p2,v).rgb)*.55+tm(texture(p3,v).rgb)*.45;g=mix(P,g,turn);}
 g*=1.+fr*(g1*.16+g0*.12);
 o=vec4(enc(min(g,1.))+(h(px+3.)-.5)*fr*.022,1);
}`;

let opened = false;
let stop: (() => void) | null = null;

type Prog = { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null };

export function makeGlass(canvas: HTMLCanvasElement, host: HTMLElement) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;

  const program = (frag: string): Prog | null => {
    const p = gl.createProgram();
    if (!p) return null;
    for (const [type, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, HEAD + frag]] as Array<[number, string]>) {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, text);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    const cache = new Map<string, WebGLUniformLocation | null>();
    return { p, u: (n) => { if (!cache.has(n)) cache.set(n, gl.getUniformLocation(p, n)); return cache.get(n) ?? null; } };
  };
  const base = program(BASE);
  const blur = program(BLUR);
  const pane = program(PANE);
  if (!base || !blur || !pane) return null;

  const texture = (w = 0, h = 0) => {
    const t = gl.createTexture() as WebGLTexture;
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  gl.bindVertexArray(gl.createVertexArray());
  const fb = gl.createFramebuffer();
  const photo = texture();
  const fieldTex = texture();
  const bytes = new Uint8Array(GW * GH);
  let W = 1;
  let H = 1;
  let fit = [1, 1, 0, 0];
  let now: WebGLTexture[] = [];
  let was: WebGLTexture[] = [];

  const bind = (p: Prog, name: string, unit: number, t: WebGLTexture) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform1i(p.u(name), unit);
  };
  const draw = (p: Prog, to: WebGLTexture | null, w: number, h: number, set: () => void) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? fb : null);
    if (to) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0);
    gl.viewport(0, 0, w, h);
    gl.useProgram(p.p);
    set();
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  return {
    fit: () => fit,
    aspect: () => W / H,
    load(img: HTMLImageElement) {
      const d = Math.min(window.devicePixelRatio || 1, 1.75);
      W = canvas.width = Math.max(2, Math.round(host.clientWidth * d));
      H = canvas.height = Math.max(2, Math.round(host.clientHeight * d));
      const ca = W / H;
      const ia = img.naturalWidth / img.naturalHeight;
      fit = ca > ia ? [1, ia / ca, 0, (1 - ia / ca) / 2] : [ca / ia, 1, (1 - ca / ia) / 2, 0];
      gl.bindTexture(gl.TEXTURE_2D, photo);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      was.forEach((t) => gl.deleteTexture(t));
      was = now;
      const bh = Math.max(2, Math.round(BW / ca));
      const [src, tmp, a, b, c] = [0, 1, 2, 3, 4].map(() => texture(BW, bh));
      draw(base, src, BW, bh, () => { bind(base, 't', 0, photo); gl.uniform4fv(base.u('fit'), fit); });
      const pass = (from: WebGLTexture, to: WebGLTexture, s: number) => {
        draw(blur, tmp, BW, bh, () => { bind(blur, 't', 0, from); gl.uniform2f(blur.u('d'), s / BW, 0); });
        draw(blur, to, BW, bh, () => { bind(blur, 't', 0, tmp); gl.uniform2f(blur.u('d'), 0, s / bh); });
      };
      pass(src, a, 3);
      pass(a, b, 9);
      pass(b, c, 24);
      gl.deleteTexture(src);
      gl.deleteTexture(tmp);
      now = [a, b, c];
      if (!was.length) was = [];
    },
    paint(clear: Float32Array, turn: number, kind = 0) {
      for (let i = 0; i < clear.length; i += 1) bytes[i] = clear[i] * 255;
      gl.bindTexture(gl.TEXTURE_2D, fieldTex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, GW, GH, 0, gl.RED, gl.UNSIGNED_BYTE, bytes);
      draw(pane, null, W, H, () => {
        bind(pane, 't', 0, photo);
        bind(pane, 'b1', 1, now[0]);
        bind(pane, 'b2', 2, now[1]);
        bind(pane, 'b3', 3, now[2]);
        bind(pane, 'p2', 4, was[1] || now[1]);
        bind(pane, 'p3', 5, was[2] || now[2]);
        bind(pane, 'f', 6, fieldTex);
        gl.uniform4fv(pane.u('fit'), fit);
        gl.uniform2f(pane.u('res'), W, H);
        gl.uniform2f(pane.u('cell'), 1 / GW, 1 / GH);
        gl.uniform1f(pane.u('turn'), turn);
        gl.uniform1f(pane.u('kind'), kind);
      });
    },
    end() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}

/** Where the light is: the centre of the brightest part of the frame as cropped. */
function brightest(img: HTMLImageElement, fit: number[]): [number, number] {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 40;
  const x = c.getContext('2d', { willReadFrequently: true });
  if (!x) return [0.5, 0.5];
  const { naturalWidth: w, naturalHeight: h } = img;
  x.drawImage(img, fit[2] * w, fit[3] * h, fit[0] * w, fit[1] * h, 0, 0, 64, 40);
  const d = x.getImageData(0, 0, 64, 40).data;
  let s = 0;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < 2560; i += 1) {
    const l = ((d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255) ** 8;
    s += l;
    sx += l * ((i % 64) + 0.5);
    sy += l * (Math.floor(i / 64) + 0.5);
  }
  return s > 0 ? [sx / s / 64, 1 - sy / s / 40] : [0.5, 0.5];
}

const until = (el: EventTarget, name: string, ms: number, signal: AbortSignal) =>
  new Promise<void>((done) => {
    const t = window.setTimeout(done, ms);
    el.addEventListener(name, () => { window.clearTimeout(t); done(); }, { once: true, signal });
    signal.addEventListener('abort', () => { window.clearTimeout(t); done(); }, { once: true });
  });

/** The CSS opening: hold it until the photograph is there, then let it run. */
async function openStill(host: HTMLElement, pane: HTMLElement, img: HTMLImageElement) {
  const ctl = new AbortController();
  const { signal } = ctl;
  const gone = () => { ctl.abort(); opened = true; stop = null; pane.remove(); };
  stop = gone;
  pane.classList.remove('is-live');
  pane.classList.add('is-waiting');
  pane.querySelector('.is-near')?.addEventListener('animationend', gone, { once: true, signal });
  if (!img.complete) await until(img, 'load', 6000, signal);
  await img.decode().catch(() => {});
  if (signal.aborted) return;
  if (img.dataset.hour === 'pending') {
    // The stills are of midday. Let them go, and the hour dissolve in the open.
    host.classList.remove('is-frosted');
    pane.classList.add('is-early', 'is-open');
    window.setTimeout(gone, 1650);
    return;
  }
  pane.classList.remove('is-waiting');
}

async function open(host: HTMLElement, pane: HTMLElement, img: HTMLImageElement) {
  const ctl = new AbortController();
  const { signal } = ctl;
  let raf = 0;
  let glass: ReturnType<typeof makeGlass> = null;
  // `early`: the glass is still frosted, so the pane itself dissolves slowly.
  const finish = (early = false) => {
    if (signal.aborted) return;
    ctl.abort();
    window.cancelAnimationFrame(raf);
    opened = true;
    stop = null;
    host.classList.remove('is-frosted');
    pane.classList.toggle('is-early', early);
    pane.classList.add('is-open');
    window.setTimeout(() => { pane.remove(); glass?.end(); }, early ? 1650 : 520);
  };
  stop = () => {
    ctl.abort();
    window.cancelAnimationFrame(raf);
    glass?.end();
    pane.remove();
    stop = null;
  };

  host.classList.add('is-frosted');
  pane.classList.add('is-live');
  let haste = 1;
  const hurry = () => { haste = 3; };
  window.addEventListener('wheel', hurry, { passive: true, signal });
  window.addEventListener('touchmove', hurry, { passive: true, signal });
  window.addEventListener('keydown', hurry, { signal });
  let at: [number, number] | null = null;
  host.addEventListener('pointermove', (e) => {
    const r = host.getBoundingClientRect();
    at = [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height];
  }, { passive: true, signal });

  if (document.readyState !== 'complete') await until(window, 'load', 6000, signal);
  await img.decode().catch(() => {});
  if (signal.aborted) return;
  if (!img.naturalWidth || document.hidden) { finish(true); return; }

  const canvas = document.createElement('canvas');
  canvas.className = 'hero-frost__glass';
  try {
    glass = makeGlass(canvas, host);
    glass?.load(img);
  } catch {
    glass = null;
  }
  if (!glass) {
    ctl.abort();
    void openStill(host, pane, img);
    return;
  }
  const g = glass;

  const timed = new Float32Array(GW * GH);
  const melt = new Float32Array(GW * GH);
  const clear = new Float32Array(GW * GH);
  let light = brightest(img, g.fit());
  let turn = 1;
  g.paint(clear, 1);
  pane.appendChild(canvas);

  // The hour may be about to change under the glass.
  const turning = img.dataset.hour === 'pending';
  let ready = !turning;
  if (turning) {
    void until(img, 'hero-slot-commit', 5000, signal).then(async () => {
      if (signal.aborted) return;
      await img.decode().catch(() => {});
      if (signal.aborted) return;
      g.load(img);
      light = brightest(img, g.fit());
      turn = 0;
      ready = true;
    });
  }

  let last = performance.now();
  let clock = -HOLD;
  let frames = 0;
  let slow = 0;
  const step = (t: number) => {
    if (signal.aborted) return;
    const raw = t - last;
    const dt = Math.min(50, raw);
    last = t;
    frames += 1;
    if (frames > 3 && raw > 70) slow += 1;
    if (slow > 6) { finish(true); return; }
    if (turn < 1) turn = Math.min(1, turn + (dt / TURN) * haste);
    if (ready && turn > 0.6) clock += dt * haste;
    const as = g.aspect();
    let done = ready && turn >= 1;
    const pour = at ? Math.min(1, (6 * dt) / 1000) : 0;
    for (let j = 0; j < GH; j += 1) {
      for (let i = 0; i < GW; i += 1) {
        const k = j * GW + i;
        const x = (i + 0.5) / GW;
        const y = (j + 0.5) / GH;
        const dx = (x - light[0]) * as;
        const dy = y - light[1];
        let v = (clock - Math.sqrt(dx * dx + dy * dy) * SPREAD) / SOFT;
        v = v < 0 ? 0 : v > 1 ? 1 : v;
        timed[k] = v * v * (3 - 2 * v);
        if (pour && at) {
          const px = (x - at[0]) * as;
          const py = y - at[1];
          melt[k] += (1 - melt[k]) * pour * Math.exp(-(px * px + py * py) / 0.05);
        }
        clear[k] = timed[k] > melt[k] ? timed[k] : melt[k];
        if (timed[k] < 1) done = false;
      }
    }
    g.paint(clear, turn);
    if (done) { finish(); return; }
    raf = window.requestAnimationFrame(step);
  };
  raf = window.requestAnimationFrame(step);
}

export function initHeroFrost(): void {
  stop?.();
  const host = document.querySelector<HTMLElement>('[data-frost]');
  const pane = host?.querySelector<HTMLElement>('.hero-frost');
  const img = host?.querySelector<HTMLImageElement>('#hero-img');
  if (!host || !pane || !img) return;
  const still =
    opened ||
    prefersReducedMotion() ||
    window.matchMedia('(prefers-reduced-transparency: reduce)').matches;
  if (still) {
    opened = true;
    pane.remove();
    return;
  }
  // Opened in a background tab: hold the frost until someone is looking.
  if (document.hidden) {
    pane.classList.add('is-waiting');
    const seen = () => {
      if (document.hidden) return;
      document.removeEventListener('visibilitychange', seen);
      initHeroFrost();
    };
    document.addEventListener('visibilitychange', seen);
    stop = () => { document.removeEventListener('visibilitychange', seen); stop = null; pane.classList.remove('is-waiting'); };
    return;
  }
  // This script arrived after the stills began to clear: let them finish.
  const near = pane.querySelector('.is-near');
  const begun = near?.getAnimations?.()[0]?.currentTime;
  if (typeof begun === 'number' && begun > 1400) {
    opened = true;
    if (near?.getAnimations().some((a) => a.playState === 'running')) near.addEventListener('animationend', () => pane.remove(), { once: true });
    else pane.remove();
    return;
  }
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) void open(host, pane, img);
  else void openStill(host, pane, img);
}

export const closeHeroFrost = (): void => { stop?.(); };
