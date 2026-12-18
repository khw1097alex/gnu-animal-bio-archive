import { useMemo, useState } from 'react'
import {
  FolderTree,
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
  MAJOR_CATEGORIES,
  MIDDLE_PRESETS_BY_MAJOR,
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

const ROLE_LABEL = {
  PI: { text: '연구책임자 (Principal Investigator · PI)', style: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  PL: { text: '연구관리자 (Project Leader · PL)', style: 'bg-sky-100 text-sky-800 border-sky-200' },
  PM: { text: '연구원 (Project Member · PM)', style: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  VISITOR: { text: '열람 전용', style: 'bg-slate-100 text-slate-600 border-slate-200' },
}

const ACHIEVEMENT_BADGE = {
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

// 프로젝트 참여자(연구책임자 + PL + Project Member) 전체 이메일 목록 추출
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
  const subject = `[연구실 알림] ${project.title} (${project.minorCategory} · ${project.year}) 업데이트`
  const body = [
    `경상국립대학교 동물생명융합학부 연구 프로젝트 업데이트 안내입니다.`,
    ``,
    `- 분류 체계: ${project.majorCategory} > ${project.middleCategory} > ${project.minorCategory} (${project.year})`,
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
  userEmail,
  researchRole,
  isAdmin,
  isSamplePreview,
  onAddProject,
  onUpdateProject,
  onDeleteProject,
}) {
  // 3단 분류 필터 상태
  const [selectedMajor, setSelectedMajor] = useState('전체')
  const [selectedMiddle, setSelectedMiddle] = useState('전체')
  const [selectedMinor, setSelectedMinor] = useState('전체')

  // 선택된 프로젝트 상세 보기 ID 및 내부 탭
  const [selectedProjectId, setSelectedProjectId] = useState(null)
  const [detailTab, setDetailTab] = useState('overview') // 'overview' | 'literature' | 'meetings' | 'achievements'

  // 새 프로젝트 생성 폼 (연구책임자 전용)
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [newMajor, setNewMajor] = useState(MAJOR_CATEGORIES[0])
  const [newMiddleSelect, setNewMiddleSelect] = useState(
    MIDDLE_PRESETS_BY_MAJOR[MAJOR_CATEGORIES[0]][0],
  )
  const [newMiddleCustom, setNewMiddleCustom] = useState('')
  const [newMinor, setNewMinor] = useState('')
  const [newYear, setNewYear] = useState(new Date().getFullYear())
  const [newTitle, setNewTitle] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [newPlName, setNewPlName] = useState('')
  const [newPlEmail, setNewPlEmail] = useState('')
  const [newMembersText, setNewMembersText] = useState('')
  const [createError, setCreateError] = useState('')
  const [saving, setSaving] = useState(false)

  // 대분류(고정 5종) -> 중분류 -> 소분류(연도) 목록 동적 추출
  const majorOptions = useMemo(() => {
    const set = new Set([
      ...MAJOR_CATEGORIES,
      ...projects.map((p) => p.majorCategory).filter(Boolean),
    ])
    return ['전체', ...Array.from(set)]
  }, [projects])

  const middleOptions = useMemo(() => {
    const filtered =
      selectedMajor === '전체'
        ? projects
        : projects.filter((p) => p.majorCategory === selectedMajor)
    const set = new Set(filtered.map((p) => p.middleCategory).filter(Boolean))
    return ['전체', ...Array.from(set)]
  }, [projects, selectedMajor])

  const minorOptions = useMemo(() => {
    const filtered = projects.filter((p) => {
      const okMajor = selectedMajor === '전체' || p.majorCategory === selectedMajor
      const okMiddle =
        selectedMiddle === '전체' || p.middleCategory === selectedMiddle
      return okMajor && okMiddle
    })
    const set = new Set(
      filtered.map((p) => `${p.minorCategory} (${p.year})`).filter(Boolean),
    )
    return ['전체', ...Array.from(set)]
  }, [projects, selectedMajor, selectedMiddle])

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      const okMajor = selectedMajor === '전체' || p.majorCategory === selectedMajor
      const okMiddle =
        selectedMiddle === '전체' || p.middleCategory === selectedMiddle
      const minorLabel = `${p.minorCategory} (${p.year})`
      const okMinor = selectedMinor === '전체' || minorLabel === selectedMinor
      return okMajor && okMiddle && okMinor
    })
  }, [projects, selectedMajor, selectedMiddle, selectedMinor])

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

  // 줄바꿈 텍스트("이름, 이메일")를 멤버 배열로 파싱
  const parseMembersText = (text) => {
    return text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [namePart, emailPart] = line.split(',').map((s) => s.trim())
        return {
          name: namePart || emailPart || '연구원',
          email: emailPart || namePart || '',
        }
      })
      .filter((m) => m.email)
  }

  const handleCreateSubmit = async (e) => {
    e.preventDefault()
    if (!isAdmin) return
    const resolvedMiddle =
      newMiddleSelect === '__custom__'
        ? newMiddleCustom.trim()
        : newMiddleSelect
    if (
      !newMajor.trim() ||
      !resolvedMiddle ||
      !newMinor.trim() ||
      !newTitle.trim()
    ) {
      setCreateError('대분류, 중분류, 소분류, 과제명은 필수 입력 항목입니다.')
      return
    }
    try {
      setSaving(true)
      setCreateError('')
      await onAddProject({
        majorCategory: newMajor.trim(),
        middleCategory: resolvedMiddle,
        minorCategory: newMinor.trim(),
        year: Number(newYear) || new Date().getFullYear(),
        title: newTitle.trim(),
        description: newDesc.trim(),
        pl: {
          name: newPlName.trim() || '미지정',
          email: newPlEmail.trim(),
        },
        members: parseMembersText(newMembersText),
        literature: [],
        meetings: [],
        achievements: [],
        notifications: [],
      })
      setNewMajor(MAJOR_CATEGORIES[0])
      setNewMiddleSelect(MIDDLE_PRESETS_BY_MAJOR[MAJOR_CATEGORIES[0]][0])
      setNewMiddleCustom('')
      setNewMinor('')
      setNewTitle('')
      setNewDesc('')
      setNewPlName('')
      setNewPlEmail('')
      setNewMembersText('')
      setShowCreateForm(false)
    } catch {
      // 상위 App.jsx에서 오류 배너 표시
    } finally {
      setSaving(false)
    }
  }

  // 상세 뷰 렌더링
  if (selectedProject) {
    return (
      <ProjectDetailView
        project={selectedProject}
        userEmail={userEmail}
        researchRole={researchRole}
        isAdmin={isAdmin}
        isSamplePreview={isSamplePreview}
        detailTab={detailTab}
        onDetailTabChange={setDetailTab}
        onBack={() => setSelectedProjectId(null)}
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
                연구 분류 체계 및 프로젝트 관리 (Research Classification & Project Management)
              </h2>
            </div>
            <p className="text-sm text-slate-500 mt-0.5">
              대분류 → 중분류 → 소분류(연도) 체계로 과제를 탐색하고, 문헌조사·회의 체크리스트·실험실 실적을 관리합니다. (Browse project categories, literature, meeting checklists and research outputs.)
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
                  <span>새 연구 프로젝트 등록 (New Project)</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* 새 연구 프로젝트 생성 폼 (연구책임자 전용) */}
        {isAdmin && showCreateForm && (
          <form
            onSubmit={handleCreateSubmit}
            className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3"
          >
            <div className="text-sm font-semibold text-emerald-900">
              새 연구 프로젝트 생성 (연구책임자 전용) (Create Project — PI Only)
            </div>
            {createError && (
              <div className="flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 border border-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-4">
              <select
                value={newMajor}
                onChange={(e) => {
                  const val = e.target.value
                  setNewMajor(val)
                  const presets = MIDDLE_PRESETS_BY_MAJOR[val] || []
                  setNewMiddleSelect(presets[0] || '__custom__')
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              >
                {MAJOR_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    대분류: {cat}
                  </option>
                ))}
              </select>

              <select
                value={newMiddleSelect}
                onChange={(e) => setNewMiddleSelect(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              >
                {(MIDDLE_PRESETS_BY_MAJOR[newMajor] || []).map((mid) => (
                  <option key={mid} value={mid}>
                    중분류: {mid}
                  </option>
                ))}
                <option value="__custom__">중분류 직접 입력... (Custom Subcategory)</option>
              </select>

              {newMiddleSelect === '__custom__' && (
                <input
                  type="text"
                  placeholder="중분류 직접 입력 * (Custom Subcategory)"
                  value={newMiddleCustom}
                  onChange={(e) => setNewMiddleCustom(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              )}

              <input
                type="text"
                placeholder="소분류 * (예: 동애등에 사료화) (Specific Topic)"
                value={newMinor}
                onChange={(e) => setNewMinor(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
              <select
                value={newYear}
                onChange={(e) => setNewYear(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              >
                {YEAR_OPTIONS.map((y) => (
                  <option key={y} value={y}>
                    {y}년
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="연구 과제명 * (Project Title)"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none sm:col-span-4"
              />
              <textarea
                rows={2}
                placeholder="과제 개요 및 목표 (Overview and Objectives)"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none sm:col-span-4"
              />
              <input
                type="text"
                placeholder="PL 이름 (예: 박지훈) (Project Leader Name)"
                value={newPlName}
                onChange={(e) => setNewPlName(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none sm:col-span-2"
              />
              <input
                type="email"
                placeholder="PL Google 이메일 (체크리스트 권한 부여) (PL Google Email)"
                value={newPlEmail}
                onChange={(e) => setNewPlEmail(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none sm:col-span-2"
              />
              <textarea
                rows={2}
                placeholder="Project Member (한 줄에 한 명씩: 이름, 이메일) (One member per line: name, email)"
                value={newMembersText}
                onChange={(e) => setNewMembersText(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none sm:col-span-4"
              />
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
                {saving ? '저장 중 (Saving)...' : '프로젝트 생성 (Create Project)'}
              </button>
            </div>
          </form>
        )}

        {/* 3단 분류 체계 + 과제 바로가기 드롭다운 필터 */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 pt-1">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">
              1단계 · 대분류 (Step 1: Major Category)
            </label>
            <select
              value={selectedMajor}
              onChange={(e) => handleMajorChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
            >
              {majorOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">
              2단계 · 중분류 (Step 2: Subcategory)
            </label>
            <select
              value={selectedMiddle}
              onChange={(e) => handleMiddleChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
            >
              {middleOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">
              3단계 · 소분류 (연도) (Step 3: Topic / Year)
            </label>
            <select
              value={selectedMinor}
              onChange={(e) => setSelectedMinor(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
            >
              {minorOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-emerald-700">
              과제 바로 열기 (선택) (Open Project)
            </label>
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) {
                  setSelectedProjectId(e.target.value)
                  setDetailTab('overview')
                }
              }}
              className="w-full rounded-xl border border-emerald-300 bg-emerald-50/50 px-3 py-2 text-sm text-emerald-950 focus:border-emerald-600 focus:bg-white focus:outline-none"
            >
              <option value="">과제를 선택해 바로 이동... (Select Project)</option>
              {filteredProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.majorCategory}] {p.title} ({p.year})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 프로젝트 카드 목록 */}
      <div className="grid gap-4 md:grid-cols-2">
        {filteredProjects.map((proj) => {
          const role = getProjectRole(userEmail, proj, researchRole)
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
              onClick={() => {
                setSelectedProjectId(proj.id)
                setDetailTab('overview')
              }}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-emerald-400 hover:shadow-sm cursor-pointer"
            >
              <div>
                {/* 대분류 > 중분류 > 소분류 (연도) 경로 배지 */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-full px-2.5 py-0.5">
                    {proj.majorCategory} &gt; {proj.middleCategory} &gt;{' '}
                    {proj.minorCategory} ({proj.year})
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
                <p className="mt-1.5 text-sm text-slate-600 line-clamp-2">
                  {proj.description}
                </p>
              </div>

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
                  <span className="font-semibold text-emerald-700">
                    상세 보기 →
                  </span>
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}

// 개별 연구 프로젝트 상세 화면 (참여자·메일알림 / 문헌조사 / 회의·체크리스트 / 실험실 실적)
function ProjectDetailView({
  project,
  userEmail,
  researchRole,
  isAdmin,
  isSamplePreview,
  detailTab,
  onDetailTabChange,
  onBack,
  onUpdateProject,
  onDeleteProject,
}) {
  const role = getProjectRole(userEmail, project, researchRole)
  const roleMeta = ROLE_LABEL[role]
  const canEditChecklist = canManageChecklist(role)
  const canContribute = role === 'PI' || role === 'PL'

  const [lastUpdateMsg, setLastUpdateMsg] = useState('')
  const [copiedEmails, setCopiedEmails] = useState(false)

  // PL·멤버 수정 상태 (연구책임자 전용)
  const [editingTeam, setEditingTeam] = useState(false)
  const [plName, setPlName] = useState(project.pl?.name || '')
  const [plEmail, setPlEmail] = useState(project.pl?.email || '')
  const [membersText, setMembersText] = useState(
    (project.members || []).map((m) => `${m.name}, ${m.email}`).join('\n'),
  )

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
    if (!isAdmin) return
    const parsedMembers = membersText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [n, em] = line.split(',').map((s) => s.trim())
        return { name: n || em || '연구원', email: em || n || '' }
      })
      .filter((m) => m.email)

    await saveProjectUpdate(
      {
        pl: { name: plName.trim() || '미지정', email: plEmail.trim() },
        members: parsedMembers,
      },
      `PL(${plName.trim() || '미지정'}) 및 Project Member(${parsedMembers.length}명)가 변경되었습니다.`,
    )
    setEditingTeam(false)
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
      {/* 상단 뒤로가기 및 과제 헤더 */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>연구 분류 목록으로 (Back to Projects)</span>
          </button>

          <div className="flex items-center gap-2">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${roleMeta.style}`}
            >
              내 역할: {roleMeta.text}
            </span>
            {isAdmin && !isSamplePreview && (
              <button
                type="button"
                onClick={() => onDeleteProject(project.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>과제 삭제 (Delete Project)</span>
              </button>
            )}
          </div>
        </div>

        <div className="text-xs font-semibold text-emerald-700">
          {project.majorCategory} &gt; {project.middleCategory} &gt;{' '}
          {project.minorCategory} ({project.year})
        </div>
        <h2 className="text-xl font-bold text-slate-900">{project.title}</h2>
        <p className="text-sm text-slate-600">{project.description}</p>

        {/* 프로젝트 내부 기능 선택 (드롭다운 + 빠른 탭) */}
        <div className="flex flex-col gap-3 pt-2 border-t border-slate-100 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-500 shrink-0">
              기능 선택:
            </label>
            <select
              value={detailTab}
              onChange={(e) => onDetailTabChange(e.target.value)}
              className="rounded-xl border border-emerald-300 bg-emerald-50/50 px-3 py-2 text-xs font-semibold text-emerald-950 focus:border-emerald-600 focus:outline-none"
            >
              <option value="overview">1. 참여자(PL·멤버) · 메일 알림 (Team & Alerts)</option>
              <option value="literature">
                2. 문헌조사 보관함 (Literature) ({(project.literature || []).length}건)
              </option>
              <option value="meetings">
                3. 회의 결과 · 체크리스트 (Meetings & Tasks) ({(project.meetings || []).length}건)
              </option>
              <option value="achievements">
                4. 실험실 실적 (Outputs) ({(project.achievements || []).length}건)
              </option>
            </select>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'overview', label: '참여자 · 알림 (Team & Alerts)', icon: Users },
              {
                id: 'literature',
                label: `문헌조사 (Literature) (${(project.literature || []).length})`,
                icon: BookMarked,
              },
              {
                id: 'meetings',
                label: `회의 · 체크리스트 (Meetings & Tasks) (${(project.meetings || []).length})`,
                icon: ClipboardCheck,
              },
              {
                id: 'achievements',
                label: `실험실 실적 (Outputs) (${(project.achievements || []).length})`,
                icon: Award,
              },
            ].map((tab) => {
              const Icon = tab.icon
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onDetailTabChange(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    detailTab === tab.id
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              )
            })}
          </div>
        </div>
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
                  {editingTeam ? '닫기' : 'PL · 멤버 지정/수정'}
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
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Project Leader (PL) 이름
                  </label>
                  <input
                    type="text"
                    value={plName}
                    onChange={(e) => setPlName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Project Leader (PL) Google 이메일
                  </label>
                  <input
                    type="email"
                    value={plEmail}
                    onChange={(e) => setPlEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Project Members (한 줄에 한 명: 이름, 이메일)
                  </label>
                  <textarea
                    rows={4}
                    value={membersText}
                    onChange={(e) => setMembersText(e.target.value)}
                    placeholder="홍길동, member@gnu.ac.kr"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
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
                    김현욱 교수 ({ADMIN_EMAILS[0]})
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
                        `${project.year}_${project.minorCategory}_문헌조사_RAG종합.md`,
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
                실험실 실적 등록 (특허 · 학술대회발표 · 논문) (Register Research Output)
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
