// Refresh only the embedded web assets. The designer remains a single offline file.
import {readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {build} from 'esbuild';

const web = createRequire(resolve('web/package.json'));
const React = web('react');
const {renderToStaticMarkup} = web('react-dom/server');
const source = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const data = file => readFileSync(file).toString('base64');
// Git may check out text SVGs as CRLF on Windows. Compare the actual SVG
// text across platforms, including copies already embedded as base64.
const svgUrl = svg => 'data:image/svg+xml;base64,' + Buffer.from(svg.replaceAll('\r\n', '\n')).toString('base64');
const mascot = svgUrl(source('web/public/favicon.svg'));
const theme = source('web/src/theme.css').match(/:root \{([^}]+)\}/)[1];
const families = source('web/src/styles.css').match(/  --(?:font|mono): .+;/g).join('\n');
const fonts = ['plus-jakarta-sans', 'jetbrains-mono'].map((id, i) => {
  const root = 'node_modules/@fontsource-variable/' + id;
  const family = i ? 'JetBrains Mono Variable' : 'Plus Jakarta Sans Variable';
  const url = data(root+'/files/'+id+'-latin-wght-normal.woff2');
  return '/*\n'+source(root+'/LICENSE')+'\n*/\n@font-face{font-family:"'+family+'";font-weight:100 800;font-display:swap;src:url(data:font/woff2;base64,'+url+') format("woff2")}';
});

// Render the same icon components used in the web app, without shipping React.
const names = ['Download','OpenFolder','Print','Board','Undo','Help','ArrowClockwise',
  'WifiHigh','Bluetooth','Play','Pause','ArrowRight','Plus','Minus','RadioTower',
  'Ward','CheckCircle','Flow','ClockCounterClockwise','Layers','SealCheck','ArrowsOut'];
const result = await build({
  stdin: {resolveDir:process.cwd(), contents:'export {'+names.map(n=>n+'Icon').join(',')+'} from "./web/src/icons.tsx"'},
  bundle:true, platform:'node', format:'cjs', jsx:'automatic', external:['react','react/*'], write:false,
});
const mod = {};
new Function('module','require',result.outputFiles[0].text)(mod,web);
const icons = Object.fromEntries(names.map(name=>[name,renderToStaticMarkup(
  React.createElement(mod.exports[name+'Icon'],{size:16})
)]));
const file = 'docs/field/wiring.html';
const html = source(file);
const generated = [
  '<link rel="icon" href="'+mascot+'">',
  '<style>',
  ':root {'+theme+families+'\n}',
  ...fonts,
  '</style>',
  '<template id="web-icons">'+Object.entries(icons).map(([name,svg])=>'<span data-icon="'+name+'">'+svg+'</span>').join('\n')+'</template>'
].join('\n');
const block = /<!-- web assets -->[\s\S]*?<!-- end web assets -->/;
if(!block.test(html)) throw new Error('Missing wiring designer asset markers');
const updated = html.replace(block,()=>'<!-- web assets -->\n'+generated+'\n<!-- end web assets -->');
if (process.argv.includes('--check')) {
  const canonical = html.replace(/data:image\/svg\+xml;base64,([a-zA-Z0-9+/=]+)/g,
    (_, payload) => svgUrl(Buffer.from(payload, 'base64').toString('utf8')));
  if (canonical !== updated) throw new Error('Refresh embedded assets with node scripts/sync-wiring-theme.mjs');
} else {
  writeFileSync(file,updated);
}
