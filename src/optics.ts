import {WATER_INK,orderedThreshold} from './material-ink';
import {originalOf} from './plates';
import type {Specimen} from './specimens';
import {PROFILES,type Swimmer,type WorldBounds,type Habitat} from './ecology';
export type Filter='spectrum'|'screen'|'etch';
const FISH_PLATES=new WeakMap<Swimmer,HTMLCanvasElement>();
const TEXTURES=new Map<string,HTMLCanvasElement>();
const TAU=Math.PI*2;
/** 生成可重复使用的非周期纹理。 */
function hash(i:number):number{const s=Math.sin(i*91.588+37.11)*43758.5453;return s-Math.floor(s);}
/** 用轮廓距离建立侧光和腹部阴影，精细模型鱼直接使用离线烘焙的材质。 */
export function skin(fish:Specimen):HTMLCanvasElement{
  const cached=TEXTURES.get(fish.id);if(cached)return cached;
  const image=document.getElementById('model-'+fish.id) as HTMLImageElement|null;
  const native=Boolean(image?.complete&&image.naturalWidth);
  const c=document.createElement('canvas');c.width=320;c.height=native?320:188;
  const g=c.getContext('2d',{willReadFrequently:true})!;g.drawImage(native?image!:originalOf(fish),0,0,c.width,c.height);
  const pixels=g.getImageData(0,0,c.width,c.height),data=pixels.data,w=c.width,h=c.height,depth=new Float32Array(w*h);
  for(let i=0;i<w*h;i++)depth[i]=data[i*4+3]>40?80:0;
  for(let y=1;y<h;y++)for(let x=1;x<w;x++){const i=y*w+x;depth[i]=Math.min(depth[i],depth[i-w]+1,depth[i-1]+1);}
  for(let y=h-2;y>=0;y--)for(let x=w-2;x>=0;x--){const i=y*w+x;depth[i]=Math.min(depth[i],depth[i+w]+1,depth[i+1]+1);}
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=y*w+x,k=i*4;if(data[k+3]<25)continue;
    const flank=Math.max(0,(y/h-.37)*1.4),rim=depth[i-w]-depth[i+w],grain=hash(i)*.12;
    const shade=native?1.03:.90-rim*.13+Math.min(depth[i],22)*.008+grain;
    const aqua=native?flank*.72:flank*.45;
    data[k]=data[k]*shade*(1-aqua*.72);data[k+1]=data[k+1]*shade+32*aqua;data[k+2]=data[k+2]*shade+100*aqua;
  }
  g.putImageData(pixels,0,0);
  if(!image||native)TEXTURES.set(fish.id,c);return c;
}
/** 生成不同深度的实景剪影，开放海洋保留充足的透光水层。 */
export function landscape(w:number,h:number,biome:Habitat):HTMLCanvasElement{
  const canvas=document.createElement('canvas');canvas.width=Math.ceil(w);canvas.height=Math.ceil(h);const c=canvas.getContext('2d')!;
  const grad=c.createLinearGradient(0,0,w*.23,h);const river=biome==='river';
  grad.addColorStop(0,river?'#20221b':'#1a2224');grad.addColorStop(.43,river?'#12160f':'#10191b');grad.addColorStop(1,'#050807');c.fillStyle=grad;c.fillRect(0,0,w,h);
  c.save();c.filter='blur('+Math.max(3,Math.round(w*.012))+'px)';
  for(let i=0;i<13;i++){
    const x=(hash(i+11)*1.4-.15)*w,slant=w*(.06+.17*hash(i+23));const fade=c.createLinearGradient(x,0,x+slant,h*.92);
    fade.addColorStop(0,'rgba(152,180,145,'+(.021+hash(i+15)*.032)+')');fade.addColorStop(.78,'rgba(99,147,123,.008)');fade.addColorStop(1,'rgba(60,110,100,0)');
    c.fillStyle=fade;c.beginPath();c.moveTo(x,0);c.lineTo(x+w*.009,0);c.lineTo(x+slant+w*.09,h);c.lineTo(x+slant-w*.04,h);c.closePath();c.fill();
  }
  c.restore();
  if(biome!=='blue'){
    for(let layer=0;layer<2;layer++){
      c.fillStyle=layer?'#090d09':'#111711';c.strokeStyle=layer?'#0c110c':'#191f17';c.lineWidth=layer?1.3:.9;
      for(let i=0;i<(river?78:38);i++){
        const x=hash(i+layer*142)*w;const edge=Math.abs(x/w-.52)*1.8;
        const base=h*(1.04+hash(i*7+18)*.12),tall=h*(.05+Math.pow(edge,1.4)*.38)*(.27+hash(i*11+4)*.9)*(layer?.82:1);
        const bend=(hash(3*i+5)-.5)*w*.073,wide=Math.min(w,h)*(.002+.007*hash(i*6+9));
        c.beginPath();c.moveTo(x-wide,base);c.bezierCurveTo(x-wide*4,base-tall*.19,x+bend+wide*2,base-tall*.72,x+bend,base-tall);c.bezierCurveTo(x+bend+wide*1.4,base-tall*.6,x+wide*3,base-tall*.3,x+wide,base);c.fill();
        if(!river){for(let q=1;q<6;q++){const yy=base-tall*q/7,xx=x+bend*q/7;c.beginPath();c.moveTo(xx,yy);c.quadraticCurveTo(xx+q*2,yy-2,xx+(i%2?1:-1)*tall*.15,yy-tall*.17);c.stroke();}}
      }
    }
  }
  // 在原生分辨率下烘焙胶片颗粒，运动时只移动该层，不逐帧生成噪点。
  const im=c.getImageData(0,0,canvas.width,canvas.height);let seed=3401;
  for(let k=0;k<im.data.length;k+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const n=(seed/4294967296-.5)*5;for(let j=0;j<3;j++)im.data[k+j]+=n;}
  c.putImageData(im,0,0);return canvas;
}
/** 将连续鱼皮变形成实时画面。尾部、全身波、宽翼、悬停和扇鳍共享一条世界坐标路径。 */
export function paintFish(c:CanvasRenderingContext2D,f:Swimmer,b:WorldBounds,shiftX:number,shiftY:number,enlarge:number,opacity=1):void{
  const p=PROFILES[f.fish.id];
  const len=Math.min(b.w*.79,Math.min(b.lensW*1.22,b.h*.68)*p.size)*f.size*(.76+f.depth*.24)*enlarge;
  const px=f.x*b.w+shiftX*f.depth,py=f.y*b.h+shiftY*f.depth;
  c.save();c.globalAlpha=opacity*(f.primary?1:.32+f.depth*.59);c.translate(px,py);
  if(f.role==='prey'){
    c.rotate(Math.atan2(f.vy*b.h,f.vx*b.w));c.fillStyle=WATER_INK.prey;
    c.beginPath();c.ellipse(0,0,len*.25,len*.06,0,0,TAU);c.fill();c.beginPath();c.moveTo(-len*.18,0);c.lineTo(-len*.36,-len*.08);c.lineTo(-len*.34,len*.09);c.fill();c.restore();return;
  }
  const texture=skin(f.fish),actual=len*texture.height/texture.width;
  const overhead=p.gait==='wings'||f.fish.id==='hammerhead';
  const side=overhead?1:Math.max(-1,Math.min(1,f.face));
  const yaw=1-side*side,wave=f.phase;
  const breadth=p.gait==='hover'?.38:p.gait==='ribbon'?.15:.27;
  const widthRatio=Math.sqrt(side*side+breadth*breadth*yaw);
  const pixelsPerUnit=Math.hypot(c.getTransform().a,c.getTransform().b);
  const sampleWidth=Math.max(12,Math.min(420,Math.ceil(len*pixelsPerUnit)));
  const sampleHeight=Math.max(8,Math.round(actual*sampleWidth/len));
  const margin=Math.ceil(sampleWidth*.25);
  const columns=Math.max(2,Math.round(sampleWidth*widthRatio));
  let plate=FISH_PLATES.get(f);
  if(!plate){plate=document.createElement('canvas');FISH_PLATES.set(f,plate);}
  if(plate.width!==sampleWidth||plate.height!==sampleHeight+2*margin){
    plate.width=sampleWidth;plate.height=sampleHeight+2*margin;
  }
  const layer=plate.getContext('2d')!;
  layer.clearRect(0,0,columns,plate.height);
  // 每个目标像素列只从可见表面取一次样。偏航缩短体轴，截面宽度在迎面时仍连续。
  const center=.5+(1-Math.abs(side))*.24*Math.sin(f.heading);
  const sourceWidth=Math.max(1,texture.width*Math.abs(side)/columns);
  for(let x=0;x<columns;x++){
    const across=(x+.5)/columns*2-1,u=center+side*across*.5;
    const tail=(1-u)**1.65,beat=wave+u*6.4;
    let displacement=0,stretch=1;
    if(p.gait==='wings'){
      const wing=Math.pow(Math.abs(u*2-1),1.45);
      displacement=.13*wing*Math.sin(wave-wing*1.2);stretch-=.13*wing*(1+Math.cos(wave));
    }else if(p.gait==='ribbon'){
      displacement=(.019+.082*(1-u))*Math.sin(wave+u*TAU*1.32);
    }else if(p.gait==='hover'){
      displacement=.006*Math.sin(wave*.34);stretch+=(.009+.012*tail)*Math.sin(beat);
    }else{
      displacement=(p.gait==='fan'?.047:.071)*tail*Math.sin(beat);stretch+=tail*.12*Math.cos(beat);
    }
    if(!overhead){
      displacement+=tail*f.bank*.085;
      stretch*=(1-Math.abs(f.bank)*.085*tail)*(1-yaw*(1-Math.sqrt(1-across*across)));
    }
    const height=sampleHeight*stretch;
    const sx=Math.max(0,Math.min(texture.width-sourceWidth,u*texture.width-sourceWidth*.5));
    layer.drawImage(texture,sx,0,sourceWidth,texture.height,x,(plate.height-height)*.5+sampleWidth*displacement,1,height);
  }
  if(overhead){
    const heading=Math.atan2(f.vy*b.h,f.vx*b.w);
    c.rotate(heading+(p.gait==='wings'?Math.PI/2:0));c.scale(1,.91-Math.abs(f.bank)*.12);
  }else{
    const pitch=p.gait==='hover'?f.vy*.65:Math.atan2(f.vy*b.h,Math.abs(f.vx*b.w)+b.h*.05)*.46*side;
    c.rotate(pitch+f.bank*.11+Math.sin(wave*.34+f.seed)*.019);
  }
  if(f.fish.id==='seahorse'){
    c.translate(0,actual*.33);c.rotate(Math.sin(wave*.09)*.064);c.translate(0,-actual*.33);
  }
  const width=len*widthRatio,height=plate.height*len/sampleWidth;
  c.drawImage(plate,0,0,columns,plate.height,-width/2,-height/2,width,height);
  c.restore();
}
/** 抖色写入真正的量化像素。亮度阈值由像素坐标决定，外屏不绘制字形。 */
export function quantize(source:ImageData,dest:ImageData,mode:Filter):void{
  const raw=source.data,out=dest.data,w=source.width,h=source.height;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4,a=raw[i+3];out[i+3]=a;if(!a)continue;
    const l=(raw[i]*.29+raw[i+1]*.55+raw[i+2]*.16)/255,threshold=orderedThreshold(x,y);
    if(mode==='screen'){
      const dx=((x%4)+.5)/4-.5,dy=((y%4)+.5)/4-.5,ink=dx*dx+dy*dy<(l*.42+.018);
      out[i]=ink?197:36;out[i+1]=ink?226:73;out[i+2]=ink?214:73;continue;
    }
    const right=i+4,below=i+w*4;
    const edge=x===w-1||y===h-1?0:Math.abs(raw[i+1]-raw[right+1])+Math.abs(raw[i+1]-raw[below+1])+Math.abs(a-raw[right+3])*.5;
    if(mode==='etch'){
      const ink=edge>30||((x+y*2)%9===0&&l>.36)||((x-y+8000)%7===0&&l>.62),t=ink?.75+threshold*.25:.14+l*.2;
      out[i]=234*t;out[i+1]=202*t;out[i+2]=146*t;continue;
    }
    const levels=5,q=Math.max(.055,Math.min(1,Math.floor(l*levels+threshold)/levels)),f=q/Math.max(.04,l);
    out[i]=Math.min(255,raw[i]*f*1.06);out[i+1]=Math.min(255,raw[i+1]*f*1.07);out[i+2]=Math.min(255,raw[i+2]*f*1.04);
  }
}
