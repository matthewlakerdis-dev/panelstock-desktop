(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.PanelStockCncPanelAreaRepair=factory();})(typeof window==='object'?window:globalThis,function(){
  'use strict';
  const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
  const text=(value,max)=>typeof value==='string'&&value.trim().length>0&&value.length<=max&&!/[\u0000-\u001f\u007f]/.test(value);
  const normal=value=>String(value??'').trim().replace(/\s+/g,' ').toLocaleLowerCase('en-AU');
  const counter=value=>Number.isSafeInteger(value)&&value>=0&&value<Number.MAX_SAFE_INTEGER;
  const area=value=>typeof value==='number'&&Number.isFinite(value)&&value>0&&value<=99999;
  const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
  const hash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
  const check=(condition,message)=>{if(!condition)throw Error(message);};
  const cents=value=>Math.round((value+Number.EPSILON)*100);
  const fmt=value=>Number(value).toLocaleString('en-AU',{minimumFractionDigits:3,maximumFractionDigits:6});
  const sourceFor=value=>{
    if(value===undefined)return undefined;
    check(object(value)&&Object.keys(value).every(key=>['fileName','sha256'].includes(key))&&text(value.fileName,200)&&(value.sha256===undefined||hash(value.sha256)),'Review the source drawing reference.');
    return {fileName:value.fileName.trim(),...(value.sha256?{sha256:value.sha256}:{})};
  };
  function scopeRequest(scope){
    check(object(scope)&&date(scope.date),'Choose a project and a valid cut date.');
    check(scope.projectId!==undefined?text(scope.projectId,100):text(scope.project,120),'Choose an existing project.');
    check(scope.orderNumber===undefined||text(scope.orderNumber,200),'Choose the literal order number.');
    return {...(scope.projectId!==undefined?{projectId:scope.projectId}:{project:scope.project}),date:scope.date,...(scope.orderNumber!==undefined?{orderNumber:scope.orderNumber}:{})};
  }
  function parsePrefill(raw){
    try{
      if(typeof raw!=='string'||raw.length>64000)return null;
      const value=JSON.parse(raw);
      check(object(value)&&Object.keys(value).every(key=>['projectId','project','date','orderNumber','source','prefillRows'].includes(key)),'Invalid area review.');
      const scope=scopeRequest(value),source=sourceFor(value.source),rows=value.prefillRows??[];
      check(Array.isArray(rows)&&rows.length<=500,'Review no more than 500 parts.');
      const seen=new Set();
      const prefillRows=rows.map(row=>{
        check(object(row)&&Object.keys(row).every(key=>['reference','areaM2','copyNumber'].includes(key))&&text(row.reference,200)&&area(row.areaM2)&&(row.copyNumber===undefined||Number.isSafeInteger(row.copyNumber)&&row.copyNumber>=1&&row.copyNumber<=500),'Invalid supplied panel area.');
        const key=JSON.stringify([normal(row.reference),row.copyNumber??null]);check(!seen.has(key),'Repeated supplied panel identity.');seen.add(key);
        return {reference:row.reference.trim(),areaM2:row.areaM2,...(row.copyNumber!==undefined?{copyNumber:row.copyNumber}:{})};
      });
      return {...scope,...(source?{source}:{}),prefillRows};
    }catch{return null;}
  }
  let initialPrefill=null;
  try{if(typeof location==='object'){const params=new URLSearchParams(location.search);if(params.get('page')==='fabrication-tv')initialPrefill=parsePrefill(params.get('cncAreas'));}}catch{}
  function takeInitialPrefill(){const value=initialPrefill;initialPrefill=null;return value;}
  function verifyPreview(value){
    check(object(value)&&value.ok===true&&counter(value.restoreEpoch)&&object(value.project)&&text(value.project.id,100)&&text(value.project.name,120)&&date(value.date)&&Array.isArray(value.sheets)&&value.sheets.length<=10000,'The current CNC area review could not be verified.');
    const sheetKeys=new Set(),ids=new Set();
    for(const sheet of value.sheets){
      check(object(sheet)&&hash(sheet.key)&&!sheetKeys.has(sheet.key)&&hash(sheet.fingerprint)&&text(sheet.project,120)&&text(sheet.orderNumber,200)&&text(String(sheet.sheetNumber),100)&&Number.isFinite(Date.parse(sheet.cutAt))&&area(sheet.sharedAreaM2)&&Array.isArray(sheet.parts)&&sheet.parts.length>0&&sheet.parts.length<=500,'The physical sheet identities require review.');
      sheetKeys.add(sheet.key);
      for(const part of sheet.parts){
        check(object(part)&&text(part.id,100)&&!ids.has(part.id)&&text(part.reference,200)&&Number.isSafeInteger(part.copyNumber)&&part.copyNumber>=1&&part.copyNumber<=500&&Number.isFinite(Date.parse(part.cutAt))&&typeof part.unusable==='boolean'&&counter(part.areaRevision)&&(part.areaM2===null||area(part.areaM2)),'The current CNC part identities could not be verified.');
        ids.add(part.id);
      }
    }
    return value;
  }
  const matches=(part,row)=>normal(part.reference)===normal(row.reference)&&(row.copyNumber===undefined||row.copyNumber===part.copyNumber);
  function exactPrefill(sheet,rows){
    if(!Array.isArray(rows)||!rows.length||sheet.parts.length!==rows.length)return false;
    const claims=new Set();
    for(const part of sheet.parts){const choices=rows.map((row,index)=>({row,index})).filter(value=>matches(part,value.row));if(choices.length!==1||claims.has(choices[0].index))return false;claims.add(choices[0].index);}
    return claims.size===rows.length;
  }
  function selectPrefilledSheet(sheets,rows){const selected=sheets.filter(sheet=>exactPrefill(sheet,rows));return selected.length===1?selected[0].key:'';}
  function initialValues(sheet,rows=[]){
    const values={};
    for(const part of sheet.parts){
      values[part.id]=part.areaM2===null?'':String(part.areaM2);
      const supplied=rows.filter(row=>matches(part,row));
      if(supplied.length===1&&sheet.parts.filter(candidate=>matches(candidate,supplied[0])).length===1&&area(supplied[0].areaM2))values[part.id]=String(supplied[0].areaM2);
    }
    return values;
  }
  function areaSummary(sheet,values){
    let total=0,usable=0,unusable=0,all=true;
    for(const part of sheet.parts){const raw=values[part.id],value=typeof raw==='string'&&raw.trim()===''?NaN:Number(raw);if(!area(value)){all=false;continue;}total+=value;if(part.unusable)unusable+=value;else usable+=value;}
    return {total,usable,unusable,valid:all&&cents(total)===cents(sheet.sharedAreaM2)};
  }
  function buildSave(scope,data,sheet,values,reason,confirmed,mutationId){
    const request=scopeRequest(scope);verifyPreview(data);
    check(data.date===request.date&&(request.projectId===undefined||data.project.id===request.projectId)&&(request.project===undefined||normal(data.project.name)===normal(request.project)),'The CNC area review does not match the selected project and date.');
    const current=data.sheets.find(item=>item.key===sheet?.key&&item.fingerprint===sheet?.fingerprint);
    check(current,'Choose a current physical sheet.');sheet=current;
    check(confirmed===true,'Confirm the individual CNC records before saving.');
    check(text(reason,1000),'Enter a source or reason for these individual areas.');
    check(typeof mutationId==='string'&&/^[a-zA-Z0-9-]{16,100}$/.test(mutationId),'Start a new CNC area review.');
    check(areaSummary(sheet,values).valid,'Every area is required, and their total must match the sheet total when rounded to two decimals.');
    const source=sourceFor(scope.source);
    return {projectId:data.project.id,date:data.date,...(request.orderNumber!==undefined?{orderNumber:request.orderNumber}:{}),sheetKey:sheet.key,expectedFingerprint:sheet.fingerprint,restoreEpoch:data.restoreEpoch,mutationId,entries:sheet.parts.map(part=>({id:part.id,areaM2:Number(values[part.id]),expectedAreaRevision:part.areaRevision})),reason:reason.trim(),...(source?{source}:{}),confirmed:true};
  }
  function verifySaved(value,sheet,body){
    check(object(value)&&value.ok===true&&counter(value.revision)&&value.restoreEpoch===body.restoreEpoch&&value.sheetKey===sheet.key&&value.date===body.date&&value.project?.id===body.projectId&&value.sharedAreaM2===sheet.sharedAreaM2&&Array.isArray(value.parts)&&value.parts.length===body.entries.length,'The saved CNC areas could not be verified. Retry the same save.');
    const ids=new Set(),parts=new Map(sheet.parts.map(part=>[part.id,part]));
    for(const saved of value.parts){const entry=body.entries.find(item=>item.id===saved.id);check(entry&&!ids.has(saved.id)&&saved.areaM2===entry.areaM2&&saved.areaRevision===entry.expectedAreaRevision+1,'The saved CNC record areas do not match this review. Retry the same save.');ids.add(saved.id);}
    const expected=body.entries.filter(entry=>!parts.get(entry.id).unusable).reduce((sum,entry)=>sum+entry.areaM2,0);
    check(typeof value.usableAreaM2==='number'&&Number.isFinite(value.usableAreaM2)&&Math.abs(value.usableAreaM2-expected)<1e-8,'The saved usable area does not match these physical parts.');
    return value;
  }
  const newMutation=()=>globalThis.crypto?.randomUUID?.()||('cnc-area-'+Date.now()+'-'+Math.random().toString(36).slice(2));
  function Dialog({React,scope,request,onClose,onSaved}){
    const h=React.createElement,[data,setData]=React.useState(null),[selected,setSelected]=React.useState(''),[values,setValues]=React.useState({}),[reason,setReason]=React.useState(()=>scope.source?.fileName?'Individual CNC areas from '+scope.source.fileName:'Record individual CNC areas after a partial recut'),[confirmed,setConfirmed]=React.useState(false),[busy,setBusy]=React.useState(false),[error,setError]=React.useState(''),[stale,setStale]=React.useState(false),prepared=React.useRef(null),generation=React.useRef(0),alive=React.useRef(true);
    let scopeBody,scopeError='';
    try{scopeBody=scopeRequest(scope);}catch(failure){scopeError=failure.message;}
    const scopeKey=JSON.stringify(scopeBody||{});
    async function load(){
      if(scopeError)return;const version=++generation.current;prepared.current=null;setBusy(true);setError('');setStale(false);setConfirmed(false);
      try{
        const result=verifyPreview(await request('/fabrication-display/cnc-areas/preview',{method:'POST',body:scopeBody}));
        check(result.date===scopeBody.date&&(scopeBody.projectId===undefined||result.project.id===scopeBody.projectId)&&(scopeBody.project===undefined||normal(result.project.name)===normal(scopeBody.project)),'The CNC area review does not match the selected project and date.');
        if(!alive.current||version!==generation.current)return;
        const key=selectPrefilledSheet(result.sheets,scope.prefillRows||[]),sheet=result.sheets.find(item=>item.key===key);
        setData(result);setSelected(key);setValues(sheet?initialValues(sheet,scope.prefillRows):{});
      }catch(failure){if(alive.current&&version===generation.current)setError(failure.message||'The CNC area review could not be loaded.');}
      finally{if(alive.current&&version===generation.current)setBusy(false);}
    }
    React.useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;generation.current++;};},[scopeKey]);
    const sheet=data?.sheets.find(item=>item.key===selected),summary=sheet?areaSummary(sheet,values):null,locked=busy||stale||!!prepared.current;
    function choose(key){if(locked)return;const next=data.sheets.find(item=>item.key===key);setSelected(key);setValues(next?initialValues(next,scope.prefillRows):{});setConfirmed(false);setError('');}
    async function submit(event){
      event.preventDefault();if(busy||stale||!sheet)return;
      let body;
      try{body=prepared.current||buildSave(scope,data,sheet,values,reason,confirmed,newMutation());prepared.current=body;}catch(failure){setError(failure.message);return;}
      setBusy(true);setError('');
      try{
        const saved=verifySaved(await request('/fabrication-display/cnc-areas/save',{method:'POST',body}),sheet,body);
        if(alive.current){onSaved?.(saved);onClose?.();}
      }catch(failure){
        if(!alive.current)return;
        if(failure.status===409){prepared.current=null;setConfirmed(false);setStale(true);}
        setError((failure.message||'The CNC areas could not be saved.')+(failure.status===409?' Refresh and review the current records.':' Your reviewed save is retained; retry the same save.'));
      }finally{if(alive.current)setBusy(false);}
    }
    const button='min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50',input='mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
    return h('div',{role:'dialog','aria-modal':true,'aria-label':'Record individual CNC areas',className:'fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3'},
      h('section',{className:'max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white p-4 shadow-xl sm:p-6'},
        h('div',{className:'flex items-start justify-between gap-3'},h('div',null,h('h2',{className:'text-xl font-semibold text-slate-900'},'Record individual CNC areas'),h('p',{className:'mt-1 text-sm text-slate-600'},'Keep cutting, stock and QA history. Record only the area represented by each CNC record shown.')),h('button',{type:'button',onClick:onClose,disabled:busy,className:button,'aria-label':'Close CNC area review'},'Close')),
        scopeError&&h('p',{role:'alert',className:'mt-3 text-sm text-red-700'},scopeError),
        data&&h('p',{className:'mt-4 text-sm font-semibold text-slate-700'},data.project.name+' · Cut date '+data.date+' · Australia/Brisbane'),
        scope.source?.fileName&&h('p',{className:'mt-1 break-words text-xs text-slate-500'},'Supplied source: '+scope.source.fileName),
        !data&&busy&&h('p',{role:'status',className:'mt-4 text-sm text-slate-600'},'Loading completed sheets…'),
        data&&data.sheets.length===0&&h('p',{role:'status',className:'mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900'},'No complete, individually recorded partial-recut sheet matches this project and cut date. Review its CNC records before recording areas.'),
        data&&data.sheets.length>0&&h('form',{onSubmit:submit,className:'mt-4 space-y-4'},
          h('label',{className:'block text-sm font-semibold text-slate-700'},'Physical CNC sheet',h('select',{'aria-label':'Physical CNC sheet',className:input,value:selected,disabled:locked,onChange:event=>choose(event.target.value)},h('option',{value:''},'Choose a sheet'),data.sheets.map(item=>h('option',{key:item.key,value:item.key},'Order '+item.orderNumber+' · Sheet '+item.sheetNumber+' · '+item.parts.map(part=>part.reference).join(', '))))),
          sheet&&h('div',{className:'space-y-3'},sheet.parts.map(part=>h('div',{key:part.id,className:'rounded-lg border border-slate-200 p-3'},h('div',{className:'flex flex-wrap items-center justify-between gap-2'},h('strong',{className:'text-sm text-slate-900'},part.reference),h('span',{className:part.unusable?'text-xs font-semibold text-red-700':'text-xs text-slate-500'},part.unusable?'Unusable · excluded from usable output':'Usable cut')),h('p',{className:'mt-1 text-xs text-slate-500'},'Record '+part.id.slice(0,12)+' · Cut '+new Date(part.cutAt).toLocaleString('en-AU',{timeZone:'Australia/Brisbane'})),h('label',{className:'mt-2 block text-sm text-slate-700'},'Individual CNC area (m²)',h('input',{'aria-label':'CNC area for '+part.reference,type:'number',inputMode:'decimal',min:'0.000001',max:'99999',step:'any',className:input,value:values[part.id]??'',disabled:locked,onChange:event=>{setValues(current=>({...current,[part.id]:event.target.value}));setConfirmed(false);}}))))),
          sheet&&h('div',{className:'rounded-lg border border-cyan-200 bg-cyan-50 p-3 text-sm text-slate-700'},h('p',null,'All parts: '+fmt(summary.total)+' m² · Sheet panel total: '+fmt(sheet.sharedAreaM2)+' m²'),h('p',{className:'mt-1 font-semibold'},'Usable: '+fmt(summary.usable)+' m² · Unusable: '+fmt(summary.unusable)+' m²'),h('p',{className:'mt-1 text-xs'},'All individual areas, including unusable pieces, must match the original sheet panel total when rounded to two decimals.')),
          sheet&&h('label',{className:'block text-sm font-semibold text-slate-700'},'Source or reason',h('textarea',{'aria-label':'Source or reason',rows:2,maxLength:1000,className:input,value:reason,disabled:locked,onChange:event=>{setReason(event.target.value);setConfirmed(false);}})),
          sheet&&h('label',{className:'flex items-start gap-3 text-sm text-slate-700'},h('input',{type:'checkbox','aria-label':'Confirm individual CNC record areas',className:'mt-1 h-4 w-4 shrink-0',checked:confirmed,disabled:locked,onChange:event=>setConfirmed(event.target.checked)}),h('span',null,'These values represent only the CNC records shown. Exclude caps counted on other records or sheets. I have checked the exact physical records and supplied areas.')),
          sheet&&h('div',{className:'flex flex-wrap justify-end gap-2'},h('button',{type:'button',className:button,onClick:onClose,disabled:busy},'Cancel'),h('button',{type:'submit',disabled:busy||stale||(!prepared.current&&(!summary.valid||!confirmed||!text(reason,1000))),className:'min-h-11 rounded-lg bg-cyan-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50'},busy?'Saving…':prepared.current?'Retry same save':'Save individual CNC areas'))),
        error&&h('p',{role:'alert',className:'mt-4 text-sm text-red-700'},error),
        (stale||!data&&!busy)&&!scopeError&&h('button',{type:'button',onClick:()=>void load(),disabled:busy,className:button+' mt-3'},'Refresh sheet and review again')
      ));
  }
  return {parsePrefill,takeInitialPrefill,scopeRequest,verifyPreview,selectPrefilledSheet,initialValues,areaSummary,buildSave,verifySaved,Dialog};
});
