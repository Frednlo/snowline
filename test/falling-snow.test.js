'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = ['00_util', '05b_weather', '11_dust', '11a_snow_sprites']
  .map(f => fs.readFileSync(require.resolve('../src/' + f + '.js'), 'utf8')).join('\n');

function scene(Sound) {
  const Game = { mode: 'title', runT: 0, s: { p: [4, 1010, -300] } };
  const App = { t: 0, state: {} };
  const Sky = { rate: 1, clock: 620, times: { day: 620 }, night: 0 };
  const Render = { cam: { fwd: [0, 0, -1] } };
  const window = new EventTarget();
  const move = (clientX, clientY, pointerType = 'mouse') => {
    window.dispatchEvent(Object.assign(new Event('pointermove'), { clientX, clientY, pointerType, isPrimary: true }));
  };
  const { Weather, Dust } = vm.runInNewContext(source + '\n({ Weather, Dust })', {
    Game, App, Sky, Render, Sound, window, atob, SL: {}, VS_FULLSCREEN: '', Course: { at: () => ({ cx: 0, hw: 20 }) },
  });
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) {
      const dt = 1 / 60;
      App.t += dt;
      if (Game.mode === 'run' || Game.mode === 'scenic') { Game.runT += dt; Sky.clock += dt * Sky.rate; }
      Weather.update(dt);
      Dust.update(0, 0);
    }
  };
  return { Game, Sky, Weather, Dust, Render, tick, move };
}

test('valley storms vary channel count and bearing, stagger arc pulses and delay the thunder', () => {
  const calls = [];
  const { Game, Weather, tick } = scene({ now: () => 10, rig: { thunder: (...args) => calls.push(args) } });
  Weather.set('storm');
  tick(300);
  assert.equal(Weather.shown(), 'storm');
  assert.equal(Weather.kc, 1);
  assert.equal(Weather.ks, 0);
  assert.equal(calls.length, 0);

  Game.mode = 'run';
  const counts = new Set(), bearings = new Set();
  let bursts = 0, glowOnly = 0;
  for (let i = 0; i < 30; i++) {
    while (calls.length === i && Game.runT < 300) tick();
    assert.equal(calls.length, i + 1);
    const f = Weather.fl, channels = [f, ...f.branches];
    counts.add(channels.length);
    bearings.add(f.az);
    assert.ok(Math.abs(f.az) < 0.67 && f.dist >= 570 && f.dist <= 2800);
    assert.ok(Weather.flashAt - f.t0 >= 2.35 && Weather.flashAt - f.t0 <= 8.01);
    assert.deepEqual(calls[i].slice(0, 2), [10 + f.dist / 343, f.dist]);
    assert.ok(Math.abs(calls[i][2]) <= 0.8);
    assert.equal(calls[i][3], f.bolt);
    if (!f.bolt) glowOnly++;
    if (f.branches.length > 0) {
      bursts++;
      assert.ok(channels.every((c, j) => j === 0 || c.st[0][0] > channels[j - 1].st[0][0]));
      assert.ok(f.branches.length < 2 || (f.branches[0].az - f.az) * (f.branches[1].az - f.az) < 0);
      tick(Math.ceil(f.branches.at(-1).st[0][0] * 60) + 1);
      assert.ok(channels.every(c => c.light > 0));
    }
  }
  assert.deepEqual([...counts].sort(), [1, 2, 3]);
  assert.ok(glowOnly > 0 && bursts > 0 && bearings.size > 12);

  Weather.set('clear', true);
  tick(60 * 30);
  assert.equal(Weather.shown(), 'clear');
  assert.equal(Weather.kc, 0);
  assert.equal(calls.length, 30);
});

test('the opener stays clear until the skier travels 24 metres, then ramps through light snow', () => {
  const { Game, Weather, Dust, tick } = scene();
  tick(1800);
  assert.equal(Weather.shown(), 'clear');
  Game.mode = 'run';
  tick();
  Game.s.p[2] -= 23.9;
  tick(1800);
  assert.equal(Dust.intensity(Weather.dust, Weather.ks), 0);
  Game.s.p[2] -= 0.1;
  tick(300);
  assert.equal(Weather.shown(), 'light');
  const level = Dust.intensity(Weather.dust, Weather.ks);
  assert.ok(level > 0.1 && level < 0.22);

  Game.mode = 'scenic';
  const p = [...Game.s.p], rotation = Dust.rotation(Game.runT * 0.05, 0);
  tick(1200);
  assert.equal(Weather.shown(), 'heavy');
  assert.equal(Dust.intensity(Weather.dust, Weather.ks), 1);
  assert.deepEqual(Game.s.p, p);
  assert.ok(Dust.rotation(Game.runT * 0.05, 0) > rotation);

  Game.runT = 0;
  Game.s.p[2] = -300;
  Game.mode = 'run';
  tick();
  assert.equal(Weather.shown(), 'clear');
});

test('the opening shower peaks briefly and eases back into light snow while sightseeing', () => {
  const { Game, Weather, Dust, tick } = scene();
  Game.mode = 'run';
  tick();
  Game.s.p[2] -= 24;
  Game.mode = 'scenic';
  tick(60 * 25);
  assert.equal(Weather.ks, 1);
  tick(60 * 9);
  assert.ok(Weather.ks > .99);
  tick(60 * 6);
  assert.ok(Weather.ks > 0 && Weather.ks < .85);
  tick(60 * 9);
  assert.equal(Weather.shown(), 'light');
  assert.equal(Dust.intensity(Weather.dust, Weather.ks), .22);
  tick(60 * 35);
  assert.equal(Weather.shown(), 'light');
});

test('opening weather does not restart when the pause menu is closed', () => {
  const { Game, Weather, tick } = scene();
  Game.mode = 'run';
  tick();
  Game.s.p[2] -= 24;
  tick(60 * 29);
  assert.equal(Weather.ks, 1);
  Game.mode = 'hold';
  tick(60 * 30);
  assert.equal(Weather.ks, 1);
  Game.mode = 'run';
  tick(60 * 20);
  assert.equal(Weather.shown(), 'light');
});

test('the later automatic forecast gives heavy snow short spells, including with a fixed hour', () => {
  const { Game, Sky, Weather, tick } = scene();
  let t = Sky.clock, storm;
  for (let i = 0; i < 24; i++) {
    const spell = Weather.spellAt(t);
    if (spell.id === 'heavy') {
      assert.ok(spell.dur >= 22 && spell.dur <= 32);
      assert.notEqual(Weather.spellAt(t + spell.left + .01).id, 'heavy');
      if (!storm) storm = { t, left: spell.left };
    }
    t += spell.left + .01;
  }
  assert.ok(storm);
  Game.mode = 'run';
  Sky.rate = 10;
  tick();
  Sky.rate = 0;
  Sky.clock = storm.t;
  tick();
  assert.equal(Weather.shown(), 'heavy');
  Game.mode = 'scenic';
  tick(60 * Math.ceil(storm.left + 33));
  assert.notEqual(Weather.shown(), 'heavy');
  assert.equal(Weather.ks, 0);
  assert.equal(Sky.clock, storm.t);
});

test('automatic weather returns to thunderstorms and fires lightning even at a fixed hour', () => {
  const thunder = [];
  const { Game, Sky, Weather, tick } = scene({ now: () => 10, rig: { thunder: (...args) => thunder.push(args) } });
  const firstDay = Sky.clock;
  const storms = [];
  let clock = firstDay;
  for (let i = 0; i < 16; i++) {
    const spell = Weather.spellAt(clock);
    if (spell.id === 'storm') {
      assert.ok(spell.dur >= 35 && spell.dur <= 55);
      assert.notEqual(Weather.spellAt(clock + spell.left + .01).id, 'storm');
      storms.push({ clock, left: spell.left });
    }
    clock += spell.left + .01;
  }
  assert.ok(storms.length >= 2);
  const first = storms[0];
  assert.ok(first.clock < firstDay + 280);
  assert.ok(['clear', 'light'].includes(Weather.spellAt(firstDay + 600).id));
  assert.ok(['clear', 'light'].includes(Weather.spellAt(firstDay + 644).id));

  Game.mode = 'scenic';
  Sky.rate = 0;
  Sky.clock = first.clock - 2;
  tick();
  assert.equal(Weather.storm, 0);
  tick(60 * 4);
  assert.ok(Weather.storm > 0 && Weather.storm < 1);
  tick(60 * 5);
  assert.equal(Weather.shown(), 'storm');
  assert.ok(thunder.length > 0);
  tick(60 * Math.ceil(first.left + 5));
  assert.equal(Weather.storm, 0);
  assert.equal(Sky.clock, first.clock - 2);

  Weather.set('clear', true);
  Sky.clock = storms[1].clock + 1;
  tick(60 * 6);
  assert.equal(Weather.shown(), 'clear');
  Weather.setAuto(true);
  tick(60 * 5);
  assert.equal(Weather.shown(), 'storm');
});

test('a manual weather selection takes priority over the opening ramp', () => {
  const { Game, Weather, tick } = scene();
  tick();
  Game.mode = 'run';
  Weather.set('heavy', true);
  tick(60 * 225);
  assert.equal(Weather.shown(), 'heavy');
  Weather.set('clear', true);
  Game.s.p[2] -= 70;
  tick(300);
  assert.equal(Weather.shown(), 'clear');
});

test('the reference five layers share all ten thousand points at full snowfall', () => {
  const { Dust } = scene();
  const at = fill => Dust.layersAt(fill);
  assert.ok(at(0).every(l => l.instances === 0));
  assert.deepEqual(Array.from(at(1), l => l.size), [20, 15, 10, 8, 5]);
  assert.deepEqual(Array.from(at(1), l => l.instances), Array(5).fill(10000));
  assert.deepEqual(Array.from(at(0.1), l => l.instances), Array(5).fill(1000));
  assert.deepEqual(Array.from(at(1), (_, i) => Dust.rotation(1, i)), [1, 2, 3, 4, -5]);

  let calls = 0;
  const original = Dust.source(() => (++calls % 100) / 100);
  assert.equal(calls, 30015);
  assert.equal(original.vertices.length, 30000);
  assert.deepEqual(Array.from(original.vertices.slice(0, 3)), [-980, -960, -940]);
  assert.ok(original.vertices.every(v => v >= -1000 && v < 1000));
  assert.ok(original.axes.every(a => a.length === 3 && a.every(v => v >= 0 && v < 6)));
});

test('the camera responds to the rider with the demo’s exact per-frame mouse easing', () => {
  const { Dust } = scene();
  const rider = { p: [0, 10, 0], v: [0, 0, 0] };
  assert.deepEqual([...Dust.mouseFor(rider, 1920, 1080, 'run')], [0, -0]);
  rider.p[0] = 10;
  rider.v[2] = -16;
  const target = Dust.mouseFor(rider, 1920, 1080, 'run');
  assert.deepEqual([...target], [480, 270]);
  Dust.update(...target);
  assert.deepEqual([...Dust.anchor], [24, -13.5, 1000]);
  Dust.update(...target);
  assert.ok(Math.abs(Dust.anchor[0] - target[0] * (1 - 0.95 ** 2)) < 1e-10);
  assert.ok(Math.abs(Dust.anchor[1] + target[1] * (1 - 0.95 ** 2)) < 1e-10);
  rider.v[2] = 0;
  Dust.update(...Dust.mouseFor(rider, 1920, 1080, 'run'));
  assert.ok(Dust.anchor[1] > -26);
  assert.equal(Dust.anchor[2], 1000);
});

test('a turn sweeps the virtual mouse before the skier’s momentum reverses', () => {
  const { Dust } = scene();
  const rider = { p: [-2, 10, 0], v: [-8, 0, -20] };
  const left = Dust.mouseFor(rider, 1366, 768, 'run', -1);
  const right = Dust.mouseFor(rider, 1366, 768, 'run', 1);
  assert.deepEqual([...left], [-683, 240]);
  assert.deepEqual([...right], [683, 240]);
  for (let i = 0; i < 60; i++) Dust.update(...left);
  const previous = Dust.anchor[0];
  Dust.update(...right);
  assert.ok(Dust.anchor[0] - previous > 60);
  assert.deepEqual(Array.from(Dust.mouseFor(rider, 1366, 768, 'hold', 1)), [0, 0]);
});

test('a scenic stop follows the unpressed mouse with the demo’s centered coordinates and easing', () => {
  const { Dust, move } = scene();
  const rider = { p: [10, 10, 0], v: [0, 0, 0] };
  const target = (mode = 'scenic') => [...Dust.mouseFor(rider, 1280, 720, mode)];
  assert.deepEqual(target(), [0, 0]);
  move(640, 360);
  assert.deepEqual(target(), [0, 0]);
  move(1140, 160);
  assert.deepEqual(target(), [500, -200]);
  Dust.update(...target());
  assert.deepEqual([...Dust.anchor], [25, 10, 1000]);
  move(140, 560);
  assert.deepEqual(target(), [-500, 200]);
  Dust.update(...target());
  assert.deepEqual([...Dust.anchor], [-1.25, -0.5, 1000]);
  move(640, 360, 'touch');
  assert.deepEqual(target(), [-500, 200]);

  rider.v[2] = -16;
  assert.deepEqual(target('run'), [320, 180]);
  Dust.update(...target('run'));
  assert.deepEqual([...Dust.anchor], [14.8125, -9.475, 1000]);
  assert.deepEqual(target('hold'), [0, 0]);
});

test('the snow camera catches up over the same time at 30 and 60 fps', () => {
  const a = scene().Dust, b = scene().Dust;
  for (let i = 0; i < 30; i++) a.update(650, -280, 1 / 60);
  for (let i = 0; i < 15; i++) b.update(650, -280, 1 / 30);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(a.anchor[i] - b.anchor[i]) < 1e-9);
});

test('scenic frames keep the demo mouse step at high refresh rates and after a delay', () => {
  for (const dt of [1 / 120, 1 / 60, 0.08]) {
    const { Dust } = scene();
    Dust.update(550, -220, dt, 'scenic');
    assert.deepEqual([...Dust.anchor], [27.5, 11, 1000]);
  }
  const { Dust } = scene();
  Dust.update(550, -220, 0.08, 'run');
  assert.ok(Dust.anchor[0] > 100);
});

test('forward travel moves all five layers continuously and wraps only the snow depth', () => {
  const { Dust, Render } = scene();
  const draws = [];
  Dust.init({
    passW: 1366, passH: 768,
    texture: t => t, genMips() {}, pipeline: p => p, buffer: b => b,
    draw(p, { u, instances }) { draws.push({ flow: [...u.flow], mvp: u.mvp, instances }); },
  });
  const read = () => { draws.length = 0; Dust.display(Render, 1, 20000); return draws[0].flow; };
  assert.equal(read()[2], 0);
  Dust.advance(1);
  assert.equal(read()[0], 66);
  const mvp = draws[0].mvp;
  Dust.advance(2);
  assert.equal(read()[0], 198);
  assert.equal(draws.length, 5);
  assert.ok(draws.every(d => d.instances === 10000 && d.flow[0] === 198 && d.flow[2] === 1));
  assert.deepEqual(draws[0].mvp, mvp);
  Dust.advance(32);
  assert.equal(read()[0], (35 * 66) % 1999);
  Dust.advance(0);
  Dust.advance(-3);
  assert.equal(read()[0], (35 * 66) % 1999);
});

test('sightseeing fades to the original projection and preserves travel depth for resuming', () => {
  const { Dust, Render } = scene();
  const draws = [];
  Dust.init({
    passW: 1280, passH: 720,
    texture: t => t, genMips() {}, pipeline: p => p, buffer: b => b,
    draw(_pipe, { u, instances, vb }) { draws.push({ depth: u.flow[0], wrap: u.flow[2], weight: u.visibility[0], instances, vb }); },
  });
  const read = () => { draws.length = 0; Dust.display(Render, 1, 20000); return draws.slice(); };
  Dust.advance(9);
  assert.equal(read().length, 5);
  assert.ok(draws.every(d => d.wrap === 1 && d.depth === 594 && d.weight === 1));
  for (let i = 0; i < 2; i++) Dust.update(0, 0, 1 / 16, 'scenic');
  assert.equal(read().length, 10);
  for (let i = 0; i < 10; i += 2) {
    const [travel, still] = draws.slice(i, i + 2);
    assert.deepEqual([travel.wrap, travel.depth, travel.weight], [1, 594, .5]);
    assert.deepEqual([still.wrap, still.depth, still.weight], [0, 0, .5]);
    assert.equal(still.vb[0], travel.vb[0]);
    assert.equal(still.instances, 10000);
  }
  for (let i = 0; i < 2; i++) Dust.update(0, 0, 1 / 16, 'scenic');
  assert.equal(read().length, 5);
  assert.ok(draws.every(d => d.wrap === 0 && d.depth === 0 && d.weight === 1));
  for (let i = 0; i < 4; i++) Dust.update(0, 0, 1 / 16, 'run');
  assert.equal(read().length, 5);
  assert.ok(draws.every(d => d.wrap === 1 && d.depth === 594 && d.weight === 1));
});

test('the display pass uses five original sRGB tiles and the scene depth in every snow layer', () => {
  const { Dust, Render } = scene();
  const draws = [], textures = [];
  Dust.init({
    passW: 1920, passH: 1080,
    texture(spec) { textures.push(spec); return spec; },
    genMips() {}, pipeline: spec => spec, buffer: data => data,
    draw(p, spec) { draws.push({ p, ...spec }); },
  });
  Dust.display(Render, 0, 20000);
  assert.equal(draws.length, 0);
  Render.depth = { w: 1920, h: 1080 };
  Dust.display(Render, 1, 20000);
  assert.equal(draws.length, 5);
  assert.equal(textures.length, 5);
  assert.ok(textures.every(t => t.format === 'rgba8srgb' && t.w === 32 && t.h === 32 && t.mips));
  assert.ok(draws.every(d => d.p.blend === 'add' && !d.p.depthTest && d.p.colorFormat === 'canvas'));
  assert.ok(draws.every(d => d.p.textures.tDepth === 'depth' && d.tex.tDepth === Render.depth));
  assert.ok(draws.every((d, i) => d.tex.tSprite === textures[i] && d.instances === 10000 && d.vb[0] === draws[0].vb[0]));
  assert.deepEqual(draws.map(d => d.u.size[0]), [10800, 8100, 5400, 4320, 2700]);
  const linear = s => ((s + 0.055) / 1.055) ** 2.4;
  for (const [i, s] of [0.6, 0.4, 0.4].entries()) {
    assert.ok(Math.abs(draws[0].u.color[i] - linear(s)) < 1e-9);
  }
});
