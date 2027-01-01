import { STEP_TIME } from './game-core.mjs?v=04c1957ef44d';
const TAU=Math.PI*2;
// Decorative spring only: locomotion never waits for the fabric to settle.
export class CloakSway {
  constructor(){this.reset();}
  reset(){this.time=null;this.offset=0;this.velocity=0;}
  update(time,speed=0,reduced=false){
    if(this.time===null||time<this.time){this.reset();this.time=time;}
    let dt=Math.min(.1,Math.max(0,time-this.time));this.time=time;
    if(reduced){this.offset=this.velocity=0;return 0;}
    const target=Math.min(5,Math.abs(speed)/3);
    while(dt>1e-8){const h=Math.min(dt,1/120);dt-=h;this.velocity+=((target-this.offset)*100-this.velocity*12)*h;this.offset+=this.velocity*h;}
    return this.offset;
  }
}
function lerp(a,b,u){return a+(b-a)*u;}
function solveLeg(hip,foot){
  const ankle={x:foot.x+1,y:foot.y-3},dx=ankle.x-hip.x,dy=ankle.y-hip.y;
  const a=10.5,b=11,d=Math.max(.1,Math.min(a+b-.01,Math.hypot(dx,dy)));
  const along=(a*a-b*b+d*d)/(2*d),bend=Math.sqrt(Math.max(0,a*a-along*along)),length=Math.max(.1,Math.hypot(dx,dy));
  const knee={x:Math.round(hip.x+dx/length*along-dy/length*bend),y:Math.round(hip.y+dy/length*along+dx/length*bend)};
  return {hip,knee,ankle,foot};
}
// Decorative visual settle when stepping into or out of stillness.
// Never alters gameplay position, timing, or hitboxes.
export class GaitBlend {
  constructor(){this.reset();}
  reset(){this.time=null;this.last=null;this.from=null;this.active=false;this.age=1;}
  smooth(pose,{time=0,motion=null,reduced=false,seat=0,deathState=null}={}){
    if(reduced||seat>0||deathState){this.reset();return pose;}
    if(this.time===null||time<this.time){this.reset();this.time=time;this.active=!!motion;this.last=pose;return pose;}
    const dt=Math.min(.08,Math.max(0,time-this.time));this.time=time;
    const active=!!motion;
    if(active!==this.active){
      this.from=this.last;this.active=active;this.age=0;
    }
    const duration=active?.06:.11;
    if(this.from&&this.age<duration){
      this.age+=dt;
      const u=Math.min(1,this.age/duration),ease=1-(1-u)*(1-u);
      const blendLeg=(a,b)=>{
        const hip={x:Math.round(lerp(a.hip.x,b.hip.x,ease)),y:Math.round(lerp(a.hip.y,b.hip.y,ease))};
        const foot={x:Math.round(lerp(a.foot.x,b.foot.x,ease)),y:Math.round(lerp(a.foot.y,b.foot.y,ease))};
        return {...solveLeg(hip,foot),lift:Math.round(lerp(a.lift||0,b.lift||0,ease)),pitch:ease<.5?(a.pitch||0):(b.pitch||0)};
      };
      const blendPoint=(a,b)=>({x:Math.round(lerp(a.x,b.x,ease)),y:Math.round(lerp(a.y,b.y,ease))});
      const out={
        ...pose,
        near:blendLeg(this.from.near,pose.near),
        far:blendLeg(this.from.far,pose.far),
        bob:Math.round(lerp(this.from.bob,pose.bob,ease)),
        headBob:Math.round(lerp(this.from.headBob||0,pose.headBob||0,ease)),
        lean:Math.round(lerp(this.from.lean,pose.lean,ease)),
        arm:Math.round(lerp(this.from.arm,pose.arm,ease)),
        torsoTilt:lerp(this.from.torsoTilt||0,pose.torsoTilt||0,ease),
        backArm:{
          shoulder:blendPoint(this.from.backArm.shoulder,pose.backArm.shoulder),
          elbow:blendPoint(this.from.backArm.elbow,pose.backArm.elbow),
          hand:blendPoint(this.from.backArm.hand,pose.backArm.hand)
        }
      };
      this.last=out;
      if(u>=1)this.from=null;
      return out;
    }
    this.from=null;this.last=pose;return pose;
  }
}
export function idlePose(age=0,moving=false,emotion='shy',reduced=false){
  if(moving||reduced||emotion!=='shy'||age<3)return {kind:'none',amount:0};
  const t=(age-3)%22;
  for(const [kind,start,length] of [['coat',0,1.6],['glance',7,1.6],['warm',14,2.4]]){
    if(t>=start&&t<start+length)return {kind,amount:Math.sin((t-start)/length*Math.PI)};
  }
  return {kind:'none',amount:0};
}
export function torchPose(time=0,wind=0,reduced=false){
  return {frame:reduced?0:Math.floor(time*(7+Math.max(0,wind)*2))%3,bend:reduced?0:Math.round(Math.max(0,Math.min(1,wind))*4*(.8+.2*Math.sin(time*2)))};
}
export function boyPose({time=0,motion=null,distance,emotion='shy',speed=0,reduced=false,climbing=true,idleAge=0,edge=false,seat=0,sleep=0,rise=0}={}){
  const active=!!motion,t=motion?Math.max(0,Math.min(1,motion.elapsed/(motion.duration||STEP_TIME))):0;
  const dir=motion&&motion.to<motion.from?-1:1;
  const travelled=distance??(motion?Math.abs(motion.from)+(motion.to>=motion.from?1:-1)*t:0);
  const cycle=active?((travelled/2)%1+1)%1:0;
  // Thirty-two crisp pixel poses per two-step cycle, preserving exact quarter/sixteenth landings.
  const phase=active?Math.floor(cycle*32)/32:0,angle=phase*TAU;
  const effort=Math.min(1,Math.abs(speed)/12),wind=reduced?0:[0,1,1,0,-1,0][Math.floor(time*6)%6];
  const still=!active&&!reduced&&!seat;
  const balance=still&&edge?Math.max(0,Math.sin(idleAge*4)):0;
  // Down-beat at contact, upward drive through passing; softer breathing when still.
  const bob=active&&!reduced?Math.round((climbing?1.85:1.15)*Math.cos(angle*2-.25)):still?-Math.round(Math.sin(time*2)):0;
  const headBob=active&&!reduced?Math.round((climbing?1.2:.8)*Math.cos(angle*2-.95)):0;
  const reach=(climbing?4.6:5.1)+effort*1.1,height=(climbing?(dir>0?10.5:8.2):5.5)+effort*1.8;
  function leg(offset,hx){
    if(!active){
      const lift=offset?Math.round(balance*3):0;
      return {...solveLeg({x:hx,y:-20},{x:hx+(offset?-4+lift:3),y:(climbing&&offset?-7:0)-lift}),lift,pitch:lift>1?1:0};
    }
    const p=(phase+offset)%1,stance=p<.5,stanceU=p*2,s=(p-.5)*2;
    const span=offset?reach*.78:reach;
    // Smooth foot acceleration/deceleration and front-loaded knee drive on stairs.
    const stanceX=-span+2*span*(stanceU-.05*Math.sin(stanceU*TAU));
    const swingX=span-2*span*(.5-.5*Math.cos(s*Math.PI));
    const x=(stance?stanceX:swingX)*dir;
    const liftArc=climbing&&dir>0?Math.sin(Math.pow(s,.74)*Math.PI):Math.sin(s*Math.PI);
    const lift=stance?0:liftArc*height;
    const pitch=stance?(stanceU>.68?-dir:0):(s<.76?dir:0);
    return {...solveLeg({x:hx,y:-20+bob},{x:Math.round(hx+x),y:-Math.round(lift)}),lift:Math.round(lift),pitch};
  }
  const near=leg(0,2),far=leg(.5,-3);
  // Counter-swinging trailing arm for natural climbing and balance.
  const swing=active&&!reduced?Math.sin(angle)*dir:0;
  const armReach=active?(3.2+effort*2.6)*swing:edge?Math.round(balance*4):still?Math.sin(time*2)*.6:0;
  const armLift=active?Math.abs(swing)*(1.5+effort*2)+(climbing&&dir>0?1:0):edge?Math.round(balance*3):0;
  const backArm={
    shoulder:{x:5,y:-34},
    elbow:{x:Math.round(8+armReach*.55),y:Math.round(-27-armLift*.5)},
    hand:{x:Math.round(8+armReach*1.15),y:Math.round(-20-armLift)}
  };
  const lean=active?(dir>0?Math.round(-1-effort):Math.round(effort*.6)):Math.round(balance*2);
  const torsoTilt=reduced||!active?0:(dir>0?-(.028+.042*effort):.025+.02*effort);
  // Stabilize the torch hand slightly against body bob so the flame feels carried intentionally.
  const arm=active&&!reduced?Math.round(-bob*.45+Math.sin(angle-.5)*.85):0;
  const pose={near,far,backArm,rest:idlePose(idleAge,active,emotion,reduced),leftLift:far.lift,rightLift:near.lift,bob,headBob,phase,dir,
    lean,torsoTilt,
    pull:emotion==='scared'?5:emotion==='nervous'?3:0,arm,
    hood:reduced?1:Math.min(5,1+Math.floor(Math.abs(speed)/9))+wind,
    hem:wind+(active&&!reduced?Math.round(Math.sin(angle-.5)*2.4+effort*4.5*(dir>0?1:.35)):0),
    bag:active&&!reduced?Math.round(Math.sin(angle-.9)*1.9+effort*1.2*(dir>0?1:.2)):wind,
    scarfTail:reduced?0:Math.max(0,wind)+(active?Math.round(1+effort*2.5+Math.sin(angle-1.1)):0),
    crouch:emotion==='scared'?2:0,eye:emotion==='scared'?'wide':emotion==='relieved'?'closed':'down',
    mouth:emotion==='scared'?'open':emotion==='relieved'?'sigh':'small'};
  const seated=active?0:Math.max(0,Math.min(1,seat)),asleep=seated*Math.max(0,Math.min(1,sleep));
  const rising=!seated&&!reduced?Math.max(0,Math.min(1,rise)):0;
  const benchMix=seated||rising;
  if(!reduced&&emotion==='shy'&&time%4.7>4.56)pose.eye='closed';
  if(edge)pose.rest={kind:'none',amount:0};
  if(benchMix){
    const ease=seated?seated:rising*rising;
    const mix=(a,b)=>Math.round(a+(b-a)*ease);
    for(const [leg,dx] of [[near,0],[far,-6]])for(const [joint,target] of Object.entries({hip:{x:2+dx,y:-20},knee:{x:-8+dx,y:-17},ankle:{x:-10+dx,y:-14},foot:{x:-14+dx,y:-12}})){
      leg[joint]={x:mix(leg[joint].x,target.x),y:mix(leg[joint].y,target.y)};
    }
    if(seated){
      near.pitch=far.pitch=0;
      pose.backArm={shoulder:{x:5,y:-34},elbow:{x:6,y:-26},hand:{x:2,y:-20}};
      pose.rest={kind:'none',amount:0};pose.hem=Math.round(-3*seated);pose.lean=Math.round(-seated);pose.torsoTilt=0;pose.headBob=0;pose.crouch=0;
    }else{
      // Push-off stand-up transition: unbend knees, lean slightly forward, and press off the bench.
      const push=Math.sin(rising*Math.PI);
      pose.backArm={
        shoulder:{x:5,y:-34},
        elbow:{x:mix(pose.backArm.elbow.x,7),y:mix(pose.backArm.elbow.y,-26)},
        hand:{x:mix(pose.backArm.hand.x,3),y:mix(pose.backArm.hand.y,-18)}
      };
      pose.lean-=Math.round(push*2);
      pose.crouch+=Math.round(push*2);
      pose.hem=mix(pose.hem,-2);
    }
  }
  pose.seatDrop=Math.round(benchMix*12);pose.headNod=Math.round(asleep*(2+(reduced?0:Math.sin(time*.7)*.7)));
  pose.sleep=asleep;if(asleep>.35){pose.eye='closed';pose.mouth='small';}
  return pose;
}
function shape(g,p,color){
  g.fillStyle=color;
  for(let y=Math.ceil(Math.min(...p.map(v=>v[1])));y<=Math.max(...p.map(v=>v[1]));y++){
    const xs=[];for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a[1]<=y&&b[1]>y)||(b[1]<=y&&a[1]>y))xs.push(a[0]+(y-a[1])/(b[1]-a[1])*(b[0]-a[0]));}
    xs.sort((a,b)=>a-b);for(let i=0;i+1<xs.length;i+=2)g.fillRect(Math.ceil(xs[i]),y,Math.max(1,Math.floor(xs[i+1])-Math.ceil(xs[i])+1),1);
  }
}
function segment(g,a,b,width,color){
  const dx=b.x-a.x,dy=b.y-a.y,l=Math.max(.1,Math.hypot(dx,dy)),nx=-dy/l*width/2,ny=dx/l*width/2;
  shape(g,[[a.x+nx,a.y+ny],[b.x+nx,b.y+ny],[b.x-nx,b.y-ny],[a.x-nx,a.y-ny]],color);
}
const textures=new WeakMap();
function weave(g,light,dark){
  if(!textures.has(g)){
    const make=(size,fn)=>{
      const tile=document.createElement('canvas');tile.width=tile.height=size;const c=tile.getContext('2d');c.fillStyle=dark;c.fillRect(0,0,size,size);c.fillStyle=light;
      for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(fn(x,y))c.fillRect(x,y,1,1);
      return g.createPattern(tile,'repeat');
    };
    textures.set(g,{
      tunic:make(4,(x,y)=>(x+y*3)%4!==0),
      cape:make(4,(x,y)=>(x+y*3)%4===0),
      stars:make(8,(x,y)=>(x===1&&y===2)||(x===5&&y===6)||(x===6&&y===1)),
      ghost:make(4,(x,y)=>(x+y)%4===0&&y%2===0),
      diamond:make(6,(x,y)=>((x+y)%6<3)^(((x-y+6)%6)<3)),
      fur:make(3,(x,y)=>(x+y*2)%3!==0),
      moth:make(5,(x,y)=>(x*3+y)%5===0)
    });
  }
  return textures.get(g);
}
function drawBoot(g,f,pitch,front,light,dark,curled=false){
  const toeDy=pitch>0?-1:0,heelDy=pitch<0?-1:0,right=front?3:2;
  shape(g,[[f.x-2,f.y-4+heelDy],[f.x+right,f.y-3+heelDy],[f.x+right,f.y+heelDy],[f.x-5,f.y+toeDy],[f.x-5,f.y-2+toeDy]],light);
  shape(g,[[f.x-1,f.y-3+heelDy],[f.x+right-1,f.y-2+heelDy],[f.x+right-1,f.y+(front?0:-1)+heelDy],[f.x-4,f.y+(front?0:-1)+toeDy],[f.x-3,f.y-1+toeDy]],dark);
  if(curled){g.fillStyle=light;g.fillRect(f.x-7,f.y-3+toeDy,2,2);g.fillRect(f.x-7,f.y-4+toeDy,1,1);}
}
function rearLeg(g,p,cloth,light,dark,skin='traveller'){
  // Slight three-quarter separation reveals the second limb. Draw it first so
  // the near leg and coat still overlap it naturally when the feet cross.
  const leg=p.far;
  if(skin==='shade'){
    segment(g,leg.hip,leg.knee,5,light);segment(g,leg.hip,leg.knee,3,dark);
    segment(g,leg.knee,leg.ankle,3,dark);
    return;
  }
  if(skin==='revenant'){
    segment(g,leg.hip,leg.knee,4,dark);segment(g,leg.hip,leg.knee,2,light);
    segment(g,leg.knee,leg.ankle,3,light);drawBoot(g,leg.foot,leg.pitch||0,false,light,dark);
    return;
  }
  segment(g,leg.hip,leg.knee,5,light);segment(g,leg.hip,leg.knee,3,cloth);
  segment(g,leg.knee,leg.ankle,4,light);segment(g,leg.knee,leg.ankle,2,dark);
  drawBoot(g,leg.foot,leg.pitch||0,false,light,dark,skin==='jester');
}
function frontLeg(g,p,cloth,light,dark,skin='traveller'){
  const leg=p.near;
  if(skin==='shade'){
    segment(g,leg.hip,leg.knee,6,light);segment(g,leg.hip,leg.knee,4,dark);
    segment(g,leg.knee,{x:leg.foot.x,y:leg.foot.y-2},4,cloth);
    return;
  }
  if(skin==='revenant'){
    segment(g,leg.hip,leg.knee,5,dark);segment(g,leg.hip,leg.knee,2,light);
    segment(g,leg.knee,leg.ankle,4,dark);segment(g,leg.knee,leg.ankle,2,light);
    g.fillStyle=light;g.fillRect(leg.knee.x-1,leg.knee.y-1,3,3);
    drawBoot(g,leg.foot,leg.pitch||0,true,light,dark);
    return;
  }
  segment(g,leg.hip,leg.knee,7,dark);segment(g,leg.hip,leg.knee,5,cloth);
  // One tall boot and a small knee pad establish the foreground leg clearly.
  segment(g,leg.knee,leg.ankle,6,light);segment(g,leg.knee,leg.ankle,4,dark);
  const k=leg.knee;
  if(skin==='knight')shape(g,[[k.x-3,k.y-3],[k.x+2,k.y-3],[k.x+3,k.y+1],[k.x-1,k.y+3],[k.x-4,k.y]],light);
  else shape(g,[[k.x-2,k.y-2],[k.x+1,k.y-2],[k.x+2,k.y+1],[k.x-1,k.y+2],[k.x-3,k.y]],light);
  drawBoot(g,leg.foot,leg.pitch||0,true,light,dark,skin==='jester');
}
export function deathPose(cause,age,reduced=false){
  const u=Math.max(0,Math.min(1,age/.65)),jolt=Math.sin(u*Math.PI);
  if(!cause||reduced)return {x:0,y:0};
  switch(cause){
    case 'bell':
      return {cause,u,x:Math.round(6*Math.sin(u*22)*jolt),y:Math.round(u*11),tilt:-.24*u,crouch:Math.round(11*u),
        legMode:'kneel',eye:'closed',mouth:'open',cover:true,dropTorch:true,torchX:Math.round(-4*u),torchY:Math.round(14*u*u),torchRot:-.9*u,flameScale:Math.max(.25,1-.65*u),fx:'shock'};
    case 'sleeper':
      return {cause,u,x:-Math.round(u*13),y:-Math.round(u*26),tilt:-.12*u,crouch:0,
        legMode:'dangle',eye:'wide',mouth:'small',pull:3,hem:-2,flameScale:Math.max(.18,1-.82*u),fx:'glare'};
    case 'spear':
      return {cause,u,x:Math.round(14*jolt),y:Math.round(14*u*u-6*jolt),tilt:.32*Math.min(1,u*1.5),crouch:Math.round(7*u),
        legMode:'buckle',eye:'closed',mouth:'open',hem:Math.round(7*jolt),dropTorch:true,torchX:Math.round(-6*u),torchY:Math.round(18*u*u-4*jolt),torchRot:-1.1*u,flameScale:Math.max(.35,1-.5*u),fx:'sparks'};
    case 'ghost':
      return {cause,u,x:Math.round(3*Math.sin(u*32)),y:-Math.round(14*u*u),tilt:.14*jolt,crouch:Math.round(6*u),
        legMode:'recoil',eye:'wide',mouth:'open',pull:8,hem:Math.round(-4*u),flameScale:Math.max(.22,1-.75*u),fx:'shiver'};
    case 'watcher':
      return {cause,u,x:-Math.round(22*u*u),y:-Math.round(10*jolt),tilt:.28*u,crouch:Math.round(3*u),
        legMode:'drag',eye:'wide',mouth:'open',pull:-4,hem:Math.round(9*u),flameScale:Math.max(.3,1-.6*u),fx:'pull'};
    case 'crumble':
      return {cause,u,x:Math.round(3*jolt),y:Math.round(76*u*u),tilt:-.22*u,crouch:0,
        legMode:'flail',eye:'wide',mouth:'open',hem:Math.round(11*u),hood:4,dropTorch:true,torchX:Math.round(-9*u),torchY:Math.round(-22*u),torchRot:.85*u,flameScale:Math.max(.35,1-.45*u),fx:'tumble'};
    case 'retract':
      return {cause,u,x:Math.round(17*u),y:Math.round(64*u*u-7*jolt),tilt:.36*u,crouch:0,
        legMode:'slip',eye:'wide',mouth:'open',hem:Math.round(10*u),hood:4,dropTorch:true,torchX:Math.round(11*u),torchY:Math.round(-20*u),torchRot:1.15*u,flameScale:Math.max(.35,1-.45*u),fx:'tumble'};
    default:return {x:0,y:0};
  }
}
function deathLegs(p,d){
  if(!d?.legMode)return p;
  const u=d.u||0,near=p.near,far=p.far;
  const set=(leg,hip,foot)=>Object.assign(leg,solveLeg(hip,foot),{pitch:0});
  if(d.legMode==='kneel'){
    set(near,{x:2,y:-20+Math.round(9*u)},{x:6,y:0});
    set(far,{x:-3,y:-20+Math.round(9*u)},{x:-7,y:0});
  }else if(d.legMode==='dangle'){
    const sway=Math.round(Math.sin(u*10)*2);
    set(near,{x:2,y:-20},{x:1+sway,y:4});
    set(far,{x:-3,y:-20},{x:-4-sway,y:2});
  }else if(d.legMode==='buckle'){
    set(near,{x:3,y:-20+Math.round(6*u)},{x:5,y:0});
    set(far,{x:-2,y:-20+Math.round(6*u)},{x:-8,y:-2});
  }else if(d.legMode==='recoil'){
    set(near,{x:2,y:-20+Math.round(5*u)},{x:5,y:0});
    set(far,{x:-3,y:-20+Math.round(5*u)},{x:-2,y:-4});
  }else if(d.legMode==='drag'){
    set(near,{x:2,y:-20},{x:10,y:-2});
    set(far,{x:-3,y:-20},{x:4,y:-6});
  }else if(d.legMode==='flail'){
    const kick=Math.round(Math.sin(u*26)*7);
    set(near,{x:2,y:-20},{x:3+kick,y:-4-Math.abs(kick)});
    set(far,{x:-3,y:-20},{x:-4-kick,y:-6-Math.abs(kick)});
  }else if(d.legMode==='slip'){
    set(near,{x:2,y:-20},{x:-9,y:-9});
    set(far,{x:-3,y:-20},{x:7,y:-12});
  }
  return p;
}
export function drawBoy(g,options,light='#e5e3da',dark='#10100f'){
  const {x,y,time=0,emotion='shy',reduced=false}=options,skin=options.skin||'traveller',d=reduced?null:options.deathState,p=deathLegs(options.pose??boyPose(options),d);
  const fabric=options.flat?{tunic:light,cape:dark,stars:dark,ghost:dark,diamond:dark,fur:light,moth:dark}:weave(g,light,dark);
  const darkGarb=skin==='knight'||skin==='mask'||skin==='shade'||skin==='plague'||skin==='sovereign'||skin==='revenant';
  const eye=d?.eye??p.eye,mouth=d?.mouth??p.mouth,crouch=p.crouch+(d?.crouch||0);
  g.save();g.translate(Math.round(x),Math.round(y)+p.seatDrop);
  if(d?.tilt){g.translate(0,-24);g.rotate(d.tilt);g.translate(0,24);}
  rearLeg(g,p,fabric.cape,light,dark,skin);frontLeg(g,p,skin==='shade'?fabric.ghost:skin==='jester'?fabric.diamond:fabric.tunic,light,dark,skin);
  if(skin==='shade'&&!options.flat&&!reduced){
    g.fillStyle=light;
    for(let i=0;i<5;i++){
      const wisp=(Math.floor(time*5+i*3)%6);
      g.fillRect(-6+i*4,-2-wisp%3,1,2);
    }
  }
  g.translate(p.lean+(emotion==='scared'?1:0),p.bob+crouch);
  if(!d&&p.torsoTilt){g.translate(0,-22);g.rotate(p.torsoTilt);g.translate(0,22);}
  const sway=reduced?0:Math.max(-2,Math.min(7,options.cloakSway||0));
  const gathered=p.rest.kind==='coat'?p.rest.amount:0;
  const hem=p.hem+Math.round(sway)-Math.round(gathered*3)+(d?.hem||0);
  const fold=p.bag+Math.round(sway*.35)-Math.round(gathered);
  const midWave=Math.round(sway*.65+p.bag*.6)-Math.round(gathered*1.5);
  // Cloak silhouette adapts per skin while keeping the two-point trailing wave.
  if(skin==='stargazer'){
    shape(g,[[3,-40],[11,-37],[15+fold,-27],[15+midWave,-17],[21+hem,-7],[9,-9],[5,-14],[1,-20]],light);
    shape(g,[[5,-38],[10,-36],[13+fold,-27],[13+midWave,-17],[18+hem,-9],[10,-11],[7,-16],[3,-21]],fabric.stars);
    shape(g,[[-10,-38],[4,-39],[12,-35],[11,-30],[3,-32],[-9,-33]],light);
    shape(g,[[-8,-37],[3,-38],[10,-34],[9,-32],[3,-33],[-7,-34]],dark);
  }else if(skin==='shade'){
    shape(g,[[3,-40],[11,-37],[15+fold,-28],[13+midWave,-20],[21+hem,-10],[15+hem,-12],[14+hem,-6],[9,-12],[6,-7],[2,-16]],light);
    shape(g,[[5,-38],[10,-36],[13+fold,-28],[11+midWave,-20],[18+hem,-11],[13+hem,-12],[12+hem,-8],[9,-13],[6,-9],[4,-17]],fabric.ghost);
    if(!options.flat){
      g.fillStyle=light;
      const drift=reduced?0:Math.round(Math.sin(time*4)*1.5);
      g.fillRect(19+hem,-14+drift,2,1);g.fillRect(22+hem,-9-drift,2,1);g.fillRect(15+hem,-4+drift,2,1);
    }
  }else if(skin==='knight'){
    shape(g,[[4,-40],[12,-36],[15+fold,-26],[14+midWave,-17],[20+hem,-8],[13+hem,-10],[11,-8],[5,-15],[1,-20]],light);
    shape(g,[[6,-38],[10,-35],[13+fold,-26],[12+midWave,-17],[17+hem,-10],[12+hem,-11],[10,-10],[6,-16],[3,-21]],dark);
    shape(g,[[8,-33],[11+Math.round(fold*.3),-24],[14+hem,-12],[11,-13],[8,-23]],fabric.cape);
  }else if(skin==='pilgrim'){
    shape(g,[[2,-40],[12,-36],[15+fold,-27],[15+midWave,-18],[21+hem,-7],[10,-8],[5,-13],[1,-20]],light);
    shape(g,[[4,-38],[10,-35],[13+fold,-27],[13+midWave,-18],[18+hem,-9],[10,-10],[7,-15],[3,-21]],fabric.cape);
    shape(g,[[7,-34],[9+Math.round(fold*.3),-26],[12+hem,-12],[10,-14],[7,-22]],dark);
  }else if(skin==='mothborn'){
    shape(g,[[2,-40],[12,-38],[19+fold,-30],[21+midWave,-21],[16+hem,-16],[23+hem,-10],[15+hem,-6],[8,-10],[4,-16],[1,-22]],light);
    shape(g,[[4,-38],[11,-36],[17+fold,-29],[18+midWave,-21],[14+hem,-17],[20+hem,-10],[14+hem,-8],[9,-11],[6,-17],[3,-22]],fabric.moth);
    if(!options.flat){
      g.fillStyle=light;g.fillRect(12+fold,-27,4,4);g.fillStyle=dark;g.fillRect(13+fold,-26,2,2);
      g.fillStyle=light;g.fillRect(13+hem,-12,3,3);g.fillStyle=dark;g.fillRect(14+hem,-11,1,1);
    }
  }else if(skin==='sovereign'){
    shape(g,[[3,-40],[12,-37],[16+fold,-26],[17+midWave,-15],[23+hem,-5],[16+hem,-7],[13,-5],[7,-11],[1,-19]],light);
    shape(g,[[5,-38],[10,-36],[14+fold,-26],[15+midWave,-15],[20+hem,-7],[15+hem,-9],[12,-7],[8,-12],[3,-20]],dark);
    shape(g,[[8,-32],[11+Math.round(fold*.3),-22],[15+hem,-9],[12,-10],[8,-22]],fabric.cape);
  }else if(skin==='plague'){
    shape(g,[[3,-40],[11,-36],[14+fold,-27],[15+midWave,-17],[20+hem,-7],[10,-8],[5,-14],[1,-20]],light);
    shape(g,[[5,-38],[9,-35],[12+fold,-27],[13+midWave,-17],[17+hem,-9],[10,-10],[6,-15],[3,-21]],dark);
  }else if(skin==='jester'){
    shape(g,[[3,-39],[12,-36],[17+fold,-28],[11,-26],[16+hem,-16],[9,-19],[4,-15],[1,-22]],light);
    shape(g,[[5,-37],[10,-35],[14+fold,-28],[9,-26],[13+hem,-18],[8,-20],[5,-17],[3,-22]],fabric.diamond);
  }else if(skin==='bellkeeper'){
    shape(g,[[3,-40],[11,-37],[14+fold,-27],[15+midWave,-16],[20+hem,-6],[8,-7],[4,-14],[1,-20]],light);
    shape(g,[[5,-38],[9,-36],[12+fold,-27],[13+midWave,-16],[17+hem,-8],[9,-9],[6,-15],[3,-21]],fabric.cape);
  }else if(skin==='revenant'){
    shape(g,[[3,-40],[11,-37],[14+fold,-28],[12+midWave,-19],[20+hem,-9],[14+hem,-12],[13+hem,-6],[8,-13],[5,-9],[1,-18]],light);
    shape(g,[[5,-38],[9,-36],[12+fold,-28],[10+midWave,-19],[17+hem,-10],[13+hem,-12],[11+hem,-8],[8,-14],[5,-11],[3,-19]],dark);
  }else{
    shape(g,[[3,-40],[10,-37],[13+fold,-29],[13+midWave,-20],[19+hem,-9],[9,-11],[5,-15],[1,-20]],light);
    shape(g,[[5,-38],[9,-36],[11+fold,-29],[11+midWave,-20],[16+hem,-11],[10,-13],[7,-17],[3,-21]],fabric.cape);
    shape(g,[[7,-34],[9+Math.round(fold*.3),-28],[9+Math.round(midWave*.5),-20],[12+hem,-13],[10,-15],[7,-22]],dark);
  }
  // Fitted tunic / breastplate / robe with stride-responsive split hem.
  const strideOpen=reduced||d?0:Math.min(3,Math.max(0,Math.round((Math.abs(p.near.foot.x-p.far.foot.x)-5)*.35)));
  const frontSkirt=Math.min(0,Math.round((p.near.foot.x-2)*.2));
  if(skin==='knight'){
    shape(g,[[-9,-39],[4,-40],[9,-34],[8,-24],[9+strideOpen,-14],[3+Math.round(strideOpen*.5),-13],[-1,-16],[-5,-14],[-10-strideOpen+frontSkirt,-15],[-8,-25],[-11,-32]],light);
    shape(g,[[-7,-37],[3,-38],[7,-33],[6,-24],[7+strideOpen,-16],[3+Math.round(strideOpen*.5),-15],[-1,-18],[-5,-15],[-8-strideOpen+frontSkirt,-16],[-6,-25],[-9,-32]],dark);
    g.fillStyle=light;g.fillRect(-3,-36,2,11);g.fillRect(-6,-33,8,1);
    shape(g,[[2,-40],[11,-38],[12,-32],[5,-30],[1,-34]],light);
    shape(g,[[3,-38],[9,-37],[10,-33],[5,-32],[3,-34]],dark);
    g.fillStyle=light;g.fillRect(4,-36,5,1);
  }else if(skin==='mask'){
    shape(g,[[-9,-39],[4,-40],[8,-34],[7,-25],[10+strideOpen,-13],[2+Math.round(strideOpen*.5),-12],[-2,-15],[-6,-12],[-11-strideOpen+frontSkirt,-14],[-7,-25],[-11,-32]],light);
    shape(g,[[-7,-37],[3,-38],[6,-33],[5,-25],[8+strideOpen,-15],[2+Math.round(strideOpen*.5),-14],[-2,-17],[-6,-14],[-9-strideOpen+frontSkirt,-15],[-5,-25],[-9,-32]],dark);
    g.fillStyle=light;g.fillRect(-3,-37,2,21);g.fillStyle=dark;g.fillRect(-2,-35,1,17);
  }else if(skin==='shade'){
    shape(g,[[-9,-39],[3,-40],[8,-34],[7,-25],[10+strideOpen,-14],[4,-12],[0,-17],[-4,-11],[-10-strideOpen+frontSkirt,-15],[-7,-25],[-11,-32]],light);
    shape(g,[[-7,-37],[2,-38],[6,-33],[5,-25],[8+strideOpen,-15],[4,-14],[0,-19],[-4,-13],[-8-strideOpen+frontSkirt,-16],[-5,-25],[-9,-32]],dark);
  }else if(skin==='plague'){
    shape(g,[[-9,-39],[4,-40],[8,-34],[8,-24],[10+strideOpen,-12],[3+Math.round(strideOpen*.5),-11],[-1,-15],[-5,-12],[-10-strideOpen+frontSkirt,-13],[-7,-25],[-11,-32]],light);
    shape(g,[[-7,-37],[3,-38],[6,-33],[6,-24],[8+strideOpen,-14],[3+Math.round(strideOpen*.5),-13],[-1,-17],[-5,-14],[-8-strideOpen+frontSkirt,-15],[-5,-25],[-9,-32]],dark);
    g.fillStyle=light;for(const by of [-35,-31,-27])g.fillRect(-2,by,1,1);
    g.fillRect(-7,-23,2,4);g.fillRect(-3,-23,2,4);
  }else if(skin==='jester'){
    shape(g,[[-9,-39],[3,-40],[8,-34],[7,-25],[10+strideOpen,-15],[4,-12],[0,-17],[-5,-12],[-11-strideOpen+frontSkirt,-16],[-7,-25],[-11,-32]],light);
    shape(g,[[-7,-37],[2,-38],[6,-33],[5,-25],[8+strideOpen,-16],[4,-14],[0,-19],[-5,-14],[-9-strideOpen+frontSkirt,-17],[-5,-25],[-9,-32]],fabric.diamond);
    shape(g,[[-12,-38],[-8,-33],[-5,-37],[-1,-32],[3,-37],[7,-32],[11,-37],[8,-41],[-9,-41]],light);
    g.fillStyle=dark;g.fillRect(-8,-34,1,1);g.fillRect(-1,-33,1,1);g.fillRect(7,-33,1,1);
  }else if(skin==='bellkeeper'){
    shape(g,[[-9,-39],[4,-40],[8,-34],[7,-25],[10+strideOpen,-12],[2+Math.round(strideOpen*.5),-11],[-2,-14],[-6,-11],[-11-strideOpen+frontSkirt,-13],[-7,-25],[-11,-32]],light);
    shape(g,[[-7,-37],[3,-38],[6,-33],[5,-25],[8+strideOpen,-14],[2+Math.round(strideOpen*.5),-13],[-2,-16],[-6,-13],[-9-strideOpen+frontSkirt,-14],[-5,-25],[-9,-32]],fabric.tunic);
    g.fillStyle=dark;g.fillRect(-4,-38,4,24);
    g.fillStyle=light;g.fillRect(-3,-34,2,1);g.fillRect(-3,-29,2,1);g.fillRect(-3,-19,2,2);
  }else if(skin==='sovereign'){
    shape(g,[[-9,-39],[4,-40],[9,-34],[8,-24],[10+strideOpen,-13],[3+Math.round(strideOpen*.5),-12],[-1,-16],[-5,-13],[-10-strideOpen+frontSkirt,-14],[-7,-25],[-11,-32]],light);
    shape(g,[[-7,-37],[3,-38],[7,-33],[6,-24],[8+strideOpen,-15],[3+Math.round(strideOpen*.5),-14],[-1,-18],[-5,-15],[-8-strideOpen+frontSkirt,-16],[-5,-25],[-9,-32]],dark);
    shape(g,[[-12,-39],[5,-40],[12,-36],[11,-31],[3,-32],[-10,-33]],light);
    shape(g,[[-10,-38],[4,-39],[10,-35],[9,-33],[3,-33],[-9,-34]],fabric.fur);
    g.fillStyle=light;g.fillRect(-2,-31,2,14);
  }else if(skin==='revenant'){
    shape(g,[[-9,-39],[3,-40],[8,-34],[7,-25],[9+strideOpen,-15],[3+Math.round(strideOpen*.5),-13],[-1,-17],[-5,-14],[-10-strideOpen+frontSkirt,-16],[-7,-25],[-11,-32]],light);
    shape(g,[[-7,-37],[2,-38],[6,-33],[5,-25],[7+strideOpen,-16],[3+Math.round(strideOpen*.5),-15],[-1,-20],[-5,-16],[-8-strideOpen+frontSkirt,-17],[-5,-25],[-9,-32]],dark);
    g.fillStyle=light;g.fillRect(-2,-36,1,11);
    for(const ry of [-35,-32,-29,-26])g.fillRect(-6,ry,8,1);
  }else{
    shape(g,[[-9,-39],[3,-40],[8,-34],[7,-25],[9+strideOpen,-15],[3+Math.round(strideOpen*.5),-13],[-1,-17],[-5,-14],[-10-strideOpen+frontSkirt,-16],[-7,-25],[-11,-32]],light);
    shape(g,[[-7,-37],[2,-38],[6,-33],[5,-25],[7+strideOpen,-16],[3+Math.round(strideOpen*.5),-15],[-1,-20],[-5,-16],[-8-strideOpen+frontSkirt,-17],[-5,-25],[-9,-32]],fabric.tunic);
    if(skin==='mothborn'){
      shape(g,[[-11,-40],[9,-40],[11,-35],[4,-33],[-8,-34],[-12,-36]],light);
      shape(g,[[-9,-39],[7,-39],[9,-36],[3,-35],[-7,-36]],fabric.fur);
    }
  }
  // The free hand gathers the coat, warms by the torch, clutches the hood, or counter-swings naturally.
  const sleeveFill=darkGarb?dark:skin==='jester'?fabric.diamond:fabric.tunic;
  if(d?.cover){
    const hand={x:4,y:-47},elbow={x:11,y:-36};
    segment(g,{x:6,y:-35},elbow,6,dark);segment(g,elbow,hand,5,light);segment(g,elbow,hand,3,sleeveFill);
    shape(g,[[hand.x-2,hand.y-2],[hand.x+2,hand.y-2],[hand.x+2,hand.y+2],[hand.x-2,hand.y+2]],light);
  }else if(p.rest.amount>.3&&(p.rest.kind==='coat'||p.rest.kind==='warm')){
    const hand=p.rest.kind==='warm'?{x:-19,y:-44}:{x:3,y:-37},elbow={x:8,y:-28};
    segment(g,{x:6,y:-35},elbow,6,dark);segment(g,elbow,hand,5,light);segment(g,elbow,hand,3,sleeveFill);
    shape(g,[[hand.x-2,hand.y-2],[hand.x+2,hand.y-2],[hand.x+2,hand.y+2],[hand.x-2,hand.y+2]],light);
    g.fillStyle=dark;g.fillRect(hand.x-1,hand.y-1,2,2);
  }else{
    const a=p.backArm||{shoulder:{x:5,y:-34},elbow:{x:8,y:-27},hand:{x:8,y:-20}};
    segment(g,a.shoulder,a.elbow,5,dark);segment(g,a.shoulder,a.elbow,3,sleeveFill);
    segment(g,a.elbow,a.hand,5,dark);
    g.fillStyle=light;g.fillRect(a.elbow.x-1,a.elbow.y,3,2);
    shape(g,[[a.hand.x-2,a.hand.y-2],[a.hand.x+2,a.hand.y-2],[a.hand.x+2,a.hand.y+2],[a.hand.x-2,a.hand.y+2]],light);
    g.fillStyle=dark;g.fillRect(a.hand.x-1,a.hand.y-1,2,2);
  }
  // Diagonal shoulder strap and dark waist belt.
  if(skin!=='shade'&&skin!=='jester'&&skin!=='revenant'){
    if(skin!=='knight'&&skin!=='mask'&&skin!=='plague'&&skin!=='bellkeeper'&&skin!=='sovereign'){
      shape(g,[[-7,-37],[-4,-38],[6,-29],[4,-27]],dark);
      g.fillStyle=light;g.fillRect(-3,-33,1,2);g.fillRect(1,-30,2,1);
    }
    shape(g,[[-8,-25],[7,-25],[7,-21],[-8,-21]],dark);
    g.fillStyle=light;g.fillRect(-4,-25,5,5);g.fillStyle=dark;g.fillRect(-3,-24,3,3);
    if(skin==='stargazer'){g.fillStyle=light;g.fillRect(-2,-23,1,1);}
    g.fillStyle=light;g.fillRect(4,-23,2,2);g.fillRect(5,-20,1,7);
  }
  // Headwear, face, eyes and collar/scarf with delayed bounce follow-through.
  g.save();g.translate(0,p.headNod+(p.headBob||0));
  if(p.rest.kind==='glance'&&p.rest.amount>.3){g.translate(-2,0);g.scale(-1,1);}
  if(p.rest.kind==='coat'&&p.rest.amount>.3)g.translate(0,-1);
  const hoodFold=reduced?0:Math.round((p.hood+(d?.hood||0)-1)*.35);
  const tail=reduced?0:Math.min(6,p.scarfTail||0)+Math.round(sway*.4);
  const drawSteppedEyes=()=>{
    g.fillStyle=light;
    for(const [eyeX,mirror] of [[-8,false],[-2,true]]){
      if(eye==='closed'){g.fillRect(eyeX,-47,3,1);continue;}
      for(const [dx,dy] of [[0,0],[0,1],[1,1],[1,2],[2,2]])g.fillRect(eyeX+(mirror?2-dx:dx),-49+dy,1,1);
      if(eye==='wide')g.fillRect(eyeX,-48,3,2);
      if(emotion==='nervous')g.fillRect(eyeX,-51,3,1);
    }
    if(mouth==='open'){g.fillRect(-5,-44,3,3);g.fillStyle=dark;g.fillRect(-4,-43,1,1);}
    else{g.fillRect(-5,-43,3,1);if(mouth==='sigh')g.fillRect(-12,-43,2,1);}
  };
  if(skin==='pilgrim'){
    shape(g,[[-10,-41],[-10,-50],[8,-50],[8,-41],[4,-38],[-6,-38]],dark);
    drawSteppedEyes();
    shape(g,[[-19,-50],[-10,-54],[10,-54],[17,-49],[15,-47],[7,-49],[-11,-49],[-18,-48]],light);
    shape(g,[[-16,-49],[13,-48],[10,-51],[-10,-51]],dark);
    shape(g,[[-9,-53],[-6,-62],[hoodFold,-67],[6+hoodFold,-64],[9,-53]],light);
    shape(g,[[-7,-53],[-4,-61],[hoodFold,-64],[4+hoodFold,-62],[7,-53]],fabric.tunic);
    g.fillStyle=dark;g.fillRect(-8,-53,16,2);
    shape(g,[[-11,-41],[-4,-39],[6,-40],[12,-37],[13+tail,-34],[3,-33],[-9,-35],[-13,-38]],light);
    shape(g,[[-9,-39],[-4,-37],[5,-38],[9+Math.round(tail*.5),-36],[2,-35],[-7,-37]],fabric.cape);
  }else if(skin==='knight'){
    shape(g,[[-10,-40],[-11,-51],[-8,-57],[-1,-60],[6,-57],[9,-50],[8,-40],[3,-38],[-6,-38]],light);
    shape(g,[[-8,-42],[-9,-50],[-6,-55],[-1,-57],[4,-55],[7,-49],[6,-42],[2,-40],[-5,-40]],dark);
    shape(g,[[-2,-60],[2,-64],[7+hoodFold,-62],[11+hoodFold,-58],[7,-56],[3,-58]],light);
    shape(g,[[0,-60],[3,-62],[8+hoodFold,-59],[5,-58]],fabric.tunic);
    g.fillStyle=light;
    if(eye==='closed'){g.fillRect(-9,-47,10,1);}
    else{g.fillRect(-9,-48,10,eye==='wide'?3:2);g.fillStyle=dark;g.fillRect(-5,-48,1,eye==='wide'?3:2);}
    g.fillStyle=light;for(const vx of [-7,-5,-3])g.fillRect(vx,-44,1,2);
    shape(g,[[-10,-40],[8,-40],[10,-36],[4,-34],[-8,-35],[-11,-37]],light);
    shape(g,[[-8,-38],[6,-38],[7,-36],[-7,-36]],dark);
  }else if(skin==='mask'){
    shape(g,[[-12,-40],[-13,-50],[-9,-57],[0,-59],[9+hoodFold,-56],[12+hoodFold,-48],[11,-39],[4,-37],[-6,-37]],light);
    shape(g,[[-10,-41],[-11,-49],[-8,-55],[0,-57],[7+hoodFold,-54],[10+hoodFold,-47],[9,-40],[3,-39],[-5,-39]],dark);
    shape(g,[[-10,-45],[-9,-51],[-5,-55],[-1,-55],[3,-51],[4,-45],[1,-40],[-7,-40]],light);
    g.fillStyle=dark;
    for(const [eyeX,mirror] of [[-8,false],[-2,true]]){
      if(eye==='closed'){g.fillRect(eyeX,-47,3,1);continue;}
      for(const [dx,dy] of [[0,0],[0,1],[1,1],[1,2],[2,2]])g.fillRect(eyeX+(mirror?2-dx:dx),-49+dy,1,1);
      g.fillRect(eyeX+1,-48,1,eye==='wide'?3:2);
    }
    g.fillRect(-5,-53,1,2);
    g.fillRect(-5,-43,mouth==='open'?3:2,mouth==='open'?2:1);
    shape(g,[[-11,-40],[9,-39],[15+tail,-36],[12+Math.round(tail*.7),-33],[4,-35],[-9,-36]],light);
    shape(g,[[-9,-39],[8,-38],[12+Math.round(tail*.5),-35],[4,-36],[-7,-37]],dark);
  }else if(skin==='stargazer'){
    shape(g,[[-10,-41],[-10,-50],[8,-50],[8,-41],[4,-38],[-6,-38]],dark);
    drawSteppedEyes();
    shape(g,[[-15,-50],[-8,-52],[9,-52],[14,-49],[12,-48],[-13,-48]],light);
    shape(g,[[-8,-52],[-4,-63],[3+hoodFold,-70],[7+hoodFold,-67],[8,-52]],light);
    shape(g,[[-6,-52],[-3,-61],[3+hoodFold,-67],[5+hoodFold,-65],[6,-52]],dark);
    g.fillStyle=light;g.fillRect(-1,-60,3,4);g.fillStyle=dark;g.fillRect(0,-59,2,2);
    shape(g,[[-10,-41],[8,-40],[12+tail,-36],[3,-35],[-10,-37]],light);
    shape(g,[[-8,-39],[6,-38],[9+Math.round(tail*.5),-37],[-7,-38]],dark);
  }else if(skin==='shade'){
    shape(g,[[-11,-40],[-14,-47],[-11,-54],[-6,-58],[0,-60],[7+hoodFold,-56],[12+hoodFold,-50],[10,-42],[13+tail,-39],[6,-37],[-5,-37]],light);
    shape(g,[[-10,-42],[-11,-47],[-9,-52],[-5,-56],[0,-57],[5+hoodFold,-54],[8+hoodFold,-49],[7,-42],[3,-40],[-6,-40]],dark);
    g.fillStyle=light;
    for(const [eyeX,mirror] of [[-8,false],[-2,true]]){
      if(eye==='closed'){g.fillRect(eyeX,-47,3,1);continue;}
      g.fillRect(eyeX,-49,3,eye==='wide'?4:3);
      g.fillStyle=dark;g.fillRect(eyeX+(mirror?0:2),-49,1,1);g.fillRect(eyeX+(mirror?2:0),-47,1,1);
      g.fillStyle=light;
    }
  }else if(skin==='plague'){
    shape(g,[[-10,-41],[-11,-50],[-6,-54],[3,-54],[9,-49],[8,-41]],light);
    shape(g,[[-8,-42],[-9,-49],[-5,-52],[2,-52],[7,-48],[6,-42]],dark);
    shape(g,[[-9,-49],[-20,-45],[-18,-42],[-8,-41],[-3,-44],[-4,-49]],light);
    g.fillStyle=dark;g.fillRect(-17,-45,7,1);
    g.fillRect(-9,-49,4,4);g.fillStyle=light;g.fillRect(-8,-48,2,eye==='closed'?1:2);
    shape(g,[[-18,-51],[-10,-54],[10,-54],[16,-50],[14,-49],[-16,-49]],light);
    shape(g,[[-9,-54],[-7,-61],[6,-61],[8,-54]],light);
    shape(g,[[-7,-54],[-5,-59],[4,-59],[6,-54]],dark);
    g.fillStyle=light;g.fillRect(-7,-55,14,1);
  }else if(skin==='jester'){
    shape(g,[[-10,-41],[-11,-50],[-6,-55],[3,-55],[8,-49],[7,-41],[2,-39],[-6,-39]],light);
    shape(g,[[-9,-42],[-9,-49],[-5,-53],[2,-53],[6,-48],[5,-42],[1,-40],[-6,-40]],dark);
    drawSteppedEyes();
    g.fillStyle=light;if(mouth!=='open'){g.fillRect(-6,-43,5,1);g.fillRect(-7,-44,1,1);g.fillRect(-1,-44,1,1);}
    const jSway=reduced?0:Math.round(Math.sin(time*5)*.8+hoodFold*.5);
    shape(g,[[-8,-53],[-13,-61],[-19,-58],[-21,-53+jSway],[-17,-54+jSway],[-13,-57],[-7,-51]],light);
    shape(g,[[-9,-53],[-13,-59],[-17,-56],[-12,-55]],dark);
    g.fillStyle=light;g.fillRect(-22,-53+jSway,3,3);g.fillStyle=dark;g.fillRect(-21,-52+jSway,1,1);
    shape(g,[[2,-54],[10,-63],[18+hoodFold,-59],[20+hoodFold,-52-jSway],[16+hoodFold,-53-jSway],[13+hoodFold,-58],[7,-52]],light);
    shape(g,[[4,-54],[10,-61],[16+hoodFold,-58],[13+hoodFold,-56],[7,-52]],fabric.diamond);
    g.fillStyle=light;g.fillRect(19+hoodFold,-52-jSway,3,3);g.fillStyle=dark;g.fillRect(20+hoodFold,-51-jSway,1,1);
  }else if(skin==='mothborn'){
    shape(g,[[-11,-41],[-12,-48],[-8,-54],[0,-56],[8,-53],[10,-46],[8,-40],[-6,-40]],light);
    shape(g,[[-9,-42],[-10,-47],[-6,-52],[0,-53],[6,-51],[8,-46],[6,-41],[-6,-41]],dark);
    g.fillStyle=light;
    if(eye==='closed'){g.fillRect(-9,-47,4,1);g.fillRect(-3,-47,4,1);}
    else{
      g.fillRect(-9,-49,4,4);g.fillRect(-3,-49,4,4);
      g.fillStyle=dark;g.fillRect(-8,-48,1,1);g.fillRect(-2,-48,1,1);
    }
    const antSway=reduced?0:Math.round(Math.sin(time*4)*.7);
    g.fillStyle=light;
    for(const [sx,dx] of [[-5,-1],[2,1]])for(let k=0;k<11;k++){
      const ax=sx+dx*Math.round(k*.75)+(k>5?antSway:0),ay=-55-k;
      g.fillRect(ax,ay,2,1);
      if(k>2&&k%2===0){g.fillRect(ax+dx*2,ay,2,1);g.fillRect(ax-dx,ay+1,1,1);}
    }
  }else if(skin==='bellkeeper'){
    shape(g,[[-11,-40],[-12,-49],[-8,-60],[-1+hoodFold,-69],[6+hoodFold,-60],[10,-49],[9,-40],[4,-38],[-6,-38]],light);
    shape(g,[[-9,-42],[-10,-49],[-6,-59],[-1+hoodFold,-66],[4+hoodFold,-59],[8,-49],[7,-42],[3,-40],[-5,-40]],dark);
    g.fillStyle=light;g.fillRect(-2+hoodFold,-64,2,10);g.fillRect(-4+hoodFold,-59,6,1);
    if(eye==='closed'){g.fillRect(-8,-47,3,1);g.fillRect(-2,-47,3,1);}
    else{g.fillRect(-8,-48,3,eye==='wide'?3:2);g.fillRect(-2,-48,3,eye==='wide'?3:2);}
    g.fillStyle=fabric.cape;g.fillRect(-7,-45,7,1);
  }else if(skin==='sovereign'){
    shape(g,[[-10,-40],[-11,-49],[-7,-54],[2,-54],[8,-49],[7,-40],[2,-38],[-6,-38]],light);
    shape(g,[[-8,-41],[-9,-48],[-6,-52],[1,-52],[6,-48],[5,-41],[1,-39],[-5,-39]],dark);
    g.fillStyle=light;
    if(eye==='closed'){g.fillRect(-8,-47,3,1);g.fillRect(-2,-47,3,1);}
    else{g.fillRect(-8,-48,3,eye==='wide'?3:2);g.fillRect(-2,-48,3,eye==='wide'?3:2);}
    shape(g,[[-11,-53],[-12,-63],[-7,-58],[-5,-66],[-2,-59],[1,-68],[4,-59],[7,-65],[10,-53]],light);
    g.fillStyle=dark;g.fillRect(-9,-55,17,1);g.fillRect(-1,-63,1,3);
  }else if(skin==='revenant'){
    shape(g,[[-12,-40],[-13,-49],[-9,-57],[0,-60],[9+hoodFold,-56],[12+hoodFold,-48],[10,-40],[4,-38],[-6,-38]],light);
    shape(g,[[-10,-41],[-11,-49],[-8,-55],[0,-57],[7+hoodFold,-54],[10+hoodFold,-47],[8,-41],[3,-39],[-5,-39]],dark);
    shape(g,[[-10,-45],[-9,-52],[-5,-55],[0,-55],[3,-51],[3,-44],[1,-40],[-7,-40]],light);
    g.fillStyle=dark;
    g.fillRect(-9,-50,3,eye==='closed'?1:3);g.fillRect(-3,-50,3,eye==='closed'?1:3);
    g.fillRect(-5,-46,1,2);g.fillRect(-7,-42,6,mouth==='open'?2:1);
    for(const tx of [-6,-4,-2])g.fillRect(tx,-43,1,3);
  }else{
    shape(g,[[-11,-41],[-13,-46],[-11,-52],[-7,-56],[-1,-58],[5+hoodFold,-55],[9+hoodFold,-49],[10,-43],[6,-38],[-2,-37]],light);
    shape(g,[[1,-55],[5,-52],[7,-47],[8,-43],[4,-40],[0,-39],[3,-44]],fabric.tunic);
    shape(g,[[-10,-46],[-8,-50],[-4,-53],[-1,-50],[4,-47],[3,-43],[-2,-40],[-8,-42]],dark);
    drawSteppedEyes();
    shape(g,[[-11,-41],[-5,-39],[5,-40],[10,-37],[12+tail,-35],[10+Math.round(tail*.7),-32],[3,-34],[-8,-36],[-13,-38]],light);
    shape(g,[[-10,-39],[-5,-37],[5,-38],[8+Math.round(tail*.5),-36],[1,-36],[-7,-37]],dark);
    g.fillStyle=dark;g.fillRect(-2,-35,1,2);
  }
  g.restore();
  // Gloved hand and light source (detaches and tumbles when dropped during a fall or impact).
  const pull=p.pull+(d?.pull||0);
  g.translate(pull,p.arm);
  shape(g,[[-8,-37],[-12,-35],[-15,-30],[-21,-35],[-24,-33],[-22,-29],[-14,-26],[-8,-29],[-4,-34]],dark);
  shape(g,[[-8,-36],[-11,-34],[-14,-29],[-20,-33],[-21,-30],[-14,-28],[-9,-30],[-6,-34]],sleeveFill);
  g.fillStyle=light;g.fillRect(-21,-34,2,4);
  shape(g,[[-26,-38],[-22,-38],[-20,-35],[-21,-31],[-25,-31],[-27,-34]],light);
  shape(g,[[-25,-37],[-22,-37],[-21,-35],[-22,-32],[-24,-32],[-26,-34]],dark);
  g.save();
  if(d?.dropTorch){
    g.translate(-24+(d.torchX||0),-40+(d.torchY||0));
    if(d.torchRot)g.rotate(d.torchRot);
    g.translate(24,40);
  }
  const flame=torchPose(time,d?.fx==='pull'?1:(options.torchWind||0),reduced),bend=flame.bend;
  const fs=d?.flameScale??1;
  if(skin==='pilgrim'){
    g.fillStyle=dark;g.fillRect(-25,-53,2,24);g.fillStyle=light;g.fillRect(-25,-52,1,21);
    g.fillRect(-31,-54,8,2);g.fillRect(-31,-52,1,4);
    const lSway=reduced?0:Math.round(Math.sin(time*4.5)*.9+Math.min(2,(options.speed||0)*.18));
    g.save();g.translate(-31,-48);if(lSway)g.rotate(lSway*.07);g.translate(31,48);
    g.fillStyle=light;g.fillRect(-34,-48,7,1);g.fillRect(-35,-47,9,1);g.fillRect(-35,-46,9,9);
    g.fillStyle=dark;g.fillRect(-34,-45,7,7);
    if(fs>.22){
      g.fillStyle=light;g.fillRect(-33,-44,5,fs>.5?5:3);
      g.fillStyle=dark;g.fillRect(-31,-45,1,7);
      if(!reduced&&flame.frame!==1){g.fillStyle=light;g.fillRect(-38,-43,1,1);g.fillRect(-28,-49,1,1);}
    }
    g.fillStyle=light;g.fillRect(-34,-37,7,2);
    g.restore();
  }else if(skin==='knight'){
    g.fillStyle=dark;g.fillRect(-25,-47,3,18);g.fillStyle=light;g.fillRect(-25,-45,1,14);
    shape(g,[[-29,-53],[-18,-53],[-20,-47],[-27,-47]],light);
    g.fillStyle=dark;g.fillRect(-27,-52,7,4);
    g.fillStyle=light;g.fillRect(-26,-52,1,4);g.fillRect(-22,-52,1,4);
    if(fs>.22){
      const fh=Math.max(4,Math.round(12*fs));
      shape(g,[[-28,-54],[-29,-54-Math.round(fh*.35)],[-25+Math.round(bend*.5),-54-fh+flame.frame],[-22,-54-Math.round(fh*.5)],[-20+bend,-54-fh-1+(flame.frame^1)],[-18,-54-Math.round(fh*.35)],[-19,-54]],light);
      if(fs>.45)shape(g,[[-25,-55],[-24,-55-Math.round(fh*.4)],[-21,-55-Math.round(fh*.2)],[-22,-54]],dark);
    }
  }else if(skin==='mask'){
    g.fillStyle=light;g.fillRect(-24,-46,2,18);g.fillRect(-29,-47,12,2);g.fillRect(-29,-49,1,3);g.fillRect(-18,-49,1,3);
    g.fillRect(-30,-54,3,5);g.fillRect(-25,-57,3,10);g.fillRect(-19,-54,3,5);
    g.fillStyle=dark;g.fillRect(-29,-53,1,4);g.fillRect(-24,-56,1,8);g.fillRect(-18,-53,1,4);
    if(fs>.22){
      g.fillStyle=light;
      const f1=reduced?0:(flame.frame===0?1:0),f2=reduced?0:(flame.frame===1?1:0),f3=reduced?0:(flame.frame===2?1:0);
      for(const [fx,fy,df] of [[-29,-55,f1],[-24,-58,f2],[-18,-55,f3]]){
        const h=Math.max(2,Math.round((4+df)*fs));
        g.fillRect(fx+Math.round(bend*.25),fy-h,1,h);g.fillRect(fx-1,fy-2,3,2);
      }
    }
  }else if(skin==='stargazer'){
    g.fillStyle=dark;g.fillRect(-24,-49,2,22);g.fillStyle=light;g.fillRect(-24,-48,1,20);
    shape(g,[[-24,-49],[-29,-52],[-31,-57],[-28,-63],[-25,-61],[-28,-57],[-26,-53],[-22,-51]],light);
    if(fs>.22){
      const pulse=reduced?0:(flame.frame===1?1:0),armL=Math.max(2,Math.round((5+pulse)*fs));
      g.fillStyle=light;
      g.fillRect(-24,-57-armL,1,armL*2+1);g.fillRect(-24-armL,-57,armL*2+1,1);
      g.fillRect(-25,-58,3,3);g.fillStyle=dark;g.fillRect(-24,-57,1,1);
      if(!reduced){g.fillStyle=light;g.fillRect(-21+pulse,-63,1,1);g.fillRect(-27,-65+pulse,1,1);}
    }
  }else if(skin==='shade'){
    if(fs>.22){
      const bobF=reduced?0:Math.round(Math.sin(time*5)*1.5),fh=Math.max(5,Math.round(18*fs));
      shape(g,[[-24,-43+bobF],[-28,-43-Math.round(fh*.28)+bobF],[-26+Math.round(bend*.5),-43-Math.round(fh*.65)+bobF],[-23+bend,-43-fh+flame.frame+bobF],[-20+Math.round(bend*.5),-43-Math.round(fh*.6)+bobF],[-19,-43-Math.round(fh*.25)+bobF],[-22,-43+bobF]],light);
      if(fs>.45)shape(g,[[-24,-46+bobF],[-25,-46-Math.round(fh*.35)+bobF],[-23,-46-Math.round(fh*.6)+bobF],[-22,-46-Math.round(fh*.2)+bobF]],dark);
    }
  }else if(skin==='plague'){
    const cSway=reduced?0:Math.round(Math.sin(time*4.2)*1+Math.min(2,(options.speed||0)*.18));
    g.save();g.translate(-25,-36);if(cSway)g.rotate(cSway*.08);g.translate(25,36);
    g.fillStyle=light;g.fillRect(-25,-39,1,12);
    shape(g,[[-29,-27],[-20,-27],[-22,-21],[-27,-21]],light);
    g.fillStyle=dark;g.fillRect(-27,-26,5,2);
    if(fs>.22){g.fillStyle=light;g.fillRect(-26,-26,3,2);}
    shape(g,[[-28,-28],[-24,-32],[-21,-28]],light);
    g.restore();
    if(fs>.22){
      g.fillStyle=light;
      for(let i=0;i<5;i++){
        const u=reduced?i/5:((time*.9+i/5)%1),sy=-34-Math.round(u*26*fs);
        const sx=-26+Math.round(Math.sin(u*8+i)*2.2+bend*.6);
        g.fillRect(sx,sy,u<.5?2:1,u<.7?2:1);
      }
    }
  }else if(skin==='jester'){
    g.fillStyle=dark;g.fillRect(-25,-50,2,22);g.fillStyle=light;g.fillRect(-25,-49,1,20);
    g.fillRect(-28,-50,7,2);
    shape(g,[[-28,-51],[-30,-55],[-27,-60],[-22,-60],[-19,-55],[-21,-51]],light);
    shape(g,[[-26,-53],[-27,-56],[-24,-58],[-22,-55]],dark);
    if(fs>.22){
      g.fillStyle=light;
      const pulse=reduced?0:(flame.frame===1?1:0);
      g.fillRect(-29,-62-pulse,2,2);g.fillRect(-20,-62-pulse,2,2);g.fillRect(-24,-64-pulse,1,2);
    }
  }else if(skin==='mothborn'){
    g.fillStyle=light;g.fillRect(-27,-52,7,2);g.fillRect(-29,-50,11,12);
    g.fillStyle=dark;g.fillRect(-28,-49,9,10);
    if(fs>.22){
      const fl=reduced?0:Math.round(Math.sin(time*8)*1);
      g.fillStyle=light;g.fillRect(-26+fl,-47,5,5);g.fillStyle=dark;g.fillRect(-24+fl,-45,1,1);
      g.fillStyle=light;g.fillRect(-27,-41-fl,2,1);g.fillRect(-21,-43+fl,1,2);
      if(!reduced&&flame.frame!==0){g.fillRect(-32,-46,1,1);g.fillRect(-16,-48,1,1);g.fillRect(-24,-56,1,1);}
    }
  }else if(skin==='bellkeeper'){
    g.fillStyle=dark;g.fillRect(-24,-47,2,20);g.fillStyle=light;g.fillRect(-24,-46,1,18);
    shape(g,[[-24,-62],[-28,-59],[-30,-51],[-32,-48],[-16,-48],[-18,-51],[-20,-59]],light);
    shape(g,[[-24,-59],[-27,-56],[-28,-50],[-20,-50],[-21,-56]],dark);
    if(fs>.22){
      const ring=reduced?0:(flame.frame===1?1:0);
      g.fillStyle=light;g.fillRect(-26,-54,4,4);g.fillRect(-25+ring,-48,2,3);
      if(!reduced&&flame.frame!==2){
        g.fillRect(-34-ring,-55,1,4);g.fillRect(-14+ring,-55,1,4);
      }
    }
  }else if(skin==='sovereign'){
    g.fillStyle=light;g.fillRect(-25,-39,2,10);g.fillRect(-30,-40,12,2);
    const bh=Math.max(12,Math.round(30*fs));
    shape(g,[[-26,-40],[-26,-40-bh+4],[-24,-40-bh],[-22,-40-bh+4],[-22,-40]],light);
    g.fillStyle=dark;g.fillRect(-24,-40-bh+5,1,Math.max(4,bh-7));
    if(fs>.22&&!reduced){
      const gl=flame.frame===1?1:0;
      g.fillStyle=light;g.fillRect(-29-gl,-56,2,1);g.fillRect(-20+gl,-60,2,1);g.fillRect(-24,-43-bh-gl,1,2);
    }
  }else if(skin==='revenant'){
    g.fillStyle=dark;g.fillRect(-24,-49,2,22);g.fillStyle=light;g.fillRect(-24,-48,1,20);
    shape(g,[[-24,-48],[-30,-52],[-30,-58],[-28,-59],[-28,-53],[-24,-50],[-20,-53],[-20,-59],[-18,-58],[-18,-52]],light);
    if(fs>.22){
      const bobW=reduced?0:Math.round(Math.sin(time*5.5)*1);
      shape(g,[[-26,-53+bobW],[-27,-57+bobW],[-24,-60+bobW],[-21,-57+bobW],[-22,-53+bobW]],light);
      g.fillStyle=dark;g.fillRect(-24,-56+bobW,1,1);
      g.fillStyle=light;g.fillRect(-24,-63+bobW,1,2);g.fillRect(-27,-62-bobW,1,2);g.fillRect(-21,-64+bobW,1,2);
    }
  }else{
    g.fillStyle=dark;g.fillRect(-25,-48,3,17);g.fillStyle=light;g.fillRect(-25,-46,1,12);g.fillRect(-27,-49,7,2);
    if(fs>.22){
      const fh=Math.max(4,Math.round(14*fs)),fw=Math.max(2,Math.round(4*fs));
      shape(g,[[-25,-50],[-23-fw,-50-Math.round(fh*.3)],[-23-Math.round(fw*.7)+Math.round(bend*.5),-50-Math.round(fh*.6)],[-23+bend,-50-fh+flame.frame],[-23+Math.round(fw*.7)+Math.round(bend*.5),-50-Math.round(fh*.55)],[-23+fw,-50-Math.round(fh*.3)],[-20,-50]],light);
      if(fs>.45)shape(g,[[-23,-51],[-25,-54],[-22+Math.round(bend*.4),-50-Math.round(fh*.55)],[-22,-53]],dark);
    }
  }
  if(d?.fx==='tumble'||d?.fx==='sparks'){
    g.fillStyle=light;
    const u=d.u;
    for(let i=0;i<4;i++){
      const ang=i*1.6+u*4,r=4+u*12;
      g.fillRect(Math.round((d.fx==='sparks'?-3:-23)+Math.cos(ang)*r),Math.round((d.fx==='sparks'?-31:-56)+Math.sin(ang)*r),2,1);
    }
  }
  g.restore();
  // Crisp 1-bit reaction accents for non-impact defeats (bell shock, ghost shiver, sleeper glare).
  if(d?.fx==='shock'){
    g.fillStyle=light;
    const r=13+Math.round(d.u*9);
    for(const s of [-1,1]){g.fillRect(s*r-1,-52,2,2);g.fillRect(s*(r+3),-46,2,2);g.fillRect(s*r,-40,2,2);}
  }else if(d?.fx==='shiver'){
    g.fillStyle=light;
    for(const s of [-1,1])g.fillRect(s*15,-52+Math.round(Math.sin(d.u*28+s)*3),1,5);
  }else if(d?.fx==='glare'){
    g.fillStyle=light;
    for(const [gx,gy] of [[-14,-61],[12,-60],[-15,-45],[14,-44]])g.fillRect(gx,gy,2,1);
  }
  if(!reduced&&!d&&!options.flat){
    const speed=Math.abs(options.speed||0),wind=Math.max(0,options.torchWind||0);
    g.fillStyle=light;
    // Motion sparks trigger on brisk taps (>2.5) as well as fast swipes, scaling count and trail length.
    if(options.motion&&speed>2.5){
      const count=Math.min(7,3+Math.floor(speed/3));
      const reach=Math.min(38,speed*2.4+10+bend*2);
      for(let i=0;i<count;i++){
        const u=(time*(1.8+i*.12)+i/count)%1;
        const sx=-23+Math.round(u*reach+bend*.6);
        const sy=Math.round(-61-u*(12+i%3*3)+Math.sin(i*2.1+time*9)*2);
        g.fillRect(sx,sy,u<.32&&i%2===0?2:1,1);
      }
    }else{
      // Gentle rising embers while standing still or in strong tower drafts.
      const count=wind>.45?3:2;
      for(let i=0;i<count;i++){
        const u=(time*(.65+wind*.45)+i*.47)%1;
        if(u>.72)continue;
        const sx=-23+Math.round(bend*(.6+u*1.6)+Math.sin(time*4+i*3)*1.8);
        const sy=Math.round(-63-u*(11+wind*6));
        g.fillRect(sx,sy,1,1);
      }
    }
  }
  g.restore();
}
