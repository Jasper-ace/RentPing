import { test, expect } from '@playwright/test';

// Use a dedicated disposable landlord account in a development Supabase
// project. Never point this test at a real customer's credentials.
const email=process.env.RENTPING_E2E_LANDLORD_EMAIL;
const password=process.env.RENTPING_E2E_LANDLORD_PASSWORD;

test('landlord session is shared across tabs and removed by sign-out',async({page,context})=>{
  test.skip(!email||!password,'A disposable landlord fixture is required.');
  await page.goto('/landlord/login');
  await page.getByLabel('Email address').fill(email!);
  await page.getByLabel('Password',{exact:true}).fill(password!);
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.keyboard.press('Escape');
  const sessionCookies=(await context.cookies()).filter(cookie=>cookie.name.includes('-auth-token'));
  expect(sessionCookies.length).toBeGreaterThan(0);
  for(const cookie of sessionCookies){
    expect(cookie.path).toBe('/');
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.sameSite).toBe('Lax');
    expect(cookie.expires).toBeGreaterThan(Date.now()/1000);
  }
  const second=await context.newPage();
  await second.goto('/landlord/login');
  await expect(second).toHaveURL(/\/dashboard$/);
  await second.reload();
  await expect(second).toHaveURL(/\/dashboard$/);
  for(const entry of ['/','/login','/tenant/login','/landlord/login','/register']) {
    await second.goto(entry);
    await expect(second).toHaveURL(/\/dashboard$/);
  }
  await second.keyboard.press('Escape');
  if(await second.getByRole('button',{name:'Open navigation'}).isVisible()) {
    await second.getByRole('button',{name:'Open navigation'}).click();
  }
  await second.getByRole('button',{name:'Sign out',exact:true}).click();
  await expect(second).toHaveURL(/\/landlord\/login$/);
  await page.reload();
  await expect(page).toHaveURL(/\/landlord\/login$/);
  expect((await context.cookies()).filter(cookie=>cookie.name.includes('-auth-token')&&cookie.value)).toHaveLength(0);
});

test('connected tenant session always redirects entry pages to the tenant portal',async({page,context})=>{
  const tenantEmail=process.env.RENTPING_E2E_TENANT_EMAIL, tenantPassword=process.env.RENTPING_E2E_TENANT_PASSWORD;
  test.skip(!tenantEmail||!tenantPassword,'A disposable connected tenant fixture is required.');
  await page.goto('/tenant/login');
  await page.getByLabel('Email address').fill(tenantEmail!);
  await page.getByLabel('Password',{exact:true}).fill(tenantPassword!);
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page).toHaveURL(/\/tenant$/);
  const second=await context.newPage();
  for(const entry of ['/','/login','/landlord/login','/tenant/login','/register']){
    await second.goto(entry);
    await expect(second).toHaveURL(/\/tenant$/);
  }
});
