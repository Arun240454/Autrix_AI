export interface NavItem { code: string; label: string; icon: string; route: string }
export interface NavGroup { label: string; items: NavItem[] }

export const NAV: NavGroup[] = [
  { label: 'Overview', items: [
    { code: 'MKT-01', label: 'Command Centre', icon: 'space_dashboard', route: '/marketing/command-centre' },
    { code: 'MKT-02', label: 'AI Marketing Brain', icon: 'psychology', route: '/marketing/ai-brain' },
    { code: 'MKT-12', label: 'Marketing Analytics', icon: 'insights', route: '/marketing/analytics' },
  ] },
  { label: 'Engage', items: [
    { code: 'MKT-03', label: 'AI Content Studio', icon: 'edit_note', route: '/marketing/content' },
    { code: 'MKT-04', label: 'Social Media', icon: 'share', route: '/marketing/social' },
    { code: 'MKT-06', label: 'Campaigns', icon: 'campaign', route: '/marketing/campaigns' },
  ] },
  { label: 'Grow', items: [
    { code: 'MKT-05', label: 'Lead CRM', icon: 'view_kanban', route: '/marketing/leads' },
    { code: 'MKT-07', label: 'Website & SEO', icon: 'travel_explore', route: '/marketing/seo' },
    { code: 'MKT-08', label: 'Partner Marketing', icon: 'handshake', route: '/marketing/partners' },
    { code: 'MKT-10', label: 'Competitor Intel', icon: 'radar', route: '/marketing/competitors' },
  ] },
  { label: 'Automate', items: [
    { code: 'MKT-09', label: 'WhatsApp & Email', icon: 'forum', route: '/marketing/automation' },
    { code: 'MKT-13', label: 'Workflow Builder', icon: 'account_tree', route: '/marketing/workflows' },
  ] },
];

export const OTHER_MODULES = ['Sales', 'Finance', 'Inventory & Procurement', 'HR', 'Projects'];
export const ALL_NAV_ITEMS = [...NAV.flatMap((g) => g.items), { code: 'GLB', label: 'Approval inbox', icon: 'fact_check', route: '/approvals' }];
