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
import { WorkflowOverview } from './components/ResearchWorkflow'
import LabManagement from './components/LabManagement'
import ResearchProjects from './components/ResearchProjects'
import ResearchArchive from './components/ResearchArchive'
import ContentIdeas from './components/ContentIdeas'
import ImageStudio from './components/ImageStudio'
import GeminiKeyModal from './components/GeminiKeyModal'
import { auth, googleProvider, db } from './firebase'
import { doc, onSnapshot } from 'firebase/firestore'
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

  // 인증 상태 및 관리자 권한 분기
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [loggingIn, setLoggingIn] = useState(false)
  const isAdmin = Boolean(user?.emailVerified && isAdminEmail(user?.email))
  const [directoryConfig,setDirectoryConfig]=useState({uid:null,enabled:false})
  useEffect(()=>{if(!user?.emailVerified)return;const uid=user.uid;return onSnapshot(doc(db,'lab_config','access'),{includeMetadataChanges:true},snap=>setDirectoryConfig({uid,enabled:!snap.metadata.fromCache&&snap.data()?.version===1}),()=>setDirectoryConfig({uid,enabled:false}))},[isAdmin,user?.uid,user?.emailVerified])
  const [planConfig,setPlanConfig]=useState({uid:null,enabled:false})
  useEffect(()=>{if(!isAdmin||!user)return;const uid=user.uid;return onSnapshot(doc(db,'lab_config','researchPlans'),{includeMetadataChanges:true},snap=>setPlanConfig({uid,enabled:!snap.metadata.fromCache&&snap.data()?.version===1}),()=>setPlanConfig({uid,enabled:false}))},[isAdmin,user?.uid])
  const planEnabled=Boolean(isAdmin&&planConfig.uid===user?.uid&&planConfig.enabled)
  const [plAccess,setPlAccess]=useState({uid:null,approved:false})
  useEffect(()=>{if(!user?.uid||!user.emailVerified||isAdmin)return;const uid=user.uid;return onSnapshot(doc(db,'lab_users',uid),{includeMetadataChanges:true},snap=>{const a=snap.data();setPlAccess({uid,approved:!snap.metadata.fromCache&&a?.status==='active'&&a.role==='PL'&&a.permissions?.projects===true,member:!snap.metadata.fromCache&&a?.status==='active'&&['PL','PM'].includes(a.role)&&a.permissions?.projects===true})},()=>setPlAccess({uid,approved:false}))},[user?.uid,user?.emailVerified,isAdmin])
  const approvedPL=Boolean(user?.emailVerified&&plAccess.uid===user.uid&&plAccess.approved)
  const directoryEnabled=Boolean(isAdmin&&directoryConfig.uid===user?.uid&&directoryConfig.enabled)

  // Firestore 데이터 상태
  const [firestoreProjects, setFirestoreProjects] = useState([])
  const [firestoreArchive, setFirestoreArchive] = useState([])
  const [firestoreIdeas, setFirestoreIdeas] = useState([])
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
    const unsubProjects = subscribeProjects(
      (list) => {
        setFirestoreProjects(list)
        setProjectsLoaded(true)
      },
      (msg) => {
        setErrorBanner(msg)
        setProjectsLoaded(true)
      },
    )

    const unsubArchive = subscribeResearchArchive(
      (list) => {
        setFirestoreArchive(list)
        setArchiveLoaded(true)
      },
      (msg) => {
        setErrorBanner(msg)
        setArchiveLoaded(true)
      },
    )

    const unsubIdeas = subscribeContentIdeas(
      (list) => {
        setFirestoreIdeas(list)
        setIdeasLoaded(true)
      },
      (msg) => {
        setErrorBanner(msg)
        setIdeasLoaded(true)
      },
    )

    return () => {
      unsubProjects()
      unsubArchive()
      unsubIdeas()
    }
  }, [])

  // Firestore가 아직 비어 있을 때는 샘플 데이터를 미리보기로 표시
  const isProjectsSamplePreview = projectsLoaded && firestoreProjects.length === 0
  const isArchiveSamplePreview =
    archiveLoaded &&
    ideasLoaded &&
    firestoreArchive.length === 0 &&
    firestoreIdeas.length === 0

  const displayProjects = isProjectsSamplePreview
    ? initialProjects
    : firestoreProjects
  const displayArchive = isArchiveSamplePreview
    ? initialResearchArchive
    : firestoreArchive
  const displayIdeas = isArchiveSamplePreview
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
    <div className="min-h-screen flex flex-col lg:pl-60 bg-[#FAF9F6] text-slate-900">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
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

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 space-y-5">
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
        {showSampleBanner && ['planning','projects','outputs','archive','ideas'].includes(activeTab) && (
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

        {activeTab==='dashboard' && <WorkflowOverview projects={displayProjects} onNavigate={setActiveTab} />}
        <div hidden={!['dashboard','members','individual','performance'].includes(activeTab)}>
          <LabManagement tab={activeTab} projects={displayProjects} sample={isProjectsSamplePreview} onTabChange={setActiveTab} isAdmin={isAdmin} userUid={user?.uid||''} userEmail={user?.email||''} linkedEnabled={directoryEnabled} />
        </div>
        {['dashboard','members','individual','performance'].includes(activeTab) ? null : ['planning','projects','outputs'].includes(activeTab) ? (
          <ResearchProjects
            key={activeTab}
            workflowStage={activeTab}
            directoryEnabled={directoryEnabled}
            approvedMember={Boolean(user?.emailVerified&&plAccess.uid===user.uid&&plAccess.member&&directoryConfig.uid===user.uid&&directoryConfig.enabled)}
            approvedPL={approvedPL&&directoryConfig.uid===user?.uid&&directoryConfig.enabled}
            userUid={user?.uid||''}
            planEnabled={planEnabled}
            projects={displayProjects}
            userEmail={user?.email}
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
        ) : activeTab === 'archive' ? (
          <ResearchArchive
            items={displayArchive}
            isAdmin={isAdmin}
            isSamplePreview={isArchiveSamplePreview}
            onAddItem={(item) => runAdminAction(() => addResearchItem(item))}
            onDeleteItem={(id) =>
              runAdminAction(() => deleteResearchItem(id))
            }
          />
        ) : activeTab === 'ideas' ? (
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
        ) : (
          <ImageStudio />
        )}
      </main>

      <footer className="border-t border-[#E7D9B9] bg-white py-4 text-center text-xs text-slate-500">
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

