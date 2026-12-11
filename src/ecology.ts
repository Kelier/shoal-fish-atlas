import {SPECIMENS,type Specimen} from './specimens';
type Gait='tail'|'ribbon'|'wings'|'hover'|'fan';
type Habit='shoal'|'graze'|'filter'|'ambush'|'anchor'|'cruise'|'reef';
export type Habitat='river'|'reef'|'blue';
export interface Profile {gait:Gait;habit:Habit;biome:Habitat;pace:number;beat:number;size:number;group:number;note:string}
type Row=readonly [Gait,Habit,Habitat,number,number,number,number,string];
// 速度用屏幕中本鱼体长每秒表示，经过演示压缩；各类动作的相对差异来自鱼种资料。
const ROWS:Record<string,Row>={
  angelfish:['fan','reef','river',.22,1.1,.86,2,'胸鳍轻划，缓行与短暂停驻交替，转向后才重新加速。'],
  neon:['tail','shoal','river',.70,2.9,.39,8,'追随相邻个体的航向，保持间距。附近有扰动时鱼群会散开，再重新聚拢。'],
  seahorse:['hover','anchor','reef',.12,4.6,.66,0,'立起身体，以小幅高频鳍动悬停，在不同停驻点间短距离转移。'],
  manta:['wings','filter','blue',.31,.55,1.28,1,'胸鳍从根部向翼尖起伏，在浮游食物集中的水层转弯，滤食后继续滑翔。'],
  'whale-shark':['tail','filter','blue',.28,.58,1.58,0,'前半身保持稳定，尾柄缓慢摆动；接近浮游食物斑块时放慢并转向。'],
  moray:['ribbon','ambush','reef',.28,1.35,1.0,0,'波动由头后向尾端传递，平时沿掩体巡视，小鱼靠近后短促加速。'],
  lionfish:['fan','ambush','reef',.18,.88,.83,0,'展开胸鳍缓慢接近小鱼，进入近距离后加速扑向猎物，再恢复悬停。'],
  clownfish:['tail','reef','reef',.48,2.3,.59,2,'在栖身点附近小幅折返，偶尔冲向食物；受扰动时向庇护处游回。'],
  betta:['fan','anchor','river',.23,1.1,.78,0,'静水中短距离巡视，转弯时长尾与臀鳍稍晚于躯干展开。'],
  puffer:['hover','graze','reef',.23,2.8,.63,0,'依靠小鳍的连续摆动悬停和微调方向，在近底的觅食点间缓慢移动。'],
  sailfish:['tail','cruise','blue',.60,1.65,1.4,0,'巡游时后半身与叉形尾鳍发力，小鱼靠近时进入一段短冲刺。'],
  koi:['tail','graze','river',.28,1.15,.9,2,'沿近底路径缓游，在觅食处减速低头探查，随后重新汇入水流。'],
  'blue-tang':['fan','reef','reef',.42,1.6,.69,3,'在礁区间短途游动，胸鳍辅助转向；接近栖身处时减速并改变航向。'],
  discus:['fan','anchor','river',.18,1.0,.76,2,'在根系附近保持姿态，利用胸鳍微调位置，转向时圆盘形身体缓缓倾侧。'],
  hammerhead:['tail','cruise','blue',.42,1.03,1.25,0,'以较长的弧线巡游，宽头在转向中扫过水层，摆尾振幅向后增大。'],
  goldfish:['tail','graze','river',.31,1.45,.66,2,'近底觅食时放缓，抬头离开后恢复摆尾，长尾对转弯略有滞后。']
};
export const PROFILES:Record<string,Profile>=Object.fromEntries(Object.entries(ROWS).map(([id,[gait,habit,biome,pace,beat,size,group,note]])=>[id,{gait,habit,biome,pace,beat,size,group,note}]));
interface Waypoint {x:number;y:number}
export interface Swimmer {fish:Specimen;x:number;y:number;vx:number;vy:number;heading:number;face:number;phase:number;depth:number;size:number;seed:number;action:'巡游'|'取食'|'追逐'|'停驻'|'避让';primary:boolean;role:'focal'|'companion'|'prey';energy:number;turnRate:number;thrust:number;aimX:number;aimY:number;bank:number;route:Waypoint[];leg:number;progress:number}
export interface Patch {x:number;y:number;amount:number;source:'plankton'|'shelter'|'bottom'}
export interface WorldBounds {w:number;h:number;lensX:number;lensY:number;lensW:number;lensH:number}
const TAU=Math.PI*2;
/** 将任意相位差约束到最短转向路径。 */
function angular(value:number):number{return Math.atan2(Math.sin(value),Math.cos(value));}
/** 以个体与航段编号生成稳定的水层位置，每轮巡游的弯道都有不同开口。 */
function waypoint(seed:number,leg:number,profile:Profile):Waypoint{
  const side=leg%2===0?1:-1;
  /** 只在进入下一段时取样，确保结果与刷新率无关。 */
  const fraction=(n:number):number=>{const v=Math.sin(seed*19.2+leg*61.71+n*13.14)*43758.54;return v-Math.floor(v);};
  const reach=profile.habit==='anchor'?.14:profile.habit==='cruise'?.32:.23;
  return {x:.5+side*reach*(.68+fraction(1)*.72),y:(profile.habit==='graze'?.54:.365)+fraction(2)*.17};
}
/** 相邻航段共享端点和切线，换段时保持位置和速度连续。 */
function interpolate(a:number,b:number,c:number,d:number,t:number):number{
  return .5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
}
/** 状态都存储在归一化水域中，不随显示器像素或帧率改变。 */
export class Ecology{
  fish:Swimmer[]=[];patches:Patch[]=[];time=0;
  private pulse:{x:number;y:number;t:number}|null=null;
  private focal:Specimen|null=null;
  /** 为不同生境生成种内同伴、觅食点和有限的猎物。 */
  stock(fish:Specimen|null,b:WorldBounds):void{
    this.focal=fish;this.fish=[];this.time=0;this.pulse=null;this.patches=[];
    if(!fish)return;
    const p=PROFILES[fish.id],right=(b.lensX+b.lensW)/b.w;
    const span=Math.min(.79,Math.min(b.lensW*1.22,b.h*.68)*p.size/b.w);
    const homeX=Math.min(1-span*.43,Math.max(.55,right-span*.10));
    this.patches=[{x:.27,y:.45,amount:1,source:'plankton'},{x:.78,y:.33,amount:.85,source:'plankton'},{x:homeX-.1,y:.61,amount:1,source:'shelter'},{x:.33,y:.68,amount:1,source:'bottom'}];
    /** 在前后不同的水层布置个体，同一物种使用相同动作规则。 */
    const add=(kind:Specimen,x:number,y:number,size:number,depth:number,role:Swimmer['role'],seed:number):void=>{
      const profile=PROFILES[kind.id],route=[{x:x-.1,y:y-.035},{x,y},waypoint(seed,0,profile),waypoint(seed,1,profile)];
      this.fish.push({fish:kind,x,y,vx:.018,vy:0,heading:0,face:1,phase:seed*2.1,depth,size,seed,action:'巡游',primary:role==='focal',role,energy:1,turnRate:0,thrust:.65,aimX:x+.12,aimY:y,bank:0,route,leg:1,progress:0});
    };
    add(fish,homeX,.449,1,1,'focal',0);
    for(let i=0;i<p.group;i++){
      const inSchool=p.habit==='shoal',x=inSchool?homeX-.07-(i%3)*.065:(i%2?.78:.29)+.055*Math.cos(i*2.2);
      add(fish,x,inSchool?.39+.11*Math.sin(i*2.4):.34+.23*Math.sin(i*2+.8),inSchool?.65+i%3*.055:.46+i%3*.09,.29+.10*(i%5),'companion',i+1);
    }
    if(['ambush','cruise'].includes(p.habit)){
      const prey=SPECIMENS.find(f=>f.id===(p.biome==='reef'?'blue-tang':'sailfish'))!;
      for(let i=0;i<4;i++)add(prey,.31+i*.055,.39+.06*Math.sin(i*3),.16,.35+i*.07,'prey',8+i);
    }
  }
  /** 扰动对应真实触点。居民鱼规避，后续微粒随水流汇入可利用的食物斑块。 */
  disturb(x:number,y:number):void{
    this.pulse={x,y,t:this.time};const patch=this.patches.find(p=>p.source==='plankton');
    if(patch){patch.x=x;patch.y=y;patch.amount=1;}
  }
  /** 以固定秒为积分单位更新资源消耗、邻鱼避让、轴向速度和游姿相位。 */
  step(dt:number,b:WorldBounds):void{
    if(!this.focal)return;this.time+=dt;
    const aspect=b.w/b.h;
    const snapshot=this.fish.map(f=>({x:f.x,y:f.y,vx:f.vx,vy:f.vy,role:f.role}));
    for(const patch of this.patches)patch.amount=Math.min(1,patch.amount+dt*.065);
    for(let i=0;i<this.fish.length;i++){
      const f=this.fish[i],p=PROFILES[f.fish.id],isPrey=f.role==='prey';
      const unit=Math.min(b.lensW*1.13,b.h*.65)/b.w;
      f.progress+=dt*(.087+p.pace*.096)*(.92+.12*Math.sin(f.seed+f.leg*2.43));
      if(f.progress>=1){f.progress-=1;f.route.shift();f.route.push(waypoint(f.seed,++f.leg,p));}
      const [previous,start,end,next]=f.route;
      let aimX=interpolate(previous.x,start.x,end.x,next.x,f.progress),aimY=interpolate(previous.y,start.y,end.y,next.y,f.progress);
      let acceleration=1;
      const home=this.patches[2],food=p.habit==='graze'?this.patches[3]:this.patches[Math.floor(this.time/9+f.seed)%2];
      /** 以画面高度为单位衡量到资源或邻鱼的距离。 */
      const distance=(x:number,y:number):number=>Math.hypot((f.x-x)*aspect,f.y-y);
      f.action='巡游';
      if(p.habit==='anchor'||p.habit==='reef'){
        const resting=Math.sin(this.time*.44+f.seed)>.12;
        if(resting){aimX=home.x+.13*Math.sin(f.seed*1.4+this.time*.37);aimY=home.y-.07*Math.cos(f.seed+this.time*.27);if(distance(aimX,aimY)<.10){f.action='停驻';acceleration=.16;}}
      }
      if(!isPrey&&['filter','graze','shoal'].includes(p.habit)&&food.amount>.22&&(Math.sin(this.time*.34+f.seed)>.18||distance(food.x,food.y)<.14)){
        aimX=food.x;aimY=food.y;
        if(distance(aimX,aimY)<.14){f.action='取食';acceleration=.48;food.amount=Math.max(0,food.amount-dt*.21);}
      }
      const lead=snapshot[0];
      if(f.primary&&(p.habit==='ambush'||f.fish.id==='sailfish')){
        let closest=.37,target:typeof lead|null=null;
        for(const other of snapshot){if(other.role!=='prey')continue;const d=distance(other.x,other.y);if(d<closest){closest=d;target=other;}}
        if(target&&f.energy>.33){aimX=target.x;aimY=target.y;acceleration=2.45;f.action='追逐';}
        else if(p.habit==='ambush'){aimX=home.x;aimY=home.y;acceleration=.43;f.action='停驻';}
      }
      if(isPrey&&distance(lead.x,lead.y)<.27){aimX=f.x+(f.x-lead.x)*2;aimY=f.y+(f.y-lead.y)*2;acceleration=2.2;f.action='避让';}
      if(p.habit==='shoal'&&!f.primary){
        const line=Math.atan2(lead.vy/aspect,lead.vx),offset=(i%2?1:-1)*(.025+.011*(i%3)),trail=.034+.023*Math.floor(i/2);
        aimX=lead.x+lead.vx*.52-Math.cos(line)*trail-Math.sin(line)*offset;
        aimY=lead.y+lead.vy*.52+(-Math.sin(line)*trail+Math.cos(line)*offset)*aspect;
      }
      // 提前预判目标的方向；取食、归巢和巡游目标之间连续过渡。
      const responseTime=f.action==='避让'||f.action==='追逐'?.32:p.habit==='filter'?1.65:.86;
      aimX=Math.max(.10,Math.min(.90,aimX));aimY=Math.max(.18,Math.min(.73,aimY));
      const interest=1-Math.exp(-dt/responseTime);
      f.aimX+=(aimX-f.aimX)*interest;f.aimY+=(aimY-f.aimY)*interest;
      const anticipation=p.habit==='filter'?1.85:.92;
      let dx=f.aimX-f.x-f.vx*anticipation,dy=(f.aimY-f.y-f.vy*anticipation)/aspect;
      const current=.48*Math.sin(this.time*.81+f.seed*1.3)+.34*Math.sin(this.time*.31+f.seed*2.17)+.18*Math.sin(this.time*1.61+f.seed+.8);
      const steer=Math.min(.12,Math.hypot(dx,dy)*.87)*current*(p.habit==='anchor'?.52:1);
      dx-=Math.sin(f.heading)*steer;dy+=Math.cos(f.heading)*steer;
      for(let j=0;j<snapshot.length;j++){
        if(j===i)continue;const n=snapshot[j],sx=f.x-n.x,sy=(f.y-n.y)/aspect,d=Math.hypot(sx,sy);
        if(d<.057&&d>.001){dx+=sx/d*(.057-d)*3.2;dy+=sy/d*(.057-d)*3.2;}
        if(p.habit==='shoal'&&d<.17&&!f.primary){dx+=n.vx*.36;dy+=n.vy*.36/aspect;}
      }
      if(this.pulse&&this.time-this.pulse.t<1.7&&distance(this.pulse.x,this.pulse.y)<.32){
        dx+=(f.x-this.pulse.x)*2+.015;dy+=(f.y-this.pulse.y)*2/aspect;acceleration=Math.max(1.5,acceleration);f.action='避让';
      }
      // 软边界对预测位置施力，大体型的鱼更早开始画弧。
      const futureX=f.x+f.vx*1.15,futureY=f.y+f.vy*1.15;
      dx+=Math.max(0,.13-futureX)*3.2-Math.max(0,futureX-.87)*3.2;
      dy+=(Math.max(0,.23-futureY)*3.4-Math.max(0,futureY-.70)*3.4)/aspect;
      const error=angular(Math.atan2(dy,dx)-f.heading);
      const agile=p.habit==='shoal'?3.9:p.gait==='wings'||f.fish.id==='whale-shark'?1.15:2.45;
      const desiredTurn=agile*Math.tanh(error*1.75);
      f.turnRate+=(desiredTurn-f.turnRate)*(1-Math.exp(-dt*(2.2+agile*.78)));
      f.heading+=f.turnRate*dt;
      f.bank+=(f.turnRate/agile-f.bank)*(1-Math.exp(-dt*2.45));
      // 一次发力后有滑行期；在弯心收速、出弯再推进，群游个体的发力节拍互异。
      const stroke=.5+.5*Math.sin(this.time*(.85+p.pace)+f.seed*1.57+.9*Math.sin(this.time*.46+f.seed));
      const cruise=.80+.33*stroke*stroke,corner=1-.39*Math.min(1,Math.abs(f.turnRate)/agile);
      const effort=acceleration*cruise*corner;
      f.thrust+=(effort-f.thrust)*(1-Math.exp(-dt*(effort>f.thrust?2.7:1.45)));
      const speed=unit*p.pace*Math.max(.48,f.size)*f.thrust*(.65+f.depth*.32);
      const response=1-Math.exp(-dt*(f.action==='避让'?4.5:2.85));
      const cos=Math.cos(f.heading),sin=Math.sin(f.heading);
      const roomX=cos>=0?.97-f.x:f.x-.03,roomY=sin>=0?.79-f.y:f.y-.14;
      // 越靠近岸边，沿岸法线的推进越小；切向仍能滑行，拐弯时不会撞墙停住。
      const alongX=Math.max(0,Math.min(1,roomX/(.05+speed*.8)));
      const alongY=Math.max(0,Math.min(1,roomY/(.05+speed*aspect*.8)));
      f.vx+=(cos*speed*alongX-f.vx)*response;
      f.vy+=(sin*speed*aspect*alongY-f.vy)*response;
      f.x+=f.vx*dt;f.y+=f.vy*dt;
      f.face+=(Math.cos(f.heading)-f.face)*(1-Math.exp(-dt*4.6));
      f.phase+=dt*TAU*p.beat*(.37+.63*Math.min(2,f.thrust)+.12*Math.abs(f.bank));
      const layer=f.primary?.89:.29+.10*(Math.max(0,i-1)%5);
      const desiredDepth=layer+.075*Math.sin(this.time*.29+f.seed)+(f.action==='追逐'?.07:0);
      f.depth+=(desiredDepth-f.depth)*(1-Math.exp(-dt*1.1));
      f.energy=Math.max(.15,Math.min(1,f.energy+dt*(f.action==='追逐'?-.33:.20)));
    }
  }
}
