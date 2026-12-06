import { test, expect, type Page } from '@playwright/test';

const PASSWORD = 'secret_sauce';

const BACKPACK = { id: 'sauce-labs-backpack', name: 'Sauce Labs Backpack' };
const BIKE_LIGHT = { id: 'sauce-labs-bike-light', name: 'Sauce Labs Bike Light' };

async function login(page: Page, username = 'standard_user'): Promise<void> {
  await page.goto('/');
  await page.getByTestId('username').fill(username);
  await page.getByTestId('password').fill(PASSWORD);
  await page.getByTestId('login-button').click();
  await expect(page).toHaveURL(/\/inventory\.html$/);
}

const parsePrice = (text: string): number => Number(text.replace('$', ''));

test.describe('legacy suite (corrected)', () => {
  test('login works', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('username').fill('standard_user');
    await page.getByTestId('password').fill(PASSWORD);
    await page.getByTestId('login-button').click();

    await expect(page).toHaveURL(/\/inventory\.html$/);
    await expect(page.getByTestId('title')).toHaveText('Products');
    await expect(page.getByTestId('inventory-item')).toHaveCount(6);
  });

  test('add item to cart', async ({ page }) => {
    await login(page);
    await expect(page.getByTestId('shopping-cart-badge')).toHaveCount(0);

    await page.getByTestId(`add-to-cart-${BACKPACK.id}`).click();

    await expect(page.getByTestId('shopping-cart-badge')).toHaveText('1');
    await expect(page.getByTestId(`remove-${BACKPACK.id}`)).toBeVisible();
    await expect(page.getByTestId(`add-to-cart-${BACKPACK.id}`)).toHaveCount(0);
  });

  test('cart has two items', async ({ page }) => {
    await login(page);

    await page.getByTestId(`add-to-cart-${BACKPACK.id}`).click();
    await page.getByTestId(`add-to-cart-${BIKE_LIGHT.id}`).click();
    await expect(page.getByTestId('shopping-cart-badge')).toHaveText('2');

    await page.getByTestId('shopping-cart-link').click();
    await expect(page).toHaveURL(/\/cart\.html$/);

    await expect(page.getByTestId('inventory-item')).toHaveCount(2);
    await expect(page.getByTestId('inventory-item-name')).toHaveText([BACKPACK.name, BIKE_LIGHT.name]);
  });

  test('sort by price low to high', async ({ page }) => {
    await login(page);

    const priceLocator = page.getByTestId('inventory-item-price');
    await expect(priceLocator).toHaveCount(6);
    const readPrices = async () => (await priceLocator.allTextContents()).map(parsePrice);

    // Default order is by name, so prices start unsorted; this makes the later assertion able to fail.
    const before = await readPrices();
    const expectedAscending = [...before].sort((a, b) => a - b);
    expect(before).not.toEqual(expectedAscending);

    await page.getByTestId('product-sort-container').selectOption('lohi');

    // Polls until the list re-renders; fails if the displayed order is not numerically ascending.
    await expect.poll(readPrices).toEqual(expectedAscending);
  });
});
