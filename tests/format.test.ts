import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCentavos,ratio,remaining,manilaDate } from '../src/lib/format.ts';
import { safeNext, portalLoginHref, portalDestination, isTenantDestination } from '../src/lib/config.ts';
test('peso inputs use exact integer centavos',()=>{assert.equal(parseCentavos('4500.50'),450050);assert.equal(parseCentavos('0.01'),1);assert.equal(parseCentavos('2.1'),210);});
test('invalid or excessive precision rejected',()=>{for(const v of ['-1','1.999','1e9','NaN','4,500',''])assert.throws(()=>parseCentavos(v));});
test('ratios and remaining balances handle zero',()=>{assert.equal(ratio(0,0),0);assert.equal(ratio(38500,48000),80);assert.equal(remaining(450000,150000),300000);assert.equal(remaining(100,200),0);});
test('local billing date uses Manila timezone',()=>assert.equal(manilaDate(new Date('2026-12-31T16:30:00Z')),'2027-01-01'));
test('callback only permits local destinations',()=>{assert.equal(safeNext('/onboarding'),'/onboarding');assert.equal(safeNext('//example.com'),'/dashboard');assert.equal(safeNext('/\\example.com'),'/dashboard');assert.equal(safeNext('https://example.com'),'/dashboard');});

test('invitation redirects allow only fixed local URLs and exact tokens',()=>{const token='a'.repeat(64);assert.equal(safeNext('/invite/'+token),'/invite/'+token);assert.equal(safeNext('/tenant'),'/tenant');assert.equal(safeNext('/invite/'+token+'?next=//evil.example'),'/dashboard');assert.equal(safeNext('//evil.example/invite/'+token),'/dashboard');});

test('portal logins preserve tenant invitations without trusting arbitrary redirects',()=>{const invite='/invite/'+'a'.repeat(64);assert.equal(portalDestination('tenant',null),'/tenant');assert.equal(portalDestination('tenant','/dashboard'),'/tenant');assert.equal(portalDestination('tenant',invite),invite);assert.equal(portalDestination('landlord',invite),'/dashboard');assert.equal(portalLoginHref('tenant',invite),'/tenant/login?next='+encodeURIComponent(invite));assert.equal(portalLoginHref('tenant','//evil.example'),'/tenant/login');assert.equal(portalLoginHref('landlord',invite,'oauth'),'/landlord/login?notice=oauth');assert.equal(isTenantDestination('/tenant'),true);assert.equal(isTenantDestination('/dashboard'),false);});
