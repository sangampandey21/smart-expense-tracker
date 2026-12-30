# Smart Expense Tracker

## New: SmartSpend Web Edition (v4 — Smart AI)

A responsive, local-first and SQLite-backed web companion with account registration and login, per-account database records, optional local receipt OCR, learned category suggestions, private natural-language expense assistant, statistical expense predictions, anomaly and duplicate flags, predictive budget alerts, monthly reports, transaction search/editing, category budgets, savings goals, recurring schedules, charts, CSV import/export and JSON backups. The original Java/MySQL desktop version below remains unchanged.

Run the web edition locally with Node.js 24 or newer: `cd web`, then `npm start`, and open `http://127.0.0.1:8000`. See [Web Edition documentation](web/README.md) for features, setup, testing and local-only privacy/security scope.

---

A Java Swing desktop application for personal finance, built around MVC and a MySQL database. Features bcrypt password hashing, income/expense CRUD, balance calculations, categorization and PDF, XLSX, CSV and TXT report exports.

## Local setup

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
