import { BarChart3, Activity, CalendarDays, Contact2, Database, HeartHandshake, History, LayoutDashboard, MessageSquarePlus, Settings } from 'lucide-react';
import type { Role } from '@/lib/api';

/** One list for the top bar, the phone menu and the sidebar, so they can not disagree. */
export const VISITOR = [
  { label: 'Inventory', path: '/inventory' }, { label: 'Compatibility', path: '/compatibility' },
  { label: 'Leaderboard', path: '/leaderboard' }, { label: 'Rare Blood', path: '/rare-blood' },
];
export const MEMBER = [
  { label: 'Dashboard', path: '/dashboard' }, { label: 'Inventory', path: '/inventory' }, { label: 'Requests', path: '/emergency' },
  { label: 'Map', path: '/map' }, { label: 'Compatibility', path: '/compatibility' },
];
export const SIDEBAR = {
  donor: [
    { icon: LayoutDashboard, label: 'Dashboard', path: '/dashboard/donor' },
    { icon: HeartHandshake, label: 'Donate Now', path: '/dashboard/donor/donate' },
    { icon: CalendarDays, label: 'Schedule', path: '/dashboard/donor/schedule' },
    { icon: Contact2, label: 'My Donor Card', path: '/donor-card' },
    { icon: History, label: 'My History', path: '/dashboard/donor/history' },
    { icon: Activity, label: 'Impact Tracker', path: '/dashboard/donor/impact' },
    { icon: Settings, label: 'Settings', path: '/dashboard/settings' },
  ],
  hospital: [
    { icon: LayoutDashboard, label: 'Dashboard', path: '/dashboard/hospital' },
    { icon: MessageSquarePlus, label: 'Submit Request', path: '/dashboard/hospital/submit-request' },
    { icon: Database, label: 'Blood Inventory', path: '/inventory' },
    { icon: History, label: 'Open Requests', path: '/emergency' },
    { icon: Settings, label: 'Settings', path: '/dashboard/settings' },
  ],
  admin: [
    { icon: LayoutDashboard, label: 'Overview', path: '/dashboard/admin' },
    { icon: Activity, label: 'Shortage Alerts', path: '/dashboard/admin/alerts' },
    { icon: BarChart3, label: 'Demand Forecast', path: '/analytics' },
    { icon: Database, label: 'Inventory', path: '/inventory' },
    { icon: History, label: 'Requests', path: '/emergency' },
    { icon: MessageSquarePlus, label: 'Embed Widget', path: '/widget' },
    { icon: Settings, label: 'Settings', path: '/dashboard/settings' },
  ],
} satisfies Record<Role, unknown>;

export const initials = (name: string) => name.replace(/\(.*?\)/g, '').trim().split(/\s+/).map((w) => w[0]).join('').toUpperCase().slice(0, 2);
export const here = (path: string | null) => (path ?? '').replace(/(.)\/$/, '$1');
