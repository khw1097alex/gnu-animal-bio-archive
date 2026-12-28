import {useEffect,useRef,useState} from 'react'
import {doc,onSnapshot,runTransaction} from 'firebase/firestore'
import {db} from '../firebase'

export const validEmail=x=>typeof x==='string'&&x.length<=254&&/^[a-z0-9_%+-]+(?:\.[a-z0-9_%+-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i.test(x)
export const primary=m=>validEmail(m?.primaryEmail)?m.primaryEmail:m?.email
// Never replace the identity email on a project or an auth record.
export function useRecipients(people){
 const key=JSON.stringify([...new Set(people.map(p=>p?.uid).filter(id=>id&&!id.startsWith('pi:')))].sort())
 const [state,set]=useState({})
 useEffect(()=>{
  let live=true
  const ids=JSON.parse(key),values=new Map()
  const put=(id,address)=>{
   if(!live)return
   values.set(id,address)
   if(values.size===ids.length)set({key,values:new Map(values)})
  }
  const stops=ids.map(id=>onSnapshot(doc(db,'lab_delivery',id),{includeMetadataChanges:true},snap=>{
   if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)put(id,snap.data()?.email||'')
  },()=>put(id,null)))
  return ()=>{live=false;stops.forEach(stop=>stop())}
 },[key])
 const ready=key==='[]'||state.key===key
 const failed=ready&&key!=='[]'&&[...state.values.values()].includes(null)
 function address(p){
  const dest=ready&&key!=='[]'?state.values.get(p?.uid):''
  return (validEmail(dest)?dest:p?.email||'').trim().toLowerCase()
 }
 return {ready,failed,address}
}
export const deliveryWarning='대표 이메일을 확인하지 못한 경우 로그인 주소가 표시됩니다. 발송 전 주소를 확인하세요. (Check fallback login addresses before sending.)'

export async function saveProfile(user,record,profile,emails,primaryEmail){
 const ref=doc(db,'lab_users',user.uid)
 const route=doc(db,'lab_delivery',user.uid)
 await runTransaction(db,async tx=>{
  const old=(await tx.get(ref)).data()
  if(old?.status!=='active'||old.uid!==user.uid||old.email!==user.email)throw Error('승인된 계정을 확인하세요. (Check your account.)')
  if((old.profileRevision||0)!==(record.profileRevision||0))throw Error('다른 창에서 변경되었습니다. 닫고 다시 열어 주세요. (Reopen the latest profile.)')
  tx.update(ref,{profile,contactEmails:emails,primaryEmail,profileRevision:(old.profileRevision||0)+1})
  tx.set(route,{email:primaryEmail===user.email?'':primaryEmail})
 })
}

export function EmailFields({login,emails,update,selected,select,disabled}){
 const [value,setValue]=useState(''),[confirm,repeat]=useState(''),[error,warn]=useState('')
 function add(){
  const email=value.trim().toLowerCase()
  if(!validEmail(email))return warn('이메일 주소를 확인하세요. (Invalid email.)')
  if(email!==confirm.trim().toLowerCase())return warn('입력한 두 주소가 다릅니다. (Addresses do not match.)')
  if([login,...emails].some(x=>x.toLowerCase()===email))return warn('이미 등록된 이메일입니다. (Already added.)')
  if(emails.length>=3)return
  update([...emails,email]);select(email);setValue('');repeat('');warn('')
 }
 return <fieldset disabled={disabled} className="min-w-0 rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-3">
  <legend className="px-1 font-bold text-[#72582D]">대표 이메일 (Primary email)</legend>
  <p className="text-sm">공지·과제 알림·회의 초대를 받을 주소를 선택하세요. 로그인 계정은 유지됩니다. (Choose one delivery address. Your sign-in stays the same.)</p>
  {[login,...emails].map(email=><div key={email} className="flex flex-wrap gap-2 items-center rounded-lg bg-white p-3 border border-amber-100">
   <label className="flex flex-1 min-w-0 items-center gap-2 cursor-pointer"><input type="radio" name="delivery" checked={selected===email} onChange={()=>select(email)} className="accent-amber-700"/><span className="break-all text-sm">{email}{email===login&&<small className="block text-slate-500">로그인 계정 (Sign-in)</small>}</span></label>
   {selected===email&&<b className="text-xs text-[#72582D]">대표 (Primary)</b>}
   {email!==login&&<button type="button" className="text-sm text-red-700 p-1" onClick={()=>{update(emails.filter(x=>x!==email));if(selected===email)select(login)}}>삭제 (Remove)</button>}
  </div>)}
  {emails.length<3&&<div className="grid gap-2 sm:grid-cols-2">
   {[[value,setValue,'추가 이메일 (Add email)'],[confirm,repeat,'이메일 재입력 (Confirm email)']].map(([v,set,label])=><label key={label} className="min-w-0 text-sm">{label}<input name={label.startsWith("추가")?"draftEmail":"repeatEmail"} type="email" maxLength={254} autoComplete="off" className="block w-full min-w-0 rounded-lg border bg-white p-2" value={v} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();add()}}} onChange={e=>{set(e.target.value);warn('')}}/></label>)}
   <button type="button" className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-[#72582D]" onClick={add}>+ 추가 후 대표로 선택 (Add &amp; select)</button>
  </div>}
  {error&&<p role="alert" className="text-red-700 text-sm">{error}</p>}
  <p className="text-xs text-slate-600">본인 주소만 추가하세요. 추가 주소는 최대 3개이며 선택한 대표 주소는 발송 시 승인된 연구원에게 표시될 수 있습니다. 저장 후 적용됩니다. (Use your own addresses. Active members can see your primary address. Save to apply.)</p>
 </fieldset>
}

export function ProfileDialog({children,close}){
 const ref=useRef(null)
 useEffect(()=>{const d=ref.current;d.showModal();return ()=>d.close()},[])
 return <dialog ref={ref} aria-label="내 프로필 (My profile)" onCancel={close} className="m-auto w-[94vw] max-w-3xl max-h-[90dvh] rounded-2xl bg-white text-slate-900 backdrop:bg-black/40">
  <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white p-4"><b>내 프로필 (My profile)</b><button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={close}>닫기 (Close)</button></div>
  {children}
 </dialog>
}
