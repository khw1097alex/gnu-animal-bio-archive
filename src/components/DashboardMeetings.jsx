import {useEffect,useState} from 'react'
import {collection,onSnapshot} from 'firebase/firestore'
import {CalendarDays,ChevronRight,MessageSquareText,FolderTree} from 'lucide-react'
import {db} from '../firebase'
const isMeeting=m=>!String(m.title||'').startsWith('체크리스트 · ')
function SubMeetingSummary({project,sub,onOpen}){
 const [state,setState]=useState({records:[],loading:true,error:''})
 useEffect(()=>{
  setState({records:[],loading:true,error:''})
  return onSnapshot(collection(db,'research_projects',project.id,'meeting_records',sub.id,'meetings'),{includeMetadataChanges:true},snap=>{
   if(!snap.metadata.fromCache)setState({records:snap.docs.map(d=>({id:d.id,title:d.data().title,date:d.data().date})),loading:false,error:''})
  },e=>setState({records:[],loading:false,error:e.code||e.message}))
 },[project.id,sub.id])
 const unique=new Map((sub.meetings||[]).map((m,i)=>[m.id||'legacy-'+i,m]))
 for(const m of state.records)unique.set(m.id,m)
 const meetings=[...unique.values()].filter(isMeeting).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')))
 return <div className="min-w-0 rounded-lg border border-[#E4E7EC] bg-white p-3 space-y-2">
  <button type="button" onClick={()=>onOpen(project,sub)} className="flex w-full items-start gap-2 text-left text-[#72582D] hover:underline"><MessageSquareText className="mt-0.5 h-4 w-4 shrink-0"/><span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold">{sub.title}</span>{sub.englishTitle&&<span className="block break-words text-xs font-normal text-slate-600">{sub.englishTitle}</span>}</span><ChevronRight className="h-4 w-4 shrink-0"/></button>
  {state.loading&&<p className="text-xs text-slate-500">회의 조회 중 (Loading meetings)...</p>}
  {state.error&&<p role="status" className="text-xs text-red-700">회의 조회 실패 (Meeting records unavailable): {state.error}</p>}
  {!state.loading&&!state.error&&!meetings.length&&<p className="text-xs text-slate-500">등록된 회의 없음 (No meetings yet)</p>}
  {meetings.slice(0,3).map((m,i)=><button type="button" key={m.id||i} onClick={()=>onOpen(project,sub)} className="flex w-full items-start gap-2 rounded-md bg-[#F6F7F9] px-2.5 py-2 text-left hover:bg-[#F3EBDD]"><CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8B6F3D]"/><span className="min-w-0 flex-1"><span className="block text-[11px] tabular-nums text-slate-500">{m.date||'—'}</span><span className="block break-words text-sm font-medium">{m.title||'제목 없음 (Untitled)'}</span></span></button>)}
  {meetings.length>3&&<button type="button" onClick={()=>onOpen(project,sub)} className="text-xs text-[#8B6F3D] underline">이전 회의 (Previous meeting) {meetings.length-3}건 더 보기 (More meetings)</button>}
 </div>
}
export default function DashboardMeetings({projects=[],userUid,ready,sample,onOpen}){
 return <section className="workspace-card rounded-xl border border-[#E4E7EC] bg-white p-4 sm:p-5 space-y-4">
  <div className="flex items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#F3EBDD] text-[#8B6F3D]"><MessageSquareText className="h-5 w-5"/></span><div><h2 className="text-lg font-semibold text-[#72582D]">핵심 프로젝트별 회의 현황 (Meetings by core project)</h2><p className="text-xs text-slate-600">(Meeting Overview by Core Project)</p></div></div>
  <p className="text-xs text-slate-600">세부 프로젝트별 최근 회의 주제 3건을 표시합니다. 회의 주제를 클릭하면 해당 세부 프로젝트의 회의 화면으로 이동합니다. (Latest three meeting topics per detailed project.)</p>
  {!ready?<p className="text-sm text-slate-500">핵심 프로젝트 조회 중 (Loading core projects)...</p>:sample?<p className="text-sm text-slate-500">실제 핵심 프로젝트 등록 후 회의 현황이 표시됩니다. (Meeting overview requires live projects.)</p>:!projects.length?<p className="text-sm text-slate-500">등록된 핵심 프로젝트 없음 (No core projects)</p>:<div className="space-y-3">{projects.map(p=><details key={p.id} open className="rounded-xl border border-[#E4E7EC] bg-[#F6F7F9] p-3"><summary className="cursor-pointer text-sm font-semibold text-[#72582D]"><FolderTree className="mr-2 inline h-4 w-4"/>{p.title} <span className="ml-1 text-xs font-normal text-slate-600">· 세부 프로젝트 (Subprojects) {(p.subprojects||[]).length}개 (items)</span></summary>{p.englishTitle&&<p className="mt-1 text-xs text-slate-600">{p.englishTitle}</p>}<div className="mt-3 grid gap-2 md:grid-cols-2">{(p.subprojects||[]).map(s=><SubMeetingSummary key={userUid+':'+s.id} project={p} sub={s} onOpen={onOpen}/>)}</div>{!(p.subprojects||[]).length&&<p className="mt-2 text-xs text-slate-500">등록된 세부 프로젝트 없음 (No detailed projects)</p>}</details>)}</div>}
 </section>
}
