import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, Shape, ShapeGeometry, ExtrudeGeometry, PlaneGeometry,
  CylinderGeometry, CircleGeometry, RingGeometry, SphereGeometry,
  MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial, ShaderMaterial, CanvasTexture, TextureLoader,
  PMREMGenerator, SRGBColorSpace, ACESFilmicToneMapping, EquirectangularReflectionMapping, RepeatWrapping,
  PointLight, SpotLight, AmbientLight, Color, Vector2, Vector3, Raycaster, Plane, LinearFilter, LinearMipmapLinearFilter, MathUtils, VideoTexture
} from 'three';
import { clamp, ease, ramp, lerp, curve, still, touch, media as M, old, S, MAC0, MAC1, HOP0, HOP1 } from './util.js';
import { sound } from './sound.js';

const V = (...a) => new Vector3(...a);

export function makeFilm(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const ANISO = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const scene = new Scene(); scene.background = new Color('#04060a');
  const camera = new PerspectiveCamera(30, 1, .1, 60);
  const load = new TextureLoader();
  const tex = (p, cb) => { const t = load.load(M(p), x => { renderer.initTexture(x); cb && cb(x); }); t.colorSpace = SRGBColorSpace; t.anisotropy = ANISO; return t; };
  const small = Math.min(screen.width, screen.height) * (devicePixelRatio || 1) < 1300;

  /* ---------- the window: city, sharp drops on the glass, mist you can wipe ---------- */
  const wc = document.createElement('canvas'); wc.width = 256; wc.height = 128; const wx = wc.getContext('2d'); wx.fillStyle = '#000'; wx.fillRect(0, 0, 256, 128);
  const wipe = new CanvasTexture(wc); wipe.minFilter = LinearFilter; wipe.generateMipmaps = false;
  const cityMat = new ShaderMaterial({
    uniforms: { on: { value: null }, off: { value: null }, cut: { value: 1 }, dim: { value: 1 }, time: { value: 0 }, soft: { value: 0 }, rain: { value: 1 }, wipe: { value: wipe }, ga: { value: 0 }, gt: { value: new Color(1, 1, 1) }, mist: { value: 1 } },
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D on,off,wipe;uniform float cut,dim,time,soft,rain,mist,ga;uniform vec3 gt;varying vec2 v;
      vec3 h3(vec2 p){return fract(sin(vec3(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)),dot(p,vec2(419.2,371.9))))*43758.5453);}
      /* beads that sit on the glass. Each is reborn now and then, as new rain lands. n: where on the bead (unit disc), z: mask, w: bead size */
      vec4 bead(vec2 P,float sc,float seed,float dens){
        vec2 q=P*sc+seed; vec2 id=floor(q),f=fract(q)-.5; vec3 h=h3(id+seed*1.7); if(h.z<dens)return vec4(0.);
        float life=fract(time*.03*(.4+h.x)+h.y*7.); float g=smoothstep(0.,.015,life)*(1.-smoothstep(.9,1.,life));
        vec2 c=(h.xy-.5)*.44; float r=mix(.13,.32,fract(h.z*13.7))*g; if(r<.01)return vec4(0.);
        vec2 d=(f-c)/r; d.y*=d.y>0.?1.18:.9; float l=length(d);
        return vec4(d,1.-smoothstep(.82,1.,l),r/sc);
      }
      /* the path a running drop takes: it wanders a little, the same way each time down */
      float lane(float y,vec3 h,float x0){return x0+.16*sin(y*1.3+h.y*6.3)+.07*sin(y*3.7+h.z*9.1)+.03*sin(y*9.+h.x*4.);}
      /* runners: a heavy drop holds still, then lets go and slides, leaving a clean wet streak and a line of tiny beads */
      vec4 runner(vec2 P,float colW,float seed,out float streak){
        streak=0.; float cx=floor(P.x/colW+seed); vec3 h=h3(vec2(cx,seed*3.1)); if(h.z<.42)return vec4(0.);
        float x0=(cx-seed+.5)*colW+(h.x-.5)*colW*.45;
        float u=time*mix(.28,.6,h.x)+h.y*20.; float st=floor(u),fr=fract(u);
        float fall=(st+fr*fr*fr*fr)*mix(1.3,2.4,h.z);
        float y0=19.-mod(fall+h.y*19.,23.);
        float px=lane(P.y,h,x0); float dx=P.x-px, dy=P.y-y0;
        float r=mix(.15,.26,h.z);
        vec2 d=vec2(dx,dy)/r; d.y*=dy>0.?.62:1.05; d.x*=1.+.25*clamp(dy/r,0.,1.);
        float l=length(d);
        float len=mix(2.,5.,h.x), a=clamp(dy/len,0.,1.);
        if(dy>0.&&dy<len){ float w=r*.62*(1.-a); streak=(1.-smoothstep(w*.6,w,abs(dx)))*(1.-a*a);
          float sp=.2+.1*h.y, k=floor(dy/sp); vec3 hb=h3(vec2(k,cx+seed)); 
          if(hb.z>.35){ float rb=mix(.025,.06,hb.x)*(1.-a); vec2 db=vec2(dx-(hb.y-.5)*w*.6,dy-(k+.5)*sp)/max(rb,1e-3); float lb=length(db);
            if(lb<1.&&l>1.)return vec4(db,1.-smoothstep(.8,1.,lb),rb); } }
        if(l<1.)return vec4(d,1.-smoothstep(.85,1.,l),r);
        return vec4(0.);
      }
      vec3 city(vec2 p,float k,float b){return mix(texture2D(on,p,b).rgb,texture2D(off,p,b).rgb*.8,k);}
      void main(){vec2 p=v;p.x+=soft*.004*sin(v.y*90.+time*.4);
        float block=clamp(.5+.28*sin(v.x*11.+1.3)+.22*sin(v.x*23.+v.y*5.),0.,1.);
        float k=smoothstep(block*.65,block*.65+.35,cut);
        vec3 c=city(p,k,soft);
        float cell=fract(sin(dot(floor(p*vec2(46.,26.)),vec2(12.99,78.23)))*43758.5);
        c*=1.+.16*(1.-k)*sin(time*(.5+cell*1.6)+cell*40.)*smoothstep(.25,.8,max(c.r,max(c.g,c.b)));
        if(rain>0.){
          /* mist on the lower glass; the cursor wipes it, it slowly comes back */
          vec2 wv=vec2(v.x,(v.y-.2)/.8); float w=texture2D(wipe,wv).r;
          float fog=mist*(1.-smoothstep(.2,.31,v.y))*(1.-w);
          c=mix(c,city(p,k,5.)*.62+vec3(.075,.085,.1)*(1.-k*.85),fog*.9);
          vec2 P=vec2(v.x*36.,v.y*20.6);
          float s1,s2; vec4 R=runner(P,1.15,0.,s1),R2=runner(P,1.7,.37,s2); if(R2.z>R.z)R=R2; float streak=max(s1,s2);
          /* streaks are clearer glass: the city sharpens through them and the fog is gone */
          /* a thin film of condensation over the whole pane; running drops cut clean lines through it */
          vec3 haze=city(p,k,soft+2.5)*.7+vec3(.045,.05,.06)*(1.-k*.8); c=mix(c,haze,.3*rain*(1.-streak));
          c=mix(c,city(p,k,max(soft-1.6,0.))*.86,streak*rain*.8);
          vec4 d=R;
          if(d.z<=0.){ vec4 b1=bead(P,2.6,0.,.6),b2=bead(P,4.8,11.3,.55),b3=bead(P,8.5,27.1,.5); d=b1.z>0.?b1:b2.z>0.?b2:b3; d.z*=1.-streak; }
          if(d.z>0.){
            /* a drop is a small lens: it shows the city upside down and squeezed, dark at the rim, with a glint and a bright caustic */
            vec2 n=d.xy; float l=length(n), r=d.w;
            vec2 off=-n*r*vec2(1./36.,1./20.6)*2.4;
            vec3 dc=city(p+off*1.6+vec2(0.,r*.02),k,0.)*1.12;
            float rim=smoothstep(.45,1.,l); dc*=1.-.62*rim*rim;
            float glint=smoothstep(.32,.0,length(n-vec2(-.34,.46)))+.5*smoothstep(.16,.0,length(n-vec2(.2,.62)));
            float caus=smoothstep(.5,.0,length(n-vec2(.12,-.58)));
            dc+=vec3(.9,.92,1.)*glint*.55*(1.-k*.6)+dc*caus*.6;
            c=mix(c,dc,d.z*rain);
          }
        }
        c=mix(c,c*gt*1.7+gt*.035,ga);
        gl_FragColor=vec4(c*dim,1.);
        #include <colorspace_fragment>
      }`
  });
  const cg = new PlaneGeometry(36, 16.5); { const u = cg.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, .2 + u.getY(i) * .8); }
  const city = new Mesh(cg, cityMat); city.position.set(0, 8.1, -13); scene.add(city);
  const mirror = new Mesh(cg, cityMat.clone()); { const u = mirror.material.uniforms; for (const k of ['cut', 'time', 'on', 'off']) u[k] = cityMat.uniforms[k]; u.dim = { value: 1.3 }; u.soft = { value: 3.2 }; u.rain = { value: 0 }; }
  mirror.material.side = 1; mirror.position.set(0, -8.1, -13); mirror.scale.y = -1; scene.add(mirror);
  const pm = new PMREMGenerator(renderer);
  tex('city.webp', t => {
    cityMat.uniforms.on.value = t;
    const e = t.clone(); e.mapping = EquirectangularReflectionMapping; e.needsUpdate = true;
    scene.environment = pm.fromEquirectangular(e).texture; scene.environmentIntensity = .9;
  });
  tex('cut.webp', t => { cityMat.uniforms.off.value = t; });

  /* desk: real grain, slightly see-through so the mirrored scene reads as a polished reflection */
  const wood = tex('wood.webp'); wood.wrapS = wood.wrapT = RepeatWrapping; wood.repeat.set(3.6, 2.6);
  const deskMat = new MeshStandardMaterial({ map: wood, color: '#a89c92', roughness: .78, metalness: 0, transparent: true, opacity: .6, envMapIntensity: .7 });
  const desk = new Mesh(new PlaneGeometry(40, 22), deskMat); desk.rotation.x = -Math.PI / 2; desk.position.set(0, 0, -2); desk.renderOrder = 1; scene.add(desk);

  /* Every light exists from the first frame and only changes brightness. Adding one mid-scroll makes the browser rebuild every material. */
  const amb = new AmbientLight('#8fa3c8', .4); scene.add(amb);
  const key = new SpotLight('#ffd2a0', 60, 18, .55, 1, 1.5); key.position.set(-4.5, 6, 3.5); key.target.position.set(0, .4, 0); scene.add(key, key.target);
  const rim = new PointLight('#6f9bff', 10, 12); rim.position.set(3.5, 3.4, -4.5); scene.add(rim);
  const spill = new PointLight('#ff8a4a', 3, 5, 1.6); spill.position.set(0, .8, .75); scene.add(spill);
  const ll = new PointLight('#8fd8ff', 0, 5, 1.5); ll.position.set(4.6, 1.1, .9); scene.add(ll);
  const lamp = new PointLight('#ffe2a0', 0, 5, 1.4); lamp.position.set(0, 1.1, 4.2); scene.add(lamp);
  const side = new SpotLight('#cfe0ff', 0, 14, .5, .9, 1.4); side.position.set(9, 3.2, 3); side.target.position.set(4.6, .9, -.3); scene.add(side, side.target);

  const rr = (w, h, r) => { const s = new Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s; };
  const flat = (w, h, r) => { const g = new ShapeGeometry(rr(w, h, r), 20), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5); return g; };
  const slab = (w, h, r, d, b) => { const g = new ExtrudeGeometry(rr(w - 2 * b, h - 2 * b, Math.max(.001, r - b)), { depth: d - 2 * b, bevelThickness: b, bevelSize: b, bevelSegments: 5, curveSegments: 20 }); g.translate(0, 0, -(d - 2 * b) / 2); return g; };
  const black = new MeshPhysicalMaterial({ color: '#050608', roughness: .25, clearcoat: 1, clearcoatRoughness: .08 });
  const steel = new MeshStandardMaterial({ color: '#9a968f', roughness: .24, metalness: 1, envMapIntensity: 2.4 });
  const alu = new MeshStandardMaterial({ color: '#8f949c', roughness: .36, metalness: 1, envMapIntensity: 1.7 });
  const backGlass = new MeshPhysicalMaterial({ color: '#1b1d22', roughness: .42, metalness: .2, clearcoat: 1, clearcoatRoughness: .12, envMapIntensity: 1.4 });
  const lensMat = new MeshPhysicalMaterial({ color: '#05070b', roughness: .05, clearcoat: 1, envMapIntensity: 2.5 });

  /* video on a screen: two clips so one can fade into the next; f is the sharp rectangle, everything else goes soft */
  const screenShader = (a) => new ShaderMaterial({
    uniforms: { a: { value: a }, b: { value: a }, m: { value: 1 }, f: { value: [.5, .5, .5, .5] }, amt: { value: 0 }, lift: { value: 1 } },
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D a,b;uniform float m,amt,lift;uniform vec4 f;varying vec2 v;
      void main(){vec3 c=mix(texture2D(a,v).rgb,texture2D(b,v).rgb,m);
      vec2 d=max(abs(v-f.xy)-f.zw,0.)*vec2(1.6,1.);float k=smoothstep(0.,.07,length(d))*amt;
      if(k>.001){vec3 s=mix(texture2D(a,v,1.7).rgb,texture2D(b,v,1.7).rgb,m);c=mix(c,s*.84,k);}
      c*=lift;gl_FragColor=vec4(c,1.);}`
  });
  const video = (src, loop = true) => {
    const v = document.createElement('video'); v.muted = v.playsInline = true; v.setAttribute('playsinline', ''); v.loop = loop; v.preload = 'metadata'; v.crossOrigin = 'anonymous'; v.src = M(src);
    const t = new VideoTexture(v); t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = ANISO; return { v, t };
  };
  /* one screen, a list of clips, play only what is on */
  function deck(list, mat, scrub = false) {
    let now = -1, warm = false; const u = mat.uniforms;
    list.forEach(c => { if (scrub || c.scrub) c.v.addEventListener('seeked', () => { c.t.needsUpdate = true; }); });
  return {
      list, get now() { return now; },
      show(i) {
        if (i === now) return; const prev = now; now = i;
        u.a.value = prev < 0 ? list[i].t : list[prev].t; u.b.value = list[i].t; u.m.value = prev < 0 ? 1 : 0;
        if (scrub || list[i].scrub) return;
        if (prev >= 0) { const o = list[prev].v; setTimeout(() => { if (list[now].v !== o) o.pause(); }, 600); }
        list[i].v.currentTime = 0; list[i].v.play().catch(() => { });
      },
      /* k: 0..1 through the beat; the frame on screen follows the scroll, so nothing is missed */
      seek(k) { if (now < 0) return; const v = list[now].v; if (!v.duration || v.seeking) return; const to = clamp(k) * (v.duration - .05); if (Math.abs(v.currentTime - to) > .03) v.currentTime = to; },
      step(dt) { if (u.m.value < 1) u.m.value = Math.min(1, u.m.value + dt * 3.2); },
      wake() { if (!scrub && now >= 0) list[now].v.play().catch(() => { }); },
      again() { if (!scrub && now >= 0) { list[now].v.currentTime = 0; list[now].v.play().catch(() => { }); } },
      stop() { list.forEach(c => c.v.pause()); },
      warm() { if (!warm) { warm = true; list.forEach(c => { c.v.preload = 'auto'; }); } }
    };
  }

  const PW = .74, PH = 1.6, PD = .078;
  const bodyG = slab(PW, PH, .115, PD, .018), faceG = flat(PW - .024, PH - .024, .104), scrG = flat(PW - .052, PH - .052, .09), btn = slab(.012, .2, .005, .03, .003), btn2 = slab(.012, .12, .005, .03, .003), cam = new CircleGeometry(.014, 24);
  const backG = flat(PW - .024, PH - .024, .104), bumpG = slab(.3, .3, .07, .016, .006), lensG = new CylinderGeometry(.052, .052, .012, 40), ringG = new CylinderGeometry(.062, .062, .008, 40);
  function phone(mat, back) {
    const g = new Group(), z = PD / 2 + .0005;
    const scr = new Mesh(scrG, mat); scr.position.z = z + .0016;
    const face = new Mesh(faceG, black); face.position.z = z;
    const glass = new Mesh(scrG, new MeshPhysicalMaterial({ color: '#000', roughness: .06, transparent: true, opacity: .1, envMapIntensity: 2.2, clearcoat: 1, depthWrite: false })); glass.position.z = z + .004;
    const b1 = new Mesh(btn, steel), b2 = new Mesh(btn2, steel); b1.position.set(PW / 2 + .004, .3, 0); b2.position.set(PW / 2 + .004, .08, 0);
    const c = new Mesh(cam, new MeshBasicMaterial({ color: '#020203' })); c.position.set(0, PH / 2 - .062, z + .005);
    g.add(new Mesh(bodyG, steel), face, scr, glass, b1, b2, c);
    if (back) {
      const bk = new Mesh(backG, backGlass); bk.rotation.y = Math.PI; bk.position.z = -z; g.add(bk);
      const bump = new Mesh(bumpG, backGlass); bump.position.set(-PW / 2 + .2, PH / 2 - .2, -z - .008); g.add(bump);
      [[-.07, .07], [.07, .07], [-.07, -.07]].forEach(([x, y], i) => { if (i === 2) return; const r = new Mesh(ringG, steel), l = new Mesh(lensG, lensMat); r.rotation.x = l.rotation.x = Math.PI / 2; r.position.set(bump.position.x + x, bump.position.y + y, -z - .02); l.position.set(r.position.x, r.position.y, -z - .024); g.add(r, l); });
      const fl = new Mesh(new CircleGeometry(.02, 20), new MeshBasicMaterial({ color: '#d9d2bf' })); fl.rotation.y = Math.PI; fl.position.set(bump.position.x - .07, bump.position.y - .07, -z - .017); g.add(fl);
    }
    g.userData.scr = scr; return g;
  }

  /* contact shadows: soft dark shapes drawn once, laid on the desk under each object */
  function shade(w, h, r, cw, ch, core = .9, spread = .55) {
    const c = document.createElement('canvas'), S2 = 256, k = S2 / Math.max(cw, ch); c.width = Math.round(cw * k); c.height = Math.round(ch * k); const x = c.getContext('2d');
    const draw = (blur, a, grow) => { x.save(); x.shadowColor = `rgba(0,0,0,${a})`; x.shadowBlur = blur; x.shadowOffsetX = 2000; x.beginPath(); x.roundRect(c.width / 2 - (w * k) / 2 - grow - 2000, c.height / 2 - (h * k) / 2 - grow, w * k + 2 * grow, h * k + 2 * grow, r * k + grow); x.fill(); x.restore(); };
    draw(c.width * .12, spread, c.width * .02); draw(c.width * .025, core, 0);
    const t = new CanvasTexture(c); t.minFilter = LinearFilter; t.generateMipmaps = false;
    const m = new Mesh(new PlaneGeometry(cw, ch), new MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.rotation.x = -Math.PI / 2; m.renderOrder = 2; return m;
  }

  /* Bhavishya: scroll picks the moment, the recording plays at its own speed */
  const scrMat = screenShader(null);
  /* each recording plays once and rests on its last frame, so nothing visibly loops */
  const phoneClips = deck(['s1', 's2', 's3', 's4'].map(n => video(n + '.mp4', false)), scrMat, true);
  phoneClips.list[0].v.preload = 'auto'; phoneClips.show(0);
  const glow = new Color();
  const hero = phone(scrMat, true), stand = new Group(); hero.position.set(0, .86, 0); hero.rotation.x = -.16;
  const foot = new Mesh(new CylinderGeometry(.34, .36, .05, 64), steel); foot.position.set(0, .025, -.1);
  const arm = new Mesh(slab(.2, .9, .03, .03, .006), steel); arm.position.set(0, .44, -.2); arm.rotation.x = -.16; stand.add(foot, arm);
  const A = new Group(); A.add(hero, stand); scene.add(A);

  /* Hopper: a second phone on a stand, playing the real Hopper recording. It slides in after "Stay close" and out before the desk. */
  const hopMat = screenShader(null);
  const hopClips = deck(['h1', 'h2', 'h3', 'h4'].map(n => video(n + '.mp4', false)), hopMat, true);
  const hp2 = phone(hopMat, true), stand2 = stand.clone(); hp2.position.set(0, .86, 0); hp2.rotation.x = -.16;
  const P2 = new Group(); P2.add(hp2, stand2); P2.position.set(7, 0, 3); P2.visible = false; scene.add(P2);

  /* Shield: a laptop running the real app */
  const L = new Group(), LW = 2.9, LD = 1.95; L.position.set(4.6, 0, -.1); L.rotation.y = -.16; scene.add(L);
  const base = new Mesh(slab(LW, LD, .09, .07, .015), alu); base.rotation.x = -Math.PI / 2; base.position.y = .05; L.add(base);
  const kc = document.createElement('canvas'); kc.width = 1160; kc.height = 780; { const c = kc.getContext('2d'); c.fillStyle = '#50555d'; c.fillRect(0, 0, 1160, 780); c.fillStyle = '#101216'; const rows = [[14, 36], [14, 58], [14, 58], [13, 58], [12, 58], [8, 58]]; let y = 46; rows.forEach(([n, h], r) => { const W = 1020, g = 9; let w = (W - g * (n - 1)) / n, x = 70; for (let i = 0; i < n; i++) { let ww = w; if (r === 5) ww = i === 3 ? 400 : (W - 400 - g * 7) / 7; c.beginPath(); c.roundRect(x, y, ww, h, 8); c.fill(); x += ww + g; } y += h + 9; }); c.fillStyle = '#5a6068'; c.strokeStyle = '#42474e'; c.lineWidth = 3; c.beginPath(); c.roundRect(375, 456, 410, 280, 14); c.fill(); c.stroke(); }
  const kt = new CanvasTexture(kc); kt.colorSpace = SRGBColorSpace; kt.anisotropy = ANISO;
  const keys2 = new Mesh(flat(LW - .04, LD - .04, .08), new MeshStandardMaterial({ map: kt, roughness: .5, metalness: .75 })); keys2.rotation.x = -Math.PI / 2; keys2.position.y = .0862; L.add(keys2);
  const hinge = new Group(); hinge.position.set(0, .085, -LD / 2 + .02); L.add(hinge);
  const lid = new Mesh(slab(LW, 1.88, .09, .045, .012), alu); lid.position.set(0, .94, 0);
  const bez = new Mesh(flat(LW - .03, 1.85, .075), black); bez.position.set(0, .94, .0235);
  const SW = LW - .13, SH = SW / 1.6;
  const lsMat = screenShader(tex('m1.webp'));
  /* m5 to m8 are from an older reel (Walled): the catch in ChatGPT, the note about what was held back, Claude waiting for a yes, and the ladder by the Claude window. They follow the scroll. */
  const macClips = deck([...['m1', 'm2', 'm3'].map(n => video(n + (small ? 's' : '') + '.mp4', n !== 'm3')), ...['m5', 'm9', 'm6', 'm7'].map(n => Object.assign(video(n + '.mp4', false), { scrub: true }))], lsMat);
  const ls = new Mesh(flat(SW, SH, .03), lsMat); ls.position.set(0, .965, .0255); hinge.add(lid, bez, ls);

  /* where the screen is, once the lid is open: the Mac chapter's camera is written in screen units */
  hinge.rotation.x = -.2; scene.updateMatrixWorld(true);
  const sc0 = ls.localToWorld(V(0, 0, 0)), sR = ls.localToWorld(V(1, 0, 0)).sub(sc0), sU = ls.localToWorld(V(0, 1, 0)).sub(sc0), sN = V().crossVectors(sR, sU).normalize();
  const onScreen = (x, y, d = 0) => sc0.clone().addScaledVector(sR, x).addScaledVector(sU, y).addScaledVector(sN, d);

  /* Hopper: three phones on the desk */
  const H = new Group(); H.position.set(0, 0, 4.2); scene.add(H);
  const hc = [0, 1, 2].map(() => { const c = document.createElement('canvas'); c.width = 432; c.height = 936; return c; });
  const ht = hc.map(c => { const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = ANISO; return t; });
  const home = [[-1.08, .1, .1], [0, -.16, -.04], [1.08, .1, -.1]], hp = ht.map((t, i) => {
    const o = new Group(), body = new Group(), p = phone(new MeshBasicMaterial({ map: t, toneMapped: false })); p.children[3].visible = false; p.rotation.x = -Math.PI / 2; p.position.y = PD / 2 + .004; body.add(p); o.add(body); o.position.set(home[i][0], 0, home[i][1]); o.rotation.y = home[i][2]; o.userData = { i, body, lift: 0, buzz: -9, rip: -9 };
    const ring = new Mesh(new RingGeometry(.725, .735, 120), new MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .006; ring.renderOrder = 3; o.add(ring); o.userData.ring = ring;
    const rip = new Mesh(new RingGeometry(.5, .52, 90), new MeshBasicMaterial({ color: '#ffe9a0', transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); rip.rotation.x = -Math.PI / 2; rip.position.y = .008; rip.renderOrder = 3; o.add(rip); o.userData.ripM = rip;
    const sh = shade(PW, PH, .11, PW + .5, PH + .5, .85, .5); sh.position.y = .002; o.add(sh); o.userData.sh = sh;
    H.add(o); return o;
  });
  const RANGE = 1.45, pulse = new Mesh(new SphereGeometry(.035, 20, 20), new MeshBasicMaterial({ color: '#ffe9a0', toneMapped: false })); pulse.visible = false; H.add(pulse);
  const link = [[0, 1], [1, 2], [0, 2]].map(([a, b]) => { const m = new Mesh(new PlaneGeometry(1, .014), new MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = .005; m.renderOrder = 3; H.add(m); return { a, b, m }; });
  const names = ['You', 'Meera', 'Kabir'], chat = [[{ t: 'Where are you?', me: 1 }], [{ t: 'Where are you?' }], [{ t: 'Where are you?' }]];
  function drawChat(i) {
    const c = hc[i].getContext('2d'); c.fillStyle = '#f5eddd'; c.fillRect(0, 0, 432, 936);
    c.fillStyle = '#16130e'; c.font = '58px "Caveat Brush",cursive'; c.fillText('hopper', 28, 110); c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(180, 102, 7, 0, 7); c.fill();
    c.fillStyle = '#ffd84f'; c.save(); c.translate(330, 88); c.rotate(.05); c.fillRect(-64, -30, 140, 58); c.restore(); c.fillStyle = '#16130e'; c.font = '38px "Caveat Brush",cursive'; c.textAlign = 'center'; c.fillText(names[i], 336, 102); c.textAlign = 'left';
    c.fillStyle = '#d9cfba'; c.fillRect(28, 140, 376, 2);
    c.fillStyle = '#6d6453'; c.font = '600 32px "Mona Sans",sans-serif'; const n = near(i).length; c.fillText(n ? (n === 1 ? '1 phone in range' : n + ' phones in range') : 'No phone in range', 28, 184);
    let y = 220; for (const m of chat[i].slice(-4)) { c.font = '650 44px "Mona Sans",sans-serif'; const w = Math.min(400, c.measureText(m.t).width + 44), x = m.me ? 404 - w : 28; c.fillStyle = m.me ? '#16130e' : m.pass ? '#e9dfca' : '#fff'; c.beginPath(); c.roundRect(x, y, w, 84, 22); c.fill(); c.fillStyle = m.me ? '#fff' : m.pass ? '#857a64' : '#16130e'; c.fillText(m.t, x + 20, y + 57); y += 98; if (m.n) { c.font = '500 31px "Mona Sans",sans-serif'; c.fillStyle = '#857a64'; c.textAlign = m.me ? 'right' : 'left'; c.fillText(m.n, m.me ? 400 : 32, y + 8); c.textAlign = 'left'; y += 38; } }
    c.fillStyle = '#fff'; c.beginPath(); c.roundRect(28, 836, 376, 64, 32); c.fill(); c.fillStyle = '#a0957f'; c.font = '500 24px "Mona Sans",sans-serif'; c.fillText('Message', 56, 877);
    ht[i].needsUpdate = true;
  }
  const dist = (a, b) => Math.hypot(hp[a].position.x - hp[b].position.x, hp[a].position.z - hp[b].position.z);
  function near(i) { return [0, 1, 2].filter(j => j !== i && dist(i, j) < RANGE); }
  function path() { const q = [[0]], seen = new Set([0]); while (q.length) { const p = q.shift(), l = p[p.length - 1]; if (l === 2) return p; for (const n of near(l)) if (!seen.has(n)) { seen.add(n); q.push([...p, n]); } } return null; }
  let sending = null; const say = t => { const s = document.querySelector('#hopsay'); if (s) s.textContent = t; };
  function send(text) {
    if (sending) return; chat[0].push({ me: 1, t: text }); const p = path(); drawChat(0);
    if (!p) { chat[0][chat[0].length - 1].n = 'Waiting for a phone'; drawChat(0); say('Nobody is close enough. Drag a phone nearer.'); return; }
    sending = { p, k: 0, t: 0, text }; pulse.visible = true; sound.send(); say(p.length === 3 ? 'Kabir is too far, so Meera’s phone passes it on.' : 'Kabir is close, so it goes straight to him.');
  }
  function layout() { for (const { a, b, m } of link) { const A2 = hp[a].position, B = hp[b].position, d = dist(a, b); m.position.x = (A2.x + B.x) / 2; m.position.z = (A2.z + B.z) / 2; m.rotation.z = -Math.atan2(B.z - A2.z, B.x - A2.x); m.scale.x = d; m.userData.on = d < RANGE; } [0, 1, 2].forEach(drawChat); }
  layout(); document.fonts && Promise.all(['46px "Caveat Brush"', '600 27px "Mona Sans"'].map(f => document.fonts.load(f))).then(() => [0, 1, 2].forEach(drawChat)).catch(() => { });

  /* sentences live in the room and come out of the devices */
  const GAP = 1.04, TW = 7.5, EM = 480, LS = -23; let warmed = false;
  const wordMat = color => new ShaderMaterial({ transparent: true, depthWrite: false, side: 2, uniforms: { map: { value: null }, sx: { value: 0 }, sy: { value: 0 }, k: { value: 1 }, z: { value: 0 }, o: { value: 1 }, c: { value: new Color(color) } },
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform sampler2D map;uniform float sx,sy,o,k,z;uniform vec3 c;varying vec2 v;void main(){vec2 p=vec2(v.x*k-z,v.y)-vec2(sx,sy);if(p.x<0.||p.x>1.||p.y<0.||p.y>1.)discard;float a=texture2D(map,p).a*o;if(a<.004)discard;float y=clamp((v.y-.16)/.62,0.,1.);gl_FragColor=vec4(c*mix(.97,1.12,smoothstep(0.,1.,y)),a);\n#include <colorspace_fragment>\n}' });
  const unit = new PlaneGeometry(1, 1);
  function word(text, color) {
    const m = new Mesh(unit, wordMat(color)), cv = document.createElement('canvas'), w = { m, em: 1 }; m.renderOrder = 5;
    w.draw = () => { const c = cv.getContext('2d'), F = '600 ' + EM + 'px "Mona Sans",sans-serif'; c.font = F; c.letterSpacing = LS + 'px'; const px = Math.ceil(c.measureText(text).width) + 36, k = Math.min(1, 4000 / px); cv.width = Math.ceil(px * k); cv.height = Math.ceil(EM * 1.12 * k); c.scale(k, k); c.font = F; c.letterSpacing = LS + 'px'; c.fillStyle = '#fff'; c.fillText(text, 8, EM * .84); const x = new CanvasTexture(cv); x.anisotropy = ANISO; if (m.material.uniforms.map.value) m.material.uniforms.map.value.dispose(); m.material.uniforms.map.value = x; w.em = px / EM; if (warmed) renderer.initTexture(x); };
    w.draw(); scene.add(m); return w;
  }
  const put = (w, x, base2, z, E) => { w.m.scale.set(w.em * E, 1.12 * E, 1); w.m.position.set(x + w.em * E / 2, base2 + (.84 - .56) * E, z); w.m.userData.E = E; };
  const tuck = (w, side2) => { const b = w.em * w.m.userData.E, P = .24, u = w.m.material.uniforms; w.m.scale.x = b + P; w.m.position.x += side2 * P / 2; u.k.value = (b + P) / b; u.z.value = side2 < 0 ? P / b : 0; };
  /* a, b are in the film's original time (old) */
  const SAY = [
    { k: 'gap', w: ['The world', 'moves fast.'], c: '#fff3e2', a: 0, b: .19 },
    { k: 'gap', w: ['I build so everyone', 'can keep up.'], c: '#ffb35c', a: .29, b: .48 },
    { k: 'gap', w: ['Not a', 'chatbot.'], c: '#fff3e2', a: .58, b: .73 },
    { k: 'gap', w: ['Your phone’s', 'operator.'], c: '#fff3e2', a: .82, b: .97 },
    { k: 'rise', w: ['Safe AI, by default.'], c: '#c9f5ea', a: 2.36, b: 2.6, x: 4.6, y: 2.2, z: -1.15, W: 6.6, max: 1.5 },
    { k: 'rise', w: ['No signal.'], c: '#aeb9cf', a: 4.1, b: 4.24, x: 0, y: .95, z: -2, W: 9, max: 2.9 },
    { k: 'rise', w: ['Stay close,', 'even without internet.'], c: '#ffd23f', a: 4.33, b: 4.5, x: 0, y: .6, z: -2, W: 9.4, max: 2.1 }
  ];
  function setType() {
    for (const q of SAY) {
      if (!q.t) q.t = q.w.map(x => word(x, q.c)); else q.t.forEach(w => w.draw());
      if (q.k === 'gap') { const [l, r2] = q.t, E = Math.min(1.5, (TW - GAP) / (l.em + r2.em)); put(l, -GAP / 2 - l.em * E, .5, -.55, E); put(r2, GAP / 2, .5, -.55, E); tuck(l, 1); tuck(r2, -1); l.bx = l.m.position.x; r2.bx = r2.m.position.x; l.m.userData.s0 = l.m.scale.clone(); r2.m.userData.s0 = r2.m.scale.clone(); q.mid = (r2.em - l.em) * E / 2; }
      else { const E = Math.min(q.max, ...q.t.map(w => q.W / w.em)); q.t.forEach((w, i) => put(w, q.x - w.em * E / 2, q.y + (q.t.length - 1 - i) * E * .8, q.z, E)); }
    }
  }
  setType(); let fontsAt = 0; document.fonts && document.fonts.load('500 480px "Mona Sans"').then(() => { setType(); fontsAt = clock; }).catch(() => { });

  /* reflections: the same objects, upside down under the desk */
  const under = new Group(); under.scale.y = -1; scene.add(under);
  const noLights = o => { const c = o.clone(); const kill = []; c.traverse(x => { if (x.isLight) kill.push(x); }); kill.forEach(x => x.parent.remove(x)); return c; };
  const uA = noLights(A); under.add(uA); const uP = noLights(P2); under.add(uP); const uL = noLights(L); under.add(uL); const uHinge = uL.children.find(c => c.type === 'Group');
  under.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.side = 2; o.renderOrder = 0; } });
  const dimmed = (mat, f) => { const c = mat.clone(); c.uniforms = { ...mat.uniforms }; c.fragmentShader = mat.fragmentShader.replace('gl_FragColor=vec4(c,1.);', `gl_FragColor=vec4(c*(${f}),1.);`); return c; };
  uA.traverse(o => { if (o.isMesh && o.material.isShaderMaterial) o.material = dimmed(scrMat, '.2+.55*(1.-smoothstep(0.,.6,v.y))'); });
  uP.traverse(o => { if (o.isMesh && o.material.isShaderMaterial) o.material = dimmed(hopMat, '.2+.55*(1.-smoothstep(0.,.6,v.y))'); });
  uL.traverse(o => { if (o.isMesh && o.material.isShaderMaterial) o.material = dimmed(lsMat, '.35'); });
  for (const q of SAY) if (q.k === 'gap' || q.x === 0) for (const w of q.t) { const c = w.m.clone(); c.material = w.m.material.clone(); for (const u of ['map', 'sx', 'sy', 'c', 'k', 'z']) c.material.uniforms[u] = w.m.material.uniforms[u]; c.renderOrder = 0; w.r = c; under.add(c); }

  /* contact shadows go in after the reflections are copied, so they are not mirrored */
  const footSh = shade(.72, .72, .36, 1.5, 1.5, .95, .6); footSh.position.set(0, .002, -.1); A.add(footSh); const footSh2 = footSh.clone(); P2.add(footSh2);
  const lapSh = shade(LW, LD, .1, LW + 1.1, LD + 1.1, .9, .65); lapSh.position.set(0, .002, 0); L.add(lapSh);

  /* ---------- camera ---------- */
  /* Mac chapter: each beat looks at a point on the screen (screen units from its centre) from a distance along its normal */
  const MB = (t, x, y, d, s) => { const p = onScreen(x, y, d), l = onScreen(x, y, 0); return { t, p, l, s }; };
  const keys = [ // t (new film time), camera, target, horizontal shift
    { t: 0, p: V(0, .98, 8.4), l: V(0, .9, 0), s: 'hero' },
    { t: .5, p: V(0, 1.0, 8.0), l: V(0, .9, 0), s: 'hero' },
    { t: .99, p: V(0, 1.0, 7.5), l: V(0, .9, 0), s: 'hero' },
    { t: 1.13, p: V(-0.12, 1.0, 4.0), l: V(0, .86, 0), s: .09 },
    { t: 1.26, p: V(-0.12, 1.0, 3.86), l: V(0, .86, 0), s: .09 },
    { t: 1.33, p: V(0.12, 1.0, 4.0), l: V(0, .86, 0), s: -.09 },
    { t: 1.42, p: V(0.12, 1.0, 3.86), l: V(0, .86, 0), s: -.09 },
    { t: 1.49, p: V(-0.12, 1.02, 4.0), l: V(0, .86, 0), s: .09 },
    { t: 1.65, p: V(-0.12, 1.02, 3.86), l: V(0, .86, 0), s: .09 },
    { t: 1.71, p: V(0.12, 1.0, 4.0), l: V(0, .86, 0), s: -.09 },
    { t: 1.88, p: V(0.12, 1.0, 3.86), l: V(0, .86, 0), s: -.09 },
    { t: 2.1, p: V(1.6, 1.4, 6.4), l: V(1.8, .95, 0), s: 0 },
    { t: 2.34, p: V(4.5, 1.7, 8.7), l: V(4.6, 1.42, -.3), s: 0 },
    { t: 2.6, p: V(4.6, 1.65, 8.2), l: V(4.6, 1.42, -.3), s: 0 },
    MB(2.88, 0, -.02, 6.15, 0), MB(3.06, 0, -.03, 5.85, 0),
    MB(3.17, .86, .12, 4.35, 0), MB(3.45, .93, .14, 4.12, 0),      // text right: screen edge at 63%, cards fully in
    MB(3.58, 0, -.35, 4.45, 0), MB(3.77, 0, -.37, 4.22, 0),         // text below: screen ends at 75% of the height
    MB(3.92, -.9, .06, 4.05, 0), MB(4.13, -.96, .06, 3.88, 0),       // text left: screen starts at 37%
    MB(4.29, .23, -.5, 3.05, 0), MB(4.47, .25, -.51, 2.88, 0),       // text below: Pip and the line about him
    MB(4.62, -.9, .06, 4.05, 0), MB(4.8, -.96, .06, 3.88, 0),         // text left: the catch in ChatGPT
    MB(4.95, 0, -.44, 6.0, 0), MB(5.13, 0, -.45, 5.75, 0),           // whole screen: the note about what was held back
    MB(5.28, -.5, .1, 5.0, 0), MB(5.5, -.52, .12, 4.8, 0),            // whole screen: Claude waits for a yes
    MB(5.61, 0, -.35, 4.45, 0), MB(5.85, .05, -.37, 4.18, 0),         // text below: the ladder at the right edge
    { t: S(2.82), p: V(3.62, 1.5, 4.9), l: V(4.62, .92, -.3), s: .19 },
    { t: S(3.5), p: V(4.1, 1.36, 4.75), l: V(4.64, .96, -.3), s: .19 },
    { t: S(4.0), p: V(.4, 1.9, 11.4), l: V(0, 2.1, 0), s: 0 },
    { t: S(4.55), p: V(0, 1.9, 10.9), l: V(0, 1.9, 0), s: 0 },
    { t: HOP0 + .16, p: V(0, 1.15, 7.2), l: V(0, .9, 3), s: 0 },
    { t: HOP0 + .28, p: V(-0.12, 1.0, 7.0), l: V(0, .86, 3), s: .09 },
    { t: HOP0 + .44, p: V(-0.12, 1.0, 6.86), l: V(0, .86, 3), s: .09 },
    { t: HOP0 + .52, p: V(0.12, 1.0, 7.0), l: V(0, .86, 3), s: -.09 },
    { t: HOP0 + .68, p: V(0.12, 1.0, 6.86), l: V(0, .86, 3), s: -.09 },
    { t: HOP0 + .76, p: V(-0.12, 1.02, 7.0), l: V(0, .86, 3), s: .09 },
    { t: HOP0 + .96, p: V(-0.12, 1.02, 6.86), l: V(0, .86, 3), s: .09 },
    { t: HOP0 + 1.04, p: V(0.12, 1.0, 7.0), l: V(0, .86, 3), s: -.09 },
    { t: HOP0 + 1.24, p: V(0.12, 1.0, 6.86), l: V(0, .86, 3), s: -.09 },
    { t: HOP0 + 1.42, p: V(-.7, 1.22, 6.55), l: V(.3, .9, 3), s: .12 },
    { t: S(4.8), p: V(-1.05, 1.3, 6.75), l: V(.42, .92, 3), s: .2 },
    { t: S(6), p: V(-1.2, 1.36, 7.05), l: V(.42, .92, 3), s: .2 }
  ];
  const kc2 = f => curve(keys.map(k => [k.t, f(k)]));
  const cx = kc2(k => k.p.x), cy = kc2(k => k.p.y), cz = kc2(k => k.p.z), lx = kc2(k => k.l.x), ly = kc2(k => k.l.y), lz = kc2(k => k.l.z), cs = kc2(k => k.s === 'hero' ? 0 : k.s), cw = kc2(k => k.s === 'hero' ? 1 : 0);
  /* the lit part of the Mac screen, in its own picture coordinates (0..1, bottom left), for each beat */
  const F = [[2.6, .5, .5, .5, .5, 0], [2.9, .5, .5, .5, .5, 0], [3.06, .5, .5, .5, .5, 0],
    [3.16, .583, .726, .4, .118, .5], [3.46, .583, .726, .4, .118, .5],
    [3.58, .583, .764, .398, .122, .5], [3.78, .583, .764, .398, .122, .5],
    [3.92, .5, .532, .258, .176, .5], [4.14, .5, .532, .258, .176, .5],
    [4.29, .583, .046, .4, .056, .5], [4.47, .583, .046, .4, .056, .5], [4.56, .5, .5, .5, .5, 0], [5.85, .5, .5, .5, .5, 0], [6.25, .5, .5, .5, .5, 0]];
  /* phones: what fills the width in each beat, panning along wide rows: [t, x, y, width] in screen units */
  const TK = [[2.6, 0, 0, 2.77], [3.06, 0, 0, 2.77], [3.17, -.42, .39, 1.25], [3.45, .88, .39, 1.25], [3.58, -.4, .46, 1.25], [3.77, .86, .46, 1.25], [3.92, 0, .06, 1.5], [4.13, 0, .06, 1.5], [4.29, -.35, -.77, 1.35], [4.47, .72, -.77, 1.35], [4.56, 0, .1, 1.5], [4.8, 0, .1, 1.5], [4.95, 0, .05, 2.77], [5.13, 0, .05, 2.77], [5.28, .1, .2, 1.8], [5.5, .1, .2, 1.8], [5.61, .62, -.1, 1.4], [5.85, .72, -.2, 1.4], [6.25, .72, -.2, 1.4]];
  const tk = [1, 2, 3].map(j => curve(TK.map(r => [r[0], r[j]])));
  const fc = [1, 2, 3, 4, 5].map(j => curve(F.map(r => [r[0], r[j]])));
  /* how dark the room is: the device takes the light */
  const moodPts = [[0, 0], [.4, 0], [.9, .25], [2.0, .3], [2.6, .35], [2.86, 1], [5.85, 1], [S(2.82), .55], [S(3.6), .55], [S(3.75), .2], [S(6), .2]];
  const mood = curve(moodPts);

  let W = 1, HH = 1, t = 0, T = 0, mx = 0, my = 0, smx = 0, smy = 0, cut = 1, power = null, last = 0, clock = 0, running = true;
  let q = 1, qNow = 1, restAt = 0, seen = 0, heroShift = 0, flashAt = -9, ready = 0, override = null, lastO = 0;
  const pos = V(), tgt = V();
  function size() { W = innerWidth; HH = innerHeight; renderer.setPixelRatio(Math.max(.75, Math.min(devicePixelRatio || 1, touch ? 2.4 : 2) * qNow)); renderer.setSize(W, HH, false); camera.aspect = W / HH; camera.updateProjectionMatrix(); }
  size(); addEventListener('resize', size);
  addEventListener('pointermove', e => { mx = e.clientX / W - .5; my = e.clientY / HH - .5; }, { passive: true });

  /* Pip's and Momo's sounds land on the frame where they happen in each recording, only when scrolling forward */
  const CUES = {
    pip: [[.05, 'pip:hello']], m3: [[.55, 'pip:tink'], [.6, 'pip:alert']], m4: [[.04, 'pip:boop'], [.1, 'pip:info']], m5: [[.08, 'pip:knock']],
    m6: [[.22, 'pip:rattle'], [.3, 'pip:rattle'], [.42, 'pip:clack'], [.52, 'pip:tink'], [.57, 'pip:tink'], [.62, 'pip:tink'], [.7, 'pip:clatter'], [.77, 'pip:bonk'], [.9, 'pip:grumble']],
    p0: [[.03, 'momo:hello'], [.33, 'momo:pop']], p1: [[.04, 'momo:boing'], [.6, 'momo:pop']], p2: [[.1, 'momo:whoosh'], [.45, 'momo:pop'], [.68, 'pip:tink']], p3: [[.05, 'momo:giggle']]
  };
  const lanes = {};
  function cue(lane, key, k) {
    const L = lanes[lane] || (lanes[lane] = { key: null, k: 0 });
    if (key !== L.key) { L.key = key; L.k = k; return; }
    if (k > L.k && k - L.k < .25) for (const [at, n] of CUES[key] || []) if (L.k < at && k >= at) dispatchEvent(new CustomEvent('cue', { detail: n }));
    L.k = k;
  }
  const macW = x => ramp(x, 2.62, 2.86) * (1 - ramp(x, 5.85, 6.17));
  const hopW = x => ramp(x, HOP0 - .02, HOP0 + .16) * (1 - ramp(x, HOP1 - .3, HOP1 - .02));
  function place() {
    const o = old(t), A0 = W / HH, tall = A0 < .95;
    pos.set(cx(t), cy(t), cz(t)); tgt.set(lx(t), ly(t), lz(t)); let s = cs(t) + cw(t) * heroShift;
    const mw = macW(t), hw = hopW(t);
    if (!tall) {
      const fit = (w, d) => Math.max(1, w * 1.1 / (2 * .268 * A0 * d));
      let g = t < 1.12 ? 1 + (fit(TW, pos.z + .55) - 1) * clamp((1.12 - t) / .13) : t > 2.2 && t < 2.68 ? 1 + (fit(6.9, 9.6) - 1) * clamp(Math.min((t - 2.2) / .14, (2.68 - t) / .1)) : o > 3.8 && o < 4.8 ? 1 + (fit(9.6, 13) - 1) * clamp(Math.min((o - 3.8) / .2, (4.8 - o) / .25)) : 1;
      g = lerp(g, 1, hw); g *= lerp(1, Math.max(1, 1.6 / A0), mw);   // narrow windows: keep the whole Mac screen in view
      if (g > 1) pos.sub(tgt).multiplyScalar(g).add(tgt);
      if (o > 4.6) pos.sub(tgt).multiplyScalar(1 + clamp((o - 4.6) / .2) * clamp(1.95 / A0 - 1, 0, .5)).add(tgt);
    }
    { const gs = SAY.filter(q => q.k === 'gap'); let mid = gs[0].mid; for (let j = 0; j < gs.length - 1; j++) if (o > gs[j].b) mid = MathUtils.lerp(gs[j].mid, gs[j + 1].mid, ease(clamp((o - gs[j].b) / (gs[j + 1].a - gs[j].b)))); heroShift = mid / (2 * (pos.z + .55) * .268 * A0) * -1; }
    let vy = 0;
    if (tall) {
      const z = o < .97 ? 1 : o < 2 ? 1 + .25 * clamp((o - .97) / .14) : o < 2.2 ? 1.25 + .3 * clamp((o - 2) / .2) : o < 2.6 ? 1.7 : o < 2.82 ? 1.7 + .05 * (o - 2.6) / .22 : o < 4.55 ? 1.75 - .75 * clamp((o - 3.7) / .3) : 1 + 1.35 * clamp((o - 4.55) / .25);
      pos.sub(tgt).multiplyScalar(lerp(z, 1.25, hw)).add(tgt);
      vy = o < 1.12 ? -.1 + .03 * clamp((o - .99) / .13) : o < 2 ? -.07 : o < 2.6 ? -.08 : o < 2.82 ? -.08 + .25 * (o - 2.6) / .22 : o < 3.7 ? .17 : o < 4.55 ? .17 - .27 * clamp((o - 3.7) / .3) : -.1 + .34 * clamp((o - 4.55) / .25);
      vy = lerp(vy, -.07, hw);
      if (mw > 0) { // phones: the lit part of the screen fills the width, words go above and below
        const fx = tk[0](t), fy = tk[1](t), fw = tk[2](t), d = Math.max(1.3, fw * 1.08 / (2 * .268 * A0));
        pos.lerp(onScreen(fx, fy, d), mw); tgt.lerp(onScreen(fx, fy, 0), mw); vy = lerp(vy, -.06, mw);
      }
    }
    if (override) { pos.copy(override.p); tgt.copy(override.l); s = override.s || 0; vy = 0; }
    /* the room leans with the cursor; less when the camera is close */
    const k = clamp(pos.distanceTo(tgt) / 8, .08, 1) * (override ? 0 : 1);
    pos.x += smx * .35 * k; pos.y = Math.max(.25, pos.y - smy * .18 * k);
    pos.x += Math.sin(t * 5.3) * .016; pos.y += Math.sin(t * 3.7 + 1) * .011;
    camera.position.copy(pos); camera.lookAt(tgt);
    if (tall) camera.setViewOffset(W, HH, 0, HH * vy, W, HH); else camera.setViewOffset(W, HH, -W * s, 0, W, HH);

    const oq = clamp((clock - Math.max(fontsAt, ready + 1.1)) / 2.1), open0 = still ? 1 : (1 - Math.pow(1 - oq, 4)) * (ready ? 1 : 0);
    SAY.forEach((q, i) => {
      const m = (i ? ease(clamp((o - q.a + .1) / .1)) : open0) * ease(clamp((q.b + .075 - o) / .075)), on = m > .002 && !tall && !override, fade = Math.pow(m, .8);
      q.t.forEach((w, j) => { w.m.visible = on; if (w.r) { w.r.visible = on; w.r.material.uniforms.o.value = .13 * fade; } if (!on) return; const u = w.m.material.uniforms; u.o.value = fade; if (q.k === 'gap') { u.sx.value = (j ? m - 1 : 1 - m) * u.k.value; /* the two halves keep drifting apart as you scroll, so the line is never frozen */ const hp = Math.max(-.6, Math.min(1.6, (o - q.a) / (q.b - q.a))); w.m.position.x = w.bx + (j ? 1 : -1) * hp * .1; const sc = w.m.userData.s0 || (w.m.userData.s0 = w.m.scale.clone()); w.m.scale.copy(sc).multiplyScalar(1 + hp * .025); } else u.sy.value = clamp(m * 1.35 - j * .35) - 1; if (w.r) { w.r.scale.copy(w.m.scale); w.r.position.copy(w.m.position); } });
    });

    const open = ease(clamp((o - 2.12) / .36)); hinge.rotation.x = MathUtils.lerp(Math.PI / 2, -.2, open); uHinge.rotation.x = hinge.rotation.x;
    const away = -7 * ease(clamp((o - 1.95) / .45)); A.position.x = uA.position.x = away; H.visible = false;
    L.position.x = uL.position.x = 4.6 + 8 * ease(clamp((o - 3.72) / .33));
    const pin = ramp(t, HOP0, HOP0 + .15), pout = 0; P2.position.x = uP.position.x = 7 * (1 - pin) - 7 * pout; P2.visible = uP.visible = t > HOP0 - .005;
    A.visible = uA.visible = o < 2.4 || !!override; L.visible = uL.visible = (o > 1.8 && o < 4.1) || !!override;
    return o;
  }

  const fps = location.hash === '#fps' ? document.body.appendChild(Object.assign(document.createElement('pre'), { style: 'position:fixed;left:20px;bottom:20px;z-index:99;font:600 18px monospace;background:#000c;color:#fff;padding:10px;pointer-events:none' })) : null; let ringb = [], worst = 0, slow = 0, probing = false, blockUp = 0;
  function meter(raw) {
    if (raw > 1000) return; ringb.push(raw); if (ringb.length > 90) ringb.shift(); const avg = ringb.reduce((a, b) => a + b, 0) / ringb.length; if (seen++ > 60) { if (raw > worst) worst = raw; if (raw > 25) slow++; }
    /* sharpness only steps down while the camera rests, so nobody sees it change */
    const rest = Math.abs(T - t) < .002;
    /* resting: draw at full sharpness (phones too), so the screens read crisp; moving: the adaptive level keeps it smooth */
    if (rest) { if (!restAt) restAt = clock; } else if (restAt) { restAt = 0; ringb = []; }
    const want = touch ? q : restAt && clock - restAt > .3 ? 1 : q; if (want !== qNow) { qNow = want; size(); }
    if (rest) return;
    if (ringb.length === 90 && avg > 20 && q > (touch ? .85 : .55)) { q *= .84; ringb = []; qNow = q; size(); if (probing) { probing = false; blockUp = clock + 40; } }
    /* and steps back up when a slow moment (loading, a busy machine) has passed: try one notch, keep it only if frames stay smooth */
    else if (ringb.length === 90 && q < 1 && clock > blockUp && Math.max(...ringb) < 19 && avg < 17.4) { if (probing) probing = false; else { q = Math.min(1, q / .84); ringb = []; qNow = q; size(); probing = true; } }
    if (fps && seen % 15 === 0) fps.textContent = (1000 / avg).toFixed(0) + ' fps  worst ' + worst.toFixed(0) + 'ms  slow ' + slow + '  q ' + q.toFixed(2) + '  px ' + renderer.getPixelRatio().toFixed(2) + '  T ' + t.toFixed(2);
  }

  /* wiping the misted glass */
  const ray = new Raycaster(), v2 = new Vector2(); let wet = -99, lastWipe = null;
  function wipeAt(e) {
    if (touch || !ready) return; v2.set(e.clientX / W * 2 - 1, 1 - e.clientY / HH * 2); ray.setFromCamera(v2, camera);
    const h = ray.intersectObject(city)[0]; if (!h || !h.uv) { lastWipe = null; return; }
    const x = h.uv.x * 256, y = (1 - (h.uv.y - .2) / .8) * 128; if (y < 70) { lastWipe = null; return; }
    const r = 15; wx.save(); wx.globalCompositeOperation = 'lighter'; wx.strokeStyle = 'rgba(255,255,255,.55)'; wx.lineWidth = r; wx.lineCap = 'round';
    wx.filter = 'blur(3px)'; wx.beginPath(); if (lastWipe) wx.moveTo(lastWipe[0], lastWipe[1]); else wx.moveTo(x - .1, y); wx.lineTo(x, y); wx.stroke(); wx.restore(); lastWipe = [x, y];
    wipe.needsUpdate = true; wet = clock;
  }
  addEventListener('pointermove', wipeAt, { passive: true });

  function frame(time, newT) {
    if (!running) return;
    T = newT;
    const raw = time - last, dt = Math.min(.05, raw / 1000 || 0); last = time; clock += dt; meter(raw);
    /* Lenis already smooths the wheel, so the film only follows lightly. Native touch scroll gets a little more. */
    const e = still || override ? 1 : 1 - Math.exp(-dt * (touch ? 11 : 24)); t += (T - t) * e; if (Math.abs(T - t) < 1e-5) t = T;
    if (!still) { smx += (mx - smx) * (1 - Math.exp(-dt * 3)); smy += (my - smy) * (1 - Math.exp(-dt * 3)); }
    const o = old(t);
    const intro = still ? 1 : ready ? ramp(clock - ready, .15, 2.1) : 0;
    const want = power === null ? (o > 4.06 ? 1 : 0) : power ? 0 : 1; const c0 = cut;
    if (intro < 1) cut = 1 - intro; else cut += clamp(want - cut, -dt * .9, dt * .7);
    if ((c0 > .5) !== (cut > .5) && intro >= 1) sound.power(cut < .5);
    /* each recording runs across its beat as you scroll: [start, end] in film time */
    if (o < 2.3) { const W = [[1.0, 1.29], [1.31, 1.45], [1.47, 1.665], [1.69, 1.93]], i = o < 1.3 ? 0 : o < 1.46 ? 1 : o < 1.68 ? 2 : 3; phoneClips.show(i); const pk = (o - W[i][0]) / (W[i][1] - W[i][0]); phoneClips.seek(pk); cue('phone', o > .97 && t < MAC0 ? 'p' + i : null, pk); }
    phoneClips.step(dt); lastO = o;
    { if (o > 1.9 && o < 4.1) { const mi = t < 3.5 ? 0 : t < 3.84 ? 1 : t < 4.19 ? 2 : t < 4.55 ? 0 : t < 4.88 ? 3 : t < 5.21 ? 4 : t < 5.55 ? 5 : 6; macClips.show(mi); if (mi >= 3) { const w = [[4.56, 4.84], [4.9, 5.17], [5.23, 5.5], [5.57, 5.9]][mi - 3]; const kk = (t - w[0]) / (w[1] - w[0]); macClips.seek(kk); cue('mac', 'm' + mi, kk); } else cue('mac', t > 4.2 && t < 4.56 ? 'pip' : null, (t - 4.26) / .27); macClips.step(dt); } else if (macClips.now >= 0 && !macClips.list[macClips.now].v.paused) macClips.stop(); }
    if (o > 1.5) macClips.warm();
    if (t > HOP0 - .1) { const k = t - HOP0, W = [[.2, .47], [.49, .715], [.735, .995], [1.015, 1.28]], i = k < .48 ? 0 : k < .725 ? 1 : k < 1.005 ? 2 : 3; hopClips.show(i); hopClips.seek((k - W[i][0]) / (W[i][1] - W[i][0])); hopClips.step(dt); }
    if (o > 3.9) hopClips.warm();
    if (o > .3) phoneClips.warm();
    cityMat.uniforms.time.value = clock; glow.setHSL((.82 + .26 * Math.sin(clock * .5)) % 1, .6, .62);
    if (sending) {
      const s = sending; s.t += dt * 1.1; const a = hp[s.p[s.k]].position, b = hp[s.p[s.k + 1]].position, k = ease(clamp(s.t)); pulse.position.lerpVectors(a, b, k); pulse.position.y = .12 + Math.sin(k * Math.PI) * .28;
      if (s.t >= 1) { const at = s.p[++s.k]; s.t = -.35; hp[at].userData.buzz = clock; hp[at].userData.rip = clock; if (at === 2) { chat[2].push({ t: s.text, n: 'From You, by Bluetooth' }); chat[0][chat[0].length - 1].n = 'Delivered'; drawChat(0); sending = null; pulse.visible = false; say('Delivered, with no internet.'); sound.done(); } else { chat[at].push({ t: 'Passing it on', pass: 1 }); sound.hop(); } drawChat(at); }
    }
    /* phones on the desk: lift while held, buzz and ripple when a message lands */
    for (const ph of hp) {
      const u = ph.userData, held = ph === drag; u.lift += ((held ? 1 : 0) - u.lift) * (1 - Math.exp(-dt * (held ? 14 : 9)));
      const bz = clock - u.buzz; u.body.position.y = u.lift * .16; u.body.rotation.z = bz < .45 ? Math.sin(bz * 70) * .02 * (1 - bz / .45) : 0; u.body.rotation.x = -u.lift * .06;
      u.sh.material.opacity = 1 - u.lift * .5; u.sh.scale.setScalar(1 + u.lift * .35);
      const rp = (clock - u.rip) / .9; u.ripM.visible = rp < 1; if (rp < 1) { u.ripM.scale.setScalar(1 + rp * 2.4); u.ripM.material.opacity = .7 * (1 - rp) * (1 - rp); }
    }
    cityMat.uniforms.cut.value = cut; const lit = 1 - cut, dk = mood(t) * (override ? 0 : 1);
    const wetness = clamp(1 - (clock - wet) / 9); if (wetness > 0 && wetness < 1 && (seen & 3) === 0) { wx.fillStyle = 'rgba(0,0,0,.025)'; wx.fillRect(0, 0, 256, 128); wipe.needsUpdate = true; }
    cityMat.uniforms.mist.value = ramp(clock - ready, .3, 2.6) * (o < 2.3 || o > 4.05 ? 1 : 0);
    const dm = o < .9 ? lerp(1, .55, ease(clamp((o - .4) / .5))) : o < 3.75 ? .55 : lerp(.55, 1, clamp((o - 3.75) / .2));
    const dm2 = dm * lerp(1, .32, dk) * (.15 + .85 * intro);
    cityMat.uniforms.dim.value = dm2; mirror.material.uniforms.dim.value = dm2 * 1.3;
    const fl = Math.exp(-(clock - flashAt) * 3.2) * (clock - flashAt < 3 ? 1 : 0);
    {
      key.intensity = (18 + 50 * lit) * lerp(1, .3, dk) * intro; rim.intensity = (3 + 8 * lit) * lerp(1, .5, dk); scene.environmentIntensity = (.15 + .8 * lit) * lerp(1, .45, dk) * (.3 + .7 * intro); amb.intensity = .4 * lerp(1, .55, dk);
      const inHop = ramp(t, HOP0, HOP0 + .1); spill.position.z = inHop > 0 ? 3.75 : .75; spill.color.copy(glow); spill.intensity = Math.max(2.6 * clamp((2.3 - o) / .25), 2.4 * inHop) * intro; lamp.intensity = cut * 3.5 * Math.max(clamp((o - 4.5) / .25), inHop);
      const open = ease(clamp((o - 2.12) / .36)); ll.intensity = open * (2.4 + 2.2 * dk + 9 * fl) * clamp((3.95 - o) / .2); ll.color.setRGB(lerp(.56, 1, fl), lerp(.85, .55, fl), lerp(1, .3, fl));
      side.intensity = 26 * dk * clamp((4.1 - o) / .2) * open;
      deskMat.opacity = .6 + .12 * dk;
      lsMat.uniforms.lift.value = 1 + .5 * fl;
      { const f = lsMat.uniforms.f.value; for (let j = 0; j < 4; j++) f[j] = fc[j](t); lsMat.uniforms.amt.value = fc[4](t); }
      hp.forEach(o2 => { o2.userData.ring.material.opacity = .28 * cut; }); link.forEach(({ m }) => { m.material.opacity += ((m.userData.on ? .75 * cut : 0) - m.material.opacity) * .2; });
      hero.rotation.y = uA.children[0].rotation.y = smx * .25 + spin.a;
      if (!spin.held) { spin.v += (-spin.a * 40 - spin.v * 9) * dt; spin.a += spin.v * dt; }
      place(); renderer.render(scene, camera);
    }
  }

  /* hero phone: drag it to turn it round, it springs back */
  const spin = { a: 0, v: 0, held: false, x: 0 };
  const hitHero = e => { if (old(t) > .8 || override) return false; v2.set(e.clientX / W * 2 - 1, 1 - e.clientY / HH * 2); ray.setFromCamera(v2, camera); return ray.intersectObject(hero, true).length > 0; };
  addEventListener('pointerdown', e => { if (touch || e.button || e.target.closest('a,button,input,label,dialog')) return; if (!hitHero(e)) return; spin.held = true; spin.x = e.clientX; spin.v = 0; document.documentElement.classList.add('spinning'); e.preventDefault(); });
  addEventListener('pointermove', e => { if (spin.held) { spin.a = clamp(spin.a + (e.clientX - spin.x) * .012, -Math.PI * 1.1, Math.PI * 1.1); spin.x = e.clientX; } else if (!touch) { const g = hitHero(e); if (g !== spin.g) { spin.g = g; document.documentElement.classList.toggle('grab', g); } } }, { passive: true });
  addEventListener('pointerup', () => { if (spin.held) { spin.held = false; document.documentElement.classList.remove('spinning'); } });

  /* drag the Hopper phones */
  const table = new Plane(new Vector3(0, 1, 0), 0), hit = V(); let drag = null; const off = V();
  const aim = e => { v2.set(e.clientX / W * 2 - 1, 1 - e.clientY / HH * 2); ray.setFromCamera(v2, camera); };
  const pick = e => { if (old(t) < 4.7) return null; aim(e); const r = ray.intersectObjects(hp, true).find(x => x.object.geometry.type !== 'RingGeometry' && x.object.renderOrder !== 2); if (!r) return null; let o = r.object; while (o && o.userData.i === undefined) o = o.parent; return o; };
  const stage = document.querySelector('#hopper .stage');
  stage.addEventListener('pointerdown', e => { if (e.target.closest('button,a,p,h2,label')) return; const o = pick(e); if (!o) return; drag = o; ray.ray.intersectPlane(table, hit); off.copy(o.position).sub(V(hit.x, 0, hit.z - H.position.z)).setY(0); stage.setPointerCapture(e.pointerId); stage.classList.add('drag'); e.preventDefault(); });
  stage.addEventListener('pointermove', e => { if (!drag) { stage.classList.toggle('can', e.pointerType === 'mouse' && !!pick(e)); return; } aim(e); if (!ray.ray.intersectPlane(table, hit)) return; drag.position.x = clamp(hit.x + off.x, -1.4, 1.75); drag.position.z = clamp(hit.z - H.position.z + off.z, -1.1, .8); layout(); });
  const drop = () => { drag = null; stage.classList.remove('drag'); }; stage.addEventListener('pointerup', drop); stage.addEventListener('pointercancel', drop);
  stage.addEventListener('touchmove', e => { if (drag) e.preventDefault(); }, { passive: false });

  /* build every material and upload every picture before the visitor sees anything */
  const all = [], texs = new Set();
  scene.traverse(o => { if (!o.visible) { all.push(o); o.visible = true; } if (o.material) for (const m of [].concat(o.material)) { for (const k in m) if (m[k] && m[k].isTexture) texs.add(m[k]); if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k].value; if (v && v.isTexture) texs.add(v); } } });
  camera.position.set(2, 3, 14); camera.lookAt(2, .5, 0); camera.updateMatrixWorld();
  texs.forEach(x => { if (!x.isVideoTexture && x.image) renderer.initTexture(x); });
  renderer.compile(scene, camera); renderer.render(scene, camera); warmed = true;
  all.forEach(o => { o.visible = false; });
  const wake = () => { phoneClips.wake(); }; addEventListener('pointerdown', wake, { once: true }); addEventListener('keydown', wake, { once: true });

  /* the colour looks tint the city outside the window only */
  const GRADE = { night: [0, 1, 1, 1], paper: [.85, 1.1, .85, .6], dusk: [.8, .5, .7, 1.3], clay: [.75, 1.25, .7, .45], moss: [.7, .7, 1.15, .6] };
  const grade = t => { const g = GRADE[t] || GRADE.night; cityMat.uniforms.ga.value = g[0]; cityMat.uniforms.gt.value.setRGB(g[1], g[2], g[3]); };
  addEventListener('look', e => grade(e.detail)); grade(document.documentElement.dataset.theme);
  return {
    frame, send, layout,
    get t() { return t; },
    start() { if (!ready) { ready = clock || .001; } },
    nudge(i, dx, dz) { hp[i].position.x = clamp(hp[i].position.x + dx, -1.4, 1.75); hp[i].position.z = clamp(hp[i].position.z + dz, -1.5, 1.1); hp[i].userData.buzz = clock; layout(); },
    spread() { hp[0].position.set(-1.25, 0, .55); hp[1].position.set(.05, 0, -.95); hp[2].position.set(1.3, 0, .55); layout(); },
    reset() { hp.forEach((o, i) => o.position.set(home[i][0], 0, home[i][1])); layout(); }, power(v) { power = v; },
    flash() { flashAt = clock; },
    run(v) { if (v && !running) { running = true; last = performance.now(); phoneClips.wake(); } if (!v && running) { phoneClips.stop(); macClips.stop(); hopClips.stop(); } running = v; },
    jump(v) { T = t = v; cut = old(v) > 4.06 ? 1 : 0; },
    shot(p, l, s) { override = p ? { p: V(...p), l: V(...l), s } : null; },
    renderer, hp
  };
}
