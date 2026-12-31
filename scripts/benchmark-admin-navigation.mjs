import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {chromium} from 'playwright';
import {adminFixture,demoCredentials} from './admin-verification-fixture.mjs';

const root=process.cwd(),mode=process.argv[2]??'current',base='http://127.0.0.1:3195',latencyMs=150;
if(!/^[a-zA-Z0-9_-]+$/.test(mode))throw Error('Use a simple benchmark label');
const resultsDir=path.join(root,'test-results');await fs.mkdir(resultsDir,{recursive:true});
const temp=await fs.mkdtemp(path.join(resultsDir,'.admin-nav-'+mode+'-'));
let app,browser,fixture;
try{
  for(const n of ['src','package.json','tsconfig.json','postcss.config.mjs','next.config.ts','AGENTS.md'])await fs.cp(path.join(root,n),path.join(temp,n),{recursive:true});
  console.log('Admin navigation snapshot ready:',mode);
  fixture=await adminFixture(3196,{latencyMs});
  const env={...process.env,NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:3196',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'fixture-local-only',NEXT_PUBLIC_SITE_URL:base,SUPABASE_GOOGLE_AUTH_ENABLED:'false',NEXT_TELEMETRY_DISABLED:'1',NODE_PATH:path.join(root,'node_modules')};
  const bin=path.join(root,'node_modules','next','dist','bin','next');
  const build=spawn(process.execPath,[bin,'build','--webpack'],{cwd:temp,env,stdio:'inherit'});await new Promise((resolve,reject)=>build.once('exit',code=>code===0?resolve():reject(Error('Build failed: '+code))));
  app=spawn(process.execPath,[bin,'start','-p','3195','-H','127.0.0.1'],{cwd:temp,env,stdio:'inherit'});
  for(let i=0;i<60;i++){try{if((await fetch(base+'/admin/login')).ok)break;}catch{}await new Promise(r=>setTimeout(r,1000));}
  const chrome=process.env.CHROME_PATH||(existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')?'C:/Program Files/Google/Chrome/Application/chrome.exe':undefined);
  browser=await chromium.launch({...(chrome?{executablePath:chrome}:{}),headless:true});
  const context=await browser.newContext({viewport:{width:1440,height:900}}),page=await context.newPage();
  await page.goto(base+'/admin/login');await page.getByLabel('Email address').fill(demoCredentials.admin);await page.getByLabel('Password',{exact:true}).fill(demoCredentials.password);await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.waitForURL(base+'/admin/security');
  await page.getByRole('button',{name:'Set up authenticator'}).click();await page.getByText('FIXTUREONLYSECRET').waitFor();await page.getByLabel('Authenticator code').fill('123456');await page.getByRole('button',{name:'Verify and continue'}).click();await page.getByRole('heading',{name:'Platform overview'}).waitFor();
  const results={mode,simulatedRoundTripMs:latencyMs,cold:[],navigation:[],idlePrefetch:[]};
  const routes=[['Landlords','Landlords','/admin/landlords','Demo Rentals'],['Verifications','Landlord verifications','/admin/verifications','No requests in this view'],['Review activity','Review activity','/admin/audit','No review events yet'],['Overview','Platform overview','/admin','Platform activity']];
  const privateDataCalls=()=>fixture.calls.filter(c=>c.path.includes('admin_overview')||c.path.includes('admin_landlords')||c.path.endsWith('/landlord_verifications')||c.path.endsWith('/platform_review_events')||c.path.startsWith('/storage/')).map(c=>c.path);
  fixture.calls.length=0;await page.waitForTimeout(1200);results.idlePrefetch=privateDataCalls();assert.deepEqual(results.idlePrefetch,[],'The admin loading shell must not prefetch private records');
  for(const [label,,route,content] of routes){fixture.calls.length=0;const start=performance.now(),response=await context.request.get(base+route);assert.ok(response.ok());assert.ok((await response.text()).includes(content));results.cold.push({route:label,ms:Math.round(performance.now()-start),calls:fixture.calls.map(c=>c.path)});}
  for(let round=0;round<3;round++)for(const [label,heading,route] of routes){
    const link=page.getByRole('navigation',{name:'Admin navigation'}).getByRole('link',{name:label,exact:true});fixture.calls.length=0;await link.hover();await page.waitForTimeout(450);assert.deepEqual(privateDataCalls(),[],'Hover must not fetch admin records');
    fixture.calls.length=0;
    const start=performance.now();await link.click();
    await page.waitForFunction(({route,heading})=>Array.from(document.querySelectorAll('.admin-loading')).some(el=>el.getClientRects().length>0)||(location.pathname===route&&Array.from(document.querySelectorAll('h1')).some(h=>h.textContent===heading&&h.getClientRects().length>0)),{route,heading});
    const feedbackMs=Math.round(performance.now()-start);
    await page.waitForFunction(({route,heading})=>location.pathname===route&&Array.from(document.querySelectorAll('h1')).some(h=>h.textContent===heading&&h.getClientRects().length>0),{route,heading});
    results.navigation.push({route:label,feedbackMs,loadedMs:Math.round(performance.now()-start),calls:fixture.calls.map(c=>c.path)});
    await page.waitForTimeout(350);
  }
  // The server must re-check privileges even after warming the navigation shell.
  fixture.revokeAdmin();await page.getByRole('navigation',{name:'Admin navigation'}).getByRole('link',{name:'Landlords',exact:true}).click();await page.waitForURL(base+'/admin/login');
  assert.equal(await page.getByText('Demo Rentals',{exact:true}).count(),0);
  console.log('PASS revoked access blocked after navigation');
  console.log('ADMIN BENCHMARK',JSON.stringify(results));await fs.writeFile(path.join(resultsDir,'admin-navigation-'+mode+'.json'),JSON.stringify(results,null,2));
}finally{
  await browser?.close();if(app&&app.exitCode===null){const stopped=new Promise(resolve=>app.once('exit',resolve));app.kill();await stopped;}fixture?.server.close();
  if(path.dirname(path.resolve(temp))===path.resolve(resultsDir)&&path.basename(temp).startsWith('.admin-nav-'+mode+'-'))await fs.rm(temp,{recursive:true,force:true,maxRetries:3,retryDelay:250});
}
