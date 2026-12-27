/* Archive search for the static copy (GitHub Pages), copied into static_site/ by scripts/export_static_site.py.
   The same rules as theme_overrides/foundation/view/omeka/site/item/browse.phtml, run in the browser over
   search-index.json (every building and event) and the theme's data files: keyword words with aliases, person,
   filters (OR inside one filter, AND across filters), event conditions reaching buildings, relevance score,
   fame order, date / name sort, tabs, chips, option counts, "remove this condition" hints.
   Loaded by static-shim.js on the archive page when the address has a query (?q=… etc.). */
(function () {
    var S = window.SHL_STATIC;
    var ARCHIVE = S.BASE + S.ARCHIVE;
    var perPage = 24;

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c];
        });
    }
    function T(zh, ko, en) {
        return '<span lang="zh-Hans">' + esc(zh) + '</span><span lang="ko">' + esc(ko) + '</span><span lang="en">' + esc(en) + '</span>';
    }
    function TL(l) { return T(l[0], l[1], l[2]); }
    function has(text, w) { return String(text).toLowerCase().indexOf(String(w).toLowerCase()) !== -1; }
    function posOf(text, w) { return String(text).toLowerCase().indexOf(String(w).toLowerCase()); }
    function uniq(a) { var s = {}, o = []; a.forEach(function (x) { if (!s[x]) { s[x] = 1; o.push(x); } }); return o; }
    function inter(a, b) { var s = {}; b.forEach(function (x) { s[x] = 1; }); return a.filter(function (x) { return s[x]; }); }
    function cmp(a, b) {   // compare arrays like PHP's <=>
        for (var i = 0; i < a.length; i++) {
            if (a[i] < b[i]) { return -1; }
            if (a[i] > b[i]) { return 1; }
        }
        return 0;
    }
    function getJSON(path) { return S.fetch(S.BASE + path).then(function (r) { return r.json(); }); }

    var DISTRICTS = {
        '黄浦': ['황푸', 'Huangpu'], '静安': ['징안', "Jing'an"], '徐汇': ['쉬후이', 'Xuhui'], '虹口': ['훙커우', 'Hongkou'],
        '杨浦': ['양푸', 'Yangpu'], '长宁': ['창닝', 'Changning'], '浦东': ['푸둥', 'Pudong'], '嘉定': ['자딩', 'Jiading'],
        '闵行': ['민항', 'Minhang'], '金山': ['진산', 'Jinshan'], '松江': ['쑹장', 'Songjiang'], '青浦': ['칭푸', 'Qingpu'],
        '宝山': ['바오산', 'Baoshan'], '崇明': ['충밍', 'Chongming'], '奉贤': ['펑셴', 'Fengxian'], '普陀': ['푸퉈', 'Putuo']
    };

    Promise.all([
        getJSON('search-index.json'),
        getJSON('themes/foundation/asset/data/shl-categories.json'),
        getJSON('themes/foundation/asset/data/shl-search-aliases.json')
    ]).then(function (r) { run(r[0], r[1], r[2]); }).catch(function (e) {
        document.documentElement.classList.remove('shl-static-searching');
        console.error(e);
    });

    function run(index, catData, aliasDoc) {
        var cat = catData.items || {};
        var byId = {};
        var classIds = {building: [], event: []};
        index.forEach(function (it) { byId[it.id] = it; classIds[it.k === 'e' ? 'event' : 'building'].push(it.id); });

        // ---- Filters (labels [zh, ko, en]; option value -> labels) ----
        var districtOpts = {};
        Object.keys(DISTRICTS).forEach(function (zh) { districtOpts[zh] = [zh].concat(DISTRICTS[zh]); });
        var byKey = {
            district: {label: ['所在区', '소재 구', 'District'], options: districtOpts},
            category: {label: ['保护类别', '보호 유형', 'Listing'], options: {
                '上海市优秀历史建筑': ['上海市优秀历史建筑', '상하이시 우수 역사 건축', 'Heritage Architecture of Shanghai'],
                '上海市不可移动文物名录': ['不可移动文物', '부동산 문화재', 'Immovable Cultural Relics'],
                '红色旅游景点': ['红色旅游景点', '혁명 유적 관광지', 'Revolutionary Heritage Sites'],
                '武康路建筑': ['武康路建筑', '우캉로 건축', 'Wukang Road Buildings']}},
            btype: {label: ['建筑类型', '건축 유형', 'Building type'], options: catData.labels.building || {}},
            style: {label: ['建筑风格', '건축 양식', 'Style'], options: {
                '西班牙': ['西班牙式', '스페인식', 'Spanish'], '英国乡村': ['英国乡村式', '영국 전원식', 'English country'],
                '法国文艺复兴': ['法国文艺复兴式', '프랑스 르네상스식', 'French Renaissance'], '装饰艺术': ['装饰艺术派', '아르데코', 'Art Deco'],
                '现代': ['现代式', '모던', 'Modern'], '地中海': ['地中海式', '지중해식', 'Mediterranean']}},
            period: {label: ['历史时期', '역사 시기', 'Period'], options: catData.labels.period || {}},
            etype: {label: ['事件类别', '사건 유형', 'Event type'], options: catData.labels.event || {}}
        };
        var multiKeys = ['btype', 'etype', 'district', 'category', 'style', 'period'];

        // ---- Read the request ----
        var params = {}, multi = {};
        new URLSearchParams(location.search).forEach(function (v, k) {
            var m = k.match(/^(\w+)\[\d*\]$/);
            if (m) { (multi[m[1]] = multi[m[1]] || []).push(v); } else { params[k] = v; }
        });
        multiKeys.forEach(function (k) { if (params[k] && !multi[k]) { multi[k] = [params[k]]; } });
        function str(k) { return (params[k] || '').trim(); }
        var q = str('q'), person = str('person'), photo = !!params.photo && params.photo !== '0';
        var typeAsked = (str('type') === 'building' || str('type') === 'event') ? str('type') : '';
        var type = typeAsked || 'building';
        var picked = {};
        multiKeys.forEach(function (k) {
            var vals = uniq((multi[k] || []).filter(function (v) { return Object.prototype.hasOwnProperty.call(byKey[k].options, v); }));
            if (vals.length) { picked[k] = vals; }
        });
        function year(k) { var y = parseInt(str(k), 10); return y >= 1000 && y <= 2100 ? y : null; }
        var yfrom = year('yfrom'), yto = year('yto');
        if (yfrom && yto && yfrom > yto) { var tmp = yfrom; yfrom = yto; yto = tmp; }
        var yearFromQ = null, ym;
        if (!yfrom && !yto && (ym = q.match(/^(1[6-9]\d\d|20[0-2]\d)\s*年?$/))) {
            yfrom = yto = parseInt(ym[1], 10);
            yearFromQ = ym[1];
            q = '';
        }
        var sort = ['old', 'new', 'title'].indexOf(str('sort')) !== -1 ? str('sort') : '';
        if (sort !== 'title' && type !== 'event') { sort = ''; }
        var page = Math.max(1, parseInt(params.page, 10) || 1);

        var state = {q: q, person: person, photo: photo ? 1 : null, type: typeAsked || null, sort: sort, yfrom: yfrom, yto: yto};
        multiKeys.forEach(function (k) { if (picked[k]) { state[k] = picked[k]; } });
        function clean(s) {
            var o = {};
            Object.keys(s).forEach(function (k) {
                var v = s[k];
                if (v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)) { o[k] = v; }
            });
            return o;
        }
        state = clean(state);
        function link(s) {
            var parts = [];
            ['q', 'person', 'photo', 'type', 'sort', 'yfrom', 'yto', 'page'].concat(multiKeys).forEach(function (k) {
                var v = s[k];
                if (v === null || v === undefined || v === '') { return; }
                if (Array.isArray(v)) {
                    v.forEach(function (x) { parts.push(encodeURIComponent(k + '[]') + '=' + encodeURIComponent(x)); });
                } else {
                    parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
                }
            });
            return ARCHIVE + (parts.length ? '?' + parts.join('&') : '');
        }
        function copy(s) { var o = {}; Object.keys(s).forEach(function (k) { o[k] = Array.isArray(s[k]) ? s[k].slice() : s[k]; }); return o; }
        function without(key, value) {
            var s = copy(state);
            if (value === undefined) { delete s[key]; } else {
                s[key] = s[key].filter(function (x) { return x !== value; });
                if (!s[key].length) { delete s[key]; }
            }
            return s;
        }
        function omit(s, keys) { var o = copy(s); keys.forEach(function (k) { delete o[k]; }); return o; }

        // ---- Search words and aliases ----
        function norm(s) { return String(s || '').replace(/[\s\-·•．.'’_]+/g, '').toLowerCase(); }
        var aliasMap = {};
        function addAlias(aka, zh) {
            var k = norm(aka);
            if (k !== '') { aliasMap[k] = uniq((aliasMap[k] || []).concat(zh)); }
        }
        (aliasDoc.entries || []).forEach(function (e) { e.aka.forEach(function (a) { addAlias(a, e.zh); }); });
        Object.keys(DISTRICTS).forEach(function (zh) { addAlias(DISTRICTS[zh][0], [zh]); addAlias(DISTRICTS[zh][1], [zh]); });
        function termsOf(text) {
            text = text.trim();
            if (text === '') { return []; }
            var whole = norm(text);
            if (aliasMap[whole]) { return [{raw: text, alts: uniq(aliasMap[whole].concat([whole]))}]; }
            if (/^[a-z0-9\s'\-.]+$/i.test(text)) { return [{raw: text, alts: uniq([text, whole])}]; }
            return text.split(/[\s,，、;；+]+/).filter(Boolean).map(function (part) {
                return {raw: part, alts: uniq([part].concat(aliasMap[norm(part)] || []))};
            });
        }
        var qTerms = termsOf(q), personTerms = termsOf(person);
        var aliasUsed = [];
        qTerms.concat(personTerms).forEach(function (tm) {
            var extra = tm.alts.filter(function (w) { return w !== tm.raw && w !== norm(tm.raw) && /\p{Script=Han}/u.test(w); });
            if (extra.length) { aliasUsed.push([tm.raw, extra]); }
        });

        // ---- Matching ids ----
        var links = cat.links || {};
        var eventBuildings = {};
        Object.keys(links).forEach(function (bid) { links[bid].forEach(function (eid) { (eventBuildings[eid] = eventBuildings[eid] || []).push(+bid); }); });
        function buildingsOf(eids) {
            var o = [];
            eids.forEach(function (eid) { (eventBuildings[eid] || []).forEach(function (b) { o.push(b); }); });
            return uniq(o);
        }
        var dates = cat.date || {}, built = cat.built || {};
        var setsBy = {};
        var qEventHits = [], personHits = [];
        [['q', qTerms], ['person', personTerms]].forEach(function (pair) {
            var key = pair[0];
            pair[1].forEach(function (tm, i) {
                var hits = [], evHits = [];
                tm.alts.forEach(function (w) {
                    index.forEach(function (it) {
                        if (key === 'q') {
                            if (has(it.txt, w)) { hits.push(it.id); if (has(it.d, w)) { evHits.push(it.id); } }
                        } else if (it.rel.some(function (v) { return has(v, w); })) {
                            hits.push(it.id); evHits.push(it.id);
                        }
                    });
                });
                setsBy[key + i] = uniq(hits.concat(buildingsOf(evHits)));
                if (key === 'q') { qEventHits = qEventHits.concat(evHits); } else { personHits = personHits.concat(evHits); }
            });
        });
        if (photo) { setsBy.photo = index.filter(function (it) { return it.m; }).map(function (it) { return it.id; }); }
        var facetSource = {btype: 'building', district: 'district', category: 'category', style: 'style'};
        function facetIds(k, vals) {
            var src = cat[facetSource[k]] || {}, o = [];
            Object.keys(src).forEach(function (id) {
                var v = [].concat(src[id]);
                if (v.some(function (x) { return vals.indexOf(x) !== -1; })) { o.push(+id); }
            });
            return o;
        }
        Object.keys(facetSource).forEach(function (k) { if (picked[k]) { setsBy[k] = facetIds(k, picked[k]); } });
        var evIndex = {etype: {}, period: {}};
        [['etype', 'event'], ['period', 'period']].forEach(function (p) {
            var src = cat[p[1]] || {};
            Object.keys(src).forEach(function (id) { (evIndex[p[0]][src[id]] = evIndex[p[0]][src[id]] || []).push(+id); });
        });
        function periodOf(y) {
            var p = null, d = ('000' + y).slice(-4) + '-06-15';
            Object.keys(catData.periods || {}).forEach(function (key) { if (d >= catData.periods[key]) { p = key; } });
            return p;
        }
        function eventMatch(pk, yf, yt) {
            function inY(a, b) { return (yf === null || b >= yf) && (yt === null || a <= yt); }
            var conds = [];
            ['etype', 'period'].forEach(function (k) {
                if (!pk[k] || !pk[k].length) { return; }
                var u = [];
                pk[k].forEach(function (v) { u = u.concat(evIndex[k][v] || []); });
                conds.push(u);
            });
            if (yf || yt) {
                var u = [];
                Object.keys(dates).forEach(function (id) {
                    if (inY(parseInt(dates[id][0].slice(0, 4), 10), parseInt(dates[id][1].slice(0, 4), 10))) { u.push(+id); }
                });
                conds.push(u);
            }
            if (!conds.length) { return [null, null]; }
            var ev = conds.shift();
            conds.forEach(function (c) { ev = inter(ev, c); });
            var byBuilt = [];
            if (!pk.etype || !pk.etype.length) {
                Object.keys(built).forEach(function (bid) {
                    var y = built[bid];
                    if (!inY(y, y)) { return; }
                    if (pk.period && pk.period.length && pk.period.indexOf(periodOf(y)) === -1) { return; }
                    byBuilt.push(+bid);
                });
            }
            return [ev, uniq(ev.concat(buildingsOf(ev), byBuilt))];
        }
        var em = eventMatch(picked, yfrom, yto), evSet = em[0];
        if (em[1] !== null) { setsBy.event = em[1]; }
        if (sort === 'old' || sort === 'new') { setsBy.dated = Object.keys(dates).map(Number); }
        function intersect(sets) {
            var r = null;
            Object.keys(sets).forEach(function (k) { r = r === null ? sets[k] : inter(r, sets[k]); });
            return r;
        }
        var matched = intersect(setsBy);

        function countIn(list) { return matched === null ? list.length : inter(matched, list).length; }
        var tabs = {
            building: [['建筑及其历史', '건축과 그 역사', 'Buildings & their history'], countIn(classIds.building)],
            event: [['全部历史事件', '모든 역사 사건', 'All events'], countIn(classIds.event)]
        };
        if (!typeAsked && tabs.building[1] === 0 && tabs.event[1] > 0) { type = 'event'; }
        if (type !== 'event' && sort !== 'title') { sort = ''; }

        var qHitSet = {};
        qEventHits.concat(personHits).forEach(function (id) { qHitSet[id] = 1; });
        var evHitSet = null;
        if (evSet !== null) { evHitSet = {}; evSet.forEach(function (id) { evHitSet[id] = 1; }); }
        var hasWords = qTerms.length > 0 || personTerms.length > 0;
        function hitEvents(bid) {
            if (!hasWords && evHitSet === null) { return []; }
            return (links[bid] || []).filter(function (eid) {
                if (hasWords && !qHitSet[eid]) { return false; }
                if (evHitSet !== null && !evHitSet[eid]) { return false; }
                return true;
            });
        }
        var fameB = cat.fame || {};
        function fameOf(id) {
            if (fameB[id] !== undefined) { return fameB[id]; }
            var best = 0;
            (eventBuildings[id] || []).forEach(function (b) { best = Math.max(best, fameB[b] || 0); });
            return best;
        }
        function d0(id) { return dates[id] ? dates[id][0] : '9999'; }

        // ---- Order ----
        var list = [], tierOf = {};
        var scoreTerms = qTerms.concat(personTerms);
        if ((hasWords || evSet !== null) && sort === '' && matched && matched.length) {
            list = inter(matched, classIds[type]);
            var score = {}, hitsOf = {};
            var scoreWord = function (it, w) {
                var title = it.t, prefix = '', pos, sc = 0, strong = false;
                if (type === 'event' && (pos = title.indexOf('：')) !== -1 && pos < 30) { prefix = title.slice(0, pos); title = title.slice(pos + 1); }
                if ((pos = posOf(title, w)) !== -1) { sc += 100 + (pos === 0 ? 20 : 0); strong = true; }
                if (prefix !== '' && has(prefix, w)) { sc += 30; strong = true; }
                if (it.alt.some(function (v) { return has(v, w); })) { sc += 80; strong = true; }
                if (it.rel.some(function (v) { return has(v, w); })) { sc += 50; strong = true; }
                var desc = it.d1 || '', lw = String(w).toLowerCase(), n = lw ? desc.toLowerCase().split(lw).length - 1 : 0;
                if (n) { sc += Math.min(n, 4) * 5 + (posOf(desc, w) < 60 ? 5 : 0); }
                return [sc, strong];
            };
            list.forEach(function (id) {
                hitsOf[id] = type === 'building' ? hitEvents(id).length : 0;
                var sc = Math.min(hitsOf[id], 3) * 12, strong = hitsOf[id] > 0 || !hasWords, it = byId[id];
                scoreTerms.forEach(function (tm) {
                    var best = [0, false];
                    tm.alts.forEach(function (w) { var r = scoreWord(it, w); if (r[0] > best[0]) { best = r; } });
                    sc += best[0];
                    strong = strong || best[1];
                });
                score[id] = sc;
                tierOf[id] = strong ? 0 : 2;
            });
            list.sort(!hasWords && type === 'event'
                ? function (a, b) { return cmp([d0(a), -fameOf(a), a], [d0(b), -fameOf(b), b]); }
                : function (a, b) { return cmp([-score[a], -hitsOf[a], -fameOf(a), a], [-score[b], -hitsOf[b], -fameOf(b), b]); });
        } else if ((sort === 'old' || sort === 'new') && matched && matched.length) {
            list = inter(matched, classIds.event);
            list.sort(function (a, b) { var c = cmp([dates[a][0], a], [dates[b][0], b]); return sort === 'new' ? -c : c; });
        } else if (sort === '' && (matched === null || matched.length)) {
            list = matched === null ? classIds[type].slice() : inter(matched, classIds[type]);
            list.sort(type === 'event'
                ? function (a, b) { return cmp([d0(a), -fameOf(a), a], [d0(b), -fameOf(b), b]); }
                : function (a, b) { return cmp([-fameOf(a), a], [-fameOf(b), b]); });
        } else if (matched === null || matched.length) {
            list = matched === null ? classIds[type].slice() : inter(matched, classIds[type]);
            list.sort(function (a, b) { return byId[a].t.localeCompare(byId[b].t, 'zh-Hans-CN') || a - b; });
        }
        var total = list.length;
        var pages = Math.max(1, Math.ceil(total / perPage));
        if (page > pages) { page = pages; }
        var items = list.slice((page - 1) * perPage, page * perPage).map(function (id) { return byId[id]; });
        var tiers = Object.keys(tierOf).map(function (k) { return tierOf[k]; });
        var weakOnly = q !== '' && tiers.length && Math.min.apply(null, tiers) === 2;

        // ---- Option counts ----
        var classSet = {};
        classIds[type].forEach(function (id) { classSet[id] = 1; });
        function countOf(sets) {
            var r = intersect(sets);
            if (r === null) { return classIds[type].length; }
            return r.filter(function (id) { return classSet[id]; }).length;
        }
        function optCount(k, val) {
            var others = copy(setsBy);
            if (k === 'etype' || k === 'period') {
                var pk = copy(picked);
                pk[k] = [String(val)];
                others.event = eventMatch(pk, yfrom, yto)[1];
            } else {
                others[k] = facetIds(k, [String(val)]);
            }
            return countOf(others);
        }

        // ---- Nothing found: hints ----
        var dropHints = [], didYouMean = [];
        if (tabs.building[1] + tabs.event[1] === 0 && Object.keys(setsBy).length) {
            var countAll = function (sets) {
                var r = intersect(sets);
                return r === null ? classIds.building.length + classIds.event.length : r.length;
            };
            var hint = function (label, sets, s) {
                if (!Object.keys(sets).length) { return; }
                var n = countAll(sets);
                if (n) { dropHints.push([label, n, s]); }
            };
            [['q', qTerms, '关键词', '키워드', 'keyword'], ['person', personTerms, '人物', '인물', 'person']].forEach(function (x) {
                x[1].forEach(function (tm, i) {
                    var others = copy(setsBy);
                    delete others[x[0] + i];
                    var s = copy(state);
                    var rest = x[1].filter(function (_, j) { return j !== i; }).map(function (t) { return t.raw; });
                    if (rest.length) { s[x[0]] = rest.join(' '); } else { delete s[x[0]]; }
                    delete s.type;
                    hint([x[2] + '“' + tm.raw + '”', x[3] + ' “' + tm.raw + '”', x[4] + ' “' + tm.raw + '”'], others, s);
                });
            });
            Object.keys(picked).forEach(function (k) {
                var others = copy(setsBy);
                if (k === 'etype' || k === 'period') {
                    var pk = copy(picked);
                    delete pk[k];
                    var comb = eventMatch(pk, yfrom, yto)[1];
                    delete others.event;
                    if (comb !== null) { others.event = comb; }
                } else {
                    delete others[k];
                }
                var s = without(k);
                delete s.type;
                hint(byKey[k].label, others, s);
            });
            if (yfrom || yto) {
                var others2 = copy(setsBy), comb2 = eventMatch(picked, null, null)[1];
                delete others2.event;
                if (comb2 !== null) { others2.event = comb2; }
                hint(['年份条件', '연도 조건', 'the years'], others2, omit(state, ['yfrom', 'yto', 'type']));
            }
            if (photo) {
                var others3 = copy(setsBy);
                delete others3.photo;
                hint(['“只看有照片的”', '‘사진 있는 것만’', '“with photo only”'], others3, omit(state, ['photo', 'type']));
            }
            dropHints.sort(function (a, b) { return b[1] - a[1]; });
            // One Chinese word, no alias: a building or person name within one character of it.
            if (qTerms.length === 1 && !(setsBy.q0 || []).length && qTerms[0].alts.length === 1 && /\p{Script=Han}/u.test(q) &&
                    Array.from(q).length >= 2 && Array.from(q).length <= 10) {
                var lev1 = function (a, b) {
                    var la = a.length, lb = b.length;
                    if (Math.abs(la - lb) > 1) { return 2; }
                    var prev = [];
                    for (var j = 0; j <= lb; j++) { prev.push(j); }
                    for (var i = 1; i <= la; i++) {
                        var cur = [i];
                        for (j = 1; j <= lb; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); }
                        if (Math.min.apply(null, cur) > 1) { return 2; }
                        prev = cur;
                    }
                    return prev[lb];
                };
                var qa = Array.from(q), L = qa.length, found = {};
                var names = ((catData.names || {}).people || []).concat((catData.names || {}).buildings || []);
                [L, L - 1, L + 1].some(function (len) {
                    if (len < 2) { return false; }
                    names.some(function (name) {
                        var na = Array.from(name);
                        for (var st = 0; st + len <= na.length; st++) {
                            var sub = na.slice(st, st + len);
                            if (lev1(qa, sub) === 1) { found[sub.join('')] = 1; break; }
                        }
                        return Object.keys(found).length >= 3;
                    });
                    return Object.keys(found).length > 0;
                });
                didYouMean = Object.keys(found);
            }
        }

        // ---- Text helpers ----
        var markWords = [];
        scoreTerms.forEach(function (tm) { tm.alts.forEach(function (w) { if (w !== '') { markWords.push(w); } }); });
        markWords = uniq(markWords).sort(function (a, b) { return b.length - a.length; });
        var markRe = markWords.length ? new RegExp('(' + markWords.map(function (w) {
            return esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        }).join('|') + ')', 'gi') : null;
        function mark(text) { var h = esc(text); return markRe ? h.replace(markRe, '<mark>$1</mark>') : h; }
        function trimEnd(s) { return String(s || '').replace(/[\s，。、；：,.;:]+$/, ''); }
        function sealChar(title) {
            var c = String(title).replace(/[\s\p{P}\p{S}0-9A-Za-z]+/gu, '');
            var sh = c.replace(/^(上海市?|中国|中共|中华)/, '');
            if (Array.from(sh).length >= 2) { c = sh; }
            return c !== '' ? Array.from(c)[0] : Array.from(String(title))[0] || '';
        }
        function shortDate(eid) {
            if (!dates[eid]) { return ''; }
            var p = dates[eid][0].split('-');
            return parseInt(p[1], 10) ? p[0] + '.' + parseInt(p[1], 10) : p[0];
        }
        function eventSentence(ev) {
            var t = ev.t, pos = t.indexOf('：');
            var s = pos !== -1 && pos < 30 ? t.slice(pos + 1) : t;
            s = s.replace(/^\d{4}[年\-.～~][^，,]{0,24}?[，,]\s*/, '');
            return trimEnd(s);
        }
        function reasonFor(it, w) {
            var people = it.rel.filter(function (v) { return has(v, w); });
            if (people.length) { return '<span class="shl-why-k">' + T('相关人物', '관련 인물', 'Related person') + '</span>' + mark(uniq(people).join('、')); }
            var fields = [[it.alt, ['别名', '다른 이름', 'Also known as']], [it.sp, ['地址', '주소', 'Address']]];
            for (var f = 0; f < fields.length; f++) {
                for (var i = 0; i < fields[f][0].length; i++) {
                    if (has(fields[f][0][i], w)) { return '<span class="shl-why-k">' + TL(fields[f][1]) + '</span>' + mark(fields[f][0][i]); }
                }
            }
            var desc = it.d1 || '', pos = posOf(desc, w);
            if (pos === -1) { return ''; }
            var start = Math.max(0, pos - 22);
            var snip = (start > 0 ? '…' : '') + desc.substr(start, 22 + w.length + 22) + (desc.length > pos + w.length + 22 ? '…' : '');
            return '<span class="shl-why-k is-weak">' + T('介绍中提及', '소개에 언급', 'Mentioned in text') + '</span>' + mark(snip);
        }
        function why(it) {
            var out = [];
            [[qTerms, true], [personTerms, false]].forEach(function (x) {
                x[0].forEach(function (tm) {
                    if (x[1] && tm.alts.some(function (w) { return has(it.t, w); })) { return; }
                    for (var i = 0; i < tm.alts.length; i++) {
                        var r = reasonFor(it, tm.alts[i]);
                        if (r !== '') { out.push(r); break; }
                    }
                });
            });
            return uniq(out).join('<br>');
        }
        function itemUrl(id) { return S.BASE + 's/shanghaihistory/item/' + id + '/index.html'; }

        // ---- Render: results ----
        var present = {};
        (cat.present || []).forEach(function (id) { present[id] = 1; });
        var html = [];
        if (aliasUsed.length || yearFromQ) {
            html.push('<p class="shl-archive-hint">');
            if (yearFromQ) {
                html.push(T('“' + yearFromQ + '”按年份查找：' + yearFromQ + ' 年发生的事件，以及这一年有事件或建成的建筑。',
                    '“' + yearFromQ + '”을(를) 연도로 찾았습니다: ' + yearFromQ + '년의 사건과, 그해 사건이 있거나 지어진 건축.',
                    '“' + yearFromQ + '” was taken as a year: events of ' + yearFromQ + ', and buildings with events or built that year.'));
            }
            aliasUsed.forEach(function (a) {
                var zhs = a[1].join('、');
                html.push(T('“' + a[0] + '”同时按“' + zhs + '”查找。', '“' + a[0] + '”은(는) “' + zhs + '”(으)로도 찾았습니다.', '“' + a[0] + '” was also searched as “' + zhs + '”.'));
            });
            html.push('</p>');
        }
        if (weakOnly) {
            html.push('<p class="shl-archive-note">' + T('没有名称或相关人物里含“' + q + '”的资料，下面只是介绍中顺带提到的，可能关系不大。',
                '이름이나 관련 인물에 “' + q + '”이(가) 들어간 자료는 없습니다. 아래는 소개에서 잠깐 언급된 것으로, 관련이 적을 수 있습니다.',
                'No record has “' + q + '” in its name or related people; the results below only mention it in passing.') + '</p>');
        }
        if (!items.length) {
            html.push('<div class="shl-archive-empty"><p>' + T('没有找到相关资料。', '찾는 자료가 없습니다.', 'Nothing found.') + '</p>');
            if (didYouMean.length) {
                html.push('<p>' + T('你是不是要找：', '혹시 이것을 찾으셨나요: ', 'Did you mean: '));
                didYouMean.forEach(function (dm) {
                    var s = copy(state); s.q = dm; delete s.type; delete s.page;
                    html.push(' <a class="shl-archive-chip" href="' + esc(link(s)) + '">' + esc(dm) + '</a>');
                });
                html.push('</p>');
            }
            if (dropHints.length) {
                html.push('<ul class="shl-drop-hints">');
                dropHints.slice(0, 4).forEach(function (h) {
                    html.push('<li><a href="' + esc(link(h[2])) + '">' + T('去掉' + h[0][0] + '，可找到 ' + h[1] + ' 条', h[0][1] + ' 조건을 빼면 ' + h[1] + '건',
                        'Without ' + h[0][2] + ': ' + h[1] + ' found') + ' →</a></li>');
                });
                html.push('</ul>');
            } else if (!didYouMean.length) {
                html.push('<p>' + T('换个关键词，或用空格分开多个词试试。', '다른 검색어를 쓰거나 여러 단어로 나누어 보세요.', 'Try another word, or several words separated by spaces.') + '</p>');
            }
            html.push('</div>');
        } else {
            html.push('<ul class="shl-archive-grid' + (type === 'building' ? ' is-list' : '') + '">');
            items.forEach(function (it) {
                var isEvent = it.k === 'e', title = trimEnd(it.t), ce = null;
                if (!isEvent) {
                    var all = links[it.id] || [];
                    var dated = all.filter(function (e) { return !present[e]; });
                    var hits = hitEvents(it.id);
                    ce = {show: (hits.length ? hits : dated).slice(0, 4), hits: hits,
                        notes: all.filter(function (e) { return present[e]; }).slice(0, 2), count: dated.length};
                }
                html.push('<li class="' + (ce ? 'has-timeline' : '') + '"><a class="shl-archive-card ' + (isEvent ? 'is-event' : 'is-building') +
                    '" href="' + esc(itemUrl(it.id)) + '"><div class="shl-archive-thumb' + (it.th ? '' : ' shl-archive-seal') + '">' +
                    (it.th ? '<img src="' + esc(S.BASE + it.th) + '" alt="" loading="lazy">' : '<span aria-hidden="true">' + esc(sealChar(title)) + '</span>') +
                    '</div><div class="shl-archive-body"><div class="shl-archive-tags"><span class="shl-archive-kind">' +
                    (isEvent ? T('历史事件', '역사 사건', 'Event') : T('建筑', '건축', 'Building')) + '</span>' +
                    (it.tag && !isEvent ? '<span class="shl-archive-tag">' + esc(it.tag) + '</span>' : '') + '</div>' +
                    '<h3 class="shl-archive-name">' + mark(title) + '</h3>' +
                    (it.meta ? '<p class="shl-archive-meta">' + esc(it.meta) + '</p>' : ''));
                var reason = (q !== '' || person !== '') ? why(it) : '';
                var excerpt = it.d1 ? (Array.from(it.d1).length > 120 ? Array.from(it.d1).slice(0, 120).join('') + '…' : it.d1) : '';
                if (reason !== '') { html.push('<p class="shl-why">' + reason + '</p>'); }
                else if (excerpt !== '') { html.push('<p class="shl-archive-excerpt">' + esc(excerpt) + '</p>'); }
                html.push('</div></a>');
                if (ce) {
                    var hitSet = {};
                    ce.hits.forEach(function (e) { hitSet[e] = 1; });
                    html.push('<div class="shl-timeline">');
                    if (ce.count) {
                        html.push('<p class="shl-timeline-head">' + T('历史事件 ' + ce.count + ' 条', '역사 사건 ' + ce.count + '건', ce.count + ' events') +
                            (ce.hits.length ? ' <span class="shl-timeline-hits">' + T('符合条件 ' + ce.hits.length + ' 条', '조건에 맞는 것 ' + ce.hits.length + '건', ce.hits.length + ' match') + '</span>' : '') +
                            '</p><ol class="shl-timeline-list">');
                        ce.show.forEach(function (eid) {
                            var ev = byId[eid];
                            if (!ev) { return; }
                            html.push('<li class="' + (hitSet[eid] ? 'is-hit' : '') + '"><a href="' + esc(itemUrl(eid)) + '"><span class="shl-timeline-date">' +
                                esc(shortDate(eid) || '—') + '</span><span class="shl-timeline-text">' + mark(eventSentence(ev)) + '</span></a></li>');
                        });
                        html.push('</ol>');
                    } else {
                        html.push('<p class="shl-timeline-head is-empty">' + T('暂无历史事件记录', '역사 사건 기록 없음', 'No events recorded') + '</p>');
                    }
                    ce.notes.forEach(function (eid) {
                        if (byId[eid]) { html.push('<p class="shl-timeline-now"><span>' + T('现状', '현황', 'Today') + '</span>' + esc(eventSentence(byId[eid])) + '</p>'); }
                    });
                    if (ce.count > ce.show.length) {
                        html.push('<div class="shl-timeline-foot"><a class="shl-timeline-more" href="' + esc(itemUrl(it.id)) + '">' +
                            T('查看全部 ' + ce.count + ' 条 →', '전체 ' + ce.count + '건 보기 →', 'All ' + ce.count + ' events →') + '</a></div>');
                    }
                    html.push('</div>');
                }
                html.push('</li>');
            });
            html.push('</ul>');
        }
        if (pages > 1) {
            var pageUrl = function (n) { var s = copy(state); s.page = n; return link(s); };
            var nums = [1, pages];
            for (var n = Math.max(1, page - 2); n <= Math.min(pages, page + 2); n++) { nums.push(n); }
            nums = uniq(nums).sort(function (a, b) { return a - b; });
            html.push('<div class="shl-archive-pages" role="navigation" aria-label="Pagination">');
            if (page > 1) { html.push('<a class="shl-archive-pg shl-archive-prev" href="' + esc(pageUrl(page - 1)) + '">‹ ' + T('上一页', '이전', 'Previous') + '</a>'); }
            var prev = 0;
            nums.forEach(function (n) {
                if (n - prev > 1) { html.push('<span class="shl-archive-gap">…</span>'); }
                html.push(n === page ? '<span class="shl-archive-pg is-current" aria-current="page">' + n + '</span>'
                    : '<a class="shl-archive-pg" href="' + esc(pageUrl(n)) + '">' + n + '</a>');
                prev = n;
            });
            if (page < pages) { html.push('<a class="shl-archive-pg shl-archive-next" href="' + esc(pageUrl(page + 1)) + '">' + T('下一页', '다음', 'Next') + ' ›</a>'); }
            html.push('</div>');
        }

        var head = document.querySelector('.shl-archive-head');
        Array.prototype.forEach.call(document.querySelectorAll('.shl-archive-hint, .shl-archive-note, .shl-archive-empty, .shl-archive-grid, .shl-archive-pages'),
            function (el) { el.parentNode.removeChild(el); });
        var box = document.createElement('div');
        box.className = 'shl-static-results';
        box.innerHTML = html.join('');
        head.parentNode.insertBefore(box, head.nextSibling);

        // ---- Render: the form, tabs, sort, chips ----
        var form = head.querySelector('.shl-archive-form');
        if (form) {
            var qi = form.querySelector('input[name="q"]'); if (qi) { qi.value = q; }
            var pi = form.querySelector('input[name="person"]'); if (pi) { pi.value = person; }
            var yf = form.querySelector('input[name="yfrom"]'); if (yf) { yf.value = yfrom || ''; }
            var yt = form.querySelector('input[name="yto"]'); if (yt) { yt.value = yto || ''; }
            var ph = form.querySelector('input[name="photo"]'); if (ph) { ph.checked = photo; }
            Array.prototype.forEach.call(form.querySelectorAll('input[type="hidden"][name="type"], input[type="hidden"][name="sort"]'),
                function (el) { el.parentNode.removeChild(el); });
            [['type', type === 'event' ? 'event' : ''], ['sort', sort]].forEach(function (h) {
                if (!h[1]) { return; }
                var inp = document.createElement('input');
                inp.type = 'hidden'; inp.name = h[0]; inp.value = h[1];
                form.insertBefore(inp, form.firstChild);
            });
            var rowKeys = type === 'event' ? ['etype', 'period'] : ['btype', 'district', 'etype', 'period', 'category', 'style'];
            Array.prototype.forEach.call(form.querySelectorAll('.shl-filter-row'), function (row) {
                var box1 = row.querySelector('input[type="checkbox"][name$="[]"]');
                if (!box1) { return; }
                var k = box1.name.replace('[]', '');
                row.style.display = rowKeys.indexOf(k) === -1 ? 'none' : '';
                var lab = row.querySelector('.shl-filter-label');
                if (lab && (k === 'etype' || k === 'period')) {
                    lab.innerHTML = TL(type === 'building' ? (k === 'etype' ? ['经历过的事件', '겪은 사건', 'Events it saw'] : ['历史时期', '역사 시기', 'Period']) : byKey[k].label);
                }
                Array.prototype.forEach.call(row.querySelectorAll('input[type="checkbox"][name$="[]"]'), function (cb) {
                    var on = (picked[k] || []).indexOf(cb.value) !== -1, cnt = optCount(k, cb.value);
                    cb.checked = on;
                    var em1 = cb.parentNode.querySelector('.shl-check-n');
                    if (em1) { em1.textContent = cnt; }
                    cb.parentNode.classList.toggle('is-zero', !cnt && !on);
                });
            });
            var activeN = 0;
            Object.keys(picked).forEach(function (k) { activeN += picked[k].length; });
            activeN += (yfrom || yto ? 1 : 0) + (person !== '' ? 1 : 0) + (photo ? 1 : 0);
            var toggle = form.querySelector('.shl-filter-toggle'), badge = form.querySelector('.shl-filter-count');
            if (badge) { badge.parentNode.removeChild(badge); }
            if (toggle && activeN) {
                badge = document.createElement('span');
                badge.className = 'shl-filter-count'; badge.textContent = activeN;
                var hintEl = toggle.querySelector('.shl-filter-hint');
                toggle.insertBefore(badge, hintEl);
            }
            if (person !== '' || photo || picked.category || picked.style) {
                var more = form.querySelector('.shl-filter-more'); if (more) { more.open = true; }
            }
            var reset = form.querySelector('.shl-filter-reset');
            if (reset) { reset.href = type === 'event' ? link({type: 'event'}) : ARCHIVE; }
        }
        var tabEls = head.querySelectorAll('.shl-archive-tab');
        ['building', 'event'].forEach(function (key, i) {
            var a = tabEls[i];
            if (!a) { return; }
            var s = omit(state, ['type', 'sort']);
            if (key === 'event') { s.type = 'event'; }
            a.href = link(s);
            a.classList.toggle('is-active', key === type);
            if (key === type) { a.setAttribute('aria-current', 'page'); } else { a.removeAttribute('aria-current'); }
            a.innerHTML = TL(tabs[key][0]) + '<span class="shl-archive-n">' + tabs[key][1] + '</span>';
        });
        var sorts = [['', hasWords ? ['按相关程度', '관련도순', 'Most relevant'] : (type === 'event' ? ['按时间顺序', '시간순', 'In time order'] : ['知名度优先', '잘 알려진 순', 'Best known first'])]];
        if (type === 'event') {
            if (hasWords) { sorts.push(['old', ['发生时间：由早到晚', '발생 시기: 오래된 순', 'Date: earliest first']]); }
            sorts.push(['new', ['发生时间：由晚到早', '발생 시기: 최근 순', 'Date: latest first']]);
        }
        sorts.push(['title', ['按名称', '이름순', 'By name']]);
        var sortEl = head.querySelector('.shl-archive-sort');
        if (sortEl) {
            var cur = sorts.filter(function (x) { return x[0] === sort; })[0] || sorts[0];
            sortEl.innerHTML = '<summary><i class="fas fa-sort-amount-down-alt" aria-hidden="true"></i> ' + TL(cur[1]) + '</summary><ul>' +
                sorts.map(function (x) {
                    var s = omit(state, ['sort']);
                    if (x[0] !== '') { s.sort = x[0]; }
                    if (type === 'event') { s.type = 'event'; }
                    return '<li><a href="' + esc(link(s)) + '"' + (x[0] === sort ? ' class="is-active"' : '') + '>' + TL(x[1]) + '</a></li>';
                }).join('') + '</ul>';
        }
        var chips = [];
        if (q !== '') { chips.push([T('关键词：' + q, '키워드: ' + q, 'Keyword: ' + q), without('q')]); }
        if (person !== '') { chips.push([T('人物：' + person, '인물: ' + person, 'Person: ' + person), without('person')]); }
        Object.keys(picked).forEach(function (k) {
            var f = byKey[k];
            picked[k].forEach(function (v) {
                var o = f.options[v];
                chips.push([T(f.label[0] + '：' + o[0], f.label[1] + ': ' + o[1], f.label[2] + ': ' + o[2]), without(k, v)]);
            });
        });
        if (yfrom || yto) {
            var span = yfrom === yto ? String(yfrom) : (yfrom || '…') + '—' + (yto || '…');
            chips.push([T('年份：' + span, '연도: ' + span, 'Years: ' + span), omit(state, ['yfrom', 'yto'])]);
        }
        if (photo) { chips.push([T('有照片', '사진 있음', 'With photo'), without('photo')]); }
        var oldStatus = head.querySelector('.shl-archive-status');
        if (oldStatus) { oldStatus.parentNode.removeChild(oldStatus); }
        if (chips.length) {
            var st = document.createElement('div');
            st.className = 'shl-archive-status';
            st.innerHTML = '<span class="shl-archive-total">' + T('找到 ' + total + ' 条', total + '건', total + ' found') + '</span>' +
                chips.map(function (c) {
                    return ' <a class="shl-archive-chip" href="' + esc(link(c[1])) + '" title="移除 / 삭제 / Remove">' + c[0] + ' <span aria-hidden="true">×</span></a>';
                }).join('') +
                ' <a class="shl-archive-clear" href="' + esc(type === 'event' ? link({type: 'event'}) : ARCHIVE) + '">' + T('清除全部条件', '조건 모두 지우기', 'Clear all') + '</a>';
            head.appendChild(st);
        }
        document.documentElement.classList.remove('shl-static-searching');
    }
})();
