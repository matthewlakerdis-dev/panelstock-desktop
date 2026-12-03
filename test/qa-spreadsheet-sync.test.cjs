const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const helper=source.slice(source.indexOf('  async function qaFetchJson('),source.indexOf('  function qaValidateQueue('));
const component=source.slice(source.indexOf('  function qaSpreadsheetProjectKey('),source.indexOf('  function QaCenter('));
const project='Example / Facade';
const workbook='https://example.sharepoint.com/sites/Jobs/Shared%20Documents/Project/Tracker.xlsm';
const otherWorkbook='https://example.sharepoint.com/sites/Jobs/Shared%20Documents/Other/Tracker.xlsx';
const connection=(extra={})=>({project,workbookUrl:workbook,revision:1,enabled:true,feedPath:'/qa-excel/data/'+'a'.repeat(64),...extra});
const settings=(connections=[])=>({ok:true,projects:[project,'Second project'],connections});
const response=(body,status=200)=>Response.json(body,{status});
const zip=()=>new Response(new Uint8Array([80,75,3,4,1,2,3]),{headers:{'Content-Type':'application/zip'}});
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function deferred(){let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};}
function nodes(tree){if(Array.isArray(tree))return tree.flatMap(nodes);return tree&&typeof tree==='object'?[tree,...nodes(tree.children),...nodes(tree.props?.action)]:[];}
function text(tree){if(Array.isArray(tree))return tree.map(text).join(' ');return tree&&typeof tree==='object'?text(tree.children):tree==null||typeof tree==='boolean'?'':String(tree);}
const button=(tree,label)=>nodes(tree).find(node=>node.tag==='button'&&text(node).trim()===label);
function clock(){let now=0,next=0;const timers=new Map();return {setTimeout(callback,delay){const id=++next;timers.set(id,{callback,at:now+delay});return id;},clearTimeout(id){timers.delete(id);},tick(ms){now+=ms;for(const [id,timer]of [...timers])if(timer.at<=now){timers.delete(id);timer.callback();}},size:()=>timers.size};}
function harness({fetcher,isAdmin=true}={}){
 const states=[],refs=[],effects=[],calls=[],closed=[],downloads=[],revoked=[],timers=clock();let cursor=0,refCursor=0;
 class BrowserURL extends URL{}
 BrowserURL.createObjectURL=blob=>{downloads.push({blob});return 'blob:setup';};BrowserURL.revokeObjectURL=url=>revoked.push(url);
 const context={AbortController,Response,Blob,Uint8Array,URL:BrowserURL,setTimeout:timers.setTimeout,clearTimeout:timers.clearTimeout,Map,Set,PanelStock:{username:'admin',apiFetch:async(url,options)=>{calls.push({url,options,body:options?.body?JSON.parse(options.body):undefined});return fetcher?fetcher(url,options):response(settings());}},BAKED_WORKER_URL:'https://worker.test',document:{createElement(){return {click(){downloads.at(-1).fileName=this.download;},remove(){}};},body:{appendChild(){}}},import_react:{createElement:(tag,props,...children)=>({tag,props:props||{},children})},useState(initial){const i=cursor++;if(!(i in states))states[i]=typeof initial==='function'?initial():initial;return [states[i],value=>states[i]=typeof value==='function'?value(states[i]):value];},useRef(initial){const i=refCursor++;return refs[i]||(refs[i]={current:initial});},useEffect(callback){effects.push(callback);}};
 vm.createContext(context);vm.runInContext(helper+component,context);
 const render=()=>{cursor=refCursor=0;return context.QaSpreadsheetSyncSetup({username:'admin',isAdmin,onClose:()=>closed.push(true)});};
 const mount=async()=>{render();const cleanups=effects.splice(0).map(effect=>effect());context.cleanup=()=>cleanups.forEach(cleanup=>cleanup?.());await settle();};
 const choose=value=>nodes(render()).find(node=>node.tag==='select').props.onChange({target:{value}});
 const edit=value=>nodes(render()).find(node=>node.tag==='input'&&node.props.type==='url').props.onChange({target:{value}});
 const enable=value=>nodes(render()).find(node=>node.tag==='input'&&node.props.type==='checkbox').props.onChange({target:{checked:value}});
 const submit=()=>nodes(render()).find(node=>node.tag==='form').props.onSubmit({preventDefault(){}});
 return {render,mount,choose,edit,enable,submit,calls,closed,downloads,revoked,timers,states,context,unmount:()=>context.cleanup?.()};
}

test('spreadsheet settings are admin-only and show cloud activation accurately',async()=>{
 const denied=harness({isAdmin:false});await denied.mount();assert.equal(denied.calls.length,0);assert.match(text(denied.render()),/Admin access/);denied.unmount();
 const h=harness();await h.mount();assert.equal(h.calls[0].url,'https://worker.test/qa/excel/settings');assert.ok(h.calls[0].options.signal);assert.match(text(h.render()),/Cloud setup is required in Microsoft Power Automate before automatic updates can run/);assert.match(text(h.render()),/purple/);assert.equal(button(h.render(),'Download cloud setup').props.disabled,true);h.unmount();
});

test('each project loads its own saved workbook and unsaved drafts survive project changes',async()=>{
 const h=harness({fetcher:()=>response(settings([connection(),connection({project:'Second project',workbookUrl:otherWorkbook,revision:3,enabled:false})]))});await h.mount();h.choose(project);assert.doesNotMatch(JSON.stringify(h.render()),new RegExp('a'.repeat(64)),'private feed token is not rendered');assert.equal(nodes(h.render()).find(n=>n.tag==='input'&&n.props.type==='url').props.value,workbook);h.edit(workbook+'?draft=1');h.choose('Second project');assert.equal(nodes(h.render()).find(n=>n.tag==='input'&&n.props.type==='url').props.value,otherWorkbook);assert.equal(button(h.render(),'Download cloud setup').props.disabled,true);h.choose(project);assert.equal(nodes(h.render()).find(n=>n.tag==='input'&&n.props.type==='url').props.value,workbook+'?draft=1');assert.equal(button(h.render(),'Download cloud setup').props.disabled,true);h.unmount();
});

test('saving uses the selected project and revision exactly once and does not claim the flow is live',async()=>{
 const pending=deferred(),h=harness({fetcher:(url,options)=>options?.method==='POST'?pending.promise:response(settings([connection()]))});await h.mount();h.choose(project);h.edit(otherWorkbook);h.enable(false);h.submit();h.submit();assert.equal(h.calls.length,2);assert.deepEqual(h.calls[1].body,{project,workbookUrl:otherWorkbook,expectedRevision:1,enabled:false});assert.equal(button(h.render(),'Saving…').props.disabled,true);
 pending.resolve(response({...settings([connection({workbookUrl:otherWorkbook,revision:2,enabled:false})]),connection:connection({workbookUrl:otherWorkbook,revision:2,enabled:false})}));await settle();assert.match(text(h.render()),/Connection saved.*configure Microsoft Power Automate/);assert.equal(button(h.render(),'Download cloud setup').props.disabled,true);assert.doesNotMatch(text(h.render()),/Sync is live|Connected successfully/);h.unmount();
});

test('stale settings refresh retains typed changes and retries using the new revision',async()=>{
 let reads=0,posts=0;const h=harness({fetcher:(url,options)=>{
  if(options?.method==='POST'){posts++;return posts===1?response({error:'Connection changed. Refresh.'},409):response({...settings([connection({workbookUrl:otherWorkbook,revision:3})]),connection:connection({workbookUrl:otherWorkbook,revision:3})});}
  reads++;return response(settings([connection({revision:reads===1?1:2,workbookUrl:reads===1?workbook:workbook+'?new=1'})]));
 }});await h.mount();h.choose(project);h.edit(otherWorkbook);h.submit();await settle();assert.equal(button(h.render(),'Save connection').props.disabled,true);assert.ok(button(h.render(),'Refresh saved connection'));button(h.render(),'Refresh saved connection').props.onClick();await settle();assert.equal(nodes(h.render()).find(n=>n.tag==='input'&&n.props.type==='url').props.value,otherWorkbook);assert.match(text(h.render()),/Your edits are retained/);h.submit();await settle();assert.equal(h.calls.filter(c=>c.body)[1].body.expectedRevision,2);assert.equal(button(h.render(),'Download cloud setup').props.disabled,false);h.unmount();
});

test('load errors and malformed saved settings retry without a write',async()=>{
 for(const broken of [{ok:true,projects:[project],connections:[connection({revision:0})]},{ok:true,projects:[4],connections:[]}]){let attempts=0;const h=harness({fetcher:()=>response(++attempts===1?broken:settings())});await h.mount();assert.match(text(h.render()),/could not be verified/);button(h.render(),'Refresh connections').props.onClick();await settle();assert.equal(h.calls.length,2);assert.equal(h.calls.some(c=>c.options?.method==='POST'),false);h.unmount();}
});

test('workbook links require Microsoft HTTPS and save responses must match the draft',async()=>{
 const h=harness({fetcher:(url,options)=>options?.method==='POST'?response({...settings([connection({workbookUrl:otherWorkbook})]),connection:connection({workbookUrl:otherWorkbook})}):response(settings())});await h.mount();h.choose(project);
 for(const link of ['http://example.sharepoint.com/a.xlsm','https://unrelated.example/a.xlsm','https://user:password@example.sharepoint.com/a.xlsm']){h.edit(link);assert.equal(button(h.render(),'Save connection').props.disabled,true);}
 h.edit(workbook);h.submit();await settle();assert.match(text(h.render()),/saved.*could not be confirmed/);assert.equal(button(h.render(),'Download cloud setup').props.disabled,true);h.unmount();
});

test('saved enabled connection downloads one authenticated ZIP after twenty seconds',async()=>{
 const pending=deferred(),h=harness({fetcher:url=>url.includes('/setup/')?pending.promise:response(settings([connection()]))});await h.mount();h.choose(project);const action=button(h.render(),'Download cloud setup');action.props.onClick();action.props.onClick();assert.equal(h.calls.length,2);assert.equal(h.calls[1].url,'https://worker.test/qa/excel/setup/Example%20%2F%20Facade');h.timers.tick(25000);await settle();assert.equal(h.calls[1].options.signal.aborted,false);pending.resolve(zip());await settle();assert.equal(h.downloads.length,1);assert.equal(h.downloads[0].fileName,'Example _ Facade - QA spreadsheet cloud setup.zip');assert.match(text(h.render()),/Complete its Microsoft Power Automate steps/);h.timers.tick(60000);assert.deepEqual(h.revoked,['blob:setup']);h.unmount();
});

test('ZIP download deadline covers body reads and permits retry',async()=>{
 const body=deferred();let reads=0;const h=harness({fetcher:url=>url.includes('/setup/')?++reads===1?{ok:true,headers:new Headers({'Content-Type':'application/zip'}),blob:()=>body.promise}:zip():response(settings([connection()]))});await h.mount();h.choose(project);button(h.render(),'Download cloud setup').props.onClick();await settle();h.timers.tick(120000);await settle();assert.equal(h.calls[1].options.signal.aborted,true);assert.match(text(h.render()),/download took too long/);assert.equal(button(h.render(),'Download cloud setup').props.disabled,false);button(h.render(),'Download cloud setup').props.onClick();await settle();assert.equal(h.downloads.length,1);h.unmount();
});

test('corrupt or non-ZIP downloads show errors and never create a download',async()=>{
 for(const bad of [()=>new Response('<html>error</html>',{headers:{'Content-Type':'text/html'}}),()=>new Response('broken',{headers:{'Content-Type':'application/zip'}})]){const h=harness({fetcher:url=>url.includes('/setup/')?bad():response(settings([connection()]))});await h.mount();h.choose(project);button(h.render(),'Download cloud setup').props.onClick();await settle();assert.match(text(h.render()),/ZIP/);assert.equal(h.downloads.length,0);h.unmount();}
});

test('leaving setup cancels requests and late responses cannot affect another account',async()=>{
 for(const exit of ['close','unmount','account']){const pending=deferred(),h=harness({fetcher:()=>pending.promise});await h.mount();const before=JSON.stringify(h.states);if(exit==='close')button(h.render(),'← Back to QA Centre').props.onClick();else if(exit==='unmount')h.unmount();else h.context.PanelStock.username='another-user';if(exit!=='account')assert.equal(h.calls[0].options.signal.aborted,true);pending.resolve(response(settings([connection()])));await settle();assert.equal(JSON.stringify(h.states),before);h.unmount();}
 const pending=deferred(),h=harness({fetcher:url=>url.includes('/setup/')?pending.promise:response(settings([connection()]))});await h.mount();h.choose(project);button(h.render(),'Download cloud setup').props.onClick();h.context.PanelStock.username='another-user';pending.resolve(zip());await settle();assert.equal(h.downloads.length,0);h.unmount();
});
