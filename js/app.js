/**
 * app.js — Main UI Controller & Month-End Analytics Engine for SpendWise
 */
(function (global) {
  'use strict';

  const SpendWise = (global.SpendWise = global.SpendWise || {});
  const THEME_KEY = 'spendwise_theme_v1';

  const state = {
    user: null,
    currentView: 'overview',
    monthKey: getTodayMonthKey(),
    expenses: [],
    budget: null,
  };

  function getTodayMonthKey() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }

  function getTodayDate() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatMonthName(monthKey) {
    const [y, m] = monthKey.split('-').map(Number);
    const date = new Date(y, m - 1, 1);
    return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }

  function shiftMonth(monthKey, delta) {
    const [y, m] = monthKey.split('-').map(Number);
    const date = new Date(y, m - 1 + delta, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }

  function formatMoney(amount, currency) {
    const cur = currency || (state.user && state.user.currency) || '₹';
    const num = Number(amount) || 0;
    const sign = num < 0 ? '-' : '';
    const abs = Math.abs(num);
    return `${sign}${cur}${abs.toLocaleString('en-IN', {
      minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    })}`;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3200);
  }

  // ==================== THEME ====================
  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY) || 'light';
    applyTheme(saved);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
    const btn = document.getElementById('theme-toggle-btn');
    if (btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
  }

  // ==================== ANALYTICS ====================
  function computeAnalytics() {
    const expenses = state.expenses || [];
    const budget = state.budget || {
      monthlyIncome: state.user.defaultIncome || 50000,
      monthlyBudget: state.user.defaultBudget || 37500,
      savingsGoal: state.user.defaultSavingsGoal || 12500,
    };

    const totalSpent = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const income = Number(budget.monthlyIncome) || 0;
    const spendingBudget = Number(budget.monthlyBudget) || 0;
    const savingsGoal = Number(budget.savingsGoal) || 0;
    const netSavings = income - totalSpent;
    const savingsRate = income > 0 ? (netSavings / income) * 100 : 0;
    const budgetUsedPct = spendingBudget > 0 ? (totalSpent / spendingBudget) * 100 : 0;

    // Group by category
    const catMap = new Map();
    expenses.forEach((e) => {
      const prev = catMap.get(e.category) || 0;
      catMap.set(e.category, prev + (Number(e.amount) || 0));
    });

    const categoryTotals = Array.from(catMap.entries())
      .map(([category, total]) => {
        const meta = SpendWise.getCategoryMeta(category);
        return {
          category,
          total,
          icon: meta.icon,
          color: meta.color,
          pct: totalSpent > 0 ? (total / totalSpent) * 100 : 0,
        };
      })
      .sort((a, b) => b.total - a.total);

    // Group by payment method
    const payMap = new Map();
    expenses.forEach((e) => {
      const method = e.paymentMethod || 'UPI';
      payMap.set(method, (payMap.get(method) || 0) + (Number(e.amount) || 0));
    });
    const paymentTotals = Array.from(payMap.entries())
      .map(([method, total]) => ({
        method,
        total,
        pct: totalSpent > 0 ? (total / totalSpent) * 100 : 0,
      }))
      .sort((a, b) => b.total - a.total);

    // Biggest single expense
    let biggestExpense = null;
    expenses.forEach((e) => {
      if (!biggestExpense || Number(e.amount) > Number(biggestExpense.amount)) {
        biggestExpense = e;
      }
    });

    const [year, month] = state.monthKey.split('-').map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    const dailyAverage = totalSpent / daysInMonth;

    return {
      income,
      spendingBudget,
      savingsGoal,
      totalSpent,
      netSavings,
      savingsRate,
      budgetUsedPct,
      categoryTotals,
      paymentTotals,
      topCategory: categoryTotals[0] || null,
      biggestExpense,
      dailyAverage,
      daysInMonth,
      txCount: expenses.length,
    };
  }

  // ==================== DATA LOADING ====================
  async function loadMonthData() {
    if (!state.user) return;
    const [expenses, budget] = await Promise.all([
      SpendWise.DB.getExpensesByUserAndMonth(state.user.id, state.monthKey),
      SpendWise.DB.getBudget(state.user.id, state.monthKey),
    ]);
    state.expenses = expenses;
    state.budget = budget || {
      monthlyIncome: state.user.defaultIncome || 50000,
      monthlyBudget: state.user.defaultBudget || 37500,
      savingsGoal: state.user.defaultSavingsGoal || 12500,
    };
    renderAll();
  }

  // ==================== RENDERING ====================
  function renderAll() {
    document.getElementById('month-input').value = state.monthKey;
    document.getElementById('modal-currency').textContent = state.user.currency;

    renderOverview();
    renderExpensesLedger();
    renderMonthEndReport();
    renderSettings();
  }

  function renderOverview() {
    const a = computeAnalytics();
    const cur = state.user.currency;

    // KPIs
    document.getElementById('kpi-income').textContent = formatMoney(a.income, cur);
    document.getElementById('kpi-income-foot').textContent = `Budget: ${formatMoney(a.spendingBudget, cur)}`;

    document.getElementById('kpi-spent').textContent = formatMoney(a.totalSpent, cur);
    const budgetBadge = document.getElementById('kpi-budget-badge');
    const budgetBar = document.getElementById('kpi-budget-bar');
    const pctRounded = Math.round(a.budgetUsedPct);
    budgetBadge.textContent = `${pctRounded}% of budget`;
    budgetBadge.className = 'kpi-badge ' + (pctRounded > 100 ? 'kpi-badge-danger' : pctRounded > 80 ? 'kpi-badge-warning' : 'kpi-badge-success');
    budgetBar.style.width = `${Math.min(100, pctRounded)}%`;
    budgetBar.style.background = pctRounded > 100 ? 'var(--danger)' : pctRounded > 80 ? 'var(--warning)' : 'var(--primary)';

    document.getElementById('kpi-savings').textContent = formatMoney(a.netSavings, cur);
    const savBadge = document.getElementById('kpi-savings-badge');
    if (a.netSavings >= a.savingsGoal) {
      savBadge.textContent = 'Goal Met';
      savBadge.className = 'kpi-badge kpi-badge-success';
    } else if (a.netSavings >= 0) {
      savBadge.textContent = 'Positive';
      savBadge.className = 'kpi-badge kpi-badge-info';
    } else {
      savBadge.textContent = 'Overspent';
      savBadge.className = 'kpi-badge kpi-badge-danger';
    }
    document.getElementById('kpi-savings-foot').textContent =
      a.netSavings >= 0 ? 'Saved from monthly income' : 'Exceeded monthly income';

    document.getElementById('kpi-rate').textContent = `${a.savingsRate.toFixed(1)}%`;
    const goalPct = a.income > 0 ? Math.round((a.savingsGoal / a.income) * 100) : 0;
    document.getElementById('kpi-goal-badge').textContent = `Goal: ${goalPct}%`;
    document.getElementById('kpi-tx-count').textContent = `${a.txCount} transaction${a.txCount === 1 ? '' : 's'} in ${formatMonthName(state.monthKey)}`;

    // Highlights
    if (a.topCategory) {
      document.getElementById('hl-top-category').textContent = `${a.topCategory.icon} ${a.topCategory.category}`;
      document.getElementById('hl-top-category-sub').textContent = `${formatMoney(a.topCategory.total, cur)} (${a.topCategory.pct.toFixed(1)}% of total spend)`;
    } else {
      document.getElementById('hl-top-category').textContent = '—';
      document.getElementById('hl-top-category-sub').textContent = 'No expenses recorded yet';
    }

    if (a.biggestExpense) {
      document.getElementById('hl-biggest-exp').textContent = `${a.biggestExpense.title} (${formatMoney(a.biggestExpense.amount, cur)})`;
      document.getElementById('hl-biggest-exp-sub').textContent = `${a.biggestExpense.category} • ${a.biggestExpense.date}`;
    } else {
      document.getElementById('hl-biggest-exp').textContent = '—';
      document.getElementById('hl-biggest-exp-sub').textContent = 'Add an expense to track';
    }

    const diffGoal = a.netSavings - a.savingsGoal;
    if (a.netSavings >= a.savingsGoal) {
      document.getElementById('hl-goal-status').textContent = `Ahead by ${formatMoney(diffGoal, cur)}`;
      document.getElementById('hl-goal-sub').textContent = `Target: ${formatMoney(a.savingsGoal, cur)} saved`;
    } else {
      document.getElementById('hl-goal-status').textContent = `${formatMoney(Math.abs(diffGoal), cur)} short of goal`;
      document.getElementById('hl-goal-sub').textContent = `Target: ${formatMoney(a.savingsGoal, cur)}`;
    }

    // Charts
    SpendWise.Charts.renderDonutChart(
      document.getElementById('donut-chart-container'),
      a.categoryTotals,
      a.totalSpent,
      cur
    );
    SpendWise.Charts.renderDailyChart(
      document.getElementById('daily-chart-container'),
      state.expenses,
      state.monthKey,
      cur
    );

    // Recent Expenses (top 5)
    const recentContainer = document.getElementById('recent-expenses-list');
    const recent = state.expenses.slice(0, 5);
    if (!recent.length) {
      recentContainer.innerHTML = `
        <div class="empty-state">
          <p>No expenses for <strong>${escapeHtml(formatMonthName(state.monthKey))}</strong> yet.</p>
          <p>Click <strong>+ Add Expense</strong> or <strong>Load Sample Data</strong> to explore!</p>
        </div>`;
    } else {
      recentContainer.innerHTML = recent
        .map((exp) => {
          const meta = SpendWise.getCategoryMeta(exp.category);
          return `
            <div class="recent-item">
              <div class="recent-left">
                <span class="cat-pill-icon" style="background:${meta.color}20">${meta.icon}</span>
                <div>
                  <div class="recent-title">${escapeHtml(exp.title)}</div>
                  <div class="recent-meta">${escapeHtml(exp.category)} • ${escapeHtml(exp.date)} • ${escapeHtml(exp.paymentMethod)}</div>
                </div>
              </div>
              <div class="recent-amount">-${escapeHtml(formatMoney(exp.amount, cur))}</div>
            </div>`;
        })
        .join('');
    }
  }

  function renderExpensesLedger() {
    const search = (document.getElementById('filter-search').value || '').trim().toLowerCase();
    const catFilter = document.getElementById('filter-category').value;
    const payFilter = document.getElementById('filter-payment').value;
    const sortBy = document.getElementById('filter-sort').value;

    let filtered = state.expenses.filter((e) => {
      if (catFilter !== 'ALL' && e.category !== catFilter) return false;
      if (payFilter !== 'ALL' && e.paymentMethod !== payFilter) return false;
      if (search) {
        const hay = `${e.title} ${e.notes || ''} ${e.category}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sortBy === 'date-asc') return a.date.localeCompare(b.date);
      if (sortBy === 'amount-desc') return Number(b.amount) - Number(a.amount);
      if (sortBy === 'amount-asc') return Number(a.amount) - Number(b.amount);
      return b.date.localeCompare(a.date) || b.createdAt - a.createdAt;
    });

    const cur = state.user.currency;
    const filteredTotal = filtered.reduce((s, e) => s + Number(e.amount), 0);
    document.getElementById('ledger-summary').innerHTML = `
      <span>Showing <strong>${filtered.length}</strong> of ${state.expenses.length} expenses</span>
      <span>Filtered Total: <strong>${escapeHtml(formatMoney(filteredTotal, cur))}</strong></span>
    `;

    const tbody = document.getElementById('expenses-table-body');
    const mobileCards = document.getElementById('expenses-mobile-cards');

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-state">No matching expenses found for this month.</td></tr>`;
      mobileCards.innerHTML = `<div class="empty-state">No matching expenses found for this month.</div>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((exp) => {
        const meta = SpendWise.getCategoryMeta(exp.category);
        return `
          <tr>
            <td>${escapeHtml(exp.date)}</td>
            <td>
              <strong>${escapeHtml(exp.title)}</strong>
              ${exp.notes ? `<div class="recent-meta">${escapeHtml(exp.notes)}</div>` : ''}
            </td>
            <td><span class="cat-tag">${meta.icon} ${escapeHtml(exp.category)}</span></td>
            <td>${escapeHtml(exp.paymentMethod)}</td>
            <td class="text-right"><strong>${escapeHtml(formatMoney(exp.amount, cur))}</strong></td>
            <td class="text-right">
              <button type="button" class="btn btn-ghost btn-sm" data-edit-id="${exp.id}">Edit</button>
              <button type="button" class="btn btn-ghost btn-sm" data-delete-id="${exp.id}" style="color:var(--danger)">Delete</button>
            </td>
          </tr>`;
      })
      .join('');

    mobileCards.innerHTML = filtered
      .map((exp) => {
        const meta = SpendWise.getCategoryMeta(exp.category);
        return `
          <div class="mobile-exp-card">
            <div class="mobile-exp-top">
              <div>
                <strong>${escapeHtml(exp.title)}</strong>
                <div class="recent-meta">${meta.icon} ${escapeHtml(exp.category)} • ${escapeHtml(exp.date)}</div>
              </div>
              <strong>${escapeHtml(formatMoney(exp.amount, cur))}</strong>
            </div>
            <div class="mobile-exp-actions">
              <span class="recent-meta">${escapeHtml(exp.paymentMethod)}</span>
              <div>
                <button type="button" class="btn btn-ghost btn-sm" data-edit-id="${exp.id}">Edit</button>
                <button type="button" class="btn btn-ghost btn-sm" data-delete-id="${exp.id}" style="color:var(--danger)">Delete</button>
              </div>
            </div>
          </div>`;
      })
      .join('');
  }

  function renderMonthEndReport() {
    const a = computeAnalytics();
    const cur = state.user.currency;
    const monthTitle = formatMonthName(state.monthKey);
    const container = document.getElementById('month-end-report-content');

    const topCatText = a.topCategory
      ? `You spent the most on <strong>${a.topCategory.icon} ${escapeHtml(a.topCategory.category)}</strong> (${formatMoney(a.topCategory.total, cur)}, which is ${a.topCategory.pct.toFixed(1)}% of your total expenses).`
      : 'No expenses have been logged for this month yet.';

    const savingsVerdict =
      a.netSavings >= a.savingsGoal
        ? `Great job! You saved <strong>${formatMoney(a.netSavings, cur)}</strong> (${a.savingsRate.toFixed(1)}% of income), beating your savings goal of ${formatMoney(a.savingsGoal, cur)}.`
        : a.netSavings >= 0
        ? `You saved <strong>${formatMoney(a.netSavings, cur)}</strong> (${a.savingsRate.toFixed(1)}% of income), which is ${formatMoney(a.savingsGoal - a.netSavings, cur)} shy of your ${formatMoney(a.savingsGoal, cur)} goal.`
        : `Alert: You overspent your monthly income by <strong>${formatMoney(Math.abs(a.netSavings), cur)}</strong>.`;

    const rankHtml = a.categoryTotals.length
      ? a.categoryTotals
          .map(
            (c) => `
          <div class="rank-item">
            <div class="rank-item-head">
              <span>${c.icon} <strong>${escapeHtml(c.category)}</strong></span>
              <span><strong>${escapeHtml(formatMoney(c.total, cur))}</strong> (${c.pct.toFixed(1)}%)</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${c.pct.toFixed(1)}%; background:${c.color}"></div>
            </div>
          </div>`
          )
          .join('')
      : '<p class="empty-state">No category data for this month.</p>';

    const payHtml = a.paymentTotals.length
      ? a.paymentTotals
          .map(
            (p) => `
          <div class="rank-item">
            <div class="rank-item-head">
              <span><strong>${escapeHtml(p.method)}</strong></span>
              <span><strong>${escapeHtml(formatMoney(p.total, cur))}</strong> (${p.pct.toFixed(1)}%)</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${p.pct.toFixed(1)}%"></div>
            </div>
          </div>`
          )
          .join('')
      : '<p class="empty-state">No payment method data yet.</p>';

    const insights = [];
    if (a.topCategory) {
      insights.push({
        cls: a.topCategory.pct > 45 ? 'warn' : 'good',
        text: `<strong>Top Spending Area:</strong> ${a.topCategory.category} accounts for ${a.topCategory.pct.toFixed(1)}% of your monthly spending (${formatMoney(a.topCategory.total, cur)}).`,
      });
    }
    insights.push({
      cls: a.netSavings >= a.savingsGoal ? 'good' : a.netSavings >= 0 ? 'warn' : 'bad',
      text: `<strong>Savings Summary:</strong> ${savingsVerdict}`,
    });
    if (a.txCount > 0) {
      insights.push({
        cls: 'good',
        text: `<strong>Daily Burn Rate:</strong> On average, you spent <strong>${formatMoney(a.dailyAverage, cur)}</strong> per day across ${a.daysInMonth} days.`,
      });
    }
    if (a.spendingBudget > 0) {
      const remBudget = a.spendingBudget - a.totalSpent;
      insights.push({
        cls: remBudget >= 0 ? 'good' : 'bad',
        text:
          remBudget >= 0
            ? `<strong>Budget Discipline:</strong> You stayed <strong>${formatMoney(remBudget, cur)}</strong> under your ${formatMoney(a.spendingBudget, cur)} spending budget.`
            : `<strong>Budget Overrun:</strong> You exceeded your ${formatMoney(a.spendingBudget, cur)} spending budget by <strong>${formatMoney(Math.abs(remBudget), cur)}</strong>.`,
      });
    }

    container.innerHTML = `
      <div class="report-hero">
        <div>
          <span class="kpi-badge" style="background:rgba(255,255,255,0.2); color:#fff;">Month-End Report • ${escapeHtml(monthTitle)}</span>
          <h2>${escapeHtml(state.user.fullName)}'s Monthly Summary</h2>
          <p>${topCatText}</p>
        </div>
        <div class="report-hero-stats">
          <div class="hero-stat-box">
            <span>Total Income</span>
            <strong>${escapeHtml(formatMoney(a.income, cur))}</strong>
          </div>
          <div class="hero-stat-box">
            <span>Total Spent</span>
            <strong>${escapeHtml(formatMoney(a.totalSpent, cur))}</strong>
          </div>
          <div class="hero-stat-box">
            <span>Net Saved</span>
            <strong>${escapeHtml(formatMoney(a.netSavings, cur))}</strong>
          </div>
          <div class="hero-stat-box">
            <span>Savings Rate</span>
            <strong>${a.savingsRate.toFixed(1)}%</strong>
          </div>
        </div>
      </div>

      <article class="card">
        <div class="card-header">
          <h3>Where You Spent Most</h3>
          <span class="card-subtitle">Ranked by category</span>
        </div>
        <div class="rank-list">${rankHtml}</div>
      </article>

      <article class="card">
        <div class="card-header">
          <h3>Month-End Insights &amp; Verdict</h3>
          <span class="card-subtitle">Actionable takeaways</span>
        </div>
        <ul class="insight-list">
          ${insights.map((i) => `<li class="insight-item ${i.cls}">${i.text}</li>`).join('')}
        </ul>
      </article>

      <article class="card settings-full-card">
        <div class="card-header">
          <h3>Payment Method Breakdown</h3>
          <span class="card-subtitle">How you paid across ${a.txCount} transactions</span>
        </div>
        <div class="rank-list">${payHtml}</div>
      </article>
    `;
  }

  function renderSettings() {
    document.getElementById('settings-month-label').textContent = `Targets for ${formatMonthName(state.monthKey)}`;
    document.getElementById('set-income').value = state.budget ? state.budget.monthlyIncome : state.user.defaultIncome;
    document.getElementById('set-budget').value = state.budget ? state.budget.monthlyBudget : state.user.defaultBudget;
    document.getElementById('set-goal').value = state.budget ? state.budget.savingsGoal : state.user.defaultSavingsGoal;
    document.getElementById('set-fullname').value = state.user.fullName;
    document.getElementById('set-currency').value = state.user.currency;
  }

  // ==================== NAVIGATION & AUTH UI ====================
  function switchView(viewName) {
    state.currentView = viewName;
    document.querySelectorAll('.view-section').forEach((el) => {
      el.hidden = el.id !== `view-${viewName}`;
    });
    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-view') === viewName);
    });

    const titles = {
      overview: ['Overview', 'Your monthly spending & savings snapshot'],
      expenses: ['Expenses Ledger', 'Search, filter, edit, and manage every expense'],
      report: ['Month-End Report', 'What you spent most on & what you saved'],
      settings: ['Settings & Data', 'Manage monthly targets, profile, and local database'],
    };
    const [t, sub] = titles[viewName] || titles.overview;
    document.getElementById('page-title').textContent = t;
    document.getElementById('page-subtitle').textContent = sub;
  }

  function showAppForUser(user) {
    state.user = user;
    document.getElementById('auth-view').hidden = true;
    document.getElementById('app-shell').hidden = false;
    document.getElementById('sidebar-user-name').textContent = user.fullName;
    document.getElementById('sidebar-user-email').textContent = user.email;
    document.getElementById('sidebar-avatar').textContent = user.fullName.charAt(0).toUpperCase();
    switchView('overview');
    loadMonthData();
  }

  function showAuthScreen() {
    state.user = null;
    state.expenses = [];
    document.getElementById('app-shell').hidden = true;
    document.getElementById('auth-view').hidden = false;
    document.getElementById('auth-error').hidden = true;
    document.getElementById('login-form').reset();
    document.getElementById('register-form').reset();
    document.querySelectorAll('[data-auth-tab]').forEach((t) => {
      t.classList.toggle('active', t.getAttribute('data-auth-tab') === 'login');
    });
    document.getElementById('login-form').hidden = false;
    document.getElementById('register-form').hidden = true;
  }

  // ==================== MODAL (ADD / EDIT EXPENSE) ====================
  function openExpenseModal(expense = null) {
    const modal = document.getElementById('expense-modal');
    document.getElementById('modal-title').textContent = expense ? 'Edit Expense' : 'Add Expense';
    document.getElementById('exp-id').value = expense ? expense.id : '';
    document.getElementById('exp-title').value = expense ? expense.title : '';
    document.getElementById('exp-amount').value = expense ? expense.amount : '';
    document.getElementById('exp-date').value = expense
      ? expense.date
      : state.monthKey === getTodayMonthKey()
      ? getTodayDate()
      : `${state.monthKey}-01`;
    document.getElementById('exp-category').value = expense ? expense.category : 'Food & Dining';
    document.getElementById('exp-payment').value = expense ? expense.paymentMethod : 'UPI';
    document.getElementById('exp-notes').value = expense ? expense.notes || '' : '';
    modal.hidden = false;
    document.getElementById('exp-title').focus();
  }

  function closeExpenseModal() {
    document.getElementById('expense-modal').hidden = true;
  }

  function populateDropdowns() {
    const catSelect = document.getElementById('exp-category');
    const filterCat = document.getElementById('filter-category');
    const paySelect = document.getElementById('exp-payment');
    const filterPay = document.getElementById('filter-payment');

    SpendWise.CATEGORIES.forEach((c) => {
      catSelect.add(new Option(`${c.icon} ${c.label}`, c.id));
      filterCat.add(new Option(`${c.icon} ${c.label}`, c.id));
    });

    SpendWise.PAYMENT_METHODS.forEach((m) => {
      paySelect.add(new Option(m, m));
      filterPay.add(new Option(m, m));
    });
  }

  // ==================== EXPORT CSV & JSON ====================
  function exportMonthCsv() {
    if (!state.expenses.length) {
      showToast('No expenses in this month to export.', 'error');
      return;
    }
    const rows = [['Date', 'Title', 'Category', 'Payment Method', 'Amount', 'Notes']];
    state.expenses.forEach((e) => {
      rows.push([
        e.date,
        `"${String(e.title).replace(/"/g, '""')}"`,
        `"${e.category}"`,
        `"${e.paymentMethod}"`,
        e.amount,
        `"${String(e.notes || '').replace(/"/g, '""')}"`,
      ]);
    });
    const csv = rows.map((r) => r.join(',')).join('\n');
    downloadFile(csv, `spendwise-${state.monthKey}.csv`, 'text/csv;charset=utf-8;');
    showToast('Month-end CSV exported!', 'success');
  }

  function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // ==================== EVENT BINDINGS ====================
  function bindEvents() {
    // Auth Tabs
    document.querySelectorAll('[data-auth-tab]').forEach((tab) => {
      tab.addEventListener('click', () => {
        const mode = tab.getAttribute('data-auth-tab');
        document.querySelectorAll('[data-auth-tab]').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        document.getElementById('login-form').hidden = mode !== 'login';
        document.getElementById('register-form').hidden = mode !== 'register';
        document.getElementById('auth-error').hidden = true;
      });
    });

    // Login Submit
    document.getElementById('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('auth-error');
      errBox.hidden = true;
      try {
        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-password').value;
        const user = await SpendWise.Auth.login(email, password);
        showToast(`Welcome back, ${user.fullName}!`, 'success');
        showAppForUser(user);
      } catch (err) {
        errBox.textContent = err.message;
        errBox.hidden = false;
      }
    });

    // Register Submit
    document.getElementById('register-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('auth-error');
      errBox.hidden = true;
      try {
        const user = await SpendWise.Auth.register({
          fullName: document.getElementById('reg-name').value,
          email: document.getElementById('reg-email').value,
          currency: document.getElementById('reg-currency').value,
          monthlyIncome: document.getElementById('reg-income').value,
          password: document.getElementById('reg-password').value,
        });
        showToast('Account created! Welcome to SpendWise.', 'success');
        showAppForUser(user);
      } catch (err) {
        errBox.textContent = err.message;
        errBox.hidden = false;
      }
    });

    // Logout
    const handleLogout = () => {
      SpendWise.Auth.logout();
      showToast('Logged out successfully.');
      showAuthScreen();
    };
    document.getElementById('logout-btn').addEventListener('click', handleLogout);
    document.getElementById('mobile-logout-btn').addEventListener('click', handleLogout);

    // Navigation
    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.getAttribute('data-view')));
    });
    document.getElementById('view-all-expenses-btn').addEventListener('click', () => switchView('expenses'));

    // Month Picker
    document.getElementById('prev-month-btn').addEventListener('click', () => {
      state.monthKey = shiftMonth(state.monthKey, -1);
      loadMonthData();
    });
    document.getElementById('next-month-btn').addEventListener('click', () => {
      state.monthKey = shiftMonth(state.monthKey, 1);
      loadMonthData();
    });
    document.getElementById('month-input').addEventListener('change', (e) => {
      if (e.target.value) {
        state.monthKey = e.target.value;
        loadMonthData();
      }
    });

    // Theme Toggle
    document.getElementById('theme-toggle-btn').addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      applyTheme(current === 'dark' ? 'light' : 'dark');
    });

    // Modal Open / Close / Submit
    document.getElementById('open-add-expense-btn').addEventListener('click', () => openExpenseModal());
    document.getElementById('close-modal-btn').addEventListener('click', closeExpenseModal);
    document.getElementById('cancel-modal-btn').addEventListener('click', closeExpenseModal);
    document.getElementById('expense-modal').addEventListener('click', (e) => {
      if (e.target.id === 'expense-modal') closeExpenseModal();
    });

    document.getElementById('expense-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('exp-id').value;
      const title = document.getElementById('exp-title').value.trim();
      const amount = Math.abs(Number(document.getElementById('exp-amount').value));
      const date = document.getElementById('exp-date').value;
      const category = document.getElementById('exp-category').value;
      const paymentMethod = document.getElementById('exp-payment').value;
      const notes = document.getElementById('exp-notes').value.trim();

      if (!title || !amount || !date) {
        showToast('Please fill in title, amount, and date.', 'error');
        return;
      }

      const monthKey = date.slice(0, 7);
      if (id) {
        const existing = state.expenses.find((x) => x.id === id);
        await SpendWise.DB.updateExpense({
          ...(existing || {}),
          id,
          userId: state.user.id,
          title,
          amount,
          date,
          monthKey,
          category,
          paymentMethod,
          notes,
          createdAt: existing ? existing.createdAt : Date.now(),
        });
        showToast('Expense updated!', 'success');
      } else {
        await SpendWise.DB.addExpense({
          id: SpendWise.cryptoRandomId(),
          userId: state.user.id,
          title,
          amount,
          date,
          monthKey,
          category,
          paymentMethod,
          notes,
          createdAt: Date.now(),
        });
        showToast('Expense added!', 'success');
      }

      state.monthKey = monthKey;
      closeExpenseModal();
      await loadMonthData();
    });

    // Edit & Delete delegation in Ledger
    const handleLedgerClick = async (e) => {
      const editBtn = e.target.closest('[data-edit-id]');
      if (editBtn) {
        const exp = state.expenses.find((x) => x.id === editBtn.getAttribute('data-edit-id'));
        if (exp) openExpenseModal(exp);
        return;
      }
      const delBtn = e.target.closest('[data-delete-id]');
      if (delBtn) {
        const id = delBtn.getAttribute('data-delete-id');
        if (confirm('Delete this expense?')) {
          await SpendWise.DB.deleteExpense(id);
          showToast('Expense deleted.');
          await loadMonthData();
        }
      }
    };
    document.getElementById('expenses-table-body').addEventListener('click', handleLedgerClick);
    document.getElementById('expenses-mobile-cards').addEventListener('click', handleLedgerClick);

    // Filters
    ['filter-search', 'filter-category', 'filter-payment', 'filter-sort'].forEach((id) => {
      document.getElementById(id).addEventListener('input', renderExpensesLedger);
      document.getElementById(id).addEventListener('change', renderExpensesLedger);
    });

    // Demo Data Seeding
    const seedHandler = async () => {
      const count = await SpendWise.seedSampleExpenses(state.user.id, state.monthKey);
      showToast(`Added ${count} sample expenses for ${formatMonthName(state.monthKey)}!`, 'success');
      await loadMonthData();
    };
    document.getElementById('seed-demo-btn').addEventListener('click', seedHandler);
    document.getElementById('settings-seed-btn').addEventListener('click', seedHandler);

    // Report Actions
    document.getElementById('export-csv-btn').addEventListener('click', exportMonthCsv);
    document.getElementById('print-report-btn').addEventListener('click', () => window.print());

    // Settings Forms
    document.getElementById('budget-settings-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const monthlyIncome = Number(document.getElementById('set-income').value) || 0;
      const monthlyBudget = Number(document.getElementById('set-budget').value) || 0;
      const savingsGoal = Number(document.getElementById('set-goal').value) || 0;
      await SpendWise.DB.saveBudget(state.user.id, state.monthKey, {
        monthlyIncome,
        monthlyBudget,
        savingsGoal,
      });
      showToast(`Saved targets for ${formatMonthName(state.monthKey)}!`, 'success');
      await loadMonthData();
    });

    document.getElementById('profile-settings-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fullName = document.getElementById('set-fullname').value.trim();
      const currency = document.getElementById('set-currency').value;
      if (!fullName) return;
      const rawUser = await SpendWise.DB.getUserById(state.user.id);
      if (rawUser) {
        rawUser.fullName = fullName;
        rawUser.currency = currency;
        await SpendWise.DB.updateUser(rawUser);
        state.user = SpendWise.Auth.sanitizeUser(rawUser);
        document.getElementById('sidebar-user-name').textContent = state.user.fullName;
        document.getElementById('sidebar-avatar').textContent = state.user.fullName.charAt(0).toUpperCase();
        showToast('Profile updated!', 'success');
        renderAll();
      }
    });

    // Export / Import JSON Backup
    document.getElementById('export-json-btn').addEventListener('click', async () => {
      const data = await SpendWise.DB.exportUserData(state.user.id);
      downloadFile(JSON.stringify(data, null, 2), `spendwise-backup-${getTodayDate()}.json`, 'application/json');
      showToast('Local database backup exported!', 'success');
    });

    document.getElementById('import-json-input').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const count = await SpendWise.DB.importUserExpenses(state.user.id, parsed.expenses || []);
        showToast(`Imported ${count} expenses into local database!`, 'success');
        await loadMonthData();
      } catch (err) {
        showToast('Failed to import backup: ' + err.message, 'error');
      } finally {
        e.target.value = '';
      }
    });

    document.getElementById('clear-data-btn').addEventListener('click', async () => {
      if (confirm('Are you sure you want to delete ALL your recorded expenses? This cannot be undone.')) {
        await SpendWise.DB.clearUserExpenses(state.user.id);
        showToast('All expenses cleared.');
        await loadMonthData();
      }
    });
  }

  // ==================== BOOTSTRAP ====================
  async function init() {
    initTheme();
    populateDropdowns();
    bindEvents();
    try {
      await SpendWise.DB.init();
      const user = await SpendWise.Auth.getCurrentUser();
      if (user) {
        showAppForUser(user);
      } else {
        showAuthScreen();
      }
    } catch (err) {
      showToast('Database error: ' + err.message, 'error');
      showAuthScreen();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
