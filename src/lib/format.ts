export const peso = (centavos: number | bigint) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 2 }).format(Number(centavos) / 100);
export function parseCentavos(value: string): number {
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(value)) throw new Error('Enter a valid peso amount with up to two decimal places.');
  const [whole, fraction=''] = value.split('.');
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2,'0'));
  if (!Number.isSafeInteger(amount)) throw new Error('Amount is too large.');
  return amount;
}
export const ratio = (part: number, total: number) => total > 0 ? Math.round(part * 100 / total) : 0;
export const remaining = (total: number, paid: number) => Math.max(0, total - paid);
export const propertyKinds = [ ['apartment','Apartment'], ['boarding_house','Boarding house'], ['dormitory','Dormitory'], ['condominium','Condominium'], ['house','Residential house'], ['bedspace','Bedspace'] ] as const;
export const propertyLabel = (kind: string) => propertyKinds.find(([key])=>key===kind)?.[1] ?? kind;
export const manilaDate = (date: Date = new Date()) => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
