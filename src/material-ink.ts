/** 读取设计令牌，让鱼缸渲染与界面共享一套光学颜色。 */
function token(name:string):string{return getComputedStyle(document.documentElement).getPropertyValue(name).trim();}
export const WATER_INK={prey:token('--prey-ink'),glass:token('--glass-tint'),grid:token('--water-grid')};

const BAYER_4=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5] as const;
/** 按固定的四阶网格取阈值，让同一位置在动画、阅读图版与图标上都不会闪烁。 */
export function orderedThreshold(x:number,y:number):number{return (BAYER_4[(x&3)+(y&3)*4]+.5)/16;}
