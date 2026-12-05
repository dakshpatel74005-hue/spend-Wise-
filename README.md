# SpendWise — Monthly Expense Tracker & Savings Insights

A modern, responsive web application for tracking monthly expenses, identifying top spending categories, and calculating month-end savings using a persistent local database (`IndexedDB`).

## Key Features
- **User Authentication**: Account registration, login, logout, salted SHA-256 password hashing, and persistent sessions.
- **Local Database (`IndexedDB`)**: All user accounts, monthly budgets, and expense records are stored locally in the browser's `SpendWiseLocalDB` (`users`, `expenses`, `budgets` object stores) with JSON backup export/import.
- **Monthly Dashboard**:
  - KPI cards for Monthly Income, Total Spent (with budget progress bar), Net Savings, and Savings Rate (%).
  - Month-End Highlights: **Spent Most On**, **Biggest Single Expense**, and **Savings Goal Status**.
  - Interactive **Category Donut Chart** and **Daily Spending Trend Bar Chart**.
- **Expenses Ledger**: Add, edit, delete, search, filter by category/payment method, and sort transactions.
- **Month-End Report**: Printable/PDF-ready summary with category rankings, payment method breakdown, personalized insights, and CSV export.
- **Responsive Design & Dark Mode**: Adapts seamlessly across desktop, tablet, and mobile screens with a dedicated mobile bottom navigation bar.

## How to Run
1. **Option 1 (One-Click Local Server on Windows)**: Double-click `start.bat` — it launches a local web server at `http://localhost:8080/` and opens your browser.
2. **Option 2 (Direct File)**: Open `index.html` directly in any modern browser (Chrome, Edge, Firefox).

## Project Structure
- `index.html` — Application shell, Auth screen, Dashboard, Ledger, Report, Settings, and Expense modal
- `css/styles.css` — Responsive design system (Light/Dark themes, mobile/tablet/desktop layouts, print stylesheet)
- `js/db.js` — Local `IndexedDB` database wrapper (`SpendWiseLocalDB`)
- `js/auth.js` — Registration, login, logout, and session management
- `js/charts.js` — Interactive SVG Donut and Daily Trend charts
- `js/demo.js` — Categories, icons, and sample expense generator
- `js/app.js` — Main UI controller, month-end analytics, and CSV/JSON export
- `start-server.ps1` / `start.bat` — Zero-dependency local HTTP server for Windows
