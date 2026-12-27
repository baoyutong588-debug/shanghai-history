/*
 * 中文 / 한국어 / English language switch for the Foundation theme.
 *
 * - Page content marks each version with lang="zh-Hans", lang="ko" or lang="en". Only the current language is
 *   shown (see lang-toggle.css).
 * - Plain text written as "中文 · 한국어 · English" (page titles, navigation labels, the browser tab title) is
 *   split and shows only the current language. The English part is optional: without it, English mode shows
 *   the Chinese.
 * - The choice is kept in localStorage. On the first visit it follows the browser language: zh -> 中文,
 *   ko -> 한국어, anything else -> English.
 * The <html> class is set as soon as this file loads in <head>, so the page doesn't flash all languages.
 */
(function () {
    var KEY = 'shl-lang';
    var LANGS = [
        {code: 'zh', label: '中文', name: '中文'},
        {code: 'ko', label: '한국어', name: '한국어'},
        {code: 'en', label: 'EN', name: 'English'}
    ];
    var ATTR = {zh: 'zh-Hans', ko: 'ko', en: 'en'};
    var HANGUL = /[가-힯]/;
    var HAN = /[一-鿿]/;
    var CJK = /[　-鿿가-힯]/;
    var root = document.documentElement;

    function valid(code) { return code === 'zh' || code === 'ko' || code === 'en'; }
    function stored() {
        try { return localStorage.getItem(KEY); } catch (e) { return null; }
    }
    function store(code) {
        try { localStorage.setItem(KEY, code); } catch (e) { /* private mode: just don't remember */ }
    }
    function initial() {
        var s = stored();
        if (valid(s)) { return s; }
        var nav = (navigator.language || '').toLowerCase();
        if (nav.indexOf('zh') === 0) { return 'zh'; }
        if (nav.indexOf('ko') === 0) { return 'ko'; }
        return 'en';
    }

    var lang = initial();
    root.classList.add('show-' + lang);

    function kind(text) {
        if (HANGUL.test(text)) { return 'ko'; }
        if (HAN.test(text)) { return 'zh'; }
        if (/[A-Za-z]/.test(text) && !CJK.test(text)) { return 'en'; }
        return null;
    }

    // "上海建筑地图 · 상하이 건축 지도 · Shanghai Architecture Map · 상하이 역사자료" -> segments.
    // A Chinese part, then a Korean part, then optionally an English part, is one translated phrase.
    var siteTitle = null;  // the site's own name is never a translation of the part before it
    // The site's name in each language (Omeka stores one title; it is shown in the header and the tab title).
    var SITE_NAME = {zh: '上海历史资料', ko: '상하이 역사자료', en: 'Shanghai History Archive'};
    function segments(text) {
        var parts = text.split(' · ');
        var out = [];
        for (var i = 0; i < parts.length; i++) {
            if (kind(parts[i]) === 'zh' && kind(parts[i + 1]) === 'ko' && parts[i + 1] !== siteTitle) {
                var phrase = {zh: parts[i], ko: parts[i + 1]};
                i++;
                if (kind(parts[i + 1]) === 'en') {
                    phrase.en = parts[i + 1];
                    i++;
                }
                out.push(phrase);
            } else {
                out.push(parts[i]);
            }
        }
        return out;
    }

    var originalTitle = document.title;
    var itemTitle = null;  // {el, zh, translations: {ko: …}} on item pages
    function setTitle() {
        var t = segments(originalTitle).filter(function (s) {
            return s !== 'My Digital Archive';   // Omeka's installation title
        }).map(function (s) {
            if (typeof s === 'string') { return s === siteTitle ? SITE_NAME[lang] : s; }
            return s[lang] || s.zh;
        }).join(' · ');
        if (itemTitle && itemTitle.translations[lang]) {
            t = t.replace(itemTitle.zh, itemTitle.translations[lang]);
        }
        document.title = t;
    }

    /*
     * Item pages: Omeka renders each property as .property > dd.value, with lang="ko"/"en" on translated values.
     * In a language that has a translation for a property, hide that property's untagged (Chinese) values;
     * otherwise keep the Chinese so nothing goes blank. Tagged values of other languages are hidden by CSS.
     */
    function syncItemValues() {
        Array.prototype.forEach.call(document.querySelectorAll('.property'), function (prop) {
            var values = Array.prototype.slice.call(prop.querySelectorAll('.value'));
            var has = lang !== 'zh' && values.some(function (v) {
                return (v.getAttribute('lang') || '').toLowerCase().indexOf(lang) === 0;
            });
            values.forEach(function (v) {
                v.classList.toggle('shl-orig-hidden', has && !v.hasAttribute('lang'));
            });
        });
        if (itemTitle) {
            itemTitle.el.textContent = itemTitle.translations[lang] || itemTitle.zh;
        }
    }

    function findItemTitle() {
        var el = document.querySelector('#content h2 .title');
        if (!el) { return; }
        var zh = el.textContent.trim();
        var translations = {};
        Array.prototype.forEach.call(document.querySelectorAll('.property'), function (prop) {
            var vals = Array.prototype.slice.call(prop.querySelectorAll('.value'));
            if (!vals.some(function (v) { return !v.hasAttribute('lang') && v.textContent.trim() === zh; })) { return; }
            vals.forEach(function (v) {
                var l = (v.getAttribute('lang') || '').toLowerCase().slice(0, 2);
                if (l === 'ko' || l === 'en') { translations[l] = v.textContent.trim(); }
            });
        });
        if (translations.ko || translations.en) { itemTitle = {el: el, zh: zh, translations: translations}; }
    }

    // Wrap translated phrases inside navigation and headings into <span lang> elements, once.
    function wrapPhrases(scope) {
        var walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, null);
        var nodes = [];
        while (walker.nextNode()) {
            if (walker.currentNode.nodeValue.indexOf(' · ') !== -1) { nodes.push(walker.currentNode); }
        }
        nodes.forEach(function (node) {
            var segs = segments(node.nodeValue);
            if (!segs.some(function (s) { return typeof s !== 'string'; })) { return; }
            var frag = document.createDocumentFragment();
            segs.forEach(function (s, i) {
                if (i > 0) { frag.appendChild(document.createTextNode(' · ')); }
                if (typeof s === 'string') {
                    frag.appendChild(document.createTextNode(s));
                    return;
                }
                LANGS.forEach(function (l) {
                    var el = document.createElement('span');
                    el.setAttribute('lang', ATTR[l.code]);
                    el.textContent = s[l.code] || s.zh;
                    frag.appendChild(el);
                });
            });
            node.parentNode.replaceChild(frag, node);
        });
    }

    function apply(code, group) {
        lang = code;
        root.classList.remove('show-zh', 'show-ko', 'show-en');
        root.classList.add('show-' + lang);
        syncItemValues();
        setTitle();
        if (group) {
            Array.prototype.forEach.call(group.querySelectorAll('button'), function (b) {
                var on = b.getAttribute('data-lang') === lang;
                b.setAttribute('aria-pressed', on ? 'true' : 'false');
                b.classList.toggle('is-active', on);
            });
        }
    }

    document.addEventListener('DOMContentLoaded', function () {
        var st = document.querySelector('.site-title-label');
        siteTitle = st ? st.textContent.trim() : null;
        if (st) {
            st.innerHTML = '<span lang="zh-Hans">' + SITE_NAME.zh + '</span><span lang="ko">' + SITE_NAME.ko +
                '</span><span lang="en">' + SITE_NAME.en + '</span>';
        }
        findItemTitle();
        // .sticky: the page's side menu of sub-pages (e.g. on 特别专题), built from the navigation labels.
        ['#main-nav', '#offcanvas-nav', '#content h1', '#content h2', '.breadcrumbs', '.shl-footer-nav', '.sticky'].forEach(function (sel) {
            Array.prototype.forEach.call(document.querySelectorAll(sel), wrapPhrases);
        });

        var group = document.createElement('div');
        group.className = 'lang-switch';
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', '语言 · 언어 · Language');
        group.innerHTML = '<i class="fas fa-language" aria-hidden="true"></i>';
        LANGS.forEach(function (l) {
            var b = document.createElement('button');
            b.type = 'button';
            b.setAttribute('data-lang', l.code);
            b.setAttribute('lang', ATTR[l.code]);
            b.setAttribute('title', l.name);
            b.className = 'lang-switch-option';
            b.textContent = l.label;
            b.addEventListener('click', function () {
                store(l.code);
                apply(l.code, group);
            });
            group.appendChild(b);
        });
        var search = document.querySelector('#dropdown-bar .search-toggle');
        if (search) {
            search.parentNode.insertBefore(group, search);
        } else {
            group.classList.add('lang-switch-floating');
            document.body.appendChild(group);
        }
        apply(lang, group);
    });
})();
