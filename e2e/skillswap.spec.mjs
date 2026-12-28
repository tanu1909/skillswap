import { test, expect } from '@playwright/test';

async function register(page, name) {
  await page.goto('/register');
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Email address').fill(name + '@example.org');
  await page.locator('input[name=password]').fill('test-account-password');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/dashboard$/);
}

test('stale session returns to sign-in once', async ({ page }) => {
  await page.goto('/login');
  await page.evaluate(() =>
    localStorage.setItem('userInfo', JSON.stringify({ _id: 'old', token: 'expired', name: 'Old' })),
  );
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/login$/);
  await expect(page.getByText(/session expired/)).toBeVisible();
});

test('automatic renewal, partner discovery and live booking notification', async ({
  page,
  browser,
  baseURL,
}) => {
  const teacher = await browser.newPage({ baseURL });
  try {
    await register(teacher, 'Teacher');
    await teacher.getByRole('link', { name: 'Settings' }).click();
    await teacher.getByLabel('Skill you can teach').fill('React');
    await teacher.getByRole('button', { name: 'Add skill' }).first().click();
    await teacher.getByRole('button', { name: 'Save changes' }).click();
    await expect(teacher.getByText('Profile saved.')).toBeVisible();
    await register(page, 'Learner');
    await page.evaluate(() => {
      const user = JSON.parse(localStorage.getItem('userInfo'));
      localStorage.setItem('userInfo', JSON.stringify({ ...user, token: 'expired' }));
    });
    const refreshed = page.waitForResponse(
      (r) => r.url().endsWith('/auth/refresh') && r.request().method() === 'POST',
    );
    await page.reload();
    expect((await refreshed).status()).toBe(200);
    await expect(page.getByText('No upcoming sessions.', { exact: false })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 810 });
    await page.getByRole('link', { name: 'Find a partner' }).click();
    await page.getByLabel('Skill or partner name').fill('React');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.getByRole('button', { name: 'Request session' }).click();
    await page.locator('input[type=date]').fill('2031-01-02');
    await page.getByLabel('Time slot', { exact: false }).selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Send request' }).click();
    await expect(page.getByText(/Request sent/)).toBeVisible();
    await teacher.getByRole('button', { name: 'Notifications, 1 unread' }).click();
    await teacher.getByRole('link', { name: /Requested a session/ }).click();
    await teacher.getByRole('button', { name: 'Accept', exact: true }).click();
    await expect(teacher.getByText(/Session confirmed/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Notifications, 1 unread' })).toBeAttached();
  } finally {
    await teacher.close();
  }
});
