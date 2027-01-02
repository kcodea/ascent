/** The pointer's shaders. Light is premultiplied; world units and the projection are `shape.ts`'s. */
const PROJ = `uniform float uD;uniform vec2 uHalf;
vec4 proj(vec3 p){float s=uD/(uD-p.z);vec2 q=vec2(p.x,p.y-p.z*.5)*s;return vec4(q.x/uHalf.x,-q.y/uHalf.y,0.,1.);}`;
const NOISE = `float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return n3(p)*.55+n3(p*2.1+3.7)*.3+n3(p*4.3+9.1)*.15;}
uniform vec3 uR[5];vec3 ramp(float h){h=clamp(h,0.,1.)*4.;
return h<1.?mix(uR[0],uR[1],h):h<2.?mix(uR[1],uR[2],h-1.):h<3.?mix(uR[2],uR[3],h-2.):mix(uR[3],uR[4],h-3.);}`;

/** The line is sent once, as its top sheet; the sheets beneath are the same one sunk along its own normal, one per instance
 *  (`uStack` of them over `uThick`). A ring carries its own stack (`uStack` 0). */
export const SHEET_V = `#version 300 es
layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec2 aU;layout(location=3)in vec2 aS;layout(location=4)in vec4 aE;
uniform float uStack,uThick;
${PROJ}out vec3 vN;out vec2 vU;out vec2 vS;out vec4 vE;void main(){float z=uStack>.5?float(gl_InstanceID)/(uStack-1.):aE.w;
vN=aN;vU=aU;vS=aS;vE=vec4(aE.xyz,z);gl_Position=proj(aP+aN*(z-1.)*uThick);}`;
/** Hardened light: the outline carries the brightness, the face is a thin see-through sheet of the same light. The outline is
 *  worked out per pixel, so it is always razor clean. vU across; vS how formed, distance along; vE 1 = a ring, half width,
 *  edge slope or band, depth in the stack. uWipe: clear what is beneath instead, as hard as four coats. */
export const SHEET_F = `#version 300 es
precision highp float;in vec3 vN;in vec2 vU;in vec2 vS;in vec4 vE;out vec4 o;
uniform float uT,uFlow,uFill,uEdge,uLine,uEtch,uPulse,uShot,uWipe;${NOISE}
void main(){vec3 N=normalize(vN);bool ring=vE.x>.5;float sol=vS.x,z=vE.w,d=ring?abs(length(vU)-vE.y+vE.z)-vE.z:(abs(vU.x)-vE.y)*vE.z;
float aa=max(fwidth(d),.35);if(d>13.||sol<.004)discard;
bool top=z>.99,end=top||z<.01;float run=vS.y+vU.y,flow=pow(.5+.5*sin(run*.021-uT*uFlow*3.4),6.);
float in_=smoothstep(aa,-aa,d),w=uLine*(1.+.5*flow),rim=smoothstep(w*.5+aa,w*.5-aa*.3,abs(d+w*.5));
float kept=1.,burn=0.;if(sol<.998){float n=fbm(vec3(vU*.055,vS.y*.05+uT*.25)),th=(1.-sol)*.69;kept=smoothstep(th-.04,th+.05,n+.12);burn=kept*(1.-smoothstep(th+.03,th+.15,n+.12))*step(.02,1.-sol);}
float face=top?1.:end?.55:0.;
vec3 V=normalize(vec3(0.,.5,1.));float nv=abs(dot(N,V)),df=.5+.5*dot(N,vec3(-.52,-.57,.64));
float a=uFill*(.62+.38*pow(1.-nv,1.5)+(.25+uPulse*.3)*flow);vec3 c=ramp(.09+.24*df+.13*flow+uPulse*.42*flow);
if(!ring)a=min(a*1.25,.95);float near=exp(d*.085);a*=.62+.75*near;c=mix(c,ramp(.62),near*.45);a*=.9+.1*sin(vU.y*2.1+uT*2.)*uEtch;
float ln=smoothstep(.75+aa,.75-aa*.4,abs(d+8.5))*.55*uEtch*(top?1.:0.);
float fa=a*face*in_*kept;vec3 col=c*fa;float al=fa;
float e=min(rim*(top?1.:end?.5:.2)*uEdge*mix(.35,1.,smoothstep(0.,.35,sol))*smoothstep(0.,.08,sol),1.);
col=mix(col,ramp(top?.76+.2*flow:end?.62:.5),e);al=mix(al,1.,e*.92);
col+=ramp(.8)*ln*kept*in_*.8;al=max(al,ln*kept*in_*.7);col+=ramp(.85)*burn*in_*face*.5;
if(uShot>-500.){float q=vS.y-uShot,sh=exp(-q*q/(q>0.?900.:9000.))*in_*(top?1.:.3);col+=ramp(.9)*sh*.9;al=max(al,sh*.9);}
if(top){float gl=exp(-max(d,0.)*.33)*(1.-in_)*.30*uEdge*sol;col+=ramp(.42)*gl*1.5;al=max(al,gl*.25);}
if(uWipe>.5){o=vec4(0.,0.,0.,1.-pow(1.-min(al,1.),4.));return;}
if(al+col.g+col.r<.004)discard;o=vec4(col,al);}`;

export const SOFT_V = `#version 300 es
layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec2 aU;layout(location=3)in vec2 aS;
${PROJ}out vec3 vA;out vec2 vU;out vec2 vS;void main(){vA=aN;vU=aU;vS=aS;gl_Position=proj(aP);}`;
/** Soft pieces by kind: 0 glow, 2 light on the table, 3 spreading ring, 4 shadow, 5 thread, 6 mist. Every one fades to nothing. */
export const SOFT_F = `#version 300 es
precision highp float;in vec3 vA;in vec2 vU;in vec2 vS;out vec4 o;uniform float uT;${NOISE}
void main(){float al=vA.x,ht=vA.y,sd=vA.z,k=vS.x,a=0.;vec2 u=vU;
if(k<.5){float d=length(u);a=exp(-d*d*9.)*1.2+exp(-d*d*2.6)*.3;a*=smoothstep(1.,.6,d);}
else if(k<2.5){a=max(exp(-u.y*u.y*4.)-.0183,0.)*smoothstep(0.,.12,u.x)*smoothstep(1.,.9,u.x);}
else if(k<3.5){float d=length(u);a=exp(-pow((d-vS.y)*9.,2.))*smoothstep(1.,.85,d);}
else if(k<4.5){a=max(exp(-u.y*u.y*3.)-.05,0.)*smoothstep(0.,.25,u.x)*smoothstep(1.,.93,u.x);o=vec4(0.,0.,0.,a*al);return;}
else if(k<5.5){float run=pow(.5+.5*sin(u.x*vS.y*.05-uT*3.+sd),8.);a=exp(-u.y*u.y*110.)*(.5+.7*run)+exp(-u.y*u.y*9.)*.07-.001;a=max(a,0.)*smoothstep(0.,.08,u.x)*smoothstep(1.,.96,u.x);ht+=.3*run;}
else{float r=length(u);if(r>1.)discard;vec2 q=u*1.5+vec2(sd*3.1,sd*1.7-uT*.22);float w=fbm(vec3(q,sd+uT*.12)),n=fbm(vec3(q*1.3+(w-.5)*3.2,sd*2.+uT*.1));a=smoothstep(1.,.12,r);a*=a*smoothstep(.3,.68,n)*al;if(a<.003)discard;o=vec4(ramp(ht+.3*n)*a,a*vS.y);return;}
a*=al;if(a<.002)discard;o=vec4(ramp(ht)*a,a*(k>4.5?.62:.12));}`;

export const QUAD_V = `#version 300 es
layout(location=0)in vec2 aQ;out vec2 v;void main(){v=aQ*.5+.5;gl_Position=vec4(aQ,0.,1.);}`;
export const BLUR_F = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D t;uniform vec2 d;uniform float cut;
void main(){vec4 s=vec4(0.);float w[5]=float[5](.227,.194,.121,.054,.016);for(int i=-4;i<5;i++)s+=texture(t,v+d*float(i))*w[abs(i)];
o=s*mix(1.,smoothstep(.25,.95,max(s.r,max(s.g,s.b))),cut);}`;
export const OUT_F = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D t,b1,b2;uniform float uGlow;
void main(){vec4 s=texture(t,v);vec3 g=uGlow>0.?(texture(b1,v).rgb*.55+texture(b2,v).rgb*.75)*uGlow:vec3(0.);
o=vec4(s.rgb+g*(1.-s.a*.7),min(max(s.a,0.)+dot(g,vec3(.10)),1.));}`;
