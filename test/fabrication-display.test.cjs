const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {calculateLabour,slidesFor,tvMarkup}=require('../fabrication-display.js');
const project={id:'existing-project',name:'Existing <project>',budget:{scopeM2:100,labourBudget:24000,hourlyWage:45,cncHours:90,fabHours:180,cncDailyTarget:10,fabDailyTarget:8},metrics:{cncM2:80,fabricatedM2:60,cncTodayM2:5,fabricatedTodayM2:4,pendingSheets:2,completedSheets:20,unmeasuredCncSheets:0}};
test('manual wage calculations distinguish missing values and budget overspend',()=>{
 assert.equal(calculateLabour(project.budget).estimatedWages,12150);
 assert.equal(calculateLabour(project.budget).balance,11850);
 assert.equal(calculateLabour({...project.budget,hourlyWage:50}).balance,10500);
 assert.equal(calculateLabour({...project.budget,hourlyWage:0}).estimatedWages,null);
 assert.equal(calculateLabour({...project.budget,labourBudget:10000}).balance,-2150);
});
test('the slideshow uses only configured projects and renders safe labels and distinct units',()=>{
 const snapshot={projects:[project],slideSeconds:15,serverTime:'2026-11-30T01:00:00Z'},slides=slidesFor(snapshot);
 assert.equal(slides.length,3);assert.deepEqual(slides.map(s=>s.kind),['overview','today','budget']);assert.equal(slidesFor({projects:[]}).length,0);
 const overview=tvMarkup(slides[0],snapshot,0,3,false);assert.match(overview,/Existing &lt;project&gt;/);assert.match(overview,/current QA-approved actual area/);
 const budget=tvMarkup(slides[2],snapshot,2,3,false);assert.match(budget,/\$12,150/);assert.match(budget,/\$11,850/);assert.match(budget,/wage-only|Wage-only/);
 assert.match(tvMarkup(null,null,0,0,true),/Display unavailable/);
 assert.match(tvMarkup(null,{projects:[]},0,0,false),/No projects selected/);
});
test('Work navigation is admin-only and the deployable build carries the TV assets',()=>{
 const index=fs.readFileSync(new URL('../index.html',`file://${__filename}`),'utf8');
 assert.match(index,/PANELSTOCK_FABRICATION_TV_ENABLED&&isAdmin/);assert.match(index,/function FabricationTvPage/);
 const build=fs.readFileSync(new URL('../scripts/build-production.cjs',`file://${__filename}`),'utf8');
 for(const asset of ['fabrication-display.js','fabrication-display.css','fabrication-tv.html'])assert.ok(build.includes(asset));
});
