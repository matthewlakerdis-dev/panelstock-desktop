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
  const reviewIndex=scripts.indexOf(reference),displayIndex=scripts.findIndex(src=>src.split('?')[0]==='fabrication-display.js');assert.ok(displayIndex>reviewIndex,'retain legacy review support before the display');
  let networkCalls=0,urlWrites=0;const context={URL,URLSearchParams,location:{href:'https://web.panelstockhq.com/?page=fabrication-tv',search:'?page=fabrication-tv'},history:{replaceState(){urlWrites++;},pushState(){urlWrites++;}},fetch(){networkCalls++;throw Error('Loading a helper must not submit or fetch a repair');}};context.window=context;context.globalThis=context;
  vm.runInNewContext(shipped.toString('utf8'),context,{filename:assetPath});
  assert.equal(typeof context.PanelStockCncPanelAreaRepair?.Dialog,'function');assert.equal(typeof context.PanelStockCncPanelAreaRepair?.takeInitialPrefill,'function');assert.equal(networkCalls,0,'loading the published module never saves a correction');assert.equal(urlWrites,0,'loading the module leaves the current URL intact');
 }finally{fs.rmSync(temporary,{recursive:true,force:true});}
});

function pageFixture({initial=null,username='admin',activeUsername=username,pending=()=>false,apiFetch=async()=>({ok:true,json:async()=>({ok:true,revision:1})})}={}){
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),start=html.indexOf('  function FabricationTvPage('),end=html.indexOf('\n  function ',start+5);assert.ok(start>=0&&end>start);
 const hooks=[],effects=[],calls=[],mounts=[];let cursor=0,tree,prefills=0,dialogReads=0;
 const jsx=(type,props,key)=>({type,props:props||{},key}),repair=props=>jsx('repair-dialog',props),view={refreshes:0,destroyed:0,refresh(){this.refreshes++;},destroy(){this.destroyed++;}};
 const legacy={takeInitialPrefill(){prefills++;return initial;}};Object.defineProperty(legacy,'Dialog',{get(){dialogReads++;return repair;},configurable:true});
 const context={username,PanelStock:{username:activeUsername,outbox:{flush:async owner=>{calls.push({kind:'flush',owner});},pending},apiFetch:async(url,options)=>{calls.push({kind:'request',url,options});return apiFetch(url,options);},confirm:async options=>{calls.push({kind:'confirm',options});return true;},showCopy:async options=>{calls.push({kind:'copy',options});}},BAKED_WORKER_URL:'https://worker.example',AbortSignal,import_react:{},import_jsx_runtime:{jsx,jsxs:jsx},window:{location:{search:'?page=fabrication-tv&cncAreas='+encodeURIComponent(JSON.stringify(initial))},PanelStockCncPanelAreaRepair:legacy,PanelStockFabricationDisplay:{mount(node,options){mounts.push({node,options});return view;}}},useRef(initial){const index=cursor++;return hooks[index]||(hooks[index]={current:initial});},useState(initial){const index=cursor++;if(!(index in hooks))hooks[index]=typeof initial==='function'?initial():initial;return[hooks[index],value=>{hooks[index]=typeof value==='function'?value(hooks[index]):value;}];},useEffect(callback,deps){const index=cursor++,old=hooks[index];if(!old||deps.some((value,i)=>!Object.is(value,old.deps[i]))){hooks[index]={deps,cleanup:old?.cleanup};effects.push(()=>{old?.cleanup?.();hooks[index].cleanup=callback();});}}};
 context.import_react.useCallback=(callback,deps)=>{const index=cursor++,old=hooks[index];if(!old||deps.some((value,i)=>!Object.is(value,old.deps[i])))hooks[index]={callback,deps};return hooks[index].callback;};
 vm.runInNewContext(html.slice(start,end)+'\nglobalThis.Page=FabricationTvPage;',context);
 function nodes(value){if(arguments.length===0)value=tree;if(Array.isArray(value))return value.flatMap(node=>nodes(node));return value&&typeof value==='object'?[value,...nodes(value.props?.children)]:[];}
 function render(nextUsername=context.username){context.username=nextUsername;cursor=0;effects.length=0;tree=context.Page({username:nextUsername});for(const node of nodes())if(node.props?.ref)node.props.ref.current={id:'fabrication-root'};for(const effect of effects)effect();return tree;}
 function unmount(){for(const hook of hooks)hook?.cleanup?.();}
 render();return{context,calls,mounts,view,render,unmount,nodes,get prefills(){return prefills;},get dialogReads(){return dialogReads;}};
}

test('legacy area-prefill links open the ordinary dashboard without a manual dialog or save',()=>{
 const initial={project:'141 Queen Street Mall',orderNumber:'BATCH 5',date:'2026-12-04',prefillRows:[{reference:'Z5W12-17',areaM2:.663}]},f=pageFixture({initial,pending:()=>true});
 assert.equal(f.mounts.length,1);assert.equal(f.mounts[0].options.username,'admin');assert.equal(f.mounts[0].options.workerUrl,'https://worker.example');
 assert.equal(f.prefills,0,'the page does not consume old prefilled manual repairs');assert.equal(f.dialogReads,0,'the manual dialog is not even loaded');assert.deepEqual(f.calls,[],'dashboard initialization neither flushes writes nor submits an area save');
 assert.equal(f.mounts[0].options.onCncAreaReview,undefined,'normal dashboard navigation cannot reopen the old manual flow');
 assert.equal(f.nodes().filter(node=>typeof node.type==='function').length,0);assert.equal(f.nodes().some(node=>node.props?.role==='alert'),false);
 f.render();assert.equal(f.mounts.length,1,'ordinary rerenders keep the existing dashboard');assert.equal(f.prefills,0);assert.equal(f.dialogReads,0);assert.deepEqual(f.calls,[]);
});

test('the automatic-area dashboard does not depend on the retained legacy repair module',()=>{
 const f=pageFixture({initial:{project:'141 Queen Street Mall'}});delete f.context.window.PanelStockCncPanelAreaRepair;f.render();
 assert.equal(f.mounts.length,1);assert.equal(f.nodes().some(node=>node.props?.role==='alert'),false);assert.deepEqual(f.calls,[]);
});

test('dashboard mounting and cleanup stay bound to the current signed-in account',()=>{
 const blocked=pageFixture({activeUsername:'another-admin'});assert.equal(blocked.mounts.length,0);assert.deepEqual(blocked.calls,[]);
 const f=pageFixture();assert.equal(f.mounts[0].options.currentUsername(),'admin');
 f.context.PanelStock.username='another-admin';assert.equal(f.mounts[0].options.currentUsername(),'another-admin');
 f.render('another-admin');assert.equal(f.view.destroyed,1,'the previous account dashboard is destroyed');assert.equal(f.mounts.length,2);assert.equal(f.mounts[1].options.username,'another-admin');assert.equal(f.mounts[1].options.onCncAreaReview,undefined);
 f.unmount();assert.equal(f.view.destroyed,2);assert.deepEqual(f.calls,[],'changing accounts does not send a legacy repair');
});

test('the ordinary dashboard preserves authenticated fetch and user-interface delegation',async()=>{
 const response={ok:true,json:async()=>({ok:true})},f=pageFixture({apiFetch:async()=>response}),options=f.mounts[0].options,request={cache:'no-store'};
 assert.equal(await options.apiFetch('https://worker.example/fabrication-display/data',request),response);assert.equal(f.calls[0].kind,'request');assert.equal(f.calls[0].url,'https://worker.example/fabrication-display/data');assert.equal(f.calls[0].options,request);
 const confirmation={title:'Display settings'},copy={value:'https://tv.example'};assert.equal(await options.confirm(confirmation),true);await options.showCopy(copy);
 assert.deepEqual(f.calls.map(call=>call.kind),['request','confirm','copy']);assert.equal(f.calls.some(call=>call.options?.method==='POST'),false,'automatic area resolution never synthesizes a manual POST in the page');
});
