import {test} from 'node:test';
import assert from 'node:assert/strict';
import {acceptedImage,MAX_ID_IMAGE_BYTES,reviewAllowed,statusLabel} from '../src/lib/verification-model.ts';
test('identity image signature and size checks reject arbitrary and oversized files',()=>{
  assert.equal(acceptedImage(new Uint8Array(12)),false);
  assert.equal(acceptedImage(Uint8Array.from([255,216,255])),false);
  assert.equal(acceptedImage(Uint8Array.from([255,216,255,0,0,0,0,0,0,0,0,0])),true);
  assert.equal(acceptedImage(Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,0])),true);
  const oversized=new Uint8Array(MAX_ID_IMAGE_BYTES+1);
  oversized.set([255,216,255]);
  assert.equal(acceptedImage(oversized),false);
});
test('verification decision state machine forbids self approval and out-of-order reviews',()=>{
  assert.equal(reviewAllowed('pending','approved',true),false);
  assert.equal(reviewAllowed('pending','approved',false),true);
  assert.equal(reviewAllowed('pending','rejected',false),true);
  assert.equal(reviewAllowed('approved','revoked',false),true);
  assert.equal(reviewAllowed('draft','approved',false),false);
  assert.equal(reviewAllowed('withdrawn','approved',false),false);
  assert.equal(reviewAllowed('rejected','approved',false),false);
  assert.equal(statusLabel('approved'),'Identity reviewed');
});
