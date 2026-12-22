// Three.js webgl_points_sprites (MIT), composited against the game's scene depth.
// The skier supplies the target in motion, and the mouse takes over at a scenic stop.
const Dust = (() => {
  const D = { enabled: true, count: 10000, anchor: [0, 0, 1000] };
  const fov = 75 * PI / 180, near = 1, far = 2000;
  const materials = [[1, 0.2, 20], [0.95, 0.1, 15], [0.90, 0.05, 10], [0.85, 0, 8], [0.80, 0, 5]];
  const rampWidth = 0.014;
  const depthSpan = far - near, travelScale = 66;
  const flow = [0, depthSpan, 0, far / depthSpan];
  const stillFlow = [0, depthSpan, 0, far / depthSpan];
  let travelView = 1;
  let gfx, particles, mist, sprites, points, axes, nativePoints;
  const courseSample = {};
  let pointer;
  if (typeof window !== 'undefined') window.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' && e.isPrimary) pointer = { clientX: e.clientX, clientY: e.clientY };
  }, { capture: true, passive: true });

  D.source = function (random = Math.random) {
    const vertices = new Float32Array(D.count * 3);
    for (let i = 0; i < vertices.length; i++) vertices[i] = random() * 2000 - 1000;
    const axes = materials.map(() => [random() * 6, random() * 6, random() * 6]);
    return { vertices, axes };
  };
  D.rotation = (time, i) => time * (i < 4 ? i + 1 : -(i + 1));
  D.mouseFor = function (rider, width, height, mode, steer = 0) {
    if (mode === 'scenic' && pointer) return [View.x(pointer) - width * 0.5, View.y(pointer) - height * 0.5];
    if (mode !== 'run') return [0, 0];
    const [x, , z] = rider.p, [vx, , vz] = rider.v, lane = Course.at(-z, courseSample);
    const across = clamp((x - lane.cx) / Math.max(1, lane.hw) + vx / 18, -1, 1);
    // Aim the virtual mouse where the player steers now, before the skier's
    // momentum changes. A deliberate carve can reach either edge of the demo.
    const turn = sat(Math.abs(steer) / 0.55);
    const aim = across * (1 - turn) + Math.sign(steer) * turn;
    return [0.5 * width * aim,
      0.5 * height * clamp(-vz / 32, -1, 1)];
  };
  D.update = function (mouseX, mouseY, seconds = 1 / 60, mode) {
    const dt = clamp(seconds, 0, 0.1);
    if (mode === 'scenic') travelView = sat(travelView - dt * 4);
    else if (mode === 'run') travelView = sat(travelView + dt * 4);
    // The demo moves 5% of the remaining distance per frame. On a scenic
    // stop, a delayed frame should not make a single oversized mouse step.
    // Retain elapsed-time catch-up for the skier while moving.
    const k = mode === 'scenic' && dt > 0 || dt === 1 / 60 ? 0.05 : 1 - 0.95 ** (60 * dt);
    D.anchor[0] += (mouseX - D.anchor[0]) * k;
    D.anchor[1] += (-mouseY - D.anchor[1]) * k;
  };
  D.advance = function (metres) {
    if (!(metres > 0)) return;
    flow[0] = (flow[0] + metres * travelScale) % depthSpan;
    flow[2] = 1;
  };
  D.intensity = (light, heavy) => lerp(0.22 * light, 1, sat(heavy));
  D.layersAt = function (fill) {
    const instances = Math.ceil(D.count * sat(fill));
    return materials.map(([, , size]) => ({ size, instances }));
  };

  function spriteTiles() {
    const raw = atob(THREE_SNOW_TEXELS);
    return materials.map((_, i) => {
      const rgba = new Uint8Array(32 * 32 * 4);
      for (let j = 0; j < 32 * 32; j++) {
        const off = 2 * (i * 32 * 32 + j), gray = raw.charCodeAt(off);
        rgba[4 * j] = rgba[4 * j + 1] = rgba[4 * j + 2] = gray;
        rgba[4 * j + 3] = raw.charCodeAt(off + 1);
      }
      return rgba;
    });
  }
  // Three supplies HSL in sRGB, then multiplies the texture in linear RGB.
  function tint(i, time) {
    const [hue, sat] = materials[i];
    const h = fract((360 * (hue + time) % 360) / 360);
    return [0, 8, 4].map(o => {
      const k = (h * 12 + o) % 12, v = 0.5 - 0.5 * sat * Math.max(-1, Math.min(k - 3, 9 - k, 1));
      return v <= 0.04045 ? v * 0.0773993808 : (v * 0.9478672986 + 0.0521327014) ** 2.4;
    });
  }
  D.init = function (g, random) {
    gfx = g;
    flow[0] = flow[2] = 0;
    travelView = 1;
    nativePoints = !!g.gl;
    const src = D.source(random);
    axes = src.axes;
    points = gfx.buffer(src.vertices, 'vertex');
    sprites = spriteTiles().map(data => {
      const t = gfx.texture({ w: 32, h: 32, format: 'rgba8srgb', filter: 'linear', wrap: 'clamp', mips: true, data });
      gfx.genMips(t);
      return t;
    });
    particles = gfx.pipeline({
      name: 'threeSnowPointSprites', colorFormat: 'canvas', lib: [SL.depth],
      topology: nativePoints ? 'points' : 'strip', cull: 'none', depth: false, depthTest: false, blend: 'add',
      buffers: [{ instanced: !nativePoints, attrs: [['position', 'vec3f']] }],
      varyings: { uv: 'vec2f', pointSize: 'f32', dist: 'f32', opacity: 'f32' },
      uniforms: { mvp: 'mat4x4f', size: 'vec4f', color: 'vec4f', flow: 'vec4f', visibility: 'vec4f' },
      textures: { tSprite: '2d', tDepth: 'depth' },
      vs: POINT_SNOW_VS(nativePoints), fs: POINT_SNOW_FS,
    });
    mist = gfx.pipeline({
      name: 'snowVeil', lib: [SL.common, SL.depth, SL.tnoise], buffers: [], varyings: { uv: 'vec2f' }, uniforms: { a: 'vec4f', b: 'vec4f', c: 'vec4f', d: 'vec4f', e: 'vec4f' },
      textures: { tDepth: 'depth', tNoise: '2d' }, depth: false, depthTest: false, cull: 'none', blend: 'trans', vs: VS_FULLSCREEN, fs: veilFS(),
    });
    D.pipes = [particles, mist];
  };
  D.veil = function (R) {
    const u = Weather.veilU; if (!D.enabled || !u) return;
    gfx.draw(mist, { u, tex: { tDepth: R.depth, tNoise: Tex.noise }, count: 3 });
  };
  D.display = function (R, fill = D.intensity(Weather.dust, Weather.ks), milliseconds = Date.now()) {
    if (!D.enabled || fill <= 0) return;
    const w = gfx.passW, h = gfx.passH, time = milliseconds * 0.00005;
    const vp = m4.mul(m4.perspective(fov, w / h, near, far), m4.lookAt(D.anchor, [0, 0, 0], [0, 1, 0]));
    const layers = D.layersAt(fill);
    // Remove the skier's depth wrap while sightseeing. Crossfade over a
    // quarter second so nearby flakes don't jump when T switches projection.
    const travel = flow[2] ? smooth(0, 1, travelView) : 0;
    for (let i = 0; i < layers.length; i++) {
      const { size, instances } = layers[i];
      const [x, , z] = axes[i], y = D.rotation(time, i);
      const model = m4.mul(m4.rotX(x), m4.mul(m4.rotY(y), m4.rotZ(z)));
      const mvp = m4.mul(vp, model), color = tint(i, time);
      const draw = { u: { mvp, flow: travel > 0 ? flow : stillFlow, size: [size * h * 0.5, w, h, D.count],
        color: [...color, fill >= 1 ? D.count + D.count * rampWidth : fill * D.count], visibility: [travel || 1, 0, 0, 0] },
        tex: { tSprite: sprites[i], tDepth: R.depth }, vb: [points], count: nativePoints ? instances : 4,
        instances: nativePoints ? 1 : instances };
      gfx.draw(particles, draw);
      if (travel > 0 && travel < 1) gfx.draw(particles, { ...draw, u: { ...draw.u, flow: stillFlow, visibility: [1 - travel, 0, 0, 0] } });
    }
  };
  return D;
})();

// GL uses point sprites directly. WebGPU expands them to camera-facing quads
// of the same size because it only exposes single-pixel point primitives.
const POINT_SNOW_VS = (nativePoints) => `
fn vert(a: VIn) -> VOut {
  var v: VOut;
  var cp: vec4f = M.mvp * vec4f(a.position, 1.0);
  if (M.flow.z > 0.5) {
    // Dolly through the rotating field. Keep the view-space XY of each
    // point, so nearby flakes grow and move out the sides as they pass.
    // Points reaching the lens re-enter dimly at the far end.
    let z: f32 = cp.w - M.flow.x - 1.0;
    let depth: f32 = z - floor(z / M.flow.y) * M.flow.y;
    cp = vec4f(cp.xy, depth * M.flow.w, depth + 1.0);
  }
  v.dist = cp.w;
  let index: f32 = f32(${nativePoints ? 'a.vid' : 'a.iid'});
  v.opacity = M.visibility.x * smoothstep(0.0, M.size.w * 0.014, M.color.w - index);
  if (M.flow.z > 0.5) {
    // A flake fades as it reaches the lens, and when it first enters far away.
    // Skip the very closest sprites before they grow large enough to cover the view.
    v.opacity *= smoothstep(48.0, 126.0, cp.w) * (1.0 - smoothstep(1820.0, 2000.0, cp.w));
    if (cp.w < 48.0) { cp = vec4f(2.0, 2.0, 2.0, 1.0); }
  }
  let diameter: f32 = M.size.x / max(cp.w, 1.0);
  ${nativePoints ? `
  v.uv = vec2f(0.0);
  v.pointSize = diameter;
  v.clip = cp;
  ` : `
  v.uv = vec2f(f32(a.vid & 1u), 1.0 - f32((a.vid >> 1u) & 1u));
  v.pointSize = clamp(diameter, 1.0, 1024.0);
  v.clip = vec4f(2.0, 2.0, 2.0, 1.0);
  let margin: vec2f = cp.w * v.pointSize / M.size.yz;
  if (cp.w < 1.0 || cp.w > 2000.0 || any(abs(cp.xy) > vec2f(cp.w) + margin)) { return v; }
  let corner: vec2f = vec2f(2.0 * v.uv.x - 1.0, 1.0 - 2.0 * v.uv.y);
  v.clip = vec4f(cp.xy + corner * margin, cp.zw);
  `}
  return v;
}`;
const POINT_SNOW_FS = `
fn frag(v: VOut) -> FOut {
  var o: FOut;
  let texel: vec4f = tex(tSprite, v.uv);
  let rgb: vec3f = texel.rgb * M.color.rgb;
  let srgb: vec3f = mix(pow(rgb, vec3f(0.41666)) * 1.055 - 0.055,
    rgb * 12.92, step(rgb, vec3f(0.0031308)));
  let d: f32 = v.dist * 0.0008;
  // Use the travel scale near the lens and extend the far end so the field
  // contains both flakes in front of the skier and flakes behind the trees.
  let farShare: f32 = v.dist * 0.0005;
  let snowZ: f32 = v.dist / 66.0 + 45.0 * farShare * farShare * farShare;
  let depthSize: vec2f = texSize(tDepth);
  let pixel: vec2i = vec2i(clamp(v.clip.xy * depthSize / M.size.yz, vec2f(0.0), depthSize - vec2f(1.0)));
  let sceneZ: f32 = linDepth(texFetchD(tDepth, pixel, 0));
  let visible: f32 = smoothstep(0.0, max(0.12, snowZ * 0.025), sceneZ - snowZ);
  // Same order as Three: convert to the display color space, apply its
  // black exponential fog, then add the portion in front of the scene.
  o.color = vec4f(srgb * (exp(-d * d) * texel.a * v.opacity * visible), 0.0);
  return o;
}`;

// ---- the veil: how much falling snow lies between the eye and what the scene shows there, and the light it scatters toward the eye: the
// overcast's own (the snow is lit from everywhere above), the sun's where it is out (thrown forward: a snowfall glows round the sun), the city's
// glow after dark (it hangs in the snow toward the city), and a flash. M.a = (thickness per metre, the distance over which it levels off, its
// thickness against the sky, -); M.b = overcast light; M.c = the city's glow; M.d = (the flash's direction, its light); M.e = (how far the wind
// has carried the air, mod 1024 m; game time mod 1024 s)
function veilFS() {
  const ca = typeof Vista !== 'undefined' ? Vista.cityAz : 0.14;
  return `
fn frag(v: VOut) -> FOut {
  var o: FOut;
  let zf: f32 = linDepth(texFetchD(tDepth, vec2i(v.clip.xy), 0));
  let ndc: vec2f = vec2f(v.uv.x * 2.0 - 1.0, 1.0 - v.uv.y * 2.0);
  let dv: vec3f = screenRay(ndc);
  let len: f32 = length(dv); let d: vec3f = dv / len; let r: f32 = zf * len;
  let sky: f32 = smoothstep(9000.0, 13000.0, zf);
  // it builds with distance and levels off (a snowfall is so many kilometres across, and the cloud it falls from is near overhead: looking up
  // there is less of it in the way)
  var tau: f32 = M.a.x * M.a.y * (1.0 - exp(-r / M.a.y));
  // (thinner in the first fifteen metres: the near trees and the skier keep their darks, and the snow stands in layers in front of the far ones)
  tau -= 0.3 * M.a.x * min(r, 15.0);
  tau = mix(tau, M.a.z * (1.0 - 0.45 * smoothstep(0.0, 0.5, d.y) + 0.5 * smoothstep(0.22, 0.0, d.y)), sky);     // (the low sky lies behind the most snow)
  // it does not fall evenly: denser sheets drift across on the wind, settling with the snow (read where the line of sight crosses two shells
  // round the eye, 14 and 34 m out, so they pass with the right parallax as you go)
  let w: vec3f = U.origin.xyz - M.e.xyz + vec3f(0.0, M.e.w, 0.0);
  let s1: f32 = tnoise3((U.camPos.xyz + d * 14.0 + w) * 0.25);
  let s2: f32 = tnoise3((U.camPos.xyz + d * 34.0 + w) * 0.25 + vec3f(91.0, 17.0, 53.0));
  let s3: f32 = tnoise3((U.camPos.xyz + d * 75.0 + w) * 0.12 + vec3f(37.0, 71.0, 13.0));
  tau *= 1.0 + 0.8 * (s1 - 0.5) * smoothstep(12.0, 18.0, r) + 0.7 * (s2 - 0.5) * smoothstep(30.0, 40.0, r) + 0.6 * (s3 - 0.5) * smoothstep(65.0, 90.0, r) * (1.0 - sky);
  let T: f32 = exp(-tau);
  let mu: f32 = dot(d, U.sunDir.xyz);
  // (the sun's light thrown forward by the snow: a soft glow and a small bright core round the disc, held to a few times the overcast's own
  // light, so the sun in a break is a sun seen through snow and not a blown ball)
  var sf: vec3f = mix(U.sunCol.rgb, vec3f(luma(U.sunCol.rgb)), 0.3) * (0.05 + 0.11 * hg(mu, 0.6) + 0.04 * hg(mu, 0.93));
  sf *= min(1.0, 2.5 * luma(M.b.rgb) / max(luma(sf), 1e-6));
  var c: vec3f = M.b.rgb + sf;
  var az: f32 = atan2(d.x, -d.z) - ${(+ca).toFixed(5)}; az = atan2(sin(az), cos(az));
  c += M.c.rgb * ((0.08 + 1.6 * exp(-abs(az) / 0.35)) * smoothstep(0.3, -0.05, d.y));
  c += vec3f(0.78, 0.86, 1.0) * (M.d.w * (0.9 + 2.0 * exp(-sq(acos(clamp(dot(d, M.d.xyz), -1.0, 1.0))) / 0.15)));
  o.color = vec4f(c * (1.0 - T), T);
  return o;
}`;
}
