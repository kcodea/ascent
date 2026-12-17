/* Small WebGL2 fire renderer. Everything is a pure function of time, so it can be paused, slowed and stepped. */
const W=1600,H=760,UW=190,UH=230;
const TAU=Math.PI*2,clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,lerp=(a,b,t)=>a+(b-a)*t,sst=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)};
const eIn=x=>x*x*x,eOut=x=>1-Math.pow(1-x,3),eIO=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
const seg=(t,a,b)=>clamp((t-a)/(b-a));
const spring=(t,f=.021,d=.0085)=>t<0?0:Math.exp(-t*d)*Math.cos(t*f);
function rnd(n){let x=Math.imul(n^0x9e3779b9,0x85ebca6b);x^=x>>>13;x=Math.imul(x,0xc2b2ae35);x^=x>>>16;return(x>>>0)/4294967296}
const R=(a,b)=>rnd(a*7919+b*104729+17);
const K={GLOW:0,SPARK:1,FLAME:2,SMOKE:3,RING:4,HOLE:5,STRIP:6,TONGUE:7,STAR:8,DARK:9,CRY:10,NRIB:11,NSH:12,PATCH:13,TEN:14};
const VS=`#version 300 es
in vec4 a;in vec4 b;in vec4 c;uniform vec2 res;out vec2 uv;flat out float kind;out float heat;out float alpha;flat out float add;flat out float seed;out vec3 p;
void main(){gl_Position=vec4(a.x/res.x*2.-1.,1.-a.y/res.y*2.,0,1);uv=a.zw;kind=b.x;heat=b.y;alpha=b.z;add=b.w;seed=c.x;p=c.yzw;}`;
const FS=`#version 300 es
precision highp float;in vec2 uv;flat in float kind;in float heat;in float alpha;flat in float add;flat in float seed;in vec3 p;
uniform sampler2D nz;uniform vec3 pal[5];out vec4 o;
vec3 ramp(float h){h=clamp(h,0.,1.)*4.;vec3 c=mix(pal[0],pal[1],smoothstep(0.,1.,h));c=mix(c,pal[2],smoothstep(1.,2.,h));c=mix(c,pal[3],smoothstep(2.,3.,h));return mix(c,pal[4],smoothstep(3.,4.,h));}
vec4 N(vec2 q){return texture(nz,q);}
float t_(float x){return x;}
void main(){int k=int(kind+.5);vec2 s=vec2(fract(seed*7.13),fract(seed*3.71));float d=length(uv),a=0.,h=heat;vec3 c;
if(k==0){a=exp(-d*d*4.2)*smoothstep(1.,.7,d);c=ramp(h);}
else if(k==1){float t=uv.x*.5+.5;float w=mix(.12,1.,t*t);float y=abs(uv.y)/w;a=smoothstep(1.,.25,y)*smoothstep(0.,.35,t)*smoothstep(1.,.86,t);c=ramp(h*mix(.45,1.,t)+.3*smoothstep(.5,0.,y)*t);}
else if(k==2){vec2 q=uv*p.y*.2+s+vec2(0.,p.z);float n=N(q+(N(q*1.7+.3).rg-.5)*.16).r;float f=N(uv*p.y*.55+s*2.+vec2(0.,p.z*1.8)).g;float v=(1.-d)*1.2+(n-.5)*1.3+(f-.5)*.16-p.x*1.45;v*=smoothstep(1.,.75,d);a=smoothstep(.0,.3,v)*(1.-smoothstep(.42,.8,p.x));c=ramp(clamp(v*.85,0.,.6)+h*.52-.07);}
else if(k==3){float n=N(uv*.24+s+vec2(0.,p.z)).r;float v=(1.-d)+(n-.5)*1.2-p.x;a=smoothstep(0.,.65,v)*smoothstep(1.,.75,d);c=mix(vec3(.085,.06,.07),ramp(.34),h*smoothstep(.15,.8,uv.y*.5+.5));}
else if(k==4){float an=atan(uv.y,uv.x)/6.2832;float n=N(vec2(an*2.+s.x,d*.5+p.z)).r;float w=p.x*(.6+n);float e=abs(d-.82+(n-.5)*.1);a=smoothstep(w,w*.15,e)*smoothstep(p.y-.15,p.y+.1,n+.25);c=ramp(h-.35*e/w);}
else if(k==5){float n=N(uv*.2+s).r,f=N(uv*.55+s).g;float v=p.x*1.62-d*1.02+(n-.5)*.62+(f-.5)*.13-.10*(1.-p.x);float ov=smoothstep(1.,.965,d);
 float depth=smoothstep(0.,.34,v);vec2 q=uv*.42*(1.-.25*depth)+s+vec2(0.,p.z);float fl=N(q+(N(q*2.).rg-.5)*.2).r;float up=smoothstep(-.8,.9,uv.y);
 vec3 fur=ramp(clamp((fl-.28)*1.75*(.5+.65*up)+.06,0.,.97));fur*=mix(.12,1.,smoothstep(.02,.22,v+.10*(uv.y)));
 float edge=smoothstep(-.045,.0,v)*smoothstep(.11,.03,v);float ch=smoothstep(-.30,-.06,v);float gl=smoothstep(-.15,-.03,v)*(1.-smoothstep(-.02,0.,v));
 vec3 rim=mix(vec3(.045,.025,.025),ramp(.46+.2*f),gl*.95);c=v>0.?fur:rim;c=mix(c,ramp(.92),edge);a=max(ch*.94,step(0.,v))*ov*step(.002,p.x);}
else if(k==6){float t=uv.x,y=uv.y;vec2 q=vec2(t*p.y-p.z,y*.2)+s;float n=N(q+(N(q*1.9).rg-.5)*.12).r;float f=N(vec2(t*p.y*2.3-p.z*1.7,y*.5)+s*1.7).g;float v=(1.-abs(y))*1.1+(n-.5)*1.3*(.35+abs(y))+(f-.5)*.4-p.x*1.5;a=smoothstep(0.,.16,v)*smoothstep(1.,.86,abs(y));c=ramp(clamp(v*.8,0.,.6)+h*.55-.16);}
else if(k==7){float t=.5-uv.y*.5;float n=N(vec2(uv.x*.18,t*.32*p.y-p.z)+s).r,f=N(vec2(uv.x*.4,t*.8-p.z*1.9)+s*1.3).g;float x=uv.x+(n-.5)*1.5*t*t+(f-.5)*.5*t;float w=.62*pow(max(0.,1.-t),.75)*sqrt(smoothstep(-.02,.2,t))+.02;float v=(1.-abs(x)/w)*(1.-t*.35)+(n-.5)*.6-p.x*1.4;a=smoothstep(0.,.32,v)*(1.-smoothstep(.42,.78,p.x))*smoothstep(1.,.9,abs(uv.x))*smoothstep(1.,.93,t)*smoothstep(0.,.2,t);c=ramp(clamp(v*.62,0.,.6)+h*.54-.06-.2*t);}
else if(k==8){float an=atan(uv.y,uv.x);float n=N(vec2(an*.6366+s.x,s.y)).g;float r=pow(max(0.,1.-d/(.25+n*.95)),1.7);a=clamp(r*1.5+exp(-d*d*22.),0.,1.)*smoothstep(1.,.8,d);c=ramp(h-.25*d);}
else if(k==10){float t=uv.x,y=uv.y;float j=N(vec2(t*.5,.5+y*.02)+s).r-.5;float w=(t<.16?mix(.5,1.,t/.16):pow((1.-t)/.84,.92))*(1.+j*.12);float x=y/max(w,.001);float ax=abs(x);float fw=fwidth(y)/max(w,.02)*1.2;
 float r1=-.30+j*.25,r2=.36+j*.2;float f1=smoothstep(r1-fw,r1+fw,x),f2=smoothstep(r2-fw,r2+fw,x);float l=mix(mix(.80,.60,f1),.26,f2);
 float bv=smoothstep(-.02,.02,t-(.60+.16*x+j*.3));l+=bv*mix(.12,-.07,f1);float bb=smoothstep(.02,-.02,t-(.17-.1*x));l-=.10*bb;
 float n=N(vec2(t*.55,x*.10)+s).r,m=N(vec2(t*.9,x*.35)+s*1.7).g;l+=(n-.5)*.30+(smoothstep(.60,.72,m)-.2)*.07;
 float rg=exp(-pow((x-r1)/.07,2.))*.30+exp(-pow((x-r2)/.06,2.))*.16;l+=rg;l+=h*(.22+.35*exp(-x*x*5.));
 float inr=1.-smoothstep(1.-fw,1.+fw,ax);float ol=1.-smoothstep(1.16,1.24+fw,ax);l=mix(l,.97,smoothstep(.86,.97,ax)*.55*inr*(1.-f2*.6));
 c=ramp(clamp(l,.12,1.));c=mix(vec3(.01,.07,.03),c,inr);a=max(inr,ol*.8)*smoothstep(0.,.03,t);float er=smoothstep(p.x*1.25-.18,p.x*1.25-.06,mix(n,1.-t,.4)+.02);a*=p.x>0.?er:1.;c=mix(c,ramp(1.),p.x>0.?(1.-smoothstep(p.x*1.25-.06,p.x*1.25+.06,mix(n,1.-t,.4)+.02))*.8:0.);c+=ramp(.7)*p.y*.0;}
else if(k==11){float ac=abs(uv.y);float sh=smoothstep(0.,.05,t_(uv.x))*pow(clamp(1.-uv.x,0.,1.),.3)*(1.-smoothstep(.36,1.,ac))*1.6;vec2 q=vec2(uv.x*2.4-p.z*.9,(uv.y*.5+.5)*5.)*.125+s;q+=(vec2(N(q*1.7).r,N(q*1.7+.4).r)-.5)*.04;float n=.1+.75*N(q).r;float dd=sh-n*1.09;if(dd<=0.)discard;float b=floor(clamp(dd/1.6,0.,1.)*4.)/3.;a=smoothstep(0.,fwidth(dd)*2.2,dd);c=b<.17?vec3(.173,.588,.071):b<.5?vec3(.478,.871,.133):b<.84?vec3(.925,1.,.659):vec3(1.);}
else if(k==12){float y=uv.y+uv.x*.35;float v=1.-max(abs(y)*1.5,abs(uv.x)*.95+abs(y)*.55);a=smoothstep(0.,.06,v);float b=h*(.55+v);c=b>.72?vec3(1.):b>.46?vec3(.925,1.,.659):b>.2?vec3(.478,.871,.133):vec3(.173,.588,.071);a=max(a,.0);}
else if(k==13){vec2 q=abs(uv);float hx=max(q.x*.866+q.y*.5,q.y);float e=smoothstep(.97,.80,hx);float n=N(uv*.16+s+p.xx).r,n2=N(uv*.16-s.yx-p.xx*1.3).r;float ca=pow(1.-abs(n+n2-1.),7.);a=e*(.42+.95*ca)+.35*smoothstep(.16,.0,abs(hx-.86))*e;a=min(a,1.);c=ramp(h*.75+.35*ca);}
else if(k==14){/* tendril: hot core, soft halo, light running along it */float y=abs(uv.y);float n=N(vec2(uv.x*p.y-p.z,seed*.37)).r;float run=.55+.75*smoothstep(.45,.75,n);float core=exp(-y*y*26.),halo=exp(-y*y*4.5)*smoothstep(1.,.6,y);a=(core+halo*.42)*run;c=ramp(h*.55+.45*core*run);a=min(a,1.);}
else{a=exp(-d*d*3.4)*smoothstep(1.,.7,d);c=vec3(.05,.025,.03);}
a*=alpha;o=vec4(c*a,a*(1.-add));}`;
const VU=`#version 300 es
in vec2 a;uniform vec2 res,pos,size;uniform float rot;out vec2 uv;void main(){uv=a*.5+.5;vec2 q=a*size*.5;float s=sin(rot),c=cos(rot);q=vec2(q.x*c-q.y*s,q.x*s+q.y*c)+pos;gl_Position=vec4(q.x/res.x*2.-1.,1.-q.y/res.y*2.,0,1);}`;
const FU=`#version 300 es
precision highp float;in vec2 uv;uniform sampler2D t;uniform vec4 tint;uniform float dim,alpha;out vec4 o;void main(){vec4 c=texture(t,uv);c.rgb*=1.-dim;c.rgb=mix(c.rgb,tint.rgb*c.a,tint.a);o=c*alpha;}`;
const VG=`#version 300 es
in vec4 a;in vec4 b;in vec4 c;uniform vec2 res;out vec2 uv;out vec4 p;out vec4 q;void main(){gl_Position=vec4(a.x/res.x*2.-1.,1.-a.y/res.y*2.,0,1);uv=a.zw;p=b;q=c;}`;
const FG=`#version 300 es
precision highp float;in vec2 uv;in vec4 p;in vec4 q;uniform sampler2D t;uniform sampler2D nz;out vec4 o;
void main(){vec4 c=texture(t,uv);float al=p.x,tint=p.y,ed=p.z,gl=p.w,li=q.x,fill=q.y;bool fl=fill>1.5;if(fl)fill-=2.;
 float l=dot(c.rgb,vec3(.3,.55,.15));vec3 glass=mix(vec3(.03,.10,.42),vec3(.30,.72,1.),smoothstep(.02,.5,l));glass=mix(glass,vec3(.93,.98,1.),smoothstep(.45,.95,l));
 vec3 k=mix(c.rgb,glass*max(c.a,.0),tint);float A=max(c.a,fill);k+=vec3(.16,.50,.95)*max(0.,fill-c.a)*.9;
 if(fl){/* mirror floor: one continuous reflection across every tile, in board space */
  float n=texture(nz,q.zw*vec2(.00075,.0011)+.13).r*.65+texture(nz,q.zw*vec2(.0021,.0034)).g*.35;float st=smoothstep(.30,.0,abs(fract((q.z*.8+q.w*1.5)/330.+n*.35)-.5));float sh=clamp((n-.5)*1.9+.40+(fill-.5)*.5+st*.34,0.,1.);
  k=mix(vec3(.02,.06,.30),vec3(.10,.36,.86),smoothstep(0.,.5,sh));k=mix(k,vec3(.55,.86,1.),smoothstep(.48,.85,sh));k=mix(k,vec3(.97,1.,1.),smoothstep(.86,1.,sh));A=1.;}
 float b=fl?gl*.6:(q.z*.8+q.w*.6)/95.-gl;float g=exp(-b*b*26.)+.55*exp(-pow(b+.34,2.)*190.);k+=vec3(.86,.96,1.)*g*A*.75*step(-8.,gl);
 float fw=fwidth(ed);float e=1.-smoothstep(1.2,2.2+fw,ed);float e2=exp(-ed*.16);k=mix(k,vec3(.95,.99,1.)*A,e*step(.0001,q.x+1.)*min(1.,li*.0+.95)*step(ed,90.));k+=vec3(.25,.75,1.)*e2*.45*A*step(ed,90.);
 k=mix(k,vec3(1.)*A,clamp(li,0.,1.));o=vec4(k,A)*al;}`;
const PAL={vio:['#14042b','#5a17bd','#9a45ff','#cf9bff','#f6ecff'],fire:['#2b0507','#b81a08','#ff5c0e','#ffc232','#fff6d6'],ward:['#070f33','#2450dc','#3fd2ff','#c4ecff','#ffffff'],fel:['#03190b','#0f7a20','#3edb2b','#ccff4d','#f9ffe2']};
class Buf{constructor(){this.v=new Float32Array(12*60000);this.i=new Uint32Array(120000);this.r()}r(){this.n=0;this.m=0}}
class Eng{
 constructor(cv){this.cv=cv;const g=this.g=cv.getContext('webgl2',{alpha:false,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});if(!g)throw Error('webgl2');
  const mk=(v,f,at)=>{const p=g.createProgram();for(const[ty,s]of[[g.VERTEX_SHADER,v],[g.FRAGMENT_SHADER,f]]){const h=g.createShader(ty);g.shaderSource(h,s);g.compileShader(h);if(!g.getShaderParameter(h,g.COMPILE_STATUS)){console.error(g.getShaderInfoLog(h));throw Error('shader')}g.attachShader(p,h)}at.forEach((n,i)=>g.bindAttribLocation(p,i,n));g.linkProgram(p);const u={};for(let i=0,c=g.getProgramParameter(p,g.ACTIVE_UNIFORMS);i<c;i++){const n=g.getActiveUniform(p,i).name;u[n.replace('[0]','')]=g.getUniformLocation(p,n)}return{p,u}};
  this.fx=mk(VS,FS,['a','b','c']);this.un=mk(VU,FU,['a']);this.gl=mk(VG,FG,['a','b','c']);this.tb=new Buf;this.under=new Buf;this.over=new Buf;this.cur=this.over;
  this.vao=g.createVertexArray();g.bindVertexArray(this.vao);this.vb=g.createBuffer();this.ib=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,this.vb);g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,this.ib);for(let i=0;i<3;i++){g.enableVertexAttribArray(i);g.vertexAttribPointer(i,4,g.FLOAT,false,48,i*16)}
  g.bufferData(g.ARRAY_BUFFER,this.over.v.byteLength,g.DYNAMIC_DRAW);g.bufferData(g.ELEMENT_ARRAY_BUFFER,this.over.i.byteLength,g.DYNAMIC_DRAW);
  this.va2=g.createVertexArray();g.bindVertexArray(this.va2);const q=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,q);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);
  this.noise=this.tex(noiseTex(),true);this.pal='fire'}
 tex(src,rep){const g=this.g,t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!rep);if(rep)g.texImage2D(g.TEXTURE_2D,0,g.RGBA8,256,256,0,g.RGBA,g.UNSIGNED_BYTE,src);else g.texImage2D(g.TEXTURE_2D,0,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,src);g.generateMipmap(g.TEXTURE_2D);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,rep?g.LINEAR:g.LINEAR_MIPMAP_LINEAR);const w=rep?g.REPEAT:g.CLAMP_TO_EDGE;g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,w);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,w);return t}
 begin(){this.under.r();this.over.r();this.cur=this.over}
 vtx(x,y,u,v,k,h,al,ad,sd,p0,p1,p2){const b=this.cur,o=b.n*12,a=b.v;a[o]=x;a[o+1]=y;a[o+2]=u;a[o+3]=v;a[o+4]=k;a[o+5]=h;a[o+6]=al;a[o+7]=ad;a[o+8]=sd;a[o+9]=p0;a[o+10]=p1;a[o+11]=p2;return b.n++}
 tri(a,c,d){const b=this.cur;b.i[b.m++]=a;b.i[b.m++]=c;b.i[b.m++]=d}
 /* one quad: half sizes w,h */
 q(k,x,y,w,h,rot,heat,al,ad,sd=0,p0=0,p1=1,p2=0){if(al<=.003||w<=0||h<=0)return;const c=Math.cos(rot),s=Math.sin(rot),n=this.cur.n;for(let i=0;i<4;i++){const u=i&1?1:-1,v=i&2?1:-1;this.vtx(x+u*w*c-v*h*s,y+u*w*s+v*h*c,u,v,k,heat,al,ad,sd,p0,p1,p2)}this.tri(n,n+1,n+2);this.tri(n+1,n+3,n+2)}
 /* a crystal spike: base at x,y, pointing along ang. u0..u1 crops it along its length, so it can rise out of the board */
 cry(x,y,ang,len,w,o={}){const{heat=0,al=1,er=0,u0=0,u1=1,sd=0}=o;if(al<=.003||len<=1||u1<=u0)return;const c=Math.cos(ang),s=Math.sin(ang),W=w*1.3,n=this.cur.n;for(const u of[u0,u1])for(const v of[-1,1]){const X=(u-u0)*len,Y=v*W;this.vtx(x+X*c-Y*s,y+X*s+Y*c,u,v*1.3,K.CRY,heat,al,0,sd,er,0,0)}this.tri(n,n+1,n+2);this.tri(n+1,n+3,n+2)}
 /* a cut piece of a card or of the Ward. pc: {v:[[x,y]..],c:[x,y],ed} in card space */
 piece(pc,x,y,o={}){const{rot=0,sx=1,sy=1,al=1,tint=0,gl=-9,li=0,fill=0,mir=1,edge=1,ew=1,flat=0}=o;if(al<=.004)return;const C=Math.cos(rot),Z=Math.sin(rot),b=this.cur=this.tb,cx=pc.c[0],cy=pc.c[1];const put=(px,py,e)=>{const lx=(px-cx)*sx,ly=(py-cy)*sy;const u=flat?.5:.5+(mir*px-1)/239,v=flat?.55:.5+(py-3)/285;return this.vtx(x+lx*C-ly*Z,y+lx*Z+ly*C,u,v,al,tint,e,gl,li,X0?fill+2:fill,X0?x+lx*C-ly*Z:px,X0?y+lx*Z+ly*C:py)};const X0=flat===2,E=edge?pc.ed/ew:999,m=put(cx,cy,E),n=pc.v.length;let f=0,pr=0;for(let i=0;i<n;i++){const k=put(pc.v[i][0],pc.v[i][1],edge?0:999);if(!i)f=k;else this.tri(m,pr,k);pr=k}this.tri(m,pr,f)}
 cut(tex){const g=this.g,b=this.tb;this.cur=this.over;if(!b.m)return;g.useProgram(this.gl.p);g.bindVertexArray(this.vao);g.bindBuffer(g.ARRAY_BUFFER,this.vb);g.bufferSubData(g.ARRAY_BUFFER,0,b.v,0,b.n*12);g.bufferSubData(g.ELEMENT_ARRAY_BUFFER,0,b.i,0,b.m);g.uniform2f(this.gl.u.res,W,H);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,tex);g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,this.noise);g.uniform1i(this.gl.u.nz,1);g.activeTexture(g.TEXTURE0);g.drawElements(g.TRIANGLES,b.m,g.UNSIGNED_INT,0);b.r()}
 /* a strip of fire. pts: [x,y,halfWidth,heat,alpha,erode,u?] */
 strip(pts,sd,freq,ph,ad=0){if(pts.length<2)return;for(let i=0;i<pts.length;i++){const p=pts[i],a=pts[Math.max(0,i-1)],c=pts[Math.min(pts.length-1,i+1)];let dx=c[0]-a[0],dy=c[1]-a[1];const l=Math.hypot(dx,dy)||1;dx/=l;dy/=l;const t=p[6]??i/(pts.length-1);const n=this.vtx(p[0]-dy*p[2],p[1]+dx*p[2],t,1,K.STRIP,p[3],p[4],ad,sd,p[5],freq,ph);this.vtx(p[0]+dy*p[2],p[1]-dx*p[2],t,-1,K.STRIP,p[3],p[4],ad,sd,p[5],freq,ph);if(i){this.tri(n-2,n-1,n);this.tri(n-1,n+1,n)}}}
 flush(b){const g=this.g;if(!b.m)return;g.useProgram(this.fx.p);g.bindVertexArray(this.vao);g.bindBuffer(g.ARRAY_BUFFER,this.vb);g.bufferSubData(g.ARRAY_BUFFER,0,b.v,0,b.n*12);g.bufferSubData(g.ELEMENT_ARRAY_BUFFER,0,b.i,0,b.m);g.uniform2f(this.fx.u.res,W,H);g.uniform3fv(this.fx.u.pal,this.palv());g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.noise);g.drawElements(g.TRIANGLES,b.m,g.UNSIGNED_INT,0)}
 palv(){if(this._pk!==this.pal){this._pk=this.pal;this._p=new Float32Array(PAL[this.pal].flatMap(c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255)))}return this._p}
 sprite(t,x,y,w,h,o={}){const g=this.g,u=this.un.u;g.useProgram(this.un.p);g.bindVertexArray(this.va2);g.uniform2f(u.res,W,H);g.uniform2f(u.pos,x,y);g.uniform2f(u.size,w,h);g.uniform1f(u.rot,o.rot||0);g.uniform1f(u.dim,o.dim||0);g.uniform1f(u.alpha,o.alpha??1);const p=this.palv(),i=(o.tc??4)*3;g.uniform4f(u.tint,p[i],p[i+1],p[i+2],o.flash||0);g.bindTexture(g.TEXTURE_2D,t);g.drawArrays(g.TRIANGLE_STRIP,0,4)}
 frame(draw){const g=this.g;g.viewport(0,0,this.cv.width,this.cv.height);g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);draw()}
}
function noiseTex(){const n=256,out=new Uint8Array(n*n*4);const oct=(per,sd)=>{const v=new Float32Array(per*per);for(let i=0;i<v.length;i++)v[i]=R(i,sd);return(x,y)=>{x*=per/n;y*=per/n;const xi=x|0,yi=y|0,fx=x-xi,fy=y-yi,sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy),a=v[(yi%per)*per+xi%per],b=v[(yi%per)*per+(xi+1)%per],c=v[((yi+1)%per)*per+xi%per],d=v[((yi+1)%per)*per+(xi+1)%per];return lerp(lerp(a,b,sx),lerp(c,d,sx),sy)}};
 for(let ch=0;ch<2;ch++){const base=ch?16:8,o=[0,1,2,3].map(k=>oct(base<<k,ch*10+k+1));const f=new Float32Array(n*n);let mn=9,mx=-9;for(let y=0;y<n;y++)for(let x=0;x<n;x++){let s=0,a=.55;for(const k of o){s+=k(x,y)*a;a*=.4}f[y*n+x]=s;mn=Math.min(mn,s);mx=Math.max(mx,s)}for(let i=0;i<f.length;i++)out[i*4+ch]=255*clamp((f[i]-mn)/(mx-mn)*1.12-.06)}
 for(let i=0;i<n*n;i++)out[i*4+3]=255;return out}
