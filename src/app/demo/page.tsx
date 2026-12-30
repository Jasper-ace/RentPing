import { DemoDashboard } from '@/components/dashboard-view';
import { Shell } from '@/components/shell';
export const metadata={title:'Product demo'};
export default function Page(){return <Shell organization="Sunrise Rentals" user="Alex" demo><DemoDashboard/></Shell>;}
