// 연구책임자(PI / 관리자) Google 이메일 목록
// (추가 연구책임자가 필요하면 쉼표로 이메일을 이어서 적으면 됩니다.)
export const ADMIN_EMAILS = ['khw1097@gmail.com']

// 현재 로그인한 사용자의 이메일이 연구책임자(관리자) 목록에 포함되는지 확인하는 함수
export function isAdminEmail(email) {
  if (!email || typeof email !== 'string') return false
  const normalized = email.trim().toLowerCase()
  return ADMIN_EMAILS.some((admin) => admin.trim().toLowerCase() === normalized)
}

// 특정 연구 프로젝트 내에서 현재 로그인 사용자의 역할을 판별하는 함수
// 반환값: 'PI' (연구책임자) | 'PL' (Project Leader) | 'PM' (Project Member) | 'VISITOR'
export function getProjectRole(userEmail, project, researchRole) {
  if (!userEmail || typeof userEmail !== 'string') return 'VISITOR'
  const normalized = userEmail.trim().toLowerCase()

  if (isAdminEmail(normalized)) return 'PI'

  if (researchRole === 'PL' && project?.pl?.email && project.pl.email.trim().toLowerCase() === normalized) {
    return 'PL'
  }

  const isMember = (project?.members || []).some(
    (m) => m?.email && m.email.trim().toLowerCase() === normalized,
  )
  if (isMember || project?.pl?.email?.trim().toLowerCase() === normalized) return 'PM'

  return 'VISITOR'
}

// 체크리스트 설정/체크 권한 확인 (연구책임자(PI)와 PL에게만 부여)
export function canManageChecklist(role) {
  return role === 'PI' || role === 'PL'
}
