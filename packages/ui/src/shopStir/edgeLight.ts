/**
 * SHOP BUFFS in a fight: the light along the Shop's edge (R-SHOP-STIR-02, owner 2026-12-20). It runs out of the point of the board's
 * top gem along the gold rim of the Shop's half, glows inward over the felt and fades. It lies on the table, under the opponent's
 * minions.
 *
 * The shader is the approved sketch's, line for line; it works in the sketch's own 1920x1080 frame (`v`), whatever size the board is
 * drawn at. Three small pictures, baked from the board art over the same box: how far each spot is from the rim (`edge-map`), how far
 * along the rim (`along-map`, 16 bits in red and green), and the art itself (`felt`), whose grain and gold the light picks up.
 */
import { Container, Geometry, ImageSource, Mesh, Shader, Texture, UniformGroup, type Renderer } from 'pixi.js';
import { linkShader } from '../fx/shaderPool';
import { pixiFx } from '../pixiFx';
import edgeUrl from './edge-map.webp';
import alongUrl from './along-map.webp';
import feltUrl from './felt.webp';
import { EDGE_BOX, type Rect } from './fightPlan';
import { warmDraw } from './warmDraw';

const VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
const vec4 uBox = vec4(258.8486458, 99.5772318, 1415.5319792, 476.2537500);
out vec2 q; out vec2 v;
void main() {
  q = aPosition; v = uBox.xy + q * uBox.zw;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.)).xy, 0., 1.);
}`;
const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 q; in vec2 v; // q: 0 to 1 over the box, v: px on the sketch's 1920x1080 board
uniform sampler2D uEdge, uArt, uAlong; uniform float uTime, uK, uCool;
out vec4 finalColor;
const vec4 uBox = vec4(258.8486458, 99.5772318, 1415.5319792, 476.2537500);
const vec2 uPx = vec2(535., 180.); const float uTip = 0.49855906;
float al(vec2 c){vec3 k=texture(uAlong,(c+.5)/uPx).rgb;return (k.r*65280.+k.g*255.)/65535.;}
float along(vec2 q){vec2 c=q*uPx-.5,i=floor(c),f=c-i;return mix(mix(al(i),al(i+vec2(1,0)),f.x),mix(al(i+vec2(0,1)),al(i+vec2(1,1)),f.x),f.y);}
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
float ss(float a,float b,float x){return smoothstep(a,b,x);}
float g(float x,float w){x/=w;return exp(-x*x);}
void main(){
 float t=uTime;
 vec3 m=texture(uEdge,q).rgb; float d=m.r*m.r*172., s=along(q), e=(m.b*64.-40.)*.6615; // d = px into the felt, e = signed px at the edge
 vec2 px=vec2(3./uBox.z,3./uBox.w);
 float dx=texture(uEdge,q+vec2(px.x,0)).r-texture(uEdge,q-vec2(px.x,0)).r, dy=texture(uEdge,q+vec2(0,px.y)).r-texture(uEdge,q-vec2(0,px.y)).r;
 vec2 in1=vec2(dx,dy); in1/=max(length(in1),1e-3);                     // which way is "in" here
 // the trace runs out of the gem's point to both ends, then fades on the way in
 float side=s<uTip?(uTip-s)/uTip:(s-uTip)/(1.-uTip);
 float run=t/300.; run=1.-pow(1.-clamp(run,0.,1.),2.2); float head=run*1.2;
 float lit=ss(0.,.13,head-side), tipHead=g(side-(head-.045),.05)*(1.-ss(.9,1.12,head));
 float ends=1.-ss(.90,1.0,side);                                          // soft ends at the halfway line
 float low=1.-ss(410.,478.,v.y), lowS=1.-ss(300.,476.,v.y);
 float age=t-side*150.;
 float hold=ss(0.,90.,t)*(1.-ss(380.,1050.,age)), late=1.-ss(260.,820.,age);
 float slow=t*.001;
 vec2 w=vec2(fbm(v*.010+slow*.5),fbm(v*.010+7.-slow*.4))-.47;
 // three widths of light off one edge: a hot thread, a silk band, a breath
 float th=1.05+.7*n(vec2(s*46.,slow*3.)), ein=max(e,0.);
 float thread=exp(-pow(abs(e-1.6)/th,1.6))*(.72+.5*n(vec2(s*90.-slow*4.,2.)));
 float silk=exp(-max(d,0.)/(9.+9.*fbm(vec2(s*30.,slow*1.4))));
 float haze=exp(-max(d,0.)/44.)*(.55+.9*fbm(v*.013+w*1.6-in1*slow*.9));
 // what drifts in: fine strands of light that let go of the edge, stream inward and thin out
 float go=clamp((age-40.)/820.,0.,1.), D=6.+165.*(1.-pow(1.-go,2.1));
 vec2 st=vec2(s*2585.*.6615,d);                                            // px along the edge, px in
 float sway=(fbm(vec2(st.x*.0045,st.y*.006-slow*.7))-.47)*62.*ss(0.,120.,d);
 float a1=n(vec2((st.x+sway)*.022,slow*1.1)), a2=n(vec2((st.x+sway*1.5)*.047+9.,4.-slow*1.5)), a3=n(vec2((st.x+sway)*.0085,slow*.8+20.));
 float str=(ss(.48,.95,a1)*.75+ss(.55,.98,a2)*.40)*(.45+.95*a3);
 str*=.82+.36*n(vec2((st.x+sway)*.05,d*.022-slow*5.));                     // a slow shimmer running inward
 float reach=D*(.55+.75*n(vec2(st.x*.013,3.+slow*.5)));                     // each strand gets its own length
 float body=(1.-ss(reach*.35,reach,d))*ss(-2.,16.+D*.30*go,d);
 float veil=exp(-pow((d+w.x*30.-D*.62)/(16.+46.*go),2.));                   // the soft swell they ride on
 float drift=(str*body*1.0+veil*.24)*ss(0.,.10,go)*pow(1.-go,1.35);
 float in0=ss(-.7,.7,e);
 // the gold catches the light on its inner lip
 vec3 art=texture(uArt,q).rgb; float lum=dot(art,vec3(.3,.55,.15));
 float lip=(1.-in0)*exp(e/7.5)*ss(-26.,-2.,e)*(.25+1.9*lum*lum);
 float gemd=length((v-vec2(973.5,186.))*vec2(1.,.92)); float gem=g(gemd,30.)*ss(-40.,60.,t)*(1.-ss(120.,620.,t))*ss(.45,.9,art.b)*lum;
 vec3 deep=vec3(.36,.10,.95), mid=vec3(.68,.34,1.), hot=vec3(.98,.88,1.);
 deep=mix(deep,vec3(.06,.36,.95),uCool); mid=mix(mid,vec3(.42,.80,1.),uCool); hot=mix(hot,vec3(.94,1.,1.),uCool); // a helpful Refresh: pearl blue, so it never reads as a Shop buff
 float A=lit*hold*ends*low;
 vec3 c=vec3(0);
 c+=in0*A*(hot*thread*.95+(mid*silk*.50+deep*haze*.50*late)*mix(lowS,1.,.25));
 c+=in0*lit*ends*lowS*mix(mid,deep,clamp(d/120.,0.,1.))*drift*.78;
 c+=A*mix(mid,hot,.35)*lip*.85;
 c+=low*ends*tipHead*(hot*(in0*exp(-d/5.)*1.1+lip*.9)+mid*in0*exp(-d/22.)*.8);
 c+=mix(mid,hot,.6)*gem*.85;
 // light on cloth: it takes the felt's own grain, and stays colour instead of white
 c*=1.-uCool*ss(.79,.84,q.x)*(1.-ss(.30,.38,q.y)); // the Shop's board has the Refresh button where the fight's has a round corner
 c*=(.62+.75*lum)*uK; c+=(h(v+slow)-.5)*.006*step(.004,c.b);
 float a=clamp(max(c.r,max(c.g,c.b))*.42,0.,.55);                          // a little body, so purple reads on tan
 finalColor=vec4(max(c,0.),a);
}`;

/** How long one runs, ms at 1x from the landing. */
export const EDGE_MS = 1250;
/** The light's strength, and each further one's while another is still up. */
const POWER = 0.9, POWER_AGAIN = 0.5, LIVE_MAX = 3;

let maps: { edge: Texture; along: Texture; felt: Texture } | null = null;
let loading: Promise<void> | null = null;
async function load(url: string, scaleMode: 'linear' | 'nearest'): Promise<Texture> {
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  await img.decode();
  // The maps are numbers, not a picture: no colour conversion on the way to the GPU.
  const raw = await createImageBitmap(img, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).catch(() => img);
  return new Texture({ source: new ImageSource({ resource: raw, scaleMode, alphaMode: 'no-premultiply-alpha', autoGenerateMipmaps: false, autoGarbageCollect: false }) });
}
function loadMaps(): Promise<void> {
  loading ??= Promise.all([load(edgeUrl, 'linear'), load(alongUrl, 'nearest'), load(feltUrl, 'linear')])
    .then(([edge, along, felt]) => { maps = { edge, along, felt }; })
    .catch(() => { loading = null; }); // try again on the next play
  return loading;
}

class EdgeStage {
  readonly box = new Container();
  private readonly time = new UniformGroup({ uTime: { value: 0, type: 'f32' }, uK: { value: POWER, type: 'f32' }, uCool: { value: 0, type: 'f32' } });
  private readonly shader: Shader;
  private readonly mesh: Mesh<Geometry, Shader>;
  private readonly geometry = new Geometry({ attributes: { aPosition: { buffer: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), format: 'float32x2' } }, indexBuffer: new Uint16Array([0, 1, 2, 1, 3, 2]) });
  constructor() {
    const m = maps!;
    this.shader = Shader.from({ gl: { vertex: VERT, fragment: FRAG }, resources: { edgeTime: this.time, uEdge: m.edge.source, uAlong: m.along.source, uArt: m.felt.source } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    this.mesh.visible = false;
    this.box.addChild(this.mesh);
  }
  /** Compile and draw once on this canvas, off the play path. */
  link(renderer: Renderer): void {
    linkShader(renderer, this.shader);
    warmDraw(renderer, this.box, () => { this.at({ x: 0, y: 0, w: 16, h: 16 }, 1); this.draw(200); }, () => this.hide());
  }
  at(r: Rect, k: number, cool = 0): void { this.mesh.position.set(r.x, r.y); this.mesh.scale.set(r.w, r.h); this.time.uniforms.uK = k; this.time.uniforms.uCool = cool; }
  draw(t: number): void { this.mesh.visible = t >= 0; this.time.uniforms.uTime = t; }
  hide(): void { this.mesh.visible = false; }
}

interface Play { t: number; end: () => void }
const pool: EdgeStage[] = [];
const live = new Set<Play>();

/** Run the light once along the Shop's half of the board drawn at `art` (screen px). `rate`: FX clock ms to ms at 1x. */
export function lightEdge(art: Rect, rate: number, cool = false): void {
  if (!maps) { void loadMaps(); return; }
  if (pixiFx.renderer === null || live.size >= LIVE_MAX) return;
  const stage = pool.pop() ?? new EdgeStage();
  stage.at({ x: art.x + art.w * EDGE_BOX.x, y: art.y + art.h * EDGE_BOX.y, w: art.w * EDGE_BOX.w, h: art.h * EDGE_BOX.h }, live.size > 0 ? POWER_AGAIN : POWER, cool ? 1 : 0);
  const off = pixiFx.mountLayer(stage.box, 'under');
  let done = false;
  const play: Play = { t: 0, end: () => {
    if (done) return;
    done = true;
    clearTimeout(wall); stop(); off();
    live.delete(play);
    stage.hide();
    pool.push(stage);
  } };
  const wall = setTimeout(() => play.end(), 8000); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    play.t += dt * rate;
    if (play.t > EDGE_MS) play.end(); else stage.draw(play.t);
  });
  live.add(play);
}
export function clearEdgeLights(): void { for (const p of [...live]) p.end(); }

/** Boot: the maps on the GPU and the shader linked, so the first one costs nothing. */
export function warmEdgeLight(renderer: Renderer): void {
  void loadMaps().then(() => {
    if (!maps) return;
    const system = (renderer as unknown as { texture?: { initSource?: (x: unknown) => void } }).texture;
    try { for (const t of [maps.edge, maps.along, maps.felt]) system?.initSource?.(t.source); } catch { /* a lost context: the first draw uploads them */ }
    if (pool.length === 0) pool.push(new EdgeStage());
    pool[0]!.link(renderer);
  });
}
