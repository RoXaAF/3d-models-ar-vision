import { DatabaseSync, backup } from 'node:sqlite';
import { stat, open, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';

export async function copyDatabase(from,to) {
  const source=resolve(from), target=resolve(to);
  if(!(await stat(source)).isFile())throw Error('Source must be a SQLite file.');
  const reserved=await open(target,'wx');
  await reserved.close();
  let db,copy;
  try{
    db=new DatabaseSync(source,{readOnly:true});
    await backup(db,target);
    copy=new DatabaseSync(target,{readOnly:true});
    const result=copy.prepare('PRAGMA quick_check').get();
    if(result.quick_check!=='ok')throw Error('SQLite quick check failed.');
  }catch(error){
    copy?.close();
    copy=null;
    await unlink(target).catch(()=>{});
    throw error;
  }finally{
    copy?.close();
    db?.close();
  }
}

if(process.argv[1] && process.argv[1].endsWith('database.mjs')){
  const [source,target]=process.argv.slice(2);
  if(!source || !target)throw Error('Usage: node scripts/database.mjs SOURCE_FILE NEW_FILE');
  await copyDatabase(source,target);
  console.log('Database copy passed integrity check.');
}
