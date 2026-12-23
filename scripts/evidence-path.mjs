// Where a test writes a screenshot (#1434). Running a suite must not rewrite tracked files:
// the default is a private temp directory; CI and the gate pass LUMEN_VALIDATION_DIR;
// LUMEN_WRITE_EVIDENCE=1 refreshes the documented copies in docs/validation on purpose.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export function evidenceDir(env=process.env){
 if(env.LUMEN_WRITE_EVIDENCE==='1')return path.join(root,'docs','validation');
 return path.resolve(env.LUMEN_VALIDATION_DIR||path.join(os.tmpdir(),'lumen-validation'));
}
export function evidencePath(name,env=process.env){
 if(path.basename(name)!==name)throw Error('evidence name must be a file name: '+name);
 const dir=evidenceDir(env);fs.mkdirSync(dir,{recursive:true});
 return path.join(dir,name);
}
