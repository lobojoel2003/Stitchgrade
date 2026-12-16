import { expect, test } from '@playwright/test';
import { cell, openExample } from './helpers';

test.describe('grading', () => {
	test('seeds the example and shows the flagged cells', async ({ page }) => {
		await openExample(page);
		await expect(page.getByTestId('error-count')).toHaveText(/5 cells flagged/);
		await expect(cell(page, 'body_sts', 'S')).toHaveClass(/error/);
		await expect(cell(page, 'body_sts', 'M')).not.toHaveClass(/error/);
		await expect(cell(page, 'sleeve_inc', '5X')).toHaveClass(/error/);
	});

	test('suggests the nearest workable number and applies it', async ({ page }) => {
		await openExample(page);
		await cell(page, 'body_sts', 'S').click();
		const inspector = page.getByTestId('cell-inspector');
		await expect(inspector).toContainText('190 breaks the 4-st repeat');
		await expect(inspector).toContainText('192 sts');
		await expect(inspector).toContainText('Chest +0.4 in');
		await inspector.getByTestId('apply').first().click();
		await expect(cell(page, 'body_sts', 'S')).toContainText('192');
		await expect(cell(page, 'body_sts', 'S')).toHaveClass(/overridden/);
		// fixing the body also fixes the armhole shaping that depended on it
		await expect(page.getByTestId('error-count')).toHaveText(/3 cells flagged/);
		await expect(inspector).toContainText('Set by hand');

		// undo puts it back
		await page.getByRole('button', { name: 'Undo' }).click();
		await expect(cell(page, 'body_sts', 'S')).toContainText('190');
		await expect(page.getByTestId('error-count')).toHaveText(/5 cells flagged/);
	});

	test('applies every suggestion at once', async ({ page }) => {
		await openExample(page);
		await page.getByRole('button', { name: /Apply \d+ suggestions/ }).click();
		await expect(page.getByTestId('error-count')).toHaveText('Every size works');
	});

	test('explains an impossible shaping rate', async ({ page }) => {
		await openExample(page);
		await cell(page, 'sleeve_inc', '5X').click();
		const inspector = page.getByTestId('cell-inspector');
		await expect(inspector).toContainText(
			'26 shaping rows need at least 104 rows, but only 101 are available'
		);
		await expect(inspector).toContainText('upper_arm_sts');
		await expect(inspector).toContainText('106 sts');
		await expect(inspector).toContainText('sleeve_rows');
	});

	test('edits a formula and regrades live', async ({ page }) => {
		await openExample(page);
		await page
			.getByRole('rowheader', { name: /cuff_sts/ })
			.getByRole('button')
			.click();
		const editor = page.getByTestId('value-editor');
		await expect(editor).toBeVisible();
		await editor.getByTestId('value-formula').fill('roundTo((wrist + 3) * sts_per_in, 4)');
		await expect(cell(page, 'cuff_sts', 'XS')).toContainText('44');
		await editor.getByTestId('value-formula').fill('wrist +');
		await expect(cell(page, 'cuff_sts', 'XS')).toContainText('—');
	});

	test('adds a value and renames it everywhere', async ({ page }) => {
		await openExample(page);
		await page.getByRole('button', { name: 'Add value' }).click();
		await page.getByRole('menuitem', { name: 'Stitches' }).click();
		const editor = page.getByTestId('value-editor');
		await editor.getByTestId('value-key').fill('collar_sts');
		await editor.getByTestId('value-key').press('Enter');
		await editor.getByTestId('value-formula').fill('neck_sts * 2');
		await expect(cell(page, 'collar_sts', 'M')).toContainText('64');
	});

	test('keyboard navigation moves between cells', async ({ page }) => {
		await openExample(page);
		await cell(page, 'body_sts', 'XS').click();
		await page.keyboard.press('ArrowRight');
		await expect(page.getByTestId('cell-inspector')).toContainText('Size S');
		await page.keyboard.press('ArrowDown');
		await expect(page.getByTestId('cell-inspector')).toContainText('rib_rows');
		await page.keyboard.press('Escape');
		await expect(page.getByTestId('cell-inspector')).toHaveCount(0);
	});

	test('changes persist across reloads', async ({ page }) => {
		await openExample(page);
		await cell(page, 'body_sts', 'S').click();
		await page.getByTestId('apply').first().click();
		await page.waitForTimeout(600);
		await page.reload();
		await expect(cell(page, 'body_sts', 'S')).toContainText('192');
	});
});
