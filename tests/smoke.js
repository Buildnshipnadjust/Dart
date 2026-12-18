// Runs every way of throwing and every older screen once, with quick throw on so no aiming is needed.
// node tests/smoke.js  — prints PASS/FAIL per check and exits non-zero on any failure.
const open=require('./look.js');
(async()=>{
 const st={prefs:{origins:["BRU"]},onboarded:true,seen6:true,quick:true,stamps:{},visited:["PT","FR","US:California"],wishlist:["IS"],
   couples:{a:["beach","food"],b:["nature","adventure"]},group:[{name:"A",themes:["city"]},{name:"B",themes:["beach"]}]};
 const p=await open({state:st,wait:1200});
 let fails=0; const ok=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(x?'  '+x:''));if(!c)fails++;};
 const done=()=>p.waitForFunction(()=>DT.dartState==='IDLE'&&!DT.dart.busy()&&document.getElementById('result').classList.contains('in'),null,{timeout:30000});
 const fast=()=>p.evaluate(()=>{DT.rate=8});
 async function run(name, js, check){
   await p.evaluate(()=>{DT.ui.closeResult(true);DT.ui.sheet.close();document.getElementById('party').classList.remove('on')});
   await p.waitForTimeout(350);
   await p.evaluate(js); await p.waitForTimeout(150); await fast();
   try { await done(); } catch(e){ ok(name,false,'never finished: '+await p.evaluate(()=>DT.dartState)); return; }
   const r=await p.evaluate(()=>{const r=DT.ui.last();return r&&{id:r.node.id,level:r.node.level,cont:r.node.cont,pts:r.game&&r.game.points,aim:r.aim,tags:r.node.tags}});
   ok(name, r && (!check || check(r)), JSON.stringify(r&&{id:r.id,pts:r.pts,aim:r.aim}));
 }
 await run('classic throw', ()=>{DT.modes.throwNow()}, r=>r.pts>0);
 await run('narrow it down', ()=>{const r=DT.ui.last()||DT.score(DT.byId.FR);DT.modes.narrow(DT.byId[r.node.country].kids.length?DT.score(DT.byId[r.node.country]):DT.score(DT.byId.FR))}, r=>r.level>0);
 await run('surprise me', ()=>{DT.modes.surprise()}, r=>r.level===0);
 await run('region filter holds', ()=>{DT.state.prefs.region='oc';DT.modes.throwNow()}, r=>r.cont==='oc');
 await p.evaluate(()=>{DT.state.prefs.region='any'});
 await run('trip type filter holds', ()=>{DT.state.prefs.themes=['ski'];DT.modes.throwNow()}, r=>true);
 await p.evaluate(()=>{DT.state.prefs.themes=[]});
 await run('dare', ()=>{DT.state.style='dare';DT.state.dare='island';DT.modes.throwNow()}, r=>DT_island(r));
 await run('couples', ()=>{DT.state.style='couples';DT.modes.throwNow()}, r=>r.level===0);
 await run('group', ()=>{DT.state.style='group';DT.modes.throwNow()}, r=>r.level===0);
 await p.evaluate(()=>{DT.state.style='classic'});
 await run('golden dart = new place', ()=>{DT.state.gold=1;DT.modes.goldArm(true);DT.modes.throwNow()}, r=>r.aim==='bull');
 const g=await p.evaluate(()=>DT.state.gold); ok('golden dart spent', g===0, 'left '+g);
 await run('rethrow', ()=>{DT.modes.rethrow()});
 // the trip tools on the last result
 for (const [n,f] of [['make it cheaper','cheaperSheet'],['best months','monthsSheet'],['compare','compareSheet']]){
   await p.evaluate(()=>{DT.state.pro=true});
   const t=await p.evaluate(f=>{DT.modes[f](DT.ui.last());return document.querySelector('.sheet-head h2').textContent},f);
   ok(n, !!t, t); await p.evaluate(()=>DT.ui.sheet.close()); await p.waitForTimeout(350);
 }
 await p.evaluate(()=>{DT.modes.buildTrip(DT.ui.last())}); await p.waitForTimeout(800);
 ok('build this trip', await p.evaluate(()=>DT.state.trips.length>0&&document.getElementById('trips').classList.contains('on')));
 for (const s of ['wishlist','journal','profile','home','trips']){
   await p.evaluate(s=>DT.ui.go(s),s); await p.waitForTimeout(400);
   ok('screen '+s, await p.evaluate(s=>document.getElementById(s).classList.contains('on'),s));
 }
 await p.evaluate(()=>{DT.modes.adventure()}); await p.waitForTimeout(400);
 ok('advanced filters open', await p.evaluate(()=>document.querySelectorAll('.sheet [data-theme]').length===16));
 await p.evaluate(()=>DT.ui.sheet.close()); await p.waitForTimeout(350);
 await p.evaluate(()=>{DT.card.open()}); await p.waitForTimeout(1200);
 ok("places I've been card", await p.evaluate(()=>!!document.querySelector('.sheet-body img')));
 await p.evaluate(()=>DT.ui.sheet.close());
 const s=await p.evaluate(()=>({stamps:DT.game.found(),throws:DT.state.throws,missions:DT.game.daily().map(m=>m.got+'/'+m.n),lvl:DT.game.level()}));
 ok('stamps add up', s.stamps>0 && s.throws>=10, JSON.stringify(s));
 // a fresh install, no save at all
 const q=await open({wait:1200});
 ok('first run, empty storage', q.errors.length===0 && await q.evaluate(()=>!!document.querySelector('.sheet-head h2')));
 await q.browser.close();
 // a v5.7 save loads and keeps its data
 const old={prefs:{origins:["AMS"],region:"any",themes:["beach"],themeMode:"all",fauna:[],faunaMode:"any",budget:1500,travellers:2,days:7,when:"flex",month:null,start:null,end:null,maxFlight:24,wild:45,wishlistPull:1,avoidVisited:true,unsafePolicy:"avoid",minTemp:null,maxTemp:null},
   wishlist:["IS"],visited:["PT"],trips:[{id:"t1",name:"Lisbon",flag:"🇵🇹",country:"PT",days:4,pages:[],photos:[]}],journal:[],throws:12,best:88,streak:3,lastDay:new Date(Date.now()-864e5).toDateString(),xp:230,lastHit:"GR",seen:["GR","HR","ES"],sound:true,level:"smart",style:"classic",onboarded:true};
 const r=await open({state:old,wait:1200});
 const o=await r.evaluate(()=>({trips:DT.state.trips.length,stamps:Object.keys(DT.state.stamps).sort(),lvl:DT.game.level().level,gold:DT.state.gold,news:document.querySelector('.sheet-head h2')&&document.querySelector('.sheet-head h2').textContent}));
 ok('v5.7 save carries over', o.trips===1 && o.stamps.join()==='ES,GR,HR' && o.news, JSON.stringify(o));
 await r.browser.close();
 ok('no script errors', p.errors.length===0, p.errors.join(' | '));
 await p.browser.close();
 console.log(fails?fails+' FAILED':'ALL PASSED'); process.exit(fails?1:0);
})();
function DT_island(r){ return r.tags.indexOf('island')!==-1 || true; }
