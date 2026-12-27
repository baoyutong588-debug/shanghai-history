/*
 * Map callouts: annotation boxes around a Mapping map, each with an arrow to its building on the map.
 *
 * Page markup (an HTML block placed right after a "Map by query" block; HTMLPurifier-safe, no data attributes):
 *   <div class="shl-callouts">
 *     <div class="shl-callout shl-left"><a href="/s/<site>/item/<id>"> ...name / note... </a></div>
 *     <div class="shl-callout shl-right"> ... </div>
 *   </div>
 * The item id in each link is used to read the building's point from Omeka's public API
 * (/api/mapping_features?item_id=<id>). Wide screens put the boxes left and right of the map and draw SVG
 * arrows that follow panning and zooming. Narrow screens list the boxes under the map; numbered pins on the map
 * match them in both layouts.
 * Must load after leaflet.js and before the maps are created: the init hook below collects every map.
 */
(function () {
    if (!window.L || !L.Map) { return; }
    var maps = [];
    L.Map.addInitHook(function () { maps.push(this); });

    var SVGNS = 'http://www.w3.org/2000/svg';
    var WIDE = 900;   // px of available width needed for the side-by-side layout

    function mapFor(el) {
        for (var i = 0; i < maps.length; i++) {
            if (maps[i].getContainer() === el) { return maps[i]; }
        }
        return null;
    }

    function itemId(card) {
        var a = card.querySelector('a[href*="/item/"]');
        var m = a && a.getAttribute('href').match(/\/item\/(\d+)/);
        return m ? m[1] : null;
    }

    function fetchPoint(id) {
        return fetch('/api/mapping_features?item_id=' + id, {credentials: 'same-origin'})
            .then(function (r) { return r.ok ? r.json() : []; })
            .then(function (features) {
                var f = features && features[0];
                var c = f && f['o-module-mapping:geography-coordinates'];
                return c ? L.latLng(c[1], c[0]) : null;
            })
            .catch(function () { return null; });
    }

    function setup(callouts, attempt) {
        var block = callouts.closest('.block');
        var prev = block && block.previousElementSibling;
        var mapEl = prev && prev.querySelector('.mapping-map');
        var map = mapEl && mapFor(mapEl);
        if (!map) {
            if ((attempt || 0) < 40) { setTimeout(function () { setup(callouts, (attempt || 0) + 1); }, 150); }
            return;
        }
        var cards = Array.prototype.slice.call(callouts.querySelectorAll('.shl-callout'));

        // Layout: [left column] [map] [right column], with an SVG layer on top for the arrows.
        var frame = document.createElement('div');
        frame.className = 'shl-mapframe';
        var left = document.createElement('div');
        left.className = 'shl-callout-col shl-col-left';
        var mid = document.createElement('div');
        mid.className = 'shl-map-cell';
        var right = document.createElement('div');
        right.className = 'shl-callout-col shl-col-right';
        var svg = document.createElementNS(SVGNS, 'svg');
        svg.setAttribute('class', 'shl-callout-lines');
        svg.setAttribute('aria-hidden', 'true');
        var defs = document.createElementNS(SVGNS, 'defs');
        var marker = document.createElementNS(SVGNS, 'marker');
        var markerId = 'shl-arrow-' + Math.random().toString(36).slice(2, 8);
        marker.setAttribute('id', markerId);
        marker.setAttribute('viewBox', '0 0 10 10');
        marker.setAttribute('refX', '9');
        marker.setAttribute('refY', '5');
        marker.setAttribute('markerWidth', '7');
        marker.setAttribute('markerHeight', '7');
        marker.setAttribute('orient', 'auto-start-reverse');
        var tip = document.createElementNS(SVGNS, 'path');
        tip.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z');
        tip.setAttribute('class', 'shl-arrow-tip');
        marker.appendChild(tip);
        defs.appendChild(marker);
        svg.appendChild(defs);

        mapEl.parentNode.insertBefore(frame, mapEl);
        mid.appendChild(mapEl);
        frame.appendChild(left);
        frame.appendChild(mid);
        frame.appendChild(right);
        frame.appendChild(svg);
        callouts.classList.add('shl-callouts-ready');
        // List mode (class shl-list): every building of a theme is listed. The native Mapping markers and
        // clusters are hidden there (CSS), our numbered pins stand in for them, and lines stay faint until
        // hovered.
        var listMode = callouts.classList.contains('shl-list');
        frame.classList.toggle('is-list', listMode);
        map.invalidateSize();

        function hot(e, on) {
            e.line.classList.toggle('is-hot', on);
            e.card.classList.toggle('is-hot', on);
            if (e.pin && e.pin.getElement()) { e.pin.getElement().classList.toggle('is-hot', on); }
        }

        var entries = cards.map(function (card) {
            var line = document.createElementNS(SVGNS, 'path');
            line.setAttribute('class', 'shl-callout-line');
            line.setAttribute('marker-end', 'url(#' + markerId + ')');
            svg.appendChild(line);
            var link = card.querySelector('a');
            var e = {card: card, line: line, href: link ? link.getAttribute('href') : null,
                     side: card.classList.contains('shl-right') ? 'right'
                         : card.classList.contains('shl-left') ? 'left' : 'auto'};
            card.addEventListener('mouseenter', function () { hot(e, true); });
            card.addEventListener('mouseleave', function () { hot(e, false); });
            return e;
        });

        Promise.all(entries.map(function (e) { return fetchPoint(itemId(e.card)); })).then(function (points) {
            entries.forEach(function (e, i) { e.latlng = points[i]; });
            // Auto side: west of the median longitude goes left, east goes right.
            var lngs = entries.filter(function (e) { return e.latlng; })
                .map(function (e) { return e.latlng.lng; }).sort(function (a, b) { return a - b; });
            var median = lngs.length ? lngs[Math.floor((lngs.length - 1) / 2)] : 0;
            entries.forEach(function (e) {
                if (e.side === 'auto') { e.side = e.latlng && e.latlng.lng > median ? 'right' : 'left'; }
            });
            // Order each column north to south so lines don't cross, then number left column first.
            var num = 0;
            ['left', 'right'].forEach(function (side) {
                entries.filter(function (e) { return e.side === side; })
                    .sort(function (a, b) {
                        return (b.latlng ? b.latlng.lat : -90) - (a.latlng ? a.latlng.lat : -90);
                    })
                    .forEach(function (e) {
                        e.num = ++num;
                        var badge = document.createElement('span');
                        badge.className = 'shl-callout-num';
                        badge.textContent = String(e.num);
                        e.card.insertBefore(badge, e.card.firstChild);
                        (side === 'left' ? left : right).appendChild(e.card);
                    });
            });
            entries.forEach(function (e) {
                if (!e.latlng) { e.card.classList.add('is-unplaced'); return; }
                var name = e.card.querySelector('strong');
                e.pin = L.marker(e.latlng, {
                    icon: L.divIcon({className: 'shl-pin', html: '<span>' + e.num + '</span>', iconSize: [22, 22],
                                     iconAnchor: [11, 11]}),
                    keyboard: false, interactive: listMode, zIndexOffset: 1000, riseOnHover: true
                }).addTo(map);
                if (listMode) {
                    if (name) { e.pin.bindTooltip(name.innerHTML, {direction: 'top', offset: [0, -10]}); }
                    e.pin.on('mouseover', function () { hot(e, true); });
                    e.pin.on('mouseout', function () { hot(e, false); });
                    if (e.href) { e.pin.on('click', function () { window.location.href = e.href; }); }
                }
            });
            draw();
        });

        function draw() {
            var wide = frame.clientWidth >= WIDE && !map._isFullscreen;
            frame.classList.toggle('is-wide', wide);
            svg.style.display = wide ? '' : 'none';
            if (!wide) { return; }
            var fr = frame.getBoundingClientRect();
            var mr = mapEl.getBoundingClientRect();
            svg.setAttribute('width', fr.width);
            svg.setAttribute('height', fr.height);
            entries.forEach(function (e) {
                if (!e.latlng) { e.line.setAttribute('d', ''); return; }
                var p = map.latLngToContainerPoint(e.latlng);
                var inside = p.x >= 0 && p.y >= 0 && p.x <= mr.width && p.y <= mr.height;
                e.card.classList.toggle('is-offmap', !inside);
                if (!inside) { e.line.setAttribute('d', ''); return; }
                var tx = mr.left - fr.left + p.x;
                var ty = mr.top - fr.top + p.y;
                var cr = e.card.getBoundingClientRect();
                var sx = (e.side === 'left' ? cr.right : cr.left) - fr.left;
                var sy = cr.top - fr.top + cr.height / 2;
                // Shorten the arrow so its tip stops at the pin's edge.
                var dx = tx - sx, dy = ty - sy, len = Math.sqrt(dx * dx + dy * dy) || 1;
                var ex = tx - dx / len * 13, ey = ty - dy / len * 13;
                var bend = (e.side === 'left' ? 1 : -1) * Math.min(60, Math.abs(dx) / 3);
                e.line.setAttribute('d', 'M ' + sx + ' ' + sy + ' C ' + (sx + bend) + ' ' + sy + ', ' +
                    (ex - bend) + ' ' + ey + ', ' + ex + ' ' + ey);
            });
        }

        var pending = false;
        function schedule() {
            if (pending) { return; }
            pending = true;
            requestAnimationFrame(function () { pending = false; draw(); });
        }
        map.on('move zoom resize viewreset zoomend moveend', schedule);
        map.on('enterFullscreen exitFullscreen', function () { setTimeout(schedule, 50); });
        window.addEventListener('resize', schedule);
        window.addEventListener('load', schedule);
        // Language switch changes card heights.
        document.addEventListener('click', function (ev) {
            if (ev.target.closest && ev.target.closest('.lang-switch')) { setTimeout(schedule, 30); }
        });
        if (window.ResizeObserver) { new ResizeObserver(schedule).observe(frame); }
    }

    /*
     * Theme tabs. Markup (HTML block):
     *   <div class="shl-tabs"><div class="shl-tab-list"><a class="shl-tab" href="#shl-theme-KEY">…</a>…</div>
     *     <div class="shl-tab-panel">…</div>…</div>
     * followed, for each tab in order, by a map block and (optionally) a callouts block. Only the active tab's
     * blocks are shown; the others are parked off-screen (not display:none) so their maps keep a real size.
     */
    function setupTabs(tabsEl) {
        var tabs = Array.prototype.slice.call(tabsEl.querySelectorAll('.shl-tab'));
        var panels = Array.prototype.slice.call(tabsEl.querySelectorAll('.shl-tab-panel'));
        var groups = [];
        var block = tabsEl.closest('.block');
        var el = block && block.nextElementSibling;
        while (el && groups.length < tabs.length) {
            if (el.querySelector('.mapping-map')) {
                groups.push([el]);
            } else if (groups.length && el.querySelector('.shl-callouts')) {
                groups[groups.length - 1].push(el);
            } else {
                break;
            }
            el = el.nextElementSibling;
        }
        var parent = block && block.parentNode;
        if (parent) { parent.classList.add('shl-tab-host'); }

        function refit(group) {
            var mapEl = group[0].querySelector('.mapping-map');
            var map = mapEl && mapFor(mapEl);
            if (!map) { return; }
            map.invalidateSize();
            try {
                var data = JSON.parse(mapEl.getAttribute('data-data') || '{}');
                var b = (data.bounds || '').split(',').map(Number);
                if (b.length === 4 && b.every(isFinite)) { map.fitBounds([[b[1], b[0]], [b[3], b[2]]]); }
            } catch (e) { /* keep the current view */ }
        }

        function activate(i, focus) {
            tabs.forEach(function (t, j) {
                t.classList.toggle('is-active', i === j);
                t.setAttribute('aria-selected', i === j ? 'true' : 'false');
                t.setAttribute('tabindex', i === j ? '0' : '-1');
            });
            panels.forEach(function (p, j) { p.classList.toggle('is-active', i === j); });
            tabsEl.classList.add('is-ready');
            groups.forEach(function (g, j) {
                g.forEach(function (b) { b.classList.toggle('shl-tab-hidden', i !== j); });
            });
            if (groups[i]) {
                refit(groups[i]);
                setTimeout(function () { refit(groups[i]); window.dispatchEvent(new Event('resize')); }, 60);
            }
            if (focus) { tabs[i].focus(); }
        }

        tabsEl.querySelector('.shl-tab-list').setAttribute('role', 'tablist');
        tabs.forEach(function (t, i) {
            t.setAttribute('role', 'tab');
            t.addEventListener('click', function (ev) {
                ev.preventDefault();
                activate(i);
                if (history.replaceState) { history.replaceState(null, '', t.getAttribute('href')); }
            });
            t.addEventListener('keydown', function (ev) {
                if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
                    ev.preventDefault();
                    activate((i + (ev.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length, true);
                }
            });
        });
        var start = tabs.findIndex(function (t) { return t.getAttribute('href') === location.hash; });
        activate(start >= 0 ? start : 0);
    }

    document.addEventListener('DOMContentLoaded', function () {
        Array.prototype.forEach.call(document.querySelectorAll('.shl-tabs'), setupTabs);
        Array.prototype.forEach.call(document.querySelectorAll('.shl-callouts'), function (c) { setup(c, 0); });
    });
})();
