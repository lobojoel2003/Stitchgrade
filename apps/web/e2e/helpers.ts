import { expect, type Page } from '@playwright/test';

/** Open the seeded example pattern from the library. */
export async function openExample(page: Page) {
	await page.goto('/');
	await page.getByRole('heading', { name: 'Harbor Pullover' }).getByRole('link').click();
	await expect(page.getByRole('grid', { name: 'Values by size' })).toBeVisible();
}

export function cell(page: Page, key: string, size: string) {
	return page.locator(`[data-cell="${key}:${size}"]`);
}
