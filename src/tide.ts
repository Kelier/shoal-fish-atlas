import {WATER_INK} from './material-ink';
import type {Specimen} from './specimens';
import {Ecology,PROFILES,type WorldBounds,type Habitat} from './ecology';
import {landscape,paintFish,quantize,type Filter} from './optics';

const ASCII_RAMPS={spectrum:".:;=+x*oO#%@",screen:".,:;iooOOO@@",etch:".:--//|=+#%@"};
const TAU=Math.PI*2;
/** 一次模拟产生一张彩色鱼体缓冲；同一屏幕坐标分别通过玻璃内外两种成像器。 */
export class Tide{
  readonly ecology=new Ecology();
  private readonly ctx:CanvasRenderingContext2D;
  private readonly buffer=document.createElement('canvas');
  private readonly dithers=document.createElement('canvas');
  private readonly raw=this.buffer.getContext('2d',{willReadFrequently:true})!;
  private readonly pixels=this.dithers.getContext('2d')!;
  private ditherData:ImageData|null=null;
  private bg:HTMLCanvasElement|null=null;
  private bounds:WorldBounds={w:1,h:1,lensX:0,lensY:0,lensW:1,lensH:1};
  private readonly glass=document.getElementById('glass')!;
  private w=1;private h=1;private ratio=1;private now=0;private last=0;private frame=0;private lastDraw=0;
  private goalX=0;private goalY=0;private lookX=0;private lookY=0;private immersion=0;private immersionGoal=0;
  private paused=false;private hidden=false;private reduced=matchMedia('(prefers-reduced-motion: reduce)');
  private mode:Filter='spectrum';private grain=3;private print:HTMLCanvasElement|null=null;private biome:Habitat='river';
  private sweep=0;private pulse=0;private pulseX=0;private pulseY=0;
  private blend=1;
  constructor(readonly canvas:HTMLCanvasElement){
    this.ctx=canvas.getContext('2d',{alpha:false})!;this.paused=this.reduced.matches;
    this.resize();
    for(const img of document.querySelectorAll<HTMLImageElement>('img[id^="model-"]'))if(!img.complete)img.addEventListener('load',()=>this.draw(),{once:true});
    new ResizeObserver(()=>this.resize()).observe(canvas);new ResizeObserver(()=>this.measure()).observe(this.glass);
    this.reduced.addEventListener('change',()=>{this.blend=1;this.immersion=this.immersionGoal;this.draw();this.schedule();});
    document.addEventListener('visibilitychange',()=>this.schedule());this.schedule();
  }
  /** 以浏览器真实玻璃开口计算分界。边框、画面和粒度均使用 CSS 像素。 */
  private measure():void{
    const rect=this.glass.getBoundingClientRect(),view=this.canvas.getBoundingClientRect();
    this.bounds={w:this.w,h:this.h,lensX:rect.x-view.x,lensY:rect.y-view.y,lensW:Math.max(1,rect.width),lensH:Math.max(1,rect.height)};
  }
  /** 重新分配滤镜缓存，并在像素比例较高的设备上保留字形的清晰度。 */
  private resize():void{
    this.w=Math.max(1,this.canvas.clientWidth);this.h=Math.max(1,this.canvas.clientHeight);
    this.ratio=Math.min(2,devicePixelRatio||1);this.canvas.width=Math.round(this.w*this.ratio);this.canvas.height=Math.round(this.h*this.ratio);
    this.measure();this.bg=landscape(Math.min(1100,this.w),Math.min(850,this.h),this.biome);this.buffers();this.draw();
  }
  /** 调整真实取样栅格，改变字数、像素数量和图案空间频率。 */
  private buffers():void{
    this.buffer.width=this.dithers.width=Math.max(1,Math.ceil(this.w/this.grain));
    this.buffer.height=this.dithers.height=Math.max(1,Math.ceil(this.h/this.grain));
    this.ditherData=this.pixels.createImageData(this.buffer.width,this.buffer.height);
  }
  /** 换种时清空鱼体缓冲，新轮廓从同一水域短暂显影。 */
  setFish(fish:Specimen|null,immediate=false):void{
    this.sweep=this.paused||this.reduced.matches?0:1;this.print=null;this.measure();this.ecology.stock(fish,this.bounds);
    this.blend=immediate||this.paused||this.reduced.matches?1:0;
    if(fish&&this.biome!==PROFILES[fish.id].biome){this.biome=PROFILES[fish.id].biome;this.bg=landscape(Math.min(1100,this.w),Math.min(850,this.h),this.biome);}
    this.draw();
  }
  /** 数据库检索条目共用水域的取样器，原始图像在玻璃内外连续。 */
  setPrint(print:HTMLCanvasElement,initial=false):void{
    this.setFish(null,initial);this.print=print;this.draw();
  }
  /** 同时更新光学选项，不重置鱼体、游速和资源状态。 */
  optics(mode:Filter,grain:number,paused:boolean):void{
    this.mode=mode;if(grain!==this.grain){this.grain=grain;this.buffers();}
    this.paused=paused;if(paused)this.blend=1;
    this.draw();this.schedule();
  }
  /** 鼠标与触摸提供不同水层的视差；触碰时鱼群对水波作出反应。 */
  point(x:number,y:number,ripple=false):void{
    this.goalX=(x-.5)*2;this.goalY=(y-.5)*2;
    if(ripple){this.sweep=this.paused||this.reduced.matches?0:1;this.pulse=1;this.pulseX=x;this.pulseY=y;this.ecology.disturb(x,y);}
  }
  /** 穿入视窗后将同一渲染面连续推至眼前。 */
  dive(value:boolean):void{this.immersionGoal=Number(value);if(this.reduced.matches||this.paused){this.immersion=this.immersionGoal;this.draw();}}
  /** 百科打开或标签页离开时，停止动画与模拟时钟。 */
  suspend(value:boolean):void{this.hidden=value;this.schedule();}
  /** 尊重减弱动态效果和用户暂停，两者均可继续搜索和调节渲染。 */
  private schedule():void{
    cancelAnimationFrame(this.frame);this.last=0;
    if(!this.hidden&&!this.paused&&!document.hidden)this.frame=requestAnimationFrame(this.tick);
  }
  /** 按经过的时间积分，限帧只影响绘制，避免游速随刷新率改变。 */
  private readonly tick=(stamp:number):void=>{
    const dt=this.last?Math.min(.075,(stamp-this.last)/1000):0;this.last=stamp;this.now+=dt;
    this.sweep=Math.max(0,this.sweep-dt*.64);this.ecology.step(dt,this.bounds);this.blend=Math.min(1,this.blend+dt/.38);this.pulse=Math.max(0,this.pulse-dt*.82);
    const k=1-Math.exp(-dt*3.2);this.lookX+=(this.goalX-this.lookX)*k;this.lookY+=(this.goalY-this.lookY)*k;this.immersion+=(this.immersionGoal-this.immersion)*k;
    if(stamp-this.lastDraw>29){this.lastDraw=stamp;this.draw();}
    this.frame=requestAnimationFrame(this.tick);
  };
  /** 屏外是非字符的量化图像，屏内按相同画面的位置取 ASCII；两套读法在边界精确裁切。 */
  private draw():void{
    if(!this.bg||!this.ditherData)return;
    const c=this.ctx,b=this.bounds,w=this.w,h=this.h,t=this.now,gr=this.grain;
    const iw=this.buffer.width,ih=this.buffer.height,sx=iw/w,sy=ih/h;
    const dx=this.lookX*Math.min(46,w*.04)+Math.sin(t*.19)*2.2,dy=this.lookY*Math.min(26,h*.031)+Math.sin(t*.23)*1.5,zoom=this.immersion;
    c.setTransform(this.ratio,0,0,this.ratio,0,0);c.globalAlpha=1;c.imageSmoothingEnabled=true;
    c.drawImage(this.bg,-w*.035+dx*.12,-h*.035+dy*.12,w*1.07,h*1.07);
    this.particles(c,dx,dy);this.refract(c,dx,dy);
    this.raw.setTransform(1,0,0,1,0,0);this.raw.clearRect(0,0,iw,ih);
    const e=this.blend*this.blend*(3-2*this.blend);
    this.raw.globalAlpha=1;this.raw.setTransform(sx,0,0,sy,0,0);this.raw.imageSmoothingEnabled=true;
    const fishes=this.ecology.fish;
    for(let i=fishes.length-1;i>=0;i--)paintFish(this.raw,fishes[i],b,dx,dy,1+zoom*.25,e);
    if(this.print){
      const width=Math.min(b.lensW*1.38,w*.86),height=width*this.print.height/this.print.width;
      const xx=b.lensX+b.lensW/2+dx*.35,yy=b.lensY+b.lensH*.43+dy*.35;
      this.raw.globalAlpha=e;this.raw.drawImage(this.print,xx-width/2,yy-height/2,width,height);this.raw.globalAlpha=1;
    }
    const raw=this.raw.getImageData(0,0,iw,ih);
    quantize(raw,this.ditherData,this.mode);this.pixels.putImageData(this.ditherData,0,0);
    c.imageSmoothingEnabled=false;c.drawImage(this.dithers,0,0,w,h);
    const x=b.lensX*(1-zoom),y=b.lensY*(1-zoom),vw=b.lensW+(w-b.lensW)*zoom,vh=b.lensH+(h-b.lensH)*zoom;
    c.save();c.beginPath();c.roundRect(x,y,vw,vh,Math.max(0,b.lensW*.115*(1-zoom)));c.clip();
    c.imageSmoothingEnabled=true;c.drawImage(this.bg,-w*.035+dx*.12,-h*.035+dy*.12,w*1.07,h*1.07);c.fillStyle=WATER_INK.glass;c.fillRect(x,y,vw,vh);
    const pitch=Math.max(4.1,gr*1.89),line=pitch*1.22,ramp=ASCII_RAMPS[this.mode],data=raw.data;
    c.font='600 '+(pitch*1.37).toFixed(2)+'px Menlo,Consolas,monospace';c.textAlign='center';c.textBaseline='middle';
    const minX=Math.max(0,Math.floor(x/pitch)),maxX=Math.min(Math.ceil(w/pitch),Math.ceil((x+vw)/pitch));
    const minY=Math.max(0,Math.floor(y/line)),maxY=Math.min(Math.ceil(h/line),Math.ceil((y+vh)/line));
    for(let row=minY;row<maxY;row++)for(let col=minX;col<maxX;col++){
      const xx=(col+.5)*pitch,yy=(row+.5)*line,ix=Math.min(iw-1,Math.floor(xx*sx)),iy=Math.min(ih-1,Math.floor(yy*sy)),i=(iy*iw+ix)*4;
      const a=data[i+3]/255;if(a<.1){
        if((col*13+row*17)%7===0){c.fillStyle=WATER_INK.grid;c.fillRect(xx,yy,.8,1);}
        continue;
      }
      const lum=(.30*data[i]+.55*data[i+1]+.15*data[i+2])/255;
      let glyph=ramp[Math.min(ramp.length-1,Math.floor((.11+.88*lum)*ramp.length))];
      if(this.mode==='etch'){const horiz=data[Math.min(data.length-3,i+5)]-data[i+1],vert=data[Math.min(data.length-3,i+iw*4+1)]-data[i+1];if(Math.abs(horiz)+Math.abs(vert)>28)glyph=Math.abs(horiz)>Math.abs(vert)*2?'|':horiz*vert>0?'\\':'/';}
      const color=this.mode==='screen'?[144+lum*105,171+lum*79,160+lum*76]:this.mode==='etch'?[149+95*lum,126+93*lum,88+88*lum]:[data[i]*1.12+12,data[i+1]*1.10+12,data[i+2]*1.07+12];
      c.fillStyle='rgba('+color.map(v=>Math.min(255,v|0)).join(',')+','+Math.min(1,.23+.8*a).toFixed(2)+')';c.fillText(glyph,xx,yy);
    }
    c.restore();
    if(this.pulse>0){c.strokeStyle='rgba(173,208,186,'+(this.pulse*.32)+')';c.lineWidth=1;c.beginPath();c.ellipse(this.pulseX*w,this.pulseY*h,2+(1-this.pulse)*Math.min(w,h)*.23,2+(1-this.pulse)*Math.min(w,h)*.10,-.13,0,TAU);c.stroke();}
  }
  /** 换鱼或触碰时，一束偏黄绿色的侧光穿过水域，迅速退回暗场。 */
  private refract(c:CanvasRenderingContext2D,dx:number,dy:number):void{
    if(this.sweep<=0||this.paused||this.reduced.matches)return;
    const t=1-this.sweep,fade=Math.sin(t*Math.PI)**1.4,w=this.w,h=this.h;
    const x=w*.94+dx*.2,y=h*.80+dy*.2,angle=-2.82+t*.66,radius=Math.hypot(w,h);
    c.save();c.translate(x,y);c.rotate(angle);
    const light=c.createLinearGradient(0,0,radius,0);light.addColorStop(0,'rgba(230,231,176,.15)');light.addColorStop(.48,'rgba(184,210,139,.088)');light.addColorStop(1,'rgba(146,196,150,0)');
    c.fillStyle=light;
    for(let i=1;i<=4;i++){const opening=.022+i*.012;c.globalAlpha=fade*.38;c.beginPath();c.moveTo(0,0);c.lineTo(radius,-radius*opening);c.lineTo(radius,radius*opening);c.closePath();c.fill();}
    c.restore();
  }
  /** 悬粒依深度产生不同视差，资源点的粒子密度随觅食而改变。 */
  private particles(c:CanvasRenderingContext2D,dx:number,dy:number):void{
    for(let j=0;j<112;j++){
      const layer=(j%7+1)/8,x=((j*.618034+Math.sin(this.now*.05+j)*.003)%1*this.w+dx*layer+this.w)%this.w,y=((j*.41421+.001*this.now*layer)%1)*this.h+dy*layer;
      c.fillStyle='rgba(158,191,170,'+(.07+.22*layer)+')';c.fillRect(Math.round(x),Math.round(y),layer*1.35+.3,layer+.4);
    }
    for(const patch of this.ecology.patches){if(patch.source!=='plankton')continue;
      for(let j=0;j<Math.floor(patch.amount*16);j++){const a=j*2.4+this.now*.09,r=(j%9+1)*2.6;
        c.fillStyle=j%5?'rgba(153,185,153,.30)':'rgba(216,194,126,.55)';c.fillRect(patch.x*this.w+Math.cos(a)*r+dx*.38,patch.y*this.h+Math.sin(a)*r*.66+dy*.38,1.7,.9);}
    }
  }
}
