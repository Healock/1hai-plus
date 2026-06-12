window.HaiPlus = window.HaiPlus || {};

window.HaiPlus.Utils = {
    sleep: (ms) => new Promise(r => setTimeout(r, ms)),

    escapeHTML: function(value) {
        return String(value ?? '').replace(/[&<>"']/g, ch => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        }[ch]));
    },

    clampNumber: function(value, min, max, fallback) {
        const num = Number(value);
        if (!Number.isFinite(num)) return fallback;
        return Math.min(max, Math.max(min, num));
    },
    
    forceClick: (el) => {
        if (!el) return;
        ["pointerdown", "mousedown", "mouseup", "click"].forEach(e => el.dispatchEvent(new MouseEvent(e, { bubbles: true, cancelable: true, view: window })));
    },
    
    msgTimer: null,
    
    showMessage: function(text, type = 'loading') {
        let wrapper = document.getElementById("tm-message-wrapper");
        if (!wrapper && document.body) {
            wrapper = document.createElement("div");
            wrapper.id = "tm-message-wrapper";
            document.body.appendChild(wrapper);
        }
        if (!wrapper) return;

        let iconSvg = '';
        if (type === 'success') {
            iconSvg = `<span style="color:#52c41a; font-size:16px; display:flex; align-items:center;"><svg viewBox="64 64 896 896" width="1em" height="1em" fill="currentColor"><path d="M512 64C264.6 64 64 264.6 64 512s200.6 448 448 448 448-200.6 448-448S759.4 64 512 64zm193.5 301.7l-210.6 292a31.8 31.8 0 01-51.7 4.8L318.3 522a32 32 0 0111.4-46.1l26.1-15a31.9 31.9 0 0142.3 8l74.9 94.3 167.3-231.8a32 32 0 0144.3-5.3l25 18.2a31.9 31.9 0 014.9 44.8z"></path></svg></span>`;
        } else if (type === 'error') {
            iconSvg = `<span style="color:#ff4d4f; font-size:16px; display:flex; align-items:center;"><svg viewBox="64 64 896 896" width="1em" height="1em" fill="currentColor"><path d="M512 64C264.6 64 64 264.6 64 512s200.6 448 448 448 448-200.6 448-448S759.4 64 512 64zm165.4 618.2l-66-.3L512 563.4l-99.3 118.4-66.1.3c-4.4 0-8-3.5-8-8 0-1.9.7-3.7 1.9-5.2l130.1-155L340.5 359a8.32 8.32 0 01-1.9-5.2c0-4.4 3.6-8 8-8l66.1.3L512 464.6l99.3-118.4 66-.3c4.4 0 8 3.5 8 8 0 1.9-.7 3.7-1.9 5.2L553.5 514l130 155c1.2 1.5 1.9 3.3 1.9 5.2 0 4.4-3.6 8-8 8z"></path></svg></span>`;
        } else {
            iconSvg = `<span style="color:#1677ff; font-size:16px; display:flex; align-items:center;" class="tm-spin"><svg viewBox="0 0 1024 1024" width="1em" height="1em" fill="currentColor"><path d="M988 548c-19.9 0-36-16.1-36-36 0-59.4-11.6-117-34.6-171.3a440.45 440.45 0 00-94.3-139.9 437.71 437.71 0 00-139.9-94.3C629 83.6 571.4 72 512 72c-19.9 0-36-16.1-36-36s16.1-36 36-36c69.1 0 136.2 13.5 199.3 40.3C772.3 66 827 103 874 150c47 47 83.9 101.8 109.7 162.7 26.7 63.1 40.2 130.2 40.2 199.3.1 19.9-16 36-35.9 36z"></path></svg></span>`;
        }
        
        wrapper.innerHTML = `<div class="tm-message-notice"><div class="tm-message-notice-content"><div style="display:flex; align-items:center; gap:8px; color:rgba(0,0,0,0.88); font-size:14px;">${iconSvg}<span style="font-weight: 500;">${text}</span></div></div></div>`;
        wrapper.classList.add("tm-show");
        
        if (this.msgTimer) clearTimeout(this.msgTimer);
        // 成功和报错都会在3秒后自动消失
        if (type === 'success' || type === 'error') {
            this.msgTimer = setTimeout(() => wrapper.classList.remove("tm-show"), 3000);
        }
    },

    toggleMask: function(show, text = "处理中...") {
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
    },

    switchToPage: async function(n) {
        const activeLi = document.querySelector('.ant-pagination-item-active');
        if (activeLi && activeLi.getAttribute('title') === String(n)) return true;

        const targetLi = document.querySelector(`.ant-pagination-item-${n}`);
        if (targetLi) {
            this.forceClick(targetLi.querySelector('a') || targetLi);
            let timeout = 60; // 增加循环次数，保证总容错时间
            while(timeout > 0) {
                const check = document.querySelector('.ant-pagination-item-active');
                if (check && check.getAttribute('title') === String(n)) {
                    // 【极速优化】：DOM变化后只需极短时间给React响应即可
                    await this.sleep(50); 
                    return true;
                }
                // 【极速优化】：从 200ms 降至 50ms，大幅提高侦测频率
                await this.sleep(50); 
                timeout--;
            }
        }
        return false;
    }
};
