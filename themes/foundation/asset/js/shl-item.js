/*
 * Item pages (buildings and historical events), on screen:
 *  - The English "Item" label under the title becomes 建筑 / 历史事件 (in the current language).
 *  - Buildings: a "历史事件" timeline of every event linked to the building (dates normalised as on the 资料库
 *    page), a "地图位置" link to the map further down, and the PDF button opens the 建筑档案 (building + all its
 *    events, ?dossier=<id>) instead of printing this page alone.
 *  - Events: a box at the top, "发生在 <building>", with the other events of the same building around this one.
 *  Omeka's generic "Linked resources" table (English, unstyled) is hidden; the timeline above replaces it.
 * Data: asset/data/shl-categories.json (made by scripts/build_item_categories.py: which events belong to which
 * building, their dates) and the public read-only API for titles and thumbnails. Nothing is sent anywhere else.
 */
(function () {
    var DATA = '/themes/foundation/asset/data/shl-categories.json';
    var SIBLINGS = 8;   // other events shown on an event page

    function esc(s) {
        return String(s).replace(/[&<>"]/g, function (c) {
            return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c];
        });
    }
    function tri(zh, ko, en) {
        return '<span lang="zh-Hans">' + esc(zh) + '</span><span lang="ko">' + esc(ko) + '</span><span lang="en">' +
            esc(en) + '</span>';
    }
    function el(tag, cls, html) {
        var e = document.createElement(tag);
        if (cls) { e.className = cls; }
        if (html !== undefined) { e.innerHTML = html; }
        return e;
    }
    function getJSON(url) {
        return fetch(url, {credentials: 'same-origin'}).then(function (r) { return r.ok ? r.json() : null; });
    }
    // "1937-08-13" -> "1937.8.13", "1937-08-00" -> "1937.8", "1937-00-00" -> "1937"; spans "1950–1955".
    function shortDate(d) {
        if (!d) { return ''; }
        function one(s) {
            var p = s.split('-').map(Number);
            return p[0] + (p[1] ? '.' + p[1] + (p[2] ? '.' + p[2] : '') : '');
        }
        var a = one(d[0]), b = one(d[1]);
        return a === b ? a : (d[0].slice(0, 4) === d[1].slice(0, 4) ? a : d[0].slice(0, 4) + '–' + d[1].slice(0, 4));
    }
    // Event titles are "建筑名：句子"; the building is shown separately.
    function sentence(title) {
        var i = title.indexOf('：');
        var s = i !== -1 && i < 30 ? title.slice(i + 1) : title;
        return s.replace(/^\d{4}[年\-.～~][^，,]{0,24}?[，,]\s*/, '').replace(/[\s，。、；：,.;:]+$/, '');
    }
    function itemsById(ids) {
        if (!ids.length) { return Promise.resolve({}); }
        var q = ids.map(function (id) { return 'id[]=' + id; }).join('&');
        return getJSON('/api/items?' + q + '&per_page=' + ids.length).then(function (list) {
            var out = {};
            (list || []).forEach(function (it) { out[it['o:id']] = it; });
            return out;
        });
    }

    document.addEventListener('DOMContentLoaded', function () {
        var body = document.body;
        if (!body.classList.contains('item') || !body.classList.contains('show')) { return; }
        var m = location.pathname.match(/^(\/s\/[^/]+)\/item\/(\d+)/);
        var titleBox = document.querySelector('#content .resource-title');
        if (!m || !titleBox) { return; }
        var sitePath = m[1], id = Number(m[2]);

        getJSON(DATA).then(function (data) {
            if (!data || !data.items) { return; }
            var items = data.items;
            var isBuilding = String(id) in items.building || String(id) in (items.links || {});
            var buildingOf = {};
            Object.keys(items.links || {}).forEach(function (b) {
                items.links[b].forEach(function (e) { if (!(e in buildingOf)) { buildingOf[e] = Number(b); } });
            });
            var isEvent = !isBuilding && (String(id) in (items.event || {}) || id in buildingOf);

            var label = titleBox.querySelector('.label');
            if (label && (isBuilding || isEvent)) {
                label.innerHTML = isBuilding ? tri('建筑', '건축', 'Building') : tri('历史事件', '역사적 사건', 'Event');
                label.classList.add('shl-kind-badge', isBuilding ? 'is-building' : 'is-event');
            }
            if (isBuilding || isEvent) { body.classList.add(isBuilding ? 'shl-building-page' : 'shl-event-page'); }
            var present = {};
            (items.present || []).forEach(function (e) { present[e] = true; });

            if (isBuilding) {
                // PDF: the 建筑档案 (building and all its events in one file)
                var btn = titleBox.querySelector('.shl-pdf-btn');
                if (btn) {
                    var a = el('a', 'shl-pdf-btn',
                        '<i class="fas fa-file-pdf" aria-hidden="true"></i>' +
                        tri('下载 PDF（建筑＋历史事件）', 'PDF 다운로드 (건축＋역사)', 'Download PDF (building + events)'));
                    a.href = sitePath + '/item?dossier=' + id;
                    a.target = '_blank';
                    a.rel = 'noopener';
                    btn.parentNode.replaceChild(a, btn);
                }
                // Map link
                var map = document.getElementById('mapping-section');
                if (map) {
                    var ml = el('a', 'shl-map-jump', '<i class="fas fa-map-marker-alt" aria-hidden="true"></i>' +
                        tri('地图位置', '지도 위치', 'On the map'));
                    ml.href = '#mapping-section';
                    titleBox.appendChild(ml);
                }
                // Timeline of the building's events
                var evIds = (items.links || {})[id] || [];
                if (!evIds.length) { return; }
                itemsById(evIds).then(function (byId) {
                    var dated = evIds.filter(function (e) { return byId[e] && !present[e]; });
                    var now = evIds.filter(function (e) { return byId[e] && present[e]; });
                    if (!dated.length && !now.length) { return; }
                    var sec = el('section', 'shl-item-timeline');
                    sec.appendChild(el('h3', 'shl-item-h', tri('历史事件', '역사적 사건', 'Historical events') +
                        '<span class="shl-item-count">' + dated.length + '</span>'));
                    var ol = el('ol', 'shl-item-tl');
                    dated.forEach(function (e) {
                        var li = el('li');
                        li.innerHTML = '<a href="' + sitePath + '/item/' + e + '"><span class="shl-tl-date">' +
                            esc(shortDate(items.date[e]) || '—') + '</span><span class="shl-tl-text">' +
                            esc(sentence(byId[e]['o:title'] || '')) + '</span></a>';
                        ol.appendChild(li);
                    });
                    sec.appendChild(ol);
                    now.forEach(function (e) {
                        sec.appendChild(el('p', 'shl-tl-now', '<span>' + tri('现状', '현황', 'Today') + '</span>' +
                            esc(sentence(byId[e]['o:title'] || ''))));
                    });
                    var anchor = document.querySelector('#content dl.item-sets') ||
                        document.getElementById('linked-resources-container');
                    var host = anchor ? anchor.parentNode : titleBox.parentNode;
                    host.insertBefore(sec, anchor || null);
                });
                return;
            }

            if (isEvent && buildingOf[id]) {
                var bid = buildingOf[id];
                var all = ((items.links || {})[bid] || []).filter(function (e) { return !present[e]; });
                var pos = all.indexOf(id);
                var others = all.filter(function (e) { return e !== id; });
                // The events nearest in time to this one
                var start = Math.max(0, Math.min((pos === -1 ? 0 : pos) - Math.floor(SIBLINGS / 2), others.length - SIBLINGS));
                var near = others.slice(start, start + SIBLINGS);
                Promise.all([getJSON('/api/items/' + bid), itemsById(near)]).then(function (res) {
                    var b = res[0], byId = res[1];
                    if (!b) { return; }
                    var thumb = (b.thumbnail_display_urls || {}).square;
                    var box = el('aside', 'shl-ev-context');
                    box.innerHTML =
                        '<p class="shl-ev-at">' + tri('这件事发生在', '이 일이 일어난 곳', 'This happened at') + '</p>' +
                        '<a class="shl-ev-building" href="' + sitePath + '/item/' + bid + '">' +
                        (thumb ? '<img src="' + esc(thumb) + '" alt="">' :
                            '<span class="shl-ev-seal">' + esc((b['o:title'] || '·').charAt(0)) + '</span>') +
                        '<span class="shl-ev-bname">' + esc(b['o:title'] || '') + '</span>' +
                        '<span class="shl-ev-go">' + tri('看这座建筑 →', '이 건축 보기 →', 'See the building →') + '</span></a>';
                    if (near.length) {
                        var list = '<p class="shl-ev-sib-h">' + tri('同一座建筑的其他历史事件', '같은 건축의 다른 사건',
                            'Other events at this building') + '</p><ol class="shl-item-tl">';
                        var shown = near.slice();
                        if (pos !== -1) { shown.push(id); }
                        shown.sort(function (x, y) { return all.indexOf(x) - all.indexOf(y); });
                        shown.forEach(function (e) {
                            if (e === id) {
                                list += '<li class="is-current"><span class="shl-tl-date">' + esc(shortDate(items.date[e]) || '—') +
                                    '</span><span class="shl-tl-text">' + esc(sentence((titleBox.querySelector('.title') || titleBox).textContent.trim())) +
                                    '</span></li>';
                                return;
                            }
                            if (!byId[e]) { return; }
                            list += '<li><a href="' + sitePath + '/item/' + e + '"><span class="shl-tl-date">' +
                                esc(shortDate(items.date[e]) || '—') + '</span><span class="shl-tl-text">' +
                                esc(sentence(byId[e]['o:title'] || '')) + '</span></a></li>';
                        });
                        list += '</ol>';
                        if (others.length > near.length) {
                            list += '<a class="shl-ev-all" href="' + sitePath + '/item/' + bid + '">' +
                                tri('全部 ' + all.length + ' 条 →', '전체 ' + all.length + '건 →', 'All ' + all.length + ' →') + '</a>';
                        }
                        box.innerHTML += list;
                    }
                    titleBox.parentNode.insertBefore(box, titleBox.nextSibling);
                });
            }
        }).catch(function () { /* page stays as Omeka renders it */ });
    });
})();
