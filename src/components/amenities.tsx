import { Wifi, AirVent, Fan, BedDouble, Archive, BookOpen, ShowerHead, Droplets, Flame, Utensils, CookingPot, Refrigerator, Microwave, Armchair, Sofa, Tv, WashingMachine, Shirt, Fence, Car, ArrowUpDown, Cctv, ShieldCheck, LockKeyhole, Zap, Waves, Dumbbell, Trees, PawPrint } from 'lucide-react';
import { amenities, knownAmenities, type Amenity } from '@/lib/amenities';

const icons = {
  wifi: Wifi, air_conditioning: AirVent, fan: Fan, bed: BedDouble, wardrobe: Archive, desk: BookOpen,
  private_bathroom: ShowerHead, shared_bathroom: ShowerHead, water_heater: Flame, kitchen: Utensils, shared_kitchen: Utensils,
  stove: CookingPot, refrigerator: Refrigerator, microwave: Microwave, dining_area: Armchair, sofa: Sofa, tv: Tv,
  washing_machine: WashingMachine, laundry_area: Shirt, balcony: Fence, parking: Car, elevator: ArrowUpDown,
  security_cameras: Cctv, security_guard: ShieldCheck, individual_locker: LockKeyhole, water_included: Droplets,
  electricity_included: Zap, pool: Waves, gym: Dumbbell, garden: Trees, pet_friendly: PawPrint,
};
export function AmenityIcon({id}:{id:Amenity}) {
  const Icon=icons[id];
  return <Icon size={18} strokeWidth={1.7} aria-hidden="true"/>;
}
export function AmenityList({items}:{items:unknown}) {
  const selected=knownAmenities(items);
  if(!selected.length)return <p className="form-note">No inclusions listed.</p>;
  return <ul className="amenity-list">{selected.map(id=><li key={id}><AmenityIcon id={id}/><span>{amenities[id]}</span></li>)}</ul>;
}
export function AmenitySelector({options}:{options:Amenity[]}) {
  return <fieldset className="amenity-fieldset"><legend>What this place offers</legend><p className="form-note">Select the amenities and services included with this rental.</p><div className="amenity-choices">{options.map(id=><label className="amenity-choice" key={id}><input type="checkbox" name="amenities" value={id}/><AmenityIcon id={id}/><span>{amenities[id]}</span></label>)}</div></fieldset>;
}
