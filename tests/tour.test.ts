import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseBubblePosition, rectAt, splitGraphemes, tourSteps, typingDelay, welcomeMessages } from '../src/components/tour/model.ts';

test('typing preserves grapheme clusters, newlines, punctuation and emoji', () => {
  const text = 'Hi, Jasper! 👋🏽\nFamily: 👨‍👩‍👧‍👦 e\u0301';
  const letters = splitGraphemes(text);
  assert.equal(letters.join(''), text);
  assert.ok(letters.includes('👋🏽'));
  assert.ok(letters.includes('👨‍👩‍👧‍👦'));
  assert.ok(letters.includes('e\u0301'));
  assert.ok(letters.includes('\n'));
  assert.equal(typingDelay('a', () => 0), 20);
  assert.equal(typingDelay(',', () => .5), 125);
  assert.equal(typingDelay('?', () => .5), 250);
});

const intersect = (a: ReturnType<typeof rectAt>, b: ReturnType<typeof rectAt>) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

for (const viewport of [{width: 1440, height: 900}, {width: 768, height: 1024}, {width: 390, height: 844}, {width: 320, height: 568}]) {
  test(`adaptive bubble fits ${viewport.width}x${viewport.height} and avoids navigation and target`, () => {
    const navigation = rectAt(Math.max(12, viewport.width / 2 - 199), viewport.height - 120, Math.min(398, viewport.width - 24), 108);
    const targets = [
      rectAt(viewport.width - 115, 65, 95, 36),
      rectAt(14, 130, 120, 36),
      rectAt(viewport.width / 2 - 70, viewport.height - 180, 140, 36),
      rectAt(viewport.width / 2 - 70, viewport.height / 2, 140, 30),
    ];
    for (const target of targets) {
      const cursor = {x: target.left + 12, y: target.top + 10};
      let side: 'above' | 'below' | 'right' | 'left' | undefined;
      for (const size of [{width: 64, height: 44}, {width: 175, height: 48}, {width: Math.min(320, viewport.width * .85), height: 126}]) {
        const p = chooseBubblePosition(cursor, size, viewport, target, navigation, side);
        const box = rectAt(p.x, p.y, size.width, size.height);
        assert.ok(box.left >= 12 && box.right <= viewport.width - 12 + .001);
        assert.ok(box.top >= 12 && box.bottom <= viewport.height - 12 + .001);
        assert.ok(!intersect(box, target), JSON.stringify({box,target,viewport}));
        assert.ok(!intersect(box, navigation), JSON.stringify({box,navigation,viewport}));
        side = p.side;
      }
    }
  });
}

test('initial greeting is personalized and walkthrough only uses supported routes and safe clicks', () => {
  assert.equal(welcomeMessages('Jasper Ace')[0], 'Hey, Jasper! 👋');
  const steps = tourSteps('owner');
  assert.deepEqual(steps.filter(s => s.navigate).map(s => s.route), ['/dashboard', '/dashboard/properties', '/dashboard/units', '/dashboard/tenants', '/dashboard/settings']);
  assert.deepEqual(steps.filter(s => s.click).map(s => s.target), ['theme', 'sidebar-toggle']);
  assert.ok(tourSteps('demo').every(step => step.route === '/demo'));
  assert.ok(tourSteps('tenant').every(step => step.route.startsWith('/tenant')));
  assert.deepEqual(tourSteps('tenant').filter(step=>step.navigate).map(step=>step.route),['/tenant','/tenant/payments','/tenant/settings']);
});

test('large form spotlights keep the message near the cursor and away from the form', () => {
  const desktop = {width:1440,height:900};
  const form = rectAt(1090,190,320,406);
  const cursor = {x:1132,y:214};
  const nav = rectAt(550,840,340,38);
  const size = {width:320,height:114};
  const pos = chooseBubblePosition(cursor,size,desktop,form,nav,'below');
  assert.ok(pos.side === 'left' || pos.side === 'above');
  assert.ok(!intersect(rectAt(pos.x,pos.y,size.width,size.height),form));

  const mobile = {width:375,height:844};
  const tall = rectAt(13,211,349,480);
  const mobileNav = rectAt(20,742,335,38);
  const mobilePos = chooseBubblePosition({x:55,y:235},size,mobile,tall,mobileNav);
  const bubble = rectAt(mobilePos.x,mobilePos.y,size.width,size.height);
  assert.ok(!intersect(bubble,tall));
  assert.ok(!intersect(bubble,mobileNav));
});
