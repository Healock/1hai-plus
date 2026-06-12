(function () {
    'use strict';
    window.HaiPlus = window.HaiPlus || {};
    const U = window.HaiPlus.Utils;

    window.HaiPlus.Tesla = {
        foundPlates: [],
        details: [],
        isScanning: false,

        init: function() {
            const url = new URL(location.href);
            if (url.searchParams.get('tesla_auto') === '1') {
                setTimeout(() => this.startPhase1(), 1000);
            } else if (url.searchParams.get('tesla_auto') === '2') {
                setTimeout(() => this.startPhase2(), 1000);
            } else if (url.searchParams.get('tesla_dash') === '1') {
                setTimeout(() => this.openDashboard(), 1000);
            }
        },

        // ================= 【底层 DOM 智能交互器】 =================
        
        setReactInputValue: function(input, value) {
            const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
            nativeInputValueSetter.call(input, value);
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
        },

        findInputByLabel: function(labelText) {
            const labels = Array.from(document.querySelectorAll('label'));
            const label = labels.find(l => l.innerText && l.innerText.trim() === labelText);
            if (label) {
                const forId = label.getAttribute('for');
                if (forId) return document.getElementById(forId);
                const input = label.closest('.ant-row')?.querySelector('input');
                if (input) return input;
            }
            const inputs = Array.from(document.querySelectorAll('input'));
            return inputs.find(i => i.placeholder && i.placeholder.includes(labelText));
        },

        findButtonByText: async function(text) {
            let wait = 0;
            while(wait < 50) {
                const btns = Array.from(document.querySelectorAll('button'));
                const btn = btns.find(b => b.innerText && b.innerText.includes(text) && b.classList.contains('ant-btn-primary'));
                if (btn) return btn;
                await U.sleep(100);
                wait++;
            }
            return null;
        },

        selectDropdownByLabel: async function(labelText, targetValue) {
            const labels = Array.from(document.querySelectorAll('label'));
            const label = labels.find(l => l.innerText && l.innerText.trim() === labelText);
            if (!label) return;

            const formItem = label.closest('.ant-form-item-row, .ant-row');
            if (!formItem) return;

            const select = formItem.querySelector('.ant-select');
            if (!select) return;

            const currentItem = select.querySelector('.ant-select-selection-item');
            const currentText = currentItem ? (currentItem.getAttribute('title') || currentItem.innerText.trim()) : '空';

            if (currentText === targetValue) return; 

            const selector = select.querySelector('.ant-select-selector');
            if (selector) {
                selector.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
                selector.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
                selector.click();
                
                await U.sleep(500); 

                const options = Array.from(document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option'));
                const targetOpt = options.find(opt => opt.innerText.trim() === targetValue || opt.getAttribute('title') === targetValue);

                if (targetOpt) {
                    targetOpt.click();
                    await U.sleep(500);
                } else {
                    document.body.click();
                    await U.sleep(200);
                }
            }
        },

        waitForTableReady: async function() {
            await U.sleep(300); 
            let wait = 0;
            while(wait < 150) { 
                const isSpinning = document.querySelector('.ant-spin-spinning') !== null;
                const hasRows = document.querySelectorAll('.ant-table-tbody tr.ant-table-row').length > 0;
                const hasEmpty = document.querySelector('.ant-empty-normal') !== null;

                if (!isSpinning && (hasRows || hasEmpty)) {
                    await U.sleep(300); 
                    return true;
                }
                await U.sleep(100);
                wait++;
            }
            return false;
        },

        // ================= 【阶段一：车辆定位全网爬取】 =================
        startFullScan: function() {
            if (!location.href.toLowerCase().includes('carpostion')) {
                U.showMessage("正在为您跳转至车辆定位页面...", "loading");
                setTimeout(() => {
                    location.href = '/CarQuery/CarPostion?tesla_auto=1';
                }, 1000);
            } else {
                this.startPhase1();
            }
        },

        startPhase1: async function() {
            this.isScanning = true;
            this.foundPlates = [];
            
            let waitForm = 0;
            while(!document.querySelector('form.ant-advanced-search-form') && waitForm < 50) {
                await U.sleep(100);
                waitForm++;
            }

            U.toggleMask(true, "系统准备中：正在配置全局筛选项...");

            await this.selectDropdownByLabel('城市', '全部');
            await this.selectDropdownByLabel('门店', '全部');
            await this.selectDropdownByLabel('是否定位', '全部');

            const searchBtn = await this.findButtonByText('查询');
            if (!searchBtn) {
                U.showMessage("未找到查询按钮，请确保当前处于车辆定位页面", "error");
                U.toggleMask(false);
                return;
            }

            U.toggleMask(true, "正在发起全网数据查询...");
            U.forceClick(searchBtn);
            
            await this.waitForTableReady();

            // 【新增：自动切换至 200 条/页加速扫描】
            const sizeChanger = document.querySelector('.ant-pagination-options-size-changer .ant-select-selector');
            if (sizeChanger) {
                const currentSize = sizeChanger.innerText || "";
                if (!currentSize.includes('200')) {
                    U.toggleMask(true, "正在加速引擎：切换至 200 条/页...");
                    U.forceClick(sizeChanger);
                    await U.sleep(500);
                    
                    const options = Array.from(document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option'));
                    const opt200 = options.find(opt => opt.innerText.includes('200'));
                    if (opt200) {
                        opt200.click();
                        await this.waitForTableReady(); // 切换条数后必定会重新加载表格，再次死等
                    } else {
                        document.body.click();
                        await U.sleep(200);
                    }
                }
            }

            let hasNext = true;
            let page = 1;

            while (hasNext && this.isScanning) {
                U.toggleMask(true, `正在检索第 ${page} 页数据...\n已匹配特斯拉车辆: ${this.foundPlates.length} 辆`);
                
                const rows = document.querySelectorAll('.ant-table-tbody tr.ant-table-row');
                if (rows.length === 0) break;

                rows.forEach(tr => {
                    const tds = tr.querySelectorAll('td');
                    if (tds.length > 5) {
                        const plate = tds[3].innerText.trim();
                        const model = tds[4].innerText.trim();
                        if (model.includes('特斯拉') || model.toLowerCase().includes('model')) {
                            if (!this.foundPlates.includes(plate)) {
                                this.foundPlates.push(plate);
                            }
                        }
                    }
                });

                const nextBtn = document.querySelector('.ant-pagination-next');
                if (nextBtn && nextBtn.getAttribute('aria-disabled') !== 'true') {
                    const oldFirstRowKey = rows[0].getAttribute('data-row-key');
                    U.forceClick(nextBtn.querySelector('button') || nextBtn);
                    
                    let wait = 0;
                    while(wait < 50) {
                        await U.sleep(100);
                        const newKey = document.querySelector('.ant-table-tbody tr.ant-table-row')?.getAttribute('data-row-key');
                        if (newKey && newKey !== oldFirstRowKey) break;
                        wait++;
                    }
                    await this.waitForTableReady();
                    page++;
                } else {
                    hasNext = false; 
                }
            }

            if (!this.isScanning) return;

            U.toggleMask(true, `扫描完毕！共匹配到 ${this.foundPlates.length} 辆。\n正在跳转至车辆管理中心获取控制权限...`);
            chrome.storage.local.set({ tesla_plates: this.foundPlates }, () => {
                setTimeout(() => {
                    location.href = '/CarQuery/Index?tesla_auto=2';
                }, 1500);
            });
        },

        // ================= 【阶段二：车辆管理权限提取】 =================
        startPhase2: async function() {
            this.isScanning = true;
            this.details = [];
            
            U.toggleMask(true, "正在建立车辆状态连接...");
            
            chrome.storage.local.get(['tesla_plates'], async (res) => {
                this.foundPlates = res.tesla_plates || [];
                if (this.foundPlates.length === 0) {
                    U.toggleMask(false);
                    U.showMessage("未获取到有效的车辆数据缓存", "error");
                    return;
                }

                for (let i = 0; i < this.foundPlates.length; i++) {
                    if (!this.isScanning) break;
                    const plate = this.foundPlates[i];
                    U.toggleMask(true, `获取车辆权限 (${i+1}/${this.foundPlates.length}) : ${plate}`);

                    const searchInput = this.findInputByLabel('车牌号');
                    if (!searchInput) continue;

                    this.setReactInputValue(searchInput, "");
                    await U.sleep(100);
                    this.setReactInputValue(searchInput, plate);
                    await U.sleep(200);
                    
                    const searchBtn = await this.findButtonByText('查询');
                    if (searchBtn) U.forceClick(searchBtn);

                    await this.waitForTableReady();

                    const tr = document.querySelector('.ant-table-tbody tr.ant-table-row');
                    if (tr && tr.innerText.includes(plate)) {
                        const tds = tr.querySelectorAll('td');
                        if (tds.length >= 8) {
                            const plateNode = tds[0].querySelector('.btn-link');
                            const plateText = plateNode ? plateNode.innerText.trim() : plate;
                            
                            const vin = tds[1].innerText.trim();
                            const model = tds[2].innerText.trim();
                            const store = tds[3].innerText.replace(/\n/g, ' ').trim();
                            const status = tds[6].innerText.trim();
                            
                            const btns = [];
                            const lastTd = tds[tds.length - 1];
                            lastTd.querySelectorAll('button').forEach(b => {
                                btns.push(b.innerText.trim());
                            });

                            this.details.push({ plate: plateText, vin, model, store, status, btns });
                        }
                    }
                }

                U.toggleMask(false);
                chrome.storage.local.set({ tesla_details: this.details }, () => {
                    window.history.replaceState({}, document.title, "/CarQuery/Index");
                    this.renderDashboard();
                });
            });
        },

        // ================= 【阶段三：总控大屏渲染与指令下发】 =================
        openDashboard: function() {
            chrome.storage.local.get(['tesla_details'], (res) => {
                if (res.tesla_details && res.tesla_details.length > 0) {
                    this.details = res.tesla_details;
                    if (!location.href.toLowerCase().includes('/carquery/index')) {
                        U.toggleMask(true, "正在前往车辆管理工作台...");
                        setTimeout(() => { location.href = '/CarQuery/Index?tesla_dash=1'; }, 500);
                    } else {
                        this.renderDashboard();
                    }
                } else {
                    U.showMessage("暂无缓存数据，请先执行扫描任务", "error");
                }
            });
        },

        // 【重构版：卡片式网格渲染引擎】
        renderDashboard: function() {
            const esc = U.escapeHTML.bind(U);
            let dash = document.getElementById("tm-tesla-dashboard");
            if (dash) dash.remove();

            let cardsHtml = '';
            this.details.forEach(car => {
                // 生成操作按钮群
                let btnHtml = '';
                car.btns.forEach(b => {
                    let colorClass = 'tm-btn-default';
                    if (b.includes('开锁') || b.includes('启动')) colorClass = 'tm-btn-primary';
                    if (b.includes('关锁')) colorClass = 'tm-btn-danger';
                    btnHtml += `<button class="tm-btn ${colorClass} tm-action-trigger" data-plate="${esc(car.plate)}" data-action="${esc(b)}" style="padding:6px 12px; font-size:12px;">${esc(b)}</button>`;
                });

                // 状态徽章判定
                const badgeClass = car.status.includes('营运') ? 'tm-badge-blue' : 'tm-badge-green';

                // 独立数据卡片 HTML (样式已剥离至 style.css)
                cardsHtml += `
                    <div class="tm-tesla-card">
                        <div class="tm-tesla-card-header">
                            <span style="font-size: 18px; font-weight: bold; color: #2563eb;">${esc(car.plate)}</span>
                            <span class="tm-badge ${badgeClass}">${esc(car.status)}</span>
                        </div>
                        <div class="tm-tesla-card-body">
                            <div class="tm-tesla-info-row">
                                <span class="tm-tesla-info-label">车架号 (VIN)</span>
                                <span class="tm-tesla-info-value" style="font-family: monospace;">${esc(car.vin)}</span>
                            </div>
                            <div class="tm-tesla-info-row">
                                <span class="tm-tesla-info-label">归属门店</span>
                                <span class="tm-tesla-info-value">${esc(car.store)}</span>
                            </div>
                            <div class="tm-tesla-info-row">
                                <span class="tm-tesla-info-label">车型概览</span>
                                <span class="tm-tesla-info-value">${esc(car.model.split('/')[0])}</span>
                            </div>
                        </div>
                        <div class="tm-tesla-card-footer">
                            ${btnHtml}
                        </div>
                    </div>
                `;
            });

            // 挂载主控大屏
            dash = document.createElement("div");
            dash.id = "tm-tesla-dashboard";
            dash.className = "tm-tesla-overlay";
            dash.innerHTML = `
                <div class="tm-tesla-topbar">
                    <div class="tm-tesla-title">
                        🚗 特斯拉车辆调度控制台
                        <span class="tm-badge tm-badge-blue" style="font-size:14px; margin-left:12px;">当前纳入管理: ${this.details.length} 辆</span>
                    </div>
                    <button type="button" id="tm-tesla-close" class="tm-btn tm-btn-default">关闭面板</button>
                </div>
                <div class="tm-tesla-content">
                    <div class="tm-tesla-grid">
                        ${cardsHtml}
                    </div>
                </div>
            `;
            document.body.appendChild(dash);

            // 绑定关闭事件
            document.getElementById('tm-tesla-close').onclick = () => dash.style.display = 'none';

            // 绑定卡片上的指令按钮事件
            dash.querySelectorAll('.tm-action-trigger').forEach(btn => {
                btn.onclick = (e) => {
                    const plate = e.target.getAttribute('data-plate');
                    const action = e.target.getAttribute('data-action');
                    this.executeAction(plate, action);
                };
            });
        },

        executeAction: async function(plate, actionText) {
            const dash = document.getElementById("tm-tesla-dashboard");
            if (dash) dash.style.display = 'none';

            U.toggleMask(true, `正在向 [${plate}] 下发操作指令...`);

            const searchInput = this.findInputByLabel('车牌号');
            if (searchInput) {
                this.setReactInputValue(searchInput, "");
                await U.sleep(100);
                this.setReactInputValue(searchInput, plate);
                await U.sleep(200);
            }
            
            const searchBtn = await this.findButtonByText('查询');
            if (searchBtn) U.forceClick(searchBtn);
            
            await this.waitForTableReady();
            
            U.toggleMask(false);
            const tr = document.querySelector('.ant-table-tbody tr.ant-table-row');
            if (tr && tr.innerText.includes(plate)) {
                const tds = tr.querySelectorAll('td');
                const lastTd = tds[tds.length - 1];
                const btns = Array.from(lastTd.querySelectorAll('button'));
                const targetBtn = btns.find(b => b.innerText.trim() === actionText);
                
                if (targetBtn) {
                    U.forceClick(targetBtn);
                    this.showReturnButton();
                } else {
                    U.showMessage(`当前车辆不支持 [${actionText}] 操作`, "error");
                    if (dash) dash.style.display = 'flex';
                }
            } else {
                U.showMessage("查询不到该车辆，可能状态已变更", "error");
                if (dash) dash.style.display = 'flex';
            }
        },

        showReturnButton: function() {
            if (document.getElementById('tm-tesla-return')) return;
            const btn = document.createElement('button');
            btn.id = 'tm-tesla-return';
            // 样式完全交由 CSS 里的 tm-tesla-return-btn 接管
            btn.className = 'tm-btn tm-btn-primary tm-tesla-return-btn';
            btn.innerHTML = "🔙 操作完毕，返回控制台";
            btn.onclick = () => {
                btn.remove();
                const dash = document.getElementById("tm-tesla-dashboard");
                // overlay 在 CSS 里是 flex，所以设回 flex
                if (dash) dash.style.display = 'flex';
            };
            document.body.appendChild(btn);
        }
    };
})();
