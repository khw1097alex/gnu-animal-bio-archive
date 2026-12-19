import {useEffect,useState} from 'react'
import {collection,doc,onSnapshot,runTransaction,serverTimestamp} from 'firebase/firestore'
import {db,auth} from '../firebase'
import {Clock,LogIn,LogOut} from 'lucide-react'
const panel='rounded-xl border border-[#E6DDD0] bg-white p-4 sm:p-5 space-y-3'
const field='block w-full rounded-lg border border-[#D8CBB5] bg-white p-2 text-sm'
const btn='rounded-lg bg-[#8B6F3D] px-3 py-2 text-sm text-white disabled:opacity-40'
const outline='rounded-lg border border-[#D8CBB5] px-3 py-2 text-sm text-[#72582D] disabled:opacity-40'
const workTypes={lab:'연구실 근무 (Laboratory)',experiment:'외부 실험·분석 (External Experiment)',remote:'재택 연구 (Remote Research)',travel:'학술대회·출장 (Travel)',class:'수업·교육 (Class & Training)'}
const leaveTypes={vacation:'개인휴가 (Leave)',sick:'병가 (Sick Leave)',other:'기타 부재 (Other Absence)'}
const states={pending:'검토 대기 (Pending)',approved:'승인 (Approved)',rejected:'반려 (Rejected)'}
const dateKST=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'})
const timeKST=t=>t?.toDate?.().toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false})||'—'
const txt=(f,k)=>String(f.get(k)||'').trim()
function useLive(path,enabled){
 const key=path.join('/'),[state,setState]=useState({key:'',rows:[],ready:false,error:''})
 useEffect(()=>{setState({key,rows:[],ready:false,error:''});if(!enabled)return
 return onSnapshot(collection(db,...path),{includeMetadataChanges:true},s=>{if(!s.metadata.fromCache&&!s.metadata.hasPendingWrites)setState({key,rows:s.docs.map(d=>({...d.data(),id:d.id})),ready:true,error:''})},e=>setState({key,rows:[],ready:false,error:e.code||e.message}))
 },[key,enabled])
 return enabled&&state.key===key?state:{rows:[],ready:false,error:''}
}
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
function totals(days,requests){
 const keys=new Set([...days.map(d=>d.id),...requests.map(r=>r.id)])
 const list=[...keys].map(k=>{const r=requests.find(x=>x.id===k);return {r,d:effective(days.find(x=>x.id===k),r)}})
 const work=list.filter(x=>x.d?.checkIn&&!(x.r?.kind==='leave'&&x.r.status==='approved'))
 return {work:work.length,external:work.filter(x=>x.d.workType!=='lab').length,leave:list.filter(x=>x.r?.kind==='leave'&&x.r.status==='approved').length,pending:list.filter(x=>x.r?.status==='pending').length,missing:work.filter(x=>!x.d.checkOut).length}
}
function Stats({data}){return <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">{[['기록된 근무일','Work days',data.work],['외부·기타 활동','Non-lab days',data.external],['승인 부재','Approved leave',data.leave],['검토 대기','Pending',data.pending],['퇴근 미등록','Open check-in',data.missing]].map(([k,en,v])=><div key={k} className="rounded-lg border border-[#E6DDD0] bg-[#FAF8F3] p-3"><p className="text-xs font-medium">{k}</p><p className="text-[11px] text-slate-600">{en}</p><p className="mt-1 text-2xl font-bold text-[#72582D]">{v}</p></div>)}</div>}
function Calendar({month,days,requests,selected,onSelect,today}){
 const [y,m]=month.split('-').map(Number),count=new Date(Date.UTC(y,m,0)).getUTCDate(),offset=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7
 return <section className={panel}><h3 className="font-semibold">월별 근태 달력 (Monthly Calendar)</h3><div className="grid grid-cols-7 gap-1">{['월 Mon','화 Tue','수 Wed','목 Thu','금 Fri','토 Sat','일 Sun'].map(s=><p key={s} className="text-center text-[11px] text-slate-600">{s}</p>)}{Array.from({length:offset},(_,i)=><span key={'blank'+i}/>)}{Array.from({length:count},(_,i)=>{const day=month+'-'+String(i+1).padStart(2,'0'),r=requests.find(x=>x.id===day),d=effective(days.find(x=>x.id===day),r),leave=r?.kind==='leave'&&r.status==='approved',bg=leave?'bg-[#F3EBDD]':d?.checkOut?'bg-emerald-50':d?.checkIn?'bg-amber-50':r?.status==='pending'?'bg-amber-50':'bg-white';return <button type="button" key={day} aria-pressed={selected===day} onClick={()=>onSelect(day)} className={'min-h-14 min-w-0 rounded border p-1 text-left '+bg+' '+(selected===day?'border-[#8B6F3D] ring-1 ring-[#8B6F3D]':'border-[#E6DDD0]')}><span className="block text-sm font-medium">{i+1}</span><span className="block break-words text-[10px] leading-tight text-slate-600">{leave?'휴가':d?.checkOut?'완료':d?.checkIn?'출근':r?.status==='pending'?'대기':''}</span></button>})}</div><p className="text-xs text-slate-600">미등록일은 결근으로 자동 판정하지 않습니다. (Unrecorded days are not automatically classified as absence.)</p></section>
}
function RosterRow({p,day,onSelect}){
 const data=useMonth(p.id,day.slice(0,7),true),r=data.requests.find(x=>x.id===day),d=effective(data.days.find(x=>x.id===day),r)
 return <button type="button" onClick={()=>onSelect(p.id)} className="flex w-full flex-wrap items-center justify-between gap-2 border-b border-[#E6DDD0] py-2 text-left text-sm"><div><b>{p.profile?.name||p.email}</b><p className="text-xs text-slate-600">{p.profile?.englishName}</p></div>{data.error?<span className="text-xs text-red-700">조회 실패</span>:!data.ready?<span className="text-xs">조회 중</span>:<div className="text-right"><p className="font-medium">{labelFor(d,r,day,dateKST())}</p><p className="text-xs text-slate-600">{d?.checkIn?timeKST(d.checkIn)+' – '+timeKST(d.checkOut):''} {d?.workType?workTypes[d.workType]:''}</p></div>}</button>
}
export function AttendanceReference({uid,months,enabled}){
 if(!enabled||!uid)return null
 return <section className={panel}><h3 className="font-semibold">근태 참고자료 (Attendance Reference)</h3>{months.map(m=><ReferenceMonth key={uid+m} uid={uid} month={m}/>)}<p className="text-xs text-slate-600">근태는 연구성과 및 개인 미팅의 참고자료이며 점수나 인건비에 자동 반영되지 않습니다.</p></section>
}
function ReferenceMonth({uid,month}){
 const d=useMonth(uid,month,true),t=totals(d.days,d.requests)
 return <div className="border-b border-[#E6DDD0] pb-2 text-sm"><b>{month}</b>{d.error?<p className="text-xs text-red-700">근태 조회 실패 (Unavailable)</p>:!d.ready?<p className="text-xs">조회 중 (Loading)</p>:<p className="text-xs text-slate-600">근무 기록 {t.work}일 · 외부·기타 {t.external}일 · 승인 부재 {t.leave}일 · 신청 대기 {t.pending}건 · 미종료 {t.missing}건</p>}</div>
}
export default function Attendance({userUid,isAdmin,enabled}){
 const today=useDay(),[month,setMonth]=useState(dateKST().slice(0,7)),[selected,setSelected]=useState(dateKST),[person,setPerson]=useState(''),[type,setType]=useState('lab'),[note,setNote]=useState(''),[kind,setKind]=useState('leave'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[showRequest,setShowRequest]=useState(false),[reviewNote,setReviewNote]=useState('')
 const dir=useLive(['lab_users'],Boolean(isAdmin&&enabled)),members=dir.rows.filter(r=>r.status==='active')
 const uid=isAdmin?person:userUid,valid=Boolean(uid&&enabled&&/^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(month))
 const data=useMonth(uid,month,valid),current=useMonth(userUid,today.slice(0,7),enabled&&!isAdmin&&!!userUid)
 const todayRecord=current.days.find(x=>x.id===today),todayRequest=current.requests.find(x=>x.id===today),r=data.requests.find(x=>x.id===selected),raw=data.days.find(x=>x.id===selected),d=effective(raw,r),ready=data.ready&&valid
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
 const active=effective(todayRecord,todayRequest)
 return <section className="space-y-4"><div className="flex gap-3 items-center"><Clock className="h-8 w-8 text-[#8B6F3D]"/><div><h1 className="text-2xl font-bold text-[#72582D]">근태관리</h1><p className="text-sm text-slate-600">Attendance Management · Asia/Seoul</p></div></div>
 {!enabled&&<p className={panel}>Firebase 접근 설정 활성화 필요 (Activate Firebase access).</p>}
 {!isAdmin&&<section className={panel}><h2 className="font-semibold">오늘의 출퇴근 · {today}</h2>{current.error?<p className="text-sm text-red-700">근태 연결 실패: {current.error}</p>:!current.ready?<p>연결 확인 중 (Checking connection)</p>:<><p className="text-2xl font-bold text-[#72582D]">{labelFor(active,todayRequest,today,today)}</p><p className="text-sm">출근 (In): {timeKST(active?.checkIn)} · 퇴근 (Out): {timeKST(active?.checkOut)}</p>{!todayRecord&&todayRequest?.status!=='approved'&&<><label className="text-sm">연구활동 유형 (Activity Type)<select className={field} value={type} onChange={e=>setType(e.target.value)}>{Object.entries(workTypes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label className="text-sm">활동 목적 / 장소 (Purpose / Location)<textarea className={field} maxLength={1000} value={note} onChange={e=>setNote(e.target.value)} placeholder="외부활동 시 필수 · 상세 주소 불필요"/></label></>}<div className="grid grid-cols-2 gap-2"><button className={btn} disabled={busy||!!todayRecord||todayRequest?.status==='approved'} onClick={()=>clock(false)}><LogIn className="inline h-4 w-4 mr-1"/>출근 등록 (Check In)</button><button className={outline} disabled={busy||!todayRecord||!!todayRecord.checkOut||todayRequest?.status==='approved'} onClick={()=>clock(true)}><LogOut className="inline h-4 w-4 mr-1"/>퇴근 등록 (Check Out)</button></div><p className="text-xs text-slate-600">서버 시간으로 기록하며 현장 위치 인증은 적용하지 않습니다. (Server timestamps; no location verification.)</p></>}</section>}
 {isAdmin&&enabled&&<section className={panel}><h3 className="font-semibold">전체 연구실원 일별 근태 · {today}</h3><p className="text-xs text-slate-600">Daily Member Attendance · PI Only</p>{members.map(p=><RosterRow key={p.id+today} p={p} day={today} onSelect={id=>{setPerson(id);setMonth(today.slice(0,7));setSelected(today)}}/>)}{!members.length&&<p className="text-sm text-slate-500">승인 연구실원 없음 (No active members)</p>}</section>}
 <div className={panel+' grid gap-2 sm:grid-cols-2'}>{isAdmin&&<label className="text-sm">연구실원 (Member)<select className={field} value={person} onChange={e=>setPerson(e.target.value)}><option value="">선택 (Select)</option>{members.map(p=><option key={p.id} value={p.id}>{p.profile?.name} / {p.profile?.englishName}</option>)}</select></label>}<label className="text-sm">조회 월 (Month)<input type="month" className={field} value={month} min="2000-01" max="2099-12" onChange={e=>{if(e.target.value){setMonth(e.target.value);setSelected(e.target.value+'-01')}}}/></label></div>
 {dir.error&&<p className="text-red-700 text-sm">{dir.error}</p>}{data.error?<p className="text-red-700 text-sm">근태 데이터 조회 실패 (Check Firestore rules): {data.error}</p>:!uid?<p className={panel}>연구실원을 선택하세요. (Select member.)</p>:!ready?<p className={panel}>근태 데이터 연결 확인 중 (Loading attendance).</p>:<>
 <Stats data={totals(data.days,data.requests)}/><Calendar month={month} days={data.days} requests={data.requests} selected={selected} onSelect={setSelected} today={today}/>
 <section className={panel}><h3 className="font-semibold">{selected} · 일별 근태 기록 (Daily Record)</h3><p className="text-sm">{labelFor(d,r,selected,today)}</p>{d?.checkIn&&<p className="text-sm">출근 {timeKST(d.checkIn)} · 퇴근 {timeKST(d.checkOut)} · {workTypes[d.workType]} {d.corrected?'· PI 정정 승인':''}</p>}{raw?.note&&<p className="text-sm whitespace-pre-wrap break-words">{raw.note}</p>}
 {r&&<div className="rounded-lg border border-[#E6DDD0] p-3 space-y-2 text-sm"><b>{r.kind==='leave'?leaveTypes[r.leaveType]:'근태 정정 (Correction)'} · {states[r.status]}</b><p className="whitespace-pre-wrap break-words">신청 사유: {r.reason}</p>{r.kind==='correction'&&<p>요청 시간: {timeKST(r.correctedIn)} – {timeKST(r.correctedOut)} · {workTypes[r.workType]}</p>}{r.reviewNote&&<p className="whitespace-pre-wrap break-words">PI 의견: {r.reviewNote}</p>}{isAdmin&&r.status==='pending'&&<><textarea className={field} maxLength={1000} placeholder="PI 검토 의견 (Review note)" value={reviewNote} onChange={e=>setReviewNote(e.target.value)}/><div className="flex gap-2"><button className={btn} disabled={busy} onClick={()=>review('approved')}>승인 (Approve)</button><button className={outline} disabled={busy} onClick={()=>review('rejected')}>반려 (Reject)</button></div></>}</div>}
 {!isAdmin&&!r&&<button className={outline} onClick={()=>setShowRequest(v=>!v)}>{showRequest?'취소 (Cancel)':'부재·정정 신청 (Request Leave / Correction)'}</button>}
 {!isAdmin&&!r&&showRequest&&<form onSubmit={submitRequest} className="space-y-2"><label className="text-sm">신청 유형 (Type)<select className={field} value={kind} onChange={e=>setKind(e.target.value)}><option value="leave">부재 신청 (Leave)</option><option value="correction">근태 정정 (Correction)</option></select></label>{kind==='leave'?<label className="text-sm">부재 유형<select name="leaveType" className={field}>{Object.entries(leaveTypes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>:<><label>활동 유형<select name="workType" className={field}>{Object.entries(workTypes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><div className="grid grid-cols-2 gap-2"><label>출근<input name="in" type="time" required className={field}/></label><label>퇴근<input name="out" type="time" required className={field}/></label></div></>}<label className="text-sm">신청 사유 (Reason)<textarea name="reason" required maxLength={1000} className={field} placeholder="병가의 경우 상세 진단정보를 입력하지 마세요."/></label><button className={btn} disabled={busy}>신청 제출 (Submit)</button></form>}</section>
 </>}
 {error&&<p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}</section>
}
