/**
 * PUTS A PAINTED ATTACK'S LIST ON SCREEN (2026-12-30). It draws inside the shared Pixi overlay with the overlay's own WebGL
 * context, through one Pixi `RenderContainer`, so there is no second canvas and the attack is in the same frame as everything
 * else. Three small programs, built once per context:
 *  - LIGHT: every glow, spark, flame, ring, star and ribbon of one palette in one draw call, shaped by a shared noise picture.
 *  - PICTURES: painted art and the portraits' own art, with a tint, a recolour, a squash and a soft edge.
 *  - LIQUID: every drop is added into a half-size height map, then the map is lit like glossy fluid. Drops merge, stretch into
 *    threads and break apart on their own, which is what replaced the old flat splash picture (owner 2026-12-30).
 *
 * Pixi keeps its own record of the context's state, so `draw` puts the framebuffer and viewport back and then clears that
 * record (`forgetState`); the next Pixi draw binds what it needs again. A lost context makes a new overlay, and with it a new
 * painter (they are kept per context).
 */
import type { Matrix, Renderer, WebGLRenderer } from 'pixi.js';
import { pictureSource, pictureStamp } from './paintArt';
import { PALETTES, type LiquidId, type PaintCommand, type PaintList, type PaletteId, type PictureId } from './paintList';
import { R, clamp, lerp } from './paintMath';

type GL = WebGL2RenderingContext;
interface Program { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }

const RAMP = 'vec3 ramp(float h){h=clamp(h,0.,1.)*4.;vec3 c=mix(pal[0],pal[1],smoothstep(0.,1.,h));c=mix(c,pal[2],smoothstep(1.,2.,h));c=mix(c,pal[3],smoothstep(2.,3.,h));return mix(c,pal[4],smoothstep(3.,4.,h));}';
/** World units to clip space: `view` is the scene's own zoom and offset. */
const PLACE = 'vec4 place(vec2 v){v=v*view.x+view.yz;return vec4(v.x/res.x*2.-1.,1.-v.y/res.y*2.,0.,1.);}';

const LIGHT_VS = `#version 300 es
in vec4 a;in vec4 b;in vec4 c;uniform vec2 res;uniform vec3 view;${PLACE}
out vec2 uv;flat out float kind;out float heat;out float alpha;flat out float add;flat out float seed;out vec3 p;
void main(){gl_Position=place(a.xy);uv=a.zw;kind=b.x;heat=b.y;alpha=b.z;add=b.w;seed=c.x;p=c.yzw;}`;
const LIGHT_FS = `#version 300 es
precision highp float;in vec2 uv;flat in float kind;in float heat;in float alpha;flat in float add;flat in float seed;in vec3 p;
uniform sampler2D nz;uniform vec3 pal[5];out vec4 o;
${RAMP}
vec4 N(vec2 q){return texture(nz,q);}
void main(){int k=int(kind+.5);vec2 s=vec2(fract(seed*7.13),fract(seed*3.71));float d=length(uv),a=0.,h=heat;vec3 c=vec3(0.);
if(k==0){a=exp(-d*d*4.2)*smoothstep(1.,.7,d);c=ramp(h);}
else if(k==1){float t=uv.x*.5+.5;float w=mix(.12,1.,t*t);float y=abs(uv.y)/w;a=smoothstep(1.,.25,y)*smoothstep(0.,.35,t)*smoothstep(1.,.86,t);c=ramp(h*mix(.45,1.,t)+.3*smoothstep(.5,0.,y)*t);}
else if(k==2){vec2 q=uv*p.y*.2+s+vec2(0.,p.z);float n=N(q+(N(q*1.7+.3).rg-.5)*.16).r;float f=N(uv*p.y*.55+s*2.+vec2(0.,p.z*1.8)).g;float v=(1.-d)*1.2+(n-.5)*1.3+(f-.5)*.16-p.x*1.45;v*=smoothstep(1.,.75,d);a=smoothstep(.0,.3,v)*(1.-smoothstep(.42,.8,p.x));c=ramp(clamp(v*.85,0.,.6)+h*.52-.07);}
else if(k==4){float an=atan(uv.y,uv.x)/6.2832;float n=N(vec2(an*2.+s.x,d*.5+p.z)).r;float w=p.x*(.6+n);float e=abs(d-.82+(n-.5)*.1);a=smoothstep(w,w*.15,e)*smoothstep(p.y-.15,p.y+.1,n+.25);c=ramp(h-.35*e/w);}
else if(k==6){float t=uv.x,y=uv.y;vec2 q=vec2(t*p.y-p.z,y*.2)+s;float n=N(q+(N(q*1.9).rg-.5)*.12).r;float f=N(vec2(t*p.y*2.3-p.z*1.7,y*.5)+s*1.7).g;float v=(1.-abs(y))*1.1+(n-.5)*1.3*(.35+abs(y))+(f-.5)*.4-p.x*1.5;a=smoothstep(0.,.16,v)*smoothstep(1.,.86,abs(y));c=ramp(clamp(v*.8,0.,.6)+h*.55-.16);}
else{float an=atan(uv.y,uv.x);float n=N(vec2(an*.6366+s.x,s.y)).g;float r=pow(max(0.,1.-d/(.25+n*.95)),1.7);a=clamp(r*1.5+exp(-d*d*22.),0.,1.)*smoothstep(1.,.8,d);c=ramp(h-.25*d);}
a*=alpha;o=vec4(c*a,a*(1.-add));}`;

const IMAGE_VS = `#version 300 es
in vec2 a;uniform vec2 res,pos;uniform vec4 mt;uniform vec3 view;${PLACE}
out vec2 uv;void main(){uv=a*.5+.5;gl_Position=place(vec2(a.x*mt.x+a.y*mt.z,a.x*mt.y+a.y*mt.w)+pos);}`;
const IMAGE_FS = `#version 300 es
precision highp float;in vec2 uv;uniform sampler2D t;uniform vec4 tint,z;uniform vec3 k,mul,pal[5];uniform float bias;out vec4 o;
${RAMP}
void main(){vec4 c=texture(t,uv,bias);float A=max(c.a,.001);vec3 m=c.rgb/A;float l=dot(m,vec3(.35,.5,.15));m=mix(m,ramp(l*1.05+k.z),k.y);m*=mul;m=mix(m,tint.rgb,tint.a);
float a=c.a;if(z.y>0.){float d=length(uv-.5)*2.;a*=1.-smoothstep(z.y-.01,z.y+.01,d);}
a*=smoothstep(z.z-.004,z.z+.004,uv.x)*(1.-smoothstep(z.w-.004,z.w+.004,uv.x));
a*=k.x;o=vec4(m*a,a);}`;

const DROP_VS = `#version 300 es
in vec4 a;in vec2 b;uniform vec2 res;uniform vec3 view;${PLACE}
out vec2 uv;out vec2 w;void main(){gl_Position=place(a.xy);uv=a.zw;w=b;}`;
const DROP_FS = `#version 300 es
precision highp float;in vec2 uv;in vec2 w;out vec4 o;void main(){float d=1.-dot(uv,uv);if(d<=0.)discard;d*=d;o=vec4(d*w.x,d*w.x*w.y,0,1);}`;
const LIQUID_VS = `#version 300 es
in vec2 a;out vec2 uv;void main(){uv=a*.5+.5;gl_Position=vec4(a,0,1);}`;
const LIQUID_FS = `#version 300 es
precision highp float;in vec2 uv;uniform sampler2D h,nz;uniform vec2 px;uniform float al,t,bub,wide;uniform vec3 deep,mid,hot;out vec4 o;
float f(vec2 p){float v=texture(h,p).r;return 1.-exp(-max(v-.22,0.)*.85);}
void main(){vec4 T=texture(h,uv);float v=T.r,ht=T.g/max(v,.001);float s=smoothstep(.26,.34,v);float sh=smoothstep(.16,.8,texture(h,uv+px*vec2(-11.,17.)).r)*.42;
if(s+sh<.004)discard;
vec2 e=px*2.2;float H=f(uv);vec2 g=vec2(f(uv+vec2(e.x,0.))-f(uv-vec2(e.x,0.)),f(uv+vec2(0.,e.y))-f(uv-vec2(0.,e.y)));
vec2 q=uv*vec2(wide,1.);float n1=texture(nz,q*1.6+vec2(t*.05,0.)).r,n2=texture(nz,q*1.6+vec2(.013,0.)+vec2(t*.05,0.)).r,n3=texture(nz,q*1.6+vec2(0.,.013)+vec2(t*.05,0.)).r;
vec3 N=normalize(vec3(-g.x*2.6-(n2-n1)*.55*H,g.y*2.6-(n3-n1)*.55*H,.42));
vec3 L=normalize(vec3(-.5,.68,.55));float df=dot(N,L);
vec3 c=mix(deep,mid,smoothstep(.02,.55,H)*.75+.25*smoothstep(-.2,.7,df));
c=mix(c,hot,smoothstep(.35,1.,df)*.55*smoothstep(.1,.5,H));
c+=mid*pow(max(0.,dot(N,normalize(vec3(.6,-.7,.25)))),2.)*.55;
c=mix(c,hot*1.05,ht*.75);
float cell=texture(nz,q*5.+n1*.2).g;c=mix(c,deep*1.2,bub*smoothstep(.62,.72,cell)*.45*H);c+=hot*bub*smoothstep(.70,.76,cell)*.35*H;
float fr=pow(1.-N.z,2.2);c=mix(c,deep*.55,fr*.62*(1.-smoothstep(.3,.9,df)));
vec3 R=reflect(vec3(0.,0.,-1.),N);float sp=pow(max(0.,dot(R,L)),38.);float win=smoothstep(.80,.88,dot(R,normalize(vec3(-.35,.8,.45))))*.35;
c+=vec3(1.,1.,.96)*(sp*1.15+win);
float a=s*mix(.80,.98,smoothstep(.0,.35,H));vec3 pc=c*a;float A=a+sh*(1.-a);o=vec4(pc,A)*al;}`;

/** deep, middle and lit colours, and how much it bubbles. */
const LIQUIDS: Record<LiquidId, { deep: Float32Array; mid: Float32Array; hot: Float32Array; bubble: number }> = {
  juice: { deep: new Float32Array([0.7, 0.31, 0]), mid: new Float32Array([1, 0.74, 0.05]), hot: new Float32Array([1, 0.96, 0.58]), bubble: 0 },
  venom: { deep: new Float32Array([0, 0.24, 0.09]), mid: new Float32Array([0.13, 0.68, 0.07]), hot: new Float32Array([0.8, 1, 0.28]), bubble: 1 },
};

const NOISE = 256;
/** The shared noise picture: two octaves sets, tiling, in the red and green channels. */
export function noisePixels(): Uint8Array {
  const n = NOISE, out = new Uint8Array(n * n * 4);
  const octave = (per: number, sd: number): ((x: number, y: number) => number) => {
    const v = new Float32Array(per * per);
    for (let i = 0; i < v.length; i++) v[i] = R(i, sd);
    return (px, py) => {
      const x = (px * per) / n, y = (py * per) / n, xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const at = (i: number, j: number): number => v[(j % per) * per + (i % per)]!;
      return lerp(lerp(at(xi, yi), at(xi + 1, yi), sx), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), sx), sy);
    };
  };
  for (let ch = 0; ch < 2; ch++) {
    const base = ch ? 16 : 8, o = [0, 1, 2, 3].map((k) => octave(base << k, ch * 10 + k + 1)), f = new Float32Array(n * n);
    let mn = 9, mx = -9;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let s = 0, a = 0.55;
      for (const k of o) { s += k(x, y) * a; a *= 0.4; }
      f[y * n + x] = s; mn = Math.min(mn, s); mx = Math.max(mx, s);
    }
    for (let i = 0; i < f.length; i++) out[i * 4 + ch] = 255 * clamp(((f[i]! - mn) / (mx - mn)) * 1.12 - 0.06);
  }
  for (let i = 0; i < n * n; i++) out[i * 4 + 3] = 255;
  return out;
}

const paletteCache = new Map<PaletteId, Float32Array>();
function paletteOf(id: PaletteId): Float32Array {
  let p = paletteCache.get(id);
  if (!p) { p = new Float32Array(PALETTES[id].flatMap((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255))); paletteCache.set(id, p); }
  return p;
}

class Painter {
  private readonly light: Program;
  private readonly image: Program;
  private readonly drop: Program;
  private readonly liquid: Program;
  private readonly lightVao: WebGLVertexArrayObject;
  private readonly lightVb: WebGLBuffer;
  private readonly lightIb: WebGLBuffer;
  private vbSize = 0;
  private ibSize = 0;
  private readonly quadVao: WebGLVertexArrayObject;
  private readonly dropVao: WebGLVertexArrayObject;
  private readonly dropVb: WebGLBuffer;
  private dropSize = 0;
  private readonly noise: WebGLTexture;
  private readonly height: { tex: WebGLTexture; fb: WebGLFramebuffer; w: number; h: number };
  private readonly pictures = new Map<PictureId, { stamp: number; tex: WebGLTexture }>();
  private readonly view = new Float32Array(3);

  constructor(private readonly gl: GL) {
    this.light = this.build(LIGHT_VS, LIGHT_FS, ['a', 'b', 'c']);
    this.image = this.build(IMAGE_VS, IMAGE_FS, ['a']);
    this.drop = this.build(DROP_VS, DROP_FS, ['a', 'b']);
    this.liquid = this.build(LIQUID_VS, LIQUID_FS, ['a']);
    this.lightVao = gl.createVertexArray()!; this.lightVb = gl.createBuffer()!; this.lightIb = gl.createBuffer()!;
    gl.bindVertexArray(this.lightVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lightVb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.lightIb);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); }
    this.quadVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.dropVao = gl.createVertexArray()!; this.dropVb = gl.createBuffer()!;
    gl.bindVertexArray(this.dropVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.dropVb);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16);
    gl.bindVertexArray(null);
    this.unpack(false);
    this.noise = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.noise);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, NOISE, NOISE, 0, gl.RGBA, gl.UNSIGNED_BYTE, noisePixels());
    this.filters(gl.LINEAR, gl.REPEAT);
    this.height = this.heightMap();
  }

  private build(vs: string, fs: string, attribs: readonly string[]): Program {
    const gl = this.gl, p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
    }
    attribs.forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`painted attack shader: ${gl.getProgramInfoLog(p) ?? 'did not link'}`);
    const u: Program['u'] = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number; i < n; i++) {
      const name = gl.getActiveUniform(p, i)!.name;
      u[name.replace('[0]', '')] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  private filters(min: number, wrap: number): void {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  }

  private unpack(premultiply: boolean): void {
    const gl = this.gl;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }

  private heightMap(): Painter['height'] {
    const gl = this.gl, w = 800, h = 450, tex = gl.createTexture()!, fb = gl.createFramebuffer()!;
    // Drops add up past 1, so the map needs float colour; without it the liquid is a little flatter, never missing.
    const float = !!(gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float'));
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.filters(gl.LINEAR, gl.CLAMP_TO_EDGE);
    const was = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, was);
    return { tex, fb, w, h };
  }

  /** The picture on the GPU, uploaded the first time it is ready (and again when a hero's art changed). */
  private picture(id: PictureId): WebGLTexture | null {
    const stamp = pictureStamp(id), have = this.pictures.get(id);
    if (have && have.stamp === stamp) return have.tex;
    const src = pictureSource(id);
    if (!src) return have?.tex ?? null;
    const gl = this.gl, tex = have?.tex ?? gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    this.unpack(true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.filters(gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE);
    this.pictures.set(id, { stamp, tex });
    return tex;
  }

  /** `W` x `H`: the canvas in world units. `view`: the scene's zoom and offset, in world units. */
  draw(list: PaintList, W: number, H: number, zoom: number, ox: number, oy: number): void {
    const gl = this.gl;
    if (!list.commands.length) return;
    // Read back from the context's own record (no GPU wait): the canvas, or whatever Pixi is drawing into.
    const target = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const port = gl.getParameter(gl.VIEWPORT) as Int32Array;
    this.view[0] = zoom; this.view[1] = ox; this.view[2] = oy;
    // Pixi binds sampler objects, which override a texture's own filtering.
    gl.bindSampler(0, null); gl.bindSampler(1, null);
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST); gl.colorMask(true, true, true, true);
    gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.upload(list);
    for (const c of list.commands) {
      if (c.k === 'fx') this.drawLight(c, W, H);
      else if (c.k === 'im') this.drawImage(c, W, H);
      else this.drawLiquid(c, W, H, target, port);
    }
    gl.disable(gl.SCISSOR_TEST);
    gl.bindVertexArray(null);
  }

  private upload(list: PaintList): void {
    const gl = this.gl;
    gl.bindVertexArray(this.lightVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lightVb);
    if (this.vbSize !== list.verts.byteLength) { this.vbSize = list.verts.byteLength; gl.bufferData(gl.ARRAY_BUFFER, this.vbSize, gl.DYNAMIC_DRAW); }
    if (this.ibSize !== list.index.byteLength) { this.ibSize = list.index.byteLength; gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.ibSize, gl.DYNAMIC_DRAW); }
    if (list.nVerts) gl.bufferSubData(gl.ARRAY_BUFFER, 0, list.verts, 0, list.nVerts * 12);
    if (list.nIndex) gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, list.index, 0, list.nIndex);
    gl.bindVertexArray(null);
    if (!list.nBlobs) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dropVb);
    if (this.dropSize !== list.goo.byteLength) { this.dropSize = list.goo.byteLength; gl.bufferData(gl.ARRAY_BUFFER, this.dropSize, gl.DYNAMIC_DRAW); }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, list.goo, 0, list.nBlobs * 36);
  }

  private drawLight(c: Extract<PaintCommand, { k: 'fx' }>, W: number, H: number): void {
    const gl = this.gl, { p, u } = this.light;
    gl.useProgram(p); gl.bindVertexArray(this.lightVao);
    gl.uniform2f(u.res!, W, H); gl.uniform3fv(u.view!, this.view); gl.uniform3fv(u.pal!, paletteOf(c.pal));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.noise); gl.uniform1i(u.nz!, 0);
    gl.drawElements(gl.TRIANGLES, c.count, gl.UNSIGNED_INT, c.from * 4);
  }

  private drawImage(c: Extract<PaintCommand, { k: 'im' }>, W: number, H: number): void {
    const tex = this.picture(c.id);
    if (!tex) return;
    const gl = this.gl, { p, u } = this.image;
    gl.useProgram(p); gl.bindVertexArray(this.quadVao);
    gl.uniform2f(u.res!, W, H); gl.uniform3fv(u.view!, this.view); gl.uniform2f(u.pos!, c.x, c.y); gl.uniform4f(u.mt!, c.m[0], c.m[1], c.m[2], c.m[3]);
    gl.uniform4f(u.tint!, c.tc[0], c.tc[1], c.tc[2], c.flash); gl.uniform3f(u.k!, c.al, c.ramp, c.lift); gl.uniform4f(u.z!, 0, c.clip, c.x0, c.x1);
    gl.uniform1f(u.bias!, c.blur); gl.uniform3f(u.mul!, c.mul[0], c.mul[1], c.mul[2]); gl.uniform3fv(u.pal!, paletteOf(c.pal));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u.t!, 0);
    if (c.mode === 'add') gl.blendFunc(gl.ONE, gl.ONE); else if (c.mode === 'cut') gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (c.mode !== 'over') gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  private drawLiquid(c: Extract<PaintCommand, { k: 'pour' }>, W: number, H: number, target: WebGLFramebuffer | null, port: Int32Array): void {
    const gl = this.gl, G = this.height, v = this.view, S = LIQUIDS[c.liquid], b = c.box;
    const X = (x: number): number => (x * v[0]! + v[1]!) / W, Y = (y: number): number => (y * v[0]! + v[2]!) / H;
    const x0 = clamp(X(b[0])), x1 = clamp(X(b[2])), y0 = clamp(1 - Y(b[3])), y1 = clamp(1 - Y(b[1]));
    if (x1 <= x0 || y1 <= y0) return;
    // 1. Every drop into the height map. The WHOLE map is cleared: the shadow looks a few px outside this pour's own box.
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.fb); gl.viewport(0, 0, G.w, G.h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.drop.p); gl.bindVertexArray(this.dropVao);
    gl.uniform2f(this.drop.u.res!, W, H); gl.uniform3fv(this.drop.u.view!, v);
    gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.TRIANGLES, c.from * 6, c.count * 6);
    // 2. The map, lit, over the picture, only where the liquid is.
    gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(port[0]!, port[1]!, port[2]!, port[3]!);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(port[0]! + Math.floor(x0 * port[2]!), port[1]! + Math.floor(y0 * port[3]!), Math.ceil((x1 - x0) * port[2]!) + 1, Math.ceil((y1 - y0) * port[3]!) + 1);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const u = this.liquid.u;
    gl.useProgram(this.liquid.p); gl.bindVertexArray(this.quadVao);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.noise); gl.uniform1i(u.nz!, 1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.tex); gl.uniform1i(u.h!, 0);
    // The look is measured in the map's own px at the size it was approved (1600 units across).
    gl.uniform2f(u.px!, 2 / W, 2 / H); gl.uniform1f(u.al!, c.al); gl.uniform1f(u.t!, c.t * 0.001); gl.uniform1f(u.bub!, S.bubble); gl.uniform1f(u.wide!, W / H);
    gl.uniform3fv(u.deep!, S.deep); gl.uniform3fv(u.mid!, S.mid); gl.uniform3fv(u.hot!, S.hot);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.SCISSOR_TEST);
  }
}

const painters = new WeakMap<GL, Painter | 'failed'>();

/** Pixi's record of the context's state no longer holds after a raw draw: make it bind everything again. */
function forgetState(r: WebGLRenderer): void {
  r.geometry.resetState(); r.shader.resetState(); r.texture.resetState(); r.state.resetState(); r.buffer.resetState();
}

/** Draw `list` with `renderer`. `unit` = overlay px per world unit; `at` = the scene's transform on the overlay. */
export function paint(renderer: Renderer, list: PaintList, unit: number, at: Matrix): void {
  const r = renderer as WebGLRenderer;
  const gl = r.gl as GL | undefined;
  if (!gl || typeof gl.createVertexArray !== 'function' || gl.isContextLost()) return;
  let p = painters.get(gl);
  if (p === 'failed') return;
  try {
    r.geometry.resetState();
    if (!p) { p = new Painter(gl); painters.set(gl, p); }
    p.draw(list, r.screen.width / unit, r.screen.height / unit, at.a, at.tx / unit, at.ty / unit);
  } catch (e) {
    // The numbers, the portraits and the blow still play; only the paint is missing.
    painters.set(gl, 'failed');
    console.error('[heroAttack/paint]', e);
  } finally { forgetState(r); }
}
