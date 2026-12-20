import {createContext,useContext,useEffect,useRef,useState} from 'react'
import {BookOpen,HelpCircle,Info,X,ChevronRight,ArrowUpRight,Search} from 'lucide-react'
import {topics,hints,faq} from './guideData'
const Guide=createContext(null)
const button='inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-amber-50'
const pill=on=>on?'rounded-lg bg-[#24354d] px-3 py-2 text-sm text-white':button
const routes={dashboard:'daily',schedule:'daily',planning:'project',projects:'project',outputs:'project',members:'register',attendance:'work',individual:'goals',teamAttendance:'admin',performance:'admin',groupNotice:'admin',approvals:'admin'}
const labels={dashboard:'대시보드 (Dashboard)',schedule:'통합 일정 (Calendar)',members:'연구실원 현황 (Members)',planning:'기획 (Planning)',projects:'수행 (Execution)',outputs:'종료 (Completion)',attendance:'근무관리 (Attendance)',individual:'개인성과관리 (Individual Performance)',approvals:'통합 승인관리 (Approvals)',teamAttendance:'전체 근무관리 (Lab Attendance)',performance:'전체 성과관리 (Lab Performance)',groupNotice:'공지 및 알림 (Group Notice)'}
export function GuideButton({full=false,topic}){
 const api=useContext(Guide)
 if(!api)return null
 return full?<button type="button" className="flex w-full items-center gap-3 border-t border-slate-600 px-3 py-4 text-left text-sm font-semibold text-[#E5C681]" onClick={()=>api.open('')}><BookOpen size={17}/>이용 가이드 (User Guide)</button>:
 <button type="button" className={button+' print:hidden'} onClick={()=>api.open(topic||api.topic,true)}><HelpCircle size={16}/>사용법 (Help)</button>
}
export function Hint({id}){
 const api=useContext(Guide),row=hints[id]
 if(!api||!row)return null
 const note=row[4+api.lang]
 return <span role="button" tabIndex={0} onKeyDown={e=>{if(["Enter"," "].includes(e.key)){e.preventDefault();e.currentTarget.click()}}} className="cursor-help ml-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-[#805d22] hover:bg-amber-100 align-middle print:hidden" title={note} aria-label={row[2]+' 도움말 ('+row[3]+')'} onClick={e=>{e.preventDefault();e.stopPropagation();api.open(topics.find(t=>t[4].includes(row))[0],true,id)}}><Info size={16}/></span>
}
function preference(key){try{return localStorage.getItem(key)}catch{return null}}
function save(key,value){try{localStorage.setItem(key,value)}catch{}}
export function Welcome({uid}){
 const api=useContext(Guide),key='guide-start:'+uid
 const [hidden,hide]=useState(()=>!!preference(key))
 if(!api||hidden)return null
 return <aside className="flex flex-wrap items-center gap-3 rounded-xl border border-[#ddcba8] bg-[#fffaf0] p-4 text-sm print:hidden">
 <BookOpen size={19}/><strong>처음 시작하기 (Getting started)</strong>
 {['register','work','project','goals'].map(k=>{const t=topics.find(x=>x[0]===k);return <button key={k} className="underline underline-offset-4" onClick={()=>api.open(k)}>{t[1+api.lang]}</button>})}
 <button className="ml-auto text-xs" onClick={()=>{hide(true);save(key,'1')}}>다시 보지 않기 (Dismiss)</button></aside>
}
export default function GuideProvider({children,tab,role,allowed,navigate}){
 const [lang,L]=useState(()=>Number(preference('lab-guide-lang')==='en'))
 const [view,V]=useState(null),[filter,F]=useState(role),[q,Q]=useState('')
 const dlg=useRef(),body=useRef()
 const topic=routes[tab]||'register'
 const focus={teamAttendance:'labWork',performance:'labGoals',groupNotice:'notice',outputs:'stage',planning:'title',members:'access',approvals:'queue'}[tab]
 const open=(id='',quick=false,hint='')=>{F(role);Q('');V({id,quick,hint:hint||(quick&&id===topic?focus:'')})}
 const close=()=>dlg.current.close()
 useEffect(()=>{if(!view)return
  if(!dlg.current.open)dlg.current.showModal()
  body.current.scrollTop=0
 },[view])
 useEffect(()=>{if(view)close()},[tab,role])
 const t=topics.find(x=>x[0]===view?.id)
 const tr=(ko,en)=>lang?en:ko
 const matches=a=>a.join(' ').toLowerCase().includes(q.trim().toLowerCase())
 const list=topics.filter(a=>matches(a.flat(2))&&(filter==='All'||a[4].some(r=>r[1].includes(filter))))
 const questions=faq.filter(([k,e,id])=>matches([k,e,...hints[id]]))
 const links=t?[...new Set([...(view.hint?[hints[view.hint][6]]:[]),t[3],...t[4].map(s=>s[6])])].filter(k=>allowed.includes(k)):[]
 function go(k){
  if(tab!==k&&!window.confirm(tr('화면을 이동하면 저장하지 않은 입력이 사라질 수 있습니다. 이동할까요?','Unsaved changes may be lost. Open the new screen?')))return
  close()
  if(k!==tab)navigate(k)
 }
 return <Guide.Provider value={{lang,open,topic}}>
 {children}
 <dialog ref={dlg} aria-label="이용 가이드 (User Guide)" onClose={()=>V(null)} onClick={e=>{if(e.target===dlg.current)close()}}
 className="fixed inset-y-0 left-auto right-0 m-0 ml-auto h-dvh max-h-none max-w-full bg-slate-50 p-0 text-slate-800 shadow-2xl backdrop:bg-slate-950/35"
 style={{width:view?.quick?'30rem':'54rem'}}>
 {view&&<div className="flex h-full flex-col" lang={lang?'en':'ko'}>
 <header className="flex flex-wrap items-center gap-2 bg-[#202B3C] p-4 text-white">
 <BookOpen size={20} color="#e5c681"/><strong className="mr-auto text-sm">이용 가이드 (User Guide)</strong>
 <select aria-label="언어 (Language)" className="rounded-lg bg-white p-1.5 text-sm text-slate-900" value={lang} onChange={e=>{L(+e.target.value);save('lab-guide-lang',+e.target.value?'en':'ko')}}><option value="0">한국어</option><option value="1">English</option></select>
 <button type="button" className="p-2" aria-label="닫기 (Close)" onClick={close}><X size={19}/></button></header>
 <div ref={body} className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-5 sm:p-6">
 {!t?<><h2 className="text-xl font-bold">{tr('어떤 업무를 시작하시나요?','What would you like to do?')}</h2>
 <label className="flex items-center gap-2 rounded-xl border bg-white px-3"><Search size={18}/><input type="search" className="min-w-0 flex-1 bg-transparent py-3 text-sm" value={q} onChange={e=>Q(e.target.value)} placeholder={tr('업무, 입력 항목, 질문 검색','Search tasks, fields and questions')}/></label>
 <div className="flex flex-wrap items-center gap-2">{['All','PI','PL','PM'].map(k=><button key={k} className={pill(filter===k)} aria-pressed={filter===k} onClick={()=>F(k)}>{k==='All'?tr('전체','All'):k}</button>)}</div>
 <p className="text-sm text-slate-600">{tr('PI 연구책임자 · PL 프로젝트 책임자 · PM 참여연구원. 역할 선택은 안내만 바꿉니다.','PI principal investigator · PL project leader · PM project member. Filters only change the guide.')}</p>
 <div className="grid gap-3 sm:grid-cols-2">{list.map(a=><button key={a[0]} className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-[#ab8746]" onClick={()=>V({id:a[0]})}>
 <span className="flex items-center justify-between text-xs font-bold text-[#89662b]">0{topics.indexOf(a)+1} <ChevronRight size={17}/></span>
 <strong className="my-2 block">{a[1]} ({a[2]})</strong>
 <span className="text-sm text-slate-600">{a[4].filter(r=>filter==='All'||r[1].includes(filter)).map(r=>r[2+lang]).join(' → ')}</span></button>)}</div>
 {!list.length&&<p>{tr('해당 업무가 없습니다. 전체 역할을 선택하거나 검색어를 바꿔 보세요.','No topics found. Try All or another search term.')}</p>}
 {questions.length>0&&<section><h3 className="mb-2 font-semibold">자주 묻는 질문 (FAQ)</h3>{questions.map(([ko,en,id])=><details key={id} className="border-b py-3 text-sm"><summary>{tr(ko,en)}</summary><p className="mt-2 leading-relaxed">{hints[id][4+lang]}</p></details>)}</section>}</>:<>
 <button className={button} onClick={()=>V({id:''})}>← {tr('전체 가이드 보기','All guides')}</button>
 <h2 className="text-xl font-bold">{t[1]} ({t[2]})</h2>
 {view.hint&&<div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><strong>{hints[view.hint][2+lang]}</strong><p className="mt-2 text-sm leading-relaxed">{hints[view.hint][4+lang]}</p><button className="mt-3 text-sm underline" onClick={()=>V({id:t[0]})}>{tr('전체 절차 보기','See all steps')}</button></div>}
 {!view.hint&&<ol>{t[4].map(([id,roles,k,e,ko,en],i)=>{
 const mine=filter==='All'||roles.includes(filter)
 return <li key={id} className="relative flex gap-3 pb-4">
 {i<t[4].length-1&&<span className="absolute bottom-0 left-4 top-8 border-l border-slate-300"/>}
 <span className={'z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm '+(mine?'bg-[#24354d] text-white':'bg-slate-200')}>{i+1}</span>
 <details open={mine||view.quick||!!q.trim()} className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white p-3">
 <summary className="text-sm font-semibold">{tr(k,e)} <span className="ml-1 inline-block rounded bg-[#f5ecdb] px-2 text-xs text-[#73551e]">{roles}</span></summary>
 <p className="mt-2 text-sm leading-relaxed text-slate-700">{tr(ko,en)}</p></details></li>
 })}</ol>}
 {['project','sub','admin'].includes(t[0])&&<div className="flex flex-wrap gap-2">{(t[0]==='admin'?['register','work','goals']:[t[0]==='project'?'sub':'project']).map(k=><button key={k} className={button} onClick={()=>open(k,true)}>{topics.find(a=>a[0]===k)[1+lang]} →</button>)}</div>}
 {links.length>0&&<section><h3 className="mb-2 text-sm font-semibold">{tr('바로가기','Shortcuts')}</h3><div className="flex flex-wrap gap-2">{links.map(k=><button className={button} key={k} onClick={()=>go(k)}>{labels[k]}<ArrowUpRight size={14}/></button>)}</div></section>}
 </>}
 </div></div>}
 </dialog></Guide.Provider>
}
