import { useState } from 'react'
import { safeUrl } from '../services/performanceModel'
const field = 'w-full rounded-lg border border-[#D8CBB5] bg-white p-2 text-sm'
const btn = 'rounded-lg bg-[#8B6F3D] px-3 py-2 text-sm text-white disabled:opacity-40'
const outline = 'rounded-lg border border-[#D8CBB5] px-3 py-2 text-sm text-[#72582D] disabled:opacity-40'
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
const val = (f, k) => String(f.get(k) || '').trim()
const states = {
  open: '미해결 (Open)',
  working: '해결 진행 중 (In Progress)',
  review: '검토 요청 (Review Requested)',
  closed: '해결 완료 (Closed)',
}
const priority = { high: '높음 (High)', normal: '보통 (Normal)', low: '낮음 (Low)' }
const status = (t) => t.status || (t.done ? 'closed' : 'open')
const blank = () => ({
  id: crypto.randomUUID(),
  title: '',
  problem: '',
  action: '',
  ownerUid: '',
  dueDate: '',
  priority: 'normal',
})
export default function MeetingTracker({
  sub,
  people,
  attendeePeople = people,
  canEdit,
  busy,
  onSave,
  canManage = canEdit,
  userUid = '',
  legacyEditable = canEdit,
  canRegister = canEdit,
  preview = false,
  mode,
  scope,
  focus,
  onFinish,
}) {
  const meetings = sub.meetings || []
  const [draft, setDraft] = useState(() => (mode === 'meeting' ? [] : [blank()])),
    [attendees, setAttendees] = useState([]),
    [error, setError] = useState(''),
    [selected, setSelected] = useState(null)
  const [date, setDate] = useState(today)
  const [filter, setFilter] = useState(mode ? 'pending' : 'all')

  const eligible = people.filter((p) => (sub.participantIds || []).includes(p.uid))
  const name = (uid) => people.find((p) => p.uid === uid)?.name || uid || '미지정 (Unassigned)'
  const items = meetings.flatMap((m) =>
    (m.tasks || []).map((t) => ({
      ...t,
      meetingId: m.id,
      meetingTitle: m.title,
      meetingDate: m.date,
      stored: !!m.stored,
    })),
  )
  const mayUpdate = (t) => canEdit && (t.stored ? canManage || t.ownerUid === userUid : legacyEditable)
  const overdue = (t) => status(t) !== 'closed' && t.dueDate && t.dueDate < today()

  const previous = items.filter((t) => t.meetingDate <= date && status(t) !== 'closed')
  const visible = items
    .filter((t) => (mode ? t.meetingDate <= date : t.meetingId === scope && (!focus || focus === t.id)))
    .filter(
      (t) =>
        filter === 'all' ||
        (filter === 'pending'
          ? status(t) !== 'closed'
          : filter === 'overdue'
            ? overdue(t)
            : status(t) === filter),
    )
    .sort(
      (a, b) =>
        Number(status(a) === 'closed') - Number(status(b) === 'closed') ||
        (a.dueDate || '9999').localeCompare(b.dueDate || '9999'),
    )
  const patch = (id, p) => setDraft((old) => old.map((t) => (t.id === id ? { ...t, ...p } : t)))
  async function save(next) {
    setError('')
    try {
      return await onSave({ ...sub, meetings: next })
    } catch (e) {
      setError(e.message || '저장 실패 (Save failed)')
      return false
    }
  }
  async function addMeeting(e) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    if (!canEdit) {
      setError('Firebase 저장 권한 및 연결을 확인하세요. (Check Firebase permissions and connection.)')
      return
    }
    if (mode !== 'meeting' && !draft.length) {
      setError('해결 과제를 1개 이상 등록하세요. (Add at least one issue.)')
      return
    }
    if (attendees.some((uid) => !attendeePeople.some((p) => p.uid === uid))) {
      setError(
        '핵심 프로젝트 참여자 목록이 변경되었습니다. 참석자를 다시 선택하세요. (Select attendees again; core project team changed.)',
      )
      return
    }
    if (
      draft.some(
        (t) =>
          !t.title.trim() ||
          !t.problem.trim() ||
          !t.action.trim() ||
          !eligible.some((p) => p.uid === t.ownerUid) ||
          !t.dueDate,
      )
    ) {
      setError(
        '업무 제목, 배경, 수행 내용, 담당자 및 기한을 확인하세요. (Complete issue, action, assignee and due date.)',
      )
      return
    }
    const prior = previous
      .map((t) => [t.title, name(t.ownerUid), t.dueDate, states[status(t)]].filter(Boolean).join(' · '))
      .join('\n')
    const notes =
      mode === 'meeting'
        ? [
            val(f, 'time') && '회의 시간 · ' + val(f, 'time'),
            prior && '미완료 업무 (회의 당시)\n' + prior,
            val(f, 'followup') && '이전 업무 이행 결과\n' + val(f, 'followup'),
            val(f, 'progress') && '연구 진행 상황\n' + val(f, 'progress'),
            val(f, 'notes'),
            val(f, 'nextDate') && '다음 회의 예정일 · ' + val(f, 'nextDate'),
          ]
            .filter(Boolean)
            .join('\n\n')
        : val(f, 'notes') || (mode === 'issue' ? '이슈' : '업무지시')
    if (mode === 'meeting' && (!val(f, 'notes') || !val(f, 'title')))
      return setError('회의 제목과 논의 내용을 입력하세요.')
    if (notes.length > 30000)
      return setError('이전 업무를 포함해 회의 내용은 30,000자까지 저장할 수 있습니다.')
    if (val(f, 'nextDate') && val(f, 'nextDate') < date) return setError('다음 회의 예정일을 확인하세요.')
    const m = {
      id: crypto.randomUUID(),
      title:
        mode === 'meeting'
          ? val(f, 'title')
          : '체크리스트 · ' +
            (mode === 'issue' ? '이슈 · ' : '업무지시 · ') +
            draft[0].title.trim().slice(0, 275),
      date,
      notes,
      decisions: val(f, 'decisions'),
      attendeeIds: attendees,
      tasks: draft.map((t) => ({
        ...t,
        title: t.title.trim(),
        problem: t.problem.trim(),
        action: t.action.trim(),
        status: 'open',
        done: false,
        updates: [],
      })),
    }
    if (await save([...meetings, m])) onFinish('m' + m.id)
  }
  async function updateTask(e, t) {
    e.preventDefault()
    if (!mayUpdate(t)) return
    const f = new FormData(e.currentTarget),
      next = val(f, 'status'),
      note = val(f, 'note'),
      url = val(f, 'url')
    if (!Object.hasOwn(states, next) || !note || (url && !safeUrl(url))) {
      setError('진행 내용과 링크를 확인하세요. (Check update note and URL.)')
      return
    }
    if (!canManage && (next === 'closed' || status(t) === 'closed')) {
      setError('최종 완료 및 재개는 PI 또는 PL만 가능합니다. (PI/PL only for closure and reopening.)')
      return
    }
    if (next === 'closed' && status(t) !== 'review') {
      setError('검토 요청 상태에서만 해결 완료할 수 있습니다. (Request review before closure.)')
      return
    }
    const entry = { id: crypto.randomUUID(), date: today(), from: status(t), to: next, note, url }
    const updated = { ...t, status: next, done: next === 'closed', updates: [...(t.updates || []), entry] }
    delete updated.meetingId
    delete updated.meetingTitle
    delete updated.meetingDate
    delete updated.stored
    if (
      await save(
        meetings.map((m) =>
          m.id === t.meetingId ? { ...m, tasks: m.tasks.map((x) => (x.id === t.id ? updated : x)) } : m,
        ),
      )
    )
      setSelected(null)
  }
  return (
    <div className="space-y-3 text-sm [overflow-wrap:anywhere]">
      {(!mode || mode === 'meeting') && (
        <section id="sub-actions" className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">
              {mode ? '이전 업무 이행 확인' : '후속 업무'}{' '}
              <small className="font-normal text-slate-500">· {visible.length}건</small>
            </h3>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              {mode && (
                <span className="text-slate-600">미완료 업무는 중복 등록 없이 회의록에 표시됩니다.</span>
              )}
              <select
                aria-label="과제 상태"
                className="rounded-lg border bg-white px-2 py-1"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                {Object.entries({
                  pending: '미완료 (Pending)',
                  all: '전체 (All)',
                  ...states,
                  overdue: '기한 초과 (Overdue)',
                }).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {!visible.length && (
            <p className="py-2 text-xs text-slate-500">
              {!items.length
                ? '등록된 후속 과제가 없습니다.'
                : filter === 'pending'
                  ? '미완료 과제가 없습니다.'
                  : '해당 상태의 과제가 없습니다.'}
            </p>
          )}
          {visible.map((t) => (
            <details
              open={!!focus}
              key={t.meetingId + ':' + t.id}
              className="border-b border-slate-100 py-2 last:border-0"
            >
              <summary className="cursor-pointer">
                <span className="inline-grid w-[calc(100%-1.5rem)] grid-cols-[minmax(0,1fr)_76px_auto] items-center gap-1 align-middle sm:grid-cols-[minmax(0,1fr)_100px_100px_110px]">
                  <span className="col-span-3 sm:col-span-1">
                    <b>{t.title}</b>
                    <small className="block truncate text-slate-500">
                      {t.updates?.at(-1)?.note || t.action || t.meetingTitle}
                    </small>
                  </span>
                  <span className="text-xs">{name(t.ownerUid)}</span>
                  <span
                    className={'text-xs tabular-nums ' + (overdue(t) ? 'text-red-700' : 'text-slate-600')}
                  >
                    {t.dueDate || '기한 미정'}
                  </span>
                  <span
                    className={
                      'w-fit rounded-md px-2 py-1 text-xs ' +
                      (status(t) === 'closed'
                        ? 'bg-emerald-50 text-emerald-800'
                        : overdue(t)
                          ? 'bg-red-50 text-red-700'
                          : 'bg-[#FAF5EA] text-[#805e26]')
                    }
                  >
                    {overdue(t) ? '지연 · ' : ''}
                    {{ open: '미해결', working: '진행 중', review: '검토 요청', closed: '완료' }[status(t)] ||
                      status(t)}
                  </span>
                </span>
              </summary>
              <div className="space-y-2 rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-600">
                  {t.meetingTitle} · {t.meetingDate} · {priority[t.priority] || priority.normal}
                </p>
                <p>
                  담당자 (Assignee): {name(t.ownerUid)} · 기한 (Due): {t.dueDate || '—'}
                </p>
                {t.problem && (
                  <p className="whitespace-pre-wrap break-words">문제점 (Problem): {t.problem}</p>
                )}
                {t.action && (
                  <p className="whitespace-pre-wrap break-words">해결 방안 (Action): {t.action}</p>
                )}
                {(t.updates || []).map((u) => (
                  <div key={u.id} className="border-l-2 border-[#D8CBB5] pl-3 py-1">
                    <p className="text-xs text-slate-600">
                      {u.date} · {states[u.from]} → {states[u.to]}
                    </p>
                    <p className="whitespace-pre-wrap break-words">{u.note}</p>
                    {safeUrl(u.url) && (
                      <a href={u.url} target="_blank" rel="noreferrer" className="underline text-[#8B6F3D]">
                        증빙 (Evidence)
                      </a>
                    )}
                  </div>
                ))}
                {mayUpdate(t) && (
                  <button
                    type="button"
                    className={outline}
                    onClick={() =>
                      setSelected(selected === t.meetingId + ':' + t.id ? null : t.meetingId + ':' + t.id)
                    }
                  >
                    진행 상황 업데이트 (Update Progress)
                  </button>
                )}
                {mayUpdate(t) && selected === t.meetingId + ':' + t.id && (
                  <form className="space-y-2" onSubmit={(e) => updateTask(e, t)}>
                    <select name="status" defaultValue={status(t)} className={field}>
                      {Object.entries(states)
                        .filter(
                          ([k]) =>
                            (canManage || status(t) !== 'closed') &&
                            (k !== 'closed' || (canManage && status(t) === 'review')),
                        )
                        .map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                    </select>
                    <textarea
                      required
                      name="note"
                      rows={3}
                      className={field}
                      placeholder="조치 내용, 추가 실험 결과, 검토 의견 (Action, results, review)"
                    />
                    <input type="url" name="url" className={field} placeholder="증빙 링크 (Evidence URL)" />
                    <button disabled={busy} className={btn}>
                      진행 기록 저장 (Save Update)
                    </button>
                  </form>
                )}
              </div>
            </details>
          ))}
        </section>
      )}
      {mode && canRegister && (
        <form key={mode} className="rounded-lg border border-[#E6DDD0] p-3 space-y-3" onSubmit={addMeeting}>
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-semibold">
              {mode === 'meeting'
                ? '회의록 및 해결 과제 등록 (Meeting Minutes & Actions)'
                : mode === 'issue'
                  ? '이슈 등록'
                  : '업무지시 작성'}
            </h4>
            <button type="button" className={outline} onClick={() => onFinish('')}>
              취소 (Cancel)
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {mode === 'meeting' && (
              <label className="text-sm">
                회의 제목 (Title) *<input required name="title" maxLength={300} className={field} />
              </label>
            )}
            <label className="text-sm">
              {mode === 'meeting' ? '회의일 (Meeting Date)' : '등록일 (Date)'} *
              <input
                required
                name="date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={field}
              />
            </label>
          </div>
          {mode === 'meeting' && (
            <div className="grid gap-2 sm:grid-cols-2">
              <label>
                회의 시간
                <input type="time" name="time" className={field} />
              </label>
              <label>
                다음 회의 예정일
                <input name="nextDate" type="date" min={date} className={field} />
              </label>
            </div>
          )}
          <details className="rounded-lg border border-[#E6DDD0] p-3 space-y-2">
            <summary className="cursor-pointer text-sm font-medium text-[#72582D]">
              참석자 선택 (Attendees) · {attendees.length}명
            </summary>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-600">
                해당 핵심 프로젝트 연구참여자 중 복수 선택 (Select from the core project team)
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={outline}
                  disabled={!attendeePeople.length}
                  onClick={() => setAttendees(attendeePeople.map((p) => p.uid))}
                >
                  전체 선택 (Select All)
                </button>
                <button type="button" className={outline} onClick={() => setAttendees([])}>
                  선택 해제 (Clear)
                </button>
              </div>
            </div>
            {!attendeePeople.length ? (
              <p className="text-sm text-slate-500">
                등록된 핵심 프로젝트 연구참여자가 없습니다. (No core project participants.)
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {attendeePeople.map((p) => (
                  <label
                    key={p.uid}
                    className={
                      'flex items-center gap-2 rounded-lg border p-2 text-sm ' +
                      (attendees.includes(p.uid) ? 'border-[#A6864A] bg-[#FAF8F3]' : 'border-[#E6DDD0]')
                    }
                  >
                    <input
                      type="checkbox"
                      checked={attendees.includes(p.uid)}
                      onChange={(e) =>
                        setAttendees((old) =>
                          e.target.checked ? [...new Set([...old, p.uid])] : old.filter((x) => x !== p.uid),
                        )
                      }
                    />
                    <span className="min-w-0 flex-1 break-words">{p.name}</span>
                    <span className="shrink-0 rounded bg-[#F3EBDD] px-2 py-0.5 text-xs font-semibold text-[#72582D]">
                      {p.role}
                    </span>
                  </label>
                ))}
              </div>
            )}
            <p className="text-xs text-slate-600">선택된 참석자 (Selected): {attendees.length}명</p>
          </details>
          {mode === 'meeting' && (
            <>
              <label className="block">
                이전 업무 이행 결과
                <textarea name="followup" className={field} rows={2} />
              </label>
              <label className="block">
                연구 진행 상황
                <textarea name="progress" className={field} rows={2} />
              </label>
            </>
          )}
          <label className="block text-sm">
            {mode === 'meeting' ? '주요 논의 내용 (Discussion) *' : '관련 배경 및 참고사항 (Context)'}
            <textarea
              required={mode === 'meeting'}
              name="notes"
              maxLength={30000}
              rows={4}
              className={field}
            />
          </label>
          <label className="block text-sm">
            주요 결정사항 (Decisions)
            <textarea name="decisions" maxLength={30000} rows={3} className={field} />
          </label>
          <h4 className="font-medium">후속 업무 (Actions)</h4>
          {draft.map((t, i) => (
            <div key={t.id} className="rounded-lg bg-[#FAF8F3] border border-[#E6DDD0] p-3 space-y-2">
              <div className="flex justify-between">
                <b className="text-sm">후속 업무 {i + 1} (Action item)</b>
                <button
                  type="button"
                  className={outline}
                  onClick={() => setDraft((old) => old.filter((x) => x.id !== t.id))}
                >
                  삭제 (Remove)
                </button>
              </div>
              <label className="block text-sm">
                업무 제목 (Title) *
                <input
                  required
                  maxLength={500}
                  value={t.title}
                  onChange={(e) => patch(t.id, { title: e.target.value })}
                  className={field}
                />
              </label>
              <label className="block text-sm">
                배경 및 사유 (Context) *
                <textarea
                  required
                  maxLength={20000}
                  value={t.problem}
                  onChange={(e) => patch(t.id, { problem: e.target.value })}
                  className={field}
                />
              </label>
              <label className="block text-sm">
                수행 내용 (Action Plan) *
                <textarea
                  required
                  maxLength={20000}
                  value={t.action}
                  onChange={(e) => patch(t.id, { action: e.target.value })}
                  className={field}
                />
              </label>
              <div className="grid gap-2 sm:grid-cols-3">
                <label className="text-sm">
                  담당자 (Assignee) *
                  <select
                    required
                    value={t.ownerUid}
                    onChange={(e) => patch(t.id, { ownerUid: e.target.value })}
                    className={field}
                  >
                    <option value="">선택 (Select)</option>
                    {eligible.map((p) => (
                      <option key={p.uid} value={p.uid}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm">
                  완료 기한 (Due Date) *
                  <input
                    required
                    type="date"
                    value={t.dueDate}
                    onChange={(e) => patch(t.id, { dueDate: e.target.value })}
                    className={field}
                  />
                </label>
                <label className="text-sm">
                  우선순위 (Priority)
                  <select
                    value={t.priority}
                    onChange={(e) => patch(t.id, { priority: e.target.value })}
                    className={field}
                  >
                    {Object.entries(priority).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={outline}
              disabled={draft.length >= 10}
              onClick={() => setDraft((old) => [...old, blank()])}
            >
              + 후속 업무 추가 (Add Issue)
            </button>
            <button disabled={busy || !canEdit} className={btn}>
              {mode === 'meeting' ? '회의록 저장 (Save Minutes)' : '저장 (Save)'}
            </button>
          </div>
          {!canEdit && (
            <p role="status" className="text-xs text-[#72582D]">
              {preview
                ? '예시 프로젝트는 저장할 수 없습니다. (Preview only.)'
                : '저장하려면 Firebase 보안 규칙 및 연결을 확인하세요. (Check Firebase rules and connection before saving.)'}
            </p>
          )}
          {!eligible.length && (
            <p className="text-xs text-slate-600">
              참여자 메뉴에서 담당 연구자를 먼저 지정하세요. (Assign participants first.) 회의록만 저장하려면
              해결 과제를 삭제하세요.
            </p>
          )}
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}
