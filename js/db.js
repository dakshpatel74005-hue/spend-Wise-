/**
 * db.js — Local IndexedDB Database Layer for SpendWise
 * Stores users, monthly budgets, and expenses persistently on the user's device.
 * Uses classic script attachment so it works on both http://localhost and file://.
 */
(function (global) {
  'use strict';

  const SpendWise = (global.SpendWise = global.SpendWise || {});

  const DB_NAME = 'SpendWiseLocalDB';
  const DB_VERSION = 1;

  const STORES = {
    USERS: 'users',
    EXPENSES: 'expenses',
    BUDGETS: 'budgets',
  };

  let dbInstance = null;

  function cryptoRandomId() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
  }

  function openDatabase() {
    if (dbInstance) return Promise.resolve(dbInstance);

    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;

        if (!db.objectStoreNames.contains(STORES.USERS)) {
          const userStore = db.createObjectStore(STORES.USERS, { keyPath: 'id' });
          userStore.createIndex('email', 'email', { unique: true });
        }

        if (!db.objectStoreNames.contains(STORES.EXPENSES)) {
          const expStore = db.createObjectStore(STORES.EXPENSES, { keyPath: 'id' });
          expStore.createIndex('userId', 'userId', { unique: false });
          expStore.createIndex('userMonth', ['userId', 'monthKey'], { unique: false });
          expStore.createIndex('date', 'date', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.BUDGETS)) {
          const budgetStore = db.createObjectStore(STORES.BUDGETS, { keyPath: 'id' });
          budgetStore.createIndex('userId', 'userId', { unique: false });
        }
      };

      request.onsuccess = (event) => {
        dbInstance = event.target.result;
        dbInstance.onclose = () => {
          dbInstance = null;
        };
        resolve(dbInstance);
      };

      request.onerror = () => {
        reject(new Error('Failed to open local database: ' + (request.error ? request.error.message : 'Unknown error')));
      };
    });
  }

  function txRequest(storeName, mode, operation) {
    return openDatabase().then((db) => {
      return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = operation(store);

        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('Database operation failed'));
      });
    });
  }

  SpendWise.cryptoRandomId = cryptoRandomId;

  SpendWise.DB = {
    async init() {
      await openDatabase();
    },

    async createUser(user) {
      const existing = await this.getUserByEmail(user.email);
      if (existing) {
        throw new Error('An account with this email already exists.');
      }
      return txRequest(STORES.USERS, 'readwrite', (store) => store.add(user));
    },

    async getUserByEmail(email) {
      const normalized = email.trim().toLowerCase();
      return txRequest(STORES.USERS, 'readonly', (store) =>
        store.index('email').get(normalized)
      );
    },

    async getUserById(id) {
      return txRequest(STORES.USERS, 'readonly', (store) => store.get(id));
    },

    async updateUser(user) {
      return txRequest(STORES.USERS, 'readwrite', (store) => store.put(user));
    },

    async addExpense(expense) {
      return txRequest(STORES.EXPENSES, 'readwrite', (store) => store.add(expense));
    },

    async updateExpense(expense) {
      return txRequest(STORES.EXPENSES, 'readwrite', (store) => store.put(expense));
    },

    async deleteExpense(id) {
      return txRequest(STORES.EXPENSES, 'readwrite', (store) => store.delete(id));
    },

    async getExpensesByUserAndMonth(userId, monthKey) {
      const results = await txRequest(STORES.EXPENSES, 'readonly', (store) =>
        store.index('userMonth').getAll([userId, monthKey])
      );
      return (results || []).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
    },

    async getAllExpensesByUser(userId) {
      const results = await txRequest(STORES.EXPENSES, 'readonly', (store) =>
        store.index('userId').getAll(userId)
      );
      return (results || []).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
    },

    async clearUserExpenses(userId) {
      const all = await this.getAllExpensesByUser(userId);
      const db = await openDatabase();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORES.EXPENSES, 'readwrite');
        const store = tx.objectStore(STORES.EXPENSES);
        all.forEach((item) => store.delete(item.id));
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    },

    async getBudget(userId, monthKey) {
      const id = `${userId}_${monthKey}`;
      return txRequest(STORES.BUDGETS, 'readonly', (store) => store.get(id));
    },

    async saveBudget(userId, monthKey, data) {
      const record = {
        id: `${userId}_${monthKey}`,
        userId,
        monthKey,
        monthlyIncome: Number(data.monthlyIncome) || 0,
        monthlyBudget: Number(data.monthlyBudget) || 0,
        savingsGoal: Number(data.savingsGoal) || 0,
        updatedAt: Date.now(),
      };
      return txRequest(STORES.BUDGETS, 'readwrite', (store) => store.put(record));
    },

    async getAllBudgetsByUser(userId) {
      return txRequest(STORES.BUDGETS, 'readonly', (store) =>
        store.index('userId').getAll(userId)
      );
    },

    async exportUserData(userId) {
      const [user, expenses, budgets] = await Promise.all([
        this.getUserById(userId),
        this.getAllExpensesByUser(userId),
        this.getAllBudgetsByUser(userId),
      ]);
      return {
        app: 'SpendWise',
        exportedAt: new Date().toISOString(),
        user: user
          ? {
              fullName: user.fullName,
              email: user.email,
              currency: user.currency,
              defaultIncome: user.defaultIncome,
              defaultBudget: user.defaultBudget,
              defaultSavingsGoal: user.defaultSavingsGoal,
            }
          : null,
        budgets,
        expenses,
      };
    },

    async importUserExpenses(userId, expensesList) {
      if (!Array.isArray(expensesList)) throw new Error('Invalid backup format.');
      const db = await openDatabase();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORES.EXPENSES, 'readwrite');
        const store = tx.objectStore(STORES.EXPENSES);
        let count = 0;
        expensesList.forEach((item) => {
          if (item && item.title && item.amount && item.date) {
            const monthKey = String(item.date).slice(0, 7);
            store.put({
              id: item.id || cryptoRandomId(),
              userId,
              title: String(item.title).slice(0, 80),
              amount: Math.abs(Number(item.amount)) || 0,
              category: item.category || 'Other',
              date: item.date,
              monthKey,
              paymentMethod: item.paymentMethod || 'UPI',
              notes: item.notes ? String(item.notes).slice(0, 200) : '',
              createdAt: item.createdAt || Date.now(),
            });
            count++;
          }
        });
        tx.oncomplete = () => resolve(count);
        tx.onerror = () => reject(tx.error);
      });
    },
  };
})(window);
