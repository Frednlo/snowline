// Winter villages on the banks of the home course. Asset credits are in licenses/Chalets.txt.
const Chalets = (() => {
  // Course station, side, setback past the piste, building, width/depth scale,
  // height scale, yaw from uphill, and mesh index.
  const enabled = /*__CHALETS_ENABLED__*/ false;
  const SITE = [
    // West bank. The main lodge and clock house bracket the street entrance.
    [70,-1,10,2,.70,.78,1.38,1], [94,-1,13,1,1.31,1.24,1.49,0],
    [114,-1,11,0,.97,1.04,1.58,2], [128,-1,11,0,.90,1.06,1.50,3],
    [144,-1,12,1,1.10,1.18,1.43,4], [163,-1,12,0,.98,1.04,1.51,6],
    [179,-1,12,1,1.10,1.16,1.55,5], [196,-1,11,0,.93,1.03,1.48,3],
    [211,-1,10,0,.94,.95,1.51,1], [232,-1,11,1,1.06,1.10,1.46,4],
    [249,-1,12,0,.91,.94,1.45,6], [265,-1,12,0,.89,.91,1.54,2],
    // Houses across the main street face the piste-side row.
    [80,-1,39,0,.96,1.00,-1.44,6], [95,-1,40,0,.96,1.03,-1.49,3],
    [111,-1,40,1,1.04,1.12,-1.51,4], [129,-1,39,0,.88,.96,-1.46,1],
    [157,-1,40,1,1.18,1.20,-1.55,0], [180,-1,39,0,.95,1.05,-1.47,2],
    [195,-1,40,0,.94,1.01,-1.54,6], [214,-1,38,1,1.08,1.10,-1.48,5],
    [232,-1,40,0,.87,.91,-1.52,1], [250,-1,37,0,.92,1.02,-1.48,3],
    // A short uphill lane climbs behind the square.
    [119,-1,64,0,.88,.98,1.51,2], [133,-1,60,0,.87,.96,1.44,6],
    [150,-1,65,1,1.10,1.20,1.48,5], [168,-1,64,0,.89,.98,1.53,1],
    // East bank. A shorter parallel street is visible across the piste.
    [113,1,12,0,.88,.96,1.41,1], [134,1,13,1,1.22,1.16,1.52,4],
    [155,1,13,0,.94,1.02,1.53,6], [171,1,13,0,.88,1.00,1.45,3],
    [186,1,13,1,1.09,1.16,1.50,0], [209,1,12,0,.96,1.02,1.55,2],
    [225,1,11,1,1.04,1.08,1.56,5], [246,1,12,0,.93,.99,1.50,6],
    [261,1,10,2,.80,.82,1.53,1],
    [126,1,39,0,.90,.98,-1.45,2], [142,1,41,0,.96,1.04,-1.49,6],
    [159,1,39,1,1.06,1.16,-1.43,5], [181,1,39,0,.87,.95,-1.50,1],
    [200,1,39,1,1.04,1.14,-1.48,4], [218,1,40,0,.94,1.00,-1.48,3],
    [238,1,38,0,.90,1.01,-1.52,6],
  ];
  // Name, wall and mesh dimensions, horizontal and vertical scale, and where roof snow starts.
  // The low cottage and the red lodge need more lift than the taller scans to match the 1.76 m skier.
  const shapes = [
    ['red-lodge',    4.97, 2.06, 5.73, 3.54, 4.95, 1.16, 1.50, 2.04],
    ['snow-cottage', 2.98, 2.14, 3.77, 2.82, 4.15, 1.30, 1.60, 1.52],
    ['clock-house',  3.11, 3.32, 3.55, 4.35, 9.77, 1.10, 1.18, 3.55],
    ['green-inn',    3.24, 3.64, 3.90, 5.15, 8.81, 1.15, 1.22, 4.45],
    ['timber-inn',   3.82, 2.82, 4.56, 3.48, 7.62, 1.22, 1.32, 3.36],
    ['stone-hall',   4.04, 3.71, 5.10, 4.73, 8.20, 1.16, 1.25, 3.10],
    ['gable-house',  2.47, 2.59, 4.38, 4.04, 7.49, 1.20, 1.27, 3.25],
  ];
  // Packed-snow streets in course coordinates: bank, half-width, station/setback pairs.
  const streets = [
    [-1, 3.8, [[71,24],[94,26],[126,25],[139,25],[151,26],[184,25],[220,25],[255,24],[266,22]]],
    [-1, 2.6, [[80,4],[80,16],[83,25]]],
    [-1, 2.8, [[145,25],[145,40],[144,53]]],
    [-1, 2.5, [[112,53],[133,51],[152,51],[172,52]]],
    [1, 3.2, [[116,25],[141,26],[173,26],[198,25],[231,25],[255,23]]],
    [1, 2.4, [[123,4],[123,14],[122,25]]],
  ];
  const firstStation = Math.min(...SITE.map(site => site[0]));
  const lastStation = Math.max(...SITE.map(site => site[0]));
  let layoutKey, layoutLoop, gfx, models, lightPipe, streetPipe, footMat, stoneMat, streetLines = [], passages = [];
  let streetMeshes = [];
  let buildings = [];
  const isHome = () => enabled && Course.seed === 261111 && Course.style === 'hanyan';

  function point(h, u, w) { return [h.x + h.c * u + h.n * w, h.z - h.n * u + h.c * w]; }
  function layout() {
    if (Course.segs === layoutKey && Course.loop === layoutLoop) return buildings;
    layoutKey = Course.segs; layoutLoop = Course.loop;
    if (gfx) for (const b of buildings) {
      for (const mesh of [b.foundation, b.bay]) if (mesh) for (const p of mesh.parts) { gfx.destroyBuffer(p.vb); gfx.destroyBuffer(p.ib); }
      if (b.light) { gfx.destroyBuffer(b.light.vb); gfx.destroyBuffer(b.light.ib); }
    }
    if (gfx) for (const street of streetMeshes) { gfx.destroyBuffer(street.vb); gfx.destroyBuffer(street.ib); }
    buildings = [];
    streetLines = [];
    passages = [];
    streetMeshes = [];
    if (!isHome()) return buildings;
    const bankX = (s,side,setback) => { const c=Course.at(s,{}); return c.cx+side*(c.hw+setback); };
    function place(i,s,side,x,type,widthScale,heightScale,yaw,shape) {
      const [model, wallX, wallZ, roofX, roofZ, height, modelWidth, modelHeight, snowline] = shapes[shape];
      const sx = widthScale * modelWidth, sy = heightScale * modelHeight;
      const z = -s, ox = wallX * sx, oz = wallZ * sx, rx = roofX * sx, rz = roofZ * sx;
      const h = { i, s, side, x, z, type, sx, sy, model, yaw, c: Math.cos(yaw), n: Math.sin(yaw),
        ox, oz, rx, rz, height: height * sy, snowline, lo: Infinity, hi: -Infinity };
      let need = 0;
      for (const u of [-rx,0,rx]) for (const w of [-rz,0,rz]) {
        const [px,pz]=point(h,u,w), c=Course.at(-pz,{});
        need=Math.max(need,c.hw+1.4-side*(px-c.cx));
      }
      h.x+=side*need;
      for (const w of [-oz, 0, oz]) for (const u of [-ox, 0, ox]) {
        const [px, pz] = point(h, u, w), y = Course.height(px, pz, 0.5);
        h.lo = Math.min(h.lo, y); h.hi = Math.max(h.hi, y);
      }
      h.y = h.hi - 0.16;
      buildings.push(h);
      return h;
    }
    for (let i = 0; i < SITE.length; i++) {
      const [s, side, setback, type, sx, sy, angle, shape] = SITE[i];
      // The widest roof overhang still leaves several metres clear at the edge of the piste.
      place(i,s,side,bankX(s,side,setback),type,sx,sy,-side * angle,shape);
    }
    streetLines = streets.map(([side,width,waypoints]) => ({width, points:waypoints.map(([s,d])=>[bankX(s,side,d),-s])}));
    passages = streetLines.flatMap(({width,points}) => points.slice(1).map(([tx,tz],i) => {
      const [x,z] = points[i], dx=tx-x, dz=tz-z;
      return {x,z,dx,dz,w:width,inv:1/(dx*dx+dz*dz)};
    }));
    return buildings;
  }

  function treeExcluded(x, z, radius) {
    const pad = Math.max(2.15, radius);
    if (-z < firstStation - 16 - pad || -z > lastStation + 16 + pad || !isHome()) return false;
    const houses = layout();
    for (const h of houses) {
      const dz = z - h.z, dx = x - h.x;
      const span = h.rx + h.rz + pad + 3.15;
      if (Math.abs(dz) > span || Math.abs(dx) > span) continue;
      const u = dx * h.c - dz * h.n, w = dx * h.n + dz * h.c;
      if (Math.abs(u) < h.rx + pad + .5 && Math.abs(w) < h.rz + pad + (w>0?2.1:.6)) return true;
    }
    for (const l of passages) {
      const dx=x-l.x, dz=z-l.z, t=sat((dx*l.dx+dz*l.dz)*l.inv);
      if ((dx-t*l.dx)**2+(dz-t*l.dz)**2<(l.w+pad)**2) return true;
    }
    return false;
  }

  function lapAt(z) {
    const l = Course.loop, s = -z;
    if (!l || s < l.Bc) return 0;
    const n = s < l.B ? 0 : Math.floor((s - l.A) / l.L);
    return n + (s - n * l.L >= l.Bc ? 1 : 0);
  }

  function hit(x, y, z, out) {
    if (!models || !isHome()) return false;
    const lap = lapAt(z), l = Course.loop;
    const dx = lap ? l.dX * lap : 0, dy = lap ? l.dY * lap : 0, dz = lap ? -l.L * lap : 0;
    for (const h of layout()) {
      const a = x - dx - h.x, b = z - dz - h.z;
      if (Math.abs(a) > h.ox + h.oz + .56 || Math.abs(b) > h.ox + h.oz + .56 || y < h.lo + dy - 1 || y > h.y + dy + h.height + .2) continue;
      let u = a * h.c - b * h.n, w = a * h.n + b * h.c;
      const rx = h.ox + .28, rz = h.oz + .28, ex = rx - Math.abs(u), ez = rz - Math.abs(w);
      if (ex <= 0 || ez <= 0) continue;
      const nu = ex < ez ? Math.sign(u) || 1 : 0, nw = nu === 0 ? (Math.sign(w) || 1) : 0;
      if (nu) u = rx * nu; else w = rz * nw;
      const p = point(h, u, w);
      out.x = p[0] + dx; out.z = p[1] + dz;
      out.nx = h.c * nu + h.n * nw; out.nz = -h.n * nu + h.c * nw;
      return true;
    }
    return false;
  }

  function bytes(el) { return Uint8Array.fromBase64 ? Uint8Array.fromBase64(el.textContent) : Uint8Array.from(atob(el.textContent), c => c.charCodeAt(0)); }
  async function loadMaterial(name, surface, base, roughness, bump) {
    const [tAlb,tNrm,tOrm] = await Promise.all(['diff','nor_gl','arm'].map(channel => {
      return GLB.imageTexture(gfx,new Blob([bytes(document.getElementById(name+'_'+channel))],{type:'image/jpeg'}),true);
    }));
    return {tAlb,tNrm,tOrm,surface,base,pbr:[roughness,0,.63,bump]};
  }
  function foundation(h) {
    const a=h.ox-.05,b=h.oz-.02,y=h.lo-h.y-.65, top=.025;
    const V=[], I=[];
    const corners=[[-a,-b],[-a,b],[a,b],[a,-b]];
    for(let side=0;side<4;side++){
      const [x,z]=corners[side], [tx,tz]=corners[(side+1)%4];
      const width=Math.hypot(tx-x,tz-z), nx=-(tz-z)/width, nz=(tx-x)/width, k=V.length/8;
      const uv=side*.37;
      V.push(x,top,z,nx,0,nz,uv,0, tx,top,tz,nx,0,nz,uv+width/4.8,0,
             x,y,z,nx,0,nz,uv,(top-y)/4.8, tx,y,tz,nx,0,nz,uv+width/4.8,(top-y)/4.8);
      I.push(k,k+2,k+1,k+1,k+2,k+3);
    }
    const i=V.length/8;
    for (const [x,z] of corners) V.push(x,top,z,0,1,0,x/4.8,z/4.8);
    I.push(i,i+1,i+2,i,i+2,i+3);
    return GLB.mesh(gfx, V,I,{...footMat,surface:[2,.31/h.sx,.31/h.sy,stoneMat.surface[3]]});
  }

  function rectangle(V,I,side,edge,left,right,low,high,u0,u1,v0,v1) {
    const point = (u,y) => side === 0 ? [u,y,edge,0,0,1] : side === 1 ? [edge,y,-u,1,0,0] : side === 2 ? [-u,y,-edge,0,0,-1] : [-edge,y,u,-1,0,0];
    const f=V.length/8;
    V.push(...point(left,low),u0,v0,...point(right,low),u1,v0,...point(left,high),u0,v1,...point(right,high),u1,v1);
    I.push(f,f+1,f+2,f+1,f+3,f+2);
  }

  // The lodges have a lower floor on the downhill side. Larger bays use mullions, wood frames and stone sills.
  function lowerBays(h) {
    if(h.type===2 || h.y-h.lo<1.40) return null;
    const W=[],F=[],S=[],wi=[],fi=[],si=[];
    function sill(side,wall,d,half,y) {
      const depth=.14, width=half+.13;
      const pt = (u,v) => side===0?[u,y,v]:side===1?[v,y,-u]:side===2?[-u,y,-v]:[-v,y,u];
      const k=S.length/8, u0=d-width,u1=d+width;
      S.push(...pt(u0,wall),0,1,0,u0,0,...pt(u0,wall+depth),0,1,0,u0,1,
        ...pt(u1,wall),0,1,0,u1,0,...pt(u1,wall+depth),0,1,0,u1,1);
      si.push(k,k+1,k+2,k+2,k+1,k+3);
      rectangle(S,si,side,wall+depth,u0,u1,y-.10,y,0,1,0,1);
    }
    function bay(side,wall,d,half,low,high,id,panes) {
      rectangle(F,fi,side,wall,d-half-.086,d+half+.086,low-.10,high+.095,0,1,0,1);
      sill(side,wall,d,half,low-.067);
      for(let part=0;part<panes;part++) {
        const a=d-half+2*half*part/panes+.029, b=d-half+2*half*(part+1)/panes-.029;
        rectangle(W,wi,side,wall+.014,a,b,low+.024,high-.028,id+.035+part*.26,id+.22+part*.26,.05,.95);
      }
    }
    for(let side=0;side<4;side++) {
      const face=side%2?h.ox:h.oz, span=side%2?h.oz:h.ox;
      const wall=face-.013;
      function exposed(d,half,y) {
        for(const u of [d-half,d,d+half]) {
          const t=side===0?[u,wall+.19]:side===1?[wall+.19,-u]:side===2?[-u,-wall-.19]:[-wall-.19,u];
          const [x,z]=point(h,...t);
          if (Course.height(x,z,.5)>h.y+y-.16) return false;
        }
        return true;
      }
      const large=h.type===1 && h.i%3!==1, id=15+side*5;
      if(large&&exposed(0,span*.51,-.12)) sill(side,wall,0,span-.17,-.12);
      for (let k=-1;k<=1;k++) {
        const d=k*span*.61, half=large ? Math.min(.91,span*.225) : .44+.06*(h.i%4);
        const high=large?-.35:-.49, low=high-(large?1.18:.87);
        if (exposed(d,half,low)) bay(side,wall,d,half,low,high,id+k+1,large?3:2);
      }
      if(large && exposed(0,.77,-2.87)) bay(side,wall,0,.77,-2.87,-2.03,id+3,2);
    }
    if(!wi.length && !si.length) return null;
    const dark={parts:[]};
    if(fi.length) dark.parts.push(...GLB.mesh(gfx,F,fi,{base:[.088,.054,.031,1],pbr:[.68,0,0,0]}).parts);
    if(wi.length) dark.parts.push(...GLB.mesh(gfx,W,wi,{base:[.038,.047,.061,1],pbr:[.25,0,0,0],window:true}).parts);
    if(si.length) dark.parts.push(...GLB.mesh(gfx,S,si,{...stoneMat,base:[.94,.98,1.05,1]}).parts);
    return dark;
  }

  function lightGround(h) {
    const V=[], I=[], step=.65, n=22, rz=h.oz+.85;
    for(let j=0;j<=n;j++) for(let i=0;i<=n;i++){
      const u=(i-n*.5)*step,w=(j-n*.5)*step+rz,[x,z]=point(h,u,w);
      const y=Course.height(x,z,.5)+.085-h.y;
      V.push(x-h.x,y,z-h.z,u,w-rz, y+1.55);
    }
    for(let j=0;j<n;j++) for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+n+1;I.push(a,b,a+1,a+1,b,b+1);}
    return {vb:gfx.buffer(new Float32Array(V),'vertex'),ib:gfx.buffer(new Uint32Array(I),'index'),count:I.length};
  }

  function makeStreet({width, points}) {
    const V=[], I=[], across=12, [x,z]=points[0];
    const tangents=points.slice(1).map(([x1,z1],i)=>{
      const [x0,z0]=points[i], dx=x1-x0, dz=z1-z0, length=Math.hypot(dx,dz);
      return {length, right:[-dz/length,dx/length]};
    });
    const total=tangents.reduce((sum,{length})=>sum+length,0);
    let along=0, rows=0;
    for (const [i,{length,right}] of tangents.entries()) {
      const from=points[i], to=points[i+1], steps=Math.ceil(length/.54);
      const before=tangents[i-1]?.right || right, after=tangents[i+1]?.right || right;
      const edge0=v3.norm([right[0]+before[0],right[1]+before[1],0]);
      const edge1=v3.norm([right[0]+after[0],right[1]+after[1],0]);
      for (let j=i ? 1 : 0;j<=steps;j++) {
        const t=j/steps, center=[lerp(from[0],to[0],t),lerp(from[1],to[1],t)];
        const edge=[lerp(edge0[0],edge1[0],t),lerp(edge0[1],edge1[1],t)];
        const dist=along+length*t;
        for (let k=0;k<=across;k++) {
          const u=k/across*2-1, px=center[0]+edge[0]*width*u, pz=center[1]+edge[1]*width*u;
          const y=Course.height(px,pz,.5)+.105;
          V.push(px-x,y,pz-z,u,dist);
        }
        if (rows) for (let k=0;k<across;k++) {
          const a=(rows-1)*(across+1)+k, b=a+across+1;
          I.push(a,b,a+1,a+1,b,b+1);
        }
        rows++;
      }
      along+=length;
    }
    return {x,z,total,vb:gfx.buffer(new Float32Array(V),'vertex'),ib:gfx.buffer(new Uint32Array(I),'index'),count:I.length};
  }

  function initStreets() {
    streetPipe=gfx.pipeline({
      name:'villageStreet', lib:[SL.common,SL.hash,SL.noise,SL.fog,SL.shadow],
      buffers:[{attrs:[['pos','vec3f'],['uv','vec2f']]}],
      cull:'none', blend:'alpha', depthWrite:false,
      varyings:{wp:'vec3f', uv:'vec2f'}, uniforms:{off:'vec4f'}, textures:{tSky:'2d',tShadow:'shadow'},
      vs:`fn vert(a: VIn) -> VOut {
        var v: VOut; v.wp=a.pos+M.off.xyz; v.uv=a.uv; v.clip=U.viewProj*vec4f(v.wp,1.0); return v;
      }`,
      fs:`fn frag(v: VOut) -> FOut {
        var o: FOut;
        let u: f32 = v.uv.x;
        let taper: f32 = smoothstep(0.0,4.0,min(v.uv.y,M.off.w-v.uv.y));
        let grain: f32 = vnoise2(v.uv * vec2f(10.0,1.7));
        let edge: f32 = 1.0 - smoothstep(0.66,1.0,abs(u)+(grain-0.5)*0.14);
        let tracks: f32 = 1.0-smoothstep(0.03,0.20,abs(abs(u+0.025*sin(v.uv.y*.32))-0.44));
        let light: vec3f = U.ambSky.rgb * 0.92 + U.sunCol.rgb * max(U.sunDir.y,0.0) * shadowAt(v.wp,0.0019) + U.twi.rgb * 0.8;
        let packed: vec3f = light * vec3f(0.39,0.41,0.43) * (0.9 + grain*0.19 - tracks*0.18);
        o.color=vec4f(applyFog(packed,v.wp), edge*taper*(0.65 + tracks*0.23));
        return o;
      }`,
    });
  }

  function initLight() {
    lightPipe=gfx.pipeline({
      name:'chaletLight',lib:[SL.common], buffers:[{attrs:[['pos','vec3f'],['p','vec3f']]}],
      cull:'none', blend:'add', depthWrite:false, depthFunc:'lequal', varyings:{p:'vec3f'},
      uniforms:{off:'vec4f'}, textures:{},
      vs:`fn vert(a: VIn) -> VOut {
        var v: VOut; v.clip = U.viewProj * vec4f(a.pos+M.off.xyz,1.0); v.p=a.p; return v;
      }`,
      fs:`fn frag(v: VOut) -> FOut {
        var o: FOut;
        let dir: f32 = smoothstep(-0.65,0.35,v.p.y);
        let d1: vec2f = v.p.xy - vec2f(-1.95,0.87);
        let d2: vec2f = v.p.xy - vec2f(1.6,0.42);
        let r1: f32 = dot(d1,d1 * vec2f(0.36,1.0));
        let r2: f32 = dot(d2,d2 * vec2f(0.39,1.0));
        let fall: f32 = (0.83*exp(-r1*0.26)+0.70*exp(-r2*0.24))*dir / (1.0+abs(v.p.z)*0.32);
        let ground: f32 = 0.91 + sin(v.p.x*1.7 + v.p.y*1.91) * sin(v.p.y*2.3) * 0.09;
        let edge: f32 = ground*(1.0-smoothstep(4.0,6.2,abs(v.p.x)))*(1.0-smoothstep(3.1,5.8,v.p.y));
        o.color=vec4f(vec3f(1.0,0.51,0.24)*(fall*M.off.w*edge),0.0); return o;
      }`,
    });
  }

  async function init(g) {
    if (!enabled) return;
    const asset = document.getElementById('christmas-village');
    if (!asset) return;  // other game bundles do not include the web models
    gfx = g;
    stoneMat = await loadMaterial('stone_wall',[2,.31,.31,.23],[.86,.96,1.16,1],.99,.62);
    footMat = {...stoneMat, base:[.85,.91,1.00,1]};
    const village = await GLB.parse(gfx, bytes(asset).buffer, {emissive:true, mips:true});
    const loaded = new Map();
    for (const [name] of shapes) {
      const parts = village.parts.filter(part => part.nodeName === name);
      if (!parts.length) throw new Error('Missing village building ' + name);
      loaded.set(name, {parts});
    }
    initLight();
    initStreets();
    models = loaded;
  }

  function each(R, range, fn, cameraCull = true) {
    if (!models || !isHome()) return;
    const [cx,cy,cz] = R.cam.pos, o=R.origin, l=Course.loop, k=lapAt(cz);
    for (let lap=Math.max(0,k-1);lap<=k+(l?1:0);lap++) for (const h of layout()) {
      if (lap && h.s < l.Bc-l.L) continue;
      const x=h.x+(lap?lap*l.dX:0),y=h.y+(lap?lap*l.dY:0),z=h.z-(lap?lap*l.L:0);
      if (Math.abs(cz-z)>range || Math.abs(cx-x)>range || Math.abs(cy-y)>range) continue;
      const v=[x-cx,y-cy+h.height*.5,z-cz], f=R.cam.fwd, r=R.cam.right, u=R.cam.up;
      const depth=v3.dot(v,f), pad=Math.hypot(h.rx,h.rz,h.height*.5)+3, t=Math.tan(R.cam.fovY*.5);
      if (cameraCull && (depth < -pad || Math.abs(v3.dot(v,r)) > Math.max(0,depth)*t*(R.W/R.H)+pad ||
          Math.abs(v3.dot(v,u)) > Math.max(0,depth)*t+pad)) continue;
      if (!cameraCull && depth < -32) continue;
      fn(h,models.get(h.model),x-o[0],y-o[1],z-o[2]);
    }
  }
  function matrix(h,x,y,z) {
    const {c,n,sx,sy}=h;
    return [c*sx,0,-n*sx,0,0,sy,0,0,n*sx,0,c*sx,0,x,y,z,1];
  }
  function landMatrix(h, x, y, z) { return [h.c,0,-h.n,0,0,1,0,0,h.n,0,h.c,0,x,y,z,1]; }

  function illumination(skyLights, storm = 0) {
    const dusk = smooth(.04,.89,skyLights);
    const lamps = lerp(dusk, 1, storm);
    return { dusk, window: .89 + .57*lamps, fixture: .37 + .63*lamps, spill: .27 + .73*lamps };
  }

  function draw(R) {
    const power=illumination(Sky.lights, Weather.storm), l=power.dusk;
    each(R,380,(h,m,x,y,z)=>{
      const mat=matrix(h,x,y,z);
      const tint=.94+.11*Math.sin(h.i*2.39), lamp=power.window*(1.32+.19*Math.cos(h.i*4.1));
      const glow=[lamp,lamp*(.62+.04*Math.sin(h.i)),lamp*(.30+.05*Math.cos(h.i*2.31)),h.i*1.37+1];
      const fz=h.oz+.41;
      const fixture=[x+h.n*fz,y+1.7*h.sy,z+h.c*fz,power.fixture*(h.type===2?1.2:2.3)];
      const env=[tint,tint*.99,tint*.96,.008+.15*l], weather=h.i*.163;
      const emissive=mat=>mat.emission || mat.window ? glow : null;
      const winter=[1.24,h.snowline,.95+.05*Math.sin(h.i*1.31),weather];
      GLB.draw(m,mat,R.shadowTex,Sky.lut,env,emissive,fixture,0,winter);
      if (!h.foundation) h.foundation=foundation(h);
      const ground=landMatrix(h,x,y,z);
      // The cut-stone caps and sills only use the ledge mask.
      GLB.draw(h.foundation,ground,R.shadowTex,Sky.lut,env,null,fixture,weather,[.74,h.height,winter[2],weather]);
      if (h.bay===undefined) h.bay=lowerBays(h);
      if (h.bay) GLB.draw(h.bay,ground,R.shadowTex,Sky.lut,env,emissive,fixture,weather,[0,h.height,winter[2],weather]);
    });
  }
  function shadow(R) {
    each(R,R.shadowRange*1.65+15,(h,m,x,y,z)=>{
      GLB.drawShadow(m,matrix(h,x,y,z));
      if (!h.foundation) h.foundation=foundation(h);
      GLB.drawShadow(h.foundation,landMatrix(h,x,y,z));
    },false);
  }

  function lights(R) {
    if (!models || !isHome()) return;
    layout();
    if (!streetMeshes.length) streetMeshes=streetLines.map(makeStreet);
    const [cx,,cz]=R.cam.pos, [ox,oy,oz]=R.origin, loop=Course.loop, current=lapAt(cz);
    for (let lap=Math.max(0,current-1);lap<=current+(loop?1:0);lap++) {
      for (const street of streetMeshes) {
        const x=street.x+(lap?loop.dX*lap:0), y=lap?loop.dY*lap:0, z=street.z-(lap?loop.L*lap:0);
        if (lap && -street.z < loop.Bc-loop.L) continue;
        if (Math.abs(cx-x)>270 || Math.abs(cz-z)>260+street.total) continue;
        gfx.draw(streetPipe,{u:{off:[x-ox,y-oy,z-oz,street.total]},tex:{tSky:Sky.lut,tShadow:R.shadowTex},vb:[street.vb],ib:street.ib,count:street.count});
      }
    }
    const power=illumination(Sky.lights, Weather.storm).spill;
    each(R,240,(h,m,x,y,z)=>{
      if (!h.light) h.light=lightGround(h);
      const size=h.type===1 ? 1 : .51;
      gfx.draw(lightPipe,{u:{off:[x,y,z,power*size*(.57+.13*Math.sin(h.i*1.8))]},tex:{},vb:[h.light.vb],ib:h.light.ib,count:h.light.count});
    });
  }
  return {init,draw,shadow,lights,hit,treeExcluded,layout,illumination,get ready(){return !!models;}};
})();
