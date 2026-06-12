(function () {
    'use strict';

    window.HaiPlus = window.HaiPlus || {};
    const U = window.HaiPlus.Utils;

    window.HaiPlus.Radar = {
        fleetData: [],
        isCrawling: false,
        isAutoUpdating: false, // 自动巡航开关
        stats: { success: 0, rented: 0, failed: 0 },
        seenMessages: new Set(),
        currentApiCoords: [],
        messageHandler: null,

        init: function() {
            this.injectWiretap();

            if (this.messageHandler) window.removeEventListener("message", this.messageHandler);
            this.messageHandler = (e) => {
                if (e.data && e.data.type === "TM_API_DATA_CAPTURED") {
                    this.currentApiCoords = this.currentApiCoords.concat(e.data.coords);
                }
                
                if (e.data && e.data.type === "TM_FOCUS_TABLE_ROW") {
                    const plate = e.data.plate;
                    const allRows = document.querySelectorAll('#tm-radar-tbody tr');
                    allRows.forEach(tr => tr.classList.remove('tm-row-active'));
                    
                    const targetRow = Array.from(allRows).find(tr => tr.getAttribute('data-plate') === plate);
                    if (targetRow) {
                        targetRow.classList.add('tm-row-active');
                        targetRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                }
            };
            window.addEventListener("message", this.messageHandler);

            if (!document.getElementById("tm-radar-start-btn")) {
                const btn = document.createElement("button"); 
                btn.type = "button";
                btn.id = "tm-radar-start-btn"; 
                btn.className = "tm-radar-start-btn";
                btn.innerHTML = `🌍 启动大地图`;
                btn.onclick = (e) => {
                    e.preventDefault(); e.stopPropagation();
                    this.startCrawl();
                };
                document.body.appendChild(btn);
            }
        },

        destroy: function() {
            if (this.messageHandler) window.removeEventListener("message", this.messageHandler);
            this.messageHandler = null;
            this.isCrawling = false;
            this.isAutoUpdating = false;
            document.body.setAttribute('data-tm-crawling', 'false');
            const btn = document.getElementById("tm-radar-start-btn");
            if (btn) btn.remove();
            const prog = document.getElementById("tm-radar-mini-progress");
            if (prog) prog.remove();
            this.closeRadar();
        },

        injectWiretap: function() {
            if (document.getElementById("tm-dual-wiretap")) return;
            const script = document.createElement("script");
            script.id = "tm-dual-wiretap";
            script.src = chrome.runtime.getURL("hook.js");
            document.documentElement.appendChild(script);
        },

        updateProgress: function(current, total, text) {
            let p = document.getElementById("tm-radar-mini-progress");
            if (!p) {
                p = document.createElement("div");
                p.id = "tm-radar-mini-progress";
                p.innerHTML = `
                    <div style="font-weight:bold; font-size:14px; display:flex; align-items:center; gap:8px;">
                        <span class="tm-spin" style="color:#10b981;">↻</span> 扫描中...
                    </div>
                    <div style="height:6px; background:#e5e7eb; border-radius:3px; overflow:hidden; margin-top:8px;">
                        <div id="tm-radar-bar" style="height:100%; width:0%; background:#10b981; transition:width 0.2s;"></div>
                    </div>
                    <div id="tm-radar-status" style="font-size:12px; color:#4b5563; margin-top:8px;"></div>
                    <div style="font-size:11px; color:#6b7280; margin-top:4px;">
                        成:<span id="tm-radar-succ">0</span> | 租:<span id="tm-radar-rent">0</span> | 败:<span id="tm-radar-fail">0</span>
                    </div>
                    <button type="button" id="tm-radar-stop-btn" class="tm-btn tm-btn-danger" style="margin-top:12px; width:100%;">强制终止</button>
                `;
                document.body.appendChild(p);
                document.getElementById("tm-radar-stop-btn").onclick = (e) => { 
                    e.preventDefault(); e.stopPropagation();
                    this.isCrawling = false; 
                };
            }
            p.style.display = "flex";
            document.getElementById("tm-radar-bar").style.width = `${(current / total) * 100}%`;
            document.getElementById("tm-radar-status").innerText = `进度: ${current}/${total} | 当前: ${text}`;
            document.getElementById("tm-radar-succ").innerText = this.stats.success;
            document.getElementById("tm-radar-rent").innerText = this.stats.rented;
            document.getElementById("tm-radar-fail").innerText = this.stats.failed;
        },

        hideProgress: function() {
            const p = document.getElementById("tm-radar-mini-progress");
            if (p) p.style.display = "none";
        },

        // 【新增】：后台自动巡航守护进程
        autoUpdateLoop: async function() {
            while (this.isAutoUpdating) {
                // 等待 5 秒 (分片等待，以便随时响应关闭指令)
                let ticks = 10;
                while (ticks > 0 && this.isAutoUpdating) {
                    await U.sleep(100);
                    ticks--;
                }
                
                if (!this.isAutoUpdating) break;
                if (!this.isCrawling) {
                    await this.runCrawl(true); // 传入 true 表示静默执行
                }
            }
        },

        startCrawl: async function() {
            await this.runCrawl(false); // 正常执行，显示进度条
        },

        // 核心爬虫引擎（支持前台显示与后台静默双模式）
        runCrawl: async function(isSilent) {
            if (this.isCrawling) return;
            this.isCrawling = true;
            
            // 临时容器，防闪烁
            let tempFleet = [];
            let tempStats = { success: 0, rented: 0, failed: 0 };
            
            document.body.setAttribute('data-tm-crawling', 'true');
            this.seenMessages = new Set();
            document.querySelectorAll(".ant-message-notice, .ant-notification-notice").forEach(m => this.seenMessages.add(m));
            
            const rows = Array.from(document.querySelectorAll("tr.ant-table-row"));
            if (rows.length === 0 && !isSilent) {
                U.showMessage("未在表格中找到车辆数据", "error");
                this.isCrawling = false;
                document.body.setAttribute('data-tm-crawling', 'false');
                return;
            }

            if (isSilent) {
                const ind = document.getElementById("tm-radar-sync-status");
                if (ind) ind.style.display = "inline-block";
            }

            try {
                for (let i = 0; i < rows.length; i++) {
                    if (!this.isCrawling && !isSilent) break; // 用户按了终止按钮
                    if (isSilent && !this.isAutoUpdating) break; // 用户关了自动刷新

                    const tr = rows[i];
                    const tds = tr.querySelectorAll("td");
                    if (tds.length < 5) continue;

                    let actionBtn = null;
                    for (let btn of tr.querySelectorAll("button.btn-link")) {
                        if (btn.innerText && btn.innerText.includes("查看定位")) {
                            actionBtn = btn; break;
                        }
                    }
                    if (!actionBtn) continue;

                    const carId = tds[0].innerText.trim();
                    const store = tds[2].innerText.trim();
                    const plate = tds[3].innerText.trim();
                    const model = tds[4].innerText.trim();

                    if (!isSilent) this.updateProgress(i + 1, rows.length, plate);
                    this.currentApiCoords = [];
                    
                    U.forceClick(actionBtn);

                    let isRented = false;
                    let waitTicks = 0;

                    while(waitTicks < 35) { 
                        const msgs = document.querySelectorAll(".ant-message-notice, .ant-notification-notice");
                        for (let msg of msgs) {
                            if (!this.seenMessages.has(msg)) {
                                const text = msg.textContent || "";
                                if (text.includes("租赁") || text.includes("占用") || text.includes("不允许")) {
                                    isRented = true; 
                                    this.seenMessages.add(msg); 
                                    break;
                                }
                            }
                        }
                        if (isRented) break;
                        if (this.currentApiCoords.length > 0) break;

                        await U.sleep(100);
                        waitTicks++;
                    }

                    this.closeDrawer();

                    if (isRented) {
                        tempStats.rented++;
                        tempFleet.push({ carId, store, plate, model, isRented: true });
                    } else if (this.currentApiCoords.length > 0) {
                        let carCoord = this.currentApiCoords[0]; 
                        let storeCoord = this.currentApiCoords.length > 1 ? this.currentApiCoords[1] : carCoord;
                        
                        tempStats.success++;
                        tempFleet.push({ 
                            carId, store, plate, model, 
                            lng: carCoord.lng, lat: carCoord.lat, 
                            storeLng: storeCoord.lng, storeLat: storeCoord.lat,
                            isRented: false 
                        });
                    } else {
                        tempStats.failed++;
                    }

                    let vanishTicks = 0;
                    while(document.querySelector(".ant-drawer-open") && vanishTicks < 15) {
                        await U.sleep(100);
                        vanishTicks++;
                    }
                    await U.sleep(150); 
                }

                document.body.setAttribute('data-tm-crawling', 'false');
                this.isCrawling = false;

                // 将临时数据转正
                this.fleetData = tempFleet;
                this.stats = tempStats;

                if (!isSilent) {
                    this.hideProgress();
                    this.renderRadarMap();
                } else {
                    const ind = document.getElementById("tm-radar-sync-status");
                    if (ind) ind.style.display = "none";
                    this.refreshRadarUI(); // 静默局部更新
                }

            } catch (e) {
                console.error("雷达引擎崩溃:", e);
                document.body.setAttribute('data-tm-crawling', 'false');
                this.hideProgress();
                this.isCrawling = false;
            }
        },

        closeDrawer: function() {
            const closeBtns = Array.from(document.querySelectorAll(".ant-drawer-close")).filter(btn => btn.offsetParent !== null);
            if (closeBtns.length > 0) {
                closeBtns[closeBtns.length - 1].click();
            } else {
                document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
            }
        },

        // 【新增】：不重置页面的静默热重载 UI 方法
        refreshRadarUI: function() {
            const esc = U.escapeHTML.bind(U);
            // 1. 更新顶部统计与徽章
            const titleEl = document.querySelector('.tm-radar-title');
            if (titleEl) {
                const uniqueStores = new Set();
                this.fleetData.forEach(car => { if (!car.isRented && car.store) uniqueStores.add(car.store); });
                titleEl.innerHTML = `
                    🌍 大地图
                    <span class="tm-badge tm-badge-blue" style="font-size:14px; margin-left:8px;">可用车辆: ${this.stats.success} 辆</span>
                    <span class="tm-badge" style="font-size:14px; margin-left:8px; background:#fef2f2; color:#dc2626;">涵盖门店: ${uniqueStores.size} 家</span>
                    <span class="tm-badge tm-badge-green" style="font-size:14px; margin-left:8px; background:#fef0f0; color:#ef4444;">在租营运: ${this.stats.rented} 辆</span>
                    ${this.stats.failed > 0 ? `<span class="tm-badge tm-badge-green" style="font-size:14px; margin-left:8px; background:#f5f5f5; color:#6b7280;">数据请求失败: ${this.stats.failed} 辆</span>` : ''}
                    <span id="tm-radar-sync-status" style="font-size:12px; color:#10b981; margin-left:12px; display:none; font-weight:bold; animation: tmPulse 1.5s infinite;">🔄 后台更新中...</span>
                `;
            }

            // 2. 更新表格内容，同时保留当前选中的高亮行！
            const tbody = document.getElementById('tm-radar-tbody');
            if (tbody) {
                const activeRow = tbody.querySelector('.tm-row-active');
                const activePlate = activeRow ? activeRow.getAttribute('data-plate') : null;

                let tbodyHtml = '';
                this.fleetData.forEach(car => {
                    const isActiveClass = car.plate === activePlate ? 'tm-row-active' : '';
                    if (car.isRented || !car.lng) {
                        tbodyHtml += `<tr class="is-rented ${isActiveClass}" data-plate="${esc(car.plate)}">
                            <td>${esc(car.plate)}</td><td>${esc(car.model)}</td><td>${esc(car.store)}</td><td><span class="tm-badge tm-badge-green" style="background:#fef0f0; color:#ef4444;">租赁</span></td>
                        </tr>`;
                    } else {
                        tbodyHtml += `<tr class="${isActiveClass}" data-lng="${esc(car.lng)}" data-lat="${esc(car.lat)}" data-plate="${esc(car.plate)}">
                            <td><strong>${esc(car.plate)}</strong></td><td>${esc(car.model)}</td><td>${esc(car.store)}</td><td><span class="tm-badge tm-badge-blue">闲置</span></td>
                        </tr>`;
                    }
                });
                tbody.innerHTML = tbodyHtml;
            }

            // 3. 通知 Hook.js 无感擦除并重绘地图散点
            window.postMessage({ type: "TM_UPDATE_MAP", fleetData: this.fleetData }, "*");
        },

        renderRadarMap: function() {
            const esc = U.escapeHTML.bind(U);
            let container = document.getElementById("tm-radar-container");
            if (!container) {
                container = document.createElement("div");
                container.id = "tm-radar-container";
                document.body.appendChild(container);
            }
            
            const uniqueStores = new Set();
            this.fleetData.forEach(car => { if (!car.isRented && car.store) uniqueStores.add(car.store); });

            let tbodyHtml = '';
            this.fleetData.forEach(car => {
                if (car.isRented || !car.lng) {
                    tbodyHtml += `<tr class="is-rented" data-plate="${esc(car.plate)}">
                        <td>${esc(car.plate)}</td><td>${esc(car.model)}</td><td>${esc(car.store)}</td><td><span class="tm-badge tm-badge-green" style="background:#fef0f0; color:#ef4444;">租赁中</span></td>
                    </tr>`;
                } else {
                    tbodyHtml += `<tr data-lng="${esc(car.lng)}" data-lat="${esc(car.lat)}" data-plate="${esc(car.plate)}">
                        <td><strong>${esc(car.plate)}</strong></td><td>${esc(car.model)}</td><td>${esc(car.store)}</td><td><span class="tm-badge tm-badge-blue">闲置中</span></td>
                    </tr>`;
                }
            });

            container.innerHTML = `
                <style>@keyframes tmPulse { 0% { opacity: 1; } 50% { opacity: 0.4; } 100% { opacity: 1; } }</style>
                <div class="tm-radar-topbar">
                    <div class="tm-radar-title">
                        🌍 大地图
                        <span class="tm-badge tm-badge-blue" style="font-size:14px; margin-left:8px;">可用车辆: ${this.stats.success} 辆</span>
                        <span class="tm-badge" style="font-size:14px; margin-left:8px; background:#fef2f2; color:#dc2626;">涵盖门店: ${uniqueStores.size} 家</span>
                        <span class="tm-badge tm-badge-green" style="font-size:14px; margin-left:8px; background:#fef0f0; color:#ef4444;">在租营运: ${this.stats.rented} 辆</span>
                        ${this.stats.failed > 0 ? `<span class="tm-badge tm-badge-green" style="font-size:14px; margin-left:8px; background:#f5f5f5; color:#6b7280;">数据请求失败: ${this.stats.failed} 辆</span>` : ''}
                        <span id="tm-radar-sync-status" style="font-size:12px; color:#10b981; margin-left:12px; display:none; font-weight:bold; animation: tmPulse 1.5s infinite;">🔄 后台更新中...</span>
                    </div>
                    <div style="display:flex; align-items:center; gap: 20px;">
                        <label style="display:flex; align-items:center; gap:6px; cursor:pointer; font-size:14px; color:#374151; font-weight:bold;">
                            <input type="checkbox" id="tm-radar-auto-toggle" style="width:16px; height:16px; cursor:pointer;" ${this.isAutoUpdating ? 'checked' : ''}>
                            后台自动巡航 (实验性功能)
                        </label>
                        <button type="button" id="tm-radar-close-btn" class="tm-btn tm-btn-danger">退出视图</button>
                    </div>
                </div>
                
                <div style="display: flex; flex-direction: row; height: calc(100vh - 60px);">
                    <div class="tm-radar-table-wrap" style="flex: 3.5; border-top: none; border-right: 2px solid #e5e7eb; overflow-y: auto;">
                        <table class="tm-radar-table">
                            <thead>
                                <tr><th>车牌号</th><th>车型概览</th><th>所属门店</th><th>实时状态</th></tr>
                            </thead>
                            <tbody id="tm-radar-tbody">
                                ${tbodyHtml}
                            </tbody>
                        </table>
                    </div>
                    <div style="flex: 6.5; position: relative;">
                        <div id="tm-radar-map" style="position: absolute; width: 100%; height: 100%; top: 0; left: 0;"></div>
                    </div>
                </div>
            `;
            
            document.getElementById("tm-radar-close-btn").onclick = (e) => { 
                e.preventDefault(); e.stopPropagation();
                this.closeRadar(); 
            };

            // 监听自动巡航 Checkbox
            document.getElementById("tm-radar-auto-toggle").onchange = (e) => {
                if (e.target.checked) {
                    this.isAutoUpdating = true;
                    this.autoUpdateLoop();
                } else {
                    this.isAutoUpdating = false;
                }
            };

            document.getElementById('tm-radar-tbody').addEventListener('click', (e) => {
                const tr = e.target.closest('tr');
                if (tr && tr.dataset.lng && tr.dataset.lat) {
                    document.querySelectorAll('#tm-radar-tbody tr').forEach(r => r.classList.remove('tm-row-active'));
                    tr.classList.add('tm-row-active');
                    window.postMessage({
                        type: "TM_FOCUS_CAR",
                        lng: parseFloat(tr.dataset.lng),
                        lat: parseFloat(tr.dataset.lat)
                    }, "*");
                }
            });
            
            container.style.display = "flex";
            void container.offsetWidth; 

            if (this.stats.success === 0 && this.stats.rented > 0) {
                U.showMessage(`扫描结束：所有目标均在租营运中`, "success");
            } else if (this.stats.success > 0) {
                U.showMessage(`初始化完毕`, "success");
            }

            setTimeout(() => {
                window.postMessage({
                    type: "TM_RENDER_MAP",
                    fleetData: this.fleetData
                }, "*");
            }, 300);
            
            this.isCrawling = false;
        },

        closeRadar: function() {
            this.isAutoUpdating = false; // 关闭时必须断开后台巡航！
            const container = document.getElementById("tm-radar-container");
            if (container) container.style.display = "none";
            const mapDiv = document.getElementById("tm-radar-map");
            if (mapDiv) mapDiv.innerHTML = ""; 
            this.fleetData = [];
        }
    };
})();
