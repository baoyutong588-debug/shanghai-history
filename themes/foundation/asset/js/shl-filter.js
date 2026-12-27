/*
 * Filter chips. Markup (HTMLPurifier-safe: classes and fragment links only):
 *   <div class="shl-filters"> <a class="shl-chip" href="#shl-f-all">…</a> <a class="shl-chip" href="#shl-f-KEY">…</a> … </div>
 *   elements to filter: class "shl-filterable shl-f-KEY1 shl-f-KEY2 …"
 * Clicking a chip keeps the matching elements lit and dims the rest; "all" (or clicking the active chip
 * again) clears the filter. One filter is active at a time across all chip groups on the page.
 */
(function () {
    document.addEventListener('DOMContentLoaded', function () {
        var chips = Array.prototype.slice.call(document.querySelectorAll('.shl-chip'));
        var items = Array.prototype.slice.call(document.querySelectorAll('.shl-filterable'));
        if (!chips.length || !items.length) { return; }
        var active = 'all';

        function keyOf(chip) {
            var m = (chip.getAttribute('href') || '').match(/#shl-f-(.+)$/);
            return m ? m[1] : null;
        }
        function apply(key) {
            active = key;
            items.forEach(function (el) {
                var on = key === 'all' || el.classList.contains('shl-f-' + key);
                el.classList.toggle('is-dim', !on);
                el.classList.toggle('is-lit', key !== 'all' && on);
            });
            chips.forEach(function (c) {
                var k = keyOf(c);
                c.classList.toggle('is-active', k === key || (key === 'all' && k === 'all'));
                c.setAttribute('aria-pressed', k === key ? 'true' : 'false');
            });
        }
        chips.forEach(function (c) {
            c.setAttribute('role', 'button');
            c.addEventListener('click', function (ev) {
                ev.preventDefault();
                var k = keyOf(c);
                if (!k) { return; }
                apply(k === active && k !== 'all' ? 'all' : k);
            });
        });
        apply('all');
    });
})();
