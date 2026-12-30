# SmartSpend · Smart Expense Tracker

**[Open the live demo](https://smartspend-v3-preview.outeranole1024.chatgpt.site/)** · [Ask Smart AI](https://smartspend-v3-preview.outeranole1024.chatgpt.site/#assistant) · [Explore the web source](web/) · [Technical guide](web/README.md)

SmartSpend helps people see where their money went and spot potential budget overruns. The demo opens with six months of example records. No account or installation is required.

[![SmartSpend dashboard with monthly totals, a six-month cash flow chart and spending by category](docs/overview.jpg)](https://smartspend-v3-preview.outeranole1024.chatgpt.site/)

## Try it in one minute

1. Open [Smart AI](https://smartspend-v3-preview.outeranole1024.chatgpt.site/#assistant) and choose **How much did I spend on food last month?** The reply shows the total and how many transactions it used.
2. Choose **Predict next month expenses**. Compare the estimate with the historical spending range.
3. Open [Budgets](https://smartspend-v3-preview.outeranole1024.chatgpt.site/#budgets), add an expense under an existing category and watch the remaining budget change. You can reload the example data from **Settings & data**.

[![Smart AI responding to a question about food spending, alongside the monthly forecast](docs/assistant.jpg)](https://smartspend-v3-preview.outeranole1024.chatgpt.site/#assistant)

## How it works

| User need | Implementation |
| --- | --- |
| Keep totals consistent | [Integer-paise accounting and CSV validation](web/core.js) keep money calculations independent of display formatting. |
| Categorize a purchase | [Naive Bayes suggestions](web/smart.js) learn from descriptions in the active workspace and fall back to keyword matching. Users review suggestions before saving. |
| Ask about recorded expenses | [Intent rules and TF-IDF similarity](web/intelligence.js) select a supported calculation. The assistant is read-only and has a limited vocabulary. |
| Check a possible overspend | Category history and month-to-date spending inform budget projections. Median absolute deviation and duplicate checks flag records for review. |
| Avoid overwriting a newer edit | The [local SQLite server](web/database.cjs) checks workspace revisions and rejects stale saves. |

## Choose an edition

- **[Browser demo](https://smartspend-v3-preview.outeranole1024.chatgpt.site/)** — JavaScript, HTML and CSS. Data stays in the current browser. Use sample records. Changing the demo in your browser has no effect on other visitors.
- **[Local web app](web/README.md)** — Node.js 24+, SQLite accounts, session management and optional Tesseract photo OCR. Paste receipt text in either web edition.
- **[Java desktop app](#desktop-setup)** — Swing, MySQL and MVC, with PDF, Excel, CSV and text exports. Transfer transactions between editions via CSV.

### Run and test the web app

```sh
git clone https://github.com/sangampandey21/smart-expense-tracker.git
cd smart-expense-tracker/web
npm test
npm start
```

Open [127.0.0.1:8000](http://127.0.0.1:8000). The web app has no npm package dependencies. The [34 automated tests](web/tests/) cover calculations, imports, forecasts, assistant responses, UI events and HTTP/SQLite account isolation.

**Scope.** Forecasting requires at least three completed months with recorded expenses. The estimates have not been validated against real-world spending. Flags prompt a manual check. The app does not connect to banks or initiate payments. The optional account server is designed for local use only.

## Desktop setup

1. Install a JDK (Java 21 recommended) and MySQL Server. Create a local database with [schema.sql](schema.sql), using an account you control. Grant your own application account read/write access to that database only.
2. Open `Smart Expense Tracker Code/expense-tracker-java-main/expense-tracker-java-main` in IntelliJ IDEA or import the Java project into an IDE.
3. Mark `src` as the source root. Ensure the bundled libraries in `lib/other` and `lib/apache-poi` are on the classpath. Exclude redundant versions if your IDE reports conflicting libraries.
4. Set the environment variables `EXPENSE_DB_URL`, `EXPENSE_DB_USER` and `EXPENSE_DB_PASSWORD` in your IDE's run configuration. The example defaults target a local `expense_tracker` database. Never commit real credentials.
5. Build the **source** and run `com.expenseTracker.main.Main`. Use a sample account and transactions for demonstrations.

This desktop application is not a hosted web demo. A running MySQL instance and graphical desktop are required; a clean end-to-end run is still to be verified on a machine with both.

## Database

The [schema.sql](schema.sql) file defines the two tables expected by the repository code. It creates tables if they do not exist; it does not delete existing data. The committed config files contain placeholders rather than real passwords.

## Research

Research paper: “Smart Expenses Tracker: Manage Expense Smartly” — ICTIS 2026, Thailand (as supplied by the project author).

**Stack:** Java · Swing · MySQL · jBCrypt · iText · Apache POI.
