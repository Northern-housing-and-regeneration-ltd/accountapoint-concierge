// Site config. DEMO_URL is the address of the separate demo environment (same software, its own database, DEMO_MODE=1; see demo/README.md).
// It is empty until that app is live. While empty, nothing renders for it. The real portal never serves sample data itself.
(function () {
  'use strict';
  var DEMO_URL = '';
  window.AP_SITE = { DEMO_URL: DEMO_URL };
  document.addEventListener('DOMContentLoaded', function () {
    var a = document.getElementById('demo-link');
    if (!a || !/^https:\/\//.test(DEMO_URL)) return;
    a.href = DEMO_URL; a.hidden = false;
  });
})();
