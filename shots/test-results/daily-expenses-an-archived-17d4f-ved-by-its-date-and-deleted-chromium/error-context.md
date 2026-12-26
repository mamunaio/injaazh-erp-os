# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: daily-expenses.spec.ts >> an archived expense can be added, edited, moved by its date and deleted
- Location: tests/e2e/daily-expenses.spec.ts:51:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('row').filter({ hasText: 'E2E archive 1798273247288' })
Expected: visible
Timeout: 15000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('row').filter({ hasText: 'E2E archive 1798273247288' }) with timeout 15000ms
  - waiting for getByRole('row').filter({ hasText: 'E2E archive 1798273247288' })

```

```yaml
- navigation "Main":
  - link "Injaazh home":
    - /url: /dashboard
  - link "Home":
    - /url: /dashboard
  - button "Sales"
  - button "Work"
  - button "Money"
  - link "Settings":
    - /url: /settings
  - button "Light"
- banner:
  - button "Search pages and actions Ctrl K"
  - button "AI Copilot"
  - button "Notifications, 1 unread"
  - button "User Avatar E2E Owner Founder / CEO":
    - img "User Avatar"
    - paragraph: E2E Owner
    - paragraph: Founder / CEO
- main:
  - heading "Expenses" [level=1]
  - paragraph: Daily costs, receipts, and money lent or borrowed
  - button "Upload receipt"
  - button "Add expense"
  - group "Expenses":
    - button "7 days 2"
    - button "30 days 3"
    - button "Archive 2" [pressed]
    - button "Loans"
  - heading "Older expenses" [level=2]
  - text: "> 7 Days Old"
  - paragraph: The 30 days tab shows the newest of these too
  - button "Last 7 days 2"
  - button "Export archive"
  - term: Total in archive
  - definition: ৬,৯০০৳
  - definition: 2 expenses
  - term: Shown below
  - definition: ৬,৯০০৳
  - definition: 2 expenses, without the last 7 days
  - term: Most spent on
  - definition: Office Supplies
  - definition: ৬,০০০৳
  - term: Oldest expense
  - definition: Nov 11, 2026
  - textbox "Search archive by description, category, payment method, or amount..."
  - button "All Archive"
  - button "This Month"
  - button "Last Month"
  - button "Last 3 Months"
  - button "This Year"
  - button "Custom Range"
  - combobox:
    - option "All Categories (9)" [selected]
    - option "Food & Dining"
    - option "Transportation"
    - option "Office Supplies"
    - option "Utilities"
    - option "Shopping"
    - option "Entertainment"
    - option "Healthcare"
    - option "Software & Subscriptions"
    - option "Miscellaneous"
  - combobox:
    - option "All Payment Methods" [selected]
    - option "Cash"
    - option "Credit Card"
    - option "Debit Card"
    - option "Mobile Banking"
    - option "Bank Transfer"
  - text: "Sort:"
  - combobox:
    - option "Newest First" [selected]
    - option "Oldest First"
    - option "Highest Amount (৳)"
    - option "Lowest Amount (৳)"
  - table:
    - rowgroup:
      - row "Archived Expense Title Category Amount (৳) Payment Method Historical Date Archive Age Actions":
        - columnheader "Archived Expense Title"
        - columnheader "Category"
        - columnheader "Amount (৳)"
        - columnheader "Payment Method"
        - columnheader "Historical Date"
        - columnheader "Archive Age"
        - columnheader "Actions"
    - rowgroup:
      - 'row "E2E office chair ID: F1B6B2 Office Supplies ৬,০০০৳ Cash Dec 11, 2026 15 days ago"':
        - 'cell "E2E office chair ID: F1B6B2"'
        - cell "Office Supplies"
        - cell "৬,০০০৳"
        - cell "Cash"
        - cell "Dec 11, 2026"
        - cell "15 days ago"
        - cell:
          - button "Edit this archived record"
          - button "Delete permanently"
      - 'row "E2E old internet bill ID: F1B6B3 Utilities ৯০০৳ Mobile Banking Nov 11, 2026 45 days ago"':
        - 'cell "E2E old internet bill ID: F1B6B3"'
        - cell "Utilities"
        - cell "৯০০৳"
        - cell "Mobile Banking"
        - cell "Nov 11, 2026"
        - cell "45 days ago"
        - cell:
          - button "Edit this archived record"
          - button "Delete permanently"
  - text: Showing
  - strong: "1"
  - text: to
  - strong: "2"
  - text: of
  - strong: "2"
  - text: archived records
  - button "Start work timer": Start timer
  - button "Open Copilot"
- alert
```

# Test source

```ts
  1   | import { test, expect, type Page } from '@playwright/test';
  2   | import { E2E_EXPENSES, STORAGE } from './fixtures';
  3   | 
  4   | test.use({ storageState: STORAGE.owner });
  5   | 
  6   | const [recent, thisMonth, old] = E2E_EXPENSES.map((e) => e.description);
  7   | const row = (page: Page, text: string) => page.getByRole('row').filter({ hasText: text });
  8   | const tab = (page: Page, name: RegExp) => page.getByRole('group', { name: 'Expenses' }).getByRole('button', { name });
  9   | 
  10  | test('the 30-day view shows what the 7-day view leaves out, and the archive still has it', async ({ page }) => {
  11  |   await page.goto('/daily-expenses');
  12  |   await expect(row(page, recent)).toBeVisible();
  13  |   await expect(row(page, thisMonth)).toHaveCount(0);
  14  | 
  15  |   await tab(page, /^30 days/).click();
  16  |   await expect(page).toHaveURL(/\?days=30$/);
  17  |   await expect(page.getByText('Average of the last 30 days')).toBeVisible();
  18  |   await expect(row(page, recent)).toBeVisible();
  19  |   await expect(row(page, thisMonth)).toBeVisible();
  20  |   await expect(row(page, old)).toHaveCount(0);
  21  | 
  22  |   // Still there after a refresh.
  23  |   await page.reload();
  24  |   await expect(row(page, thisMonth)).toBeVisible();
  25  | 
  26  |   await tab(page, /^Archive/).click();
  27  |   await expect(row(page, thisMonth)).toBeVisible();
  28  |   await expect(row(page, old)).toBeVisible();
  29  |   await expect(row(page, recent)).toHaveCount(0);
  30  | });
  31  | 
  32  | test('the dropdown above the list changes the period too', async ({ page }) => {
  33  |   await page.goto('/daily-expenses');
  34  |   const days = page.getByLabel('Days', { exact: true });
  35  |   await days.selectOption({ label: 'Last 30 days' });
  36  |   await expect(tab(page, /^30 days/)).toHaveAttribute('aria-pressed', 'true');
  37  |   await expect(row(page, thisMonth)).toBeVisible();
  38  | 
  39  |   await days.selectOption({ label: 'Today' });
  40  |   await expect(row(page, recent)).toBeVisible();
  41  |   await expect(row(page, thisMonth)).toHaveCount(0);
  42  | });
  43  | 
  44  | test('nothing sticks out of the screen on a phone', async ({ page }) => {
  45  |   await page.setViewportSize({ width: 360, height: 800 });
  46  |   await page.goto('/daily-expenses?days=30');
  47  |   await expect(row(page, thisMonth)).toBeVisible();
  48  |   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  49  | });
  50  | 
  51  | test('an archived expense can be added, edited, moved by its date and deleted', async ({ page }) => {
  52  |   const name = `E2E archive ${Date.now()}`;
  53  |   await page.goto('/daily-expenses/archive');
  54  |   await page.getByRole('button', { name: 'Add expense' }).click();
  55  |   await expect(page.getByRole('heading', { name: 'Record Expense' })).toBeVisible();
  56  |   await page.getByPlaceholder('0.00').fill('500');
  57  |   await page.getByPlaceholder('e.g. Client Dinner').fill(name);
  58  |   await page.getByRole('button', { name: /^Date:/ }).click();
  59  |   const calendar = page.getByRole('dialog', { name: 'Date' });
  60  |   await calendar.getByLabel('Previous month').click();
  61  |   await calendar.getByLabel('Previous month').click();
  62  |   await calendar.locator('.day').first().click();
  63  |   await page.getByRole('button', { name: 'Save Expense' }).click();
  64  |   await expect(row(page, name)).toContainText('৫০০');
  65  | 
  66  |   await row(page, name).getByTitle('Edit this archived record').click();
  67  |   await expect(page.getByRole('heading', { name: 'Expense Details' })).toBeVisible();
  68  |   await expect(page.getByPlaceholder('e.g. Client Dinner')).toHaveValue(name);
  69  |   await page.getByPlaceholder('0.00').fill('750');
  70  |   await page.getByRole('button', { name: 'Save Expense' }).click();
  71  |   await expect(page.getByRole('heading', { name: 'Expense Details' })).toHaveCount(0);
  72  |   await expect(row(page, name)).toContainText('৭৫০');
  73  |   // Saved, not only shown.
  74  |   await page.reload();
  75  |   await expect(row(page, name)).toContainText('৭৫০');
  76  | 
  77  |   // With today's date it belongs to the last 7 days.
  78  |   await row(page, name).getByTitle('Edit this archived record').click();
  79  |   await page.getByRole('button', { name: /^Date:/ }).click();
  80  |   await calendar.getByRole('button', { name: 'Today' }).click();
  81  |   await page.getByRole('button', { name: 'Save Expense' }).click();
  82  |   await expect(page.getByText('Moved out of the Archive, now under 7 days')).toBeVisible();
  83  |   await expect(row(page, name)).toHaveCount(0);
  84  |   await tab(page, /^7 days/).click();
> 85  |   await expect(row(page, name)).toBeVisible();
      |                                 ^ Error: expect(locator).toBeVisible() failed
  86  |   await page.reload();
  87  |   await row(page, name).hover();
  88  |   await row(page, name).getByRole('button').click();
  89  |   await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  90  |   await expect(row(page, name)).toHaveCount(0);
  91  | });
  92  | 
  93  | test('every button of a loan opens its window', async ({ page }) => {
  94  |   const person = `E2E person ${Date.now()}`;
  95  |   await page.goto('/daily-expenses?tab=loans');
  96  |   await page.getByRole('button', { name: 'Add Debt / Loan' }).click();
  97  |   await expect(page.getByRole('heading', { name: 'Add Debt / Loan Record' })).toBeVisible();
  98  |   const form = page.locator('#loan-form');
  99  |   await form.locator('input[type="text"]').first().fill(person);
  100 |   await form.locator('input[type="number"]').first().fill('1000');
  101 |   await page.locator('button[form="loan-form"]').click();
  102 |   await expect(row(page, person)).toBeVisible();
  103 | 
  104 |   const close = async (title: string | RegExp) => {
  105 |     const heading = page.getByRole('heading', { name: title });
  106 |     await expect(heading).toBeVisible();
  107 |     await page.mouse.click(5, 5);
  108 |     await expect(heading).toHaveCount(0);
  109 |   };
  110 |   await row(page, person).getByTitle('Edit Record').click();
  111 |   await close('Edit Debt / Loan Record');
  112 |   await row(page, person).getByRole('button', { name: 'Collect' }).click();
  113 |   await close('Record Collected Amount');
  114 |   await row(page, person).getByTitle('View Installment History').click();
  115 |   await close('Installment Payment Logs');
  116 |   await row(page, person).getByTitle('Delete Record').click();
  117 |   await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  118 |   await expect(row(page, person)).toHaveCount(0);
  119 | });
  120 | 
```