'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../workshop-stock.js'),'utf8');
function fixture(value='2026-11'){
 const state=[];let cursor=0;const changes=[],React={createElement:(type,props,...children)=>({type,props:props||{},children}),useState:initial=>{const i=cursor++;if(!(i in state))state[i]=typeof initial==='function'?initial():initial;return [state[i],value=>state[i]=typeof value==='function'?value(state[i]):value];},useRef:initial=>{const i=cursor++;if(!(i in state))state[i]={current:initial};return state[i];},useId:()=>':month:',useEffect(){}};
 class BrisbaneBoundary extends Date{constructor(...args){super(...(args.length?args:['2026-11-30T14:30:00Z']));}}
 const context={window:{},Date:BrisbaneBoundary,Intl};vm.runInNewContext(source,context);const Picker=context.window.createStocktakeMonthPicker(React),props={value,onChange:next=>{changes.push(next);props.value=next;}},walk=node=>Array.isArray(node)?node.flatMap(walk):node&&typeof node==='object'?[node,...walk(node.children||[])]:[],render=()=>{cursor=0;return walk(Picker(props));},node=label=>render().find(node=>node.props['aria-label']===label),button=text=>render().find(node=>node.type==='button'&&node.children.includes(text));
 return {props,changes,render,node,button};
}
test('month picker shows selected month, changes year without exporting, and commits one YYYY-MM value',()=>{
 const h=fixture();h.node('Stocktake export month').props.onClick();assert.equal(h.node('November 2026').props['aria-pressed'],true);h.node('Next year').props.onClick();assert.ok(h.node('February 2027'));assert.equal(h.changes.length,0);h.node('February 2027').props.onClick();assert.deepEqual(h.changes,['2027-02']);assert.equal(h.node('Stocktake export month').props['aria-expanded'],false);
});
test('Cancel keeps the existing value and This month uses the Brisbane month at a UTC boundary',()=>{
 const h=fixture();h.node('Stocktake export month').props.onClick();h.node('Previous year').props.onClick();h.button('Cancel').props.onClick();assert.equal(h.props.value,'2026-11');assert.equal(h.changes.length,0);h.node('Stocktake export month').props.onClick();assert.ok(h.node('November 2026'));h.button('This month').props.onClick();assert.deepEqual(h.changes,['2026-12']);
});
test('month keyboard navigation crosses years, supports PageDown and respects the supported year bounds',()=>{
 const h=fixture('2026-12');let focused;const keys=(label,index,key)=>h.node(label).props.onKeyDown({key,target:{dataset:{monthIndex:String(index)}},currentTarget:{querySelector:selector=>({focus:()=>focused=selector})},preventDefault(){},stopPropagation(){}});
 h.node('Stocktake export month').props.onClick();keys('Months in 2026',11,'ArrowRight');assert.ok(h.node('January 2027'));assert.match(focused,/"0"/);keys('Months in 2027',0,'PageDown');assert.ok(h.node('January 2028'));assert.equal(h.changes.length,0);
 const min=fixture('0001-01');min.node('Stocktake export month').props.onClick();assert.equal(min.node('Previous year').props.disabled,true);const max=fixture('9999-12');max.node('Stocktake export month').props.onClick();assert.equal(max.node('Next year').props.disabled,true);
});
test('disabled picker cannot commit a month',()=>{const h=fixture();h.props.disabled=true;assert.equal(h.node('Stocktake export month').props.disabled,true);h.node('November 2026').props.onClick();assert.equal(h.changes.length,0);});
