import {NotebookPerformance} from './Notebook'
import PageTitle from './PageTitle'
import {useListSearch,memberFields} from './ListSearch'
import {Hint} from './Guide'
import {displayTerm} from '../services/displayTerm'
import {AttendanceReference} from './Attendance'
import {useEffect,useState,useRef} from 'react'
import {collection,doc,getDocs,onSnapshot,addDoc,setDoc,serverTimestamp,runTransaction} from 'firebase/firestore'
import {db} from '../firebase'
import {FlaskConical,FolderKanban,BookOpen,GraduationCap,Award,Brain,ChevronRight,LayoutGrid,Plus,Trash2} from 'lucide-react'
import {personalOutputs,OUTPUT_STATUS,confirmedOutputs,OUTPUT_TYPES,CONTRIBUTION_ROLES,outputKey,safeUrl} from '../services/performanceModel'
const panel='workspace-card rounded-xl border border-[#E4E7EC] bg-white p-4 sm:p-5 space-y-3'
const field='block w-full workspace-field rounded-lg border border-[#D9DEE6] bg-white p-2 text-sm'
const btn='workspace-button rounded-lg bg-[#8B6F3D] px-3 py-2 text-sm text-white disabled:opacity-40'
const outline='rounded-lg border border-[#D9DEE6] px-3 py-2 text-sm text-[#72582D] disabled:opacity-40'
const categories={thesis:'개인연구(학위논문 연구) (Thesis Research)',project:'핵심·세부 프로젝트 참여 (Project Research)',publication:'학술논문 (Publication)',academic:'학술활동 (Academic Activities)',ip:'지식재산권 (Intellectual Property)',skills:'연구역량 개발 (Research Skills)'}
const indicators={
 thesis:[['연구계획 수립','건','연구 주제와 계획서 완성일 (Research topic and plan completion date)'],['실험 수행','회','실험명과 수행일, 주요 결과 (Experiment, date and key results)'],['데이터 분석','건','분석 대상과 주요 결과 (Data and main results)'],['학위논문 작성','장','완료한 장 제목과 원고 버전 (Completed chapters and draft version)']],
 publication:['SCI','KCI'].map(index=>[index,'편','논문 진행 상황과 투고일 또는 게재일, DOI (Progress, submission or publication date and DOI)']),
 academic:['학술발표','구두발표'].map(name=>[name,'건','발표 내용과 주요 성과 (Presentation and key outcomes)']),
 ip:[['특허 출원','건','발명명과 출원번호, 출원일 (Invention, application number and date)'],['특허 등록','건','발명명과 등록번호, 등록일 (Invention, registration number and date)'],['기술이전','건','이전 기술명과 계약일 (Technology and contract date)']],
 skills:[['교육 이수','시간','과정명과 이수 기간, 총 이수 시간 (Course, dates and hours)'],['분석기법 습득','종','기법명과 독립 수행 결과 (Method and independent results)'],['자격 취득','개','자격명과 취득일 (Certificate and date earned)']],
}
// Keep publication details in the existing goal title so older clients and reports can read them.
function paperTitle(f){
 return val(f,'title')+'\n학술지: '+val(f,'journal')+'\n저자 역할: '+val(f,'authorRole')+'\n투고예정일: '+val(f,'submissionDate')
}
function PaperFields({initial=''}){
 const [,stage='',title='',journal='',role='',date='']=initial.match(/^(\[(?:SCI|KCI|논문 투고|게재 승인|논문 게재)\] )?([^\n]*)\n학술지: (.+)\n저자 역할: (.+)\n투고예정일: (.+)$/)||[null,'',initial]
 return <div className="grid gap-3 sm:grid-cols-2 sm:col-span-2">
  <label className="text-sm sm:col-span-2">성과 지표 (Indicator)
   <select name="indicator" className={field} required defaultValue={indicators.publication.find(([index])=>stage==='['+index+'] ')?.[0]||''}>
    <option value="" disabled>SCI 또는 KCI 선택 (Select SCI or KCI)</option>
    {indicators.publication.map(([index])=><option key={index}>{index}</option>)}
   </select>
  </label>
  <label className="text-sm sm:col-span-2">논문명 (Title)
   <input className={field} name="title" defaultValue={title} required pattern=".*\S.*" maxLength={300}/>
  </label>
  <label className="text-sm sm:col-span-2">학술지 (Journal)
   <input className={field} name="journal" defaultValue={journal} required pattern=".*\S.*" maxLength={140}/>
  </label>
  <label className="text-sm">저자 역할 (Author Role)<Hint id="author"/>
   <select name="authorRole" className={field} defaultValue={role} required>
    <option value="">역할 선택 (Select author role)</option>
    {['주저자','공동주저자','공저자'].map(r=><option key={r} value={r}>{displayTerm(r)}</option>)}
   </select>
  </label>
  <label className="text-sm">투고예정일 (Planned Submission)<Hint id="due"/>
   <input className={field} name="submissionDate" type="date" defaultValue={date} max="9999-12-31" required/>
  </label>
 </div>
}
function AcademicFields({initial=''}){
 const saved=initial.match(/^\[(학술발표|구두발표)\] (.+)\n학회명: (.+)\n학회 일정: (\d{4}-\d{2})$/)
 const kind=saved?.[1]||(initial.startsWith('[구두 발표] ')?'구두발표':'')
 const title=saved?.[2]??initial.replace(deadlinePattern,'').replace(/^\[구두 발표\] /,'')
 const month=saved?.[4]||initial.match(deadlinePattern)?.[1]?.slice(0,7)||''
 return <div className="grid gap-3 sm:grid-cols-2 sm:col-span-2">
  <label className="text-sm">성과 지표 (Indicator)
   <select className={field} name="indicator" required defaultValue={kind}>
    <option value="" disabled>발표 유형 선택 (Select presentation type)</option>
    {indicators.academic.map(([name])=><option key={name} value={name}>{displayTerm(name)}</option>)}
   </select>
  </label>
  <label className="text-sm">학회 일정 (연도-월) (Conference month, YYYY-MM)<Hint id="month"/>
   <input className={field} name="conferenceMonth" type="month" min="1000-01" max="9999-12" pattern="[1-9][0-9]{3}-(0[1-9]|1[0-2])" placeholder="YYYY-MM" required defaultValue={month}/>
  </label>
  <label className="text-sm sm:col-span-2">학회명 (Conference)
   <input className={field} name="conference" required pattern=".*\S.*" maxLength={150} defaultValue={saved?.[3]||''}/>
  </label>
  <label className="text-sm sm:col-span-2">발표제목 (Presentation Title)
   <input className={field} name="title" required pattern=".*\S.*" maxLength={310} defaultValue={title}/>
  </label>
 </div>
}
function academicTitle(f){
 return val(f,'title')+'\n학회명: '+val(f,'conference')+'\n학회 일정: '+val(f,'conferenceMonth')
}
const inventionPrefix=title=>indicators.ip.map(([name])=>'['+name+'] ').find(p=>title.startsWith(p))||''
function InventionName({initial=''}){
 const title=initial.replace(deadlinePattern,'')
 const prefix=inventionPrefix(title)
 return <label className="block text-sm sm:col-span-2">발명명 (Invention Title)<Hint id="invention"/>
  <input name="title" className={field} required pattern=".*\S.*" maxLength={475}
   placeholder="발명명을 입력하세요 (Enter the invention title)" defaultValue={title.slice(prefix.length)}/>
 </label>
}
function GoalFields({area}){
 const [name,choose]=useState(indicators[area][0][0])
 const metric=indicators[area].find(m=>m[0]===name)
 return <>
  {area!=='publication'&&area!=='academic'&&<label className="text-sm">성과 지표 (Indicator)
   <select className={field} name="indicator" value={name} onChange={e=>choose(e.target.value)}>
    {indicators[area].map(([label,unit])=><option key={label} value={label}>{displayTerm(label)} · {displayTerm(unit)}</option>)}
    <option value="">직접 입력 (Custom)</option>
   </select>
  </label>}
  {area==='thesis'&&<ChapterField/>}
  {area==='publication'?<PaperFields/>:area==='academic'?<AcademicFields/>:area==='ip'?<InventionName/>:<label key={'title'+name} className="text-sm sm:col-span-2">구체적 목표 및 산출물 (Deliverable)
   <input name="title" className={field} required pattern=".*\S.*" maxLength={name?481-name.length:484} placeholder={metric?metric[2]+' 등 목표를 구체적으로 작성하세요 (Describe your specific goal)':'지표명과 목표를 입력하세요 (Enter the metric and target)'}/>
  </label>}
  {area!=='publication'&&area!=='academic'&&<DeadlineField/>}
  <label key={'target'+name} className="text-sm">반기 목표 (Target)
   <input name="target" defaultValue={(area==="publication"||area==="academic")?1:undefined} className={field} required type="number" min="1" max="100000" step="1"/>
  </label>
  <label className="text-sm">단위 (Unit)
   <input key={name} name="unit" className={field+' read-only:bg-slate-50'} required pattern=".*\S.*" readOnly={!!metric} defaultValue={metric?.[1]||''} maxLength={50} placeholder="건, 편, 회 (items, papers, times)"/>
  </label>
 </>
}
function resultHint(g){
 return indicators[g.category]?.find(([name,unit])=>g.title.startsWith('['+name+'] ')&&g.unit===unit)?.[2]||'수행 내용과 결과물 (Activities and outputs)'
}
const categoryIcons={thesis:FlaskConical,project:FolderKanban,publication:BookOpen,academic:GraduationCap,ip:Award,skills:Brain}
const statuses={planned:'목표 승인 대기 (Goal pending)',submitted:'실적 승인 대기 (Result pending)',revision:'실적 보완 요청 (Revision requested)',approved:'실적 승인 완료 (Result approved)'}
const approvalReason='PI 목표 승인'
const goalApproved=g=>g.piEditCount>0&&g.piEditReason===approvalReason
const needsGoal=g=>['planned','submitted','revision'].includes(g.status)&&!goalApproved(g)
const pendingPI=g=>needsGoal(g)||g.status==='submitted'
const stateLabel=g=>needsGoal(g)?statuses.planned:g.status==='planned'&&goalApproved(g)?'목표 승인 완료 (Goal approved)':statuses[g.status]||g.status
const auditKeys=['category','title','target','unit','actual','summary','evidence','reason','linkedKey','feedback','status']
async function checkedChange(ref,g,write){
 return runTransaction(db,async tx=>{
  const snapshot=await tx.get(ref),current=snapshot.data()
  if(!current||[...auditKeys,'piEditCount','piEditReason'].some(k=>current[k]!==g[k]))throw Error('성과가 변경되었습니다. 최신 내용을 확인한 뒤 다시 시도하세요. (Record changed. Review the latest version and try again.)')
  await write(tx,current)
 })
}
// Record approval using the existing PI-only, immutable edit history.
function approveGoal(ref,g){
 return checkedChange(ref,g,(tx,current)=>{
  if(!needsGoal(current))throw Error('목표 승인 대기 상태가 아닙니다. (This goal is not pending approval.)')
  const count=(current.piEditCount||0)+1
  const before=Object.fromEntries(auditKeys.map(k=>[k,current[k]]))
  tx.set(doc(ref,'pi_edits',String(count)),{before,reason:approvalReason,editedAt:serverTimestamp()})
  tx.update(ref,{piEditCount:count,piEditedAt:serverTimestamp(),piEditReason:approvalReason})
 })
}
const now=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'})
const val=(f,k)=>String(f.get(k)||'').trim()
const rate=g=>Math.round(100*(g.status==='approved'?Number(g.actual)||0:0)/g.target)
const avg=gs=>gs.length?Math.round(gs.reduce((s,g)=>s+Math.min(100,rate(g)),0)/gs.length):null
const fmt=n=>n===null?'—':n+'%'
function useLive(path,enabled){
 const [state,setState]=useState({key:'',rows:[],ready:false,error:''})
 const key=path.join('/')
 useEffect(()=>{setState({key,rows:[],ready:false,error:''});if(!enabled)return
 return onSnapshot(collection(db,...path),{includeMetadataChanges:true},s=>{if(!s.metadata.fromCache)setState({key,rows:s.docs.map(d=>({...d.data(),id:d.id})),ready:true,error:''})},e=>setState({key,rows:[],ready:false,error:e.code||e.message}))
 },[key,enabled])
 return state.key===key?state:{rows:[],ready:false,error:''}
}
const deadlinePattern=/\n(?:투고)?예정일: (\d{4}-\d{2}-\d{2})$/
// Keep the deadline last so existing reminders can parse it.
const chapterPattern=/\n챕터: ([^\n]+)$/
function thesisChapter(title){
 return title.replace(deadlinePattern,'').match(chapterPattern)?.[1]||''
}
function ChapterField({initial=''}){
 return <label className="text-sm">학위논문 챕터 (Chapter)
  <input name="chapter" className={field} maxLength={120} defaultValue={thesisChapter(initial)}
   placeholder="예) 제2장 연구 방법"/>
  <span className="text-xs text-slate-500">장 번호와 제목을 입력하세요. 선택 사항입니다. (Optional)</span>
 </label>
}
function datedTitle(f){
 const date=val(f,'dueDate')
 const chapter=val(f,'chapter')
 return val(f,'title')+(chapter?'\n챕터: '+chapter:'')+(date?'\n예정일: '+date:'')
}
function DeadlineField({initial=''}){
 return <label className="block text-sm">예정일 (Due date)
  <input type="date" name="dueDate" max="9999-12-31" className={field} defaultValue={initial.match(deadlinePattern)?.[1]||''}/>
  <span className="text-xs text-slate-500">예정일을 지정하면 한 달 전부터 알림이 표시됩니다. (Set a due date for reminders starting one month ahead.)</span>
 </label>
}
function warningFor(g,today){
 if(!Object.hasOwn(indicators,g.category)||!['planned','revision'].includes(g.status))return null
 const month=g.category==='academic'&&g.title?.match(/\n학회 일정: (\d{4}-(?:0[1-9]|1[0-2]))$/)?.[1]
 if(month){
  const [y,m]=month.split('-').map(Number)
  const delta=(y-Number(today.slice(0,4)))*12+m-Number(today.slice(5,7))
  return delta===0||delta===1?{due:month,left:32+delta,tier:delta?3:2,label:'학회 예정 (Upcoming conference)',monthly:delta?'다음 달 (Next month)':'이번 달 (This month)'}:null
 }
 const due=g.title?.match(deadlinePattern)?.[1]
 if(!due)return null
 const [y,m,d]=due.split('-').map(Number)
 const end=Date.UTC(y,m-1,d),day=Date.parse(today)
 if(!Number.isFinite(end)||new Date(end).toISOString().slice(0,10)!==due)return null
 const lastDay=new Date(Date.UTC(y,m-1,0)).getUTCDate()
 const start=Date.UTC(y,m-2,Math.min(d,lastDay))
 if(day<start||day>end)return null
 const left=(end-day)/86400000
 const tier=left<=3?0:left<=7?1:left<=14?2:3
 return {due,left,tier,label:['3일 이내 (Within 3 days)','1주 이내 (Within 1 week)','2주 이내 (Within 2 weeks)','1개월 이내 (Within 1 month)'][tier]}
}
function usePeriodAlerts(uid,period,today){
 const base=['lab_performance',uid,'periods',period]
 const goals=useLive([...base,'goals'],!!uid)
 const summary=useLive([...base,'summary'],!!uid)
 if(goals.error||summary.error)return {error:true,items:[]}
 if(!goals.ready||!summary.ready||summary.rows.some(r=>r.id==='evaluation'))return {items:[]}
 return {items:goals.rows.flatMap(g=>{
  const warning=warningFor(g,today)
  return warning?[{...warning,g,period}]:[]
 })}
}
const alertColors=['border-red-500 bg-red-50 text-red-900','border-orange-500 bg-orange-50 text-orange-900','border-amber-500 bg-amber-50 text-amber-900','border-blue-500 bg-blue-50 text-blue-900']
export function PerformanceAlerts({uid,onOpen}){
 const [today,setToday]=useState(now)
 useEffect(()=>{
  const refresh=()=>setToday(now())
  const timer=setInterval(refresh,60000)
  window.addEventListener('focus',refresh)
  return ()=>{clearInterval(timer);window.removeEventListener('focus',refresh)}
 },[])
 const half=Number(today.slice(0,4))*2+(Number(today.slice(5,7))>6?1:0)
 const key=n=>Math.floor(n/2)+'-H'+(n%2+1)
 const previous=usePeriodAlerts(uid,key(half-1),today)
 const current=usePeriodAlerts(uid,key(half),today)
 const next=usePeriodAlerts(uid,key(half+1),today)
 const batches=[previous,current,next]
 const items=batches.flatMap(b=>b.items).sort((a,b)=>a.left-b.left)
 const failed=batches.some(b=>b.error)
 if(!items.length&&!failed)return null
 return <section aria-live="polite" className={panel}>
  <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">개인 성과 예정일 알림 (Upcoming performance deadlines) · {items.length}건</h2>
   {onOpen&&<button type="button" className={outline} onClick={onOpen}>개인 성과 관리 (My performance)</button>}
  </div>
  {failed&&<p className="text-sm text-red-700">일부 반기의 예정일을 불러오지 못했습니다. (Some semester deadlines could not be loaded.)</p>}
  {items.map(({g,period,due,left,tier,label,monthly})=><div key={period+'/'+g.id} className={'rounded-lg border-l-4 p-3 text-sm '+alertColors[tier]}>
   <div className="flex flex-wrap items-center gap-2"><b>{monthly||(left?'D-'+left:'오늘 마감 (Due today)')}</b><span>{label} · {due}</span></div>
   <p className="mt-1 break-words font-semibold">{goalDisplay(g.title.split('\n')[0])}</p>
   <p className="text-xs">{period.replace('-H1','년 상반기 (first half)').replace('-H2','년 하반기 (second half)')} · {categories[g.category]} · {stateLabel(g)}</p>
  </div>)}
 </section>
}
function PIEditGoal({g,base,linked,perform,onCancel}){
 const [category,setCategory]=useState(g.category)
 async function save(e){
  e.preventDefault();const f=new FormData(e.currentTarget),target=Number(f.get('target')),actual=Number(f.get('actual'))
  const prefix=category==='ip'&&g.category==='ip'?inventionPrefix(g.title):''
  const next={category,title:category==='publication'?'['+val(f,'indicator')+'] '+paperTitle(f):category==='academic'?'['+val(f,'indicator')+'] '+academicTitle(f):prefix+datedTitle(f),target,unit:val(f,'unit'),actual,summary:val(f,'summary'),evidence:val(f,'evidence'),reason:val(f,'reason'),linkedKey:val(f,'linkedKey'),feedback:val(f,'feedback')}
  const editReason=val(f,'editReason')
  if(editReason===approvalReason){await perform(async()=>{throw Error('목표 승인 버튼을 사용하세요. (Use the goal approval button.)')});return}
  const status=g.status==='approved'?'submitted':g.status
  if(category==='thesis'&&next.title.length>500){await perform(async()=>{throw Error('목표와 챕터를 '+(next.title.length-500)+'자 이상 줄여 주세요. (Shorten the title or chapter.)')});return}
  if(next.title.length>500||!val(f,"title")||!next.title||!next.unit||!editReason||!Number.isInteger(target)||target<1||target>100000||!Number.isInteger(actual)||actual<0||actual>100000||((status==='submitted'||actual>0)&&(!next.summary||(actual>0&&!next.evidence&&!next.linkedKey)||(actual<target&&!next.reason)))){await perform(async()=>{throw Error('목표, 실적, 증빙, 미달 사유 및 수정 사유를 확인하세요. (Check goal, results, evidence and edit reason.)')});return}
  const ok=await perform(()=>runTransaction(db,async tx=>{
   const ref=doc(db,...base,'goals',g.id),snap=await tx.get(ref)
   if(!snap.exists())throw Error('성과 기록이 없습니다. (Goal not found.)')
   const current=snap.data()
   const keys=Object.keys(next).concat('status')
   if(keys.some(k=>current[k]!==g[k])||(current.piEditCount||0)!==(g.piEditCount||0))throw Error('다른 사용자가 수정했습니다. 최신 기록을 확인하세요. (Record changed; reopen edit.)')
   const count=(current.piEditCount||0)+1
   const before=Object.fromEntries(keys.map(k=>[k,current[k]]))
   tx.set(doc(ref,'pi_edits',String(count)),{before,reason:editReason,editedAt:serverTimestamp()})
   tx.update(ref,{...next,status,piEditCount:count,piEditedAt:serverTimestamp(),piEditReason:editReason})
  }))
  if(ok)onCancel()
 }
 return <form className="rounded-lg bg-[#F6F7F9] border border-[#D9DEE6] p-3 space-y-3" onSubmit={save}>
 <div className="flex justify-between items-center gap-2"><h4 className="font-semibold text-[#72582D]">PI 성과 수정 (Edit Performance)</h4><button type="button" className={outline} onClick={onCancel}>취소 (Cancel)</button></div>
 {g.status==='planned'&&goalApproved(g)&&<p className="text-sm text-amber-800">수정 후 목표를 다시 승인해 주세요. (Approve the goal again after editing.)</p>}
 {g.status==='approved'&&<p className="text-xs text-red-700">승인된 성과를 수정하면 검토 대기 상태로 전환됩니다. 저장 후 다시 승인하세요. (Approved results require reapproval after editing.)</p>}
 <label className="text-sm">성과 영역 (Category)<select className={field} value={category} onChange={e=>setCategory(e.target.value)}>{Object.entries(categories).filter(([k])=>k!=="project").map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
 {category==='thesis'&&<ChapterField initial={g.category==='thesis'?g.title:''}/>}
 {category==='publication'?<PaperFields initial={g.category==='publication'?g.title:''}/>:category==='academic'?<AcademicFields initial={g.category==='academic'?g.title:''}/>:category==='ip'?<InventionName initial={g.category==='ip'?g.title:''}/>: <label className="text-sm">목표 및 성과명 (Title)<input name="title" required maxLength={500} defaultValue={g.title.replace(deadlinePattern,'').replace(chapterPattern,'')} className={field}/></label>}
 {category!=='publication'&&category!=='academic'&&<DeadlineField initial={g.title}/>}
 <div className="grid gap-2 sm:grid-cols-3"><label className="text-sm">목표 수량 (Target)<input name="target" type="number" min="1" max="100000" step="1" required defaultValue={g.target} className={field}/></label><label className="text-sm">실제 수량 (Actual)<input name="actual" type="number" min="0" max="100000" step="1" required defaultValue={g.actual||0} className={field}/></label><label className="text-sm">단위 (Unit)<input name="unit" required maxLength={50} defaultValue={displayTerm(g.unit)} className={field}/></label></div>
 { [['summary','실제 성과 및 결과물 (Results)',20000],['evidence','증빙자료 / 링크 (Evidence)',4000],['reason','미달성 원인 / 개선계획 (Reason & Improvement)',10000],['feedback','PI 의견 (PI Feedback)',10000]].map(([k,l,max])=><label key={k} className="block text-sm">{l}<textarea name={k} className={field} rows={2} maxLength={max} defaultValue={g[k]||''}/></label>)}
 <label className="text-sm">확정 프로젝트 성과 연결 (Linked Output)<select className={field} name="linkedKey" defaultValue={g.linkedKey||''}><option value="">없음 (None)</option>{g.linkedKey&&!linked.some(o=>outputKey(o)===g.linkedKey)&&<option value={g.linkedKey}>기존 연계 성과 (Existing link)</option>}{linked.map(o=><option key={outputKey(o)} value={outputKey(o)}>{o.title}</option>)}</select></label>
 <label className="text-sm">수정 사유 (Reason for Edit) *<textarea name="editReason" required maxLength={1000} rows={2} className={field}/></label>
 <button className={btn}>수정 저장 (Save Changes)</button></form>
}
function PIEditHistory({base,g}){
 const history=useLive([...base,'goals',g.id,'pi_edits'],Boolean(g.piEditCount))
 return <details className="rounded border border-[#E4E7EC] p-2 text-xs"><summary className="cursor-pointer text-[#72582D]">PI 승인·수정 이력 (PI approval and edit history) · {g.piEditCount}건</summary>{history.error&&<p className="text-red-700">{history.error}</p>}{!history.ready&&!history.error&&<p>조회 중 (Loading)</p>}{[...history.rows].sort((a,b)=>Number(b.id)-Number(a.id)).map(h=><div key={h.id} className="border-t border-[#E4E7EC] py-2 space-y-1"><p className="font-medium">기록 (Records) {h.id} · {h.editedAt?.toDate?.().toLocaleString('ko-KR')||''}</p><p className="whitespace-pre-wrap break-words">수정 사유 (Reason for edit): {displayTerm(h.reason)}</p><p>수정 전 (Before edit): {h.before?.title} · {h.before?.actual}/{h.before?.target} {h.before?.unit} · {statuses[h.before?.status]}</p>{[['summary','성과 (Performance)'],['evidence','증빙 (Evidence)'],['reason','미달 사유 (Reason for shortfall)'],['feedback','PI 의견 (PI comments)'],['linkedKey','연계 성과 (Linked output)']].map(([k,l])=>h.before?.[k]?<p key={k} className="whitespace-pre-wrap break-words">{l}: {h.before[k]}</p>:null)}</div>)}</details>
}
function DeleteGoal({base,g,member}){
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 async function remove(){
  if(busy)return
  const message=[
   '개인성과 1건을 삭제하시겠습니까? (Delete this performance record?)',
   member+' · '+base[3],goalDisplay(g.title),
   stateLabel(g)+' · '+g.actual+' / '+g.target+' '+displayTerm(g.unit),
   '목표와 실적이 함께 삭제되며 되돌릴 수 없습니다. 연결된 프로젝트는 유지됩니다.',
   'The goal and result will be permanently deleted. Linked projects will remain.'
  ].join('\n')
  if(!window.confirm(message))return
  setBusy(true)
  setError('')
  try{
   const ref=doc(db,...base,'goals',g.id)
   await checkedChange(ref,g,async tx=>{
    const evaluation=await tx.get(doc(db,...base,'summary','evaluation'))
    if(evaluation.exists())throw Error('반기 평가가 확정되어 삭제할 수 없습니다. (Evaluation finalized.)')
    tx.delete(ref)
   })
  }catch(e){
   setError(e.code?'삭제하지 못했습니다. PI 권한과 연결 상태를 확인하세요. (Check PI access and connection.)':e.message)
  }finally{setBusy(false)}
 }
 return <span className="inline-flex flex-wrap items-center gap-2">
  <button type="button" disabled={busy} onClick={remove} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50">
   <Trash2 size={15} aria-hidden="true"/>{busy?'삭제 중 (Deleting…)':'성과 삭제 (Delete)'}
  </button>
  {error&&<span role="alert" className="text-sm text-red-700">{error}</span>}
 </span>
}

function GoalCard({g,base,member,canStudent,isAdmin,locked,linked,perform}){
 const [actual,setActual]=useState(String(g.actual??0)),[summary,setSummary]=useState(g.summary||''),[evidence,setEvidence]=useState(g.evidence||''),[reason,setReason]=useState(g.reason||''),[linkedKey,setLinkedKey]=useState(g.linkedKey||''),[feedback,setFeedback]=useState(g.feedback||'')
 useEffect(()=>{setActual(String(g.actual??0));setSummary(g.summary||'');setEvidence(g.evidence||'');setReason(g.reason||'');setLinkedKey(g.linkedKey||'');setFeedback(g.feedback||'')},[g.status,g.actual,g.summary,g.evidence,g.reason,g.linkedKey,g.feedback])
 const [piEditing,setPIEditing]=useState(false)
 const [requesting,setRequesting]=useState(false)
 const editable=canStudent&&!locked&&((g.status==='planned'&&goalApproved(g))||(g.status==='revision'&&goalApproved(g)))
 useEffect(()=>setRequesting(false),[g.status,g.piEditCount])
 const review=isAdmin&&!locked&&!piEditing&&g.status==='submitted'&&goalApproved(g)
 const ref=doc(db,...base,'goals',g.id)
 function submit(e){e.preventDefault();if(!editable)return;const n=Number(actual);if(!Number.isInteger(n)||n<1||n>100000||!summary.trim()||(n>0&&!evidence.trim()&&!linkedKey)||(n<g.target&&!reason.trim()))return perform(async()=>{throw Error('실적, 증빙 및 미달 사유를 확인하세요. (Check results, evidence and reason.)')});return perform(()=>checkedChange(ref,g,tx=>tx.update(ref,{actual:n,summary:summary.trim(),evidence:evidence.trim(),reason:reason.trim(),linkedKey,status:'submitted',submittedAt:serverTimestamp()})))}
 function approve(status){if(status==='revision'&&!feedback.trim())return perform(async()=>{throw Error('수정 요청 사유를 입력하세요. (Enter revision feedback.)')});return perform(()=>checkedChange(ref,g,tx=>tx.update(ref,{status,feedback:feedback.trim(),reviewedAt:serverTimestamp()})))}
 return <article className="rounded-lg border border-[#E4E7EC] p-3 space-y-2"><div className="flex flex-wrap justify-between gap-2"><div><b className="break-words">{goalDisplay(g.title.split('\n')[0])}</b>{g.title.includes('\n')&&<p className="whitespace-pre-line break-words text-sm text-slate-700">{goalDisplay(g.title.split('\n').slice(1).join('\n'))}</p>}<p className="text-xs text-slate-600">{categories[g.category]} · {g.month?'기존 월별 목표 (Previous monthly goal) '+g.month+' · ':''}반기 목표 (Half-year goal) {g.target} {displayTerm(g.unit)}</p></div><div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold text-[#72582D]">{stateLabel(g)}</span>{isAdmin&&!locked&&<button type="button" className={outline} onClick={()=>setPIEditing(v=>!v)}>{piEditing?'닫기 (Close)':'성과 수정 (Edit)'}</button>}{isAdmin&&!locked&&!piEditing&&<DeleteGoal base={base} g={g} member={member}/>}</div></div>{piEditing&&isAdmin&&!locked&&<PIEditGoal g={g} base={base} linked={linked} perform={perform} onCancel={()=>setPIEditing(false)}/>}
 <div className="flex items-center gap-2"><div className="h-2 flex-1 rounded bg-[#F3EBDD]"><div className="h-full rounded bg-[#A6864A]" style={{width:Math.min(100,rate(g))+'%'}}/></div><b className="text-red-700">승인 기준 (Approval criteria) {rate(g)}%</b></div>
 {needsGoal(g)&&!locked&&!piEditing&&(isAdmin?<button type="button" className={btn} onClick={()=>perform(()=>approveGoal(ref,g))}>목표 승인 (Approve goal)</button>:<p className="text-sm text-slate-600">PI가 목표를 승인하면 실적 승인을 요청할 수 있습니다. (Request approval of results after the PI approves the goal.)</p>)}
 {editable&&<button type="button" className={requesting?outline:btn} onClick={()=>setRequesting(v=>!v)}>{requesting?'닫기 (Close)':'실적 승인 요청 (Request result approval)'}</button>}
 {editable&&requesting?<form onSubmit={submit} className="space-y-2"><label className="text-sm">달성 실적 (Achieved) · {displayTerm(g.unit)}<input className={field} type="number" min="1" max="100000" step="1" required value={actual} onChange={e=>setActual(e.target.value)}/></label><p className="text-sm text-[#72582D]">입력 기준 (Entry guidelines) {actual!==""?fmt(Math.round(100*Number(actual)/g.target)):"—"} · 승인 후 달성률에 반영됩니다. (Counts after approval.)</p><label className="text-sm">실제 성과 및 결과물 (Results)<textarea className={field} required placeholder={resultHint(g)} maxLength={20000} value={summary} onChange={e=>setSummary(e.target.value)}/></label><label className="text-sm">증빙자료 / 링크 (Evidence)<Hint id="proof"/> {Number(actual)>0&&!linkedKey&&"· 필수 또는 성과 연결 (Required unless linked)"}<textarea className={field} maxLength={4000} value={evidence} onChange={e=>setEvidence(e.target.value)}/></label><label className="text-sm">확정 프로젝트 성과 연결 (Linked Output)<select className={field} value={linkedKey} onChange={e=>setLinkedKey(e.target.value)}><option value="">없음 (None)</option>{linked.map(o=><option key={outputKey(o)} value={outputKey(o)}>{o.title}</option>)}</select></label><label className="text-sm">미달성 원인 / 개선계획 (Reasons and action plan) {Number(actual)<g.target&&"· 필수 (Required)"}<textarea className={field} maxLength={10000} value={reason} onChange={e=>setReason(e.target.value)}/></label><button className={btn}>실적 승인 요청 제출 (Submit for approval)</button></form>:<div className="text-sm space-y-1"><p>실적 (Actual): {g.actual||0} / {g.target} {displayTerm(g.unit)}</p>{g.summary&&<p className="whitespace-pre-wrap break-words">{g.summary}</p>}{g.evidence&&(safeUrl(g.evidence)?<a href={g.evidence} target="_blank" rel="noreferrer" className="underline text-[#8B6F3D]">증빙자료 (Evidence)</a>:<p className="whitespace-pre-wrap break-words">증빙 (Evidence): {g.evidence}</p>)}{g.linkedKey&&<p className="break-words">연계 성과 (Linked output): {linked.find(o=>outputKey(o)===g.linkedKey)?.title||g.linkedKey}</p>}{g.reason&&<p className="whitespace-pre-wrap break-words">미달 원인 (Reason for shortfall): {g.reason}</p>}</div>}
 {g.feedback&&<p className="rounded bg-[#F6F7F9] p-2 text-sm whitespace-pre-wrap break-words">PI 의견 (PI comments): {g.feedback}</p>}
 {Boolean(g.piEditCount)&&<PIEditHistory base={base} g={g}/>}
 {review&&<div className="space-y-2"><label className="text-sm">PI 평가 의견 (Review Feedback)<textarea className={field} maxLength={10000} value={feedback} onChange={e=>setFeedback(e.target.value)}/></label><div className="flex gap-2"><button className={btn} onClick={()=>approve('approved')}>실적 승인 (Approve result)</button><button className={outline} onClick={()=>approve('revision')}>수정 요청 (Request Revision)</button></div></div>}</article>
}
function ReviewForm({record,month,goals,base,perform,isAdmin,canStudent,locked}){
 const [editing,setEditing]=useState(false)
 async function save(e){e.preventDefault();const f=new FormData(e.currentTarget)
 const data=isAdmin?{month,meetingDate:val(f,'meetingDate'),feedback:val(f,'feedback'),improvement:val(f,'improvement'),nextGoals:val(f,'nextGoals'),participation:Number(f.get('participation')),contribution:Number(f.get('contribution')),safety:Number(f.get('safety')),reviewedAt:serverTimestamp()}:{month,selfAssessment:val(f,'selfAssessment'),selfUpdatedAt:serverTimestamp()}
 const ok=await perform(()=>setDoc(doc(db,...base,'reviews',month),data,{merge:true}));if(ok)setEditing(false)
 }
 return <section className={panel}><div className="flex justify-between gap-2"><div><h3 className="font-semibold">월별 개인평가 미팅 (Monthly review) · {month}</h3><p className="text-xs text-slate-600">(Monthly Evaluation Meeting)</p></div>{!locked&&(isAdmin||canStudent)&&<button className={outline} onClick={()=>setEditing(v=>!v)}>{editing?'취소 (Cancel)':isAdmin?'평가 기록 (Record Review)':'자체평가 등록 (Self Assessment)'}</button>}</div><p className="text-sm">반기 연구목표 진행 상황, 주요 논의 사항 및 다음 미팅까지의 개선 방향을 기록합니다. (Discuss progress toward half-year goals.)</p>
 {record?.selfAssessment&&<p className="text-sm whitespace-pre-wrap break-words">학생 자체평가 (Self-assessment): {record.selfAssessment}</p>}
 {record?.reviewedAt&&<div className="space-y-1 text-sm"><p>미팅 일자 (Meeting date): {record.meetingDate}</p><p className="whitespace-pre-wrap break-words">PI 평가 (PI assessment): {record.feedback}</p><p className="whitespace-pre-wrap break-words">개선사항 (Improvements): {record.improvement}</p><p className="whitespace-pre-wrap break-words">다음 미팅까지 추진사항 (Actions before next meeting): {record.nextGoals}</p><p>연구 참여도 (Research engagement) {record.participation}/5 · 연구실 기여도 (Lab contribution) {record.contribution}/5 · 안전수칙 (Safety) {record.safety}/5</p></div>}
 {editing&&!locked&&<form className="space-y-2" onSubmit={save}>{isAdmin?<><label>미팅 일자 (Date)<input required type="date" className={field} name="meetingDate" defaultValue={record?.meetingDate||now()}/></label>{[['feedback','PI 평가 의견 (PI assessment)'],['improvement','개선사항 (Improvements)'],['nextGoals','다음 미팅까지 추진사항 (Actions before next meeting)']].map(([k,l])=><label key={k} className="block text-sm">{l}<textarea required name={k} maxLength={10000} className={field} defaultValue={record?.[k]||''}/></label>)}<div className="grid gap-2 sm:grid-cols-3">{[['participation','연구 참여도 (Research engagement)'],['contribution','연구실 기여도 (Lab contribution)'],['safety','안전수칙 준수 (Safety compliance)']].map(([k,l])=><label key={k} className="text-sm">{l} (1–5)<select name={k} className={field} defaultValue={record?.[k]||3}>{[1,2,3,4,5].map(n=><option key={n}>{n}</option>)}</select></label>)}</div></>:<label className="text-sm">반기 목표 진행 상황, 연구 애로사항 및 미팅 논의 희망사항 (Progress, research challenges and topics for discussion)<textarea required name="selfAssessment" maxLength={10000} className={field} defaultValue={record?.selfAssessment||''}/></label>}<button className={btn}>저장 (Save)</button></form>}</section>
}
function HalfReview({base,record,goals,reviews,linked,isAdmin,perform,locked}){
 const [editing,setEditing]=useState(false)
 const submitted=goals.filter(pendingPI).length
 async function save(e){e.preventDefault();const f=new FormData(e.currentTarget);const ok=await perform(()=>runTransaction(db,async tx=>{const ref=doc(db,...base,'summary','evaluation');const old=await tx.get(ref);if(old.exists())throw Error('이미 확정된 평가입니다. (Already finalized.)');tx.set(ref,{goalCount:goals.length,approvedCount:goals.filter(g=>g.status==='approved').length,achievement:avg(goals)??0,reviewCount:reviews.filter(r=>r.reviewedAt).length,linkedKeys:linked.map(outputKey),publicationPoints:Number(f.get('publicationPoints')),patentPoints:Number(f.get('patentPoints')),otherPoints:Number(f.get('otherPoints')),feedback:val(f,'feedback'),stipendDecision:val(f,'stipendDecision'),excellent:f.get('excellent')==='on',finalizedAt:serverTimestamp()})}));if(ok)setEditing(false)}
 return <section className={panel}><div className="flex justify-between gap-2"><div><h3 className="font-semibold">반기 종합평가 (Half-year Evaluation)</h3><p className="text-xs text-slate-600">확정 후 평가 기간의 기록은 잠깁니다. (Finalization locks this period.)</p></div>{isAdmin&&!locked&&<button className={outline} disabled={submitted>0||!goals.length||!reviews.some(r=>r.reviewedAt)} onClick={()=>setEditing(v=>!v)}>종합평가 작성 (Finalize)</button>}</div>
 <p className="text-sm">목표 (Target) {record?.goalCount??goals.length}건 · 승인 (items · Approved) {record?.approvedCount??goals.filter(g=>g.status==='approved').length}건 · 달성률 (items · Attainment) <b className="text-red-700">{fmt(record?.achievement??avg(goals))}</b> · 평가 미팅 (Reviews) {record?.reviewCount??reviews.filter(r=>r.reviewedAt).length}회 (times)</p>
 {record?<div className="space-y-2 text-sm"><p className="font-semibold text-[#72582D]">평가 확정 (Finalized)</p><p>논문 (Papers) {record.publicationPoints}점 · 특허 (points · Patents) {record.patentPoints}점 · 기타 (points · Other) {record.otherPoints}점 · 합계 (points · Total) <b>{record.publicationPoints+record.patentPoints+record.otherPoints}점 (points)</b></p><p className="whitespace-pre-wrap break-words">종합 의견 (Overall comments): {record.feedback}</p><p className="whitespace-pre-wrap break-words">인건비 조정 검토 (Stipend review): {record.stipendDecision}</p><p>우수 연구원 (Outstanding researcher): {record.excellent?'선정 (Selected)':'미선정 (Not selected)'}</p></div>:<p className="text-xs text-slate-600">확정된 점수 기준표에 따라 PI가 점수를 직접 입력합니다. 인건비는 자동 변경되지 않습니다. (PI assigns points; no automatic stipend change.)</p>}
 {editing&&!locked&&isAdmin&&<form onSubmit={save} className="space-y-2"><div className="grid gap-2 sm:grid-cols-3">{[['publicationPoints','논문 점수 (Paper score)'],['patentPoints','특허 점수 (Patent score)'],['otherPoints','기타 점수 (Other score)']].map(([k,l])=><label key={k} className="text-sm">{l}<input required type="number" min="0" max="100000" step="0.25" name={k} className={field} defaultValue="0"/></label>)}</div><label className="text-sm">종합 평가 의견 (Overall assessment)<textarea required maxLength={10000} name="feedback" className={field}/></label><label className="text-sm">인건비 조정 검토 의견 (Stipend review comments)<textarea required maxLength={10000} name="stipendDecision" className={field} placeholder="유지 / 조정 검토 및 근거 (Maintain or adjust, with reasons)"/></label><label className="flex gap-2 text-sm"><input type="checkbox" name="excellent"/>우수 연구원 선정 (Excellent Researcher)</label><button type="submit" className={btn} onClick={e=>{if(!window.confirm('반기 평가를 확정하면 수정할 수 없습니다. 확정하시겠습니까? (Finalized reviews cannot be edited. Proceed?)'))e.preventDefault()}}>반기 평가 확정 (Finalize)</button></form>}</section>
}
function participation(projects,uid,months){
 const first=months[0],last=months[5],rows=[]
 const overlaps=(start,end)=>(!start||String(start).slice(0,7)<=last)&&(!end||String(end).slice(0,7)>=first)
 for(const p of projects){
  if(!uid||p.workflowStage==='planning')continue
  const start=p.startDate||(p.year?p.year+'-01':'')
  const end=p.endDate||(!p.startDate&&p.year&&p.workflowStage==='outputs'?p.year+'-12':'')
  const role=p.pi?.uid===uid?'PI':p.pl?.uid===uid?'PL':p.members?.some(m=>m.uid===uid)?'PM':''
  const core=!!role&&overlaps(start,end)
  const subs=(p.subprojects||[]).filter(s=>(
   s.participantIds?.includes(uid)||(p.pi?.uid===uid&&p.pi.email&&s.participantIds?.includes('pi:'+p.pi.email))
  )&&overlaps(s.startDate||start,s.dueDate||end))
  if(core||subs.length)rows.push({p,role:core?role:'',subs})
 }
 return rows
}
function ProjectRecords({rows,notice,legacy,deleteBase,member}){
 return <section className={panel}>
  <h3 className="font-semibold text-[#72582D]">{categories.project}</h3>
  <p className="text-sm">{notice||'등록된 참여자와 선택 반기에 겹치는 과제 기간을 기준으로 표시합니다. 참여자 변경은 프로젝트 관리에서 할 수 있습니다. (Based on recorded participants and dates overlapping this half-year. Edit participants in Projects.)'}</p>
  {!notice&&!rows.length&&<p>해당 반기에 참여한 프로젝트가 없습니다. (No project participation in this period.)</p>}
  {rows.map(({p,role,subs})=><article key={p.id} className="rounded-lg border border-slate-200 p-4 space-y-2 break-words">
   <div className="text-xs text-slate-500">{role?'핵심 프로젝트 (Core project) · '+role:'소속 핵심 프로젝트 (Parent project)'} · {p.startDate||p.year||'시작일 미등록 (No start date)'} ~ {p.endDate||'종료일 미등록 (No end date)'}</div>
   <h4 className="font-semibold">{p.title}</h4>
   {subs.map(s=><div key={s.id} className="border-t border-slate-100 pt-2 text-sm">세부 (Subproject) · {s.title}
    <p className="text-xs text-slate-500">{s.startDate||'시작일 미등록 (No start date)'} ~ {s.dueDate||'목표일 미등록 (No due date)'}</p></div>)}
  </article>)}
  {!!legacy.length&&<details><summary>기존 수기 기록 · 집계 제외 (Legacy entries excluded) ({legacy.length})</summary>
   {legacy.map(g=><p key={g.id} className="text-sm break-words">{goalDisplay(g.title)} · {g.actual} / {g.target} {displayTerm(g.unit)} · {stateLabel(g)} {g.summary} {deleteBase&&<DeleteGoal base={deleteBase} g={g} member={member}/>}</p>)}</details>}
 </section>
}
function AreaDetails({category,period,member,busy,locked,error,onDismiss,children}){
 const ref=useRef(null)
 useEffect(()=>{
  const el=ref.current
  if(!el)return
  const previous=document.body.style.overflow
  el.showModal()
  document.body.style.overflow='hidden'
  return ()=>{el.close();document.body.style.overflow=previous}
 },[category])
 if(category==='all')return children
 return <dialog ref={ref} aria-label={categories[category]+' 상세 내역 (Details)'}
  onCancel={e=>{e.preventDefault();if(!busy)onDismiss()}}
  className="m-auto w-[94vw] max-w-3xl max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-900/45">
  <header className="sticky top-0 z-10 border-b border-slate-200 bg-white px-4 py-3">
   <div className="flex items-center justify-between gap-2">
    <div><p className="text-xs text-slate-500">{member} · {period.replace('-H1','년 상반기 (first half)').replace('-H2','년 하반기 (second half)')}</p>
     <h2 className="font-semibold">{categories[category]}</h2></div>
    <button type="button" disabled={busy} className={outline} onClick={onDismiss}>닫기 (Close)</button>
   </div>
   {locked&&<p className="text-sm">평가가 확정되어 조회만 가능합니다. (Review finalized. Read only.)</p>}
   {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
  </header>
  <div className="p-3 sm:p-5">{children}</div>
 </dialog>
}
export default function IndividualPerformance({userUid,isAdmin,enabled,initialUid="",initialMonth="",reviewItem,onReviewReady,projects=[],sample=false,projectNotice=""}){
 const dir=useLive(['lab_users'],Boolean(isAdmin&&enabled))
 const members=dir.rows.filter(r=>['active','graduated'].includes(r.status))
 const [selected,setSelected]=useState(initialUid),[year,setYear]=useState((initialMonth||now()).slice(0,4)),[half,setHalf]=useState(Number((initialMonth||now()).slice(5,7))<=6?1:2),[monthNo,setMonthNo]=useState(Number(now().slice(5,7))),[tab,setTab]=useState('plan'),[category,setCategory]=useState('all'),[showGoalForm,setShowGoalForm]=useState(false),[goalCategory,setGoalCategory]=useState('thesis'),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const uid=isAdmin?selected:userUid
 const memberName=members.find(m=>m.id===uid)?.profile?.name||uid
 const period=year+'-H'+half
 const months=Array.from({length:6},(_,i)=>year+'-'+String(i+1+(half-1)*6).padStart(2,'0'))
 const month=months.find(m=>Number(m.slice(5))===monthNo)||months[0]
 const valid=Boolean(enabled&&uid&&/^20\d{2}$/.test(year))
 const base=['lab_performance',uid||'none','periods',period]
 const gs=useLive([...base,'goals'],valid),rs=useLive([...base,'reviews'],valid),ss=useLive([...base,'summary'],valid)
 const notice=projectNotice||(sample?'예시 프로젝트는 집계하지 않습니다. (Sample projects excluded.)':'')
 const rows=participation(notice?[]:projects,uid,months)
 const coreCount=rows.filter(row=>row.role).length
 const subCount=rows.reduce((n,row)=>n+row.subs.length,0)
 const legacy=gs.rows.filter(g=>g.category==='project')
 const goals=gs.rows.filter(g=>Object.hasOwn(indicators,g.category)),reviews=rs.rows,summary=ss.rows.find(r=>r.id==='evaluation'),locked=Boolean(summary)
 const ready=valid&&gs.ready&&rs.ready&&ss.ready
 const assigned=notice?[]:personalOutputs(projects,uid)
 const currentOutputs=assigned.filter(o=>o.period===period)
 const linked=sample?[]:confirmedOutputs(projects,year).filter(o=>months.includes(o.actualDate?.slice(0,7))&&(o.contributors||[]).some(c=>c.uid===uid))
 const canStudent=!isAdmin&&uid===userUid&&ready
 async function perform(fn){if(busy||!ready||locked)return false;setBusy(true);setError('');try{await fn();return true}catch(e){setError(e.message||'저장 실패 (Save failed)');return false}finally{setBusy(false)}}
 async function addGoal(e){e.preventDefault();if(!canStudent||locked)return;const form=e.currentTarget,f=new FormData(form);const target=Number(f.get('target'));if(!Object.hasOwn(indicators,val(f,'category'))||!Number.isInteger(target)||target<1||target>100000)return;const title=(val(f,'indicator')?'['+val(f,'indicator')+'] ':'')+(val(f,'category')==='publication'?paperTitle(f):val(f,'category')==='academic'?academicTitle(f):datedTitle(f))
  if(title.length>500){setError('목표와 챕터를 '+(title.length-500)+'자 이상 줄여 주세요. (Shorten the title or chapter.)');return}
  const ok=await perform(()=>addDoc(collection(db,...base,'goals'),{category:val(f,'category'),title,target,unit:val(f,'unit'),status:'planned',actual:0,summary:'',evidence:'',reason:'',linkedKey:'',feedback:'',createdBy:userUid,createdAt:serverTimestamp()}));if(ok){form.reset();if(category!=='all')setCategory(val(f,'category'));setShowGoalForm(false)}}
 return <section className="space-y-4"><PageTitle page="individual"/>
 {enabled&&!isAdmin&&userUid&&<PerformanceAlerts uid={userUid}/>}
 {!enabled&&<p className={panel}>Firebase 접근 설정 활성화 필요 (Activate access configuration).</p>}
 <div className={panel+' grid gap-3 sm:grid-cols-3'}>{isAdmin&&<label className="text-sm">연구실원 (Researcher)<select className={field} value={selected} onChange={e=>{setSelected(e.target.value);setError('')}}><option value="">선택 (Select)</option>{members.map(r=><option key={r.id} value={r.id}>{r.profile?.name} / {r.profile?.englishName} · {r.role}</option>)}</select></label>}<label className="text-sm">연도 (Year)<input className={field} type="number" min="2000" max="2099" value={year} onChange={e=>setYear(e.target.value)}/></label><label className="text-sm">반기 (Half-year)<select className={field} value={half} onChange={e=>setHalf(Number(e.target.value))}><option value={1}>상반기 (Jan–Jun)</option><option value={2}>하반기 (Jul–Dec)</option></select></label></div>
 {dir.error&&<p className="text-sm text-red-700">{dir.error}</p>}{[gs.error,rs.error,ss.error].some(Boolean)&&<p className="text-sm text-red-700">성과 데이터 조회 실패 (Check Firestore rules): {[gs.error,rs.error,ss.error].filter(Boolean).join(', ')}</p>}
 {!uid?<p className={panel}>평가할 연구실원을 선택하세요. (Select a researcher.)</p>:!ready?<p className={panel}>성과 데이터 연결 확인 중 (Checking performance data connection).</p>:<>
 <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[['반기 목표 (Half-year goal)',goals.length],['승인 실적 (Approved results)',goals.filter(g=>g.status==='approved').length],['검토 대기 (Pending review)',goals.filter(pendingPI).length],['반기 달성률 (Half-year attainment)',fmt(avg(goals))]].map(([l,v])=><div key={l} className="rounded-lg border border-[#E4E7EC] bg-white p-3"><p className="text-xs text-slate-600">{l}</p><p className="text-2xl font-bold text-[#72582D]">{v}</p></div>)}</div>
 <div className={panel}><div className="flex flex-wrap gap-5 items-center"><div className="relative h-28 w-28 shrink-0"><svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true"><circle cx="50" cy="50" r="40" stroke="#E4E7EC" strokeWidth="9" fill="none"/><circle cx="50" cy="50" r="40" stroke="#A6864A" strokeWidth="9" fill="none" strokeLinecap="round" strokeDasharray={(Math.max(0,Math.min(100,avg(goals)||0))/100*251.327)+" 251.327"} transform="rotate(-90 50 50)"/></svg><div className="absolute inset-0 flex items-center justify-center text-xl font-bold">{fmt(avg(goals))}</div></div><div className="flex-1 min-w-[200px]"><h3 className="font-semibold">반기 종합 달성률 (Half-year Achievement)</h3><p className="text-xs text-slate-500">승인된 실적 기준 · 월별 미팅은 진행 점검 (Based on approved results. Monthly meetings track progress.)</p><div className="mt-3 grid grid-cols-3 sm:grid-cols-6 gap-1">{months.map(m=>{const r=reviews.find(x=>x.id===m);return <div key={m} className={'rounded p-2 text-center text-xs '+(r?.reviewedAt?'bg-emerald-100 text-emerald-900':r?.selfAssessment?'bg-[#F3EBDD] text-[#72582D]':'bg-slate-100 text-slate-600')}><b>{Number(m.slice(5))}월</b><p>{r?.reviewedAt?'완료 (Completed)':r?.selfAssessment?'준비 (Preparation)':'미등록 (Not recorded)'}</p></div>})}</div></div></div></div>
 <div className={panel}><h3 className="font-semibold">반기 성과 영역별 달성률 (Half-year Achievement by Category)</h3>{Object.entries(categories).filter(([k])=>goals.some(g=>g.category===k)).map(([k,label])=>{const list=goals.filter(g=>g.category===k),r=avg(list);return <div key={k} className="space-y-1.5"><div className="flex items-center gap-2"><span className="flex-1 text-sm">{label}</span><span className="text-xs text-slate-600">승인 (Approved) {list.filter(g=>g.status==='approved').length} / {list.length}건</span><b className="w-14 text-right text-red-700">{fmt(r)}</b></div><div className="h-3.5 rounded bg-[#F3EBDD]"><div className="h-full rounded bg-[#A6864A]" style={{width:(r||0)+'%'}}/></div></div>})}{!goals.length&&<p className="text-sm text-slate-500">등록된 반기 목표 없음 (No half-year goals)</p>}<p className="text-xs text-slate-600">목표별 승인 실적 달성률(최대 100%)의 평균을 표시합니다. (Mean of approved goal completion rates, capped at 100%.)</p></div>
 <nav className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[['plan','반기 목표·성과','Half-year Goals & Results'],['review','월별 평가 미팅','Monthly Review'],['outputs','연계 연구성과','Linked Outputs'],['half','반기 종합평가','Half-year Evaluation']].map(([k,ko,en])=><button key={k} className={'rounded-lg border p-3 text-left '+(tab===k?'border-[#A6864A] bg-[#F3EBDD]':'border-[#E4E7EC] bg-white')} onClick={()=>setTab(k)}><span className="block font-medium text-sm">{ko}</span><span className="block text-xs text-slate-600">({en})</span></button>)}</nav>
 {locked&&<p className="rounded bg-[#F3EBDD] p-3 text-sm">반기 평가 확정 · 수정 잠금 (Finalized · Read only)</p>}
 {tab==='plan'&&<HistoryProvider key={uid+period} uid={uid} period={period} enabled={!gs.error}>{archive=><>
 {!gs.error&&<AchievementHistory archive={archive} period={period} goals={goals}/>}
 <section className={panel}>
 <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold text-[#72582D]">성과 영역별 목표 및 실적 (Goals and results by area)</h3><p className="text-xs text-slate-600">(Goals & Results by Category)</p></div><button type="button" aria-pressed={category==='all'} className={outline+(category==='all'?' bg-[#F3EBDD]':'')} onClick={()=>{setCategory('all');setShowGoalForm(false)}}><LayoutGrid className="mr-1 inline h-4 w-4"/>전체 보기 (All)</button></div>
 <p className="text-xs text-slate-600">연구원 목표 저장 → PI 목표 승인 → 연구원 실적 승인 요청 → PI 실적 승인 · 프로젝트 저자별 성과는 해당 영역에 자동 표시되며 개인 목표 달성률과 별도로 집계됩니다. (Save goal → PI approval → Submit result → PI approval. Project participation is counted automatically.)</p>
 <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{Object.entries(categories).map(([k,label])=>{const auto=currentOutputs.filter(o=>o.category===k),list=goals.filter(g=>g.category===k),approved=list.filter(g=>g.status==='approved').length,pending=list.filter(pendingPI).length,r=avg(list),Icon=categoryIcons[k];const split=label.lastIndexOf(' (');return <button key={k} type="button" aria-haspopup="dialog" aria-pressed={category===k} onClick={()=>{setError('');setCategory(k);setGoalCategory(k);setShowGoalForm(canStudent&&k!=='project'&&!locked&&!list.length&&!auto.length)}} className={'min-w-0 rounded-xl border p-4 text-left transition focus-visible:outline-2 focus-visible:outline-[#A6864A] '+(category===k?'border-[#A6864A] bg-[#F6F7F9] ring-1 ring-[#A6864A]':'border-[#E4E7EC] bg-white hover:bg-[#F6F7F9]')}><div className="flex items-start gap-2"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F3EBDD] text-[#8B6F3D]"><Icon className="h-5 w-5"/></span><span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold text-[#72582D]">{label.slice(0,split)}</span><span className="block break-words text-xs text-slate-600">{label.slice(split+2,-1)}</span></span><ChevronRight className="h-4 w-4 shrink-0 text-[#8B6F3D]"/></div>{k==='project'?<div className="mt-3 space-y-3">
 <div className="grid grid-cols-2 text-xs text-slate-600"><span>핵심 프로젝트 (Core projects)<b className="block text-xl text-slate-900">{notice?'—':coreCount}</b></span><span>세부 프로젝트 (Subprojects)<b className="block text-xl text-slate-900">{notice?'—':subCount}</b></span></div>
 <p className="text-xs text-[#72582D]">{notice||'참여 명단 자동 반영 · 상세 보기 (From participant lists · View details)'}</p></div>:<><div className="mt-3 grid grid-cols-3 gap-1">{[['목표 (Goals)',list.length],['승인 (Approved)',approved],['검토 대기 (Pending)',pending]].map(([l,v])=><div key={l} className="min-w-0"><span className="block break-words text-[11px] text-slate-600">{l}</span><span className="block text-xl font-bold tabular-nums text-[#72582D]">{v}</span></div>)}</div><div className="mt-3 flex items-center justify-between gap-2"><span className="text-xs text-slate-600">달성률 (Achievement)</span><b className="text-lg tabular-nums text-red-700">{fmt(r)}</b></div><div className="mt-1 h-2 rounded bg-[#F3EBDD]"><div className="h-full rounded bg-[#A6864A]" style={{width:(r||0)+'%'}}/></div>{auto.length>0&&<p className="mt-2 text-xs font-medium text-[#72582D]">프로젝트 연동 · 계획/진행 {auto.filter(o=>o.status!=='completed').length} · 확정 {auto.filter(o=>o.status==='completed').length}</p>}</>}</button>})}</div>
 <p className="text-xs text-slate-600">목표·승인·검토 대기는 등록 항목 수이며, 달성률은 목표별 승인 실적 달성률의 평균입니다. 서로 다른 단위의 수량은 합산하지 않습니다. (Counts refer to goal records; mixed units are not summed.)</p>
 </section>
 <AreaDetails category={category} period={period} member={isAdmin?members.find(m=>m.id===uid)?.profile?.name||'연구실원 (Lab members)':'내 성과 (My results)'} locked={locked} busy={busy} error={error}
 onDismiss={()=>{setCategory('all');setShowGoalForm(false);setError('')}}>
 {category==='project'&&valid&&!notice&&<NotebookPerformance key={uid+period} projects={projects} uid={uid} months={months}/>}
 {category!=='all'&&!gs.error&&<CategoryTable assigned={assigned} key={category} archive={archive} category={category} period={period} goals={goals} projects={projects} uid={uid} rows={rows} notice={notice} cardProps={{member:memberName,canStudent,isAdmin,locked:locked||busy,linked,perform}}/>}
 {(category==='all'||(category==='project'&&(notice||legacy.length>0||gs.error)))&&<ProjectRecords rows={category==='all'||gs.error?rows:[]} notice={notice||(category==='project'?'기존 수기 기록 (Legacy entries)':'')} legacy={legacy} deleteBase={isAdmin&&ready&&!locked&&!busy?base:null} member={memberName}/>}
 {category!=='project'&&<div className={panel}><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold text-[#72582D]">{category==='all'?'전체 반기 목표 및 성과 (All goals and results for this period)':categories[category]}</h3><p className="text-xs text-slate-600">{goals.filter(g=>category==='all'||g.category===category).length}개 목표 (Goals)</p></div>{!locked&&!showGoalForm&&canStudent&&<button type="button" className={btn} onClick={()=>{setGoalCategory(category==='all'?'thesis':category);setShowGoalForm(v=>!v)}}><Plus className="mr-1 inline h-4 w-4"/>지표별 목표 등록 (Add Goal)</button>}</div>
 {!locked&&canStudent&&showGoalForm&&<form className={panel+' grid gap-3 sm:grid-cols-2'} onSubmit={addGoal}><div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2"><h3 className="font-semibold">반기 성과목표 등록 (Add Half-year Goal)</h3><button type="button" className={outline} onClick={()=>setShowGoalForm(false)}>취소 (Cancel)</button></div>{category!=='all'?<input type="hidden" name="category" value={category}/>:<label className="text-sm">성과 영역 (Category)<select name="category" className={field} value={goalCategory} onChange={e=>setGoalCategory(e.target.value)}>{Object.entries(categories).filter(([k])=>k!=="project").map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>}<GoalFields key={uid+period+goalCategory} area={goalCategory}/><button className={btn} disabled={busy}>저장 및 목표 승인 요청 (Save and request goal approval)</button><p className="text-sm text-slate-600 sm:col-span-2">저장한 목표는 PI만 수정할 수 있습니다. (Only the PI can edit saved goals.)</p></form>}
 {(category==='all'||gs.error)&&<>{goals.filter(g=>category==='all'||g.category===category).map(g=><div key={uid+period+g.id} {...(reviewItem&&uid===reviewItem.uid&&g.id===reviewItem.key&&period===reviewItem.reviewPeriod?{ref:onReviewReady,tabIndex:-1,'data-review-target':true}:{})}><GoalCard member={memberName} g={g} base={base} canStudent={canStudent} isAdmin={isAdmin} locked={locked||busy} linked={linked} perform={perform}/></div>)}{!goals.some(g=>category==='all'||g.category===category)&&<p className="text-sm text-slate-500">등록된 목표 없음 (No goals)</p>}</>}</div>}</AreaDetails></>}</HistoryProvider>}
 {tab==='review'&&<><AttendanceReference uid={uid} months={[month]} enabled={enabled}/><section className={panel}><h3 className="font-semibold">월별 개인 미팅 현황 (Monthly Meeting Schedule)</h3><div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{months.map(m=>{const r=reviews.find(x=>x.id===m);return <button key={m} type="button" onClick={()=>setMonthNo(Number(m.slice(5)))} className={'rounded-lg border p-2 text-left '+(month===m?'border-[#A6864A] bg-[#F3EBDD]':'border-[#E4E7EC] bg-white')}><span className="block text-sm font-semibold">{Number(m.slice(5))}월</span><span className="block text-xs text-slate-600">{r?.reviewedAt?'미팅 완료 (Meeting completed)':r?.selfAssessment?'미팅 준비 (Prepare for meeting)':'미등록 (Not recorded)'}</span>{r?.meetingDate&&<span className="block text-xs text-slate-600">{r.meetingDate}</span>}</button>})}</div></section><label className="text-sm">미팅 월 (Meeting Month)<select className={field} value={month} onChange={e=>setMonthNo(Number(e.target.value.slice(5)))}>{months.map(m=><option key={m}>{m}</option>)}</select></label><ReviewForm key={uid+period+month} record={reviews.find(r=>r.id===month)} month={month} goals={goals} base={base} perform={perform} isAdmin={isAdmin} canStudent={canStudent} locked={locked||busy}/></>}
 {tab==='outputs'&&<section className={panel}>{notice&&<p role="status">{notice}</p>}<h3 className="font-semibold">프로젝트 성과 계획 (Output plans)</h3>{currentOutputs.filter(o=>o.status!=='completed').map(o=><OutputDetails key={o.key} output={o}/>)}{!currentOutputs.some(o=>o.status!=='completed')&&<p>연동된 계획 없음 (No plans)</p>}<h3 className="font-semibold">핵심·세부 프로젝트 확정 성과 (Confirmed project outputs) ({linked.length})</h3><p className="text-xs text-slate-600">동일 유형·식별자 중복 제외, 기여자 UID 및 실제 확정일 기준. (Deduplicated confirmed outputs.)</p>{linked.map(o=><article key={outputKey(o)} className="border-t border-[#E4E7EC] pt-2 text-sm"><b>{o.title}</b><p className="text-xs text-slate-600">{OUTPUT_TYPES[o.type]} · {o.actualDate} · {o.projectTitle} / {o.subprojectTitle}</p><p>{(o.contributors||[]).filter(c=>c.uid===uid).map(c=>CONTRIBUTION_ROLES[c.role]).join(' / ')}</p></article>)}{!linked.length&&<p className="text-sm text-slate-500">연계 확정 성과 없음 (No linked outputs)</p>}</section>}
 {tab==='half'&&<><AttendanceReference uid={uid} months={months} enabled={enabled}/><HalfReview key={uid+period} base={base} record={summary} goals={goals} reviews={reviews} linked={linked} isAdmin={isAdmin} perform={perform} locked={locked||busy}/></>}
 </>}{error&&<p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}</section>
}


function priorPeriods(period){
 const count=(Number(period.slice(0,4))-2000)*2+Number(period.endsWith('2'))
 return Array.from({length:count},(_,i)=>{
  const n=count-i-1
  return (2000+Math.floor(n/2))+'-H'+(1+n%2)
 })
}

function approvedResults(rows){
 return rows.filter(g=>Object.hasOwn(indicators,g.category)&&g.status==='approved'&&Number(g.actual)>0)
}

function HistoryProvider({uid,period,enabled,children}){
 const periods=priorPeriods(period)
 const [limit,setLimit]=useState(4)
 const [records,setRecords]=useState({})
 const [retry,setRetry]=useState(0)
 const selected=periods.slice(0,limit)
 const missing=selected.filter(p=>!records[p]).join(',')
 useEffect(()=>{
  if(!enabled||!missing)return
  let active=true
  async function read(){
   const pending=missing.split(',')
   while(active&&pending.length){
    await Promise.all(pending.splice(0,6).map(async p=>{
     try{
      const snap=await getDocs(collection(db,'lab_performance',uid,'periods',p,'goals'))
      const rows=approvedResults(snap.docs.map(d=>({...d.data(),id:d.id})))
      if(active)setRecords(old=>({...old,[p]:rows}))
     }catch{
      if(active)setRecords(old=>({...old,[p]:'error'}))
     }
    }))
   }
  }
  read()
  return ()=>{active=false}
 },[uid,period,limit,retry,enabled])
 const failed=selected.some(p=>records[p]==='error')
 const retryLoad=()=>{setRecords({});setRetry(n=>n+1)}
 const expand=limit<periods.length?()=>setLimit(periods.length):null
 return children({selected,records,missing,failed,retryLoad,expand})
}

function recordDate(value){
 const d=value?.toDate?.()??value
 if(!(d instanceof Date)||!Number.isFinite(d.getTime()))return '—'
 return d.toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'})
}

function resultRow(g,period){
 let label=stateLabel(g).split(' (')[0],event='등록일',stamp=g.createdAt
 let color='bg-slate-100 text-slate-700'
 if(g.status==='approved'){
  const complete=Number(g.actual)>=Number(g.target)
  label=complete?'달성':'부분 달성'
  color=complete?'bg-emerald-50 text-emerald-800':'bg-blue-50 text-blue-800'
  event='실적 승인일'
  stamp=g.reviewedAt
 }else if(goalApproved(g)){
  if(g.status==='submitted'){
   label='실적 심사 중'
   color='bg-amber-50 text-amber-900'
   event='신청일'
   stamp=g.submittedAt
  }else if(g.status==='revision'){
   label='보완 요청'
   color='bg-rose-50 text-rose-800'
   event='요청일'
   stamp=g.reviewedAt
  }else{
   label='목표 승인'
   event='목표 승인일'
   stamp=g.piEditedAt
  }
 }
 return {id:period+'/'+g.id,period,g,chapter:g.category==='thesis'?thesisChapter(g.title):'',title:goalDisplay(g.title.split('\n')[0]),label,color,event,date:recordDate(stamp)}
}

function projectRows(rows,period){
 return rows.flatMap(({p,role,subs})=>{
  const entry=sub=>({
   id:period+'/'+p.id+'/'+(sub?'sub/'+sub.id:'core'),period,
   title:sub?sub.title:p.title,label:sub?'세부 참여':'핵심 · '+role,
   event:'시작일',date:sub?.startDate||p.startDate||p.year||'—',
   color:'bg-blue-50 text-blue-800',
   participation:{p,role,subs:sub?[sub]:subs}
  })
  return [...(role?[entry(null)]:[]),...subs.map(entry)]
 })
}

function OutputDetails({output:o}){
 return <article className="space-y-1 break-words rounded-lg border bg-white p-3 text-sm">
  <b>{o.title}</b>
  <p>{o.projectTitle} / {o.subprojectTitle}</p>
  <p>{OUTPUT_TYPES[o.type]} · {OUTPUT_STATUS[o.status]}</p>
  <p>목표일 (Target) {o.targetDate||'—'} · 실제일 (Actual) {o.actualDate||'—'}</p>
  <p>내 역할 (My role) · {o.roles.map(role=>CONTRIBUTION_ROLES[role]).join(' / ')}</p>
  <p>{(o.contributors||[]).map(c=>c.name+' · '+CONTRIBUTION_ROLES[c.role]).join(' / ')}</p>
  {o.identifier&&<p>{o.identifier}</p>}
  {o.evidence&&(safeUrl(o.evidence)?<a className="underline" target="_blank" rel="noreferrer" href={o.evidence}>증빙 (Evidence)</a>:<p>{o.evidence}</p>)}
 </article>
}

function CategoryTable({assigned=[],archive,category,period,goals,projects,uid,rows,notice,cardProps}){
 const [open,setOpen]=useState(null)
 const {selected,records,missing,failed,retryLoad,expand}=archive
 const project=category==='project'
 if(project&&notice)return null
 function entries(p){
  if(project){
   const months=Array.from({length:6},(_,i)=>p.slice(0,4)+'-'+String(i+(p.endsWith('1')?1:7)).padStart(2,'0'))
   return projectRows(p===period?rows:participation(projects,uid,months),p)
  }
  const source=p===period?goals:records[p]
  const personal=Array.isArray(source)?source.filter(g=>g.category===category):[]
  const outputs=assigned.filter(o=>o.category===category&&o.period===p)
  const auto=outputs.filter(o=>!personal.some(g=>g.linkedKey===o.key)).map(o=>({
   id:'output/'+o.key,period:p,output:o,title:o.title,date:o.date,
   event:o.status==='completed'?'성과일':'목표일',
   label:o.status==='completed'?'성과 확정':OUTPUT_STATUS[o.status]?.split(' (')[0]||o.status,
   color:o.status==='completed'?'bg-emerald-50 text-emerald-800':'bg-blue-50 text-blue-800'
  }))
  return auto.concat(personal.map(g=>({...resultRow(g,p),linkedOutput:outputs.find(o=>o.key===g.linkedKey)}))
   .sort((a,b)=>Number(b.g.status==='submitted'&&goalApproved(b.g))-Number(a.g.status==='submitted'&&goalApproved(a.g))||b.date.replace('—','').localeCompare(a.date.replace('—',''))))
 }
 const items=[period,...selected].flatMap(entries)
 return <section className="mb-4 space-y-3">
  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
   <span>{selected.at(-1)||period} ~ {period} · 행을 선택해 상세 보기 (Select a row for details)</span>
   {expand&&<button type="button" className={outline} onClick={expand}>전체 기간 보기 (All periods)</button>}
  </div>
  <div className="overflow-hidden rounded-xl border border-slate-200">
   <table className="w-full table-fixed text-left text-xs sm:text-sm">
    <thead className="bg-[#F7F3EA] text-[#72582D]"><tr>
     <th className="p-2">{project?'프로젝트 (Project)':'실적명 (Result)'}</th>
     <th className="w-24 py-2 text-center sm:w-36">상태 (Status)</th>
     <th className="w-24 py-2 text-center sm:w-32">일자 (Date)</th>
    </tr></thead>
    {items.map(r=>{
     const active=open===r.id,prior=r.period!==period,g=r.g
     return <tbody key={r.id} className="border-t border-slate-200">
      <tr className={'cursor-pointer hover:bg-amber-50 '+(active?'bg-[#FBF6ED]':'')} onClick={()=>setOpen(active?null:r.id)}>
       <td className="p-2">
        <button type="button" aria-expanded={active} className="w-full text-left">
         <span className="block text-xs text-slate-500">{r.period.replace('-H1',' 상반기').replace('-H2',' 하반기')}</span>
         {r.chapter&&<span className="block break-words text-xs font-semibold text-[#72582D]">{r.chapter}</span>}
         <span className="flex items-center gap-1 font-medium"><ChevronRight aria-hidden="true" className={'h-4 w-4 shrink-0 '+(active?'rotate-90':'')}/><span className="line-clamp-2 break-words">{r.title}</span></span>
         {(r.output||r.linkedOutput)&&<span className="block text-xs text-[#72582D]">프로젝트 · {(r.output||r.linkedOutput).roles.map(role=>CONTRIBUTION_ROLES[role]?.split(' (')[0]).join(' / ')}</span>}
        </button>
       </td>
       <td className="py-3 text-center">
        <span className={'rounded-md px-1.5 py-1 text-xs font-semibold '+r.color}>{r.label}</span>
        {g&&<span className="mt-1 block break-words text-xs text-slate-600">{needsGoal(g)||g.status==='planned'?'목표 ':g.actual+' / '}{g.target} {g.unit}</span>}
       </td>
       <td className="text-center tabular-nums"><span className="block text-xs text-slate-500">{r.event}</span>{r.date}</td>
      </tr>
      {active&&<tr><td colSpan={3} className="bg-slate-50 p-2">
       {r.linkedOutput&&<OutputDetails output={r.linkedOutput}/>}
       {r.output?<OutputDetails output={r.output}/>:project?<ProjectRecords rows={[r.participation]} legacy={[]}/>:
        <GoalCard {...cardProps} g={g} base={['lab_performance',uid,'periods',r.period]} locked={prior||cardProps.locked} canStudent={!prior&&cardProps.canStudent} linked={prior?[]:cardProps.linked}/>}
      </td></tr>}
     </tbody>
    })}
   </table>
   {!items.length&&<p className="p-4 text-center text-sm">표시할 내역이 없습니다. (No records)</p>}
  </div>
  {!project&&missing&&<p role="status">이전 성과 조회 중… (Loading history…)</p>}
  {!project&&failed&&<button type="button" className={outline} onClick={retryLoad}>일부 반기 조회 실패 · 다시 시도 (Retry)</button>}
 </section>
}

function AchievementHistory({archive,period,goals}){
 const {selected,records,missing,failed,retryLoad,expand}=archive
 const history=selected.filter(p=>Array.isArray(records[p])&&records[p].length)
 const current=approvedResults(goals)
 const totals=indicatorTotals([...current,...history.flatMap(p=>records[p])])
 return <section className={panel}>
  <div className="flex flex-wrap items-center justify-between gap-2">
   <h3 className="font-semibold text-[#72582D]">누적 실적 및 이전 성과 (Achievement history)</h3>
   {expand&&<button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={expand}>전체 기간 보기 (All periods)</button>}
  </div>
  <p className="text-xs text-slate-600">{selected.at(-1)||period} ~ {period} · 선택 반기 포함, 승인된 실적만 합산 (Approved results through selected period)</p>
  {missing?<p role="status">이전 성과 조회 중… (Loading history…)</p>:failed?
   <p role="alert">일부 반기 조회 실패 (History unavailable) <button className="underline" onClick={retryLoad}>다시 시도 (Retry)</button></p>:
   <>
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{totals.map(r=>
     <div key={r.key} className="rounded-lg bg-[#F3EBDD] p-3 text-sm">
      <p>{r.area} · {r.metric}</p><strong className="text-lg">{Number(r.actual.toFixed(6))} {r.unit}</strong>
     </div>)}</div>
    {!history.length&&<p className="text-sm text-slate-600">조회 기간에 이전 승인 실적이 없습니다. (No prior approved results in range.)</p>}
    {history.map(p=><details key={p} open={p===history[0]} className="border-t pt-2 text-sm">
     <summary className="cursor-pointer font-medium">{p.slice(0,4)}년 {p.endsWith('1')?'상반기':'하반기'} ({p}) · {records[p].length}개 항목</summary>
     {records[p].map(g=><article key={g.id} className="mt-2 rounded-lg bg-slate-50 p-3 break-words whitespace-pre-line">
      <p>{goalDisplay(g.title)}</p><strong>{g.actual} / {g.target} {g.unit}</strong>
      {g.summary&&<p className="text-slate-600">{g.summary}</p>}
     </article>)}
    </details>)}
   </>}
 </section>
}

function memberTotals(goals,assignments){
 return [
  goals.length,goals.filter(needsGoal).length,
  goals.filter(g=>g.status==='submitted'&&goalApproved(g)).length,
  goals.filter(g=>g.status==='approved').length,
  fmt(metricAverage(goals)),assignments.filter(r=>r.role).length,
  assignments.reduce((n,r)=>n+r.subs.length,0)
 ]
}
function metricRate(row){return row.target>0?Math.round(100*row.actual/row.target):null}
function metricAverage(goals){
 const rates=indicatorTotals(goals).map(metricRate).filter(n=>n!==null)
 return rates.length?Math.round(rates.reduce((n,v)=>n+Math.min(100,v),0)/rates.length):null
}
function indicatorTotals(goals){
 const groups=new Map()
 for(const g of goals){
  const metric=g.title.match(/^\[([^\]\n]+)\] /)?.[1]||'기타 (Other)'
  const key=JSON.stringify([g.category,metric,g.unit])
  if(!groups.has(key))groups.set(key,{key,area:categories[g.category],metric:displayTerm(metric),unit:g.unit,target:0,actual:0})
  const row=groups.get(key)
  row.target+=Number(g.target)
  if(g.status==='approved')row.actual+=Number(g.actual)
 }
 return [...groups.values()].sort((a,b)=>a.key.localeCompare(b.key,'ko'))
}
function OverallRows({members,period,months,projects,projectNotice}){
 const performanceSearch=useListSearch()
 const [data,setData]=useState({})
 const [selected,select]=useState('')
 const base=['lab_performance',selected||'none','periods',period]
 const summary=useLive([...base,'summary'],Boolean(selected))
 const finalized=summary.rows.some(r=>r.id==='evaluation')
 const ids=JSON.stringify(members.map(m=>m.id).sort())
 useEffect(()=>{
  let live=true
  const subs=JSON.parse(ids).map(id=>{
   const put=value=>{if(live)setData(prev=>({...prev,[id]:value}))}
   return onSnapshot(collection(db,'lab_performance',id,'periods',period,'goals'),
    {includeMetadataChanges:true},snap=>{
     if(!snap.metadata.fromCache)put(snap.docs.map(d=>({...d.data(),id:d.id})).filter(g=>Object.hasOwn(indicators,g.category)))
    },()=>put(null))
  })
  return ()=>{live=false;subs.forEach(stop=>stop())}
 },[ids,period])
 const failed=members.filter(m=>data[m.id]===null)
 if(failed.length)return <p role="alert" className={panel}>성과 조회 실패 (Could not load performance) · {failed.map(m=>m.name).join(', ')}. 누락을 방지하기 위해 합계 표시를 중지했습니다. (Totals hidden to avoid omissions.)</p>
 if(members.some(m=>!Array.isArray(data[m.id])))return <p className={panel}>개인별 성과를 불러오는 중입니다. (Loading individual results.)</p>
 const people=members.map(m=>({...m,goals:data[m.id],assignments:participation(projects,m.id,months)}))
 const shownPeople=performanceSearch.filter(people,memberFields)
 const all={id:'',name:'전체 합계 (Grand total)',goals:people.flatMap(m=>m.goals),assignments:people.flatMap(m=>m.assignments)}
 const focus=people.find(m=>m.id===selected)||all
 const totals=memberTotals(all.goals,all.assignments)
 const metrics=indicatorTotals(focus.goals)
 const cell='px-3 py-3 whitespace-nowrap text-right tabular-nums'
 return <>
  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[['연구실원 (Lab members)',people.length+'명'],['등록 목표 (Goals)',totals[0]+'건'],['최종 승인 (Final approvals)',totals[3]+'건'],['전체 달성률 (Overall attainment)',totals[4]]].map(([label,value])=><div key={label} className={panel}><p className="text-sm text-slate-600">{label}</p><b className="text-2xl">{value}</b></div>)}</div>
  <section className={panel}>
   <h2 className="font-semibold">연구원별 성과 현황 (Performance by researcher)</h2>
   {performanceSearch.controls('연구원 검색 (Find a researcher)',shownPeople.length,people.length)}
   <p className="text-sm text-slate-600">이름을 선택하면 아래에서 개인별 실적을 볼 수 있습니다. 반기별 동일 지표를 합산하며 승인된 실적만 포함합니다. (Select a name for details. Matching metrics are combined for the half-year and only approved results count.)</p>
   {projectNotice&&<p role="status">{projectNotice}</p>}
   <div className="overflow-x-auto"><table className="w-full text-sm">
    <thead className="bg-slate-50 text-slate-600"><tr><th className="text-left px-3">연구원 (Researcher)</th>{['등록 목표 (Goals)','목표 승인 대기 (Goal pending)','실적 승인 대기 (Result pending)','최종 승인 (Final approvals)','달성률 (Attainment)','핵심 참여 (Core projects)','세부 참여 (Subprojects)'].map(h=><th className={cell} key={h}>{h}</th>)}</tr></thead>
    <tbody>{[...shownPeople,all].map(m=><tr key={m.id||'total'} className={'border-t border-slate-100 '+(m===focus?'bg-amber-50 ':'')+(m===all?'font-bold':'')}>
     <th scope="row" className="px-3 text-left whitespace-nowrap"><button type="button" aria-pressed={m===focus} className="text-[#72582D] underline underline-offset-4" onClick={()=>select(m.id)}>{m.name}</button></th>
     {memberTotals(m.goals,m.assignments).map((v,i)=><td key={i} className={cell}>{projectNotice&&i>=5?'—':v}</td>)}
    </tr>)}</tbody>
   </table></div>
   <p className="text-xs text-slate-600">동일 지표·단위별 승인 실적 합계 ÷ 목표 합계로 계산합니다. 전체 달성률은 각 지표를 최대 100%로 반영한 평균입니다. 공동 성과와 프로젝트는 연구원별로 각각 집계합니다. 프로젝트 참여는 달성률에서 제외합니다. (Approved results divided by targets for each metric and unit. Overall attainment averages the rates capped at 100%. Shared outputs count per person. Project participation is excluded.)</p>
  </section>
  <section className={panel}>
   <div className="flex justify-between items-center"><h2 className="font-semibold">{focus.name} · 지표별 목표와 승인 실적 (Targets and approved results by metric)</h2>{focus!==all&&<button className={outline} onClick={()=>select('')}>전체 보기 (View all)</button>}</div>
   {!metrics.length?<p>등록된 목표가 없습니다. (No goals yet.)</p>:<div className="overflow-x-auto"><table className="w-full text-sm">
    <thead className="bg-slate-50"><tr>{['영역 (Area)','성과 지표 (Metric)','목표 합계 (Total target)','승인 실적 합계 (Approved total)','달성률 (Attainment)'].map(h=><th key={h} className="text-left p-3 whitespace-nowrap">{h}</th>)}</tr></thead>
    <tbody>{metrics.map(r=><tr className="border-t border-slate-100" key={r.key}>{[r.area,r.metric,r.target+' '+displayTerm(r.unit),r.actual+' '+displayTerm(r.unit),fmt(metricRate(r))].map((v,i)=><td key={i} className="p-3 whitespace-nowrap">{v}</td>)}</tr>)}</tbody>
   </table></div>}
   {focus!==all&&<p className="text-sm text-slate-600">{summary.error?'평가 상태 조회 실패 (Evaluation unavailable)':finalized?'반기 평가 확정 · 삭제 잠금 (Finalized · deletion locked)':''}</p>}
   {focus!==all&&focus.goals.map(g=><article key={g.id} className="border-t pt-3 text-sm"><p className="font-semibold whitespace-pre-line break-words">{goalDisplay(g.title)}</p><p>{stateLabel(g)} · 실적 (Results) {g.actual} / 목표 (Target) {g.target} {displayTerm(g.unit)}</p>{summary.ready&&!finalized&&<DeleteGoal base={base} g={g} member={focus.name}/>}</article>)}
  </section>
  {focus!==all&&<ProjectRecords rows={focus.assignments} notice={projectNotice} legacy={[]}/>}
 </>
}
export function OverallPerformance({enabled,isAdmin,projects,projectNotice}){
 const dir=useLive(['lab_users'],enabled&&isAdmin)
 const [year,setYear]=useState(now().slice(0,4))
 const [half,setHalf]=useState(Number(now().slice(5,7))<=6?'1':'2')
 if(!isAdmin||!enabled)return <p className={panel}>전체 개인성과 조회에는 PI 권한과 Firebase 연결이 필요합니다. (PI access and a Firebase connection are required.)</p>
 const members=dir.rows.filter(m=>m.status==='active'||(m.status==='graduated'&&m.graduatedAt?.toDate?.().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'})>=year+(half==='1'?'-01-01':'-07-01'))).map(m=>({...m,name:m.profile?.name||m.profile?.englishName||m.email||m.id})).sort((a,b)=>a.name.localeCompare(b.name,'ko'))
 const period=year+'-H'+half
 const months=Array.from({length:6},(_,i)=>year+'-'+String(i+1+(half-1)*6).padStart(2,'0'))
 return <section className="min-w-0 space-y-4">
  <PageTitle page="performance"/>
  <div className={panel+' flex flex-wrap gap-4 items-end'}>
   <label>연도 (Year)<input className={field} type="number" min="2000" max="2099" value={year} onChange={e=>setYear(e.target.value)}/></label>
   <label>평가 기간 (Review period)<select className={field} value={half} onChange={e=>setHalf(e.target.value)}><option value="1">상반기 (First half)</option><option value="2">하반기 (Second half)</option></select></label>
   <p className="text-sm text-slate-600">활성 연구원 및 해당 반기 중·이후 졸업자 포함 (Active members and those graduating during or after this period) · {year}년 {half==='1'?'상반기 (First half)':'하반기 (Second half)'}</p>
  </div>
  {dir.error?<p role="alert">연구실원 명단을 조회할 수 없습니다. (Could not load the member directory.)</p>:!dir.ready?<p>명단 조회 중… (Loading members…)</p>:!members.length?<p>활성 연구실원이 없습니다. (No active members.)</p>:!/^20\d\d$/.test(year)?<p>연도를 확인하세요. (Check the year.)</p>:<OverallRows key={period+JSON.stringify(members.map(m=>m.id))} {...{members,period,months,projects,projectNotice}}/>}
 </section>
}

function goalDisplay(s){return s.replace(/^\[([^\]\n]+)\]/,(_,v)=>'['+displayTerm(v)+']').replace(/^저자 역할: (.+)$/gm,(_,v)=>'저자 역할 (Author role): '+displayTerm(v)).replace(/^학술지:/gm,'학술지 (Journal):').replace(/^투고예정일:/gm,'투고예정일 (Planned submission):').replace(/^학회명:/gm,'학회명 (Conference):').replace(/^학회 일정:/gm,'학회 일정 (Conference month):').replace(/^예정일:/gm,'예정일 (Due date):')}

