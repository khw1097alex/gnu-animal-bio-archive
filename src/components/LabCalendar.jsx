import {useListSearch} from './ListSearch'
import {holidays} from '../services/koreanHolidays'
import {displayTerm} from '../services/displayTerm'
import {createPortal} from 'react-dom'
import {useEffect,useState,useMemo,useRef} from 'react'
import {collection,query,where,doc,getDocFromServer,onSnapshot,addDoc,runTransaction,serverTimestamp} from 'firebase/firestore'
import {db,auth} from '../firebase'
import {projectMetrics} from './WorkspaceVisuals'
import {stageOf} from './ResearchWorkflow'
import {X,Clock,MapPin,ArrowUpRight,FlaskConical,CalendarDays,ChevronLeft,ChevronRight,Plus} from 'lucide-react'
import {useCalendarAttendance} from './Attendance'
function showAttendanceOn(date) {
 const weekday=new Date(date+'T00:00:00Z').getUTCDay()
 return weekday>=1 && weekday<=5 && !holidays[date]
}

function HolidayLabel({date}) {
 const name=holidays[date]
 return name?<p className="mt-2 text-sm font-semibold text-red-700">{name} · 대한민국 공휴일 (KR)</p>:null
}

const panel='workspace-card rounded-xl border border-[#E4E7EC] bg-white p-4 sm:p-5 space-y-3'
const field='block w-full workspace-field rounded-lg border border-[#D9DEE6] bg-white p-2 text-sm'
const btn='workspace-button rounded-lg bg-[#8B6F3D] px-3 py-2 text-sm text-white disabled:opacity-40'
const outline='rounded-lg border border-[#D9DEE6] px-3 py-2 text-sm text-[#72582D] disabled:opacity-40'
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
 return <form onSubmit={e=>{e.preventDefault();onSave(new FormData(e.currentTarget),category,existing)}} className="space-y-3 rounded-lg border border-[#E4E7EC] bg-[#F6F7F9] p-3"><h3 className="font-semibold">{existing?'일정 수정 (Edit Event)':'일정 등록 (Add Event)'} · {day}</h3><label className="text-sm">일정 유형 (Type)<select className={field} value={category} onChange={e=>setCategory(e.target.value)}>{Object.entries(labels).filter(([k])=>isAdmin||k==='experiment').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label className="text-sm">일정명 / 실험명 (Title)<input name="title" required maxLength={200} className={field} defaultValue={existing?.title||''}/></label><div className="grid grid-cols-2 gap-2"><label className="text-sm">시작 시간 (Start)<input name="start" type="time" className={field} defaultValue={existing?.start||''}/></label><label className="text-sm">종료 시간 (End)<input name="end" type="time" className={field} defaultValue={existing?.end||''}/></label></div><label className="text-sm">장소 / 장비 (Location / Equipment)<input name="location" maxLength={200} className={field} defaultValue={existing?.location||''}/></label><label className="text-sm">공유할 내용 (Shared Notes)<textarea name="notes" maxLength={1000} className={field} defaultValue={existing?.notes||''} placeholder="민감한 연구자료, 개인정보는 입력하지 마세요. (Do not enter sensitive research or personal information.)"/></label><label className="text-sm">진행 상태 (Status)<select name="status" className={field} defaultValue={existing?.status||'planned'}>{Object.entries(statusLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><div className="flex gap-2"><button className={btn} disabled={busy}>저장 (Save)</button><button type="button" className={outline} onClick={onCancel}>닫기 (Close)</button></div></form>
}
function DailyAttendance({attendance,day}){
 const groups=new Map(attendance.types.map(([status])=>[status,[]]))
 for(const {id,profile} of attendance.members){
  const name=profile?.name?.trim()||profile?.englishName?.trim()||'이름 미등록 (Unnamed)'
  const statuses=new Set(attendance.memberTags(id,day).map(tag=>tag.text.split(' (')[0]))
  for(const status of statuses){
   if(!groups.has(status))groups.set(status,[])
   groups.get(status).push({id,name})
  }
 }
 const active=[...groups].filter(([,people])=>people.length)
 const empty=[...groups].filter(([,people])=>!people.length)
 return <div className="mt-3 space-y-3">
  <p className="text-xs text-slate-600">승인 연구실원 (Active members) <b>{attendance.members.length}명</b></p>
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
   {active.map(([status,people])=>{
    const tone=['근무','재택 연구','외부 실험·분석'].includes(status)?'border-emerald-200 bg-emerald-50 text-emerald-900':
     /미등록|결근|검토|지각|조퇴/.test(status)?'border-amber-200 bg-amber-50 text-amber-900':'border-slate-200 bg-slate-50 text-slate-800'
    return <section key={status} className={'min-w-0 rounded-xl border p-4 '+tone}>
     <h4 className="flex items-start justify-between gap-2 text-sm font-semibold">
      <span>{displayTerm(status)}</span><span className="whitespace-nowrap text-lg leading-5 tabular-nums">{people.length}명</span>
     </h4>
     <ul className="mt-3 flex flex-wrap gap-2">
      {people.map(({id,name})=><li key={id} className="max-w-full break-words rounded-lg bg-white px-2.5 py-1 text-sm text-slate-800 shadow-sm">{name}</li>)}
     </ul>
    </section>
   })}
  </div>
  {!active.length&&<p className="text-sm">근무 내역 없음 (No attendance records)</p>}
  {empty.length>0&&<details className="text-xs text-slate-600">
   <summary className="cursor-pointer">0명인 항목 (Empty categories) · {empty.length}</summary>
   <div className="mt-2 flex flex-wrap gap-2">{empty.map(([status])=><span key={status} className="rounded bg-slate-50 px-2 py-1">{displayTerm(status)} 0명</span>)}</div>
  </details>}
 </div>
}

function AttendanceCount({label,names,children,className}){
 return <HoverInfo className={className} detail={<>
  <strong className="block mb-1">{label} · {names.length}명</strong>
  {names.join(' · ')||'해당자 없음 (None)'}
 </>}>{children}</HoverInfo>
}

function WorkSummary({attendance,date}){
 if(!attendance.ready||date>today())return null
 const other=new Map(),past=date<today()
 const working=[]
 for(const {id,profile} of attendance.members){
  const name=profile?.name?.trim()||profile?.englishName?.trim()||'이름 미등록 (Unnamed)'
  const tags=attendance.memberTags(id,date).map(t=>t.text.split(' (')[0])
  const key=tags[0]||'미등록'
  if(['근무','외부 실험·분석','재택 연구'].includes(key)||(past&&key==='퇴근 완료'))working.push(name)
  else{
   const label=({'개인휴가':'휴가','미등록 · 기준 미설정':'미등록','부재·정정 검토 중':'검토 중','퇴근 완료':'퇴근','외부 실험·분석':'외부 실험','재택 연구':'재택','수업·교육':'수업'})[key]||key
   if(!other.has(label))other.set(label,[])
   other.get(label).push(name)
  }
 }
 return <span className="mt-1 block border-t border-slate-200 pt-1 text-left leading-tight">
  <AttendanceCount label="근무 (Working)" names={working} className="block font-bold text-[11px] tabular-nums text-slate-800">근무 (Working) {working.length}/{attendance.memberCount}명</AttendanceCount>
  {other.size>0&&<span className="block text-[10px] text-slate-600">({Array.from(other,([k,names],i)=><span key={k}>{i>0?' · ':''}<AttendanceCount label={displayTerm(k)} names={names}>{displayTerm(k)} {names.length}명</AttendanceCount></span>)})</span>}
 </span>
}

function HoverInfo({className,children,detail}){
 const [anchor,show]=useState(null)
 useEffect(()=>{
  if(!anchor)return
  const close=()=>show(null),escape=e=>{if(e.key==='Escape')close()}
  window.addEventListener('scroll',close,true)
  window.addEventListener('resize',close)
  window.addEventListener('keydown',escape)
  return ()=>{window.removeEventListener('scroll',close,true);window.removeEventListener('resize',close);window.removeEventListener('keydown',escape)}
 },[anchor])
 const below=anchor&&anchor.bottom<window.innerHeight/2
 return <span className={className} onClick={()=>show(null)}
  onPointerEnter={e=>{if(e.pointerType==='mouse')show(e.currentTarget.getBoundingClientRect())}} onPointerLeave={()=>show(null)}>
  {children}
  {anchor&&createPortal(<div role="tooltip" className="pointer-events-none fixed rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700 shadow-xl" style={{zIndex:10000,width:'min(320px, 94vw)',left:Math.max(6,Math.min(anchor.left,window.innerWidth-326)),maxHeight:'46vh',overflow:'hidden',overflowWrap:'anywhere',...(below?{top:anchor.bottom+5}:{bottom:window.innerHeight-anchor.top+5})}}>
   {detail}
  </div>,document.body)}
 </span>
}

// Calendar entries share their UUID with the published experiment. Never put
// private project titles into the shared calendar document.
function useExperimentLookup(projects,userUid,isAdmin,rows){
 return useMemo(()=>{
  const scopes=projects.flatMap(project=>(project.subprojects||[]).flatMap((sub,i)=>
   isAdmin||project.pl?.uid===userUid||sub.participantIds?.includes(userUid)
    ?[{project,sub,index:sub.storageIndex??i}]:[]))
  const cache=new Map()
  return event=>{
   if(!event.ownerUid||!event.id||!scopes.length)return Promise.resolve(null)
   if(!cache.has(event.id)){
    const read=async ({project,sub,index})=>{
     const ref=doc(db,'research_projects',project.id,'detail_records',sub.id,'scope',String(index),'records',event.id)
     const snap=await getDocFromServer(ref)
     const record=snap.data()
     if(record?.kind==='experiment'&&record.published===true&&record.date===event.date&&record.ownerUid===event.ownerUid)
      return {core:project.title,sub:sub.title,ref}
     return null
    }
    cache.set(event.id,Promise.all(scopes.map(scope=>read(scope).catch(()=>null))).then(matches=>{
     const found=matches.filter(Boolean)
     if(!found.length)cache.delete(event.id)
     return found.length===1?found[0]:null
    }))
   }
   return cache.get(event.id)
  }
 },[projects,userUid,isAdmin,rows])
}

function ExperimentProject({event,lookup}){
 const [result,setResult]=useState(null)
 useEffect(()=>{
  let active=true
  const timer=setTimeout(()=>lookup(event).then(value=>{if(active)setResult({lookup,event,value})}),120)
  return ()=>{active=false;clearTimeout(timer)}
 },[event,lookup])
 const match=result?.lookup===lookup&&result.event===event?result.value:undefined
 return <div className="my-1 rounded-md bg-emerald-50 px-2 py-1 text-emerald-900">
  {match?<><div className="line-clamp-2"><b>핵심 (Core)</b> · {match.core}</div>
   <div className="line-clamp-2"><b>세부 (Subproject)</b> · {match.sub}</div></>:
   match===undefined?'프로젝트 조회 중 (Loading project…)':'표시할 프로젝트 없음 (No visible project)'}
 </div>
}

const weekdays=['일','월','화','수','목','금','토']
const pad=n=>String(n).padStart(2,'0')
const plusDays=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+86400000*n).toISOString().slice(0,10)
const weekday=d=>new Date(d+'T00:00:00Z').getUTCDay()
const inRange=d=>d>='2000-01-01'&&d<='2099-12-31'
const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5))
const hours=Array.from({length:24},(_,i)=>pad(i)+':00')
const slots=hours.flatMap(t=>[t,t.slice(0,3)+'30'])

// Divide each group of overlapping appointments into parallel columns.
function positionEvents(events){
 const placed=[]
 let group=[],ends=[],until=0
 for(const item of events){
  const start=minutes(item.start)
  const end=Math.min(1440,Math.max(start+24,item.end?minutes(item.end):start+60))
  if(start>=until){group=[];ends=[]}
  const free=ends.findIndex(e=>e<=start)
  const lane=free<0?ends.length:free
  ends[lane]=end
  until=Math.max(until,end)
  const box={item,start,end,lane}
  group.push(box);placed.push(box)
  for(const entry of group)entry.count=ends.length
 }
 return placed
}

function CalendarDetail({event,lookup,openDate,close}){
 const ref=useRef(null)
 useEffect(()=>{const dialog=ref.current;dialog.showModal();return ()=>dialog.close()},[])
 return <dialog ref={ref} aria-labelledby="event-title" className="lc-detail" onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}>
  <div className="space-y-3 p-5">
   <div className="flex items-center justify-between gap-2 text-xs"><span>{labels[event.category]} · {statusLabels[event.status]}</span>
    <button type="button" aria-label="닫기" onClick={close} className="rounded-full p-2 hover:bg-slate-100"><X size={18}/></button></div>
   <h3 id="event-title" className="text-lg font-bold">{event.title}</h3>
   <p>{event.date} ({weekdays[weekday(event.date)]}) · {event.start?[event.start,event.end].filter(Boolean).join(' – ')+' KST':'종일'}</p>
   {event.location&&<p>장소 · {event.location}</p>}
   <p>담당 · {event.ownerName}</p>
   {event.category==='experiment'&&<ExperimentProject event={event} lookup={lookup}/>}
   {event.notes&&<p className="whitespace-pre-wrap border-t pt-3">{event.notes}</p>}
   <button className={outline} type="button" onClick={()=>openDate(event.date)}>일일 상황판에서 보기 →</button>
  </div>
 </dialog>
}

const isPublishedId=id=>/^[a-f0-9-]{36}$/i.test(id)
const clockAt=value=>pad(Math.floor(value/60))+':'+pad(value%60)
const movable=(item,uid,admin)=>admin||(
 item.category==='experiment'&&item.ownerUid===uid&&!isPublishedId(item.id)
)

async function saveMove(item,next,userUid,isAdmin,lookup){
 const linked=isPublishedId(item.id)
 const project=linked?await lookup(item):null
 if(linked&&!project)throw Error('연결된 실험 기록을 확인할 수 없습니다.')
 const from=item.date.slice(0,7),to=next.date.slice(0,7)
 const source=doc(db,'lab_calendar',from,'events',item.id)
 const target=doc(db,'lab_calendar',to,'events',item.id)
 await runTransaction(db,async tx=>{
  if(!auth.currentUser?.emailVerified||auth.currentUser.uid!==userUid||!movable(item,userUid,isAdmin)||(!isAdmin&&from!==to))
   throw Error('이 일정을 이동할 권한이 없습니다.')
  const saved=(await tx.get(source)).data()
  if(!saved||['ownerUid','date','start','end','category','status'].some(k=>saved[k]!==item[k])||
     saved.updatedAt?.seconds!==item.updatedAt?.seconds||saved.updatedAt?.nanoseconds!==item.updatedAt?.nanoseconds)
   throw Error('일정이 변경되었습니다. 다시 확인하세요.')
  if(from!==to&&(await tx.get(target)).exists())throw Error('대상 월에 같은 일정이 이미 있습니다.')
  const change={date:next.date,start:next.start,end:next.end,updatedAt:serverTimestamp()}
  if(project){
   const record=(await tx.get(project.ref)).data()
   if(record?.kind!=='experiment'||!record.published||['ownerUid','date','start','end'].some(k=>record[k]!==item[k]))
    throw Error('연결된 실험 일정이 변경되었습니다. 원본을 확인하세요.')
   tx.update(project.ref,change)
  }
  if(from===to)tx.update(source,change)
  else{
   tx.set(target,{...saved,...change})
   tx.delete(source)
  }
 })
}

function useEventMove({userUid,isAdmin,lookup,ready,scroll,visit,view,month}){
 const gesture=useRef(null),blockClick=useRef(false)
 const [preview,show]=useState(null),[message,notify]=useState(''),[saving,setSaving]=useState(false)
 useEffect(()=>{
  if(!message||saving)return
  const timer=setTimeout(()=>notify(''),4500)
  return ()=>clearTimeout(timer)
 },[message,saving])
 function reset(){
  cancelAnimationFrame(gesture.current?.frame)
  gesture.current=null
  show(null)
 }
 useEffect(()=>{
  const escape=e=>{if(e.key==='Escape')reset()}
  window.addEventListener('keydown',escape)
  window.addEventListener('blur',reset)
  return ()=>{
   window.removeEventListener('keydown',escape)
   window.removeEventListener('blur',reset)
   cancelAnimationFrame(gesture.current?.frame)
  }
 },[])
 function locate(g){
  const cell=document.elementFromPoint(g.x,g.y)?.closest('[data-drop-date]')
  const date=cell?.dataset.dropDate
  if(!date||!inRange(date))return null
  const {item}=g
  let {start,end}=item
  if(!isAdmin&&date.slice(0,7)!==item.date.slice(0,7))return {error:'다른 달로 이동하려면 PI 권한이 필요합니다.'}
  if(cell.classList.contains('lc-track')){
   if(!start)return {error:'종일 일정은 상단 종일 칸으로 옮겨 주세요.'}
   const raw=g.y-cell.getBoundingClientRect().top-g.grab
   const value=Math.abs(raw-minutes(start))<10?minutes(start):Math.max(0,Math.min(1410,Math.round(raw/30)*30))
   const finish=end?value+minutes(end)-minutes(start):null
   if(finish>=1440)return {error:'종료 시간이 다음 날로 넘어갑니다.'}
   start=clockAt(value)
   end=end?clockAt(finish):''
  }
  return {date,start,end}
 }
 function draw(g){
  const next=locate(g)
  if(next||g.next)show(next?{...next,x:g.x,y:g.y,item:g.item}:null)
  g.next=next
 }
 function pan(g){
  if(gesture.current!==g)return
  const pane=scroll.current
  if(!pane)return
  const r=pane.getBoundingClientRect()
  if(g.x>=r.left&&g.x<=r.right&&g.y>=r.top&&g.y<=r.bottom){
   const dx=g.x<r.left+65?-6:g.x>r.right-28?6:0
   const dy=g.y<r.top+pane.querySelector('.lc-head').offsetHeight+20?-6:g.y>r.bottom-30?6:0
   if(dx||dy){pane.scrollBy(dx,dy);draw(g)}
  }
  g.frame=requestAnimationFrame(()=>pan(g))
 }
 function down(e,item){
  if(!e.isPrimary||e.button!==0||gesture.current)return
  blockClick.current=false
  if(!ready||saving||!movable(item,userUid,isAdmin))return
  const el=e.currentTarget
  el.setPointerCapture(e.pointerId)
  gesture.current={id:e.pointerId,item,x:e.clientX,y:e.clientY,grab:e.clientY-el.getBoundingClientRect().top}
 }
 function move(e){
  const g=gesture.current
  if(!g||g.id!==e.pointerId)return
  if(!g.active){
   if(Math.hypot(e.clientX-g.x,e.clientY-g.y)<7)return
   g.active=true;blockClick.current=true;notify('')
   g.frame=requestAnimationFrame(()=>pan(g))
  }
  g.x=e.clientX;g.y=e.clientY
  draw(g)
 }
 async function up(e){
  const g=gesture.current
  if(!g||g.id!==e.pointerId)return
  reset()
  if(!g.active)return
  const item=g.item,next=locate({...g,x:e.clientX,y:e.clientY})
  if(!next)return
  if(next.error)return notify(next.error)
  if(next.date===item.date&&next.start===item.start)return
  setSaving(true);notify('이동 중…')
  try{
   await saveMove(item,next,userUid,isAdmin,lookup)
   if(view==='month'&&!next.date.startsWith(month))visit(next.date)
   notify('이동 완료 · '+next.date+' '+(next.start||'종일'))
  }catch(error){notify('이동 실패 · '+(error.code?'연결과 수정 권한을 확인하세요.':error.message))}
  finally{setSaving(false)}
 }
 function bind(item,open){
  return {
   'data-movable':ready&&!saving&&movable(item,userUid,isAdmin),
   onPointerDown:e=>down(e,item),onPointerMove:move,onPointerUp:up,
   onPointerCancel:reset,onLostPointerCapture:()=>{if(gesture.current)reset()},
   onClick:e=>{if(!e.detail||!blockClick.current)open();blockClick.current=false}
  }
 }
 const hint=preview&&createPortal(<div className="lc-drag" style={{top:Math.max(6,preview.y-56),left:Math.max(6,Math.min(window.innerWidth-234,preview.x-100))}}>
  {preview.error||[preview.date,preview.start||'종일',preview.end&&'– '+preview.end].filter(Boolean).join(' ')}
 </div>,document.body)
 return {bind,preview,message,hint}
}

function CalendarViews({userUid,day,month,data,attendance,isAdmin,enabled,lookup,visit,openDate,onSelectDate,calendarState}){
 const [view,setView]=useState(calendarState?.current?.view||'month')
 const [detail,setDetail]=useState(null)
 const [now,setNow]=useState(()=>new Date())
 const scroll=useRef(null)
 const week=Array.from({length:7},(_,i)=>plusDays(day,i-weekday(day))).filter(inRange)
 const adjacent=view==='week'&&week.find(d=>!d.startsWith(month))?.slice(0,7)
 const extra=useEvents(adjacent||month,enabled&&!!adjacent)
 const rows=[...data.rows,...(adjacent?extra.rows:[])].filter(x=>x.status!=='cancelled').sort((a,b)=>(a.start||'').localeCompare(b.start||''))
 const selected=rows.find(x=>x.id===detail?.id&&x.date===detail.date)
 const ready=data.ready&&(!adjacent||extra.ready)
 const {bind,preview,message,hint}=useEventMove({userUid,isAdmin,lookup,ready,scroll,visit,view,month})
 const drop=d=>({'data-drop-date':d,'data-over':preview?.date===d})
 const [year,num]=month.split('-').map(Number)
 const first=weekday(month+'-01'),length=new Date(Date.UTC(year,num,0)).getUTCDate()
 const dates=view==='week'?week:[day]
 const caption=view==='month'?year+'년 '+num+'월':view==='day'?day:dates[0]+' – '+dates.at(-1).slice(dates[0].slice(0,4)===dates.at(-1).slice(0,4)?5:0)
 const target=n=>view==='month'?(shift(month,n)===current.slice(0,7)?current:shift(month,n)+'-01'):plusDays(day,n*(view==='week'?7:1))
 const time=now.toLocaleTimeString('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
 const current=today()
 useEffect(()=>{const timer=setInterval(()=>setNow(new Date()),60000);return ()=>clearInterval(timer)},[])
 useEffect(()=>{if(calendarState)calendarState.current={day,view}},[day,view,calendarState])
 useEffect(()=>{
  const el=scroll.current
  if(!el)return
  el.scrollTop=7*60
  const column=el.querySelector('[data-focus="true"]')
  if(column)el.scrollLeft=column.offsetLeft-el.clientWidth/2+column.offsetWidth/2
 },[view,day])
 const add=(d,t='')=>onSelectDate(d,true,t)
 const events=d=>rows.filter(x=>x.date===d)
 const chip=(x,style)=> <button key={x.id} type="button" className="lc-chip" data-kind={x.category} data-done={x.status==='done'} style={style}
  title={[x.start,x.title,x.location].filter(Boolean).join(' · ')} {...bind(x,()=>setDetail(x))}>
  {x.start&&<span>{x.start}{style&&x.end?' – '+x.end:''} </span>}{x.title}</button>
 const dateButton=d=><button type="button" className="lc-date" data-weekday={holidays[d]?0:weekday(d)} aria-label={d+' 일일 상황판'} aria-current={d===current?'date':undefined} onClick={()=>openDate(d)}>{Number(d.slice(-2))}</button>
 return <section id="lab-month-detail" className={panel+' lc'}>
  <div className="lc-toolbar">
   <h2 className="flex items-center gap-2 font-bold"><CalendarDays size={19}/>연구실 캘린더 <small>KST</small></h2>
   <div className="lc-period">
    <button type="button" onClick={()=>visit(current)}>오늘</button>
    <button type="button" aria-label="이전" disabled={!inRange(target(-1))} onClick={()=>visit(target(-1))}><ChevronLeft size={16}/></button>
    <strong aria-live="polite">{caption}</strong>
    <button type="button" aria-label="다음" disabled={!inRange(target(1))} onClick={()=>visit(target(1))}><ChevronRight size={16}/></button>
   </div>
   <div className="lc-switch">{[['month','월'],['week','주'],['day','일']].map(([key,name])=><button key={key} type="button" aria-pressed={view===key} onClick={()=>setView(key)}>{name}</button>)}</div>
  </div>
  <div className="lc-guide"><span>연구실 일정</span><span>실험 일정</span><small>일정 끌기 · 이동　빈칸 · 등록　날짜 · 일일 상황판</small></div>
  {hint}
  {message&&<p role="status" className="lc-result">{message}</p>}
  {data.error||extra.error?<p role="alert">일정 조회 실패 · {data.error||extra.error}</p>:!ready&&<p role="status">일정 조회 중…</p>}
  {view==='month'?<div className="lc-month">
   {weekdays.map((w,i)=><div className="lc-label" key={w} data-weekday={i}>{w}</div>)}
   {Array.from({length:Math.ceil((first+length)/7)*7},(_,i)=>{
    const d=plusDays(month+'-01',i-first)
    if(!d.startsWith(month))return <div key={d} className="lc-muted" {...drop(d)}>{Number(d.slice(-2))}</div>
    const list=events(d)
    return <div key={d} className="lc-cell" {...drop(d)} data-today={d===current}>
     <button type="button" className="lc-blank" aria-label={d+' 일정 등록'} disabled={!ready} onClick={()=>add(d)}/>
     <div className="lc-top">{dateButton(d)}{holidays[d]&&<small title={holidays[d]}>{holidays[d]}</small>}</div>
     {list.slice(0,2).map(x=>chip(x))}
     {list.length>2&&<button className="lc-more" type="button" onClick={()=>openDate(d)}>+{list.length-2}건</button>}
     {isAdmin&&showAttendanceOn(d)&&<WorkSummary attendance={attendance} date={d}/>}
    </div>
   })}
  </div>:<div ref={scroll} className="lc-scroll">
   <div className="lc-time" style={{'--days':dates.length}}>
    <div className="lc-head"><div className="lc-axis">종일</div>{dates.map(d=><div key={d} {...drop(d)} data-focus={day===d} data-today={d===current}>
     <div className="lc-top">{weekdays[weekday(d)]} {dateButton(d)}<small>{holidays[d]}</small></div>
     {events(d).filter(x=>!x.start).map(x=>chip(x))}
     <button type="button" className="lc-all" disabled={!ready} aria-label={d+' 종일 일정 등록'} onClick={()=>add(d)}>＋</button>
    </div>)}</div>
    <div className="lc-body">
     <div className="lc-axis">{hours.map(t=><div key={t}>{t}</div>)}</div>
     {dates.map(d=><div key={d} className="lc-track" {...drop(d)} data-today={d===current}>
      {slots.map(t=><button key={t} type="button" aria-label={d+' '+t+' 일정 등록'} disabled={!ready} onClick={()=>add(d,t)}/>)}
      {positionEvents(events(d).filter(x=>x.start)).map(({item,start,end,lane,count})=>chip(item,{top:start,height:end-start-1,left:100*lane/count+'%',width:'calc('+100/count+'% - 2px)'}))}
      {preview?.date===d&&preview.start&&<div className="lc-ghost" style={{top:minutes(preview.start),height:preview.end?minutes(preview.end)-minutes(preview.start):60}}/>}
      {d===current&&<div className="lc-now" style={{top:minutes(time)}}/>}
     </div>)}
    </div>
   </div>
  </div>}
  {selected&&<CalendarDetail event={selected} lookup={lookup} openDate={openDate} close={()=>setDetail(null)}/>}
  {view==='month'&&<> {isAdmin&&<div className="text-xs text-slate-600">{attendance.error?'근무 조회 실패 (Could not load attendance)':!attendance.ready?'근무 현황 조회 중… (Loading attendance…)':<details className="text-xs text-slate-600"><summary>근무 인원 집계 기준 (Attendance guide)</summary><p>근무 인원 / 현재 승인 연구실원 · 오늘은 근무 중(재택·외부 실험 포함), 지난 날짜는 퇴근 포함 · 괄호는 그 외 상태별 인원 (Working / active members. Today includes remote and off-site work. Past days include completed shifts. Other statuses are in parentheses.)</p></details>}</div>}</>}
 </section>
}

export default function LabCalendar({projects=[],userUid,isAdmin,enabled,memberName,onOpenAttendance,onSelectDate,boardOnly=false,onBoardDate,onNewEvent,initialAdding=false,dashboard,calendarState,initialDate=calendarState?.current?.day}){
 const [month,setMonth]=useState(()=> (initialDate||today()).slice(0,7)),[day,setDay]=useState(()=>initialDate||today()),[editing,setEditing]=useState(null),[adding,setAdding]=useState(initialAdding),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const attendance=useCalendarAttendance(month,isAdmin,enabled)
 const data=useEvents(month,enabled)
 const lookup=useExperimentLookup(projects,userUid,isAdmin,data.rows)
 const eventSearch=useListSearch()
 const dailyRows=data.rows.filter(x=>x.date===day).sort((a,b)=>(a.start||'').localeCompare(b.start||'')||a.title.localeCompare(b.title))
 const visible=eventSearch.filter(dailyRows,x=>[x.title,x.ownerName,x.location,labels[x.category],statusLabels[x.status]])
 const changing=busy||adding||Boolean(editing)
 function visit(date){
  if(changing||!/^20\d\d-\d\d-\d\d$/.test(date))return
  setMonth(date.slice(0,7))
  select(date)
  onBoardDate?.(date)
  eventSearch.clear()
 }
 function stepDay(offset){
  const date=new Date(day+'T00:00:00Z')
  date.setUTCDate(date.getUTCDate()+offset)
  visit(date.toISOString().slice(0,10))
 }
 const canEdit=x=>isAdmin||x.ownerUid===userUid
 function select(d){setDay(d);setAdding(false);setEditing(null);setError('')}
 function openDate(d){if(onSelectDate)onSelectDate(d);else select(d)}
 const [deleting,setDeleting]=useState(null)
 async function deleteEvent(event){
  if(!isAdmin||!enabled||!data.ready||changing||event.date!==day)return
  // DetailWorkspace publishes records with a UUID. Standalone events use Firestore auto IDs.
  const linked=isPublishedId(event.id)
  const detail=linked?'프로젝트 원본은 유지하고 캘린더 공유를 해제합니다.':'삭제한 일정은 복구할 수 없습니다.'
  if(!window.confirm([event.title,event.date+' '+(event.start||''),'',detail,'이 일정을 삭제할까요? (Delete event?)'].join('\n')))return
  setBusy(true);setDeleting(event.id);setError('')
  try{
   const project=linked?await lookup(event):null
   if(linked&&!project)throw Error('연결된 프로젝트를 확인할 수 없어 삭제하지 않았습니다. (Project unavailable.)')
   await runTransaction(db,async tx=>{
    if(!auth.currentUser?.emailVerified||auth.currentUser.uid!==userUid)throw Error('로그인 계정을 확인하세요. (Check account.)')
    const ref=doc(db,'lab_calendar',month,'events',event.id)
    const current=(await tx.get(ref)).data()
    if(!current||current.ownerUid!==event.ownerUid||current.title!==event.title||current.date!==day||
       current.updatedAt?.seconds!==event.updatedAt?.seconds||current.updatedAt?.nanoseconds!==event.updatedAt?.nanoseconds)
     throw Error('일정이 변경되었거나 이미 삭제되었습니다. (Event changed or removed.)')
    if(project){
     const record=(await tx.get(project.ref)).data()
     if(record?.kind!=='experiment'||record.published!==true||record.date!==day||record.ownerUid!==event.ownerUid)
      throw Error('프로젝트 연결이 변경되었습니다. (Project link changed.)')
     tx.update(project.ref,{published:false,updatedAt:serverTimestamp()})
    }
    tx.delete(ref)
   })
  }catch(e){setError('삭제 실패 (Delete failed) · '+(e.code||e.message))}
  finally{setBusy(false);setDeleting(null)}
 }
 async function save(f,category,existing){
  if(!enabled||!data.ready||busy||!auth.currentUser?.emailVerified||(!isAdmin&&category!=='experiment')||(existing&&!canEdit(existing)))return
  const val=k=>String(f.get(k)||'').trim(),title=val('title'),start=val('start'),end=val('end'),location=val('location'),notes=val('notes'),status=val('status')
  if(!title||title.length>200||(end&&(!start||end<=start))){setError('일정명과 시작·종료 시간을 확인하세요. (Check title and times.)');return}
  const payload={date:day,category,title,start,end,location,notes,status,updatedAt:serverTimestamp()}
  setBusy(true);setError('')
  try{
   if(existing){await runTransaction(db,async tx=>{const ref=doc(db,'lab_calendar',month,'events',existing.id),s=await tx.get(ref);if(!s.exists()||(!isAdmin&&s.data().ownerUid!==userUid)||s.data().updatedAt?.seconds!==existing.updatedAt?.seconds||s.data().updatedAt?.nanoseconds!==existing.updatedAt?.nanoseconds)throw Error('일정이 변경되었습니다. 다시 선택하세요. (Event changed.)');tx.update(ref,payload)})}
   else await addDoc(collection(db,'lab_calendar',month,'events'),{...payload,ownerUid:userUid,ownerName:memberName||auth.currentUser.displayName||'Researcher',createdAt:serverTimestamp()})
   eventSearch.clear();setAdding(false);setEditing(null)
  }catch(e){setError('저장 실패 (Save failed): '+(e.code||e.message))}finally{setBusy(false)}
 }
 return <section className="space-y-4">{attendance.loaders}
 {dashboard&&<TodaySchedule {...dashboard} {...{projects,userUid,isAdmin,enabled,openDate}} onAdd={()=>onSelectDate(today(),true)}/>}
 {!boardOnly&&<CalendarViews {...{userUid,day,month,data,attendance,isAdmin,enabled,lookup,visit,openDate,onSelectDate,calendarState}}/>}
 {boardOnly&&<section className={panel}><div className="day-tools">
  <div className="day-picker" role="group" aria-label="날짜 이동 (Change date)">
   <button type="button" aria-label="전날 (Previous day)" title="전날 (Previous day)" disabled={changing||day==='2000-01-01'} onClick={()=>stepDay(-1)}><ChevronLeft size={18}/></button>
   <input type="date" aria-label="조회 날짜 (Date)" value={day} min="2000-01-01" max="2099-12-31" disabled={changing} onChange={e=>visit(e.target.value)}/>
   <button type="button" aria-label="다음 날 (Next day)" title="다음 날 (Next day)" disabled={changing||day==='2099-12-31'} onClick={()=>stepDay(1)}><ChevronRight size={18}/></button>
  </div>
  <button type="button" className="day-today" disabled={changing} onClick={()=>visit(today())}>오늘 <small>(Today)</small></button>
  <button type="button" className={btn+' day-add'} disabled={!data.ready||busy} onClick={()=>{if(onNewEvent){onNewEvent(day);return}eventSearch.clear();setAdding(true);setEditing(null);setError('')}}><Plus className="inline h-4 w-4"/> <span>{isAdmin?'일정 등록':'실험 일정 등록'} <small>({isAdmin?'Add Event':'Add Experiment'})</small></span></button>
 </div><HolidayLabel date={day}/>{data.error?<p className="text-sm text-red-700">일정 조회 실패 (Could not load schedule): {data.error}</p>:!data.ready?<p className="text-sm">일정 조회 중 (Loading)</p>:null}
 {data.ready&&!changing&&eventSearch.controls('일정·담당자·장소 검색 (Event, owner, location)',visible.length,dailyRows.length)}
 {adding&&<EventForm key={day+'new'} day={day} isAdmin={isAdmin} busy={busy} onSave={save} onCancel={()=>setAdding(false)}/>}
 {['lab','experiment'].map(group=><div key={group} className="space-y-2"><h3 className="font-semibold text-sm">{group==='lab'?'연구실 주요 일정 (Lab Events)':'연구원 실험 일정 (Experiments)'}</h3>{visible.filter(x=>(x.category==='experiment')===(group==='experiment')).map(x=><article key={x.id} className="rounded-lg border border-[#E4E7EC] p-3 space-y-1 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><b className="break-words">{x.title}</b><span className="text-xs text-slate-600">{statusLabels[x.status]}</span></div><p className="text-xs text-slate-600">{x.start||'시간 미정 (TBD)'}{x.end?' – '+x.end:''} · {x.ownerName} · {labels[x.category]}</p>{x.location&&<p className="break-words">장소·장비 (Location and equipment): {x.location}</p>}{x.notes&&<p className="whitespace-pre-wrap break-words">{x.notes}</p>}{canEdit(x)&&<div className="flex flex-wrap gap-2 pt-1">
   <button type="button" className={outline} disabled={busy} onClick={()=>{setEditing(x.id);setAdding(false);setError('')}}>수정 (Edit)</button>
   {isAdmin&&<button type="button" disabled={changing} className="rounded-lg border border-red-200 px-3 py-2 text-sm hover:bg-red-50 disabled:opacity-40" style={{color:'#b42318'}} aria-label={x.title+' 삭제 (Delete)'} onClick={()=>deleteEvent(x)}>{deleting===x.id?'삭제 중…':'삭제 (Delete)'}</button>}
  </div>}{editing===x.id&&<EventForm key={x.id} day={day} existing={x} isAdmin={isAdmin} busy={busy} onSave={save} onCancel={()=>setEditing(null)}/>}</article>)}{data.ready&&!visible.some(x=>(x.category==='experiment')===(group==='experiment'))&&<p className="text-xs text-slate-500">{eventSearch.active?'검색 결과 없음 (No matches)':'등록 일정 없음 (No events)'}</p>}</div>)}
 {isAdmin&&showAttendanceOn(day)&&<div className="border-t border-[#E4E7EC] pt-3"><h3 className="text-sm font-semibold">근무 현황 (Attendance)</h3>{attendance.error?<p className="text-xs text-red-700">근무 조회 실패 (Could not load attendance): {attendance.error}</p>:!attendance.ready?<p className="text-xs">근무 조회 중 (Loading)</p>:day>today()?<p className="text-xs text-slate-600">미래 일자는 집계하지 않습니다. (Future dates are excluded.)</p>:<DailyAttendance key={day} attendance={attendance} day={day}/>}<p className="mt-2 text-xs text-slate-600">지각·조퇴 등 중복 집계 가능 · 현재 승인 연구실원 기준 (Status counts can overlap. Based on active members.)</p></div>}{error&&<p role="alert" className="text-sm text-red-700">{error}</p>}<p className="text-xs text-slate-600">공유 일정은 승인 연구실원에게 공개됩니다. 근무 상세정보는 PI 및 본인만 확인할 수 있습니다. (Shared events are visible to approved members. Only you and the PI can view your attendance details.)</p></section>}

 </section>
}

// Isolate the one-second clock updates from the calendar and Firestore subscriptions.
const clockFormat=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
const dateFormat=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'long',day:'numeric',weekday:'long'})
function DashboardClock({onDateChange}){
 const [now,setNow]=useState(()=>new Date())
 useEffect(()=>{const id=setInterval(()=>setNow(new Date()),1000);return()=>clearInterval(id)},[])
 const day=now.toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'})
 useEffect(()=>{onDateChange(day)},[day,onDateChange])
 return <span>{dateFormat.format(now)}　{clockFormat.format(now)} KST</span>
}

const ribbon=<svg aria-hidden="true" viewBox="0 0 810 260" preserveAspectRatio="xMaxYMid slice" fill="none">
 <defs><linearGradient id="silk" x1="0%" y1="0%" x2="92%" y2="32%">
 {['#f8e6bd','#b47c1f','#f9dfa1','#fff6df','#bf8524','#996715','#f4cf79','#b1812f'].map((color,i)=><stop key={i} offset={[0,.38,.49,.57,.69,.77,.88,1][i]} stopColor={color}/>)}
 </linearGradient>
 <g id="gold-thread">{Array.from({length:106},(_,i)=>{
  const a=i/105
  return <path key={i} stroke="url(#silk)" strokeWidth="1.25" d={`M160 ${295+55*a} C350 ${140+200*a} ${385+80*a} ${295-242*a} 555 ${135+67*a} S724 ${-45+142*a} 895 ${-72+105*a}`}/>
 })}</g></defs>
 <use href="#gold-thread"/><use href="#gold-thread" y="35" opacity=".65"/><use href="#gold-thread" y="-36" opacity=".28"/>
</svg>

const eventBadges={lab:'연구실 (Lab)',experiment:'실험 (Experiment)',meeting:'회의 (Meeting)',training:'교육 (Training)',other:'기타 (Other)'}

function TodaySchedule({exportAction,projects,userUid,isAdmin,enabled,openDate,onAdd,canProjects,projectsLoaded,projectsFailed,onNavigate}){
 const [day,setDay]=useState(today)
 const [now,tick]=useState(()=>new Date())
 useEffect(()=>{const id=setInterval(()=>tick(new Date()),30000);return()=>clearInterval(id)},[])
 const data=useEvents(day.slice(0,7),enabled)
 const lookup=useExperimentLookup(projects,userUid,isAdmin,data.rows)
 const events=data.rows.filter(x=>x.date===day&&x.status!=='cancelled').sort((a,b)=>(a.start||'99:99').localeCompare(b.start||'99:99'))
 const time=clockFormat.format(day===now.toLocaleDateString("sv-SE",{timeZone:"Asia/Seoul"})?now:new Date()).slice(0,5)
 const next=events.find(x=>x.status!=='done'&&x.start&&x.start>=time)
 const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5))
 const wait=next?minutes(next.start)-minutes(time):0
 const active=canProjects&&projectsLoaded&&!projectsFailed?projects.filter(p=>stageOf(p)==='projects'):null
 const status=!enabled?'접근 설정 필요':data.error?'일정 조회 실패':!data.ready?'일정 확인 중…':!events.length?'오늘 등록된 일정이 없습니다.':''
 const remaining=events.filter(x=>x!==next)
 const board=()=>openDate(day)
 return <div className="gold-home">
  <div className="gold-intro"><div><h1><span className="lab-label">연구실 대시보드 <small lang="en">(Lab Dashboard)</small></span></h1></div>
   <div className="dashboard-actions" role="group" aria-label="대시보드 작업 (Dashboard actions)" data-no-export>
    {exportAction}
    <button type="button" className="dashboard-add" disabled={!enabled} onClick={onAdd}><Plus size={17}/><span className="lab-label">일정 등록 <small lang="en">(Add Event)</small></span></button></div>
  </div>
  <div className={canProjects?"gold-grid":undefined}>
   <div className="gold-left">
    <section className="gold-hero">{ribbon}
     <div className="today-heading">●　오늘의 연구실 (Lab Today) {data.ready&&<em>일정 (Events) {events.length}건</em>}</div>
     <div className="gold-time"><DashboardClock onDateChange={setDay}/></div>
     <HolidayLabel date={day}/>
     {status&&<h2>{status}</h2>}
     {next&&<HoverInfo className="block" detail={<><strong>{next.title}</strong>{next.category==='experiment'&&<ExperimentProject event={next} lookup={lookup}/>}<div>{[next.start,next.ownerName,next.location].filter(Boolean).join(' · ')}</div></>}>
      <button className="featured-event" onClick={board}>
       <span>다음 일정 (Next) · {wait===0?'지금':wait+'분 후'} <em>{eventBadges[next.category]||eventBadges.other}</em></span>
       <strong>{next.title}</strong>
       <span><Clock size={16}/>{next.start}{next.end&&' – '+next.end}{next.location&&<><MapPin size={16}/>{next.location}</>}</span>
      </button>
     </HoverInfo>}
     {remaining.length>0&&(
     <div className="agenda-list">{remaining.map(x=><HoverInfo key={x.id} className="block" detail={<><strong>{x.title}</strong>{x.category==='experiment'&&<ExperimentProject event={x} lookup={lookup}/>}<div>{[x.start,x.ownerName,x.location].filter(Boolean).join(' · ')}</div></>}>
      <button onClick={board} className="gold-event">
       <time>{x.start||'종일'}</time><i/><span><b>{x.title}</b><small>{x.location||x.ownerName}</small></span>
       <em>{x.status==='done'?'완료 (Done)':eventBadges[x.category]||eventBadges.other}</em><ChevronRight size={16}/>
      </button>
     </HoverInfo>)}</div>
     )}
     <button className="board-link" onClick={board}><span className="lab-label">일일 상황판 보기 <small lang="en">(Daily Board)</small></span><ArrowUpRight size={16}/></button>
    </section>
   </div>
   {canProjects&&<div className="gold-right">
    <article><h3><b><span className="lab-label">주요 프로젝트{active&&` · ${active.length}건`} <small lang="en">(Key Projects)</small></span></b><button onClick={()=>onNavigate('projects')}><span className="lab-label">프로젝트 관리 <small lang="en">(Projects)</small></span><ArrowUpRight size={15}/></button></h3>
     {!active?.length&&<p>{projectsFailed?'프로젝트 조회 실패':!projectsLoaded?'조회 중…':'진행 중인 프로젝트가 없습니다.'}</p>}
     <div className="grid grid-cols-1">
     {active?.map(p=>{
      const {rate,year}=projectMetrics(p)
      return <button key={p.id} className="gold-rate min-w-0 min-h-11! py-1! gap-2! border-t border-slate-200" onClick={()=>onNavigate('projects')}>
       <i style={{'--rate':(rate??0)+'%'}}><FlaskConical size={18}/></i>
       <span className="leading-tight"><b className="text-[13px]! font-semibold!">{p.title}</b><small>{year}년 목표 달성률 (Progress)</small></span><strong>{rate===null?<>목표 미설정<small>(Not set)</small></>:rate+'%'}</strong>
      </button>
     })}
     </div>
    </article>
   </div>}
  </div>
 </div>
}
