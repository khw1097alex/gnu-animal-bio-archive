import { useState } from 'react'
import {
  KeyRound,
  X,
  Eye,
  EyeOff,
  Trash2,
  CheckCircle2,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react'
import {
  getStoredGeminiApiKey,
  saveGeminiApiKey,
  removeGeminiApiKey,
} from '../services/geminiService'

// 관리자 전용 Gemini API 키 설정 모달
// ⚠️ 입력된 키는 절대 Firestore나 GitHub에 저장되지 않고, 현재 브라우저의 localStorage에만 보관됩니다.
export default function GeminiKeyModal({ isOpen, onClose, onKeyChanged }) {
  const [inputKey, setInputKey] = useState(() => getStoredGeminiApiKey())
  const [showKey, setShowKey] = useState(false)
  const [feedback, setFeedback] = useState('')

  if (!isOpen) return null

  const hasSavedKey = Boolean(getStoredGeminiApiKey())

  const handleSave = (e) => {
    e.preventDefault()
    if (!inputKey.trim()) {
      setFeedback('API 키를 입력한 뒤 저장 버튼을 눌러 주세요.')
      return
    }
    saveGeminiApiKey(inputKey)
    setFeedback('Gemini API 키가 현재 브라우저에 안전하게 저장되었습니다.')
    if (onKeyChanged) onKeyChanged(true)
  }

  const handleDelete = () => {
    removeGeminiApiKey()
    setInputKey('')
    setFeedback('저장된 Gemini API 키를 삭제했습니다.')
    if (onKeyChanged) onKeyChanged(false)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gemini-key-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-slate-200 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="gemini-key-modal-title"
                className="text-base font-bold text-slate-900"
              >
                관리자 전용 Gemini API 키 설정
              </h2>
              <p className="text-xs text-slate-500">
                현재 상태:{' '}
                <strong
                  className={
                    hasSavedKey ? 'text-emerald-700' : 'text-amber-700'
                  }
                >
                  {hasSavedKey ? '등록됨 (사용 가능)' : '미등록'}
                </strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            aria-label="닫기"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
          <span>
            보안을 위해 입력하신 API 키는 서버나 데이터베이스(Firestore)에 전송·저장되지 않고,{' '}
            <strong>현재 사용 중인 브라우저(localStorage)</strong>에만 저장됩니다.
          </span>
        </div>

        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Google AI Studio Gemini API Key
            </label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={inputKey}
                onChange={(e) => setInputKey(e.target.value)}
                placeholder="AIza... 로 시작하는 API 키를 붙여넣으세요"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-3.5 pr-10 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="API 키 보기 전환"
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {feedback && (
            <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
            >
              <span>API 키 발급받기 (Google AI Studio)</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>

            <div className="flex items-center gap-2">
              {hasSavedKey && (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>키 삭제</span>
                </button>
              )}
              <button
                type="submit"
                className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
              >
                브라우저에 저장
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
