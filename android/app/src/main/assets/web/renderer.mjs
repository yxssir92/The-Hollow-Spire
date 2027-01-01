import { BELL_INTERVAL, CRUMBLE_TIME, seeded, hazardsAround, hazardAt, hazardState, retractCount, retractGroupAt, pathElevation } from './game-core.mjs?v=61098f43fad0';
import { ANGLE, RISE, WALK_RADIUS, MOUNT_RADIUS, SPEAR_HEIGHTS, projectStep, projectSurface, treadGeometry, carpetGeometry, windowGeometry, wallFeaturesAround, spearGeometry, towerZone, masonryZone, blendedMasonryZone, regionMix, torchWind, restLandingGeometry, landingDetails, constellationCount, visitorAppears, skyClouds, pathAngle, stairStyleAt, SkyFade, ScreenShake, quietMoment } from './geometry.mjs?v=61098f43fad0';
import { drawBoy, boyPose, deathPose, CloakSway, GaitBlend } from './boy.mjs?v=61098f43fad0';
export { ANGLE, RISE, projectStep } from './geometry.mjs?v=61098f43fad0';
export const W = 240;
const LIGHT = '#e5e3da', DARK = '#10100f';
const BAYER = [0,48,12,60,3,51,15,63,32,16,44,28,35,19,47,31,8,56,4,52,11,59,7,55,40,24,36,20,43,27,39,23,2,50,14,62,1,49,13,61,34,18,46,30,33,17,45,29,10,58,6,54,9,57,5,53,42,26,38,22,41,25,37,21];
const BAYER_F = Float32Array.from(BAYER,v=>(v+.5)/64);
function packRGBA(r,g,b,a=255){return new Uint32Array(new Uint8Array([r,g,b,a]).buffer)[0];}
const COL_LIT=packRGBA(229,227,218,255),COL_DARK=packRGBA(16,16,16,255),COL_GRAIN=packRGBA(21,21,21,255),COL_DEEP=packRGBA(5,5,5,255);
const DIGITS = ['111101101101111','010110010010111','111001111100111','111001111001111','101101111001001','111100111001111','111100111101111','111001010010010','111101111101111','111101111001111'];
// Small bitmap type keeps the engraving identical across browser fonts.
const STONE={'·':'000000010000000',':':'000010000010000','/':'001001010100100','\\':'100100010001001','#':'101111101111101','░':'100000001000100','▒':'101000101000101','▓':'101010101010101'};
const MARKS=Object.keys(STONE);
const LETTERS={A:'010101111101101',B:'110101110101110',C:'111100100100111',D:'110101101101110',E:'111100110100111',F:'111100110100100',G:'111100101101111',H:'101101111101101',I:'111010010010111',J:'001001001101111',K:'101101110101101',L:'100100100100111',M:'101111111101101',N:'101111111111101',O:'111101101101111',P:'110101110100100',Q:'111101101111001',R:'110101110101101',S:'111100111001111',T:'111010010010010',U:'101101101101111',V:'101101101101010',W:'101101111111101',X:'101101010101101',Y:'101101010010010',Z:'111001010100111','-':'000000111000000','.':'000000000000010','!':'010010010000010',' ':'000000000000000'};
export function pixelText(g,text,x,y,color){
  g.fillStyle=color;for(const raw of String(text)){const c=STONE[raw]?raw:raw.toUpperCase();const glyph=STONE[c]||LETTERS[c]||DIGITS[Number(c)];if(glyph)for(let r=0;r<5;r++)for(let col=0;col<3;col++)if(glyph[r*3+col]==='1')g.fillRect(x+col,y+r,1,1);x+=4;}
}
function poly(g,points,fill,stroke=null){g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=1;g.stroke();}}
function pixelPoly(g,points,color){
  g.fillStyle=color;
  for(let y=Math.ceil(Math.min(...points.map(p=>p[1])));y<=Math.max(...points.map(p=>p[1]));y++){
    const xs=[];for(let i=0,j=points.length-1;i<points.length;j=i++){
      const a=points[i],b=points[j];if((a[1]<=y&&b[1]>y)||(b[1]<=y&&a[1]>y))xs.push(a[0]+(y-a[1])/(b[1]-a[1])*(b[0]-a[0]));
    }
    xs.sort((a,b)=>a-b);for(let i=0;i+1<xs.length;i+=2)g.fillRect(Math.ceil(xs[i]),y,Math.max(1,Math.floor(xs[i+1])-Math.ceil(xs[i])+1),1);
  }
}
function pixelLine(g,a,b,color){
  let x=Math.round(a.x),y=Math.round(a.y);const tx=Math.round(b.x),ty=Math.round(b.y);
  g.fillStyle=color;
  if(y===ty){g.fillRect(Math.min(x,tx),y,Math.abs(tx-x)+1,1);return;}
  if(x===tx){g.fillRect(x,Math.min(y,ty),1,Math.abs(ty-y)+1);return;}
  const dx=Math.abs(tx-x),dy=-Math.abs(ty-y),sx=x<tx?1:-1,sy=y<ty?1:-1;let error=dx+dy;
  let runStart=x,runEnd=x,runY=y;
  while(true){
    if(y===runY){if(x<runStart)runStart=x;if(x>runEnd)runEnd=x;}
    else{g.fillRect(runStart,runY,runEnd-runStart+1,1);runStart=runEnd=x;runY=y;}
    if(x===tx&&y===ty){g.fillRect(runStart,runY,runEnd-runStart+1,1);break;}
    const twice=2*error;if(twice>=dy){error+=dy;x+=sx;}if(twice<=dx){error+=dx;y+=sy;}
  }
}
function crescent(g,cx,cy,r,ox,oy,cutSq,color){
  g.fillStyle=color;
  for(let dy=-r;dy<=r;dy++){
    let start=null;
    for(let dx=-r;dx<=r+1;dx++){
      const inside=dx<=r&&dx*dx+dy*dy<=r*r&&(dx-ox)**2+(dy-oy)**2>cutSq;
      if(inside&&start===null)start=dx;
      else if(!inside&&start!==null){g.fillRect(cx+start,cy+dy,dx-start,1);start=null;}
    }
  }
}
const INSCRIPTIONS=['FIND ME','FOLLOW','MY LIGHT','BEYOND','THE STARS','BRING ME','HOME'];
const STARS=[[0,0],[13,-9],[25,0],[22,14],[12,20],[3,14],[0,0],[13,7],[25,0],[12,20]];
export class Renderer {
  constructor(canvas){
    this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});
    this.scene=document.createElement('canvas');this.g=this.scene.getContext('2d',{alpha:false,willReadFrequently:true});
    this.sky=document.createElement('canvas');this.skyG=this.sky.getContext('2d',{willReadFrequently:true});
    this.camera=0;this.H=400;this.safeTop=0;this.reduced=matchMedia('(prefers-reduced-motion: reduce)');this.cloak=new CloakSway();this.gait=new GaitBlend();this.skyFade=new SkyFade();this.shakeState=new ScreenShake();this.skyAmount=0;this.benchPose={stop:null,seat:0,time:null};
    this.ghostMasks=new Map();this.skyCache=null;
    this.lightX=new Float32Array(W);this.resize();
  }
  resize(){
    const rect=this.canvas.getBoundingClientRect();this.H=Math.max(280,Math.round(rect.height/rect.width*W));
    this.canvas.width=this.scene.width=W;this.canvas.height=this.scene.height=this.H;this.sky.width=W;this.sky.height=this.H;
    this.ctx.imageSmoothingEnabled=this.g.imageSmoothingEnabled=false;
    this.skyCache=null;
    this.lightY=new Float32Array(this.H);this.grain=new Uint8Array(W*this.H);this.darkBg=new Uint32Array(W*this.H);
    for(let i=0;i<this.grain.length;i++){
      this.grain[i]=seeded(i+830)*255;
      this.darkBg[i]=this.grain[i]<3?COL_GRAIN:COL_DARK;
    }
    this.outImg=this.ctx.createImageData(W,this.H);
    this.out32=new Uint32Array(this.outImg.data.buffer);
    const style=getComputedStyle(document.getElementById('pause'));
    this.safeTop=Math.max(0,parseFloat(style.top)-7)*W/rect.width;
  }
  reset(){this.echo=null;this.region=null;this.skyCache=null;this.camera=0;this.cloak.reset();this.gait.reset();this.skyFade.reset();this.shakeState.reset();this.skyAmount=0;this.benchPose={stop:null,seat:0,time:null};}
  shake(strength=1.5,duration=.18){this.shakeState.trigger(strength,duration);}
  ghostMask(level){
    let pattern=this.ghostMasks.get(level);
    if(!pattern){
      const tile=document.createElement('canvas');tile.width=tile.height=8;
      const c=tile.getContext('2d');c.fillStyle='#070707';
      const cut=level/16;
      for(let yy=0;yy<8;yy++)for(let xx=0;xx<8;xx++)if((BAYER[yy*8+xx]+.5)/64>cut)c.fillRect(xx,yy,1,1);
      pattern=this.g.createPattern(tile,'repeat');
      this.ghostMasks.set(level,pattern);
    }
    return pattern;
  }
  showRegion(name,time){this.region=name?{name:name.toUpperCase(),at:time}:null;}
  point(n,radius=WALK_RADIUS){
    return projectStep(n,this.camera,this.H,radius);
  }
  regionStone(id,x,y,seed,row=0,col=0){
    const g=this.g,t=this.reduced.matches?0:this.game.time;
    const line=(x1,y1,x2,y2,c)=>pixelLine(g,{x:x+x1,y:y+y1},{x:x+x2,y:y+y2},c);
    if(id==='damp'&&seed>.84){
      for(const end of [4,10])line(0,0,end,12-end,'#bbb');
      line(0,5,4,3,'#999');line(4,3,5,0,'#999');
    }else if(id==='roots'){
      // Continuous vertical hanging vines on selected columns + sparse gnarled roots.
      if(((col%4)+4)%4===1){
        const sway=Math.round(Math.sin(row*1.4+col)*2);
        line(5,0,5+sway,11,'#141414');line(6,0,6+sway,11,'#aaa');
        line(5+sway,11,5-sway,22,'#141414');line(6+sway,11,6-sway,22,'#bbb');
        if(row%2===0){g.fillStyle='#ccc';g.fillRect(x+3+sway,y+9,2,2);g.fillRect(x+7-sway,y+17,2,2);}
      }
      if(seed>.76){
        line(1,2,6,11,'#111');line(2,2,7,11,'#bbb');line(6,11,11,18,'#111');
        pixelText(g,'▒',x+2,y+11,'#ccc');
      }
      if(seed>.86){
        const drop=(t*16+seed*40)%20;
        g.fillStyle='#fff';g.fillRect(x+5,y+2+Math.floor(drop),1,2);
      }
    }else if(id==='ice'&&seed>.66){
      const count=seed>.85?3:2;
      for(let k=0;k<count;k++){
        const i=2+k*5,h=5+Math.floor(14*seeded(seed*73+k));
        poly(g,[[x+i-2,y],[x+i+2,y],[x+i,y+h]],'#bbb');
        line(i-1,0,i,h,'#fff');line(i+1,1,i,h,'#343434');
      }
    }else if(id==='clouds'){
      line(0,4,12,3,'#dcdcdc');
      if(seed>.45)line(2,11,11,10,'#9c9c9c');
      if(seed>.74)line(1,16,9,16,'#cfcfcf');
    }else if(id==='stars'&&seed>.68){
      // Astrolabe / orbital ring engravings spanning stone faces.
      const big=seed>.86,r=big?8:5;
      g.strokeStyle='#dedede';g.lineWidth=1;g.beginPath();g.arc(x+6,y+10,r,0,Math.PI*2);g.stroke();
      if(big){
        g.strokeStyle='#999';g.beginPath();g.arc(x+6,y+10,4,0,Math.PI*2);g.stroke();
        line(6,1,6,19,'#bbb');line(-1,10,13,10,'#bbb');
      }else{
        line(1,5,11,15,'#111');line(1,14,11,6,'#eee');
      }
      g.fillStyle='#fff';g.fillRect(x+6,y+10,1,1);
    }
  }
  weather(g){
    const step=this.game.position,t=this.reduced.matches?0:this.game.time;
    const ice=regionMix(step,'ice'),cloud=regionMix(step,'clouds'),stars=regionMix(step,'stars'),voidMix=regionMix(step,'void');
    if(!ice&&!stars&&!cloud&&!voidMix)return false;
    g.fillStyle='#101010';g.fillRect(0,0,W,this.H);
    if(ice||stars){
      for(let i=0;i<84;i++){
        const x=Math.floor((seeded(i+441)*W+t*(ice?12:4))%W);
        const y=Math.floor((seeded(i+912)*this.H+t*(ice?14+i%8:4+i%4))%this.H);
        if(ice&&i<50*ice){g.fillStyle=i%3?'#aaa':'#eee';g.fillRect(x,y,1,i%4?1:2);}
        if(stars&&i<84*stars){
          g.fillStyle=i%4?'#999':'#fff';g.fillRect(x,y,1,1);
          if(i%10===0){g.fillRect(x-2,y,5,1);g.fillRect(x,y-2,1,5);}
        }
      }
    }
    if(cloud){
      for(let i=0;i<9;i++){
        const x=Math.floor((i*67+t*(5+i%4))%350)-100;
        this.cloud(g,x,Math.round(this.H*.64)+i*10,92,'#'+Math.floor(16+cloud*(i%2?56:96)).toString(16).repeat(3));
      }
    }
    if(voidMix){
      // Detached stone shards hovering slowly in the abyss outside the tower.
      for(let i=0;i<10;i++){
        const side=i%2?1:-1,baseX=side<0?10+seeded(i+51)*26:162+seeded(i+87)*66;
        const baseY=Math.round(40+seeded(i+133)*(this.H-90)+Math.sin(t*(.6+i%3*.2)+i)*6);
        const s=3+Math.floor(seeded(i+211)*5),shade=Math.round(28+voidMix*110);
        poly(g,[[baseX,baseY],[baseX+s+2,baseY-2],[baseX+s+4,baseY+s],[baseX+1,baseY+s+2]],`rgb(${shade},${shade},${shade})`,'#080808');
        pixelLine(g,{x:baseX,y:baseY},{x:baseX+s+2,y:baseY-2},'#ccc');
      }
    }
    return true;
  }
  wall(minY=-40,maxY=this.H+40){
    const g=this.g,base=this.H*.665+pathElevation(this.camera)*RISE,rs=this.game.layout?.decorSeed||0;
    const bottom=Math.ceil((base-minY+26)/23),top=Math.floor((base-maxY-12)/23);
    const rotation=pathAngle(this.camera);
    const colBase=Math.floor(-rotation/.28);
    for(let row=top;row<=bottom;row++){
      const y=base-row*23,rowHeight=row*23/RISE;
      for(let col=colBase-7;col<colBase+7;col++){
        const a=col*.28+rotation+(row%2)*.14,b=a+.28;
        if(a< -Math.PI/2-.28||b>Math.PI/2+.28)continue;
        const zone=blendedMasonryZone(rowHeight,seeded(row*31+col*17+rs));
        const rough=seeded(row*53+col*11+rs)*2.8;
        const ra=52+rough,rb=52+seeded(row*53+(col+1)*11+rs)*2.8;
        const x0=92+Math.sin(a)*ra,x1=92+Math.sin(b)*rb;
        const ya=y+Math.cos(a)*8,yb=y+Math.cos(b)*8;
        const face=Math.max(0,Math.cos((a+b)/2+.48));
        if(zone.id==='void'&&seeded(row+col*61+rs)>.57){
          poly(g,[[x0,ya],[x1,yb],[x1,yb-23],[x0,ya-23]],'#060606');
          pixelLine(g,{x:x0,y:ya},{x:x0+3,y:ya-6},'#777');
          continue;
        }
        const baseTone=zone.id==='clouds'?66:zone.id==='gallery'?59:zone.id==='stars'?38:zone.id==='void'?35:46;
        const faceGain=zone.id==='clouds'?112:zone.id==='gallery'?114:zone.id==='stars'?94:zone.id==='void'?92:103;
        const value=Math.round(baseTone+face*faceGain+seeded(row*19+col+rs)*19);
        poly(g,[[x0,ya],[x1,yb],[x1,yb-23],[x0,ya-23]],`rgb(${value},${value},${value})`,'#101010');
        const wear=seeded(row*43+col+rs),sx=Math.round(x0)+2,sy=Math.round(ya)-21;
        if(x1-x0>8){
          pixelLine(g,{x:sx,y:sy},{x:x1-2-wear*3,y:yb-21},zone.id==='ice'||zone.id==='clouds'?'#e2e2e2':'#c6c6c6');
          if(wear>.29)pixelText(g,MARKS[Math.floor(wear*19)%MARKS.length],sx+1,sy+3+Math.floor(wear*9),'#181818');
          if(wear>.8){
            pixelText(g,'/',sx+4,sy+1,'#080808');
            pixelText(g,'\\',sx+2,sy+6,'#080808');
          }
          if(zone.id==='damp'&&seeded(row*27-col+rs)>.72){
            pixelText(g,'▓▒░',sx,sy,'#252525');
            pixelText(g,':',sx+3,sy+5,'#414141');
          }
        }
        if(zone.id==='damp'&&seeded(row*17+col*31+rs)>.6){
          const x=Math.round(x0+(x1-x0)*.42),yy=Math.round((ya+yb)/2-21),length=4+Math.floor(seeded(row+col*9+rs)*10);
          pixelLine(g,{x,y:yy},{x:x-1,y:yy+length},'#292929');g.fillStyle='#bbb';g.fillRect(x-1,yy+length+1,1,2);
        }
        if(zone.id==='gallery'){
          if(row%3===0)pixelLine(g,{x:x0,y:ya-1},{x:x1,y:yb-1},'#d2d2d2');
          if(x1-x0>8){
            poly(g,[[x0+3,ya-5],[x1-3,yb-5],[x1-3,yb-18],[x0+3,ya-18]],`rgb(${Math.max(30,value-24)},${Math.max(30,value-24)},${Math.max(30,value-24)})`,'#222');
            pixelLine(g,{x:x0+2,y:ya-19},{x:x1-2,y:yb-19},'#bbb');
          }
        }
        if(x1-x0>9)this.regionStone(zone.id,sx,sy,wear,row,col+(rs%4));
        if(zone.id==='void'&&seeded(row*41+col*7+rs)>.62){
          poly(g,[[x0+2,ya-22],[x0+6,ya-17],[x0+4,ya-10],[x0+8,ya-4],[x0+3,ya-7],[x0+1,ya-16]],'#090909');
          pixelLine(g,{x:x0+6,y:ya-16},{x:x0+7,y:ya-12},'#ccc');
        }
        if(b>=Math.PI/2-.06){
          pixelLine(g,{x:x1-1,y:yb-23},{x:x1-1,y:yb},'#777');
          pixelLine(g,{x:x1,y:yb-23},{x:x1,y:yb},'#080808');
        }
      }
    }
  }
  stair(n){
    const g=this.g,tile=this.game.crumbling.get(n),age=tile?this.game.time-tile.since:0;
    if(tile&&age>CRUMBLE_TIME)return;
    const group=retractGroupAt(n,this.game.layout),state=group?hazardState('retract',group.n,this.game.time,this.game.layout):null;
    const extension=state?.extension??1;
    // The dark slots remain attached to the wall; only the actual stone ledges
    // slide radially into their sockets, always at their original elevation.
    if(group){
      const socket=treadGeometry(n,this.camera,this.H,0,this.game.layout),[a,b]=socket.top;
      poly(g,[[a.x,a.y-1],[b.x,b.y-1],[b.x,b.y+5],[a.x,a.y+5]],'#060606','#666');
      if(extension<.025)return;
    }
    const geometry=treadGeometry(n,this.camera,this.H,extension,this.game.layout);
    const shift=tile&&age>CRUMBLE_TIME*.58&&!this.reduced.matches?Math.floor(age*22)%2:0;
    const points=face=>face.map(p=>[p.x,p.y+shift]);
    poly(g,points(geometry.outer),'#212121','#090909');
    if(pathElevation(n)>pathElevation(n-1))poly(g,points(geometry.riser),'#464646','#080808');
    poly(g,points(geometry.top),this.point(n).front?'#ddd':'#686868','#080808');
    const [a,b,c,d]=geometry.top;
    const zoneId=towerZone(n).id;
    const carpet=carpetGeometry(n,this.camera,this.H,this.game.layout);
    if(carpet){
      if(carpet.riser)poly(g,points(carpet.riser),'#303030','#121212');
      poly(g,points(carpet.top),zoneId==='void'?'#1a1a1a':'#222222','#111');
      for(const [p0,p1] of carpet.borders)pixelLine(g,{x:p0.x,y:p0.y+shift},{x:p1.x,y:p1.y+shift},zoneId==='ice'?'#fff':zoneId==='void'?'#999':'#dedede');
      for(const [p0,p1] of carpet.riserBorders)pixelLine(g,{x:p0.x,y:p0.y+shift},{x:p1.x,y:p1.y+shift},'#bbb');
      const m=carpet.motif,mx=Math.round(m.x),my=Math.round(m.y+shift);
      if(zoneId==='stars'){
        g.fillStyle='#eee';g.fillRect(mx-2,my,5,1);g.fillRect(mx,my-1,1,3);
      }else if(zoneId==='gallery'){
        poly(g,[[mx,my-2],[mx+3,my],[mx,my+2],[mx-3,my]],'#ccc');
        g.fillStyle='#111';g.fillRect(mx,my,1,1);
      }else if(zoneId==='roots'){
        poly(g,[[mx,my-1],[mx+2,my],[mx,my+1],[mx-2,my]],'#999');
        if(seeded(n+211)>.55){g.fillStyle='#bbb';g.fillRect(mx-5,my,2,1);g.fillRect(mx-4,my-1,1,2);}
      }else if(zoneId==='ice'){
        poly(g,[[mx,my-1],[mx+2,my],[mx,my+1],[mx-2,my]],'#eee');
        g.fillStyle='#fff';g.fillRect(mx-4,my,1,1);g.fillRect(mx+4,my,1,1);
      }else if(zoneId==='clouds'){
        pixelLine(g,{x:mx-2,y:my},{x:mx+2,y:my},'#ccc');
        if(seeded(n+307)>.5)pixelLine(g,{x:d.x-2,y:d.y+shift},{x:d.x+2,y:d.y+shift+1},'#aaa');
      }else if(zoneId==='void'){
        if(seeded(n+401)>.4)g.fillStyle='#888',g.fillRect(mx-1,my,2,1);
        g.fillStyle='#080808';g.fillRect(mx+3,my-1,2,2);
      }else{
        poly(g,[[mx,my-1],[mx+2,my],[mx,my+1],[mx-2,my]],'#aaa');
      }
      // The jagged pale hem makes both ends of a bare group readable in 1 bit.
      if(carpet.startTorn||carpet.endTorn){
        const edge=carpet.startTorn?carpet.top.slice(0,9):carpet.top.slice(9);
        for(let i=1;i<edge.length;i++)pixelLine(g,{x:edge[i-1].x,y:edge[i-1].y+shift},{x:edge[i].x,y:edge[i].y+shift},'#ddd');
        for(const i of [2,4,6]){const p=edge[i];pixelLine(g,{x:p.x,y:p.y+shift},{x:p.x,y:p.y+shift+2+i%3},'#bbb');}
      }
    }
    // A chipped nose and a bright lip emphasise the height of each block.
    pixelLine(g,{x:d.x,y:d.y+shift},{x:c.x,y:c.y+shift},'#fff');
    if(this.point(n).front&&extension>.8){
      pixelLine(g,{x:d.x,y:d.y+shift+1},{x:c.x,y:c.y+shift+1},'#080808');
      pixelLine(g,{x:d.x,y:d.y+shift+2},{x:d.x,y:d.y+shift+6},'#777');
      if(zoneId==='ice'&&!group&&seeded(n+511)>.5){
        const ix=Math.round((d.x+c.x)*.5),iy=Math.round((d.y+c.y)*.5+shift+2),ih=4+Math.floor(seeded(n+523)*7);
        poly(g,[[ix-2,iy],[ix+2,iy],[ix,iy+ih]],'#bbb');
        pixelLine(g,{x:ix-1,y:iy},{x:ix,y:iy+ih},'#fff');
      }
      if(zoneId==='roots'&&!this.reduced.matches&&seeded(n+607)>.78){
        const phase=(this.game.time*1.3+seeded(n+613)*4)%4;
        if(phase<1){
          const sx=Math.round((a.x+d.x)*.5),sy=Math.round((a.y+d.y)*.5+shift);
          if(phase<.78){g.fillStyle='#eee';g.fillRect(sx,Math.round(sy-28*(1-phase/.78)),1,2);}
          else{g.fillStyle='#fff';g.fillRect(sx-2,sy-1,1,1);g.fillRect(sx+2,sy-1,1,1);}
        }
      }
    }
    const style=stairStyleAt(n,this.game.layout);
    if(style.broken){
      const at=(a,r)=>projectSurface(a,n,this.camera,this.H,r),a=at(n+.12,style.outer),b=at(n+.29,style.outer-2.5),c=at(n+.48,style.outer);
      poly(g,[[a.x,a.y],[b.x,b.y],[c.x,c.y],[c.x,c.y+3],[a.x,a.y+3]],'#101010');
      pixelLine(g,b,{x:b.x,y:b.y+2},'#777');
    }
    if(tile||hazardAt(n,this.game.layout)==='crumble'){
      const mid={x:(a.x+d.x)*.5-1,y:(a.y+d.y)*.5+shift},end={x:d.x-3,y:d.y+1+shift};
      const start={x:a.x+2,y:a.y+shift},lip={x:(d.x+c.x)*.5,y:(d.y+c.y)*.5+shift};
      pixelLine(g,{x:start.x,y:start.y-1},{x:mid.x,y:mid.y-1},'#eee');
      pixelLine(g,{x:mid.x,y:mid.y-1},{x:end.x,y:end.y-1},'#eee');
      pixelLine(g,start,mid,'#050505');pixelLine(g,mid,end,'#050505');
      pixelLine(g,{x:mid.x,y:mid.y+1},{x:lip.x,y:lip.y+2},'#050505');
      pixelLine(g,{x:mid.x+1,y:mid.y+1},{x:lip.x+1,y:lip.y+1},'#ddd');
      if(tile&&age>.35){g.fillStyle='#fff';g.fillRect(Math.round(lip.x)-1,Math.round(lip.y)+3,1,2);}
    }
    if(group){
      // Square inlaid seams + bright mechanical edge pins identify the entire group while extended.
      const mid=treadGeometry(n,this.camera,this.H,Math.min(extension,.45),this.game.layout);
      pixelLine(g,mid.top[2],mid.top[3],'#222');
      pixelLine(g,{x:mid.top[2].x,y:mid.top[2].y-1},{x:mid.top[3].x,y:mid.top[3].y-1},'#eee');
      if(extension>.25){
        for(const p of [c,d]){g.fillStyle='#080808';g.fillRect(Math.round(p.x)-1,Math.round(p.y)-2,3,3);g.fillStyle='#eee';g.fillRect(Math.round(p.x),Math.round(p.y)-1,1,1);}
      }
      if(state.warning){
        for(const p of [c,d]){g.fillStyle='#060606';g.fillRect(Math.round(p.x)-2,Math.round(p.y)-3,5,5);g.fillStyle='#fff';g.fillRect(Math.round(p.x)-1,Math.round(p.y)-2,2,2);}
      }
      if((state.warning||state.moving)&&!this.reduced.matches){
        // Stone dust begins during the warning, before any tread withdraws.
        const root=this.point(n,62),frame=Math.floor(this.game.time*12);
        for(let i=0;i<4;i++){const drift=(frame+i*3)%11;g.fillStyle=i%2?'#aaa':'#eee';g.fillRect(Math.round(root.x)+i*3-4,Math.round(root.y)+2+drift,1,1);}
      }
    }
    if(n%19===8&&!hazardAt(n,this.game.layout)&&!group){
      const p=this.point(n,82);poly(g,[[p.x-2,p.y],[p.x+3,p.y],[p.x+2,p.y-10],[p.x-2,p.y-11]],'#888','#141414');
    }
  }
  retractSlot(n,group){
    const p=this.point(n,MOUNT_RADIUS);if(!p.front||p.z<.15)return;
    const g=this.g,state=hazardState('retract',group.n,this.game.time,this.game.layout);
    const x=Math.round(p.x),y=Math.round(p.y),w=Math.max(5,Math.round(9*p.z));
    // Recessed horizontal pocket in the stone wall where the moving stair slides in and out.
    g.fillStyle='#050505';g.fillRect(x-w,y-2,w*2,10);
    g.fillStyle=state.warning?'#fff':'#dcdcdc';
    g.fillRect(x-w-1,y-3,w*2+2,1);g.fillRect(x-w-1,y+8,w*2+2,1);
    g.fillRect(x-w-1,y-2,1,10);g.fillRect(x+w,y-2,1,10);
    // Carved ◄► sliding-stair wall marking above the first, middle, and last step of the group.
    if(n===group.n||n===group.n+group.count-1||n===group.n+Math.floor(group.count/2)){
      const my=y-15;
      g.fillStyle='#070707';g.fillRect(x-6,my-4,13,9);
      g.fillStyle=state.warning?'#fff':'#dedede';
      g.fillRect(x-6,my-4,13,1);g.fillRect(x-6,my+4,13,1);
      // Left arrow ◄ and right arrow ►
      g.fillRect(x-4,my,1,1);g.fillRect(x-3,my-1,1,3);g.fillRect(x-2,my-2,1,5);
      g.fillRect(x+4,my,1,1);g.fillRect(x+3,my-1,1,3);g.fillRect(x+2,my-2,1,5);
      if(state.warning){g.fillStyle='#fff';g.fillRect(x,my-1,1,3);}
    }
  }
  arch(n,variant='worn'){
    const p=this.point(n,MOUNT_RADIUS),g=this.g;if(p.z<0)return;
    const zoneId=towerZone(n).id;
    const grand=variant==='grand'||zoneId==='gallery',width=Math.max(3,Math.abs(p.z)*(grand?22:18)),x=p.x,y=p.y,height=grand?84:66;
    const arch=(w,h)=>[[x-w,y],[x-w,y-h+12],[x-w+3,y-h+5],[x-5,y-h],[x+5,y-h],[x+w-3,y-h+5],[x+w,y-h+12],[x+w,y]];
    if(grand)poly(g,arch(width+8,height+5),'#777','#ddd');
    poly(g,arch(width+5,height),'#bcbcbc','#171717');
    poly(g,arch(width,height-4),'#080808','#dedede');
    g.strokeStyle='#343434';g.lineWidth=1;
    for(let i=0;i<(grand?6:4);i++){g.beginPath();g.moveTo(x-width-4,y-i*12);g.lineTo(x-width,y-i*12);g.moveTo(x+width,y-i*12);g.lineTo(x+width+4,y-i*12);g.stroke();}
    poly(g,[[x+width,y],[x+width+5,y],[x+width+5,y-height+13],[x+width,y-height+16]],'#555','#0b0b0b');
    if(zoneId==='damp'&&width>8){
      // Cobwebs spanning the upper corners of Forgotten Halls arches.
      const topY=y-height+8;
      for(const s of [-1,1]){
        pixelLine(g,{x:x+s*width,y:topY+11},{x:x+s*(width-9),y:topY-1},'#bbb');
        pixelLine(g,{x:x+s*width,y:topY+5},{x:x+s*(width-6),y:topY+2},'#888');
        pixelLine(g,{x:x+s*(width-4),y:topY+8},{x:x+s*(width-2),y:topY+1},'#999');
      }
    }else if(zoneId==='gallery'&&width>8){
      for(const s of [-1,1])pixelLine(g,{x:x+s*(width+2),y:y-4},{x:x+s*(width+2),y:y-height+16},'#eee');
    }else if(zoneId==='roots'&&width>7){
      for(const dx of [-6,-1,4]){
        const len=10+Math.floor(seeded(n+dx*7)*14);
        pixelLine(g,{x:x+dx,y:y-height+4},{x:x+dx+1,y:y-height+4+len},'#bbb');
        pixelLine(g,{x:x+dx-1,y:y-height+5},{x:x+dx,y:y-height+3+len},'#141414');
      }
    }else if(zoneId==='ice'&&width>7){
      for(const dx of [-7,-2,3,7]){
        const len=6+Math.floor(seeded(n+dx*11)*11);
        poly(g,[[x+dx-2,y-height+4],[x+dx+2,y-height+4],[x+dx,y-height+4+len]],'#ccc');
        pixelLine(g,{x:x+dx-1,y:y-height+4},{x:x+dx,y:y-height+4+len},'#fff');
      }
    }
  }
  galleryStatue(n,variant='intact'){
    const p=this.point(n,MOUNT_RADIUS);if(!p.front||p.z<.25)return;
    const g=this.g,x=Math.round(p.x),y=Math.round(p.y-14),s=Math.max(.4,p.z),w=Math.round(9*s);
    const niche=[[x-w,y],[x-w,y-36],[x-w+2,y-42],[x,y-45],[x+w-2,y-42],[x+w,y-36],[x+w,y]];
    poly(g,niche.map(([xx,yy])=>[xx+(xx<x?-2:2),yy-1]),'#aaa','#141414');
    poly(g,niche,'#070707','#d2d2d2');
    // Plinth and tall hooded robed figure inside the alcove.
    g.fillStyle='#ccc';g.fillRect(x-w-1,y,w*2+2,3);
    g.fillStyle='#555';g.fillRect(x-w+1,y-5,w*2-2,5);
    pixelLine(g,{x:x-w+1,y:y-5},{x:x+w-1,y:y-5},'#eee');
    const fw=Math.max(3,Math.round(5*s));
    poly(g,[[x-fw,y-5],[x-fw+1,y-24],[x-fw,y-29],[x,y-33],[x+fw,y-29],[x+fw-1,y-24],[x+fw,y-5]],'#cfcfcf','#111');
    poly(g,[[x+1,y-30],[x+fw-1,y-25],[x+fw-1,y-6],[x,y-6],[x+1,y-22]],'#484848');
    if(variant==='intact'){
      poly(g,[[x-3,y-32],[x-3,y-37],[x,y-40],[x+3,y-37],[x+3,y-32]],'#dedede','#111');
      g.fillStyle='#101010';g.fillRect(x-2,y-36,3,3);
    }else{
      // Cracked / weathered headless torso in the Hollow Gallery.
      pixelLine(g,{x:x-2,y:y-32},{x:x+2,y:y-29},'#101010');
      pixelLine(g,{x:x-3,y:y-20},{x:x+3,y:y-15},'#101010');
      g.fillStyle='#aaa';g.fillRect(x-fw+1,y-4,3,2);
    }
  }
  cloud(g,x,y,width,shade){
    pixelPoly(g,[[x,y+7],[x+7,y+7],[x+12,y+3],[x+21,y+3],[x+27,y],[x+39,y],[x+47,y+4],[x+width-10,y+4],[x+width,y+10],[x+width-4,y+13],[x,y+13]],shade);
  }
  sleepSky(){
    const g=this.skyG,t=this.game.time,sleepMode=this.skyAmount>0;
    const step=this.game.position;
    if(!sleepMode&&!regionMix(step,'ice')&&!regionMix(step,'clouds')&&!regionMix(step,'stars')&&!regionMix(step,'void')){this.skyCache=null;return null;}
    const cache=this.skyCache;
    if(cache&&cache.sleepMode===sleepMode&&Math.abs(t-cache.time)<.05&&Math.abs(step-cache.step)<.35&&cache.highest===this.game.highest)return cache.data;
    if(!sleepMode){
      const active=this.weather(g);
      const data=active?g.getImageData(0,0,W,this.H).data:null;
      this.skyCache={sleepMode,time:t,step,highest:this.game.highest,data};
      return data;
    }
    g.fillStyle='#101010';g.fillRect(0,0,W,this.H);
    const mx=196,my=Math.round(this.H*.24),radius=21;
    crescent(g,mx,my,radius,9,-2,radius*radius*.85,'#bcbcbc');
    for(let i=0;i<24;i++){g.fillStyle=i%3?'#555':'#aaa';g.fillRect(Math.floor(seeded(i+301)*W),Math.floor(seeded(i+601)*this.H*.7),1,1);}
    for(const c of skyClouds(t,W,this.reduced.matches))this.cloud(g,Math.round(c.x),Math.round(c.y*this.H),c.width,`rgb(${c.shade},${c.shade},${c.shade})`);
    const count=Math.min(STARS.length,constellationCount(this.game.highest));
    const x=21,y=Math.round(this.H*.19);
    for(let i=0;i<count;i++){
      const [dx,dy]=STARS[i],a={x:x+dx*2,y:y+dy*2};
      if(i)pixelLine(g,{x:x+STARS[i-1][0]*2,y:y+STARS[i-1][1]*2},a,'#999');
      g.fillStyle='#fff';g.fillRect(a.x-2,a.y,5,1);g.fillRect(a.x,a.y-2,1,5);
    }
    const data=g.getImageData(0,0,W,this.H).data;
    this.skyCache={sleepMode,time:t,step,highest:this.game.highest,data};
    return data;
  }
  restWindow(stop){
    const {anchor,opening,moon}=restLandingGeometry(stop,this.camera,this.H);if(!anchor.front)return;
    const g=this.g,x=anchor.x,major=landingDetails(stop).major;
    poly(g,opening.map(([xx,yy])=>[xx+(xx<x?-4:4),yy-2]),'#999','#171717');
    poly(g,opening,'#070707','#c5c5c5');
    g.save();g.beginPath();opening.forEach(([xx,yy],i)=>i?g.lineTo(xx,yy):g.moveTo(xx,yy));g.closePath();g.clip();
    // Keep one moon visible, including the sky's fade after waking.
    if(this.skyAmount<=0){
      crescent(g,Math.round(moon.x),Math.round(moon.y),moon.r,3,-1,36,'#fff');
      // As soon as the traveller sits on the bench, the growing constellation glimmers in the window sky.
      if(this.game.benchRest.seat>.35&&this.game.benchRest.stop===stop){
        const count=Math.min(STARS.length,constellationCount(this.game.highest));
        const cx=Math.round(x+2),cy=Math.round(anchor.y-82);
        for(let i=0;i<count;i++){
          const [dx,dy]=STARS[i],sx=cx+Math.round(dx*.55),sy=cy+Math.round(dy*.55);
          if(i)pixelLine(g,{x:cx+Math.round(STARS[i-1][0]*.55),y:cy+Math.round(STARS[i-1][1]*.55)},{x:sx,y:sy},'#666');
          g.fillStyle='#eee';g.fillRect(sx,sy,1,1);
          if(i===count-1){g.fillRect(sx-1,sy,3,1);g.fillRect(sx,sy-1,1,3);}
        }
      }
    }
    for(const [dx,dy] of [[11,-13],[-9,11],[7,18]]){g.fillStyle='#ddd';g.fillRect(Math.round(moon.x)+dx,Math.round(moon.y)+dy,1,1);}
    const drift=this.reduced.matches?0:Math.floor(Math.sin(this.game.time*.18)*3);
    poly(g,[[moon.x-13+drift,moon.y+8],[moon.x-8+drift,moon.y+5],[moon.x-1+drift,moon.y+7],[moon.x+9+drift,moon.y+6],[moon.x+14+drift,moon.y+10],[moon.x-10+drift,moon.y+10]],'#292929');
    if(major){
      const t=this.reduced.matches?0:this.game.time;
      for(let i=0;i<3;i++){
        const dx=Math.round(Math.sin(t*(i%2?-.045:.035)+i*2)*15);
        this.cloud(g,x-37+dx,anchor.y-57+i*13,75,i===0?'#777':'#444');
      }
      // A distant sea of cloud below the larger broken opening.
      pixelLine(g,{x:x-34,y:anchor.y-22},{x:x+34,y:anchor.y-25},'#999');
    }
    if(visitorAppears(stop,this.game.layout)&&this.game.benchRest.seat>.5&&this.game.benchRest.stop===stop){
      const age=this.game.idleAge;
      if(age>4&&age<9.5){
        const vis=Math.min(1,(age-4)/.6,(9.5-age)/.6);
        const xx=Math.round(x-6),yy=Math.round(anchor.y-59);
        g.save();g.globalAlpha=vis;
        pixelPoly(g,[[xx-7,yy+22],[xx-4,yy+5],[xx-5,yy],[xx,yy-7],[xx+5,yy],[xx+4,yy+5],[xx+8,yy+22]],'#aaa');
        g.fillStyle='#090909';g.fillRect(xx-3,yy,7,5);
        g.fillStyle='#fff';g.fillRect(xx-1,yy+1,1,2);g.fillRect(xx+1,yy+1,1,2);
        // Small pale lantern spark held at the figure's side.
        g.fillRect(xx+6,yy+10,2,2);
        g.restore();
      }
    }
    g.restore();
    // Broken frame joints and a thick sill keep the view rooted in the wall.
    for(const side of [-1,1])for(let i=1;i<5;i++){
      const yy=anchor.y-20-i*15,xx=x+side*Math.max(4,anchor.z*22);
      pixelLine(g,{x:xx-side,y:yy},{x:xx+side*4,y:yy-1},'#252525');
    }
    pixelLine(g,{x:opening[0][0]-3,y:anchor.y-16},{x:opening.at(-1)[0]+3,y:anchor.y-16},'#ddd');
  }
  travellerRemnant(stop){
    const geometry=restLandingGeometry(stop,this.camera,this.H);if(!geometry.anchor.front)return;
    const {remnant}=landingDetails(stop,this.game.layout);if(!remnant)return;
    const g=this.g,p=geometry.remnant,x=Math.round(p.x),y=Math.round(p.y)-2;
    g.save();g.translate(x,y);
    if(remnant==='scarf'){
      pixelPoly(g,[[-3,-24],[1,-24],[2,-17],[-1,-10],[2,-4],[-2,-2],[-5,-10],[-2,-18]],'#bbb');
      pixelLine(g,{x:-3,y:-22},{x:0,y:-19},'#333');pixelLine(g,{x:-4,y:-12},{x:-1,y:-10},'#333');
      for(let i=0;i<3;i++)pixelLine(g,{x:-1+i,y:-4},{x:-2+i,y:0},'#aaa');
    }else if(remnant==='lantern'){
      pixelPoly(g,[[-5,-12],[4,-12],[5,-2],[-5,-2]],'#999','#111');
      g.fillStyle='#080808';g.fillRect(-3,-10,5,6);g.fillStyle='#bbb';g.fillRect(-1,-10,1,6);
      pixelLine(g,{x:-3,y:-13},{x:-3,y:-16},'#aaa');pixelLine(g,{x:-3,y:-16},{x:2,y:-16},'#aaa');pixelLine(g,{x:2,y:-16},{x:2,y:-13},'#aaa');
    }else{
      pixelPoly(g,[[-4,-20],[1,-21],[4,-18],[3,-13],[-2,-12],[-5,-15]],'#ccc');
      g.fillStyle='#080808';g.fillRect(-3,-18,2,2);g.fillRect(1,-18,2,2);g.fillRect(-1,-14,1,2);
      pixelLine(g,{x:-1,y:-12},{x:1,y:-4},'#ccc');
      for(let i=0;i<3;i++)pixelLine(g,{x:-4,y:-10+i*2},{x:4,y:-11+i*2},'#aaa');
      for(const [a,b] of [[[-4,-10],[-7,-4]],[[4,-10],[7,-5]],[[0,-4],[-8,-1]],[[2,-4],[11,-1]]])pixelLine(g,{x:a[0],y:a[1]},{x:b[0],y:b[1]},'#bbb');
    }
    g.restore();
  }
  restBench(stop){
    const geometry=restLandingGeometry(stop,this.camera,this.H);if(!geometry.anchor.front)return;
    const g=this.g,b=geometry.bench,points=list=>list.map(p=>[p.x,p.y]);
    for(const [top,bottom] of b.legs){
      for(const dx of [-1,0,1])pixelLine(g,{x:top.x+dx,y:top.y},{x:bottom.x+dx,y:bottom.y},dx===0?'#aaa':'#111');
    }
    poly(g,points(b.back),'#555','#aaa');
    pixelLine(g,b.back[0],b.back[1],'#ddd');
    poly(g,points(b.front),'#333','#101010');poly(g,points(b.seat),'#999','#141414');
    pixelLine(g,b.seat[3],b.seat[2],'#ddd');
  }
  spear(n,state){
    const g=this.g,p=this.point(n,MOUNT_RADIUS),x=Math.round(p.x),y=Math.round(p.y);
    // Four visible sockets identify the wall mechanism with a dark recess for 1-bit contrast.
    poly(g,[[x-6,y-54],[x+6,y-54],[x+6,y-1],[x-6,y-1]],'#060606');
    poly(g,[[x-4,y-52],[x+4,y-52],[x+4,y-3],[x-4,y-3]],state.warning?'#dedede':'#969696','#080808');
    for(const h of SPEAR_HEIGHTS){
      g.fillStyle=state.warning?'#fff':'#bbb';g.fillRect(x-3,y-h-3,6,6);
      g.fillStyle='#060606';g.fillRect(x-2,y-h-2,4,4);
      if(state.warning){g.fillStyle='#fff';g.fillRect(x-1,y-h-1,2,2);}
    }
    if(state.extension<.015&&!state.warning)return;
    const tremble=state.warning&&!this.reduced.matches?(Math.floor(this.game.time*16)%3)-1:0;
    for(const {root,tip} of spearGeometry(n,state.warning?.06:state.extension,this.camera,this.H)){
      tip.y+=tremble;
      g.strokeStyle='#090909';g.lineWidth=4;g.beginPath();g.moveTo(root.x,root.y);g.lineTo(tip.x,tip.y);g.stroke();
      g.strokeStyle='#ddd';g.lineWidth=2;g.beginPath();g.moveTo(root.x,root.y);g.lineTo(tip.x,tip.y);g.stroke();
      const direction=Math.sign(tip.x-root.x)||1;
      poly(g,[[tip.x+direction*3,tip.y],[tip.x-direction*2,tip.y-3],[tip.x-direction*2,tip.y+3]],'#eee','#111');
    }
  }
  quietShadow(n,opening,window){
    const m=this.moment;if(!m||m.kind!=='shadow'||m.n!==n)return;
    const g=this.g,x=Math.round(window.x-window.half+(window.half*2)*m.progress),y=Math.round(window.top+12);
    g.save();g.beginPath();opening.forEach(([xx,yy],i)=>i?g.lineTo(xx,yy):g.moveTo(xx,yy));g.closePath();g.clip();
    const value=Math.round(20+55*m.amount);g.fillStyle=`rgb(${value},${value},${value})`;
    // No eyes, warning flash or foreground contact: a distant passing silhouette.
    g.fillRect(x-1,y,3,4);pixelPoly(g,[[x-1,y+4],[x+2,y+4],[x+4,y+13],[x-3,y+13]],g.fillStyle);g.restore();
  }
  quietDust(){
    const m=this.moment;if(!m||m.kind!=='dust')return;
    const p=this.point(m.n,MOUNT_RADIUS);if(!p.front)return;
    const frame=Math.floor(m.progress*18),g=this.g;
    for(let i=0;i<5;i++){
      const dy=(frame+i*4)%18,x=Math.round(p.x-9+i*4+Math.floor(dy/5)),y=Math.round(p.y-83+dy);
      g.fillStyle=i%2?'#777':'#aaa';g.fillRect(x,y,1,1);
    }
  }
  window(n,kind='normal',variant='plain'){
    const g=this.g,w=windowGeometry(n,this.camera,this.H,kind);if(!w.front)return;
    const zoneId=towerZone(n).id;
    const observatory=kind==='normal'&&variant==='observatory';
    const x=w.x,sill=w.sill,top=observatory?w.top-12:w.top,half=observatory?Math.max(2,w.half*.78):w.half;
    const opening=[[x-half,sill],[x-half,top+6],[x-half+2,top+2],[x,top],[x+half-2,top+2],[x+half,top+6],[x+half,sill]];
    if(kind==='normal'&&variant==='ivy'){
      // Rooted in the masonry beside and draping over the opening, clear of the walking lane.
      const side=x-half-5;
      for(let i=0;i<11;i++){
        const yy=sill-6-i*4,xx=side+(i%3)-1;
        pixelLine(g,{x:xx,y:yy},{x:side+((i+1)%3)-1,y:yy-4},'#999');
        poly(g,[[xx,yy],[xx-4,yy-3],[xx-3,yy-5],[xx,yy-2]],'#bcbcbc');
        if(i%2===0)poly(g,[[xx,yy-2],[xx+4,yy-5],[xx+4,yy-2]],'#888');
      }
    }
    poly(g,opening.map(([xx,yy])=>[xx+(xx<x?-2:2),yy-1]),'#aaa','#161616');
    poly(g,opening,'#070707','#c5c5c5');
    g.fillStyle='#aaa';g.fillRect(Math.round(x-half)-3,Math.round(sill)+1,Math.round(half*2)+6,2);
    if(kind==='normal'){
      this.quietShadow(n,opening,w);
      if(zoneId==='damp'&&half>4){
        pixelLine(g,{x:x-half+1,y:top+9},{x:x-half+5,y:top+3},'#aaa');
        pixelLine(g,{x:x-half+1,y:top+6},{x:x-half+4,y:top+5},'#777');
      }
      if(zoneId==='roots'&&half>4){
        for(const dx of [-2,2])pixelLine(g,{x:x+dx,y:top+2},{x:x+dx+1,y:top+11},'#bbb');
      }
      if(zoneId==='ice'&&half>3){
        for(const dx of [-half+2,0,half-2]){
          const h=4+Math.floor(seeded(n+dx*13)*6);
          pixelLine(g,{x:x+dx,y:sill+3},{x:x+dx,y:sill+3+h},'#eee');
        }
        pixelLine(g,{x:x-1,y:top+2},{x:x-1,y:top+8},'#fff');
      }
      if(zoneId==='clouds'){
        g.save();poly(g,opening,'#090909');g.clip();
        for(let i=0;i<3;i++)this.cloud(g,x-30+i*3,sill-25+i*7,48,i===0?'#aaa':'#666');
        g.restore();
      }
      if(observatory){
        g.save();poly(g,opening,'#060606');g.clip();
        g.strokeStyle='#888';g.lineWidth=1;g.beginPath();g.arc(x+half,top+16,half*1.5,0,Math.PI*2);g.stroke();
        const pts=[[-3,9],[2,15],[-2,23],[3,29]];
        for(let i=0;i<pts.length;i++){
          const px=Math.round(x+pts[i][0]),py=Math.round(top+pts[i][1]);
          if(i)pixelLine(g,{x:x+pts[i-1][0],y:top+pts[i-1][1]},{x:px,y:py},'#666');
          g.fillStyle='#fff';g.fillRect(px,py,1,1);
        }
        g.restore();
      }
      if(variant==='broken'){
        g.fillStyle='#101010';g.fillRect(Math.round(x+half),Math.round(top+8),4,8);g.fillRect(Math.round(x-half)-2,Math.round(sill-8),3,4);
        pixelLine(g,{x:x-1,y:top+4},{x:x-1,y:top+13},'#aaa');
        pixelLine(g,{x:x+1,y:sill-2},{x:x+1,y:sill-11},'#888');
        pixelLine(g,{x:x-half+1,y:top+17},{x:x-2,y:top+18},'#bbb');
      }
      return;
    }
    const entity=this.game.ghosts.get(n),distance=Math.abs(n-this.game.position);
    const fade=entity?.state==='cleared'?Math.max(0,1-(this.game.time-entity.clearedAt)/1.2):1;
    const reveal=Math.max(0,Math.min(1,(6.5-distance)/5.5));
    if(fade<=0||reveal<=0)return;
    g.save();poly(g,opening,'#070707');g.clip();
    const center=top+Math.min(16,(sill-top)*.4),bodyWidth=Math.min(half-1,6),strength=reveal*fade;
    const color=Math.round(90+145*strength);
    poly(g,[[x-bodyWidth,sill-1],[x-bodyWidth,center+3],[x-bodyWidth+2,center-3],[x,center-6],[x+bodyWidth-1,center-3],[x+bodyWidth,center+5],[x+bodyWidth,sill-1],[x+2,sill-4],[x,sill-1],[x-3,sill-4]],`rgb(${color},${color},${color})`);
    if(kind==='watcher'){g.fillStyle='#070707';g.fillRect(Math.round(x)-1,Math.round(center)+7,2,5);}
    // Stable Bayer pattern dissolves the ghost in a single fill instead of per-pixel rects.
    const level=Math.max(0,Math.min(16,Math.round(strength*16)));
    if(level<16){
      g.fillStyle=this.ghostMask(level);
      g.fillRect(Math.floor(x-half),Math.floor(top),Math.ceil(half*2)+1,Math.ceil(sill-top)+1);
    }
    g.restore();
  }
  wallStory(n,kind){
    const p=this.point(n,MOUNT_RADIUS);if(!p.front)return;
    const g=this.g,x=p.x,y=p.y-19,scale=Math.max(.2,p.z);
    const at=(dx,dy)=>({x:x+dx*scale,y:y+dy});
    const stroke=(a,b,color='#aaa')=>pixelLine(g,at(...a),at(...b),color);
    const face=(points,fill,edge=null)=>poly(g,points.map(([dx,dy])=>[x+dx*scale,y+dy]),fill,edge);
    if(p.z>.38){
      const msg=INSCRIPTIONS[Math.floor(n/96)%INSCRIPTIONS.length];
      const xx=Math.round(x),yy=Math.round(y-47),w=msg.length*4+4;
      g.fillStyle='#111';g.fillRect(xx-msg.length*2-2,yy-3,w,11);
      g.fillStyle='#aaa';g.fillRect(xx-msg.length*2-1,yy-3,w-2,1);g.fillRect(xx-msg.length*2-1,yy+7,w-2,1);
      pixelText(g,msg,xx-msg.length*2,yy,'#fff');
      pixelText(g,'/\\',xx-4,yy-9,'#fff');
    }
    if(kind==='mural'){
      // A faded spiral and a small torch: traces of earlier travellers.
      const spiral=[[-9,-13],[-9,-31],[8,-31],[8,-18],[-3,-18],[-3,-25],[3,-25]];
      for(let i=1;i<spiral.length;i++){
        const a=at(...spiral[i-1]),b=at(...spiral[i]);
        for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]])pixelLine(g,{x:a.x+dx,y:a.y+dy},{x:b.x+dx,y:b.y+dy},'#171717');
      }
      for(let i=1;i<spiral.length;i++)stroke(spiral[i-1],spiral[i],'#c5c5c5');
      stroke([-6,-7],[7,-7],'#666');stroke([12,-27],[12,-15],'#999');
      face([[10,-28],[11,-31],[13,-34],[14,-30],[13,-27]],'#aaa');
      for(const dx of [-7,-2,3])stroke([dx,-3],[dx-1,0],'#888');
      return;
    }
    if(kind==='sconce'){
      // A bolted bracket with a cold, charred torch. No flame or danger eyes.
      face([[-3,-30],[2,-30],[2,-10],[-3,-10]],'#555','#999');
      stroke([-1,-23],[6,-20],'#aaa');stroke([6,-20],[7,-29],'#bcbcbc');
      face([[4,-31],[10,-31],[9,-28],[5,-28]],'#111','#bbb');
      stroke([7,-31],[7,-37],'#333');stroke([6,-37],[8,-38],'#999');
      for(const dy of [-27,-13]){g.fillStyle='#ddd';const p=at(-1,dy);g.fillRect(Math.round(p.x),Math.round(p.y),1,1);}
      return;
    }
    if(kind==='sealed'){
      const door=[[-9,0],[-9,-28],[-6,-36],[0,-40],[6,-36],[9,-28],[9,0]];
      face(door,'#555','#aaa');
      face([[-7,-1],[-7,-27],[-4,-33],[0,-36],[4,-33],[7,-27],[7,-1]],'#111','#666');
      for(const dx of [-4,0,4])stroke([dx,-29],[dx,-3],'#777');
      face([[-9,-23],[9,-20],[9,-17],[-9,-20]],'#aaa','#222');
      face([[-9,-9],[9,-13],[9,-10],[-9,-6]],'#888','#222');
      // A closed iron lock, clearly different from an inhabited window.
      stroke([-2,-16],[-2,-19],'#ddd');stroke([-2,-19],[1,-19],'#ddd');stroke([1,-19],[1,-16],'#ddd');
      face([[-3,-16],[2,-16],[2,-10],[-3,-10]],'#bcbcbc','#111');
      g.fillStyle='#111';const key=at(-1,-14);g.fillRect(Math.round(key.x),Math.round(key.y),1,2);
    }
  }
  windowEyes(){
    const g=this.ctx;
    for(const {n,kind} of this.features){
      if(kind!=='ghost'&&kind!=='watcher')continue;
      const w=windowGeometry(n,this.camera,this.H,kind),distance=Math.abs(n-this.game.position);
      if(!w.front||distance>7.5)continue;
      const entity=this.game.ghosts.get(n);
      const fade=entity?.state==='cleared'?Math.max(0,1-(this.game.time-entity.clearedAt)/1.2):1;
      const y=Math.round(w.top+Math.min(16,(w.sill-w.top)*.4));
      const approach=Math.max(0,Math.min(1,(7.5-distance)/4.5));
      const waking=entity?Math.min(1,Math.max(0,(this.game.time-entity.since)/.45)):1;
      const openness=this.reduced.matches?1:Math.max(.2,approach*waking);
      const separation=Math.min(3,Math.max(1,Math.floor(w.half)-2));
      for(const [i,offset] of [-separation,separation-1].entries())if(fade>(i ? .18 : .08)){
        const size=fade>.5&&w.half>=5?2:1;
        g.fillStyle=DARK;g.fillRect(Math.round(w.x)+offset-1,y-1,size+2,4);
        g.fillStyle=LIGHT;g.fillRect(Math.round(w.x)+offset,y,size,openness>.55?2:1);
      }
    }
  }
  wallTrap(n,kind){
    const p=this.point(n,MOUNT_RADIUS);
    if(!p.front)return;
    const g=this.g,e=this.game.encounter?.n===n?this.game.encounter:null;
    g.save();g.translate(Math.round(p.x),Math.round(p.y-49));g.scale(Math.max(.35,p.z),1);
    if(kind==='sleeper'){
      const h=1+Math.round(10*Math.min(1,e?.charge||0));
      for(const side of [-1,1]){
        pixelPoly(g,[[-20,0],[-10,side*12],[0,side*15],[10,side*12],[20,0]],'#292929');
        pixelPoly(g,[[-18,0],[-8,side*h],[0,side*(h+1)],[8,side*h],[18,0]],'#eee');
        for(const x of [-10,-5,0,5,10])pixelLine(g,{x,y:side*(h-2)},{x:x*1.3,y:side*(h+3)},'#101010');
      }
      if(h>1){
        pixelPoly(g,[[-6,0],[-3,-h],[3,-h],[6,0],[3,h],[-3,h]],'#060606');
        g.fillStyle='#fff';g.fillRect(1,-2,2,2);
      }
    }else{
      const age=e?this.game.time-e.start:0,phase=(age%BELL_INTERVAL)/BELL_INTERVAL;
      const swing=e&&!e.clear&&!this.reduced.matches?Math.sin(phase*Math.PI)*(e.tolls===1?1:-1):0;
      g.fillStyle='#161616';g.fillRect(-15,-18,30,39);
      g.fillStyle='#aaa';g.fillRect(-16,-19,32,2);g.fillRect(-1,-18,2,8);
      g.save();g.translate(0,-11);g.rotate(swing*.42);
      pixelPoly(g,[[-2,0],[2,0],[7,4],[8,14],[12,18],[-12,18],[-8,14],[-7,4]],e?.clear?'#444':'#eee');
      pixelPoly(g,[[1,2],[5,5],[6,13],[9,16],[2,16]],'#292929');
      g.fillStyle='#bbb';g.fillRect(-2,19,4,3);g.restore();
      for(let i=0;i<3;i++){g.fillStyle=e&&!e.clear&&e.tolls>i?'#fff':'#555';g.fillRect(i*8-9,14,3,5);}
      if(e&&!e.clear&&phase<.26)for(const x of [-17,17])pixelText(g,':',x,0,'#fff');
    }
    g.restore();
  }
  moth(p){
    const game=this.game,rest=game.benchRest,t=p.reduced?0:p.time,rs=game.layout?.decorSeed||0;
    const visit=(game.position+rs%37)%80;
    if(game.practice||game.death||(!rest.seat&&(visit<37||visit>49||this.danger)))return;
    const perch=Math.min(1,rest.seat);
    const x=Math.round(p.x+(-23+Math.sin(t*2.7)*15)*(1-perch));
    const y=Math.round(p.y+(-64+Math.sin(t*4)*9)*(1-perch)+(-60+p.pose.seatDrop+p.pose.headNod)*perch);
    const g=this.ctx,w=perch===1||Math.sin(t*19)>0?3:4;
    g.fillStyle=DARK;g.fillRect(x-w-1,y-3,w*2+3,6);
    g.fillStyle=LIGHT;g.fillRect(x-w,y-2,w-1,3);g.fillRect(x+2,y-2,w-1,3);g.fillRect(x,y,1,3);
  }
  mimic(p){
    const game=this.game,t=game.time,rs=game.layout?.decorSeed||0;
    if(this.reduced.matches||this.danger||game.practice||game.resting||game.death){this.echo=null;return;}
    const band=Math.floor(game.position/80),start=band*80+14+(rs+band*13)%34;
    if(game.position<start||game.position>start+12){this.echo=null;return;}
    if(!this.echo||this.echo.start!==start||t<this.echo.since)this.echo={start,since:t,frames:[],head:0};
    const echo=this.echo,age=t-echo.since;
    if(age>5)return;
    const frames=echo.frames;
    if(frames.length<=echo.head||t-frames.at(-1).time>=1/60)frames.push({...p,position:game.position});
    while(echo.head+1<frames.length&&frames[echo.head+1].time<=t-.38)echo.head++;
    if(echo.head>64){frames.splice(0,echo.head);echo.head=0;}
    const past=frames[echo.head];if(!past||t-past.time<.37)return;
    const anchor=this.point(past.position+2.8,MOUNT_RADIUS);
    const g=this.g;g.save();g.globalAlpha=Math.min(.68,(age-.37)*2,5-age);
    drawBoy(g,{...past,flat:true,x:anchor.x,y:anchor.y-10},'#444','#060606');
    g.restore();
  }
  hazard({n,kind}){
    const state=hazardState(kind,n,this.game.time,this.game.layout);
    if(kind==='spear')this.spear(n,state);
    if(kind==='sleeper'||kind==='bell')this.wallTrap(n,kind);

  }
  spearHighlights(hazards,foreground=false){
    const g=this.ctx;
    for(const {n,kind} of hazards){
      if(kind!=='spear'||Math.abs(n-this.game.position)>5.5||!this.point(n).front)continue;
      const state=hazardState(kind,n,this.game.time,this.game.layout);
      const atPlayer=Math.abs(n-this.game.position)<.6;
      if(foreground!==atPlayer||(state.extension<.02&&!state.warning))continue;
      const tremble=state.warning&&!this.reduced.matches?(Math.floor(this.game.time*16)%3)-1:0;
      for(const {root,tip} of spearGeometry(n,state.warning?.06:state.extension,this.camera,this.H)){
        tip.y+=tremble;
        const direction=Math.sign(tip.x-root.x)||1;
        pixelPoly(g,[[root.x,root.y-2],[tip.x,tip.y-2],[tip.x+direction*4,tip.y],[tip.x,tip.y+2],[root.x,root.y+2]],DARK);
        pixelLine(g,root,tip,LIGHT);
        pixelPoly(g,[[tip.x+direction*3,tip.y],[tip.x-direction,tip.y-2],[tip.x-direction,tip.y+2]],LIGHT);
      }
    }
  }
  traveller(hazards){
    const game=this.game,rest=game.benchRest,p=this.point(game.position),reduced=this.reduced.matches;
    let rise=0;
    if(rest.seat>0){
      this.benchPose={stop:rest.stop,seat:rest.seat,time:game.time};
      const target=restLandingGeometry(rest.stop,this.camera,this.H).seated;
      p.x+=(target.x-p.x)*rest.seat;p.y+=(target.y-p.y)*rest.seat;
    }else if(this.benchPose.seat>0){
      if(reduced||game.death||this.benchPose.stop===null){
        this.benchPose={stop:null,seat:0,time:game.time};
      }else{
        const dt=this.benchPose.time===null||game.time<this.benchPose.time?0:Math.min(.08,game.time-this.benchPose.time);
        this.benchPose.time=game.time;
        this.benchPose.seat=Math.max(0,this.benchPose.seat-dt/.28);
        rise=this.benchPose.seat;
        if(rise>0){
          const ease=rise*rise,target=restLandingGeometry(this.benchPose.stop,this.camera,this.H).seated;
          p.x+=(target.x-p.x)*ease;p.y+=(target.y-p.y)*ease;
        }
      }
    }
    const edge=hazards.some(({kind,n})=>{
      if(kind!=='retract')return false;
      const gap=n>game.position?n-game.position:game.position-(n+retractCount(n,game.layout)-1);
      return gap>0&&gap<1.6&&hazardState(kind,n,game.time,game.layout).active;
    });
    const fall=deathPose(game.death,game.deathAge,reduced);
    const options={x:p.x+fall.x,y:p.y+fall.y,skin:game.skin||'traveller',deathState:game.death?fall:null,motion:game.visualMotion,distance:game.gaitDistance,
      climbing:!game.resting,seat:rest.seat,sleep:rest.sleep,rise,time:game.time,edge,idleAge:game.death?0:game.idleAge,
      torchWind:torchWind(game.position,game.time,this.features),emotion:game.death?'scared':game.emotion,
      speed:game.movementSpeed,cloakSway:this.cloak.update(game.time,game.movementSpeed,reduced),reduced};
    options.pose=this.gait.smooth(boyPose(options),options);
    return options;
  }
  shadow({x,y,pose,skin='traveller',reduced,time,cloakSway=0,torchWind=0,deathState=null,seat=0}){
    const g=this.g;
    // Cast an animated hood/hat, cloak, torch-arm, back-arm and stepping-leg shadow onto the masonry behind the traveller.
    const flicker=reduced?0:Math.sin(time*6)*1.4+Math.sin(time*11)*.7;
    const sway=reduced?0:Math.max(-2,Math.min(8,cloakSway));
    const hem=pose.hem+Math.round(sway)+(deathState?.hem||0);
    const crouch=pose.crouch+(deathState?.crouch||0);
    const armShift=pose.pull+(deathState?.pull||0);
    const nod=(pose.headNod||0)+(pose.headBob||0);
    const dim=deathState?.flameScale??1;
    g.save();g.beginPath();g.rect(40,0,104,this.H);g.clip();
    g.translate(Math.round(x-13+pose.lean-armShift*.35+flicker+torchWind*1.8),Math.round(y+pose.seatDrop+pose.bob+crouch));
    if(deathState?.tilt){g.translate(0,-24);g.rotate(deathState.tilt);g.translate(0,24);}
    else if(pose.torsoTilt){g.translate(0,-22);g.rotate(pose.torsoTilt);g.translate(0,22);}
    g.globalAlpha=.56*(.45+.55*dim);
    // Upper hood/hat, trailing cloak, swinging rear arm and raised torch arm silhouette.
    const hoodX=Math.round((pose.hood-1)*.4);
    const hatTop=skin==='stargazer'?-74:skin==='bellkeeper'?-73:skin==='sovereign'?-72:skin==='pilgrim'?-71:skin==='mothborn'?-70:skin==='knight'||skin==='jester'?-68:-65;
    const brimL=skin==='pilgrim'||skin==='plague'?-18:skin==='jester'?-17:skin==='stargazer'?-14:-9;
    const brimR=skin==='pilgrim'||skin==='jester'?17:skin==='plague'?16:skin==='stargazer'?14:12+hoodX;
    const body=[[brimL,-54+nod],[-1+hoodX,hatTop+nod],[8+hoodX,-60+nod],[brimR,-49+nod],[9,-41],[19+hem,-10],[6,-14],[-7,-17],[-6,-31]];
    if(!deathState?.dropTorch)body.push([-16+armShift,-36+pose.arm],[-19+armShift,-44+pose.arm],[-11+armShift,-42+pose.arm]);
    body.push([-7,-41+nod]);
    poly(g,body,'#080808');
    if(pose.backArm&&!deathState?.cover){
      const a=pose.backArm;
      poly(g,[[a.shoulder.x,a.shoulder.y],[a.elbow.x+3,a.elbow.y],[a.hand.x+2,a.hand.y],[a.hand.x-2,a.hand.y+2],[a.elbow.x-2,a.elbow.y+2],[a.shoulder.x-2,a.shoulder.y+3]],'#080808');
    }
    // Stepping leg shadows follow the real gait cycle (hidden when seated).
    if(seat<.5){
      for(const leg of [pose.far,pose.near]){
        const fx=Math.round(leg.foot.x*1.15),fy=Math.round(leg.foot.y*.9);
        const kx=Math.round(leg.knee.x*1.1),ky=Math.round(leg.knee.y*.9);
        poly(g,[[kx-2,-17],[kx+3,-17],[fx+4,fy],[fx-3,fy]],'#080808');
      }
    }
    g.restore();
  }
  lighting({x,y,pose,time,reduced,emotion,deathState},shake={x:0,y:0}){
    const tx=x+pose.lean+pose.pull+(deathState?.pull||0)+(emotion==='scared'?1:0)+(deathState?.torchX||0)-23;
    const ty=y+pose.seatDrop+pose.bob+pose.crouch+(deathState?.crouch||0)+pose.arm+(deathState?.torchY||0)-55;
    const dim=deathState?.flameScale??1;
    const flicker=(reduced?1:1+Math.sin(time*6)*.024+Math.sin(time*11)*.012)*(.42+.58*dim);
    const rx=108*(.62+.38*dim),ry=139*(.62+.38*dim),invRx=1/rx,invRy=1/ry;
    let litLeft=W,litRight=-1,litTop=this.H,litBottom=-1;
    for(let x=0;x<W;x++){
      const v=(x-tx)*invRx,v2=v*v;this.lightX[x]=v2;
      if(v2<1){if(x<litLeft)litLeft=x;litRight=x;}
    }
    for(let y=0;y<this.H;y++){
      const v=(y-ty)*invRy,v2=v*v;this.lightY[y]=v2;
      if(v2<1){if(y<litTop)litTop=y;litBottom=y;}
    }
    const sky=this.sleepSky(),reveal=this.skyAmount||1;
    const scrollY=Math.round(pathElevation(this.camera)*RISE),scrollX=Math.round(this.camera*9);
    const out32=this.out32;
    out32.set(this.darkBg);
    const hasBox=litLeft<=litRight&&litTop<=litBottom;
    const bw=hasBox?litRight-litLeft+1:0,bh=hasBox?litBottom-litTop+1:0;
    const src=hasBox?this.g.getImageData(litLeft,litTop,bw,bh).data:null;
    const scale=1.36*flicker/255;
    if(!sky){
      if(src){
        for(let y=litTop;y<=litBottom;y++){
          const ly=this.lightY[y],rowBase=y*W,srcRow=(y-litTop)*bw,bRow=((y-scrollY)&7)<<3;
          for(let x=litLeft;x<=litRight;x++){
            const dist=this.lightX[x]+ly;
            if(dist>1)continue;
            const r=src[(srcRow+x-litLeft)<<2];
            if(r===16)continue;
            const falloff=1-dist;
            if(r*falloff*falloff*scale>BAYER_F[bRow+((x-scrollX)&7)])out32[rowBase+x]=COL_LIT;
            else if(dist<.72&&r<12)out32[rowBase+x]=COL_DEEP;
          }
        }
      }
    }else{
      const skyScale=reveal/239;
      for(let y=0;y<this.H;y++){
        const ly=this.lightY[y],inY=src&&y>=litTop&&y<=litBottom;
        const rowBase=y*W,skyRow=(y&7)<<3,bRow=((y-scrollY)&7)<<3,srcRow=inY?(y-litTop)*bw:0;
        for(let x=0;x<W;x++){
          const idx=rowBase+x;
          if(inY&&x>=litLeft&&x<=litRight){
            const dist=this.lightX[x]+ly;
            if(dist<=1){
              const r=src[(srcRow+x-litLeft)<<2];
              if(r!==16){
                const falloff=1-dist;
                if(r*falloff*falloff*scale>BAYER_F[bRow+((x-scrollX)&7)])out32[idx]=COL_LIT;
                else if(dist<.72&&r<12)out32[idx]=COL_DEEP;
                continue;
              }
            }
          }
          const sr=sky[idx<<2];
          if(sr>16&&(sr-16)*skyScale>BAYER_F[skyRow+(x&7)])out32[idx]=COL_LIT;
        }
      }
    }
    if(shake.x||shake.y){this.ctx.fillStyle=DARK;this.ctx.fillRect(0,0,W,this.H);}
    this.ctx.putImageData(this.outImg,shake.x,shake.y);
  }
  actor(p){
    const g=this.ctx,rest=this.game.benchRest,pos=this.game.position;
    const ice=regionMix(pos,'ice'),clouds=regionMix(pos,'clouds'),voidMix=regionMix(pos,'void');
    if(!p.reduced&&!this.game.death){
      g.fillStyle=LIGHT;
      for(let i=0;i<9;i++){
        const u=(p.time*.09+seeded(901+i))%1;
        if(u<.12||u>.88)continue;
        const rise=voidMix>.5?u*86:(1-u)*80;
        const x=p.x-24+Math.sin(i*17)*32+Math.sin(p.time+i)*4;
        g.fillRect(Math.round(x),Math.round(p.y-19-rise),1,voidMix>.5&&i%3===0?2:1);
      }
      if(ice>.2){
        const count=Math.ceil(12*ice);
        for(let i=0;i<count;i++){
          const u=(p.time*(.24+i%3*.05)+seeded(701+i))%1;
          const x=Math.round(p.x-54+((seeded(733+i)*120+u*36)%110));
          const y=Math.round(p.y-115+u*130);
          g.fillRect(x,y,1,1);
        }
      }
      if(clouds>.2){
        // Horizontal wind gusts sweeping through the torchlight above the clouds.
        const count=Math.ceil(5*clouds);
        for(let i=0;i<count;i++){
          const u=(p.time*(.55+i*.08)+seeded(811+i))%1;
          if(u>.55)continue;
          const x=Math.round(p.x-65+u*220),y=Math.round(p.y-92+i*24),len=6+i%3*4;
          g.fillRect(x,y,len,1);
        }
      }
    }
    drawBoy(g,p,LIGHT,DARK);
    if(ice>.5&&!p.reduced&&!rest.sleep){
      const u=p.time%3;
      if(u<1.6)pixelText(g,u<.7?'░·':'· :',Math.round(p.x-21-u*6),Math.round(p.y-44+p.pose.seatDrop-u*4),LIGHT);
    }
    this.moth(p);
    if(rest.sleep>.5){
      const drift=this.reduced.matches?0:Math.floor(this.game.time*.6)%3;
      pixelText(g,'Z',Math.round(p.x+9),Math.round(p.y-51-drift*3),LIGHT);
    }
  }
  recordMark(){
    const n=this.game.bestScore;
    if(this.game.practice||!n||Math.abs(n-this.camera)>9)return;
    const p=this.point(n,MOUNT_RADIUS);if(!p.front)return;
    const g=this.g,x=Math.round(p.x),y=Math.round(p.y-21);
    g.fillStyle=DARK;g.fillRect(x-13,y-3,29,18);
    pixelText(g,'BEST',x-8,y,LIGHT);pixelText(g,String(n),x-String(n).length*2,y+7,LIGHT);
    for(let i=0;i<3;i++)pixelLine(g,{x:x-10+i*8,y:y-7},{x:x-6+i*8,y:y-11},LIGHT);
  }
  hud(){
    const g=this.ctx;
    if(this.region&&!this.game.practice){
      const age=this.game.time-this.region.at;
      if(age>=0&&age<3.4){
        const alpha=this.reduced.matches?1:Math.min(1,age/.45,(3.4-age)/.55);
        if(alpha>.25){
          const text=this.region.name,tw=text.length*4-1,bx=Math.round((W-tw)/2),by=Math.round(this.safeTop+46);
          g.fillStyle=DARK;g.fillRect(bx-10,by-5,tw+20,15);
          g.fillStyle=LIGHT;g.fillRect(bx-8,by-4,tw+16,1);g.fillRect(bx-8,by+8,tw+16,1);
          pixelText(g,text,bx,by,LIGHT);
        }
      }
    }
  }
  draw(game,dt=0){
    this.game=game;this.skyAmount=this.skyFade.update(game.time,game.benchRest.sky,this.reduced.matches);
    const follow=this.reduced.matches?Math.min(1,dt*22):Math.min(1,dt*17);
    this.camera=game.directCamera?game.position:this.camera+(game.position-this.camera)*follow;
    const g=this.g;g.fillStyle='#101010';g.fillRect(0,0,W,this.H);
    const spanUp=Math.min(24,Math.ceil(this.H/RISE+10));
    const from=Math.max(this.game.practice?this.game.practice.start-2:0,Math.floor(this.camera-15)),to=Math.min(this.game.practice?this.game.practice.end+2:Infinity,Math.ceil(this.camera+spanUp));
    const hazards=game.practice?game.hazards(15,spanUp):hazardsAround(this.camera,15,spanUp,game.layout);
    this.features=wallFeaturesAround(this.camera,16,spanUp+2,game.layout).filter(f=>!game.practice||(f.kind!=='rest'&&((f.kind!=='ghost'&&f.kind!=='watcher')||f.n===game.practice.n)));
    const traveller=this.traveller(hazards);
    const lightY=traveller.y+traveller.pose.seatDrop+traveller.pose.bob+traveller.pose.crouch+traveller.pose.arm-55;
    for(let n=to;n>=from;n--)if(!this.point(n).front)this.stair(n);
    for(const h of hazards)if(!this.point(h.n).front)this.hazard(h);
    this.wall(lightY-150,lightY+150);
    this.danger=hazards.some(h=>Math.abs(h.n-game.position)<8);
    this.shadow(traveller);this.mimic(traveller);
    this.moment=game.practice?null:quietMoment(this.features,game.position,game.time,game.layout,this.reduced.matches);
    for(const feature of this.features){
      if(feature.kind==='rest')this.restWindow(feature.stop);
      else if(feature.kind==='arch')this.arch(feature.n,feature.variant);
      else if(feature.kind==='statue')this.galleryStatue(feature.n,feature.variant);
      else if(['mural','sconce','sealed'].includes(feature.kind))this.wallStory(feature.n,feature.kind);
      else this.window(feature.n,feature.kind,feature.variant);
    }
    for(let n=to;n>=from;n--){
      const group=this.game.practice?(this.game.practice.kind==='retract'&&n>=this.game.practice.n&&n<this.game.practice.n+retractCount(this.game.practice.n,this.game.layout)?{n:this.game.practice.n,count:retractCount(this.game.practice.n,this.game.layout)}:null):retractGroupAt(n,this.game.layout);
      if(group)this.retractSlot(n,group);
    }
    const front=[];
    for(let n=to;n>=from;n--)if(this.point(n).front)front.push({n,z:this.point(n).z,kind:'stair'});
    for(const h of hazards)if(this.point(h.n).front)front.push({...h,z:this.point(h.n).z,kind:'hazard',trap:h.kind});
    front.sort((a,b)=>a.z-b.z);
    for(const item of front)if(item.kind==='stair')this.stair(item.n);else this.hazard({n:item.n,kind:item.trap});
    for(const feature of this.features)if(feature.kind==='rest'){this.restBench(feature.stop);this.travellerRemnant(feature.stop);}
    const shake=this.shakeState.sample(game.time,this.reduced.matches);
    this.recordMark();this.quietDust();this.lighting(traveller,shake);
    this.ctx.save();if(shake.x||shake.y)this.ctx.translate(shake.x,shake.y);
    this.windowEyes();this.spearHighlights(hazards);this.actor(traveller);this.spearHighlights(hazards,true);
    this.ctx.restore();
    this.hud();
  }
}

export function scoreCard(world,score,info=''){
  const opts=typeof info==='string'?{label:info}:(info||{});
  const card=document.createElement('canvas');card.width=480;card.height=720;
  const g=card.getContext('2d');g.imageSmoothingEnabled=false;
  g.fillStyle=DARK;g.fillRect(0,0,480,720);
  // Double monochrome frame with ASCII corner flourishes.
  g.strokeStyle=LIGHT;g.lineWidth=2;g.strokeRect(14,14,452,692);
  g.lineWidth=1;g.strokeRect(22,22,436,676);
  const centered=(text,y,scale,color=LIGHT)=>{
    const clean=String(text||'').trim();if(!clean)return;
    const width=(clean.length*4-1)*scale;
    g.save();g.translate(Math.round((480-width)/2),y);g.scale(scale,scale);pixelText(g,clean,0,0,color);g.restore();
  };
  centered('THE HOLLOW SPIRE',40,3);
  g.fillStyle=LIGHT;g.fillRect(54,68,372,2);g.fillRect(236,64,8,10);
  // Crop the live tower below the top HUD so pause icon and top ribbon never leak in.
  const vx=38,vy=88,vw=404,vh=368;
  g.fillStyle='#080808';g.fillRect(vx,vy,vw,vh);
  const topCrop=Math.min(Math.round(world.height*.18),Math.max(48,Math.round(world.height*.14)));
  const srcH=Math.max(60,world.height-topCrop);
  const scale=2;
  const drawW=Math.min(vw,world.width*scale),drawH=Math.min(vh,srcH*scale);
  const srcCropW=Math.round(drawW/scale),srcCropH=Math.round(drawH/scale);
  const sx=Math.max(0,Math.round((world.width-srcCropW)/2));
  const sy=Math.max(topCrop,Math.min(world.height-srcCropH,Math.round(topCrop+(srcH-srcCropH)*.55)));
  g.drawImage(world,sx,sy,srcCropW,srcCropH,vx+Math.round((vw-drawW)/2),vy+Math.round((vh-drawH)/2),drawW,drawH);
  g.strokeStyle=LIGHT;g.lineWidth=2;g.strokeRect(vx,vy,vw,vh);
  // Small standing traveller silhouette anchored on the right of the card footer.
  g.save();g.translate(402,590);g.scale(2,2);drawBoy(g,{x:0,y:0,skin:opts.skin||'traveller',time:0,reduced:true},LIGHT,DARK);g.restore();
  const stepText=`${score} ${score===1?'STEP':'STEPS'}`;
  const stepScale=stepText.length>11?3:4;
  centered(stepText,482,stepScale);
  if(opts.region)centered(opts.region,524,2);
  if(opts.cause)centered(opts.cause,556,2);
  g.fillStyle=LIGHT;g.fillRect(54,598,372,1);
  centered(opts.label||'A SMALL LIGHT · AN ENDLESS NIGHT',622,2);
  centered('--- /\\ ---',658,2);
  return card;
}
