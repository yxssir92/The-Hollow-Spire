import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,TowerLayout,dailyTower,hazardAt,hazardsAround,retractGroupAt,retractCount,hazardState,restStopsAround,STEP_TIME} from '../game-core.mjs';
import {carpetGeometry,wallFeaturesAround,landingDetails,restLandingGeometry,skyClouds,constellationCount,visitorAppears} from '../geometry.mjs';
import {boyPose} from '../boy.mjs';
import {MELODY,BEAT_TIME,melodyAt,musicProfile,Soundscape} from '../audio.mjs';
const place=(g,n)=>{g.position=g.segment=g.highest=n;return g;};

test('each run gets a new layout while a seeded run remains identical in either query order',()=>{
  const g=new Game(),first=g.layout.seed;g.reset();assert.notEqual(g.layout.seed,first);
  const layout=new TowerLayout(123),a=hazardsAround(0,0,2000,layout);
  const reverse=Array.from({length:2001},(_,i)=>2000-i).map(n=>({n,kind:hazardAt(n,layout)})).filter(h=>h.kind).reverse();
  assert.deepEqual(a,reverse);assert.deepEqual(a,hazardsAround(0,0,2000,new TowerLayout(123)));
  assert.notDeepEqual(a,hazardsAround(0,0,2000,new TowerLayout(124)));
  const at=g.layout;g.pause();g.resume();assert.equal(g.layout,at);g.startPractice('ghost');assert.equal(g.layout,null);
});
test('random layouts have a safe opening, separated complete traps and clear rest approaches',()=>{
  const families=new Set(),firsts=new Set();
  for(let seed=0;seed<24;seed++){
    const layout=new TowerLayout(seed),hazards=hazardsAround(0,0,10000,layout);firsts.add(hazards[0].n);
    assert.ok(hazards[0].n>=10);let end=-1;
    for(const {n,kind} of hazards){
      assert.ok(n-end>=7,`${seed}: ${kind} at ${n} follows ${end}`);families.add(kind);
      end=n+(kind==='retract'?retractCount(n,layout)-1:0);
      for(let s=n;s<=end;s++)if(kind==='retract'){
        assert.equal(retractGroupAt(s,layout).n,n);assert.equal(carpetGeometry(s,n,400,layout),null);
      }
    }
    for(const r of restStopsAround(0,0,10000))for(let n=r-8;n<=r+12;n++){
      assert.equal(hazardAt(n,layout),null);assert.equal(retractGroupAt(n,layout),null);
    }
  }
  assert.ok(firsts.size>=4);assert.deepEqual([...families].sort(),['bell','crumble','ghost','retract','sleeper','spear','watcher']);
});
test('six random runs have a legal cautious tap route through 1000 steps',()=>{
  for(const seed of [1,7,42,137,999,4294967295]){
    const g=new Game({seed});g.reset();let frames=0;
    while(g.phase==='playing'&&g.highest<1000&&frames++<100000){
      if(!g.motion){
        const n=g.segment+1,kind=hazardAt(n,g.layout);let safe=!g.warningGhost;
        if(g.encounter?.kind==='bell'&&!g.encounter.clear)safe=false;
        if(g.encounter?.charge>.57)safe=false;
        if(kind==='spear')for(let t=.1;t<.6;t+=.02)if(hazardState(kind,n,g.time+t,g.layout).active)safe=false;
        if(kind==='retract')for(let t=.05;t<(retractCount(n,g.layout)+1)*STEP_TIME+.15;t+=.02)if(hazardState(kind,n,g.time+t,g.layout).active)safe=false;
        if(safe)g.requestStep(1);
      }
      g.tick(1/60);g.drainEvents();
    }
    assert.equal(g.phase,'playing',`seed ${seed}: ${g.death} at ${g.position}`);assert.equal(g.highest,1000);
  }
});
test('random hazards use the same real collisions, carpet and window mounting as their layout',()=>{
  const layout=new TowerLayout(42),hazards=hazardsAround(0,0,3000,layout);
  for(const kind of ['spear','ghost','watcher','retract','crumble']){
    const {n}=hazards.find(h=>h.kind===kind),g=new Game({seed:42});g.reset();place(g,n-5);
    if(kind==='spear'||kind==='retract'){
      place(g,n-2);
      for(let t=0;t<10;t+=.01)if(hazardState(kind,n,t,g.layout).active){g.time=t;break;}
      g.dragBy(3,20);assert.equal(g.death,kind);
    }else if(kind==='crumble'){
      place(g,n);g.tick(1.1);assert.equal(g.death,kind);
    }else{
      assert.ok(wallFeaturesAround(n,0,0,g.layout).some(f=>f.n===n&&f.kind===kind));
      g.dragBy(6,20);assert.equal(g.death,kind);
    }
  }
});
test('run-specific wall stories never reuse another layout clearance result',()=>{
  for(const seed of [1,2,900]){
    const layout=new TowerLayout(seed);
    for(let start=0;start<1000;start+=80)for(const f of wallFeaturesAround(start,0,80,layout)){
      if(['ghost','watcher','rest'].includes(f.kind))continue;
      for(let n=f.n-4;n<=f.n+4;n++){assert.equal(hazardAt(n,layout),null);assert.equal(retractGroupAt(n,layout),null);}
    }
  }
});
test('a safe bench seats after a short rest and reveals the sleeping sky only after ten seated seconds',()=>{
  const g=place(new Game({seed:9}),102);g.phase='playing';g.tick(1.9);assert.equal(g.benchRest.seat,0);
  g.tick(.8);assert.equal(g.benchRest.seat,1);assert.equal(g.benchRest.sleep,0);
  g.tick(9.8);assert.equal(g.benchRest.sleep,0);g.tick(.3);assert.ok(g.benchRest.sleep>0);assert.ok(g.benchRest.sky>0);
  g.tick(4);assert.equal(g.benchRest.sleep,1);assert.equal(g.benchRest.sky,1);assert.equal(g.position,102);
  const age=g.idleAge;g.pause();g.tick(10);assert.equal(g.idleAge,age);assert.equal(g.benchRest.sleep,1);
  g.resume();g.dragBy(.02,1);assert.equal(g.benchRest.seat,0);assert.equal(g.benchRest.sky,0);g.endDrag();assert.equal(g.position,102.02);
  g.tick(10);g.tick(6);g.requestStep(1);assert.equal(g.benchRest.seat,0);assert.equal(g.benchRest.sleep,0);
  const h=place(new Game({seed:9}),6);h.phase='playing';h.tick(10);h.tick(10);assert.equal(h.benchRest.seat,0);
});
test('seated feet fold below the bench, sleep closes both eyes and input restores the walking pose',()=>{
  const sit=boyPose({seat:1,sleep:1,time:40});assert.equal(sit.eye,'closed');assert.equal(sit.seatDrop,12);assert.ok(sit.headNod>0);
  for(const leg of [sit.near,sit.far])assert.equal(leg.foot.y+sit.seatDrop,0);
  assert.notDeepEqual(sit.near.foot,sit.far.foot);
  const moving=boyPose({seat:1,sleep:1,motion:{from:102,to:103,elapsed:.1,duration:.22}});assert.equal(moving.seatDrop,0);assert.equal(moving.sleep,0);assert.notEqual(moving.eye,'closed');
});
test('major landings have a broader view and remnants include occasional skeletons without blocking the path',()=>{
  for(const n of [1000,10000,100000])assert.equal(landingDetails(n).major,true);
  for(const n of [100,200,500,2000,5000])assert.equal(landingDetails(n).major,false);
  const a=restLandingGeometry(100,102,400),b=restLandingGeometry(1000,1002,400);
  assert.ok(b.opening[7][0]-b.opening[0][0]>a.opening[7][0]-a.opening[0][0]);
  const kinds=new Set();for(let seed=0;seed<100;seed++)kinds.add(landingDetails(100,new TowerLayout(seed)).remnant);
  assert.deepEqual([...kinds].sort(),[null,'lantern','scarf','skeleton'].sort());
});
test('music keeps its rests, pace and a bounded register at arbitrarily high tower positions',()=>{
  const tones=new Set();
  for(const step of [0,160,320,480,1000,10000,1e9,1e12])for(let i=0;i<MELODY.length;i++){
    const note=melodyAt(i*BEAT_TIME+.001,step),profile=musicProfile(step);
    if(MELODY[i]===null)assert.equal(note,null);else{assert.ok(note>=43&&note<=61);tones.add(note-MELODY[i]);}
    assert.ok(profile.cutoff>=600&&profile.cutoff<=1000);assert.equal(melodyAt((i+32)*BEAT_TIME+.001,step),note);
  }
  assert.equal(tones.size,3);
});
test('sleep clouds move in opposite directions, wrap within bounded space and freeze for reduced motion',()=>{
  const a=skyClouds(30),b=skyClouds(31);assert.ok(b[0].x>a[0].x);assert.ok(b[2].x<a[2].x);
  assert.deepEqual(skyClouds(1,240,true),skyClouds(999,240,true));
  for(const c of skyClouds(1e12))assert.ok(Number.isFinite(c.x)&&Math.abs(c.x)<500);
});

test('music modulates at phrase boundaries and reset starts the current region immediately',()=>{
  const sound=new Soundscape();sound.context={};sound.tone=()=>{};
  sound.ambient(0,0);assert.equal(sound.musicStep,0);
  sound.ambient(2*BEAT_TIME+.001,160);assert.equal(sound.musicStep,0);
  sound.ambient(32*BEAT_TIME+.001,160);assert.equal(sound.musicStep,160);
  sound.reset();sound.ambient(5*BEAT_TIME,320);assert.equal(sound.musicStep,320);
});

test('the mysterious visitor appears reliably at 200 and 500 once seated and emits one whisper event',()=>{
  assert.equal(visitorAppears(100),false);
  assert.equal(visitorAppears(200),true);
  assert.equal(visitorAppears(500),true);
  assert.ok(constellationCount(500)>constellationCount(100));
  const g=place(new Game({seed:42}),202);g.phase='playing';
  g.tick(3.5);assert.equal(g.drainEvents().some(e=>e.type==='visitor'),false);
  g.tick(1);const visits=g.drainEvents().filter(e=>e.type==='visitor');
  assert.equal(visits.length,1);assert.equal(visits[0].stop,200);
  g.tick(3);assert.equal(g.drainEvents().some(e=>e.type==='visitor'),false);
  // First wall story ("FIND ME") sits comfortably in the early tower before step 90.
  const firstStory=wallFeaturesAround(0,0,95,new TowerLayout(42)).find(f=>['mural','sconce','sealed'].includes(f.kind));
  assert.ok(firstStory&&firstStory.n>=28&&firstStory.n<=84);
});
test('normal runs vary in hazards, timings, architecture and decor while daily runs stay identical',()=>{
  const a=new TowerLayout(101),b=new TowerLayout(202);
  assert.notEqual(a.decorSeed,b.decorSeed);
  assert.notDeepEqual(hazardsAround(0,0,300,a),hazardsAround(0,0,300,b));
  assert.notDeepEqual(wallFeaturesAround(0,0,300,a),wallFeaturesAround(0,0,300,b));
  assert.notEqual(hazardState('spear',25,1.2,a).cycle,hazardState('spear',25,1.2,b).cycle);
  const specialOrders=new Set();
  for(let s=0;s<30;s++)specialOrders.add(new TowerLayout(s).introductions.slice(4).map(h=>h.kind).join(','));
  assert.ok(specialOrders.size>=4,'watcher, sleeper and bell order varies across runs');
  const d1=new TowerLayout(dailyTower(new Date('2026-12-28T09:00:00Z')).seed);
  const d2=new TowerLayout(dailyTower(new Date('2026-12-28T23:59:00Z')).seed);
  assert.equal(d1.decorSeed,d2.decorSeed);
  assert.deepEqual(hazardsAround(0,0,500,d1),hazardsAround(0,0,500,d2));
  assert.deepEqual(wallFeaturesAround(0,0,500,d1),wallFeaturesAround(0,0,500,d2));
  assert.equal(hazardState('spear',25,1.2,d1).cycle,hazardState('spear',25,1.2,d2).cycle);
});
