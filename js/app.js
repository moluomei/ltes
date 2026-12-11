/* ==========================================================================
   LTES M0 — app.js
   Bootstrap: create the store (localStorage), expose core, init bindings.
   ========================================================================== */
(function (global) {
  'use strict';
  const U = global.LTES;
  const store = U.Store.createStore();
  U.core = { store: store, state: store.getState() };
  U.Bindings.init();
})(window);
