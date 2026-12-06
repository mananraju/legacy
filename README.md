# Task 3 – Debugging Unreliable Tests (Playwright + TypeScript)

## 1. Overview

Four unreliable tests against [Sauce Demo](https://www.saucedemo.com) (`standard_user` / `secret_sauce`) were diagnosed and rewritten so they are deterministic, independent and able to fail for real reasons.

```text
.
├── playwright.config.ts
├── tests/legacy/legacy.spec.ts       # corrected tests (the only ones that run)
└── original/legacy.original.ts       # original broken tests, kept for traceability, never collected
```

The original file is deliberately not named `*.spec.ts`, and `testMatch` in the config is `**/*.spec.ts`, so the known-broken tests can never affect a run.

## 2. Prerequisites

- Node.js 18+ (developed with Node 22.16, npm 11.4)
- Internet access to `https://www.saucedemo.com`

## 3. Installation

```bash
npm install
npx playwright install chromium
```

## 4. Running tests

```bash
npm test                      # all tests
npx playwright test tests/legacy   # legacy (corrected) tests only
npm run typecheck             # tsc --noEmit
npm run report                # open HTML report
```

## 5. Required repeat command

```bash
npx playwright test tests/legacy --repeat-each=10 --workers=4
```

(also available as `npm run test:legacy:repeat`).

## 6. The four tests

### `login works`
- **What was wrong:** `page.fill()` calls were not awaited (race with the click), `waitForTimeout(3000)` is a fixed wait that fails on slow connections and wastes time on fast ones, and `expect(await isVisible()).toBe(true)` is a one-shot check that does not retry.
- **What changed:** every action is awaited, the sleep is gone, and web-first assertions check `toHaveURL(/inventory.html)`, the `title` heading `toHaveText('Products')`, and six inventory items.
- **Why meaningful:** it proves the user actually reached the inventory page with its products, and the assertions retry until the timeout instead of guessing a delay.

### `add item to cart`
- **What was wrong:** a module-level `cartCount` is shared between tests, so the expected badge value depends on run order/other tests; the positional XPath is brittle; the badge was read with a non-retrying `textContent()` (and with no wait for login to finish).
- **What changed:** shared state removed (each test gets a fresh `page`/browser context and a literal expectation of `1`); locators use `data-test` ids via `getByTestId`; login helper waits for the inventory URL.
- **Why meaningful:** asserts the cart starts empty, the badge becomes `1`, and the chosen product's button flips from "Add to cart" to "Remove". Works alone, in any order and in parallel.

### `cart has two items`
- **What was wrong:** `toBeGreaterThanOrEqual(0)` is always true, and it counted `.cart_item` on the inventory page (never opened the cart), so it passed with an empty cart. It also mutated the shared `cartCount`, and used the slow `performance_glitch_user` for no benefit.
- **What changed:** adds two known products (Backpack, Bike Light), asserts the badge is `2`, opens the cart page and asserts exactly two items with names `[Sauce Labs Backpack, Sauce Labs Bike Light]`. Uses `standard_user` (the glitch user only adds delay here, so it was not needed).
- **Why meaningful:** an empty cart, a wrong count or wrong products all fail.

### `sort by price low to high`
- **What was wrong:** only asserted `prices.length > 0`, which is true whether or not sorting works; the data was read without waiting for the re-render.
- **What changed:** prices are parsed to numbers; the default (name-ordered) prices are first verified to be *unsorted*, then `lohi` is selected and `expect.poll` waits until the displayed prices equal the numerically ascending sort of the same values.
- **Why meaningful:** if sorting were broken, or sorted as text (e.g. `"15.99" < "9.99"`), the assertion would fail; the unsorted pre-check guarantees the test is not trivially passing.

## 7. Actual repeated-run results

Command executed (Windows, Chromium, against the live site):

```bash
npx playwright test tests/legacy --repeat-each=10 --workers=4
```

Result observed:

```text
40 passed (23.2s)
```

| Passed | Failed | Skipped |
|---|---|---|
| 40 | 0 | 0 |

(4 tests × 10 repeats.) `npx tsc --noEmit` also completed with no errors. This is a single execution of the command on one machine at one point in time; no failures occurred, so there was no external-site or environment issue to report.

## 8. Two practices to avoid these issues

1. **Rely on auto-waiting and web-first assertions; never fixed sleeps or one-shot reads.** Always `await` every Playwright call (consider the `@typescript-eslint/no-floating-promises` lint rule) and use `expect(locator).toHave…`/`expect.poll` instead of `waitForTimeout` or `expect(await x).…`.
2. **Keep tests isolated, with stable locators and falsifiable assertions.** No shared mutable state (use fixtures/the built-in `page`), prefer `data-test`/role locators over positional XPath, and review every assertion with "would this fail if the feature were broken?". Also run suites with `--repeat-each` and `--workers` > 1 to expose order/state dependence.

## 9. Design decisions

- Config: `retries: 0` (retries would mask flakiness), 30 s test timeout, 10 s expect/action timeouts, `fullyParallel`, `testIdAttribute: 'data-test'`, screenshots and traces retained on failure, list + HTML reporters.
- A small `login()` helper is used by tests that are not about login; the login test itself performs the steps inline so it is explicit.
- Tests deliberately do not clear state manually: each test's isolated browser context starts with empty storage.
- Original tests preserved in `original/` (type-checked, never executed).

## 10. Known gaps and assumptions

- Tests depend on the public Sauce Demo site being reachable and its `data-test` ids/product catalogue (6 products, Backpack and Bike Light names) not changing.
- Only Chromium is configured; other browsers not run.
- `performance_glitch_user` is not used (not needed); behaviour on genuinely slow networks was not simulated, only addressed by removing fixed waits and relying on timeouts.
- A passing run of 40 tests shows no flakiness in that run, not proof that none can occur.
