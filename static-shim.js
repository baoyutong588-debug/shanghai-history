/* Static copy of the Omeka S site (scripts/export_static_site.py): send the requests the pages would make to
   the server to the files saved next to this script. */
(function () {
    var me = document.currentScript;
    var BASE = me.src.replace(/static-shim\.js(\?.*)?$/, '');
    var SITE = '/s/shanghaihistory';
    var ARCHIVE = 's/shanghaihistory/item/index.html';
    var realFetch = window.fetch.bind(window);
    window.SHL_STATIC = {BASE: BASE, ARCHIVE: ARCHIVE, fetch: realFetch};
    // The archive page with a query (?q=…, filters): static-search.js works out the results in the browser.
    var here = location.href.split(/[?#]/)[0];
    var searching = location.search.length > 1 &&
        (here === BASE + ARCHIVE || here === BASE + ARCHIVE.replace(/index\.html$/, ''));
    if (searching) {
        document.documentElement.classList.add('shl-static-searching');
        document.write('<style>html.shl-static-searching .shl-archive-grid,html.shl-static-searching .shl-archive-pages,' +
            'html.shl-static-searching .shl-archive-status{visibility:hidden}</style>');
    }
    function fnv(s) {
        var b = new TextEncoder().encode(s), h = 0x811c9dc5;
        for (var i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 0x01000193) >>> 0; }
        return ('0000000' + h.toString(16)).slice(-8);
    }
    function local(path) { return BASE + path.replace(/^\//, ''); }
    function lang() {
        var c = document.documentElement.className;
        return c.indexOf('show-ko') !== -1 ? 'ko' : c.indexOf('show-en') !== -1 ? 'en' : 'zh';
    }
    var NOTICE = {
        zh: '静态展示版不支持检索和筛选。请通过建筑地图、特别专题或类别列表浏览。',
        ko: '정적 전시판에서는 검색과 필터를 사용할 수 없습니다. 건축 지도, 특별 기획, 분류 목록으로 둘러보세요.',
        en: 'Search and filters are not available in this static copy. Browse by the map, the special features or the category lists.'
    };

    // Map markers and popups (Mapping module, jQuery).
    if (window.jQuery) {
        jQuery.ajaxPrefilter(function (o, orig) {
            var u = String(orig.url || o.url || ''), d = orig.data || {};
            if (u.indexOf('/mapping/index/get-features') !== -1) {
                o.url = local('mapping/features/' + fnv(d.items_query + '|' + d.features_query + '|' + d.features_page) + '.json');
                o.data = ''; o.dataType = 'json';
            } else if (u.indexOf('/mapping/index/get-feature-popup-content') !== -1) {
                o.url = local('mapping/popup/' + d.feature_id + '.html');
                o.data = ''; o.dataType = 'text';
                o.dataFilter = function (text) { return String(text).split('{{BASE}}').join(BASE); };
            }
        });
    }

    // The theme scripts' fetch() calls.
    var LOCALHOST = /https?:\/\/localhost:8080\//g;
    function json(text) { return new Response(text, {headers: {'Content-Type': 'application/json'}}); }
    function apiFile(path) {
        return realFetch(local(path)).then(function (r) {
            if (!r.ok) { return null; }
            return r.text().then(function (t) { return t.replace(LOCALHOST, BASE); });
        });
    }
    window.fetch = function (input, init) {
        var u = typeof input === 'string' ? input : input.url, m;
        if (u.indexOf(BASE) === 0) { return realFetch(input, init); }   // already a saved file
        if (u.indexOf(location.origin) === 0) { u = u.slice(location.origin.length); }
        if ((m = u.match(/^\/api\/items\?(.*)$/))) {
            var ids = [];
            m[1].split('&').forEach(function (p) {
                var kv = p.split('=');
                if (decodeURIComponent(kv[0]) === 'id[]') { ids.push(kv[1]); }
            });
            return Promise.all(ids.map(function (id) { return apiFile('api/items/' + id + '.json'); }))
                .then(function (list) { return json('[' + list.filter(Boolean).join(',') + ']'); });
        }
        if ((m = u.match(/^\/api\/items\/(\d+)/))) {
            return apiFile('api/items/' + m[1] + '.json').then(function (t) { return t ? json(t) : new Response('', {status: 404}); });
        }
        if ((m = u.match(/^\/api\/mapping_features\?item_id=(\d+)/))) {
            return apiFile('api/mapping_features/item-' + m[1] + '.json').then(function (t) { return json(t || '[]'); });
        }
        if ((m = u.match(/^\/api\/media\/(\d+)/))) {
            return apiFile('api/media/' + m[1] + '.json').then(function (t) { return t ? json(t) : new Response('', {status: 404}); });
        }
        if (u.charAt(0) === '/' && u.charAt(1) !== '/') { return realFetch(local(u.split('?')[0]), init); }
        return realFetch(input, init);
    };

    // Links that scripts build from the site path ("/s/shanghaihistory/item/12") -> the saved pages.
    function fix(a) {
        var h = a.getAttribute('href');
        if (!h || h.charAt(0) !== '/' || h.charAt(1) === '/') { return; }
        var hash = h.indexOf('#') !== -1 ? h.slice(h.indexOf('#')) : '';
        var path = h.split('#')[0], query = path.split('?')[1];
        path = path.split('?')[0].replace(/\/$/, '');
        if (path === SITE + '/item' && query && query.indexOf('dossier=') === -1) { a.setAttribute('href', BASE + ARCHIVE + '?' + query); return; }
        if (query || path.indexOf(SITE) !== 0) { a.setAttribute('href', local('offline.html')); return; }
        a.setAttribute('href', local(path.replace(/\/$/, '') + '/index.html') + hash);
    }
    function fixAll(root) { Array.prototype.forEach.call((root || document).querySelectorAll('a[href^="/"]'), fix); }
    document.addEventListener('DOMContentLoaded', function () {
        fixAll();
        new MutationObserver(function (list) {
            list.forEach(function (rec) {
                Array.prototype.forEach.call(rec.addedNodes, function (n) {
                    if (n.nodeType !== 1) { return; }
                    if (n.matches && n.matches('a[href^="/"]')) { fix(n); }
                    fixAll(n);
                });
            });
        }).observe(document.body, {childList: true, subtree: true});
        // Search forms (the archive's, the header's): open the archive page with the query; static-search.js
        // runs it there.
        var KEEP = /^(q|person|photo|type|sort|yfrom|yto)$|^(btype|etype|district|category|style|period)\[\]$/;
        Array.prototype.forEach.call(document.querySelectorAll('form'), function (f) {
            f.addEventListener('submit', function (e) {
                e.preventDefault();
                var parts = [];
                new FormData(f).forEach(function (v, k) {
                    v = String(v).trim();
                    if (k === 'fulltext_search') { k = 'q'; }
                    if (v !== '' && KEEP.test(k)) { parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); }
                });
                location.href = BASE + ARCHIVE + (parts.length ? '?' + parts.join('&') : '');
            }, true);
        });
        if (searching) {
            var s = document.createElement('script');
            s.src = BASE + 'static-search.js';
            document.body.appendChild(s);
        }
    });
})();
