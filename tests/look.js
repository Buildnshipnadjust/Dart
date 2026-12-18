// Opens the built app at phone size. Map tiles are served from .tiles/ when present (z_y_x.png), so tests run offline.
let pw; try { pw = require('playwright'); } catch (e){ pw = require('/opt/npm-tools/node_modules/playwright'); }
const {chromium}=pw;
const FAKE=process.env.FAKE_TILES||__dirname+'/../.tiles/';
module.exports=async function open(o={}){
  const b=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
  const c=await b.newContext({viewport:o.vp||{width:390,height:844},deviceScaleFactor:o.dpr||2,hasTouch:!!o.touch,isMobile:!!o.touch});
  await c.route('**/*',r=>{const u=r.request().url();
    if(u.startsWith('file:')||u.startsWith('data:')||u.startsWith('blob:'))return r.continue();
    const m=u.match(/MapServer\/tile\/(\d+)\/(\d+)\/(\d+)/);
    if(m&&+m[1]<=5)return r.fulfill({path:FAKE+`${m[1]}_${m[2]}_${m[3]}.png`,headers:{'access-control-allow-origin':'*'}});
    return r.abort();});
  if(o.state) await c.addInitScript(s=>{try{localStorage.setItem('dt5',s)}catch(e){}},JSON.stringify(o.state));
  const p=await c.newPage(); p.errors=[];
  p.on('pageerror',e=>{p.errors.push(e.message);console.log('PAGEERROR',e.message)});
  p.on('console',m=>{if(m.type()==='error'&&!/net::|Failed to load resource/.test(m.text()))console.log('CONSOLE',m.text())});
  await p.goto('file://'+require('path').resolve(__dirname,'../index.html')+''+(o.hash||'')); await p.waitForTimeout(o.wait||1500);
  p.browser=b; return p;
};
