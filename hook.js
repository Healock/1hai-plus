(function() {
    'use strict';

    if (window.__haiPlusHookInstalled) return;
    window.__haiPlusHookInstalled = true;
    
    console.log("🛡️ [1hai+] 零内存拦截与实时联动引擎已装载");

    const isCrawling = () => document.body && document.body.getAttribute('data-tm-crawling') === 'true';
    const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[ch]));

    // ================= 【核心防御：物理阉割 WebGL 与 Worker】 =================
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, attrs) {
        if (isCrawling()) {
            if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null; 
        }
        return origGetContext.call(this, type, attrs);
    };

    const OrigWorker = window.Worker;
    window.Worker = function(...args) {
        if (isCrawling()) {
            const url = String(args[0] || '');
            if (url.includes('worker_wasm') || url.includes('baidu')) {
                return { postMessage: function(){}, terminate: function(){}, addEventListener: function(){}, removeEventListener: function(){}, dispatchEvent: function(){ return true; }, onmessage: null, onerror: null };
            }
        }
        return new OrigWorker(...args);
    };

    // ================= 【网络请求嗅探器】 =================
    let activeReqs = 0;
    function updateReqs(delta) {
        activeReqs = Math.max(0, activeReqs + delta);
        if (document.body) document.body.setAttribute('data-tm-net-active', activeReqs > 0 ? 'true' : 'false');
    }
    if (document.body) document.body.setAttribute('data-tm-net-active', 'false');

    const origOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function(method, url, ...rest) {
        try { if (isCrawling() && typeof url === 'string' && (url.includes('/GPS/') || url.includes('Car'))) this._tmIsTarget = true; } catch(e) {}
        return origOpen.call(this, method, url, ...rest);
    };
    const origSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function(...args) {
        if (this._tmIsTarget) { updateReqs(1); this.addEventListener('loadend', () => updateReqs(-1)); }
        return origSend.apply(this, args);
    };
    const origFetch = window.fetch;
    window.fetch = async function(...args) {
        let isTarget = false;
        try {
            const url = typeof args[0] === 'string' ? args[0] : (args[0]?.url || '');
            if (isCrawling() && (url.includes('/GPS/') || url.includes('Car'))) isTarget = true;
        } catch(e) {}
        if (isTarget) updateReqs(1);
        try { return await origFetch.apply(this, args); } finally { if (isTarget) updateReqs(-1); }
    };

    // ================= 【纯粹的 JSON 拦截器】 =================
    const originalParse = JSON.parse;
    JSON.parse = function(...args) {
        const res = originalParse.apply(this, args);
        try {
            if (isCrawling() && res && typeof res === 'object') {
                const str = JSON.stringify(res);
                if (str.includes('lat') || str.includes('latitude') || str.includes('lng') || str.includes('longitude')) {
                    let coords = [];
                    function search(o) {
                        if (!o || typeof o !== 'object') return;
                        if (Array.isArray(o)) { o.forEach(search); return; }
                        let lat = o.lat || o.latitude || o.Lat || o.Latitude || o.carLat || o.storeLat;
                        let lng = o.lng || o.longitude || o.Lng || o.Longitude || o.lon || o.Lon || o.carLng || o.storeLng;
                        if (lat && lng && !isNaN(parseFloat(lat)) && !isNaN(parseFloat(lng))) {
                            if (lat > 15 && lat < 55 && lng > 70 && lng < 140) {
                                coords.push({ lng: parseFloat(lng), lat: parseFloat(lat) });
                            }
                        }
                        for (let key in o) { if (o[key] && typeof o[key] === 'object') search(o[key]); }
                    }
                    search(res);
                    if (coords.length > 0) window.postMessage({ type: "TM_API_DATA_CAPTURED", coords: coords }, "*");
                }
            }
        } catch(e) {}
        return res;
    };

    // ================= 【最终全局态势图引擎与地图实例托管】 =================
    window._tmFinalMapInstance = null; 

    // 通用的图层绘制方法
    function drawMapOverlays(map, fleetData, B) {
        const availableCars = fleetData.filter(car => !car.isRented && car.lng && car.lat);
        if (availableCars.length === 0) return;

        const storeMap = new Map();
        availableCars.forEach(car => {
            if (car.store && car.storeLng && car.storeLat && !storeMap.has(car.store)) {
                storeMap.set(car.store, { lng: car.storeLng, lat: car.storeLat, name: car.store });
            }
        });
        
        storeMap.forEach(store => {
            const pt = new B.Point(store.lng, store.lat);
            const storeHtml = `<div style="background: #ef4444; color: white; padding: 6px 12px; border-radius: 8px; box-shadow: 0 4px 15px rgba(239, 68, 68, 0.4); text-align: center; border: 2px solid white; white-space: nowrap; font-size: 14px; font-weight: bold; transform: translate(-50%, -100%); margin-top: -12px; position: relative; z-index: 100;">🏠 ${escapeHTML(store.name)}<div style="content: ''; position: absolute; bottom: -6px; left: 50%; transform: translateX(-50%); border-width: 6px 6px 0; border-style: solid; border-color: #ef4444 transparent transparent transparent; display: block; width: 0;"></div></div>`;
            const label = new B.Label(storeHtml, { position: pt, offset: new B.Size(0,0) });
            label.setStyle({ border:'none', background:'transparent', padding:'0', zIndex: 100 });
            map.addOverlay(label);
        });
        
        availableCars.forEach(car => {
            const pt = new B.Point(car.lng, car.lat);
            const carHtml = `
                <div class="tm-car-marker">
                    <div class="tm-car-dot"></div>
                    <div class="tm-car-tooltip">
                        <div class="tm-car-plate">${escapeHTML(car.plate)}</div>
                        <div class="tm-car-model">${escapeHTML(String(car.model || '').split('/')[0])}</div>
                    </div>
                </div>
            `;
            const label = new B.Label(carHtml, { position: pt, offset: new B.Size(-8,-8) });
            label.setStyle({ border:'none', background:'transparent', padding:'0', zIndex: 10 });
            label.addEventListener('click', function() {
                window.postMessage({ type: "TM_FOCUS_TABLE_ROW", plate: car.plate }, "*");
            });
            map.addOverlay(label);
        });
    }

    window.addEventListener('message', (e) => {
        if (e.data && e.data.type === "TM_FOCUS_CAR") {
            const B = window.BMapGL || window.BMap;
            if (window._tmFinalMapInstance && B) {
                const pt = new B.Point(e.data.lng, e.data.lat);
                window._tmFinalMapInstance.centerAndZoom(pt, 17);
            }
        }

        // 【新增】：后台静默热重载（不重置缩放和中心点）
        if (e.data && e.data.type === "TM_UPDATE_MAP") {
            const B = window.BMapGL || window.BMap;
            const map = window._tmFinalMapInstance;
            if (map && B) {
                map.clearOverlays(); // 擦除旧点
                drawMapOverlays(map, e.data.fleetData, B); // 绘制新点
            }
        }

        // 首次渲染主地图（会重置缩放和中心点）
        if (e.data && e.data.type === "TM_RENDER_MAP") {
            const fleetData = e.data.fleetData;
            
            const renderWhenReady = () => {
                const mapDiv = document.getElementById("tm-radar-map");
                if (!mapDiv || mapDiv.clientWidth < 100) { setTimeout(renderWhenReady, 100); return; }
                
                const B = window.BMapGL || window.BMap;
                if (!B) return;

                const map = new B.Map("tm-radar-map");
                map.enableScrollWheelZoom(true);
                window._tmFinalMapInstance = map; 

                const availableCars = fleetData.filter(car => !car.isRented && car.lng && car.lat);
                if (availableCars.length > 0) {
                    let sumLng = 0, sumLat = 0;
                    availableCars.forEach(car => { sumLng += parseFloat(car.lng); sumLat += parseFloat(car.lat); });
                    const centerPoint = new B.Point(sumLng / availableCars.length, sumLat / availableCars.length);
                    map.centerAndZoom(centerPoint, 12);
                    
                    drawMapOverlays(map, fleetData, B);
                    
                    setTimeout(() => { try { if (typeof map.checkResize === 'function') map.checkResize(); } catch(err){} map.setCenter(centerPoint); }, 500);
                } else {
                    map.centerAndZoom(new B.Point(120.6, 31.3), 11);
                }
            };
            renderWhenReady();
        }
    });
})();
