import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activePortalPath, activePortalValue, readActivePortal, portalForPath,accountPortal,canSignIntoPortal } from '../src/lib/session-routing.ts';
test('entry routing respects verified membership before a stored preference',()=>{
  assert.equal(activePortalPath(['tenant'],'landlord'),'/tenant');
  assert.equal(activePortalPath(['owner'],'tenant'),'/dashboard');
  assert.equal(activePortalPath(['owner','tenant'],'tenant'),'/tenant');
  assert.equal(activePortalPath(['owner','tenant'],'landlord'),'/dashboard');
  assert.equal(activePortalPath([], 'tenant'),'/tenant/connect');
  assert.equal(activePortalPath([]),'/onboarding');
});
test('wrong-portal sign-ins are rejected regardless of the requested route',()=>{
  assert.equal(canSignIntoPortal(['tenant'],undefined,'landlord'),false);
  assert.equal(canSignIntoPortal(['owner'],undefined,'tenant'),false);
  assert.equal(canSignIntoPortal(['manager'],undefined,'tenant'),false);
  assert.equal(canSignIntoPortal(['tenant'],undefined,'tenant'),true);
  assert.equal(canSignIntoPortal(['owner'],undefined,'landlord'),true);
  assert.equal(canSignIntoPortal([],'tenant','landlord'),false);
  assert.equal(canSignIntoPortal([],'landlord','tenant'),false);
  assert.equal(accountPortal([],'tenant','landlord'),'tenant');
  assert.equal(accountPortal(['tenant'],'landlord','landlord'),'tenant');
  assert.equal(accountPortal(['owner','tenant'],'landlord','tenant'),'tenant');
  assert.equal(canSignIntoPortal([],undefined,'tenant'),true);
  assert.equal(canSignIntoPortal([],'admin','landlord'),false);
  assert.equal(canSignIntoPortal([],'admin','tenant'),false);
});
test('portal preference is user-bound and sign-in/provisioning URLs do not switch it',()=>{
  assert.equal(readActivePortal(activePortalValue('a','tenant'),'a'),'tenant');
  assert.equal(readActivePortal(activePortalValue('a','tenant'),'b'),undefined);
  assert.equal(portalForPath('/tenant/settings'),'tenant');
  assert.equal(portalForPath('/dashboard/properties'),'landlord');
  assert.equal(portalForPath('/tenant/login'),undefined);
  assert.equal(portalForPath('/tenant/connect'),undefined);
  assert.equal(portalForPath('/landlord/login'),undefined);
});
