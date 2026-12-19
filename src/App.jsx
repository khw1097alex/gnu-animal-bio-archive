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
import ContentIdeas from './components/ContentIdeas'
import ImageStudio from './components/ImageStudio'
import GeminiKeyModal from './components/GeminiKeyModal'
import { auth, googleProvider, db } from './firebase'
import { doc, onSnapshot } from 'firebase/firestore'
import { useAccess, Onboarding, UserManagement, ApprovedMembers, FEATURES, SignupWorkflow, SignupStatus } from './components/UserAccess'
import { isAdminEmail } from './config/admin'
import { getStoredGeminiApiKey } from './services/geminiService'
import {
  initialResearchArchive,
  initialContentIdeas,
  initialProjects,
} from './data/sampleData'
import {
  subscribeResearchArchive,
  subscribeContentIdeas,
  subscribeProjects,
  addResearchItem,
  deleteResearchItem,
  addContentIdea,
  updateContentIdea,
  deleteContentIdea,
  addProject,
  updateProject,
  createExperimentalSubproject,
  deleteProject,
  seedSampleDataToFirestore,
  seedProjectsToFirestore,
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
  if(isAdmin) allowed.push('users','teamAttendance')
  if(allowed.includes('dashboard')) allowed.push('schedule')
  const effectiveTab=allowed.includes(activeTab)?activeTab:allowed[0]||''
  const canProjects=allowed.includes('projects'),canArchive=allowed.includes('archive'),canIdeas=allowed.includes('ideas')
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
  const [firestoreProjects, setFirestoreProjects] = useState([])
  const [firestoreArchive, setFirestoreArchive] = useState([])
  const [firestoreIdeas, setFirestoreIdeas] = useState([])
  const [projectsFailed,setProjectsFailed]=useState(false)
  const [projectsLoaded, setProjectsLoaded] = useState(false)
  const [archiveLoaded, setArchiveLoaded] = useState(false)
  const [ideasLoaded, setIdeasLoaded] = useState(false)
  const [seeding, setSeeding] = useState(false)
  const [errorBanner, setErrorBanner] = useState('')
  const [isKeyModalOpen, setIsKeyModalOpen] = useState(false)
  const [hasGeminiKey, setHasGeminiKey] = useState(() =>
    Boolean(getStoredGeminiApiKey()),
  )

  // 1. Firebase 로그인 상태 감시 및 리다이렉트 로그인 결과 처리
  useEffect(() => {
    getRedirectResult(auth).catch((error) => {
      setErrorBanner(translateFirebaseError(error))
    })

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser)
      setAuthLoading(false)
    })
    return () => unsubscribe()
  }, [])

  // 2. Firestore 실시간 구독 (방문자도 공개 읽기 가능)
  useEffect(() => {
    setFirestoreProjects([]);setFirestoreArchive([]);setFirestoreIdeas([]);setProjectsFailed(false);setProjectsLoaded(false);setArchiveLoaded(false);setIdeasLoaded(false)
    const unsubProjects = canProjects ? subscribeProjects(
      (list) => {
        setProjectsFailed(false)
        setFirestoreProjects(list)
        setProjectsLoaded(true)
      },
      (msg) => {
        setProjectsFailed(true)
        setErrorBanner(msg)
        setProjectsLoaded(true)
      },
    ) : ()=>{}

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

    const unsubIdeas = canIdeas ? subscribeContentIdeas(
      (list) => {
        setFirestoreIdeas(list)
        setIdeasLoaded(true)
      },
      (msg) => {
        setErrorBanner(msg)
        setIdeasLoaded(true)
      },
    ) : ()=>{}

    return () => {
      unsubProjects()
      unsubArchive()
      unsubIdeas()
    }
  }, [user?.uid,canProjects,canArchive,canIdeas])

  // Firestore가 아직 비어 있을 때는 샘플 데이터를 미리보기로 표시
  const isProjectsSamplePreview = projectsLoaded && firestoreProjects.length === 0
  const isArchiveSamplePreview =
    archiveLoaded &&
    ideasLoaded &&
    firestoreArchive.length === 0 &&
    firestoreIdeas.length === 0

  const displayProjects = !canProjects ? [] : isProjectsSamplePreview
    ? initialProjects
    : firestoreProjects
  const displayArchive = !canArchive ? [] : isArchiveSamplePreview
    ? initialResearchArchive
    : firestoreArchive
  const displayIdeas = !canIdeas ? [] : isArchiveSamplePreview
    ? initialContentIdeas
    : firestoreIdeas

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

  const handleSeedSamples = async () => {
    setSeeding(true)
    try {
      await runAdminAction(async () => {
        if (isArchiveSamplePreview) await seedSampleDataToFirestore()
        if (isProjectsSamplePreview) await seedProjectsToFirestore()
      })
    } catch {
      // runAdminAction에서 오류 배너 표시
    } finally {
      setSeeding(false)
    }
  }

  const showSampleBanner = isProjectsSamplePreview || isArchiveSamplePreview

  return (
    <div className="min-h-screen flex flex-col lg:pl-64 bg-[#EEF1F5] text-slate-900">
      <Header
        activeTab={effectiveTab}
        onTabChange={navigateRoot}
        menuProjects={canProjects&&projectsLoaded&&!projectsFailed&&!isProjectsSamplePreview?displayProjects:[]}
        projectHint={projectsFailed?'목록 조회 실패':!projectsLoaded?'조회 중…':isProjectsSamplePreview?'등록된 과제 없음':''}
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
        ideasCount={displayIdeas.length}
        user={user}
        isAdmin={isAdmin}
        authLoading={authLoading}
        loggingIn={loggingIn}
        hasGeminiKey={hasGeminiKey}
        onOpenKeyModal={() => setIsKeyModalOpen(true)}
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

        {/* Firestore가 비어 있을 때의 안내 및 관리자용 샘플 업로드 버튼 */}
        {showSampleBanner && ['planning','projects','outputs','archive','ideas'].includes(effectiveTab) && (
          <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3.5 text-sm text-emerald-900 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Database className="h-5 w-5 shrink-0 text-emerald-700 mt-0.5" />
              <div>
                <p className="font-semibold">
                  현재 기본 샘플 데이터를 미리보기로 표시하고 있습니다. (Sample data preview.)
                </p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  관리자 Google 계정으로 로그인하면 샘플을 Firestore에 한 번에 저장하거나 새 과제를 직접 등록할 수 있습니다. (Administrators can sign in to save sample data or register new projects.)
                </p>
              </div>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={handleSeedSamples}
                disabled={seeding}
                className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 shrink-0 cursor-pointer"
              >
                {seeding
                  ? 'Firestore에 저장 중 (Saving)...'
                  : '샘플 데이터 Firestore에 초기 저장 (Import sample data)'}
              </button>
            )}
          </div>
        )}

        {authLoading ? <p>인증 확인 중 (Checking authentication)...</p> : !user ? <><SignupWorkflow step={1}/><div className="workspace-card rounded-xl border border-[#E4E7EC] bg-white p-6"><p className="mb-3">신규 및 기존 연구실원은 Google 계정으로 로그인하세요. (New and returning members: sign in with your Google account.)</p><button type="button" onClick={handleLogin} disabled={loggingIn} className="workspace-button rounded-lg bg-[#8B6F3D] px-5 py-3 text-white disabled:opacity-50">{loggingIn?'로그인 중 (Signing in)...':'Google 로그인 (Sign in with Google)'}</button></div></> : !enabled && !isAdmin ? <div className="rounded-xl bg-white p-6">접근 승인 시스템 준비 중 (Access system not activated). 관리자에게 문의하세요 (Contact administrator).</div> : !isAdmin && !access.loaded ? <p>권한 확인 중 (Checking access)...</p> : !isAdmin && access.error ? <p>권한 확인 실패 (Access verification failed).</p> : !isAdmin && !user.emailVerified ? <p>Google 이메일 인증이 필요합니다. (Verified email required.)</p> : !isAdmin && !access.data ? <Onboarding key={user.uid} user={user}/> : !isAdmin && !approved ? <SignupStatus status={access.data.status}/> : null}
        {isAdmin && !enabled && <p className="rounded-lg bg-amber-50 p-3">권한관리 활성화 전: Firebase 보안 규칙 배포 및 설정 필요 (Deploy security rules and activate access configuration).</p>}
        {(isAdmin||approved)&&REPORT_TITLES[effectiveTab]&&<ReportExport key={'export-'+effectiveTab+'-'+user?.uid+'-'+navigationRevision} title={REPORT_TITLES[effectiveTab]} disabled={['planning','projects','outputs'].includes(effectiveTab)&&(!projectsLoaded||isProjectsSamplePreview)||['archive','ideas'].includes(effectiveTab)&&isArchiveSamplePreview} scope="현재 페이지 및 조회 조건 기준 (Current page and filters)"/>}
        <div id="report-page-content" key={effectiveTab+'-'+user?.uid+'-'+navigationRevision} className="space-y-6">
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
              runAdminAction(() => updateProject(id, fields))
            }
            onDeleteProject={(id) =>
              runAdminAction(() => deleteProject(id))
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
        ) : effectiveTab === 'ideas' ? (
          <ContentIdeas
            ideas={displayIdeas}
            archiveItems={displayArchive}
            isAdmin={isAdmin}
            isSamplePreview={isArchiveSamplePreview}
            hasGeminiKey={hasGeminiKey}
            onOpenKeyModal={() => setIsKeyModalOpen(true)}
            onAddIdea={(idea) => runAdminAction(() => addContentIdea(idea))}
            onUpdateIdea={(id, fields) =>
              runAdminAction(() => updateContentIdea(id, fields))
            }
            onDeleteIdea={(id) => runAdminAction(() => deleteContentIdea(id))}
          />
        ) : effectiveTab === 'image' ? (
          <ImageStudio />
        ) : null}
        </div>
      </main>

      <footer className="border-t border-[#E4E7EC] bg-white py-4 text-center text-xs text-slate-500">
        식육과학가공기술연구실관리시스템 (Meat Science &amp; Processing Technology Lab. Management System)
      </footer>

      {isAdmin && (
        <GeminiKeyModal
          isOpen={isKeyModalOpen}
          onClose={() => setIsKeyModalOpen(false)}
          onKeyChanged={(exists) => setHasGeminiKey(exists)}
        />
      )}
    </div>
  )
}

