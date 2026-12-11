import { expect, test } from '@playwright/test';

async function openBuilder(page) {
    await page.goto('/admin/pages');
    await page.getByRole('link', { name: 'Конструктор' }).first().click();
    await page.waitForURL(/\/builder$/);
}

async function signIn(page) {
    await page.goto('/admin/login');
    await page.fill('input[name="email"]', 'admin@example.com');
    await page.fill('input[name="password"]', 'password');
    await page.click('button[type="submit"]');
    await expect(page).not.toHaveURL(/\/login/);
}

test.describe('page builder', () => {
    test('admin page list renders with pagination', async ({ page }) => {
        await signIn(page);

        const response = await page.goto('/admin/pages');

        expect(response.status()).toBe(200);
        await expect(page.getByText('E2E Builder Page')).toBeVisible();
    });

    test('builder opens, selects a block and saves', async ({ page }) => {
        await signIn(page);

        await openBuilder(page);

        await expect(page.locator('.vc-builder-appbar')).toBeVisible();
        await expect(page.getByText('Builder failed to start')).toHaveCount(0);

        // Edit mode renders the blocks inside the page, not in the iframe.
        await page.getByRole('button', { name: 'Редактор' }).click();
        await expect(page.locator('.vc-builder-block-shell').first()).toBeVisible();

        await page.locator('.vc-builder-block-shell').first().click();
        await expect(page.locator('.vc-builder-block-active')).toHaveCount(1);

        await page.getByRole('button', { name: 'Сохранить' }).click();
        await expect(page.locator('.vc-builder-appbar-status')).toHaveText('Все изменения сохранены');
    });

    test('builder shows the command bar and the conflict-free status', async ({ page }) => {
        await signIn(page);

        await openBuilder(page);

        const toolbar = page.locator('.vc-builder-toolbar-modern');
        await expect(toolbar).toBeVisible();

        for (const label of ['Сайт', 'Редактор', 'Ревизии', 'Экспорт', 'Импорт', 'Просмотр', 'Библиотека']) {
            await expect(toolbar.getByRole('button', { name: label })).toBeVisible();
        }

        await expect(page.locator('.vc-builder-conflict')).toHaveCount(0);
    });

    test('section device override is stored and shown after reload', async ({ page }) => {
        await signIn(page);
        await openBuilder(page);

        await page.getByRole('button', { name: 'Редактор' }).click();

        // Click the section padding, not a block, to open section settings.
        await page.locator('.vc-builder-section').first().click({ position: { x: 6, y: 6 } });
        await expect(page.locator('.vc-builder-device-note')).toHaveCount(0);

        await page.locator('.vc-builder-appbar-device', { hasText: 'Mobile' }).click();
        await expect(page.getByText('Настройки для «Телефон»')).toBeVisible();

        await page.locator('.vc-builder-inspector').getByRole('button', { name: 'Dark surface' }).click();
        await expect(page.locator('.vc-builder-device-note .vc-builder-chip').first()).toBeVisible();

        await page.getByRole('button', { name: 'Сохранить' }).click();
        await expect(page.locator('.vc-builder-appbar-status')).toHaveText('Все изменения сохранены');

        await page.reload();
        await page.getByRole('button', { name: 'Редактор' }).click();
        await page.locator('.vc-builder-section').first().click({ position: { x: 6, y: 6 } });
        await page.locator('.vc-builder-appbar-device', { hasText: 'Mobile' }).click();

        await expect(page.getByText('Настройки для «Телефон»')).toBeVisible();
        await expect(page.locator('.vc-builder-device-note .vc-builder-chip').first()).toBeVisible();
    });

    test('save reports a conflict when another editor saved first', async ({ page }) => {
        await signIn(page);
        await openBuilder(page);

        // SQLite stores updated_at with second precision, so wait one tick
        // before the other editor writes.
        await page.waitForTimeout(1100);

        const pageId = page.url().match(/\/pages\/(\d+)\/builder/)[1];
        const csrf = await page.locator('meta[name="csrf-token"]').getAttribute('content');

        const otherSave = await page.request.post(`/admin/pages/${pageId}/builder/auto-save`, {
            headers: {
                Accept: 'application/json',
                'X-CSRF-TOKEN': csrf,
            },
            data: {
                content: [{
                    id: 'other-section',
                    settings: {},
                    blocks: [{
                        id: 'other-block',
                        type: 'heading',
                        settings: { text: 'Saved by another editor' },
                    }],
                }],
            },
        });
        expect(otherSave.status(), await otherSave.text()).toBe(200);

        await page.getByRole('button', { name: 'Сохранить' }).click();

        const conflict = page.locator('.vc-builder-conflict');
        await expect(conflict).toBeVisible();
        await expect(conflict.getByRole('button', { name: 'Сохранить поверх' })).toBeVisible();
        await expect(page.locator('.vc-builder-appbar-status')).toHaveText('Страница изменена другим редактором');

        await conflict.getByRole('button', { name: 'Сохранить поверх' }).click();
        await expect(page.locator('.vc-builder-appbar-status')).toHaveText('Все изменения сохранены');
        await expect(conflict).toHaveCount(0);
    });
});
