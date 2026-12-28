import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Game,BELL_INTERVAL,deathDetails,hazardsAround,pathElevation} from '../game-core.mjs';
import {masonryZone,regionMix,towerZone} from '../geometry.mjs';
import {Soundscape} from '../audio.mjs';
function approach(kind){
  const game=new Game({seed:42});game.reset();
  const {n}=hazardsAround(120,0,80,game.layout).find(h=>h.kind===kind);
  game.position=game.segment=game.highest=n-6;
  game.tick(.01);return game;
}
test('regional changes follow logical steps and the flattened masonry',()=>{
  let last=0;
  for(const n of [100,200,500,1000,2000,5000]){
    const a=towerZone(last),b=towerZone(n);
    assert.equal(masonryZone(pathElevation(n)),b);
    assert.equal(masonryZone(pathElevation(n)-.01),a);
    for(let i=-6;i<=6;i++)assert.equal(regionMix(n+i,a.id)+regionMix(n+i,b.id),1);
    last=n;
  }
});
test('a rush wakes the sleeper, pausing closes the eye and allows passage',()=>{
  const fast=approach('sleeper');fast.dragBy(8,30);
  assert.equal(fast.death,'sleeper');assert.ok(fast.drainEvents().some(e=>e.type==='warning'));
  const slow=approach('sleeper');
  slow.dragBy(3,10);slow.endDrag();assert.ok(slow.encounter.charge>.5);
  slow.tick(.9);assert.equal(slow.encounter.charge,0);
  slow.dragBy(3);slow.endDrag();slow.tick(1);slow.dragBy(2);
  assert.equal(slow.phase,'playing');assert.equal(slow.encounter,null);
});
test('three distinct bell cues freeze on pause, then the crossing opens',()=>{
  const g=approach('bell');g.tick(BELL_INTERVAL);
  g.pause();g.tick(8);assert.equal(g.encounter.tolls,2);
  g.resume();g.tick(BELL_INTERVAL+.4);assert.ok(g.encounter.clear);
  const events=g.drainEvents().filter(e=>e.type==='toll');
  assert.deepEqual(events.map(e=>e.count),[1,2,3]);
  const audio=new Soundscape(),tones=[];audio.tone=f=>tones.push(f);
  events.forEach(e=>audio.event(e));assert.equal(tones.length,9);assert.ok(tones[6]<tones[0]);
  g.dragBy(8);assert.equal(g.death,null);assert.equal(g.encounter,null);
});
test('a rush stops at the bell until it opens, but motion at the final toll is fatal',()=>{
  const g=approach('bell'),n=g.encounter.n;
  g.dragBy(8,30);g.endDrag();
  assert.equal(g.position,n-1);assert.equal(g.phase,'playing');
  assert.equal(g.requestStep(1),false);
  g.tick(3);g.requestStep(1);g.tick(.3);assert.equal(g.position,n);
  const late=approach('bell');late.tick(BELL_INTERVAL*2);late.dragBy(.1,5);
  assert.equal(late.death,'bell');assert.match(deathDetails(late.death).advice,/third/);
  late.reset();assert.equal(late.encounter,null);
});

test('daily tower shares a UTC seed across timezones and changes the next day',async()=>{
  const {dailyTower,TowerLayout}=await import('../game-core.mjs');
  const a=dailyTower(new Date('2026-10-28T00:01:00Z'));
  const b=dailyTower(new Date('2026-10-27T20:01:00-04:00'));
  assert.deepEqual(a,b);
  assert.notEqual(a.seed,dailyTower(new Date('2026-10-29T00:00:00Z')).seed);
  assert.deepEqual(new TowerLayout(a.seed).introductions,new TowerLayout(b.seed).introductions);
});
