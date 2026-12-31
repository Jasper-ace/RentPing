import {test,expect} from '@playwright/test';

// The listing must be published and have availability in a disposable
// landlord's development workspace. Never use customer credentials.
const listingId=process.env.RENTPING_E2E_OWNER_LISTING_ID;
const ownerEmail=process.env.RENTPING_E2E_LANDLORD_EMAIL;
const ownerPassword=process.env.RENTPING_E2E_LANDLORD_PASSWORD;

test('landlords see their own listing in preview mode, not as an applicant',async({page})=>{
  test.skip(!listingId||!ownerEmail||!ownerPassword,'A disposable landlord with a live listing is required.');
  await page.goto('/landlord/login');
  await page.getByLabel('Email address').fill(ownerEmail!);
  await page.getByLabel('Password',{exact:true}).fill(ownerPassword!);
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.keyboard.press('Escape');
  for(const route of ['/marketplace','/marketplace?saved=1','/marketplace/applications','/marketplace/'+listingId]){
    await page.goto(route);
    await expect(page).toHaveURL(/\/dashboard\/listings$/);
    await expect(page.getByRole('link',{name:'View marketplace'})).toHaveCount(0);
  }
  await page.goto('/dashboard/listings/'+listingId);
  await expect(page.getByText('Your listing',{exact:true})).toBeVisible();
  await expect(page.getByTestId('owner-listing-preview')).toBeVisible();
  await expect(page.getByRole('link',{name:'Manage listings'})).toHaveAttribute('href','/dashboard/listings');
  await expect(page.getByRole('link',{name:'Back to listings',exact:true})).toHaveAttribute('href','/dashboard/listings');
  await expect(page.getByRole('navigation',{name:'Marketplace navigation'})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Apply for this rental'})).toHaveCount(0);
  await expect(page.getByRole('button',{name:/save rental|remove from saved rentals/i})).toHaveCount(0);
});

test('tenant sees application form for a landlord listing',async({page})=>{
  const email=process.env.RENTPING_E2E_TENANT_EMAIL,password=process.env.RENTPING_E2E_TENANT_PASSWORD;
  test.skip(!listingId||!email||!password,'A disposable tenant and a live listing are required.');
  await page.goto('/tenant/login?next='+encodeURIComponent('/marketplace/'+listingId));
  await page.getByLabel('Email address').fill(email!);
  await page.getByLabel('Password',{exact:true}).fill(password!);
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByRole('button',{name:'Apply for this rental'})).toBeVisible();
  await expect(page.getByTestId('owner-listing-preview')).toHaveCount(0);
  await expect(page.getByRole('link',{name:'My rentals',exact:true})).toHaveAttribute('href','/tenant');
});
