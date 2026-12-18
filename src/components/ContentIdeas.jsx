import { useMemo, useState } from 'react'
import {
  Plus,
  Pencil,
  Trash2,
  Copy,
  Check,
  Search,
  Sparkles,
  AlertCircle,
  X,
  KeyRound,
  Wand2,
} from 'lucide-react'
import { IDEA_TYPES, IDEA_STATUSES } from '../data/sampleData'
import {
  generateContentDraftWithGemini,
  GEMINI_TEXT_MODEL,
} from '../services/geminiService'

const AI_PRESETS = [
  {
    id: 'abstract',
    label: '학술 초록 요약',
    defaultTopic: '선택한 연구의 배경, 방법, 핵심 결과 및 학술적 시사점을 구조화해 요약해 주세요.',
  },
  {
    id: 'rnd',
    label: 'R&D 과제 아이디어',
    defaultTopic: '국가 R&D 또는 산학협력 신규 과제 제안용 연구 목표, 차별성, 기대효과 아이디어를 작성해 주세요.',
  },
  {
    id: 'lecture',
    label: '강의 도입부 초고',
    defaultTopic: '학부생이 흥미를 느낄 수 있는 5분 분량의 강의 오프닝 스토리와 핵심 질문을 작성해 주세요.',
  },
]

const STATUS_BADGE_STYLE = {
  초고: 'bg-amber-50 text-amber-800 border-amber-200',
  검토중: 'bg-sky-50 text-sky-800 border-sky-200',
  완료: 'bg-emerald-50 text-emerald-800 border-emerald-200',
}

// 콘텐츠 아이디어 및 초고 관리 화면 (열람은 누구나, 작성·수정·삭제는 관리자만 가능)
export default function ContentIdeas({
  ideas,
  archiveItems,
  isAdmin,
  isSamplePreview,
  hasGeminiKey,
  onOpenKeyModal,
  onAddIdea,
  onUpdateIdea,
  onDeleteIdea,
}) {
  const [selectedType, setSelectedType] = useState('전체')
  const [searchQuery, setSearchQuery] = useState('')
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [copiedId, setCopiedId] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  // 작성/수정 폼 상태
  const [title, setTitle] = useState('')
  const [type, setType] = useState('논문 요약')
  const [status, setStatus] = useState('초고')
  const [targetAudience, setTargetAudience] = useState('')
  const [relatedArchiveTitle, setRelatedArchiveTitle] = useState('')
  const [draft, setDraft] = useState('')
  const [formError, setFormError] = useState('')

  // 관리자 전용 Gemini AI 초고 생성 상태
  const [aiPreset, setAiPreset] = useState(AI_PRESETS[0].label)
  const [aiArchiveId, setAiArchiveId] = useState('')
  const [aiTopic, setAiTopic] = useState('')
  const [aiGenerating, setAiGenerating] = useState(false)
  const [aiError, setAiError] = useState('')

  const filteredIdeas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return ideas.filter((item) => {
      const matchesType = selectedType === '전체' || item.type === selectedType
      const matchesQuery =
        !q ||
        (item.title || '').toLowerCase().includes(q) ||
        (item.draft || '').toLowerCase().includes(q) ||
        (item.targetAudience || '').toLowerCase().includes(q)
      return matchesType && matchesQuery
    })
  }, [ideas, selectedType, searchQuery])

  const openCreateForm = () => {
    setEditingId(null)
    setTitle('')
    setType('논문 요약')
    setStatus('초고')
    setTargetAudience('')
    setRelatedArchiveTitle('')
    setDraft('')
    setFormError('')
    setIsFormOpen(true)
  }

  const openEditForm = (item) => {
    setEditingId(item.id)
    setTitle(item.title)
    setType(item.type)
    setStatus(item.status)
    setTargetAudience(item.targetAudience)
    setRelatedArchiveTitle(item.relatedArchiveTitle || '')
    setDraft(item.draft)
    setFormError('')
    setIsFormOpen(true)
  }

  const closeForm = () => {
    setIsFormOpen(false)
    setEditingId(null)
    setFormError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!isAdmin) {
      setFormError('관리자 계정으로 로그인한 경우에만 저장할 수 있습니다.')
      return
    }
    if (!title.trim() || !draft.trim()) {
      setFormError('제목과 초고 본문을 모두 입력해 주세요.')
      return
    }

    const today = new Date().toISOString().slice(0, 10)
    const payload = {
      title: title.trim(),
      type,
      status,
      targetAudience: targetAudience.trim() || '학부생 및 연구실 구성원',
      relatedArchiveTitle: relatedArchiveTitle.trim(),
      draft: draft.trim(),
      updatedAt: today,
    }

    try {
      setSubmitting(true)
      setFormError('')
      if (editingId) {
        await onUpdateIdea(editingId, payload)
      } else {
        await onAddIdea(payload)
      }
      closeForm()
    } catch {
      // 상위 App.jsx에서 한국어 오류 배너로 안내
    } finally {
      setSubmitting(false)
    }
  }

  const handleCopyDraft = async (item) => {
    try {
      await navigator.clipboard.writeText(`${item.title}\n\n${item.draft}`)
      setCopiedId(item.id)
      setTimeout(() => setCopiedId(null), 1800)
    } catch {
      // 클립보드 권한이 없는 환경에서도 앱이 멈추지 않도록 무시
    }
  }

  // 관리자 전용: gemini-3.5-flash-lite 로 초고 생성 후 편집 폼에 자동 채우기
  const handleGenerateWithAI = async (e) => {
    e.preventDefault()
    if (!isAdmin || aiGenerating) return

    const selectedArchive =
      archiveItems.find((a) => a.id === aiArchiveId) || null

    if (!selectedArchive && !aiTopic.trim()) {
      setAiError('기존 연구 자료를 선택하거나 연구 주제를 직접 입력해 주세요.')
      return
    }

    try {
      setAiGenerating(true)
      setAiError('')
      const generated = await generateContentDraftWithGemini({
        presetType: aiPreset,
        topic: aiTopic,
        archiveItem: selectedArchive,
      })

      setEditingId(null)
      setTitle(generated.title)
      setType(IDEA_TYPES.includes(generated.type) ? generated.type : '콘텐츠 아이디어')
      setStatus('초고')
      setTargetAudience(generated.targetAudience)
      setRelatedArchiveTitle(selectedArchive ? selectedArchive.title : '')
      setDraft(generated.draft)
      setFormError('')
      setIsFormOpen(true)
    } catch (err) {
      setAiError(err?.message || 'AI 초고 생성 중 오류가 발생했습니다.')
    } finally {
      setAiGenerating(false)
    }
  }

  return (
    <section className="space-y-6">
      {/* 상단 컨트롤 영역 */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              콘텐츠 아이디어 &amp; 초고 관리
            </h2>
            <p className="text-sm text-slate-500">
              연구 자료를 바탕으로 논문 요약, 세미나 노트, 산학협력 제안 초고를 작성하고 관리합니다.
            </p>
          </div>

          {/* 관리자 로그인 시에만 새 초고 작성 버튼 노출 */}
          {isAdmin && (
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 transition shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>새 아이디어 · 초고 작성</span>
            </button>
          )}
        </div>

        {/* 검색 및 유형 드롭다운 필터 */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="아이디어 제목, 본문, 대상 독자로 검색..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-10 pr-4 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-800 focus:border-emerald-600 focus:bg-white focus:outline-none"
          >
            {['전체', ...IDEA_TYPES].map((t) => (
              <option key={t} value={t}>
                유형: {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 관리자 전용 Gemini AI 초고 생성기 (비관리자에게는 미노출) */}
      {isAdmin && (
        <form
          onSubmit={handleGenerateWithAI}
          className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 shadow-xs space-y-4"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Wand2 className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-emerald-950">
                  AI 초고 자동 생성 ({GEMINI_TEXT_MODEL}) · 관리자 전용
                </h3>
                <p className="text-xs text-emerald-800 mt-0.5">
                  연구 자료나 주제를 고르면 AI가 초고를 작성해 아래 편집창에 띄워줍니다. 검토 후 버튼 한 번으로 Firestore에 저장하세요.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenKeyModal}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold shrink-0 cursor-pointer ${
                hasGeminiKey
                  ? 'border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'
                  : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>
                {hasGeminiKey ? 'Gemini 키 등록됨 (변경)' : 'Gemini API 키 설정 필요'}
              </span>
            </button>
          </div>

          {aiError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{aiError}</span>
            </div>
          )}

          {/* 프리셋 버튼 3종 */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-emerald-900">
              빠른 프리셋:
            </span>
            {AI_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setAiPreset(preset.label)
                  if (!aiTopic.trim()) setAiTopic(preset.defaultTopic)
                }}
                className={`rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
                  aiPreset === preset.label
                    ? 'bg-emerald-700 text-white'
                    : 'bg-white text-emerald-900 border border-emerald-200 hover:bg-emerald-100'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                기존 연구 아카이브 자료 선택 (선택)
              </label>
              <select
                value={aiArchiveId}
                onChange={(e) => setAiArchiveId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              >
                <option value="">선택 안 함 (주제 직접 입력)</option>
                {archiveItems.map((res) => (
                  <option key={res.id} value={res.id}>
                    [{res.category}] {res.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                연구 주제 또는 작성 요청사항
              </label>
              <input
                type="text"
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
                placeholder="예: 동애등에 대체사료의 장내 미생물 개선 효과 강의 도입부"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={aiGenerating}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              <span>
                {aiGenerating
                  ? 'Gemini가 초고를 작성 중입니다...'
                  : `${aiPreset} 초고 생성`}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* 작성 / 수정 폼 (관리자 전용) */}
      {isAdmin && isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">
              {editingId ? '초고 수정하기' : '새 콘텐츠 아이디어 · 초고 작성'}
            </h3>
            <button
              type="button"
              onClick={closeForm}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              aria-label="닫기"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {formError && (
            <div className="flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 border border-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                제목 *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="예: [세미나 노트] 대체사료 급여 시 장내 미생물 변화 요약"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                유형
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              >
                {IDEA_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                진행 상태
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              >
                {IDEA_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                대상 독자
              </label>
              <input
                type="text"
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                placeholder="예: 학부생, 사료기업 담당자"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                연관 연구 자료 (선택)
              </label>
              <select
                value={relatedArchiveTitle}
                onChange={(e) => setRelatedArchiveTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              >
                <option value="">선택 안 함</option>
                {archiveItems.map((res) => (
                  <option key={res.id} value={res.title}>
                    {res.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                초고 본문 (텍스트 / 마크다운) *
              </label>
              <textarea
                rows={6}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="핵심 아이디어, 목차, 요약 내용을 자유롭게 작성해 보세요..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm leading-relaxed focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={closeForm}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-emerald-700 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              {submitting
                ? '저장 중...'
                : editingId
                  ? 'Firestore 수정 저장'
                  : 'Firestore에 저장'}
            </button>
          </div>
        </form>
      )}

      {/* 아이디어 / 초고 목록 */}
      {filteredIdeas.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Sparkles className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            표시할 아이디어·초고가 없습니다
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            검색어를 비우거나 관리자 로그인 후 새 초고를 작성해 보세요.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredIdeas.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-emerald-300"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      {item.type}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        STATUS_BADGE_STYLE[item.status] ||
                        'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {item.status}
                    </span>
                    <span className="text-xs text-slate-400">
                      수정일: {item.updatedAt}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="text-xs text-slate-500">
                    대상 독자:{' '}
                    <span className="font-medium text-slate-700">
                      {item.targetAudience}
                    </span>
                    {item.relatedArchiveTitle && (
                      <>
                        {' · '}참고 연구:{' '}
                        <span className="font-medium text-emerald-700">
                          {item.relatedArchiveTitle}
                        </span>
                      </>
                    )}
                  </p>
                </div>

                {/* 복사 버튼 (누구나) + 수정/삭제 버튼 (관리자 전용) */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopyDraft(item)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    title="본문 복사"
                  >
                    {copiedId === item.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span>복사됨</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>복사</span>
                      </>
                    )}
                  </button>

                  {isAdmin && !isSamplePreview && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditForm(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>수정</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteIdea(item.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>삭제</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              <pre className="mt-4 whitespace-pre-wrap rounded-xl bg-slate-50 p-4 font-sans text-sm leading-relaxed text-slate-800 border border-slate-100">
                {item.draft}
              </pre>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

