import { useEffect, useState } from 'react'
import { collection, doc, onSnapshot, serverTimestamp, setDoc, updateDoc, runTransaction } from 'firebase/firestore'
import { db, auth } from '../firebase'
import { isAdminEmail } from '../config/admin'
export const FEATURES=[['dashboard','대시보드 (Dashboard)'],['members','연구실원 (Members)'],['projects','핵심 프로젝트 (Core Projects)'],['individual','개인성과관리 (Individual Performance)'],['performance','전체성과관리 (Laboratory Performance)'],['archive','연구 아카이브 (Research Archive)'],['ideas','콘텐츠 아이디어 (Content Ideas)'],['image','AI 이미지 (AI Images)']]
export const ROLE_LABELS={PI:'연구책임자 (Principal Investigator)',PL:'연구관리자 (Project Leader)',PM:'연구원 (Project Member)'}
const defaults=role=>Object.fromEntries(FEATURES.map(([k])=>[k,(role==='PL'?['dashboard','members','projects','individual','performance','archive']:['dashboard','projects','individual','archive']).includes(k)]))
const field='w-full rounded-lg border border-[#D8CBB5] bg-white p-2'
const panel='rounded-xl border border-[#E6DDD0] bg-white p-5 space-y-4'
const button='rounded-lg bg-[#8B6F3D] px-4 py-2 text-white disabled:opacity-50'
const steps=[['Google 로그인','Google Sign-in','Google 계정으로 본인 확인','Verify your identity with Google.'],['개인정보 작성 및 동의','Profile & Consent','사진과 연구자 정보를 입력하고 개인정보 이용에 동의','Complete your profile and consent to data use.'],['연구책임자 승인','PI Approval','PI가 신청 내용을 검토하고 역할 및 접근 권한을 부여','The PI reviews your request and assigns access permissions.']]
export function SignupWorkflow({step=1}){
 return <section className="rounded-xl border border-[#E6DDD0] bg-white p-6 sm:p-8 space-y-5"><div><p className="text-xs tracking-widest font-semibold text-[#8B6F3D]">MEMBERSHIP / REGISTRATION</p><h1 className="mt-2 text-2xl font-semibold text-[#2E2A26]">가입 신청 절차</h1><p lang="en" className="text-sm text-slate-600">Membership Application Workflow</p></div><ol className="grid gap-4 md:grid-cols-3">{steps.map(([ko,en,desc,eng],i)=><li key={en} aria-current={step===i+1?'step':undefined} className={'rounded-lg border p-4 space-y-2 '+(step===i+1?'border-[#A6864A] bg-[#F3EBDD]':'border-[#E6DDD0]')}><span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#F3EBDD] text-[#8B6F3D] font-semibold">{step>i+1?'✓':String(i+1).padStart(2,'0')}</span><h2 className="font-semibold">{ko}</h2><p lang="en" className="text-sm text-[#8B6F3D]">{en}</p><p className="text-sm">{desc}</p><p lang="en" className="text-xs text-slate-600">{eng}</p><p className="text-xs font-medium text-[#8B6F3D]">{step>i+1?'완료 (Completed)':step===i+1?'현재 단계 (Current step)':'예정 (Upcoming)'}</p></li>)}</ol><p className="text-sm text-slate-600">연구책임자 승인 후 허용된 기능을 이용할 수 있습니다. (Access is available only after PI approval.)</p></section>
}
export function SignupStatus({status}){
 const messages={pending:['신청 완료 · 연구책임자 승인 대기','Application submitted · Awaiting PI approval','신청 내용이 저장되었습니다. 승인 후 허용된 메뉴가 자동으로 표시됩니다.','Your application has been saved. Authorized menus will appear after approval.'],rejected:['가입 신청 거절','Application declined','연구책임자에게 문의하세요.','Please contact the PI.'],suspended:['접근 권한 정지','Access suspended','연구책임자에게 문의하세요.','Please contact the PI.']}
 const m=messages[status]||messages.pending
 return <><SignupWorkflow step={3}/><section className={panel} role="status"><h2 className="text-xl font-semibold">{m[0]}</h2><p lang="en" className="text-sm text-[#8B6F3D]">{m[1]}</p><p>{m[2]}</p><p lang="en" className="text-sm text-slate-600">{m[3]}</p></section></>
}
export function useAccess(user,isAdmin){
 const [record,setRecord]=useState({uid:null,loaded:false,data:null,error:false})
 useEffect(()=>{
 if(!user||isAdmin)return
 const uid=user.uid
 return onSnapshot(doc(db,'lab_users',uid),{includeMetadataChanges:true},s=>setRecord({uid,loaded:!s.metadata.fromCache,data:!s.metadata.fromCache&&s.exists()?s.data():null,error:false}),()=>setRecord({uid,loaded:true,data:null,error:true}))
 },[user?.uid,isAdmin])
 return record.uid===user?.uid?record:{loaded:false,data:null,error:false}
}
function validOrcid(value){
 if(!value)return true
 if(!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(value))return false
 const digits=value.replaceAll('-','');let total=0
 for(const d of digits.slice(0,15))total=(total+Number(d))*2
 const check=(12-total%11)%11
 return digits[15]===(check===10?'X':String(check))
}
export function Onboarding({user}){
 const [photo,setPhoto]=useState('')
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const [reading,setReading]=useState(false)
 async function readPhoto(e){
 const file=e.target.files?.[0];setPhoto('');setError('')
 if(!file)return
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>2000000){setError('JPG/PNG/WebP, 최대 2 MB (Maximum 2 MB)');return}
 setReading(true)
 try{
 const bitmap=await createImageBitmap(file);const scale=Math.min(1,320/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();setPhoto(canvas.toDataURL('image/jpeg',0.8))
 }catch{setError('사진 처리 실패 (Photo processing failed)')}finally{setReading(false)}
 }
 async function submit(e){
 e.preventDefault();setError('');const f=new FormData(e.currentTarget)
 const profile=Object.fromEntries(['name','englishName','affiliation','englishAffiliation','degree','researchArea','englishResearchArea','researcherNumber','orcid'].map(k=>[k,String(f.get(k)||'').trim()]))
 if(!profile.name||!profile.englishName||!profile.affiliation||!profile.englishAffiliation||!profile.degree||!photo||!f.get('consent')){setError('필수 항목과 사진을 확인하세요. (Complete required fields and photo.)');return}
 if(profile.researchArea&&!profile.englishResearchArea){setError('연구 분야 영문명을 입력하세요. (Enter the research area in English.)');return}
 if(!validOrcid(profile.orcid)){setError('ORCID 형식 또는 검증번호 오류 (Invalid ORCID)');return}
 setBusy(true)
 try{await setDoc(doc(db,'lab_users',user.uid),{uid:user.uid,email:user.email,profile:{...profile,photo},status:'pending',role:'PM',permissions:{},consentVersion:1,consentedAt:serverTimestamp(),createdAt:serverTimestamp()})}
 catch(e){setError('가입 신청 저장 실패 (Application save failed): '+(e.code||e.message||'Unknown error')+' · Firebase 접근 설정 및 보안 규칙을 확인하세요.')}finally{setBusy(false)}
 }
 return <><SignupWorkflow step={2}/><form className={panel} onSubmit={submit}><h1 className="text-2xl font-bold text-[#8B6F3D]">연구자 등록 (Researcher Registration)</h1><p>개인정보를 작성한 후 연구책임자에게 승인을 요청하세요. (Complete your profile and request PI approval.)</p><p className="text-sm">Google 이메일 (Google Email): {user.email}</p><p className="text-xs text-slate-600">한글명이 없는 경우 원어 또는 영문명을 입력하세요. (If no Korean name exists, use your original or English name.)</p>
 <div className="grid gap-3 sm:grid-cols-2">
 { [['name','성명 (Full Name)',true],['englishName','영문 성명 (English Name)',true],['affiliation','소속기관 (Affiliation)',true],['englishAffiliation','소속기관 영문명 (English Affiliation)',true],['researchArea','연구 분야 (Research Area)',false],['englishResearchArea','연구 분야 영문명 (Research Area in English)',false],['researcherNumber','국가연구자번호 (National Researcher ID)',false],['orcid','ORCID iD',false]].map(([key,label,required])=><label key={key}>{label}{required?' *':''}<input className={field} name={key} required={required} maxLength={key==='orcid'?19:200} defaultValue={key==='englishName'?user.displayName||'':''} placeholder={key==='orcid'?'0000-0000-0000-0000':undefined}/></label>)}
 <label>소속 과정 (Position) *<select name="degree" required className={field}><option value="">선택 (Select)</option>{['석사과정 (Master’s)','박사과정 (PhD)','학부연구생 (Undergraduate)','연구원 (Researcher)','교원 (Faculty)','외부 공동연구자 (Collaborator)'].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>프로필 사진 (Profile Photo) *<input className={field} type="file" accept="image/jpeg,image/png,image/webp" onChange={readPhoto} required/></label></div>
 {photo&&<img src={photo} alt="프로필 미리보기 (Profile preview)" className="h-24 w-24 rounded-lg object-cover"/>}
 <p className="text-sm text-slate-600">국가연구자번호 및 ORCID는 보유한 경우 입력하세요. (Enter researcher identifiers if available.)</p>
 <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="consent" required/>접근 승인 및 연구실원 관리를 위해 위 개인정보를 수집·이용하는 데 동의합니다. 본인과 연구책임자만 조회할 수 있습니다. 필수 항목의 동의를 거부하면 가입 신청을 완료할 수 없습니다. (I consent to the collection and use of the above profile information for access approval and laboratory administration. Only I and the PI may view it. Refusing required consent prevents registration.)</label>
 {error&&<p role="alert" className="text-red-700">{error}</p>}<button className={button} disabled={busy||reading}>연구책임자 승인 요청 (Request PI Approval)</button></form></>
}
function RemoveMemberButton({record,enabled}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 async function remove(){
  const user=auth.currentUser
  if(!enabled||busy||!user?.emailVerified||!isAdminEmail(user.email)||record.uid===user.uid||isAdminEmail(record.email))return
  const name=record.profile?.name||record.email
  if(!window.confirm(name+' 연구실원의 가입 정보를 삭제하시겠습니까? 기존 연구성과·회의록은 유지됩니다. 동일 Google 계정으로 재가입 후 승인되면 과거 프로젝트 배정이 다시 연결될 수 있습니다. (Remove membership? Existing research records are retained. Reapproval may restore previous assignments.)'))return
  setBusy(true);setError('')
  try{await runTransaction(db,async tx=>{const ref=doc(db,'lab_users',record.uid||record.id),snap=await tx.get(ref);if(!snap.exists())return;const data=snap.data();if(data.uid===user.uid||isAdminEmail(data.email)||data.role==='PI')throw Error('PI 계정은 삭제할 수 없습니다. (PI is protected.)');tx.delete(ref)})}catch(e){setError('삭제 실패 (Removal failed): '+(e.code||e.message))}finally{setBusy(false)}
 }
 if(record.role==='PI'||isAdminEmail(record.email))return null
 return <div><button type="button" disabled={!enabled||busy} className="rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-40" onClick={remove}>{busy?'삭제 중 (Removing)...':'연구실원 삭제 (Remove Member)'}</button>{error&&<p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}</div>
}
function UserCard({record,enabled}){
 const [role,setRole]=useState(record.role==='PL'?'PL':'PM')
 const [grants,setGrants]=useState(record.status==='pending'&&!Object.keys(record.permissions||{}).length?defaults(record.role):record.permissions||{})
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 useEffect(()=>{setRole(record.role==='PL'?'PL':'PM');setGrants(record.status==='pending'&&!Object.keys(record.permissions||{}).length?defaults(record.role):record.permissions||{})},[record.role,record.permissions,record.status])
 async function save(status){if(!enabled)return;if(status!=='active'&&!window.confirm(status==='rejected'?'가입 신청을 거절하시겠습니까? (Reject this application?)':'접근을 정지하시겠습니까? (Suspend access?)'))return;setBusy(true);setError('');try{await updateDoc(doc(db,'lab_users',record.id),{status,role,permissions:Object.fromEntries(FEATURES.map(([k])=>[k,Boolean(grants[k])])),reviewedAt:serverTimestamp()})}catch{setError('저장 실패 (Save failed)')}finally{setBusy(false)}}
 const p=record.profile||{}
 return <article className={panel}><div className="flex gap-3 items-start">{typeof p.photo==='string'&&p.photo.startsWith('data:image/jpeg;base64,')&&<img src={p.photo} alt="프로필 (Profile)" className="h-16 w-16 rounded-lg object-cover"/>}<div><h2 className="font-bold">{p.name} / {p.englishName}</h2><p>{record.email}</p><p className="text-sm">{p.affiliation} / {p.englishAffiliation||p.affiliation} · {p.degree}</p><p className="text-sm">{p.researchArea} {p.englishResearchArea&&' / '+p.englishResearchArea}</p><p className="text-xs text-slate-600">개인정보 동의 (Privacy consent): {record.consentedAt?'완료 (Recorded)':'미기록 (Not recorded)'}</p><p className="text-sm">연구자번호 (Researcher ID): {p.researcherNumber||'—'} · ORCID: {p.orcid||'—'}</p><p className="font-medium">신청일 (Applied): {record.createdAt?.toDate?.().toLocaleString('ko-KR')||'—'}</p><p className="font-medium">상태 (Status): {({pending:'승인 대기 (Pending)',active:'승인 (Approved)',suspended:'정지 (Suspended)',rejected:'거절 (Rejected)'})[record.status]||record.status}</p></div></div>
 <fieldset className="border-t border-[#E6DDD0] pt-4"><legend className="font-semibold">연구관리 역할 (Research Role)</legend><div className="grid gap-2 sm:grid-cols-2 mt-2">{['PL','PM'].map(r=><label key={r} className={'flex items-center gap-3 rounded-lg border p-3 '+(role===r?'bg-[#F3EBDD] border-[#A6864A]':'border-[#E6DDD0]')}><input type="radio" name={'role-'+record.id} value={r} checked={role===r} onChange={()=>{setRole(r);setGrants(defaults(r))}}/><span><b>{r}</b> · {ROLE_LABELS[r]}</span></label>)}</div><p className="text-xs text-slate-600 mt-2">PI는 기존 최고관리자 계정에만 부여됩니다. (PI is reserved for the existing owner account.)</p></fieldset>
 <fieldset><legend className="font-semibold">기능별 접근 권한 (Feature Access)</legend><div className="grid gap-2 sm:grid-cols-2 mt-2">{FEATURES.map(([k,label])=><label key={k} className={'flex gap-2 items-center rounded-lg border p-3 '+(grants[k]?'bg-[#F3EBDD] border-[#D8CBB5]':'border-[#E6DDD0]')}><input type="checkbox" checked={Boolean(grants[k])} onChange={e=>setGrants(g=>({...g,[k]:e.target.checked}))}/>{label}</label>)}</div></fieldset>
 <div className="flex flex-wrap gap-2"><button disabled={!enabled||busy||!record.consentedAt||!Object.values(grants).some(Boolean)} className={button} onClick={()=>save('active')}>{record.status==='active'?'권한 변경 저장 (Save Access)':'승인 및 연구실원 등록 (Approve & Register)'}</button><button disabled={!enabled||busy} className="rounded-lg border px-3 py-2" onClick={()=>save('suspended')}>접속 정지 (Suspend)</button><button disabled={busy} className="rounded-lg border px-3 py-2" onClick={()=>save('rejected')}>거절 (Reject)</button></div><RemoveMemberButton record={record} enabled={enabled}/>{error&&<p role="alert">{error}</p>}</article>
}
const statusNames={pending:'승인 대기 (Pending)',active:'승인 완료 (Approved)',suspended:'접근 정지 (Suspended)',rejected:'거절 (Rejected)'}
function useMemberRecords(enabled){
 const [state,setState]=useState({records:[],loading:true,error:''})
 useEffect(()=>{setState({records:[],loading:true,error:''});if(!enabled)return
 return onSnapshot(collection(db,'lab_users'),{includeMetadataChanges:true},s=>{if(!s.metadata.fromCache)setState({records:s.docs.map(d=>({...d.data(),id:d.id})),loading:false,error:''})},e=>setState({records:[],loading:false,error:'연구실원 목록 조회 실패 (Member directory unavailable): '+e.message}))
 },[enabled])
 return state
}
export function UserManagement({enabled}){
 const {records,loading,error}=useMemberRecords(true)
 const [filter,setFilter]=useState('all'),[search,setSearch]=useState('')
 const matches=records.filter(r=>(filter==='all'||r.status===filter)&&[r.profile?.name,r.profile?.englishName,r.email,r.profile?.affiliation].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
 return <section className="space-y-4"><div><h1 className="text-2xl font-bold text-[#72582D]">연구실원 승인관리</h1><p className="text-sm text-slate-600">Membership Approval · PI Only</p></div>
 {!enabled&&<p role="status" className="rounded-lg border border-[#D8CBB5] bg-[#FAF8F3] p-3 text-sm">승인 저장 및 학생 가입에는 Firebase 접근 설정 활성화가 필요합니다. (Activate Firebase access before registration.)</p>}
 <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{Object.entries(statusNames).map(([k,v])=><button key={k} type="button" onClick={()=>setFilter(k)} className={'rounded-lg border p-3 text-left '+(filter===k?'border-[#A6864A] bg-[#F3EBDD]':'border-[#E6DDD0] bg-white')}><p className="text-xs">{v}</p><p className="text-2xl font-semibold text-[#72582D]">{records.filter(r=>r.status===k).length}</p></button>)}</div>
 <div className="flex flex-wrap gap-2"><input value={search} onChange={e=>setSearch(e.target.value)} className={field+' flex-1'} placeholder="이름, 이메일, 소속 검색 (Search name, email, affiliation)"/><select value={filter} onChange={e=>setFilter(e.target.value)} className="rounded-lg border border-[#D8CBB5] p-2"><option value="all">전체 신청자 (All Applicants)</option>{Object.entries(statusNames).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div>
 {loading?<p>불러오는 중 (Loading)...</p>:error?<p role="alert">{error}</p>:matches.length?[...matches].sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending')||((b.createdAt?.seconds||0)-(a.createdAt?.seconds||0))).map(r=><UserCard key={r.id} record={r} enabled={enabled}/>):<div className={panel}><p>{records.length?'검색 조건에 해당하는 신청자가 없습니다. (No matching applications.)':'저장된 가입 신청이 없습니다. (No saved applications.)'}</p><p className="text-sm text-slate-600">Google 로그인만으로는 가입 신청이 완료되지 않습니다. 학생이 프로필 및 사진을 입력하고 승인 요청을 제출해야 합니다. (Students must submit their profile and request approval after Google sign-in.)</p>{records.length>0&&<button type="button" className={button} onClick={()=>{setFilter('all');setSearch('')}}>전체 신청자 보기 (Show All)</button>}</div>}
 <p className="text-xs text-slate-600">승인하면 동일한 Google UID의 계정이 연구실원 및 핵심 프로젝트 참여자 선택 목록에 연결됩니다. (Approval links the Google UID to membership and eligible project assignments.)</p></section>
}
export function ApprovedMembers({isAdmin,user,ownRecord,enabled,onManage}){
 const {records,loading,error}=useMemberRecords(Boolean(isAdmin))
 const list=isAdmin?records.filter(r=>r.status==='active'):ownRecord?.status==='active'?[ownRecord]:[]
 return <section className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-bold text-[#72582D]">연구실원</h1><p className="text-sm text-slate-600">Approved Members</p></div>{isAdmin&&<button className={button} onClick={onManage}>연구실원 승인관리 (Membership Approval)</button>}</div>
 {isAdmin&&<div className={panel}><b>김현욱 (Hyun-Wook Kim) · PI</b><p className="text-sm text-slate-600">연구책임자 (Principal Investigator)</p></div>}
 {!isAdmin&&<p className="text-xs text-slate-600">개인정보 보호를 위해 본인의 등록 정보만 표시됩니다. (Only your own profile is displayed.)</p>}
 {!enabled&&<p>승인 시스템 활성화 필요 (Access activation required).</p>}
 {isAdmin&&loading?<p>불러오는 중 (Loading)...</p>:error?<p role="alert">{error}</p>:<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{list.map(r=><article key={r.uid} className={panel}><div className="flex items-start gap-3">{r.profile?.photo?.startsWith('data:image/jpeg;base64,')&&<img className="h-16 w-16 rounded-lg object-cover" src={r.profile.photo} alt="프로필 (Profile)"/>}<div className="min-w-0 break-words"><b>{r.profile?.name} / {r.profile?.englishName}</b><p className="text-sm">{r.role} · {ROLE_LABELS[r.role]}</p><p className="text-sm">{r.profile?.degree}</p></div></div><p className="text-sm break-words">{r.email}</p><p className="text-sm">{r.profile?.affiliation} / {r.profile?.englishAffiliation}</p><p className="text-sm">{r.profile?.researchArea} {r.profile?.englishResearchArea}</p>{isAdmin&&<RemoveMemberButton record={r} enabled={enabled}/>}</article>)}</div>}
 {!loading&&!list.length&&<p className="text-sm text-slate-600">승인된 연구실원이 없습니다. (No approved members.)</p>}</section>
}
