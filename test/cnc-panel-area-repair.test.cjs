'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const api=require('../cnc-panel-area-repair.js');
const hash='a'.repeat(64),otherHash='b'.repeat(64),cutAt='2026-12-03T20:28:55.000Z';
const rows=[['Z5W8-1',.661],['Z5W8-13',.661],['Z5W12-1',.663],['Z5W12-17',.663]].map(([reference,areaM2])=>({reference,areaM2}));
const scope={project:'Area project',date:'2026-12-04',source:{fileName:'BATCH 5 - STICKERS.pdf',sha256:hash},prefillRows:rows};
const sheet=(extra={})=>({key:hash,fingerprint:otherHash,project:scope.project,orderNumber:'BATCH 5',sheetNumber:'1',cutAt,sharedAreaM2:2.65,parts:rows.map((row,index)=>({id:'part-'+index,reference:row.reference,copyNumber:1,cutAt,unusable:index===3,areaM2:null,areaRevision:0})),...extra});
const preview=(sheets=[sheet()])=>({ok:true,restoreEpoch:3,project:{id:'project',name:scope.project},date:scope.date,sheets});
const saved=(s,body)=>({ok:true,revision:11,restoreEpoch:3,project:{id:'project',name:scope.project},date:scope.date,sheetKey:s.key,sharedAreaM2:s.sharedAreaM2,usableAreaM2:body.entries.filter(entry=>!s.parts.find(part=>part.id===entry.id).unusable).reduce((sum,entry)=>sum+entry.areaM2,0),parts:body.entries.map(entry=>({id:entry.id,areaM2:entry.areaM2,areaRevision:entry.expectedAreaRevision+1}))});
const near=(value,expected)=>assert.ok(Math.abs(value-expected)<1e-9,`${value} equals ${expected}`);

function harness(Component,props){
 const hooks=[];let cursor=0,dirty=false,effects=[],tree;
 const React={createElement:(type,props,...children)=>({type,props:{...props,children}}),
  useState(initial){const i=cursor++;if(!(i in hooks))hooks[i]=typeof initial==='function'?initial():initial;return[hooks[i],value=>{hooks[i]=typeof value==='function'?value(hooks[i]):value;dirty=true;}];},
  useRef(initial){const i=cursor++;return hooks[i]||(hooks[i]={current:initial});},
  useEffect(fn,deps){const i=cursor++,old=hooks[i];if(!old||deps.some((v,n)=>!Object.is(v,old.deps[n]))){hooks[i]={deps};effects.push(fn);}},
  useMemo(fn){cursor++;return fn();},useCallback(fn){cursor++;return fn;}};
 function settle(){for(let i=0;i<12;i++){cursor=0;dirty=false;effects=[];tree=Component({...props,React});for(const fn of effects)fn();if(!dirty)return;}throw Error('Unsettled component');}
 function nodes(value=tree){if(Array.isArray(value))return value.flatMap(nodes);if(!value||typeof value!=='object')return[];return[value,...nodes(value.props?.children)];}
 function words(value){if(Array.isArray(value))return value.map(words).join(' ');return value&&typeof value==='object'?words(value.props?.children):value==null||typeof value==='boolean'?'':String(value);}
 async function flush(){for(let i=0;i<8;i++){await Promise.resolve();settle();}}
 function changeArea(reference,value){const input=nodes().find(node=>node.type==='input'&&node.props['aria-label']==='CNC area for '+reference);assert.ok(input,'area input '+reference);input.props.onChange({target:{value}});settle();}
 function confirm(){const reason=nodes().find(node=>node.type==='textarea');if(reason){reason.props.onChange({target:{value:'Verified against Batch 5 stickers'}});settle();}const checkbox=nodes().find(node=>node.type==='input'&&node.props.type==='checkbox');assert.ok(checkbox);checkbox.props.onChange({target:{checked:true}});settle();}
 async function submit(){const form=nodes().find(node=>node.type==='form');assert.ok(form);await form.props.onSubmit({preventDefault(){}});await flush();}
 settle();return {props,settle,nodes,words,flush,changeArea,confirm,submit,get tree(){return tree;}};
}

test('supplied sticker areas prefill a complete physical sheet while the failed piece stays outside usable m²',()=>{
 const s=sheet(),before=JSON.stringify(s),values=api.initialValues(s,rows),summary=api.areaSummary(s,values);
 assert.equal(api.selectPrefilledSheet([s],rows),s.key);assert.equal(summary.valid,true);near(summary.total,2.648);near(summary.usable,1.985);near(summary.unusable,.663);
 const data=preview(),body=api.buildSave({...scope,owner:'Operator'},data,s,values,'Verified source',true,'area-repair-request-0001');
 assert.deepEqual(body.entries,s.parts.map((part,index)=>({id:part.id,areaM2:rows[index].areaM2,expectedAreaRevision:0})));assert.equal(body.sheetKey,s.key);assert.equal(body.expectedFingerprint,s.fingerprint);assert.equal(body.restoreEpoch,3);assert.equal(body.confirmed,true);assert.equal(body.owner,undefined);assert.equal(body.prefillRows,undefined);assert.deepEqual(body.source,scope.source);assert.equal(JSON.stringify(s),before);
});

test('prefill cannot guess between physical sheets or repeated references',()=>{
 const first=sheet(),second=sheet({key:'c'.repeat(64),sheetNumber:'2'});
 assert.equal(api.selectPrefilledSheet([first,second],rows),'');
 const ambiguous=sheet({parts:[{...first.parts[0],id:'first-copy'},{...first.parts[0],id:'second-copy',copyNumber:2}]});
 assert.equal(api.selectPrefilledSheet([ambiguous],[rows[0]]),'');assert.deepEqual(api.initialValues(ambiguous,[rows[0]]),{'first-copy':'','second-copy':''});
 const specified=[{...rows[0],copyNumber:1},{...rows[0],copyNumber:2}];assert.equal(api.selectPrefilledSheet([ambiguous],specified),ambiguous.key);
 assert.equal(api.selectPrefilledSheet([first],rows.slice(0,3)),'');
});

test('all physical areas and explicit confirmation are required before a save can be built',()=>{
 const s=sheet(),data=preview(),values=api.initialValues(s,rows);
 for(const value of ['',0,-1,'not a number',Infinity,100000])assert.equal(api.areaSummary(s,{...values,[s.parts[0].id]:value}).valid,false);
 assert.throws(()=>api.buildSave(scope,data,s,values,'Verified',false,'area-repair-request-0001'));
 assert.throws(()=>api.buildSave(scope,data,s,values,'',true,'area-repair-request-0001'));
 assert.throws(()=>api.buildSave(scope,data,s,{...values,[s.parts[0].id]:'1'},'Verified',true,'area-repair-request-0001'));
});

test('preview verification rejects missing epochs, conflicting identities and unverified data shapes',()=>{
 assert.equal(api.verifyPreview(preview()).ok,true);
 const s=sheet();for(const bad of [{...preview(),ok:false},{...preview(),restoreEpoch:-1},{...preview(),sheets:null},preview([{...s,parts:[s.parts[0],s.parts[0]]}]),preview([{...s,parts:[{...s.parts[0],areaRevision:-1}]}])])assert.throws(()=>api.verifyPreview(bad));
});

test('save success is accepted only for the reviewed exact records, revisions and values',()=>{
 const s=sheet(),body=api.buildSave(scope,preview(),s,api.initialValues(s,rows),'Verified',true,'area-repair-request-0001'),result=saved(s,body);
 assert.equal(api.verifySaved(result,s,body).ok,true);
 for(const bad of [{...result,ok:false},{...result,sheetKey:'f'.repeat(64)},{...result,restoreEpoch:4},{...result,parts:result.parts.slice(1)},{...result,parts:result.parts.map((p,i)=>i?p:{...p,areaM2:5})},{...result,parts:result.parts.map((p,i)=>i?p:{...p,areaRevision:0})}])assert.throws(()=>api.verifySaved(bad,s,body));
});

test('module-load prefill is read-only, bounded and consumed only on the intended dashboard route',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../cnc-panel-area-repair.js'),'utf8');
 function browser(page,raw){const search='?page='+page+'&cncAreas='+encodeURIComponent(raw),location={href:'https://web.panelstockhq.com/'+search,search};let requests=0;const context={URL,URLSearchParams,location,fetch(){requests++;throw Error('No automatic request');}};context.window=context;vm.runInNewContext(source,context);return {api:context.PanelStockCncPanelAreaRepair,get requests(){return requests;}};}
 const valid=browser('fabrication-tv',JSON.stringify(scope)),first=valid.api.takeInitialPrefill();assert.equal(first.project,scope.project);assert.equal(first.prefillRows.length,4);assert.equal(valid.api.takeInitialPrefill(),null);assert.equal(valid.requests,0);
 assert.equal(browser('cnc',JSON.stringify(scope)).api.takeInitialPrefill(),null);
 for(const raw of ['{','null',JSON.stringify({...scope,confirmed:true}),JSON.stringify({...scope,prefillRows:[{reference:'P',areaM2:-1}]}),'x'.repeat(100000)])assert.equal(api.parsePrefill(raw),null);
});

test('opening a prefilled review only previews; a single confirmed save includes failed and good records',async()=>{
 const s=sheet(),data=preview(),calls=[];let accepted;
 const f=harness(api.Dialog,{scope,request:async(url,options)=>{calls.push({url,body:options.body});return url.endsWith('/preview')?data:saved(s,options.body);},onClose(){},onSaved:result=>accepted=result});await f.flush();
 assert.equal(calls.length,1);assert.match(calls[0].url,/\/preview$/);assert.deepEqual(Object.keys(calls[0].body).sort(),['date','project']);assert.equal(calls[0].body.prefillRows,undefined);
 assert.ok(f.nodes().some(n=>n.props.role==='dialog'&&n.props['aria-modal']===true));assert.match(f.words(f.tree),/1\.985/);assert.match(f.words(f.tree),/0\.663/);
 await f.submit();assert.equal(calls.length,1,'confirmation is required');f.confirm();await f.submit();assert.equal(calls.length,2);assert.match(calls[1].url,/\/save$/);assert.equal(calls[1].body.entries.length,4);assert.ok(accepted);assert.equal(accepted.sheetKey,s.key);
});

test('uncertain save retries retain the same physical payload and mutation identity',async()=>{
 const s=sheet(),data=preview(),writes=[];let done=0;
 const f=harness(api.Dialog,{scope,request:async(url,options)=>{if(url.endsWith('/preview'))return data;writes.push(options.body);if(writes.length===1)throw Error('Connection lost');return saved(s,options.body);},onClose(){},onSaved:()=>done++});await f.flush();f.confirm();await f.submit();assert.equal(done,0);await f.submit();assert.equal(writes.length,2);assert.deepEqual(writes[1],writes[0]);assert.equal(writes[1].mutationId,writes[0].mutationId,'retry retains the saved mutation identity');assert.equal(done,1);
});

test('an unverified save response keeps the review open and cannot refresh the dashboard',async()=>{
 const s=sheet(),writes=[];let accepted=0,closed=0;
 const f=harness(api.Dialog,{scope,request:async(url,options)=>{if(url.endsWith('/preview'))return preview();writes.push(options.body);const result=saved(s,options.body);return writes.length===1?{...result,parts:result.parts.slice(1)}:result;},onClose:()=>closed++,onSaved:()=>accepted++});await f.flush();f.confirm();await f.submit();assert.equal(accepted,0);assert.equal(closed,0);assert.match(f.words(f.tree),/could not be verified|do not match/i);
 await f.submit();assert.equal(accepted,1);assert.equal(closed,1);assert.deepEqual(writes[1],writes[0]);
});

test('editing a reviewed individual area clears confirmation before any request can write',async()=>{
 let writes=0;const f=harness(api.Dialog,{scope,request:async(url,options)=>{if(url.endsWith('/preview'))return preview();writes++;return saved(sheet(),options.body);},onClose(){},onSaved(){}});await f.flush();f.confirm();f.changeArea(rows[0].reference,'0.662');assert.equal(f.nodes().find(n=>n.type==='input'&&n.props.type==='checkbox').props.checked,false);await f.submit();assert.equal(writes,0);
});

test('stale review requires a fresh preview and confirmation before it may save again',async()=>{
 let version=0;const old=sheet(),current=sheet({fingerprint:'d'.repeat(64),parts:sheet().parts.map(p=>({...p,areaRevision:1}))}),writes=[];
 const f=harness(api.Dialog,{scope,request:async(url,options)=>{if(url.endsWith('/preview'))return preview([version?current:old]);writes.push(options.body);throw Object.assign(Error('The sheet changed'),{status:409});},onClose(){},onSaved(){assert.fail('Stale data must not be accepted');}});await f.flush();f.confirm();await f.submit();assert.equal(writes.length,1);version=1;
 const refresh=f.nodes().find(n=>n.type==='button'&&/refresh/i.test(f.words(n)));assert.ok(refresh);await refresh.props.onClick();await f.flush();assert.equal(f.nodes().find(n=>n.type==='input'&&n.props.type==='checkbox').props.checked,false);await f.submit();assert.equal(writes.length,1,'refresh never reuses confirmation');
 f.confirm();await f.submit();assert.equal(writes.length,2);assert.notEqual(writes[1].mutationId,writes[0].mutationId);assert.equal(writes[1].expectedFingerprint,current.fingerprint);assert.ok(writes[1].entries.every(e=>e.expectedAreaRevision===1));
});
