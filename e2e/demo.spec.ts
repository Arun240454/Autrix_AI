import { expect, Page, test } from '@playwright/test';

// Walks the DEMO_SCRIPT.md happy path. Each step asserts the visible outcome a client would see.
test('demo script happy path', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  const external: string[] = [];
  page.on('request', (r) => { if (!/^(http:\/\/localhost:4310|data:|blob:)/.test(r.url())) external.push(r.url()); });

  await test.step('1. Sign in with SSO + MFA', async () => {
    await page.goto('/login');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.getByTestId('sign-in').click();
    await page.getByTestId('mfa-code').fill('123456');
    await page.getByTestId('verify').click();
    await expect(page).toHaveURL(/command-centre/);
    await expect(page.getByRole('heading', { name: 'Marketing Command Centre' })).toBeVisible();
  });

  await test.step('2. Command Centre shows KPIs and the AI readout', async () => {
    await expect(page.locator('[data-tour="kpis"]')).toContainText('Leads');
    await expect(page.locator('[data-tour="ai-readout"]')).toContainText(/LinkedIn|Meta|Google/);
  });

  await test.step('3. AI Marketing Brain answers a suggested question', async () => {
    await nav(page, 'AI Marketing Brain');
    await page.getByTestId('prompt-cheapest').click();
    await expect(page.locator('.source-chip').first()).toBeVisible({ timeout: 15_000 });
  });

  await test.step('4. Approve pending content from the approval inbox', async () => {
    await page.goto('/approvals');
    await page.getByTestId('approve-AP-1042').click();
    await page.getByRole('dialog').getByRole('button', { name: /Approve/ }).click();
    await expect(page.getByTestId('approval-AP-1042')).toHaveCount(0);
  });

  await test.step('5. Hand a qualified lead to Sales', async () => {
    await nav(page, 'Lead CRM');
    const card = page.locator('[data-testid="col-qualified"] .kanban__card').first();
    await card.click();
    await page.getByTestId('handoff').click();
    await page.getByRole('dialog').last().getByRole('button', { name: /Hand off/ }).click();
    await expect(page.locator('.mat-mdc-snack-bar-label').last()).toContainText(/Sales/);
    await page.keyboard.press('Escape');
  });

  await test.step('6. Competitor gap becomes a campaign that needs approval (> ₹2L)', async () => {
    await nav(page, 'Competitor Intel');
    await page.getByTestId('opp-O1').click();
    const wizard = page.getByRole('dialog');
    await expect(wizard.getByTestId('wiz-name')).not.toHaveValue('');
    for (let i = 0; i < 4; i++) {
      if (i === 2) await wizard.getByTestId('wiz-budget').fill('300000');
      await wizard.locator('.mat-horizontal-stepper-content:not(.mat-horizontal-stepper-content-inactive), .mat-vertical-content-container')
        .getByRole('button', { name: /^(Next|Review)$/ }).first().click();
    }
    await wizard.getByTestId('wiz-submit').click();
    await expect(page).toHaveURL(/campaigns\//);
    await expect(page.getByText(/Waiting for budget approval/).first()).toBeVisible();
  });

  await test.step('7. Describe a workflow, activate it and see it in Automation', async () => {
    await nav(page, 'Workflow Builder');
    await page.getByTestId('wf-prompt-proposal').click();
    await expect(page.locator('.wnode')).toHaveCount(7, { timeout: 10_000 });
    await expect(page.locator('.ai-note')).toContainText('Built 7 steps');
    await page.getByTestId('wf-activate').click();
    await nav(page, 'WhatsApp & Email');
    await expect(page.locator('tbody tr').first()).toContainText('Proposal chaser');
  });

  await test.step('8. Executive role cannot approve', async () => {
    await page.getByTestId('role-switcher').click();
    await page.getByTestId('role-executive').click();
    await page.goto('/approvals');
    await expect(page.locator('[data-testid^="approve-"]')).toHaveCount(0);
  });

  expect(errors, errors.join('\n')).toEqual([]);
  expect(external, 'no network calls outside the app origin').toEqual([]);
});

async function nav(page: Page, label: string) {
  await page.locator('nav').getByRole('link', { name: label }).click();
  await page.waitForLoadState('networkidle');
}
