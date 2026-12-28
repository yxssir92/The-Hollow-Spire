// Quiet original chiptune, generated locally. No audio files or external services.
export const MELODY = [50,null,57,null,53,51,null,45,50,null,58,57,53,null,51,48,50,null,57,53,51,null,48,45,46,null,53,52,51,48,45,null];
export const BEAT_TIME=.52;
export function musicProfile(step=0){
  const zone=Math.floor(Math.max(0,Number.isFinite(step)?step:0)/160)%3;
  return [{transpose:0,cutoff:650,volume:1},{transpose:-2,cutoff:900,volume:.95},{transpose:3,cutoff:760,volume:.9}][zone];
}
export const melodyAt=(time,step=0)=>{
  const note=MELODY[Math.floor(Math.max(0,time)/BEAT_TIME)%MELODY.length];
  return note===null?null:note+musicProfile(step).transpose;
};
const frequency=midi=>440*2**((midi-69)/12);
export const spearVolume=distance=>.48*Math.max(0,1-Math.abs(distance)/11)**1.4;
export function footstepProfile(environment='stone'){
  return ({open:{body:.1,volume:.43,cutoff:330,noise:.13,echoes:[]},arch:{body:.16,volume:.47,cutoff:510,noise:.18,echoes:[.06,.115]},gallery:{body:.14,volume:.45,cutoff:440,noise:.16,echoes:[.075]}})[environment]||{body:.14,volume:.5,cutoff:480,noise:.21,echoes:[]};
}
export class Soundscape {
  constructor(){this.enabled=true;this.paused=false;this.scene='tower';this.lastBeat=-1;this.lastWind=-1;this.musicStep=null;this.musicVolume=this.effectsVolume=1;try{this.enabled=window.localStorage?.getItem('nachtwendel-audio')!=='off';}catch{}}
  reset(){this.lastBeat=-1;this.musicStep=null;}
  unlock(){
    if(!this.enabled)return;
    try{
      if(!this.context){
        const Context=window.AudioContext||window.webkitAudioContext;if(!Context)return;
        this.context=new Context();this.master=this.context.createGain();this.master.gain.value=.36;this.master.connect(this.context.destination);
        this.musicBus=this.context.createGain();this.musicBus.gain.value=this.musicVolume;this.musicBus.connect(this.master);
        this.effectsBus=this.context.createGain();this.effectsBus.gain.value=this.effectsVolume;this.effectsBus.connect(this.master);
        this.outsideBus=this.context.createGain();this.outsideBus.gain.value=this.scene==='outside'?1:0;this.outsideBus.connect(this.effectsBus);
        const buffer=this.context.createBuffer(1,this.context.sampleRate,this.context.sampleRate),data=buffer.getChannelData(0);
        let seed=7919,brown=0;for(let i=0;i<data.length;i++){seed=(seed*16807)%2147483647;brown=(brown+(seed/2147483647*2-1)*.04)/1.02;data[i]=brown*5;}
        this.noise=buffer;
        // Keep a buffer only for brief footfalls and moving stone. No looping noise,
        // fire hiss or always-on background source is started.
      }
      this.context.resume().catch(()=>{});this.apply();
    }catch{/* Unavailable audio must not interrupt the game. */}
  }
  apply(){if(this.master)this.master.gain.setTargetAtTime(this.enabled&&!this.paused ? .36 : 0,this.context.currentTime,.035);}
  setPaused(value){this.paused=value;this.apply();}
  setVolumes(music,effects){
    const clamp=v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):1;
    this.musicVolume=clamp(music);this.effectsVolume=clamp(effects);
    if(this.context){
      this.musicBus.gain.setTargetAtTime(this.musicVolume,this.context.currentTime,.035);
      this.effectsBus.gain.setTargetAtTime(this.effectsVolume,this.context.currentTime,.035);
    }
  }
  setScene(scene){
    if(scene===this.scene)return;
    this.scene=scene;this.lastBeat=this.lastWind=-1;this.musicStep=null;
    if(this.outsideBus)this.outsideBus.gain.setTargetAtTime(scene==='outside'?1:0,this.context.currentTime,.06);
  }
  toggle(){this.enabled=!this.enabled;try{window.localStorage?.setItem('nachtwendel-audio',this.enabled?'on':'off');}catch{}if(this.enabled)this.unlock();this.apply();}
  tone(frequency,duration=.1,volume=.2,type='sine',end=frequency,cutoff=0,delay=0,bus=this.effectsBus){
    if(!this.context||!this.enabled||this.paused)return;
    const c=this.context,t=c.currentTime+delay,o=c.createOscillator(),g=c.createGain();o.type=type;
    o.frequency.setValueAtTime(frequency,t);o.frequency.exponentialRampToValueAtTime(Math.max(1,end),t+duration);
    g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(volume,t+.004);g.gain.exponentialRampToValueAtTime(.001,t+duration);
    if(cutoff){const filter=c.createBiquadFilter();filter.type='lowpass';filter.frequency.value=cutoff;o.connect(filter);filter.connect(g);}else o.connect(g);
    g.connect(bus);o.start(t);o.stop(t+duration+.01);
  }
  knock(n,environment='stone'){
    if(!this.context||!this.enabled||this.paused)return;
    const profile=footstepProfile(environment);
    this.tone(88+(n%2)*7,profile.body,profile.volume,'sine',38);
    for(const [i,delay] of profile.echoes.entries())this.tone(82,.16,.07/(i+1),'triangle',37,420,delay);
    this.tone(47,.18,.08,'triangle',31,240);
    const c=this.context,t=c.currentTime,source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();
    source.buffer=this.noise;filter.type='lowpass';filter.frequency.value=profile.cutoff;
    gain.gain.setValueAtTime(profile.noise,t);gain.gain.exponentialRampToValueAtTime(.001,t+.065);
    source.connect(filter);filter.connect(gain);gain.connect(this.effectsBus);source.start(t);source.stop(t+.07);
  }
  stone(event){
    if(!this.context||!this.enabled||this.paused)return;
    const volume=spearVolume(event.distance)*.8;if(volume<=0)return;
    const inward=event.type==='stone-in',c=this.context,t=c.currentTime;
    // Low, finite friction, followed by a stone stop. Never a looping hiss.
    const source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();
    source.buffer=this.noise;filter.type='lowpass';filter.frequency.setValueAtTime(inward?420:270,t);
    filter.frequency.exponentialRampToValueAtTime(inward?160:430,t+.55);
    gain.gain.setValueAtTime(.001,t);gain.gain.linearRampToValueAtTime(volume,t+.09);
    gain.gain.setValueAtTime(volume*.65,t+.39);gain.gain.exponentialRampToValueAtTime(.001,t+.65);
    source.connect(filter);filter.connect(gain);gain.connect(this.effectsBus);source.start(t);source.stop(t+.67);
    this.tone(inward?64:43,.63,volume*.7,'triangle',inward?32:60,220);
    this.tone(95,.14,volume*.5,'sine',37);
  }
  event(event){
    if(event.type==='practice-clear'){this.tone(220,.28,.1,'triangle',330);this.tone(330,.24,.07,'sine',440,0,.12);}
    if(event.type==='toll'){
      const f=event.count===3?110:147;
      this.tone(f,1,.28,'triangle',f,950);
      this.tone(f*2.03,.82,.13,'sine');
      this.tone(f*4.12,.4,.06,'sine');
    }
    if(event.type==='milestone'){
      // A restrained, bell-like partial stack, with a finite tail.
      this.tone(220,1.7,.17,'triangle',220,1600);
      this.tone(440,1.2,.09,'sine',440,0,.025);
      this.tone(660,.8,.04,'sine',660,0,.025);
    }
    if(event.type==='step')this.knock(event.n,event.environment);
    if(event.type==='field-step')this.tone(65,.1,.16,'triangle',32,220);
    if(event.type==='gate-enter'){
      this.tone(72,.9,.28,'triangle',29,380);this.tone(117,.7,.07,'sine',55);
    }
    if(event.type==='gate-close'){
      this.tone(79,.48,.7,'sine',22);this.tone(180,.18,.27,'sawtooth',48,700);
      this.tone(360,.08,.12,'square',120,900,.05);this.tone(660,.07,.08,'triangle',190,1100,.14);
      this.tone(45,.45,.16,'triangle',28,220,.16);
    }
    if(event.type==='entered')this.tone(52,1.1,.15,'triangle',37,250);
    if(event.type==='relief')this.tone(210,.2,.05,'sine',135,400);
    if(event.type==='stone-in'||event.type==='stone-out')this.stone(event);
    if(event.type==='spear-out'||event.type==='spear-in'){
      const volume=spearVolume(event.distance);
      if(volume>0){
        if(event.type==='spear-out'){this.tone(210,.14,volume,'triangle',62,1300);this.tone(760,.035,volume*.22,'square',260,1800);}
        else{this.tone(95,.17,volume*.8,'triangle',200,1000);this.tone(360,.05,volume*.2,'triangle',180);}
      }
    }
    if(event.type==='warning')this.tone(event.kind==='ghost'||event.kind==='watcher'?175:260,.15,.17,'triangle',75,900);
    if(event.type==='clear')this.tone(230,.25,.08,'sine',310);
    if(event.type==='death'){this.tone(110,.35,.35,'sawtooth',24,500);try{navigator.vibrate?.(18);}catch{}}
  }
  ambient(time,step=0,sleep=0){
    if(!this.context||!this.enabled||this.paused||this.scene!=='tower')return;
    const beat=Math.floor(time/BEAT_TIME);if(beat===this.lastBeat)return;this.lastBeat=beat;
    // Modulate at a phrase boundary so bass tails and the familiar motif stay coherent.
    if(this.musicStep===null||beat%MELODY.length===0)this.musicStep=step;
    const profile=musicProfile(this.musicStep),note=melodyAt(time,this.musicStep),soft=1-Math.min(1,Math.max(0,sleep))*.35;
    if(note!==null){const f=frequency(note);this.tone(f,.41,.11*profile.volume*soft,'square',f,profile.cutoff,0,this.musicBus);}
    if(beat%4===0){const bass=frequency((beat%16<8?38:34)+profile.transpose);this.tone(bass,1.4,.07*soft,'triangle',bass,380,0,this.musicBus);}
  }
  outdoors(time){
    if(!this.context||!this.enabled||this.paused||this.scene!=='outside'||(this.context.state&&this.context.state!=='running'))return;
    const wind=Math.floor(time/1.8);
    if(wind!==this.lastWind){
      this.lastWind=wind;
      const c=this.context,t=c.currentTime,source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();
      source.buffer=this.noise;source.playbackRate.value=.38;filter.type='lowpass';filter.frequency.value=340;
      gain.gain.setValueAtTime(.035,t);gain.gain.linearRampToValueAtTime(.15,t+.18);gain.gain.setValueAtTime(.1,t+1.4);gain.gain.exponentialRampToValueAtTime(.001,t+2.3);
      source.connect(filter);filter.connect(gain);gain.connect(this.outsideBus);source.start(t);source.stop(t+2.4);
    }

  }
}
