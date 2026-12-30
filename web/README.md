# Smart Expense Tracker — SmartSpend Web Edition (v4)

A responsive, local-first companion to the original Java Swing + MySQL project, with an optional local SQLite account server. The desktop version and its database schema are unchanged. Browser and account workspaces can import desktop transaction CSV exports.

[Open the interactive demo](https://smartspend-v3-preview.outeranole1024.chatgpt.site/) · [Ask about the sample records](https://smartspend-v3-preview.outeranole1024.chatgpt.site/#assistant)

## Quick start

Use **Node.js 24 or newer**, which provides the SQLite module. There are no npm package dependencies or API keys.

```bash
cd web
npm start
```

Open **http://127.0.0.1:8000** in a browser. The first launch contains clearly labeled sample data generated around the current month. Choose **Start fresh** to clear the offline sample workspace, or **Sign in / Register** to create an initially empty SQLite-backed workspace. Account data and offline browser data remain separate. Import a JSON backup or desktop CSV into the desired workspace to migrate records deliberately.

### Receipt scanning

Paste receipt text in the **Read receipt** dialog, or install the optional **Tesseract OCR** command-line engine with English language data available on PATH on the computer running the local server. Restart the server; if Tesseract is available, the dialog shows an image selector. Use PNG or JPEG images up to 5 MB (18 megapixels maximum). Recognition runs on that computer and temporary images are deleted. The displayed amount, date and merchant are guesses that must be reviewed before saving.

### Static demo

To run without Node or account mode, add `data-demo` to the opening `<html>` tag and host the following files together: `index.html`, `styles.css`, `core.js`, `smart.js`, `intelligence.js`, `app.js`, `account.js`. The static build supports browser-local data, receipt text parsing, classifier, exports and all dashboard views. It does **not** support server accounts or photo OCR.

## Smart AI assistant (v4)

Open **Smart AI** in the sidebar. Ask questions such as “How much did I spend on food last month?”, “Predict next month expenses”, “Am I within budget?”, “Any unusual expenses?”, “Where can I save money?” or “What bills are due?”

- **Natural-language intent detection:** explicit rules plus a small TF-IDF / cosine-similarity text classifier trained on example questions; unknown intents return supported capabilities rather than inventing facts. The answer generator reads the active workspace, uses exact integer-paise totals, and does not execute transactions.
- **Next-month spending prediction:** recency-weighted average of up to six completed months that contain expense records, at least three needed. Missing months are excluded; observed min/max is a historical range, not a confidence interval. Future-dated records and incomplete current months are excluded from the historical model.
- **Budget risk forecasting:** blends historical category totals with current-month spending pace after seven days, when at least two observed prior category months exist. Flags actual limit/near-limit and predicted breach conditions.
- **Unusual spending:** category-specific median and median absolute deviation (MAD), with minimum four historical category transactions and conservative thresholds; exact normalized same-day duplicate candidates. Flags are review suggestions, not evidence of fraud.
- **Savings and bills:** a hypothetical 10% reduction in one recorded discretionary category, remaining goal contributions, and upcoming recurring expenses.
- Everything runs in the browser, even in the hosted demo. Data is not sent to an LLM, no external API key is needed, and chat is ephemeral and cleared on workspace changes. This is an explainable, limited-scope assistant, not ChatGPT or generative AI; models are not validated for real-world forecasting accuracy.

## Features

- Responsive dark and light dashboard with monthly income, expenses, net and cumulative recorded balance.
- Six-month cash-flow chart and category spending breakdown.
- Create, edit, delete, search, sort and filter income or expenses.
- Monthly budgets with utilization, remaining amount and over-limit indicators.
- Savings goals with target dates and manually tracked contributions (separate from balance).
- Weekly, monthly and yearly recurring schedules, including month-end dates. Record due items manually; no automatic payments.
- Calculated spending insights, prior-month comparisons and budget alerts.
- **Local category suggestions:** simple multinomial Naive Bayes text classification based on matching descriptions in the current workspace, with keyword fallback. Suggestions are optional; this is not an LLM or external AI service.
- **Receipt review:** local Tesseract photo OCR (optional), or pasted text. Extract candidate total, date, merchant and category. User confirms the transaction.
- **Reporting:** monthly report with category totals, comparison metrics and printable transaction details; print/save PDF using the browser and export monthly summary CSV.
- Desktop-compatible transaction CSV import/export, duplicate detection, JSON backup and validated restore.
- Integer-paise calculations and robust date validation.
- **Account mode:** SQLite relational tables for users, sessions, transaction records, budgets, goals and recurring schedules. Salted scrypt password hashes, random opaque session tokens stored as hashes, HttpOnly SameSite cookies, origin checks, rate limits and per-user queries. Revision checks reject conflicting changes across tabs. Server binds to loopback only.

## Importing desktop data

Export a CSV from the Java edition (columns: `amount,date,type,category,description`). Select **Transactions → Import CSV**. Verify the preview count before confirming. Dates must be `YYYY-MM-DD` and amounts positive, with up to two decimal places. Both `Income` and `Expense` are accepted regardless of case.

The editions don't automatically synchronize. CSV exports are spreadsheet-friendly (formula-like labels are escaped); a JSON backup preserves the exact workspace data.

## Architecture

| File | Purpose |
| --- | --- |
| `index.html`, `styles.css` | Responsive layout, accessibility-conscious forms, print styling |
| `core.js` | Pure money, date, CSV, budget, goal and calculation functions |
| `smart.js` | Local category classifier and receipt-text parser |
| `intelligence.js` | Local intent classification, weighted forecasting, robust anomaly detection, personalized answer generation |
| `app.js` | Dashboard rendering, local persistence and optional account persistence adapter |
| `account.js` | Account sign-in, revision-aware API client, receipt UI |
| `serve.cjs` | Loopback HTTP API and static server |
| `database.cjs` | SQLite tables, password hashing, session and account-data isolation |
| `ocr.cjs` | Optional local OCR with image-size/type validation and temporary cleanup |
| `tests/` | Model, real HTTP/SQLite integration, classifier, receipt and UI event-harness tests |

### API (local)

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/status` | Account/OCR capabilities |
| POST | `/api/register`, `/api/login`, `/api/logout` | Account session management |
| GET | `/api/session` | Current account status |
| GET / PUT | `/api/workspace` | Read or replace authenticated workspace using revision |
| POST | `/api/ocr` | Read validated receipt PNG/JPEG |

## Testing

```bash
npm test
```

34 automated tests cover exact money math, month boundaries, budget calculations, filters, CSV parsing/validation, recurring date logic, backups, local classifier, receipt parser, image validation, prediction, anomaly detection, budget risk, intent routing, grounded answers, and simulated UI events; real HTTP tests verify registration, passwords, account isolation, SQLite persistence after a server restart, session expiry by logout, stale revisions and origin checks. A synthetic printed receipt was also processed through the actual OCR endpoint during development.

The UI tests use a simulated DOM event harness rather than a real browser. A desktop browser check covered the sample dashboard and a category question in Smart AI. Full mobile device review and externally hosted account deployment remain outside this iteration.

## Data and security scope

The default server listens on `127.0.0.1` and creates `web/data/smartspend.sqlite` locally (ignored by Git). A custom database location can be provided with `SMARTSPEND_DB_PATH`. The offline workspace lives in browser localStorage. Do not use this development server for public production accounts: data is not encrypted at rest, local HTTP is not HTTPS, there is no account recovery, cloud backup/sync or independent security audit. Use illustrative records and protect local backups. No banking or payment services are connected. There is no automatic transfer of data between browser, account and Java editions.

## Future iterations

Production deployment requires HTTPS, hardened multi-user hosting, migration/versioning, account recovery and independent security review. Cloud sync, real bank integration and production ML/LLM services remain separate future enhancements.
