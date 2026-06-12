window.HaiPlus = window.HaiPlus || {};
const U = window.HaiPlus.Utils;

window.HaiPlus.NewOrder = {
    config: { enabled: true },
    isSyncing: false,
    allRows: [], parsedCards: [], pageMap: {},
    filters: { takeLocs: [], retLocs: [], takeRep: "", retRep: "" },
    checkFormTimer: null,
    dropdownCloseHandler: null,

    init: function() {
        chrome.storage.local.get(['noEnabled'], (res) => {
            if (res.noEnabled !== undefined) this.config.enabled = res.noEnabled;
        });
        
        this.initUI();

        this.queryListener = (e) => {
            const btn = e.target.closest('button.search-btn');
            if (btn && location.href.toLowerCase().includes("neworder") && this.config.enabled) {
                if (this.isSyncing) return;
                this.showRealView(); 
                this.filters = { takeLocs: [], retLocs: [], takeRep: "", retRep: "" };
                this.renderTags("tm_filter_take_loc", []);
                this.renderTags("tm_filter_ret_loc", []);
                const tr = document.getElementById("tm_filter_take_rep"); if(tr) tr.value = "";
                const rr = document.getElementById("tm_filter_ret_rep"); if(rr) rr.value = "";
                this.startSync();
            }
        };
        document.addEventListener('click', this.queryListener, true);
    },

    destroy: function() {
        document.removeEventListener('click', this.queryListener, true);
        const grid = document.getElementById("tm-waterfall-container");
        if (grid) grid.remove();
        const filtersUi = document.getElementById("tm-custom-filters");
        if (filtersUi) filtersUi.remove();
        window._tmPopoverInterval && clearInterval(window._tmPopoverInterval);
        if (this.checkFormTimer) clearInterval(this.checkFormTimer);
        this.checkFormTimer = null;
        if (this.dropdownCloseHandler) document.removeEventListener("click", this.dropdownCloseHandler);
        this.dropdownCloseHandler = null;
        this.showRealView();
    },

    hideNativeForStream: function() {
        const tableContainer = document.querySelector(".ant-table-wrapper") || document.querySelector(".ant-table-container");
        if (tableContainer) {
            tableContainer.style.position = "absolute";
            tableContainer.style.zIndex = "-10"; 
            tableContainer.style.opacity = "0.01"; 
            tableContainer.style.pointerEvents = "none";
        }
        document.querySelectorAll("ul.ant-pagination").forEach(pg => {
            pg.style.position = "absolute";
            pg.style.zIndex = "-10";
            pg.style.opacity = "0.01";
        });
        const grid = document.getElementById("tm-waterfall-container");
        if (grid) {
            grid.style.display = "grid";
            grid.style.position = "relative";
            grid.style.zIndex = "100";
            grid.style.background = "#f1f5f9"; 
        }
    },

    showRealView: function() {
        const tableContainer = document.querySelector(".ant-table-wrapper") || document.querySelector(".ant-table-container");
        if (tableContainer) {
            tableContainer.style.position = "";
            tableContainer.style.zIndex = "";
            tableContainer.style.opacity = "";
            tableContainer.style.pointerEvents = "";
        }
        document.querySelectorAll("ul.ant-pagination").forEach(pg => {
            pg.style.position = "";
            pg.style.zIndex = "";
            pg.style.opacity = "";
        });
        const grid = document.getElementById("tm-waterfall-container");
        if (grid) grid.style.display = "none";
    },

    showWaterfallView: function() {
        this.hideNativeForStream();
    },

    parseRow: function(tr) {
        const tds = tr.querySelectorAll("td");
        if (tds.length < 8) return null;
        const data = { key: tr.getAttribute('data-row-key'), nodes: {}, orderId: "", status: "", plate: "", distance: "", carModel: "", customer: "", phone: "", channelPhone: "", idType: "", member: "", takeTime: "", actualTakeTime: "", takeLoc: "", retTime: "", actualRetTime: "", retLoc: "", takeRep: "", retRep: "" };
        
        const td1 = tds[1].querySelectorAll(":scope > div > div");
        if (td1.length>0) { 
            data.orderId = td1[0].innerText.replace('copy', '').trim(); 
            data.nodes['orderId'] = td1[0].querySelector("span[style*='underline'], .btn-link, a") || td1[0].firstElementChild || td1[0]; 
        }
        if (td1.length>1) data.status = td1[1].innerText.trim();

        const td2 = tds[2].querySelectorAll(":scope > div > div");
        if (td2.length>0) { 
            const plateNode = td2[0].querySelector("span[style*='underline']");
            if (plateNode) {
                data.plate = plateNode.innerText.replace('copy', '').trim();
                data.nodes['plate'] = plateNode;
            } else {
                data.plate = td2[0].innerText.replace('copy', '').replace('找车','').trim();
            }
            data.nodes['plateCopy'] = td2[0].querySelector(".anticon-copy");
            const findCarNode = td2[0].querySelector("span.btn-link");
            if (findCarNode && findCarNode.innerText.includes("找车")) data.nodes['findCar'] = findCarNode;
        }
        
        data.distance = "";
        data.carModel = "未知车型";
        for (let i = 1; i < td2.length; i++) {
            let text = td2[i].innerText || "";
            if (text.includes("距离门店")) {
                data.distance = text.replace('copy', '').trim();
            } else if (!text.includes("距离门店") && !text.includes("库存分析") && text.includes("/")) {
                data.carModel = text.replace('copy', '').trim();
            }
        }
        Array.from(tds[2].querySelectorAll("span[style*='underline']")).forEach(span => { if (span.innerText.includes("库存分析")) data.nodes['stock'] = span; });

        const td3 = tds[3].querySelectorAll(":scope > div > div");
        if (td3.length>0) data.customer = td3[0].innerText.replace('copy','').trim();
        if (td3.length>1) { 
            data.phone = td3[1].innerText.replace('copy','').trim(); 
        }
        
        Array.from(tds[3].querySelectorAll("span")).forEach(span => {
            if (span.innerText.includes("历史订单")) data.nodes['history'] = span;
            if (span.innerText.includes("身份证")||span.innerText.includes("护照")||span.innerText.includes("通行证")) data.idType = span.innerText.trim();
            if (span.innerText.includes("会员")) data.member = span.innerText.trim();
        });

        const findVal = (td, label) => { const spans = Array.from(td.querySelectorAll("span")); const idx = spans.findIndex(s => s.innerText.trim().includes(label)); return (idx !== -1 && spans[idx+1]) ? spans[idx+1].innerText.trim() : ""; };
        data.takeTime = findVal(tds[4], "预约："); data.actualTakeTime = findVal(tds[4], "实际："); data.takeLoc = findVal(tds[4], "取车：");
        data.retTime = findVal(tds[5], "预约："); data.actualRetTime = findVal(tds[5], "实际："); data.retLoc = findVal(tds[5], "还车：");
        data.takeRep = findVal(tds[6], "取车："); data.retRep = findVal(tds[6], "还车：");

        Array.from(tds[7].querySelectorAll("span")).forEach(span => {
            if (span.innerText.includes("证件")) data.nodes['cert'] = span;
            if (span.innerText.includes("分配车牌")) data.nodes['assign'] = span;
            if (span.innerText.includes("支付记录")) data.nodes['pay'] = span;
        });
        return data;
    },

    // ================= 【空间跃迁魔法：鼠标追踪器】 =================
    summonNativePopover: async function(data, mouseX, mouseY, actionEl) {
        const originalHtml = actionEl.innerHTML;
        actionEl.innerHTML = `<span style="display:inline-block; animation:tm-spin 1s linear infinite; margin-right:4px;">↻</span>拉取中...`;

        // 1. 如果该数据不在当前页，静默切页
        const targetPage = this.pageMap[data.key];
        const curPageEl = document.querySelector('.ant-pagination-item-active');
        let curPage = curPageEl ? parseInt(curPageEl.getAttribute('title') || curPageEl.innerText) : 1;

        if (targetPage && targetPage !== curPage) {
            const pageBtn = document.querySelector(`.ant-pagination-item-${targetPage}`);
            if (pageBtn) {
                U.forceClick(pageBtn);
                let w = 0;
                while(w < 30) {
                    await U.sleep(100);
                    if (document.querySelector(`.ant-table-tbody tr[data-row-key="${data.key}"]`)) break;
                    w++;
                }
                await U.sleep(150); 
            }
        }

        // 2. 定位原生节点
        const realTr = document.querySelector(`.ant-table-container:not(.tm-ghost-table) tr.ant-table-row[data-row-key="${data.key}"]`);
        if (!realTr) {
            U.showMessage("未能定位到数据源", "error");
            actionEl.innerHTML = originalHtml;
            return;
        }

        const td3 = realTr.querySelectorAll("td")[3];
        let nativePhoneNode = null;
        if (td3) {
            const spans = Array.from(td3.querySelectorAll("span"));
            nativePhoneNode = spans.find(s => s.innerText.includes('*') && (s.getAttribute('style') || '').includes('underline'));
        }

        if (!nativePhoneNode) {
            U.showMessage("调用节点缺失", "error");
            actionEl.innerHTML = originalHtml;
            return;
        }

        // 3. 召唤气泡
        document.body.click(); // 清除可能残留的旧气泡
        await U.sleep(20);
        U.forceClick(nativePhoneNode);
        
        // 恢复按钮自身 UI
        actionEl.innerHTML = originalHtml;

        // 4. 空间挟持术：死盯弹窗，并将其钉死在鼠标位置
        window._tmPopoverInterval && clearInterval(window._tmPopoverInterval);
        let waitTicks = 0;
        
        window._tmPopoverInterval = setInterval(() => {
            const popovers = Array.from(document.querySelectorAll('.ant-popover:not(.ant-popover-hidden)'));
            const active = popovers[popovers.length - 1];
            
            if (active) {
                // 彻底接管 Ant Design 的定位，赋予固定坐标和最高层级
                active.style.setProperty('position', 'fixed', 'important');
                active.style.setProperty('left', `${mouseX}px`, 'important');
                active.style.setProperty('top', `${mouseY + 12}px`, 'important');
                active.style.setProperty('z-index', '2147483647', 'important');
                active.style.setProperty('pointer-events', 'auto', 'important');
                
                // 隐藏原生的那个指向不明的小箭头，让它变成纯粹的悬浮面板
                const arrow = active.querySelector('.ant-popover-arrow');
                if (arrow) arrow.style.setProperty('display', 'none', 'important');
            }
            
            waitTicks++;
            // 维持挟持 2 秒，防止 React 底层重绘把它拽回去
            if (waitTicks > 40) clearInterval(window._tmPopoverInterval);
        }, 50);
    },

    fallbackCopy: function(t) {
        const input = document.createElement('input'); 
        input.value = t; document.body.appendChild(input);
        input.select(); document.execCommand('copy'); document.body.removeChild(input);
        U.showMessage(`已复制: ${t}`, "success");
    },

    buildGrid: function() {
        let grid = document.getElementById("tm-waterfall-container");
        if (!grid) {
            grid = document.createElement("div"); 
            grid.id = "tm-waterfall-container"; 
            grid.className = "tm-waterfall-grid";
            const tableWrap = document.querySelector(".ant-table-wrapper") || document.querySelector(".ant-table-container");
            if (tableWrap) tableWrap.parentNode.insertBefore(grid, tableWrap.nextSibling);
        }
        grid.innerHTML = ""; 

        const filteredCards = this.parsedCards.filter(d => {
            if (this.filters.takeLocs.length > 0 && !this.filters.takeLocs.includes(d.takeLoc)) return false;
            if (this.filters.retLocs.length > 0 && !this.filters.retLocs.includes(d.retLoc)) return false;
            if (this.filters.takeRep && !d.takeRep.toLowerCase().includes(this.filters.takeRep)) return false;
            if (this.filters.retRep && !d.retRep.toLowerCase().includes(this.filters.retRep)) return false;
            return true;
        });

        filteredCards.forEach(data => {
            const esc = U.escapeHTML.bind(U);
            const card = document.createElement("div"); card.className = "tm-card";
            let statusBadge = data.status.includes("验证") || data.status.includes("完成") ? "tm-badge-green" : "tm-badge-blue";
            
            let mainModel = data.carModel; let subModel = "";
            if (data.carModel.includes('/')) {
                const parts = data.carModel.split('/');
                mainModel = parts[0]; subModel = parts.slice(1).join(' / ');
            }

            const distHtml = data.distance ? `<div class="tm-distance-badge"><svg viewBox="64 64 896 896" width="12" height="12" fill="currentColor"><path d="M512 85.3c-153.2 0-277.3 124.1-277.3 277.3 0 153.2 277.3 554.7 277.3 554.7s277.3-401.5 277.3-554.7C789.3 209.4 665.2 85.3 512 85.3zm0 384c-58.9 0-106.7-47.8-106.7-106.7S453.1 256 512 256s106.7 47.8 106.7 106.7S570.9 469.3 512 469.3z"></path></svg> ${esc(data.distance)}</div>` : '';

            // 如果有星号，采用召唤弹窗的 UI；否则直接允许复制
            let phoneBlockHtml = '';
            if (data.phone.includes('*')) {
                phoneBlockHtml = `
                    <div class="tm-text-blue-600 tm-text-sm" style="cursor:pointer; display:inline-flex; align-items:center;" data-action="summonPopover" title="点击呼出号码面板">
                        ${esc(data.phone)} <span style="opacity:0.6; font-size:12px; margin-left:6px; font-weight:normal;">[查看]</span>
                    </div>
                `;
            } else {
                phoneBlockHtml = `
                    <div class="tm-text-blue-600 tm-text-sm" style="cursor:pointer; display:inline-flex; align-items:center;" data-action="phoneCopy" data-val="${esc(data.phone)}" title="点击复制号码">
                        ${esc(data.phone)} <span style="opacity:0.4; font-size:12px; margin-left:4px;">⎘</span>
                    </div>
                `;
            }

            // 订单号：点数字进详情，点图标去复制
            card.innerHTML = `
                <div class="tm-card-header">
                    <div style="display:flex; align-items:center; gap:6px;">
                        <div class="tm-text-blue-600 tm-font-bold tm-text-sm" style="display:inline-flex; align-items:center;">
                            NO. <span style="cursor:pointer;" data-action="openDetail" title="查看订单详情">${esc(data.orderId)}</span>
                            <span style="cursor:pointer; opacity:0.4; font-size:14px; margin-left:6px;" data-action="orderId" title="复制单号">⎘</span>
                        </div>
                    </div>
                    <div class="tm-badge ${statusBadge}">${esc(data.status)}</div>
                </div>
                <div class="tm-card-body">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                        <div style="flex:1;">
                            <div class="tm-font-bold tm-text-gray-900 tm-text-base">${esc(data.customer)}</div>
                            
                            <div style="margin-top:2px; margin-bottom:2px;">
                                ${phoneBlockHtml}
                            </div>
                            
                            <div class="tm-text-gray-500 tm-text-xs" style="margin-top:2px;">${esc(data.member)} | ${esc(data.idType)}</div>
                        </div>
                        <div style="text-align:right; flex: 1.4;">
                            <div style="display:flex; align-items:center; justify-content:flex-end; gap:6px; flex-wrap:wrap;">
                                ${distHtml}
                                <div class="tm-font-bold tm-text-blue-600 tm-text-base" style="cursor:pointer; display:inline-flex; align-items:center;" data-action="plate" title="点击复制车牌">${esc(data.plate)} <span style="opacity:0.4; font-size:12px; margin-left:4px;">⎘</span></div>
                                ${data.nodes['findCar'] ? `<div class="tm-badge tm-badge-blue" style="cursor:pointer; font-size:10px; padding:2px 6px;" data-action="findCar">找车</div>` : ''}
                            </div>
                            <div class="tm-font-bold tm-text-gray-800 tm-text-sm" style="margin-top:4px; line-height:1.2; cursor:pointer; display:inline-flex; align-items:center;" data-action="carModel" title="点击复制完整车型">${esc(mainModel)} <span style="opacity:0.4; font-size:12px; margin-left:4px;">⎘</span></div>
                            <div class="tm-text-gray-500 tm-text-xs" style="margin-top:2px;">${esc(subModel)}</div>
                        </div>
                    </div>
                    <div style="background:#f3f4f6; border-radius:8px; padding:12px; margin-top:8px;">
                        <div style="display:flex; margin-bottom:8px;">
                            <div style="width:24px; font-weight:bold; color:#10b981;">取</div>
                            <div style="flex:1;">
                                <div style="display:flex; justify-content:space-between;">
                                    <div class="tm-text-gray-900 tm-text-sm tm-font-bold">${esc(data.takeLoc)}</div>
                                    ${data.takeRep ? `<div class="tm-text-xs tm-text-gray-500">员工: ${esc(data.takeRep)}</div>` : ''}
                                </div>
                                <div class="tm-text-gray-500 tm-text-xs">预: ${esc(data.takeTime)} <span style="color:#ef4444; margin-left:8px;">实: ${esc(data.actualTakeTime)}</span></div>
                            </div>
                        </div>
                        <div style="display:flex;">
                            <div style="width:24px; font-weight:bold; color:#ef4444;">还</div>
                            <div style="flex:1;">
                                <div style="display:flex; justify-content:space-between;">
                                    <div class="tm-text-gray-900 tm-text-sm tm-font-bold">${esc(data.retLoc)}</div>
                                    ${data.retRep ? `<div class="tm-text-xs tm-text-gray-500">员工: ${esc(data.retRep)}</div>` : ''}
                                </div>
                                <div class="tm-text-gray-500 tm-text-xs">预: ${esc(data.retTime)} <span style="color:#ef4444; margin-left:8px;">实: ${esc(data.actualRetTime)}</span></div>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="tm-card-footer">
                    ${data.nodes['history'] ? `<button class="tm-btn tm-btn-default" data-action="history">历史订单</button>` : ''}
                    ${data.nodes['stock'] ? `<button class="tm-btn tm-btn-primary" data-action="stock">库存分析</button>` : ''}
                    ${data.nodes['cert'] ? `<button class="tm-btn tm-btn-danger" data-action="cert">证件管理</button>` : ''}
                    ${data.nodes['assign'] ? `<button class="tm-btn tm-btn-primary" data-action="assign">分配车牌</button>` : ''}
                    ${data.nodes['pay'] ? `<button class="tm-btn tm-btn-default" data-action="pay">支付记录</button>` : ''}
                </div>
            `;

            card.addEventListener('click', (e) => {
                const actionEl = e.target.closest('[data-action]');
                
                if (actionEl) {
                    e.preventDefault(); e.stopPropagation(); 
                    const action = actionEl.getAttribute('data-action');
                    
                    if (action === 'summonPopover') {
                        // 传入鼠标坐标，发动空间跃迁
                        this.summonNativePopover(data, e.clientX, e.clientY, actionEl);
                        return;
                    }

                    if (['plate', 'phoneCopy', 'orderId', 'carModel'].includes(action)) {
                        let text = "";
                        if (action === 'plate') text = data.plate;
                        else if (action === 'phoneCopy') text = actionEl.getAttribute('data-val');
                        else if (action === 'orderId') text = data.orderId;
                        else if (action === 'carModel') text = data.carModel;
                        
                        if (navigator.clipboard && navigator.clipboard.writeText) {
                            navigator.clipboard.writeText(text)
                                .then(() => U.showMessage(`已复制: ${text}`, "success"))
                                .catch(() => this.fallbackCopy(text));
                        } else {
                            this.fallbackCopy(text);
                        }
                        return;
                    }

                    if (['history', 'stock', 'cert', 'assign', 'pay', 'findCar'].includes(action)) {
                        const targetNode = data.nodes[action];
                        if (targetNode) {
                            const originalTr = this.allRows.find(tr => tr.getAttribute('data-row-key') === data.key);
                            this.teleport(targetNode, originalTr, data.key);
                        } else {
                            U.showMessage("未找到操作入口", "error");
                        }
                        return;
                    }

                    if (action === 'openDetail') {
                        const targetNode = data.nodes['orderId'];
                        if (targetNode) {
                            const originalTr = this.allRows.find(tr => tr.getAttribute('data-row-key') === data.key);
                            this.teleport(targetNode, originalTr, data.key);
                        }
                        return;
                    }
                    return;
                }
                
                e.preventDefault();
                this.openActionModal(data.key);
            });
            grid.appendChild(card);
        });
    },

    // ================= 【核心：极简无痛的数据同步流】 =================
    startSync: async function() {
        this.isSyncing = true; this.allRows = []; this.parsedCards = []; this.pageMap = {}; let curPage = 1;
        
        try {
            U.showMessage("正在读取列表数据...", "loading");
            await U.sleep(150);
            
            let waitSpin = 0;
            while(document.querySelector('.ant-spin-spinning') && waitSpin < 200) {
                await U.sleep(100); waitSpin++;
            }
            await U.sleep(400); 

            const totEl = document.querySelector(".ant-pagination-total-text");
            const tot = totEl ? parseInt(totEl.innerText.replace(/\D/g, '')) : 0;
            
            if (tot === 0) { 
                this.isSyncing = false; 
                this.showRealView();
                return; 
            }

            this.hideNativeForStream(); 
            U.showMessage("正在生成瀑布流视图...", "loading");
            
            const sz = document.querySelector('.ant-pagination-options-size-changer .ant-select-selection-item');
            if (sz) {
                const curSz = parseInt(sz.innerText.replace(/\D/g, '')||'0');
                if (curSz < 40) {
                    const sel = document.querySelector('.ant-pagination-options-size-changer .ant-select-selector');
                    if (sel) { 
                        U.forceClick(sel); await U.sleep(600); 
                        const opt = Array.from(document.querySelectorAll('.ant-select-item-option')).find(o=>o.innerText.includes('40')||o.innerText.includes('50')); 
                        if(opt) { 
                            opt.click(); 
                            await U.sleep(500);
                            let wSpin = 0;
                            while(document.querySelector('.ant-spin-spinning') && wSpin < 150) { await U.sleep(100); wSpin++; }
                            await U.sleep(400);
                        } else { document.body.click(); }
                    }
                }
            }

            const takeSet = new Set(), retSet = new Set();

            while (this.allRows.length < tot) {
                document.querySelectorAll(".ant-table-tbody:not(.tm-ghost-tbody) tr.ant-table-row").forEach(r => {
                    const k = r.getAttribute('data-row-key');
                    if (!this.pageMap[k]) {
                        this.pageMap[k] = curPage; const clone = r.cloneNode(true); this.allRows.push(clone);
                        const card = this.parseRow(clone); 
                        if (card) this.parsedCards.push(card);
                    }
                });

                // 去除了耗时的解密环节，读取完瞬间生成卡片！
                this.buildGrid(); 
                
                this.parsedCards.forEach(d => { if (d.takeLoc) takeSet.add(d.takeLoc); if (d.retLoc) retSet.add(d.retLoc); });
                this.updateDropdownUI("tm_filter_take_loc", takeSet);
                this.updateDropdownUI("tm_filter_ret_loc", retSet);

                if (this.allRows.length < tot) {
                    const nx = document.querySelector(".ant-pagination-next:not(.ant-pagination-disabled)");
                    if (nx && nx.getAttribute('aria-disabled') !== 'true') {
                        const oldK = document.querySelector(".ant-table-tbody tr.ant-table-row")?.getAttribute('data-row-key');
                        U.forceClick(nx.querySelector('button')||nx);
                        let t = 20; 
                        while(t>0) { 
                            const newK = document.querySelector(".ant-table-tbody tr.ant-table-row")?.getAttribute('data-row-key'); 
                            if(newK && newK!==oldK){ curPage++; break; } 
                            await U.sleep(500); 
                            t--; 
                        }
                    } else {
                        break;
                    }
                }
            }
            
            U.showMessage(`加载完毕，共渲染 ${this.allRows.length} 条记录`, "success");

        } catch(e) { console.error(e); U.showMessage("加载中断", "error"); } 
        finally { this.isSyncing = false; }
    },

    teleport: async function(targetNode, originalTr, key) {
        const page = this.pageMap[key];
        if (!page) return;
        U.toggleMask(true, "正在加载..."); 
        this.showRealView();

        await U.switchToPage(page);

        const realTr = document.querySelector(`.ant-table-container:not(.tm-ghost-table) tr[data-row-key="${key}"]`);
        if (!realTr) { U.toggleMask(false); U.showMessage("未找到数据","error"); this.hideNativeForStream(); return; }

        let path = []; let curr = targetNode;
        while (curr && curr !== originalTr) { path.push(Array.from(curr.parentNode.children).indexOf(curr)); curr = curr.parentNode; }
        path.reverse();

        let realElement = realTr;
        for (let idx of path) { if (realElement && realElement.children[idx]) realElement = realElement.children[idx]; else { realElement = null; break; } }

        if (realElement) { 
            U.forceClick(realElement); 
            await U.sleep(150); 
            this.hideNativeForStream(); 
        } 
        else this.hideNativeForStream();
        U.toggleMask(false);
    },

    openActionModal: async function(key) {
        const page = this.pageMap[key];
        if (!page) return;

        U.toggleMask(true, "正在加载菜单...");
        this.showRealView();

        await U.switchToPage(page);

        const realTr = document.querySelector(`.ant-table-container:not(.tm-ghost-table) tr[data-row-key="${key}"]`);
        if (!realTr) {
            U.toggleMask(false); U.showMessage("未找到原订单", "error"); this.hideNativeForStream(); return;
        }

        document.body.classList.add("tm-hide-drawer");
        U.forceClick(realTr);

        let drawerBox = null;
        let waitTicks = 0;
        while (waitTicks < 40) {
            const box = document.querySelector(".ant-drawer-content .btn-box");
            if (box) { drawerBox = box; break; }
            await U.sleep(100);
            waitTicks++;
        }

        if (!drawerBox) {
            U.toggleMask(false); U.showMessage("菜单读取失败", "error");
            document.body.classList.remove("tm-hide-drawer");
            const closeBtn = document.querySelector(".ant-drawer-close");
            if (closeBtn) U.forceClick(closeBtn);
            this.hideNativeForStream();
            return;
        }

        await U.sleep(200);

        let categories = [];
        Array.from(drawerBox.children).forEach((sec, sIdx) => {
            const titleNode = sec.querySelector("div");
            const title = titleNode ? titleNode.innerText.trim() : `操作组 ${sIdx+1}`;
            const btnNodes = sec.querySelectorAll(".btn");
            const btns = Array.from(btnNodes).map((b) => ({ text: b.innerText.trim(), node: b }));
            if (btns.length > 0) categories.push({ title, btns });
        });

        U.toggleMask(false);

        if (categories.length === 0) {
            U.showMessage("未获取到操作按钮", "error");
            document.body.classList.remove("tm-hide-drawer");
            const closeBtn = document.querySelector(".ant-drawer-close");
            if (closeBtn) U.forceClick(closeBtn);
            this.hideNativeForStream();
            return;
        }

        this.renderCustomActionModal(key, categories);
    },

    renderCustomActionModal: function(key, categories) {
        let modal = document.getElementById("tm-custom-action-modal");
        if (!modal) {
            modal = document.createElement("div");
            modal.id = "tm-custom-action-modal";
            modal.style.cssText = "position:fixed; top:0; left:0; width:100vw; height:100vh; background:rgba(0,0,0,0.6); z-index:2147483647; display:flex; justify-content:center; align-items:center; backdrop-filter:blur(6px); opacity:0; transition:opacity 0.2s;";
            document.body.appendChild(modal);
        }

        const data = this.parsedCards.find(d => d.key === key);
        const esc = U.escapeHTML.bind(U);

        let html = `
            <div style="background:#fff; width:760px; max-height:85vh; border-radius:16px; box-shadow:0 25px 50px -12px rgba(0,0,0,0.25); display:flex; flex-direction:column; transform:scale(0.95); transition:transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);">
                <div style="padding:20px 24px; border-bottom:1px solid #f0f0f0; display:flex; justify-content:space-between; align-items:center; background:#f8fafc; border-radius:16px 16px 0 0;">
                    <div>
                        <div style="font-size:18px; font-weight:bold; color:#1e293b; display:flex; align-items:center; gap:12px;">
                            <span>订单中枢 / NO. ${esc(data.orderId)}</span>
                            <span class="tm-badge ${data.status.includes('完成')||data.status.includes('验证')?'tm-badge-green':'tm-badge-blue'}">${esc(data.status)}</span>
                        </div>
                        <div style="font-size:13px; color:#64748b; margin-top:6px;">
                            <span style="color:#2563eb; font-weight:bold;">${esc(data.plate)}</span> <span style="margin:0 6px;">|</span>
                            ${esc(data.customer)} <span style="margin:0 6px;">|</span>
                            ${esc(data.carModel.split('/')[0])}
                        </div>
                    </div>
                    <button id="tm-action-modal-close" style="background:transparent; border:none; font-size:28px; cursor:pointer; color:#94a3b8; transition:color 0.2s;">&times;</button>
                </div>
                <div style="padding:24px; overflow-y:auto; flex:1; display:flex; flex-direction:column; gap:24px; background:#f1f5f9; border-radius:0 0 16px 16px;">
        `;

        categories.forEach((cat, cIdx) => {
            html += `
                <div style="background:#fff; padding:20px; border-radius:12px; box-shadow:0 1px 2px rgba(0,0,0,0.05);">
                    <div style="font-size:15px; font-weight:bold; color:#334155; margin-bottom:16px; border-left:4px solid #3b82f6; padding-left:10px;">${esc(cat.title)}</div>
                    <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(140px, 1fr)); gap:12px;">
            `;
            cat.btns.forEach((btn, bIdx) => {
                html += `<button class="tm-action-btn" data-cidx="${cIdx}" data-bidx="${bIdx}">${esc(btn.text)}</button>`;
            });
            html += `</div></div>`;
        });

        html += `</div></div>`;
        modal.innerHTML = html;
        modal.style.display = "flex";
        
        void modal.offsetWidth; 
        modal.style.opacity = "1";
        modal.children[0].style.transform = "scale(1)";

        const closeNativeDrawerAndReturn = () => {
            const nativeClose = document.querySelector(".ant-drawer-close");
            if (nativeClose) U.forceClick(nativeClose);
            document.body.classList.remove("tm-hide-drawer");
            this.hideNativeForStream();
        };

        const closeModal = () => {
            modal.style.opacity = "0";
            modal.children[0].style.transform = "scale(0.95)";
            setTimeout(() => {
                modal.style.display = "none";
                closeNativeDrawerAndReturn();
            }, 200);
        };
        document.getElementById("tm-action-modal-close").onclick = closeModal;
        modal.onclick = (e) => { if (e.target === modal) closeModal(); };

        modal.querySelectorAll(".tm-action-btn").forEach(b => {
            b.onclick = (e) => {
                const cIdx = e.target.getAttribute("data-cidx");
                const bIdx = e.target.getAttribute("data-bidx");
                const targetNode = categories[cIdx].btns[bIdx].node;
                
                modal.style.opacity = "0";
                modal.children[0].style.transform = "scale(0.95)";
                setTimeout(() => { modal.style.display = "none"; }, 200);

                U.forceClick(targetNode);
                
                setTimeout(() => {
                    const activeModal = Array.from(document.querySelectorAll(".ant-modal-wrap")).find(m => m.style.display !== 'none');
                    if (activeModal) {
                        const checkModal = setInterval(() => {
                            const stillActive = Array.from(document.querySelectorAll(".ant-modal-wrap")).find(m => m.style.display !== 'none');
                            if (!stillActive) {
                                clearInterval(checkModal);
                                closeNativeDrawerAndReturn();
                            }
                        }, 500);
                    } else {
                        closeNativeDrawerAndReturn();
                    }
                }, 800);
            };
        });
    },

    createSelectHTML: function(id, label) {
        const col = document.createElement("div"); col.className = "ant-col ant-col-6 css-14go1yz"; col.style = "padding-left: 12px; padding-right: 12px;";
        col.innerHTML = `
            <div class="ant-form-item css-14go1yz ant-form-item-horizontal">
                <div class="ant-row ant-form-item-row css-14go1yz">
                    <div class="ant-col ant-col-8 ant-form-item-label css-14go1yz"><label>${label}</label></div>
                    <div class="ant-col ant-col-16 ant-form-item-control css-14go1yz">
                        <div class="ant-select ant-select-sm ant-select-outlined ant-select-multiple css-14go1yz" id="parent-${id}">
                            <div class="ant-select-selector" style="cursor: pointer; min-height: 24px; padding-bottom: 2px;">
                                <div class="ant-select-selection-overflow" id="container-${id}"><div class="ant-select-selection-overflow-item ant-select-selection-overflow-item-suffix"><div class="ant-select-selection-search" style="width: 4px;"><input readonly="" class="ant-select-selection-search-input" style="opacity: 0;"></div></div></div>
                            </div>
                            <span class="ant-select-arrow"><span role="img" aria-label="down" class="anticon anticon-down"><svg viewBox="64 64 896 896" width="1em" height="1em" fill="currentColor"><path d="M884 256h-75c-5.1 0-9.9 2.5-12.9 6.6L512 654.2 227.9 262.6c-3-4.1-7.8-6.6-12.9-6.6h-75c-6.5 0-10.3 7.4-6.5 12.7l352.6 486.1c12.8 17.6 39 17.6 51.7 0l352.6-486.1c3.9-5.3.1-12.7-6.4-12.7z"></path></svg></span></span>
                        </div>
                        <div id="dropdown-${id}" class="ant-select-dropdown css-14go1yz ant-select-dropdown-placement-bottomLeft" style="display:none; position:absolute; z-index:1050; width:100%; top:100%; left:0;"></div>
                    </div>
                </div>
            </div>`;
        return col;
    },

    renderTags: function(id, arr) {
        const c = document.getElementById(`container-${id}`); if (!c) return;
        const suf = c.querySelector(".ant-select-selection-overflow-item-suffix"); c.innerHTML = "";
        if (arr.length === 0) c.innerHTML = `<div class="ant-select-selection-overflow-item"><span class="ant-select-selection-item"><span class="ant-select-selection-item-content">全部</span></span></div>`;
        arr.forEach(val => {
            const item = document.createElement("div"); item.className = "ant-select-selection-overflow-item";
            item.innerHTML = `<span class="ant-select-selection-item"><span class="ant-select-selection-item-content"></span><span class="ant-select-selection-item-remove"><span role="img" class="anticon anticon-close"><svg fill-rule="evenodd" viewBox="64 64 896 896" width="10px" height="10px" fill="currentColor"><path d="M799.86 166.31c.02 0 .04.02.08.06l57.69 57.7c.04.03.05.05.06.08a.12.12 0 010 .06c0 .03-.02.05-.06.09L569.93 512l287.7 287.7c.04.04.05.06.06.09a.12.12 0 010 .07c0 .02-.02.04-.06.08l-57.7 57.69c-.03.04-.05.05-.07.06a.12.12 0 01-.07 0c-.03 0-.05-.02-.09-.06L512 569.93l-287.7 287.7c-.04-.04-.06.05-.09.06a.12.12 0 01-.07 0c-.02 0-.04-.02-.08-.06l-57.69-57.7c-.04-.03-.05-.05-.06-.07a.12.12 0 010-.07c0-.03.02-.05.06-.09L454.07 512l-287.7-287.7c-.04-.04-.05-.06-.06-.09a.12.12 0 010-.07c0-.02.02-.04.06-.08l57.7-57.69c.03-.04.05-.05.07-.06a.12.12 0 01.07 0c.03 0 .05.02.09.06L512 454.07l287.7-287.7c.04-.04.06-.05.09-.06a.12.12 0 01.07 0z"></path></svg></span></span></span>`;
            item.querySelector(".ant-select-selection-item-content").textContent = val;
            item.querySelector(".ant-select-selection-item-remove").onclick = (e) => {
                e.stopPropagation();
                if (id.includes("take")) this.filters.takeLocs = this.filters.takeLocs.filter(x=>x!==val); else this.filters.retLocs = this.filters.retLocs.filter(x=>x!==val);
                this.renderTags(id, id.includes("take") ? this.filters.takeLocs : this.filters.retLocs); this.updateDropdownUI(id); this.buildGrid();
            };
            c.appendChild(item);
        });
        c.appendChild(suf);
    },

    updateDropdownUI: function(id, optsSet = null) {
        const dp = document.getElementById(`dropdown-${id}`); if (!dp) return;
        if (optsSet) dp.dataset.options = JSON.stringify(Array.from(optsSet));
        const options = JSON.parse(dp.dataset.options || "[]");
        const cur = id.includes("take") ? this.filters.takeLocs : this.filters.retLocs;
        
        let htmlStr = `
            <div>
                <div class="rc-virtual-list-holder" style="max-height: 256px; overflow-y: auto; overflow-anchor: none;">
                    <div style="position: relative; overflow: hidden;">
                        <div class="rc-virtual-list-holder-inner" style="display: flex; flex-direction: column;">
        `;
        
        const createItem = (text, isSelected) => {
            const safeText = U.escapeHTML(text);
            const icon = isSelected ? `<span class="ant-select-item-option-state" aria-hidden="true" style="user-select: none;"><span role="img" aria-label="check" class="anticon anticon-check"><svg viewBox="64 64 896 896" focusable="false" data-icon="check" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M912 190h-69.9c-9.8 0-19.1 4.5-25.1 12.2L404.7 724.5 207 474a32 32 0 00-25.1-12.2H112c-6.7 0-10.4 7.7-6.3 12.9l273.9 347c12.8 16.2 37.4 16.2 50.3 0l488.4-618.9c4.1-5.1.4-12.8-6.3-12.8z"></path></svg></span></span>` : '';
            return `
                <div aria-selected="${isSelected}" class="ant-select-item ant-select-item-option ${isSelected ? 'ant-select-item-option-selected' : ''}" title="${safeText}" data-val="${safeText}">
                    <div class="ant-select-item-option-content">${safeText}</div>
                    ${icon}
                </div>
            `;
        };

        htmlStr += createItem("全部", cur.length === 0);
        options.sort().forEach(opt => htmlStr += createItem(opt, cur.includes(opt)));
        htmlStr += `</div></div></div></div>`;
        dp.innerHTML = htmlStr;

        dp.querySelectorAll('.ant-select-item-option').forEach(el => {
            el.onclick = (e) => {
                e.stopPropagation();
                const val = el.getAttribute('data-val');
                const arr = id.includes("take") ? this.filters.takeLocs : this.filters.retLocs;
                if (val === "全部") {
                    arr.length = 0; 
                } else {
                    if (arr.includes(val)) arr.splice(arr.indexOf(val), 1); else arr.push(val);
                }
                this.renderTags(id, arr); this.updateDropdownUI(id); this.buildGrid();
            };
        });
    },

    initUI: function() {
        if (this.checkFormTimer) clearInterval(this.checkFormTimer);
        this.checkFormTimer = setInterval(() => {
            if (document.querySelector("#tm-custom-filters")) {
                clearInterval(this.checkFormTimer);
                this.checkFormTimer = null;
                return;
            }
            
            const form = document.querySelector("form.ant-advanced-search-form");
            if (!form) return;
            clearInterval(this.checkFormTimer);
            this.checkFormTimer = null;

            const row = document.createElement("div"); 
            row.id = "tm-custom-filters"; 
            row.className = "ant-row css-14go1yz"; 
            row.style = "margin-left: -12px; margin-right: -12px; row-gap: 15px; margin-bottom: 12px;";
            
            row.appendChild(this.createSelectHTML("tm_filter_take_loc", "取车点"));
            row.appendChild(this.createSelectHTML("tm_filter_ret_loc", "还车点"));
            
            const makeInput = (id, label) => {
                const c = document.createElement("div"); c.className = "ant-col ant-col-6 css-14go1yz"; c.style = "padding-left: 12px; padding-right: 12px;";
                c.innerHTML = `<div class="ant-form-item css-14go1yz ant-form-item-horizontal"><div class="ant-row ant-form-item-row css-14go1yz"><div class="ant-col ant-col-8 ant-form-item-label css-14go1yz"><label>${label}</label></div><div class="ant-col ant-col-16 ant-form-item-control css-14go1yz"><span class="ant-input-affix-wrapper ant-input-affix-wrapper-sm css-14go1yz ant-input-outlined"><input id="${id}" class="ant-input ant-input-sm css-14go1yz" type="text" placeholder="输入姓名过滤"></span></div></div></div>`;
                return c;
            };
            row.appendChild(makeInput("tm_filter_take_rep", "发车代表"));
            row.appendChild(makeInput("tm_filter_ret_rep", "还车代表"));
            
            form.insertBefore(row, form.lastElementChild);

            ["tm_filter_take_loc", "tm_filter_ret_loc"].forEach(id => {
                const p = document.getElementById(`parent-${id}`);
                const dp = document.getElementById(`dropdown-${id}`);
                if (!dp.dataset.options) { dp.dataset.options="[]"; this.updateDropdownUI(id); this.renderTags(id,[]); }
                p.onclick = (e) => {
                    const vis = dp.style.display === "block";
                    document.querySelectorAll('.ant-select-dropdown[id^="dropdown-"]').forEach(d => d.style.display="none");
                    dp.style.display = vis ? "none" : "block"; e.stopPropagation();
                };
            });
            
            if (this.dropdownCloseHandler) document.removeEventListener("click", this.dropdownCloseHandler);
            this.dropdownCloseHandler = () => document.querySelectorAll('.ant-select-dropdown[id^="dropdown-"]').forEach(d => d.style.display="none");
            document.addEventListener("click", this.dropdownCloseHandler);
            
            ["tm_filter_take_rep", "tm_filter_ret_rep"].forEach(id => {
                const el = document.getElementById(id);
                if(el) el.addEventListener("input", (e) => {
                    if (id.includes("take")) this.filters.takeRep = e.target.value.trim().toLowerCase();
                    else this.filters.retRep = e.target.value.trim().toLowerCase();
                    this.buildGrid();
                });
            });

        }, 500); 
    }
};
