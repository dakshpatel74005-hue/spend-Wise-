/**
 * auth.js — User Authentication & Session Management for SpendWise
 * Supports registration, login, logout, password hashing (SHA-256 with fallback),
 * and persistent session storage.
 */
(function (global) {
  'use strict';

  const SpendWise = (global.SpendWise = global.SpendWise || {});
  const SESSION_KEY = 'spendwise_active_session_v1';

  async function hashPassword(password, salt) {
    const text = `${salt}:${password}`;
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoder = new TextEncoder();
      const data = encoder.encode(text);
      const hashBuffer = await crypto.subtle.digest('SHA-256', data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    // Lightweight deterministic fallback for non-secure contexts without crypto.subtle
    let h1 = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
      h1 ^= text.charCodeAt(i);
      h1 = Math.imul(h1, 0x01000193);
    }
    return 'fb_' + (h1 >>> 0).toString(16).padStart(8, '0');
  }

  SpendWise.Auth = {
    async register({ fullName, email, password, currency = '₹', monthlyIncome = 50000 }) {
      const cleanName = fullName.trim();
      const cleanEmail = email.trim().toLowerCase();

      if (!cleanName || cleanName.length < 2) {
        throw new Error('Please enter your full name (at least 2 characters).');
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        throw new Error('Please enter a valid email address.');
      }
      if (!password || password.length < 6) {
        throw new Error('Password must be at least 6 characters long.');
      }

      const salt = SpendWise.cryptoRandomId().slice(0, 12);
      const passwordHash = await hashPassword(password, salt);
      const incomeNum = Math.max(0, Number(monthlyIncome) || 50000);

      const user = {
        id: SpendWise.cryptoRandomId(),
        fullName: cleanName,
        email: cleanEmail,
        salt,
        passwordHash,
        currency,
        defaultIncome: incomeNum,
        defaultBudget: Math.round(incomeNum * 0.75),
        defaultSavingsGoal: Math.round(incomeNum * 0.25),
        createdAt: Date.now(),
      };

      await SpendWise.DB.createUser(user);
      this.setSession(user.id);
      return this.sanitizeUser(user);
    },

    async login(email, password) {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !password) {
        throw new Error('Please enter both email and password.');
      }

      const user = await SpendWise.DB.getUserByEmail(cleanEmail);
      if (!user) {
        throw new Error('Invalid email or password.');
      }

      const candidateHash = await hashPassword(password, user.salt);
      if (candidateHash !== user.passwordHash) {
        throw new Error('Invalid email or password.');
      }

      this.setSession(user.id);
      return this.sanitizeUser(user);
    },

    logout() {
      try {
        localStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem(SESSION_KEY);
      } catch (e) {
        // Ignore storage errors
      }
    },

    setSession(userId, remember = true) {
      const payload = JSON.stringify({ userId, loggedInAt: Date.now() });
      try {
        if (remember) {
          localStorage.setItem(SESSION_KEY, payload);
        } else {
          sessionStorage.setItem(SESSION_KEY, payload);
        }
      } catch (e) {
        // Ignore storage errors
      }
    },

    async getCurrentUser() {
      try {
        const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !parsed.userId) return null;
        const user = await SpendWise.DB.getUserById(parsed.userId);
        return user ? this.sanitizeUser(user) : null;
      } catch (e) {
        return null;
      }
    },

    sanitizeUser(user) {
      if (!user) return null;
      const { passwordHash, salt, ...safe } = user;
      return safe;
    },
  };
})(window);
