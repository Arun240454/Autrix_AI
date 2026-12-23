import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';


export const routes: Routes = [
  { path: 'login', title: 'Sign in · Autrix AI', loadComponent: () => import('./layout/login/login').then((c) => c.Login) },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell/shell').then((c) => c.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'marketing/command-centre' },
      { path: 'approvals', title: 'Approval inbox · Autrix AI', loadComponent: () => import('./layout/approvals/approvals').then((c) => c.Approvals) },
      {
        path: 'marketing',
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'command-centre' },
          { path: 'command-centre', title: 'Marketing Command Centre · Autrix AI', loadComponent: () => import('./features/marketing/command-centre/command-centre').then((c) => c.CommandCentre) },
          { path: 'ai-brain', title: 'AI Marketing Brain · Autrix AI', loadComponent: () => import('./features/marketing/ai-brain/ai-brain').then((c) => c.AiBrain) },
          { path: 'content', title: 'AI Content Studio · Autrix AI', loadComponent: () => import('./features/marketing/content-studio/content-studio').then((c) => c.ContentStudio) },
          { path: 'social', title: 'Social Media · Autrix AI', loadComponent: () => import('./features/marketing/social/social').then((c) => c.Social) },
          { path: 'leads', title: 'Lead CRM · Autrix AI', loadComponent: () => import('./features/marketing/leads/leads').then((c) => c.Leads) },
          { path: 'campaigns', title: 'Campaigns · Autrix AI', loadComponent: () => import('./features/marketing/campaigns/campaigns').then((c) => c.Campaigns) },
          { path: 'campaigns/:id', title: 'Campaign detail · Autrix AI', loadComponent: () => import('./features/marketing/campaigns/campaign-detail').then((c) => c.CampaignDetail) },
          { path: 'seo', title: 'Website & SEO · Autrix AI', loadComponent: () => import('./features/marketing/seo/seo').then((c) => c.Seo) },
          { path: 'partners', title: 'Partner Marketing · Autrix AI', loadComponent: () => import('./features/marketing/partners/partners').then((c) => c.Partners) },
          { path: 'automation', title: 'WhatsApp & Email Automation · Autrix AI', loadComponent: () => import('./features/marketing/automation/automation').then((c) => c.Automation) },
          { path: 'competitors', title: 'Competitor Intelligence · Autrix AI', loadComponent: () => import('./features/marketing/competitors/competitors').then((c) => c.Competitors) },
          { path: 'analytics', title: 'Marketing Analytics · Autrix AI', loadComponent: () => import('./features/marketing/analytics/analytics').then((c) => c.Analytics) },
          { path: 'workflows', title: 'AI Workflow Builder · Autrix AI', loadComponent: () => import('./features/marketing/workflow-builder/workflow-builder').then((c) => c.WorkflowBuilder) },
        ],
      },
      { path: '**', redirectTo: 'marketing/command-centre' },
    ],
  },
];
