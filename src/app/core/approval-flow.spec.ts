import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MockApiService } from './mock-api.service';
import { SessionService } from './session.service';
import { SEED_TODAY, testSeed } from './testing/seed';

describe('Approval flow', () => {
  let api: MockApiService;
  let session: SessionService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient()] });
    api = TestBed.inject(MockApiService);
    session = TestBed.inject(SessionService);
    api.init(testSeed(), SEED_TODAY);
  });

  function executiveSubmitsPost() {
    session.setRole('executive');
    const item = api.createContent({ title: 'IE3 motor savings post', body: 'Cut power bills by 8%.', platform: 'linkedin' });
    const approval = api.submitForApproval(item.id);
    return { item, approval };
  }

  it('an executive can submit content but cannot approve it', () => {
    const { item, approval } = executiveSubmitsPost();
    expect(approval.status).toBe('pending');
    expect(approval.requester).toBe('u-exec');
    expect(api.state().content.find((c) => c.id === item.id)!.status).toBe('review');
    expect(api.state().notifications[0]).toMatchObject({ type: 'approval', roles: ['founder', 'head'] });
    expect(() => api.decide(approval.id, 'approved', '')).toThrow();
    expect(api.state().approvals.find((a) => a.id === approval.id)!.status).toBe('pending');
  });

  it('approving updates the source content and notifies the requester', () => {
    const { item, approval } = executiveSubmitsPost();
    session.setRole('head');
    api.decide(approval.id, 'approved', 'Looks good');
    const s = api.state();
    expect(s.approvals.find((a) => a.id === approval.id)).toMatchObject({ status: 'approved', decidedBy: 'u-head', comment: 'Looks good' });
    expect(s.content.find((c) => c.id === item.id)!.status).toBe('approved');
    expect(s.notifications[0]).toMatchObject({ type: 'decision' });
    expect(s.notifications[0].roles).toContain('executive');
  });

  it('rejecting sends the content back to draft with the comment', () => {
    const { item, approval } = executiveSubmitsPost();
    session.setRole('founder');
    api.decide(approval.id, 'rejected', 'Add the energy-saving figure');
    const c = api.state().content.find((x) => x.id === item.id)!;
    expect(c.status).toBe('draft');
    expect(c.rejectionNote).toBe('Add the energy-saving figure');
  });

  it('approving the seeded budget request releases the campaign', () => {
    session.setRole('founder');
    const pending = api.state().approvals.find((a) => a.type === 'campaign-budget' && a.status === 'pending')!;
    expect(pending.refId).toBe('c10');
    api.decide(pending.id, 'approved', '');
    expect(api.state().campaigns.find((c) => c.id === 'c10')!.approval).toBe('approved');
    expect(api.state().approvals.filter((a) => a.status === 'pending').length).toBe(2);
  });
});
