import {useRecipients,deliveryWarning} from './ContactSettings'
import {ExperimentTimeline} from './WorkspaceVisuals'
import {useEffect,useState} from 'react'
import {collection,doc,onSnapshot,runTransaction,serverTimestamp,getDocFromServer,setDoc} from 'firebase/firestore'
import {GoogleAuthProvider,reauthenticateWithPopup} from 'firebase/auth'
import {db,auth} from '../firebase'
import {ADMIN_EMAILS,isAdminEmail} from '../config/admin'
import {CalendarDays,FileText,FolderOpen,Mail,Plus} from 'lucide-react'
const panel='workspace-card p-4 space-y-3',field='workspace-field w-full px-3 py-2 text-sm',btn='workspace-button bg-[#8B6F3D] px-3 py-2 text-white text-sm disabled:opacity-40',outline='workspace-button border border-slate-200 px-3 py-2 text-sm text-[#72582D] disabled:opacity-40'
const dateNow=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'})
const val=(f,k)=>String(f.get(k)||'').trim()
const idPattern=/^[A-Za-z0-9_-]{10,180}$/
const emailPattern=/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/
const googleFolder=id=>'https://drive.google.com/drive/folders/'+id
const googleFile=id=>'https://drive.google.com/file/d/'+id+'/view'
function driveId(url,kind){try{const u=new URL(url);if(u.protocol!=='https:'||u.hostname!=='drive.google.com')return '';const m=u.pathname.match(kind==='folder'?/\/folders\/([A-Za-z0-9_-]+)/:/\/file\/d\/([A-Za-z0-9_-]+)/);const id=m?.[1]||(kind==='pdf'?u.searchParams.get('id'):'');return idPattern.test(id||'')?id:''}catch{return ''}}
function roster(project){const map=new Map();for(const p of [project.pi,project.pl,...(project.members||[]).slice(0,50)])if(p?.uid)map.set(p.uid,{...p,email:p.email|| (p.uid===project.pi?.uid?ADMIN_EMAILS[0]:'')});if(!project.pi?.uid&&ADMIN_EMAILS[0])map.set('pi:'+ADMIN_EMAILS[0],{uid:'pi:'+ADMIN_EMAILS[0],name:'김현욱 (PI)',email:ADMIN_EMAILS[0]});return [...map.values()]}
function useRecords(project,sub,kind,allowed,preview){
 const index=sub.storageIndex??(project.subprojects||[]).findIndex(s=>s.id===sub.id),key=project.id+'/'+sub.id+'/'+kind+'/'+index
 const [state,setState]=useState({key:'',rows:[],ready:false,error:''})
 useEffect(()=>{setState({key,rows:[],ready:false,error:''});if(!allowed||preview||index<0)return
 return onSnapshot(collection(db,'research_projects',project.id,'detail_records',sub.id,'scope',String(index),'records'),{includeMetadataChanges:true},snap=>{if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)setState({key,rows:snap.docs.map(d=>({...d.data(),id:d.id})).filter(d=>kind==='literature'?['folder','pdf'].includes(d.kind):d.kind===kind),ready:true,error:''})},e=>setState({key,rows:[],ready:false,error:e.code||e.message}))
 },[key,allowed,preview])
 return {...(state.key===key?state:{rows:[],ready:false,error:''}),index}
}
export function isExperimentPI(project,person){
 return person.uid===project.pi?.uid||person.uid?.startsWith('pi:')||isAdminEmail(person.email||'')
}
function ExperimentDates({dates,change}){
 const today=dateNow()
 const [month,setMonth]=useState(()=>dates[0]?.slice(0,7)||today.slice(0,7))
 const [year,m]=month.split('-').map(Number)
 const first=new Date(Date.UTC(year,m-1,1)).getUTCDay()
 const count=new Date(Date.UTC(year,m,0)).getUTCDate()
 const shift=delta=>setMonth(new Date(Date.UTC(year,m-1+delta,1)).toISOString().slice(0,7))
 const toggle=date=>change(dates.includes(date)?dates.filter(d=>d!==date):[...dates,date].sort())
 return <div className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-[minmax(260px,350px)_1fr]">
  <div className="min-w-0">
   <div className="flex items-center justify-between">
    <button type="button" aria-label="이전 달" disabled={month==='2000-01'} className="rounded px-3 py-1 hover:bg-amber-50" onClick={()=>shift(-1)}>‹</button>
    <b>{year}년 {m}월</b>
    <button type="button" aria-label="다음 달" disabled={month==='2099-12'} className="rounded px-3 py-1 hover:bg-amber-50" onClick={()=>shift(1)}>›</button>
   </div>
   <div className="grid grid-cols-7 gap-0.5 text-center text-xs">
    {[...'일월화수목금토'].map(day=><span className="py-1 text-slate-500" key={day}>{day}</span>)}
    {Array.from({length:count},(_,i)=>{
     const date=month+'-'+String(i+1).padStart(2,'0'),selected=dates.includes(date)
     return <button key={date} type="button" aria-label={date} aria-pressed={selected} style={i===0?{gridColumnStart:first+1}:undefined}
      onClick={()=>toggle(date)} className={'min-h-9 rounded-lg border '+(selected?'border-[#c08d35] bg-[#f9e7bf] font-bold text-[#704810]':'hover:bg-amber-50 '+(date===today?'border-[#c08d35]':'border-transparent'))}>{i+1}</button>
    })}
   </div>
  </div>
  <div className="min-w-0 space-y-2 text-sm">
   <div className="flex flex-wrap items-center justify-between gap-2"><b aria-live="polite">실험일 · {dates.length}일 선택</b>
    <button className="text-xs underline disabled:opacity-40" type="button" disabled={!dates.length} onClick={()=>change([])}>선택 해제</button></div>
   <p className="text-xs text-slate-600">달력에서 실험할 날짜를 모두 선택하세요. 참여자와 역할은 모든 날짜에 동일하게 적용됩니다.</p>
   <div className="flex max-h-44 flex-wrap gap-1 overflow-y-auto">
    {dates.map(date=><button type="button" key={date} aria-label={date+' 선택 해제'} className="rounded-lg bg-[#fbf5e9] px-2 py-1.5 text-xs text-[#805a15]" onClick={()=>toggle(date)}>{date} ×</button>)}
   </div>
  </div>
 </div>
}
function ExperimentTeam({members,roles,change,disabled}){
 const count=Object.keys(roles).length
 return <fieldset disabled={disabled} className="min-w-0 rounded-xl border border-slate-200 px-3 py-2">
  <legend className="px-1 text-sm font-semibold">참여자 및 역할 (Participants & roles) · {count}명</legend>
  <p className="mb-1 text-xs text-slate-500">역할은 80자까지 입력할 수 있습니다. 비워 두면 ‘참여’로 표시됩니다.</p>
  {!members.length&&<p className="py-2 text-xs">세부 프로젝트에 등록된 참여자가 없습니다.</p>}
  <div className="grid gap-x-5 sm:grid-cols-2">{members.map(p=>{
   const selected=Object.hasOwn(roles,p.uid)
   return <div key={p.uid} className="flex min-h-11 items-center justify-between gap-2 border-b border-slate-100 py-1">
    <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
     <input type="checkbox" checked={selected} disabled={!selected&&count>=50} onChange={e=>{
      const next={...roles}
      if(selected)delete next[p.uid]
      else next[p.uid]=''
      change(next)
     }}/><span className="break-words">{p.name||p.email||p.uid}</span>
    </label>
    {selected&&<input type="text" maxLength={80} placeholder="역할 직접 입력" className="min-w-0 w-3/5 rounded-lg border border-[#dbc79e] bg-white px-2 py-2 text-sm"
      aria-label={(p.name||p.uid)+' 역할'} value={roles[p.uid]} onChange={e=>change({...roles,[p.uid]:e.target.value})}/>}

   </div>
  })}</div>
 </fieldset>
}
export default function DetailWorkspace({embeddedMeeting,designPlan,onScheduled,scheduleId,project,sub,kind,canEdit,meetingManage,meetingMember,preview,userUid}){
 const current=auth.currentUser,admin=!!(current?.emailVerified&&isAdminEmail(current.email)),people=roster(project),isParticipant=(sub.participantIds||[]).includes(userUid)&&(project.members||[]).some(p=>p.uid===userUid&&p.email===current?.email)
 const allowed=!!userUid&&!preview&&(admin||meetingManage||(meetingMember&&isParticipant))
 const data=useRecords(project,sub,kind,allowed,preview),[error,setError]=useState(''),[busy,setBusy]=useState(false),[driveFiles,setDriveFiles]=useState([]),[driveBusy,setDriveBusy]=useState(false),[driveMessage,setDriveMessage]=useState(''),[attendees,setAttendees]=useState([]),[published,setPublished]=useState(kind==='experiment'),[invite,setInvite]=useState(null),[notice,setNotice]=useState(''),[diagnostic,setDiagnostic]=useState(null)
 const [selection,setDates]=useState([])
 const planId=day=>designPlan.prefix+day.replaceAll('-','')
 const dates=designPlan?designPlan.dates.filter(day=>!data.rows.some(r=>r.id===planId(day))):selection
 const [timed,setTimed]=useState(false)
 const [savingDates,setSavingDates]=useState(false)
 const [roles,setRoles]=useState({})
 const [editing,setEditing]=useState(null)
 const members=people.filter(p=>sub.participantIds?.includes(p.uid)&&!isExperimentPI(project,p))
 const assignments=()=>{
  const ids=members.filter(p=>Object.hasOwn(roles,p.uid)).map(p=>p.uid)
  return {attendeeIds:ids,roles:Object.fromEntries(ids.map(id=>[id,roles[id].trim()||'참여']))}
 }
 const team=<ExperimentTeam members={members} roles={roles} change={setRoles} disabled={busy}/>
 const folder=data.rows.find(x=>x.kind==='folder'&&x.ownerUid===userUid)
 const mayWrite=allowed&&data.ready&&!busy&&!savingDates
 const name=uid=>people.find(p=>p.uid===uid)?.name||uid
 const ref=id=>doc(db,'research_projects',project.id,'detail_records',sub.id,'scope',String(data.index),'records',id)
 async function saveRecord(id,payload,existing=null,calendarPayload=null){
  if(!mayWrite||!current?.emailVerified)return false;setBusy(true);setError('');setDiagnostic(null)
  let phase='인증 토큰 갱신 (Refresh authorization)',claims=null
  try{
   const token=await current.getIdTokenResult(true);claims=token.claims
   phase='Firestore 문서 저장 (Save Firestore document)'
   let calendarName=''
   if(calendarPayload){if(admin)calendarName='김현욱 (Hyun-Wook Kim)';else{const u=await getDocFromServer(doc(db,'lab_users',current.uid));calendarName=u.data()?.profile?.name||'';if(!calendarName)throw Error('연구실원 이름 확인 필요 (Profile required).')}}
   if(!existing&&!calendarPayload&&!designPlan&&payload.kind!=='folder'){
    await setDoc(ref(id),{...payload,subIndex:data.index,ownerUid:current.uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});return true
   }
   await runTransaction(db,async tx=>{
    const r=ref(id),snap=await tx.get(r);let eventRef=null,eventSnap=null
    if(calendarPayload||(existing?.published&&payload.status)){const d=calendarPayload?.date||existing.date;eventRef=doc(db,'lab_calendar',d.slice(0,7),'events',id);eventSnap=await tx.get(eventRef)}
    if(existing){if(!snap.exists()||snap.data().ownerUid!==existing.ownerUid||snap.data().updatedAt?.seconds!==existing.updatedAt?.seconds||snap.data().updatedAt?.nanoseconds!==existing.updatedAt?.nanoseconds)throw Error('기록이 변경되었습니다. 다시 확인하세요. (Record changed.)')
      tx.update(r,{...payload,updatedAt:serverTimestamp()})
      if(existing.published&&payload.status){if(!eventSnap?.exists())throw Error('연결된 통합 일정이 없습니다. (Linked calendar event missing.)');tx.update(eventRef,{status:payload.status,updatedAt:serverTimestamp()})}
    }else{if(snap.exists())throw Error('이미 등록된 기록입니다. (Already registered.)')
      tx.set(r,{...payload,subIndex:data.index,ownerUid:current.uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp()})
      if(calendarPayload){if(eventSnap.exists())throw Error('통합 일정이 이미 등록되어 있습니다. (Calendar event exists.)');tx.set(eventRef,{...calendarPayload,ownerUid:current.uid,ownerName:calendarName,createdAt:serverTimestamp(),updatedAt:serverTimestamp()})}
    }
   });return true
  }catch(e){if(e.code==='permission-denied')setDiagnostic({phase,project:db.app.options.projectId,email:current.email,verified:claims?.email_verified===true,tokenEmail:claims?.email||'없음 (None)',audience:claims?.aud||'없음 (None)',pi:admin,path:ref(id).path,error:e.message||e.code});setError(e.code==='permission-denied'?'Firebase 저장 권한 거부 (permission-denied). 최신 Firestore 규칙 게시 여부와 로그인 계정을 확인하세요. PI는 이메일 인증이 완료된 관리자 계정이어야 합니다.':e.code||e.message||'저장 실패 (Save failed)');return false}finally{setBusy(false)}
 }
 async function saveFolder(e){e.preventDefault();const f=new FormData(e.currentTarget),id=driveId(val(f,'url'),'folder');if(!id){setError('Google Drive 폴더 공유 링크를 확인하세요. (Use a Drive folder link.)');return}
 if(await saveRecord('folder-'+userUid,{kind:'folder',driveId:id,title:val(f,'title')||'문헌 폴더 (Reference folder)'},folder||null)){setDriveFiles([]);setDriveMessage('')}}
 async function loadPdfs(){
  if(!folder||!mayWrite)return;setDriveBusy(true);setDriveMessage('');setDriveFiles([])
  try{const provider=new GoogleAuthProvider();provider.addScope('https://www.googleapis.com/auth/drive.metadata.readonly');provider.setCustomParameters({prompt:'consent'});const result=await reauthenticateWithPopup(current,provider),token=GoogleAuthProvider.credentialFromResult(result)?.accessToken;if(!token)throw Error('Drive 접근 동의가 필요합니다. (Drive consent required.)')
    let next='',list=[];do{const params=new URLSearchParams({q:"'"+folder.driveId+"' in parents and trashed = false and mimeType = 'application/pdf'",fields:'nextPageToken,files(id,name,webViewLink)',pageSize:'100',orderBy:'name',supportsAllDrives:'true',includeItemsFromAllDrives:'true',...(next?{pageToken:next}:{})})
     const res=await fetch('https://www.googleapis.com/drive/v3/files?'+params,{headers:{Authorization:'Bearer '+token}});if(!res.ok)throw Error('Drive API '+res.status+' · API 활성화 및 폴더 접근 권한 확인 필요 (Check API and folder permissions)');const body=await res.json();list.push(...(body.files||[]));next=body.nextPageToken||''
    }while(next&&list.length<500);setDriveFiles(list);setDriveMessage(list.length+'개 PDF (PDFs)'+(next?' (최대 500개 표시) (Up to 500)':'')+' · 파일명 및 링크만 조회 (File names and links only)')
  }catch(e){setDriveMessage('PDF 조회 실패 (Could not load PDFs): '+(e.code||e.message)+' · 직접 링크 등록을 이용할 수 있습니다. (You can add links directly.)')}finally{setDriveBusy(false)}
 }
 async function registerPdf(id,title,summary=''){if(!idPattern.test(id)||!title.trim()){setError('PDF 링크와 제목을 확인하세요. (Check PDF link and title.)');return false}
 if(data.rows.some(x=>x.kind==='pdf'&&x.driveId===id&&x.ownerUid===userUid)){setError('이미 등록한 PDF입니다. (Already linked.)');return false}
 return saveRecord(crypto.randomUUID(),{kind:'pdf',driveId:id,title:title.trim().slice(0,300),summary:summary.slice(0,2000)})}
 async function addPdf(e){e.preventDefault();const form=e.currentTarget,f=new FormData(form);if(await registerPdf(driveId(val(f,'url'),'pdf'),val(f,'title'),val(f,'summary')))form.reset()}
 async function addSchedule(e){e.preventDefault();const form=e.currentTarget,f=new FormData(form),title=val(f,'title'),date=val(f,'date'),start=val(f,'start'),end=val(f,'end'),location=val(f,'location'),notes=val(f,'notes')
 const experiment=kind==='experiment'
 const days=experiment?dates:[date]
 if(!days.length){setError('실험일을 한 개 이상 선택하세요.');return}
 if(!title||days.some(day=>!/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(day))||((!experiment||timed)&&(!start||!end||end<=start))){
  setError('일정명과 일자, 지정한 시작·종료 시간을 확인하세요.');return
 }
 if(!experiment&&!attendees.length){setError('참석자를 선택하세요. (Select attendees.)');return}
 if(!mayWrite)return
 const publish=experiment&&published
 const base={kind,title,start,end,location,notes,status:'planned',...(experiment?assignments():{attendeeIds:[...attendees]}),published:publish}
 const ids=[]
 setSavingDates(true);setNotice('')
 try{
  // A schedule and its calendar entry commit together. Retry only unfinished dates.
  for(const day of days){
   const id=designPlan?planId(day):crypto.randomUUID()
   const calendar=publish?{date:day,category:'experiment',title:('실험 · '+title).slice(0,200),start,end,location,notes:'',status:'planned'}:null
   if(!await saveRecord(id,{...base,date:day},null,calendar)){
    if(experiment)setDates(days.slice(ids.length))
    if(experiment)setNotice(ids.length+'건 등록 완료 · '+day+' 저장 실패. 남은 날짜만 다시 등록하세요.')
    return
   }
   ids.push(id)
   if(days.length>1)setNotice(ids.length+' / '+days.length+'건 등록 중')
  }
  form.reset();setAttendees([]);setRoles({});setPublished(experiment);setDates([]);setTimed(false)
  setNotice('일정 등록 완료 (Schedule saved)')
  if(experiment)onScheduled?.(ids[0],ids.length)
  else setInvite({...base,date})
 }finally{setSavingDates(false)}
 }
 const routes=useRecipients(kind==='meeting'&&invite?people:[])
 const addresses=r=>!routes.ready?[]:[...new Set((r.attendeeIds||[]).map(uid=>routes.address(people.find(p=>p.uid===uid))).filter(x=>emailPattern.test(x||'')))]
 const calUrl=r=>{const stamp=t=>new Date(r.date+'T'+t+':00+09:00').toISOString().replace(/[-:]/g,'').replace('.000','');return 'https://calendar.google.com/calendar/render?'+new URLSearchParams({action:'TEMPLATE',text:r.title,dates:stamp(r.start)+'/'+stamp(r.end),ctz:'Asia/Seoul',location:r.location||'',details:'세부 프로젝트 (Subproject): '+sub.title})}
 const mailUrl=r=>{const subject='[연구실 회의 초대] (Lab meeting invitation) '+r.title,body='안녕하세요. (Hello.)\n\n아래 회의 일정을 공유드립니다. (Here are the meeting details.)\n회의 (Meeting): '+r.title+'\n일시 (Date and time): '+r.date+' '+r.start+'–'+r.end+' (KST)\n장소 (Location): '+(r.location||'미정 (TBD)')+'\n세부 프로젝트 (Subproject): '+sub.title+'\n\nGoogle Calendar에 추가 (Add to Google Calendar):\n'+calUrl(r)+'\n\n감사합니다. (Thank you.)';return 'https://mail.google.com/mail/?'+new URLSearchParams({view:'cm',fs:'1',to:addresses(r).join(','),su:subject,body})}
 if(preview)return <section className={panel}><p className="text-sm text-slate-500">예시 프로젝트는 등록할 수 없습니다. (Preview only.)</p></section>
 if(!allowed)return <section className={panel}><p className="text-sm text-slate-500">세부 프로젝트 참여 권한이 필요합니다. (Participant access required.)</p></section>
 const statusActions=r=>(r.status==='planned'&&(admin||r.ownerUid===userUid)&&<div className="flex gap-2"><button type="button" className={outline} disabled={!mayWrite} onClick={()=>saveRecord(r.id,{status:'done'},r)}>완료 (Complete)</button><button type="button" className={outline} disabled={!mayWrite} onClick={()=>{if(confirm('일정을 취소하시겠습니까? (Cancel schedule?)'))saveRecord(r.id,{status:'cancelled'},r)}}>취소 (Cancel)</button></div>)
 if(scheduleId){
  const row=data.rows.find(r=>r.id===scheduleId)
  return <div className="space-y-2">
   {row?.status==='planned'&&(admin||row.ownerUid===userUid)&&(editing?
    <form className="space-y-2" onSubmit={async e=>{
     e.preventDefault()
     if(await saveRecord(editing.id,assignments(),editing))setEditing(null)
    }}>
     {team}
     <div className="flex gap-2">
      <button disabled={!mayWrite} className={btn}>배정 저장</button>
      <button type="button" className={outline} disabled={busy} onClick={()=>setEditing(null)}>수정 취소</button>
     </div>
    </form>:<div className="flex flex-wrap gap-2">
     <button type="button" className={outline} disabled={!mayWrite} onClick={()=>{
      setError('')
      setRoles(Object.fromEntries(members.filter(p=>row.attendeeIds?.includes(p.uid)).map(p=>[p.uid,row.roles?.[p.uid]||'참여'])))
      setEditing(row)
     }}>참여자·역할 수정</button>
     {statusActions(row)}
    </div>)} 
   {(error||data.error)&&<p role="alert" className="text-red-700">{error||data.error}</p>}
  </div>
 }
 const content=<section className={panel}><div className="flex items-center gap-2">{kind==='literature'?<FolderOpen className="h-5 w-5 text-[#8B6F3D]"/>:<CalendarDays className="h-5 w-5 text-[#8B6F3D]"/>}<div><h3 className="font-bold">{kind==='literature'?'PM별 Google Drive 문헌 연동 (Member Drive folders)':kind==='meeting'?'회의 일정 설정 및 초대 (Meetings and invitations)':'실험 일정 관리 (Experiment schedule)'}</h3><p className="text-xs text-slate-500">{kind==='literature'?'Researcher Drive Sources & RAG References':kind==='meeting'?'Meeting Scheduling & Invitations':'Experiment Schedule · KST'}</p></div></div>
 {data.error?<p role="alert" className="text-sm text-red-700">조회 실패 (Check Firebase rules): {data.error}</p>:!data.ready?<p className="text-sm text-slate-500">기록 조회 중 (Loading)</p>:null}
 {kind==='literature'?<><p className="text-xs text-slate-600">각 참여 연구원이 자신의 Drive 폴더를 지정합니다. 링크는 세부 프로젝트 참여자와 공유되며 Google Drive의 실제 파일 접근권한은 변경되지 않습니다. 기존 RAG 원문 PDF 연결용이며 자동 임베딩이나 색인은 수행하지 않습니다. PDF 목록 자동 조회 시 Google Drive 파일 메타데이터 읽기 권한에 별도 동의해야 합니다. 파일 내용이나 토큰을 저장하지 않습니다. (Each participant sets a Drive folder. Links are shared with subproject members. Drive permissions still apply.)</p>
 <form key={folder?.driveId||'new-folder'} className="grid gap-2 sm:grid-cols-2" onSubmit={saveFolder}><label className="text-sm">폴더명 (Folder Name)<input name="title" maxLength={300} defaultValue={folder?.title||''} className={field}/></label><label className="text-sm">Google Drive 폴더 링크 (Google Drive folder link)<input required name="url" type="url" defaultValue={folder?googleFolder(folder.driveId):''} className={field}/></label><button disabled={!mayWrite} className={btn}>내 폴더 저장 (Save My Folder)</button></form>
 <div className="space-y-2">{data.rows.filter(x=>x.kind==='folder').map(x=><div key={x.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3 text-sm"><span><b>{x.title}</b><br/><span className="text-xs text-slate-500">{name(x.ownerUid)}</span></span><a href={googleFolder(x.driveId)} target="_blank" rel="noreferrer" className={outline}>Drive 열기 (Open Drive)</a></div>)}</div>
 {folder&&<><button disabled={!mayWrite||driveBusy} type="button" className={outline} onClick={loadPdfs}>{driveBusy?'조회 중 (Loading)':'내 폴더 PDF 목록 불러오기 (Google 권한 동의) (Load PDFs from my folder with Google permission)'}</button>{driveMessage&&<p className="text-xs text-slate-600">{driveMessage}</p>}{driveFiles.map(x=><div key={x.id} className="flex items-center gap-2 border-b border-slate-100 py-2 text-sm"><FileText className="h-4 w-4 shrink-0"/><span className="min-w-0 flex-1 break-words">{x.name}</span><button type="button" className={outline} disabled={!mayWrite||data.rows.some(r=>r.kind==='pdf'&&r.driveId===x.id&&r.ownerUid===userUid)} onClick={()=>registerPdf(x.id,x.name)}>연동 (Link)</button></div>)}</>}
 <form className="space-y-2 border-t border-slate-200 pt-3" onSubmit={addPdf}><h4 className="font-medium">PDF 직접 연동 (Link PDF)</h4><input required name="title" maxLength={300} className={field} placeholder="문헌 제목 (Title)"/><input required name="url" type="url" className={field} placeholder="Google Drive PDF 공유 링크 (Shared PDF link)"/><textarea name="summary" maxLength={2000} className={field} placeholder="RAG 활용 목적 또는 문헌 요약 (Optional)"/><button disabled={!mayWrite} className={btn}>PDF 연동 (Link PDF)</button></form>
 <h4 className="font-semibold">연동 문헌 목록 (Linked PDFs)</h4>{data.rows.filter(x=>x.kind==='pdf').map(x=><article key={x.id} className="border-b border-slate-100 py-2 text-sm"><a className="font-semibold text-[#72582D] underline break-words" href={googleFile(x.driveId)} target="_blank" rel="noreferrer">{x.title}</a><p className="text-xs text-slate-500">{name(x.ownerUid)}</p>{x.summary&&<p className="whitespace-pre-wrap break-words">{x.summary}</p>}</article>)}{data.ready&&!data.rows.some(x=>x.kind==='pdf')&&<p className="text-sm text-slate-500">연동 문헌 없음 (No linked PDFs)</p>}</>:<>
 <form className="space-y-3" onSubmit={addSchedule}><fieldset disabled={savingDates} className="min-w-0 space-y-3"><label className="text-sm block">{kind==='meeting'?'회의명 (Meeting title)':'실험명 (Experiment title)'} (Title)<input required name="title" defaultValue={designPlan?.title} maxLength={180} className={field}/></label>{kind==='meeting'?<div className="grid gap-2 sm:grid-cols-3"><label className="text-sm">일자 (Date)<input required name="date" type="date" defaultValue={dateNow()} min="2000-01-01" max="2099-12-31" className={field}/></label><label className="text-sm">시작 (Start)<input required name="start" type="time" className={field}/></label><label className="text-sm">종료 (End)<input required name="end" type="time" className={field}/></label></div>:<>
  {designPlan?<p className="text-sm break-words">{!data.ready?'일정 확인 중…':dates.length?'등록할 날짜 · '+dates.join(', '):'모든 분석 시점이 연구노트에 등록되었습니다.'}</p>:<ExperimentDates dates={dates} change={next=>{setDates(next);setError('')}}/>}
  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={timed} onChange={e=>{setTimed(e.target.checked);setError('')}}/>시간 지정 (선택)</label>
  <p className="text-xs text-slate-500">{timed?'선택한 모든 날짜에 같은 시간을 적용합니다.':'시간을 지정하지 않으면 캘린더의 종일 칸에 표시됩니다.'}</p>
  {timed&&<div className="grid grid-cols-2 gap-2">
   <label className="min-w-0 text-sm">시작 (KST)<input required name="start" type="time" className={field}/></label>
   <label className="min-w-0 text-sm">종료 (KST)<input required name="end" type="time" className={field}/></label>
  </div>}
 </>}<input name="location" maxLength={200} className={field} placeholder="장소 / 장비 (Location / Equipment)"/><textarea name="notes" maxLength={2000} className={field} placeholder="일정 설명 / 준비사항 (Notes)"/>{kind==='experiment'&&team}{kind==='meeting'?<fieldset className="rounded-lg border border-slate-200 p-3"><legend className="text-sm font-medium">참석자 (Attendees)</legend><div className="grid gap-2 sm:grid-cols-2">{people.map(p=><label className="flex items-center gap-2 text-sm" key={p.uid}><input type="checkbox" checked={attendees.includes(p.uid)} onChange={e=>setAttendees(old=>e.target.checked?[...new Set([...old,p.uid])]:old.filter(x=>x!==p.uid))}/><span className="break-words">{p.name}{!emailPattern.test(p.email||'')?' · 이메일 미등록 (Email missing)':''}</span></label>)}</div></fieldset>:<label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={published} onChange={e=>setPublished(e.target.checked)}/><span>연구실 통합캘린더에도 표시 (Share to laboratory calendar)<br/><span className="text-xs text-slate-500">일정명·시간·장소만 공개되며 실험 설명은 공유하지 않습니다. (Only the title, time and location are shared. The description stays private.)</span></span></label>}<button disabled={!mayWrite||!!designPlan&&!dates.length} className={btn}><Plus className="inline h-4 w-4"/> {kind==='meeting'?'회의 등록 및 초대 준비 (Save & Prepare Invitation)':dates.length>1?dates.length+'일 일정 등록':'일정 등록 (Save Schedule)'}</button></fieldset></form>
 {notice&&<p role="status" className="text-sm font-medium text-emerald-700">{notice}</p>}
 {kind==='meeting'&&invite&&<div className="rounded-xl border border-[#D9DEE6] bg-[#F5F6F8] p-4 space-y-2"><h4 className="font-semibold text-slate-900">회의 초대 메일 발송 (Send Meeting Invitation)</h4><p className="text-sm">{invite.title} · {invite.date} · {invite.start}–{invite.end} KST</p><p className="text-xs text-slate-600 break-all">{routes.failed&&deliveryWarning} 수신자 (To): {!routes.ready?'확인 중 (Loading…)':addresses(invite).join(', ')||'등록된 이메일 없음 (No email addresses)'}</p>{addresses(invite).length!==(invite.attendeeIds||[]).length&&<p className="text-xs text-amber-700">일부 참석자의 이메일이 없거나 중복됩니다. 수신자를 확인하세요. (Some emails are missing or duplicated. Check recipients.)</p>}<div className="flex flex-wrap gap-2">{addresses(invite).length>0&&<a className={btn} href={mailUrl(invite)} target="_blank" rel="noreferrer"><Mail className="inline h-4 w-4"/> Gmail에서 초대 메일 보내기 (Send invitation via Gmail)</a>}<a className={outline} href={calUrl(invite)} target="_blank" rel="noreferrer">Google Calendar에 추가 (Add to Google Calendar)</a><button type="button" className={outline} onClick={()=>setInvite(null)}>닫기 (Close)</button></div><p className="text-xs text-slate-500">Gmail 작성 화면에서 수신자와 내용을 확인한 후 전송하세요. 실제 발송 여부는 시스템에서 확인하지 않습니다. (Review recipients and send in Gmail. Delivery cannot be verified here.)</p></div>}
 {!onScheduled&&<> {kind==='experiment'&&data.ready&&<ExperimentTimeline rows={data.rows} name={name}/>}
 <h4 className="font-semibold">{kind==='meeting'?'등록 회의 일정 (Scheduled Meetings)':'등록 실험 일정 (Experiment Schedule)'}</h4>{[...data.rows].sort((a,b)=>(a.status==='cancelled')-(b.status==='cancelled')||a.date.localeCompare(b.date)||a.start.localeCompare(b.start)).map(r=><article key={r.id} className="rounded-lg border border-slate-200 p-3 space-y-2 text-sm"><div className="flex flex-wrap justify-between gap-2"><b className="break-words">{r.title}</b><span className="text-xs text-slate-500">{({planned:'예정 (Scheduled)',done:'완료 (Completed)',cancelled:'취소 (Cancel)'})[r.status]}</span></div><p>{r.date} · {r.start?r.start+'–'+r.end+' KST':'시간 미지정'} · {name(r.ownerUid)}</p>{r.location&&<p>{r.location}</p>}{r.notes&&<p className="whitespace-pre-wrap break-words">{r.notes}</p>}{r.published&&<p className="text-xs text-emerald-700">통합캘린더 연동 (Shared)</p>}{kind==='meeting'&&<><p className="text-xs text-slate-600">참석자 (Attendees): {(r.attendeeIds||[]).map(name).join(', ')}</p>{r.status==='planned'&&<div className="flex flex-wrap gap-2"><a className={outline} href={calUrl(r)} target="_blank" rel="noreferrer">Google Calendar 추가 (Add to Google Calendar)</a>{(admin||r.ownerUid===userUid||meetingManage)&&addresses(r).length>0&&<a className={outline} href={mailUrl(r)} target="_blank" rel="noreferrer"><Mail className="inline h-4 w-4"/> 참석자 초대 메일 작성 (Compose invitation)</a>}{addresses(r).length!==(r.attendeeIds||[]).length&&<span className="text-xs text-amber-700">일부 참석자의 이메일 미등록 (Some attendees have no email address)</span>}</div>}</>}{statusActions(r)}</article>)}{data.ready&&!data.rows.length&&<p className="text-sm text-slate-500">등록 일정 없음 (No schedules)</p>}{kind==='meeting'&&<p className="text-xs text-slate-500">회의 등록에 성공하면 초대 메일 버튼이 즉시 표시됩니다. Gmail 작성창에서 직접 전송해야 합니다. 수신자는 링크를 통해 Google Calendar에 저장할 수 있습니다. 자동 발송·수신 확인은 하지 않습니다. 회의록은 회의록 작성 버튼으로 등록합니다. (After saving, open Gmail to send invitations. Guests can use the link to add the event to Google Calendar.)</p>}</>}</>}
 {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}{diagnostic&&<details open className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-slate-800 space-y-2"><summary className="font-semibold">저장 오류 진단 (Permission Diagnostics v3)</summary>{Object.entries(diagnostic).map(([k,v])=><p key={k} className="break-all"><b>{k}:</b> {String(v)}</p>)}<button type="button" className={outline} onClick={()=>navigator.clipboard.writeText(JSON.stringify(diagnostic,null,2)).then(()=>setNotice('진단 정보 복사 완료 (Copied)')).catch(()=>setNotice('복사 실패: 화면의 진단 정보를 직접 복사하세요. (Copy failed. Copy the diagnostics manually.)'))}>진단 정보 복사 (Copy Diagnostics)</button><p>인증 토큰 원문은 표시하거나 저장하지 않습니다. (Raw access tokens are never shown or saved.)</p></details>}</section>
 if(kind!=='meeting'||embeddedMeeting)return content
 const now=new Date().toLocaleString('sv-SE',{timeZone:'Asia/Seoul'}).slice(0,16)
 const next=data.rows.filter(r=>r.status==='planned'&&r.date+' '+r.end>=now)
  .sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start))[0]
 return <details className="rounded-xl border border-slate-200 bg-white text-sm">
  <summary className="cursor-pointer break-words px-4 py-3">
   <b>회의 일정 · 초대</b> <small>(Schedule)</small>
   <span className="ml-3 text-xs text-slate-600">{data.error?'조회 실패':!data.ready?'조회 중…':next?next.date+' '+next.start+' · '+next.title:'예정된 회의 없음'}</span>
  </summary>
  {content}
 </details>
}

