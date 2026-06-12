window.HaiPlus = window.HaiPlus || {};
const Utils = window.HaiPlus.Utils;

window.HaiPlus.CarMove = {
    config: { targetStore: "全部", gonghaoPool: ["50390", "50433"], reasonText: "车辆调度", drawerCloseWait: 3000, gonghaoTypeDelay: 50 },
    state: { total: 0, done: 0, failed: 0, times: [], running: false, stop: false, maxCount: 1, unlimited: false },
    availableStores: [], // 本地门店缓存
    logTimer: null,

    init: function() {
        chrome.storage.local.get(['cmConfig', 'cmStores'], (res) => { 
            if (res.cmConfig) this.config = {...this.config, ...res.cmConfig}; 
            if (res.cmStores) this.availableStores = res.cmStores;
        });

        if (!document.getElementById("tm-cm-start-btn")) {
            const btn = document.createElement("button"); btn.id = "tm-cm-start-btn"; btn.className = "tm-btn tm-btn-primary tm-cm-start-btn";
            btn.innerHTML = `<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"></path><path stroke-linecap="round" stroke-linejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg> 自动确认`;
            btn.onclick = () => this.showCountMenu();
            document.body.appendChild(btn);
        }

        // 页面刚加载好，3秒后执行一次后台静默抓取
        setTimeout(() => {
            if (document.querySelector(".ant-table-wrapper")) {
                this.silentGrabStores();
            }
        }, 3000);
    },

    destroy: function() {
        ["tm-cm-start-btn", "tm-cm-count-menu", "tm-cm-log-panel", "tm-cm-progress-panel"].forEach(id => {
            const el = document.getElementById(id); if (el) el.remove();
        });
        this.state.running = false; this.state.stop = true;
    },

    // ======== 核心：后台静默抓取门店 ========
    silentGrabStores: async function() {
        try {
            let selbox = null;
            // 方案1：尝试用原有ID定位
            let sInput = document.querySelector("#carWashCostOrder_search_store");
            if (sInput) {
                selbox = sInput.closest(".ant-select")?.querySelector(".ant-select-selector");
            }
            // 方案2（容错Fallback）：找包含“门店”两字的标签
            if (!selbox) {
                const labels = Array.from(document.querySelectorAll("label")).filter(l => l.innerText.includes("门店"));
                if (labels.length > 0) {
                    const parentRow = labels[0].closest(".ant-row") || labels[0].closest(".ant-form-item");
                    if (parentRow) selbox = parentRow.querySelector(".ant-select-selector");
                }
            }

            if (selbox) {
                Utils.forceClick(selbox);
                await Utils.sleep(600); // 留出时间让React渲染下拉DOM
                
                let items = [...document.querySelectorAll(".ant-select-item-option .ant-select-item-option-content")]
                            .map(el => el.textContent.trim())
                            .filter(Boolean);

                // 结构变动兼容
                if (items.length === 0) {
                    items = [...document.querySelectorAll(".ant-select-item-option")]
                            .map(el => el.textContent.trim())
                            .filter(Boolean);
                }

                if (items.length > 0) {
                    this.availableStores = [...new Set(items)]; // 去重
                    chrome.storage.local.set({ cmStores: this.availableStores });
                }
                
                // 点一下背景把下拉框收回去（无感操作）
                document.body.click(); 
            }
        } catch(e) {
            console.error("[1hai+] 静默抓取门店失败:", e);
        }
    },

    // 填充选择框 (供 main.js 调用)
    populateStoresToSelect: function() {
        const sel = document.getElementById("tm-cm-store");
        if (!sel) return;
        sel.innerHTML = "";
        
        if (this.availableStores.length === 0) {
            const option = document.createElement("option");
            option.value = this.config.targetStore;
            option.text = `${this.config.targetStore} (默认)`;
            sel.appendChild(option);
            return;
        }

        this.availableStores.forEach(name => {
            const o = document.createElement("option"); o.value = name; o.text = name; sel.appendChild(o);
        });

        // 尝试选中用户历史配置的门店
        const found = Array.from(sel.options).find(o => o.value === this.config.targetStore);
        if (found) {
            sel.value = found.value;
        } else if (sel.options.length > 0) {
            sel.value = sel.options[0].value;
        }
    },

    // 手动抓取按钮回调
    grabAndPopulate: async function() {
        const btn = document.getElementById("tm-cm-refresh-store");
        if(btn) { btn.innerText = "抓取中..."; btn.disabled = true; }
        
        await this.silentGrabStores();
        this.populateStoresToSelect();
        
        if(btn) { btn.innerText = "重新抓取"; btn.disabled = false; }
        Utils.showMessage("抓取门店列表成功", "success");
    },

    // ======== 其他 UI & 流程逻辑 (保持不变) ========
    log: function(msg) {
        let panel = document.getElementById("tm-cm-log-panel");
        if (!panel) { panel = document.createElement("div"); panel.id = "tm-cm-log-panel"; document.body.appendChild(panel); }
        panel.innerHTML += `<div>[${Utils.escapeHTML(new Date().toLocaleTimeString())}] ${Utils.escapeHTML(msg)}</div>`;
        panel.scrollTop = panel.scrollHeight; panel.classList.add("tm-show");
        if (this.logTimer) clearTimeout(this.logTimer);
        this.logTimer = setTimeout(() => panel.classList.remove("tm-show"), 6000);
    },

    updateUI: function() {
        let p = document.getElementById("tm-cm-progress-panel");
        if (!p) {
            p = document.createElement("div"); p.id = "tm-cm-progress-panel";
            p.innerHTML = `
                <div style="font-weight:700; font-size:15px; margin-bottom:12px; display:flex; justify-content:space-between"><span>🚀 自动处理进度</span><span id="tm-cm-pct" style="color:#1677ff">0%</span></div>
                <div class="tm-cm-progress-track"><div id="tm-cm-bar" class="tm-cm-progress-fill" style="width:0%"></div></div>
                <div style="display:flex; justify-content:space-between; margin-bottom:8px; font-size:13px; color:#4b5563;"><span id="tm-cm-txt">已完成 0 / 0</span><span id="tm-cm-time">预计剩余: -s</span></div>
                <div style="display:flex; gap:8px; margin-top:12px"><button id="tm-cm-pause" class="tm-btn tm-btn-default" style="flex:1">暂停</button><button id="tm-cm-stop" class="tm-btn tm-btn-danger" style="flex:1">停止</button></div>`;
            document.body.appendChild(p);
            document.getElementById("tm-cm-pause").onclick = (e) => { this.state.running = !this.state.running; e.target.innerText = this.state.running ? "暂停" : "继续"; this.log(this.state.running ? "继续运行" : "已暂停"); };
            document.getElementById("tm-cm-stop").onclick = () => { this.state.running = false; this.state.stop = true; this.log("请求停止"); setTimeout(()=>p.remove(),2000); };
        }
        const pct = this.state.total === 0 ? 0 : Math.min(100, Math.round((this.state.done / this.state.total) * 100));
        document.getElementById("tm-cm-bar").style.width = pct + "%";
        document.getElementById("tm-cm-pct").innerText = pct + "%";
        const failedText = this.state.failed ? `，失败 ${this.state.failed}` : "";
        document.getElementById("tm-cm-txt").innerText = `已处理 ${this.state.done} / ${this.state.total}${failedText}`;
        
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
        const pool = Array.isArray(this.config.gonghaoPool) ? this.config.gonghaoPool.map(x => String(x).trim()).filter(Boolean) : [];
        if (pool.length === 0) {
            this.log("工号池为空，已取消自动确认");
            Utils.showMessage("工号池为空，无法自动确认", "error");
            return;
        }
        this.config.gonghaoPool = pool;
        this.config.gonghaoTypeDelay = Utils.clampNumber(this.config.gonghaoTypeDelay, 20, 300, 50);
        this.state = { total: 0, done: 0, failed: 0, times: [], running: true, stop: false, maxCount: this.state.maxCount, unlimited: this.state.unlimited };
        this.updateUI(); this.log(`引擎启动 (门店: ${this.config.targetStore})`);

        try {
            // 自动帮用户填出门店并查询
            let sInput = document.querySelector("#carWashCostOrder_search_store");
            let selbox = null;
            if (sInput) { selbox = sInput.closest(".ant-select")?.querySelector(".ant-select-selector"); }
            if (!selbox) {
                const labels = Array.from(document.querySelectorAll("label")).filter(l => l.innerText.includes("门店"));
                if (labels.length > 0) selbox = (labels[0].closest(".ant-row") || labels[0].closest(".ant-form-item"))?.querySelector(".ant-select-selector");
            }
            if (selbox) {
                Utils.forceClick(selbox); await Utils.sleep(400); 
                const opt = [...document.querySelectorAll(".ant-select-item-option")].find(x => x.innerText.includes(this.config.targetStore));
                if (opt) { Utils.forceClick(opt); this.log("锁定门店：" + this.config.targetStore); }
            }
            
            const searchBtn = document.querySelector("button.search-btn");
            if (searchBtn) { Utils.forceClick(searchBtn); await Utils.sleep(2000); }

            const sz = document.querySelector('.ant-pagination-options-size-changer .ant-select-selection-item');
            if (sz && parseInt(sz.innerText.replace(/\D/g, '') || '0') < 40) {
                const selector = document.querySelector('.ant-pagination-options-size-changer .ant-select-selector');
                if (selector) { Utils.forceClick(selector); await Utils.sleep(600); const o = [...document.querySelectorAll('.ant-select-item-option')].find(x=>x.innerText.includes('200')); if(o){ Utils.forceClick(o); await Utils.sleep(3500); } }
            }

            if (this.state.unlimited) {
                const txt = document.querySelector('.ant-pagination-total-text')?.innerText;
                const match = txt ? txt.match(/\d+/) : null;
                if (match) this.state.total = parseInt(match[0], 10);
                if (!this.state.total) this.state.total = document.querySelectorAll("button.btn-link").length;
            } else this.state.total = this.state.maxCount;
            this.updateUI();

            while (true) {
                if (this.state.stop) break;
                while (!this.state.running && !this.state.stop) await Utils.sleep(500);
                if (this.state.stop) break;

                let list = [...document.querySelectorAll("button.btn-link")].filter(x => x.innerText.includes("确认") && !x.dataset.tmProcessed);
                if (list.length === 0) {
                    if (this.state.unlimited) {
                        await Utils.sleep(2000);
                        list = [...document.querySelectorAll("button.btn-link")].filter(x => x.innerText.includes("确认") && !x.dataset.tmProcessed);
                        if (list.length === 0) break;
                    } else break;
                }

                const btn = list[0]; btn.dataset.tmProcessed = "true";
                this.log(`处理第 ${this.state.done + 1} 条任务...`);
                const t0 = Date.now();
                const ok = await this.handleOne(btn);
                if (ok) {
                    this.state.times.push(Date.now() - t0);
                    this.state.done++;
                } else {
                    this.state.failed++;
                }
                this.updateUI();

                if (!this.state.unlimited && this.state.done >= this.state.maxCount) break;
                await Utils.sleep(this.config.drawerCloseWait);
            }
            this.log("🎉 任务序列全部完成"); Utils.showMessage("车辆确认处理完毕", "success");
        } catch(e) { this.log("致命错误: " + e); } finally { this.state.running = false; setTimeout(()=>document.getElementById("tm-cm-progress-panel")?.remove(), 5000); }
    },

    handleOne: async function(btn) {
        Utils.forceClick(btn); await Utils.sleep(500);
        
        let input = null; let t=0; while(t<20){ input=document.querySelector("#addReim_search_oprNo"); if(input)break; await Utils.sleep(200); t++; }
        if(!input) { this.log("失败：未找到工号输入框"); return false; }

        const pool = Array.isArray(this.config.gonghaoPool) ? this.config.gonghaoPool.map(x => String(x).trim()).filter(Boolean) : [];
        const gh = pool[Math.floor(Math.random() * pool.length)];
        if (!gh) { this.log("失败：工号池为空"); return false; }
        
        input.focus(); const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set; setter.call(input, ""); input.dispatchEvent(new Event('input', { bubbles: true }));
        const typeDelay = Utils.clampNumber(this.config.gonghaoTypeDelay, 20, 300, 50);
        for (let ch of gh) { await Utils.sleep(typeDelay); setter.call(input, input.value+ch); input.dispatchEvent(new Event('input', { bubbles: true })); }
        await Utils.sleep(300);

        t=0; let emp=null; while(t<20){ emp=[...document.querySelectorAll(".ant-select-item-option")].find(x=>x.innerText.includes(gh)); if(emp)break; await Utils.sleep(200); t++; }
        if(!emp) { this.log(`失败：未匹配到工号 ${gh}`); return false; }
        Utils.forceClick(emp); await Utils.sleep(300);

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
            if(!wrap) { this.log("失败：未找到原因选择框"); return false; }
            Utils.forceClick(wrap.querySelector(".ant-select-selector")); await Utils.sleep(300);
            rInput.focus(); setter.call(rInput, reason); rInput.dispatchEvent(new Event('input',{bubbles:true})); await Utils.sleep(300);
            const opt = [...document.querySelectorAll(".ant-select-item-option")].find(x=>x.innerText.includes(reason)) || [...document.querySelectorAll(".ant-select-item-option")].find(x=>x.innerText.includes(this.config.reasonText));
            if(!opt) { this.log(`失败：未匹配到原因 ${reason}`); return false; }
            Utils.forceClick(opt);
        } else {
            this.log("失败：未找到原因输入框");
            return false;
        }

        const ok = [...document.querySelectorAll("button")].find(b=>b.innerText.includes("确 定"));
        if(!ok) { this.log("失败：未找到确定按钮"); return false; }
        Utils.forceClick(ok);
        return true;
    }
};
