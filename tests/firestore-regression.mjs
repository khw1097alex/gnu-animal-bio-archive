// Local Firestore emulator only. Requires firebase and @firebase/rules-unit-testing.
// TEST_PORT=8593 node tests/firestore-regression.mjs firestore.rules
// Each run installs rules in a unique demo project. Larger batches are diagnostic.
import {initializeTestEnvironment} from '@firebase/rules-unit-testing'
import {doc,setDoc,updateDoc,getDoc,serverTimestamp,writeBatch,setLogLevel} from 'firebase/firestore'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
setLogLevel('error')
const env=await initializeTestEnvironment({projectId:'demo-rules-'+randomUUID().slice(0,8),firestore:{
 host:'127.0.0.1',port:Number(process.env.TEST_PORT||8593),rules:readFileSync(process.argv[2]||'firestore.rules','utf8')
}})
const results={}
async function check(label,promise,expected){
 let allowed=true
 try{await promise}catch(error){
  if(error.code!=='permission-denied')throw error
  allowed=false
 }
 console.log(label,allowed)
 results[label]=allowed
 if(expected!==undefined)assert.equal(allowed,expected,label)
}
const id=randomUUID()
const user=(uid,email=uid+'@example.org',verified=true)=>env.authenticatedContext(uid,{email,email_verified:verified}).firestore()
const u=user('u'), other=user('other'), pi=user('pi','khw1097@gmail.com')
const root='research_projects/'+id
const scope=root+'/detail_records/s/scope/0/'
const notes=scope+'notebook/'+id
const time=serverTimestamp()
const get=(who,path)=>getDoc(doc(who,path))
const put=(who,path,data)=>setDoc(doc(who,path),data)
const members=Array.from({length:51},(_,i)=>({uid:'m'+i,email:'m'+i+'@example.org'}))
const project={members,pl:{uid:'pl',email:'pl@example.org'},subprojects:[{id:'s',participantIds:members.map(x=>x.uid)}]}
const setAdmin=(path,data)=>env.withSecurityRulesDisabled(async c=>{await put(c.firestore(),path,data)})
try{
 await env.withSecurityRulesDisabled(async c=>{
  const d=c.firestore()
  await put(d,'lab_config/access',{version:1})
  for(const uid of ['u','other','pl','inactive',...members.map(x=>x.uid)])
   await put(d,'lab_users/'+uid,{status:uid==='inactive'?'pending':'active',permissions:{projects:true,individual:true},profile:{name:'User'}})
  await put(d,root,project)
 })
 await check('guest',get(env.unauthenticatedContext().firestore(),root),false)
 await check('inactive',get(user('inactive'),root),false)
 await check('pi',get(pi,'private/'+id),true)
 await check('unverified',get(user('pi','khw1097@gmail.com',false),'private/'+id),false)
 await check('pl',get(user('pl'),notes),true)
 for(const i of [0,9,10,19,20,29,30,39,40,49,50])
  await check('position '+i,get(user('m'+i),notes),i<50)
 await check('email mismatch',get(user('m0','different@example.org'),notes),false)
 await check('wrong sub',get(user('m0'),notes.replace('/s/','/x/')),false)
 const meeting={title:'meeting',date:'2027-01-12',notes:'notes',decisions:'',attendeeIds:['m0'],taskIds:[],tasks:{},subIndex:0,createdBy:'m0',createdAt:time,lastTaskId:''}
 const meetings=root+'/meeting_records/s/meetings/'
 for(const i of [0,10,49,50])
  await check('large meeting '+i,put(user('m0'),meetings+randomUUID(),{...meeting,attendeeIds:['m'+i]}),i<50)
 await setAdmin(root,{...project,members:[{uid:'u',email:'u@example.org'},{uid:'other',email:'other@example.org'}],subprojects:[{id:'s',participantIds:['u']}]})
 await check('nonparticipant',get(other,notes),false)
 await check('participant',get(u,notes),true)
 const data={...meeting,attendeeIds:['other'],createdBy:'u'}
 await check('meeting',put(u,meetings+id,data),true)
 const task=i=>({id:String(i),title:'task',problem:'issue',action:'resolve',ownerUid:'u',dueDate:'2027-02-01',priority:'normal',status:'open',done:false,updates:[]})
 for(const count of [1,2,3,4,5,6,10,11]){
  const list=Array.from({length:count},(_,i)=>task(i))
  const meetingData={...data,taskIds:list.map(t=>t.id),tasks:Object.fromEntries(list.map(t=>[t.id,t]))}
  await check('tasks '+count,put(u,meetings+randomUUID(),meetingData),count===11?false:count<=2?true:undefined)
  if(count===1){
   await check('extra task key',put(u,meetings+randomUUID(),{...meetingData,tasks:{0:{...list[0],extra:1}}}),false)
   const {done,...partial}=list[0]
   await check('missing task key',put(u,meetings+randomUUID(),{...meetingData,tasks:{0:{...partial,extra:1}}}),false)
  }
  list.at(-1).ownerUid='other'
  await check('bad tasks '+count,put(u,meetings+randomUUID(),meetingData),false)
 }
 const plan={id:randomUUID(),type:'paper',title:'paper',targetDate:'2027-01-12',status:'planned',actualDate:'',identifier:'',evidence:'',contributors:[],notes:''}
 const sub={id:randomUUID(),title:'test',englishTitle:'',status:'planned',startDate:'',dueDate:'',objective:'',design:'',participantIds:['u'],results:[],outputs:[]}
 const leader=user('pl')
 for(const count of [1,2,3,4,5,6,10,11]){
  const path=root+'-'+count
  await setAdmin(path,{pl:project.pl,subprojects:[]})
  const outputs=Array.from({length:count},()=>({...plan,id:randomUUID()}))
  const add=()=>updateDoc(doc(leader,path),{subprojects:[{...sub,outputs}]})
  if(count===1){
   outputs[0].extra=true
   await check('extra output key',add(),false)
   delete outputs[0].notes
   await check('missing output key',add(),false)
   outputs[0]={...plan}
  }
  outputs.at(-1).title=''
  await check('bad outputs '+count,add(),false)
  outputs.at(-1).title='paper'
  await check('outputs '+count,add(),count===11?false:count<=4?true:undefined)
 }
 await check('outsider',put(u,meetings+randomUUID(),{...data,attendeeIds:['bad']}),false)
 await check('extra key',put(u,meetings+randomUUID(),{...data,extra:true}),false)
 const note={author:'u',authorName:'User',title:'test',kind:'experiment',revision:1,createdAt:time,updatedAt:time,status:'draft',date:'2027-01-12',purpose:'x',method:'y',results:'z',discussion:'d',next:'',participants:[],feedback:'',links:'',previous:''}
 await check('self approval',put(u,notes,{...note,status:'approved'}),false)
 await check('draft',put(u,notes,note),true)
 await check('missing history',updateDoc(doc(u,notes),{revision:2,previous:randomUUID(),updatedAt:time}),false)
 const batch=writeBatch(u),version=randomUUID()
 batch.set(doc(u,scope+'noteVersions/'+version),{noteId:id,data:(await get(u,notes)).data()})
 batch.update(doc(u,notes),{revision:2,status:'pending',previous:version,updatedAt:time})
 await check('submit',batch.commit(),true)
 const schedule={kind:'experiment',title:'test',date:'2027-01-12',start:'',end:'',location:'',notes:'',status:'planned',attendeeIds:['u'],roles:{u:'담당'},published:true,subIndex:0,ownerUid:'u',createdAt:time,updatedAt:time}
 const event={date:schedule.date,category:'experiment',title:'test',start:'',end:'',location:'',notes:'',status:'planned',ownerName:'User',ownerUid:'u',createdAt:time,updatedAt:time}
 const record=scope+'records/'+id,calendar='lab_calendar/2027-01/events/'+id
 await check('orphan',put(u,record,schedule),false)
 const b=writeBatch(u)
 b.set(doc(u,record),schedule)
 b.set(doc(u,calendar),event)
 await check('calendar',b.commit(),true)
 await check('invalid team',updateDoc(doc(u,record),{updatedAt:time,roles:{other:'담당'},attendeeIds:['other']}),false)
 await check('invalid time',put(u,scope+'records/'+randomUUID(),{...schedule,published:false,start:'15:00'}),false)
 const perf='lab_performance/u/periods/2027-H1/'
 await check('private',get(other,perf+'goals/'+id),false)
 await check('goal',put(u,perf+'goals/'+id,{category:'project',title:'goal',target:1,unit:'unit',status:'planned',actual:0,summary:'',evidence:'',reason:'',linkedKey:'',feedback:'',createdBy:'u',createdAt:time}),true)
 const review={month:'2027-01',selfAssessment:'hello',selfUpdatedAt:time}
 await check('review',put(u,perf+'reviews/2027-01',review),true)
 await check('review update',updateDoc(doc(u,perf+'reviews/2027-01'),{selfAssessment:'edited',selfUpdatedAt:time}),true)
 await check('invalid review',put(u,perf+'reviews/2027-02',{...review,month:'2027-02',feedback:'x'}),false)
 const day='lab_attendance/u/months/2027-01/requests/2027-01-12'
 await check('attendance',put(u,day,{date:'2027-01-12',kind:'leave',reason:'test',status:'pending',leaveType:'vacation',workType:'',correctedIn:null,correctedOut:null,createdAt:time,reviewNote:''}),true)
 await check('private attendance',get(other,day),false)
 console.log(JSON.stringify(results))
}finally{await env.cleanup()}
