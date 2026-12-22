'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = ['00_util', '00b_variants', '02c_rimeranges', '03_course', '06b_mocapdata', '06c_mocap', '07_game', '07b_views']
  .map(f => fs.readFileSync(require.resolve('../src/' + f + '.js'), 'utf8')).join('\n');

function game() {
  const listeners = {};
  const cv = { setPointerCapture() {} };
  const Render = { W: 1200, H: 800, cam: { near: 0.1 }, setCamera(p, target) { this.forward = target.map((v, i) => v - p[i]); } };
  const { Game, Input } = vm.runInNewContext(source + '\n({ Game, Input })', {
    Render, innerWidth: 1200, innerHeight: 800,
    addEventListener(name, fn) { (listeners[name] ||= []).push(fn); },
    document: { getElementById: () => cv },
  });
  const advance = (n) => { for (let i = 0; i < n; i++) Game.update(1 / 60); };
  const pointer = (name, data) => {
    for (const fn of listeners[name]) fn({ target: cv, stopPropagation() {}, pointerId: 1, button: 0, ...data });
  };
  Game.reset(); Game.start(); advance(200);
  return { Game, Input, Render, advance, pointer };
}

test('sightseeing holds position and leaves the clock running, then pushes off at the same point', () => {
  const { Game, advance } = game();
  assert.ok(Game.s.speed > 4);
  const { s, runT, drop, dist, topSpeed } = Game;
  const p = [...s.p];
  Game.setScenic(true);
  advance(120);
  assert.equal(Game.mode, 'scenic');
  assert.deepEqual([...s.p], p);
  assert.deepEqual([...s.v], [0, 0, 0]);
  assert.equal(s.speed, 0);
  assert.equal(Game.nSteps, 0);
  assert.equal(Game.dist, dist);
  assert.equal(Game.drop, drop);
  assert.ok(Math.abs(Game.runT - runT - 2) < 1e-9);
  Game.setScenic(false);
  assert.equal(Game.mode, 'run');
  assert.deepEqual([...s.p], p);
  assert.equal(Game.topSpeed, topSpeed);
  advance(60);
  assert.ok(Game.dist > dist);
});

test('a single touch can look up while stopped and the view stays after release', () => {
  const { Game, Input, Render, advance, pointer } = game();
  Game.setScenic(true); advance(120);
  const f = Render.forward.slice(), p = [...Game.s.p];
  pointer('pointerdown', { pointerType: 'touch', clientX: 600, clientY: 300 });
  pointer('pointermove', { pointerType: 'touch', clientX: 670, clientY: 600 });
  pointer('pointerup', { pointerType: 'touch' });
  advance(180);
  assert.equal(Input.drag, null);
  assert.deepEqual([...Game.s.p], p);
  assert.ok(Render.forward[1] > f[1] + 0.25);
  const tilt = Render.forward[1];
  advance(180);
  assert.ok(Math.abs(Render.forward[1] - tilt) < 0.01);
});

test('the player cannot be parked in mid-air', () => {
  const { Game } = game();
  Game.s.air = true;
  Game.setScenic(true);
  assert.equal(Game.mode, 'run');
});
