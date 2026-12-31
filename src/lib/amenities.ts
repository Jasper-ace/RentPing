import type { propertyKinds } from './format';
export type PropertyKind = typeof propertyKinds[number][0];

export const amenities = {
  wifi: 'Wi-Fi', air_conditioning: 'Air conditioning', fan: 'Electric fan',
  bed: 'Bed / mattress', wardrobe: 'Wardrobe / storage', desk: 'Study desk',
  private_bathroom: 'Private bathroom', shared_bathroom: 'Shared bathroom', water_heater: 'Water heater',
  kitchen: 'Kitchen', shared_kitchen: 'Shared kitchen', stove: 'Stove', refrigerator: 'Refrigerator',
  microwave: 'Microwave', dining_area: 'Dining area', sofa: 'Sofa', tv: 'TV',
  washing_machine: 'Washing machine', laundry_area: 'Laundry area', balcony: 'Balcony / patio',
  parking: 'Parking', elevator: 'Elevator', security_cameras: 'Exterior security cameras',
  security_guard: 'Security guard', individual_locker: 'Individual locker',
  water_included: 'Water included', electricity_included: 'Electricity included',
  pool: 'Swimming pool', gym: 'Gym', garden: 'Garden / yard', pet_friendly: 'Pets allowed',
} as const;
export type Amenity = keyof typeof amenities;

const essentials: Amenity[] = ['wifi','air_conditioning','fan','bed','wardrobe','private_bathroom','water_heater'];
const home: Amenity[] = [...essentials,'kitchen','stove','refrigerator','microwave','dining_area','sofa','tv','washing_machine','laundry_area','balcony','parking','security_cameras','water_included','electricity_included','pet_friendly'];
const shared: Amenity[] = ['wifi','air_conditioning','fan','bed','wardrobe','desk','private_bathroom','shared_bathroom','water_heater','shared_kitchen','stove','refrigerator','microwave','dining_area','tv','laundry_area','washing_machine','individual_locker','security_cameras','security_guard','water_included','electricity_included'];
const byKind: Record<PropertyKind, Amenity[]> = {
  apartment: [...home,'desk','elevator','security_guard'],
  boarding_house: [...shared,'kitchen','sofa','parking','balcony'],
  dormitory: [...shared,'elevator','parking','gym'],
  condominium: [...home,'desk','elevator','security_guard','pool','gym'],
  house: [...home,'desk','garden'],
  bedspace: shared,
};
export function amenitiesFor(kind: string): Amenity[] {
  return Object.hasOwn(byKind,kind) ? byKind[kind as PropertyKind] : [];
}
export function validateAmenities(kind: string, selected: unknown[]): Amenity[] | null {
  const allowed = new Set<string>(amenitiesFor(kind));
  if (selected.length > allowed.size || selected.some(item => typeof item !== 'string' || !allowed.has(item))) return null;
  return [...new Set(selected)] as Amenity[];
}
export function knownAmenities(items: unknown): Amenity[] {
  if (!Array.isArray(items)) return [];
  return [...new Set(items.filter((item): item is Amenity => typeof item === 'string' && Object.hasOwn(amenities,item)))];
}
