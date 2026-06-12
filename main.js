(function () {
    'use strict';

    let currentRoute = "";

    // ================= 【侧边栏注入与全局大盘控制中枢】 =================
    const HaiPlusPanel = {
        init: function() {
            // 开启循环侦测，直到侧边栏菜单渲染出来为止
            const checkSider = setInterval(() => {
                const menuList = document.querySelector('ul.ant-menu-root');
                if (menuList && !document.getElementById('tm-menu-1hai')) {
                    clearInterval(checkSider);
                    this.injectMenu(menuList);
                }
            }, 500);

            // 监听全局点击事件：如果点的是原生菜单，隐藏我们的控制面板，恢复原生内容
            document.addEventListener('click', (e) => {
                const isOriginalMenu = e.target.closest('li.ant-menu-submenu:not(#tm-menu-1hai), li.ant-menu-item');
                if (isOriginalMenu) {
                    this.hidePanel();
                }
            });
        },

        injectMenu: function(menuList) {
            if (document.getElementById('tm-menu-1hai')) return;

            const li = document.createElement('li');
            li.className = 'ant-menu-submenu ant-menu-submenu-inline';
            li.id = 'tm-menu-1hai';
            li.setAttribute('role', 'none');
            
            // 【核心修复】：去掉了写死的绿色内联样式！只保留基础的透明边框和过渡动画
            li.innerHTML = `
                <div role="menuitem" class="ant-menu-submenu-title" tabindex="-1" style="padding-left: 24px; border-left: 3px solid transparent; transition: all 0.2s;">
                    <span class="ant-menu-title-content">
                        <span>
                            <span role="img" class="anticon" style="margin-right: 10px; font-size: 16px;">🚀</span>
                            <span class="ice-menu-collapse-hide">1hai+</span>
                        </span>
                    </span>
                </div>
            `;
            menuList.appendChild(li);

            li.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                
                const isAlreadySelected = li.classList.contains('ant-menu-submenu-selected');

                if (isAlreadySelected) {
                    // 如果已经打开，再点一下就是收起
                    this.hidePanel();
                } else {
                    // 如果没打开，就展开
                    // 1. 清除原生菜单的选中状态
                    document.querySelectorAll('.ant-menu-submenu-selected, .ant-menu-item-selected').forEach(el => {
                        el.classList.remove('ant-menu-submenu-selected', 'ant-menu-item-selected');
                    });
                    
                    // 2. 标记自己为选中
                    li.classList.add('ant-menu-submenu-selected');
                    
                    // 3. 【动态穿衣】：用 JS 动态加上绿色的高亮样式
                    const titleDiv = li.querySelector('.ant-menu-submenu-title');
                    titleDiv.style.color = '#10b981';
                    titleDiv.style.fontWeight = 'bold';
                    titleDiv.style.background = 'linear-gradient(90deg, rgba(16,185,129,0.1) 0%, transparent 100%)';
                    titleDiv.style.borderLeftColor = '#10b981';

                    this.showPanel();
                }
            });
        },

        showPanel: function() {
            // 1. 物理隐藏原生 Ant Design 的主内容区
            const contentArea = document.querySelector('.ant-layout-content');
            const mainLayout = contentArea ? contentArea.parentNode : null;
            if (contentArea) contentArea.style.display = 'none';

            // 2. 挂载或显示我们的控制中枢
            let panel = document.getElementById('tm-1hai-settings-panel');
            if (panel) {
                panel.style.display = 'flex';
                return;
            }
            if (!panel) {
                panel = document.createElement('div');
                panel.id = 'tm-1hai-settings-panel';
                // 完美融入 AntD 的布局样式，铺满剩余空间
                panel.style.cssText = "flex: auto; min-height: 0; display: flex; flex-direction: column; background: #f0f2f5; padding: 24px; overflow-y: auto; z-index: 100;";
                
                // 读取当前配置状态
                const noEnabled = window.HaiPlus.NewOrder ? window.HaiPlus.NewOrder.config.enabled : true;
                const cmConfig = window.HaiPlus.CarMove ? window.HaiPlus.CarMove.config : {targetStore:"", gonghaoPool:[], gonghaoTypeDelay:50};
                const gonghaoTypeDelay = window.HaiPlus.Utils?.clampNumber(cmConfig.gonghaoTypeDelay, 20, 300, 50) || 50;
                let tempPool = Array.isArray(cmConfig.gonghaoPool) ? [...cmConfig.gonghaoPool] : [];

                panel.innerHTML = `
                    <div style="background: #fff; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.06); padding: 30px; max-width: 900px; margin: 0 auto; width: 100%;">
                        <div style="border-bottom: 1px solid #f0f0f0; padding-bottom: 16px; margin-bottom: 24px; display: flex; align-items: center; justify-content: space-between;">
                            <h2 style="margin: 0; color: #1f2937; font-size: 20px; font-weight: bold;">⚙️ 1hai+ 配置中心</h2>
                            <span style="background: #e0f2fe; color: #0284c7; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: bold;">v6.0 稳定版</span>
                        </div>

                        <div style="margin-bottom: 30px;">
                            <div style="font-weight: bold; font-size: 16px; color: #111827; margin-bottom: 12px;">🌊 订单列表设置</div>
                            <div style="display: flex; justify-content: space-between; align-items: center; padding: 16px; border: 1px solid #e5e7eb; border-radius: 8px;">
                                <div>
                                    <div style="font-weight: bold; font-size: 14px; color: #374151;">启用全量聚合瀑布流</div>
                                    <div style="color: #6b7280; font-size: 12px; margin-top: 4px;">关闭后系统将恢复原生的分页表格模式。</div>
                                </div>
                                <label class="tm-toggle">
                                    <input type="checkbox" id="tm-no-toggle" ${noEnabled ? 'checked':''}>
                                    <span class="tm-slider"></span>
                                </label>
                            </div>
                        </div>

                        <div style="margin-bottom: 30px;">
                            <div style="font-weight: bold; font-size: 16px; color: #111827; margin-bottom: 12px;">🚗 车辆移动确认设置</div>
                            <div style="padding: 16px; border: 1px solid #e5e7eb; border-radius: 8px;">
                                <div style="margin-bottom:16px;">
                                    <label style="font-weight: 500; font-size: 14px; color: #374151;">调度目标门店</label>
                                    <div style="display:flex; gap:8px; margin-top:8px;">
                                        <select id="tm-cm-store" style="flex:1; padding:8px 12px; border:1px solid #d1d5db; border-radius:6px; font-size:14px; outline:none; cursor:pointer;">
                                            <option value="${cmConfig.targetStore}">${cmConfig.targetStore}</option>
                                        </select>
                                        <button id="tm-cm-refresh-store" class="tm-btn tm-btn-default" style="padding:8px 16px;">重新抓取</button>
                                    </div>
                                </div>
                                <div style="margin-bottom:20px;">
                                    <label style="font-weight: 500; font-size: 14px; color: #374151;">工号池 (轮询分配白名单)</label>
                                    <div style="display:flex; gap:8px; margin-top:8px;">
                                        <input id="tm-cm-gh-input" placeholder="输入工号 (按回车或点击添加)" style="flex:1; padding:8px 12px; border:1px solid #d1d5db; border-radius:6px; font-size:14px; outline:none;" />
                                        <button id="tm-cm-add-gh" class="tm-btn tm-btn-default" style="padding:8px 16px;">添加</button>
                                    </div>
                                    <div id="tm-cm-tags-pool" class="tm-tags-container" style="margin-top: 12px;"></div>
                                </div>
                                <div style="margin-bottom:20px;">
                                    <label style="font-weight: 500; font-size: 14px; color: #374151;">工号输入速度 (每字符毫秒，20-300)</label>
                                    <input id="tm-cm-type-delay" type="number" min="20" max="300" step="10" value="${gonghaoTypeDelay}" style="width:100%; box-sizing:border-box; margin-top:8px; padding:8px 12px; border:1px solid #d1d5db; border-radius:6px; font-size:14px; outline:none;" />
                                </div>
                                <button id="tm-cm-save" class="tm-btn tm-btn-primary" style="width:100%; padding: 10px;">💾 保存所有设置</button>
                            </div>
                        </div>

                        <div>
                            <div style="font-weight: bold; font-size: 16px; color: #111827; margin-bottom: 12px;">⚡ 特斯拉车辆管理</div>
                            <div style="padding: 16px; border: 1px solid #e5e7eb; border-radius: 8px;">
                                <div style="display:flex; gap:12px;">
                                    <button id="tm-tesla-scan-btn" class="tm-btn tm-btn-danger" style="flex:1; padding: 12px; font-size:14px;">1. 扫描特斯拉车辆 (耗时较长)</button>
                                    <button id="tm-tesla-dash-btn" class="tm-btn tm-btn-primary" style="flex:1; padding: 12px; font-size:14px;">2. 打开管理面板 (读取缓存)</button>
                                </div>
                                <div style="color: #6b7280; font-size: 12px; margin-top: 10px; background: #f9fafb; padding: 8px; border-radius: 6px;">
                                    提示：此操作将自动查找系统中所有的特斯拉车型，并提取车辆状态与远程控制权限。
                                </div>
                            </div>
                        </div>
                    </div>
                `;
                
                // 将面板挂载到原生布局容器内部
                if (mainLayout) mainLayout.appendChild(panel);
                else document.body.appendChild(panel);

                // --- 绑定交互事件 ---
                document.getElementById("tm-no-toggle").onchange = (e) => {
                    if (window.HaiPlus.NewOrder) window.HaiPlus.NewOrder.config.enabled = e.target.checked;
                    chrome.storage.local.set({ noEnabled: e.target.checked });
                    if (!e.target.checked && window.HaiPlus.NewOrder) window.HaiPlus.NewOrder.destroy();
                    else window.HaiPlus.Utils.showMessage("瀑布流开关已保存，请刷新查询生效", "success");
                };

                // 绑定特斯拉相关按钮
                document.getElementById('tm-tesla-scan-btn').onclick = () => { if (window.HaiPlus.Tesla) window.HaiPlus.Tesla.startFullScan(); };
                document.getElementById('tm-tesla-dash-btn').onclick = () => { if (window.HaiPlus.Tesla) window.HaiPlus.Tesla.openDashboard(); };

                if (window.HaiPlus.CarMove) window.HaiPlus.CarMove.populateStoresToSelect();
                
                document.getElementById("tm-cm-refresh-store").onclick = () => {
                    if (window.HaiPlus.CarMove) window.HaiPlus.CarMove.grabAndPopulate();
                };

                const renderTags = () => {
                    const poolDiv = document.getElementById("tm-cm-tags-pool");
                    if (!poolDiv) return;
                    poolDiv.innerHTML = "";
                    tempPool.forEach(gh => {
                        const tag = document.createElement("div");
                        tag.className = "tm-tag";
                        const text = document.createElement("span");
                        text.textContent = gh;
                        const del = document.createElement("span");
                        del.className = "tm-tag-del";
                        del.dataset.gh = gh;
                        del.textContent = "×";
                        tag.appendChild(text);
                        tag.appendChild(del);
                        poolDiv.appendChild(tag);
                    });
                    poolDiv.querySelectorAll('.tm-tag-del').forEach(btn => {
                        btn.onclick = (e) => {
                            tempPool = tempPool.filter(x => x !== e.target.getAttribute('data-gh'));
                            renderTags();
                        };
                    });
                };
                renderTags();

                const addGh = () => {
                    const input = document.getElementById("tm-cm-gh-input");
                    const val = input.value.trim();
                    if (!val) return;
                    if (tempPool.includes(val)) {
                        window.HaiPlus.Utils.showMessage("该工号已在池中", "error");
                        input.value = ""; return;
                    }
                    tempPool.push(val);
                    input.value = "";
                    renderTags();
                };
                document.getElementById("tm-cm-add-gh").onclick = addGh;
                document.getElementById("tm-cm-gh-input").onkeypress = (e) => { if (e.key === 'Enter') { e.preventDefault(); addGh(); } };

                document.getElementById("tm-cm-save").onclick = () => {
                    if (window.HaiPlus.CarMove) {
                        window.HaiPlus.CarMove.config.targetStore = document.getElementById("tm-cm-store").value.trim();
                        window.HaiPlus.CarMove.config.gonghaoPool = tempPool;
                        window.HaiPlus.CarMove.config.gonghaoTypeDelay = window.HaiPlus.Utils.clampNumber(document.getElementById("tm-cm-type-delay").value, 20, 300, 50);
                        chrome.storage.local.set({ cmConfig: window.HaiPlus.CarMove.config });
                    }
                    window.HaiPlus.Utils.showMessage("全局设置已保存", "success"); 
                };
            }
            
            panel.style.display = 'flex';
        },

        hidePanel: function() {
            const panel = document.getElementById('tm-1hai-settings-panel');
            if (panel) panel.style.display = 'none';
            
            const contentArea = document.querySelector('.ant-layout-content');
            if (contentArea) contentArea.style.display = ''; // 恢复原生业务内容

            // 【脱下衣服】：取消选中状态，并清空所有动态加上的绿色样式
            const myMenu = document.getElementById('tm-menu-1hai');
            if (myMenu) {
                myMenu.classList.remove('ant-menu-submenu-selected');
                const titleDiv = myMenu.querySelector('.ant-menu-submenu-title');
                if (titleDiv) {
                    titleDiv.style.color = ''; // 恢复默认颜色
                    titleDiv.style.fontWeight = ''; // 恢复默认字重
                    titleDiv.style.background = ''; // 移除背景渐变
                    titleDiv.style.borderLeftColor = 'transparent'; // 隐藏左侧边框
                }
            }
        }
    };

    // ================= 【路由分发中心】 =================
    function checkRoute() {
        const url = location.href.toLowerCase();
        let newRoute = "";
        
        if (url.includes("neworder")) newRoute = "neworder";
        else if (url.includes("carmove")) newRoute = "carmove";
        else if (url.includes("carpostion") || url.includes("carquery/carpostion")) newRoute = "radar"; 
        else if (url.includes("order/detail")) newRoute = "orderdetail"; 
        else if (url.includes("dashboard/index")) newRoute = "dashboard"; // 【新增：识别 Dashboard 大盘页】

        if (newRoute !== currentRoute) {
            console.log(`[1hai+] 路由切换: ${currentRoute} -> ${newRoute}`);
            
            // 卸载旧模块
            if (currentRoute === "neworder" && window.HaiPlus.NewOrder) window.HaiPlus.NewOrder.destroy();
            if (currentRoute === "carmove" && window.HaiPlus.CarMove) window.HaiPlus.CarMove.destroy();
            if (currentRoute === "radar" && window.HaiPlus.Radar) window.HaiPlus.Radar.destroy();
            if (currentRoute === "orderdetail" && window.HaiPlus.OrderDetail) window.HaiPlus.OrderDetail.destroy(); 
            if (currentRoute === "dashboard" && window.HaiPlus.Dashboard) window.HaiPlus.Dashboard.destroy(); // 【新增：卸载 Dashboard】
            
            currentRoute = newRoute;
            
            // 初始化新模块
            if (currentRoute === "neworder" && window.HaiPlus.NewOrder) window.HaiPlus.NewOrder.init();
            else if (currentRoute === "carmove" && window.HaiPlus.CarMove) window.HaiPlus.CarMove.init();
            else if (currentRoute === "radar" && window.HaiPlus.Radar) window.HaiPlus.Radar.init(); 
            else if (currentRoute === "orderdetail" && window.HaiPlus.OrderDetail) window.HaiPlus.OrderDetail.init(); 
            else if (currentRoute === "dashboard" && window.HaiPlus.Dashboard) window.HaiPlus.Dashboard.init(); // 【新增：挂载 Dashboard】
            
            // 只要发生了路由跳转，就把我们的中枢面板收起来，避免遮挡原生业务
            if (typeof HaiPlusPanel !== 'undefined') HaiPlusPanel.hidePanel();
        }
    }

    // 启动侧边栏注入与路由监听
    if (typeof HaiPlusPanel !== 'undefined') HaiPlusPanel.init();
    setInterval(checkRoute, 1000);
    setTimeout(checkRoute, 100);

    if (window.HaiPlus && window.HaiPlus.Tesla) {
        window.HaiPlus.Tesla.init();
    }

})();
