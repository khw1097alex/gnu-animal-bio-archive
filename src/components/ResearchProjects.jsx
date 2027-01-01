import {savedView,useRememberView} from '../services/projectHistory'
import {useRecipients,deliveryWarning} from './ContactSettings'
import {useListSearch} from './ListSearch'
import {deleteSubproject} from '../services/archiveService'
import {Hint,GuideButton} from './Guide'
import {displayTerm} from '../services/displayTerm'
import {ProjectVisual} from './WorkspaceVisuals'
import { useEffect, useMemo, useState } from 'react'
import { CoreOutputPlans, AnnualAchievementChart, AnnualPerformance, Subprojects } from './ProjectPerformance'
import { ProjectInfoPanel, initialProjectInfo, validateProjectInfo, PARTICIPATION_TYPES } from './ProjectInfo'
import ReportExport from './ReportExport'
import {annualOutputSummary,OUTPUT_TYPES,OUTPUT_STATUS} from '../services/performanceModel'
import TeamPicker, {LeaderPicker, useTeamDirectory, resolveTeam, personId} from './TeamPicker'
import { WORKFLOW, stageOf, WorkflowRecords } from './ResearchWorkflow'
import {
  ChevronRight,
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
  PL: { text: '과제 책임자 (Project Leader, PL)', style: 'bg-sky-100 text-sky-800 border-sky-200' },
  MEMBER: { text: '참여 연구원 (Project Member)', style: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  VISITOR: { text: '열람 전용 (Read only)', style: 'bg-slate-100 text-slate-600 border-slate-200' },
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
function getRecipientEmails(project,address=p=>p.email.trim().toLowerCase()) {
  const set = new Set()
  ADMIN_EMAILS.forEach((e) => e && set.add(e.trim()))
  if (project?.pl?.email) set.add(address(project.pl))
  ;(project?.members || []).forEach((m) => {
    if (m?.email) set.add(address(m))
  })
  return Array.from(set).filter(Boolean)
}

// 메일 앱(mailto)으로 알림 발송 링크 생성
function buildMailtoHref(project, updateSummary, routes) {
  if(!routes.ready)return undefined
  const recipients = getRecipientEmails(project,routes.address).join(',')
  const subject = `[연구실 알림 (Lab update)] ${project.title} (${project.year} · ${phaseLabel(project)}) 업데이트 (Update)`
  const body = [
    `경상국립대학교 동물생명융합학부 연구 프로젝트 업데이트 안내입니다. (Research update from Gyeongsang National University.)`,
    ``,
    `- 분류 체계 (Classification): ${project.year} > ${project.title} > ${phaseLabel(project)}`,
    `- 과제명 (Project): ${project.title}`,
    `- Project Leader(PL): ${project.pl?.name || '-'} (${routes.address(project.pl) || '-'})`,
    `- 업데이트 내용 (Update): ${updateSummary}`,
    ``,
    `웹사이트에서 상세 내용과 체크리스트를 확인해 주세요. (Check the website for details and action items.)`,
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
  onProjectRoute,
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
  const listScope='list:'+workflowStage
  const prior=savedView(userUid,listScope)
  const [selectedMajor,setSelectedMajor]=useState(prior?.major||'전체')
  const [selectedMiddle,setSelectedMiddle]=useState(prior?.middle||'전체')
  const [selectedMinor,setSelectedMinor]=useState(prior?.minor||'전체')
  const [expanded,setExpanded]=useState(prior?.expanded||[])
  const selectedProjectId=initialMeetingRoute?.projectId
  const entryTab=workflowStage==='projects'?'subprojects':'workflow'
  const detailTab=initialMeetingRoute?.detailTab||(initialMeetingRoute?.subId?'subprojects':entryTab)
  const openProject=(projectId,subId='')=>{
    onProjectRoute(subId?{projectId,subId,tab:'notebook'}:{projectId})
    window.scrollTo(0,0)
  }
  const rememberSub=(subId,tab,note='')=>onProjectRoute(subId
    ?{projectId:selectedProjectId,subId,tab,...(note?{note}:{})}
    :{projectId:selectedProjectId,detailTab:'subprojects'})

  // 새 핵심 프로젝트 생성 폼 (연구책임자 전용)
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newLeader,setNewLeader]=useState('')
  const [createError, setCreateError] = useState('')
  const [saving, setSaving] = useState(false)

  // 대분류(고정 5종) -> 중분류 -> 소분류(연도) 목록 동적 추출
  const majorOptions = useMemo(() => ['전체',...Array.from(new Set(stageProjects.map(p=>String(p.year||'미지정')))).sort((a,b)=>b.localeCompare(a,undefined,{numeric:true}))], [stageProjects])
  const middleOptions = useMemo(() => ['전체',...Array.from(new Set(stageProjects.filter(p=>selectedMajor==='전체'||String(p.year||'미지정')===selectedMajor).map(p=>p.title).filter(Boolean))).sort()], [stageProjects,selectedMajor])
  const minorOptions = useMemo(() => ['전체',...Array.from(new Set(stageProjects.filter(p=>(selectedMajor==='전체'||String(p.year||'미지정')===selectedMajor)&&(selectedMiddle==='전체'||p.title===selectedMiddle)).map(phaseLabel))).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))], [stageProjects,selectedMajor,selectedMiddle])
  const projectSearch=useListSearch(prior?.query)
  const [filtersOpen,setFiltersOpen]=useState(prior?.filtersOpen||false)
  useRememberView(userUid,listScope,{major:selectedMajor,middle:selectedMiddle,minor:selectedMinor,query:projectSearch.query,filtersOpen,expanded})
  const filterCount=[selectedMajor,selectedMiddle,selectedMinor].filter(v=>v!=='전체').length
  const scopedProjects = useMemo(() => stageProjects.filter(p=>(selectedMajor==='전체'||String(p.year||'미지정')===selectedMajor)&&(selectedMiddle==='전체'||p.title===selectedMiddle)&&(selectedMinor==='전체'||phaseLabel(p)===selectedMinor)),[stageProjects,selectedMajor,selectedMiddle,selectedMinor])
  const filteredProjects=projectSearch.filter(scopedProjects,p=>[p.title,p.englishTitle,p.year,p.pl?.name,...(p.subprojects||[]).flatMap(s=>[s.title,s.englishTitle])])
  const shortcuts=filteredProjects.flatMap(p=>[
    {id:p.id,label:'['+p.year+'] '+p.title+' · '+phaseLabel(p)},
    ...(workflowStage==='projects'?(p.subprojects||[]).map(s=>({id:p.id,sub:s.id,label:'↳ '+s.title+' · '+p.title})):[])
  ])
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
    if (!isAdmin || saving) return
    try {
      setSaving(true)
      setCreateError('')
      if(!newTitle.trim())throw Error('프로젝트명을 입력하세요. (Enter a project title.)')
      const info=validateProjectInfo(initialProjectInfo(),1,{requireEnglish:false,allowIncomplete:true})
      if(!userUid||!userEmail)throw Error('연구책임자 로그인 확인 필요 (PI login required)')
      const team={...resolveTeam(directory,newLeader,[]),pi:{uid:userUid,name:'김현욱',englishName:'Hyun-Wook Kim',email:userEmail}}
      await onAddProject({
        workflowStage,
        workflowRecords: [],
        annualTargets: {},
        subprojects: [],
        projectYear: 1,
        year: new Date().getFullYear(),
        title: newTitle.trim(),
        description: '',
        ...info,
        ...team,
        literature: [],
        meetings: [],
        achievements: [],
        notifications: [],
      })
      setNewTitle('')
      setNewLeader('')
      handleMajorChange('전체')
      setShowCreateForm(false)
    } catch(error) {
      setCreateError(error?.message||'저장 실패 (Save failed)')
    } finally {
      setSaving(false)
    }
  }

  // 상세 뷰 렌더링
  if (selectedProject) {
    return (
      <ProjectDetailView
        key={selectedProject.id+'-'+JSON.stringify(selectedProject).split('').reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619),2166136261)}
        initialMeetingSubId={initialMeetingRoute?.subId||''}
        onRememberSub={rememberSub}
        initialSubTab={initialMeetingRoute?.tab||'meetings'}
        activeNote={initialMeetingRoute?.note||''}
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
        onDetailTabChange={tab=>{if(tab!==detailTab)onProjectRoute(current=>({...current,detailTab:tab}))}}
        onStageChange={onStageChange}
        onBack={()=>onProjectRoute(null)}
        onUpdateProject={onUpdateProject}
        onDeleteProject={async (id) => {
          await onDeleteProject(id)
          onProjectRoute(null)
        }}
      />
    )
  }

  return (
    <section className="space-y-6">
      {/* 상단 연구 분류 체계 필터 패널 */}
      <div className="workspace-card project-tools space-y-4">
        <div className="project-heading">
          <h2>핵심 프로젝트 <small>(Core Projects)</small></h2>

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
                  <span>프로젝트 등록 (Add Project)</span>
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
              프로젝트 등록 (New project) · {stageConfig[1]} 단계 (PI)
            </div><p className="text-xs text-slate-600">PI는 미입력 항목이 있어도 등록할 수 있으며 추후 보완할 수 있습니다. (PI may register incomplete projects.)</p>
            {createError && (
              <div className="flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 border border-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}
            <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium">프로젝트명 (Project Title) *<Hint id="title"/>
                <input required autoFocus value={newTitle} onChange={e=>setNewTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"/>
              </label>
              <LeaderPicker directory={directory} leader={newLeader} onLeader={setNewLeader}/>
              <p className="sm:col-span-2 text-sm text-slate-600">제목만으로 등록할 수 있습니다. PL은 지금 또는 등록 후 지정하세요. 담당 PL이 기본정보와 연차별 목표를 입력합니다. (Only the title is required. Assign a PL now or later to complete project details and annual targets.)</p>
            </fieldset>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                취소 (Cancel)
              </button>
              <button
                type="submit"
                disabled={saving || !newTitle.trim()}
                className="rounded-lg bg-emerald-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
              >
                {saving ? '저장 중 (Saving)...' : '프로젝트 등록 (Create Project)'}
              </button>
            </div>
          </form>
        )}

        <div className="project-lookup">
          {projectSearch.controls('핵심·세부 검색 (Search projects)',filteredProjects.length,scopedProjects.length)}
          <label>바로 열기 (Quick open)
           <select value="" disabled={!shortcuts.length} onChange={e=>{
            if(!e.target.value)return
            const item=shortcuts[Number(e.target.value)]
            openProject(item.id,item.sub)
           }}>
            <option value="">선택 (Select)</option>
            {shortcuts.map((item,i)=><option key={i} value={i}>{item.label}</option>)}
           </select>
          </label>
          <button type="button" className="page-secondary" aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(!filtersOpen)}>필터 (Filters) {filterCount||''} {filtersOpen?'▴':'▾'}</button>
        </div>
        {(filterCount>0||projectSearch.active)&&<div className="filter-summary">
         <span>{[selectedMajor,selectedMiddle,selectedMinor].filter(x=>x!=='전체').join(' · ')}</span>
         <button type="button" onClick={()=>{handleMajorChange('전체');projectSearch.clear()}}>전체 초기화 (Reset all)</button>
        </div>}
        {/* 3단 분류 체계 + 과제 바로가기 드롭다운 필터 */}
        {filtersOpen&&<div className="project-filters">
          <label>개시연도 (Start year)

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
          </label>
          <label>핵심 프로젝트 (Core project)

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
          </label>
          <label>연차 (Project year)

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
          </label>
        </div>}

      </div>

      {/* 프로젝트 카드 목록 */}
      {!filteredProjects.length&&<p className="workspace-card p-5 text-center text-sm">{filterCount||projectSearch.active?'조건에 맞는 프로젝트가 없습니다. (No matching projects.)':'이 단계에 등록된 프로젝트가 없습니다. (No projects in this stage.)'}</p>}
      <div className={workflowStage==='projects'?'project-results grid grid-cols-1 gap-3':'project-results grid gap-4 md:grid-cols-2'}>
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

          if(workflowStage==='projects'){
            const subs=proj.subprojects||[]
            return (
              <article key={proj.id} className="overflow-hidden border border-slate-200 bg-white shadow-xs max-sm:!p-0">
                <h3>
                  <button type="button" onClick={()=>openProject(proj.id)} className="flex w-full items-center gap-3 bg-[#fbf8f1] px-4 py-3 text-left hover:bg-[#faf1df] focus-visible:outline-offset-[-3px]">
                    <FolderTree size={18} className="shrink-0 text-[#996813]" aria-hidden="true"/>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11px] font-medium text-[#805a15]">핵심과제 · {proj.year} · {phaseLabel(proj)}{PARTICIPATION_TYPES[proj.participationType]&&' · '+PARTICIPATION_TYPES[proj.participationType]}</span>
                      <span className="block text-[15px] font-bold leading-snug text-slate-900">{proj.title}</span>
                    </span>
                    <span className="hidden text-xs text-slate-600 sm:block">PL · {proj.pl?.name||'미지정'}</span>
                    <span className="shrink-0 text-xs font-semibold text-[#805a15]">세부 {subs.length}건</span>
                    <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-[#996813]"/>
                  </button>
                </h3>
                {subs.length>0&&<ul className="divide-y divide-slate-100">
                  {subs.map(sub=>(
                    <li key={sub.id}>
                      <button type="button" onClick={()=>openProject(proj.id,sub.id)} className="group flex min-h-11 w-full items-center gap-2 px-4 py-2 pl-7 text-left text-sm hover:bg-[#fffaf0] focus-visible:outline-offset-[-3px] sm:pl-11">
                        <FlaskConical size={15} className="shrink-0 text-[#987334]" aria-hidden="true"/>
                        <span className="min-w-0 flex-1 font-medium group-hover:underline">{sub.title||sub.englishTitle||'제목 미정'}</span>
                        <span className="hidden text-xs text-[#805a15] sm:block">연구노트</span>
                        <ChevronRight size={16} className="shrink-0 text-[#996813]" aria-hidden="true"/>
                      </button>
                    </li>
                  ))}
                </ul>}
                <details className="border-t border-slate-100 px-4 text-xs text-slate-600"
                  open={expanded.includes(proj.id)} onToggle={e=>{
                    const open=e.currentTarget.open
                    setExpanded(ids=>ids.includes(proj.id)===open?ids:open?[...ids,proj.id]:ids.filter(id=>id!==proj.id))
                  }}>
                  <summary className="cursor-pointer py-2 font-medium">과제 현황 (Overview)</summary>
                  <div className="space-y-2 pb-3">
                    <p>{roleMeta.text} · PL {proj.pl?.name||'미지정'} · 멤버 {(proj.members||[]).length}명 · 문헌 {(proj.literature||[]).length}건 · 체크리스트 {doneChecklist}/{totalChecklist} · 실적 {(proj.achievements||[]).length}건</p>
                    {proj.englishTitle&&<p>{proj.englishTitle}</p>}
                    {proj.description&&<p>{proj.description}</p>}
                    {!isSamplePreview&&<ProjectVisual project={proj} stage={stageOf(proj)}/>}
                  </div>
                </details>
              </article>
            )
          }
          return (
            <article
              key={proj.id}

              onClick={() => {
                openProject(proj.id)
              }}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-[#c89a47] hover:shadow-sm cursor-pointer"
            >
              <div>
                {/* 대분류 > 중분류 > 소분류 (연도) 경로 배지 */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#79551a] bg-[#fff8e8] border border-[#efdbac] rounded-full px-2.5 py-0.5">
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
                    {proj.pl?.name || '미지정 (Unassigned)'}
                  </span>
                  <span>
                    <strong className="text-slate-700">멤버 (Members):</strong>{' '}
                    {(proj.members || []).length}명
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>문헌 (Literature) {(proj.literature || []).length}건</span>
                    <span>
                      체크리스트 (Checklist) {doneChecklist}/{totalChecklist}
                    </span>
                    <span>실적 (Results) {(proj.achievements || []).length}건</span>
                  </div>
                  <button type="button" className="font-semibold text-[#805a15]">
                    {workflowStage==='planning'?'기획 기록 보기 (View planning notes)':'후속 성과 보기 (View follow-up results)'} →
                  </button>
                </div>
              </div>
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
  onRememberSub,
  activeNote,
  onBack,
  onUpdateProject,
  onDeleteProject,
}) {
  const role = getProjectRole(userEmail, project)
  const roleMeta = ROLE_LABEL[role]
  const canEditChecklist = canManageChecklist(role)
  const canContribute = role === 'PI' || role === 'PL' || role === 'MEMBER'

  const [lastUpdateMsg, setLastUpdateMsg] = useState('')
  const routes=useRecipients([project.pl,...(project.members||[])])
  const [copiedEmails, setCopiedEmails] = useState(false)

  // PL·멤버 수정 상태 (연구책임자 전용)
  const [editingProjectInfo,setEditingProjectInfo]=useState(false)
  const [detailSelection,setDetailSelection]=useState({id:initialMeetingSubId,create:false,revision:0,tab:initialMeetingSubId?initialSubTab:'design'})
  const visibleSubprojects=project.subprojects||[]
  const [removal,setRemoval]=useState(null)
  const [removing,setRemoving]=useState(false)
  async function approveRemoval(){
    if(!isAdmin||isSamplePreview||removing||!removal)return
    setRemoving(true)
    try{
      await deleteSubproject(removal.parent,removal.sub.id)
      if(detailSelection.id===removal.sub.id)openDetail()
      setRemoval(null)
    }catch(e){alert(e.message)}
    finally{setRemoving(false)}
  }
  const [deleting,setDeleting]=useState(false),[deletingBusy,setDeletingBusy]=useState(false)

  const reportAllowed=isAdmin||role==='PL'||role==='MEMBER'
  const projectReport=()=>{
   const subs=(project.subprojects||[]).filter(s=>isAdmin||role==='PL'||(s.participantIds||[]).includes(userUid))
   const clean={...project,subprojects:subs}
   const years=[...new Set([...Object.keys(project.annualTargets||{}),...(project.coreOutputs||[]).flatMap(o=>[o.actualDate?.slice(0,4),o.targetDate?.slice(0,4)]),...subs.flatMap(s=>(s.outputs||[]).flatMap(o=>[o.actualDate?.slice(0,4),o.targetDate?.slice(0,4)]))].filter(y=>/^\d{4}$/.test(y||'')))].sort()
   return [
    {title:'핵심 프로젝트 기본정보 (Core project information)',rows:[['항목 (Item)','내용 (Message)'],...Object.entries({과제명:project.title,영문명:project.englishTitle,개시연도:project.year,연차:project.projectYear,과제번호:project.projectNumber,지원기관:project.fundingAgency,연구기간:(project.startDate||'—')+' ~ '+(project.endDate||'—'),개요:project.description})]},
    {title:'연구 참여자 (Research team)',rows:[['역할 (Role)','이름 (Name)'],['PI',project.pi?.name||'김현욱'],['PL',project.pl?.name||'미지정 (Unassigned)'],...(project.members||[]).map(m=>['PM',m.name])]},
    {title:'세부 프로젝트 및 실험 설계 (Subprojects and experimental design)',rows:[['세부 프로젝트 (Subprojects)','연구목표 (Objective)','실험 설계 (Design)','시작일 (Start date)','목표일 (Due date)','상태 (Status)'],...subs.map(s=>[s.title,s.objective,s.design,s.startDate,s.dueDate,s.status])]},
    ...years.map(y=>({title:y+'년 목표 및 달성성과 (targets and results)',rows:[['유형 (Type)','핵심 목표 (Core targets)','세부 계획 (Detailed plan)','달성 (Achieved)','추가·초과 (Additional outputs)','달성률 (Attainment)'],...annualOutputSummary(clean,y).map(r=>[r.label,r.target,r.pipeline,r.count,r.extra,r.rate===null?'—':r.rate+'%'])]})),
    {title:'성과 계획 및 확정 실적 (Planned and confirmed outputs)',rows:[['세부 프로젝트 (Subprojects)','유형 (Type)','제목 (Title)','상태 (Status)','목표일 (Due date)','실제일 (Actual date)','식별번호 (Identifier)','증빙 (Evidence)','기여자 (Contributors)'],...[{title:'핵심 프로젝트 (Core)',outputs:project.coreOutputs},...subs].flatMap(s=>(s.outputs||[]).map(o=>[s.title,OUTPUT_TYPES[o.type]||o.type,o.title,OUTPUT_STATUS[o.status]||o.status,o.targetDate,o.actualDate,o.identifier,o.evidence,(o.contributors||[]).map(c=>c.name).join(', ')]))]},
    {title:'저장된 실험 결과 (Recorded experiments)',rows:[['세부 프로젝트 (Subprojects)','제목 (Title)','날짜 (Date)','결과 (Results)','링크 (Link)'],...subs.flatMap(s=>(s.results||[]).map(r=>[s.title,r.title,r.date,r.notes,r.url]))]}
   ]
  }
  const assignedPL=Boolean(approvedPL&&userUid&&project.pl?.uid===userUid&&project.pl?.email===userEmail)
  const canDraftDetail=Boolean(isAdmin||assignedPL)
  const canEditInfo=!isSamplePreview&&(isAdmin||assignedPL)
  const canCreateDetail=canEditInfo
  const openDetail=(id='',create=false)=>{const tab=id?'notebook':'design';onRememberSub(id,tab);setRemoval(null);setEditingProjectInfo(false);setDetailSelection(x=>({id,create,revision:x.revision+1,tab}));window.scrollTo(0,0)}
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
  const [achType, setAchType] = useState('논문 (Papers)')
  const [achTitle, setAchTitle] = useState('')
  const [achAuthors, setAchAuthors] = useState('')
  const [achVenue, setAchVenue] = useState('')
  const [achYear, setAchYear] = useState(new Date().getFullYear())
  const [achLink, setAchLink] = useState('')

  // 업데이트 기록 + 메일 알림 안내 배너 갱신 도우미
  const saveProjectUpdate = async (fields, summaryText) => {

    const recipientCount = getRecipientEmails(project,routes.address).length
    const newNoti = {
      id: `noti-${Date.now()}`,
      date: new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}),
      message: summaryText,
      recipientCount,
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
      authors: litAuthors.trim() || '연구실 등록 문헌 (Lab references)',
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
      `문헌조사 자료 "${nextLit.title}"이(가) 추가되었습니다. (Reference added.)`,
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
      `프로젝트 Google Drive RAG 폴더 주소가 업데이트되었습니다. (Drive folder updated.)`,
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
      `문헌조사의 Google Drive RAG 인덱싱 상태가 변경되었습니다. (Indexing status changed.)`,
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
        `문헌 "${lit.title}"이(가) Google Drive RAG 폴더에 직접 업로드되었습니다. (Uploaded to Drive.)`,
      )
    } catch (err) {
      alert(err?.message || 'Google Drive 업로드 중 오류가 발생했습니다. (Drive upload failed.)')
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
      date: new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}),
      title: meetTitle.trim(),
      author: userEmail || '연구실 구성원 (Lab members)',
      summary: meetSummary.trim(),
      checklist,
    }
    await saveProjectUpdate(
      { meetings: [nextMeeting, ...(project.meetings || [])] },
      `회의 결과 "${nextMeeting.title}" 및 체크리스트 ${checklist.length}건이 등록되었습니다. (Meeting and tasks saved.)`,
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
      `회의 체크리스트 진행 상태가 변경되었습니다. (Task status changed.)`,
    )
  }

  const handleAddAchievement = async (e) => {
    e.preventDefault()
    if (!achTitle.trim()) return
    const nextAch = {
      id: `ach-${Date.now()}`,
      type: achType,
      title: achTitle.trim(),
      authors: achAuthors.trim() || '경상국립대 동물생명융합학부 (GNU, Division of Animal Bioscience)',
      venue: achVenue.trim() || '-',
      year: Number(achYear) || new Date().getFullYear(),
      link: achLink.trim(),
    }
    await saveProjectUpdate(
      { achievements: [nextAch, ...(project.achievements || [])] },
      `실험실 실적 [${nextAch.type}] "${nextAch.title}"이(가) 등록되었습니다. (Output registered.)`,
    )
    setAchTitle('')
    setAchAuthors('')
    setAchVenue('')
    setAchLink('')
  }

  const handleCopyRecipients = async () => {
    const emails = getRecipientEmails(project,routes.address).join(', ')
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
  const [canGoBack,setCanGoBack]=useState(false)
  useEffect(()=>{setCanGoBack(!!history.state?.labNav?.canBack)},[project.id,detailTab,initialMeetingSubId,initialSubTab,activeNote])
  const focused=detailTab==='subprojects'&&!detailSelection.create&&visibleSubprojects.some(s=>s.id===detailSelection.id)
  return (
    <section className="space-y-5">
      {canGoBack&&<button type="button" onClick={()=>history.back()} className="inline-flex items-center gap-1 text-sm font-semibold text-[#805e26]"><ArrowLeft size={16}/>뒤로 가기 (Back)</button>}
      {focused&&<div className="flex flex-wrap items-center gap-3 text-sm">
        <button type="button" className="inline-flex items-center gap-1 font-semibold text-[#805e26]" onClick={()=>openDetail()}><FolderTree size={16}/>세부 프로젝트 목록</button>
        <span className="min-w-0 flex-1 truncate text-xs text-slate-600" title={project.title}>{project.title}</span>
      </div>}
      <details key={focused?detailSelection.id:'core'} open={!focused}>
       <summary className={focused?'cursor-pointer text-xs text-slate-600':'hidden'}>핵심 프로젝트 정보 · 관리 (Project settings)</summary>
      {reportAllowed&&!isSamplePreview&&<ReportExport title={(project.title||'핵심 프로젝트 (Core projects)')+' · 연구보고서 (Research report)'} scope="저장된 핵심 및 접근 가능한 세부 프로젝트 정보 (Saved project records); 별도 일정·회의·Drive 기록은 해당 탭에서 출력" getSections={projectReport}/>}
      {/* 상단 뒤로가기 및 과제 헤더 */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{WORKFLOW.find(([key])=>key===workflowStage)?.[1]} 단계 목록으로 (Back to stage list)</span>
          </button>

          <div className="flex items-center gap-2">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${roleMeta.style}`}
            >
              내 역할 (My role): {roleMeta.text}
            </span>
            {canEditInfo&&<button type="button" onClick={()=>{setEditingProjectInfo(true);onDetailTabChange('info')}} className="inline-flex items-center gap-1.5 workspace-button rounded-lg bg-[#8B6F3D] px-3 py-2 text-sm font-medium text-white hover:bg-[#71582E]"><Pencil className="h-4 w-4"/><span>핵심 프로젝트 정보 수정 (Edit Core Project Information)</span></button>}
            {isAdmin&&deleting&&<div role="alert" className="rounded-xl border border-red-300 bg-white p-4 text-sm">
 <p>「{project.title}」와 첨부 연구계획서, 세부 프로젝트, 연결된 회의·실험 기록과 연구노트 전체 이력을 삭제합니다. 복구할 수 없습니다. (This permanently deletes the project, attached plan, subprojects and linked meetings, experiments and notebook history.)</p>
 <button disabled={deletingBusy} className="rounded bg-red-700 p-2 text-white" onClick={async()=>{setDeletingBusy(true);try{await onDeleteProject(project.id)}catch(e){alert(e.message)}finally{setDeletingBusy(false)}}}>최종 삭제 승인 (Confirm permanent deletion)</button>
 <button disabled={deletingBusy} className="p-2" onClick={()=>setDeleting(false)}>취소 (Cancel)</button></div>}
            {isAdmin && !isSamplePreview && (
              <button
                type="button"
                onClick={()=>setDeleting(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>프로젝트 삭제 요청 (Request project deletion)</span>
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
        <p className="text-sm font-medium text-[#72582D]">{workflowStage==='projects'?'수행 단계 · 핵심 프로젝트 → 세부 프로젝트 → 실험 설계 및 결과 (Execution · Core project → Subproject → Design and results)':workflowStage==='planning'?'기획 단계 · 제안서와 관련 자료 (Planning · Proposal and references)':'종료 단계 · 후속 성과 관리 (Closed · Follow-up results)'}</p>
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
                <span lang="en" className="text-[11px] font-normal leading-snug [overflow-wrap:anywhere]">({tab.en})</span>
              </button>
            })}
          </div>
        </nav>
        {detailTab==='subprojects'&&(
        <section className="rounded-xl border border-[#E4E7EC] bg-[#F6F7F9] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="flex items-center gap-2 font-semibold text-[#72582D]"><FlaskConical className="h-4 w-4"/>세부 프로젝트 (Subprojects) <span className="text-sm tabular-nums">({(project.subprojects||[]).length})</span></h3><p className="text-xs text-slate-600">실험 설계 · 수행 · 결과 기록 (Experiment design, execution and results)</p></div><GuideButton topic="sub"/>{canDraftDetail&&<button type="button" onClick={()=>openDetail('',true)} className="workspace-button rounded-lg bg-[#8B6F3D] px-3 py-2 text-sm font-medium text-white">+ 세부 프로젝트 등록 (New Detailed Project)</button>}</div>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{visibleSubprojects.map((sub,index)=><button key={sub.id} type="button" onClick={()=>openDetail(sub.id)} className={'min-w-0 rounded-lg border p-3 text-left transition '+(detailTab==='subprojects'&&detailSelection.id===sub.id?'border-[#A6864A] bg-[#F3EBDD]':'border-[#E4E7EC] bg-white hover:border-[#A6864A]')}><span className="block text-xs text-[#8B6F3D]">SP-{String(index+1).padStart(2,'0')}</span><span className="block break-words text-sm font-semibold">{sub.title}</span>{sub.englishTitle&&<span className="block break-words text-xs text-slate-600">{sub.englishTitle}</span>}<span className="mt-2 block text-xs text-slate-600">성과 (Outputs): {(sub.outputs||[]).length} · {sub.startDate||'—'} ~ {sub.dueDate||'—'}</span></button>)}</div>
          {isAdmin&&!isSamplePreview&&visibleSubprojects.some(s=>s.id===detailSelection.id)&&<div data-no-export className="flex justify-end">
            {!removal?<button type="button" className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm text-red-700" onClick={()=>setRemoval({parent:project,sub:visibleSubprojects.find(s=>s.id===detailSelection.id)})}>세부 프로젝트 삭제 (Delete subproject)</button>:
             <div role="alert" className="w-full space-y-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
              <strong className="block break-words">{removal.parent.title} / {removal.sub.title}</strong>
              <p>이 세부 프로젝트와 성과, 회의, 연구노트 전체 이력, 실험 기록 및 연결된 실험 일정을 영구 삭제합니다. 핵심 프로젝트와 다른 세부 프로젝트는 유지됩니다. (Permanently delete this subproject, its outputs, meetings, notebook history, experiment records and linked calendar events. The parent and other subprojects will remain.)</p>
              <div className="flex flex-wrap gap-2">
               <button type="button" disabled={removing} className="rounded border bg-white px-3 py-2" onClick={()=>setRemoval(null)}>취소 (Cancel)</button>
               <button type="button" disabled={removing||removal.sub.id!==detailSelection.id||removal.parent.id!==project.id} className="rounded bg-red-700 px-3 py-2 text-white disabled:opacity-50" onClick={approveRemoval}>{removing?'삭제 중 (Deleting…)':'최종 삭제 승인 (Confirm deletion)'}</button>
              </div>
             </div>}
          </div>}
          {!visibleSubprojects.length&&<p className="text-sm">등록된 세부 프로젝트가 없습니다. (No subprojects yet.)</p>}
          {!canCreateDetail&&isAdmin&&!performanceEnabled&&<p className="text-xs text-slate-600">보안 설정 활성화 후 등록할 수 있습니다. (Registration requires access activation.)</p>}
        </section>
        )}
      </div>
      </details>

      {/* 업데이트 발생 시 즉시 메일 알림 발송 배너 */}
      {lastUpdateMsg && (
        <div className="flex flex-col gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">
              업데이트 저장 완료 (Changes saved): {lastUpdateMsg}
            </p>
            <p className="text-xs text-sky-800 mt-0.5">
              연구책임자·PL·Project Member (PI, PL and members)({getRecipientEmails(project,routes.address).length}명)에게 메일 알림을 바로 보낼 수 있습니다. (recipients can be notified by email.)
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={buildMailtoHref(project, lastUpdateMsg,routes)}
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
      {detailTab==='info'&&WORKFLOW.filter(([key])=>key!==workflowStage&&project.workflowRecords?.some(row=>row.stage===key)).map(([key,label])=><details key={key} className="rounded-xl border bg-white p-4"><summary className="cursor-pointer font-semibold">{label} 단계 기록 보기 (View stage records)</summary><WorkflowRecords project={project} stage={key} canEdit={false}/></details>)}
      {detailTab==='info'&&<details className="workspace-card rounded-xl border border-[#E4E7EC] bg-white p-4"><summary className="cursor-pointer text-sm font-medium text-[#8B6F3D]">핵심 프로젝트 참여자 및 기존 기록 (Core Project Team & Legacy Records)</summary><p className="mt-2 text-xs text-slate-600">핵심 프로젝트 참여자 지정 및 이전 기록 열람용입니다. 신규 세부 연구활동은 세부 프로젝트에서 관리하세요. (Manage new research activities within detailed projects.)</p><div className="mt-3 flex flex-wrap gap-2">{[['overview','핵심 프로젝트 참여자 (Core Project Team)'],...(workflowStage==='projects'?[['workflow','기존 수행 기록 (Legacy Workflow)']]:[]),['literature','기존 문헌 (Legacy Literature)'],['meetings','기존 회의 (Legacy Meetings)'],['achievements','기존 성과 (Legacy Outputs)']].map(([key,label])=><button key={key} type="button" onClick={()=>onDetailTabChange(key)} className="rounded-lg border border-[#E4E7EC] px-3 py-2 text-xs text-slate-600">{label}</button>)}</div></details>}
      {(detailTab==='workflow'&&workflowStage==='projects'||['overview','literature','meetings','achievements'].includes(detailTab))&&<div className="rounded-lg border border-[#E4E7EC] bg-[#F6F7F9] p-3 text-sm"><button type="button" onClick={()=>onDetailTabChange('info')} className="font-medium text-[#8B6F3D]">← 핵심 프로젝트 기본정보 (Core Project Information)</button><p className="mt-1 text-xs text-slate-600">핵심 프로젝트의 기존 기록입니다. 신규 세부 활동은 세부 프로젝트를 이용하세요. (Legacy core project records; use detailed projects for new activities.)</p></div>}
      {detailTab==='info'&&<section className="workspace-card rounded-xl border border-[#E4E7EC] bg-white p-4 space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold text-[#72582D]">핵심 프로젝트 참여자 (Core Project Team)</h3><p className="text-xs text-slate-600">세부 프로젝트의 등록 권한과 참여자 선택 기준 (Detailed project permissions and eligible participants)</p></div>{isAdmin&&!isSamplePreview&&<button type="button" onClick={()=>{setEditingTeam(true);onDetailTabChange('overview')}} className="rounded-lg border border-[#D9DEE6] px-3 py-2 text-sm text-[#8B6F3D]">참여자 지정/수정 (Edit Team)</button>}</div><div className="grid gap-2 sm:grid-cols-3"><div className="rounded-lg bg-[#F6F7F9] p-3"><p className="text-xs font-medium text-[#8B6F3D]">연구책임자 (PI)</p><p className="text-sm break-words">{project.pi?.name||'김현욱'}</p></div><div className="rounded-lg bg-[#F6F7F9] p-3"><p className="text-xs font-medium text-[#8B6F3D]">연구관리자 (PL)</p><p className="text-sm break-words">{project.pl?.uid?project.pl.name:'미지정 · 재지정 필요 (Unassigned)'}</p></div><div className="rounded-lg bg-[#F6F7F9] p-3"><p className="text-xs font-medium text-[#8B6F3D]">연구원 (PM) · {(project.members||[]).length}</p><p className="text-sm break-words">{(project.members||[]).map(m=>m.name).join(', ')||'미지정 (Unassigned)'}</p></div></div></section>}
      {detailTab === 'info' && <ProjectInfoPanel key={project.id+String(editingProjectInfo)} project={project} canEdit={canEditInfo} managePlan={isAdmin} onSave={saveProjectUpdate} initialEditing={editingProjectInfo} planEnabled={planEnabled} onCancelEdit={()=>setEditingProjectInfo(false)}/>}
      {detailTab==='info'&&isAdmin&&!isSamplePreview&&<section className="workspace-card rounded-xl border border-[#E4E7EC] bg-white p-4 space-y-2"><label className="block text-sm font-semibold text-[#72582D]">프로젝트 진행 단계 (Project stage) <span className="block text-xs font-normal text-slate-600">(Core Project Lifecycle)</span><select className="mt-2 w-full max-w-md workspace-field rounded-lg border border-[#D9DEE6] bg-white px-3 py-2 text-sm text-slate-800" value={stageOf(project)} onChange={async e=>{if(!isAdmin||isSamplePreview)return;const stage=e.target.value;if(stage===stageOf(project)||!WORKFLOW.some(([key])=>key===stage))return;if(!window.confirm(project.title+' 프로젝트를 (Move project) '+WORKFLOW.find(x=>x[0]===stage)[1]+' 단계로 옮길까요? 기존 기록은 유지됩니다. (Change stage and keep existing records?)'))return;try{await saveProjectUpdate({workflowStage:stage},'프로젝트 단계 변경 (Lifecycle updated)');onStageChange?.(stage,project.id)}catch(error){alert(error?.message||'진행 단계 변경 실패 (Lifecycle update failed)')}}}>{WORKFLOW.map(([k,ko,en])=><option key={k} value={k}>{ko} ({en})</option>)}</select></label><p className="text-xs text-slate-600">연구책임자만 변경할 수 있습니다. (PI only.) 과제가 선정되면 수행으로, 실험과 연구가 마무리되면 종료로 변경하세요. 종료 이후에도 성과 계획 및 확정 실적을 계속 등록할 수 있습니다. (Closing a project does not lock research outputs.)</p></section>}
      {['annual','subprojects'].includes(detailTab)&&isAdmin&&!performanceEnabled&&<p role="note" className="rounded-lg bg-[#F3EBDD] p-3 text-sm">연구성과 및 실험자료 저장은 연구실원 승인·보안 규칙 활성화 후 가능합니다. (Activate access controls before saving research outputs and experimental data.)</p>}
      {detailTab==='annual'&&<AnnualPerformance key={project.id} project={project} canEdit={canEditInfo} onSave={saveProjectUpdate}/>}
      {detailTab==='annual'&&<CoreOutputPlans key={'core-'+project.id} project={project} canEdit={isAdmin&&!isSamplePreview} onSave={saveProjectUpdate}/>}
      {detailTab==='subprojects'&&<Subprojects activeNote={activeNote} key={project.id+'-'+detailSelection.revision} onRememberSub={onRememberSub} initialSelection={detailSelection.id} initialTab={initialMeetingSubId===detailSelection.id?initialSubTab:detailSelection.tab||'notebook'} initialCreate={detailSelection.create} hideList={true} meetingManage={!isSamplePreview&&((isAdmin&&performanceEnabled)||assignedPL)} meetingMember={!isSamplePreview&&approvedMember} meetingPreview={isSamplePreview} userUid={userUid} allowIncomplete={isAdmin&&!isSamplePreview} canDraft={canDraftDetail} onRegistered={id=>setDetailSelection(x=>({...x,id,create:false}))} project={project} directory={directory} canEditDetails={canEditInfo} canEdit={isAdmin&&!isSamplePreview} canConfirm={isAdmin&&!isSamplePreview} canCreate={canCreateDetail} onCreate={sub=>onCreateSubproject(project.id,sub)} onSave={saveProjectUpdate}/>}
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
                  {editingTeam ? '닫기 (Close)' : 'PI · PL · PM 지정/수정 (Assign or edit PI, PL and PM)'}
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
                    {project.pl?.name || '미지정 (Unassigned)'}{' '}
                    {project.pl?.email && (
                      <span className="text-xs text-slate-500">
                        ({project.pl.email})
                      </span>
                    )}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="text-xs font-semibold text-slate-600 mb-1.5">
                    Project Members ({(project.members || []).length}명) (people)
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
                {!routes.ready&&<small> 주소 확인 중 (Loading…)</small>}{routes.failed&&<small>{deliveryWarning}</small>}
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!routes.ready} onClick={handleCopyRecipients}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {copiedEmails ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>복사됨 (Copied)</span>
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
                    project.notifications?.[0]?.message || '과제 현황을 확인해 주세요. (Please check the project status.)',routes,
                  )}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>전체 메일 발송 (Email All)</span>
                </a>
              </div>
            </div>

            <p className="text-xs text-slate-500">
              문헌조사, 회의록, 체크리스트, 실험실 실적이 추가되면 연구책임자·PL·Project Member에게 메일 알림을 보낼 수 있습니다. (Notify the PI, PL and members by email when references, minutes, tasks or results are added.)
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
                      <span>수신 (Recipients): {n.recipientCount??(n.recipients || []).length}명</span>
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
                    문헌조사를 RAG용 마크다운(.md)으로 내려받거나 연결된 Google Drive 폴더에 저장해 AI 검색(NotebookLM·Gemini 등)에 활용하세요. (Download literature as Markdown or save to Drive for AI search.)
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
                    {editingDriveFolder ? '닫기 (Close)' : 'Drive 폴더 설정 (Drive folder settings)'}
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
                      RAG 상태 (RAG status): {displayTerm(opt)}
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
                              ? '클릭하여 RAG 상태 전환 (Click to change RAG status)'
                              : '연구책임자·PL만 상태 변경 가능 (Only PI and PL can change status.)'
                          }
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            RAG_STATUS_BADGE[ragStatus] ||
                            RAG_STATUS_BADGE['미업로드']
                          } ${canEditChecklist ? 'cursor-pointer hover:opacity-80' : ''}`}
                        >
                          RAG: {displayTerm(ragStatus)}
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
                                ? '업로드 중... (Uploading…)'
                                : 'Drive 직접 업로드 (Upload to Drive)'}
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
                체크리스트 설정 및 완료 체크 권한은 (Only the following roles can manage checklists) <strong>연구책임자(PI)</strong>와 (and) <strong>Project Leader(PL)</strong>에게만 부여됩니다.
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
                      {meet.date} · 작성 (Author): {meet.author}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 whitespace-pre-line">
                    {meet.summary}
                  </p>

                  {/* 체크리스트 영역 */}
                  {(meet.checklist || []).length > 0 && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
                      <div className="text-xs font-bold text-slate-700">
                        후속 조치 체크리스트 (Follow-up tasks) (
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
                  {displayTerm(t)}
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
                      {displayTerm(t)}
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
                        {displayTerm(ach.type)}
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



