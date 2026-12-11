import {access,copyFile,mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import process from 'node:process';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
if(!process.argv.includes('--check')){
  try{await access('site/index.html');}catch{await mkdir('site',{recursive:true});await copyFile('index.html','site/index.html');}
}
execFileSync(process.execPath,['scripts/verify.mjs'],{stdio:'inherit'});
