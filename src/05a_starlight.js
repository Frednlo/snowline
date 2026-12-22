// Mount Cold Smoke has a standalone Rose Nebula preset and a scheduled aurora on its first night.
const Starlight = (() => {
  const defaultLook = 'c';
  Variants.def('starlight', "Snow scene", [['c', "Rose-Gold Aurora on the first night"], ['a', "Rose Nebula"], ['b', "Original mountain"]], defaultLook);
  const az = -0.19, el = 0.11;
  const light = {
    dir: [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)],
    el, exposure: 0.19, sun: [4.05, 2.45, 2.04], far: [1.30, 0.66, 0.66],
    sky: [0.59, 0.37, 0.48], ground: [0.78, 0.45, 0.50], twilight: [0.26, 0.095, 0.11],
  };
  // Use the first-night schedule unless an explicit URL or a live selection overrides it.
  let picked = typeof location !== 'undefined' && /[?&]v-starlight=[abc](?:&|$)/.test(location.search);
  Variants.on(name => { if (name === 'starlight') picked = true; });
  const selected = () => picked ? Variants.val.starlight : defaultLook;
  const select = id => { picked = true; Variants.set('starlight', id); };
  const available = () => Course.style === 'hanyan';
  const usesFirstNightSchedule = () => available() && selected() === defaultLook;
  const auroraWeather = () => typeof Weather !== 'undefined' && Weather.level === 'aurora';
  const preset = () => !auroraWeather() && available() && selected() === 'a';
  const revealEnd = () => Sky.times.dusk + 44;
  const dawnFade = () => smooth(Sky.cycle + Sky.times.dawn, Sky.cycle + Sky.times.dawn - 55, Sky.clock);
  function active() {
    if (auroraWeather()) return true;
    if (!available()) return false;
    const look = selected();
    if (look === 'a') return true;
    return look === defaultLook && Sky.clock >= Sky.times.dusk && Sky.clock < Sky.cycle + Sky.times.dawn;
  }
  function reveal() {
    if (auroraWeather()) return 1;
    if (!usesFirstNightSchedule()) return 0;
    const growth = sat((Sky.clock - Sky.times.dusk) / (revealEnd() - Sky.times.dusk));
    return growth * dawnFade();
  }
  function originalSkyEffects() {
    if (auroraWeather()) return 0;
    if (!usesFirstNightSchedule()) return 1;
    return 1 - smooth(Sky.times.dusk - 35, Sky.times.dusk + 10, Sky.clock) * dawnFade();
  }
  return { available, active, selected, select, usesFirstNightSchedule, preset, reveal, revealEnd, originalSkyEffects, light };
})();

const STARLIGHT_SSL = `
fn roseHaze(d: vec3f) -> vec3f {
  let h: f32 = exp(-abs(d.y + 0.015) * 13.0);
  let a: f32 = 0.34 + 0.66 * exp(-sq((d.x - 0.18) / 0.60));
  return vec3f(0.076, 0.018, 0.049) + vec3f(0.47, 0.19, 0.17) * (h * a);
}
fn roseDust(uv: vec2f, lod: f32) -> f32 {
  return texLod(tDetail, uv, lod).z;
}
// Angular coordinates wrap around the whole mountain. The pixel footprint
// keeps distant stars stable; the oblong hot flecks mostly live in the dust.
fn roseStars(s: vec2f, scale: f32, offset: f32, density: f32, gain: f32, hot: f32, tm: f32) -> vec3f {
  let p: vec2f = s * scale + vec2f(offset, offset * 0.618);
  let g: vec2f = floor(p);
  let id: vec2f = vec2f(g.x - scale * floor(g.x / scale), g.y);
  let a: vec2f = hash22(id + vec2f(offset, 73.0));
  let b: vec2f = hash22(id + vec2f(9.0, offset));
  if (b.x > density) { return vec3f(0.0); }
  let d: vec2f = fract(p) - (0.27 + 0.46 * a);
  let a0: f32 = (a.y - 0.5) * 2.7;
  let along: f32 = dot(d, vec2f(sin(a0), cos(a0)));
  let across: f32 = dot(d, vec2f(cos(a0), -sin(a0)));
  let bright: f32 = pow(b.y, 6.0);
  let px: f32 = scale * U.camRight.w * U.res.w / PI;
  let w: f32 = clamp(px * 0.59 + 0.016 + 0.035 * bright, 0.037, 0.15);
  let elong: f32 = 0.94 + hot * (0.10 + 1.15 * bright);
  let dd: f32 = sq(across) + sq(along / elong);
  let core: f32 = exp(-dd / sq(w)) * (0.075 + 2.2 * bright);
  let halo: f32 = 0.24 * bright * exp(-dd / sq(w * 2.1));
  let shimmer: f32 = 0.64 + 0.36 * sin(tm * (1.0 + 3.0 * a.x) + a.y * 31.0);
  var tint: vec3f = mix(vec3f(1.0, 0.27 + 0.49 * hot, 0.11 + 0.37 * hot), vec3f(1.0, 0.92, 0.87), a.y * a.y);
  let hue: f32 = fract(a.y * 5.41 + b.x * 8.31);
  if (hue > 0.78) {
    tint = mix(tint, mix(vec3f(1.0, 0.13, 0.49), vec3f(0.42, 0.62, 1.0), smoothstep(0.92, 0.98, hue)), hot * 0.88);
  }
  return tint * (gain * (core + halo) * (0.46 + 0.54 * shimmer));
}
fn roseEmber(p: vec2f, center: vec2f, size: f32, hue: vec3f, power: f32, tm: f32) -> vec3f {
  let q: vec2f = (p - center) / size;
  let r: f32 = length(q);
  let tex: f32 = roseDust(p * 3.3 + vec2f(0.23, tm * 0.006), 1.6);
  let glow: f32 = 0.48 * exp(-r * 1.9) + 0.62 * exp(-r * r * 15.0);
  let filament: f32 = exp(-abs(q.x + 0.15 * q.y) * 22.0 - abs(q.y) * 3.4);
  let halo: f32 = exp(-r * 1.40) * (0.35 + 0.65 * tex);
  let pulse: f32 = 0.86 + 0.14 * sin(tm * 0.93 + center.y * 23.0);
  return power * pulse * (hue * (glow + halo * 0.33) + vec3f(1.0, 0.92, 0.86) * filament * 0.65);
}
// Each flank has its own cloud, anchored to a bearing over the mountain.
// Fade the ends before the rear meridian so there is no seam as the lens turns.
fn roseFlank(az: f32, el: f32, tm: f32, diffusion: f32, innerEdge: f32) -> vec4f {
  let bearing: f32 = abs(az);
  let visible: f32 = smoothstep(0.04, 0.32, bearing - innerEdge) * (1.0 - smoothstep(2.20, 2.86, bearing));
  if (visible <= 0.0 || el < -0.02) { return vec4f(0.0); }

  let right: f32 = step(0.0, az);
  let t: f32 = tm * mix(-0.21, 0.25, right) + mix(2.8, 0.0, right);
  let cloudWidth: f32 = 1.0 - 0.14 * diffusion + 0.055 * sin(t * 0.33);
  let x: f32 = (bearing - mix(1.42, 1.32, right) - 0.26 * diffusion + 0.055 * sin(t * 0.49)) / cloudWidth;
  let arc: f32 = mix(0.44, 0.37, right) + mix(-0.21, 0.24, right) * x + 0.19 * x * x + 0.043 * sin(t * 0.7);
  let y: f32 = el - arc;
  let offset: vec2f = mix(vec2f(0.37, 0.74), vec2f(0.81, 0.28), right);
  let p: vec2f = vec2f(x - t * 0.021, y + t * 0.030);
  let warp: f32 = roseDust(p * vec2f(1.25, 1.9) + offset, 3.4);
  let q: vec2f = p + vec2f(0.16, 0.23) * (warp - 0.5);
  let mid: f32 = roseDust(q * vec2f(2.9, 5.2) + offset.yx, 1.8);
  let fine: f32 = roseDust(q * vec2f(7.0, 10.9) + offset, 0.8);
  let density: f32 = 0.44 * warp + 0.38 * mid + 0.18 * fine;

  let envelope: f32 = exp(-sq(x / 0.51)) * smoothstep(-0.02, 0.14, el) *
    (1.0 - smoothstep(0.92, 1.31, el));
  let curl: f32 = y + (warp - 0.5) * 0.21 + (mid - 0.5) * 0.045;
  let mist: f32 = exp(-sq(curl / 0.24)) * (0.22 + 1.26 * smoothstep(0.27, 0.73, density));
  let rim: f32 = exp(-sq((curl + 0.05) / 0.082)) * smoothstep(0.38, 0.73, density + 0.09 * fine);
  let strands: f32 = exp(-sq((curl - 0.13 + (fine - 0.5) * 0.045) / 0.074)) *
    exp(-sq((density - 0.59) / 0.091));
  let gaps: f32 = 1.0 - 0.67 * exp(-sq((curl - 0.048) / 0.077)) * smoothstep(0.24, 0.68, mid);

  let dustTint: vec3f = mix(vec3f(0.73, 0.078, 0.35), vec3f(0.81, 0.36, 0.15), right);
  let rimTint: vec3f = mix(vec3f(0.87, 0.23, 0.57), vec3f(1.0, 0.60, 0.32), right);
  let strandTint: vec3f = mix(vec3f(0.61, 0.16, 0.47), vec3f(0.88, 0.40, 0.19), right);
  var color: vec3f = dustTint * mist * gaps * 1.45;
  color += rimTint * rim * 2.35 + strandTint * strands * 1.28;
  let emberTint: vec3f = mix(vec3f(0.95, 0.34, 0.62), vec3f(1.0, 0.69, 0.39), right);
  let embers: f32 = exp(-sq((x + 0.10) / 0.22) - sq((curl + 0.036) / 0.105));
  color += emberTint * embers * smoothstep(0.39, 0.78, mid) * (1.70 + 0.32 * sin(t * 1.8));
  return visible * envelope * vec4f(color * mix(1.0, 1.24, right) * (1.0 - 0.23 * diffusion),
    saturate(0.44 * mist + 0.60 * rim + 0.20 * strands));
}
fn roseGlow(d: vec3f, tm: f32, reveal: f32, scheduled: bool) -> vec3f {
  let az: f32 = atan2(d.x, -d.z);
  let el: f32 = atan2(d.y, length(d.xz));
  if (el < -0.065) { return vec3f(0.0); }
  // Start near the two low sources, then light staggered strands higher and farther along the arcs.
  var opening: f32 = 1.0;
  if (reveal < 1.0) {
    let folds: f32 = 0.075 * sin(12.0 * az + 4.0 * el) + 0.035 * sin(27.0 * az - 7.0 * el);
    let delay: f32 = 0.035 + 0.69 * smoothstep(0.02, 1.07, el)
                     + 0.21 * smoothstep(0.04, 1.75, abs(az - 0.12)) + folds;
    let start: f32 = clamp(delay, 0.015, 0.77);
    opening = smoothstep(start, start + 0.23, reveal) * smoothstep(0.0, 0.78, reveal);
    if (opening <= 0.0) { return vec3f(0.0); }
  }
  let s: vec2f = vec2f(az, el) / (2.0 * PI);
  let above: f32 = smoothstep(-0.065, 0.045, el);
  let highSky: f32 = smoothstep(0.20, 0.90, el);
  let front: f32 = mix(smoothstep(0.0, 0.62, -d.z), smoothstep(0.0, 0.67, cos(az)), highSky) *
    (1.0 - smoothstep(1.32, 1.55, el));
  let diffusion: f32 = 1.0 - exp(-tm * 0.035);
  let fanSpread: f32 = highSky * (diffusion * 0.68 + 0.11 * sin(tm * 0.072 - el * 3.4));
  let goldSpread: f32 = highSky * (diffusion * 0.79 + 0.13 * sin(tm * 0.059 + el * 4.0 + 1.4));
  let fanCenter: f32 = 0.035 - 1.40 * el + 0.30 * el * el - 0.26 * fanSpread;
  let spine: f32 = 0.28 - 0.23 * el - 0.39 * el * el;
  let goldAz: f32 = 0.08 + (az - 0.08 - 0.23 * goldSpread) / (1.0 + goldSpread * 0.72);

  // Break up just the tip near the zenith. Below it the two clouds keep
  // their original overlap. The gaps widen as the loose strands drift apart.
  let tail: f32 = smoothstep(1.09, 1.42, el);
  let unfurl: f32 = 0.32 + 0.68 * diffusion;
  let strandPhase: f32 = 10.4 * az / (1.0 + 0.46 * unfurl) + 2.1 * sin(9.0 * el + az * 1.7) - tm * 0.19;
  let strand: f32 = smoothstep(mix(-0.68, 0.17, unfurl), 0.95, cos(strandPhase));
  let tipFade: f32 = 1.0 - smoothstep(1.39, 1.54, el);
  let tailVisibility: f32 = mix(1.0, mix(0.08, 1.0, strand) * tipFade, tail);

  // The pink fan narrows to a pale source at the treeline. Its filaments
  // spread as elevation rises, with diffuse coral scattering on the left.
  let fan: f32 = az + 0.18 * tail * unfurl - fanCenter;
  let travel: f32 = el - tm * 0.014;
  let span: f32 = (0.57 + 1.33 * smoothstep(-0.015, 0.66, el)) * (1.0 + 0.85 * fanSpread);
  let p: vec2f = vec2f(fan / span, travel);
  let n: f32 = roseDust(p * vec2f(2.3, 0.74) + vec2f(0.31, 0.27), 3.2);
  let n2: f32 = roseDust(p * vec2f(5.6, 1.17) + vec2f(0.71, 0.82), 1.65);
  let n3: f32 = roseDust(p * vec2f(12.0, 2.4) + vec2f(0.18, 0.61), 1.2);
  let f: f32 = p.x + (n - 0.50) * 0.064 + 0.009 * sin(travel * 18.0);
  let pink: f32 = exp(-sq((f + 0.015) / 0.065)) * (0.62 + 0.75 * n);
  let hotLip: f32 = exp(-sq((f + 0.036 + (n2 - 0.5) * 0.035) / 0.021));
  let sheets: f32 = exp(-sq((f + 0.089 + (n2 - 0.5) * 0.066) / 0.042)) *
    (0.48 + 0.73 * n2 + 0.24 * n3);
  let backlit: f32 = exp(-sq((f + 0.145) / 0.148)) * (0.24 + 0.87 * n);
  let roseEdge: f32 = (1.0 - smoothstep(0.02, 0.20, f)) * smoothstep(-0.35, -0.13, f);
  let highRose: f32 = smoothstep(0.005, 0.35, el);
  let pinkWarm: vec3f = mix(vec3f(1.0, 0.36, 0.25), vec3f(1.0, 0.022, 0.30), highRose);
  let haze: f32 = exp(-sq((f - 0.011) / 0.17)) * (0.40 + 0.60 * n);
  var rose: vec3f = pinkWarm * (4.0 * pink + 1.25 * backlit + 1.5 * haze);
  rose += mix(vec3f(1.0, 0.51, 0.39), vec3f(1.0, 0.22, 0.54), highRose) * hotLip * 2.1;
  rose += vec3f(1.0, 0.46, 0.21) * (sheets * 1.1 + roseEdge * smoothstep(0.48, 0.78, n3) * 1.08);
  rose *= 1.0 - 0.28 * fanSpread;
  let fringe: f32 = exp(-sq((f + 0.05 + 0.065 * (n2 - 0.5)) / 0.29)) * smoothstep(0.22, 0.68, n * 0.50 + n3 * 0.50);
  rose += vec3f(0.72, 0.20, 0.50) * fringe * highSky * (0.26 + 1.10 * diffusion);
  let tip: vec2f = vec2f(az - 0.085, el + 0.025);
  rose += vec3f(1.0, 0.54, 0.38) * (3.45 * exp(-length(tip * vec2f(15.0, 9.0))) + 2.7 * exp(-dot(tip, tip) * 215.0));

  // A turbulent dust cloud with several swirls at different scales. Density
  // and opacity rise independently so a bright rim can sit against dark gas.
  let e: vec2f = vec2f(goldAz - spine - 0.26 * tail * unfurl, el);
  let adv: vec2f = vec2f(e.x + tm * 0.0025, e.y - tm * 0.007);
  let w: vec2f = vec2f(roseDust(adv * 1.33 + vec2f(0.17, 0.49), 3.7), roseDust(adv * 1.24 + vec2f(0.65, 0.26), 3.7)) - 0.50;
  let g: vec2f = adv + w * vec2f(0.29, 0.21);
  let low: f32 = roseDust(g * 2.05 + vec2f(0.54, 0.75), 3.2);
  let mid: f32 = roseDust(g * 5.35 + vec2f(0.25, 0.30), 1.7);
  let fine: f32 = roseDust(g * 11.7 + vec2f(0.86, 0.39), 0.0);
  let chip: f32 = roseDust(g * 27.0 + vec2f(0.23, 0.67), 0.0);
  let m: f32 = low * 0.41 + mid * 0.32 + fine * 0.19 + chip * 0.08;
  let edge: f32 = e.x + w.x * 0.22 + (mid - 0.51) * 0.09;
  let billow: f32 = exp(-sq((e.x + w.x * 0.14) / 0.29));
  let shoulder: f32 = exp(-sq((edge - 0.105) / 0.14));
  let cleft: f32 = exp(-sq((edge + 0.075 + (low - 0.5) * 0.06) / 0.090));
  let veil: f32 = billow * (0.37 + 0.63 * smoothstep(0.37, 0.74, low + mid * 0.14));
  let face: f32 = shoulder * smoothstep(0.32, 0.76, m + 0.06 * fine);
  let ridges: f32 = shoulder * exp(-sq((m - 0.59) / 0.065)) * smoothstep(0.40, 0.77, fine * 0.68 + mid * 0.32);
  let dust: f32 = veil * (0.14 + 0.86 * (1.0 - cleft));
  let wrinkles: f32 = 0.75 + 0.25 * sin(4.5 * low + 3.3 * mid - tm * 0.61);
  var gold: vec3f = vec3f(0.93, 0.25, 0.24) * dust * 1.30;
  gold += vec3f(1.00, 0.36, 0.19) * face * 1.85 + vec3f(1.0, 0.53, 0.29) * ridges * wrinkles * 2.5;
  let broken: f32 = pow(saturate(chip * 0.63 + fine * 0.37), 7.0) * veil;
  gold += broken * mix(vec3f(0.99, 0.16, 0.38), vec3f(1.0, 0.61, 0.30), smoothstep(0.31, 0.68, mid)) * 5.4;
  gold += vec3f(0.53, 0.05, 0.20) * veil * cleft * smoothstep(0.56, 0.79, fine);
  let topHaze: f32 = exp(-sq((goldAz - 0.015 + 0.25 * el) / (0.55 + 0.22 * goldSpread))) * highSky;
  gold += vec3f(0.99, 0.38, 0.32) * topHaze * (0.36 + 0.85 * low);

  let pockets: f32 = smoothstep(0.28, 0.68, mid * 0.64 + fine * 0.30 + low * 0.15);
  let cluster: f32 = saturate(veil * (0.28 + 1.25 * pockets) * (0.44 + 0.56 * (1.0 - cleft)) + 0.58 * shoulder);
  let mainOuterEdge: f32 = mix(-fanCenter + 0.43, 0.08 + 0.23 * goldSpread + (spine - 0.08) * (1.0 + goldSpread * 0.72) + 0.56, step(0.0, az));
  let flank: vec4f = roseFlank(az, el, tm, diffusion, max(0.78, mainOuterEdge));
  let flecks: f32 = max(mix(cluster, 0.76 * roseEdge + fringe * highSky * diffusion * 0.32, 0.34) * front * tailVisibility, 0.79 * flank.a);
  let small: vec3f = roseStars(s, 2600.0, 19.0, 0.065 + 0.89 * flecks, 0.35 + 11.6 * flecks, 0.80, tm);
  let medium: vec3f = roseStars(s, 1160.0, 67.0, 0.055 + 0.82 * flecks, 0.58 + 10.4 * flecks, 0.94, tm);
  let bright: vec3f = roseStars(s, 460.0, 41.0, 0.15 + 0.42 * flecks, 2.45 + 8.0 * flecks, 1.0, tm);
  let uv: vec2f = vec2f(goldAz, el);
  var knots: vec3f = roseEmber(uv, vec2f(0.45, 0.073), 0.112, vec3f(1.0, 0.40, 0.085), 10.5, tm);
  knots += roseEmber(uv, vec2f(0.36, 0.177), 0.087, vec3f(1.0, 0.65, 0.30), 9.4, tm);
  knots += roseEmber(uv, vec2f(0.285, 0.295), 0.069, vec3f(1.0, 0.52, 0.37), 7.0, tm);
  knots += roseEmber(uv, vec2f(0.15, 0.485), 0.141, vec3f(1.0, 0.58, 0.43), 8.0, tm);
  knots += roseEmber(uv, vec2f(0.023, 0.703), 0.150, vec3f(1.0, 0.48, 0.33), 9.0, tm);
  let stars: f32 = select(1.0, smoothstep(0.08, 0.53, flecks) * smoothstep(0.28, 0.90, reveal), scheduled);
  let embers: f32 = select(1.0, smoothstep(0.16, 0.81, reveal), scheduled);
  return above * opening * ((rose + gold + knots * embers) * front * tailVisibility + flank.rgb + stars * (small + medium + bright));
}
fn roseSky(d: vec3f, tm: f32) -> vec3f {
  return roseHaze(d) + roseGlow(d, tm, 1.0, false);
}
`;
