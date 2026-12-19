import {ProjectVisual} from './WorkspaceVisuals'
import { useMemo, useState } from 'react'
import { AnnualAchievementChart, AnnualPerformance, Subprojects } from './ProjectPerformance'
import ResearchPlanField,{uploadPlan,discardPlan} from './ResearchPlanField'
import { ProjectInfoFields, ProjectInfoPanel, initialProjectInfo, validateProjectInfo, PARTICIPATION_TYPES } from './ProjectInfo'
import ReportExport from './ReportExport'
import {annualOutputSummary,OUTPUT_TYPES,OUTPUT_STATUS} from '../services/performanceModel'
import TeamPicker, {useTeamDirectory, resolveTeam, personId} from './TeamPicker'
import { WORKFLOW, stageOf, WorkflowRecords } from './ResearchWorkflow'
import {
  FolderTree,
  FlaskConical,
  Target,
  Pencil,
  Plus,
  Users,
  BookMarked,
  ClipboardCheck,
  Award,
  Mail,
  Copy,
  Check,
  Trash2,
  ExternalLink,
  Lock,
  ArrowLeft,
  X,
  AlertCircle,
  CheckSquare,
  Square,
  HardDrive,
  Download,
  UploadCloud,
} from 'lucide-react'
import {
  ADMIN_EMAILS,
  getProjectRole,
  canManageChecklist,
} from '../config/admin'
import {
  ACHIEVEMENT_TYPES,
  YEAR_OPTIONS,
} from '../data/sampleData'
import {
  GOOGLE_DRIVE_CLIENT_ID,
  extractDriveFolderId,
  buildLiteratureRagMarkdown,
  buildProjectAllLiteratureMarkdown,
  downloadMarkdownFile,
  uploadMarkdownToGoogleDrive,
} from '../services/driveService'

const phaseLabel=p=>p.participationType==='independent'?'연차 해당없음 (Not applicable)':Number.isInteger(p.projectYear)&&p.projectYear>0?`${p.projectYear}차년도 (Year ${p.projectYear})`:'연차 미지정 (Unspecified)'
const ROLE_LABEL = {
  PI: { text: '연구책임자 (PI)', style: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  PL: { text: 'Project Leader (PL)', style: 'bg-sky-100 text-sky-800 border-sky-200' },
  MEMBER: { text: 'Project Member', style: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  VISITOR: { text: '열람 전용', style: 'bg-slate-100 text-slate-600 border-slate-200' },
}

const ACHIEVEMENT_BADGE = {
  기술이전: 'bg-[#F3EBDD] text-[#8B6F3D] border-[#E4E7EC]',
  특허: 'bg-purple-50 text-purple-800 border-purple-200',
  학술대회발표: 'bg-sky-50 text-sky-800 border-sky-200',
  논문: 'bg-emerald-50 text-emerald-800 border-emerald-200',
}

const RAG_STATUS_OPTIONS = ['미업로드', 'Drive 저장됨', 'RAG 인덱싱 완료']

const RAG_STATUS_BADGE = {
  미업로드: 'bg-slate-100 text-slate-600 border-slate-200',
  'Drive 저장됨': 'bg-sky-50 text-sky-800 border-sky-200',
  'RAG 인덱싱 완료': 'bg-emerald-50 text-emerald-800 border-emerald-200',
}

// 핵심 프로젝트 참여자(연구책임자 + PL + Project Member) 전체 이메일 목록 추출
function getRecipientEmails(project) {
  const set = new Set()
  ADMIN_EMAILS.forEach((e) => e && set.add(e.trim()))
  if (project?.pl?.email) set.add(project.pl.email.trim())
  ;(project?.members || []).forEach((m) => {
    if (m?.email) set.add(m.email.trim())
  })
  return Array.from(set).filter(Boolean)
}

// 메일 앱(mailto)으로 알림 발송 링크 생성
function buildMailtoHref(project, updateSummary) {
  const recipients = getRecipientEmails(project).join(',')
  const subject = `[연구실 알림] ${project.title} (${project.year} · ${phaseLabel(project)}) 업데이트`
  const body = [
    `경상국립대학교 동물생명융합학부 연구 프로젝트 업데이트 안내입니다.`,
    ``,
    `- 분류 체계: ${project.year} > ${project.title} > ${phaseLabel(project)}`,
    `- 과제명: ${project.title}`,
    `- Project Leader(PL): ${project.pl?.name || '-'} (${project.pl?.email || '-'})`,
    `- 업데이트 내용: ${updateSummary}`,
    ``,
    `웹사이트에서 상세 내용과 체크리스트를 확인해 주세요.`,
  ].join('\n')

  return `mailto:${encodeURIComponent(recipients)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

function isValidUrl(url) {
  if (!url || typeof url !== 'string') return false
  try {
    const u = new URL(url.trim())
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

// 연구 분류 체계(대분류-중분류-소분류+연도) 및 프로젝트 상세 관리 컴포넌트
export default function ResearchProjects({
  projects,
  workflowStage='projects',
  initialMeetingRoute=null,
  onStageChange,
  directoryEnabled=false,
  approvedPL=false,
  approvedMember=false,
  userUid='',
  onCreateSubproject,
  planEnabled=false,
  userEmail,
  isAdmin,
  isSamplePreview,
  onAddProject,
  onUpdateProject,
  onDeleteProject,
}) {
  // 3단 분류 필터 상태
  const directory=useTeamDirectory(isAdmin && directoryEnabled)
  const stageConfig=WORKFLOW.find(x=>x[0]===workflowStage)||WORKFLOW[1]
  const stageProjects=useMemo(()=>projects.filter(p=>stageOf(p)===workflowStage),[projects,workflowStage])
  const [selectedMajor, setSelectedMajor] = useState('전체')
  const [selectedMiddle, setSelectedMiddle] = useState('전체')
  const [selectedMinor, setSelectedMinor] = useState('전체')

  // 선택된 프로젝트 상세 보기 ID 및 내부 탭
  const [quickSub,setQuickSub]=useState('')
  const [expandedCard,expandCard]=useState('')
  const [selectedProjectId, setSelectedProjectId] = useState(initialMeetingRoute?.projectId||null)
  const entryTab=workflowStage==='projects'?'subprojects':'workflow'
  const [detailTab, setDetailTab] = useState(initialMeetingRoute?.subId?'subprojects':entryTab)

  // 새 핵심 프로젝트 생성 폼 (연구책임자 전용)
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [newProjectYear, setNewProjectYear] = useState('1')
  const [newYear, setNewYear] = useState(new Date().getFullYear())
  const [newTitle, setNewTitle] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [newPlan,setNewPlan]=useState(null)
  const [newInfo,setNewInfo]=useState(()=>initialProjectInfo())
  const [newLeader,setNewLeader]=useState('')
  const [newMembers,setNewMembers]=useState([])
  const [createError, setCreateError] = useState('')
  const [saving, setSaving] = useState(false)

  // 대분류(고정 5종) -> 중분류 -> 소분류(연도) 목록 동적 추출
  const majorOptions = useMemo(() => ['전체',...Array.from(new Set(stageProjects.map(p=>String(p.year||'미지정')))).sort((a,b)=>b.localeCompare(a,undefined,{numeric:true}))], [stageProjects])
  const middleOptions = useMemo(() => ['전체',...Array.from(new Set(stageProjects.filter(p=>selectedMajor==='전체'||String(p.year||'미지정')===selectedMajor).map(p=>p.title).filter(Boolean))).sort()], [stageProjects,selectedMajor])
  const minorOptions = useMemo(() => ['전체',...Array.from(new Set(stageProjects.filter(p=>(selectedMajor==='전체'||String(p.year||'미지정')===selectedMajor)&&(selectedMiddle==='전체'||p.title===selectedMiddle)).map(phaseLabel))).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))], [stageProjects,selectedMajor,selectedMiddle])
  const filteredProjects = useMemo(() => stageProjects.filter(p=>(selectedMajor==='전체'||String(p.year||'미지정')===selectedMajor)&&(selectedMiddle==='전체'||p.title===selectedMiddle)&&(selectedMinor==='전체'||phaseLabel(p)===selectedMinor)),[stageProjects,selectedMajor,selectedMiddle,selectedMinor])

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId],
  )

  const handleMajorChange = (val) => {
    setSelectedMajor(val)
    setSelectedMiddle('전체')
    setSelectedMinor('전체')
  }

  const handleMiddleChange = (val) => {
    setSelectedMiddle(val)
    setSelectedMinor('전체')
  }

  const handleCreateSubmit = async (e) => {
    e.preventDefault()
    if (!isAdmin) return
    let uploaded=null
    try {
      setSaving(true)
      setCreateError('')
      const info=validateProjectInfo(newInfo,newProjectYear,{requireEnglish:false,allowIncomplete:true})
      if(!userUid||!userEmail)throw Error('연구책임자 로그인 확인 필요 (PI login required)')
      if((newLeader||newMembers.length)&&!directory.ready)throw Error('선택한 연구원 정보를 확인할 수 없습니다. 선택을 해제하거나 목록을 확인하세요. (Check selected researchers.)')
      const team={...resolveTeam(directory,newLeader,newMembers),pi:{uid:userUid,name:'김현욱',englishName:'Hyun-Wook Kim',email:userEmail}}
      if(newPlan)uploaded=await uploadPlan(newPlan,planEnabled)
      await onAddProject({
        ...(uploaded?{researchPlan:uploaded}:{}),
        workflowStage,
        workflowRecords: [],
        annualTargets: {},
        subprojects: [],
        projectYear: newInfo.participationType==='independent'||!newProjectYear?null:Number(newProjectYear),
        year: newYear?Number(newYear):null,
        title: newTitle.trim()||'미정 핵심 프로젝트 (Untitled Core Project)',
        description: newDesc.trim(),
        ...info,
        ...team,
        literature: [],
        meetings: [],
        achievements: [],
        notifications: [],
      })
      setNewProjectYear('1')
      setNewTitle('')
      setNewDesc('')
      setNewPlan(null)
      setNewInfo(initialProjectInfo())
      setNewLeader('')
      setNewMembers([])
      setShowCreateForm(false)
    } catch(error) {
      if(uploaded)await discardPlan(uploaded)
      setCreateError(error?.message||'저장 실패 (Save failed)')
    } finally {
      setSaving(false)
    }
  }

  // 상세 뷰 렌더링
  if (selectedProject) {
    return (
      <ProjectDetailView
        key={selectedProject.id}
        initialMeetingSubId={quickSub||(initialMeetingRoute?.projectId===selectedProject.id&&detailTab==='subprojects'?initialMeetingRoute.subId:'')}
        initialSubTab={quickSub?'design':initialMeetingRoute?.tab||'meetings'}
        project={selectedProject}
        workflowStage={workflowStage}
        directory={directory}
        performanceEnabled={directoryEnabled}
        approvedPL={approvedPL}
        approvedMember={approvedMember}
        userUid={userUid}
        onCreateSubproject={onCreateSubproject}
        planEnabled={planEnabled}
        userEmail={userEmail}
        isAdmin={isAdmin}
        isSamplePreview={isSamplePreview}
        detailTab={detailTab}
        onDetailTabChange={setDetailTab}
        onStageChange={onStageChange}
        onBack={() => {setQuickSub('');expandCard('');setSelectedProjectId(null)}}
        onUpdateProject={onUpdateProject}
        onDeleteProject={async (id) => {
          await onDeleteProject(id)
          setSelectedProjectId(null)
        }}
      />
    )
  }

  return (
    <section className="space-y-6">
      {/* 상단 연구 분류 체계 필터 패널 */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <FolderTree className="h-5 w-5 text-emerald-700" />
              <h2 className="text-base font-bold text-slate-900">
                {workflowStage==='projects'?'수행 중인 핵심 프로젝트':workflowStage==='planning'?'기획 중인 프로젝트':'종료된 프로젝트'}
              </h2>
            </div>
            <p className="text-sm text-slate-500 mt-0.5">
              {workflowStage==='projects'?'핵심 프로젝트를 열고 세부 프로젝트를 선택해 실험을 설계하고 결과를 기록하세요.':workflowStage==='planning'?'제안서와 관련 자료를 정리하고, 과제가 선정되면 수행 단계로 이동하세요.':'종료된 프로젝트의 발표, 특허, 논문과 기술이전 실적을 관리하세요.'}
            </p>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowCreateForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 transition shrink-0 cursor-pointer"
            >
              {showCreateForm ? (
                <>
                  <X className="h-4 w-4" />
                  <span>생성 닫기 (Close Form)</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>{stageConfig[1]} 단계 프로젝트 등록</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* 새 핵심 프로젝트 생성 폼 (연구책임자 전용) */}
        {isAdmin && showCreateForm && (
          <form
            onSubmit={handleCreateSubmit}
            className="rounded-xl border border-[#E4E7EC] bg-[#F6F7F9] p-4 space-y-3"
          >
            <div className="text-sm font-semibold text-[#8B6F3D]">
              프로젝트 등록 · {stageConfig[1]} 단계 (PI)
            </div><p className="text-xs text-slate-600">PI는 미입력 항목이 있어도 등록할 수 있으며 추후 보완할 수 있습니다. (PI may register incomplete projects.)</p>
            {createError && (
              <div className="flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 border border-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="text-sm">개시연도 (Start Year)
                <input type="number" min="1900" max="2100" value={newYear} onChange={e=>setNewYear(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"/>
              </label>
              <label className="sm:col-span-2 text-sm">국문 핵심 프로젝트명 (Korean Core Project Title)
                <input type="text" value={newTitle} onChange={e=>setNewTitle(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"/>
              </label>
              {newInfo.participationType!=='independent'&&<label className="text-sm">연차 (Project Year)
                <input type="number" min="1" max="100" value={newProjectYear} onChange={e=>setNewProjectYear(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"/>
              </label>}
              <textarea
                rows={2}
                placeholder="과제 개요 및 목표 (Overview and Objectives)"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none sm:col-span-4"
              />
              <div className="sm:col-span-4"><ProjectInfoFields value={newInfo} onChange={setNewInfo} requireEnglish={false} allowIncomplete/></div>
              <div className="sm:col-span-4"><ResearchPlanField file={newPlan} onFile={setNewPlan} enabled={planEnabled} disabled={saving}/></div>
              <div className="sm:col-span-4"><TeamPicker pi={{uid:userUid,name:"김현욱",englishName:"Hyun-Wook Kim",email:userEmail}} directory={directory} leader={newLeader} members={newMembers} onLeader={setNewLeader} onMembers={setNewMembers}/></div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-emerald-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
              >
                {saving ? '저장 중 (Saving)...' : '프로젝트 등록 (Create Project)'}
              </button>
            </div>
          </form>
        )}

        {/* 3단 분류 체계 + 과제 바로가기 드롭다운 필터 */}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.55fr)_minmax(0,1fr)_minmax(0,1.55fr)] items-end pt-1">
          <div className="min-w-0 flex flex-col justify-end">
            <label className="mb-1.5 flex min-h-9 flex-col justify-end text-xs font-semibold leading-tight text-slate-600">
              <span className="block break-keep">개시연도</span><span className="block font-normal text-slate-500">Start Year</span>
            </label>
            <select
              value={selectedMajor}
              onChange={(e) => handleMajorChange(e.target.value)}
              className="w-full min-w-0 h-11 rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm focus:border-[#A6864A] focus:bg-white focus:outline-none"
            >
              {majorOptions.map((m) => (
                <option key={m} value={m}>
                  {m==='전체'?'전체 (All)':m}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0 flex flex-col justify-end">
            <label className="mb-1.5 flex min-h-9 flex-col justify-end text-xs font-semibold leading-tight text-slate-600">
              <span className="block break-keep">핵심 프로젝트명</span><span className="block font-normal text-slate-500">Core Project Title</span>
            </label>
            <select
              value={selectedMiddle}
              onChange={(e) => handleMiddleChange(e.target.value)}
              className="w-full min-w-0 h-11 rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm focus:border-[#A6864A] focus:bg-white focus:outline-none"
            >
              {middleOptions.map((m) => (
                <option key={m} value={m}>
                  {m==='전체'?'전체 (All)':m}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0 flex flex-col justify-end">
            <label className="mb-1.5 flex min-h-9 flex-col justify-end text-xs font-semibold leading-tight text-slate-600">
              <span className="block break-keep">연차</span><span className="block font-normal text-slate-500">Project Year</span>
            </label>
            <select
              value={selectedMinor}
              onChange={(e) => setSelectedMinor(e.target.value)}
              className="w-full min-w-0 h-11 rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm focus:border-[#A6864A] focus:bg-white focus:outline-none"
            >
              {minorOptions.map((m) => (
                <option key={m} value={m}>
                  {m==='전체'?'전체 (All)':m}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0 flex flex-col justify-end">
            <label className="mb-1.5 flex min-h-9 flex-col justify-end text-xs font-semibold leading-tight text-[#8B6F3D]">
              <span className="block break-keep">핵심 프로젝트 바로 열기 (선택)</span><span className="block font-normal text-slate-500">Open Core Project</span>
            </label>
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) {
                  setSelectedProjectId(e.target.value)
                  setDetailTab(entryTab)
                }
              }}
              className="w-full min-w-0 h-11 rounded-xl border border-[#CBB78E] bg-[#FAF8F3] px-3 text-sm text-[#72582D] focus:border-[#A6864A] focus:bg-white focus:outline-none"
            >
              <option value="">프로젝트 선택 (Select Project)</option>
              {filteredProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.year}] {p.title} · {phaseLabel(p)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 프로젝트 카드 목록 */}
      <div className="grid gap-4 md:grid-cols-2">
        {filteredProjects.map((proj) => {
          const role = getProjectRole(userEmail, proj)
          const roleMeta = ROLE_LABEL[role]
          const totalChecklist = (proj.meetings || []).reduce(
            (sum, m) => sum + (m.checklist || []).length,
            0,
          )
          const doneChecklist = (proj.meetings || []).reduce(
            (sum, m) =>
              sum + (m.checklist || []).filter((c) => c.done).length,
            0,
          )

          return (
            <article
              key={proj.id}
              onPointerEnter={e=>{if(e.pointerType==='mouse'&&workflowStage==='projects')expandCard(proj.id)}}
              onPointerLeave={e=>{if(e.pointerType==='mouse'&&!e.currentTarget.contains(document.activeElement))expandCard('')}}
              onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))expandCard('')}}
              onKeyDown={e=>{if(e.key==='Escape')expandCard('')}}
              onClick={() => {
                setSelectedProjectId(proj.id)
                setDetailTab(entryTab)
              }}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-emerald-400 hover:shadow-sm cursor-pointer"
            >
              <div>
                {/* 대분류 > 중분류 > 소분류 (연도) 경로 배지 */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-full px-2.5 py-0.5">
                    {proj.year} · {phaseLabel(proj)}{proj.participationType&&PARTICIPATION_TYPES[proj.participationType]?' · '+PARTICIPATION_TYPES[proj.participationType]:''}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${roleMeta.style}`}
                  >
                    {roleMeta.text}
                  </span>
                </div>

                <h3 className="mt-3 text-base font-bold text-slate-900">
                  {proj.title}
                </h3>
                {proj.englishTitle&&<p className="mt-1 text-sm text-slate-500 break-words">{proj.englishTitle}</p>}
                <p className="mt-1.5 text-sm text-slate-600 line-clamp-2">
                  {proj.description}
                </p>
              </div>

              {!isSamplePreview&&<ProjectVisual project={proj} stage={stageOf(proj)}/>}
              <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                  <span>
                    <strong className="text-slate-700">PL:</strong>{' '}
                    {proj.pl?.name || '미지정'}
                  </span>
                  <span>
                    <strong className="text-slate-700">멤버:</strong>{' '}
                    {(proj.members || []).length}명
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex items-center gap-3">
                    <span>문헌 {(proj.literature || []).length}건</span>
                    <span>
                      체크리스트 {doneChecklist}/{totalChecklist}
                    </span>
                    <span>실적 {(proj.achievements || []).length}건</span>
                  </div>
                  <button type="button" className="font-semibold text-emerald-700">
                    {workflowStage==='projects'?'세부 프로젝트 '+(proj.subprojects||[]).length+'건 · 실험 보기':workflowStage==='planning'?'기획 기록 보기':'후속 성과 보기'} →
                  </button>
                </div>
              </div>
              {workflowStage==='projects'&&!!proj.subprojects?.length&&<div data-no-export className="mt-2 border-t border-slate-100 pt-2" onClick={e=>e.stopPropagation()}>
                <button type="button" aria-expanded={expandedCard===proj.id} className="w-full rounded-lg bg-[#F6F7F9] px-3 py-2 text-left text-sm font-medium text-[#72582D]" onClick={()=>expandCard(expandedCard===proj.id?'':proj.id)}>세부 프로젝트 바로가기 {expandedCard===proj.id?'▴':'▾'}</button>
                {expandedCard===proj.id&&<div className="mt-1 max-h-52 space-y-1 overflow-y-auto">
                 {proj.subprojects.map(sub=><button type="button" key={sub.id} className="block w-full break-words rounded-lg px-3 py-2 text-left text-sm hover:bg-[#F3EBDD] focus-visible:bg-[#F3EBDD]" onClick={()=>{setQuickSub(sub.id);setSelectedProjectId(proj.id);setDetailTab('subprojects');window.scrollTo(0,0)}}>↳ {sub.title}</button>)}
                </div>}
              </div>}
            </article>
          )
        })}
      </div>
    </section>
  )
}

// 개별 핵심 프로젝트 상세 화면 (참여자·메일알림 / 문헌조사 / 회의·체크리스트 / 실험실 실적)
function ProjectDetailView({
  onStageChange,
  project,
  initialMeetingSubId='',
  initialSubTab='meetings',
  workflowStage='projects',
  directory,
  performanceEnabled=false,
  approvedPL=false,
  approvedMember=false,
  userUid='',
  onCreateSubproject,
  planEnabled=false,
  userEmail,
  isAdmin,
  isSamplePreview,
  detailTab,
  onDetailTabChange,
  onBack,
  onUpdateProject,
  onDeleteProject,
}) {
  const role = getProjectRole(userEmail, project)
  const roleMeta = ROLE_LABEL[role]
  const canEditChecklist = canManageChecklist(role)
  const canContribute = role === 'PI' || role === 'PL' || role === 'MEMBER'

  const [lastUpdateMsg, setLastUpdateMsg] = useState('')
  const [copiedEmails, setCopiedEmails] = useState(false)

  // PL·멤버 수정 상태 (연구책임자 전용)
  const [editingProjectInfo,setEditingProjectInfo]=useState(false)
  const [detailSelection,setDetailSelection]=useState({id:initialMeetingSubId,create:false,revision:0,tab:initialMeetingSubId?initialSubTab:'design'})
  const [showExamples,setShowExamples]=useState(true)
  const exampleYear=Number(project.year)||new Date().getFullYear()
  const examples=[
    {id:'example-sp-01',title:'단백질 가공 특성 및 이화학적 특성 평가',englishTitle:'Protein Processing and Physicochemical Properties',status:'active',startDate:exampleYear+'-01-01',dueDate:exampleYear+'-06-30',objective:'가공 조건에 따른 단백질 용해도 및 물리화학적 특성 평가 (Illustrative objective)',design:'처리구: 대조구 및 3개 가공 조건, 독립 반복 3회. 분석항목: 용해도, pH, SDS-PAGE. (Example design only.)',outputs:[{id:'example-output-01',type:'sci',title:'Effects of processing conditions on protein solubility and physicochemical properties',status:'planned',targetDate:exampleYear+'-09-30',contributors:[],actualDate:'',identifier:'',evidence:'',notes:''}]},
    {id:'example-sp-02',title:'항산화 활성 및 저장 안정성 평가',englishTitle:'Antioxidant Activity and Storage Stability',status:'planned',startDate:exampleYear+'-03-01',dueDate:exampleYear+'-09-30',objective:'처리 조건에 따른 항산화 활성과 저장 중 품질 변화 평가 (Illustrative objective)',design:'처리구별 저장 기간에 따른 DPPH, ABTS 및 지질산화 지표 분석. (Example design only.)',outputs:[{id:'example-output-02',type:'international',title:'Antioxidant activity and oxidative stability of processed protein ingredients',status:'planned',targetDate:exampleYear+'-10-31',contributors:[],actualDate:'',identifier:'',evidence:'',notes:''}]},
    {id:'example-sp-03',title:'가공 공정 최적화 및 소재 활용',englishTitle:'Process Optimization and Ingredient Application',status:'analysis',startDate:exampleYear+'-06-01',dueDate:exampleYear+'-12-31',objective:'품질 지표에 기반한 가공 조건 최적화 및 소재화 가능성 검토 (Illustrative objective)',design:'가공 온도와 시간의 조합을 평가하고 품질 반응값을 기반으로 최적 조건을 탐색. (Example design only.)',outputs:[{id:'example-output-03',type:'patentApplication',title:'단백질 소재의 가공 특성 개선을 위한 제조방법 (Tentative manufacturing method)',status:'planned',targetDate:exampleYear+'-12-31',contributors:[],actualDate:'',identifier:'',evidence:'',notes:''}]}
  ].map(s=>({...s,title:'[예시] '+s.title,englishTitle:'[Example] '+s.englishTitle,participantIds:[],results:[],notices:[],literature:[],meetings:[]}))
  const previewExamples=isAdmin&&showExamples&&!(project.subprojects||[]).length
  const visibleSubprojects=previewExamples?examples:(project.subprojects||[])
  const exampleSelected=previewExamples&&examples.some(s=>s.id===detailSelection.id)
  const detailProject=exampleSelected?{...project,subprojects:examples}:project

  const reportAllowed=isAdmin||role==='PL'||role==='MEMBER'
  const projectReport=()=>{
   const subs=(project.subprojects||[]).filter(s=>isAdmin||role==='PL'||(s.participantIds||[]).includes(userUid))
   const clean={...project,subprojects:subs}
   const years=[...new Set([...Object.keys(project.annualTargets||{}),...subs.flatMap(s=>(s.outputs||[]).flatMap(o=>[o.actualDate?.slice(0,4),o.targetDate?.slice(0,4)]))].filter(y=>/^\d{4}$/.test(y||'')))].sort()
   return [
    {title:'핵심 프로젝트 기본정보',rows:[['항목','내용'],...Object.entries({과제명:project.title,영문명:project.englishTitle,개시연도:project.year,연차:project.projectYear,과제번호:project.projectNumber,지원기관:project.fundingAgency,연구기간:(project.startDate||'—')+' ~ '+(project.endDate||'—'),개요:project.description})]},
    {title:'연구 참여자',rows:[['역할','이름'],['PI',project.pi?.name||'김현욱'],['PL',project.pl?.name||'미지정'],...(project.members||[]).map(m=>['PM',m.name])]},
    {title:'세부 프로젝트 및 실험 설계',rows:[['세부 프로젝트','연구목표','실험 설계','시작일','목표일','상태'],...subs.map(s=>[s.title,s.objective,s.design,s.startDate,s.dueDate,s.status])]},
    ...years.map(y=>({title:y+'년 목표 및 달성성과',rows:[['유형','핵심 목표','세부 계획','달성','추가·초과','달성률'],...annualOutputSummary(clean,y).map(r=>[r.label,r.target,r.pipeline,r.count,r.extra,r.rate===null?'—':r.rate+'%'])]})),
    {title:'성과 계획 및 확정 실적',rows:[['세부 프로젝트','유형','제목','상태','목표일','실제일','식별번호','증빙','기여자'],...subs.flatMap(s=>(s.outputs||[]).map(o=>[s.title,OUTPUT_TYPES[o.type]||o.type,o.title,OUTPUT_STATUS[o.status]||o.status,o.targetDate,o.actualDate,o.identifier,o.evidence,(o.contributors||[]).map(c=>c.name).join(', ')]))]},
    {title:'저장된 실험 결과',rows:[['세부 프로젝트','제목','날짜','결과','링크'],...subs.flatMap(s=>(s.results||[]).map(r=>[s.title,r.title,r.date,r.notes,r.url]))]}
   ]
  }
  const assignedPL=Boolean(approvedPL&&userUid&&project.pl?.uid===userUid&&project.pl?.email===userEmail)
  const canDraftDetail=Boolean(isAdmin||assignedPL)
  const canCreateDetail=!isSamplePreview&&(isAdmin||assignedPL)
  const openDetail=(id='',create=false)=>{setEditingProjectInfo(false);setDetailSelection(x=>({id,create,revision:x.revision+1,tab:'design'}));onDetailTabChange('subprojects')}
  const [editingTeam, setEditingTeam] = useState(false)
  const [leader,setLeader]=useState(personId(project.pl))
  const [teamMembers,setTeamMembers]=useState((project.members||[]).map(personId).filter(Boolean))
  const [teamError,setTeamError]=useState('')
  const [teamSaving,setTeamSaving]=useState(false)

  // 문헌조사 추가 및 Google Drive RAG 연동 상태
  const [litTitle, setLitTitle] = useState('')
  const [litAuthors, setLitAuthors] = useState('')
  const [litYear, setLitYear] = useState(new Date().getFullYear())
  const [litSummary, setLitSummary] = useState('')
  const [litLink, setLitLink] = useState('')
  const [litDriveFileUrl, setLitDriveFileUrl] = useState('')
  const [litRagStatus, setLitRagStatus] = useState('미업로드')
  const [editingDriveFolder, setEditingDriveFolder] = useState(false)
  const [driveFolderInput, setDriveFolderInput] = useState(
    project.driveFolderUrl || '',
  )
  const [uploadingLitId, setUploadingLitId] = useState(null)

  // 회의 결과 + 체크리스트 생성 상태
  const [meetTitle, setMeetTitle] = useState('')
  const [meetSummary, setMeetSummary] = useState('')
  const [meetActionsText, setMeetActionsText] = useState('')

  // 실험실 실적 추가 상태
  const [achFilter, setAchFilter] = useState('전체')
  const [achType, setAchType] = useState('논문')
  const [achTitle, setAchTitle] = useState('')
  const [achAuthors, setAchAuthors] = useState('')
  const [achVenue, setAchVenue] = useState('')
  const [achYear, setAchYear] = useState(new Date().getFullYear())
  const [achLink, setAchLink] = useState('')

  // 업데이트 기록 + 메일 알림 안내 배너 갱신 도우미
  const saveProjectUpdate = async (fields, summaryText) => {
    if (isSamplePreview) {
      alert(
        '현재 샘플 미리보기 상태입니다. 상단의 "샘플 데이터 Firestore에 초기 저장" 버튼을 먼저 눌러 주세요.',
      )
      return
    }
    const recipients = getRecipientEmails(project)
    const newNoti = {
      id: `noti-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      message: summaryText,
      recipients,
    }
    await onUpdateProject(project.id, {
      ...fields,
      notifications: [newNoti, ...(project.notifications || [])].slice(0, 15),
    })
    setLastUpdateMsg(summaryText)
  }

  const handleSaveTeam = async (e) => {
    e.preventDefault()
    if (!isAdmin||teamSaving) return
    setTeamError('');setTeamSaving(true)
    try {
      if(!userUid||!userEmail)throw Error('연구책임자 로그인 확인 필요 (PI login required)')
      const team={...resolveTeam(directory,leader,teamMembers),pi:project.pi?.uid?project.pi:{uid:userUid,name:'김현욱',englishName:'Hyun-Wook Kim',email:userEmail}}
      await saveProjectUpdate(team,'연구 참여자 변경 (Research team updated)')
      setEditingTeam(false)
    } catch(error){setTeamError(error?.message||'저장 실패 (Save failed)')}finally{setTeamSaving(false)}
  }

  const handleAddLiterature = async (e) => {
    e.preventDefault()
    if (!litTitle.trim() || !litSummary.trim()) return
    const nextLit = {
      id: `lit-${Date.now()}`,
      title: litTitle.trim(),
      authors: litAuthors.trim() || '연구실 등록 문헌',
      year: Number(litYear) || new Date().getFullYear(),
      summary: litSummary.trim(),
      link: litLink.trim(),
      driveFileUrl: litDriveFileUrl.trim(),
      ragStatus: litDriveFileUrl.trim()
        ? litRagStatus === '미업로드'
          ? 'Drive 저장됨'
          : litRagStatus
        : litRagStatus,
    }
    await saveProjectUpdate(
      { literature: [nextLit, ...(project.literature || [])] },
      `문헌조사 자료 "${nextLit.title}"이(가) 추가되었습니다.`,
    )
    setLitTitle('')
    setLitAuthors('')
    setLitSummary('')
    setLitLink('')
    setLitDriveFileUrl('')
    setLitRagStatus('미업로드')
  }

  const handleSaveDriveFolder = async (e) => {
    e.preventDefault()
    if (!canEditChecklist) return
    await saveProjectUpdate(
      { driveFolderUrl: driveFolderInput.trim() },
      `프로젝트 Google Drive RAG 폴더 주소가 업데이트되었습니다.`,
    )
    setEditingDriveFolder(false)
  }

  const handleCycleRagStatus = async (litId) => {
    if (!canEditChecklist) return
    const updatedLit = (project.literature || []).map((lit) => {
      if (lit.id !== litId) return lit
      const currentIdx = RAG_STATUS_OPTIONS.indexOf(lit.ragStatus || '미업로드')
      const nextStatus =
        RAG_STATUS_OPTIONS[(currentIdx + 1) % RAG_STATUS_OPTIONS.length]
      return { ...lit, ragStatus: nextStatus }
    })
    await saveProjectUpdate(
      { literature: updatedLit },
      `문헌조사의 Google Drive RAG 인덱싱 상태가 변경되었습니다.`,
    )
  }

  const handleDirectDriveUpload = async (lit) => {
    try {
      setUploadingLitId(lit.id)
      const folderId = extractDriveFolderId(project.driveFolderUrl)
      const md = buildLiteratureRagMarkdown(project, lit)
      const result = await uploadMarkdownToGoogleDrive({
        folderId,
        filename: `${project.year}_${lit.title}.md`,
        content: md,
      })
      const updatedLit = (project.literature || []).map((item) =>
        item.id === lit.id
          ? {
              ...item,
              driveFileUrl: result.webViewLink || item.driveFileUrl || '',
              ragStatus: 'Drive 저장됨',
            }
          : item,
      )
      await saveProjectUpdate(
        { literature: updatedLit },
        `문헌 "${lit.title}"이(가) Google Drive RAG 폴더에 직접 업로드되었습니다.`,
      )
    } catch (err) {
      alert(err?.message || 'Google Drive 업로드 중 오류가 발생했습니다.')
    } finally {
      setUploadingLitId(null)
    }
  }

  const handleAddMeeting = async (e) => {
    e.preventDefault()
    if (!meetTitle.trim() || !meetSummary.trim()) return
    const checklist = meetActionsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((text, idx) => ({
        id: `chk-${Date.now()}-${idx}`,
        text,
        done: false,
      }))

    const nextMeeting = {
      id: `meet-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      title: meetTitle.trim(),
      author: userEmail || '연구실 구성원',
      summary: meetSummary.trim(),
      checklist,
    }
    await saveProjectUpdate(
      { meetings: [nextMeeting, ...(project.meetings || [])] },
      `회의 결과 "${nextMeeting.title}" 및 체크리스트 ${checklist.length}건이 등록되었습니다.`,
    )
    setMeetTitle('')
    setMeetSummary('')
    setMeetActionsText('')
  }

  const handleToggleChecklist = async (meetingId, chkId) => {
    if (!canEditChecklist) return
    const updatedMeetings = (project.meetings || []).map((m) => {
      if (m.id !== meetingId) return m
      return {
        ...m,
        checklist: (m.checklist || []).map((c) =>
          c.id === chkId ? { ...c, done: !c.done } : c,
        ),
      }
    })
    await saveProjectUpdate(
      { meetings: updatedMeetings },
      `회의 체크리스트 진행 상태가 변경되었습니다.`,
    )
  }

  const handleAddAchievement = async (e) => {
    e.preventDefault()
    if (!achTitle.trim()) return
    const nextAch = {
      id: `ach-${Date.now()}`,
      type: achType,
      title: achTitle.trim(),
      authors: achAuthors.trim() || '경상국립대 동물생명융합학부',
      venue: achVenue.trim() || '-',
      year: Number(achYear) || new Date().getFullYear(),
      link: achLink.trim(),
    }
    await saveProjectUpdate(
      { achievements: [nextAch, ...(project.achievements || [])] },
      `실험실 실적 [${nextAch.type}] "${nextAch.title}"이(가) 등록되었습니다.`,
    )
    setAchTitle('')
    setAchAuthors('')
    setAchVenue('')
    setAchLink('')
  }

  const handleCopyRecipients = async () => {
    const emails = getRecipientEmails(project).join(', ')
    try {
      await navigator.clipboard.writeText(emails)
      setCopiedEmails(true)
      setTimeout(() => setCopiedEmails(false), 1800)
    } catch {
      // 클립보드 권한 없을 시 무시
    }
  }

  const filteredAchievements = (project.achievements || []).filter(
    (a) => achFilter === '전체' || a.type === achFilter,
  )

  return (
    <section className="space-y-5">
      {reportAllowed&&!isSamplePreview&&<ReportExport title={(project.title||'핵심 프로젝트')+' · 연구보고서'} scope="저장된 핵심 및 접근 가능한 세부 프로젝트 정보 (Saved project records); 별도 일정·회의·Drive 기록은 해당 탭에서 출력" getSections={projectReport}/>}
      {/* 상단 뒤로가기 및 과제 헤더 */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{WORKFLOW.find(([key])=>key===workflowStage)?.[1]} 단계 목록으로</span>
          </button>

          <div className="flex items-center gap-2">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${roleMeta.style}`}
            >
              내 역할: {roleMeta.text}
            </span>
            {isAdmin&&!isSamplePreview&&<button type="button" onClick={()=>{setEditingProjectInfo(true);onDetailTabChange('info')}} className="inline-flex items-center gap-1.5 workspace-button rounded-lg bg-[#8B6F3D] px-3 py-2 text-sm font-medium text-white hover:bg-[#71582E]"><Pencil className="h-4 w-4"/><span>핵심 프로젝트 정보 수정 (Edit Core Project Information)</span></button>}
            {isAdmin && !isSamplePreview && (
              <button
                type="button"
                onClick={() => onDeleteProject(project.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>핵심 프로젝트 삭제 (Delete Core Project)</span>
              </button>
            )}
          </div>
        </div>

        <div className="text-xs font-semibold text-emerald-700">
          {project.year} · {phaseLabel(project)}{project.participationType&&PARTICIPATION_TYPES[project.participationType]?' · '+PARTICIPATION_TYPES[project.participationType]:''}
        </div>
        <h2 className="text-xl font-bold text-slate-900">{project.title}</h2>
        {project.englishTitle&&<p className="text-sm text-slate-500">{project.englishTitle}</p>}
        <p className="text-sm text-slate-600">{project.description}</p>

        {detailTab==='annual'&&<AnnualAchievementChart key={project.id} project={project} onDetails={()=>onDetailTabChange('annual')}/>}
        <p className="text-sm font-medium text-[#72582D]">{workflowStage==='projects'?'수행 단계 · 핵심 프로젝트 → 세부 프로젝트 → 실험 설계 및 결과':workflowStage==='planning'?'기획 단계 · 제안서와 관련 자료':'종료 단계 · 후속 성과 관리'}</p>
        {/* 프로젝트 상세 기능 탐색 */}
        <nav aria-label="핵심 프로젝트 기능 (Core Project Navigation)" className="border-t border-[#E4E7EC] pt-4">
          <div className={'grid grid-cols-1 gap-2 '+(workflowStage==='projects'?'sm:grid-cols-3':'sm:grid-cols-2 xl:grid-cols-4')}>
            {[
              ...(workflowStage==='projects'?[]:[{id:'workflow',ko:workflowStage==='planning'?'기획 기록':'후속 성과',en:workflowStage==='planning'?'Planning Records':'Follow-up Outputs',icon:FolderTree}]),
              {id:'info',ko:isAdmin&&!isSamplePreview?'기본정보 · 단계 변경':'기본정보',en:'Project Information',icon:FolderTree},
              {id:'annual',ko:'연차별 성과관리',en:'Annual Performance',icon:Target},
              {id:'subprojects',ko:workflowStage==='projects'?'세부 프로젝트 · 실험':'세부 프로젝트 기록',en:'Subprojects & Experiments',icon:FlaskConical,count:(project.subprojects||[]).length},
            ].sort((a,b)=>workflowStage==='projects'?Number(b.id==='subprojects')-Number(a.id==='subprojects'):0).map(tab=>{
              const Icon=tab.icon
              const active=detailTab===tab.id
              return <button key={tab.id} type="button" aria-current={active?'page':undefined} onClick={()=>{if(!active){setEditingProjectInfo(false);onDetailTabChange(tab.id)}}} className={'relative min-w-0 flex flex-col items-center justify-center gap-1 rounded-lg border px-2 py-3 text-center transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A6864A] '+(active?'border-[#A6864A] bg-[#F3EBDD] text-[#72582D]':'border-[#E4E7EC] text-[#6F675E] hover:bg-[#F6F7F9] hover:text-[#2E2A26]')}>
                <span className="flex items-center justify-center gap-1.5"><Icon aria-hidden="true" className="h-4 w-4 shrink-0"/>{tab.count>0&&<span className="text-[10px] font-medium tabular-nums text-[#8B6F3D]">{tab.count}</span>}</span>
                <span lang="ko" className={'text-xs leading-snug break-keep [overflow-wrap:anywhere] '+(active?'font-semibold':'font-medium')}>{tab.ko}</span>
                <span lang="en" className="text-[11px] font-normal leading-snug [overflow-wrap:anywhere]">{tab.en}</span>
              </button>
            })}
          </div>
        </nav>
        {detailTab==='subprojects'&&(
        <section className="rounded-xl border border-[#E4E7EC] bg-[#F6F7F9] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="flex items-center gap-2 font-semibold text-[#72582D]"><FlaskConical className="h-4 w-4"/>세부 프로젝트 <span className="text-sm tabular-nums">({(project.subprojects||[]).length})</span></h3><p className="text-xs text-slate-600">실험 설계 · 수행 · 결과 기록</p></div>{canDraftDetail&&<button type="button" onClick={()=>openDetail('',true)} className="workspace-button rounded-lg bg-[#8B6F3D] px-3 py-2 text-sm font-medium text-white">+ 세부 프로젝트 등록 (New Detailed Project)</button>}</div>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{visibleSubprojects.map((sub,index)=><button key={sub.id} type="button" onClick={()=>openDetail(sub.id)} className={'min-w-0 rounded-lg border p-3 text-left transition '+(detailTab==='subprojects'&&detailSelection.id===sub.id?'border-[#A6864A] bg-[#F3EBDD]':'border-[#E4E7EC] bg-white hover:border-[#A6864A]')}><span className="block text-xs text-[#8B6F3D]">SP-{String(index+1).padStart(2,'0')}</span><span className="block break-words text-sm font-semibold">{sub.title}</span>{sub.englishTitle&&<span className="block break-words text-xs text-slate-600">{sub.englishTitle}</span>}<span className="mt-2 block text-xs text-slate-600">성과 (Outputs): {(sub.outputs||[]).length} · {sub.startDate||'—'} ~ {sub.dueDate||'—'}</span></button>)}</div>
          {!(project.subprojects||[]).length&&<div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600"><p>{previewExamples?'예시 3건 · 미리보기 전용 · 실제 저장 및 성과 집계 제외 (3 examples; preview only; not saved or counted)':'등록된 세부 프로젝트가 없습니다. (No detailed projects yet.)'}</p>{isAdmin&&<button type="button" className="rounded border border-[#D9DEE6] px-2 py-1 text-[#8B6F3D]" onClick={()=>{setShowExamples(v=>!v);setDetailSelection(x=>({id:'',create:false,revision:x.revision+1}))}}>{previewExamples?'예시 숨기기 (Hide Examples)':'예시 보기 (Show Examples)'}</button>}</div>}
          {!canCreateDetail&&isAdmin&&!performanceEnabled&&<p className="text-xs text-slate-600">보안 설정 활성화 후 등록할 수 있습니다. (Registration requires access activation.)</p>}
        </section>
        )}
      </div>

      {/* 업데이트 발생 시 즉시 메일 알림 발송 배너 */}
      {lastUpdateMsg && (
        <div className="flex flex-col gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">
              업데이트 저장 완료: {lastUpdateMsg}
            </p>
            <p className="text-xs text-sky-800 mt-0.5">
              연구책임자·PL·Project Member({getRecipientEmails(project).length}명)에게 메일 알림을 바로 보낼 수 있습니다.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={buildMailtoHref(project, lastUpdateMsg)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800"
            >
              <Mail className="h-4 w-4" />
              <span>업데이트 메일 보내기 (Send Update)</span>
            </a>
            <button
              type="button"
              onClick={() => setLastUpdateMsg('')}
              className="rounded-lg p-1 text-sky-700 hover:bg-sky-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* 탭 1: 참여자(PL / Member) 지정 및 메일 알림 */}
      {detailTab==='info'&&WORKFLOW.filter(([key])=>key!==workflowStage&&project.workflowRecords?.some(row=>row.stage===key)).map(([key,label])=><details key={key} className="rounded-xl border bg-white p-4"><summary className="cursor-pointer font-semibold">{label} 단계 기록 보기</summary><WorkflowRecords project={project} stage={key} canEdit={false}/></details>)}
      {detailTab==='info'&&<details className="workspace-card rounded-xl border border-[#E4E7EC] bg-white p-4"><summary className="cursor-pointer text-sm font-medium text-[#8B6F3D]">핵심 프로젝트 참여자 및 기존 기록 (Core Project Team & Legacy Records)</summary><p className="mt-2 text-xs text-slate-600">핵심 프로젝트 참여자 지정 및 이전 기록 열람용입니다. 신규 세부 연구활동은 세부 프로젝트에서 관리하세요. (Manage new research activities within detailed projects.)</p><div className="mt-3 flex flex-wrap gap-2">{[['overview','핵심 프로젝트 참여자 (Core Project Team)'],...(workflowStage==='projects'?[['workflow','기존 수행 기록 (Legacy Workflow)']]:[]),['literature','기존 문헌 (Legacy Literature)'],['meetings','기존 회의 (Legacy Meetings)'],['achievements','기존 성과 (Legacy Outputs)']].map(([key,label])=><button key={key} type="button" onClick={()=>onDetailTabChange(key)} className="rounded-lg border border-[#E4E7EC] px-3 py-2 text-xs text-slate-600">{label}</button>)}</div></details>}
      {(detailTab==='workflow'&&workflowStage==='projects'||['overview','literature','meetings','achievements'].includes(detailTab))&&<div className="rounded-lg border border-[#E4E7EC] bg-[#F6F7F9] p-3 text-sm"><button type="button" onClick={()=>onDetailTabChange('info')} className="font-medium text-[#8B6F3D]">← 핵심 프로젝트 기본정보 (Core Project Information)</button><p className="mt-1 text-xs text-slate-600">핵심 프로젝트의 기존 기록입니다. 신규 세부 활동은 세부 프로젝트를 이용하세요. (Legacy core project records; use detailed projects for new activities.)</p></div>}
      {detailTab==='info'&&<section className="workspace-card rounded-xl border border-[#E4E7EC] bg-white p-4 space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold text-[#72582D]">핵심 프로젝트 참여자 (Core Project Team)</h3><p className="text-xs text-slate-600">세부 프로젝트의 등록 권한과 참여자 선택 기준 (Detailed project permissions and eligible participants)</p></div>{isAdmin&&!isSamplePreview&&<button type="button" onClick={()=>{setEditingTeam(true);onDetailTabChange('overview')}} className="rounded-lg border border-[#D9DEE6] px-3 py-2 text-sm text-[#8B6F3D]">참여자 지정/수정 (Edit Team)</button>}</div><div className="grid gap-2 sm:grid-cols-3"><div className="rounded-lg bg-[#F6F7F9] p-3"><p className="text-xs font-medium text-[#8B6F3D]">연구책임자 (PI)</p><p className="text-sm break-words">{project.pi?.name||'김현욱'}</p></div><div className="rounded-lg bg-[#F6F7F9] p-3"><p className="text-xs font-medium text-[#8B6F3D]">연구관리자 (PL)</p><p className="text-sm break-words">{project.pl?.uid?project.pl.name:'미지정 · 재지정 필요 (Unassigned)'}</p></div><div className="rounded-lg bg-[#F6F7F9] p-3"><p className="text-xs font-medium text-[#8B6F3D]">연구원 (PM) · {(project.members||[]).length}</p><p className="text-sm break-words">{(project.members||[]).map(m=>m.name).join(', ')||'미지정 (Unassigned)'}</p></div></div></section>}
      {detailTab === 'info' && <ProjectInfoPanel key={project.id+String(editingProjectInfo)} project={project} canEdit={isAdmin&&!isSamplePreview} onSave={saveProjectUpdate} initialEditing={editingProjectInfo} planEnabled={planEnabled} onCancelEdit={()=>setEditingProjectInfo(false)}/>}
      {detailTab==='info'&&isAdmin&&!isSamplePreview&&<section className="workspace-card rounded-xl border border-[#E4E7EC] bg-white p-4 space-y-2"><label className="block text-sm font-semibold text-[#72582D]">프로젝트 진행 단계 <span className="block text-xs font-normal text-slate-600">Core Project Lifecycle</span><select className="mt-2 w-full max-w-md workspace-field rounded-lg border border-[#D9DEE6] bg-white px-3 py-2 text-sm text-slate-800" value={stageOf(project)} onChange={async e=>{if(!isAdmin||isSamplePreview)return;const stage=e.target.value;if(stage===stageOf(project)||!WORKFLOW.some(([key])=>key===stage))return;if(!window.confirm(project.title+' 프로젝트를 '+WORKFLOW.find(x=>x[0]===stage)[1]+' 단계로 옮길까요? 기존 기록은 유지됩니다.'))return;try{await saveProjectUpdate({workflowStage:stage},'프로젝트 단계 변경 (Lifecycle updated)');onStageChange?.(stage,project.id)}catch(error){alert(error?.message||'진행 단계 변경 실패 (Lifecycle update failed)')}}}>{WORKFLOW.map(([k,ko,en])=><option key={k} value={k}>{ko} ({en})</option>)}</select></label><p className="text-xs text-slate-600">연구책임자만 변경할 수 있습니다. (PI only.) 과제가 선정되면 수행으로, 실험과 연구가 마무리되면 종료로 변경하세요. 종료 이후에도 성과 계획 및 확정 실적을 계속 등록할 수 있습니다. (Closing a project does not lock research outputs.)</p></section>}
      {['annual','subprojects'].includes(detailTab)&&isAdmin&&!performanceEnabled&&<p role="note" className="rounded-lg bg-[#F3EBDD] p-3 text-sm">연구성과 및 실험자료 저장은 연구실원 승인·보안 규칙 활성화 후 가능합니다. (Activate access controls before saving research outputs and experimental data.)</p>}
      {detailTab==='annual'&&<AnnualPerformance key={project.id} project={project} canEdit={isAdmin&&!isSamplePreview} onSave={saveProjectUpdate}/>}
      {detailTab==='subprojects'&&<Subprojects key={project.id+'-'+detailSelection.revision} initialSelection={detailSelection.id} initialTab={detailSelection.tab||'design'} initialCreate={detailSelection.create} hideList={true} meetingManage={!exampleSelected&&!isSamplePreview&&((isAdmin&&performanceEnabled)||assignedPL)} meetingMember={!exampleSelected&&!isSamplePreview&&approvedMember} meetingPreview={exampleSelected||isSamplePreview} userUid={userUid} allowIncomplete={isAdmin&&!exampleSelected&&!isSamplePreview} canDraft={!exampleSelected&&canDraftDetail} onRegistered={id=>setDetailSelection(x=>({...x,id,create:false}))} project={detailProject} directory={directory} canEdit={!exampleSelected&&isAdmin&&!isSamplePreview} canConfirm={!exampleSelected&&isAdmin&&!isSamplePreview} canCreate={!exampleSelected&&canCreateDetail} onCreate={sub=>onCreateSubproject(project.id,sub)} onSave={exampleSelected?()=>Promise.reject(Error('예시 데이터는 저장할 수 없습니다. (Examples are read-only.)')):saveProjectUpdate}/>}
      {detailTab === 'workflow' && <WorkflowRecords key={project.id+'-'+workflowStage} project={project} stage={workflowStage} canEdit={canEditChecklist&&!isSamplePreview} onSave={saveProjectUpdate}/>}
      {detailTab === 'overview' && (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                연구 참여자 및 권한 구성 (Team & Permissions)
              </h3>
              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => setEditingTeam((p) => !p)}
                  className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {editingTeam ? '닫기' : 'PI · PL · PM 지정/수정'}
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                  <Lock className="h-3.5 w-3.5" />
                  연구책임자 전용 (PI Only)
                </span>
              )}
            </div>

            {editingTeam && isAdmin ? (
              <form onSubmit={handleSaveTeam} className="space-y-3">
                <TeamPicker pi={project.pi||{uid:userUid,name:"김현욱",englishName:"Hyun-Wook Kim",email:userEmail}}  directory={directory} leader={leader} members={teamMembers} onLeader={setLeader} onMembers={setTeamMembers}/>
                {teamError&&<p role="alert" className="text-red-700">{teamError}</p>}
                <button
                  type="submit" disabled={teamSaving}
                  className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer disabled:opacity-50"
                >
                  참여자 설정 저장 (Save Team)
                </button>
              </form>
            ) : (
              <div className="space-y-3 text-sm">
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3">
                  <div className="text-xs font-semibold text-emerald-800">
                    연구책임자 (PI)
                  </div>
                  <div className="mt-0.5 font-medium text-slate-900">
                    {project.pi?.name||'김현욱 교수'} ({project.pi?.email||ADMIN_EMAILS[0]})
                  </div>
                </div>
                <div className="rounded-xl bg-sky-50/70 border border-sky-200 p-3">
                  <div className="text-xs font-semibold text-sky-800">
                    Project Leader (PL) · 체크리스트 관리 권한
                  </div>
                  <div className="mt-0.5 font-medium text-slate-900">
                    {project.pl?.name || '미지정'}{' '}
                    {project.pl?.email && (
                      <span className="text-xs text-slate-500">
                        ({project.pl.email})
                      </span>
                    )}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="text-xs font-semibold text-slate-600 mb-1.5">
                    Project Members ({(project.members || []).length}명)
                  </div>
                  {(project.members || []).length === 0 ? (
                    <p className="text-xs text-slate-400">
                      등록된 멤버가 없습니다. (No Members)
                    </p>
                  ) : (
                    <ul className="space-y-1 text-xs text-slate-700">
                      {project.members.map((m, idx) => (
                        <li key={idx}>
                          • {m.name} ({m.email})
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 메일 알림 발송 및 이력 */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                업데이트 메일 알림 (Email Notifications)
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyRecipients}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {copiedEmails ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>복사됨</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>수신자 복사 (Copy Recipients)</span>
                    </>
                  )}
                </button>
                <a
                  href={buildMailtoHref(
                    project,
                    project.notifications?.[0]?.message || '과제 현황을 확인해 주세요.',
                  )}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>전체 메일 발송 (Email All)</span>
                </a>
              </div>
            </div>

            <p className="text-xs text-slate-500">
              문헌조사, 회의록, 체크리스트, 실험실 실적이 추가되면 연구책임자·PL·Project Member에게 메일 알림을 보낼 수 있습니다.
            </p>

            <div className="space-y-2 max-h-56 overflow-y-auto">
              {(project.notifications || []).length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  아직 기록된 업데이트 알림이 없습니다. (No Notifications)
                </p>
              ) : (
                project.notifications.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl bg-slate-50 border border-slate-100 p-3 text-xs"
                  >
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>수신: {(n.recipients || []).length}명</span>
                      <span>{n.date}</span>
                    </div>
                    <p className="text-slate-700 font-medium">{n.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 탭 2: 문헌조사 보관함 & Google Drive RAG 연동 */}
      {detailTab === 'literature' && (
        <div className="space-y-4">
          {/* Google Drive RAG 폴더 연동 카드 */}
          <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 shadow-xs space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <HardDrive className="h-5 w-5 text-sky-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-sky-950">
                    Google Drive RAG 지식 저장소 연동 (Google Drive RAG Integration)
                  </h3>
                  <p className="text-xs text-sky-800 mt-0.5">
                    문헌조사를 RAG용 마크다운(.md)으로 내려받거나 연결된 Google Drive 폴더에 저장해 AI 검색(NotebookLM·Gemini 등)에 활용하세요.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {(project.literature || []).length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadMarkdownFile(
                        `${project.year}_${project.title}_${project.projectYear||'unspecified'}_문헌조사_RAG종합.md`,
                        buildProjectAllLiteratureMarkdown(project),
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-50 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>전체 문헌 RAG(.md) 내보내기 (Export Literature)</span>
                  </button>
                )}

                {isValidUrl(project.driveFolderUrl) && (
                  <a
                    href={project.driveFolderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Drive RAG 폴더 열기 (Open Drive Folder)</span>
                  </a>
                )}

                {canEditChecklist && (
                  <button
                    type="button"
                    onClick={() => setEditingDriveFolder((p) => !p)}
                    className="rounded-xl border border-sky-300 bg-white px-3 py-1.5 text-xs font-medium text-sky-900 hover:bg-sky-50 cursor-pointer"
                  >
                    {editingDriveFolder ? '닫기' : 'Drive 폴더 설정'}
                  </button>
                )}
              </div>
            </div>

            {editingDriveFolder && canEditChecklist && (
              <form
                onSubmit={handleSaveDriveFolder}
                className="flex flex-col gap-2 sm:flex-row pt-2 border-t border-sky-200"
              >
                <input
                  type="url"
                  value={driveFolderInput}
                  onChange={(e) => setDriveFolderInput(e.target.value)}
                  placeholder="https://drive.google.com/drive/folders/..."
                  className="flex-1 rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-sky-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-sky-800 cursor-pointer"
                >
                  폴더 주소 저장 (Save Folder URL)
                </button>
              </form>
            )}
          </div>

          {canContribute && (
            <form
              onSubmit={handleAddLiterature}
              className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs space-y-3"
            >
              <h3 className="text-sm font-bold text-slate-900">
                문헌조사 결과 등록 (Register Literature)
              </h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  placeholder="논문/보고서 제목 * (Paper / Report Title)"
                  value={litTitle}
                  onChange={(e) => setLitTitle(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
                />
                <select
                  value={litYear}
                  onChange={(e) => setLitYear(Number(e.target.value))}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {YEAR_OPTIONS.map((y) => (
                    <option key={y} value={y}>
                      {y}년
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="저자 (Authors)"
                  value={litAuthors}
                  onChange={(e) => setLitAuthors(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="url"
                  placeholder="원문 논문 링크 (https://...) (Original Paper URL)"
                  value={litLink}
                  onChange={(e) => setLitLink(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
                />
                <input
                  type="url"
                  placeholder="Google Drive 저장 파일 링크 (선택, https://drive.google.com/...) (Optional Drive File URL)"
                  value={litDriveFileUrl}
                  onChange={(e) => setLitDriveFileUrl(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
                />
                <select
                  value={litRagStatus}
                  onChange={(e) => setLitRagStatus(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {RAG_STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      RAG 상태: {opt}
                    </option>
                  ))}
                </select>
                <textarea
                  rows={2}
                  placeholder="문헌조사 핵심 요약 * (Literature Summary)"
                  value={litSummary}
                  onChange={(e) => setLitSummary(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-3"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                >
                  문헌조사 보관함에 저장 (Save Literature)
                </button>
              </div>
            </form>
          )}

          {(project.literature || []).length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              아직 등록된 문헌조사 자료가 없습니다. (No Literature Records)
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {project.literature.map((lit) => {
                const ragStatus = lit.ragStatus || '미업로드'
                return (
                  <div
                    key={lit.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                        <span>
                          {lit.authors} · {lit.year}
                        </span>
                        <button
                          type="button"
                          disabled={!canEditChecklist}
                          onClick={() => handleCycleRagStatus(lit.id)}
                          title={
                            canEditChecklist
                              ? '클릭하여 RAG 상태 전환'
                              : '연구책임자·PL만 상태 변경 가능'
                          }
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            RAG_STATUS_BADGE[ragStatus] ||
                            RAG_STATUS_BADGE['미업로드']
                          } ${canEditChecklist ? 'cursor-pointer hover:opacity-80' : ''}`}
                        >
                          RAG: {ragStatus}
                        </button>
                      </div>
                      <h4 className="mt-1.5 font-bold text-slate-900 text-sm">
                        {lit.title}
                      </h4>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600">
                        {lit.summary}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            downloadMarkdownFile(
                              `${project.year}_${lit.title}.md`,
                              buildLiteratureRagMarkdown(project, lit),
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>RAG용 .md 저장 (Save RAG Markdown)</span>
                        </button>

                        {GOOGLE_DRIVE_CLIENT_ID && canContribute && (
                          <button
                            type="button"
                            disabled={uploadingLitId === lit.id}
                            onClick={() => handleDirectDriveUpload(lit)}
                            className="inline-flex items-center gap-1 rounded-lg bg-sky-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-800 disabled:opacity-50 cursor-pointer"
                          >
                            <UploadCloud className="h-3.5 w-3.5" />
                            <span>
                              {uploadingLitId === lit.id
                                ? '업로드 중...'
                                : 'Drive 직접 업로드'}
                            </span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {isValidUrl(lit.driveFileUrl) && (
                          <a
                            href={lit.driveFileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline"
                          >
                            <span>Drive 파일 (Drive File)</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        {isValidUrl(lit.link) && (
                          <a
                            href={lit.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                          >
                            <span>원문 열기 (Open Original)</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* 탭 3: 회의 결과 및 체크리스트 (체크리스트 설정 권한: 연구책임자 + PL 전용) */}
      {detailTab === 'meetings' && (
        <div className="space-y-4">
          {!canEditChecklist && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">
              <Lock className="h-4 w-4 shrink-0" />
              <span>
                체크리스트 설정 및 완료 체크 권한은 <strong>연구책임자(PI)</strong>와 <strong>Project Leader(PL)</strong>에게만 부여됩니다.
              </span>
            </div>
          )}

          {canEditChecklist && (
            <form
              onSubmit={handleAddMeeting}
              className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs space-y-3"
            >
              <h3 className="text-sm font-bold text-slate-900">
                회의 결과 정리 및 체크리스트 자동 생성 (연구책임자 · PL 전용) (Meeting Minutes & Checklist — PI / PL Only)
              </h3>
              <input
                type="text"
                placeholder="회의 제목 * (예: 2차 실험 결과 점검 회의) (Meeting Title)"
                value={meetTitle}
                onChange={(e) => setMeetTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <textarea
                rows={3}
                placeholder="회의 핵심 결정사항 요약 * (Key Decisions)"
                value={meetSummary}
                onChange={(e) => setMeetSummary(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <textarea
                rows={3}
                placeholder="체크리스트로 변환할 후속 조치 (한 줄에 한 항목씩 입력하면 자동으로 체크리스트가 만들어집니다) (Action Items, One per Line)"
                value={meetActionsText}
                onChange={(e) => setMeetActionsText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                >
                  회의록 + 체크리스트 저장 (Save Minutes & Checklist)
                </button>
              </div>
            </form>
          )}

          {(project.meetings || []).length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              아직 등록된 회의 결과가 없습니다. (No Meeting Records)
            </div>
          ) : (
            <div className="space-y-4">
              {project.meetings.map((meet) => (
                <div
                  key={meet.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-bold text-slate-900 text-base">
                      {meet.title}
                    </h4>
                    <span className="text-xs text-slate-400">
                      {meet.date} · 작성: {meet.author}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 whitespace-pre-line">
                    {meet.summary}
                  </p>

                  {/* 체크리스트 영역 */}
                  {(meet.checklist || []).length > 0 && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
                      <div className="text-xs font-bold text-slate-700">
                        후속 조치 체크리스트 (
                        {meet.checklist.filter((c) => c.done).length}/
                        {meet.checklist.length})
                      </div>
                      <ul className="space-y-1.5">
                        {meet.checklist.map((chk) => (
                          <li key={chk.id}>
                            <button
                              type="button"
                              disabled={!canEditChecklist}
                              onClick={() =>
                                handleToggleChecklist(meet.id, chk.id)
                              }
                              className={`flex items-start gap-2 text-left text-sm w-full ${
                                canEditChecklist
                                  ? 'cursor-pointer hover:text-emerald-800'
                                  : 'cursor-not-allowed opacity-80'
                              }`}
                            >
                              {chk.done ? (
                                <CheckSquare className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                              ) : (
                                <Square className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                              )}
                              <span
                                className={
                                  chk.done
                                    ? 'line-through text-slate-400'
                                    : 'text-slate-800'
                                }
                              >
                                {chk.text}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 탭 4: 실험실 실적 (특허, 학술대회발표, 논문 구분) */}
      {detailTab === 'achievements' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <label className="text-xs font-semibold text-slate-500">
              실적 구분 선택: (Output Type)
            </label>
            <select
              value={achFilter}
              onChange={(e) => setAchFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
            >
              {['전체', ...ACHIEVEMENT_TYPES].map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          {canContribute && (
            <form
              onSubmit={handleAddAchievement}
              className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs space-y-3"
            >
              <h3 className="text-sm font-bold text-slate-900">
                연구성과 등록 (Register Research Output)
              </h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <select
                  value={achType}
                  onChange={(e) => setAchType(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {ACHIEVEMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="실적 제목 * (Output Title)"
                  value={achTitle}
                  onChange={(e) => setAchTitle(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
                />
                <input
                  type="text"
                  placeholder="저자 / 발명자 (Authors / Inventors)"
                  value={achAuthors}
                  onChange={(e) => setAchAuthors(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="학술지 · 학회명 · 특허출원번호 (Journal / Conference / Patent No.)"
                  value={achVenue}
                  onChange={(e) => setAchVenue(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <select
                  value={achYear}
                  onChange={(e) => setAchYear(Number(e.target.value))}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {YEAR_OPTIONS.map((y) => (
                    <option key={y} value={y}>
                      {y}년
                    </option>
                  ))}
                </select>
                <input
                  type="url"
                  placeholder="관련 링크 (선택, https://...) (Optional URL)"
                  value={achLink}
                  onChange={(e) => setAchLink(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-3"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                >
                  실험실 실적 저장 (Save Output)
                </button>
              </div>
            </form>
          )}

          {filteredAchievements.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              해당 구분에 등록된 실험실 실적이 없습니다. (No Outputs in This Category)
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAchievements.map((ach) => (
                <div
                  key={ach.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          ACHIEVEMENT_BADGE[ach.type] ||
                          'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {ach.type}
                      </span>
                      <span className="text-xs text-slate-400">{ach.year}</span>
                    </div>
                    <h4 className="mt-1.5 font-bold text-slate-900 text-sm">
                      {ach.title}
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {ach.authors} · {ach.venue}
                    </p>
                  </div>
                  {isValidUrl(ach.link) && (
                    <a
                      href={ach.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 shrink-0 self-start sm:self-center"
                    >
                      <span>자료 보기 (View Record)</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
