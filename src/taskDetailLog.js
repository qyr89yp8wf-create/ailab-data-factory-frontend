import {appendZipFiles} from './qualityResultDownload.js';
import {sampleOutcome, badcaseAt, logSampleId} from './taskExecution.js';
export function taskUsageSummary(task) {
  const usage=task.apiUsage||task.backendJob?.api_usage||task.backendJob?.usage||{};
  const summary=task.executionSummary||{};
  const numeric=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;
  const input=numeric(usage.input_tokens??usage.prompt_tokens);
  const output=numeric(usage.output_tokens??usage.completion_tokens);
  const total=numeric(usage.total_tokens??usage.tokens)??(input!==null&&output!==null?input+output:null);
  const model=numeric(usage.model??summary.modelAttemptCount);
  const image=numeric(usage.image??summary.imageAttemptCount);
  return {
    api_call_count:numeric(usage.api_call_count??usage.call_count??summary.apiAttemptCount)??(model!==null&&image!==null?model+image:null),
    model_call_count:model,image_call_count:image,
    retry_call_count:numeric(summary.retryAttemptCount),
    input_tokens:input,output_tokens:output,total_tokens:total,
    token_status:total===null?'未采集（不代表0）':'已记录',
    source:task.execution?.fixture?'前端模拟统计':'任务调用记录',
    counting_note:'API调用量包含重试；Token仅统计已记录的用量，不将图片数量换算成Token。',
  };
}

export function buildTaskDetailLog(task, outputDataset, qualityReportId) {
  const job=task.backendJob||{};
  const summary=task.executionSummary||null;
  const events=[
    {time:task.created,event:'submitted',message:'任务已提交'},
    ...(job.events||task.events||[]),
    ...(summary?.retriedSampleCount?[{event:'retry_summary',sample_count:summary.retriedSampleCount,retry_count:summary.retryAttemptCount||0}]:[]),
    ...(summary?.badcaseSampleCount?[{event:'badcase_summary',sample_count:summary.badcaseSampleCount}]:[]),
    {time:task.updated||task.created,event:'current_status',status:task.status,stage:task.currentStage||task.status},
    ...(task.outputVersionId?[{event:task.taskType==='数据质检'?'quality_result_file_written':'version_committed',version_id:task.outputVersionId,...(task.taskType==='数据质检'?{file:`quality/results/${task.id}.json`,report_id:qualityReportId,original_files_changed:false}:{})}]:[]),
  ];
  return {
    task_id:task.id,task_name:task.name,task_type:task.taskType,status:task.status,
    updated_at:task.updated||task.created,
    events,
    previous_runs:(task.runHistory||[]).map(run=>({run_number:run.runNumber||1,status:run.status,updated_at:run.updated,execution_summary:run.executionSummary,execution:run.execution})),
    usage_summary:taskUsageSummary(task),
    api_usage:task.apiUsage||job.api_usage||job.usage||null,
    execution_summary:summary,
    result:{
      output:task.output||null,
      dataset_name:outputDataset?.name||null,dataset_id:outputDataset?.id||null,
      output_version_id:task.outputVersionId||null,
      source_version_id:task.taskType==='数据合成'?null:task.sourceVersionId||task.configSnapshot?.inputVersionId||null,
      quality_report_id:qualityReportId||null,
      ...(task.outputVersionId?{result_url:`?taskResult=${encodeURIComponent(task.id)}`}:{}),
      ...(Object.keys(job).length?{backend_result:job.result||null,metrics:job.metrics||null,artifacts:job.artifacts||job.artifact_urls||job.urls||null,error:job.error||null}:{}),
    },
  };
}

export function buildSampleLogZip(task, summary) {
  const lines = [];
  const processed = task.execution?.processed || 0;
  for (let index = 0; index < processed; index++) {
    const outcome = sampleOutcome(task, index);
    const failure = outcome.failed ? badcaseAt(task, index) : null;
    const stages = outcome.trace.map(entry => {
      const step = task.execution.steps[entry.stepIndex];
      return {stage:step.name, model:step.model, attempts:entry.attempts, status:entry.status, duration_ms:entry.duration_ms??entry.durationMs??null};
    });
    lines.push(JSON.stringify({sample_id:failure?.sampleId || logSampleId(task,index), stages,
      status:outcome.failed?'ERROR':'SUCCESS', error:failure?.errorMessage || null}));
  }
  const emptyZip = new Uint8Array(22);
  emptyZip.set([80,75,5,6]);
  const boundedSummary={task_id:task.id, task_name:task.name, status:task.status,
    recorded_samples:lines.length,execution_summary:summary.execution_summary,usage_summary:summary.usage_summary};
  return appendZipFiles(emptyZip,[
    {name:'sample_logs.jsonl',content:lines.length ? lines.join('\n')+'\n' : ''},
    {name:'summary.json',content:JSON.stringify(boundedSummary,null,2)}
  ]);
}

export function downloadTaskLog(task,json) {
  const url=URL.createObjectURL(buildSampleLogZip(task,JSON.parse(json)));
  const anchor=document.createElement('a');
  anchor.href=url;anchor.download=task.id+'-样本执行明细.zip';
  document.body.appendChild(anchor);anchor.click();anchor.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
