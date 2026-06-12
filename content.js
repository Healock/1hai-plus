// Legacy bundled implementation kept for reference only.
// manifest.json does not load this file; active modules live in utils.js, neworder.js,
// carmove.js, radar.js, tesla.js, orderdetail.js, dashboard.js, and main.js.

(function () {
    'use strict';

    /**********************************************************
     * 全局核心工具 (Shared Utils)
     **********************************************************/
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    function forceClick(el) {
        if (!el) return;
        ["pointerdown", "mousedown", "mouseup", "click"].forEach(e => el.dispatchEvent(new MouseEvent(e, { bubbles: true, cancelable: true, view: window })));
    }
    
    let msgTimer = null;
    function showMessage(text, type = 'loading') {
        let wrapper = document.getElementById("tm-message-wrapper");
        if (!wrapper && document.body) {
            wrapper = document.createElement("div");
            wrapper.id = "tm-message-wrapper";
            document.body.appendChild(wrapper);
        }
        if (!wrapper) return;

        const iconSvg = type === 'success' 
            ? `<span style="color:#52c41a; font-size:16px; display:flex; align-items:center;"><svg viewBox="64 64 896 896" width="1em" height="1em" fill="currentColor"><path d="M512 64C264.6 64 64 264.6 64 512s200.6 448 448 448 448-200.6 448-448S759.4 64 512 64zm193.5 301.7l-210.6 292a31.8 31.8 0 01-51.7 4.8L318.3 522a32 32 0 0111.4-46.1l26.1-15a31.9 31.9 0 0142.3 8l74.9 94.3 167.3-231.8a32 32 0 0144.3-5.3l25 18.2a31.9 31.9 0 014.9 44.8z"></path></svg></span>`
            : `<span style="color:#1677ff; font-size:16px; display:flex; align-items:center;" class="tm-spin"><svg viewBox="0 0 1024 1024" width="1em" height="1em" fill="currentColor"><path d="M988 548c-19.9 0-36-16.1-36-36 0-59.4-11.6-117-34.6-171.3a440.45 440.45 0 00-94.3-139.9 437.71 437.71 0 00-139.9-94.3C629 83.6 571.4 72 512 72c-19.9 0-36-16.1-36-36s16.1-36 36-36c69.1 0 136.2 13.5 199.3 40.3C772.3 66 827 103 874 150c47 47 83.9 101.8 109.7 162.7 26.7 63.1 40.2 130.2 40.2 199.3.1 19.9-16 36-35.9 36z"></path></svg></span>`;
        wrapper.innerHTML = `<div class="tm-message-notice"><div class="tm-message-notice-content"><div style="display:flex; align-items:center; gap:8px; color:rgba(0,0,0,0.88); font-size:14px;">${iconSvg}<span style="font-weight: 500;">${text}</span></div></div></div>`;
        wrapper.classList.add("tm-show");
        if (msgTimer) clearTimeout(msgTimer);
        if (type === 'success') msgTimer = setTimeout(() => wrapper.classList.remove("tm-show"), 3000);
    }

    function toggleMask(show, text = "处理中...") {
        let mask = document.getElementById("tm-teleport-mask");
        if (!mask && document.body) {
            mask = document.createElement("div");
            mask.id = "tm-teleport-mask";
            mask.innerHTML = `<div class="tm-spinner-large"></div><div id="tm-mask-text" style="margin-top:20px; color:#1677ff; font-weight:bold; font-size:16px;"></div>`;
            document.body.appendChild(mask);
        }
        if (mask) {
            const textEl = document.getElementById("tm-mask-text");
            if (textEl) textEl.innerText = text;
            mask.style.display = show ? "flex" : "none";
        }
    }


    /**********************************************************
     * 模块 1：新订单瀑布流 (NewOrder Module)
     **********************************************************/
    const NewOrderModule = {
        config: { enabled: true },
        isSyncing: false,
        allRows: [], parsedCards: [], pageMap: {},
        filters: { takeLocs: [], retLocs: [], takeRep: "", retRep: "" },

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
            this.showRealView();
        },

        showRealView: function() {
            const real = document.querySelector(".ant-table-container:not(.tm-ghost-table)");
            if (real) real.style.display = "";
            document.querySelectorAll("ul.ant-pagination").forEach(pg => pg.style.display = "flex");
            const grid = document.getElementById("tm-waterfall-container");
            if (grid) grid.style.display = "none";
        },

        showWaterfallView: function() {
            const real = document.querySelector(".ant-table-container:not(.tm-ghost-table)");
            if (real) real.style.display = "none";
            document.querySelectorAll("ul.ant-pagination").forEach(pg => pg.style.display = "none");
            const grid = document.getElementById("tm-waterfall-container");
            if (grid) grid.style.display = "grid";
        },

        parseRow: function(tr) {
            const tds = tr.querySelectorAll("td");
            if (tds.length < 8) return null;
            const data = { key: tr.getAttribute('data-row-key'), nodes: {}, orderId: "", status: "", plate: "", carModel: "", customer: "", phone: "", idType: "", member: "", takeTime: "", actualTakeTime: "", takeLoc: "", retTime: "", actualRetTime: "", retLoc: "", takeRep: "", retRep: "" };
            
            const td1 = tds[1].querySelectorAll(":scope > div > div");
            if (td1.length>0) { data.orderId = td1[0].innerText.trim(); data.nodes['orderId'] = td1[0].querySelector("span[style*='underline']"); }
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
                const findCarNode = td2[0].querySelector("span.btn-link");
                if (findCarNode && findCarNode.innerText.includes("找车")) {
                    data.nodes['findCar'] = findCarNode;
                }
            }
            if (td2.length>1) data.carModel = td2[1].innerText.replace('copy', '').trim();
            Array.from(tds[2].querySelectorAll("span[style*='underline']")).forEach(span => { if (span.innerText.includes("库存分析")) data.nodes['stock'] = span; });

            const td3 = tds[3].querySelectorAll(":scope > div > div");
            if (td3.length>0) data.customer = td3[0].innerText.replace('copy','').trim();
            if (td3.length>1) { data.phone = td3[1].innerText.replace('copy','').trim(); data.nodes['phone'] = td3[1].querySelector("span[style*='underline']"); }
            Array.from(tds[3].querySelectorAll("span")).forEach(span => {
                if (span.innerText.includes("历史订单")) data.nodes['history'] = span;
                if (span.innerText.includes("身份证")||span.innerText.includes("护照")) data.idType = span.innerText.trim();
                if (span.innerText.includes("会员")) data.member = span.innerText.trim();
            });

            const findVal = (td, label) => { const spans = Array.from(td.querySelectorAll("span")); const idx = spans.findIndex(s => s.innerText.trim().includes(label)); return (idx !== -1 && spans[idx+1]) ? spans[idx+1].innerText.trim() : ""; };
            data.takeTime = findVal(tds[4], "预约："); data.actualTakeTime = findVal(tds[4], "实际："); data.takeLoc = findVal(tds[4], "取车：");
            data.retTime = findVal(tds[5], "预约："); data.actualRetTime = findVal(tds[5], "实际："); data.retLoc = findVal(tds[5], "还车：");

            data.takeRep = findVal(tds[6], "取车：");
            data.retRep = findVal(tds[6], "还车：");

            Array.from(tds[7].querySelectorAll("span")).forEach(span => {
                if (span.innerText.includes("证件")) data.nodes['cert'] = span;
                if (span.innerText.includes("分配车牌")) data.nodes['assign'] = span;
                if (span.innerText.includes("支付记录")) data.nodes['pay'] = span;
            });
            return data;
        },

        buildGrid: function() {
            let grid = document.getElementById("tm-waterfall-container");
            if (grid) grid.remove();
            grid = document.createElement("div"); grid.id = "tm-waterfall-container"; grid.className = "tm-waterfall-grid";

            const filteredCards = this.parsedCards.filter(d => {
                if (this.filters.takeLocs.length > 0 && !this.filters.takeLocs.includes(d.takeLoc)) return false;
                if (this.filters.retLocs.length > 0 && !this.filters.retLocs.includes(d.retLoc)) return false;
                if (this.filters.takeRep && !d.takeRep.toLowerCase().includes(this.filters.takeRep)) return false;
                if (this.filters.retRep && !d.retRep.toLowerCase().includes(this.filters.retRep)) return false;
                return true;
            });

            filteredCards.forEach(data => {
                const card = document.createElement("div"); card.className = "tm-card";
                let statusBadge = data.status.includes("验证") || data.status.includes("完成") ? "tm-badge-green" : "tm-badge-blue";
                
                let mainModel = data.carModel;
                let subModel = "";
                if (data.carModel.includes('/')) {
                    const parts = data.carModel.split('/');
                    mainModel = parts[0];
                    subModel = parts.slice(1).join(' / ');
                }

                card.innerHTML = `
                    <div class="tm-card-header"><div class="tm-text-blue-600 tm-font-bold tm-text-sm" style="cursor:pointer;" data-action="orderId">NO. ${data.orderId}</div><div class="tm-badge ${statusBadge}">${data.status}</div></div>
                    <div class="tm-card-body">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                            <div style="flex:1;">
                                <div class="tm-font-bold tm-text-gray-900 tm-text-base">${data.customer}</div>
                                <div class="tm-text-blue-600 tm-text-sm" style="cursor:pointer; margin-top:2px;" data-action="phone">${data.phone}</div>
                                <div class="tm-text-gray-500 tm-text-xs" style="margin-top:2px;">${data.member} | ${data.idType}</div>
                            </div>
                            <div style="text-align:right; flex: 1.2;">
                                <div style="display:flex; align-items:center; justify-content:flex-end; gap:6px;">
                                    <div class="tm-font-bold tm-text-blue-600 tm-text-base" style="cursor:pointer;" data-action="plate">${data.plate}</div>
                                    ${data.nodes['findCar'] ? `<div class="tm-badge tm-badge-blue" style="cursor:pointer; font-size:10px; padding:2px 6px;" data-action="findCar">找车</div>` : ''}
                                </div>
                                <div class="tm-font-bold tm-text-gray-800 tm-text-sm" style="margin-top:4px; line-height:1.2;">${mainModel}</div>
                                <div class="tm-text-gray-500 tm-text-xs" style="margin-top:2px;">${subModel}</div>
                            </div>
                        </div>
                        <div style="background:#f3f4f6; border-radius:8px; padding:12px; margin-top:8px;">
                            <div style="display:flex; margin-bottom:8px;">
                                <div style="width:24px; font-weight:bold; color:#10b981;">取</div>
                                <div style="flex:1;">
                                    <div style="display:flex; justify-content:space-between;">
                                        <div class="tm-text-gray-900 tm-text-sm tm-font-bold">${data.takeLoc}</div>
                                        ${data.takeRep ? `<div class="tm-text-xs tm-text-gray-500">员工: ${data.takeRep}</div>` : ''}
                                    </div>
                                    <div class="tm-text-gray-500 tm-text-xs">预: ${data.takeTime} <span style="color:#ef4444; margin-left:8px;">实: ${data.actualTakeTime}</span></div>
                                </div>
                            </div>
                            <div style="display:flex;">
                                <div style="width:24px; font-weight:bold; color:#ef4444;">还</div>
                                <div style="flex:1;">
                                    <div style="display:flex; justify-content:space-between;">
                                        <div class="tm-text-gray-900 tm-text-sm tm-font-bold">${data.retLoc}</div>
                                        ${data.retRep ? `<div class="tm-text-xs tm-text-gray-500">员工: ${data.retRep}</div>` : ''}
                                    </div>
                                    <div class="tm-text-gray-500 tm-text-xs">预: ${data.retTime} <span style="color:#ef4444; margin-left:8px;">实: ${data.actualRetTime}</span></div>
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
                    if (!actionEl) return;
                    e.preventDefault();
                    const targetNode = data.nodes[actionEl.getAttribute('data-action')];
                    if (targetNode) {
                        const originalTr = this.allRows.find(tr => tr.getAttribute('data-row-key') === data.key);
                        this.teleport(targetNode, originalTr, data.key);
                    }
                });
                grid.appendChild(card);
            });
            const real = document.querySelector(".ant-table-container:not(.tm-ghost-table)");
            if (real) real.parentNode.insertBefore(grid, real.nextSibling);
        },

        teleport: async function(targetNode, originalTr, key) {
            const page = this.pageMap[key];
            if (!page) return;
            toggleMask(true, "正在加载中...");
            this.showRealView();

            const switchPg = async (n) => {
                const act = document.querySelector('.ant-pagination-item-active');
                if (act && act.getAttribute('title') === String(n)) return true;
                const li = document.querySelector(`.ant-pagination-item-${n}`);
                if (li) {
                    forceClick(li.querySelector('a')||li);
                    let t = 20; while(t>0) { const c = document.querySelector('.ant-pagination-item-active'); if(c && c.getAttribute('title') === String(n)) { await sleep(500); return true; } await sleep(200); t--; }
                }
                return false;
            };
            await switchPg(page);

            const realTr = document.querySelector(`.ant-table-container:not(.tm-ghost-table) tr[data-row-key="${key}"]`);
            if (!realTr) { toggleMask(false); showMessage("数据已刷新，未找到订单","error"); this.showWaterfallView(); return; }

            let path = []; let curr = targetNode;
            while (curr && curr !== originalTr) { path.push(Array.from(curr.parentNode.children).indexOf(curr)); curr = curr.parentNode; }
            path.reverse();

            let realElement = realTr;
            for (let idx of path) { if (realElement && realElement.children[idx]) realElement = realElement.children[idx]; else { realElement = null; break; } }

            if (realElement) { forceClick(realElement); await sleep(800); this.showWaterfallView(); } 
            else this.showWaterfallView();
            toggleMask(false);
        },

        startSync: async function() {
            this.isSyncing = true; this.allRows = []; this.parsedCards = []; this.pageMap = {}; let curPage = 1;
            try {
                await sleep(1500); showMessage("初始化瀑布流聚合...", "loading");
                const sz = document.querySelector('.ant-pagination-options-size-changer .ant-select-selection-item');
                if (sz && parseInt(sz.innerText.replace(/\D/g, '')||'0') < 40) {
                    const sel = document.querySelector('.ant-pagination-options-size-changer .ant-select-selector');
                    if (sel) { forceClick(sel); await sleep(600); const opt = Array.from(document.querySelectorAll('.ant-select-item-option')).find(o=>o.innerText.includes('40')||o.innerText.includes('50')); if(opt) { opt.click(); await sleep(2500); } else document.body.click(); }
                }

                const totEl = document.querySelector(".ant-pagination-total-text");
                const tot = totEl ? parseInt(totEl.innerText.replace(/\D/g, '')) : 0;
                if (tot === 0) { this.isSyncing = false; return; }

                while (this.allRows.length < tot) {
                    document.querySelectorAll(".ant-table-tbody:not(.tm-ghost-tbody) tr.ant-table-row").forEach(r => {
                        const k = r.getAttribute('data-row-key');
                        if (!this.pageMap[k]) {
                            this.pageMap[k] = curPage; const clone = r.cloneNode(true); this.allRows.push(clone);
                            const card = this.parseRow(clone); if (card) this.parsedCards.push(card);
                        }
                    });
                    showMessage(`聚合中 (${this.allRows.length} / ${tot})`, "loading");

                    if (this.allRows.length < tot) {
                        const nx = document.querySelector(".ant-pagination-next:not(.ant-pagination-disabled)");
                        if (nx && nx.getAttribute('aria-disabled') !== 'true') {
                            const oldK = document.querySelector(".ant-table-tbody tr.ant-table-row")?.getAttribute('data-row-key');
                            forceClick(nx.querySelector('button')||nx);
                            let t = 15; while(t>0) { const newK = document.querySelector(".ant-table-tbody tr.ant-table-row")?.getAttribute('data-row-key'); if(newK && newK!==oldK){ curPage++; break; } await sleep(500); t--; }
                        } else break;
                    }
                }
                
                this.buildGrid(); 
                this.showWaterfallView(); 
                showMessage(`瀑布流聚合完成！共加载 ${this.allRows.length} 条数据`, "success");

                const takeSet = new Set(), retSet = new Set();
                this.parsedCards.forEach(d => {
                    if (d.takeLoc) takeSet.add(d.takeLoc); 
                    if (d.retLoc) retSet.add(d.retLoc);
                });
                this.updateDropdownUI("tm_filter_take_loc", takeSet);
                this.updateDropdownUI("tm_filter_ret_loc", retSet);

            } catch(e) { console.error(e); showMessage("聚合失败", "error"); } 
            finally { this.isSyncing = false; }
        },

        // --- UI 注入与过滤模块（还原 AntD 原生 DOM 结构） ---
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
                item.innerHTML = `<span class="ant-select-selection-item"><span class="ant-select-selection-item-content">${val}</span><span class="ant-select-selection-item-remove"><span role="img" class="anticon anticon-close"><svg fill-rule="evenodd" viewBox="64 64 896 896" width="10px" height="10px" fill="currentColor"><path d="M799.86 166.31c.02 0 .04.02.08.06l57.69 57.7c.04.03.05.05.06.08a.12.12 0 010 .06c0 .03-.02.05-.06.09L569.93 512l287.7 287.7c.04.04.05.06.06.09a.12.12 0 010 .07c0 .02-.02.04-.06.08l-57.7 57.69c-.03.04-.05.05-.07.06a.12.12 0 01-.07 0c-.03 0-.05-.02-.09-.06L512 569.93l-287.7 287.7c-.04-.04-.06.05-.09.06a.12.12 0 01-.07 0c-.02 0-.04-.02-.08-.06l-57.69-57.7c-.04-.03-.05-.05-.06-.07a.12.12 0 010-.07c0-.03.02-.05.06-.09L454.07 512l-287.7-287.7c-.04-.04-.05-.06-.06-.09a.12.12 0 010-.07c0-.02.02-.04.06-.08l57.7-57.69c.03-.04.05-.05.07-.06a.12.12 0 01.07 0c.03 0 .05.02.09.06L512 454.07l287.7-287.7c.04-.04.06-.05.09-.06a.12.12 0 01.07 0z"></path></svg></span></span></span>`;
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
            
            // 完美复刻原生嵌套结构，享受系统原生 CSS
            let htmlStr = `
                <div>
                    <div class="rc-virtual-list-holder" style="max-height: 256px; overflow-y: auto; overflow-anchor: none;">
                        <div style="position: relative; overflow: hidden;">
                            <div class="rc-virtual-list-holder-inner" style="display: flex; flex-direction: column;">
            `;
            
            const createItem = (text, isSelected) => {
                const icon = isSelected ? `<span class="ant-select-item-option-state" aria-hidden="true" style="user-select: none;"><span role="img" aria-label="check" class="anticon anticon-check"><svg viewBox="64 64 896 896" focusable="false" data-icon="check" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M912 190h-69.9c-9.8 0-19.1 4.5-25.1 12.2L404.7 724.5 207 474a32 32 0 00-25.1-12.2H112c-6.7 0-10.4 7.7-6.3 12.9l273.9 347c12.8 16.2 37.4 16.2 50.3 0l488.4-618.9c4.1-5.1.4-12.8-6.3-12.8z"></path></svg></span></span>` : '';
                return `
                    <div aria-selected="${isSelected}" class="ant-select-item ant-select-item-option ${isSelected ? 'ant-select-item-option-selected' : ''}" title="${text}" data-val="${text}">
                        <div class="ant-select-item-option-content">${text}</div>
                        ${icon}
                    </div>
                `;
            };

            htmlStr += createItem("全部", cur.length === 0);
            options.sort().forEach(opt => htmlStr += createItem(opt, cur.includes(opt)));
            htmlStr += `</div></div></div></div>`;
            dp.innerHTML = htmlStr;

            // 绑定点击事件
            dp.querySelectorAll('.ant-select-item-option').forEach(el => {
                el.onclick = (e) => {
                    e.stopPropagation();
                    const val = el.getAttribute('data-val');
                    const arr = id.includes("take") ? this.filters.takeLocs : this.filters.retLocs;
                    if (val === "全部") {
                        arr.length = 0; // 清空数组
                    } else {
                        if (arr.includes(val)) arr.splice(arr.indexOf(val), 1); else arr.push(val);
                    }
                    this.renderTags(id, arr); this.updateDropdownUI(id); this.buildGrid();
                };
            });
        },

        initUI: function() {
            if (document.querySelector("#tm-custom-filters")) return;
            const form = document.querySelector("form.ant-advanced-search-form");
            if (!form) return;
            const row = document.createElement("div"); row.id = "tm-custom-filters"; row.className = "ant-row css-14go1yz"; row.style = "margin-left: -12px; margin-right: -12px; row-gap: 15px; margin-bottom: 12px;";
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
            document.addEventListener("click", () => document.querySelectorAll('.ant-select-dropdown[id^="dropdown-"]').forEach(d => d.style.display="none"));
            
            ["tm_filter_take_rep", "tm_filter_ret_rep"].forEach(id => {
                const el = document.getElementById(id);
                if(el) el.addEventListener("input", (e) => {
                    if (id.includes("take")) this.filters.takeRep = e.target.value.trim().toLowerCase();
                    else this.filters.retRep = e.target.value.trim().toLowerCase();
                    this.buildGrid();
                });
            });
        }
    };

    /**********************************************************
     * 模块 2：车辆移动自动确认 (CarMove Module) - 保持不变
     **********************************************************/
    const CarMoveModule = {
        config: { targetStore: "吴江新湖广场店", gonghaoPool: ["50390", "50433", "50391", "44776"], reasonText: "车辆调度", drawerCloseWait: 3000 },
        state: { total: 0, done: 0, times: [], running: false, stop: false, maxCount: 1, unlimited: false },
        logTimer: null,

        init: function() {
            chrome.storage.local.get(['cmConfig'], (res) => { if (res.cmConfig) this.config = {...this.config, ...res.cmConfig}; });
            if (!document.getElementById("tm-cm-start-btn")) {
                const btn = document.createElement("button"); btn.id = "tm-cm-start-btn"; btn.className = "tm-btn tm-btn-primary tm-cm-start-btn";
                btn.innerHTML = `<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"></path><path stroke-linecap="round" stroke-linejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg> 自动确认`;
                btn.onclick = () => this.showCountMenu();
                document.body.appendChild(btn);
            }
        },

        destroy: function() {
            ["tm-cm-start-btn", "tm-cm-count-menu", "tm-cm-log-panel", "tm-cm-progress-panel"].forEach(id => {
                const el = document.getElementById(id); if (el) el.remove();
            });
            this.state.running = false; this.state.stop = true;
        },

        log: function(msg) {
            let panel = document.getElementById("tm-cm-log-panel");
            if (!panel) { panel = document.createElement("div"); panel.id = "tm-cm-log-panel"; document.body.appendChild(panel); }
            panel.innerHTML += `<div>[${new Date().toLocaleTimeString()}] ${msg}</div>`;
            panel.scrollTop = panel.scrollHeight; panel.classList.add("tm-show");
            if (this.logTimer) clearTimeout(this.logTimer);
            this.logTimer = setTimeout(() => panel.classList.remove("tm-show"), 6000);
        },

        updateUI: function() {
            let p = document.getElementById("tm-cm-progress-panel");
            if (!p) {
                p = document.createElement("div"); p.id = "tm-cm-progress-panel";
                p.innerHTML = `
                    <div style="font-weight:700; font-size:15px; margin-bottom:12px; display:flex; justify-content:space-between">
                        <span>🚀 自动处理进度</span><span id="tm-cm-pct" style="color:#1677ff">0%</span>
                    </div>
                    <div class="tm-cm-progress-track"><div id="tm-cm-bar" class="tm-cm-progress-fill" style="width:0%"></div></div>
                    <div style="display:flex; justify-content:space-between; margin-bottom:8px; font-size:13px; color:#4b5563;">
                        <span id="tm-cm-txt">已完成 0 / 0</span><span id="tm-cm-time">预计剩余: -s</span>
                    </div>
                    <div style="display:flex; gap:8px; margin-top:12px">
                        <button id="tm-cm-pause" class="tm-btn tm-btn-default" style="flex:1">暂停</button>
                        <button id="tm-cm-stop" class="tm-btn tm-btn-danger" style="flex:1">停止</button>
                    </div>`;
                document.body.appendChild(p);
                document.getElementById("tm-cm-pause").onclick = (e) => { this.state.running = !this.state.running; e.target.innerText = this.state.running ? "暂停" : "继续"; this.log(this.state.running ? "继续运行" : "已暂停"); };
                document.getElementById("tm-cm-stop").onclick = () => { this.state.running = false; this.state.stop = true; this.log("请求停止"); setTimeout(()=>p.remove(),2000); };
            }
            const pct = this.state.total === 0 ? 0 : Math.min(100, Math.round((this.state.done / this.state.total) * 100));
            document.getElementById("tm-cm-bar").style.width = pct + "%";
            document.getElementById("tm-cm-pct").innerText = pct + "%";
            document.getElementById("tm-cm-txt").innerText = `已处理 ${this.state.done} / ${this.state.total}`;
            
            let eta = "-";
            if (this.state.times.length > 0 && this.state.total > this.state.done) {
                const avg = this.state.times.reduce((a,b)=>a+b,0) / this.state.times.length;
                eta = Math.ceil((this.state.total - this.state.done) * (avg/1000)) + "s";
            }
            document.getElementById("tm-cm-time").innerText = `剩余约: ${eta}`;
        },

        showCountMenu: function() {
            if (document.getElementById("tm-cm-count-menu")) return;
            const menu = document.createElement("div"); menu.id = "tm-cm-count-menu";
            menu.style = `position:fixed; bottom:200px; right:24px; background:#fff; padding:16px; border-radius:12px; box-shadow:0 10px 25px rgba(0,0,0,0.1); z-index:99991; width:260px; border:1px solid #e5e7eb;`;
            menu.innerHTML = `<div style="font-weight:bold; margin-bottom:12px; font-size:15px;">选取处理数量</div>
                <div style="display:grid; grid-template-columns: 1fr 1fr; gap:8px;">
                    <button class="tm-btn tm-btn-default tm-cnt" data-v="1">1 条</button>
                    <button class="tm-btn tm-btn-default tm-cnt" data-v="10">10 条</button>
                    <button class="tm-btn tm-btn-default tm-cnt" data-v="100">100 条</button>
                    <button class="tm-btn tm-btn-primary tm-cnt" data-v="∞">全部扫描</button>
                </div>`;
            document.body.appendChild(menu);
            menu.querySelectorAll(".tm-cnt").forEach(b => b.onclick = () => {
                const v = b.dataset.v;
                if (v === "∞") { this.state.unlimited = true; } else { this.state.maxCount = Number(v); this.state.unlimited = false; }
                menu.remove(); this.startAuto();
            });
        },

        startAuto: async function() {
            if (this.state.running) return;
            this.state = { total: 0, done: 0, times: [], running: true, stop: false, maxCount: this.state.maxCount, unlimited: this.state.unlimited };
            this.updateUI(); this.log(`引擎启动 (门店: ${this.config.targetStore})`);

            try {
                // 1. 选门店
                const sInput = document.querySelector("#carWashCostOrder_search_store");
                if (sInput) {
                    const sel = sInput.closest(".ant-select")?.querySelector(".ant-select-selector");
                    if (sel) { forceClick(sel); await sleep(300); }
                    const opt = [...document.querySelectorAll(".ant-select-item-option")].find(x => x.innerText.includes(this.config.targetStore));
                    if (opt) { forceClick(opt); this.log("锁定门店：" + this.config.targetStore); }
                }
                const searchBtn = document.querySelector("button.search-btn");
                if (searchBtn) { forceClick(searchBtn); await sleep(2000); }

                // 2. 切200条
                const sz = document.querySelector('.ant-pagination-options-size-changer .ant-select-selection-item');
                if (sz && parseInt(sz.innerText.replace(/\D/g, '') || '0') < 40) {
                    const selector = document.querySelector('.ant-pagination-options-size-changer .ant-select-selector');
                    if (selector) { forceClick(selector); await sleep(600); const o = [...document.querySelectorAll('.ant-select-item-option')].find(x=>x.innerText.includes('200')); if(o){ forceClick(o); await sleep(3500); } }
                }

                // 3. 统计总数
                if (this.state.unlimited) {
                    const txt = document.querySelector('.ant-pagination-total-text')?.innerText;
                    if (txt) this.state.total = parseInt(txt.match(/\d+/)[0], 10);
                    if (!this.state.total) this.state.total = document.querySelectorAll("button.btn-link").length;
                } else this.state.total = this.state.maxCount;
                this.updateUI();

                // 4. 循环处理
                while (true) {
                    if (this.state.stop) break;
                    while (!this.state.running && !this.state.stop) await sleep(500);
                    if (this.state.stop) break;

                    let list = [...document.querySelectorAll("button.btn-link")].filter(x => x.innerText.includes("确认") && !x.dataset.tmProcessed);
                    if (list.length === 0) {
                        if (this.state.unlimited) {
                            await sleep(2000);
                            list = [...document.querySelectorAll("button.btn-link")].filter(x => x.innerText.includes("确认") && !x.dataset.tmProcessed);
                            if (list.length === 0) break;
                        } else break;
                    }

                    const btn = list[0]; btn.dataset.tmProcessed = "true";
                    this.log(`处理第 ${this.state.done + 1} 条任务...`);
                    const t0 = Date.now();
                    await this.handleOne(btn);
                    this.state.times.push(Date.now() - t0);
                    this.state.done++; this.updateUI();

                    if (!this.state.unlimited && this.state.done >= this.state.maxCount) break;
                    await sleep(this.config.drawerCloseWait);
                }
                this.log("🎉 任务序列全部完成"); showMessage("车辆确认处理完毕", "success");
            } catch(e) { this.log("致命错误: " + e); } finally { this.state.running = false; setTimeout(()=>document.getElementById("tm-cm-progress-panel")?.remove(), 5000); }
        },

        handleOne: async function(btn) {
            forceClick(btn); await sleep(500);
            
            let input = null; let t=0; while(t<20){ input=document.querySelector("#addReim_search_oprNo"); if(input)break; await sleep(200); t++; }
            if(!input) return;

            const gh = this.config.gonghaoPool[Math.floor(Math.random() * this.config.gonghaoPool.length)];
            if (!gh) return;
            
            input.focus(); const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set; setter.call(input, ""); input.dispatchEvent(new Event('input', { bubbles: true }));
            for (let ch of gh) { await sleep(50); setter.call(input, input.value+ch); input.dispatchEvent(new Event('input', { bubbles: true })); }
            await sleep(300);

            t=0; let emp=null; while(t<20){ emp=[...document.querySelectorAll(".ant-select-item-option")].find(x=>x.innerText.includes(gh)); if(emp)break; await sleep(200); t++; }
            if(emp) forceClick(emp); await sleep(300);

            let dist = null;
            document.querySelectorAll("th.ant-descriptions-item-label").forEach(th => { if(th.innerText.includes("本次动车里程")){ const m = th.nextElementSibling?.innerText.match(/([\d\.]+)/); if(m) dist=parseFloat(m[1]); } });
            let reason = this.config.reasonText;
            if (dist !== null) {
                if (dist <= 5) reason = Math.random()<0.5?"洗车":(Math.random()<0.5?"车辆调度":"加油");
                else if (dist <= 10) reason = Math.random()<0.6?"送车上门/送车点":"车辆调度";
                else reason = Math.random()<0.7?"送车上门/送车点":"车辆调度";
                this.log(`识别里程 ${dist}km，选用: ${reason}`);
            }

            const rInput = document.querySelector("#addReim_search_reason");
            if (rInput) {
                const wrap = rInput.closest(".ant-select");
                if(wrap) {
                    forceClick(wrap.querySelector(".ant-select-selector")); await sleep(300);
                    rInput.focus(); setter.call(rInput, reason); rInput.dispatchEvent(new Event('input',{bubbles:true})); await sleep(300);
                    const opt = [...document.querySelectorAll(".ant-select-item-option")].find(x=>x.innerText.includes(reason)) || [...document.querySelectorAll(".ant-select-item-option")].find(x=>x.innerText.includes(this.config.reasonText));
                    if(opt) forceClick(opt);
                }
            }

            const ok = [...document.querySelectorAll("button")].find(b=>b.innerText.includes("确 定"));
            if(ok) forceClick(ok);
        }
    };


    /**********************************************************
     * 路由与全局配置中心 (Global Gear & Router)
     **********************************************************/
    let currentRoute = "";

    function renderGlobalGear() {
        if (!document.getElementById("tm-global-gear")) {
            const gear = document.createElement("div"); gear.id = "tm-global-gear";
            gear.innerHTML = `<svg fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37.996.608 2.296.07 2.572-1.065z"></path><path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path></svg>`;
            document.body.appendChild(gear);

            const panel = document.createElement("div"); panel.id = "tm-config-panel";
            document.body.appendChild(panel);

            gear.onclick = () => {
                if (currentRoute === 'neworder') {
                    panel.innerHTML = `
                        <div class="tm-font-bold tm-text-base" style="margin-bottom: 16px;">🌊 瀑布流配置</div>
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <div><div class="tm-font-bold tm-text-sm">启用全量聚合瀑布流</div><div class="tm-text-xs tm-text-gray-500">关闭后恢复原生表格</div></div>
                            <label class="tm-toggle"><input type="checkbox" id="tm-no-toggle" ${NewOrderModule.config.enabled ? 'checked':''}><span class="tm-slider"></span></label>
                        </div>`;
                    document.getElementById("tm-no-toggle").onchange = (e) => {
                        NewOrderModule.config.enabled = e.target.checked;
                        chrome.storage.local.set({ noEnabled: e.target.checked });
                        if (!e.target.checked) NewOrderModule.destroy();
                        else showMessage("请重新点击查询激活瀑布流", "success");
                    };
                } else if (currentRoute === 'carmove') {
                    panel.innerHTML = `
                        <div class="tm-font-bold tm-text-base" style="margin-bottom: 16px;">🚗 车辆移动确认配置</div>
                        <div style="margin-bottom:12px;"><label class="tm-font-bold tm-text-sm">目标门店</label><input id="tm-cm-store" value="${CarMoveModule.config.targetStore}" style="width:100%; margin-top:4px; padding:6px; border:1px solid #d1d5db; border-radius:6px; font-size:13px;" /></div>
                        <div style="margin-bottom:12px;"><label class="tm-font-bold tm-text-sm">工号池 (英文逗号分隔)</label><input id="tm-cm-pool" value="${CarMoveModule.config.gonghaoPool.join(',')}" style="width:100%; margin-top:4px; padding:6px; border:1px solid #d1d5db; border-radius:6px; font-size:13px;" /></div>
                        <button id="tm-cm-save" class="tm-btn tm-btn-primary" style="width:100%">保存设置</button>`;
                    document.getElementById("tm-cm-save").onclick = () => {
                        CarMoveModule.config.targetStore = document.getElementById("tm-cm-store").value.trim();
                        CarMoveModule.config.gonghaoPool = document.getElementById("tm-cm-pool").value.split(',').map(x=>x.trim()).filter(x=>x);
                        chrome.storage.local.set({ cmConfig: CarMoveModule.config });
                        showMessage("配置已保存", "success"); panel.classList.remove("tm-show");
                    };
                }
                panel.classList.toggle("tm-show");
            };
            document.addEventListener("click", (e) => { if (!panel.contains(e.target) && !gear.contains(e.target)) panel.classList.remove("tm-show"); });
        }
    }

    function checkRoute() {
        const url = location.href.toLowerCase();
        let newRoute = "";
        if (url.includes("neworder")) newRoute = "neworder";
        else if (url.includes("carmove")) newRoute = "carmove";

        if (newRoute !== currentRoute) {
            console.log(`[1hai+] 路由切换: ${currentRoute} -> ${newRoute}`);
            if (currentRoute === "neworder") NewOrderModule.destroy();
            if (currentRoute === "carmove") CarMoveModule.destroy();
            
            currentRoute = newRoute;
            
            if (currentRoute === "neworder") NewOrderModule.init();
            else if (currentRoute === "carmove") CarMoveModule.init();
            
            if (currentRoute) renderGlobalGear();
            else { const gear = document.getElementById("tm-global-gear"); if(gear) gear.remove(); }
        }
    }

    // 启动监听
    setInterval(checkRoute, 1000);
    setTimeout(checkRoute, 100); 

    window.$tmShowMessage = showMessage;

})();
