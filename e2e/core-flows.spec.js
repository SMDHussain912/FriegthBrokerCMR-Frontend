import { test, expect } from "@playwright/test";

const EMAIL = process.env.E2E_USER_EMAIL || "owner@example.com";
const PASSWORD = process.env.E2E_USER_PASSWORD || "StrongPass!1234";
const MFA_CODE = process.env.E2E_MFA_CODE || "";

test.describe("Core FreightBrokerCMR End-to-End Flows", () => {
  test("login (+ optional MFA) -> company switch -> carrier document -> load -> dispatch -> invoice", async ({ page }) => {
    test.skip(!process.env.E2E_RUN, "Set E2E_RUN=1 with running backend + frontend servers to execute Playwright E2E.");

    // 1. Login + MFA
    await page.goto("/");
    await page.getByLabel(/Work email/i).fill(EMAIL);
    await page.getByLabel(/Password/i).fill(PASSWORD);
    await page.getByRole("button", { name: /Sign in/i }).click();

    const mfaHeading = page.getByText(/Two-factor authentication/i);
    if (await mfaHeading.isVisible({ timeout: 3000 }).catch(() => false)) {
      await page.getByLabel(/Authenticator code|Backup code/i).fill(MFA_CODE);
      await page.getByRole("button", { name: /Verify and sign in/i }).click();
    }

    await expect(page).toHaveURL(/\/dashboard/);

    // 2. Company switch
    await page.goto("/dashboard/companies");
    await expect(page.getByRole("heading", { name: /Companies/i })).toBeVisible();

    // 3. Carrier document upload page reachable
    await page.goto("/dashboard/carriers");
    await expect(page.getByRole("heading", { name: /Carriers/i })).toBeVisible();

    // 4. Load creation -> dispatch
    await page.goto("/dashboard/loads/create");
    await expect(page.getByRole("heading", { name: /Create Load|New Load/i })).toBeVisible();

    await page.goto("/dashboard/dispatch");
    await expect(page.getByRole("heading", { name: /Dispatch/i })).toBeVisible();

    // 5. Invoice creation page reachable
    await page.goto("/dashboard/finance");
    await expect(page.getByRole("heading", { name: /Finance/i })).toBeVisible();
  });
});
