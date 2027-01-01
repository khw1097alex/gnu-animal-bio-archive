import { useState } from 'react'
import { doc, runTransaction, serverTimestamp } from 'firebase/firestore'
import { db, auth } from '../firebase'
import MeetingTracker from './MeetingTracker'
import { isAdminEmail } from '../config/admin'
export default function MeetingRecords({
  project,
  sub,
  people,
  canEdit,
  canManage,
  approvedMember,
  userUid,
  preview,
  busy,
  onSave,
  source,
  mode,
  scope,
  focus,
  onFinish,
}) {
  const ready = source.ready
  const records = source.rows.map((m) => ({
    ...m,
    tasks: (m.taskIds || []).map((k) => m.tasks[k]),
    stored: true,
  }))
  const [error, setError] = useState(''),
    [saving, setSaving] = useState(false)
  const subIndex = sub.storageIndex ?? (project.subprojects || []).findIndex((s) => s.id === sub.id)
  const legacy = sub.meetings || []
  const parentPeople = new Map()
  for (const p of (project.members || []).slice(0, 50))
    if (p?.uid)
      parentPeople.set(p.uid, { uid: p.uid, name: p.name || p.englishName || 'Researcher', role: 'PM' })
  if (project.pl?.uid)
    parentPeople.set(project.pl.uid, {
      uid: project.pl.uid,
      name: project.pl.name || project.pl.englishName || 'Project Leader',
      role: 'PL',
    })
  const pi = project.pi?.uid ? project.pi : people.find((p) => p.uid?.startsWith('pi:'))
  if (pi?.uid) parentPeople.set(pi.uid, { uid: pi.uid, name: pi.name || '김현욱', role: 'PI' })
  const attendeePeople = [...parentPeople.values()].sort(
    (a, b) => ['PI', 'PL', 'PM'].indexOf(a.role) - ['PI', 'PL', 'PM'].indexOf(b.role),
  )
  const mayRegister =
    !preview &&
    (canManage ||
      (approvedMember &&
        (sub.participantIds || []).includes(userUid) &&
        (project.members || []).some((p) => p.uid === userUid)))
  const canOpenForm =
    mayRegister || Boolean(auth.currentUser?.emailVerified && isAdminEmail(auth.currentUser.email))
  const all = [...legacy, ...records]
  async function persist(next) {
    setError('')
    if (!mayRegister || !ready || saving || !auth.currentUser?.emailVerified) return false
    setSaving(true)
    try {
      const changed = next.meetings.find(
        (m) =>
          !all.some((x) => x.id === m.id) ||
          JSON.stringify(m) !== JSON.stringify(all.find((x) => x.id === m.id)),
      )
      if (!changed) return true
      const previous = all.find((x) => x.id === changed.id)
      if (previous && !previous.stored) {
        if (!canEdit) throw Error('기존 회의 기록은 PI만 수정할 수 있습니다. (Legacy meetings are PI-only.)')
        return await onSave({ ...sub, meetings: next.meetings.filter((m) => !m.stored) })
      }
      const ref = doc(db, 'research_projects', project.id, 'meeting_records', sub.id, 'meetings', changed.id)
      const uid = auth.currentUser.uid
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref)
        if (!previous) {
          if (snap.exists()) throw Error('이미 등록된 회의입니다. (Meeting already exists.)')
          if (changed.tasks.length > 10)
            throw Error('회의당 최대 10개 해결 과제 (Maximum 10 issues per meeting)')
          if (changed.attendeeIds.some((id) => !parentPeople.has(id)))
            throw Error(
              '핵심 프로젝트 참여자가 아닌 참석자가 포함되어 있습니다. (Attendees must belong to the project.)',
            )
          const tasks = Object.fromEntries(changed.tasks.map((t) => [t.id, t]))
          tx.set(ref, {
            title: changed.title,
            date: changed.date,
            notes: changed.notes,
            decisions: changed.decisions,
            attendeeIds: changed.attendeeIds,
            taskIds: changed.tasks.map((t) => t.id),
            tasks,
            subIndex,
            createdBy: uid,
            createdAt: serverTimestamp(),
            lastTaskId: '',
          })
        } else {
          if (!snap.exists()) throw Error('회의 기록이 변경되었습니다. (Meeting changed.)')
          const current = snap.data()
          const task = changed.tasks.find(
            (t) => JSON.stringify(t) !== JSON.stringify(previous.tasks.find((x) => x.id === t.id)),
          )
          if (
            !task ||
            JSON.stringify(current.tasks[task.id]) !==
              JSON.stringify(previous.tasks.find((t) => t.id === task.id))
          )
            throw Error(
              '다른 사용자가 수정했습니다. 새 기록을 확인하세요. (Concurrent update; refresh records.)',
            )
          const updates = [...(task.updates || [])]
          updates[updates.length - 1] = { ...updates[updates.length - 1], authorUid: uid }
          tx.update(ref, {
            tasks: { ...current.tasks, [task.id]: { ...task, updates } },
            lastTaskId: task.id,
            subIndex,
          })
        }
      })
      return true
    } catch (e) {
      setError(e.message || '저장 실패 (Save failed)')
      return false
    } finally {
      setSaving(false)
    }
  }
  return (
    <>
      <MeetingTracker
        sub={{ ...sub, meetings: all }}
        people={people}
        attendeePeople={attendeePeople}
        canEdit={mayRegister && ready}
        canRegister={canOpenForm}
        preview={preview}
        canManage={canManage}
        userUid={userUid}
        legacyEditable={canEdit}
        busy={busy || saving}
        onSave={persist}
        mode={mode}
        scope={scope}
        focus={focus}
        onFinish={onFinish}
      />
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {!preview && !ready && (
        <p className="text-xs text-slate-600">
          회의 저장 권한 및 Firebase 연결 확인 필요 (Check Firebase rules and connection).
        </p>
      )}
    </>
  )
}
