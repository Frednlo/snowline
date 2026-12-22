'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const read = name => fs.readFileSync(require.resolve('../src/' + name + '.js'), 'utf8');
const source = ['00b_variants', '05a_starlight'].map(read).join('\n');
const day = 619.7, dusk = 1219.7, dawn = 299.4, cycle = 1440;
const sky = clock => ({ clock, times: { dusk, dawn }, cycle });

test('the default look schedules the Rose-Gold Aurora from the first dusk until dawn', () => {
  const Sky = sky(day);
  const Starlight = vm.runInNewContext(source + '\nStarlight', { Course: { style: 'hanyan' }, Sky });
  assert.equal(Starlight.selected(), 'c');
  for (const [clock, expected] of [
    [day, false], [dusk - .1, false], [dusk, true], [cycle, true],
    [cycle + dawn - .1, true], [cycle + dawn, false], [cycle + dusk, false],
  ]) {
    Sky.clock = clock;
    assert.equal(Starlight.active(), expected);
  }
});

test('normal play reaches the first dusk in five minutes and resumes normal speed at dusk', () => {
  const { Sky, Starlight } = vm.runInNewContext(
    [read('00_util'), source, read('05_sky'), '({ Sky, Starlight })'].join('\n'),
    { Course: { style: 'hanyan' } },
  );
  Sky.advanceClock(299);
  assert.equal(Starlight.active(), false);
  Sky.advanceClock(1);
  assert.equal(Sky.clock, Sky.times.dusk);
  assert.equal(Starlight.active(), true);
  Sky.advanceClock(1);
  assert.equal(Sky.clock, Sky.times.dusk + 1);

  Sky.setClock(Sky.times.dusk - 1);
  Sky.advanceClock(1);
  assert.equal(Sky.clock, Sky.times.dusk + .5);

  Sky.setClock(Sky.times.day);
  Sky.rate = 0;
  Sky.advanceClock(20);
  assert.equal(Sky.clock, Sky.times.day);
  Sky.rate = 10;
  Sky.advanceClock(20);
  assert.equal(Sky.clock, Sky.times.day + 200);
  Sky.rate = 1;
  Starlight.select('b');
  Sky.advanceClock(20);
  assert.equal(Sky.clock, Sky.times.day + 220);
});

test('the scheduled aurora grows after dusk and fades toward dawn without selecting the standalone sky', () => {
  const Sky = sky(dusk);
  const Starlight = vm.runInNewContext([read('00_util'), source, 'Starlight'].join('\n'), { Course: { style: 'hanyan' }, Sky });
  assert.equal(Starlight.preset(), false);
  assert.equal(Starlight.reveal(), 0);
  Sky.clock = dusk + 11;
  assert.ok(Starlight.reveal() > 0 && Starlight.reveal() < 0.5);
  Sky.clock = dusk + 33;
  assert.ok(Starlight.reveal() > 0.5 && Starlight.reveal() < 1);
  Sky.clock = Starlight.revealEnd();
  assert.equal(Starlight.reveal(), 1);
  Sky.clock = cycle + dawn - 20;
  assert.ok(Starlight.reveal() > 0 && Starlight.reveal() < 1);
  Sky.clock = cycle + dawn;
  assert.equal(Starlight.reveal(), 0);
  Sky.clock = cycle + dusk;
  assert.equal(Starlight.reveal(), 0);
  Starlight.select('a');
  assert.equal(Starlight.preset(), true);
  assert.equal(Starlight.reveal(), 0);
});

test('manual aurora holds a night sky and restores the previous hour when changed', () => {
  const { Sky, Starlight, Weather } = vm.runInNewContext(
    [read('00_util'), source, read('05_sky'), read('05b_weather'), '({ Sky, Starlight, Weather })'].join('\n'),
    { Course: { style: 'hanyan' } },
  );
  Starlight.select('a');
  Sky.setClock(800);
  Sky.rate = 1;
  Weather.set('aurora', true);
  assert.equal(Weather.auto, false);
  assert.equal(Sky.clock, Sky.times.night);
  Sky.advanceClock(20);
  assert.equal(Sky.clock, Sky.times.night);
  assert.ok(Sky.sunElev < 0);
  assert.equal(Starlight.reveal(), 1);
  assert.equal(Starlight.preset(), false);
  assert.equal(Starlight.originalSkyEffects(), 0);
  assert.equal(Weather.shown(), 'aurora');

  Weather.set('storm', true);
  assert.equal(Weather.shown(), 'storm');
  assert.equal(Sky.clock, 800);
  assert.equal(Starlight.preset(), true);
  Sky.advanceClock(20);
  assert.equal(Sky.clock, 820);

  Weather.set('aurora', true);
  Weather.setAuto(true);
  assert.equal(Sky.clock, 820);
  assert.equal(Weather.level, Weather.spellAt(820).id);
  assert.equal(Starlight.reveal(), 0);
});

test('the first twilight hands the snow and cloud lighting from the sun to the moon continuously', () => {
  const { Sky, Starlight } = vm.runInNewContext(
    [read('00_util'), read('02_shaderlib'), source, read('05_sky'), '({ Sky, Starlight })'].join('\n'),
    { Course: { style: 'hanyan' }, Render: { time: 0 }, defineGlobals() {} },
  );
  const sample = clock => {
    Sky.setClock(clock);
    Sky.update();
    return [Sky.elev, Sky.moonKey, Sky.exposure, ...Sky.sunFar];
  };
  assert.equal(sample(dusk - 25)[1], 0);
  const before = sample(dusk - 5.6);
  const after = sample(dusk - 5.4);
  assert.ok(after[1] > before[1] && after[1] < 1);
  assert.ok(after[0] > before[0] && after[0] - before[0] < 0.02);
  assert.ok(Math.abs(after[2] - before[2]) < 0.03);
  assert.ok(after.slice(3).every((value, i) => Math.abs(value - before[i + 3]) < 0.01));
  assert.equal(sample(dusk + 12)[1], 1);
  assert.equal(sample(cycle + Sky.times.sunrise)[1], 0);

  sample(dusk - 5.6);
  Starlight.select('b');
  assert.equal(sample(dusk - 5.6)[1], 0);
  assert.equal(sample(dusk - 5.4)[1], 1);
});

test('the nebula look can be switched off without touching the existing course', () => {
  const Course = Object.freeze({ style: 'hanyan', seed: 261111 });
  const { Starlight, Variants } = vm.runInNewContext(source + '\n({ Starlight, Variants })', { Course, Sky: sky(dusk) });
  assert.equal(Starlight.available(), true);
  assert.equal(Starlight.active(), true);
  Variants.set('starlight', 'b');
  assert.equal(Starlight.active(), false);
  Variants.set('starlight', 'a');
  assert.equal(Starlight.active(), true);
  assert.deepEqual(Course, { style: 'hanyan', seed: 261111 });
});

test('the other mountains keep their original lighting', () => {
  for (const style of ['alpine', 'redrock']) {
    const starlight = vm.runInNewContext(source + '\nStarlight', { Course: { style } });
    assert.equal(starlight.available(), false);
    assert.equal(starlight.active(), false);
  }
});

test('Cold Smoke’s planet is visible in daylight and fades before the night sky', () => {
  const { Sky, DayPlanet } = vm.runInNewContext(
    [read('00_util'), source, read('05_sky'), read('05c_dayplanet'), '({ Sky, DayPlanet })'].join('\n'),
    { Course: { style: 'hanyan' } },
  );
  const noon = Sky.elevAt(Sky.times.day);
  assert.equal(DayPlanet.visibility('hanyan', noon), 1);
  const sunset = DayPlanet.visibility('hanyan', Sky.elevAt(Sky.times.sunset));
  assert.ok(sunset > 0 && sunset < 1);
  assert.equal(DayPlanet.visibility('hanyan', Sky.elevAt(Sky.times.dusk)), 0);
  assert.equal(DayPlanet.visibility('hanyan', Sky.elevAt(Sky.times.night)), 0);
  assert.equal(DayPlanet.visibility('alpine', noon), 0);
  assert.equal(DayPlanet.visibility('redrock', noon), 0);
});

test('an older saved choice still opens with the first-night schedule and the original sky is selectable', () => {
  const Starlight = vm.runInNewContext(source + '\nStarlight', {
    Course: { style: 'hanyan' },
    Sky: sky(day),
    localStorage: { getItem: () => 'b', setItem() {} },
  });
  assert.equal(Starlight.selected(), 'c');
  Starlight.select('b');
  assert.equal(Starlight.selected(), 'b');
  assert.equal(Starlight.active(), false);
});

test('an explicit scene preset URL opens the requested look', () => {
  for (const id of ['a', 'b']) {
    const Starlight = vm.runInNewContext(source + '\nStarlight', {
      Course: { style: 'hanyan' },
      location: { search: '?v-starlight=' + id },
    });
    assert.equal(Starlight.active(), id === 'a');
  }
});
