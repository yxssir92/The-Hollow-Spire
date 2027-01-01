export function dailyTower(date=new Date()){
  const day=date.toISOString().slice(0,10);
  return {day,seed:Number(day.replaceAll('-',''))};
}
export const STEP_TIME = .22;
export const GHOST_STILL_TIME = .85;
export const FRAME_INTERVAL_60 = 14.5;
export const FRAME_INTERVAL_30 = 30;
export const INTERSTITIAL_RUN_CADENCE = 3;
export const INTERSTITIAL_MIN_PLAY_SECONDS = 45;
export class AdPacer {
  constructor(){this.reset();}
  reset(){this.runsSinceAd=0;this.playSecondsSinceAd=0;}
  recordRun(playSeconds=0,{practice=false}={}){
    if(practice)return;
    this.runsSinceAd++;
    this.playSecondsSinceAd+=Math.max(0,Number.isFinite(playSeconds)?playSeconds:0);
  }
  shouldShow({adsRemoved=false,practice=false}={}){
    if(practice||adsRemoved)return false;
    return this.runsSinceAd>=INTERSTITIAL_RUN_CADENCE&&this.playSecondsSinceAd>=INTERSTITIAL_MIN_PLAY_SECONDS;
  }
  markShown(){this.runsSinceAd=0;this.playSecondsSinceAd=0;}
}
export class FramePacer {
  constructor(){this.reset();}
  reset(){this.last=null;}
  step(now,interval=FRAME_INTERVAL_60,force=false){
    if(!Number.isFinite(now))return {render:false,dt:0};
    if(this.last===null||now<this.last){this.last=now;return {render:true,dt:0};}
    const elapsed=now-this.last;
    if(!force&&elapsed<interval)return {render:false,dt:0};
    this.last=now;
    return {render:true,dt:Math.min(.08,elapsed/1000)};
  }
}
export function frameInterval({inside=false,arrivalPhase='title'}={}){
  return !inside&&arrivalPhase==='title'?FRAME_INTERVAL_30:FRAME_INTERVAL_60;
}
export function shouldKeepRunning({hidden=false,paused=false,inside=false,gamePhase='ready',arrivalPhase='title',finished=false,needsPaint=false,reducedMotion=false}={}){
  if(hidden)return false;
  if(needsPaint)return true;
  if(paused)return false;
  if(inside)return !((gamePhase==='dead'||gamePhase==='complete')&&finished);
  return !(arrivalPhase==='title'&&reducedMotion);
}
const DEATH_DETAILS={
  sleeper:['The sleeper woke','Take a few slow steps, then pause until the eyelid closes.'],
  bell:['The third toll','Stop before the third toll. Wait for the bell to go dark.'],
  spear:['Caught by the spears','Wait until all four spears are fully retracted. Then cross or retreat.'],
  ghost:['Frightened by a ghost','Stand still until the ghost in the window fades.'],
  watcher:['Caught by the watcher','Stand still. The masked watcher will lose interest.'],
  retract:['The stairs slipped away','Bare stone means sliding steps. Wait for the whole group to extend between the torn carpet edges.'],
  crumble:['The step crumbled','Cracked steps will not hold for long. Move on or take a step back.']
};
export function deathDetails(cause){const [title,advice]=DEATH_DETAILS[cause]||['The spire remains','Another ascent awaits.'];return {title,advice};}
export function runReflection(score,best){
  if(best<=0)return score>0?'Your first mark on the spire.':'Every ascent begins with one step.';
  if(score>best){const extra=score-best;return `${extra} ${extra===1?'step':'steps'} beyond your previous best.`;}
  if(score===best)return 'You matched your best. One more step next time.';
  const gap=best-score;return `${gap<=Math.max(20,best*.15)?'Only ':''}${gap} ${gap===1?'step':'steps'} from your best.`;
}
export const seeded = n => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
export function restStopsAround(position,before=0,after=0){
  if(!Number.isFinite(position))return [];
  const low=Math.max(100,position-Math.max(0,before)),high=Math.min(Number.MAX_SAFE_INTEGER,position+Math.max(0,after)),stops=[];
  for(let scale=100;scale<=high;scale*=10)for(const factor of [1,2,5]){
    const n=scale*factor;if(Number.isSafeInteger(n)&&n>=low&&n<=high)stops.push(n);
  }
  return stops.sort((a,b)=>a-b);
}
export function restAreaAt(step){
  const n=restStopsAround(step,4,0)[0];return n===undefined?null:{n,from:n,to:n+4};
}
export function nearRestArea(step,margin=0){
  return restStopsAround(step,4+margin,margin).length>0;
}
// Four walking segments on a landing do not add height. Subsequent stairs
// continue at a normal rise, without a tall jump at either end of the platform.
export function pathElevation(step){
  if(!Number.isFinite(step))return 0;
  let lost=0;
  for(let scale=100;scale<=step;scale*=10)for(const factor of [1,2,5])lost+=Math.max(0,Math.min(4,step-scale*factor));
  return step-lost;
}
const FIRST = new Map([[12,'spear'],[24,'ghost'],[38,'retract'],[52,'crumble'],[80,'spear'],[88,'watcher']]);
const KINDS = ['spear','retract','crumble','ghost','spear','retract','ghost','watcher'];
// Run-local, stateless generation: one candidate per cell, with jittered position
// and a seed-selected family. No query order or cache can move an existing trap.
const LATE_KINDS=[...KINDS,'sleeper','bell'];
export const BELL_INTERVAL=1.05;
export const SPEAR_PERIOD=3.1;
export const CRUMBLE_TIME=.72;
let previousRunSeed=0;
function newRunSeed(){
  const data=new Uint32Array(1);
  if(globalThis.crypto?.getRandomValues)globalThis.crypto.getRandomValues(data);else data[0]=Math.random()*0x100000000;
  let value=data[0];if(value===previousRunSeed)value=(value+1)>>>0;previousRunSeed=value;return value;
}
export class TowerLayout {
  constructor(seed){
    this.seed=seed>>>0;
    this.decorSeed=Math.floor(this.random(0,99)*10000);
    const common=['spear','ghost','retract','crumble'];
    for(let i=common.length-1;i>0;i--){const j=Math.floor(this.random(i,41)*(i+1));[common[i],common[j]]=[common[j],common[i]];}
    const first=common.findIndex(k=>k==='spear'||k==='crumble');[common[0],common[first]]=[common[first],common[0]];
    const specials=['watcher','sleeper','bell'];
    for(let i=specials.length-1;i>0;i--){const j=Math.floor(this.random(i+10,41)*(i+1));[specials[i],specials[j]]=[specials[j],specials[i]];}
    // Variable early spacing in 0..99: 4 shuffled intros + up to 2 extra common traps before rest 100.
    const early=[],intros=[];
    let cursor=12+Math.floor(this.random(0,42)*5);
    for(let i=0;i<6;i++){
      const kind=i<4?common[i]:common[Math.floor(this.random(i+20,43)*common.length)];
      if(cursor>=92||!safeRestHazard(cursor,kind,this))break;
      const item={n:cursor,kind};
      early.push(item);
      if(i<4)intros.push(item);
      const end=cursor+(kind==='retract'?retractCount(cursor,this)-1:0);
      cursor=end+8+Math.floor(this.random(i+1,42)*5);
    }
    // Variable midgame 100..199: shuffled watcher/sleeper/bell intros + extra late traps before rest 200.
    cursor=114+Math.floor(this.random(10,42)*5);
    for(let i=0;i<5;i++){
      const kind=i<3?specials[i]:LATE_KINDS[Math.floor(this.random(i+30,43)*LATE_KINDS.length)];
      if(cursor>=192||!safeRestHazard(cursor,kind,this))break;
      const item={n:cursor,kind};
      early.push(item);
      if(i<3)intros.push(item);
      const end=cursor+(kind==='retract'?retractCount(cursor,this)-1:0);
      cursor=end+9+Math.floor(this.random(i+11,42)*5);
    }
    this.introductions=intros;
    this.early=early;
  }
  isIntroduction(n){
    return n<192&&this.introductions.some(h=>h.n===n);
  }
  random(cell,salt=0){
    let x=(this.seed^Math.imul(cell+1,0x9e3779b1)^Math.imul(salt+1,0x85ebca6b))>>>0;
    x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);return ((x^(x>>>16))>>>0)/0x100000000;
  }
  hazardAt(n){
    if(!Number.isInteger(n)||n<10)return null;
    if(n<200)return this.early.find(h=>h.n===n)?.kind??null;
    // Progressive density: 14 steps (200-499), 12 steps (500-999), 11 steps (1000+).
    const bandStart=n<500?200:n<1000?500:1000;
    const stride=n<500?14:n<1000?12:11;
    const localCell=Math.floor((n-bandStart)/stride);
    const cellKey=(bandStart*17+localCell)>>>0;
    const kind=LATE_KINDS[Math.floor(this.random(cellKey,1)*LATE_KINDS.length)];
    const jitterSpan=stride>=14?3:2;
    const offset=kind==='retract'?0:1+Math.floor(this.random(cellKey,2)*jitterSpan);
    const candidate=bandStart+localCell*stride+offset;
    if(n!==candidate)return null;
    return safeRestHazard(n,kind,this);
  }
}
function safeRestHazard(n,kind,layout=null){
  const end=n+(kind==='retract'?retractCount(n,layout)-1:0);
  return restStopsAround(n,12,12).some(r=>n<=r+12&&end>=r-8)?null:kind;
}
export function hazardAt(n,layout=null) {
  if(layout)return layout.hazardAt(n);
  let kind=FIRST.get(n);
  if(!kind){
    if (n < 112) return null;
    const zone = Math.floor((n-112)/80), spacing = 14-Math.min(4,Math.floor(zone/2));
    const local = (n-112)%80-8;
    if (local < 0 || local > 68 || local%spacing) return null;
    kind=KINDS[(Math.floor(local/spacing)+zone*3)%KINDS.length];
  }
  // Reserve the entire landing and eight safe approach/exit steps. A retracting
  // group is excluded if any of its treads would enter the reserved interval.
  return safeRestHazard(n,kind);
}
export function hazardsAround(position, before = 12, after = 26, layout=null) {
  const result=[];
  for(let n=Math.max(0,Math.floor(position-before));n<=position+after;n++) {
    const kind=hazardAt(n,layout);if(kind)result.push({n,kind});
  }
  return result;
}
export const trapSpeed = n => 1+Math.min(.55,n/1200);
export const retractCount = (n,layout=null) => 3+Math.floor((layout?layout.random(n,71):seeded(n+197))*3);
const phaseSeed = (n,layout=null) => layout?layout.random(n,83):seeded(n);
export const PRACTICE_LESSONS=Object.freeze({
  spear:{n:12,start:8,end:15,label:'Spears',hint:'Watch the four sockets. Cross after the spears withdraw.',success:'You crossed after the spears withdrew.'},
  ghost:{n:24,start:18,end:27,label:'Ghost',hint:'Approach the eyes, then stand still until the ghost fades.',success:'You let the ghost fade before passing.'},
  retract:{n:38,start:34,end:38+retractCount(38)+2,label:'Moving stairs',hint:'Wait on the carpet. Cross while every bare step is extended.',success:'You crossed while every bare step was extended.'},
  sleeper:{n:63,start:57,end:66,label:'The Sleeper',hint:'Move slowly past the giant eye. Pause whenever it opens.',success:'You kept the sleeper\'s eye closed.'},
  bell:{n:74,start:68,end:77,label:'The Bell',hint:'Approach the bell and wait through three tolls. Hold still on the third.',success:'You stood still through the third toll.'}
});
export function retractGroupAt(step,layout=null){
  for(let n=Math.floor(step);n>=Math.max(0,Math.floor(step)-4);n--){
    if(hazardAt(n,layout)==='retract'&&step<n+retractCount(n,layout))return {n,count:retractCount(n,layout)};
  }
  return null;
}
export const RETRACT_PERIOD=6.5;
export function trapCycle(n,time,layout=null) { return (time*trapSpeed(n)+phaseSeed(n,layout)*SPEAR_PERIOD)%SPEAR_PERIOD; }
export function hazardState(kind,n,time,layout=null) {
  const cycle=trapCycle(n,time,layout);
  if(kind==='spear') {
    const extension=cycle<.95?0:cycle<1.11?Math.min(1,(cycle-.95)/.16):cycle<1.72?1:Math.max(0,1-(cycle-1.72)/.45);
    return {cycle,warning:cycle>=.25&&cycle<.95,active:extension>.3,extension};
  }
  if(kind==='retract'){
    const phase=(time*trapSpeed(n)+phaseSeed(n,layout)*RETRACT_PERIOD)%RETRACT_PERIOD;
    // Extended interval allows crossing all five steps without lingering; ledges warn before sliding.
    const extension=phase<3.6?1:phase<4.25?1-(phase-3.6)/.65:phase<5.65?0:Math.min(1,(phase-5.65)/.65);
    return {cycle:phase,warning:phase>=2.7&&phase<3.6,active:extension<.78,extension,
      moving:(phase>=3.6&&phase<4.25)||(phase>=5.65&&phase<6.3)};
  }
  return {cycle,warning:false,active:false};
}

// Motion sounds are emitted once at each physical phase transition, including
// when a frame crosses both transitions. Distance is captured at that moment.
export function spearMotionEvents(n,fromTime,toTime,position,layout=null){
  return motionEvents('spear',n,fromTime,toTime,position,SPEAR_PERIOD,[[.95,'spear-out'],[1.72,'spear-in']],layout);
}
export function stoneMotionEvents(n,fromTime,toTime,position,layout=null){
  return motionEvents('retract',n,fromTime,toTime,position,RETRACT_PERIOD,[[3.6,'stone-in'],[5.65,'stone-out']],layout);
}
function motionEvents(kind,n,fromTime,toTime,position,period,phases,layout=null){
  const events=[],speed=trapSpeed(n),offset=phaseSeed(n,layout)*period;
  const first=Math.floor((fromTime*speed+offset)/period),last=Math.floor((toTime*speed+offset)/period);
  for(let cycle=first;cycle<=last;cycle++)for(const [phase,type] of phases){
    const at=(cycle*period+phase-offset)/speed;
    const distance=kind==='retract'?Math.max(n-position,position-(n+retractCount(n,layout)-1),0):Math.abs(n-position);
    if(at>fromTime+1e-9&&at<=toTime+1e-9)events.push({type,kind,n,distance});
  }
  return events;
}

// 2.5 times the original finger travel per stair, retaining immediate tracking.
export const DRAG_STEP_WIDTH=.2625;
export const SWIPE_SENSITIVITY=Object.freeze({gentle:.65,normal:1,fast:1.4});
export const SKINS=Object.freeze([
  Object.freeze({id:'traveller',name:'Traveller',unlock:0,note:'Hood, cloak, and a steady torch.'}),
  Object.freeze({id:'pilgrim',name:'Lantern Bearer',unlock:200,note:'Wide brim and a swinging iron lantern.'}),
  Object.freeze({id:'knight',name:'Hollow Knight',unlock:500,note:'Visored greathelm and a caged brazier.'}),
  Object.freeze({id:'mask',name:'The Mask',unlock:1000,note:'Porcelain mask and a three-taper candelabrum.'}),
  Object.freeze({id:'stargazer',name:'Stargazer',unlock:2000,note:'Crescent spire hat and an astrolabe star.'}),
  Object.freeze({id:'shade',name:'The Shade',unlock:5000,note:'Empty hood, drifting mist, and ghost-fire.'}),
  Object.freeze({id:'plague',name:'Plague Doctor',unlock:0,feat:'practice',note:'Beaked mask and a smoking iron censer.'}),
  Object.freeze({id:'jester',name:'The Jester',unlock:0,feat:'daily',note:'Twin-bell cap, diamond tunic, and moon scepter.'}),
  Object.freeze({id:'mothborn',name:'Mothborn',unlock:0,feat:'sleep',note:'Feathered antennae, wing cloak, and moth jar.'}),
  Object.freeze({id:'bellkeeper',name:'Bellkeeper',unlock:0,feat:'bell',note:'Tall cathedral cowl and a glowing bell staff.'}),
  Object.freeze({id:'revenant',name:'The Revenant',unlock:0,feat:'visitor',note:'Hooded skull, ribcage coat, and wisp claw.'}),
  Object.freeze({id:'sovereign',name:'Pale Sovereign',unlock:10000,note:'Jagged pale crown, royal mantle, and radiant blade.'})
]);
export function normalizeFeats(raw){
  const s=raw&&typeof raw==='object'?raw:{};
  const lessons=Array.isArray(s.practiceLessons)?[...new Set(s.practiceLessons.filter(k=>Object.hasOwn(PRACTICE_LESSONS,k)))]:[];
  return {
    daily:Boolean(s.daily),
    sleep:Boolean(s.sleep),
    bell:Boolean(s.bell),
    visitor:Boolean(s.visitor),
    practiceLessons:lessons
  };
}
export function isSkinUnlocked(id,best=0,feats=null){
  const skin=SKINS.find(s=>s.id===id);
  if(!skin)return false;
  if(skin.feat){
    const f=normalizeFeats(feats);
    if(skin.feat==='practice')return f.practiceLessons.length>=Object.keys(PRACTICE_LESSONS).length;
    return Boolean(f[skin.feat]);
  }
  const score=Number.isFinite(best)?Math.max(0,best):0;
  return score>=skin.unlock;
}
export function skinRequirement(skin,feats=null){
  if(!skin)return {short:'',full:''};
  if(skin.feat==='practice'){
    const done=normalizeFeats(feats).practiceLessons.length,total=Object.keys(PRACTICE_LESSONS).length;
    return {short:`Practice ${done}/${total}`,full:`Complete all ${total} practice lessons (${done}/${total})`};
  }
  if(skin.feat==='daily')return {short:'Daily tower',full:'Finish a Daily Tower run'};
  if(skin.feat==='sleep')return {short:'Rest bench',full:'Fall asleep on a rest bench'};
  if(skin.feat==='bell')return {short:'The Bell',full:'Survive the Bell in the tower'};
  if(skin.feat==='visitor')return {short:'Landing secret',full:'Meet the hooded visitor on a landing'};
  return {short:`${skin.unlock} steps`,full:`Reach ${skin.unlock} steps to unlock`};
}
export function normalizeSkin(id,best=0,feats=null){
  return isSkinUnlocked(id,best,feats)?id:'traveller';
}
export function newlyUnlockedSkins(previousBest=0,newBest=0,previousFeats=null,newFeats=null){
  const prevF=normalizeFeats(previousFeats),nextF=normalizeFeats(newFeats??previousFeats);
  return SKINS.filter(s=>!isSkinUnlocked(s.id,previousBest,prevF)&&isSkinUnlocked(s.id,newBest,nextF));
}
export function normalizeSettings(value){
  const source=value&&typeof value==='object'?value:{};
  const volume=v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):1;
  return {swipeSensitivity:Object.hasOwn(SWIPE_SENSITIVITY,source.swipeSensitivity)?source.swipeSensitivity:'normal',musicVolume:volume(source.musicVolume),effectsVolume:volume(source.effectsVolume)};
}
export function normalizeSavedRun(raw,todayDay=null){
  if(!raw||typeof raw!=='object'||raw.v!==1)return null;
  if(!Number.isInteger(raw.seed)||raw.seed<0||raw.seed>0xffffffff)return null;
  if(!Number.isFinite(raw.position)||raw.position<0||!Number.isSafeInteger(raw.highest)||raw.highest<1)return null;
  if(raw.position>raw.highest+1||!Number.isFinite(raw.time)||raw.time<0)return null;
  let daily=null;
  if(raw.daily!==null&&raw.daily!==undefined){
    if(typeof raw.daily!=='object'||typeof raw.daily.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(raw.daily.day))return null;
    if(!Number.isInteger(raw.daily.seed)||raw.daily.seed<0)return null;
    if(todayDay&&raw.daily.day!==todayDay)return null;
    daily={day:raw.daily.day,seed:raw.daily.seed};
  }
  const intList=(arr,max)=>Array.isArray(arr)?arr.filter(v=>Number.isSafeInteger(v)&&v>=0).slice(-max):[];
  const keyList=(arr,max)=>Array.isArray(arr)?arr.filter(v=>typeof v==='string'||(Number.isSafeInteger(v)&&v>=0)).slice(-max):[];
  return {
    v:1,seed:raw.seed>>>0,daily,position:raw.position,highest:raw.highest,time:raw.time,
    milestone:Number.isSafeInteger(raw.milestone)&&raw.milestone>=0?raw.milestone:0,
    recordPassed:Boolean(raw.recordPassed),
    revived:Boolean(raw.revived),
    announced:keyList(raw.announced,80),
    passedSpears:intList(raw.passedSpears,40),
    visitedFigures:intList(raw.visitedFigures,20),
    clearedGhosts:intList(raw.clearedGhosts,30)
  };
}
export class SwipeGesture {
  constructor(preset='normal'){this.setSensitivity(preset);}
  setSensitivity(preset){this.sensitivity=Object.hasOwn(SWIPE_SENSITIVITY,preset)?preset:'normal';this.cancel();}
  begin(x,y,width,left=0,time=0) {
    this.start={x,y,width,left};this.lastX=x;this.lastTime=time;
    this.used=false;this.rejected=false;this.travel=0;
  }
  update(x,y,time=this.lastTime+16) {
    if(!this.start)return null;
    const dx=x-this.start.x,dy=y-this.start.y,min=Math.max(2,this.start.width*.006);
    this.travel=Math.max(this.travel,Math.hypot(dx,dy));
    if(this.rejected)return null;
    if(!this.used){
      if(Math.abs(dy)>=min&&Math.abs(dy)>Math.abs(dx)*1.25){this.rejected=true;return null;}
      if(Math.abs(dx)<min||Math.abs(dx)<=Math.abs(dy)*1.15)return null;
    }
    const delta=(x-this.lastX)/(this.start.width*DRAG_STEP_WIDTH)*SWIPE_SENSITIVITY[this.sensitivity];
    const speed=Math.abs(delta)/Math.max(.008,(time-this.lastTime)/1000);
    this.lastX=x;this.lastTime=time;this.used=true;
    return delta?{swipe:true,delta,speed}:null;
  }
  end(x,y,{tap=false,duration=0}={}) {
    let command=this.update(x,y);
    if(!command&&tap&&this.start&&!this.used&&!this.rejected&&duration>=0&&duration<=350&&this.travel<Math.max(2,this.start.width*.006)){
      command={direction:x-this.start.left<this.start.width/2?-1:1,swipe:false};
    }
    this.start=null;return command;
  }
  cancel(){this.start=null;}
}

export class Game {
  constructor({seed}={}){this.fixedSeed=seed;this.skin='traveller';this.reset();this.phase='ready';}
  reset(best=0) {
    this.layout=this.fixedSeed===null?null:new TowerLayout(this.fixedSeed??newRunSeed());
    this.phase='playing';this.position=0;this.segment=0;this.highest=0;this.time=0;
    this.motion=null;this.queued=0;this.dragging=false;this.directCamera=false;this.dragPose=null;this.dragMovingUntil=0;this.ghosts=new Map();this.crumbling=new Map();
    this.encounter=null;this.events=[];this.announced=new Set();this.death=null;this.deathAge=0;
    this.reliefUntil=0;this.passedSpears=new Set();this.visitedFigures=new Set();this.dragSpeed=0;this.gaitDistance=0;
    this.bestScore=Number.isFinite(best)?Math.max(0,best):0;this.recordAt=null;this.milestoneAt=null;this.milestone=0;this.daily=null;
    this.practice=null;this.minPosition=0;this.maxPosition=Infinity;this.idleAge=0;this.revived=false;
  }
  canRevive(){return !this.practice&&!this.revived&&this.phase==='dead'&&this.highest>=5;}
  revive(){
    if(!this.canRevive())return false;
    let safe=Math.max(this.minPosition,Math.floor(this.position)-1);
    while(safe>this.minPosition&&(hazardAt(safe,this.layout)||retractGroupAt(safe,this.layout)))safe--;
    this.position=safe;this.segment=safe;this.motion=null;this.queued=0;this.dragging=false;this.dragPose=null;this.dragMovingUntil=0;this.dragSpeed=0;
    this.death=null;this.deathAge=0;this.encounter=null;this.crumbling.clear();
    for(const [n,ghost] of this.ghosts)if(Math.abs(n-safe)<=6)ghost.state='cleared';
    this.directCamera=true;this.idleAge=0;this.revived=true;this.phase='playing';
    return true;
  }
  startPractice(kind){
    const lesson=PRACTICE_LESSONS[kind];if(!lesson)return false;
    this.reset();this.layout=null;this.practice={...lesson,kind};this.minPosition=lesson.start;this.maxPosition=lesson.end;
    this.position=this.segment=this.highest=lesson.start;this.directCamera=true;return true;
  }
  exportRun(daily=null){
    if(this.practice||!this.layout||this.highest<1||!['playing','paused'].includes(this.phase))return null;
    return {
      v:1,seed:this.layout.seed,
      daily:daily?{day:daily.day,seed:daily.seed}:null,
      position:this.position,highest:this.highest,time:this.time,
      milestone:this.milestone,recordPassed:this.recordAt!==null,revived:this.revived,
      announced:[...this.announced].slice(-60),
      passedSpears:[...this.passedSpears].slice(-30),
      visitedFigures:[...this.visitedFigures],
      clearedGhosts:[...this.ghosts.entries()].filter(([,g])=>g.state==='cleared').map(([n])=>n).slice(-30)
    };
  }
  restoreRun(raw,best=0,todayDay=null){
    const data=normalizeSavedRun(raw,todayDay);
    if(!data)return false;
    this.fixedSeed=data.seed;
    this.reset(data.daily?0:best);
    this.fixedSeed=data.daily?data.daily.seed:undefined;
    this.daily=data.daily;
    this.position=data.position;
    this.segment=Math.floor(data.position+1e-8);
    this.highest=data.highest;
    this.time=data.time;
    this.milestone=data.milestone;
    this.recordAt=data.recordPassed?-99:null;
    this.revived=Boolean(data.revived);
    this.announced=new Set(data.announced);
    this.passedSpears=new Set(data.passedSpears);
    this.visitedFigures=new Set(data.visitedFigures);
    for(const n of data.clearedGhosts)this.ghosts.set(n,{state:'cleared',still:GHOST_STILL_TIME,since:0,clearedAt:-99});
    this.directCamera=true;
    this.phase='paused';
    return true;
  }
  hazards(before=12,after=26){
    if(this.practice){
      const {n,kind}=this.practice;
      return n>=this.position-before&&n<=this.position+after?[{n,kind}]:[];
    }
    return hazardsAround(this.position,before,after,this.layout);
  }
  reach(step){
    if(this.phase!=='playing'||step<=this.highest)return;
    const previous=this.highest;this.highest=step;
    if(this.practice){
      if(step>=this.practice.end){this.phase='complete';this.queued=0;this.endDrag();this.events.push({type:'practice-clear',kind:this.practice.kind});}
      return;
    }
    for(let n=(Math.floor(previous/100)+1)*100;n<=step;n+=100){
      this.milestone=n;this.milestoneAt=this.time;this.events.push({type:'milestone',n});
    }
    for(const n of restStopsAround(previous,0,step-previous))if(n>previous)this.events.push({type:'rest',n});
    if(this.bestScore>0&&step>this.bestScore&&this.recordAt===null){
      this.recordAt=this.time;this.events.push({type:'record',n:step});
    }
  }
  requestStep(direction) {
    if(this.phase!=='playing'||![-1,1].includes(direction))return false;
    this.endDrag();this.directCamera=false;
    if(this.motion){if(this.queued)return false;this.queued=direction;return true;}
    const target=direction>0?Math.floor(this.position+1e-8)+1:Math.ceil(this.position-1e-8)-1;
    if(target<this.minPosition||target>this.maxPosition)return false;
    if(direction>0&&this.bellBlocks()&&target>=this.encounter.n)return false;
    this.idleAge=0;this.motion={from:this.position,to:target,elapsed:0,duration:STEP_TIME};return true;
  }
  bellBlocks(){
    const e=this.encounter;
    return e?.kind==='bell'&&!e.clear&&e.tolls<3;
  }
  beginDrag(){
    if(this.phase!=='playing')return false;
    this.motion=null;this.queued=0;this.dragging=true;this.directCamera=true;
    this.dragPose=null;this.dragMovingUntil=0;return true;
  }
  dragBy(delta,speed=0){
    if(this.phase!=='playing'||!Number.isFinite(delta))return false;
    if(!this.dragging)this.beginDrag();
    const target=Math.max(this.minPosition,Math.min(this.maxPosition,this.position+Math.max(-32,Math.min(32,delta))));
    const direction=Math.sign(target-this.position);if(!direction)return false;
    this.idleAge=0;
    if(direction>0&&this.bellBlocks()&&this.position>=this.encounter.n-1)return false;
    this.dragMovingUntil=this.time+.045;
    this.dragSpeed=Math.abs(speed);
    // Pointer events can cross several stairs at once. Sweep the entire path
    // at the current world time, so a fast finger cannot jump through traps.
    while(this.phase==='playing'&&Math.abs(target-this.position)>1e-8){
      const before=this.position;
      if(direction>0&&this.bellBlocks()&&before>=this.encounter.n-1){
        this.dragMovingUntil=0;break;
      }
      this.position+=direction*Math.min(.08,Math.abs(target-this.position));
      if(direction>0&&this.bellBlocks())this.position=Math.min(this.position,this.encounter.n-1);
      if(Math.abs(target-this.position)<1e-8)this.position=target;
      this.gaitDistance+=Math.abs(this.position-before);
      this.segment=Math.floor(this.position+1e-8);
      this.checkWorld(this.time,0,true);
      const oldStep=direction>0?Math.floor(before+1e-8):Math.ceil(before-1e-8);
      const newStep=direction>0?Math.floor(this.position+1e-8):Math.ceil(this.position-1e-8);
      if(newStep!==oldStep){
        this.reach(newStep);this.events.push({type:'step',n:newStep});
      }
    }
    if(this.phase==='playing'){
      const from=direction>0?Math.floor(this.position):Math.ceil(this.position);
      const progress=Math.abs(this.position-from);
      this.dragPose={from,to:from+direction,elapsed:progress*STEP_TIME,duration:STEP_TIME};
    }
    return true;
  }
  endDrag(){this.dragging=false;this.dragPose=null;this.dragMovingUntil=0;this.dragSpeed=0;}
  get visualMotion(){return this.motion||(this.dragging&&this.time<this.dragMovingUntil?this.dragPose:null);}
  get moving(){return !!this.visualMotion;}
  get resting(){return !this.practice&&!!restAreaAt(this.position);}
  get benchRest(){
    const area=this.resting?restAreaAt(this.position):null;
    if(!area||this.moving||!['playing','paused'].includes(this.phase))return {stop:null,seat:0,sleep:0,sky:0};
    const seat=Math.max(0,Math.min(1,(this.idleAge-2)/.6)),sleepAge=Math.max(0,this.idleAge-12.6);
    return {stop:area.n,seat,sleep:Math.min(1,sleepAge/1.2),sky:Math.min(1,sleepAge/3)};
  }
  get movementSpeed(){return this.motion?1/(this.motion.duration||STEP_TIME):this.moving?this.dragSpeed:0;}
  get emotion(){
    if(this.warningGhost)return 'scared';
    if(this.time<this.reliefUntil)return 'relieved';
    return this.hazards(1,3).some(h=>h.n>=this.position-.35&&h.kind!=='ghost'&&h.kind!=='watcher')?'nervous':'shy';
  }
  get lift(){const motion=this.visualMotion;return motion?Math.sin(Math.PI*motion.elapsed/(motion.duration||STEP_TIME))*4:0;}
  pause(){if(this.phase==='playing'){this.phase='paused';this.queued=0;this.endDrag();}}
  resume(){if(this.phase==='paused')this.phase='playing';}
  die(cause,n) {
    if(this.phase!=='playing')return;
    this.phase='dying';this.death=cause;this.deathAt=n;this.deathAge=0;this.queued=0;this.endDrag();
    this.events.push({type:'death',kind:cause,n});
  }
  tick(dt) {
    // Fixed time substeps protect animated taps and dropped frames. Direct
    // drags additionally sweep their spatial path in dragBy().
    let remaining=Math.min(Math.max(dt,0),10);
    while(remaining>1e-8){const h=Math.min(remaining,1/120);this.advance(h);remaining-=h;}
  }
  advance(dt) {
    if(this.phase==='dying'){this.deathAge+=dt;if(this.deathAge>=.65)this.phase='dead';return;}
    if(this.phase!=='playing')return;
    const previousTime=this.time;
    this.time+=dt;
    let completed=false;
    if(this.motion) {
      const before=this.position;
      const duration=this.motion.duration||STEP_TIME;
      this.motion.elapsed=Math.min(duration,this.motion.elapsed+dt);
      const t=this.motion.elapsed/duration,ease=.5-Math.cos(t*Math.PI)*.5;
      this.position=this.motion.from+(this.motion.to-this.motion.from)*ease;
      this.gaitDistance+=Math.abs(this.position-before);
      if(t>=1-1e-8){
        this.segment=this.motion.to;this.position=this.segment;this.reach(this.segment);
        this.motion=null;completed=true;this.events.push({type:'step',n:this.segment});
      }
    }
    const moving=!!this.motion||completed||this.moving;
    this.idleAge=moving?0:this.idleAge+dt;
    this.checkWorld(previousTime,dt,moving);
    if(this.phase==='playing'&&completed&&this.queued){const direction=this.queued;this.queued=0;this.requestStep(direction);}
  }
  encounterStep(n,kind,moving,dt){
    if(this.position<n-6||this.position>n+1.5)return;
    if(this.encounter?.n!==n){
      if(this.position>n-1)return;
      this.encounter={n,kind,charge:0,last:this.position,start:this.time,tolls:0,clear:false};
    }
    const e=this.encounter;
    if(e.clear)return;
    if(kind==='sleeper'){
      const old=e.charge;
      e.charge=Math.max(0,old+Math.abs(this.position-e.last)*.30-dt*(moving ? .58 : 1.15));
      e.last=this.position;
      if(old<.55&&e.charge>=.55)this.events.push({type:'warning',kind,n});
      if(e.charge>=1)this.die(kind,n);
      return;
    }
    const age=this.time-e.start;
    if(e.tolls<3&&age>=e.tolls*BELL_INTERVAL){
      e.tolls++;this.events.push({type:'toll',kind,n,count:e.tolls});
    }
    if(age>=2*BELL_INTERVAL+.28){
      e.clear=true;this.events.push({type:'clear',kind,n});
    }else if(moving&&e.tolls===3)this.die(kind,n);
  }
  checkWorld(previousTime,dt,moving){
    if(this.encounter&&(this.position<this.encounter.n-6||this.position>this.encounter.n+1.5))this.encounter=null;
    for(const {n,kind} of this.hazards(10,10)){
      if(kind==='spear')this.events.push(...spearMotionEvents(n,previousTime,this.time,this.position,this.layout));
      if(kind==='retract')this.events.push(...stoneMotionEvents(n,previousTime,this.time,this.position,this.layout));
    }
    for(const {n,kind} of this.hazards(6,8)) {
      if(kind==='spear'&&this.phase==='playing'&&this.position>n+.65&&this.announced.has(n)&&!this.passedSpears.has(n)){
        this.passedSpears.add(n);this.reliefUntil=this.time+1.5;this.events.push({type:'relief',kind,n});
      }
      const introduction=!!this.layout?.isIntroduction(n);
      if(n>this.position&&n-this.position<(introduction||kind==='bell'||kind==='sleeper'?8:5)&&!this.announced.has(n)) {
        this.announced.add(n);this.events.push({type:'notice',kind,n,introduction});
      }
      if(kind==='bell'||kind==='sleeper'){
        this.encounterStep(n,kind,moving,dt);
        if(this.phase!=='playing')return;
        continue;
      }
      if(kind==='ghost'||kind==='watcher') {
        if(!this.ghosts.has(n)&&this.position>=n-4.8) {
          this.ghosts.set(n,{state:'warning',still:0,since:this.time});
          this.events.push({type:'warning',kind,n});
        }
        continue;
      }
      if(kind==='crumble') {
        let tile=this.crumbling.get(n);
        if(tile&&this.time-tile.since>3.8&&Math.abs(this.position-n)>.6){this.crumbling.delete(n);tile=null;}
        if(Math.abs(this.position-n)<.43&&!tile){
          tile={since:this.time};this.crumbling.set(n,tile);this.events.push({type:'warning',kind,n});
        }
        if(tile&&this.time-tile.since>CRUMBLE_TIME&&Math.abs(this.position-n)<.43)this.die('crumble',n);
        continue;
      }
      const state=hazardState(kind,n,this.time,this.layout);
      const occupied=kind==='retract'?this.position>=n-.45&&this.position<=n+retractCount(n,this.layout)-.55:Math.abs(this.position-n)<.36;
      if(state.active&&occupied)this.die(kind,n);
      // Fire an audible warning on entering each warning phase near the player.
      if(state.warning&&Math.abs(this.position-n)<5) {
        const period=kind==='retract'?RETRACT_PERIOD:SPEAR_PERIOD;
        const key=`${n}:${Math.floor((this.time*trapSpeed(n)+phaseSeed(n,this.layout)*period)/period)}`;
        if(!this.announced.has(key)){this.announced.add(key);this.events.push({type:'warning',kind,n});}
      }
    }
    for(const [n,ghost] of this.ghosts) {
      if(ghost.state==='cleared')continue;
      ghost.still=moving?0:ghost.still+dt;
      if(ghost.still>=GHOST_STILL_TIME){
        ghost.state='cleared';ghost.clearedAt=this.time;this.events.push({type:'clear',kind:'ghost',n});
      }else if(this.position>n-.7)this.die(hazardAt(n,this.layout)==='watcher'?'watcher':'ghost',n);
    }
    const rest=this.benchRest;
    if(rest.stop>=200&&rest.seat>.5&&this.idleAge>=4&&this.idleAge<9.5&&!this.visitedFigures.has(rest.stop)){
      if(rest.stop===200||rest.stop===500||(this.layout&&this.layout.random(rest.stop,73)<.24)){
        this.visitedFigures.add(rest.stop);
        this.events.push({type:'visitor',stop:rest.stop});
      }
    }
    // Only retain local state, even on exceptionally long runs.
    if(this.events.length>80)this.events.splice(0,this.events.length-80);
    for(const [n] of this.ghosts)if(n<this.position-40)this.ghosts.delete(n);
    for(const [n] of this.crumbling)if(n<this.position-40)this.crumbling.delete(n);
    for(const n of this.passedSpears)if(n<this.position-40)this.passedSpears.delete(n);
    if(this.announced.size>200)for(const key of this.announced){const n=Number(String(key).split(':')[0]);if(n<this.position-40)this.announced.delete(key);}
  }
  get warningGhost(){for(const [n,g] of this.ghosts)if(g.state==='warning')return {n,...g};return null;}
  drainEvents(){return this.events.splice(0);}
}
