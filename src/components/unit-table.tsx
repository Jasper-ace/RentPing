'use client';

import Link from 'next/link';
import {useState} from 'react';
import {ChevronDown} from 'lucide-react';
import {peso} from '@/lib/format';
import {knownAmenities} from '@/lib/amenities';
import {AmenityList} from '@/components/amenities';
import {DeleteUnitButton} from '@/components/rental-actions';

export type UnitRow={id:string;property_id:string;name:string;monthly_rent_centavos:number;capacity:number;status:string;amenities:unknown};
export type RentalAssignment={unit_id:string;status:string;ends_on:string|null;leave_status:string};
function RentalUnitRow({unit,properties,assignments,today}:{unit:UnitRow;properties?:{id:string;name:string}[];assignments:RentalAssignment[];today:string}){
  const [expanded,setExpanded]=useState(false);
  const active=assignments.filter(a=>a.unit_id===unit.id&&a.status==='active'&&(!a.ends_on||a.ends_on>=today));
  const blocked=active.length>0||assignments.some(a=>a.unit_id===unit.id&&a.leave_status==='pending');
  const count=knownAmenities(unit.amenities).length,open=count>0&&expanded;
  const inclusionsId='unit-inclusions-'+unit.id;
  return <>
    <tr className={open?'unit-table-row unit-table-row-expanded':'unit-table-row'}>
      <td><div className="unit-table-name"><strong>{unit.name}</strong>{count>0?<button type="button" className="unit-inclusion-trigger" aria-expanded={open} aria-controls={inclusionsId} onClick={()=>setExpanded(value=>!value)}>{count} inclusion{count!==1?'s':''}<ChevronDown size={13} aria-hidden="true"/></button>:<small className="unit-inclusion-empty">No inclusions listed</small>}</div></td>
      {properties&&<td><Link className="inline-link" href={'/dashboard/properties/'+unit.property_id}>{properties.find(p=>p.id===unit.property_id)?.name??'Property'}</Link></td>}
      <td className="numeric">{peso(Number(unit.monthly_rent_centavos))}</td><td><strong>{active.length}/{unit.capacity}</strong><small className="table-subtext">people assigned</small></td>
      <td><span className={'badge '+(unit.status==='available'?'green':'blue')}>{unit.status}</span></td>
      <td><DeleteUnitButton id={unit.id} name={unit.name} blocked={blocked}/></td>
    </tr>
    {count>0&&<tr id={inclusionsId} className="unit-inclusions-row" hidden={!open}><td colSpan={properties?6:5}><section className="unit-inclusions-panel" aria-label={'Inclusions for '+unit.name}><h4>What this place offers</h4><AmenityList items={unit.amenities}/></section></td></tr>}
  </>;
}
export function UnitTable({units,properties,assignments,today}:{units:UnitRow[];properties?:{id:string;name:string}[];assignments:RentalAssignment[];today:string}){
  return <div className="table-scroll"><table className="rental-unit-table"><thead><tr><th>Unit</th>{properties&&<th>Property</th>}<th>Monthly rent</th><th>Occupancy</th><th>Status</th><th>Actions</th></tr></thead><tbody>
    {units.map(unit=><RentalUnitRow key={unit.id} unit={unit} properties={properties} assignments={assignments} today={today}/>)}
  </tbody></table></div>;
}
