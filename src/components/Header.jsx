import {
  BookOpen,
  Lightbulb,
  GraduationCap,
  FolderTree,
  Image as ImageIcon,
  LogIn,
  LogOut,
  ShieldCheck,
  Eye,
  KeyRound,
} from 'lucide-react'

// 상단 학술 아카이브 헤더, 탭 전환 및 Google 로그인/관리자 권한 표시 컴포넌트
export default function Header({
  activeTab,
  onTabChange,
  projectsCount,
  archiveCount,
  ideasCount,
  user,
  isAdmin,
  authLoading,
  loggingIn,
  hasGeminiKey,
  onOpenKeyModal,
  onLogin,
  onLogout,
}) {
  return (
    <header className="border-b border-slate-200 bg-white sticky top-0 z-20 shadow-xs">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col gap-4 py-4 lg:flex-row lg:items-center lg:justify-between">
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
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800 border border-emerald-200">
                  Firebase 실시간 연동
                </span>
              </div>
              <h1 className="mt-0.5 text-lg font-bold text-slate-900 sm:text-xl">
                연구 아카이브 &amp; 콘텐츠 아이디어 스튜디오
              </h1>
            </div>
          </div>

          {/* 우측 메뉴 탭 + 로그인 상태 영역 */}
          <div className="flex flex-wrap items-center gap-3">
            {/* 화면 전환 탭 버튼 */}
            <nav
              aria-label="주요 메뉴"
              className="flex flex-wrap rounded-xl bg-slate-100 p-1"
            >
              <button
                type="button"
                onClick={() => onTabChange('projects')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition cursor-pointer ${
                  activeTab === 'projects'
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FolderTree className="h-4 w-4" />
                <span>연구 프로젝트</span>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                  {projectsCount}
                </span>
              </button>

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

              <button
                type="button"
                onClick={() => onTabChange('image')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition cursor-pointer ${
                  activeTab === 'image'
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ImageIcon className="h-4 w-4" />
                <span>AI 이미지</span>
              </button>
            </nav>

            {/* Google 로그인 및 권한 배지 */}
            <div className="flex items-center gap-2">
              {authLoading ? (
                <span className="rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-500">
                  인증 확인 중...
                </span>
              ) : user ? (
                <>
                  {isAdmin ? (
                    <>
                      <button
                        type="button"
                        onClick={onOpenKeyModal}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                          hasGeminiKey
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        }`}
                        title="관리자 전용 Gemini API 키 설정"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        <span>
                          {hasGeminiKey ? 'Gemini 키 설정됨' : 'Gemini 키 설정'}
                        </span>
                      </button>

                      <span
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800"
                        title={user.email}
                      >
                        <ShieldCheck className="h-4 w-4 text-emerald-700" />
                        <span>관리자 ({user.email})</span>
                      </span>
                    </>
                  ) : (
                    <span
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800"
                      title={user.email}
                    >
                      <Eye className="h-4 w-4 text-amber-700" />
                      <span>열람 전용 (관리자 계정 아님)</span>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={onLogout}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>로그아웃</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onLogin}
                  disabled={loggingIn}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 transition cursor-pointer"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>{loggingIn ? '로그인 창 여는 중...' : '관리자 Google 로그인'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  )
}
