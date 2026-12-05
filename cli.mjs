import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Pipeline} from './src/pipeline.mjs';
import {answer} from './src/rag.mjs';
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function report(result,file){
 const rows=result.quarantine.map(q=>`<tr><td>${q.id}</td><td>${q.line}</td><td>${esc(q.state)}</td><td>${esc(q.errors.map(e=>e.code+': '+e.field).join(', '))}</td><td><code>${esc(q.raw)}</code></td></tr>`).join('');
 writeFileSync(file,`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DataSentinel 실행 보고서</title><style>body{font:14px/1.8 Segoe UI,Malgun Gothic,sans-serif;background:#f1f5f8;color:#193447}main{max-width:1100px;margin:25px auto;background:white;padding:32px;border-top:7px solid #7563ad}table{width:100%;border-collapse:collapse;font-size:12px}td,th{border:1px solid #cfdbe2;padding:8px;text-align:left;overflow-wrap:anywhere}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f2f5f8;padding:16px}.table{overflow-x:auto}</style><main><p>DATA CONTRACT PIPELINE LAB</p><h1>DataSentinel 실행 보고서</h1><p>자체 작성한 가상 주문 JSONL 11행 · ${esc(result.measuredAt)}</p><h2>처리 결과</h2><pre>${esc(JSON.stringify(result.summary,null,2))}</pre><p>accepted는 현재 records 수이며 quarantine은 원본 오류 행 이력입니다. 수정 후 resolved 격리 행과 accepted는 서로 중복될 수 있습니다.</p><h2>격리 이력</h2><div class="table"><table><tr><th>ID</th><th>원본 행</th><th>상태</th><th>오류</th><th>원본</th></tr>${rows}</table></div><h2>수정 이력</h2><pre>${esc(JSON.stringify(result.repair,null,2))}</pre><h2>RAG 근거 안내</h2><pre>${esc(JSON.stringify(result.advice,null,2))}</pre><p>타입과 범위 검증의 로컬 시연이며 실제 고객 데이터 품질이나 업무 정확도를 평가한 결과가 아닙니다.</p></main></html>`);
}
// 샘플 수집, 중복 감지, 격리된 입력 수정, 가이드 조회를 한 번에 보여 주는 시나리오다. 생성되는 증거 리포트는 처리 결과를 기록한 것이지 새로운 원천 데이터는 아니다.
export async function demo(){
 mkdirSync(new URL('./evidence/',import.meta.url),{recursive:true});const p=new Pipeline();
 try{
  const contract=read(new URL('./examples/contract.json',import.meta.url)),text=readFileSync(new URL('./examples/orders.jsonl',import.meta.url),'utf8');
  const before=p.ingest('demo',text,contract);const duplicate=p.ingest('demo',text,contract).duplicate;
  const q=p.quarantined().find(x=>x.errors[0].code==='TYPE');
  const advice=await answer({rule:'TYPE',field:q.errors[0].field},'문자열 숫자 타입 오류 계약 원본 수정',{model:process.env.OLLAMA_MODEL||''});
  const repair=p.repair(q.id,read(new URL('./examples/replacement.json',import.meta.url)),q.revision);
  const quarantined=p.quarantined();const result={measuredAt:new Date().toISOString(),node:process.version,summary:{inputRows:before.total,initialAccepted:before.accepted,initialQuarantined:before.quarantined,identicalRowsSkipped:before.skipped,duplicateBatch:duplicate,afterRepairAccepted:p.records().length,open:quarantined.filter(x=>x.state==='open').length,resolved:quarantined.filter(x=>x.state==='resolved').length,ragMode:advice.mode},repair,quarantine:quarantined,records:p.records(),advice};
  writeFileSync(new URL('./evidence/demo.json',import.meta.url),JSON.stringify(result,null,2));report(result,new URL('./evidence/report.html',import.meta.url));console.log(JSON.stringify(result.summary,null,2));return result;
 }finally{p.close();}
}
async function main(){
 const [command,...args]=process.argv.slice(2);if(command==='demo')return demo();
 if(!['ingest','batches','records','quarantine','repair','ask'].includes(command)){console.log('node cli.mjs demo\nnode cli.mjs ingest BATCH_KEY input.jsonl contract.json\nnode cli.mjs batches\nnode cli.mjs records\nnode cli.mjs quarantine\nnode cli.mjs repair ID replacement.json EXPECTED_REVISION\nnode cli.mjs ask QUARANTINE_ID "질문"');return;}
 const p=new Pipeline(process.env.DATASENTINEL_DB||'data/datasentinel.sqlite');try{
  let r;if(command==='ingest')r=p.ingest(args[0],readFileSync(args[1],'utf8'),read(args[2]));if(command==='batches')r=p.list();if(command==='records')r=p.records();if(command==='quarantine')r=p.quarantined();if(command==='repair')r=p.repair(Number(args[0]),read(args[1]),Number(args[2]));
  if(command==='ask'){const q=p.quarantined().find(x=>x.id===Number(args[0]));if(!q)throw Error('격리 행이 없습니다.');r=await answer({rule:q.errors[0].code,field:q.errors[0].field},args.slice(1).join(' '));}
  console.log(JSON.stringify(r,null,2));
 }finally{p.close();}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error(e.message);process.exitCode=1;});
