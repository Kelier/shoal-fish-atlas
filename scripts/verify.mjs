import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const page=await readFile(new URL('../site/index.html',import.meta.url),'utf8');
for(const id of ['fishSearch','shoal','openBook','entry','entryPrint','catalogData','grain'])assert.ok(page.includes('id="'+id+'"'),id);
assert.ok(!page.includes('__APP__'));assert.ok(!page.includes('__MODEL__'));
console.log('图鉴入口与内嵌资源已核验。');
