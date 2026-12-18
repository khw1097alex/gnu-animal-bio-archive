import { useMemo, useState } from 'react'
import {
  Search,
  ExternalLink,
  Tag,
  RotateCcw,
  FileText,
  AlertCircle,
  Plus,
  X,
  Trash2,
} from 'lucide-react'
import { RESEARCH_CATEGORIES } from '../data/sampleData'

// 외부 링크가 http:// 또는 https:// 로 시작하는 올바른 주소인지 확인하는 함수
function isValidExternalUrl(url) {
  if (!url || typeof url !== 'string') return false
  try {
    const parsed = new URL(url.trim())
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

// 연구 자료 아카이브 목록, 검색, 태그 필터 화면 (관리자만 등록·삭제 가능)
export default function ResearchArchive({
  items,
  isAdmin,
  isSamplePreview,
  onAddItem,
  onDeleteItem,
}) {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('전체')
  const [selectedTag, setSelectedTag] = useState('')
  const [showAddForm, setShowAddForm] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // 새 연구 자료 추가 폼 상태
  const [newTitle, setNewTitle] = useState('')
  const [newCategory, setNewCategory] = useState('대체사료')
  const [newAuthors, setNewAuthors] = useState('')
  const [newJournal, setNewJournal] = useState('')
  const [newTags, setNewTags] = useState('')
  const [newLink, setNewLink] = useState('')
  const [newSummary, setNewSummary] = useState('')
  const [formError, setFormError] = useState('')

  // 전체 자료에서 중복 없는 태그 목록 추출
  const allTags = useMemo(() => {
    const tagSet = new Set()
    items.forEach((item) => {
      ;(item.tags || []).forEach((tag) => tagSet.add(tag))
    })
    return Array.from(tagSet)
  }, [items])

  // 검색어, 카테고리, 태그 조건에 맞는 연구 자료만 필터링
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return items.filter((item) => {
      const matchesCategory =
        selectedCategory === '전체' || item.category === selectedCategory
      const matchesTag = !selectedTag || (item.tags || []).includes(selectedTag)
      const matchesQuery =
        !q ||
        (item.title || '').toLowerCase().includes(q) ||
        (item.summary || '').toLowerCase().includes(q) ||
        (item.authors || '').toLowerCase().includes(q) ||
        (item.journal || '').toLowerCase().includes(q) ||
        (item.tags || []).some((t) => t.toLowerCase().includes(q))

      return matchesCategory && matchesTag && matchesQuery
    })
  }, [items, searchQuery, selectedCategory, selectedTag])

  const resetFilters = () => {
    setSearchQuery('')
    setSelectedCategory('전체')
    setSelectedTag('')
  }

  const handleAddSubmit = async (e) => {
    e.preventDefault()
    if (!isAdmin) {
      setFormError('관리자 계정으로 로그인한 경우에만 자료를 등록할 수 있습니다.')
      return
    }
    if (!newTitle.trim() || !newSummary.trim()) {
      setFormError('논문 제목과 요약 내용은 필수 입력 항목입니다.')
      return
    }
    if (newLink.trim() && !isValidExternalUrl(newLink)) {
      setFormError('외부 링크는 https:// 또는 http:// 로 시작하는 주소를 입력해 주세요.')
      return
    }

    const parsedTags = newTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)

    try {
      setSubmitting(true)
      setFormError('')
      await onAddItem({
        title: newTitle.trim(),
        category: newCategory,
        year: new Date().getFullYear(),
        authors: newAuthors.trim() || '경상국립대 동물생명융합학부',
        journal: newJournal.trim() || '연구실 아카이브 등록 자료',
        tags: parsedTags.length > 0 ? parsedTags : [newCategory],
        link: newLink.trim(),
        summary: newSummary.trim(),
      })

      setNewTitle('')
      setNewAuthors('')
      setNewJournal('')
      setNewTags('')
      setNewLink('')
      setNewSummary('')
      setShowAddForm(false)
    } catch {
      // 상위 App.jsx에서 한국어 오류 배너로 안내
    } finally {
      setSubmitting(false)
    }
  }

  const hasActiveFilters =
    searchQuery.trim() !== '' || selectedCategory !== '전체' || selectedTag !== ''

  return (
    <section className="space-y-6">
      {/* 상단 검색 및 필터 카드 */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              학부 연구 자료 아카이브
            </h2>
            <p className="text-sm text-slate-500">
              대체사료, 단백질 가수분해물, 육질 저장안정성 등 주요 연구 자료를 검색하고 태그로 모아보세요.
            </p>
          </div>
          {/* 관리자 로그인 시에만 '연구 자료 추가' 버튼 노출 */}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 transition shrink-0 cursor-pointer"
            >
              {showAddForm ? (
                <>
                  <X className="h-4 w-4" />
                  <span>등록 닫기</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>연구 자료 추가</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* 새 연구 자료 등록 폼 (관리자 전용) */}
        {isAdmin && showAddForm && (
          <form
            onSubmit={handleAddSubmit}
            className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3"
          >
            <div className="text-sm font-semibold text-emerald-900">
              새 연구 자료 등록 (Firestore에 영구 저장됩니다)
            </div>
            {formError && (
              <div className="flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 border border-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                placeholder="연구/논문 제목 *"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none sm:col-span-2"
              />
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              >
                {RESEARCH_CATEGORIES.filter((c) => c !== '전체').map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="저자 (예: 김현욱 외)"
                value={newAuthors}
                onChange={(e) => setNewAuthors(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
              <input
                type="text"
                placeholder="학술지 또는 출처"
                value={newJournal}
                onChange={(e) => setNewJournal(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
              <input
                type="text"
                placeholder="태그 (쉼표로 구분: 대체사료, 항산화)"
                value={newTags}
                onChange={(e) => setNewTags(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
              <input
                type="url"
                placeholder="외부 논문/Google Drive 링크 (https://...)"
                value={newLink}
                onChange={(e) => setNewLink(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none sm:col-span-2"
              />
              <textarea
                rows={3}
                placeholder="핵심 연구 요약 (텍스트/마크다운) *"
                value={newSummary}
                onChange={(e) => setNewSummary(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none sm:col-span-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-emerald-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? '저장 중...' : 'Firestore에 저장'}
              </button>
            </div>
          </form>
        )}

        {/* 검색 입력창 */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="제목, 요약, 저자, 학술지 또는 키워드로 검색하세요..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
          />
        </div>

        {/* 분야 및 태그 드롭다운 필터 */}
        <div className="grid gap-3 sm:grid-cols-3 pt-1 border-t border-slate-100">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">
              연구 분야 선택
            </label>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
            >
              {RESEARCH_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-500">
              <Tag className="h-3.5 w-3.5" />
              <span>태그 선택</span>
            </label>
            <select
              value={selectedTag}
              onChange={(e) => setSelectedTag(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
            >
              <option value="">전체 태그</option>
              {allTags.map((tag) => (
                <option key={tag} value={tag}>
                  #{tag}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                필터 초기화
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 검색 결과 개수 안내 */}
      <div className="flex items-center justify-between text-sm text-slate-600 px-1">
        <span>
          총 <strong className="text-slate-900">{filteredItems.length}</strong>건의 연구 자료
          {selectedTag && (
            <span className="ml-1 text-emerald-700 font-medium">
              (#{selectedTag})
            </span>
          )}
        </span>
      </div>

      {/* 검색 결과 없음(Empty State) 처리 */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <FileText className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            일치하는 연구 자료가 없습니다
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            검색어를 바꾸거나 선택한 분야·태그 필터를 초기화해 보세요.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            전체 자료 다시 보기
          </button>
        </div>
      ) : (
        /* 연구 자료 카드 목록 */
        <div className="grid gap-4 md:grid-cols-2">
          {filteredItems.map((item) => {
            const validLink = isValidExternalUrl(item.link)
            return (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-emerald-300 hover:shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 border border-emerald-200">
                      {item.category}
                    </span>
                    <span className="text-xs font-medium text-slate-400">
                      {item.year}
                    </span>
                  </div>

                  <h3 className="mt-3 text-base font-bold leading-snug text-slate-900">
                    {item.title}
                  </h3>

                  <p className="mt-1 text-xs text-slate-500">
                    {item.authors} · <span className="italic">{item.journal}</span>
                  </p>

                  <p className="mt-3 text-sm leading-relaxed text-slate-700 whitespace-pre-line">
                    {item.summary}
                  </p>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col gap-3">
                  <div className="flex flex-wrap gap-1.5">
                    {(item.tags || []).map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setSelectedTag(selectedTag === tag ? '' : tag)
                        }
                        className={`rounded-md px-2 py-0.5 text-xs transition cursor-pointer ${
                          selectedTag === tag
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    {isAdmin && !isSamplePreview ? (
                      <button
                        type="button"
                        onClick={() => onDeleteItem(item.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>삭제</span>
                      </button>
                    ) : (
                      <span />
                    )}

                    {validLink ? (
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition"
                      >
                        <span>논문 / 외부 자료 보기</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-400">
                        <AlertCircle className="h-3.5 w-3.5" />
                        외부 링크 미등록
                      </span>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}

