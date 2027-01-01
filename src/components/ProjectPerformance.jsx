import Notebook from './Notebook'
import {Hint} from './Guide'
import {useState,useRef,useEffect} from 'react'
import SubprojectRecords from './SubprojectRecords'
import DetailWorkspace from './DetailWorkspace'
import {outputCategory,OUTPUT_TYPES,CONTRIBUTION_ROLES,OUTPUT_STATUS,SUB_STATUS,reportingYear,projectOutputs,confirmedOutputs,outputKey,safeUrl,annualOutputSummary} from '../services/performanceModel'
import {ADMIN_EMAILS} from '../config/admin'
const panel='workspace-card rounded-xl border border-[#E4E7EC] bg-white p-4 space-y-3'
const field='mt-1 w-full workspace-field rounded-lg border border-[#D9DEE6] bg-white px-3 py-2 text-sm'
const btn='workspace-button rounded-lg bg-[#8B6F3D] px-3 py-2 text-sm text-white disabled:opacity-40'
const outline='rounded-lg border border-[#D9DEE6] px-3 py-2 text-sm text-[#8B6F3D]'
const id=()=>crypto.randomUUID()
const val=(f,k)=>String(f.get(k)||'').trim()
function Heading({ko,en}){return <div><h3 className="font-semibold">{ko}</h3><p className="text-xs text-slate-600">({en})</p></div>}
function SelectOptions({values}){return Object.entries(values).map(([k,v])=><option key={k} value={k}>{v}</option>)}
export function AnnualAchievementChart({project,onDetails}){
 const year=reportingYear(project)
 const rows=annualOutputSummary(project,year).filter(r=>r.target>0||r.count>0||r.pipeline>0)
 return <section className="workspace-card rounded-xl border border-[#E4E7EC] bg-white p-4 sm:p-5 space-y-4" aria-label={year+'년 성과별 달성률 (Achievement by Output Type)'}>
  <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-lg font-semibold text-[#72582D]">{year}년 성과별 달성률 (attainment by output)</h3><p className="text-xs text-slate-600">(Annual Achievement by Output Type)</p></div>{onDetails&&<button type="button" className={outline} onClick={onDetails}>성과관리 상세 (Performance Details)</button>}</div>
  {!rows.length?<p className="rounded-lg bg-[#F6F7F9] p-3 text-sm text-slate-600">해당 연도의 성과목표가 설정되지 않았습니다. 연차별 성과관리에서 목표를 설정하세요. (Set targets for this reporting year.)</p>:<div className="space-y-4">
   {rows.map(r=><div key={r.key} className="space-y-1.5">
    <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="text-sm font-medium break-words">{r.label.split(' (')[0]}</p><p className="text-xs text-[#6F675E] break-words">{r.label.slice(r.label.indexOf(' (')+2,-1)}</p></div><span className="shrink-0 text-xs text-[#6F675E] tabular-nums">{r.count} / {r.target}건</span><span className="w-16 shrink-0 text-right text-base font-bold tabular-nums text-red-700">{r.rate===null?(r.count?'추가성과 (Additional results)':'—'):r.rate+'%'}</span></div>
    <div className="h-3.5 rounded bg-[#F3EBDD] overflow-hidden" role="img" aria-label={r.label+': '+(r.rate===null?'목표 미설정 (No target)':r.rate+'%')}><div className="h-full rounded bg-[#A6864A] transition-all" style={{width:(r.rate===null?(r.count?100:0):Math.min(100,r.rate))+'%'}}/></div>
   </div>)}
   <div className="flex justify-between text-[11px] tabular-nums text-[#6F675E]" aria-hidden="true">{[0,25,50,75,100].map(n=><span key={n}>{n}%</span>)}</div>
  </div>}
  <p className="border-t border-[#E4E7EC] pt-3 text-xs text-slate-600">핵심 프로젝트 목표는 기준값이며, 핵심·세부 프로젝트의 확정 성과를 합산합니다. 목표 외 성과도 포함하고 초과 달성률은 실제 수치로 표시합니다. (All confirmed project outputs count, including additional outputs.)</p>
 </section>
}
export function AnnualPerformance({project,canEdit,onSave}){
 const [year,setYear]=useState(String(reportingYear(project)))
 const [editing,setEditing]=useState(false),[targets,setTargets]=useState({}),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const saved=project.annualTargets?.[year]||{}
 const rows=annualOutputSummary(project,year)
 async function submit(e){e.preventDefault();setBusy(true);setError('');try{const clean={};for(const k of Object.keys(OUTPUT_TYPES)){const n=Number(targets[k]||0);if(!Number.isInteger(n)||n<0||n>100000)throw Error('목표 수량을 확인하세요. (Check target quantities.)');if(n)clean[k]=n}await onSave({annualTargets:{...(project.annualTargets||{}),[year]:clean}},'연차별 성과목표 저장 (Annual targets saved)');setEditing(false)}catch(e){setError(e.message||'저장 실패 (Save failed)')}finally{setBusy(false)}}
 return <section className={panel}><div className="flex flex-wrap justify-between items-center gap-3"><Heading ko="연차별 성과관리" en="Annual Performance"/><label className="text-sm">성과 기준연도 (Reporting Year)<input className={field+' max-w-32'} type="number" min="1900" max="2100" value={year} onChange={e=>{setYear(e.target.value);setEditing(false)}}/></label>{canEdit&&<button type="button" className={outline} onClick={()=>{setTargets({...saved});setEditing(!editing)}}>{editing?'취소 (Cancel)':'성과목표 설정 (Set Targets)'}</button>}</div>
 {editing?<form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">{Object.entries(OUTPUT_TYPES).map(([k,l])=><label key={k} className="text-sm">{l}<input className={field} type="number" min="0" max="100000" step="1" value={targets[k]??0} onChange={e=>setTargets({...targets,[k]:e.target.value})}/></label>)}<button className={btn} disabled={busy||!/^(19|20|21)\d{2}$/.test(year)}>저장 (Save)</button></form>:<div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="border-b border-[#E4E7EC] text-slate-600"><tr>{['성과 유형 (Type)','핵심 목표 (Target)','성과 계획 (Pipeline)','달성 성과 (Actual)','추가·초과 (Extra)','달성률 (Rate)'].map(x=><th key={x} className="p-2 font-medium">{x}</th>)}</tr></thead><tbody>{rows.map(({key:k,label:l,target:t,count:a,pipeline:p,extra,untargeted})=>{return <tr key={k} className="border-b border-slate-100"><td className="p-2">{l}</td><td className="p-2">{t}</td><td className="p-2">{p}</td><td className="p-2 font-semibold">{a}</td><td className="p-2 text-emerald-700 font-semibold">{extra>0?'+'+extra:'—'}</td><td className="p-2 min-w-24">{t?<><div className="h-1.5 rounded bg-[#F3EBDD]"><div className="h-full rounded bg-[#A6864A]" style={{width:Math.min(100,a/t*100)+'%'}}/></div>{Math.round(a/t*100)}%</>:untargeted?'목표 외 (Additional)':'—'}</td></tr>})}</tbody></table></div>}
 <p className="text-xs text-slate-600">핵심 목표 수량과 개별 성과 계획은 별도로 관리합니다. 목표에 없는 유형 및 목표 초과 실적도 달성 성과에 포함합니다. 계획은 확정 실적에 포함하지 않으며 동일 유형·식별자는 1건만 집계합니다. (Core targets are benchmarks, not limits.)</p>{error&&<p role="alert" className="text-red-700 text-sm">{error}</p>}</section>
}
function SubprojectForm({initial,onSave,onCancel,busy,saveBlocked=false,people=[],allowIncomplete=false}){
 const [participants,setParticipants]=useState(initial?.participantIds||[])
 const [goals,setGoals]=useState([{id:id(),type:'sci',title:'',targetDate:''}])
 const [error,setError]=useState('')
 const changeGoal=(key,patch)=>setGoals(old=>old.map(g=>g.id===key?{...g,...patch}:g))
 function submit(e){
  e.preventDefault();setError('');const f=new FormData(e.currentTarget),title=val(f,'title')||(allowIncomplete?'미정 세부 프로젝트 (Untitled Detailed Project)':'')
  if(!title)return
  if(!allowIncomplete&&!participants.length){setError('참여 연구자를 1명 이상 지정하세요. (Select at least one participant.)');return}
  if(!initial&&!allowIncomplete&&(!goals.length||goals.some(g=>!g.title.trim()||!g.targetDate||!Object.hasOwn(OUTPUT_TYPES,g.type)))){setError('목표성과별 유형, 예상 제목 및 목표일을 입력하세요. (Enter type, tentative title and target date for each output.)');return}
  if(!initial&&goals.some(g=>g.contributors?.length&&(!g.title.trim()||!g.targetDate))){setError('저자를 지정한 성과의 제목과 목표일을 입력하세요. (Title and target date required.)');return}
  const outputs=initial?.outputs||goals.filter(g=>!allowIncomplete||g.title.trim()||g.targetDate).map(g=>({id:g.id,type:g.type,title:g.title.trim(),targetDate:g.targetDate,status:'planned',actualDate:'',identifier:'',evidence:'',contributors:g.contributors||[],notes:''}))
  onSave({...initial,id:initial?.id||id(),title,englishTitle:val(f,'englishTitle'),status:val(f,'status'),startDate:val(f,'startDate'),dueDate:val(f,'dueDate'),objective:val(f,'objective'),design:val(f,'design'),participantIds:participants,...(initial?{}:{results:[],outputs})})
 }
 return <form className={panel} onSubmit={submit}><Heading ko={initial?'세부 프로젝트 수정':'세부 프로젝트 등록'} en={initial?'Edit Detailed Project':'New Detailed Project'}/>
 <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">세부 프로젝트명 (Detailed Project Title)<input required={!allowIncomplete} maxLength={500} name="title" defaultValue={initial?.title} className={field}/></label><label className="text-sm">영문 세부 프로젝트명 (English Title)<input maxLength={500} name="englishTitle" defaultValue={initial?.englishTitle} className={field}/></label><label className="text-sm">상태 (Status)<select name="status" defaultValue={initial?.status||'planned'} className={field}><SelectOptions values={SUB_STATUS}/></select></label><label className="text-sm">시작일 (Start)<input type="date" name="startDate" defaultValue={initial?.startDate} className={field}/></label><label className="text-sm">목표일 (Due)<input type="date" name="dueDate" defaultValue={initial?.dueDate} className={field}/></label><label className="text-sm sm:col-span-2">연구목표 (Objective)<textarea maxLength={20000} name="objective" rows={2} defaultValue={initial?.objective} className={field}/></label><label className="text-sm sm:col-span-2">실험 설계 (Experimental Design)<Hint id="design"/><textarea maxLength={50000} name="design" rows={6} defaultValue={initial?.design} placeholder="가설, 시료, 처리구, 반복수, 분석항목, 통계분석 (Hypothesis, samples, treatments, replicates, assays, statistics)" className={field}/></label></div>
 <fieldset className="rounded-lg border border-[#E4E7EC] p-3 space-y-2"><legend className="px-1 font-medium text-[#72582D]">참여자 (Participants){!allowIncomplete?' *':''}</legend><p className="text-xs text-slate-600">핵심 프로젝트에 등록된 연구자 중 복수 선택 (Select researchers from the core project).</p><div className="grid gap-2 sm:grid-cols-2">{people.map(p=><label key={p.uid} className="flex items-center gap-2 rounded border border-[#E4E7EC] p-2 text-sm"><input type="checkbox" checked={participants.includes(p.uid)} onChange={e=>setParticipants(old=>e.target.checked?[...new Set([...old,p.uid])]:old.filter(x=>x!==p.uid))}/>{p.name}</label>)}</div><p className="text-xs text-slate-600">선택 (Selected): {participants.length}</p></fieldset>
 {!initial&&<fieldset className="rounded-lg border border-[#E4E7EC] p-3 space-y-3"><legend className="px-1 font-medium text-[#72582D]">목표성과 (Target Outputs){!allowIncomplete?' *':''}</legend><p className="text-xs text-slate-600">핵심 프로젝트의 목표 유형·수량과 무관하게 모든 성과 유형을 등록할 수 있습니다. 예상 제목과 목표 시기를 입력하세요. 등록 후 연구성과 관리 메뉴에서 확정 실적을 관리합니다. (Enter tentative titles and target dates. Manage contributors and confirmed results in Research Outputs.)</p>{goals.map((g,i)=><div key={g.id} className="rounded-lg bg-[#F6F7F9] border border-[#E4E7EC] p-3 space-y-2"><div className="flex items-center justify-between"><span className="text-sm font-semibold">목표성과 (Output) {i+1} (Output {i+1})</span>{(allowIncomplete||goals.length>1)&&<button type="button" className={outline} onClick={()=>setGoals(old=>old.filter(x=>x.id!==g.id))}>삭제 (Remove)</button>}</div><div className="grid gap-2 sm:grid-cols-2"><label className="text-sm">성과 유형 (Type)<select className={field} value={g.type} onChange={e=>changeGoal(g.id,{type:e.target.value})}><SelectOptions values={OUTPUT_TYPES}/></select></label><label className="text-sm">목표 시기 (Target Date){!allowIncomplete?' *':''}<input required={!allowIncomplete} type="date" className={field} value={g.targetDate} onChange={e=>changeGoal(g.id,{targetDate:e.target.value})}/></label><label className="text-sm sm:col-span-2">예상 제목 (Tentative Title){!allowIncomplete?' *':''}<input required={!allowIncomplete} maxLength={500} className={field} value={g.title} onChange={e=>changeGoal(g.id,{title:e.target.value})} placeholder="예상 논문명, 특허명, 발표 제목 (Tentative title)"/></label></div>{allowIncomplete&&<Contributors type={g.type} people={people} contributors={g.contributors||[]} setContributors={contributors=>changeGoal(g.id,{contributors})}/>}</div>)}<button type="button" disabled={goals.length>=10} className={outline+' disabled:opacity-40'} onClick={()=>setGoals(old=>[...old,{id:id(),type:'sci',title:'',targetDate:''}])}>+ 목표성과 추가 (Add Target Output)</button><p className="text-xs text-slate-500">최초 등록 최대 10건. 이후 연구성과 관리에서 추가 가능합니다. (Up to 10 at registration; add more under Research Outputs.) · {allowIncomplete?'PI는 미완성 목표도 저장할 수 있습니다. (PI may save incomplete targets.)':'저장 검증 v2 (Save validation v2)'}</p></fieldset>}
 {initial&&<p className="text-xs text-slate-600">기존 목표성과는 연구성과 관리 메뉴에서 수정합니다. (Edit existing outputs under Research Outputs.)</p>}
 {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
 <div className="flex gap-2"><button disabled={busy||saveBlocked} className={btn}>저장 (Save)</button><button type="button" onClick={onCancel} className={outline}>취소 (Cancel)</button></div></form>
}
function projectPeople(project){
 const peopleMap=new Map()
 for(const p of [project.pl,...(project.members||[])])if(p?.uid)peopleMap.set(p.uid,{uid:p.uid,name:p.name||'Researcher'})
 // Only registered project members can be linked, except the PI whose account identity is the administrator email.
 if(project.pi?.uid)peopleMap.set(project.pi.uid,{uid:project.pi.uid,name:(project.pi.name||'김현욱')+' (PI)'})
 else if(ADMIN_EMAILS[0])peopleMap.set('pi:'+ADMIN_EMAILS[0],{uid:'pi:'+ADMIN_EMAILS[0],name:'김현욱 (Hyun-Wook Kim) · PI'})
 // Preserve references to legacy PI identifiers in existing records.
 if(project.pi?.uid&&ADMIN_EMAILS[0]&&(project.subprojects||[]).some(s=>(s.participantIds||[]).includes('pi:'+ADMIN_EMAILS[0])||(s.outputs||[]).some(o=>(o.contributors||[]).some(c=>c.uid==='pi:'+ADMIN_EMAILS[0]))))peopleMap.set('pi:'+ADMIN_EMAILS[0],{uid:'pi:'+ADMIN_EMAILS[0],name:'김현욱 (기존 기록 / Legacy PI)'})
 const people=[...peopleMap.values()]
 return people
}

function Contributors({type,people,contributors,setContributors}){
 const [person,setPerson]=useState(''),[choice,choose]=useState('')
 const role=choice||(outputCategory[type]==='ip'?'leadInventor':'first')
 return <fieldset className="border-t border-[#E4E7EC] pt-3"><legend className="text-sm font-medium">저자 · 발명자 · 참여자 (Contributors)</legend>{outputCategory[type]&&<p className="text-xs text-slate-600">연구자와 역할을 선택하고 추가하면 저장 후 각 연구원의 개인 성과에 연동됩니다. (Add each author before saving.)</p>}<div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"><select aria-label="연구자 선택 (Select researcher)" className={field} value={person} ref={el=>el?.setCustomValidity(person?'선택한 연구자를 추가하거나 선택을 해제하세요. (Add or clear the selected researcher.)':'')} onChange={e=>setPerson(e.target.value)}><option value="">연구자 선택 (Select)</option>{people.map(p=><option key={p.uid} value={p.uid}>{p.name}</option>)}</select><select aria-label="기여 역할 (Contribution role)" className={field} value={role} onChange={e=>choose(e.target.value)}><SelectOptions values={CONTRIBUTION_ROLES}/></select><button type="button" className={outline} disabled={!person||contributors.some(c=>c.uid===person&&c.role===role)} onClick={()=>{const p=people.find(p=>p.uid===person);if(p)setContributors([...contributors,{...p,role}]);setPerson('')}}>추가 (Add)</button></div>{contributors.map((c,i)=><div key={c.uid+'-'+c.role} className="flex items-center justify-between gap-2 border-b border-slate-100 py-2 text-sm"><span>{i+1}. {c.name} · {CONTRIBUTION_ROLES[c.role]}</span><button type="button" className={outline} onClick={()=>setContributors(contributors.filter((_,j)=>i!==j))}>제거 (Remove)</button></div>)}</fieldset>
}

export function CoreOutputPlans({project,canEdit,onSave}){
 const [edit,setEdit]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const outputs=project.coreOutputs||[]
 async function save(o){
  if(!canEdit||busy)return
  if(o.status==='completed'&&projectOutputs(project).some(x=>x.id!==o.id&&x.status==='completed'&&outputKey(x)===outputKey(o))){
   setError('이미 확정된 성과입니다. (Duplicate confirmed output.)');return
  }
  setBusy(true);setError('')
  try{
   await onSave({coreOutputs:edit.id?outputs.map(x=>x.id===o.id?o:x):[...outputs,o]},'핵심 프로젝트 성과 저장 (Core output saved)')
   setEdit(null)
  }catch(e){setError(e.message||'저장 실패 (Save failed)')}finally{setBusy(false)}
 }
 return <section className={panel}>
  <div className="flex flex-wrap justify-between gap-2">
   <Heading ko="핵심 프로젝트 성과 계획 및 실적" en="Core output plans and results"/>
   {canEdit&&!edit&&<button className={btn} type="button" onClick={()=>setEdit({})}>+ 성과 계획 (Add output)</button>}
  </div>
  <p className="text-xs text-slate-600">세부 프로젝트에 이미 등록한 성과는 해당 세부 프로젝트에서 저자를 지정하세요. (Assign authors at the original source.)</p>
  {outputs.map(o=><article key={o.id} className="border-t py-2 text-sm break-words">
   {canEdit&&!edit&&<button className={outline+' float-right'} type="button" onClick={()=>setEdit(o)}>수정 (Edit)</button>}
   <b>{o.title}</b><p>{OUTPUT_TYPES[o.type]} · {OUTPUT_STATUS[o.status]} · {o.actualDate||o.targetDate}</p>
   <p>{(o.contributors||[]).map(c=>c.name+' · '+CONTRIBUTION_ROLES[c.role]).join(' / ')}</p>
  </article>)}
  {edit&&canEdit&&<OutputForm key={edit.id||'new'} initial={edit} people={projectPeople(project)} canConfirm busy={busy} onSave={save} onCancel={()=>{setEdit(null);setError('')}}/>}
  {error&&<p role="alert">{error}</p>}
 </section>
}

function OutputForm({initial,people,canConfirm,busy,onSave,onCancel,allowIncomplete=false}){
 const [contributors,setContributors]=useState(initial?.contributors||[]),[status,setStatus]=useState(initial?.status||'planned'),[type,setType]=useState(initial?.type||'sci')
 const [error,setError]=useState('')
 function submit(e){e.preventDefault();const f=new FormData(e.currentTarget);const title=val(f,'title'),targetDate=val(f,'targetDate'),actualDate=val(f,'actualDate'),identifier=val(f,'identifier'),evidence=val(f,'evidence');if(contributors.length&&outputCategory[type]&&(!targetDate||!title)){setError('개인 성과 연동에 필요한 제목과 목표일을 입력하세요. (Title and target date required.)');return}if((!allowIncomplete||status==='completed')&&(!title||!targetDate||(status==='completed'&&!contributors.length))){setError('제목과 목표일을 입력하세요. 확정 성과는 참여 연구자가 필요합니다. (Title and target date required; confirmed outputs require contributors.)');return}if(status==='completed'&&(!canConfirm||!actualDate||!identifier||!evidence||actualDate>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}))){setError('성과 확정에는 PI 권한, 실제 성과일, 식별번호 및 증빙이 필요합니다. (PI, actual date, identifier and evidence required.)');return}onSave({...initial,id:initial?.id||id(),title:title||'미정 성과 (Untitled Output)',type,targetDate,status,actualDate:status==='completed'?actualDate:'',identifier,evidence,contributors,notes:val(f,'notes')})}
 return <form onSubmit={submit} className={panel}><Heading ko="성과 활용 계획" en="Output Plan"/><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">성과 유형 (Type)<select className={field} value={type} onChange={e=>setType(e.target.value)}><SelectOptions values={OUTPUT_TYPES}/></select></label><label className="text-sm">목표 시기 (Target Date) *<input required={!allowIncomplete||status==='completed'} type="date" name="targetDate" defaultValue={initial?.targetDate} className={field}/></label><label className="text-sm sm:col-span-2">성과 제목 (Title) *<input required={!allowIncomplete||status==='completed'} name="title" defaultValue={initial?.title} className={field}/></label><label className="text-sm">진행 상태 (Status)<select className={field} value={status} onChange={e=>setStatus(e.target.value)}>{Object.entries(OUTPUT_STATUS).filter(([k])=>k!=='completed'||canConfirm||initial?.status==='completed').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>{status==='completed'&&<label className="text-sm">실제 성과일 (Actual Date) *<input required type="date" name="actualDate" defaultValue={initial?.actualDate} className={field}/></label>}<label className="text-sm">성과 식별번호 (DOI / Patent / Output ID)<input name="identifier" required={status==='completed'} defaultValue={initial?.identifier} className={field}/></label><label className="text-sm">증빙 (Evidence / URL)<input name="evidence" required={status==='completed'} defaultValue={initial?.evidence} className={field}/></label><label className="text-sm sm:col-span-2">활용 계획 및 비고 (Plan & Notes)<textarea name="notes" rows={3} defaultValue={initial?.notes} className={field}/></label></div>
 <Contributors type={type} people={people} contributors={contributors} setContributors={setContributors}/>{error&&<p role="alert" className="text-red-700 text-sm">{error}</p>}<div className="flex gap-2"><button disabled={busy} className={btn}>저장 (Save)</button><button type="button" onClick={onCancel} className={outline}>취소 (Cancel)</button></div></form>
}
export function Subprojects({activeNote,project,directory,canEdit,canEditDetails=canEdit,canCreate=canEdit,canConfirm,onSave,onCreate,initialSelection='',initialTab='notebook',initialCreate=false,hideList=false,canDraft=canCreate,onRegistered,onRememberSub,meetingManage=false,meetingMember=false,meetingPreview=false,userUid='',allowIncomplete=false}){
 const subs=project.subprojects||[]
 const [selected,setSelected]=useState(initialSelection),[editSub,setEditSub]=useState(false),[newSub,setNewSub]=useState(initialCreate&&canDraft),[editOutput,setEditOutput]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const [subTab,setSubTab]=useState(initialTab)
 const editor=useRef(null)
 const trigger=useRef(null)
 useEffect(()=>{
  if(editSub&&canEditDetails&&subTab==='design'){
   editor.current?.focus({preventScroll:true})
   editor.current?.scrollIntoView({block:'start'})
  }
 },[editSub,canEditDetails,subTab])
 function closeEditor(){
  setEditSub(false)
  setError('')
  trigger.current?.focus({preventScroll:true})
  trigger.current?.scrollIntoView({block:'center'})
 }
 const sub=subs.find(s=>s.id===selected)
 const people=projectPeople(project)
 async function persist(next,message,slot){setBusy(true);setError('');try{await onSave({subprojects:next,...(Number.isInteger(slot)?{editedSubIndex:slot}:{})},message);return true}catch(e){setError(e.code==='permission-denied'?'저장 권한이 없습니다. 담당 PL 지정과 Firestore 규칙을 확인하세요. (Check PL assignment and Firestore rules.)':e.message||'저장 실패 (Save failed)');return false}finally{setBusy(false)}}
 const patchSub=async next=>{
  if(!canEdit){
   if(!canEditDetails||subTab!=='team'||next.id!==sub?.id)return false
   if(!next.participantIds?.length){setError('참여자를 한 명 이상 유지하세요. (Keep at least one participant.)');return false}
   return saveSub({...sub,participantIds:next.participantIds})
  }
  return persist(subs.map(s=>s.id===next.id?next:s),'세부 프로젝트 변경 (Detailed project updated)')
 }
 async function saveSub(next){const existing=subs.some(s=>s.id===next.id);if(existing&&!canEditDetails||!existing&&!canCreate)return;if(next.startDate&&next.dueDate&&next.startDate>next.dueDate){setError('시작일과 목표일을 확인하세요. (Check dates.)');return}const saved=await (existing?persist(subs.map(s=>s.id===next.id?next:s),'세부 프로젝트 저장 (Detailed project saved)',canEdit?undefined:sub.storageIndex):createSub(next))
  if(saved){
   setSelected(next.id)
   if(!existing){setSubTab('notebook');onRememberSub?.(next.id,'notebook')}
   setNewSub(false)
   if(editSub)closeEditor()
   if(!existing)onRegistered?.(next.id)
  }
  return saved
 }
 async function createSub(next){setBusy(true);setError('');try{await onCreate(next);return true}catch(e){setError(e.message||'저장 실패 (Save failed)');return false}finally{setBusy(false)}}
 async function saveOutput(o){if(!sub)return;if(o.status==='completed'&&projectOutputs(project).some(x=>x.id!==o.id&&x.status==='completed'&&outputKey(x)===outputKey(o))){setError('이미 등록된 확정 성과입니다. (Duplicate confirmed output.)');return}if(await patchSub({...sub,outputs:(sub.outputs||[]).some(x=>x.id===o.id)?sub.outputs.map(x=>x.id===o.id?o:x):[...(sub.outputs||[]),o]}))setEditOutput(null)}
 return <section className="space-y-4">{!hideList&&<div className={panel}><div className="flex flex-wrap items-center justify-between gap-2"><Heading ko="세부 프로젝트" en="Detailed Projects"/>{canCreate&&<button type="button" className={btn} onClick={()=>{setNewSub(true);setEditSub(false);setEditOutput(null)}}>+ 세부 핵심 프로젝트 생성 (New Detailed Project)</button>}</div><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{subs.map(s=><button key={s.id} type="button" onClick={()=>{setSelected(s.id);setSubTab('notebook');setNewSub(false);setEditSub(false);setEditOutput(null)}} className={'text-left rounded-lg border p-3 '+(selected===s.id?'border-[#A6864A] bg-[#F3EBDD]':'border-[#E4E7EC] bg-white')}><b>{s.title}</b><p className="text-xs text-slate-600">{s.englishTitle}</p><p className="text-xs mt-2">{SUB_STATUS[s.status]} · 성과 (Outputs) {(s.outputs||[]).length}</p></button>)}</div>{!subs.length&&<p className="text-sm text-slate-500">등록된 세부 프로젝트 없음 (No detailed projects)</p>}</div>}
 {hideList&&!newSub&&!sub&&canDraft&&<div className={panel}><Heading ko="세부 프로젝트 등록" en="Register Detailed Project"/><p className="text-sm text-slate-600">새로운 세부 프로젝트를 등록하거나 상단 목록에서 기존 프로젝트를 선택하세요. (Register a new detailed project or select one above.)</p><button type="button" className={btn} onClick={()=>{setNewSub(true);setError('')}}>+ 세부 프로젝트 등록 (New Detailed Project)</button></div>}
 {newSub&&canDraft&&<><SubprojectForm key="new" allowIncomplete={allowIncomplete} people={people} busy={busy} saveBlocked={!canCreate} onSave={saveSub} onCancel={()=>setNewSub(false)}/>{!canCreate&&<p role="status" className="rounded-lg border border-[#E4E7EC] bg-[#F6F7F9] p-3 text-sm">등록 양식은 확인할 수 있지만 실제 저장에는 승인된 담당 과제, 실제 과제 데이터 및 Firebase 보안 설정이 필요합니다. (Saving requires an assigned project, live project data and activated Firebase access controls.)</p>}</>}
 {sub&&!newSub&&<><div className="space-y-2">
  <div className="flex flex-wrap items-baseline gap-x-3"><h2 className="break-words text-lg font-bold">{sub.title}</h2>{sub.englishTitle&&<small className="text-slate-500">{sub.englishTitle}</small>}</div>
  <nav aria-label="세부 프로젝트" className="flex gap-x-3 overflow-x-auto whitespace-nowrap border-b border-slate-200 sm:flex-wrap">
   {[['notebook','연구노트','Notebook'],['meetings','회의 · 진행','Meetings'],['design','실험 설계','Design'],['results','결과 공유','Results'],['outputs','연구성과','Outputs'],['literature','문헌조사','Literature'],['team','참여자 · 알림','Team']].map(([k,ko,en])=>
    <button key={k} type="button" aria-current={subTab===k?'page':undefined}
     onClick={()=>{onRememberSub?.(sub.id,k);setSubTab(k);setError('');setEditSub(false);setEditOutput(null)}}
     className={'shrink-0 border-b-2 px-1 py-2 text-sm '+(subTab===k?'border-[#B98937] font-bold text-[#805E26]':'border-transparent text-slate-600 hover:bg-slate-50')}>
     {ko} <small className="hidden text-[11px] sm:inline">({en})</small>
    </button>)}
  </nav>
 </div>
 {subTab==='notebook'&&<Notebook activeNote={activeNote} onNote={id=>onRememberSub?.(sub.id,'notebook',id)} key={sub.id} {...{project,sub,people,userUid}} manager={meetingManage} member={meetingMember} preview={meetingPreview} openTab={k=>{setSubTab(k);onRememberSub?.(sub.id,k)}}/>}
 {['team','literature','meetings'].includes(subTab)&&<SubprojectRecords key={sub.id+subTab} sub={sub} project={project} people={people} tab={subTab} meetingManage={meetingManage} meetingMember={meetingMember} meetingPreview={meetingPreview} userUid={userUid} canEdit={canEdit} canEditParticipants={canEditDetails} busy={busy} onSave={patchSub}/>}
 {subTab==='design'&&<>
  <div className={panel}>
   <div className="flex flex-wrap items-center justify-between gap-2">
    <Heading ko={sub.title} en={sub.englishTitle||'Experimental Design'}/>
    {canEditDetails&&<button type="button" ref={trigger} className={editSub?outline:btn} disabled={busy} aria-expanded={editSub}
     onClick={()=>{if(editSub)closeEditor();else{setError('');setEditSub(true)}}}>
     {editSub?'수정 닫기 (Close editor)':'세부 프로젝트 수정 (Edit Detailed Project)'}
    </button>}
   </div>
   {editSub&&canEditDetails?<div ref={editor} tabIndex={-1} style={{scrollMarginTop:110}} className="outline-none">
    <SubprojectForm key={sub.id} allowIncomplete={allowIncomplete} people={people} initial={sub} busy={busy} onSave={saveSub} onCancel={closeEditor}/>
    {error&&<p role="alert" className="text-red-700">{error}</p>}
   </div>:<><p className="text-sm text-slate-600">{SUB_STATUS[sub.status]} · {sub.startDate||'—'} ~ {sub.dueDate||'—'}</p><p className="text-sm whitespace-pre-wrap">{sub.objective}</p><h4 className="text-sm font-medium">실험 설계 (Experimental Design)</h4><p className="text-sm whitespace-pre-wrap break-words">{sub.design||'미입력 (Not entered)'}</p></>}
  </div>
  <div hidden={editSub&&canEditDetails}>
 <DetailWorkspace key={sub.id+'-experiment'} project={project} sub={sub} kind="experiment" canEdit={canEdit} meetingManage={meetingManage} meetingMember={meetingMember} preview={meetingPreview} userUid={userUid}/>
  </div>
 </>}
 {subTab==='results'&&<div className={panel}><Heading ko="실험 결과 공유" en="Results Sharing"/>{(sub.results||[]).map(r=><article key={r.id} className="border-b border-slate-100 py-2 text-sm"><b>{r.title}</b><p className="text-xs text-slate-500">{r.date}</p><p className="whitespace-pre-wrap break-words">{r.notes}</p>{safeUrl(r.url)&&<a href={r.url} target="_blank" rel="noreferrer" className="underline text-[#8B6F3D]">결과 자료 (Result Document)</a>}</article>)}{canEdit&&<form className="space-y-2" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget,f=new FormData(form);if(await patchSub({...sub,results:[...(sub.results||[]),{id:id(),title:val(f,'title'),date:val(f,'date'),notes:val(f,'notes'),url:val(f,'url')}]}))form.reset()}}><input required name="title" className={field} placeholder="결과 제목 (Result Title)"/><input required type="date" name="date" className={field}/><textarea required name="notes" rows={3} className={field} placeholder="결과 요약 (Results Summary)"/><input name="url" type="url" className={field} placeholder="결과 자료 링크 (Result URL)"/><button disabled={busy} className={btn}>결과 공유 (Share Result)</button></form>}</div>}
 {subTab==='outputs'&&<div className={panel}><div className="flex justify-between gap-2"><Heading ko="성과 활용 계획 및 실적" en="Output Plans & Achievements"/>{canEdit&&<button type="button" className={btn} onClick={()=>setEditOutput({})}>+ 성과 계획 (Add Output)</button>}</div>{(sub.outputs||[]).map(o=><article key={o.id} className="border-b border-slate-100 py-3 text-sm"><div className="flex items-start justify-between gap-2"><div><b>{o.title}</b><p className="text-xs text-slate-600">{OUTPUT_TYPES[o.type]} · {OUTPUT_STATUS[o.status]}</p></div>{canEdit&&(o.status!=='completed'||canConfirm)&&<button type="button" className={outline} onClick={()=>setEditOutput(o)}>수정 (Edit)</button>}</div><p>목표일 (Target): {o.targetDate} {o.actualDate&&' · 실제 (Actual): '+o.actualDate}</p><p>{(o.contributors||[]).map(c=>c.name+' · '+CONTRIBUTION_ROLES[c.role]).join(' / ')}</p>{o.identifier&&<p>식별번호 (ID): {o.identifier}</p>}{o.evidence&&<p className="break-all">증빙 (Evidence): {o.evidence}</p>}</article>)}{editOutput&&canEdit&&<OutputForm allowIncomplete={allowIncomplete} key={editOutput.id||'new-output'} initial={editOutput} people={people} canConfirm={canConfirm} busy={busy} onSave={saveOutput} onCancel={()=>setEditOutput(null)}/>}<p className="text-xs text-slate-600">핵심 프로젝트 목표와 관계없이 성과를 추가할 수 있습니다. PI 확정 실적만 핵심 프로젝트 달성 성과에 합산하며 등록 연구자의 UID로 개인 성과를 연계합니다. (PI confirms outputs; registered member IDs link individual performance.)</p></div>}</>}
 {error&&!(editSub&&canEditDetails&&subTab==="design")&&<p role="alert" className="text-red-700">{error}</p>}</section>
}


