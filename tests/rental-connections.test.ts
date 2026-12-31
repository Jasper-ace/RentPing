import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classifyTenantWorkspaces,isActiveRental} from '../src/lib/rental-connections.ts';

const today='2026-12-31';
const morningStar={id:'morning-star',name:'Morning Star'};
const other={id:'other',name:'Other rentals'};
const agreement={organization_id:morningStar.id,status:'active',ends_on:null,leave_status:'none'};

test('approved leave disconnects the last rental but preserves workspace history',()=>{
  const approved={...agreement,status:'ended',ends_on:today,leave_status:'approved'};
  const result=classifyTenantWorkspaces([morningStar],[approved],today);
  assert.deepEqual(result.connectedOrganizations,[]);
  assert.deepEqual(result.previousOrganizations,[morningStar]);
  assert.equal(isActiveRental(approved,today),false);
});

test('a pending or declined leave remains connected',()=>{
  for(const state of ['pending','rejected']){
    assert.equal(isActiveRental({...agreement,leave_status:state},today),true);
  }
});

test('leaving one workspace does not disconnect another active workspace',()=>{
  const result=classifyTenantWorkspaces([morningStar,other],[
    {...agreement,status:'ended',leave_status:'approved',ends_on:today},
    {...agreement,organization_id:other.id}
  ],today);
  assert.deepEqual(result.connectedOrganizations,[other]);
  assert.deepEqual(result.previousOrganizations,[morningStar]);
});

test('accepting another rental from the same landlord reconnects that workspace',()=>{
  const result=classifyTenantWorkspaces([morningStar],[
    {...agreement,status:'ended',leave_status:'approved',ends_on:today},agreement
  ],today);
  assert.deepEqual(result.connectedOrganizations,[morningStar]);
  assert.deepEqual(result.previousOrganizations,[]);
});

test('expired or cancelled agreements cannot keep a workspace connected',()=>{
  assert.equal(isActiveRental({...agreement,ends_on:'2026-12-30'},today),false);
  assert.equal(isActiveRental({...agreement,ends_on:today},today),true);
  assert.equal(isActiveRental({...agreement,status:'cancelled'},today),false);
  assert.equal(isActiveRental({...agreement,leave_status:'approved'},today),false);
  assert.deepEqual(classifyTenantWorkspaces([morningStar],[],today).connectedOrganizations,[]);
});
