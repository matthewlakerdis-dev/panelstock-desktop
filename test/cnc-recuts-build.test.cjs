'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const {createRequire}=require('node:module'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');

for(const target of ['production','staging'])test(`${target} build publishes the executable recut helper referenced by the web app`,()=>{
 const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'panelstock-recuts-build-')),out=path.join(temporary,'website'),script=path.join(root,'scripts',`build-${target}.cjs`);
 try{
  const original=fs.readFileSync(script,'utf8'),outputDeclaration=`const out = path.join(root, 'dist-${target}');`;
  assert.ok(original.includes(outputDeclaration),'builder output path is isolated for this test');
  // Run the complete release builder, including its real copies and versioning.
  vm.runInNewContext(original.replace(outputDeclaration,'const out = '+JSON.stringify(out)+';'),{require:createRequire(script),__dirname:path.dirname(script),console:{log(){}}},{filename:script});
  const assetPath=path.join(out,'cnc-recuts.js');assert.ok(fs.existsSync(assetPath),'the release artifact contains cnc-recuts.js');
  let expected=fs.readFileSync(path.join(root,'cnc-recuts.js'));
  if(target==='staging')expected=Buffer.from(expected.toString('utf8').replaceAll('https://panelstock-reports.matthewlakerdis.workers.dev','https://panelstock-reports-staging.matthewlakerdis.workers.dev').replaceAll('https://cnc.panelstockhq.com','https://panelstock-reports-staging.matthewlakerdis.workers.dev').replaceAll('https://tv.panelstockhq.com','https://panelstock-reports-staging.matthewlakerdis.workers.dev'));
  const shipped=fs.readFileSync(assetPath);assert.deepEqual(shipped,expected,'the shipped helper matches the source for this environment');
  const html=fs.readFileSync(path.join(out,'index.html'),'utf8'),references=[...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/g)].map(match=>match[1]).filter(src=>src.split('?')[0]==='cnc-recuts.js'),version=createHash('sha256').update(shipped).digest('hex').slice(0,12);
  assert.deepEqual(references,['cnc-recuts.js?v='+version],'the published page loads the helper using its actual content hash');
  const context={};vm.runInNewContext(shipped.toString('utf8'),context,{filename:assetPath});
  assert.equal(typeof context.PanelStockCncRecuts?.ReportDialog,'function','the published module exposes unusable-panel reporting');
  assert.equal(typeof context.PanelStockCncRecuts?.Queue,'function','the published module exposes the Recuts queue');
 }finally{fs.rmSync(temporary,{recursive:true,force:true});}
});
