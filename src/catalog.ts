import type {Specimen} from './specimens';

type IndexRow=[number,string,string,string,string,number,number,number,number,string,number|null,string,number|null,number|null];
interface IndexFile {count:number;chinese:number;version:string;families:Record<number,string>;rows:IndexRow[]}
export interface CatalogFish {id:string;name:string;latin:string;english:string;row:IndexRow;family:string}
export type Selection=CatalogFish|Specimen;
export interface Observation {url:string;credit:string;source:string;license:string;licenseUrl:string;image:HTMLImageElement}
const RECORDS:CatalogFish[]=[];
const WORDS:string[][]=[];
const BY_ID=new Map<string,CatalogFish>();
const PHOTOS=new Map<string,Observation>();
export const SHAPES=['','纺锤形','长形','短体或高体形','鳗形'];
const ZONES=['','底栖水层','近底水层','礁区','深海海底附近','深海水层','中上层水域','近岸中上层','远洋中上层'];
const LENGTH_TYPES:Record<string,string>={SL:'标准体长',TL:'全长',FL:'叉长',WD:'体盘宽',DW:'体盘宽',OT:'长度'};
/** 区分带有独立游姿的图鉴和有明确数据来源的分类记录。 */
export function isCatalog(fish:Selection):fish is CatalogFish{return 'row' in fish;}
/** 统一处理中文异体标点和含空格的学名。 */
export function norm(value:string):string{return value.normalize('NFKC').toLowerCase().replace(/[\s·._-]/g,'').trim();}
/** 从内嵌快照解压数据，文件模式下也能检索。 */
export async function loadCatalog():Promise<void>{
  const encoded=document.querySelector('#catalogData')!.textContent!.trim();
  const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  const data:IndexFile=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  for(const row of data.rows){
    const [code,latin,english,zh,en]=row;
    const words=[...new Set([latin,english,...zh.split('|'),...en.split('|')].filter(Boolean).map(norm))];
    const rec={id:'fb-'+code,name:zh.split('|')[0]||english||latin,latin,english,row,family:data.families[row[5]]??''};
    RECORDS.push(rec);WORDS.push(words);BY_ID.set(rec.id,rec);
  }
  document.documentElement.dataset.catalog=String(data.count);
}
/** 从分享地址中还原同一条 FishBase 记录。 */
export function byId(id:string):CatalogFish|undefined{return BY_ID.get(id);}
/** 匹配的物种按完整名称、前缀、部分名称排序；同名的不同物种各自保留。 */
export function lookup(q:string):CatalogFish[]{
  const buckets:CatalogFish[][]=[[],[],[]];if(!q)return [];
  for(let i=0;i<RECORDS.length;i++){
    const words=WORDS[i],rank=words.includes(q)?0:words.some(w=>w.startsWith(q))?1:q.length>=2&&words.some(w=>w.includes(q))?2:-1;
    if(rank>=0&&buckets[rank].length<24)buckets[rank].push(RECORDS[i]);
  }
  return buckets.flat().slice(0,24);
}
/** 收拢当前记录实际提供的字段，保留来源中的长度口径。 */
export function facts(f:CatalogFish):[string,string][]{
  const r=f.row,waters=['淡水','半咸水','海水'].filter((_,i)=>(r[7]&(1<<i))!==0);
  const fields:[string,string][]=[['科',f.family],['命名',r[9]],['水域',waters.join('、')],['活动水层',ZONES[r[8]]],['体形',SHAPES[r[6]]]];
  if(r[10]!==null&&r[10]>0)fields.push(['最大长度记录',r[10]+' cm'+(r[11]?' · '+(LENGTH_TYPES[r[11]]??r[11]):'')]);
  if(r[12]!==null&&r[13]!==null)fields.push(['记录水深',r[12]+'–'+r[13]+' m']);
  else if(r[13]!==null)fields.push(['最深记录',r[13]+' m']);
  return fields.filter(([,value])=>Boolean(value));
}
interface Photo {id:number;license_code:string|null;medium_url:string;attribution:string}
interface Taxon {id:number;name:string;rank:string;default_photo?:Photo;taxon_photos?:{photo:Photo}[]}
const LICENSES:Record<string,string>={'cc0':'https://creativecommons.org/publicdomain/zero/1.0/','cc-by':'https://creativecommons.org/licenses/by/4.0/','cc-by-sa':'https://creativecommons.org/licenses/by-sa/4.0/','cc-by-nc':'https://creativecommons.org/licenses/by-nc/4.0/','cc-by-nc-sa':'https://creativecommons.org/licenses/by-nc-sa/4.0/'};
/** 请求公开观察数据，并在修改选择时立即取消未完成的加载。 */
async function readTaxa(url:URL,signal:AbortSignal):Promise<Taxon[]>{
  const res=await fetch(url,{signal,credentials:'omit'});if(!res.ok)throw Error('图像服务暂不可用');
  return (await res.json()).results??[];
}
/** 只使用学名完整匹配、允许衍生的真实观察照片。 */
export async function observe(fish:CatalogFish,signal:AbortSignal):Promise<Observation|null>{
  const saved=PHOTOS.get(fish.id);if(saved)return saved;
  const api='https://api.inaturalist.org/v1/taxa',search=new URL(api);
  search.search=new URLSearchParams({q:fish.latin,rank:'species',per_page:'5',is_active:'true'}).toString();
  const hits=await readTaxa(search,signal),hit=hits.find(t=>t.rank==='species'&&t.name.toLowerCase()===fish.latin.toLowerCase());if(!hit)return null;
  const [taxon]=await readTaxa(new URL(api+'/'+hit.id),signal);if(!taxon||taxon.name!==hit.name)return null;
  const candidates=[taxon.default_photo,...(taxon.taxon_photos??[]).map(t=>t.photo)].filter((p):p is Photo=>Boolean(p?.license_code&&Object.hasOwn(LICENSES,p.license_code)&&/^https:\/\/inaturalist-open-data\.s3\.amazonaws\.com\/photos\//.test(p.medium_url)));
  const seen=new Set<number>();
  for(const photo of candidates){
    if(seen.has(photo.id))continue;seen.add(photo.id);if(seen.size>3)break;
    try{
      const res=await fetch(photo.medium_url,{signal,credentials:'omit'});if(!res.ok)continue;
      const blobUrl=URL.createObjectURL(await res.blob()),image=new Image();image.src=blobUrl;
      try{await image.decode();signal.throwIfAborted();}catch(error){URL.revokeObjectURL(blobUrl);throw error;}
      const license=photo.license_code!,record={image,url:photo.medium_url,credit:photo.attribution,license:license.toUpperCase(),licenseUrl:LICENSES[license],source:'https://www.inaturalist.org/photos/'+photo.id};
      if(PHOTOS.size>=12){
        const oldest=PHOTOS.keys().next().value!;URL.revokeObjectURL(PHOTOS.get(oldest)!.image.src);PHOTOS.delete(oldest);
      }
      PHOTOS.set(fish.id,record);return record;
    }catch(error){if(signal.aborted)throw error;}
  }
  return null;
}
/** 无实拍时用精确学名制作字模，避免用通用鱼形冒充该物种。 */
export function recordPrint(fish:CatalogFish,photo?:Observation|null):HTMLCanvasElement{
  const tile=document.createElement('canvas');tile.width=520;tile.height=364;const c=tile.getContext('2d')!;
  if(photo){
    const image=photo.image,fit=Math.min(tile.width/image.naturalWidth,tile.height/image.naturalHeight),w=image.naturalWidth*fit,h=image.naturalHeight*fit;
    c.drawImage(image,(tile.width-w)/2,(tile.height-h)/2,w,h);
    // 对照片的四边分别渐隐，深浅不同的背景也不会在水面上留下硬矩形。
    c.globalCompositeOperation='destination-in';
    const x=(tile.width-w)/2,y=(tile.height-h)/2;
    for(const fade of [c.createLinearGradient(x,0,x+w,0),c.createLinearGradient(0,y,0,y+h)]){
      fade.addColorStop(0,'#0000');fade.addColorStop(.055,'#0005');fade.addColorStop(.14,'#000e');fade.addColorStop(.23,'#000');
      fade.addColorStop(.77,'#000');fade.addColorStop(.86,'#000e');fade.addColorStop(.945,'#0005');fade.addColorStop(1,'#0000');
      c.fillStyle=fade;c.fillRect(x,y,w,h);
    }
  }else{
    c.textAlign='center';c.textBaseline='middle';c.fillStyle='#ced6b6';
    fish.latin.split(' ').forEach((word,i)=>{c.font='500 94px Menlo, monospace';c.font='500 '+Math.min(94,Math.floor(94*492/c.measureText(word).width))+'px Menlo, monospace';c.fillText(word,260,137+i*91);});
  }
  return tile;
}
