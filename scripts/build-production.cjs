const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist-production');
const files = ['fabrication-display.js','fabrication-display.css','fabrication-tv.html','schedule-auto-refresh.js','cnc-part-rows.js','cnc-main-panel-groups.js','cnc-recuts.js','cnc-panel-area-repair.js','cnc-sticker-parser.js','cnc-sticker-review.js','cnc-sticker-areas.js','cnc-sheet-stock-edit.js','cnc-order-qa-reset.js','cnc-order-id-reupload.js','qa-panel-area-import.js','qa-assembly-caps.js','schedule-move.js','schedule-resize.js','user-bulk-import.js','user-bulk-import.css','index.html','reports-page.js','org-chart.js','org-chart.css','purchase-requests.js','purchase-requests.css','offcut-labels.js','tab-workspace.js','excel-order-actions.js','excel-order-actions.css','tracker-tab-handoff.js','order-dispatch-reversal.js','site-order-bulk-dispatch.js','dispatch-workspace.js','order-lead-times.js','order-production-plan.js','order-materials.js','order-materials.css','order-dispatch-progress.js','active-orders-report.js','pull-refresh.js','workshop-stock.js','workshop-stock.css','panelstock-client.js','toolbox-launcher.js','tailwind.css','icon-192.png','lennox-logo.jpg','PanelStock_SOP.pdf','push-sw.js','CNAME'];
fs.mkdirSync(out,{recursive:true});
for (const file of files) fs.copyFileSync(path.join(root,file),path.join(out,file));
// Version styles and workshop assets so published changes bypass browser caches.
const indexPath=path.join(out,'index.html');
let indexHtml=fs.readFileSync(indexPath,'utf8');
for(const asset of ['fabrication-display.js','fabrication-display.css','schedule-auto-refresh.js','cnc-part-rows.js','cnc-main-panel-groups.js','cnc-recuts.js','cnc-panel-area-repair.js','cnc-sticker-parser.js','cnc-sticker-review.js','cnc-sticker-areas.js','cnc-sheet-stock-edit.js','cnc-order-qa-reset.js','cnc-order-id-reupload.js','qa-panel-area-import.js','qa-assembly-caps.js','schedule-move.js','user-bulk-import.js','user-bulk-import.css','reports-page.js','org-chart.js','org-chart.css','purchase-requests.js','purchase-requests.css','offcut-labels.js','tab-workspace.js','panelstock-client.js','tailwind.css','workshop-stock.js','workshop-stock.css','excel-order-actions.js','excel-order-actions.css','tracker-tab-handoff.js','order-dispatch-reversal.js','site-order-bulk-dispatch.js','dispatch-workspace.js','order-lead-times.js','order-production-plan.js','order-materials.js','order-materials.css','order-dispatch-progress.js','active-orders-report.js']){
 const version=require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(out,asset))).digest('hex').slice(0,12);
 indexHtml=indexHtml.replace(new RegExp(asset.replace('.', '\\.')+'\\?v=[^"\\x27]+','g'),asset+'?v='+version);
}
fs.writeFileSync(indexPath,indexHtml);
fs.cpSync(path.join(root,'sign-in'),path.join(out,'sign-in'),{recursive:true});
fs.cpSync(path.join(root,'cad'),path.join(out,'cad'),{recursive:true});
// TV links use the same versioned assets even when opened outside the app shell.
const tvPath=path.join(out,'fabrication-tv.html');
let tvHtml=fs.readFileSync(tvPath,'utf8');
for(const asset of ['fabrication-display.js','fabrication-display.css']){
 const version=require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(out,asset))).digest('hex').slice(0,12);
 tvHtml=tvHtml.replace(new RegExp(asset.replace('.', '\\.')+'\\?v=[^"\\x27]+','g'),asset+'?v='+version);
}
fs.writeFileSync(tvPath,tvHtml);
const pdfRoot=path.join(root,'node_modules/pdfjs-dist');
const pdfOut=path.join(out,'cad/pdfjs');
fs.mkdirSync(pdfOut,{recursive:true});
for(const name of ['pdf.min.mjs','pdf.worker.min.mjs']) fs.copyFileSync(path.join(pdfRoot,'build',name),path.join(pdfOut,name));
for(const name of ['cmaps','standard_fonts','wasm']) fs.cpSync(path.join(pdfRoot,name),path.join(pdfOut,name),{recursive:true});
fs.copyFileSync(path.join(pdfRoot,'LICENSE'),path.join(pdfOut,'LICENSE'));
fs.writeFileSync(path.join(out,'.nojekyll'),'');
for(const file of ['index.html','cad/cad.js','sign-in/index.html','sign-in/manage/index.html']){
 const text=fs.readFileSync(path.join(out,file),'utf8');
 if(!text.includes('https://panelstock-reports.matthewlakerdis.workers.dev')||text.includes('panelstock-reports-staging')) throw Error('Production API configuration invalid: '+file);
}
console.log('Production website built with PDF assets in dist-production');

require('./version-cad.cjs')(out);

