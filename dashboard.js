(function () {
    'use strict';
    window.HaiPlus = window.HaiPlus || {};
    const U = window.HaiPlus.Utils || {
        sleep: ms => new Promise(r => setTimeout(r, ms)),
        forceClick: el => {
            if(!el) return;
            ['mousedown', 'mouseup', 'click'].forEach(e => {
                el.dispatchEvent(new MouseEvent(e, { bubbles: true, cancelable: true, view: window }));
            });
        }
    };

    window.HaiPlus.Dashboard = {
        observerTimer: null,
        isRendering: false,
        lastDateVal: '',
        lastStoreVal: '',
        appClickHandler: null,

        init: function() { 
            this.startEnhanceLoop(); 
        },
        
        destroy: function() { 
            if (this.observerTimer) clearInterval(this.observerTimer); 
            this.observerTimer = null;
            const app = document.getElementById('tm-dashboard-app');
            if (app && this.appClickHandler) app.removeEventListener('click', this.appClickHandler);
            this.appClickHandler = null;
            this.showNative();
            const tmDash = document.getElementById('tm-dashboard-app');
            if (tmDash) tmDash.remove();
        },

        hideNative: function() {
            const wrap = document.querySelector('.ehi-wrap.dashboard');
            if (wrap) {
                wrap.style.position = 'absolute';
                wrap.style.top = '-9999px';
                wrap.style.zIndex = '-100';
                wrap.style.opacity = '0.01';
                wrap.style.pointerEvents = 'none';
            }
        },

        showNative: function() {
            const wrap = document.querySelector('.ehi-wrap.dashboard');
            if (wrap) {
                wrap.style.position = '';
                wrap.style.top = '';
                wrap.style.zIndex = '';
                wrap.style.opacity = '';
                wrap.style.pointerEvents = '';
            }
        },

        startEnhanceLoop: function() {
            if (this.observerTimer) clearInterval(this.observerTimer);
            this.observerTimer = setInterval(async () => {
                if (!location.href.toLowerCase().includes('dashboard/index')) return;
                
                const container = document.querySelector('.ehi-wrap.dashboard');
                if (!container) return;

                const dateInput = document.querySelector('.ant-picker-input input');
                const isSpinning = document.querySelector('.ant-spin-spinning') !== null;
                const currentDate = dateInput ? dateInput.value : '';
                
                const storeNode = document.querySelector('.globalHeader .ant-select-selection-item');
                const currentStore = storeNode ? storeNode.textContent.trim() : '';

                if (isSpinning) return; 

                const tmDash = document.getElementById('tm-dashboard-app');
                
                const dateChanged = this.lastDateVal !== '' && this.lastDateVal !== currentDate;
                const storeChanged = this.lastStoreVal !== '' && this.lastStoreVal !== currentStore;

                if (!tmDash || dateChanged || storeChanged) {
                    if (this.isRendering) return;
                    this.isRendering = true;

                    if (dateChanged || storeChanged) {
                        await U.sleep(200);
                        if (document.querySelector('.ant-spin-spinning')) {
                            this.isRendering = false;
                            return; 
                        }
                    }
                    
                    this.lastDateVal = currentDate;
                    this.lastStoreVal = currentStore;
                    await this.buildDashboard(container, currentDate);
                    
                    this.isRendering = false;
                }
            }, 800);
        },

        extractHeroMetrics: function() {
            const boxes = Array.from(document.querySelectorAll('.ehi-wrap.dashboard .data-box'));
            return boxes.map(box => {
                return {
                    label: box.querySelector('.label')?.textContent.trim() || '--',
                    num: box.querySelector('.num')?.textContent.trim() || '--',
                };
            }).slice(0, 4); 
        },

        extractGridSection: function(titleKeyword) {
            const titleNodes = Array.from(document.querySelectorAll('.ehi-wrap.dashboard .content-box .title span'));
            const target = titleNodes.find(n => n.textContent.trim().includes(titleKeyword));
            if (!target) return [];

            const contentBox = target.closest('.content-box');
            if (!contentBox) return [];

            const items = Array.from(contentBox.querySelectorAll('.click-box, .unclick-box'));
            return items.map((item) => {
                const labelNode = item.querySelector('.label');
                const numNode = item.querySelector('.num');

                const labelColor = labelNode?.style?.color || '';
                const numColor = numNode?.style?.color || '';
                const isDanger = labelColor.includes('red') || numColor.includes('red');

                return {
                    section: titleKeyword,
                    label: labelNode?.textContent.trim() || '--',
                    num: numNode?.textContent.trim() || '0',
                    isDanger: isDanger,
                    isClickable: item.classList.contains('click-box')
                };
            });
        },

        extractTimeTable: function() {
            const table = document.querySelector('.ehi-wrap.dashboard .time-box table tbody');
            if (!table) return [];
            
            const trs = Array.from(table.querySelectorAll('tr'));
            return trs.map(tr => {
                const tds = tr.querySelectorAll('td');
                return {
                    time: tds[0]?.textContent.trim() || '--',
                    out: tds[1]?.textContent.trim() || '0',
                    in: tds[2]?.textContent.trim() || '0',
                    total: tds[3]?.textContent.trim() || '0'
                };
            });
        },

        updateReactDate: function(dateStr) {
            const input = document.querySelector('.ehi-wrap.dashboard .ant-picker-input input');
            if (!input) return;

            const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
            nativeInputValueSetter.call(input, dateStr);
            
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
            
            setTimeout(() => {
                input.dispatchEvent(new KeyboardEvent('keydown', { 
                    bubbles: true, cancelable: true, key: 'Enter', code: 'Enter', keyCode: 13 
                }));
            }, 50);
        },

        buildDashboard: async function(nativeContainer, currentDate) {
            const esc = U.escapeHTML ? U.escapeHTML.bind(U) : (value) => String(value ?? '');
            const heroMetrics = this.extractHeroMetrics();
            const grids = [
                { title: '异常稽查', icon: '🚨', data: this.extractGridSection('异常稽查') },
                { title: '订单代办', icon: '📝', data: this.extractGridSection('订单代办') },
                { title: '日常运营', icon: '⚡', data: this.extractGridSection('日常运营') },
                { title: '订单监控', icon: '👁️', data: this.extractGridSection('订单监控') },
                { title: '车辆健康指数', icon: '🏥', data: this.extractGridSection('车辆健康指数') },
            ];
            const timeTable = this.extractTimeTable();

            let app = document.getElementById('tm-dashboard-app');
            if (!app) {
                app = document.createElement('div');
                app.id = 'tm-dashboard-app';
                nativeContainer.parentNode.insertBefore(app, nativeContainer);
            }
            app.innerHTML = '';

            const header = document.createElement('div');
            header.className = 'tm-dash-header';
            
            const today = new Date();
            const todayStr = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
            const displayDate = currentDate || todayStr;

            header.innerHTML = `
                <div class="tm-dash-title">
                    <span class="tm-dash-title-badge">DASHBOARD</span>
                    门店数据中枢
                </div>
                <div class="tm-date-control">
                    <button class="tm-date-btn" id="tm-date-prev" title="前一天">
                        <svg viewBox="64 64 896 896" width="12" height="12" fill="currentColor"><path d="M724 218.3V141c0-6.7-7.7-10.4-12.9-6.3L260.3 486.8a31.86 31.86 0 000 50.3l450.8 352.1c5.3 4.1 12.9.4 12.9-6.3v-77.3c0-4.9-2.3-9.6-6.1-12.6l-360-281.1-360 281.1c3.8 3 6.1 7.7 6.1 12.6z"></path></svg>
                    </button>
                    <input type="date" class="tm-date-input" id="tm-date-picker" value="${displayDate}" />
                    <button class="tm-date-btn" id="tm-date-next" title="后一天">
                        <svg viewBox="64 64 896 896" width="12" height="12" fill="currentColor"><path d="M765.7 486.8L314.9 134.7A7.97 7.97 0 00302 141v77.3c0 4.9 2.3 9.6 6.1 12.6l360 281.1-360 281.1c-3.9 3-6.1 7.7-6.1 12.6V883c0 6.7 7.7 10.4 12.9 6.3l450.8-352.1a31.96 31.96 0 000-50.4z"></path></svg>
                    </button>
                    <button class="tm-date-btn" id="tm-date-today" style="font-size:12px; font-weight:700; padding:2px 10px; margin-left:4px; background:#eff6ff; color:#2563eb; border:1px solid #bfdbfe;">今 天</button>
                </div>
            `;
            app.appendChild(header);

            header.querySelector('#tm-date-picker').addEventListener('change', (e) => {
                this.updateReactDate(e.target.value);
            });

            header.querySelector('#tm-date-prev').addEventListener('click', () => {
                const picker = document.getElementById('tm-date-picker');
                let d = new Date(picker.value);
                d.setDate(d.getDate() - 1);
                const newVal = d.toISOString().split('T')[0];
                picker.value = newVal;
                this.updateReactDate(newVal);
            });

            header.querySelector('#tm-date-next').addEventListener('click', () => {
                const picker = document.getElementById('tm-date-picker');
                let d = new Date(picker.value);
                d.setDate(d.getDate() + 1);
                const newVal = d.toISOString().split('T')[0];
                picker.value = newVal;
                this.updateReactDate(newVal);
            });

            header.querySelector('#tm-date-today').addEventListener('click', () => {
                document.getElementById('tm-date-picker').value = todayStr;
                this.updateReactDate(todayStr);
            });

            let heroHtml = '<div class="tm-hero-grid">';
            const bgGradients = [
                'background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%); border-color: #bae6fd;',
                'background: linear-gradient(135deg, #f5f3ff 0%, #e0e7ff 100%); border-color: #c7d2fe;',
                'background: linear-gradient(135deg, #f0fdfa 0%, #ccfbf1 100%); border-color: #99f6e4;',
                'background: linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%); border-color: #fed7aa;'
            ];
            heroMetrics.forEach((m, idx) => {
                heroHtml += `
                    <div class="tm-hero-card" style="${bgGradients[idx] || ''}">
                        <div class="tm-hero-label">${esc(m.label)}</div>
                        <div class="tm-hero-val">${esc(m.num)}</div>
                    </div>
                `;
            });
            heroHtml += '</div>';
            app.insertAdjacentHTML('beforeend', heroHtml);

            let bentoHtml = '<div class="tm-bento-grid"><div style="display:flex; flex-direction:column; gap:20px; grid-column: span 2;">';
            let moduleHtml = '<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px;">';
            grids.forEach((grid, idx) => {
                if (grid.data.length === 0) return;
                
                const isLastAndOdd = (idx === grids.length - 1) && (grids.length % 2 !== 0);
                const colSpan = isLastAndOdd ? 'grid-column: span 2;' : '';

                let innerHtml = `
                    <div class="tm-bento-card" style="${colSpan}">
                        <div class="tm-bento-header">${grid.icon} ${esc(grid.title)}</div>
                        <div class="tm-metric-grid">
                `;
                grid.data.forEach(item => {
                    const isEmpty = item.num === '0' || item.num === '--';
                    let stateClass = '';
                    if (item.isDanger && !isEmpty) stateClass = 'danger';
                    else if (!isEmpty) stateClass = 'highlight';
                    else stateClass = 'empty';

                    const clickClass = item.isClickable ? 'clickable' : '';
                    
                    innerHtml += `
                        <div class="tm-metric-item ${stateClass} ${clickClass}" 
                             ${item.isClickable ? `data-section="${esc(item.section)}" data-label="${esc(item.label)}"` : ''}>
                            <div class="tm-metric-label" title="${esc(item.label)}">${esc(item.label)}</div>
                            <div class="tm-metric-val">${esc(item.num)}</div>
                        </div>
                    `;
                });
                innerHtml += `</div></div>`;
                moduleHtml += innerHtml;
            });
            moduleHtml += '</div>';
            bentoHtml += moduleHtml + '</div>';

            if (timeTable.length > 0) {
                let tableHtml = `
                    <div class="tm-bento-card" style="grid-column: span 1;">
                        <div class="tm-bento-header">🕒 收发车时间分布</div>
                        <table class="tm-time-table">
                            <thead>
                                <tr><th>时段</th><th>发车</th><th>收车</th><th>总计</th></tr>
                            </thead>
                            <tbody>
                `;
                timeTable.forEach(row => {
                    const totalNum = parseInt(row.total) || 0;
                    const valClass = totalNum > 0 ? 'active' : '';
                    tableHtml += `
                        <tr>
                            <td style="font-weight:500;">${esc(row.time)}</td>
                            <td><span class="tm-time-val ${parseInt(row.out) > 0 ? 'active' : ''}">${esc(row.out)}</span></td>
                            <td><span class="tm-time-val ${parseInt(row.in) > 0 ? 'active' : ''}">${esc(row.in)}</span></td>
                            <td><span class="tm-time-val ${valClass}">${esc(row.total)}</span></td>
                        </tr>
                    `;
                });
                tableHtml += `</tbody></table></div>`;
                bentoHtml += tableHtml;
            }

            bentoHtml += '</div>';
            app.insertAdjacentHTML('beforeend', bentoHtml);

            if (this.appClickHandler) app.removeEventListener('click', this.appClickHandler);
            this.appClickHandler = (e) => {
                const targetNode = e.target.closest('.tm-metric-item.clickable');
                if (targetNode) {
                    const sectionName = targetNode.getAttribute('data-section');
                    const labelName = targetNode.getAttribute('data-label');
                    
                    if (sectionName && labelName) {
                        const titleNodes = Array.from(document.querySelectorAll('.ehi-wrap.dashboard .content-box .title span'));
                        const targetTitle = titleNodes.find(n => n.textContent.trim().includes(sectionName));
                        
                        if (targetTitle) {
                            const contentBox = targetTitle.closest('.content-box');
                            if (contentBox) {
                                const labels = Array.from(contentBox.querySelectorAll('.label'));
                                const targetLabel = labels.find(l => l.textContent.trim() === labelName);
                                
                                if (targetLabel) {
                                    const clickBox = targetLabel.closest('.click-box');
                                    if (clickBox) {
                                        this.showNative();
                                        U.forceClick(clickBox); 
                                        const innerArea = clickBox.querySelector('.content-area');
                                        if (innerArea) U.forceClick(innerArea);
                                        setTimeout(() => { this.hideNative(); }, 250);
                                        return;
                                    }
                                }
                            }
                        }
                    }
                }
            };
            app.addEventListener('click', this.appClickHandler);

            this.hideNative();
        }
    };
})();
