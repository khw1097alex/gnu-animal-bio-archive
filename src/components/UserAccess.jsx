import { useEffect, useState } from 'react'
import { collection, doc, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { db } from '../firebase'
export const FEATURES=[['dashboard','대시보드 (Dashboard)'],['members','연구실원 (Members)'],['projects','프로젝트 (Projects)'],['individual','개인성과관리 (Individual Performance)'],['performance','전체성과관리 (Laboratory Performance)'],['archive','연구 아카이브 (Research Archive)'],['ideas','콘텐츠 아이디어 (Content Ideas)'],['image','AI 이미지 (AI Images)']]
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
 return onSnapshot(doc(db,'lab_users',uid),s=>setRecord({uid,loaded:true,data:s.exists()?s.data():null,error:false}),()=>setRecord({uid,loaded:true,data:null,error:true}))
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
 catch{setError('등록 실패: 관리자에게 문의하세요. (Registration failed; contact the administrator.)')}finally{setBusy(false)}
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
function UserCard({record}){
 const [role,setRole]=useState(record.role==='PL'?'PL':'PM')
 const [grants,setGrants]=useState(record.permissions||{})
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 useEffect(()=>{setRole(record.role==='PL'?'PL':'PM');setGrants(record.permissions||{})},[record.role,record.permissions])
 async function save(status){setBusy(true);setError('');try{await updateDoc(doc(db,'lab_users',record.id),{status,role,permissions:Object.fromEntries(FEATURES.map(([k])=>[k,Boolean(grants[k])])),reviewedAt:serverTimestamp()})}catch{setError('저장 실패 (Save failed)')}finally{setBusy(false)}}
 const p=record.profile||{}
 return <article className={panel}><div className="flex gap-3 items-start">{typeof p.photo==='string'&&p.photo.startsWith('data:image/jpeg;base64,')&&<img src={p.photo} alt="프로필 (Profile)" className="h-16 w-16 rounded-lg object-cover"/>}<div><h2 className="font-bold">{p.name} / {p.englishName}</h2><p>{record.email}</p><p className="text-sm">{p.affiliation} / {p.englishAffiliation||p.affiliation} · {p.degree}</p><p className="text-sm">{p.researchArea} {p.englishResearchArea&&' / '+p.englishResearchArea}</p><p className="text-xs text-slate-600">개인정보 동의 (Privacy consent): {record.consentedAt?'완료 (Recorded)':'미기록 (Not recorded)'}</p><p className="text-sm">연구자번호 (Researcher ID): {p.researcherNumber||'—'} · ORCID: {p.orcid||'—'}</p><p className="font-medium">상태 (Status): {({pending:'승인 대기 (Pending)',active:'승인 (Approved)',suspended:'정지 (Suspended)',rejected:'거절 (Rejected)'})[record.status]||record.status}</p></div></div>
 <fieldset className="border-t border-[#E6DDD0] pt-4"><legend className="font-semibold">연구관리 역할 (Research Role)</legend><div className="grid gap-2 sm:grid-cols-2 mt-2">{['PL','PM'].map(r=><label key={r} className={'flex items-center gap-3 rounded-lg border p-3 '+(role===r?'bg-[#F3EBDD] border-[#A6864A]':'border-[#E6DDD0]')}><input type="radio" name={'role-'+record.id} value={r} checked={role===r} onChange={()=>{setRole(r);setGrants(defaults(r))}}/><span><b>{r}</b> · {ROLE_LABELS[r]}</span></label>)}</div><p className="text-xs text-slate-600 mt-2">PI는 기존 최고관리자 계정에만 부여됩니다. (PI is reserved for the existing owner account.)</p></fieldset>
 <fieldset><legend className="font-semibold">기능별 접근 권한 (Feature Access)</legend><div className="grid gap-2 sm:grid-cols-2 mt-2">{FEATURES.map(([k,label])=><label key={k} className={'flex gap-2 items-center rounded-lg border p-3 '+(grants[k]?'bg-[#F3EBDD] border-[#D8CBB5]':'border-[#E6DDD0]')}><input type="checkbox" checked={Boolean(grants[k])} onChange={e=>setGrants(g=>({...g,[k]:e.target.checked}))}/>{label}</label>)}</div></fieldset>
 <div className="flex flex-wrap gap-2"><button disabled={busy||!Object.values(grants).some(Boolean)} className={button} onClick={()=>save('active')}>승인 / 저장 (Approve / Save)</button><button disabled={busy} className="rounded-lg border px-3 py-2" onClick={()=>save('suspended')}>접속 정지 (Suspend)</button><button disabled={busy} className="rounded-lg border px-3 py-2" onClick={()=>save('rejected')}>거절 (Reject)</button></div>{error&&<p role="alert">{error}</p>}</article>
}
export function UserManagement(){
 const [records,setRecords]=useState([]);const [error,setError]=useState('');const [loading,setLoading]=useState(true)
 useEffect(()=>onSnapshot(collection(db,'lab_users'),s=>{setRecords(s.docs.map(d=>({...d.data(),id:d.id})));setLoading(false)},()=>{setError('권한 목록을 불러올 수 없습니다. (Cannot load access records.)');setLoading(false)}),[])
 return <section className="space-y-4"><h1 className="text-2xl font-bold text-[#8B6F3D]">사용자 권한관리 (User Management)</h1>{loading?<p>불러오는 중 (Loading)...</p>:error?<p role="alert">{error}</p>:records.length?records.map(r=><UserCard key={r.id} record={r}/>):<p>등록 요청 없음 (No registration requests)</p>}<div className={panel}><b>PI · {ROLE_LABELS.PI}</b><p className="text-sm text-slate-600">최고관리자 · 모든 기능 (Owner · All features)</p></div></section>
}
