'use strict';
const F = (x, n = 6) => { const s = (+x).toFixed(n); return s.includes('.') ? s : s + '.0'; };
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler2DShadow;
#define PI 3.14159265
`;

// ───────────── Атмосфера: рассеяние Рэлея + Ми, озон, ray-marching по сферической планете (км) ─────────────
const ATMO = `
const float RG=6360., RT=6460., MIE=1.4;
const vec3 BR=vec3(5.802,13.558,33.1)*1e-3, BO=vec3(.65,1.881,.085)*1e-3;
const float BMS=3.996e-3*MIE, BMA=4.4e-3*MIE;
vec3 dens(float h){ h=max(h,0.); return vec3(exp(-h/8.),exp(-h/1.2),max(0.,1.-abs(h-25.)/15.)); }
vec3 ext(vec3 od){ return exp(-(BR*od.x+vec3(BMA*od.y)+BO*od.z)); }
vec2 sph(vec3 o,vec3 d,float R){ float b=dot(o,d),r=length(o),c=(r-R)*(r+R),D=b*b-c; if(D<0.)return vec2(-1.); D=sqrt(D); return vec2(-b-D,-b+D); }
vec3 sunOD(vec3 p,vec3 s){ float tm=sph(p,s,RT).y; vec3 od=vec3(0); float pt=0.;
  for(int i=1;i<=10;i++){ float t=tm*pow(float(i)/10.,2.); od+=dens(length(p+s*(t+pt)*.5)-RG)*(t-pt); pt=t; } return od; }
vec3 scatter(vec3 rd,vec3 sun){
  vec3 ro=vec3(0,RG+.25,0); vec2 g=sph(ro,rd,RG); float tm=sph(ro,rd,RT).y; if(g.x>0.) tm=g.x;
  float mu=dot(rd,sun),G=.78,G2=G*G;
  float pr=3./(16.*PI)*(1.+mu*mu), pm=3./(8.*PI)*(1.-G2)*(1.+mu*mu)/((2.+G2)*pow(1.+G2-2.*G*mu,1.5));
  vec3 od=vec3(0),L=vec3(0); float pt=0.;
  for(int i=1;i<=36;i++){
    float t=tm*pow(float(i)/36.,2.2),dt=t-pt; vec3 p=ro+rd*(t+pt)*.5; pt=t; float h=length(p)-RG;
    vec3 d=dens(h); od+=d*dt*.5;
    vec3 sT=ext(sunOD(p,sun)); float sh=smoothstep(-.02,.02,dot(normalize(p),sun)+sqrt(max(0.,2.*h/RG)));
    vec3 T=ext(od); od+=d*dt*.5;
    vec3 sR=BR*d.x,sM=vec3(BMS*d.y);
    L+=T*((sR*pr+sM*pm)*sT*sh+(sR+sM)*.05*(sT*.6+.4)*smoothstep(-.1,.4,sun.y))*dt;
  }
  return L;
}`;

const COMMON = `
uniform float uTime; uniform vec3 uCam,uSun,uSunCol; uniform vec2 uWind,uStorm; uniform vec4 uBolt; // uStorm.x — сила шторма
uniform sampler2D uSky,uNoise,uHeight,uShadowH; uniform sampler2DShadow uShadow; uniform mat4 uShadowVP; uniform float uExpo;
const float WORLD=${F(WORLD, 1)};
vec2 wuv(vec2 p){ return p/WORLD+.5; }
vec2 skyUV(vec3 d){ float e=asin(clamp(d.y,-1.,1.))/1.5707963; return vec2(atan(d.z,d.x)/6.2831853+.5,.5+.5*sign(e)*sqrt(abs(e))); }
vec3 skyLut(vec3 d){ return textureLod(uSky,skyUV(d),0.).rgb; }
vec3 ambient(vec3 n){ vec3 s=textureLod(uSky,skyUV(normalize(n*vec3(1,.75,1)+vec3(0,.45,0))),5.).rgb; vec3 up=textureLod(uSky,vec2(.5,.95),5.).rgb;
  return mix(up*vec3(.25,.42,.4),mix(s,up,.4),smoothstep(-.9,.5,n.y))*1.25; }
// Воздушная перспектива: пер-канальное поглощение + внутреннее рассеяние из таблицы неба
vec3 aerial(vec3 c,vec3 p){ vec3 v=p-uCam; float d=length(v); v/=d; vec3 e=exp(-d*(vec3(5.8,13.5,33.)*7e-6+1.1e-4+uStorm.x*1.7e-3));
  return c*e+skyLut(normalize(vec3(v.x,max(v.y,.012),v.z)))*(1.-e); }
vec3 skyFull(vec3 d,float disk){
  vec3 c=skyLut(d);
  if(d.y>.01){
    vec2 p=d.xz/(d.y+.1)*.05+uWind*uTime*.0005; float lod=2.+3.*smoothstep(.3,.02,d.y);
    float n=textureLod(uNoise,p,lod).r*.62+textureLod(uNoise,p*2.9+.3,lod).b*.28+textureLod(uNoise,p*7.3,lod).b*.1;
    vec2 q=p+normalize(uSun.xz+1e-4)*.018; float n2=textureLod(uNoise,q,lod).r*.62+textureLod(uNoise,q*2.9+.3,lod).b*.28+.05;
    float a=smoothstep(.52-.4*uStorm.x,.76-.3*uStorm.x,n),mu=max(dot(d,uSun),0.);
    float lit=exp(-max(n2-.42,0.)*4.5);
    vec3 cl=uSunCol*(.05+.11*lit+.35*pow(mu,18.)*(1.-a*.7))+textureLod(uSky,vec2(.5,.95),5.).rgb*1.3; cl*=1.-uStorm.x*(.35+.75*smoothstep(.35,.75,n));
    a*=smoothstep(.01,.2,d.y)*.92; c=mix(c,cl,a); disk*=1.-a;
  }
  float mu=dot(d,uSun); disk*=1.-uStorm.x; c+=uSunCol*disk*(smoothstep(.99985,.99995,mu)*160.+pow(max(mu,0.),1500.)*1.2);
  return c;
}
float terrSh(vec3 p){ return smoothstep(-1.6,.6,p.y-textureLod(uShadowH,wuv(p.xz),0.).r); }
float objSh(vec3 p){ vec4 s=uShadowVP*vec4(p,1); vec3 q=s.xyz*.5+.5; vec2 a=abs(s.xy); if(max(a.x,a.y)>.98||q.z>1.)return 1.;
  float r=0.; const float e=1./2048.; q.z-=.0009;
  r+=texture(uShadow,q); r+=texture(uShadow,q+vec3(e,e*.4,0)*1.3); r+=texture(uShadow,q+vec3(-e*.4,e,0)*1.3); r+=texture(uShadow,q+vec3(-e,-e*.4,0)*1.3); r+=texture(uShadow,q+vec3(e*.4,-e,0)*1.3);
  return mix(r*.2,1.,smoothstep(.85,.98,max(a.x,a.y))); }
float sunSh(vec3 p){ return min(terrSh(p),objSh(p)); }
vec3 shade(vec3 alb,vec3 N,vec3 V,float rough,float spec,float sh,float ao,float trans){
  float nl=dot(N,uSun),l=max(nl,0.)*(1.-trans*.4)+trans*(.25+.45*max(-nl,0.)); vec3 c=alb/PI*uSunCol*sh*l+alb*ambient(N)*ao;
  vec3 h=normalize(V+uSun); float a=rough*rough,a2=a*a,nh=max(dot(N,h),0.),q=nh*nh*(a2-1.)+1.;
  float f=.04+.96*pow(1.-max(dot(V,h),0.),5.);
  return c+uSunCol*sh*max(nl,0.)*spec*f*min(a2/(PI*q*q),40.)*.25;
}`;

const GERST = `
uniform float uSea;
const int NW=${WAVES.length};
const vec4 GW[NW]=vec4[NW](${WAVES.map(w => `vec4(${F(w.dx)},${F(w.dz)},${F(w.k)},${F(w.amp)})`).join(',')});
const float GO[NW]=float[NW](${WAVES.map(w => F(w.w)).join(',')});
float waveFade(float k,float sp){ return 1.-smoothstep(.16,.42,sp*k/6.2831853); }
float shoal(float h){ return clamp(-h/14.,.1,1.); }
// Волны Герстнера: частицы воды движутся по окружностям, гребни заостряются
vec3 gerst(vec2 p,float att,float sp,float t){ vec3 o=vec3(0);
  for(int i=0;i<NW;i++){ vec4 w=GW[i]; float f=w.z*dot(w.xy,p)-GO[i]*t,A=w.w*att*uSea*waveFade(w.z,sp),c=cos(f); o.xz+=w.xy*A*c; o.y+=A*sin(f); } return o; }
// Аналитическая нормаль + якобиан (w): где поверхность сжимается — там пена
vec4 gerstN(vec2 p,float att,float sp,float t){ float x=0.,z=0.,y=1.,jx=1.,jz=1.,jc=0.;
  for(int i=0;i<NW;i++){ vec4 w=GW[i]; float f=w.z*dot(w.xy,p)-GO[i]*t,S=w.w*w.z*att*uSea*waveFade(w.z,sp),s=S*sin(f),c=S*cos(f);
    x-=w.x*c; z-=w.y*c; y-=s; jx-=w.x*w.x*s; jz-=w.y*w.y*s; jc-=w.x*w.y*s; }
  return vec4(normalize(vec3(x,y,z)),jx*jz-jc*jc); }`;

const PNOISE = `
uint pcg(uvec2 v){ v=v*1664525u+1013904223u; v.x+=v.y*1664525u; v.y+=v.x*1664525u; v^=v>>16u; v.x+=v.y*1664525u; v.y+=v.x*1664525u; v^=v>>16u; return v.x^(v.y<<1u); }
float hsh(ivec2 p,int per,int s){ p=(p+per*64)%per; return float(pcg(uvec2(p)+uvec2(s*977,s*131))&0xffffu)/65535.; }
float pg(ivec2 i,ivec2 o,vec2 f,int per,int s){ float a=hsh(i+o,per,s)*6.2831853; return dot(vec2(cos(a),sin(a)),f-vec2(o)); }
float pn(vec2 p,int per,int s){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
  return 1.5*mix(mix(pg(i,ivec2(0,0),f,per,s),pg(i,ivec2(1,0),f,per,s),u.x),mix(pg(i,ivec2(0,1),f,per,s),pg(i,ivec2(1,1),f,per,s),u.x),u.y); }
float pfbm(vec2 p,int per,int oct,int s){ float a=.5,r=0.; for(int i=0;i<oct;i++){ r+=a*pn(p*float(per),per,s+i); per*=2; a*=.5; } return r; }
float pridge(vec2 p,int per,int oct,int s){ float a=.5,r=0.; for(int i=0;i<oct;i++){ float q=1.-abs(pn(p*float(per),per,s+i)); r+=a*q*q; per*=2; a*=.5; } return r; }
vec3 wor(vec2 p,int per,int s){ p*=float(per); ivec2 i=ivec2(floor(p)); vec2 f=fract(p); float a=9.,b=9.,id=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 o=ivec2(x,y); vec2 q=vec2(o)+vec2(hsh(i+o,per,s),hsh(i+o,per,s+7))-f; float d=dot(q,q); if(d<a){b=a;a=d;id=hsh(i+o,per,s+3);} else if(d<b)b=d; }
  return vec3(sqrt(a),sqrt(b),id); }`;

// ───────────── Процедурные тайловые материалы для трипланарного наложения ─────────────
// 0 песок · 1 трава · 2 скала · 3 лесная подстилка · 4 обшивка · 5 парусина · 6 палуба · 7 крашеные доски (альфа — маска краски)
const MATGEN = PNOISE + `
void boards(vec2 u,float rows,float len,out float id,out vec2 loc,out float gap){ float v=u.y*rows,r=floor(v),x=u.x*len+hsh(ivec2(7,int(r)),int(rows),5),f=fract(x);
  id=hsh(ivec2(int(mod(floor(x),len))*3+1,int(r)),int(rows),9); loc=vec2(min(f,1.-f)/len,fract(v)); gap=smoothstep(0.,.06,min(loc.y,1.-loc.y))*smoothstep(0.,.004,loc.x); }
float grain(vec2 u,float id){ float w=.012*pfbm(vec2(u.x+id,u.y),4,3,31); return pfbm(vec2(u.x+id,(u.y+w)*8.),6,5,3)+.32*pn(vec2((u.x+id)*8.,(u.y+w)*256.),8,12); }
float knot(vec2 u,float id){ vec3 c=wor(vec2(u.x+id,u.y),7,41); return (1.-smoothstep(.04,.2,c.x))*step(.72,c.z); }
float crack(vec2 u,float id){ return smoothstep(.93,1.,1.-abs(pn(vec2((u.x+id)*6.,u.y*96.),6,44)))*smoothstep(.0,.3,pn(vec2((u.x+id)*5.,u.y*20.),5,45)); }
float nail(vec2 loc,float rows){ return 1.-smoothstep(.0022,.0034,length(vec2(loc.x-.016,(abs(loc.y-.5)-.24)/rows))); }
float paint(vec2 u){ float id,g; vec2 l; boards(u,10.,1.,id,l,g); return smoothstep(-.08,.1,.3+.5*grain(u,id)-1.1*max(pfbm(u,6,5,60),-.1)-.3*crack(u,id))*smoothstep(.1,.7,g); }
#ifdef HGT
float hgt(vec2 u){
  if(uLayer==0){ float w=pfbm(u,3,3,1); return .5+.16*sin((u.y*9.+w*1.1)*6.2831853)+.22*pfbm(u,24,4,4)+.25*w; }
  if(uLayer==1){ vec3 c=wor(u,14,2); return .45+.45*(1.-c.x)*.8+.35*pfbm(u*vec2(1,1),32,3,3)-.2*c.x+.25*pfbm(u,4,3,9); }
  if(uLayer==2){ vec2 q=u+.05*vec2(pfbm(u,4,3,1),pfbm(u,4,3,2)); vec3 c=wor(q,5,3),d=wor(q,13,8); float cr=smoothstep(0.,.14,c.y-c.x)*.6+.4*smoothstep(0.,.2,d.y-d.x);
    return .12+.5*pridge(q,4,6,5)+.26*cr+.12*c.z+.1*d.z; }
  if(uLayer==3){ vec3 c=wor(u,9,4),d=wor(u,21,6); return .25+.5*(1.-c.x)*(.6+.4*c.z)+.3*(1.-d.x)*d.z+.2*pfbm(u,6,4,2); }
  if(uLayer==4||uLayer==6||uLayer==7){ float id,g; vec2 l; float R=uLayer==6?18.:10.; boards(u,R,1.,id,l,g); float h=.6+.17*grain(u,id)+.12*id-.12*knot(u,id)-.22*crack(u,id)+.05*nail(l,R); if(uLayer==7) h+=.06*paint(u); return g*h; }
  return .5+.07*sin(u.x*804.25)*sin(u.y*804.25)+.1*pn(vec2(u.x*160.,u.y*8.),8,71)+.1*pn(vec2(u.x*8.,u.y*160.),8,72)+.45*pfbm(u,3,4,2);
}
#else
vec3 albedo(vec2 u,float h){
  if(uLayer==0) return mix(vec3(.62,.47,.29),vec3(.86,.73,.5),h)*(1.+.16*pfbm(u,64,2,8));
  if(uLayer==1){ float n=pfbm(u,5,4,11); return mix(vec3(.055,.095,.018),vec3(.2,.27,.06),clamp(h*.9+n*.5,0.,1.))+vec3(.09,.05,.0)*smoothstep(.1,.5,n); }
  if(uLayer==2){ float n=pfbm(u,3,5,12); return mix(vec3(.12,.1,.085),vec3(.42,.36,.29),clamp(h*1.05,0.,1.))*mix(vec3(1.08,.97,.86),vec3(.88,.97,1.02),n+.5); }
  if(uLayer==3){ vec3 c=wor(u,9,4); return mix(vec3(.03,.05,.014),mix(vec3(.1,.16,.035),vec3(.2,.17,.06),step(.8,c.z)),h); }
  if(uLayer==4||uLayer==6||uLayer==7){ float id,g; vec2 l; float R=uLayer==6?18.:10.; boards(u,R,1.,id,l,g); float gr=grain(u,id),w=clamp(pfbm(u,3,4,50)+.35,0.,1.),n=nail(l,R);
    vec3 c=uLayer==6?mix(vec3(.24,.175,.115),vec3(.52,.42,.3),clamp(.5+gr*.75,0.,1.)):mix(vec3(.085,.046,.024),vec3(.36,.225,.128),clamp(.48+gr*.85,0.,1.));
    c*=.68+.55*id; c=mix(c,vec3(dot(c,vec3(.42)))*vec3(1.06,1.,.9),.18+.42*w); c*=1.-.6*knot(u,id); c*=1.-.6*crack(u,id); c=mix(c,vec3(.075,.035,.02),n*.9);
    float rs=(1.-smoothstep(.0,.006,abs(l.x-.016)))*(1.-smoothstep(.0,.3,.5-abs(l.y-.5)-.0))*.0; return mix(vec3(.014,.011,.009),c,.06+.94*g)*(1.-rs); }
  float st=pfbm(u,3,5,80); return vec3(.93,.89,.8)*(.82+.5*(h-.5))*mix(vec3(1),vec3(.8,.7,.55),smoothstep(.05,.45,st)*.6);
}
#endif
`;

const SHADERS = {
  fullVS: `out vec2 vUV; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vUV=p; gl_Position=vec4(p*2.-1.,0,1); }`,

  // Высота слоя пишется в текстуру, цвет и нормаль читают её оттуда: раньше нормаль считала всю высоту пять раз, и драйвер собирал такой шейдер полминуты
  matHgt: '#define HGT\n' + MATGEN + `in vec2 vUV; out vec4 o; void main(){ o=vec4(hgt(vUV),0,0,1); }`,
  matAlb: MATGEN + `in vec2 vUV; out vec4 o; uniform sampler2D uHgt; void main(){ float h=clamp(texelFetch(uHgt,ivec2(gl_FragCoord.xy),0).r,0.,1.); o=vec4(sqrt(clamp(albedo(vUV,h),0.,1.)),uLayer==7?paint(vUV):h); }`,
  matNor: `in vec2 vUV; out vec4 o; uniform sampler2D uHgt; uniform int uLayer; float H(int x,int y){ return texelFetch(uHgt,(ivec2(gl_FragCoord.xy)+ivec2(x,y))&1023,0).r; } void main(){ float s=uLayer==2?52.:uLayer==4||uLayer==7?20.:uLayer==6?14.:uLayer==5?9.:uLayer==0?18.:30.;
    vec2 g=vec2(H(1,0)-H(-1,0),H(0,1)-H(0,-1))*s; vec3 n=normalize(vec3(-g,1)); float h=H(0,0);
    o=vec4(n.xy*.5+.5,uLayer==4?.7:uLayer==7?.55:uLayer==6?.8:uLayer==2?.8:.95,mix(.45,1.,smoothstep(.1,.6,h))); }`,
  noise: PNOISE + `in vec2 vUV; out vec4 o; void main(){ vec3 w=wor(vUV+.03*vec2(pn(vUV*8.,8,3),pn(vUV*8.,8,4)),10,1),w2=wor(vUV,26,5);
    float foam=(1.-smoothstep(0.,.32,w.y-w.x))*.65+(1.-smoothstep(0.,.35,w2.y-w2.x))*.45;
    o=vec4(.5+.75*pfbm(vUV,4,6,1),clamp(foam,0.,1.),.5+.8*pfbm(vUV,8,5,20),.5+.9*pfbm(vUV,32,3,40)); }`,
  // Тайл мелкой ряби: сумма 72 синусоид с целочисленными волновыми векторами
  ripple: PNOISE + `in vec2 vUV; out vec4 o; void main(){ vec2 g=vec2(0); float h=0.,n=0.;
    for(int i=0;i<72;i++){ float a=(hsh(ivec2(i,3),997,1)-.5)*3.6,m=2.+34.*pow(hsh(ivec2(i,9),997,2),1.6); vec2 k=round(vec2(sin(a),cos(a))*m); float l=max(length(k),1.),A=pow(l,-1.25),f=6.2831853*(dot(k,vUV)+hsh(ivec2(i,5),997,4));
      h+=A*sin(f); g+=k*A*cos(f); n+=A*A*l*l*.5; } g/=sqrt(n); o=vec4(g,h,1.); }`,

  sky: ATMO + `in vec2 vUV; out vec4 o; uniform vec3 uSun; uniform float uSunI,uSt;
    void main(){ float a=(vUV.x-.5)*6.2831853,v=vUV.y*2.-1.,e=sign(v)*v*v*1.5707963; vec3 d=vec3(cos(a)*cos(e),sin(e),sin(a)*cos(e));
      vec3 c=scatter(d,uSun)*uSunI; o=vec4(mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(.8,.95,1.08),uSt*.85),1); }`,
  // Тени гор: марш по карте высот к солнцу, храним высоту, ниже которой — тень
  terrShadow: `in vec2 vUV; out vec4 o; uniform sampler2D uHeight; uniform vec3 uSun;
    void main(){ vec2 d=normalize(uSun.xz); float tn=uSun.y/length(uSun.xz),m=-1e3,t=6.; for(int i=0;i<72;i++){ m=max(m,textureLod(uHeight,vUV+d*t/${F(WORLD, 1)},0.).r-t*tn); t*=1.066; } o=vec4(m,0,0,1); }`,
  skyDraw: COMMON + `in vec2 vUV; out vec4 o; uniform vec3 uRight,uUp,uFwd; void main(){ vec2 p=vUV*2.-1.; vec3 d=normalize(uFwd+uRight*p.x+uUp*p.y);
      vec3 c=skyFull(vec3(d.x,max(d.y,.0),d.z),1.);
      // Молния: ломаная линия от облаков до горизонта
      if(uBolt.w>.02&&d.y>-.01&&d.y<.5){ float az=mod(atan(d.x,d.z)-uBolt.x+PI,2.*PI)-PI,j=(texture(uNoise,vec2(d.y*1.1,uBolt.y)).r-.5)*.5+(texture(uNoise,vec2(d.y*5.,uBolt.y+.37)).b-.5)*.11,l=abs(az-j),k=uBolt.w*smoothstep(.5,.4,d.y); c+=vec3(.72,.82,1.)*(smoothstep(.0045,.0008,l)*26.+exp(-l*26.)*1.6+exp(-l*5.)*.35)*k/uExpo; }
      o=vec4(min(c,vec3(300.)),1); }`,

  // ───────────── Рельеф ─────────────
  terrVS: COMMON + `layout(location=0) in vec3 aGrid; uniform mat4 uVP; uniform vec4 uChunk; out vec3 vP;
    void main(){ ivec2 t=clamp(ivec2(aGrid.xy+uChunk.xy),ivec2(0),ivec2(${HN - 1})); float h=texelFetch(uHeight,t,0).r-aGrid.z*uChunk.z;
      vP=vec3((vec2(t)+.5)*${F(CELL, 2)}-WORLD*.5,h).xzy; gl_Position=uVP*vec4(vP,1); }`,
  terrFS: COMMON + `in vec3 vP; out vec4 o; uniform sampler2DArray uAlb,uNor; uniform sampler2D uRipple; uniform float uClip;
    vec4 gA; vec4 gN;
    // Трипланарная выборка: три проекции, смешанные по нормали (whiteout blending для нормалей)
    void tri(float L,float sc,vec3 N,vec3 w,vec3 dx,vec3 dy){ vec3 p=vP*sc; dx*=sc; dy*=sc; gA=vec4(0); vec3 n=vec3(0); vec2 ra=vec2(0);
      if(w.x>.01){ vec4 t=textureGrad(uNor,vec3(p.zy,L),dx.zy,dy.zy); vec2 q=t.xy*2.-1.; gA+=w.x*textureGrad(uAlb,vec3(p.zy,L),dx.zy,dy.zy); n+=w.x*vec3(N.x,q.y+N.y,q.x+N.z); ra+=w.x*t.zw; }
      if(w.y>.01){ vec4 t=textureGrad(uNor,vec3(p.zx,L),dx.zx,dy.zx); vec2 q=t.xy*2.-1.; gA+=w.y*textureGrad(uAlb,vec3(p.zx,L),dx.zx,dy.zx); n+=w.y*vec3(q.y+N.x,N.y,q.x+N.z); ra+=w.y*t.zw; }
      if(w.z>.01){ vec4 t=textureGrad(uNor,vec3(p.xy,L),dx.xy,dy.xy); vec2 q=t.xy*2.-1.; gA+=w.z*textureGrad(uAlb,vec3(p.xy,L),dx.xy,dy.xy); n+=w.z*vec3(q.x+N.x,q.y+N.y,N.z); ra+=w.z*t.zw; }
      gA.rgb*=gA.rgb; gN=vec4(normalize(n),ra.y); }
    void main(){ if(uClip>.5&&vP.y<-.1) discard;
      vec4 hd=texture(uHeight,wuv(vP.xz)); vec3 N=normalize(vec3(hd.y,sqrt(max(.01,1.-hd.y*hd.y-hd.z*hd.z)),hd.z)); vec3 dx=dFdx(vP),dy=dFdy(vP);
      vec3 w=pow(abs(N),vec3(5.)); w/=w.x+w.y+w.z;
      float n1=texture(uNoise,vP.xz/310.).r-.5,n2=texture(uNoise,vP.xz/47.).b-.5,h=vP.y+n2*3.;
      float rock=smoothstep(.83,.7,N.y+n2*.16)+smoothstep(42.,75.,h+n1*50.)*.75,sand=1.-smoothstep(2.4,4.6,h+n1*2.);
      sand=max(sand,0.); rock=clamp(rock,0.,1.)*mix(1.,smoothstep(.72,.6,N.y),sand); float jung=smoothstep(-.06,.16,n1+n2*.5)*(1.-smoothstep(30.,55.,h));
      vec4 W=vec4(sand*(1.-rock),(1.-sand)*(1.-rock)*(1.-jung),rock,(1.-sand)*(1.-rock)*jung);
      vec4 A=vec4(0); vec3 NN=vec3(0); float ao=0.,tot=0.; const float SC[4]=float[4](.16,.13,.055,.11);
      for(int i=0;i<4;i++) if(W[i]>.015){ tri(float(i),SC[i],N,w,dx,dy); float k=W[i]*(.15+pow(gA.a,2.)*2.); A+=gA*k; NN+=gN.xyz*k; ao+=gN.w*k; tot+=k; }
      A/=tot; ao=ao/tot*hd.w; NN=normalize(NN); vec3 alb=A.rgb*(1.+n1*.55)*(1.+n2*.35);
      float wet=1.-smoothstep(.2,1.7,vP.y+n2); alb*=mix(1.,.5,wet);
      vec3 V=normalize(uCam-vP); float sh=sunSh(vP); vec3 c=shade(alb,NN,V,mix(.85,.35,wet),mix(.5,1.2,wet),sh,ao,0.);
      if(vP.y<.3){ vec2 q=vP.xz/9.; float a=texture(uRipple,q+uTime*.03).z,b=texture(uRipple,q.yx*1.3-uTime*.025).z; c+=alb*uSunCol*sh*pow(clamp(1.-abs(a+b)*1.1,0.,1.),5.)*.55*smoothstep(.3,-.8,vP.y); }
      o=vec4(aerial(c,vP),1); }`,

  // ───────────── Корабли, матросы, пальмы, ядра, обломки ─────────────
  solidVS: COMMON + `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec3 aCol; layout(location=3) in vec4 aUV; layout(location=4) in float aMat;
    uniform mat4 uVP; out vec3 vP,vN,vC,vO,vON; out vec4 vUV; flat out float vM;
    mat3 rx(float a){ float c=cos(a),s=sin(a); return mat3(1,0,0,0,c,s,0,-s,c); } mat3 ry(float a){ float c=cos(a),s=sin(a); return mat3(c,0,-s,0,1,0,s,0,c); } mat3 rz(float a){ float c=cos(a),s=sin(a); return mat3(c,s,0,-s,c,0,0,0,1); }
#if defined(HUMAN)
    layout(location=5) in vec4 iPos; layout(location=6) in vec4 iRot; layout(location=7) in vec4 iCol;
    float lean,twist,side,hdP,hdY,rootY; vec3 aL,aR; vec2 lL,lR; // рука: вперёд, в сторону, локоть; нога: бедро, колено
    void pose(int a,float t){ float s=sin(t),c=cos(t); lean=twist=side=hdP=hdY=0.; aL=aR=vec3(0); lL=lR=vec2(0);
      if(a==0){ lean=.02*s; hdY=.7*sin(t*.37); aL=vec3(.05+.04*s,.03,.35); aR=vec3(.02-.04*s,.03,.3); lL=vec2(.08,.08); side=.03*sin(t*.4); twist=.12*sin(t*.23); }
      else if(a==1){ lean=.09; twist=-.14*s; side=.03*c; lL=vec2(.52*s+.08,.18+.8*max(c,0.)); lR=vec2(-.52*s+.08,.18+.8*max(-c,0.)); aL=vec3(-.5*s,.02,.5); aR=vec3(.5*s,.02,.5); }
      else if(a==2){ lean=-.1+.24*s; twist=.18*c; hdP=-.35; aL=vec3(1.75+.4*s,-.1,.55-.45*s); aR=vec3(1.45-.4*s,-.1,.55+.45*s); lL=vec2(.5,.6); lR=vec2(-.3,.25); }
      else if(a==3){ lean=.3+.22*s; aL=vec3(.85+.4*s,-.2,.95-.75*s); aR=vec3(.75+.4*s,-.12,1.-.75*s); lL=vec2(.55+.1*s,.6); lR=vec2(-.35,.2); }
      else if(a==4){ lean=.48+.1*s; twist=.4*c; hdP=.15; aL=vec3(.95+.15*s,-.25,.5-.2*s); aR=vec3(.55+.3*s,-.05,.45-.3*s); lL=vec2(.4,.45); lR=vec2(-.2,.15); }
      else if(a==5){ hdY=.35*sin(t*.31); aL=vec3(1.1+.3*s,.08,.45); aR=vec3(1.1-.3*s,.08,.45); lL=vec2(.12,.1); lR=vec2(-.1,.05); lean=.05; }
      else if(a==6){ lean=.14+.16*s; twist=.45*s; aR=vec3(1.35-1.15*s,.3+.25*c,.55+.5*s); aL=vec3(.75+.2*c,.45,1.25); lL=vec2(.55+.18*s,.6+.12*s); lR=vec2(-.42,.25+.1*c); hdP=.05; }
      else if(a==7){ aL=vec3(.7*sin(t*1.3),1.5+.7*s,.6+.4*c); aR=vec3(.7*cos(t*1.1),1.5+.7*c,.6-.4*s); lL=vec2(.6*s,.8+.5*c); lR=vec2(-.6*s,.8-.5*c); lean=.25*c; hdP=-.3; }
      else if(a==8){ aL=vec3(.15,.9,.5); aR=vec3(-.1,1.35,.8); lL=vec2(.12,.25); lR=vec2(.4,.8); hdY=.8; twist=.15; }
      else if(a==10){ lean=.4+.1*s; hdP=-.5; aL=vec3(2.2+.5*s,.05,.5-.3*s); aR=vec3(2.2-.5*s,.05,.5+.3*s); lL=vec2(1.+.5*s,1.35); lR=vec2(1.-.5*s,1.35); }
      else if(a==11){ float r=exp(-t*7.); twist=.55; hdY=-.5; lean=-.12*r; aR=vec3(1.52+.55*r,-.42,.03+.3*r); aL=vec3(-.15,.3,.7); lL=vec2(.22,.1); lR=vec2(-.2,.08); }
      else if(a==12){ aR=vec3(2.75+.2*s,.18,.25); aL=vec3(2.4-.25*s,.35,.6); lean=-.06; hdP=-.25; lL=vec2(.12,.12+.1*s); lR=vec2(-.05,.1); }
      else { aR=vec3(1.3,-.28,1.7); aL=vec3(1.35,-.2,.55); lL=vec2(.12,.1); hdY=.12*s; twist=.25*sin(t*.4); } }
    void bone(int b,inout vec3 p,inout vec3 n){
      if(b>=6&&b<10){ float s=b<8?1.:-1.; vec2 l=b<8?lL:lR; vec3 J=vec3(s*.095,.93,0),K=vec3(s*.1,.5,0); if((b&1)==1){ mat3 k=rx(l.y); p=K+k*(p-K); n=k*n; } mat3 h=rz(s*.05)*rx(-l.x); p=J+h*(p-J); n=h*n; }
      else if(b<6){
        if(b==1){ const vec3 K=vec3(0,1.49,0); mat3 h=ry(hdY)*rx(hdP); p=K+h*(p-K); n=h*n; }
        else if(b>=2){ float s=b<4?1.:-1.; vec3 a=b<4?aL:aR,J=vec3(s*.19,1.42,0),E=vec3(s*.235,1.13,0); if((b&1)==1){ mat3 e=rx(-a.z); p=E+e*(p-E); n=e*n; } mat3 h=rx(-a.x)*rz(s*a.y); p=J+h*(p-J); n=h*n; }
        const vec3 S=vec3(0,1.,0); mat3 t=ry(twist)*rx(lean)*rz(side); p=S+t*(p-S); n=t*n; }
      p.y+=rootY; }
    float legY(vec2 l){ return .43*cos(l.x)+.42*cos(l.x-l.y); }
    void main(){ int act=int(floor(iRot.w)),var=int(floor(iPos.w)),id=int(aUV.x+.5),k=int(aUV.y+.5),b=int(aUV.z+.5); float st=fract(iRot.w)/.99,sc=fract(iPos.w)*2.;
      pose(act,iCol.a); lean*=st; twist*=st; side*=st; hdP*=st; hdY*=st; aL=aL*st+vec3(0,.1,.12); aR=aR*st+vec3(0,.1,.12); lL*=st; lR*=st; rootY=act==7||act==8?0.:max(legY(lL),legY(lR))-.85;
      int hat=var&3,skin=(var>>3)&3,br=(var>>5)&3; bool show=id==0||(id==1&&hat==0)||(id==2&&(hat==1||hat==3))||(id==3&&hat==2)||(id==4&&(var&4)!=0)||(id==5&&(act==6||act==10||act==12))||(id==9&&act==11)||(id==6&&(act==3||act==4))||(id==7&&act==9)||(id==8&&act==4);
      vec3 p=aPos,n=aNor,p2=aPos,n2=aNor; bone(b,p,n); if(aUV.w>0.){ int pa=b==0||b==6||b==8?10:(b==1||b==2||b==4?0:b-1); bone(pa,p2,n2); p=mix(p,p2,aUV.w); n=mix(n,n2,aUV.w); } if(!show) p=vec3(0,1,0);
      const vec3 SK[4]=vec3[4](vec3(.56,.34,.23),vec3(.45,.25,.15),vec3(.3,.16,.09),vec3(.13,.07,.045)); const vec3 BR[3]=vec3[3](vec3(.16,.12,.085),vec3(.3,.26,.2),vec3(.07,.075,.1));
      vC=aCol; vM=aMat; if(aMat>8.5&&aMat<9.5) vC=aCol*SK[skin]; else if(aMat>6.5&&aMat<7.5){ vC=iCol.rgb; vM=(var&128)!=0?11.:10.; if(k==1&&(var&256)!=0){ vC=vec3(.085,.052,.034); vM=10.; } } else if(k==2) vC=BR[min(br,2)]; else if(id==2){ const vec3 BN[4]=vec3[4](vec3(.21,.03,.025),vec3(.04,.055,.12),vec3(.25,.17,.05),vec3(.3,.27,.21)); vC=BN[((var>>3)+(var>>7))&3]; }
      mat3 R=ry(iRot.x)*rx(iRot.y)*rz(iRot.z); vO=aPos; vON=aNor; vUV=aUV; vP=iPos.xyz+R*(p*sc); vN=R*n; gl_Position=uVP*vec4(vP,1); }
#elif defined(INST)
    layout(location=5) in vec4 iPos; layout(location=6) in vec4 iRot; layout(location=7) in vec4 iCol;
    void main(){ vec3 p=aPos*iPos.w; p.z*=iRot.w; vec3 n=aNor; vO=aPos; vON=aNor; vUV=aUV; vM=aMat; vC=aCol;
      if(aMat>6.5&&aMat<14.5){ vC=iCol.rgb; vM=3.; } else if(aMat>4.5) vC*=iCol.rgb; if(iCol.a>1.5){ vC=iCol.rgb; vM=4.; } else if(iCol.a>.5){ vC*=iCol.rgb; mat3 r=rz(iRot.z); p=r*p; n=r*n; }
      if(aMat>1.5&&aMat<2.5){ float a=aUV.x*7.5-uTime*7.; vec3 o=vec3(aUV.z,0,aUV.w); p.x+=sin(a)*aUV.x*.55; p.y-=aUV.x*aUV.x*.5; mat3 r=ry(atan(uWind.x,uWind.y)-iRot.x); p=o+r*(p-o); n=r*normalize(vec3(1,0,-cos(a)*.7)); } // флаг порта летит по ветру
      mat3 R=ry(iRot.x)*rx(iRot.y); p=R*p; n=R*n; vP=iPos.xyz+p;
      if(aMat>4.5&&aMat<6.5){ float b=p.y*p.y*.0022*(1.+2.2*uStorm.x); vP.xz+=uWind*b*(1.+.5*sin(uTime*1.3+iRot.z+iPos.x*.05)); vP.y+=sin(uTime*3.1+iRot.z+aUV.y*4.)*aUV.y*aUV.y*.12*iPos.w; }
      vN=n; gl_Position=uVP*vec4(vP,1); }
#else
    uniform mat4 uModel; uniform float uSail,uBelly,uLuff,uBrace,uFlagA;
    void main(){ vec3 p=aPos,n=aNor; vC=aCol; vUV=aUV; vM=aMat;
      if(aMat>.5&&aMat<1.5){ float u=aUV.x,v=1.-aUV.y,t=uTime+aCol.g*.37,c=abs(u*2.-1.);
        float fr=smoothstep(0.,.35,v)*(1.-.88*pow(c,5.)*pow(v,5.))*(.55+.45*c*c+.35*v); // шкотовые углы закреплены, кромки свободны
        float a1=u*8.+v*4.5-t*5.1,a2=v*9.-u*5.-t*7.3+1.3,a3=v*19.+u*7.-t*13.; float A=(.05+.62*uLuff)*fr*uSail;
        float w=A*(.5*sin(a1)+.38*sin(a2)+.14*uLuff*sin(a3)),sx=A*(4.*cos(a1)-1.9*cos(a2)+uLuff*cos(a3))/7.,sy=-A*(2.25*cos(a1)+3.4*cos(a2)+2.6*uLuff*cos(a3))/5.;
        p.y+=aUV.w*(1.-uSail);
        if(aCol.b>.5){ float br=uBelly*(.93+.07*sin(t*1.1)+.05*sin(t*2.7+v*2.)); p.z+=w-aUV.z*(1.-br*mix(.2,1.,uSail)); if(n.z<0.) n=-n; n=normalize(n+vec3(-sx,-sy,0)*1.5); }
        else { p.x+=w*1.2*v+(uBelly-1.)*.6*v*sin(3.14*u); if(n.x<0.) n=-n; n=normalize(n+vec3(0,-sy,-sx)*1.5); } }
      if((aMat>.5&&aMat<1.5&&aCol.b>.5)||(aMat>12.5&&aMat<13.5)){ vec3 o=vec3(0,0,aMat>2.?aUV.z:aCol.g); mat3 r=ry(uBrace); p=o+r*(p-o); n=r*n; if(aMat>2.) vM=12.; }
      if(aMat>1.5&&aMat<2.5){ float a=aUV.x*7.5-uTime*8.5,b=aUV.x*13.+aUV.y*3.-uTime*13.; p.x+=(sin(a)+.3*sin(b))*aUV.x*aUV.z; p.y+=cos(a*.7)*aUV.x*aUV.z*.25-aUV.x*aUV.x*aUV.z*.6; n=normalize(vec3(1,0,-cos(a)*.8-.35*cos(b))); vec3 o=vec3(0,0,aCol.g); mat3 r=ry(uFlagA); p=o+r*(p-o); n=r*n; }
      vO=aPos; vON=aNor; vec4 q=uModel*vec4(p,1); vP=q.xyz; vN=mat3(uModel)*n; gl_Position=uVP*q; }
#endif`,
  solidFS: COMMON + `in vec3 vP,vN,vC,vO,vON; in vec4 vUV; flat in float vM; out vec4 o; uniform sampler2DArray uAlb,uNor;
#ifdef SHIP
    uniform mat4 uModel;
#endif
    uniform float uClip,uEmblem,uDamage; uniform vec3 uSailCol,uFlagCol,uStripe; uniform vec4 uHits[16],uHoles[24],uBlood[8]; uniform int uHitN,uHoleN,uBloodN;
    float seg(vec2 p,vec2 a,vec2 b){ p-=a;b-=a; return length(p-b*clamp(dot(p,b)/dot(b,b),0.,1.)); }
    float h11(float p){ return fract(sin(p*127.1)*43758.5453); }
    float emblem(vec2 p){ // 1 — череп и кости, 2 — крест, 3 — ромб торговцев
      if(uEmblem<1.5){ float d=length(p-vec2(0,.1))-.21; d=min(d,max(abs(p.x)-.115,abs(p.y+.12)-.09)); d=max(d,.062-length(vec2(abs(p.x)-.088,p.y-.09))); d=max(d,.028-length(p-vec2(0,-.02)));
        d=max(d,.011-abs(abs(p.x)-.04)-step(-.1,p.y)); float b=min(seg(p,vec2(-.32,-.36),vec2(.32,-.12)),seg(p,vec2(.32,-.36),vec2(-.32,-.12)))-.035; b=min(b,min(length(vec2(abs(p.x)-.33,p.y+.1)),length(vec2(abs(p.x)-.33,p.y+.37)))-.055); d=min(d,max(b,-(d-.03))); return 1.-smoothstep(-.006,.006,d); }
      if(uEmblem<2.5) return 1.-smoothstep(.085,.095,min(abs(p.x),abs(p.y)));
      return 1.-smoothstep(.27,.28,abs(p.x)+abs(p.y)); }
    vec4 wood(float L,float sc,vec3 n,out vec3 nn,out vec2 ra){ vec3 w=pow(abs(n),vec3(6)); w/=w.x+w.y+w.z; vec3 p=vO*sc;
      vec4 a=w.x*texture(uAlb,vec3(p.zy,L))+w.y*texture(uAlb,vec3(p.zx,L))+w.z*texture(uAlb,vec3(p.xy,L)),x=texture(uNor,vec3(p.zy,L)),y=texture(uNor,vec3(p.zx,L)),z=texture(uNor,vec3(p.xy,L)); vec2 X=x.xy*2.-1.,Y=y.xy*2.-1.,Z=z.xy*2.-1.;
      nn=normalize(w.x*vec3(n.x,X.y+n.y,X.x+n.z)+w.y*vec3(Y.y+n.x,n.y,Y.x+n.z)+w.z*vec3(Z.x+n.x,Z.y+n.y,n.z)); ra=w.x*x.zw+w.y*y.zw+w.z*z.zw; a.rgb*=a.rgb; return a; }
    void main(){ if(uClip>.5&&vP.y<-.1) discard; int m=int(vM+.5);
      vec3 V=normalize(uCam-vP),N=normalize(vN),alb=vC; float ff=dot(N,V)<0.?-1.:1.; N*=ff; float rough=.7,sp=.6,tr=0.,ao=1.; vec3 em=vec3(0);
      if(m==0||m==8||m==15||m==16){ vec3 n=normalize(vON)*ff,nn; vec2 ra; float L=m==16?2.:m==15?6.:m==8?7.:4.; vec4 t=wood(L,m==16?.16:m==15?.26:.3,n,nn,ra); rough=ra.x; ao=ra.y;
        alb=m==8?mix(t.rgb,uStripe*(.55+1.4*dot(t.rgb,vec3(.6))),t.a):t.rgb*vC;
#ifdef SHIP
        N=normalize(mat3(uModel)*nn); if(dot(N,V)<0.) N=normalize(N-V*dot(N,V)*1.02);
        if(m!=15){
          float st=texture(uNoise,vec2(vO.z*.42,vO.y*.035)).b,bl=texture(uNoise,vO.zy*.11+vO.x*.05).r; alb*=mix(1.,.6,smoothstep(.5,.75,st)*.8); alb=mix(alb,vec3(dot(alb,vec3(.5)))*vec3(1.1,1.08,1.),smoothstep(.55,.8,bl)*.35);
          float al=smoothstep(1.1,-.1,vO.y+(bl-.5)*2.2); alb=mix(alb,vec3(.035,.05,.022)*(.5+bl),al*.85); float bn=texture(uNoise,vO.zy*.55).g; alb=mix(alb,vec3(.34,.33,.28),smoothstep(.75,.95,bn)*smoothstep(.45,-.2,vO.y)*.6);
          float wet=smoothstep(1.5,.1,vP.y+(st-.5)); alb*=1.-.35*wet; rough=mix(rough,.28,wet*.8); sp=mix(.5,1.1,wet);
          // Пробоины: вышибленные доски, щепа по краям, копоть
          float hole=0.,edge=0.,soot=0.,pl=floor(vO.y*3.),nz=texture(uNoise,vO.zy*.35).b-.5;
          for(int i=0;i<uHitN;i++){ vec4 h=uHits[i]; vec3 d=vO-h.xyz; if(dot(d,d)>h.w*h.w*12.) continue; d.z+=(h11(pl+float(i)*7.)-.5)*h.w*1.3; d.y*=1.25; float l=length(d)/h.w+nz*.6; hole=max(hole,1.-smoothstep(.9,.96,l)); edge=max(edge,(1.-smoothstep(1.05,1.3,l))); soot=max(soot,1.-smoothstep(.9,2.6,l)); }
          alb*=1.-soot*.72; alb=mix(alb,vec3(.4,.27,.15)*(.6+.8*fract(vO.z*9.+pl*.3)),edge*.8); float rib=step(.8,fract(vO.z*1.1)); alb=mix(alb,vec3(.007,.005,.004)+rib*vec3(.035,.022,.013),hole); ao*=1.-.6*hole; sp*=1.-hole; if(edge>.01) N=normalize(N+(vec3(h11(floor(vO.z*14.)+pl),h11(pl*3.),h11(floor(vO.z*11.)))-.5)*edge*(1.-hole)*.9);
        } else {
          ao*=.5+.5*smoothstep(0.,.14,min(vUV.y,1.-vUV.y)); float g=texture(uNoise,vO.xz*.12).r; alb*=.75+.5*g; sp=.35;
          for(int i=0;i<uBloodN;i++){ vec4 h=uBlood[i]; vec2 d=vO.xz-h.xz; if(abs(vO.y-h.y)>1.2) continue; float l=length(d)/h.w+(texture(uNoise,vO.xz*.45+float(i)*.17).r-.5)*1.5+(texture(uNoise,vO.xz*1.7).b-.5)*.5; float k=1.-smoothstep(.72,.86,l); alb=mix(alb,vec3(.085,.004,.003),k*.92); rough=mix(rough,.2,k); sp=mix(sp,1.2,k); }
        }
#endif
      }
      else if(m==1){ vec2 u=vUV.xy; float n=texture(uNoise,u*.9+vO.y*.013).r,j=texture(uNoise,vO.xy*.23+vO.z*.2).b-.5,j2=texture(uNoise,vO.xy*.9).b-.5,sc=0.;
        for(int i=0;i<uHoleN;i++){ vec4 h=uHoles[i]; if(vC.b<.5||abs(vC.g-h.z)>.4) continue; vec2 d=vO.xy-h.xy; d.y*=.72; float l=length(d)/h.w+j*1.5+j2*.7; if(l<1.) discard; sc=max(sc,1.-smoothstep(1.,1.75,l)); }
        float ed=min(min(u.x,1.-u.x),u.y); if(uDamage>.45&&ed<(j+.42)*.16*(uDamage-.4)) discard;
        vec2 cu=vO.xy*.55; if(vC.b<.5) cu=vO.zy*.55; vec3 t=texture(uAlb,vec3(cu,5)).rgb; vec4 cn=texture(uNor,vec3(cu,5)); alb=uSailCol*t*t; N=normalize(N+vec3(cn.x-.5,cn.y-.5,0)*.5);
        float pn=vC.b>.5?9.:6.,fx=fract(u.x*pn),sm=min(fx,1.-fx); alb*=(.9+.13*h11(floor(u.x*pn)+vC.g))*(.72+.28*smoothstep(.0,.045,sm)); N=normalize(N+vec3((fx-.5)*.16,0,0)); // полотнища и швы
        if(vC.b>.5) for(int i=0;i<2;i++){ float y=u.y-(.8-.14*float(i)); alb*=1.-.25*(1.-smoothstep(.008,.012,abs(y))); float q=fract(u.x*18.)-.5; if(abs(q)<.045&&y<0.&&y>-.055) alb*=.35; } // риф-банты и риф-штерты
        alb*=mix(1.,.62,smoothstep(.5,.78,n))*mix(1.,.8,smoothstep(.25,.0,u.y)); alb*=.45+.55*smoothstep(.0,.012,ed);
        if(vC.r>1.5&&uEmblem>1.5) alb=mix(alb,uFlagCol*(.75+.4*t.r)*mix(1.,.75,smoothstep(.45,.7,n)),emblem((u-vec2(.5,.52))*vec2(1.5,1.1))*.92);
        alb=mix(alb,vec3(.03,.02,.014),sc*.85); tr=.8; sp=.1; rough=.95; }
      else if(m==2){ float w=texture(uAlb,vec3(vUV.xy*1.6,5)).r; alb=uFlagCol; vec2 u=(vUV.xy-.5)*vec2(1.5,1.); alb=mix(alb,vec3(.72),emblem(u))*(.5+.6*w); if(vUV.x>.93+.07*texture(uNoise,vec2(vUV.y*.7,.3)).r*1.2) discard; tr=.5; sp=.1; }
      else if(m==4){ em=vC*2.4/uExpo; }
      else if(m==5){ float e=abs(vUV.x-.5)*2.; if(e>(.45+.55*abs(sin(vUV.y*34.)))*(1.05-.6*vUV.y*vUV.y)) discard; tr=.8; sp=.45; rough=.5; ao=.45+.55*vUV.y; }
      else if(m==9){ float n=texture(uNoise,vO.xy*3.1+vO.z).b; alb*=.8+.4*n; tr=.14; rough=.5; sp=.55; }
      else if(m==10||m==11){ vec2 q=vO.xy*vec2(2.4,1.3)+vO.z*1.7; float a=texture(uNoise,q).b,b=texture(uNoise,q+vec2(.012,0)).b,c=texture(uNoise,q+vec2(0,.012)).b; N=normalize(N+vec3(a-b,a-c,0)*2.6); alb*=.62+.76*a; if(m==11) alb=mix(alb,vec3(.55,.52,.46),step(.5,fract(vO.y*13.))*.85); rough=.9; sp=.25; tr=.1; }
      else if(m==12){ float g=texture(uNoise,vec2(vUV.x*1.5+vO.z*.1,(vO.y+vO.x+vO.z)*.05)).b,f=texture(uNoise,vec2(vUV.x*6.,(vO.y+vO.x)*.12)).a; alb*=.25+.95*g+.5*f; float hp=step(.93,fract(vO.y*.55))*step(abs(vON.y),.5); alb=mix(alb,vec3(.05,.04,.03),hp*.8); rough=.6; sp=.5; }
      vec3 c=em; if(m!=4) c=shade(alb,N,V,rough,sp,sunSh(vP+N*.06),ao,tr);
      o=vec4(aerial(c,vP),1); }`,
  depthFS: `void main(){}`,

  // ───────────── Вода ─────────────
  waterVS: COMMON + GERST + `layout(location=0) in vec2 aRing; uniform mat4 uVP; out vec3 vP; out vec2 vQ;
    void main(){ vec2 q=uCam.xz+aRing; float sp=length(aRing)*.0246,h=textureLod(uHeight,wuv(q),0.).r; vec3 d=gerst(q,shoal(h),sp,uTime); vQ=q; vP=vec3(q.x,0,q.y)+d; gl_Position=uVP*vec4(vP,1); }`,
  waterFS: COMMON + GERST + `in vec3 vP; in vec2 vQ; out vec4 o; uniform mat4 uVP; uniform sampler2D uRefl,uScene,uRipple,uFoam; uniform vec2 uRes,uFoamC; uniform vec3 uRight,uFwd;
    // Разметка залпа: uAimS — корабль (xz), борт (направление); uAimT — центр зоны (xz), полуоси; uAimC — цвет, сила; uAimK — дальность, режим прицеливания, борт готов стрелять
    uniform vec4 uAimS,uAimT,uAimC,uAimK; uniform vec4 uFires[6]; uniform int uFireN; // пятна огня: центр, радиус, сила
    float ln(float d,float w){ float f=fwidth(d)*1.2+w; return 1.-smoothstep(f*.45,f,abs(d)); }
    vec3 aimMarks(vec3 c,float dist){
      vec2 p=vP.xz-uAimS.xy,sd=uAimS.zw,t=uAimT.xy-uAimS.xy; float r=length(p),R=uAimK.x; if(r>R+45.) return c;
      float w=.12+dist*.0016,cs=dot(p,sd)/max(r,1.),in1=smoothstep(.72,.727,cs),m=0.;
      // Сектор борта: дуги через 100 м, граница предельной дальности, края сектора
      float arcs=max(ln(r-100.,w),ln(r-200.,w)*step(200.,R))*.5+ln(r-R,w*1.7); arcs*=in1; float edge=ln((cs-.7235)*r,w)*step(25.,r)*step(r,R)*.45; m=max(arcs,edge)*uAimK.y;
      if(uAimK.z>.5){ float L=length(t); vec2 d=t/L,q=vec2(dot(p,d),dot(p,vec2(-d.y,d.x)));
        // Линия полёта: бегущий пунктир от борта к зоне падения
        float al=smoothstep(12.,20.,q.x)*step(q.x,L-uAimT.z),da=smoothstep(.42,.5,abs(fract(q.x/9.-uTime*.9)-.5)*2.); m=max(m,ln(q.y,w*1.3)*al*da*.8);
        // Зона падения ядер
        vec2 z=(q-vec2(L,0))/uAimT.zw; float l=length(z),k=(l-1.)*min(uAimT.z,uAimT.w); m=max(m,max(ln(k,w*1.7),(1.-smoothstep(.97,1.,l))*(.13+.06*sin(l*9.-uTime*4.)))); m=max(m,(1.-smoothstep(.1,.16,l))*.8); }
      m=clamp(m*uAimC.a,0.,1.); return mix(c,uAimC.rgb/uExpo,m*.85); }
    void main(){ vec3 V=uCam-vP; float dist=length(V); V/=dist;
      float hT=texture(uHeight,wuv(vP.xz)).r,depth=max(vP.y-hT,0.),fp=sqrt(length(dFdx(vQ))*length(dFdy(vQ)));
      vec4 g=gerstN(vQ,shoal(hT),fp,uTime); vec3 N=g.xyz; float t=uTime; vec2 q=vQ;
      mat2 R1=mat2(.8,.6,-.6,.8),R2=mat2(.28,-.96,.96,.28);
      vec2 s=texture(uRipple,q/47.-uWind*t*.022).xy*.065+(texture(uRipple,R1*q/17.+vec2(0,-t*.055)).xy*R1)*.075+(texture(uRipple,R2*q/5.3+vec2(t*.05,-t*.09)).xy*R2)*.06*exp(-dist*.006);
      s*=mix(.45,1.,shoal(hT)); N=normalize(vec3(N.x-s.x,N.y,N.z-s.y)); float nv=dot(N,V); if(nv<.02){ N=normalize(N+V*(.02-nv+.001)); nv=.02; }
      float rough=mix(.07,.3,1.-exp(-dist/650.)),sig=rough*.45;
      // Отражение Френеля (Шлик, со средней поправкой на шероховатость поверхности)
      float fr=.02+.98*pow(1.-nv,5.*exp(-2.69*sig))/(1.+22.7*pow(sig,1.5));
      vec2 dis=vec2(dot(N.xz,normalize(uRight.xz)),dot(N.xz,normalize(uFwd.xz)));
      vec4 cp=uVP*vec4(vP.x,vP.y*.15,vP.z,1); vec2 ruv=cp.xy/cp.w*.5+.5+dis*vec2(.09,-.12)*mix(1.,.35,smoothstep(50.,500.,dist));
      vec3 R=reflect(-V,N); R.y=abs(R.y)+.004; vec4 rt=texture(uRefl,clamp(ruv,.002,.998)); vec3 refl=skyFull(normalize(R),0.)*(1.-rt.a)+rt.rgb;
      float sh=sunSh(vP+vec3(0,.3,0));
      // Преломление: сцена под водой гаснет по закону Бугера — Бера
      vec2 suv=gl_FragCoord.xy/uRes; float path=min(depth*(1.+.6/max(nv,.25)),60.);
      vec3 bed=texture(uScene,clamp(suv+dis*.05*clamp(depth*.4,0.,1.),.001,.999)).rgb;
      vec3 light=uSunCol*(.25+.75*max(uSun.y,0.))*mix(.35,1.,sh)/PI+ambient(vec3(0,1,0));
      vec3 deep=vec3(.006,.052,.078),shal=vec3(.02,.2,.2),body=mix(shal,deep,1.-exp(-depth*.13))*light;
      vec3 refr=mix(body,bed,exp(-path*vec3(.42,.12,.1)));
      float crest=clamp(vP.y*.32+.28,0.,1.); refr+=uSunCol*sh*vec3(.012,.1,.085)*crest*crest*pow(max(dot(-V,normalize(vec3(uSun.x,uSun.y*.3,uSun.z))),0.),3.)*(1.-fr)*.9;
      vec3 c=mix(refr,refl,fr);
      vec3 H=normalize(V+uSun); float a=rough*rough,a2=a*a+.0002,nh=max(dot(N,H),0.),D=a2/(PI*pow(nh*nh*(a2-1.)+1.,2.)),fs=.02+.98*pow(1.-max(dot(V,H),0.),5.);
      c+=uSunCol*sh*min(D*fs*.25*max(dot(N,uSun),0.)/max(nv,.12),14.);
      // Пена: гребни (якобиан), прибой, кильватерный след
      vec2 fuv=(vP.xz-uFoamC)/512.+.5; vec2 fm=all(lessThan(abs(fuv-.5),vec2(.49)))?texture(uFoam,fuv).rg:vec2(0); float wk=fm.r; c=mix(c,vec3(.13,.006,.004)*light,clamp(fm.g*1.1,0.,.8));
      float ft=texture(uNoise,q/19.+t*.006).g*.6+texture(uNoise,q/7.3-t*.011).g*.55,big=texture(uNoise,q/130.).r;
      float jf=smoothstep(.83-.1*uStorm.x,.62-.2*uStorm.x,g.w+(big-.5)*.18)*.75;
      float sw=sin(depth*2.4+t*1.25+big*9.)*.5+.5,shf=smoothstep(2.6,.0,depth)*(.25+.75*sw)+smoothstep(.55,.0,depth);
      float cov=clamp(jf+shf+wk,0.,1.),foam=smoothstep(1.-cov,1.-cov+.45,ft+cov*.25)*smoothstep(0.,.12,cov);
      foam*=mix(1.,.55,smoothstep(100.,900.,dist)); vec3 fN=normalize(mix(N,vec3(0,1,0),.4));
      c=mix(c,vec3(.78,.84,.86)*(uSunCol*sh*max(dot(fN,uSun),0.)/PI+ambient(fN)),clamp(foam,0.,.93));
      for(int i=0;i<uFireN;i++){ vec4 f=uFires[i]; vec2 e=vP.xz-f.xy; float d=length(e)/f.z; if(d>5.) continue; float n1=texture(uNoise,vP.xz/13.+vec2(0,t*.035)).g,n2=texture(uNoise,vP.xz/5.1-vec2(t*.06,t*.09)).b,fl=.8+.2*sin(t*11.+float(i)*2.)*sin(t*7.3);
        float core=smoothstep(1.05,.45,d+(n1-.5)*.9)*f.w,tongue=smoothstep(.42,.72,n2*.75+n1*.35); c=mix(c,c*.25,core*.7); c+=mix(vec3(1.,.16,.02),vec3(1.,.55,.13),tongue)*(.2+1.5*tongue*tongue)*core*fl/uExpo; // плёнка горящего масла
        float gl=pow(max(0.,1.-d*.2),3.); c+=vec3(1.,.3,.06)*gl*(.05+.5*fr)*(1.-core)*f.w*fl/uExpo; }
      c=mix(bed,c,smoothstep(0.,.22,depth)); c=aerial(c,vP); if(uAimC.a>.01) c=aimMarks(c,dist);
      o=vec4(c,1); }`,
  foamUpd: `in vec2 vUV; out vec4 o; uniform sampler2D uPrev; uniform vec2 uShift; uniform float uDt; void main(){ vec2 u=vUV+uShift,e=vec2(1./1024.,0); if(any(greaterThan(abs(u-.5),vec2(.5)))){o=vec4(0);return;}
      vec2 c=texture(uPrev,u).rg,b=(texture(uPrev,u+e).rg+texture(uPrev,u-e).rg+texture(uPrev,u+e.yx).rg+texture(uPrev,u-e.yx).rg)*.25; c=mix(c,b,min(uDt*2.5,.4)); o=vec4(max(vec2(0),c*exp(-uDt*.11)-uDt*.012),0,1); }`,
  foamVS: `layout(location=0) in vec2 aQ; layout(location=1) in vec4 iA; layout(location=2) in vec4 iB; out vec2 vQ; flat out vec2 vI; uniform vec2 uFoamC;
    void main(){ vec2 p=aQ*iA.zw; float c=cos(iB.x),s=sin(iB.x); p=vec2(c*p.x+s*p.y,-s*p.x+c*p.y)+iA.xy; vQ=aQ; vI=iB.yz; gl_Position=vec4((p-uFoamC)/256.,0,1); }`,
  foamFS: `in vec2 vQ; flat in vec2 vI; out vec4 o; void main(){ float r;
      if(vI.y<.5){ float w=.62*(1.-pow(max(vQ.y,0.),3.)),x=abs(vQ.x); r=smoothstep(.34,.0,abs(x-w))*smoothstep(1.,.75,abs(vQ.y))+smoothstep(.6,.1,x)*smoothstep(-.55,-.9,vQ.y)*smoothstep(-1.,-.9,vQ.y); }
      else { float d=length(vQ); r=smoothstep(1.,.55,d)*(.4+.6*smoothstep(.2,.7,d)); }
      r=clamp(r,0.,1.)*vI.x; o=vI.y>1.5?vec4(0,r,0,1):vec4(r,0,0,1); }`,

  // ───────────── GPU-частицы: симуляция целиком в вершинном шейдере через transform feedback ─────────────
  partUpdVS: COMMON + GERST + `layout(location=0) in vec4 aP; layout(location=1) in vec4 aV; layout(location=2) in vec4 aD; out vec4 oP,oV,oD; uniform float uDt;
    void main(){ oP=aP; oV=aV; oD=aD; if(aP.w<=0.) return; int ty=int(aD.x+.5); vec3 v=aV.xyz,p=aP.xyz; oP.w=aP.w-uDt; float s=aD.z*6.28;
      vec3 wind=vec3(uWind.x,0,uWind.y)*(3.2+6.*uStorm.x); float age=1.-aP.w/aV.w;
      vec3 turb=vec3(sin(p.y*.31+uTime*.9+s)+sin(p.z*.17-uTime*.6),sin(p.x*.27+uTime*.7+s),cos(p.y*.29-uTime*.8+s)+sin(p.x*.19+uTime*.5));
      if(ty==0){ v=mix(wind+vec3(0,.5,0)+turb*.8,v,exp(-uDt*2.6)); }                 // пороховой дым
      else if(ty==6){ v=mix(wind*1.1+vec3(0,3.2,0)+turb*1.1,v,exp(-uDt*1.3)); }        // дым пожара
      else if(ty==1||ty==11){ v=mix(wind*.4+vec3(0,2.6,0)+turb*.6,v,exp(-uDt*4.)); }            // огонь
      else if(ty==2||ty==7){ v.y-=9.8*uDt; v*=exp(-uDt*.35); }                                // капли
      else if(ty==3){ v.y-=6.*uDt; v=mix(turb*2.,v,exp(-uDt*.9)); }                    // искры
      else if(ty==4){ v.y-=9.8*uDt; v*=exp(-uDt*.25); }                                // щепки
      else if(ty==10){ v.y-=9.8*uDt; v*=exp(-uDt*.1); v.xz+=wind.xz*uDt*.12; }           // столб воды от взрыва
      else if(ty==9){}                                                                 // дождь падает по прямой
      else { v=mix(wind*.6,v,exp(-uDt*2.4)); v.y-=1.2*uDt; }                           // водяная пыль
      p+=v*uDt;
      if(ty==2||ty==3||ty==4||ty==7||ty==9){ float h=textureLod(uHeight,wuv(p.xz),0.).r,w=gerst(p.xz,shoal(h),0.,uTime).y;
        if(p.y<max(w,h)-.05){ if(ty==4&&aP.w>0.){ p.y=max(w,h); v*=.2; } else oP.w=0.; } }
      if(ty==10&&v.y<0.&&p.y<gerst(p.xz,.5,0.,uTime).y-1.) oP.w=0.;
      oP.xyz=p; oV.xyz=v; }`,
  partVS: COMMON + `layout(location=0) in vec4 aP; layout(location=1) in vec4 aV; layout(location=2) in vec4 aD; uniform mat4 uVP; uniform vec3 uRight,uUp; out vec2 vQ; out vec4 vC; flat out vec2 vT;
    void main(){ if(aP.w<=0.){ gl_Position=vec4(2,2,2,1); vQ=vec2(0); vC=vec4(0); vT=vec2(0); return; }
      vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; float age=1.-aP.w/aV.w,s=aD.y; int ty=int(aD.x+.5); vec3 r=uRight,u=uUp,c; float a=1.,e=0.;
      vec3 L=ambient(vec3(0,1,0)); float mu=max(dot(normalize(aP.xyz-uCam),uSun),0.); vec3 S=uSunCol/PI*(.55+1.3*pow(mu,6.))*mix(.25,1.,terrSh(aP.xyz));
      if(ty==0){ s*=.45+2.6*pow(age,.45); a=.62*pow(1.-age,1.6)*smoothstep(0.,.04,age); c=vec3(.8,.78,.74)*(S+L); e=1.; }
      else if(ty==6){ s*=.5+3.*age; a=.5*pow(1.-age,1.3)*smoothstep(0.,.1,age); c=vec3(.07,.065,.06)*(S+L); e=1.; }
      else if(ty==1){ s*=.7+1.1*age; a=pow(1.-age,1.2); c=mix(vec3(1.,.75,.35),vec3(1.,.2,.03),age)*(9.*(1.-age)+.5)/uExpo; e=2.; }
      else if(ty==11){ s*=(.55+.6*age)*(1.-.45*age*age); a=.8*pow(1.-age,1.1)*smoothstep(0.,.08,age); c=mix(vec3(1.,.62,.2),vec3(1.,.13,.015),smoothstep(.05,.7,age))*(2.6*(1.-age)+.35)/uExpo; e=2.; q.y*=1.5; }
      else if(ty==2){ a=.75*smoothstep(1.,.6,age); c=vec3(.8,.9,.95)*(S+L); vec3 v=aV.xyz; float l=length(v); u=normalize(v+1e-4); r=normalize(cross(u,uCam-aP.xyz)); q.y*=1.+l*.13; }
      else if(ty==7){ a=.95*smoothstep(1.,.7,age); c=vec3(.2,.008,.005)*(S+L); vec3 v=aV.xyz; float l=length(v); u=normalize(v+1e-4); r=normalize(cross(u,uCam-aP.xyz)); q.y*=1.+l*.16; }
      else if(ty==8){ s*=.6+1.7*age; a=.6*pow(1.-age,1.4)*smoothstep(0.,.05,age); c=vec3(.24,.012,.008)*(S+L); e=1.; }
      else if(ty==10){ s*=.6+1.5*age; a=.85*pow(1.-age,.9)*smoothstep(0.,.025,age); c=vec3(.84,.92,.96)*(S+L); e=1.; }
      else if(ty==9){ a=.5*smoothstep(2.,7.,length(aP.xyz-uCam)); c=vec3(.8,.87,.92)*(S+L); u=normalize(aV.xyz+1e-4); r=normalize(cross(u,uCam-aP.xyz)); s=1.; q*=vec2(.014,.75); }
      else if(ty==3){ a=1.-age*age; c=vec3(1.,.5,.12)*8./uExpo; vec3 v=aV.xyz; u=normalize(v+1e-4); r=normalize(cross(u,uCam-aP.xyz)); q.y*=1.+length(v)*.2; e=2.; }
      else if(ty==4){ float k=aD.z*50.+age*18.*(aD.z-.5); r=vec3(cos(k),0,sin(k)); u=normalize(vec3(sin(k*1.3),cos(k*.7),.3))*.28; a=smoothstep(1.,.85,age); c=vec3(.26,.15,.07)*(S+L); e=3.; }
      else { s*=.6+1.9*age; a=.34*pow(1.-age,1.5)*smoothstep(0.,.08,age); c=vec3(.86,.93,.96)*(S+L); e=1.; }
      if(e>.5&&e<2.5&&ty!=3&&ty!=11){ float k=aD.z*6.28+age*(aD.z-.5)*3.; q=mat2(cos(k),sin(k),-sin(k),cos(k))*q; }
      vec3 p=aP.xyz+(r*q.x+u*q.y)*s; vQ=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vC=vec4(e>1.5&&e<2.5?c:aerial(c,aP.xyz),a); vT=vec2(e,aD.z); gl_Position=uVP*vec4(p,1); }`,
  partFS: `uniform sampler2D uNoise; in vec2 vQ; in vec4 vC; flat in vec2 vT; out vec4 o; void main(){ float d=length(vQ),a;
      if(vT.x>2.5) a=1.; else if(vT.x<.5) a=smoothstep(1.,.2,d); else { float n=texture(uNoise,vQ*.13+vT.y*7.1).b; a=smoothstep(1.,.15,d+(n-.5)*1.1); }
      a*=vC.a; vec3 c=vC.rgb; if(vT.x>.5&&vT.x<1.5) c*=.8+.32*vQ.y*0.+.25*(1.-d); if(a<.003) discard;
      o=vec4(c*a,vT.x>1.5&&vT.x<2.5?a*.25:a); }`,

  // ───────────── Пост-обработка ─────────────
  down: `in vec2 vUV; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; uniform float uFirst,uExpo; vec3 s(vec2 d){ vec3 c=min(textureLod(uTex,vUV+d*uPx,0.).rgb,vec3(400.)); if(uFirst>.5){ c*=uExpo; float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.9,2.2,l)/(1.+l*.12); } return c; }
    void main(){ o=vec4((s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.25,1); }`,
  up: `in vec2 vUV; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; void main(){ vec3 c=vec3(0); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++) c+=textureLod(uTex,vUV+vec2(x,y)*uPx,0.).rgb*float((2-abs(x))*(2-abs(y))); o=vec4(c/16.,1); }`,
  post: `in vec2 vUV; out vec4 o; uniform sampler2D uTex,uBloom; uniform float uExpo,uHurt,uTime;
    vec3 aces(vec3 x){ x=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x,0.,1.); }
    void main(){ vec3 c=texture(uTex,vUV).rgb*uExpo+texture(uBloom,vUV).rgb*.11; vec2 q=vUV-.5; c*=1.-dot(q,q)*.55; c=aces(c*1.35); c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.1);
      c=pow(clamp(c,0.,1.),vec3(1./2.2)); c=mix(c,vec3(.55,.03,.01),uHurt*smoothstep(.1,.6,dot(q,q)*1.6)); float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453); o=vec4(c+(n-.5)/255.,1); }`,
};
