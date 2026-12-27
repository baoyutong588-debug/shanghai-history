/*
 * Photo carousel for site pages. Page markup (HTMLPurifier-safe, plain divs):
 *   <div class="shl-carousel">
 *     <div class="shl-slide"><a class="shl-slide-img" href="…"><img src="…" alt="…"></a>
 *       <div class="shl-slide-cap">…</div></div>
 *     …
 *   </div>
 * The script adds previous/next buttons, a counter, a thumbnail strip, autoplay (paused on hover/focus,
 * off when the reader prefers reduced motion), arrow keys and touch swipe.
 */
(function () {
    var INTERVAL = 5000;

    function setup(root) {
        var slides = Array.prototype.slice.call(root.querySelectorAll('.shl-slide'));
        if (!slides.length) { return; }
        var stage = document.createElement('div');
        stage.className = 'shl-stage';
        slides.forEach(function (s) { stage.appendChild(s); });
        root.appendChild(stage);
        root.setAttribute('role', 'region');
        root.setAttribute('aria-roledescription', 'carousel');
        root.setAttribute('tabindex', '0');

        function button(cls, label, text) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'shl-nav ' + cls;
            b.setAttribute('aria-label', label);
            b.textContent = text;
            stage.appendChild(b);
            return b;
        }
        var prev = button('shl-prev', '上一张 · 이전 · Previous', '‹');
        var next = button('shl-next', '下一张 · 다음 · Next', '›');
        var counter = document.createElement('div');
        counter.className = 'shl-counter';
        stage.appendChild(counter);

        var strip = document.createElement('div');
        strip.className = 'shl-thumbs';
        var thumbs = slides.map(function (s, i) {
            var img = s.querySelector('img');
            var t = document.createElement('button');
            t.type = 'button';
            t.className = 'shl-thumb';
            t.setAttribute('aria-label', String(i + 1));
            if (img) {
                var ti = document.createElement('img');
                ti.src = img.getAttribute('src');
                ti.alt = '';
                ti.loading = 'lazy';
                t.appendChild(ti);
            }
            t.addEventListener('click', function () { go(i, true); });
            strip.appendChild(t);
            return t;
        });
        root.appendChild(strip);

        var current = 0;
        function go(i, user) {
            current = (i + slides.length) % slides.length;
            slides.forEach(function (s, j) {
                s.classList.toggle('is-active', j === current);
                s.setAttribute('aria-hidden', j === current ? 'false' : 'true');
            });
            thumbs.forEach(function (t, j) { t.classList.toggle('is-active', j === current); });
            counter.textContent = (current + 1) + ' / ' + slides.length;
            var t = thumbs[current];
            if (t && strip.scrollWidth > strip.clientWidth) {
                strip.scrollTo({left: t.offsetLeft - strip.clientWidth / 2 + t.clientWidth / 2, behavior: 'smooth'});
            }
            if (user) { restart(); }
        }
        prev.addEventListener('click', function () { go(current - 1, true); });
        next.addEventListener('click', function () { go(current + 1, true); });
        root.addEventListener('keydown', function (ev) {
            if (ev.key === 'ArrowLeft') { ev.preventDefault(); go(current - 1, true); }
            if (ev.key === 'ArrowRight') { ev.preventDefault(); go(current + 1, true); }
        });

        // Touch swipe
        var startX = null;
        stage.addEventListener('touchstart', function (ev) { startX = ev.touches[0].clientX; }, {passive: true});
        stage.addEventListener('touchend', function (ev) {
            if (startX === null) { return; }
            var dx = ev.changedTouches[0].clientX - startX;
            if (Math.abs(dx) > 40) { go(current + (dx < 0 ? 1 : -1), true); }
            startX = null;
        });

        // Autoplay
        var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        var timer = null, paused = false;
        function restart() {
            if (timer) { clearInterval(timer); }
            timer = reduce ? null : setInterval(function () { if (!paused && !document.hidden) { go(current + 1); } },
                                                INTERVAL);
        }
        root.addEventListener('mouseenter', function () { paused = true; root.classList.add('is-paused'); });
        root.addEventListener('mouseleave', function () { paused = false; root.classList.remove('is-paused'); });
        root.addEventListener('focusin', function () { paused = true; });
        root.addEventListener('focusout', function () { paused = false; });

        root.classList.add('is-ready');
        go(0);
        restart();
    }

    document.addEventListener('DOMContentLoaded', function () {
        Array.prototype.forEach.call(document.querySelectorAll('.shl-carousel'), setup);
    });
})();
