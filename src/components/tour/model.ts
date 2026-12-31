export type TourRole = 'owner' | 'tenant' | 'demo';
export type TourStep = {
  id: string;
  route: string;
  target: string;
  message: string;
  navigate?: boolean;
  click?: boolean;
};

export const welcomeMessages = (name: string) => [
  `Hey, ${name.trim().split(/\s+/)[0]?.split('@')[0] || 'there'}! 👋`,
  'Welcome to RentPing.',
  "I'm here to show you around.",
  'Would you like a quick tour?',
];

export function tourSteps(role: TourRole): TourStep[] {
  if (role === 'demo') return [
    { id: 'overview', route: '/demo', target: 'overview-metrics', message: 'This is your overview. See billed rent, collections, balances and occupancy at a glance.' },
    { id: 'revenue', route: '/demo', target: 'demo-revenue', message: 'Compare billed and collected rent over time. These figures are sample data.' },
    { id: 'collection', route: '/demo', target: 'collection-heading', message: 'See the share of rent collected during the current billing period.' },
    { id: 'theme', route: '/demo', target: 'theme', click: true, message: 'Use this button to switch between light and dark mode whenever you like.' },
    { id: 'sidebar', route: '/demo', target: 'sidebar-toggle', click: true, message: 'Toggle the navigation here to make more room for your dashboard.' },
  ];
  if (role === 'tenant') return [
    { id: 'overview', route: '/tenant', navigate: true, target: 'tenant-overview-metrics', message: 'See your monthly rent, outstanding invoices, connected rentals and next rent due date here.' },
    { id: 'rental', route: '/tenant', target: 'tenant-rental-panel', message: 'Your landlord connects you to a specific rental unit. Review your rental agreement and due day here.' },
    { id: 'invoices', route: '/tenant/payments', navigate: true, target: 'tenant-invoices', message: 'Check invoices, due dates and recorded payment history whenever your landlord issues them.' },
    { id: 'account', route: '/tenant/settings', navigate: true, target: 'tenant-settings', message: 'Manage your sign-in and review your connected accounts here.' },
    { id: 'theme', route: '/tenant/settings', target: 'theme', click: true, message: 'Switch between light and dark mode to make the portal comfortable to use.' },
  ];
  return [
    { id: 'overview', route: '/dashboard', navigate: true, target: 'overview-metrics', message: 'Your overview tracks billed rent, collections, outstanding balances and occupancy in one place.' },
    { id: 'properties', route: '/dashboard/properties', navigate: true, target: 'property-form-heading', message: 'Add and manage your rental properties here. Enter the property name, type and address whenever you are ready.' },
    { id: 'units', route: '/dashboard/units', navigate: true, target: 'unit-form-heading', message: 'Rental units belong to a property. Set the room or apartment name, occupancy limit and monthly rent here.' },
    { id: 'tenants', route: '/dashboard/tenants', navigate: true, target: 'invite-tenant-panel', message: 'Invite a tenant by email and assign their rental unit. They accept a secure link to open their own tenant portal.' },
    { id: 'settings', route: '/dashboard/settings', navigate: true, target: 'settings-heading', message: 'Review your business details, payment instructions, subscription plan and available property and unit limits.' },
    { id: 'theme', route: '/dashboard/settings', target: 'theme', click: true, message: 'Prefer a different look? This button switches between light and dark mode.' },
    { id: 'sidebar', route: '/dashboard/settings', target: 'sidebar-toggle', click: true, message: 'Open or collapse the navigation to make more room. You can replay this guide anytime using the help button.' },
  ];
}

export type Point = { x: number; y: number };
export type Rect = { left: number; top: number; right: number; bottom: number; width: number; height: number };
export type Size = { width: number; height: number };
export type Side = 'below' | 'above' | 'right' | 'left';
export type Position = { x: number; y: number; side: Side };
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));
export function rectAt(x: number, y: number, width: number, height: number): Rect {
  return { left: x, top: y, right: x + width, bottom: y + height, width, height };
}
function overlap(a: Rect, b: Rect) {
  return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
    Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
}
export function chooseBubblePosition(
  cursor: Point, bubble: Size, viewport: Size, target: Rect | null,
  navigation: Rect | null, previous?: Side,
): Position {
  const padding = 12, gap = 20;
  const w = Math.min(bubble.width, viewport.width - padding * 2);
  const h = Math.min(bubble.height, viewport.height - padding * 2);
  const right = viewport.width - padding - w;
  const bottom = viewport.height - padding - h;
  const anchor = target ?? rectAt(cursor.x, cursor.y, 1, 1);
  const candidates: Position[] = [
    { side: 'below', x: cursor.x - w / 3, y: Math.max(anchor.bottom + gap, cursor.y + gap) },
    { side: 'above', x: cursor.x - w / 3, y: Math.min(anchor.top - h - gap, cursor.y - h - gap) },
    { side: 'right', x: Math.max(anchor.right + gap, cursor.x + gap), y: cursor.y - h / 3 },
    { side: 'left', x: Math.min(anchor.left - w - gap, cursor.x - w - gap), y: cursor.y - h / 3 },
  ];
  let best: Position = { x: padding, y: padding, side: 'below' };
  let bestScore = Infinity;
  for (const candidate of candidates) {
    const baseX = clamp(candidate.x, padding, right), baseY = clamp(candidate.y, padding, bottom);
    // If a control bar occupies the preferred space, test both sides of it.
    const shifts = [{ x: baseX, y: baseY }];
    for (const obstacle of [navigation, target]) if (obstacle) {
      shifts.push(
        { x: baseX, y: clamp(obstacle.top - h - gap, padding, bottom) },
        { x: baseX, y: clamp(obstacle.bottom + gap, padding, bottom) },
        { x: clamp(obstacle.left - w - gap, padding, right), y: baseY },
        { x: clamp(obstacle.right + gap, padding, right), y: baseY },
      );
    }
    for (const point of shifts) {
      const box = rectAt(point.x, point.y, w, h);
      const collisions = (navigation ? overlap(box, navigation) * 150 : 0) +
        (target ? overlap(box, target) * 100 : 0);
      const distance = Math.abs(point.x - candidate.x) + Math.abs(point.y - candidate.y);
      // Favor a bubble near the guide's actual cursor, not just the
      // panel edge: a tall highlighted form should not separate the
      // explanation from the pointer if there is clear room beside it.
      const cursorDistance = Math.hypot(
        Math.max(box.left - cursor.x, cursor.x - box.right, 0),
        Math.max(box.top - cursor.y, cursor.y - box.bottom, 0),
      );
      const score = collisions + distance + cursorDistance * 1.4 + (previous === candidate.side ? 0 : 28);
      if (score < bestScore) {
        bestScore = score;
        best = { ...point, side: candidate.side };
      }
    }
  }
  return best;
}

export function splitGraphemes(message: string): string[] {
  return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(message), ({ segment }) => segment);
}

export function typingDelay(previous: string, random = Math.random): number {
  const range = (min: number, max: number) => min + random() * (max - min);
  if (/[.!?]/.test(previous)) return range(200, 300);
  if (/[,;:]/.test(previous)) return range(100, 150);
  if (previous === '\n') return range(130, 200);
  return range(20, 40);
}
