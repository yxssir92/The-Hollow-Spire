import test from 'node:test';
import assert from 'node:assert/strict';
import {boyPose,deathPose} from '../boy.mjs';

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
