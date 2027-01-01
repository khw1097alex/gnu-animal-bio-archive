import {useEffect,useLayoutEffect} from 'react'

// Only keep search text in memory, never in the URL or persistent history.
const views=new Map()
export function savedView(uid,scope){
  const entry=history.state?.labNav
  return entry?.uid===uid?views.get(entry.viewId)?.[scope]:undefined
}

export function useRememberView(uid,scope,value){
  useEffect(()=>{
    const entry=history.state?.labNav
    if(!scope||entry?.uid!==uid||!entry.route)return
    const id=entry.viewId||crypto.randomUUID()
    if(!entry.viewId)history.replaceState({...history.state,labNav:{...entry,viewId:id}},'')
    views.set(id,{...views.get(id),[scope]:value})
    if(views.size>150)views.delete(views.keys().next().value)
  })
}

export function usePagePosition(uid,enabled){
  useLayoutEffect(()=>{
    if(!enabled)return
    let stop=()=>{}
    function remember(){
      stop()
      const entry=history.state?.labNav
      if(entry?.uid!==uid||!entry.route)return
      const y=window.scrollY
      if(entry.y!==y)history.replaceState({...history.state,labNav:{...entry,y}},'')
    }
    function restore(event){
      stop()
      const entry=event.state?.labNav
      if(entry?.uid!==uid||!entry.route||entry.y==null)return
      // Lists can be shorter until the Firestore snapshot arrives.
      const move=()=>window.scrollTo({top:entry.y,behavior:'instant'})
      const observer=new ResizeObserver(move)
      const frame=requestAnimationFrame(move)
      observer.observe(document.body)
      const timer=setTimeout(()=>stop(),2500)
      stop=()=>{
        cancelAnimationFrame(frame)
        observer.disconnect()
        clearTimeout(timer)
        stop=()=>{}
      }
    }
    const interrupt=()=>stop()
    const inputs=['click','change','keydown']
    const gestures=['wheel','touchstart','pointerdown']
    inputs.forEach(k=>window.addEventListener(k,remember,true))
    gestures.forEach(k=>window.addEventListener(k,interrupt,true))
    window.addEventListener('popstate',restore)
    return ()=>{
      stop()
      inputs.forEach(k=>window.removeEventListener(k,remember,true))
      gestures.forEach(k=>window.removeEventListener(k,interrupt,true))
      window.removeEventListener('popstate',restore)
      views.clear()
    }
  },[uid,enabled])
}
