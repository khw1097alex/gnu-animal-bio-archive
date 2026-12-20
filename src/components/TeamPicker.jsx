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
const eligible=r=>r.status==='active'&&r.permissions?.projects===true&&typeof r.email==='string'&&r.email.trim()
export const personId=p=>p?.uid||p?.email||''
export function resolveTeam(directory,leader,members){
 if(!directory.ready&&!leader&&!members.length)return {pl:{name:'미지정 (Unassigned)',email:''},members:[]}
 if(!directory.ready)throw Error('승인된 연구실원 목록을 확인할 수 없습니다. (Approved member directory unavailable.)')
 const records=directory.records.filter(eligible)
 const find=id=>records.find(r=>r.id===id||r.email===id)
 const snapshot=r=>({uid:r.id,name:r.profile?.name||r.profile?.englishName||r.email,email:r.email})
 const pl=leader?find(leader):null
 if(leader&&!pl)throw Error('승인된 연구원 중 PL을 지정하세요. (Assign an approved member as project leader.)')
 const selected=members.map(find)
 if(selected.some(r=>!r)||selected.some(r=>r.id===pl?.id)||new Set(selected.map(r=>r.id)).size!==selected.length)throw Error('PM 목록을 확인하세요. (Check selected members.)')
 return {pl:pl?snapshot(pl):{name:'미지정 (Unassigned)',email:''},members:selected.map(snapshot)}
}
export function LeaderPicker({directory,leader,onLeader}){
 return <label className="text-sm font-medium">담당 PL · 선택 (Project Leader · Optional)
  <select className={field+' mt-1'} value={leader} disabled={!directory.ready&&!leader} onChange={e=>onLeader(e.target.value)}>
   <option value="">나중에 지정 (Assign later)</option>
   {directory.ready&&directory.records.filter(eligible).map(r=><option key={r.id} value={r.id}>{[r.profile?.name,r.profile?.englishName,r.email].filter(Boolean).join(' · ')}</option>)}
  </select>
  {!directory.ready&&<span className="text-xs text-slate-500">현재 목록을 사용할 수 없습니다. (Directory unavailable.)</span>}
 </label>
}
export default function TeamPicker({directory,leader,members,onLeader,onMembers,pi,requireLeader=false}){
 const records=directory.records.filter(eligible)
 const match=(r,id)=>r.id===id||r.email===id
 const pl=records.find(r=>match(r,leader))
 const label=r=>[r.profile?.name,r.profile?.englishName,r.email].filter(Boolean).join(' · ')
 return <section className="space-y-4 rounded-xl border border-[#E6DDD0] bg-white p-4"><h3 className="font-semibold">연구 참여자 지정 (Assign participants)</h3><p className="text-xs text-slate-600">(Research Team Assignment)</p>
 <div className="rounded-lg border border-[#E6DDD0] bg-[#FAF8F3] p-3 space-y-1"><p className="text-sm font-medium text-[#72582D]">연구책임자 (PI) *</p><p className="text-xs text-slate-600">(Principal Investigator)</p><p className="text-sm font-medium">{pi?.name||'김현욱'} {pi?.englishName||'Hyun-Wook Kim'}</p><p className="text-xs break-all text-slate-600">{pi?.email||'로그인 확인 필요 (Login required)'}</p><p className="text-xs text-slate-600">인증된 연구책임자 계정 자동 지정 (Assigned from the verified PI account)</p></div>
 {!directory.ready&&<p role="status" className="text-sm text-[#8B6F3D]">{!directory.enabled?'연구실원 승인 시스템 활성화 후 선택할 수 있습니다. PI는 담당 PL 미지정 상태로 과제를 저장할 수 있습니다. (PI may save without assigning a PL.)':directory.error?'목록 조회 실패 (Directory unavailable)':'승인된 연구실원 목록 확인 필요 (Awaiting verified directory)'}</p>}
 <label className="block text-sm font-medium">연구관리자 (PL){requireLeader?' *':''}<span className="block text-xs text-slate-600">(Project Leader)</span><select required={requireLeader} disabled={!directory.ready} className={field+' mt-1'} value={pl?.id||leader} onChange={e=>{const id=e.target.value;onLeader(id);onMembers(members.filter(m=>!records.some(r=>r.id===id&&match(r,m))))}}><option value="">미지정 (Unassigned)</option>{leader&&!pl&&<option value={leader}>기존 지정자 · 재선택 필요 (Legacy assignment)</option>}{records.map(r=><option key={r.id} value={r.id}>{label(r)}</option>)}</select></label>
 {pl&&<div className="flex gap-4 rounded-lg bg-[#FAF8F3] p-4">{pl.profile?.photo?.startsWith('data:image/jpeg;base64,')&&<img className="h-16 w-16 rounded-lg object-cover" src={pl.profile.photo} alt="프로필 (Profile)"/>}<div className="min-w-0 text-sm [overflow-wrap:anywhere]"><b>{pl.profile?.name} / {pl.profile?.englishName}</b><p>{pl.email}</p><p>{pl.profile?.affiliation} / {pl.profile?.englishAffiliation}</p><p>{pl.profile?.degree}</p><p>{pl.profile?.researchArea} / {pl.profile?.englishResearchArea}</p><p>국가연구자번호 (Researcher ID): {pl.profile?.researcherNumber||'—'}</p><p>ORCID: {pl.profile?.orcid||'—'}</p></div></div>}
 <div className="space-y-3"><label className="block text-sm font-medium">연구원 (PM) · {members.length}명<span className="block text-xs text-slate-600">(Project Members)</span><select disabled={!directory.ready} className={field+' mt-1'} value="" onChange={e=>{const id=e.target.value;if(id&&records.some(r=>r.id===id&&!match(r,leader)&&!members.some(m=>match(r,m))))onMembers([...members,id])}}><option value="">연구원 선택 및 추가 (Select and add member)</option>{records.filter(r=>!match(r,leader)&&!members.some(m=>match(r,m))).map(r=><option key={r.id} value={r.id}>{label(r)}</option>)}</select></label>
 {directory.ready&&!records.some(r=>!match(r,leader)&&!members.some(m=>match(r,m)))&&<p className="text-xs text-slate-500">추가 가능한 연구원 없음 (No additional eligible members)</p>}
 {members.map(id=>{const r=records.find(x=>match(x,id));return <div key={id} className="flex items-start gap-3 rounded-lg border border-[#E6DDD0] bg-[#FAF8F3] p-3">{r?.profile?.photo?.startsWith('data:image/jpeg;base64,')&&<img className="h-12 w-12 rounded-lg object-cover shrink-0" src={r.profile.photo} alt="프로필 (Profile)"/>}<div className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">{r?<><b>{r.profile?.name} / {r.profile?.englishName}</b><p>{r.email}</p><p>{r.profile?.affiliation} / {r.profile?.englishAffiliation}</p><p>{r.profile?.degree}</p><p>{r.profile?.researchArea} / {r.profile?.englishResearchArea}</p><p>국가연구자번호 (Researcher ID): {r.profile?.researcherNumber||'—'}</p><p>ORCID: {r.profile?.orcid||'—'}</p></>:<p className="text-amber-800">기존 지정자 · 재선택 필요 (Legacy assignment): {id}</p>}</div><button type="button" disabled={!directory.ready} onClick={()=>onMembers(members.filter(x=>x!==id))} className="shrink-0 rounded-md border border-[#D8CBB5] px-2 py-1 text-xs text-[#8B6F3D] disabled:opacity-50">제거 (Remove)</button></div>})}
 <p className="text-xs text-slate-600">드롭다운에서 연구원을 한 명씩 추가할 수 있습니다. (Add multiple members one at a time.)</p></div>
 <p className="text-xs text-slate-600">승인 및 프로젝트 접근 권한이 있는 연구실원만 선택 가능합니다. PL은 프로젝트별로 지정합니다. (Project leaders are assigned from approved members with project access.)</p></section>
}
