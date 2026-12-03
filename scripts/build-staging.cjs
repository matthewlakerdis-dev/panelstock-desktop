// Build an isolated static staging site; source files retain production defaults.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist-staging');
const api = 'https://panelstock-reports-staging.matthewlakerdis.workers.dev';
const files = ['cnc-part-rows.js','cnc-main-panel-groups.js','cnc-recuts.js','cnc-panel-area-repair.js','cnc-sticker-parser.js','cnc-sticker-review.js','cnc-sticker-areas.js','index.html','reports-page.js','org-chart.js','org-chart.css','user-bulk-import.js','user-bulk-import.css','tab-workspace.js','excel-order-actions.js','order-dispatch-reversal.js','site-order-bulk-dispatch.js','active-orders-report.js','purchase-requests.js','purchase-requests.css','offcut-labels.js','workshop-stock.js','workshop-stock.css','panelstock-client.js','tailwind.css','icon-192.png','PanelStock_SOP.pdf','push-sw.js','cad/automatic-pack.js','cad/pdf-pages.js','cad/pdf-lib.min.js','cad/pdf-lib.LICENSE.txt','cad/index.html','cad/cad.js','cad/manual-holes.js','cad/cad-projects.js','cad/sheet-planner.js','cad/cad.css','cad/visual-editor.js','cad/visual-editor.css','cad/editor-theme.css','cad/embedded.js','cad/pdf-selection.js','cad/pdf-selection.css','cad/outline-correction.js','cad/outline-correction.css','cad/measured-outline.js','cad/sketch-components.js'];
const production = 'https://panelstock-reports.matthewlakerdis.workers.dev';
for (const file of ['index.html','cad/cad.js']) {
  if (!fs.readFileSync(path.join(root,file),'utf8').includes(production)) throw Error('Backend marker missing: '+file);
}
fs.mkdirSync(out,{recursive:true});
for (const file of files) {
  const target = path.join(out,file);
  fs.mkdirSync(path.dirname(target),{recursive:true});
  if (/\.(html|js|css)$/.test(file)) {
    let text = fs.readFileSync(path.join(root,file),'utf8');
    text = text.replaceAll(production,api).replaceAll('https://cnc.panelstockhq.com',api).replaceAll('https://tv.panelstockhq.com',api);
    if (file.endsWith('.html')) text = text.replace('<title>','<title>STAGING � ');
    fs.writeFileSync(target,text);
  } else fs.copyFileSync(path.join(root,file),target);
}
// Keep the structured CNC parts modules aligned with the staged HTML.
const partsIndexPath=path.join(out,'index.html');
let partsIndex=fs.readFileSync(partsIndexPath,'utf8');
for(const asset of ['cnc-part-rows.js','cnc-main-panel-groups.js','cnc-recuts.js','cnc-panel-area-repair.js','cnc-sticker-parser.js','cnc-sticker-review.js','cnc-sticker-areas.js']){
  const version=require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(out,asset))).digest('hex').slice(0,12);
  partsIndex=partsIndex.replace(new RegExp(asset.replace('.', '\\.')+'\\?v=[^"\\x27]+','g'),asset+'?v='+version);
}
fs.writeFileSync(partsIndexPath,partsIndex);
fs.writeFileSync(path.join(out,'robots.txt'),'User-agent: *\nDisallow: /\n');
fs.writeFileSync(path.join(out,'_headers'),'/*\n  X-Robots-Tag: noindex, nofollow\n');
console.log('Staging website built in dist-staging');


// Bundle PDF rendering and its fonts/decoders on the same staging origin.
const pdfRoot=path.join(root,'node_modules/pdfjs-dist');
const pdfOut=path.join(out,'cad/pdfjs');
fs.mkdirSync(pdfOut,{recursive:true});
for(const name of ['pdf.min.mjs','pdf.worker.min.mjs'])fs.copyFileSync(path.join(pdfRoot,'build',name),path.join(pdfOut,name));
for(const name of ['cmaps','standard_fonts','wasm'])fs.cpSync(path.join(pdfRoot,name),path.join(pdfOut,name),{recursive:true});
fs.copyFileSync(path.join(pdfRoot,'LICENSE'),path.join(pdfOut,'LICENSE'));

require('./version-cad.cjs')(out);


