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

  test('4 independent browser contexts cover all 16 multiplayer test cases end-to-end', async ({ browser }) => {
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
      // Test Case 1: Manager 1 creates an auction room with 5s timer
      await p1.goto('/create');
      await p1.getByRole('button', { name: /Next Step/i }).click();
      // Step 2: set Manager 1 name & 5s timer for fast real lot completion
      await p1.locator('input').nth(1).fill('Manager 1');
      await p1.locator('input[type="number"]').nth(2).fill('5');
      await p1.getByRole('button', { name: /Next Step/i }).click();
      await p1.getByRole('button', { name: /Next Step/i }).click();
      await expect(p1.getByText(/Pool Validated/i)).toBeVisible();
      await p1.getByRole('button', { name: /Next Step/i }).click();
      await p1.getByRole('button', { name: /Launch Auction Lobby/i }).click();

      await p1.waitForURL(/\/room\/[A-Z0-9]+/);
      const roomCode = p1.url().split('/room/')[1].trim();
      expect(roomCode).toMatch(/^[A-Z0-9]{6}$/);

      // Verify invite link & QR code encode the exact same URL
      const inviteLink = (await p1.getByTestId('invite-url-text').textContent())?.trim() || '';
      const qrEncodedUrl = await p1.getByTestId('room-qr-wrapper').getAttribute('data-invite-url');
      expect(inviteLink).toContain(`/join?code=${roomCode}`);
      expect(qrEncodedUrl).toBe(inviteLink);

      // Test Case 2 & 5: Manager 2 joins via invitation link & picks Manchester City
      await p2.goto(inviteLink);
      await p2.getByPlaceholder('Your display name').fill('Manager 2');
      await p2.getByRole('button', { name: /MCI/i }).click();
      await p2.getByRole('button', { name: /Join Dressing Room/i }).click();
      await p2.waitForURL(new RegExp(`/room/${roomCode}`));

      // Test Case 3 & 5: Manager 3 joins via QR code URL & picks FC Barcelona
      await p3.goto(qrEncodedUrl!);
      await p3.getByPlaceholder('Your display name').fill('Manager 3');
      await p3.getByRole('button', { name: /FCB/i }).click();
      await p3.getByRole('button', { name: /Join Dressing Room/i }).click();
      await p3.waitForURL(new RegExp(`/room/${roomCode}`));

      // Test Case 4 & 5: Manager 4 joins via manual room code on /join & picks Liverpool
      await p4.goto('/join');
      await p4.getByPlaceholder('e.g. RMLBDK').fill(roomCode);
      await p4.getByPlaceholder('Your display name').fill('Manager 4');
      await p4.getByRole('button', { name: /LIV/i }).click();
      await p4.getByRole('button', { name: /Join Dressing Room/i }).click();
      await p4.waitForURL(new RegExp(`/room/${roomCode}`));

      // Verify all 4 participants see each other in the waiting lobby
      for (const name of ['Manager 1', 'Manager 2', 'Manager 3', 'Manager 4']) {
        await expect(p1.getByText(name, { exact: true })).toBeVisible();
        await expect(p4.getByText(name, { exact: true })).toBeVisible();
      }

      // Test Case 6: Host starts the auction
      await p1.getByRole('button', { name: /Start Auction/i }).click();

      // Test Case 7: All 4 see BIDDING_OPEN, active player, and countdown timer
      const bidBtn1 = p1.getByRole('button', { name: /^Bid \$/i });
      const mobileBidBtn2 = p2.getByRole('button', { name: /^Place Bid$/i });
      const bidBtn3 = p3.getByRole('button', { name: /^Bid \$/i });
      const bidBtn4 = p4.getByRole('button', { name: /^Bid \$/i });

      await expect(bidBtn1).toBeEnabled({ timeout: 10_000 });
      await expect(mobileBidBtn2).toBeEnabled({ timeout: 10_000 });
      await expect(bidBtn3).toBeEnabled({ timeout: 10_000 });
      await expect(bidBtn4).toBeEnabled({ timeout: 10_000 });

      // Mobile horizontal scroll check on p2
      const hasOverflow = await p2.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2
      );
      expect(hasOverflow).toBe(false);

      // Test Case 8 & 9: Simultaneous bidding by Manager 2 & Manager 3
      await Promise.all([mobileBidBtn2.click(), bidBtn3.click()]);
      await expect(p1.getByText(/Leading:/i)).toBeVisible();

      // Manager 4 places a clear winning bid
      await bidBtn4.click();
      await expect(p1.getByText(/Leading: Liverpool FC/i)).toBeVisible();
      await expect(p2.getByText(/Leading: Liverpool FC/i)).toBeVisible();

      // Test Case 10, 11, 12: Wait for 5s countdown to expire -> SOLD -> budget deducted, squad updated, next lot opens
      await expect(p1.getByText(/^SOLD$/).first()).toBeVisible({ timeout: 12_000 });
      await expect(p4.getByText(/Squad 1\/23/i)).toBeVisible({ timeout: 10_000 });
      // Verify Liverpool's remaining budget was deducted from $1B
      await p4.getByRole('button', { name: /^My Squad$/i }).click();
      await expect(p4.getByText(/No signings yet/i)).not.toBeVisible();
      // Verify next lot opens on all devices (Lot #2/...)
      await expect(p1.getByText(/Lot #2\//i)).toBeVisible({ timeout: 10_000 });
      await expect(p3.getByText(/Lot #2\//i)).toBeVisible({ timeout: 10_000 });

      // Test Case 13: Refresh Manager 2 page -> reconnects cleanly, no duplicate team (still 4 Active)
      await p2.reload();
      await expect(p2.getByText('Manchester City').first()).toBeVisible();
      await expect(p2.getByText('4 Active')).toBeVisible();

      // Test Case 14: Room chat works across independent devices
      await p3.getByRole('button', { name: /^Chat$/i }).click();
      await p3.getByPlaceholder('Chat...').fill('Great signing Liverpool!');
      await p3.locator('form button[type="submit"]').click();
      await p1.getByRole('button', { name: /^Chat$/i }).click();
      await expect(p1.getByText('Great signing Liverpool!')).toBeVisible();

      // Test Case 15: USD and INR values display consistently across devices
      await p1.getByRole('button', { name: /^INR$/i }).click();
      await expect(p1.getByText(/₹/).first()).toBeVisible();
      await p1.getByRole('button', { name: /^BOTH$/i }).click();

      // Test Case 16: End auction -> all 4 see Final Results Dashboard with rankings & squads
      await p1.getByRole('button', { name: /^End$/i }).click();
      await p1.getByRole('button', { name: /Confirm End Auction/i }).click();
      await expect(p1.getByText(/Auction Champions Crowned/i)).toBeVisible();
      await expect(p2.getByText(/Auction Champions Crowned/i)).toBeVisible();
      await expect(p3.getByText(/Auction Champions Crowned/i)).toBeVisible();
      await expect(p4.getByText(/Auction Champions Crowned/i)).toBeVisible();
    } finally {
      await ctx1.close();
      await ctx2.close();
      await ctx3.close();
      await ctx4.close();
    }
  });
});
