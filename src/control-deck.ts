import type {Filter} from './optics';
import type {Tide} from './tide';
const FILTERS:Record<Filter,string>={spectrum:'原色',screen:'网点',etch:'刻线'};
const STORE='shoal.optics.v2';
/** 读取链接或本地偏好，粒度始终落在允许的实际像素范围。 */
export function connectDeck(tide:Tide):void{
  const toggle=document.querySelector<HTMLButtonElement>('#grainToggle')!,panel=document.querySelector<HTMLElement>('#grainPanel')!;
  const slider=document.querySelector<HTMLInputElement>('#grain')!,motion=document.querySelector<HTMLButtonElement>('#motionToggle')!;
  const choices=[...document.querySelectorAll<HTMLButtonElement>('[data-filter]')],feedback=document.querySelector<HTMLOutputElement>('#lensFeedback')!;
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  let saved:{mode?:string;grain?:number}={};try{saved=JSON.parse(localStorage.getItem(STORE)??'{}')??{};}catch{/* 私密窗口继续使用默认光学设置。 */}
  const url=new URL(location.href),candidate=url.searchParams.get('filter')??saved.mode??'spectrum';
  let mode:Filter=Object.hasOwn(FILTERS,candidate)?candidate as Filter:'spectrum';
  const number=Number(url.searchParams.get('grain')??saved.grain??3);
  let grain=Number.isFinite(number)?Math.round(Math.max(2,Math.min(7,number))):3,paused=media.matches,notice=0;
  /** 立即更新图像和可访问状态，记录选项时保留现有鱼种链接。 */
  function update(store=false):void{
    choices.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===mode)));
    slider.value=String(grain);document.getElementById('grainValue')!.textContent=grain+' px';slider.setAttribute('aria-valuetext',grain+' 像素');
    motion.setAttribute('aria-pressed',String(paused));motion.setAttribute('aria-label',paused?'继续游动':'暂停游动');motion.title=paused?'继续游动':'暂停游动';
    document.getElementById('motionIcon')!.setAttribute('d',paused?'m8 5 11 7-11 7z':'M8 5v14m8-14v14');
    tide.optics(mode,grain,paused);
    if(store){try{localStorage.setItem(STORE,JSON.stringify({mode,grain}));const next=new URL(location.href);next.searchParams.set('filter',mode);next.searchParams.set('grain',String(grain));history.replaceState(history.state,'',next.href);}catch{/* 本地文件仍保留会话中的设置。 */}}
  }
  /** 只在用户操作后短暂显示当前滤镜名字。 */
  function announce(message:string):void{clearTimeout(notice);feedback.textContent=message;notice=window.setTimeout(()=>feedback.textContent='',1100);}
  /** 收起调节面板时按操作来源恢复焦点。 */
  function close(focus=false):void{panel.hidden=true;toggle.setAttribute('aria-expanded','false');if(focus)toggle.focus({preventScroll:true});}
  choices.forEach(b=>b.addEventListener('click',()=>{mode=b.dataset.filter as Filter;close();update(true);announce(FILTERS[mode]);}));
  toggle.addEventListener('click',()=>{if(!panel.hidden){close(true);return;}panel.hidden=false;toggle.setAttribute('aria-expanded','true');slider.focus({preventScroll:true});});
  slider.addEventListener('input',()=>{grain=Number(slider.value);update(true);});
  motion.addEventListener('click',()=>{paused=!paused;close();update();announce(paused?'已暂停':'继续游动');});
  document.addEventListener('pointerdown',e=>{if(!panel.hidden&&e.target instanceof Node&&!panel.contains(e.target)&&!toggle.contains(e.target))close();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){e.preventDefault();e.stopImmediatePropagation();close(true);}},true);
  media.addEventListener('change',()=>{paused=media.matches;update();});
  update();
}
