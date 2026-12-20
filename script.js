// Result galleries: one player per section with a thumbnail per example. Videos play only while on screen. At the
// last frame the boxes of the unobserved region are shown over the still for a few seconds, with the enlarged regions
// below, then the next example follows. A click on a thumbnail jumps to that example and the rotation continues.
// Four views: each example alternates between the backbone and Camsistency, one loop each, before the next example;
// a click on a label switches the version now.
(function () {
    var HOLD_MS = 2500;

    function el(tag, cls, html) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (html) e.innerHTML = html;
        return e;
    }
    function pct(x) { return x.toFixed(4) + '%'; }

    // one layer: video + last-frame still + boxes in the frame, and the enlarged regions in the zoom row
    function addLayer(frame, zooms, d, cls) {
        var L = el('div', 'layer ' + (cls || ''));
        var v = el('video');
        v.muted = true; v.playsInline = true; v.preload = 'none';
        v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
        v.poster = d.still; v.src = d.video;
        L.appendChild(v);
        var st = el('img', 'zb-still'); st.src = d.still; st.alt = '';
        L.appendChild(st);
        d.boxes.forEach(function (b) {
            var x = el('div', 'zb-box');
            x.style.cssText = 'left:' + pct(b.left) + ';top:' + pct(b.top) + ';width:' + pct(b.width) + ';height:' +
                pct(b.height) + ';color:' + b.color + ';';
            L.appendChild(x);
        });
        frame.appendChild(L);
        var Z = el('div', 'zlayer ' + (cls || ''));
        d.zooms.forEach(function (z) {
            var box = el('div', 'zb-zoom');
            box.style.cssText = 'left:' + pct(z.left) + ';width:' + pct(z.width) + ';color:' + z.color + ';';
            var img = el('img'); img.src = d.still; img.alt = '';
            img.style.cssText = 'width:' + pct(z.img_width) + ';left:' + pct(z.img_left) + ';top:' + pct(z.img_top) + ';';
            box.appendChild(img);
            Z.appendChild(box);
        });
        zooms.appendChild(Z);
        return v;
    }

    // the input video: video + last-frame still, no boxes
    function addPlain(frame, d) {
        frame.innerHTML = '';
        frame.style.aspectRatio = d.aspect[0] + ' / ' + d.aspect[1];
        var L = el('div', 'layer');
        var v = el('video');
        v.muted = true; v.playsInline = true; v.preload = 'none';
        v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
        v.poster = d.still; v.src = d.video;
        L.appendChild(v);
        var st = el('img', 'zb-still'); st.src = d.still; st.alt = '';
        L.appendChild(st);
        frame.appendChild(L);
        return v;
    }

    function setFrame(frame, zooms, d) {
        frame.innerHTML = ''; zooms.innerHTML = '';
        frame.style.aspectRatio = d.aspect[0] + ' / ' + d.aspect[1];
        zooms.style.aspectRatio = d.zoom_aspect[0] + ' / ' + d.zoom_aspect[1];
    }

    function ready(v) {
        return new Promise(function (res) {
            var evs = ['canplay', 'canplaythrough', 'seeked', 'loadeddata'];
            function chk() {
                if (!v.seeking && v.readyState >= 3) {
                    evs.forEach(function (e) { v.removeEventListener(e, chk); });
                    res();
                }
            }
            evs.forEach(function (e) { v.addEventListener(e, chk); });
            chk();
        });
    }

    // plays the current videos of a frame in sync. At the end of each hold, next() may load other videos (then it
    // returns true and the player starts them); otherwise the same videos play again.
    function Player(root, next) {
        var self = this, state = 'rest', token = 0, visible = false, vids = [];
        function cls(n, on) { root.classList.toggle(n, on); }
        function playAll() { vids.forEach(function (v) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }); }
        function pauseAll() { vids.forEach(function (v) { v.pause(); }); }
        function rest() {
            token++; state = 'rest'; pauseAll();
            cls('no-still', false); cls('no-ov', false);
        }
        function start() {
            var my = ++token;
            state = 'wait'; cls('no-ov', true); pauseAll();
            vids.forEach(function (v) {
                if (v.preload !== 'auto') { v.preload = 'auto'; v.load(); }
                v.currentTime = 0;
            });
            Promise.all(vids.map(ready)).then(function () {
                if (my !== token) return;
                cls('no-still', true); state = 'play'; playAll();
            });
        }
        function hold() {
            var my = ++token;
            state = 'hold'; cls('no-still', false); cls('no-ov', false);
            setTimeout(function () {
                if (my !== token) return;
                if (next) next();
                if (visible) start(); else rest();
            }, HOLD_MS);
        }
        function onEnded() {
            if (state === 'play' && vids.every(function (x) { return x.ended; })) hold();
        }
        // new videos (a new example): show its last frame and boxes, and play it if on screen
        self.load = function (list) {
            pauseAll();
            vids = list;
            vids.forEach(function (v) { v.addEventListener('ended', onEnded); });
            rest();
            if (visible) start();
        };
        // the same videos, after a version switch: keep playing
        root.addEventListener('click', function () {
            if (state === 'play') { pauseAll(); state = 'paused'; }
            else if (state === 'paused') { state = 'play'; playAll(); }
            else if (state === 'rest' || state === 'hold') start();
            else if (state === 'wait') rest();
        });
        new IntersectionObserver(function (es) {
            es.forEach(function (e) {
                visible = e.isIntersecting;
                if (visible && state === 'rest') start();
                else if (!visible && state !== 'rest') rest();
            });
        }, { threshold: 0.35 }).observe(root);
    }

    // a thumbnail strip; onClick(i) on clicks. Returns setActive(i).
    function thumbs(host, items, onClick) {
        var btns = items.map(function (it, i) {
            var b = el('button', 'scene-btn');
            b.type = 'button';
            b.setAttribute('aria-label', 'Scene ' + (i + 1));
            var img = el('img'); img.src = it.thumb; img.alt = 'Scene ' + (i + 1);
            b.appendChild(img);
            b.addEventListener('click', function (e) { e.stopPropagation(); onClick(i); });
            host.appendChild(b);
            return b;
        });
        return function (i) { btns.forEach(function (b, j) { b.classList.toggle('active', j === i); }); };
    }

    // two views: one player (View 1 | View 2 | View 2 + Camsistency), the examples in turn
    function initTwo() {
        var root = document.getElementById('two-player');
        if (!root) return;
        var frame = root.querySelector('.zb-frame'), zooms = root.querySelector('.zb-zooms');
        var idx = 0, player;
        function show(i) {
            idx = i;
            var ex = TWO_VIEW[i];
            document.getElementById('two-model-name').textContent = ex.baseline;
            setFrame(frame, zooms, ex);
            var v = addLayer(frame, zooms, ex);
            setActive(idx);
            return [v];
        }
        var setActive = thumbs(document.getElementById('two-scenes'), TWO_VIEW, function (i) { player.load(show(i)); });
        player = new Player(root, function () { player.load(show((idx + 1) % TWO_VIEW.length)); });
        player.load(show(0));
    }

    // four views: one player with the backbone and Camsistency layers; each example alternates, then the next follows
    function initFour() {
        var root = document.getElementById('four-player');
        if (!root) return;
        var frame = root.querySelector('.zb-frame:not(.in-frame)'), zooms = root.querySelector('.zb-zooms');
        var inFrame = root.querySelector('.in-frame');
        var bBase = root.querySelector('.sw.base'), bOurs = root.querySelector('.sw.ours');
        var idx = 0, player;
        function showVer(ours) { root.classList.toggle('show-ours', ours); }
        function show(i) {
            idx = i;
            var ex = FOUR_VIEW[i];
            bBase.textContent = ex.model;
            setFrame(frame, zooms, ex.base);
            var vb = addLayer(frame, zooms, ex.base, 'base');
            var vo = addLayer(frame, zooms, ex.ours, 'ours');
            var vi = addPlain(inFrame, ex.input);
            showVer(false);
            setActive(idx);
            return [vi, vb, vo];
        }
        var setActive = thumbs(document.getElementById('four-scenes'), FOUR_VIEW, function (i) { player.load(show(i)); });
        [[bBase, false], [bOurs, true]].forEach(function (p) {
            p[0].addEventListener('click', function (e) { e.stopPropagation(); showVer(p[1]); });
        });
        player = new Player(root, function () {
            if (!root.classList.contains('show-ours')) { showVer(true); return; }   // backbone loop done: Camsistency next
            player.load(show((idx + 1) % FOUR_VIEW.length));                       // both shown: next example
        });
        player.load(show(0));
    }

    // hero video: plays only while on screen
    function initHero() {
        document.querySelectorAll('video.on-screen').forEach(function (v) {
            new IntersectionObserver(function (es) {
                es.forEach(function (e) {
                    if (e.isIntersecting) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
                    else v.pause();
                });
            }, { threshold: 0.35 }).observe(v);
        });
    }

    document.addEventListener('DOMContentLoaded', function () { initHero(); initTwo(); initFour(); });
})();
