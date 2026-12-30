import { describe,it,expect } from 'vitest';
import { parseCentavos,remaining,ratio } from '../src/lib/format';
import { safeNext } from '../src/lib/config';
describe('financial primitives',()=>{
  it('converts peso inputs to whole centavos',()=>expect(parseCentavos('4500.50')).toBe(450050));
  it('rejects fractional centavos',()=>expect(()=>parseCentavos('3.001')).toThrow());
  it('calculates balance and collection rate',()=>{expect(remaining(450000,150000)).toBe(300000);expect(ratio(4000,5000)).toBe(80);});
});
describe('auth callback',()=>{it('rejects redirects outside explicitly permitted pages',()=>{expect(safeNext('/reset-password')).toBe('/reset-password');expect(safeNext('/\t/example.com')).toBe('/dashboard');expect(safeNext('//example.com')).toBe('/dashboard');});});
