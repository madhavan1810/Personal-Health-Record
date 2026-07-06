import { test, expect } from '@playwright/test';

test.describe('E2E Flow', () => {
  test('should allow user to register, login, and access dashboard', async ({ page }) => {
    const timestamp = Date.now();
    const testEmail = `testuser_${timestamp}@clinic.com`;
    const password = 'Password123!';

    // Navigate to registration page
    await page.goto('/register');
    
    // Fill out the registration form
    await page.fill('input[name="firstName"]', 'Test');
    await page.fill('input[name="lastName"]', 'User');
    await page.fill('input[name="email"]', testEmail);
    await page.fill('input[name="password"]', password);
    await page.fill('input[name="confirmPassword"]', password);
    
    // Select role (e.g. PATIENT or DOCTOR depending on the UI)
    // If there's a role selector, select it. We assume PATIENT is default or can be registered.
    // We just click register.
    await page.click('button[type="submit"]');

    // Wait for redirect to login or dashboard
    await page.waitForURL('**/login*');

    // Now login
    await page.fill('input[name="email"]', testEmail);
    await page.fill('input[name="password"]', password);
    await page.click('button[type="submit"]');

    // Should redirect to dashboard
    await page.waitForURL('**/(dashboard)*');

    // Verify dashboard is loaded by checking for a known element (e.g. a greeting or navigation)
    await expect(page.locator('text=Test User').first()).toBeVisible({ timeout: 10000 });
  });
});
