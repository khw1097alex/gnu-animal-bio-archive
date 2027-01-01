import msptLogo from '../assets/mspt-square.svg'
import {GuideButton} from './Guide'
import { stageOf } from './ResearchWorkflow'
import {useState,useRef,useEffect} from 'react'
import { Bell, CalendarDays, Menu, X, ChevronDown, LayoutDashboard, Users, FolderTree, ClipboardCheck, ChartColumn, BookOpen, Lightbulb, Image, LogOut, KeyRound, House, ShieldCheck, Clock } from 'lucide-react'
function MenuLabel({label}){
 const [,ko,en]=label.match(/^(.+?) \((.+)\)$/)||[null,label]
 return <span className="menu-label">{ko}{en&&<small lang="en">{en}</small>}</span>
}
const menus=[['dashboard','대시보드 (Dashboard)',LayoutDashboard],['schedule','일일 상황판 (Daily Board)',CalendarDays],['members','연구실원 현황 (Members)',Users],['projects','프로젝트 (Projects)',FolderTree],['attendance','내 근무 (Attendance)',Clock],['individual','개인성과관리 (Individual Performance)',ClipboardCheck],['teamAttendance','연구실 근무 (Lab Attendance)',Clock],['performance','성과관리 (Laboratory Performance)',ChartColumn]]

const staffKeys=['attendance','individual']
const teamKeys=['teamAttendance','performance']
function ProjectMenu({trigger,projects,hint,activeTab,onTabChange,onOpenProject,allowed}){
 const [open,setOpen]=useState(false)
 const [expanded,expand]=useState({})
 const byStage=key=>projects.filter(p=>stageOf(p)===key)
 const [core,setCore]=useState('')
 const timer=useRef()
 const cancel=()=>clearTimeout(timer.current)
 useEffect(()=>cancel,[])
 const hover=(e,show)=>{cancel();if(e.pointerType==='mouse')timer.current=setTimeout(show,180)}
 const close=()=>{cancel();setOpen(false);expand({});setCore('')}
 const row='w-full min-w-0 rounded-md px-2 py-2 text-left text-sm break-words hover:bg-amber-50 focus-visible:outline focus-visible:outline-amber-300'
 const arrow=(label,expanded,toggle)=><button type="button" aria-label={label} aria-expanded={expanded} onClick={()=>{cancel();toggle()}}
  className="shrink-0 w-9 rounded-lg text-[#805a15] hover:bg-amber-50"><ChevronDown className="nav-caret" size={15} aria-hidden="true"/></button>
 return <div className="gold-project"
  onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget)&&!e.currentTarget.matches(':hover'))close()}}
  onKeyDown={e=>{if(e.key==='Escape'&&open){e.preventDefault();e.currentTarget.querySelector('button').focus();close()}
   if(e.key==='ArrowDown'&&!open){e.preventDefault();setOpen(true)}}}>
  <div className="flex items-stretch"><div className="flex-1 min-w-0" onClick={close}>{trigger}</div>{arrow('프로젝트 단계 (Project stages)',open,()=>open?close():setOpen(true))}</div>
  {open&&<div className="ml-3 border-l border-slate-600 pl-2 py-1">
   {[['planning','기획 (Planning)'],['projects','수행 (Execution)'],['outputs','종료 (Closed)']].filter(([k])=>allowed.includes(k)).map(([key,label])=>
    <div key={key}>
     <div className="flex" onPointerEnter={e=>{hover(e,()=>expand(prev=>({...prev,[key]:true})))}} onPointerLeave={cancel}>
      <button type="button" className={row+(key===activeTab?' bg-amber-50 text-[#805a15]':'')} onClick={()=>{close();onTabChange(key)}}>{label}</button>
      {arrow(label+' 프로젝트 목록 (Project list)',!!expanded[key],()=>expand(prev=>({...prev,[key]:!prev[key]})))}
     </div>
     {expanded[key]&&<div className="max-h-64 overflow-y-auto ml-2 border-l border-slate-600 pl-1">
      {!byStage(key).length&&<p className="p-2 text-xs text-slate-600">{hint||label+' 단계 과제 없음 (No projects in this stage)'}</p>}
      {byStage(key).map(p=>key!=='projects'?
       <button type="button" key={p.id} className={row+' text-[#805a15]'} onClick={()=>{close();onOpenProject(p.id)}}>{p.title||'제목 미정 (Untitled)'}</button>
       :<div key={p.id}>
       <div className="flex" onPointerEnter={e=>hover(e,()=>setCore(p.id))} onPointerLeave={cancel}>
        <button type="button" className={row+' text-[#805a15]'} onClick={()=>{close();onOpenProject(p.id)}}>{p.title}</button>
        {arrow(p.title+' 세부 프로젝트 (Subprojects)',core===p.id,()=>setCore(core===p.id?'':p.id))}
       </div>
       {core===p.id&&<div className="pl-2">
        {!p.subprojects?.length&&<p className="p-2 text-xs text-slate-600">세부 프로젝트 없음 (No subprojects)</p>}
        {p.subprojects?.map(sub=><button key={sub.id} type="button" className={row+' text-slate-700'} onClick={()=>{close();onOpenProject(p.id,sub.id)}}>↳ {sub.title}</button>)}
       </div>}
      </div>)}
     </div>}
    </div>)}
  </div>}
 </div>
}
export default function Header({onProfile,profileName,workCount=0,menuProjects=[],projectHint='',onOpenProject:openProject,activeTab,onTabChange:changeTab,user,isAdmin,authLoading,loggingIn,hasGeminiKey,onOpenKeyModal,onLogin,onLogout,allowed=[],approved=false,researchRole=null}){
 const [panel,show]=useState('')
 const root=useRef(null)
 useEffect(()=>{
  const outside=e=>{if(!root.current?.contains(e.target))show('')}
  document.addEventListener('pointerdown',outside)
  document.addEventListener('focusin',outside)
  return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('focusin',outside)}
 },[])
 const toggle=name=>show(panel===name?'':name)
 const onTabChange=key=>{show('');changeTab(key)}
 const onOpenProject=(...args)=>{show('');openProject(...args)}
 const group=keys=>keys.map(k=>menus.find(m=>m[0]===k)).filter(m=>m&&allowed.includes(m[0]))
 const menu=([key,label,Icon])=><button type="button" key={key} title={label} aria-current={activeTab===key||(key==='projects'&&['planning','outputs'].includes(activeTab))?'page':undefined} onClick={()=>onTabChange(key)}>
  <Icon size={17}/><MenuLabel label={label}/>
 </button>
 const management=<>
  {isAdmin&&<><div className="manage-label">시스템 관리 (PI)</div>
   {allowed.includes('approvals')&&menu(['approvals','통합 승인관리 (Approvals)',ClipboardCheck])}
   {group(teamKeys).map(menu)}
   <div className="manage-label">내 업무 (My work)</div></>}
  {allowed.includes('work')&&menu(['work','업무 센터 (Work Center)',Bell])}
  {group(staffKeys).map(menu)}
  <GuideButton/><GuideButton full/>
 </> 
 const name=profileName||user?.displayName||user?.email||'연구원'
 return <header ref={root} className="gold-header" onKeyDown={e=>{if(e.key==='Escape'&&!e.defaultPrevented){root.current.querySelector('[data-panel="'+panel+'"]')?.focus();show('')}}}>
  <div className="gold-bar">
   <button className="gold-brand" disabled={!allowed.includes('dashboard')} onClick={()=>onTabChange('dashboard')} aria-label="Meat Science &amp; Processing Technology Lab. Management System 홈">
    <img className="mspt-logo" src={msptLogo} alt="" width="60" height="60"/><span lang="en"><span className="brand-short">MSPT Lab.</span><span className="brand-long">Meat Science &amp; Processing Technology Lab.</span><i>Management System</i></span>
   </button>
   <nav aria-label="주요 메뉴 (Main menu)" data-open={panel==='mobile'}>
    {group(['dashboard','schedule','projects','members']).map(item=>item[0]==='projects'?<ProjectMenu key="projects" trigger={menu(item)} projects={menuProjects} hint={projectHint} {...{activeTab,onTabChange,onOpenProject,allowed}}/>:menu(item))}
    <button data-selected={[...staffKeys,...teamKeys,"approvals"].includes(activeTab)} className="manage" data-panel="manage" aria-expanded={panel==='manage'} onClick={()=>toggle('manage')}><MenuLabel label="관리 (Manage)"/><ChevronDown size={15}/></button>
    <div className="gold-management" data-open={panel==='manage'}>{management}</div>
   </nav>
   {allowed.includes('work')&&<button className="work-bell" type="button" aria-current={activeTab==='work'?'page':undefined} aria-label={'업무 및 알림 (Work Center) '+workCount} title="업무 및 알림 (Work Center)" onClick={()=>onTabChange('work')}><Bell size={20}/>{workCount>0&&<b>{workCount>99?'99+':workCount}</b>}</button>}
   <button className="gold-profile" data-panel="profile" aria-label="내 계정 (Account)" aria-expanded={panel==='profile'} onClick={()=>toggle('profile')}>
    <b>{name.slice(0,1)}</b><span>{name}{researchRole&&<small>{researchRole}</small>}</span><ChevronDown size={15}/>
   </button>
   {panel==='profile'&&<div className="gold-account"><b>{name}</b><p>{user?.email}</p>{onProfile&&<button type="button" onClick={()=>{show('');onProfile()}}>프로필·이메일 설정 (Profile &amp; email)</button>}<button onClick={onLogout}><LogOut size={16}/>로그아웃 (Sign out)</button></div>}
   <button className="gold-mobile" data-panel="mobile" aria-expanded={panel==='mobile'} aria-label="메뉴 (Menu)" onClick={()=>toggle('mobile')}>{panel==='mobile'?<X/>:<Menu/>}</button>
  </div>
 </header>
}

