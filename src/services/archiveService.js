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
} from 'firebase/firestore'
import { db } from '../firebase'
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
