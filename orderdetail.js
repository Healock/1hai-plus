(function () {
    'use strict';
    window.HaiPlus = window.HaiPlus || {};
    const U = window.HaiPlus.Utils;

    window.HaiPlus.OrderDetail = {
        observerTimer: null,
        globalTimelineEvents: [], 

        init: function() { this.startEnhanceLoop(); },
        destroy: function() { if (this.observerTimer) clearInterval(this.observerTimer); this.observerTimer = null; },

        fallbackCopy: function(text) {
            const input = document.createElement('input'); 
            input.value = text; document.body.appendChild(input);
            input.select(); document.execCommand('copy'); document.body.removeChild(input);
            U.showMessage(`已复制: ${text}`, "success");
        },

        startEnhanceLoop: function() {
            this.observerTimer = setInterval(() => {
                if (!location.href.toLowerCase().includes('order/detail')) return;
                const container = document.querySelector('.order-detail');
                if (container && !container.classList.contains('tm-enhanced')) {
                    const tabNav = container.querySelector('.ant-tabs-nav');
                    const baseInfo = container.querySelector('.base-info form .ant-descriptions-view');
                    if (tabNav && baseInfo) {
                        container.classList.add('tm-enhanced');
                        this.globalTimelineEvents = [];
                        this.initDashboard(container);
                    }
                }
            }, 500);
        },

        initDashboard: function(container) {
            const esc = U.escapeHTML.bind(U);
            // --- 注入动态 CSS 样式，避免内联 hover 触发 CSP 拦截 ---
            if (!document.getElementById('tm-gallery-styles')) {
                const style = document.createElement('style');
                style.id = 'tm-gallery-styles';
                style.innerHTML = `
                    .tm-gallery-img-wrap img { transition: transform 0.3s; }
                    .tm-gallery-img-wrap:hover img { transform: scale(1.08); }
                    .tm-gallery-link-btn { background: #eff6ff; transition: all 0.2s; }
                    .tm-gallery-link-btn:hover { background: #dbeafe; }
                    .tm-gallery-tag-btn { background: #f8fafc; color: #475569; transition: all 0.2s; }
                    .tm-gallery-tag-btn:hover { background: #f1f5f9; color: #0f172a; }
                `;
                document.head.appendChild(style);
            }

            const orderContent = container.querySelector('.order-content');
            const priceContent = container.querySelector('.price-content');
            let orderId = '--', statusText = '--', price = '--';

            if (orderContent) {
                orderId = (orderContent.innerText.match(/订单编号：(\d+)/) || [])[1] || '--';
                statusText = (orderContent.querySelector('span[style*="color: red"]') || {}).innerText?.replace(/\s/g, '') || '--';
                price = (priceContent ? priceContent.innerText.match(/订单总价：(.*?)元/) : [])[1]?.trim() || '--';

                const header = document.createElement('div');
                header.className = 'tm-detail-topbar';
                header.innerHTML = `
                    <div class="tm-topbar-title">
                        <span style="background: #0f172a; color: #fff; padding: 4px 10px; border-radius: 6px; font-size: 13px; font-weight: 700; letter-spacing: 1px;">ORDER</span>
                        <div class="tm-click-copy tm-hero-text" id="tm-copy-orderid">
                            ${esc(orderId)} <span class="tm-copy-icon">⎘</span>
                        </div>
                        <span class="tm-agg-badge safe" style="font-size:14px; font-weight:600; margin-left:4px; padding: 6px 14px; border-radius: 20px;">${esc(statusText)}</span>
                    </div>
                    <div class="tm-topbar-price">
                        <span style="font-size:14px; color:#94a3b8; font-weight:600; text-transform: uppercase;">Total</span>
                        ¥ ${esc(price)}
                    </div>
                `;
                orderContent.style.display = 'none';
                if (priceContent) priceContent.style.display = 'none';
                container.insertBefore(header, container.firstChild);

                header.querySelector('#tm-copy-orderid').onclick = () => this.fallbackCopy(orderId);
            }

            const allTabs = container.querySelectorAll('.ant-tabs');
            allTabs.forEach(tab => tab.classList.add('tm-xray-mode'));

            const bentoWrap = document.createElement('div');
            bentoWrap.className = 'tm-bento-layout';
            bentoWrap.innerHTML = `
                <div class="tm-bento-left" id="tm-bento-left">
                    <div class="tm-bento-card" id="tm-card-base"></div>
                    <div class="tm-bento-card">
                        <div class="tm-bento-header">风控异常侦测</div>
                        <div class="tm-agg-container"><div class="tm-agg-summary" id="tm-risk-summary"><span style="color:#64748b;font-size:13px;">扫描中...</span></div><div id="tm-risk-details"></div></div>
                    </div>
                    <div class="tm-bento-card">
                        <div class="tm-bento-header">财务账单与资产</div>
                        <div class="tm-agg-container"><div class="tm-agg-summary" id="tm-finance-summary"><span style="color:#64748b;font-size:13px;">扫描中...</span></div><div id="tm-finance-details"></div></div>
                    </div>
                </div>
                <div class="tm-bento-right">
                    <div class="tm-bento-header"><span>流转生命周期</span><span id="tm-timeline-status" style="font-size:12px; color:#3b82f6;"><span class="tm-spin">↻</span> 同步中</span></div>
                    <div class="tm-global-timeline-wrap" id="tm-global-timeline">
                        <div style="text-align:center; padding:40px 0; color:#94a3b8; font-size:13px;">聚合日志数据中...</div>
                    </div>
                </div>
            `;
            
            const galleryWrap = document.createElement('div');
            galleryWrap.className = 'tm-bento-card';
            galleryWrap.style.cssText = 'margin-top: 16px; width: 100%; box-sizing: border-box;';
            galleryWrap.innerHTML = `
                <div class="tm-bento-header">影像资料与业务凭证</div>
                <div class="tm-agg-container" style="padding: 16px;">
                    <div id="tm-gallery-details" style="display:flex; flex-direction:column; gap:16px;">
                        <span style="color:#64748b;font-size:13px;">正在深度检索全域扫描件...</span>
                    </div>
                </div>
            `;

            // --- 绑定安全合规的点击事件代理 (Event Delegation) ---
            galleryWrap.addEventListener('click', (e) => {
                const imgEl = e.target.closest('[data-action="tm-gallery-img"]');
                if (imgEl) return this.triggerNativeGallery(imgEl.getAttribute('data-tabid'), imgEl.getAttribute('data-src'));

                const linkEl = e.target.closest('[data-action="tm-gallery-link"]');
                if (linkEl) return this.triggerNativeLink(linkEl.getAttribute('data-tabid'), linkEl.getAttribute('data-text'));

                const tagEl = e.target.closest('[data-action="tm-gallery-tag"]');
                if (tagEl) return this.triggerNativeTag(tagEl.getAttribute('data-tabid'), tagEl.getAttribute('data-text'));
            });

            if (allTabs.length > 0) {
                container.insertBefore(bentoWrap, allTabs[0]);
                container.insertBefore(galleryWrap, allTabs[0]);
            } else {
                container.appendChild(bentoWrap);
                container.appendChild(galleryWrap);
            }

            this.renderBaseData(container);

            const allTabBtns = Array.from(container.querySelectorAll('.ant-tabs-nav-list > .ant-tabs-tab > .ant-tabs-tab-btn'));
            if (allTabBtns.length > 0) this.executeBackgroundExtraction(container, allTabBtns);
        },

        setupClickCopy: function(originalForm, labelName, targetId, isHero = false) {
            const target = document.getElementById(targetId);
            if (!target) return;

            const ths = Array.from(originalForm.querySelectorAll('th.ant-descriptions-item-label'));
            const th = ths.find(t => t.innerText.trim() === labelName);
            
            if (th && th.nextElementSibling) {
                const td = th.nextElementSibling;
                let displayVal = td.innerText.replace('查看gps', '').trim();
                if (!displayVal) displayVal = '--';

                const btn = document.createElement('div');
                btn.className = `tm-click-copy ${isHero ? 'tm-hero-text' : ''}`;
                btn.innerHTML = `<span>${U.escapeHTML(displayVal)}</span> <span class="tm-copy-icon">⎘</span>`;

                const nativeIcon = td.querySelector('svg, .anticon');
                const hiddenWrap = document.createElement('div');
                hiddenWrap.style.display = 'none';
                if (nativeIcon) {
                    hiddenWrap.appendChild(nativeIcon.closest('span') || nativeIcon);
                }
                btn.appendChild(hiddenWrap);

                btn.onclick = async () => {
                    if (hiddenWrap.firstChild && hiddenWrap.firstChild.click) {
                        hiddenWrap.firstChild.click(); 
                        if (displayVal.includes('*')) {
                            setTimeout(async () => {
                                try {
                                    const text = await navigator.clipboard.readText();
                                    if(text && text.length >= 6 && !text.includes('*')) {
                                        btn.innerHTML = `<span>${U.escapeHTML(text)}</span> <span class="tm-copy-icon">⎘</span>`;
                                        btn.appendChild(hiddenWrap);
                                    }
                                } catch(e) {
                                    console.log("读取剪贴板受限");
                                }
                            }, 150); 
                        }
                    } else {
                        this.fallbackCopy(displayVal);
                    }
                };
                target.appendChild(btn);
            } else {
                target.innerText = '--';
            }
        },

        getTextVal: function(form, label) {
            const th = Array.from(form.querySelectorAll('th.ant-descriptions-item-label')).find(t => t.innerText.trim() === label);
            if (th && th.nextElementSibling) return th.nextElementSibling.innerText.replace('查看gps', '').trim();
            return '--';
        },

        renderBaseData: function(container) {
            const esc = U.escapeHTML.bind(U);
            const form = container.querySelector('.base-info form');
            const card = document.getElementById('tm-card-base');
            if (!form || !card) return;

            const startKm = this.getTextVal(form, '起始里程');
            const endKm = this.getTextVal(form, '结束里程');
            const startFuel = this.getTextVal(form, '起始油量');
            const endFuel = this.getTextVal(form, '结束油量');
            const fuelPrice = this.getTextVal(form, '原油单价');
            const tank = this.getTextVal(form, '油箱');
            const fuelType = this.getTextVal(form, '油品标号');

            const parseFuelPct = (str) => {
                if(!str || !str.includes('/')) return 0;
                const [n, d] = str.split('/');
                const pct = (parseInt(n) / parseInt(d)) * 100 || 0;
                return Math.min(100, Math.max(0, pct));
            };
            const startPct = parseFuelPct(startFuel);
            const endPct = parseFuelPct(endFuel);

            card.innerHTML = `
                <div class="tm-data-grid">
                    <div class="tm-data-item">
                        <span class="tm-data-label">客户信息</span>
                        <div id="tm-val-user" style="display:flex; flex-direction:column; align-items:flex-start;"></div>
                    </div>
                    <div class="tm-data-item">
                        <span class="tm-data-label">车辆信息</span>
                        <div id="tm-val-car" style="display:flex; flex-direction:column; align-items:flex-start;"></div>
                    </div>
                    <div class="tm-data-item">
                        <span class="tm-data-label">客户代表</span>
                        <div style="display:flex; flex-direction:column; gap:8px; align-items:flex-start; margin-top:4px;">
                            <span style="font-size:14px; color:#475569;">取: <b style="color:#0f172a;">${esc(this.getTextVal(form, '取车客户代表'))}</b></span>
                            <span style="font-size:14px; color:#475569;">还: <b style="color:#0f172a;">${esc(this.getTextVal(form, '还车客户代表'))}</b></span>
                        </div>
                    </div>
                    <div class="tm-data-item">
                        <span class="tm-data-label">车辆里程状态</span>
                        <div style="display:flex; flex-direction:column; gap:8px; margin-top:4px; font-family:monospace; font-size:14px;">
                            <div>起: <b style="font-size:16px; color:#0f172a;">${esc(startKm)}</b> km</div>
                            <div>终: <b style="font-size:16px; color:#0f172a;">${esc(endKm)}</b> km</div>
                        </div>
                    </div>
                    <div class="tm-data-item" style="grid-column: span 2;">
                        <span class="tm-data-label">
                            <span>油量信息</span>
                            <span style="color:#3b82f6; font-weight:600; margin-left: 10px;">${esc(tank)} | ${esc(fuelType)} | ${esc(fuelPrice)}</span>
                        </span>
                        <div style="margin-top:6px;">
                            <div style="display:flex; justify-content:space-between; font-size:13px; color:#475569; font-weight:500;"><span>发车: ${esc(startFuel)}</span></div>
                            <div class="tm-fuel-track"><div class="tm-fuel-fill" style="width: ${startPct}%"></div></div>
                            <div style="display:flex; justify-content:space-between; font-size:13px; color:#475569; font-weight:500; margin-top:10px;"><span>还车: ${esc(endFuel)}</span></div>
                            <div class="tm-fuel-track"><div class="tm-fuel-fill end" style="width: ${endPct}%"></div></div>
                        </div>
                    </div>
                </div>
            `;

            const userWrap = document.getElementById('tm-val-user');
            userWrap.innerHTML = `<div id="tm-copy-name"></div><div id="tm-copy-phone" style="margin-top:-4px;"></div>`;
            const carWrap = document.getElementById('tm-val-car');
            carWrap.innerHTML = `<div id="tm-copy-plate"></div><div id="tm-copy-model" style="margin-top:-4px;"></div>`;

            this.setupClickCopy(form, '客户姓名', 'tm-copy-name', true);
            this.setupClickCopy(form, '移动电话', 'tm-copy-phone');
            this.setupClickCopy(form, '车牌号', 'tm-copy-plate', true);
            this.setupClickCopy(form, '车型', 'tm-copy-model');

            form.style.display = 'none';
        },

        // ================= 【深度强化版触发器：带轮询重试】 =================
        triggerNativeGallery: async function(tabId, imgSrc) {
            const btn = document.getElementById(tabId);
            if (btn) U.forceClick(btn);
            
            let wait = 0;
            while(wait < 20) {
                await U.sleep(50);
                const imgs = Array.from(document.querySelectorAll('.show-image img'));
                const targetImg = imgs.find(img => img.src === imgSrc);
                if (targetImg) {
                    targetImg.click(); // 完美召唤底层原生 Lightbox
                    return;
                }
                wait++;
            }
            U.showMessage('未找到对应的图片节点', 'error');
        },

        triggerNativeLink: async function(tabId, linkText) {
            const btn = document.getElementById(tabId);
            if (btn) U.forceClick(btn);
            
            let wait = 0;
            while(wait < 20) {
                await U.sleep(50);
                const links = Array.from(document.querySelectorAll('.btn-link'));
                const targetLink = links.find(l => l.innerText.trim() === linkText);
                if (targetLink) {
                    targetLink.click();
                    return;
                }
                wait++;
            }
            U.showMessage('未找到对应的附件节点', 'error');
        },

        triggerNativeTag: async function(tabId, tagText) {
            const btn = document.getElementById(tabId);
            if (btn) U.forceClick(btn);
            
            let wait = 0;
            while(wait < 20) {
                await U.sleep(50);
                const tags = Array.from(document.querySelectorAll('.clickTags'));
                const targetTag = tags.find(t => t.innerText.trim() === tagText);
                if (targetTag) {
                    targetTag.click();
                    return;
                }
                wait++;
            }
            U.showMessage('未找到对应的操作节点', 'error');
        },

        // ================= 【全域解构引擎：全面剔除内联事件】 =================
        executeBackgroundExtraction: async function(container, allTabBtns) {
            const esc = U.escapeHTML.bind(U);
            ['tm-risk-summary', 'tm-finance-summary'].forEach(id => {
                if(document.getElementById(id)) document.getElementById(id).innerHTML = '';
            });
            const galleryContainer = document.getElementById('tm-gallery-details');
            galleryContainer.innerHTML = '';
            let hasGallery = false;

            for (let i = 0; i < allTabBtns.length; i++) {
                const btn = allTabBtns[i];
                if (!btn.id) btn.id = 'tm-native-tab-btn-' + i; 
                
                const rawTitle = btn.innerText.trim();
                const title = rawTitle.replace(/\s/g, '');
                const panelId = btn.getAttribute('aria-controls');
                
                U.forceClick(btn);
                
                let panel = null;
                let waitDom = 0;
                while(waitDom < 30) { 
                    panel = document.getElementById(panelId);
                    if (panel) break;
                    await U.sleep(100); waitDom++;
                }
                if (!panel) continue;

                await U.sleep(50); 
                let waitSpin = 0;
                while(panel.querySelector('.ant-spin-spinning') && waitSpin < 100) { await U.sleep(100); waitSpin++; }
                await U.sleep(50);

                const imgs = Array.from(panel.querySelectorAll('.show-image img'));
                const links = Array.from(panel.querySelectorAll('.btn-link'));
                const tags = Array.from(panel.querySelectorAll('.clickTags'));

                if (imgs.length > 0 || links.length > 0 || tags.length > 0) {
                    hasGallery = true;
                    let sectionHtml = `
                        <div style="width: 100%; border-bottom: 1px solid #f1f5f9; padding-bottom: 16px;">
                            <div style="font-size: 14px; font-weight: 700; color: #1e293b; margin-bottom: 10px; border-left: 3px solid #3b82f6; padding-left: 8px;">${esc(rawTitle)}</div>
                            <div style="display: flex; flex-wrap: wrap; gap: 14px; align-items: center;">`;

                    // 1. 生成照片卡片 (纯 HTML 数据挂载)
                    imgs.forEach(img => {
                        const safeSrc = esc(img.src);
                        sectionHtml += `
                            <div data-action="tm-gallery-img" data-tabid="${btn.id}" data-src="${safeSrc}" class="tm-gallery-img-wrap" style="position:relative; cursor:pointer; border-radius:8px; overflow:hidden; border:1px solid #e2e8f0; box-shadow:0 2px 4px rgba(0,0,0,0.05); width:140px; height:90px;">
                                <img src="${safeSrc}" style="width:100%; height:100%; object-fit:cover;"/>
                                <div style="position:absolute; bottom:0; left:0; width:100%; background:rgba(15, 23, 42, 0.7); color:#f8fafc; font-size:11px; text-align:center; padding:4px 0; backdrop-filter:blur(2px);">点击原图预览</div>
                            </div>`;
                    });

                    // 2. 生成 PDF 链接按钮
                    links.forEach(link => {
                        const linkText = link.innerText.trim() || '查看附件';
                        sectionHtml += `
                            <div data-action="tm-gallery-link" data-tabid="${btn.id}" data-text="${esc(linkText)}" class="tm-gallery-link-btn" style="padding:8px 16px; color:#2563eb; border-radius:8px; font-size:13px; cursor:pointer; border:1px solid #bfdbfe; font-weight:600; display:flex; align-items:center; gap:6px;">
                                <svg viewBox="64 64 896 896" width="14" height="14" fill="currentColor"><path d="M854.6 288.6L639.4 73.4c-6-6-14.1-9.4-22.6-9.4H192c-17.7 0-32 14.3-32 32v832c0 17.7 14.3 32 32 32h640c17.7 0 32-14.3 32-32V311.3c0-8.5-3.4-16.7-9.4-22.7zM790.2 326H602V137.8L790.2 326zM232 896V136h306v222c0 17.7 14.3 32 32 32h222v506H232z"></path></svg> 
                                ${esc(linkText)}
                            </div>`;
                    });

                    // 3. 生成操作按钮 (如打印、下载)
                    tags.forEach(tag => {
                        const tagText = tag.innerText.trim();
                        sectionHtml += `
                            <div data-action="tm-gallery-tag" data-tabid="${btn.id}" data-text="${esc(tagText)}" class="tm-gallery-tag-btn" style="padding:8px 16px; border-radius:8px; font-size:13px; cursor:pointer; border:1px solid #cbd5e1; font-weight:600; display:flex; align-items:center; gap:6px;">
                                <svg viewBox="64 64 896 896" width="14" height="14" fill="currentColor"><path d="M505.7 661a8 8 0 0012.6 0l112-141.7c4.1-5.2.4-12.9-6.3-12.9h-74.1V168c0-4.4-3.6-8-8-8h-60c-4.4 0-8 3.6-8 8v338.3H400c-6.7 0-10.4 7.7-6.3 12.9l112 141.8zM878 626h-60c-4.4 0-8 3.6-8 8v154H214V634c0-4.4-3.6-8-8-8h-60c-4.4 0-8 3.6-8 8v198c0 17.7 14.3 32 32 32h684c17.7 0 32-14.3 32-32V634c0-4.4-3.6-8-8-8z"></path></svg>
                                ${esc(tagText)}
                            </div>`;
                    });

                    sectionHtml += `</div></div>`;
                    galleryContainer.innerHTML += sectionHtml;
                }

                // --- 模块 2：风控与财务表格提取 ---
                const hasDataRow = panel.querySelector('tbody tr.ant-table-row:not(.ant-table-placeholder)') !== null;
                const isEmpty = !hasDataRow && (panel.querySelector('.ant-empty') !== null || panel.innerText.includes('暂无数据'));

                let category = null;
                if (title.includes('违章') || title.includes('事故') || title.includes('救援') || title.includes('投诉')) category = 'risk';
                else if (title.includes('费用') || title.includes('换车') || title.includes('催讨')) category = 'finance';
                else category = 'timeline'; 

                if (category === 'timeline') {
                    await this.parseLogToMemory(panel);
                } else if (category) {
                    const summaryEl = document.getElementById(`tm-${category}-summary`);
                    const detailsEl = document.getElementById(`tm-${category}-details`);
                    const shortName = rawTitle.replace('信息','').replace('记录','');

                    let hasCoreData = false;
                    let parsedHtml = '';

                    const tables = panel.querySelectorAll('table');
                    tables.forEach((tbl) => {
                        const ths = Array.from(tbl.querySelectorAll('th')).map(t => t.innerText.trim());
                        if (tbl.querySelector('.ant-empty')) return; 

                        let tblTitle = '明细';
                        let isCore = true;

                        if (ths.includes('理赔单号')) tblTitle = '事故理赔';
                        else if (ths.includes('违章号码')) tblTitle = '违章详情';
                        else if (ths.includes('救援单号')) tblTitle = '故障救援';
                        else if (ths.includes('保险类型')) { tblTitle = '保险保单'; isCore = false; } 
                        else if (ths.includes('费用名称')) tblTitle = '费用明细';
                        else if (ths.includes('支付ID')) tblTitle = '支付流水';
                        else if (ths.includes('优惠名称')) tblTitle = '优惠减免';
                        
                        if (isCore) hasCoreData = true;
                        parsedHtml += this.shatterTable(ths, tbl, tblTitle);
                    });

                    if (!hasCoreData) {
                        if (summaryEl) summaryEl.innerHTML += `<span class="tm-agg-badge safe">无${esc(shortName)}</span>`;
                    } else {
                        const styleClass = category === 'risk' ? 'warn' : 'safe';
                        const prefix = category === 'risk' ? '有' : '含';
                        if (summaryEl) summaryEl.innerHTML += `<span class="tm-agg-badge ${styleClass}">${prefix}${esc(shortName)}</span>`;
                        if (detailsEl) detailsEl.innerHTML += parsedHtml;
                    }
                }
            }

            if (!hasGallery) {
                galleryContainer.innerHTML = '<div style="padding:20px; text-align:center; color:#94a3b8; font-size:13px; background:#f8fafc; border-radius:8px;">该订单未见任何影像记录或业务凭证</div>';
            }

            // 还原所有原生标签组到初始状态
            const tabGroups = Array.from(container.querySelectorAll('.ant-tabs'));
            tabGroups.forEach(group => {
                const firstTabBtn = group.querySelector('.ant-tabs-nav-list > .ant-tabs-tab > .ant-tabs-tab-btn');
                if (firstTabBtn) U.forceClick(firstTabBtn);
            });
            
            document.getElementById('tm-timeline-status').innerHTML = '<span style="color:#16a34a;">已同步</span>';
            this.renderTimeline();
        },

        shatterTable: function(ths, table, title) {
            const esc = U.escapeHTML.bind(U);
            const trs = Array.from(table.querySelectorAll('tbody tr:not(.ant-table-placeholder)'));
            if (trs.length === 0) return '';

            if (ths.includes('费用名称') || ths.includes('支付ID') || ths.includes('优惠名称')) {
                let html = `<div class="tm-shatter-section" style="margin-top:16px;"><div class="tm-shatter-title">💵 ${esc(title)}</div><div class="tm-bill-list">`;
                
                let nameIdx = ths.indexOf('费用名称');
                if (nameIdx === -1) nameIdx = ths.indexOf('支付类型');
                if (nameIdx === -1) nameIdx = ths.indexOf('优惠名称');
                
                let priceIdx = ths.indexOf('应付金额');
                if (priceIdx === -1) priceIdx = ths.indexOf('支付金额');
                if (priceIdx === -1) priceIdx = ths.indexOf('优惠金额');
                if (priceIdx === -1) priceIdx = ths.indexOf('原价');
                
                let autoTotal = 0; 
                let hasExistingTotal = false;

                trs.forEach(tr => {
                    const tds = Array.from(tr.querySelectorAll('td'));
                    if (tds.length === 0) return;
                    
                    const name = nameIdx !== -1 && tds[nameIdx] ? tds[nameIdx].innerText.replace('查看', '').trim() : '未知项目';
                    let price = priceIdx !== -1 && tds[priceIdx] ? tds[priceIdx].innerText.trim() : '--';
                    
                    const isTotal = name.includes('总计') || name.includes('合计');
                    if (isTotal) hasExistingTotal = true;

                    if (!isTotal && price !== '--') {
                        const num = parseFloat(price);
                        if (!isNaN(num)) autoTotal += num;
                    }

                    html += `<div class="tm-bill-row ${isTotal ? 'tm-bill-total' : ''}">
                        <span class="tm-bill-name">${esc(name)}</span>
                        <span class="tm-bill-price">${esc(price !== '--' && !price.includes('元') ? '¥ ' + price : price)}</span>
                    </div>`;
                });

                if (!hasExistingTotal && autoTotal > 0) {
                    html += `<div class="tm-bill-row tm-bill-total">
                        <span class="tm-bill-name">模块合计</span>
                        <span class="tm-bill-price">¥ ${autoTotal.toFixed(2)}</span>
                    </div>`;
                }

                html += `</div></div>`;
                return html;
            } 
            else {
                let html = `<div class="tm-shatter-section" style="margin-top:16px;"><div class="tm-shatter-title">📑 ${esc(title)}</div><div class="tm-shatter-list">`;
                trs.forEach(tr => {
                    const tds = Array.from(tr.querySelectorAll('td'));
                    html += `<div class="tm-shatter-card">`;
                    tds.forEach((td, i) => {
                        if (!ths[i] || ths[i] === '操作' || ths[i] === '分摊明细') return; 
                        let val = td.innerText.trim();
                        if (val.includes('ant-table-row-expand-icon')) val = td.innerText.trim();
                        if (!val) val = '--';
                        html += `<div class="tm-shatter-row"><span class="tm-shatter-label">${esc(ths[i])}</span><span class="tm-shatter-val">${esc(val)}</span></div>`;
                    });
                    html += `</div>`;
                });
                html += `</div></div>`;
                return html;
            }
        },

        parseLogToMemory: async function(panel) {
            const tables = panel.querySelectorAll('.ant-table');
            for (let table of tables) {
                const ths = Array.from(table.querySelectorAll('thead th')).map(th => th.innerText.trim());
                let type = null;
                if (ths.includes('时间') && ths.includes('字段名')) type = 'LOG';
                else if (ths.includes('货格编号') && ths.includes('操作时间')) type = 'LOCKER';
                
                if (!type) continue;

                const wrapper = table.closest('.ant-table-wrapper') || table.parentNode;
                let hasNext = true; let maxPages = 0;

                while (hasNext && maxPages < 20) {
                    maxPages++;
                    const trs = wrapper.querySelectorAll('tbody tr:not(.ant-table-placeholder)');
                    trs.forEach(tr => {
                        const tds = Array.from(tr.querySelectorAll('td')).map(td => td.innerText.trim());
                        if (tds.length > 2) {
                            let timeStr, badge, operator, content;
                            if (type === 'LOG') {
                                timeStr = tds[0]; badge = tds[1]; operator = tds[2] || '系统';
                                const oldVal = tds[4] || '空'; const newVal = tds[5] || '空';
                                if (oldVal === newVal && oldVal !== '空') return; 
                                content = `修改 [${tds[3]}] : ${oldVal} ➔ ${newVal}`;
                            } else if (type === 'LOCKER') {
                                timeStr = tds[5]; badge = `存取记录`; operator = tds[6] || '用户/系统';
                                content = `货格[${tds[0]}]: ${tds[1]} (${tds[3]}➔${tds[4]}) - ${tds[8]}`;
                            }

                            const timestamp = timeStr ? new Date(timeStr.replace(/-/g, '/')).getTime() : 0;
                            if (timestamp) this.globalTimelineEvents.push({ timeStr, badge, operator, content, timestamp });
                        }
                    });

                    const nextBtn = wrapper.querySelector('.ant-pagination-next');
                    if (nextBtn && nextBtn.getAttribute('aria-disabled') !== 'true') {
                        const oldKey = trs[0]?.closest('tr').getAttribute('data-row-key');
                        U.forceClick(nextBtn.querySelector('button') || nextBtn);
                        let w = 0;
                        while(w < 30) {
                            await U.sleep(100);
                            const newTr = wrapper.querySelector('tbody tr:not(.ant-table-placeholder)');
                            if (newTr?.getAttribute('data-row-key') !== oldKey) break;
                            w++;
                        }
                    } else { hasNext = false; }
                }
            }
        },

        renderTimeline: function() {
            const esc = U.escapeHTML.bind(U);
            const el = document.getElementById('tm-global-timeline');
            if (!this.globalTimelineEvents.length) {
                el.innerHTML = '<div style="text-align:center; padding:20px; color:#94a3b8; font-size:12px;">无记录</div>';
                return;
            }

            this.globalTimelineEvents.sort((a, b) => b.timestamp - a.timestamp); 

            let html = '<div class="tm-log-timeline">';
            this.globalTimelineEvents.forEach(ev => {
                const time = ev.timeStr.split(' ');
                html += `
                    <div class="tm-timeline-item">
                        <div class="tm-timeline-time">${esc(time[0])}<br/>${esc(time[1])}</div>
                        <div class="tm-timeline-dot"></div>
                        <div class="tm-timeline-content">
                            <div class="tm-timeline-header">
                                <span style="font-weight:600; color:#2563eb;">${esc(ev.badge)}</span>
                                <span style="color:#64748b;">${esc(ev.operator)}</span>
                            </div>
                            <div class="tm-timeline-body"><div>${esc(ev.content)}</div></div>
                        </div>
                    </div>
                `;
            });
            html += '</div>';
            el.innerHTML = html;
        }
    };
})();
