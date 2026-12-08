export function templateReferences(row,tasks){
  if(row.status!=='已发布')return [];
  const ids=new Set([row.id,row.raw?.template_id].filter(Boolean));
  return tasks.filter(task=>[task.templateId,task.templateProfile?.id,task.configSnapshot?.templateId,
    task.configSnapshot?.templateProfile?.id].some(id=>ids.has(id))).map(task=>task.name||task.id);
}

export function canDeleteTemplate(row){
  return !row.preset && !(row.taskReferences?.length);
}
