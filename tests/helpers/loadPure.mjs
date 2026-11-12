import {readFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {execFileSync} from 'node:child_process';
const root=resolve(import.meta.dirname,'../..');
export async function loadPure(relative, baseline=false) {
  const read=(file)=>baseline ? execFileSync('git',['show',`2b37b17c2610a6dd4e3f012e614b3e701d8e5118:${file}`],{cwd:root,encoding:'utf8'}) : readFile(resolve(root,file),'utf8');
  const cache=new Map();
  async function url(file){
    if(cache.has(file))return cache.get(file);
    let source=await read(file);
    const imports=[...source.matchAll(/from\s+["'](\.[^"']+)["']/g)];
    for(const item of imports){let target=resolve(root,dirname(file),item[1]);if(!target.endsWith('.js'))target+='.js';const path=target.slice(root.length+1).replaceAll('\\','/');source=source.replace(item[0],`from '${await url(path)}'`);}
    const result='data:text/javascript;base64,'+Buffer.from(source).toString('base64');cache.set(file,result);return result;
  }
  return import(await url(relative));
}
