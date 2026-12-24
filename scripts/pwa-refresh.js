/* Loria 的小屋 PWA 下拉刷新 🍀
   基础：Alano《阿拉诺的偶得集》pwa-refresh（2026-12-24 经 Eliauk 确认采用，
   先审计后适配）。审计结论：无网络请求（仅 location.reload）、无凭据、
   无存储写入、全部被动监听、副作用仅一个指示器 DOM。
   小屋适配：评论容器 #waline、类名 loria-ptr、配色走主题变量、
   提交锁跟随 Waline 提交按钮 disabled 的 POST 生命周期（见下）。
   规则：仅 standalone PWA、页面顶部、单指下拉 112px 松手才刷新；
   编辑器/弹窗/嵌套滚动/横滑/双指/取消一律放弃；
   未提交留言或邮箱有内容、提交进行中，禁止刷新。 */
(function () {
  'use strict';
  var TRIGGER = 112, START_SLOP = 7;

  var standalone = navigator.standalone === true ||
    (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  if (!standalone || !('ontouchstart' in window || navigator.maxTouchPoints > 0)) return;

  var root = document.documentElement;
  root.classList.add('loria-ptr-enabled');

  var indicator = document.createElement('div');
  indicator.className = 'loria-ptr';
  indicator.setAttribute('aria-hidden', 'true');
  var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.setAttribute('stroke-linecap', 'round');
  var spokes = [];
  for (var i = 0; i < 12; i++) {
    var line = document.createElementNS(svg.namespaceURI, 'line');
    line.setAttribute('x1', '16'); line.setAttribute('y1', '4');
    line.setAttribute('x2', '16'); line.setAttribute('y2', '9');
    line.setAttribute('transform', 'rotate(' + i * 30 + ' 16 16)');
    svg.appendChild(line); spokes.push(line);
  }
  indicator.appendChild(svg);
  document.body.appendChild(indicator);

  var status = document.createElement('span');
  status.className = 'loria-ptr-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  document.body.appendChild(status);

  /* 评论提交锁：按 Waline 提交 POST 的生命周期清锁，不靠猜留言框清空。
     实核 @waline/client@3 源码：提交按钮 button.primary.wl-btn[type=submit]，
     校验（昵称/邮箱/内容/字数）通过后、发 POST /api/comment 前置 disabled
     并把文案换成 loading 图标；POST 返回（成功/报错/401）或抛错后恢复。
     校验没过则从不 disabled、也没有 POST。
     所以：点击（或 Ctrl/Cmd+Enter）先上锁，见到 disabled = POST 已开始，
     disabled 恢复 = POST 已结束，当即清锁；一直没 disabled = 校验被拦，
     宽限 1s 后清锁，不再白锁；20s 只作 POST 挂死时的防死锁兜底
     （留言草稿本身在 blocked() 里另有保护，清锁不等于放行刷新）。 */
  var submitLocks = 0;
  function armSubmitLock(btn) {
    var box = document.querySelector('#waline');
    if (!box || !btn || btn.disabled) return;
    submitLocks++;
    box.dataset.ptrBusy = '1';
    var started = Date.now(), sawBusy = false, done = false;
    function release() {
      if (done) return;
      done = true;
      clearInterval(timer);
      if (--submitLocks <= 0) { submitLocks = 0; delete box.dataset.ptrBusy; }
    }
    var timer = setInterval(function () {
      var elapsed = Date.now() - started;
      if (btn.disabled) sawBusy = true;
      if (sawBusy && (!btn.disabled || !btn.isConnected)) release();
      else if (!sawBusy && (!btn.isConnected || elapsed > 1000)) release();
      else if (elapsed > 20000) release();
    }, 100);
  }
  document.addEventListener('click', function (e) {
    var btn = e.target instanceof Element
      ? e.target.closest('#waline button.primary.wl-btn[type="submit"]') : null;
    if (btn) armSubmitLock(btn);
  }, true);
  document.addEventListener('keydown', function (e) {
    if (!(e.ctrlKey || e.metaKey) || e.key !== 'Enter') return;
    var ta = e.target instanceof Element ? e.target.closest('#waline textarea') : null;
    if (!ta) return;
    var editor = ta.closest('.wl-comment') || document;
    armSubmitLock(editor.querySelector('button.primary.wl-btn[type="submit"]'));
  }, true);

  function blocked(t) {
    if (!(t instanceof Element)) return true;
    var openDialog = Array.prototype.some.call(
      document.querySelectorAll('dialog[open], [role="dialog"][aria-modal="true"]'),
      function (x) {
        return !x.hidden && x.getAttribute('aria-hidden') !== 'true' &&
          x.getClientRects().length > 0 &&
          getComputedStyle(x).display !== 'none' &&
          getComputedStyle(x).visibility !== 'hidden';
      });
    if (openDialog || document.body.style.overflow === 'hidden' ||
        t.closest('input,textarea,select,button,[contenteditable],pre,dialog,' +
                  '[role="dialog"],[data-ptr-ignore],.wl-editor,.wl-panel')) return true;

    /* 草稿与提交中的评论，即使焦点已离开编辑器也受保护；
       disabled 的提交按钮即 POST（或图片上传）进行中，直接认这个信号 */
    var comments = document.querySelector('#waline');
    if (comments && (comments.dataset.ptrBusy === '1' ||
        comments.querySelector('button.primary.wl-btn[type="submit"][disabled]') ||
        Array.prototype.some.call(
          comments.querySelectorAll('textarea,input[type="email"],[contenteditable="true"]'),
          function (x) { return String(x.value != null ? x.value : (x.textContent || '')).trim(); })))
      return true;

    for (var el = t; el && el !== document.body && el !== root; el = el.parentElement) {
      var s = getComputedStyle(el);
      if (/auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 2) return true;
    }
    return false;
  }

  var start = null, distance = 0, active = false, loading = false, ready = false, origin = null;

  function reset() {
    start = null; distance = 0; active = false; ready = false; origin = null;
    indicator.classList.remove('is-ready', 'is-loading', 'is-active');
    status.textContent = '';
  }
  function paint(p) {
    indicator.classList.toggle('is-active', p > 0);
    indicator.style.setProperty('--progress', p);
    var visible = Math.min(12, Math.floor(p * 12));
    spokes.forEach(function (s, idx) { s.style.opacity = idx < visible ? '1' : '0.25'; });
    if ((p >= 1) !== ready) {
      ready = p >= 1;
      indicator.classList.toggle('is-ready', ready);
      status.textContent = ready ? '松手刷新' : '';
    }
  }

  window.addEventListener('touchstart', function (e) {
    if (loading) return;
    if (active || e.touches.length !== 1 || window.scrollY > 1 || blocked(e.target)) {
      reset(); return;
    }
    origin = e.target;
    var p = e.touches[0];
    start = { x: p.clientX, y: p.clientY };
    distance = 0; active = true;
  }, { passive: true });

  window.addEventListener('touchmove', function (e) {
    if (!active || loading || !start) return;
    if (e.touches.length !== 1) { reset(); return; }
    var p = e.touches[0];
    var dx = p.clientX - start.x, dy = p.clientY - start.y;
    if (window.scrollY > 1 || blocked(origin) || dy < 0 ||
        Math.abs(dx) > Math.max(START_SLOP, dy * 0.9)) { reset(); return; }
    distance = dy;
    paint(Math.min(1, dy / TRIGGER));
  }, { passive: true });

  window.addEventListener('touchend', function () {
    if (!active || loading) return;
    var refresh = distance >= TRIGGER;
    active = false;
    if (refresh) {
      loading = true;
      paint(1);
      indicator.classList.add('is-loading');
      status.textContent = '正在刷新';
      window.location.reload();
    } else reset();
  }, { passive: true });

  window.addEventListener('touchcancel', function () { if (!loading) reset(); }, { passive: true });
  window.addEventListener('pageshow', function (e) {
    if (e.persisted) { loading = false; reset(); }
  });
})();
