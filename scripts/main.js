/* =====================================================================
 * Writecho — 听见笔尖回声
 * Theme JS: dark mode / search / progress / back-to-top / TOC / heatmap / code-copy
 * ===================================================================== */
(function () {
  'use strict';

  /* ---------- 0. 读取主题配置（base.html 注入到 data 属性） ---------- */
  var rootEl = document.documentElement;
  var dataEl = document.getElementById('loria-clover-config');
  var cfg = {
    themeMode: 'auto',
    showReadingProgress: true,
    showBackToTop: true,
    showCodeCopy: true,
    showToc: true,
    showSearch: true,
    memosShowHeatmap: true
  };
  if (dataEl) {
    try {
      Object.assign(cfg, JSON.parse(dataEl.textContent || '{}'));
    } catch (e) { /* keep defaults */ }
  }

  /* ---------- 1. 主题模式：auto / light / dark / user ---------- */
  var STORAGE_KEY = 'loria-clover-theme';
  function getStoredTheme() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
  }
  function setStoredTheme(v) {
    try { localStorage.setItem(STORAGE_KEY, v); } catch (e) { /* ignore */ }
  }
  function systemPrefersDark() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  function applyTheme(mode) {
    if (mode === 'dark') {
      rootEl.setAttribute('data-theme', 'dark');
    } else {
      rootEl.removeAttribute('data-theme');
    }
  }
  function resolveAndApply() {
    var stored = getStoredTheme();
    var defaultMode = cfg.themeMode || 'auto';
    var mode;
    if (stored === 'dark' || stored === 'light') {
      mode = stored;
    } else if (defaultMode === 'dark') {
      mode = 'dark';
    } else if (defaultMode === 'light') {
      mode = 'light';
    } else {
      // auto / user
      mode = systemPrefersDark() ? 'dark' : 'light';
    }
    applyTheme(mode);
    return mode;
  }
  resolveAndApply();
  // 跟随系统切换（仅当用户没主动选过时生效）
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var handler = function () {
      if (!getStoredTheme()) resolveAndApply();
    };
    if (mq.addEventListener) mq.addEventListener('change', handler);
    else if (mq.addListener) mq.addListener(handler);
  }
  // 顶栏按钮
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-action="toggle-theme"]');
    if (!btn) return;
    e.preventDefault();
    var current = rootEl.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    var next = current === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    setStoredTheme(next);
  });

  /* ---------- 2. 阅读进度条（仅文章页 + ≥1.5 屏才显示） ---------- */
  function initReadingProgress() {
    if (!cfg.showReadingProgress) return;
    var bar = document.getElementById('reading-progress');
    if (!bar) return;
    var article = document.querySelector('.post-content');
    if (!article) return;
    function update() {
      var rect = article.getBoundingClientRect();
      var total = article.offsetHeight - window.innerHeight;
      if (total <= 0) { bar.style.width = '0'; return; }
      var scrolled = -rect.top;
      var percent = Math.max(0, Math.min(100, (scrolled / total) * 100));
      bar.style.width = percent + '%';
    }
    if (article.offsetHeight < window.innerHeight * 1.5) return;
    bar.style.display = 'block';
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
  }

  /* ---------- 3. 回顶按钮 ---------- */
  function initBackToTop() {
    if (!cfg.showBackToTop) return;
    var btn = document.getElementById('back-to-top');
    if (!btn) return;
    function check() {
      if (window.pageYOffset > 300) btn.classList.add('is-visible');
      else btn.classList.remove('is-visible');
    }
    btn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    window.addEventListener('scroll', check, { passive: true });
    check();
  }

  /* ---------- 4. 代码复制 ---------- */
  function initCodeCopy() {
    if (!cfg.showCodeCopy) return;
    var pres = document.querySelectorAll('.post-content pre');
    pres.forEach(function (pre) {
      if (pre.querySelector('.code-copy')) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'code-copy';
      btn.textContent = '复制';
      btn.addEventListener('click', function () {
        var code = pre.querySelector('code') || pre;
        var text = code.innerText || code.textContent || '';
        var done = function () {
          btn.classList.add('is-copied');
          btn.textContent = '已复制';
          setTimeout(function () {
            btn.classList.remove('is-copied');
            btn.textContent = '复制';
          }, 1600);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(function () {
            // 降级
            var ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed'; ta.style.left = '-9999px';
            document.body.appendChild(ta); ta.select();
            try { document.execCommand('copy'); done(); } catch (e) {}
            document.body.removeChild(ta);
          });
        } else {
          var ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed'; ta.style.left = '-9999px';
          document.body.appendChild(ta); ta.select();
          try { document.execCommand('copy'); done(); } catch (e) {}
          document.body.removeChild(ta);
        }
      });
      pre.appendChild(btn);
    });
  }

  /* ---------- 5. TOC 折叠 + 滚动激活（桌面侧栏 + 手机 details 两份目录同步高亮） ---------- */
  function initToc() {
    if (!cfg.showToc) return;
    var tocs = document.querySelectorAll('.post-toc, .post-toc-mobile');
    if (!tocs.length) return;
    // 桌面侧栏标题点击折叠（手机端是原生 <details>，不需要 JS）
    var aside = document.querySelector('.post-toc');
    if (aside) {
      var titleEl = aside.querySelector('.post-toc-title');
      if (titleEl) {
        titleEl.addEventListener('click', function () {
          aside.classList.toggle('is-collapsed');
        });
      }
    }
    // active 高亮：两份目录的链接指向同一批锚点，一起标
    var article = document.querySelector('.post-content');
    var links = document.querySelectorAll('.post-toc a[href^="#"], .post-toc-mobile a[href^="#"]');
    if (!article || !links.length) return;
    var seen = {};
    var headings = [];
    links.forEach(function (a) {
      var id = decodeURIComponent(a.getAttribute('href').slice(1));
      if (!id || seen[id]) return;
      var h = document.getElementById(id);
      if (!h) return;
      seen[id] = true;
      headings.push({ id: id, h: h });
    });
    if (!headings.length) return;
    function onScroll() {
      var pos = window.scrollY + 120;
      var activeId = null;
      for (var i = 0; i < headings.length; i++) {
        var top = headings[i].h.getBoundingClientRect().top + window.scrollY;
        if (top <= pos) activeId = headings[i].id;
        else break;
      }
      links.forEach(function (a) {
        var id = decodeURIComponent(a.getAttribute('href').slice(1));
        a.classList.toggle('is-active', id === activeId);
      });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------- 5b. 手机汉堡菜单（≤820px 下拉面板） ---------- */
  function initMobileMenu() {
    var header = document.getElementById('site-header');
    var toggle = document.querySelector('[data-action="toggle-menu"]');
    var panel = document.getElementById('nav-panel');
    if (!header || !toggle || !panel) return;
    function isOpen() { return header.classList.contains('menu-open'); }
    function setOpen(open) {
      header.classList.toggle('menu-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单');
    }
    toggle.addEventListener('click', function (e) {
      e.stopPropagation();
      setOpen(!isOpen());
    });
    // 点导航链接后收起
    panel.addEventListener('click', function (e) {
      if (e.target.closest('a')) setOpen(false);
    });
    // 点面板外关闭
    document.addEventListener('click', function (e) {
      if (isOpen() && !header.contains(e.target)) setOpen(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen()) {
        setOpen(false);
        toggle.focus();
      }
    });
    // 拉宽到桌面时复位，避免残留展开状态
    if (window.matchMedia) {
      var mq = window.matchMedia('(min-width: 821px)');
      var onChange = function () { if (mq.matches) setOpen(false); };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
  }

  /* ---------- 6. Memos 闪念热力图 ---------- */
  function initHeatmap() {
    if (!cfg.memosShowHeatmap) return;
    var grid = document.getElementById('heatmap-grid');
    if (!grid) return;
    var memos = document.querySelectorAll('.memo[data-date]');
    var counts = {};
    memos.forEach(function (m) {
      var d = m.getAttribute('data-date');
      if (!d) return;
      counts[d] = (counts[d] || 0) + 1;
    });
    // 53 周 × 7 天，从今天往前推
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    // grid-auto-flow: column；逐列填，每列 7 天（周日→周六），从最早一周开始
    var totalDays = 53 * 7;
    // 找到 (今天 - 53 周) 那个周日
    var endSunday = new Date(today);
    endSunday.setDate(today.getDate() - today.getDay() + 6); // 本周六
    var startSunday = new Date(endSunday);
    startSunday.setDate(endSunday.getDate() - totalDays + 1);
    var fragments = document.createDocumentFragment();
    var cur = new Date(startSunday);
    for (var i = 0; i < totalDays; i++) {
      var iso = cur.getFullYear() + '-' + String(cur.getMonth()+1).padStart(2,'0') + '-' + String(cur.getDate()).padStart(2,'0');
      var n = counts[iso] || 0;
      var level = n === 0 ? 0 : (n === 1 ? 1 : (n === 2 ? 2 : (n <= 4 ? 3 : 4)));
      var cell = document.createElement('div');
      cell.className = 'heatmap-cell';
      if (level > 0) cell.setAttribute('data-level', String(level));
      if (cur > today) cell.style.visibility = 'hidden';
      cell.title = iso + (n > 0 ? ' · ' + n + ' 条' : '');
      fragments.appendChild(cell);
      cur.setDate(cur.getDate() + 1);
    }
    grid.innerHTML = '';
    grid.appendChild(fragments);
    // 手机端柱状图（照 are.ink 浏览器实测）：今年 1–12 月聚合，每根柱子一个月，
    // 四叶草绿柱（主题色）、零值灰短横、柱顶数字、月标签，无轴无图例。PC 端仍是上方热力图。
    var bars = document.getElementById('heatmap-bars');
    if (bars) {
      var year = today.getFullYear();
      var months = [0,0,0,0,0,0,0,0,0,0,0,0], max = 1;
      Object.keys(counts).forEach(function (key) {
        var parts = key.split('-');
        if (parseInt(parts[0], 10) !== year) return;
        var m = parseInt(parts[1], 10) - 1;
        if (m < 0 || m > 11) return;
        months[m] += counts[key];
        if (months[m] > max) max = months[m];
      });
      bars.innerHTML = months.map(function (c, i) {
        var h = c === 0 ? 3 : Math.max(8, Math.round(c / max * 72));
        return '<div class="heatmap-bar-col' + (c === 0 ? ' is-zero' : '') + '" title="' + year + ' 年 ' + (i + 1) + ' 月 · ' + c + ' 条">'
          + '<span class="heatmap-bar-num">' + (c ? c : '') + '</span>'
          + '<span class="heatmap-bar" style="height:' + h + 'px"></span>'
          + '<span class="heatmap-bar-label">' + (i + 1) + '月</span></div>';
      }).join('');
    }
  }

  /* ---------- 7. 全屏搜索 ---------- */
  function initSearch() {
    if (!cfg.showSearch) return;
    var modal = document.getElementById('search-modal');
    if (!modal) return;
    var input = modal.querySelector('.search-modal-input');
    var resultsEl = modal.querySelector('.search-modal-results');
    var emptyEl = modal.querySelector('.search-modal-empty');
    var index = null;
    var loading = false;
    var activeIndex = -1;

    function open() {
      modal.classList.add('is-open');
      document.body.style.overflow = 'hidden';
      setTimeout(function () { input && input.focus(); }, 30);
      ensureIndex();
    }
    function close() {
      modal.classList.remove('is-open');
      document.body.style.overflow = '';
      input.value = '';
      activeIndex = -1;
      render([]);
    }

    function ensureIndex() {
      if (index || loading) return;
      loading = true;
      fetch('/api/search.json', { credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.json() : []; })
        .then(function (data) {
          index = Array.isArray(data) ? data : [];
          loading = false;
          if (input.value) doSearch(input.value);
        })
        .catch(function () { index = []; loading = false; });
    }

    function escape(html) {
      return String(html || '').replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }
    function highlight(text, q) {
      if (!q) return escape(text);
      var safe = escape(text);
      var safeQ = escape(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      try {
        return safe.replace(new RegExp(safeQ, 'gi'), '<mark>$&</mark>');
      } catch (e) { return safe; }
    }
    function snippet(content, q) {
      var c = String(content || '').replace(/\s+/g, ' ').trim();
      if (!c) return '';
      var i = q ? c.toLowerCase().indexOf(q.toLowerCase()) : -1;
      if (i < 0) return c.slice(0, 120);
      var start = Math.max(0, i - 40);
      var end = Math.min(c.length, i + q.length + 80);
      return (start > 0 ? '…' : '') + c.slice(start, end) + (end < c.length ? '…' : '');
    }
    function score(entry, q) {
      var ql = q.toLowerCase();
      var s = 0;
      if (entry.title && entry.title.toLowerCase().indexOf(ql) >= 0) s += 5;
      if (entry.tags && entry.tags.some(function (t) { return String(t).toLowerCase().indexOf(ql) >= 0; })) s += 3;
      if (entry.content && entry.content.toLowerCase().indexOf(ql) >= 0) s += 1;
      return s;
    }
    function doSearch(q) {
      activeIndex = -1;
      if (!q || !q.trim()) return render([]);
      if (!index) return render([], '索引加载中…');
      var ql = q.trim();
      var hits = index.map(function (e) { return { entry: e, s: score(e, ql) }; })
        .filter(function (x) { return x.s > 0; })
        .sort(function (a, b) { return b.s - a.s; })
        .slice(0, 30)
        .map(function (x) { return x.entry; });
      render(hits, hits.length ? '' : '没有找到「' + escape(ql) + '」相关内容', ql);
    }
    function render(hits, emptyMsg, q) {
      resultsEl.innerHTML = '';
      if (!hits.length) {
        emptyEl.textContent = emptyMsg || '';
        emptyEl.style.display = emptyMsg ? 'block' : 'none';
        return;
      }
      emptyEl.style.display = 'none';
      hits.forEach(function (h, i) {
        var a = document.createElement('a');
        a.className = 'search-result';
        a.href = h.link || '#';
        a.setAttribute('data-index', String(i));
        a.innerHTML =
          '<h3 class="search-result-title">' + highlight(h.title || '(无标题)', q) + '</h3>' +
          '<p class="search-result-snippet">' + highlight(snippet(h.content, q), q) + '</p>';
        resultsEl.appendChild(a);
      });
    }
    function moveActive(delta) {
      var items = resultsEl.querySelectorAll('.search-result');
      if (!items.length) return;
      activeIndex = (activeIndex + delta + items.length) % items.length;
      items.forEach(function (el, i) {
        if (i === activeIndex) {
          el.classList.add('is-active');
          el.scrollIntoView({ block: 'nearest' });
        } else {
          el.classList.remove('is-active');
        }
      });
    }

    if (input) {
      var t;
      input.addEventListener('input', function () {
        clearTimeout(t);
        t = setTimeout(function () { doSearch(input.value); }, 80);
      });
    }

    document.addEventListener('click', function (e) {
      var trigger = e.target.closest('[data-action="open-search"]');
      if (trigger) { e.preventDefault(); open(); return; }
      if (e.target === modal) { close(); return; }
      var dismiss = e.target.closest('[data-action="close-search"]');
      if (dismiss) { e.preventDefault(); close(); return; }
    });
    document.addEventListener('keydown', function (e) {
      if (modal.classList.contains('is-open')) {
        if (e.key === 'Escape') { e.preventDefault(); close(); return; }
        if (e.key === 'ArrowDown') { e.preventDefault(); moveActive(1); return; }
        if (e.key === 'ArrowUp') { e.preventDefault(); moveActive(-1); return; }
        if (e.key === 'Enter') {
          var items = resultsEl.querySelectorAll('.search-result');
          if (activeIndex >= 0 && items[activeIndex]) {
            window.location.href = items[activeIndex].href;
            e.preventDefault();
          }
          return;
        }
        return;
      }
      // 全局快捷键：/ 或 Cmd/Ctrl+K
      var tag = (e.target && e.target.tagName) || '';
      var inForm = tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable);
      if (!inForm && (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey)) {
        e.preventDefault(); open();
      } else if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault(); open();
      }
    });
  }

  /* ---------- 8. 当前菜单高亮 ---------- */
  function initActiveNav() {
    var path = window.location.pathname.replace(/\/index\.html$/, '/').replace(/\/+$/, '/');
    document.querySelectorAll('.site-nav a[href]').forEach(function (a) {
      var href = a.getAttribute('href');
      if (!href || href === '#') return;
      var hp;
      try { hp = new URL(href, window.location.origin).pathname; } catch (e) { return; }
      hp = hp.replace(/\/index\.html$/, '/').replace(/\/+$/, '/');
      if ((hp === '/' && path === '/') || (hp !== '/' && path.indexOf(hp) === 0)) {
        a.classList.add('is-active');
      }
    });
    /* 二级菜单命中时，一级菜单（如「期刊」）也高亮 */
    document.querySelectorAll('.nav-sub a.is-active').forEach(function (a) {
      var wrap = a.closest('.nav-has-sub');
      var top = wrap && wrap.querySelector(':scope > a');
      if (top) top.classList.add('is-active');
    });
  }

  /* ---------- 9. 站外链接新标签页打开 ---------- */
  // 文章正文、闪念、友链、页脚、关于页，以及评论区（Waline 动态渲染）里的
  // http/https 外链统一 target=_blank；站内链接、锚点、mailto/tel 不动。
  var INTERNAL_HOSTS = { 'loria.are.ink': true, 'loria-clover.github.io': true };
  function markExternalLink(a) {
    if (!a || !a.getAttribute) return;
    var href = a.getAttribute('href');
    if (!href) return;
    var url;
    try { url = new URL(href, window.location.href); } catch (e) { return; }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
    if (url.hostname === window.location.hostname) return;
    if (INTERNAL_HOSTS[url.hostname]) return;
    a.setAttribute('target', '_blank');
    var rel = (a.getAttribute('rel') || '').split(/\s+/).filter(Boolean);
    ['noopener', 'noreferrer'].forEach(function (token) {
      if (rel.indexOf(token) < 0) rel.push(token);
    });
    a.setAttribute('rel', rel.join(' '));
  }
  function markExternalLinks(root) {
    var scope = root && root.querySelectorAll ? root : document;
    if (scope.tagName === 'A') markExternalLink(scope);
    scope.querySelectorAll('a[href]').forEach(markExternalLink);
  }
  function initExternalLinks() {
    markExternalLinks(document);
    // 评论区等动态内容：Waline 异步渲染/翻页后新出现的链接也要处理
    if (window.MutationObserver && document.body) {
      var observer = new MutationObserver(function (mutations) {
        mutations.forEach(function (m) {
          m.addedNodes.forEach(function (node) {
            if (node.nodeType === 1) markExternalLinks(node);
          });
          if (m.type === 'attributes' && m.target.tagName === 'A') {
            markExternalLink(m.target);
          }
        });
      });
      observer.observe(document.body, {
        childList: true, subtree: true,
        attributes: true, attributeFilter: ['href']
      });
    }
    // 兜底：点击瞬间再确认一次（覆盖任何漏网的动态链接）
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (a) markExternalLink(a);
    }, true);
  }

  /* ---------- 启动 ---------- */
  function ready(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn);
    } else { fn(); }
  }
  ready(function () {
    initReadingProgress();
    initBackToTop();
    initCodeCopy();
    initToc();
    initMobileMenu();
    initHeatmap();
    initSearch();
    initActiveNav();
    initExternalLinks();
  });
})();

/* loria-clover: 导航当前页高亮 */
(function(){try{var path=location.pathname;document.querySelectorAll('.site-nav a').forEach(function(a){var href=a.getAttribute('href');if(!href)return;var norm=href.endsWith('/')?href:href+'/';if(path===href||path===norm||(href!=='/'&&path.indexOf(norm)===0))a.classList.add('is-active');});}catch(e){}})();

/* 住客·萤火虫（2026-12-19）：趴页脚横线，克制但活着。
   白天几乎透明，暗色模式或本地夜里（19:00–06:00）呼吸微光、身体微晃、偶尔抖翅；
   鼠标靠近（<85px）或手机点它附近（<90px、没点中链接按钮）飞一小段弧线换线落下，
   飞完冷却 9 秒，指针先离开 170px 外才重新武装，不追光标、不连环躲；
   页脚在眼前时，隔 28–45 秒自己换一条线（首次约 7 秒），没人看就不飞；
   prefers-reduced-motion 时完全静止。 */
(function () {
  'use strict';
  var footer = document.querySelector('.site-footer');
  var fly = document.getElementById('loria-firefly');
  if (!footer || !fly) return;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
  var glow = fly.querySelector('.ff-glow');
  var svg = fly.querySelector('svg');

  /* 三条页脚横线上的落点：[线序号, 横向比例]，线 0=页脚顶线 1=导航线 2=底线 */
  var PERCHES = [[0, 0.8], [1, 0.16], [2, 0.62], [0, 0.3]];
  var current = 0, flying = false, armed = true, cooldownUntil = 0;

  function lineY(idx) {
    if (idx === 0) return 0;
    var sel = idx === 1 ? '.footer-nav' : '.footer-bottom';
    var el = footer.querySelector(sel);
    if (!el) return 0;
    return el.getBoundingClientRect().top - footer.getBoundingClientRect().top;
  }
  function perchPos(i) {
    var inner = footer.querySelector('.footer-inner') || footer;
    var fr = footer.getBoundingClientRect(), ir = inner.getBoundingClientRect();
    return {
      x: (ir.left - fr.left) + ir.width * PERCHES[i][1],
      y: lineY(PERCHES[i][0])
    };
  }
  function place(i) {
    var p = perchPos(i);
    fly.style.left = (p.x - 11) + 'px';
    fly.style.top = (p.y - 14) + 'px';
  }
  function center() {
    var r = fly.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  function updateLit() {
    var h = new Date().getHours();
    var night = h >= 19 || h < 6;
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    fly.classList.toggle('is-lit', night || dark);
  }
  updateLit();
  place(current);
  new MutationObserver(updateLit).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  var resizeTimer = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { if (!flying) place(current); }, 150);
  });

  function blink() {
    if (reduceMotion || flying || !glow || !glow.animate) return;
    var base = fly.classList.contains('is-lit') ? 0.8 : 0;
    glow.animate(
      [{ opacity: base }, { opacity: 1 }, { opacity: 0.08 }, { opacity: 1 }, { opacity: base }],
      { duration: 1000, easing: 'ease-in-out' }
    );
  }

  function flee() {
    var next = current;
    while (next === current) next = Math.floor(Math.random() * PERCHES.length);
    var from = perchPos(current), to = perchPos(next);
    var dx = to.x - from.x, dy = to.y - from.y;
    var lift = Math.min(44, 24 + Math.abs(dx) * 0.08);
    flying = true; armed = false;
    cooldownUntil = Date.now() + 9000;
    if (svg) svg.style.transform = dx < 0 ? 'scaleX(-1)' : '';
    fly.classList.add('is-flying');
    var anim = fly.animate([
      { transform: 'translate(0,0) rotate(0deg)' },
      { transform: 'translate(' + (dx * 0.5) + 'px,' + (dy * 0.5 - lift) + 'px) rotate(' + (dx < 0 ? 6 : -6) + 'deg)', offset: 0.55 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(0deg)' }
    ], { duration: 1300, easing: 'cubic-bezier(.45,.05,.35,1)' });
    anim.onfinish = function () {
      current = next;
      place(current);
      fly.classList.remove('is-flying');
      flying = false;
    };
  }

  if (!reduceMotion && finePointer) {
    var ticking = false, lastX = 0, lastY = 0;
    document.addEventListener('pointermove', function (e) {
      lastX = e.clientX; lastY = e.clientY;
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        var fr = footer.getBoundingClientRect();
        if (fr.bottom < -200 || fr.top > window.innerHeight + 200) return;
        var c = center();
        var d = Math.hypot(lastX - c.x, lastY - c.y);
        if (d > 170) armed = true;
        if (armed && !flying && d < 85 && Date.now() > cooldownUntil) flee();
      });
    }, { passive: true });
  }

  if (!reduceMotion) {
    document.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('a,button,summary,input,textarea,select,label')) return;
      var c = center();
      if (Math.hypot(e.clientX - c.x, e.clientY - c.y) < 90 && !flying) { blink(); flee(); }
    });
  }

  /* 自己逛：页脚在眼前才排班，首次约 7 秒，之后每 28–45 秒换一条线；
     页脚离开视口或页面切后台就取消，没人看不白飞。 */
  if (!reduceMotion && 'IntersectionObserver' in window) {
    var wanderTimer = null, footerSeen = false;
    function scheduleWander(first) {
      clearTimeout(wanderTimer);
      if (!footerSeen || document.hidden) return;
      var wait = first ? 7000 : 28000 + Math.random() * 17000;
      wanderTimer = setTimeout(function () {
        if (footerSeen && !document.hidden && !flying && Date.now() > cooldownUntil) flee();
        scheduleWander(false);
      }, wait);
    }
    new IntersectionObserver(function (entries) {
      footerSeen = entries[0].isIntersecting;
      scheduleWander(true);
    }, { threshold: 0.15 }).observe(footer);
    document.addEventListener('visibilitychange', function () { scheduleWander(true); });
  }
})();
