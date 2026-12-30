import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authCookieOptions } from '../src/lib/supabase/cookie-options.ts';

test('auth cookies are host-wide, httpOnly and same-site across all tabs',()=>{
  assert.deepEqual(authCookieOptions('http://localhost:3000',false),{path:'/',httpOnly:true,sameSite:'lax',secure:false});
  assert.equal(authCookieOptions('http://localhost:3000',true).secure,false);
  assert.equal(authCookieOptions('http://127.0.0.1:3000',true).secure,false);
  assert.equal(authCookieOptions('https://rentping.example',true).secure,true);
  assert.equal(authCookieOptions('http://rentping.example',true).secure,true);
});
