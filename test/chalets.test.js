'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const get = n => fs.readFileSync(require.resolve('../src/' + n + '.js'), 'utf8');
const terrain = ['00_util','00b_variants','02c_rimeranges','03_course'].map(get).join('\n');
function roofCorners(h) {
  const {rx:a, rz:b} = h;
  return [-a,a].flatMap(u => [-b,b].map(w => [h.x+h.c*u+h.n*w,h.z-h.n*u+h.c*w]));
}
function scene(enabled) {
  const source = get('14d_chalets').replace('/*__CHALETS_ENABLED__*/ false', String(enabled));
  const modules = vm.runInNewContext(terrain + '\n' + source + '\n({Course,Chalets})', {});
  modules.Course.setSeed(261111);
  return modules;
}

test('the buildings from both scans are embedded and used on both banks', () => {
  const b = fs.readFileSync(require.resolve('../data/chalets/christmas-village.glb'));
  assert.equal(b.readUInt32LE(0), 0x46546c67);
  assert.equal(b.readUInt32LE(4), 2);
  assert.equal(b.readUInt32LE(8), b.length);
  const size = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20,20+size).toString());
  assert.equal(json.meshes.length,7);
  assert.ok(json.images.every(image => Number.isInteger(image.bufferView)));
  assert.ok(json.materials.every(mat => Number.isInteger(mat.emissiveTexture.index)));
  const byName = new Map(json.nodes.map(node => [node.name,node]));
  const houses = scene(true).Chalets.layout();
  assert.deepEqual(new Set(houses.map(h => h.model)),new Set(byName.keys()));
  for (const side of [-1,1]) {
    assert.deepEqual(new Set(houses.filter(h => h.side===side).map(h => byName.get(h.model).extras.source)),new Set([0,1]));
  }
  for (const h of houses) {
    const mesh = json.meshes[byName.get(h.model).mesh];
    const {min,max} = json.accessors[mesh.primitives[0].attributes.POSITION];
    assert.ok(h.rx >= Math.max(-min[0],max[0])*h.sx);
    assert.ok(h.rz >= Math.max(-min[2],max[2])*h.sx);
    assert.ok(h.height >= max[1]*h.sy);
  }
});

test('both banks have varied chalets with clear space between roofs and the piste', () => {
  const {Course,Chalets}=scene(true), hs=Chalets.layout();
  assert.ok(hs.filter(h=>h.side<0).length>=24);
  assert.ok(hs.filter(h=>h.side>0).length>=16);
  assert.equal(new Set(hs.map(h=>h.type)).size,3);
  // Even the lowest cottage roof should sit well above the 1.76 m skier.
  assert.ok(hs.every(h => h.height >= 2.6 * 1.76));
  assert.ok(hs.filter(h => h.model === 'red-lodge').every(h => h.height >= 4 * 1.76));
  for(const h of hs) {
    assert.ok(h.lo<=h.hi && h.y<=h.hi && h.y>=h.lo-.2);
    const {rx:xMax, rz:zMax} = h;
    for(const u of [-xMax,0,xMax]) for(const w of [-zMax,0,zMax]) {
      const x=h.x+h.c*u+h.n*w, z=h.z-h.n*u+h.c*w, c=Course.at(-z,{});
      assert.ok(Math.abs(x-c.cx)>c.hw+1,'roof clearance for chalet '+h.i);
    }
    assert.equal(Chalets.treeExcluded(h.x,h.z,2),true);
  }
});

test('both banks have closely spaced rows of houses and keep their street corridors clear', () => {
  const {Course,Chalets}=scene(true), houses=Chalets.layout();
  for (const [side,minFront,minBack,start,end] of [[-1,12,10,86,245],[1,9,7,125,235]]) {
    const bank = houses.filter(h => h.side === side).map(h => {
      const c=Course.at(h.s,{});
      return {s:h.s, setback:side*(h.x-c.cx)-c.hw};
    });
    const front=bank.filter(h=>h.setback<18).sort((a,b)=>a.s-b.s);
    assert.ok(front.length>=minFront);
    assert.ok(bank.filter(h=>h.setback>=32 && h.setback<=43).length>=minBack);
    assert.ok(front.slice(1).every((h,i)=>h.s-front[i].s<=24));
    for (let s=start;s<=end;s+=3) {
      const c=Course.at(s,{});
      const x=c.cx+side*(c.hw+25);
      assert.ok(Chalets.treeExcluded(x,-s,2));
      for (const h of houses) {
        const dx=x-h.x, dz=-s-h.z;
        assert.ok(Math.abs(dx*h.c-dz*h.n)>h.ox+3 || Math.abs(dx*h.n+dz*h.c)>h.oz+3);
      }
    }
  }

  const plots=houses.map(h=>[h,roofCorners(h)]);
  for(const [a,aa] of plots) for(const [b,bb] of plots) {
    if(a.i>=b.i) continue;
    const separate=[[a.c,-a.n],[a.n,a.c],[b.c,-b.n],[b.n,b.c]].some(([x,z])=>{
      const ap=aa.map(p=>p[0]*x+p[1]*z), bp=bb.map(p=>p[0]*x+p[1]*z);
      return Math.max(Math.min(...ap)-Math.max(...bp),Math.min(...bp)-Math.max(...ap))>1.5;
    });
    assert.ok(separate, `roof spacing between chalets ${a.i} and ${b.i}`);
  }
});

test('chalet lights stay on all day and reach their nighttime output during a storm', () => {
  const {Chalets}=scene(true);
  const daylight=Chalets.illumination(0), darkness=Chalets.illumination(1);
  const storm=Chalets.illumination(0,1), arrivingStorm=Chalets.illumination(0,.5);
  assert.equal(storm.dusk,daylight.dusk);
  for(const key of ['window','fixture','spill']) {
    assert.ok(daylight[key]>=.2 && darkness[key]>daylight[key]);
    assert.equal(storm[key],darkness[key]);
    assert.ok(arrivingStorm[key]>daylight[key] && arrivingStorm[key]<storm[key]);
    let prev=daylight[key];
    for(let i=1;i<=100;i++) {
      const n=Chalets.illumination(i/100)[key];
      assert.ok(n>=prev);
      prev=n;
    }
  }
});

test('the village leaves the central run and the other mountains unchanged', () => {
  const a=scene(false), b=scene(true);
  for(let s=40;s<=291;s+=5) {
    const c=b.Course.at(s,{});
    for(const u of [-.9,0,.9]) {
      const x=c.cx+u*c.hw;
      assert.equal(b.Course.height(x,-s,.5),a.Course.height(x,-s,.5));
      assert.equal(b.Chalets.treeExcluded(x,-s,3),false);
    }
  }
  b.Course.setSeed(222222);
  assert.equal(b.Chalets.layout().length,0);
  assert.equal(b.Chalets.treeExcluded(-45,-60,3),false);
  b.Course.setSeed(261111);
  assert.ok(b.Chalets.layout().length>0);
});
