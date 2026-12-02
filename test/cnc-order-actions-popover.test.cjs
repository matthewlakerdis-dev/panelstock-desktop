'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8'),start=app.indexOf('  function cncOrderActionsPopover('),end=app.indexOf('\n  function ',start+10);
assert.ok(start>=0&&end>start);
function bus(extra={}){
 const listeners=new Map();return Object.assign({listeners,addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(fn);},removeEventListener(type,fn){listeners.get(type)?.delete(fn);},emit(type,event={}){for(const fn of [...(listeners.get(type)||[])])fn({preventDefault(){},stopPropagation(){},...event});},count(){return [...listeners.values()].reduce((sum,group)=>sum+group.size,0);}},extra);
}
function fixture({native=true,width=1000,height=700,rect={left:800,right:900,top:60,bottom:100}}={}){
 const document=bus({activeElement:null}),window=bus(),observers=[],inside={nodeType:1},outside={nodeType:1};let shows=0,hides=0,focuses=0,open=false;
 const trigger={contains:node=>node===trigger,getBoundingClientRect:()=>rect,focus(){focuses++;document.activeElement=trigger;}};
 const panel=bus({nodeType:1,isConnected:true,hidden:true,style:{},contains:node=>node===panel||node===inside,closest:()=>({querySelector:()=>trigger}),matches:()=>open,setAttribute(){},removeAttribute(){},getBoundingClientRect(){return {height:Math.min(240,Number.parseFloat(this.style.maxHeight)||240)};}});
 if(native){panel.showPopover=()=>{shows++;open=true;panel.emit('toggle',{newState:'open'});};panel.hidePopover=()=>{hides++;open=false;panel.emit('toggle',{newState:'closed'});};}
 const context={window,document,innerWidth:width,innerHeight:height,queueMicrotask,MutationObserver:class{constructor(fn){this.fn=fn;this.active=true;observers.push(this);}observe(){}disconnect(){this.active=false;}}};
 const attach=vm.runInNewContext(app.slice(start,end)+';cncOrderActionsPopover',context);
 const flush=()=>{for(const observer of observers)if(observer.active)observer.fn();};
 return {document,window,panel,trigger,inside,outside,observers,flush,attach,get shows(){return shows;},get hides(){return hides;},get focuses(){return focuses;},get open(){return open;},setVisible(value){panel.hidden=!value;flush();}};
}

test('a hidden order has no global handlers; opening and Escape keep the trigger and state in sync',async()=>{
 const f=fixture();let closes=0;
 const dispose=f.attach(f.panel,()=>{closes++;f.setVisible(false);});
 assert.equal(f.document.count(),0);assert.equal(f.window.count(),0);
 f.setVisible(true);assert.equal(f.open,true);assert.equal(f.shows,1);assert.equal(f.panel.style.left,'600px');assert.equal(f.panel.style.top,'106px');
 f.document.emit('keydown',{key:'Escape'});
 assert.equal(closes,1);assert.equal(f.focuses,1);assert.equal(f.open,false);assert.equal(f.document.count(),0);assert.equal(f.window.count(),0);
 dispose();await Promise.resolve();assert.ok(f.observers.every(observer=>!observer.active));
});

test('replacing a React ref reuses the open popover and latest callback without closing or losing focused options',async()=>{
 const f=fixture();let old=0,current=0;f.panel.hidden=false;
 const first=f.attach(f.panel,()=>old++);f.document.activeElement=f.inside;
 first();const second=f.attach(f.panel,()=>{current++;f.setVisible(false);});await Promise.resolve();
 assert.equal(f.shows,1);assert.equal(f.hides,0);assert.equal(f.document.activeElement,f.inside);assert.equal(f.observers.length,1);
 f.document.emit('pointerdown',{target:f.inside});assert.equal(current,0);
 f.document.emit('pointerdown',{target:f.outside});assert.equal(current,1);assert.equal(old,0);assert.equal(f.focuses,0);
 second();await Promise.resolve();assert.equal(f.document.count(),0);assert.ok(f.observers.every(observer=>!observer.active));
});

test('small-screen placement flips upward, supports a non-Popover browser, and distinguishes menu scrolling from page scrolling',async()=>{
 const f=fixture({native:false,width:390,height:844,rect:{left:270,right:370,top:740,bottom:784}});let closes=0;
 const dispose=f.attach(f.panel,()=>{closes++;f.setVisible(false);});f.setVisible(true);
 assert.equal(f.panel.style.left,'70px');assert.ok(Number.parseFloat(f.panel.style.top)+240<740);
 f.document.emit('scroll',{target:f.panel});assert.equal(closes,0);
 f.document.emit('scroll',{target:f.outside});assert.equal(closes,1);assert.equal(f.document.count(),0);
 dispose();await Promise.resolve();assert.ok(f.observers.every(observer=>!observer.active));
});

test('native light-dismiss updates React state and unmount removes the open popover and its listeners',async()=>{
 const f=fixture();let closes=0;
 const dispose=f.attach(f.panel,()=>{closes++;f.setVisible(false);});f.setVisible(true);
 f.panel.hidePopover();assert.equal(closes,1);assert.equal(f.panel.hidden,true);
 f.setVisible(true);dispose();await Promise.resolve();assert.equal(f.open,false);assert.equal(f.document.count(),0);assert.equal(f.window.count(),0);assert.ok(f.observers.every(observer=>!observer.active));
});

test('zooming or resizing the visual viewport dismisses the menu and removes its viewport listeners',async()=>{
 const f=fixture({rect:{left:270,right:370,top:60,bottom:100}}),viewport=bus({width:390,height:844,offsetLeft:0,offsetTop:0});f.window.visualViewport=viewport;let closes=0;
 const dispose=f.attach(f.panel,()=>{closes++;f.setVisible(false);});f.setVisible(true);assert.equal(viewport.count(),2);
 viewport.emit('resize');assert.equal(closes,1);assert.equal(viewport.count(),0);
 dispose();await Promise.resolve();assert.equal(f.document.count(),0);
});
