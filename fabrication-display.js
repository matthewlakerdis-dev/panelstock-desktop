(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.PanelStockFabricationDisplay=factory();})(typeof window==='object'?window:globalThis,function(){
  'use strict';
  const fields=[['scopeM2','Fabrication scope · m²'],['labourBudget','Panel fabrication wage budget · AUD'],['hourlyWage','Average hourly wage · AUD/hour'],['fabHours','Panel fabrication person-hours worked'],['fabHoursAllocated','Total fabrication hours allocated · person-hours'],['cncDailyTarget','Daily CNC target · panel m²'],['fabDailyTarget','Daily fabrication target · panel m²']];
  const blank=()=>Object.fromEntries(fields.map(([key])=>[key,0]));
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number=value=>Number(value).toLocaleString('en-AU',{maximumFractionDigits:2});
  const areaDetail=value=>Number(value).toLocaleString('en-AU',{maximumFractionDigits:3});
  const count=value=>Number.isSafeInteger(value)&&value>=0?value:0;
  const money=value=>value===null?'—':Number(value).toLocaleString('en-AU',{style:'currency',currency:'AUD',maximumFractionDigits:2,minimumFractionDigits:0});
  const copy=value=>JSON.parse(JSON.stringify(value));
  function editableSettings(settings){
    const draft=copy(settings);
    for(const budget of Object.values(draft.budgets)){budget.fabHours=(budget.cncHours||0)+(budget.fabHours||0);budget.cncHours=0;}
    return draft;
  }
  function tvPageUrl(siteOrigin,token){const url=new URL('/fabrication-tv.html',siteOrigin);url.searchParams.set('token',token);return url.href;}
  function shortTvUrl(apiOrigin,code){
    if(!/^[a-f0-9]{6}$/i.test(code||''))throw Error('The TV address is not ready. Please try again shortly.');
    const origin=new URL(apiOrigin).origin,live=['https://panelstock-reports.matthewlakerdis.workers.dev','https://cnc.panelstockhq.com','https://tv.panelstockhq.com'];
    return new URL('/tv/fabrication/'+code.toLowerCase(),live.includes(origin)?'https://cnc.panelstockhq.com':origin).href;
  }
  function tvDataUrl(apiOrigin,token){const url=new URL('/fabrication-tv/data',apiOrigin);url.searchParams.set('token',token);return url.href;}
  function calculateLabour(budget){const hours=(budget.cncHours||0)+(budget.fabHours||0),cost=budget.hourlyWage>0?Math.round(hours*budget.hourlyWage*100)/100:null,balance=budget.labourBudget>0&&cost!==null?Math.round((budget.labourBudget-cost)*100)/100:null;return {hours,estimatedWages:cost,balance,remainingHours:balance===null?null:Math.max(0,balance)/budget.hourlyWage};}
  function slidesFor(snapshot){return (snapshot?.projects||[]).flatMap(project=>['overview','today'].map(kind=>({project,kind,key:project.id+':'+kind})));}
  function bar(value,total,label){return total>0?`<div class="fdt-meter" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${Math.min(value,total)}" aria-valuetext="${esc(number(value)+' of '+number(total))}"><span style="width:${Math.min(100,Math.max(0,value/total*100))}%"></span></div>`:'';}
  function stat(label,value,unit,context,extra=''){return `<div class="fdt-stat"><h3>${label}</h3><strong>${value}<small>${unit}</small></strong><p>${context}</p>${extra}</div>`;}
  function statisticsDay(iso){const value=new Date(iso);if(!Number.isFinite(value.getTime()))return '';const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(value).map(p=>[p.type,p.value]));return parts.year+'-'+parts.month+'-'+parts.day;}
  function statisticsDateLabel(date){return /^\d{4}-\d{2}-\d{2}$/.test(date||'')?new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Brisbane',day:'numeric',month:'short',year:'numeric'}).format(new Date(date+'T12:00:00+10:00')):'';}
  function statisticsContextMarkup(snapshot,pendingDate=''){
    const date=snapshot.statisticsDate||statisticsDay(snapshot.serverTime),label=statisticsDateLabel(date),historical=date!==statisticsDay(snapshot.serverTime);
    return `<strong>${pendingDate?'Loading '+esc(statisticsDateLabel(pendingDate))+'…':'Daily output · '+esc(label)}</strong><p>${pendingDate?'Showing '+esc(label)+' until ready. ':''}Project totals, targets and labour stay current.</p>${historical?'<small class="fd-history-note">Later corrections can change past daily totals.</small>':''}`;
  }
  function createStatisticsReader(request){
    let version=0;
    return {cancel(){version++;},async read(date=''){
      const current=++version;
      try{
        const [live,dated]=await Promise.all([request('/fabrication-display/data'),date?request('/fabrication-display/history',{date}):Promise.resolve(null)]);
        return current===version?{live,display:dated||live,date}:null;
      }catch(error){if(current!==version)return null;throw error;}
    }};
  }
  function projectSection(p,kind,context={}){
    const historical=Boolean(context.statisticsDate&&context.statisticsDate!==statisticsDay(context.serverTime));
    const b=p.budget,m=p.metrics,l=calculateLabour(b),netOfRecuts=context.cncAreaBasis==='net-of-recuts';
    const previousBasis=context.cncAreaBasis==='completed-sheets'?'Previous sheet totals before recut deductions':'Previous CNC totals';
    const percentage=b.scopeM2>0?Math.round(m.fabricatedM2/b.scopeM2*100):null;
    let title,main;
    if(kind==='overview'){
      title=historical?'Current project overview':'Project overview';
      const missingRecuts=netOfRecuts?count(m.unmeasuredCncRecutParts):0;
      const incomplete=netOfRecuts&&(count(m.unmeasuredCncSheets)>0||missingRecuts>0),unknown=incomplete&&!(m.cncM2>0);
      const cncContext=[(netOfRecuts?'Net panel area':previousBasis)+' · '+number(m.completedSheets)+' sheets cut',incomplete?(unknown?'Net area needs review':'Known net area · total incomplete'):'',netOfRecuts&&m.cncRecutM2>0?'Recut deductions: '+areaDetail(m.cncRecutM2)+' m²':''].filter(Boolean).join('<br>');
      const cncNote=netOfRecuts?'CNC deducts unusable panel area. Replacement area counts once after a successful CNC cut.':previousBasis+' · refresh to load totals after recut deductions.';
      const missingNote=missingRecuts?' '+number(missingRecuts)+' recut '+(missingRecuts===1?'part needs its':'parts need their')+' panel m² recorded.':incomplete?' '+number(m.unmeasuredCncSheets)+' cut sheets have missing recorded panel areas.':'';
      main=`<div class="fdt-stats">${stat('CNC complete',unknown?'—':number(m.cncM2),unknown?'':'m²',cncContext)}${stat('Fabricated / QA approved',number(m.fabricatedM2),'m²','Actual panel area · current QA approvals',bar(m.fabricatedM2,b.scopeM2,'Fabrication scope complete'))}</div><div class="fdt-bottom"><div><span>Sheets awaiting CNC</span><strong>${number(m.pendingSheets)}</strong></div><div><span>Fabrication scope</span><strong>${b.scopeM2>0?number(b.scopeM2)+' m²':'Not configured'}</strong></div><div><span>Fabrication progress</span><strong>${percentage===null?'—':percentage+'%'}</strong></div></div><p class="fdt-note">${cncNote} Fabrication uses current QA-approved actual area.${missingNote}</p>`;
    }else if(kind==='today'){
      title=historical?'Output · '+statisticsDateLabel(context.statisticsDate):"Today's output";
      const hasDailyCounts=['cncTodaySheets','unmeasuredCncTodaySheets'].every(key=>Number.isSafeInteger(m[key])&&m[key]>=0);
      const missingRecuts=netOfRecuts?count(m.unmeasuredCncTodayRecutParts):0;
      const incomplete=netOfRecuts&&(hasDailyCounts&&m.unmeasuredCncTodaySheets>0||missingRecuts>0),unknown=incomplete&&!(m.cncTodayM2>0);
      const counts=hasDailyCounts?number(m.cncTodaySheets)+' '+(m.cncTodaySheets===1?'sheet':'sheets')+' cut':'';
      const target=b.cncDailyTarget>0?(historical?'Current target ':'Target ')+number(b.cncDailyTarget)+' panel m²':'Daily target not configured';
      const cncContext=[netOfRecuts?'After recut deductions':previousBasis+' · refresh to load net totals',incomplete?(unknown?(missingRecuts?'Recut panel area not recorded':'Sheet panel area not recorded'):'Known net area · total incomplete'):'',netOfRecuts&&m.cncTodayRecutM2>0?'Recut deductions: '+areaDetail(m.cncTodayRecutM2)+' m²':'',counts,target].filter(Boolean).join('<br>');
      const missingNote=missingRecuts?number(missingRecuts)+' recut '+(missingRecuts===1?'part needs its':'parts need their')+' panel m² recorded.':incomplete?number(m.unmeasuredCncTodaySheets)+' '+(m.unmeasuredCncTodaySheets===1?'sheet has':'sheets have')+' missing recorded panel m².':'';
      const repair=missingRecuts&&context.allowCncAreaRepair?'<div class="fd-actions"><button type="button" data-cnc-area-review="'+esc(p.id)+'">Record CNC areas</button></div>':'';
      const cncExtra=incomplete?'<p>'+missingNote+'</p>'+repair:netOfRecuts?bar(m.cncTodayM2,b.cncDailyTarget,'Daily CNC target'):'';
      main=`<div class="fdt-stats">${stat(historical?'CNC on selected date':'CNC today',unknown?'—':number(m.cncTodayM2),unknown?'':'m²',cncContext,cncExtra)}${stat(historical?'Fabricated on selected date':'Fabricated today',number(m.fabricatedTodayM2),'m²',b.fabDailyTarget>0?(historical?'Current target ':'Target ')+number(b.fabDailyTarget)+' panel m²':'Daily target not configured',bar(m.fabricatedTodayM2,b.fabDailyTarget,'Daily fabrication target'))}</div><p class="fdt-note">${historical?'Completed CNC sheets and approved panel area on '+esc(statisticsDateLabel(context.statisticsDate)):'Today\'s completed CNC sheets and approved panel area'} · Australia/Brisbane.</p>`;
    }else{
      title=historical?'Current labour budget · admin only':'Labour budget · admin only';
      const over=l.balance!==null&&l.balance<0;
      main=`<div class="fdt-stats">${stat('Estimated wages used',money(l.estimatedWages),'',b.labourBudget>0?'Wage budget '+money(b.labourBudget):'Wage budget not configured',l.estimatedWages!==null?bar(l.estimatedWages,b.labourBudget,'Wage budget used'):'')}${stat(over?'Over wage budget':'Wage budget remaining',money(l.balance===null?null:Math.abs(l.balance)),'',l.balance===null?'Enter a wage budget and hourly wage':over?'Budget exceeded':number(l.remainingHours)+' person-hours at the entered wage')}</div><div class="fdt-bottom"><div><span>Average hourly wage</span><strong>${b.hourlyWage>0?money(b.hourlyWage)+'/hr':'Not entered'}</strong></div><div><span>Panel fabrication hours</span><strong>${number(l.hours)} h</strong></div><div><span>Total fabrication hours allocated</span><strong>${b.fabHoursAllocated>0?number(b.fabHoursAllocated)+' h':'Not entered'}</strong></div></div><p class="fdt-note">Wage-only estimate at the current average rate. Excludes super, leave, insurance and overheads. Hours are entered manually.</p>`;
    }
    return {title,main,percentage};
  }
  function updatedAt(snapshot){return snapshot?.serverTime?new Date(snapshot.serverTime).toLocaleString('en-AU',{timeZone:'Australia/Brisbane',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';}
  function dashboardMarkup(snapshot,stale=false){
    const projects=snapshot?.projects||[];
    const status=stale?'Connection lost · showing last saved data · retrying':`Updated ${updatedAt(snapshot)} AEST · refreshes every 30 seconds`;
    return `<div class="fd-dashboard-heading"><div><h3>Project status</h3><p>${projects.length} ${projects.length===1?'project':'projects'} shown · production metrics shared with the TV</p></div><span class="${stale?'fd-error':''}" role="status">${esc(status)}</span></div>${projects.length?`<div class="fd-project-cards">${projects.map(p=>{
      const progress=projectSection(p,'overview',{...snapshot,allowCncAreaRepair:true}).percentage;
      return `<article class="fd-project-card"><header class="fd-card-heading"><div><p>${esc(p.projectNumber||'Project')}</p><h3>${esc(p.name)}</h3></div><span class="fd-progress">${progress===null?'Scope not configured':progress+'% fabricated'}</span></header><div class="fd-project-sections">${['overview','today','budget'].map(kind=>{const {title,main}=projectSection(p,kind,{...snapshot,allowCncAreaRepair:true});return `<section class="fd-metrics fd-${kind}"><h4>${title}</h4>${main}</section>`;}).join('')}</div></article>`;
    }).join('')}</div>`:'<div class="fd-empty"><h3>No projects selected</h3><p>Choose existing projects under Configure projects &amp; budgets, then save to show their status here and on the optional TV display.</p></div>'}`;
  }
  function tvMarkup(slide,snapshot,index,total,stale){
    if(slide&&!['overview','today'].includes(slide.kind))slide=null;
    if(!slide)return snapshot?`<div class="fdt-empty"><h2>No projects selected</h2><p>Select existing projects in Fabrication tracker settings and save to start the slideshow.</p></div>`:`<div class="fdt-empty"><h2>${stale?'Display unavailable':'Loading fabrication display…'}</h2><p>${stale?'Open a fresh TV link from Fabrication tracker settings. Retrying automatically.':'Connecting to the saved display.'}</p></div>`;
    const {project:p,kind}=slide,b=p.budget,m=p.metrics;
    const {title,main,percentage}=projectSection(p,kind,{...snapshot,allowCncAreaRepair:false}),time=updatedAt(snapshot);
    return `<header class="fdt-head"><div><p>LENNOX FACADES / FABRICATION</p><h2>${esc(p.name)}</h2></div><span>${esc(p.projectNumber||'Project status')}</span></header><div class="fdt-layout"><aside><span>Fabricated</span><strong>${percentage===null?'—':percentage+'%'}</strong><p>${b.scopeM2>0?'of configured scope':'Set fabrication scope'}</p><div><span>Approved panel area</span><b>${number(m.fabricatedM2)} m²</b></div></aside><section class="fdt-main"><h2>${title}</h2>${main}</section></div><footer class="fdt-footer"><span class="${stale?'fdt-stale':''}">${stale?'Connection lost · last saved data · retrying':'Updated '+esc(time)+' AEST'}</span><span>${index+1} / ${total} · ${title}</span></footer>`;
  }
  function requestWith(fetcher,base){return async function(path,body){const response=await fetcher(base+path,{cache:'no-store',signal:AbortSignal.timeout(20000),...(body!==undefined?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const data=await response.json();if(!response.ok)throw Error(data.error||'The fabrication display could not be loaded.');return data;};}
  function createPlayer(container,{controls=true,onChange}={}){
    let snapshot=null,index=0,timer=null,playing=true,stale=false,seconds=15,destroyed=false;
    container.innerHTML=`<div class="fdt-screen" data-screen></div>${controls?'<div class="fdt-controls"><button type="button" data-prev>Previous</button><button type="button" data-play>Pause</button><button type="button" data-next>Next</button><button type="button" data-fullscreen>Full screen</button></div>':''}`;
    function render(){if(destroyed)return;const slides=slidesFor(snapshot);index=slides.length?index%slides.length:0;container.querySelector('[data-screen]').innerHTML=tvMarkup(slides[index],snapshot,index,slides.length,stale);const button=container.querySelector('[data-play]');if(button){button.textContent=playing?'Pause':'Play';button.setAttribute('aria-pressed',String(playing));}onChange?.(slides[index]);}
    function restart(){clearInterval(timer);if(playing&&!destroyed)timer=setInterval(()=>{if(document.hidden)return;index++;render();},seconds*1000);}
    const click=event=>{const button=event.target.closest('button');if(!button)return;if(button.hasAttribute('data-prev')){index=Math.max(0,index-1);render();restart();}if(button.hasAttribute('data-next')){index++;render();restart();}if(button.hasAttribute('data-play')){playing=!playing;render();restart();}if(button.hasAttribute('data-fullscreen')){const result=document.fullscreenElement?document.exitFullscreen?.():container.requestFullscreen?.();result?.catch(()=>{});}};
    container.addEventListener('click',click);render();restart();
    return {update(data){snapshot=data;stale=false;const next=data.slideSeconds||15;if(seconds!==next){seconds=next;restart();}render();},stale(){stale=true;render();},destroy(){destroyed=true;clearInterval(timer);container.removeEventListener('click',click);}};
  }
  function mount(root,options){
    const owner=options.username,current=()=>!destroyed&&(!options.currentUsername||options.currentUsername()===owner);
    const request=requestWith(options.apiFetch,options.workerUrl),statisticsReader=createStatisticsReader(request);
    let destroyed=false,data=null,draft=null,editorId='',busy=false,dirty=false,generation=0,polling=false,stale=false,projectQuery='',statisticsDate='',dashboardSnapshot=null,statisticsGeneration=0;
    root.classList.add('fd-app','fd-admin');
    root.innerHTML='<p role="status">Loading projects and display settings…</p>';
    let player=null;
    function cancelStatistics(){statisticsReader.cancel();statisticsGeneration++;polling=false;if(data)updateDateControl();}
    function updateDateControl(){const input=root.querySelector('[data-statistics-date]');if(input){input.value=statisticsDate||statisticsDay(data.snapshot.serverTime);input.max=statisticsDay(data.snapshot.serverTime);}updateStatisticsContext();}
    function updateStatisticsContext(pendingDate=''){
      if(!data)return;
      const toolbar=root.querySelector('[data-statistics-toolbar]'),context=root.querySelector('[data-statistics-context]'),dashboard=root.querySelector('[data-dashboard]');
      if(!toolbar||!context)return;
      const markup=statisticsContextMarkup(dashboardSnapshot||data.snapshot,pendingDate);
      if(context.innerHTML!==markup)context.innerHTML=markup;
      toolbar.setAttribute('aria-busy',String(!!pendingDate));dashboard?.setAttribute('aria-busy',String(!!pendingDate));
      if(pendingDate){const input=toolbar.querySelector('[data-statistics-date]');if(input)input.value=pendingDate;}
    }
    const message=(text,error=false)=>{if(!current())return;const el=root.querySelector('[data-message]');if(el){el.textContent=text;el.setAttribute('role',error?'alert':'status');el.classList.toggle('fd-error',error);}};
    const budgetFor=id=>({...blank(),...draft.budgets[id]});
    function updateProjects(){
      const query=projectQuery.trim().toLocaleLowerCase('en-AU');let visible=0;
      for(const row of root.querySelectorAll('[data-project-row]')){row.hidden=!row.dataset.search.includes(query);if(!row.hidden)visible++;row.classList.toggle('is-editing',row.dataset.projectRow===editorId);const button=row.querySelector('[data-edit-project]');button.setAttribute('aria-pressed',String(row.dataset.projectRow===editorId));}
      const count=root.querySelector('[data-project-count]');if(count)count.textContent=draft.projectIds.length+' selected';
      const results=root.querySelector('[data-project-results]');if(results)results.textContent=visible+' of '+data.projects.filter(p=>p.active!==false).length+' projects';
      const empty=root.querySelector('[data-project-empty]');if(empty)empty.hidden=visible>0;
      const visibility=root.querySelector('[data-editor-visibility]');if(visibility){const shown=draft.projectIds.includes(editorId);visibility.textContent=shown?'Shown on TV':'Hidden from TV';visibility.classList.toggle('is-shown',shown);}
    }
    function renderEditor(){
      const editor=root.querySelector('[data-job-fields]'),p=data.projects.find(p=>p.id===editorId);
      if(!p){editor.innerHTML='<p class="fd-hint">No existing projects are available. Add projects in the Projects screen.</p>';updateProjects();return;}
      const values=budgetFor(editorId),labels={scopeM2:['Fabrication scope','m²'],labourBudget:['Wage budget','AUD'],hourlyWage:['Average hourly wage','AUD / hour'],fabHours:['Panel fabrication','person-hours'],fabHoursAllocated:['Total fabrication hours allocated','person-hours'],cncDailyTarget:['CNC','panel m² / day'],fabDailyTarget:['Fabrication','panel m² / day']};
      const field=key=>{const [label,unit]=labels[key],fullLabel=fields.find(([name])=>name===key)[1];return `<label>${label}<span class="fd-unit">${unit}</span><input aria-label="${esc(fullLabel)}" type="number" name="${key}" value="${values[key]||''}" min="0" max="${key==='hourlyWage'?10000:key==='labourBudget'?100000000:key==='scopeM2'?10000000:1000000}" step="0.01" inputmode="decimal" placeholder="Not entered"></label>`;};
      editor.innerHTML=`<div class="fd-job-summary"><div><strong>${esc(p.name)}</strong>${p.projectNumber?`<small>Project ${esc(p.projectNumber)}</small>`:''}</div><span data-editor-visibility></span></div>${[['Scope, wage budget & allocation',['scopeM2','labourBudget','hourlyWage','fabHoursAllocated']],['Panel fabrication hours worked',['fabHours']],['Daily output targets',['cncDailyTarget','fabDailyTarget']]].map(([title,keys])=>`<fieldset class="fd-field-group"><legend>${title}</legend><div class="fd-fields ${keys.length===3?'fd-fields-three':''}">${keys.map(field).join('')}</div></fieldset>`).join('')}<p class="fd-hint fd-budget-help">Allocated fabrication hours are entered separately from hours worked. Wage budget covers panel fabrication wages only. Person-hours count each worker's time. Enter zero or leave blank when a value is unknown.</p>`;
      updateProjects();
    }
    function updatePreview(){
      if(!current()||!data)return;
      const open=root.querySelector('[data-tv-preview]')?.open;
      if(open&&!player){player=createPlayer(root.querySelector('[data-player]'));player.update(data.snapshot);if(stale)player.stale();}
      if(!open&&player){player.destroy();player=null;root.querySelector('[data-player]').replaceChildren();}
    }
    function render(){
      if(!current())return;
      const configOpen=root.querySelector('[data-config]')?.open??!data.snapshot.projects.length,previewOpen=root.querySelector('[data-tv-preview]')?.open||false;
      player?.destroy();player=null;const active=data.projects.filter(p=>p.active!==false);
      if(!active.some(p=>p.id===editorId))editorId=active[0]?.id||'';
      root.innerHTML=`<div class="fd-heading"><div><h2>Fabrication tracker</h2><p>Live project output, progress and labour budgets. Use the TV slideshow as an optional display.</p></div><div class="fd-actions"><button type="button" data-refresh>Refresh status</button><button type="button" data-configure>Configure projects &amp; budgets</button><button type="button" data-tv-link>TV link</button><button type="button" data-open-tv>Open TV display</button></div></div><section class="fd-date-toolbar" data-statistics-toolbar aria-label="Daily statistics" aria-busy="false"><div class="fd-date-controls"><label>Statistics date<input type="date" data-statistics-date value="${esc(statisticsDate||statisticsDay(data.snapshot.serverTime))}" max="${esc(statisticsDay(data.snapshot.serverTime))}" required></label><button type="button" data-statistics-today>Today</button></div><div class="fd-date-context" data-statistics-context role="status" aria-live="polite" aria-atomic="true">${statisticsContextMarkup(dashboardSnapshot||data.snapshot)}</div><span class="fd-tv-live"><span aria-hidden="true"></span>TV stays live</span></section><p data-message role="status" aria-live="polite"></p><div data-dashboard>${dashboardMarkup(dashboardSnapshot||data.snapshot,stale)}</div><details class="fd-disclosure" data-config ${configOpen?'open':''}><summary>Configure projects &amp; budgets</summary><form data-settings><div class="fd-settings"><section class="fd-project-panel" aria-label="Projects to display"><div class="fd-panel-heading"><h3>Projects to display</h3><span data-project-count aria-live="polite"></span></div><p class="fd-hint">Select projects for the dashboard and TV. Use Edit to update a budget.</p><label class="fd-project-search">Find a project<input type="search" data-project-search value="${esc(projectQuery)}" placeholder="Search name or number" autocomplete="off"></label><p class="fd-project-results" data-project-results aria-live="polite"></p><div class="fd-projects" role="region" aria-label="Available projects" tabindex="0">${active.map(p=>`<div class="fd-project" data-project-row="${esc(p.id)}" data-search="${esc((p.name+' '+(p.projectNumber||'')).toLocaleLowerCase('en-AU'))}"><label class="fd-project-check"><input type="checkbox" data-project="${esc(p.id)}" ${draft.projectIds.includes(p.id)?'checked':''}><span>${esc(p.name)}${p.projectNumber?`<small>${esc(p.projectNumber)}</small>`:''}</span></label><button type="button" data-edit-project="${esc(p.id)}" aria-label="Edit budget for ${esc(p.name)}" aria-pressed="false">Edit</button></div>`).join('')}<p class="fd-project-empty" data-project-empty>No matching projects.</p></div><label class="fd-duration"><span>Slide duration<small>Seconds per slide · 5–60</small></span><input aria-label="Seconds per slide" name="slideSeconds" type="number" min="5" max="60" step="1" value="${draft.slideSeconds}" required></label><p class="fd-hint fd-selection-help">New projects stay hidden until selected and saved.</p></section><section class="fd-budget-panel" aria-label="Project budget editor"><div class="fd-editor-heading"><h3>Project budget &amp; targets</h3><label>Existing project<select data-editor aria-label="Existing project" ${active.length?'':'disabled'}>${active.map(p=>`<option value="${esc(p.id)}" ${p.id===editorId?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label></div><div data-job-fields></div></section></div><div class="fd-save"><span data-save-note>Settings apply to this dashboard and every TV using the display link.</span><div class="fd-actions"><button type="submit">Save display settings</button><button type="button" data-reload>Reload settings</button></div></div></form></details><details class="fd-disclosure" data-tv-preview ${previewOpen?'open':''}><summary>TV slideshow preview · optional</summary><p class="fd-hint">The slideshow shows production metrics only. Labour details stay on this administrator screen.</p><div class="fd-player" data-player></div></details>`;
      renderEditor();updatePreview();
    }
    async function load(){if(busy||!current())return;busy=true;cancelStatistics();const seq=++generation;try{const next=await request('/fabrication-display');if(!current()||seq!==generation)return;data=next;if(!statisticsDate||!dashboardSnapshot)dashboardSnapshot=next.snapshot;draft=editableSettings(next.settings);draft.projectIds=draft.projectIds.filter(id=>data.projects.some(p=>p.id===id&&p.active!==false));dirty=false;stale=false;render();}catch(error){if(current()){if(!data)root.innerHTML='<p data-message role="alert"></p>';message(error.message,true);}}finally{busy=false;if(statisticsDate&&current())refresh();}}
    async function refresh(date=statisticsDate,force=false){
      if((polling&&!force)||busy||!data||!current())return;
      polling=true;const seq=++statisticsGeneration,settingsGeneration=generation;
      if(force){message('');updateStatisticsContext(date||statisticsDay(data.snapshot.serverTime));}
      try{
        const next=await statisticsReader.read(date);
        if(!next||!current()||seq!==statisticsGeneration||settingsGeneration!==generation)return;
        if(next.live.revision<data.settings.revision||next.display.revision<data.settings.revision)return;
        data.snapshot=next.live;dashboardSnapshot=next.display;statisticsDate=next.date;stale=false;
        root.querySelector('[data-dashboard]').innerHTML=dashboardMarkup(dashboardSnapshot);
        updateDateControl();player?.update(next.live);if(force)message('');
      }catch(error){
        if(current()&&seq===statisticsGeneration&&settingsGeneration===generation){
          if(force){updateDateControl();message(error.message+' The previous statistics are retained.',true);}
          else{stale=true;root.querySelector('[data-dashboard]').innerHTML=dashboardMarkup(dashboardSnapshot||data.snapshot,true);}
        }
      }finally{if(seq===statisticsGeneration){polling=false;if(force&&current()&&settingsGeneration===generation)updateDateControl();}}
    }
    function markDirty(){dirty=true;const note=root.querySelector('[data-save-note]');if(note)note.textContent='Unsaved changes · dashboard and TV show the last saved values.';message('');}
    const change=event=>{if(event.target.hasAttribute('data-statistics-date')){
      if(!current()||!data)return;if(busy){updateDateControl();return;}
      const value=event.target.value;
      if(!value||!event.target.validity.valid){updateDateControl();message('Choose today or a valid previous date.',true);return;}
      refresh(value===statisticsDay(data.snapshot.serverTime)?'':value,true);return;
    }if(!current()||!draft||busy)return;const target=event.target;if(target.hasAttribute('data-editor')){editorId=target.value;renderEditor();return;}if(target.hasAttribute('data-project')){const ids=new Set(draft.projectIds);target.checked?ids.add(target.dataset.project):ids.delete(target.dataset.project);draft.projectIds=data.projects.filter(p=>p.active!==false&&ids.has(p.id)).map(p=>p.id);markDirty();updateProjects();}if(target.name==='slideSeconds'){draft.slideSeconds=Number(target.value);markDirty();}};
    const input=event=>{if(!current()||!draft||busy)return;if(event.target.hasAttribute('data-project-search')){projectQuery=event.target.value;updateProjects();return;}if(!fields.some(([key])=>key===event.target.name))return;draft.budgets[editorId]={...budgetFor(editorId),[event.target.name]:Number(event.target.value)};markDirty();};
    const submit=async event=>{if(!event.target.hasAttribute('data-settings'))return;event.preventDefault();if(busy||!current())return;busy=true;generation++;cancelStatistics();const button=event.target.querySelector('button[type="submit"]');button.disabled=true;button.textContent='Saving…';const controls=[...event.target.querySelectorAll('input,select,button')];for(const control of controls)control.disabled=true;try{const next=await request('/fabrication-display',{expectedRevision:draft.revision,projectIds:draft.projectIds,slideSeconds:draft.slideSeconds,budgets:draft.budgets});if(!current())return;data=next;if(!statisticsDate||!dashboardSnapshot)dashboardSnapshot=next.snapshot;draft=editableSettings(next.settings);draft.projectIds=draft.projectIds.filter(id=>data.projects.some(p=>p.id===id&&p.active!==false));dirty=false;stale=false;render();message('Settings saved. The dashboard is updated; TVs will update on their next refresh.');}catch(error){message(error.message+' Your entries are retained.',true);}finally{busy=false;if(current()&&button.isConnected){for(const control of controls)control.disabled=false;button.textContent='Save display settings';}if(statisticsDate&&current())refresh();}};
    const click=async event=>{const button=event.target.closest('button');if(!button||!current())return;if(button.hasAttribute('data-cnc-area-review')){const snapshot=dashboardSnapshot||data?.snapshot,projectId=button.dataset.cncAreaReview;if(busy||!snapshot?.projects.some(project=>project.id===projectId))return;options.onCncAreaReview?.({projectId,date:snapshot.statisticsDate||statisticsDay(snapshot.serverTime)});return;}if(button.hasAttribute('data-statistics-today')){if(busy)return;await refresh('',true);return;}if(button.hasAttribute('data-edit-project')){if(busy)return;editorId=button.dataset.editProject;root.querySelector('[data-editor]').value=editorId;renderEditor();return;}if(button.hasAttribute('data-refresh')){button.disabled=true;await refresh();if(current())button.disabled=false;}if(button.hasAttribute('data-configure')){const config=root.querySelector('[data-config]');config.open=true;config.querySelector('summary').focus();config.scrollIntoView({block:'start',behavior:'smooth'});}if(button.hasAttribute('data-reload')){if(dirty){const discard=options.confirm?await options.confirm({title:'Reload display settings?',message:'Discard unsaved changes and load the saved display settings?',confirmLabel:'Reload settings'}):window.confirm('Discard unsaved display settings?');if(!discard)return;}await load();}if(button.hasAttribute('data-open-tv')||button.hasAttribute('data-tv-link')){
      const opening=button.hasAttribute('data-open-tv');
      if(opening&&!data?.snapshot.projects.length){message('Select at least one project and save the settings first.',true);return;}
      const tab=opening?window.open('about:blank','_blank'):null;if(tab)tab.opener=null;button.disabled=true;
      try{
        const shared=await request('/fabrication-display/share',{});
        if(!current()){tab?.close();return;}
        const url=shortTvUrl(options.workerUrl,shared.code);
        if(tab)tab.location.replace(url);
        else{
          let copied=false;
          if(!opening){try{await navigator.clipboard.writeText(url);copied=true;}catch{}}
          if(!current())return;
          if(options.showCopy)await options.showCopy({title:'Fabrication TV address',message:(copied?'Address copied. ':'')+'Open this address in the TV browser. It refreshes automatically.',value:url});
          else{const status=root.querySelector('[data-message]'),input=document.createElement('input'),link=document.createElement('a');input.readOnly=true;input.value=url;input.setAttribute('aria-label','Fabrication TV address');input.addEventListener('focus',()=>input.select());link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open TV display';status.textContent=copied?'TV address copied. ':'Select and copy the TV address: ';status.append(input,link);}
        }
      }catch(error){tab?.close();message(error.message,true);}finally{if(current())button.disabled=false;}
    }};

    const toggle=event=>{if(current()&&root.contains(event.target)&&event.target.hasAttribute('data-tv-preview'))updatePreview();};
    const keydown=event=>{if(event.key==='Enter'&&event.target.hasAttribute('data-project-search'))event.preventDefault();};
    root.addEventListener('toggle',toggle,true);
    root.addEventListener('change',change);root.addEventListener('input',input);root.addEventListener('submit',submit);root.addEventListener('click',click);root.addEventListener('keydown',keydown);
    load();const refreshTimer=setInterval(refresh,30000);
    return {refresh:(date=statisticsDate)=>data?refresh(date===statisticsDay(data.snapshot.serverTime)?'':date,true):undefined,destroy(){destroyed=true;generation++;cancelStatistics();clearInterval(refreshTimer);player?.destroy();root.removeEventListener('toggle',toggle,true);root.removeEventListener('change',change);root.removeEventListener('input',input);root.removeEventListener('submit',submit);root.removeEventListener('click',click);root.removeEventListener('keydown',keydown);root.replaceChildren();}};
  }
  function mountTV(root){
    root.classList.add('fd-app','fd-tv-only');const player=createPlayer(root),token=globalThis.PANELSTOCK_FABRICATION_CREDENTIAL||new URLSearchParams(location.search).get('code')||new URLSearchParams(location.search).get('token');let destroyed=false,loading=false;
    async function refresh(){if(loading||destroyed)return;loading=true;try{if(!token)throw Error('missing');const response=await fetch(tvDataUrl(globalThis.PANELSTOCK_FABRICATION_WORKER_URL||location.origin,token),{cache:'no-store',signal:AbortSignal.timeout(20000)});if(!response.ok)throw Error('unavailable');const data=await response.json();if(!destroyed)player.update(data);}catch{if(!destroyed)player.stale();}finally{loading=false;}}
    root.querySelector('[data-screen]').innerHTML='<div class="fdt-empty"><h2>Loading fabrication display…</h2><p>If this link is unavailable, open a fresh TV link from Fabrication tracker settings.</p></div>';
    refresh();const timer=setInterval(refresh,30000);return {destroy(){destroyed=true;clearInterval(timer);player.destroy();}};
  }
  return {calculateLabour,slidesFor,tvMarkup,dashboardMarkup,tvPageUrl,tvDataUrl,shortTvUrl,editableSettings,statisticsDay,statisticsDateLabel,statisticsContextMarkup,createStatisticsReader,mount,mountTV};
});
