import {useState,useRef,useEffect} from 'react'
import { LayoutDashboard, Users, FolderTree, ClipboardCheck, ChartColumn, BookOpen, Lightbulb, Image, LogOut, KeyRound, House, ShieldCheck, Clock } from 'lucide-react'
const menus=[['dashboard','대시보드 (Dashboard)',LayoutDashboard],['members','연구실원 명부 (Members)',Users],['projects','프로젝트 (Projects)',FolderTree],['attendance','근무관리 (Attendance Management)',Clock],['individual','개인성과관리 (Individual Performance)',ClipboardCheck],['performance','전체성과관리 (Laboratory Performance)',ChartColumn]]
const legacy=[['archive','연구 아카이브 (Research Archive)',BookOpen],['ideas','콘텐츠 아이디어 (Content Ideas)',Lightbulb],['image','AI 이미지 (AI Images)',Image]]
const staffKeys=['attendance','individual','performance']
function StaffMenu({activeTab,allowed,isAdmin,menu}){
 const available=menus.filter(([key])=>staffKeys.includes(key)&&allowed.includes(key)&&(key!=='performance'||isAdmin))
 const active=available.some(([key])=>key===activeTab)
 const [pinned,pin]=useState(active)
 const [hover,setHover]=useState(false)
 const [results,setResults]=useState(active&&activeTab!=='attendance')
 const [peek,setPeek]=useState(false)
 const open=pinned||hover
 const showing=results||peek
 useEffect(()=>{
  setPeek(false)
  pin(active)
  setResults(active&&activeTab!=='attendance')
 },[active,activeTab])
 if(!available.length)return null
 const work=available.find(([key])=>key==='attendance')
 const performance=available.filter(([key])=>key!=='attendance')
 const toggle=(label,en,Icon,expanded,selected,click)=><button type="button" aria-expanded={expanded} onClick={click}
  className={'workspace-nav-item flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left '+(selected?'bg-[#38465A]':'hover:bg-[#2D3A4C]')}>
  <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true"/>
  <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-[#E5C681]">{label}</span>
  <span className="block text-[11px] text-[#B4C0D0]">{en}</span></span>
  <span aria-hidden="true" className="text-[#E5C681]">{expanded?'▾':'▸'}</span>
 </button>
 return <div className="min-w-0" onPointerEnter={e=>{if(e.pointerType==='mouse')setHover(true)}}
  onPointerLeave={e=>{if(!e.currentTarget.contains(document.activeElement))setHover(false)}}
  onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setHover(false)}}
  onKeyDown={e=>{if(e.key==='Escape'){pin(false);setHover(false);e.currentTarget.querySelector('button').focus()}}}>
  {toggle('연구원관리','Researcher Management',Users,open,active,()=>{pin(!pinned);setHover(false)})}
  {open&&<div className="ml-3 space-y-1 border-l border-slate-600 pl-1">
   {work&&menu(work)}
   {performance.length>0&&<div onPointerEnter={e=>{if(e.pointerType==='mouse')setPeek(true)}} onPointerLeave={e=>{if(!e.currentTarget.contains(document.activeElement))setPeek(false)}} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setPeek(false)}}>
    {toggle('성과관리','Performance',ChartColumn,showing,active&&activeTab!=='attendance',()=>{setPeek(false);setResults(v=>!v)})}
    {showing&&<div className="ml-3 space-y-1 border-l border-slate-600 pl-1">{performance.map(menu)}</div>}
   </div>}
  </div>}
 </div>
}
function ProjectMenu({trigger,projects,hint,activeTab,onTabChange,onOpenProject,allowed}){
 const [open,setOpen]=useState(false)
 const [running,setRunning]=useState(false)
 const [core,setCore]=useState('')
 const timer=useRef()
 const cancel=()=>clearTimeout(timer.current)
 useEffect(()=>cancel,[])
 const hover=(e,show)=>{cancel();if(e.pointerType==='mouse')timer.current=setTimeout(show,180)}
 const close=()=>{cancel();setOpen(false);setRunning(false);setCore('')}
 const row='w-full min-w-0 rounded-md px-2 py-2 text-left text-sm break-words hover:bg-[#38465A] focus-visible:outline focus-visible:outline-amber-300'
 const arrow=(label,expanded,toggle)=><button type="button" aria-label={label} aria-expanded={expanded} onClick={()=>{cancel();toggle()}}
  className="shrink-0 w-9 rounded-lg text-[#E5C681] hover:bg-[#38465A]"><span aria-hidden="true">{expanded?'▾':'▸'}</span></button>
 return <div className="min-w-0" onPointerEnter={e=>{if(e.pointerType==='mouse')setOpen(true)}}
  onPointerLeave={e=>{if(e.pointerType==='mouse'&&!e.currentTarget.contains(document.activeElement))close()}}
  onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget)&&!e.currentTarget.matches(':hover'))close()}}
  onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.querySelector('button').focus();close()}
   if(e.key==='ArrowDown'&&!open){e.preventDefault();setOpen(true)}}}>
  <div className="flex items-stretch"><div className="flex-1 min-w-0" onClick={close}>{trigger}</div>{arrow('프로젝트 단계',open,()=>open?close():setOpen(true))}</div>
  {open&&<div className="ml-3 border-l border-slate-600 pl-2 py-1">
   {[['planning','기획'],['projects','수행'],['outputs','종료']].filter(([k])=>allowed.includes(k)).map(([key,label])=>
    <div key={key}>
     <div className="flex" onPointerEnter={e=>{if(key==='projects')hover(e,()=>setRunning(true))}} onPointerLeave={cancel}>
      <button type="button" className={row+(key===activeTab?' bg-[#38465A] text-[#E5C681]':'')} onClick={()=>{close();onTabChange(key)}}>{label}</button>
      {key==='projects'&&arrow('수행 프로젝트 목록',running,()=>setRunning(v=>!v))}
     </div>
     {key==='projects'&&running&&<div className="ml-2 border-l border-slate-600 pl-1">
      {!projects.length&&<p className="p-2 text-xs text-slate-300">{hint||'수행 중인 프로젝트 없음'}</p>}
      {projects.map(p=><div key={p.id}>
       <div className="flex" onPointerEnter={e=>hover(e,()=>setCore(p.id))} onPointerLeave={cancel}>
        <button type="button" className={row+' text-[#E5C681]'} onClick={()=>{close();onOpenProject(p.id)}}>{p.title}</button>
        {arrow(p.title+' 세부 프로젝트',core===p.id,()=>setCore(core===p.id?'':p.id))}
       </div>
       {core===p.id&&<div className="pl-2">
        {!p.subprojects?.length&&<p className="p-2 text-xs text-slate-300">세부 프로젝트 없음</p>}
        {p.subprojects?.map(sub=><button key={sub.id} type="button" className={row+' text-slate-200'} onClick={()=>{close();onOpenProject(p.id,sub.id)}}>↳ {sub.title}</button>)}
       </div>}
      </div>)}
     </div>}
    </div>)}
  </div>}
 </div>
}
export default function Header({runningProjects=[],projectHint='',onOpenProject,activeTab,onTabChange,user,isAdmin,authLoading,loggingIn,hasGeminiKey,onOpenKeyModal,onLogin,onLogout,allowed=[],approved=false,researchRole=null}){
 const menu=([key,label,Icon])=>{const selected=activeTab===key||(key==='projects'&&['planning','outputs'].includes(activeTab));const split=label.indexOf(' (');const ko=split<0?label:label.slice(0,split);const en=split<0?'':label.slice(split+2,-1);return <button type="button" key={key} aria-current={selected?'page':undefined} onClick={()=>onTabChange(key)} className={'workspace-nav-item flex w-full min-w-0 items-start gap-3 rounded-lg px-3 py-2.5 text-left transition '+(selected?'bg-[#38465A] text-white':'text-[#D3DAE5] hover:bg-[#2D3A4C]')}><Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0"/><span className="min-w-0 flex-1 whitespace-normal [overflow-wrap:anywhere]"><span lang="ko" className="block text-sm font-bold leading-snug break-keep text-[#E5C681]">{ko}</span>{en&&<span lang="en" className="mt-0.5 block text-[11px] font-normal leading-snug text-[#B4C0D0]">{en}</span>}</span></button>}
 return <><header className="workspace-dark-sidebar bg-[#202B3C] text-[#E4E9F1] border-r border-[#344257] lg:fixed lg:inset-y-0 lg:left-0 workspace-sidebar lg:w-64 lg:z-30 lg:overflow-y-auto">
 <div className="flex flex-col gap-5 p-4 lg:p-5 lg:min-h-full">
 <div className="min-w-0 border-b border-[#3A4759] pb-4">
 <button type="button" aria-label="홈 · 대시보드 (Home · Dashboard)" disabled={!allowed.includes('dashboard')} onClick={()=>onTabChange('dashboard')} className="group block w-full min-w-0 rounded-lg px-1 py-2 text-left transition hover:bg-[#2D3A4C] focus-visible:outline-2 focus-visible:outline-[#A6864A] disabled:cursor-default">
 <span className="mb-3 flex items-center gap-2 text-[#D8BE89]"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#39465A]"><House aria-hidden="true" className="h-5 w-5"/></span><span className="text-xs font-bold tracking-wide text-[#E5C681]">홈 <span className="font-normal text-[#B4C0D0]">Home</span></span></span>
 <span lang="ko" className="block text-[15px] font-bold leading-relaxed tracking-tight text-white"><span className="block">식육과학가공기술</span><span className="block">연구실 관리시스템</span></span>
 <span lang="en" className="mt-2 block text-[11px] leading-relaxed text-[#B4C0D0]"><span className="block">Meat Science &amp; Processing</span><span className="block">Technology Lab.</span><span className="block">Management System</span></span>
 </button></div>
 <div className="px-2 text-[10px] font-semibold tracking-[.16em] text-[#9BA9BC]">WORKSPACE</div><nav aria-label="주요 메뉴 (Main Menu)" className="grid min-w-0 grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-1">{menus.filter(([key])=>!staffKeys.includes(key)&&allowed.includes(key)).map(item=>item[0]==='projects'?<ProjectMenu key="projects" trigger={menu(item)} projects={runningProjects} hint={projectHint} {...{activeTab,onTabChange,onOpenProject,allowed}}/>:menu(item))}<StaffMenu {...{activeTab,allowed,isAdmin,menu}}/>{allowed.includes('users')&&menu(['users','연구실원 승인관리 (Membership Approval)',ShieldCheck])}</nav>
 <details className="border-t border-[#3A4759] pt-3" open={legacy.some(([key])=>key===activeTab)||undefined}><summary className="cursor-pointer text-xs font-semibold text-[#B4C0D0]"><span className="inline-block align-top whitespace-normal"><span lang="ko" className="block font-bold text-[#E5C681]">기존 연구 도구</span><span lang="en" className="mt-0.5 block text-xs font-normal leading-snug text-[#B4C0D0]">Research Tools</span></span></summary><nav className="mt-2 space-y-1">{legacy.filter(([key])=>allowed.includes(key)).map(menu)}</nav></details>
 </div></header>
 <div className="sticky top-0 z-20 flex min-h-[68px] flex-wrap items-center justify-between gap-3 border-b border-[#E4E7EC] bg-white/95 backdrop-blur px-4 py-3 sm:px-7">
 <div><p className="text-sm font-semibold text-slate-800">{[...menus,...legacy,['users','연구실원 승인관리 (Membership Approval)']].find(([key])=>key===(['planning','outputs'].includes(activeTab)?'projects':activeTab))?.[1]?.split(' (')[0]||'연구실 관리'}</p><p className="text-[11px] text-slate-500">Laboratory Workspace</p></div>
 <div className="ml-auto flex flex-wrap items-center justify-end gap-3 text-sm">
 {authLoading?<span role="status" className="text-slate-500">인증 확인 중 (Checking authentication)...</span>:user?<><div className="flex items-center gap-2"><div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 font-semibold text-slate-700">{(user.displayName||user.email||'U').slice(0,1).toUpperCase()}</div><div className="min-w-0 text-right"><p className="font-semibold text-slate-800">{user.displayName||user.email}</p><p className="text-xs text-slate-500">{researchRole?({PI:'PI · 연구책임자 (Principal Investigator)',PL:'PL · 연구관리자 (Project Leader)',PM:'PM · 연구원 (Project Member)'})[researchRole]:approved?'승인됨 (Approved)':'승인 필요 (Approval required)'}</p></div></div>{isAdmin&&<button type="button" className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs" onClick={onOpenKeyModal}><KeyRound className="h-4 w-4"/>{hasGeminiKey?'Gemini 키 설정됨 (Key configured)':'Gemini 키 설정 (API Key)'}</button>}<button type="button" className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 hover:bg-slate-50" onClick={onLogout}><LogOut className="h-4 w-4"/>로그아웃 (Sign out)</button></>:<button type="button" className="flex items-center gap-3 rounded-lg border border-[#A6864A] bg-white px-4 py-2.5 font-medium text-slate-800 shadow-sm hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-60" disabled={loggingIn} onClick={onLogin}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.8 6.1-15z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.1c-1.8 1.2-4.1 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20 20 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.6 27.5a12 12 0 0 1 0-7.6v-5.3H5.8a20 20 0 0 0 0 18.2z"/><path fill="#EA4335" d="M24 11.5c3 0 5.7 1 7.8 3.1l5.8-5.8A19.3 19.3 0 0 0 24 3.5a20 20 0 0 0-18.2 11l6.8 5.3c1.6-4.8 6.1-8.3 11.4-8.3z"/></svg>{loggingIn?'로그인 중 (Signing in)...':'Google로 로그인 (Sign in with Google)'}</button>}
 </div></div></>
}
