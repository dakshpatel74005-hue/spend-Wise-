/**
 * demo.js — Categories, Icons, Colors & Sample Data Generator for SpendWise
 */
(function (global) {
  'use strict';

  const SpendWise = (global.SpendWise = global.SpendWise || {});

  SpendWise.CATEGORIES = [
    { id: 'Food & Dining', label: 'Food & Dining', icon: '🍽️', color: '#f97316' },
    { id: 'Rent & Housing', label: 'Rent & Housing', icon: '🏠', color: '#6366f1' },
    { id: 'Transport', label: 'Transport', icon: '🚕', color: '#06b6d4' },
    { id: 'Groceries', label: 'Groceries', icon: '🛒', color: '#10b981' },
    { id: 'Shopping', label: 'Shopping', icon: '🛍️', color: '#ec4899' },
    { id: 'Bills & Utilities', label: 'Bills & Utilities', icon: '⚡', color: '#eab308' },
    { id: 'Entertainment', label: 'Entertainment', icon: '🎬', color: '#8b5cf6' },
    { id: 'Health & Fitness', label: 'Health & Fitness', icon: '🩺', color: '#ef4444' },
    { id: 'Education', label: 'Education', icon: '📚', color: '#3b82f6' },
    { id: 'Other', label: 'Other', icon: '📦', color: '#64748b' },
  ];

  SpendWise.PAYMENT_METHODS = ['UPI', 'Credit Card', 'Debit Card', 'Cash', 'Net Banking'];

  SpendWise.getCategoryMeta = function (categoryId) {
    return (
      SpendWise.CATEGORIES.find((c) => c.id === categoryId) ||
      SpendWise.CATEGORIES[SpendWise.CATEGORIES.length - 1]
    );
  };

  SpendWise.seedSampleExpenses = async function (userId, monthKey) {
    const [year, month] = monthKey.split('-').map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    const clampDay = (d) => String(Math.min(d, daysInMonth)).padStart(2, '0');

    const samples = [
      { title: 'Monthly Apartment Rent', amount: 14500, category: 'Rent & Housing', day: 2, paymentMethod: 'Net Banking', notes: 'Monthly rent transfer' },
      { title: 'Supermarket Groceries', amount: 3250, category: 'Groceries', day: 3, paymentMethod: 'UPI', notes: 'Weekly fruits, veggies & staples' },
      { title: 'Electricity & Wi-Fi Bill', amount: 1850, category: 'Bills & Utilities', day: 5, paymentMethod: 'UPI', notes: 'BESCOM + Fiber broadband' },
      { title: 'Metro & Auto Commute', amount: 780, category: 'Transport', day: 7, paymentMethod: 'UPI', notes: 'College & city travel' },
      { title: 'Cafe & Lunch with Friends', amount: 1120, category: 'Food & Dining', day: 9, paymentMethod: 'UPI', notes: 'Weekend hangout' },
      { title: 'Online Course & Books', amount: 1499, category: 'Education', day: 11, paymentMethod: 'Debit Card', notes: 'Reference textbooks' },
      { title: 'Movie Night & Snacks', amount: 940, category: 'Entertainment', day: 13, paymentMethod: 'Credit Card', notes: 'Tickets + popcorn' },
      { title: 'Fresh Produce & Dairy', amount: 1640, category: 'Groceries', day: 15, paymentMethod: 'UPI', notes: 'Mid-month restock' },
      { title: 'Gym Membership', amount: 1200, category: 'Health & Fitness', day: 16, paymentMethod: 'UPI', notes: 'Monthly fitness pass' },
      { title: 'Sneakers & Backpack', amount: 2890, category: 'Shopping', day: 18, paymentMethod: 'Credit Card', notes: 'College essentials' },
      { title: 'Dinner Delivery', amount: 680, category: 'Food & Dining', day: 20, paymentMethod: 'UPI', notes: 'Late night study meal' },
      { title: 'Cab to Railway Station', amount: 520, category: 'Transport', day: 22, paymentMethod: 'Cash', notes: 'Airport/station drop' },
      { title: 'Mobile Recharge', amount: 599, category: 'Bills & Utilities', day: 24, paymentMethod: 'UPI', notes: '84-day plan' },
      { title: 'Weekend Brunch', amount: 1350, category: 'Food & Dining', day: 26, paymentMethod: 'Credit Card', notes: 'Sunday brunch' },
    ];

    let added = 0;
    for (const s of samples) {
      const date = `${monthKey}-${clampDay(s.day)}`;
      await SpendWise.DB.addExpense({
        id: SpendWise.cryptoRandomId(),
        userId,
        title: s.title,
        amount: s.amount,
        category: s.category,
        date,
        monthKey,
        paymentMethod: s.paymentMethod,
        notes: s.notes,
        createdAt: Date.now() + added,
      });
      added++;
    }
    return added;
  };
})(window);
