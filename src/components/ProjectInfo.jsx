import {useState} from 'react'
const inputClass='mt-1 w-full rounded-lg border border-[#D8CBB5] bg-white px-3 py-2 text-sm'
export const PARTICIPATION_TYPES={lead:'주관 (Lead)',joint:'공동 (Joint)',commissioned:'위탁 (Commissioned)',independent:'해당없음(미과제구성) (Independent Project)'}
export const DESIGNATED_INSTITUTES={agriculture:'농업생명과학연구원 (Institute of Agriculture and Life Science)',agrifood:'농식품바이오융복합연구원 (Agri-Food Bio Convergence Research Institute)'}
const groups=[
 ['과제 기본정보','Project Identification',[
 ['participationType','과제 참여 구분','Institutional Participation Role','select',true],
 ['englishTitle','영문 과제명','English Project Title','text',true],
 ['projectNumber','연구과제번호','Project Number','text'],
 ['fundingAgency','지원기관','Funding Agency','text'],
 ['designatedInstitute','교내지정연구소','Designated University Research Institute','institute'],
 ['programName','사업명','Program Name','text'],
 ['leadInstitution','주관연구기관','Lead Institution','text'],
 ['partnerInstitutions','공동연구기관','Partner Institutions','text'],
 ['commissionedInstitutions','위탁연구기관','Commissioned Research Institutions','text'],
 ['totalProjectYears','총 연구기간 (연차 수)','Total Project Years','number'],
 ]],
 ['연구기간','Research Period',[
 ['startDate','총 연구 시작일','Project Start Date','date'],
 ['endDate','총 연구 종료일','Project End Date','date'],
 ['annualStartDate','해당 연차 시작일','Annual Start Date','date'],
 ['annualEndDate','해당 연차 종료일','Annual End Date','date'],
 ]],
 ['연구목표 및 내용','Objectives & Scope',[
 ['background','연구 배경 및 필요성','Background and Rationale','textarea'],
 ['overallObjectives','최종 연구목표','Overall Objectives','textarea'],
 ['annualObjectives','해당 연차 연구목표','Annual Objectives','textarea'],
 ['researchActivities','핵심 연구내용','Key Research Activities','textarea'],
 ['expectedOutcomes','기대성과','Expected Outcomes','textarea'],
 ]],
 ['관련 자료','Research Documents',[
 ['proposalUrl','연구과제 제안서 링크','Research Proposal URL','url'],
 ['agreementUrl','연구과제 협약서 링크','Research Agreement URL','url'],
 ['driveFolderUrl','Google Drive 폴더','Google Drive Folder URL','url'],
 ]]
]
const fields=groups.flatMap(g=>g[2])
const independentFields=new Set(['participationType','englishTitle','background','overallObjectives','researchActivities','expectedOutcomes','driveFolderUrl'])
const applicable=(k,role)=>role!=='independent'||independentFields.has(k)
export function initialProjectInfo(p={}){return Object.fromEntries(fields.map(([k])=>[k,String(p[k]??'')]))}
export function validateProjectInfo(info,phase,{requireEnglish=true}={}){
 const result=Object.fromEntries(fields.filter(([k])=>applicable(k,info.participationType)).map(([k])=>[k,String(info[k]??'').trim()]))
 if(!Object.hasOwn(PARTICIPATION_TYPES,result.participationType))throw Error('과제 참여 구분을 선택하세요. (Select a participation role.)')
 if(result.designatedInstitute&&!Object.hasOwn(DESIGNATED_INSTITUTES,result.designatedInstitute))throw Error('교내지정연구소를 확인하세요. (Check the designated university research institute.)')
 if(requireEnglish&&result.participationType!=='independent'&&!result.englishTitle)throw Error('영문 과제명을 입력하세요. (Enter the English project title.)')
 if(result.participationType==='independent'){if(result.driveFolderUrl){try{if(!['https:','http:'].includes(new URL(result.driveFolderUrl).protocol))throw Error()}catch{throw Error('자료 링크는 HTTP 또는 HTTPS 주소를 입력하세요. (Use an HTTP or HTTPS document URL.)')}}return result}
 if(result.totalProjectYears){const n=Number(result.totalProjectYears);if(!Number.isInteger(n)||n<1||n>100||n<Number(phase))throw Error('총 연구기간은 해당 연차 이상이어야 합니다. (Total project years must be at least the current project year.)');result.totalProjectYears=n}else result.totalProjectYears=null
 for(const [a,b] of [['startDate','endDate'],['annualStartDate','annualEndDate']])if(result[a]&&result[b]&&result[a]>result[b])throw Error('연구 시작일과 종료일을 확인하세요. (Check start and end dates.)')
 for(const k of ['annualStartDate','annualEndDate'])if(result[k]&&((result.startDate&&result[k]<result.startDate)||(result.endDate&&result[k]>result.endDate)))throw Error('해당 연차 연구기간은 총 연구기간 이내여야 합니다. (Annual dates must fall within the project period.)')
 for(const k of ['proposalUrl','agreementUrl','driveFolderUrl'])if(result[k]){try{const u=new URL(result[k]);if(!['https:','http:'].includes(u.protocol))throw Error()}catch{throw Error('자료 링크는 HTTP 또는 HTTPS 주소를 입력하세요. (Use an HTTP or HTTPS document URL.)')}}
 return result
}
export function ProjectInfoFields({value,onChange,requireEnglish=true}){
 return <div className="space-y-4">{value.participationType==='independent'&&<p className="rounded-lg bg-[#F3EBDD] p-3 text-sm">미과제구성 프로젝트는 공식 과제정보 입력 없이 등록할 수 있습니다. (Independent projects do not require formal grant information.)</p>}{groups.filter(g=>g[2].some(([k])=>applicable(k,value.participationType))).map(([ko,en,fs])=><fieldset key={en} className="rounded-xl border border-[#E6DDD0] bg-white p-4"><legend className="px-2 text-sm font-semibold text-[#8B6F3D]">{ko}<span className="block text-xs font-normal text-slate-600">{en}</span></legend><div className="grid gap-3 sm:grid-cols-2">{fs.filter(([k])=>applicable(k,value.participationType)).map(([k,ko,en,type,required])=><label key={k} className={'block min-w-0 text-sm '+(type==='textarea'||k==='englishTitle'?'sm:col-span-2':'')}><span className="font-medium">{ko}{required&&requireEnglish&&(k!=='englishTitle'||value.participationType!=='independent')?' *':''}</span><span className="block text-xs text-slate-600">{en}</span>{type==='institute'?<select className={inputClass} value={value[k]??''} onChange={e=>onChange({...value,[k]:e.target.value})}><option value="">미지정 (Unassigned)</option>{Object.entries(DESIGNATED_INSTITUTES).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select>:type==='select'?<select required className={inputClass} value={value[k]??''} onChange={e=>onChange({...value,[k]:e.target.value})}><option value="">선택 (Select)</option>{Object.entries(PARTICIPATION_TYPES).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select>:type==='textarea'?<textarea rows={3} className={inputClass} value={value[k]??''} onChange={e=>onChange({...value,[k]:e.target.value})}/>:<input type={type} required={Boolean(required&&requireEnglish&&(k!=='englishTitle'||value.participationType!=='independent'))} min={type==='number'?1:undefined} max={type==='number'?100:undefined} step={type==='number'?1:undefined} className={inputClass} value={value[k]??''} onChange={e=>onChange({...value,[k]:e.target.value})}/>}</label>)}</div></fieldset>)}</div>
}
export function ProjectInfoPanel({project,canEdit,onSave,initialEditing=false,onCancelEdit}){
 const [editing,setEditing]=useState(initialEditing),[value,setValue]=useState(()=>initialProjectInfo(project)),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const basicFrom=p=>({title:String(p.title??''),year:String(p.year??new Date().getFullYear()),projectYear:String(p.projectYear??1),description:String(p.description??'')})
 const [basic,setBasic]=useState(()=>basicFrom(project))
 const reset=()=>{setValue(initialProjectInfo(project));setBasic(basicFrom(project));setError('')}
 const cancel=()=>{reset();setEditing(false);onCancelEdit?.()}
 async function submit(e){
  e.preventDefault();if(!canEdit||busy)return
  setBusy(true);setError('')
  try{
   const title=basic.title.trim(),year=Number(basic.year),phase=Number(basic.projectYear),independent=value.participationType==='independent'
   if(!title||!Number.isInteger(year)||year<1900||year>2100||(!independent&&(!Number.isInteger(phase)||phase<1||phase>100)))throw Error('개시연도, 과제명, 연차를 확인하세요. (Check start year, title and project year.)')
   const metadata=validateProjectInfo(value,phase)
   await onSave({...metadata,title,year,projectYear:independent?null:phase,description:basic.description.trim()},'프로젝트 정보 변경 (Project information updated)')
   setEditing(false);onCancelEdit?.()
  }catch(err){setError(err?.message||'저장 실패 (Save failed)')}finally{setBusy(false)}
 }
 return <section className="rounded-xl border border-[#E6DDD0] bg-white p-4 space-y-3">
 <div className="flex items-center justify-between gap-2"><div><h3 className="font-semibold">프로젝트 기본정보</h3><p className="text-xs text-slate-600">Project Information</p></div>{canEdit&&<button type="button" disabled={busy} onClick={()=>{if(editing)cancel();else{reset();setEditing(true)}}} className="rounded-lg border border-[#D8CBB5] px-3 py-2 text-sm text-[#8B6F3D]">{editing?'취소 (Cancel)':'프로젝트 정보 수정 (Edit Project Information)'}</button>}</div>
 {editing&&canEdit?<form onSubmit={submit} className="space-y-4">
 <fieldset className="rounded-xl border border-[#E6DDD0] bg-white p-4"><legend className="px-2 text-sm font-semibold text-[#8B6F3D]">프로젝트 식별정보 (Project Identity)</legend><div className="grid gap-3 sm:grid-cols-2">
 <label className="block text-sm">개시연도 (Start Year) *<input type="number" required min="1900" max="2100" step="1" value={basic.year} onChange={e=>setBasic({...basic,year:e.target.value})} className={inputClass}/></label>
 {value.participationType!=='independent'&&<label className="block text-sm">해당 연차 (Project Year) *<input type="number" required min="1" max="100" step="1" value={basic.projectYear} onChange={e=>setBasic({...basic,projectYear:e.target.value})} className={inputClass}/></label>}
 <label className="block text-sm sm:col-span-2">국문 과제명 (Korean Project Title) *<input required value={basic.title} onChange={e=>setBasic({...basic,title:e.target.value})} className={inputClass}/></label>
 <label className="block text-sm sm:col-span-2">과제 개요 (Project Overview)<textarea rows={3} value={basic.description} onChange={e=>setBasic({...basic,description:e.target.value})} className={inputClass}/></label>
 </div></fieldset>
 <ProjectInfoFields value={value} onChange={setValue}/>
 {error&&<p role="alert" className="text-red-700 text-sm">{error}</p>}
 <div className="flex justify-end gap-2"><button type="button" disabled={busy} onClick={cancel} className="rounded-lg border border-[#D8CBB5] px-4 py-2 text-sm">취소 (Cancel)</button><button type="submit" disabled={busy} className="rounded-lg bg-[#8B6F3D] px-4 py-2 text-white disabled:opacity-50">{busy?'저장 중 (Saving)...':'변경사항 저장 (Save Changes)'}</button></div>
 </form>:<div className="grid gap-4 sm:grid-cols-2">{[['year','개시연도','Start Year'],['projectYear','해당 연차','Project Year'],['title','국문 과제명','Korean Project Title'],['description','과제 개요','Project Overview'],...fields].filter(([k])=>k==='projectYear'?project.participationType!=='independent':['year','title','description'].includes(k)||applicable(k,project.participationType)).map(([k,ko,en,type])=>{const v=project[k];return <div key={k} className={type==='textarea'||k==='description'||k==='title'?'sm:col-span-2':''}><p className="text-xs font-medium text-slate-600">{ko} ({en})</p>{type==='url'&&typeof v==='string'&&/^https?:\/\//i.test(v)?<a className="text-sm underline text-[#8B6F3D] break-all" href={v} target="_blank" rel="noreferrer">자료 열기 (Open Document)</a>:<p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{(type==='institute'?DESIGNATED_INSTITUTES[v]:type==='select'?PARTICIPATION_TYPES[v]:v)||'미입력 (Not entered)'}</p>}</div>})}</div>}
 </section>
}
