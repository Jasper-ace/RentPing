import {test} from 'node:test';
import assert from 'node:assert/strict';
import {amenitiesFor,validateAmenities,knownAmenities} from '../src/lib/amenities.ts';

test('all six property kinds offer relevant inclusions without duplicates',()=>{
  for(const kind of ['apartment','boarding_house','dormitory','condominium','house','bedspace']){
    const options=amenitiesFor(kind);
    assert.ok(options.includes('wifi'));
    assert.equal(new Set(options).size,options.length);
  }
  assert.ok(amenitiesFor('condominium').includes('pool'));
  assert.ok(amenitiesFor('house').includes('garden'));
  assert.ok(amenitiesFor('bedspace').includes('individual_locker'));
  assert.ok(!amenitiesFor('bedspace').includes('pool'));
  assert.deepEqual(amenitiesFor('unknown'),[]);
});
test('server validation rejects unknown, cross-kind and non-string selections',()=>{
  assert.equal(validateAmenities('bedspace',['pool']),null);
  assert.equal(validateAmenities('house',['not_real']),null);
  assert.equal(validateAmenities('apartment',[123]),null);
  assert.deepEqual(validateAmenities('apartment',['wifi','tv','wifi']),['wifi','tv']);
  assert.deepEqual(validateAmenities('apartment',[]),[]);
});
test('display handles legacy or malformed values',()=>{
  assert.deepEqual(knownAmenities(null),[]);
  assert.deepEqual(knownAmenities(['wifi','wifi','invalid',null]),['wifi']);
});
