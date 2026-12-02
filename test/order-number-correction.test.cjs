const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),start=html.indexOf('  function canCorrectOrderNumber('),end=html.indexOf('  function OrderTypeCorrectionModal(',start),source=html.slice(start,end);
const order={id:'site-order-id',orderType:'Panels',project:'Milton Green Hotel',orderNumber:'2',status:'approved',updatedAt:'v1'};
const preview={ok:true,reviewKey:'saved-factory-review',preview:{previousNumber:'2',orderNumber:'101',project:order.project,panels:[{id:'cnc-id',reference:'G-B2',sheetNumber:'32',cut:true}],otherProjects:[],nextProjectNumber:102}};
function fixture(isAdmin=true){
 const state=[],calls=[];let cursor=0,closed=0;
 const context={crypto,Response,document:{activeElement:null},PanelStock:{username:'admin',apiFetch:async(url,options)=>{calls.push({url,body:JSON.parse(options.body)});return Response.json(url.endsWith('/number-preview')?preview:{ok:true,order:{...order,orderNumber:'101',updatedAt:'v2'}});}},BAKED_WORKER_URL:'https://synthetic.example',isPanelOrder:value=>value.orderType==='Panels',import_react:{createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)})},useState(initial){const i=cursor++;if(!(i in state))state[i]=typeof initial==='function'?initial():initial;return[state[i],value=>state[i]=typeof value==='function'?value(state[i]):value];},useRef(initial){const i=cursor++;return state[i]||(state[i]={current:initial});},useEffect(fn){fn();}};
 vm.runInNewContext(source+';globalThis.Modal=OrderNumberCorrectionModal;',context);
 const render=()=>{cursor=0;return context.Modal({order,isAdmin,onSaved:value=>context.saved=value,onClose:()=>closed++});};
 const nodes=node=>node&&typeof node==='object'?[node,...(node.children||[]).flatMap(nodes)]:[],all=()=>nodes(render()),field=name=>all().find(node=>node.props.name===name),button=label=>all().find(node=>node.type==='button'&&node.children.includes(label));
 return {state,calls,context,all,field,button,edit:(name,value)=>field(name).props.onChange({target:{value}}),submit:()=>all().find(node=>node.type==='form').props.onSubmit({preventDefault(){}}),closed:()=>closed};
}
test('admin previews CNC evidence before correcting #2 to #101 with version and retry identity',async()=>{
 const f=fixture();f.edit('orderNumber','101');f.edit('reason','Already cut before Site Orders');assert.ok(f.button('Preview correction'));assert.equal(f.button('Confirm correction'),undefined);await f.submit();assert.equal(f.calls[0].url,'https://synthetic.example/orders/site-order-id/number-preview');assert.equal(f.calls[0].body.orderNumber,'101');assert.equal(f.calls[0].body.expectedUpdatedAt,'v1');assert.equal(f.context.saved,undefined);
 assert.ok(f.all().some(node=>node.children.includes('Panel G-B2 · Sheet 32 · Cut')));await f.submit();assert.equal(f.calls[1].url,'https://synthetic.example/orders/site-order-id/number');assert.equal(f.calls[1].body.reviewKey,preview.reviewKey);assert.match(f.calls[1].body.mutationId,/^[a-f0-9-]{36}$/);assert.equal(f.calls[1].body.reason,'Already cut before Site Orders');assert.equal(f.context.saved.orderNumber,'101');
});
test('editing the number invalidates the preview; non-admins cannot submit',async()=>{
 const f=fixture();f.edit('orderNumber','101');await f.submit();assert.ok(f.button('Confirm correction'));f.edit('orderNumber','102');assert.equal(f.button('Confirm correction'),undefined);assert.ok(f.button('Preview correction'));
 const viewer=fixture(false);assert.equal(viewer.field('orderNumber').props.disabled,true);await viewer.submit();assert.equal(viewer.calls.length,0);
});
test('a lost response keeps the same mutation ID and locks inputs until the correction is retried',async()=>{
 const f=fixture();f.edit('orderNumber','101');f.edit('reason','Already made');await f.submit();const api=f.context.PanelStock.apiFetch;let attempted;
 f.context.PanelStock.apiFetch=async(url,options)=>{attempted=JSON.parse(options.body);throw Error('Load failed');};await f.submit();assert.ok(f.button('Retry correction'));assert.equal(f.field('orderNumber').props.disabled,true);assert.equal(f.field('reason').props.disabled,true);
 f.context.PanelStock.apiFetch=api;await f.submit();assert.equal(f.calls.at(-1).body.mutationId,attempted.mutationId);assert.equal(f.context.saved.orderNumber,'101');
});
test('stale order conflicts keep the entered values and require a new preview',async()=>{
 const f=fixture();f.edit('orderNumber','101');f.edit('reason','Already made');f.context.PanelStock.apiFetch=async()=>Response.json({code:'ORDER_CONFLICT',order:{...order,updatedAt:'latest'}},{status:409});await f.submit();assert.equal(f.field('orderNumber').props.value,'101');assert.equal(f.field('reason').props.value,'Already made');assert.equal(f.button('Preview correction').props.disabled,true);f.button('Reload latest order').props.onClick();assert.equal(f.state[0].expectedUpdatedAt,'latest');assert.equal(f.state[0].review,null);
});
test('duplicate clicks are suppressed and late replies from another account are ignored',async()=>{
 const f=fixture();let finish,count=0;f.context.PanelStock.apiFetch=()=>{count++;return new Promise(resolve=>finish=resolve);};const first=f.submit();await f.submit();assert.equal(count,1);f.context.PanelStock.username='someone-else';finish(Response.json(preview));await first;assert.equal(f.state[0].review,null);assert.equal(f.context.saved,undefined);
});
test('malformed preview or save responses cannot be treated as a confirmed correction',async()=>{
 const f=fixture();f.edit('orderNumber','101');f.context.PanelStock.apiFetch=async()=>Response.json({ok:true});await f.submit();assert.equal(f.state[0].review,null);assert.equal(f.context.saved,undefined);
 const g=fixture();g.edit('orderNumber','101');await g.submit();g.context.PanelStock.apiFetch=async()=>Response.json({ok:true});await g.submit();assert.equal(g.context.saved,undefined);assert.ok(g.button('Retry correction'));assert.equal(g.field('orderNumber').props.disabled,true);
});
test('the correction action appears in View only for eligible admins and saving refreshes the row and open View',()=>{
 const actionStart=html.indexOf('panel.mode==="view"&&canCorrectOrderNumber(panel.order,isAdmin)&&'),actionEnd=html.indexOf('\n',actionStart);
 let chosen;const context={isAdmin:true,panel:{mode:'view',order},canCorrectOrderNumber:(value,admin)=>admin&&value.orderType==='Panels',e:(type,props,...children)=>({type,props,children}),setNumberCorrectionOrder:value=>chosen=value};
 const action=vm.runInNewContext(html.slice(actionStart,actionEnd).replace(/,\s*$/,''),context);action.children[1].props.onClick();assert.equal(chosen,order);context.isAdmin=false;assert.equal(vm.runInNewContext(html.slice(actionStart,actionEnd).replace(/,\s*$/,''),context),false);
 const hookStart=html.indexOf('      numberCorrectionOrder&&e(OrderNumberCorrectionModal,'),hookEnd=html.indexOf('\n',hookStart);let orders=[order],panel={mode:'view',order,base:order},notice,reloads=0;
 const hook=vm.runInNewContext(html.slice(hookStart,hookEnd).replace(/,\s*$/,''),{numberCorrectionOrder:order,OrderNumberCorrectionModal:'modal',isAdmin:true,e:(type,props)=>({type,props}),setNumberCorrectionOrder(){},setOrders:fn=>orders=fn(orders),setPanel:fn=>panel=fn(panel),setNotice:value=>notice=value,loadOrders:()=>reloads++});hook.props.onSaved({...order,orderNumber:'101',updatedAt:'v2'});assert.equal(orders[0].orderNumber,'101');assert.equal(panel.order.orderNumber,'101');assert.equal(panel.base.updatedAt,'v2');assert.match(notice,/#101/);assert.equal(reloads,1);
});
