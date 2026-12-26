// 作品集：分類篩選 + 搜尋 + 載入更多
// 三者一起決定哪些卡片顯示，最後交給 Canvas 內建的 Isotope 排版。
(function () {
	var PAGE_SIZE = 24; // 一開始顯示幾張，每按一次「載入更多」再多顯示幾張

	var grid = document.getElementById('posts');
	var input = document.getElementById('works-search');
	var moreBtn = document.getElementById('works-more-btn');
	var emptyMsg = document.getElementById('works-empty');
	if (!grid || !input || !moreBtn) return;

	var items = Array.prototype.slice.call(grid.querySelectorAll(':scope > .entry'));
	var state = { category: '*', categoryFrom: null, query: '', limit: PAGE_SIZE, rest: 0 };

	// 搜尋範圍：標題、類型、作者、工作項目（縮寫和完整名稱）、日期、描述
	function normalize(s) {
		return (s || '').toLowerCase().replace(/\s+/g, ' ').trim();
	}
	items.forEach(function (el) {
		var parts = ['.entry-title', '.work-type', '.work-tags', '.work-authors', '.yt-date', '.entry-content'].map(function (sel) {
			var n = el.querySelector(sel);
			return n ? n.textContent : '';
		});
		el.querySelectorAll('.work-chip[title]').forEach(function (c) { parts.push(c.title); });
		el._searchText = normalize(parts.join(' '));
	});

	// 描述預設只顯示兩行，被截掉的可以點一下展開／收合
	function markClamped(el) {
		el.querySelectorAll('.work-note:not(.expanded)').forEach(function (n) {
			n.classList.toggle('is-clamped', n.scrollHeight > n.clientHeight + 1);
		});
	}
	grid.addEventListener('click', function (e) {
		var n = e.target.closest('.work-note');
		if (!n || e.target.closest('a')) return;
		if (!n.classList.contains('is-clamped') && !n.classList.contains('expanded')) return;
		n.classList.toggle('expanded');
	});

	// 服務圖示的名稱（混音／Mixing／ミキシング…）也是搜尋關鍵字，會找出整個類別的作品，
	// 不是比對文字：標籤是英文，而描述裡的「強力錄音室」又會被「錄音」誤中。
	var serviceLinks = Array.prototype.slice.call(document.querySelectorAll('[data-works-filter]'));
	var keywords = {}; // 關鍵字 → 分類 selector
	serviceLinks.forEach(function (a) {
		var names = window.I18N ? ['zh', 'en', 'ja'].map(function (l) { return I18N.t(a.getAttribute('data-i18n'), null, l); }) : [a.textContent];
		names.forEach(function (n) { keywords[normalize(n)] = a.getAttribute('data-works-filter'); });
	});

	function matches(el) {
		if (state.category !== '*' && !el.matches(state.category)) return false;
		if (!state.query) return true;
		if (keywords.hasOwnProperty(state.query)) return el.matches(keywords[state.query]);
		// 空白分開的每個關鍵字都要符合
		return state.query.split(' ').every(function (word) {
			return el._searchText.indexOf(word) !== -1 || (keywords.hasOwnProperty(word) && el.matches(keywords[word]));
		});
	}

	// 延後載入：卡片真的被顯示時才載入影片和推文，沒顯示的卡片不下載
	var twitterRequested = false;
	var relayoutTimer = null;
	var resizeObserver = window.ResizeObserver ? new ResizeObserver(function () {
		clearTimeout(relayoutTimer);
		relayoutTimer = setTimeout(function () {
			items.forEach(function (el) { if (el._activated) markClamped(el); });
			if (iso) iso.layout();
		}, 100);
	}) : null;
	function activate(el) {
		if (el._activated) return;
		el._activated = true;
		// <source data-src> / <img data-src> / <iframe data-src>：補上 src
		var lazy = el.querySelectorAll('[data-src]');
		lazy.forEach(function (m) { m.setAttribute('src', m.getAttribute('data-src')); m.removeAttribute('data-src'); });
		el.querySelectorAll('video').forEach(function (v) { if (lazy.length) v.load(); });
		// 圖片、推文載入後卡片高度會變，自動重新排版
		if (resizeObserver) resizeObserver.observe(el);
		requestAnimationFrame(function () { markClamped(el); });
		// 推文：第一次有推文卡片顯示時才載入 Twitter 的程式
		if (el.querySelector('blockquote.twitter-tweet')) {
			if (window.twttr && twttr.widgets) {
				twttr.widgets.load(el);
			} else if (!twitterRequested) {
				twitterRequested = true;
				var s = document.createElement('script');
				s.async = true;
				s.src = 'https://platform.twitter.com/widgets.js';
				s.charset = 'utf-8';
				document.body.appendChild(s);
			}
		}
	}

	var iso = null;
	function apply() {
		var matched = items.filter(matches);
		var shown = new Set(matched.slice(0, state.limit));
		shown.forEach(activate);
		var filterFn = function (a) {
			var el = a instanceof Element ? a : this; // 相容不同版本 Isotope 的呼叫方式
			return shown.has(el);
		};
		if (iso) {
			iso.arrange({ filter: filterFn });
		} else {
			items.forEach(function (el) { el.style.display = shown.has(el) ? '' : 'none'; });
		}
		state.rest = matched.length - shown.size;
		moreBtn.hidden = state.rest <= 0;
		updateTexts();
		emptyMsg.hidden = matched.length > 0;
	}

	// 會隨語言切換的文字（翻譯在 data/i18n.yml，由 js/i18n.js 提供）
	function t(key, vars, fallback) {
		return window.I18N ? I18N.t(key, vars) : fallback;
	}
	var filterBtn = document.getElementById('grid-filter-btn');
	function updateTexts() {
		moreBtn.textContent = t('ui.load_more', { n: state.rest }, '載入更多（還有 ' + state.rest + ' 件）');
		// 選了分類時按鈕顯示點選的那個項目的文字；All 時顯示各語言的「作品分類 (ALL)」
		if (filterBtn && state.category !== '*') filterBtn.textContent = state.categoryFrom.textContent.trim();
		else if (filterBtn && window.I18N) filterBtn.innerHTML = I18N.t('works.02');
	}
	document.addEventListener('i18n:change', updateTexts);

	function setCategory(selector, from) {
		state.category = selector;
		state.categoryFrom = from;
		state.limit = PAGE_SIZE;
		apply();
	}

	// 分類選單（取代 Canvas 原本的綁定，才能和搜尋、載入更多一起運作）
	document.querySelectorAll('#dropdown-filter [data-filter]').forEach(function (a) {
		a.addEventListener('click', function (e) {
			e.preventDefault();
			if (filledBy) fillSearch(null); // 圖示填的關鍵字不要和選單的分類疊在一起
			setCategory(a.getAttribute('data-filter') || '*', a);
			// 點選後收起選單
			var menu = a.closest('.dropdown');
			if (menu) menu.querySelectorAll('.show').forEach(function (n) { n.classList.remove('show'); });
		});
	});

	var clearBtn = document.getElementById('works-search-clear');
	var timer = null;
	function search(now) {
		clearTimeout(timer);
		filledBy = null;
		if (clearBtn) clearBtn.hidden = input.value === '';
		var run = function () {
			var q = normalize(input.value);
			if (q === state.query) return;
			state.query = q;
			state.limit = PAGE_SIZE;
			apply();
		};
		if (now) run(); else timer = setTimeout(run, 150);
	}
	function clearSearch() {
		input.value = '';
		search(true);
		input.focus();
	}
	input.addEventListener('input', function () { search(false); });
	input.addEventListener('search', function () { search(true); }); // 部分瀏覽器按 Enter 或內建清除時觸發
	input.addEventListener('keydown', function (e) {
		if (e.key === 'Escape' && input.value) { e.preventDefault(); clearSearch(); }
	});
	if (clearBtn) clearBtn.addEventListener('click', clearSearch);

	// 服務圖示（作曲、編曲、錄音、混音）：把名稱填進搜尋框來篩選，捲動由 Canvas 的 data-scrollto 處理
	var filledBy = null; // 搜尋框目前是哪個圖示填的；使用者自己改過就不算
	function fillSearch(a) {
		clearTimeout(timer);
		filledBy = a;
		input.value = a ? a.textContent.trim() : '';
		state.query = normalize(input.value);
		if (clearBtn) clearBtn.hidden = !a;
	}
	serviceLinks.forEach(function (a) {
		a.addEventListener('click', function (e) {
			e.preventDefault();
			fillSearch(a);
			setCategory('*', null);
		});
	});
	document.addEventListener('i18n:change', function () { if (filledBy) fillSearch(filledBy); }); // 換語言時關鍵字跟著換

	function loadMore() {
		state.limit += PAGE_SIZE;
		apply();
	}
	moreBtn.addEventListener('click', loadMore);

	// 捲到按鈕附近時自動載入下一批（按鈕保留，不支援的瀏覽器仍可手動按）
	if (window.IntersectionObserver) {
		var nearBottom = false;
		var autoTimer = null;
		// 點選單捲到下面的區塊時，途中會經過這裡；這時不自動載入，免得頁面變長、停錯位置
		var navScrollUntil = 0;
		document.addEventListener('click', function (e) {
			if (e.target.closest && e.target.closest('.one-page-menu a, a[data-scrollto]')) navScrollUntil = Date.now() + 1600;
		}, true);
		var autoLoad = function () {
			clearTimeout(autoTimer);
			if (!nearBottom || moreBtn.hidden || Date.now() < navScrollUntil) return;
			loadMore();
			// 等 Isotope 排版動畫結束，如果按鈕還在視窗附近（卡片不夠高）就再載一批
			autoTimer = setTimeout(autoLoad, 600);
		};
		new IntersectionObserver(function (entries) {
			nearBottom = entries[entries.length - 1].isIntersecting;
			if (nearBottom) autoLoad();
		}, { rootMargin: '0px 0px 600px 0px' }).observe(moreBtn);
	}

	// 等 Canvas 建好 Isotope 再接手；等不到（例如外掛載入失敗）就直接用 display 切換
	var tries = 0;
	(function waitForIsotope() {
		var inst = window.jQuery && jQuery(grid).data('isotope');
		if (inst) {
			iso = inst;
			apply();
		} else if (++tries < 100) {
			setTimeout(waitForIsotope, 100);
		} else {
			apply();
		}
	})();
})();

// 作品區上方的統計數字：捲到畫面上時從 0 遞增到目標值（每次重新進入畫面都會再跑一次）
(function () {
	var nums = document.querySelectorAll('[data-count-to]');
	if (!nums.length || !('IntersectionObserver' in window)) return;
	var DURATION = 2000;
	var easeOut = function (t) { return 1 - Math.pow(1 - t, 3); };
	function run(el) {
		var target = parseInt(el.getAttribute('data-count-to'), 10) || 0;
		var start = null;
		cancelAnimationFrame(el._countRaf);
		(function step(now) {
			if (start === null) start = now;
			var t = Math.min((now - start) / DURATION, 1);
			el.textContent = Math.round(target * easeOut(t));
			if (t < 1) el._countRaf = requestAnimationFrame(step);
		})(performance.now());
	}
	var io = new IntersectionObserver(function (entries) {
		entries.forEach(function (e) {
			if (e.isIntersecting) run(e.target);
			else { cancelAnimationFrame(e.target._countRaf); e.target.textContent = '0'; }
		});
	}, { threshold: 0.6 });
	nums.forEach(function (el) { el.textContent = '0'; io.observe(el); });
})();

// data-open-toggle：捲到某一題常見問題時，順便把它展開（已經展開就不動）
document.querySelectorAll('a[data-open-toggle]').forEach(function (a) {
	a.addEventListener('click', function () {
		var item = document.querySelector(a.getAttribute('data-scrollto'));
		if (item && !item.classList.contains('toggle-active')) item.querySelector('.toggle-header').click();
	});
});
