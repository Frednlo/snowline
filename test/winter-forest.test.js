'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { performance } = require('node:perf_hooks');

test('snowy conifers use distinct crowns and shed finite particles when brushed', () => {
  const source = ['00_util', '06_sdfmesh', '14_trees'].map(name =>
    fs.readFileSync(require.resolve('../src/' + name + '.js'), 'utf8')).join('\n');
  const cam = { pos: [0, 2, 0], fwd: [0, 0, -1], fovY: 0.9 };
  const puffs = [], grains = [], clumps = [];
  const Game = { s: { p: [0.9, 0, -8.5] }, events: [] };
  const Course = { style: 'hanyan', at: () => ({ cx: 0, hw: 4, ridge: 0 }), height: () => 0,
    treeInCell: (i, j) => i === 0 && j === -2 ? { ok: true, x: 0, z: -8, h: 8.9, variant: 0, rot: 0, seed: 19 } : { ok: false } };
  const { TreeModel, Trees, winterBarkMap, winterPowderMap } = vm.runInNewContext(source + '\n({ TreeModel, Trees, winterBarkMap, winterPowderMap })', {
    performance, Course, Game, Gates: { enabled: true }, App: { t: 0 },
    Render: { cam, G: [0, 0, 0] }, GOFF: { wind: 0 }, SL: {}, VS_FULLSCREEN: '', TREE_CELL: 5,
    Variants: { val: { tpass: 'b', tvar: 'c' }, def() {}, on() {} },
    Spray: { puff: (...args) => puffs.push(args), grain: (...args) => grains.push(args) },
    Grains: { clumps: (...args) => clumps.push(args) },
  });
  const bindings = [], mipped = [];
  Trees.init({ caps: { maxTex: 4096 }, buffer: data => ({ len: data.length }),
    texture: data => data, genMips: texture => mipped.push(texture), pipeline: spec => spec,
    updateBuffer: (buf, offset, data) => bindings.push({ buf, data: [...data] }) }, null, true);
  const maps = mipped.filter(texture => texture.w === 256 && texture.data?.length === 256 * 256 * 4);
  assert.equal(maps.length, 2);
  assert.deepEqual(winterBarkMap(32), winterBarkMap(32));
  assert.deepEqual(winterPowderMap(32), winterPowderMap(32));
  for (const map of maps) {
    assert.ok(map.mips && map.wrap === 'repeat');
    for (let ch = 0; ch < 4; ch++) assert.ok(new Set(map.data.filter((_, i) => i % 4 === ch)).size > 50);
  }
  const types = TreeModel.kinds.filter(kind => kind.Q.winter);
  assert.equal(types.length, 6);
  assert.equal(new Set(types.map(kind => kind.Q.y0)).size, types.length);
  const [,, older, younger, rounded, flagged] = types;
  assert.ok(older.Q.stem > 1.5 * younger.Q.stem);
  assert.ok(older.Q.y0 > 3 * younger.Q.y0);
  assert.ok(older.crown(5) > 1.6 * younger.crown(5));
  assert.ok(rounded.Q.broken && flagged.Q.flag);
  for (const kind of types) {
    assert.ok(kind.B.some(b => Math.abs(TreeModel.bendAt(b, b.L)) > 0.03));
    assert.ok(kind.B.some(b => b.pw < 3 && b.u < 0.45));
    assert.ok(kind.B.filter(b => b.pw < 3).length >= 0.8 * kind.B.length);
  }
  for (const [[fine, coarse], type] of Trees.meshData.slice(10).map((meshes, i) => [meshes, types[i]])) {
    assert.ok(fine.nv > coarse.nv && coarse.nv > 0);
    for (const mesh of [fine, coarse]) {
      assert.ok(mesh.V.every(Number.isFinite));
      assert.ok(mesh.I.every(index => index < mesh.nv));
      let snow = 0;
      const foliage = new Map(), heightRange = new Map();
      for (let i = 0; i < mesh.nv; i++) {
        const o = i * TreeModel.FL, kind = mesh.V[o + 6];
        if (kind === 0) snow++;
        if (kind === 6) {
          const branch = mesh.V[o + 9], y = mesh.V[o + 1];
          foliage.set(branch, (foliage.get(branch) || 0) + 1);
          const extent = heightRange.get(branch) || [Infinity, -Infinity];
          extent[0] = Math.min(extent[0], y);
          extent[1] = Math.max(extent[1], y);
          heightRange.set(branch, extent);
          assert.ok(mesh.V[o + 10] >= 0 && mesh.V[o + 10] <= 1);
          assert.ok(Math.abs(mesh.V[o + 11]) <= 1);
          assert.ok(mesh.V[o + 12] >= 0.10);
        }
      }
      assert.ok(snow > 100);
      for (const branch of type.B) {
        assert.ok(foliage.get(branch.id) >= 18 * (mesh === fine ? 12 : 7));
        const [low, high] = heightRange.get(branch.id);
        assert.ok(high - low > 0.11);
      }
    }
  }

  Trees.update(cam, [0, 0, 0], 1.6, Game.s.p, 1 / 60);
  assert.equal(Trees.stats.near, 1);
  assert.equal(Trees.bombs, 0);
  const before = bindings.find(binding => binding.data.length === 16);
  assert.ok(before.data[11] >= 0.83);
  bindings.length = 0;
  Game.events.push({ type: 'brush', x: 0, z: -8 });
  for (let i = 0; i < 12; i++) {
    Trees.update(cam, [0, 0, 0], 1.6, Game.s.p, 1 / 60);
    Game.events.length = 0;
  }
  assert.ok(bindings.some(binding => binding.data.length === 16 && binding.data[13] > 0.05 && binding.data[15] > 0));
  assert.ok(Trees.bombs > 0 && puffs.length > 10 && grains.length > 10 && clumps.length > 0);
  assert.ok(puffs.concat(grains).every(args => args.every(Number.isFinite)));
  assert.ok(Trees.stats.parts > 0);
});
