const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const helper=source.slice(source.indexOf('  async function qaFetchJson('),source.indexOf('  function qaValidateQueue('));
const component=source.slice(source.indexOf('  function QaRecutSelection('),source.indexOf('  function QaCenter('));
const item={id:'failed/id',kind:'panel',status:'recut',project:'Example',orderNumber:'77',sheetNumber:'1',reference:'P-1',history:[{id:'failure',status:'recut',notes:'Original failure'}]};
const candidate=(id,cncStatus,qaStatus)=>({id,reference:'Remade '+id,sheetNumber:'2',cncStatus,qaStatus,completedAt:cncStatus==='pending'?null:'2026-11-30T00:00:00Z',selectionToken:'opaque-'+id});
const candidates=[candidate('in-cnc','pending','awaiting_routing'),candidate('in-qa','completed','awaiting'),candidate('approved','completed','approved')];
const payload=()=>({ok:true,originalId:item.id,candidates});
const response=(body,ok=true)=>({ok,json:async()=>body});
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function deferred(){let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};}
function nodes(tree){if(Array.isArray(tree))return tree.flatMap(nodes);return tree&&typeof tree==='object'?[tree,...nodes(tree.children)]:[];}
function text(tree){if(Array.isArray(tree))return tree.map(text).join(' ');return tree&&typeof tree==='object'?text(tree.children):tree==null||typeof tree==='boolean'?'':String(tree);}
const button=(tree,label)=>nodes(tree).find(node=>node.tag==='button'&&text(node).trim()===label);
function harness({fetcher,isAdmin=true,status='recut',itemExtra={}}={}){
 const states=[],refs=[],effects=[],calls=[],saved=[],closed=[];let cursor=0,refCursor=0,effectCursor=0,choice='',mounted=false;
 const context={AbortController,setTimeout,clearTimeout,Map,Set,PanelStock:{username:'admin',apiFetch:async(url,options)=>{calls.push({url,options,body:options?.body?JSON.parse(options.body):undefined});return fetcher?fetcher(url,options):response(payload());}},BAKED_WORKER_URL:'https://worker.test',import_react:{createElement:(tag,props,...children)=>({tag,props:props||{},children})},useState(initial){const i=cursor++;if(!(i in states))states[i]=typeof initial==='function'?initial():initial;return [states[i],value=>states[i]=typeof value==='function'?value(states[i]):value];},useRef(initial){const i=refCursor++;return refs[i]||(refs[i]={current:initial});},useEffect(callback,deps){const i=effectCursor++;if(!(i in effects)){effects[i]={callback,deps};if(mounted)effects[i].cleanup=callback();}}};
 vm.createContext(context);vm.runInContext(helper+component,context);
 const render=()=>{cursor=refCursor=effectCursor=0;return context.QaRecutSelection({item:{...item,status,...itemExtra},username:'admin',isAdmin,choice,onChoice:value=>{choice=value;},onClose:()=>closed.push(true),onSaved:(result,separate)=>saved.push({result,separate})});};
 const mount=async()=>{render();mounted=true;for(const effect of effects)effect.cleanup=effect.callback();await settle();};
 const select=value=>{nodes(render()).find(node=>node.tag==='select').props.onChange({target:{value}});};
 const submit=()=>nodes(render()).find(node=>node.tag==='form').props.onSubmit({preventDefault(){}});
 return {render,mount,select,submit,calls,saved,closed,states,context,unmount(){for(const effect of effects)effect.cleanup?.();}};
}

test('desktop selector loads scoped CNC and QA panels and requires an explicit selection',async()=>{
 const h=harness();await h.mount();const tree=h.render();
 assert.equal(h.calls[0].url,'https://worker.test/qa/recut/candidates/failed%2Fid');
 assert.equal(h.calls[0].options.method,undefined);assert.ok(h.calls[0].options.signal);
 const options=nodes(tree).filter(node=>node.tag==='option');assert.deepEqual(options.map(option=>option.props.value),['','in-cnc','in-qa','approved']);
 for(const label of ['In CNC · awaiting cut','Awaiting QA','QA approved'])assert.match(text(tree),new RegExp(label));
 assert.equal(button(tree,'Mark as recut').props.disabled,true);assert.ok(button(tree,'Record separate recut'));h.unmount();
});

test('desktop selector saves the exact panel and opaque token once while a request is pending',async()=>{
 const pending=deferred(),h=harness({fetcher:(url,options)=>options?.method==='POST'?pending.promise:response(payload())});await h.mount();h.select('in-cnc');h.submit();h.submit();
 const posts=h.calls.filter(call=>call.options.method==='POST');assert.equal(posts.length,1);assert.equal(posts[0].url,'https://worker.test/qa/recut/resolve?view=queue');
 assert.deepEqual(posts[0].body,{id:item.id,replacementId:'in-cnc',reason:'Remade panel selected by administrator',selectionToken:'opaque-in-cnc'});
 assert.equal(button(h.render(),'Saving…').props.disabled,true);
 const result={ok:true,item:{...item,status:'replaced',replacementId:'in-cnc',qaResolved:false},items:[]};pending.resolve(response(result));await settle();assert.equal(h.saved.length,1);assert.equal(h.saved[0].separate,false);assert.equal(JSON.stringify(h.saved[0].result),JSON.stringify(result));h.unmount();
});

test('desktop selector preserves the choice and token for an explicit save retry',async()=>{
 const h=harness({fetcher:(url,options)=>options?.method==='POST'?response({error:'Selection changed. Refresh panels.'},false):response(payload())});await h.mount();h.select('in-qa');h.submit();await settle();
 assert.match(text(h.render()),/Selection changed/);assert.equal(nodes(h.render()).find(node=>node.tag==='select').props.value,'in-qa');assert.equal(button(h.render(),'Mark as recut').props.disabled,false);
 h.submit();await settle();assert.equal(h.calls.filter(call=>call.options.method==='POST').length,2);assert.deepEqual(h.calls[1].body,h.calls[2].body);assert.equal(h.saved.length,0);h.unmount();
});

test('desktop candidate errors and invalid identities allow refreshing without a write',async()=>{
 for(const broken of [{ok:true,originalId:'wrong',candidates},{ok:true,originalId:item.id,candidates:[{...candidates[0],selectionToken:''}]},{ok:true,originalId:item.id,candidates:[candidates[0],candidates[0]]}]){
  let reads=0;const h=harness({fetcher:()=>response(++reads===1?broken:payload())});await h.mount();assert.match(text(h.render()),/could not be verified/);assert.equal(button(h.render(),'Mark as recut').props.disabled,true);
  button(h.render(),'Refresh panels').props.onClick();await settle();assert.equal(h.calls.length,2);assert.equal(nodes(h.render()).filter(node=>node.tag==='option').length,4);assert.equal(h.saved.length,0);h.unmount();
 }
});

test('desktop keeps the legacy separate recut action only on a failed panel',async()=>{
 const h=harness({fetcher:(url,options)=>options?.method==='POST'?response({ok:true,item:{...item,status:'replaced'},items:[]}):response(payload())});await h.mount();button(h.render(),'Record separate recut').props.onClick();await settle();assert.deepEqual(h.calls[1].body,{id:item.id,reason:'Recut completed and scheduled separately'});assert.equal(h.saved[0].separate,true);h.unmount();
 const replaced=harness({status:'replaced'});await replaced.mount();assert.equal(button(replaced.render(),'Record separate recut'),undefined);replaced.unmount();
});

for(const phase of ['read','save'])for(const action of ['close','unmount','account'])test(`desktop ${phase} ignores late results after ${action}`,async()=>{
 const pending=deferred(),h=harness({fetcher:(url,options)=>phase==='read'||options?.method==='POST'?pending.promise:response(payload())});await h.mount();if(phase==='save'){h.select('in-qa');h.submit();}
 const active=h.calls[h.calls.length-1];if(action==='close')button(h.render(),'Cancel').props.onClick();else if(action==='unmount')h.unmount();else h.context.PanelStock.username='another-admin';
 if(action!=='account')assert.equal(active.options.signal.aborted,true);
 pending.resolve(response(phase==='read'?payload():{ok:true,item:{...item,replacementId:'in-qa'},items:[]}));await settle();assert.equal(h.saved.length,0);if(phase==='read')assert.equal(nodes(h.render()).filter(node=>node.tag==='option').length,0);h.unmount();
});

test('desktop non-admins cannot request or save candidate panels through the selector',async()=>{
 const h=harness({isAdmin:false});await h.mount();assert.equal(h.calls.length,0);assert.equal(button(h.render(),'Mark as recut'),undefined);assert.match(text(h.render()),/Admin access is required/);h.submit();await settle();assert.equal(h.calls.length,0);h.unmount();
});


test('desktop selector rejects direct cap requests and explains same-reference main candidates',async()=>{
 const cap=harness({itemExtra:{qaStandaloneRequired:false,qaAssembly:{role:'cap'}}});await cap.mount();cap.submit();await settle();assert.equal(cap.calls.length,0);assert.equal(button(cap.render(),'Mark as recut'),undefined);assert.match(text(cap.render()),/main panel/);cap.unmount();
 const main=harness({fetcher:()=>response({...payload(),requiresSameReference:true})});await main.mount();assert.match(text(main.render()),/This panel has caps.*same panel reference/);main.unmount();
});
