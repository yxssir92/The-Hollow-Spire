import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,TowerLayout,hazardsAround,hazardAt,retractCount,restStopsAround,seeded} from '../game-core.mjs';
import {SkyFade,pathAngle,ANGLE,projectSurface,projectStep,stairStyleAt,treadGeometry,carpetGeometry,wallFeaturesAround,quietMoment,footstepEnvironment} from '../geometry.mjs';
import {Soundscape,footstepProfile,regionSoundProfile} from '../audio.mjs';

test('the sleeping sky fades for 0.7 seconds while movement and wake-up remain immediate',()=>{
  const sky=new SkyFade(),g=new Game({seed:12});g.phase='playing';g.position=g.segment=g.highest=102;g.idleAge=16;
  assert.equal(sky.update(g.time,g.benchRest.sky),1);
  g.dragBy(.1,4);assert.equal(g.benchRest.sleep,0);assert.equal(g.position,102.1);g.endDrag();
  g.tick(.1);assert.ok(sky.update(g.time,g.benchRest.sky)>.8);
  g.pause();g.tick(3);const value=sky.value;assert.equal(sky.update(g.time,0),value);
  g.resume();g.tick(.61);assert.equal(sky.update(g.time,0),0);assert.equal(g.position,102.1);
  sky.update(g.time+1,1);assert.equal(sky.update(g.time+1.01,0,true),0);
  sky.reset();assert.equal(sky.value,0);
});
test('changing helix pitch stays continuous and monotonic at every module boundary',()=>{
  assert.equal(pathAngle(50),50*ANGLE);
  for(const boundary of [160,256,352,448,544,10000]){
    const before=pathAngle(boundary-.001),at=pathAngle(boundary),after=pathAngle(boundary+.001);
    assert.ok(before<at&&after>at);assert.ok(Math.abs((at-before)-(after-at))<1e-7);
  }
  const speeds=[];for(let n=160;n<544;n+=.1)speeds.push((pathAngle(n+.001)-pathAngle(n))/.001);
  assert.ok(Math.min(...speeds)>.14);assert.ok(Math.max(...speeds)<.20);assert.ok(Math.max(...speeds)-Math.min(...speeds)>.03);
  assert.ok(Math.abs(pathAngle(352)-pathAngle(160)-192*ANGLE)<1e-9);
});
test('all projection radii share the new path and worn edges keep a full carpeted walking lane',()=>{
  const layout=new TowerLayout(42);let worn=0;
  for(let n=160;n<800;n++){
    const p=projectStep(n,n-3,400),wall=projectSurface(n,n,n-3,400,56);assert.equal(p.theta,wall.theta);assert.equal(p.front,wall.front);
    const style=stairStyleAt(n,layout),tread=treadGeometry(n,n,400,1,layout);
    assert.ok(style.outer>=82);if(style.broken)worn++;
    if(hazardsAround(n,3,3,layout).length)assert.equal(style.broken,false);
    const carpet=carpetGeometry(n,n,400,layout);
    if(carpet){const outer=tread.top[2];for(const edge of carpet.top)assert.ok(Math.hypot(edge.x-92,edge.z*79)<=style.outer+1e-8);assert.ok(Number.isFinite(outer.y));}
  }
  assert.ok(worn>10);
});
test('every family has one isolated first encounter with randomized order and location',()=>{
  const orders=new Set(),positions=new Set();
  for(let seed=0;seed<100;seed++){
    const layout=new TowerLayout(seed),intro=layout.introductions,early=hazardsAround(0,0,199,layout);
    orders.add(intro.map(h=>h.kind).join(','));positions.add(intro[0].n);
    assert.equal(new Set(intro.map(h=>h.kind)).size,7);assert.ok(['spear','crumble'].includes(intro[0].kind));assert.deepEqual(intro.slice(4).map(h=>h.kind).sort(),['bell','sleeper','watcher']);
    assert.ok(early.length>=9);
    for(const h of intro)assert.equal(hazardAt(h.n,layout),h.kind);
    for(let i=1;i<early.length;i++){const prev=early[i-1],end=prev.n+(prev.kind==='retract'?retractCount(prev.n,layout)-1:0);assert.ok(early[i].n-end>=7);}
    for(const stop of restStopsAround(0,0,1000))for(let n=stop-8;n<=stop+12;n++)assert.equal(hazardAt(n,layout),null);
  }
  assert.ok(orders.size>20);assert.ok(positions.size>=4);
});
test('an introductory hint arrives eight steps ahead once without auto-moving or changing trap collisions',()=>{
  const g=new Game({seed:42});g.reset();const {n}=g.layout.introductions[0];g.position=g.segment=g.highest=n-7.8;
  g.tick(.01);const hints=g.drainEvents().filter(e=>e.type==='notice');assert.equal(hints.length,1);assert.equal(hints[0].introduction,true);
  const position=g.position;g.tick(.1);assert.equal(g.position,position);assert.equal(g.drainEvents().filter(e=>e.type==='notice').length,0);
});
test('harmless window shadows and high dust are rare, bounded, static under pause and absent near hazards',()=>{
  const layout=new TowerLayout(42),features=wallFeaturesAround(0,0,1000,layout),kinds=new Set();
  for(const f of features){
    const duration=f.kind==='normal'?2.8:2,time=(56-seeded(f.n+901)*56)+duration*.5;
    const moment=quietMoment([f],f.n,time,layout);
    if(!moment)continue;
    kinds.add(moment.kind);assert.equal(moment.n,f.n);assert.ok(moment.amount>.99);assert.deepEqual(quietMoment([f],f.n,time,layout),moment);
    assert.equal(quietMoment([f],f.n,time+5,layout),null);assert.equal(quietMoment([f],f.n,time,layout,true),null);
    assert.equal(quietMoment([f],f.n,time,{hazardAt:()=> 'spear'}),null);
  }
  assert.deepEqual([...kinds].sort(),['dust','shadow']);
});
test('footstep acoustics distinguish open landings, arches and galleries with only finite effects',()=>{
  assert.equal(footstepEnvironment(102),'open');assert.equal(footstepEnvironment(4),'arch');
  const arch=footstepProfile('arch'),open=footstepProfile('open'),normal=footstepProfile('stone');
  assert.equal(arch.echoes.length,2);assert.equal(open.echoes.length,0);assert.ok(open.body<normal.body);assert.ok(open.noise<normal.noise);
  const tones=[],sources=[],node=()=>({connect(){}}),param=()=>({setValueAtTime(){},exponentialRampToValueAtTime(){}});
  const sound=new Soundscape();sound.context={currentTime:0,createBufferSource(){const source={...node(),start(){},stop(t){sources.push(t);}};return source;},createBiquadFilter(){return {...node(),frequency:{value:0}};},createGain(){return {...node(),gain:param()};}};
  sound.tone=(...args)=>tones.push(args);sound.knock(4,'arch');assert.equal(tones.length,4);assert.ok(tones.slice(1,3).every(t=>t[6]<=.12));assert.deepEqual(sources,[.07]);
  tones.length=0;sound.knock(4,'open');assert.equal(tones.length,2);
  assert.equal(footstepEnvironment(520),'ice');assert.equal(footstepEnvironment(5020),'void');
  assert.ok(footstepProfile('ice').cutoff>footstepProfile('stone').cutoff);
  assert.ok(footstepProfile('ice').glint>1000);
  assert.ok(footstepProfile('void').echoes.length===1&&footstepProfile('void').hollow>0);
  tones.length=0;sound.knock(520,'ice');assert.equal(tones.length,3);
});
test('all seven regions emit finite accents on the effects bus and soften during sleep',()=>{
  const stops=[],tones=[],node=()=>({connect(){}}),param=()=>({setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
  const sound=new Soundscape();sound.effectsBus={id:'fx'};sound.musicBus={id:'music'};sound.noise={};
  sound.context={currentTime:0,createBufferSource(){return {...node(),playbackRate:{value:1},start(){},stop(t){stops.push(t);}};},createBiquadFilter(){return {...node(),frequency:{value:0}};},createGain(){return {...node(),gain:param()};}};
  sound.tone=(...args)=>tones.push(args);
  const steps=[10,120,250,550,1050,2050,5050];
  const ids=steps.map(s=>regionSoundProfile(s).id);
  assert.deepEqual(ids,['damp','gallery','roots','ice','clouds','stars','void']);
  for(const s of steps){
    tones.length=0;stops.length=0;
    sound.regionAccent(s,2,0);
    if(regionSoundProfile(s).id==='clouds'){
      assert.equal(stops.length,1);assert.ok(stops[0]>0&&stops[0]<3);
    }else{
      assert.ok(tones.length>=1);
      assert.ok(tones.every(t=>t[7]===sound.effectsBus));
    }
  }
  tones.length=0;sound.regionAccent(250,2,0);const awake=tones[0][2];
  tones.length=0;sound.regionAccent(250,2,1);const asleep=tones[0][2];
  assert.ok(asleep<awake);
  tones.length=0;sound.setPaused(true);sound.regionAccent(250,2,0);assert.equal(tones.length,0);
});
