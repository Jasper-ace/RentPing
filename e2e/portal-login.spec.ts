import { test, expect } from '@playwright/test';
test('tenant auth pages show a responsive sample portal poster',async({page})=>{
  await page.goto('/tenant/login');
  const poster=page.getByRole('figure',{name:'Tenant portal demo with sample data'});
  await expect(poster).toBeVisible();
  await expect(poster.getByText('Demo',{exact:true})).toBeVisible();
  await expect(poster.getByText('Sunrise Apartments')).toBeVisible();
  await expect(page.getByRole('heading',{name:'Tenant sign in'})).toBeVisible();
  await page.getByRole('link',{name:'Create an account'}).click();
  await expect(page.getByRole('heading',{name:'Create your tenant account'})).toBeVisible();
  await expect(poster).toBeVisible();
  const fits=await poster.evaluate(element=>{
    const rect=element.getBoundingClientRect();
    return rect.left>=0&&rect.right<=document.documentElement.clientWidth+1&&element.scrollWidth<=element.clientWidth+1;
  });
  expect(fits).toBe(true);
  await page.goto('/landlord/login');
  await expect(page.getByRole('heading',{name:'Landlord sign in'})).toBeVisible();
  await expect(poster).toHaveCount(0);
});
test('protected tenant and landlord portals redirect to their own public login pages',async({page})=>{
  await page.goto('/tenant');
  await expect(page).toHaveURL(/\/tenant\/login(?:\?|$)/);
  await expect(page.getByRole('heading',{name:'Tenant sign in'})).toBeVisible();
  await expect(page.getByRole('textbox',{name:'Email address'})).toBeVisible();
  await page.goto('/tenant/payments');
  await expect(page).toHaveURL(/\/tenant\/login(?:\?|$)/);
  await page.goto('/tenant/settings');
  await expect(page).toHaveURL(/\/tenant\/login(?:\?|$)/);
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/landlord\/login(?:\?|$)/);
  await expect(page.getByRole('heading',{name:'Landlord sign in'})).toBeVisible();
  await page.getByRole('link',{name:'Are you a tenant? Tenant sign in'}).click();
  await expect(page).toHaveURL(/\/tenant\/login$/);
  await expect(page.getByRole('link',{name:'Create an account'})).toHaveAttribute('href','/register?next=%2Ftenant');
});
test('invitation keeps a safe tenant destination through login and registration',async({page})=>{
  const destination='/invite/'+'a'.repeat(64);
  await page.goto(destination);
  test.skip(await page.getByText("RentPing is not configured. Please contact your landlord.").isVisible(),"This test requires configured Supabase.");
  await page.getByRole('link',{name:'Sign in to accept'}).click();
  await expect(page.getByRole('heading',{name:'Tenant sign in'})).toBeVisible();
  expect(new URL(page.url()).searchParams.get('next')).toBe(destination);
  await page.getByRole('link',{name:'Create an account'}).click();
  await expect(page.getByRole('heading',{name:'Create your tenant account'})).toBeVisible();
  expect(new URL(page.url()).searchParams.get('next')).toBe(destination);
});
