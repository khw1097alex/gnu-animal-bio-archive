import {useEffect,useState} from 'react'
import {collection,doc,onSnapshot,runTransaction,serverTimestamp,getDocFromServer} from 'firebase/firestore'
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
 const index=(project.subprojects||[]).findIndex(s=>s.id===sub.id),key=project.id+'/'+sub.id+'/'+kind+'/'+index
 const [state,setState]=useState({key:'',rows:[],ready:false,error:''})
 useEffect(()=>{setState({key,rows:[],ready:false,error:''});if(!allowed||preview||index<0)return
 return onSnapshot(collection(db,'research_projects',project.id,'detail_records',sub.id,'scope',String(index),'records'),{includeMetadataChanges:true},snap=>{if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)setState({key,rows:snap.docs.map(d=>({...d.data(),id:d.id})).filter(d=>kind==='literature'?['folder','pdf'].includes(d.kind):d.kind===kind),ready:true,error:''})},e=>setState({key,rows:[],ready:false,error:e.code||e.message}))
 },[key,allowed,preview])
 return {...(state.key===key?state:{rows:[],ready:false,error:''}),index}
}
export default function DetailWorkspace({project,sub,kind,canEdit,meetingManage,meetingMember,preview,userUid}){
 const current=auth.currentUser,admin=!!(current?.emailVerified&&isAdminEmail(current.email)),people=roster(project),isParticipant=(sub.participantIds||[]).includes(userUid)&&(project.members||[]).some(p=>p.uid===userUid&&p.email===current?.email)
 const allowed=!!userUid&&!preview&&(admin||meetingManage||(meetingMember&&isParticipant))
 const data=useRecords(project,sub,kind,allowed,preview),[error,setError]=useState(''),[busy,setBusy]=useState(false),[driveFiles,setDriveFiles]=useState([]),[driveBusy,setDriveBusy]=useState(false),[driveMessage,setDriveMessage]=useState(''),[attendees,setAttendees]=useState([]),[published,setPublished]=useState(false)
 const folder=data.rows.find(x=>x.kind==='folder'&&x.ownerUid===userUid)
 const mayWrite=allowed&&data.ready&&!busy
 const name=uid=>people.find(p=>p.uid===uid)?.name||uid
 const ref=id=>doc(db,'research_projects',project.id,'detail_records',sub.id,'scope',String(data.index),'records',id)
 async function saveRecord(id,payload,existing=null,calendarPayload=null){
  if(!mayWrite||!current?.emailVerified)return false;setBusy(true);setError('')
  try{
   let calendarName=''
   if(calendarPayload){if(admin)calendarName='김현욱 (Hyun-Wook Kim)';else{const u=await getDocFromServer(doc(db,'lab_users',current.uid));calendarName=u.data()?.profile?.name||'';if(!calendarName)throw Error('연구실원 이름 확인 필요 (Profile required).')}}
   await runTransaction(db,async tx=>{
    const r=ref(id),snap=await tx.get(r);let eventRef=null,eventSnap=null
    if(calendarPayload||existing?.published){const d=calendarPayload?.date||existing.date;eventRef=doc(db,'lab_calendar',d.slice(0,7),'events',id);eventSnap=await tx.get(eventRef)}
    if(existing){if(!snap.exists()||snap.data().ownerUid!==existing.ownerUid||snap.data().updatedAt?.seconds!==existing.updatedAt?.seconds||snap.data().updatedAt?.nanoseconds!==existing.updatedAt?.nanoseconds)throw Error('기록이 변경되었습니다. 다시 확인하세요. (Record changed.)')
      tx.update(r,{...payload,updatedAt:serverTimestamp()})
      if(existing.published){if(!eventSnap?.exists())throw Error('연결된 통합 일정이 없습니다. (Linked calendar event missing.)');tx.update(eventRef,{status:payload.status,updatedAt:serverTimestamp()})}
    }else{if(snap.exists())throw Error('이미 등록된 기록입니다. (Already registered.)')
      tx.set(r,{...payload,subIndex:data.index,ownerUid:current.uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp()})
      if(calendarPayload){if(eventSnap.exists())throw Error('통합 일정이 이미 등록되어 있습니다. (Calendar event exists.)');tx.set(eventRef,{...calendarPayload,ownerUid:current.uid,ownerName:calendarName,createdAt:serverTimestamp(),updatedAt:serverTimestamp()})}
    }
   });return true
  }catch(e){setError(e.code||e.message||'저장 실패 (Save failed)');return false}finally{setBusy(false)}
 }
 async function saveFolder(e){e.preventDefault();const f=new FormData(e.currentTarget),id=driveId(val(f,'url'),'folder');if(!id){setError('Google Drive 폴더 공유 링크를 확인하세요. (Use a Drive folder link.)');return}
 if(await saveRecord('folder-'+userUid,{kind:'folder',driveId:id,title:val(f,'title')||'문헌 폴더'},folder||null)){setDriveFiles([]);setDriveMessage('')}}
 async function loadPdfs(){
  if(!folder||!mayWrite)return;setDriveBusy(true);setDriveMessage('');setDriveFiles([])
  try{const provider=new GoogleAuthProvider();provider.addScope('https://www.googleapis.com/auth/drive.metadata.readonly');provider.setCustomParameters({prompt:'consent'});const result=await reauthenticateWithPopup(current,provider),token=GoogleAuthProvider.credentialFromResult(result)?.accessToken;if(!token)throw Error('Drive 접근 동의가 필요합니다. (Drive consent required.)')
    let next='',list=[];do{const params=new URLSearchParams({q:"'"+folder.driveId+"' in parents and trashed = false and mimeType = 'application/pdf'",fields:'nextPageToken,files(id,name,webViewLink)',pageSize:'100',orderBy:'name',supportsAllDrives:'true',includeItemsFromAllDrives:'true',...(next?{pageToken:next}:{})})
     const res=await fetch('https://www.googleapis.com/drive/v3/files?'+params,{headers:{Authorization:'Bearer '+token}});if(!res.ok)throw Error('Drive API '+res.status+' · API 활성화 및 폴더 접근 권한 확인 필요');const body=await res.json();list.push(...(body.files||[]));next=body.nextPageToken||''
    }while(next&&list.length<500);setDriveFiles(list);setDriveMessage(list.length+'개 PDF'+(next?' (최대 500개 표시)':'')+' · 파일명 및 링크만 조회')
  }catch(e){setDriveMessage('PDF 조회 실패: '+(e.code||e.message)+' · 직접 링크 등록을 이용할 수 있습니다.')}finally{setDriveBusy(false)}
 }
 async function registerPdf(id,title,summary=''){if(!idPattern.test(id)||!title.trim()){setError('PDF 링크와 제목을 확인하세요. (Check PDF link and title.)');return false}
 if(data.rows.some(x=>x.kind==='pdf'&&x.driveId===id&&x.ownerUid===userUid)){setError('이미 등록한 PDF입니다. (Already linked.)');return false}
 return saveRecord(crypto.randomUUID(),{kind:'pdf',driveId:id,title:title.trim().slice(0,300),summary:summary.slice(0,2000)})}
 async function addPdf(e){e.preventDefault();const form=e.currentTarget,f=new FormData(form);if(await registerPdf(driveId(val(f,'url'),'pdf'),val(f,'title'),val(f,'summary')))form.reset()}
 async function addSchedule(e){e.preventDefault();const form=e.currentTarget,f=new FormData(form),title=val(f,'title'),date=val(f,'date'),start=val(f,'start'),end=val(f,'end'),location=val(f,'location'),notes=val(f,'notes')
 if(!title||!/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(date)||!start||!end||end<=start){setError('일정명과 시작·종료 시간을 확인하세요. (Check schedule and times.)');return}
 if(kind==='meeting'&&!attendees.length){setError('참석자를 선택하세요. (Select attendees.)');return}
 const publish=kind==='experiment'&&published
 const payload={kind,title,date,start,end,location,notes,status:'planned',attendeeIds:kind==='meeting'?[...attendees]:[],published:publish}
 const calendarPayload=publish?{date,category:'experiment',title:('실험 · '+title).slice(0,200),start,end,location,notes:'',status:'planned'}:null
 if(await saveRecord(crypto.randomUUID(),payload,null,calendarPayload)){form.reset();setAttendees([]);setPublished(false)}
 }
 const addresses=r=>[...new Set((r.attendeeIds||[]).map(uid=>people.find(p=>p.uid===uid)?.email).filter(x=>emailPattern.test(x||'')))]
 const calUrl=r=>{const stamp=t=>r.date.replaceAll('-','')+'T'+t.replace(':','')+'00';return 'https://calendar.google.com/calendar/render?'+new URLSearchParams({action:'TEMPLATE',text:r.title,dates:stamp(r.start)+'/'+stamp(r.end),ctz:'Asia/Seoul',location:r.location||'',details:'세부 프로젝트: '+sub.title})}
 const mailUrl=r=>{const subject='[연구실 회의 초대] '+r.title,body='안녕하세요.\n\n아래 회의 일정을 공유드립니다.\n회의: '+r.title+'\n일시: '+r.date+' '+r.start+'–'+r.end+' (KST)\n장소: '+(r.location||'미정')+'\n세부 프로젝트: '+sub.title+'\n\nGoogle Calendar에 추가:\n'+calUrl(r)+'\n\n감사합니다.';return 'https://mail.google.com/mail/?'+new URLSearchParams({view:'cm',fs:'1',to:addresses(r).join(','),su:subject,body})}
 if(preview)return <section className={panel}><p className="text-sm text-slate-500">예시 프로젝트는 등록할 수 없습니다. (Preview only.)</p></section>
 if(!allowed)return <section className={panel}><p className="text-sm text-slate-500">세부 프로젝트 참여 권한이 필요합니다. (Participant access required.)</p></section>
 return <section className={panel}><div className="flex items-center gap-2">{kind==='literature'?<FolderOpen className="h-5 w-5 text-[#8B6F3D]"/>:<CalendarDays className="h-5 w-5 text-[#8B6F3D]"/>}<div><h3 className="font-bold">{kind==='literature'?'PM별 Google Drive 문헌 연동':kind==='meeting'?'회의 일정 설정 및 초대':'실험 일정 관리'}</h3><p className="text-xs text-slate-500">{kind==='literature'?'Researcher Drive Sources & RAG References':kind==='meeting'?'Meeting Scheduling & Invitations':'Experiment Schedule · KST'}</p></div></div>
 {data.error?<p role="alert" className="text-sm text-red-700">조회 실패 (Check Firebase rules): {data.error}</p>:!data.ready?<p className="text-sm text-slate-500">기록 조회 중 (Loading)</p>:null}
 {kind==='literature'?<><p className="text-xs text-slate-600">각 참여 연구원이 자신의 Drive 폴더를 지정합니다. 링크는 세부 프로젝트 참여자와 공유되며 Google Drive의 실제 파일 접근권한은 변경되지 않습니다. 기존 RAG 원문 PDF 연결용이며 자동 임베딩이나 색인은 수행하지 않습니다. PDF 목록 자동 조회 시 Google Drive 파일 메타데이터 읽기 권한에 별도 동의해야 합니다. 파일 내용이나 토큰을 저장하지 않습니다.</p>
 <form key={folder?.driveId||'new-folder'} className="grid gap-2 sm:grid-cols-2" onSubmit={saveFolder}><label className="text-sm">폴더명 (Folder Name)<input name="title" maxLength={300} defaultValue={folder?.title||''} className={field}/></label><label className="text-sm">Google Drive 폴더 링크<input required name="url" type="url" defaultValue={folder?googleFolder(folder.driveId):''} className={field}/></label><button disabled={!mayWrite} className={btn}>내 폴더 저장 (Save My Folder)</button></form>
 <div className="space-y-2">{data.rows.filter(x=>x.kind==='folder').map(x=><div key={x.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3 text-sm"><span><b>{x.title}</b><br/><span className="text-xs text-slate-500">{name(x.ownerUid)}</span></span><a href={googleFolder(x.driveId)} target="_blank" rel="noreferrer" className={outline}>Drive 열기</a></div>)}</div>
 {folder&&<><button disabled={!mayWrite||driveBusy} type="button" className={outline} onClick={loadPdfs}>{driveBusy?'조회 중 (Loading)':'내 폴더 PDF 목록 불러오기 (Google 권한 동의)'}</button>{driveMessage&&<p className="text-xs text-slate-600">{driveMessage}</p>}{driveFiles.map(x=><div key={x.id} className="flex items-center gap-2 border-b border-slate-100 py-2 text-sm"><FileText className="h-4 w-4 shrink-0"/><span className="min-w-0 flex-1 break-words">{x.name}</span><button type="button" className={outline} disabled={!mayWrite||data.rows.some(r=>r.kind==='pdf'&&r.driveId===x.id&&r.ownerUid===userUid)} onClick={()=>registerPdf(x.id,x.name)}>연동 (Link)</button></div>)}</>}
 <form className="space-y-2 border-t border-slate-200 pt-3" onSubmit={addPdf}><h4 className="font-medium">PDF 직접 연동 (Link PDF)</h4><input required name="title" maxLength={300} className={field} placeholder="문헌 제목 (Title)"/><input required name="url" type="url" className={field} placeholder="Google Drive PDF 공유 링크"/><textarea name="summary" maxLength={2000} className={field} placeholder="RAG 활용 목적 또는 문헌 요약 (Optional)"/><button disabled={!mayWrite} className={btn}>PDF 연동</button></form>
 <h4 className="font-semibold">연동 문헌 목록 (Linked PDFs)</h4>{data.rows.filter(x=>x.kind==='pdf').map(x=><article key={x.id} className="border-b border-slate-100 py-2 text-sm"><a className="font-semibold text-[#72582D] underline break-words" href={googleFile(x.driveId)} target="_blank" rel="noreferrer">{x.title}</a><p className="text-xs text-slate-500">{name(x.ownerUid)}</p>{x.summary&&<p className="whitespace-pre-wrap break-words">{x.summary}</p>}</article>)}{data.ready&&!data.rows.some(x=>x.kind==='pdf')&&<p className="text-sm text-slate-500">연동 문헌 없음 (No linked PDFs)</p>}</>:<>
 <form className="space-y-3" onSubmit={addSchedule}><label className="text-sm block">{kind==='meeting'?'회의명':'실험명'} (Title)<input required name="title" maxLength={180} className={field}/></label><div className="grid gap-2 sm:grid-cols-3"><label className="text-sm">일자 (Date)<input required name="date" type="date" defaultValue={dateNow()} min="2000-01-01" max="2099-12-31" className={field}/></label><label className="text-sm">시작 (Start)<input required name="start" type="time" className={field}/></label><label className="text-sm">종료 (End)<input required name="end" type="time" className={field}/></label></div><input name="location" maxLength={200} className={field} placeholder="장소 / 장비 (Location / Equipment)"/><textarea name="notes" maxLength={2000} className={field} placeholder="일정 설명 / 준비사항 (Notes)"/>{kind==='meeting'?<fieldset className="rounded-lg border border-slate-200 p-3"><legend className="text-sm font-medium">참석자 (Attendees)</legend><div className="grid gap-2 sm:grid-cols-2">{people.map(p=><label className="flex items-center gap-2 text-sm" key={p.uid}><input type="checkbox" checked={attendees.includes(p.uid)} onChange={e=>setAttendees(old=>e.target.checked?[...new Set([...old,p.uid])]:old.filter(x=>x!==p.uid))}/><span className="break-words">{p.name}{!emailPattern.test(p.email||'')?' · 이메일 미등록':''}</span></label>)}</div></fieldset>:<label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={published} onChange={e=>setPublished(e.target.checked)}/><span>연구실 통합캘린더에도 표시 (Share to laboratory calendar)<br/><span className="text-xs text-slate-500">일정명·시간·장소만 공개되며 실험 설명은 공유하지 않습니다.</span></span></label>}<button disabled={!mayWrite} className={btn}><Plus className="inline h-4 w-4"/> 일정 등록 (Save Schedule)</button></form>
 <h4 className="font-semibold">{kind==='meeting'?'등록 회의 일정 (Scheduled Meetings)':'등록 실험 일정 (Experiment Schedule)'}</h4>{[...data.rows].sort((a,b)=>(a.status==='cancelled')-(b.status==='cancelled')||a.date.localeCompare(b.date)||a.start.localeCompare(b.start)).map(r=><article key={r.id} className="rounded-lg border border-slate-200 p-3 space-y-2 text-sm"><div className="flex flex-wrap justify-between gap-2"><b className="break-words">{r.title}</b><span className="text-xs text-slate-500">{({planned:'예정',done:'완료',cancelled:'취소'})[r.status]}</span></div><p>{r.date} · {r.start}–{r.end} KST · {name(r.ownerUid)}</p>{r.location&&<p>{r.location}</p>}{r.notes&&<p className="whitespace-pre-wrap break-words">{r.notes}</p>}{r.published&&<p className="text-xs text-emerald-700">통합캘린더 연동 (Shared)</p>}{kind==='meeting'&&<><p className="text-xs text-slate-600">참석자: {(r.attendeeIds||[]).map(name).join(', ')}</p>{r.status==='planned'&&<div className="flex flex-wrap gap-2"><a className={outline} href={calUrl(r)} target="_blank" rel="noreferrer">Google Calendar 추가</a>{(admin||r.ownerUid===userUid||meetingManage)&&addresses(r).length>0&&<a className={outline} href={mailUrl(r)} target="_blank" rel="noreferrer"><Mail className="inline h-4 w-4"/> 참석자 초대 메일 작성</a>}{addresses(r).length!==(r.attendeeIds||[]).length&&<span className="text-xs text-amber-700">일부 참석자의 이메일 미등록</span>}</div>}</>}{r.status==='planned'&&(admin||r.ownerUid===userUid)&&<div className="flex gap-2"><button type="button" className={outline} disabled={!mayWrite} onClick={()=>saveRecord(r.id,{status:'done'},r)}>완료 (Complete)</button><button type="button" className={outline} disabled={!mayWrite} onClick={()=>{if(confirm('일정을 취소하시겠습니까? (Cancel schedule?)'))saveRecord(r.id,{status:'cancelled'},r)}}>취소 (Cancel)</button></div>}</article>)}{data.ready&&!data.rows.length&&<p className="text-sm text-slate-500">등록 일정 없음 (No schedules)</p>}{kind==='meeting'&&<p className="text-xs text-slate-500">초대 메일은 Gmail 작성창으로 연결되며 직접 전송해야 합니다. 수신자는 링크를 통해 Google Calendar에 저장할 수 있습니다. 자동 발송·수신 확인은 하지 않습니다. 회의록은 아래 기존 회의 등록 메뉴에서 작성합니다.</p>}</>}
 {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}</section>
}
