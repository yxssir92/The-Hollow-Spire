import { dailyTower, Game, SwipeGesture, FramePacer, AdPacer, frameInterval, shouldKeepRunning, deathDetails, normalizeSettings, normalizeSavedRun, SKINS, normalizeFeats, isSkinUnlocked, skinRequirement, normalizeSkin, newlyUnlockedSkins, PRACTICE_LESSONS, runReflection } from './game-core.mjs?v=abc3d5cf44a5';
import { footstepEnvironment, towerZone } from './geometry.mjs?v=abc3d5cf44a5';
import { drawBoy } from './boy.mjs?v=abc3d5cf44a5';
import { Renderer, scoreCard } from './renderer.mjs?v=abc3d5cf44a5';
import { Soundscape } from './audio.mjs?v=abc3d5cf44a5';
import { Arrival } from './arrival.mjs?v=abc3d5cf44a5';
import { Outdoor } from './outdoor.mjs?v=abc3d5cf44a5';

const $=id=>document.getElementById(id),canvas=$('world');
const mainGame=new Game(),lessonGame=new Game(),renderer=new Renderer(canvas),sound=new Soundscape(),gesture=new SwipeGesture();
let game=mainGame;
const arrival=new Arrival(),outdoor=new Outdoor(canvas),pacer=new FramePacer(),adPacer=new AdPacer();
let rafId=0,best=0,pointer=null,pointerStart=0,finished=false,hintUntil=0,lastScore=-1,paused=false,entryFade=0,runStartTime=0;
let daily=null,cardURL=null,needsPaint=true,tutorial=0;
try{tutorial=localStorage.getItem('hollow-tutorial')==='done'?3:0;}catch{}
let settings=normalizeSettings();
try{settings=normalizeSettings(JSON.parse(localStorage.getItem('nachtwendel-settings')));}catch{}
gesture.setSensitivity(settings.swipeSensitivity);sound.setVolumes(settings.musicVolume,settings.effectsVolume);
sound.setScene('outside');
try{const value=Number(localStorage.getItem('nachtwendel-best'));best=Number.isSafeInteger(value)&&value>=0?value:0;}catch{}
const SKIN_KEY='hollow-skin-v1',FEATS_KEY='hollow-feats-v1';
let feats=normalizeFeats();
try{feats=normalizeFeats(JSON.parse(localStorage.getItem(FEATS_KEY)));}catch{}
let selectedSkin='traveller',previewSkin='traveller',skinReturnTo='intro',recentUnlock=null;
try{selectedSkin=normalizeSkin(localStorage.getItem(SKIN_KEY),best,feats);}catch{}
previewSkin=selectedSkin;mainGame.skin=lessonGame.skin=selectedSkin;
function saveFeats(){try{localStorage.setItem(FEATS_KEY,JSON.stringify(feats));}catch{}}
function recordFeat(update,announce=true){
  const prev=normalizeFeats(feats),draft={...prev,practiceLessons:[...prev.practiceLessons]};
  update(draft);
  const next=normalizeFeats(draft),unlocked=newlyUnlockedSkins(best,best,prev,next);
  feats=next;saveFeats();
  if(unlocked.length&&announce){haptic('success');message(`Cloak unlocked: ${unlocked.map(s=>s.name).join(', ')}`,4.2);}
  return unlocked;
}
const inside=()=>!!game.practice||arrival.phase==='entered';
function loopState(){
  return {
    hidden:document.hidden,
    paused,
    inside:inside(),
    gamePhase:game.phase,
    arrivalPhase:arrival.phase,
    finished,
    needsPaint,
    reducedMotion:outdoor.reduced.matches
  };
}
function stopLoop(){
  if(rafId){cancelAnimationFrame(rafId);rafId=0;}
  pacer.reset();
}
function wake(paint=false){
  if(paint)needsPaint=true;
  if(document.hidden)return;
  if(!rafId&&shouldKeepRunning(loopState())){
    pacer.reset();
    rafId=requestAnimationFrame(frame);
  }
}
const OUTDOOR_LABEL='A hooded traveller with a torch approaches a moonlit tower. Tap to enter.';
const INDOOR_LABEL='Inside The Hollow Spire. Drag or tap right to climb, left to retreat. Release to stop.';
const SAVE_KEY='hollow-autosave-v1',ADS_REMOVED_KEY='hollow-ads-removed-v1';
const iosBridge=()=>window.webkit?.messageHandlers||null;
const androidBridge=()=>window.HollowSpireAndroid||null;
const hasNativeMonetization=()=>Boolean(iosBridge()?.ads||androidBridge()?.showRewarded);
let adsRemoved=false,rewardedReady=false,interstitialReady=false,pendingRevive=false,pendingInterstitial=false;
try{adsRemoved=localStorage.getItem(ADS_REMOVED_KEY)==='1';}catch{}
function haptic(kind){
  try{
    if(iosBridge()?.haptics)iosBridge().haptics.postMessage(kind);
    else androidBridge()?.haptic?.(kind);
  }catch{}
}
function shareNativeCard(dataUrl,title){
  if(iosBridge()?.shareCard){iosBridge().shareCard.postMessage({dataUrl,title});return true;}
  if(androidBridge()?.shareCard){androidBridge().shareCard(dataUrl,title);return true;}
  return false;
}
function updateMonetizationUI(){
  const group=$('iap-group'),removeBtn=$('remove-ads'),restoreBtn=$('restore-purchases');
  if(!hasNativeMonetization()){group.hidden=true;return;}
  group.hidden=false;
  removeBtn.disabled=adsRemoved;
  removeBtn.textContent=adsRemoved?'Ads removed':'Remove ads';
  restoreBtn.hidden=adsRemoved;
  updateReviveButton();
}
function updateReviveButton(){
  const btn=$('revive');
  if(!finished||!game.canRevive()){btn.hidden=true;return;}
  if(adsRemoved&&hasNativeMonetization()){
    btn.hidden=false;btn.disabled=false;btn.textContent='Second wind · Free';
  }else if(hasNativeMonetization()&&rewardedReady){
    btn.hidden=false;btn.disabled=pendingRevive;btn.textContent=pendingRevive?'Loading ad…':'Revive · Watch ad';
  }else{
    btn.hidden=true;
  }
}
function completeRevive(){
  if(!game.revive())return;
  finished=false;paused=false;lastScore=game.highest;needsPaint=true;
  renderer.camera=game.position;
  hidePanels();sound.setPaused(false);sound.unlock();updateSound();updateHud();
  message('Second wind · Watch your step.',3);haptic('success');
  wake(true);
}
function triggerRevive(){
  if(!game.canRevive()||pendingRevive)return;
  if(adsRemoved){completeRevive();return;}
  if(!rewardedReady||!hasNativeMonetization())return;
  pendingRevive=true;updateReviveButton();
  sound.setPaused(true);sound.suspend();stopLoop();
  try{
    if(iosBridge()?.ads)iosBridge().ads.postMessage({action:'showRewarded'});
    else androidBridge()?.showRewarded?.();
  }catch{pendingRevive=false;updateReviveButton();}
}
function maybeShowInterstitial(afterClose){
  if(!hasNativeMonetization()||!interstitialReady||!adPacer.shouldShow({adsRemoved,practice:!!game.practice})){
    afterClose();return;
  }
  adPacer.markShown();pendingInterstitial=afterClose;
  sound.setPaused(true);sound.suspend();stopLoop();
  try{
    if(iosBridge()?.ads)iosBridge().ads.postMessage({action:'showInterstitial'});
    else androidBridge()?.showInterstitial?.();
  }catch{const fn=pendingInterstitial;pendingInterstitial=null;fn?.();}
}
window.__hollowNative={
  onAdState(state){
    if(!state||typeof state!=='object')return;
    if(typeof state.rewardedReady==='boolean')rewardedReady=state.rewardedReady;
    if(typeof state.interstitialReady==='boolean')interstitialReady=state.interstitialReady;
    if(typeof state.adsRemoved==='boolean'){adsRemoved=state.adsRemoved;try{localStorage.setItem(ADS_REMOVED_KEY,adsRemoved?'1':'0');}catch{}}
    updateMonetizationUI();
  },
  onRewardedResult(granted){
    pendingRevive=false;
    if(granted)completeRevive();
    else{updateReviveButton();if(!$('ending').hidden)sound.setPaused(true);}
  },
  onInterstitialClosed(){
    const fn=pendingInterstitial;pendingInterstitial=null;
    if(fn)fn();
  },
  onAdsRemoved(removed){
    adsRemoved=Boolean(removed);
    try{localStorage.setItem(ADS_REMOVED_KEY,adsRemoved?'1':'0');}catch{}
    $('iap-status').textContent=adsRemoved?'Thank you. Ads are removed and Second Wind is free.':'No active purchase found.';
    updateMonetizationUI();
  },
  onIapError(msg){
    $('iap-status').textContent=typeof msg==='string'&&msg?msg:'Purchase could not be completed.';
    $('remove-ads').disabled=adsRemoved;$('restore-purchases').disabled=false;
  }
};
function dailyBestKey(day){return `hollow-daily-best-${day}`;}
function getDailyBest(day){try{const v=Number(localStorage.getItem(dailyBestKey(day)));return Number.isSafeInteger(v)&&v>=0?v:0;}catch{return 0;}}
function setDailyBest(day,val){try{localStorage.setItem(dailyBestKey(day),String(val));}catch{}}
function loadSavedRun(){
  try{
    const raw=localStorage.getItem(SAVE_KEY);if(!raw)return null;
    const data=normalizeSavedRun(JSON.parse(raw),dailyTower().day);
    if(!data)localStorage.removeItem(SAVE_KEY);
    return data;
  }catch{return null;}
}
function saveActiveRun(){
  if(arrival.phase!=='entered')return;
  const snapshot=mainGame.exportRun(daily);
  if(!snapshot)return;
  try{localStorage.setItem(SAVE_KEY,JSON.stringify(snapshot));}catch{}
}
function clearSavedRun(){try{localStorage.removeItem(SAVE_KEY);}catch{}}
function updateContinueButton(){
  const saved=loadSavedRun(),button=$('continue-run');
  if(!saved){button.hidden=true;return;}
  button.hidden=false;
  button.textContent=saved.daily?`Continue daily · Step ${saved.highest}`:`Continue · Step ${saved.highest}`;
}
function message(text,duration=2.8){$('hint').textContent=text;hintUntil=game.time+duration;}
function lessonHint(){
  if(!game.practice&&tutorial<3){
    if(tutorial===0&&game.highest>=2)tutorial=1;
    if(tutorial===1&&game.position<game.highest-.5)tutorial=2;
    if(tutorial===2&&game.idleAge>.4){tutorial=3;try{localStorage.setItem('hollow-tutorial','done');}catch{}}
    return ['Tap right or swipe right to climb two steps.','Now tap left or swipe left to retreat.','Release your finger to stop.',''][tutorial];
  }
  if(!game.practice)return '';
  const {kind,n,hint}=game.practice;
  const passed=kind==='ghost'?game.ghosts.get(n)?.state==='cleared':kind==='spear'?game.position>n+.65:kind==='sleeper'?game.position>n+1.2:kind==='bell'?(game.encounter?.kind==='bell'&&game.encounter.clear)||game.position>n:game.position>game.practice.end-2;
  return passed?'Keep climbing to the upper landing.':hint;
}
function updateSound(){
  const label=sound.enabled?'Sound: On':'Sound: Off';
  $('sound').textContent=label;$('sound').setAttribute('aria-pressed',String(sound.enabled));
  $('listen').textContent=label;$('listen').setAttribute('aria-pressed',String(sound.enabled));
}
let hudShown=false,hudStepsText='',hudTagText='',hudRecordState=false;
function updateHud(){
  const visible=inside()&&!paused&&!finished;
  if(visible!==hudShown){hudShown=visible;$('hud').hidden=!visible;}
  if(!visible)return;
  const steps=String(game.practice?Math.max(0,Math.floor(game.position)-game.practice.start):game.highest);
  if(steps!==hudStepsText){hudStepsText=steps;$('hud-steps').textContent=steps;}
  const record=!game.practice&&game.recordAt!==null&&game.time-game.recordAt<2.2;
  if(record!==hudRecordState){hudRecordState=record;$('hud-counter').classList.toggle('record',record);}
  const milestone=!game.practice&&game.milestoneAt!==null&&game.time-game.milestoneAt<2.5;
  const tag=game.practice?'Practice':record?'New best':milestone?`✦ ${game.milestone}`:game.daily?'Daily':'';
  if(tag!==hudTagText){
    hudTagText=tag;
    const el=$('hud-tag');
    el.textContent=tag;
    el.hidden=!tag;
  }
}
function updateSettings(){
  for(const input of document.querySelectorAll('input[name="sensitivity"]'))input.checked=input.value===settings.swipeSensitivity;
  for(const channel of ['music','effects']){
    const percent=Math.round(settings[`${channel}Volume`]*100);
    $(`${channel}-volume`).value=percent;$(`${channel}-level`).textContent=`${percent}%`;
    $(`${channel}-volume`).setAttribute('aria-valuetext',`${percent} percent`);
  }
}
function saveSettings(){try{localStorage.setItem('nachtwendel-settings',JSON.stringify(settings));}catch{}}
function endDragging(){gesture.cancel();pointer=null;game.endDrag();arrival.endDrag();}
function hidePanels(){for(const id of ['intro','menu','ending','settings-picker','practice-picker','skin-picker'])$(id).hidden=true;canvas.parentElement.classList.remove('menu-open');$('pause').hidden=false;$('pause').disabled=false;$('pause').setAttribute('aria-label','Pause game');updateHud();}
function drawSkinPreview(skinId){
  const el=$('skin-preview'),ctx=el.getContext('2d');
  ctx.imageSmoothingEnabled=false;
  ctx.fillStyle='#10100f';ctx.fillRect(0,0,el.width,el.height);
  ctx.fillStyle='#3a3a37';ctx.fillRect(14,76,58,1);ctx.fillRect(14,69,27,1);ctx.fillRect(41,69,1,7);
  drawBoy(ctx,{x:50,y:76,skin:skinId,motion:{from:0,to:1,elapsed:.11,duration:.22},distance:.5,speed:7,climbing:true,time:0,reduced:true},'#e5e3da','#10100f');
}
function renderSkinPicker(){
  const unlockedCount=SKINS.filter(s=>isSkinUnlocked(s.id,best,feats)).length;
  $('skin-summary').textContent=`${unlockedCount} of ${SKINS.length} unlocked · Best ${best}`;
  const shown=SKINS.find(s=>s.id===previewSkin)||SKINS[0];
  const shownUnlocked=isSkinUnlocked(shown.id,best,feats);
  const req=skinRequirement(shown,feats);
  drawSkinPreview(shown.id);
  $('skin-name').textContent=shown.name;
  $('skin-note').textContent=shownUnlocked?shown.note:`${req.full} · ${shown.note}`;
  const grid=$('skin-grid');grid.textContent='';
  for(const skin of SKINS){
    const unlocked=isSkinUnlocked(skin.id,best,feats),active=skin.id===selectedSkin,btn=document.createElement('button');
    btn.type='button';btn.dataset.skin=skin.id;
    btn.className='skin-option'+(active?' active':'')+(unlocked?'':' locked')+(skin.id===previewSkin?' previewing':'');
    const title=document.createElement('span');title.textContent=skin.name;
    const meta=document.createElement('span');meta.className='skin-meta';
    meta.textContent=active?'Equipped':unlocked?'Unlocked':skinRequirement(skin,feats).short;
    btn.append(title,meta);
    btn.addEventListener('click',e=>{
      e.stopPropagation();previewSkin=skin.id;haptic('selection');
      if(unlocked){
        selectedSkin=skin.id;mainGame.skin=lessonGame.skin=selectedSkin;
        try{localStorage.setItem(SKIN_KEY,selectedSkin);}catch{}
        if(inside())renderer.draw(game,0);else outdoor.draw(arrival,selectedSkin);
      }
      renderSkinPicker();
    });
    grid.append(btn);
  }
}
function openSkins(from){
  $('logo')?.classList.add('revealed');
  skinReturnTo=from;previewSkin=from==='ending'&&recentUnlock?recentUnlock:selectedSkin;
  $(from).hidden=true;$('skin-picker').hidden=false;$('pause').disabled=true;
  canvas.parentElement.classList.add('menu-open');
  renderSkinPicker();haptic('selection');
}
function closeSkins(){
  $('skin-picker').hidden=true;
  $(skinReturnTo).hidden=false;
  if(skinReturnTo==='intro')canvas.parentElement.classList.remove('menu-open');
  haptic('selection');
}
function updatePausePanel(){
  const prefix=daily?`Daily · ${daily.day} UTC · `:'';
  $('pause-score').textContent=game.practice?`Practice · ${game.practice.label}`:inside()?`${prefix}${game.highest} ${game.highest===1?'step':'steps'} · Best ${daily?getDailyBest(daily.day):best}`:'At the moonlit threshold.';
  $('new').textContent=game.practice?'Return to run':'New run';$('practice-open').textContent=game.practice?'Change lesson':'Practice';
}
function startPractice(kind){
  if(!PRACTICE_LESSONS[kind])return;
  endDragging();lessonGame.startPractice(kind);game=lessonGame;renderer.reset();paused=false;finished=false;lastScore=-1;entryFade=0;
  hidePanels();canvas.setAttribute('aria-label',INDOOR_LABEL);sound.setScene('tower');sound.reset();sound.setPaused(false);sound.unlock();updateSound();message(game.practice.hint,4);
  wake(true);
}
function leavePractice(){
  if(!game.practice)return;
  endDragging();game=mainGame;renderer.reset();renderer.camera=game.position;lastScore=-1;finished=false;paused=true;needsPaint=false;
  hidePanels();updatePausePanel();$('menu').hidden=false;$('pause').hidden=true;$('pause').disabled=true;canvas.parentElement.classList.add('menu-open');$('pause').setAttribute('aria-label','Resume game');updateHud();
  if(inside())renderer.draw(game,0);else outdoor.draw(arrival,selectedSkin);
  stopLoop();
  sound.setScene(arrival.phase==='entered'?'tower':'outside');sound.setPaused(true);$('hint').textContent='';hintUntil=game.time;updateSound();
  $('score').textContent=inside()?`${game.highest} ${game.highest===1?'step':'steps'}`:'Outside the tower.';
}
function retry(){
  if(game.practice){startPractice(game.practice.kind);return;}
  maybeShowInterstitial(()=>{clearSavedRun();startRun();});
}
function returnToTitle(){
  if((!game.practice&&inside()&&!finished)||(game.practice&&arrival.phase==='entered'&&mainGame.highest>=1))saveActiveRun();
  endDragging();game=mainGame;daily=null;
  arrival.reset();outdoor.reset();
  paused=false;finished=false;entryFade=0;lastScore=-1;needsPaint=true;
  for(const id of ['menu','ending','settings-picker','practice-picker','skin-picker'])$(id).hidden=true;
  $('logo')?.classList.add('revealed');
  $('intro').hidden=false;$('pause').hidden=true;$('pause').disabled=true;
  canvas.parentElement.classList.remove('menu-open');
  canvas.setAttribute('aria-label',OUTDOOR_LABEL);
  $('score').textContent='The moonlit meadow.';$('hint').textContent='';
  sound.setScene('outside');sound.setPaused(false);updateSound();
  updateContinueButton();updateHud();haptic('selection');
  outdoor.draw(arrival,selectedSkin);
  wake(true);
}
function startApproach(){
  clearSavedRun();endDragging();game=mainGame;
  if(arrival.phase!=='title')arrival.reset();outdoor.reset();arrival.begin();game.reset(best);game.daily=daily;game.phase='ready';paused=false;finished=false;
  endDragging();hidePanels();canvas.setAttribute('aria-label',OUTDOOR_LABEL);sound.setScene('outside');sound.setPaused(false);sound.unlock();updateSound();
  $('score').textContent='Outside the tower.';$('hint').textContent='';
  wake(true);
}
function resumeSavedRun(){
  const saved=loadSavedRun();
  if(!saved)return false;
  endDragging();game=mainGame;daily=saved.daily;
  if(!game.restoreRun(saved,best,dailyTower().day)){clearSavedRun();updateContinueButton();return false;}
  arrival.phase='entered';arrival.paused=false;
  renderer.reset();renderer.camera=game.position;
  paused=true;finished=false;lastScore=game.highest;entryFade=0;needsPaint=false;
  hidePanels();canvas.setAttribute('aria-label',INDOOR_LABEL);
  sound.setScene('tower');sound.reset();sound.setPaused(true);sound.unlock();
  updatePausePanel();
  $('menu').hidden=false;$('pause').hidden=true;$('pause').disabled=true;canvas.parentElement.classList.add('menu-open');
  $('pause').setAttribute('aria-label','Resume game');updateSound();updateHud();
  $('score').textContent=`${game.highest} ${game.highest===1?'step':'steps'}`;$('hint').textContent='';
  renderer.draw(game,0);
  stopLoop();
  return true;
}
function startRun(fromGate=false){
  endDragging();game=mainGame;
  arrival.phase='entered';arrival.paused=false;game.fixedSeed=daily?.seed;game.reset(daily?0:best);game.daily=daily;renderer.reset();paused=false;finished=false;lastScore=-1;runStartTime=0;
  endDragging();hidePanels();canvas.setAttribute('aria-label',INDOOR_LABEL);sound.setScene('tower');sound.reset();sound.setPaused(false);sound.unlock();updateSound();
  entryFade=fromGate?.5:0;message('Right to climb · left to retreat · release to stop',3.5);
  wake(true);
}
function pause(){
  if(!$('skin-picker').hidden){closeSkins();return;}
  if(!$('settings-picker').hidden){$('settings-picker').hidden=true;$('menu').hidden=false;$('pause').hidden=true;$('pause').disabled=true;haptic('selection');return;}
  if(!$('practice-picker').hidden){$('practice-picker').hidden=true;$('menu').hidden=false;$('pause').hidden=true;$('pause').disabled=true;haptic('selection');return;}
  if((arrival.phase==='title'&&!game.practice)||['dead','dying','complete'].includes(game.phase))return;
  if(!paused){
    paused=true;if(inside())game.pause();else arrival.pause();endDragging();sound.setPaused(true);
    saveActiveRun();updatePausePanel();stopLoop();haptic('selection');
    $('menu').hidden=false;$('pause').hidden=true;$('pause').disabled=true;canvas.parentElement.classList.add('menu-open');$('pause').setAttribute('aria-label','Resume game');updateSound();updateHud();
  }else{
    paused=false;if(inside())game.resume();else arrival.resume();sound.setPaused(false);sound.unlock();haptic('selection');$('menu').hidden=true;$('pause').hidden=false;$('pause').disabled=false;canvas.parentElement.classList.remove('menu-open');$('pause').setAttribute('aria-label','Pause game');updateHud();
    wake(true);
  }
}
function request(direction){
  if(paused||!$('skin-picker').hidden||!$('settings-picker').hidden||!$('practice-picker').hidden)return;
  if(arrival.phase==='title'&&!game.practice)startApproach();
  sound.unlock();
  if(inside()&&game.phase==='playing')game.requestStep(direction);
}
function command(input){
  if(!input||paused)return;
  if(!input.swipe){request(input.direction);return;}
  sound.unlock();
  if(inside()&&game.phase==='playing')game.dragBy(input.delta,input.speed);
}
function end(){
  $('share-score').hidden=!!game.practice;$('save-card').hidden=true;$('card-preview').hidden=true;$('share-status').textContent='';$('skin-unlock').hidden=true;recentUnlock=null;
  finished=true;$('pause').hidden=true;$('pause').disabled=true;updateHud();endDragging();
  const skinsBtn=$('skins-ending');skinsBtn.classList.remove('has-unlock');
  if(game.practice){
    const success=game.phase==='complete';
    const unlocked=success?recordFeat(f=>{if(!f.practiceLessons.includes(game.practice.kind))f.practiceLessons.push(game.practice.kind);},false):[];
    $('cause').textContent=success?'A little braver.':deathDetails(game.death).title;
    $('result').textContent=success?'Lesson complete.':'Try this obstacle again.';
    $('best').textContent=`Practice · ${game.practice.label}`;$('reflection').hidden=true;
    if(unlocked.length){
      recentUnlock=unlocked[0].id;
      $('skin-unlock').textContent=`Cloak unlocked: ${unlocked.map(s=>s.name).join(', ')}`;$('skin-unlock').hidden=false;
      skinsBtn.hidden=false;skinsBtn.textContent='Cloaks · New';skinsBtn.classList.add('has-unlock');
    }else skinsBtn.hidden=true;
    $('advice').textContent=success?game.practice.success:game.practice.hint;
    $('restart').textContent='Repeat lesson';$('next-lesson').hidden=!success;$('leave-practice').hidden=false;$('ending-note').textContent='Practice does not affect your best.';
    $('ending').hidden=false;canvas.parentElement.classList.add('menu-open');$('hint').textContent='';sound.setPaused(true);return;
  }
  clearSavedRun();
  adPacer.recordRun(Math.max(0,game.time-runStartTime),{practice:false});
  runStartTime=game.time;
  const previousBest=daily?getDailyBest(daily.day):best;
  const record=game.highest>previousBest;
  let unlocked=[];
  if(record){
    if(daily)setDailyBest(daily.day,game.highest);
    else{
      unlocked=newlyUnlockedSkins(best,game.highest,feats,feats);
      best=game.highest;try{localStorage.setItem('nachtwendel-best',String(best));}catch{}
    }
  }
  if(daily&&game.highest>=1&&!feats.daily){
    unlocked=[...unlocked,...recordFeat(f=>{f.daily=true;},false)];
  }
  const details=deathDetails(game.death);
  $('cause').textContent=details.title;
  $('result').textContent=`${game.highest} ${game.highest===1?'step':'steps'}.`;
  $('best').textContent=daily?`Daily tower · ${daily.day} UTC · Best ${Math.max(previousBest,game.highest)}`:record?`New best: ${best}`:`Best: ${best}`;
  skinsBtn.hidden=false;
  if(unlocked.length){
    recentUnlock=unlocked[0].id;
    $('skin-unlock').textContent=`Cloak unlocked: ${unlocked.map(s=>s.name).join(', ')}`;
    $('skin-unlock').hidden=false;
    skinsBtn.textContent='Cloaks · New';skinsBtn.classList.add('has-unlock');
  }else skinsBtn.textContent='Cloaks';
  $('reflection').hidden=false;$('reflection').textContent=runReflection(game.highest,previousBest);
  $('advice').textContent=details.advice;
  $('restart').textContent='Try again';$('next-lesson').hidden=true;$('leave-practice').hidden=true;$('ending-note').textContent='One tap. Another ascent.';
  updateReviveButton();
  $('ending').hidden=false;canvas.parentElement.classList.add('menu-open');$('hint').textContent='';sound.setPaused(true);
}
$('continue-run').addEventListener('click',e=>{e.stopPropagation();resumeSavedRun();});
$('daily').addEventListener('click',e=>{e.stopPropagation();daily=dailyTower();startApproach();});
$('skins-intro').addEventListener('click',e=>{e.stopPropagation();openSkins('intro');});
$('skins-menu').addEventListener('click',e=>{e.stopPropagation();openSkins('menu');});
$('skins-ending').addEventListener('click',e=>{e.stopPropagation();openSkins('ending');});
$('skin-back').addEventListener('click',e=>{e.stopPropagation();closeSkins();});
$('skin-picker').addEventListener('click',e=>e.stopPropagation());
$('share-score').addEventListener('click',async e=>{
  e.stopPropagation();
  const button=e.currentTarget;button.disabled=true;
  try{
    const details=deathDetails(game.death),zone=towerZone(game.highest);
    const label=daily?`DAILY ${daily.day} UTC`:`BEST ${best} · THE HOLLOW SPIRE`;
    const card=scoreCard(canvas,game.highest,{label,cause:details.title,region:zone.name,skin:selectedSkin});
    if(iosBridge()?.shareCard||androidBridge()?.shareCard){
      const dataUrl=card.toDataURL('image/png');
      $('card-preview').src=dataUrl;$('card-preview').hidden=false;
      shareNativeCard(dataUrl,'The Hollow Spire');
      return;
    }
    const blob=await new Promise(resolve=>card.toBlob(resolve,'image/png'));
    if(!blob)throw new Error('Image unavailable');
    if(cardURL)URL.revokeObjectURL(cardURL);cardURL=URL.createObjectURL(blob);
    $('card-preview').src=cardURL;$('card-preview').hidden=false;
    $('save-card').href=cardURL;$('save-card').hidden=false;
    const file=new File([blob],'hollow-spire.png',{type:'image/png'});
    if(navigator.canShare?.({files:[file]})&&navigator.share){
      try{await navigator.share({files:[file],title:'The Hollow Spire'});}catch(error){if(error.name!=='AbortError')$('share-status').textContent='Your card is ready to save below.';}
    }else $('share-status').textContent='Your card is ready to save below.';
  }catch{$('share-status').textContent='Could not create the card. Please try again.';}
  finally{button.disabled=false;}
});
$('card-preview').addEventListener('click',e=>e.stopPropagation());
$('save-card').addEventListener('click',e=>e.stopPropagation());
$('start').addEventListener('click',e=>{e.stopPropagation();daily=null;startApproach();});
$('new').addEventListener('click',e=>{e.stopPropagation();if(game.practice)leavePractice();else{daily=null;startApproach();}});
$('title-menu').addEventListener('click',e=>{e.stopPropagation();returnToTitle();});
$('title-ending').addEventListener('click',e=>{e.stopPropagation();returnToTitle();});
$('revive').addEventListener('click',e=>{e.stopPropagation();triggerRevive();});
$('restart').addEventListener('click',e=>{e.stopPropagation();retry();});
$('remove-ads').addEventListener('click',e=>{
  e.stopPropagation();if(adsRemoved)return;
  $('iap-status').textContent='Opening store…';$('remove-ads').disabled=true;
  try{
    if(iosBridge()?.iap)iosBridge().iap.postMessage({action:'purchaseRemoveAds'});
    else androidBridge()?.purchaseRemoveAds?.();
  }catch{window.__hollowNative.onIapError('Store unavailable.');}
});
$('restore-purchases').addEventListener('click',e=>{
  e.stopPropagation();
  $('iap-status').textContent='Checking purchases…';$('restore-purchases').disabled=true;
  try{
    if(iosBridge()?.iap)iosBridge().iap.postMessage({action:'restorePurchases'});
    else androidBridge()?.restorePurchases?.();
  }catch{window.__hollowNative.onIapError('Store unavailable.');}
});
$('settings-open').addEventListener('click',()=>{$('menu').hidden=true;$('settings-picker').hidden=false;$('pause').disabled=true;haptic('selection');});
$('settings-back').addEventListener('click',pause);
$('practice-open').addEventListener('click',()=>{$('menu').hidden=true;$('practice-picker').hidden=false;$('pause').disabled=true;haptic('selection');});
$('practice-back').addEventListener('click',pause);
for(const button of document.querySelectorAll('[data-lesson]'))button.addEventListener('click',()=>startPractice(button.dataset.lesson));
$('next-lesson').addEventListener('click',e=>{e.stopPropagation();const kinds=Object.keys(PRACTICE_LESSONS);startPractice(kinds[(kinds.indexOf(game.practice.kind)+1)%kinds.length]);});
$('leave-practice').addEventListener('click',e=>{e.stopPropagation();leavePractice();});
$('pause').addEventListener('click',pause);$('resume').addEventListener('click',pause);
$('sound').addEventListener('click',()=>{sound.toggle();updateSound();});
$('listen').addEventListener('click',e=>{
  e.stopPropagation();sound.toggle();updateSound();
});
for(const input of document.querySelectorAll('input[name="sensitivity"]'))input.addEventListener('change',()=>{
  if(!input.checked)return;endDragging();settings.swipeSensitivity=input.value;gesture.setSensitivity(input.value);saveSettings();
});
for(const channel of ['music','effects']){
  $(`${channel}-volume`).addEventListener('input',()=>{
    settings[`${channel}Volume`]=Number($(`${channel}-volume`).value)/100;
    sound.setVolumes(settings.musicVolume,settings.effectsVolume);updateSettings();
  });
  $(`${channel}-volume`).addEventListener('change',saveSettings);
}
$('ending').addEventListener('click',e=>{if(e.target===$('ending')&&$('card-preview').hidden)retry();});
$('logo')?.addEventListener('animationend',()=>$('logo').classList.add('revealed'),{once:true});
canvas.addEventListener('pointerdown',e=>{
  if(pointer!==null||paused||!$('skin-picker').hidden||game.phase==='dying'||(!game.practice&&arrival.phase==='gate'))return;
  e.preventDefault();sound.unlock();updateSound();
  if(arrival.phase==='title'&&!game.practice){daily=null;startApproach();return;}
  if(!inside())return;
  if(game.phase==='dead'||game.phase==='complete'){retry();return;}
  pointer=e.pointerId;pointerStart=e.timeStamp;canvas.setPointerCapture(e.pointerId);
  const rect=canvas.getBoundingClientRect();gesture.begin(e.clientX,e.clientY,rect.width,rect.left,e.timeStamp);
});
canvas.addEventListener('pointermove',e=>{
  if(pointer!==e.pointerId)return;e.preventDefault();command(gesture.update(e.clientX,e.clientY,e.timeStamp));
});
canvas.addEventListener('pointerup',e=>{
  if(pointer!==e.pointerId)return;e.preventDefault();
  const input=gesture.end(e.clientX,e.clientY,{tap:true,duration:e.timeStamp-pointerStart});
  pointer=null;command(input);game.endDrag();arrival.endDrag();
});
canvas.addEventListener('pointercancel',endDragging);
canvas.addEventListener('lostpointercapture',()=>{if(pointer!==null)endDragging();});
canvas.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
window.addEventListener('keydown',e=>{
  const key=e.key.toLowerCase();
  if(e.target.closest?.('input,select,textarea,summary')&&key!=='escape')return;
  if(e.target.closest?.('button')&&(key==='enter'||key===' '))return;
  if(['arrowright','arrowleft','d','a',' ','escape','enter'].includes(key))e.preventDefault();
  if(e.repeat)return;
  if(key===' '||key==='escape'){
    if(key===' '&&!$('ending').hidden&&$('skin-picker').hidden){retry();return;}
    pause();return;
  }
  if(key==='enter'&&arrival.phase==='title'&&!game.practice&&$('skin-picker').hidden){daily=null;startApproach();return;}
  if(key==='enter'&&!$('ending').hidden&&$('skin-picker').hidden){retry();return;}
  if(key==='arrowright'||key==='d')request(1);
  if(key==='arrowleft'||key==='a')request(-1);
});
window.addEventListener('blur',()=>{saveActiveRun();if(!paused&&arrival.phase!=='title'&&game.phase!=='dead'&&game.phase!=='dying')pause();});
window.addEventListener('pagehide',()=>{saveActiveRun();stopLoop();sound.suspend();});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    saveActiveRun();
    if(!paused&&arrival.phase!=='title'&&game.phase!=='dead'&&game.phase!=='dying')pause();
    stopLoop();sound.suspend();
  }else{
    if(!paused)sound.unlock();
    wake(false);
  }
});
outdoor.reduced.addEventListener?.('change',()=>wake(true));
new ResizeObserver(()=>{renderer.resize();wake(true);}).observe(canvas);
function frame(now){
  rafId=0;
  if(document.hidden){pacer.reset();return;}
  const step=pacer.step(now,frameInterval(loopState()),needsPaint);
  if(!step.render){
    if(shouldKeepRunning(loopState()))rafId=requestAnimationFrame(frame);
    return;
  }
  const dt=paused||finished?0:step.dt;
  if(!inside()){
    if(!paused){
      arrival.tick(dt);
      for(const event of arrival.drainEvents()){
        sound.event(event);
        if(event.type==='field-step')haptic('light');
        if(event.type==='gate-enter'){$('hint').textContent='';endDragging();}
        if(event.type==='gate-close'){outdoor.shake(2.2,.24);haptic('heavy');}
        if(event.type==='entered')startRun(true);
      }
    }
  }
  if(inside()){
    if(!paused&&!finished)game.tick(dt);
    for(const event of game.drainEvents()){
      sound.event(event.type==='step'?{...event,environment:footstepEnvironment(event.n,game.layout)}:event);
      if(event.type==='step')haptic('light');
      if(event.type==='notice'){
        const first=event.introduction?'First encounter. ':'';
        message(first+{sleeper:'Slow down. Pause to close the eye.',bell:'Stop before the bell. Wait for three tolls.',spear:'Four spear sockets. Wait for them to retract.',ghost:'Eyes in the window. Stand still until they fade.',retract:'No carpet: these steps slide. Watch the torn edges.',crumble:'This cracked step will not hold for long.',watcher:'A mask in the window. Stand still.'}[event.kind],event.introduction?5:3.2);
      }
      if(event.type==='toll'){
        renderer.shake(event.count===3?2.1:event.count===2?1.4:1,event.count===3?.24:.15);
        haptic(event.count===3?'heavy':'medium');
        message(['','I  ·  ·    Stop before the bell','I  I  ·    Stand still','I  I  I    Hold still'][event.count],1.3);
      }
      if(event.type==='death'){renderer.shake(event.kind==='spear'||event.kind==='bell'?2.4:1.8,.24);haptic('error');}
      if((event.type==='spear-out'||event.type==='stone-in')&&event.distance<3.5){renderer.shake(1,.12);haptic('light');}
      if(event.type==='warning'&&event.kind==='sleeper'){haptic('warning');message('The eye is opening. Stop!',1);}
      if(event.type==='clear'){
        haptic('success');
        const bellUnlock=!game.practice&&event.kind==='bell'&&!feats.bell?recordFeat(f=>{f.bell=true;},true):[];
        if(!bellUnlock.length)message(event.kind==='bell'?'The bell is silent. You may pass.':game.practice?'The ghost is fading. Keep climbing to the upper landing.':'The ghost is fading. You may pass.',1.6);
      }
      if(event.type==='visitor'){
        const visitorUnlock=!game.practice&&!feats.visitor?recordFeat(f=>{f.visitor=true;},true):[];
        if(!visitorUnlock.length)message('Someone watches from beyond the window…',3.4);
      }
      if(event.type==='milestone'){haptic('success');message(`${event.n} steps into the dark.`,2.5);}
      if(event.type==='record')haptic('success');
      if(event.type==='rest'){
        haptic('success');
        const zone=towerZone(event.n);
        if(zone.start===event.n)renderer.showRegion(zone.name,game.time);
        message((zone.start===event.n?zone.name:'A quiet landing')+' · Rest on the bench a while and watch the sky.',6);
      }
      if(event.type==='warning'&&event.kind==='crumble'){renderer.shake(1.2,.14);haptic('warning');message('The step is breaking. Move or retreat!',1);}
    }
    if(game.phase==='playing'){
      if(!game.practice&&!feats.sleep&&game.benchRest.sleep>=.9)recordFeat(f=>{f.sleep=true;},true);
      if(game.warningGhost){$('hint').textContent='Stand still …';hintUntil=game.time+.1;}
      else if(game.time>hintUntil)$('hint').textContent=lessonHint();
      sound.ambient(game.time,game.position,game.benchRest.sleep);
    }
    if(game.highest!==lastScore){lastScore=game.highest;$('score').textContent=game.practice?`Practice · ${game.practice.label}`:`${game.highest} ${game.highest===1?'step':'steps'}`;if(!game.practice)saveActiveRun();}
    updateHud();
    if((game.phase==='dead'||game.phase==='complete')&&!finished)end();
    if(!paused||needsPaint){renderer.draw(game,dt);needsPaint=false;}
    if(entryFade>0){outdoor.veil(entryFade/.5);if(!paused)entryFade=Math.max(0,entryFade-dt);}
  }else{
    if(!paused)sound.outdoors(arrival.time);
    outdoor.draw(arrival,selectedSkin);needsPaint=false;
  }
  if(shouldKeepRunning(loopState()))rafId=requestAnimationFrame(frame);
  else pacer.reset();
}
const unlockAudio=()=>{if(sound.enabled&&(!sound.context||sound.context.state!=='running'))sound.unlock();};
for(const ev of ['touchstart','pointerdown','click','keydown'])window.addEventListener(ev,unlockAudio,{capture:true,passive:true});
updateSound();updateSettings();updateContinueButton();updateMonetizationUI();wake(true);
if('serviceWorker' in navigator&&(location.protocol==='https:'||location.protocol==='http:'))navigator.serviceWorker.register('./sw.js').catch(()=>{});
