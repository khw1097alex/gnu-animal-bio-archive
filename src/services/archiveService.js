import {getStorage,ref as fileRef,deleteObject} from 'firebase/storage'
import {
  collection,
  addDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  where,collectionGroup,getDocsFromServer,getDocFromServer,
  runTransaction,
} from 'firebase/firestore'
import { db, auth } from '../firebase'
import { isAdminEmail, ADMIN_EMAILS } from '../config/admin'
import { OUTPUT_TYPES, CONTRIBUTION_ROLES } from './performanceModel'



const PROJECTS_COLLECTION = 'research_projects'

// Firebase 인증 및 Firestore 오류 코드를 입문자용 한국어 안내 메시지로 변환
export function translateFirebaseError(error) {
  const code = error?.code || ''
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google 로그인 창이 닫혀 로그인이 취소되었습니다. 다시 시도해 주세요. (Google sign-in window closed. Try again.)'
    case 'auth/popup-blocked':
      return '브라우저에서 로그인 팝업이 차단되었습니다. 브라우저 주소창 오른쪽의 팝업 차단을 허용해 주세요. (Allow sign-in pop-ups in your browser.)'
    case 'auth/unauthorized-domain':
      return '현재 접속 주소가 Firebase "승인된 도메인(Authorized domains)"에 등록되지 않았습니다. Firebase 콘솔에서 도메인을 추가해 주세요.'
    case 'permission-denied':
      return 'Firestore 쓰기 권한이 거부되었습니다. 관리자 Google 계정 로그인 여부와 Firestore 보안 규칙을 확인해 주세요. (Firestore write denied. Check administrator access and rules.)'
    case 'unavailable':
      return '네트워크 연결이 불안정하여 데이터베이스에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요. (Check your connection and try again.)'
    default:
      return error?.message
        ? `요청 처리 중 오류가 발생했습니다 (Request failed): ${error.message}`
        : '알 수 없는 오류가 발생했습니다. (Unknown error.)'
  }
}

const participants=p=>[...new Set([p.pl,...(p.members||[])].map(m=>m?.uid).filter(Boolean))]
export function subscribeProjects(onData,onError,isAdmin,uid){
 const ref=collection(db,PROJECTS_COLLECTION)
 const q=isAdmin?ref:query(ref,where('participantUids','array-contains',uid))
 return onSnapshot(q,{includeMetadataChanges:true},snapshot=>{
  if(snapshot.metadata.fromCache)return
  const rows=snapshot.docs.map(d=>({...visibleProject(d.data()),id:d.id})).filter(p=>isAdmin||participants(p).includes(uid))
  onData(rows.sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)))
 },e=>onError(translateFirebaseError(e)))
}
export async function addProject(project){
 const {id,...data}=project
 await addDoc(collection(db,PROJECTS_COLLECTION),{...data,projectSchema:2,participantUids:participants(data),createdAt:serverTimestamp()})
}
function stable(data){
 return JSON.stringify(data,(_,v)=>v&&Object.getPrototypeOf(Object(v))===Object.prototype?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
}
function checkProject(snapshot,expected){
 const {id,...before}=expected||{}
 if(!snapshot.exists()||id!==snapshot.id||stable(visibleProject(snapshot.data()))!==stable(before))
  throw Error('다른 사용자가 변경했습니다. 최신 프로젝트를 다시 열어 주세요. (Another user made changes. Reopen the latest project.)')
}
export async function updateProject(id,fields,expected){
 await runTransaction(db,async tx=>{
  const ref=doc(db,PROJECTS_COLLECTION,id),s=await tx.get(ref)
  checkProject(s,expected)
  const patch={...fields}
  if(patch.subprojects)patch.subprojects=preserveSlots(s.data().subprojects||[],patch.subprojects)
  if(isAdminEmail(auth.currentUser?.email))patch.participantUids=participants({...s.data(),...fields})
  tx.update(ref,patch)
 })
}
// Firestore record paths and meeting rules depend on the original array position.
function visibleProject(data){
 if(!Array.isArray(data.subprojects))return data
 const subprojects=[]
 data.subprojects.forEach((sub,index)=>{
  if(sub.deletedSlot!==true)subprojects.push(Object.defineProperty({...sub},'storageIndex',{value:index}))
 })
 return {...data,subprojects}
}

function preserveSlots(previous,next){
 const remaining=new Map(next.map(sub=>[sub.id,sub]))
 const slots=previous.map(sub=>{
  if(sub.deletedSlot===true)return sub
  const value=remaining.get(sub.id)
  if(!value)throw Error('세부 프로젝트 목록이 변경되었습니다. (Subproject list changed.)')
  remaining.delete(sub.id)
  return value
 })
 return slots.concat([...remaining.values()])
}

export async function deleteSubproject(expected,subId){
 if(!auth.currentUser?.emailVerified||!isAdminEmail(auth.currentUser.email))throw Error('PI 전용 (PI only)')
 if(!subId||expected.subprojects.filter(s=>s.id===subId).length!==1)throw Error('세부 프로젝트 확인 필요 (Check subproject ID)')
 const ref=doc(db,PROJECTS_COLLECTION,expected.id)
 const linked=[]
 const target=expected.subprojects.find(s=>s.id===subId)
 const index=target.storageIndex??expected.subprojects.indexOf(target)
 for(const group of ['records','meetings','notebook','noteVersions','designs']){
  const source=group!=='meetings'
   ?collection(ref,'detail_records',subId,'scope',String(index),group)
   :collection(ref,'meeting_records',subId,'meetings')
  const snap=await getDocsFromServer(source)
  for(const d of snap.docs){
   linked.push(d)
   const x=d.data()
   if(group==='records'&&x.published&&x.date){
    const event=await getDocFromServer(doc(db,'lab_calendar',x.date.slice(0,7),'events',d.id))
    if(event.exists()){
     const e=event.data()
     if(!x.ownerUid||e.ownerUid!==x.ownerUid||e.date!==x.date||e.category!=='experiment')throw Error('연결 일정 확인 필요 (Check linked event)')
     linked.push(event)
    }
   }
  }
 }
 if(linked.length>450)throw Error('연결 자료가 너무 많습니다. (Too many linked records.)')
 await runTransaction(db,async tx=>{
  const current=await tx.get(ref)
  checkProject(current,expected)
  for(const old of linked){
   const latest=await tx.get(old.ref)
   if(!latest.exists()||stable(latest.data())!==stable(old.data()))throw Error('연결 자료가 변경되었습니다. (Linked records changed.)')
  }
  if(current.data().subprojects[index]?.id!==subId)throw Error("목록 변경 (List changed)")
  const slots=current.data().subprojects.map(s=>s.id===subId?{deletedSlot:true}:s)
  while(slots.length&&slots[slots.length-1].deletedSlot===true)slots.pop()
  linked.forEach(d=>tx.delete(d.ref))
  tx.update(ref,{subprojects:slots})
 })
}

export async function deleteProject(id,expected){
 if(!auth.currentUser?.emailVerified||!isAdminEmail(auth.currentUser.email))throw Error('PI 전용 (PI only)')
 const ref=doc(db,PROJECTS_COLLECTION,id)
 const plan=expected?.researchPlan?.path
 const linked=[]
 for(const group of ['records','meetings','notebook','noteVersions','designs']){
  const snap=await getDocsFromServer(collectionGroup(db,group))
  for(const d of snap.docs){
   if(!d.ref.path.startsWith(ref.path+'/'))continue
   linked.push(d)
   const x=d.data()
   if(group==='records'&&x.published&&x.date){
    const event=await getDocFromServer(doc(db,'lab_calendar',x.date.slice(0,7),'events',d.id))
    if(event.exists()&&event.data().ownerUid===x.ownerUid&&event.data().date===x.date&&event.data().category==='experiment')linked.push(event)
   }
  }
 }
 if(linked.length>450)throw Error('연결 자료가 많아 관리자 일괄 삭제 도구가 필요합니다. (Too many linked records. Use the bulk administration tool.)')
 await runTransaction(db,async tx=>{
  checkProject(await tx.get(ref),expected)
  for(const old of linked){
   const current=await tx.get(old.ref)
   if(!current.exists()||stable(current.data())!==stable(old.data()))throw Error('연결 자료가 변경되었습니다. 다시 확인하세요. (Linked data changed. Review again.)')
  }
  linked.forEach(d=>tx.delete(d.ref))
  tx.delete(ref)
 })
 if(plan&&/^research-plans\/[0-9a-f-]{36}\.(pdf|docx|hwp|hwpx)$/.test(plan)){
  try{await deleteObject(fileRef(getStorage(),plan))}catch(e){
   if(e.code!=='storage/object-not-found')throw Error('과제 삭제 완료. 첨부파일 삭제 실패 · Firebase Storage 확인 필요 (Project deleted. Check the remaining file in Firebase Storage.) '+plan)
  }
 }
}

// Assign canonical UUIDs independently of the form's temporary row identifiers.
export function normalizeInitialOutputs(goals,makeId=()=>crypto.randomUUID(),allowIncomplete=false) {
 if(!Array.isArray(goals)||(!allowIncomplete&&goals.length<1)||goals.length>10)throw Error('목표성과는 1~10건 입력하세요. (Enter 1–10 target outputs.)')
 return goals.map((g,i)=>{
  const prefix='목표성과 (Output) '+(i+1)+'번 (number): '
  const type=String(g?.type??'').trim()
  const title=String(g?.title??'').trim()
  const targetDate=String(g?.targetDate??'').trim()
  if(!Object.hasOwn(OUTPUT_TYPES,type))throw Error(prefix+'성과 유형을 다시 선택하세요. (Invalid output type.)')
  if((!allowIncomplete&&!title)||title.length>500)throw Error(prefix+'예상 제목을 1~500자로 입력하세요. (Invalid title.)')
  if((!allowIncomplete||targetDate)&&!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(targetDate))throw Error(prefix+'목표일을 YYYY-MM-DD 형식으로 입력하세요. (Invalid target date: '+(targetDate||'empty')+')')
  const dt=new Date(targetDate+'T00:00:00Z')
  if(targetDate&&(!Number.isFinite(dt.getTime())||dt.toISOString().slice(0,10)!==targetDate))throw Error(prefix+'유효한 날짜를 선택하세요. (Invalid calendar date.)')
  return {id:makeId(),type,title:title||'미정 성과 (Untitled Output)',targetDate,status:'planned',actualDate:'',identifier:'',evidence:'',contributors:[],notes:''}
 })
}

export async function createExperimentalSubproject(projectId,subproject) {
 const user=auth.currentUser
 if(!user?.emailVerified)throw Error('로그인 확인 필요 (Verified login required)')
 const participantIds=[...new Set(subproject.participantIds||[])]
 const goals=subproject.outputs||[]
 const pi=isAdminEmail(user.email)
 if((!pi&&(!participantIds.length||!goals.length))||participantIds.length>100||goals.length>10)throw Error('참여자와 목표성과를 확인하세요. (Check participants and target outputs.)')
 const outputs=normalizeInitialOutputs(goals,()=>crypto.randomUUID(),pi)

 const clean={id:subproject.id,title:subproject.title,englishTitle:subproject.englishTitle||'',status:subproject.status,startDate:subproject.startDate||'',dueDate:subproject.dueDate||'',objective:subproject.objective||'',design:subproject.design||'',participantIds,results:[],outputs}
 await runTransaction(db,async tx=>{
  const projectRef=doc(db,PROJECTS_COLLECTION,projectId)
  const configRef=doc(db,'lab_config','access')
  const projectSnap=await tx.get(projectRef),config=await tx.get(configRef)
  if(!projectSnap.exists()||(!isAdminEmail(user.email)&&config.data()?.version!==1))throw Error('보안 설정 확인 필요 (Access activation required)')
  const project=projectSnap.data()
  if(!isAdminEmail(user.email)){
   const access=await tx.get(doc(db,'lab_users',user.uid))
   const a=access.data()
   if(a?.status!=='active'||a.permissions?.projects!==true||project.pl?.email!==user.email||project.pl?.uid!==user.uid)throw Error('담당 PL 권한 필요 (Assigned PL required)')
  }
  const permitted=new Set([project.pl,...(project.members||[])].filter(p=>p?.uid).map(p=>p.uid))
  if(project.pi?.uid)permitted.add(project.pi.uid)
  else if(ADMIN_EMAILS[0])permitted.add('pi:'+ADMIN_EMAILS[0])
  if(project.pi?.uid&&ADMIN_EMAILS[0]&&(project.subprojects||[]).some(s=>(s.participantIds||[]).includes('pi:'+ADMIN_EMAILS[0])||(s.outputs||[]).some(o=>(o.contributors||[]).some(c=>c.uid==='pi:'+ADMIN_EMAILS[0]))))permitted.add('pi:'+ADMIN_EMAILS[0])
  if(participantIds.some(uid=>!permitted.has(uid)))throw Error('핵심 프로젝트 참여자만 지정할 수 있습니다. (Select members of this core project.)')
  if(pi)outputs.forEach((o,i)=>{
   o.contributors=(goals[i].contributors||[]).map(({uid,name,role})=>{
    if(!permitted.has(uid)||!Object.hasOwn(CONTRIBUTION_ROLES,role))throw Error('저자와 역할을 확인하세요. (Check contributors.)')
    return {uid,name:String(name||''),role}
   })
  })
  const previous=project.subprojects||[]
  if(previous.some(s=>s.id===clean.id))throw Error('이미 등록됨 (Already registered)')
  tx.update(projectRef,{subprojects:[...previous,clean]})
 })
}
