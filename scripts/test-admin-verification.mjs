import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {adminFixture,demoCredentials,fixtureRecoveryToken} from './admin-verification-fixture.mjs';

const root=process.cwd(),base='http://127.0.0.1:3193';
await fs.mkdir('test-results',{recursive:true});
const temp=await fs.mkdtemp(path.join(root,'test-results','.admin-verification-'));
let app,browser,fixture;
try{
  for(const n of ['src','package.json','tsconfig.json','postcss.config.mjs','next.config.ts','AGENTS.md'])await fs.cp(path.join(root,n),path.join(temp,n),{recursive:true});
  fixture=await adminFixture(3194);
  const env={...process.env,NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:3194',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'fixture-local-only',NEXT_PUBLIC_SITE_URL:base,SUPABASE_GOOGLE_AUTH_ENABLED:'false',NEXT_TELEMETRY_DISABLED:'1',NODE_PATH:path.join(root,'node_modules')};
  const bin=path.join(root,'node_modules','next','dist','bin','next');
  const build=spawn(process.execPath,[bin,'build','--webpack'],{cwd:temp,env,stdio:'inherit'});await new Promise((resolve,reject)=>build.once('exit',code=>code===0?resolve():reject(Error('Build failed: '+code))));
  app=spawn(process.execPath,[bin,'start','-p','3193','-H','127.0.0.1'],{cwd:temp,env,stdio:'inherit'});
  for(let n=0;n<60;n++){try{if((await fetch(base+'/admin/login')).ok)break;}catch{}await new Promise(r=>setTimeout(r,1000));}
  const chrome=process.env.CHROME_PATH||(existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')?'C:/Program Files/Google/Chrome/Application/chrome.exe':undefined);
  browser=await chromium.launch({...(chrome?{executablePath:chrome}:{}),headless:true});
  const ownerCtx=await browser.newContext({viewport:{width:1440,height:900}}),owner=await ownerCtx.newPage();
  const adminCtx=await browser.newContext({viewport:{width:1440,height:900}}),admin=await adminCtx.newPage();
  const adminPassword='Fixture-Updated-Password-2026!';
  const login=async(page,route,email)=>{await page.goto(base+route);await page.getByLabel('Email address').fill(email);await page.getByLabel('Password',{exact:true}).fill(email===demoCredentials.admin?adminPassword:demoCredentials.password);await page.getByRole('button',{name:'Sign in',exact:true}).click();};
  const recoveryLink='http://127.0.0.1:3194/auth/v1/verify?token='+fixtureRecoveryToken+'&type=recovery&redirect_to='+encodeURIComponent(base+'/auth/callback?next=/reset-password');
  const requestCtx=await browser.newContext(),requestPage=await requestCtx.newPage();
  await requestPage.goto(base+'/forgot-password');await requestPage.getByLabel('Email address').fill(demoCredentials.admin);await requestPage.getByRole('button',{name:'Send reset email'}).click();await requestPage.getByRole('status').filter({hasText:'password reset email'}).waitFor();assert.equal(fixture.recoveryCodes.get(demoCredentials.admin),'654321');await requestCtx.close();
  // A separate browser context must be able to recover without the request's PKCE cookie.
  await admin.goto(base+'/recover-password');await admin.getByLabel('Email address').fill(demoCredentials.admin);await admin.getByLabel('Recovery link or code').fill('000000');await admin.getByRole('button',{name:'Verify recovery'}).click();await admin.getByRole('alert').filter({hasText:'invalid or expired'}).waitFor();
  await admin.getByLabel('Email address').fill(demoCredentials.admin);await admin.getByLabel('Recovery link or code').fill(recoveryLink);await admin.getByRole('button',{name:'Verify recovery'}).click();await admin.waitForURL(base+'/reset-password');await admin.getByLabel('New password').fill(adminPassword);await admin.getByRole('button',{name:'Update password'}).click();await admin.waitForURL(base+'/admin/login?notice=password-reset');await admin.getByText('Password updated. Sign in with your new password.').waitFor();assert.equal(fixture.recoveryCodes.has(demoCredentials.admin),false);assert.equal((await adminCtx.cookies()).filter(c=>c.name.includes('-auth-token')&&c.value).length,0);
  await admin.goto(base+'/recover-password');await admin.getByLabel('Email address').fill(demoCredentials.admin);await admin.getByLabel('Recovery link or code').fill(recoveryLink);await admin.getByRole('button',{name:'Verify recovery'}).click();await admin.getByRole('alert').filter({hasText:'invalid or expired'}).waitFor();
  console.log('PASS cross-browser recovery, invalid code and replayed link denial, password update and dedicated admin sign-in');
  await owner.goto(base+'/admin');await owner.waitForURL(base+'/admin/login');
  for(const e of [demoCredentials.owner,demoCredentials.tenant]){await login(owner,'/admin/login',e);await owner.getByRole('alert').filter({hasText:'Unable to sign in.'}).waitFor();assert.equal((await ownerCtx.cookies()).filter(c=>c.name.includes('-auth-token')&&c.value).length,0);}
  console.log('PASS guest and ordinary accounts denied admin portal');
  await owner.addInitScript(()=>localStorage.setItem('rentping:guide:v1:owner:20000000-0000-4000-8000-000000000011','seen'));
  await login(owner,'/landlord/login',demoCredentials.owner);await owner.waitForURL(base+'/dashboard');await owner.goto(base+'/dashboard/verification');await owner.keyboard.press('Escape');
  async function submit(){await owner.getByLabel('Full legal name').fill('Demo Landlord');await owner.getByLabel('Government-issued ID type').selectOption('passport');await owner.getByLabel('Redacted ID image').setInputFiles({name:'fictional-id.jpg',mimeType:'image/jpeg',buffer:fixture.image});await owner.getByRole('checkbox').check();await owner.getByRole('button',{name:'Submit for verification'}).click();await owner.getByText('Your request is under review').waitFor();}
  await submit();let id=fixture.requests.at(-1).id;assert.equal(fixture.requests.at(-1).status,'pending');assert.equal(fixture.objects.size,1);assert.equal((await ownerCtx.request.get(base+'/admin/verifications/'+id+'/document')).status(),404);console.log('PASS landlord submission and unauthorized document access denied');
  await login(admin,'/admin/login',demoCredentials.admin);await admin.waitForURL(base+'/admin/security');await admin.goto(base+'/admin/verifications');await admin.waitForURL(base+'/admin/security');assert.equal((await adminCtx.request.get(base+'/admin/verifications/'+id+'/document')).status(),404);
  await admin.getByRole('button',{name:'Set up authenticator'}).click();await admin.getByText('FIXTUREONLYSECRET').waitFor();await admin.getByLabel('Authenticator code').fill('000000');await admin.getByRole('button',{name:'Verify and continue'}).click();await admin.getByRole('alert').filter({hasText:'Unable to verify'}).waitFor();await admin.getByLabel('Authenticator code').fill('123456');await admin.getByRole('button',{name:'Verify and continue'}).click();await admin.waitForURL(base+'/admin');await admin.getByRole('heading',{name:'Platform overview'}).waitFor();console.log('PASS MFA enrollment, invalid code rejection and admin access after MFA');
  await admin.screenshot({path:'test-results/admin-overview.png'});
  await admin.goto(base+'/admin/verifications/'+id);await admin.getByRole('heading',{name:'Review identity'}).waitFor();const doc=await adminCtx.request.get(base+'/admin/verifications/'+id+'/document');assert.equal(doc.status(),200);assert.match(doc.headers()['content-type'],/image\/jpeg/);assert.match(doc.headers()['cache-control'],/no-store/);
  await admin.getByRole('button',{name:'Approve identity'}).click();await admin.getByText('Identity reviewed',{exact:true}).waitFor();assert.equal(fixture.requests.at(-1).status,'approved');assert.equal(fixture.objects.size,0);await owner.reload();await owner.getByText('Your identity has been reviewed').waitFor();console.log('PASS document access audit, approval, evidence purge, landlord status update');
  await admin.getByLabel('Decision note').fill('Fixture revocation test');await admin.getByRole('button',{name:'Revoke verification'}).click();await admin.getByText('Revoked',{exact:true}).waitFor();await owner.reload();await owner.getByText('Verification revoked').waitFor();await submit();id=fixture.requests.at(-1).id;await admin.goto(base+'/admin/verifications/'+id);await admin.getByLabel('Decision note').fill('Fixture rejection test');await admin.getByRole('button',{name:'Reject request'}).click();await admin.getByText('Rejected',{exact:true}).waitFor();await owner.reload();await owner.getByText('Your request was rejected').waitFor();assert.equal(fixture.objects.size,0);assert.ok(fixture.events.some(e=>e.action==='document_access'));console.log('PASS revoke, reapply, reject and evidence cleanup');
  await admin.goto(base+'/admin/audit');await admin.getByRole('heading',{name:'Review activity'}).waitFor();await admin.getByText('Evidence removed',{exact:true}).first().waitFor();await admin.goto(base+'/admin/landlords');await admin.getByRole('heading',{name:'Landlords'}).waitFor();await admin.getByText('Demo Rentals',{exact:true}).waitFor();
  // Client-side search must not reload the page or lose the authenticated shell.
  await admin.evaluate(()=>{window.__fixtureNavigation='same-document';});
  await admin.getByLabel('Search landlords').fill('Demo Rentals');await admin.getByRole('button',{name:'Search'}).click();await admin.waitForURL(url=>url.pathname==='/admin/landlords'&&url.searchParams.get('q')==='Demo Rentals');await admin.getByText('Demo Rentals',{exact:true}).waitFor();assert.equal(await admin.evaluate(()=>window.__fixtureNavigation),'same-document');
  await admin.getByRole('link',{name:'Clear',exact:true}).click();await admin.waitForURL(base+'/admin/landlords');await admin.getByRole('link',{name:'Clear',exact:true}).waitFor({state:'hidden'});await admin.getByText('Demo Rentals',{exact:true}).waitFor();assert.equal(await admin.getByLabel('Search landlords').inputValue(),'');
  console.log('PASS landlord search and clear use client-side navigation');
  for(const width of [768,390]){await admin.setViewportSize({width,height:844});await admin.goto(base+'/admin');await admin.getByRole('heading',{name:'Platform overview'}).waitFor();assert.equal(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);await admin.screenshot({path:'test-results/admin-overview-'+width+'.png'});await owner.setViewportSize({width,height:844});await owner.goto(base+'/dashboard/verification');await owner.getByRole('heading',{name:'Identity verification'}).waitFor();assert.equal(await owner.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);if(width===390)await owner.screenshot({path:'test-results/landlord-verification-mobile.png'});}
  console.log('PASS admin and landlord layouts on desktop, tablet and mobile');
  // A server-side privilege revocation cannot be bypassed by a warmed admin route.
  await admin.setViewportSize({width:1440,height:900});fixture.revokeAdmin();await admin.getByRole('navigation',{name:'Admin navigation'}).getByRole('link',{name:'Landlords',exact:true}).click();await admin.waitForURL(base+'/admin/login');assert.equal(await admin.getByText('Demo Rentals',{exact:true}).count(),0);assert.equal((await adminCtx.request.get(base+'/admin/verifications/'+id+'/document')).status(),404);
  console.log('PASS revoked admin cannot navigate to records or read identity evidence');
}finally{await browser?.close();if(app&&app.exitCode===null){const stopped=new Promise(resolve=>app.once('exit',resolve));app.kill();await stopped;}fixture?.server.close();const relative=path.relative(path.resolve(root,'test-results'),path.resolve(temp));if(relative.startsWith('.admin-verification-')&&!relative.includes(path.sep))await fs.rm(temp,{recursive:true,force:true});}
