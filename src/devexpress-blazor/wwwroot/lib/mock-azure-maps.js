// Offline stand-in for the Azure Maps Web SDK (window.atlas) and the Azure Maps REST endpoints that
// DevExtreme's dxMap "azure" provider uses. DevExtreme skips downloading atlas.min.js when
// window.atlas.Map already exists, and DxMap's stylesheet link is redirected to mock-azure-maps.css,
// so DxMap renders against this mock without any network access.
// Tiles are synthetic city blocks, geocoding uses a tiny gazetteer and routes follow a street grid.
(function () {
    'use strict';

    const TILE = 256;
    const MAX_ZOOM = 20;
    const AZURE_HOST = 'https://atlas.microsoft.com/';

    const STYLES = {
        road: { ground: '#f2efe9', street: '#ffffff', major: '#f9dc8c', blocks: ['#e4e0d8', '#dcd7cd', '#e9e5de', '#d6d1c7'], park: '#c8e6b0', water: '#aad3df', label: '#5f5f5f' },
        satellite: { ground: '#3d4a35', street: '#6b6b63', major: '#8a8270', blocks: ['#4f5b45', '#56604a', '#47533f', '#5d644f'], park: '#35552c', water: '#1f3d52', label: '#e0e0e0' },
        satellite_road_labels: { ground: '#3d4a35', street: '#9c9a90', major: '#d9c27a', blocks: ['#4f5b45', '#56604a', '#47533f', '#5d644f'], park: '#35552c', water: '#1f3d52', label: '#ffffff' },
    };

    const PLACES = {
        'brooklyn bridge,new york,ny': [-73.9969, 40.7061],
        'times square,new york,ny': [-73.986389, 40.755833],
        'central park,new york,ny': [-73.966111, 40.7825],
        'new york': [-74.006, 40.7128],
    };

    function clampLat(lat) { return Math.max(-85.05112878, Math.min(85.05112878, lat)); }
    function worldSize(zoom) { return TILE * Math.pow(2, zoom); }
    function project(lng, lat, zoom) {
        const size = worldSize(zoom);
        const s = Math.sin(clampLat(lat) * Math.PI / 180);
        return [(lng + 180) / 360 * size, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size];
    }
    function unproject(x, y, zoom) {
        const size = worldSize(zoom);
        const n = Math.PI - 2 * Math.PI * y / size;
        return [x / size * 360 - 180, 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)))];
    }
    function hash(x, y) {
        let h = (x * 374761393 + y * 668265263) | 0;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }
    function el(tag, className, parent) {
        const e = document.createElement(tag);
        if (className) e.className = className;
        if (parent) parent.appendChild(e);
        return e;
    }

    // ── atlas.data ──────────────────────────────────────────────────────────────────────────────
    class Position extends Array {
        static get [Symbol.species]() { return Array; }
        constructor(lng, lat) { super(); this.push(Number(lng) || 0, Number(lat) || 0); }
    }
    class BoundingBox extends Array {
        static get [Symbol.species]() { return Array; }
        constructor(values) { super(); this.push(...values); }
        static fromPositions(positions) {
            let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
            for (const p of positions) { w = Math.min(w, p[0]); e = Math.max(e, p[0]); s = Math.min(s, p[1]); n = Math.max(n, p[1]); }
            return new BoundingBox([w, s, e, n]);
        }
        static merge(a, b) {
            return new BoundingBox([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
        }
    }
    class LineString { constructor(coordinates) { this.type = 'LineString'; this.coordinates = coordinates; } }
    class Feature { constructor(geometry, properties) { this.type = 'Feature'; this.geometry = geometry; this.properties = properties || {}; } }

    class DataSource {
        constructor() { this.features = []; this.map = null; }
        add(feature) { this.features.push(...(Array.isArray(feature) ? feature : [feature])); this.map?._invalidate(); }
        clear() { this.features = []; this.map?._invalidate(); }
    }
    class LineLayer {
        constructor(source, id, options) { this.source = source; this.id = id; this.options = options || {}; }
    }

    // ── Markers, popups, controls ─────────────────────────────────────────────────────────────
    const PIN = '<svg width="28" height="38" viewBox="0 0 28 38"><path d="M14 0C6.3 0 0 6.3 0 14c0 10.5 14 24 14 24s14-13.5 14-24C28 6.3 21.7 0 14 0z" fill="#1a73e8" stroke="#fff" stroke-width="2"/><circle cx="14" cy="14" r="5" fill="#fff"/></svg>';

    class HtmlMarker {
        constructor(options) {
            this.options = Object.assign({ position: new Position(0, 0), htmlContent: PIN }, options);
            this.element = el('div', 'mock-atlas-marker');
            const content = this.options.htmlContent;
            if (typeof content === 'string') this.element.innerHTML = content;
            else if (content) this.element.appendChild(content);
            this.map = null;
        }
        getOptions() { return this.options; }
        setOptions(options) { Object.assign(this.options, options); this.map?._invalidate(); }
    }

    class Popup {
        constructor(options) {
            this.options = Object.assign({ position: new Position(0, 0), pixelOffset: [0, 0] }, options);
            this.element = el('div', 'mock-atlas-popup');
            if (this.options.content instanceof Node) this.element.appendChild(this.options.content);
            else if (this.options.content) this.element.innerHTML = this.options.content;
            this.opened = false;
            this.map = null;
        }
        open(map) { if (map) map.popups.add(this); this.opened = true; this.map?._invalidate(); }
        close() { this.opened = false; this.map?._invalidate(); }
        isOpen() { return this.opened; }
        setOptions(options) { Object.assign(this.options, options); this.map?._invalidate(); }
    }

    class Control {
        constructor(kind, options) { this.kind = kind; this.options = options || {}; this.element = null; }
        onAdd(map) {
            const box = el('div', 'mock-atlas-control');
            const button = (text, title, action) => {
                const b = el('button', null, box);
                b.type = 'button';
                b.textContent = text;
                b.title = title;
                b.addEventListener('click', e => { e.stopPropagation(); action(); });
            };
            if (this.kind === 'zoom') {
                button('+', 'Zoom in', () => map._zoomBy(1));
                button('\u2212', 'Zoom out', () => map._zoomBy(-1));
            } else if (this.kind === 'style') {
                const styles = this.options.mapStyles || Object.keys(STYLES);
                button('\u25A6', 'Map style', () => {
                    const next = styles[(styles.indexOf(map._style) + 1) % styles.length];
                    map.setStyle({ style: next });
                });
            } else if (this.kind === 'compass') {
                button('\u2B06', 'Reset bearing', () => { });
            } else {
                button('\u25E2', 'Reset pitch', () => { });
            }
            this.element = box;
            return box;
        }
    }

    // ── Map ─────────────────────────────────────────────────────────────────────────────────────
    class Map {
        constructor(container, options) {
            options = options || {};
            this._container = typeof container === 'string' ? document.getElementById(container) : container;
            this._center = options.center ? [options.center[0], options.center[1]] : [0, 0];
            this._zoom = typeof options.zoom === 'number' ? options.zoom : 1;
            this._style = STYLES[options.style] ? options.style : 'road';
            this._interactive = options.interactive !== false;
            this._handlers = [];
            this._ready = false;
            this._frame = 0;
            this._markers = [];
            this._popups = [];
            this._sources = [];
            this._layers = [];
            this._controls = [];

            this._root = el('div', 'mock-atlas-map', this._container);
            this._canvas = el('canvas', null, this._root);
            this._svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            this._svg.setAttribute('class', 'mock-atlas-lines');
            this._root.appendChild(this._svg);
            this._overlay = el('div', 'mock-atlas-overlay', this._root);
            this._controlBox = el('div', 'mock-atlas-controls', this._root);
            el('div', 'mock-atlas-attribution', this._root).textContent = 'Offline mock map data';

            const self = this;
            this.events = {
                add(name, target, handler) { return self._addHandler(name, target, handler); },
                remove(name, target, handler) { self._removeHandler(name, target, handler); },
            };
            this.markers = this._collection(this._markers, m => { this._overlay.appendChild(m.element); this._bindMarker(m); }, m => m.element.remove());
            this.popups = this._collection(this._popups, p => this._overlay.appendChild(p.element), p => p.element.remove());
            this.sources = this._collection(this._sources, () => { }, () => { });
            this.layers = this._collection(this._layers, () => { }, () => { });
            this.controls = {
                add(controls) {
                    for (const c of Array.isArray(controls) ? controls : [controls]) {
                        self._controls.push(c);
                        self._controlBox.appendChild(c.onAdd(self));
                    }
                },
                remove(controls) {
                    for (const c of Array.isArray(controls) ? controls : [controls]) {
                        const i = self._controls.indexOf(c);
                        if (i >= 0) self._controls.splice(i, 1);
                        c.element?.remove();
                    }
                },
                getControls() { return self._controls.slice(); },
            };

            this._attachInput();
            if (typeof ResizeObserver === 'function') {
                this._resizeObserver = new ResizeObserver(() => this._invalidate());
                this._resizeObserver.observe(this._root);
            }
            this._invalidate();
            setTimeout(() => { this._ready = true; this._fire('ready', null, { type: 'ready', map: this }); }, 0);
        }

        _collection(list, onAdd, onRemove) {
            const self = this;
            return {
                add(items) {
                    for (const item of Array.isArray(items) ? items : [items]) {
                        if (list.includes(item)) continue;
                        list.push(item);
                        item.map = self;
                        onAdd(item);
                    }
                    self._invalidate();
                },
                remove(items) {
                    for (const item of Array.isArray(items) ? items : [items]) {
                        const i = list.indexOf(item);
                        if (i < 0) continue;
                        list.splice(i, 1);
                        item.map = null;
                        onRemove(item);
                    }
                    self._invalidate();
                },
                clear() { this.remove(list.slice()); },
                getMarkers() { return list.slice(); },
            };
        }

        _addHandler(name, target, handler) {
            if (typeof target === 'function') { handler = target; target = null; }
            const entry = { name, target, handler };
            this._handlers.push(entry);
            if (name === 'ready' && this._ready) queueMicrotask(() => handler({ type: 'ready', map: this }));
            return entry;
        }
        _removeHandler(name, target, handler) {
            if (typeof name === 'object' && name) {
                this._handlers = this._handlers.filter(h => h !== name);
                return;
            }
            if (typeof target === 'function') { handler = target; target = null; }
            this._handlers = this._handlers.filter(h => !(h.name === name && h.handler === handler && (h.target || null) === (target || null)));
        }
        _fire(name, target, args) {
            for (const h of this._handlers.slice()) {
                if (h.name === name && (h.target || null) === (target || null)) h.handler(args);
            }
        }

        _bindMarker(marker) {
            marker.element.addEventListener('click', e => {
                e.stopPropagation();
                this._fire('click', marker, { type: 'click', target: marker, position: marker.options.position, originalEvent: e });
            });
        }

        _attachInput() {
            let drag = null;
            this._root.addEventListener('pointerdown', e => {
                if (!this._interactive || e.button !== 0 || e.target.closest('.mock-atlas-control,.mock-atlas-marker,.mock-atlas-popup')) return;
                drag = { x: e.clientX, y: e.clientY, center: project(this._center[0], this._center[1], this._zoom), moved: false };
                this._root.setPointerCapture?.(e.pointerId);
            });
            this._root.addEventListener('pointermove', e => {
                if (!drag) return;
                const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
                if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
                drag.moved = true;
                this._center = unproject(drag.center[0] - dx, drag.center[1] - dy, this._zoom);
                this._moved();
            });
            this._root.addEventListener('pointerup', e => {
                const d = drag;
                drag = null;
                if (!d || d.moved) return;
                const rect = this._root.getBoundingClientRect();
                const position = this._toPosition(e.clientX - rect.left, e.clientY - rect.top);
                this._fire('click', null, { type: 'click', position, originalEvent: e });
            });
            this._root.addEventListener('wheel', e => {
                if (!this._interactive) return;
                e.preventDefault();
                this._zoomBy(e.deltaY < 0 ? 1 : -1);
            }, { passive: false });
        }

        _size() { return [this._root.clientWidth || 1, this._root.clientHeight || 1]; }
        _toPosition(px, py) {
            const [w, h] = this._size();
            const c = project(this._center[0], this._center[1], this._zoom);
            const p = unproject(c[0] + px - w / 2, c[1] + py - h / 2, this._zoom);
            return new Position(p[0], p[1]);
        }
        _toPixel(lng, lat) {
            const [w, h] = this._size();
            const c = project(this._center[0], this._center[1], this._zoom);
            const p = project(lng, lat, this._zoom);
            return [p[0] - c[0] + w / 2, p[1] - c[1] + h / 2];
        }
        _zoomBy(delta) {
            this._zoom = Math.max(0, Math.min(MAX_ZOOM, Math.round(this._zoom) + delta));
            this._moved();
        }
        _moved() {
            this._invalidate();
            this._fire('move', null, { type: 'move' });
        }

        getCamera() {
            const [w, h] = this._size();
            const nw = this._toPosition(0, 0), se = this._toPosition(w, h);
            return { center: new Position(this._center[0], this._center[1]), zoom: this._zoom, bounds: new BoundingBox([nw[0], se[1], se[0], nw[1]]), bearing: 0, pitch: 0 };
        }
        setCamera(options) {
            if (options.bounds) {
                const [w, s, e, n] = options.bounds;
                const padding = typeof options.padding === 'number' ? options.padding : 0;
                const [width, height] = this._size();
                const a = project(w, n, 0), b = project(e, s, 0);
                const spanX = Math.max(1e-9, b[0] - a[0]), spanY = Math.max(1e-9, b[1] - a[1]);
                const fit = Math.min((width - 2 * padding) / spanX, (height - 2 * padding) / spanY);
                this._zoom = Math.max(0, Math.min(MAX_ZOOM, Math.log2(Math.max(fit, 1e-9))));
                this._center = unproject((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0);
            }
            if (options.center) this._center = [options.center[0], options.center[1]];
            if (typeof options.zoom === 'number') this._zoom = Math.max(0, Math.min(MAX_ZOOM, options.zoom));
            this._invalidate();
        }
        getStyle() { return { style: this._style }; }
        setStyle(options) { if (options && STYLES[options.style]) { this._style = options.style; this._invalidate(); } }
        setUserInteraction(options) { this._interactive = options.interactive !== false; }
        resize() { this._invalidate(); }
        getMapContainer() { return this._root; }
        dispose() {
            cancelAnimationFrame(this._frame);
            this._resizeObserver?.disconnect();
            this._handlers = [];
            this._root.remove();
        }

        _invalidate() {
            if (this._frame) return;
            this._frame = requestAnimationFrame(() => { this._frame = 0; this._render(); });
        }

        _render() {
            const [w, h] = this._size();
            const ratio = window.devicePixelRatio || 1;
            if (this._canvas.width !== Math.round(w * ratio) || this._canvas.height !== Math.round(h * ratio)) {
                this._canvas.width = Math.round(w * ratio);
                this._canvas.height = Math.round(h * ratio);
            }
            const ctx = this._canvas.getContext('2d');
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
            this._drawTiles(ctx, w, h, STYLES[this._style]);

            for (const m of this._markers) {
                const [x, y] = this._toPixel(m.options.position[0], m.options.position[1]);
                m.element.style.transform = `translate(${x}px, ${y}px)`;
            }
            for (const p of this._popups) {
                p.element.style.display = p.opened ? '' : 'none';
                if (!p.opened) continue;
                const [x, y] = this._toPixel(p.options.position[0], p.options.position[1]);
                const [ox, oy] = p.options.pixelOffset || [0, 0];
                p.element.style.transform = `translate(${x + ox}px, ${y + oy}px)`;
            }
            this._svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
            let markup = '';
            for (const layer of this._layers) {
                if (!(layer instanceof LineLayer) || !this._sources.includes(layer.source)) continue;
                const o = layer.options;
                for (const f of layer.source.features) {
                    if (!f.geometry || f.geometry.type !== 'LineString') continue;
                    const points = f.geometry.coordinates.map(c => this._toPixel(c[0], c[1]).map(v => v.toFixed(1)).join(',')).join(' ');
                    markup += `<polyline points="${points}" fill="none" stroke="${o.strokeColor || '#1a73e8'}" stroke-opacity="${o.strokeOpacity ?? 1}" stroke-width="${o.strokeWidth || 5}" stroke-linecap="round" stroke-linejoin="round"/>`;
                }
            }
            this._svg.innerHTML = markup;
        }

        _drawTiles(ctx, w, h, style) {
            ctx.fillStyle = style.ground;
            ctx.fillRect(0, 0, w, h);
            const block = 64;
            const c = project(this._center[0], this._center[1], this._zoom);
            const left = c[0] - w / 2, top = c[1] - h / 2;
            const bx0 = Math.floor(left / block), by0 = Math.floor(top / block);
            const bx1 = Math.floor((left + w) / block), by1 = Math.floor((top + h) / block);
            const level = Math.round(this._zoom);
            for (let by = by0; by <= by1; by++) {
                for (let bx = bx0; bx <= bx1; bx++) {
                    const r = hash(bx * 31 + level, by * 17 - level);
                    const street = (bx % 4 === 0 ? 7 : 3);
                    const avenue = (by % 4 === 0 ? 7 : 3);
                    ctx.fillStyle = r < 0.06 ? style.water : r < 0.16 ? style.park : style.blocks[Math.floor(r * 97) % style.blocks.length];
                    ctx.fillRect(bx * block - left + street, by * block - top + avenue, block - street - 3, block - avenue - 3);
                }
            }
            ctx.fillStyle = style.major;
            for (let bx = bx0; bx <= bx1 + 1; bx++) {
                if (bx % 4 === 0) ctx.fillRect(bx * block - left - 1, 0, 6, h);
            }
            for (let by = by0; by <= by1 + 1; by++) {
                if (by % 4 === 0) ctx.fillRect(0, by * block - top - 1, w, 6);
            }
            ctx.fillStyle = style.label;
            ctx.font = '11px sans-serif';
            for (let by = by0; by <= by1 + 1; by++) {
                if (by % 4 === 0) ctx.fillText(`${(by >> 2) + 1} St`, 6, by * block - top - 4);
            }
            for (let bx = bx0; bx <= bx1 + 1; bx++) {
                if (bx % 4 === 0) ctx.fillText(`Ave ${String.fromCharCode(65 + (((bx >> 2) % 26) + 26) % 26)}`, bx * block - left + 8, 14);
            }
        }
    }

    // ── Azure Maps REST mock (geocode + route directions) ───────────────────────────────────────
    function geocode(query) {
        const key = String(query || '').toLowerCase().replace(/\s*,\s*/g, ',').trim();
        let coords = PLACES[key];
        if (!coords) {
            let h = 0;
            for (const ch of key) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0;
            coords = [-74.006 + (hash(h, 1) - 0.5) * 0.1, 40.7128 + (hash(h, 2) - 0.5) * 0.1];
        }
        return { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: coords }, properties: {} }] };
    }

    function route(query) {
        const stops = String(query || '').split(':').map(s => s.split(',').map(Number)).filter(p => p.length === 2 && p.every(Number.isFinite));
        const legs = [];
        for (let i = 1; i < stops.length; i++) {
            const [lat0, lng0] = stops[i - 1];
            const [lat1, lng1] = stops[i];
            const points = [];
            const steps = 12;
            // Walk along the avenue first, then the cross street, like a grid city route.
            for (let s = 0; s <= steps; s++) points.push({ latitude: lat0 + (lat1 - lat0) * s / steps, longitude: lng0 });
            for (let s = 1; s <= steps; s++) points.push({ latitude: lat1, longitude: lng0 + (lng1 - lng0) * s / steps });
            legs.push({ summary: { lengthInMeters: 0, travelTimeInSeconds: 0 }, points });
        }
        return { routes: legs.length ? [{ legs }] : [] };
    }

    function mockResponse(url) {
        if (!url.startsWith(AZURE_HOST)) return null;
        const u = new URL(url);
        if (u.pathname.startsWith('/geocode')) return geocode(u.searchParams.get('query'));
        if (u.pathname.startsWith('/route/directions')) return route(u.searchParams.get('query'));
        return {};
    }

    const open = XMLHttpRequest.prototype.open;
    const send = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url) {
        this.__mockAtlasUrl = typeof url === 'string' ? url : String(url);
        return open.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function () {
        const body = this.__mockAtlasUrl ? mockResponse(this.__mockAtlasUrl) : null;
        if (!body) return send.apply(this, arguments);
        const text = JSON.stringify(body);
        setTimeout(() => {
            Object.defineProperty(this, 'readyState', { value: 4, configurable: true });
            Object.defineProperty(this, 'status', { value: 200, configurable: true });
            Object.defineProperty(this, 'responseText', { value: text, configurable: true });
            Object.defineProperty(this, 'response', { value: text, configurable: true });
            this.dispatchEvent(new Event('readystatechange'));
            this.dispatchEvent(new Event('load'));
            this.dispatchEvent(new Event('loadend'));
        }, 0);
    };

    // DxMap renders <link href="https://atlas.microsoft.com/.../atlas.min.css">; point it at the local mock styles
    // before Blazor inserts the element so the browser never requests the online stylesheet.
    function redirectStylesheet(node) {
        if (node instanceof HTMLLinkElement && (node.getAttribute('href') || '').startsWith(AZURE_HOST)) {
            node.setAttribute('href', new URL('lib/mock-azure-maps.css', document.baseURI).href);
        }
    }
    for (const name of ['appendChild', 'insertBefore']) {
        const original = Node.prototype[name];
        Node.prototype[name] = function (node) {
            redirectStylesheet(node);
            return original.apply(this, arguments);
        };
    }

    window.atlas = {
        Map,
        HtmlMarker,
        Popup,
        data: { Position, BoundingBox, LineString, Feature },
        source: { DataSource },
        layer: { LineLayer },
        control: {
            ZoomControl: class extends Control { constructor(o) { super('zoom', o); } },
            StyleControl: class extends Control { constructor(o) { super('style', o); } },
            CompassControl: class extends Control { constructor(o) { super('compass', o); } },
            PitchControl: class extends Control { constructor(o) { super('pitch', o); } },
        },
    };
})();
