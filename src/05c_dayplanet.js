// The planet is fixed behind the local atmosphere with its bright limb oriented toward the sun.
const DayPlanet = (() => {
  const azimuth = 0.575, elevation = -0.17, radius = 0.75;
  const direction = [Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), -Math.cos(azimuth) * Math.cos(elevation)];
  const visibility = (style, sunElevation) => style === 'hanyan' ? smooth(0.018, 0.105, sunElevation) : 0;
  const planet = { direction, radius, visibility, texture: null, stardust: null };

  async function loadTexture(gfx, encoded, format) {
    const image = new Image();
    image.src = 'data:image/png;base64,' + encoded;
    await image.decode();
    const w = image.naturalWidth, h = image.naturalHeight;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const data = new Uint8Array(ctx.getImageData(0, 0, w, h).data.buffer);
    const texture = gfx.texture({ w, h, data, format, filter: 'linear', wrap: 'clamp', mips: true });
    gfx.genMips(texture);
    return texture;
  }

  planet.init = async function (gfx) {
    if (typeof document === 'undefined') return;
    const base = document.getElementById('day-planet-image')?.textContent;
    const dust = document.getElementById('day-planet-stardust-image')?.textContent;
    if (!base || !dust) return;
    try {
      planet.stardust = await loadTexture(gfx, dust, 'rgba8');
      planet.texture = await loadTexture(gfx, base, 'rgba8srgb');
    } catch (error) {
      if (planet.stardust) gfx.destroyTexture(planet.stardust);
      planet.stardust = null;
      console.warn('Could not load the daylight planet image.', error);
    }
  };

  return planet;
})();

const DAY_PLANET_SSL = `
fn planetDustUV(disc: vec2f, forward: f32, shellRadius: f32, turn: f32, scale: f32) -> vec2f {
  // Front intersection of the camera ray with a spherical layer around the planet.
  let impact: vec2f = disc * ${Math.sin(DayPlanet.radius).toFixed(6)};
  let along: f32 = forward - sqrt(max(0.0, sq(shellRadius) - dot(impact, impact)));
  let surface: vec2f = along * impact;
  let depth: f32 = along * forward - 1.0;
  // Rotate the shell in 3D and project the point back into the emission map.
  let x: f32 = surface.x * cos(turn) + depth * sin(turn);
  let z: f32 = 1.0 + depth * cos(turn) - surface.x * sin(turn);
  let ray: vec3f = normalize(vec3f(x, surface.y, z));
  return 0.5 + ray.xy * scale;
}

fn planetNebula(uv: vec2f, center: vec2f, span: f32, angle: f32) -> f32 {
  let p: vec2f = uv - center;
  let along: f32 = dot(p, vec2f(cos(angle), sin(angle))) / span;
  let across: f32 = dot(p, vec2f(-sin(angle), cos(angle)));
  let taper: f32 = 1.0 - smoothstep(0.32, 1.0, abs(along));
  if (taper <= 0.0 || abs(across) > 0.17) { return 0.0; }
  let bend: f32 = across + 0.027 * sin(along * 3.9) + 0.014 * along * along;
  let filaments: f32 = fbm2(vec2f(7.0 * along, bend * 135.0) + vec2f(8.7, 4.1));
  let width: f32 = mix(0.014, 0.037, taper);
  let veil: f32 = exp(-sq((bend + (filaments - 0.5) * 0.033) / width));
  let strand: f32 = exp(-sq((bend - 0.018 + 0.010 * sin(along * 8.0)) / (width * 0.33)));
  return taper * (0.72 * veil * smoothstep(0.28, 0.74, filaments) + 0.28 * strand * filaments);
}

fn planetStardust(disc: vec2f, forward: f32, lod: f32, scale: f32) -> vec3f {
  let t: f32 = U.camPos.w;
  let low: vec2f = planetDustUV(disc, forward, 0.695, sin(t * 0.22) * 0.10, scale);
  let high: vec2f = planetDustUV(disc, forward, 0.715, sin(t * 0.17 + 0.7) * -0.15, scale);
  let silver: f32 = texLod(tPlanetDust, low, lod).r;
  let gold: f32 = texLod(tPlanetDust, high, lod).g;
  let a: f32 = hash21(low * 173.0 + 204.0);
  let b: f32 = hash21(high * 181.0 + 241.0);
  let pulseA: f32 = 0.91 + 0.30 * sin(t * mix(1.6, 3.9, a) + a * 37.0);
  let pulseB: f32 = 0.87 + 0.37 * sin(t * mix(1.3, 3.4, b) + b * 29.0);
  // Fine clouds occupy the same two curved layers as the drifting lights.
  let silverVeil: f32 = planetNebula(low, vec2f(0.68, 0.30), 0.23, 0.40);
  let goldVeil: f32 = planetNebula(high, vec2f(0.88, 0.43), 0.16, 0.86);
  let veilFade: f32 = 1.0 - smoothstep(0.86, 0.99, length(disc));
  let clouds: vec3f = vec3f(0.94, 0.93, 1.0) * (1.10 * silverVeil)
                   + vec3f(1.0, 0.88, 0.75) * (0.86 * goldVeil);
  return vec3f(0.70, 0.88, 1.0) * (5.3 * silver * pulseA)
       + vec3f(1.0, 0.80, 0.58) * (4.6 * gold * pulseB) + clouds * veilFade;
}

fn dayPlanet(d: vec3f, rayDx: vec3f, rayDy: vec3f, air: vec3f) -> vec3f {
  let center: vec3f = M.planet.xyz;
  let sinRadius: f32 = ${Math.sin(DayPlanet.radius).toFixed(6)};
  let extent: f32 = 1.22 * sinRadius;
  let forward: f32 = dot(d, center);
  if (forward < sqrt(1.0 - extent * extent)) { return air; }
  let toSun: vec3f = U.sunDir.xyz - center * dot(U.sunDir.xyz, center);
  let litUp: vec3f = normalize(toSun);
  let litRight: vec3f = cross(center, litUp);
  let disc: vec2f = vec2f(dot(d, litRight), -dot(d, litUp)) / sinRadius;
  let r: f32 = length(disc);
  let textureRadius: f32 = 544.0 / 1152.0;
  let scale: f32 = textureRadius / sinRadius;
  let uv: vec2f = 0.5 + disc * textureRadius;
  // Match the local screen footprint, including foreshortening toward the edge of the disc.
  let dx: vec2f = vec2f(dot(rayDx, litRight), dot(rayDx, litUp));
  let dy: vec2f = vec2f(dot(rayDy, litRight), dot(rayDy, litUp));
  let footprint: f32 = max(length(dx), length(dy)) * scale * texSize(tPlanet).y;
  let lod: f32 = log2(max(1.0, footprint));
  let body: vec4f = texLod(tPlanet, uv, lod);
  let horizon: f32 = smoothstep(-0.035, 0.155, d.y);
  let visibility: f32 = M.planet.w * mix(0.22, 0.97, horizon);
  let sunlight: vec3f = M.sd.rgb / max(0.001, max(M.sd.r, max(M.sd.g, M.sd.b)));
  let warmWhite: vec3f = mix(vec3f(1.0), sunlight, 0.65);
  let coverage: f32 = body.a * visibility;
  // Fill the blown-out part of the source image with detail from the adjacent terrain.
  let blownOut: f32 = smoothstep(0.44, 0.87, luma(body.rgb));
  let fill: f32 = smoothstep(0.32, 0.78, -disc.y) * mix(blownOut, 1.0, smoothstep(0.981, 1.0, r));
  var surface: vec3f = body.rgb;
  if (fill > 0.001) {
    let donor: vec2f = vec2f(0.88 * disc.x - 0.19 * disc.y + 0.06, 0.77 * disc.y + 0.67);
    let detail: vec3f = texLod(tPlanet, 0.5 + donor * textureRadius, lod).rgb;
    let silverDetail: vec3f = mix(detail, vec3f(luma(detail)), 0.48);
    surface = mix(surface, silverDetail * mix(1.14, 1.47, smoothstep(0.56, 1.0, r)), fill);
  }
  let highlights: f32 = smoothstep(0.46, 0.91, luma(surface)) * smoothstep(0.50, 1.0, -disc.y);
  let planetLight: vec3f = mix(surface, warmWhite * luma(surface), 0.68 * highlights) * 3.8;
  // A tight limb catches the sun, with a softer falloff in the surrounding air.
  let sunward: f32 = -disc.y / max(r, 0.001);
  let facing: f32 = smoothstep(0.955, 1.0, sunward);
  let rim: f32 = exp(-abs(r - 1.0) * 132.0);
  let glow: f32 = exp(-abs(r - 1.0) * 48.0);
  let capLight: vec3f = warmWhite * facing * (1.50 * rim + 0.94 * glow);
  var dustLight: vec3f = vec3f(0.0);
  if (r < 1.0 && coverage > 0.001) {
    dustLight = planetStardust(disc, forward, lod, scale) * coverage * (1.0 - 0.8 * facing * glow);
  }
  return mix(air, planetLight, coverage) + dustLight + capLight * M.planet.w * mix(0.57, 1.0, horizon);
}
`;
