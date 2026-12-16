import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { cell, openExample } from './helpers';

test('comments on a cell like a tech editor', async ({ page }) => {
	await openExample(page);
	await cell(page, 'neck_sts', 'L').click();
	const inspector = page.getByTestId('cell-inspector');
	await inspector.getByPlaceholder('Your name').fill('Sam');
	await inspector.getByLabel('New comment').fill('Neck looks narrow for L.');
	await inspector.getByRole('button', { name: 'Comment' }).click();
	await expect(inspector).toContainText('Sam');
	await expect(inspector).toContainText('Neck looks narrow for L.');
	await expect(cell(page, 'neck_sts', 'L').locator('.comment-dot')).toBeVisible();
	await inspector.getByRole('button', { name: 'Resolve' }).click();
	await expect(inspector.getByRole('button', { name: 'Reopen' })).toBeVisible();
});

test('previews the pattern for all sizes and for one size', async ({ page }) => {
	await openExample(page);
	await page.getByRole('link', { name: 'Write' }).click();
	const preview = page.getByTestId('preview');
	await expect(preview).toContainText('cast on 172 (190, 212, 232, 252) [276, 296, 318, 340] sts');
	await page.getByTestId('preview-size').selectOption({ label: 'Size M only' });
	await expect(preview).toContainText('cast on 212 sts');
	await page.getByTestId('template').fill('# Test\nCast on {body_sts} sts and {nope}.');
	await expect(page.getByText('“nope” is not a value')).toBeVisible();
});

test('redraws the schematic and estimates yardage', async ({ page }) => {
	await openExample(page);
	await page.getByRole('link', { name: 'Schematic' }).click();
	const schematic = page.getByTestId('schematic');
	await page.getByRole('tab', { name: 'L', exact: true }).click();
	await expect(schematic.getByText('46½ in chest')).toBeVisible();
	await page.getByRole('tab', { name: '3X' }).click();
	await expect(schematic.getByText('59¼ in chest')).toBeVisible();
	await expect(page.getByRole('row', { name: /^M\s+1,449/ })).toBeVisible();
});

test('edits the size chart and adds a size', async ({ page }) => {
	await openExample(page);
	await page.getByRole('link', { name: 'Sizes & gauge' }).click();
	await page.getByLabel('bust for size XS').fill('31');
	await page.getByLabel('bust for size XS').press('Tab');
	await page.getByTestId('add-size').click();
	await expect(page.getByLabel('Size 10 name')).toBeVisible();
	await page.getByRole('link', { name: 'Grade', exact: true }).click();
	await expect(cell(page, 'body_sts', 'XS')).toContainText('178');
	await expect(cell(page, 'body_sts', 'Size 10')).toContainText('—');
});

test('exports classic text, a per-size PDF and a zip of PDFs', async ({ page }) => {
	await openExample(page);
	await page.getByRole('link', { name: 'Export' }).click();
	await expect(page.getByTestId('classic-text')).toContainText(
		'**Sizes:** XS (S, M, L, 1X) [2X, 3X, 4X, 5X]'
	);

	const [one] = await Promise.all([
		page.waitForEvent('download'),
		page.getByTestId('pdf-size-M').click()
	]);
	expect(one.suggestedFilename()).toBe('harbor-pullover-size-m.pdf');
	const pdf = readFileSync(await one.path());
	expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');

	const [zip] = await Promise.all([
		page.waitForEvent('download'),
		page.getByTestId('zip-all').click()
	]);
	expect(zip.suggestedFilename()).toBe('harbor-pullover-pdfs.zip');
	const bytes = readFileSync(await zip.path());
	expect(bytes.subarray(0, 2).toString()).toBe('PK');
});

test('creates, duplicates and deletes patterns in the library', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('button', { name: 'New pattern' }).click();
	await expect(page.getByLabel('Pattern title')).toHaveValue('Untitled pattern');
	await page.getByLabel('Pattern title').fill('Fjord Cardigan');
	await page.getByRole('link', { name: 'All patterns' }).click();
	await expect(page.getByRole('heading', { name: 'Fjord Cardigan' })).toBeVisible();
	await page.getByRole('button', { name: 'Duplicate Fjord Cardigan' }).click();
	await expect(page.getByRole('heading', { name: 'Fjord Cardigan (copy)' })).toBeVisible();
	await page.getByRole('button', { name: 'Delete Fjord Cardigan (copy)' }).click();
	await expect(page.getByRole('heading', { name: 'Fjord Cardigan (copy)' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(page.getByRole('heading', { name: 'Fjord Cardigan (copy)' })).toBeVisible();
});

test('shows version and build number in settings', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('link', { name: 'Settings' }).click();
	await expect(page.getByTestId('version')).toHaveText(/^\d+\.\d+\.\d+/);
	await page.getByTestId('settings-name').fill('Robin');
	await page.getByTestId('settings-name').press('Tab');
	await page.reload();
	await expect(page.getByTestId('settings-name')).toHaveValue('Robin');
});
