import {GoogleAuthProvider,reauthenticateWithPopup} from 'firebase/auth'
import {ProjectOverview} from './components/WorkspaceVisuals'
import { useEffect, useState } from 'react'
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
} from 'firebase/auth'
import { AlertCircle, Database, X } from 'lucide-react'
import Header from './components/Header'
import ReportExport,{REPORT_TITLES} from './components/ReportExport'
import { stageOf, WorkflowOverview } from './components/ResearchWorkflow'
import DashboardMeetings from './components/DashboardMeetings'
import LinkedPerformance from './components/LinkedPerformance'

import IndividualPerformance,{PerformanceAlerts,OverallPerformance} from './components/IndividualPerformance'
import Attendance from './components/Attendance'
import LabCalendar, {TodaySchedule} from './components/LabCalendar'
import ResearchProjects from './components/ResearchProjects'
import ResearchArchive from './components/ResearchArchive'

import { auth, googleProvider, db } from './firebase'
import { collection, doc, onSnapshot } from 'firebase/firestore'
import { useAccess, Onboarding, UserManagement, ApprovedMembers, FEATURES, SignupWorkflow, SignupStatus } from './components/UserAccess'
import { isAdminEmail } from './config/admin'

import {
  subscribeResearchArchive,

  subscribeProjects,
  addResearchItem,
  deleteResearchItem,

  addProject,
  updateProject,
  createExperimentalSubproject,
  deleteProject,

  translateFirebaseError,
} from './services/archiveService'

// 전체 앱의 최상위 컴포넌트 (Firebase Google 인증 + Firestore 실시간 데이터 연동)
export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard')
  const [navigationRevision,setNavigationRevision]=useState(0)
  const [attendanceDate,setAttendanceDate]=useState('')
  const [meetingRoute,setMeetingRoute]=useState(null)

  // 인증 상태 및 관리자 권한 분기
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [loggingIn, setLoggingIn] = useState(false)
  const isAdmin = Boolean(user?.emailVerified && isAdminEmail(user?.email))
  const access = useAccess(user, isAdmin)
  const [config, setConfig] = useState({uid:null,enabled:false})
  useEffect(()=>{if(!user)return;const uid=user.uid;return onSnapshot(doc(db,'lab_config','access'),{includeMetadataChanges:true},snap=>setConfig({uid,enabled:!snap.metadata.fromCache&&snap.data()?.version===1}),()=>setConfig({uid,enabled:false}))},[user?.uid])
  const [planConfig,setPlanConfig]=useState({uid:null,enabled:false})
  useEffect(()=>{if(!isAdmin||!user)return;const uid=user.uid;return onSnapshot(doc(db,'lab_config','researchPlans'),{includeMetadataChanges:true},snap=>setPlanConfig({uid,enabled:!snap.metadata.fromCache&&snap.data()?.version===1}),()=>setPlanConfig({uid,enabled:false}))},[isAdmin,user?.uid])
  const planEnabled=Boolean(isAdmin&&planConfig.uid===user?.uid&&planConfig.enabled)
  const enabled=Boolean(user && config.uid===user.uid && config.enabled)
  const approved=Boolean(user?.emailVerified) && enabled && access.loaded && !access.error && access.data?.status==='active'
  const allowed=FEATURES.map(([key])=>key).filter(key=>isAdmin || (key!=='performance' && approved && access.data.permissions?.[key]===true))
  if(isAdmin||approved)allowed.push('attendance')
  if(allowed.includes('projects')) allowed.push('planning','outputs')
  if(isAdmin) allowed.push('users','approvals','teamAttendance','groupNotice')
  if(allowed.includes('dashboard')) allowed.push('schedule')
  const effectiveTab=allowed.includes(activeTab)?activeTab:allowed[0]||''
  const canProjects=allowed.includes('projects'),canArchive=allowed.includes('archive')
  const navigate=key=>{if(allowed.includes(key)){setMeetingRoute(null);setActiveTab(key)}}
  // Sidebar navigation always returns to the category root, even if already active.
  // Keep internal deep links (meeting, calendar) independent of this reset.
  const navigateRoot=key=>{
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
  const [firestoreArchive, setFirestoreArchive] = useState([])

  const [projectsFailed,setProjectsFailed]=useState(false)
  const [projectsLoaded, setProjectsLoaded] = useState(false)
  const [archiveLoaded, setArchiveLoaded] = useState(false)

  const [errorBanner, setErrorBanner] = useState('')

  // 1. Firebase 로그인 상태 감시 및 리다이렉트 로그인 결과 처리
  useEffect(() => {
    getRedirectResult(auth).catch((error) => {
      setErrorBanner(translateFirebaseError(error))
    })

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);setMeetingRoute(null);setActiveTab("dashboard")
      setAuthLoading(false)
    })
    return () => unsubscribe()
  }, [])

  // 2. Firestore 실시간 구독 (인증 및 기능 권한 기준)
  useEffect(() => {
    setFirestoreProjects([]);setFirestoreArchive([]);setProjectsFailed(false);setProjectsLoaded(false);setArchiveLoaded(false);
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

    const unsubArchive = canArchive ? subscribeResearchArchive(
      (list) => {
        setFirestoreArchive(list)
        setArchiveLoaded(true)
      },
      (msg) => {
        setErrorBanner(msg)
        setArchiveLoaded(true)
      },
    ) : ()=>{}

    return () => {
      unsubProjects()
      unsubArchive()

    }
  }, [user?.uid,canProjects,canArchive,isAdmin])

  const isProjectsSamplePreview=false,isArchiveSamplePreview=false
  const displayProjects=canProjects&&!projectsFailed?firestoreProjects:[]
  const displayArchive=canArchive?firestoreArchive:[]

  // Google 로그인 실행 (팝업 차단 시 리다이렉트 방식으로 자동 전환)
  const handleLogin = async () => {
    if (loggingIn) return
    try {
      setErrorBanner('')
      setLoggingIn(true)
      await signInWithPopup(auth, googleProvider)
    } catch (error) {
      if (
        error?.code === 'auth/popup-blocked' ||
        error?.code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          await signInWithRedirect(auth, googleProvider)
          return
        } catch (redirectError) {
          setErrorBanner(translateFirebaseError(redirectError))
        }
      } else {
        setErrorBanner(translateFirebaseError(error))
      }
    } finally {
      setLoggingIn(false)
    }
  }

  const handleLogout = async () => {
    try {
      setErrorBanner('')
      await signOut(auth)
    } catch (error) {
      setErrorBanner(translateFirebaseError(error))
    }
  }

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
    <div className="min-h-screen flex flex-col lg:pl-64 bg-[#EEF1F5] text-slate-900">
      <Header
        activeTab={effectiveTab}
        onTabChange={navigateRoot}
        menuProjects={canProjects&&projectsLoaded&&!projectsFailed&&!isProjectsSamplePreview?displayProjects:[]}
        projectHint={projectsFailed?'목록 조회 실패':!projectsLoaded?'조회 중…':!displayProjects.length?'등록된 과제 없음':''}
        onOpenProject={(projectId,subId)=>{
          const project=firestoreProjects.find(p=>p.id===projectId)
          if(!canProjects||!project)return
          navigateRoot(stageOf(project))
          setMeetingRoute({projectId,subId,tab:'design'})
        }}
        allowed={allowed}
        approved={approved}
        researchRole={isAdmin?'PI':approved?'PM':null}
        projectsCount={displayProjects.length}
        archiveCount={displayArchive.length}

        user={user}
        isAdmin={isAdmin}
        authLoading={authLoading}
        loggingIn={loggingIn}

        onLogin={handleLogin}
        onLogout={handleLogout}
      />

      <main className="mx-auto w-full max-w-[1500px] min-w-0 flex-1 px-4 py-6 sm:px-7 lg:px-9 lg:py-8 space-y-6">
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

        {authLoading ? <p>인증 확인 중 (Checking authentication)...</p> : !user ? <><SignupWorkflow step={1}/><div className="workspace-card rounded-xl border border-[#E4E7EC] bg-white p-6"><p className="mb-3">신규 및 기존 연구실원은 Google 계정으로 로그인하세요. (New and returning members: sign in with your Google account.)</p><button type="button" onClick={handleLogin} disabled={loggingIn} className="workspace-button rounded-lg bg-[#8B6F3D] px-5 py-3 text-white disabled:opacity-50">{loggingIn?'로그인 중 (Signing in)...':'Google 로그인 (Sign in with Google)'}</button></div></> : !enabled && !isAdmin ? <div className="rounded-xl bg-white p-6">접근 승인 시스템 준비 중 (Access system not activated). 관리자에게 문의하세요 (Contact administrator).</div> : !isAdmin && !access.loaded ? <p>권한 확인 중 (Checking access)...</p> : !isAdmin && access.error ? <p>권한 확인 실패 (Access verification failed).</p> : !isAdmin && !user.emailVerified ? <p>Google 이메일 인증이 필요합니다. (Verified email required.)</p> : !isAdmin && !access.data ? <Onboarding key={user.uid} user={user}/> : !isAdmin && !approved ? <SignupStatus status={access.data.status}/> : null}
        {isAdmin && !enabled && <p className="rounded-lg bg-amber-50 p-3">권한관리 활성화 전: Firebase 보안 규칙 배포 및 설정 필요 (Deploy security rules and activate access configuration).</p>}
        {(isAdmin||approved)&&REPORT_TITLES[effectiveTab]&&<ReportExport key={'export-'+effectiveTab+'-'+user?.uid+'-'+navigationRevision} title={REPORT_TITLES[effectiveTab]} disabled={['planning','projects','outputs'].includes(effectiveTab)&&(!projectsLoaded||isProjectsSamplePreview)||effectiveTab==='archive'&&!archiveLoaded} scope="현재 페이지 및 조회 조건 기준 (Current page and filters)"/>}
        <div id="report-page-content" key={effectiveTab+'-'+user?.uid+'-'+navigationRevision} className="space-y-6">
        {effectiveTab==='approvals' && isAdmin && <ApprovalCenter enabled={enabled} projects={displayProjects} uid={user.uid}/>}
        {effectiveTab==='users' && isAdmin && <UserManagement enabled={enabled}/>}
        {effectiveTab==='dashboard' && <section key={'dashboard-'+user?.uid} className="space-y-6">
          {!isAdmin&&approved&&allowed.includes('individual')&&<PerformanceAlerts uid={user.uid} onOpen={()=>navigate('individual')}/>}
          <TodaySchedule key={'today-'+user?.uid} enabled={enabled} onOpen={()=>{setAttendanceDate('');navigate('schedule')}}/>
          {canProjects&&<WorkflowOverview projects={displayProjects} onNavigate={navigateRoot} allowed={allowed} loading={!projectsLoaded||projectsFailed} sample={isProjectsSamplePreview}/>} 
          <LabCalendar key={'calendar-'+user?.uid} userUid={user?.uid||''} isAdmin={isAdmin} enabled={enabled} memberName={isAdmin?'김현욱 (Hyun-Wook Kim)':access.data?.profile?.name||user?.displayName||''} onSelectDate={day=>{setAttendanceDate(day);navigate('schedule')}}/>
          {isAdmin&&canProjects&&projectsLoaded&&!isProjectsSamplePreview&&<ProjectOverview projects={displayProjects}/>}

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] items-start">{canProjects && <DashboardMeetings key={'meetings-'+user?.uid} projects={displayProjects} userUid={user?.uid||''} ready={projectsLoaded} sample={isProjectsSamplePreview} onOpen={openMeeting}/>}
          {canProjects && isAdmin && <LinkedPerformance projects={displayProjects} tab="performance" isAdmin={isAdmin} userUid={user?.uid||''} userEmail={user?.email||''} sample={isProjectsSamplePreview}/>}</div>
        </section>}
        {effectiveTab==='schedule' && <><button type="button" className="mb-3 text-sm underline" onClick={()=>navigate('dashboard')}>← 대시보드로 돌아가기</button><LabCalendar key={(user?.uid||'')+'-board-'+attendanceDate} userUid={user?.uid||''} isAdmin={isAdmin} enabled={enabled} memberName={isAdmin?'김현욱 (Hyun-Wook Kim)':access.data?.profile?.name||user?.displayName||''} boardOnly initialDate={attendanceDate}/></>}
        {effectiveTab==='attendance' && <Attendance key={'personal-'+user.uid} userUid={user.uid} isAdmin={false} enabled={enabled}/>}
        {isAdmin && effectiveTab==='groupNotice' && <GroupNotice key={user.uid} piEmail={user.email.toLowerCase()}/>}
        {isAdmin && effectiveTab==='teamAttendance' && <Attendance key={'team-'+user.uid} userUid={user.uid} isAdmin={isAdmin} enabled={enabled}/>}
        {effectiveTab==='individual' && <IndividualPerformance key={'individual-'+user?.uid} userUid={user?.uid||''} isAdmin={isAdmin} enabled={enabled} projects={canProjects&&projectsLoaded&&!projectsFailed?firestoreProjects:[]} projectNotice={!canProjects?'프로젝트 조회 권한이 필요합니다.':projectsFailed?'참여 내역을 불러오지 못했습니다.':!projectsLoaded?'참여 내역 조회 중…':''}/>}
        {isAdmin && effectiveTab==='performance' && <div>
          <OverallPerformance enabled={enabled} isAdmin={isAdmin} projects={canProjects&&projectsLoaded&&!projectsFailed?firestoreProjects:[]} projectNotice={!canProjects?'프로젝트 조회 권한이 필요합니다.':projectsFailed?'참여 내역을 불러오지 못했습니다.':!projectsLoaded?'참여 내역 조회 중…':''}/>
        </div>}
        {effectiveTab==='members' ? <ApprovedMembers isAdmin={isAdmin} user={user} ownRecord={access.data} enabled={enabled} onManage={()=>navigate('users')}/> : ['planning','projects','outputs'].includes(effectiveTab) ? (
          <section className="space-y-4">
          <WorkflowOverview projects={displayProjects} onNavigate={navigateRoot} current={effectiveTab} loading={!projectsLoaded||projectsFailed} sample={isProjectsSamplePreview}/>
          <ResearchProjects
            key={effectiveTab+'-'+navigationRevision}
            onStageChange={(stage,projectId)=>{setMeetingRoute({projectId});setActiveTab(stage);window.scrollTo(0,0)}}
            initialMeetingRoute={meetingRoute}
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
        ) : effectiveTab === 'archive' ? (
          <ResearchArchive
            items={displayArchive}
            isAdmin={isAdmin}
            isSamplePreview={isArchiveSamplePreview}
            onAddItem={(item) => runAdminAction(() => addResearchItem(item))}
            onDeleteItem={(id) =>
              runAdminAction(() => deleteResearchItem(id))
            }
          />

        ) : null}
        </div>
      </main>

      <footer className="border-t border-[#E4E7EC] bg-white py-4 text-center text-xs text-slate-500">
        식육과학가공기술연구실관리시스템 (Meat Science &amp; Processing Technology Lab. Management System)
      </footer>

    </div>
  )
}

function noticeBase64(value){
 const bytes=new TextEncoder().encode(value)
 return btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''))
}

function GroupNotice({piEmail}){
 const [researchers,setMembers]=useState([]),[chosen,choose]=useState([]),[directory,setDirectory]=useState('명단 조회 중…')
 const [event,enableEvent]=useState(false),[start,setStart]=useState(''),[end,setEnd]=useState(''),[place,setPlace]=useState('')
 useEffect(()=>onSnapshot(collection(db,'lab_users'),{includeMetadataChanges:true},snap=>{
  if(snap.metadata.fromCache||snap.metadata.hasPendingWrites){setMembers([]);setDirectory('명단 연결 중…');return}
  const list=snap.docs.map(d=>d.data()).filter(m=>m.status==='active'&&/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(m.email||''))
   .map(m=>({email:m.email.toLowerCase(),name:m.profile?.name||m.profile?.englishName||m.email}))
  const unique=[...new Map(list.map(m=>[m.email,m])).values()].sort((a,b)=>a.name.localeCompare(b.name,'ko'))
  setMembers(unique);choose(old=>old.filter(e=>e===piEmail||unique.some(m=>m.email===e)))
  setDirectory(unique.length?'':'이메일이 등록된 승인 연구원이 없습니다.')
 },()=>{setMembers([]);setDirectory('명단을 불러오지 못했습니다.')}),[piEmail])
 const members=[{name:'PI (본인)',email:piEmail},...researchers.filter(m=>m.email!==piEmail)]
 const recipients=members.filter(m=>chosen.includes(m.email)).map(m=>m.email)

 const [title,setTitle]=useState(''),[body,setBody]=useState(''),[level,setLevel]=useState('공지')
 const [status,setStatus]=useState(''),[busy,setBusy]=useState(false)
 const subject='[연구실 '+level+'] '+title.trim()
 const valid=!!start&&!!end&&end>start
 const stamp=t=>t.replace(/[-:]/g,'')+'00'
 const schedule=event&&valid?'\n\n일시 (한국 시간) '+start.replace('T',' ')+' ~ '+end.replace('T',' ')+(place.trim()?'\n장소 '+place.trim():''):''
 const message=subject+'\n\n'+body.trim()+schedule
 const ready=!!title.trim()&&!!body.trim()&&!busy&&(!event||valid)
 const calendar=(guests)=>'https://calendar.google.com/calendar/render?'+new URLSearchParams({
  action:'TEMPLATE',text:subject,dates:stamp(start)+'/'+stamp(end),ctz:'Asia/Seoul',location:place.trim(),details:body.trim(),
  ...(guests&&recipients.length?{add:recipients.join(',')}:{})
 })
 const mailBody=body.trim()+schedule+(event&&valid?'\n\n내 Google 캘린더에 추가\n'+calendar(false):'')
 const gmail='https://mail.google.com/mail/?'+new URLSearchParams({view:'cm',fs:'1',bcc:recipients.join(','),su:subject,body:mailBody})
 async function sendMail(){
  const user=auth.currentUser
  if(!ready||!recipients.length||!user?.emailVerified||!isAdminEmail(user.email))return
  if(!window.confirm(subject+'\n\n'+recipients.join('\n')+'\n\n위 '+recipients.length+'명에게 숨은참조로 발송할까요?'))return
  setBusy(true);setStatus('Google 발송 권한 확인 중…')
  let sending=false
  try{
   const provider=new GoogleAuthProvider()
   provider.addScope('https://www.googleapis.com/auth/gmail.send')
   provider.setCustomParameters({login_hint:user.email})
   const result=await reauthenticateWithPopup(user,provider)
   const token=GoogleAuthProvider.credentialFromResult(result)?.accessToken
   if(!token||auth.currentUser?.uid!==user.uid)throw Error()
   const mime=['Bcc: '+recipients.join(',\r\n '),'Subject: =?UTF-8?B?'+noticeBase64(subject)+'?=','MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',noticeBase64(mailBody).match(/.{1,76}/g).join('\r\n')].join('\r\n')
   const raw=noticeBase64(mime).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
   sending=true;setStatus('메일 발송 중…')
   const res=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({raw})})
   setStatus(res.ok?recipients.length+'명에게 발송했습니다.':res.status>=500?'전송 결과를 확인할 수 없습니다. Gmail 보낸편지함을 먼저 확인하세요.':'발송 실패. Gmail API 및 권한을 확인하거나 Gmail 작성창을 이용하세요.')
  }catch{
   setStatus(sending?'전송 결과가 불확실합니다. 재발송 전 보낸편지함을 확인하세요.':'Google 인증을 완료하지 못했습니다. Gmail 작성창을 이용할 수 있습니다.')
  }finally{setBusy(false)}
 }
 const canShare=typeof navigator.share==='function'
 async function deliver(copy){
  if(!ready)return
  setStatus('');setBusy(true)
  try{
   if(copy){
    await navigator.clipboard.writeText(message)
    setStatus('복사했습니다. 카카오톡 연구실 단톡방에 붙여넣고 전송하세요.')
   }else{
    await navigator.share({text:message})
    setStatus('전송 여부는 카카오톡 대화방에서 확인하세요.')
   }
  }catch(err){
   setStatus(copy?'미리보기에서 공지 전문을 선택해 복사하세요.':err.name==='AbortError'?'공유를 취소했습니다.':'공유 메뉴를 열지 못했습니다. 공지 복사를 이용하세요.')
  }finally{setBusy(false)}
 }
 const field='mt-1 block w-full rounded-lg border border-slate-300 bg-white p-3'
 return <section className="workspace-card space-y-5 rounded-xl border bg-white p-5">
  <h1 className="text-xl font-bold text-[#72582D]">연구실 공지 · 단톡방 및 이메일</h1>
  <div className="grid gap-5 lg:grid-cols-2">
   <fieldset disabled={busy} onChange={()=>setStatus('')} className="min-w-0 space-y-4 text-sm">
    <label className="block">구분<select className={field} value={level} onChange={e=>setLevel(e.target.value)}>{['공지','중요','긴급'].map(v=><option key={v}>{v}</option>)}</select></label>
    <label className="block">제목<input className={field} value={title} onChange={e=>setTitle(e.target.value)} maxLength={80} placeholder="예) 주간 미팅 시간 변경"/></label>
    <label className="block">내용<textarea rows={7} className={field} value={body} onChange={e=>setBody(e.target.value)} maxLength={3000} placeholder="전달할 내용을 입력하세요."/></label>
    <label className="flex gap-2"><input type="checkbox" checked={event} onChange={e=>enableEvent(e.target.checked)}/>회의·행사 일정 포함</label>
    {event&&<div className="space-y-3 rounded-xl bg-slate-50 p-3">
     <label className="block">시작 (한국 시간)<input type="datetime-local" className={field} value={start} onChange={e=>setStart(e.target.value)}/></label>
     <label className="block">종료 (한국 시간)<input type="datetime-local" className={field} value={end} onChange={e=>setEnd(e.target.value)}/></label>
     <label className="block">장소 또는 회의 링크<input className={field} value={place} onChange={e=>setPlace(e.target.value)}/></label>
     {!valid&&<p className="text-amber-800">시작과 종료 시각을 순서대로 입력하세요.</p>}
    </div>}
   </fieldset>
   <div className="min-w-0 space-y-4 text-sm">
    <h2 className="font-semibold">메시지 미리보기</h2>
    <div className="rounded-xl bg-[#B2C7D9] p-4"><p className="ml-auto w-fit max-w-full select-all whitespace-pre-wrap break-words rounded-xl rounded-tr-none bg-[#FEE500] p-3 leading-relaxed text-slate-900">{title.trim()||body.trim()?message:'공지 제목과 내용을 입력하면 여기에 표시됩니다.'}</p></div>
    <div className="flex flex-wrap gap-2">
     {canShare&&<button type="button" disabled={!ready} className="rounded-lg bg-[#FEE500] px-4 py-2 font-semibold text-slate-900 disabled:opacity-50" onClick={()=>deliver(false)}>공유 메뉴 열기</button>}
     <button type="button" disabled={!ready} className="rounded-lg border border-[#8B6F3D] px-4 py-2 text-[#72582D] disabled:opacity-50" onClick={()=>deliver(true)}>공지 복사</button>
    </div>
    <p className="text-slate-600">{canShare?'공유 메뉴에서 카카오톡과 연구실 단톡방을 선택해 전송하세요. 카카오톡이 보이지 않으면 공지를 복사해 붙여넣으세요.':'공지를 복사한 뒤 카카오톡 연구실 단톡방에 붙여넣고 전송하세요.'} 작성 내용은 화면을 벗어나면 저장되지 않습니다.</p>
    <fieldset disabled={busy} className="space-y-3 border-t pt-4" onChange={()=>setStatus('')}>
     <legend className="font-semibold">이메일 수신자 · {recipients.length}/{members.length}명</legend>
     <label className="flex gap-2"><input type="checkbox" disabled={!members.length} checked={members.length>0&&members.length===recipients.length} onChange={e=>choose(e.target.checked?members.map(m=>m.email):[])}/>전체 선택</label>
     {directory&&<p>{directory}</p>}
     <div className="max-h-52 divide-y overflow-y-auto">{members.map(m=><label key={m.email} className="flex items-center gap-2 py-2"><input type="checkbox" checked={recipients.includes(m.email)} onChange={e=>choose(e.target.checked?[...recipients,m.email]:recipients.filter(v=>v!==m.email))}/><span className="break-all">{m.name} · {m.email}</span></label>)}</div>
     <div className="flex flex-wrap gap-2">
      <button type="button" className="rounded-lg bg-[#72582D] px-3 py-2 text-white disabled:opacity-50" disabled={!ready||!recipients.length} onClick={sendMail}>이메일 발송 (숨은참조)</button>
      <button type="button" className="rounded-lg border px-3 py-2 disabled:opacity-50" disabled={!ready||!recipients.length} onClick={()=>window.open(gmail,'_blank','noopener,noreferrer')}>Gmail 작성창 열기</button>
     </div>
     {event&&<>
      <p>메일에는 개인 일정 저장 링크가 포함됩니다. 아래 버튼은 별도 초대용입니다. 참석자에게 다른 참석자의 주소가 보일 수 있습니다.</p>
      <button type="button" disabled={!ready} className="rounded-lg border border-blue-300 px-3 py-2 text-blue-800 disabled:opacity-50" onClick={()=>window.open(calendar(true),'_blank','noopener,noreferrer')}>Google 캘린더에 추가 · 참석자 {recipients.length}명</button>
      <p>Google 캘린더에서 참석자를 확인하고 저장하세요.</p>
     </>}
    </fieldset>
    <p role="status" className="font-semibold">{status}</p>
   </div>
  </div>
 </section>
}

function ApprovalCenter({enabled,projects,uid}){
 const [month,select]=useState(()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}).slice(0,7))
 const [members,setMembers]=useState(null),[queues,setQueues]=useState({}),[opened,open]=useState(null)
 const [error,fail]=useState(''),[reset,prepare]=useState(null),[busy,working]=useState(false)
 const period=month.slice(0,4)+'-H'+(Number(month.slice(-2))<=6?1:2)
 useEffect(()=>onSnapshot(collection(db,'lab_users'),{includeMetadataChanges:true},s=>{
  if(!s.metadata.fromCache&&!s.metadata.hasPendingWrites)setMembers(s.docs.map(d=>({...d.data(),id:d.id})))
 },()=>fail('명단 조회 실패')),[])
 const ids=JSON.stringify((members||[]).filter(m=>m.status==='active').map(m=>m.id).sort())
 useEffect(()=>{
  setQueues({})
  let live=true
  const stops=JSON.parse(ids).flatMap(id=>[
   ['work',collection(db,'lab_attendance',id,'months',month,'requests')],
   ['goal',collection(db,'lab_performance',id,'periods',period,'goals')]
  ].map(([type,ref])=>{
   const put=rows=>{if(live)setQueues(prev=>({...prev,[type+id]:rows}))}
   return onSnapshot(ref,{includeMetadataChanges:true},s=>{
    if(s.metadata.fromCache||s.metadata.hasPendingWrites)return
    put(s.docs.map(d=>({...d.data(),key:d.id,uid:id,type})).filter(x=>type==='work'?x.status==='pending':
     !['project','service'].includes(x.category)&&(x.status==='submitted'||(['planned','revision'].includes(x.status)&&!(x.piEditCount>0&&x.piEditReason==='PI 목표 승인')))))
   },()=>put(null))
  }))
  return ()=>{live=false;stops.forEach(stop=>stop())}
 },[ids,month,period])
 const people=members||[],list=Object.values(queues).flatMap(a=>a||[])
 const groups=[['signup','가입',people.filter(m=>m.status==='pending').map(m=>({uid:m.id,key:m.id,type:'signup'}))],
  ['leave','휴가·외출·출장',list.filter(x=>x.kind==='leave')],['correction','근무 정정',list.filter(x=>x.kind==='correction')],
  ['goal','성과 목표',list.filter(x=>x.type==='goal'&&x.status!=='submitted')],['result','실적',list.filter(x=>x.type==='goal'&&x.status==='submitted')]]
 const button='rounded-lg border px-3 py-2 text-sm'
 const legacy=projects.filter(p=>p.projectSchema!==2)
 async function purge(){
  working(true);fail('')
  try{
   if(!reset?.length||reset.length!==legacy.length||reset.some(p=>!legacy.some(x=>x.id===p.id&&JSON.stringify(x)===JSON.stringify(p))))throw Error('목록 변경으로 중단했습니다. 다시 확인하세요.')
   for(const p of reset)await deleteProject(p.id,p)
   fail('선택한 프로젝트 삭제 완료')
  }catch(e){fail('삭제 중단 · 남은 목록을 확인하세요. '+e.message)}finally{prepare(null);working(false)}
 }
 if(opened)return <section className="space-y-3"><button className={button} onClick={()=>open(null)}>← 통합 승인관리</button>
  {opened.type==='signup'?<UserManagement enabled={enabled} pendingOnly/>:opened.type==='work'?<Attendance enabled={enabled} userUid={uid} isAdmin initialUid={opened.uid} initialDate={opened.date}/>:<IndividualPerformance enabled={enabled} userUid={uid} isAdmin initialUid={opened.uid} initialMonth={month} projects={projects}/>}
 </section>
 const loading=!members||Object.keys(queues).length<JSON.parse(ids).length*2
 return <section className="space-y-4">
  <h1 className="text-2xl font-bold">통합 승인관리</h1>
  <label>근무 기준 월 <input className={button} type="month" value={month} onChange={e=>{if(/^20\d\d-\d\d$/.test(e.target.value))select(e.target.value)}}/> · 성과 {period} · 가입 전체</label>
  {error&&<p role="alert">{error}</p>}
  {Object.values(queues).includes(null)?<p role="alert">일부 신청 조회 실패 · 목록이 불완전합니다.</p>:loading?<p>신청 조회 중…</p>:null}
  <div className="grid gap-3 md:grid-cols-2">{groups.map(([key,title,rows])=><section key={key} className="workspace-card rounded-xl border bg-white p-4"><h2 className="font-semibold">{title} · {loading?'…':rows.length+'건'}</h2>
   {rows.map(x=>{const m=people.find(m=>m.id===x.uid);return <button key={x.uid+x.key} onClick={()=>open(x)} className="mt-2 block w-full break-words rounded-lg border p-3 text-left text-sm hover:bg-slate-50">{m?.profile?.name||m?.email} · {x.date||x.title?.split('\n')[0]||'가입 신청'} · 검토 ›</button>})}
  </section>)}</div>
  {legacy.length>0&&<details className="rounded-xl border bg-white p-4"><summary>PI 전용 · 기존 프로젝트 정리</summary>
  <p className="my-3">업데이트 전 등록된 과제와 연구계획서 첨부파일, 세부 과제, 연결된 회의·실험 기록 및 해당 공개 실험 일정을 영구 삭제합니다. 외부 Drive 원본과 독립된 개인 성과는 유지합니다.</p>
  {!reset?<button className={button} onClick={()=>prepare([...legacy])}>삭제 대상 확인</button>:<>
   <ul>{reset.map(p=><li key={p.id}>{p.title} · 세부 {(p.subprojects||[]).length}건</li>)}</ul>
   <button disabled={busy} className="mt-3 rounded-lg bg-red-700 p-3 text-white" onClick={purge}>{busy?'삭제 중…':reset.length+'개 프로젝트 최종 삭제 승인'}</button>
   <button className={button} disabled={busy} onClick={()=>prepare(null)}>취소</button></>}
  </details>}
 </section>
}