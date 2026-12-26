import PageTitle from './PageTitle'
import {useListSearch,memberFields} from './ListSearch'
import {Hint} from './Guide'
import {displayTerm} from '../services/displayTerm'
import {useEffect,useState,useCallback,useMemo} from 'react'
import {collection,doc,onSnapshot,runTransaction,serverTimestamp,setDoc,writeBatch,getDocsFromServer} from 'firebase/firestore'
import {db,auth} from '../firebase'
import {Clock,LogIn,LogOut} from 'lucide-react'
const panel='workspace-card rounded-xl border border-[#E4E7EC] bg-white p-4 sm:p-5 space-y-3'
const field='block w-full workspace-field rounded-lg border border-[#D9DEE6] bg-white p-2 text-sm'
const btn='workspace-button rounded-lg bg-[#8B6F3D] px-3 py-2 text-sm text-white disabled:opacity-40'
const outline='rounded-lg border border-[#D9DEE6] px-3 py-2 text-sm text-[#72582D] disabled:opacity-40'
const workTypes={lab:'연구실 근무 (Laboratory)',experiment:'외부 실험·분석 (External Experiment)',remote:'재택 연구 (Remote Research)',travel:'학술대회·출장 (Travel)',class:'수업·교육 (Class & Training)'}
const states={cancelled:'취소',pending:'검토 대기 (Pending)',approved:'승인 (Approved)',rejected:'반려 (Rejected)'}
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
 const requests=useMemo(()=>perDay(r.rows),[r.rows])
 return {days:d.rows,requests,ready:d.ready&&r.ready,error:d.error||r.error}
}
const effective=(d,r)=>r?.status==='approved'&&r.kind==='correction'?{...d,checkIn:r.correctedIn,checkOut:r.correctedOut,workType:r.workType,corrected:true}:d
function labelFor(d,r,day,today){
 const leave=currentLeave(r,day,new Date());if(leave&&!d?.checkOut)return leaveText(leave)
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
 const leave=currentLeave(r,day,now)
 if(leave&&!(day===today&&d?.checkOut)&&!(day<today&&d?.checkIn&&!r?.full))return [{text:displayTerm(leaveLabel[leaveInfo(leave).type])+' · '+leaveInfo(leave).hours+'시간 (h)',tone:'gold'}]

 if(absence?.status==='unauthorized'&&!d?.checkIn)return [{text:'무단결근 (Unauthorized Absence)',tone:'red'}]
 if(d?.checkIn){
  const tags=[{text:d.checkOut&&day===today?'퇴근 완료 (Checked Out)':d.workType==='travel'?'출장 (Business Trip)':d.workType!=='lab'?(workTypes[d.workType]||'외부활동 (External activity)'):d.checkOut?'퇴근 완료 (Checked Out)':'근무 (Working)',tone:'green'}]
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
 async function save(e){e.preventDefault();const h=[...new Set(holidays.split(/[\s,]+/).filter(Boolean))];if(start>=end||!days.length||h.length>366||h.some(x=>!/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(x)||!Number.isFinite(Date.parse(x))||new Date(x).toISOString().slice(0,10)!==x)){setMessage('근무시간, 요일, 휴일 날짜를 확인하세요. (Check schedule.)');return}setBusy(true);setMessage('');try{await setDoc(doc(db,'lab_config','attendancePolicy'),{start,end,weekdays:days,holidays:h,updatedAt:serverTimestamp()});setMessage('저장 완료 (Saved)')}catch(e){setMessage('저장 실패 (Save failed): '+(e.code||e.message))}finally{setBusy(false)}}
 return <form onSubmit={save} className={panel}><h3 className="font-semibold">근무 기준 설정 (Attendance Policy)</h3><p className="text-xs text-slate-600">초기 제안 09:00–18:00, 월–금. PI가 저장하기 전까지 지각·조퇴·결근 자동 분류를 적용하지 않습니다. 현재 기준은 당일 상황판에 적용됩니다. (Suggested hours are 09:00–18:00, Mon–Fri. Late arrivals, early departures and absences are classified only after the PI saves the policy.)</p><div className="grid grid-cols-2 gap-2"><label className="text-sm">출근 기준 (Start)<input type="time" required className={field} value={start} onChange={e=>setStart(e.target.value)}/></label><label className="text-sm">퇴근 기준 (End)<input type="time" required className={field} value={end} onChange={e=>setEnd(e.target.value)}/></label></div><div className="flex flex-wrap gap-3">{['일 (Sun)','월 (Mon)','화 (Tue)','수 (Wed)','목 (Thu)','금 (Fri)','토 (Sat)'].map((v,i)=><label key={i} className="text-sm"><input type="checkbox" checked={days.includes(i)} onChange={e=>setDays(a=>e.target.checked?[...a,i]:a.filter(x=>x!==i))}/> {v}</label>)}</div><label className="text-sm">공휴일·연구실 휴무일 (Holidays)<textarea className={field} value={holidays} onChange={e=>setHolidays(e.target.value)} placeholder="YYYY-MM-DD, 날짜별 한 줄 (YYYY-MM-DD, one date per line)"/></label><button className={btn} disabled={!enabled||busy}>기준 저장 (Save Policy)</button>{message&&<p role="status" className="text-sm">{message}</p>}</form>
}
export function DailyAttendanceBoard({userUid,isAdmin,enabled,onOpen,selectedDay}){
 const currentDay=useDay(),today=selectedDay||currentDay,now=useClock(),policy=useAttendancePolicy(enabled),dir=useLive(['lab_users'],Boolean(isAdmin&&enabled))
 const members=dir.rows.filter(r=>r.status==='active'),own=auth.currentUser
 return <section className={panel}><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold text-[#72582D]">일일 근무 상황판 · {today}</h2><p className="text-xs text-slate-600">(Daily Attendance Board · KST)</p></div>{onOpen&&<button className={outline} onClick={onOpen}>근무관리 (Attendance)</button>}</div>{!enabled?<p className="text-sm">접근 설정 필요 (Activation required)</p>:policy.error?<p className="text-sm text-red-700">근무 기준 조회 실패 (Could not load attendance policy): {policy.error}</p>:!policy.ready?<p className="text-sm">기준 확인 중 (Loading)</p>:<><p className="text-xs text-slate-600">{policy.policy?'기준 (Policy) '+policy.policy.start+'–'+policy.policy.end:'근무 기준 미설정 · PI 설정 필요 (PI must set the attendance policy.)'}</p>{isAdmin?(dir.error?<p className="text-sm text-red-700">{dir.error}</p>:!dir.ready?<p>연구실원 조회 중 (Loading)</p>:members.length?members.map(p=><BoardRow key={p.id+today} p={p} day={today} now={now} policy={policy.policy}/>):<p className="text-sm">승인 연구실원 없음 (No members)</p>):<BoardRow key={userUid+today} p={{id:userUid,profile:{name:own?.displayName||'나의 근무 (My Attendance)'}}} day={today} now={now} policy={policy.policy}/>}</>}</section>
}
function BoardRow({p,day,now,policy}){
 const data=useMonth(p.id,day.slice(0,7),true),decision=useAbsence(p.id,day,true),r=data.requests.find(x=>x.id===day),d=effective(data.days.find(x=>x.id===day),r)
 return <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] py-3"><div className="min-w-0"><b className="text-sm break-words">{p.profile?.name||p.email}</b><p className="text-xs text-slate-600">{p.profile?.englishName}</p></div>{data.error||decision.error?<p className="text-xs text-red-700">조회 실패 (Unavailable)</p>:!data.ready||!decision.ready?<p className="text-xs">조회 중 (Loading)</p>:<div className="space-y-1"><StatusTags tags={dayStatus(d,r,day,now,policy,decision.record)}/><p className="text-xs text-slate-600">출근 (Check-in) {timeKST(d?.checkIn)} · 퇴근 (Check-out) {timeKST(d?.checkOut)}</p></div>}</div>
}
// Load each member's monthly records once; aggregate only for the PI calendar.
const countTypes=[['근무','Working'],['퇴근 완료','Checked out'],['지각','Late'],['조퇴','Early leave'],['병가(생리공결)','Sick leave'],['외출','Outing'],['개인휴가','Leave'],['출장','Business trip'],['무단결근','Unauthorized absence'],['외부 실험·분석','External experiment'],['재택 연구','Remote'],['수업·교육','Training'],['기타 부재','Other absence'],['출근 미등록','Not checked in'],['출근 전','Before work'],['결근 확인 필요','Absence review'],['퇴근 미등록','Missing checkout'],['부재·정정 검토 중','Pending'],['정정·부재 검토 중','Pending review'],['미등록 · 기준 미설정','No policy'],['비근무일','Non-working day']]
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
 const cell=tags=>{const t=tags.map(x=>x.text).join(' ');if(t.includes('무단결근'))return ['결','#FECACA','#991B1B'];if(/지각|조퇴/.test(t))return ['지','#FDE68A','#92400E'];if(t.includes('출장'))return ['출','#BFDBFE','#1E40AF'];if(/외출|휴가|병가|승인 부재/.test(t))return ['휴','#DDD6FE','#5B21B6'];if(/확인 필요|검토 중|미등록/.test(t)&&!/기준 미설정/.test(t))return ['?','#FDE68A','#92400E'];if(tags.some(x=>x.tone==='green'))return ['근','#BBF7D0','#166534'];return ['–','#E5E7EB','#475569']}
 return <section className={panel}><h3 className="font-semibold">연구실원 월별 근무 현황 (Attendance Heatmap)</h3><p className="text-xs text-slate-500">{month} · PI 전용 · 현재 승인 연구실원 · 셀 선택 시 상세 조회 (PI only · Active members · Select a cell for details)</p>{a.loaders}{a.error?<p className="text-sm text-red-700">조회 실패 (Could not load): {a.error}</p>:!a.ready?<p className="text-sm text-slate-500">근무 조회 중 (Loading)</p>:<div className="overflow-x-auto"><table className="border-separate border-spacing-1 text-xs"><thead><tr><th className="text-left min-w-24">연구원 (Researcher)</th>{days.map(d=><th key={d} className="min-w-7">{Number(d.slice(-2))}</th>)}</tr></thead><tbody>{a.members.map(m=><tr key={m.id}><th className="text-left font-medium">{m.profile?.name||m.email}</th>{days.map(d=>{const tags=a.memberTags(m.id,d),[label,bg,color]=cell(tags);return <td key={d}><button type="button" title={d+' '+tags.map(t=>t.text).join(', ')} aria-label={d+' '+tags.map(t=>t.text).join(', ')} onClick={()=>onSelect(m.id,d)} className="w-7 h-7 rounded font-semibold" style={{background:bg,color}}>{label}</button></td>})}</tr>)}</tbody></table>{!a.members.length&&<p>등록 연구실원 없음 (No members)</p>}</div>}<p className="text-xs text-slate-600">근: 근무/활동 · 지: 지각/조퇴 · 출: 출장 · 휴: 휴가/병가(생리공결) · 결: 확정 무단결근 · ?: 확인 필요 · –: 기타/예정/비근무 (근 Work · 지 Late / early departure · 출 Trip · 휴 Leave · 결 Unauthorized absence · ? Review · – Other)</p><p className="text-xs text-slate-500">복수 상태는 우선순위로 표시하며 상세 상태는 셀에서 확인합니다. 무단결근은 PI 확정 기록만 표시합니다. (Cells show the highest priority status. Select a cell for details. Absences require PI confirmation.)</p></section>
}
function totals(days,requests){
 const keys=new Set([...days.map(d=>d.id),...requests.map(r=>r.id)])
 const list=[...keys].map(k=>{const r=requests.find(x=>x.id===k);return {r,d:effective(days.find(x=>x.id===k),r)}})
 const work=list.filter(x=>x.d?.checkIn&&!(x.r?.kind==='leave'&&blocksClock(x.r)))
 return {work:work.length,external:work.filter(x=>x.d.workType!=='lab').length,leave:list.filter(x=>x.r?.leaves?.length).length,pending:list.reduce((n,x)=>n+(x.r?.pendingCount||0),0),missing:work.filter(x=>!x.d.checkOut).length}
}
function Stats({data}){return <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">{[['기록된 근무일','Work days',data.work],['외부·기타 활동','Non-lab days',data.external],['승인 부재','Approved leave',data.leave],['검토 대기','Pending',data.pending],['퇴근 미등록','Open check-in',data.missing]].map(([k,en,v])=><div key={k} className="rounded-lg border border-[#E4E7EC] bg-[#F6F7F9] p-3"><p className="text-xs font-medium">{k}</p><p className="text-[11px] text-slate-600">({en})</p><p className="mt-1 text-2xl font-bold text-[#72582D]">{v}</p></div>)}</div>}
function Calendar({month,days,requests,selected,onSelect,today}){
 const [y,m]=month.split('-').map(Number),count=new Date(Date.UTC(y,m,0)).getUTCDate(),offset=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7
 return <section className={panel}><h3 className="font-semibold">월별 근무 달력 (Monthly Calendar)</h3><div className="grid grid-cols-7 gap-1">{['월 (Mon)','화 (Tue)','수 (Wed)','목 (Thu)','금 (Fri)','토 (Sat)','일 (Sun)'].map(s=><p key={s} className="text-center text-[11px] text-slate-600">{s}</p>)}{Array.from({length:offset},(_,i)=><span key={'blank'+i}/>)}{Array.from({length:count},(_,i)=>{const day=month+'-'+String(i+1).padStart(2,'0'),r=requests.find(x=>x.id===day),d=effective(days.find(x=>x.id===day),r),leave=r?.kind==='leave'&&r.status==='approved',bg=leave?'bg-[#F3EBDD]':d?.checkOut?'bg-emerald-50':d?.checkIn?'bg-amber-50':r?.status==='pending'?'bg-amber-50':'bg-white';return <button type="button" key={day} aria-pressed={selected===day} onClick={()=>onSelect(day)} className={'min-h-14 min-w-0 rounded border p-1 text-left '+bg+' '+(selected===day?'border-[#8B6F3D] ring-1 ring-[#8B6F3D]':'border-[#E4E7EC]')}><span className="block text-sm font-medium">{i+1}</span><span className="block break-words text-[10px] leading-tight text-slate-600">{leave?leaveLabel[leaveInfo(r).type]:d?.checkOut?'완료 (Completed)':d?.checkIn?'출근 (Check-in)':r?.status==='pending'?'대기 (Pending)':''}</span></button>})}</div><p className="text-xs text-slate-600">미등록일은 결근으로 자동 판정하지 않습니다. (Unrecorded days are not automatically classified as absence.)</p></section>
}
function RosterRow({p,day,onSelect}){
 const data=useMonth(p.id,day.slice(0,7),true),r=data.requests.find(x=>x.id===day),d=effective(data.days.find(x=>x.id===day),r)
 return <button type="button" onClick={()=>onSelect(p.id)} className="flex w-full flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] py-2 text-left text-sm"><div><b>{p.profile?.name||p.email}</b><p className="text-xs text-slate-600">{p.profile?.englishName}</p></div>{data.error?<span className="text-xs text-red-700">조회 실패 (Load failed)</span>:!data.ready?<span className="text-xs">조회 중 (Loading)</span>:<div className="text-right"><p className="font-medium">{labelFor(d,r,day,dateKST())}</p><p className="text-xs text-slate-600">{d?.checkIn?timeKST(d.checkIn)+' – '+timeKST(d.checkOut):''} {d?.workType?workTypes[d.workType]:''}</p></div>}</button>
}
export function AttendanceReference({uid,months,enabled}){
 if(!enabled||!uid)return null
 return <section className={panel}><h3 className="font-semibold">근무 참고자료 (Attendance Reference)</h3>{months.map(m=><ReferenceMonth key={uid+m} uid={uid} month={m}/>)}<p className="text-xs text-slate-600">근무는 연구성과 및 개인 미팅의 참고자료이며 점수나 인건비에 자동 반영되지 않습니다. (Attendance is for reference only and does not automatically affect scores or stipends.)</p></section>
}
function ReferenceMonth({uid,month}){
 const d=useMonth(uid,month,true),t=totals(d.days,d.requests)
 return <div className="border-b border-[#E4E7EC] pb-2 text-sm"><b>{month}</b>{d.error?<p className="text-xs text-red-700">근무 조회 실패 (Unavailable)</p>:!d.ready?<p className="text-xs">조회 중 (Loading)</p>:<p className="text-xs text-slate-600">근무 기록 (Attendance) {t.work}일 · 외부·기타 (days · External) {t.external}일 · 승인 부재 (days · Approved leave) {t.leave}일 · 신청 대기 (days · Pending) {t.pending}건 · 미종료 (items · Open) {t.missing}건</p>}</div>
}
const quota=15*8
const leaveLabel={vacation:'개인휴가',outing:'외출',travel:'출장',sick:'병가(생리공결)',other:'기타 부재'}
const durationLabel=n=>n<0?'초과 (Over limit) '+durationLabel(-n):[Math.floor(n/8)?Math.floor(n/8)+'일 (d)':'',n%8?n%8+'시간 (h)':''].filter(Boolean).join(' ')||'0시간 (0 hours)'
// Keep the existing request schema. Approval also records the validated hours for attendance rules.
function minutesOf(t){const [h,m]=t.split(':').map(Number);return h*60+m}
function perDay(rows){
 const groups=new Map()
 for(const r of rows){
  if(!['leave','correction'].includes(r.kind))continue
  const key=r.date||r.id
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(r)
 }
 return [...groups].map(([id,list])=>{
  const correction=list.find(x=>x.kind==='correction')
  const leaves=list.filter(x=>x.kind==='leave'&&x.status==='approved')
  const primary=correction||leaves[0]||list.find(x=>x.status==='pending')||list[0]
  return {...primary,id,leaves,pendingCount:list.filter(x=>x.status==='pending').length,
   full:leaves.reduce((n,x)=>n+leaveInfo(x).hours,0)>=8}
 })
}
function currentLeave(r,day,now){
 const leaves=r?.leaves||(r?.status==='approved'&&r.kind==='leave'?[r]:[])
 const at=minutesOf(now.toLocaleTimeString('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}))
 return leaves.find(x=>{
  const {hours,start}=leaveInfo(x),begin=minutesOf(start)
  return day!==dateKST()||r.full||hours>=8||(begin<=at&&at<begin+hours*60)
 })
}
function validateLeave(rows,dates,entry,today){
 const {hours,start,type}=leaveInfo(entry),t=minutesOf(start)
 const active=rows.filter(x=>x.status==='approved'||(entry.status!=='approved'&&x.status==='pending'))
 const balance=leaveTotals(active,today)
 if(['vacation','outing'].includes(type)&&hours*dates.length>balance.remaining-balance.pending)throw Error('신청 가능한 연차 시간을 초과했습니다. (Insufficient leave balance.)')
 for(const date of dates){
  let used=0
  for(const r of active.filter(x=>x.date===date)){
   const prev=leaveInfo(r),s=minutesOf(prev.start)
   used+=prev.hours
   if(s<t+hours*60&&t<s+prev.hours*60)throw Error(date+' · 기존 신청과 시간이 겹칩니다. (Overlaps an existing request.)')
  }
  if(used+hours>8)throw Error(date+' · 하루 최대 8시간까지 가능합니다. (Daily limit is 8 hours.)')
 }
}
const sameReview=(a,b)=>a.reviewedAt?.seconds===b.reviewedAt?.seconds&&a.reviewedAt?.nanoseconds===b.reviewedAt?.nanoseconds
function leaveInfo(r){
 if(r.version===2)return {type:r.leaveType,hours:r.hours,start:r.start,memo:r.reason}
 const match=r.reason?.match(/^\[(휴가|외출|출장|병가|기타) ([1-8])시간 · ([0-2]\d:[0-5]\d)\]\n/)
 const type=r.leaveType==='other'&&match?.[1]==='외출'?'outing':r.leaveType
 return {type,hours:r.hours??Number(match?.[2]||8),start:match?.[3]||'09:00',memo:match?r.reason.slice(match[0].length):r.reason}
}
function leaveText(r){
 const {type,hours,start}=leaveInfo(r)
 return displayTerm(leaveLabel[type])+' · '+(r.version===2||r.reason?.startsWith('[')?start+' · ':'')+hours+'시간 (hours)'
}
const partial=r=>r?.kind==='leave'&&r.status==='approved'&&!r.full&&leaveInfo(r).hours<8
const blocksClock=r=>!!r?.full||r?.status==='approved'&&!partial(r)

function leaveTotals(rows,today){
 const t={vacation:0,outing:0,travel:0,reserved:0,pending:0}
 for(const r of rows){
  const {type,hours}=leaveInfo(r)
  if(r.status==='approved'&&type==='travel')t.travel+=hours
  if(!['vacation','outing'].includes(type))continue
  if(r.status==='pending')t.pending+=hours
  if(r.status!=='approved')continue
  if(r.date>today)t.reserved+=hours
  else t[type]+=hours
 }
 t.used=t.vacation+t.outing
 t.remaining=quota-t.used-t.reserved
 return t
}
function LeaveFields({record,day,year}){
 const initial=record?leaveInfo(record):{type:'vacation',start:'09:00',hours:8,memo:''}
 return <>
  <label>사용일자 (Date)<input name="date" type="date" className={field} min={year+'-01-01'} max={year+'-12-31'} defaultValue={record?.date||day} required/></label>
  <label>유형 (Type)<Hint id="balance"/><select name="type" className={field} defaultValue={initial.type}>{Object.entries(leaveLabel).map(([k,v])=><option value={k} key={k}>{displayTerm(v)}</option>)}</select></label>
  <label>시작 시각 (Start time)<input className={field} type="time" name="start" defaultValue={initial.start} required/></label>
  <label>신청 시간 (Hours)<Hint id="hours"/><select name="hours" className={field} defaultValue={initial.hours}>{Array.from({length:8},(_,i)=><option key={i} value={i+1}>{i+1}시간 (hours){i===7?' (1일) (1 day)':''}</option>)}</select></label>
  <label className="sm:col-span-2 lg:col-span-4">사유 (Reason)<textarea name="memo" className={field} required maxLength={970} defaultValue={initial.memo} placeholder="신청 사유를 입력하세요. 민감한 건강정보는 제외하세요. (Enter a reason without sensitive health details.)"/></label>
 </>
}
function LeaveBoard({policy,initialUid,reviewItem,onReviewReady,isAdmin,userUid,members,today,year,setYear,dir}){
 const [parts,setParts]=useState({}),[filter,choose]=useState(initialUid||''),[edit,setEdit]=useState(null)
 const [busy,setBusy]=useState(false),[message,notify]=useState(''),[error,fail]=useState('')
 const people=isAdmin?members.map(m=>({id:m.id,name:m.profile?.name||m.profile?.englishName||m.email||m.id})):[{id:userUid,name:'내 연차 (My leave)'}]
 const ids=JSON.stringify(people.map(p=>p.id).sort())
 useEffect(()=>{
  let live=true
  const stops=JSON.parse(ids).flatMap(uid=>Array.from({length:12},(_,i)=>{
   const m=year+'-'+String(i+1).padStart(2,'0'),key=uid+'/'+m
   const put=value=>{if(live)setParts(prev=>({...prev,[key]:value}))}
   return onSnapshot(collection(db,'lab_attendance',uid,'months',m,'requests'),{includeMetadataChanges:true},s=>{
    if(!s.metadata.fromCache&&!s.metadata.hasPendingWrites)put(s.docs.map(d=>({...d.data(),id:d.id,date:d.data().date||d.id,uid})).filter(r=>r.kind==='leave'))
   },()=>put(null))
  }))
  return ()=>{live=false;stops.forEach(stop=>stop())}
 },[ids,year])
 const data=people.map(p=>{
  const batches=Array.from({length:12},(_,i)=>parts[p.id+'/'+year+'-'+String(i+1).padStart(2,'0')])
  const rows=batches.flatMap(a=>a||[])
  return {...p,rows,invalid:batches.includes(null),ready:batches.every(Array.isArray),...leaveTotals(rows,today)}
 })
 const ready=(!isAdmin||dir.ready)&&data.every(p=>p.ready)
 const rows=data.filter(p=>!filter||p.id===filter).flatMap(p=>p.rows.map(r=>({...r,name:p.name}))).sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending')||b.date.localeCompare(a.date))
 const total=k=>data.reduce((n,p)=>n+p[k],0)
 async function save(e,record){
  e.preventDefault()
  if(!ready||busy||(!isAdmin&&record)||(isAdmin&&!record))return
  const form=e.currentTarget,f=new FormData(form)
  const uid=record?.uid||userUid,date=txt(f,'date'),type=txt(f,'type'),hours=Number(f.get('hours')),start=txt(f,'start'),memo=txt(f,'memo')
  const status=record?txt(f,'status'):'pending'
  notify('');fail('')
  if(!record&&(txt(f,'until')&&txt(f,'until')!==date&&policy===undefined))return fail('근무 기준 조회 후 다시 시도하세요. (Wait for the attendance policy and try again.)')
  if(!memo||!start||!date.startsWith(year+'-')||!Number.isInteger(hours)||hours<1||hours>8||Number(start.slice(0,2))*60+Number(start.slice(3))+hours*60>1440)return fail('날짜, 당일 사용 시간과 사유를 확인하세요. (Check the date, hours and reason.)')
  const person=data.find(p=>p.id===uid)
  if(!person)return fail('연구실원 정보를 확인하세요. (Check member details.)')
  const until=record?date:txt(f,'until')||date
  if(until<date||!until.startsWith(year+'-'))return fail('같은 연도 내 종료일을 확인하세요. (Choose an end date in the same year.)')
  const dates=[]
  for(let d=date;d<=until;){
   if(d===date&&date===until||workday(d,policy||defaultPolicy))dates.push(d)
   const next=new Date(d+'T00:00:00Z');next.setUTCDate(next.getUTCDate()+1);d=next.toISOString().slice(0,10)
  }
  if(!dates.length||dates.length>31)return fail('한 번에 근무일 1~31일을 선택하세요. (Select 1–31 working days.)')
  const endMin=minutesOf(start)+60*hours
  const end=String(Math.floor(endMin/60)).padStart(2,'0')+':'+String(endMin%60).padStart(2,'0')
  const patch={date,kind:'leave',leaveType:type,reason:memo,start,end,hours,status,version:2}
  const refFor=(date,id)=>requestRef(uid,date.slice(0,7),id)
  if(!record&&until!==date&&!window.confirm(dates.length+'일, 총 (days, total) '+hours*dates.length+'시간을 신청합니다. 대상일 (hours requested. Dates) '+dates.join(', ')))return
  setBusy(true)
  try{
   if(!record){
    validateLeave(person.rows,dates,patch,today)
    const batch=writeBatch(db),batchId=crypto.randomUUID()
    for(const d of dates)batch.set(refFor(d,'leave-'+batchId+'-'+d),{...patch,date:d,createdAt:serverTimestamp(),reviewNote:''})
    await batch.commit()
   }else{
    await runTransaction(db,async tx=>{
     const version=doc(db,'lab_attendance',uid,'years',year)
     const lock=await tx.get(version)
     const ref=refFor(record.date,record.id),snap=await tx.get(ref)
     if(!snap.exists()||snap.data().kind!=='leave'||snap.data().status!==record.status||snap.data().reason!==record.reason||!sameReview(snap.data(),record))throw Error('신청이 변경되었습니다. 다시 열어 주세요. (Request changed. Reopen it.)')
     const snapshots=await Promise.all(Array.from({length:12},(_,i)=>getDocsFromServer(collection(db,'lab_attendance',uid,'months',year+'-'+String(i+1).padStart(2,'0'),'requests'))))
     const others=snapshots.flatMap(s=>s.docs.filter(x=>x.ref.path!==ref.path&&x.data().kind==='leave').map(x=>x.data()))
     if(!['rejected','cancelled'].includes(status)){
      validateLeave(others,[date],patch,today)
      if((await tx.get(doc(db,'lab_attendance',uid,'months',date.slice(0,7),'decisions',date))).exists())throw Error('결근 확정 기록이 있습니다. (Absence already confirmed.)')
     }
     const coverage=[]
     for(const d of new Set([record.date,date])){
      const total=others.filter(r=>r.date===d&&r.status==='approved').reduce((n,r)=>n+leaveInfo(r).hours,0)+(d===date&&status==='approved'?hours:0)
      if(total>=8){
       const clock=await tx.get(dayRef(uid,d.slice(0,7),d)),correction=await tx.get(refFor(d,d))
       if(clock.exists()||correction.data()?.kind==='correction'&&correction.data()?.status==='approved')throw Error('출근 기록이 있으면 전일 부재를 승인할 수 없습니다. (Cannot approve full-day leave with a check-in.)')
      }
      coverage.push([refFor(d,'coverage-'+d),{kind:'coverage',date:d,hours:total}])
     }
     const target=refFor(date,record.id.startsWith('leave-')?record.id:'leave-legacy-'+record.id)
     if(target.path!==ref.path){
      if((await tx.get(target)).exists())throw Error('기존 신청과 충돌합니다. (Conflicting request.)')
      tx.delete(ref)
     }
     tx.set(target,{...snap.data(),...patch,reviewedAt:serverTimestamp(),reviewedBy:auth.currentUser.uid,reviewNote:txt(f,'reviewNote')})
     for(const [ref,data] of coverage)tx.set(ref,data)
     tx.set(version,{revision:(lock.data()?.revision||0)+1,updatedAt:serverTimestamp()},{merge:true})
    })
   }

   if(!record)form.reset()
   setEdit(null);notify(record?'PI 검토 내용을 저장했습니다. (PI review saved.)':'신청했습니다. 이후 수정은 PI에게 요청하세요. (Submitted. Ask the PI for changes.)')
  }catch(err){fail(err.code==='permission-denied'?'신청 권한 또는 시간제 근무 규칙 게시 여부를 확인하세요. (Check access or the hourly leave rules.)':err.message||'저장하지 못했습니다. (Could not save.)')}finally{setBusy(false)}
 }
 const day=year===today.slice(0,4)?today:year+'-01-01'
 const formClass='grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4 rounded-xl bg-slate-50 p-4'
 return <section className={panel}>
  <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold text-[#72582D]">{isAdmin?'전체 휴가 사용 현황 (Lab leave summary)':'휴가 · 외출 · 출장 신청 (Request leave, outing or travel)'}</h2>
   <select aria-label="연차 기준 연도 (Leave year)" className={outline} value={year} disabled={busy} onChange={e=>setYear(e.target.value)}>{Array.from({length:Math.min(100,Number(today.slice(0,4))-1998)},(_,i)=>Number(today.slice(0,4))+1-i).map(y=><option key={y} value={y}>{y}년</option>)}</select>
  </div>
  <p className="text-sm text-slate-600">1인당 연 15일(120시간) · 휴가와 외출은 합산 8시간당 1일 차감합니다. 출장·병가(생리공결)·기타 부재는 제외합니다. (15 days or 120 hours per year. Every 8 hours of annual leave and outings count as one day. Business trips, sick leave and other absences are excluded.)</p>
  {data.some(p=>p.invalid)||isAdmin&&dir.error?<p role="alert">연간 자료를 불러오지 못했습니다. 권한과 연결을 확인하세요. (Could not load annual data. Check access and connection.)</p>:!ready?<p>연간 신청 내역 조회 중… (Loading annual requests…)</p>:!data.length?<p>활성 연구실원이 없습니다. (No active members.)</p>:<>
   <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{[['사용 (Used)','used'],['사용 예정 (Scheduled)','reserved'],['승인 대기 (Awaiting approval)','pending'],['잔여 (Remaining)','remaining']].map(([label,k])=><div key={k} className="rounded-lg border p-3"><p className="text-xs text-slate-600">{label}</p><b className="text-lg">{durationLabel(total(k))}</b><p className="text-xs">{total(k)}시간 (hours)</p></div>)}</div>
   <p className="text-xs text-slate-600">잔여 시간은 승인된 예정분을 차감한 값입니다. 시간 정보가 없는 기존 휴가는 8시간으로 계산합니다. (Remaining hours exclude approved future leave. Older entries without hours count as 8 hours.)</p>
   <div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-sm text-right"><thead><tr>{['연구원 (Researcher)','휴가 (Leave)','외출 (Outing)','사용 합계 (Total used)','사용 예정 (Scheduled)','대기 (Pending)','잔여 (Remaining)','출장 (Business trip)'].map(h=><th key={h} className="p-2 bg-slate-50">{h}</th>)}</tr></thead>
    <tbody>{data.map(p=><tr key={p.id} className="border-b"><th className="p-2">{p.name}</th>{['vacation','outing','used','reserved','pending','remaining','travel'].map(k=><td key={k} className="p-2 tabular-nums">{p[k]}시간 (hours)</td>)}</tr>)}</tbody>
   </table></div>
   {!isAdmin&&<form className={formClass} onSubmit={e=>save(e,null)}><LeaveFields day={day} year={year}/><label>종료일 (여러 날 신청 시) (End date for multiple days)<input className={field} type="date" name="until" min={year+"-01-01"} max={year+"-12-31"}/></label>
    <p className="sm:col-span-2 lg:col-span-3">같은 날에는 시간대가 겹치지 않게 신청하세요. 기간 신청은 근무일별로 나누어 승인합니다. 저장 후 PI만 수정할 수 있습니다. (Times cannot overlap. Each working day is reviewed separately. Only the PI can edit after submission.)</p><button className={btn} disabled={busy}>신청 제출 (Submit request)</button></form>}
   <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">신청 내역 (Requests) · {rows.length}건</h3>
    {isAdmin&&<select aria-label="휴가 조회 연구원 (Filter by researcher)" className={outline} disabled={busy} value={filter} onChange={e=>{choose(e.target.value);setEdit(null)}}><option value="">전체 연구원 (All researchers)</option>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>}
   </div>
   {message&&<p role="status" className="text-sm text-green-800">{message}</p>}
   {rows.map(r=><article {...(reviewItem?.kind==='leave'&&r.uid===reviewItem.uid&&r.id===reviewItem.key&&r.date===reviewItem.date?{ref:onReviewReady,tabIndex:-1,'data-review-target':true}:{})} key={r.uid+r.id+r.date} className="rounded-lg border p-3 space-y-2 text-sm">
    <div className="flex flex-wrap gap-2 items-center"><b>{r.name} · {r.date}</b><span>{leaveText(r)}</span><b className="text-[#72582D]">{states[r.status]}</b>
    {isAdmin&&<button className={outline+' ml-auto'} disabled={busy} onClick={()=>{setEdit(r);fail('');notify('')}}>수정 · 승인 / 반려 (Edit, approve or decline)</button>}</div>
    <p className="break-words">{leaveInfo(r).memo}</p>{r.reviewNote&&<p className="break-words">PI 의견 (PI comments) · {r.reviewNote}</p>}
    {isAdmin&&edit?.uid===r.uid&&edit.id===r.id&&edit.date===r.date&&<form className={formClass} onSubmit={e=>save(e,edit)}>
     <LeaveFields record={edit} year={year}/>
     <label>처리 상태 (Status)<select className={field} name="status" defaultValue={edit.status}>{Object.entries(states).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
     <label className="lg:col-span-3">PI 의견 (PI comments)<input className={field} name="reviewNote" maxLength={1000} defaultValue={edit.reviewNote}/></label>
     <button className={btn} disabled={busy}>검토 저장 (Save review)</button><button type="button" disabled={busy} className={outline} onClick={()=>setEdit(null)}>취소 (Cancel)</button>
     {error&&<p className="text-red-700 sm:col-span-2" role="alert">{error}</p>}
    </form>}
   </article>)}
   {error&&!edit&&<p className="text-red-700" role="alert">{error}</p>}
  </>}
 </section>
}
export default function Attendance({userUid,isAdmin,enabled,initialUid='',initialDate='',reviewItem,onReviewReady}){
 const today=useDay(),now=useClock(),policyState=useAttendancePolicy(enabled),[month,setMonth]=useState((initialDate||dateKST()).slice(0,7)),[selected,setSelected]=useState(initialDate||dateKST()),[person,setPerson]=useState(initialUid),[type,setType]=useState('lab'),[note,setNote]=useState(''),[year,setYear]=useState((initialDate||today).slice(0,4)),kind='correction',[busy,setBusy]=useState(false),[error,setError]=useState(''),[showRequest,setShowRequest]=useState(false),[reviewNote,setReviewNote]=useState('')
 const dir=useLive(['lab_users'],Boolean(isAdmin&&enabled)),members=dir.rows.filter(r=>r.status==='active')
 const rosterSearch=useListSearch()
 const rosterMatches=rosterSearch.filter(members,memberFields)
 const uid=isAdmin?person:userUid,valid=Boolean(uid&&enabled&&/^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(month))
 const data=useMonth(uid,month,valid),current=useMonth(userUid,today.slice(0,7),enabled&&!isAdmin&&!!userUid)
 const todayRecord=current.days.find(x=>x.id===today),todayRequest=current.requests.find(x=>x.id===today),r=data.requests.find(x=>x.id===selected),raw=data.days.find(x=>x.id===selected),d=effective(raw,r),ready=data.ready&&valid
 const decision=useAbsence(uid,selected,valid)
 useEffect(()=>{setShowRequest(false);setReviewNote('');setError('')},[uid,selected])
 async function perform(fn){if(busy||!enabled||!auth.currentUser?.emailVerified)return false;setBusy(true);setError('');try{await fn();return true}catch(e){setError(e.message||'저장 실패 (Save failed)');return false}finally{setBusy(false)}}
 async function clock(out){
  if(isAdmin||!current.ready||dateKST()!==today)return
  if(!out&&type!=='lab'&&!note.trim()){setError('외부 활동 목적을 입력하세요. (Enter activity details.)');return}
  await perform(()=>runTransaction(db,async tx=>{const ref=dayRef(userUid,today.slice(0,7),today),rr=requestRef(userUid,today.slice(0,7),today),s=await tx.get(ref),a=await tx.get(rr);const coverage=await tx.get(requestRef(userUid,today.slice(0,7),'coverage-'+today));if(coverage.data()?.hours>=8||blocksClock(a.data()))throw Error('PI 승인 기록이 있습니다. (Approved request exists.)')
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
  await perform(()=>runTransaction(db,async tx=>{const ref=requestRef(uid,month,selected),snap=await tx.get(ref),day=await tx.get(dayRef(uid,month,selected));if(snap.data()?.status!=='pending')throw Error('신청 상태가 변경되었습니다. (Request changed.)');if(status==='approved'&&(await tx.get(requestRef(uid,month,'coverage-'+selected))).data()?.hours>=8)throw Error('전일 부재일입니다. (Full-day absence.)');if(status==='approved'&&r.kind==='leave'&&leaveInfo(r).hours===8&&day.exists())throw Error('출근 기록이 있는 날은 부재 승인 불가. (Attendance exists.)');tx.update(ref,{...(r.kind==='leave'?{hours:leaveInfo(r).hours}:{}),status,reviewNote:reviewNote.trim(),reviewedAt:serverTimestamp()})}))
 }
 async function decideAbsence(){if(!isAdmin||!ready||!decision.ready||decision.record||r?.full||r?.pendingCount||r?.leaves?.length||d?.checkIn||r?.status==='pending'||r?.status==='approved'||!workday(selected,policyState.policy)||selected>today||(selected===today&&now.toLocaleTimeString('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})<policyState.policy.end))return;if(!reviewNote.trim()){setError('무단결근 확인 사유를 입력하세요. (Enter confirmation reason.)');return}if(!window.confirm('무단결근으로 확정하시겠습니까? (Confirm unauthorized absence?)'))return;await perform(()=>runTransaction(db,async tx=>{const dr=doc(db,'lab_attendance',uid,'months',month,'decisions',selected),a=await tx.get(dayRef(uid,month,selected)),b=await tx.get(requestRef(uid,month,selected)),c=await tx.get(dr);if(a.exists()||['pending','approved'].includes(b.data()?.status)||c.exists())throw Error('기록이 변경되었습니다. (Record changed.)');tx.set(dr,{date:selected,status:'unauthorized',reason:reviewNote.trim(),confirmedAt:serverTimestamp()})}))}
 const active=effective(todayRecord,todayRequest)
 return <section className="space-y-4"><PageTitle page={isAdmin?"teamAttendance":"attendance"}/>
 {!enabled&&<p className={panel}>Firebase 접근 설정 활성화 필요 (Activate Firebase access).</p>}
 {!isAdmin&&<section className={panel}><h2 className="font-semibold">오늘의 출퇴근 (Today’s attendance) · {today}</h2>{current.error?<p className="text-sm text-red-700">근무 연결 실패 (Connection failed): {current.error}</p>:!current.ready?<p>연결 확인 중 (Checking connection)</p>:<><p className="text-2xl font-bold text-[#72582D]">{labelFor(active,todayRequest,today,today)}</p><div className="grid grid-cols-2 gap-3"><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">출근 시간 (Check In)</p><p className="mt-1 text-3xl font-semibold tabular-nums text-slate-900">{timeKST(active?.checkIn)}</p></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">퇴근 시간 (Check Out)</p><p className="mt-1 text-3xl font-semibold tabular-nums text-slate-900">{timeKST(active?.checkOut)}</p></div></div>{!todayRecord&&!blocksClock(todayRequest)&&<><label className="text-sm">연구활동 유형 (Activity Type)<select className={field} value={type} onChange={e=>setType(e.target.value)}>{Object.entries(workTypes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label className="text-sm">활동 목적 / 장소 (Purpose / Location)<textarea className={field} maxLength={1000} value={note} onChange={e=>setNote(e.target.value)} placeholder="외부활동 시 필수 · 상세 주소 불필요 (Required for off-site work. No street address needed.)"/></label></>}<div className="grid grid-cols-2 gap-2"><button className={btn+' workspace-clock-button'} disabled={busy||!!todayRecord||blocksClock(todayRequest)} onClick={()=>clock(false)}><LogIn className="inline h-4 w-4 mr-1"/>출근 (Check In)</button><button className={outline+' workspace-clock-button'} disabled={busy||!todayRecord||!!todayRecord.checkOut||blocksClock(todayRequest)} onClick={()=>clock(true)}><LogOut className="inline h-4 w-4 mr-1"/>퇴근 (Check Out)</button></div><p className="text-xs text-slate-600">서버 시간으로 기록하며 현장 위치 인증은 적용하지 않습니다. (Server timestamps; no location verification.)</p></>}</section>}
 {isAdmin&&enabled&&<DailyAttendanceBoard userUid={userUid} isAdmin={isAdmin} enabled={enabled}/>}
 {isAdmin&&enabled&&<AttendanceHeatmap month={month} enabled={enabled} onSelect={(uid,day)=>{setPerson(uid);setSelected(day)}}/>}
 {enabled&&userUid&&<LeaveBoard reviewItem={reviewItem} onReviewReady={onReviewReady} policy={policyState.ready&&!policyState.error?policyState.policy:undefined} initialUid={initialUid} key={userUid+year+isAdmin} {...{userUid,isAdmin,dir,members,year,setYear,today}}/>}
 {isAdmin&&enabled&&policyState.ready&&<PolicyEditor key={policyState.policy?.updatedAt?.seconds||'default'} state={policyState} enabled={enabled}/>}
 {isAdmin&&enabled&&<section className={panel}><h3 className="font-semibold">연구실원 상세 조회 (Member details) · {today}</h3><p className="text-xs text-slate-600">Daily Member Attendance · PI Only</p>{rosterSearch.controls('근무자 검색 (Find a member)',rosterMatches.length,members.length)}{rosterMatches.map(p=><RosterRow key={p.id+today} p={p} day={today} onSelect={id=>{setPerson(id);setMonth(today.slice(0,7));setSelected(today)}}/>)}{!members.length&&<p className="text-sm text-slate-500">승인 연구실원 없음 (No active members)</p>}</section>}
 <div className={panel+' grid gap-2 sm:grid-cols-2'}>{isAdmin&&<label className="text-sm">연구실원 (Member)<select className={field} value={person} onChange={e=>setPerson(e.target.value)}><option value="">선택 (Select)</option>{members.map(p=><option key={p.id} value={p.id}>{p.profile?.name} / {p.profile?.englishName}</option>)}</select></label>}<label className="text-sm">조회 월 (Month)<input type="month" className={field} value={month} min="2000-01" max="2099-12" onChange={e=>{if(e.target.value){setMonth(e.target.value);setSelected(e.target.value+'-01')}}}/></label></div>
 {dir.error&&<p className="text-red-700 text-sm">{dir.error}</p>}{data.error?<p className="text-red-700 text-sm">근무 데이터 조회 실패 (Check Firestore rules): {data.error}</p>:!uid?<p className={panel}>연구실원을 선택하세요. (Select member.)</p>:!ready?<p className={panel}>근무 데이터 연결 확인 중 (Loading attendance).</p>:<>
 <Stats data={totals(data.days,data.requests)}/><Calendar month={month} days={data.days} requests={data.requests} selected={selected} onSelect={setSelected} today={today}/>
 <section className={panel}><h3 className="font-semibold">{selected} · 일별 근무 기록 (Daily Record)</h3><StatusTags tags={dayStatus(d,r,selected,now,policyState.policy,decision.record)}/>{isAdmin&&decision.ready&&!decision.record&&!r?.pendingCount&&!r?.leaves?.length&&!d?.checkIn&&!['pending','approved'].includes(r?.status)&&workday(selected,policyState.policy)&&selected<=today&&(selected<today||now.toLocaleTimeString('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})>=policyState.policy.end)&&<div className="space-y-2"><textarea className={field} maxLength={1000} placeholder="무단결근 확인 사유 (Confirmation reason)" value={reviewNote} onChange={e=>setReviewNote(e.target.value)}/><button className={outline} disabled={busy} onClick={decideAbsence}>무단결근 확정 (Confirm Absence)</button></div>}{decision.record&&<p className="text-xs text-slate-600">PI 확인 (PI confirmation): {decision.record.reason}</p>}{d?.checkIn&&<p className="text-sm">출근 (Check-in) {timeKST(d.checkIn)} · 퇴근 (Check-out) {timeKST(d.checkOut)} · {workTypes[d.workType]} {d.corrected?'· PI 정정 승인 (Correction approved)':''}</p>}{raw?.note&&<p className="text-sm whitespace-pre-wrap break-words">{raw.note}</p>}
 {r&&<div {...(reviewItem?.kind==='correction'&&uid===reviewItem.uid&&r.id===reviewItem.key&&selected===reviewItem.date?{ref:onReviewReady,tabIndex:-1,'data-review-target':true}:{})} className="rounded-lg border border-[#E4E7EC] p-3 space-y-2 text-sm"><b>{r.kind==='leave'?leaveText(r):'근무 정정 (Correction)'} · {states[r.status]}</b><p className="whitespace-pre-wrap break-words">신청 사유 (Reason): {r.kind==='leave'?leaveInfo(r).memo:r.reason}</p>{r.kind==='correction'&&<p>요청 시간 (Requested time): {timeKST(r.correctedIn)} – {timeKST(r.correctedOut)} · {workTypes[r.workType]}</p>}{r.reviewNote&&<p className="whitespace-pre-wrap break-words">PI 의견 (PI comments): {r.reviewNote}</p>}{isAdmin&&r.kind==='correction'&&r.status==='pending'&&<><textarea className={field} maxLength={1000} placeholder="PI 검토 의견 (Review note)" value={reviewNote} onChange={e=>setReviewNote(e.target.value)}/><div className="flex gap-2"><button className={btn} disabled={busy} onClick={()=>review('approved')}>승인 (Approve)</button><button className={outline} disabled={busy} onClick={()=>review('rejected')}>반려 (Reject)</button></div></>}</div>}
 {!isAdmin&&r?.kind!=='correction'&&!r?.full&&<button className={outline} onClick={()=>setShowRequest(v=>!v)}>{showRequest?'취소 (Cancel)':'근무 정정 신청 (Correction)'}</button>}
 {!isAdmin&&r?.kind!=='correction'&&!r?.full&&showRequest&&<form onSubmit={submitRequest} className="space-y-2"><label>활동 유형 (Activity type)<select name="workType" className={field}>{Object.entries(workTypes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><div className="grid grid-cols-2 gap-2"><label>출근 (Check-in)<input name="in" type="time" required className={field}/></label><label>퇴근 (Check-out)<input name="out" type="time" required className={field}/></label></div><label className="text-sm">신청 사유 (Reason)<textarea name="reason" required maxLength={1000} className={field} placeholder="병가(생리공결)의 경우 상세 진단정보를 입력하지 마세요. (Do not include diagnostic details for sick leave.)"/></label><button className={btn} disabled={busy}>신청 제출 (Submit)</button></form>}</section>
 </>}
 {error&&<p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}</section>
}
