/** 归档条目保存独立轮廓、检索别名和用于阅读图版的观察提示。 */
export interface Specimen {
  id:string; name:string; english:string; latin:string; aliases:string; habitat:'海水'|'淡水';
  note:string; colors:readonly [string,string,string]; draw:(pen:Pen)=>void;
}
type Paint=string|CanvasGradient;

/** 在统一的 160 × 94 画幅中绘制鳍、眼睛和体表纹样。 */
export class Pen {
  constructor(readonly ctx:CanvasRenderingContext2D, readonly colors:readonly [string,string,string]) {}
  /** 鱼背较亮，腹面较暗，使字符密度体现体积。 */
  tone(top=18,bottom=78):CanvasGradient{
    const g=this.ctx.createLinearGradient(0,top,6,bottom);
    g.addColorStop(0,this.colors[1]); g.addColorStop(.38,this.colors[0]); g.addColorStop(1,this.colors[2]); return g;
  }
  /** 绘制带有窄轮廓的器官。 */
  shape(path:string,fill:Paint=this.tone(),edge=this.colors[2],width=1.05):void{
    const p=new Path2D(path);const c=this.ctx;c.fillStyle=fill;c.fill(p);
    if(width>0){c.strokeStyle=edge;c.lineWidth=width;c.stroke(p);}
  }
  /** 绘制条带、鳍条、侧线或细须。 */
  line(path:string,color=this.colors[1],width=1):void{
    const c=this.ctx;c.strokeStyle=color;c.lineWidth=width;c.stroke(new Path2D(path));
  }
  /** 用演色环和高光在侧面建立眼的位置。 */
  eye(x:number,y:number,r=3):void{
    this.dot(x,y,r+1,this.colors[2]);this.dot(x,y,r,'#f0ddb1');this.dot(x+.15,y,r*.68,'#162823');this.dot(x+.65,y-.7,r*.25,'#f8f5d5');
  }
  /** 给鳞片和眼睛绘制圆点。 */
  dot(x:number,y:number,r:number,color:string):void{
    const c=this.ctx;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();
  }
  /** 将花纹限制在鱼体轮廓中。 */
  skin(path:string,mark?:(p:Pen)=>void):void{
    this.shape(path);const c=this.ctx;c.save();c.clip(new Path2D(path));mark?.(this);c.restore();
  }
  /** 绘制从同一根部张开的鳍条。 */
  rays(x:number,y:number,ends:readonly (readonly [number,number])[],color=this.colors[1],width=.8):void{
    for(const [tx,ty] of ends)this.line('M'+x+' '+y+' Q'+((x+tx)/2)+' '+((y+ty)/2-1.5)+' '+tx+' '+ty,color,width);
  }
}

const ROUND_BODY='M37 43 C51 41 60 29 82 28 C101 25 117 30 129 37 Q134 41 142 44 L145 48 L140 50 Q141 54 134 56 C117 69 87 74 66 65 Q50 56 38 55 Z';
const FAN_TAIL='M42 44 C32 45 22 31 14 32 Q8 43 12 58 Q15 67 21 63 Q32 55 42 55 Z';
/** 小丑鱼身上的三道白带用独立曲线包覆在体表。 */
function clown(p:Pen):void{
  p.shape(FAN_TAIL);p.rays(39,50,[[15,34],[12,41],[13,49],[15,57],[19,62]]);
  p.shape('M48 43 Q44 34 50 30 Q57 27 63 29 Q68 22 76 23 Q81 18 86 20 Q94 17 104 24 L114 32 Z');
  p.rays(76,35,[[54,31],[67,26],[80,23],[89,21],[100,25]]);
  p.shape('M54 56 Q50 67 60 72 Q72 77 82 65 M93 63 Q98 74 104 74 Q110 74 108 61');
  p.skin(ROUND_BODY,()=>{
    for(const [path,width] of [['M42 37 Q48 49 42 58',5],['M78 22 Q75 33 68 39 Q60 45 67 49 Q72 52 66 69',9],['M110 25 Q100 44 113 68',9]] as const){
      p.line(path,'#563a30',width+3.8);p.line(path,'#eee6c9',width);
    }
  });
  p.shape('M103 49 Q96 47 85 52 Q81 56 89 61 Q96 64 102 56 Z','#d7814e','#ad603e',.8);
  p.rays(102,50,[[87,54],[88,57],[93,60]],'#efac68');p.eye(127,42,3.2);p.line('M135 51 Q140 52 144 48','#5a382c',1);
}
/** 海马以马头、骨环和向内盘卷的尾部构成直立剪影。 */
function horse(p:Pen):void{
  p.shape('M75 43 Q60 34 57 37 Q57 45 70 53 Z');p.rays(72,48,[[59,38],[59,41],[62,45]]);
  p.skin('M69 22 L69 16 65 11 69 12 68 6 74 10 76 5 79 12 Q86 13 89 17 L96 23 110 28 109 33 94 30 Q89 33 83 28 Q80 32 84 36 C100 43 99 55 90 63 Q81 70 79 75 C75 87 87 90 94 84 Q100 79 96 74 Q92 70 89 74 Q88 77 92 77 Q88 81 85 76 Q84 69 92 68 Q100 68 101 75 C104 91 85 97 75 86 Q69 80 72 68 Q73 61 76 55 Q77 51 71 45 L67 43 69 39 65 36 67 32 65 30 68 27 Z',()=>{
    for(let i=0;i<8;i++)p.line('M66 '+(31+i*5)+' Q81 '+(39+i*4.2)+' 98 '+(38+i*3.9),'#dfb576',1.25);
    p.line('M75 18 Q73 34 81 40 Q92 48 84 61 Q77 72 76 79','#825431',1.4);
  });p.eye(84,21,2.6);p.line('M95 26 L109 30','#efd092',1);
}
/** 从背面表现蝠鲼的翼状胸鳍、头鳍和细长尾部。 */
function manta(p:Pen):void{
  p.line('M80 56 C84 72 80 81 87 92',p.colors[0],1.65);
  p.skin('M74 29 Q69 24 69 17 Q67 14 66 18 Q64 27 66 33 C48 30 27 15 7 13 Q14 21 27 30 Q36 38 43 49 Q52 59 64 60 Q73 63 79 69 Q85 63 93 60 Q107 59 117 47 Q132 26 153 13 Q131 17 109 29 Q99 32 93 32 Q96 23 94 17 Q92 13 91 19 Q89 26 85 29 Z',()=>{
    p.line('M68 35 Q48 35 29 26 M92 35 Q109 34 134 23','#96cec1',2);
    p.line('M66 39 Q73 42 78 55 M94 39 Q87 42 83 55','#cee0cb',3.8);
    p.line('M18 20 Q55 52 71 55 M143 20 Q111 49 90 55','#47857c',1);
  });p.dot(68,31,1.5,'#d8dcb4');p.dot(92,31,1.5,'#d8dcb4');
}
/** 以有褶皱的半月形尾鳍绘制长鳍斗鱼。 */
function betta(p:Pen):void{
  p.shape('M65 43 C51 29 40 13 24 11 Q25 16 20 14 Q21 19 15 18 Q15 23 11 24 Q13 28 7 29 Q10 34 6 35 Q9 40 5 43 Q10 47 6 50 Q12 54 9 57 Q16 60 14 64 Q20 64 20 69 Q28 69 28 74 Q38 71 37 78 C52 72 54 57 67 54 Z',p.tone(16,75));
  for(let i=0;i<15;i++){const a=(102+i*10.2)*Math.PI/180;p.line('M63 49 Q40 '+(49+i-8)+' '+(43+32*Math.sin(a))+' '+(44-30*Math.cos(a)),i%2?'#52a8b0':'#c0e5c6',.85);}
  p.shape('M55 43 Q51 28 32 19 Q51 18 66 24 Q68 19 74 22 Q89 21 103 37 Z');
  p.shape('M60 51 Q51 68 37 78 Q52 74 57 78 Q62 73 66 76 Q79 73 95 58 L107 53 Z');p.rays(91,52,[[48,74],[56,73],[65,72],[74,68]],'#baa0bb');
  p.skin('M57 44 C76 39 81 32 101 32 Q121 31 132 39 L143 43 140 47 Q132 48 125 52 Q106 61 89 55 Q71 49 60 52 Z',()=>{p.line('M68 45 Q96 36 120 39','#9ed7ca',1.3);});
  p.shape('M115 50 Q107 65 94 72 Q103 57 102 52 Z','#c48191');p.eye(130,40,2.5);
}
/** 单独布置狮子鱼的扇形胸鳍和长背棘。 */
function lion(p:Pen):void{
  p.shape(FAN_TAIL);
  for(let i=0;i<12;i++){const x=42+i*6.1,y=13-Math.sin(i*.45)*7; p.shape('M'+x+' 40 Q'+(x-3)+' '+(y+4)+' '+(x-8)+' '+y+' Q'+(x+2)+' '+(y+7)+' '+(x+5)+' 40 Z',i%2?'#d68c64':'#f2cc9d');}
  p.skin(ROUND_BODY,()=>{for(let i=0;i<12;i++){const x=43+i*8;p.line('M'+x+' 24 Q'+(x-7)+' 46 '+(x+6)+' 69','#663e3b',4.4);p.line('M'+(x+3)+' 25 Q'+(x-4)+' 45 '+(x+9)+' 69','#e9ceb0',1.6);}});
  p.shape('M109 47 C90 50 76 63 54 77 L60 77 58 81 66 79 65 84 74 81 74 86 82 81 83 85 93 77 97 77 Q108 65 111 51 Z','#b16b51');
  for(let i=0;i<8;i++)p.line('M109 49 Q96 64 '+(54+i*5.7)+' '+(77+7*Math.sin(i*.55)),'#e8c9a2',1.2);
  p.eye(126,40,3);p.line('M128 35 L132 28 M133 53 Q140 59 137 65','#d5a17c',2);
}
/** 圆鼓的河豚用短刺和斑点取代普通纺锤形轮廓。 */
function puffer(p:Pen):void{
  p.shape('M57 46 Q40 43 32 35 Q27 45 32 58 Q44 52 57 55 Z');
  p.shape('M82 27 Q78 16 85 12 Q94 15 97 30 M79 72 Q78 81 86 81 L92 68');
  for(let i=0;i<32;i++){const a=i*Math.PI*2/32;const x=91+39*Math.cos(a),y=48+29*Math.sin(a);p.line('M'+x+' '+y+' l'+(5*Math.cos(a))+' '+(5*Math.sin(a)),p.colors[1],1.2);}
  p.skin('M49 47 C49 28 68 16 92 16 C111 16 127 29 132 38 L138 42 135 46 139 49 132 53 C126 72 106 80 86 78 Q57 75 50 57 Z',()=>{
    for(let row=0;row<4;row++)for(let col=0;col<9;col++)p.dot(53+col*8+(row%2)*4,23+row*8+Math.sin(col)*1.4,1.3+(col%3)*.3,'#66603d');
  });p.shape('M109 48 Q96 51 93 63 Q107 62 113 53 Z','#ebbc77');p.eye(122,39,3.6);
}
/** 鲨鱼的体轴向前伸展，鲸鲨另以点列、纵脊和宽头辨认。 */
function whale(p:Pen):void{
  p.shape('M38 44 Q28 34 15 16 Q15 30 23 45 L8 65 Q18 63 34 53 L45 53 Z');
  p.shape('M56 41 Q64 30 70 19 Q74 28 77 39 M91 53 Q88 64 78 75 Q95 70 108 56 M42 43 L44 36 50 42');
  p.skin('M29 44 Q54 43 72 37 C89 31 111 31 128 35 Q144 37 151 43 Q155 49 148 52 Q133 59 114 59 Q89 59 73 53 Q50 48 31 53 Z',()=>{
    for(let i=0;i<17;i++)for(let j=0;j<3;j++)p.dot(38+6.5*i+j%2*2.5,38+j*6+2*Math.cos(i*.43),.9+(i%3)*.16,'#e8dfb8');
    p.line('M43 48 Q90 41 119 42','#95b4a4',.9);
  });p.eye(141,43,1.5);p.line('M145 50 Q151 49 152 46','#1f494f',1.2);
}
/** 背鳍如帆，长吻同鱼体轴线相接。 */
function sail(p:Pen):void{
  p.shape('M34 48 Q25 39 12 24 Q14 36 23 47 L8 69 Q18 65 32 54 L42 52 Z');
  p.shape('M35 45 Q45 33 49 20 L53 25 Q59 15 64 12 L66 18 73 11 76 16 83 10 87 14 92 9 98 15 104 14 Q100 25 104 38 L93 43 Z',p.tone(7,48));
  for(let i=0;i<10;i++)p.line('M'+(38+i*5.8)+' 44 Q'+(46+i*5.6)+' 28 '+(49+i*5.6)+' '+(21-8*Math.sin(i*.28)),i%2?'#70bcc9':'#b5d9cb',1);
  p.skin('M30 47 Q73 43 95 36 Q110 34 120 40 L129 41 157 35 131 45 128 49 Q110 58 91 55 Q61 49 33 53 Z',()=>{for(let i=0;i<8;i++)p.line('M'+(59+i*5.6)+' 37 l-3 15','#5687a1',1.4);});
  p.shape('M104 50 Q89 62 74 65 Q89 54 92 51 Z');p.eye(119,42,2.2);
}
/** 锦鲤用独立的大块红斑与吻须区分。 */
function koi(p:Pen):void{
  p.shape('M43 45 Q25 39 12 28 Q13 42 24 49 Q18 56 11 67 Q31 62 43 54 Z');
  p.shape('M53 40 Q73 33 81 23 Q89 26 93 34 L105 37 Z','#e3caa0');
  p.skin('M33 45 Q55 43 71 35 C92 27 116 30 130 39 Q136 44 145 46 L146 51 Q136 52 128 59 C104 68 83 63 67 57 Q45 50 34 53 Z',()=>{
    for(const [x,y,r] of [[47,45,6],[73,35,9],[70,44,6],[87,55,7],[98,47,9],[106,42,6],[127,38,8]])p.dot(x,y,r,'#c16d50');
    p.line('M49 48 Q81 43 107 46','#bba47f',.8);
  });p.shape('M114 52 Q105 63 91 67 Q94 59 102 53 Z','#eed7ac');p.eye(133,43,2.5);
  p.line('M143 49 Q151 51 151 55 M142 50 Q145 56 148 57','#d9cbaa',1);
}
/** 蓝吊的黑色调色板状纹路贯穿蓝色身体，尾鳍独立着黄。 */
function tang(p:Pen):void{
  p.shape(FAN_TAIL,'#e5c476');p.shape('M44 46 Q55 23 84 21 Q104 17 120 35 L129 40 Z');p.shape('M44 53 Q55 72 82 74 Q104 74 117 62 Z');
  p.skin(ROUND_BODY,()=>{p.line('M36 49 Q54 43 68 40 Q84 32 103 39 Q111 45 102 49 Q88 56 75 48 Q59 41 43 52','#253e59',6);p.line('M42 48 Q47 47 56 47','#e5c46f',3);});
  p.eye(127,41,3);p.shape('M108 49 Q103 55 92 58 Q96 51 105 48 Z','#89c6b8');
}
/** 铁饼形鱼体叠加竖纹、细波纹和环形鳍缘。 */
function discus(p:Pen):void{
  p.shape('M55 43 Q37 36 29 34 Q24 47 30 61 L54 55 Z');
  p.shape('M47 43 C51 22 73 9 96 11 Q111 11 119 28 L122 43 M45 53 Q56 77 79 84 Q104 86 119 66 L123 58');
  p.skin('M45 47 C48 26 69 15 91 16 Q115 16 128 36 L135 43 133 48 135 52 128 55 C123 68 106 81 86 80 Q56 78 45 55 Z',()=>{
    for(let i=0;i<8;i++)p.line('M'+(52+i*9)+' 14 Q'+(47+i*9)+' 47 '+(53+i*9)+' 80','#795e51',2.8);
    for(let i=0;i<11;i++)p.line('M43 '+(19+i*5.8)+' Q61 '+(13+i*6)+' 70 '+(19+i*5.8)+' T95 '+(20+i*5.5)+' T125 '+(21+i*5.4),'#86bfb3',1.25);
  });p.eye(122,41,3.4);
}
/** 灯鱼的两条发光色带分别停在眼后和腹面中点。 */
function neon(p:Pen):void{
  p.shape('M44 48 Q29 43 14 29 Q15 40 22 49 Q16 55 14 65 Q26 62 43 54 Z',p.tone(31,67));
  p.shape('M70 41 Q74 31 78 26 Q89 32 93 40 M58 54 Q66 64 73 67 L84 56 M44 46 L47 41 51 45');
  p.skin('M36 48 Q56 46 75 40 C95 34 113 34 128 39 Q136 43 144 47 L139 51 Q125 54 113 59 Q88 62 66 55 Q49 51 37 54 Z',()=>{
    p.line('M31 52 Q60 47 89 45 T132 44','#8af4e3',3.5);p.line('M37 53 Q62 52 91 54','#e4776c',5.2);
  });p.eye(132,43,2.3);
}
/** 神仙鱼采用拉长的背鳍、臀鳍与两根腹鳍丝。 */
function angel(p:Pen):void{
  p.shape('M56 42 Q37 37 24 28 Q24 44 28 50 L23 67 Q41 62 58 54 Z');
  p.shape('M54 43 Q74 27 72 4 Q86 13 99 28 L111 36 Z');p.shape('M52 53 Q73 69 72 90 Q87 83 100 62 L116 54 Z');
  p.skin('M49 47 Q68 37 78 28 Q96 22 111 34 L132 44 139 47 134 52 Q119 55 106 65 Q93 73 79 65 Q62 55 50 54 Z',()=>{
    for(const [x,w] of [[62,4],[82,6],[103,5],[124,3]] as const)p.line('M'+x+' 20 Q'+(x-7)+' 49 '+(x+2)+' 75','#495954',w);
  });p.line('M111 56 Q108 73 95 90 M105 58 Q99 78 87 85','#e7d7ad',1.3);p.eye(125,43,2.8);
}
/** 海鳝的头和躯干沿连续的 S 曲线相连。 */
function moray(p:Pen):void{
  p.skin('M8 64 C23 75 42 69 48 57 C57 33 62 29 77 32 C92 35 91 45 108 37 Q124 26 140 25 Q147 24 152 29 L149 32 138 35 148 35 150 37 Q146 43 137 44 Q122 45 114 51 C92 66 83 46 72 46 Q66 46 60 60 C47 84 20 79 8 66 Z',()=>{
    for(let r=0;r<10;r++)for(let i=0;i<24;i++)p.dot(11+i*6+(r%2)*2.7,25+r*5+1.2*Math.sin(i),.55,'#aab16d');
  });p.eye(139,29,2.2);p.line('M129 36 Q141 34 148 32','#36492e',1.1);
}
/** 从腹侧画出宽头、双眼位置和两列胸鳍。 */
function hammer(p:Pen):void{
  p.shape('M26 48 Q17 43 7 33 Q12 45 16 50 L7 60 Q15 57 26 54 Z');
  p.shape('M78 42 Q75 29 56 12 Q72 17 92 33 L101 40 Z M79 55 Q71 67 55 80 Q75 75 94 61 L102 55 Z');
  p.skin('M21 49 Q53 45 73 40 Q98 34 119 39 L125 38 Q124 27 130 18 Q136 15 142 18 Q136 28 139 40 Q144 47 139 54 Q137 65 143 75 Q137 79 131 75 Q125 68 125 57 L118 56 Q95 62 74 55 Q50 51 22 54 Z',()=>{
    p.line('M26 51 Q77 46 124 48','#b9cbc2',2);for(let i=0;i<4;i++)p.line('M'+(112-i*2.3)+' 40 l-1 4 M'+(112-i*2.3)+' 53 l1 4','#798d87',1);
  });p.dot(139,18,1.5,'#e7cf99');p.dot(140,75,1.5,'#e7cf99');
}
/** 金鱼用圆短的躯干与分叉的长双尾表现琉金类观赏形态。 */
function goldfish(p:Pen):void{
  p.shape('M65 45 Q48 34 35 21 Q23 13 13 15 Q24 22 23 29 Q30 39 48 47 Q25 43 10 48 Q19 50 22 57 Q28 66 48 56 Q36 67 32 76 Q48 75 62 55 Z');
  p.rays(60,49,[[17,17],[26,29],[33,36],[16,49],[28,58],[36,71]]);
  p.shape('M64 42 Q73 29 75 17 Q79 11 83 14 Q91 22 104 32 Z');p.shape('M84 59 Q82 70 71 76 Q89 76 101 64 Z');
  p.skin('M54 47 Q62 41 69 32 C83 17 107 24 119 32 Q128 36 134 45 L141 48 136 51 Q134 61 116 66 Q91 76 71 62 Q61 54 55 53 Z',()=>{
    for(let j=0;j<3;j++)for(let i=0;i<6;i++){const x=68+i*7+j%2*3.5,y=34+j*7;p.line('M'+x+' '+y+' q4 4 8 0','#efbb7e',.9);}
  });p.shape('M114 52 Q103 63 94 65 Q95 58 102 51 Z');p.eye(126,41,3.3);
}
export const SPECIMENS:readonly Specimen[]=[
  {id:'clownfish',name:'眼斑双锯鱼',english:'Ocellaris clownfish',latin:'Amphiprion ocellaris',aliases:'小丑鱼 公子小丑 尼莫 Nemo clown anemonefish',habitat:'海水',note:'从尾柄向头部数，三道浅色横带穿过橘色鱼身。中间一带在侧腹处向前鼓出。',colors:['#df8b4d','#ffd493','#9a583e'],draw:clown},
  {id:'seahorse',name:'线纹海马',english:'Lined seahorse',latin:'Hippocampus erectus',aliases:'海马 海馬 竖海马 海马属',habitat:'海水',note:'从管状长吻沿颈部向下看，骨环一节节收窄，尾端卷成一个小圈。',colors:['#d3ad72','#f6dca0','#91633e'],draw:horse},
  {id:'manta',name:'双吻前口蝠鲼',english:'Giant oceanic manta ray',latin:'Mobula birostris',aliases:'蝠鲼 蝠鱝 魔鬼鱼 鳐鱼 manta ray 鬼蝠魟',habitat:'海水',note:'俯看时，两侧胸鳍展开成翼。头前的一对头鳍与身后细长的尾部标出了前后方向。',colors:['#72aca2','#d4dfc4','#335e5a'],draw:manta},
  {id:'betta',name:'暹罗斗鱼',english:'Siamese fighting fish',latin:'Betta splendens',aliases:'斗鱼 鬥魚 泰国斗鱼 半月斗鱼 betta',habitat:'淡水',note:'这是一条长鳍型的斗鱼。眼后的躯干很短，展开的尾鳍占据了近半幅图版。',colors:['#80bab9','#e1bbcd','#645777'],draw:betta},
  {id:'lionfish',name:'翅蓑鲉',english:'Red lionfish',latin:'Pterois volitans',aliases:'狮子鱼 獅子魚 蓑鲉 狮子鲉 火鱼 firefish',habitat:'海水',note:'细长的背棘列在鱼背上。顺着胸鳍向外看，鳍条像扇骨般从同一点散开。',colors:['#c78966','#f1d4ad','#714b45'],draw:lion},
  {id:'puffer',name:'密斑刺鲀',english:'Spot-fin porcupinefish',latin:'Diodon hystrix',aliases:'河豚 河鲀 刺豚 刺鲀 河魨 puffer pufferfish porcupine fish',habitat:'海水',note:'图中画的是鼓起时的轮廓。短刺从圆形鱼身向外放射，斑点一直延伸到眼睛附近。',colors:['#d3bd82','#f4dea1','#817247'],draw:puffer},
  {id:'whale-shark',name:'鲸鲨',english:'Whale shark',latin:'Rhincodon typus',aliases:'鯨鯊 鲨鱼 shark',habitat:'海水',note:'宽而钝的头端几乎和躯干一样厚。沿背部看，浅色斑点在纵向脊线间排成行。',colors:['#7ea3a6','#cfddd2','#49666a'],draw:whale},
  {id:'sailfish',name:'平鳍旗鱼',english:'Indo-Pacific sailfish',latin:'Istiophorus platypterus',aliases:'旗鱼 芭蕉旗鱼 旗魚 sail fish',habitat:'海水',note:'鱼背上方展开的高鳍像一幅帆。视线沿背鳍前缘向右下移动，会遇到细长的矛状上颌。',colors:['#72a4b9','#cbdcde','#425f7c'],draw:sail},
  {id:'koi',name:'锦鲤',english:'Koi carp',latin:'Cyprinus carpio',aliases:'锦鲤鱼 紅白 錦鯉 鲤鱼 koi 鲤',habitat:'淡水',note:'图中选取红白观赏型。大块红斑跨过浅色鱼身，吻端下方可以看到细长的口须。',colors:['#e1ceab','#f1e9c9','#aa987f'],draw:koi},
  {id:'blue-tang',name:'拟刺尾鲷',english:'Palette surgeonfish',latin:'Paracanthurus hepatus',aliases:'蓝吊 蓝唐王鱼 多莉 多利 dory blue tang regal tang',habitat:'海水',note:'蓝色侧身上的深色纹路在背部围成一圈，向尾柄收窄，接上一面黄色尾鳍。',colors:['#748fcb','#9eccdd','#46517b'],draw:tang},
  {id:'discus',name:'七彩神仙鱼',english:'Heckel discus',latin:'Symphysodon discus',aliases:'七彩 碟鱼 盘丽鱼 鐵餅 discus fish 黑格尔七彩',habitat:'淡水',note:'沿着鳍缘描一圈，侧身接近圆盘。竖带与浅色细纹交叉，眼睛靠近盘面的前缘。',colors:['#c19a70','#e5c796','#83634e'],draw:discus},
  {id:'neon',name:'红绿灯鱼',english:'Neon tetra',latin:'Paracheirodon innesi',aliases:'灯鱼 霓虹灯鱼 红綠燈魚 neon tetra 霓虹脂鲤',habitat:'淡水',note:'青蓝色亮线从眼后向尾柄延伸。其下方的红带集中在后半段，与银色前腹接壤。',colors:['#8caaa3','#d7e1ce','#6d8083'],draw:neon},
  {id:'angelfish',name:'淡水神仙鱼',english:'Freshwater angelfish',latin:'Pterophyllum scalare',aliases:'燕鱼 银神仙鱼 金神仙鱼 天使鱼 神仙魚 angel fish',habitat:'淡水',note:'高背鳍与臀鳍把侧面轮廓拉成菱形。再看腹部，两根细长的腹鳍丝拖向身后。',colors:['#c4bb97','#ece2bf','#73827b'],draw:angel},
  {id:'moray',name:'绿裸胸鳝',english:'Green moray eel',latin:'Gymnothorax funebris',aliases:'海鳝 裸胸鳝 绿海鳝 鳗鱼 moray eel',habitat:'海水',note:'从吻部向后追踪，长而连续的躯干弯出 S 形。微张的两颌让头端与尖细的尾端容易区分。',colors:['#b8be78','#e0d99d','#78844d'],draw:moray},
  {id:'hammerhead',name:'无沟双髻鲨',english:'Great hammerhead',latin:'Sphyrna mokarran',aliases:'锤头鲨 双髻鲨 榔头鲨 hammerhead shark 鲨鱼',habitat:'海水',note:'这是从上方观察的轮廓。头部向左右横展，眼位于宽头两端，后方的一对胸鳍斜向尾部。',colors:['#9aaea7','#daddc4','#627e79'],draw:hammer},
  {id:'goldfish',name:'金鱼',english:'Goldfish',latin:'Carassius auratus',aliases:'金魚 琉金 琉金金鱼 gold fish',habitat:'淡水',note:'图中为琉金型金鱼。短圆的身体在头后隆起，宽大的双尾分叶向外舒展。',colors:['#d99757','#f3ce8c','#935c3f'],draw:goldfish}
];
