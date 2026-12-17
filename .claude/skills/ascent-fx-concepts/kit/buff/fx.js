/* The four concepts. Each: impact (ms), end (ms), src/tgt poses, draw. All pure functions of t. */
const rim=(T,a,k=1)=>[T.x+Math.cos(a)*78*k,T.y+Math.sin(a)*100*k];
function sparks(e,t,x,y,n,sd,o={}){if(t<0)return;const{dir=0,cone=Math.PI,sp=620,life=520,g=420,size=1,drag=.006,up=0}=o;for(let k=0;k<n;k++){const L=life*(.45+.75*R(k,sd)),p=t/L;if(p>=1)continue;const a=dir+(R(k,sd+1)*2-1)*cone,s=sp*(.25+.95*R(k,sd+2)),f=(1-Math.exp(-t*drag))/drag/1000,vx=Math.cos(a)*s,vy=Math.sin(a)*s-up;const tt=t/1000,px=x+vx*f,py=y+vy*f+.5*g*tt*tt,dx=vx*Math.exp(-t*drag),dy=vy*Math.exp(-t*drag)+g*tt,v=Math.hypot(dx,dy);const z=size*(2.2+3.2*R(k,sd+3))*(1-p*.6);e.q(K.SPARK,px,py,z*1.6+v*.022,z,Math.atan2(dy,dx),1-p*.55,sst(1,.6,p),.75,k)}}
function embers(e,t,x,y,n,sd,o={}){if(t<0)return;const{w=90,h=60,life=900,rise=150,size=1,delay=250}=o;for(let k=0;k<n;k++){const b=R(k,sd)*delay,L=life*(.5+.5*R(k,sd+1)),p=(t-b)/L;if(p<=0||p>=1)continue;const X=x+(R(k,sd+2)*2-1)*w+Math.sin(p*7+k)*12,Y=y+(R(k,sd+3)*2-1)*h-rise*p*(.5+R(k,sd+4)),z=size*(2+2.6*R(k,sd+5))*(1-p*.5);e.q(K.GLOW,X,Y,z*3.4,z*3.4,0,.55,.5*(1-p),1,k);e.q(K.GLOW,X,Y,z*1.5,z*1.5,0,.97-p*.3,sst(1,.5,p),.5,k)}}
function smoke(e,t,x,y,n,sd,o={}){if(t<0)return;const{w=60,life=800,rise=120,size=60,al=.5,delay=120,lit=.5}=o;for(let k=0;k<n;k++){const L=life*(.6+.4*R(k,sd)),p=(t-R(k,sd+1)*delay)/L;if(p<=0||p>=1)continue;const z=size*(.6+.6*R(k,sd+2))*(.55+.9*eOut(p));e.q(K.SMOKE,x+(R(k,sd+3)*2-1)*w*(1+p*.5),y-rise*p*(.5+.7*R(k,sd+4)),z,z,R(k,sd+5)*6+p,lit*(1-p),al*sst(0,.15,p)*(1-p),0,k+sd,p*.75,1,-p*.12)}}
function light(e,x,y,r,a,h=.5){const c=e.cur;e.cur=e.under;e.q(K.GLOW,x,y,r,r*.8,0,h,a,.8);e.cur=c}


/* THE TABLE RULE: minions lie flat on the table and the camera looks straight down. "Up" is toward the camera (bigger, with a shadow), never toward
   the top of the screen. Flames and rings leave the card's whole rim, outward. Nothing has feet. */
const pop=(b,a=.13)=>b<0?1:1+a*spring(b,.019,.0085);
const CALL=150,RX=90,RY=108;
const edge=(T,a,r=1)=>[T.x+Math.cos(a)*RX*T.k*r,T.y+Math.sin(a)*RY*T.k*r];
/* one lick of flame leaving the point x,y along angle a */
const lick=(e,x,y,a,len,heat,al,sd,er,ph,w=.5)=>e.q(K.TONGUE,x+Math.cos(a)*len*.42,y+Math.sin(a)*len*.42,len*w,len,a+Math.PI/2,heat,al,.1,sd,er,1,ph);
/* motes drifting off the card in every direction */
function motes(e,t,T,n,sd,o={}){if(t<0)return;const{life=620,far=70,size=1}=o;for(let k=0;k<n;k++){const L=life*(.5+.5*R(k,sd)),p=(t-R(k,sd+1)*120)/L;if(p<=0||p>=1)continue;const a=R(k,sd+2)*TAU,P=edge(T,a,.75+.1*R(k,sd+3)),r=far*T.k*eOut(p)*(.4+.8*R(k,sd+4)),z=size*(2+2.4*R(k,sd+5))*(1-p*.5),x=P[0]+Math.cos(a)*r,y=P[1]+Math.sin(a)*r;e.q(K.GLOW,x,y,z*3.4,z*3.4,0,.55,.5*(1-p),1,k);e.q(K.GLOW,x,y,z*1.5,z*1.5,0,.97-p*.3,sst(1,.5,p),.5,k)}}
/* a ring in the card's own shape, on the table, pushed out from its edge */
function pulse(e,b,T,far,ms,al,w=.12,sd=5){if(b<0||b>ms)return;const u=eOut(b/ms),r=lerp(.95,far,u),c=e.cur;e.cur=e.under;e.q(K.RING,T.x,T.y,RX*T.k*r*1.22,RY*T.k*r*1.22,0,.66,al*(1-sst(.35,1,u*.6+b/ms*.4)),.5,sd,w,.3,b*.0005);e.cur=c}
/* the call: the Demon flares and an ember skims straight across the table to each Imp */
function call(e,t,S,T,i,d){if(t<-20||t>CALL+160)return;
 if(i===0){const u=sst(-20,50,t)*(1-sst(90,260,t)),c=e.cur;e.cur=e.under;e.q(K.GLOW,S.x,S.y,190,220,0,.45,.75*u,.8);e.cur=c;sparks(e,t,S.x,S.y,14,90,{sp:420,life:320,g:0})}
 const P=u=>[lerp(S.x,T.x,u),lerp(S.y,T.y,u)];
 const hd=eIO(seg(t,10,CALL));if(t>10&&t<CALL+70){const pts=[],tail=Math.max(0,hd-.42*(1-sst(CALL,CALL+70,t)));for(let k=0;k<=12;k++){const q=lerp(tail,hd,k/12),p=P(q);pts.push([p[0],p[1],(1+11*k/12)*(1+.5*Math.sin(Math.PI*q)),.5+.5*k/12,sst(0,.4,k/12)*(1-sst(CALL,CALL+70,t)),.1])}if(hd-tail>.02)e.strip(pts,.3+i*.13,1.2,t*.004,.5);const p=P(hd),z=1+.5*Math.sin(Math.PI*hd);if(hd<1){e.q(K.GLOW,p[0],p[1],34*z,34*z,0,.6,.9,.8);e.q(K.GLOW,p[0],p[1],13*z,13*z,0,1,1,.6)}}}
function land(e,b,T,i,o={}){if(b<0)return;const k=T.k,{n=20,far=1.75}=o;pulse(e,b,T,far,330,.95,.13,5+i);pulse(e,b-85,T,far*.86,330,.6,.09,8+i);e.q(K.GLOW,T.x,T.y,180*k,205*k,0,.5,.5*Math.exp(-b*.009),.85);
 for(const sx of[-66,66]){const q=b/230;if(q<1)e.q(K.RING,T.x+sx*k,T.y+82*k,(30+26*eOut(q))*k,(30+26*eOut(q))*k,0,1,1-q,.4,i+sx,.14,.2,0)}
 if(b<420)for(let z=0;z<n;z++){const a=z/n*TAU+R(z,40+i)*.3,p=b/(240+180*R(z,41));if(p>=1)continue;const P=edge(T,a,1+.75*eOut(p)*(.6+.6*R(z,42)));e.q(K.SPARK,P[0],P[1],(26*(1-p)+5)*k,3.2*k*(1-p*.5),a,1-p*.4,sst(1,.5,p),.7,z)}motes(e,b-30,T,10,60+i)}
const SRC=t=>({s:1+.08*Math.sin(Math.PI*seg(t,-60,160)),flash:.3*Math.sin(Math.PI*seg(t,-60,200)),tc:3});

/* A. KINDLE */
const A={key:'A',name:'Kindle',line:'Fire races around the rim of each Imp from both sides until the whole card is burning, then the Imp breathes the blaze in and its stats go up.',beats:'Ember lands 150, the ring of fire closes at 340, breathed in, stats up at 480, gone by 900',hit:480,end:950,src:SRC,
 tgt(t){const b=t-480;if(b<0)return{s:1+.04*sst(160,340,t)-.10*sst(350,480,t),flash:.16*sst(300,480,t),tc:2};return{s:pop(b,.15),flash:.62*Math.exp(-b*.024),tc:4}},
 draw(e,t,S,T,i,d){call(e,t,S,T,i,d);const k=T.k,a=t-CALL;if(a<0)return;const front=eIO(clamp(a/185)),inh=eIn(seg(t,360,480)),a0=Math.atan2(S.y-T.y,S.x-T.x)||0;
  e.cur=e.under;e.q(K.GLOW,T.x,T.y,200*k,225*k,0,.42,.7*sst(0,160,a)*(1-sst(420,700,t)),.8);e.cur=e.over;
  if(t<500)for(let z=0;z<60;z++){const sd=z%2?1:-1,u=((z>>1)+.5*R(z,1))/30;if(u>front)continue;const ang=a0+sd*u*Math.PI,gr=sst(0,70,(front-u)*185+Math.max(0,a-185));if(gr<=0)continue;const P=edge(T,ang,lerp(.93,.15,inh)),len=(46+44*R(z,2))*gr*(1+.18*Math.sin(t*.028+z*2.1))*lerp(1,.35,inh)*k;lick(e,P[0],P[1],ang+(R(z,6)-.5)*.5+sd*.35*(1-sst(0,90,a-185)),len,1-.25*R(z,3),1-.3*inh,z+i*9,.02+.2*inh,t*.0017+z)}
  if(front<1)for(const sd of[-1,1]){const P=edge(T,a0+sd*front*Math.PI);e.q(K.GLOW,P[0],P[1],46*k,46*k,0,.8,.9,.8);e.q(K.GLOW,P[0],P[1],18*k,18*k,0,1,1,.6)}
  if(inh>0&&t<500)for(let z=0;z<18;z++){const g=seg(t,350+R(z,21)*50,480);if(g<=0||g>=1)continue;const an=R(z,22)*TAU,P=edge(T,an,lerp(1.5,.1,eIn(g)));e.q(K.SPARK,P[0],P[1],(12+30*g)*k,3.4*k,an+Math.PI,.9,sst(0,.2,g),.6,z)}
  land(e,t-480,T,i)}};

/* B. HELLMOUTH */
const B={key:'B',name:'Hellmouth',line:'The table cracks open behind your row. Heat pushes each Imp up toward you and fire escapes around its whole rim, then the crack shuts and the Imp drops back stronger.',beats:'Crack runs out 0 to 220, burns until 430, shuts, stats up at 500, gone by 950',hit:500,end:1000,src:SRC,
 tgt(t,d){const o=d.reach,u=sst(o,o+170,t),b=t-500;if(b<0)return{s:1+(.13+.008*Math.sin(t*.08+d.i))*u*(1-eIn(seg(t,430,500))),rot:Math.sin(t*.07+d.i*2)*.018*u,lift:u*(1-eIn(seg(t,430,500))),flash:.1*u,tc:2};return{s:1-.10*Math.exp(-b*.012)*Math.cos(b*.022),flash:.6*Math.exp(-b*.024),tc:4}},
 row(e,t,S,list){const op=t<0?0:sst(0,120,t)*(1-eIn(seg(t,430,500)));if(t<0||t>520)return;const y=list[0].none?list[0].y:S.y;let lo=S.x,hi=S.x;for(const T of list){lo=Math.min(lo,T.x);hi=Math.max(hi,T.x)}const f=eOut(clamp(t/220));e.cur=e.under;
  for(const[end,sg]of[[lo-150,-1],[hi+150,1]]){const L=(end-S.x)*f,mk=(w,h,al,er)=>{const pts=[];for(let q=0;q<=44;q++){const u=q/44,x=S.x+L*u,n=Math.round(x/26);pts.push([x,y+(R(n,5)-.5)*54,w*op*(1-Math.pow(u,5))*(.6+.8*R(n,6)),h,al,er,u*Math.abs(L)/420])}return pts};
   e.strip(mk(58,.35,.5,.15),.7,1.6,t*.002,1);e.strip(mk(40,0,.95,0),.4,1.6,0);e.strip(mk(20,1.05,1,0),.2,1.8,t*.0035*sg);e.strip(mk(9,1.3,1,-.1),.9,1.8,t*.004*sg)}e.cur=e.over},
 draw(e,t,S,T,i,d){const k=T.k,o=d.reach,a=t-o,op=sst(0,90,a)*(1-eIn(seg(t,430,500)));
  if(a>0&&t<520){e.cur=e.under;e.q(K.GLOW,T.x,T.y,235*k,255*k,0,.5,.9*op,.8);for(let z=0;z<46;z++){const life=200+120*R(z,2),c=(a+R(z,1)*life)%life,p=c/life,an=z/46*TAU+R(z,7)*.3,P=edge(T,an,.95+.28*p);lick(e,P[0],P[1],an+(R(z,8)-.5)*.5,(62+66*R(z,4))*k*sst(0,.25,p)*(.35+.65*op),1-p*.45,op,z+i*5,.02+p*.72,t*.002+z,.55)}
   e.cur=e.over;sparks(e,a,T.x,T.y,16,30+i,{sp:620*k,life:360,g:0})}
  land(e,t-500,T,i,{far:1.6})}};

/* C. PASS IT ON */
const C={key:'C',name:'Pass It On',line:'The Demon tosses up one little flame and it bounces from Imp to Imp. Every Imp it lands on gets stronger, and so does the flame, until it bursts on the last one.',beats:'About 165 per bounce, faster with a full board, each Imp goes up as it is hit, over by 850',
 hop:n=>Math.min(165,600/n),hit(d){return 40+this.hop(d.n)*(d.i+1)},end:1250,endN:n=>40+Math.min(165,600/n)*n+600,src:SRC,
 tgt(t,d){const b=t-C.hit(d);return b<0?{}:{s:1-.12*Math.exp(-b*.011)*Math.cos(b*.021),flash:.6*Math.exp(-b*.024),tc:4}},
 row(e,t,S,list){const n=list.length,H=C.hop(n),pts=[S,...list],last=40+H*n;const at=q=>{const u=Math.max(0,(q-40)/H),s=Math.min(n-1,Math.floor(u)),f=clamp(u-s);return[lerp(pts[s].x,pts[s+1].x,f),lerp(pts[s].y,pts[s+1].y,f),4*f*(1-f)]};if(t<-10||t>last+10)return;
  const g=(15+20*clamp((t-40)/(H*n)))*(t<40?sst(-10,40,t):1),c=at(t),hi=c[2],sz=g*(1+1.15*hi);
  /* height shows as size plus a shadow that slides away under it */
  e.cur=e.under;e.q(K.GLOW,c[0],c[1],sz*5,sz*5,0,.45,.5,.85);e.cur=e.over;e.q(K.DARK,c[0]+10*hi,c[1]+34*hi,sz*1.5,sz*1.5,0,0,.5*hi,0);
  const tr=[];for(let q=0;q<=20;q++){const p=at(t-(20-q)*7);tr.push([p[0],p[1],g*(1+1.15*p[2])*(.08+1.0*Math.pow(q/20,1.3)),.35+.65*q/20,1,.28*(1-q/20)])}e.strip(tr,.37,1.1,t*.005,.2);
  for(let q=0;q<22;q++){const a=R(q,1)*TAU+t*.004,p=((t+R(q,2)*130)%130)/130,r=sz*.9*p;e.q(K.FLAME,c[0]+Math.cos(a)*r,c[1]+Math.sin(a)*r,sz*(1.1-.4*p),sz*(1.1-.4*p),R(q,5)*6+t*.004,1.05-p*.6,1-p*.4,.12,q,.04+p*.7,1.4,-t*.001)}
  e.q(K.GLOW,c[0],c[1],sz*1.2,sz*1.2,0,1,1,.5)},
 draw(e,t,S,T,i,d){const b=t-C.hit(d),k=T.k;if(b<0)return;const fin=i===d.n-1,z=(62+14*Math.min(i,4)+(fin?30:0))*k;for(let q=0;q<(fin?40:26);q++){const a=R(q,41)*TAU,p=b/(190+150*R(q,42));if(p>=1)continue;const P=edge(T,a,lerp(.35,fin?1.35:1.05,eOut(p)));lick(e,P[0],P[1],a,z*(.5+.6*R(q,43))*(1-.4*p),1-p*.6,1,q+i*7,.03+p*.8,t*.002+q)}if(fin)e.q(K.STAR,T.x,T.y,190*k,190*k,.3,1,.8*(1-sst(0,160,b)),.7,8);land(e,b,T,i,{far:fin?2.1:1.6,n:fin?34:18})}};

/* D. BIG SELF */
const BIG=n=>n>4?1.42:1.68;
const D={key:'D',name:'Big Self',line:'A giant burning Imp lifts off the card and swells toward you, hangs there for a beat, then slams back down. The hit pulses out across the table.',beats:'Card dips until 150, giant rises until 350, hangs, slams down and stats up at 520, gone by 950',hit:520,end:1000,src:SRC,
 tgt(t,d){const b=t-520;if(b<0)return{s:1-.10*sst(90,200,t),dim:.35*sst(120,240,t)};return{s:1-.15*Math.exp(-b*.0115)*Math.cos(b*.02),flash:.75*Math.exp(-b*.022),tc:4}},
 ghost(t,T,d){if(t<130||t>=520)return null;const u=seg(t,130,360),b=eIn(seg(t,430,520)),z=sst(0,1,u)+.10*Math.sin(Math.PI*clamp((t-250)/180));const h=z*(1-b)*(1+.02*Math.sin(t*.03+d.i));return{h,s:lerp(1,BIG(d.n),h)*lerp(1,.94,b)*T.k,x:T.x,y:T.y,rot:.035*Math.sin(t*.016+d.i*1.7)*h,al:.96*sst(0,.16,u)}},
 draw(e,t,S,T,i,d){call(e,t,S,T,i,d);const g=D.ghost(t,T,d),k=T.k;if(g){const s=g.s;e.cur=e.mid;
   /* shadow on the table: it drifts away and softens as the giant gets higher */
   e.q(K.DARK,T.x+44*g.h*k,T.y+64*g.h*k,RX*1.55*s,RY*1.5*s,0,0,.85*g.h*g.al,0);e.q(K.GLOW,g.x,g.y,140*s,160*s,0,.4,.4*g.al,.8);
   for(let z=0;z<54;z++){const life=200+130*R(z,2),c=(t+R(z,1)*life)%life,p=c/life,a=z/54*TAU+R(z,5)*.25+g.rot,r=.80+.20*p;lick(e,g.x+Math.cos(a)*RX*s*r,g.y+Math.sin(a)*RY*s*r,a+(R(z,6)-.5)*.6,(30+22*R(z,3))*s*sst(0,.25,p)*(.5+.5*g.h),1-.45*p,g.al,z+i*4,.03+.62*p,t*.002+z,.78)}
   e.cur=e.over;const b=seg(t,430,520);if(b>0)for(let z=0;z<18;z++){const a=z/18*TAU+R(z,35)*.3,P=edge(T,a,lerp(1.9,1.0,b));e.q(K.SPARK,P[0],P[1],(16+40*b)*k,3.6,a+Math.PI,.9,b,.6,z)}}
  const b=t-520;if(b>=0&&b<330)for(let z=0;z<34;z++){const a=z/34*TAU+R(z,51)*.2,p=b/(200+130*R(z,52));if(p>=1)continue;const P=edge(T,a,.95+.55*eOut(p));e.cur=e.under;lick(e,P[0],P[1],a,(50+50*R(z,53))*k*(1-.4*p),1-.6*p,1,z+i*3,.04+.8*p,t*.002+z,.6);e.cur=e.over}
  land(e,b,T,i,{n:30,far:2.05});pulse(e,b-170,T,1.9,360,.45,.08,12+i)}};

/* E. WICKED GRIN */
const E={key:'E',name:'Wicked Grin',line:'Two burning eyes snap open on each Imp, a grin rips across, it snickers, then sinks into the card.',beats:'Eyes 130, grin tears across until 270, snickers until 440, sinks in, stats up at 520, gone by 900',hit:520,end:950,src:SRC,
 tgt(t,d){const b=t-520,j=sst(270,300,t)*(1-sst(430,470,t));if(b<0)return{s:1+.045*j*Math.abs(Math.sin((t-270)*.037)),rot:Math.sin((t-270)*.037)*.05*j,dim:.45*sst(90,180,t)*(1-sst(480,520,t))};return{s:1-.12*Math.exp(-b*.012)*Math.cos(b*.021),flash:.62*Math.exp(-b*.024),tc:4}},
 draw(e,t,S,T,i,d){call(e,t,S,T,i,d);const k=T.k;if(t>110&&t<530){const j=sst(270,300,t)*(1-sst(430,470,t)),sk=eIn(seg(t,440,520)),ro=Math.sin((t-270)*.037)*.05*j,s=k*lerp(1.06,.5,sk)*(1+.07*j*Math.abs(Math.sin((t-270)*.037))),co=Math.cos(ro),si=Math.sin(ro),al=1-sst(.8,1,sk),at=(x,y)=>[T.x+(x*co-(y-8)*si)*s,T.y+(x*si+(y-8)*co)*s];
   const ey=sst(115,165,t),gp=eIO(seg(t,160,275));
   e.q(K.GLOW,T.x,T.y,150*s,130*s,0,.4,.55*ey*al,.8);
   for(const sd of[-1,1])for(const[w,h,ad]of[[22,.55,.3],[12,1.25,.1]]){const pts=[];for(let q=0;q<=14;q++){const u=q/14,P=at(sd*lerp(14,64,u),lerp(-12,-44,u)+Math.sin(u*Math.PI)*9);pts.push([P[0],P[1],w*s*ey*Math.sin(Math.PI*Math.pow(u,.75))+.5,h,al,0,u*.3])}e.strip(pts,.3+sd*.2,1,t*.003,ad)}
   for(const[w,h,ad]of[[26,.5,.3],[16,1.2,.1]]){const pts=[];for(let q=0;q<=30;q++){const u=q/30;if(u>gp)break;const v=u*2-1,P=at(v*74,52-38*v*v+(Math.abs((u*7)%1-.5)-.25)*9);pts.push([P[0],P[1],w*s*Math.pow(1-v*v,.7)*(gp<1?sst(gp+.001,gp-.14,u):1)+.4,h,al,0,u*.8])}e.strip(pts,.55,1.2,t*.003,ad)}
   /* licks leave the face outward, the way fire spreads on something lying flat */
   for(let z=0;z<22;z++){const eye=z<10,sd=z%2?1:-1,u=R(z,3),gx=eye?sd*lerp(22,62,u):(u*2-1)*70;if(eye?ey<.9:(gx/74+1)/2>gp)continue;const gy=eye?lerp(-18,-46,u):58-38*Math.pow(gx/74,2);const life=170+90*R(z,2),p=((t+R(z,1)*life)%life)/life,P=at(gx,gy),a=Math.atan2(gy,gx);lick(e,P[0]+Math.cos(a)*8*p,P[1]+Math.sin(a)*8*p,a,(22+22*R(z,4))*s*sst(0,.25,p),1-.4*p,al,z,.05+.8*p,t*.002+z,.45)}
   if(gp>0&&gp<1){const v=gp*2-1,P=at(v*74,52-38*v*v);e.q(K.GLOW,P[0],P[1],34*s,34*s,0,1,1,.7);sparks(e,t%60,P[0],P[1],6,Math.floor(t/60),{sp:260,life:160,size:.8,g:0})}}
  land(e,t-520,T,i,{far:1.65})}};
const CONCEPTS={D,E,A,B,C};
for(const c of Object.values(CONCEPTS)){if(typeof c.hit==='number'){const h=c.hit;c.hit=()=>h}if(!c.endN)c.endN=()=>c.end}
