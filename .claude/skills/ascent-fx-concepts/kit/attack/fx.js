/* The four concepts. Each: impact (ms), end (ms), src/tgt poses, draw. All pure functions of t. */
const rim=(T,a,k=1)=>[T.x+Math.cos(a)*78*k,T.y+Math.sin(a)*100*k];
function sparks(e,t,x,y,n,sd,o={}){if(t<0)return;const{dir=0,cone=Math.PI,sp=620,life=520,g=420,size=1,drag=.006,up=0}=o;for(let k=0;k<n;k++){const L=life*(.45+.75*R(k,sd)),p=t/L;if(p>=1)continue;const a=dir+(R(k,sd+1)*2-1)*cone,s=sp*(.25+.95*R(k,sd+2)),f=(1-Math.exp(-t*drag))/drag/1000,vx=Math.cos(a)*s,vy=Math.sin(a)*s-up;const tt=t/1000,px=x+vx*f,py=y+vy*f+.5*g*tt*tt,dx=vx*Math.exp(-t*drag),dy=vy*Math.exp(-t*drag)+g*tt,v=Math.hypot(dx,dy);const z=size*(2.2+3.2*R(k,sd+3))*(1-p*.6);e.q(K.SPARK,px,py,z*1.6+v*.022,z,Math.atan2(dy,dx),1-p*.55,sst(1,.6,p),.75,k)}}
function embers(e,t,x,y,n,sd,o={}){if(t<0)return;const{w=90,h=60,life=900,rise=150,size=1,delay=250}=o;for(let k=0;k<n;k++){const b=R(k,sd)*delay,L=life*(.5+.5*R(k,sd+1)),p=(t-b)/L;if(p<=0||p>=1)continue;const X=x+(R(k,sd+2)*2-1)*w+Math.sin(p*7+k)*12,Y=y+(R(k,sd+3)*2-1)*h-rise*p*(.5+R(k,sd+4)),z=size*(2+2.6*R(k,sd+5))*(1-p*.5);e.q(K.GLOW,X,Y,z*3.4,z*3.4,0,.55,.5*(1-p),1,k);e.q(K.GLOW,X,Y,z*1.5,z*1.5,0,.97-p*.3,sst(1,.5,p),.5,k)}}
function smoke(e,t,x,y,n,sd,o={}){if(t<0)return;const{w=60,life=800,rise=120,size=60,al=.5,delay=120,lit=.5}=o;for(let k=0;k<n;k++){const L=life*(.6+.4*R(k,sd)),p=(t-R(k,sd+1)*delay)/L;if(p<=0||p>=1)continue;const z=size*(.6+.6*R(k,sd+2))*(.55+.9*eOut(p));e.q(K.SMOKE,x+(R(k,sd+3)*2-1)*w*(1+p*.5),y-rise*p*(.5+.7*R(k,sd+4)),z,z,R(k,sd+5)*6+p,lit*(1-p),al*sst(0,.15,p)*(1-p),0,k+sd,p*.75,1,-p*.12)}}
function light(e,x,y,r,a,h=.5){const c=e.cur;e.cur=e.under;e.q(K.GLOW,x,y,r,r*.8,0,h,a,.8);e.cur=c}

/* A. BACKDRAFT */
const A={key:'A',name:'Backdraft',line:'The air and embers get sucked out of the target into Backdraft. It goes quiet for a blink, then the fire comes roaring back.',beats:'Pull in 0 to 260, quiet until 320, blast lands at 430, gone by 1050',impact:430,end:1050,
 src(t,d){const u=eIn(seg(t,0,270)),b=t-320;let s=1+.1*u,k=0;if(b>=0){s=1+.1*spring(b,.018,.009);k=-20*Math.exp(-b*.008)*Math.cos(b*.013)*sst(0,25,b)}return{x:d.x*k,y:d.y*k,s,flash:.28*sst(180,310,t)*(1-sst(330,560,t)),tc:3}},
 tgt(t,d){const u=eIn(seg(t,0,290)),b=t-430;if(b<0)return{x:-d.x*15*u,y:-d.y*15*u,s:1-.045*u,dim:.42*sst(60,290,t)*(1-sst(405,430,t))};return{x:d.x*34*spring(b,.016,.0075),y:d.y*34*spring(b,.016,.0075),s:1+.05*spring(b,.024,.01),rot:.07*d.s*spring(b,.02,.008),flash:.75*Math.exp(-b*.013),tc:3}},
 draw(e,t,S,T,i,d){const L=d.L,ang=d.a;
  if(t<345){const n=62;for(let k=0;k<n;k++){const b=R(k,1+i)*165,life=120+60*R(k,2),p=(t-b)/life;if(p<=0||p>=1)continue;const a=R(k,3)*TAU,r0=rim(T,a,.75+R(k,4)*.75);const f=z=>{const z2=eIn(z)*.9+z*.1,sd=(R(k,5)-.5)*130*Math.sin(Math.PI*z2);return[lerp(r0[0],S.x+d.x*30,z2)+d.nx*sd,lerp(r0[1],S.y+d.y*30,z2)+d.ny*sd]};const P=f(p),Q=f(Math.max(0,p-.1)),v=Math.hypot(P[0]-Q[0],P[1]-Q[1]),z=2.4+3*R(k,6);e.q(K.SPARK,(P[0]+Q[0])/2,(P[1]+Q[1])/2,z*1.8+v*.6,z,Math.atan2(P[1]-Q[1],P[0]-Q[0]),.6+.4*p,sst(0,.2,p),.6,k)}
   for(let k=0;k<13;k++){const b=R(k,11)*150,p=(t-b)/190;if(p<=0||p>=1)continue;const q=eIn(p),r0=rim(T,R(k,12)*TAU,.9),z=lerp(46,12,q);e.q(K.SMOKE,lerp(r0[0],S.x,q),lerp(r0[1],S.y,q),z*(1+q*1.4),z,ang,.3,.5*sst(0,.25,p)*(1-sst(.85,1,p)),0,k,.1,1,p*.3)}
   const c=sst(120,300,t),cx=S.x+d.x*40,cy=S.y+d.y*40;e.q(K.GLOW,cx,cy,90*c,90*c,0,.45,.75*c,.6);const hs=t>262?1-.55*sst(262,318,t):c;e.q(K.GLOW,cx,cy,40*hs,40*hs,0,1,c,.7);e.q(K.RING,cx,cy,lerp(210,26,c),lerp(210,26,c),0,.7,.65*sst(0,.4,c)*(1-sst(.9,1,c)),.5,3,.09,.35,t*.0006)}
  const j=t-320;if(j<0)return;
  light(e,lerp(S.x,T.x,.75),lerp(S.y,T.y,.75),430,.7*sst(0,70,j)*(1-sst(180,520,j)),.45);
  const sx=S.x+d.x*52,sy=S.y+d.y*52,LL=L-30,f=eOut(clamp(j/112)),r=eIn(clamp((j-150)/200));
  const body=(wd,ht,al,sd,ph,er)=>{const pts=[];for(let k=0;k<=26;k++){const u=lerp(r,f,k/26),w=wd*(d.k||1)*(.3+.95*Math.pow(u,.8))*Math.sqrt(1-Math.pow(clamp((k/26-.72)/.285),2)*(j<170?1:.5))*(r>0?Math.sqrt(sst(0,.3,k/26))+.02:1);const wob=Math.sin(u*9-j*.03+sd)*7*u;pts.push([sx+d.x*LL*u+d.nx*wob,sy+d.y*LL*u+d.ny*wob,w,ht-u*.12,al,er+.35*sst(.25,0,k/26)*(r>0?1:0)+.3*sst(230,360,j),u])}e.strip(pts,sd,.55,ph)};
  if(r<1)body(96,.42,1,.31,j*.0034,.06);
  for(let k=0;k<58;k++){const b=R(k,21+i)*175,g=j-b;if(g<0)continue;const life=300+270*R(k,22),p=g/life;if(p>=1)continue;const u=(1-Math.exp(-g*.0125))*(.82+.36*R(k,23)),lat=(R(k,24)*2-1)*(16+96*u*u)*(d.k||1),z=(26+58*R(k,25))*(.45+.75*u+.6*p)*(d.k||1);const X=sx+d.x*LL*u+d.nx*lat,Y=sy+d.y*LL*u+d.ny*lat-70*p*p;e.q(K.FLAME,X,Y,z,z,R(k,26)*6+p*1.6*(R(k,27)-.5),1.02-p*1.05,1,.06,k*1.3,.05+p*.78,1.5,-p*.22)}
  if(r<1){body(60,.86,1,.77,j*.0046,.06);body(26,1.2,1,.21,j*.005,.1)}
  if(j<150)for(let k=0;k<16;k++){const a=R(k,201)*TAU,hx=sx+d.x*LL*f,hy=sy+d.y*LL*f,rr=(20+50*f)*R(k,202),z=(22+34*f)*(.7+.5*R(k,203));e.q(K.FLAME,hx+Math.cos(a)*rr+d.nx*(R(k,204)-.5)*70*f,hy+Math.sin(a)*rr*.7+d.ny*(R(k,204)-.5)*70*f,z,z,a+j*.004,1-.25*R(k,205),1-sst(90,150,j),.06,k*2.3,.02+.3*sst(70,150,j),1.3,-j*.0016)}
  e.q(K.STAR,sx,sy,150,150,j*.001,1,1-sst(30,170,j),.6,i+2);e.q(K.GLOW,sx,sy,120,120,0,.6,.8*(1-sst(60,260,j)),.8);
  const m=t-430;if(m<0)return;
  for(let k=0;k<30;k++){const a=ang+(R(k,31)*2-1)*2.3,b=R(k,32)*70,life=230+260*R(k,33),p=(m-b)/life;if(p<=0||p>=1)continue;const P=rim(T,a,.86+.35*eOut(p)),len=(46+70*R(k,34))*(.5+.8*eOut(p))*(1-.25*p)*(d.k||1),o0=Math.atan2((P[1]-T.y)/1.3,P[0]-T.x),oo=o0>Math.PI/2?o0-TAU:o0,aa=lerp(oo,-Math.PI/2,.18+.5*p);e.q(K.TONGUE,P[0]+Math.cos(aa)*len*.5,P[1]+Math.sin(aa)*len*.5-20*p,len*.52,len,aa+Math.PI/2,1-p*.75,1,.1,k,.02+p*.7,1,m*.0016)}
  e.q(K.GLOW,T.x,T.y,230,230,0,.5,.85*Math.exp(-m*.0065),.85);e.q(K.STAR,T.x-d.x*30,T.y-d.y*30,210,210,.4,1,1-sst(0,130,m),.6,9);
  const rr=90+190*eOut(clamp(m/330));e.q(K.RING,T.x,T.y,rr,rr*1.12,0,.75,.45*(1-sst(40,260,m)),.5,5,.1,.35,m*.0004);
  sparks(e,m,T.x,T.y,46,40+i,{dir:ang,cone:1.5,sp:900,life:560});smoke(e,m-90,T.x+d.x*40,T.y+d.y*10,11,50+i,{w:90,size:64,al:.5,lit:.8});embers(e,m-60,T.x,T.y,24,60+i,{w:120,h:90});embers(e,j-120,lerp(S.x,T.x,.5),lerp(S.y,T.y,.5),14,66+i,{w:80,h:80,life:600})}};

/* B. BURNTHROUGH */
const B={key:'B',name:'Burnthrough',line:'One small ember drifts over and lands. The minion burns open like paper, you see the furnace behind it, and the fire bursts out.',beats:'Ember drifts 0 to 270, burns open, bursts at 440, sealed by 1050',impact:440,end:1150,
 src(t,d){const u=sst(0,60,t)-sst(70,230,t);return{x:d.x*16*u,y:d.y*16*u,s:1+.05*u,flash:.16*u,tc:3}},
 tgt(t,d){if(t<270)return{};const b=t-440;if(b<0){const u=seg(t,270,440);return{x:Math.sin(t*.16)*2.4*u,y:Math.cos(t*.19)*1.6*u,s:1-.05*u*u}}return{x:d.x*16*spring(b,.02,.009),y:d.y*16*spring(b,.02,.009),s:1+.13*spring(b,.018,.0085),flash:.35*Math.exp(-b*.018),tc:3}},
 draw(e,t,S,T,i,d,pose){const s0=S.x+d.x*70,s1=S.y+d.y*70,sg=i%2?-1:1,bx=lerp(s0,T.x,.5)+d.nx*95*sg,by=lerp(s1,T.y,.5)+d.ny*95*sg;const P=u=>{u=clamp(u);const a=(1-u)*(1-u),b=2*u*(1-u),c=u*u;return[a*s0+b*bx+c*T.x,a*s1+b*by+c*T.y]},U=t=>eIO(seg(t,30,272))*.55+seg(t,30,272)*.45;
  const u=U(t);
  if(t<285){const p=P(u),al=sst(0,50,t),pts=[];for(let k=0;k<=14;k++){const q=P(Math.max(0,u-.3*(1-k/14)));pts.push([q[0],q[1],1+9*(k/14),.45+.5*k/14,al*k/14,.35*(1-k/14)])}e.strip(pts,.2,.5,t*.003,.3);const fl=1+.18*Math.sin(t*.09);e.q(K.GLOW,p[0],p[1],62*fl,62*fl,0,.5,.75*al,.8);e.q(K.FLAME,p[0],p[1],25*fl,25*fl,0,1,al,.1,2,0,1.2,-t*.002);e.q(K.GLOW,p[0],p[1],13,13,0,1,al,.5);light(e,p[0],p[1],170,.35*al);
   for(let k=0;k<16;k++){const b=40+k*14,g=t-b;if(g<0||g>240)continue;const q=P(U(b));e.q(K.GLOW,q[0]+(R(k,3)-.5)*26*g/240,q[1]+(R(k,4)-.5)*20+g*.07,4.5*(1-g/300),4.5*(1-g/300),0,.85-.3*g/240,1-g/240,.6)}}
  if(t<270)return;const g=t-270,m=t-440,px=T.x+(pose.x||0),py=T.y+(pose.y||0),ps=pose.s||1;
  light(e,T.x,T.y,360,.65*sst(0,170,g)*(1-sst(300,700,g)),.45);
  let o=.66*(.25*eOut(seg(g,0,60))+.75*eIO(seg(g,20,165)))+.06*sst(165,200,g);o*=1-eIO(seg(t,640,1040));if(t>1040)o=0;
  e.q(K.HOLE,px,py-2,74*ps,97*ps,0,1,1,0,.37+i*.21,o,1,-g*.0011);
  if(g<130)e.q(K.STAR,px,py,120,120,0,1,(1-g/130)*.9,.6,4);
  if(o>.05)e.q(K.GLOW,px,py,130*o*1.6,150*o*1.6,0,.5,.45*sst(0,.5,o),1);
  for(let k=0;k<20;k++){const b=R(k,71)*430,life=210+170*R(k,72),p=(g-60-b)/life;if(p<=0||p>=1)continue;const a=R(k,73)*TAU,rr=o*62,X=px+Math.cos(a)*rr,Y=py+Math.sin(a)*rr*1.15,len=(26+46*R(k,74))*(.5+.7*p)*(m>0?1.2:.75);e.q(K.TONGUE,X,Y-len*.6-22*p,len*.5,len,(X-px)*.004,.95-p*.65,1,.1,k,.04+p*.66,1,g*.0016)}
  if(m<0){sparks(e,g,px,py,12,80+i,{cone:3.14,sp:260,life:260,g:200});return}
  for(let k=0;k<26;k++){const a=k/26*TAU+R(k,81),life=200+190*R(k,82),p=(m-R(k,83)*45)/life;if(p<=0||p>=1)continue;const r=30+eOut(p)*(62+78*R(k,84)),z=(22+30*R(k,85))*(.5+eOut(p));e.q(K.FLAME,px+Math.cos(a)*r,py+Math.sin(a)*r*1.08-46*p*p,z,z,a+p,1.05-p,1,.06,k*1.7,.02+p*.72,1.4,-p*.25)}
  for(let k=0;k<13;k++){const a=-Math.PI/2+(R(k,86)*2-1)*1.25,life=280+220*R(k,87),p=(m-R(k,88)*60)/life;if(p<=0||p>=1)continue;const len=(80+80*R(k,89))*(.35+.8*eOut(p));e.q(K.TONGUE,px+Math.cos(a)*(34+len*.62),py+Math.sin(a)*(34+len*.62),len*.42,len*.8,a+Math.PI/2,1.05-p*.7,1,.12,k+3,.02+p*.7,1,m*.0017)}
  e.q(K.STAR,px,py,250,250,.2,1,1-sst(0,150,m),.6,6);e.q(K.GLOW,px,py,220,220,0,.5,.8*Math.exp(-m*.006),.85);
  const rr=70+200*eOut(clamp(m/340));e.q(K.RING,px,py,rr,rr*1.15,0,.75,.4*(1-sst(40,260,m)),.5,7,.09,.35,m*.0004);
  sparks(e,m,px,py,48,90+i,{sp:820,life:600,up:140});embers(e,m-40,px,py,30,95+i,{w:80,h:90,rise:190,delay:450});smoke(e,m-120,px,py-50,8,99+i,{w:50,size:50,al:.42})}};

/* C. HELL LASH */
const C={key:'C',name:'Hell Lash',line:'A whip of live fire uncoils from Backdraft. The loop races down its length and cracks on the target, leaving a glowing brand.',beats:'Wind up 0 to 190, the crack lands at 370, brand cools by 1050',impact:370,end:1050,
 src(t,d){const u=sst(0,170,t),b=t-195,m=t-370;let k=-15*u;if(b>0)k=lerp(-15,24,eOut(clamp(b/120)))*(m>0?Math.exp(-m*.009):1);return{x:d.x*k,y:d.y*k,s:1+.04*u*(m>0?Math.exp(-m*.01):1),rot:(b>0?lerp(.09,-.09,eOut(clamp(b/110))):.09*u)*(m>0?spring(m,.016,.01):1)*d.side*d.s}},
 tgt(t,d){const b=t-370;if(b<0)return{};const q=spring(b,.019,.0085);return{x:(d.x*18+d.nx*22*d.side)*q,y:(d.y*18+d.ny*22*d.side)*q,s:1-.04*q,rot:.15*d.side*d.s*q,flash:.6*Math.exp(-b*.02),tc:3}},
 draw(e,t,S,T,i,d){const sg=d.side,m=t-370;const s0x=S.x+d.x*62+d.nx*30*sg,s0y=S.y+d.y*62+d.ny*30*sg;let dx=T.x-s0x,dy=T.y-s0y,L=Math.hypot(dx,dy);dx/=L;dy/=L;const nx=-dy*sg,ny=dx*sg;L+=6;
  const at=(s,t)=>{const a=at0(s,t);if(t>370)return pt(a,0);const z=at0(0,t);const ro=(1-eIO(seg(t,0,235)))*1.5*sg*(.45+.55*s);return pt([a[0]-z[0],a[1]-z[1]],ro)},pt=(a,ro)=>{const X=dx*L*a[0]+nx*a[1],Y=dy*L*a[0]+ny*a[1],cr=Math.cos(ro),sr=Math.sin(ro);return[s0x+X*cr-Y*sr,s0y+X*sr+Y*cr]},at0=(s,t)=>{const up=eIO(seg(t,0,215)),k=seg(t,150,370),f=lerp(lerp(.10,.20,up),1.02,Math.pow(k,2.3)),H2=lerp(lerp(60,176,up),0,Math.pow(k,1.8)),w=lerp(.22,.05,Math.sqrt(k)),x=s-f,ab=Math.sqrt(x*x+w*w*.5);const a0=w*.7071;let al=f-(x<0?ab:a0+(ab-a0)*lerp(1,.42,1-k))+w*.35,of=H2*(.5+.5*Math.tanh(x/w*1.15));if(k===0)al-=.10*up*sst(.3,1,s);of+=Math.sin(s*8-t*.03)*7*s*(1-k);if(t>370){const g=t-370,dc=Math.exp(-g*.0055);al=s*(1-.10*sst(0,170,g)*s);of=Math.sin(s*8.5-g*.034)*34*dc*Math.sin(Math.PI*Math.min(1,s*1.04))*sst(0,40,g)+26*s*sst(60,400,g)}return[al,of]};
  const eat=m>0?sst(30,330,m)*1.25:0,N=64,grow=sst(0,130,t);
  const whip=(wd,h,al,ad,er,sd)=>{const p=[];for(let k=0;k<=N;k++){const s=k/N;if(s>grow+.001)break;const q=at(s,t);p.push([q[0],q[1],wd*lerp(1,.3,Math.pow(s,.8))*(1+.12*Math.sin(s*30-t*.05))*(s<.03?.6:1),h+.12*s,al,er+1.1*sst(s-.22,s+.1,eat-.12),s])}e.strip(p,sd,1.5,t*.0042,ad)};
  const ghost=(dt,al)=>{if(t<60||m>25)return;const p=[];for(let k=0;k<=40;k++){const s=k/40,q=at(s,t-dt);p.push([q[0],q[1],13*lerp(1,.35,s),.35,al,.25,s])}e.strip(p,.4,1.5,t*.004,.4)};
  if(eat<1.24){e.cur=e.under;for(let k=0;k<=30;k++){const q=at(k/30*grow,t);e.q(K.GLOW,q[0],q[1],80,80,0,.45,.09*(1-eat/1.24),.9)}e.cur=e.over;
   ghost(34,.28);ghost(17,.5);whip(31,.34,1,.12,.10,.15);whip(16.5,.95,1,.1,0,.6);whip(5,1.35,1,.35,-.25,.9);
   for(let k=0;k<44;k++){const b=30+R(k,101)*360,g=t-b;if(g<0||g>330)continue;const s=R(k,102)*grow,q=at(s,b),p=g/330;e.q(K.GLOW,q[0]+(R(k,103)-.5)*70*p,q[1]+(R(k,104)-.5)*50*p+60*p*p,6*(1-p),6*(1-p),0,.9-.4*p,1-p,.5)}}
  if(m>0)for(let k=0;k<46;k++){const s=R(k,106),b=30+300*(s/1.15),g=m-b;if(g<0||g>420)continue;const q=at(s,370+b),p=g/420;e.q(K.GLOW,q[0]+(R(k,107)-.5)*46*p,q[1]+(R(k,108)-.65)*70*p,7*(1-p),7*(1-p),0,.95-.45*p,1-p,.5)}
  if(t>205&&m<0){const q=at(1,t),z=sst(205,370,t);e.q(K.GLOW,q[0],q[1],30+34*z,30+34*z,0,.75,.8*z,.8)}
  if(m<0)return;const cut=Math.atan2(dy,dx)+sg*1.0,cx=Math.cos(cut),cy=Math.sin(cut);
  light(e,T.x,T.y,330,.6*Math.exp(-m*.006));
  const bl=eOut(clamp(m/55)),cool=sst(120,640,m);const br=(w,h,al,ad,er,sd)=>{const p=[];for(let k=0;k<=26;k++){const u=k/26*2-1,v=u*94*bl,c=(1-u*u)*15*sg;p.push([T.x+cx*v-cy*c,T.y+cy*v+cx*c,w*Math.pow(1-u*u*.985,.8),h,al,er])}e.strip(p,sd,.9,m*.0006,ad)};
  const fa=1-sst(560,690,m);br(20,.12,.9*fa,0,-.1,.22);br(13,lerp(1.0,.2,cool),fa,.15,lerp(-.2,.3,cool),.5);br(5.5,lerp(1.5,.55,cool),fa*(1-sst(.7,1,cool)),.3,lerp(-.4,.3,cool),.8);
  for(let k=0;k<16;k++){const u=R(k,111)*1.7-.85,life=200+300*R(k,112),p=(m-30-R(k,113)*230)/life;if(p<=0||p>=1)continue;const len=(22+34*R(k,114))*(.6+.6*p);e.q(K.TONGUE,T.x+cx*u*94,T.y+cy*u*94-len*.7-14*p,len*.48,len,0,.9-p*.6,1,.12,k,.08+p*.62,1,m*.0016)}
  e.q(K.STAR,T.x,T.y,290,74,cut,1,1-sst(10,130,m),.65,3);e.q(K.STAR,T.x,T.y,190,190,0,1,1-sst(0,110,m),.6,8);e.q(K.GLOW,T.x,T.y,180,180,0,.55,.8*Math.exp(-m*.01),.85);
  const rr=60+175*eOut(clamp(m/240));e.q(K.RING,T.x,T.y,rr,rr,0,.9,.5*(1-sst(20,180,m)),.5,2,.05,.15,0);
  sparks(e,m,T.x,T.y,34,120+i,{dir:cut,cone:.42,sp:1150,life:480,g:500});sparks(e,m,T.x,T.y,18,125+i,{dir:cut+Math.PI,cone:.5,sp:800,life:420,g:500});embers(e,m-80,T.x,T.y,16,128+i,{w:70,h:80})}};

/* D. HELLCOIL */
const D={key:'D',name:'Hellcoil',line:'A streak of fire winds around the target in two burning loops, squeezes tight, then goes off as a pillar of flame.',beats:'Coils 0 to 430, squeezes, erupts at 500, gone by 1150',impact:500,end:1150,
 src(t,d){const u=sst(0,45,t)-sst(60,260,t);return{x:d.x*18*u,y:d.y*18*u,s:1+.05*u,flash:.18*u,tc:3}},
 tgt(t,d){const c=sst(300,430,t)*.35+.65*eIn(seg(t,430,498)),b=t-500;if(b<0)return{sx:1-.15*c,sy:1+.07*c,y:-7*c,x:Math.sin(t*.2)*2.5*sst(330,490,t),dim:.15*c};const q=spring(b,.017,.008);return{sx:1+.14*q,sy:1-.10*q,y:-26*Math.sin(Math.PI*clamp(b/230)),flash:.6*Math.exp(-b*.015),tc:3}},
 draw(e,t,S,T,i,d){const b=t-500,sg=T.x<S.x?-1:1,vv=d.y<0?1:-1,c=eIn(seg(t,430,500));const rx=b<0?lerp(116,79,c):79+150*eOut(clamp(b/230)),ry=b<0?lerp(30,21,c):21+26*eOut(clamp(b/230));
  const th0=sg>0?Math.PI:0,turns=2.3,by=vv>0?74:-52,ty=vv>0?-56:78;const s0=[S.x+d.x*66,S.y+d.y*66];
  const hel=h=>{const a=th0+vv*sg*h*turns*TAU,y=lerp(by,ty,h)*(1-.28*c);return[T.x+Math.cos(a)*rx*(1-.10*Math.abs(h-.45)),T.y+y+Math.sin(a)*ry,Math.sin(a)]};
  const e0=hel(0),LI=.2;const c2=[e0[0]-sg*22,e0[1]+vv*95],c1=[s0[0]+d.x*45-sg*60,s0[1]+d.y*45];
  const at=q=>{if(q<LI){const u=q/LI,v=1-u;return[v*v*v*s0[0]+3*v*v*u*c1[0]+3*v*u*u*c2[0]+u*u*u*e0[0],v*v*v*s0[1]+3*v*v*u*c1[1]+3*v*u*u*c2[1]+u*u*u*e0[1],1]}return hel((q-LI)/(1-LI))};
  const hd=Math.pow(seg(t,20,430),.82),tl=lerp(-.02,LI+.02,eIO(seg(t,150,400)));
  if(b<240&&hd>tl){const n=110,fade=b<0?1:1-sst(10,150,b);const run=(wd,h,al,ad,er,sd)=>{let cur=[],back=null;const fl=()=>{if(cur.length>1){e.cur=back?e.under:e.over;e.strip(cur,sd,3.2,t*.0036,ad)}cur=[]};for(let k=0;k<=n;k++){const q=lerp(tl,hd,k/n);if(q<0)continue;const p=at(q),bk=p[2]<0,dep=.82+.22*p[2];const w=wd*dep*(1-.72*sst(.12,0,k/n))*(1-.5*sst(.965,1,k/n))*(1+c*.18);const v=[p[0],p[1],w,h-(bk?.16:0),al*fade,er+(b>0?.75*sst(0,200,b):0)+.25*sst(.15,0,k/n),q];if(back!==null&&bk!==back){cur.push(v);fl()}back=bk;cur.push(v)}fl();e.cur=e.over};
   run(26,.36,1,.1,.09,.2);run(14,.98,1,.1,0,.55);run(5,1.35,1,.35,-.22,.8);
   if(b<0){const p=at(hd);e.cur=p[2]<0?e.under:e.over;const vis=1-sst(425,470,t);e.q(K.GLOW,p[0],p[1],72,72,0,.6,.8*vis,.8);e.q(K.FLAME,p[0],p[1],34,34,0,1.1,vis,.1,2,0,1.1,-t*.002);e.q(K.GLOW,p[0],p[1],17,17,0,1,vis,.5);e.cur=e.over}
   for(let k=0;k<54;k++){const bb=30+R(k,131)*460,g=t-bb,hh=seg(bb,20,430);if(g<0||g>340||b>0)continue;const p=at(lerp(tl,Math.pow(hh,.82),R(k,132))),z=g/340;e.q(K.GLOW,p[0]+(R(k,133)-.5)*30*z,p[1]-46*z,5.5*(1-z),5.5*(1-z),0,.92-.4*z,1-z,.5)}
   if(b<0)for(let k=0;k<26;k++){const q=lerp(LI,1,R(k,141));if(q>hd)continue;const p=at(q),L0=170,z=((t+R(k,142)*L0)%L0)/L0,len=(17+16*R(k,143))*(.6+.6*z);e.cur=p[2]<0?e.under:e.over;e.q(K.TONGUE,p[0],p[1]-len*.75-10,len*.46,len,0,.9-z*.5,Math.sin(Math.PI*z),.12,k,.1+z*.4,1,t*.0015)}e.cur=e.over}
  light(e,T.x,T.y+50,300,(b<0?.5*sst(150,430,t):.8*Math.exp(-b*.005)),.45);
  if(t<150)e.q(K.STAR,s0[0],s0[1],95,95,0,1,1-sst(20,140,t),.6,2);
  if(b<0){if(c>0)e.q(K.GLOW,T.x,T.y,150,170,0,.55,.45*c,.9);return}
  const pil=(n,sd,spread,len0,lay)=>{e.cur=lay;for(let k=0;k<n;k++){const bb=R(k,sd)*190,life=250+220*R(k,sd+1),p=(b-bb)/life;if(p<=0||p>=1)continue;const X=T.x+(R(k,sd+2)*2-1)*spread,len=len0*(.55+.7*R(k,sd+3))*(.35+.85*eOut(p))*(1-Math.abs(X-T.x)/spread*.4),Y=T.y+88-len*.9-120*p*p;e.q(K.TONGUE,X+(T.x-X)*.3*p,Y,len*.46,len,(X-T.x)*.0016,1.12-p*.75,1,.1,k+sd,p*.62,1.1,b*.0019)}e.cur=e.over};
  pil(26,151,104,190,e.under);pil(20,161,96,138,e.over);
  for(let k=0;k<30;k++){const a=(k+R(k,171)*.8)/30*TAU,life=230+200*R(k,172),p=(b-R(k,173)*50)/life;if(p<=0||p>=1)continue;const r=80+88*eOut(p),len=(38+44*R(k,174))*(.5+.8*eOut(p));e.cur=Math.sin(a)<0?e.under:e.over;e.q(K.TONGUE,T.x+Math.cos(a)*r,T.y+74+Math.sin(a)*r*.3-len*.85,len*.5,len,Math.cos(a)*.35,1.02-p*.7,1,.1,k*1.9,.02+p*.68,1.1,b*.0018)}e.cur=e.over;
  e.q(K.STAR,T.x,T.y,235,260,.3,1,1-sst(0,140,b),.6,5);e.q(K.GLOW,T.x,T.y-30,190,260,0,.5,.75*Math.exp(-b*.006),.85);
  const rr=85+205*eOut(clamp(b/330));e.cur=e.under;e.q(K.RING,T.x,T.y+62,rr,rr*.36,0,.85,.95*(1-sst(80,330,b)),.4,4,.13,.2,b*.0004);e.cur=e.over;
  sparks(e,b,T.x,T.y+10,52,180+i,{dir:-Math.PI/2,cone:.75,sp:1050,life:680,g:640});embers(e,b-40,T.x,T.y-20,30,190+i,{w:95,h:80,rise:230,delay:380});smoke(e,b-150,T.x,T.y-70,9,195+i,{w:70,size:58,al:.42,rise:150})}};
const CONCEPTS={A,B,C,D};
