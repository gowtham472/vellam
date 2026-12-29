import {build as bundle} from 'esbuild';
import {createRequire} from 'node:module';
import {resolve,dirname} from 'node:path';
const requireWeb=createRequire(resolve('web/package.json'));
const build=opts=>bundle({...opts,alias:{react:dirname(requireWeb.resolve('react/package.json')),'react-dom':dirname(requireWeb.resolve('react-dom/package.json'))}})
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
mkdirSync('dist',{recursive:true});
const result=await build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/jetbrains-mono';
import './web/src/styles.css';
import './web/src/theme.css';
import Architecture from './web/src/views/ArchitectureView.tsx';
import {createRoot} from 'react-dom/client';
createRoot(document.querySelector('main')).render(<Architecture/>);
`},jsx:'automatic',bundle:true,minify:true,write:false, outdir:'dist', loader:{'.woff2':'dataurl','.woff':'dataurl'},define:{'process.env.NODE_ENV':'"production"'}});
const get=ext=>result.outputFiles.find(f=>f.path.endsWith(ext)).text;
let licenses=['plus-jakarta-sans','jetbrains-mono'].map(f=>readFileSync('node_modules/@fontsource-variable/'+f+'/LICENSE','utf8')).join('\n');
writeFileSync('dist/Vellam-System-Architecture.html',`<!doctype html><html lang="en" data-theme="dark"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vellam · System architecture</title>
<!-- ${licenses} -->
<style>${get('.css')}
.arch-head a{display:none}.arch-head h1:before{content:"Vellam   /   ";color:var(--link)}#mode{background:var(--brand-soft);border:0;border-radius:12px;padding:10px;color:var(--link);font:700 14px var(--font);cursor:pointer} @media print{#mode{display:none}}
</style><body class="public-shell"><main class="page"></main><script>${get('.js').replaceAll('</script','<\\/script')}</script>
<script>window.onload=()=>{const b=document.createElement('button');b.id='mode';b.textContent='Switch theme';b.onclick=()=>{let t=document.documentElement.dataset;t.theme=t.theme==='dark'?'light':'dark'};document.querySelector('.arch-bar').append(b)}</script></body></html>`);
