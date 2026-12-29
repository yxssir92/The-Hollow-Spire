import { seeded } from './game-core.mjs?v=a7d4ab3b3c38';
import { drawBoy, boyPose, CloakSway, GaitBlend } from './boy.mjs?v=a7d4ab3b3c38';
import { ScreenShake } from './geometry.mjs?v=a7d4ab3b3c38';
const PAPER='#e5e3da',INK='#10100f';
const BAYER=[0,48,12,60,3,51,15,63,32,16,44,28,35,19,47,31,8,56,4,52,11,59,7,55,40,24,36,20,43,27,39,23,2,50,14,62,1,49,13,61,34,18,46,30,33,17,45,29,10,58,6,54,9,57,5,53,42,26,38,22,41,25,37,21];
const BAYER_F=Float32Array.from(BAYER,v=>(v+.5)/64);
function packRGBA(r,g,b,a=255){return new Uint32Array(new Uint8Array([r,g,b,a]).buffer)[0];}
const COL_PAPER=packRGBA(229,227,218,255),COL_INK=packRGBA(16,16,15,255);
function poly(g,p,fill,stroke=null){g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=1;g.stroke();}}
function line(g,x,y,xx,yy,color){g.strokeStyle=color;g.lineWidth=1;g.beginPath();g.moveTo(x,y);g.lineTo(xx,yy);g.stroke();}
function arch(x,y,w,h){return [[x-w,y],[x-w,y-h+12],[x-w+3,y-h+5],[x,y-h],[x+w-3,y-h+5],[x+w,y-h+12],[x+w,y]];}
// Two hand-lettered alphabets. The tall I doubles as the spire.
function drawLogo(canvas){
  if(!canvas)return;
  const g=canvas.getContext('2d');
  g.fillStyle=PAPER;
  const small={
    T:[31,21,4,4,4,4,14],H:[27,10,10,14,10,10,27],E:[31,9,10,14,10,9,31],
    O:[14,17,17,17,17,17,14],L:[28,8,8,8,8,9,31],W:[21,21,21,21,21,21,10]
  };
  const large={
    S:[127,195,385,385,192,112,60,14,7,259,259,198,508],
    P:[510,99,99,99,99,102,124,96,96,96,96,96,240],
    I:[124,56,56,56,56,56,56,56,56,56,56,56,124],
    R:[510,99,99,99,99,102,124,120,108,102,102,99,243],
    E:[511,99,97,96,100,108,124,108,100,96,97,99,511]
  };
  function letter(rows,x,y,w,scale){
    rows.forEach((bits,j)=>{for(let i=0;i<w;i++)if(bits&(1<<(w-i-1)))g.fillRect(x+i*scale,y+j*scale,scale,scale);});
  }
  for(const [i,c] of [...'THE HOLLOW'].entries())if(c!==' ')letter(small[c],6+i*14,4,5,2);
  for(const [i,c] of [...'SPIRE'].entries())letter(large[c],1+i*30,24,9,3);
  g.fillRect(73,21,3,4);g.fillRect(74,18,1,6);
  g.fillRect(47,66,20,1);g.fillRect(82,66,20,1);
  letter([4,14,31,14,4],72,64,5,1);
}
export class Outdoor {
  constructor(canvas){drawLogo(document.getElementById('logo'));this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});this.scene=document.createElement('canvas');this.g=this.scene.getContext('2d',{alpha:false,willReadFrequently:true});this.skyBg=document.createElement('canvas');this.towerBg=document.createElement('canvas');this.reduced=matchMedia('(prefers-reduced-motion: reduce)');this.veils=new Map();this.cloak=new CloakSway();this.gait=new GaitBlend();this.shakeState=new ScreenShake();}
  reset(){this.gait.reset();this.shakeState.reset();}
  shake(strength=2.2,duration=.24){this.shakeState.trigger(strength,duration);}
  resize(){
    const W=this.canvas.width,H=this.canvas.height;
    this.scene.width=this.skyBg.width=this.towerBg.width=W;
    this.scene.height=this.skyBg.height=this.towerBg.height=H;
    this.g.imageSmoothingEnabled=false;
    this.outImg=this.ctx.createImageData(W,H);
    this.out32=new Uint32Array(this.outImg.data.buffer);
    const ground=Math.round(H*.775),horizon=Math.round(H*.55),mx=188,my=Math.round(H*.345),r=23;
    // Cache static sky, stars and moon once per viewport size.
    const sg=this.skyBg.getContext('2d',{alpha:false});sg.imageSmoothingEnabled=false;
    sg.fillStyle='#101010';sg.fillRect(0,0,W,H);
    for(let i=0;i<90;i++){const x=Math.floor(seeded(i+7)*W),y=Math.floor(seeded(i+330)*H*.58);sg.fillStyle=i%5?'#777':'#ddd';sg.fillRect(x,y,1,1);}
    for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++)if(x*x+y*y<=r*r){sg.fillStyle=seeded((x+40)*71+y+90)>.92?'#aaa':'#eee';sg.fillRect(mx+x,my+y,1,1);}
    for(const [dx,dy,rr] of [[-8,-4,4],[9,5,6],[-3,13,3]]){sg.strokeStyle='#999';sg.beginPath();sg.arc(mx+dx,my+dy,rr,0,Math.PI*1.6);sg.stroke();}
    // Cache static stone tower silhouette and doorway once per viewport size.
    const tg=this.towerBg.getContext('2d');tg.imageSmoothingEnabled=false;tg.clearRect(0,0,W,H);
    const top=-45,right=83;
    poly(tg,[[-10,top+7],[5,top],[20,top+4],[35,top-2],[54,top+5],[right,top+17],[right,ground+3],[-10,ground+9]],'#777','#111');
    poly(tg,[[-10,top+7],[16,top+2],[22,ground+5],[-10,ground+9]],'#242424');
    poly(tg,[[65,top+12],[83,top+17],[83,ground+3],[67,ground+6]],'#393939');
    for(let row=0;row<(ground-top)/15;row++){
      const y=top+row*15+7;
      line(tg,0,y,83,y+4,'#161616');
      if(row%6===1){
        poly(tg,[[0,y-4],[86,y],[86,y+4],[0,y]],'#333','#090909');
        line(tg,0,y-4,86,y,'#bbb');
      }
      for(let col=0;col<5;col++){const x=col*19+(row%2)*9;const sy=y+x*.05;
        line(tg,x,sy,x,sy+15,'#111');
        if(x<65&&seeded(row*17+col)>.4)line(tg,x+1,sy+1,x+13,sy+2,'#aaa');}
    }
    for(const y of [H*.22,H*.45])poly(tg,arch(47,y,4,26),'#0a0a0a','#aaa');
    poly(tg,arch(49,ground+1,22,74),'#bbb','#222');
    poly(tg,arch(49,ground,16,67),'#080808','#ddd');
    for(let i=0;i<4;i++)for(const side of [-1,1])line(tg,49+side*17,ground-i*12,49+side*22,ground-i*12,'#444');
    // Precompute grass blades and flower stems so per-frame drawing batches cleanly.
    this.grassX=new Int16Array(720);this.grassY=new Int16Array(720);this.grassH=new Uint8Array(720);this.grassP=new Float32Array(720);
    for(let i=0;i<720;i++){
      const x=Math.floor(seeded(i*3+71)*W),y=Math.floor(horizon+26+seeded(i*7+312)*(H-horizon-22));
      this.grassX[i]=x;this.grassY[i]=y;this.grassH[i]=2+Math.floor(seeded(i+54)*5);this.grassP[i]=x*.05+y*.015;
    }
    this.flowerX=new Int16Array(40);this.flowerY=new Int16Array(40);this.flowerP=new Float32Array(40);
    for(let i=0;i<40;i++){
      const x=Math.floor(75+seeded(i+916)*160),y=Math.floor(ground-22+seeded(i+201)*(H-ground+12));
      this.flowerX[i]=x;this.flowerY[i]=y;this.flowerP[i]=x*.05+y*.015;
    }
    const topPx=parseFloat(getComputedStyle(document.getElementById('pause')).top)||7;
    this.safeTop=Math.max(0,topPx-7)*W/this.canvas.getBoundingClientRect().width;
  }
  draw(arrival,skin='traveller'){
    if(this.scene.width!==this.canvas.width||this.scene.height!==this.canvas.height)this.resize();
    const g=this.g,W=this.scene.width,H=this.scene.height,t=this.reduced.matches?0:arrival.time,ground=Math.round(H*.775),horizon=Math.round(H*.55),my=Math.round(H*.345);
    g.drawImage(this.skyBg,0,0);
    const meteor=(t+12)%17;
    if(meteor<.95){
      for(let j=0;j<20;j++){
        const u=(meteor-j*.012)/.7;if(u<0||u>1)continue;
        g.fillStyle=j<3?'#fff':j<10?'#aaa':'#555';
        g.fillRect(Math.round(223-u*83),Math.round(H*.235+u*28),1,1);
      }
    }
    for(let i=0;i<5;i++){
      const x=((i*73+t*(i%2?1.3:.8))%340)-80,y=my-22+i*12;
      poly(g,[[x,y+8],[x+8,y+3],[x+23,y+3],[x+31,y],[x+42,y+4],[x+67,y+5],[x+81,y+9],[x+57,y+12],[x+9,y+11]],i%2?'#282828':'#555');
    }
    // Open hills and pale fog.
    poly(g,[[0,horizon-10],[35,horizon-20],[72,horizon-12],[120,horizon-26],[167,horizon-16],[210,horizon-24],[240,horizon-14],[240,ground],[0,ground]],'#4b4b4b');
    poly(g,[[0,horizon+11],[52,horizon+2],[106,horizon+12],[158,horizon-1],[211,horizon+5],[240,horizon],[240,ground],[0,ground]],'#686868');
    // Silver grass across a broad meadow, with a worn path to the threshold.
    poly(g,[[0,horizon+35],[40,horizon+24],[104,horizon+30],[173,horizon+18],[240,horizon+28],[240,H],[0,H]],'#414141');
    poly(g,[[47,ground-2],[70,ground-7],[240,ground+21],[240,ground+35],[145,ground+10],[58,ground+6]],'#777');
    const wind=t*1.4;
    g.lineWidth=1;
    g.strokeStyle='#9b9b9b';g.beginPath();
    for(let i=0;i<720;i++){
      const x=this.grassX[i],y=this.grassY[i],sway=Math.round(Math.sin(wind+this.grassP[i])*1.5);
      g.moveTo(x,y);g.lineTo(x-2+sway,y-this.grassH[i]);
    }
    g.stroke();
    g.strokeStyle='#bbb';g.beginPath();
    for(let i=0;i<720;i+=3){
      const x=this.grassX[i],y=this.grassY[i],sway=Math.round(Math.sin(wind+this.grassP[i])*1.5);
      g.moveTo(x,y);g.lineTo(x+2+sway,y-this.grassH[i]+1);
    }
    g.stroke();
    g.strokeStyle='#999';g.beginPath();
    for(let i=0;i<40;i++){
      const x=this.flowerX[i],y=this.flowerY[i],bud=x+Math.round(2*Math.sin(wind+this.flowerP[i]));
      g.moveTo(x,y);g.lineTo(bud,y-5);
    }
    g.stroke();
    g.fillStyle='#eee';
    for(let i=0;i<40;i++){
      const y=this.flowerY[i],bud=this.flowerX[i]+Math.round(2*Math.sin(wind+this.flowerP[i]));
      g.fillRect(bud-2,y-6,5,1);g.fillRect(bud,y-8,1,5);
    }
    g.fillStyle='#111';
    for(let i=0;i<40;i++){
      const y=this.flowerY[i],bud=this.flowerX[i]+Math.round(2*Math.sin(wind+this.flowerP[i]));
      g.fillRect(bud,y-6,1,1);
    }
    g.drawImage(this.towerBg,0,0);
    // The title uses the same boy at the right, not a separate illustration.
    const shake=this.shakeState.sample(arrival.time,this.reduced.matches);
    this.dither(g,W,H,shake);
    const out=this.ctx;
    const gate=arrival.phase==='gate',age=arrival.gateAge;
    out.save();if(shake.x||shake.y)out.translate(shake.x,shake.y);
    if(!gate||age<.49){
      const x=205-arrival.progress*153-(gate?Math.min(1,age/.45)*9:0);
      out.save();if(gate){out.beginPath();out.rect(26,ground-75,214,80);out.clip();}
      const opts={x,y:ground,skin,step:Math.floor(arrival.position),motion:arrival.visualMotion,distance:arrival.walkDistance,climbing:false,time:t,idleAge:arrival.phase==='title'?arrival.time:0,torchWind:.65+.2*Math.sin(t*.8),speed:arrival.movementSpeed,cloakSway:this.cloak.update(arrival.time,arrival.movementSpeed,this.reduced.matches),emotion:'shy',reduced:this.reduced.matches};
      opts.pose=this.gait.smooth(boyPose(opts),opts);
      drawBoy(out,opts,PAPER,INK);out.restore();
    }
    if(gate){
      const c=arrival.closing;
      out.save();out.beginPath();arch(49,ground,16,67).forEach(([x,y],i)=>i?out.lineTo(x,y):out.moveTo(x,y));out.closePath();out.clip();
      for(const side of [-1,1]){
        const edge=side<0?33:65,width=Math.ceil(16*c),x=side<0?edge:edge-width;
        out.fillStyle=INK;out.fillRect(x,ground-70,width,72);
        out.fillStyle=PAPER;if(width)out.fillRect(side<0?x+width-1:x,ground-70,1,70);
        for(let j=0;j<width;j+=4){out.fillStyle=PAPER;for(let yy=ground-65;yy<ground;yy+=4)if((j+yy)%8===0)out.fillRect(x+j,yy,1,1);}
        if(c>.65){out.fillStyle=PAPER;out.fillRect(side<0?45:52,ground-28,2,4);}
      }
      out.restore();
    }
    out.restore();
    if(arrival.phase==='outside'||arrival.phase==='gate'){
      const x=9,y=Math.round(12+this.safeTop);
      out.fillStyle=PAPER;out.fillRect(x,y,10,14);out.fillStyle=INK;out.fillRect(x+1,y+1,8,7);out.fillRect(x+1,y+9,8,4);
      out.fillStyle=PAPER;out.fillRect(x+3,y+1,1,5);out.fillRect(x+6,y+1,1,5);out.fillRect(x+3,y+10,4,1);
    }
    if(gate){
      const darkness=Math.max(0,Math.min(1,(age-.92)/.63));this.veil(darkness,W,H);
    }
  }
  dither(g,W,H,shake={x:0,y:0}){
    const src=g.getImageData(0,0,W,H).data,out32=this.out32;
    for(let y=0;y<H;y++){
      const row=y*W,bRow=(y&7)<<3;
      for(let x=0;x<W;x++){
        const idx=row+x,r=src[idx<<2];
        out32[idx]=r>15&&(r-15)/240>BAYER_F[bRow+(x&7)]?COL_PAPER:COL_INK;
      }
    }
    if(shake.x||shake.y){this.ctx.fillStyle=INK;this.ctx.fillRect(0,0,W,H);}
    this.ctx.putImageData(this.outImg,shake.x,shake.y);
  }
  veil(amount,W=this.canvas.width,H=this.canvas.height){
    const level=Math.max(0,Math.min(64,Math.round(amount*64)));if(!level)return;
    if(!this.veils.has(level)){
      const tile=document.createElement('canvas');tile.width=tile.height=8;const g=tile.getContext('2d');g.fillStyle=INK;
      for(let y=0;y<8;y++)for(let x=0;x<8;x++)if(BAYER[y*8+x]<level)g.fillRect(x,y,1,1);
      this.veils.set(level,this.ctx.createPattern(tile,'repeat'));
    }
    this.ctx.fillStyle=this.veils.get(level);this.ctx.fillRect(0,0,W,H);
  }
}
