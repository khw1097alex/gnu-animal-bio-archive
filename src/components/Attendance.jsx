import {useEffect,useState,useCallback} from 'react'
import {collection,doc,onSnapshot,runTransaction,serverTimestamp,setDoc} from 'firebase/firestore'
import {db,auth} from '../firebase'
import {Clock,LogIn,LogOut} from 'lucide-react'
const panel='workspace-card rounded-xl border border-[#E4E7EC] bg-white p-4 sm:p-5 space-y-3'
const field='block w-full workspace-field rounded-lg border border-[#D9DEE6] bg-white p-2 text-sm'
const btn='workspace-button rounded-lg bg-[#8B6F3D] px-3 py-2 text-sm text-white disabled:opacity-40'
const outline='rounded-lg border border-[#D9DEE6] px-3 py-2 text-sm text-[#72582D] disabled:opacity-40'
const workTypes={lab:'연구실 근무 (Laboratory)',experiment:'외부 실험·분석 (External Experiment)',remote:'재택 연구 (Remote Research)',travel:'학술대회·출장 (Travel)',class:'수업·교육 (Class & Training)'}
const leaveTypes={vacation:'개인휴가 (Leave)',sick:'병가 (Sick Leave)',travel:'출장 (Business Trip)',other:'기타 부재 (Other Absence)'}
const states={pending:'검토 대기 (Pending)',approved:'승인 (Approved)',rejected:'반려 (Rejected)'}
const dateKST=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'})
const timeKST=t=>t?.toDate?.().toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false})||'—'
const txt=(f,k)=>String(f.get(k)||'').trim()
const emptyLive={rows:[],ready:false,error:''}
function useLive(path,enabled){
 const key=path.join('/'),[state,setState]=useState({key:'',rows:[],ready:false,error:''})
 useEffect(()=>{setState({key,rows:[],ready:false,error:''});if(!enabled)return
 return onSnapshot(collection(db,...path),{includeMetadataChanges:true},s=>{if(!s.metadata.fromCache&&!s.metadata.hasPendingWrites)setState({key,rows:s.docs.map(d=>({...d.data(),id:d.id})),ready:true,error:''})},e=>setState({key,rows:[],ready:false,error:e.code||e.message}))
 },[key,enabled])
 return enabled&&state.key===key?state:emptyLive
}
function useClock(){const [now,setNow]=useState(()=>new Date());useEffect(()=>{const id=setInterval(()=>setNow(new Date()),15000);return()=>clearInterval(id)},[]);return now}
function useDay(){const [day,setDay]=useState(dateKST);useEffect(()=>{const id=setInterval(()=>setDay(dateKST()),15000);return()=>clearInterval(id)},[]);return day}
const dayRef=(uid,month,day)=>doc(db,'lab_attendance',uid,'months',month,'days',day)
const requestRef=(uid,month,day)=>doc(db,'lab_attendance',uid,'months',month,'requests',day)
function useMonth(uid,month,enabled){
 const d=useLive(['lab_attendance',uid||'none','months',month,'days'],enabled)
 const r=useLive(['lab_attendance',uid||'none','months',month,'requests'],enabled)
 return {days:d.rows,requests:r.rows,ready:d.ready&&r.ready,error:d.error||r.error}
}
const effective=(d,r)=>r?.status==='approved'&&r.kind==='correction'?{...d,checkIn:r.correctedIn,checkOut:r.correctedOut,workType:r.workType,corrected:true}:d
function labelFor(d,r,day,today){
 if(r?.status==='approved'&&r.kind==='leave')return leaveTypes[r.leaveType]
 if(d?.checkOut)return '퇴근 완료 (Checked out)'
 if(d?.checkIn)return day===today?'근무 중 (Working)':'퇴근 미등록 (Checkout missing)'
 if(r?.status==='pending')return '신청 검토 중 (Pending)'
 return day>today?'예정 (Upcoming)':'미등록 (No record)'
}
const defaultPolicy={start:'09:00',end:'18:00',weekdays:[1,2,3,4,5],holidays:[]}
function useAttendancePolicy(enabled){
 const [state,setState]=useState({ready:false,error:'',policy:null})
 useEffect(()=>{setState({ready:false,error:'',policy:null});if(!enabled)return
 return onSnapshot(doc(db,'lab_config','attendancePolicy'),{includeMetadataChanges:true},snap=>{if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites){const v=snap.data();setState({ready:true,error:'',policy:v?{...defaultPolicy,...v}:null})}},e=>setState({ready:false,error:e.code||e.message,policy:null}))
 },[enabled]);return state
}
function useAbsence(uid,day,enabled){
 const [state,setState]=useState({ready:false,error:'',record:null})
 useEffect(()=>{setState({ready:false,error:'',record:null});if(!uid||!enabled)return
 return onSnapshot(doc(db,'lab_attendance',uid,'months',day.slice(0,7),'decisions',day),{includeMetadataChanges:true},snap=>{if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)setState({ready:true,error:'',record:snap.data()||null})},e=>setState({ready:false,error:e.code||e.message,record:null}))
 },[uid,day,enabled]);return state
}
const minute=t=>{const s=t?.toDate?.().toLocaleTimeString('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});return s||''}
const weekday=day=>new Date(day+'T12:00:00+09:00').getUTCDay()
const workday=(day,p)=>p&&p.weekdays.includes(weekday(day))&&!p.holidays.includes(day)
function dayStatus(d,r,day,now,p,absence){
 const today=dateKST(),at=now.toLocaleTimeString('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
 if(r?.status==='approved'&&r.kind==='leave')return [{text:leaveTypes[r.leaveType]||'승인 부재',tone:'gold'}]
 if(absence?.status==='unauthorized'&&!d?.checkIn)return [{text:'무단결근 (Unauthorized Absence)',tone:'red'}]
 if(d?.checkIn){
  const tags=[{text:d.workType==='travel'?'출장 (Business Trip)':d.workType!=='lab'?(workTypes[d.workType]||'외부활동'):d.checkOut?'퇴근 완료 (Checked Out)':'근무 (Working)',tone:'green'}]
  if(workday(day,p)&&d.workType==='lab'){if(minute(d.checkIn)>p.start)tags.push({text:'지각 (Late)',tone:'red'});if(d.checkOut&&minute(d.checkOut)<p.end)tags.push({text:'조퇴 (Early Leave)',tone:'red'})}
  if(!d.checkOut&&day<today)tags.push({text:'퇴근 미등록 (Missing Checkout)',tone:'gold'})
  if(r?.status==='pending')tags.push({text:'정정·부재 검토 중 (Pending)',tone:'gold'})
  return tags
 }
 if(r?.status==='pending')return [{text:'부재·정정 검토 중 (Pending)',tone:'gold'}]
 if(day>today)return [{text:'예정 (Upcoming)',tone:'gray'}]
 if(!p)return [{text:'미등록 · 기준 미설정 (No Record)',tone:'gray'}]
 if(!workday(day,p))return [{text:'비근무일 (Non-working Day)',tone:'gray'}]
 if(day===today&&at<=p.start)return [{text:'출근 전 (Not Checked In)',tone:'gray'}]
 if(day===today&&at<p.end)return [{text:'출근 미등록 (Not Checked In)',tone:'gold'}]
 return [{text:'결근 확인 필요 (Absence Review)',tone:'red'}]
}
const tones={green:'bg-emerald-50 text-emerald-800',red:'bg-red-50 text-red-800',gold:'bg-[#F3EBDD] text-[#72582D]',gray:'bg-slate-100 text-slate-700'}
function StatusTags({tags}){return <div className="flex flex-wrap gap-1">{tags.map(t=><span key={t.text} className={'rounded px-2 py-1 text-xs font-medium '+tones[t.tone]}>{t.text}</span>)}</div>}
function PolicyEditor({state,enabled}){
 const p=state.policy||defaultPolicy
 const [start,setStart]=useState(p.start),[end,setEnd]=useState(p.end),[days,setDays]=useState(p.weekdays),[holidays,setHolidays]=useState(p.holidays.join('\n')),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 async function save(e){e.preventDefault();const h=[...new Set(holidays.split(/[\s,]+/).filter(Boolean))];if(start>=end||!days.length||h.length>366||h.some(x=>!/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(x)||!Number.isFinite(Date.parse(x))||new Date(x).toISOString().slice(0,10)!==x)){setMessage('근무시간, 요일, 휴일 날짜를 확인하세요. (Check schedule.)');return}setBusy(true);setMessage('');try{await setDoc(doc(db,'lab_config','attendancePolicy'),{start,end,weekdays:days,holidays:h,updatedAt:serverTimestamp()});setMessage('저장 완료 (Saved)')}catch(e){setMessage('저장 실패: '+(e.code||e.message))}finally{setBusy(false)}}
 return <form onSubmit={save} className={panel}><h3 className="font-semibold">근태 기준 설정 (Attendance Policy)</h3><p className="text-xs text-slate-600">초기 제안 09:00–18:00, 월–금. PI가 저장하기 전까지 지각·조퇴·결근 자동 분류를 적용하지 않습니다. 현재 기준은 당일 상황판에 적용됩니다.</p><div className="grid grid-cols-2 gap-2"><label className="text-sm">출근 기준 (Start)<input type="time" required className={field} value={start} onChange={e=>setStart(e.target.value)}/></label><label className="text-sm">퇴근 기준 (End)<input type="time" required className={field} value={end} onChange={e=>setEnd(e.target.value)}/></label></div><div className="flex flex-wrap gap-3">{['일 Sun','월 Mon','화 Tue','수 Wed','목 Thu','금 Fri','토 Sat'].map((v,i)=><label key={i} className="text-sm"><input type="checkbox" checked={days.includes(i)} onChange={e=>setDays(a=>e.target.checked?[...a,i]:a.filter(x=>x!==i))}/> {v}</label>)}</div><label className="text-sm">공휴일·연구실 휴무일 (Holidays)<textarea className={field} value={holidays} onChange={e=>setHolidays(e.target.value)} placeholder="YYYY-MM-DD, 날짜별 한 줄"/></label><button className={btn} disabled={!enabled||busy}>기준 저장 (Save Policy)</button>{message&&<p role="status" className="text-sm">{message}</p>}</form>
}
export function DailyAttendanceBoard({userUid,isAdmin,enabled,onOpen,selectedDay}){
 const currentDay=useDay(),today=selectedDay||currentDay,now=useClock(),policy=useAttendancePolicy(enabled),dir=useLive(['lab_users'],Boolean(isAdmin&&enabled))
 const members=dir.rows.filter(r=>r.status==='active'),own=auth.currentUser
 return <section className={panel}><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold text-[#72582D]">일일 근태 상황판 · {today}</h2><p className="text-xs text-slate-600">Daily Attendance Board · KST</p></div>{onOpen&&<button className={outline} onClick={onOpen}>근태관리 (Attendance)</button>}</div>{!enabled?<p className="text-sm">접근 설정 필요 (Activation required)</p>:policy.error?<p className="text-sm text-red-700">근태 기준 조회 실패: {policy.error}</p>:!policy.ready?<p className="text-sm">기준 확인 중 (Loading)</p>:<><p className="text-xs text-slate-600">{policy.policy?'기준 '+policy.policy.start+'–'+policy.policy.end:'근무 기준 미설정 · PI 설정 필요'}</p>{isAdmin?(dir.error?<p className="text-sm text-red-700">{dir.error}</p>:!dir.ready?<p>연구실원 조회 중 (Loading)</p>:members.length?members.map(p=><BoardRow key={p.id+today} p={p} day={today} now={now} policy={policy.policy}/>):<p className="text-sm">승인 연구실원 없음 (No members)</p>):<BoardRow key={userUid+today} p={{id:userUid,profile:{name:own?.displayName||'나의 근태 (My Attendance)'}}} day={today} now={now} policy={policy.policy}/>}</>}</section>
}
function BoardRow({p,day,now,policy}){
 const data=useMonth(p.id,day.slice(0,7),true),decision=useAbsence(p.id,day,true),r=data.requests.find(x=>x.id===day),d=effective(data.days.find(x=>x.id===day),r)
 return <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] py-3"><div className="min-w-0"><b className="text-sm break-words">{p.profile?.name||p.email}</b><p className="text-xs text-slate-600">{p.profile?.englishName}</p></div>{data.error||decision.error?<p className="text-xs text-red-700">조회 실패 (Unavailable)</p>:!data.ready||!decision.ready?<p className="text-xs">조회 중 (Loading)</p>:<div className="space-y-1"><StatusTags tags={dayStatus(d,r,day,now,policy,decision.record)}/><p className="text-xs text-slate-600">출근 {timeKST(d?.checkIn)} · 퇴근 {timeKST(d?.checkOut)}</p></div>}</div>
}
// Load each member's monthly records once; aggregate only for the PI calendar.
const countTypes=[['근무','Working'],['퇴근 완료','Checked out'],['지각','Late'],['조퇴','Early leave'],['병가','Sick leave'],['개인휴가','Leave'],['출장','Business trip'],['무단결근','Unauthorized absence'],['외부 실험·분석','External experiment'],['재택 연구','Remote'],['수업·교육','Training'],['기타 부재','Other absence'],['출근 미등록','Not checked in'],['출근 전','Before work'],['결근 확인 필요','Absence review'],['퇴근 미등록','Missing checkout'],['부재·정정 검토 중','Pending'],['정정·부재 검토 중','Pending review'],['미등록 · 기준 미설정','No policy'],['비근무일','Non-working day']]
function MonthlyMemberData({uid,month,onData}){
 const d=useMonth(uid,month,true),a=useLive(['lab_attendance',uid,'months',month,'decisions'],true)
 useEffect(()=>{onData(uid,{days:d.days,requests:d.requests,decisions:a.rows,ready:d.ready&&a.ready,error:d.error||a.error})},[uid,d.days,d.requests,a.rows,d.ready,a.ready,d.error,a.error,onData])
 return null
}
export function useCalendarAttendance(month,isAdmin,enabled){
 const now=useClock(),policy=useAttendancePolicy(enabled&&isAdmin),dir=useLive(['lab_users'],enabled&&isAdmin),[records,setRecords]=useState({})
 const members=dir.rows.filter(r=>r.status==='active'),ids=members.map(r=>r.id)
 const onData=useCallback((uid,data)=>setRecords(old=>({...old,[month+'|'+uid]:data})),[month])
 const rows=ids.map(uid=>records[month+'|'+uid])
 const ready=Boolean(isAdmin&&enabled&&policy.ready&&dir.ready&&rows.every(r=>r?.ready))
 const error=policy.error||dir.error||rows.find(r=>r?.error)?.error||''
 function counts(day){
  if(!ready||day>dateKST())return null
  const out={}
  for(const row of rows){
   const r=row.requests.find(x=>x.id===day),d=effective(row.days.find(x=>x.id===day),r),a=row.decisions.find(x=>x.id===day)
   for(const tag of dayStatus(d,r,day,now,policy.policy,a)){const k=tag.text.split(' (')[0];out[k]=(out[k]||0)+1}
  }
  return out
 }
 function memberTags(uid,day){if(!ready)return [];const row=records[month+'|'+uid];if(!row)return [];const r=row.requests.find(x=>x.id===day);return dayStatus(effective(row.days.find(x=>x.id===day),r),r,day,now,policy.policy,row.decisions.find(x=>x.id===day))}
 return {ready,error,counts,memberTags,members,types:countTypes,memberCount:ids.length,loaders:isAdmin&&enabled?ids.map(uid=><MonthlyMemberData key={month+'|'+uid} uid={uid} month={month} onData={onData}/>):null}
}
function AttendanceHeatmap({month,enabled,onSelect}){
 const a=useCalendarAttendance(month,true,enabled),n=new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).getDate(),days=Array.from({length:Number.isFinite(n)?n:0},(_,i)=>month+'-'+String(i+1).padStart(2,'0'))
 const cell=tags=>{const t=tags.map(x=>x.text).join(' ');if(t.includes('무단결근'))return ['결','#FECACA','#991B1B'];if(/지각|조퇴/.test(t))return ['지','#FDE68A','#92400E'];if(t.includes('출장'))return ['출','#BFDBFE','#1E40AF'];if(/휴가|병가|승인 부재/.test(t))return ['휴','#DDD6FE','#5B21B6'];if(/확인 필요|검토 중|미등록/.test(t)&&!/기준 미설정/.test(t))return ['?','#FDE68A','#92400E'];if(tags.some(x=>x.tone==='green'))return ['근','#BBF7D0','#166534'];return ['–','#E5E7EB','#475569']}
 return <section className={panel}><h3 className="font-semibold">연구실원 월별 근태 현황 (Attendance Heatmap)</h3><p className="text-xs text-slate-500">{month} · PI 전용 · 현재 승인 연구실원 · 셀 선택 시 상세 조회</p>{a.loaders}{a.error?<p className="text-sm text-red-700">조회 실패: {a.error}</p>:!a.ready?<p className="text-sm text-slate-500">근태 조회 중 (Loading)</p>:<div className="overflow-x-auto"><table className="border-separate border-spacing-1 text-xs"><thead><tr><th className="text-left min-w-24">연구원</th>{days.map(d=><th key={d} className="min-w-7">{Number(d.slice(-2))}</th>)}</tr></thead><tbody>{a.members.map(m=><tr key={m.id}><th className="text-left font-medium">{m.profile?.name||m.email}</th>{days.map(d=>{const tags=a.memberTags(m.id,d),[label,bg,color]=cell(tags);return <td key={d}><button type="button" title={d+' '+tags.map(t=>t.text).join(', ')} aria-label={d+' '+tags.map(t=>t.text).join(', ')} onClick={()=>onSelect(m.id,d)} className="w-7 h-7 rounded font-semibold" style={{background:bg,color}}>{label}</button></td>})}</tr>)}</tbody></table>{!a.members.length&&<p>등록 연구실원 없음</p>}</div>}<p className="text-xs text-slate-600">근: 근무/활동 · 지: 지각/조퇴 · 출: 출장 · 휴: 휴가/병가 · 결: 확정 무단결근 · ?: 확인 필요 · –: 기타/예정/비근무</p><p className="text-xs text-slate-500">복수 상태는 우선순위로 표시하며 상세 상태는 셀에서 확인합니다. 무단결근은 PI 확정 기록만 표시합니다.</p></section>
}
function totals(days,requests){
 const keys=new Set([...days.map(d=>d.id),...requests.map(r=>r.id)])
 const list=[...keys].map(k=>{const r=requests.find(x=>x.id===k);return {r,d:effective(days.find(x=>x.id===k),r)}})
 const work=list.filter(x=>x.d?.checkIn&&!(x.r?.kind==='leave'&&x.r.status==='approved'))
 return {work:work.length,external:work.filter(x=>x.d.workType!=='lab').length,leave:list.filter(x=>x.r?.kind==='leave'&&x.r.status==='approved').length,pending:list.filter(x=>x.r?.status==='pending').length,missing:work.filter(x=>!x.d.checkOut).length}
}
function Stats({data}){return <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">{[['기록된 근무일','Work days',data.work],['외부·기타 활동','Non-lab days',data.external],['승인 부재','Approved leave',data.leave],['검토 대기','Pending',data.pending],['퇴근 미등록','Open check-in',data.missing]].map(([k,en,v])=><div key={k} className="rounded-lg border border-[#E4E7EC] bg-[#F6F7F9] p-3"><p className="text-xs font-medium">{k}</p><p className="text-[11px] text-slate-600">{en}</p><p className="mt-1 text-2xl font-bold text-[#72582D]">{v}</p></div>)}</div>}
function Calendar({month,days,requests,selected,onSelect,today}){
 const [y,m]=month.split('-').map(Number),count=new Date(Date.UTC(y,m,0)).getUTCDate(),offset=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7
 return <section className={panel}><h3 className="font-semibold">월별 근태 달력 (Monthly Calendar)</h3><div className="grid grid-cols-7 gap-1">{['월 Mon','화 Tue','수 Wed','목 Thu','금 Fri','토 Sat','일 Sun'].map(s=><p key={s} className="text-center text-[11px] text-slate-600">{s}</p>)}{Array.from({length:offset},(_,i)=><span key={'blank'+i}/>)}{Array.from({length:count},(_,i)=>{const day=month+'-'+String(i+1).padStart(2,'0'),r=requests.find(x=>x.id===day),d=effective(days.find(x=>x.id===day),r),leave=r?.kind==='leave'&&r.status==='approved',bg=leave?'bg-[#F3EBDD]':d?.checkOut?'bg-emerald-50':d?.checkIn?'bg-amber-50':r?.status==='pending'?'bg-amber-50':'bg-white';return <button type="button" key={day} aria-pressed={selected===day} onClick={()=>onSelect(day)} className={'min-h-14 min-w-0 rounded border p-1 text-left '+bg+' '+(selected===day?'border-[#8B6F3D] ring-1 ring-[#8B6F3D]':'border-[#E4E7EC]')}><span className="block text-sm font-medium">{i+1}</span><span className="block break-words text-[10px] leading-tight text-slate-600">{leave?'휴가':d?.checkOut?'완료':d?.checkIn?'출근':r?.status==='pending'?'대기':''}</span></button>})}</div><p className="text-xs text-slate-600">미등록일은 결근으로 자동 판정하지 않습니다. (Unrecorded days are not automatically classified as absence.)</p></section>
}
function RosterRow({p,day,onSelect}){
 const data=useMonth(p.id,day.slice(0,7),true),r=data.requests.find(x=>x.id===day),d=effective(data.days.find(x=>x.id===day),r)
 return <button type="button" onClick={()=>onSelect(p.id)} className="flex w-full flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] py-2 text-left text-sm"><div><b>{p.profile?.name||p.email}</b><p className="text-xs text-slate-600">{p.profile?.englishName}</p></div>{data.error?<span className="text-xs text-red-700">조회 실패</span>:!data.ready?<span className="text-xs">조회 중</span>:<div className="text-right"><p className="font-medium">{labelFor(d,r,day,dateKST())}</p><p className="text-xs text-slate-600">{d?.checkIn?timeKST(d.checkIn)+' – '+timeKST(d.checkOut):''} {d?.workType?workTypes[d.workType]:''}</p></div>}</button>
}
export function AttendanceReference({uid,months,enabled}){
 if(!enabled||!uid)return null
 return <section className={panel}><h3 className="font-semibold">근태 참고자료 (Attendance Reference)</h3>{months.map(m=><ReferenceMonth key={uid+m} uid={uid} month={m}/>)}<p className="text-xs text-slate-600">근태는 연구성과 및 개인 미팅의 참고자료이며 점수나 인건비에 자동 반영되지 않습니다.</p></section>
}
function ReferenceMonth({uid,month}){
 const d=useMonth(uid,month,true),t=totals(d.days,d.requests)
 return <div className="border-b border-[#E4E7EC] pb-2 text-sm"><b>{month}</b>{d.error?<p className="text-xs text-red-700">근태 조회 실패 (Unavailable)</p>:!d.ready?<p className="text-xs">조회 중 (Loading)</p>:<p className="text-xs text-slate-600">근무 기록 {t.work}일 · 외부·기타 {t.external}일 · 승인 부재 {t.leave}일 · 신청 대기 {t.pending}건 · 미종료 {t.missing}건</p>}</div>
}
export default function Attendance({userUid,isAdmin,enabled}){
 const today=useDay(),now=useClock(),policyState=useAttendancePolicy(enabled),[month,setMonth]=useState(dateKST().slice(0,7)),[selected,setSelected]=useState(dateKST),[person,setPerson]=useState(''),[type,setType]=useState('lab'),[note,setNote]=useState(''),[kind,setKind]=useState('leave'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[showRequest,setShowRequest]=useState(false),[reviewNote,setReviewNote]=useState('')
 const dir=useLive(['lab_users'],Boolean(isAdmin&&enabled)),members=dir.rows.filter(r=>r.status==='active')
 const uid=isAdmin?person:userUid,valid=Boolean(uid&&enabled&&/^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(month))
 const data=useMonth(uid,month,valid),current=useMonth(userUid,today.slice(0,7),enabled&&!isAdmin&&!!userUid)
 const todayRecord=current.days.find(x=>x.id===today),todayRequest=current.requests.find(x=>x.id===today),r=data.requests.find(x=>x.id===selected),raw=data.days.find(x=>x.id===selected),d=effective(raw,r),ready=data.ready&&valid
 const decision=useAbsence(uid,selected,valid)
 useEffect(()=>{setShowRequest(false);setReviewNote('');setError('')},[uid,selected])
 async function perform(fn){if(busy||!enabled||!auth.currentUser?.emailVerified)return false;setBusy(true);setError('');try{await fn();return true}catch(e){setError(e.message||'저장 실패 (Save failed)');return false}finally{setBusy(false)}}
 async function clock(out){
  if(isAdmin||!current.ready||dateKST()!==today)return
  if(!out&&type!=='lab'&&!note.trim()){setError('외부 활동 목적을 입력하세요. (Enter activity details.)');return}
  await perform(()=>runTransaction(db,async tx=>{const ref=dayRef(userUid,today.slice(0,7),today),rr=requestRef(userUid,today.slice(0,7),today),s=await tx.get(ref),a=await tx.get(rr);if(a.data()?.status==='approved')throw Error('PI 승인 기록이 있습니다. (Approved request exists.)')
   if(out){if(!s.exists()||s.data().checkOut)throw Error('출근·퇴근 기록을 확인하세요. (Check attendance record.)');tx.update(ref,{checkOut:serverTimestamp()})}
   else {if(s.exists())throw Error('이미 출근 등록되었습니다. (Already checked in.)');tx.set(ref,{date:today,workType:type,note:note.trim(),checkIn:serverTimestamp(),checkOut:null})}
  }))
 }
 async function submitRequest(e){
  e.preventDefault();if(!ready||isAdmin)return;const f=new FormData(e.currentTarget),reason=txt(f,'reason')
  if(!reason||reason.length>1000)return
  const next={date:selected,kind,reason,status:'pending',leaveType:kind==='leave'?txt(f,'leaveType'):'',workType:kind==='correction'?txt(f,'workType'):'',correctedIn:null,correctedOut:null,createdAt:serverTimestamp(),reviewNote:''}
  if(kind==='correction'){
   if(selected>today){setError('미래 날짜 정정은 불가합니다. (No future corrections.)');return}
   const a=txt(f,'in'),b=txt(f,'out');if(!a||!b||a>=b){setError('출퇴근 시간을 확인하세요. (Check times.)');return}
   next.correctedIn=new Date(selected+'T'+a+':00+09:00');next.correctedOut=new Date(selected+'T'+b+':00+09:00')
   if(next.correctedOut>new Date()){setError('미래 시간은 등록할 수 없습니다. (No future times.)');return}
  }
  const ok=await perform(()=>runTransaction(db,async tx=>{const ref=requestRef(uid,month,selected),old=await tx.get(ref);if(old.exists())throw Error('이미 신청 기록이 있습니다. (Request already exists.)');tx.set(ref,next)}))
  if(ok)setShowRequest(false)
 }
 async function review(status){
  if(!isAdmin||!ready||!r||r.status!=='pending')return
  if(!reviewNote.trim()){setError('검토 의견을 입력하세요. (Enter review note.)');return}
  await perform(()=>runTransaction(db,async tx=>{const ref=requestRef(uid,month,selected),snap=await tx.get(ref),day=await tx.get(dayRef(uid,month,selected));if(snap.data()?.status!=='pending')throw Error('신청 상태가 변경되었습니다. (Request changed.)');if(status==='approved'&&r.kind==='leave'&&day.exists())throw Error('출근 기록이 있는 날은 부재 승인 불가. (Attendance exists.)');tx.update(ref,{status,reviewNote:reviewNote.trim(),reviewedAt:serverTimestamp()})}))
 }
 async function decideAbsence(){if(!isAdmin||!ready||!decision.ready||decision.record||d?.checkIn||r?.status==='pending'||r?.status==='approved'||!workday(selected,policyState.policy)||selected>today||(selected===today&&now.toLocaleTimeString('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})<policyState.policy.end))return;if(!reviewNote.trim()){setError('무단결근 확인 사유를 입력하세요. (Enter confirmation reason.)');return}if(!window.confirm('무단결근으로 확정하시겠습니까? (Confirm unauthorized absence?)'))return;await perform(()=>runTransaction(db,async tx=>{const dr=doc(db,'lab_attendance',uid,'months',month,'decisions',selected),a=await tx.get(dayRef(uid,month,selected)),b=await tx.get(requestRef(uid,month,selected)),c=await tx.get(dr);if(a.exists()||['pending','approved'].includes(b.data()?.status)||c.exists())throw Error('기록이 변경되었습니다. (Record changed.)');tx.set(dr,{date:selected,status:'unauthorized',reason:reviewNote.trim(),confirmedAt:serverTimestamp()})}))}
 const active=effective(todayRecord,todayRequest)
 return <section className="space-y-4"><div className="flex gap-3 items-center"><Clock className="h-8 w-8 text-[#8B6F3D]"/><div><h1 className="text-2xl font-bold text-[#72582D]">근태관리</h1><p className="text-sm text-slate-600">Attendance Management · Asia/Seoul</p></div></div>
 {!enabled&&<p className={panel}>Firebase 접근 설정 활성화 필요 (Activate Firebase access).</p>}
 {isAdmin&&enabled&&<AttendanceHeatmap month={month} enabled={enabled} onSelect={(uid,day)=>{setPerson(uid);setSelected(day)}}/>}
 {!isAdmin&&<section className={panel}><h2 className="font-semibold">오늘의 출퇴근 · {today}</h2>{current.error?<p className="text-sm text-red-700">근태 연결 실패: {current.error}</p>:!current.ready?<p>연결 확인 중 (Checking connection)</p>:<><p className="text-2xl font-bold text-[#72582D]">{labelFor(active,todayRequest,today,today)}</p><div className="grid grid-cols-2 gap-3"><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">출근 시간 (Check In)</p><p className="mt-1 text-3xl font-semibold tabular-nums text-slate-900">{timeKST(active?.checkIn)}</p></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">퇴근 시간 (Check Out)</p><p className="mt-1 text-3xl font-semibold tabular-nums text-slate-900">{timeKST(active?.checkOut)}</p></div></div>{!todayRecord&&todayRequest?.status!=='approved'&&<><label className="text-sm">연구활동 유형 (Activity Type)<select className={field} value={type} onChange={e=>setType(e.target.value)}>{Object.entries(workTypes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label className="text-sm">활동 목적 / 장소 (Purpose / Location)<textarea className={field} maxLength={1000} value={note} onChange={e=>setNote(e.target.value)} placeholder="외부활동 시 필수 · 상세 주소 불필요"/></label></>}<div className="grid grid-cols-2 gap-2"><button className={btn+' workspace-clock-button'} disabled={busy||!!todayRecord||todayRequest?.status==='approved'} onClick={()=>clock(false)}><LogIn className="inline h-4 w-4 mr-1"/>출근 (Check In)</button><button className={outline+' workspace-clock-button'} disabled={busy||!todayRecord||!!todayRecord.checkOut||todayRequest?.status==='approved'} onClick={()=>clock(true)}><LogOut className="inline h-4 w-4 mr-1"/>퇴근 (Check Out)</button></div><p className="text-xs text-slate-600">서버 시간으로 기록하며 현장 위치 인증은 적용하지 않습니다. (Server timestamps; no location verification.)</p></>}</section>}
 {isAdmin&&enabled&&policyState.ready&&<PolicyEditor key={policyState.policy?.updatedAt?.seconds||'default'} state={policyState} enabled={enabled}/>}
 {isAdmin&&enabled&&<DailyAttendanceBoard userUid={userUid} isAdmin={isAdmin} enabled={enabled}/>}
 {isAdmin&&enabled&&<section className={panel}><h3 className="font-semibold">연구실원 상세 조회 · {today}</h3><p className="text-xs text-slate-600">Daily Member Attendance · PI Only</p>{members.map(p=><RosterRow key={p.id+today} p={p} day={today} onSelect={id=>{setPerson(id);setMonth(today.slice(0,7));setSelected(today)}}/>)}{!members.length&&<p className="text-sm text-slate-500">승인 연구실원 없음 (No active members)</p>}</section>}
 <div className={panel+' grid gap-2 sm:grid-cols-2'}>{isAdmin&&<label className="text-sm">연구실원 (Member)<select className={field} value={person} onChange={e=>setPerson(e.target.value)}><option value="">선택 (Select)</option>{members.map(p=><option key={p.id} value={p.id}>{p.profile?.name} / {p.profile?.englishName}</option>)}</select></label>}<label className="text-sm">조회 월 (Month)<input type="month" className={field} value={month} min="2000-01" max="2099-12" onChange={e=>{if(e.target.value){setMonth(e.target.value);setSelected(e.target.value+'-01')}}}/></label></div>
 {dir.error&&<p className="text-red-700 text-sm">{dir.error}</p>}{data.error?<p className="text-red-700 text-sm">근태 데이터 조회 실패 (Check Firestore rules): {data.error}</p>:!uid?<p className={panel}>연구실원을 선택하세요. (Select member.)</p>:!ready?<p className={panel}>근태 데이터 연결 확인 중 (Loading attendance).</p>:<>
 <Stats data={totals(data.days,data.requests)}/><Calendar month={month} days={data.days} requests={data.requests} selected={selected} onSelect={setSelected} today={today}/>
 <section className={panel}><h3 className="font-semibold">{selected} · 일별 근태 기록 (Daily Record)</h3><StatusTags tags={dayStatus(d,r,selected,now,policyState.policy,decision.record)}/>{isAdmin&&decision.ready&&!decision.record&&!d?.checkIn&&!['pending','approved'].includes(r?.status)&&workday(selected,policyState.policy)&&selected<=today&&(selected<today||now.toLocaleTimeString('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})>=policyState.policy.end)&&<div className="space-y-2"><textarea className={field} maxLength={1000} placeholder="무단결근 확인 사유 (Confirmation reason)" value={reviewNote} onChange={e=>setReviewNote(e.target.value)}/><button className={outline} disabled={busy} onClick={decideAbsence}>무단결근 확정 (Confirm Absence)</button></div>}{decision.record&&<p className="text-xs text-slate-600">PI 확인: {decision.record.reason}</p>}{d?.checkIn&&<p className="text-sm">출근 {timeKST(d.checkIn)} · 퇴근 {timeKST(d.checkOut)} · {workTypes[d.workType]} {d.corrected?'· PI 정정 승인':''}</p>}{raw?.note&&<p className="text-sm whitespace-pre-wrap break-words">{raw.note}</p>}
 {r&&<div className="rounded-lg border border-[#E4E7EC] p-3 space-y-2 text-sm"><b>{r.kind==='leave'?leaveTypes[r.leaveType]:'근태 정정 (Correction)'} · {states[r.status]}</b><p className="whitespace-pre-wrap break-words">신청 사유: {r.reason}</p>{r.kind==='correction'&&<p>요청 시간: {timeKST(r.correctedIn)} – {timeKST(r.correctedOut)} · {workTypes[r.workType]}</p>}{r.reviewNote&&<p className="whitespace-pre-wrap break-words">PI 의견: {r.reviewNote}</p>}{isAdmin&&r.status==='pending'&&<><textarea className={field} maxLength={1000} placeholder="PI 검토 의견 (Review note)" value={reviewNote} onChange={e=>setReviewNote(e.target.value)}/><div className="flex gap-2"><button className={btn} disabled={busy} onClick={()=>review('approved')}>승인 (Approve)</button><button className={outline} disabled={busy} onClick={()=>review('rejected')}>반려 (Reject)</button></div></>}</div>}
 {!isAdmin&&!r&&<button className={outline} onClick={()=>setShowRequest(v=>!v)}>{showRequest?'취소 (Cancel)':'부재·정정 신청 (Request Leave / Correction)'}</button>}
 {!isAdmin&&!r&&showRequest&&<form onSubmit={submitRequest} className="space-y-2"><label className="text-sm">신청 유형 (Type)<select className={field} value={kind} onChange={e=>setKind(e.target.value)}><option value="leave">부재 신청 (Leave)</option><option value="correction">근태 정정 (Correction)</option></select></label>{kind==='leave'?<label className="text-sm">부재 유형<select name="leaveType" className={field}>{Object.entries(leaveTypes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>:<><label>활동 유형<select name="workType" className={field}>{Object.entries(workTypes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><div className="grid grid-cols-2 gap-2"><label>출근<input name="in" type="time" required className={field}/></label><label>퇴근<input name="out" type="time" required className={field}/></label></div></>}<label className="text-sm">신청 사유 (Reason)<textarea name="reason" required maxLength={1000} className={field} placeholder="병가의 경우 상세 진단정보를 입력하지 마세요."/></label><button className={btn} disabled={busy}>신청 제출 (Submit)</button></form>}</section>
 </>}
 {error&&<p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}</section>
}
