# Smart Expense Tracker — Web Edition

A responsive, local-first companion to the original Java Swing + MySQL project. The desktop version and its database schema are unchanged. The browser edition can import its transaction CSV exports.

## Quick start

Requires Node.js 20 or newer for the recommended local static server. There are no package dependencies or API keys.

```bash
cd web
npm start
```

Open **http://127.0.0.1:8000** in a browser. The first launch contains clearly labeled sample data generated around the current month. Choose **Start with your own records** to clear the sample workspace. The four app files (`index.html`, `styles.css`, `core.js`, `app.js`) can also be hosted together in any static-site deployment.

## Features

- Responsive dark and light dashboard with monthly income, expenses, net and cumulative recorded balance.
- Six-month cash-flow chart and category spending breakdown.
- Create, edit, delete, search, sort and filter income or expenses.
- Monthly category budgets with utilization, remaining amount and over-limit indicators.
- Savings goals with target dates and manually tracked contributions (separate from account balance).
- Weekly, monthly and yearly recurring schedules, including month-end dates. Mark a due item as recorded to create a transaction and advance its next date; no automatic financial transactions.
- Rule-based insights derived from spending categories, the prior month, budgets and recurring items. No AI model is claimed.
- Desktop-compatible CSV import and CSV exports; identical imported rows are skipped, and malformed files are rejected without partial changes.
- JSON backup and validated restore of all records, budgets, goals, schedules and preferences.
- Browser-local storage, no third-party tracking or external dependencies.
- Money is calculated in integer paise rather than floating-point rupees.

### Importing desktop data

Export a CSV from the Java edition (columns: `amount,date,type,category,description`). In the Web Edition, clear the sample data, then select **Transactions → Import CSV**. Verify the preview count before confirming. Dates must be `YYYY-MM-DD` and amounts positive, with up to two decimal places. Both `Income` and `Expense` are accepted regardless of case.

The editions don't automatically synchronize. CSV exports are spreadsheet-friendly (formula-like labels are escaped); a JSON backup preserves the exact browser data.

## Architecture

| File | Purpose |
| --- | --- |
| `index.html` | Accessible layout, modal form, navigation |
| `styles.css` | Responsive design, themes, charts and components |
| `core.js` | Pure transaction, budget, savings, date, CSV, validation and calculation functions |
| `app.js` | Rendering, event handlers, local storage, forms and import/export |
| `serve.cjs` | Local-only HTTP static server |
| `tests/` | Model and interaction-harness tests |

## Testing

```bash
npm test
```

The test suite covers exact money math, month boundaries, budget calculations, filters, CSV parsing/validation, recurring date logic, backups, routes, forms and state changes. The UI smoke tests use a simulated DOM event harness, not a real browser. Real desktop/mobile visual and end-to-end browser testing remains to be completed.

## Data and scope

This is a **browser-local portfolio demonstration**, not a secure production banking application. It does not have web accounts, encrypted storage, server-side persistence, external payments or bank synchronization. Data remains in the browser's localStorage, which can be removed or accessed by other users of the same browser profile. Use illustrative data on shared/public devices and download backups. The separate desktop app still supports the original Java/MySQL workflows and report formats.

## Next iterations

A server-backed web edition could add authenticated API accounts, database persistence, cloud sync, optional receipt scanning and AI classification. Those are future improvements, not implemented claims.
