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
} from 'lucide-react'
import { IDEA_TYPES, IDEA_STATUSES } from '../data/sampleData'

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

        {/* 검색 및 유형 필터 */}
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
          <div className="flex flex-wrap gap-1.5">
            {['전체', ...IDEA_TYPES].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setSelectedType(t)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                  selectedType === t
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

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

