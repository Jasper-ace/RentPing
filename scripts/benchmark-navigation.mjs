import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {performance} from 'node:perf_hooks';
const root=process.cwd(),require=createRequire(path.join(root,'package.json')),{chromium}=require('playwright');
let source=await fs.readFile('marketing/video/scripts/fixture.mjs','utf8');
// Reproducible simulated remote latency; never connect this benchmark to customer data.
source=source.replace('const tokens=new Map();','export const calls=[];const tokens=new Map();')
 .replace("const user=tokens.get((req.headers.authorization||'').replace(/^Bearer /,''));","const user=tokens.get((req.headers.authorization||'').replace(/^Bearer /,''));if(url.pathname.startsWith('/auth/v1/')||url.pathname.startsWith('/rest/v1/')){calls.push(url.pathname);await new Promise(r=>setTimeout(r,120));}");
const fixtureModule=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const mode=process.argv[2]??'current',base='http://127.0.0.1:3173';
await fs.mkdir(path.join(root,'test-results'),{recursive:true});
if(!/^[a-zA-Z0-9_-]+$/.test(mode))throw Error('Use a simple benchmark label');
const temp=await fs.mkdtemp(path.join(root,'test-results','.navigation-'+mode+'-'));
let app,browser,fixture;
try {
 for(const n of ['src','package.json','tsconfig.json','postcss.config.mjs','next.config.ts','AGENTS.md'])await fs.cp(path.join(root,n),path.join(temp,n),{recursive:true});
 console.log('Snapshot ready:',mode,temp);
 fixture=await fixtureModule.fixtureServer(3174);
 const env={...process.env,NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:3174',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'fixture-local-only',NEXT_PUBLIC_SITE_URL:base,SUPABASE_GOOGLE_AUTH_ENABLED:'false',NEXT_TELEMETRY_DISABLED:'1',NODE_PATH:path.join(root,'node_modules')};
 const bin=path.join(root,'node_modules','next','dist','bin','next');
 {const build=spawn(process.execPath,[bin,'build','--webpack'],{cwd:temp,env,stdio:'inherit'});
 await new Promise((resolve,reject)=>build.once('exit',code=>code===0?resolve():reject(Error('Build failed: '+code))));}
 app=spawn(process.execPath,[bin,'start','-p','3173','-H','127.0.0.1'],{cwd:temp,env,stdio:'inherit'});
 for(let n=0;n<60;n++){try{if((await fetch(base+'/landlord/login')).ok)break;}catch{}await new Promise(r=>setTimeout(r,1000));}
 const chrome=process.env.CHROME_PATH||(existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')?'C:/Program Files/Google/Chrome/Application/chrome.exe':undefined);
 browser=await chromium.launch({...(chrome?{executablePath:chrome}:{}),headless:true});
 const ctx=await browser.newContext({viewport:{width:1440,height:900}});
 await ctx.addInitScript(()=>localStorage.setItem('rentping:guide:v1:owner:20000000-0000-4000-8000-000000000001','seen'));
 const page=await ctx.newPage();
 await page.goto(base+'/landlord/login');await page.getByLabel('Email address').fill('alex@example.test');await page.getByLabel('Password',{exact:true}).fill('Demo-Capture-Only-64!');await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.waitForURL(base+'/dashboard');await page.getByRole('heading',{name:'Welcome, Alex.'}).waitFor();
 await page.waitForTimeout(1800);
 const results={mode,simulatedRoundTripMs:120,cold:[],navigation:[]};
 for(let i=0;i<3;i++){
   fixtureModule.calls.length=0;
   const start=performance.now();const response=await ctx.request.get(base+'/dashboard/properties');if(!response.ok())throw Error('Failed to load properties');const html=await response.text();
   if(!html.includes('Sunrise Apartments'))throw Error('No property data');
   results.cold.push({ms:Math.round(performance.now()-start),calls:[...fixtureModule.calls]});
 }
 for(let i=0;i<3;i++){
   const link=page.getByRole('link',{name:'Properties',exact:true});
   // Real hover gives intentional prefetch an opportunity without adding it to navigation time.
   await link.hover();await page.waitForTimeout(450);
   fixtureModule.calls.length=0;
   const start=performance.now();await link.click();
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('.property-card h3')).some(el=>el.textContent==='Sunrise Apartments'));
   results.navigation.push({ms:Math.round(performance.now()-start),calls:[...fixtureModule.calls]});
   await page.getByRole('link',{name:'Overview',exact:true}).click();await page.getByRole('heading',{name:'Welcome, Alex.'}).waitFor();
   await page.waitForTimeout(600);
 }
 console.log('BENCHMARK',JSON.stringify(results));
 await fs.writeFile(path.join(root,'test-results','navigation-'+mode+'.json'),JSON.stringify(results,null,2));
 const guest=await browser.newPage();await guest.goto(base+'/dashboard/properties');if(!guest.url().includes('/landlord/login'))throw Error('Unauthenticated route did not redirect');
 console.log('PASS unauthenticated access blocked');
}finally{
 await browser?.close();
 if(app&&app.exitCode===null){const stopped=new Promise(resolve=>app.once('exit',resolve));app.kill();await stopped;}
 fixture?.close();
 // Only remove the isolated directory created above, never an arbitrary path.
 const checked=path.resolve(temp),parent=path.resolve(root,'test-results');
 if(path.dirname(checked)===parent&&path.basename(checked).startsWith('.navigation-'+mode+'-'))await fs.rm(checked,{recursive:true,force:true,maxRetries:3,retryDelay:250});
}
