/**
 * charts.js — Zero-Dependency Interactive SVG Charts for SpendWise
 * Renders responsive Category Donut Chart and Daily Spending Trend Bar Chart.
 */
(function (global) {
  'use strict';

  const SpendWise = (global.SpendWise = global.SpendWise || {});

  function formatMoney(amount, currency) {
    const num = Number(amount) || 0;
    return `${currency}${num.toLocaleString('en-IN', {
      minimumFractionDigits: num % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    })}`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  SpendWise.Charts = {
    renderDonutChart(container, categoryTotals, totalSpent, currency) {
      if (!container) return;

      if (!categoryTotals.length || totalSpent <= 0) {
        container.innerHTML = `
          <div class="chart-empty">
            <div class="chart-empty-icon">📊</div>
            <p>No expenses recorded for this month yet.</p>
          </div>`;
        return;
      }

      const size = 220;
      const cx = size / 2;
      const cy = size / 2;
      const radius = 78;
      const strokeWidth = 28;
      const circumference = 2 * Math.PI * radius;

      let offset = 0;
      const segments = categoryTotals.map((item) => {
        const pct = item.total / totalSpent;
        const dash = pct * circumference;
        const gap = circumference - dash;
        const seg = {
          ...item,
          pct,
          dashArray: `${dash.toFixed(2)} ${gap.toFixed(2)}`,
          dashOffset: (-offset).toFixed(2),
        };
        offset += dash;
        return seg;
      });

      const circlesHtml = segments
        .map(
          (seg, idx) => `
          <circle
            class="donut-segment"
            cx="${cx}"
            cy="${cy}"
            r="${radius}"
            fill="transparent"
            stroke="${seg.color}"
            stroke-width="${strokeWidth}"
            stroke-dasharray="${seg.dashArray}"
            stroke-dashoffset="${seg.dashOffset}"
            data-index="${idx}"
            data-label="${escapeHtml(seg.category)}"
            data-amount="${escapeHtml(formatMoney(seg.total, currency))}"
            data-pct="${(seg.pct * 100).toFixed(1)}%"
          />`
        )
        .join('');

      const legendHtml = segments
        .map(
          (seg) => `
          <div class="donut-legend-item">
            <span class="legend-dot" style="background:${seg.color}"></span>
            <span class="legend-name">${seg.icon} ${escapeHtml(seg.category)}</span>
            <span class="legend-val">${escapeHtml(formatMoney(seg.total, currency))}</span>
            <span class="legend-pct">${(seg.pct * 100).toFixed(1)}%</span>
          </div>`
        )
        .join('');

      container.innerHTML = `
        <div class="donut-wrapper">
          <div class="donut-svg-box">
            <svg viewBox="0 0 ${size} ${size}" class="donut-svg" role="img" aria-label="Spending by category">
              <g transform="rotate(-90 ${cx} ${cy})">
                <circle cx="${cx}" cy="${cy}" r="${radius}" fill="transparent" stroke="var(--border-subtle)" stroke-width="${strokeWidth}" />
                ${circlesHtml}
              </g>
            </svg>
            <div class="donut-center">
              <span class="donut-center-label">Total Spent</span>
              <strong class="donut-center-value">${escapeHtml(formatMoney(totalSpent, currency))}</strong>
            </div>
            <div class="chart-tooltip" hidden></div>
          </div>
          <div class="donut-legend">${legendHtml}</div>
        </div>
      `;

      const tooltip = container.querySelector('.chart-tooltip');
      const svgBox = container.querySelector('.donut-svg-box');
      container.querySelectorAll('.donut-segment').forEach((el) => {
        el.addEventListener('mouseenter', (e) => {
          const label = el.getAttribute('data-label');
          const amt = el.getAttribute('data-amount');
          const pct = el.getAttribute('data-pct');
          tooltip.innerHTML = `<strong>${escapeHtml(label)}</strong><br>${escapeHtml(amt)} (${escapeHtml(pct)})`;
          tooltip.hidden = false;
          const rect = svgBox.getBoundingClientRect();
          tooltip.style.left = `${Math.min(rect.width - 130, Math.max(8, e.clientX - rect.left - 50))}px`;
          tooltip.style.top = `${Math.max(4, e.clientY - rect.top - 48)}px`;
        });
        el.addEventListener('mouseleave', () => {
          tooltip.hidden = true;
        });
      });
    },

    renderDailyChart(container, expenses, monthKey, currency) {
      if (!container) return;

      const [year, month] = monthKey.split('-').map(Number);
      const daysInMonth = new Date(year, month, 0).getDate();
      const dailyTotals = new Array(daysInMonth).fill(0);

      expenses.forEach((exp) => {
        const day = parseInt(String(exp.date).slice(8, 10), 10);
        if (day >= 1 && day <= daysInMonth) {
          dailyTotals[day - 1] += Number(exp.amount) || 0;
        }
      });

      const maxVal = Math.max(...dailyTotals, 0);
      if (maxVal <= 0) {
        container.innerHTML = `
          <div class="chart-empty">
            <div class="chart-empty-icon">📈</div>
            <p>Add expenses to see your daily spending trend.</p>
          </div>`;
        return;
      }

      const width = 620;
      const height = 210;
      const padLeft = 10;
      const padRight = 10;
      const padTop = 18;
      const padBottom = 28;
      const plotW = width - padLeft - padRight;
      const plotH = height - padTop - padBottom;
      const step = plotW / daysInMonth;
      const barW = Math.max(6, Math.min(16, step * 0.64));

      const peakDay = dailyTotals.indexOf(maxVal) + 1;

      const barsHtml = dailyTotals
        .map((val, idx) => {
          const day = idx + 1;
          const barH = val > 0 ? Math.max(4, (val / maxVal) * plotH) : 2;
          const x = padLeft + idx * step + (step - barW) / 2;
          const y = padTop + plotH - barH;
          const isPeak = day === peakDay && val > 0;
          const showLabel = day === 1 || day % 5 === 0 || day === daysInMonth;
          return `
            <g class="bar-group">
              <rect
                class="daily-bar ${val === 0 ? 'daily-bar-zero' : ''} ${isPeak ? 'daily-bar-peak' : ''}"
                x="${x.toFixed(1)}"
                y="${y.toFixed(1)}"
                width="${barW.toFixed(1)}"
                height="${barH.toFixed(1)}"
                rx="4"
                data-day="${day}"
                data-amount="${escapeHtml(formatMoney(val, currency))}"
              />
              ${
                showLabel
                  ? `<text x="${(x + barW / 2).toFixed(1)}" y="${height - 8}" text-anchor="middle" class="bar-axis-label">${day}</text>`
                  : ''
              }
            </g>`;
        })
        .join('');

      container.innerHTML = `
        <div class="daily-chart-box">
          <svg viewBox="0 0 ${width} ${height}" class="daily-svg" preserveAspectRatio="none" role="img" aria-label="Daily spending trend">
            <line x1="${padLeft}" y1="${padTop + plotH}" x2="${width - padRight}" y2="${padTop + plotH}" stroke="var(--border-subtle)" stroke-width="1" />
            ${barsHtml}
          </svg>
          <div class="daily-chart-meta">
            <span>Peak day: <strong>Day ${peakDay}</strong> (${escapeHtml(formatMoney(maxVal, currency))})</span>
            <span>Daily avg: <strong>${escapeHtml(formatMoney(dailyTotals.reduce((a, b) => a + b, 0) / daysInMonth, currency))}</strong></span>
          </div>
          <div class="chart-tooltip" hidden></div>
        </div>
      `;

      const tooltip = container.querySelector('.chart-tooltip');
      const box = container.querySelector('.daily-chart-box');
      container.querySelectorAll('.daily-bar').forEach((bar) => {
        bar.addEventListener('mouseenter', (e) => {
          const day = bar.getAttribute('data-day');
          const amt = bar.getAttribute('data-amount');
          tooltip.innerHTML = `<strong>Day ${day}</strong><br>${escapeHtml(amt)}`;
          tooltip.hidden = false;
          const rect = box.getBoundingClientRect();
          tooltip.style.left = `${Math.min(rect.width - 105, Math.max(8, e.clientX - rect.left - 40))}px`;
          tooltip.style.top = `${Math.max(4, e.clientY - rect.top - 48)}px`;
        });
        bar.addEventListener('mouseleave', () => {
          tooltip.hidden = true;
        });
      });
    },
  };
})(window);
