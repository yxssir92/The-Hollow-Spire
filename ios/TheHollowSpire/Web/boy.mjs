import { STEP_TIME } from './game-core.mjs?v=03ddb0913863';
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
function solveLeg(hip,foot){
  const ankle={x:foot.x+1,y:foot.y-3},dx=ankle.x-hip.x,dy=ankle.y-hip.y;
  const a=10.5,b=11,d=Math.max(.1,Math.min(a+b-.01,Math.hypot(dx,dy)));
  const along=(a*a-b*b+d*d)/(2*d),bend=Math.sqrt(Math.max(0,a*a-along*along)),length=Math.max(.1,Math.hypot(dx,dy));
  const knee={x:Math.round(hip.x+dx/length*along-dy/length*bend),y:Math.round(hip.y+dy/length*along+dx/length*bend)};
  return {hip,knee,ankle,foot};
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
export function boyPose({time=0,motion=null,distance,emotion='shy',speed=0,reduced=false,climbing=true,idleAge=0,edge=false,seat=0,sleep=0}={}){
  const active=!!motion,t=motion?Math.max(0,Math.min(1,motion.elapsed/(motion.duration||STEP_TIME))):0;
  const travelled=distance??(motion?Math.abs(motion.from)+(motion.to>=motion.from?1:-1)*t:0);
  const cycle=active?((travelled/2)%1+1)%1:0;
  // Sixteen clear pixel poses per two-step cycle, driven by actual travel.
  const phase=active?Math.floor(cycle*16)/16:0,angle=phase*TAU;
  const effort=Math.min(1,Math.abs(speed)/12),wind=reduced?0:[0,1,1,0,-1,0][Math.floor(time*6)%6];
  const still=!active&&!reduced&&!seat;
  const balance=still&&edge?Math.max(0,Math.sin(idleAge*4)):0;
  const bob=active&&!reduced?Math.round((climbing?1.6:1)*Math.cos(angle*2)):still?-Math.round(Math.sin(time*2)):0;
  const reach=4.5+effort*1.2,height=(climbing?10:5)+effort*2;
  function leg(offset,hx){
    if(!active){
      const lift=offset?Math.round(balance*3):0;
      return {...solveLeg({x:hx,y:-20},{x:hx+(offset?-4+lift:3),y:(climbing&&offset?-7:0)-lift}),lift};
    }
    const p=(phase+offset)%1,stance=p<.5,s=(p-.5)*2;
    const span=offset?reach*.75:reach;
    const x=stance?-span+p*4*span:span-2*span*s;
    const lift=stance?0:Math.sin(s*Math.PI)*height;
    return {...solveLeg({x:hx,y:-20+bob},{x:Math.round(hx+x),y:-Math.round(lift)}),lift:Math.round(lift)};
  }
  const near=leg(0,2),far=leg(.5,-3);
  const pose={near,far,rest:idlePose(idleAge,active,emotion,reduced),leftLift:far.lift,rightLift:near.lift,bob,phase,
    lean:active?Math.round(-1-effort):Math.round(balance*2),
    pull:emotion==='scared'?5:emotion==='nervous'?3:0,arm:active&&!reduced?Math.round(Math.sin(angle)*1):0,
    hood:reduced?1:Math.min(5,1+Math.floor(Math.abs(speed)/9))+wind,
    hem:wind+(active&&!reduced?Math.round(Math.sin(angle-.5)*2+effort*4):0),
    bag:active&&!reduced?Math.round(Math.sin(angle-.6)*1.5):wind,
    crouch:emotion==='scared'?2:0,eye:emotion==='scared'?'wide':emotion==='relieved'?'closed':'down',
    mouth:emotion==='scared'?'open':emotion==='relieved'?'sigh':'small'};
  const seated=active?0:Math.max(0,Math.min(1,seat)),asleep=seated*Math.max(0,Math.min(1,sleep));
  if(!reduced&&emotion==='shy'&&time%4.7>4.56)pose.eye='closed';
  if(edge)pose.rest={kind:'none',amount:0};
  if(seated){
    const mix=(a,b)=>Math.round(a+(b-a)*seated);
    for(const [leg,dx] of [[near,0],[far,-6]])for(const [joint,target] of Object.entries({hip:{x:2+dx,y:-20},knee:{x:-8+dx,y:-17},ankle:{x:-10+dx,y:-14},foot:{x:-14+dx,y:-12}})){
      leg[joint]={x:mix(leg[joint].x,target.x),y:mix(leg[joint].y,target.y)};
    }
    pose.rest={kind:'none',amount:0};pose.hem=Math.round(-3*seated);pose.lean=Math.round(-seated);pose.crouch=0;
  }
  pose.seatDrop=Math.round(seated*12);pose.headNod=Math.round(asleep*(2+(reduced?0:Math.sin(time*.7)*.7)));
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
    const make=sparse=>{
      const tile=document.createElement('canvas');tile.width=tile.height=4;const c=tile.getContext('2d');c.fillStyle=dark;c.fillRect(0,0,4,4);c.fillStyle=light;
      for(let y=0;y<4;y++)for(let x=0;x<4;x++)if(sparse?(x+y*3)%4===0:(x+y*3)%4!==0)c.fillRect(x,y,1,1);
      return g.createPattern(tile,'repeat');
    };
    textures.set(g,{tunic:make(false),cape:make(true)});
  }
  return textures.get(g);
}
function rearLeg(g,p,cloth,light,dark){
  // Slight three-quarter separation reveals the second limb. Draw it first so
  // the near leg and coat still overlap it naturally when the feet cross.
  const leg=p.far,f=leg.foot;
  segment(g,leg.hip,leg.knee,5,light);segment(g,leg.hip,leg.knee,3,cloth);
  segment(g,leg.knee,leg.ankle,4,light);segment(g,leg.knee,leg.ankle,2,dark);
  shape(g,[[f.x-2,f.y-4],[f.x+2,f.y-3],[f.x+2,f.y],[f.x-5,f.y],[f.x-5,f.y-2]],light);
  shape(g,[[f.x-1,f.y-3],[f.x+1,f.y-2],[f.x+1,f.y-1],[f.x-4,f.y-1]],dark);
}
function frontLeg(g,p,cloth,light,dark){
  const leg=p.near;
  segment(g,leg.hip,leg.knee,7,dark);segment(g,leg.hip,leg.knee,5,cloth);
  // One tall boot and a small knee pad establish the foreground leg clearly.
  segment(g,leg.knee,leg.ankle,6,light);segment(g,leg.knee,leg.ankle,4,dark);
  const k=leg.knee;shape(g,[[k.x-2,k.y-2],[k.x+1,k.y-2],[k.x+2,k.y+1],[k.x-1,k.y+2],[k.x-3,k.y]],light);
  const f=leg.foot;
  shape(g,[[f.x-2,f.y-4],[f.x+3,f.y-3],[f.x+3,f.y],[f.x-5,f.y],[f.x-5,f.y-2]],light);
  shape(g,[[f.x-1,f.y-3],[f.x+2,f.y-2],[f.x+2,f.y],[f.x-4,f.y],[f.x-3,f.y-1]],dark);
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
  const set=(leg,hip,foot)=>Object.assign(leg,solveLeg(hip,foot));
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
  const {x,y,time=0,emotion='shy',reduced=false}=options,d=reduced?null:options.deathState,p=deathLegs(options.pose??boyPose(options),d),fabric=options.flat?{tunic:light,cape:dark}:weave(g,light,dark);
  const eye=d?.eye??p.eye,mouth=d?.mouth??p.mouth,crouch=p.crouch+(d?.crouch||0);
  g.save();g.translate(Math.round(x),Math.round(y)+p.seatDrop);
  if(d?.tilt){g.translate(0,-24);g.rotate(d.tilt);g.translate(0,24);}
  rearLeg(g,p,fabric.cape,light,dark);frontLeg(g,p,fabric.tunic,light,dark);
  g.translate(p.lean+(emotion==='scared'?1:0),p.bob+crouch);
  const sway=reduced?0:Math.max(-2,Math.min(7,options.cloakSway||0));
  const gathered=p.rest.kind==='coat'?p.rest.amount:0;
  const hem=p.hem+Math.round(sway)-Math.round(gathered*3)+(d?.hem||0),fold=p.bag+Math.round(sway*.3)-Math.round(gathered);
  // Narrow, layered travelling cloak; its lower folds cover the rear thigh.
  shape(g,[[3,-40],[10,-37],[13+fold,-29],[12,-21],[19+hem,-9],[9,-11],[5,-15],[1,-20]],light);
  shape(g,[[5,-38],[9,-36],[11+fold,-29],[10,-21],[16+hem,-11],[10,-13],[7,-17],[3,-21]],fabric.cape);
  shape(g,[[7,-34],[9,-28],[8,-20],[12+hem,-13],[10,-15],[7,-22]],dark);
  // A fitted tunic, split skirt and a hanging strap frame both moving legs.
  shape(g,[[-9,-39],[3,-40],[8,-34],[7,-25],[9,-15],[3,-13],[-1,-17],[-5,-14],[-10,-16],[-7,-25],[-11,-32]],light);
  shape(g,[[-7,-37],[2,-38],[6,-33],[5,-25],[7,-16],[3,-15],[-1,-20],[-5,-16],[-8,-17],[-5,-25],[-9,-32]],fabric.tunic);
  // The free hand briefly gathers the coat, warms by the torch, or clutches the hood on fatal toll.
  if(d?.cover){
    const hand={x:4,y:-47},elbow={x:11,y:-36};
    segment(g,{x:6,y:-35},elbow,6,dark);segment(g,elbow,hand,5,light);segment(g,elbow,hand,3,fabric.tunic);
    shape(g,[[hand.x-2,hand.y-2],[hand.x+2,hand.y-2],[hand.x+2,hand.y+2],[hand.x-2,hand.y+2]],light);
  }else if(p.rest.amount>.3&&(p.rest.kind==='coat'||p.rest.kind==='warm')){
    const hand=p.rest.kind==='warm'?{x:-19,y:-44}:{x:3,y:-37},elbow={x:8,y:-28};
    segment(g,{x:6,y:-35},elbow,6,dark);segment(g,elbow,hand,5,light);segment(g,elbow,hand,3,fabric.tunic);
    shape(g,[[hand.x-2,hand.y-2],[hand.x+2,hand.y-2],[hand.x+2,hand.y+2],[hand.x-2,hand.y+2]],light);
    g.fillStyle=dark;g.fillRect(hand.x-1,hand.y-1,2,2);
  }else{
    shape(g,[[5,-35],[8,-33],[10,-25],[9,-20],[5,-21],[6,-26],[3,-31]],dark);
    g.fillStyle=light;g.fillRect(7,-27,3,2);g.fillStyle=dark;g.fillRect(7,-24,3,5);
  }
  // Diagonal shoulder strap and a dark waist belt with one pale buckle.
  shape(g,[[-7,-37],[-4,-38],[6,-29],[4,-27]],dark);
  g.fillStyle=light;g.fillRect(-3,-33,1,2);g.fillRect(1,-30,2,1);
  shape(g,[[-8,-25],[7,-25],[7,-21],[-8,-21]],dark);
  g.fillStyle=light;g.fillRect(-4,-25,5,5);g.fillStyle=dark;g.fillRect(-3,-24,3,3);
  g.fillStyle=light;g.fillRect(4,-23,2,2);g.fillRect(5,-20,1,7);
  // Deep hood with a shadowed face.
  g.save();g.translate(0,p.headNod);
  if(p.rest.kind==='glance'&&p.rest.amount>.3){g.translate(-2,0);g.scale(-1,1);}
  if(p.rest.kind==='coat'&&p.rest.amount>.3)g.translate(0,-1);
  const hoodFold=reduced?0:Math.round((p.hood+(d?.hood||0)-1)*.35);
  shape(g,[[-11,-41],[-13,-46],[-11,-52],[-7,-56],[-1,-58],[5+hoodFold,-55],[9+hoodFold,-49],[10,-43],[6,-38],[-2,-37]],light);
  shape(g,[[1,-55],[5,-52],[7,-47],[8,-43],[4,-40],[0,-39],[3,-44]],fabric.tunic);
  shape(g,[[-10,-46],[-8,-50],[-4,-53],[-1,-50],[4,-47],[3,-43],[-2,-40],[-8,-42]],dark);
  // Mirrored, stepped white eyes.
  g.fillStyle=light;
  for(const [eyeX,mirror] of [[-8,false],[-2,true]]){
    if(eye==='closed'){g.fillRect(eyeX,-47,3,1);continue;}
    for(const [dx,dy] of [[0,0],[0,1],[1,1],[1,2],[2,2]])g.fillRect(eyeX+(mirror?2-dx:dx),-49+dy,1,1);
    if(eye==='wide')g.fillRect(eyeX,-48,3,2);
    if(emotion==='nervous')g.fillRect(eyeX,-51,3,1);
  }
  // A short white dash sits in the hood's shadow, below the eyes.
  if(mouth==='open'){
    g.fillRect(-5,-44,3,3);g.fillStyle=dark;g.fillRect(-4,-43,1,1);
  }else{
    g.fillRect(-5,-43,3,1);
    if(mouth==='sigh')g.fillRect(-12,-43,2,1);
  }
  // Broad scarf/cowl connects the hood to the shoulders without a long neck.
  shape(g,[[-11,-41],[-5,-39],[5,-40],[10,-37],[12,-35],[3,-34],[-8,-36],[-13,-38]],light);
  shape(g,[[-10,-39],[-5,-37],[5,-38],[8,-36],[1,-36],[-7,-37]],dark);
  g.fillStyle=dark;g.fillRect(-2,-35,1,2);
  g.restore();
  // Gloved hand and torch (detaches and tumbles when dropped during a fall or impact).
  const pull=p.pull+(d?.pull||0);
  g.translate(pull,p.arm);
  shape(g,[[-8,-37],[-12,-35],[-15,-30],[-21,-35],[-24,-33],[-22,-29],[-14,-26],[-8,-29],[-4,-34]],dark);
  shape(g,[[-8,-36],[-11,-34],[-14,-29],[-20,-33],[-21,-30],[-14,-28],[-9,-30],[-6,-34]],fabric.tunic);
  g.fillStyle=light;g.fillRect(-21,-34,2,4);
  shape(g,[[-26,-38],[-22,-38],[-20,-35],[-21,-31],[-25,-31],[-27,-34]],light);
  shape(g,[[-25,-37],[-22,-37],[-21,-35],[-22,-32],[-24,-32],[-26,-34]],dark);
  g.save();
  if(d?.dropTorch){
    g.translate(-24+(d.torchX||0),-40+(d.torchY||0));
    if(d.torchRot)g.rotate(d.torchRot);
    g.translate(24,40);
  }
  g.fillStyle=dark;g.fillRect(-25,-48,3,17);g.fillStyle=light;g.fillRect(-25,-46,1,12);g.fillRect(-27,-49,7,2);
  const flame=torchPose(time,d?.fx==='pull'?1:(options.torchWind||0),reduced),bend=flame.bend;
  const fs=d?.flameScale??1;
  if(fs>.22){
    const fh=Math.max(4,Math.round(14*fs)),fw=Math.max(2,Math.round(4*fs));
    shape(g,[[-25,-50],[-23-fw,-50-Math.round(fh*.3)],[-23-Math.round(fw*.7)+Math.round(bend*.5),-50-Math.round(fh*.6)],[-23+bend,-50-fh+flame.frame],[-23+Math.round(fw*.7)+Math.round(bend*.5),-50-Math.round(fh*.55)],[-23+fw,-50-Math.round(fh*.3)],[-20,-50]],light);
    if(fs>.45)shape(g,[[-23,-51],[-25,-54],[-22+Math.round(bend*.4),-50-Math.round(fh*.55)],[-22,-53]],dark);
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
