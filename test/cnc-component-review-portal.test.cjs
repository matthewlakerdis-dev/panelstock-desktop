'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../qa-assembly-caps.js'),'utf8');
test('component review renders in the page body after a menu click and returns focus to the order trigger',()=>{
 const body={},context={document:{body}};vm.createContext(context);vm.runInContext(source,context);const api=context.PanelStockQaAssemblyCaps;
 let state=false,reference;const React={createElement:(type,props)=>({type,props}),useState:()=>[state,value=>state=value],useRef:value=>reference||(reference={current:value})};
 const portals=[],props={React,createPortal:(dialog,container)=>{portals.push({dialog,container});return portals.at(-1);}},trigger={focuses:0,focus(){this.focuses++;}},button={closest:()=>({querySelector:()=>trigger})};
 let node=api.ComponentLinksAction(props);assert.equal(node.type,'button');node.props.onClick({currentTarget:button});assert.equal(state,true);
 node=api.ComponentLinksAction(props);assert.equal(node.container,body,'the review escapes the hidden Actions popover');assert.equal(node.dialog.type,api.ComponentLinksDialog);
 node.dialog.props.onClose();assert.equal(state,false);assert.equal(trigger.focuses,1);assert.equal(api.ComponentLinksAction(props).type,'button');
});
