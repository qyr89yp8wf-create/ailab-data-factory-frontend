import assert from 'node:assert/strict';
import {augmentationPool} from '../src/augmentationSelection.js';
import {buildAugmentationSelection} from '../src/augmentationSampling.js';
import {newExecutionTask,advanceExecution,qualityExecutionMetadata} from '../src/taskExecution.js';
import {buildSampleLogZip} from '../src/taskDetailLog.js';
import {reportSamplePage} from '../src/qualityReportSamples.js';
const rule={id:'RULE',name:'结构',method:'函数'};
const report={ruleSnapshot:[rule],checkedSampleCount:20,sampleResults:Array.from({length:100},(_,i)=>({
  sampleId:String(i),ruleResults:[{id:rule.id,status:i<15?'PASS':i<18?'FAIL':i<20?'ERROR':'NOT_SELECTED'}]
}))};
const pool=augmentationPool(report);
assert.equal(pool.count,15);
assert.equal(pool.indeterminateCount,2);
assert.equal(buildAugmentationSelection(pool,true).count,95);
assert.equal(augmentationPool(report,'score',0).count,18);
for(const scope of ['full','sample']){
 let t=newExecutionTask({name:'验收',taskType:'数据增强',modality:'对话文本',autoQualityEnabled:true,
   qualityScope:scope,samplingRatio:10,effectiveTargetCount:50,selectableCount:95,sourceVersion:{samples:100},qualityRules:[rule]},'ACCEPT','OUT','success');
 for(let i=0;i<12;i++)t=advanceExecution(t);
 const result=qualityExecutionMetadata(t);
 assert.equal(result.checkedSampleCount,scope==='full'?50:5);
 assert.equal(result.notSelectedSampleCount,scope==='full'?0:45);
 assert.equal(reportSamplePage(result,rule.id,'NOT_SELECTED').length,scope==='full'?0:10);
 const bytes=new Uint8Array(await buildSampleLogZip(t,{execution_summary:t.executionSummary}).arrayBuffer());
 assert.equal(new DataView(bytes.buffer).getUint16(bytes.length-12,true),2);
 const body=new TextDecoder().decode(bytes);
 assert.ok(body.includes('sample_logs.jsonl')&&body.includes('summary.json'));
 assert.equal((body.match(/"sample_id":/g)||[]).length,50);
}
console.log('PASS C-01/C-02 shared fixture and C-05 ZIP');

const {templateReferences,canDeleteTemplate}=await import('../src/templateReferences.js');
const template={id:'custom',status:'已发布'};
const tasks=['已完成','失败','已终止'].map((status,i)=>({id:String(i),templateId:'custom',status}));
assert.equal(templateReferences(template,tasks).length,3);
assert.equal(canDeleteTemplate({...template,taskReferences:templateReferences(template,tasks)}),false);
assert.equal(canDeleteTemplate({...template,taskReferences:templateReferences(template,[])}),true);
assert.equal(canDeleteTemplate({...template,preset:true}),false);
const {taskQualityRules}=await import('../src/qualityScope.js');
assert.deepEqual(taskQualityRules([{id:'BASE-PRIVACY',privacy:true},rule]),[rule]);
console.log('PASS C-03 rule scope and C-04 live references/deletion');
