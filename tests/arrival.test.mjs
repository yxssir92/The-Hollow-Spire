import test from 'node:test';
import assert from 'node:assert/strict';
import { Arrival, APPROACH_LENGTH, APPROACH_SPEED } from '../arrival.mjs';
import { Game, hazardState, retractCount, seeded, trapSpeed, RETRACT_PERIOD } from '../game-core.mjs';
import { carpetGeometry } from '../geometry.mjs';
import { boyPose } from '../boy.mjs';
import { Soundscape } from '../audio.mjs';

test('the title remains still until one press begins the automatic approach',()=>{
  const a=new Arrival();a.tick(3);assert.equal(a.phase,'title');assert.equal(a.position,0);assert.equal(a.visualMotion,null);
  assert.deepEqual(a.drainEvents(),[]);assert.equal(a.begin(),true);assert.equal(a.begin(),false);
  a.tick(.5);assert.ok(Math.abs(a.position-APPROACH_SPEED*.5)<1e-8);assert.ok(a.visualMotion);
});
test('the boy walks all the way through the gate without further input',()=>{
  const a=new Arrival();a.begin();a.tick(APPROACH_LENGTH/APPROACH_SPEED+1.7);
  assert.equal(a.position,APPROACH_LENGTH);assert.equal(a.phase,'entered');
  const events=a.drainEvents();assert.equal(events.filter(e=>e.type==='field-step').length,6);
  assert.deepEqual(events.filter(e=>e.type!=='field-step').map(e=>e.type),['gate-enter','gate-close','entered']);
  a.tick(4);assert.deepEqual(a.drainEvents(),[]);
});
test('releasing the screen does not interrupt the automatic opening walk',()=>{
  const a=new Arrival();a.begin();a.tick(.4);const before=a.position;
  a.endDrag();a.tick(.4);assert.ok(a.position>before);assert.equal(a.movementSpeed,APPROACH_SPEED);
});
test('the gate closes once after the boy crosses the threshold',()=>{
  const a=new Arrival();a.begin();a.tick(APPROACH_LENGTH/APPROACH_SPEED+.01);assert.equal(a.phase,'gate');assert.equal(a.progress,1);
  assert.ok(a.visualMotion);a.drainEvents();a.tick(1.04);assert.equal(a.phase,'gate');assert.equal(a.drainEvents().length,0);
  a.tick(.1);assert.deepEqual(a.drainEvents().map(e=>e.type),['gate-close']);
  a.tick(.45);assert.equal(a.phase,'entered');assert.deepEqual(a.drainEvents().map(e=>e.type),['entered']);
});
test('pausing freezes the automatic walk and transition without replaying events',()=>{
  const a=new Arrival();a.begin();a.tick(.5);a.pause();const before=a.position;a.tick(4);assert.equal(a.position,before);
  a.resume();a.tick(APPROACH_LENGTH/APPROACH_SPEED);assert.equal(a.phase,'gate');a.drainEvents();const age=a.gateAge;
  a.pause();a.tick(4);assert.equal(a.gateAge,age);a.resume();a.tick(1.6);assert.equal(a.phase,'entered');
  assert.deepEqual(a.drainEvents().map(e=>e.type),['gate-close','entered']);
});
test('only retracting stairs lack carpet, with torn hems immediately before and after the group',()=>{
  const n=38,count=retractCount(n);
  for(let i=0;i<count;i++)assert.equal(carpetGeometry(n+i,36,400),null);
  const before=carpetGeometry(n-1,36,400),after=carpetGeometry(n+count,36,400),normal=carpetGeometry(n-2,36,400);
  assert.equal(before.endTorn,true);assert.equal(before.startTorn,false);assert.equal(after.startTorn,true);
  assert.equal(normal.startTorn,false);assert.equal(normal.endTorn,false);assert.equal(before.top.length,18);
  assert.equal(after.riser,null);assert.ok(normal.riser);
});
test('the boy remains frightened until the window ghost has been pacified',()=>{
  const g=new Game({seed:null});g.reset();g.position=g.segment=20;g.tick(.01);assert.equal(g.emotion,'scared');
  assert.equal(boyPose({emotion:g.emotion}).eye,'wide');g.tick(.5);assert.equal(g.emotion,'scared');
  g.tick(.4);assert.equal(g.emotion,'shy');assert.equal(boyPose({emotion:g.emotion}).mouth,'small');
});
test('passing a spear gives a brief sigh of relief once, without rewarding retreat/re-entry',()=>{
  const g=new Game({seed:null});g.reset();g.position=g.segment=11;
  for(let t=0;t<4;t+=.01)if(!hazardState('spear',12,t).active){g.time=t;break;}
  g.dragBy(2);g.endDrag();assert.equal(g.phase,'playing');assert.equal(g.emotion,'relieved');
  assert.equal(boyPose({emotion:g.emotion}).eye,'closed');assert.equal(g.drainEvents().filter(e=>e.type==='relief').length,1);
  g.tick(1.6);assert.equal(g.emotion,'shy');g.dragBy(.2);assert.equal(g.drainEvents().filter(e=>e.type==='relief').length,0);
});
test('stopping on bare withdrawn stairs is still fatal despite the new carpet',()=>{
  const n=38,g=new Game({seed:null});g.reset();g.position=g.segment=n-1;
  g.time=(RETRACT_PERIOD-seeded(n)*RETRACT_PERIOD+4.8)/trapSpeed(n);g.dragBy(5);assert.equal(g.death,'retract');
});
test('title wind starts immediately, has no owl and fades out before tower music',t=>{
  const oldWindow=globalThis.window,sources=[],oscillators=[];
  const param=()=>({value:0,setValueAtTime(v){this.value=v;},setTargetAtTime(v){this.value=v;},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
  class Context{
    constructor(){this.sampleRate=32;this.currentTime=0;this.destination={};}
    createGain(){return {gain:param(),connect(){}};}
    createBuffer(){return {getChannelData:()=>new Float32Array(32)};}
    createBufferSource(){const s={playbackRate:param(),loop:false,connect(){},start(){},stop(at){s.end=at;}};sources.push(s);return s;}
    createBiquadFilter(){return {frequency:param(),connect(){}};}
    createOscillator(){const o={frequency:param(),connect(){},start(at){o.startAt=at;},stop(at){o.end=at;}};oscillators.push(o);return o;}
    resume(){return Promise.resolve();}
  }
  globalThis.window={AudioContext:Context};t.after(()=>{if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;});
  const s=new Soundscape();s.setScene('outside');s.unlock();s.ambient(0);assert.equal(oscillators.length,0);assert.equal(s.lastBeat,-1);
  s.context.state='suspended';s.outdoors(0);s.outdoors(10);s.outdoors(20);assert.equal(sources.length,0);
  s.context.state='running';s.outdoors(20);assert.equal(sources.length,1);assert.ok(sources.every(s=>!s.loop&&s.end<=2.4));assert.equal(oscillators.length,0);
  s.outdoors(20.1);assert.equal(sources.length,1);s.setScene('tower');assert.equal(s.outsideBus.gain.value,0);
  const count=oscillators.length;s.ambient(0);assert.ok(oscillators.length>count);assert.equal(s.lastBeat,0);
  s.outdoors(20);assert.equal(sources.length,1);s.setPaused(true);s.event({type:'gate-close'});assert.equal(oscillators.length,count+2);
});
