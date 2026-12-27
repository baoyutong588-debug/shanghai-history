/*
 * "Export PDF" on item pages.
 * Adds a button under the item title. It opens the browser's print dialog, where "Save as PDF" makes the file;
 * the print styles in shl-style.css (@media print) lay the item out as a one-column archive record and hide the
 * navigation, map, recommendations and other on-screen parts. The PDF is in the language currently selected.
 * A print-only header (site name) and footer (source, page address, export date) are added to the page; they are
 * hidden on screen. Nothing is sent anywhere.
 */
(function () {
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
    function today() {
        var d = new Date();
        function two(n) { return (n < 10 ? '0' : '') + n; }
        return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
    }

    document.addEventListener('DOMContentLoaded', function () {
        var body = document.body;
        if (!body.classList.contains('item') || !body.classList.contains('show')) { return; }
        var titleBox = document.querySelector('#content .resource-title');
        var content = document.getElementById('content');
        if (!titleBox || !content) { return; }
        var titleEl = titleBox.querySelector('.title') || titleBox.querySelector('h2');
        // The title may hold one span per language (lang-toggle.js); use the one being shown.
        function itemTitle() {
            if (!titleEl) { return document.title; }
            var root = document.documentElement;
            var code = root.classList.contains('show-ko') ? 'ko' : root.classList.contains('show-en') ? 'en' : 'zh';
            var spans = titleEl.querySelectorAll('[lang]');
            for (var i = 0; i < spans.length; i++) {
                if ((spans[i].getAttribute('lang') || '').toLowerCase().indexOf(code) === 0) {
                    return spans[i].textContent.trim();
                }
            }
            return titleEl.textContent.trim();
        }
        var SITE = ['上海历史资料', '상하이 역사자료', 'Shanghai History Archive'];
        var isEvent = !!document.querySelector('#content dt') &&
            Array.prototype.some.call(document.querySelectorAll('#content dt'), function (d) {
                return d.textContent.trim() === 'Temporal Coverage';
            });

        // Property labels: Omeka prints the Dublin Core names in English; give each a translation.
        var LABELS = {
            'Title': ['名称', '이름', 'Title'],
            'Alternative Title': ['别名', '다른 이름', 'Other Name'],
            'Identifier': ['标识', '식별자', 'Identifier'],
            'Source': ['来源', '출처', 'Source'],
            'Type': ['类型', '유형', 'Type'],
            'Date Created': ['建成年代', '건립 연도', 'Date Built'],
            'Date': ['日期', '날짜', 'Date'],
            'Temporal Coverage': ['时间', '시기', 'Period'],
            'Medium': ['建筑结构', '건축 구조', 'Structure'],
            'Subject': ['主题', '주제', 'Subject'],
            'Spatial Coverage': ['地点', '위치', 'Location'],
            'Coverage': ['坐标', '좌표', 'Coordinates'],
            'Relation': ['相关人物', '관련 인물', 'Related People'],
            'Creator': ['设计者', '설계자', 'Architect'],
            'Description': ['介绍', '소개', 'Description'],
            'References': ['相关', '관련', 'Related'],
            'Is Referenced By': ['相关', '관련', 'Related'],
            'Media': ['照片', '사진', 'Photos']
        };
        Array.prototype.forEach.call(document.querySelectorAll('#content dl .property > dt'), function (dt) {
            var name = dt.textContent.trim();
            if (name === 'Identifier') { dt.parentNode.classList.add('shl-prop-identifier'); }
            if (name === 'Relation') {
                // Printed as one line of names; the library repeats some ("周璇；周璇"), keep the main one.
                dt.parentNode.classList.add('shl-prop-inline');
                Array.prototype.forEach.call(dt.parentNode.querySelectorAll('dd .value-content a'), function (a) {
                    var parts = a.textContent.split(/[；;]/).map(function (s) { return s.trim(); })
                        .filter(function (s) { return s; });
                    if (parts.length < 2) { return; }
                    var best = parts.reduce(function (b, p) {
                        var n = parts.filter(function (x) { return x === p; }).length;
                        var nb = parts.filter(function (x) { return x === b; }).length;
                        return n > nb || (n === nb && p.length > b.length) ? p : b;
                    });
                    a.textContent = best;
                });
            }
            var tr = LABELS[name];
            if (!tr) { return; }
            if (isEvent && name === 'Creator') { tr = ['人物', '인물', 'People']; }
            dt.innerHTML = '<span class="shl-dt-orig">' + esc(name) + '</span><span class="shl-dt-tr">' +
                tri(tr[0], tr[1], tr[2]) + '</span>';
        });

        // Print-only header and footer.
        var head = el('div', 'shl-print-head',
            '<p class="shl-print-site">' + tri(SITE[0], SITE[1], SITE[2]) + '</p>' +
            '<p class="shl-print-kind">' + (isEvent ? tri('历史事件', '역사적 사건', 'Historical Event')
                                                    : tri('建筑档案', '건축 기록', 'Building Record')) + '</p>');
        content.insertBefore(head, content.firstChild);

        // Photo credit (the media's dcterms:rights line), printed under the photo.
        var mediaLink = document.querySelector('#content dl.media-list a.resource-link');
        var embeds = document.querySelector('#content .media-embeds');
        var mid = mediaLink && (mediaLink.getAttribute('href') || '').match(/\/media\/(\d+)/);
        if (mid && embeds) {
            fetch('/api/media/' + mid[1], {credentials: 'same-origin'})
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (m) {
                    var v = m && (m['dcterms:rights'] || m['dcterms:license']);
                    var text = v && v[0] && (v[0]['@value'] || v[0]['@id']);
                    if (text) { embeds.appendChild(el('p', 'shl-print-credit', esc(text))); }
                })
                .catch(function () { /* no credit line */ });
        }

        var url = location.href.split('#')[0];
        content.appendChild(el('div', 'shl-print-foot',
            '<p>' + (embeds
                ? tri('资料来源：上海图书馆开放数据平台。照片署名与许可见照片下方。',
                      '자료 출처: 상하이도서관 오픈 데이터 플랫폼. 사진 저작자와 라이선스는 사진 아래에 있습니다.',
                      'Source: Shanghai Library Open Data Platform. Photo credit and licence are given below the photo.')
                : tri('资料来源：上海图书馆开放数据平台。', '자료 출처: 상하이도서관 오픈 데이터 플랫폼.',
                      'Source: Shanghai Library Open Data Platform.')) + '</p>' +
            '<p>' + tri('网页：', '웹 페이지: ', 'Web page: ') + esc(url) + '</p>' +
            '<p>' + tri('导出日期：', '내보낸 날짜: ', 'Exported: ') + today() + '</p>'));

        // The button.
        var btn = el('button', 'shl-pdf-btn',
            '<i class="fas fa-file-pdf" aria-hidden="true"></i>' + tri('导出 PDF', 'PDF로 저장', 'Export PDF'));
        btn.type = 'button';
        btn.setAttribute('title', '导出 PDF · PDF로 저장 · Export PDF');
        btn.addEventListener('click', function () {
            // The browser suggests the document title as the file name.
            var old = document.title;
            document.title = itemTitle() + ' - ' + SITE[0];
            var restore = function () {
                document.title = old;
                window.removeEventListener('afterprint', restore);
            };
            window.addEventListener('afterprint', restore);
            window.print();
            setTimeout(restore, 1000);
        });
        titleBox.appendChild(btn);
    });
})();
