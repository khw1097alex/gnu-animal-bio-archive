import {collection,doc,query,where,onSnapshot,getDocsFromServer,runTransaction,serverTimestamp} from 'firebase/firestore'
import {db,auth} from '../firebase'
import {isAdminEmail} from '../config/admin'
const COL='research_core_projects'
const coreRef=id=>doc(db,COL,id)
const subRef=(id,sid)=>doc(db,COL,id,'detailed_projects',sid)
const outputRef=(id,sid,oid)=>doc(db,COL,id,'detailed_projects',sid,'outputs',oid)
export const CORE_FLAGS={createSub:'세부 프로젝트 등록 (Create detailed projects)',coreRecords:'핵심 연구기록 관리 (Core research records)'}
export const DETAIL_FLAGS={design:'실험기획 수정 (Experimental design)',literature:'문헌 등록·수정 (Literature)',notices:'공지 관리 (Notices)',meetings:'회의 등록 (Meetings)',tasks:'해결 과제 관리 (Tasks)',progress:'본인 해결 과제 진행 등록 (Own task progress)',results:'연구 결과 공유 (Results)',outputs:'연구성과 등록·수정 (Outputs)'}
export function scopeGrant(role,kind,defaults=false){
 const flags=kind==='core'?CORE_FLAGS:DETAIL_FLAGS
 return {role,...Object.fromEntries(Object.keys(flags).map(k=>[k,defaults&&(role==='PL'||(kind!=='core'&&['literature','meetings','progress','outputs'].includes(k)))]))}
}
export const grantFor=(p,uid)=>p?.access?.[uid]||null
export const canScope=(p,uid,flag)=>grantFor(p,uid)?.[flag]===true
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'&&typeof v.toJSON!=='function'&&Object.getPrototypeOf(v)===Object.prototype?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b))
const roster=p=>[p.pl,...(p.members||[])].filter(x=>x?.uid)
const clean=(obj,keys)=>Object.fromEntries(Object.entries(obj).filter(([k,v])=>!keys.includes(k)&&v!==undefined))
const coreData=p=>clean(p,['id','subprojects','scopeVersion','revision','access','accessUids'])
const subData=s=>clean(s,['outputs','revision','access','accessUids'])
function reconcileCore(p,old={},defaults=false){
 return Object.fromEntries(roster(p).map(person=>{const role=p.pl?.uid===person.uid?'PL':'PM';const prior=old[person.uid];return [person.uid,prior?{...scopeGrant(role,'core'),...prior,role}:scopeGrant(role,'core',defaults)]}))
}
function reconcileDetail(s,p,old={},defaults=false){
 const eligible=new Set(p.accessUids||[])
 return Object.fromEntries((s.participantIds||[]).filter(uid=>eligible.has(uid)).map(uid=>[uid,old[uid]||scopeGrant('PM','detail',defaults)]))
}
export function subscribeScopedProjects(uid,admin,onData,onError){
 const roots=new Map(),subs=new Map(),outputs=new Map(),rootReady={value:false};let stopped=false
 const emit=()=>{if(stopped||!rootReady.value)return;const result=[];for(const [id,p] of roots){const group=subs.get(id);if(!group?.ready)return;const children=[];for(const [sid,s] of group.rows){const out=outputs.get(id+'/'+sid);if(!out?.ready)return;children.push({...s,outputs:out.rows})}result.push({...p,scopeVersion:2,subprojects:children})}onData(result.sort((a,b)=>Number(b.createdAt?.seconds||0)-Number(a.createdAt?.seconds||0)))}
 const fail=e=>{if(!stopped){onData([]);onError(e.message||String(e))}}
 const dropSub=(id,sid)=>{const k=id+'/'+sid;outputs.get(k)?.stop?.();outputs.delete(k)}
 const dropCore=id=>{const entry=subs.get(id);entry?.stop?.();if(entry)for(const sid of entry.rows.keys())dropSub(id,sid);subs.delete(id)}
 const listenOutputs=(id,sid)=>{const k=id+'/'+sid;if(outputs.has(k))return;const entry={ready:false,rows:[],stop:null};outputs.set(k,entry);entry.stop=onSnapshot(collection(db,COL,id,'detailed_projects',sid,'outputs'),{includeMetadataChanges:true},snap=>{if(snap.metadata.fromCache||outputs.get(k)!==entry)return;entry.rows=snap.docs.map(d=>({...d.data(),id:d.id}));entry.ready=true;emit()},fail)}
 const listenSubs=id=>{if(subs.has(id))return;const entry={ready:false,rows:new Map(),stop:null};subs.set(id,entry);const c=collection(db,COL,id,'detailed_projects'),q=admin?c:query(c,where('accessUids','array-contains',uid));entry.stop=onSnapshot(q,{includeMetadataChanges:true},snap=>{if(snap.metadata.fromCache||subs.get(id)!==entry)return;const next=new Map(snap.docs.map(d=>[d.id,{...d.data(),id:d.id}]));for(const sid of entry.rows.keys())if(!next.has(sid))dropSub(id,sid);entry.rows=next;for(const sid of next.keys())listenOutputs(id,sid);entry.ready=true;emit()},fail)}
 const c=collection(db,COL),q=admin?c:query(c,where('accessUids','array-contains',uid))
 const stop=onSnapshot(q,{includeMetadataChanges:true},snap=>{if(snap.metadata.fromCache)return;const next=new Map(snap.docs.map(d=>[d.id,{...d.data(),id:d.id}]));for(const id of roots.keys())if(!next.has(id)){dropCore(id);roots.delete(id)}for(const [id,p] of next){roots.set(id,p);listenSubs(id)}rootReady.value=true;emit()},fail)
 return ()=>{stopped=true;stop();for(const id of subs.keys())dropCore(id)}
}
export async function migrateLegacyProjects(onProgress){
 if(!auth.currentUser?.emailVerified||!isAdminEmail(auth.currentUser.email))throw Error('PI only')
 const legacy=await getDocsFromServer(collection(db,'research_projects'));let done=0
 for(const d of legacy.docs){
  await runTransaction(db,async tx=>{
   const marker=await tx.get(doc(db,'lab_config','projectAccess'))
   if(marker.data()?.state!=='staging'||marker.data()?.version!==2)throw Error('Migration requires staging mode')
   const source=await tx.get(d.ref),target=await tx.get(coreRef(d.id))
   if(!source.exists())throw Error('Source project disappeared')
   if(target.exists())return
   const p=source.data(),children=p.subprojects||[]
   if(1+children.length+children.reduce((n,s)=>n+(s.outputs||[]).length,0)>450)throw Error('Too many records for atomic migration: '+d.id)
   if(new Set(children.map(s=>s.id)).size!==children.length||children.some(s=>typeof s.id!=='string'||!s.id||s.id.includes('/')||new Set((s.outputs||[]).map(o=>o.id)).size!==(s.outputs||[]).length||(s.outputs||[]).some(o=>typeof o.id!=='string'||!o.id||o.id.includes('/'))))throw Error('Invalid or duplicate record IDs: '+d.id)
   const access=reconcileCore(p),root={...coreData(p),access,accessUids:Object.keys(access),revision:0,migratedFrom:d.id}
   tx.set(coreRef(d.id),root)
   for(const s of children){const grants=reconcileDetail(s,root);tx.set(subRef(d.id,s.id),{...subData(s),access:grants,accessUids:Object.keys(grants),revision:0});for(const o of s.outputs||[])tx.set(outputRef(d.id,s.id,o.id),o)}
  })
  onProgress?.(++done,legacy.size)
 }
 return done
}
export async function verifyMigration(){
 if(!auth.currentUser?.emailVerified||!isAdminEmail(auth.currentUser.email))throw Error('PI only')
 const legacy=await getDocsFromServer(collection(db,'research_projects')),roots=await getDocsFromServer(collection(db,COL))
 const rootMap=new Map(roots.docs.map(d=>[d.id,d.data()]));let details=0,outputs=0;const errors=[]
 for(const d of legacy.docs){
  const p=d.data(),root=rootMap.get(d.id)
  if(!root||root.migratedFrom!==d.id||!equal(coreData(p),clean(root,['access','accessUids','revision','migratedFrom'])))errors.push(d.id+': core data mismatch')
  const migrated=await getDocsFromServer(collection(db,COL,d.id,'detailed_projects')),map=new Map(migrated.docs.map(x=>[x.id,x.data()]))
  if(map.size!==(p.subprojects||[]).length)errors.push(d.id+': detailed-project count mismatch')
  for(const child of p.subprojects||[]){details++;const copy=map.get(child.id);if(!copy||!equal(subData(child),clean(copy,['access','accessUids','revision'])))errors.push(d.id+'/'+child.id+': detail data mismatch')
   const saved=await getDocsFromServer(collection(db,COL,d.id,'detailed_projects',child.id,'outputs')),oMap=new Map(saved.docs.map(x=>[x.id,x.data()]))
   outputs+=(child.outputs||[]).length
   if(oMap.size!==(child.outputs||[]).length||(child.outputs||[]).some(o=>!equal(o,oMap.get(o.id))))errors.push(d.id+'/'+child.id+': output mismatch')
  }
 }
 if(roots.size!==legacy.size)errors.push('Core project count mismatch')
 return {projects:legacy.size,details,outputs,errors}
}
export async function addScopedProject(p){
 const ref=doc(collection(db,COL)),access=reconcileCore(p,{},true)
 await runTransaction(db,async tx=>{tx.set(ref,{...coreData(p),access,accessUids:Object.keys(access),revision:0,createdAt:serverTimestamp()})})
}
export async function createScopedSubproject(p,s){
 const uid=auth.currentUser?.uid,admin=isAdminEmail(auth.currentUser?.email),ref=subRef(p.id,s.id)
 await runTransaction(db,async tx=>{
  const root=await tx.get(coreRef(p.id)),old=admin?await tx.get(ref):null
  if(!root.exists()||old?.exists())throw Error('Project missing or already exists')
  const core=root.data()
  if(core.revision!==p.revision)throw Error('Core project changed; reopen the record')
  const participants=admin?[...new Set(s.participantIds||[])]:[uid]
  if(!participants.length||participants.some(id=>!core.accessUids.includes(id)&&id!==core.pi?.uid&&id!=='pi:khw1097@gmail.com'))throw Error('Check participants')
  const draft={...s,participantIds:participants}
  const access=admin?reconcileDetail(draft,core,{},true):{[uid]:scopeGrant('PM','detail')}
  tx.set(ref,{...subData(draft),access,accessUids:Object.keys(access),revision:0})
  tx.update(coreRef(p.id),{revision:core.revision+1,lastCreatedDetailId:s.id})
  for(const o of s.outputs||[])tx.set(outputRef(p.id,s.id,o.id),o)
 })
}
export async function updateScopedProject(p,fields){
 if(!p)throw Error('Project unavailable')
 const admin=isAdminEmail(auth.currentUser?.email)
 const rootPatch=clean(fields,['subprojects','notifications','accessUids','revision','scopeVersion'])
 const edits=[]
 if(fields.subprojects){
  const oldById=new Map((p.subprojects||[]).map(s=>[s.id,s]))
  if(fields.subprojects.length!==oldById.size||fields.subprojects.some(s=>!oldById.has(s.id)))throw Error('Use detailed-project creation; removal is not supported')
  for(const s of fields.subprojects){const prior=oldById.get(s.id);if(!equal(s,prior))edits.push([prior,s])}
 }
 const teamChange=admin&&('pl' in rootPatch||'members' in rootPatch||'access' in rootPatch)
 const refs=new Map(edits.map(([old])=>[old.id,subRef(p.id,old.id)]))
 if(teamChange){const latest=await getDocsFromServer(collection(db,COL,p.id,'detailed_projects'));for(const s of latest.docs)refs.set(s.id,s.ref)}
 await runTransaction(db,async tx=>{
  const root=await tx.get(coreRef(p.id)),docs=new Map()
  if(!root.exists())throw Error('Core project missing')
  const current=root.data()
  if(current.revision!==p.revision)throw Error('Core project changed; reopen the record')
  for(const [sid,ref] of refs)docs.set(sid,await tx.get(ref))
  const outputChanges=[]
  for(const [old,next] of edits){
   const snap=docs.get(old.id);if(!snap?.exists()||snap.data().revision!==old.revision)throw Error('Detailed project changed; reopen the record')
   const before=new Map((old.outputs||[]).map(o=>[o.id,o])),after=new Map((next.outputs||[]).map(o=>[o.id,o]))
   if([...before.keys()].some(id=>!after.has(id)))throw Error('Output removal is not supported')
   for(const [id,o] of after)if(!equal(o,before.get(id))){const ref=outputRef(p.id,old.id,id),snap=await tx.get(ref);if(!equal(snap.exists()?{...snap.data(),id:snap.id}:undefined,before.get(id)))throw Error('Output changed; reopen the record');outputChanges.push({ref,o})}
  }
  let newCore=current
  if(teamChange){const next={...current,...rootPatch};const access=reconcileCore(next,rootPatch.access||current.access||{},true);rootPatch.access=access;rootPatch.accessUids=Object.keys(access);newCore={...next,...rootPatch}}
  if(Object.keys(rootPatch).length){if(admin&&fields.notifications)rootPatch.notifications=fields.notifications;tx.update(coreRef(p.id),{...rootPatch,revision:current.revision+1})}
  const editedIds=new Set()
  for(const [old,next] of edits){const original=docs.get(old.id).data(),patch={};for(const [k,v] of Object.entries(subData(next)))if(!equal(v,original[k]))patch[k]=v
   if(admin&&(!equal(next.participantIds,old.participantIds)||!equal(next.access,old.access))){const grants=reconcileDetail(next,newCore,next.access||original.access||{},true);patch.access=grants;patch.accessUids=Object.keys(grants)}
   if(Object.keys(patch).length)tx.update(subRef(p.id,old.id),{...patch,revision:original.revision+1});editedIds.add(old.id)
  }
  if(teamChange)for(const [sid,snap] of docs){if(editedIds.has(sid)||!snap.exists())continue;const data=snap.data(),participants=(data.participantIds||[]).filter(uid=>newCore.accessUids.includes(uid)||uid===newCore.pi?.uid||uid==='pi:khw1097@gmail.com'),grants=reconcileDetail({...data,participantIds:participants},newCore,data.access||{});if(!equal(grants,data.access)||!equal(participants,data.participantIds))tx.update(subRef(p.id,sid),{participantIds:participants,access:grants,accessUids:Object.keys(grants),revision:data.revision+1})}
  for(const x of outputChanges)tx.set(x.ref,x.o)
 })
}
