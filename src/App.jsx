import {usePagePosition} from './services/projectHistory'
import {Onboarding} from './components/Application'
import {ProfileDialog,primary,useRecipients,deliveryWarning} from './components/ContactSettings'
import WorkCenter,{useWork,useApprovalQueues} from './components/WorkCenter'
import PageTitle from './components/PageTitle'
import {useListSearch} from './components/ListSearch'
import GuideProvider,{Welcome} from './components/Guide'
import {GoogleAuthProvider,reauthenticateWithPopup} from 'firebase/auth'
import {ProjectOverview} from './components/WorkspaceVisuals'
import { useEffect, useLayoutEffect, useState, useRef } from 'react'
import { AlertCircle, Database, X } from 'lucide-react'
import Header from './components/Header'
import ReportExport,{REPORT_TITLES} from './components/ReportExport'
import { stageOf, WorkflowOverview } from './components/ResearchWorkflow'
import DashboardMeetings from './components/DashboardMeetings'
import LinkedPerformance from './components/LinkedPerformance'

import IndividualPerformance,{PerformanceAlerts,OverallPerformance} from './components/IndividualPerformance'
import Attendance from './components/Attendance'
import LabCalendar from './components/LabCalendar'
import ResearchProjects from './components/ResearchProjects'

import { auth, db } from './firebase'
import { collection, doc, onSnapshot, runTransaction, serverTimestamp, getDocFromServer } from 'firebase/firestore'
import { UserCard, UserManagement, ApprovedMembers, FEATURES } from './components/UserAccess'
import { ADMIN_EMAILS, isAdminEmail } from './config/admin'

import {

  subscribeProjects,

  addProject,
  updateProject,
  createExperimentalSubproject,
  deleteProject,

  translateFirebaseError,
} from './services/archiveService'

// Store only navigation coordinates, never form contents or project data.
function useLabHistory(uid,allowed,route,restore){
  const key=JSON.stringify(route)

  const permissions=allowed.join('|')
  usePagePosition(uid,!!permissions)
  const active=useRef(null)
  const latest=useRef(null)
  const lastRender=useRef(null)
  useLayoutEffect(()=>{latest.current={allowed,restore}})
  useLayoutEffect(()=>{
    lastRender.current=null
    if(!permissions){active.current=null;return}
    const read=entry=>{
      const {allowed,restore}=latest.current
      const next=entry?.uid===uid&&allowed.includes(entry.route?.tab)?entry.route:{tab:allowed[0]}
      active.current=JSON.stringify(next)
      restore(next)
    }
    const previous=history.state?.labNav
    if(previous?.uid===uid&&previous.route){
      read(previous)
    }else{
      const state=history.state||{}
      history.replaceState({...state,labNav:{uid,exit:true}},'')
      history.pushState({...state,labNav:{uid,route}},'')
      active.current=key
    }
    function onPop(e){
      const entry=e.state?.labNav
      if(!entry)return
      if(entry.exit){
        if(window.confirm('연구실 관리 사이트에서 나갈까요? (Leave this site?)'))history.back()
        else history.forward()
        return
      }
      read(entry)
    }
    window.addEventListener('popstate',onPop)
    return ()=>window.removeEventListener('popstate',onPop)
  },[uid,!!permissions])
  useLayoutEffect(()=>{
    const previous=lastRender.current
    lastRender.current=permissions?uid:null
    if(!permissions||previous!==uid||active.current===key)return
    const before=history.state?.labNav?.route
    const method=before?.newEvent||!allowed.includes(before?.tab)?'replaceState':'pushState'
    history[method]({...history.state,labNav:{uid,route,canBack:method==='pushState'}},'')
    active.current=key
  },[uid,key,permissions])
}

function rememberBoardDate(date){
  const entry=history.state?.labNav
  if(entry?.route?.tab==='schedule'&&!entry.route.newEvent)
    history.replaceState({...history.state,labNav:{...entry,route:{...entry.route,date}}},'')
}

// 전체 앱의 최상위 컴포넌트 (Firebase Google 인증 + Firestore 실시간 데이터 연동)
export default function App({user,access,enabled,handleLogout}) {
  const [profileOpen,openProfile]=useState(false)
  const [memberPanel,showMembers]=useState(false)
  const [activeTab, setActiveTab] = useState('dashboard')
  const [navigationRevision,setNavigationRevision]=useState(0)
  const calendarState=useRef(null)
  const [newEvent,setNewEvent]=useState(false)
  const [attendanceDate,setAttendanceDate]=useState('')
  const [meetingRoute,setMeetingRoute]=useState(null)

  // 인증 상태 및 관리자 권한 분기
  const isAdmin=Boolean(user.emailVerified && isAdminEmail(user.email))
  const [planConfig,setPlanConfig]=useState({uid:null,enabled:false})
  useEffect(()=>{if(!isAdmin||!user)return;const uid=user.uid;return onSnapshot(doc(db,'lab_config','researchPlans'),{includeMetadataChanges:true},snap=>setPlanConfig({uid,enabled:!snap.metadata.fromCache&&snap.data()?.version===1}),()=>setPlanConfig({uid,enabled:false}))},[isAdmin,user?.uid])
  const planEnabled=Boolean(isAdmin&&planConfig.uid===user?.uid&&planConfig.enabled)
  const approved=Boolean(user?.emailVerified) && enabled && access.loaded && !access.error && access.data?.status==='active'
  const allowed=FEATURES.map(([key])=>key).filter(key=>isAdmin || (key!=='performance' && approved && access.data.permissions?.[key]===true))
  if(isAdmin||approved)allowed.push('attendance','groupNotice','work')
  if(allowed.includes('projects')) allowed.push('planning','outputs')
  if(isAdmin) allowed.push('approvals','teamAttendance')
  if(allowed.includes('dashboard')) allowed.push('schedule')
  const effectiveTab=allowed.includes(activeTab)?activeTab:allowed[0]||''
  useLabHistory(user.uid,allowed,{
    tab:effectiveTab,
    ...(effectiveTab==='schedule'&&attendanceDate?{date:attendanceDate}:{}),
    ...(effectiveTab==='schedule'&&newEvent?{newEvent}:{}),
    ...(meetingRoute&&['projects','planning','outputs'].includes(effectiveTab)?{meetingRoute}:{}),
    ...(effectiveTab==='approvals'&&memberPanel?{memberPanel:true}:{}),
    ...(profileOpen?{profileOpen:true}:{})
  },next=>{
    if(['projects','planning','outputs'].includes(next.tab))setNavigationRevision(v=>v+1)
    setActiveTab(next.tab)
    setAttendanceDate(next.date||'')
    setNewEvent(next.newEvent||false)
    setMeetingRoute(next.meetingRoute||null)
    showMembers(!!next.memberPanel)
    openProfile(!!next.profileOpen)
  })
  const work=useWork(user.uid,isAdmin,enabled&&(approved||isAdmin),allowed.includes('schedule'))
  const canProjects=allowed.includes('projects')
  const navigate=key=>{if(allowed.includes(key)){setNewEvent(false);setMeetingRoute(null);setActiveTab(key)}}
  // Sidebar navigation always returns to the category root, even if already active.
  // Keep internal deep links (meeting, calendar) independent of this reset.
  const navigateRoot=key=>{
    setNewEvent(false)
    showMembers(false)
    if(!allowed.includes(key))return
    setMeetingRoute(null)
    setAttendanceDate('')
    setActiveTab(key)
    setNavigationRevision(v=>v+1)
    window.scrollTo({top:0,left:0,behavior:'auto'})
  }
  const openMeeting=(project,sub)=>{const stage=stageOf(project);if(!allowed.includes(stage))return;setMeetingRoute({projectId:project.id,subId:sub.id});setActiveTab(stage)}

  // Firestore 데이터 상태
  const [projectState, setProjectState] = useState({uid:'',rows:[]})
  const firestoreProjects=projectState.uid===user?.uid?projectState.rows:[]
  const setFirestoreProjects=rows=>setProjectState({uid:user?.uid,rows})

  const [projectsFailed,setProjectsFailed]=useState(false)
  const [projectsLoaded, setProjectsLoaded] = useState(false)

  const [errorBanner, setErrorBanner] = useState('')

  // 2. Firestore 실시간 구독 (인증 및 기능 권한 기준)
  useEffect(() => {
    setFirestoreProjects([]);setProjectsFailed(false);setProjectsLoaded(false);;
    const unsubProjects = canProjects ? subscribeProjects(
      (list) => {
        setProjectsFailed(false)
        setFirestoreProjects(list)
        setProjectsLoaded(true)
      },
      (msg) => {
        setProjectsFailed(true);setFirestoreProjects([])
        setErrorBanner(msg)
        setProjectsLoaded(true)
      },
      isAdmin,user.uid) : ()=>{}

    return () => {
      unsubProjects()

    }
  }, [user?.uid,canProjects,isAdmin])

  const isProjectsSamplePreview=false
  const displayProjects=canProjects&&!projectsFailed?firestoreProjects:[]

  // 관리자 전용 Firestore 쓰기 작업 래퍼 (권한 거부 등 오류 메시지 표시)
  const runAdminAction = async (actionFn) => {
    try {
      setErrorBanner('')
      await actionFn()
    } catch (error) {
      setErrorBanner(translateFirebaseError(error))
      throw error
    }
  }

  return (
    <GuideProvider tab={effectiveTab} allowed={allowed} navigate={navigateRoot}
      role={isAdmin?'PI':!approved?'All':access.data?.role==='PL'||displayProjects.some(p=>p.pl?.uid===user.uid&&p.pl.email===user.email)?'PL':'PM'}>
    <div className="min-h-screen flex flex-col gold-app">
       {approved&&profileOpen&&<ProfileDialog close={()=>openProfile(false)}><Onboarding key={user.uid} user={user} record={access.data}/></ProfileDialog>}
      <Header onProfile={approved?()=>openProfile(true):null} profileName={access.data?.profile?.name} workCount={work.count}
        activeTab={effectiveTab}
        onTabChange={navigateRoot}
        menuProjects={canProjects&&projectsLoaded&&!projectsFailed&&!isProjectsSamplePreview?displayProjects:[]}
        projectHint={projectsFailed?'목록 조회 실패 (Could not load the list)':!projectsLoaded?'조회 중… (Loading…)':!displayProjects.length?'등록된 과제 없음 (No projects yet)':''}
        onOpenProject={(projectId,subId)=>{
          const project=firestoreProjects.find(p=>p.id===projectId)
          if(!canProjects||!project)return
          navigateRoot(stageOf(project))
          setMeetingRoute({projectId,subId,tab:'notebook'})
        }}
        allowed={allowed}
        approved={approved}
        researchRole={isAdmin?'PI':approved?'PM':null}
        projectsCount={displayProjects.length}

        user={user}
        isAdmin={isAdmin}

        onLogout={handleLogout}
      />

      <main data-workspace={effectiveTab==='dashboard'?undefined:effectiveTab} className="mx-auto w-full max-w-[1350px] min-w-0 flex-1 px-4 py-6 sm:px-7 lg:px-9 lg:py-8 space-y-6">
        {/* 인증/권한 오류 안내 배너 */}
        {errorBanner && (
          <div className="flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner('')}
              className="rounded-lg p-1 text-rose-500 hover:bg-rose-100 cursor-pointer"
              aria-label="오류 안내 닫기 (Dismiss error)"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {isAdmin && !enabled && <p className="rounded-lg bg-amber-50 p-3">권한관리 활성화 전: Firebase 보안 규칙 배포 및 설정 필요 (Deploy security rules and activate access configuration).</p>}
        {effectiveTab!=='dashboard'&&(isAdmin||approved)&&REPORT_TITLES[effectiveTab]&&<ReportExport key={'export-'+effectiveTab+'-'+user?.uid+'-'+navigationRevision} title={REPORT_TITLES[effectiveTab]} disabled={['planning','projects','outputs'].includes(effectiveTab)&&(!projectsLoaded||isProjectsSamplePreview)} scope="현재 페이지 및 조회 조건 기준 (Current page and filters)"/>}
        <div id="report-page-content" key={effectiveTab+'-'+user?.uid+'-'+navigationRevision} className="space-y-6">
        {effectiveTab==='work'&&(isAdmin||approved)&&<WorkCenter work={work} uid={user.uid} pi={isAdmin} projects={canProjects&&projectsLoaded&&!projectsFailed?firestoreProjects:[]} go={navigateRoot} openDay={date=>{navigateRoot('schedule');setAttendanceDate(date)}}/>}
        {effectiveTab==='approvals' && isAdmin && <ApprovalCenter navigate={navigateRoot} key={navigationRevision} memberPanel={memberPanel} showMembers={showMembers} enabled={enabled} projects={displayProjects} uid={user.uid}/>}
        {effectiveTab==='dashboard' && <section key={'dashboard-'+user?.uid} className="space-y-6">
          {approved&&!isAdmin&&<Welcome key={user.uid} uid={user.uid}/>}
          {!isAdmin&&approved&&allowed.includes('individual')&&<PerformanceAlerts uid={user.uid} onOpen={()=>navigate('individual')}/>}
          <LabCalendar calendarState={calendarState} projects={displayProjects} key={'calendar-'+user?.uid} userUid={user?.uid||''} isAdmin={isAdmin} enabled={enabled} memberName={isAdmin?'김현욱 (Hyun-Wook Kim)':access.data?.profile?.name||user?.displayName||''} dashboard={{canProjects,projectsLoaded,projectsFailed,onNavigate:navigateRoot,
            exportAction:(isAdmin||approved)&&<ReportExport compact key={'dashboard-export-'+navigationRevision} title={REPORT_TITLES.dashboard} scope="현재 페이지 및 조회 조건 기준 (Current page and filters)"/>}}
           onSelectDate={(day,add=false,time='')=>{navigateRoot('schedule');setAttendanceDate(day);setNewEvent(add&&(time||true))}}/>
          {canProjects&&<WorkflowOverview projects={displayProjects} onNavigate={navigateRoot} allowed={allowed} loading={!projectsLoaded||projectsFailed} sample={isProjectsSamplePreview}/>} 
          {isAdmin&&canProjects&&projectsLoaded&&!isProjectsSamplePreview&&<ProjectOverview projects={displayProjects}/>}

          <div className="dashboard-panels">{canProjects && <DashboardMeetings key={'meetings-'+user?.uid} projects={displayProjects} userUid={user?.uid||''} ready={projectsLoaded} sample={isProjectsSamplePreview} onOpen={openMeeting}/>}
          {canProjects && isAdmin && <LinkedPerformance projects={displayProjects} tab="performance" isAdmin={isAdmin} userUid={user?.uid||''} userEmail={user?.email||''} sample={isProjectsSamplePreview}/>}</div>
        </section>}
        {effectiveTab==='schedule' && newEvent&&<QuickEvent initialTime={typeof newEvent==='string'?newEvent:''} key={user.uid+attendanceDate} day={attendanceDate} account={user} isAdmin={isAdmin} enabled={enabled}
          ownAddress={primary(access.data)||user.email} contactEmails={access.data?.contactEmails} projects={canProjects&&projectsLoaded&&!projectsFailed&&!isProjectsSamplePreview?displayProjects:[]}
          ownerName={isAdmin?(user.displayName||'PI'):access.data?.profile?.name||user.displayName}
          onView={day=>{navigateRoot('schedule');setAttendanceDate(day)}}/>}
        {effectiveTab==='schedule' && !newEvent&& <><PageTitle page="schedule"><button type="button" className="day-back" onClick={()=>navigate('dashboard')}>← 대시보드 <small>(Dashboard)</small></button></PageTitle><LabCalendar key={(user?.uid||'')+'-board-'+attendanceDate} userUid={user?.uid||''} isAdmin={isAdmin} enabled={enabled} memberName={isAdmin?'김현욱 (Hyun-Wook Kim)':access.data?.profile?.name||user?.displayName||''} boardOnly onBoardDate={rememberBoardDate} onNewEvent={day=>{setAttendanceDate(day);setNewEvent(true);window.scrollTo(0,0)}} projects={displayProjects} initialDate={attendanceDate}/></>}
        {effectiveTab==='attendance' && <Attendance key={'personal-'+user.uid} userUid={user.uid} isAdmin={false} enabled={enabled}/>}
        {(isAdmin||approved) && effectiveTab==='groupNotice' && <GroupNotice canSchedule={enabled&&allowed.includes('schedule')} onView={day=>{navigateRoot('schedule');setAttendanceDate(day)}} key={user.uid} isAdmin={isAdmin} account={user}
          ownAddress={primary(access.data)||user.email} senderName={isAdmin?user.displayName:access.data.profile?.name||user.displayName}
          projects={projectsLoaded&&!isProjectsSamplePreview?displayProjects:[]}/>} 
        {isAdmin && effectiveTab==='teamAttendance' && <Attendance key={'team-'+user.uid} userUid={user.uid} isAdmin={isAdmin} enabled={enabled}/>}
        {effectiveTab==='individual' && <IndividualPerformance key={'individual-'+user?.uid} userUid={user?.uid||''} isAdmin={isAdmin} enabled={enabled} projects={canProjects&&projectsLoaded&&!projectsFailed?firestoreProjects:[]} projectNotice={!canProjects?'프로젝트 조회 권한이 필요합니다. (Project access required.)':projectsFailed?'참여 내역을 불러오지 못했습니다. (Could not load participation records.)':!projectsLoaded?'참여 내역 조회 중… (Loading participation…)':''}/>}
        {isAdmin && effectiveTab==='performance' && <div>
          <OverallPerformance enabled={enabled} isAdmin={isAdmin} projects={canProjects&&projectsLoaded&&!projectsFailed?firestoreProjects:[]} projectNotice={!canProjects?'프로젝트 조회 권한이 필요합니다. (Project access required.)':projectsFailed?'참여 내역을 불러오지 못했습니다. (Could not load participation records.)':!projectsLoaded?'참여 내역 조회 중… (Loading participation…)':''}/>
        </div>}
        {effectiveTab==='members' ? <ApprovedMembers onProfile={()=>openProfile(true)} isAdmin={isAdmin} user={user} ownRecord={access.data} enabled={enabled} onManage={()=>{showMembers(true);navigate('approvals')}}/> : ['planning','projects','outputs'].includes(effectiveTab) ? (
          <section className="space-y-4">
          <PageTitle page={effectiveTab}/>
          <WorkflowOverview projects={displayProjects} onNavigate={navigateRoot} current={effectiveTab} loading={!projectsLoaded||projectsFailed} sample={isProjectsSamplePreview}/>
          <ResearchProjects
            key={effectiveTab+'-'+navigationRevision}
            onStageChange={(stage,projectId)=>{setMeetingRoute({projectId});setActiveTab(stage);window.scrollTo(0,0)}}
            initialMeetingRoute={meetingRoute}
            onProjectRoute={setMeetingRoute}
            workflowStage={effectiveTab}
            directoryEnabled={isAdmin && enabled}
            approvedMember={Boolean(approved&&canProjects)}
            approvedPL={Boolean(approved&&canProjects)}
            userUid={user?.uid||''}
            planEnabled={planEnabled}
            projects={displayProjects}
            userEmail={user?.email}
            researchRole={isAdmin?'PI':'PM'}
            isAdmin={isAdmin}
            isSamplePreview={isProjectsSamplePreview}
            onAddProject={(proj) => runAdminAction(() => addProject(proj))}
            onCreateSubproject={(id,sub)=>runAdminAction(()=>createExperimentalSubproject(id,sub))}
            onUpdateProject={(id, fields) =>
              runAdminAction(() => updateProject(id, fields, displayProjects.find(p=>p.id===id)))
            }
            onDeleteProject={(id) =>
              runAdminAction(() => deleteProject(id,displayProjects.find(p=>p.id===id)))
            }
          />
          </section>

        ) : null}
        </div>
      </main>

      <footer className="border-t border-[#E4E7EC] bg-white py-4 text-center text-xs text-slate-500">
        식육과학가공기술연구실관리시스템 (Meat Science &amp; Processing Technology Lab. Management System)
      </footer>

    </div></GuideProvider>
  )
}

function noticeBase64(value){
 const bytes=new TextEncoder().encode(value)
 return btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''))
}

const validAddress=value=>typeof value==='string'&&/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(value)
function noticeEvent({title,level,start,end,place,notes,category,quick=false}){
 const date=start.slice(0,10)
 if(!title.trim())return {error:'제목을 입력하세요. (Enter a title.)'}
 if(quick){
  if(!/^20\d\d-\d\d-\d\d$/.test(date))return {error:'날짜를 선택하세요. (Select a date.)'}
  if(end&&(!start.slice(11)||end<=start))return {error:'종료 시간은 시작 시간보다 늦어야 합니다. (Check times.)'}
 }else if(!/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(start)||!end||end<=start)return {error:'시작과 종료 일시를 확인하세요. (Check the date and times.)'}
 if(end&&date!==end.slice(0,10))return {error:'연구실 일정은 하루 단위로 등록할 수 있습니다. (Choose the same day for start and end.)'}
 if(place.trim().length>200)return {error:'일정 장소는 200자까지 입력할 수 있습니다. (Location limit: 200.)'}
 if(notes.trim().length>1000)return {error:'참석자와 내용을 합쳐 1,000자 이내로 줄여 주세요. (Shorten the calendar notes.)'}
 return {data:{date,category,title:level.startsWith('공지')?title.trim():'['+level.split(' ')[0]+'] '+title.trim(),
  start:start.slice(11,16),end:end.slice(11,16),location:place.trim(),notes:notes.trim(),status:'planned'}}
}

async function saveNoticeEvent(ref,data,account,ownerName){
 await runTransaction(db,async tx=>{
  if(!auth.currentUser?.emailVerified||auth.currentUser.uid!==account.uid)throw Error()
  const snap=await tx.get(ref)
  if(snap.exists()){
   const saved=snap.data()
   if(saved.ownerUid!==account.uid||Object.keys(data).some(k=>saved[k]!==data[k]))throw Error()
   return
  }
  tx.set(ref,{...data,ownerUid:account.uid,ownerName,createdAt:serverTimestamp(),updatedAt:serverTimestamp()})
 })
}

function NoticeCalendar({account,isAdmin,ownerName,title,body,level,start,end,place,field,setBusy,onView,quick=false,eventType,onSaved}){
 const [category,select]=useState(isAdmin?'meeting':'experiment')
 const [custom,edit]=useState(null)
 const [skipped,skip]=useState(false)
 const [saved,setSaved]=useState(null)
 const [failure,setFailure]=useState('')
 const [saving,setSaving]=useState(false)
 const pending=useRef(false),refs=useRef(new Map())
 const notes=custom??body.trim()
 const {data,error}=noticeEvent({title,level,start,end,place,notes,category:eventType||category,quick})
 const key=JSON.stringify(data)
 async function register(){
  if(!data||pending.current||saved)return
  pending.current=true
  skip(false)
  setSaving(true);setBusy(true);setFailure('')
  try{
   if(!refs.current.has(key))refs.current.set(key,doc(collection(db,'lab_calendar',data.date.slice(0,7),'events')))
   await saveNoticeEvent(refs.current.get(key),data,account,ownerName)
   setSaved({key,date:data.date,title:data.title});onSaved?.()
  }catch{
   setFailure('일정 저장을 확인하지 못했습니다. 연결과 등록 권한을 확인한 뒤 다시 시도하세요. (Check connection and permissions.)')
  }finally{pending.current=false;setSaving(false);setBusy(false)}
 }
 if(saved)return <div className="space-y-2 border-t pt-3">
  <p role="status" className="break-words font-semibold text-emerald-800">일정 등록 완료 (Saved) · {saved.date} · {saved.title}</p>
  {saved.key!==key&&<p className="text-amber-800">공지 변경 사항은 저장된 일정에 반영되지 않습니다. 일일 상황판에서 수정하세요. (Edit the saved event on the daily board.)</p>}
  {!quick&&<p>공지 발송은 별도입니다. 일일 상황판으로 이동하면 작성 중인 공지가 닫힙니다.</p>}
  <button type="button" className="rounded-lg border bg-white px-3 py-2" onClick={()=>onView(saved.date)}>등록한 날짜 보기 (Daily board)</button>
 </div>
 return <div className="space-y-2 border-t pt-3">
  <h3 className="font-semibold">시스템 캘린더에 등록할까요?</h3>
  <p className="text-xs text-slate-600">등록하면 일정 조회 권한이 있는 연구실원에게 일정 내용이 공개됩니다.</p>
  {!quick&&<>{isAdmin?<label className="block">일정 유형 (Type)<select className={field} value={category} onChange={e=>select(e.target.value)}>
   <option value="meeting">회의·세미나 (Meeting)</option><option value="lab">연구실 주요 일정 (Lab event)</option>
   <option value="training">교육·학술활동 (Training)</option><option value="experiment">실험 일정 (Experiment)</option><option value="other">기타 (Other)</option>
  </select></label>:<p>연구원은 실험 일정만 등록할 수 있습니다. (Experiments only.)</p>}
  <details><summary className="cursor-pointer py-2">캘린더에 공개할 내용 따로 편집 (선택)</summary>
  <label className="block">일정 공유 내용 (Shared notes) · {notes.trim().length}/1000
   <textarea rows={3} className={field} value={notes} onChange={e=>edit(e.target.value)} placeholder="공유할 내용만 입력하세요. (Optional)"/>
  </label>
  {custom!==null&&<button type="button" className="text-xs underline" onClick={()=>edit(null)}>공지 본문 다시 가져오기 (Reset from notice)</button>}</details></>}
  {error&&title.trim()&&<p className="text-amber-800">{error}</p>}
  {failure&&<p role="alert" className="text-red-700">{failure}</p>}
  <div className="flex flex-wrap gap-2">
   <button type="button" className="workspace-button bg-[#8B6F3D] px-4 py-2 disabled:opacity-50" disabled={!data||saving} onClick={register}>{saving?'저장 중…':'예, 일정 등록'}</button>
   <button type="button" className="workspace-button border bg-white px-4 py-2" aria-pressed={skipped} onClick={()=>{skip(true);const preview=document.getElementById('notice-preview');preview?.focus({preventScroll:true});preview?.scrollIntoView({block:'center'})}}>{quick?'아니요, 공유만':'아니요, 카톡만'}</button>
  </div>
  {skipped&&<p role="status" className="text-xs text-slate-600">캘린더에 저장하지 않았습니다. 복사와 메일 발송은 별도입니다.</p>}

 </div>
}

function useMailContacts({account,ownAddress,isAdmin,projects,selfAddresses}){
 const [researchers,setMembers]=useState([]),[chosen,choose]=useState([]),[directory,setDirectory]=useState('명단 조회 중… (Loading members…)')
 useEffect(()=>{
  if(!isAdmin)return
  return onSnapshot(collection(db,'lab_users'),{includeMetadataChanges:true},snap=>{
  if(snap.metadata.fromCache||snap.metadata.hasPendingWrites){setMembers([]);setDirectory('명단 연결 중… (Connecting to the directory…)');return}
  const list=snap.docs.map(d=>d.data()).filter(m=>m.status==='active'&&/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(m.email||''))
   .map(m=>({email:primary(m).toLowerCase(),name:m.profile?.name||m.profile?.englishName||m.email}))
  const unique=[...new Map(list.map(m=>[m.email,m])).values()].sort((a,b)=>a.name.localeCompare(b.name,'ko'))
  setMembers(unique);choose(old=>old.filter(e=>e===ownAddress.toLowerCase()||unique.some(m=>m.email===e)))
  setDirectory(unique.length?'':'이메일이 등록된 승인 연구원이 없습니다. (No approved members with email addresses.)')
 },()=>{setMembers([]);setDirectory('명단을 불러오지 못했습니다. (Could not load members.)')})
 },[ownAddress,isAdmin])
 const contacts=isAdmin?researchers:[
  ...ADMIN_EMAILS.map(email=>({name:'연구책임자 (PI)',email})),
  ...projects.flatMap(p=>[p.pl,...(Array.isArray(p.members)?p.members:[])])
 ]
 const routes=useRecipients(isAdmin?[]:contacts)
 const own=ownAddress.toLowerCase()
 const byEmail=new Map([[own,{name:'본인 (My account)',email:own}]])
 for(const contact of contacts){
  if(!validAddress(contact?.email))continue
  if(contact.uid===account.uid)continue
  const email=routes.address(contact)
  if(selfAddresses?.has(email)||selfAddresses?.has(contact.email.toLowerCase()))continue
  if(!byEmail.has(email))byEmail.set(email,{email,name:contact.name||contact.displayName||'프로젝트 참여자 (Project member)'})
 }
 const members=routes.ready?[...byEmail.values()]:[]
 const recipientSearch=useListSearch()
 const shownContacts=recipientSearch.filter(members,m=>[m.name,m.email])
 const selected=members.filter(m=>chosen.includes(m.email)).map(m=>m.email)

 return {routes,members,selected,choose,directory,recipientSearch,shownContacts,chosen}
}

function ContactPicker({contacts,isAdmin}){
 const {routes,members,selected,choose,directory,recipientSearch,shownContacts}=contacts
 return <div className="space-y-2 text-xs">
     <label className="flex gap-2"><input type="checkbox" disabled={!members.length} checked={members.length>0&&members.length===selected.length} onChange={e=>choose(e.target.checked?members.map(m=>m.email):[])}/>전체 선택 (Select all)</label>
     {!routes.ready&&<p>대표 주소 확인 중 (Loading recipients…)</p>}{routes.failed&&<p role="alert">{deliveryWarning}</p>}
     {isAdmin?directory&&<p>{directory}</p>:<p>본인, PI 및 내 프로젝트 참여자입니다. 이전 참여자가 포함될 수 있으니 발송 전에 확인하세요. (Check project contacts before sending.)</p>}
     {recipientSearch.controls('수신자 검색 (Find recipients)',shownContacts.length,members.length)}
     <p role="status">선택 (Selected) {selected.length}명 · 전체 선택은 명단 전체에 적용됩니다. (Select all includes hidden contacts.)</p>
     <div className="max-h-52 divide-y overflow-y-auto">{shownContacts.map(m=><label key={m.email} className="flex items-center gap-2 py-2"><input type="checkbox" checked={selected.includes(m.email)} onChange={e=>choose(e.target.checked?[...selected,m.email]:selected.filter(v=>v!==m.email))}/><span className="break-all">{m.name} · {m.email}</span></label>)}</div>
 </div>
}

function mailActions({account,fromLogin=false,routes,ready,recipients,invalid,subject,mailBody,setBusy,setStatus}){
 const senderEmail=account.email.toLowerCase()
 const gmail='https://mail.google.com/mail/?'+new URLSearchParams({view:'cm',fs:'1',authuser:senderEmail,bcc:recipients.join(','),su:subject,body:mailBody})
 async function sendMail(){
  const user=auth.currentUser
  if(!routes.ready||!ready||!recipients.length||!user?.emailVerified||invalid||user.uid!==account.uid||user.email?.toLowerCase()!==senderEmail)return
  if(!window.confirm((fromLogin?'보내는 사람 · '+senderEmail+'\n':'')+subject+'\n\n'+recipients.join('\n')+'\n\n위 '+recipients.length+'명에게 숨은참조로 발송할까요? (Send to these recipients via Bcc?)'))return
  setBusy(true);setStatus('Google 발송 권한 확인 중… (Checking Google permissions…)')
  let sending=false
  try{
   const provider=new GoogleAuthProvider()
   provider.addScope('https://www.googleapis.com/auth/gmail.send')
   provider.setCustomParameters({login_hint:user.email})
   const result=await reauthenticateWithPopup(user,provider)
   const token=GoogleAuthProvider.credentialFromResult(result)?.accessToken
   if(!token||auth.currentUser?.uid!==user.uid)throw Error()
   if(fromLogin&&(result.user.uid!==account.uid||result.user.email?.toLowerCase()!==senderEmail||auth.currentUser.email?.toLowerCase()!==senderEmail))throw Error()
   if(!isAdminEmail(user.email)){
    const record=(await getDocFromServer(doc(db,'lab_users',user.uid))).data()
    if(record?.status!=='active'||auth.currentUser?.uid!==user.uid){
     setStatus('가입 승인 상태를 확인하세요. (Active membership required.)');return
    }
   }
   const mime=[...(fromLogin?['From: '+senderEmail]:[]),'Bcc: '+recipients.join(',\r\n '),'Subject: =?UTF-8?B?'+noticeBase64(subject)+'?=','MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',noticeBase64(mailBody).match(/.{1,76}/g).join('\r\n')].join('\r\n')
   const raw=noticeBase64(mime).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
   sending=true;setStatus('메일 발송 중… (Sending email…)')
   const res=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({raw})})
   setStatus(res.ok?recipients.length+'명에게 발송했습니다. (Email sent.)':res.status>=500?'전송 결과를 확인할 수 없습니다. Gmail 보낸편지함을 먼저 확인하세요. (Check Gmail Sent before retrying.)':'발송 실패. Gmail API 및 권한을 확인하거나 Gmail 작성창을 이용하세요. (Sending failed. Check Gmail API access or open Gmail.)')
  }catch{
   setStatus(sending?'전송 결과가 불확실합니다. 재발송 전 보낸편지함을 확인하세요. (Check Sent before trying again.)':'Google 인증을 완료하지 못했습니다. Gmail 작성창을 이용할 수 있습니다. (Google authentication failed. Try composing in Gmail.)')
  }finally{setBusy(false)}
 }
 return {gmail,sendMail}
}

function QuickEvent({day,initialTime="",projects,ownAddress,contactEmails,account,isAdmin,enabled,ownerName,onView}){
 const [date,setDate]=useState(day),[from,setFrom]=useState(initialTime),[to,setTo]=useState(()=>initialTime&&initialTime<'23:00'?String(Number(initialTime.slice(0,2))+1).padStart(2,'0')+initialTime.slice(2):'')
 const [title,setTitle]=useState(''),[place,setPlace]=useState(''),[body,setBody]=useState('')
 const [category,setCategory]=useState(isAdmin?'lab':'experiment')
 const [busy,setBusy]=useState(false),[saved,setSaved]=useState(false),[feedback,setFeedback]=useState('')
 const field='workspace-field mt-1 block w-full min-w-0 px-3 py-2'
 const start=date+'T'+from,end=to?date+'T'+to:''
 const valid=!!title.trim()&&/^20\d\d-\d\d-\d\d$/.test(date)&&(!to||!!from&&to>from)
 const when=[date,from?(from+(to?' ~ '+to:'')+' (KST)'):'종일'].join(' ')
 const sender=account.email.toLowerCase()
 const selfAddresses=new Set([sender,ownAddress,...(Array.isArray(contactEmails)?contactEmails:[])].filter(validAddress).map(email=>email.toLowerCase()))
 const contacts=useMailContacts({account,ownAddress,isAdmin,projects,selfAddresses})
 const {members,selected,routes,chosen}=contacts
 const [status,setStatus]=useState('')
 const [snapshot,freeze]=useState(null)
 const attendees=snapshot??members.filter(m=>selected.includes(m.email))
 const recipients=attendees.map(m=>m.email).filter(email=>!selfAddresses.has(email.toLowerCase()))
 const unavailable=chosen.length!==selected.length||recipients.some(email=>!selected.includes(email))
 const names=attendees.map((m,i)=>{
  const name=m.email===ownAddress.toLowerCase()?ownerName:m.name
  return name&&!name.includes('@')?name:'참석자 '+(i+1)
 })
 const line=names.length?'참석자 · '+names.join(', '):''
 const notes=[line,body.trim()].filter(Boolean).join('\n')
 const subject='[연구실 일정] '+title.trim()
 const message=[subject,'일시 · '+when,place.trim()&&'장소 · '+place.trim(),line,body.trim()&&'\n'+body.trim()].filter(Boolean).join('\n')
 const ready=valid&&!busy&&!unavailable&&routes.ready&&!!recipients.length
 const {gmail,sendMail}=mailActions({account,fromLogin:true,routes,ready,recipients,subject,
  mailBody:message+'\n\n보낸 사람 · '+(ownerName||account.email),setBusy,setStatus})
 async function copy(){
  if(!valid)return
  try{await navigator.clipboard.writeText(message);setFeedback('복사했습니다. 카톡 대화방에 붙여넣으세요.')}
  catch{setFeedback('미리보기 문구를 직접 선택해 복사하세요.')}
 }
 return <section className="workspace-card space-y-4 text-sm">
  <div className="flex items-center justify-between gap-2">
   <h2>{isAdmin?'일정 등록':'실험 일정 등록'} (Add event)</h2>
   <button type="button" disabled={busy} className="rounded-lg border px-3 py-2" onClick={()=>onView(saved?date:day)}>일일 상황판으로</button>
  </div>
  <div className="grid gap-5 lg:grid-cols-2">
   <div className="min-w-0 space-y-4">
    <fieldset disabled={busy||saved} onChange={()=>{setFeedback('');setStatus('')}} className="grid min-w-0 gap-3">
     <label>일정명 (Title)<input className={field} value={title} onChange={e=>setTitle(e.target.value)} maxLength={200} placeholder="예) 주간 연구실 회의"/></label>
     <div className="grid gap-3 sm:grid-cols-2">
      <label className="min-w-0">날짜 (Date)<input type="date" min="2000-01-01" max="2099-12-31" className={field} value={date} onChange={e=>setDate(e.target.value)}/></label>
      {isAdmin&&<label>유형 (Type)<select className={field} value={category} onChange={e=>setCategory(e.target.value)}>
       <option value="lab">연구실 주요 일정</option><option value="meeting">회의·세미나</option><option value="training">교육·학술활동</option><option value="experiment">실험 일정</option><option value="other">기타</option>
      </select></label>}
     </div>
     <div className="grid grid-cols-2 gap-3">
      <label className="min-w-0">시작 (KST)<input type="time" className={field} value={from} onChange={e=>setFrom(e.target.value)}/></label>
      <label className="min-w-0">종료 (KST)<input type="time" className={field} value={to} onChange={e=>setTo(e.target.value)}/></label>
     </div>
     {!from&&!to&&<p className="text-xs text-slate-600">시간을 비워두면 종일 일정으로 표시됩니다.</p>}
     <label>장소 또는 링크 (선택)<input className={field} maxLength={200} value={place} onChange={e=>setPlace(e.target.value)}/></label>
     <label>내용 (선택)<textarea rows={3} className={field} maxLength={1000} value={body} onChange={e=>setBody(e.target.value)}/></label>
     <details className="rounded-lg border bg-white px-3 py-2">
      <summary className="cursor-pointer font-semibold">참석자 선택 (Attendees) · {attendees.length}명</summary>
      <div className="mt-2"><ContactPicker contacts={contacts} isAdmin={isAdmin}/></div>
     </details>
     {line&&<p className="text-xs break-words">참석자 이름이 일정 내용과 공유 문구에 포함됩니다.</p>}
    </fieldset>
    {unavailable&&<p role="alert">참석자 주소가 바뀌었거나 명단 연결이 끊겼습니다. 명단을 확인하세요.</p>}
    {enabled?<fieldset disabled={busy||unavailable&&!saved}><NoticeCalendar quick eventType={category} level="공지" onSaved={()=>{freeze(attendees);setSaved(true)}} body={notes} {...{account,isAdmin,ownerName,title,start,end,place,field,setBusy,onView}}/></fieldset>:<p>캘린더 등록을 사용할 수 없습니다.</p>}
   </div>
   <div className="min-w-0 space-y-3">
    <h3 id="notice-preview" tabIndex={-1} className="font-semibold">카톡 복사용 미리보기</h3>
    <div className="rounded-xl bg-[#B2C7D9] p-4">
     <p className="ml-auto w-fit max-w-[95%] select-all whitespace-pre-wrap rounded-xl rounded-tr-none bg-[#FEE500] p-3 text-[#191919] [overflow-wrap:anywhere]">{valid?message:'일정명과 날짜를 입력하고 시간을 확인하세요.'}</p>
    </div>
    <button type="button" disabled={!valid} className="w-full rounded-lg bg-[#FEE500] px-4 py-3 font-semibold text-slate-900 disabled:opacity-50" onClick={copy}>카톡용 복사</button>
    <p className="text-xs text-slate-600" role="status">{feedback||'복사만으로는 일정이 등록되거나 메시지가 발송되지 않습니다.'}</p>
    <div className="space-y-2 border-t pt-3">
     <p className="break-all text-xs">보내는 사람 · <strong>{sender}</strong> (로그인 계정)</p>
     <button type="button" className="workspace-button w-full border px-3 py-2 font-semibold disabled:opacity-50" disabled={!ready} onClick={sendMail}>참석자에게 메일 발송 · {recipients.length}명</button>
     <p className="text-xs text-slate-600">{recipients.length?'본인을 제외한 참석자에게 숨은참조로 보냅니다.':'본인 외에 참석자를 선택하면 메일을 보낼 수 있습니다.'}</p>
     {ready&&<a href={gmail} target="_blank" rel="noreferrer" className="inline-block text-xs underline">Gmail 작성창 열기</a>}
     {status&&<p role="status" className="text-xs font-semibold">{status}</p>}
    </div>
   </div>
  </div>
 </section>
}

function GroupNotice({canSchedule,onView,ownAddress,isAdmin,account,senderName,projects}){
 const senderEmail=account.email.toLowerCase()
 const signature='\n\n보낸 사람 (From) · '+(senderName||senderEmail)
 const [extra,setExtra]=useState('')
 const addresses=extra.toLowerCase().split(/[\s,;]+/).filter(Boolean)
 const invalid=addresses.some(email=>!validAddress(email))
 const [event,enableEvent]=useState(false),[start,setStart]=useState(''),[end,setEnd]=useState(''),[place,setPlace]=useState('')
 const contacts=useMailContacts({account,ownAddress,isAdmin,projects})
 const {routes,selected}=contacts
 const recipients=[...new Set([...selected,...addresses.filter(validAddress)])]

 const [title,setTitle]=useState(''),[body,setBody]=useState(''),[level,setLevel]=useState('공지 (Notice)')
 const [status,setStatus]=useState(''),[busy,setBusy]=useState(false)
 const subject='[연구실 (Lab) '+level+'] '+title.trim()
 const valid=!!start&&!!end&&end>start
 const stamp=t=>t.replace(/[-:]/g,'')+'00'
 const schedule=event&&valid?'\n\n일시 (한국 시간) (Date and time, KST) '+start.replace('T',' ')+' ~ '+end.replace('T',' ')+(place.trim()?'\n장소 (Location) '+place.trim():''):''
 const previewTime=new Date()
 const message=subject+'\n\n'+body.trim()+schedule+signature
 const ready=!!title.trim()&&!!body.trim()&&!busy&&(!event||valid)
 const calendar=(guests)=>'https://calendar.google.com/calendar/render?'+new URLSearchParams({
  action:'TEMPLATE',text:subject,dates:stamp(start)+'/'+stamp(end),ctz:'Asia/Seoul',location:place.trim(),details:body.trim()+signature,authuser:senderEmail,
  ...(guests&&recipients.length?{add:recipients.join(',')}:{})
 })
 const mailBody=body.trim()+schedule+signature+(event&&valid?'\n\n내 Google 캘린더에 추가 (Add to my Google Calendar)\n'+calendar(false):'')
 const {gmail,sendMail}=mailActions({account,routes,ready,recipients,invalid,subject,mailBody,setBusy,setStatus})
 const canShare=typeof navigator.share==='function'
 async function deliver(copy){
  if(!ready)return
  setStatus('');setBusy(true)
  try{
   if(copy){
    await navigator.clipboard.writeText(message)
    setStatus('복사했습니다. 카카오톡 연구실 단톡방에 붙여넣고 전송하세요. (Copied. Paste and send in the KakaoTalk group.)')
   }else{
    await navigator.share({text:message})
    setStatus('전송 여부는 카카오톡 대화방에서 확인하세요. (Check the chat to confirm delivery.)')
   }
  }catch(err){
   setStatus(copy?'미리보기에서 공지 전문을 선택해 복사하세요. (Select and copy the preview manually.)':err.name==='AbortError'?'공유를 취소했습니다. (Sharing cancelled.)':'공유 메뉴를 열지 못했습니다. 공지 복사를 이용하세요. (Could not open sharing. Copy the notice instead.)')
  }finally{setBusy(false)}
 }
 const field='mt-1 block w-full rounded-lg border border-slate-300 bg-white p-3'
 return <section className="space-y-5">
  <PageTitle page="groupNotice"/>
  <div className="workspace-card space-y-5 rounded-xl border bg-white p-5">
  <p className="text-sm break-words">발신 계정 (Sender) · {senderName} {senderEmail}</p>
  <div className="grid gap-5 lg:grid-cols-2">
   <fieldset disabled={busy} onChange={()=>setStatus('')} className="min-w-0 space-y-4 text-sm">
    <label className="block">구분 (Priority)<select className={field} value={level} onChange={e=>setLevel(e.target.value)}>{['공지 (Notice)','중요 (Important)','긴급 (Urgent)'].map(v=><option key={v}>{v}</option>)}</select></label>
    <label className="block">제목 (Title)<input className={field} value={title} onChange={e=>setTitle(e.target.value)} maxLength={80} placeholder="예) 주간 미팅 시간 변경 (e.g. Weekly meeting time change)"/></label>
    <label className="block">내용 (Message)<textarea rows={7} className={field} value={body} onChange={e=>setBody(e.target.value)} maxLength={3000} placeholder="전달할 내용을 입력하세요. (Enter your message.)"/></label>
    <label className="flex gap-2"><input type="checkbox" checked={event} onChange={e=>enableEvent(e.target.checked)}/>일정 포함 및 연구실 일정 등록 (Include event)</label>
    <div hidden={!event} className="space-y-3 rounded-xl bg-slate-50 p-3">
     <label className="block">시작 (한국 시간) (Start, KST)<input type="datetime-local" className={field} value={start} onChange={e=>setStart(e.target.value)}/></label>
     <label className="block">종료 (한국 시간) (End, KST)<input type="datetime-local" className={field} value={end} onChange={e=>setEnd(e.target.value)}/></label>
     <label className="block">장소 또는 회의 링크 (Location or meeting link)<input className={field} value={place} onChange={e=>setPlace(e.target.value)}/></label>
     {!valid&&<p className="text-amber-800">시작과 종료 시각을 순서대로 입력하세요. (End time must be after start time.)</p>}
     {canSchedule&&<NoticeCalendar {...{account,isAdmin,title,body,level,start,end,place,field,setBusy,onView}} ownerName={isAdmin?(senderName||'PI'):senderName}/>}
    </div>
   </fieldset>
   <div className="min-w-0 space-y-4 text-sm">
    <h2 id="notice-preview" tabIndex={-1} className="font-semibold">카톡 복사용 미리보기 (Preview)</h2>
    <div className="rounded-2xl bg-[#B2C7D9] px-4 py-5 sm:px-6 sm:py-6">
     <div className="mx-auto mb-5 w-fit rounded-full bg-[#435c72]/65 px-3 py-1 text-xs text-white">
      {new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'full'}).format(previewTime)}
     </div>
     <div className="flex items-end justify-end gap-2">
      <span className="shrink-0 pb-0.5 text-[11px] text-[#32495b]">
       {new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hour:'numeric',minute:'2-digit',hour12:true}).format(previewTime)}
      </span>
      <div className="relative min-w-0 max-w-[80%] rounded-[14px] rounded-tr-[4px] bg-[#FEE500] px-3.5 py-2.5 text-[15px] leading-[1.55] text-[#191919] shadow-sm">
       <svg aria-hidden="true" className="absolute -right-2 top-0" width="12" height="15" viewBox="0 0 12 15"><path fill="#FEE500" d="M0 0H12Q6 3 2 15H0Z"/></svg>
       <p className="select-all whitespace-pre-wrap [overflow-wrap:anywhere]">{title.trim()||body.trim()?message:'공지 제목과 내용을 입력하면 여기에 표시됩니다. (Your title and message will appear here.)'}</p>
      </div>
     </div>
    </div>
    <div className="flex flex-wrap gap-2">
     {canShare&&<button type="button" disabled={!ready} className="rounded-lg bg-[#FEE500] px-4 py-2 font-semibold text-slate-900 disabled:opacity-50" onClick={()=>deliver(false)}>공유 메뉴 열기 (Share)</button>}
     <button type="button" disabled={!ready} className="rounded-lg border border-[#8B6F3D] px-4 py-2 text-[#72582D] disabled:opacity-50" onClick={()=>deliver(true)}>카톡용 복사 (Copy)</button>
    </div>
    <p className="text-slate-600">{canShare?'공유 메뉴에서 카카오톡과 연구실 단톡방을 선택해 전송하세요. 카카오톡이 보이지 않으면 공지를 복사해 붙여넣으세요. (Choose KakaoTalk and the lab chat. If unavailable, copy and paste instead.)':'공지를 복사한 뒤 카카오톡 연구실 단톡방에 붙여넣고 전송하세요. (Copy and paste into the lab chat.)'} 작성 내용은 화면을 벗어나면 저장되지 않습니다. (Drafts are lost when you leave this page.)</p>
    <details><summary className="cursor-pointer py-2 font-semibold">이메일 발송 · Google 캘린더 (선택)</summary>
    <fieldset disabled={busy} className="space-y-3 border-t pt-4" onChange={()=>setStatus('')}>
     <legend className="font-semibold">대표 이메일 수신자 (Email recipients) · {recipients.length}명</legend>
     <ContactPicker contacts={contacts} isAdmin={isAdmin}/>
     {!isAdmin&&<label className="block">추가 이메일 (Additional emails)
      <input className={field} value={extra} onChange={e=>setExtra(e.target.value)} placeholder="여러 주소는 쉼표로 구분 (Comma-separated)" aria-invalid={invalid}/>
      {invalid&&<span role="alert" className="text-red-700">이메일 주소를 확인하세요. (Check email addresses.)</span>}
     </label>}
     <div className="flex flex-wrap gap-2">
      <button type="button" className="rounded-lg bg-[#72582D] px-3 py-2 text-white disabled:opacity-50" disabled={!routes.ready||!ready||invalid||!recipients.length} onClick={sendMail}>이메일 발송 (숨은참조) (Send email via Bcc)</button>
      <button type="button" className="rounded-lg border px-3 py-2 disabled:opacity-50" disabled={!routes.ready||!ready||invalid||!recipients.length} onClick={()=>window.open(gmail,'_blank','noopener,noreferrer')}>Gmail 작성창 열기 (Compose in Gmail)</button>
     </div>
     {event&&<>
      <p>메일에는 개인 일정 저장 링크가 포함됩니다. 아래 버튼은 별도 초대용입니다. 참석자에게 다른 참석자의 주소가 보일 수 있습니다. (The email includes a personal calendar link. The button below creates a separate invitation that may show guest addresses.)</p>
      <button type="button" disabled={!routes.ready||!ready||invalid} className="rounded-lg border border-blue-300 px-3 py-2 text-blue-800 disabled:opacity-50" onClick={()=>window.open(calendar(true),'_blank','noopener,noreferrer')}>Google 캘린더에 추가 · 참석자 (Add to Google Calendar · Guests) {recipients.length}명</button>
      <p>Google 캘린더에서 참석자를 확인하고 저장하세요. (Review guests and save in Google Calendar.)</p>
     </>}
    </fieldset></details>
    <p role="status" className="font-semibold">{status}</p>
   </div>
  </div>
  </div>
 </section>
}

function ApprovalCenter({navigate,memberPanel,showMembers,enabled,projects,uid}){
 const [month,select]=useState(()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}).slice(0,7))
 const [members,setMembers]=useState(null),[opened,open]=useState(null)
 const [error,fail]=useState(''),[reset,prepare]=useState(null),[busy,working]=useState(false)
 const period=month.slice(0,4)+'-H'+(Number(month.slice(-2))<=6?1:2)
 useEffect(()=>onSnapshot(collection(db,'lab_users'),{includeMetadataChanges:true},s=>{
  if(!s.metadata.fromCache&&!s.metadata.hasPendingWrites)setMembers(s.docs.map(d=>({...d.data(),id:d.id})))
 },()=>fail('명단 조회 실패 (Could not load members)')),[])
 const {queues,ids}=useApprovalQueues(members,month,period)
 const [notice,notify]=useState('')
 const [kind,pick]=useState('all')
 const search=useListSearch()
 const people=members||[],list=Object.values(queues).flatMap(a=>a||[])
 const groups=[['signup','가입 (Membership)',people.filter(m=>m.status==='pending').map(m=>({uid:m.id,key:m.id,type:'signup'}))],
  ['leave','휴가·외출·출장 (Leave, outings and trips)',list.filter(x=>x.kind==='leave')],['correction','근무 정정 (Attendance corrections)',list.filter(x=>x.kind==='correction')],
  ['goal','성과 목표 (Performance goals)',list.filter(x=>x.type==='goal'&&x.status!=='submitted')],['result','실적 (Results)',list.filter(x=>x.type==='goal'&&x.status==='submitted')]]
 const button='rounded-lg border px-3 py-2 text-sm'
 const legacy=projects.filter(p=>p.projectSchema!==2)
 async function purge(){
  working(true);fail('')
  try{
   if(!reset?.length||reset.length!==legacy.length||reset.some(p=>!legacy.some(x=>x.id===p.id&&JSON.stringify(x)===JSON.stringify(p))))throw Error('목록 변경으로 중단했습니다. 다시 확인하세요. (List changed. Please review again.)')
   for(const p of reset)await deleteProject(p.id,p)
   fail('선택한 프로젝트 삭제 완료 (Selected projects deleted)')
  }catch(e){fail('삭제 중단 · 남은 목록을 확인하세요. (Deletion stopped. Check the remaining projects.) '+e.message)}finally{prepare(null);working(false)}
 }
 const focusPending=useRef(false)
 function jump(node){
  if(!node||!focusPending.current)return
  requestAnimationFrame(()=>{
   if(node.isConnected&&focusPending.current){
    focusPending.current=false
    node.focus({preventScroll:true})
    node.scrollIntoView({block:'start'})
   }
  })
 }
 function browse(key){
  pick(key)
  search.clear()
  requestAnimationFrame(()=>{
   const target=document.getElementById('pi-requests')
   target?.focus({preventScroll:true})
   target?.scrollIntoView({block:'start'})
  })
 }
 if(opened)return <section className="space-y-3"><button className={button} onClick={()=>{focusPending.current=false;open(null);requestAnimationFrame(()=>document.getElementById("pi-requests")?.focus())}}>← 통합 승인관리 (Back to approvals)</button>
  {opened.type==='work'?<Attendance enabled={enabled} userUid={uid} isAdmin initialUid={opened.uid} initialDate={opened.date||opened.key} reviewItem={opened} onReviewReady={jump}/>:<IndividualPerformance enabled={enabled} userUid={uid} isAdmin initialUid={opened.uid} initialMonth={month} reviewItem={opened} onReviewReady={jump} projects={projects}/>}
 </section>
 const loading=!members||Object.keys(queues).length<JSON.parse(ids).length*2
 const partial=Object.values(queues).includes(null)
 const complete=!loading&&!partial&&!error
 const total=groups.reduce((n,[,,rows])=>n+rows.length,0)
 const byId=new Map(people.map(m=>[m.id,m]))
 const scoped=groups.filter(([key])=>kind==='all'||key===kind)
 const matches=scoped.map(([key,title,rows])=>[key,title,search.filter(rows,x=>{
  const m=byId.get(x.uid)
  return [m?.profile?.name,m?.profile?.englishName,m?.email,x.date,x.title,title]
 })]).filter(([, ,rows])=>rows.length)
 const count=matches.reduce((n,[,,rows])=>n+rows.length,0)
 const currentMonth=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}).slice(0,7)
 function changeMonth(value){
  if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(value)||value===month)return
  select(value)
  notify('')
 }
 const changeBy=offset=>{
  const d=new Date(month+'-01T00:00:00Z')
  d.setUTCMonth(d.getUTCMonth()+offset)
  changeMonth(d.toISOString().slice(0,7))
 }
 return <section className="space-y-4 pi-center">
  <PageTitle page="approvals"/>
  <nav className="pi-destinations" aria-label="시스템 관리 (PI)">
   <button type="button" aria-pressed={!memberPanel} onClick={()=>{showMembers(false);browse("all")}}>승인 대기 (Pending) · {complete?total:'–'}</button>
   <button type="button" aria-pressed={memberPanel} onClick={()=>showMembers(true)}>회원·권한 (Members)</button>
   <button type="button" onClick={()=>navigate('teamAttendance')}>근무 관리 (Attendance) ›</button>
   <button type="button" onClick={()=>navigate('performance')}>성과 관리 (Performance) ›</button>
  </nav>
  {memberPanel?<UserManagement enabled={enabled}/>:<>
  <section className="workspace-card space-y-4">
   <div className="pi-period">
    <div><h2>검토할 신청 (Requests)</h2>
     <p>근무 (Attendance) {month} · 성과 (Performance) {period} · 가입 전체 (All signups)</p>
    </div>
    <div className="pi-month">
     <button type="button" aria-label="이전 달 (Previous month)" disabled={month==='2000-01'} onClick={()=>changeBy(-1)}>‹</button>
     <input type="month" min="2000-01" max="2099-12" aria-label="조회 월 (Month)" value={month} onChange={e=>changeMonth(e.target.value)}/>
     <button type="button" aria-label="다음 달 (Next month)" disabled={month==='2099-12'} onClick={()=>changeBy(1)}>›</button>
     <button type="button" onClick={()=>changeMonth(currentMonth)}>이번 달 (This month)</button>
    </div>
   </div>
   <div className="pi-types" role="group" aria-label="신청 유형 (Request type)">
    {[['all','전체 (All)',total],...groups.map(([key,title,rows])=>[key,title,rows.length])].map(([key,title,size])=>
     <button type="button" key={key} aria-pressed={kind===key} aria-controls="pi-requests" onClick={()=>browse(key)}>
      <span>{title.split(' (')[0]}<small>({title.split(' (')[1]}</small></span><strong>{complete?size:'–'}</strong>
     </button>)}
   </div>
  </section>
  <div id="pi-requests" tabIndex={-1} className="space-y-3">
   <h2>{kind==='all'?'승인 대기 (Pending approvals)':groups.find(([key])=>key===kind)?.[1]} · {complete?count+'건':'…'}</h2>
   {search.controls('이름·이메일·신청 내용 (Name, email or request)',count,scoped.reduce((n,[,,rows])=>n+rows.length,0))}
   {error&&<p role="alert">{error}</p>}
   {partial?<p role="alert">일부 신청 조회 실패 · 목록이 불완전합니다. (Some requests could not be loaded. List incomplete.)</p>:loading&&!error?<p>신청 조회 중… (Loading requests…)</p>:null}
   {notice&&<p role="status">{notice}</p>}
   {complete&&!count&&<p role="status">{search.active?'검색 결과가 없습니다. (No matches.)':'대기 중인 신청이 없습니다. (No pending requests.)'}</p>}
   {(kind!=='all'||search.active)&&<button type="button" className="page-secondary" onClick={()=>{pick('all');search.clear()}}>전체 보기 (Reset filters)</button>}
  <div className="pi-results">{matches.map(([key,title,rows])=><section key={key} className="workspace-card space-y-3"><h2>{title} · {rows.length}건</h2>
   {key==='signup'?rows.map(x=><UserCard key={x.uid} record={people.find(m=>m.id===x.uid)} enabled={enabled}
    onReviewed={(name,status)=>notify(name+' 님 · '+(status==='active'?'승인 완료':'거절 완료'))}/>):rows.map(x=>{const m=byId.get(x.uid);return <button type="button" key={x.uid+':'+x.key} onClick={()=>{focusPending.current=true;open({...x,date:x.date||x.key,reviewPeriod:period})}} className="mt-2 block w-full break-words rounded-lg border p-3 text-left text-sm hover:bg-slate-50">{m?.profile?.name||m?.email} · {[x.date,x.title?.split('\n')[0]].filter(Boolean).join(' · ')||title} · 검토 (Review) ›</button>})}
  </section>)}</div>
  </div>
  {legacy.length>0&&<details className="rounded-xl border bg-white p-4"><summary>PI 전용 · 기존 프로젝트 정리 (PI only · Clean up old projects)</summary>
  <p className="my-3">업데이트 전 등록된 과제와 연구계획서 첨부파일, 세부 과제, 연결된 회의·실험 기록 및 해당 공개 실험 일정을 영구 삭제합니다. 외부 Drive 원본과 독립된 개인 성과는 유지합니다. (Permanently delete listed pre-update projects, attached plans, subprojects, meetings, experiment records and their shared events. External Drive files and individual performance records are kept.)</p>
  {!reset?<button className={button} onClick={()=>prepare([...legacy])}>삭제 대상 확인 (Review deletion list)</button>:<>
   <ul>{reset.map(p=><li key={p.id}>{p.title} · 세부 (Subprojects) {(p.subprojects||[]).length}건</li>)}</ul>
   <button disabled={busy} className="mt-3 rounded-lg bg-red-700 p-3 text-white" onClick={purge}>{busy?'삭제 중… (Deleting…)':reset.length+'개 프로젝트 최종 삭제 승인 (projects · Confirm permanent deletion)'}</button>
   <button className={button} disabled={busy} onClick={()=>prepare(null)}>취소 (Cancel)</button></>}
  </details>}
  </>}
 </section>
}

