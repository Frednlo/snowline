// ---------------------------------------------------------------- weather: clear skies, light snow, heavy snow and thunderstorms
// Heavy snow comes under a broken overcast. The clouds roll in first and the snowfall thickens after them (seven seconds when a weather is
// chosen by hand, about half a minute when the day chooses it), the wind rises and gusts, the light goes flat and soft while the sun is in,
// and now and then a break drifts across the sun and lets it out for a while. The far city and ranges fade to shapes behind the falling snow;
// the run ahead stays readable. Every so often lightning flickers inside the cloud (two or three strokes within a third of a second; sometimes
// a bolt is seen far off): its light is what lights the slope, and its thunder rolls in later by its distance, muffled by the snow.
// Which weather it is comes from the day's clock (one real second is one minute), a seeded run of spells. Lightning and the breaks in the
// cloud still run on the game's own clock.
//   Weather.levels (clear / light / heavy / storm / aurora), .level, .auto / .setAuto(on) (the day's own weather, the default), .set(id) (eases there and holds it), .set(id, true) (there at once), .flash(opt), .sun(v)
//   .tune / .configure(o) / .spellAt(t): the probabilities, the lengths, the fade and the seed (developer mode edits these)
//   .shown(): what the corner should say (including thunderstorms and aurora)
// For others to read:.k (0 clear or light.. 1 heavy).dust (0 a bare sky.. 1 the diamond dust of Light snow).kc (cloud).ks (snowfall).v.wind.hush
const STORM_BOLT_GAIN = 2.4;
const STORM_RANGE_MIN = 2.8, STORM_RANGE_MAX = 8.1;
const STORM_UPPER_NEAR = 3.18, STORM_UPPER_FAR = 3.92;
const stormRangeForDistance = dist => clamp(1.95 + 0.0022 * dist, STORM_RANGE_MIN, STORM_RANGE_MAX);
const Weather = (() => {
  const forecastLevels = [['clear', "Clear"], ['light', "Light snow"], ['heavy', "Heavy snow"], ['storm', "Thunderstorm"]];
  const W = { forecastLevels, levels: [...forecastLevels, ['aurora', "Aurora"]], level: 'clear', k: 0, dust: 0, kc: 0, ks: 0, storm: 0, v: 1, hold: null, wind: 1, hush: 0, gust: 0, ramp: 7,
    off: [0, 0, 0], cloud: [0, 0], windNow: [1.2, 0, 0.4], F: 0, fl: null, flashes: 0, flashAt: -1, ex: null, hole: [0.6, 0, 0, 0], cityK: 1, cityOut: 0 };
  // the two kinds of heavy snow the owner can pick between (Variants 'snow'). a: snow showers under a broken sky, the sun out for a while now and
  // then (the owner's own words); b: a blizzard, thicker and windier, the sun seldom out (and then mostly as a pale disc), lightning more often.
  // sig/D: how thick the falling snow is and how far off it levels out (m); sky: how thick it is against the sky; hid/out: spells of the sun
  // in and out (s); thin: the share of breaks that only thin the cloud; flash: seconds between flashes; wind (m/s) and its gusts; flakes: how many
  const KIND = {
    a: { sig: 0.0021, D: 900, sky: 1.75, hid: [12, 34], out: [7, 22], thin: 0.3, flash: [18, 44], wind: 4.8, gust: 0.38, flakes: 1.0, seed: 77031 },
    b: { sig: 0.0034, D: 760, sky: 2.3, hid: [24, 58], out: [5, 11], thin: 0.55, flash: [11, 30], wind: 7.5, gust: 0.5, flakes: 1.35, seed: 51137 },
  };
  const kind = () => (typeof Variants !== 'undefined' && KIND[Variants.val.snow]) ? Variants.val.snow : 'a';
  if (typeof Variants !== 'undefined') Variants.def('snow', "Heavy snow style", [['a', "Showers"], ['b', "Blizzard"]], 'a');
  W.kind = kind; W.KIND = KIND;
  // (what moves on screen when the kind is changed is eased there over a second or two: no snap)
  const NUM = ['sig', 'D', 'sky', 'wind', 'gust', 'flakes']; W.P = Object.assign({}, KIND[kind()]);
  // ---- the sun's own story under the overcast: long spells behind the cloud, shorter ones out in a break that drifts across it from upwind.
  // Precomputed, read off the game clock. A break is a round hole in the cloud (radius R, soft edge E) whose centre slides past the sun at w rad/s:
  // its edge takes `tr` seconds to cross the disc, and the sun stands clear in it for `out` seconds. It is seen coming for a few seconds before
  // and drifting away after.
  const E = 0.07, spans = {};
  for (const id in KIND) {
    const P = KIND[id], r = RNG(P.seed), L = []; let t = 3;
    for (let i = 0; i < 160; i++) {
      const hid = lerp(P.hid[0], P.hid[1], r()), out = lerp(P.out[0], P.out[1], r()), tr = 3.2 + 2.6 * r(), deep = r() < P.thin ? 0.45 + 0.3 * r() : 1;
      L.push({ a: t + hid, out, tr, deep, y: (r() - 0.5) * 0.05 }); t += hid + out + 2 * tr;
    }
    spans[id] = { L, T: t };
  }
  // where the break nearest the sun is: [offset along the drift (rad), offset across, radius, how clear it is 0..1]
  function holeAt(t) {
    if (W.hold !== null) return W.hold < 0.5 ? [0, 0, 0.24, 1] : [0.6, 0, 0.24, 0];
    const S = spans[kind()], tt = ((t % S.T) + S.T) % S.T;
    for (const b of S.L) {
      const end = b.a + b.out + 2 * b.tr; if (tt < b.a - 9) break; if (tt > end + 9) continue;
      const w = 2 * E / b.tr, R = E + w * b.out / 2, mid = b.a + b.tr + b.out / 2;
      return [(tt - mid) * w, b.y, R, b.deep * smooth(b.a - 9, b.a - 5, tt) * smooth(end + 9, end + 5, tt)];
    }
    return [0.6, 0, 0, 0];
  }
  // (the break is a tear stretched along the drift, ST times longer than it is wide: H[2] is its half length, the sky draws it the same way)
  const ST = 3, sunIn = H => 1 - H[3] * smooth(H[2] + E, H[2] - E, Math.hypot(H[0], H[1] * ST));

  // Automatic weather starts clear and builds one passing shower.
  // Subsequent spells follow the weather clock. Explicit weather choices hold.
  W.auto = true;
  const OPEN_DISTANCE = 24, OPEN_PEAK = 24, OPEN_EASE = 34, OPEN_END = 48;
  let startZ = 0, previousTime = -1, snowAge = -1, skipOpening = false;
  function opening(dt) {
    if (typeof Game === 'undefined' || !Game.s) return null;
    const active = Game.mode === 'run' || Game.mode === 'scenic', z = Game.s.p[2];
    if (Game.mode !== 'hold') {
      if (!active || previousTime < 0 || Game.runT < previousTime) {
        startZ = z; snowAge = -1; skipOpening = false;
      }
      previousTime = active ? Game.runT : -1;
      if (active && (Sky.rate > 1 || (snowAge < 0 && Sky.clock + lockedElapsed >= Sky.times.day + openingSpan()))) skipOpening = true;
      if (active && snowAge < 0 && startZ - z >= OPEN_DISTANCE) snowAge = 0;
      if (active && snowAge >= 0) snowAge += dt;
    }
    if (!W.auto || skipOpening || (Sky.rate ?? 1) > 1 || snowAge >= OPEN_END) return null;
    return [smooth(5, OPEN_PEAK, snowAge) * (1 - smooth(OPEN_EASE, OPEN_END, snowAge)), smooth(0, 9, snowAge)];
  }
  const WX_WEIGHTS = { clear: 0.30, light: 0.42, heavy: 0.16, storm: 0.12 };
  W.tune = { seed: 41001, ramp: 30, noRepeat: true, p: { ...WX_WEIGHTS }, dur: { clear: [90, 180], light: [150, 300], heavy: [22, 32], storm: [35, 55] } };
  const IDS = forecastLevels.map(([id]) => id);
  let cache = { key: '', spells: [], lo: 0, hi: 0, t0: 0, t1: 0 };
  function span(id, u) { const d = W.tune.dur[id] || W.tune.dur.light, lo = Math.max(8, Math.min(d[0], d[1])), hi = Math.max(lo, d[0], d[1]); return lo + (hi - lo) * u; }
  function openingSpan() { return span('light', hash2(19, W.tune.seed >>> 0)); }
  function pick(weights, u, exclude) {
    const choices = IDS.filter(id => id !== exclude && weights[id] > 0);
    let remaining = u * choices.reduce((sum, id) => sum + weights[id], 0);
    for (const id of choices) {
      remaining -= weights[id];
      if (remaining < 0) return id;
    }
    return choices.at(-1) ?? exclude;
  }
  function roll(i, avoid) {
    const seed = W.tune.seed >>> 0;
    if (i === 0) return { id: 'light', dur: openingSpan() };
    const p = W.tune.p, weights = IDS.some(id => p[id] > 0) ? p : WX_WEIGHTS;
    let id = pick(weights, hash2(i * 2 + 3, seed));
    if (W.tune.noRepeat && id === avoid) id = pick(weights, hash2(i * 2 + 7, seed), avoid);
    return { id, dur: span(id, hash2(i * 2 + 5, seed)) };
  }
  function tuneKey() {
    const t = W.tune, p = t.p, d = t.dur;
    return [t.seed >>> 0, t.noRepeat ? 1 : 0, ...IDS.flatMap(id => [p[id], d[id].join(',')])].join('|');
  }
  // spells laid end to end from the afternoon the day opens on (Sky.times.day). Built out only as far as a clock asks.
  function atRel(x) {
    const key = tuneKey();
    if (key !== cache.key) cache = { key, spells: [], lo: 0, hi: 0, t0: 0, t1: 0 };
    if (!cache.spells.length) { const s = roll(0, null); cache.spells.push(s); cache.t1 = s.dur; cache.hi = 1; }     // spell 0 is the opening Light snow, so the one before it can avoid it
    let guard = 0;
    while (x >= cache.t1 && guard++ < 100000) { const prev = cache.spells.length ? cache.spells[cache.spells.length - 1].id : null; const s = roll(cache.hi, cache.hi ? prev : null); cache.spells.push(s); cache.t1 += s.dur; cache.hi++; }
    while (x < cache.t0 && guard++ < 100000) { const avoid = cache.spells.length ? cache.spells[0].id : null; const s = roll(cache.lo - 1, avoid); cache.spells.unshift(s); cache.t0 -= s.dur; cache.lo--; }
    let t = cache.t0;
    for (let i = 0; i < cache.spells.length; i++) { const s = cache.spells[i]; if (x < t + s.dur) return { id: s.id, dur: s.dur, left: t + s.dur - x }; t += s.dur; }
    const s = cache.spells[cache.spells.length - 1] || { id: 'light', dur: 1 }; return { id: s.id, dur: s.dur, left: 0 };
  }
  // Holding the hour freezes the sun, while automatic weather continues during play.
  // A deliberate time change anchors the forecast to the newly selected hour.
  let lockedElapsed = 0;
  W.spellAt = function (t) {
    const origin = (typeof Sky !== 'undefined' && Sky.times) ? Sky.times.day : 0;
    return atRel((t == null ? Sky.clock + lockedElapsed : t) - origin);
  };
  W.configure = function (o) {
    if (!o) return W.tune;
    const t = W.tune;
    if (o.seed != null && o.seed === o.seed) t.seed = o.seed >>> 0;
    if (o.ramp != null && o.ramp === o.ramp) t.ramp = clamp(+o.ramp, 0.5, 120);
    if (o.noRepeat != null) t.noRepeat = !!o.noRepeat;
    if (o.p) for (const k of IDS) if (o.p[k] != null && o.p[k] === o.p[k]) t.p[k] = clamp(+o.p[k], 0, 1);
    if (o.dur) for (const k of IDS) if (o.dur[k]) {
      let lo = +o.dur[k][0], hi = +o.dur[k][1];
      if (!(lo >= 5)) lo = t.dur[k][0]; if (!(hi >= lo)) hi = Math.max(lo, t.dur[k][1]); t.dur[k] = [lo, hi];
    }
    cache.key = '';
    if (W.auto && typeof Sky !== 'undefined') { const s = W.spellAt(); if (s) W.level = s.id; }
    return W.tune;
  };
  const mixOf = id => id === 'heavy' ? [1, 1] : id === 'light' ? [0, 1] : [0, 0];     // [k, dust]
  let primed = false;
  function autoStep() {
    if (!W.auto || typeof Sky === 'undefined') return;
    const id = W.spellAt().id;
    if (!primed) {
      primed = true;
      if (id !== W.level) [W.k, W.dust] = mixOf(id);
    }
    if (id !== W.level) W.level = id;
  }
  W.setAuto = function (on) {
    W.auto = on !== false;
    if (W.auto && typeof Sky !== 'undefined') {
      if (W.level === 'aurora') Sky.holdAuroraNight(false);
      W.level = W.spellAt().id;
    }
    return W.auto;
  };
  W.set = function (id, now) {
    if (!W.levels.some(l => l[0] === id)) return W.level;
    if (id !== W.level) W.flashAt = -1;
    if (id === 'aurora' || W.level === 'aurora') Sky.holdAuroraNight(id === 'aurora');
    W.level = id; W.auto = false;
    if (now) { const m = mixOf(id); W.k = m[0]; W.dust = m[1]; W.storm = id === 'storm' ? 1 : 0; W.ex = null; W.mix(); }
    return W.level;
  };
  // what the corner says: the picture, not the spell it is on its way toward. Aurora only once the snow is not hiding it.
  W.shown = function () {
    if (W.storm >= 0.45) return 'storm';
    let id = W.k >= 0.45 ? 'heavy' : (W.dust < 0.35 && W.k < 0.25) ? 'clear' : 'light';
    if (id !== 'heavy' && typeof Starlight !== 'undefined' && Starlight.reveal() >= 0.18) return 'aurora';
    const originalSky = typeof Starlight === 'undefined' || (!Starlight.preset() && Starlight.originalSkyEffects() > 0.01);
    if (id !== 'heavy' && originalSky && typeof Sky !== 'undefined' && (Sky.stars || 0) > 0.45 && Sky.show && Sky.show() === 'aurora') id = 'aurora';
    return id;
  };
  W.sun = function (v) { W.hold = v == null ? null : +v; W.hole = holeAt(App.t); W.v = sunIn(W.hole); W.ex = null; };
  W.mix = function () { W.kc = Math.max(smoother(0, 0.75, W.k), W.storm); W.ks = smoother(0.2, 1, W.k); };
  { const q = typeof location !== 'undefined' ? location.search : '', m = /[?&]wx=(\w+)/.exec(q); if (m) W.set(m[1], true); if (/[?&]manual\b/.test(q)) W.auto = false; }   // (test renders hold the weather)

  // ---- lightning. Return strokes travel down the same channel. The storm arc starts high in the cloud volume.
  const FC = [0.70, 0.82, 1.0];
  function stormTop(dist, altitude) {
    const far = smooth(STORM_RANGE_MIN, STORM_RANGE_MAX, stormRangeForDistance(dist));
    return Math.atan2(altitude, lerp(STORM_UPPER_NEAR, STORM_UPPER_FAR, far));
  }
  function stormLocation() {
    const p = Render.cam.pos || Game.s.p;
    const segment = Course.at(-p[2]);
    const sector = Math.floor(-p[2] / 600);
    const r = RNG(3187 + (Course.seed || 0) + W.flashes * 211 + sector * 139);
    const wide = smooth(18, 38, segment.hw);
    const roll = r();
    const kind = roll < 0.19 ? 'sheet' : roll < 0.44 ? 'single' : 'cluster';
    const range = kind === 'sheet' ? lerp(1450, 2800, r()) : lerp(570, 1580, r());
    const ahead = Course.at(-p[2] + range);
    const bearing = Math.atan2(ahead.cx - p[0], range);
    const spread = lerp(0.32, 0.64, wide);
    return { az: bearing + (2 * r() - 1) * spread, dist: range, kind,
      count: kind === 'cluster' ? 2 + Number(r() < lerp(0.55, 0.90, wide)) : 1 };
  }
  function strike(o = {}) {
    const r = RNG(9001 + 7919 * W.flashes++), f = Render.cam.fwd, yaw = Math.atan2(f[0], -f[2]);
    const storm = o.bolt !== false && W.level === 'storm';
    const fl = { t0: App.t, az: o.az != null ? o.az : yaw + (r() - 0.5) * 2.0, el: o.el != null ? o.el : 0.12 + 0.28 * r(), dist: o.dist || 900 + 3600 * r() * r(),
      bolt: o.bolt != null ? !!o.bolt : r() < 0.42, seed: 1 + Math.floor(r() * 997), st: [] };
    fl.top = Math.atan2(1300, fl.dist) * (0.8 + 0.25 * r());                      // the cloud base, seen at that distance
    if (storm) {
      const form = o.kind || 'cluster';
      fl.bolt = form !== 'sheet';
      fl.top = fl.el = o.el ?? stormTop(fl.dist, lerp(2.90, 3.50, r()));
      const again = lerp(0.098, 0.205, r());
      const strength = form === 'sheet' ? lerp(0.56, 0.80, r()) : 1.0;
      fl.st = [[0, strength], [again, strength * lerp(0.30, 0.65, r())]];
      if (r() < 0.32) fl.st.push([again + lerp(0.055, 0.108, r()), strength * 0.24]);
      fl.branches = [];
      const sides = r() < 0.5 ? [-1, 1] : [1, -1];
      const count = form === 'cluster' ? o.count ?? 3 : 1;
      let lag = 0;
      for (let i = 1; i < count; i++) {
        const dist = fl.dist * lerp(0.79, 1.75, r());
        const az = fl.az + sides[i - 1] * lerp(0.09, 0.30, r());
        const top = stormTop(dist, lerp(1.82, 2.99, r()));
        const gain = lerp(0.37, 0.72, r()) * clamp(Math.sqrt(fl.dist / dist), 0.70, 1.0);
        lag += lerp(0.017, 0.081, r());
        const st = [[lag, gain], [lag + lerp(0.072, 0.16, r()), gain * lerp(0.28, 0.72, r())]];
        fl.branches.push({ az, top, dist, seed: fl.seed + i * 127, st, bolt: r() > 0.16 });
      }
    } else {
      const n = o.strokes || (2 + (r() < 0.55 ? 1 : 0)); let ts = 0;
      for (let i = 0; i < n; i++) { fl.st.push([ts, i === 0 ? 0.8 + 0.2 * r() : 0.45 + 0.55 * r()]); ts += 0.05 + 0.09 * r(); }
    }
    W.fl = fl;
    // the thunder, from where the flash was, by the time the sound has come that far
    const rig = typeof Sound !== 'undefined' && Sound.rig; if (rig && rig.thunder) rig.thunder(Sound.now() + fl.dist / 343, fl.dist, clamp(Math.sin(fl.az - yaw) * 0.8, -0.8, 0.8), fl.bolt);
    return fl;
  }
  W.flash = function (o) { return strike(o); };
  function channelLight(channel, age) {
    let light = 0;
    for (const [start, strength] of channel.st) {
      const u = age - start;
      if (u >= 0) light += strength * (Math.exp(-u / 0.034) + 0.16 * Math.exp(-u / 0.18));
    }
    return light;
  }
  function flashLight(t) {
    const f = W.fl;
    if (!f) return 0;
    const age = t - f.t0;
    if (age > 2 || age < 0) { W.fl = null; return 0; }
    f.light = channelLight(f, age);
    let F = f.light;
    for (const branch of f.branches || []) {
      branch.light = channelLight(branch, age);
      F += branch.light * 0.4;
    }
    return F;
  }

  W.update = function (dt) {
    const t = App.t, P = W.P, KP = KIND[kind()], kp = 1 - Math.exp(-dt / 1.5);
    for (const n of NUM) P[n] += (KP[n] - P[n]) * kp;
    // toward the chosen weather, at an even pace: the cloud leads, the snowfall follows (and on the way back the snow eases before the sky clears)
    const prev = W._ck; W._ck = typeof Sky !== 'undefined' ? Sky.clock : 0;
    const lapse = typeof Sky !== 'undefined' && Sky.rate > 1 ? Sky.rate : 1;
    const delta = prev == null ? 0 : Math.abs(W._ck - prev);
    const clockHeld = typeof Sky !== 'undefined' && Sky.rate === 0;
    const retimed = clockHeld ? delta > 0.0001 : delta > Math.max(0.05, dt) * 3 * lapse;
    if (retimed) lockedElapsed = 0;
    else if (W.auto && clockHeld && typeof Game !== 'undefined' && (Game.mode === 'run' || Game.mode === 'scenic')) lockedElapsed += dt;
    const intro = opening(dt);
    if (!intro) autoStep();
    const m = mixOf(W.level);
    const ease = W.auto ? Math.max(Math.min(1.5, W.tune.ramp), W.tune.ramp / lapse) : W.ramp;
    const stormEase = W.auto ? Math.min(ease, Math.max(1.5, (m[0] > W.k ? 12 : 14) / lapse)) : ease;
    const step = (cur, tgt, seconds) => cur === tgt ? cur : tgt > cur ? Math.min(tgt, cur + dt / seconds) : Math.max(tgt, cur - dt / seconds);
    if (intro) {
      W.k = intro[0]; W.dust = intro[1];
      W.level = W.k >= 0.45 ? 'heavy' : W.dust > 0.001 ? 'light' : 'clear';
      primed = true;  // blend into the day clock when the opening shower ends
    } else if (retimed && W.auto) { W.k = m[0]; W.dust = m[1]; } else { W.k = step(W.k, m[0], stormEase); W.dust = step(W.dust, m[1], ease); }
    W.storm = step(W.storm, W.level === 'storm' ? 1 : 0, 4);
    W.mix();
    // the break nearest the sun: carried along smoothly (and so also when the kind of snow is changed)
    const H = holeAt(t), kh = 1 - Math.exp(-dt / 0.6); for (let i = 0; i < 4; i++) W.hole[i] += (H[i] - W.hole[i]) * kh;
    W.v = lerp(sunIn(W.hole), 1, W.storm);
    // the wind: the light breeze of a clear day, rising to a gusting wind in heavy snow (gusts of a few seconds; it swings a little with them)
    const windK = Math.max(W.ks, W.storm);
    const g = vnoise1(t * 0.21, 3) * 0.65 + vnoise1(t * 0.57, 4) * 0.35, ws = lerp(1, P.wind / 1.265 * (1 + P.gust * g), windK), ang = 0.3218 + 0.16 * windK * vnoise1(t * 0.13, 5);
    W.gust = g; W.windNow = [1.265 * ws * Math.cos(ang), 0, 1.265 * ws * Math.sin(ang)];
    if (typeof App !== 'undefined') App.state.wind = W.windNow;
    // where the wind has carried the air so far (the falling snow rides it: a change of wind must not jump the flakes), and the cloud, which
    // moves four times as fast up there
    for (let i = 0; i < 3; i++) W.off[i] += W.windNow[i] * dt;
    W.cloud[0] = (W.cloud[0] + W.windNow[0] * dt * 4) % 60000; W.cloud[1] = (W.cloud[1] + W.windNow[2] * dt * 4) % 60000;
    W.wind = 1 + 0.45 * windK; W.hush = 0.65 * W.ks;
    // the far city behind the snowfall: a dim shape, its lights no more than their glow on the cloud's underside (the sky draws the towers
    // with this, and the lights drawn over the sky by Vista.drawLights are turned down by it for as long as they are drawn)
    W.cityOut = W.kc * lerp(0.45, 0.9, typeof Sky !== 'undefined' ? Sky.night || 0 : 0);     // (by day its towers stay a grey shape)
    if (typeof Vista !== 'undefined' && Vista.drawLights && !Vista.drawLights.wx) {
      const dl = Vista.drawLights, f = function (R) {
        const k = 1 - W.cityOut, L = Vista.lit; if (k < 0.995 && L) { const keep = {}; for (const n in L) if (typeof L[n] === 'number') { keep[n] = L[n]; L[n] *= k; } try { dl(R); } finally { Object.assign(L, keep); } } else dl(R);
      }; f.wx = true; Vista.drawLights = f;
    }
    // the headlamp's beam stands out in the falling snow
    // (15_shafts.js thins the beam's air for the first metres when the lamp is at the lens: from the skier's own eyes it is a cone reaching out
    // ahead, not a lit ball in front of the face)
    // and when the sun comes out through a break, its light stands in the falling snow as shafts between the trees' and ridges' shadows
    if (typeof Shafts !== 'undefined') {
      if (W.lampAir0 == null) { W.lampAir0 = Shafts.lampAir; W.shOn0 = Shafts.enabled; W.shGain0 = Shafts.gain; }
      Shafts.lampAir = W.lampAir0 * (1 + 3.0 * W.ks);
      const so = W.ks * (1 - W.v) * (1 - (typeof Sky !== 'undefined' ? Sky.night || 0 : 0));
      if (W.shOn0) Shafts.gain = W.shGain0 * (1 + 2 * so); else { Shafts.enabled = so > 0.01; Shafts.gain = so > 0.01 ? W.shGain0 * 1.1 * so : W.shGain0; }      // (gain held low: the march's forward lobe made a blown ball of the sun)
    }
    // Storm fronts send clusters down the valley. Heavy snow keeps its occasional, mostly in-cloud flashes.
    const stormLightning = W.level === 'storm';
    if (stormLightning !== W.stormLightning) { W.stormLightning = stormLightning; W.flashAt = -1; }
    if (stormLightning && typeof Game !== 'undefined' && (Game.mode === 'run' || Game.mode === 'scenic')) {
      if (W.flashAt < 0) W.flashAt = t + 2.4;
      else if (t >= W.flashAt && !W.fl) {
        const r = hash1(W.flashes * 131 + 3);
        const location = stormLocation();
        strike(location);
        W.flashAt = t + (location.kind === 'cluster' ? lerp(4.7, 8.0, r) : lerp(2.35, 5.8, r));
      }
    } else if (!stormLightning && W.ks > 0.6) {
      if (W.flashAt < 0) W.flashAt = t + 5 + 7 * hash1(W.flashes * 31 + 7);
      else if (t >= W.flashAt && !W.fl) { strike(); W.flashAt = t + lerp(KP.flash[0], KP.flash[1], hash1(W.flashes * 131 + 3)); }
    } else W.flashAt = -1;
    W.F = flashLight(t);
  };

  // ---- the light. Called from Render.computeGlobals after the sky's own values are in G: under the cloud the sun is let through less, the sky's
  // light becomes the overcast's (grey, flat, from everywhere above), the band of bright sky low on the sun's bearing goes, the light thrown up
  // from the snow follows, and the camera opens up a little for it as it does for the time of day. A flash is light from the whole sky.
  const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const ZERO = [0, 0, 0, 0];
  const CLEAR_SKY = { wa: ZERO, wb: ZERO, wc: ZERO, wd: ZERO, we: ZERO, wf: ZERO, wg: ZERO, wh: ZERO, wi: ZERO, wj: ZERO, wk: ZERO };
  W.sky = CLEAR_SKY;
  W.veilU = null;
  W.globals = function (G, rose, as) {
    const kc = W.kc, ks = W.ks, v = W.v, P = W.P;
    if (kc < 1e-4 && W.F < 1e-4) { W.ex = null; W.sky = CLEAR_SKY; W.veilU = null; W.sunK = 1; return; }
    const sc = rose ? rose.sun : Sky.sunCol, tw = rose ? rose.twilight : Sky.twi, e = rose ? rose.el : Sky.elev, sf = rose ? rose.far : Sky.sunFar;
    const sunT = lerp(1, lerp(0.85, 0.07, v), kc); W.sunK = sunT;
    const sun = sc.map(c => c * sunT);
    // the overcast's own light: what falls on its top (the sun, and the sky above it), let through and spread out, and greyed as cloud greys it
    const se = Math.max(Math.sin(e), 0.03), top = [0, 1, 2].map(i => sf[i] * se * 0.9 + as[i] * 1.1), tl = lum(top);
    const ov = top.map((c, i) => 0.56 * lerp(c, tl, 0.75) * [0.95, 1.0, 1.07][i]);
    // a night snowstorm is cold blue-grey: the moonlit overcast is pulled toward a cool grey. The far city's sodium glow only warms the cloud
    // low on its own bearing (overcast() and the veil, M.wf / c); over the skier it adds no more than a trace, else the whole storm goes sepia
    { const n = Sky.night || 0, l = lum(ov); for (let i = 0; i < 3; i++) ov[i] = lerp(ov[i], l * [0.80, 0.92, 1.14][i], 0.7 * n); }
    const cg = rose ? 0 : Sky.lights * W.cityK;
    ov[0] += 0.0014 * cg; ov[1] += 0.0011 * cg; ov[2] += 0.0009 * cg;
    const amb = as.map((c, i) => lerp(c, ov[i] * 0.5, kc)), twi = tw.map(c => c * (1 - 0.85 * kc));
    const up = Math.max(0, Math.sin(e)), gnd = [0, 1, 2].map(i => 0.5 * (sun[i] * (up * 0.9 + 0.2 * smooth(-0.05, 0.15, Math.sin(e))) + amb[i] * 0.8));
    // the eye opens as the light goes flat (by the law the sky uses for the time of day, a little less of it at night), over a second or so
    const L0 = lum(sc) * 0.33 + lum(as) * 1.9 + lum(tw) * 0.5, L1 = lum(sun) * 0.33 + lum(amb) * 1.9 + lum(twi) * 0.5;
    const tgt = lerp(Math.pow(L0 / Math.max(L1, 1e-6), lerp(0.78, 0.35, Sky.night)), 1.05, W.storm);
    W.ex = W.ex == null ? tgt : damp(W.ex, tgt, 0.85, Render.dt || 1 / 60);
    const ex = Post.exposure * W.ex;
    const distance = W.fl?.dist ?? 560;
    const flash = W.storm * clamp(W.F, 0, 1.35) * lerp(1, 0.42, smooth(560, 2600, distance));
    // A small exposure pulse lifts the sky. Reflected light gives the snow and objects the stronger flash.
    Post.exposure = ex * (1 + 0.13 * flash);
    // The storm deck has its own palette. Diffuse light through it and snow bounce keep the trail and skier readable between strikes.
    const stormFill = [0.093, 0.109, 0.139], daylight = lerp(1, 0.31, Sky.night);
    for (let i = 0; i < 3; i++) {
      const fill = stormFill[i] * daylight / ex;
      amb[i] = lerp(amb[i], fill, W.storm);
      gnd[i] = lerp(gnd[i], fill * 0.53, W.storm);
    }
    const Ef = W.F * lerp(lerp(0.13, 0.20, Sky.night), 0.035, W.storm) / ex;
    // Illuminate surfaces on the same return strokes as the cloud.
    const reflectedFlash = (W.F * lerp(0.13, 0.20, Sky.night) * (1 - W.storm) + flash * lerp(0.74, 0.42, Sky.night)) / ex;
    // (and the lens sees no disc, so no starburst or ghosts, while the sun is in; through the falling snow they are weaker)
    { const sv = (1 - 0.4 * kc) * (1 - kc * smooth(0, 0.6, v)); Post.flare *= sv; Post.burst *= sv; Post.ghosts *= sv; }
    for (let i = 0; i < 3; i++) { amb[i] += FC[i] * reflectedFlash * 0.5; gnd[i] += FC[i] * reflectedFlash * 0.22; }
    G.set([sun[0], sun[1], sun[2], 260], GOFF.sunCol); G.set([amb[0], amb[1], amb[2], ex], GOFF.ambSky);
    G.set([gnd[0], gnd[1], gnd[2]], GOFF.ambGnd); G.set([twi[0], twi[1], twi[2], kc], GOFF.twi);      // (twi.w: how overcast, for skyLut in 02_shaderlib.js)
    G[GOFF.cloudP + 3] = lerp(Render.cloudCover, 0.46, kc);
    // for the sky (05_sky.js overcast() and bolt())
    const sd = rose ? rose.dir : Sky.sunDir(), saz = Math.atan2(sd[0], -sd[2]), sel = Math.asin(clamp(sd[1], -1, 1)), H = W.hole, f = W.fl;
    const fd = f ? [Math.sin(f.az) * Math.cos(f.el), Math.sin(f.el), -Math.cos(f.az) * Math.cos(f.el)] : [0, 1, 0];
    const packBolt = (channel, gain) => channel && channel.light > 0.002
      ? [channel.az, channel.top, channel.seed, channel.light * gain / ex] : ZERO;
    // Signed range lets buried channels light the clouds without drawing a clear arc.
    const stormRange = c => c ? (c.bolt ? 1 : -1) * stormRangeForDistance(c.dist) : 0;
    const stormChannels = f?.branches;
    let stormMotion = ZERO;
    if (W.storm > 0) {
      const t = App.t;
      // Keep the front over the valley while the wind carries cloud cells through it.
      const phase = metres => { const turns = metres * 0.0054; return turns - Math.floor(turns); };
      stormMotion = [0.21 * Math.sin(t * 0.17), 0.14 * Math.sin(t * 0.113),
        phase(W.off[0]), phase(W.off[2])];
    }
    const den = lerp(0.72, 1, v);
    // (a sky only partly clouded is lit far better than one under a closed deck: the first clouds are bright, and they only darken to the
    // overcast's grey as they close up, while the eye opens with them; a constant deck colour made the first patches a dark slab)
    const wk = lerp(1.9, 1, smoother(0.2, 0.95, kc));
    W.sky = { wa: [ov[0] * wk, ov[1] * wk, ov[2] * wk, kc], wb: [saz + H[0] / Math.max(Math.cos(sel), 0.2), sel + H[1], H[2], H[3] * (1 - W.storm)], wc: [sc[0], sc[1], sc[2], E],
      wd: [fd[0], fd[1], fd[2], Ef], we: packBolt(stormChannels || f?.bolt ? f : null, stormChannels ? STORM_BOLT_GAIN : 7),
      wf: [0.050 * cg * kc, 0.036 * cg * kc, 0.024 * cg * kc, W.cityOut], wg: [W.cloud[0] / 1500, W.cloud[1] / 1500, 1.3 * ks, W.storm],
      wh: packBolt(stormChannels?.[0], STORM_BOLT_GAIN), wi: packBolt(stormChannels?.[1], STORM_BOLT_GAIN),
      wj: stormChannels ? [stormRange(f), stormRange(stormChannels[0]), stormRange(stormChannels[1]), 0] : ZERO, wk: stormMotion };
    W.veilU = ks < 0.002 ? null : { a: [P.sig * ks * den, P.D, P.sky * ks * den, ks], b: [ov[0] * 1.12 + gnd[0] * 0.08, ov[1] * 1.12 + gnd[1] * 0.08, ov[2] * 1.12 + gnd[2] * 0.08, 0],
      c: [0.030 * cg * ks, 0.021 * cg * ks, 0.014 * cg * ks, 0], d: [fd[0], fd[1], fd[2], Ef * ks],
      e: [((W.off[0] % 1024) + 1024) % 1024, 0, ((W.off[2] % 1024) + 1024) % 1024, App.t % 1024] };
    W.share = ks * (P.flakes / 1.35) * lerp(0.8, 1, v);          // (11_dust.js holds the blizzard's count of flakes)
  };

  // ---- sound. Built into the game's instrument (18_sound.js calls this from Sound.build on the live context or an offline one) and fed every
  // frame. The storm's own wind, there whatever the skier does: a broad rush that swells and falls on gusts of its own with its top end rising in
  // them, and a low moan in it; and thunder. Falling snow swallows the hiss of what is far: the body of the wind and the roll of the thunder are left.
  W.build = function (ctx, out, M, k) {
    const { gain, biq, chain, H, set } = k, sr = ctx.sampleRate, R = {};
    const loop = (b, rate, off) => { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; s.start(0, off); return s; };
    const pan = () => ctx.createStereoPanner ? ctx.createStereoPanner() : gain(1);
    const air = loop(M.pink, 0.91, 2.3), hp = biq('highpass', 50, 0.7), bp = biq('bandpass', 360, 0.42), lp = biq('lowpass', 1300, 0.6), g = gain(0);
    const gl = loop(M.lfo, 8 / sr, 0.031), gd = gain(0), gf = gain(0);
    chain(air, hp, bp, lp, g, out); chain(gl, gd); gd.connect(g.gain); gl.connect(gf); gf.connect(bp.frequency);
    const wh = loop(M.white, 0.97, 1.7), mb = biq('bandpass', 480, 6), mb2 = biq('lowpass', 900, 0.7), mg = gain(0), md = gain(0), mf = gain(0);
    chain(wh, mb, mb2, mg, out); gl.connect(md); md.connect(mg.gain); gl.connect(mf); mf.connect(mb.frequency);
    const h = { g: H(g.gain), gd: H(gd.gain), gf: H(gf.gain), lp: H(lp.frequency), mg: H(mg.gain), md: H(md.gain), mf: H(mf.gain) };
    R.update = function (s, t) {
      const q = Math.max(W.ks, W.storm), v = s.run ? s.speed : 0, mask = 1 - 0.35 * smooth(10, 30, v);     // (at speed the air at the ears covers it)
      set(h.g, 0.30 * q * mask, t, 0.6); set(h.gd, 0.17 * q * mask, t, 0.6); set(h.gf, 110 * q, t, 0.5); set(h.lp, lerp(1500, 950, W.hush), t, 0.5);
      set(h.mg, 0.05 * q * mask, t, 0.8); set(h.md, 0.045 * q * mask, t, 0.8); set(h.mf, 70 * q, t, 0.8);
    };
    // thunder: a few rolls of different lengths, made once. The roll is the channel heard section by section, each from its own distance: bursts
    // of low noise that overlap, swell and die away; a near one opens with the tearing crack of the channel itself
    const bufs = [];
    for (let vv = 0; vv < 3; vv++) {
      const n = Math.round(sr * 7.5), b = ctx.createBuffer(2, n, sr), r = RNG(3301 + vv * 17), gauss = () => (r() + r() + r() + r() - 2) * 1.7320508, env = new Float32Array(n);
      const nb = 10 + Math.floor(r() * 6);
      for (let i = 0; i < nb; i++) {
        const t0 = (vv === 0 ? 0.03 : 0.12) + 4.6 * Math.pow(r(), 1.5), a = (0.35 + 0.65 * r()) * Math.exp(-t0 / 2.4), at = 0.06 + 0.3 * r(), dc = 0.3 + 1.2 * r();
        for (let j = Math.round(t0 * sr); j < n; j++) { const u = j / sr - t0, e = a * (1 - Math.exp(-u / at)) * Math.exp(-u / dc); if (u > dc * 7) break; env[j] += e; }
      }
      const k1 = 1 - Math.exp(-TAU * 160 / sr), k2 = 1 - Math.exp(-TAU * 1800 / sr), kh = Math.exp(-TAU * 350 / sr);
      for (let c = 0; c < 2; c++) {
        const d = b.getChannelData(c); let br = 0, l1 = 0, l2 = 0, cr = 0, hx = 0, hy = 0, crE = 0;
        for (let i = 0; i < n; i++) {
          const w = gauss(); br = br * 0.996 + w * 0.08; l1 += (br - l1) * k1; l2 += (l1 - l2) * k1;
          let x = l2 * env[i] * 6.0;
          if (vv === 0 && i < sr * 0.7) {             // the crack: ragged bursts of broadband noise, then the boom under it
            if (r() < 60 / sr) crE += 0.6 + r(); crE *= Math.exp(-1 / (sr * 0.012));
            cr += (w - cr) * k2; const hpv = kh * (hx + cr - hy); hx = hpv; hy = cr;
            x += hpv * crE * 0.5 * Math.exp(-i / (sr * 0.25));
          }
          d[i] = x;
        }
      }
      let m = 0; for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[i])); }
      for (let c = 0; c < 2; c++) { const d = b.getChannelData(c), s = 0.9 / (m || 1), f = Math.round(sr * 0.3); for (let i = 0; i < n; i++) d[i] *= s * (i > n - f ? (n - i) / f : 1); }
      bufs.push(b);
    }
    R.thunder = function (t, dist, pn, bolt) {
      R.claps = (R.claps || 0) + 1;
      const near = dist < 1600, s = ctx.createBufferSource(), f = biq('lowpass', lerp(1100, 260, smooth(800, 4500, dist)) * (1 - 0.35 * W.hush), 0.6), f2 = biq('lowshelf', 120, 0.7, 4), gg = gain(clamp(1500 / dist, 0.28, 1) * (bolt ? 0.95 : 0.75)), p = pan();
      s.buffer = bufs[near ? 0 : 1 + (R.claps % 2)]; s.playbackRate.value = 0.86 + 0.2 * hash1(R.claps * 11 + 1);
      if (p.pan) p.pan.value = pn;
      chain(s, f, f2, gg, p, out); s.start(t);
    };
    return R;
  };
  return W;
})();

// ---- the sky's part (drawn by 05_sky.js): the overcast over everything above the horizon, and a bolt far off.
// M.wa = (the overcast's own light rgb, how much cloud 0..1); M.wb = (the break by the sun: azimuth, elevation, radius, how clear 0..1);
// M.wc = (the sun above the cloud rgb, edge of the break); M.wd = (the flash: direction, its light); M.we = (the bolt: azimuth, top elevation,
// seed, its light); M.wf = (city glow rgb, city occlusion); M.wg = (cloud drift xy, snow opacity, thunderstorm blend);
// M.wh and M.wi are additional channels. M.wj.xyz stores their signed distances in the storm volume.
// M.wk holds the front's bounded sway and the periodic wind offset of its cloud cells.
function weatherSkySSL() {
  const f = x => (+x).toFixed(5), ca = typeof Vista !== 'undefined' ? Vista.cityAz : 0.14;
  return `
fn wxAng(a: vec3f, b: vec3f) -> f32 { return acos(clamp(dot(a, b), -1.0, 1.0)); }
fn boltWalk(x: f32, s: f32) -> f32 { let i: f32 = floor(x); let fr: f32 = x - i; return mix(hash21(vec2f(i, s)), hash21(vec2f(i + 1.0, s)), fr) * 2.0 - 1.0; }
fn stormBoltLean(seed: f32) -> f32 { return (hash21(vec2f(seed, 37.0)) - 0.5) * 0.123; }
const STORM_FOOT_MAIN: f32 = -0.024;
const STORM_FOOT_LEFT: f32 = -0.016;
const STORM_FOOT_RIGHT: f32 = 0.027;
fn stormArcNode(index: f32, steps: f32, a: vec2f, b: vec2f, seed: f32, rough: f32) -> vec2f {
  let t: f32 = index / steps;
  let axis: vec2f = b - a;
  let across: vec2f = normalize(vec2f(-axis.y, axis.x) + vec2f(0.00001, 0.0));
  let jitter: vec2f = hash22(vec2f(index, seed)) - 0.5;
  let coarse: f32 = boltWalk(t * 3.6 + 0.45, seed + 2.0);
  let side: f32 = (0.91 * coarse + 0.33 * jitter.x) * rough;
  let fade: f32 = smoothstep(0.0, 0.26, t) * (1.0 - smoothstep(0.76, 1.0, t));
  return mix(a, b, t) + fade * (across * side + axis * (jitter.y * 0.46 / steps));
}
fn stormArcJoint(a: vec2f, b: vec2f, index: f32, seed: f32) -> vec3f {
  let edge: vec2f = b - a;
  let jitter: vec2f = hash22(vec2f(index, seed + 261.0)) - 0.5;
  let split: f32 = 0.49 + jitter.y * 0.40;
  return vec3f(a + edge * split + vec2f(-edge.y, edge.x) * (jitter.x * 0.46), split);
}
fn stormArcPoint(t: f32, steps: f32, a: vec2f, b: vec2f, seed: f32, rough: f32) -> vec2f {
  let u: f32 = clamp(t, 0.0, 1.0) * steps;
  let i: f32 = min(floor(u), steps - 1.0);
  let lo: vec2f = stormArcNode(i, steps, a, b, seed, rough);
  let hi: vec2f = stormArcNode(i + 1.0, steps, a, b, seed, rough);
  let joint: vec3f = stormArcJoint(lo, hi, i + 1.0, seed);
  if (u - i <= joint.z) { return mix(lo, joint.xy, (u - i) / joint.z); }
  return mix(joint.xy, hi, (u - i - joint.z) / (1.0 - joint.z));
}
fn stormTrunkTip(seed: f32, foot: f32) -> vec2f { return vec2f(stormBoltLean(seed) * 1.31, foot); }
fn stormTrunkRough(top: f32, foot: f32) -> f32 { return clamp((top - foot) * 0.34, 0.027, 0.116); }
fn stormTrunkPoint(channel: vec4f, foot: f32, u: f32) -> vec2f {
  return stormArcPoint(u, 19.0, vec2f(0.0, channel.y), stormTrunkTip(channel.z, foot), channel.z, stormTrunkRough(channel.y, foot));
}
fn stormForkRoot(channel: vec4f, foot: f32, i: f32) -> vec2f {
  let noise: f32 = hash21(vec2f(channel.z + 17.0, i + 1.0));
  return stormTrunkPoint(channel, foot, 0.24 + 0.19 * i + 0.095 * noise);
}
fn stormForkTip(root: vec2f, seed: f32, foot: f32, i: f32) -> vec2f {
  let shape: vec2f = hash22(vec2f(seed + 112.0, i + 58.0));
  let side: f32 = sign(hash21(vec2f(seed, 89.0)) - 0.5) * (1.0 - 2.0 * i);
  let reach: f32 = mix(0.16, 0.32, shape.x) * (1.0 - 0.24 * i);
  let height: f32 = mix(foot + 0.014, foot + 0.11, shape.y);
  return vec2f(root.x + side * reach, height);
}
fn stormIrradiance(angle: vec2f, channel: vec4f, foot: f32, depth: f32) -> f32 {
  if (channel.w <= 0.0) { return 0.0; }
  let delta: f32 = angle.x - channel.x;
  let az: f32 = atan2(sin(delta), cos(delta));
  if (abs(az) > 0.43) { return 0.0; }
  let height: f32 = max(channel.y - foot, 0.025);
  let u: f32 = clamp((channel.y - angle.y) / height, 0.0, 0.86);
  let point: vec2f = stormTrunkPoint(channel, foot, u);
  let nearest: vec2f = vec2f(az - point.x / cos(point.y), angle.y - point.y);
  let root: vec2f = vec2f(az, angle.y - channel.y);
  // The root and the nearest part of the upper channel light this cloud sample.
  let key: f32 = 0.006 / (depth + dot(root, root));
  let line: f32 = 0.003 / (depth + dot(nearest, nearest));
  return channel.w * (key + line) * (1.0 - smoothstep(0.31, 0.43, abs(az))) / ${f(STORM_BOLT_GAIN)};
}
fn stormFlash(angle: vec2f, depth: f32) -> f32 {
  return stormIrradiance(angle, M.we, STORM_FOOT_MAIN, depth)
       + stormIrradiance(angle, M.wh, STORM_FOOT_LEFT, depth)
       + stormIrradiance(angle, M.wi, STORM_FOOT_RIGHT, depth);
}
fn stormLobe(p: vec3f, center: vec3f, radius: vec3f) -> f32 {
  let offset: vec3f = (p - center) / radius;
  return 1.0 - dot(offset, offset);
}
fn stormDensity(p: vec3f) -> f32 {
  if (p.y < -0.09 || p.y > 4.55) { return 0.0; }
  let sway: vec2f = M.wk.xy * mix(1.15, 0.54, smoothstep(0.15, 4.0, p.y));
  let q: vec3f = vec3f(p.x - sway.x, p.y, p.z - sway.y);
  let wind: vec3f = vec3f(M.wk.z, 0.0, M.wk.w);
  // The nearby towers and the lower banks overlap in depth, with a break between the two nearest masses.
  let left: f32 = max(stormLobe(q, vec3f(-2.48, 1.10, -3.06), vec3f(1.81, 1.10, 1.52)),
                       max(stormLobe(q, vec3f(-1.21, 1.92, -2.88), vec3f(0.94, 0.92, 1.27)),
                           stormLobe(q, vec3f(-0.84, 3.00, -3.01), vec3f(1.04, 0.99, 1.47))));
  let right: f32 = max(stormLobe(q, vec3f(2.28, 1.11, -3.85), vec3f(1.44, 0.91, 1.34)),
                        max(stormLobe(q, vec3f(1.69, 2.03, -3.69), vec3f(1.16, 0.94, 1.50)),
                            stormLobe(q, vec3f(1.98, 3.02, -3.28), vec3f(1.33, 1.02, 1.47))));
  let rear: f32 = max(stormLobe(q, vec3f(1.40, 1.45, 2.75), vec3f(2.24, 1.15, 1.66)),
                       stormLobe(q, vec3f(-1.83, 2.27, 2.57), vec3f(1.83, 1.50, 1.85)));
  let sides: f32 = max(stormLobe(q, vec3f(-3.42, 1.62, 0.54), vec3f(1.72, 1.44, 3.02)),
                       stormLobe(q, vec3f(3.04, 2.25, 0.83), vec3f(1.75, 1.66, 3.16)));
  let fore: f32 = max(max(rear, sides), max(left, right));
  let lower: f32 = max(stormLobe(q, vec3f(-1.62, 0.36, -5.48), vec3f(1.79, 0.34, 1.00)),
                        max(stormLobe(q, vec3f(0.18, 0.51, -4.38), vec3f(0.95, 0.24, 0.54)),
                            stormLobe(q, vec3f(2.42, 0.56, -5.78), vec3f(1.43, 0.43, 1.55))));
  let farBank: f32 = max(stormLobe(q, vec3f(-1.45, 1.52, -6.52), vec3f(2.92, 1.11, 1.58)),
                         stormLobe(q, vec3f(1.34, 1.72, -6.65), vec3f(2.0, 1.19, 1.65)));
  let crown: f32 = max(stormLobe(q, vec3f(-0.13, 3.46, -3.82), vec3f(1.42, 1.14, 1.78)),
                        max(stormLobe(q, vec3f(-0.81, 3.86, -0.36), vec3f(2.11, 1.19, 2.41)),
                            stormLobe(q, vec3f(0.77, 3.42, 2.05), vec3f(2.43, 1.32, 2.22))));
  let cloudCoord: vec3f = q * vec3f(0.233, 0.260, 0.224) + vec3f(0.71, 0.16, 0.34);
  let cells: vec4f = vol(cloudCoord - wind);
  var scudCells: vec4f = cells;
  // Lower wisps are carried faster. Blend the sampled densities so wrapped phases stay continuous.
  let low: f32 = 1.0 - smoothstep(0.66, 1.46, p.y);
  if (low > 0.001) { scudCells = mix(cells, vol(cloudCoord - 2.0 * wind), low); }
  let height: f32 = 0.65 + 0.65 * (scudCells.a - 0.5);
  let veil: f32 = 0.88 * smoothstep(0.48, 0.86, 0.61 * scudCells.g + 0.39 * scudCells.r)
                * smoothstep(height - 0.26, height + 0.69, p.y) * (1.0 - smoothstep(2.43, 4.24, p.y));
  let radial: f32 = length(q.xz);
  let rim: f32 = smoothstep(4.72, 6.13, radial) * (1.0 - smoothstep(7.98, 8.94, radial));
  let bankHeight: f32 = mix(0.25, 0.82, scudCells.a);
  // Low, uneven banks overlap the distant ridge around the valley.
  let bank: f32 = rim * smoothstep(-0.09, 0.07 + 0.20 * scudCells.b, p.y)
                 * (1.0 - smoothstep(bankHeight - 0.13, bankHeight + 0.40, p.y));
  let mass: f32 = max(fore, max(lower, max(farBank, crown)));
  if (mass < -0.64 && bank < 0.001) { return veil; }
  let flow: vec4f = vol(q * vec3f(0.485, 0.479, 0.441) + vec3f(0.20, 0.71, 0.15) - 2.0 * wind);
  let curl: vec3f = (vec3f(flow.g, flow.a, flow.b) - 0.5) * 0.27;
  let skin: vec4f = vol(q * 1.23 + vec3f(0.39, 0.17, 0.82) + curl - 6.0 * wind);
  let detail: f32 = 1.10 * (cells.r - 0.55) + 0.73 * (flow.r - 0.57)
                  + 0.34 * (skin.b - 0.54) - 0.35 * (1.0 - flow.b) * (1.0 - skin.r);
  let tower: f32 = 12.5 * smoothstep(-0.06, 0.42, fore + detail - 0.27);
  let scudDetail: f32 = detail + 1.10 * (scudCells.r - cells.r);
  let scud: f32 = 8.8 * smoothstep(-0.036, 0.47, lower + 1.34 * scudDetail - 0.29);
  let distant: f32 = 6.4 * smoothstep(-0.077, 0.50, farBank + 1.23 * detail - 0.39);
  let crownCloud: f32 = 4.1 * smoothstep(-0.042, 0.65, crown + detail - 0.27)
                      * (1.0 - smoothstep(4.0, 4.55, p.y));
  let lowBank: f32 = bank * mix(1.05, 4.8, smoothstep(0.25, 0.77, scudCells.r * 0.66 + flow.g * 0.34));
  return max(max(veil, crownCloud), max(lowBank, max(tower, max(scud, distant))));
}
fn stormPoint(azimuth: f32, elevation: f32, range: f32) -> vec3f {
  let h: f32 = cos(elevation);
  return range * vec3f(h * sin(azimuth), sin(elevation), -h * cos(azimuth));
}
fn stormChannelDepth(elevation: f32, top: f32, foot: f32, range: f32) -> f32 {
  if (range == 0.0) { return 0.0; }
  let u: f32 = clamp((top - elevation) / max(top - foot, 0.025), 0.0, 1.0);
  let far: f32 = smoothstep(${f(STORM_RANGE_MIN)}, ${f(STORM_RANGE_MAX)}, abs(range));
  let upper: f32 = mix(${f(STORM_UPPER_NEAR)}, ${f(STORM_UPPER_FAR)}, far);
  let lower: f32 = mix(4.46, 6.18, far);
  // The arc starts among the high towers, bends through the banks behind them, then reaches the low cloud.
  let horizontal: f32 = mix(upper, lower, smoothstep(0.05, 0.90, u)) + 0.77 * sin(3.14159 * u);
  return horizontal / max(cos(elevation), 0.15);
}
fn stormChannelPoint(point: vec2f, channel: vec4f, foot: f32, range: f32) -> vec3f {
  let az: f32 = channel.x + point.x / cos(point.y);
  return stormPoint(az, point.y, stormChannelDepth(point.y, channel.y, foot, range));
}
struct StormChannel {
  upper: vec3f, middle: vec3f, lower: vec3f,
  forkA: vec3f, tipA: vec3f, forkB: vec3f, tipB: vec3f,
  power: f32, visible: bool, forks: bool,
}
fn stormEmitter(channel: vec4f, foot: f32, range: f32, primary: bool) -> StormChannel {
  var source: StormChannel;
  source.upper = vec3f(0.0);
  source.middle = vec3f(0.0);
  source.lower = vec3f(0.0);
  source.forkA = vec3f(0.0);
  source.tipA = vec3f(0.0);
  source.forkB = vec3f(0.0);
  source.tipB = vec3f(0.0);
  source.power = 0.0;
  source.visible = false;
  source.forks = false;
  if (channel.w <= 0.0 || range == 0.0) { return source; }
  source.power = mix(1.0, 0.75, smoothstep(3.5, 8.0, abs(range))) * channel.w / ${f(STORM_BOLT_GAIN)};
  source.upper = stormChannelPoint(stormTrunkPoint(channel, foot, 0.09), channel, foot, range);
  source.visible = range > 0.0;
  if (source.visible) {
    source.middle = stormChannelPoint(stormTrunkPoint(channel, foot, 0.47), channel, foot, range);
    source.lower = stormChannelPoint(stormTrunkPoint(channel, foot, 0.86), channel, foot, range);
    if (primary) {
      let a: vec2f = stormForkRoot(channel, foot, 0.0);
      let b: vec2f = stormForkRoot(channel, foot, 1.0);
      source.forkA = stormChannelPoint(a, channel, foot, range);
      source.tipA = stormChannelPoint(stormForkTip(a, channel.z, foot, 0.0), channel, foot, range);
      source.forkB = stormChannelPoint(b, channel, foot, range);
      source.tipB = stormChannelPoint(stormForkTip(b, channel.z, foot, 1.0), channel, foot, range);
      source.forks = true;
    }
  }
  return source;
}
fn stormNearest(p: vec3f, a: vec3f, b: vec3f) -> vec3f {
  let axis: vec3f = b - a;
  return a + axis * clamp(dot(p - a, axis) / max(dot(axis, axis), 0.001), 0.0, 1.0);
}
fn stormScatter(p: vec3f, source: StormChannel, density: f32) -> f32 {
  if (source.power <= 0.0) { return 0.0; }
  var toLight: vec3f = source.upper - p;
  var gain: f32 = 1.0;
  if (source.visible) {
    toLight = stormNearest(p, source.upper, source.middle) - p;
    let low: vec3f = stormNearest(p, source.middle, source.lower) - p;
    if (dot(low, low) < dot(toLight, toLight)) { toLight = low; }
    if (source.forks) {
      let a: vec3f = stormNearest(p, source.forkA, source.tipA) - p;
      let b: vec3f = stormNearest(p, source.forkB, source.tipB) - p;
      var branch: vec3f = a;
      if (dot(b, b) < dot(a, a)) { branch = b; }
      let blend: f32 = 0.8 * smoothstep(0.15, 1.4, dot(toLight, toLight) - dot(branch, branch));
      toLight = mix(toLight, branch, blend);
      gain = mix(1.0, 0.62, blend);
    }
  }
  let l2: f32 = dot(toLight, toLight);
  if (l2 > 5.5) { return 0.0; }
  let l: f32 = sqrt(l2);
  let probe: vec3f = toLight * min(0.5, 0.30 / max(l, 0.01));
  // Attenuate light moving from the channel into cloud. The view march also attenuates it on the way out.
  let opticalDepth: f32 = (0.18 * density + 0.54 * stormDensity(p + probe)
                        + 0.28 * stormDensity(p + toLight * 0.72)) * l;
  return source.power * gain * exp(-0.72 * opticalDepth) * (1.0 - smoothstep(3.0, 5.5, l2)) / (0.49 + l2);
}
fn stormSunThrough(p: vec3f, toSun: vec3f) -> f32 {
  let top: f32 = (4.55 - p.y) / max(toSun.y, 0.10);
  var distance: f32 = 0.0;
  var depth: f32 = 0.0;
  for (var j: i32 = 0; j < 6; j++) {
    let s: f32 = f32(j);
    let layer: f32 = min(0.14 + 0.085 * s * s, top - distance);
    if (layer <= 0.0) { break; }
    depth += stormDensity(p + toSun * (distance + 0.5 * layer)) * layer;
    if (depth > 6.0) { return 0.0; }
    distance += layer;
  }
  return exp(-depth);
}
fn stormSkyThrough(p: vec3f, upperSky: vec3f, density: f32) -> f32 {
  // The bright sky above the front supplies diffuse light even away from the sun's bearing.
  // Approximate the optical depth of that path with longer intervals toward the top.
  let near: f32 = 0.15 * density + 0.49 * stormDensity(p + upperSky * 0.42);
  if (near > 4.5) { return 0.0; }
  let above: f32 = 0.78 * stormDensity(p + upperSky * 1.06)
                 + 1.08 * stormDensity(p + upperSky * 2.14);
  return exp(-near - above);
}
struct StormView { color: vec3f, through: vec3f, }
fn stormCloud(d: vec3f, arc: bool) -> StormView {
  let horizon: f32 = 1.0 - smoothstep(-0.045, 0.33, d.y);
  let ambient: vec3f = mix(vec3f(0.117, 0.137, 0.213), vec3f(0.107, 0.121, 0.162), horizon);
  let exposure: f32 = mix(1.0, 0.48, M.hi.w) / max(U.ambSky.w, 0.001);
  var result: StormView;
  result.color = ambient * exposure;
  result.through = vec3f(1.0);
  if (d.y < -0.086) { return result; }
  let mainLight: StormChannel = stormEmitter(M.we, STORM_FOOT_MAIN, M.wj.x, true);
  let leftLight: StormChannel = stormEmitter(M.wh, STORM_FOOT_LEFT, M.wj.y, false);
  let rightLight: StormChannel = stormEmitter(M.wi, STORM_FOOT_RIGHT, M.wj.z, false);
  let hasFlash: bool = max(mainLight.power, max(leftLight.power, rightLight.power)) > 0.0;
  var arcDepth: vec3f = vec3f(0.0);
  if (arc) {
    let elevation: f32 = asin(clamp(d.y, -1.0, 1.0));
    arcDepth = vec3f(stormChannelDepth(elevation, M.we.y, STORM_FOOT_MAIN, M.wj.x),
                     stormChannelDepth(elevation, M.wh.y, STORM_FOOT_LEFT, M.wj.y),
                     stormChannelDepth(elevation, M.wi.y, STORM_FOOT_RIGHT, M.wj.z));
  }
  let toSun: vec3f = U.sunDir.xyz;
  let facingSun: f32 = saturate(dot(d, toSun));
  let sunHalo: f32 = exp(-14.0 * (1.0 - facingSun));
  let day: f32 = M.sd.w * smoothstep(0.045, 0.24, toSun.y);
  let sunGain: f32 = day * smoothstep(0.66, 0.91, facingSun) * (0.30 + 1.28 * sunHalo);
  let skyGain: f32 = day * smoothstep(0.025, 0.36, d.y) * mix(0.68, 0.19, smoothstep(0.65, 0.96, facingSun));
  let upperSky: vec3f = normalize(vec3f(0.38 * toSun.x, 1.0, 0.38 * toSun.z));
  let skyFillDir: vec3f = normalize(vec3f(0.59 + 0.23 * toSun.x, 0.51, -0.61 + 0.16 * toSun.z));
  let end: f32 = min(9.0, 4.55 / max(d.y, 0.01));
  let viewFade: f32 = smoothstep(-0.086, -0.030, d.y);
  var T: f32 = 1.0;
  var channelDepth: vec3f = vec3f(0.0);
  var col: vec3f = vec3f(0.0);
  for (var i: i32 = 0; i < 44; i++) {
    // Short steps near the eye resolve the lower, closer cloud edges. Coarser distant steps span the weather front.
    let start: f32 = f32(i) / 44.0;
    let next: f32 = f32(i + 1) / 44.0;
    let near: f32 = mix(0.72, end, start * (0.53 + 0.47 * start));
    let far: f32 = mix(0.72, end, next * (0.53 + 0.47 * next));
    let distance: f32 = (near + far) * 0.5;
    let ds: f32 = far - near;
    let p: vec3f = d * distance;
    let edgeFade: f32 = viewFade * (1.0 - smoothstep(7.0, 9.0, distance));
    let density: f32 = stormDensity(p) * edgeFade;
    if (density < 0.001) { continue; }
    let opacity: f32 = 1.0 - exp(-density * ds);
    let shadow: f32 = 0.34 * stormDensity(p + skyFillDir * 0.12) + 0.42 * stormDensity(p + skyFillDir * 0.34)
                    + 0.24 * stormDensity(p + skyFillDir * 0.63);
    let lit: f32 = exp(-0.48 * shadow - 0.065 * density);
    let base: vec3f = mix(vec3f(0.008, 0.012, 0.026), vec3f(0.031, 0.037, 0.070), smoothstep(0.55, 7.2, distance));
    let daylightColor: vec3f = mix(vec3f(0.230, 0.247, 0.364), vec3f(0.236, 0.200, 0.303), horizon * 0.7);
    var c: vec3f = (base + daylightColor * lit) * exposure;
    if (sunGain * T > 0.008) {
      // White daylight reaches this sample through the cloud above it. The view march then attenuates it on the way out.
      let sunlit: f32 = sunGain * stormSunThrough(p, toSun);
      c += vec3f(1.0, 0.99, 0.975) * (sunlit * exposure);
    }
    if (skyGain * T > 0.010) {
      let skyLit: f32 = skyGain * stormSkyThrough(p, upperSky, density);
      c += vec3f(0.93, 0.97, 1.0) * (skyLit * exposure);
    }
    if (hasFlash) {
      if (arc) { channelDepth += density * clamp(arcDepth - near, vec3f(0.0), vec3f(ds)); }
      let main: f32 = stormScatter(p, mainLight, density);
      let side: f32 = stormScatter(p, leftLight, density) + stormScatter(p, rightLight, density);
      c += main * vec3f(0.59, 0.57, 0.85) + side * vec3f(0.93, 0.63, 0.74);
    }
    col += T * opacity * c;
    T *= 1.0 - opacity;
    if (T < 0.009) { break; }
  }
  result.color = col + T * ambient * exposure;
  result.through = exp(-channelDepth);
  return result;
}
fn overcast(d: vec3f, mu: f32, colIn: vec3f) -> vec3f {
  if (M.wa.w < 0.002) { return colIn; }
  // its underside, as a plane over the eye: what lies farther off is seen flatter and its detail packs closer
  let hy: f32 = max(d.y, 0.0) + 0.07;
  let p: vec2f = d.xz / hy;
  let px: f32 = 2.0 * U.camRight.w * U.res.w / (hy * hy);
  let q: vec2f = p * 0.30 - M.wg.xy;
  let l1: f32 = clamp(log2(px * 0.30 * 0.09 * 512.0), 0.0, 7.0);
  let n1: f32 = texLod(tDetail, q * 0.09 + vec2f(0.13, 0.57), l1).z;
  let n2: f32 = texLod(tDetail, q * 0.31 + vec2f(0.71, 0.23) + M.wg.yx * 0.11, l1 + 1.78).z;
  let n3: f32 = texLod(tDetail, q * 1.05 + vec2f(0.37, 0.91), l1 + 3.54).z;
  // (low toward the horizon the deck is seen edge-on and its fine detail packs into thin horizontal strips: there it is softened, so the far
  // cloud reads as a deep soft bank and not as flat panes stacked one over another)
  let soft: f32 = smoothstep(0.0, 0.2, d.y);
  let n: f32 = saturate(0.5 + (n1 - 0.5) * 1.5 + ((n2 - 0.5) * 0.8 + (n3 - 0.5) * 0.35) * mix(0.35, 1.0, soft));
  // the clouds come in from their thickest parts (the switch from a clear sky), and the break drifts past the sun with a ragged edge
  // (kept true right at the sun, so the disc goes in and out with the light on the snow)
  let kc: f32 = M.wa.w;
  // (the edge is wide while the cloud is coming in, so the first of it arrives as soft torn stratus, never a slab with a hard rim)
  let cov: f32 = smoothstep(1.05 - 1.35 * kc, 1.05 - 1.35 * kc + mix(0.75, 0.25, kc) * mix(2.2, 1.0, soft), n + 0.35 * kc);
  let toSun: f32 = acos(clamp(mu, -1.0, 1.0));
  // (a tear, not a porthole: three times longer along the drift than across it, its edge torn at the scale of the cloud's own lumps)
  let el: f32 = asin(clamp(d.y, -1.0, 1.0));
  var dz: f32 = atan2(d.x, -d.z) - M.wb.x; dz = atan2(sin(dz), cos(dz));
  let lc: vec2f = vec2f(dz * cos(el), (el - M.wb.y) * 3.0);
  // (the edge is torn by noise read in angle round the break, the same both ways: a deck's own noise is stretched flat near the horizon and
  // tore the edge into horizontal slats)
  let ra: f32 = texLod(tDetail, vec2f(dz, el) * 1.9 + vec2f(0.29, 0.61) + M.wg.xy * 0.02, 0.0).z;
  let rb: f32 = texLod(tDetail, vec2f(dz, el) * 6.1 + vec2f(0.83, 0.17), 0.0).z;
  let rag: f32 = ((ra - 0.5) * 1.3 + (rb - 0.5) * 0.6 + (n - 0.5) * 0.4) * M.wb.z * smoothstep(0.03, 0.15, toSun);
  let hole: f32 = M.wb.w * smoothstep(M.wb.z + M.wc.w, M.wb.z - M.wc.w, length(lc) + rag);
  // (thickest in front of the sun itself unless a break is there: where the light on the snow says the sun is in, no disc shows through)
  // (and while snow falls there is snow in the break too: what shows through it is a hazed blue, never the deep clear sky)
  let tau: f32 = max(cov * (5.5 + 8.0 * n + 7.0 * smoothstep(0.15, 0.03, toSun)) * (1.0 - hole), M.wg.z);
  // (thick cloud lets nothing of the sky above through, however bright: no stars, nebula or moon show through the overcast at night; only
  // where it thins toward a break does the sky come through, hazed)
  let T: f32 = exp(-tau - 2.0 * kc * max(tau - 2.0, 0.0));
  // its light: the overcast's, darker where it is thicker; the sun soaking through the thin parts round it (brightest just at the edge of a break,
  // the silver lining) and a pale glow round it however thick the cloud; the city's glow underneath at night; a flash lighting it from inside
  var c: vec3f = M.wa.rgb * (1.42 - 0.5 * n) * (0.88 + 0.12 * smoothstep(0.0, 0.4, d.y));
  // (thin cloud is bright, lit through: it only greys as it thickens. While it comes in, before the light below has followed it, it takes the
  // sky's own light, so a new patch is pale and never darker than the sky it crosses)
  c *= mix(1.6, 1.0, saturate(tau / 4.0));
  c = mix(max(c, luma(colIn) * vec3f(0.97, 0.99, 1.03) * 0.92), c, smoothstep(0.35, 0.85, kc));
  // (the sun's light through thin cloud is whitened by it, and in the break itself the glow stays a soft halo: the disc shows through the
  // snow there small, not as a blown ball the size of the break)
  var sg: vec3f = mix(M.wc.rgb, vec3f(luma(M.wc.rgb)), 0.35) * (hg(mu, 0.75) * (0.02 + 0.17 * (1.0 - smoothstep(0.0, 7.0, tau)) * (1.0 - 0.75 * hole)) + 0.008);
  c += sg * min(1.0, 2.0 * luma(M.wa.rgb) / max(luma(sg), 1e-6));
  let az: f32 = atan2(d.x, -d.z) - ${f(ca)};
  c += M.wf.rgb * ((0.06 + exp(-abs(atan2(sin(az), cos(az))) / 0.45)) * (0.15 + smoothstep(0.35, 0.0, d.y)));
  c += vec3f(0.78, 0.86, 1.0) * (M.wd.w * (0.7 + 2.6 * exp(-sq(wxAng(d, M.wd.xyz)) / 0.10)) * (0.6 + 0.8 * n));
  // (what shows through a break: the disc itself, but the sky's wide glare round it held to a few times the overcast, as the snow in the
  // break scatters it away; while the cloud is still coming in the clear sky's glare is left as it is)
  let cin: vec3f = mix(colIn, mix(min(colIn, vec3f(luma(M.wa.rgb) * 4.0)), colIn, smoothstep(0.03, 0.008, toSun)), smoothstep(0.3, 0.8, kc));
  return cin * T + c * (1.0 - T);
}
fn boltLine(w: f32, px: f32) -> f32 { return exp(-sq(w / (0.75 * px))) + 0.07 * exp(-abs(w) / (5.0 * px)); }
fn bolt(d: vec3f) -> vec3f {
  if (M.we.w <= 0.0 || M.wg.w > 0.001) { return vec3f(0.0); }
  let el: f32 = asin(clamp(d.y, -1.0, 1.0)); let top: f32 = M.we.y; let bot: f32 = -0.035;
  if (el > top + 0.01 || el < bot) { return vec3f(0.0); }
  let s: f32 = M.we.z; let u: f32 = (top - el) / (top - bot);
  let x: f32 = boltWalk(u * 13.0, s) * 0.026 + boltWalk(u * 41.0, s + 7.0) * 0.009 + boltWalk(u * 130.0, s + 3.0) * 0.0028;
  let az: f32 = atan2(d.x, -d.z) - M.we.x - x;
  let da: f32 = atan2(sin(az), cos(az));
  let px: f32 = 2.0 * U.camRight.w * U.res.w;
  var b: f32 = boltLine(da * cos(el), px);
  let u0: f32 = 0.22 + 0.25 * hash21(vec2f(s, 5.0));
  if (u > u0 && u < u0 + 0.35) {
    let bx: f32 = (u - u0) * (0.10 * sign(hash21(vec2f(s, 9.0)) - 0.5)) + boltWalk(u * 47.0, s + 11.0) * 0.008 * (u - u0) * 4.0;
    b += 0.45 * boltLine((da - bx) * cos(el), px) * smoothstep(u0 + 0.35, u0 + 0.1, u);
  }
  return vec3f(0.80, 0.88, 1.0) * (b * M.we.w * smoothstep(top + 0.01, top - 0.01, el));
}
fn stormBoltLine(distance: f32, width: f32, pixel: f32) -> vec3f {
  // Antialias the narrow channels without raising them all to the same minimum apparent width.
  let filtered: f32 = sqrt(sq(width) + sq(0.43 * pixel));
  let coverage: f32 = width / filtered;
  let core: f32 = coverage * exp(-sq(distance / filtered));
  let halo: f32 = coverage * (0.11 * exp(-abs(distance) / (filtered + 0.0008)) + 0.016 * exp(-abs(distance) / 0.0038));
  return vec3f(1.0, 0.99, 1.0) * (1.57 * core) + vec3f(0.83, 0.78, 1.0) * halo;
}
// Compute the distance to real 2D segments so a branch can run nearly sideways, turn up, or double back.
fn stormSegment(p: vec2f, a: vec2f, b: vec2f) -> vec2f {
  let edge: vec2f = b - a;
  let offset: vec2f = p - a;
  let u: f32 = clamp(dot(offset, edge) / max(dot(edge, edge), 0.000001), 0.0, 1.0);
  let delta: vec2f = offset - edge * u;
  return vec2f(dot(delta, delta), u);
}
fn stormTrace(p: vec2f, a: vec2f, b: vec2f, seed: f32, rough: f32, steps: f32, radius: f32, px: f32, trunk: bool) -> vec3f {
  let axis: vec2f = b - a;
  let margin: f32 = rough + 0.015;
  let rel: vec2f = p - a - axis * clamp(dot(p - a, axis) / max(dot(axis, axis), 0.00001), 0.0, 1.0);
  if (dot(rel, rel) > margin * margin) { return vec3f(0.0); }
  var best: f32 = 10.0;
  var along: f32 = 0.0;
  var last: vec2f = a;
  for (var i: i32 = 1; i <= i32(steps); i++) {
    let next: vec2f = stormArcNode(f32(i), steps, a, b, seed, rough);
    let joint: vec3f = stormArcJoint(last, next, f32(i), seed);
    let split: f32 = joint.z;
    let d0: vec2f = stormSegment(p, last, joint.xy);
    let d1: vec2f = stormSegment(p, joint.xy, next);
    if (d0.x < best) {
      best = d0.x;
      along = (f32(i - 1) + d0.y * split) / steps;
    }
    if (d1.x < best) {
      best = d1.x;
      along = (f32(i - 1) + split + d1.y * (1.0 - split)) / steps;
    }
    last = next;
  }
  let pulse: f32 = 0.63 + 0.43 * boltWalk(along * 8.6 + 0.61, seed + 19.0);
  let taper: f32 = mix(1.0, 0.09, pow(along, 1.35));
  var width: f32 = radius * pulse * taper;
  var power: f32 = mix(1.0, 0.62, smoothstep(0.06, 0.92, along)) * (1.0 - smoothstep(0.88, 1.0, along));
  if (trunk) {
    let swell: f32 = 0.70 * exp(-sq((along - 0.21) / 0.093)) + 0.51 * exp(-sq((along - 0.65) / 0.14));
    width = radius * (0.73 * pulse + swell) * mix(0.36, 1.0, smoothstep(0.0, 0.12, along));
    power = (0.65 + 0.35 * pulse + 0.62 * swell)
          * mix(0.44, 1.0, smoothstep(0.0, 0.09, along)) * (1.0 - smoothstep(0.96, 1.0, along));
  }
  return stormBoltLine(sqrt(best), max(0.00002, width), px) * power;
}
fn stormBranch(p: vec2f, root: vec2f, end: vec2f, seed: f32, radius: f32, px: f32, twigs: i32) -> vec3f {
  let heading: vec2f = end - root;
  let span: f32 = length(heading);
  let rough: f32 = min(0.063, 0.18 * span);
  let bounds: vec2f = abs(heading) * 0.5 + vec2f(0.33, 0.43) * span + vec2f(rough + 0.018);
  let offset: vec2f = abs(p - (root + end) * 0.5);
  if (offset.x > bounds.x || offset.y > bounds.y) { return vec3f(0.0); }
  var col: vec3f = stormTrace(p, root, end, seed, rough, 13.0, radius, px, false);
  for (var i: i32 = 0; i < twigs; i++) {
    let key: f32 = seed + 41.0 + 31.0 * f32(i);
    let shape: vec2f = hash22(vec2f(key, 17.0));
    let t: f32 = 0.17 + 0.68 * (f32(i) + 0.76 * shape.x) / f32(twigs);
    let start: vec2f = stormArcPoint(t, 13.0, root, end, seed, rough);
    let side: f32 = mix(1.0, -0.69, f32(i % 2));
    let reach: vec2f = vec2f(side * span * mix(0.09, 0.24, shape.x),
                             -span * mix(0.085, 0.24, shape.y) * mix(1.0, 0.61, f32(i % 2)));
    let tip: vec2f = start + reach;
    let wiggle: f32 = 0.24 * length(reach);
    let fine: f32 = radius * mix(0.34, 0.56, shape.y);
    col += mix(0.58, 0.84, shape.x) * stormTrace(p, start, tip, key, wiggle, 8.0, fine, px, false);
    if (shape.x > 0.22) {
      let stem: vec2f = stormArcPoint(0.47 + 0.22 * shape.y, 8.0, start, tip, key, wiggle);
      let tail: vec2f = stem + reach * vec2f(-0.53, 0.51);
      col += 0.52 * stormTrace(p, stem, tail, key + 42.0, 0.60 * wiggle, 5.0, fine * 0.63, px, false);
    }
  }
  return col;
}
fn stormBoltChannel(angle: vec2f, channel: vec4f, foot: f32, radius: f32, through: f32, primary: bool) -> vec3f {
  if (channel.w < 0.001 || through < 0.002 || angle.y > channel.y + 0.016 || angle.y < foot) { return vec3f(0.0); }
  let az: f32 = angle.x - channel.x;
  let da: f32 = atan2(sin(az), cos(az));
  if (abs(da) > 0.55) { return vec3f(0.0); }
  let height: f32 = max(channel.y - foot, 0.025);
  let radial: f32 = cos(angle.y);
  let p: vec2f = vec2f(da * radial, angle.y);
  let px: f32 = 2.0 * U.camRight.w * U.res.w;
  let seed: f32 = channel.z;
  let shape: vec2f = hash22(vec2f(seed, 91.0));
  let side: f32 = sign(shape.y - 0.5);
  let a: vec2f = vec2f(0.0, channel.y);
  let b: vec2f = stormTrunkTip(seed, foot);
  let rough: f32 = stormTrunkRough(channel.y, foot);
  var col: vec3f = stormTrace(p, a, b, seed, rough, 19.0, radius, px, true);
  var forks: i32 = 2;
  var branchScale: f32 = 0.53;
  if (primary) {
    forks = 5;
    branchScale = 1.0;
    for (var j: i32 = 0; j < 2; j++) {
      let index: f32 = f32(j);
      let root: vec2f = stormForkRoot(channel, foot, index);
      let tip: vec2f = stormForkTip(root, seed, foot, index);
      col += mix(0.83, 0.69, index) * stormBranch(p, root, tip, seed + 381.0 + index * 73.0,
                                                 radius * mix(0.78, 0.67, index), px, 7);
    }
    for (var j: i32 = 0; j < 10; j++) {
      let index: f32 = f32(j);
      let key: f32 = seed + 607.0 + index * 57.0;
      let shape: vec2f = hash22(vec2f(key, 53.0));
      let root: vec2f = stormTrunkPoint(channel, foot, 0.17 + 0.76 * (index + 0.88 * shape.y) / 10.0);
      let swing: f32 = mix(1.0, -1.0, f32(j % 2));
      let reach: vec2f = vec2f(swing * mix(0.026, 0.082, shape.x), -height * mix(0.05, 0.19, shape.y));
      let roughness: f32 = 0.24 * length(reach);
      let fine: f32 = radius * mix(0.27, 0.49, shape.x);
      col += mix(0.40, 0.69, shape.y) * stormTrace(p, root, root + reach, key, roughness, 8.0, fine, px, false);
      if (shape.x > 0.30) {
        let stem: vec2f = stormArcPoint(0.42 + 0.26 * shape.y, 8.0, root, root + reach, key, roughness);
        let split: vec2f = reach * vec2f(mix(-0.48, 0.78, shape.y), 0.56);
        col += 0.43 * stormTrace(p, stem, stem + split, key + 29.0, 0.57 * roughness, 5.0, fine * 0.58, px, false);
      }
    }
  }
  for (var i: i32 = 0; i < forks; i++) {
    let key: f32 = seed + 97.0 + f32(i) * 61.0;
    let rng: vec2f = hash22(vec2f(key, 47.0));
    let t: f32 = 0.11 + 0.113 * f32(i) + 0.105 * rng.y;
    let root: vec2f = stormArcPoint(t, 19.0, a, b, seed, rough);
    let direction: f32 = side * mix(1.0, -1.0, f32(i % 2));
    let reach: f32 = mix(0.040, 0.17, rng.x) * (1.0 - 0.10 * f32(i));
    let drop: f32 = height * mix(0.13, 0.34, rng.y) * (1.0 - 0.058 * f32(i));
    let endpoint: vec2f = root + branchScale * vec2f(direction * reach, -drop);
    let brightness: f32 = mix(0.30, 0.61, rng.y) * mix(1.0, 0.72, f32(i) / 4.0);
    var twigs: i32 = 1;
    if (i < 3) { twigs = 3; }
    col += brightness * stormBranch(p, root, endpoint, key, radius * mix(0.52, 0.31, f32(i) / 4.0), px, twigs);
  }
  return col * (channel.w * pow(through, 0.72));
}
fn stormVisibleBolt(channel: vec4f, range: f32) -> bool { return channel.w > 0.001 && range > 0.0; }
fn stormBolt(d: vec3f, through: vec3f) -> vec3f {
  let angle: vec2f = vec2f(atan2(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0)));
  var col: vec3f = vec3f(0.0);
  if (stormVisibleBolt(M.we, M.wj.x)) { col += stormBoltChannel(angle, M.we, STORM_FOOT_MAIN, 0.00265 * sqrt(3.5 / M.wj.x), through.x, true); }
  if (stormVisibleBolt(M.wh, M.wj.y)) { col += stormBoltChannel(angle, M.wh * vec4f(1.0, 1.0, 1.0, 0.79), STORM_FOOT_LEFT, 0.00165 * sqrt(3.5 / M.wj.y), through.y, false); }
  if (stormVisibleBolt(M.wi, M.wj.z)) { col += stormBoltChannel(angle, M.wi * vec4f(1.0, 1.0, 1.0, 0.72), STORM_FOOT_RIGHT, 0.00138 * sqrt(3.5 / M.wj.z), through.z, false); }
  return col;
}
fn weatherSky(d: vec3f, mu: f32, colIn: vec3f) -> vec3f {
  if (M.wg.w <= 0.001) { return overcast(d, mu, colIn); }
  let arc: bool = d.y >= -0.025 && d.y <= sin(max(M.we.y, max(M.wh.y, M.wi.y)) + 0.016)
                && (stormVisibleBolt(M.we, M.wj.x) || stormVisibleBolt(M.wh, M.wj.y) || stormVisibleBolt(M.wi, M.wj.z));
  let cloud: StormView = stormCloud(d, arc);
  var storm: vec3f = cloud.color;
  if (arc) { storm += stormBolt(d, cloud.through); }
  if (M.wg.w >= 0.999) { return storm; }
  return mix(overcast(d, mu, colIn), storm, smoothstep(0.0, 1.0, M.wg.w));
}
`;
}
