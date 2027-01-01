import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, SwipeGesture, FramePacer, AdPacer, FRAME_INTERVAL_60, FRAME_INTERVAL_30, frameInterval, shouldKeepRunning, DRAG_STEP_WIDTH, STEP_TIME, GHOST_STILL_TIME, BELL_INTERVAL, SPEAR_PERIOD, hazardAt, hazardState, hazardsAround, spearMotionEvents, trapSpeed, seeded, retractGroupAt, retractCount, RETRACT_PERIOD, stoneMotionEvents, deathDetails, SWIPE_SENSITIVITY, SKINS, normalizeFeats, isSkinUnlocked, skinRequirement, normalizeSkin, newlyUnlockedSkins, normalizeSettings, normalizeSavedRun, PRACTICE_LESSONS, runReflection, restStopsAround, restAreaAt, nearRestArea, pathElevation } from '../game-core.mjs';
import { projectStep, ANGLE, RISE, INNER_RADIUS, OUTER_RADIUS, treadGeometry, windowGeometry, spearGeometry, wallFeaturesAround, towerZone, torchWind, REST_RADIUS, restLandingGeometry, carpetGeometry } from '../geometry.mjs';
import { boyPose, CloakSway, idlePose, torchPose } from '../boy.mjs';
import { melodyAt, MELODY, BEAT_TIME, spearVolume, Soundscape } from '../audio.mjs';
const fresh=(n=0)=>{const g=new Game({seed:null});g.reset();g.position=g.segment=g.highest=n;return g;};
const step=(g,d=1)=>{g.requestStep(d);g.tick(STEP_TIME+.001);};

test('a few horizontal pixels move the boy immediately, without waiting for a tick',()=>{
  const input=new SwipeGesture(),g=fresh();input.begin(30,50,400);
  const first=input.update(34,50);assert.ok(first.swipe);g.dragBy(first.delta);
  assert.ok(Math.abs(g.position-4/(400*DRAG_STEP_WIDTH))<1e-10);
  assert.equal(g.motion,null);assert.equal(g.queued,0);assert.equal(g.directCamera,true);
});
test('swipe distance is continuous and independent of pointer-event frequency',()=>{
  const one=new SwipeGesture(),many=new SwipeGesture();one.begin(0,0,400);many.begin(0,0,400);
  const direct=one.update(175,0).delta;let sum=0;
  for(const x of [4,8,20,37,54,90,135,175])sum+=many.update(x,0).delta;
  assert.ok(Math.abs(direct-sum)<1e-10);
  assert.equal(many.end(175,0,{tap:true,duration:200}),null);
});
test('tiny jitter, vertical gestures and cancelled gestures do nothing',()=>{
  const s=new SwipeGesture();s.begin(0,0,400);assert.equal(s.end(1,1),null);
  s.begin(0,0,400);assert.equal(s.update(3,60),null);assert.equal(s.end(180,80),null);
  s.begin(0,0,400);s.cancel();assert.equal(s.end(200,0),null);
});
test('moderate sensitivity gives 40% of the original travel on every display width',()=>{
  const s=new SwipeGesture();s.begin(0,0,400);const a=s.update(42,0);
  s.begin(0,0,800);const b=s.update(84,0);assert.equal(a.delta,b.delta);assert.equal(a.delta,.4);
});
test('finger speed is reflected immediately instead of changing a queued animation duration',()=>{
  const fast=fresh(),slow=fresh();fast.dragBy(3);slow.dragBy(.5);
  assert.equal(fast.position,3);assert.equal(slow.position,.5);
  fast.tick(.1);slow.tick(.1);assert.equal(fast.position,3);assert.equal(slow.position,.5);
  slow.dragBy(2.5);assert.equal(slow.position,3);
  assert.deepEqual(fast.drainEvents().filter(e=>e.type==='step').map(e=>e.n),[1,2,3]);
});
test('a stationary finger never moves the boy; direction reversal has no residual momentum',()=>{
  const s=new SwipeGesture(),g=fresh(3);s.begin(0,0,400);
  g.dragBy(s.update(100,0).delta);const before=g.position;g.tick(.4);assert.equal(g.position,before);
  assert.equal(s.update(100,0),null);g.dragBy(s.update(96,0).delta);
  assert.ok(g.position<before);const reversed=g.position;g.tick(.4);assert.equal(g.position,reversed);
});
test('release stops on the exact fractional position with no finishing step or footfall',()=>{
  const g=fresh(3);g.dragBy(.43);g.endDrag();const at=g.position;g.drainEvents();
  assert.equal(g.moving,false);assert.equal(g.lift,0);assert.equal(g.motion,null);assert.equal(g.queued,0);
  g.tick(2);assert.equal(g.position,at);assert.equal(g.segment,3);
  assert.equal(g.drainEvents().filter(e=>e.type==='step').length,0);
});
test('cancellation and pause/resume cannot restart an interrupted drag',()=>{
  const g=fresh();g.dragBy(.6);g.endDrag();const at=g.position;g.tick(.4);assert.equal(g.position,at);
  g.dragBy(.2);const paused=g.position;g.pause();g.tick(2);g.resume();g.tick(1);
  assert.equal(g.position,paused);assert.equal(g.dragging,false);
});
test('a drag takes over from an animated tap at its current position',()=>{
  const g=fresh();g.requestStep(1);g.requestStep(1);g.tick(.05);const at=g.position;
  g.dragBy(.1);assert.ok(Math.abs(g.position-at-.1)<1e-10);g.endDrag();const stopped=g.position;
  g.tick(1);assert.equal(g.position,stopped);assert.equal(g.queued,0);
});
test('a tap after a partial drag reaches the next landing in either direction',()=>{
  const g=fresh(3);g.dragBy(.6);g.endDrag();g.requestStep(-1);g.tick(.23);assert.equal(g.position,3);
  g.dragBy(.4);g.endDrag();g.requestStep(1);g.tick(.23);assert.equal(g.position,4);
});
test('releasing a drag immediately begins standing still for a window ghost',()=>{
  const g=fresh(20);g.dragBy(.2);assert.ok(g.warningGhost);g.endDrag();g.tick(GHOST_STILL_TIME+.01);
  assert.equal(g.warningGhost,null);assert.equal(g.position,20.2);
});
test('a command animates one real segment and has only one queued successor',()=>{
  const g=fresh();assert.equal(g.requestStep(1),true);g.tick(STEP_TIME/2);
  assert.ok(g.position>0&&g.position<1);assert.equal(g.highest,0);
  assert.equal(g.requestStep(1),true);assert.equal(g.requestStep(1),false);
  g.tick(STEP_TIME*2);assert.equal(g.segment,2);assert.equal(g.position,2);assert.equal(g.motion,null);
});
test('retreat does not inflate progress and cannot move below the first stair',()=>{
  const g=fresh();assert.equal(g.requestStep(-1),false);step(g);step(g,-1);step(g);
  assert.equal(g.highest,1);assert.equal(g.segment,1);
});
test('a full helix turn returns to the same horizontal projection, one turn higher',()=>{
  const n=5,turn=2*Math.PI/ANGLE,a=projectStep(n,0,400),b=projectStep(n+turn,0,400);
  assert.ok(Math.abs(a.x-b.x)<1e-8);assert.ok(Math.abs(a.y-b.y-turn*RISE)<1e-8);
  assert.equal(a.front,true);assert.equal(projectStep(n+turn/2,0,400).front,false);
});
test('camera follows actual helix coordinates; the character does not simply slide sideways',()=>{
  const a=projectStep(0,0,400),b=projectStep(.5,0,400);
  assert.notEqual(a.x,b.x);assert.notEqual(a.y,b.y);assert.notEqual(a.z,b.z);
  const settled=projectStep(10,10,400);assert.equal(settled.x,a.x);assert.equal(settled.y,a.y);
});
test('all timed hazards have a warning and a long reachable safe interval at every tested height',()=>{
  for(const n of [12,38,66,120,540,2800])for(const kind of ['spear','retract']){
    let warned=false,longest=0,current=0;
    for(let t=0;t<8;t+=.01){const s=hazardState(kind,n,t);warned ||= s.warning;current=s.active?0:current+.01;longest=Math.max(longest,current);}
    assert.ok(warned);assert.ok(longest>STEP_TIME*3,`${kind} at ${n} has a safe traversal window`);
  }
});
test('spear collision follows the extension into the actual walking lane',()=>{
  let hitTime=0;for(let t=0;t<4;t+=.005)if(hazardState('spear',12,t).active){hitTime=t;break;}
  const g=fresh(12);g.time=hitTime;g.tick(.01);assert.equal(g.phase,'dying');assert.equal(g.death,'spear');
  const safe=fresh(11);safe.time=hitTime;safe.tick(.01);assert.equal(safe.phase,'playing');
});
test('standing still clears ghosts; continuing to walk into one causes a fright',()=>{
  const g=fresh(20);g.tick(.01);assert.equal(g.warningGhost.n,24);
  g.tick(GHOST_STILL_TIME+.01);assert.equal(g.ghosts.get(24).state,'cleared');
  for(let i=0;i<5;i++)step(g);assert.equal(g.phase,'playing');
  const h=fresh(20);for(let i=0;i<5&&h.phase==='playing';i++)step(h);
  assert.equal(h.death,'ghost');
});
test('a pause freezes hazards and does not pacify a ghost',()=>{
  const g=fresh(20);g.tick(.1);const before=g.time,still=g.warningGhost.still;
  g.pause();g.tick(3);assert.equal(g.time,before);assert.equal(g.warningGhost.still,still);
  assert.equal(g.requestStep(1),false);g.resume();g.tick(.9);assert.equal(g.warningGhost,null);
});
test('crumbling steps allow a reaction, collapse if occupied and reform after retreat',()=>{
  const g=fresh(51);step(g);assert.equal(g.phase,'playing');assert.ok(g.crumbling.has(52));
  step(g,-1);g.tick(4.3);assert.equal(g.phase,'playing');assert.equal(g.crumbling.has(52),false);
  step(g);g.tick(1.05);assert.equal(g.death,'crumble');
});
test('death animation leads to an ended run; restart clears all transient state',()=>{
  const g=fresh();g.die('retract',38);assert.equal(g.phase,'dying');assert.equal(g.requestStep(1),false);
  g.tick(.7);assert.equal(g.phase,'dead');g.reset();assert.equal(g.phase,'playing');assert.equal(g.highest,0);assert.equal(g.death,null);assert.equal(g.queued,0);
});
test('procedural modules keep hazards separated and retain all families',()=>{
  const types=new Set();let last=-100;
  for(let n=0;n<5000;n++){const kind=hazardAt(n);if(kind){assert.ok(n-last>=8);last=n;types.add(kind);}}
  assert.deepEqual([...types].sort(),['crumble','ghost','retract','spear','watcher']);
  assert.equal(hazardsAround(0).some(h=>h.n<12),false);
});
test('a legal cautious input sequence passes every hazard family over 1000 stairs',()=>{
  const g=fresh();let iterations=0;const milestones=[];
  while(g.highest<1000&&g.phase==='playing'&&iterations++<180000){
    if(!g.motion){
      const n=g.segment+1,kind=hazardAt(n);
      let safe=!g.warningGhost;
      if(kind==='spear')for(let t=.1;t<.6;t+=.01)if(hazardState(kind,n,g.time+t).active)safe=false;
      if(kind==='retract')for(let t=.05;t<(retractCount(n)+1)*STEP_TIME+.15;t+=.01)if(hazardState(kind,n,g.time+t).active)safe=false;
      if(safe)g.requestStep(1);
    }
    g.tick(1/60);
    milestones.push(...g.drainEvents().filter(e=>e.type==='milestone').map(e=>e.n));
  }
  assert.equal(g.death,null,`failed at ${g.position} to ${g.death}`);assert.equal(g.highest,1000);
  assert.ok(g.ghosts.size<8);assert.ok(g.crumbling.size<8);assert.ok(g.announced.size<230);
  assert.deepEqual(milestones,Array.from({length:10},(_,i)=>(i+1)*100));
});
test('a queued retreat is preserved when further gestures exceed the queue limit',()=>{
  const g=fresh(3);g.requestStep(1);g.tick(.1);
  assert.equal(g.requestStep(-1),true);assert.equal(g.requestStep(1),false);
  g.tick(.5);assert.equal(g.segment,3);assert.equal(g.highest,4);assert.equal(g.queued,0);
});

test('tread tops are horizontal world planes, with a full-height vertical riser',()=>{
  for(const n of [0,7,15,38]){
    const {top,riser}=treadGeometry(n,8,400);
    const heights=top.map((p,i)=>p.y-p.z*(i<2?INNER_RADIUS:OUTER_RADIUS)*.18);
    assert.ok(Math.max(...heights)-Math.min(...heights)<1e-8,'tread must not slope with its angle');
    assert.equal(riser[0].x,riser[3].x);assert.ok(Math.abs(riser[3].y-riser[0].y-RISE)<1e-8);
    assert.equal(riser[1].x,riser[2].x);assert.ok(Math.abs(riser[2].y-riser[1].y-RISE)<1e-8);
  }
});
test('windows sit above their landing, regardless of rotation or height',()=>{
  for(const n of [0,24,96,240])for(const camera of [n-4,n,n+4]){
    const w=windowGeometry(n,camera,400,'ghost');
    assert.ok(w.y-w.sill>=16.9);assert.ok(w.top<w.sill-30);
  }
});
test('all four spear roots stay fixed as the shafts extend and retract',()=>{
  const closed=spearGeometry(12,0,12,400),open=spearGeometry(12,1,12,400),retracted=spearGeometry(12,0,12,400);
  assert.equal(open.length,4);
  for(let i=0;i<4;i++){
    assert.deepEqual(open[i].root,closed[i].root);assert.deepEqual(retracted[i],closed[i]);
    assert.equal(closed[i].tip.x,closed[i].root.x);assert.notEqual(open[i].tip.x,open[i].root.x);
    if(i)assert.ok(Math.abs(open[i-1].root.y-open[i].root.y-13)<1e-8);
  }
});
test('retracting treads keep fixed wall roots and elevation while shrinking into the tower',()=>{
  const open=treadGeometry(38,36,400,1),shut=treadGeometry(38,36,400,0);
  for(const extension of [0,.2,.6,1]){
    const moving=treadGeometry(38,36,400,extension);
    assert.deepEqual(moving.top.slice(0,2),open.top.slice(0,2));
    assert.ok(Math.abs(moving.riser[2].y-moving.riser[1].y-RISE)<1e-8);
  }
  assert.deepEqual(shut.top[0],shut.top[3]);assert.deepEqual(shut.top[1],shut.top[2]);
});
test('retracting groups contain three to five consecutive steps and have safe neighbours',()=>{
  const sizes=new Set();
  for(let n=0;n<5000;n++)if(hazardAt(n)==='retract'){
    const count=retractCount(n);sizes.add(count);assert.ok(count>=3&&count<=5);
    for(let i=0;i<count;i++)assert.deepEqual(retractGroupAt(n+i),{n,count});
    assert.equal(retractGroupAt(n-1),null);assert.equal(retractGroupAt(n+count),null);
    for(let i=1;i<count+2;i++)assert.equal(hazardAt(n+i),null);
  }
  assert.deepEqual([...sizes].sort(),[3,4,5]);
});
test('every missing step in a group causes a fall, with safe landings on either side',()=>{
  const n=38,count=retractCount(n),time=(RETRACT_PERIOD-seeded(n)*RETRACT_PERIOD+4.8)/trapSpeed(n);
  for(let i=0;i<count;i++){
    const g=fresh(n+i);g.time=time;g.tick(.01);assert.equal(g.death,'retract');
  }
  for(const step of [n-1,n+count]){
    const g=fresh(step);g.time=time;g.tick(.01);assert.equal(g.phase,'playing');
  }
});
test('the warning precedes withdrawal and five slow steps can cross the fully extended phase',()=>{
  const n=2800,start=(RETRACT_PERIOD-seeded(n)*RETRACT_PERIOD)/trapSpeed(n);
  assert.ok(hazardState('retract',n,start+3.0/trapSpeed(n)).warning);
  for(let t=.01;t<=6*.3;t+=.01)assert.equal(hazardState('retract',n,start+t).active,false);
});
test('an instantaneous drag still collides with the first missing tread, without skipping it',()=>{
  const n=38,g=fresh(n-1);g.time=(RETRACT_PERIOD-seeded(n)*RETRACT_PERIOD+4.8)/trapSpeed(n);
  g.dragBy(6);assert.equal(g.death,'retract');assert.ok(g.highest<n);assert.equal(g.motion,null);
});
test('the boy lifts alternate feet while one foot remains planted',()=>{
  const a=boyPose({motion:{from:0,to:1,elapsed:.11}}),b=boyPose({motion:{from:1,to:2,elapsed:.11}});
  assert.ok(a.leftLift>0);assert.equal(a.rightLift,0);assert.equal(b.leftLift,0);assert.ok(b.rightLift>0);
  assert.equal(boyPose().leftLift,0);assert.equal(boyPose().rightLift,0);
});
test('the chiptune has rests and repeats the same phrase after a complete loop',()=>{
  assert.ok(MELODY.includes(null));assert.ok(new Set(MELODY).size>5);
  for(let beat=0;beat<MELODY.length;beat++){
    const time=(beat+.1)*BEAT_TIME;
    assert.equal(melodyAt(time),melodyAt(time+MELODY.length*BEAT_TIME));
  }
});

test('a short tap on each actual canvas half moves in the corresponding direction',()=>{
  const input=new SwipeGesture();
  input.begin(150,300,400,100);assert.equal(input.end(151,301,{tap:true,duration:100}).direction,-1);
  input.begin(450,300,400,100);assert.equal(input.end(449,300,{tap:true,duration:140}).direction,1);
  const g=fresh(3);g.requestStep(-1);g.tick(.23);assert.equal(g.segment,2);
});
test('a completed swipe never also counts as a tap on release',()=>{
  const input=new SwipeGesture();input.begin(100,200,400);
  assert.ok(input.update(230,201).delta>0);assert.equal(input.end(230,201,{tap:true,duration:180}),null);
});
test('vertical drags, long presses and cancelled gestures cannot become taps',()=>{
  const input=new SwipeGesture();input.begin(100,100,400);input.update(100,160);
  assert.equal(input.end(100,100,{tap:true,duration:200}),null);
  input.begin(100,100,400);assert.equal(input.end(100,100,{tap:true,duration:500}),null);
  input.begin(100,100,400);input.cancel();assert.equal(input.end(100,100,{tap:true,duration:100}),null);
});
test('a drag returning to its origin never also becomes a tap',()=>{
  const input=new SwipeGesture(),g=fresh(3);input.begin(200,100,400);
  g.dragBy(input.update(222,100).delta);g.dragBy(input.end(200,100,{tap:true,duration:180}).delta);g.endDrag();
  assert.ok(Math.abs(g.position-3)<1e-10);g.tick(.5);assert.ok(Math.abs(g.position-3)<1e-10);
});
test('direct movement cannot jump through an extended spear or a window ghost',()=>{
  const g=fresh(11);for(let t=0;t<4;t+=.01)if(hazardState('spear',12,t).active){g.time=t;break;}
  g.dragBy(5);assert.equal(g.death,'spear');assert.ok(g.position<12);
  const h=fresh(20);h.dragBy(8);assert.equal(h.death,'ghost');assert.ok(h.position<24);
});
test('partial drags count only reached stairs and cannot farm progress by reversing',()=>{
  const g=fresh(3);g.dragBy(.9);assert.equal(g.highest,3);g.dragBy(-.8);g.dragBy(.8);assert.equal(g.highest,3);
  g.dragBy(.2);assert.equal(g.highest,4);g.dragBy(-10);assert.equal(g.position,0);assert.equal(g.highest,4);
});
test('out and in sounds each occur once across a full spear cycle',()=>{
  const n=12,start=(SPEAR_PERIOD-seeded(n)*SPEAR_PERIOD)/trapSpeed(n),duration=SPEAR_PERIOD/trapSpeed(n);
  const events=spearMotionEvents(n,start,start+duration,10);
  assert.deepEqual(events.map(e=>e.type),['spear-out','spear-in']);assert.ok(events.every(e=>e.distance===2));
  let fine=[];for(let t=start;t<start+duration;t+=.01)fine.push(...spearMotionEvents(n,t,Math.min(t+.01,start+duration),10));
  assert.deepEqual(fine.map(e=>e.type),events.map(e=>e.type));
});
test('the simulation emits a nearby spear sound on motion, never again while paused',()=>{
  const g=fresh(10),n=12;
  g.time=(SPEAR_PERIOD-seeded(n)*SPEAR_PERIOD+.9)/trapSpeed(n);g.tick(.12);
  assert.equal(g.drainEvents().filter(e=>e.type==='spear-out').length,1);
  g.pause();g.tick(3);assert.equal(g.drainEvents().filter(e=>e.type.startsWith('spear-')).length,0);
});
test('spear motion becomes quieter with distance and is silent beyond earshot',()=>{
  assert.ok(spearVolume(1)>spearVolume(5));assert.ok(spearVolume(5)>spearVolume(9));assert.equal(spearVolume(11),0);
  const sound=new Soundscape(),calls=[];sound.tone=(...args)=>calls.push(args);
  sound.event({type:'spear-out',distance:1});const near=calls[0][2];calls.length=0;
  sound.event({type:'spear-out',distance:8});assert.ok(calls[0][2]<near);calls.length=0;
  sound.event({type:'spear-in',distance:11});assert.equal(calls.length,0);
});
test('audio has no continuous noise; footsteps and moving stone stop their finite sources',t=>{
  const oldWindow=globalThis.window,sources=[];
  const parameter=()=>({value:0,setValueAtTime(){},setTargetAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
  class Context{
    constructor(){this.sampleRate=32;this.currentTime=0;this.destination={};}
    createGain(){return {gain:parameter(),connect(){}};}
    createBuffer(){return {getChannelData:()=>new Float32Array(32)};}
    createBufferSource(){const s={connect(){},start(){s.started=true;},stop(at){s.stoppedAt=at;},loop:false};sources.push(s);return s;}
    createBiquadFilter(){return {frequency:parameter(),connect(){}};}
    createOscillator(){return {frequency:parameter(),connect(){},start(){},stop(){}};}
    resume(){return Promise.resolve();}
  }
  globalThis.window={AudioContext:Context};t.after(()=>{if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;});
  const sound=new Soundscape();sound.unlock();assert.ok(sound.context);assert.equal(sources.length,0);
  sound.knock(1);assert.equal(sources.length,1);assert.equal(sources[0].loop,false);assert.ok(sources[0].stoppedAt<=.1);
  sound.event({type:'stone-in',distance:1});sound.event({type:'stone-out',distance:3});
  assert.equal(sources.length,3);assert.ok(sources.slice(1).every(s=>!s.loop&&s.stoppedAt<=.7));
  sound.event({type:'stone-in',distance:12});assert.equal(sources.length,3);
  sound.setPaused(true);sound.event({type:'stone-out',distance:0});assert.equal(sources.length,3);
});

test('stone in/out events fire once at actual group motion, with distance to the closest step',()=>{
  const n=38,start=(RETRACT_PERIOD-seeded(n)*RETRACT_PERIOD)/trapSpeed(n),end=start+RETRACT_PERIOD/trapSpeed(n);
  const events=stoneMotionEvents(n,start,end,n+1);
  assert.deepEqual(events.map(e=>e.type),['stone-in','stone-out']);assert.ok(events.every(e=>e.distance===0));
  const fine=[];for(let t=start;t<end;t+=.01)fine.push(...stoneMotionEvents(n,t,Math.min(t+.01,end),n+1));
  assert.deepEqual(fine,events);
  const g=fresh(n-2);g.time=start+3.55/trapSpeed(n);g.tick(.12);
  assert.equal(g.drainEvents().filter(e=>e.type==='stone-in').length,1);
  g.pause();g.tick(2);assert.equal(g.drainEvents().length,0);
});
test('hood and coat react to wind and faster swipes, with static reduced-motion poses',()=>{
  assert.notEqual(boyPose({time:0}).hem,boyPose({time:.4}).hem);
  assert.ok(boyPose({speed:60}).hood>boyPose({speed:0}).hood);
  assert.equal(boyPose({time:0,reduced:true}).hood,boyPose({time:10,speed:60,reduced:true}).hood);
  const fast=boyPose({motion:{from:0,to:1,elapsed:.055,duration:.11}});
  const normal=boyPose({motion:{from:0,to:1,elapsed:.11,duration:.22}});assert.deepEqual(fast,normal);
});

test('the walking cycle has a planted foot and genuinely bent knees throughout a full stride',()=>{
  const poses=[];
  for(let i=0;i<16;i++){
    const p=boyPose({motion:{from:0,to:1,elapsed:.1},distance:i/8,speed:6});poses.push(p);
    assert.ok(p.near.foot.y===0||p.far.foot.y===0,'at least one supporting foot');
    for(const leg of [p.near,p.far])for(const point of [leg.hip,leg.knee,leg.ankle,leg.foot])assert.ok(Number.isFinite(point.x)&&Number.isFinite(point.y));
  }
  assert.ok(new Set(poses.map(p=>`${p.near.knee.x},${p.near.knee.y}`)).size>5);
  assert.ok(poses.some(p=>p.near.lift>8));assert.ok(poses.some(p=>p.far.lift>8));
});
test('gait follows actual travelled distance at any input speed and freezes when released',()=>{
  const fast=fresh(),slow=fresh();fast.dragBy(1,25);
  for(let i=0;i<4;i++){slow.dragBy(.25,3);slow.tick(.02);}
  assert.ok(Math.abs(fast.gaitDistance-slow.gaitDistance)<1e-8);
  const at=fast.gaitDistance;fast.endDrag();fast.tick(1);assert.equal(fast.gaitDistance,at);
  fast.dragBy(-.5,2);assert.ok(Math.abs(fast.gaitDistance-1.5)<1e-8);
  assert.equal(boyPose({motion:fast.visualMotion,distance:fast.gaitDistance}).phase,.75);
});
test('tap locomotion advances with the real step and pauses without cycling in place',()=>{
  const g=fresh();g.requestStep(1);g.tick(.08);assert.ok(g.gaitDistance>0&&g.gaitDistance<1);
  const at=g.gaitDistance;g.pause();g.tick(2);assert.equal(g.gaitDistance,at);
  g.resume();g.tick(.2);assert.ok(Math.abs(g.gaitDistance-1)<1e-8);g.tick(.5);assert.ok(Math.abs(g.gaitDistance-1)<1e-8);
});

test('three-quarter legs stay compact while both feet have separate resting positions',()=>{
  const idle=boyPose();
  assert.ok(Math.abs(idle.near.foot.x-idle.far.foot.x)>=7);
  for(let i=0;i<16;i++){
    const p=boyPose({motion:{from:0,to:1,elapsed:.1},distance:i/8,speed:12});
    assert.ok(Math.abs(p.near.hip.x-p.far.hip.x)<=5);
    assert.ok(Math.abs(p.near.foot.x-p.far.foot.x)<=16);
  }
});

test('milestones and records fire once across partial drags, retreat and reset',()=>{
  const g=new Game({seed:null});g.reset(99);g.position=g.segment=g.highest=99;g.ghosts.set(96,{state:'cleared',clearedAt:0});
  g.dragBy(.5);assert.equal(g.highest,99);assert.equal(g.drainEvents().some(e=>e.type==='milestone'||e.type==='record'),false);
  g.dragBy(1.5);g.endDrag();
  assert.deepEqual(g.drainEvents().filter(e=>e.type==='milestone'||e.type==='record').map(e=>[e.type,e.n]),[['milestone',100],['record',100]]);
  const recordAt=g.recordAt,milestoneAt=g.milestoneAt;
  g.dragBy(-2);g.dragBy(2);g.endDrag();
  assert.equal(g.drainEvents().some(e=>e.type==='milestone'||e.type==='record'),false);
  g.pause();g.tick(5);assert.equal(g.recordAt,recordAt);assert.equal(g.milestoneAt,milestoneAt);assert.equal(g.time,0);
  g.reset(101);assert.equal(g.recordAt,null);assert.equal(g.milestoneAt,null);assert.equal(g.bestScore,101);
  g.phase='dead';g.reach(100);assert.equal(g.highest,0);assert.equal(g.drainEvents().length,0);
});
test('a completed tap also celebrates a hundredth step and an exceeded best',()=>{
  const g=new Game({seed:null});g.reset(99);g.position=g.segment=g.highest=99;g.ghosts.set(96,{state:'cleared',clearedAt:0});
  step(g);const events=g.drainEvents();assert.equal(g.highest,100);
  assert.equal(events.filter(e=>e.type==='milestone').length,1);assert.equal(events.filter(e=>e.type==='record').length,1);
});
test('cloth follows fast travel and settles after release without continuing locomotion',()=>{
  const cloth=new CloakSway(),g=fresh();cloth.update(0);
  for(let i=1;i<=30;i++)cloth.update(i/60,18);
  assert.ok(cloth.offset>4);const held=cloth.offset;
  assert.equal(cloth.update(.5,0),held,'a frozen world clock also freezes the cloth');
  g.dragBy(.5,18);g.endDrag();const position=g.position,phase=boyPose({motion:g.visualMotion}).phase;
  let overshot=false;for(let i=31;i<=180;i++){if(cloth.update(i/60,0)<0)overshot=true;g.tick(1/60);}
  assert.equal(g.position,position);assert.equal(g.visualMotion,null);assert.equal(boyPose({motion:g.visualMotion}).phase,phase);
  assert.ok(overshot,'the cloak swings gently past its resting position');assert.ok(Math.abs(cloth.offset)<.01);
  assert.equal(cloth.update(4,30,true),0);assert.equal(cloth.update(0,0),0);
});
test('landmarks are deterministic, varied and separated from traps including entire retracting groups',()=>{
  const features=wallFeaturesAround(0,0,1500);assert.deepEqual(features,wallFeaturesAround(0,0,1500));
  assert.ok(features.some(f=>f.variant==='broken'));assert.ok(features.some(f=>f.variant==='ivy'));assert.ok(features.some(f=>f.variant==='grand'));
  for(const f of features){
    if(f.kind!=='normal'&&f.kind!=='arch')continue;
    const margin=f.kind==='arch'?6:5;
    for(let n=f.n-margin;n<=f.n+margin;n++){assert.equal(hazardAt(n),null);assert.equal(retractGroupAt(n),null);}
  }
});
test('the watcher keeps its own death cause and each cause has specific English advice',()=>{
  const g=fresh(82);g.dragBy(9);assert.equal(g.death,'watcher');
  const h=fresh(20);h.dragBy(8);assert.equal(h.death,'ghost');
  for(const kind of ['spear','ghost','watcher','retract','crumble']){
    const details=deathDetails(kind);assert.ok(details.title.length>10);assert.ok(details.advice.length>20);
    assert.notEqual(details.title,deathDetails(null).title);
  }
  assert.match(deathDetails('spear').title,/spears/);assert.match(deathDetails(g.death).title,/watcher/);
});
test('the hundred-step bell has a finite quiet harmonic tail',()=>{
  const sound=new Soundscape(),notes=[];sound.tone=(...args)=>notes.push(args);sound.event({type:'milestone',n:100});
  assert.equal(notes.length,3);assert.deepEqual(notes.map(n=>n[0]),[220,440,660]);
  assert.ok(notes.every(n=>n[1]<=1.7&&n[2]<=.17));
});

test('all sensitivity presets retain immediate travel, tap mapping and exact release',()=>{
  for(const [preset,multiplier] of Object.entries(SWIPE_SENSITIVITY)){
    const gesture=new SwipeGesture(preset);gesture.begin(20,50,400,0,0);
    const input=gesture.update(62,50,100);assert.ok(Math.abs(input.delta-.4*multiplier)<1e-10);
    const game=fresh();game.dragBy(input.delta,input.speed);game.endDrag();const position=game.position;
    game.tick(.5);assert.equal(game.position,position);assert.equal(game.visualMotion,null);
    gesture.begin(350,50,400);assert.deepEqual(gesture.end(350,50,{tap:true,duration:100}),{direction:1,swipe:false});
    gesture.begin(0,0,400);assert.equal(gesture.update(2,100),null);
  }
  const gesture=new SwipeGesture('fast');gesture.begin(0,0,400);gesture.setSensitivity('gentle');assert.equal(gesture.update(200,0),null);
  gesture.setSensitivity('unknown');assert.equal(gesture.sensitivity,'normal');
});
test('settings safely normalize missing, malformed and out-of-range preferences',()=>{
  const defaults={swipeSensitivity:'normal',musicVolume:1,effectsVolume:1};
  for(const value of [null,undefined,42,'bad',[],{swipeSensitivity:'toString',musicVolume:NaN,effectsVolume:Infinity}])assert.deepEqual(normalizeSettings(value),defaults);
  assert.deepEqual(normalizeSettings({swipeSensitivity:'gentle',musicVolume:-1,effectsVolume:2}),{swipeSensitivity:'gentle',musicVolume:0,effectsVolume:1});
  const preferences={swipeSensitivity:'fast',musicVolume:.35,effectsVolume:.8};assert.deepEqual(normalizeSettings(JSON.parse(JSON.stringify(preferences))),preferences);
});
test('music and effects have independent live gain buses, including finite noises and wind',t=>{
  const oldWindow=globalThis.window,oscillators=[],sources=[];
  const param=()=>({value:0,setValueAtTime(v){this.value=v;},setTargetAtTime(v){this.value=v;},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
  const node=()=>({outputs:[],connect(other){this.outputs.push(other);}});
  class Context{
    constructor(){this.sampleRate=32;this.currentTime=0;this.state='running';this.destination=node();}
    createGain(){return {...node(),gain:param()};}
    createBuffer(){return {getChannelData:()=>new Float32Array(32)};}
    createBufferSource(){const s={...node(),playbackRate:param(),start(){},stop(){}};sources.push(s);return s;}
    createBiquadFilter(){return {...node(),frequency:param()};}
    createOscillator(){const o={...node(),frequency:param(),start(){},stop(){}};oscillators.push(o);return o;}
    resume(){return Promise.resolve();}
  }
  globalThis.window={AudioContext:Context};t.after(()=>{if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;});
  const routesTo=(start,bus)=>start===bus||start.outputs.some(next=>routesTo(next,bus));
  const sound=new Soundscape();sound.setVolumes(0,.8);sound.unlock();
  assert.equal(sound.musicBus.gain.value,0);assert.equal(sound.effectsBus.gain.value,.8);
  sound.ambient(0);assert.ok(oscillators.length>0);assert.ok(oscillators.every(o=>routesTo(o,sound.musicBus)));
  const count=oscillators.length;sound.event({type:'warning',kind:'spear'});sound.knock(1);sound.stone({type:'stone-in',distance:1});
  assert.ok(oscillators.slice(count).every(o=>routesTo(o,sound.effectsBus)&&!routesTo(o,sound.musicBus)));
  assert.ok(sources.every(s=>routesTo(s,sound.effectsBus)));
  sound.setScene('outside');sound.outdoors(0);assert.ok(routesTo(sources.at(-1),sound.outsideBus));assert.ok(routesTo(sound.outsideBus,sound.effectsBus));
  sound.setVolumes(.35,0);assert.equal(sound.musicBus.gain.value,.35);assert.equal(sound.effectsBus.gain.value,0);
  sound.setPaused(true);assert.equal(sound.master.gain.value,0);sound.setPaused(false);assert.equal(sound.master.gain.value,.36);
  assert.equal(sound.musicBus.gain.value,.35);assert.equal(sound.effectsBus.gain.value,0);
  sound.toggle();assert.equal(sound.master.gain.value,0);sound.toggle();assert.equal(sound.musicBus.gain.value,.35);assert.equal(sound.effectsBus.gain.value,0);
});
test('rare wall stories remain deterministic across cache eviction and clear of all threats and architecture',()=>{
  const isStory=f=>['mural','sconce','sealed'].includes(f.kind);
  const original=wallFeaturesAround(0,0,1000).filter(isStory);
  const all=wallFeaturesAround(0,0,16000),stories=all.filter(isStory),bands=new Set();
  assert.deepEqual(wallFeaturesAround(0,0,1000).filter(isStory),original);
  assert.deepEqual([...new Set(stories.map(f=>f.kind))].sort(),['mural','sconce','sealed']);
  for(const story of stories){
    const band=Math.floor(story.n/96);assert.equal(bands.has(band),false);bands.add(band);
    for(let n=story.n-4;n<=story.n+4;n++){assert.equal(hazardAt(n),null);assert.equal(retractGroupAt(n),null);}
    for(const feature of wallFeaturesAround(story.n,5,5))if(feature.n!==story.n)assert.equal(isStory(feature),true,'no nearby window, arch or ghost');
  }
  assert.ok(stories.length>50);assert.ok(stories.length<=Math.ceil(16000/96));
});

test('all five isolated practice lessons have legal tap solutions without record rewards',()=>{
  const main=fresh(7);main.bestScore=175;main.pause();const saved=JSON.stringify(main);
  assert.equal(Object.keys(PRACTICE_LESSONS).length,5);
  for(const kind of Object.keys(PRACTICE_LESSONS)){
    const lesson=new Game({seed:null});assert.equal(lesson.startPractice(kind),true);
    assert.deepEqual(lesson.hazards(100,100),[{n:lesson.practice.n,kind}]);
    assert.equal(lesson.requestStep(-1),false);assert.equal(lesson.dragBy(-32),false);
    let attempts=0;const events=[];
    while(lesson.phase==='playing'&&attempts++<10000){
      if(!lesson.motion){
        const next=lesson.segment+1;let safe=!lesson.warningGhost;
        if(lesson.encounter?.kind==='bell'&&!lesson.encounter.clear)safe=false;
        if(lesson.encounter?.charge>.57)safe=false;
        if(kind==='spear'&&next===lesson.practice.n)for(let t=.05;t<.6;t+=.01)if(hazardState(kind,next,lesson.time+t).active)safe=false;
        if(kind==='retract'&&next===lesson.practice.n)for(let t=.05;t<(retractCount(next)+1)*STEP_TIME+.15;t+=.01)if(hazardState(kind,next,lesson.time+t).active)safe=false;
        if(safe)lesson.requestStep(1);
      }
      lesson.tick(1/60);events.push(...lesson.drainEvents());
    }
    assert.equal(lesson.phase,'complete',`${kind}: ${lesson.death} at ${lesson.position}`);
    assert.equal(lesson.position,lesson.practice.end);assert.equal(events.filter(e=>e.type==='practice-clear').length,1);
    assert.equal(events.some(e=>e.type==='record'||e.type==='milestone'),false);
    const end=lesson.position;lesson.tick(2);assert.equal(lesson.requestStep(1),false);assert.equal(lesson.dragBy(20),false);assert.equal(lesson.position,end);
    assert.equal(JSON.stringify(main),saved,'the original paused run remains untouched');
  }
});
test('practice failures use real collisions and retries reset the lesson completely',()=>{
  const g=new Game({seed:null});g.startPractice('spear');g.time=(SPEAR_PERIOD-seeded(12)*SPEAR_PERIOD+1.3)/trapSpeed(12);g.dragBy(12);
  assert.equal(g.death,'spear');assert.ok(g.position<12);g.tick(.7);assert.equal(g.phase,'dead');
  g.startPractice('spear');assert.equal(g.position,8);assert.equal(g.death,null);assert.equal(g.time,0);assert.equal(g.events.length,0);
  g.startPractice('ghost');g.dragBy(20);assert.equal(g.death,'ghost');assert.ok(g.position<24);
  g.startPractice('retract');g.time=(RETRACT_PERIOD-seeded(38)*RETRACT_PERIOD+4.8)/trapSpeed(38);g.dragBy(20);assert.equal(g.death,'retract');
  g.startPractice('sleeper');g.dragBy(9,30);assert.equal(g.death,'sleeper');
  g.startPractice('sleeper');assert.equal(g.position,57);assert.equal(g.death,null);assert.equal(g.encounter,null);
  g.startPractice('bell');g.tick(.05);g.tick(BELL_INTERVAL*2+.05);g.dragBy(.2,6);assert.equal(g.death,'bell');
  g.startPractice('bell');assert.equal(g.position,68);assert.equal(g.death,null);assert.equal(g.encounter,null);
  assert.equal(g.startPractice('unknown'),false);g.reset(175);assert.equal(g.practice,null);assert.equal(g.minPosition,0);assert.equal(g.maxPosition,Infinity);assert.equal(g.bestScore,175);
});
test('practice completion works for a direct drag and cannot inflate progress afterwards',()=>{
  const g=new Game({seed:null});g.startPractice('spear');g.time=(SPEAR_PERIOD-seeded(12)*SPEAR_PERIOD+.1)/trapSpeed(12);g.dragBy(32);
  assert.equal(g.position,15);assert.equal(g.phase,'complete');assert.equal(g.highest,15);
  assert.equal(g.drainEvents().filter(e=>e.type==='practice-clear').length,1);g.tick(20);assert.equal(g.drainEvents().length,0);
});
test('idle gestures never move feet, delay input or replace frightened expressions',()=>{
  const idle=boyPose();
  for(const [age,kind] of [[3.8,'coat'],[10.8,'glance'],[18.2,'warm']]){
    const p=boyPose({idleAge:age});assert.equal(p.rest.kind,kind);assert.ok(p.rest.amount>.9);
    assert.deepEqual(p.near,idle.near);assert.deepEqual(p.far,idle.far);
    assert.equal(idlePose(age,true).kind,'none');assert.equal(idlePose(age,false,'scared').kind,'none');assert.equal(idlePose(age,false,'shy',true).kind,'none');
  }
  const g=fresh();g.tick(4);assert.ok(g.idleAge>3);g.pause();const age=g.idleAge;g.tick(2);assert.equal(g.idleAge,age);g.resume();
  g.dragBy(.1,3);assert.equal(g.idleAge,0);assert.ok(g.position>0);g.endDrag();const position=g.position;g.tick(4);assert.equal(g.position,position);assert.ok(g.idleAge>3);
  g.requestStep(1);assert.equal(g.idleAge,0);assert.ok(g.motion);
});
test('tower zones progress in world space and wind responds to windows and shelter',()=>{
  assert.equal(towerZone(-10).id,'damp');for(const [start,id] of [[100,'gallery'],[200,'roots'],[500,'ice'],[1000,'clouds'],[2000,'stars'],[5000,'void']]){
    assert.notEqual(towerZone(start-.01).id,id);assert.equal(towerZone(start).id,id);
  }
  assert.equal(towerZone(1000000).id,'void');
  const open=[{n:32,kind:'normal',variant:'broken'}],sealed=[{n:32,kind:'sealed'}];
  assert.ok(torchWind(32,1,open)>torchWind(32,1,[]));assert.ok(torchWind(32,1,open)>torchWind(38,1,open));
  assert.ok(torchWind(32,1,sealed)<torchWind(32,1,[]));assert.ok(torchWind(320,0,[])>torchWind(0,0,[]));
  for(let t=0;t<30;t+=.1){const wind=torchWind(32,t,open);assert.ok(wind>=0&&wind<=1);assert.ok(torchPose(t,wind).bend>=0&&torchPose(t,wind).bend<=4);}
  assert.deepEqual(torchPose(0,1,true),torchPose(12,0,true));assert.ok(torchPose(1,1).bend>torchPose(1,0).bend);
});
test('ending reflections cover first attempts, close misses, tied scores and new bests',()=>{
  assert.match(runReflection(0,0),/one step/);assert.match(runReflection(12,0),/first mark/);
  assert.equal(runReflection(163,175),'Only 12 steps from your best.');assert.equal(runReflection(174,175),'Only 1 step from your best.');
  assert.match(runReflection(175,175),/matched your best/);assert.equal(runReflection(176,175),'1 step beyond your previous best.');
  assert.equal(runReflection(200,175),'25 steps beyond your previous best.');assert.equal(runReflection(10,175),'165 steps from your best.');
});

test('rest landings follow the 100, 200, 500 progression at every magnitude',()=>{
  assert.deepEqual(restStopsAround(0,0,100000),[100,200,500,1000,2000,5000,10000,20000,50000,100000]);
  assert.deepEqual(restStopsAround(300,0,0),[]);assert.deepEqual(restStopsAround(200,0,0),[200]);assert.deepEqual(restStopsAround(199.5,0,.5),[200]);
  assert.deepEqual(restStopsAround(1e12,0,0),[1e12]);assert.equal(restAreaAt(99.99),null);assert.deepEqual(restAreaAt(100),{n:100,from:100,to:104});
  assert.ok(restAreaAt(104));assert.equal(restAreaAt(104.01),null);assert.equal(nearRestArea(92,8),true);assert.equal(nearRestArea(91.9,8),false);
});
test('a rest landing is level and wider, with ordinary rises at both ends and solid outer faces',()=>{
  for(const stop of [100,200,500,1000,10000]){
    const base=pathElevation(stop);assert.equal(pathElevation(stop-1),base-1);assert.equal(pathElevation(stop+5),base+1);
    for(let s=stop;s<=stop+4;s+=.125)assert.equal(pathElevation(s),base);
    for(let n=stop;n<=stop+4;n++){
      const geometry=treadGeometry(n,stop,400);
      for(const p of geometry.top.slice(2))assert.ok(Math.abs(Math.hypot(p.x-92,(p.z*REST_RADIUS))-REST_RADIUS)<1e-8);
      assert.ok(Math.abs(geometry.outer[2].y-geometry.outer[1].y-RISE*.8)<1e-8);
      if(n>stop){assert.ok(Math.abs(geometry.riser[0].y-geometry.riser[3].y)<1e-8);assert.equal(carpetGeometry(n,stop,400).riser,null);}
    }
  }
  assert.equal(pathElevation(104),100);assert.equal(pathElevation(200),196);
});
test('all landing approaches and exits stay free of every hazard and whole moving stair groups',()=>{
  for(const stop of restStopsAround(0,0,100000)){
    for(let n=stop-8;n<=stop+12;n++){assert.equal(hazardAt(n),null,`${stop}: hazard at ${n}`);assert.equal(retractGroupAt(n),null,`${stop}: sliding group at ${n}`);}
    const g=fresh(stop+2);g.tick(10);g.tick(10);g.tick(10);assert.equal(g.phase,'playing');assert.equal(g.position,stop+2);assert.equal(g.resting,true);assert.equal(g.warningGhost,null);
    assert.equal(g.drainEvents().some(e=>['warning','death','notice'].includes(e.type)),false);
  }
});
test('entering a rest landing is immediate, announced once and never forces a pause or rewards backtracking',()=>{
  const g=fresh(99);g.dragBy(.5,4);assert.equal(g.resting,false);g.drainEvents();g.dragBy(.5,4);g.endDrag();assert.equal(g.position,100);assert.equal(g.highest,100);assert.equal(g.resting,true);assert.equal(g.phase,'playing');
  assert.deepEqual(g.drainEvents().filter(e=>e.type==='rest'),[{type:'rest',n:100}]);
  g.dragBy(-1);g.dragBy(1);g.endDrag();assert.equal(g.drainEvents().filter(e=>e.type==='rest').length,0);
  g.dragBy(4);g.endDrag();assert.equal(g.highest,104);assert.equal(pathElevation(g.position),100);g.requestStep(1);g.tick(STEP_TIME+.001);assert.equal(g.position,105);assert.equal(g.resting,false);
  const h=fresh(199);step(h);assert.equal(h.resting,true);assert.deepEqual(h.drainEvents().filter(e=>e.type==='rest'),[{type:'rest',n:200}]);
  const practice=new Game({seed:null});practice.startPractice('ghost');assert.equal(practice.resting,false);
});
test('the moon view and bench stay attached to one landing plane and disappear behind the core',()=>{
  for(const stop of [100,200,500,1000]){
    const geometry=restLandingGeometry(stop,stop+2,400);assert.equal(geometry.anchor.front,true);
    for(const [top,bottom] of geometry.bench.legs){assert.ok(Math.abs(top.y+7-bottom.y)<1e-8);assert.equal(top.x,bottom.x);}
    for(const p of geometry.bench.seat)assert.ok(Math.hypot(p.x-92,p.z*88)>82,'bench stays outside the walking runner');
    assert.ok(geometry.moon.y<geometry.anchor.y-60);assert.ok(geometry.opening.every(p=>p[1]<geometry.anchor.y-17));
    assert.equal(restLandingGeometry(stop,stop-20,400).anchor.front,false);
    const features=wallFeaturesAround(stop,7,11);assert.deepEqual(features,[{n:stop+2,kind:'rest',stop}]);
  }
});

test('run autosave round-trips seed, progress and cleared ghosts safely while expiring old daily saves',()=>{
  const g=new Game({seed:4242});g.reset(10);
  assert.equal(g.exportRun(),null,'step 0 is not saved');
  g.dragBy(4);g.endDrag();g.tick(.2);
  g.ghosts.set(25,{state:'cleared',still:GHOST_STILL_TIME,since:0,clearedAt:.1});
  g.visitedFigures.add(200);g.passedSpears.add(12);
  const snapshot=g.exportRun();
  assert.ok(snapshot&&snapshot.seed===4242&&snapshot.highest===4);
  const restored=new Game();
  assert.equal(restored.restoreRun(snapshot,10),true);
  assert.equal(restored.phase,'paused');
  assert.equal(restored.layout.seed,4242);
  assert.equal(restored.highest,4);
  assert.equal(restored.position,snapshot.position);
  assert.equal(restored.ghosts.get(25)?.state,'cleared');
  assert.equal(restored.visitedFigures.has(200),true);
  assert.equal(restored.passedSpears.has(12),true);
  // Daily saves expire cleanly on the next UTC day, and practice/malformed saves are ignored.
  const dailySnap=g.exportRun({day:'2026-12-28',seed:20261228});
  assert.ok(normalizeSavedRun(dailySnap,'2026-12-28'));
  assert.equal(normalizeSavedRun(dailySnap,'2026-12-29'),null);
  assert.equal(normalizeSavedRun({v:1,seed:-1,position:5,highest:5,time:1}),null);
  g.startPractice('spear');assert.equal(g.exportRun(),null);
});

test('frame pacer caps 120Hz to steady 60fps, throttles title to 30fps and stops loop when idle',()=>{
  const pacer=new FramePacer();
  // 120Hz ProMotion cadence (8.33ms): renders every second frame (~60fps) with accurate dt.
  let renders=0;
  for(let i=0;i<12;i++){
    const r=pacer.step(1000+i*(1000/120),FRAME_INTERVAL_60);
    if(r.render)renders++;
  }
  assert.equal(renders,6);
  // 60Hz display cadence (16.67ms): never drops frames despite slight jitter.
  pacer.reset();renders=0;
  for(let i=0;i<10;i++){
    const r=pacer.step(2000+i*16.4,FRAME_INTERVAL_60);
    if(r.render)renders++;
  }
  assert.equal(renders,10);
  // Title meadow runs at 30fps, gameplay at 60fps.
  assert.equal(frameInterval({inside:false,arrivalPhase:'title'}),FRAME_INTERVAL_30);
  assert.equal(frameInterval({inside:false,arrivalPhase:'outside'}),FRAME_INTERVAL_60);
  assert.equal(frameInterval({inside:true,arrivalPhase:'entered'}),FRAME_INTERVAL_60);
  // Loop stops cleanly when hidden, paused, finished dead/complete, or reduced-motion static title.
  assert.equal(shouldKeepRunning({hidden:true,inside:true,gamePhase:'playing'}),false);
  assert.equal(shouldKeepRunning({paused:true,inside:true,gamePhase:'playing'}),false);
  assert.equal(shouldKeepRunning({paused:true,inside:true,gamePhase:'playing',needsPaint:true}),true);
  assert.equal(shouldKeepRunning({inside:true,gamePhase:'dying',finished:false}),true);
  assert.equal(shouldKeepRunning({inside:true,gamePhase:'dead',finished:true}),false);
  assert.equal(shouldKeepRunning({inside:true,gamePhase:'complete',finished:true}),false);
  assert.equal(shouldKeepRunning({inside:false,arrivalPhase:'title',reducedMotion:true}),false);
  assert.equal(shouldKeepRunning({inside:false,arrivalPhase:'title',reducedMotion:false}),true);
  // Audio context suspends cleanly when backgrounded.
  const s=new Soundscape();let suspended=0;
  s.context={state:'running',suspend(){suspended++;return Promise.resolve();}};
  s.suspend();assert.equal(suspended,1);
});

test('skins unlock cleanly at personal-best milestones and special tower feats while falling back safely',()=>{
  assert.equal(SKINS.length,12);
  assert.deepEqual(SKINS.filter(s=>!s.feat).map(s=>s.unlock),[0,200,500,1000,2000,5000,10000]);
  assert.equal(isSkinUnlocked('traveller',0),true);
  assert.equal(isSkinUnlocked('pilgrim',199),false);
  assert.equal(isSkinUnlocked('pilgrim',200),true);
  assert.equal(normalizeSkin('knight',499),'traveller');
  assert.equal(normalizeSkin('knight',500),'knight');
  assert.equal(normalizeSkin('sovereign',9999),'traveller');
  assert.equal(normalizeSkin('sovereign',10000),'sovereign');
  assert.equal(normalizeSkin('unknown',5000),'traveller');
  assert.deepEqual(newlyUnlockedSkins(150,550).map(s=>s.id),['pilgrim','knight']);
  assert.deepEqual(newlyUnlockedSkins(550,550),[]);
  // Special tower feats unlock Wave-2 skins independently of step count.
  const f0=normalizeFeats({practiceLessons:['spear','ghost','bogus']});
  assert.deepEqual(f0.practiceLessons,['spear','ghost']);
  assert.equal(isSkinUnlocked('plague',0,f0),false);
  assert.equal(skinRequirement(SKINS.find(s=>s.id==='plague'),f0).short,'Practice 2/5');
  const fAll=normalizeFeats({...f0,practiceLessons:Object.keys(PRACTICE_LESSONS),daily:true,sleep:true,bell:true,visitor:true});
  for(const id of ['plague','jester','mothborn','bellkeeper','revenant']){
    assert.equal(isSkinUnlocked(id,0,f0),false);
    assert.equal(isSkinUnlocked(id,0,fAll),true);
    assert.equal(normalizeSkin(id,0,fAll),id);
  }
  assert.deepEqual(newlyUnlockedSkins(0,0,f0,normalizeFeats({sleep:true})).map(s=>s.id),['mothborn']);
});

test('ad pacer gates interstitials by run count, play time and adsRemoved, and revive works safely once per run',()=>{
  const ads=new AdPacer();
  // Short runs never trigger an interstitial even after 3 deaths.
  for(let i=0;i<3;i++)ads.recordRun(10);
  assert.equal(ads.shouldShow(),false);
  // Once cumulative play time reaches 45s across 3+ runs, interstitial is eligible unless ads are removed or in practice.
  ads.recordRun(20);
  assert.equal(ads.shouldShow(),true);
  assert.equal(ads.shouldShow({adsRemoved:true}),false);
  assert.equal(ads.shouldShow({practice:true}),false);
  ads.markShown();
  assert.equal(ads.shouldShow(),false);
  // Revive works once per real run (at step >= 5), places the player on a guaranteed safe step, and persists across autosave.
  const g=new Game({seed:777});g.reset(0);
  g.position=g.segment=g.highest=12;g.phase='dead';g.death='spear';
  assert.equal(g.canRevive(),true);
  assert.equal(g.revive(),true);
  assert.equal(g.phase,'playing');assert.equal(g.death,null);assert.equal(g.revived,true);
  assert.equal(hazardAt(g.position,g.layout),null);assert.equal(retractGroupAt(g.position,g.layout),null);
  const snap=g.exportRun();assert.equal(snap.revived,true);
  const restored=new Game();restored.restoreRun(snap,0);restored.phase='dead';
  assert.equal(restored.canRevive(),false,'revived state persists across autosave');
});
