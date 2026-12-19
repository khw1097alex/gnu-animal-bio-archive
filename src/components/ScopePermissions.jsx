import {useState} from 'react'
import {CORE_FLAGS,DETAIL_FLAGS,scopeGrant,migrateLegacyProjects} from '../services/scopedProjects'
const panel='rounded-xl border border-[#E6DDD0] bg-white p-4 space-y-3'
const button='rounded-lg bg-[#8B6F3D] px-3 py-2 text-sm text-white disabled:opacity-50'
export function ScopePermissions({kind,people,record,onSave,busy=false}){
 const flags=kind==='core'?CORE_FLAGS:DETAIL_FLAGS
 const [draft,setDraft]=useState(()=>Object.fromEntries(people.filter(p=>!p.isPI&&(kind==='core'||(record.participantIds||[]).includes(p.uid))).map(p=>[p.uid,record.access?.[p.uid]||scopeGrant(p.role||'PM',kind)])))
 const [piIds,setPiIds]=useState(()=>people.filter(p=>p.isPI&&(record.participantIds||[]).includes(p.uid)).map(p=>p.uid))
 const [saving,setSaving]=useState(false),[error,setError]=useState('')
 const patch=(uid,next)=>setDraft(old=>({...old,[uid]:{...old[uid],...next}}))
 async function save(){setSaving(true);setError('');try{const ok=await onSave(kind==='core'?{access:draft}:{...record,participantIds:[...Object.keys(draft),...piIds],access:draft,accessUids:Object.keys(draft)});if(ok===false)throw Error('Save failed')}catch(e){setError(e.message)}finally{setSaving(false)}}
 return <section className={panel}><h3 className="font-semibold text-[#72582D]">{kind==='core'?'핵심 프로젝트 개인별 권한':'세부 프로젝트 개인별 권한'}</h3><p className="text-xs text-slate-600">{kind==='core'?'Core Project Permissions':'Detailed Project Permissions'} · PI Only</p><p className="text-sm">PI는 모든 권한을 보유합니다. 세부 프로젝트 권한은 핵심 프로젝트에서 자동 상속되지 않습니다.</p>
 {people.map(p=>{const g=draft[p.uid];return <div key={p.uid} className="rounded-lg border border-[#E6DDD0] p-3 space-y-2"><div className="flex items-center justify-between gap-2"><b className="text-sm">{p.name}</b>{p.isPI?<span className="text-xs">PI · 모든 권한</span>:kind==='core'?<span className="text-xs font-semibold">{p.role}</span>:<label className="text-xs"><input type="checkbox" checked={!!g} onChange={e=>setDraft(old=>{const next={...old};if(e.target.checked)next[p.uid]=scopeGrant('PM',kind,true);else delete next[p.uid];return next})}/> 참여 지정 (Assign)</label>}</div>
 {p.isPI&&kind==='detail'&&<label className="text-xs"><input type="checkbox" checked={piIds.includes(p.uid)} onChange={e=>setPiIds(old=>e.target.checked?[...old,p.uid]:old.filter(x=>x!==p.uid))}/> 참여자 목록 포함 (Include in participant list)</label>}
 {!p.isPI&&g&&<>{kind==='detail'&&<label className="text-xs">역할 (Role) <select className="rounded border p-1" value={g.role} onChange={e=>patch(p.uid,scopeGrant(e.target.value,kind,true))}><option>PL</option><option>PM</option></select></label>}<div className="grid gap-2 sm:grid-cols-2">{Object.entries(flags).map(([k,l])=><label key={k} className="flex gap-2 text-sm"><input type="checkbox" checked={g[k]===true} onChange={e=>patch(p.uid,{[k]:e.target.checked})}/>{l}</label>)}</div></>}</div>})}
 <button type="button" disabled={busy||saving} className={button} onClick={save}>개인별 권한 저장 (Save Permissions)</button>{error&&<p role="alert" className="text-sm text-red-700">{error}</p>}</section>
}
export function ScopeMigrationPanel({state}){
 const [busy,setBusy]=useState(false),[msg,setMsg]=useState('')
 async function migrate(){if(!window.confirm('기존 프로젝트를 별도 문서로 복사합니다. 원본은 삭제하지 않습니다. 계속하시겠습니까?'))return;setBusy(true);setMsg('');try{const n=await migrateLegacyProjects((i,total)=>setMsg(i+' / '+total+' projects'));setMsg(n+'개 프로젝트 복사 완료. 권한 및 데이터 검증 후 활성화하세요.')}catch(e){setMsg('이관 오류: '+e.message)}finally{setBusy(false)}}
 return <section className={panel}><h3 className="font-semibold text-[#72582D]">프로젝트 권한 체계 전환 (Project Access Migration)</h3><p className="text-sm">상태: {state||'미설정 (Not configured)'}</p>{state==='staging'?<><p className="text-sm">기존 프로젝트 변경이 잠겨 있습니다. 원본을 보존한 상태에서 핵심·세부 프로젝트를 분리 복사합니다. 기존 참여자에게는 조회 권한만 이관합니다.</p><button type="button" disabled={busy} className={button} onClick={migrate}>기존 프로젝트 이관 (Migrate Projects)</button></>:state==='active'?<p className="text-sm">프로젝트별 접근 제어 사용 중입니다.</p>:<p className="text-sm">규칙 검증 및 백업 후 Firebase lab_config/projectAccess 문서의 version=2, state=staging을 설정하세요.</p>}{msg&&<p role="status" className="text-sm">{msg}</p>}</section>
}
