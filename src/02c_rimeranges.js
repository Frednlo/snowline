// Side massifs adapted from Rimefall by ammosu (ranges.js and bedrock.js).
// MIT notice: licenses/Rimefall.txt. The ski run remains Cold Smoke's own.
const RimeRanges = (() => {
  const { abs, min, max, floor, sqrt } = Math;
  function randomStream(seed) {
    return function () {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      return (seed >>> 0) / 4294967296;
    };
  }

  // A short table of gradients keeps the mountain deterministic across machines.
  const gradients = new Float32Array(65536);
  const random = randomStream(50181);
  for (let i = 0; i < gradients.length; ++i) gradients[i] = Math.cos(6.283185 * random());

  function noise(x, d) {
    const i = floor(x), j = floor(d);
    const u = x - i, v = d - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    const k = (i + j * 317) & 65535;
    const p = gradients[k] * u + gradients[(k + 5350) & 65535] * v;
    const q = gradients[(k + 1) & 65535] * (u - 1) + gradients[(k + 5351) & 65535] * v;
    const r = gradients[(k + 317) & 65535] * u + gradients[(k + 5667) & 65535] * (v - 1);
    const s = gradients[(k + 318) & 65535] * (u - 1) + gradients[(k + 5668) & 65535] * (v - 1);
    return (p + a * (q - p)) * (1 - b) + (r + a * (s - r)) * b;
  }

  function ridge(x, d) {
    return sqrt(x * x + d * d + 16900) + (abs(x) + abs(d)) * .088 - 55;
  }

  function river(d) {
    return -.364*(d-4370) + 255*Math.sin(d*.0026+.34)
      -132*Math.sin(d*.0048+.61) - 53*Math.sin(d*.0096-.38);
  }

  // Tilted, warped rock folds above a broad glacial trough. Hand-placed massifs
  // frame both ends of the run and leave openings onto two further ranges.
  function massifs(x, d, spacing) {
    const boundary = max(abs(x) - 574, abs(d - 624) - 814);
    const far = smooth(3450, 8400, boundary);
    const reach = smooth(6900, 17200, boundary);
    const u = x + 270 * noise(x / 798, d / 1140) + (1 - reach) * 66 * noise(d / 278, x / 390);
    const v = d + 310 * noise(d / 1120, x / 1694) + (1 - reach) * 65 * noise(x / 420, d / 328);
    const folded = 1 - abs(noise(u / 2960, v / 3210));
    const background = -1790 + folded * folded * 1320 + 1560 * noise((u + v) / 4720, (v - u) / 5300)
      + min(1460, .131 * (boundary - 7300)) + 655 * noise(v / 7870, u / 5580);
    let h = -2025 + far * (background + 2025);
    if (v > 6770 && abs(u) < 10900) {
      // A wide headwall above the glacier. Its shoulders step down to the
      // right, leaving a view through the pass to the outermost range.
      const peaks = max(h,
        910 - ridge((u+1430)*.34, (v-11940+u*.21)*.73),
        705 - ridge((u-550)*.47, (v-11810+u*.12)*.66),
        380 - ridge((u-2820)*.41, (v-13100+u*.15)*.73),
        1620 - ridge((u-5150)*.37, (v-16320+u*.19)*.49),
        -200 - ridge((u+2010+v*.071)*.49, (v-9630-u*.31)*.57));
      h += (peaks-h) * smooth(6770, 8320, v) * smooth(10900, 7200, abs(u));
    }
    let trough = 0;
    if (far < 1) {
      // The three long spurs on the sunward side catch the last light at dawn.
      h = max(h,
        121 - ridge((u + 1840 + v * .47) * .79, (v - 430) * .39),
        -428 - ridge((u + 2910 - v * .23) * .57, (v - 1860) * .44),
        114 - ridge((u - 1890 - v * .33) * .79, (v - 1050) * .46),
        -37 - ridge((u - 1460 - v * .5) * .67, (v - 1620) * .67),
        -403 - ridge((u - 2650 + v * .15) * .48, (v - 2350) * .63),
        869 - ridge((u - 4970 + v * .12) * .64, (v - 6770) * .78),
        451 - ridge((u - 4860 - v * .04) * .35, (v - 5860) * .66),
        70 - ridge((u - 3820 + v * .16) * .48, (v - 7430) * .69),
        45 - ridge((u + 5920 - v * .23) * .52, (v - 4960) * .59),
        408 - ridge((u + 6590 - v * .37) * .48, (v - 6870) * .75),
        -741 - ridge((u + 2260 + v * .02) * .27, (v - 7620) * .63),
        -844 - ridge((u + 2460 - v * .05) * .39, (v - 4170) * .57),
        460 - ridge((u + 1170 - v * .39) * .74, (v + 3540) * .52),
        285 - ridge((u - 2540 - v * .32) * .51, (v + 4380) * .62)
      );
      // The valley steps down over glacial shelves to a much lower forest floor.
      if (v > 450 && abs(u) < 3800) {
        const bench = -865 - .34 * (v - 1800) - 174 * smooth(2960, 3830, v)
          - .089 * abs(u + .19 * v) + 93 * noise(u / 512, v / 618);
        const lip = max(bench, -1170 - ridge((u - 1110) * .33, (v - 3100) * .42));
        h += max(0, lip - h) * smooth(450, 1350, v) * smooth(3800, 2600, abs(u));
      }
      // Cut the U-shaped valley as a single, broad trough. The outlet curves
      // behind the left spur and hides the end of the forest in the distance.
      if (d>2800 && d<9030 && abs(x)<5500) {
        const centre = -.364*(d-4370)+255*Math.sin(d*.0026+.34);
        const width = 1540+446*smooth(3400,5910,d);
        const radius = abs(x-centre+96*noise(x/487,d/920))/width;
        const bed = -1410 - 406*smooth(2900,6330,d) - 164*smooth(6320,8520,d)
          + 285*radius*radius + 65*noise(u/613,v/962);
        trough = smooth(2800,4500,d)*smooth(9030,6310,d)*smooth(1.43,.51,radius);
        h += (bed-h)*trough;
      }
    }
    const ice = smooth(-1580, 150, h);
    let a = (u - v * .52) / 1280, b = (v + u * .52) / 1110;
    let relief = 0, amplitude = 516, frequency = 1125, weight = 1;
    // Eroded low places are comparatively smooth. The summits carry folded
    // ridges down to the scale of individual rock fins.
    while (frequency > spacing * 0.65 && frequency > 8) {
      const crest = .29 - abs(noise(a, b));
      // At the horizon the rings stretch radially. Fade the shortest
      // wavelengths there to keep single triangles off the skyline.
      const wide = reach * smooth(518, 80, frequency);
      relief += amplitude * weight * crest * (1 - .86 * wide) * smooth(spacing * .65, spacing * 1.5, frequency);
      weight = clamp(.67 + crest * 1.4, .22, 1);
      const t = a * 1.79 - b * 1.04;
      b = b * 1.79 + a * 1.04 + 33.1;
      a = t - 12.9;
      amplitude *= .48;
      frequency *= .485;
    }
    h += 30 + (relief - 73) * (.303 + .74 * ice + .046 * far) * (1-.75*trough);
    if (trough > 0 && d > 3460 && d < 7980) {
      const bank = abs(x-river(d));
      const water = -1556 - .122*(d-3600);
      const flats = water + .069*bank + (38 + 21*noise(u/177,v/239))*smooth(154,654,bank);
      const terrace = max(flats, h);
      const channel = flats + (terrace-flats)*smooth(124,622,bank);
      h += (channel-h) * smooth(3460,4180,d) * smooth(7980,6700,d) * smooth(1240,784,bank);
    }
    return h;
  }

  // Fit the reference valley around the skiable corridor. Compress the far ranges
  // more than the first spurs to fit the terrain clipmap's four-kilometre radius.
  const period = 6400, blend = 1520, origin = 1700;
  function weight(edge, s = 0) {
    const along = s - floor((s + origin) / period) * period;
    // Broaden the fan where the course drops into the deep valley. This keeps
    // the taller outer range from rising at a fixed width along the run.
    const fan = smooth(820, 2380, along) * (1 - smooth(3590, 4700, along));
    return smooth(150, 470 + 720 * fan, edge);
  }

  function sample(u, along, cell) {
    const scale = (2.26 + 1.43 * smooth(540, 2250, abs(u))) * (1 - .21 * smooth(900, 2300, along));
    const across = u * scale;
    const down = 1050 + 2.23 * along + 1.89 * max(0, along - 740);
    const relief = massifs(across, down, cell * 4.1);
    // Keep the far headwall above the lower valley, where the playable slope
    // falls faster than the surrounding range. Leave the saddle at the pass.
    const range = smooth(920, 2800, along) * (1 - smooth(3200, 4700, along));
    const saddle = smooth(420, 1250, abs(u));
    return (relief + 650) * 0.54 + clamp(along, -1000, 2200) * 0.23 + 440 * range * saddle;
  }

  function elevation(u, s, cell) {
    const lap = floor((s + origin) / period), along = s - lap * period;
    const x = lap % 2 === 0 ? u : -u;
    const now = sample(x, along, cell);
    const w = smooth(period - origin - blend, period - origin, along);
    return w > 0 ? lerp(now, sample(-x, along - period, cell), w) : now;
  }

  // A periodic noise atlas. Filtering all four channels together keeps tiny
  // snowfields and tree cover from flickering on a moving horizon.
  function climatePixels() {
    const N = 512;
    const bytes = new Uint8Array(N * N * 4);
    const random = randomStream(7033);
    const fields = [];
    for (let n = 4; n <= N; n *= 2) {
      const layer = new Float32Array(n * n);
      for (let i = 0; i < n * n; ++i) layer[i] = random() - .5;
      fields.push(layer);
    }
    for (let j = 0; j < N; ++j) {
      for (let i = 0; i < N; ++i) {
        const k = (j * N + i) * 4;
        let sum = 0, dx = 0, dy = 0;
        for (let layer = 0, n = 4, amplitude = 1; n <= N; n *= 2, layer++, amplitude *= .605) {
          const grid = fields[layer], x = i * n / N, y = j * n / N;
          const a = floor(x), b = floor(y), u = x - a, v = y - b;
          const s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
          const p = grid[b * n + a], q = grid[b * n + ((a + 1) % n)];
          const r = grid[((b+1) % n) * n + a], w = grid[((b+1) % n) * n + ((a+1) % n)];
          sum += amplitude * ((p + (q - p) * s) * (1 - t) + (r + (w - r) * s) * t);
          dx += amplitude * n * 6 * u * (1 - u) * ((q-p) * (1-t) + (w-r) * t);
          dy += amplitude * n * 6 * v * (1 - v) * ((r-p) * (1-s) + (w-q) * s);
        }
        bytes[k] = 255 * sat(.5 + dx * .018);
        bytes[k+1] = 255 * sat(.5 + dy * .018);
        bytes[k+2] = 255 * sat(.5 + sum * .84);
        bytes[k+3] = 255 * random();
      }
    }

    return bytes;
  }
  // The original 64³ rock volume packed into a 2D atlas for both renderers.
  // Wrapped gutters keep XY filtering continuous; Z is interpolated in shader.
  function fracturePixels() {
    const n=64,mask=n-1,cells=8,period=cells-1;
    const rnd=randomStream(30593),size=n*n*n;
    const sites=new Float32Array(cells**3*7);
    for(let i=0;i<sites.length;i+=7){
      for(let k=0;k<3;k++){
        sites[i+k]=.11+.78*rnd();
        sites[i+3+k]=rnd()-.5;
      }
      sites[i+6]=rnd();
    }
    const relief=new Float32Array(size);
    for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const u=x*cells/n,v=y*cells/n,w=z*cells/n;
      const i=u|0,j=v|0,k=w|0;
      let d=9,e=9,plane=0,tone=0;
      for(let c=k-1;c<=k+1;c++)for(let b=j-1;b<=j+1;b++)for(let a=i-1;a<=i+1;a++){
        const q=7*((a & period)+cells*((b & period)+cells*(c & period)));
        const dx=a+sites[q]-u,dy=b+sites[q+1]-v,dz=c+sites[q+2]-w;
        const r=dx*dx+dy*dy+dz*dz;
        if(r<d){
          e=d;d=r;tone=sites[q+6];
          plane=dx*sites[q+3]+dy*sites[q+4]+dz*sites[q+5];
        }else if(r<e)e=r;
      }
      const seam=smooth(0,.205,Math.sqrt(e)-Math.sqrt(d));
      relief[x+n*(y+n*z)]=.15+(.12+.51*tone+.44*plane)*(.4+.6*seam)+.17*seam;
    }
    const pitch = n + 2, atlas = 8 * pitch;
    const pixels = new Uint8Array(atlas * atlas * 4);
    const at=(x,y,z)=>relief[(x&mask)+n*((y&mask)+n*(z&mask))];
    for(let z=0;z<n;z++)for(let y=-1;y<=n;y++)for(let x=-1;x<=n;x++){
      const i=4*((z % 8)*pitch + x + 1 + atlas*((z >> 3)*pitch + y + 1));
      pixels[i]=255*sat(.5+1.4*(at(x-1,y,z)-at(x+1,y,z)));
      pixels[i+1]=255*sat(.5+1.4*(at(x,y-1,z)-at(x,y+1,z)));
      pixels[i+2]=255*sat(.5+1.4*(at(x,y,z-1)-at(x,y,z+1)));
      pixels[i+3]=255*sat(at(x,y,z));
    }
    return pixels;
  }

  return { elevation, weight, climatePixels, fracturePixels, atlasSize: 528 };
})();

// The Rimefall ranges shader's fractured beds and snow retention, with the
// current mountain's sky, sun and terrain horizon supplying the light.
const RIME_RANGES_SSL = `
fn rimeFaultSlice(xy: vec2f, z: f32) -> vec4f {
  let tile: vec2f = vec2f(z - 8.0 * floor(z / 8.0), floor(z / 8.0));
  return texLod(tRimeFault, (tile * 66.0 + xy + 1.5) / vec2f(528.0, 1056.0), 0.0);
}
fn rimeFault(p: vec3f) -> vec4f {
  let k: vec3f = fract(p) * 64.0;
  let z: f32 = floor(k.z);
  return mix(rimeFaultSlice(k.xy, z), rimeFaultSlice(k.xy, z + 1.0 - 64.0 * step(63.0, z)), fract(k.z));
}
fn rimeClimate(uv: vec2f) -> vec4f {
  return texLod(tRimeFault, (fract(uv) * 512.0 + vec2f(1.5, 529.5)) / vec2f(528.0, 1056.0), 0.0);
}
fn rimeRangeLight(world: vec3f, n: vec3f, curvature: f32, dist: f32, far: f32) -> vec3f {
  let p: vec3f = world * vec3f(2.34, 1.85, 2.34) - vec3f(0.0, 650.0, 1050.0);
  let uv: vec2f = p.xz + p.y * vec2f(0.043, -0.13);
  let fold: vec4f = rimeClimate(uv * 0.00031);
  let folds: vec4f = rimeClimate(uv * 0.00092 + vec2f(fold.z * 0.114));
  let flutes: vec4f = rimeClimate(vec2f(0.843 * uv.x - 0.543 * uv.y, 0.543 * uv.x + 0.843 * uv.y)
    * vec2f(0.0052, 0.0027) + vec2f(folds.z * 0.19));
  let q: vec3f = vec3f(0.829 * p.x + 0.564 * p.z, p.y - 0.154 * p.x + 0.113 * p.z, 0.829 * p.z - 0.564 * p.x)
    + vec3f(17.0 * folds.z, 10.0 * flutes.z, 26.0 * fold.z);
  let detail: vec4f = rimeFault(q * vec3f(0.00264, 0.00438, 0.00304));
  let crags: vec4f = rimeFault(q.zxy * vec3f(0.0092, 0.0087, 0.0131) + vec3f(detail.a * 0.064));
  let chips: vec4f = mix(rimeFault(q * vec3f(0.014, 0.023, 0.0182)), vec4f(0.5), smoothstep(550.0, 2050.0, dist));
  let seamPoint: vec3f = vec3f(q.x + 0.128 * p.y, p.y, q.z - 0.19 * p.y);
  let seams: vec4f = rimeFault(seamPoint * vec3f(0.0041, 0.00086, 0.0047));
  let ribs: vec4f = rimeFault(seamPoint * vec3f(0.00142, 0.00021, 0.000943) + vec3f(folds.z * 0.049));
  let scoured: f32 = smoothstep(-0.427, 0.718, 0.56 * n.z - 0.927 * n.x + 0.61 * (fold.z - 0.5));
  let headwall: f32 = smoothstep(-1330.0, -693.0, p.y) * smoothstep(0.10, 0.36, 1.0 - n.y) * (0.33 + 0.90 * scoured);
  let band: f32 = smoothstep(0.33, 0.70, 0.59 * (1.0 - ribs.a) + 0.24 * fold.z + 0.17 * folds.z);
  let cliff: f32 = smoothstep(0.128, 0.57, 1.0 - n.y);
  let drainage: f32 = (0.5 - seams.a) * cliff;
  let ridge: vec2f = folds.rg + 0.61 * flutes.rg - 0.805;
  let bump: vec3f = vec3f(ridge.x, 0.0, ridge.y) * 0.46;
  let cracks: vec3f = 0.528 * (detail.rgb - 0.5) + 0.48 * (crags.gbr - 0.5) +
    0.29 * (chips.rgb - 0.5) + cliff * 0.49 * (seams.rgb - 0.5) + headwall * 0.73 * (ribs.rgb - 0.5);
  let rockNormal: vec3f = normalize(n + bump * 1.7 + cracks - n * dot(n, cracks));
  let albedo: f32 = 0.39 * detail.a + 0.36 * crags.a + 0.25 * chips.a;
  // The mountains are compressed to fit the game world. Evaluate snow
  // retention on the gentler reference-space slope before shading the face.
  let slope: f32 = normalize(vec3f(n.x, n.y * 1.48, n.z)).y;
  let snow: f32 = smoothstep(0.498, 0.646, mix(slope, rockNormal.y, 0.29) + 0.35 * (folds.z - 0.5)
    + 0.11 * (flutes.z - 0.5) + 0.37 * (albedo - 0.55) + 0.24 * curvature
    - 0.29 * drainage + 0.10 * smoothstep(-660.0, 210.0, p.y) - headwall * (0.019 + 0.24 * band));
  let face: vec3f = normalize(n + bump * mix(1.4, 0.57, snow) + 0.267 * cliff * (seams.rgb - 0.5) + headwall * 0.33 * (ribs.rgb - 0.5));
  let cosine: f32 = dot(face, U.sunDir.xyz);
  let sunlight: f32 = far * smoothstep(-0.06, 0.40, cosine);
  let sky: vec3f = U.ambSky.rgb * (1.01 + 0.47 * face.y) + U.ambGnd.rgb * 0.69 + twiLight(face);
  let shade: vec3f = sky * (0.83 + 0.24 * face.y);
  let sun: vec3f = U.sunCol.rgb * sunlight;
  let snowLight: vec3f = (shade + sun * (0.59 + 0.28 * saturate(cosine))) *
    (0.93 + 0.15 * detail.a + 0.08 * crags.a - 0.32 * drainage) * (1.0 + 0.18 * curvature);
  let mineral: f32 = smoothstep(0.22, 0.81, albedo + 0.21 * (crags.r - 0.5) + 0.27 * (chips.r - 0.5));
  let stone: vec3f = mix(vec3f(0.065, 0.070, 0.082), vec3f(0.46, 0.43, 0.37), mineral);
  let rockLight: vec3f = stone * (sky * 1.11 + sun * (0.26 + 0.60 * saturate(dot(rockNormal, U.sunDir.xyz))));
  return mix(rockLight, snowLight, snow);
}
`;
