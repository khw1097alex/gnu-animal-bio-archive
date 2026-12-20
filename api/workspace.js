import {readFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {isAdminEmail} from '../src/config/admin.js'

const project='gnu-animal-archive'
const key='AIzaSyDsSv28G-to70WgSLFdGnREQr4Fu-VxAcI'
const base='https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents/'
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0')
 res.setHeader('X-Content-Type-Options','nosniff')
 const file=join(process.cwd(),'server-build/workspace.txt')
 if(!existsSync(file))return res.status(503).end()
 const deny=code=>res.status(code).end()
 if(req.method!=='POST')return deny(405)
 const authorization=req.headers.authorization||''
 if(!/^Bearer [\w.-]+$/.test(authorization))return deny(401)
 try{
  const lookup=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+key,{
   method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({idToken:authorization.slice(7)}),signal:AbortSignal.timeout(8000)
  })
  if(!lookup.ok)return deny(lookup.status>=500?503:401)
  const user=(await lookup.json()).users?.[0]
  if(!user?.localId||!user.emailVerified||user.disabled)return deny(403)
  if(!isAdminEmail(user.email)){
   const get=path=>fetch(base+path,{headers:{authorization},signal:AbortSignal.timeout(8000)})
   const [member,config]=await Promise.all([get('lab_users/'+encodeURIComponent(user.localId)),get('lab_config/access')])
   if(!member.ok||!config.ok)return deny(403)
   if((await member.json()).fields?.status?.stringValue!=='active'||(await config.json()).fields?.version?.integerValue!=='1')return deny(403)
  }
  res.setHeader('Content-Type','application/javascript; charset=utf-8')
  res.status(200).send(readFileSync(file))
 }catch{return deny(503)}
}
