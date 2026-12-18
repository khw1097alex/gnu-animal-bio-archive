import { LayoutDashboard, Users, FolderTree, ClipboardCheck, ChartColumn, BookOpen, Lightbulb, Image, LogIn, LogOut, KeyRound, GraduationCap } from 'lucide-react'
const menus=[['dashboard','Dashboard',LayoutDashboard],['members','연구실원',Users],['projects','프로젝트',FolderTree],['individual','개인성과관리',ClipboardCheck],['performance','전체성과관리',ChartColumn]]
const legacy=[['archive','연구 아카이브',BookOpen],['ideas','콘텐츠 아이디어',Lightbulb],['image','AI 이미지',Image]]
export default function Header({activeTab,onTabChange,user,isAdmin,authLoading,loggingIn,hasGeminiKey,onOpenKeyModal,onLogin,onLogout}){
 const menu=([key,label,Icon])=><button type="button" key={key} aria-current={activeTab===key?'page':undefined} onClick={()=>onTabChange(key)} className={'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm '+(activeTab===key?'bg-slate-700 text-white font-semibold':'text-slate-300 hover:bg-slate-800')}><Icon className="h-4 w-4 shrink-0"/>{label}</button>
 return <header className="bg-slate-900 text-white lg:fixed lg:inset-y-0 lg:left-0 lg:w-60 lg:z-30 lg:overflow-y-auto">
 <div className="flex flex-col gap-5 p-4 lg:min-h-full">
 <div className="flex items-center gap-3"><GraduationCap className="h-8 w-8"/><div><p className="text-xl font-bold">LabOS</p><p className="text-xs text-slate-300">GNU Animal Bioscience</p></div></div>
 <nav aria-label="주요 메뉴" className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1">{menus.map(menu)}</nav>
 <details className="border-t border-slate-700 pt-3" open={legacy.some(([key])=>key===activeTab)||undefined}><summary className="cursor-pointer text-xs font-semibold text-slate-300">기존 연구 도구</summary><nav className="mt-2 space-y-1">{legacy.map(menu)}</nav></details>
 <div className="mt-auto space-y-2 border-t border-slate-700 pt-4 text-xs">
 {authLoading?<p>인증 확인 중...</p>:user?<><p className="break-all text-slate-300">{user.email}</p><p>{isAdmin?'관리자':'열람 전용'}</p>{isAdmin&&<button className="flex items-center gap-2 py-2" onClick={onOpenKeyModal}><KeyRound className="h-4 w-4"/>{hasGeminiKey?'Gemini 키 설정됨':'Gemini 키 설정'}</button>}<button className="flex items-center gap-2 py-2" onClick={onLogout}><LogOut className="h-4 w-4"/>로그아웃</button></>:<button className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-slate-900" disabled={loggingIn} onClick={onLogin}><LogIn className="h-4 w-4"/>{loggingIn?'로그인 중...':'Google 로그인'}</button>}
 </div></div></header>
}
