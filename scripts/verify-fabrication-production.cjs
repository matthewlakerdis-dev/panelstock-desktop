const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const site='https://web.panelstockhq.com',api='https://panelstock-reports.matthewlakerdis.workers.dev';
const headers={'Cache-Control':'no-cache','User-Agent':'PanelStock-release-verifier/1.0'};
async function get(url){const response=await fetch(url,{headers,signal:AbortSignal.timeout(20000)});assert.equal(response.status,200,url);return response;}
async function verify(){
  const expected={};
  for(const file of ['fabrication-display.js','fabrication-display.css']){
    const bytes=fs.readFileSync(path.join(__dirname,'..',file)),digest=createHash('sha256').update(bytes).digest('hex').slice(0,12);
    expected[file]=file+'?v='+digest;
    const response=await get(site+'/'+expected[file]);assert.ok(bytes.equals(Buffer.from(await response.arrayBuffer())),'Published asset differs: '+file);
    if(file.endsWith('.js'))for(const marker of ['function dashboardMarkup','data-dashboard','TV slideshow preview · optional','Total fabrication hours allocated','fabHoursAllocated','function shortTvUrl','data-tv-link','Panel fabrication person-hours worked','Labour budget · admin only','cncAreaBasis','net-of-recuts','matching saved sticker area'])assert.ok(bytes.toString().includes(marker),'Missing live dashboard: '+marker);
  }
  const repairBytes=fs.readFileSync(path.join(__dirname,'..','cnc-panel-area-repair.js'));
  const repairVersion=createHash('sha256').update(repairBytes).digest('hex').slice(0,12),repairAsset='cnc-panel-area-repair.js?v='+repairVersion;
  const repairResponse=await get(site+'/'+repairAsset);assert.ok(repairBytes.equals(Buffer.from(await repairResponse.arrayBuffer())),'Published CNC area repair helper differs');
  const html=await(await get(site+'/?page=fabrication-tv&release='+expected['fabrication-display.js'].split('=')[1])).text();
  assert.ok(html.includes(repairAsset),'The web dashboard must load its CNC area repair helper');
  for(const marker of ['PANELSTOCK_FABRICATION_TV_ENABLED=true','function FabricationTvPage','key:"fabrication-tv",label:"Fabrication tracker"',...Object.values(expected)])assert.ok(html.includes(marker),'Missing live navigation or asset: '+marker);
  const tv=await(await get(site+'/fabrication-tv.html?release='+Date.now())).text();
  for(const marker of ['PANELSTOCK_FABRICATION_WORKER_URL="'+api+'"','mountTV',...Object.values(expected)])assert.ok(tv.includes(marker),'Missing TV configuration: '+marker);
  const health=await(await get(api+'/fabrication-tv/health')).json();assert.deepEqual(health,{ok:true,enabled:true,staging:false});
  console.log('Verified live Fabrication TV navigation, versioned website/TV assets and production data endpoint. No live settings changed.');
}
(async()=>{for(let attempt=0;;attempt++){try{await verify();return;}catch(error){if(attempt===11)throw error;await new Promise(resolve=>setTimeout(resolve,5000));}}})().catch(error=>{console.error(error.message);process.exitCode=1;});
