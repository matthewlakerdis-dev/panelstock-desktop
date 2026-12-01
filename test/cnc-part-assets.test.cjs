const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),production='https://panelstock-reports.matthewlakerdis.workers.dev',staging='https://panelstock-reports-staging.matthewlakerdis.workers.dev';
const helpers=['cnc-part-rows.js','cnc-main-panel-groups.js','cnc-sticker-areas.js'];
const productionAssets=['schedule-auto-refresh.js','cnc-sticker-parser.js','cnc-sticker-review.js','cnc-sheet-stock-edit.js','cnc-order-qa-reset.js','cnc-order-id-reupload.js','qa-panel-area-import.js','qa-assembly-caps.js','schedule-move.js','schedule-resize.js','user-bulk-import.js','user-bulk-import.css','index.html','reports-page.js','org-chart.js','org-chart.css','purchase-requests.js','purchase-requests.css','offcut-labels.js','tab-workspace.js','excel-order-actions.js','excel-order-actions.css','tracker-tab-handoff.js','order-dispatch-reversal.js','site-order-bulk-dispatch.js','dispatch-workspace.js','order-lead-times.js','order-production-plan.js','order-materials.js','order-materials.css','order-dispatch-progress.js','active-orders-report.js','pull-refresh.js','workshop-stock.js','workshop-stock.css','panelstock-client.js','toolbox-launcher.js','tailwind.css','icon-192.png','lennox-logo.jpg','PanelStock_SOP.pdf','push-sw.js','CNAME'];
const stagingAssets=['index.html','reports-page.js','org-chart.js','org-chart.css','user-bulk-import.js','user-bulk-import.css','tab-workspace.js','excel-order-actions.js','order-dispatch-reversal.js','site-order-bulk-dispatch.js','active-orders-report.js','purchase-requests.js','purchase-requests.css','offcut-labels.js','workshop-stock.js','workshop-stock.css','panelstock-client.js','tailwind.css','icon-192.png','PanelStock_SOP.pdf','push-sw.js','cad/automatic-pack.js','cad/pdf-pages.js','cad/pdf-lib.min.js','cad/pdf-lib.LICENSE.txt','cad/index.html','cad/cad.js','cad/manual-holes.js','cad/cad-projects.js','cad/sheet-planner.js','cad/cad.css','cad/visual-editor.js','cad/visual-editor.css','cad/editor-theme.css','cad/embedded.js','cad/pdf-selection.js','cad/pdf-selection.css','cad/outline-correction.js','cad/outline-correction.css','cad/measured-outline.js','cad/sketch-components.js'];
function build(kind,suffix=''){
  const scriptPath=path.join(root,'scripts','build-'+kind+'.cjs'),source=fs.readFileSync(scriptPath,'utf8'),match=source.match(/const files\s*=\s*(\[[^;]+\]);/);assert.ok(match,'builder asset allowlist');
  const files=Array.from(vm.runInNewContext(match[1])),out=path.join(root,'dist-'+kind),store=new Map(),copied=[],written=[],cadVersions=[];
  const seed=(file,value)=>store.set(path.resolve(root,file),Buffer.from(value));
  for(const file of files)seed(file,'fixture '+file+' '+production+' https://cnc.panelstockhq.com https://tv.panelstockhq.com');
  seed('index.html',fs.readFileSync(path.join(root,'index.html')));
  for(const helper of helpers)seed(helper,Buffer.concat([fs.readFileSync(path.join(root,helper)),Buffer.from('\n/* packaging fixture '+suffix+' */\n')]));
  for(const file of ['cad/index.html','cad/cad.js','sign-in/index.html','sign-in/manage/index.html'])seed(file,'<title>Fixture</title>'+production);
  for(const file of ['build/pdf.min.mjs','build/pdf.worker.min.mjs','cmaps/fixture.bcmap','standard_fonts/fixture.pfb','wasm/fixture.wasm','LICENSE'])seed('node_modules/pdfjs-dist/'+file,'pdf fixture '+file);
  const read=(file,encoding)=>{const key=path.resolve(String(file)),value=store.get(key);assert.ok(value,'Unexpected build read: '+key);return encoding?value.toString(encoding):Buffer.from(value);};
  const fakeFs={mkdirSync(){},readFileSync:read,writeFileSync(file,value){const key=path.resolve(String(file));store.set(key,Buffer.from(value));written.push(key);},copyFileSync(from,to){const target=path.resolve(String(to));store.set(target,read(from));copied.push(target);},cpSync(from,to){const origin=path.resolve(String(from)),target=path.resolve(String(to));let count=0;for(const [name,value] of [...store])if(name===origin||name.startsWith(origin+path.sep)){store.set(target+name.slice(origin.length),Buffer.from(value));count++;}assert.ok(count,'Unexpected recursive build source: '+origin);}};
  const context={__dirname:path.dirname(scriptPath),console:{log(){}},require(name){if(name==='node:fs')return fakeFs;if(name==='node:path')return path;if(name==='node:crypto')return crypto;if(name==='./version-cad.cjs')return target=>cadVersions.push(target);throw Error('Unexpected build dependency: '+name);}};
  vm.runInNewContext(source,context,{filename:scriptPath});
  return {files,out,copied,written,cadVersions,read:file=>read(path.join(out,file),'utf8'),source:file=>read(path.join(root,file),'utf8'),has:file=>store.has(path.join(out,file))};
}
for(const kind of ['production','staging']){
  test(kind+' builder copies part and sticker area helpers and content-versions their blocking scripts before the app',()=>{
    const built=build(kind,'one'),html=built.read('index.html'),appStart=html.indexOf('var __defProp =');assert.ok(appStart>0,'inline app bundle marker');
    for(const helper of helpers){
      assert.ok(built.files.includes(helper),helper+' is allowlisted');assert.ok(built.has(helper),helper+' is published');assert.equal(built.read(helper),built.source(helper),helper+' contents copied');
      const hash=crypto.createHash('sha256').update(built.read(helper)).digest('hex').slice(0,12),escape=helper.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),tags=[...html.matchAll(new RegExp('<script\\b([^>]*\\bsrc=["\\x27]'+escape+'\\?v=([^"\\x27]+)["\\x27][^>]*)>','g'))];
      assert.equal(tags.length,1,helper+' has exactly one script');assert.equal(tags[0][2],hash,helper+' uses its emitted content hash');assert.ok(tags[0].index<appStart,helper+' loads before the app');assert.doesNotMatch(tags[0][1],/\b(?:async|defer)\b|\btype\s*=\s*["']module["']/i,helper+' remains a blocking classic script');
    }
    const rebuilt=build(kind,'changed helper content');for(const helper of helpers){const oldHash=crypto.createHash('sha256').update(built.read(helper)).digest('hex').slice(0,12),newHash=crypto.createHash('sha256').update(rebuilt.read(helper)).digest('hex').slice(0,12);assert.notEqual(newHash,oldHash);assert.ok(rebuilt.read('index.html').includes(helper+'?v='+newHash));assert.ok(!rebuilt.read('index.html').includes(helper+'?v='+oldHash));}
  });
  test(kind+' builder retains all existing allowlisted assets and its release boundaries without writing the workspace',()=>{
    const built=build(kind),required=kind==='production'?productionAssets:stagingAssets;
    for(const file of required)assert.ok(built.files.includes(file),'existing asset retained: '+file);
    for(const file of built.files)assert.ok(built.has(file),'allowlisted asset emitted: '+file);
    assert.deepEqual(built.cadVersions,[built.out]);assert.ok(built.copied.every(file=>file.startsWith(built.out+path.sep)));assert.ok(built.written.every(file=>file.startsWith(built.out+path.sep)));
    for(const file of ['cad/pdfjs/pdf.min.mjs','cad/pdfjs/pdf.worker.min.mjs','cad/pdfjs/cmaps/fixture.bcmap','cad/pdfjs/standard_fonts/fixture.pfb','cad/pdfjs/wasm/fixture.wasm','cad/pdfjs/LICENSE'])assert.ok(built.has(file),file);
    if(kind==='production'){assert.ok(built.has('.nojekyll'));for(const file of ['index.html','cad/cad.js','sign-in/index.html','sign-in/manage/index.html']){assert.ok(built.read(file).includes(production));assert.ok(!built.read(file).includes(staging));}}
    else{assert.ok(built.read('index.html').includes(staging));assert.ok(!built.read('index.html').includes(production));assert.ok(built.read('cad/cad.js').includes(staging));assert.match(built.read('robots.txt'),/Disallow: \//);assert.match(built.read('_headers'),/noindex, nofollow/);}
  });
}
