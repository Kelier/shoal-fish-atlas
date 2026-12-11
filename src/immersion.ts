import {connectPrint,printPlate} from './screenprint';
import {isCatalog,loadCatalog,byId,lookup,norm,facts,observe,recordPrint,type CatalogFish,type Selection,type Observation} from './catalog';
import {SPECIMENS,type Specimen} from './specimens';
import {originalOf} from './plates';
import {ACCOUNTS} from './natural-history';
import {Tide} from './tide';
import {PROFILES} from './ecology';
import {connectDeck} from './control-deck';
import credits from './media/photo-credits.json';
import {renderDevice} from './device';

document.documentElement.classList.add('js');
const COMMON:Readonly<Record<string,string>>={clownfish:'小丑鱼',manta:'蝠鲼',betta:'斗鱼',lionfish:'狮子鱼',puffer:'密斑刺鲀','blue-tang':'蓝吊',moray:'绿海鳝',hammerhead:'锤头鲨'};
const DEFAULT_FISH=SPECIMENS.find(f=>f.id==='angelfish')!;
const SUGGESTIONS=['seahorse','clownfish','manta'];
const REDUCE=matchMedia('(prefers-reduced-motion: reduce)');
/** 返回页面控件。 */
function el<T extends HTMLElement>(id:string):T{return document.getElementById(id) as T;}
/** 首页显示常见名，百科同时显示正式中文名称。 */
function nameOf(fish:Selection):string{return COMMON[fish.id]??fish.name;}

const ocean=el('ocean'),input=el<HTMLInputElement>('fishSearch'),form=el<HTMLFormElement>('searchForm');
const water=el<HTMLCanvasElement>('shoal'),book=el<HTMLButtonElement>('openBook'),entry=el<HTMLDialogElement>('entry');
const matches=el('matches'),tide=new Tide(water);
connectDeck(tide);connectPrint();
const fields=new Map(SPECIMENS.map(f=>[f,[nameOf(f),f.name,f.id,f.english,f.latin,...f.aliases.split(' '),f.aliases].map(norm)]));
let active:Selection|null=null,lastFish:Selection=DEFAULT_FISH,results:Selection[]=[],timer=0,closing=false,composing=false;
let autoDevelop=0;
let down:{x:number;y:number;id:number}|null=null,lastTap=0;
let queryRevision=0,evaluatedQuery='';
let photoTask:AbortController|null=null,photoRecord:Observation|null=null,photoState='',photoId='';
const indexReady=loadCatalog().catch(()=>{document.documentElement.dataset.catalog='unavailable';});
/** 将主屏检索版与全屏记录指向同一张观察照片。 */
function fillRecord(fish:CatalogFish):void{
  el('recordTitle').textContent=nameOf(fish);el('recordLatin').textContent=fish.latin;
  const list=el('recordFacts');list.replaceChildren();
  for(const [label,value] of facts(fish)){
    const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;list.append(dt,dd);
  }
  el('recordStatus').textContent=photoState;
  el<HTMLAnchorElement>('recordSource').href='https://www.fishbase.se/summary/'+fish.row[0];
  el('recordFigure').hidden=!photoRecord;
  if(photoRecord){
    const image=el<HTMLImageElement>('recordPhoto');image.src=photoRecord.image.src;image.alt=fish.latin+' 的观察照片';
    const by=el<HTMLAnchorElement>('recordCredit'),license=el<HTMLAnchorElement>('recordLicense');
    by.textContent=photoRecord.credit;by.href=photoRecord.source;license.textContent=photoRecord.license;license.href=photoRecord.licenseUrl;
  }else el<HTMLImageElement>('recordPhoto').removeAttribute('src');
}
/** 查询确认后才访问图像服务；旧请求不能覆盖下一条鱼。 */
async function develop(fish:CatalogFish):Promise<void>{
  if(photoId===fish.id)return;
  photoTask?.abort();const task=new AbortController();photoTask=task;photoId=fish.id;
  photoState='正在查找有开放许可的观察照片…';el('latinName').textContent='查找观察照片 · '+fish.latin;
  const timeout=window.setTimeout(()=>task.abort('timeout'),14000);
  try{
    const shot=await observe(fish,task.signal);if(task!==photoTask||active?.id!==fish.id)return;
    photoRecord=shot;photoState=shot?'':'暂无可用的开放授权照片。水面以学名排印显影。';
    if(shot){tide.setPrint(recordPrint(fish,shot),true);el('latinName').textContent='观察照片 · '+fish.latin;}
  }catch{
    if(task!==photoTask||active?.id!==fish.id)return;
    photoState='暂时无法载入观察照片。分类资料可离线阅读。';photoId='';
  }finally{clearTimeout(timeout);if(task===photoTask&&active?.id===fish.id){if(!photoRecord)el('latinName').textContent='学名排印 · '+fish.latin;if(entry.open)fillRecord(fish);}}
}


/** 匹配中文、英文或学名，先返回精确命中的条目。 */
function findFish(value:string):Selection[]{
  const q=norm(value);if(!q)return [];
  const local=SPECIMENS.map(fish=>{
    const words=fields.get(fish)!;const rank=words.includes(q)?3:words.some(w=>w.startsWith(q))?2:words.some(w=>w.includes(q))?1:0;
    return {fish,rank};
  }).filter(row=>row.rank>0).sort((a,b)=>b.rank-a.rank);
  const seen=new Set(local.map(row=>row.fish.latin.toLowerCase()));
  const extended=lookup(q).filter(f=>!seen.has(f.latin.toLowerCase()));
  const exact=extended.filter(f=>[f.latin,f.english,...f.row[3].split('|'),...f.row[4].split('|')].some(word=>norm(word)===q));
  const ranked=[...local.filter(r=>r.rank===3).map(r=>r.fish),...exact,...local.filter(r=>r.rank<3).map(r=>r.fish),...extended.filter(f=>!exact.includes(f))];
  return [...new Set(ranked.map(f=>isCatalog(f)?SPECIMENS.find(s=>s.latin.toLowerCase()===f.latin.toLowerCase())??f:f))].slice(0,24);
}
/** 只在搜索期间显示候选，主画面始终保留搜索结果。 */
function hideMatches():void{matches.hidden=true;matches.replaceChildren();}
/** 在已有的水面上重新聚集字符，同时更新名称和百科入口。 */
function display(fish:Selection|null,initial=false):void{
  if(fish||active!==null||initial){
    if(fish?.id!==active?.id||initial){
      photoTask?.abort();photoTask=null;photoId='';photoRecord=null;photoState='';
      if(fish&&isCatalog(fish)){tide.setPrint(recordPrint(fish),initial);photoState='学名排印。确认后联网查找观察照片。';}
      else tide.setFish(fish,initial);
    }
    active=fish;if(fish)lastFish=fish;
  }
  el('commonName').textContent=fish?nameOf(fish):'未找到这条鱼';
  el('latinName').textContent=fish?(isCatalog(fish)?(photoRecord?'观察照片 · ':'学名排印 · '):'')+fish.latin:'试试「海马」「小丑鱼」或「蝠鲼」';
  el('latinName').classList.toggle('no-result',!fish);
  water.setAttribute('aria-label',fish?nameOf(fish)+(isCatalog(fish)?'的检索图版':'的游动 ASCII 字符画像'):'等待搜索结果的水面');
  water.dataset.species=fish?.id??'';book.disabled=!fish;
  book.setAttribute('aria-label',fish?'查看'+nameOf(fish)+'的百科':'请先搜索鱼类');
  if(!initial&&!REDUCE.matches)el('identity').animate([{opacity:.3,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:350,easing:'ease-out'});
}
/** 点候选或回车均完成搜索，恢复单鱼主画面。 */
function commit(fish:Selection):void{
  clearTimeout(timer);queryRevision++;display(fish);input.value='';evaluatedQuery='';results=[];hideMatches();input.blur();
  clearTimeout(autoDevelop);
  try{history.replaceState(null,'','#fish/'+fish.id);}catch{/* 本地只读窗口保留内部选择。 */}
  if(isCatalog(fish))void develop(fish);
}
/** 构建暂时出现的候选，可水平滑动查看所有命中。 */
function suggest(items:Selection[]):void{
  matches.replaceChildren();
  for(const fish of items){
    const button=document.createElement('button');button.type='button';button.textContent=nameOf(fish);
    if(isCatalog(fish)&&fish.latin!==nameOf(fish)){const sci=document.createElement('small');sci.lang='la';sci.textContent=fish.latin;button.append(sci);}
    button.setAttribute('aria-pressed',String(Boolean(input.value)&&fish===active));
    button.addEventListener('pointerdown',e=>e.preventDefault());button.addEventListener('click',()=>commit(fish));matches.append(button);
  }
  if(items.length&&!input.value.trim()){
    const count=document.documentElement.dataset.catalog;
    if(count&&count!=='unavailable'){
      const hint=document.createElement('p');hint.className='catalog-hint';
      hint.textContent=Number(count).toLocaleString('en-US')+' 种 · 可按学名检索';matches.append(hint);
    }
  }
  matches.hidden=items.length===0;
}
/** 编辑输入框时直接在主屏显影，兼容中文输入法的候选阶段。 */
function search():void{
  const value=input.value.trim();evaluatedQuery=value;results=findFish(value);
  if(!value){display(lastFish);suggest(SUGGESTIONS.map(id=>SPECIMENS.find(f=>f.id===id)!));return;}
  const first=results[0];display(first??null);clearTimeout(autoDevelop);
  if(first&&isCatalog(first)&&[first.latin,first.english,...first.row[3].split('|'),...first.row[4].split('|')].some(word=>norm(word)===norm(value))){
    const revision=queryRevision;
    autoDevelop=window.setTimeout(()=>{if(revision===queryRevision&&active?.id===first.id&&!composing)void develop(first);},700);
  }
  if(results.length>1&&document.activeElement===input)suggest(results);else hideMatches();
}
/** 合并短间隔的按键，避免输入完整学名时频繁打断变形。 */
function queueSearch():void{
  clearTimeout(timer);const revision=++queryRevision;
  timer=window.setTimeout(()=>{if(revision===queryRevision&&!composing)search();},125);
}
input.addEventListener('compositionstart',()=>{composing=true;clearTimeout(timer);});
input.addEventListener('compositionend',()=>{composing=false;queueSearch();});
input.addEventListener('input',()=>{if(!composing)queueSearch();});
input.addEventListener('focus',()=>{if(!input.value)suggest(SUGGESTIONS.map(id=>SPECIMENS.find(f=>f.id===id)!));else search();});
form.addEventListener('submit',async e=>{e.preventDefault();if(composing)return;const value=input.value,revision=queryRevision;await indexReady;if(value!==input.value||revision!==queryRevision)return;clearTimeout(timer);if(evaluatedQuery!==input.value.trim())search();if(input.value&&results.length)commit(active&&results.includes(active)?active:results[0]);else if(!input.value){hideMatches();input.blur();}});
form.parentElement!.addEventListener('focusout',()=>{setTimeout(()=>{if(!form.contains(document.activeElement)&&!matches.contains(document.activeElement))hideMatches();},0);});
input.addEventListener('keydown',e=>{
  if(e.isComposing||composing)return;
  if(e.key==='Escape'){e.preventDefault();input.blur();hideMatches();return;}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    clearTimeout(timer);if(evaluatedQuery!==input.value.trim())search();if(results.length<2)return;
    e.preventDefault();const index=active?results.indexOf(active):0;
    display(results[(index+(e.key==='ArrowDown'?1:-1)+results.length)%results.length]);suggest(results);
  }
});
/** 绘制完整彩图和同一物种的局部放大，离线也可阅读。 */
function illustrate(fish:Specimen):void{
  const art=originalOf(fish),large=el<HTMLCanvasElement>('fullArt'),detail=el<HTMLCanvasElement>('cropArt'),account=ACCOUNTS[fish.id];
  // 在透明原稿上排好图版与局部，分别套色，避免把底色也烘进轮廓。
  const plate=document.createElement('canvas');plate.width=536;plate.height=300;
  const c=plate.getContext('2d')!,size=Math.min(plate.width*.94/art.width,plate.height*.98/art.height);
  c.drawImage(art,(plate.width-art.width*size)/2,(plate.height-art.height*size)/2,art.width*size,art.height*size);
  printPlate(large,plate,plate.width,plate.height);
  const [x,y,w,h]=account.crop;plate.width=190;plate.height=97;
  const factor=Math.min(plate.width/w,plate.height/h);
  c.drawImage(art,x*4,y*4,w*4,h*4,(plate.width-w*factor)/2,(plate.height-h*factor)/2,w*factor,h*factor);
  printPlate(detail,plate,plate.width,plate.height);
  large.setAttribute('aria-label',fish.name+'的完整形态抖色图');detail.setAttribute('aria-label',fish.name+'局部放大，'+account.detail);
}
/** 只有物种和授权均可核验的照片才进入图版；缺少照片的条目以原有完整形态图领读。 */
function updatePhoto(fish:Specimen):void{
  const all:Record<string,{author:string;license:string;licenseUrl:string;url:string}>=credits;
  const photo=all[fish.id],source=document.getElementById('photo-'+fish.id) as HTMLImageElement|null;
  const lead=document.querySelector<HTMLElement>('.lead-grid')!,body=document.querySelector<HTMLElement>('.reading-grid')!,art=document.querySelector<HTMLElement>('.illustration')!;
  const image=el<HTMLImageElement>('entryPhoto');el('photoPlate').hidden=!source;body.classList.toggle('text-only',!source);
  if(!source||!photo){image.removeAttribute('src');lead.append(art);return;}
  body.prepend(art);image.src=source.src;image.alt=fish.name+'物种观察照片';
  const by=el<HTMLAnchorElement>('photographer'),license=el<HTMLAnchorElement>('photoLicence');
  by.href=photo.url;by.title=photo.author;
  by.textContent=photo.author==='no rights reserved'?'照片来源　iNaturalist':'摄影　'+photo.author.replace(/^\(c\)\s*/i,'').replace(/^©\s*/,'').split(/, (?:some rights reserved|all rights reserved|no rights reserved|uploaded by)/i)[0].replace(/\s*\(CC[^)]*\).*$/,'');
  license.href=photo.licenseUrl;license.textContent=photo.license.toUpperCase().replaceAll('-',' ');
}
/** 百科从当前鱼体的位置展开，返回后保留同一鱼种和水中位置。 */
function readBook(push=true):void{
  if(!active||entry.open)return;
  const fish=active;clearTimeout(timer);queryRevision++;hideMatches();input.blur();
  const extended=isCatalog(fish);el('catalogArticle').hidden=!extended;el('fieldArticle').hidden=extended;
  entry.setAttribute('aria-labelledby',extended?'recordTitle':'entryTitle');
  if(extended){void develop(fish);fillRecord(fish);}else{
  const account=ACCOUNTS[fish.id];
  el('entryTitle').textContent=nameOf(fish);el('entryLatin').textContent=fish.latin;
  el('entryHabitat').textContent=fish.habitat+'，'+account.region;
  el('entrySwim').textContent=PROFILES[fish.id].note;updatePhoto(fish);
  el('entryLead').textContent=fish.note;el('entryPlace').textContent=account.place;el('entryLife').textContent=account.life;
  el('featureName').textContent=account.detail;el('featureCopy').textContent=account.caption;
  el('figCaption').textContent=fish.name+'，'+(['manta','hammerhead'].includes(fish.id)?'背面观':'侧面观');
  const link=el<HTMLAnchorElement>('entrySource');link.href=account.source;
  link.textContent='资料来源　'+(account.source.includes('floridamuseum')?'佛罗里达自然历史博物馆':account.source.includes('animaldiversity')?'Animal Diversity Web':'FishBase');
    illustrate(fish);
  }
  if(push){try{history.replaceState(null,'','#fish/'+fish.id);history.pushState({shoalEntry:true},'','#entry/'+fish.id);}catch{/* 本地浏览器可能限制历史记录。 */}}
  const start=el('glass').getBoundingClientRect();tide.suspend(true);entry.showModal();entry.scrollTop=0;
  if(!REDUCE.matches){
    const art=extended?el('recordTitle'):el('photoPlate').hidden?el('fullArt'):el('photoPlate').querySelector<HTMLElement>('.plate-media')!,end=art.getBoundingClientRect(),dx=start.x+start.width*.5-end.x-end.width*.5,dy=start.y+start.height*.446-end.y-end.height*.5;
    const scale=Math.min(.96,Math.max(.48,start.width*.78/end.width));
    entry.animate([{opacity:.1},{opacity:1}],{duration:440,easing:'ease-out'});
    art.animate([{transform:'translate('+dx+'px,'+dy+'px) scale('+scale+')',opacity:.45},{transform:'none',opacity:1}],{duration:650,easing:'cubic-bezier(.18,.72,.19,1)'});
  }
}
/** 在退出对话框之前完成本次历史回退，避免快速连续检索时读到上一条路由。 */
async function leaveEntryHistory():Promise<void>{
  if(!location.hash.startsWith('#entry/'))return;
  const fishHash='#fish/'+(active?.id??'');
  try{
    if(!history.state?.shoalEntry){history.replaceState(null,'',fishHash);return;}
    await new Promise<void>(resolve=>{
      /** 旧版文件浏览器可能不发 popstate；此时保留已选中的本地条目。 */
      const done=():void=>{
        window.removeEventListener('popstate',done);clearTimeout(fallback);
        if(location.hash.startsWith('#entry/'))history.replaceState(null,'',fishHash);
        resolve();
      };
      const fallback=window.setTimeout(done,400);window.addEventListener('popstate',done,{once:true});history.back();
    });
  }catch{/* 只读历史也允许返回水面。 */}
}
/** 退出转场和历史更新同时进行，直到二者结束才把焦点交回水面。 */
async function closeBook(pop=true):Promise<void>{
  if(closing||!entry.open)return;closing=true;
  const restore=pop?leaveEntryHistory():Promise.resolve();
  if(!REDUCE.matches){
    const motion=entry.animate([{opacity:1},{opacity:0}],{duration:230,easing:'ease-in'});
    try{await motion.finished;}catch{/* 动画取消时仍可以返回。 */}
  }
  await restore;entry.close();closing=false;
  if(document.activeElement===document.body)book.focus({preventScroll:true});
}
book.addEventListener('click',()=>{if(!composing&&input.value.trim()){clearTimeout(timer);const hits=findFish(input.value);if(!active||!hits.includes(active))display(hits[0]??null);}readBook();});
el('backToWater').addEventListener('click',()=>void closeBook());
entry.addEventListener('cancel',e=>{e.preventDefault();void closeBook();});
entry.addEventListener('close',()=>{if(!entry.open)tide.suspend(false);});
/** 不增加常驻控件，双击或上下滑动即可穿过手机玻璃。 */
function dive(value:boolean):void{ocean.classList.toggle('dived',value);tide.dive(value);}
water.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;input.blur();hideMatches();down={x:e.clientX,y:e.clientY,id:e.pointerId};water.setPointerCapture(e.pointerId);
  const b=water.getBoundingClientRect();tide.point((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height,true);
});
water.addEventListener('pointermove',e=>{const b=water.getBoundingClientRect();tide.point((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height);});
water.addEventListener('pointerup',e=>{
  if(!down||down.id!==e.pointerId)return;const dy=e.clientY-down.y,dx=e.clientX-down.x;down=null;
  if(Math.abs(dy)>42&&Math.abs(dy)>Math.abs(dx)*1.3){dive(dy<0);return;}
  if(Math.hypot(dx,dy)<8){const now=performance.now();if(lastTap&&now-lastTap<320){dive(!ocean.classList.contains('dived'));lastTap=0;}else lastTap=now;}
});
water.addEventListener('pointercancel',()=>{down=null;});water.addEventListener('pointerleave',()=>tide.point(.5,.5));
document.addEventListener('keydown',e=>{if(entry.open||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;if(e.key==='/'&&e.target!==input){e.preventDefault();input.focus();}else if(e.key==='Escape'&&e.target!==input)dive(false);});
/** 浏览器前进、后退和分享链接与同一条鱼保持一致。 */
function followLocation(initial=false):void{
  const hash=location.hash,id=hash.replace(/^#(?:atlas|fish|entry)\/?/,'');
  const found=SPECIMENS.find(f=>f.id===id)??byId(id);
  if(hash.startsWith('#entry/')&&found){display(found,initial);readBook(false);}
  else{if(entry.open)void closeBook(false);if(found||initial){display(found??DEFAULT_FISH,initial);if(found&&isCatalog(found))void develop(found);}}
}
window.addEventListener('popstate',()=>followLocation());
/** 手机键盘出现时让搜索框留在实际可见的水面之内。 */
function fitKeyboard():void{
  const viewport=window.visualViewport;
  if(viewport&&innerWidth<=600){
    ocean.style.setProperty('--live-height',viewport.height+'px');
    ocean.style.top=viewport.offsetTop+'px';ocean.style.bottom='auto';ocean.style.height=viewport.height+'px';
  }else{ocean.style.removeProperty('--live-height');ocean.style.top='';ocean.style.bottom='';ocean.style.height='';}
}
visualViewport?.addEventListener('resize',fitKeyboard);visualViewport?.addEventListener('scroll',fitKeyboard);fitKeyboard();
followLocation(true);
/** 解压期间已经输入的查询仍按原输入重算，包括通过链接进入的分类记录。 */
async function finishIndex():Promise<void>{
  await indexReady;if(/^#(?:entry|fish)\/fb-/.test(location.hash))followLocation(true);
  else if((input.value||document.activeElement===input)&&!composing)search();
}
void finishIndex();
void renderDevice(el<HTMLCanvasElement>('hardware'));
