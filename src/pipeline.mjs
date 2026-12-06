import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {readFileSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
export class DataError extends Error{}
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
// 객체의 키 순서가 다른 동일 JSON은 같은 해시를 내야 내용 중복으로 판단할 수 있다. 배열의 순서는 데이터의 일부이므로 바꾸지 않는다.
function canonical(x){if(Array.isArray(x))return x.map(canonical);return object(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;}
export const serialize=x=>JSON.stringify(canonical(x));
export const digest=x=>createHash('sha256').update(x).digest('hex');
export function validateContract(c){
 if(!object(c)||typeof c.name!=='string'||!c.name||!object(c.fields)||!Object.keys(c.fields).length||Object.keys(c.fields).length>100||typeof c.idField!=='string'||!Object.hasOwn(c.fields,c.idField)||c.extraFields!=='reject')throw new DataError('계약 name, fields, idField, extraFields:reject가 필요합니다.');
 if(Object.keys(c).some(k=>!['name','fields','idField','extraFields'].includes(k)))throw new DataError('알 수 없는 계약 속성입니다.');
 for(const [key,f] of Object.entries(c.fields)){
  if(!key||!object(f)||!['string','integer','number','boolean'].includes(f.type)||Object.keys(f).some(k=>!['type','required','min','max','maxLength','enum','format'].includes(k)))throw new DataError(`지원하지 않는 필드 정의: ${key}`);
  if(f.required!==undefined&&typeof f.required!=='boolean')throw new DataError('required는 boolean이어야 합니다.');
  if(f.min!==undefined&&(!Number.isFinite(f.min)||!['integer','number'].includes(f.type))||f.max!==undefined&&(!Number.isFinite(f.max)||!['integer','number'].includes(f.type))||f.min>f.max)throw new DataError('숫자 min/max 정의 오류');
  if(f.maxLength!==undefined&&(f.type!=='string'||!Number.isInteger(f.maxLength)||f.maxLength<1||f.maxLength>10000))throw new DataError('maxLength 정의 오류');
  if(f.format!==undefined&&(f.type!=='string'||!['email','date-time'].includes(f.format)))throw new DataError('지원하지 않는 format');
  if(f.enum!==undefined&&(!Array.isArray(f.enum)||!f.enum.length||f.enum.some(v=>v===null||typeof v!==(f.type==='integer'?'number':f.type)||f.type==='integer'&&!Number.isSafeInteger(v))))throw new DataError('enum 정의 오류');
 }
 if(c.fields[c.idField].type!=='string'||c.fields[c.idField].required!==true)throw new DataError('idField는 필수 string이어야 합니다.');
 return c;
}
// 계약은 필드에 어떤 값을 허용하는지 정의하고, 행 검증은 개별 입력이 그 계약을 지키는지 검사합니다.
// 필드 타입 정책을 바꾸는 일과 한 행을 수정하는 일을 나눠 보면 실패 원인을 찾기 쉽습니다.
export function validateRow(row,contract){
 const errors=[],add=(code,field,message)=>errors.push({code,field,message});
 if(!object(row))return [{code:'TYPE',field:'$',message:'행은 JSON 객체여야 합니다.'}];
 for(const key of Object.keys(row))if(!Object.hasOwn(contract.fields,key))add('EXTRA',key,'계약에 없는 필드입니다.');
 for(const [key,f] of Object.entries(contract.fields)){
  if(!Object.hasOwn(row,key)){if(f.required)add('REQUIRED',key,'필수 필드가 없습니다.');continue;}
  const v=row[key],valid=f.type==='integer'?Number.isSafeInteger(v):f.type==='number'?typeof v==='number'&&Number.isFinite(v):typeof v===f.type;
  if(!valid){add('TYPE',key,`${f.type} 타입이 필요합니다. null은 지원하지 않습니다.`);continue;}
  if(key===contract.idField&&(!v.trim()||v.length>100))add('REQUIRED',key,'식별자는 공백을 제외한 값과 100자 이하 길이가 필요합니다.');
  if(f.min!==undefined&&v<f.min||f.max!==undefined&&v>f.max)add('RANGE',key,'허용 숫자 범위 밖입니다.');
  if(f.maxLength!==undefined&&v.length>f.maxLength)add('LENGTH',key,'문자열 길이를 초과했습니다.');
  if(f.enum&&!f.enum.includes(v))add('ENUM',key,'허용 enum 값이 아닙니다.');
  if(f.format==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))add('FORMAT',key,'이메일의 간단한 형식 검사에 실패했습니다.');
  if(f.format==='date-time'&&(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,19)!==v.slice(0,19)))add('FORMAT',key,'UTC ISO 날짜시간 형식이 필요합니다.');
 }
 return errors;
}
export class Pipeline{
 constructor(file=':memory:'){if(file!==':memory:')mkdirSync(dirname(file),{recursive:true});this.db=new DatabaseSync(file);this.db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));}
 // 배치 키 재사용과 행 식별자 재사용을 별개로 처리한다. 같은 키에 같은 원본·계약이면 배치를 다시 넣지 않고, 같은 행 ID라도 내용이 달라지면 덮어쓰지 않고 격리한다.
 ingest(batchKey,text,contract){
  validateContract(contract);if(typeof batchKey!=='string'||!batchKey.trim()||batchKey.length>100)throw new DataError('batch key는 1~100자입니다.');
  if(typeof text!=='string'||Buffer.byteLength(text)>2*1024*1024)throw new DataError('입력은 2MiB 이하 문자열이어야 합니다.');
  const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/).map((raw,i)=>({raw,line:i+1})).filter(x=>x.raw.trim());
  if(!lines.length||lines.length>1000)throw new DataError('비어 있지 않은 행 1~1000개가 필요합니다.');
  const contractJson=serialize(contract),ch=digest(contractJson),contentHash=digest(text);this.db.exec('BEGIN IMMEDIATE');
  try{
   const old=this.db.prepare('SELECT * FROM batches WHERE batch_key=?').get(batchKey);if(old){if(old.content_hash!==contentHash||old.contract_hash!==ch)throw new DataError('같은 batch key에 다른 입력 또는 계약입니다.');this.db.exec('COMMIT');return {...this.batch(old.id),duplicate:true};}
   const id=Number(this.db.prepare('INSERT INTO batches(batch_key,content_hash,contract_json,contract_hash,total) VALUES(?,?,?,?,?)').run(batchKey,contentHash,contractJson,ch,lines.length).lastInsertRowid);let skipped=0;
   for(const {raw,line} of lines){
    let row,errors=[];if(Buffer.byteLength(raw)>65536)errors=[{code:'LENGTH',field:'$',message:'행의 크기는 64KiB 이하입니다.'}];else{try{row=JSON.parse(raw);errors=validateRow(row,contract);}catch{errors=[{code:'MALFORMED',field:'$',message:'JSON 문법 오류입니다.'}];}}
    if(!errors.length){const payload=serialize(row),key=row[contract.idField],oldRecord=this.db.prepare('SELECT * FROM records WHERE external_id=?').get(key);
     if(oldRecord){if(oldRecord.payload_hash===digest(payload)){skipped++;continue;}errors=[{code:'DUPLICATE',field:contract.idField,message:'동일 식별자의 저장 내용과 충돌합니다.'}];}
     else{this.db.prepare('INSERT INTO records(external_id,payload_json,payload_hash,batch_id,line) VALUES(?,?,?,?,?)').run(key,payload,digest(payload),id,line);continue;}
    }
    this.db.prepare('INSERT INTO quarantine(batch_id,line,raw,errors_json) VALUES(?,?,?,?)').run(id,line,raw,JSON.stringify(errors));
   }
   this.db.exec('COMMIT');return {...this.batch(id),duplicate:false,skipped};
  }catch(e){this.db.exec('ROLLBACK');throw e;}
 }
 batch(id){const b=this.db.prepare('SELECT * FROM batches WHERE id=?').get(id);if(!b)throw new DataError('배치가 없습니다.');return {...b,accepted:this.db.prepare('SELECT count(*) n FROM records WHERE batch_id=?').get(id).n,quarantined:this.db.prepare('SELECT count(*) n FROM quarantine WHERE batch_id=?').get(id).n};}
 list(){return this.db.prepare('SELECT id FROM batches ORDER BY id').all().map(x=>this.batch(x.id));}
 records(){return this.db.prepare('SELECT * FROM records ORDER BY id').all();}
 quarantined(){return this.db.prepare('SELECT * FROM quarantine ORDER BY id').all().map(x=>({...x,errors:JSON.parse(x.errors_json)}));}
 // 수정 요청의 revision이 현재 버전과 일치할 때만 반영한다. 최초 배치의 계약으로 대체 행을 다시 검증하고 행 저장·격리 상태·수정 기록을 한 트랜잭션으로 끝낸다.
 repair(id,replacement,expectedRevision){
  if(!Number.isInteger(expectedRevision)||expectedRevision<0)throw new DataError('expectedRevision이 필요합니다.');
  this.db.exec('BEGIN IMMEDIATE');try{
   const q=this.db.prepare('SELECT * FROM quarantine WHERE id=?').get(id);if(!q||q.state!=='open'||q.revision!==expectedRevision)throw new DataError('격리 상태 또는 revision 충돌입니다.');
   const contract=JSON.parse(this.batch(q.batch_id).contract_json),errors=validateRow(replacement,contract);if(errors.length)throw new DataError(JSON.stringify(errors));
   const payload=serialize(replacement);if(Buffer.byteLength(payload)>65536)throw new DataError('수정 행 크기 초과');
   const key=replacement[contract.idField],old=this.db.prepare('SELECT * FROM records WHERE external_id=?').get(key);let recordId;
   if(old){if(old.payload_hash!==digest(payload))throw new DataError('저장된 식별자 내용과 충돌합니다.');recordId=old.id;}
   else recordId=Number(this.db.prepare('INSERT INTO records(external_id,payload_json,payload_hash,batch_id,line) VALUES(?,?,?,?,?)').run(key,payload,digest(payload),q.batch_id,q.line).lastInsertRowid);
   this.db.prepare("UPDATE quarantine SET state='resolved',revision=revision+1,resolved_record_id=? WHERE id=? AND state='open' AND revision=?").run(recordId,id,expectedRevision);
   this.db.prepare('INSERT INTO repairs(quarantine_id,record_id,replacement_json) VALUES(?,?,?)').run(id,recordId,payload);
   this.db.exec('COMMIT');return {id,state:'resolved',revision:expectedRevision+1,recordId};
  }catch(e){this.db.exec('ROLLBACK');throw e;}
 }
 close(){this.db.close();}
}
