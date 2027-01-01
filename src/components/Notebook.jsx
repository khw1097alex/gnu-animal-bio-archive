import MeetingRecords from './MeetingRecords'
import {ExperimentTimeline} from './WorkspaceVisuals'
import DetailWorkspace,{isExperimentPI} from './DetailWorkspace'
import {savedView,useRememberView} from '../services/projectHistory'
import {useState,useEffect} from 'react'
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

const mainFilters={all:'전체 기록',minutes:'회의록',experiment:'실험기록',results:'결과분석',issue:'이슈',task:'업무지시',schedule:'실험 일정'}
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
function matchesFilter(r,filter,ready){
 switch(filter){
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
 const select=id=>{setLocalNote(id);onNote?.(id)}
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
  return {...r,key:'s'+r.id,kind:'schedule',attendeeIds,team:teamLabel({attendeeIds,roles:r.roles}),owner:name(r.ownerUid),stage,linked,
   state:stage+' · '+(linked?states[linked.status]:!notes.ready?'미확인':r.status==='cancelled'?'—':'미작성')}
 })
 const entries=[
  ...schedules,
  ...notes.rows.map(n=>({...n,key:'n'+n.id,note:true,owner:n.authorName,state:states[n.status]})),
  ...meetings.map(m=>{
    const list=taskList(m),remaining=list.filter(t=>!closed(t)),kind=kindOf(m)
    return {...m,key:'m'+m.id,kind,owner:name(m.createdBy),minutesRecord:true,
      state:!list.length?'기록':!remaining.length?'완료':remaining.some(overdue)?'기한 초과':remaining.some(t=>t.status==='review')?'검토 요청':'진행 중 '+remaining.length+'건'}
  }),
  ...records.rows.filter(r=>['meeting','pdf'].includes(r.kind)).map(r=>({...r,key:'s'+r.id,
   date:r.date||stamp(r.createdAt).slice(0,10),kind:r.kind,
   tab:r.kind==='pdf'?'literature':undefined,owner:name(r.ownerUid),state:states[r.status]||'등록'})),
  ...(sub.results||[]).map(r=>({...r,key:'r'+r.id,kind:'shared',tab:'results',owner:name(r.ownerUid),state:'공유'}))
 ].sort((a,b)=>String(b.date||'').localeCompare(a.date||'')||(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0))
 // Only split tasks for work filters. The full timeline keeps a single row per original record.
 const workViews=['actions','late','reviews','task','issue']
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
 const [savedCount,setSavedCount]=useState(0)
 const adding=active==='new-schedule'
 const mode=Object.hasOwn(modes,active)?modes[active]:null
 const meetingProps={project,sub,people,userUid,canEdit,onSave,busy:parentBusy,canManage:manager,approvedMember:member,preview,source:minutes}
 const next=schedules.filter(s=>['오늘','예정','진행 중'].includes(s.stage)).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start))[0]
 const viewFilter=key=>{choose(key);find('');select('')}
 const metrics=[
  ['최근 회의',latest?.date||'—',()=>latest?select('m'+latest.id):viewFilter('minutes')],
  ['미완료 업무',pendingTasks.length+'건',()=>viewFilter('actions')],
  ['기한 초과',pendingTasks.filter(overdue).length+'건',()=>viewFilter('late')],
  ['검토 요청',pendingNotes+tasks.filter(t=>t.status==='review').length+'건',()=>viewFilter('reviews')],
  ['다음 실험',next?.date||'—',()=>next?select(next.key):viewFilter('upcoming')]
 ]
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
  <div className="flex flex-wrap items-center justify-between gap-2">
   <h3 className="font-semibold">통합 연구노트 <small className="text-slate-500">(Lab notebook)</small></h3>
   {allowed&&!draft&&!adding&&!mode&&!entry&&active!=='meeting-plan'&&<div className="flex flex-wrap gap-2">
    <button className={button} onClick={()=>select('meeting-plan')}>회의 일정</button>
    <button className={button} onClick={()=>select('new-minutes')}>＋ 회의록 작성</button>
    {allowed&&!entry&&<button className={button} onClick={()=>{setSavedCount(0);select('new-schedule')}}>＋ 실험 일정 등록</button>}
    <button disabled={!notes.ready} className={primary} onClick={()=>start()}>＋ 연구노트 작성</button></div>}
  </div>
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
   <button disabled={busy} className="text-xs underline" onClick={()=>{select('');warn('');comment('')}}>← 전체 기록</button>
   <h4 className="text-base font-semibold">{entry.date} · {labels[entry.kind]} · {entry.title}</h4>
   {entry.note&&source?.team&&<p className="text-xs">일정 배정 · {source.team}</p>}
   {entry.note&&source&&<button className={button} onClick={()=>select(source.key)}>연결된 실험 일정 · {source.date} {source.start} →</button>}
   {entry.note?<><NoteBody note={entry} name={name}/>
    {entry.revision>1&&<Revisions key={entry.revision} {...{path,name}} note={entry}/>}
    <div className="flex flex-wrap gap-2">
     {entry.author===userUid&&['draft','returned'].includes(entry.status)&&<button className={button} onClick={()=>start(entry)}>수정</button>}
     <button className={button} onClick={()=>start(entry,true)}>복사해 새 노트 작성</button>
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
   <div className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-5">
    {metrics.map(([label,value,go],i)=><button type="button" key={label} className="bg-white px-2 py-2 text-left last:col-span-2 hover:bg-amber-50 sm:px-3 sm:last:col-span-1" onClick={go}>
     <span className="block text-xs text-slate-500">{label}</span>
     <b className={'tabular-nums '+(i===2&&value!=='0건'?'text-red-700':'text-slate-800')}>{(!minutes.ready&&i<4||!records.ready&&i===4||!notes.ready&&i===3)&&!preview?'—':value}</b>
    </button>)}
   </div>
   <details className="text-xs text-slate-600"><summary className="cursor-pointer">연구 목표 · {sub.dueDate||'기한 미정'}　업무 완료 {tasks.length-pendingTasks.length}/{tasks.length}건</summary>
    <p className="mt-1 whitespace-pre-wrap">{sub.objective||'목표 미등록'}</p></details>
   {latest?.decisions&&<button className="block w-full truncate rounded-lg bg-[#faf7f0] px-3 py-2 text-left text-xs" onClick={()=>select('m'+latest.id)}>최근 결정 · {latest.decisions}</button>}
   {!!schedules.length&&<details><summary className="cursor-pointer text-xs font-semibold text-[#805a15]">주간 실험 일정 (Weekly schedule)</summary>
    <ExperimentTimeline rows={schedules} name={name}/>
   </details>}
   {savedCount>1&&<p role="status" className="text-sm text-emerald-700">실험 일정 {savedCount}건을 등록했습니다. <button className="underline" onClick={()=>setSavedCount(0)}>닫기</button></p>}
   <div className="flex flex-wrap gap-1">
    {Object.entries(mainFilters).map(([key,label])=>
     <button key={key} aria-pressed={filter===key} className={'rounded-lg border px-2 py-1.5 text-xs '+(filter===key?'border-[#d8b16e] bg-[#fbf3e4] text-[#805a15]':'border-slate-200')} onClick={()=>choose(key)}>{label}</button>)}
   </div>
   <div className="flex flex-wrap items-center gap-2">
    <select className="rounded-lg border bg-white p-2" aria-label="기록 필터" value={filter} onChange={e=>choose(e.target.value)}>{Object.entries({...mainFilters,notes:'연구노트만',...scheduleFilters,...labels,...extraFilters}).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
    <input type="search" className="min-w-0 flex-1 rounded-lg border bg-white p-2" aria-label="기록 검색" placeholder="제목·내용·작성자 검색" value={search} onChange={e=>find(e.target.value)}/>
    <span className="text-xs">{visible.length}건</span>
    {allowed&&['issue','task'].includes(filter)&&<button className={button} onClick={()=>select('new-'+filter)}>＋ {labels[filter]} 등록</button>}
   </div>
   <div className="divide-y divide-slate-100">
    <div className="hidden grid-cols-[100px_90px_minmax(0,1fr)_100px_154px] gap-2 bg-slate-50 px-2 py-2 text-xs text-slate-500 md:grid">{['일자','구분','연구 내용','담당·작성','상태 / 연구노트'].map(t=><span key={t}>{t}</span>)}</div>
    {visible.map(r=><button key={r.key} className="grid w-full grid-cols-2 items-center gap-2 px-2 py-3 text-left hover:bg-amber-50 md:grid-cols-[100px_90px_minmax(0,1fr)_100px_154px]" onClick={()=>{select(r.key);comment('');warn('')}}>
     <span className="text-xs tabular-nums text-slate-600">{r.date}{r.kind==='schedule'&&<small className="block">{r.start?r.start+'–'+r.end:'시간 미지정'}</small>}</span>
     <span className={'text-xs font-semibold '+(r.note?'text-[#835d1f]':'text-slate-600')}>{labels[r.kind]}</span>
     <span className="col-span-2 font-medium md:col-span-1"><span>{r.title}</span>{r.team&&<small className="mt-1 block font-normal text-slate-500">{r.team}</small>}</span>
     <span className="truncate text-xs">{r.owner}</span><span className={'text-xs '+(r.status==='approved'?'text-emerald-700':r.status==='returned'||r.state==='기한 초과'?'text-red-700':'text-slate-600')}>{r.state} ›</span>
    </button>)}
    {!visible.length&&<p className="py-4 text-center text-slate-500">{!preview&&!notes.ready&&!notes.error?'기록 조회 중…':'표시할 기록이 없습니다.'}</p>}
   </div>
  </>}
  {error&&<p role="alert" className="text-red-700">{error}</p>}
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
