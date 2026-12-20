import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import {mkdirSync,writeFileSync} from 'node:fs'

// Only shared dependencies and the sign-in shell belong in public assets.
export default defineConfig({
 plugins:[react(),tailwindcss(),{
  name:'private-workspace',apply:'build',enforce:'post',
  generateBundle(_,bundle){
   const entry=Object.values(bundle).find(x=>x.isEntry&&x.name==='workspace')
   if(!entry||!entry.exports.includes('default'))throw Error('Missing workspace module')
   mkdirSync('server-build',{recursive:true})
   writeFileSync('server-build/workspace.txt',entry.code)
   delete bundle[entry.fileName]
  }
 }],
 build:{rollupOptions:{preserveEntrySignatures:'exports-only',input:{index:'index.html',workspace:'src/App.jsx'}}}
})
