/* ==========================================================================
   LTES M0 — util.js
   Shared helpers: id generation, number coercion, time formatting,
   small DOM utilities. Pure enough to unit test under Node.
   ========================================================================== */
(function (global) {
  'use strict';

  const U = (global.LTES = global.LTES || {});
  U.util = {
    uuid: function () {
      return 'n' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
    },
    clamp: function (v, min, max) {
      if (v < min) return min;
      if (v > max) return max;
      return v;
    },
    num: function (v, fallback) {
      if (v === null || v === undefined || v === '') return fallback;
      const n = typeof v === 'number' ? v : parseFloat(v);
      return Number.isFinite(n) ? n : fallback;
    },
    round: function (v, digits) {
      digits = digits || 0;
      const f = Math.pow(10, digits);
      return Math.round((v + Number.EPSILON) * f) / f;
    },
    fmtTime: function (ts) {
      if (ts === null || ts === undefined) return '';
      const d = new Date(ts);
      const p = function (n) { return n < 10 ? '0' + n : String(n); };
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' +
        p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
    },
    nowISO: function () { return new Date().toISOString(); },
    escapeHtml: function (s) {
      return String(s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    },
    sameArray: function (a, b) {
      if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
      return true;
    }
  };
})(window);
