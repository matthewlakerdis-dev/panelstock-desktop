const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {calculateLabour,slidesFor,tvMarkup,dashboardMarkup,tvPageUrl,tvDataUrl,shortTvUrl,editableSettings,statisticsDay,statisticsDateLabel,statisticsContextMarkup,createStatisticsReader}=require('../fabrication-display.js');
const project={id:'existing-project',name:'Existing <project>',budget:{scopeM2:100,labourBudget:24000,hourlyWage:45,cncHours:90,fabHours:180,fabHoursAllocated:320,cncDailyTarget:10,fabDailyTarget:8},metrics:{cncM2:80,fabricatedM2:60,cncTodayM2:5,fabricatedTodayM2:4,pendingSheets:2,completedSheets:20,unmeasuredCncSheets:0}};
test('manual wage calculations distinguish missing values and budget overspend',()=>{
 assert.equal(calculateLabour(project.budget).estimatedWages,12150);
 assert.equal(calculateLabour(project.budget).balance,11850);
 assert.equal(calculateLabour({...project.budget,hourlyWage:50}).balance,10500);
 assert.equal(calculateLabour({...project.budget,hourlyWage:0}).estimatedWages,null);
 assert.equal(calculateLabour({...project.budget,labourBudget:10000}).balance,-2150);
});
test('the slideshow uses only configured projects and renders safe labels and distinct units',()=>{
 const snapshot={projects:[project],slideSeconds:15,serverTime:'2026-11-30T01:00:00Z'},slides=slidesFor(snapshot);
 assert.equal(slides.length,2);assert.deepEqual(slides.map(s=>s.kind),['overview','today']);assert.equal(slidesFor({projects:[]}).length,0);
 const overview=tvMarkup(slides[0],snapshot,0,3,false);assert.match(overview,/Existing &lt;project&gt;/);assert.match(overview,/current QA-approved actual area/);
 const budget=dashboardMarkup(snapshot);assert.match(budget,/\$12,150/);assert.match(budget,/\$11,850/);assert.match(budget,/wage-only|Wage-only/);
 assert.match(tvMarkup(null,null,0,0,true),/Display unavailable/);
 assert.match(tvMarkup(null,{projects:[]},0,0,false),/No projects selected/);
});
test('overview distinguishes usable panel area from physical sheets cut',()=>{
 const current={...project,metrics:{...project.metrics,cncM2:68.5,completedSheets:21,unmeasuredCncSheets:2}};
 const snapshot={projects:[current],slideSeconds:15,serverTime:'2026-11-30T01:00:00Z'};
 const before=JSON.stringify(snapshot);
 for(const html of [tvMarkup(slidesFor(snapshot)[0],snapshot,0,2,false),dashboardMarkup(snapshot)]){
  assert.match(html,/Usable panel area · 21 sheets cut/);
  assert.match(html,/2 cut sheets have missing or incomplete usable panel areas\./);
  assert.doesNotMatch(html,/21 completed sheets|2 completed sheets have/);
 }
 assert.equal(JSON.stringify(snapshot),before,'wording does not change production figures');
});

function dailyOutput(metrics,statisticsDate='2026-12-04'){
 const current={...project,metrics:{...project.metrics,...metrics}},snapshot={projects:[current],serverTime:'2026-12-04T01:00:00Z',statisticsDate},before=JSON.stringify(snapshot);
 const output=[tvMarkup({project:current,kind:'today'},snapshot,1,2,false),dashboardMarkup(snapshot)];assert.equal(JSON.stringify(snapshot),before,'rendering never changes production evidence');return output;
}
function outputCard(html,label){
 const start=html.indexOf('<div class="fdt-stat"><h3>'+label+'</h3>');assert.ok(start>=0,'output card '+label);const next=html.indexOf('<div class="fdt-stat">',start+1);return html.slice(start,next<0?html.length:next);
}
const dailyCounts={cncTodaySheets:0,cncTodayUsableParts:0,cncTodayUnusableParts:0,unmeasuredCncTodaySheets:0};

test('daily CNC distinguishes a quiet date from missing usable area on both dashboard and TV',()=>{
 for(const html of dailyOutput({...dailyCounts,cncTodayM2:0})){
  const cnc=outputCard(html,'CNC today');assert.match(cnc,/<strong>0<small>m²<\/small><\/strong>/);assert.match(cnc,/0 usable parts · 0 unusable · 0 sheets cut/);assert.doesNotMatch(cnc,/Area not recorded|Known area|missing or incomplete/);assert.match(cnc,/aria-label="Daily CNC target"/);
 }
});

test('daily CNC shows unknown area and part counts after a partial recut without displaying zero output',()=>{
 const output=dailyOutput({...dailyCounts,cncTodayM2:0,cncTodaySheets:1,cncTodayUsableParts:3,cncTodayUnusableParts:1,unmeasuredCncTodaySheets:1}),legacy=dailyOutput({cncTodayM2:0});
 for(const [index,html]of output.entries()){
  const cnc=outputCard(html,'CNC today');assert.match(cnc,/<strong>—<small><\/small><\/strong>/);assert.match(cnc,/Area not recorded/);assert.match(cnc,/3 usable parts · 1 unusable · 1 sheet cut/);assert.match(cnc,/1 sheet has missing or incomplete usable panel m²/);assert.match(cnc,/Individual panel m² are required after a partial recut/);assert.doesNotMatch(cnc,/<strong>0<small>m²|aria-label="Daily CNC target"/);assert.match(cnc,/Target 10 panel m²/);
  assert.equal(outputCard(html,'Fabricated today'),outputCard(legacy[index],'Fabricated today'),'fabricated output and its target remain unchanged');
 }
});

test('daily CNC marks a partial measured total as known area and hides misleading target progress',()=>{
 for(const html of dailyOutput({...dailyCounts,cncTodayM2:2.3,cncTodaySheets:2,cncTodayUsableParts:5,cncTodayUnusableParts:1,unmeasuredCncTodaySheets:1})){
  const cnc=outputCard(html,'CNC today');assert.match(cnc,/<strong>2\.3<small>m²<\/small><\/strong>/);assert.match(cnc,/Known area · total incomplete/);assert.match(cnc,/5 usable parts · 1 unusable · 2 sheets cut/);assert.match(cnc,/missing or incomplete usable panel m²/);assert.doesNotMatch(cnc,/Area not recorded|aria-label="Daily CNC target"/);
 }
});

test('only the administrator dashboard offers area repair for incomplete daily CNC output',()=>{
 const [tv,dashboard]=dailyOutput({...dailyCounts,cncTodayM2:0,cncTodaySheets:1,cncTodayUsableParts:3,cncTodayUnusableParts:1,unmeasuredCncTodaySheets:1});
 assert.match(dashboard,/<button type="button" data-cnc-area-review="existing-project">Record CNC areas<\/button>/);
 assert.doesNotMatch(tv,/data-cnc-area-review|Record CNC areas/);
 for(const html of [...dailyOutput({...dailyCounts,cncTodayM2:1.985,cncTodaySheets:1,cncTodayUsableParts:3,cncTodayUnusableParts:1}),...dailyOutput({cncTodayM2:0})])assert.doesNotMatch(html,/data-cnc-area-review|Record CNC areas/);
 const [historicalTv,historicalDashboard]=dailyOutput({...dailyCounts,cncTodaySheets:1,cncTodayUsableParts:3,cncTodayUnusableParts:1,unmeasuredCncTodaySheets:1},'2026-12-03');
 assert.match(historicalDashboard,/data-cnc-area-review="existing-project"/);assert.doesNotMatch(historicalTv,/data-cnc-area-review/);
});

test('a fully unusable sheet has known zero usable output rather than missing area',()=>{
 for(const html of dailyOutput({...dailyCounts,cncTodayM2:0,cncTodaySheets:1,cncTodayUnusableParts:4})){
  const cnc=outputCard(html,'CNC today');assert.match(cnc,/<strong>0<small>m²<\/small><\/strong>/);assert.match(cnc,/0 usable parts · 4 unusable · 1 sheet cut/);assert.doesNotMatch(cnc,/Area not recorded|Known area|missing or incomplete/);assert.match(cnc,/aria-label="Daily CNC target"/);
 }
});

test('selected-date CNC counts and missing-area state use the same historical display on dashboard and TV',()=>{
 for(const html of dailyOutput({...dailyCounts,cncTodayM2:0,cncTodaySheets:1,cncTodayUsableParts:3,cncTodayUnusableParts:1,unmeasuredCncTodaySheets:1},'2026-12-03')){
  assert.match(html,/Output · 3 Dec 2026/);const cnc=outputCard(html,'CNC on selected date');assert.match(cnc,/Area not recorded/);assert.match(cnc,/3 usable parts · 1 unusable · 1 sheet cut/);assert.match(cnc,/Current target 10 panel m²/);assert.doesNotMatch(cnc,/aria-label="Daily CNC target"/);assert.match(html,/Fabricated on selected date/);
 }
});

test('daily CNC retains its established card for older snapshots without daily completeness fields',()=>{
 for(const html of dailyOutput({cncTodayM2:5})){
  const cnc=outputCard(html,'CNC today');assert.match(cnc,/<strong>5<small>m²<\/small><\/strong><p>Target 10 panel m²<\/p>/);assert.match(cnc,/aria-label="Daily CNC target"/);assert.doesNotMatch(cnc,/usable parts|Area not recorded|Known area|missing or incomplete|NaN/);
 }
});
test('Work navigation is admin-only and the deployable build carries the TV assets',()=>{
 const index=fs.readFileSync(new URL('../index.html',`file://${__filename}`),'utf8');
 assert.match(index,/PANELSTOCK_FABRICATION_TV_ENABLED&&isAdmin/);assert.match(index,/function FabricationTvPage/);assert.match(index,/PANELSTOCK_FABRICATION_TV_ENABLED=true/);
 const build=fs.readFileSync(new URL('../scripts/build-production.cjs',`file://${__filename}`),'utf8');
 for(const asset of ['fabrication-display.js','fabrication-display.css','fabrication-tv.html'])assert.ok(build.includes(asset));
});
test('live TV opens on the website and fetches its read-only data from the separate backend',()=>{
 const website='https://web.panelstockhq.com',backend='https://panelstock-reports.matthewlakerdis.workers.dev',token='synthetic+token&value';
 const page=new URL(tvPageUrl(website,token)),data=new URL(tvDataUrl(backend,token));
 assert.equal(page.origin,website);assert.equal(page.pathname,'/fabrication-tv.html');assert.equal(page.searchParams.get('token'),token);
 assert.equal(data.origin,backend);assert.equal(data.pathname,'/fabrication-tv/data');assert.equal(data.searchParams.get('token'),token);
 const staging='https://panelstock-reports-staging.matthewlakerdis.workers.dev';
 assert.equal(new URL(tvPageUrl(staging,token)).origin,staging);assert.equal(new URL(tvDataUrl(staging,token)).origin,staging);
 const html=fs.readFileSync(new URL('../fabrication-tv.html',`file://${__filename}`),'utf8');assert.ok(html.includes('PANELSTOCK_FABRICATION_WORKER_URL="'+backend+'"'));
});
test('the dashboard shows every selected project and all three project sections together',()=>{
 const second={...project,id:'second-project',name:'Second job',projectNumber:'JOB-2',budget:{...project.budget,labourBudget:10000}};
 const snapshot={projects:[project,second],serverTime:'2026-11-30T01:00:00Z'};
 const html=dashboardMarkup(snapshot);
 assert.match(html,/Existing &lt;project&gt;/);assert.match(html,/Second job/);assert.match(html,/JOB-2/);assert.match(html,/2 projects shown/);
 for(const label of ['CNC complete','Fabricated / QA approved',"Today's output",'CNC today','Fabricated today','Labour budget','Estimated wages used','Average hourly wage','Panel fabrication hours','Sheets awaiting CNC','Fabrication scope','Fabrication progress'])for(const card of html.matchAll(/<article[\s\S]*?<\/article>/g))assert.ok(card[0].includes(label),label);
 for(const value of ['60% fabricated','$12,150','$11,850','Over wage budget','$2,150','Target 10 panel m²','Target 8 panel m²'])assert.ok(html.includes(value),value);
 assert.ok(!html.includes('data-next'),'The dashboard does not require slideshow controls');
 for(const slide of slidesFor(snapshot)){
  const tv=tvMarkup(slide,snapshot,0,6,false);
  for(const amount of [...tv.matchAll(/\$[\d,]+/g)].map(match=>match[0]))assert.ok(html.includes(amount),amount);
 }
});
test('dashboard empty, missing-input and stale states stay explicit',()=>{
 assert.match(dashboardMarkup({projects:[]}),/No projects selected/);
 const blank=Object.fromEntries(Object.keys(project.budget).map(key=>[key,0]));
 const snapshot={projects:[{...project,budget:blank}],serverTime:'2026-11-30T01:00:00Z'};
 const html=dashboardMarkup(snapshot,true);
 for(const marker of ['Connection lost','last saved data','Scope not configured','Daily target not configured','Wage budget not configured','Enter a wage budget and hourly wage'])assert.ok(html.includes(marker),marker);
 assert.ok(!html.includes('$0'),'Missing wages are not presented as zero cost');
});

test('fabrication hours allocation remains on the admin dashboard without changing worked hours or wage estimates',()=>{
 const snapshot={projects:[project],serverTime:'2026-11-30T01:00:00Z'};
 for(const html of [dashboardMarkup(snapshot)]){
  assert.match(html,/Total fabrication hours allocated<\/span><strong>320 h/);
  assert.match(html,/Panel fabrication hours<\/span><strong>270 h/);
  assert.match(html,/\$12,150/);
 }
 const legacy={...project,budget:{...project.budget}};delete legacy.budget.fabHoursAllocated;
 assert.match(dashboardMarkup({...snapshot,projects:[legacy]}),/Total fabrication hours allocated<\/span><strong>Not entered/);
});

test('short fabrication TV addresses share the schedule domain and keep staging isolated',()=>{
 assert.equal(shortTvUrl('https://panelstock-reports.matthewlakerdis.workers.dev','ABC123'),'https://cnc.panelstockhq.com/tv/fabrication/abc123');
 assert.equal(shortTvUrl('https://cnc.panelstockhq.com','abc123'),'https://cnc.panelstockhq.com/tv/fabrication/abc123');
 const staging='https://panelstock-reports-staging.matthewlakerdis.workers.dev';
 assert.equal(shortTvUrl(staging,'abc123'),staging+'/tv/fabrication/abc123');
 for(const code of [undefined,'','abc1234','../abc','<script>'])assert.throws(()=>shortTvUrl(staging,code));
});

test('worked CNC and fabrication hours become one editable panel fabrication total',()=>{
 const settings={revision:2,projectIds:[project.id],budgets:{[project.id]:project.budget}};
 const draft=editableSettings(settings);
 assert.equal(draft.budgets[project.id].cncHours,0);assert.equal(draft.budgets[project.id].fabHours,270);
 assert.equal(settings.budgets[project.id].cncHours,90);assert.equal(settings.budgets[project.id].fabHours,180);
 assert.equal(calculateLabour(draft.budgets[project.id]).estimatedWages,12150);
 assert.equal(editableSettings(draft).budgets[project.id].fabHours,270);
});
test('TV slides exclude labour even when given an administrator snapshot',()=>{
 const snapshot={projects:[project],serverTime:'2026-11-30T01:00:00Z'};
 assert.equal(slidesFor(snapshot).length,2);
 for(const slide of [...slidesFor(snapshot),{project,kind:'budget'}]){
  const html=tvMarkup(slide,snapshot,0,2,false);
  assert.doesNotMatch(html,/Estimated wages|Labour budget|hourly wage|fabrication hours allocated|\$12,150/);
 }
 assert.match(dashboardMarkup(snapshot),/Labour budget · admin only/);
});

test('selected-date output is labelled separately from current overview, targets and labour',()=>{
 const snapshot={projects:[project],serverTime:'2026-11-30T01:00:00Z',statisticsDate:'2026-11-29'};
 const html=dashboardMarkup(snapshot);
 for(const marker of ['Output · 29 Nov 2026','Current project overview','Current labour budget · admin only','Current target 10 panel m²','CNC on selected date','Fabricated on selected date','$12,150'])assert.ok(html.includes(marker),marker);
 assert.equal(statisticsDay('2026-11-29T13:59:59Z'),'2026-11-29');assert.equal(statisticsDay('2026-11-29T14:00:00Z'),'2026-11-30');
 assert.equal(statisticsDateLabel('2026-11-29'),'29 Nov 2026');
 assert.match(dashboardMarkup({...snapshot,statisticsDate:'2026-11-30'}),/Today's output/);
});
test('statistics reads keep the preview live and ignore late or cancelled historical requests',async()=>{
 const calls=[],pending=new Map(),live={revision:1,statisticsDate:'2026-11-30'};
 const reader=createStatisticsReader((path,body)=>{calls.push({path,body});if(!body)return Promise.resolve(live);return new Promise(resolve=>pending.set(body.date,resolve));});
 const first=reader.read('2026-11-28'),second=reader.read('2026-11-29');
 pending.get('2026-11-29')({revision:1,statisticsDate:'2026-11-29'});const chosen=await second;
 assert.equal(chosen.live,live);assert.equal(chosen.display.statisticsDate,'2026-11-29');
 pending.get('2026-11-28')({revision:1,statisticsDate:'2026-11-28'});assert.equal(await first,null);
 const cancelled=reader.read('2026-11-27');reader.cancel();pending.get('2026-11-27')({});assert.equal(await cancelled,null);
 const today=await reader.read();assert.equal(today.date,'');assert.equal(today.display,live);
 assert.deepEqual(calls.filter(call=>call.body).map(call=>call.path),Array(3).fill('/fabrication-display/history'));
});
test('statistics read failures propagate for the current date without changing configuration',async()=>{
 const reader=createStatisticsReader(async(path,body)=>{if(body)throw Error('Date could not be loaded');return {revision:2};});
 await assert.rejects(reader.read('2026-11-29'),/Date could not be loaded/);
 const today=await reader.read();assert.equal(today.live.revision,2);
});


test('statistics context distinguishes the requested day from retained results until loading finishes',()=>{
 const snapshot={serverTime:'2026-12-02T01:00:00Z',statisticsDate:'2026-12-01'};
 const pending=statisticsContextMarkup(snapshot,'2026-12-02');
 assert.match(pending,/Loading 2 Dec 2026/);assert.match(pending,/Showing 1 Dec 2026 until ready/);
 assert.match(pending,/Project totals, targets and labour stay current/);
 assert.match(pending,/Later corrections can change past daily totals/);
 const loaded=statisticsContextMarkup({...snapshot,statisticsDate:'2026-12-02'});
 assert.match(loaded,/Daily output · 2 Dec 2026/);assert.doesNotMatch(loaded,/Loading|until ready|Later corrections/);
 assert.match(statisticsContextMarkup(snapshot),/Daily output · 1 Dec 2026/);
});
