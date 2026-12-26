import { useState } from 'react'
import { Lightbulb, FlaskConical, Award, ArrowRight } from 'lucide-react'
export const WORKFLOW=[
 ['planning','기획','Planning',Lightbulb,[['proposal','과제제안서 기획','Proposal Planning'],['resources','관련 자료 수집','Resource Collection']]],
 ['projects','수행','Execution',FlaskConical,[['design','실험기획','Experimental Design'],['pilot','예비실험','Pilot Experiment'],['experiment','실험수행','Experiment Execution'],['results','결과정리','Results Compilation']]],
 ['outputs','종료','Closure',Award,[['conference','종료 후 학술대회 발표','Post-project Conference Presentation'],['patent','후속 특허','Follow-up Patent'],['paper','후속 논문','Follow-up Publication'],['transfer','후속 기술이전','Follow-up Technology Transfer']]]
]
export const stageOf=p=>['planning','projects','outputs'].includes(p.workflowStage)?p.workflowStage:'projects'
const box='workspace-card rounded-xl border border-[#E4E7EC] bg-white p-5'
const field='w-full workspace-field rounded-lg border border-[#D9DEE6] bg-white p-2 text-sm'
export function WorkflowOverview({projects,onNavigate,allowed,current,loading=false,sample=false}){
 const stages=WORKFLOW.filter(([key])=>!allowed||allowed.includes(key))
 if(!stages.length)return null
 if(current)return <section className="stage-strip">
  <div className="stage-total"><b>프로젝트 단계 (Stages)</b>
   <span>{sample?'예시 데이터 (Examples)':loading?'조회 중… (Loading…)':<>핵심 (Core) {projects.length} · 세부 (Subprojects) {projects.reduce((n,p)=>n+(p.subprojects?.length||0),0)}</>}</span>
  </div>
  <nav aria-label="프로젝트 단계 (Project stages)">
   {stages.map(([key,ko,en,Icon])=><button key={key} type="button" aria-current={current===key?'step':undefined} onClick={()=>{if(current!==key)onNavigate(key)}}>
    <Icon size={19} aria-hidden="true"/><span>{ko}<small>({en})</small></span>
    <strong>{loading||sample?'—':projects.filter(p=>stageOf(p)===key).length}</strong>
   </button>)}
  </nav>
 </section>
 return <section className={box+' space-y-3'}>
  <div className="flex flex-wrap items-center justify-between gap-2">
   <h2 className="text-xl font-semibold">{current?'프로젝트 (Projects)':'프로젝트 진행 현황 (Project progress)'}</h2>
   <span className="text-sm text-slate-500">{sample?'예시 데이터 (Examples)':loading?'조회 중… (Loading…)':'프로젝트 (Projects) '+projects.length+'건 · 세부 (items · Subprojects) '+projects.reduce((n,p)=>n+(p.subprojects?.length||0),0)+'건'}</span>
  </div>
  <nav aria-label="프로젝트 단계별 보기 (Browse by stage)" className="flex items-center gap-1 sm:gap-3">
   {stages.map(([key,ko,en,Icon],index)=>{
    const active=current===key
    return <div key={key} className="flex flex-1 min-w-0 items-center gap-1 sm:gap-3">
     {index>0&&<ArrowRight aria-hidden="true" className="hidden sm:block h-4 w-4 shrink-0 text-slate-400"/>}
     <button type="button" aria-current={active?'step':undefined} onClick={()=>onNavigate(key)}
      className={'flex-1 min-w-0 rounded-xl border p-2 text-left transition sm:p-4 '+(active?'border-[#38465A] bg-[#38465A] text-white':'border-[#D9DEE6] bg-white text-slate-800 hover:border-[#A6864A]')}>
      <span className="flex items-center gap-1.5"><Icon className="hidden sm:block h-4 w-4"/><b className="text-sm sm:text-base">0{index+1} {ko}</b></span>
      <span className="block text-xs opacity-80">({en})</span>
      <strong className="mt-2 block text-xl tabular-nums">{loading||sample?'—':projects.filter(p=>stageOf(p)===key).length}</strong>
     </button>
    </div>
   })}
  </nav>
 </section>
}
export function WorkflowRecords({project,stage,canEdit,onSave}){
 const config=WORKFLOW.find(x=>x[0]===stage)||WORKFLOW[1]
 const records=Array.isArray(project.workflowRecords)?project.workflowRecords:[]
 const [error,setError]=useState(''),[busy,setBusy]=useState(false)
 async function add(e){e.preventDefault();const form=e.currentTarget;const f=new FormData(form);const title=String(f.get('title')||'').trim();if(!title)return;setBusy(true);setError('');try{await onSave({workflowRecords:[...records,{id:crypto.randomUUID(),stage,step:f.get('step'),title,owner:String(f.get('owner')||'').trim(),date:f.get('date'),status:f.get('status'),notes:String(f.get('notes')||'').trim(),url:String(f.get('url')||'').trim()}]},'연구 수행 기록 등록 (Workflow record added)');form.reset()}catch{setError('저장 실패 (Save failed)')}finally{setBusy(false)}}
 async function change(id,status){setBusy(true);setError('');try{await onSave({workflowRecords:records.map(r=>r.id===id?{...r,status}:r)},'연구 수행 상태 변경 (Workflow status updated)')}catch{setError('저장 실패 (Save failed)')}finally{setBusy(false)}}
 const statuses=[['planned','계획 (Planned)'],['active','진행 중 (In progress)'],['done','완료 (Completed)']]
 return <section className={box+' space-y-4'}><h2 className="text-lg font-semibold">{config[1]} ({config[2]})</h2>{config[4].map(([key,ko,en])=><div key={key} className="border-t border-[#E4E7EC] pt-3"><h3 className="font-medium">{ko} <span className="text-xs text-slate-600">({en})</span></h3>{records.filter(r=>r.stage===stage&&r.step===key).map(r=><div key={r.id} className="mt-2 rounded-lg bg-[#F6F7F9] p-3 text-sm"><p className="font-semibold">{r.title}</p><p>{r.owner} · {r.date}</p><p className="whitespace-pre-wrap">{r.notes}</p>{/^https?:\/\//i.test(r.url||'')&&<a href={r.url} target="_blank" rel="noreferrer" className="underline">자료 (Document)</a>}<div className="mt-2">{canEdit?<select disabled={busy} className={field} value={r.status} onChange={e=>change(r.id,e.target.value)}>{statuses.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>:statuses.find(x=>x[0]===r.status)?.[1]}</div></div>)}{!records.some(r=>r.stage===stage&&r.step===key)&&<p className="text-xs text-slate-500 mt-2">등록된 기록 없음 (No records)</p>}</div>)}
 {canEdit&&<form onSubmit={add} className="grid gap-3 sm:grid-cols-2 border-t border-[#E4E7EC] pt-4"><h3 className="sm:col-span-2 font-semibold">연구 수행 기록 등록 (Add Workflow Record)</h3><label>세부 단계 (Step)<select name="step" className={field}>{config[4].map(([key,ko,en])=><option key={key} value={key}>{ko} ({en})</option>)}</select></label><label>업무명 (Task)<input required name="title" className={field}/></label><label>담당자 (Assignee)<input name="owner" className={field}/></label><label>목표일 (Due Date)<input type="date" name="date" className={field}/></label><label>상태 (Status)<select name="status" className={field}>{statuses.map(([key,l])=><option key={key} value={key}>{l}</option>)}</select></label><label>자료 링크 (Document URL)<input type="url" name="url" className={field}/></label><label className="sm:col-span-2">내용 및 결과 (Notes & Results)<textarea name="notes" className={field} rows={3}/></label><button disabled={busy} className="workspace-button rounded-lg bg-[#8B6F3D] px-4 py-2 text-white disabled:opacity-50">등록 (Save)</button></form>}{error&&<p role="alert" className="text-red-700">{error}</p>}</section>
}
