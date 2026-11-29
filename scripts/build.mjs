import {readdir,readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';

const sources=[];
for(const folder of ['.','public','scripts']){
  for(const file of await readdir(folder)){
    if(file.endsWith('.mjs'))sources.push(join(folder,file));
  }
}
for(const source of sources){
  const result=spawnSync(process.execPath,['--check',source],{stdio:'inherit'});
  if(result.status!==0)process.exit(result.status || 1);
}
for(const file of ['public/index.html','public/style.css','public/ar-icon.svg','migrations/001.sql']){
  if(!(await readFile(file)).length)throw Error('Empty runtime asset '+file);
}
console.log('Production bundle verified. Start with npm start.');
