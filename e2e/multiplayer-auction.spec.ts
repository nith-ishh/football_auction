import { test, expect } from '@playwright/test';

test.describe('Football Auction Arena — Complete 4-Manager Multiplayer Acceptance Tests', () => {
  test('homepage and scouting player database display real current and legend players', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Football Auction Arena/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Create Multiplayer Room/i })).toBeVisible();

    await page.getByRole('link', { name: /Player Database/i }).click();
    await expect(page.getByRole('heading', { name: /Scouting & Player Database/i })).toBeVisible();
    await page.locator('select').first().selectOption('LEGEND');
    await expect(page.getByText(/Pelé|Maradona|Zidane|Cruyff|Maldini/i).first()).toBeVisible();

    await page.getByRole('button', { name: /^Table$/i }).click();
    await expect(page.locator('table')).toBeVisible();
  });

  test('4 independent browser contexts cover fixed 5-increment bids, Club Squads drawer, upcoming players, and all multiplayer flows', async ({ browser }) => {
    test.setTimeout(90_000);

    const ctx1 = await browser.newContext();
    const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const ctx3 = await browser.newContext();
    const ctx4 = await browser.newContext();

    const p1 = await ctx1.newPage();
    const p2 = await ctx2.newPage();
    const p3 = await ctx3.newPage();
    const p4 = await ctx4.newPage();

    try {
      // 1. Manager 1 creates room with 6s timer
      await p1.goto('/create');
      await p1.getByRole('button', { name: /Next Step/i }).click();
      await p1.locator('input').nth(1).fill('Manager 1');
      await p1.locator('input[type="number"]').nth(2).fill('6');
      await p1.getByRole('button', { name: /Next Step/i }).click();
      await p1.getByRole('button', { name: /Next Step/i }).click();
      await expect(p1.getByText(/Pool Validated/i)).toBeVisible();
      await p1.getByRole('button', { name: /Next Step/i }).click();
      await p1.getByRole('button', { name: /Launch Auction Lobby/i }).click();

      await p1.waitForURL(/\/room\/[A-Z0-9]+/);
      const roomCode = p1.url().split('/room/')[1].trim();
      expect(roomCode).toMatch(/^[A-Z0-9]{6}$/);

      const inviteLink = (await p1.getByTestId('invite-url-text').textContent())?.trim() || '';
      const qrEncodedUrl = await p1.getByTestId('room-qr-wrapper').getAttribute('data-invite-url');
      expect(inviteLink).toContain(`/join?code=${roomCode}`);
      expect(qrEncodedUrl).toBe(inviteLink);

      // 2-4. Managers 2, 3, 4 join via invite link, QR code URL, and room code
      await p2.goto(inviteLink);
      await p2.getByPlaceholder('Your display name').fill('Manager 2');
      await p2.getByRole('button', { name: /MCI/i }).click();
      await p2.getByRole('button', { name: /Join Dressing Room/i }).click();
      await p2.waitForURL(new RegExp(`/room/${roomCode}`));

      await p3.goto(qrEncodedUrl!);
      await p3.getByPlaceholder('Your display name').fill('Manager 3');
      await p3.getByRole('button', { name: /FCB/i }).click();
      await p3.getByRole('button', { name: /Join Dressing Room/i }).click();
      await p3.waitForURL(new RegExp(`/room/${roomCode}`));

      await p4.goto('/join');
      await p4.getByPlaceholder('e.g. RMLBDK').fill(roomCode);
      await p4.getByPlaceholder('Your display name').fill('Manager 4');
      await p4.getByRole('button', { name: /LIV/i }).click();
      await p4.getByRole('button', { name: /Join Dressing Room/i }).click();
      await p4.waitForURL(new RegExp(`/room/${roomCode}`));

      for (const name of ['Manager 1', 'Manager 2', 'Manager 3', 'Manager 4']) {
        await expect(p1.getByText(name, { exact: true })).toBeVisible();
        await expect(p4.getByText(name, { exact: true })).toBeVisible();
      }

      // Start auction
      await p1.getByRole('button', { name: /Start Auction/i }).click();

      // Verify custom bid input and +$5M are removed and all 5 increment buttons exist
      const baseBidBtn1 = p1.getByRole('button', { name: /Bid Base Price/i });
      await expect(baseBidBtn1).toBeEnabled({ timeout: 12_000 });
      await expect(p1.getByPlaceholder(/Custom bid/i)).toHaveCount(0);
      await expect(p1.getByRole('button', { name: /\+\$5M/ })).toHaveCount(0);
      for (const label of ['+$250K', '+$500K', '+$750K', '+$1M', '+$2M']) {
        await expect(p1.getByRole('button', { name: label }).first()).toBeVisible();
      }

      // Check Upcoming Players UI displays next 5 players with nationality & version
      await p1.getByRole('button', { name: /^Upcoming$/i }).click();
      await expect(p1.getByText(/CURRENT|PRIME|LEGEND/).first()).toBeVisible();
      await p1.getByRole('button', { name: /^Bids & Sales$/i }).click();

      // Mobile zero horizontal overflow check
      const hasOverflow = await p2.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2
      );
      expect(hasOverflow).toBe(false);

      // Simultaneous opening / increment bidding across Manager 2 (mobile) & Manager 3
      await p1.getByRole('button', { name: /Bid Base Price/i }).click();
      await expect(p2.getByText(/Leading: Real Madrid/i)).toBeVisible();

      // Manager 2 raises by +$500K on mobile bar, Manager 3 raises by +$1M concurrently
      await Promise.all([
        p2.getByRole('button', { name: /^\+\$500K$/ }).click(),
        p3.getByRole('button', { name: /^\+\$1M/ }).first().click(),
      ]);
      await expect(p1.getByText(/Leading:/i)).toBeVisible();

      // Manager 4 raises with +$2M to win Lot #1
      await p4.getByRole('button', { name: '+$2M' }).first().click();
      await expect(p1.getByText(/Leading: Liverpool FC/i)).toBeVisible();

      // Wait for countdown -> SOLD -> Lot #2 opens
      await expect(p1.getByText(/^SOLD$/).first()).toBeVisible({ timeout: 12_000 });
      await expect(p1.getByText(/Lot #2\//i)).toBeVisible({ timeout: 10_000 });

      // Manager 1 opens Club Squads drawer to inspect Liverpool FC's purchased player in real time!
      await p1.getByRole('button', { name: /Club Squads/i }).click();
      await expect(p1.getByRole('dialog', { name: /Club Squads Live Inspector/i })).toBeVisible();
      await p1.getByRole('dialog').getByRole('button', { name: /LIV 1\//i }).click();
      await expect(p1.getByRole('dialog').getByText(/Goalkeepers \(GK\)/i)).toBeVisible();
      await expect(p1.getByRole('dialog').getByText(/Forwards \(FWD\)/i)).toBeVisible();
      await p1.getByRole('dialog').getByRole('button', { name: /^Pitch$/i }).click();
      await expect(p1.getByRole('dialog').getByText(/Best Auto Formation:/i)).toBeVisible();
      await p1.getByRole('button', { name: /Close Club Squads/i }).click();

      // Refresh Manager 2 -> reconnects cleanly without duplicate team
      await p2.reload();
      await expect(p2.getByText('Manchester City').first()).toBeVisible();
      await expect(p2.getByText('4 Active')).toBeVisible();

      // Cross-device chat
      await p3.getByRole('button', { name: /^Chat$/i }).click();
      await p3.getByPlaceholder('Chat...').fill('Clean +$2M bid!');
      await p3.locator('form button[type="submit"]').click();
      await p1.getByRole('button', { name: /^Chat$/i }).click();
      await expect(p1.getByText('Clean +$2M bid!')).toBeVisible();

      // Currency toggle check
      await p1.getByRole('button', { name: /^INR$/i }).click();
      await expect(p1.getByText(/₹/).first()).toBeVisible();
      await p1.getByRole('button', { name: /^BOTH$/i }).click();

      // End auction -> Final Results Dashboard
      await p1.getByRole('button', { name: /^End$/i }).click();
      await p1.getByRole('button', { name: /Confirm End Auction/i }).click();
      await expect(p1.getByText(/Auction Champions Crowned/i)).toBeVisible();
      await expect(p4.getByText(/Auction Champions Crowned/i)).toBeVisible();
    } finally {
      await ctx1.close();
      await ctx2.close();
      await ctx3.close();
      await ctx4.close();
    }
  });
});
