import {OutputCharts} from './WorkspaceVisuals'
import {useState} from 'react'
import {OUTPUT_TYPES,OUTPUT_STATUS,CONTRIBUTION_ROLES,confirmedOutputs,projectOutputs,yearNow} from '../services/performanceModel'
const panel='workspace-card rounded-xl border border-[#E4E7EC] bg-white p-4 space-y-3'
const field='workspace-field rounded-lg border border-[#D9DEE6] bg-white p-2 text-sm'
export default function LinkedPerformance({projects=[],tab,isAdmin=false,userUid='',userEmail='',sample=false}){
 const [year,setYear]=useState(String(yearNow())),[selected,setSelected]=useState('')
 const all=sample?[]:projects
 const actual=confirmedOutputs(all,year)
 const planned=all.flatMap(projectOutputs).filter(o=>o.status!=='completed'&&o.targetDate?.slice(0,4)===year)
 const people=new Map()
 for(const o of [...actual,...planned])for(const c of o.contributors||[])if(c.uid)people.set(c.uid,c.name)
 const person=isAdmin?selected:userUid
 const personal=tab==='individual'
 const visibleActual=personal?actual.filter(o=>person&&(o.contributors||[]).some(c=>c.uid===person)):actual
 const visiblePlanned=personal?planned.filter(o=>person&&(o.contributors||[]).some(c=>c.uid===person)):planned
 if(!isAdmin&&!userUid)return null
 return <section className={panel}><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">{personal?'핵심 프로젝트 연계 개인성과 (My project outputs)':'핵심 프로젝트 연계 전체성과 (Lab project outputs)'}</h2><p className="text-xs text-slate-600">{personal?'Project-linked Individual Performance':'Project-linked Laboratory Performance'}</p></div><label className="text-sm">성과연도 (Year) <input type="number" min="1900" max="2100" className={field+' w-24'} value={year} onChange={e=>setYear(e.target.value)}/></label></div>
 {personal&&isAdmin&&<label className="block text-sm">연구자 (Researcher) <select className={field+' w-full mt-1'} value={selected} onChange={e=>setSelected(e.target.value)}><option value="">선택 (Select)</option>{[...people].map(([uid,name])=><option key={uid} value={uid}>{name}</option>)}</select></label>}
 <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-lg bg-[#F6F7F9] p-3"><p className="text-xs text-slate-600">확정 성과 (Confirmed Outputs)</p><p className="text-2xl font-semibold text-[#8B6F3D]">{visibleActual.length}</p></div><div className="rounded-lg bg-[#F6F7F9] p-3"><p className="text-xs text-slate-600">성과 계획 (Pipeline)</p><p className="text-2xl font-semibold text-[#8B6F3D]">{visiblePlanned.length}</p></div></div>
 {!personal&&isAdmin&&!sample&&<OutputCharts projects={all} year={year} actual={visibleActual}/>}
 {personal&&isAdmin&&!selected?<p className="text-sm text-slate-500">연구자를 선택하세요. (Select a researcher.)</p>:<>{[['확정 성과 (Confirmed Outputs)',visibleActual],['성과 계획 (Pipeline)',visiblePlanned]].map(([label,items])=><div key={label}><h3 className="text-sm font-medium">{label}</h3>{items.map(o=><article key={o.projectId+'-'+o.subprojectId+'-'+o.id} className="border-b border-slate-100 py-3 text-sm"><b>{o.title}</b><p className="text-xs text-slate-600">{OUTPUT_TYPES[o.type]} · {OUTPUT_STATUS[o.status]} · {o.actualDate||o.targetDate}</p><p className="text-xs text-slate-600">{o.projectTitle} / {o.subprojectTitle}</p><p>{(o.contributors||[]).filter(c=>!personal||c.uid===person).map(c=>c.name+' · '+CONTRIBUTION_ROLES[c.role]).join(' / ')}</p></article>)}{!items.length&&<p className="text-xs text-slate-500 py-2">등록된 성과 없음 (No outputs)</p>}</div>)}</>}
 <p className="text-xs text-slate-600">실제 과제에 저장된 성과를 자동 조회합니다. 별도의 데모 목표·성과와 합산하지 않습니다. 동일 성과 유형 및 식별자는 전체 실적에서 한 번만 집계합니다. (Live project outputs are separate from demo records and deduplicated by type and identifier.)</p></section>
}
