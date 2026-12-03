'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const {createRequire}=require('node:module'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');

for(const target of ['production','staging'])test(`${target} build publishes the area review helper before the fabrication display`,()=>{
 const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'panelstock-area-repair-build-')),out=path.join(temporary,'website'),script=path.join(root,'scripts',`build-${target}.cjs`);
 try{
  const original=fs.readFileSync(script,'utf8'),outputDeclaration=`const out = path.join(root, 'dist-${target}');`;
  assert.ok(original.includes(outputDeclaration),'isolate the real builder output');
  vm.runInNewContext(original.replace(outputDeclaration,'const out = '+JSON.stringify(out)+';'),{require:createRequire(script),__dirname:path.dirname(script),console:{log(){}}},{filename:script});
  const assetPath=path.join(out,'cnc-panel-area-repair.js');assert.ok(fs.existsSync(assetPath),'published package includes the area review helper');
  let expected=fs.readFileSync(path.join(root,'cnc-panel-area-repair.js'));
  if(target==='staging')expected=Buffer.from(expected.toString('utf8').replaceAll('https://panelstock-reports.matthewlakerdis.workers.dev','https://panelstock-reports-staging.matthewlakerdis.workers.dev').replaceAll('https://cnc.panelstockhq.com','https://panelstock-reports-staging.matthewlakerdis.workers.dev').replaceAll('https://tv.panelstockhq.com','https://panelstock-reports-staging.matthewlakerdis.workers.dev'));
  const shipped=fs.readFileSync(assetPath);assert.deepEqual(shipped,expected,'artifact matches the environment’s source');
  const html=fs.readFileSync(path.join(out,'index.html'),'utf8'),scripts=[...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/g)].map(match=>match[1]),version=createHash('sha256').update(shipped).digest('hex').slice(0,12),reference='cnc-panel-area-repair.js?v='+version;
  assert.deepEqual(scripts.filter(src=>src.split('?')[0]==='cnc-panel-area-repair.js'),[reference]);
  const reviewIndex=scripts.indexOf(reference),displayIndex=scripts.findIndex(src=>src.split('?')[0]==='fabrication-display.js');assert.ok(displayIndex>reviewIndex,'load review support before the display that opens it');
  let networkCalls=0,urlWrites=0;const context={URL,URLSearchParams,location:{href:'https://web.panelstockhq.com/?page=fabrication-tv',search:'?page=fabrication-tv'},history:{replaceState(){urlWrites++;},pushState(){urlWrites++;}},fetch(){networkCalls++;throw Error('Loading a helper must not submit or fetch a repair');}};context.window=context;context.globalThis=context;
  vm.runInNewContext(shipped.toString('utf8'),context,{filename:assetPath});
  assert.equal(typeof context.PanelStockCncPanelAreaRepair?.Dialog,'function');assert.equal(typeof context.PanelStockCncPanelAreaRepair?.takeInitialPrefill,'function');assert.equal(networkCalls,0,'loading the published module never saves a correction');assert.equal(urlWrites,0,'loading the module leaves the current URL intact');
 }finally{fs.rmSync(temporary,{recursive:true,force:true});}
});

function pageFixture({initial=null,username='admin',flush=async()=>{},pending=()=>false,apiFetch=async()=>({ok:true,json:async()=>({ok:true,revision:1})})}={}){
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),start=html.indexOf('  function FabricationTvPage('),end=html.indexOf('\n  function ',start+5);assert.ok(start>=0&&end>start);
 const hooks=[],effects=[],calls=[],mounts=[];let cursor=0,tree,prefills=0;
 const jsx=(type,props,key)=>({type,props:props||{},key}),view={refreshes:0,destroyed:0,refresh(){this.refreshes++;},destroy(){this.destroyed++;}};
 const context={username,PanelStock:{username,outbox:{flush:async owner=>{calls.push({kind:'flush',owner});await flush(owner);},pending},apiFetch:async(url,options)=>{calls.push({kind:'request',url,options});return apiFetch(url,options);}},BAKED_WORKER_URL:'https://worker.example',AbortSignal,import_react:{},import_jsx_runtime:{jsx,jsxs:jsx},window:{PanelStockCncPanelAreaRepair:{Dialog:props=>jsx('repair-dialog',props),takeInitialPrefill(){prefills++;return initial;}},PanelStockFabricationDisplay:{mount(node,options){mounts.push({node,options});return view;}}},useRef(initial){const index=cursor++;return hooks[index]||(hooks[index]={current:initial});},useState(initial){const index=cursor++;if(!(index in hooks))hooks[index]=typeof initial==='function'?initial():initial;return[hooks[index],value=>{hooks[index]=typeof value==='function'?value(hooks[index]):value;}];},useEffect(callback,deps){const index=cursor++,old=hooks[index];if(!old||deps.some((value,i)=>!Object.is(value,old.deps[i]))){hooks[index]={deps,cleanup:old?.cleanup};effects.push(()=>{old?.cleanup?.();hooks[index].cleanup=callback();});}}};
 context.import_react.useCallback=(callback,deps)=>{const index=cursor++,old=hooks[index];if(!old||deps.some((value,i)=>!Object.is(value,old.deps[i])))hooks[index]={callback,deps};return hooks[index].callback;};
 vm.runInNewContext(html.slice(start,end)+'\nglobalThis.Page=FabricationTvPage;',context);
 function nodes(value){if(arguments.length===0)value=tree;if(Array.isArray(value))return value.flatMap(node=>nodes(node));return value&&typeof value==='object'?[value,...nodes(value.props?.children)]:[];}
 function render(nextUsername=context.username){context.username=nextUsername;cursor=0;effects.length=0;tree=context.Page({username:nextUsername});for(const node of nodes())if(node.props?.ref)node.props.ref.current={id:'fabrication-root'};for(const effect of effects)effect();return tree;}
 function dialog(){return nodes().find(node=>node.type===context.window.PanelStockCncPanelAreaRepair.Dialog);}
 render();return{context,calls,mounts,view,render,dialog,nodes,get prefills(){return prefills;}};
}

test('fabrication page opens an initial review without submitting and refreshes only after an explicit successful save',async()=>{
 const initial={project:'141 Queen Street Mall',orderNumber:'BATCH 5',sheetNumber:'1'},f=pageFixture({initial}),review=f.dialog();assert.ok(review);assert.equal(review.props.scope.project,initial.project);assert.equal(review.props.scope.owner,'admin');assert.equal(f.prefills,1);assert.equal(f.calls.length,0,'a URL prefill does not save or request changes');
 f.render();assert.equal(f.dialog().props.request,review.props.request,'rerenders retain the request adapter and current review');assert.equal(f.prefills,1,'rerenders do not consume or overwrite another prefill');assert.equal(f.mounts.length,1);
 const body={action:'preview',sheetNumber:'1'};await review.props.request('/cnc/panel-area',{body});assert.deepEqual(f.calls.map(call=>call.kind),['flush','request']);assert.equal(f.calls[1].url,'https://worker.example/cnc/panel-area');assert.equal(f.calls[1].options.method,'POST');assert.deepEqual(JSON.parse(f.calls[1].options.body),body);assert.equal(f.view.refreshes,0);
 review.props.onSaved();f.render();assert.equal(f.dialog(),undefined);assert.equal(f.view.refreshes,1);assert.equal(f.calls.filter(call=>call.kind==='request').length,1,'refreshing the display does not resubmit a repair');
});

test('fabrication review stays bound to its account across account changes and delayed callbacks',async()=>{
 const f=pageFixture();assert.equal(f.dialog(),undefined);const callback=f.mounts[0].options.onCncAreaReview;callback({project:'141 Queen Street Mall',sheetNumber:'1'});f.render();const review=f.dialog();assert.ok(review);f.context.PanelStock.username='another-admin';
 await assert.rejects(review.props.request('/cnc/panel-area',{body:{action:'save'}}),/account changed/);assert.equal(f.calls.length,0,'a stale review cannot flush or send a save');
 f.render('another-admin');assert.equal(f.dialog(),undefined,'the new account never inherits the old review');callback({project:'Stale project'});f.render('another-admin');assert.equal(f.dialog(),undefined,'old dashboard callbacks cannot open a review after the account changes');assert.equal(f.view.destroyed,1);
});

test('a missing review module reports a recoverable load error without sending the prefilled repair',()=>{
 const f=pageFixture({initial:{project:'141 Queen Street Mall'}});delete f.context.window.PanelStockCncPanelAreaRepair.Dialog;f.render();assert.equal(f.dialog(),undefined);
 const alert=f.nodes().find(node=>node.props?.role==='alert');assert.ok(alert);assert.match(alert.props.children,/review could not be loaded.*Refresh/i);assert.equal(f.calls.length,0);
});

test('fabrication request adapter rechecks the account after syncing and refuses unsynced writes',async()=>{
 const initial={project:'Project'},blocked=pageFixture({initial,pending:()=>true});await assert.rejects(blocked.dialog().props.request('/cnc/panel-area',{body:{action:'save'}}),/Sync your saved changes/);assert.deepEqual(blocked.calls.map(call=>call.kind),['flush']);
 let changed;changed=pageFixture({initial,flush:async()=>{changed.context.PanelStock.username='different';}});await assert.rejects(changed.dialog().props.request('/cnc/panel-area',{body:{action:'save'}}),/account changed/);assert.deepEqual(changed.calls.map(call=>call.kind),['flush']);
 let late;late=pageFixture({initial,apiFetch:async()=>{late.context.PanelStock.username='different';return{ok:true,json:async()=>({ok:true})};}});await assert.rejects(late.dialog().props.request('/cnc/panel-area',{body:{action:'preview'}}),/account changed/);
});
