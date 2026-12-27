/* "复制" buttons for the contact page (scripts/setup_contact_page.py): every <p class="shl-copyable"> gets a small
   button that copies the text of its <strong> (email address, WeChat ID). The button is added here rather than
   written into the page because Omeka's HTML filter may strip <button> elements and data-* attributes.
   Uses the Clipboard API, with a hidden textarea as fallback on http:// pages where the API is missing. */
(function () {
    var LABEL = ['<span lang="zh-Hans">复制</span><span lang="ko">복사</span><span lang="en">Copy</span>',
                 '<span lang="zh-Hans">已复制</span><span lang="ko">복사됨</span><span lang="en">Copied</span>'];

    function fallback(text) {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        return ok;
    }

    function copy(btn, text) {
        var done = function () {
            btn.classList.add('is-done');
            btn.innerHTML = LABEL[1];
            clearTimeout(btn._shlTimer);
            btn._shlTimer = setTimeout(function () { btn.classList.remove('is-done'); btn.innerHTML = LABEL[0]; }, 2000);
        };
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(done, function () { if (fallback(text)) done(); });
        } else if (fallback(text)) {
            done();
        }
    }

    function init() {
        var rows = document.querySelectorAll('.shl-copyable');
        for (var i = 0; i < rows.length; i++) {
            var strong = rows[i].querySelector('strong');
            if (!strong || rows[i].querySelector('.shl-copy')) continue;
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'shl-copy';
            btn.innerHTML = LABEL[0];
            btn.addEventListener('click', (function (b, s) {
                return function () { copy(b, s.textContent.trim()); };
            })(btn, strong));
            rows[i].appendChild(btn);
        }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
