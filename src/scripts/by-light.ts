// Draws a photograph coming up out of black by its own light: a lamp from its
// middle, a cloud from its brightest edge, and the dark around them last.
// Nothing is added to it: each point is either shown as it was printed or held
// back. Home rolls its photographs through with it (stage.ts); every other
// opening comes up once and is then the plain photograph (rise.ts).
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

export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const soft = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
export type Box = [x: number, y: number, w: number, h: number];
export interface Lit { tex: WebGLTexture; heart: number }

let small: CanvasRenderingContext2D | undefined;
/** Where the light begins: the brightest place once the photograph is seen small. */
function heartOf(img: HTMLImageElement): number {
  small ??= Object.assign(document.createElement('canvas'), { width: 64, height: 64 }).getContext('2d', { willReadFrequently: true })!;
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
}

/** Where the photograph lies in a frame `w` by `h`, as the page itself lays it (object-fit: cover). */
export function lie(img: HTMLImageElement, w: number, h: number): Box {
  const r = img.naturalWidth / img.naturalHeight, pw = Math.max(w, h * r), ph = pw / r;
  const [x, y] = getComputedStyle(img).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
  return [(w - pw) * x, (h - ph) * y, pw, ph];
}

export function byLight(canvas: HTMLCanvasElement) {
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
  gl.blendEquation(gl.MAX);
  gl.clearColor(0, 0, 0, 1);
  const u = Object.fromEntries(['box', 'tall', 'shown', 'heart'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  let slow = 0, scale = 1;

  return {
    /** Black, at the size of the frame. */
    size(w: number, h: number, whole = false) {
      const ratio = Math.min(2, devicePixelRatio || 1) * (whole ? 1 : scale);
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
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
      const heart = heartOf(img), tex = gl.createTexture()!;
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
