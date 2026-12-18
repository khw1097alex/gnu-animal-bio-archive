import { useState } from 'react'
import {
  Image as ImageIcon,
  KeyRound,
  Sparkles,
  Download,
  Eye,
  EyeOff,
  Trash2,
  AlertCircle,
  ExternalLink,
  Upload,
} from 'lucide-react'

const STORAGE_KEY = 'gnu_gemini_api_key'

const MODEL_OPTIONS = [
  { value: 'gemini-3.1-flash-image', label: 'gemini-3.1-flash-image (권장)' },
  {
    value: 'gemini-3.1-flash-image-preview',
    label: 'gemini-3.1-flash-image-preview',
  },
  { value: 'gemini-3.1-flh-lite-image', label: 'gemini-3.1-flh-lite-image' },
  { value: '__custom__', label: '모델명 직접 입력...' },
]

const PROMPT_PRESETS = [
  { label: '직접 프롬프트 입력', prompt: '' },
  {
    label: '육질분석 · 한우 숙성/마블링 과학 일러스트',
    prompt:
      'Clean scientific editorial illustration of premium Hanwoo beef marbling and cold-chain freshness preservation, laboratory style, bright clean background, high detail, no text',
  },
  {
    label: '대체단백질 · 친환경 곤충·미생물 사료 인포그래픽',
    prompt:
      'Modern sustainable agriculture infographic illustration showing circular eco-friendly alternative protein feed production, green and clean laboratory aesthetic, no text',
  },
  {
    label: '펫푸드&케어 · 프리미엄 기능성 반려동물 사료',
    prompt:
      'Clean studio product concept illustration of natural functional pet food pellets with fresh healthy ingredients, warm veterinary nutrition aesthetic, no text',
  },
  {
    label: '초분광(HSI) · 비파괴 식품 신선도 스캔 모식도',
    prompt:
      'Scientific diagram style illustration of hyperspectral imaging (HSI) camera scanning meat surface with rainbow spectral light bands in a clean lab, no text',
  },
]

const ASPECT_RATIOS = ['1:1', '16:9', '4:3', '3:4', '9:16']
const IMAGE_SIZES = ['1K', '2K', '0.5K']

// 브라우저에서 File 객체를 Base64 데이터로 변환
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result || '')
      const base64 = result.includes(',') ? result.split(',')[1] : result
      resolve({ mimeType: file.type || 'image/png', data: base64 })
    }
    reader.onerror = () => reject(new Error('참고 이미지를 읽지 못했습니다.'))
    reader.readAsDataURL(file)
  })
}

// 사용자가 직접 입력한 Gemini API Key로 이미지를 생성·편집하는 AI 이미지 스튜디오
export default function ImageStudio() {
  const [apiKey, setApiKey] = useState(
    () => localStorage.getItem(STORAGE_KEY) || '',
  )
  const [showKey, setShowKey] = useState(false)
  const [keySavedMsg, setKeySavedMsg] = useState('')

  const [selectedModel, setSelectedModel] = useState('gemini-3.1-flash-image')
  const [customModel, setCustomModel] = useState('')
  const [aspectRatio, setAspectRatio] = useState('1:1')
  const [imageSize, setImageSize] = useState('1K')
  const [prompt, setPrompt] = useState('')
  const [referenceImage, setReferenceImage] = useState(null)

  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [generatedImages, setGeneratedImages] = useState([])
  const [modelText, setModelText] = useState('')

  const handleSaveKey = (e) => {
    e.preventDefault()
    localStorage.setItem(STORAGE_KEY, apiKey.trim())
    setKeySavedMsg('API Key가 현재 브라우저에 안전하게 저장되었습니다.')
    setTimeout(() => setKeySavedMsg(''), 2500)
  }

  const handleClearKey = () => {
    localStorage.removeItem(STORAGE_KEY)
    setApiKey('')
    setKeySavedMsg('저장된 API Key를 삭제했습니다.')
    setTimeout(() => setKeySavedMsg(''), 2500)
  }

  const handleReferenceFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const encoded = await fileToBase64(file)
      setReferenceImage({ name: file.name, ...encoded })
    } catch (err) {
      setErrorMsg(err?.message || '이미지 첨부 중 오류가 발생했습니다.')
    }
  }

  const handleGenerate = async (e) => {
    e.preventDefault()
    const cleanKey = apiKey.trim()
    if (!cleanKey) {
      setErrorMsg('먼저 위 입력란에 본인의 Gemini API Key를 입력해 주세요.')
      return
    }
    if (!prompt.trim()) {
      setErrorMsg('생성할 이미지 설명(프롬프트)을 입력해 주세요.')
      return
    }

    const activeModel =
      selectedModel === '__custom__' ? customModel.trim() : selectedModel
    if (!activeModel) {
      setErrorMsg('사용할 Gemini 모델명을 입력해 주세요.')
      return
    }

    try {
      setLoading(true)
      setErrorMsg('')
      setModelText('')

      const parts = [{ text: prompt.trim() }]
      if (referenceImage) {
        parts.push({
          inlineData: {
            mimeType: referenceImage.mimeType,
            data: referenceImage.data,
          },
        })
      }

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        activeModel,
      )}:generateContent?key=${encodeURIComponent(cleanKey)}`

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            responseModalities: ['TEXT', 'IMAGE'],
            imageConfig: {
              aspectRatio,
              imageSize,
            },
          },
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        const apiMessage = data?.error?.message || `HTTP ${res.status}`
        if (res.status === 404) {
          throw new Error(
            `모델(${activeModel})을 찾을 수 없습니다. 드롭다운에서 'gemini-3.1-flash-image'를 선택해 다시 시도해 보세요. (${apiMessage})`,
          )
        }
        if (res.status === 400 || res.status === 403) {
          throw new Error(
            `API Key가 올바르지 않거나 권한이 없습니다. Google AI Studio에서 발급한 키인지 확인해 주세요. (${apiMessage})`,
          )
        }
        throw new Error(`이미지 생성 오류: ${apiMessage}`)
      }

      const candidateParts = data?.candidates?.[0]?.content?.parts || []
      const imgs = []
      const texts = []

      candidateParts.forEach((part, idx) => {
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType || 'image/png'
          imgs.push({
            id: `img-${Date.now()}-${idx}`,
            src: `data:${mime};base64,${part.inlineData.data}`,
            mimeType: mime,
          })
        } else if (part.text) {
          texts.push(part.text)
        }
      })

      if (imgs.length === 0) {
        throw new Error(
          texts.join('\n') ||
            '이미지가 반환되지 않았습니다. 프롬프트를 조금 더 구체적으로 입력해 보세요.',
        )
      }

      setGeneratedImages(imgs)
      setModelText(texts.join('\n'))
    } catch (err) {
      setErrorMsg(err?.message || '이미지 생성 중 오류가 발생했습니다.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="space-y-6">
      {/* 1. 사용자 Gemini API Key 설정 카드 */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <KeyRound className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Gemini API Key 설정 (내 브라우저에만 저장)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                서버나 코드에 키가 저장되지 않으며, 입력하신 키는 현재 사용 중인 브라우저(localStorage)에만 보관됩니다.
              </p>
            </div>
          </div>
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 shrink-0 self-start"
          >
            <span>Google AI Studio에서 키 발급</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        <form
          onSubmit={handleSaveKey}
          className="flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
            <input
              type={showKey ? 'text' : 'password'}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIza... 로 시작하는 본인의 Gemini API Key를 입력하세요"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-3.5 pr-10 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowKey((prev) => !prev)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label="키 보기 전환"
            >
              {showKey ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              키 저장
            </button>
            {apiKey && (
              <button
                type="button"
                onClick={handleClearKey}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>삭제</span>
              </button>
            )}
          </div>
        </form>

        {keySavedMsg && (
          <p className="text-xs font-medium text-emerald-700">{keySavedMsg}</p>
        )}
      </div>

      {/* 2. AI 이미지 생성 폼 (드롭다운 중심) */}
      <form
        onSubmit={handleGenerate}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
      >
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-emerald-700" />
          <h3 className="text-base font-bold text-slate-900">
            연구 발표·콘텐츠용 AI 이미지 생성
          </h3>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">
              AI 모델 선택
            </label>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
            >
              {MODEL_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">
              주제 프리셋 선택
            </label>
            <select
              onChange={(e) => {
                if (e.target.value) setPrompt(e.target.value)
              }}
              defaultValue=""
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
            >
              {PROMPT_PRESETS.map((p) => (
                <option key={p.label} value={p.prompt}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">
              화면 비율
            </label>
            <select
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
            >
              {ASPECT_RATIOS.map((r) => (
                <option key={r} value={r}>
                  비율 {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">
              해상도
            </label>
            <select
              value={imageSize}
              onChange={(e) => setImageSize(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
            >
              {IMAGE_SIZES.map((s) => (
                <option key={s} value={s}>
                  화질 {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        {selectedModel === '__custom__' && (
          <input
            type="text"
            value={customModel}
            onChange={(e) => setCustomModel(e.target.value)}
            placeholder="사용할 모델 ID 직접 입력 (예: gemini-3.1-flash-image)"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none"
          />
        )}

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            이미지 설명 (프롬프트) *
          </label>
          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="생성하고 싶은 연구 모식도, 카드뉴스 배경, 실험 개념도를 설명해 주세요 (영문 또는 한국어)..."
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer self-start">
            <Upload className="h-4 w-4 text-slate-500" />
            <span>
              {referenceImage
                ? `참고 이미지: ${referenceImage.name}`
                : '참고 이미지 첨부 (선택)'}
            </span>
            <input
              type="file"
              accept="image/*"
              onChange={handleReferenceFile}
              className="hidden"
            />
          </label>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
          >
            <ImageIcon className="h-4 w-4" />
            <span>{loading ? '이미지 생성 중...' : 'AI 이미지 생성하기'}</span>
          </button>
        </div>
      </form>

      {/* 3. 생성된 이미지 결과 */}
      {generatedImages.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <h3 className="text-base font-bold text-slate-900">생성 결과</h3>
          {modelText && (
            <p className="text-sm text-slate-600 whitespace-pre-line bg-slate-50 p-3 rounded-xl border border-slate-100">
              {modelText}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            {generatedImages.map((img, i) => (
              <div
                key={img.id}
                className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50"
              >
                <img
                  src={img.src}
                  alt={`생성된 연구 이미지 ${i + 1}`}
                  className="w-full h-auto object-contain"
                />
                <div className="p-3 flex justify-end bg-white border-t border-slate-100">
                  <a
                    href={img.src}
                    download={`gnu-research-image-${i + 1}.png`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>PNG 다운로드</span>
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
