import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hasLandlordRole,readMarketplaceFilters,marketplaceHref,photoExtension,MAX_PHOTO_BYTES,validPhotoSize,listingPhotoPath,isMp4Video,MAX_VIDEO_BYTES,validVideoSize,listingVideoPath} from '../src/lib/marketplace-model.ts';
import {safeNext,portalLoginHref,portalDestination,isTenantDestination} from '../src/lib/config.ts';

test('marketplace filters validate public query parameters and preserve pagination',()=>{
  const valid=readMarketplaceFilters({q:'  Baguio  ',kind:'boarding_house',min:'2500',max:'8000',amenity:'wifi',saved:'1',page:'2'});
  assert.equal(valid.q,'Baguio');assert.equal(valid.kind,'boarding_house');assert.equal(valid.minCentavos,250000);assert.equal(valid.maxCentavos,800000);
  assert.equal(valid.amenity,'wifi');assert.equal(valid.saved,true);assert.equal(valid.page,2);
  assert.equal(marketplaceHref(valid),'/marketplace?q=Baguio&kind=boarding_house&min=2500&max=8000&amenity=wifi&saved=1&page=2');
  const invalid=readMarketplaceFilters({kind:'not-kind',min:'-1',amenity:'not-amenity',page:'9999'});
  assert.equal(invalid.kind,'');assert.equal(invalid.minCentavos,null);assert.equal(invalid.amenity,'');assert.equal(invalid.page,400);
});
test('marketplace authentication preserves safe destinations without allowing external redirects',()=>{
  const listing='/marketplace/12345678-1234-4123-8123-123456789abc';
  assert.equal(safeNext(listing),listing);assert.equal(portalDestination('tenant',listing),listing);assert.equal(isTenantDestination(listing),true);
  assert.equal(portalLoginHref('tenant',listing),'/tenant/login?next='+encodeURIComponent(listing));
  assert.equal(safeNext('/marketplace/applications'),'/marketplace/applications');
  assert.equal(safeNext('/marketplace/../dashboard'),'/dashboard');assert.equal(safeNext('https://malicious.example/marketplace'),'/dashboard');
});
test('photo validation checks supported signatures, declared type and size',()=>{
  const jpg=new Uint8Array([255,216,255,0,1,2,3,4,5,6,7,8]);
  assert.equal(photoExtension(jpg,'image/jpeg'),'jpg');assert.equal(photoExtension(jpg,'image/png'),null);
  assert.equal(photoExtension(new Uint8Array(MAX_PHOTO_BYTES+1),'image/jpeg'),null);
  assert.equal(photoExtension(new Uint8Array(12),'image/svg+xml'),null);
});
test('photos of up to 5 MiB are accepted, larger files and foreign paths are rejected',()=>{
  const size=5*1024*1024;
  assert.equal(MAX_PHOTO_BYTES,size);assert.equal(validPhotoSize(size),true);assert.equal(validPhotoSize(size+1),false);
  const bytes=new Uint8Array(size);bytes.set([255,216,255]);assert.equal(photoExtension(bytes,'image/jpeg'),'jpg');
  const listing='12345678-1234-4123-8123-123456789abc',file='12345678-1234-4123-8123-123456789def';
  assert.equal(listingPhotoPath(listing,listing+'/'+file+'.jpg'),true);assert.equal(listingPhotoPath(listing,file+'/'+file+'.jpg'),false);assert.equal(listingPhotoPath(listing,listing+'/../x.png'),false);
});
test('walkthrough video validates MP4 file headers and byte limits',()=>{
  const mp4=new Uint8Array([0,0,0,24,102,116,121,112,105,115,111,109]);
  assert.equal(isMp4Video(mp4,MAX_VIDEO_BYTES,'video/mp4'),true);
  assert.equal(isMp4Video(mp4,MAX_VIDEO_BYTES+1,'video/mp4'),false);
  assert.equal(isMp4Video(mp4,200,'video/quicktime'),false);
  assert.equal(isMp4Video(new Uint8Array(12),200,'video/mp4'),false);
  assert.equal(isMp4Video(new Uint8Array([0,0,0,24,102,116,121,112,113,116,32,32]),200,'video/mp4'),false);
  assert.equal(validVideoSize(0),false);assert.equal(validVideoSize(1.5),false);
});
test('video actions use only listing-scoped versioned MP4 paths',()=>{
  const id='12345678-1234-4123-8123-123456789abc',name='12345678-1234-4123-8123-123456789def';
  assert.equal(listingVideoPath(id,id+'/'+name+'.mp4'),true);
  assert.equal(listingVideoPath(id,name+'/'+name+'.mp4'),false);
  assert.equal(listingVideoPath(id,id+'/../x.mp4'),false);
  assert.equal(listingVideoPath(id,id+'/'+name+'.html'),false);
});

test('marketplace excludes workspace staff regardless of other tenant memberships',()=>{
  assert.equal(hasLandlordRole(['owner']),true);
  assert.equal(hasLandlordRole(['tenant','owner']),true);
  assert.equal(hasLandlordRole(['manager','tenant']),true);
  assert.equal(hasLandlordRole(['tenant']),false);
  assert.equal(hasLandlordRole([]),false); // new tenants can apply before connecting to a rental
});
