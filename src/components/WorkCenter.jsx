import {useEffect,useState,useRef} from 'react'
import {collection,query,where,onSnapshot,doc,runTransaction,serverTimestamp,setDoc} from 'firebase/firestore'
import {db} from '../firebase'
import {Bell} from 'lucide-react'

const dayOf=(d=new Date())=>d.toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'})
const shift=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+86400000*n).toISOString().slice(0,10)
const monday=d=>shift(d,-((new Date(d+'T00:00:00Z').getUTCDay()+6)%7))
const titles={alerts:'알림 (Alerts)',task:'업무 (Tasks)',overview:'PI 종합현황 (Overview)',paper:'논문 (Papers)',report:'주간보고 (Weekly)',trash:'휴지통 (Trash)'}
const labels={todo:'예정 (To do)',doing:'진행 중 (In progress)',submitted:'검토 대기 (Submitted)',done:'확인 완료 (Approved)',idea:'주제 선정 (Topic)',analysis:'분석 (Analysis)',draft:'초안 (Draft)',review:'PI 검토 (Review)',sent:'투고 (Sent)',revision:'수정 (Revision)',accepted:'게재 확정 (Accepted)',published:'게재 (Published)'}
const stages=['idea','analysis','draft','review','sent','revision','accepted','published']
const closed=r=>['done','published'].includes(r.state)
const dueText=(r,today)=>{
 const n=(Date.parse(r.due)-Date.parse(today))/86400000
 return n===0?'D-Day':n>0?'D-'+n:'D+'+(-n)
}
const empty={rows:[],ready:false}
function useRows(path,enabled,owner=''){
 const [data,set]=useState(empty)
 const key=path+'|'+owner
 useEffect(()=>{
  set(empty)
  if(!enabled)return
  const ref=collection(db,path)
  return onSnapshot(owner?query(ref,where('owner','==',owner)):ref,{includeMetadataChanges:true},s=>{
   if(!s.metadata.fromCache&&!s.metadata.hasPendingWrites)set({key,ready:true,rows:s.docs.map(d=>({...d.data(),id:d.id}))})
  },()=>set({...empty,key,error:true}))
 },[path,enabled,owner,key])
 return enabled&&data.key===key?data:empty
}
export function useApprovalQueues(members,month,period){
 const [queues,setQueues]=useState({})
 const ids=JSON.stringify((members||[]).filter(m=>m.status==='active').map(m=>m.id).sort())
 useEffect(()=>{
  setQueues({})
  let live=true
  const stops=JSON.parse(ids).flatMap(id=>[
   ['work',collection(db,'lab_attendance',id,'months',month,'requests')],
   ['goal',collection(db,'lab_performance',id,'periods',period,'goals')]
  ].map(([type,ref])=>{
   const put=rows=>{if(live)setQueues(prev=>({...prev,[type+id]:rows}))}
   return onSnapshot(ref,{includeMetadataChanges:true},s=>{
    if(s.metadata.fromCache||s.metadata.hasPendingWrites)return
    put(s.docs.map(d=>({...d.data(),key:d.id,uid:id,type})).filter(x=>type==='work'?x.status==='pending':
     !['project','service'].includes(x.category)&&(x.status==='submitted'||(['planned','revision'].includes(x.status)&&!(x.piEditCount>0&&x.piEditReason==='PI 목표 승인')))))
   },()=>put(null))
  }))
  return ()=>{live=false;stops.forEach(stop=>stop())}
 },[ids,month,period])

 return {queues,ids}
}
function ReviewAlerts({members,month,go}){
 const {queues,ids}=useApprovalQueues(members,month,month.slice(0,4)+'-H'+(Number(month.slice(5))<=6?1:2))
 const values=Object.values(queues)
 if(values.includes(null))return <p role="alert">신청 조회 실패 (Requests unavailable)</p>
 if(values.length!==JSON.parse(ids).length*2)return <p>승인 조회 중 (Checking requests…)</p>
 const requests=values.flat()
 return <button className="work-date" onClick={()=>go('approvals')}>이번 달 근무 (Attendance) {requests.filter(x=>x.type==='work').length} · 이번 반기 성과 (Performance) {requests.filter(x=>x.type==='goal').length} ›</button>
}
export function useWork(uid,pi,enabled,calendar){
 const [today,tick]=useState(dayOf)
 useEffect(()=>{const id=setInterval(()=>tick(dayOf()),30000);return()=>clearInterval(id)},[])
 const data=useRows('lab_work',enabled,pi?'':uid)
 const team=useRows('lab_users',enabled&&pi)
 const month=today.slice(0,7),next=shift(today,7).slice(0,7)
 const events=useRows('lab_calendar/'+month+'/events',enabled&&calendar)
 const extra=useRows('lab_calendar/'+next+'/events',enabled&&calendar&&month!==next)
 const rows=data.rows.filter(r=>!r.deleted).sort((a,b)=>a.due.localeCompare(b.due))
 const alerts=rows.filter(r=>!closed(r)&&(pi&&['submitted','review'].includes(r.state)||r.type!=='report'&&r.state!=='submitted'&&r.due<=shift(today,7)))
 const dates=[...events.rows,...extra.rows].filter(e=>e.status!=='cancelled'&&e.status!=='done'&&e.date>=today&&e.date<=shift(today,7)).sort((a,b)=>a.date.localeCompare(b.date))
 const signups=team.rows.filter(m=>m.status==='pending').length
 return {data,team,today,rows,alerts,dates,signups,count:alerts.length+dates.length+signups,eventError:events.error||extra.error}
}
const weekId=(uid,start)=>'week_'+uid+'_'+start
function weekly(rows,owner,start){
 const end=shift(start,7)
 const mine=rows.filter(r=>r.owner===owner&&r.type!=='report')
 const touched=mine.filter(r=>{const d=r.updated?.toDate?.();return d&&dayOf(d)>=start&&dayOf(d)<end})
 const upcoming=mine.filter(r=>!closed(r)&&r.due>=end&&r.due<shift(end,7))
 const lines=items=>items.map(r=>'• '+r.title+' · '+labels[r.state]+' · '+r.due).join('\n')||'–'
 return ['금주 업데이트 (Updates)',lines(touched),'','다음 주 마감 (Next week)',lines(upcoming),'','PI 확인 사항 (For review)',''].join('\n')
}
const blank=(type,owner,due)=>({type,owner,due,title:'',body:'',result:'',project:'',journal:'',authors:'',deleted:false,state:type==='task'?'todo':type==='paper'?'idea':'draft'})
function draftKey(uid,id){return 'mspt.work.v1:'+uid+':'+id}
function draft(uid,id){try{return JSON.parse(localStorage.getItem(draftKey(uid,id))||'null')}catch{return null}}
function fields(item){
 const value=blank(item.type,item.owner,item.due)
 for(const key of Object.keys(value))value[key]=item[key]??value[key]
 return value
}
export default function WorkCenter({work,uid,pi,projects,go,openDay}){
 const {today,rows,data,team,alerts,dates,signups}=work
 const [tab,show]=useState('alerts'),[editor,edit]=useState(null),[busy,setBusy]=useState(false)
 const [message,say]=useState(''),[person,choose]=useState(''),[week,selectWeek]=useState(()=>monday(today))
 const [text,search]=useState(''),[saved,mark]=useState('')
 const lock=useRef(false)
 const people=team.rows.filter(p=>p.status==='active'&&p.id!==uid)
 const name=p=>p.profile?.name||p.email||p.id
 const owner=id=>id===uid?'나 (Me)':name(team.rows.find(p=>p.id===id)||{id})
 const ready=data.ready&&(!pi||team.ready)
 const open=(item,key=item.id,resume=true)=>{
  const copy=resume?draft(uid,key):null
  const valid=copy&&!(item.state==="done"||item.state==="submitted")&&copy.rev===(item.rev||0)&&copy.data?.owner===item.owner&&copy.data?.type===item.type&&!item.deleted
  const restore=valid&&window.confirm('이 기기의 임시 저장본을 불러올까요? (Restore local draft?)')
  edit({key,id:item.id,original:item.state,rev:item.rev||0,value:restore?copy.data:fields(item)})
  say('');mark(restore?'복원됨 (Restored)':'')
 }
 function change(patch){
  const value={...editor.value,...patch}
  edit({...editor,value})
  try{localStorage.setItem(draftKey(uid,editor.key),JSON.stringify({rev:editor.rev,data:value}));mark('이 기기에 임시 저장됨 (Local draft)')}
  catch{mark('임시 저장 실패 (Local save failed)')}
 }
 function switchTo(key){show(key);edit(null);choose('');search('');say('')}
 async function save(item,rev,id,key){
  if(lock.current||!ready)return
  lock.current=true;setBusy(true);say('')
  try{
   if(!item.title.trim()||item.body.length>12000||item.title.length>240||item.result.length>4000||!item.due||item.type==='report'&&!item.body.trim()||item.type==='task'&&item.state==='submitted'&&!item.result.trim())throw Error('missing')
   if(!item.title.trim()||!/^20\d\d-\d\d-\d\d$/.test(item.due))throw Error('invalid')
   const ref=id?doc(db,'lab_work',id):item.type==='report'?doc(db,'lab_work',weekId(item.owner,item.due)):doc(collection(db,'lab_work'))
   const fresh={...fields(item),title:item.title.trim(),rev:rev+1,updated:serverTimestamp()}
   if(!id&&!pi)await setDoc(ref,fresh)
   else await runTransaction(db,async tx=>{
    const snap=await tx.get(ref)
    if((!id&&snap.exists())||(id&&(!snap.exists()||snap.data().rev!==rev)))throw Error('conflict')
    if(pi&&item.owner!==uid&&!id){
     const m=await tx.get(doc(db,'lab_users',item.owner))
     if(m.data()?.status!=='active')throw Error('inactive')
    }
    tx.set(ref,fresh)
   })
   if(key)try{localStorage.removeItem(draftKey(uid,key))}catch{}
   edit(null);say('저장 완료 (Saved)')
  }catch(e){say(e.message==='missing'?'제목·날짜·제출 결과 또는 보고서 내용을 확인하세요. (Check required fields and length.)':e.message==='invalid'?'제목과 날짜를 확인하세요. (Check title and date.)':e.message==='conflict'?'다른 변경이 있습니다. 닫고 다시 열어 주세요. (Conflict. Reopen.)':'저장 실패 · 권한, 연결 또는 중복 보고서를 확인하세요. (Check access, connection or duplicate report.)')}
  finally{setBusy(false);lock.current=false}
 }
 function startReport(){
  const id=weekId(uid,week),existing=data.rows.find(r=>r.id===id)
  if(existing?.deleted){say('휴지통에서 해당 주차를 복원하세요. (Restore this week from Trash.)');return}
  if(existing){open(existing);return}
  open({...blank('report',uid,week),title:week+' ~ '+shift(week,6),body:weekly(rows,uid,week)},id)
 }
 function record(r){
  const removable=pi||r.type==='paper'||r.type==='report'&&r.state==='draft'
  return <article key={r.id} className="work-row">
   <button type="button" disabled={busy||!ready} onClick={()=>open(r)}><b>{r.title}</b>
    <small>{owner(r.owner)} · {titles[r.type]} · {r.due} {r.type!=='report'&&!closed(r)&&dueText(r,today)}</small>
    <span>{labels[r.state]} ›</span>
   </button>
   {removable&&<button type="button" disabled={busy||!ready} onClick={()=>{
    if(r.deleted||window.confirm('휴지통으로 이동할까요? (Move to Trash?)'))save({...r,deleted:!r.deleted},r.rev,r.id)
   }}>{r.deleted?'복원 (Restore)':'휴지통 (Trash)'}</button>}
  </article>
 }
 const v=editor?.value
 const locked=v&&(v.deleted||(!pi&&(editor.original==='submitted'||editor.original==='done')))
 const task=v?.type==='task',paper=v?.type==='paper',report=v?.type==='report'
 const list=(tab==='trash'?data.rows.filter(r=>r.deleted):rows.filter(r=>r.type===tab))
 .filter(r=>(!person||person===r.owner)&&[r.title,r.project,r.journal,r.authors,owner(r.owner)].join(' ').toLowerCase().includes(text.trim().toLowerCase()))
 const byPerson=[{id:uid,profile:{name:'나 (Me)'}},...people]
 const field=(key,label,max,multi=false)=>{
  const Tag=multi?'textarea':'input'
  return <label>{label}<Tag value={v[key]} maxLength={max} required={key==='title'} onChange={e=>change({[key]:e.target.value})}/></label>
 }
 return <section className="work-center space-y-4">
  <div className="page-title"><div className="page-identity"><span><Bell size={22}/></span><h1>업무 센터<small>(Work Center · KST)</small></h1></div>
   {pi&&<button className="page-secondary" disabled={busy} onClick={()=>go('approvals')}>통합 승인관리 (Approvals) ›</button>}
  </div>
  <nav aria-label="업무 메뉴 (Work menu)">{Object.entries(titles).filter(([key])=>pi||key!=='overview').map(([key,title])=><button type="button" key={key} disabled={busy} aria-pressed={tab===key} onClick={()=>switchTo(key)}>{title}{key==='alerts'?' '+work.count:''}</button>)}</nav>
  {data.error||team.error?<p role="alert">업무 데이터에 접근할 수 없습니다. Firestore 규칙 게시 및 계정 권한을 확인하세요. (Check access and rules.)</p>:!ready?<p role="status">연결 확인 중 (Connecting…)</p>:null}
  {message&&<p role="status">{message}</p>}
  {editor?<form className="workspace-card space-y-4" onSubmit={e=>{e.preventDefault();if(!locked)save(v,editor.rev,editor.id,editor.key)}}>
   <div className="work-actions"><h2>{titles[v.type]} · {owner(v.owner)}</h2><button type="button" disabled={busy} onClick={()=>edit(null)}>목록 (Back)</button></div>
   <fieldset disabled={busy||locked||!ready} className="space-y-3 min-w-0">
    <fieldset className="space-y-3 min-w-0" disabled={task&&!pi}>
     {pi&&!editor.id&&!report&&<label>담당자 (Owner)<select value={v.owner} onChange={e=>change({owner:e.target.value})}>{byPerson.map(p=><option key={p.id} value={p.id}>{name(p)}</option>)}</select></label>}
     {!report?<>{field('title','제목 (Title)',240)}
      <label>프로젝트 (Project)<input list="work-projects" value={v.project} maxLength={300} onChange={e=>change({project:e.target.value})}/></label>
      <datalist id="work-projects">{projects.map(p=><option key={p.id} value={p.title}/>)}</datalist>
      <label>마감일 (Deadline)<input type="date" required min="2000-01-01" max="2099-12-31" value={v.due} onChange={e=>change({due:e.target.value})}/></label>
     </>:<b>{v.title}</b>}
     {paper&&<>{field('journal','목표 저널 (Journal)',200)}{field('authors','저자 (Authors)',500)}</>}
     {field('body',report?'주간보고 내용 (Weekly report)':paper?'원고 링크·심사 의견 (Links and reviews)':'업무 내용 (Instructions)',12000,true)}
    </fieldset>
    {task&&field('result','결과 및 자료 링크 (Result and links)',4000,true)}
    <label>상태 (Status)<select value={v.state} onChange={e=>change({state:e.target.value})}>
     {(paper?stages:[...(task?['todo','doing']:['draft']),'submitted',...(pi?['done']:[])]).map(k=><option key={k} value={k}>{labels[k]}</option>)}
    </select></label>
    {!locked&&<div className="work-actions"><button className="gold-primary" type="submit">저장 (Save)</button>
     <button type="button" onClick={()=>{try{localStorage.removeItem(draftKey(uid,editor.key));edit(null)}catch{mark('삭제 실패 (Failed)')}}}>임시본 폐기 (Discard draft)</button>
    </div>}
   </fieldset>
   {!locked&&<p className="text-sm">{saved||'입력 중 이 브라우저에 임시 저장됩니다. (Local autosave.)'} · 저장해야 공유됩니다. (Save to sync.)</p>}
   {report&&<button type="button" onClick={()=>{const url=URL.createObjectURL(new Blob([v.title+'\n'+v.body],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='weekly-'+v.due+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}}>보고서 내려받기 (Download)</button>}
  </form>:tab==='alerts'?<section className="workspace-card space-y-3">
   <h2>검토 및 7일 이내 마감 (Review & deadlines)</h2>
   {pi&&team.ready&&<ReviewAlerts members={team.rows} month={today.slice(0,7)} go={go}/>}
   {pi&&signups>0&&<button onClick={()=>go('approvals')}>가입 대기 (Membership) · {signups} ›</button>}
   {alerts.map(record)}
   {ready&&!alerts.length&&!signups&&<p>업무·논문·보고 알림 없음 (No work alerts)</p>}
   <h2>다가오는 일정 (Upcoming events)</h2>
   {work.eventError&&<p role="alert">일정 조회 실패 (Events unavailable)</p>}
   {dates.map(e=><button className="work-date" key={e.date+e.id} onClick={()=>openDay(e.date)}>{e.date} {e.start} · {e.title} ›</button>)}
   {!dates.length&&!work.eventError&&<p>표시할 일정이 없습니다. (No available events.)</p>}
  </section>:tab==='overview'&&pi?<section className="workspace-card space-y-3">
   <h2>연구원별 업무 현황 (Team workload)</h2>
   <p>숫자를 눌러 해당 연구원의 목록을 확인하세요. (Select a count for details.)</p>
   {ready&&byPerson.map(p=>{
    const own=rows.filter(r=>r.owner===p.id),tasks=own.filter(r=>r.type==='task')
    return <article className="work-actions" key={p.id}><b>{name(p)}</b>
     {['task','paper','report'].map(key=><button key={key} onClick={()=>{switchTo(key);choose(p.id)}}>{titles[key]} {own.filter(r=>r.type===key).length}</button>)}
     <span>완료 (Done) {tasks.filter(closed).length}/{tasks.length} · 지연 (Overdue) {tasks.filter(r=>!closed(r)&&r.state!=='submitted'&&r.due<today).length}</span>
    </article>
   })}
   <div className="work-actions"><button onClick={()=>go('teamAttendance')}>근무 현황 (Attendance) ›</button><button onClick={()=>go('performance')}>성과 달성률 (Performance) ›</button></div>
  </section>:<section className="workspace-card space-y-3">
   <div className="work-actions"><h2>{titles[tab]} · {list.length}</h2>
    {(tab==='task'&&pi||tab==='paper')&&<button disabled={!ready||busy} className="gold-primary" onClick={()=>{
     const key='new-'+tab
     const prev=draft(uid,key)?.data?.owner
     open(blank(tab,byPerson.some(p=>p.id===prev)?prev:person||uid,today),key)
    }}>{tab==='task'?'+ 업무 배정 (Assign)':'+ 논문 등록 (Add paper)'}</button>}
    {tab==='report'&&<><label>보고 주간 (Week)<input type="date" min="2000-01-03" max="2099-12-31" value={week} onChange={e=>{if(e.target.value)selectWeek(monday(e.target.value))}}/></label>
     <button className="gold-primary" disabled={!ready||busy} onClick={startReport}>내 보고서 생성·열기 (My report)</button></>}
   </div>
   {tab==='report'&&<p>월~일 기준 마지막 수정일이 해당 주에 속한 업무·논문과 다음 주 마감을 모아 초안을 만듭니다. (Weekly updates and upcoming deadlines.)</p>}
   {tab==='trash'&&<p>업무 센터에서 삭제한 항목만 표시합니다. (Work Center items only.)</p>}
   <div className="work-actions">
    <input type="search" aria-label="검색 (Search)" placeholder="검색 (Search)" value={text} onChange={e=>search(e.target.value)}/>
    {pi&&<select aria-label="담당자 (Owner)" value={person} onChange={e=>choose(e.target.value)}><option value="">전체 (All)</option>{byPerson.map(p=><option key={p.id} value={p.id}>{name(p)}</option>)}</select>}
   </div>
   {list.map(record)}
   {ready&&!list.length&&<p>표시할 항목이 없습니다. (No items.)</p>}
  </section>}
 </section>
}
