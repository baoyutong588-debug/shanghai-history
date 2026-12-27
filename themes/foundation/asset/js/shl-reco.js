/*
 * "You might also like" on building item pages.
 * Reads asset/data/reco/<id>.json (built offline by scripts/build_recommendations.py) and, if the current item
 * has recommendations, appends a section to #content with up to six similar buildings and the reasons.
 * Every label carries lang="zh-Hans" / "ko" / "en", so the language switch (lang-toggle.css) applies to it.
 * Nothing is tracked or sent anywhere.
 */
(function () {
    var DATA = '/themes/foundation/asset/data/reco/';   // <item id>.json, one per building

    function el(tag, cls, html) {
        var e = document.createElement(tag);
        if (cls) { e.className = cls; }
        if (html !== undefined) { e.innerHTML = html; }
        return e;
    }
    function esc(s) {
        return String(s).replace(/[&<>"]/g, function (c) {
            return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c];
        });
    }
    function tri(zh, ko, en) {
        return '<span lang="zh-Hans">' + esc(zh) + '</span><span lang="ko">' + esc(ko) + '</span><span lang="en">' +
            esc(en) + '</span>';
    }

    document.addEventListener('DOMContentLoaded', function () {
        if (!document.body.classList.contains('item') || !document.body.classList.contains('show')) { return; }
        var m = location.pathname.match(/^(\/s\/[^/]+)\/item\/(\d+)/);
        var content = document.getElementById('content');
        if (!m || !content) { return; }
        var sitePath = m[1], id = m[2];
        fetch(DATA + id + '.json', {credentials: 'same-origin'})
            .then(function (r) { return r.ok ? r.json() : null; })   // 404: no recommendations for this item
            .then(function (recs) {
                if (!recs || !recs.length) { return; }
                var section = el('section', 'shl-reco');
                section.appendChild(el('h3', 'shl-reco-title', tri('你可能也会喜欢', '이런 곳은 어때요', 'You Might Also Like')));
                var grid = el('div', 'shl-reco-grid');
                recs.forEach(function (r) {
                    var card = el('a', 'shl-reco-card');
                    card.href = sitePath + '/item/' + r.id;
                    var pic = r.thumb
                        ? '<span class="shl-reco-thumb"><img src="' + esc(r.thumb) + '" alt="" loading="lazy"></span>'
                        : '<span class="shl-reco-thumb shl-reco-noimg">' + esc((r.title || '·').charAt(0)) + '</span>';
                    var reasons = (r.reasons || []).map(function (x) {
                        return '<span class="shl-reco-reason">' + tri(x[0], x[1], x[2]) + '</span>';
                    }).join('');
                    card.innerHTML = pic + '<span class="shl-reco-body"><span class="shl-reco-name">' + esc(r.title) +
                        '</span>' + reasons + '</span>';
                    grid.appendChild(card);
                });
                section.appendChild(grid);
                section.appendChild(el('p', 'shl-reco-note', tri(
                    '依据建筑类型、设计者、人物、历史事件、风格、年代与步行距离推荐。',
                    '건축 유형, 설계자, 인물, 역사적 사건, 양식, 연대, 도보 거리를 바탕으로 추천합니다.',
                    'Suggested by building type, architect, people, events, style, decade and walking distance.')));
                // Right-hand column: the page's own content moves into a main column and the recommendations
                // sit beside it, one under another (CSS: .shl-has-reco; on narrow screens they stay below).
                var main = el('div', 'shl-item-main');
                while (content.firstChild) { main.appendChild(content.firstChild); }
                content.appendChild(main);
                content.appendChild(section);
                content.classList.add('shl-has-reco');
                // The item's map (if any) is now narrower: let Leaflet re-measure it.
                window.dispatchEvent(new Event('resize'));
            })
            .catch(function () { /* no recommendations: show nothing */ });
    });
})();
