'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function loadSnow(withRanges = true) {
  const files = ['00_util', '02b_rimefield', '02c_rimeranges', '03_course', '04_terrain'];
  const source = files.filter(name => withRanges || name !== '02c_rimeranges')
    .map(name => fs.readFileSync(require.resolve('../src/' + name + '.js'), 'utf8')).join('\n');
  return vm.runInNewContext(source + '\n({ Rimefield, RimeRanges: typeof RimeRanges === "undefined" ? null : RimeRanges, Course, makeNoiseTextures })', { Par: { jobs: {} }, Variants: { val: {}, def() {}, on() {} } });
}

test('the wind-deposited snow texture is deterministic and each channel carries detail', () => {
  const { Rimefield } = loadSnow();
  const first = Rimefield.driftPixels(128), second = Rimefield.driftPixels(128);
  assert.equal(first.length, 128 * 128 * 4);
  assert.deepEqual(first, second);
  for (let ch = 0; ch < 4; ch++) {
    const samples = first.filter((_, i) => i % 4 === ch);
    assert.ok(new Set(samples).size > 32, 'variation in channel ' + ch);
  }
});

test('the render path uploads the new snow texture separately from Cold Smoke’s noise', () => {
  const { makeNoiseTextures } = loadSnow();
  const noise = new Uint8Array(256 * 256 * 4);
  const detail = new Uint8Array(512 * 512 * 4);
  const rimeDrift = new Uint8Array(512 * 512 * 4);
  const rimeFault = new Uint8Array(528 * 528 * 4);
  const rimeClimate = new Uint8Array(512 * 512 * 4);
  rimeClimate[0] = 57;
  rimeClimate[(512 * 512 - 1) * 4] = 91;
  const textures = [], mipped = [];
  const gfx = { texture(spec) { textures.push(spec); return spec; }, genMips(t) { mipped.push(t); } };
  makeNoiseTextures(gfx, { noise, detail, rimeDrift, rimeFault, rimeClimate });
  assert.equal(textures[0].data, noise);
  assert.equal(textures[2].data, detail);
  assert.equal(textures[3].data, rimeDrift);
  const rangeMaps = textures[4];
  assert.equal(rangeMaps.h, 2 * rangeMaps.w);
  assert.ok(Buffer.from(rangeMaps.data.subarray(0, rimeFault.length)).equals(Buffer.from(rimeFault)));
  assert.equal(rangeMaps.data[rimeFault.length], 91);
  assert.equal(rangeMaps.data[rimeFault.length + (rangeMaps.w + 513) * 4], 57);
  assert.deepEqual(mipped.map(t => t.data), [detail, rimeDrift]);
  assert.equal(textures[3].wrap, 'repeat');
});

test('Rimefall flanks start beyond the original ski run and blend continuously along it', () => {
  const { RimeRanges, Course } = loadSnow();
  for (const e of [-30, 0, 100, 150]) assert.equal(RimeRanges.weight(e), 0);
  assert.ok(RimeRanges.weight(275) > 0 && RimeRanges.weight(275) < 1);
  assert.equal(RimeRanges.weight(650), 1);
  assert.ok(RimeRanges.weight(650, 2540) < 0.6);
  assert.equal(RimeRanges.weight(1200, 2540), 1);
  for (const side of [-1, 1]) {
    for (const s of [0, 500, 1000, 4400, 4700, 10900]) {
      const c = Course.at(s), u = side * 950;
      assert.ok(Number.isFinite(Course.height(c.cx + u, -s, 16)));
      const before = RimeRanges.elevation(u, s - 0.01, 8);
      const after = RimeRanges.elevation(u, s + 0.01, 8);
      assert.ok(Math.abs(before - after) < 0.2);
      assert.ok(Math.abs(RimeRanges.weight(650, s - 0.01) - RimeRanges.weight(650, s + 0.01)) < 0.002);
    }
  }
});

test('the middle of the run and the other mountains keep their original heights', () => {
  const current = loadSnow().Course, original = loadSnow(false).Course;
  for (const seed of [261111, 261126, 261127]) {
    current.setSeed(seed);
    original.setSeed(seed);
    for (const s of [0, 140, 640, 1200, 4700, 15400]) {
      const mid = current.at(s).cx;
      const points = seed === 261111 ? [-145, -65, -25, 0, 25, 70, 145] : [-980, -320, 0, 410, 1200];
      for (const u of points) {
        const x = mid + u;
        assert.equal(current.height(x, -s, 0.5), original.height(x, -s, 0.5));
      }
    }
  }
  current.setSeed(261111);
  original.setSeed(261111);
  for (const side of [-1, 1]) {
    const s = 520, x = current.at(s).cx + side * 980;
    assert.notEqual(current.height(x, -s, 16), original.height(x, -s, 16));
  }
});

test('the fracture atlas wraps each volume slice without bleeding into adjacent tiles', () => {
  const { RimeRanges } = loadSnow();
  const data = RimeRanges.fracturePixels(), n = RimeRanges.atlasSize;
  assert.equal(data.length, n * n * 4);
  for (const z of [0, 7, 8, 63]) {
    const x = 66 * (z % 8), y = 66 * (z >> 3);
    const rgba = (u, v) => data.slice(4 * (u + v * n), 4 * (u + v * n) + 4);
    assert.deepEqual(rgba(x + 65, y + 30), rgba(x + 1, y + 30));
    assert.deepEqual(rgba(x + 28, y), rgba(x + 28, y + 64));
  }
  assert.ok(new Set(data.filter((_, i) => i % 4 === 3)).size > 48);
});
