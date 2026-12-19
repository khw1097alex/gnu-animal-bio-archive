import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  writeBatch,
  runTransaction,
} from 'firebase/firestore'
import { db, auth } from '../firebase'
import { isAdminEmail, ADMIN_EMAILS } from '../config/admin'
import { OUTPUT_TYPES } from './performanceModel'
import {
  initialResearchArchive,
  initialContentIdeas,
  initialProjects,
} from '../data/sampleData'

const ARCHIVE_COLLECTION = 'research_archive'
const IDEAS_COLLECTION = 'content_ideas'
const PROJECTS_COLLECTION = 'research_projects'

// Firebase 인증 및 Firestore 오류 코드를 입문자용 한국어 안내 메시지로 변환
export function translateFirebaseError(error) {
  const code = error?.code || ''
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google 로그인 창이 닫혀 로그인이 취소되었습니다. 다시 시도해 주세요.'
    case 'auth/popup-blocked':
      return '브라우저에서 로그인 팝업이 차단되었습니다. 브라우저 주소창 오른쪽의 팝업 차단을 허용해 주세요.'
    case 'auth/unauthorized-domain':
      return '현재 접속 주소가 Firebase "승인된 도메인(Authorized domains)"에 등록되지 않았습니다. Firebase 콘솔에서 도메인을 추가해 주세요.'
    case 'permission-denied':
      return 'Firestore 쓰기 권한이 거부되었습니다. 관리자 Google 계정 로그인 여부와 Firestore 보안 규칙을 확인해 주세요.'
    case 'unavailable':
      return '네트워크 연결이 불안정하여 데이터베이스에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.'
    default:
      return error?.message
        ? `요청 처리 중 오류가 발생했습니다: ${error.message}`
        : '알 수 없는 오류가 발생했습니다.'
  }
}

// 연구 아카이브 실시간 구독
export function subscribeResearchArchive(onData, onError) {
  const q = query(
    collection(db, ARCHIVE_COLLECTION),
    orderBy('createdAt', 'desc'),
  )
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      }))
      onData(list)
    },
    (error) => {
      if (onError) onError(translateFirebaseError(error))
    },
  )
}

// 콘텐츠 아이디어·초고 실시간 구독
export function subscribeContentIdeas(onData, onError) {
  const q = query(
    collection(db, IDEAS_COLLECTION),
    orderBy('createdAt', 'desc'),
  )
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      }))
      onData(list)
    },
    (error) => {
      if (onError) onError(translateFirebaseError(error))
    },
  )
}

// 연구 자료 추가 (관리자 전용)
export async function addResearchItem(item) {
  const { id: _unused, ...data } = item
  await addDoc(collection(db, ARCHIVE_COLLECTION), {
    ...data,
    createdAt: serverTimestamp(),
  })
}

// 연구 자료 삭제 (관리자 전용)
export async function deleteResearchItem(id) {
  await deleteDoc(doc(db, ARCHIVE_COLLECTION, id))
}

// 콘텐츠 아이디어·초고 추가 (관리자 전용)
export async function addContentIdea(idea) {
  const { id: _unused, ...data } = idea
  await addDoc(collection(db, IDEAS_COLLECTION), {
    ...data,
    createdAt: serverTimestamp(),
  })
}

// 콘텐츠 아이디어·초고 수정 (관리자 전용)
export async function updateContentIdea(id, updatedFields) {
  await updateDoc(doc(db, IDEAS_COLLECTION, id), {
    ...updatedFields,
  })
}

// 콘텐츠 아이디어·초고 삭제 (관리자 전용)
export async function deleteContentIdea(id) {
  await deleteDoc(doc(db, IDEAS_COLLECTION, id))
}

// Firestore가 비어 있을 때 1~2교시 샘플 데이터를 한 번에 업로드하는 도우미 (관리자 전용)
export async function seedSampleDataToFirestore() {
  const batch = writeBatch(db)

  initialResearchArchive.forEach((item) => {
    const { id: _unused, ...data } = item
    const ref = doc(collection(db, ARCHIVE_COLLECTION))
    batch.set(ref, {
      ...data,
      createdAt: serverTimestamp(),
    })
  })

  initialContentIdeas.forEach((idea) => {
    const { id: _unused, ...data } = idea
    const ref = doc(collection(db, IDEAS_COLLECTION))
    batch.set(ref, {
      ...data,
      createdAt: serverTimestamp(),
    })
  })

  await batch.commit()
}

// 연구 프로젝트(대분류-중분류-소분류·연도) 실시간 구독
export function subscribeProjects(onData, onError) {
  const q = query(
    collection(db, PROJECTS_COLLECTION),
    orderBy('createdAt', 'desc'),
  )
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      }))
      onData(list)
    },
    (error) => {
      if (onError) onError(translateFirebaseError(error))
    },
  )
}

// 연구 프로젝트 추가 (연구책임자 전용)
export async function addProject(project) {
  const { id: _unused, ...data } = project
  await addDoc(collection(db, PROJECTS_COLLECTION), {
    ...data,
    createdAt: serverTimestamp(),
  })
}

// 연구 프로젝트 수정 (PL·멤버 지정, 문헌조사, 회의록·체크리스트, 실적, 알림 이력 반영)
export async function updateProject(id, updatedFields) {
  await updateDoc(doc(db, PROJECTS_COLLECTION, id), {
    ...updatedFields,
  })
}

// 연구 프로젝트 삭제 (연구책임자 전용)
export async function deleteProject(id) {
  await deleteDoc(doc(db, PROJECTS_COLLECTION, id))
}

// 기본 연구 프로젝트 샘플 데이터를 Firestore에 일괄 저장 (연구책임자 전용)
export async function seedProjectsToFirestore() {
  const batch = writeBatch(db)
  initialProjects.forEach((proj) => {
    const { id: _unused, ...data } = proj
    const ref = doc(collection(db, PROJECTS_COLLECTION))
    batch.set(ref, {
      ...data,
      createdAt: serverTimestamp(),
    })
  })
  await batch.commit()
}

// Validate only the detailed output itself, never the core project's targets.
// Assign canonical UUIDs independently of the form's temporary row identifiers.
export function normalizeInitialOutputs(goals,makeId=()=>crypto.randomUUID(),allowIncomplete=false) {
 if(!Array.isArray(goals)||(!allowIncomplete&&goals.length<1)||goals.length>10)throw Error('목표성과는 1~10건 입력하세요. (Enter 1–10 target outputs.)')
 return goals.map((g,i)=>{
  const prefix='목표성과 '+(i+1)+'번: '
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
  const previous=project.subprojects||[]
  if(previous.some(s=>s.id===clean.id))throw Error('이미 등록됨 (Already registered)')
  tx.update(projectRef,{subprojects:[...previous,clean]})
 })
}
