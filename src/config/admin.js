// 연구 아카이브 및 콘텐츠 아이디어의 작성·수정·삭제 권한을 가진 관리자 Google 이메일 목록
// (추가 관리자가 필요하면 쉼표로 이메일을 이어서 적으면 됩니다.)
export const ADMIN_EMAILS = ['khw1097@gmail.com']

// 현재 로그인한 사용자의 이메일이 관리자 목록에 포함되는지 확인하는 함수
export function isAdminEmail(email) {
  if (!email || typeof email !== 'string') return false
  const normalized = email.trim().toLowerCase()
  return ADMIN_EMAILS.some((admin) => admin.trim().toLowerCase() === normalized)
}
