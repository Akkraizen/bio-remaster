import * as THREE from "three";
import { $, calm, isDark, labels, root, state, store, temple, view, wait } from "./dom.js";
import { HALLS } from "./halls.js";
import { play } from "./sound.js";

export function buildStage(show, open) {
  THREE.ColorManagement.enabled = false;
  const DEEP = i => -[0, 2.2, 4.8, 7.4, 10.4][i], TURN = [1.1, 1, .75, .62, .58], WALL = [4.2, 4.2, 4.2, 4, 3.6], GROW = [.92, .92, 1, 1.04, 1.06], REST = .13, END = 9, SIDE = i => i % 2 ? 1 : -1;
  const renderer = new THREE.WebGLRenderer({ canvas: view, antialias: false, alpha: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.autoClear = false;
  let quality = 2;
  const camera = new THREE.PerspectiveCamera(46, 1, .05, 120);
  const back = new THREE.Scene(), scene = new THREE.Scene(), glass = new THREE.Scene();
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadGeo = new THREE.PlaneGeometry(2, 2);
  const target2 = (samples = 0, type = THREE.UnsignedByteType) => new THREE.WebGLRenderTarget(4, 4, { samples, type, depthBuffer: true, resolveDepthBuffer: false });
  const rtBack = target2(), rtLens = target2(0, THREE.HalfFloatType), rtMain = target2(4), rtFog = target2(), rtGate = target2(4);

  const NOISE = `float hash(vec2 q){ vec3 p=fract(vec3(q.xyx)*.1031); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
    uniform sampler2D grit; float noise(vec2 q){ vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f); return texture2D(grit,(i+f+.5)/256.).r; }
    float fbm(vec2 q){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*noise(q); q=mat2(1.6,1.2,-1.2,1.6)*q+7.3; a*=.5; } return s; }
    vec3 spectrum(float t){ return clamp(vec3(exp(-pow((t-.14)*4.6,2.))+.28*exp(-pow((t-.97)*9.,2.)),exp(-pow((t-.42)*4.8,2.)),exp(-pow((t-.76)*4.4,2.))),0.,1.); }`;
  const gritMap = new THREE.DataTexture(Uint8Array.from({ length: 65536 }, () => Math.random() * 256), 256, 256, THREE.RedFormat);
  gritMap.wrapS = gritMap.wrapT = THREE.RepeatWrapping; gritMap.minFilter = gritMap.magFilter = THREE.LinearFilter; gritMap.needsUpdate = true;
  const shared = { dark: { value: isDark() ? 1 : 0 }, grit: { value: gritMap }, time: { value: 0 }, res: { value: new THREE.Vector2(1, 1) }, aspect: { value: 1 } };
  const screenV = 'varying vec2 v; void main(){ v=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';

  const quiet = Array.from({ length: HALLS.length }, () => new THREE.Vector2(9, 9));
  const paper = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: screenV,
    uniforms: { ...shared, mist: { value: rtFog.texture }, gaze: { value: new THREE.Vector2() }, lid: { value: 1 }, pupil: { value: .36 }, seat: { value: new THREE.Vector4() }, glow: { value: new THREE.Color(0, 0, 0) }, lit: { value: HALLS.map(() => 1) }, tints: { value: HALLS.map(h => new THREE.Color(h.color)) }, shift: { value: new THREE.Vector2() }, zoom: { value: 1 }, focus: { value: new THREE.Vector2(.5, .5) }, drift: { value: 0 }, quiet: { value: quiet }, hush: { value: new THREE.Vector3() } },
    fragmentShader: `varying vec2 v; uniform sampler2D mist; uniform vec2 gaze,res; uniform vec4 seat; uniform vec3 hush; uniform float lid,pupil,time,lit[${HALLS.length}]; uniform vec3 glow,tints[${HALLS.length}]; uniform vec2 shift,focus,quiet[${HALLS.length}]; uniform float zoom,aspect,drift,dark; ${NOISE}
      float lower(float x){ return -.31*pow(max(0.,1.-x*x),.85)*(1.-.14*x); }
      float upper(float x){ float a=max(0.,1.-pow(abs(x),2.3)); return mix(lower(x)*.82,.31*pow(a,.74)*(1.-.10*x),lid); }
      const vec4 RAY[6]=vec4[6](vec4(0.,0.,1.,.233),vec4(.202,.202,.979,.423),vec4(.392,.369,.930,.221),vec4(.571,.482,.876,.373),vec4(.735,.582,.813,.183),vec4(.886,.651,.759,.256));
      void eye(vec2 e,float px,out float inkL,out float inkD,out vec3 hue,out vec4 rays,out float cast1){ rays=vec4(0.); cast1=0.;
        inkL=inkD=0.; hue=vec3(0.);
        float x=clamp(e.x,-1.,1.), U=upper(x), L=lower(x), body=1.-x*x, soft=px*1.6, grain=noise(e*vec2(70.,9.))*.6+noise(e*vec2(23.,40.))*.4;
        float inside=smoothstep(-soft,soft,U-e.y)*smoothstep(-soft,soft,e.y-L)*step(abs(e.x),1.);
        vec2 g=e-gaze-vec2(0.,-.05); float R=.335, rr=length(g)/R, w=soft/R; vec2 dir=g/max(length(g),1e-4);
        float iris=smoothstep(1.+w*2.,1.-w*2.,rr), hole=smoothstep(pupil+w*2.5,pupil-w*2.5,rr+(noise(dir*7.+3.)-.5)*.018);
        float fib=noise(dir*(26.+rr*1.6)+40.)*.5+noise(dir*(58.+rr*3.)+90.)*.32+noise(dir*(13.-rr*1.4)+20.)*.34;
        float band=smoothstep(pupil,pupil+.10,rr)*(1.-.55*smoothstep(pupil+.12,pupil+.34,rr))+.30*smoothstep(.55,.85,rr);
        float glowing=smoothstep(.36,.80,fib)*(.35+.95*band)*(1.-smoothstep(.80,1.,rr));
        float shade=smoothstep(.30,.0,U-e.y)*.55+smoothstep(.72,1.,abs(e.x-gaze.x*.4))*.35+.16*smoothstep(1.35,1.,rr);
        float vein=smoothstep(.60,.72,noise(vec2(e.x*5.+3.,e.y*26.+noise(e*9.)*4.)))*smoothstep(.45,.95,abs(e.x))*.22;
        inkL=inside*mix(shade*.55+vein,.985-.16*glowing,iris); inkD=inside*mix(.40*(1.-shade)-vein*.6+.02,.05+.30*glowing,iris);
        inkL=mix(inkL,1.,hole*inside); inkD=mix(inkD,.0,hole*inside);
        vec3 ring=spectrum(fract(.5+.5*dir.x*.92)*.86+.07+(fib-.5)*.2);
        hue=mix(ring,glow,min(1.,dot(glow,vec3(1.))))*glowing*iris*(1.-hole)*inside*1.05;
        for(int i=0;i<${HALLS.length};i++){ float k=float(i)-${((HALLS.length - 1) / 2).toFixed(1)}; vec2 c=g/R-vec2(k*.125+gaze.x*.25,.20-k*k*.012); c.x/=1.-abs(k)*.08;
          float slit=smoothstep(.036,.026,abs(c.x))*smoothstep(.105,.09,abs(c.y)); hue+=slit*inside*iris*mix(vec3(1.),tints[i],.55)*lit[i]*(1.1-.5*smoothstep(-.1,.1,c.y)); }
        float thick=(.012+.052*pow(max(body,0.),.6)*(1.+.35*x))*(.86+.28*grain), up=e.y-U;
        float line=smoothstep(-soft,soft,up+.004)*smoothstep(soft,-soft,up-thick)*step(abs(e.x),1.);
        float dn=L-e.y, rim=smoothstep(-soft,soft,dn+.003)*smoothstep(soft,-soft,dn-(.006+.016*body)*(.7+.5*grain))*step(abs(e.x),1.);
        float fold=e.y-(U*.94+.085*mix(1.,.45,1.-lid)+.03*x), crease=smoothstep(.012,.002,abs(fold)-.004*body)*smoothstep(1.,.55,abs(e.x))*(.45+.5*grain);
        float marks=max(max(line,rim),crease); marks*=smoothstep(1.3,1.2,abs(e.x));
        inkL=mix(inkL,1.,marks); inkD=mix(inkD,1.,marks); hue*=1.-max(line,rim);
        float side=e.x<0.?-1.:1., lit1=min(1.,dot(glow,vec3(1.)));
        for(int i=0;i<6;i++){ float k=float(i), odd=mod(k,2.); vec4 y=RAY[i]; float beat=1.+.07*sin(time*.9+k*2.1+side)+.12*lit1*(1.-odd);
          for(int j=0;j<2;j++){ float top=j==0?1.:-1.; float edge=j==0?mix(upper(side*y.x),.31*pow(max(0.,1.-pow(y.x,2.3)),.74)*(1.-.10*side*y.x),.55)+.055+.050*(1.-y.x*y.x):-lower(side*y.x)+.060;
            float len=y.w*(j==0?.62*mix(.55,1.,lid):.40)*1.60*beat, wide=(j==0?.084:.068)*(1.-.22*y.x); vec2 way=normalize(vec2(y.y,y.z)), o=vec2(i==0?e.x:abs(e.x),e.y*top)-vec2(y.x,edge); float al=dot(o,way), a=abs(o.x*way.y-o.y*way.x);
            float q=clamp(al/len,0.,1.), blur=soft+.011+.020*q, ray=smoothstep(blur,-blur,a-wide*(1.-q))*smoothstep(-.012,.030,al)*step(al,len)*(1.-smoothstep(.10,1.,q));
            cast1=max(cast1,smoothstep(-.030,.012,min(wide*(1.-clamp(al/len,0.,1.))-a,min(al,len-al))));
            float thread=noise(vec2((o.x*way.y-o.y*way.x)/(1.08-q)*130.+k*9.,al*6.+k)); if(ray>rays.a) rays=vec4(vec3(.74+.30*thread),ray); } }
      }
      void main(){ vec2 p=(v-focus)/zoom+focus, q=vec2(v.x*aspect,v.y);
        float light=1.-.30*smoothstep(.15,1.05,length((v-vec2(.40,.62))*vec2(min(aspect,1.5)*.72,1.)));
        light-=.05*(texture2D(mist,v).g-.5);
        vec3 sheet=vec3(.815,.797,.775)*light;
        float ink,inkD; vec3 hue; vec4 rays; float cast1; eye((p+shift-seat.xy)*vec2(aspect,1.)/seat.z,1./(res.y*seat.z),ink,inkD,hue,rays,cast1); float clear=1.; for(int i=0;i<${HALLS.length};i++) clear*=smoothstep(.034,.085,length((v-quiet[i])*vec2(aspect*.5,1.3))); float spare=clear*(1.-.90*hush.x*smoothstep(hush.z*1.9,hush.z*.8,abs(v.y-hush.y))*smoothstep(.62,.45,abs(v.x-.5)*min(aspect,1.8))); ink*=clear; inkD*=clear; hue*=clear; float beam=min(1.,rays.a*rays.r*spare*.90); ink=mix(ink,1.,beam); inkD=mix(inkD,1.,beam);
        vec3 col=mix(sheet,vec3(.022,.022,.026),ink);
        vec2 fog=texture2D(mist,v).rg; float m=smoothstep(.615,.675,fog.r), n=fog.r;
        for(int i=0;i<${HALLS.length};i++) m*=smoothstep(.07,.26,length((v-quiet[i])*vec2(aspect,1.)));
        m*=smoothstep(.075,.17,v.y);
        vec3 neg=mix(vec3(.030,.030,.035)+vec3(.105,.104,.110)*smoothstep(.62,1.,light)*(.6+.8*fog.g),sheet*.95,inkD);
        float d=smoothstep(0.,.25,dark*1.25-fog.g);
        vec3 last=mix(col,neg,abs(m*(1.-.25*d)-d))+hue; gl_FragColor=vec4(last,1.); }` });
  const mist = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: screenV, uniforms: { ...shared, drift: paper.uniforms.drift },
    fragmentShader: `varying vec2 v; uniform float aspect,drift; ${NOISE} void main(){ vec2 q=vec2(v.x*aspect,v.y), w=q*1.25+vec2(drift*.012,-drift*.007); w+=.75*vec2(fbm(w*1.3+drift*.01),fbm(w*1.3+19.)); gl_FragColor=vec4(fbm(w*1.15),fbm(q*1.7+drift*.01),0.,1.); }` });
  const mistScene = new THREE.Scene(), mistQuad = new THREE.Mesh(quadGeo, mist); mistQuad.frustumCulled = false; mistScene.add(mistQuad);
  const sheetQuad = new THREE.Mesh(quadGeo, paper); sheetQuad.frustumCulled = false; sheetQuad.renderOrder = -9; back.add(sheetQuad);

  const top = { gym: () => 2.95, chess: x => 2.2 + 1.7 * Math.pow(Math.max(0, 1 - Math.abs(x)), .62), core: x => 3.55 - .75 * Math.max(0, Math.abs(x) - .45) / .55, artists: x => 3.35 + .3 * Math.sqrt(Math.max(0, 1 - x * x)), music: x => { const t = Math.max(0, Math.min(1, (x + .62) / 1.3)); return 3.85 - 1.45 * t * t * (3 - 2 * t) } };
  const SIZE = { gym: 1.38, chess: 1.12, core: 1.12, artists: 1.12, music: 1.16 };
  function outline(id, grow = 0, Kind = THREE.Shape) {
    const s = new Kind(), w = SIZE[id] + grow, k = 60;
    s.moveTo(-w, -grow); s.lineTo(w, -grow);
    for (let i = 0; i <= k; i++) { const x = 1 - i / k * 2; s.lineTo(x * w, top[id](x) + grow) }
    s.closePath(); return s;
  }
  const objV = 'varying vec2 u; varying vec3 n,e,l; void main(){ u=uv; l=position; vec4 m=modelViewMatrix*vec4(position,1.); n=normalMatrix*normal; e=-m.xyz; gl_Position=projectionMatrix*m; }';
  const over = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor };
  const streakLens = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: objV,
    fragmentShader: 'varying vec2 u; void main(){ float a=smoothstep(0.,.5,u.x)*smoothstep(1.,.5,u.x)*smoothstep(0.,.25,u.y); gl_FragColor=vec4((u.x-.5)*5.*a,.5*a,0.,1.); }' });
  const frameMat = hue => new THREE.ShaderMaterial({ vertexShader: objV, uniforms: { ...shared, hue: { value: hue }, gain: { value: 1 } },
    fragmentShader: `varying vec3 n,e,l; uniform float hue,gain,dark; ${NOISE}
      void main(){ vec3 N=normalize(n),E=normalize(e); float f=pow(1.-abs(dot(N,E)),2.); float s=noise(l.xy*vec2(1.6,.9)+hue*30.); float streak=noise(vec2(l.x*60.,l.y*1.5));
        vec3 c=vec3(.016,.016,.02)+vec3(.05)*f*streak+dark*(vec3(.035)+vec3(.30)*f*(.4+streak)); c+=spectrum(clamp(hue+(s-.5)*.5+N.x*.05,0.,1.))*smoothstep(.5,.8,s)*(.10+f*.75)*gain; gl_FragColor=vec4(c,1.); }` });
  const insideMat = (hue, h) => new THREE.ShaderMaterial({ vertexShader: objV, uniforms: { ...shared, hue: { value: hue }, open: { value: 0 }, tall: { value: h }, tint: { value: new THREE.Color() } },
    fragmentShader: `varying vec3 l; uniform float hue,open,time,tall; uniform vec3 tint; ${NOISE}
      void main(){ vec2 p=l.xy-vec2(0.,-.15); float a=atan(p.x,p.y), r=length(p)/tall;
        float ray=noise(vec2(a*9.+time*.05,r*1.2))*.55+noise(vec2(a*34.-time*.04,r*1.6+3.))*.45;
        float fan=smoothstep(1.25,.0,abs(a)*1.25+r*.35);
        float t=clamp(hue+a*.42+(ray-.5)*.12,0.,1.);
        vec3 c=mix(spectrum(t),tint,.45)*fan*(.25+1.15*ray)*(1.15-r*.75);
        c+=vec3(1.,.985,.96)*exp(-r*r*16.)*1.1;
        gl_FragColor=vec4(vec3(.012,.012,.016)+c*(.35+.75*open),1.); }` });
  const pour = hue => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor, vertexShader: objV, uniforms: { ...shared, hue: { value: hue }, open: { value: 0 } },
    fragmentShader: `varying vec2 u; uniform float hue,open,time; ${NOISE}
      void main(){ float x=u.x, wide=smoothstep(0.,.16,x)*smoothstep(1.,.84,x); float s=noise(vec2(x*26.,u.y*1.2+time*.05))*.6+noise(vec2(x*80.,u.y*2.))*.4;
        gl_FragColor=vec4(spectrum(clamp(hue+(x-.5)*.62,0.,1.))*wide*pow(clamp(u.y,0.,1.),1.5)*(.35+s*.9)*open*.95,1.); }` });

  const HUE = { gym: .13, chess: .28, core: .46, artists: .74, music: .95 };
  const GLASS = `uniform float hue,k,thin,gain,dark,time,ap,wid,tall; uniform vec2 cen;
    vec4 glass(vec2 p,vec2 d,float g,float lip,float facing,float kk){ float near=exp(-max(g,0.)*3.6);
      float f=noise(d*(27.+g*1.5)+kk*7.+40.)*.55+noise(d*(64.+g*3.)+kk*3.+90.)*.45;
      vec2 q=mat2(.8,.6,-.6,.8)*p*.62+vec2(kk*3.1,kk*1.7)+time*.03; q+=1.1*vec2(noise(q*1.6+3.),noise(q*1.6+19.))+f*.10;
      float patchy=smoothstep(.48,.80,noise(q)*.75+noise(q*2.3+7.)*.25);
      float t=hue+(noise(p*.7+kk*2.3+60.)-.5)*.34+(f-.5)*.12;
      vec3 sheen=spectrum(clamp(t,0.,1.))*smoothstep(.22,.75,f)*(patchy*1.15+near*.34)*(.45+.75*near);
      float veil=thin*(.55+.7*f)*(.45+.55*facing);
      vec3 grey=vec3(.055,.056,.062)*f*thin*1.6+vec3(.10)*pow(1.-facing,3.)*(.4+f)+vec3(.05)*lip;
      grey+=dark*(vec3(.085,.086,.094)*f*(.25+thin)+vec3(.16)*pow(1.-facing,2.)*f+vec3(.34,.34,.36)*lip);
      grey+=spectrum(clamp(hue+d.x*.16,0.,1.))*lip*.35*gain;
      return vec4(sheen*gain*(.62+.2*dark)+grey,clamp(veil,0.,.8)*(1.-lip*.6)); }`;
  const lensOver = { transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
  const FACE = 'vec3 N=normalize(n),E=normalize(e); float facing=abs(dot(N,E));';
  const HEAD = `varying vec2 u; varying vec3 n,e,l; ${NOISE} ${GLASS}`;
  function build(base, k, thin, head, body, lensBody, vert) {
    const uniforms = { ...shared, ...base, k: { value: k }, thin: { value: thin }, gain: { value: 1 }, ap: { value: 0 } };
    return { uniforms, m: new THREE.ShaderMaterial({ ...over, vertexShader: vert, uniforms, fragmentShader: `${HEAD} ${head} void main(){ ${FACE} float g=u.x; ${body} gl_FragColor=c; }` }),
      lens: lensBody && new THREE.ShaderMaterial({ ...lensOver, vertexShader: vert, uniforms, fragmentShader: `${HEAD} ${head} void main(){ ${lensBody} }` }) };
  }
  const clip = (poly, nx, ny, c) => {
    const out = [];
    poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], da = nx * a[0] + ny * a[1] - c, db = nx * b[0] + ny * b[1] - c;
      if (da <= 0) out.push(a);
      if (da < 0 && db > 0 || da > 0 && db < 0) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) } });
    return out;
  };
  const box = (poly, x0, x1, y0, y1) => clip(clip(clip(clip(poly, -1, 0, -x0), 1, 0, x1), 0, -1, -y0), 0, 1, y1);
  function cellGeo(list) {
    const pos = [], mid = [], edge = [], dat = [];
    list.forEach(({ poly, data }) => {
      if (poly.length < 3) return;
      const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
      let near = 9; poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len > .02) near = Math.min(near, Math.abs((b[0] - a[0]) * (a[1] - cy) - (a[0] - cx) * (b[1] - a[1])) / len) });
      poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; [[cx, cy, near], [a[0], a[1], 0], [b[0], b[1], 0]].forEach(v => { pos.push(v[0], v[1], 0); mid.push(cx, cy); edge.push(v[2]); dat.push(...data) }) });
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('mid', new THREE.Float32BufferAttribute(mid, 2)); g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1)); g.setAttribute('dat', new THREE.Float32BufferAttribute(dat, 4)); return g;
  }
  const CRACK = {
    gym: { thin: [.12, .5, .7, .7, .8], step: .032,
      body: 'vec2 d=normalize(l.xy-hit+1e-4); float front=off>-.01?1.:.30; float lip=smoothstep(.017,.0,g)*front; vec4 c=glass(l.xy,d,length(l.xy-hit)*.45,lip,facing,k); c.rgb*=(.7+.7*u.y)*mix(.6,1.,front); c.rgb+=spectrum(hue)*smoothstep(.035,.0,g)*.16*gain; c.rgb+=spectrum(clamp(hue+.05,0.,1.))*exp(-length(l.xy-hit)*2.6)*.35*gain*front;',
      move: 'float a=clamp(ap*1.12-dat.x*.12,0.,1.)*3.; float f=min(1.,fract(a)*1.7); a=a>=3.?1.:(floor(a)+f*f*(3.-2.*f))/3.; vec2 o=mid-hit; float L=length(o); M=vec3(mid+o/max(L,.05)*a*(1.35-.28*L),.05+a*(.35+.7*dat.z)); M.y-=a*a*(.02+.16*dat.y); M.y=max(M.y,mix(M.y,-.25,a*.7)); A=normalize(vec3(dat.zw-.5,.12)); T=a*(.35+.45*dat.w)*(dat.z>.5?1.:-1.); P*=.985*(1.-.12*a); M.y+=alive*sin(time*.5+dat.w*6.)*.02*a;' },
    chess: { thin: [.18, .5], step: .05,
      body: 'vec2 d=normalize(l.xy-cen+1e-4); float lip=smoothstep(.018,.0,g); vec4 c=glass(l.xy,d,g*2.+.2,lip,facing,k); c.rgb*=mix(.28,1.6,u.y); c.rgb+=u.y*(vec3(.05,.045,.03)+dark*vec3(.13,.12,.09)); c.a*=mix(.4,1.5,u.y);',
      move: 'float a=clamp(ap*1.6-dat.x*.6,0.,1.),p=smoothstep(0.,.6,a),q=smoothstep(.55,1.,a); vec2 s=vec2(mid.x<0.?-1.:1.,mid.y<cen.y?-1.:1.); vec2 go=dat.z>.5?vec2(.62*q,1.24*p):vec2(1.24*p,.62*q); M=vec3(mid+s*go,.05+a*(.15+.7*dat.w)); T=3.14159*q*s.x; P*=.98*(1.-.16*a); M.y+=alive*sin(time*.6+dat.w*6.)*.03*a;' },
    core: { thin: [.16, .5], step: .06,
      body: 'vec2 d=vec2(u.y*3.+1.,l.y*.04+2.); float lip=smoothstep(.014,.0,g); vec4 c=glass(l.xy,d,.35,lip,facing,k); c.rgb*=.35+1.1*u.y; float trace=smoothstep(.010,.0,abs(g-.045))*step(.35,u.y); float run=smoothstep(.80,1.,fract((l.x+l.y)*.5-time*(.10+.2*u.y)+u.y*7.)); c.rgb+=spectrum(hue)*trace*(.22+1.2*run)*gain;',
      move: 'float a=clamp(ap*1.45-dat.x*.45,0.,1.); a=a*a*(3.-2.*a); a=floor(a*8.+.01)/8.; float s=mid.x<0.?-1.:1.; float j=step(.95,rnd(vec2(floor(time*7.),dat.w)))*.12*(dat.y-.5)*alive; M=vec3(mix(mid.x,s*(wid+.22+.78*dat.z),a)+j,mix(mid.y,cen.y+(mid.y-cen.y)*1.12,a),.05+floor(dat.w*4.)*.22*a); P*=.97;' },
    artists: { thin: [.14, .45], step: .05,
      body: 'vec2 d=vec2(l.x*.10+l.y*.02+3.,l.y*.55-l.x*.38); float lip=smoothstep(.022,.0,g+(noise(l.xy*26.)-.5)*.03); vec4 c=glass(l.xy,d,.25,lip,facing,k+u.y*5.); float paint=dot(c.rgb,vec3(.4,.4,.5)); vec3 own=spectrum(clamp(hue+(u.y-.62)*1.15,0.,1.)); float bristle=noise(vec2(l.x*3.+l.y*4.4,l.y*30.-l.x*21.)); c.rgb=mix(c.rgb,own*(paint*1.5+.20*smoothstep(.35,.8,bristle)*gain),.75);',
      move: 'float a=clamp(ap*1.3-dat.x*.3,0.,1.); a=a*a*(3.-2.*a); vec2 o=mid-cen; float L=length(o),w=a*(1.5-.45*L); o=mat2(cos(w),sin(w),-sin(w),cos(w))*o/max(L,.05)*(L+a*(1.4-.38*L+.4*dat.z)); M=vec3(cen+o,.05+a*(.15+.9*dat.w)); A=normalize(vec3(dat.zw-.5,.8)); T=w+a*(dat.y-.5)*1.6+alive*sin(time*.35+dat.w*9.)*.14*a; P*=.985*(1.-.15*a); M.y+=alive*sin(time*.55+dat.w*6.)*.05*a;' },
    music: { thin: [.16, .5], step: .05,
      body: 'vec2 d=vec2(l.x*.9+3.,l.y*.03); float lip=smoothstep(.014,.0,g); vec4 c=glass(l.xy,d,.3,lip,facing,k+u.y*3.); c.rgb*=.5+.9*u.y; c.rgb+=spectrum(hue)*smoothstep(.02,.0,abs(g-.05))*.25*gain;',
      move: 'float a=clamp(ap*1.4-dat.x*.4,0.,1.); a=a*a*(3.-2.*a); float s=mid.x<0.?-1.:1.,core=1.-abs(mid.x)/wid; M=vec3(mix(mid.x,s*(wid+.16+core*.95),a),mid.y,.05+a*(.1+.55*core)); M.y+=a*(sin(time*2.1*alive+core*7.+s)*.17+(dat.z-.5)*.22); M.x+=alive*sin(position.y*5.+dat.w*6.)*sin(time*(15.+dat.y*9.))*(.002+.010*a); T=a*s*(.45+.5*dat.w); P*=vec3(.95-.15*a,.985,1.);' }
  };
  const crackV = move => `attribute vec2 mid; attribute float edge; attribute vec4 dat; uniform float ap,time,wid,tall,off,alive; uniform vec2 cen,hit; varying vec2 u; varying vec3 n,e,l;
    float rnd(vec2 q){ return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453); }
    vec3 turn(vec3 v,vec3 a,float t){ return v*cos(t)+cross(a,v)*sin(t)+a*dot(a,v)*(1.-cos(t)); }
    void main(){ u=vec2(edge,dat.y); l=position; vec3 P=vec3(position.xy-mid,off),M=vec3(mid,0.),A=vec3(0.,1.,0.); float T=0.; ${move}
      float cap=tall-.38; if(M.y>cap&&M.y>mid.y) M.y=max(mid.y,cap)+(M.y-max(mid.y,cap))*.12;
      vec4 m=modelViewMatrix*vec4(M+turn(P,A,T),1.); n=normalMatrix*turn(vec3(0.,0.,1.),A,T); e=-m.xyz; gl_Position=projectionMatrix*m; }`;

  function crack(id, rim, w, tall, cy, hit, seed, wide = false) {
    let n = seed * 991 + 77; const rand = () => (n = (n * 16807) % 2147483647) / 2147483647, list = [], area = p => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1] }, 0)) / 2;
    const add = (poly, data) => { if (poly.length > 2 && area(poly) > .0015) list.push({ poly, data }) };
    const within = (poly, quad) => { const s = quad.reduce((t, a, i) => { const b = quad[(i + 1) % quad.length]; return t + a[0] * b[1] - b[0] * a[1] }, 0) > 0 ? 1 : -1; return quad.reduce((out, a, i) => { const b = quad[(i + 1) % quad.length], nx = (b[1] - a[1]) * s, ny = (a[0] - b[0]) * s; return Math.hypot(nx, ny) < 1e-6 ? out : clip(out, nx, ny, nx * a[0] + ny * a[1]) }, poly) };
    if (id === 'gym') {
      const rays = wide ? 13 : 8, angle = Array.from({ length: rays }, (_, i) => (i + .2 + rand() * .55) / rays * Math.PI * 2), ring = (wide ? [.26, .66, 1.15, 1.75] : [.30, .78, 1.42]).map(r => angle.map(() => r * (.82 + rand() * .36))); ring.push(angle.map(() => 4.5));
      const at = (r, i) => [hit[0] + Math.cos(angle[i]) * r, hit[1] + Math.sin(angle[i]) * r];
      for (let i = 0; i < rays; i++) { const j = (i + 1) % rays; ring.forEach((r, q) => add(within(rim, q ? [at(ring[q - 1][i], i), at(r[i], i), at(r[j], j), at(ring[q - 1][j], j)] : [hit, at(r[i], i), at(r[j], j)]), [q / 3, rand(), rand(), rand()])) }
    } else if (id === 'chess') {
      const cols = wide ? 12 : 6, size = w * 2 / cols, rows = Math.ceil(tall / size);
      for (let a = 0; a < cols; a++) for (let b = 0; b < rows; b++) {
        const x0 = -w + a * size, y0 = b * size, whole = box(rim, x0, x0 + size, y0, y0 + size), late = Math.min(1, Math.hypot(x0 + size / 2, y0 + size / 2 - cy) / 2), up = Math.abs(y0 + size / 2 - cy) > tall * .3 ? 1 : 0, tone = (a + b) % 2;
        if (rand() < .4) add(whole, [late, tone, up, rand()]);
        else { const t = Math.PI * (rand() < .5 ? .25 : .75) + (rand() - .5) * .5, nx = Math.cos(t), ny = Math.sin(t), c = nx * (x0 + size / 2) + ny * (y0 + size / 2); add(clip(whole, nx, ny, c), [late, tone, up, rand()]); add(clip(whole, -nx, -ny, -c), [late, tone, up, rand()]) }
      }
    } else if (id === 'core') {
      const split = (x0, x1, y0, y1, deep) => { const a = x1 - x0, b = y1 - y0; if (deep > 1 && (a * b < .10 || deep > 3 && a * b < .4 && rand() < .22) || a * b < .03) { add(box(rim, x0, x1, y0, y1), [rand(), rand(), rand(), rand()]); return } const t = [.25, .5, .5, .75][Math.floor(rand() * 4)]; if (a * 1.25 > b) { split(x0, x0 + a * t, y0, y1, deep + 1); split(x0 + a * t, x1, y0, y1, deep + 1) } else { split(x0, x1, y0, y0 + b * t, deep + 1); split(x0, x1, y0 + b * t, y1, deep + 1) } };
      split(-w - .02, w + .02, -.02, tall + .02, 0);
    } else if (id === 'artists') {
      const c = Math.cos(.62), s = Math.sin(.62), into = ([x, y]) => [(x * c + y * s) * .42, -x * s + y * c], out = ([x, y]) => [x / .42 * c - y * s, x / .42 * s + y * c], flat = rim.map(into), sites = [];
      for (let q = 0; q < (wide ? 6000 : 900) && sites.length < (wide ? 110 : 34); q++) { const p = into([(rand() * 2 - 1) * w, rand() * tall]); if (sites.every(o => Math.hypot(o[0] - p[0], o[1] - p[1]) > .20)) sites.push(p) }
      sites.forEach(a => { const o = out(a); add(sites.reduce((poly, b) => a === b ? poly : clip(poly, b[0] - a[0], b[1] - a[1], (b[0] ** 2 + b[1] ** 2 - a[0] ** 2 - a[1] ** 2) / 2), flat).map(out), [Math.min(1, Math.hypot(o[0], o[1] - cy) / 2), rand(), rand(), rand()]) });
    } else {
      const count = wide ? 30 : 15, line = Array.from({ length: count + 1 }, (_, i) => i === 0 ? [-w - .3, 0] : i === count ? [w + .3, 0] : [-w + (i + (rand() - .5) * .34) * 2 * w / count, (rand() - .5) * .045]);
      for (let i = 0; i < count; i++) {
        const [x0, s0] = line[i], [x1, s1] = line[i + 1], strip = clip(clip(rim, -1, s0, -x0 + s0 * cy), 1, -s1, x1 - s1 * cy), high = Math.max(...strip.map(p => p[1])), late = 1 - Math.abs((i + .5) / count * 2 - 1), tone = rand();
        const y = high * (.25 + rand() * .5), slope = (rand() - .5) * 1.6, c = y - slope * (x0 + x1) / 2;
        add(clip(strip, -slope, 1, c), [1 - late, tone, rand(), rand()]); add(clip(strip, slope, -1, -c), [1 - late, tone * .6 + .3, rand(), rand()]);
      }
    }
    return cellGeo(list);
  }
  const doors = HALLS.map((h, i) => {
    const g = new THREE.Group(), id = h.id, w = SIZE[id], hue = HUE[id], tall = Math.max(top[id](0), top[id](-1));
    g.position.set(SIDE(i) * 3.9, 0, DEEP(i)); g.scale.setScalar(GROW[i]); scene.add(g);
    const ring = outline(id, .17); ring.holes.push(outline(id, 0, THREE.Path));
    const frame = new THREE.Mesh(new THREE.ExtrudeGeometry(ring, { depth: .2, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 3, curveSegments: 30 }), frameMat(hue)); frame.position.z = -.24; g.add(frame);
    const inside = new THREE.Mesh(new THREE.ShapeGeometry(outline(id, .02), 30), insideMat(hue, tall)); inside.material.uniforms.tint.value.set(h.color); inside.position.z = -.12; g.add(inside);
    const leaves = [], rim = outline(id, .01).getPoints(30).map(v => [v.x, v.y]), cy = tall * .44;
    if (Math.hypot(rim[0][0] - rim.at(-1)[0], rim[0][1] - rim.at(-1)[1]) < 1e-4) rim.pop();
    const ring2 = []; rim.forEach((a, n) => { const b = rim[(n + 1) % rim.length], cuts = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .12)); for (let c = 0; c < cuts; c++) ring2.push([a[0] + (b[0] - a[0]) * c / cuts, a[1] + (b[1] - a[1]) * c / cuts]) });
    const point = [w * .12, tall * .54], geo = crack(id, ring2, w, tall, cy, point, i + 1), kind = CRACK[id], base = { hue: { value: hue }, cen: { value: new THREE.Vector2(0, cy) }, hit: { value: new THREE.Vector2(...point) }, wid: { value: w }, tall: { value: tall }, alive: { value: 1 } };
    kind.thin.forEach((thin, k) => {
      const { m: glassy, lens, uniforms } = build({ ...base, off: { value: -k * kind.step } }, i * 5 + k, thin, 'uniform vec2 hit; uniform float off;', kind.body, 'vec3 N=normalize(n); gl_FragColor=vec4(N.xy*.5+vec2((u.y-.5)*.10,0.)*exp(-u.x*6.),0.,1.);', crackV(kind.move)), m = new THREE.Mesh(geo, glassy);
      m.frustumCulled = false; g.add(m); m.renderOrder = (HALLS.length - i) * 10 + kind.thin.length - k; m.layers.enable(1); leaves.push({ m, lens, uniforms, k });
    });
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pour(hue)); fall.renderOrder = 1; fall.position.set(0, -.04, 1.75); fall.scale.set(w * 2.1, 3.7, 1); fall.rotation.x = -Math.PI / 2; g.add(fall);
    const bend = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), streakLens); bend.position.copy(fall.position); bend.scale.set(w * 1.3, 3.7, 1); bend.rotation.x = -Math.PI / 2; bend.layers.set(1); bend.userData.keep = true; g.add(bend);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(w * 2 + .5, tall + .4, .4), new THREE.MeshBasicMaterial()); hit.position.y = tall / 2; hit.visible = false; hit.userData.id = id; g.add(hit);
    const move = o => leaves.forEach(({ uniforms }) => { uniforms.ap.value = o; uniforms.alive.value = calm.matches ? 0 : 1 });
    return { ...h, g, tall, leaves, inside, frame, fall, bend, hit, move, o: 0, drawn: -1 };
  });

  const composite = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: screenV, uniforms: { ...shared, plate: { value: rtBack.texture }, lens: { value: rtLens.texture }, split: { value: 1 } },
    fragmentShader: `varying vec2 v; uniform sampler2D plate,lens; uniform float split,aspect; uniform vec2 res; ${NOISE}
      void main(){ vec2 o=texture2D(lens,v).rg; o=o/(1.+length(o)*.55); o.x/=aspect; float j=hash(gl_FragCoord.xy)-.5; vec3 c=vec3(0.),s=vec3(0.);
        for(int i=0;i<12;i++){ float t=(float(i)+.5+j)/12.; vec3 w=vec3(exp(-pow((t-.16)*4.4,2.)),exp(-pow((t-.5)*4.4,2.)),exp(-pow((t-.84)*4.4,2.)));
          vec2 q=v+o*(.045+(t-.5)*.085)+vec2((t-.5)*.0105*split/max(aspect,.8),0.); c+=texture2D(plate,clamp(q,.001,.999)).rgb*w; s+=w; }
        gl_FragColor=vec4(c/s,1.); }` });
  const plateQuad = new THREE.Mesh(quadGeo, composite); plateQuad.frustumCulled = false; plateQuad.renderOrder = -10; scene.add(plateQuad);

  const N = 150, dustPos = new Float32Array(N * 3), dustSize = new Float32Array(N), dustVel = Array.from({ length: N }, () => [(Math.random() - .5) * .07, .03 + Math.random() * .07]);
  for (let i = 0; i < N; i++) { dustPos.set([(Math.random() - .5) * 19, (Math.random() - .4) * 12, -2 + Math.random() * 6], i * 3); dustSize[i] = .5 + Math.random() ** 5 * 2.2 }
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3)); dustGeo.setAttribute('size', new THREE.BufferAttribute(dustSize, 1));
  const dustMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { ...shared, unit: { value: 1 } },
    vertexShader: 'attribute float size; uniform float unit,time; varying float a; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); a=.65+.35*sin(time*.9+position.x*9.); gl_PointSize=size*unit*3.4; gl_Position=projectionMatrix*m; }',
    fragmentShader: 'varying float a; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(1.25),smoothstep(1.,.25,d)*a); }' });
  const dust = new THREE.Points(dustGeo, dustMat); dust.frustumCulled = false; dust.renderOrder = 20; scene.add(dust);

  const blurMat = (fuzz, dark, kind) => new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { fade: { value: 1 }, dark: shared.dark }, vertexShader: 'varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 u; uniform float fade,dark; void main(){ float w=${kind ? '.62*(1.-pow(abs(u.y),2.4))' : '.60*sqrt(max(0.,1.-u.y*u.y))*(1.-.45*u.y)'}; float d=w-abs(u.x+.12*u.y*u.y); gl_FragColor=vec4(mix(vec3(.035,.035,.04),vec3(.012,.012,.015),dark),smoothstep(-${fuzz},${fuzz},d)*smoothstep(1.,.8,abs(u.y))*${dark}*fade); }` });
  const near = [
    { at: [1.14, 1.12], size: [.24, .62], turn: -.8, m: blurMat('.16', '.93', 1), par: .10 },
    { at: [.62, 1.2], size: [.16, .42], turn: .3, m: blurMat('.24', '.72', 1), par: .06 },
    { at: [1.07, -.12], size: [.28, .86], turn: .42, m: blurMat('.18', '.90', 0), par: .13 },
    { at: [-.72, .97], size: [.2, .8], turn: 1.32, m: blurMat('.42', '.42', 0), par: .05 }
  ].map(o => { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), o.m); mesh.renderOrder = 30; mesh.frustumCulled = false; camera.add(mesh); return { ...o, mesh } });
  scene.add(camera);

  const gate = { value: 1, from: 1, to: 1, start: 0, time: 1, cover: 1, active: false }, gateScene = new THREE.Scene(), gateCam = new THREE.PerspectiveCamera(40, 1, .05, 20), FAR = 3;
  const sheets = [], gateFade = { value: 1 }, gateHue = { value: .5 }, gateKind = { value: 0 }, gateGeo = {}, KIND = { gym: 0, chess: 1, core: 2, artists: 3, music: 4 };
  {
    const square = [[-2, 0], [2, 0], [2, 4], [-2, 4]];
    HALLS.forEach((h, i) => {
      const geo = crack(h.id, square, 2, 4, 2, [0, 2], i + 31, true), at = geo.attributes;
      for (let q = 0; q < at.position.count; q++) { at.position.setXY(q, at.position.getX(q) / 2, at.position.getY(q) / 2 - 1); at.mid.setXY(q, at.mid.getX(q) / 2, at.mid.getY(q) / 2 - 1); at.edge.setX(q, at.edge.getX(q) / 2) }
      gateGeo[h.id] = geo;
    });
    const vert = `attribute vec2 mid; attribute float edge; attribute vec4 dat; uniform float ap,time,off,kind; varying vec2 u; varying vec3 n,e,l; varying float fl,heat;
      vec3 turn(vec3 v,vec3 a,float t){ return v*cos(t)+cross(a,v)*sin(t)+a*dot(a,v)*(1.-cos(t)); }
      void main(){ u=vec2(edge,dat.y); l=position; float L=length(mid),t=max(ap-.16,0.)/.84,late=kind>3.5?abs(mid.x):min(1.,L/1.05); bool round=kind<.5||kind>2.5&&kind<3.5;
        float a=round?clamp(t*1.054-late*.55,0.,1.):clamp(t*1.35-late*.35,0.,1.); fl=a; float front=ap/.17*1.25-length(position.xy); heat=smoothstep(0.,.10,front)*(1.+1.6*smoothstep(.30,.0,front));
        float b=a*a*(1.6-.6*a); vec2 dir=mid/max(L,.02),s=vec2(mid.x<0.?-1.:1.,mid.y<0.?-1.:1.); vec3 M=vec3(mid,0.),A=vec3(0.,1.,0.); float T=0.;
        if(kind<.5){ M+=vec3(dir*b*(1.22-.25*L+.35*dat.z),b*(.16+.52*dat.y)); M.y-=b*b*.16; A=normalize(vec3(dat.zw-.5,.10)); T=b*(.9+1.6*dat.w)*(dat.z>.5?1.:-1.); }
        else if(kind<1.5){ float p=.24*smoothstep(0.,.34,a)+.76*smoothstep(.50,1.,a),q=smoothstep(.26,.58,a); vec2 go=abs(mid.x)*.62>abs(mid.y)?vec2(1.40*p,.17*q):vec2(.17*q,1.40*p); M+=vec3(s*go,a*(.06+.30*dat.w)); T=3.14159*q*s.x; }
        else if(kind<2.5){ float c=floor(b*10.+.01)/10.; M=vec3(mid.x+s.x*c*(1.45+.55*dat.z),mid.y*(1.+.35*c),floor(dat.w*4.)*.12*c); }
        else if(kind<3.5){ float w=b*(1.9-.5*L); vec2 o=mat2(cos(w),sin(w),-sin(w),cos(w))*dir*(L+b*(1.22-.25*L+.35*dat.z)); M=vec3(o,b*(.14+.45*dat.w)); A=normalize(vec3(dat.zw-.5,.8)); T=w+b*(dat.y-.5)*2.2; }
        else { M=vec3(mid.x+s.x*b*.12,mid.y+s.y*b*(1.9+.5*dat.z),b*(.05+.28*dat.w)); T=b*s.x*(.5+.6*dat.w); }
        vec4 m=modelViewMatrix*vec4(M+turn(vec3(position.xy-mid,off),A,T),1.); n=normalMatrix*turn(vec3(0.,0.,1.),A,T); e=-m.xyz; gl_Position=projectionMatrix*m; }`;
    [.6, .7, .4].forEach((thin, k) => {
      const { m: glassy, uniforms } = build({ hue: gateHue, kind: gateKind, off: { value: (k - 2) * .011 } }, 40 + k, thin, 'varying float fl,heat; uniform float off,kind;',
        `float front=off>-.001?1.:.35,loose=smoothstep(0.,.12,fl); vec2 q=l.xy*2.6,d=normalize(l.xy+vec2(.0003,.0002)); float vary=noise(l.xy*7.+k)*1.3+.15; float lip=smoothstep(.0008+.0042*vary,.0,g)*front*heat*(.35+.65*vary);
        vec4 c=glass(q+u.y*.5*loose,d,length(q)*.55,lip,facing,k); c.rgb*=(.55+(.25+.75*u.y)*mix(.6,1.,loose))*mix(.45,1.,front); c.rgb+=spectrum(clamp(hue+(u.y-.5)*.22,0.,1.))*smoothstep(.030,.0,g)*heat*.13*vary*front; c.rgb+=vec3(.9,.93,1.)*lip*(.22+.40*max(heat-1.,0.)); c.rgb+=vec3(.16,.17,.18)*loose*front*pow(max(0.,dot(N,normalize(vec3(-.4,.5,.75)))),14.); float tone=clamp(heat,0.,1.);
        if(kind>.5&&kind<1.5) c.rgb=c.rgb*mix(1.,mix(.40,1.45,u.y),tone)+vec3(.075,.07,.055)*u.y*tone*front;
        else if(kind>1.5&&kind<2.5) c.rgb+=spectrum(hue)*smoothstep(.006,.0,abs(g-.026))*step(.3,u.y)*tone*front*(.25+.5*u.y);
        else if(kind>2.5&&kind<3.5){ vec3 own=spectrum(clamp(hue+(u.y-.62)*1.15,0.,1.)); float bristle=noise(vec2(l.x*6.+l.y*8.8,l.y*60.-l.x*42.)); c.rgb=mix(c.rgb,own*(dot(c.rgb,vec3(.45))*1.5+.16*smoothstep(.35,.8,bristle)*front),.75*tone); }
        c.a*=loose*.62;`, null, vert);
      const m = new THREE.Mesh(gateGeo.gym, glassy); m.frustumCulled = false; m.renderOrder = k + 1; glassy.depthTest = false; gateScene.add(m); sheets.push({ m, uniforms, k });
    });
    const pane = new THREE.Mesh(quadGeo, new THREE.ShaderMaterial({ ...over, depthTest: false, vertexShader: screenV, uniforms: { fade: gateFade }, fragmentShader: 'uniform float fade; void main(){ gl_FragColor=vec4(vec3(.012)*(1.-fade),fade); }' }));
    pane.frustumCulled = false; pane.renderOrder = 0; gateScene.add(pane);
  }
  function placeGate() {
    const p = Math.min(1, (performance.now() - gate.start) / gate.time);
    gate.value = gate.from + (gate.to - gate.from) * p * p * (3 - 2 * p);
    const hh = FAR * Math.tan(gateCam.fov * Math.PI / 360), hw = hh * gateCam.aspect;
    gateFade.value = Math.max(0, Math.min(1, (gate.value - .10) / .07));
    sheets.forEach(({ m, uniforms }) => { uniforms.ap.value = gate.value; uniforms.gain.value = 1.05; m.position.set(0, 0, -FAR); m.scale.setScalar(Math.hypot(hw, hh) * 1.02) });
    gateScene.visible = gate.value < .999;
  }
  function drawGate() {
    placeGate(); film.uniforms.cover.value = gate.cover;
    renderer.setRenderTarget(rtGate); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(gateScene, gateCam);
  }
  const film = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: screenV, uniforms: { ...shared, plate: { value: rtMain.texture }, gate: { value: rtGate.texture }, cover: { value: 1 }, split: { value: 1 }, seed: { value: 0 } },
    fragmentShader: `varying vec2 v; uniform sampler2D plate,gate; uniform float split,seed,cover; uniform vec2 res; ${NOISE}
      void main(){ vec2 d=vec2(1.5,0.)*split/res+(v-.5)*.0022*split; vec3 c=vec3(texture2D(plate,v-d).r,texture2D(plate,v).g,texture2D(plate,v+d).b);
        float lum=dot(c,vec3(.3,.6,.1)); vec2 px=gl_FragCoord.xy; float g=hash(px+seed)*.6+hash(floor(px*.5)+seed*1.7+9.)*.4-.5;
        c+=g*mix(.045,.115,smoothstep(0.,.5,lum)); c*=1.-.20*pow(length((v-.5)*vec2(1.05,1.))*1.35,3.);
        vec4 G=texture2D(gate,v); vec2 e=vec2(3.,0.)/res; G.r=texture2D(gate,v-e).r; G.b=texture2D(gate,v+e).b; G.rgb=max(G.rgb+g*.06*(1.-G.a),0.);
        gl_FragColor=vec4(clamp(c,0.,1.)*cover*G.a+G.rgb,1.-G.a*(1.-cover)); }` });
  const filmScene = new THREE.Scene(), filmQuad = new THREE.Mesh(quadGeo, film); filmQuad.frustumCulled = false; filmScene.add(filmQuad);

  let walk = false, W = 1, H = 1, dist = 20, pan = 0, panTo = 0, stroll = 0, strollTo = 0, spin = 0, point = null, active = 0, hover = null, going = null, flight = null, running = false, last = 0, clock = 1, shutUntil = null, birth = 1, slow = 0, frames = 0;
  const seed = Math.random() * 900, mouse = { x: 0, y: 0 }, lean = { x: 0, y: 0 };
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), look = new THREE.Vector3();

  function resize() {
    W = innerWidth; H = innerHeight; const was = walk; walk = W / H < 1.2;
    temple.classList.toggle('walk', walk);
    const ratio = Math.min(devicePixelRatio || 1, [1, 1.35, 2][quality]);
    renderer.setPixelRatio(ratio); renderer.setSize(W, H, false);
    const w = Math.round(W * ratio), h = Math.round(H * ratio);
    rtBack.setSize(w, h); rtLens.setSize(w >> 1, h >> 1); rtFog.setSize(w >> 2, h >> 2); rtMain.setSize(w, h); rtGate.setSize(w, h); gateCam.aspect = W / H; gateCam.updateProjectionMatrix();
    shared.res.value.set(w, h); shared.aspect.value = W / H; dustMat.uniforms.unit.value = ratio;
    camera.aspect = W / H; const tan = Math.tan(camera.fov * Math.PI / 360);
    dist = walk ? Math.max(10.1, 2.05 / (tan * camera.aspect)) : Math.max(8.2, 5.85 / (tan * camera.aspect));
    doors.forEach((d, i) => { d.g.position.z = walk ? -7 * i : DEEP(i); d.g.scale.setScalar(walk ? .92 : GROW[i]); d.g.position.x = SIDE(i) * (walk ? 3.9 : WALL[i] * Math.max(1, camera.aspect / 1.8)); d.g.rotation.y = -SIDE(i) * (walk ? .34 : TURN[i]) });
    camera.updateProjectionMatrix(); paper.uniforms.seat.value.set(.5, walk ? .27 : .5, walk ? Math.max(.34, W / H * .5) : Math.min(.70, W / H * .385), 0); paper.uniforms.seat.value.w = paper.uniforms.seat.value.z;
    if (walk && !was) pan = panTo = active;
    turnTo(active);
  }
  function turnTo(i) {
    active = Math.max(0, Math.min(doors.length - 1, i)); panTo = active;
    $('prev').disabled = active === 0; $('next').disabled = active === doors.length - 1;
  }
  $('prev').onclick = () => turnTo(active - 1);
  $('next').onclick = () => turnTo(active + 1);

  const watch = { x: 0, y: 0, tx: 0, ty: .3, next: 0, moved: -9, vx: 0, vy: 0, trail: [] };
  const PHRASES = {
    gym: ['Ещё одно повторение.', 'Железо не врёт.', 'Отдых – тоже подход.'],
    chess: ['Ход за тобой.', 'Нашёл хороший ход? Ищи лучше.', 'Пешка тоже мечтает.'],
    core: ['Работает – не трогай.', 'На моей машине всё запускалось.', 'Сначала сломай, потом пойми.'],
    artists: ['Сначала был пустой лист.', 'Смотри дольше, чем хочется.', 'Каждый мазок был решением.'],
    music: ['Сделай погромче.', 'Ещё один трек – и спать.', 'Тишина – тоже нота.']
  };
  const said = { id: null, want: null, since: 0, turn: Object.fromEntries(HALLS.map(h => [h.id, Math.floor(Math.random() * 3)])) };
  function speak() {
    const want = flight || going || shutUntil ? null : hover ?? (walk ? doors[active].id : null);
    if (want !== said.want) { said.want = want; said.since = clock }
    if (want === said.id || want && clock - said.since < .12) return;
    said.id = want;
    [...$('phrase').children].forEach(n => { n.getAnimations().forEach(a => a.cancel()); n.animate([{ opacity: getComputedStyle(n).opacity }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).finished.then(() => n.remove(), () => {}) });
    if (!want) return;
    const list = PHRASES[want], line = document.createElement('span');
    list[said.turn[want]++ % list.length].replace(/ – /g, '\u00a0– ').split(' ').forEach((word, i, all) => {
      const w = document.createElement('span'); w.textContent = word; line.append(w, i < all.length - 1 ? ' ' : '');
      w.animate(calm.matches ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, filter: 'blur(9px)', transform: 'translateY(16px)', textShadow: '-9px 0 #ff2a1a, 9px 0 #1a6bff' }, { opacity: 1, filter: 'blur(0)', transform: 'none', textShadow: '-1px 0 #ff2a1a88, 1px 0 #1a6bff88' }], { duration: calm.matches ? 200 : 620, delay: calm.matches ? 0 : i * 80, easing: 'cubic-bezier(.16,.8,.3,1)', fill: 'both' });
    });
    $('phrase').append(line);
  }

  function live(dt) {
    const h = paper.uniforms.hush.value; h.x += ((hover || walk && !going ? 1 : 0) - h.x) * (1 - Math.exp(-dt * 7)); h.y = (walk ? 84 : 104) / H; h.z = (walk ? 24 : 34) / H;
    paper.uniforms.seat.value.z = paper.uniforms.seat.value.w * (walk ? 1 : 1 + .3 * stroll / END);
    if (point && !walk && !flight && !going && Math.abs(strollTo - stroll) > .02) setHover(pick(point));
    const u = paper.uniforms, seat = u.seat.value, door = going ?? hover, i = doors.findIndex(d => d.id === door);
    if (calm.matches) { u.gaze.value.set(0, .03); u.lid.value = 1; return }
    if (flight) watch.next = clock + .8;
    else if (i >= 0) { doors[i].g.localToWorld(v1.set(0, 1.4, 0)).project(camera); watch.tx = v1.x; watch.ty = v1.y; watch.next = clock + 1.2 }
    else if (clock - watch.moved < 3) { watch.tx = mouse.x; watch.ty = -mouse.y; watch.next = clock + 1 }
    else if (clock > watch.next) { watch.tx = (Math.random() - .5) * 1.7; watch.ty = Math.random() * 1.3 - .5; watch.next = clock + 1.1 + Math.random() * 2.6 }
    const gx = (watch.tx - (seat.x * 2 - 1)) * .30, gy = (watch.ty - (seat.y * 2 - 1)) * .09;
    watch.trail.push([clock, Math.max(-.32, Math.min(.32, gx)), Math.max(-.07, Math.min(.12, gy))]);
    while (watch.trail.length > 1 && watch.trail[1][0] <= clock - .11) watch.trail.shift();
    const [, ax, ay] = watch.trail[0];
    for (let n = 0; n < 4; n++) {
      const h = dt / 4, dx = ax - watch.x, dy = ay - watch.y, w = 6.5 + 11 * Math.min(1, Math.hypot(dx, dy * 2) / .3);
      watch.vx += (dx * w * w - watch.vx * 1.75 * w) * h; watch.vy += (dy * w * w - watch.vy * 1.75 * w) * h;
      watch.x += watch.vx * h; watch.y += watch.vy * h;
    }
    u.gaze.value.set(watch.x, watch.y);
    u.lid.value += ((i >= 0 ? 1.06 : 1) - u.lid.value) * (1 - Math.exp(-dt * 5));
    const size = going ? .74 : i >= 0 ? .47 : .36 + .02 * Math.sin(clock * .9) + .012 * Math.sin(clock * 2.3);
    u.pupil.value += (size - u.pupil.value) * (1 - Math.exp(-dt * 4));
    v2.set(0, 0, 0); if (i >= 0) v2.set(...u.tints.value[i].toArray());
    const c = u.glow.value, f = 1 - Math.exp(-dt * 5); c.setRGB(c.r + (v2.x - c.r) * f, c.g + (v2.y - c.g) * f, c.b + (v2.z - c.b) * f);
    doors.forEach((d, n) => u.lit.value[n] = .25 + d.o * .85);
  }

  function aim(dt) {
    const k = 1 - Math.exp(-dt * 3.2);
    lean.x += (mouse.x - lean.x) * k; lean.y += (mouse.y - lean.y) * k; stroll += (strollTo - stroll) * (1 - Math.exp(-dt * 4.2)); pan += (panTo - pan) * (1 - Math.exp(-dt * 6));
    const at = Math.max(0, Math.min(doors.length - 1, pan)), a = Math.floor(at), b = Math.min(a + 1, doors.length - 1), mix = (f) => f(a) + (f(b) - f(a)) * (at - a);
    const cx = walk ? mix(SIDE) * 3.75 : 0, cy = walk ? .8 : 1.72, cz = walk ? -7 * at : -stroll;
    camera.position.set(cx + lean.x * .55, cy - lean.y * .3, cz + dist); look.set(cx + lean.x * .1, cy, cz - 6);
    let e = 0;
    if (flight) {
      const p = Math.min(1, (clock - flight.start) / flight.time); e = flight.out ? (1 - p) ** 3 : p * p * (2.2 - 1.2 * p);
      flight.door.g.localToWorld(v1.set(0, 1.35, .16)); camera.position.lerp(v1, 1 - (1 - e) ** 1.6);
      flight.door.g.localToWorld(v2.set(0, 1.35, -3)); look.lerp(v2, Math.min(1, e * 1.6));
      if (p === 1 && flight.out) flight = null;
    }
    camera.lookAt(look); camera.updateMatrixWorld();
    paper.uniforms.zoom.value = 1 + e * 1.5; if (flight) { paper.uniforms.focus.value.set(.5, .45) }
    paper.uniforms.shift.value.set(lean.x * .008 + (walk ? (pan - panTo) * .02 : 0), -lean.y * .006);
    const hh = Math.tan(camera.fov * Math.PI / 360), hw = hh * camera.aspect, unit = walk ? hh * .62 : hh;
    near.forEach((o, i) => { const sway = calm.matches ? 0 : Math.sin(clock * (.3 + i * .06) + i * 2) * .025, s = 1 + e * 1.2;
      o.mesh.position.set(o.at[0] * hw * s - lean.x * o.par * hh, (o.at[1] * s + sway * .4) * hh + lean.y * o.par * hh, -1); o.mesh.scale.set(o.size[0] * unit, o.size[1] * unit, 1); o.mesh.rotation.z = o.turn + sway; o.m.uniforms.fade.value = Math.max(0, 1 - e * 1.7) });
  }

  function step(dt) {
    clock += dt;
    if (shutUntil) shutUntil = shutUntil.some(t => clock < t) ? shutUntil : null;
    const night = isDark() ? 1 : 0, dk = shared.dark; dk.value = calm.matches ? night : dk.value + Math.max(-dt / 1.1, Math.min(dt / 1.1, night - dk.value));
    birth += (1 - birth) * (1 - Math.exp(-dt * 1.3));
    doors.forEach((d, i) => {
      const focus = hover ?? (walk ? doors[active].id : null);
      let to = focus === d.id ? (walk ? .8 : 1) : focus ? .05 : REST, rate = 3.4;
      if (going) to = going === d.id ? 1 : .1;
      if (shutUntil) { if (clock < shutUntil[i]) to = 0; rate = 1.4 }
      d.o += (to - d.o) * (calm.matches ? 1 : 1 - Math.exp(-dt * rate));
      const breath = calm.matches ? 0 : Math.sin(clock * .5 + i * 1.7) * .009;
      d.move(Math.max(0, d.o + breath)); d.inside.material.uniforms.open.value = Math.max(.45, d.o); d.fall.material.uniforms.open.value = .18 + d.o * .8;
      if (!calm.matches) d.g.position.y = Math.sin(clock * .35 + i * 1.9) * .04;
      const gain = (state.seen.includes(d.id) ? 1.35 : .95) * (walk ? 1 : 1 + i * .14); d.leaves.forEach(l => l.m.material.uniforms.gain.value = gain * (.75 + d.o * .5)); d.frame.material.uniforms.gain.value = gain;
    });
    const fly = flight ? Math.sin(Math.min(1, (clock - flight.start) / flight.time) * Math.PI) : 0;
    shared.time.value = calm.matches ? 0 : clock; paper.uniforms.drift.value = seed + (calm.matches ? 0 : clock);
    composite.uniforms.split.value = 1 + (1 - birth) * 14 + fly * 5; film.uniforms.split.value = 1 + fly * 5; film.uniforms.seed.value = calm.matches ? 0 : Math.floor(clock * 24) % 97 * 1.37;
    if (!calm.matches) {
      for (let i = 0; i < N; i++) { dustPos[i * 3] += dustVel[i][0] * dt; dustPos[i * 3 + 1] += dustVel[i][1] * dt; if (dustPos[i * 3 + 1] > 8) dustPos[i * 3 + 1] = -5 }
      dustGeo.attributes.position.needsUpdate = true;
    }
    aim(dt); scene.updateMatrixWorld();
    doors.forEach((d, i) => {
      d.g.localToWorld(v1.set(0, d.tall + (d.id === 'gym' ? .78 : .34), 0)).project(camera);
      quiet[i].set((v1.x + 1) / 2, (v1.y + 1) / 2 + 24 / H);
      const l = labels[i], x = (v1.x + 1) / 2 * W, y = Math.max(walk ? 108 : 92, (1 - v1.y) / 2 * H), intro = shutUntil ? Math.min(1, d.o * 3) : 1;
      l.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
l.style.opacity = flight ? 0 : (walk ? Math.max(0, 1 - Math.abs(i - pan) * 1.7) : Math.max(0, Math.min(1, (dist - stroll - DEEP(i) - 3.6) / 1.6)) * Math.max(0, Math.min(1, (.99 - Math.abs(v1.x)) / .08))) * intro;
      if (+l.style.opacity < .3) quiet[i].set(9, 9);
      l.style.visibility = +l.style.opacity < .02 || Math.abs(v1.x) > 1.4 ? 'hidden' : 'visible';
      l.classList.toggle('on', hover === d.id);
    });
    speak(); live(dt); render();
  }
  function render() {
    renderer.setRenderTarget(rtFog); renderer.render(mistScene, flat);
    renderer.setRenderTarget(rtBack); renderer.clear(); renderer.render(back, camera);
    renderer.setRenderTarget(rtLens); renderer.setClearColor(0, 0); renderer.clear();
    camera.layers.set(1); doors.forEach(d => d.leaves.forEach(l => { l.keep = l.m.material; l.m.material = l.lens })); renderer.render(scene, camera);
    doors.forEach(d => d.leaves.forEach(l => l.m.material = l.keep)); camera.layers.set(0);
    renderer.setRenderTarget(rtMain); renderer.clear(); renderer.render(scene, camera);
    drawGate(); renderer.setRenderTarget(null); renderer.render(filmScene, flat);
  }
  function veilOnly() { clock += .016; shared.dark.value = isDark() ? 1 : 0; film.uniforms.seed.value = Math.floor(performance.now() / 42) % 97 * 1.37; drawGate(); renderer.setRenderTarget(null); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(filmScene, flat) }
  function tick(now) {
    if (state.current !== 'sanctum' && !gate.active || document.hidden) { running = false; return }
    const raw = now - last, dt = Math.min(.05, raw / 1000); last = now;
    if (raw < 250 && ++frames > 50) { slow = slow * .95 + raw * .05; if (slow > 27 && quality > 0) { quality--; slow = 0; frames = 0; temple.dataset.quality = quality; resize() } }
    if (gate.cover) step(dt); else veilOnly();
    requestAnimationFrame(tick);
  }
  function wake() {
    labels.forEach(l => l.classList.toggle('seen', state.seen.includes(l.dataset.id)));
    if (!running) { running = true; last = performance.now(); requestAnimationFrame(tick) }
  }

  const ray = new THREE.Raycaster(), hits = doors.map(d => d.hit);
  const pick = e => { ray.setFromCamera(v2.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2, 0), camera); return ray.intersectObjects(hits)[0]?.object.userData.id ?? null };
  const setHover = id => { if (id !== hover) { hover = id; temple.classList.toggle('over', !!id); if (id) play(id, .4) } };
  let drag = null;
  function go(z) { strollTo = Math.max(0, Math.min(END, z)); if (strollTo > 1.5 && !$('hint').classList.contains('done')) { $('hint').classList.add('done'); store.set('strolled', true) } }
  if (store.get('strolled', false)) $('hint').classList.add('done');
  temple.addEventListener('wheel', e => {
    if (e.ctrlKey || state.current !== 'sanctum') return;
    e.preventDefault(); if (flight || going) return;
    const by = (Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * [1, 32, 400][e.deltaMode]; shutUntil = null;
    if (!walk) return go(strollTo + by * .011);
    if (performance.now() - spin > 380 && Math.abs(by) > 8) { spin = performance.now(); turnTo(active + Math.sign(by)) }
  }, { passive: false });
  addEventListener('pointermove', e => {
    if (state.current !== 'sanctum' || flight) return;
    if (drag) { drag.moved = Math.max(drag.moved, Math.abs(e.clientX - drag.x), Math.abs(e.clientY - drag.y)); if (walk) panTo = drag.pan - (e.clientX - drag.x) / W * 1.4; else if (drag.moved > 10) go(drag.stroll - (e.clientY - drag.y) * .022); return }
    if (e.pointerType !== 'mouse') return;
    const on = e.composedPath()[0];
    if (!calm.matches) { mouse.x = e.clientX / W * 2 - 1; mouse.y = e.clientY / H * 2 - 1; watch.moved = clock }
    point = on === view ? { clientX: e.clientX, clientY: e.clientY } : null;
    if (!walk) setHover(on === view ? pick(e) : on.closest?.('.hall')?.dataset.id ?? null);
  });
  view.addEventListener('pointerdown', e => { shutUntil = null; drag = { x: e.clientX, y: e.clientY, pan: panTo, stroll: strollTo, moved: 0 }; view.setPointerCapture(e.pointerId) });
  view.addEventListener('pointerup', e => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.moved > 10) { if (walk) { const dx = e.clientX - d.x; turnTo(Math.abs(dx) > 40 ? active - Math.sign(dx) : active) } return }
    const id = pick(e); if (!id) return;
    const i = doors.findIndex(x => x.id === id);
    if (walk && i !== active) turnTo(i); else open(id);
  });
  view.addEventListener('pointercancel', () => { drag = null; turnTo(active) });
  document.documentElement.addEventListener('pointerleave', () => { point = null; setHover(null) });
  labels.forEach((l, i) => {
    l.addEventListener('focus', () => { if (walk) turnTo(i); else if (l.matches(':focus-visible')) { go(-DEEP(i) * .8); setHover(l.dataset.id) } });
    l.addEventListener('blur', () => { if (!walk) setHover(null) });
  });
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state.current === 'sanctum') wake() });

  const chrome = [$('hint'), root.querySelector('header'), root.querySelector('footer'), $('theme')];
  function intro() {
    if (calm.matches) return;
    hover = null; birth = 0; doors.forEach(d => d.o = 0); shutUntil = doors.map((_, i) => clock + .9 + i * .35); shutUntil.push(clock + 4.2);
    chrome.forEach(n => n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, delay: 2400, fill: 'backwards' }));
  }
  $('again').onclick = () => { play('sanctum'); intro() };
  resize(); step(.001);
  const swing = (to, time) => { Object.assign(gate, { from: gate.value, to, time, start: performance.now() }); return wait(time) };
  function overlay(on) { gate.cover = on ? 0 : 1; if (on) { film.uniforms.split.value = 1; veilOnly(); temple.hidden = false } temple.classList.toggle('overlay', on); temple.inert = on }
  return {
    wake, intro,
    async pass(from, id) {
      const hue = HUE[id === 'sanctum' ? from : id]; const hall = id === 'sanctum' ? from : id; gateHue.value = hue; gateKind.value = KIND[hall]; sheets.forEach(s => s.m.geometry = gateGeo[hall]);
      gate.active = true;
      try {
        if (from === 'sanctum') { this.enter(id); await wait(360) } else { overlay(true); wake() }
        play('sanctum'); await swing(0, 430); await wait(40);
        if (id === 'sanctum') overlay(false);
        await show(id);
        if (id !== 'sanctum') { overlay(true); play(id, .5); $(id)?.animate([{ transform: 'scale(1.07)' }, { transform: 'none' }], { duration: 850, easing: 'cubic-bezier(.16,.8,.3,1)' }) }
        await swing(1, 900);
      } finally {
        Object.assign(gate, { value: 1, from: 1, to: 1, active: false }); overlay(false); temple.hidden = state.current !== 'sanctum';
      }
    },
    enter(id) {
      going = id; shutUntil = null; hover = null; flight = { door: doors.find(d => d.id === id), start: clock, time: .88, out: false };
      chrome.forEach(n => n.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards', id: 'fly' }));
    },
    back(id) {
      const door = doors.find(d => d.id === id); going = hover = flight = null; mouse.x = mouse.y = 0;
      chrome.forEach(n => n.getAnimations().filter(a => a.id === 'fly').forEach(a => a.cancel()));
      if (door && !calm.matches) chrome.forEach(n => n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 550, fill: 'backwards' }));
      if (door) { turnTo(doors.indexOf(door)); pan = panTo; if (!calm.matches) { door.o = 1; flight = { door, start: clock, time: 1.3, out: true } } }
      wake();
    }
  };
}
