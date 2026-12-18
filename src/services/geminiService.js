// ⚠️ 보안 주의사항:
// Gemini API 키는 절대 소스 코드, .env, GitHub 커밋, Firestore에 저장하지 않습니다.
// 오직 관리자의 현재 브라우저 localStorage에만 보관하고 브라우저에서 직접 호출합니다.

export const GEMINI_KEY_STORAGE = 'gnu_gemini_api_key'
export const GEMINI_TEXT_MODEL = 'gemini-3.5-flash-lite'

export function getStoredGeminiApiKey() {
  return (localStorage.getItem(GEMINI_KEY_STORAGE) || '').trim()
}

export function saveGeminiApiKey(key) {
  const cleaned = (key || '').trim()
  if (cleaned) {
    localStorage.setItem(GEMINI_KEY_STORAGE, cleaned)
  }
}

export function removeGeminiApiKey() {
  localStorage.removeItem(GEMINI_KEY_STORAGE)
}

// HTTP 상태 코드 및 네트워크 예외를 입문자용 한국어 안내로 변환
function translateGeminiHttpError(status, apiMessage) {
  if (status === 400 || status === 401 || status === 403) {
    return `Gemini API 키가 올바르지 않거나 권한이 없습니다. 'Gemini API 키 설정'에서 Google AI Studio 키를 다시 확인해 주세요. (${apiMessage || status})`
  }
  if (status === 404) {
    return `요청한 모델(${GEMINI_TEXT_MODEL})을 찾을 수 없습니다. API 키의 모델 접근 권한을 확인해 주세요. (${apiMessage || status})`
  }
  if (status === 429) {
    return 'Gemini API 무료 사용량(분당/일일 할당량)을 초과했습니다. 약 1분 정도 기다린 뒤 다시 시도해 주세요.'
  }
  if (status >= 500) {
    return 'Google Gemini 서버가 일시적으로 혼잡합니다. 잠시 후 다시 시도해 주세요.'
  }
  return `Gemini 요청 중 오류가 발생했습니다: ${apiMessage || `HTTP ${status}`}`
}

// gemini-3.5-flash-lite 를 호출해 학술 콘텐츠 아이디어·초고 생성
export async function generateContentDraftWithGemini({
  presetType,
  topic,
  archiveItem,
}) {
  const apiKey = getStoredGeminiApiKey()
  if (!apiKey) {
    throw new Error(
      'Gemini API 키가 등록되지 않았습니다. 상단의 "Gemini API 키 설정" 버튼을 눌러 본인의 키를 먼저 저장해 주세요.',
    )
  }

  const cleanTopic = (topic || '').trim()
  if (!cleanTopic && !archiveItem) {
    throw new Error(
      '연구 주제를 입력하거나 기존 연구 아카이브 자료를 하나 선택해 주세요.',
    )
  }

  const contextLines = []
  if (archiveItem) {
    contextLines.push(`[선택된 연구 아카이브 자료]`)
    contextLines.push(`- 제목: ${archiveItem.title}`)
    contextLines.push(`- 분야: ${archiveItem.category} (${archiveItem.year})`)
    contextLines.push(`- 저자/출처: ${archiveItem.authors} · ${archiveItem.journal}`)
    contextLines.push(`- 요약: ${archiveItem.summary}`)
  }
  if (cleanTopic) {
    contextLines.push(`[추가 연구 주제 / 요청사항]\n${cleanTopic}`)
  }

  const prompt = [
    `당신은 경상국립대학교 동물생명융합학부의 연구·교육 콘텐츠 작성을 돕는 학술 어시스턴트입니다.`,
    `요청 유형: ${presetType}`,
    ``,
    ...contextLines,
    ``,
    `위 내용을 바탕으로 바로 검토하고 편집할 수 있는 한국어 초고를 작성해 주세요.`,
    `반드시 아래 JSON 형식으로만 응답해 주세요 (마크다운 코드블록 없이 순수 JSON):`,
    `{`,
    `  "title": "명확하고 학술적인 제목",`,
    `  "type": "논문 요약 | 세미나 노트 | 산학협력 제안 | 콘텐츠 아이디어 중 가장 알맞은 하나",`,
    `  "targetAudience": "예: 학부생 및 대학원 연구실 구성원",`,
    `  "draft": "구조화된 본문 (번호/글머리 기호 활용, 줄바꿈 포함)"`,
    `}`,
  ].join('\n')

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TEXT_MODEL}:generateContent?key=${encodeURIComponent(
    apiKey,
  )}`

  let response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: 'application/json',
        },
      }),
    })
  } catch {
    throw new Error(
      '네트워크 연결 오류로 Gemini API에 접속할 수 없습니다. 인터넷 연결 상태를 확인해 주세요.',
    )
  }

  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }

  if (!response.ok) {
    throw new Error(
      translateGeminiHttpError(response.status, data?.error?.message),
    )
  }

  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || ''
  if (!rawText.trim()) {
    throw new Error(
      'Gemini로부터 생성된 내용이 비어 있습니다. 주제를 조금 더 구체적으로 입력해 다시 시도해 주세요.',
    )
  }

  // JSON 파싱 (혹시 코드블록이 섞여도 안전하게 처리)
  const cleanedJson = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim()

  try {
    const parsed = JSON.parse(cleanedJson)
    return {
      title: parsed.title || `[AI 초고] ${cleanTopic || archiveItem?.title}`,
      type: parsed.type || '콘텐츠 아이디어',
      targetAudience: parsed.targetAudience || '학부생 및 연구실 구성원',
      draft: parsed.draft || rawText,
    }
  } catch {
    return {
      title: `[AI 초고] ${cleanTopic || archiveItem?.title || presetType}`,
      type: '콘텐츠 아이디어',
      targetAudience: '학부생 및 연구실 구성원',
      draft: rawText,
    }
  }
}
