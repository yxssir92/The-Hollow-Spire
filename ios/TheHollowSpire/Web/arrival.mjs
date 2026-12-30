import { STEP_TIME } from './game-core.mjs?v=a1f858d461c4';
export const APPROACH_LENGTH=6,APPROACH_SPEED=1.4;
export class Arrival {
  constructor(){this.reset();}
  reset(){this.phase='title';this.time=0;this.position=0;this.gateAge=0;this.paused=false;this.events=[];}
  begin(){if(this.phase!=='title')return false;this.phase='outside';return true;}
  // The opening is automatic. Tower gestures cannot alter or interrupt it.
  endDrag(){}
  pause(){if(this.phase==='outside'||this.phase==='gate')this.paused=true;}
  resume(){this.paused=false;}
  get progress(){return this.position/APPROACH_LENGTH;}
  get closing(){return Math.max(0,Math.min(1,(this.gateAge-.45)/.65));}
  get walkDistance(){return this.position+(this.phase==='gate'?Math.min(.45,this.gateAge)*APPROACH_SPEED:0);}
  get visualMotion(){
    if(this.phase!=='outside'&&!(this.phase==='gate'&&this.gateAge<.45))return null;
    const from=Math.floor(this.walkDistance);
    return {from,to:from+1,elapsed:(this.walkDistance-from)*STEP_TIME,duration:STEP_TIME};
  }
  get movementSpeed(){return this.visualMotion?APPROACH_SPEED:0;}
  tick(dt){
    let remaining=Math.max(0,Math.min(10,dt));
    while(remaining>1e-8){const h=Math.min(remaining,1/120);remaining-=h;if(this.paused||this.phase==='entered')continue;
      this.time+=h;
      if(this.phase==='gate'){
        const before=this.gateAge;this.gateAge+=h;
        if(before<1.1&&this.gateAge>=1.1)this.events.push({type:'gate-close'});
        if(this.gateAge>=1.55){this.phase='entered';this.events.push({type:'entered'});}
      }else if(this.phase==='outside'){
        const before=this.position;this.position=Math.min(APPROACH_LENGTH,this.position+h*APPROACH_SPEED);
        if(Math.floor(this.position+1e-8)>Math.floor(before+1e-8))this.events.push({type:'field-step',n:Math.floor(this.position+1e-8)});
        if(this.position>=APPROACH_LENGTH-1e-8){this.position=APPROACH_LENGTH;this.phase='gate';this.gateAge=0;this.events.push({type:'gate-enter'});}
      }
    }
  }
  drainEvents(){return this.events.splice(0);}
}
