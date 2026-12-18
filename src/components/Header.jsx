import { BookOpen, Lightbulb, GraduationCap } from 'lucide-react'

// 상단 학술 아카이브 헤더 및 탭 전환 컴포넌트
export default function Header({
  activeTab,
  onTabChange,
  archiveCount,
  ideasCount,
}) {
  return (
    <header className="border-b border-slate-200 bg-white sticky top-0 z-20 shadow-xs">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          {/* 학부 로고 및 제목 영역 */}
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-sm">
              <GraduationCap className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold tracking-wide text-emerald-700">
                  경상국립대학교 동물생명융합학부
                </span>
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 border border-amber-200">
                  샘플 데이터 · 로컬 체험판
                </span>
              </div>
              <h1 className="mt-0.5 text-lg font-bold text-slate-900 sm:text-xl">
                연구 아카이브 &amp; 콘텐츠 아이디어 스튜디오
              </h1>
            </div>
          </div>

          {/* 화면 전환 탭 버튼 */}
          <nav
            aria-label="주요 메뉴"
            className="flex rounded-xl bg-slate-100 p-1 self-start sm:self-auto"
          >
            <button
              type="button"
              onClick={() => onTabChange('archive')}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition cursor-pointer ${
                activeTab === 'archive'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="h-4 w-4" />
              <span>연구 아카이브</span>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                {archiveCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onTabChange('ideas')}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition cursor-pointer ${
                activeTab === 'ideas'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Lightbulb className="h-4 w-4" />
              <span>콘텐츠 아이디어 · 초고</span>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                {ideasCount}
              </span>
            </button>
          </nav>
        </div>
      </div>
    </header>
  )
}
