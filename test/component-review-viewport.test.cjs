'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../qa-assembly-caps.js'),'utf8'),start=source.indexOf('  function fitComponentReviewViewport('),end=source.indexOf('\n  function ',start+10);
function bus(extra={}){const handlers=new Map();return {...extra,addEventListener(name,fn){handlers.set(name,fn);},removeEventListener(name,fn){if(handlers.get(name)===fn)handlers.delete(name);},emit(name){handlers.get(name)?.();},handlers};}
test('review tracks visible viewport size and keyboard offset, then removes its listeners',()=>{
 const view=bus({width:820,height:1180,offsetTop:0,offsetLeft:0}),root=bus({visualViewport:view,innerWidth:820,innerHeight:1180}),values={},fit=vm.runInNewContext(source.slice(start,end)+';fitComponentReviewViewport',{root});
 const cleanup=fit({style:{setProperty:(key,value)=>values[key]=value}});assert.equal(values['--ps-review-height'],'1180px');assert.equal(values['--ps-review-width'],'820px');view.height=430;view.offsetTop=220;view.emit('resize');assert.equal(values['--ps-review-height'],'430px');assert.equal(values['--ps-review-top'],'220px');view.offsetLeft=40;view.emit('scroll');assert.equal(values['--ps-review-left'],'40px');cleanup();assert.equal(view.handlers.size,0);assert.equal(root.handlers.size,0);
});
test('review falls back to window dimensions when visualViewport is unavailable',()=>{
 const root=bus({innerWidth:1024,innerHeight:430}),values={},fit=vm.runInNewContext(source.slice(start,end)+';fitComponentReviewViewport',{root}),cleanup=fit({style:{setProperty:(key,value)=>values[key]=value}});assert.equal(values['--ps-review-height'],'430px');root.innerHeight=300;root.emit('resize');assert.equal(values['--ps-review-height'],'300px');assert.equal(values['--ps-review-top'],'0px');cleanup();assert.equal(root.handlers.size,0);
});
