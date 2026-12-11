import {build} from 'esbuild-wasm';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {deviceOnly} from './device-only.mjs';
const ROOT=path.dirname(fileURLToPath(import.meta.url));
/** 读取工程文件，避免依赖构建命令的当前目录。 */
const file=(name,encoding)=>readFile(path.join(ROOT,name),encoding);
/** 交付的 HTML 只有内联资源，可以通过文件管理器直接打开。 */
async function data(name,mime){return 'data:'+mime+';base64,'+(await file(name)).toString('base64');}
const [bundle,template,design,tokens,base,model,fontList,photos,frame]=await Promise.all([
  build({entryPoints:[path.join(ROOT,'immersion.ts')],bundle:true,minify:true,format:'iife',target:'es2022',write:false,legalComments:'inline'}),
  file('immersive.html','utf8'),file('observatory.css','utf8'),file('tokens.css','utf8'),file('base.css','utf8'),file('build/Portal.glb'),
  file('media/fonts/fonts.json','utf8'),file('media/photo-credits.json','utf8'),data('media/device-frame.png','image/png')]);
const fonts=await Promise.all(JSON.parse(fontList).map(async f=>'@font-face{font-family:"'+f.family+'";font-weight:'+f.weight+';font-style:normal;font-display:swap;src:url("'+await data('media/fonts/'+f.file,'font/woff2')+'") format("woff2");unicode-range:'+f.coverage+';}'));
const assets=await Promise.all([...Object.keys(JSON.parse(photos)).map(async id=>'<img alt="" id="photo-'+id+'" src="'+await data('media/'+id+'.webp','image/webp')+'">'),
...['angelfish','neon'].map(async id=>'<img alt="" id="model-'+id+'" src="'+await data('build/'+id+'-model.png','image/png')+'">')]);
const txt=await Promise.all(['notosanssc','instrumentsans'].map(s=>file('media/fonts/'+s+'-OFL.txt','utf8')));
const style=design.replace('@import url("./tokens.css");',()=>tokens).replace('@import url("./base.css");',()=>base)+fonts.join('\n');
const catalog=(await file('media/fishbase-v26.06.json.gz')).toString('base64');
const initial=await data('media/angelfish.webp','image/webp');
const html=template.replace('__CATALOG__',()=>catalog).replace('__FIRST_PHOTO__',()=>initial).replace('__STYLE__',()=>style).replace('__PHONE__',()=>frame).replace('__ASSETS__',()=>assets.join('')+'<script type="text/plain" id="font-licenses">'+txt.join('\n')+'</script>')
 .replace('__MODEL__',()=>deviceOnly(model).toString('base64')).replace('__APP__',()=>bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'));
const site=path.join(ROOT,'../site');
await mkdir(site,{recursive:true});
await writeFile(path.join(site,'index.html'),html);
