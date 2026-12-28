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

test('automatic renewal, partner discovery and live booking notification and two-way video', async ({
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
    await page.getByRole('button', { name: 'Done' }).click();
    await page.goto('/dashboard');
    await teacher.getByRole('button', { name: /Upcoming/ }).click();
    for (const participant of [page, teacher]) {
      await participant.getByRole('link', { name: 'Join session' }).click();
      await expect(participant.getByText('Classroom connected')).toBeVisible();
      await expect(participant.getByRole('link', { name: /Open Jitsi/ })).toHaveAttribute(
        'target',
        '_blank',
      );
    }

    for (let i = 0; i < 2; i++) {
      for (const participant of [page, teacher]) {
        if (i) await participant.reload();
        await participant.getByRole('button', { name: 'Join video call' }).click();
      }
      for (const participant of [page, teacher]) {
        await expect(participant.getByText('In call', { exact: true })).toBeVisible({ timeout: 15000 });
        await expect
          .poll(() =>
            participant
              .locator('video[aria-label="Partner video"]')
              .evaluate(
                (el) =>
                  el.videoWidth > 0 &&
                  el.srcObject.getAudioTracks().some((t) => t.readyState === 'live'),
              ),
          )
          .toBe(true);
      }
    }
    await page.getByRole('button', { name: 'Mute', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Unmute' })).toBeVisible();
    await page.getByRole('button', { name: 'Turn camera off' }).click();
    await expect(page.getByRole('button', { name: 'Turn camera on' })).toBeVisible();
    await page.getByRole('button', { name: 'Hang up' }).click();
    await expect(teacher.getByText(/Your partner left/)).toBeVisible();
    await page.getByRole('button', { name: 'Audio only' }).click();
    await expect(teacher.getByText('In call', { exact: true })).toBeVisible();
    await teacher.getByRole('button', { name: 'Hang up' }).click();
    await expect(page.getByText(/Your partner left/)).toBeVisible();
  } finally {
    await teacher.close();
  }
});
