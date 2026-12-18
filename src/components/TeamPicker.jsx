import {useEffect,useState} from 'react'
import {collection,onSnapshot,query,where} from 'firebase/firestore'
import {db} from '../firebase'
const field='w-full rounded-lg border border-[#D8CBB5] bg-white px-3 py-2 text-sm'
export function useTeamDirectory(enabled){
 const [state,setState]=useState({records:[],ready:false,error:false})
 useEffect(()=>{setState({records:[],ready:false,error:false});if(!enabled)return
 return onSnapshot(query(collection(db,'lab_users'),where('status','==','active')),{includeMetadataChanges:true},s=>setState({records:s.docs.map(d=>({...d.data(),id:d.id})),ready:!s.metadata.fromCache,error:false}),()=>setState({records:[],ready:false,error:true}))
 },[enabled])
 return enabled?{...state,enabled:true}:{records:[],ready:false,error:false,enabled:false}
}
const eligible=r=>r.status==='active'&&r.permissions?.projects===true&&['PL','PM'].includes(r.role)&&typeof r.email==='string'&&r.email.trim()
export const personId=p=>p?.uid||p?.email||''
export function resolveTeam(directory,leader,members){
 if(!directory.ready&&!leader&&!members.length)return {pl:{name:'미지정',email:''},members:[]}
 if(!directory.ready)throw Error('승인된 연구실원 목록을 확인할 수 없습니다. (Approved member directory unavailable.)')
 const records=directory.records.filter(eligible)
 const find=id=>records.find(r=>r.id===id||r.email===id)
 const snapshot=r=>({uid:r.id,name:r.profile?.name||r.profile?.englishName||r.email,email:r.email})
 const pl=leader?find(leader):null
 if(leader&&(!pl||pl.role!=='PL'))throw Error('승인된 PL을 선택하세요. (Select an approved PL.)')
 const selected=members.map(find)
 if(selected.some(r=>!r)||selected.some(r=>r.id===pl?.id)||new Set(selected.map(r=>r.id)).size!==selected.length)throw Error('PM 목록을 확인하세요. (Check selected members.)')
 return {pl:pl?snapshot(pl):{name:'미지정',email:''},members:selected.map(snapshot)}
}
export default function TeamPicker({directory,leader,members,onLeader,onMembers}){
 const [search,setSearch]=useState('')
 const records=directory.records.filter(eligible)
 const match=(r,id)=>r.id===id||r.email===id
 const pl=records.find(r=>match(r,leader)&&r.role==='PL')
 const label=r=>[r.profile?.name,r.profile?.englishName,r.email].filter(Boolean).join(' · ')
 const missing=members.filter(id=>!records.some(r=>match(r,id)))
 return <section className="space-y-4 rounded-xl border border-[#E6DDD0] bg-white p-4"><h3 className="font-semibold">연구 참여자 지정</h3><p className="text-xs text-slate-600">Research Team Assignment</p>
 {!directory.ready&&<p role="status" className="text-sm text-[#8B6F3D]">{!directory.enabled?'연구실원 승인 시스템 활성화 후 선택할 수 있습니다. 현재는 미지정으로 과제를 등록할 수 있습니다. (Activate the approval system to select members. Projects may be created unassigned.)':directory.error?'목록 조회 실패 (Directory unavailable)':'승인된 연구실원 목록 확인 필요 (Awaiting verified directory)'}</p>}
 <label className="block text-sm font-medium">연구관리자 (PL)<span className="block text-xs text-slate-600">Project Leader</span><select disabled={!directory.ready} className={field+' mt-1'} value={pl?.id||leader} onChange={e=>{const id=e.target.value;onLeader(id);onMembers(members.filter(m=>!records.some(r=>r.id===id&&match(r,m))))}}><option value="">미지정 (Unassigned)</option>{leader&&!pl&&<option value={leader}>기존 지정자 · 재선택 필요 (Legacy assignment)</option>}{records.filter(r=>r.role==='PL').map(r=><option key={r.id} value={r.id}>{label(r)}</option>)}</select></label>
 {pl&&<div className="flex gap-4 rounded-lg bg-[#FAF8F3] p-4">{pl.profile?.photo?.startsWith('data:image/jpeg;base64,')&&<img className="h-16 w-16 rounded-lg object-cover" src={pl.profile.photo} alt="프로필 (Profile)"/>}<div className="min-w-0 text-sm [overflow-wrap:anywhere]"><b>{pl.profile?.name} / {pl.profile?.englishName}</b><p>{pl.email}</p><p>{pl.profile?.affiliation} / {pl.profile?.englishAffiliation}</p><p>{pl.profile?.degree}</p><p>{pl.profile?.researchArea} / {pl.profile?.englishResearchArea}</p><p>국가연구자번호 (Researcher ID): {pl.profile?.researcherNumber||'—'}</p><p>ORCID: {pl.profile?.orcid||'—'}</p></div></div>}
 <div><h4 className="text-sm font-medium">연구원 (PM) · {members.length}명</h4><p className="text-xs text-slate-600">Project Members · Multiple selection</p><input aria-label="연구원 검색 (Search members)" className={field+' mt-2'} value={search} onChange={e=>setSearch(e.target.value)} placeholder="성명 또는 이메일 (Name or email)"/><div className="mt-2 max-h-64 space-y-2 overflow-y-auto">{directory.ready&&!records.length&&<p className="text-sm text-slate-500">선택 가능한 연구실원 없음 (No eligible members)</p>}{records.filter(r=>!match(r,leader)&&label(r).toLowerCase().includes(search.toLowerCase())).map(r=><label key={r.id} className="flex items-start gap-3 rounded-lg border border-[#E6DDD0] p-2 text-sm"><input disabled={!directory.ready} type="checkbox" checked={members.some(id=>match(r,id))} onChange={e=>onMembers(e.target.checked?[...members,r.id]:members.filter(id=>!match(r,id)))}/><span className="min-w-0 [overflow-wrap:anywhere]"><b>{r.profile?.name} / {r.profile?.englishName}</b><span className="block text-xs text-slate-600">{r.profile?.degree} · {r.email}</span></span></label>)}{missing.map(id=><label key={id} className="block text-sm text-amber-800"><input type="checkbox" checked onChange={()=>onMembers(members.filter(x=>x!==id))}/> 기존 지정자 · 재선택 필요 (Legacy assignment): {id}</label>)}</div></div>
 <p className="text-xs text-slate-600">승인 및 프로젝트 접근 권한이 있는 연구실원만 선택 가능합니다. PL은 PM으로도 참여할 수 있습니다. (Only approved users with project access are eligible; a PL may participate as a PM.)</p></section>
}
