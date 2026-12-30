/**
 * The breaking Runeforge's shaders (gl.ts). Everything is drawn in SCENE units (1600 x 900, the board art's own frame) through one
 * `vw` uniform: ndc = p * vw.xy + vw.zw, with p measured from the scene's middle. Colours are linear-ish HDR, premultiplied; the
 * last pass keeps alpha, so the canvas lies over the live board: opaque only inside the board's rim, a dim outside it.
 */
export const W = 1600;
export const H = 900;
/** How far the eye is from the table. */
export const CD = 1500;
const HEAD = `#version 300 es
precision highp float;`;
const AT = 'gl_Position=vec4(s.x*vw.x+vw.z,-s.y*vw.y+vw.w,0.,1.);';

/** Four looks a pixel at the card's picture: words stay sharp and still while the card leans and floats. */
const T4 = 'vec4 T4(vec2 t){vec2 x=dFdx(t),y=dFdy(t),a=x*.5,b=y*.5;return .25*(textureGrad(tex,t+x*.125+y*.375,a,b)+textureGrad(tex,t-x*.125-y*.375,a,b)+textureGrad(tex,t+x*.375-y*.125,a,b)+textureGrad(tex,t-x*.375+y*.125,a,b));}';
/** A rune card in 3D. `mg` = how much of its picture lies outside the card (the coin overhangs). */
export const VC = `#version 300 es
in vec2 a;uniform vec3 pos,rot;uniform vec2 size,mg;uniform vec4 vw;out vec2 uv;out vec3 nn;
void main(){vec2 b=a*(1.+2.*mg);uv=b+.5;vec3 p=vec3(b*size,0.);float cz=cos(rot.z),sz=sin(rot.z),cx=cos(rot.x),sx=sin(rot.x),cy=cos(rot.y),sy=sin(rot.y);
mat3 M=mat3(cz,sz,0.,-sz,cz,0.,0.,0.,1.)*mat3(1.,0.,0.,0.,cx,sx,0.,-sx,cx)*mat3(cy,0.,-sy,0.,1.,0.,sy,0.,cy);
p=M*p+pos;nn=M*vec3(0.,0.,1.);float w=(${CD}.-p.z)/${CD}.;vec2 s=p.xy-vec2(${W / 2}.,${H / 2}.);gl_Position=vec4(s.x*vw.x+vw.z*w,-s.y*vw.y+vw.w*w,0.,w);}`;
export const FC = `${HEAD}
in vec2 uv;in vec3 nn;out vec4 o;uniform sampler2D tex,nz;uniform vec2 size,mg;uniform float dim,alpha,flash,rim,sheen,mask,rcy;uniform vec3 rimc,frc,coin;uniform vec4 frt;
${T4}
void main(){vec2 q=uv;vec2 px=(.5-abs(uv-.5))*size;float ed=min(px.x,px.y);if(ed<0.)ed=30.;/* the coin, off the card's own edge */
if(coin.z>0.){float cr=coin.z*size.x;ed=mix(ed,30.,smoothstep(cr+.9,cr-.4,length((uv-coin.xy)*size)));}/* ...and on it: the card's edge light runs behind the coin, never across it */
float n1=texture(nz,uv*vec2(.55,.55*size.y/size.x)+.13).r,n2=texture(nz,uv*vec2(1.9,1.9*size.y/size.x)+.221).g;
vec4 c=T4((q+mg)/(1.+2.*mg));float a=c.a;if(a>.001)c.rgb/=a;if(mask>.5){float r=length(uv-.5)*2.;a*=smoothstep(1.,.93,r);}
float g=dot(c.rgb,vec3(.33,.5,.17));vec3 col=c.rgb*dim;
if(sheen>-1.&&sheen<2.){float s=(q.x+q.y*.35-sheen*1.5)*5.;col+=vec3(1.,.95,.82)*exp(-s*s)*(.10+g*.95);}
if(rim>0.)col+=rimc*rim*(exp(-ed*.24)+exp(-ed*.05)*.16)*(.7+.6*n2);
float ad=1.;vec2 rc=vec2(.5,rcy);
if(frt.z>3.5){/* turns to light from the outside in, and every bit of it is pulled to the middle of the rune */
vec2 v=(uv-rc)*size;float e=frt.x,ln=max(length(v),.01),hw=size.x*.5;vec2 dr=v/ln;float ed0=min(hw/max(abs(dr.x),.001),(dr.y<0.?rcy*size.y:size.y-rcy*size.y)/max(abs(dr.y),.001));/* starts as the card's own outline, and is round by the time it reaches the rune */float r=mix(ln/ed0,min(ln/hw,1.9),smoothstep(.02,.42,e));
float s1=texture(nz,dr*.42+vec2(ln/hw*.16+e*.55,.3)).r,s2=texture(nz,dr*1.15+vec2(.1,ln/hw*.34+e*1.1)).g,s=s1*.65+s2*.35;
float k=1.16*(1.-pow(e,1.22))-r+(s-.5)*.34*smoothstep(0.,.18,e);float body=smoothstep(-.015,.05,k);
float wisp=smoothstep(-.42,0.,k)*smoothstep(.36,.66,s)*smoothstep(0.,.12,e);
vec3 lit=frc*(.38+.85*g)+vec3(1.)*pow(g,2.2)*.5;float turn=max(smoothstep(.34,.0,k),smoothstep(.55,.98,e));col=mix(col,lit*1.25,turn);col+=frc*exp(-abs(k)*13.)*.55*smoothstep(0.,.1,e);
vec3 wc=frc*(.55+.7*s);col=mix(wc,col,body);a*=mix(wisp*.62,1.,body);ad=mix(.12,1.-.75*turn*smoothstep(.3,.9,e),body);
vec2 q0=abs(uv-.5)*2.;a*=mix(1.,smoothstep(1.,.90-.45*e,max(q0.x,q0.y)),smoothstep(0.,.16,e));}
else if(frt.z>.5){/* cools like metal: thin edges and corners first, bright raised parts later, the round rune last. Each spot runs white, bright, deep, then its own colours, on its own clock */
float dr=length((uv-rc)*vec2(1.,size.y/size.x));float ce=clamp(ed/(size.x*.5),0.,1.);float ord=clamp(1.-dr/1.18,0.,1.)*.62+ce*.20+(g-.35)*.34+(n1-.5)*.40+(n2-.5)*.12+.08;
float tau=max(frt.x*2.15-clamp(ord,0.,1.1),0.);float T=exp(-tau*tau*2.2-tau*2.3)*smoothstep(1.,.80,frt.x);float g3=smoothstep(.06,.80,g);
vec3 old=mix(frc*frc*.045,frc*.92,smoothstep(.10,.85,g))+frc*(.42*exp(-ed*.20)+.07*n1)+vec3(1.,.92,.75)*pow(g3,3.)*.42;
vec3 deep=mix(frc*frc*vec3(.03,.02,.02),frc*vec3(.62,.34,.30),g3)+col*.30;vec3 hot=mix(deep,old,smoothstep(.12,.78,T))+frc*.16*exp(-pow((T-.72)/.13,2.));
col=mix(col,hot,smoothstep(.02,.52,T));
col+=frc*(pow(g3,2.)*.55*smoothstep(0.,.10,T)*smoothstep(.42,.08,T)+exp(-ed*.22)*.22*T);}
if(frt.z>.5&&frt.z<1.5&&flash>0.){float k=clamp(flash/1.6,0.,1.);col=mix(col,mix(frc*(.45+.35*n1),mix(vec3(2.1,2.0,1.85),frc,.10),smoothstep(.25,.95,k)),smoothstep(0.,.55,k));}else col+=flash*vec3(1.,.97,.9);
a*=alpha;o=vec4(col*a,a*ad);}`;

/** A flat picture that takes light: the shaft, the stone, and the light on the board around the hole. */
export const VT = `#version 300 es
in vec2 a;uniform vec4 dst,vw;out vec2 uv;out vec2 p;void main(){uv=a+.5;p=dst.xy+uv*dst.zw;vec2 s=p-vec2(${W / 2}.,${H / 2}.);${AT}}`;
export const FT = `${HEAD}
in vec2 uv;in vec2 p;out vec4 o;uniform sampler2D tex,edge;uniform vec4 er,li[6];uniform vec3 lc;uniform float amb,alpha,outside;uniform int ln;
void main(){vec3 l=vec3(amb);for(int i=0;i<ln;i++){float d=distance(p,li[i].xy)/li[i].z;l+=lc*li[i].w*exp(-d*d*1.6);}float m=alpha;if(outside>.5)m*=1.-texture(edge,(p-er.xy)/er.zw).r;o=vec4(texture(tex,uv).rgb*l*m,outside>.5?0.:m);}`;
/** The board's rim: g = the shade it throws into the hole, b = the thin line of light along it. */
export const FE = `${HEAD}
in vec2 uv;out vec4 o;uniform sampler2D edge;uniform vec3 tint;uniform float alpha,ch;void main(){vec3 e=texture(edge,uv).rgb;float m=(ch>.5?e.b:e.g)*alpha;o=vec4(tint*m,m);}`;
/** Keep what lies inside the hole (times \`keep\`), and lay the dim over everything else. Two draws: scale, then add. */
export const VQ = `#version 300 es
in vec2 a;uniform vec4 vw;out vec2 uv;out vec2 p;void main(){uv=a+.5;vec2 n=a*2.;p=vec2((n.x-vw.z)/vw.x,-(n.y-vw.w)/vw.y)+vec2(${W / 2}.,${H / 2}.);gl_Position=vec4(n,0.,1.);}`;
export const FM = `${HEAD}
in vec2 p;out vec4 o;uniform sampler2D edge;uniform vec4 er;uniform float keep,dimA,add;void main(){float h=texture(edge,(p-er.xy)/er.zw).r*keep;o=add>.5?vec4(0.,0.,0.,dimA*(1.-h)):vec4(0.,0.,0.,h);}`;

/** Glows, rings, smoke, shadows: one instanced quad each. */
export const VF = `#version 300 es
in vec2 a;in vec4 i0;in vec4 i1;in vec4 i2;in vec4 i3;uniform vec4 vw;out vec2 uv;flat out int k;out vec4 col;flat out vec4 pr;flat out float add;flat out vec2 sz;out float sx;
void main(){float c=cos(i1.x),s0=sin(i1.x);vec2 q=a*2.*i0.zw;q=vec2(q.x*c-q.y*s0,q.x*s0+q.y*c)+i0.xy;uv=a*2.;k=int(i1.y+.5);add=i1.z;col=i2;pr=vec4(i3.xyz,i1.w);sz=i0.zw;sx=i3.w>.5?q.x:800.;vec2 s=q-vec2(${W / 2}.,${H / 2}.);${AT}}`;
export const FF = `${HEAD}
in vec2 uv;flat in int k;in vec4 col;flat in vec4 pr;flat in float add;flat in vec2 sz;in float sx;out vec4 o;uniform sampler2D nz;
vec4 N(vec2 q){return texture(nz,q);}
void main(){if(sx<306.||sx>1306.)discard;float d=length(uv),a=0.;vec3 c=col.rgb;float sd=pr.w;
if(k==0){a=exp(-d*d*4.6)*smoothstep(1.,.7,d);}
else if(k==1){float t=uv.x*.5+.5;float w=mix(.1,1.,t*t);a=smoothstep(1.,.1,abs(uv.y)/w)*smoothstep(0.,.4,t)*smoothstep(1.,.88,t);c*=.5+t;}
else if(k==2){float n=N(uv*.2+vec2(sd*.37,sd*.61)+vec2(0.,pr.y)).r,m=N(uv*.5+sd).g;float v=(1.-d)+(n-.5)*1.25+(m-.5)*.3-pr.x;a=smoothstep(0.,.8,v)*smoothstep(1.,.7,d);c*=.6+.7*n;}
else if(k==3){float an=atan(uv.y,uv.x)/6.2832;float n=N(vec2(an*2.+sd*.13,d*.4+pr.y)).r,m=N(vec2(an*5.+sd*.31,pr.y*2.)).g;float r=d-.84+(n-.5)*.07+(m-.5)*.025;float w=pr.x;a=exp(-abs(r)/w)*1.1+exp(-max(-r,0.)*9.)*step(r,0.)*.16+exp(-max(r,0.)*26.)*step(0.,r)*.12;a*=.55+.9*m;a*=smoothstep(1.,.95,d);}
else if(k==5){vec2 h=1.-pr.xx/sz;vec2 q=max(abs(uv)-h,0.)*sz/pr.x;a=exp(-dot(q,q)*3.2);a*=smoothstep(1.,.96,max(abs(uv.x),abs(uv.y)));}
else if(k==6){float R0=pr.x;float an=atan(uv.y,uv.x)/6.2832;float r=(d-R0)/(1.-R0);float n=N(vec2(an*1.+sd*.17,r*.16-pr.y)).r,m=N(vec2(an*3.+sd*.4,r*.10-pr.y*1.6)).g,l=N(vec2(an*2.+.5,sd*.2+pr.y*.3)).r;float st=pow(clamp(n*.75+m*.45,0.,1.),2.6)*2.6;float ou=step(0.,r);
 a=ou*(exp(-r*30.)*1.5+exp(-r*(5.2-2.6*l))*st*.95+exp(-r*3.2)*.10)*smoothstep(1.,.55,d);c*=1.+exp(-r*22.)*1.8;}
else if(k==8){float an=atan(uv.y,uv.x)/6.2832;float n=N(vec2(an*2.+pr.y,.31)).r,m=N(vec2(an*3.-pr.y*1.7,.67)).g,l=N(vec2(an*1.+.4,.12+pr.y*.6)).r;float s=smoothstep(.42,.86,n*.6+m*.4)*(.35+.9*l);a=s*smoothstep(.10,.34,d)*exp(-d*1.7)*smoothstep(1.,.45,d)*1.6;}
o=vec4(c*a*col.a,a*col.a*(1.-add));}`;

/** The pieces of the table. */
export const VS = `#version 300 es
in vec4 a;in vec4 i0;in vec4 i1;uniform vec4 vw;out vec2 uv;out vec4 q;out vec4 r;void main(){uv=a.zw;q=i0;r=i1;vec2 s=a.xy-vec2(${W / 2}.,${H / 2}.);${AT}}`;
export const FS = `${HEAD}
in vec2 uv;in vec4 q;in vec4 r;out vec4 o;uniform sampler2D tex,nz,edge;uniform vec4 er,br;uniform vec3 hotc,blu,fog;uniform float amb;
/* q: edge distance, light, side(0..1), heat   r: blue, depth fade, cracked, under-light */
void main(){float a=textureLod(edge,(uv-er.xy)/er.zw,0.).r;if(a<=.01)discard;vec3 c=textureLod(tex,(uv-br.xy)/br.zw,0.).rgb;float n=texture(nz,uv*.006).r,m=texture(nz,uv*.021).g;float d=q.x+(m-.5)*2.2;
if(q.z>.5){float v=q.z-1.;c=mix(vec3(.33,.215,.15),vec3(.15,.085,.06),v)*(.45+1.05*texture(nz,vec2(uv.x+uv.y,v*34.+uv.x*.2)*.011).r)*1.15;c*=q.y;c+=hotc*r.w*(.10+.55*v*v)*(.4+.9*m);c+=hotc*q.w*.35*v;c=mix(c,c*vec3(.30,.55,1.05),r.x)+blu*r.x*(.20+.30*v);}
else{float k=r.z;c*=amb*q.y;float bv=smoothstep(0.,3.2,d);c*=mix(1.,mix(.34,1.,bv),k);c+=k*c*.35*smoothstep(1.4,3.4,d)*smoothstep(7.,3.4,d);
float wd=r.w;if(wd>.25){float th=smoothstep(.25,1.6,wd);float dd=q.x+(m-.5)*min(2.4,wd*.7);float co=smoothstep(wd,wd*.25,dd),ha=exp(-max(dd-wd*.5,0.)/(wd*.8+.6));c=mix(c,hotc*(.75+1.25*co)+vec3(1.1,.95,.75)*co*co*1.1,clamp(co*q.w*1.5,0.,1.)*th);c+=hotc*ha*.42*min(q.w,1.3)*(.6+.8*n)*min(1.,wd*.45);}c+=blu*(exp(-max(d,0.)*.62)*1.75+exp(-max(d,0.)*.2)*.24)*r.x*(.8+.4*n);}
c=mix(fog,c,r.y);o=vec4(c*a,a);}`;

export const FBr = `${HEAD}
in vec2 uv;out vec4 o;uniform sampler2D t;uniform vec2 px;void main(){vec3 s=vec3(0.);for(int i=0;i<4;i++){vec2 q=vec2(i&1,i>>1)*2.-1.;vec3 c=texture(t,uv+q*px).rgb;s+=max(c-.92,0.);}o=vec4(min(s*.25,vec3(4.)),1.);}`;
export const FBl = `${HEAD}
in vec2 uv;out vec4 o;uniform sampler2D t;uniform vec2 px;void main(){vec3 s=texture(t,uv).rgb*.227;s+=(texture(t,uv+px*1.385).rgb+texture(t,uv-px*1.385).rgb)*.316;s+=(texture(t,uv+px*3.23).rgb+texture(t,uv-px*3.23).rgb)*.0703;o=vec4(s,1.);}`;
/** Light added up, brought back into range, alpha kept. */
const FIN = 'uniform sampler2D t,b1,b2;vec4 fin(vec2 uv,vec3 more){vec4 q=texture(t,uv);vec3 c=max(q.rgb+more,0.)+texture(b1,uv).rgb*.34+texture(b2,uv).rgb*.30;float m=max(c.r,max(c.g,c.b));if(m>.8){float t=.8+.2*(1.-exp(-(m-.8)/.5));c=mix(c*t/m,vec3(t),vec3(1.,1.,smoothstep(1.1,4.4,m))*smoothstep(1.,4.2,m)*.8);}float dt=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);c+=(dt-.5)/200.*step(.5,q.a);return vec4(c,clamp(q.a,0.,1.));}';
export const FCo = `${HEAD}
in vec2 uv;out vec4 o;uniform float fade;${FIN}void main(){o=fin(uv,vec3(0.))*fade;}`;
/** The fine detail of a card that a scene drawn at fewer rows lost, put back at the screen's own pixels: what the card looks like here,
 *  less what it looks like through one of the scene's bigger pixels (`soft` of these across). Light and shade stay the scene's. */
export const FD = `${HEAD}
in vec2 uv;out vec4 o;uniform sampler2D tex;uniform vec2 mg,px;uniform float soft,k;${T4}${FIN}
void main(){vec2 u=(uv+mg)/(1.+2.*mg);vec4 a=T4(u),b=textureGrad(tex,u,dFdx(u)*soft,dFdy(u)*soft);o=fin(gl_FragCoord.xy*px,(a.rgb-b.rgb)*k);}`;
