/*
 * "Walk the street": an old-Shanghai street map with a little walker who strolls from house to house.
 *
 * Page markup (from setup_special_wukang.py; HTMLPurifier-safe, works as a plain list without JS):
 *   <div class="shl-walk">
 *     <div class="shl-walk-stop shl-filterable shl-f-… shl-side-odd|even|junction">
 *       <p class="shl-plate-no">…</p> <p class="shl-plate-name"><a href="…">Name</a></p>
 *       <p class="shl-plate-meta">year · style</p> <p class="shl-plate-arch">…</p> <p class="shl-plate-people">…</p>
 *       <p class="shl-plate-street">side-street name (junctions only)</p>
 *     </div> …
 *   </div>
 * The script builds: a scrolling map stage (road, side streets, compact house pins, the walker), an info card
 * for the current house, and controls (previous / auto-walk / next, progress). When filter chips
 * (shl-filter.js) dim some houses, the walker only stops at lit ones. Respects prefers-reduced-motion.
 */
(function () {
    var SPACING = 150;          // px between stops along the road
    var STEP_MS = 900;          // walking time between neighbouring stops
    var PAUSE_MS = 2600;        // how long the walker lingers in auto mode

    var WALKER =  // an old-Shanghai stroller: trilby, long gown, cane
        '<svg viewBox="0 0 40 64" aria-hidden="true">' +
        '<ellipse cx="20" cy="61" rx="11" ry="2.4" fill="rgba(0,0,0,.25)"/>' +
        '<g class="shl-walker-leg shl-walker-leg-b"><rect x="17" y="40" width="4" height="19" rx="2" fill="#2b2b2b"/></g>' +
        '<g class="shl-walker-leg shl-walker-leg-f"><rect x="20" y="40" width="4" height="19" rx="2" fill="#1d1d1d"/></g>' +
        '<path d="M12 22 Q20 17 28 22 L30 46 Q20 49 10 46 Z" fill="#2f4f46"/>' +
        '<path d="M19 22 L21 22 L21 46 L19 46 Z" fill="#c9a45c" opacity=".6"/>' +
        '<g class="shl-walker-arm"><path d="M27 24 L33 36 L31.5 37 L25.5 26 Z" fill="#2f4f46"/>' +
        '<line x1="32.5" y1="36" x2="35" y2="59" stroke="#5a3b1e" stroke-width="1.6" stroke-linecap="round"/></g>' +
        '<circle cx="20" cy="15" r="5.2" fill="#e8c9a3"/>' +
        '<path d="M12.5 11.5 L27.5 11.5 L26 9.8 L24.5 5 Q20 3.6 15.5 5 L14 9.8 Z" fill="#1b1b1b"/>' +
        '<rect x="15" y="8.6" width="10" height="1.4" fill="#c9a45c"/>' +
        '</svg>';

    function tri(zh, ko, en) {
        return '<span lang="zh-Hans">' + zh + '</span><span lang="ko">' + ko + '</span><span lang="en">' + en + '</span>';
    }

    function setup(root) {
        var stops = Array.prototype.slice.call(root.querySelectorAll('.shl-walk-stop'));
        if (stops.length < 2) { return; }
        var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        // ---- build the stage
        var frame = document.createElement('div');
        frame.className = 'shl-walk-frame';
        var stage = document.createElement('div');
        stage.className = 'shl-walk-stage';
        stage.setAttribute('tabindex', '0');
        stage.setAttribute('aria-label', '武康路散步地图 · 우캉로 산책 지도 · Wukang Road walking map');
        var track = document.createElement('div');
        track.className = 'shl-walk-track';
        track.style.width = (stops.length * SPACING + SPACING) + 'px';
        var road = document.createElement('div');
        road.className = 'shl-walk-road';
        track.appendChild(road);
        ['north', 'south'].forEach(function (end) {
            var label = document.createElement('div');
            label.className = 'shl-walk-endname shl-walk-end-' + end;
            label.innerHTML = end === 'north' ? tri('华山路', '화산로', 'Huashan Rd') : tri('淮海中路', '화이하이중로', 'Huaihai Rd');
            track.appendChild(label);
        });
        var roadName = document.createElement('div');
        roadName.className = 'shl-walk-roadname';
        roadName.textContent = '武 康 路 · WUKANG ROAD';
        track.appendChild(roadName);

        var walker = document.createElement('div');
        walker.className = 'shl-walker';
        walker.innerHTML = WALKER;

        var drawnStreets = {};
        var pins = stops.map(function (stop, i) {
            var x = SPACING * (i + 1);
            var side = stop.classList.contains('shl-side-even') ? 'even'
                : stop.classList.contains('shl-side-junction') ? 'junction' : 'odd';
            var street = stop.querySelector('.shl-plate-street');
            var streetName = street ? street.textContent : '';
            if (side === 'junction' && !drawnStreets[streetName]) {  // draw each side street once
                drawnStreets[streetName] = true;
                var cross = document.createElement('div');
                cross.className = 'shl-walk-cross';
                cross.style.left = (x - 14) + 'px';
                cross.innerHTML = '<span>' + (street ? street.textContent : '') + '</span>';
                track.appendChild(cross);
            }
            var pin = document.createElement('button');
            pin.type = 'button';
            pin.className = 'shl-walk-pin shl-walk-pin-' + side;
            pin.style.left = (x - 56) + 'px';
            var no = stop.querySelector('.shl-plate-no');
            var name = stop.querySelector('.shl-plate-name');
            pin.innerHTML = '<span class="shl-walk-pin-no">' + (no ? no.innerHTML : '') + '</span>' +
                '<span class="shl-walk-pin-name">' + (name ? name.textContent : '') + '</span>';
            pin.addEventListener('click', function () { stopAuto(); walkTo(i); });
            track.appendChild(pin);
            return {stop: stop, pin: pin, x: x};
        });
        track.appendChild(walker);
        stage.appendChild(track);

        var card = document.createElement('div');
        card.className = 'shl-walk-card';
        card.setAttribute('aria-live', 'polite');

        var controls = document.createElement('div');
        controls.className = 'shl-walk-controls';
        controls.innerHTML =
            '<button type="button" class="shl-walk-btn shl-walk-prev">◀ ' + tri('上一站', '이전', 'Back') + '</button>' +
            '<button type="button" class="shl-walk-btn shl-walk-play">▶ ' + tri('开始散步', '산책 시작', 'Start walking') + '</button>' +
            '<button type="button" class="shl-walk-btn shl-walk-next">' + tri('下一站', '다음', 'Next') + ' ▶</button>' +
            '<span class="shl-walk-progress"><span class="shl-walk-bar"><span class="shl-walk-fill"></span></span>' +
            '<span class="shl-walk-count"></span></span>';

        frame.appendChild(stage);
        frame.appendChild(card);
        // Keep the original stops in the page (hidden): the filter chips (shl-filter.js) mark them is-dim,
        // whichever script runs first.
        var data = document.createElement('div');
        data.className = 'shl-walk-data';
        data.hidden = true;
        stops.forEach(function (s) { data.appendChild(s); });
        root.appendChild(frame);
        root.appendChild(controls);
        root.appendChild(data);
        root.classList.add('is-ready');

        // ---- walking
        var current = -1, auto = false, autoTimer = null, moving = false;
        var playBtn = controls.querySelector('.shl-walk-play');

        function lit(i) { return !pins[i].stop.classList.contains('is-dim'); }
        function nextLit(from, dir) {
            for (var i = from + dir; i >= 0 && i < pins.length; i += dir) {
                if (lit(i)) { return i; }
            }
            return -1;
        }
        function showCard(i) {
            var s = pins[i].stop;
            card.classList.remove('is-shown');
            card.innerHTML = s.innerHTML;
            void card.offsetWidth;
            card.classList.add('is-shown');
            pins.forEach(function (p, j) { p.pin.classList.toggle('is-here', i === j); });
            var count = pins.filter(function (p, j) { return lit(j) && j <= i; }).length;
            var total = pins.filter(function (p, j) { return lit(j); }).length;
            controls.querySelector('.shl-walk-count').textContent = count + ' / ' + total;
            controls.querySelector('.shl-walk-fill').style.width = (100 * count / Math.max(1, total)) + '%';
        }
        function center(x, smooth) {
            stage.scrollTo({left: Math.max(0, x - stage.clientWidth / 2), behavior: smooth && !reduce ? 'smooth' : 'auto'});
        }
        function walkTo(i) {
            if (i < 0 || i >= pins.length || moving) { return; }
            var from = current < 0 ? SPACING * 0.4 : pins[current].x;
            var to = pins[i].x;
            var steps = Math.max(1, Math.abs(i - current));
            var ms = reduce ? 0 : Math.min(3200, STEP_MS * Math.sqrt(steps));
            walker.classList.toggle('is-left', to < from);
            moving = ms > 0;
            walker.classList.toggle('is-walking', moving);
            walker.style.transitionDuration = ms + 'ms';
            walker.style.transform = 'translateX(' + (to - 20) + 'px)';
            center(to, true);
            current = i;
            var arrive = function () {
                moving = false;
                walker.classList.remove('is-walking');
                showCard(i);
                if (auto) {
                    var n = nextLit(i, 1);
                    if (n < 0) { stopAuto(); } else { autoTimer = setTimeout(function () { walkTo(n); }, PAUSE_MS); }
                }
            };
            if (ms > 0) { setTimeout(arrive, ms); } else { arrive(); }
        }
        function stopAuto() {
            auto = false;
            clearTimeout(autoTimer);
            playBtn.innerHTML = '▶ ' + tri('继续散步', '계속 걷기', 'Keep walking');
            playBtn.classList.remove('is-on');
        }
        function startAuto() {
            auto = true;
            playBtn.innerHTML = '❚❚ ' + tri('暂停', '일시정지', 'Pause');
            playBtn.classList.add('is-on');
            var n = current < 0 || nextLit(current, 1) < 0 ? nextLit(-1, 1) : nextLit(current, 1);
            if (n >= 0) { walkTo(n); }
        }
        playBtn.addEventListener('click', function () { if (auto) { stopAuto(); } else { startAuto(); } });
        controls.querySelector('.shl-walk-next').addEventListener('click', function () {
            stopAuto(); walkTo(nextLit(current, 1));
        });
        controls.querySelector('.shl-walk-prev').addEventListener('click', function () {
            stopAuto(); walkTo(nextLit(current < 0 ? pins.length : current, -1));
        });
        stage.addEventListener('keydown', function (ev) {
            if (ev.key === 'ArrowRight') { ev.preventDefault(); stopAuto(); walkTo(nextLit(current, 1)); }
            if (ev.key === 'ArrowLeft') { ev.preventDefault(); stopAuto(); walkTo(nextLit(current, -1)); }
        });
        // When a filter chip changes the lit set, move to the first lit house if the current one went dark.
        function syncPins() {
            pins.forEach(function (p, j) { p.pin.classList.toggle('is-dim', !lit(j)); });
        }
        document.addEventListener('click', function (ev) {
            if (!ev.target.closest || !ev.target.closest('.shl-chip')) { return; }
            setTimeout(function () {
                syncPins();
                if (current >= 0 && !lit(current)) { stopAuto(); walkTo(nextLit(-1, 1)); }
                else if (current >= 0) { showCard(current); }
            }, 30);
        });

        // start standing in front of the first house
        walker.style.transitionDuration = '0ms';
        walker.style.transform = 'translateX(' + (pins[0].x - 20) + 'px)';
        current = 0;
        showCard(0);
        center(0, false);
    }

    document.addEventListener('DOMContentLoaded', function () {
        Array.prototype.forEach.call(document.querySelectorAll('.shl-walk'), setup);
    });
})();
