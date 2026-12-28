import {EmailFields,saveProfile} from './ContactSettings'
import {useState} from 'react'
import {doc,setDoc,serverTimestamp} from 'firebase/firestore'
import {db} from '../firebase'
const field='w-full workspace-field rounded-lg border border-[#D9DEE6] bg-white p-2'
const panel='workspace-card rounded-xl border border-[#E4E7EC] bg-white p-5 space-y-4'
const button='workspace-button rounded-lg bg-[#8B6F3D] px-4 py-2 text-white disabled:opacity-50'

function validOrcid(value){
 if(!value)return true
 if(!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(value))return false
 const digits=value.replaceAll('-','');let total=0
 for(const d of digits.slice(0,15))total=(total+Number(d))*2
 const check=(12-total%11)%11
 return digits[15]===(check===10?'X':String(check))
}
export function Onboarding({user,record=null}){
 const editing=!!record
 const [original,setOriginal]=useState(record)
 const [emails,update]=useState(record?.contactEmails||[])
 const [selected,select]=useState(record?.primaryEmail||user.email)
 const [saved,mark]=useState(false)
 const [photo,setPhoto]=useState(record?.profile?.photo||'')
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const [reading,setReading]=useState(false)
 async function readPhoto(e){
 const file=e.target.files?.[0];if(!editing)setPhoto('');setError('')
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
 if(!profile.name||!profile.englishName||!profile.affiliation||!profile.englishAffiliation||!profile.degree||!photo||(!editing&&!f.get('consent'))){setError('필수 항목과 사진을 확인하세요. (Complete required fields and photo.)');return}
 if(profile.researchArea&&!profile.englishResearchArea){setError('연구 분야 영문명을 입력하세요. (Enter the research area in English.)');return}
 if(!validOrcid(profile.orcid)){setError('ORCID 형식 또는 검증번호 오류 (Invalid ORCID)');return}
 if(editing){
  if(f.get('draftEmail')||f.get('repeatEmail'))return setError('주소 추가 버튼을 누르거나 이메일 입력란을 비우세요. (Add or clear the address.)')
  if(selected!==user.email&&selected!==record.primaryEmail&&!window.confirm(selected+'\n이 주소로 공지와 알림을 받으시겠습니까? (Use this address for notices?)'))return
  setBusy(true);mark(false)
  try{await saveProfile(user,original,{...profile,photo},emails,selected);setOriginal({...original,profileRevision:(original.profileRevision||0)+1});mark(true)}
  catch(err){setError(err.code?'저장 실패 · 계정 상태와 Firestore 프로필 규칙을 확인하세요. (Check membership and profile rules.)':err.message)}
  finally{setBusy(false)}
  return
 }
 setBusy(true)
 try{await setDoc(doc(db,'lab_users',user.uid),{uid:user.uid,email:user.email,profile:{...profile,photo},status:'pending',role:'PM',permissions:{},consentVersion:1,consentedAt:serverTimestamp(),createdAt:serverTimestamp()})}
 catch{setError('가입 신청을 저장하지 못했습니다. (Application could not be saved.)')}finally{setBusy(false)}
 }
 return <><form className={panel} onChange={()=>mark(false)} onSubmit={submit}>{editing?<EmailFields login={user.email} emails={emails} update={x=>{mark(false);update(x)}} selected={selected} select={select} disabled={busy}/>:<><h1 className="text-2xl font-bold text-[#8B6F3D]">연구자 등록 (Researcher Registration)</h1><p>개인정보를 작성한 후 연구책임자에게 승인을 요청하세요. (Complete your profile and request PI approval.)</p><p className="text-sm">Google 이메일 (Google Email): {user.email}</p><p className="text-xs text-slate-600">한글명이 없는 경우 원어 또는 영문명을 입력하세요. (If no Korean name exists, use your original or English name.)</p></>}
 <div className="grid gap-3 sm:grid-cols-2">
 { [['name','성명 (Full Name)',true],['englishName','영문 성명 (English Name)',true],['affiliation','소속기관 (Affiliation)',true],['englishAffiliation','소속기관 영문명 (English Affiliation)',true]].map(([key,label,required])=><label key={key}>{label}{required?' *':''}<input className={field} name={key} required={required} maxLength={key==='orcid'?19:200} defaultValue={record?.profile?.[key]??(key==='englishName'?user.displayName||'':'')} placeholder={key==='orcid'?'0000-0000-0000-0000':undefined}/></label>)}
 <label>소속 과정 (Position) *<select name="degree" defaultValue={record?.profile?.degree||""} required className={field}><option value="">선택 (Select)</option>{['석사과정 (Master’s)','박사과정 (PhD)','학부연구생 (Undergraduate)','연구원 (Researcher)','교원 (Faculty)','외부 공동연구자 (Collaborator)'].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>프로필 사진 (Profile Photo) *<input className={field} type="file" accept="image/jpeg,image/png,image/webp" onChange={readPhoto} required={!editing}/></label></div>
 {photo&&<img src={photo} alt="프로필 미리보기 (Profile preview)" className="h-24 w-24 rounded-lg object-cover"/>}
 <details><summary className="cursor-pointer">선택 정보 · 연구 분야 및 연구자 번호 (Optional)</summary>
 <div className="grid gap-3 sm:grid-cols-2">
 { [['researchArea','연구 분야 (Research Area)',false],['englishResearchArea','연구 분야 영문명 (Research Area in English)',false],['researcherNumber','국가연구자번호 (National Researcher ID)',false],['orcid','ORCID iD',false]].map(([key,label,required])=><label key={key}>{label}{required?' *':''}<input className={field} name={key} required={required} maxLength={key==='orcid'?19:200} defaultValue={record?.profile?.[key]??(key==='englishName'?user.displayName||'':'')} placeholder={key==='orcid'?'0000-0000-0000-0000':undefined}/></label>)}
 </div>
 <p className="text-sm text-slate-600">국가연구자번호 및 ORCID는 보유한 경우 입력하세요. (Enter researcher identifiers if available.)</p></details>
 {!editing&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" name="consent" required/>접근 승인 및 연구실원 관리를 위해 위 개인정보를 수집·이용하는 데 동의합니다. 본인과 연구책임자만 조회할 수 있습니다. 필수 항목의 동의를 거부하면 가입 신청을 완료할 수 없습니다. (I consent to the collection and use of the above profile information for access approval and laboratory administration. Only I and the PI may view it. Refusing required consent prevents registration.)</label>}
 {error&&<p role="alert" className="text-red-700">{error}</p>}<button className={button} disabled={busy||reading}>{editing?(busy?'저장 중… (Saving…)':'변경 저장 (Save changes)'):'연구책임자 승인 요청 (Request PI Approval)'}</button>{saved&&<p role="status" className="text-emerald-800 break-all">저장 완료 (Saved) · {selected}</p>}</form></>
}

