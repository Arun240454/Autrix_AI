// Loads the committed seed JSON for unit tests (no HTTP).
import analytics from '../../../assets/seed/analytics.json';
import approvals from '../../../assets/seed/approvals.json';
import automation from '../../../assets/seed/automations.json';
import campaigns from '../../../assets/seed/campaigns.json';
import comments from '../../../assets/seed/comments.json';
import competitors from '../../../assets/seed/competitors.json';
import content from '../../../assets/seed/content.json';
import leads from '../../../assets/seed/leads.json';
import meta from '../../../assets/seed/meta.json';
import notifications from '../../../assets/seed/notifications.json';
import partners from '../../../assets/seed/partners.json';
import seo from '../../../assets/seed/seo.json';
import users from '../../../assets/seed/users.json';
import { SeedBundle } from '../models';

export function testSeed(): SeedBundle {
  return structuredClone({
    meta, users, campaigns, leads, content, comments, approvals, seo, partners, automation, competitors, analytics, notifications,
  }) as unknown as SeedBundle;
}

/** The anchor date the seed was generated for, so tests run without date shifting. */
export const SEED_TODAY = (meta as { anchorDate: string }).anchorDate;
