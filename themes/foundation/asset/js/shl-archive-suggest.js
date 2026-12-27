/*
 * Suggestions under the 资料库 search box and the 相关人物 box (replaces the browser's <datalist>, which
 * listed hundreds of names at once, in no useful order, without Korean / English names).
 *
 * Data: <script type="application/json" id="shl-suggest-data"> written by view/omeka/site/item/browse.phtml:
 *   {people: [[name, records], ...], buildings: [name, ...], aliases: [[alias, chinese], ...]}
 * Inputs opt in with data-suggest="all" (people + buildings + aliases) or "people".
 *
 * At most 8 suggestions: names starting with the typed text first, then names containing it; people before
 * buildings when equal. In the keyword box only the last word is completed ("鲁迅 旧" -> "鲁迅 旧居").
 * Keys: ↑ ↓ to move, Enter to choose, Esc to close. Choosing in the keyword box searches at once.
 * Typing with an input method (pinyin, Hangul) is ignored until the word is committed.
 */
(function () {
    'use strict';
    var dataEl = document.getElementById('shl-suggest-data');
    if (!dataEl) return;
    var data;
    try { data = JSON.parse(dataEl.textContent); } catch (e) { return; }

    var norm = function (s) { return String(s).toLowerCase().replace(/[\s\-·•．.'’_]+/g, ''); };
    var LABEL = {
        person: '<span lang="zh-Hans">人物</span><span lang="ko">인물</span><span lang="en">Person</span>',
        building: '<span lang="zh-Hans">建筑</span><span lang="ko">건축</span><span lang="en">Building</span>',
        term: '<span lang="zh-Hans">地点·词</span><span lang="ko">장소·용어</span><span lang="en">Place / term</span>',
        alias: '<span lang="zh-Hans">译名</span><span lang="ko">번역명</span><span lang="en">Translation</span>'
    };
    var esc = function (s) {
        return String(s).replace(/[&<>"]/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]; });
    };
    // Candidates: {value, kind, key (normalised text to match), note}
    var people = (data.people || []).map(function (p, i) {
        return {value: p[0], kind: 'person', key: norm(p[0]), n: p[1], rank: i};
    });
    var buildings = (data.buildings || []).map(function (b, i) {
        return {value: b, kind: 'building', key: norm(b), rank: 1000 + i};
    });
    var aliases = (data.aliases || []).map(function (a, i) {
        return {value: a[1], kind: 'alias', key: norm(a[0]), alias: a[0], rank: 500 + i};
    });
    // The Chinese side of the aliases (place names, terms such as 武康路, 外滩, 淞沪) is suggested too.
    var known = {};
    people.concat(buildings).forEach(function (c) { known[c.value] = true; });
    var terms = [];
    aliases.forEach(function (a) {
        if (known[a.value]) return;
        known[a.value] = true;
        terms.push({value: a.value, kind: 'term', key: norm(a.value), rank: 300 + terms.length});
    });

    function find(text, scope) {
        var q = norm(text);
        if (!q) return [];
        var pool = scope === 'people' ? people.concat(aliases) : people.concat(terms, aliases, buildings);
        var hits = [];
        pool.forEach(function (c) {
            var pos = c.key.indexOf(q);
            if (pos === -1 || (pos > 0 && c.kind === 'alias')) return;   // aliases: from the start only (루 ≠ 우캉루)
            hits.push({c: c, score: (pos === 0 ? 0 : 1) * 10000 + c.rank});
        });
        hits.sort(function (a, b) { return a.score - b.score; });
        var seen = {}, out = [];
        for (var i = 0; i < hits.length && out.length < 8; i++) {
            var c = hits[i].c;
            if (seen[c.value]) continue;   // an alias and the name itself
            seen[c.value] = true;
            out.push(c);
        }
        return out;
    }

    function highlight(value, text) {
        var i = value.toLowerCase().indexOf(String(text).toLowerCase());
        if (i === -1 || !text) return esc(value);
        return esc(value.slice(0, i)) + '<mark>' + esc(value.slice(i, i + text.length)) + '</mark>' + esc(value.slice(i + text.length));
    }

    function setup(input) {
        var scope = input.getAttribute('data-suggest');
        var multi = scope === 'all';   // keyword box: complete the last word only
        var box = document.createElement('ul');
        box.className = 'shl-suggest';
        box.setAttribute('role', 'listbox');
        box.hidden = true;
        input.parentNode.appendChild(box);
        input.setAttribute('role', 'combobox');
        input.setAttribute('aria-autocomplete', 'list');
        input.setAttribute('aria-expanded', 'false');
        var items = [], active = -1, composing = false;

        var lastWord = function () {
            if (!multi) return input.value.trim();
            var parts = input.value.split(/\s+/);
            return parts[parts.length - 1];
        };
        var close = function () {
            box.hidden = true;
            input.setAttribute('aria-expanded', 'false');
            active = -1;
        };
        var render = function () {
            var word = lastWord();
            items = find(word, scope);
            if (!items.length || (items.length === 1 && items[0].value === word)) { close(); return; }
            box.innerHTML = items.map(function (c, i) {
                var extra = '';
                if (c.kind === 'alias') extra = '<span class="shl-suggest-alias">' + highlight(c.alias, word) + '</span>';
                else if (c.kind === 'person' && c.n) extra = '<span class="shl-suggest-n">' + c.n + '</span>';
                return '<li role="option" data-i="' + i + '"' + (i === active ? ' class="is-active" aria-selected="true"' : '') + '>'
                    + '<span class="shl-suggest-kind is-' + c.kind + '">' + LABEL[c.kind] + '</span><span class="shl-suggest-name">' + (c.kind === 'alias' ? esc(c.value) : highlight(c.value, word)) + '</span>' + extra + '</li>';
            }).join('');
            box.hidden = false;
            input.setAttribute('aria-expanded', 'true');
        };
        var choose = function (i) {
            var c = items[i];
            if (!c) return;
            if (multi) {
                var parts = input.value.split(/\s+/);
                parts[parts.length - 1] = c.value;
                input.value = parts.join(' ');
            } else {
                input.value = c.value;
            }
            close();
            if (multi && input.form) input.form.submit();
        };

        input.addEventListener('compositionstart', function () { composing = true; });
        input.addEventListener('compositionend', function () { composing = false; active = -1; render(); });
        input.addEventListener('input', function (e) {
            if (composing || e.isComposing) return;
            active = -1;
            render();
        });
        input.addEventListener('keydown', function (e) {
            if (box.hidden || composing || e.isComposing) return;
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length + 1) % (items.length + 1);
                if (active === items.length) active = -1;
                render();
            } else if (e.key === 'Enter' && active >= 0) {
                e.preventDefault();
                choose(active);
            } else if (e.key === 'Escape') {
                close();
            }
        });
        // mousedown (not click) so the choice is made before the input loses focus
        box.addEventListener('mousedown', function (e) {
            var li = e.target.closest('li[data-i]');
            if (!li) return;
            e.preventDefault();
            choose(+li.getAttribute('data-i'));
        });
        input.addEventListener('blur', function () { setTimeout(close, 100); });
    }

    Array.prototype.forEach.call(document.querySelectorAll('input[data-suggest]'), setup);
})();
