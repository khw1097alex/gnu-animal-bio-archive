import MeetingRecords from './MeetingRecords'
import DetailWorkspace from './DetailWorkspace'
import {useState} from 'react'
import {safeUrl} from '../services/performanceModel'
const panel='rounded-xl border border-[#E6DDD0] bg-white p-4 space-y-3'
const field='w-full rounded-lg border border-[#D8CBB5] bg-white p-2 text-sm'
const btn='rounded-lg bg-[#8B6F3D] px-3 py-2 text-sm text-white disabled:opacity-40'
const val=(f,k)=>String(f.get(k)||'').trim()
export default function SubprojectRecords({sub,project,people,tab,canEdit,canEditParticipants=canEdit,busy,onSave,meetingManage,meetingMember,meetingPreview,userUid}){
 const [error,setError]=useState('')
 const ids=sub.participantIds||[]
 async function add(e,key,make){e.preventDefault();const form=e.currentTarget;const f=new FormData(form);setError('');try{const record=make(f);if(record.url&&!safeUrl(record.url))throw Error('HTTP/HTTPS 링크를 입력하세요. (Use an HTTP/HTTPS URL.)');if(await onSave({...sub,[key]:[...(sub[key]||[]),{id:crypto.randomUUID(),...record}]}))form.reset()}catch(err){setError(err.message)}}
 return <section className={panel}>
 {tab==='team'&&<><h3 className="font-semibold">참여자 · 알림 (Team & Alerts)</h3><p className="text-xs text-slate-600">핵심 프로젝트 참여자 중 세부 프로젝트에 참여하는 연구자를 지정합니다. (Assign participants from the core project.)</p>{people.map(p=><label key={p.uid} className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={!canEditParticipants||busy} checked={ids.includes(p.uid)} onChange={e=>onSave({...sub,participantIds:e.target.checked?[...ids,p.uid]:ids.filter(x=>x!==p.uid)})}/>{p.name}</label>)}<h4 className="font-medium text-sm">공지사항 (Notices)</h4>{(sub.notices||[]).map(n=><div key={n.id} className="border-b border-slate-100 py-2 text-sm"><b>{n.title}</b><p className="text-xs text-slate-500">{n.date}</p><p className="whitespace-pre-wrap">{n.notes}</p></div>)}{canEdit&&<form className="space-y-2" onSubmit={e=>add(e,'notices',f=>({title:val(f,'title'),notes:val(f,'notes'),date:new Date().toISOString().slice(0,10)}))}><input required name="title" placeholder="공지 제목 (Notice Title)" className={field}/><textarea required name="notes" placeholder="공지 내용 (Notice)" className={field}/><button disabled={busy} className={btn}>공지 등록 (Post Notice)</button></form>}<p className="text-xs text-slate-500">프로젝트 내부 공지이며 자동 이메일 발송은 하지 않습니다. (In-app notices; no automatic email.)</p></>}
 {tab==='literature'&&<><DetailWorkspace key={sub.id+'-literature'} project={project} sub={sub} kind="literature" canEdit={canEdit} meetingManage={meetingManage} meetingMember={meetingMember} preview={meetingPreview} userUid={userUid}/><h3 className="font-semibold">문헌조사 (Literature)</h3>{(sub.literature||[]).map(r=><article key={r.id} className="border-b border-slate-100 py-2 text-sm"><b>{r.title}</b><p>{r.authors} · {r.year}</p><p className="whitespace-pre-wrap">{r.summary}</p>{safeUrl(r.url)&&<a href={r.url} target="_blank" rel="noreferrer" className="underline">문헌 열기 (Open)</a>}</article>)}{canEdit&&<form className="space-y-2" onSubmit={e=>add(e,'literature',f=>({title:val(f,'title'),authors:val(f,'authors'),year:val(f,'year'),summary:val(f,'summary'),url:val(f,'url')}))}><input required name="title" placeholder="문헌 제목 (Title)" className={field}/><input name="authors" placeholder="저자 (Authors)" className={field}/><input name="year" type="number" min="1900" max="2100" placeholder="출판연도 (Year)" className={field}/><textarea name="summary" placeholder="주요 내용 (Summary)" className={field}/><input name="url" type="url" placeholder="문헌 링크 (URL)" className={field}/><button disabled={busy} className={btn}>문헌 등록 (Add Literature)</button></form>}</>}
 {tab==='meetings'&&<><MeetingRecords project={project} sub={sub} people={people} canEdit={canEdit} canManage={meetingManage} approvedMember={meetingMember} preview={meetingPreview} userUid={userUid} busy={busy} onSave={onSave} schedule={<DetailWorkspace key={sub.id+'-meeting'} project={project} sub={sub} kind="meeting" canEdit={canEdit} meetingManage={meetingManage} meetingMember={meetingMember} preview={meetingPreview} userUid={userUid}/>}/></>}

 {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
 </section>
}

