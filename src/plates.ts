import {Pen,type Specimen} from './specimens';

export interface InkRun {ink:string; text:string}
export interface Plate {width:number; height:number; rows:InkRun[][]; text:string}
const ORIGINALS=new Map<string,HTMLCanvasElement>();
const PLATES=new Map<string,Plate>();
const RAMP=".,:;~-=+xov*%O#@";

/** 缓存同一张高清母版，供图鉴采样与水域中的鱼体共用。 */
export function originalOf(fish:Specimen):HTMLCanvasElement{
  const saved=ORIGINALS.get(fish.id);if(saved)return saved;
  const canvas=document.createElement('canvas');canvas.width=640;canvas.height=376;
  const c=canvas.getContext('2d')!;c.scale(4,4);c.lineJoin='round';c.lineCap='round';
  fish.draw(new Pen(c,fish.colors));
  ORIGINALS.set(fish.id,canvas);return canvas;
}

/** 按字符实际长宽采样；轮廓的斜率决定边缘笔画，明度和有序抖动决定内部字符。 */
export function plateOf(fish:Specimen,width:number):Plate{
  const key=fish.id+'-'+width,found=PLATES.get(key);if(found)return found;
  const height=Math.round(width*94/160*.54);
  const sample=document.createElement('canvas');sample.width=width;sample.height=height;
  const c=sample.getContext('2d',{willReadFrequently:true})!;
  c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.drawImage(originalOf(fish),0,0,width,height);
  const data=c.getImageData(0,0,width,height).data;
  /** 获取相邻采样点的感知亮度，透明背景以零处理。 */
  function light(x:number,y:number):number{
    if(x<0||x>=width||y<0||y>=height)return 0;
    const i=(y*width+x)*4;return (.26*data[i]+.62*data[i+1]+.12*data[i+2])*data[i+3]/65025;
  }
  const rows:InkRun[][]=[];const lines:string[]=[];
  for(let y=0;y<height;y++){
    const runs:InkRun[]=[];let line='';
    for(let x=0;x<width;x++){
      const i=(y*width+x)*4,alpha=data[i+3]/255;let char=' ',ink='';
      if(alpha>.19){
        const l=light(x,y),dx=light(x+1,y)-light(x-1,y),dy=light(x,y+1)-light(x,y-1);
        const noise=(((x*17+y*31+x*y*3)%19)/18-.5)*.11;
        const v=Math.max(0,Math.min(1,(l-.16)*1.19+noise));
        char=RAMP[Math.round(v*(RAMP.length-1))];
        if(alpha<.64&&Math.max(Math.abs(dx),Math.abs(dy))>.18){
          char=Math.abs(dy)>Math.abs(dx)*2?'~':Math.abs(dx)>Math.abs(dy)*2?'|':dx*dy<0?'\\':'/';
        }
        // 保留局部色带，合并量化后的相邻颜色，避免逐字符创建元素。
        const channels=[0,1,2].map(j=>Math.min(255,Math.round((data[i+j]*.88+28)/16)*16));
        ink='rgb('+channels.join(',')+')';
      }
      line+=char;const prev=runs[runs.length-1];
      if(prev&&(char===' '||prev.ink===ink))prev.text+=char;else runs.push({ink,text:char});
    }
    rows.push(runs);lines.push(line.trimEnd());
  }
  while(lines.length&&!lines[0]){lines.shift();rows.shift();}
  while(lines.length&&!lines[lines.length-1]){lines.pop();rows.pop();}
  const result={width,height:rows.length,rows,text:lines.join('\n')};PLATES.set(key,result);return result;
}
