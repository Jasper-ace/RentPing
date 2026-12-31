import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright';
import {fixtureServer} from '../marketing/video/scripts/fixture.mjs';
import assert from 'node:assert/strict';

// Isolated demo credentials and a local fake API: never use actual customers.
const root=process.cwd(),base='http://127.0.0.1:3183';
await fs.mkdir('test-results',{recursive:true});
const temp=await fs.mkdtemp(path.join(root,'test-results','.portal-isolation-'));
let app,browser,fixture;
try{
  for(const n of ['src','package.json','tsconfig.json','postcss.config.mjs','next.config.ts','AGENTS.md'])await fs.cp(path.join(root,n),path.join(temp,n),{recursive:true});
  fixture=await fixtureServer(3184);
  const env={...process.env,NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:3184',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'fixture-local-only',NEXT_PUBLIC_SITE_URL:base,SUPABASE_GOOGLE_AUTH_ENABLED:'false',NEXT_TELEMETRY_DISABLED:'1',NODE_PATH:path.join(root,'node_modules')};
  const bin=path.join(root,'node_modules','next','dist','bin','next');
  const build=spawn(process.execPath,[bin,'build','--webpack'],{cwd:temp,env,stdio:'inherit'});
  await new Promise((resolve,reject)=>build.once('exit',code=>code===0?resolve():reject(Error('Build failed: '+code))));
  app=spawn(process.execPath,[bin,'start','-p','3183','-H','127.0.0.1'],{cwd:temp,env,stdio:'inherit'});
  for(let n=0;n<60;n++){try{if((await fetch(base+'/landlord/login')).ok)break;}catch{}await new Promise(r=>setTimeout(r,1000));}
  const chrome=process.env.CHROME_PATH||(existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')?'C:/Program Files/Google/Chrome/Application/chrome.exe':undefined);
  browser=await chromium.launch({...(chrome?{executablePath:chrome}:{}),headless:true});
  for(const scenario of [
    {email:'maya@example.test',role:'tenant',destination:'/tenant',wrong:'landlord'},
    {email:'alex@example.test',role:'landlord',destination:'/dashboard',wrong:'tenant'},
    {email:'newtenant@example.test',role:'tenant',destination:'/tenant/connect',wrong:'landlord'},
    {email:'newlandlord@example.test',role:'landlord',destination:'/onboarding',wrong:'tenant'},
  ]){
    const ctx=await browser.newContext(),page=await ctx.newPage();
    async function logIn(portal,email=scenario.email,password='Demo-Capture-Only-64!'){
      await page.goto(base+'/'+portal+'/login');
      await page.getByLabel('Email address').fill(email);
      await page.getByLabel('Password',{exact:true}).fill(password);
      const [response]=await Promise.all([
        page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/'+portal+'/login'),
        page.getByRole('button',{name:'Sign in',exact:true}).click()
      ]);
      return response.status();
    }
    const failureMessage='Unable to sign in. Check your email and password, then try again.';
    let failureStatus;
    for(const [email,password] of [[scenario.email,'Demo-Capture-Only-64!'],[scenario.email,'Incorrect-test-password!'],['unknown@example.test','Demo-Capture-Only-64!']]){
      const status=await logIn(scenario.wrong,email,password);
      const alert=page.getByRole('alert').filter({hasText:failureMessage});
      await alert.waitFor();
      assert.equal((await alert.textContent()).trim(),failureMessage);
      assert.equal(new URL(page.url()).pathname,'/'+scenario.wrong+'/login');
      assert.equal((await ctx.cookies()).filter(c=>c.name.includes('-auth-token')&&c.value).length,0);
      failureStatus??=status;
      assert.equal(status,failureStatus,'All authentication failures must have the same HTTP status');
    }
    await logIn(scenario.role);await page.waitForURL(base+scenario.destination);
    const second=await ctx.newPage();
    for(const pathname of ['/', '/'+scenario.wrong+'/login', scenario.role==='tenant'?'/dashboard/properties':'/tenant']){
      await second.goto(base+pathname);await second.waitForURL(base+scenario.destination);
    }
    console.log('PASS',scenario.email,'indistinguishable failure messages/status, correct login and cross-tab routing verified');
    await ctx.close();
  }
}finally{
  await browser?.close();
  if(app&&app.exitCode===null){const stopped=new Promise(resolve=>app.once('exit',resolve));app.kill();await stopped;}
  fixture?.close();
  const relative=path.relative(path.resolve(root,'test-results'),path.resolve(temp));
  if(relative.startsWith('.portal-isolation-')&&!relative.includes(path.sep))await fs.rm(temp,{recursive:true,force:true});
}
