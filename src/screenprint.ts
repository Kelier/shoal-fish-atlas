import {orderedThreshold} from './material-ink';

const SEA_INKS=[
  [9,17,20],[14,37,43],[21,64,71],[43,91,94],[76,123,120],
  [116,153,139],[162,181,153],[201,207,173],[239,235,204]
] as const;
const WARM_INKS=[
  [13,17,19],[35,38,37],[64,59,48],[98,83,59],[137,110,72],
  [167,140,93],[192,171,121],[215,198,156],[242,231,198]
] as const;

/** 从完整图像一次取样，按亮度和固定网格选择油墨色，透明区域沿用原始轮廓。 */
export function printPlate(target:HTMLCanvasElement,source:HTMLImageElement|HTMLCanvasElement,width:number,height:number):void{
  target.width=Math.max(1,Math.round(width));target.height=Math.max(1,Math.round(height));
  const c=target.getContext('2d',{willReadFrequently:true})!;
  c.imageSmoothingQuality='high';c.drawImage(source,0,0,target.width,target.height);
  const pixels=c.getImageData(0,0,target.width,target.height),data=pixels.data;
  for(let y=0;y<target.height;y++)for(let x=0;x<target.width;x++){
    const i=(y*target.width+x)*4;
    if(!data[i+3])continue;
    const r=data[i],g=data[i+1],b=data[i+2],light=(r*.25+g*.58+b*.17)/255;
    const level=Math.min(8,Math.floor(Math.sqrt(light)*8.2-.14+orderedThreshold(x,y)));
    const inks=r>g*1.07&&r>b*1.1?WARM_INKS:SEA_INKS;
    const ink=inks[Math.max(0,level)];
    data[i]=ink[0];data[i+1]=ink[1];data[i+2]=ink[2];
  }
  c.putImageData(pixels,0,0);
}

/** 为同一个照片框提供套色图版和完整原图。图像解码或方向变化后重新取样。 */
export function connectPlate(figure:HTMLElement):void{
  const img=figure.querySelector<HTMLImageElement>('.plate-media img')!;
  const canvas=figure.querySelector<HTMLCanvasElement>('.plate-media canvas')!;
  const toggle=figure.querySelector<HTMLButtonElement>('.plate-toggle')!;
  let lastSource='',previousWidth=0,original=false;
  /** 两种状态只呈现一层图像，保留同一组署名、焦点和图框尺寸。 */
  function show():void{
    figure.classList.toggle('inked',!original&&Boolean(lastSource));
    toggle.textContent=original?'看抖色图':'看原图';
    toggle.setAttribute('aria-pressed',String(original));
    toggle.hidden=!lastSource;
  }
  /** 根据可见的尺寸和取样粒度更新图版，同一张图的重复布局复用像素。 */
  function draw():void{
    const source=img.getAttribute('src')??'';
    if(source!==lastSource){original=false;lastSource='';previousWidth=0;show();}
    if(!source||!img.complete||!img.naturalWidth||!img.clientWidth)return;
    const ratio=img.naturalWidth/img.naturalHeight;
    const view=Math.min(img.clientWidth,img.clientHeight*ratio);
    const grain=Number(document.querySelector<HTMLInputElement>('#grain')!.value);
    const width=Math.min(img.naturalWidth,Math.max(1,Math.round(view/(.75+grain*.35))));
    if(source===lastSource&&width===previousWidth)return;
    printPlate(canvas,img,width,width/ratio);lastSource=source;previousWidth=width;show();
  }
  toggle.addEventListener('click',()=>{original=!original;show();});
  img.addEventListener('load',draw);
  new ResizeObserver(draw).observe(img);
  new MutationObserver(draw).observe(img,{attributes:true,attributeFilter:['src']});
  document.querySelector('#grain')!.addEventListener('input',draw);
  show();draw();
}

/** 将原始控件笔画取样为固定像素，保留原按钮的名称、焦点和触控区域。 */
function printIcon(svg:SVGSVGElement):void{
  const view=svg.viewBox.baseVal;
  if(!view.width||!view.height)return;
  const height=svg.closest('.wordmark')?18:16,width=Math.round(height*view.width/view.height);
  const stamp=document.createElement('canvas');stamp.width=width;stamp.height=height;
  const c=stamp.getContext('2d',{willReadFrequently:true})!;
  c.scale(width/view.width,height/view.height);
  c.strokeStyle='white';c.fillStyle='white';c.lineWidth=2.25;c.lineJoin='round';c.lineCap='round';
  for(const shape of svg.querySelectorAll('path,circle')){
    if(shape instanceof SVGPathElement)c.stroke(new Path2D(shape.getAttribute('d')??''));
    else if(shape instanceof SVGCircleElement){
      c.beginPath();c.arc(shape.cx.baseVal.value,shape.cy.baseVal.value,shape.r.baseVal.value,0,2*Math.PI);
      if(shape.closest('.dot-ink'))c.fill();else c.stroke();
    }
  }
  const image=c.getImageData(0,0,width,height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4+3,a=image.data[i]/255;
    image.data[i]=a>.84?255:a>.20+orderedThreshold(x,y)*.45?220:0;
  }
  c.putImageData(image,0,0);
  // 高分屏和非整数缩放也保有明确的像素边缘。
  const mask=document.createElement('canvas');mask.width=width*6;mask.height=height*6;
  const ink=mask.getContext('2d')!;ink.imageSmoothingEnabled=false;ink.drawImage(stamp,0,0,mask.width,mask.height);
  let icon=svg.nextElementSibling as HTMLElement|null;
  if(!icon?.classList.contains('print-icon')){
    icon=document.createElement('span');icon.className='print-icon';icon.setAttribute('aria-hidden','true');svg.after(icon);
  }
  icon.style.setProperty('--mark','url("'+mask.toDataURL()+'")');
  svg.classList.add('ink-source');
}
/** 从与图版相同的有序矩阵生成字面、纸面和控件的固定纹理。 */
export function connectPrint():void{
  const tile=document.createElement('canvas');tile.width=tile.height=4;
  const c=tile.getContext('2d')!;
  for(const [name,low,mid] of [['--ink-mask',.35,.65],['--small-ink-mask',.67,.85]] as const){
    c.clearRect(0,0,4,4);
    for(let y=0;y<4;y++)for(let x=0;x<4;x++){
      const t=orderedThreshold(x,y);
      c.fillStyle='rgba(0,0,0,'+(t<.25?low:t<.5?mid:1)+')';c.fillRect(x,y,1,1);
    }
    document.documentElement.style.setProperty(name,'url("'+tile.toDataURL()+'")');
  }
  document.querySelectorAll<SVGSVGElement>('.hud svg,.entry-top svg').forEach(printIcon);
  const motion=document.querySelector<SVGSVGElement>('#motionToggle svg')!;
  new MutationObserver(()=>printIcon(motion)).observe(motion,{subtree:true,attributes:true,attributeFilter:['d']});
  document.querySelectorAll<HTMLElement>('#photoPlate,#recordFigure').forEach(connectPlate);
}
