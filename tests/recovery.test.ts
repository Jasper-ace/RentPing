import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recoveryCredential } from '../src/lib/recovery.ts';

const origin='https://example.supabase.co',token='pkce_'+'a'.repeat(56),url=origin+'/auth/v1/verify?token='+token+'&type=recovery';
test('recovery accepts codes and configured provider links without following redirects',()=>{
  assert.deepEqual(recoveryCredential(' 123456 ',origin),{kind:'code',token:'123456'});
  assert.deepEqual(recoveryCredential(url+'&redirect_to=https%3A%2F%2Fother.example',origin),{kind:'link',token_hash:token});
  assert.deepEqual(recoveryCredential(url.replace(token,'b'.repeat(56)),origin),{kind:'link',token_hash:'b'.repeat(56)});
});
test('recovery rejects wrong origin, path, scheme, type, ambiguous or malformed tokens',()=>{
  for(const invalid of [url.replace(origin,'https://wrong.example'),url.replace('https:','http:'),url.replace('/verify','/authorize'),url.replace('recovery','invite'),url+'&type=recovery',url+'&token='+token,url+'#access_token=secret',url.replace(token,'abc'),url.replace('https://','https://user:pass@'),'abc','1234567',url+'&x='+'a'.repeat(2048)]){
    assert.equal(recoveryCredential(invalid,origin),null);
  }
});
