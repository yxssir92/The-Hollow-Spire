import { hazardAt, hazardsAround, retractGroupAt, seeded, restAreaAt, nearRestArea, pathElevation } from './game-core.mjs?v=247543814c23';
export const ANGLE=.17, RISE=11, WALL_RADIUS=54, MOUNT_RADIUS=56, INNER_RADIUS=54, OUTER_RADIUS=82, WALK_RADIUS=69,REST_RADIUS=104;
const ZONES=[
  {start:0,id:'damp',name:'The Forgotten Halls',wind:.08},
  {start:100,id:'gallery',name:'The Hollow Gallery',wind:.12},
  {start:200,id:'roots',name:'The Overgrowth',wind:.18},
  {start:500,id:'ice',name:'The Frozen Stair',wind:.3},
  {start:1000,id:'clouds',name:'Above the Clouds',wind:.69},
  {start:2000,id:'stars',name:'The Silent Observatory',wind:.22},
  {start:5000,id:'void',name:'The Endless Void',wind:.46}
];
export function towerZone(step){
  for(let i=ZONES.length-1;i>0;i--)if(step>=ZONES[i].start)return ZONES[i];
  return ZONES[0];
}
// Wall rows use physical height, which omits the flat walk across each bench.
export function masonryZone(height){
  for(let i=ZONES.length-1;i>0;i--)if(height>=ZONES[i].start-4*(i-1))return ZONES[i];
  return ZONES[0];
}
export function blendedMasonryZone(height,seed=.5){
  for(let i=ZONES.length-1;i>0;i--){
    const boundary=ZONES[i].start-4*(i-1);
    if(height>=boundary+6)return ZONES[i];
    if(height>boundary-6){
      const mix=(height-(boundary-6))/12;
      return seed<mix?ZONES[i]:ZONES[i-1];
    }
  }
  return ZONES[0];
}
export function regionMix(step,id){
  const i=ZONES.findIndex(z=>z.id===id);
  const a=i?step-ZONES[i].start+6:12,b=(ZONES[i+1]?.start??Infinity)-step+6;
  return Math.max(0,Math.min(1,a/12,b/12));
}
export function torchWind(position,time,features){
  let opening=0,shelter=0;
  for(const f of features){
    const near=Math.max(0,1-Math.abs(f.n-position)/5.5);
    if(['normal','ghost','watcher'].includes(f.kind))opening=Math.max(opening,near*(f.variant==='broken'?.85:.6));
    if(f.kind==='arch'||f.kind==='sealed'||f.kind==='rest')shelter=Math.max(shelter,near);
  }
  const gust=.72+.28*Math.sin(time*.85+position*.035);
  const wind=ZONES.reduce((v,z)=>v+z.wind*regionMix(position,z.id),0);
  return Math.min(1,(wind+opening)*gust)*(1-shelter*.82);
}
// Quiet stretches tighten and release the helix smoothly; cumulative angle is
// shared by the treads, wall rotation, actor and mounted objects.
export function pathAngle(step){
  if(step<=160)return step*ANGLE;
  const phase=(step-160)%192;
  return step*ANGLE+(phase<96?.32*(1-Math.cos(phase*Math.PI/48)):0);
}
export function stairStyleAt(n,layout=null){
  if(n<160||nearRestArea(n,8)||hazardsAround(n,3,3,layout).length)return {outer:OUTER_RADIUS,broken:false};
  const s=layout?.decorSeed||0;
  const worn=Math.floor((n-160+(s%48))/48)%2===1;
  return {outer:worn?82+Math.floor(seeded(n+801+s)*6):OUTER_RADIUS,broken:worn&&seeded(n+86+s)>.35};
}
export class SkyFade {
  constructor(){this.reset();}
  reset(){this.time=null;this.value=0;}
  update(time,target,reduced=false){
    if(this.time===null||time<this.time){this.value=0;this.time=time;}
    const dt=Math.max(0,time-this.time);this.time=time;
    this.value=reduced?target:target>=this.value?target:Math.max(target,this.value-dt/.7);
    return this.value;
  }
}
export class ScreenShake {
  constructor(){this.reset();}
  reset(){this.time=null;this.strength=0;this.duration=0;this.elapsed=0;}
  trigger(strength=1.5,duration=.18){
    if(!Number.isFinite(strength)||!Number.isFinite(duration)||strength<=0||duration<=0)return;
    const active=this.duration>0?this.strength*(1-Math.min(1,this.elapsed/this.duration)):0;
    if(strength>=active){this.strength=Math.min(3,strength);this.duration=duration;this.elapsed=0;}
  }
  sample(time,reduced=false){
    if(this.time===null||time<this.time){this.time=time;return {x:0,y:0};}
    const dt=Math.min(.1,Math.max(0,time-this.time));this.time=time;
    if(reduced||this.strength<=0||this.duration<=0)return {x:0,y:0};
    this.elapsed+=dt;
    if(this.elapsed>=this.duration){this.strength=0;return {x:0,y:0};}
    const decay=(1-this.elapsed/this.duration)**2,amp=this.strength*decay;
    return {x:Math.round(Math.sin(this.elapsed*74)*amp)||0,y:Math.round(Math.cos(this.elapsed*91)*amp)||0};
  }
}
export function footstepEnvironment(position,layout=null){
  if(nearRestArea(position,1))return 'open';
  if(wallFeaturesAround(position,3,3,layout).some(f=>f.kind==='arch'))return 'arch';
  const id=towerZone(position).id;
  return id==='gallery'||id==='ice'||id==='void'?id:'stone';
}
export function quietMoment(features,position,time,layout=null,reduced=false){
  if(reduced||hazardsAround(position,4,4,layout).length||nearRestArea(position,5))return null;
  const feature=features.filter(f=>f.n>=24&&['normal','arch','mural','sconce'].includes(f.kind)&&(f.kind!=='normal'||!features.some(other=>other.kind==='arch'&&Math.abs(other.n-f.n)<6))&&Math.abs(f.n-position)<7&&!hazardsAround(f.n,4,4,layout).length).sort((a,b)=>Math.abs(a.n-position)-Math.abs(b.n-position))[0];
  if(!feature)return null;
  const phase=(time+seeded(feature.n+901)*56)%56,duration=feature.kind==='normal'?2.8:2;
  if(phase>=duration)return null;
  return {n:feature.n,kind:feature.kind==='normal'?'shadow':'dust',progress:phase/duration,amount:Math.sin(phase/duration*Math.PI)};
}
// Angle and elevation are separate. A tread spans angles but stays at ONE
// elevation; only its vertical riser connects it to the neighbouring tread.
export function projectSurface(angleStep,elevation,camera,height,radius=WALK_RADIUS){
  const theta=.78-(pathAngle(angleStep)-pathAngle(camera));
  return {x:92+Math.sin(theta)*radius,y:height*.665-(pathElevation(elevation)-pathElevation(camera))*RISE+(Math.cos(theta)*radius-Math.cos(.78)*WALK_RADIUS)*.18,z:Math.cos(theta),theta,front:Math.cos(theta)>=0};
}
export const projectStep=(n,camera,height,radius=WALK_RADIUS)=>projectSurface(n,n,camera,height,radius);
export function treadGeometry(n,camera,height,extension=1,layout=null){
  const p=(a,e,r)=>projectSurface(a,e,camera,height,r);
  const outer=INNER_RADIUS+((restAreaAt(n)?REST_RADIUS:stairStyleAt(n,layout).outer)-INNER_RADIUS)*Math.max(0,Math.min(1,extension));
  const lower=a=>{const q=p(a,n,outer);return {...q,y:q.y+RISE*.8};};
  return {
    top:[p(n-.5,n,INNER_RADIUS),p(n+.5,n,INNER_RADIUS),p(n+.5,n,outer),p(n-.5,n,outer)],
    riser:[p(n-.5,n,INNER_RADIUS),p(n-.5,n,outer),p(n-.5,n-1,outer),p(n-.5,n-1,INNER_RADIUS)],
    outer:[p(n-.5,n,outer),p(n+.5,n,outer),lower(n+.5),lower(n-.5)]
  };
}
export function carpetGeometry(n,camera,height,layout=null){
  if(retractGroupAt(n,layout))return null;
  const startTorn=!!retractGroupAt(n-1,layout),endTorn=!!retractGroupAt(n+1,layout);
  const riser=!startTorn&&pathElevation(n)>pathElevation(n-1);
  const p=(a,e,r)=>projectSurface(a,e,camera,height,r),inner=INNER_RADIUS+4,outer=OUTER_RADIUS-3;
  const edge=(end,torn)=>Array.from({length:9},(_,i)=>{
    const rag=torn?[0,.14,.03,.22,.06,.18,0,.12,.03][i]:0;
    return p(n+(end?.475:-.475)+(end?-rag:rag),n,inner+(outer-inner)*i/8);
  });
  const a=edge(false,startTorn),b=edge(true,endTorn);
  return {top:[...a,...b.reverse()],startTorn,endTorn,
    riser:riser?[p(n-.5,n,inner),p(n-.5,n,outer),p(n-.5,n-1,outer),p(n-.5,n-1,inner)]:null,
    riserBorders:riser?[inner+1,outer-1].map(r=>[p(n-.5,n-.1,r),p(n-.5,n-.85,r)]):[],
    borders:[[p(n-.4,n,inner+1),p(n+.4,n,inner+1)],[p(n-.4,n,outer-1),p(n+.4,n,outer-1)]],
    motif:p(n,n,(inner+outer)/2)};
}
export function windowGeometry(n,camera,height,kind='normal'){
  const p=projectStep(n,camera,height,MOUNT_RADIUS);
  return { ...p, n, kind, sill:p.y-17, top:p.y-(kind==='watcher'?63:51), half:Math.max(2,Math.abs(p.z)*8) };
}
// Opposing slow layers, bounded positions and no randomly flickering texture.
export function skyClouds(time,width=240,reduced=false){
  const t=reduced?0:time;
  return [.24,.46,.72].flatMap((height,i)=>{
    const span=width+100,base=((t*[2.4,-1.7,1.1][i]+i*83)%span+span)%span-70;
    return [0,span].map(offset=>({x:base-offset,y:height,width:68+i*16,shade:56+i*14}));
  });
}
export function constellationCount(highest=100){
  return Math.min(10,2+Math.floor(Math.log10(Math.max(100,highest)/100)*3+.15));
}
export function visitorAppears(stop,layout=null){
  return stop>=200&&(stop===200||stop===500||(layout?layout.random(stop,73)<.24:false));
}
export function landingDetails(stop,layout=null){
  const major=stop>=1000&&Math.abs(Math.log10(stop)-Math.round(Math.log10(stop)))<1e-9;
  const r=layout?layout.random(stop,23):seeded(stop+937);
  return {major,remnant:r<.24?'scarf':r<.48?'lantern':r<.65?'skeleton':null};
}
export function restLandingGeometry(stop,camera,height){
  const anchor=projectStep(stop+2,camera,height,MOUNT_RADIUS),{x,y}=anchor,w=Math.max(4,Math.abs(anchor.z)*(landingDetails(stop).major?31:22));
  const opening=[[x-w,y-18],[x-w-1,y-65],[x-w+3,y-82],[x-w+1,y-95],[x-2,y-101],[x+w,y-95],[x+w-2,y-81],[x+w,y-18]];
  const at=(a,r,up=0)=>{const q=projectSurface(a,stop+2,camera,height,r);return {...q,y:q.y-up};};
  const a=stop+2.8,left=a-.85,right=a+.85;
  return {anchor,opening,seated:at(a,93),remnant:at(stop+4.1,61),moon:{x:x-w*.22,y:y-76,r:7},bench:{
    seat:[at(left,98,7),at(right,98,7),at(right,88,7),at(left,88,7)],
    front:[at(left,88,7),at(right,88,7),at(right,88,5),at(left,88,5)],
    back:[at(left,98,17),at(right,98,17),at(right,98,10),at(left,98,10)],
    legs:[left+.12,right-.12].map(t=>[at(t,93,7),at(t,93)])
  }};
}
function structureAt(n,layout=null){
  if(n<0)return null;
  const rest=restAreaAt(n);
  if(rest&&n===rest.n+2)return {n,kind:'rest',stop:rest.n};
  if(nearRestArea(n,7))return null;
  const kind=hazardAt(n,layout);
  if(kind==='ghost'||kind==='watcher')return {n,kind};
  const zoneId=towerZone(n).id;
  const archShift=layout?Math.floor(layout.random(1,51)*32):0;
  const winShift=layout?Math.floor(layout.random(2,52)*12):0;
  const arch=(n+archShift)%48===4||(n>=112&&(n-112+archShift)%160===0);
  const window=(n+winShift)%16===0,statue=zoneId==='gallery'&&(n+winShift)%16===8;
  if(!arch&&!window&&!statue)return null;
  const margin=arch?6:5;
  for(let k=n-margin;k<=n+margin;k++)if(hazardAt(k,layout)||retractGroupAt(k,layout))return null;
  if(statue)return {n,kind:'statue',variant:(layout?layout.random(n,53):seeded(n+313))>.45?'cracked':'intact'};
  return arch?{n,kind:'arch',variant:n>=112?'grand':'worn'}:{n,kind:'normal',variant:({gallery:'broken',roots:'ivy',stars:'observatory',void:'broken'})[zoneId]||'plain'};
}
const legacyStoryCache=new Map(),runStoryCaches=new WeakMap();
function storyForBand(band,layout=null){
  if(layout&&!runStoryCaches.has(layout))runStoryCaches.set(layout,new Map());
  const storyCache=layout?runStoryCaches.get(layout):legacyStoryCache;
  if(storyCache.has(band))return storyCache.get(band);
  let story=null;
  const start=layout?Math.floor(layout.random(band,61)*81):Math.floor(seeded(band+613)*81);
  const storyKind=['mural','sconce','sealed'][layout?Math.floor(layout.random(band,62)*3):band%3];
  // One quiet detail per 96-stair band. The coprime stride examines each
  // candidate once; its result never depends on the camera or visit order.
  const pick=preferRange=>{
    for(let i=0;i<81;i++){
      const n=band*96+8+(start+i*29)%81;
      if(n<16||nearRestArea(n,9))continue;
      if(preferRange&&band===0&&(n<28||n>84))continue;
      let clear=true;
      for(let k=n-4;k<=n+4;k++)if(hazardAt(k,layout)||retractGroupAt(k,layout)){clear=false;break;}
      if(!clear)continue;
      for(let k=n-5;k<=n+5;k++)if(structureAt(k,layout)){clear=false;break;}
      if(clear)return {n,kind:storyKind};
    }
    return null;
  };
  story=pick(true)||pick(false);
  if(storyCache.size>=128)storyCache.delete(storyCache.keys().next().value);
  storyCache.set(band,story);return story;
}
export function wallFeaturesAround(position,before=24,after=45,layout=null){
  const features=[],from=Math.max(0,Math.floor(position-before)),to=position+after;
  for(let n=from;n<=to;n++){
    const feature=structureAt(n,layout);if(feature)features.push(feature);
  }
  for(let band=Math.floor(from/96);band<=Math.floor(to/96);band++){
    const story=storyForBand(band,layout);if(story&&story.n>=from&&story.n<=to)features.push(story);
  }
  return features.sort((a,b)=>a.n-b.n);
}
export const SPEAR_HEIGHTS=[8,21,34,47];
// The mounting frame and all four shafts use the same radial plane.
export function spearGeometry(n,extension,camera,height){
  return SPEAR_HEIGHTS.map(h=>{
    const root=projectSurface(n,n,camera,height,MOUNT_RADIUS);
    const tip=projectSurface(n,n,camera,height,MOUNT_RADIUS+extension*33);
    return {root:{...root,y:root.y-h},tip:{...tip,y:tip.y-h}};
  });
}
