import { Activity, BarChart3, CalendarDays, Contact2, Database, Droplets, Gem, GitCompareArrows, HeartHandshake, History, LayoutDashboard, List, Map, MessageCircleQuestion, MessageSquarePlus, Settings, Trophy, type LucideIcon } from 'lucide-react';
import type { Role } from '@/lib/api';

export const MAIN = [
  { label: 'Inventory', path: '/inventory' }, { label: 'Requests', path: '/emergency' },
  { label: 'Map', path: '/map' }, { label: 'Compatibility', path: '/compatibility' },
];
export const MORE = [
  { label: 'Leaderboard', path: '/leaderboard', note: 'Donors under made-up names' },
  { label: 'Rare blood', path: '/rare-blood', note: 'Bombay, Rh-null and the scarce groups' },
  { label: 'Guide', path: '/chatbot', note: 'Ask about stock, matching and donating' },
];

export interface SideLink { icon: LucideIcon; label: string; path: string; short?: string; move?: 'turn' | 'back' | 'lift' }
export const SIDEBAR: Record<Role, { title: string; links: SideLink[] }[]> = {
  donor: [
    { title: 'Give', links: [
      { icon: LayoutDashboard, label: 'Dashboard', path: '/dashboard/donor' },
      { icon: HeartHandshake, label: 'Donate now', path: '/dashboard/donor/donate', short: 'Donate' },
      { icon: CalendarDays, label: 'Schedule', path: '/dashboard/donor/schedule' },
    ] },
    { title: 'Account', links: [
      { icon: Contact2, label: 'My donor card', path: '/donor-card', short: 'Card' },
      { icon: History, label: 'My history', path: '/dashboard/donor/history', short: 'History', move: 'back' },
      { icon: Activity, label: 'Impact tracker', path: '/dashboard/donor/impact' },
      { icon: Settings, label: 'Settings', path: '/dashboard/settings', move: 'turn' },
    ] },
  ],
  hospital: [
    { title: 'Ask', links: [
      { icon: LayoutDashboard, label: 'Dashboard', path: '/dashboard/hospital' },
      { icon: MessageSquarePlus, label: 'Submit request', path: '/dashboard/hospital/submit-request', short: 'Request' },
    ] },
    { title: 'Look up', links: [
      { icon: Database, label: 'Blood inventory', path: '/inventory', short: 'Stock' },
      { icon: List, label: 'Open requests', path: '/emergency', short: 'Requests' },
      { icon: Settings, label: 'Settings', path: '/dashboard/settings', move: 'turn' },
    ] },
  ],
  admin: [
    { title: 'Work', links: [
      { icon: LayoutDashboard, label: 'Overview', path: '/dashboard/admin' },
      { icon: Activity, label: 'Shortage alerts', path: '/dashboard/admin/alerts', short: 'Alerts' },
      { icon: BarChart3, label: 'Demand forecast', path: '/analytics', short: 'Forecast' },
    ] },
    { title: 'Site', links: [
      { icon: Database, label: 'Inventory', path: '/inventory', short: 'Stock' },
      { icon: List, label: 'Requests', path: '/emergency' },
      { icon: MessageSquarePlus, label: 'Embed widget', path: '/widget' },
      { icon: Settings, label: 'Settings', path: '/dashboard/settings', move: 'turn' },
    ] },
  ],
};

const EXPLORE: SideLink[] = [
  { icon: Droplets, label: 'Inventory', path: '/inventory', short: 'Stock' }, { icon: List, label: 'Requests', path: '/emergency' }, { icon: Map, label: 'Map', path: '/map' }, { icon: GitCompareArrows, label: 'Compatibility', path: '/compatibility' },
  { icon: Trophy, label: 'Leaderboard', path: '/leaderboard' }, { icon: Gem, label: 'Rare blood', path: '/rare-blood' }, { icon: MessageCircleQuestion, label: 'Guide', path: '/chatbot' },
];
export const places = (role: Role) => { const own = SIDEBAR[role], has = new Set(own.flatMap((g) => g.links.map((l) => l.path))); return [...own, { title: 'Explore', links: EXPLORE.filter((l) => !has.has(l.path)) }]; };

export const initials = (name: string) => name.replace(/\(.*?\)/g, '').trim().split(/\s+/).map((w) => w[0]).join('').toUpperCase().slice(0, 2);
export const here = (path: string | null) => (path ?? '').replace(/(.)\/$/, '$1');
