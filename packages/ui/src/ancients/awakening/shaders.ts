/**
 * THE AWAKENING'S SHADERS (R-ANCIENT-AWAKENING-01). One world, 1080 units tall and `2 * uHw` wide, centred on x = 960,
 * y down, so the picture is the same on every screen shape. Colours are premultiplied and may go past 1 (bloom).
 */
const NOISE = `float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}`;

/** One picture sheet, placed in the world. */
export const VS_ART = `#version 300 es
layout(location=0) in vec2 q;uniform vec4 uRect;uniform float uRot;uniform vec4 uUV;uniform float uHw;out vec2 uv;out vec2 wp;
void main(){vec2 d=(q*2.-1.)*uRect.zw;float c=cos(uRot),s=sin(uRot);wp=uRect.xy+vec2(d.x*c-d.y*s,d.x*s+d.y*c);uv=uUV.xy+q*uUV.zw;gl_Position=vec4((wp.x-960.)/uHw,1.-wp.y/540.,0,1);}`;
/** The painted sheets lit in the shader. uMode 1: the place behind. 2: the figure (rim light, eyes, moving magic).
 *  3: the loose magic in front. 4: a name (red = letter, green = glow, blue = bevel). */
export const FS_ART = `#version 300 es
precision highp float;in vec2 uv;in vec2 wp;out vec4 o;uniform sampler2D uTex;uniform int uMode;uniform float uLit,uFlash,uRimI,uEmis,uT,uA,uFlow,uDrama,uLod,uSat;
uniform vec3 uRim,uMagic;uniform vec2 uLd;uniform vec4 uClip;uniform float uClipOn;
${NOISE}
float clipA(){if(uClipOn<.5)return 1.;float x=wp.x-uClip.z*(1.-2.*wp.y/1080.),f=max(uClip.w,.9);return smoothstep(-f,f,x-uClip.x)*smoothstep(-f,f,uClip.y-x);}
void main(){float ca=clipA();if(ca<=0.){discard;}vec2 u=uv;
 float ls=log2(float(textureSize(uTex,0).x)/(uMode==3?900.:1024.));if(uFlow>0.){vec4 b=textureLod(uTex,uv,max(0.,2.+ls));vec3 c=b.rgb/max(b.a,.02);float m=max(c.r,max(c.g,c.b)),n=min(c.r,min(c.g,c.b)),sa=(m-n)/max(m,.05);
  float mg=smoothstep(.80,.97,dot(normalize(c+.001),normalize(uMagic)))*smoothstep(.3,.7,sa);if(uMode==3)mg=1.;
  float k=uMode==2?smoothstep(.62,.05,uv.y)*mg:1.;
  vec2 f=vec2(fbm(uv*vec2(7.,5.)+vec2(0.,uT*.9))-.47,fbm(uv*vec2(5.,6.)+vec2(9.,uT*.8))-.47);u+=f*k*uFlow*(uMode==3?.03:.022);}

 if(uMode==4){vec3 m=texture(uTex,uv).rgb;m.g=max(0.,m.g-.02)*smoothstep(0.,.05,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));vec2 px=1.5/vec2(textureSize(uTex,0));float gx=texture(uTex,uv+vec2(px.x,0)).b-texture(uTex,uv-vec2(px.x,0)).b,gy=texture(uTex,uv+vec2(0,px.y)).b-texture(uTex,uv-vec2(0,px.y)).b;
  vec3 n=normalize(vec3(-gx*7.,-gy*7.,1.));float df=clamp(dot(n,normalize(vec3(uLd,.7))),0.,1.);float nz=fbm(uv*vec2(11.,7.)+3.);float rv=uLit*1.45-(1.-uv.y)*.62-nz*.62;float k=smoothstep(0.,.10,rv),hot=smoothstep(-.02,.05,rv)*smoothstep(.26,.05,rv)*step(uLit,.999);
  float edge=smoothstep(.30,.50,m.b)*smoothstep(.86,.55,m.b);float sw=exp(-pow((uv.x+uv.y*.3-fract(uT*.16)*2.4+.5)*9.,2.));
  float gr=fbm(uv*vec2(70.,9.)+7.)*.5+fbm(uv*30.)*.5;vec3 gold=vec3(1.,.90,.68);float v=smoothstep(.22,.82,uv.y),inr=smoothstep(.62,.98,m.b);
  vec3 body=mix(mix(gold,uMagic,.25)*.98,mix(uRim,uMagic,.12)*.74,v)*uSat*(.30+.62*df+.42*gr)*mix(1.,.80,inr)+gold*pow(df,10.)*(1.-inr)*.75+uMagic*sw*.40;float fa=m.r*k;
  vec3 c4=body*fa+uMagic*hot*m.r*1.6+uRim*edge*uRimI*(1.-k)*1.25+uRim*m.g*uEmis*(.42*k+.30*uRimI*(1.-k))+(uMagic*m.r+uRim*m.g)*uFlash;
  float al=clamp(max(fa,m.g*uDrama*max(k,uRimI*.5)),0.,1.);o=vec4(c4,al)*uA;return;}
 vec4 t=uLod>0.?textureLod(uTex,u,max(0.,uLod+ls)):texture(uTex,u);if(t.a<.003){discard;}vec3 c=t.rgb/t.a;vec3 col;
 if(uMode==1){float g=dot(c,vec3(.3,.59,.11));vec3 un=mix(vec3(g),c,.75)*.085;float sw=.88+.12*sin(uT*.7+uv.y*4.);col=mix(un,c*(1.-.25*uDrama*smoothstep(.35,1.,uv.y))*mix(1.,sw,uDrama),uLit)+c*uFlash*.7+uRim*uFlash*.08;col=mix(vec3(dot(col,vec3(.3,.59,.11))),col,uSat);o=vec4(col,1.)*t.a*ca*uA;}
 else if(uMode==2){vec2 px=vec2(1./1024.,1./1536.)*3.;const vec3 lw=vec3(.3,.59,.11);
  float gx=dot(textureLod(uTex,u+vec2(px.x,0),max(0.,1.5+ls)).rgb-textureLod(uTex,u-vec2(px.x,0),max(0.,1.5+ls)).rgb,lw),gy=dot(textureLod(uTex,u+vec2(0,px.y),max(0.,1.5+ls)).rgb-textureLod(uTex,u-vec2(0,px.y),max(0.,1.5+ls)).rgb,lw);
  vec3 n=normalize(vec3(-gx*4.,-gy*4.,1.));vec2 ld=normalize(uLd+1e-4);float df=clamp(dot(n,normalize(vec3(ld*.9,.62))),0.,1.3);
  vec2 ud=ld*vec2(1.,.6667);float r1=1.-textureLod(uTex,u+ud*.030,max(0.,3.6+ls)).a,r2=1.-textureLod(uTex,u+ud*.0085,max(0.,1.6+ls)).a;float rim=r1*r1*.5+r2*.85;rim*=smoothstep(.15,.9,t.a);
  float m=max(c.r,max(c.g,c.b)),nn=min(c.r,min(c.g,c.b)),sa=(m-nn)/max(m,.05);float em=smoothstep(.86,.985,dot(normalize(c+.001),normalize(uMagic)))*smoothstep(.35,.8,sa)*smoothstep(.3,.85,m);
  float foot=mix(1.,.45,uDrama*smoothstep(.55,1.,uv.y));
  vec3 un=c*vec3(.035,.035,.055)+c*em*uEmis;vec3 li=c*mix(1.,.45+.95*df,uDrama*.75)*foot+c*em*uEmis*.10;
  col=mix(un,li,uLit)+uRim*rim*uRimI+c*uFlash*.75+uRim*uFlash*.10;col=mix(vec3(dot(col,lw)),col,uSat);float ft=smoothstep(.52,.68,uv.y),fx=min(uv.x,1.-uv.x)+(fbm(uv*vec2(5.,9.))-.5)*.05;float fe=mix(1.,smoothstep(.0,.13,fx)*smoothstep(0.,.02,min(uv.x,1.-uv.x)),ft);o=vec4(col,1.)*t.a*ca*uA*fe;}
 else{col=c*mix(.25,1.12,uLit)+c*uFlash;col=mix(vec3(dot(col,vec3(.3,.59,.11))),col,uSat);float a=t.a*ca*uA*(.82+.18*sin(uT*1.7+uv.x*6.));o=vec4(col*a,a*.45);}
}`;
export const FS_HOLE = `#version 300 es
precision highp float;in vec2 wp;out vec4 o;uniform vec2 uP;uniform float uHole,uT,uDim;uniform vec3 uCol;
${NOISE}
// Clears everything outside the opening ring, so the live Shop shows there, and lights the ring's edge.
void main(){float r=length(wp-uP),e=r-uHole-(fbm(wp*.012+uT*.5)-.5)*46.,a=smoothstep(-10.,30.,e);
 if(uDim>0.){o=vec4(0.,0.,0.,a*uDim*(.34+.34*smoothstep(150.,1000.,r)));return;}
 o=vec4(uCol*exp(-max(e,0.)/34.)*.75*a,a);}`;
export const VS_FX = `#version 300 es
layout(location=0) in vec2 p;layout(location=1) in vec2 q;layout(location=2) in vec4 c;layout(location=3) in vec4 k;layout(location=4) in float ad;uniform float uHw;out vec2 u;out vec4 col;flat out vec4 par;flat out float add;
void main(){u=q;col=c;par=k;add=ad;gl_Position=vec4((p.x-960.)/uHw,1.-p.y/540.,0,1);}`;
/** The effect pieces, one kind per branch. Every kind fades to nothing before its square ends. 0 glow, 1 spark,
 *  2 ring, 4 flare, 6 beams, 7 mist, 8 torn ring, 10 line of light, 13 dark seam, 14 the Shop stepping
 *  back, 15 the shade behind the choice's words, 16-19 the rings of the charge: smoke, silk, tendrils, aura. */
export const FS_FX = `#version 300 es
precision highp float;in vec2 u;in vec4 col;flat in vec4 par;flat in float add;out vec4 o;uniform float uT;
${NOISE}
void main(){int k=int(par.x+.5);float r=length(u),a=0.;vec3 c=col.rgb;
 if(k==0){a=pow(max(0.,1.-r),2.2);}
 else if(k==1){float x=u.x*.5+.5;a=smoothstep(0.,.55,x)*smoothstep(1.,.86,x)*exp(-u.y*u.y*9.)*smoothstep(1.,.6,abs(u.y));c=mix(c,vec3(1.),smoothstep(.6,.95,x)*.7);}
 else if(k==2){float th=par.y*.7778,d=abs(r-.7);a=(smoothstep(th,th*.35,d)+.32*exp(-d/(th*3.5)))*smoothstep(1.,.80,r);float an=fract(atan(u.y,u.x)/6.28318+.25);a*=smoothstep(par.z+.004,par.z-.004,an);float fl=abs(fract(an-par.w+.5)-.5);c+=c*3.*exp(-fl*22.)*step(0.,par.w);}
 else if(k==4){a=exp(-abs(u.y)*par.y)*pow(max(0.,1.-abs(u.x)),2.)+.6*pow(max(0.,1.-r*3.),2.);c=mix(c,vec3(1.),pow(max(0.,1.-r*2.),2.));}
 else if(k==6){float an=atan(u.y,u.x);float n=vn(vec2(an*5.+par.y,par.z*.7))*.6+vn(vec2(an*13.+par.y*3.,par.z))*.4;a=smoothstep(.45,.95,n)*pow(max(0.,1.-r),1.4)*smoothstep(.02,.16,r);}
 else if(k==7){float n=fbm(u*vec2(par.w,1.6)+vec2(par.y+par.z*.25,par.z*.12));a=smoothstep(.34,.8,n)*smoothstep(1.,.30,length(u*vec2(.92,1.)));}
 else if(k==8){float n=fbm(vec2(atan(u.y,u.x)*3.,par.z));float d=abs(r-.82);a=exp(-d/(par.y*(.5+n)))*smoothstep(1.,.9,r);}
 else if(k==10){a=exp(-abs(u.x)*par.y)*smoothstep(1.,.45,abs(u.x))*smoothstep(1.,min(par.z,.97),abs(u.y));c=mix(c,vec3(1.),exp(-abs(u.x)*par.y*3.)*.8);}
 else if(k>=16&&k<=19){float d=r-.6,an=atan(u.y,u.x),tg=par.y,sd=par.w,sp=an+log(max(r,.02)/.6)*1.5;vec2 e=vec2(cos(sp),sin(sp));
  float w=fbm(e*1.7+vec2(sd,uT*.22)),n=0.;
  if(k==16){n=fbm(e*2.3+vec2(d*9.,-d*7.)+w*1.6+sd*1.7-uT*.12);float q=d+(w-.5)*.20,wd=mix(.13,.085,tg);float body=exp(-q*q/(wd*wd)*(q>0.?.62:1.35));a=body*(.10+1.05*smoothstep(.36,.70,n))+.40*exp(-abs(q)*30.)*smoothstep(.3,.62,n);c=mix(c,vec3(1.),.45*exp(-abs(q)*22.)*n);}
  else if(k==17){for(int i=0;i<5;i++){float f=float(i),ph=sd*2.+f*1.9+uT*(.5+.13*f),am=mix(.085,.040,tg),R=.6+am*sin(an*(2.+mod(f,3.))+ph)+am*.5*sin(an*(3.+f)-ph*.7)+(f-2.)*.018;float x=r-R,lit=.30+.70*pow(.5+.5*sin(an*(1.+mod(f,2.))+ph*1.3+f),1.6);a+=(.50*exp(-abs(x)*62.)+.20*exp(-max(x,0.)*15.)*smoothstep(-.012,.012,x))*lit;}a*=.62+.5*w;c=mix(c,vec3(1.),clamp(a-.45,0.,.6));}
  else if(k==18){float N=4.+mod(sd,3.),ph=fract(an*N/6.28318+(w-.5)*.55+sd*.37),R=.6+(.5-ph)*mix(.26,.15,tg)+(w-.5)*.10,wd=mix(.018,.082,sqrt(ph)*(1.-ph*.35)),x=r-R;n=fbm(e*3.1+vec2(d*12.,sd)-uT*.2);float env=pow(ph,1.25)*smoothstep(1.,.84,ph);a=env*(exp(-x*x/(wd*wd))*(.28+.95*smoothstep(.32,.68,n))+.55*exp(-abs(x)*48.));a+=.10*exp(-d*d*60.)*n*2.;c=mix(c,vec3(1.),.6*env*exp(-abs(x)*40.));}
  else{float o=max(d,0.);n=fbm(e*3.4+vec2(sd,sd*.7)-vec2(cos(an),sin(an))*(uT*1.1-o*2.2));float h=mix(.05,.40,n*n*1.5)*mix(1.,.72,tg);a=d<0.?exp(d*17.):pow(max(0.,1.-o/h),1.5);a*=.45+.75*n;c=mix(c,vec3(1.),.55*exp(-abs(d)*20.)*n);}
  float g=fract(an/6.28318+.25);a*=smoothstep(par.z+.02,par.z-.22,g*.8)*mix(smoothstep(0.,.2,g)*smoothstep(1.,.86,g),1.,smoothstep(.75,1.05,par.z))*smoothstep(1.,.80,r)*smoothstep(.02,.14,r);}
 else if(k==13){float w=max(fwidth(u.x),1e-4)*1.1;a=(1.-smoothstep(par.y-w,par.y+w,abs(u.x)));}
 else if(k==14){a=.34+.34*smoothstep(150.,1000.,r*par.y);}
 else if(k==15){a=smoothstep(0.,.49,u.y*.5+.5);}
 a*=col.a;if(a<.0015)discard;o=vec4(c*a,a*(1.-add));}`;
export const VS_FULL = `#version 300 es
layout(location=0) in vec2 q;out vec2 uv;void main(){uv=q;gl_Position=vec4(q*2.-1.,0,1);}`;
export const FS_DOWN = `#version 300 es
precision highp float;in vec2 uv;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;uniform float uTh;
vec3 s(vec2 d){vec3 c=texture(uTex,uv+d*uPx).rgb;if(uTh>0.){float m=max(c.r,max(c.g,c.b));c*=smoothstep(uTh,uTh+.7,m);c=min(c,vec3(6.));}return c;}
void main(){o=vec4((s(vec2(0))*4.+s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))/8.,1.);}`;
export const FS_UP = `#version 300 es
precision highp float;in vec2 uv;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;void main(){vec3 c=vec3(0);c+=texture(uTex,uv+vec2(-2,0)*uPx).rgb+texture(uTex,uv+vec2(2,0)*uPx).rgb+texture(uTex,uv+vec2(0,2)*uPx).rgb+texture(uTex,uv+vec2(0,-2)*uPx).rgb;
c+=2.*(texture(uTex,uv+vec2(-1,1)*uPx).rgb+texture(uTex,uv+vec2(1,1)*uPx).rgb+texture(uTex,uv+vec2(1,-1)*uPx).rgb+texture(uTex,uv+vec2(-1,-1)*uPx).rgb);o=vec4(c/12.,1.);}`;
/** Bloom, camera, shock and tone, with the alpha kept: where nothing is drawn the live Shop shows through. */
export const FS_POST = `#version 300 es
precision highp float;in vec2 uv;out vec4 o;uniform sampler2D uTex,uBl;uniform vec4 uS[3];uniform float uSw[3];uniform vec4 uCam;uniform vec4 uFl;uniform float uBloom,uCh,uVig,uT,uExp;uniform vec3 uRad;uniform float uHw,uFade;
${NOISE}
void main(){vec2 w=vec2(960.+(uv.x*2.-1.)*uHw,(1.-uv.y)*1080.);vec2 c=vec2(960,540);float cs=cos(uCam.w),sn=sin(uCam.w);w=c+mat2(cs,sn,-sn,cs)*(w-c)/uCam.z-uCam.xy;
 float gl=0.;for(int i=0;i<3;i++){if(uS[i].w==0.)continue;vec2 d=w-uS[i].xy;float r=length(d),x=(r-uS[i].z)/uSw[i];float f=exp(-x*x);w+=normalize(d+.01)*f*x*uS[i].w*1.9;gl+=f*uS[i].w*.0022;}
 vec2 u=vec2((w.x-960.)/uHw*.5+.5,1.-w.y/1080.);vec2 e=(u-.5)*uCh*.008;vec3 col;float al;
 if(uRad.z>0.){col=vec3(0);al=0.;vec2 pc=vec2((uRad.x-960.)/uHw*.5+.5,1.-uRad.y/1080.);for(int i=0;i<10;i++){float k=1.-uRad.z*(float(i)+h21(gl_FragCoord.xy*.1))/10.;vec2 q=pc+(u-pc)*k;col+=vec3(texture(uTex,q+e).r,texture(uTex,q).g,texture(uTex,q-e).b);al+=texture(uTex,q).a;}col/=10.;al/=10.;}
 else{vec4 m=texture(uTex,u);col=vec3(texture(uTex,u+e).r,m.g,texture(uTex,u-e).b);al=m.a;}
 col+=texture(uBl,u).rgb*uBloom;col+=gl*.6;col*=uExp;col+=uFl.rgb*uFl.a;
 vec2 v=uv-.5;col*=1.-uVig*smoothstep(.25,.95,dot(v,v)*2.4);
 vec3 hi=max(col-.82,0.);col=min(col,.82)+hi/(1.+hi*2.2)*.40;col+=(h21(gl_FragCoord.xy+fract(uT)*91.)-.5)*.012*al;o=vec4(max(col,0.),clamp(al,0.,1.))*uFade;}`;
