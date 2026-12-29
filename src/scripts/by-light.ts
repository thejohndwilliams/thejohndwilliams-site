// Draws a photograph coming up out of black by its own light: a lamp from its
// middle, a cloud from its brightest edge, and the dark around them last.
// Nothing is added to it: each point is either shown as it was printed or held
// back. Home rolls its photographs through with it (stage.ts); every other
// opening comes up once and is then the plain photograph (rise.ts).
const VERT = '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D photo; uniform vec4 box; uniform float tall, shown, heart; uniform vec4 paper;
out vec4 o;
const vec3 Y=vec3(.299,.587,.114);
float noise(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  vec2 p=vec2(gl_FragCoord.x,tall-gl_FragCoord.y), uv=(p-box.xy)/box.zw;
  vec3 c=texture(photo,uv).rgb; // before any return, or the last column reads a far smaller copy
  if(paper.a>.5&&(uv!=clamp(uv,0.,1.))){o=vec4(0.);return;}
  if(shown>.999){o=vec4(c,1.);return;}
  float tone=mix(dot(c,Y),max(c.r,max(c.g,c.b)),.5), near=0.;
  for(float l=5.;l<10.;l++) near+=dot(textureLod(photo,uv,l).rgb,Y)*.2;
  if(paper.a>.5){tone=1.-dot(c,Y);near=1.-near;}
  float order=(tone*.3+near*.7)/heart, gate=mix(1.,-.3,pow(shown,.8));
  float k=smoothstep(gate,gate+.3,order);
  if(paper.a>.5){o=vec4(c,k);return;}
  o=vec4(max(vec3(0.),c*k+(noise(p)-.5)/255.*step(.002,k)),1.);
}`;

export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const soft = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
export type Box = [x: number, y: number, w: number, h: number];
export interface Lit { tex: WebGLTexture; heart: number }

let small: CanvasRenderingContext2D | undefined;
/** Where the light begins: the brightest place once the photograph is seen small. */
function heartOf(img: HTMLImageElement, onPaper = false): number {
  small ??= Object.assign(document.createElement('canvas'), { width: 64, height: 64 }).getContext('2d', { willReadFrequently: true })!;
  small.drawImage(img, 0, 0, 64, 64);
  const d = small.getImageData(0, 0, 64, 64).data;
  let tone = Float32Array.from({ length: 4096 }, (_, i) => (0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2]) / 1275);
  if (onPaper) tone = tone.map((x) => 0.2 - x);
  const near = new Float32Array(4096);
  for (let s = 64; s >= 4; s /= 2) {
    const from = tone, half = s / 2;
    for (let i = 0; i < 4096; i++) near[i] += from[Math.floor(((i >> 6) * s) / 64) * s + Math.floor(((i & 63) * s) / 64)];
    tone = Float32Array.from({ length: half * half }, (_, i) => {
      const at = 2 * s * Math.floor(i / half) + 2 * (i % half);
      return (from[at] + from[at + 1] + from[at + s] + from[at + s + 1]) / 4;
    });
  }
  return 0.3 + 0.7 * Math.max(...near);
}

/** Where the photograph lies in a frame `w` by `h`, as the page itself lays it (object-fit: cover, or contain). */
export function lie(img: HTMLImageElement, w: number, h: number): Box {
  const { objectFit, objectPosition } = getComputedStyle(img);
  const r = img.naturalWidth / img.naturalHeight, pw = (objectFit === 'contain' ? Math.min : Math.max)(w, h * r), ph = pw / r;
  const [x, y] = objectPosition.split(' ').map((v) => parseFloat(v) / 100);
  return [(w - pw) * x, (h - ph) * y, pw, ph];
}

/** With `paper` it is the other way about: the photograph comes down onto paper,
 *  its shadows first and its whites last, as a print does in the tray (Summer). */
export function byLight(canvas: HTMLCanvasElement, paper?: [number, number, number]) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  const shader = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  // Where two lights meet, the brighter shows, as in one exposure.
  gl.enable(gl.BLEND);
  if (paper) gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
  else gl.blendEquation(gl.MAX);
  const [r, g, b] = paper ?? [0, 0, 0];
  gl.clearColor(r, g, b, 1);
  gl.clear(gl.COLOR_BUFFER_BIT); // never a black box on paper before the first photograph
  const u = Object.fromEntries(['box', 'tall', 'shown', 'heart', 'paper'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  gl.uniform4f(u.paper, 0, 0, 0, paper ? 1 : 0);
  // Without a graphics card the processor draws every point, so it starts with fewer.
  const named = gl.getExtension('WEBGL_debug_renderer_info');
  const bare = !!named && /swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(named.UNMASKED_RENDERER_WEBGL)));
  let slow = 0, scale = bare ? 0.5 : 1;

  return {
    /** Black, at the size of the frame. */
    size(w: number, h: number, whole = false) {
      const ratio = Math.min(2, devicePixelRatio || 1) * (whole ? 1 : scale);
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
    /** A computer that draws slowly gets fewer points while the light moves. True when the size must be taken again. */
    tooSlow(gap: number) {
      slow = gap > 40 ? slow + 1 : 0;
      if (slow < 3 || scale <= 0.25) return false;
      scale /= 2;
      slow = 0;
      return true;
    },
    coarse: () => scale < 1,
    load(img: HTMLImageElement, old?: WebGLTexture | null): Lit {
      if (old) gl.deleteTexture(old);
      const heart = heartOf(img, !!paper), tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      return { tex, heart };
    },
    dark() {
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(u.tall, canvas.height);
    },
    /** One photograph, `shown` from 0 (black) to 1 (whole). */
    draw(p: Lit, box: Box, shown: number) {
      gl.bindTexture(gl.TEXTURE_2D, p.tex);
      gl.uniform4f(u.box, ...box);
      gl.uniform1f(u.shown, shown);
      gl.uniform1f(u.heart, p.heart);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    free: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}
