import { useEffect, useMemo, useState } from 'react'
import {
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore'
import { auth, db } from '../firebase'
import { isAdminEmail } from '../config/admin'
import DetailWorkspace from './DetailWorkspace'

const field = 'workspace-field mt-1 w-full min-w-0 px-3 py-2 text-sm'
const button =
  'workspace-button border border-slate-200 px-3 py-2 text-sm text-[#72582D] disabled:opacity-50'
const primary =
  'workspace-button bg-[#8B6F3D] px-3 py-2 text-sm text-white disabled:opacity-50'
const labels = {
  draft: '초안',
  pending: 'PI 검토 중',
  returned: '보완 요청',
  approved: '승인 완료',
}
const required = {
  purpose: '연구 목적',
  hypothesis: '연구 가설',
  materials: '공시재료',
  groups: '실험 처리구',
  total: '총 시료 수',
  method: '실험 방법',
  tests: '분석 항목',
  statistics: '통계 분석',
}
const storageFields = {
  temperature: '저장 온도',
  packaging: '포장 방법',
  start: '저장 시작일',
  duration: '저장 기간 (일)',
  days: '분석 시점 (일차)',
  perDay: '시점별 시료 수',
}
const columns = {
  groups: ['처리구', '처리 조건', '독립 반복', '분석 반복'],
  tests: ['분석 항목', '분석 방법', '담당자', '단위'],
}
const emptyRow = (key) => Object.fromEntries(columns[key].map((k) => [k, '']))
const positive = (v) => /^[1-9]\d*$/.test(v) && Number.isSafeInteger(Number(v))
const text = (v) => typeof v === 'string' && !!v.trim()
function datesFor(f) {
  if (
    !positive(f.duration) ||
    !/^20\d\d-\d\d-\d\d$/.test(f.start) ||
    !text(f.days)
  )
    return []
  const days = f.days.trim().split(/[\s,]+/)
  if (
    days.some(
      (d) => !/^(0|[1-9]\d*)$/.test(d) || +d > +f.duration || +d > 36524,
    )
  )
    return []
  const dates = [...new Set(days.map(Number))]
    .sort((a, b) => a - b)
    .map((day) =>
      new Date(Date.parse(f.start) + day * 86400000).toISOString().slice(0, 10),
    )
  return dates.every((d) => d.startsWith('20')) ? dates : []
}
function complete(key, f) {
  if (columns[key])
    return (
      f[key].length > 0 &&
      f[key].every((row) =>
        columns[key].every((k) =>
          k.endsWith('반복') ? positive(row[k]) : text(row[k]),
        ),
      )
    )
  if (['total', 'perDay', 'duration'].includes(key)) return positive(f[key])
  if (key === 'days') return datesFor(f).length > 0
  return text(f[key])
}
function Rows({ name, rows, change, locked }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <b>{required[name]} *</b>
        {!locked && (
          <button
            type="button"
            className="text-[#825e22] underline"
            onClick={() => change([...rows, emptyRow(name)])}
          >
            + {name === 'groups' ? '처리구' : '분석 항목'} 추가
          </button>
        )}
      </div>
      {rows.map((row, i) => (
        <div
          key={i}
          className="grid grid-cols-2 items-end gap-2 rounded-xl bg-slate-50 p-2 md:grid-cols-[1fr_2fr_1fr_1fr_auto]"
        >
          {columns[name].map((k) => (
            <label key={k} className="min-w-0 text-xs">
              {k}
              <input
                className={field}
                aria-required="true"
                maxLength={500}
                inputMode={k.endsWith('반복') ? 'numeric' : 'text'}
                value={row[k] || ''}
                onChange={(e) =>
                  change(
                    rows.map((r, j) =>
                      i === j ? { ...r, [k]: e.target.value } : r,
                    ),
                  )
                }
              />
            </label>
          ))}
          {!locked && (
            <button
              type="button"
              className={button}
              disabled={rows.length === 1}
              aria-label={required[name] + ' ' + (i + 1) + '행 삭제'}
              onClick={() => change(rows.filter((_, j) => j !== i))}
            >
              삭제
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
export default function ExperimentDesign(props) {
  const { project, sub, userUid, meetingManage, meetingMember, preview } = props
  const u = auth.currentUser
  const pi = !!(u?.emailVerified && isAdminEmail(u.email))
  const index =
    sub.storageIndex ?? project.subprojects.findIndex((s) => s.id === sub.id)
  const allowed =
    userUid &&
    u?.uid === userUid &&
    !preview &&
    index >= 0 &&
    (pi ||
      meetingManage ||
      (meetingMember &&
        sub.participantIds?.includes(userUid) &&
        project.members?.some((m) => m.uid === userUid && m.email === u.email)))
  const ref = useMemo(
    () =>
      doc(
        db,
        'research_projects',
        project.id,
        'detail_records',
        sub.id,
        'scope',
        String(index),
        'designs',
        'current',
      ),
    [project.id, sub.id, index],
  )
  const [record, setRecord] = useState(null),
    [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!allowed) return
    return onSnapshot(
      ref,
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return
        setFailed(false)
        setRecord(
          snap.data() || {
            status: 'draft',
            revision: 0,
            feedback: '',
            fields: {
              purpose: sub.objective || '',
              storage: false,
              groups: [emptyRow('groups')],
              tests: [emptyRow('tests')],
            },
          },
        )
      },
      () => setFailed(true),
    )
  }, [allowed, ref, sub.objective])
  if (!allowed) return null
  if (failed)
    return (
      <p role="alert">
        실험 설계를 불러오지 못했습니다. 접근 권한과 Firestore 규칙을
        확인하세요.
      </p>
    )
  if (!record) return <p>실험 설계 불러오는 중…</p>
  const validFields =
    record.fields &&
    Object.entries(record.fields).every(([key, value]) => {
      if (Object.hasOwn(columns, key))
        return (
          Array.isArray(value) &&
          value.every((row) =>
            columns[key].every((k) => typeof row?.[k] === 'string'),
          )
        )
      return key === 'storage'
        ? typeof value === 'boolean'
        : typeof value === 'string'
    })
  if (
    !validFields ||
    !record.fields.groups?.length ||
    !record.fields.tests?.length ||
    typeof record.feedback !== 'string'
  )
    return (
      <p role="alert">설계 자료 형식을 확인하세요. 기존 기록은 유지됩니다.</p>
    )
  return (
    <Editor {...props} key={ref.path} docRef={ref} record={record} pi={pi} />
  )
}
function Editor({ docRef, record, pi, ...props }) {
  const [local, setLocal] = useState(null),
    [busy, setBusy] = useState(false),
    [msg, message] = useState(''),
    [comment, setComment] = useState(''),
    [plan, showPlan] = useState(false)
  const current = local || record,
    f = current.fields
  const conflict = current.revision !== record.revision
  const locked =
    busy || conflict || ['pending', 'approved'].includes(current.status)
  const change = (k, v) => {
    message('')
    setLocal({ ...current, fields: { ...f, [k]: v } })
  }
  const names = { ...required, ...(f.storage ? storageFields : {}) }
  const keys = Object.keys(names),
    missing = keys.filter((k) => !complete(k, f)),
    done = keys.length - missing.length
  const dates = f.storage ? datesFor(f) : []
  const link = /^https:\/\/[^\s]+$/i.test(f.link || '')
  async function save(status) {
    if (busy || conflict) return
    const review = ['approved', 'returned'].includes(status)
    if (review && (!pi || current.status !== 'pending')) return
    if (status === 'returned' && !comment.trim())
      return message('보완할 내용을 입력하세요.')
    if (['pending', 'approved'].includes(status)) {
      if (missing.length)
        return message(
          '필수 항목 확인 · ' + missing.map((k) => names[k]).join(', '),
        )
      if (f.link && !link)
        return message('첨부자료는 https:// 링크를 입력하세요.')
    }
    setBusy(true)
    try {
      const next = {
        fields: f,
        status,
        revision: current.revision + 1,
        editor: props.userUid,
        updatedAt: serverTimestamp(),
        feedback: review ? comment.trim() : current.feedback,
      }
      if (status === 'approved' && f.storage)
        next.prefix = crypto.randomUUID().slice(0, 28)
      await runTransaction(db, async (tx) => {
        const last = await tx.get(docRef)
        if ((last.data()?.revision ?? 0) !== current.revision)
          throw Error('conflict')
        tx.set(docRef, next)
      })
      setLocal(null)
      setComment('')
      message(labels[status] + ' · 저장했습니다.')
    } catch (e) {
      message(
        e.message === 'conflict'
          ? '다른 사용자가 수정했습니다. 최신 내용을 확인하세요.'
          : '저장하지 못했습니다. 권한과 연결을 확인하세요.',
      )
    } finally {
      setBusy(false)
    }
  }
  function input(key, title = names[key], hint = '', short = false) {
    const common = {
      className: field,
      value: f[key] || '',
      placeholder: hint,
      'aria-required': !!names[key],
      onChange: (e) => change(key, e.target.value),
    }
    if (locked && !busy && !conflict)
      return (
        <div key={key}>
          <span className="text-xs text-slate-500">{title}</span>
          <p className="whitespace-pre-wrap break-words">{f[key] || '—'}</p>
        </div>
      )
    return (
      <label key={key} className="block min-w-0">
        {title}
        {names[key] ? ' *' : ''}
        {short ? (
          <input
            {...common}
            maxLength={key === 'link' ? 2000 : key === 'days' ? 1000 : 200}
            type={key === 'start' ? 'date' : 'text'}
            inputMode={
              ['duration', 'total', 'perDay'].includes(key) ? 'numeric' : 'text'
            }
          />
        ) : (
          <textarea {...common} rows={2} maxLength={20000} />
        )}
      </label>
    )
  }
  function table(name) {
    return (
      <Rows
        name={name}
        rows={f[name]}
        locked={locked}
        change={(rows) => change(name, rows)}
      />
    )
  }
  return (
    <section className="workspace-card min-w-0 space-y-4 p-4 text-sm">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">
          실험 설계{' '}
          <span className="text-xs font-normal text-slate-500">
            Experimental Design
          </span>
        </h3>
        <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
          {labels[current.status]}
          {local ? ' · 저장 전' : ''}
        </span>
      </header>
      <div className="flex items-center gap-3">
        <span className="text-xs">
          필수 항목 {done}/{keys.length}
        </span>
        <div
          role="progressbar"
          aria-label="필수 항목"
          aria-valuenow={done}
          aria-valuemin={0}
          aria-valuemax={keys.length}
          className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100"
        >
          <div
            className="h-full rounded-full bg-[#b98a36]"
            style={{ width: (100 * done) / keys.length + '%' }}
          />
        </div>
        <b>{Math.round((100 * done) / keys.length)}%</b>
      </div>
      {current.feedback && (
        <p className="whitespace-pre-wrap rounded-lg bg-amber-50 p-3">
          PI 의견 · {current.feedback}
        </p>
      )}
      {conflict && (
        <p role="alert">
          다른 사용자가 수정했습니다.{' '}
          <button
            type="button"
            className={button}
            onClick={() => {
              setLocal(null)
              message('')
            }}
          >
            내 변경 취소 후 최신본 보기
          </button>
        </p>
      )}
      <fieldset disabled={locked} className="min-w-0 space-y-4">
        <details open className="space-y-3">
          <summary className="cursor-pointer font-semibold">
            01　연구 목적과 재료
          </summary>
          <div className="grid gap-3 sm:grid-cols-2">
            {input('purpose')}
            {input('hypothesis')}
          </div>
          {input('materials', undefined, '원료, 시료 특성, 구입처 등')}
        </details>
        <details open className="space-y-3 border-t border-slate-200 pt-3">
          <summary className="cursor-pointer font-semibold">
            02　처리구와 반복 수
          </summary>
          {table('groups')}
          {input('total', undefined, '전체 실험에 필요한 시료 수', true)}
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={f.storage}
              onChange={(e) => change('storage', e.target.checked)}
            />
            저장성 실험
          </label>
          {f.storage && (
            <div className="grid gap-3 rounded-xl bg-amber-50/50 p-3 sm:grid-cols-2 lg:grid-cols-3">
              {Object.keys(storageFields).map((k) =>
                input(
                  k,
                  storageFields[k],
                  k === 'days' ? '예) 0, 3, 7, 14' : '',
                  true,
                ),
              )}
              <p className="col-span-full text-xs">
                {dates.length
                  ? '분석 예정일 · ' + dates.join(', ')
                  : '시작일을 0일차로 하여 저장 기간 이내의 정수 일차를 입력하세요. 2000~2099년 일정만 등록할 수 있습니다.'}
              </p>
            </div>
          )}
        </details>
        <details open className="space-y-3 border-t border-slate-200 pt-3">
          <summary className="cursor-pointer font-semibold">
            03　실험 방법과 분석 계획
          </summary>
          {input('method')}
          {table('tests')}
          {input('statistics', undefined, '통계 모형, 유의수준 등')}
        </details>
        <details className="space-y-3 border-t border-slate-200 pt-3">
          <summary className="cursor-pointer font-semibold">
            선택 항목 · 연구 배경, 기대 결과, 참고문헌, 첨부자료
          </summary>
          {input('background', '연구 배경', '연구 필요성 및 선행연구')}
          {input('expected', '기대 결과')}
          {input('references', '참고문헌')}
          {input('link', '첨부자료', '모식도 또는 설계표 HTTPS 링크', true)}
        </details>
      </fieldset>
      {link && (
        <a className="underline" href={f.link} target="_blank" rel="noreferrer">
          첨부자료 열기 ↗
        </a>
      )}
      {['draft', 'returned'].includes(current.status) && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={locked}
            className={button}
            onClick={() => save('draft')}
          >
            초안 저장
          </button>
          <button
            type="button"
            disabled={locked}
            className={primary}
            onClick={() => save('pending')}
          >
            PI 검토 요청
          </button>
          <small>* 필수 항목은 검토 요청 전까지 입력하세요.</small>
        </div>
      )}
      {pi && current.status === 'pending' && (
        <div className="space-y-2">
          <textarea
            aria-label="PI 검토 의견"
            className={field}
            value={comment}
            maxLength={3000}
            placeholder="PI 검토 의견 · 보완 요청 시 필수"
            onChange={(e) => setComment(e.target.value)}
          />
          <div className="flex gap-2">
            <button
              type="button"
              className={button}
              disabled={busy}
              onClick={() => save('returned')}
            >
              보완 요청
            </button>
            <button
              type="button"
              className={primary}
              disabled={busy}
              onClick={() => save('approved')}
            >
              설계 승인
            </button>
          </div>
        </div>
      )}
      {msg && (
        <p role="status" className="text-[#805a15]">
          {msg}
        </p>
      )}
      {current.status === 'approved' && dates.length > 0 && (
        <>
          <button
            className={button}
            type="button"
            onClick={() => showPlan(!plan)}
          >
            {plan ? '일정 작성 닫기' : '연구노트 일정 생성'}
          </button>
          {plan && (
            <DetailWorkspace
              {...props}
              kind="experiment"
              designPlan={{
                dates,
                prefix: current.prefix,
                title: (props.sub.title + ' · 저장성 실험').slice(0, 180),
              }}
              onScheduled={(_, count) => {
                showPlan(false)
                message('연구노트에 ' + count + '일 일정을 등록했습니다.')
              }}
            />
          )}
        </>
      )}
    </section>
  )
}
