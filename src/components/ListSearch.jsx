import {useState} from 'react'

const normalize=value=>String(value??'').normalize('NFKC').toLowerCase().trim()
export function memberFields({profile:p,name,email}){
 return [name,email,p?.name,p?.englishName,p?.affiliation,p?.englishAffiliation,p?.degree,p?.researchArea,p?.englishResearchArea]
}

export function useListSearch(initialQuery=''){
 const [query,setQuery]=useState(initialQuery)
 const words=normalize(query).split(/\s+/).filter(Boolean)
 function filter(rows,fields){
  if(!words.length)return rows
  return rows.filter(row=>{
   const text=normalize(fields(row).join(' '))
   return words.every(word=>text.includes(word))
  })
 }
 function controls(label,count,total){
  return <div data-no-export className="list-search flex flex-wrap items-center gap-2 rounded-xl border border-[#eadfc9] bg-[#fffcf6] p-3 text-sm">
   <label className="min-w-0 flex-1 basis-56">
    <span className="block mb-1 font-semibold text-[#72582D]">{label}</span>
    <input type="search" autoComplete="off" value={query} onChange={e=>setQuery(e.target.value)}
     placeholder="검색어 입력 (Search)" className="w-full rounded-lg border border-[#d9cfba] bg-white px-3 py-2 min-h-11 text-base"/>
   </label>
   <span role="status" className="text-slate-700 tabular-nums">{count} / {total}{words.length>0&&!count?' · 결과 없음 (No matches)':''}</span>
   <button type="button" disabled={!query} onClick={()=>setQuery('')} className="min-h-11 px-2 rounded-lg text-[#72582D] disabled:opacity-50">지우기 (Clear)</button>
  </div>
 }
 return {query,filter,controls,clear:()=>setQuery(''),active:words.length>0}
}
