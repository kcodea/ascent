/**
 * THE RIFT'S SHADERS. Every pass works in WORLD units: the 1920 x 1080 board the owner tuned the look on (y down, the
 * End Turn gem at G). `uV` is the part of that world a canvas shows, so one set of numbers fits any window size.
 * The seam is one formula of (time, how sealed, where it is torn): it is never a picture, so any moment of it can grow
 * into the next one.
 */
export const RIFT_GEM = { x: 1591.6, y: 461.4, w: 45.3, h: 48.9 } as const;
/** The board's centre line, and the two pinned ends of the seam. */
export const RIFT_LINE = 465, RIFT_X0 = 392, RIFT_X1 = 1523;
/** The part of the world drawn behind the cards. Everything fades out before its edges, so no box ever shows. */
export const RIFT_VIEW = { x: 320, y: 60, w: 1600, h: 820 } as const;
/** How many wounds the seal can carry at once. */
export const MAX_WOUNDS = 10, MAX_RINGS = 6;

const HELP = `
uniform sampler2D uN;
vec4 nz(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return textureLod(uN,(i+f+.5)/256.,0.);}
float vn(vec2 p){return nz(p).r;}
float fbm(vec2 p){return .5*nz(p).r+.25*nz(p*2.03+17.1).g+.125*nz(p*4.1+41.7).b+.0625*nz(p*8.3+9.2).a;}
float ridge(vec2 p){float n=vn(p);return 1.-abs(n*2.-1.);}
vec2 tw(vec2 p,vec2 c,float r,float a){vec2 d=p-c;float k=a*exp(-dot(d,d)/(r*r)),s=sin(k),o=cos(k);return c+vec2(o*d.x-s*d.y,s*d.x+o*d.y);}
float sq(float x){return x*x;}`;

export const VS_QUAD = `#version 300 es
layout(location=0) in vec2 q;uniform vec4 uR,uV;out vec2 p;out vec2 uv;
void main(){p=uR.xy+q*uR.zw;uv=q;vec2 c=(p-uV.xy)/uV.zw;gl_Position=vec4(c.x*2.-1.,1.-c.y*2.,0,1);}`;
export const VS_FULL = `#version 300 es
layout(location=0) in vec2 q;out vec2 uv;void main(){uv=q;gl_Position=vec4(q*2.-1.,0,1);}`;

export const FS_SEAM = `#version 300 es
precision highp float;in vec2 p;in vec2 uv;out vec4 o;
uniform float uT,uS,uBeat,uAct,uWid,uThin,uBk,uHd,uBig,uWisp,uSwl,uStr,uIn,uRag,uDeep,uSta,uPkH,uPkN,uRpl,uFlo,uThR,uRch,uEdg,uPn,uPf,uPN,uPg,uWd,uPa0,uPa1,uPx,uSl;
uniform vec4 uWn[${MAX_WOUNDS}];uniform vec2 uCk;uniform vec3 cA,cB,cC;
const vec2 G=vec2(${RIFT_GEM.x},${RIFT_GEM.y});const float Y=${RIFT_LINE}.,X0=${RIFT_X0}.,XE=${RIFT_X1}.,XB=1517.,MID=943.;
${HELP}
// the crack lies in the table and never moves; its last stretch leans to the gem's height
float cy(float x){float u=clamp((x-X0)/((G.x-X0)/127.),0.,127.);return Y+(G.y-Y)*smoothstep(104.,117.,u);}
float pl(float x,float s){float i=floor(x);return mix(vn(vec2(i,s)),vn(vec2(i+1.,s)),x-i)-.5;}
float strands(vec2 q){vec2 w=vec2(fbm(q*.55+vec2(uT*.06,3.1)),fbm(q*.55+vec2(8.3,-uT*.05)))-.47;q+=w*(1.1+1.5*uSwl);
 float f=length(fwidth(q)),a=pow(ridge(q),5.)*smoothstep(.75,.2,f),b=pow(ridge(q*2.1+13.7),6.)*smoothstep(.36,.10,f),c=fbm(q*1.3+5.);return a*(.35+c)+b*.6*(.2+c)+smoothstep(.36,.85,c)*.42;}
vec4 ink(float d,float h){d=max(d,0.);h=max(h,0.);float cv=1.-exp(-d*1.35);vec3 c=mix(cA,cB,clamp(.34+d*.36,0.,1.));return vec4(c*cv*1.06+cB*cv*cv*.16+mix(cB,cC,clamp(h*1.3,0.,1.))*h*1.25,cv*.80);}
vec4 over(vec4 a,vec4 b){return vec4(b.rgb+a.rgb*(1.-b.a),b.a+a.a*(1.-b.a));}
float star(vec2 q,float c,float s){vec2 i=floor(q/c),f=q/c-i;vec4 r=textureLod(uN,(i+.5+s)/256.,0.);vec2 d=(f-.25-.5*r.xy)*c;return step(.62,r.z)*exp(-dot(d,d)/(1.2+2.6*r.w*r.w))*(.45+.55*sin(uT*(1.+2.*r.x)+r.w*40.));}
// what lies on the other side. n = -1 at the top lip, 1 at the bottom lip
vec3 inner(vec2 c,float n,float hh){float fl=uT*(.8+uAct);vec3 k=cA*mix(.16,.34,uAct);vec2 a=vec2(c.x*.0052-fl*.16,c.y*.013);
 vec2 w=vec2(fbm(a*1.3+vec2(uT*.05,2.)),fbm(a*1.3+vec2(7.,-uT*.04)))-.47;float f=fbm(a*1.7+w*2.4),g=fbm(a*3.1-w*2.+9.);
 k+=cA*1.25*smoothstep(.34,.72,f)+cB*.80*pow(smoothstep(.40,.78,g*.6+f*.5),2.)+cB*.42*strands(a*1.25+w*.9+vec2(-fl*.12,0.));
 float cu=0.;for(int i=0;i<3;i++){float f=float(i),yy=hh*.8*(.6*sin(c.x*(.0058+.0021*f)-fl*(.7+.25*f)+f*2.2)+.4*sin(c.x*.0117-fl*.9+f*3.1)),v=abs(c.y-yy);cu+=(exp(-v/9.)*.30+exp(-v/2.4)*.34)*pow(.5+.5*sin(c.x*.0062-fl*1.3+f*2.1),2.);}k+=(cB*.9+cC*.25)*cu*.5;
 k+=cC*1.5*uSta*(star(c-vec2(fl*24.,0.),23.,3.)+.6*star(c-vec2(fl*11.,0.),13.,31.));
 float ht=exp(-sq(c.y/(hh*.34+2.)))*smoothstep(.36,.62,fbm(vec2(c.x*.0075-fl*.22,c.y*.02+3.)));k+=(cB*1.05+cC*.40)*ht*.35+cB*.105*pow(abs(sin(c.x*.0085-c.y*.045*sign(c.y)-uT*.3)),18.);
 return k*mix(.50,1.12,smoothstep(-1.05,.25,n))+cB*.42*smoothstep(.45,1.,n);}
// how open each push has forced it, spreading out from where it landed
float punch(float f){return f<=0.?0.:1.-exp(-f*10.)*cos(f*11.);}
float wdAt(float x){return uPf<0.?uWd:clamp(mix(uPa0,uPa1,punch(uPf-abs(x-uPx)/1200.*.26)),0.,1.2);}
// x = open here (behind the beam it is sealed; only a wound opens it again), y = how hard a fresh wound gapes
vec2 seal(float x){if(uSl<=0.)return vec2(1.,0.);float r=vn(vec2(x*.031,17.)),m=smoothstep(0.,1.,(x-uSl)/(24.+120.*r)),g=0.;for(int i=0;i<${MAX_WOUNDS};i++){if(uWn[i].x<=0.)break;float w=pow(clamp((uWn[i].y-abs(x-uWn[i].x))/(70.+130.*r),0.,1.),.85);m=max(m,w);g+=uWn[i].z*w*exp(-sq((x-uWn[i].x)/90.));}return vec2(m,g);}
vec2 shp(float x,vec2 sl){float b=x-X0,o=smoothstep(-3.,46.,b)*smoothstep(XB+3.,XB-46.,x)*(.34+.66*smoothstep(0.,300.,b));
 float n=clamp(b/(XE-X0),0.,1.),l=pow(max(4.*n*(1.-n),0.),.58)*smoothstep(-.004,.085,n)*smoothstep(-.004,.085,1.-n),w=wdAt(x),kh=min(w*1.18-w*abs(x-MID)/1150.*.18,1.1);
 return vec2((uThin*o*(1.+.35*uBeat)+l*50.*kh*uWid*(1.+.05*uBeat))*uBk,clamp(max(o,l*min(w*2.,1.)*1.4),0.,1.))*sl.x*vec2(1.+1.5*sl.y,1.);}
vec2 sh2(float x,vec2 sl){vec2 s=shp(x,sl);if(uHd<=0.)return s;float n=clamp((x-X0)/(XE-X0),0.,1.),o=pow(max(4.*n*(1.-n),0.),.55)*smoothstep(-.004,.085,n)*smoothstep(-.004,.085,1.-n),a=max(uHd-(G.x-x)/2900.,0.)*1.25,k=a<=0.?0.:1.-exp(-a*8.)*cos(a*13.);return mix(s,vec2(o*50.*uBig,o),clamp(k,0.,1.25));}
// a thin seam has no room for its edges to ripple, so the line itself does, still at both ends
float thinOn(float x,float hh){float e=smoothstep(0.,110.,x-X0);return e*e*smoothstep(0.,110.,XE-x)*(1.-smoothstep(7.,17.,hh))*(1.-smoothstep(21.,21.08,uS));}
float thinR(float x,float on){float xp=MID+(x-MID)*uPkN,x1=xp-uFlo*uT*44.*uPkN;return uThR*uPkH*on*(pl(xp/43.,5.)*9.+pl(xp/17.,8.)*4.+uRpl*((vn(vec2(x1*.021,uT*.28+31.))-.5)*5.+(vn(vec2(x1*.052,uT*.5+5.))-.5)*3.));}
float thinE(float x,float on,float sg){float x1=MID+(x-MID)*uPkN-uFlo*uT*70.*uPkN;return uThR*uPkH*uRpl*on*(max(0.,vn(vec2(x1*.030+sg*9.,uT*.35+sg*4.+13.))-.42)*17.+max(0.,vn(vec2(x1*.075+sg*5.,uT*.6+2.))-.5)*8.);}
vec4 fx(vec2 q){vec2 sl=seal(q.x),s0=sh2(q.x,sl);float hh=s0.x,op=s0.y,on=thinOn(q.x,hh),md=cy(q.x)+thinR(q.x,on),y=q.y-md,sg=y<0.?-1.:1.,lv=smoothstep(.4,1.6,hh);
 // the torn edge, and the ripples that run along it: strongest in the middle, nothing at all at the two ends
 float xp=MID+(q.x-MID)*uPkN,up=(pl(xp/43.,3.+sg)*17.+pl(xp/16.,9.+sg)*7.)*uRag*uPkH*min(hh/15.,1.)*smoothstep(8.,20.,hh),h=max(hh+up,0.);
 float en=smoothstep(0.,190.,q.x-X0)*smoothstep(0.,190.,XE-q.x),x1=xp-uFlo*uT*46.*uPkN,wv=(vn(vec2(x1*.017,uT*.16+sg*4.+20.))-.5)*1.5+(vn(vec2(x1*.041+sg*7.,uT*.30+11.))-.5)*.75+.22*sin(x1*.030+sg*1.7);
 float kt=uPf-abs(q.x-uPx)/1200.*.26,kick=uPf<0.?0.:exp(-max(kt,0.)*4.)*step(0.,kt);
 h=max(h+wv*en*min(h*.42,9.5)*uRpl*uPkH*smoothstep(8.,20.,hh)*(1.+.7*kick*uPg),h*.3)+thinE(q.x,on,sg);
 float d=abs(y)-h,yb=q.y-Y,in_=smoothstep(1.1,-1.1,d)*lv;vec3 k=vec3(0.);
 if(in_>0.){vec2 v=(q-vec2(G.x,Y))*.0052;float ne=fbm(v*vec2(1.4,3.2)+vec2(-uT*.10,uT*.02)),n2=fbm(v*vec2(3.,7.)+vec2(-uT*.22,4.)+ne*1.6),fa=pow(abs(sin(q.x*.012-y*.05*sg-uT*.35)),18.);
  k=mix(cA*.75,cB*1.05,smoothstep(.25,.75,ne))+cB*pow(n2*1.5,3.)*.8+cC*fa*.15+cC*1.3*uSta*(star(vec2(q.x-uT*16.,yb),25.,3.)+.6*star(vec2(q.x-uT*8.,yb),14.,31.))+cC*exp(-abs(y)/5.)*.30*smoothstep(16.,6.,hh);
  float dp=uDeep*smoothstep(9.,38.,hh);if(dp>0.)k=mix(k,inner(vec2(q.x,yb),y/max(h,1.),h),dp);
  // richer blue: less white, more colour, darkest just inside the rim. Only the inside of the rift ever gets darker
  float lu=dot(k,vec3(.25,.4,.35)),hi=smoothstep(.75,1.5,lu);k=mix(k,max(mix(vec3(lu),k,1.+.9*uRch),0.)*vec3(1.-.45*min(uRch,1.6),1.-.30*uRch,1.-.02*uRch)*(1.-.16*uRch),1.-hi*.7);k*=1.-min(.5*uEdg,.9)*exp(min(d+1.5,0.)/max(3.,hh*.32))*smoothstep(3.,9.,hh);}
 vec4 c=vec4(k,1.)*in_*.97;float eg=exp(-abs(d)/1.7)*lv,gl=exp(-max(d,0.)/11.)*lv*smoothstep(-3.,60.,min(q.x-X0,XE-q.x)),ow=op;
 if(uSl>0.){float ms=(sl.x*2.+seal(q.x-24.).x+seal(q.x+24.).x)*.25;gl=exp(-max(abs(y)-h,0.)/11.)*smoothstep(-3.,60.,min(q.x-X0,XE-q.x))*ms*sqrt(ms);ow=smoothstep(10.,190.,q.x-uSl);for(int i=0;i<${MAX_WOUNDS};i++){if(uWn[i].x<=0.)break;ow=max(ow,smoothstep(0.,130.,uWn[i].y-abs(q.x-uWn[i].x)));}ow*=smoothstep(0.,40.,q.x-X0);}
 // smoke that leaks out and curls away. It thins toward both tips along a slanted, uneven edge, so it never has a wall
 float ay=abs(y),lk=0.;if(ow>0.&&in_<1.&&ay<260.){vec2 s=q;for(int i=0;i<5;i++){float f=float(i),g=mod(f,2.)*2.-1.;s=tw(s,vec2(X0+(XB-X0)*fract(f*.21+.12+uT*.006),md+g*(hh+15.)),40.+f*4.,g*(2.2+.5*sin(uT*.4+f))*uSwl);}
  float e=max(abs(s.y-md)-h,0.);lk=strands(vec2(s.x*.0085-uT*.26,(s.y-Y)*.028+uT*.05*sg))*exp(-e/(22.+26.*uWd))*ow*(1.15+.5*uWd)*uWisp*(1.-in_);
  float hz=(fbm(vec2(q.x*.006-uT*.05,q.y*.012+uT*.04))-.47)*150.;lk*=smoothstep(0.,1.,(q.x-X0-6.-ay*1.05+hz*min(1.,ay/50.))/230.)*smoothstep(0.,1.,(XE-6.-q.x-ay*1.05+hz*min(1.,ay/50.))/230.)*smoothstep(205.,95.,ay+hz*.35);}
 c=over(ink(lk+gl*.35,lk*lk*.35),c);c.rgb+=cC*eg*(.95+.5*uBeat+.8*uEdg)+cB*gl*(1.-in_)*(.25+.25*uWd)*(1.-.3*min(uEdg,2.));
 if(uPf>=0.){float pu=smoothstep(0.,.035,kt)*exp(-max(kt,0.)*8.)*uPg*(.6+.4*(uPn+1.)/uPN);c.rgb+=(cC*eg*.9+cB*exp(-max(d,0.)/18.)*lv*(1.-in_)*.55*smoothstep(-3.,60.,min(q.x-X0,XE-q.x))+cB*in_*.35)*pu;}
 // the seal: one thin bright thread along the closed line
 if(uSl>0.){float m=(1.-sl.x)*smoothstep(0.,70.,uCk.y-abs(q.x-uCk.x))*smoothstep(X0-2.,X0+50.,q.x)*smoothstep(XE+2.,XE-50.,q.x)*smoothstep(-6.,10.,uSl-q.x),sh=.70+.30*sin(q.x*.03-uT*3.)+.5*uBeat;
  c.rgb+=(cC*exp(-abs(y))*.75+cB*exp(-abs(y)/5.)*.55+cA*exp(-abs(y)/16.)*.35)*m*sh;}
 return c;}
void main(){vec4 c=fx(p)*uStr;c.a=min(c.a,.96);float g=smoothstep(130.,70.,abs(p.y-G.y)),e=smoothstep(350.,376.,p.x)*smoothstep(205.,262.,p.y)*smoothstep(738.,690.,p.y)*uIn*(1.-smoothstep(mix(1545.,1610.,g),mix(1582.,1650.,g),p.x));o=c*e;}`;

/** Glows, sparks, stars, ribbons and smoke rings, all in one batch. `uLit` 1 = the canvas that lies over the interface:
 *  each piece is turned into light (it can only brighten what is under it), kept to the lobby rail by `uRail`. */
export const VS_BITS = `#version 300 es
layout(location=0) in vec2 a;layout(location=1) in vec2 q;layout(location=2) in vec4 c;layout(location=3) in vec4 k;uniform vec4 uV;out vec2 u;out vec2 w;out vec4 col;flat out vec4 par;
void main(){u=q;w=a;col=c;par=k;vec2 c2=(a-uV.xy)/uV.zw;gl_Position=vec4(c2.x*2.-1.,1.-c2.y*2.,0,1);}`;
export const FS_BITS = `#version 300 es
precision highp float;in vec2 u;in vec2 w;in vec4 col;flat in vec4 par;out vec4 o;uniform float uT,uRail;
const vec2 G=vec2(${RIFT_GEM.x},${RIFT_GEM.y});
${HELP}
void main(){int k=int(par.x+.5);float r=length(u),a=0.;vec3 c=col.rgb;
 if(k==0)a=pow(max(0.,1.-r),2.2);
 else if(k==1){float x=u.x*.5+.5;a=smoothstep(0.,.7,x)*smoothstep(1.,.86,x)*exp(-u.y*u.y*9.)*smoothstep(1.,.6,abs(u.y));c=mix(c,vec3(1.),smoothstep(.55,.95,x)*.7);}
 else if(k==2){a=exp(-abs(u.y)*22.)*pow(max(0.,1.-abs(u.x)),2.5)+.7*pow(max(0.,1.-r*3.),2.);c=mix(c,vec3(1.),pow(max(0.,1.-r*2.),2.));}
 else if(k==3){float x=abs(u.y);float n=fbm(vec2(u.x*.012+par.y,u.y*1.2+par.y*3.)-vec2(uT*par.z,0.));a=(.75*exp(-x*x*22.)+.55*exp(-x*x*3.5)*smoothstep(.30,.62,n))*smoothstep(1.,.55,x);c=mix(c,vec3(1.),exp(-x*x*60.)*par.w);}
 else if(k==4){float d=1.-abs(u.x)-abs(u.y);a=smoothstep(.02,.16,d);}
 else{float d=r-.6,an=atan(u.y,u.x),sd=par.w,sp=an+log(max(r,.02)/.6)*1.5;vec2 e=vec2(cos(sp),sin(sp));float w=fbm(e*1.7+vec2(sd,uT*.22));
  if(k==5){for(int i=0;i<5;i++){float f=float(i),ph=sd*2.+f*1.9+uT*(.5+.13*f),am=.065,RR=.6+am*sin(an*(2.+mod(f,3.))+ph)+am*.5*sin(an*(3.+f)-ph*.7)+(f-2.)*.018;float x=r-RR,lit=.30+.70*pow(.5+.5*sin(an*(1.+mod(f,2.))+ph*1.3+f),1.6);a+=(.50*exp(-abs(x)*62.)+.20*exp(-max(x,0.)*15.)*smoothstep(-.012,.012,x))*lit;}a*=.62+.5*w;c=mix(c,vec3(1.),clamp(a-.45,0.,.6));}
  else{float n=fbm(e*2.3+vec2(d*9.,-d*7.)+w*1.6+sd*1.7-uT*.12),q=d+(w-.5)*.20,wd=mix(.13,.085,par.y);a=exp(-q*q/(wd*wd)*(q>0.?.62:1.35))*(.10+1.05*smoothstep(.36,.70,n))+.40*exp(-abs(q)*30.)*smoothstep(.3,.62,n);c=mix(c,vec3(1.),.45*exp(-abs(q)*22.)*n);}
  a*=smoothstep(1.,.80,r)*smoothstep(.02,.14,r);}
 a*=col.a;if(uRail>0.)a*=smoothstep(1612.,1640.,w.x)*smoothstep(1700.,1726.,w.x+max(0.,w.y-250.)*8.)*smoothstep(806.,798.,w.y)*smoothstep(84.,90.,abs(w.x-G.x)+abs(w.y-G.y))*smoothstep(88.,94.,length(w-vec2(1591.,719.)));
 if(a<.0015)discard;float cv=k==6?.55:k==5?.42:k==3?.45:0.;vec3 z=c*a;if(uRail>0.){z=1.-exp(-z*1.12);cv=0.;}o=vec4(z,min(a*cv,.9));}`;

/** The gem as a window onto the same place the rift shows. */
export const FS_GEM = `#version 300 es
precision highp float;in vec2 p;in vec2 uv;out vec4 o;uniform float uT,uK,uSp;uniform vec3 cA,cB,cC;${HELP}
void main(){vec2 c=uv*2.-1.;float d=1.-abs(c.x)-abs(c.y),r=length(c)+.02,an=atan(c.y,c.x)+2.1*log(r)+uSp;vec2 e=vec2(cos(an),sin(an));float w=fbm(e*1.5+vec2(r*2.-uT*.2,3.)),b=pow(ridge(e*1.3+vec2(w*1.6,r*1.5-uT*.3)),3.);
 vec3 k=mix(cA*.35,cA*1.05,smoothstep(.3,.65,w))+cB*b*.75+cC*(exp(-r*r*16.)*.75+b*b*.22);float m=smoothstep(.05,.30,d)*uK*.92;o=vec4(min(k,vec3(1.))*m,m);}`;

export const FS_DOWN = `#version 300 es
precision highp float;in vec2 uv;out vec4 o;uniform sampler2D uTx;uniform vec2 uPx;uniform float uTh;vec3 s(vec2 d){vec3 c=texture(uTx,uv+d*uPx).rgb;if(uTh>0.)c*=.18+smoothstep(.75,1.9,max(c.r,max(c.g,c.b)));return min(c,vec3(5.));}
void main(){o=vec4((s(vec2(0))*4.+s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))/8.,1.);}`;
export const FS_UP = `#version 300 es
precision highp float;in vec2 uv;out vec4 o;uniform sampler2D uTx;uniform vec2 uPx;void main(){vec3 c=vec3(0);c+=texture(uTx,uv+vec2(-2,0)*uPx).rgb+texture(uTx,uv+vec2(2,0)*uPx).rgb+texture(uTx,uv+vec2(0,2)*uPx).rgb+texture(uTx,uv+vec2(0,-2)*uPx).rgb;
c+=2.*(texture(uTx,uv+vec2(-1,1)*uPx).rgb+texture(uTx,uv+vec2(1,1)*uPx).rgb+texture(uTx,uv+vec2(1,-1)*uPx).rgb+texture(uTx,uv+vec2(-1,-1)*uPx).rgb);o=vec4(c/12.*.62,1.);}`;

/**
 * The last pass, onto a see-through canvas over the real board. It works out what the board should look like (bent by the
 * ripples, lit by the rift) and writes only the DIFFERENCE from the board that is already on the page (`uBd`, a copy of the
 * same art): where nothing happens the canvas is empty. Because the canvas lies under every card, button and the Shop,
 * those can never bend; pieces painted INTO the board art (sockets, the gem's seat) are held still by the masks.
 * Without the board's art it still lights, but bends nothing.
 */
export const FS_OUT = `#version 300 es
precision highp float;in vec2 uv;out vec4 o;uniform sampler2D uFx,uBl,uBd;uniform vec4 uV,uSk[${MAX_RINGS}];uniform float uSw[${MAX_RINGS}],uGl,uBloom,uRip,uHas;uniform vec2 uPx;uniform vec3 cC;const vec2 G=vec2(${RIFT_GEM.x},${RIFT_GEM.y});
float box(vec2 w,vec2 c,vec2 h){return smoothstep(0.,50.,length(max(abs(w-c)-h,0.)));}
void main(){vec2 k=vec2(uv.x,1.-uv.y),w=uV.xy+k*uV.zw,d=vec2(0);float gl=0.;
 for(int i=0;i<${MAX_RINGS};i++){if(uSk[i].w==0.)continue;vec2 v=w-uSk[i].xy;float r=length(v),x=(r-uSk[i].z)/uSw[i],f=exp(-x*x);d+=v/(r+.01)*f*x*uSk[i].w*uRip;gl+=f*uSk[i].w*.0032*smoothstep(-1.,1.,x);}
 float inb=smoothstep(330.,380.,w.x)*smoothstep(1640.,1600.,w.x),edge=smoothstep(0.,60.,w.y-uV.y)*smoothstep(0.,60.,uV.y+uV.w-w.y)*smoothstep(0.,50.,w.x-uV.x)*smoothstep(0.,40.,uV.x+uV.z-w.x);vec4 f=texture(uFx,uv);
 if(uGl>0.){vec2 e=uPx*2.5;const vec3 t=vec3(.33);d+=clamp(vec2(dot(texture(uFx,uv-vec2(e.x,0)).rgb,t)-dot(texture(uFx,uv+vec2(e.x,0)).rgb,t),dot(texture(uFx,uv+vec2(0,e.y)).rgb,t)-dot(texture(uFx,uv-vec2(0,e.y)).rgb,t))*uGl*uRip,-26.,26.);}
 d*=edge*smoothstep(165.,225.,length(w-vec2(175.,850.)))*smoothstep(84.,150.,abs(w.x-G.x)+abs(w.y-G.y))*smoothstep(78.,130.,length(w-vec2(345.,712.)))*smoothstep(12.,60.,abs(w.y-742.)+max(0.,400.-w.x)+max(0.,w.x-1530.))*smoothstep(76.,126.,length(w-vec2(346.,200.)))*smoothstep(76.,126.,length(w-vec2(1591.,719.)))*box(w,vec2(1658.,190.),vec2(238.,62.))*box(w,vec2(1756.,525.),vec2(146.,266.));
 vec3 add=(f.rgb+texture(uBl,uv).rgb*uBloom*inb+cC*max(gl,0.)*.55*inb)*edge,E=exp(-max(add,0.)*1.12);float keep=1.-f.a*edge,mx=max(E.r,max(E.g,E.b))*keep;
 // light alone: never darker than the board
 vec4 lit=vec4(1.-E,1.-mx);
 vec4 b=texture(uBd,k)*uHas,n=texture(uBd,k+d/uV.zw)*uHas;float has=smoothstep(.98,1.,min(b.a,n.a));if(has>0.){vec3 c=1.-(1.-n.rgb*keep)*E;vec3 q=c/max(b.rgb,vec3(1e-3));float dst=clamp(min(mx,min(q.r,min(q.g,q.b))),0.,1.);lit=mix(lit,vec4(max(c-b.rgb*dst,0.),1.-dst),has);}
 o=lit;}`;
