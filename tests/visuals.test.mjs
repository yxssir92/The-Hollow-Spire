import test from 'node:test';
import assert from 'node:assert/strict';
import {boyPose,deathPose,drawBoy,GaitBlend} from '../boy.mjs';
import {ScreenShake} from '../geometry.mjs';

test('breathing, blink and balance leave the planted foot in place',()=>{
  const base=boyPose(),edge=boyPose({edge:true,idleAge:.4,time:.8});
  assert.equal(boyPose({time:4.6}).eye,'closed');
  assert.equal(boyPose({time:4.6,reduced:true}).eye,'down');
  assert.notEqual(edge.bob,base.bob);
  assert.deepEqual(edge.near.foot,base.near.foot);
  assert.ok(edge.far.foot.y<base.far.foot.y);
  assert.ok(boyPose({emotion:'scared'}).pull>boyPose({emotion:'nervous'}).pull);
  assert.equal(boyPose({edge:true,idleAge:.4,reduced:true}).lean,0);
});
test('each defeat has its own motion and no displacement with reduced motion',()=>{
  const poses=new Set(),modes=new Set();
  for(const kind of ['spear','watcher','ghost','crumble','retract','bell','sleeper']){
    const pose=deathPose(kind,.32);
    poses.add(JSON.stringify(pose));modes.add(pose.legMode);
    assert.ok(Math.abs(pose.tilt)>0);
    assert.deepEqual(deathPose(kind,.32,true),{x:0,y:0});
    assert.deepEqual(deathPose(kind,.65),deathPose(kind,.67));
  }
  assert.equal(poses.size,7);
  assert.equal(modes.size,7);
  assert.equal(deathPose('crumble',.4).dropTorch,true);
  assert.equal(deathPose('bell',.4).cover,true);
  assert.ok(deathPose('sleeper',.6).flameScale<.3);
});
test('torch sparks appear on tap climbing speeds and stay off for reduced motion or flat shadows',()=>{
  const countRects=opts=>{
    const rects=[];
    const ctx={fillStyle:'',save(){},restore(){},translate(){},rotate(){},scale(){},fillRect(x,y,w,h){rects.push([x,y,w,h]);}};
    drawBoy(ctx,{x:100,y:200,time:1.2,flat:true,...opts});
    return rects;
  };
  const mockG=()=>{
    const rects=[];
    const tile={width:4,height:4,getContext(){return {fillStyle:'',fillRect(){}};}};
    const prev=globalThis.document;
    globalThis.document={createElement:()=>tile};
    const ctx={fillStyle:'',save(){},restore(){},translate(){},rotate(){},scale(){},createPattern:()=>'pat',fillRect(x,y,w,h){rects.push([x,y,w,h]);}};
    return {ctx,rects,done(){globalThis.document=prev;}};
  };
  const run=opts=>{
    const m=mockG();
    try{drawBoy(m.ctx,{x:100,y:200,time:1.2,...opts});return m.rects.filter(([x,y])=>y<-65&&x>-25);}
    finally{m.done();}
  };
  assert.ok(run({motion:{from:0,to:1,elapsed:.1,duration:.22},speed:4.54}).length>=3);
  assert.equal(run({motion:{from:0,to:1,elapsed:.1,duration:.22},speed:4.54,reduced:true}).length,0);
  assert.equal(countRects({motion:{from:0,to:1,elapsed:.1,duration:.22},speed:9}).filter(([x,y])=>y<-65&&x>-25).length,0);
});
test('micro screen shake decays cleanly, freezes on pause and stays zero under reduced motion',()=>{
  const shake=new ScreenShake();
  assert.deepEqual(shake.sample(1),{x:0,y:0});
  shake.trigger(2.4,.24);
  const hit=shake.sample(1.03);
  assert.ok(Math.abs(hit.x)>0||Math.abs(hit.y)>0);
  assert.ok(Math.abs(hit.x)<=3&&Math.abs(hit.y)<=3);
  // Same timestamp (paused world clock) produces zero elapsed progress.
  assert.deepEqual(shake.sample(1.03),hit);
  // Reduced motion always returns zero offset.
  assert.deepEqual(shake.sample(1.06,true),{x:0,y:0});
  // After full duration across normal frames, shake settles completely to zero.
  for(let t=1.12;t<=1.42;t+=.06)shake.sample(t);
  assert.deepEqual(shake.sample(1.45),{x:0,y:0});
});
test('climbing, retreating, arm swing and gait settle behave cleanly across directions',()=>{
  const fwd=boyPose({motion:{from:1,to:2,elapsed:.11,duration:.22},distance:1.5,speed:6,climbing:true});
  const back=boyPose({motion:{from:2,to:1,elapsed:.11,duration:.22},distance:1.5,speed:6,climbing:true});
  assert.equal(fwd.dir,1);assert.equal(back.dir,-1);
  assert.ok(fwd.lean<back.lean,'climbing leans forward while retreating stays upright');
  assert.ok(fwd.torsoTilt<0&&back.torsoTilt>0);
  // Trailing arm swings cleanly across a full stride and raises on edges.
  const armXs=new Set();
  for(let i=0;i<16;i++)armXs.add(boyPose({motion:{from:0,to:1,elapsed:.1},distance:i/8,speed:8}).backArm.hand.x);
  assert.ok(armXs.size>=4);
  assert.ok(boyPose({edge:true,idleAge:.4}).backArm.hand.y<boyPose().backArm.hand.y);
  // GaitBlend eases smoothly from walking to standing, freezes on pause, and snaps on reduced motion.
  const blend=new GaitBlend();
  const moveOpts={time:1,motion:{from:0,to:1,elapsed:.11,duration:.22},distance:.5,speed:8};
  const moving=blend.smooth(boyPose(moveOpts),moveOpts);
  const stopOpts={time:1.03,motion:null,distance:.5,speed:0};
  const mid=blend.smooth(boyPose(stopOpts),stopOpts);
  const idle=boyPose({time:1.3,motion:null,distance:.5,speed:0});
  assert.notDeepEqual(mid.far.foot,idle.far.foot);
  assert.deepEqual(blend.smooth(boyPose(stopOpts),stopOpts).far.foot,mid.far.foot,'frozen time freezes blend');
  const settled=blend.smooth(idle,{time:1.3,motion:null,distance:.5,speed:0});
  assert.deepEqual(settled.far.foot,idle.far.foot);
  assert.deepEqual(blend.smooth(idle,{time:1.35,motion:null,reduced:true}).far.foot,idle.far.foot);
});
test('all twelve skins render cleanly in both live and flat shadow modes without errors',()=>{
  const prev=globalThis.document;
  const tile={width:4,height:4,getContext(){return {fillStyle:'',fillRect(){}};}};
  globalThis.document={createElement:()=>tile};
  try{
    const counts=new Map();
    for(const skin of ['traveller','pilgrim','knight','mask','stargazer','shade','plague','jester','mothborn','bellkeeper','revenant','sovereign']){
      let rects=0;
      const ctx={fillStyle:'',save(){},restore(){},translate(){},rotate(){},scale(){},createPattern:()=>'pat',fillRect(){rects++;}};
      drawBoy(ctx,{x:100,y:200,skin,motion:{from:0,to:1,elapsed:.11,duration:.22},distance:.5,speed:8,time:1.2});
      drawBoy(ctx,{x:100,y:200,skin,flat:true,time:1.2});
      assert.ok(rects>60,`skin ${skin} drew ${rects} rects`);
      counts.set(skin,rects);
    }
    assert.ok(new Set(counts.values()).size>=8,'skins have distinct geometry');
  }finally{globalThis.document=prev;}
});
test('rising from the rest bench smoothly unbends knees and opens eyes immediately',()=>{
  const midRise=boyPose({motion:{from:102,to:103,elapsed:.05,duration:.22},rise:.6,time:20});
  const standing=boyPose({motion:{from:102,to:103,elapsed:.05,duration:.22},rise:0,time:20});
  assert.ok(midRise.seatDrop>0&&midRise.seatDrop<12);
  assert.equal(midRise.sleep,0);
  assert.notEqual(midRise.eye,'closed');
  assert.notDeepEqual(midRise.near.foot,standing.near.foot);
  assert.equal(boyPose({motion:{from:102,to:103,elapsed:.05,duration:.22},rise:.6,reduced:true}).seatDrop,0);
});
