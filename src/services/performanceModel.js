// Annual reporting uses actual completion year, never planned dates.
export const OUTPUT_TYPES={sci:'SCI(E) 논문 (SCI(E) Publication)',paper:'기타 학술논문 (Other Publication)',international:'국제학술대회 발표 (International Conference)',domestic:'국내학술대회 발표 (Domestic Conference)',patentApplication:'특허 출원 (Patent Application)',patentGrant:'특허 등록 (Patent Grant)',transfer:'기술이전 (Technology Transfer)',report:'연구보고서 (Research Report)',prototype:'시제품 (Prototype)',training:'인력양성 (Researcher Training)',other:'기타 (Other)'}
export const CONTRIBUTION_ROLES={first:'제1저자 (First Author)',cofirst:'공동 제1저자 (Co-first Author)',corresponding:'교신저자 (Corresponding Author)',coauthor:'공동저자 (Co-author)',inventor:'발명자 (Inventor)',presenter:'발표자 (Presenter)',contributor:'참여자 (Contributor)'}
export const OUTPUT_STATUS={planned:'계획 (Planned)',working:'진행 중 (In Progress)',submitted:'제출 (Submitted)',completed:'성과 확정 (Completed)'}
export const SUB_STATUS={planned:'계획 (Planned)',active:'실험 수행 중 (In Progress)',analysis:'결과 분석 (Analysis)',done:'완료 (Completed)'}
export const normalizeIdentifier=s=>String(s||'').trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//,'').replace(/^doi:\s*/,'').replace(/\s+/g,'')
export const outputKey=o=>o.identifier?o.type+':'+normalizeIdentifier(o.identifier):o.type+':'+String(o.title||'').trim().toLowerCase().replace(/\s+/g,' ')
export const projectOutputs=p=>(p.subprojects||[]).flatMap(s=>(s.outputs||[]).map(o=>({...o,projectId:p.id,projectTitle:p.title,subprojectId:s.id,subprojectTitle:s.title})))
export function confirmedOutputs(projects,year){
 const unique=new Map()
 for(const p of projects)for(const o of projectOutputs(p)){if(o.status!=='completed'||!o.actualDate||String(o.actualDate).slice(0,4)!==String(year)||!o.identifier||!o.evidence)continue;const key=outputKey(o);const prior=unique.get(key);if(prior){const contributors=new Map((prior.contributors||[]).map(c=>[c.uid+'|'+c.role,c]));for(const c of o.contributors||[])contributors.set(c.uid+'|'+c.role,c);unique.set(key,{...prior,contributors:[...contributors.values()]})}else unique.set(key,o)}
 return [...unique.values()]
}
export const yearNow=()=>new Date().getFullYear()
export const reportingYear=p=>Number.isInteger(p.reportingYear)?p.reportingYear:(Number(p.year)||yearNow())+Math.max(0,(Number(p.projectYear)||1)-1)
export const safeUrl=s=>{try{return ['https:','http:'].includes(new URL(s).protocol)}catch{return false}}

// Core targets are independent benchmarks; every confirmed detailed output is eligible.
export function annualOutputSummary(project,year){
 const targets=project.annualTargets?.[year]||{},actual=confirmedOutputs([project],year),planned=projectOutputs(project).filter(o=>o.status!=='completed'&&String(o.targetDate||'').slice(0,4)===String(year))
 return Object.entries(OUTPUT_TYPES).map(([key,label])=>{const target=Math.max(0,Number(targets[key])||0),count=actual.filter(o=>o.type===key).length,pipeline=planned.filter(o=>o.type===key).length;return {key,label,target,count,pipeline,rate:target?Math.round(count/target*100):null,extra:Math.max(0,count-target),untargeted:target===0&&(count>0||pipeline>0)}})
}
