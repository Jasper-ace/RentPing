import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activePortalPath, activePortalValue, readActivePortal, portalForPath } from '../src/lib/session-routing.ts';
test('entry routing respects verified membership before a stored preference',()=>{
  assert.equal(activePortalPath(['tenant'],'landlord'),'/tenant');
  assert.equal(activePortalPath(['owner'],'tenant'),'/dashboard');
  assert.equal(activePortalPath(['owner','tenant'],'tenant'),'/tenant');
  assert.equal(activePortalPath(['owner','tenant'],'landlord'),'/dashboard');
  assert.equal(activePortalPath([], 'tenant'),'/tenant/connect');
  assert.equal(activePortalPath([]),'/onboarding');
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
