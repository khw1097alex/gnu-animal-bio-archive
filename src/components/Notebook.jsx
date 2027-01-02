import {Trash2,BookOpen,CalendarDays,ChevronRight,ClipboardList,FlaskConical,MessagesSquare,NotebookPen,Plus,Search,SlidersHorizontal,TriangleAlert,X,ChartColumn} from 'lucide-react'
import MeetingRecords from './MeetingRecords'
import {ExperimentTimeline} from './WorkspaceVisuals'
import DetailWorkspace,{isExperimentPI} from './DetailWorkspace'
import {savedView,useRememberView} from '../services/projectHistory'
import {useState,useEffect,useRef} from 'react'
import {collection,doc,onSnapshot,query,where,runTransaction,serverTimestamp,getDocsFromServer} from 'firebase/firestore'
import {auth,db} from '../firebase'
import {isAdminEmail} from '../config/admin'
import ReportExport from './ReportExport'

const kinds={experiment:'실험',analysis:'분석',journal:'연구일지',result:'결과'}
const labels={...kinds,minutes:'회의록',meeting:'회의 일정',schedule:'실험 일정',task:'업무지시',issue:'이슈',shared:'공유 결과',pdf:'문헌'}
const states={draft:'작성 중',pending:'검토 요청',returned:'보완 요청',approved:'승인 완료',planned:'예정',done:'완료',cancelled:'취소'}
const field='workspace-field block w-full min-w-0 mt-1 rounded-lg border bg-white p-2 text-sm'
const button='rounded-lg border border-[#dacbae] px-3 py-2 text-sm text-[#805e26] disabled:opacity-40'
const primary='workspace-button rounded-lg bg-[#8b6f3d] px-3 py-2 text-sm font-semibold text-white disabled:opacity-40'
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'})
const stamp=t=>t?.toDate?.().toLocaleString('sv-SE',{timeZone:'Asia/Seoul'})||''
const number=id=>'RN-'+id.slice(0,13).toUpperCase()
const links=value=>(value||'').split(/\n/).map(x=>x.trim()).filter(Boolean)
function validLink(text){try{return new URL(text).protocol==='https:'}catch{return false}}
const sections=n=>n.kind==='experiment'?[['purpose','실험 목적'],['method','실험 방법'],['results','실험 결과'],['discussion','고찰']]:[['results',n.kind==='analysis'?'분석 내용 및 해석':'연구 내용']]
const deleteLabel=r=>r.note?'노트':labels[r.kind]
const isSchedule=r=>r.kind==='schedule'||r.kind==='meeting'
const isMinutes=r=>r.minutesRecord&&r.kind==='minutes'
function sameRecord(a,b){
 if(a===b)return true
 if(!a||!b||typeof a!=='object'||typeof b!=='object')return false
 return Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&sameRecord(a[k],b[k]))
}
const scopePath=(project,sub)=>['research_projects',project.id,'detail_records',sub.id,'scope',String(sub.storageIndex??project.subprojects.findIndex(s=>s.id===sub.id))]
function useRows(path,enabled){
 const key=JSON.stringify(path)
 const [state,set]=useState({})
 useEffect(()=>{
  if(!enabled)return
  return onSnapshot(collection(db,...JSON.parse(key)),{includeMetadataChanges:true},snap=>{
   if(snap.metadata.fromCache||snap.metadata.hasPendingWrites)return
   set({key,ready:true,rows:snap.docs.map(d=>({...d.data(),id:d.id}))})
  },()=>set({key,error:true,rows:[]}))
 },[key,enabled])
 return enabled&&state.key===key?state:{rows:[]}
}

function NoteBody({note,name}){
 const fields=[['작성자',note.authorName],['참여자',note.participants.map(name).join(', ')],['기록일',note.date],
  ['최초 작성',stamp(note.createdAt)],['마지막 변경',stamp(note.updatedAt)],['검토 상태',states[note.status]],
  ...sections(note).map(([k,label])=>[label,note[k]]),['향후 계획',note.next],['PI 의견',note.feedback],['첨부 자료',note.links]].filter(([,value])=>value)
 return <div className="space-y-3">
  <p className="text-xs text-slate-500">{number(note.id)} · v{note.revision} · {stamp(note.updatedAt)} KST · {states[note.status]}</p>
  <p>작성자 · {note.authorName} {note.participants.length>0&&' / 참여자 · '+note.participants.map(name).join(', ')}</p>
  {[...sections(note),['next','향후 계획'],['feedback','PI 의견']].map(([key,label])=>note[key]&&<div key={key}><b className="text-[#805e26]">{label}</b><p className="whitespace-pre-wrap">{note[key]}</p></div>)}
  {links(note.links).filter(validLink).map((url,i)=><a className="block text-blue-800 underline" href={url} target="_blank" rel="noreferrer" key={i}>첨부 {i+1} · {url}</a>)}
  <ReportExport title={note.title} scope={number(note.id)+' · v'+note.revision+' · KST'} getSections={()=>[{title:labels[note.kind],rows:fields}]}/>
 </div>
}

function Revisions({path,note,name}){
 const [history,set]=useState(null)
 return <details onToggle={async e=>{
  if(!e.currentTarget.open||history)return
  try{
   const snap=await getDocsFromServer(query(collection(db,...path,'noteVersions'),where('noteId','==',note.id)))
   set(snap.docs.map(d=>d.data().data).sort((a,b)=>b.revision-a.revision))
  }catch{set([])}
 }}>
  <summary className="cursor-pointer">이전 버전 · {note.revision-1}건</summary>
  {!history?'조회 중…':!history.length?'이력을 확인할 수 없습니다.':history.map(n=><details className="mt-2 border-l pl-3" key={n.revision}><summary className="cursor-pointer">v{n.revision} · {stamp(n.updatedAt)} · {n.title}</summary><NoteBody note={{...n,id:note.id}} name={name}/></details>)}
 </details>
}

const tabs={all:'전체',meet:'회의',lab:'실험',work:'업무',results:'결과'}
const mainFilters={minutes:'회의록',experiment:'실험기록',issue:'이슈',task:'업무지시',schedule:'실험 일정'}
const extraFilters={actions:'미완료 업무',late:'기한 초과',reviews:'검토 요청'}
const kindOf=m=>!String(m.title||'').startsWith('체크리스트 · ')?'minutes':m.title.startsWith('체크리스트 · 업무지시 · ')?'task':'issue'
const taskList=m=>Array.isArray(m.tasks)?m.tasks:Object.values(m.tasks||{})
const closed=t=>(t.status|| (t.done?'closed':'open'))==='closed'
const overdue=t=>!closed(t)&&t.dueDate&&t.dueDate<today()
const modes={'new-minutes':'meeting','new-issue':'issue','new-task':'task'}
const scheduleFilters={upcoming:'실험 예정',running:'진행 중',missing:'노트 미작성',written:'작성 완료',pending:'PI 검토 대기'}
const kstNow=()=>new Date().toLocaleString('sv-SE',{timeZone:'Asia/Seoul'}).slice(0,16)
function scheduleStage(r,now){
 if(r.status!=='planned')return states[r.status]
 if(!r.start)return r.date<now.slice(0,10)?'완료 확인 필요':r.date===now.slice(0,10)?'오늘':'예정'
 if(now<r.date+' '+r.start)return '예정'
 return now<r.date+' '+r.end?'진행 중':'완료 확인 필요'
}
const detailsFilters={...labels,...mainFilters,notes:'연구노트만',...scheduleFilters,...extraFilters}
const createTypes=[
 ['experiment','실험 기록',FlaskConical],['new-minutes','회의록',MessagesSquare],['analysis','결과 분석',ChartColumn],
 ['journal','연구 일지',NotebookPen],['new-task','업무지시',ClipboardList],['new-issue','이슈',TriangleAlert],
 ['new-schedule','실험 일정',CalendarDays],['meeting-plan','회의 일정',CalendarDays]
]
function matchesFilter(r,filter,ready){
 switch(filter){
  case 'meet':return ['minutes','meeting'].includes(r.kind)
  case 'lab':return ['experiment','schedule'].includes(r.kind)
  case 'work':return true
  case 'results':return ['analysis','result','shared'].includes(r.kind)
  case 'task':return r.kind==='task'||(r.kind==='minutes'&&taskList(r).length>0)
  case 'actions':return taskList(r).some(t=>!closed(t))
  case 'late':return taskList(r).some(overdue)
  case 'reviews':return (r.note&&r.status==='pending')||taskList(r).some(t=>t.status==='review')
  case 'all':return true
  case 'notes':return r.note
  case 'pending':return r.note&&r.status==='pending'
  case 'written':return r.note&&['pending','approved','returned'].includes(r.status)
  case 'missing':return ready&&r.kind==='schedule'&&!r.linked&&r.status!=='cancelled'
  case 'upcoming':return r.kind==='schedule'&&['오늘','예정'].includes(r.stage)
  case 'running':return r.kind==='schedule'&&r.stage==='진행 중'
  default:return r.kind===filter
 }
}
export default function Notebook({canEdit,onSave,parentBusy,activeNote,onNote,project,sub,people,userUid,manager,member,preview,openTab}){
 const path=scopePath(project,sub)
 const pi=!!auth.currentUser?.emailVerified&&isAdminEmail(auth.currentUser.email)
 const allowed=!preview&&!!userUid&&(pi||manager||member&&sub.participantIds?.includes(userUid))
 const notes=useRows([...path,'notebook'],allowed)
 const records=useRows([...path,'records'],allowed)
 const minutes=useRows(['research_projects',project.id,'meeting_records',sub.id,'meetings'],allowed)
 const scope='notes:'+project.id+':'+sub.id
 const prior=savedView(userUid,scope)
 const [filter,choose]=useState(prior?.filter||'all'),[search,find]=useState(prior?.search||''),[draft,edit]=useState(null)
 const [localNote,setLocalNote]=useState('')
 const active=activeNote??localNote
 const select=id=>{if(id)setRemoved('');setLocalNote(id);onNote?.(id)}
 useRememberView(userUid,scope,{filter,search})
 const [busy,setBusy]=useState(false),[error,warn]=useState(''),[review,comment]=useState('')
 const name=uid=>people.find(p=>p.uid===uid)?.name||uid||'—'
 const eligible=people.filter(p=>sub.participantIds?.includes(p.uid))
 const meetings=[...(sub.meetings||[]),...minutes.rows]
 const tasks=meetings.flatMap(taskList)
 const pendingTasks=tasks.filter(t=>!closed(t))
 const pendingNotes=notes.rows.filter(n=>n.status==='pending').length

 const latest=meetings.filter(m=>kindOf(m)==='minutes').sort((a,b)=>String(b.date).localeCompare(a.date)||(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0))[0]
 const [now,tick]=useState(kstNow)
 useEffect(()=>{const timer=setInterval(()=>tick(kstNow()),30000);return ()=>clearInterval(timer)},[])
 const scheduleProps={project,sub,kind:'experiment',meetingManage:manager,meetingMember:member,preview,userUid}
 // One linked note per experiment. The two collections share the schedule UUID.
 const noteById=new Map(notes.rows.map(n=>[n.id,n]))
 const isTeamMember=uid=>!isExperimentPI(project,people.find(p=>p.uid===uid)||{uid})
 const teamLabel=r=>(r.attendeeIds||[]).map(uid=>name(uid)+' · '+(r.roles?.[uid]||'참여')).join(' / ')
 const schedules=records.rows.filter(r=>r.kind==='experiment').map(r=>{
  const linked=noteById.get(r.id),stage=scheduleStage(r,now)
  const attendeeIds=(r.attendeeIds||[]).filter(isTeamMember)
  return {...r,original:r,key:'s'+r.id,kind:'schedule',attendeeIds,team:teamLabel({attendeeIds,roles:r.roles}),owner:name(r.ownerUid),stage,linked,
   state:stage+' · '+(linked?states[linked.status]:!notes.ready?'미확인':r.status==='cancelled'?'—':'미작성')}
 })
 const entries=[
  ...schedules,
  ...notes.rows.map(n=>({...n,key:'n'+n.id,note:true,owner:n.authorName,state:states[n.status]})),
  ...meetings.map(m=>{
    const list=taskList(m),remaining=list.filter(t=>!closed(t)),kind=kindOf(m)
    return {...m,original:m,legacy:!minutes.rows.includes(m),key:'m'+m.id,kind,owner:name(m.createdBy),minutesRecord:true,
      state:!list.length?'기록':!remaining.length?'완료':remaining.some(overdue)?'기한 초과':remaining.some(t=>t.status==='review')?'검토 요청':'진행 중 '+remaining.length+'건'}
  }),
  ...records.rows.filter(r=>['meeting','pdf'].includes(r.kind)).map(r=>({...r,original:r,key:'s'+r.id,
   date:r.date||stamp(r.createdAt).slice(0,10),kind:r.kind,
   tab:r.kind==='pdf'?'literature':undefined,owner:name(r.ownerUid),state:states[r.status]||'등록'})),
  ...(sub.results||[]).map(r=>({...r,key:'r'+r.id,kind:'shared',tab:'results',owner:name(r.ownerUid),state:'공유'}))
 ].sort((a,b)=>String(b.date||'').localeCompare(a.date||'')||(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0))
 // Only split tasks for work filters. The full timeline keeps a single row per original record.
 const workViews=['work','actions','late','reviews','task','issue']
 const workRows=entries.filter(r=>r.minutesRecord).flatMap(r=>taskList(r).map((t,index)=>{
  const kind=r.kind==='issue'?'issue':'task'
  return {...r,kind,key:'a'+r.id+':'+(t.id||index),focus:t.id,meetingTitle:r.title,
   title:t.title||r.title,owner:name(t.ownerUid),tasks:[t],team:[r.title,t.dueDate&&'기한 '+t.dueDate].filter(Boolean).join(' · '),
   state:closed(t)?'완료':t.status==='review'?'검토 요청':overdue(t)?'기한 초과':t.status==='working'?'진행 중':'미완료'}
 }))
 const rows=workViews.includes(filter)?[...workRows,...(filter==='reviews'?entries.filter(r=>r.note):[])].sort((a,b)=>String(b.date).localeCompare(String(a.date))):entries
 const visible=rows.filter(r=>matchesFilter(r,filter,notes.ready)&&
  [r.title,r.date,r.owner,r.team,...taskList(r).flatMap(t=>[t.title,t.action,t.problem,name(t.ownerUid),t.dueDate,...(t.updates||[]).map(u=>u.note)]),r.notes,r.decisions,r.method,r.results,r.discussion,r.purpose,r.next,r.feedback,r.summary,r.note&&number(r.id),...(r.participants||r.attendeeIds||[]).map(name)].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
 const entry=entries.find(r=>r.key===active)||workRows.find(r=>r.key===active)
 const source=schedules.find(r=>r.id===(draft?.id||entry?.id))
 const [removed,setRemoved]=useState('')
 const [savedCount,setSavedCount]=useState(0)
 const adding=active==='new-schedule'
 const mode=Object.hasOwn(modes,active)?modes[active]:null
 const meetingProps={project,sub,people,userUid,canEdit,onSave,busy:parentBusy,canManage:manager,approvedMember:member,preview,source:minutes}
 const next=schedules.filter(s=>['오늘','예정','진행 중'].includes(s.stage)).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start))[0]
 const [panel,toggle]=useState('')
 const loading=!preview&&[minutes,records,notes].some(s=>!s.ready&&!s.error)
 const empty=!entries.length&&!loading&&!minutes.error&&!notes.error&&!records.error
 const viewFilter=key=>{choose(key);find('');toggle('')}
 const late=pendingTasks.filter(overdue).length
 const reviews=pendingNotes+tasks.filter(t=>t.status==='review').length
 const create=key=>{
  toggle('');warn('');setSavedCount(0)
  if(Object.hasOwn(kinds,key))start({kind:key})
  else select(key)
 }
 const createButton=allowed&&<button type="button" className={primary+' inline-flex items-center justify-center gap-1.5'} aria-expanded={panel==='new'} onClick={()=>toggle(panel==='new'?'':'new')}>
  {panel==='new'?<><X size={15}/>닫기</>:<><Plus size={16}/>{empty?'첫 기록 작성':'새 기록'}</>}
 </button>
 const picker=<div className="grid grid-cols-2 gap-2 rounded-xl bg-[#f6f7f9] p-3 sm:grid-cols-4">
  {createTypes.map(([key,title,Icon])=><button key={key} type="button" disabled={Object.hasOwn(kinds,key)&&!notes.ready} onClick={()=>create(key)}
   className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-3 text-left font-medium hover:border-amber-500 disabled:opacity-40">
   <Icon size={16} className="shrink-0 text-[#967133]"/>{title}
  </button>)}
 </div>

 const meetingSchedule=<DetailWorkspace {...scheduleProps} kind="meeting" embeddedMeeting/>
 const meetingTypes=<><option value="new-minutes">회의록</option><option value="new-issue">이슈</option><option value="new-task">업무지시</option></>
 function startSchedule(r){
  start({id:r.id,scheduled:true,kind:'experiment',title:r.title,date:r.date,participants:r.roles?r.attendeeIds:eligible.filter(p=>isTeamMember(p.uid)).slice(0,50).map(p=>p.uid)})
 }
 function start(n={},copy=false){
  warn('')
  edit({...n,id:copy||!n.id?crypto.randomUUID():n.id,revision:copy?0:n.revision||0,kind:n.kind||'experiment',
   date:copy?today():n.date||today(),title:copy?n.title+' (복사)':n.title||'',participants:(n.participants||[]).filter(id=>eligible.some(p=>p.uid===id)&&(!schedules.some(r=>r.id===n.id)||isTeamMember(id))),
   feedback:copy?'':n.feedback||'',links:copy?'':n.links||''})
 }
 const confirmRef=useRef(null)
 const [target,askDelete]=useState(null)
 useEffect(()=>{
  if(target)confirmRef.current?.showModal()
 },[target])
 function mayDelete(n){
  if(!allowed||!n)return false
  if(isMinutes(n)||isSchedule(n))return pi
  return n.note&&(pi||(n.author===userUid&&['draft','returned'].includes(n.status)))
 }
 async function deleteScheduleOrMinutes(n){
  const changed=()=>{throw Error('기록이 변경됐습니다. 목록에서 다시 확인하세요.')}
  await runTransaction(db,async tx=>{
   const user=auth.currentUser
   if(!user?.emailVerified||user.uid!==userUid||!isAdminEmail(user.email))throw Error('PI 권한을 확인하세요.')
   if(isMinutes(n)&&n.legacy){
    const parent=doc(db,'research_projects',project.id)
    const slots=(await tx.get(parent)).data()?.subprojects
    const index=Number(path.at(-1)),slot=slots?.[index]
    if(slot?.id!==sub.id)changed()
    const matches=(slot.meetings||[]).filter(m=>m.id===n.id)
    if(matches.length!==1||!sameRecord(matches[0],n.original))changed()
    tx.update(parent,{subprojects:slots.map((s,i)=>i===index?{...s,meetings:s.meetings.filter(m=>m.id!==n.id)}:s)})
    return
   }
   const ref=isMinutes(n)?doc(db,'research_projects',project.id,'meeting_records',sub.id,'meetings',n.id):doc(db,...path,'records',n.id)
   const current=(await tx.get(ref)).data()
   if(!current||!sameRecord({...current,id:n.id},n.original))changed()
   if(isSchedule(n)&&current.kind==='experiment'&&current.published){
    const event=doc(db,'lab_calendar',current.date.slice(0,7),'events',n.id)
    const linked=(await tx.get(event)).data()
    if(linked){
     if(linked.category!=='experiment'||linked.date!==current.date||linked.ownerUid!==current.ownerUid)
      throw Error('연결된 캘린더 일정이 달라 삭제를 중단했습니다.')
     tx.delete(event)
    }
   }
   tx.delete(ref)
  })
 }
 async function removeNote(n){
  if(busy||!mayDelete(n)||(n.note&&!notes.ready))return
  setBusy(true);warn('');setRemoved('')
  try{
   if(!n.note)await deleteScheduleOrMinutes(n)
   else{
   const ref=doc(db,...path,'notebook',n.id)
   const history=await getDocsFromServer(query(collection(db,...path,'noteVersions'),where('noteId','==',n.id)))
   // Remove exactly this note's immutable history together with the current revision.
   await runTransaction(db,async tx=>{
    const current=(await tx.get(ref)).data()
    if(!current||current.revision!==n.revision||!current.updatedAt?.isEqual(n.updatedAt)||current.author!==n.author||current.status!==n.status)
     throw Error('기록이 변경되었거나 이미 삭제되었습니다. 목록에서 다시 확인하세요.')
    if(auth.currentUser?.uid!==userUid||!auth.currentUser.emailVerified||!mayDelete({...current,note:true}))
     throw Error('삭제 권한을 확인하세요.')
    for(const version of history.docs)tx.delete(version.ref)
    tx.delete(ref)
   })
   }
   askDelete(null);comment('');toggle('');setRemoved(n.title);select('')
  }catch(e){
   warn(e.code==='permission-denied'?'삭제 권한과 Firestore 규칙을 확인하세요.':e.code?'기록을 삭제하지 못했습니다. '+e.code:e.message)
  }finally{setBusy(false)}
 }
 async function commit(src,status,reviewing=false){
  if(busy||!notes.ready)return
  const text=k=>String(src[k]||'').trim()
  if(!reviewing){
   if(text('title').length>200)return warn('제목은 200자까지 입력할 수 있습니다.')
   if(!text('title')||!text('date'))return warn('제목과 기록일을 입력하세요.')
   if(status==='pending'&&sections(src).some(([k])=>!text(k)))return warn('검토 요청 전 필수 내용을 모두 작성하세요.')
   if(!links(src.links).every(validLink))return warn('첨부 자료는 https:// 링크를 한 줄에 하나씩 입력하세요.')
  }else if(status==='returned'&&!review.trim())return warn('보완할 내용을 입력하세요.')
  setBusy(true);warn('')
  try{
   const ref=doc(db,...path,'notebook',src.id)
   const previous=crypto.randomUUID()
   await runTransaction(db,async tx=>{
    const user=auth.currentUser
    if(!user?.emailVerified||user.uid!==userUid)throw Error('로그인 상태를 확인하세요.')
    const old=(await tx.get(ref)).data()
    if((old?.revision||0)!==src.revision)throw Error('기록이 변경되었습니다. 최신 버전을 확인하세요.')
    if(reviewing){
     if(!pi||old?.status!=='pending')throw Error('PI 검토 권한과 상태를 확인하세요.')
    }else if(old&&(old.author!==userUid||!['draft','returned'].includes(old.status)))throw Error('수정할 수 없는 기록입니다.')
    if(!old&&src.scheduled){
     const schedule=(await tx.get(doc(db,...path,'records',src.id))).data()
     if(schedule?.kind!=='experiment'||schedule.status==='cancelled')throw Error('취소되었거나 없는 일정입니다.')
    }
    const meta={status,updatedAt:serverTimestamp(),revision:src.revision+1,previous:old?previous:''}
    if(old)tx.set(doc(db,...path,'noteVersions',previous),{noteId:src.id,data:old})
    if(reviewing)tx.update(ref,{...meta,feedback:review.trim()})
    else tx.set(ref,{...meta,kind:src.kind,title:text('title'),date:src.date,author:userUid,
     authorName:old?.authorName||people.find(p=>p.uid===userUid)?.name||user.displayName||(pi?'PI':'연구원'),
     createdAt:old?.createdAt||serverTimestamp(),participants:src.participants,feedback:old?.feedback||'',
     purpose:src.kind==='experiment'?text('purpose'):'',method:src.kind==='experiment'?text('method'):'',results:text('results'),discussion:src.kind==='experiment'?text('discussion'):'',next:text('next'),links:text('links')})
   })
   edit(null);comment('');choose('all');find('');select('n'+src.id)
  }catch(e){warn(e.code?'저장 실패 · 연결과 연구노트 권한을 확인하세요. '+e.code:e.message)}
  finally{setBusy(false)}
 }
 const control=(k,label,max,rows=3)=><label key={k} className="block min-w-0">{label}<textarea className={field} rows={rows} maxLength={max} value={draft[k]||''} onChange={e=>edit({...draft,[k]:e.target.value})}/></label>
 if(!allowed&&!preview)return <p>세부 프로젝트 참여자만 연구노트를 볼 수 있습니다.</p>
 return <section className="workspace-card space-y-3 p-4 text-sm [overflow-wrap:anywhere]">
  {(draft||adding||mode||entry||active==='meeting-plan')&&<h3 className="font-semibold">연구노트</h3>}

  {(notes.error||minutes.error||records.error)&&<p role="alert" className="text-red-700">{notes.error?'연구노트 접근 권한과 Firestore 설정을 확인하세요. ':''}{(minutes.error||records.error)&&'일부 기존 기록을 불러오지 못했습니다.'}</p>}
  {mode||active==='meeting-plan'?<div className="space-y-3">
   <button className={button} onClick={()=>select('')}>← 전체 기록</button>
   {mode?<MeetingRecords key={mode} {...meetingProps} mode={mode} onFinish={select}/>:meetingSchedule}
  </div>:adding?<div className="space-y-2">
   <button className={button} onClick={()=>select('')}>← 전체 기록</button>
   <DetailWorkspace {...scheduleProps} onScheduled={(id,count)=>{setSavedCount(count);choose(count>1?'schedule':'all');find('');select(count>1?'':'s'+id)}}/>
  </div>:draft?<fieldset disabled={busy} className="min-w-0 space-y-3">
   <div className="grid gap-3 sm:grid-cols-[140px_170px_1fr]">
    <label>구분<select className={field} disabled={!!draft.revision||draft.scheduled} value={draft.kind} onChange={e=>{
     const k=e.target.value
     if(!modes[k])return edit({...draft,kind:k})
     if((draft.title||draft.results||draft.method||draft.discussion||draft.purpose||draft.links||draft.next||draft.participants.length)&&!window.confirm('작성 중인 내용을 버리고 양식을 바꿀까요?'))return
     edit(null);warn('');select(k)
    }}>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}{!draft.revision&&!draft.scheduled&&meetingTypes}</select></label>
    <label>기록일<input className={field} type="date" value={draft.date} onChange={e=>edit({...draft,date:e.target.value})}/></label>
    <label>제목<input className={field} value={draft.title} maxLength={200} onChange={e=>edit({...draft,title:e.target.value})}/></label>
   </div>
   {source?.team&&<p className="text-xs">일정 배정 · {source.team}</p>}
   {source&&<p className="text-xs text-[#805e26]">연결 일정 · {source.title} · {source.start?source.start+'–'+source.end+' KST':'시간 미지정'} · 실제 참여 연구원을 확인하세요.</p>}
   {draft.feedback&&<p className="rounded-lg bg-amber-50 p-3">PI 의견 · {draft.feedback}</p>}
   <details><summary className="cursor-pointer">참여 연구원 · {draft.participants.length}명</summary>
    <div className="flex flex-wrap gap-3 py-2">{eligible.filter(p=>!source||isTeamMember(p.uid)).map(p=><label key={p.uid}><input type="checkbox" checked={draft.participants.includes(p.uid)} onChange={e=>edit({...draft,participants:e.target.checked?[...draft.participants,p.uid]:draft.participants.filter(id=>id!==p.uid)})}/> {p.name}</label>)}</div>
   </details>
   <div className="grid gap-3 sm:grid-cols-2">{sections(draft).map(([k,label])=>control(k,label+' *',({purpose:5000,discussion:10000})[k]||15000,4))}
    {control('next','향후 계획',3000,2)}{control('links','사진·파일 링크 (https:// 주소, 한 줄에 하나)',6000,2)}
   </div>
   <p className="text-xs text-slate-600">저장한 초안은 프로젝트 권한이 있는 구성원과 공유됩니다. 검토 요청 시 * 항목을 모두 작성하세요. 첨부 파일 접근 권한은 원본에서 관리합니다.</p>
   <div className="flex flex-wrap gap-2">
    <button className={primary} onClick={()=>commit(draft,'pending')}>PI 검토 요청</button>
    <button className={button} onClick={()=>commit(draft,'draft')}>초안 저장</button>
    <button className={button} onClick={()=>{edit(null);warn('')}}>취소</button>
   </div>
  </fieldset>:entry?<article className="space-y-3 border-t pt-3">
   <div className="flex items-center justify-between gap-2">
    <button disabled={busy} className="text-xs underline" onClick={()=>{select('');warn('');comment('')}}>← 전체 기록</button>
    {mayDelete(entry)&&<button type="button" disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50" onClick={()=>{warn('');askDelete(entry)}}>
     <Trash2 size={14} aria-hidden="true"/>{deleteLabel(entry)} 삭제
    </button>}
   </div>
   {(isSchedule(entry)||isMinutes(entry))&&!pi&&<p className="text-xs text-slate-500">일정과 회의록은 PI만 삭제할 수 있습니다.</p>}
   {entry.note&&!mayDelete(entry)&&<p className="text-xs text-slate-500">{['approved','pending'].includes(entry.status)?'검토 중이거나 승인된 노트는 PI만 삭제할 수 있습니다.':'이 노트는 작성자와 PI만 삭제할 수 있습니다.'}</p>}
   <h4 className="text-base font-semibold">{entry.date} · {labels[entry.kind]} · {entry.title}</h4>
   {entry.note&&source?.team&&<p className="text-xs">일정 배정 · {source.team}</p>}
   {entry.note&&source&&<button className={button} disabled={busy} onClick={()=>select(source.key)}>연결된 실험 일정 · {source.date} {source.start} →</button>}
   {entry.note?<><NoteBody note={entry} name={name}/>
    {entry.revision>1&&<Revisions key={entry.revision} {...{path,name}} note={entry}/>}
    <div className="flex flex-wrap gap-2">
     {entry.author===userUid&&['draft','returned'].includes(entry.status)&&<button className={button} disabled={busy} onClick={()=>start(entry)}>수정</button>}
     <button className={button} disabled={busy} onClick={()=>start(entry,true)}>복사해 새 노트 작성</button>
    </div>
    {pi&&entry.status==='pending'&&<fieldset disabled={busy} className="space-y-2">
     <label>PI 검토 의견<textarea className={field} maxLength={3000} value={review} onChange={e=>comment(e.target.value)}/></label>
     <button className={primary} onClick={()=>commit(entry,'approved',true)}>승인</button> <button className={button} onClick={()=>commit(entry,'returned',true)}>보완 요청</button>
    </fieldset>}
   </>:<>
    <p>{[entry.owner,entry.state,entry.kind==='schedule'&&!entry.start?'시간 미지정':entry.start,entry.end,entry.location].filter(Boolean).join(' · ')}</p>
    <p className="whitespace-pre-wrap">{entry.notes||entry.summary}</p>
    {entry.meetingTitle&&<button className={button} type="button" onClick={()=>select('m'+entry.id)}>원본 기록 · {entry.meetingTitle} →</button>}
    {entry.decisions&&<p className="whitespace-pre-wrap">결정사항 · {entry.decisions}</p>}
    {validLink(entry.url)&&<a className="underline" href={entry.url} target="_blank" rel="noreferrer">자료 보기</a>}
    {entry.kind==='schedule'?<>
     <div className="rounded-lg bg-[#faf7f0] p-3">
      <b>참여자 및 역할 · {entry.attendeeIds?.length||0}명</b>
      <p className="mt-1">{entry.team||'미지정'}</p>
     </div>
     <p className="text-xs">{entry.published?'연구실 캘린더 연동':'세부 프로젝트 내 일정'}</p>
     {entry.linked?<button className={primary} onClick={()=>select('n'+entry.id)}>연구노트 열기 · {states[entry.linked.status]}</button>
      :entry.status!=='cancelled'&&<button className={primary} disabled={!notes.ready} onClick={()=>startSchedule(entry)}>이 일정으로 연구노트 작성</button>}
     <DetailWorkspace key={entry.id} {...scheduleProps} scheduleId={entry.id}/>
    </>:entry.minutesRecord?<><p>참석자 · {(entry.attendeeIds||[]).map(name).join(', ')||'—'}</p>
      {taskList(entry).length>0&&<MeetingRecords key={entry.key} {...meetingProps} scope={entry.id} focus={entry.focus}/>}
     </>:entry.kind==='meeting'?<><p>참석자 · {(entry.attendeeIds||[]).map(name).join(', ')}</p>{meetingSchedule}</>:<button className={button} onClick={()=>openTab(entry.tab)}>관련 탭 열기 →</button>}
   </>}
  </article>:<>
   {removed&&<div role="status" className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm"><span>‘{removed}’ 기록을 삭제했습니다.</span><button type="button" onClick={()=>setRemoved('')} aria-label="삭제 안내 닫기"><X size={15}/></button></div>}
   {empty?<div className="space-y-3 py-5 text-center">
    <BookOpen size={30} strokeWidth={1.6} className="mx-auto text-[#967133]"/>
    <h3 className="text-base font-semibold">아직 연구 기록이 없습니다</h3>
    {allowed&&<p className="text-sm text-slate-500">실험이나 회의 내용을 남기거나 다음 일정을 등록하세요.</p>}
    {createButton}
    {panel==='new'&&picker}
   </div>:<>
   <div className="flex flex-wrap items-center justify-between gap-2">
    <div className="flex items-center gap-4" role="group" aria-label="기록 유형">
     {Object.entries(tabs).map(([key,label])=><button key={key} type="button" aria-pressed={filter===key} onClick={()=>{choose(key);toggle('')}}
      className={'border-b-2 py-2 text-sm '+(filter===key?'border-[#b48a3c] font-semibold text-[#815b1b]':'border-transparent text-slate-500 hover:text-slate-800')}>{label}</button>)}
    </div>
    <div className="ml-auto flex items-center gap-1">
     <button type="button" aria-label="검색" title="검색" aria-expanded={panel==='search'} className="rounded-lg p-2 hover:bg-slate-100" onClick={()=>toggle(panel==='search'?'':'search')}><Search size={17}/></button>
     <button type="button" aria-label="상세 필터" title="상세 필터" aria-expanded={panel==='filter'} className="rounded-lg p-2 hover:bg-slate-100" onClick={()=>toggle(panel==='filter'?'':'filter')}><SlidersHorizontal size={17}/></button>
     {createButton}
    </div>
   </div>
   {panel==='new'&&picker}
   {panel==='filter'&&<div className="flex flex-wrap gap-2 rounded-lg bg-slate-50 p-3">
    {Object.entries(detailsFilters).map(([key,label])=><button type="button" key={key} aria-pressed={filter===key} className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs hover:border-amber-500" onClick={()=>{choose(key);toggle('')}}>{label}</button>)}
   </div>}
   {(panel==='search'||search||detailsFilters[filter])&&<div className="flex flex-wrap items-center gap-2">
    {detailsFilters[filter]&&<button className="flex items-center gap-1 rounded-full bg-[#faf4e8] px-3 py-1.5 text-xs" onClick={()=>choose('all')}>{detailsFilters[filter]}<X size={13}/></button>}
    {(panel==='search'||search)&&<input type="search" autoFocus={panel==='search'} aria-label="기록 검색" placeholder="제목, 내용, 담당자 검색" className="workspace-field min-w-0 flex-1 px-3 py-2" value={search} onChange={e=>find(e.target.value)} onKeyDown={e=>{if(e.key==='Escape'){find('');toggle('')}}}/>}
   </div>}
   {(pendingTasks.length>0||reviews>0||next)&&<div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-[#faf8f3] px-3 py-2 text-xs">
    {pendingTasks.length>0&&<button onClick={()=>viewFilter('actions')}>미완료 업무 <b>{pendingTasks.length}</b></button>}
    {late>0&&<button className="text-red-700" onClick={()=>viewFilter('late')}>기한 초과 <b>{late}</b></button>}
    {reviews>0&&<button onClick={()=>viewFilter('reviews')}>검토 요청 <b>{reviews}</b></button>}
    {next&&<button className="max-w-full truncate" onClick={()=>select(next.key)}>다음 실험 <b>{next.date.slice(5).replace('-','.')}</b> · {next.title}</button>}
   </div>}
   {savedCount>1&&<p role="status" className="text-sm text-emerald-700">실험 일정 {savedCount}건을 등록했습니다. <button className="underline" onClick={()=>setSavedCount(0)}>닫기</button></p>}
   <div className="divide-y divide-slate-100 border-y border-slate-100">
    {visible.map(r=><div key={r.key} className="flex items-center gap-1">
    <button type="button" disabled={busy} className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-md px-1 py-3 text-left hover:bg-amber-50/60 md:grid-cols-[92px_78px_minmax(0,1fr)_96px_142px_16px] md:px-2" onClick={()=>{select(r.key);comment('');warn('')}}>
     <span className="col-start-2 row-start-2 text-xs tabular-nums text-slate-500 md:col-auto md:row-auto">{r.date}{r.kind==='schedule'&&r.start&&<small className="block">{r.start}–{r.end}</small>}</span>
     <span className={'col-start-1 row-start-1 w-fit rounded-md px-2 py-1 text-xs font-medium md:col-auto md:row-auto '+(r.note?'bg-[#faf4e7] text-[#805d25]':'bg-slate-100 text-slate-600')}>{labels[r.kind]}</span>
     <span className="min-w-0 font-medium"><span>{r.minutesRecord&&!r.focus?r.title?.replace(/^체크리스트 · (?:업무지시 · |이슈 · )?/,''):r.title}</span>{r.team&&<small className="mt-1 block truncate font-normal text-slate-500">{r.team}</small>}</span>
     <span className="col-start-1 row-start-2 max-w-20 truncate text-xs text-slate-500 md:col-auto md:row-auto">{r.owner}</span>
     <span className={'max-w-28 md:max-w-full justify-self-end text-right text-xs '+(r.status==='approved'||r.state==='완료'?'text-emerald-700':r.status==='returned'||r.state==='기한 초과'?'text-red-700':'text-slate-500')}>{r.state==='기록'?'':r.state}</span>
     <ChevronRight size={15} className="hidden text-slate-400 md:block"/>
    </button>
    {mayDelete(r)?<button type="button" disabled={busy} title={deleteLabel(r)+' 삭제'} aria-label={r.title+' '+deleteLabel(r)+' 삭제'} onClick={()=>{warn('');askDelete(r)}} className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-2.5 text-xs text-red-700 hover:bg-red-50">
      <Trash2 size={15} aria-hidden="true"/>삭제
    </button>:<span className="hidden w-[58px] shrink-0 md:block" aria-hidden="true"/>}
    </div>)}
    {!visible.length&&<div className="space-y-2 py-6 text-center text-slate-500">{loading?'기록 조회 중…':<>표시할 기록이 없습니다.<div><button type="button" className="text-[#805d25] underline" onClick={()=>viewFilter('all')}>전체 기록 보기</button></div></>}</div>}
   </div>
   </>}
   {(sub.objective||sub.dueDate||latest||tasks.length>0||schedules.length>0)&&<details className="text-xs text-slate-500">
    <summary className="cursor-pointer py-1">프로젝트 진행 현황</summary>
    <div className="mt-1 space-y-2 rounded-lg bg-slate-50 p-3">
     {sub.objective&&<p className="whitespace-pre-wrap">목표 · {sub.objective}</p>}
     {sub.dueDate&&<p>기한 · {sub.dueDate}</p>}
     {tasks.length>0&&<button className="block underline" onClick={()=>viewFilter('work')}>업무 완료 {tasks.length-pendingTasks.length}/{tasks.length}건</button>}
     {latest&&<button className="block text-left" onClick={()=>select('m'+latest.id)}>최근 회의 · {latest.date} · {latest.decisions||latest.title}</button>}
     {!!schedules.length&&<ExperimentTimeline rows={schedules} name={name}/>}
    </div>
   </details>}
  </>}
  {target&&<dialog ref={confirmRef} aria-labelledby="delete-note-heading" onCancel={e=>{if(busy)e.preventDefault();else{askDelete(null);warn('')}}} className="m-auto w-[min(92vw,420px)] rounded-xl bg-white p-5 text-slate-800 shadow-xl backdrop:bg-slate-900/30">
   <h3 id="delete-note-heading" className="text-base font-semibold">{deleteLabel(target)} 삭제를 진행할까요?</h3>
   <p className="my-3 rounded-lg bg-slate-50 p-3 break-words">{target.date} · {target.authorName||target.owner}<br/><b>{target.title}</b></p>
   {target.note?<p>노트와 수정 이력은 복구할 수 없습니다. 연결된 실험 일정과 외부 파일은 유지됩니다.</p>
    :isMinutes(target)?<p>회의록{taskList(target).length>0?'과 후속 업무 '+taskList(target).length+'건 및 진행 이력':''}을 삭제합니다. 복구할 수 없습니다.</p>
    :<p>선택한 날짜의 일정 한 건{target.published?'과 연결된 연구실 캘린더 일정':''}을 삭제합니다. 다른 날짜의 일정과 작성한 연구노트는 유지됩니다.</p>}
   {target.status==='approved'&&<p className="mt-2">개인 성과의 승인 노트 집계에서도 제외됩니다.</p>}
   {error&&<p className="mt-2 text-red-700" role="alert">{error}</p>}
   <div className="mt-4 flex justify-end gap-2">
    <button type="button" autoFocus disabled={busy} className={button} onClick={()=>{askDelete(null);warn('')}}>취소</button>
    <button type="button" disabled={busy} className="rounded-lg bg-red-700 px-4 py-2 text-white disabled:opacity-50" onClick={()=>removeNote(target)}>{busy?'삭제 중…':'삭제 확인'}</button>
   </div>
  </dialog>}
  {!target&&error&&<p role="alert" className="text-red-700">{error}</p>}
 </section>
}

function ApprovedNotes({project,sub,uid,months}){
 const result=useRows([...scopePath(project,sub),'notebook'],true)
 const relevant=result.rows.filter(n=>n.status==='approved'&&months.includes(n.date.slice(0,7))&&(n.author===uid||n.participants.includes(uid)))
 if(result.error)return <p>{sub.title} · 연구노트 조회 권한을 확인하세요.</p>
 if(!result.ready)return <p>{sub.title} · 조회 중…</p>
 return <div className="py-1"><b>{sub.title} · {relevant.length}건</b>
  {relevant.map(n=><p key={n.id}>{n.date} · {labels[n.kind]} · {n.title} · {n.author===uid?'작성':'참여'} · {number(n.id)}</p>)}
 </div>
}
export function NotebookPerformance({projects,uid,months}){
 const [open,toggle]=useState(false)
 return <details className="workspace-card p-3 text-sm" onToggle={e=>toggle(e.currentTarget.open)}>
  <summary className="cursor-pointer font-semibold">이번 반기 승인 연구노트 (Approved notes)</summary>
  <p className="py-2 text-xs">작성 또는 참여한 기록입니다. 목표 달성률에는 합산하지 않습니다.</p>
  {open&&projects.flatMap(p=>(p.subprojects||[]).filter(s=>s.participantIds?.includes(uid)||p.pl?.uid===uid||p.pi?.uid===uid).map(s=>
   <ApprovedNotes key={p.id+'-'+s.id} project={p} sub={s} uid={uid} months={months}/>))}
 </details>
}
