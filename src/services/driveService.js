// Google Drive RAG 연동을 위한 도우미 서비스
// - 프로젝트별 Google Drive 폴더 ID 추출
// - RAG(NotebookLM, Gemini, LangChain 등)에 최적화된 마크다운(.md) 문서 생성 및 다운로드
// - (선택) Google Cloud OAuth Client ID 설정 시 Drive API v3 직접 업로드 지원

// 필요 시 Google Cloud Console에서 발급한 OAuth 2.0 Client ID를 입력하면 브라우저에서 Drive 직접 업로드가 활성화됩니다.
export const GOOGLE_DRIVE_CLIENT_ID = ''

// Google Drive 공유 URL에서 폴더(또는 파일) ID 추출
export function extractDriveFolderId(url) {
  if (!url || typeof url !== 'string') return ''
  const trimmed = url.trim()
  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/)
  if (folderMatch) return folderMatch[1]
  const idMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/)
  if (idMatch) return idMatch[1]
  return ''
}

// 개별 문헌조사 자료를 RAG 인덱싱용 마크다운(.md) 문자열로 변환
export function buildLiteratureRagMarkdown(project, lit) {
  return [
    `# ${lit.title}`,
    ``,
    `## 연구 분류 및 과제 정보 (Project classification and details)`,
    `- **연도 (Calendar Year)**: ${project.year || '-'}`,
    `- **과제명 (Project Title)**: ${project.title || '-'}`,
    `- **연차 (Project Year)**: ${project.projectYear || 'Unspecified'}`,
    `- **연구 과제명** (Project title): ${project.title || '-'}`,
    `- **Project Leader (PL)**: ${project.pl?.name || '-'}`,
    ``,
    `## 문헌 메타데이터 (Reference metadata)`,
    `- **저자** (Authors): ${lit.authors || '-'}`,
    `- **발표 연도** (Publication year): ${lit.year || '-'}`,
    `- **원문 링크** (Original link): ${lit.link || '미등록'}`,
    `- **Google Drive 파일 링크** (Google Drive link): ${lit.driveFileUrl || '미등록'}`,
    `- **RAG 상태** (RAG status): ${lit.ragStatus || '미업로드'}`,
    ``,
    `## 핵심 요약 및 연구 시사점 (Summary and implications)`,
    `${lit.summary || ''}`,
    ``,
  ].join('\n')
}

// 프로젝트의 전체 문헌조사 자료를 하나의 RAG 마크다운(.md) 패키지로 생성
export function buildProjectAllLiteratureMarkdown(project) {
  const header = [
    `# [문헌조사 종합] (Literature review) ${project.title}`,
    `- 분류 (Classification): ${project.year} > ${project.title} > ${project.projectYear || 'Unspecified'}`,
    `- 생성일 (Created): ${new Date().toISOString().slice(0, 10)}`,
    ``,
    `---`,
    ``,
  ].join('\n')

  const body = (project.literature || [])
    .map((lit, index) => `### ${index + 1}. ${lit.title}\n- 저자 (Authors): ${lit.authors} (${lit.year})\n- 링크 (Link): ${lit.link || '-'}\n\n${lit.summary}\n`)
    .join('\n---\n\n')

  return header + body
}

// 브라우저에서 .md 파일 다운로드 실행
export function downloadMarkdownFile(filename, content) {
  const safeName = filename.replace(/[\\/:*?"<>|]/g, '_').slice(0, 80)
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = safeName.endsWith('.md') ? safeName : `${safeName}.md`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

// (선택) Google Identity Services 스크립트 동적 로드 후 Drive API로 .md 파일 직접 업로드
function loadGisScript() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) {
      resolve()
      return
    }
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Google 인증 스크립트를 불러오지 못했습니다. (Could not load Google sign-in.)'))
    document.head.appendChild(script)
  })
}

export async function uploadMarkdownToGoogleDrive({
  folderId,
  filename,
  content,
}) {
  if (!GOOGLE_DRIVE_CLIENT_ID) {
    throw new Error('GOOGLE_DRIVE_CLIENT_ID가 설정되지 않았습니다. (Google Drive client ID is missing.)')
  }
  await loadGisScript()

  const accessToken = await new Promise((resolve, reject) => {
    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_DRIVE_CLIENT_ID,
      scope: 'https://www.googleapis.com/auth/drive.file',
      callback: (resp) => {
        if (resp?.error) {
          reject(new Error(resp.error_description || resp.error))
        } else if (resp?.access_token) {
          resolve(resp.access_token)
        } else {
          reject(new Error('Google Drive 접근 토큰을 받지 못했습니다. (Could not get Drive access.)'))
        }
      },
    })
    tokenClient.requestAccessToken({ prompt: 'consent' })
  })

  const metadata = {
    name: filename.endsWith('.md') ? filename : `${filename}.md`,
    mimeType: 'text/markdown',
    ...(folderId ? { parents: [folderId] } : {}),
  }

  const form = new FormData()
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' }),
  )
  form.append('file', new Blob([content], { type: 'text/markdown' }))

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    },
  )

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Google Drive 업로드 실패 (Drive upload failed): ${errText}`)
  }

  return res.json()
}
