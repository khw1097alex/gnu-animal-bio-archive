import {useEffect,useState} from 'react'
import {collection,doc,onSnapshot,addDoc,runTransaction,serverTimestamp} from 'firebase/firestore'
import {db,auth} from '../firebase'
import {CalendarDays,ChevronLeft,ChevronRight,Plus} from 'lucide-react'
import {DailyAttendanceBoard} from './Attendance'
const panel='rounded-xl border border-[#E6DDD0] bg-white p-4 sm:p-5 space-y-3'
const field='block w-full rounded-lg border border-[#D8CBB5] bg-white p-2 text-sm'
const btn='rounded-lg bg-[#8B6F3D] px-3 py-2 text-sm text-white disabled:opacity-40'
const outline='rounded-lg border border-[#D8CBB5] px-3 py-2 text-sm text-[#72582D] disabled:opacity-40'
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'})
const labels={lab:'연구실 주요 일정 (Lab Event)',experiment:'실험 일정 (Experiment)',meeting:'회의·세미나 (Meeting / Seminar)',training:'교육·학술활동 (Training / Academic)',other:'기타 일정 (Other)'}
const statusLabels={planned:'예정 (Scheduled)',done:'완료 (Completed)',cancelled:'취소 (Cancelled)'}
const shift=(month,n)=>{const [y,m]=month.split('-').map(Number);return new Date(Date.UTC(y,m-1+n,1)).toISOString().slice(0,7)}
function useEvents(month,enabled){
 const [s,setS]=useState({month:'',rows:[],ready:false,error:''})
 useEffect(()=>{setS({month,rows:[],ready:false,error:''});if(!enabled)return
 return onSnapshot(collection(db,'lab_calendar',month,'events'),{includeMetadataChanges:true},snap=>{if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)setS({month,ready:true,error:'',rows:snap.docs.map(d=>({...d.data(),id:d.id}))})},e=>setS({month,rows:[],ready:false,error:e.code||e.message}))
 },[month,enabled]);return enabled&&s.month===month?s:{rows:[],ready:false,error:''}
}
function EventForm({day,existing,isAdmin,busy,onSave,onCancel}){
 const [category,setCategory]=useState(existing?.category||(isAdmin?'lab':'experiment'))
 return <form onSubmit={e=>{e.preventDefault();onSave(new FormData(e.currentTarget),category,existing)}} className="space-y-3 rounded-lg border border-[#E6DDD0] bg-[#FAF8F3] p-3"><h3 className="font-semibold">{existing?'일정 수정 (Edit Event)':'일정 등록 (Add Event)'} · {day}</h3><label className="text-sm">일정 유형 (Type)<select className={field} value={category} onChange={e=>setCategory(e.target.value)}>{Object.entries(labels).filter(([k])=>isAdmin||k==='experiment').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label className="text-sm">일정명 / 실험명 (Title)<input name="title" required maxLength={200} className={field} defaultValue={existing?.title||''}/></label><div className="grid grid-cols-2 gap-2"><label className="text-sm">시작 시간 (Start)<input name="start" type="time" className={field} defaultValue={existing?.start||''}/></label><label className="text-sm">종료 시간 (End)<input name="end" type="time" className={field} defaultValue={existing?.end||''}/></label></div><label className="text-sm">장소 / 장비 (Location / Equipment)<input name="location" maxLength={200} className={field} defaultValue={existing?.location||''}/></label><label className="text-sm">공유할 내용 (Shared Notes)<textarea name="notes" maxLength={1000} className={field} defaultValue={existing?.notes||''} placeholder="민감한 연구자료, 개인정보는 입력하지 마세요."/></label><label className="text-sm">진행 상태 (Status)<select name="status" className={field} defaultValue={existing?.status||'planned'}>{Object.entries(statusLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><div className="flex gap-2"><button className={btn} disabled={busy}>저장 (Save)</button><button type="button" className={outline} onClick={onCancel}>닫기 (Close)</button></div></form>
}
export default function LabCalendar({userUid,isAdmin,enabled,memberName,onOpenAttendance}){
 const [month,setMonth]=useState(today().slice(0,7)),[day,setDay]=useState(today),[editing,setEditing]=useState(null),[adding,setAdding]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const data=useEvents(month,enabled),[y,m]=month.split('-').map(Number),n=new Date(Date.UTC(y,m,0)).getUTCDate(),offset=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7
 const visible=data.rows.filter(x=>x.date===day).sort((a,b)=>(a.start||'').localeCompare(b.start||'')||a.title.localeCompare(b.title))
 const canEdit=x=>isAdmin||x.ownerUid===userUid
 function select(d){setDay(d);setAdding(false);setEditing(null);setError('')}
 function move(m){if(!/^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(m))return;setMonth(m);select(m===today().slice(0,7)?today():m+'-01')}
 async function save(f,category,existing){
  if(!enabled||!data.ready||busy||!auth.currentUser?.emailVerified||(!isAdmin&&category!=='experiment')||(existing&&!canEdit(existing)))return
  const val=k=>String(f.get(k)||'').trim(),title=val('title'),start=val('start'),end=val('end'),location=val('location'),notes=val('notes'),status=val('status')
  if(!title||title.length>200||(end&&(!start||end<=start))){setError('일정명과 시작·종료 시간을 확인하세요. (Check title and times.)');return}
  const payload={date:day,category,title,start,end,location,notes,status,updatedAt:serverTimestamp()}
  setBusy(true);setError('')
  try{
   if(existing){await runTransaction(db,async tx=>{const ref=doc(db,'lab_calendar',month,'events',existing.id),s=await tx.get(ref);if(!s.exists()||(!isAdmin&&s.data().ownerUid!==userUid)||s.data().updatedAt?.seconds!==existing.updatedAt?.seconds||s.data().updatedAt?.nanoseconds!==existing.updatedAt?.nanoseconds)throw Error('일정이 변경되었습니다. 다시 선택하세요. (Event changed.)');tx.update(ref,payload)})}
   else await addDoc(collection(db,'lab_calendar',month,'events'),{...payload,ownerUid:userUid,ownerName:memberName||auth.currentUser.displayName||'Researcher',createdAt:serverTimestamp()})
   setAdding(false);setEditing(null)
  }catch(e){setError('저장 실패 (Save failed): '+(e.code||e.message))}finally{setBusy(false)}
 }
 return <section className="space-y-4"><section className={panel}><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><CalendarDays className="h-6 w-6 text-[#8B6F3D]"/><div><h2 className="font-bold text-[#72582D]">연구실 통합 일정 캘린더</h2><p className="text-xs text-slate-600">Laboratory Calendar · KST</p></div></div><button type="button" className={outline} onClick={()=>move(today().slice(0,7))}>오늘 (Today)</button></div>
 <div className="flex items-center justify-between gap-2"><button type="button" className={outline} onClick={()=>move(shift(month,-1))} aria-label="이전 달 (Previous Month)"><ChevronLeft className="h-4 w-4"/></button><h3 className="text-lg font-semibold">{y}년 {m}월</h3><button type="button" className={outline} onClick={()=>move(shift(month,1))} aria-label="다음 달 (Next Month)"><ChevronRight className="h-4 w-4"/></button></div>
 <div className="flex flex-wrap gap-3 text-xs"><span className="text-[#72582D]">● 연구실 일정 (Lab)</span><span className="text-emerald-800">● 실험 일정 (Experiment)</span><span className="text-slate-500">회색: 취소 (Cancelled)</span></div>
 {data.error?<p className="text-sm text-red-700">일정 조회 실패 (Check Firebase rules): {data.error}</p>:!data.ready?<p className="text-sm">일정 조회 중 (Loading)</p>:null}
 <div className="grid grid-cols-7 gap-1">{['월 Mon','화 Tue','수 Wed','목 Thu','금 Fri','토 Sat','일 Sun'].map(w=><p key={w} className="text-center text-[10px] sm:text-xs text-slate-600">{w}</p>)}{Array.from({length:offset},(_,i)=><div key={'blank'+i}/>)}{Array.from({length:n},(_,i)=>{const d=month+'-'+String(i+1).padStart(2,'0'),events=data.rows.filter(x=>x.date===d&&x.status!=='cancelled').sort((a,b)=>(a.start||'').localeCompare(b.start||''));return <button type="button" key={d} onClick={()=>select(d)} aria-pressed={d===day} className={'min-h-[76px] sm:min-h-[106px] min-w-0 overflow-hidden rounded border p-1 text-left '+(d===day?'border-[#8B6F3D] bg-[#FAF8F3] ring-1 ring-[#8B6F3D]':'border-[#E6DDD0] bg-white')}><span className={'block text-xs font-semibold '+(d===today()?'text-[#8B6F3D] underline':'')}>{i+1}</span>{events.slice(0,2).map(x=><span key={x.id} className={'mt-1 block truncate rounded px-1 py-0.5 text-[10px] '+(x.category==='experiment'?'bg-emerald-50 text-emerald-800':'bg-[#F3EBDD] text-[#72582D]')}>{x.start&&x.start+' '}{x.title}</span>)}{events.length>2&&<span className="block text-[10px] text-slate-500">+{events.length-2}</span>}</button>})}</div>
 </section>
 <section className={panel}><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold text-[#72582D]">{day} · 실험실 일일 상황판</h2><p className="text-xs text-slate-600">Daily Laboratory Board</p></div><button type="button" className={btn} disabled={!data.ready||busy} onClick={()=>{setAdding(true);setEditing(null);setError('')}}><Plus className="inline h-4 w-4"/> {isAdmin?'일정 등록 (Add Event)':'실험 일정 등록 (Add Experiment)'}</button></div>
 {adding&&<EventForm key={day+'new'} day={day} isAdmin={isAdmin} busy={busy} onSave={save} onCancel={()=>setAdding(false)}/>}
 {['lab','experiment'].map(group=><div key={group} className="space-y-2"><h3 className="font-semibold text-sm">{group==='lab'?'연구실 주요 일정 (Lab Events)':'연구원 실험 일정 (Experiments)'}</h3>{visible.filter(x=>(x.category==='experiment')===(group==='experiment')).map(x=><article key={x.id} className="rounded-lg border border-[#E6DDD0] p-3 space-y-1 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><b className="break-words">{x.title}</b><span className="text-xs text-slate-600">{statusLabels[x.status]}</span></div><p className="text-xs text-slate-600">{x.start||'시간 미정 (TBD)'}{x.end?' – '+x.end:''} · {x.ownerName} · {labels[x.category]}</p>{x.location&&<p className="break-words">장소·장비: {x.location}</p>}{x.notes&&<p className="whitespace-pre-wrap break-words">{x.notes}</p>}{canEdit(x)&&<button type="button" className={outline} onClick={()=>{setEditing(x.id);setAdding(false);setError('')}}>수정 (Edit)</button>}{editing===x.id&&<EventForm key={x.id} day={day} existing={x} isAdmin={isAdmin} busy={busy} onSave={save} onCancel={()=>setEditing(null)}/>}</article>)}{data.ready&&!visible.some(x=>(x.category==='experiment')===(group==='experiment'))&&<p className="text-xs text-slate-500">등록 일정 없음 (No events)</p>}</div>)}
 {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}<p className="text-xs text-slate-600">공유 일정은 승인 연구실원에게 공개됩니다. 근태 상세정보는 PI 및 본인만 확인할 수 있습니다.</p></section>
 <DailyAttendanceBoard userUid={userUid} isAdmin={isAdmin} enabled={enabled} selectedDay={day} onOpen={onOpenAttendance}/>
 </section>
}
