import {useState,useEffect} from 'react'
import {onAuthStateChanged,getRedirectResult,signInWithPopup,signInWithRedirect,signOut} from 'firebase/auth'
import {doc,onSnapshot} from 'firebase/firestore'
import {auth,db,googleProvider} from './firebase'
import {Onboarding} from './components/Application'

const checking='접근 권한 확인 중 (Checking access…)'
const retry='권한을 확인할 수 없습니다. (Access check failed.)'
const login='로그인 (Sign in)'
const messages={
 pending:'가입 승인 대기 중 (Application pending)',
 rejected:'가입 신청이 거절되었습니다. (Application declined.)',
 suspended:'접근이 정지되었습니다. (Access suspended.)',
 graduated:'접근이 종료되었습니다. (Access closed.)'
}
async function workspace(user,signal,active){
 if(import.meta.env.DEV){
  const {isAdminEmail}=await import('./config/admin.js')
  if(!isAdminEmail(user.email)&&!active)return null
  return (await import('./App.jsx')).default
 }
 const token=await user.getIdToken()
 const response=await fetch('/api/workspace',{method:'POST',headers:{Authorization:'Bearer '+token},cache:'no-store',signal})
 if(response.status===403)return null
 if(!response.ok||!response.headers.get('content-type')?.includes('javascript'))throw Error()
 const code=(await response.text()).replace(/(["'])\.\/(\w[\w.-]*\.js)\1/g,(_,quote,file)=>JSON.stringify(new URL('/assets/'+file,location.origin).href))
 const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
 try{return (await import(/* @vite-ignore */ url)).default}finally{URL.revokeObjectURL(url)}
}
function Panel({children,logout}){
 return <main className="gold-login min-h-screen bg-slate-100 flex flex-col items-center justify-center gap-4 px-4 py-10 text-slate-800">
  <div className="max-w-2xl w-full text-center space-y-4">{children}</div>
  {logout&&<button type="button" onClick={logout} className="underline text-sm">로그아웃 (Sign out)</button>}
 </main>
}
function Session({user,logout}){
 const [member,M]=useState(null),[config,C]=useState(null),[result,R]=useState(null)
 useEffect(()=>{
  if(!user.emailVerified)return
  const listen=(path,set)=>onSnapshot(doc(db,...path),{includeMetadataChanges:true},s=>{
   set(s.metadata.fromCache||s.metadata.hasPendingWrites?null:{data:s.data()})
  },()=>set({error:true}))
  const off=[listen(['lab_users',user.uid],M),listen(['lab_config','access'],C)]
  return ()=>off.forEach(stop=>stop())
 },[user])
 const status=member?.data?.status
 const enabled=config?.data?.version===1
 const ready=!!member&&!!config&&!member.error&&!config.error
 const attempt=ready&&(!member.data||status==='active')
 useEffect(()=>{
  R(null)
  if(!attempt)return
  const ctrl=new AbortController()
  workspace(user,ctrl.signal,enabled&&status==='active').then(App=>{
   if(!ctrl.signal.aborted&&auth.currentUser?.uid===user.uid)R({App,status})
  }).catch(()=>{if(!ctrl.signal.aborted)R({error:true})})
  return ()=>ctrl.abort()
 },[attempt,user,status,enabled])
 const App=attempt&&result?.status===status&&result?.App
 useEffect(()=>{
  if(App)document.title='연구실 관리 (Lab Management)'
  return ()=>{document.title=login}
 },[App])
 if(App)return <App user={user} enabled={enabled} access={{loaded:true,data:member.data}} handleLogout={logout}/>
 const failed=member?.error||config?.error||result?.error||(attempt&&result&&!result.App&&(status==='active'||!enabled))
 return <Panel logout={logout}>
  {!user.emailVerified?<p>이메일 인증이 필요합니다. (Verify your email.)</p>:failed?<><p>{retry}</p><button onClick={()=>location.reload()}>다시 시도 (Retry)</button></>:!ready?<p>{checking}</p>:member.data&&status!=='active'?<p role="status">{Object.hasOwn(messages,status)?messages[status]:'접근 제한 (Restricted)'}</p>:!member.data&&result?.status===undefined&&result?.App===null&&enabled?<div className="text-left"><Onboarding user={user}/></div>:<p>{checking}</p>}
 </Panel>
}
export default function AccessGate(){
 const [user,U]=useState(undefined),[busy,B]=useState(false),[error,E]=useState(false)
 useEffect(()=>{
  getRedirectResult(auth).catch(()=>E(true))
  return onAuthStateChanged(auth,U,()=>{U(null);E(true)})
 },[])
 async function enter(){
  B(true);E(false)
  try{await signInWithPopup(auth,googleProvider)}
  catch(e){
   if(['auth/popup-blocked','auth/operation-not-supported-in-this-environment'].includes(e.code)){
    try{await signInWithRedirect(auth,googleProvider)}catch{E(true)}
   }else E(true)
  }finally{B(false)}
 }
 async function logout(){try{await signOut(auth)}catch{window.alert('로그아웃 실패 (Sign-out failed)')}}
 if(user)return <Session key={user.uid} user={user} logout={logout}/>
 return <Panel>{user===undefined?<p>{checking}</p>:<>
  <button type="button" className="gold-primary rounded-xl px-7 py-4 font-medium shadow-sm" disabled={busy} onClick={enter}>{busy?'로그인 중 (Signing in…)':'Google 로그인 (Sign in with Google)'}</button>
  {error&&<p role="alert">로그인에 실패했습니다. (Sign-in failed.)</p>}
 </>}</Panel>
}
