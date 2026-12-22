/* The Greatest Shortcoming — the landing page's opening. No build step, no dependencies.
   One rule runs the whole way: a bacterium doubles until the bottle is full at noon (14 visible doublings),
   then the bottle doubles 15 times into 32,768 bottles, which are the portrait.
   Every frame is a function of scroll position alone, so it plays backwards too.
   Points: assets/data/landing-portrait.json, from render/stipple-portrait.mjs. */
(function(){
if(!document.getElementById('opening'))return;
const $=i=>document.getElementById(i),cv=$('op-canvas'),clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),ss=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)},mix=(a,b,t)=>a+(b-a)*t;

/* ---- STORYBOARD. One row per scroll beat. len = screens of scrolling; the rest are values reached by the END of the beat.
   dive: camera into the bottle · drop: first cell lands · g: doublings inside the bottle (14 = full, noon) · full: culture settles
   b: doublings of the bottle (15 = portrait) · q: portrait steps aside for the quote · out: fade. The captions are the .op-line paragraphs in _layouts/landing.html, in order.
   say: move on to the next caption · hush: clear it · neither: keep the current one.
   late: how far into the beat the new line waits, so a caption never claims something the picture has not reached. */
const BEATS=[
 {len:.5, say:1},
 {len:.9, dive:.35, say:1},
 {len:1.1,dive:1, drop:1, say:1},
 {len:.5, say:1},
 {len:.7, g:1, say:1},
 {len:.7, g:2, say:1},
 {len:.7, g:3, say:1},
 {len:2.2,g:9, say:1},
 {len:.7, say:1},
 {len:.8, say:1},
 {len:.9, g:11,late:.7,say:1},
 {len:.7, g:12,late:.7,say:1},
 {len:.7, g:13,late:.7,say:1},
 {len:.7, g:14,late:.7,say:1},
 {len:.6, full:1},
 {len:.8, b:1, say:1},
 {len:2.4,b:6, say:1},
 {len:1.8,b:10,late:.88,say:1},
 {len:1.8,b:13.6,say:1},
 {len:.9, b:15,late:.45,say:1},
 {len:.6},
 {len:1.1,q:1, hush:1},
 {len:1.2},
 {len:.6, out:1}
];
const KEYS=['dive','drop','g','full','b','q','out'];{let v=Object.fromEntries(KEYS.map(k=>[k,0])),at=0;for(const b of BEATS){b.from=v;b.at=at;v={...v};for(const k of KEYS)if(k in b)v[k]=b[k];b.to=v;at+=b.len;b.end=at}}
const TOTAL=BEATS.at(-1).end;$('opening').style.height=(TOTAL+1)*100+'vh';
function stateAt(x){let i=BEATS.findIndex(b=>x<b.end);if(i<0)i=BEATS.length-1;const b=BEATS[i],u=clamp((x-b.at)/b.len),o={i,el:u<(b.late||0)?BEATS[i-1].el:b.el};for(const k of KEYS)o[k]=mix(b.from[k],b.to[k],u);return o}
const LINES=[...document.querySelectorAll('.op-line')];let li=-1;for(const b of BEATS){if(b.say)li++;b.el=b.hush?null:LINES[li]||null;if(b.hush)li=LINES.length}
if(BEATS.filter(b=>b.say).length!==LINES.length)console.warn('opening: storyboard and captions differ in number');
{const q=$('op-quote').querySelector('p'),words=q.textContent.trim().split(/\s+/);q.textContent='';words.forEach((w,i)=>{const s=document.createElement('span');s.className='w';s.style.transitionDelay=i*55+'ms';s.textContent=w;q.append(s,' ')})}
// the clock is derived from the doublings, so it can never disagree with the fill
const clock=s=>{let m=s.b>0?60+s.b:s.g<3?s.g:s.g<4?mix(3,50,s.g-3):46+s.g;m=Math.floor(m+.3);return m<60?'11:'+String(m).padStart(2,'0'):'12:'+String(m-60).padStart(2,'0')};

const gl=cv.getContext('webgl2',{antialias:false,alpha:false});
/* ---- GLSL shared: a real bottle, lit as a surface of revolution ---- */
const BOTTLE=`
float prof(float y){ // half width, bottle height = 1, y from -.5 (lip) to .5 (base)
  float w=mix(.105,.27,smoothstep(-.31,-.13,y));
  w=mix(w,.13,smoothstep(-.425,-.435,y));
  float b=clamp((y-.45)/.05,0.,1.); w-=.05*(1.-sqrt(max(0.,1.-b*b)));
  return w;}
vec4 glass(vec2 q,float px,float dark){ // premultiplied
  if(abs(q.y)>.5+px) return vec4(0.);
  float w=prof(clamp(q.y,-.5,.5)), s=q.x/w, a=smoothstep(px,-px,abs(q.x)-w)*smoothstep(px,-px,abs(q.y)-.5);
  float f=pow(min(1.,abs(s)),5.), base=smoothstep(.455,.5,q.y), lip=smoothstep(.012,.0,abs(q.y+.43))*.5;
  float in1=smoothstep(.035,.0,abs(abs(s)-.88))*.35;
  float body=smoothstep(-.17,-.05,q.y)*smoothstep(.45,.36,q.y);
  float hl=smoothstep(.05,.02,abs(s+.66))*body*.85+smoothstep(.02,.0,abs(s-.72))*body*.5
    +smoothstep(.09,.02,abs(s+.45))*smoothstep(-.29,-.33,q.y)*smoothstep(-.41,-.37,q.y)*.6;
  hl+=smoothstep(.03,.0,abs(length((q-vec2(0.,-.03))/vec2(.21,.13))-1.))*smoothstep(0.,-.5,s)*smoothstep(-.07,-.14,q.y)*.35;
  float d=clamp(.05+.72*f+base*.35+lip+in1+smoothstep(.012,.0,q.y+.5)*.5,0.,1.);
  vec3 g=mix(vec3(.07,.085,.08),vec3(.62,.72,.70),dark);
  float al=clamp(d*mix(.92,.55,dark),0.,1.); vec3 c=g*al; float h=clamp(hl,0.,1.)*mix(.9,.55,dark);
  return vec4(mix(c,vec3(1.,.985,.94),h),max(al,h))*a;}
`;
const N2=`
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h2(vec2 p){float n=h1(p);return vec2(n,h1(p+n+7.1));}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.;a*=.5;}return s;}
`;
const HEAD='#version 300 es\nprecision highp float;precision highp int;\n';
function prog(v,f){const p=gl.createProgram();for(const [t,s] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const o=gl.createShader(t);gl.shaderSource(o,HEAD+s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));gl.attachShader(p,o)}
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
 const u={};return{p,use(){gl.useProgram(p);return this},f(n,...a){u[n]??=gl.getUniformLocation(p,n);gl['uniform'+a.length+'f'](u[n],...a);return this}}}

/* instanced quads: a_i = x,y,size,angle  a_j = stretch,colour,seed,flag */
const QV=(k,blur='0.')=>`layout(location=0)in vec2 a;layout(location=1)in vec4 i;layout(location=2)in vec4 j;uniform vec2 R;out vec2 q;out float px;flat out vec4 J;
void main(){vec2 e=${k};float c=cos(i.w),s=sin(i.w);float pad=1.+2./(i.z*R.y)+2.5*${blur};q=a*e*pad;vec2 o=mat2(c,s,-s,c)*q*i.z;px=1./(i.z*R.y);J=j;gl_Position=vec4((i.xy+o)*vec2(2.*R.y/R.x,-2.),0,1);}`;
const cellD=`in vec2 q;in float px;flat in vec4 J;out vec4 o;
void main(){ // darkfield: light gathers at the membrane, the body stays translucent
  vec2 p=q;p.x-=clamp(p.x,-J.x,J.x);float d=length(p);float a=smoothstep(px,-px,d-1.);if(a<=0.)discard;
  float big=smoothstep(.25,.04,px);vec3 hot=mix(vec3(.80,.20,.13),vec3(.95,.36,.21),J.z);
  float rim=smoothstep(.55,.93,d)*(.65+.55*dot(p,vec2(-.5,-.85)));
  float nuc=smoothstep(.62,.1,length(vec2(max(0.,abs(q.x)-J.x*.8),q.y*1.2)));
  float gr=.5+.5*sin(q.x*8.+J.z*40.)*sin(q.y*9.+J.z*17.);
  vec3 b=hot*(.30+.10*gr)+hot*nuc*.55+vec3(1.,.62,.44)*max(0.,rim)*.85+smoothstep(.2,.03,length(p-vec2(-.36,-.58)))*vec3(.5,.42,.36);
  o=vec4(mix(hot*.86,b,big),1.)*a*J.y;}`;
const vialD=BOTTLE+`in vec2 q;in float px;flat in vec4 J;out vec4 o; // J: fill, chalk, blur, curve
void main(){float w=prof(clamp(q.y,-.5,.5)),s=q.x/w,b=px+J.z;
  float a=smoothstep(b,-b,abs(q.x)-w)*smoothstep(b,-b,abs(q.y)-.5);
  float det=smoothstep(.16,.05,px+J.z*1.6);
  vec3 red=vec3(.80,.215,.145);
  float liq=smoothstep(px,-px,abs(q.x)-w*.9)*smoothstep(px,-px,-(q.y+.30))*smoothstep(px,-px,q.y-.468)*J.x;
  vec2 gi=floor(q*230.);float gr=.86+.20*fract(sin(dot(gi,vec2(12.99,78.23)))*43758.5);gr=mix(.96,gr,smoothstep(.006,.002,px));
  vec4 c=vec4(red*gr*(1.10-.50*s*s)*(.80+.35*smoothstep(-.3,.47,q.y)),1.)*liq;
  vec4 g=glass(q,px,1.);c=g+c*(1.-g.a);
  vec3 far=mix(mix(red,vec3(.95,.92,.85),min(1.,J.y)),vec3(1.,.70,.22),J.w);
  c=mix(vec4(far,1.)*a,c,det*(1.-min(1.,J.y))*(1.-J.w*.8));
  float dim=.0022/(.0022+J.z*J.z*.16);
  o=c*mix(1.,.10,1.-dim);if(o.a<.003)discard;}`;
const bgF=BOTTLE+N2+`uniform vec2 R;uniform float bh,ga,glow,flash,mode,gy;out vec4 o;
void main(){vec2 p=(gl_FragCoord.xy-.5*R)/R.y;p.y=-p.y;
  if(mode<.5){vec3 c=vec3(.060,.056,.055)*(1.15-.5*length(p));c+=vec3(.030,.034,.034)*fbm(p*vec2(3.,9.)+4.)*.5;
    c+=vec3(.55,.12,.07)*glow*exp(-length((p-vec2(0.,gy))*vec2(1.6,1.))*4.2);c+=vec3(1.,.62,.42)*flash*exp(-length(p)*3.);
    c+=(h1(gl_FragCoord.xy)-.5)*.012;o=vec4(c,1.);}
  else{vec4 g=glass(p/bh,1./(bh*R.y),1.);o=g*ga;}}`;


/* ---- one point splitting into N: a balanced tree over the final points ---- */
function lineage(P,L){ // P: [[x,y,r,flag]], length 2^L -> per level centroids; child i's parent is i>>1
  let idx=Uint32Array.from(P,(_,i)=>i);
  (function split(a,l){if(a.length<2)return;let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const i of a){const p=P[i];if(p[0]<x0)x0=p[0];if(p[0]>x1)x1=p[0];if(p[1]<y0)y0=p[1];if(p[1]>y1)y1=p[1]}
    const k=x1-x0>y1-y0?0:1;a.sort((m,n)=>P[m][k]-P[n][k]);const h=a.length>>1;split(a.subarray(0,h),l+1);split(a.subarray(h),l+1)})(idx,0);
  const lv=[];let c=new Float32Array(P.length*4);idx.forEach((i,n)=>{const p=P[i];c.set([p[0],p[1],p[2]*p[2],p[3]],n*4)});lv[L]=c;
  for(let l=L-1;l>=0;l--){const s=lv[l+1],d=new Float32Array(4<<l);for(let i=0;i<1<<l;i++){const a=i*8,wa=s[a+2],wb=s[a+6],w=wa+wb;d[i*4]=(s[a]*wa+s[a+4]*wb)/w;d[i*4+1]=(s[a+1]*wa+s[a+5]*wb)/w;d[i*4+2]=w;d[i*4+3]=(s[a+3]+s[a+7])/2}lv[l]=d}
  return lv}

/* bottle interior: area below a height, and its inverse (JS twin of prof) */
const sst=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)}, profJ=y=>mix(.105,.27,sst(-.31,-.13,y));
const YB=.468,YT=-.30,TAB=[0];for(let i=1;i<=400;i++){const y=YB+(YT-YB)*(i-.5)/400;TAB.push(TAB[i-1]+2*profJ(y)*.9*(YB-YT)/400)}
const AT=TAB[400];const yOf=a=>{let l=0,h=400;while(h-l>1){const m=l+h>>1;TAB[m]>a?h=m:l=m}return YB+(YT-YB)*(l+(a-TAB[l])/(TAB[h]-TAB[l]||1))/400};


let W=1,H=1,cells,kin,CELLD,VIALD,BGP,FULL,inst,ready=false,cap=2;
const GC=14,NB=15,CR=Math.sqrt(AT/(1<<GC)/Math.PI)*1.02,I=new Float32Array(32768*4),J=new Float32Array(32768*4);
const rnd=i=>{const x=Math.sin(i*127.1+11.7)*43758.5453;return x-Math.floor(x)};
function drawInst(P,n){P.use().f('R',W,H);gl.bindVertexArray(inst.v);gl.bindBuffer(gl.ARRAY_BUFFER,inst.i);gl.bufferSubData(gl.ARRAY_BUFFER,0,I,0,n*4);gl.bindBuffer(gl.ARRAY_BUFFER,inst.j);gl.bufferSubData(gl.ARRAY_BUFFER,0,J,0,n*4);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n)}
function put(n,x,y,s,a,b,c,d,e){n*=4;I[n]=x;I[n+1]=y;I[n+2]=s;I[n+3]=a;J[n]=b;J[n+1]=c;J[n+2]=d;J[n+3]=e}
function ground(glow,gy){gl.disable(gl.BLEND);BGP.use().f('R',W,H).f('bh',1).f('glow',glow).f('flash',0).f('mode',0).f('ga',1).f('gy',gy);gl.bindVertexArray(FULL);gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)}

const UP=-.055;                                                            // the scene sits a little high; captions run below
function inside(s,now){                                                    // one cell to a full bottle
  const asp=W/H,full=Math.min(.70,asp*1.35),g=s.g,l=Math.min(GC-1,Math.floor(g)),fr=ss(.06,.94,g-l),gg=l+fr;
  const z=s.dive<1?1-ss(0,1,s.dive):ss(0,1,gg/11),Z=Math.exp(mix(Math.log(.10/CR*Math.min(1,asp*1.2)),Math.log(full),z)),camy=YB-mix(.10,full*.468,z)/Z;
  const f=2**(gg-GC),live=s.drop>0;
  ground((live?.10:.03)+.55*Math.sqrt(f)*(live?1:0)+.18*s.full,mix(.04,.12,z)+UP);
  const A=f*AT,wb=.27*.9,Wc=Math.min(wb,Math.sqrt(A*.62)),k2=(Wc/wb)**2,n=2<<l,par=cells[l],ch=cells[l+1],loose=CR*.62*(1-k2),fall=(1-s.drop*s.drop)*.75;let m=0;
  if(live&&s.full<1)for(let i=0;i<n;i++){const a=(i>>1)*4,b=i*4,h=i+n*1.37,ph=(i>>1)+(n>>1)*1.37,u=mix(par[a],ch[b],fr),v=mix(par[a+1],ch[b+1],fr);let X,Y;
    if(Wc<wb-1e-6){const lump=1+.16*Math.sin(u*5.1+1.3)*(1-k2),tight=mix(.84,1,ss(2,8,gg));X=u*Wc*tight*(1+.12*(1-v)*(1-k2));Y=YB-CR-v*A/(2*Wc)*lump*tight*mix(1.27*Math.sqrt(Math.max(.03,1-u*u)),1,k2)}
    else{Y=yOf(v*A);X=u*Math.min(profJ(Y)*.9-CR,wb)}
    const c=mix(rnd(ph),rnd(h),fr),c2=mix(rnd(ph+.3),rnd(h+.3),fr),wob=now*.0011+c*40,big=1-z;
    X+=(c-.5)*loose+Math.sin(wob)*CR*.12;Y=Math.min(YB-CR*.8,Y+(c2-.5)*loose+Math.cos(wob*1.3)*CR*.1);
    const sx=X*Z,sy=(Y-camy)*Z+UP-fall;if(Math.abs(sx)>asp/2+.2||Math.abs(sy)>.8)continue;
    put(m++,sx,sy,CR*Z*mix(1,.70,big),(c-.5)*2.4*Math.min(1,gg/2)+Math.sin(wob*.6)*.1+fall*3,(.35+.5*Math.sin(Math.PI*fr))*mix(.25,1,big),1-ss(0,.6,s.full),c,0)}
  if(m)drawInst(CELLD,m);
  put(0,0,-camy*Z+UP,Z,0,ss(0,.6,s.full),0,0,0);drawInst(VIALD,1)}

/* an even spread over the screen that splits the same way the portrait tree does */
function spread(L,ax,ay){const o=[new Float32Array([0,0])];let w=ax,h=ay;for(let l=1;l<=L;l++){const p=o[l-1],d=new Float32Array(2<<l),x=w>h;for(let i=0;i<1<<l;i++){const q=(i>>1)*2,s=(i&1?1:-1)*.25;d[i*2]=p[q]+(x?s*w:0);d[i*2+1]=p[q+1]+(x?0:s*h)}if(x)w/=2;else h/=2;o.push(d)}return o}
let field=null,fkey='';
const buf=[];
function outside(s,now){                                                   // one bottle to the portrait
  const asp=W/H,full=Math.min(.70,asp*1.35),g=s.b,l=Math.min(NB-1,Math.floor(g)),fr=ss(.04,.96,g-l),gg=l+fr,n=2<<l,P=kin[l],C=kin[l+1],q=ss(0,1,s.q),side=asp>1.3;
  const k=asp.toFixed(2);if(k!==fkey){fkey=k;field=spread(NB,asp*1.12,1.06)}const FP=field[l],FC=field[l+1];
  const fit=asp*.94/.76,ps=mix(Math.min(.84,fit),side?Math.min(.90,asp*.62):Math.min(.56,fit),q),ox=side?-asp*.225*q:0,oy=mix(-.065,side?0:-.165,q);
  ground(.73*(1-ss(0,1,gg)*.72)*(1-ss(1,9,gg)),UP*(1-ss(0,3,gg)));
  const cw=Math.sqrt(asp*1.19/2**gg),ang=.5*Math.sin(Math.PI*ss(2,14,gg)),ca=Math.cos(ang),sa=Math.sin(ang),z0=(l?0:1)*(1-fr);
  const curve=1-ss(8,12,gg),gold=ss(7.5,11,gg),deep=ss(1.5,5.5,gg),low=mix(1,.84,ss(12,15,gg)),sort=n<=4096;let m=0;buf.length=0;
  for(let i=0;i<n;i++){const pi=i>>1,a=pi*4,b=i*4,fl=mix(P[a+3],C[b+3],fr),kin11=l>=11?rnd((i>>(l-10))+.31):0,man=1-ss(10.6+1.7*kin11,12.7+1.9*kin11,gg),E=mix(man,curve,fl);          // E: 1 = flung wide, 0 = in the picture
    const r1=mix(rnd(pi+(n>>1)*2.17),rnd(i+n*2.17),fr)-.5,r2=mix(rnd(pi*3.1+n),rnd(i*3.1+n*2),fr)-.5;
    const fx=mix(FP[pi*2],FC[i*2],fr)+r2*cw*.42*deep,fy=mix(FP[pi*2+1],FC[i*2+1],fr)+r1*cw*.42*deep+UP*(1-deep);
    const px=mix(P[a],C[b],fr)*ps+ox,py=mix(P[a+1],C[b+1],fr)*ps+oy;
    const x=mix(px,fx,E),y=mix(py,fy,E),Q0=r1*1.9*E*deep,X=mix(x,ca*x+sa*Q0,E),Q=mix(0,ca*Q0-sa*x*deep,E),f=1.9/(1.9-Math.min(Q,1.4));
    const rr=mix(Math.sqrt(P[a+2]),Math.sqrt(C[b+2]),fr)*2.55*ps*low;
    let h=mix(rr,Math.min(full,.66*cw*mix(1,1.12,deep)),E)*f;h=mix(h,full,z0);
    const sx=X*f,sy=y*f;if(Math.abs(sx)>asp/2+h||Math.abs(sy)>.5+h)continue;
    // colour turns bottle by bottle, sweeping out from the curve; each keeps the turning point of its 11th-generation ancestor
    let ck=0;if(gg>11&&fl<.5){const th=11.1+1.7*clamp(Math.abs(py-oy-.17*ps+(px-ox)*.75)/(.62*ps))+1.1*rnd((i>>(l-10))+.77);ck=ss(th,th+.16,gg)}
    const blur=Math.min(.5,Math.abs(Q)*.020*f*E/Math.max(h,.004)),an=(mix(rnd(pi),rnd(i),fr)-.5)*1.5*E*deep+Math.sin(now*.0006+i)*.05*E*deep;
    if(sort)buf.push([sx,sy,h,an,1,ck,blur,gold*fl,Q]);else put(m++,sx,sy,h,an,1,ck,blur,gold*fl)}
  if(sort){buf.sort((p,q)=>p[8]-q[8]);for(const e of buf)put(m++,e[0],e[1],e[2],e[3],e[4],e[5],e[6],e[7])}
  if(m)drawInst(VIALD,m)}

/* ---- scroll in, picture out ---- */
const still=matchMedia('(prefers-reduced-motion: reduce)').matches,story=[...document.querySelectorAll('#op-story p')];
let pos=-1,want=0,last=0,drawn='',slow=0,line=null;
function read(){const vh=innerHeight,a=$('opening').getBoundingClientRect(),r=$('op-story').getBoundingClientRect();want=clamp(-a.top/Math.max(1,a.height-vh))*TOTAL;
  const y=clamp(-r.top/Math.max(1,r.height-vh)),on=r.top<vh*.4&&r.bottom>0?Math.min(2,Math.floor(y*3)):-1;story.forEach((p,i)=>p.classList.toggle('on',i===on));
  const d=document.documentElement;$('progress').style.transform=`scaleX(${d.scrollTop/Math.max(1,d.scrollHeight-vh)})`;if(d.scrollTop>4)$('op-cue').style.opacity=0;
  return a.bottom>0}
function frame(now){const dt=Math.min(100,now-last);last=now;const seen=read();
  if(pos<0||still||Math.abs(want-pos)>4)pos=want;else pos+=(want-pos)*(1-Math.exp(-dt/60));if(Math.abs(want-pos)<.0004)pos=want;
  const s=stateAt(pos),el=s.el;if(el!==line){line?.classList.remove('on');el?.classList.add('on');line=el}
  const c=clock(s);if($('op-time').textContent!==c)$('op-time').textContent=c;$('op-time').style.opacity=s.i>0&&s.q===0?1:0;
  $('op-quote').classList.toggle('on',s.q>.55&&s.out<.35);cv.style.opacity=1-ss(0,1,s.out);$('op-stage').style.setProperty('--scrim',1-ss(0,.5,s.q));
  if(seen&&ready){const r=cv.getBoundingClientRect(),d=Math.min(cap,devicePixelRatio||1),w=Math.max(1,Math.round(r.width*d)),h=Math.max(1,Math.round(r.height*d));
    // the finished portrait does not move, so it is drawn once and left alone
    const key=(still||s.b>=NB)?[w,h,pos].join():'';if(!key||key!==drawn){if(w!==cv.width||h!==cv.height){cv.width=w;cv.height=h}W=w;H=h;gl.viewport(0,0,W,H);const t=still?0:now;s.b>0?outside(s,t):inside(s,t);drawn=key;
      if(dt>30&&dt<100)slow++;else slow=Math.max(0,slow-.5);if(slow>25&&cap>1){cap=Math.max(1,cap-.5);slow=0}}}   // slow device: lower the resolution
  requestAnimationFrame(frame)}
requestAnimationFrame(frame);

async function boot(){if(!gl)throw Error('no WebGL2');
  const light=await fetch($('opening').dataset.points).then(r=>{if(!r.ok)throw Error('portrait points '+r.status);return r.json()});
  kin=lineage(light.map(p=>[p[0]/1e4,p[1]/1e4,p[2]/1e4*.27,p[3]]),NB);
  const cp=[];for(let y=0;y<128;y++)for(let x=0;x<128;x++){const i=y*128+x;cp.push([((x+.5+(y%2?.25:-.25)+(rnd(i)-.5)*.7)/128)*2-1,(y+.5+(rnd(i+.3)-.5)*.95)/128,1,0])}cells=lineage(cp,GC);
  CELLD=prog(QV('vec2(1.+j.x,1.)'),cellD);VIALD=prog(QV('vec2(.3,.5)','j.z'),vialD);BGP=prog('void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0,1);}',bgF);
  FULL=gl.createVertexArray();const v=gl.createVertexArray(),mk=(d,u)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,d,u);return b};gl.bindVertexArray(v);
  mk(new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  const at=n=>{const b=mk(I.byteLength,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(n);gl.vertexAttribPointer(n,4,gl.FLOAT,false,0,0);gl.vertexAttribDivisor(n,1);return b};inst={v,i:at(1),j:at(2)};gl.bindVertexArray(null);ready=true;$('op-stage').dataset.ready=''}
// without WebGL2 or the data the words still carry the story
boot().catch(e=>console.warn('opening: animation unavailable —',e.message));
})();
