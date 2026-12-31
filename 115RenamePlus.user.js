// ==UserScript==
// @name                115RenamePlus
// @namespace           https://github.com/Oissp/115RenamePlus/
// @version             0.12.1-beta.31
// @updateURL           https://raw.githubusercontent.com/Oissp/115RenamePlus/master/115RenamePlus.user.js
// @downloadURL         https://raw.githubusercontent.com/Oissp/115RenamePlus/master/115RenamePlus.user.js
// @description         根据现有的文件名<番号>查询并修改文件名
// @author              db117, FAN0926, LSD08KM
// @license             MIT
// @match               https://115.com/*
// @match               https://web.115.com/*
// @require             https://cdn.jsdelivr.net/npm/jquery@3.6.0/dist/jquery.min.js
// @grant               GM_notification
// @grant               GM_xmlhttpRequest
// @grant               GM_getValue
// @grant               GM_setValue
// @grant               unsafeWindow
// @connect             webapi.115.com
// @connect             javdb.com
// @connect             www.javbus.com
// @connect             javbus.com
// @connect             adult.contents.fc2.com
// @connect             javmeta.checkfact.net
// ==/UserScript==

(function () {
    'use strict';

    // 按钮图标（共用）
    const ICON_BUS  = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f97316" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>';
    const ICON_DB   = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 9h6M9 12h6M9 15h3"/></svg>';
    const ICON_FC2  = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#a855f7" stroke-width="2"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>';
    const ICON_TAG  = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.5"/></svg>';
    const ICON_DUP = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#e11d48" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
    const ICON_CLEAN = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z"/></svg>';
    const ICON_SELF = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0ea5e9" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="7" rx="2"/><rect x="2" y="14" width="20" height="7" rx="2"/><path d="M6 6.5h.01M6 17.5h.01"/></svg>';
    // 悬浮按钮主图标
    const RENAME_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>';
    // 悬浮按钮样式
    const FLOAT_STYLE = `
        [data-rp-float]{position:fixed;right:20px;bottom:80px;z-index:2147483647;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;-webkit-user-select:none;user-select:none}
        html body [data-rp-float-toggle]{display:flex!important;align-items:center!important;gap:8px!important;padding:10px 18px!important;border:none!important;border-radius:999px!important;cursor:grab;background:linear-gradient(135deg,#2563eb,#7c3aed)!important;color:#fff!important;font-size:14px!important;font-weight:600!important;line-height:1!important;box-shadow:0 4px 16px rgba(37,99,235,.35)!important;transition:transform .15s,box-shadow .15s,background .15s}
        html body [data-rp-float-toggle].rp-dragging{cursor:grabbing!important}
        html body [data-rp-float-toggle]:hover{transform:translateY(-2px)!important;box-shadow:0 6px 22px rgba(37,99,235,.5)!important}
        html body [data-rp-float-toggle].rp-active{background:linear-gradient(135deg,#f97316,#ef4444)!important;box-shadow:0 4px 16px rgba(249,115,22,.4)!important}
        html body [data-rp-float-toggle].rp-active:hover{box-shadow:0 6px 22px rgba(249,115,22,.5)!important}
        html body [data-rp-float-count]{min-width:20px!important;height:20px!important;padding:0 5px!important;border-radius:10px!important;background:rgba(255,255,255,.25)!important;display:inline-flex;align-items:center!important;justify-content:center!important;font-size:12px!important;font-weight:600!important}
        [data-rp-float-menu]{position:absolute;right:0;bottom:calc(100% + 12px);min-width:230px;background:#fff;border:1px solid #e5e7eb;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.15);padding:6px;display:none}
        [data-rp-float-menu].rp-open{display:block}
        html body [data-rp-float-item]{display:flex!important;align-items:center!important;gap:10px!important;width:100%!important;padding:9px 12px!important;border:none!important;background:transparent!important;border-radius:8px!important;cursor:pointer!important;text-align:left!important;transition:background .12s}
        html body [data-rp-float-item]:hover{background:#f3f4f6!important}
        html body [data-rp-float-item] .rp-item-title{font-size:14px;font-weight:600;color:#111827}
        html body [data-rp-float-item] .rp-item-desc{font-size:12px;color:#6b7280;margin-top:2px}
    `;

    // 悬浮按钮位置存储键
    const FLOAT_POS_KEY = '115renameplus_float_pos';
    // 悬浮按钮实例清理函数（避免 SPA 重建时 document 监听器累积）
    let floatDragCleanup = null;
    // 列表刷新去抖定时器（批量改名时只刷新一次）
    let refreshTimer = null;

    /**
     * 添加按钮的定时任务
     */
    setInterval(buttonInterval, 1000);

    // 安全 HTML 解析：使用 DOMParser 避免浏览器自动加载图片等资源
    const parser = new DOMParser();
    function parseHTML(html) {
        const doc = parser.parseFromString(html, 'text/html');
        return $(doc.body);
    }

    // javbus
    let javbusBase = "https://www.javbus.com/";
    let javbusSearch = javbusBase + "search/";
    let javbusUncensoredSearch = javbusBase + "uncensored/search/";

    let Fc2Search = "https://adult.contents.fc2.com/article/";

    let javdbBase = "https://javdb.com";
    let javdbSearch = javdbBase + "/search?q=";

    // JavMeta 查询接口（服务端缓存 JavDB 数据，避免批量改名时被封 IP）
    let javmetaBase = "https://javmeta.checkfact.net";

    /**
     * 检测是否为新版UI
     */
    function isNewUI() {
        // URL路径检测（更可靠）
        if (/\/storage\/netdisk/.test(location.href)) return true;
        // 兜底：DOM特征检测
        return document.querySelector('.file-list-item') !== null &&
               document.querySelector('iframe[rel="wangpan"]') === null;
    }

    /**
     * 从 React Fiber 中提取文件数据（新版UI专用，比 localStorage 更可靠）
     */
    function getReactFiberKey(el) {
        return Object.keys(el).find(k => k.startsWith('__reactFiber'));
    }

    function getFileDataFromElement(el) {
        if (!el) return null;
        const fiberKey = getReactFiberKey(el);
        if (fiberKey) {
            const fiber = el[fiberKey];
            // 优先从 child 获取（未选中状态）
            let fileData = fiber?.child?.memoizedProps?.file;
            // 选中后 fiber 结构变化，数据移到 parent (return) 上
            if (!fileData) {
                fileData = fiber?.return?.memoizedProps?.file;
            }
            // 兜底：向上遍历最多 5 层 parent
            if (!fileData) {
                let current = fiber?.return;
                for (let i = 0; i < 5 && current; i++) {
                    if (current.memoizedProps?.file) {
                        fileData = current.memoizedProps.file;
                        break;
                    }
                    current = current.return;
                }
            }
            return fileData || null;
        }
        return null;
    }

    /**
     * 从 localStorage 获取文件列表数据
     */
    function getFileListFromStorage() {
        try {
            const fileListPersist = localStorage.getItem('115life_file_list_persist');
            if (!fileListPersist) return null;
            const parsed = JSON.parse(fileListPersist);
            return parsed.state?.files || null;
        } catch (e) {
            console.log('获取文件列表失败:', e);
            return null;
        }
    }

    /**
     * 通过 API 获取当前目录的文件列表（新版UI专用，支持分页）
     */
    async function fetchFileListByAPI(cid, extraQuery) {
        const PAGE_SIZE = 115;
        let allFiles = [];
        let offset = 0;

        while (true) {
            const apiUrl = 'https://webapi.115.com/files?aid=1&cid=' + cid + '&offset=' + offset + '&limit=' + PAGE_SIZE + '&type=0&show_dir=1&fc_mix=1&natsort=1&format=json' + (extraQuery ? '&' + extraQuery : '');

            const data = await new Promise((resolve) => {
                GM_xmlhttpRequest({
                    method: 'GET',
                    url: apiUrl,
                    headers: {
                        'Origin': 'https://115.com',
                        'Referer': 'https://115.com/'
                    },
                    withCredentials: true,
                    onload: function(response) {
                        try {
                            const parsed = JSON.parse(response.responseText);
                            if (parsed.state) resolve(parsed);
                            else resolve(null);
                        } catch (e) { resolve(null); }
                    },
                    onerror: () => resolve(null)
                });
            });

            if (!data || !data.data) break;

            allFiles = allFiles.concat(data.data);
            // 最后一页或已拿完
            if (data.data.length < PAGE_SIZE) break;
            offset += PAGE_SIZE;
        }

        return allFiles.length > 0 ? allFiles : null;
    }

    /**
     * 获取当前目录 cid
     */
    function getCurrentCid() {
        const url = new URL(window.location.href);
        return url.searchParams.get('cid') || '0';
    }

    /**
     * 添加按钮定时任务（统一由悬浮按钮入口触发）
     */
    function buttonInterval() {
        updateFloatingButton();
    }

    /**
     * 检测是否处于文件管理页面
     */
    function isOnFilePage() {
        if (/\/storage\/netdisk/.test(location.href)) return true;
        return document.querySelector('.file-list-item') !== null
            || document.querySelector('iframe[rel="wangpan"]') !== null;
    }

    /**
     * 获取当前已选中的文件数量（兼容新旧UI）
     */
    function getSelectedCount() {
        // 旧版UI：从 iframe 中统计
        if (!isNewUI()) {
            try {
                return $("iframe[rel='wangpan']").contents().find("li.selected").length;
            } catch (e) {
                return 0;
            }
        }
        // 新版UI：统计选中项（去重）
        const items = new Set();
        document.querySelectorAll(
            '.file-list-item input[type="checkbox"]:checked,' +
            '.file-list-item [aria-checked="true"],' +
            '.file-list-item.checked,' +
            '.file-list-item.selected'
        ).forEach(el => {
            const item = el.closest?.('.file-list-item');
            if (item) items.add(item);
        });
        return items.size;
    }

    /**
     * 创建悬浮按钮（独立入口，不与115已有菜单融合）
     */
    function createFloatingButton() {
        // 清理旧实例的监听器与旧节点，避免重复创建时累积
        if (typeof floatDragCleanup === 'function') floatDragCleanup();
        const oldWrap = document.querySelector('[data-rp-float]');
        if (oldWrap) oldWrap.remove();

        // 注入样式
        if (!document.getElementById('rp-float-style')) {
            const style = document.createElement('style');
            style.id = 'rp-float-style';
            style.textContent = FLOAT_STYLE;
            document.head.appendChild(style);
        }

        const wrap = document.createElement('div');
        wrap.setAttribute('data-rp-float', 'true');
        wrap.style.display = 'none';

        // 下拉菜单
        const menu = document.createElement('div');
        menu.setAttribute('data-rp-float-menu', 'true');

        const mkItem = (title, desc, icon, onClick) => {
            const item = document.createElement('button');
            item.setAttribute('data-rp-float-item', 'true');
            item.innerHTML = `${icon}<span><span class="rp-item-title">${title}</span><br><span class="rp-item-desc">${desc}</span></span>`;
            item.addEventListener('click', function(e) {
                e.stopPropagation();
                menu.classList.remove('rp-open');
                onClick();
            });
            return item;
        };
        const makeDivider = () => {
            const div = document.createElement('div');
            div.style.cssText = 'height:1px;background:#e5e7eb;margin:4px 0;';
            return div;
        };

        menu.appendChild(mkItem('清理前缀', '移除文件名开头的引流站域名前缀', ICON_CLEAN, cleanPrefixAction));
        menu.appendChild(mkItem('查重', '扫描当前目录：完全重复的文件 + 同番号多版本', ICON_DUP, dupCheckAction));
        menu.appendChild(makeDivider());
        menu.appendChild(mkItem('JavBus', '通过 JavBus 查询并改名', ICON_BUS, () => floatMenuAction(renameJavbus, 'javbus')));
        menu.appendChild(mkItem('JavDB', '通过 JavDB 查询并改名', ICON_DB, () => floatMenuAction(renameJavdb, 'javdb')));
        menu.appendChild(mkItem('JavMeta', '通过 JavMeta 查询并改名', ICON_SELF, () => floatMenuAction(renameJavmeta, 'javmeta')));
        menu.appendChild(mkItem('FC2', '通过 FC2 查询并改名', ICON_FC2, () => floatMenuAction(renameFc2, 'fc2')));
        menu.appendChild(makeDivider());
        menu.appendChild(mkItem('添加标签', '从 JavMeta 查番号，用女演员名给文件打标签', ICON_TAG, tagByActorAction));

        // 主按钮
        const toggle = document.createElement('button');
        toggle.setAttribute('data-rp-float-toggle', 'true');
        toggle.innerHTML = RENAME_ICON + '<span>改名</span><span data-rp-float-count>0</span>';

        // 拖动定位状态
        let isDragging = false;
        let dragMoved = false;
        let startX = 0, startY = 0;
        let startLeft = 0, startTop = 0;
        let dragMaxLeft = 0, dragMaxTop = 0;

        toggle.addEventListener('click', function(e) {
            e.stopPropagation();
            // 拖动结束后的 click 不展开菜单
            if (dragMoved) {
                dragMoved = false;
                return;
            }
            // 展开前根据按钮位置调整菜单方向，避免菜单超出屏幕
            if (!menu.classList.contains('rp-open')) {
                positionFloatMenu();
            }
            menu.classList.toggle('rp-open');
        });

        wrap.appendChild(menu);
        wrap.appendChild(toggle);
        document.body.appendChild(wrap);

        // 点击空白处或按 Esc 关闭菜单
        function onClickOutside(e) {
            if (!wrap.contains(e.target)) menu.classList.remove('rp-open');
        }
        function onKeyDown(e) {
            if (e.key === 'Escape') menu.classList.remove('rp-open');
        }

        // 按住主按钮拖动定位
        toggle.addEventListener('mousedown', function(e) {
            if (e.button !== 0) return; // 仅左键
            e.preventDefault();
            isDragging = true;
            dragMoved = false;
            startX = e.clientX;
            startY = e.clientY;
            const rect = wrap.getBoundingClientRect();
            startLeft = rect.left;
            startTop = rect.top;
            // 缓存边界尺寸，避免拖动时反复读取触发 reflow
            dragMaxLeft = Math.max(0, window.innerWidth - (wrap.offsetWidth || 140));
            dragMaxTop = Math.max(0, window.innerHeight - (wrap.offsetHeight || 48));
            toggle.classList.add('rp-dragging');
            // 拖动时收起菜单
            menu.classList.remove('rp-open');
        });

        function onMouseMove(e) {
            if (!isDragging) return;
            // 左键已松开（可能在窗口外释放导致 mouseup 丢失），结束拖动
            if (!(e.buttons & 1)) {
                isDragging = false;
                toggle.classList.remove('rp-dragging');
                if (dragMoved) {
                    dragMoved = false;
                    saveFloatPosition(Math.round(parseFloat(wrap.style.left)), Math.round(parseFloat(wrap.style.top)));
                }
                return;
            }
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            if (!dragMoved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
                dragMoved = true;
            }
            if (dragMoved) {
                const pos = clampFloatPos(wrap, startLeft + dx, startTop + dy, dragMaxLeft, dragMaxTop);
                wrap.style.left = pos.left + 'px';
                wrap.style.top = pos.top + 'px';
                wrap.style.right = 'auto';
                wrap.style.bottom = 'auto';
            }
        }

        function onMouseUp() {
            if (!isDragging) return;
            isDragging = false;
            toggle.classList.remove('rp-dragging');
            if (dragMoved) {
                saveFloatPosition(Math.round(parseFloat(wrap.style.left)), Math.round(parseFloat(wrap.style.top)));
            }
        }

        document.addEventListener('click', onClickOutside);
        document.addEventListener('keydown', onKeyDown);
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);

        // 记录清理函数，重复创建时先移除旧监听器
        floatDragCleanup = function() {
            document.removeEventListener('click', onClickOutside);
            document.removeEventListener('keydown', onKeyDown);
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
        };
    }

    /**
     * 读取保存的悬浮按钮位置（GM 存储为主，兼容旧版 localStorage）
     */
    function getFloatPosition() {
        try {
            const pos = GM_getValue(FLOAT_POS_KEY, null);
            if (pos && typeof pos.left === 'number' && typeof pos.top === 'number') return pos;
        } catch (e) {}
        try {
            const raw = localStorage.getItem(FLOAT_POS_KEY);
            if (raw) {
                const pos = JSON.parse(raw);
                if (typeof pos.left === 'number' && typeof pos.top === 'number') return pos;
            }
        } catch (e) {}
        return null;
    }

    /**
     * 保存悬浮按钮位置（GM 存储跨 115.com 与 web.115.com 共享）
     */
    function saveFloatPosition(left, top) {
        try {
            GM_setValue(FLOAT_POS_KEY, { left, top });
            return;
        } catch (e) {}
        try {
            localStorage.setItem(FLOAT_POS_KEY, JSON.stringify({ left, top }));
        } catch (e) {}
    }

    /**
     * 计算边界内的悬浮按钮位置（下界 0，上界按按钮实际尺寸钳制）
     */
    function clampFloatPos(wrap, left, top, maxLeft, maxTop) {
        if (typeof maxLeft !== 'number') maxLeft = Math.max(0, window.innerWidth - (wrap.offsetWidth || 140));
        if (typeof maxTop !== 'number') maxTop = Math.max(0, window.innerHeight - (wrap.offsetHeight || 48));
        return {
            left: Math.max(0, Math.min(left, maxLeft)),
            top: Math.max(0, Math.min(top, maxTop))
        };
    }

    /**
     * 应用悬浮按钮位置（带边界限制）
     */
    function applyFloatPosition(wrap, left, top) {
        const pos = clampFloatPos(wrap, left, top);
        wrap.style.left = pos.left + 'px';
        wrap.style.top = pos.top + 'px';
        wrap.style.right = 'auto';
        wrap.style.bottom = 'auto';
    }

    /**
     * 根据按钮当前位置调整菜单弹出方向，避免菜单超出屏幕
     */
    function positionFloatMenu() {
        const wrap = document.querySelector('[data-rp-float]');
        const menu = wrap?.querySelector('[data-rp-float-menu]');
        if (!wrap || !menu) return;
        const rect = wrap.getBoundingClientRect();
        const menuW = menu.offsetWidth || 230;
        // 垂直：下方空间更足或上方不足时向下展开，否则保持默认向上
        const spaceAbove = rect.top;
        const spaceBelow = window.innerHeight - rect.bottom;
        if (spaceBelow >= spaceAbove) {
            menu.style.top = 'calc(100% + 12px)';
            menu.style.bottom = 'auto';
        } else {
            menu.style.top = 'auto';
            menu.style.bottom = 'calc(100% + 12px)';
        }
        // 水平：左侧空间不足时改为左对齐，避免菜单向左溢出屏幕
        if (rect.left < menuW + 12) {
            menu.style.left = '0';
            menu.style.right = 'auto';
        } else {
            menu.style.left = 'auto';
            menu.style.right = '0';
        }
    }

    /**
     * 更新悬浮按钮（显示/隐藏、选中数量）
     */
    function updateFloatingButton() {
        let wrap = document.querySelector('[data-rp-float]');
        if (!wrap) {
            if (!isOnFilePage()) return;
            createFloatingButton();
            wrap = document.querySelector('[data-rp-float]');
            if (!wrap) return;
        }

        // 不在文件页时隐藏
        if (!isOnFilePage()) {
            wrap.style.display = 'none';
            return;
        }
        wrap.style.display = 'block';

        // 按钮首次显示后恢复保存的位置（此时尺寸真实，钳制才准确）
        if (wrap.getAttribute('data-rp-float-restored') !== 'true') {
            wrap.setAttribute('data-rp-float-restored', 'true');
            const savedPos = getFloatPosition();
            if (savedPos) {
                applyFloatPosition(wrap, savedPos.left, savedPos.top);
            }
        }

        // 更新选中数量徽标
        const count = getSelectedCount();
        const badge = wrap.querySelector('[data-rp-float-count]');
        if (badge) {
            badge.textContent = count;
            badge.style.display = count > 0 ? 'inline-flex' : 'none';
        }
        // 主按钮选中状态高亮
        const toggle = wrap.querySelector('[data-rp-float-toggle]');
        if (toggle) toggle.classList.toggle('rp-active', count > 0);
    }

    /**
     * 悬浮按钮菜单触发改名（自动适配新旧UI）
     */
    async function floatMenuAction(call, site) {
        // 改名前的同番号提示：目录里已有同番号的其它版本时先提醒（失败不影响改名）
        try { await warnSameCodeBeforeRename(); } catch (e) {}
        if (isNewUI()) {
            renameFromTopBar(call, site, true);
        } else {
            rename(call, site, true);
        }
    }

    /**
     * 清理选中文件名的引流站前缀（自动适配新旧UI，不查询外部数据库）
     */
    function cleanPrefixAction() {
        if (isNewUI()) {
            cleanPrefixFromSelected();
        } else {
            cleanPrefixOldUI();
        }
    }

    /**
     * 新版UI：清理选中文件名的引流站域名前缀，若文件名发生变化则直接改名
     */
    function cleanPrefixFromSelected() {
        const selectors = [
            '.file-list-item input[type="checkbox"]:checked',
            '.file-list-item [aria-checked="true"]',
            '.file-list-item.checked',
            '.file-list-item.selected'
        ];
        const selectedEls = new Set();
        selectors.forEach(sel => {
            document.querySelectorAll(sel).forEach(el => {
                const item = el.closest?.('.file-list-item');
                if (item) selectedEls.add(item);
            });
        });

        if (selectedEls.size === 0) {
            GM_notification(getDetails('', '请先选择文件'));
            return;
        }

        let cleanedCount = 0;
        for (const item of selectedEls) {
            const fileData = getFileDataFromElement(item);
            if (!fileData) continue;

            const fid = fileData.fid || fileData.cid;
            if (!fid) continue;

            // 拆分扩展名，只对主名清理前缀
            let file_name = fileData.n;
            const isFolder = fileData.ico === 0;
            let suffix = '';
            if (!isFolder && file_name) {
                const lastDot = file_name.lastIndexOf('.');
                if (lastDot !== -1) {
                    suffix = file_name.substring(lastDot);
                    file_name = file_name.substring(0, lastDot);
                }
            }

            const cleaned = cleanDomainPrefix(file_name);
            if (!cleaned || cleaned === file_name) continue; // 无前缀可清或清理后为空

            send_115(fid, cleaned + suffix, fileData.n);
            cleanedCount++;
        }

        if (cleanedCount === 0) {
            GM_notification(getDetails('', '所选文件没有引流站前缀'));
        }
    }

    /**
     * 旧版UI：清理选中文件名的引流站域名前缀，若文件名发生变化则直接改名
     */
    function cleanPrefixOldUI() {
        let list = $("iframe[rel='wangpan']").contents().find("li.selected");
        if (list.length === 0) {
            GM_notification(getDetails('', '请先选择文件'));
            return;
        }

        let cleanedCount = 0;
        list.each(function(index, v) {
            let $item = $(v);
            let file_name = $item.attr("title");
            if (!file_name) return;
            let file_type = $item.attr("file_type");

            let fid;
            let suffix = '';
            if (file_type === "0") {
                // 文件夹
                fid = $item.attr("cate_id");
            } else {
                // 文件
                fid = $item.attr("file_id");
                let lastIndexOf = file_name.lastIndexOf('.');
                if (lastIndexOf !== -1) {
                    suffix = file_name.substring(lastIndexOf);
                    file_name = file_name.substring(0, lastIndexOf);
                }
            }
            if (!fid) return;

            const cleaned = cleanDomainPrefix(file_name);
            if (!cleaned || cleaned === file_name) return; // 无前缀可清或清理后为空

            send_115(fid, cleaned + suffix, $item.attr("title"));
            cleanedCount++;
        });

        if (cleanedCount === 0) {
            GM_notification(getDetails('', '所选文件没有引流站前缀'));
        }
    }

    /**
     * 从顶部操作栏触发改名
     */
    async function renameFromTopBar(call, site, ifAddDate) {
        // 多种方式获取选中文件项（覆盖不同状态的115页面）
        const selectors = [
            '.file-list-item input[type="checkbox"]:checked',
            '.file-list-item [aria-checked="true"]',
            '.file-list-item.checked',
            '.file-list-item.selected'
        ];
        const selectedEls = new Set();
        selectors.forEach(sel => {
            document.querySelectorAll(sel).forEach(el => {
                const item = el.closest?.('.file-list-item');
                if (item) selectedEls.add(item);
            });
        });

        let processedCount = 0;

        for (const item of selectedEls) {
            // 优先使用 React Fiber 提取文件数据
            const fileData = getFileDataFromElement(item);
            const fileName = fileData?.n
                || item.querySelector('.file-name-responsive')?.getAttribute('title')
                || item.querySelector('.file-name-responsive')?.innerText;
            if (!fileName) continue;

            if (fileData?.fid) {
                // 有 React Fiber 数据，直接用
                await renameFromData(fileData, call, site, ifAddDate);
            } else {
                // 回退：通过文件名 API 查找
                await renameFromHoverMenuByFileName(fileName, call, site, ifAddDate);
            }
            processedCount++;
        }

        if (processedCount === 0) {
            console.log('[115RenamePlus] 没有选中的文件');
            GM_notification(getDetails('', '请先选择文件'));
        }
    }

    /**
     * 按查询源解析番号
     * FC2 源一律按 FC2 解析；其余源遇到文件名里带 FC2 的也按 FC2 解析
     * （文件名前面可能有域名前缀，如 HHD800.COM@FC2-PPV-xxxxxx），否则走通用解析
     * @param file_name 去掉后缀的文件名
     * @param site      查询源（fc2 / javbus / javdb / javmeta）
     * @returns {{fh:string, part:string, fc2C:boolean, fhQuery?:string}|false} 解析结果，未识别到番号返回 false
     */
    function extractVideoCode(file_name, site) {
        // 「FC + 5~8 位数字」的简写（FC4871181）也要认出来——它不含 `FC2` 字样，
        // 只测 /FC2/ 会漏到通用正则里，被啃成 `FC-487118`（一个不存在的番号）。
        if (site === 'fc2' || /FC2(?:[-_ ]?PPV)?/i.test(file_name) ||
            /(?:^|[^A-Z0-9])FC[\-_ ]?\d{5,8}/i.test(file_name)) {
            return getVideoCode(file_name, 'fc2');
        }
        return getVideoCode(file_name);
    }

    /**
     * 直接从 React Fiber 数据触发改名（无需 API 调用，最快路径）
     */
    function renameFromData(fileData, call, site, ifAddDate) {
        const fid = fileData.fid || fileData.cid;
        let file_name = fileData.n;
        const isFolder = fileData.ico === 0;

        let suffix;
        if (!isFolder && file_name) {
            const lastDot = file_name.lastIndexOf('.');
            if (lastDot !== -1) {
                suffix = file_name.substring(lastDot);
                file_name = file_name.substring(0, lastDot);
            }
        }

        if (!fid || !file_name) return;

        const VideoCode = extractVideoCode(file_name, site);

        if (VideoCode && VideoCode.fh) {
            const ifChineseCaptions = VideoCode.fc2C ? true : checkifChineseCaptions(VideoCode.fh, file_name);
            call(fid, VideoCode.fh, suffix, ifChineseCaptions, VideoCode.part, ifAddDate, VideoCode.fhQuery);
        } else {
            console.log('[115RenamePlus] 未识别到番号:', file_name);
            GM_notification(getDetails(file_name, '未识别到番号'));
        }
    }

    /**
     * 从hover菜单触发改名（通过文件名匹配，使用 API 获取正确的 fid）
     */
    async function renameFromHoverMenuByFileName(fileName, call, site, ifAddDate) {
        console.log('[115RenamePlus] 改名: ' + fileName);

        // 获取当前目录 cid
        const currentCid = getCurrentCid();

        // 通过 API 获取文件列表
        const fileList = await fetchFileListByAPI(currentCid);
        if (!fileList || fileList.length === 0) {
            GM_notification(getDetails(fileName, '无法获取文件数据'));
            return;
        }

        // 用文件名匹配找到对应的文件
        const fileData = fileList.find(f => f.n === fileName);
        if (!fileData) {
            console.log('[115RenamePlus] 未找到匹配文件:', fileName);
            GM_notification(getDetails(fileName, '未找到文件'));
            return;
        }

        // 文件ID - 注意：文件用 fid 或 cid，文件夹用 cid
        const fid = fileData.fid || fileData.cid;

        // 文件名
        let file_name = fileData.n;
        // 是否是文件夹（ico=0 表示文件夹）
        const isFolder = fileData.ico === 0;

        // 后缀名
        let suffix;
        if (!isFolder) {
            const lastDot = file_name.lastIndexOf('.');
            if (lastDot !== -1) {
                suffix = file_name.substring(lastDot);
                file_name = file_name.substring(0, lastDot);
            }
        }

        if (fid && file_name) {
            const VideoCode = extractVideoCode(file_name, site);

            if (VideoCode && VideoCode.fh) {
                const ifChineseCaptions = VideoCode.fc2C ? true : checkifChineseCaptions(VideoCode.fh, file_name);
                call(fid, VideoCode.fh, suffix, ifChineseCaptions, VideoCode.part, ifAddDate, VideoCode.fhQuery);
            } else {
                console.log('[115RenamePlus] 未识别到番号:', file_name);
                GM_notification(getDetails(file_name, '未识别到番号'));
            }
        }
    }

    /**
     * 执行改名方法
     * @param call       回调函数
     * @param site       网站
     * @param ifAddDate  是否添加时间
     */
    function rename(call, site, ifAddDate) {
        if (isNewUI()) {
            renameNewUI(call, site, ifAddDate);
        } else {
            renameOldUI(call, site, ifAddDate);
        }
    }

    /**
     * 新版UI改名方法
     */
    function renameNewUI(call, site, ifAddDate) {
        const selectedItems = document.querySelectorAll('.file-list-item');
        let hasProcessed = false;

        selectedItems.forEach(function(item) {
            const checkbox = item.querySelector('input[type=checkbox]');
            if (!checkbox || !checkbox.checked) return;

            // 优先使用 React Fiber 提取文件数据
            const fileData = getFileDataFromElement(item);
            if (fileData && fileData.fid) {
                renameFromData(fileData, call, site, ifAddDate);
                hasProcessed = true;
                return;
            }

            // 回退：从 localStorage 获取
            const dataList = getFileListFromStorage();
            if (dataList) {
                const dataIndex = item.getAttribute('data-index');
                if (dataIndex !== null) {
                    const lf = dataList[parseInt(dataIndex)];
                    if (lf) {
                        renameFromData(lf, call, site, ifAddDate);
                        hasProcessed = true;
                        return;
                    }
                }
            }

            // 最终回退：通过文件名 + API
            const nameEl = item.querySelector('.file-name-responsive');
            const fileName = nameEl?.getAttribute('title') || nameEl?.innerText;
            if (fileName) {
                renameFromHoverMenuByFileName(fileName, call, site, ifAddDate);
                hasProcessed = true;
            }
        });

        if (!hasProcessed) {
            console.log('无法获取文件数据');
            GM_notification(getDetails('', '无法获取文件数据'));
        }
    }

    /**
     * 旧版UI改名方法（保留兼容）
     */
    function renameOldUI(call, site, ifAddDate) {
        // 获取所有已选择的文件
        let list = $("iframe[rel='wangpan']")
            .contents()
            .find("li.selected")
            .each(function (index, v) {
                let $item = $(v);
                // 原文件名称
                let file_name = $item.attr("title");
                // 文件类型
                let file_type = $item.attr("file_type");

                // 文件id
                let fid;
                // 后缀名
                let suffix;
                if (file_type === "0") {
                    // 文件夹
                    fid = $item.attr("cate_id");
                } else {
                    // 文件
                    fid = $item.attr("file_id");
                    // 处理后缀
                    let lastIndexOf = file_name.lastIndexOf('.');
                    if (lastIndexOf !== -1) {
                        suffix = file_name.substring(lastIndexOf, file_name.length);
                        file_name = file_name.substring(0, lastIndexOf);
                    }
                }
                if (fid && file_name) {
                    const VideoCode = extractVideoCode(file_name, site);
                    if (VideoCode && VideoCode.fh) {
                        // 优先使用 FC2-C 标记，如果没有则用常规检查
                        let ifChineseCaptions = VideoCode.fc2C ? true : checkifChineseCaptions(VideoCode.fh, file_name);
                        // 执行查询
                        call(fid, VideoCode.fh, suffix, ifChineseCaptions, VideoCode.part, ifAddDate, VideoCode.fhQuery);
                    }
                }
            });
    }
    /**
     * 通过 Javbus 进行查询
     * 请求 Javbus，并请求115进行改名
     * @param fid               文件id
     * @param fh                番号
     * @param suffix            后缀
     * @param ifChineseCaptions 是否有中文字幕
     * @param part              视频分段
     * @param ifAddDate         是否添加时间
     * @param searchUrl         请求地址
     */
    function renameJavbus(fid, fh, suffix, ifChineseCaptions, part, ifAddDate) {
        requestJavbus(fid, fh, suffix, ifChineseCaptions, part, ifAddDate, javbusSearch);
    }
    function requestJavbus(fid, fh, suffix, ifChineseCaptions, part, ifAddDate, searchUrl) {
        let title;
        let fh_o;   //网页上的番号
        let date;
        let moviePage;
        let actors = [];
        // JavDB 查询时：FC2 如果带 -C（中文字幕标记），需要去掉再查
        let fh_query = fh;
        if (/^FC2-PPV-\d{5,8}-C$/i.test(fh_query)) {
            fh_query = fh_query.replace(/-C$/i, "");
        }
        // 无连字符的番号要先补成站点收录的写法，否则直接 404
        fh_query = canonicalCode(fh_query);

        // 获取搜索结果里与查询番号同一条的记录
        function pickMovieBox(response, query) {
            let matchedBox = null;
            response.find("a.movie-box").each(function() {
                let box = $(this);
                let boxFh = box.find("div.photo-info date:first").html();
                if (boxFh) {
                    // 完全匹配（忽略大小写）
                    if (boxFh.toUpperCase() === query.toUpperCase()) {
                        matchedBox = box;
                        return false; // 找到匹配的，退出循环
                    }
                    // 连字符、前导零都只是写法差异（IPX-15 与 IPX-015 是同一部）
                    if (normCode(boxFh) === normCode(query)) {
                        matchedBox = box;
                        return false;
                    }
                }
            });
            return matchedBox;
        }

        function searchOnce(query) {
            return new Promise((resolve) => {
                GM_xmlhttpRequest({
                    method: "GET",
                    url: searchUrl + query,
                    anonymous: false,
                    onload: xhr => {
                        let matchedBox = pickMovieBox(parseHTML(xhr.responseText), query);
                        if (matchedBox) {
                            fh_o = matchedBox.find("div.photo-info date:first").html();
                            moviePage = matchedBox.attr("href");
                        }
                        resolve(matchedBox);
                    },
                    onerror: () => resolve(null)
                });
            });
        }

        let getJavbusSearch = searchOnce(fh_query).then(matchedBox => {
            let alt = matchedBox ? null : paddedCode(fh_query);
            if (!alt) return;
            return searchOnce(alt);
        });
        function getJavbusDetail(){
            return new Promise((resolve) => {
                if (moviePage) {
						GM_xmlhttpRequest({
							method: "GET",
							url: moviePage,
							anonymous: false,
							onload: xhr => {
								let response = parseHTML(xhr.responseText);
								// 标题
								title = response
								    .find("h3")
								    .html();
								// 详情页 h3 是「番号 标题 演员」，按页面上的番号长度裁掉前缀
								// 不能用 fh 的长度：网盘上的无连字符写法比站点收录的写法长
								// （IPZZ00871 比 IPZZ-871 多一位），会连标题首字一起裁掉
								if (title && fh_o && title.startsWith(fh_o)) {
									title = title.slice(fh_o.length).trim();
								}
								// 时间
								date = response
								        .find("p:nth-of-type(2)")
								        .html();
								date = date.match(/\d{4}\-\d{2}\-\d{2}/);
								// 演员们
								response.find("div.star-name").each(function(){
									actors.push($(this).find("a").attr("title"));
								});
								resolve();
							},
							onerror: (e) => {
								console.log('[115RenamePlus] Javbus详情请求失败:', e);
								resolve(null);
							}
						});
                } else {
                    resolve();
                }
            });
        }
        function setName(){
            return new Promise((resolve) => {
                if(moviePage){
                    // 清洗演员：去重、去掉分类标签、把逗号拼接的杂项拆开过滤
                    let actor = actors
                        .join(",")
                        .split(",")
                        .map(s => (s || "").trim())
                        .filter(Boolean)
                        .filter(s => !(s === "有碼" || s === "無碼" || s === "歐美" || s === "動畫" || s === "寫真" || s === "字幕" || s === "中字"))
                        .filter((s, i, arr) => arr.indexOf(s) === i)
                        .join(",");
                    // 构建新名称
                    let newName = buildNewName(fh_o, suffix, ifChineseCaptions, part, title, date, actor, ifAddDate);
                    if (newName) {
                        // 修改名称
                        send_115(fid, newName, fh_o);
                    }
                    resolve(newName);
                }else if (searchUrl !== javbusUncensoredSearch) {
                    // 进行无码重查询
                    requestJavbus(fid, fh, suffix, ifChineseCaptions, part, ifAddDate, javbusUncensoredSearch);
                }else {
                    resolve("没有查到结果");
                }
            });
        }
        getJavbusSearch.then(getJavbusDetail)
            .then(setName,setName);
    }

    /**
     * 把各种 FC2 写法统一成站点收录的 FC2-PPV-xxxxxx，保留 -C（中文字幕）标记
     * 旧 fc2 分支可能只提取出纯数字，也要能补全
     */
    function normalizeFc2Code(fh) {
        if (/^\d{5,8}$/i.test(fh)) {
            return "FC2-PPV-" + fh;
        }
        if (/^FC2PPV[-_ ]?\d{5,8}/i.test(fh)) {
            return fh.replace(/^FC2PPV[-_ ]?(\d{5,8})(?:[-_ ]?(C))?$/i, function(_, n, c){
                return "FC2-PPV-" + n + (c ? "-" + c.toUpperCase() : "");
            });
        }
        if (/^FC2[-_ ]?PPV[-_ ]?\d{5,8}/i.test(fh)) {
            return fh.replace(/^FC2[-_ ]?PPV[-_ ]?(\d{5,8})(?:[-_ ]?(C))?$/i, function(_, n, c){
                return "FC2-PPV-" + n + (c ? "-" + c.toUpperCase() : "");
            });
        }
        return fh;
    }

    /**
     * 通过 Javdb 进行查询
     * 请求 Javdb，并请求115进行改名
     * @param fid               文件id
     * @param fh                番号
     * @param suffix            后缀
     * @param ifChineseCaptions 是否有中文字幕
     * @param part              视频分段
     * @param ifAddDate         是否添加时间
     */
    function renameJavdb(fid, fh, suffix, ifChineseCaptions, part, ifAddDate) {
        // 让 javdb 也支持 FC2：把 FC2PPV/数字 统一规范成 JavDB 认可的 FC2-PPV-xxxxxx
        // 同时保留 -C（中文字幕）用于最终文件名（requestJavdb 内部查询会自动去掉 -C）
        requestJavdb(fid, normalizeFc2Code(fh), suffix, ifChineseCaptions, part, ifAddDate, javdbSearch);
    }
    /**
     * 查询 JavDB：搜索番号 → 打开详情页 → 解析标题、日期、女演员
     * @param fh        番号
     * @param searchUrl 搜索地址
     * @returns {Promise<{fh_o:string, moviePage:string, title:string, date:*, actors:string[]}|null>}
     *          未收录或请求失败时返回 null
     */
    function fetchJavdbInfo(fh, searchUrl) {
        let fh_query = fh;
        if (/^FC2-PPV-\d{5,8}-C$/i.test(fh_query)) {
            fh_query = fh_query.replace(/-C$/i, "");
        }
        // 无连字符的番号要先补成站点收录的写法，否则搜不到结果
        fh_query = canonicalCode(fh_query);

        // 获取搜索结果里与查询番号同一条的记录
        function pickMovieItem(response, query) {
            let movieItems = response.find(".movie-list .item");
            if (!movieItems.length) {
                movieItems = response.find(".grid-item, .movie-list a, [class*='movie'] .item");
            }
            console.log('[115RenamePlus] JavDB搜索:', searchUrl + query, '结果数:', movieItems.length);
            let matchedItem = null;

            movieItems.each(function() {
                let item = $(this);
                let itemFh = item.find(".video-title strong").text().trim();
                if (!itemFh) return;

                let a = itemFh.toUpperCase();
                let b = query.toUpperCase();

                if (a === b) { matchedItem = item; return false; }
                if (normCode(a) === normCode(b)) { matchedItem = item; return false; }
                if (b.indexOf("FC2") === 0) {
                    let aNum = a.match(/FC2[^0-9]*(\d{5,8})/i);
                    let bNum = b.match(/FC2[^0-9]*(\d{5,8})/i);
                    if (aNum && bNum && aNum[1] === bNum[1]) { matchedItem = item; return false; }
                }
            });
            return matchedItem;
        }

        function searchOnce(query) {
            return new Promise((resolve) => {
                GM_xmlhttpRequest({
                    method: "GET",
                    url: searchUrl + query,
                    onload: xhr => resolve(pickMovieItem(parseHTML(xhr.responseText), query)),
                    onerror: (e) => {
                        console.log('[115RenamePlus] JavDB请求失败:', e);
                        resolve(null);
                    }
                });
            });
        }

        return searchOnce(fh_query).then(matchedItem => {
            let alt = matchedItem ? null : paddedCode(fh_query);
            if (!alt) return matchedItem;
            return searchOnce(alt);
        }).then(matchedItem => {
            if (!matchedItem) return null;
            let href = matchedItem.find("a").attr("href");
            if (!href) return null;
            return {
                fh_o: matchedItem.find(".video-title strong").text().trim(),
                moviePage: javdbBase + href
            };
        }).then(info => info ? fetchJavdbDetail(info) : null);
    }

    /**
     * 请求 JavDB 详情页，解析标题、日期、女演员
     * @param info fetchJavdbInfo 的结果
     * @returns {Promise<Object|null>} 在 info 基础上补全 title/date/actors，失败返回 null
     */
    function fetchJavdbDetail(info) {
        return new Promise((resolve) => {
            GM_xmlhttpRequest({
                method: "GET",
                url: info.moviePage,
                onload: xhr => {
                    let response = parseHTML(xhr.responseText);
                    let title = response.find(".current-title").text().trim();
                    if (title && info.fh_o && title.startsWith(info.fh_o)) {
                        title = title.slice(info.fh_o.length).trim();
                    }

                    let labels = {};
                    response.find(".panel-block").each(function() {
                        let strong = $(this).find("strong");
                        if (strong.length) {
                            let key = strong.text().replace(":", "").trim();
                            labels[key] = $(this);
                        }
                    });

                    let date;
                    if (labels["日期"]) {
                        let dateText = labels["日期"].find(".value").text().trim();
                        date = dateText.match(/\d{4}-\d{2}-\d{2}/);
                    }

                    let actors = [];

                    // JavDB 的演员性别标记有两种形态：
                    // 新版直接在 <a> 上带 class="actor-female" / "actor-male"，
                    // 旧版是紧跟其后的 <strong class="symbol female">。返回 "" 表示页面没给性别信息。
                    function actorGender($a) {
                        if ($a.hasClass("actor-female")) return "female";
                        if ($a.hasClass("actor-male")) return "male";
                        let nextStrong = $a.next("strong.symbol");
                        if (nextStrong.length) {
                            if (nextStrong.hasClass("female")) return "female";
                            if (nextStrong.hasClass("male")) return "male";
                        }
                        return "";
                    }

                    // 先按性别过滤；只有当整块/整页都没有任何性别标记时，
                    // 才退回「非男性即收录」，避免页面改版后一个演员都拿不到
                    function collectActors($scope, onlyValueAnchors) {
                        let unknown = [];
                        let sawGender = false;
                        let $links = onlyValueAnchors ? $scope.find(".value a") : $scope.find("a[href*=\"/actors/\"]");
                        $links.each(function(){
                            let $a = $(this);
                            let a = $a.text().trim();
                            if (!a) return;
                            // 只接受演员链接，避免把分类/标签混进来
                            let href = $a.attr("href") || "";
                            if (href.indexOf("/actors/") === -1) return;
                            if (!onlyValueAnchors && a.indexOf(",") !== -1) return;
                            let g = actorGender($a);
                            if (g) sawGender = true;
                            if (g === "male") return;
                            if (g === "female") {
                                if (actors.indexOf(a) === -1) actors.push(a);
                            } else if (unknown.indexOf(a) === -1) {
                                unknown.push(a);
                            }
                        });
                        if (!actors.length && !sawGender) actors = unknown;
                    }

                    let actorBlock = labels["演員"] || labels["演员"] || labels["出演"] || labels["出演者"] || labels["Cast"];
                    if (actorBlock) collectActors(actorBlock, true);

                    if (!actors.length) collectActors(response, false);

                    // JavDB 有些情况下标题末尾会带演员名（或原文件名残留），这里用演员列表把 title 末尾的演员名剔除，保证最终格式统一
                    if (title && actors.length) {
                        for (let a of actors) {
                            if (a && title.endsWith(" " + a)) {
                                title = title.slice(0, title.length - (a.length + 1)).trim();
                            }
                        }
                    }

                    resolve({ fh_o: info.fh_o, moviePage: info.moviePage, title: title, date: date, actors: actors });
                },
                onerror: (e) => {
                    console.log('[115RenamePlus] JavDB详情请求失败:', e);
                    resolve(null);
                }
            });
        });
    }

    /**
     * 通过 JavDB 查询并改名
     */
    function requestJavdb(fid, fh, suffix, ifChineseCaptions, part, ifAddDate, searchUrl) {
        fetchJavdbInfo(fh, searchUrl).then(info => {
            if (!info) {
                console.log('[115RenamePlus] JavDB未查到结果:', fh);
                GM_notification(getDetails(fh, "JavDB未查到结果"));
                return;
            }
            let newName = buildNewName(info.fh_o, suffix, ifChineseCaptions, part, info.title, info.date, info.actors.toString(), ifAddDate);
            if (newName) {
                send_115(fid, newName, info.fh_o);
            }
        });
    }

    // JavMeta 的公开接口在 Cloudflare 侧有 100 次 / 10 秒 / IP 的限流
    // （见 javmeta 的 docs/DEPLOY.md 部署记录）。批量改名一次选中几十上百个文件时，
    // 新版 UI 的循环是不 await 的，等于同时打几十个请求，必然撞上限流——超限回的是
    // **纯文本** `error code: 1015`，JSON.parse 会失败，用户只看到「响应异常」。
    // 所以这里自己排队：同一时刻最多 4 个在飞（实测 300 并发会掉 60%，4 个并发稳过）。
    const JAVMETA_MAX_CONCURRENT = 4;
    const JAVMETA_RETRY_MAX = 2;
    let javmetaInFlight = 0;
    let javmetaWaiters = [];

    function javmetaAcquire() {
        if (javmetaInFlight < JAVMETA_MAX_CONCURRENT) {
            javmetaInFlight++;
            return Promise.resolve();
        }
        return new Promise(resolve => javmetaWaiters.push(resolve));
    }

    function javmetaRelease() {
        const next = javmetaWaiters.shift();
        if (next) {
            // 名额直接交给下一个等待者，计数不变
            next();
        } else {
            javmetaInFlight--;
        }
    }

    /**
     * 查一次 JavMeta 公开接口（不含排队/重试）
     * @param fh_query 已规范化的查询串
     * @returns {Promise<{status:number, retryAfter:RegExpMatchArray|null, body:Object|null}>}
     *          body 为 null 表示响应不是 JSON（典型是 Cloudflare 限流页 `error code: 1015`）
     */
    function javmetaRequestOnce(fh_query) {
        return new Promise((resolve) => {
            GM_xmlhttpRequest({
                method: "GET",
                url: javmetaBase + "/api/v1/public/movie?code=" + encodeURIComponent(fh_query),
                onload: xhr => {
                    let res = null;
                    try {
                        res = JSON.parse(xhr.responseText);
                    } catch (e) {
                        // 限流时 Cloudflare 回的是纯文本 `error code: 1015`，
                        // 这里不当成「番号有问题」，交给上层按 429 处理
                        console.log('[115RenamePlus] JavMeta响应不是 JSON，HTTP ' + xhr.status);
                    }
                    resolve({ status: xhr.status, retryAfter: xhr.responseHeaders && /\bretry-after\s*:\s*(\d+)/i.exec(xhr.responseHeaders), body: res });
                },
                onerror: (e) => {
                    console.log('[115RenamePlus] JavMeta请求失败:', e);
                    resolve({ status: 0, body: null });
                }
            });
        });
    }

    /**
     * 查询 JavMeta：请求接口 → 解析返回的标题、日期、女演员
     * @param fh      番号（写进文件名用的形态）
     * @param fhQuery 可选：查 JavMeta 用的写法。無碼那几家在库里是**带站点前缀**的
     *                （CARIB-101026-001 / 10MUSUME-101026_01 / TOKYOHOT-kb1650），
     *                裸号送过去在四家共用的「日期_序号」上分不出是哪一部。
     * @returns {Promise<{ok:boolean, info?:{fh_o:string, moviePage:string, title:string, date:string, actors:string[]}, msg?:string}>}
     */
    function fetchJavmetaInfo(fh, fhQuery) {
        let fh_query = fhQuery || fh;
        if (/^FC2-PPV-\d{5,8}-C$/i.test(fh_query)) {
            fh_query = fh_query.replace(/-C$/i, "");
        }
        // 带站点前缀 / TOKYOHOT- 的写法原样送，canonicalCode 只处理纯「字母+数字」
        fh_query = canonicalCode(fh_query);

        // FC2 号别送：服务端的 SCRAPERS 里没有 fc2 源，这个号只会被记进待补队列，
        // 然后一直等一个永远不会来的结果。早期版本就直接连站点，这里一样。
        if (/^FC2[-_ ]?(?:PPV[-_ ]?)?\d{5,8}$/i.test(fh_query)) {
            return Promise.resolve({ ok: false, msg: "JavMeta 不收录 FC2，请用菜单里的「FC2」查询" });
        }

        function attempt(n) {
            return javmetaAcquire().then(() => {
                // 名额只释放一次：下面无论走哪条分支（含抛异常）都由 done() 收口，
                // 二次释放会把并发计数减成负数、放行超过上限的请求
                let released = false;
                function done() {
                    if (released) return;
                    released = true;
                    javmetaRelease();
                }
                return javmetaRequestOnce(fh_query).then(r => {
                    done();
                    // 429：Cloudflare 限流。retry-after 是秒，按它退避后再来，
                    // 重试有上限，避免一个号把整个批量拖住
                    if (r.status === 429 && n < JAVMETA_RETRY_MAX) {
                        let wait = Math.min(parseInt(r.retryAfter && r.retryAfter[1], 10) || 2, 10);
                        console.log('[115RenamePlus] JavMeta被限流，' + wait + 's 后重试:', fh_query);
                        return new Promise(ok => setTimeout(ok, wait * 1000)).then(() => attempt(n + 1));
                    }
                    if (r.status === 429) {
                        return { ok: false, msg: "JavMeta请求过于频繁，请稍后重试" };
                    }
                    return interpret(r.body === null ? null : r.body);
                }, (e) => {
                    done();
                    console.log('[115RenamePlus] JavMeta查询异常:', e);
                    return { ok: false, msg: "JavMeta请求失败" };
                });
            });
        }

        function interpret(res) {
            if (!res) {
                return { ok: false, msg: "JavMeta响应异常" };
            }
            if (!res.ok || !res.data) {
                let err = String(res.error || "");
                console.log('[115RenamePlus] JavMeta未查到结果:', fh_query, err, res.queued);
                // 「番号不唯一」：同一串「日期_序号」在几家無碼发行商各有一部不同的片，
                // 服务端**不替用户挑**。这个分支也带 cached:true，所以必须排在
                // cached 判断之前，否则会被误说成「确认未收录该番号」。
                if (err.indexOf("番号不唯一") === 0 && Array.isArray(res.candidates) && res.candidates.length) {
                    let codes = res.candidates.map(c => c.code).filter(Boolean);
                    return {
                        ok: false,
                        msg: "该番号在多家发行商都有（" + codes.join(" / ") + "），文件名里保留站点前缀再试"
                    };
                }
                // cached=true：服务端的负缓存，站点上确实没这个号——重试也不会变
                if (res.cached) {
                    return { ok: false, msg: "JavMeta确认未收录该番号" };
                }
                // queued=true：库里还没有，服务端已把号记进待补队列，后台补上后重试即可
                if (res.queued) {
                    return { ok: false, msg: "JavMeta库里还没有，已记入待补队列，稍后再试" };
                }
                return { ok: false, msg: "JavMeta未查到结果" };
            }
            let d = res.data;
            // **判断标准是「改名要用的字段够不够」，不是 partial 这个标记。**
            // partial 的语义已经变了：早期只有「按前缀列举」会这么写（那时确实
            // 片商/系列/演员全空），但 2026-11-24 起服务端用 r18 全量导入灌进来
            // 41 万条，同样标 partial——而那一批标题/日期/片商/女演员都是齐的
            // （线上实测：partial 的 413,866 条里，52.7% 女演员都有）。
            // 按旧写法整条跳过，等于把「能改名的完整记录」也一起拒了：用户被要过
            // 6 次的 START-114 就是典型，字段一个不缺却只能看到「稍后再试」。
            // 改名真正必需的是标题（buildNewName 没标题会返回 undefined），
            // 番号本身来自文件名、日期与演员都是可缺省的。
            if (!d.title) {
                console.log('[115RenamePlus] JavMeta记录没有标题，无法改名:', fh_query, 'partial=', !!d.partial);
                return { ok: false, msg: "JavMeta这条还没有标题，稍后再试" };
            }
            // 没有女演员照样改（名字里少一截演员名），只记一行日志方便排查
            if (!(d.actresses && d.actresses.length)) {
                console.log('[115RenamePlus] JavMeta这条没有女演员，按无演员改名:', fh_query, 'partial=', !!d.partial);
            }
            return {
                ok: true,
                info: {
                    fh_o: d.code || fh_query,
                    moviePage: d.source_url,
                    title: d.title,
                    date: d.date,
                    actors: d.actresses || []
                }
            };
        }

        return attempt(0);
    }

    /**
     * 请求 JavMeta，并请求 115 进行改名
     */
    function requestJavmeta(fid, fh, suffix, ifChineseCaptions, part, ifAddDate, fhQuery) {
        fetchJavmetaInfo(fh, fhQuery).then(res => {
            if (!res.ok) {
                console.log('[115RenamePlus] JavMeta未查到结果:', fh, res.msg);
                GM_notification(getDetails(fh, res.msg));
                return;
            }
            let info = res.info;
            let newName = buildNewName(info.fh_o, suffix, ifChineseCaptions, part, info.title, info.date, info.actors.toString(), ifAddDate);
            if (newName) {
                send_115(fid, newName, info.fh_o);
            }
        });
    }

    /**
     * 通过 JavMeta 查询并改名
     * @param fhQuery extractVideoCode 给出的 JavMeta 专用写法（带站点前缀的無碼号等），
     *                没有就按 fh 走
     */
    function renameJavmeta(fid, fh, suffix, ifChineseCaptions, part, ifAddDate, fhQuery) {
        requestJavmeta(fid, normalizeFc2Code(fh), suffix, ifChineseCaptions, part, ifAddDate, fhQuery);
    }

    // ===== 按女演员名打标签 =====

    // 115 标签的固定配色（接口不支持自定义颜色）
    const LABEL_COLORS = ['#FF4B30', '#F78C26', '#FFC032', '#43BA80', '#2670FC', '#8B69FE', '#CCCCCC'];

    // 标签只认 ID，这里缓存「标签名 → ID」与「fid → 已有标签」，避免批量处理时反复请求
    let labelStore = { list: null, byName: new Map(), dirLabels: null };

    // 串行队列：并发建标签会建出重复标签，所以让每个文件依次处理
    let tagQueue = Promise.resolve();

    function resetLabelStore() {
        labelStore = { list: null, byName: new Map(), dirLabels: null };
    }

    /**
     * 按名字稳定地分配一个颜色，保证同一个演员每次拿到的颜色一致
     */
    function labelColorFor(name) {
        let h = 0;
        for (let i = 0; i < name.length; i++) {
            h = (h * 31 + name.charCodeAt(i)) >>> 0;
        }
        return LABEL_COLORS[h % LABEL_COLORS.length];
    }

    /**
     * 请求 115 接口并解析 JSON
     * @returns {Promise<Object|null>} 失败返回 null
     */
    function request115(method, url, data) {
        return new Promise((resolve) => {
            GM_xmlhttpRequest({
                method: method,
                url: url,
                headers: {
                    "Content-Type": "application/x-www-form-urlencoded",
                    "Origin": "https://115.com",
                    "Referer": "https://115.com/"
                },
                data: data,
                withCredentials: true,
                onload: function (xhr) {
                    try {
                        resolve(JSON.parse(xhr.responseText));
                    } catch (e) {
                        console.log('[115RenamePlus] 解析响应失败:', e);
                        resolve(null);
                    }
                },
                onerror: function (e) {
                    console.log('[115RenamePlus] 请求失败:', e);
                    resolve(null);
                }
            });
        });
    }

    /**
     * 拉取全部标签（分页）
     */
    async function fetchAllLabels() {
        const LIMIT = 100;
        let all = [];
        for (let offset = 0; offset < 2000; offset += LIMIT) {
            const res = await request115('GET', 'https://webapi.115.com/label/list?offset=' + offset + '&limit=' + LIMIT);
            if (!res || !res.state || !res.data) break;
            const list = res.data.list || [];
            all = all.concat(list);
            if (list.length < LIMIT) break;
        }
        return all;
    }

    /**
     * 按名字取标签 ID，没有就新建
     */
    async function getOrCreateLabelId(name) {
        if (labelStore.byName.has(name)) return labelStore.byName.get(name);

        if (!labelStore.list) labelStore.list = await fetchAllLabels();
        let hit = labelStore.list.find(l => l.name === name);

        if (!hit) {
            const body = 'name[]=' + encodeURIComponent(name + '\x07' + labelColorFor(name));
            const res = await request115('POST', 'https://webapi.115.com/label/add_multi', body);
            if (!res || !res.state) {
                console.log('[115RenamePlus] 创建标签失败:', name);
                return null;
            }
            // add_multi 的返回体不一定带 id，重新拉一次列表更稳妥
            labelStore.list = await fetchAllLabels();
            hit = labelStore.list.find(l => l.name === name);
        }

        if (!hit) return null;
        labelStore.byName.set(name, hit.id);
        return hit.id;
    }

    /**
     * 读取当前目录下每个文件的已有标签
     * @returns {Promise<Map<string, string[]|null>>} 值为 null 表示响应里没有标签字段，不能安全写入
     */
    async function fetchDirLabels() {
        const map = new Map();
        const list = await fetchFileListByAPI(getCurrentCid());
        if (!list) return map;
        list.forEach(f => {
            if (!f || !f.fid) return;
            map.set(String(f.fid), Array.isArray(f.fl) ? f.fl.map(l => String(l.id)) : null);
        });
        return map;
    }

    /**
     * 写入文件标签
     * 注意：115 的 file_label 是全量覆盖，必须把已有标签一起提交，否则会清掉手动打过的标签
     */
    async function setFileLabels(fid, labelIds) {
        const body = 'fid=' + encodeURIComponent(fid) + '&file_label=' + encodeURIComponent(labelIds.join(','));
        const res = await request115('POST', 'https://webapi.115.com/files/edit', body);
        return !!(res && res.state);
    }

    /**
     * 悬浮按钮「添加标签」入口
     */
    function tagByActorAction() {
        resetLabelStore();
        tagQueue = Promise.resolve();
        if (isNewUI()) {
            renameFromTopBar(tagByActor, 'javmeta', true);
        } else {
            rename(tagByActor, 'javmeta', true);
        }
    }

    /**
     * 打标签回调，签名与改名回调保持一致，好复用选文件的流程
     */
    function tagByActor(fid, fh, suffix, ifChineseCaptions, part, ifAddDate, fhQuery) {
        tagQueue = tagQueue
            .then(() => tagOneFile(fid, fh, fhQuery))
            .catch(e => console.log('[115RenamePlus] 打标签异常:', e));
    }

    /**
     * 查番号取女演员名，作为标签打到文件上
     * 走 JavMeta：服务端的 `actresses` 只含女演员
     * @param fhQuery 可选：查 JavMeta 专用写法（带站点前缀的無碼号等）
     */
    async function tagOneFile(fid, fh, fhQuery) {
        const res = await fetchJavmetaInfo(normalizeFc2Code(fh), fhQuery);
        if (!res.ok) {
            console.log('[115RenamePlus] JavMeta未查到结果:', fh, res.msg);
            GM_notification(getDetails(fh, res.msg));
            return;
        }

        const actors = res.info.actors || [];
        if (!actors.length) {
            GM_notification(getDetails(fh, '未查到女演员'));
            return;
        }

        if (!labelStore.dirLabels) labelStore.dirLabels = await fetchDirLabels();
        const existing = labelStore.dirLabels.get(String(fid));
        if (!existing) {
            // 读不到该文件当前的标签，写入会覆盖已有标签，宁可不打
            GM_notification(getDetails(fh, '读取现有标签失败，已跳过'));
            return;
        }

        const ids = existing.slice();
        for (const name of actors) {
            const id = await getOrCreateLabelId(name);
            if (id && ids.indexOf(id) === -1) ids.push(id);
        }

        if (ids.length === existing.length) {
            GM_notification(getDetails(fh, '标签已存在'));
            return;
        }

        const ok = await setFileLabels(fid, ids);
        GM_notification(getDetails(fh, ok ? '已添加标签 ' + actors.join('/') : '添加标签失败'));
    }

    /**
     * 通过 FC2 进行查询
     * 请求 FC2，并请求115进行改名
     * @param fid               文件id
     * @param fh                番号
     * @param suffix            后缀
     * @param ifChineseCaptions 是否有中文字幕
     * @param part              视频分段
     * @param ifAddDate         是否添加时间
     * @param searchUrl         请求地址
     */
    function renameFc2(fid, fh, suffix, ifChineseCaptions, part, ifAddDate) {
        requestFC2(fid, fh, suffix, ifChineseCaptions, part, ifAddDate, Fc2Search);
    }
    function requestFC2(fid, fh, suffix, ifChineseCaptions, part, ifAddDate, searchUrl) {
        // 从 fh 中提取纯数字编号（如 FC2-PPV-745325-C / FC2-745325-C -> 745325）
        let fc2Num = fh.match(/FC2[-_ ]?(?:PPV[-_ ]?)?(\d{5,8})/i);
        if (!fc2Num) {
            // 兜底：如果 fh 本身就是数字
            fc2Num = [null, fh.replace(/[^0-9]/g, "")];
        }
        let fc2Id = fc2Num[1];

        GM_xmlhttpRequest({
            method: "GET",
            url: searchUrl + fc2Id + "/",
            anonymous: false,
            onload: xhr => {
                let response = parseHTML(xhr.responseText);
                let title = response
                    .find("div.items_article_MainitemThumb img")
                    .attr("title");
                // 如果 title 是 HTML 或为空，尝试从其他位置获取
                if (!title || title.indexOf("<") !== -1 || title.indexOf("svg") !== -1) {
                    title = response.find("div.items_article_MainitemThumb img").attr("alt") || "";
                }
                if (!title) {
                    title = response.find("div.items_article_title a").text().trim() || "";
                }
                // 清理 title 中的 HTML 标签和实体
                if (title) {
                    let tmp = document.createElement("div");
                    tmp.innerHTML = title;
                    title = tmp.textContent || tmp.innerText || "";
                    title = title.trim();
                }
                // 卖家
                let user = response
                            .find("div.items_article_headerInfo > ul > li a:last ")
                            .text().trim();
                // 上架时间 上架时间：2020/06/17
                let dateText = response
                            .find("div.items_article_Releasedate p")
                            .html();
                let date = dateText ? dateText.replace(/\s+/g,"").replace(/:/g, "").replace(/\//g, "-") : "";
                // 构建标准番号格式（与 JavDB 保持一致：FC2-xxxxxx，去掉 PPV）
                let standardFh = "FC2-" + fc2Id;
                // 如果原 fh 里有 -C 标记，加回去
                if (/-C$/i.test(fh)) {
                    standardFh += "-C";
                }

                if (title) {
                    // 构建新名称
                    let newName = buildNewName(standardFh, suffix, ifChineseCaptions, part, title, date, user, ifAddDate);
                    if (newName) {
                        // 修改名称
                        send_115(fid, newName, standardFh);
                    }
                } else {
                    GM_notification(getDetails(standardFh, "商品页可能已消失"));
                }
            },
            onerror: (e) => {
                console.log('[115RenamePlus] FC2请求失败:', e);
                GM_notification(getDetails(fh, "FC2请求失败"));
            }
        })
    }

    /**
     * 校验是否为中文字幕
     * @param fh    番号
     * @param title 标题
     */
    function checkifChineseCaptions(fh, title) {
        // 清理引流站前缀，避免域名中的字母被误判为字幕
        title = cleanDomainPrefix(title);
        if (title.indexOf("中文字幕") !== -1) {
            return true;
        }
        if (title.indexOf("中字") !== -1) {
            return true;
        }
        // 检查标题中是否包含明确的字幕标识，如"C"字符（但不是作为番号一部分）
        // **C 前面得有分隔符，或者就在结尾**：原来是 `[_-]?C(?!D)`，那个 `?` 等于
        // 「任意位置的一个 C」都算——`CARIB-101026-001` 里的 C（站点前缀）会被判成
        // 中文字幕，改出来的名字凭空多一个 `-C`。無碼那几家的站点前缀全带 C，
        // 正好踩满。保留 `C$` 是为了不改变 `STAR-590B` / `SSIS-001C` 这类
        // 「末位字母＝标记」的老行为。
        let regExp = new RegExp("[-_ .]C(?!D)|C$");
        // 用 match.index 定位，而不是 indexOf(match[0])：正则会连前面的分隔符一起匹配
        // （`-C`），而 indexOf 找的是「整段第一次出现」，标题里别的 `-C` 会把位置算错。
        let m = title.toUpperCase().match(regExp);
        if (m) {
            // 确保匹配到的C不在番号部分
            let upperTitle = title.toUpperCase();
            let fhUpper = fh.toUpperCase();
            // C 在匹配段里的偏移：`-C` / ` C` 这种是最后一位，`C$` 也是最后一位
            let cIndex = m.index + m[0].length - 1;
            // 查找番号在标题中的位置
            let fhIndex = upperTitle.indexOf(fhUpper);
            let fhEndIndex = fhIndex + fhUpper.length;

            // 如果C的位置在番号之后，且不在番号内部，则认为是字幕标识
            if (cIndex >= 0 && fhIndex >= 0) {
                if (cIndex < fhIndex || cIndex >= fhEndIndex) {
                    return true;
                }
            }
        }
        return false;
    }

    /**
     * 构建新名称：番号 中文字幕 日期 标题
     * @param fh                番号
     * @param suffix            后缀，扩展名
     * @param ifChineseCaptions 是否有中文字幕
     * @param part              视频分段
     * @param title             番号标题
     * @param date              日期
     * @param actor             演员
     * @param ifAddDate         是否加日期
     * @returns {string}        新名称
     */
    function buildNewName(fh, suffix, ifChineseCaptions, part, title, date, actor, ifAddDate) {
        if (!title) return;

        // javbus 的 <h3> 可能是：番号 + 标题 + 演员名；而我们会另外拼接 actor，避免重复
        if (actor && title) {
            let actorList = String(actor).split(",").map(s => (s || "").trim()).filter(Boolean);
            for (let a of actorList) {
                if (title.endsWith(" " + a)) {
                    title = title.slice(0, title.length - (a.length + 1)).trim();
                }
            }
        }
        let newName = String(fh);
        if (ifChineseCaptions) {
            newName = newName + "-C";
        }
        if (part) {
            newName = newName + "_" + part;
        }
        if (actor) {
            newName = newName + " " + actor;
        }
        newName = newName + " " + title;
        if (newName.length > 200) {
            newName = newName.substring(0, 200) + "...";
        }
        if (ifAddDate && date) {
            newName = newName + " " + date;
        }
        if (suffix) {
            newName = newName + suffix;
        }
        return newName;
    }

    /**
     * 115名称不接受(\/:*?\"<>|)
     * @param name
     */
    function stringStandard(name) {
        return name.replace(/\\/g, "")
            .replace(/\//g, " ")
            .replace(/:/g, " ")
            .replace(/\?/g, " ")
            .replace(/"/g, " ")
            .replace(/</g, " ")
            .replace(/>/g, " ")
            .replace(/\|/g, "")
            .replace(/\*/g, " ");
    }

    /**
     * 请求115接口改名
     * @param id 文件id
     * @param name 要修改的名称
     * @param fh 番号
     */
    function send_115(id, name, fh) {
        let file_name = stringStandard(name);
        GM_xmlhttpRequest({
            method: "POST",
            url: "https://webapi.115.com/files/edit",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                "Origin": "https://115.com",
                "Referer": "https://115.com/"
            },
            data: "fid=" + id + "&file_name=" + encodeURIComponent(file_name),
            withCredentials: true,
            onload: function (xhr) {
                try {
                    let result = JSON.parse(xhr.responseText);
                    if (!result.state) {
                        GM_notification(getDetails(fh, "修改失败"));
                        console.log("请求 115 接口异常：" + (result.error || "未知错误"));
                    } else {
                        GM_notification(getDetails(fh, "修改成功"));
                        console.log("修改文件名称,fh:" + fh, "name:" + file_name);
                        refreshAfterRename(id, file_name);
                    }
                } catch (e) {
                    GM_notification(getDetails(fh, "修改失败"));
                    console.log("解析响应失败:", e);
                }
            },
            onerror: function (e) {
                GM_notification(getDetails(fh, "修改失败"));
                console.log("请求失败:", e);
            }
        });
    }

    /**
     * 改名成功后刷新：更新文件名并取消选中状态
     */
    function refreshAfterRename(fid, newName) {
        const items = document.querySelectorAll('.file-list-item');
        let found = false;

        for (const item of items) {
            const fileData = getItemFileData(item);
            if (!fileData) continue;
            if (String(fileData.fid) !== String(fid) && String(fileData.cid) !== String(fid)) continue;
            found = true;

            // 更新文件名显示
            updateItemName(item, newName);
            // 同步 React Fiber 数据，防止重渲染回退
            updateFiberFileName(item, newName);
            // 同步持久化 store，防止刷新后回退
            updatePersistedFileName(fid, newName);
            // 取消选中状态
            deselectFileItem(item);
            break;
        }

        if (!found) {
            // 未定位到对应项：同步持久化 store 并刷新列表
            updatePersistedFileName(fid, newName);
            scheduleListRefresh();
            return;
        }

        // 防回退：React 重渲染后再次校验显示与选中状态
        setTimeout(function() {
            const item = findItemByFid(fid);
            if (!item) return;
            updateItemName(item, newName);
            if (isItemSelected(item)) deselectFileItem(item);
        }, 300);
    }

    /**
     * 通过 fid/cid 在 DOM 中定位文件项
     */
    function findItemByFid(fid) {
        const items = document.querySelectorAll('.file-list-item');
        for (const item of items) {
            const fileData = getItemFileData(item);
            if (fileData && (String(fileData.fid) === String(fid) || String(fileData.cid) === String(fid))) {
                return item;
            }
        }
        return null;
    }

    /**
     * 获取文件项数据：优先 React Fiber，回退到 data-index + 持久化 store
     */
    function getItemFileData(item) {
        const fileData = getFileDataFromElement(item);
        if (fileData) return fileData;
        const dataIndex = item.getAttribute('data-index');
        if (dataIndex !== null) {
            const dataList = getFileListFromStorage();
            if (dataList) return dataList[parseInt(dataIndex)] || null;
        }
        return null;
    }

    /**
     * 更新文件项显示的名称
     */
    function updateItemName(item, newName) {
        const nameEl = item.querySelector('.file-name-responsive');
        if (nameEl) {
            nameEl.textContent = newName;
            nameEl.setAttribute('title', newName);
        }
    }

    /**
     * 同步更新 React Fiber 中的文件数据，防止重渲染回退
     */
    function updateFiberFileName(item, newName) {
        const fiberKey = getReactFiberKey(item);
        if (!fiberKey) return;
        const fiber = item[fiberKey];
        const candidates = [];
        if (fiber?.child?.memoizedProps?.file) candidates.push(fiber.child.memoizedProps.file);
        if (fiber?.return?.memoizedProps?.file) candidates.push(fiber.return.memoizedProps.file);
        let current = fiber?.return;
        for (let i = 0; i < 5 && current; i++) {
            if (current.memoizedProps?.file) candidates.push(current.memoizedProps.file);
            current = current.return;
        }
        const seen = new Set();
        candidates.forEach(function(f) {
            if (!seen.has(f)) {
                seen.add(f);
                f.n = newName;
            }
        });
    }

    /**
     * 同步更新 localStorage 持久化 store 中的文件名
     */
    function updatePersistedFileName(fid, newName) {
        try {
            const fileListPersist = localStorage.getItem('115life_file_list_persist');
            if (!fileListPersist) return;
            const parsed = JSON.parse(fileListPersist);
            const files = parsed.state?.files;
            if (!Array.isArray(files)) return;
            const target = files.find(function(f) {
                return f && (String(f.fid) === String(fid) || String(f.cid) === String(fid));
            });
            if (target) {
                target.n = newName;
                localStorage.setItem('115life_file_list_persist', JSON.stringify(parsed));
            }
        } catch (e) {
            console.log('更新持久化文件列表失败:', e);
        }
    }

    /**
     * 判断文件项是否处于选中状态
     */
    function isItemSelected(item) {
        return item.querySelector('input[type="checkbox"]:checked') !== null
            || item.querySelector('[aria-checked="true"]') !== null
            || item.classList.contains('checked')
            || item.classList.contains('selected');
    }

    /**
     * 刷新文件列表（去抖，避免批量改名时多次刷新）
     */
    function scheduleListRefresh() {
        clearTimeout(refreshTimer);
        refreshTimer = setTimeout(function() {
            if (typeof unsafeWindow.refreshNetdiskFileList === 'function') {
                unsafeWindow.refreshNetdiskFileList();
            } else {
                location.reload();
            }
        }, 500);
    }

    /**
     * 取消文件项的选中状态
     */
    function deselectFileItem(item) {
        // 方式1：取消 checkbox
        const checkbox = item.querySelector('input[type="checkbox"]:checked');
        if (checkbox) {
            checkbox.click();
            return;
        }
        // 方式2：取消 aria-checked
        const ariaEl = item.querySelector('[aria-checked="true"]');
        if (ariaEl) {
            ariaEl.click();
            return;
        }
        // 方式3：移除选中 class
        const groupDiv = item.querySelector('.group');
        if (groupDiv && groupDiv.classList.contains('bg-blue-100')) {
            groupDiv.classList.remove('bg-blue-100');
        }
    }


    /* ===================== 文件夹排重 ===================== */

    // 目录扫描缓存：查重面板和「改名前的同番号提示」共用，避免反复拉列表
    const FOLDER_SCAN_TTL = 60 * 1000;
    let folderScanCache = { cid: null, ts: 0, files: null };

    function escapeHtml(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    /**
     * 去掉扩展名（与改名流程一致，取最后一个点之前的部分）
     */
    function stripExt(name) {
        const s = String(name || '');
        const i = s.lastIndexOf('.');
        return i > 0 ? s.substring(0, i) : s;
    }

    /**
     * 115 列表接口里判断是不是文件夹：列表项带 ico（0=文件夹，1=文件），没有 ico 时看有没有 fid
     */
    function isFolderEntry(f) {
        if (!f) return true;
        if (f.ico !== undefined && f.ico !== null && f.ico !== '') return String(f.ico) === '0';
        return !f.fid;
    }

    function fileSha(f) {
        const v = f && (f.sha || f.sha1 || f.fsha);
        return v ? String(v).trim().toLowerCase() : '';
    }

    function fileSize(f) {
        if (!f) return 0;
        const v = f.s !== undefined ? f.s : (f.size !== undefined ? f.size : f.file_size);
        const n = Number(v);
        return isNaN(n) ? 0 : n;
    }

    function formatFileSize(bytes) {
        const n = Number(bytes) || 0;
        if (n < 1024) return n + ' B';
        const units = ['KB', 'MB', 'GB', 'TB'];
        let v = n / 1024, i = 0;
        while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
        return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + ' ' + units[i];
    }

    /**
     * 取当前目录（文件 + 文件夹）列表；show_sha=1 让接口尽量带上文件哈希，用来判断内容完全相同
     */
    async function getFolderFiles(cid, force) {
        const now = Date.now();
        if (!force && folderScanCache.files && folderScanCache.cid === String(cid) && now - folderScanCache.ts < FOLDER_SCAN_TTL) {
            return folderScanCache.files;
        }
        let files = await fetchFileListByAPI(cid, 'show_sha=1');
        if (!Array.isArray(files) || files.length === 0) {
            // 带 show_sha 没拿到列表就退回普通请求，保证查重还能用
            files = await fetchFileListByAPI(cid);
        }
        const list = Array.isArray(files) ? files : [];
        folderScanCache = { cid: String(cid), ts: now, files: list };
        return list;
    }

    /**
     * 版本标签：分段 / 中字 / 画质 / 无码 / 帧率
     * 同番号的两个文件，这些标签相同就当作同一版本，不同就是不同版本
     */
    function versionInfo(name, code) {
        const base = stripExt(name);
        const tags = [];
        if (code) {
            if (code.part) tags.push('分段 ' + code.part);
            const cap = code.fc2C ? true : checkifChineseCaptions(code.fh, base);
            if (cap) tags.push('中字');
        }
        if (/(?:^|[^0-9])(?:4K|2160P)/i.test(base)) tags.push('4K');
        else if (/1080P/i.test(base)) tags.push('1080P');
        else if (/720P/i.test(base)) tags.push('720P');
        if (/无码|無碼|UNCENSORED|流出/i.test(base)) tags.push('无码');
        if (/60FPS/i.test(base)) tags.push('60fps');
        return { tags: tags, sig: tags.join('|') };
    }

    /**
     * 分析目录文件列表，找出两类重复：
     * 1) 完全重复：内容哈希（sha）一致 —— 同一份文件的不同文件名/副本
     * 2) 同番号多版本：番号归一化后相同，但版本标签或内容不同
     */
    function buildDupReport(files) {
        const list = (files || []).filter(function(f) { return f && f.n && !isFolderEntry(f); });
        const report = { total: list.length, withSha: 0, exactGroups: [], versionGroups: [] };

        // 1) 完全重复：sha 一致
        const bySha = {};
        list.forEach(function(f) {
            const sha = fileSha(f);
            if (!sha) return;
            report.withSha++;
            (bySha[sha] = bySha[sha] || []).push(f);
        });
        Object.keys(bySha).forEach(function(sha) {
            const items = bySha[sha];
            if (items.length < 2) return;
            const size = fileSize(items[0]);
            const code = extractVideoCode(stripExt(items[0].n));
            report.exactGroups.push({
                sha: sha,
                code: code && code.fh ? code.fh : '',
                size: size,
                wasted: size * (items.length - 1),
                items: items.map(function(f) { return { fid: f.fid || f.cid, name: f.n, size: fileSize(f) }; })
            });
        });
        report.exactGroups.sort(function(a, b) { return b.wasted - a.wasted; });

        // 2) 同番号：归一化番号相同即同组，再看版本标签是否一致
        const byCode = new Map();
        list.forEach(function(f) {
            const code = extractVideoCode(stripExt(f.n));
            if (!code || !code.fh) return;
            const key = normCode(code.fh);
            if (!key) return;
            if (!byCode.has(key)) byCode.set(key, { key: key, fh: code.fh, items: [] });
            const vi = versionInfo(f.n, code);
            byCode.get(key).items.push({
                fid: f.fid || f.cid,
                name: f.n,
                size: fileSize(f),
                sha: fileSha(f),
                tags: vi.tags,
                sig: vi.sig
            });
        });
        byCode.forEach(function(g) {
            if (g.items.length < 2) return;
            // 同一内容（sha 相同）的多个副本折叠成一条，只当做一个版本
            const seen = {};
            const uniq = [];
            g.items.forEach(function(it) {
                if (it.sha && seen[it.sha]) { seen[it.sha].copies++; return; }
                it.copies = 1;
                if (it.sha) seen[it.sha] = it;
                uniq.push(it);
            });
            // 折叠完只剩一种内容 → 纯粹的「完全重复」，上面已经列过，不重复提示
            if (uniq.length < 2) return;
            g.items = uniq;
            g.distinctSigs = new Set(g.items.map(function(i) { return i.sig; })).size;
            g.items.sort(function(a, b) {
                if (a.sig !== b.sig) return a.sig < b.sig ? -1 : 1;
                return b.size - a.size;
            });
            report.versionGroups.push(g);
        });
        report.versionGroups.sort(function(a, b) {
            return b.items.length - a.items.length || (a.key < b.key ? -1 : 1);
        });
        return report;
    }

    function closeDupPanel() {
        const old = document.getElementById('rp-dup-overlay');
        if (old) old.remove();
    }

    /**
     * 关掉面板并在 115 列表里滚动、高亮对应文件
     */
    function locateFileItem(fid) {
        const item = findItemByFid(fid);
        if (!item) {
            GM_notification(getDetails('', '列表里没找到该文件，可能列表已刷新'));
            return false;
        }
        closeDupPanel();
        try { item.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        catch (e) { item.scrollIntoView(); }
        const prevOutline = item.style.outline;
        const prevOffset = item.style.outlineOffset;
        item.style.outline = '2px solid #2563eb';
        item.style.outlineOffset = '-2px';
        setTimeout(function() {
            item.style.outline = prevOutline;
            item.style.outlineOffset = prevOffset;
        }, 3000);
        return true;
    }

    /**
     * 勾选/取消勾选 115 列表里的文件（只点它自带的复选框，不做删除）
     * @param onlySelect true 时只勾选、不取消
     */
    function toggleFileSelection(fid, onlySelect) {
        const item = findItemByFid(fid);
        if (!item) return false;
        if (onlySelect && isItemSelected(item)) return true;
        const checkbox = item.querySelector('input[type="checkbox"]');
        if (checkbox) { checkbox.click(); return isItemSelected(item); }
        const ariaEl = item.querySelector('[aria-checked]');
        if (ariaEl) { ariaEl.click(); return isItemSelected(item); }
        return false;
    }

    /**
     * 展示排重结果面板
     */
    function showDupPanel(report) {
        closeDupPanel();

        const btnStyle = 'border:1px solid #d1d5db;background:#fff;color:#374151;border-radius:6px;padding:1px 8px;font-size:12px;line-height:18px;cursor:pointer;margin-left:6px;white-space:nowrap';
        const chipStyle = 'display:inline-block;margin-left:4px;padding:0 5px;border-radius:5px;background:#e0e7ff;color:#3730a3;font-size:11px;line-height:16px';
        const rowBtn = function(act, fid, label) {
            return '<button data-rp-dup-act="' + act + '" data-fid="' + escapeHtml(fid) + '" style="' + btnStyle + '">' + label + '</button>';
        };
        const makeRow = function(it) {
            const chips = (it.tags || []).map(function(t) { return '<span style="' + chipStyle + '">' + escapeHtml(t) + '</span>'; }).join('')
                + (it.copies > 1 ? '<span style="' + chipStyle + '">×' + it.copies + ' 份</span>' : '');
            return '<div style="display:flex;align-items:center;gap:6px;padding:5px 0;border-top:1px dashed #e5e7eb">'
                + '<span style="flex:1;min-width:0;word-break:break-all;font-size:12px;color:#111827">' + escapeHtml(it.name) + chips + '</span>'
                + '<span style="flex:none;font-size:11px;color:#6b7280;white-space:nowrap">' + formatFileSize(it.size) + '</span>'
                + rowBtn('locate', it.fid, '定位') + rowBtn('pick', it.fid, '勾选')
                + '</div>';
        };

        let html = '';
        html += '<div style="display:flex;align-items:center;justify-content:space-between">'
            + '<div style="font-size:15px;font-weight:700;color:#111827">文件夹排重</div>'
            + '<button data-rp-dup-act="close" style="border:none;background:transparent;font-size:22px;line-height:1;cursor:pointer;color:#6b7280">×</button>'
            + '</div>';
        html += '<div style="font-size:12px;color:#6b7280;margin-top:4px">扫描 ' + report.total + ' 个文件 · 完全重复 ' + report.exactGroups.length + ' 组 · 同番号多版本 ' + report.versionGroups.length + ' 组</div>';

        if (report.withSha === 0) {
            html += '<div style="margin-top:8px;padding:6px 8px;background:#fffbeb;border:1px solid #fde68a;border-radius:6px;font-size:12px;color:#92400e">列表接口这次没带文件哈希（sha），判断不了内容是否完全相同；下面的「同番号」结果不受影响。</div>';
        }

        if (report.exactGroups.length) {
            html += '<div style="margin-top:12px;font-size:13px;font-weight:700;color:#b91c1c">完全重复（内容一模一样）</div>';
            report.exactGroups.forEach(function(g, gi) {
                html += '<div style="margin-top:6px;padding:8px 10px;border:1px solid #fecaca;border-radius:8px;background:#fef2f2">'
                    + '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px">'
                    + '<span style="font-size:12px;font-weight:600;color:#991b1b">' + (g.code ? escapeHtml(g.code) + ' · ' : '') + '×' + g.items.length + ' · 每个 ' + formatFileSize(g.size) + ' · 可省 ' + formatFileSize(g.wasted) + '</span>'
                    + '<button data-rp-dup-act="pick-rest" data-group="' + gi + '" style="' + btnStyle + '">勾选其余</button>'
                    + '</div>'
                    + g.items.map(makeRow).join('')
                    + '</div>';
            });
        }

        if (report.versionGroups.length) {
            html += '<div style="margin-top:12px;font-size:13px;font-weight:700;color:#1d4ed8">同番号 · 不同版本</div>';
            report.versionGroups.forEach(function(g) {
                const sub = g.distinctSigs > 1
                    ? g.items.length + ' 个文件 · ' + g.distinctSigs + ' 个版本'
                    : g.items.length + ' 个文件 · 版本标记相同，但内容不同（可能不同压制）';
                html += '<div style="margin-top:6px;padding:8px 10px;border:1px solid #bfdbfe;border-radius:8px;background:#eff6ff">'
                    + '<div style="font-size:12px;font-weight:600;color:#1e40af">' + escapeHtml(g.fh) + ' <span style="font-weight:400;color:#6b7280">' + sub + '</span></div>'
                    + g.items.map(makeRow).join('')
                    + '</div>';
            });
        }

        if (!report.exactGroups.length && !report.versionGroups.length) {
            html += '<div style="margin-top:14px;padding:14px;text-align:center;font-size:13px;color:#059669">没有发现完全重复或同番号多版本的文件</div>';
        }
        html += '<div style="margin-top:10px;padding-top:8px;border-top:1px solid #f3f4f6;font-size:11px;color:#9ca3af">「定位」= 关掉面板并在列表里高亮该文件；「勾选」= 勾上 115 的复选框，确认无误后自己点删除。</div>';

        const overlay = document.createElement('div');
        overlay.id = 'rp-dup-overlay';
        overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:20px;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
        const panel = document.createElement('div');
        panel.style.cssText = 'width:min(640px,100%);max-height:80vh;overflow:auto;background:#fff;border-radius:12px;box-shadow:0 20px 50px rgba(0,0,0,.3);padding:14px 16px';
        panel.innerHTML = html;
        overlay.appendChild(panel);
        document.body.appendChild(overlay);

        overlay.addEventListener('click', function(e) {
            if (e.target === overlay) { closeDupPanel(); return; }
            const el = e.target.closest ? e.target.closest('[data-rp-dup-act]') : null;
            if (!el) return;
            const act = el.getAttribute('data-rp-dup-act');
            if (act === 'close') { closeDupPanel(); return; }
            if (act === 'locate') { locateFileItem(el.getAttribute('data-fid')); return; }
            if (act === 'pick') {
                const sel = toggleFileSelection(el.getAttribute('data-fid'));
                el.textContent = sel ? '取消勾选' : '勾选';
                return;
            }
            if (act === 'pick-rest') {
                const g = report.exactGroups[parseInt(el.getAttribute('data-group'), 10)];
                if (!g) return;
                // 保留第一个，其余勾上
                g.items.slice(1).forEach(function(it) { toggleFileSelection(it.fid, true); });
                el.textContent = '已勾选其余';
                el.disabled = true;
                el.style.opacity = '.6';
            }
        });
    }

    /**
     * 悬浮菜单「查重」：扫描当前目录，弹出排重面板
     */
    async function dupCheckAction() {
        const cid = getCurrentCid();
        let files = null;
        try {
            files = await getFolderFiles(cid, true);
        } catch (e) {
            console.log('[115RenamePlus] 扫描目录失败:', e);
        }
        if (!files || files.length === 0) {
            GM_notification(getDetails('', '获取当前目录文件列表失败'));
            return;
        }
        showDupPanel(buildDupReport(files));
    }

    /**
     * 收集新版 UI 当前选中的文件（fid + 文件名）
     */
    function collectSelectedFiles() {
        const selectors = [
            '.file-list-item input[type="checkbox"]:checked',
            '.file-list-item [aria-checked="true"]',
            '.file-list-item.checked',
            '.file-list-item.selected'
        ];
        const els = new Set();
        selectors.forEach(function(sel) {
            document.querySelectorAll(sel).forEach(function(el) {
                const item = el.closest && el.closest('.file-list-item');
                if (item) els.add(item);
            });
        });
        const out = [];
        els.forEach(function(item) {
            const fd = getFileDataFromElement(item);
            if (fd && fd.fid && String(fd.ico) !== '0') { out.push({ fid: fd.fid, name: fd.n }); return; }
            const nameEl = item.querySelector('.file-name-responsive');
            const name = nameEl ? (nameEl.getAttribute('title') || nameEl.innerText) : '';
            if (name) out.push({ fid: null, name: name });
        });
        return out;
    }

    /**
     * 改名前的同番号提示：当前目录里若已有「同番号、另一个版本」的文件（不在本次选择中），先提示一句
     * 只做提醒，不改流程；预检失败直接跳过
     */
    async function warnSameCodeBeforeRename() {
        if (!isNewUI()) return;
        try {
            const selected = collectSelectedFiles();
            if (selected.length === 0) return;
            const cid = getCurrentCid();
            const files = await getFolderFiles(cid);
            if (!files.length) return;

            const selectedFids = new Set(selected.filter(function(s) { return s.fid; }).map(function(s) { return String(s.fid); }));

            // 本次要改名的番号
            const wanted = new Map();
            selected.forEach(function(s) {
                const code = extractVideoCode(stripExt(s.name));
                if (!code || !code.fh) return;
                const key = normCode(code.fh);
                if (!key) return;
                if (!wanted.has(key)) wanted.set(key, { fh: code.fh, others: [] });
            });
            if (wanted.size === 0) return;

            // 目录里同番号、但不在本次选择中的文件
            files.forEach(function(f) {
                if (!f || !f.n || isFolderEntry(f)) return;
                const fid = String(f.fid || f.cid || '');
                if (selectedFids.has(fid)) return;
                const code = extractVideoCode(stripExt(f.n));
                if (!code || !code.fh) return;
                const w = wanted.get(normCode(code.fh));
                if (!w) return;
                const vi = versionInfo(f.n, code);
                w.others.push({ name: f.n, tags: vi.tags });
            });

            const lines = [];
            wanted.forEach(function(w) {
                if (w.others.length === 0) return;
                const desc = w.others.map(function(o) {
                    return o.name + (o.tags.length ? '（' + o.tags.join(' ') + '）' : '');
                });
                lines.push(w.fh + ' 目录里已有 ' + w.others.length + ' 个同番号文件：' + desc.join('；'));
            });
            if (lines.length === 0) return;

            const text = lines.slice(0, 4).join('\n') + (lines.length > 4 ? '\n…还有 ' + (lines.length - 4) + ' 个番号' : '');
            GM_notification({ text: text, title: '同番号文件提示', timeout: 8000 });
        } catch (e) {
            console.log('[115RenamePlus] 同番号预检失败:', e);
        }
    }

    /**
     * 清理引流站域名前缀（如 489155.com@ / hhd800.com@ / www.98T.la@ / 1start00558@）
     * @param title 原始文件名
     * @returns 清理后的文件名
     */
    function cleanDomainPrefix(title) {
        if (!title) return title;

        // 第1层：完整URL + @ 格式（覆盖 https://www.98T.la@ 等）
        title = title.replace(/(?:https?:\/\/)?(?:www\.)?[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?:\.[a-z]{2,})?@/gi, '');
        // 第2层：域名@ 格式（覆盖 489155.com@ / hhd800.com@ 等）
        title = title.replace(/^\s*[a-z0-9.-]+\.[a-z]{2,6}@/i, '');
        // 第3层：任意数字+字母@ 格式（覆盖 1start00558@ / javbus@ 等）
        title = title.replace(/^\s*[a-z0-9]+@/i, '');

        // 第4层：域名与番号之间**不是 @** 的那些写法（[HHD800.COM]ABC-123 /
        // HHD800.COM_ABC-123 / HHD800.COM ABC-123 / 【hhd800.com】ABC-123）。
        // 前三种是网盘转存时常见的形态，以前漏掉了：通用正则会把它连写成
        // HHD800 这种假番号，再补成 HHD-800 灌进服务端的待补队列（线上实测
        // HHD-800 被要过 11 次，排在队列第二，纯粹是脏数据）。
        // 番号本身永远不含「.」，所以「带点且带 TLD 的整段」只可能是域名。
        // **必须留够剩下的内容**：`ABC-123.mp4` 这种整串长得像域名的，摘掉就成空串
        // （调用方传进来的通常已经剥过后缀，这里兜住直接调用的情况）。
        let mDomain = title.match(/^[\s\[\(（【]*[a-z0-9][a-z0-9.\-]*\.[a-z]{2,6}(?![a-z0-9])[\s\]\)）】]*[ _-]?/i);
        if (mDomain && mDomain[0].length < title.length) {
            title = title.slice(mDomain[0].length);
        }

        // 特殊硬编码：无 @ 的前缀
        title = title
            .replace(/^BIG2048\.COM\s*/i, '')
            .replace(/^SIS001\s*/i, '');

        return title;
    }

    /**
     * 把番号整理成可用于搜索的形式
     * 网盘上常见的无连字符写法（ipzz00871 / cawd00676）直接拿去搜会 404，
     * 各站点收录的是 IPZZ-871 / CAWD-676，所以这里补上连字符并去掉补位的前导零。
     * 已经带连字符的番号（ABC-123 / STAR-590B / FC2-PPV-xxx）原样返回，不动。
     * @param fh 提取出来的番号
     * @returns {string} 搜索用的番号
     */
    function canonicalCode(fh) {
        if (!fh) return fh;
        let m = String(fh).match(/^([A-Z]+)(\d+)$/);
        if (!m) return fh;
        return m[1] + "-" + String(parseInt(m[2], 10));
    }

    /**
     * 把去零后的短番号补成 3 位再查一次
     * 有些番号站点按 3 位补零收录（ipvr00010 → IPVR-010），
     * 去掉前导零只剩一两位时模糊搜索容易搜不到，需要一个备选写法
     * @param query 已经过 canonicalCode 的番号
     * @returns {string|null} 补零后的番号，不需要补时返回 null
     */
    function paddedCode(query) {
        let m = String(query).match(/^([A-Z]+)-(\d{1,2})$/);
        if (!m) return null;
        return m[1] + "-" + m[2].padStart(3, "0");
    }

    /**
     * 比较番号时用的归一化：忽略连字符/下划线/空格，并忽略补位的前导零
     * 同一部片在不同站点会写成 IPX-15 或 IPX-015，不归一化就会漏匹配
     * @param s 番号
     * @returns {string} 归一化结果
     */
    function normCode(s) {
        if (!s) return "";
        let x = String(s).toUpperCase().replace(/[\s\-_]/g, '');
        if (x.startsWith("FC2")) x = x.replace(/PPV/g, "");
        return x.replace(/^([A-Z]+)0+(\d)/, '$1$2');
    }

    /**
     * 获取详细信息
     * @param text 内容
     * @param title 标题
     * @returns {{text: *, title: *, timeout: number}}
     */
    function getDetails(text, title) {
        return {
            text: text,
            title: title,
            timeout: 1000
        };
    }

    /**
     * 获取番号
     * @param title         源标题
	 * @param type			番号类型 fc2
     * @returns {{fh:string, part:string, fc2C:boolean}|false} 提取的番号，未识别到返回 false
     */
    function getVideoCode(title, type="nomal") {
        title = title.toUpperCase();

        // 清理引流站前缀（通用正则 + 特殊硬编码）
        title = cleanDomainPrefix(title);

        // 其他清理：分辨率、字幕组、来源标记等
        title = title
            .replace("1080P", "")
            .replace("720P", "")
            .replace("[JAV] [UNCENSORED]","")
            .replace("[THZU.CC]","")
            .replace("[22SHT.ME]","")
            .replace("[7SHT.ME]","");

        // 判断是否多集/分段：支持多种格式
        let part;

        // 特殊处理 -C（中文字幕标记），不要把它当成 part
        let fc2CFlag = false;
        // FC2 格式：FC2-PPV-xxxxxx-C / FC2-xxxxxx-C
        if (/FC2[-_ ]?(?:PPV[-_ ]?)?\d{5,8}[-_ ]C$/i.test(title)) {
            fc2CFlag = true;
            title = title.replace(/[-_ ]C$/i, "");
        }
        // 通用格式：XXXXX-XX-C（非 FC2 的番号）
        else if (/^[A-Z]{2,10}[-_ ]?\d{2,6}[-_ ]C$/i.test(title)) {
            fc2CFlag = true;
            title = title.replace(/[-_ ]C$/i, "");
        }

        // 发布组标记：HHB / HHB1 是压制版本标记，不属于番号
        // 不先摘掉的话，下面「通用」正则会连它的首字母一起吃掉（ipzz00871hhb → IPZZ00871H）
        // 只处理紧跟在番号数字后面的形式，避免误伤 HHB-123 这类以 HHB 开头的番号
        let mHhb = title.match(/(\d)[-_ ]?HHB(\d{1,2})?(?![A-Z0-9])/);
        if (mHhb) {
            if (mHhb[2]) part = mHhb[2];
            title = title.replace(mHhb[0], mHhb[1]);
        }

        // 传统格式：CD1, HD2, FHD3, PART4 等（只在文件名中找，不要从整段 title 末尾取，避免误把日期 03-19 当分段）
        if (!part) {
            part = title.match(/CD\d{1,2}/);
        }if (!part) {
            part = title.match(/HD\d{1,2}/);
        }if (!part) {
            part = title.match(/FHD\d{1,2}/);
        }if (!part) {
            part = title.match(/PART\d{1,2}/);
        }if (!part) {
            // 60fps 压制版分片：xxx_4K60fps1 / xxx_4K60fps2
            let m60 = title.match(/60FPS(\d{1,2})(?![0-9])/);
            if (m60) part = m60[1];
        }
        if (part){
            part = part.toString().match(/\d+/).toString();
        }

		let t = '';
		// 查 JavMeta 用的番号写法。**和 fh 有意分开**：fh 是写进文件名的形态
		// （沿用各站点习惯的裸号），而 JavMeta 库里無碼那几家存的是**带站点前缀**
		// 的键（`CARIB-101026-001` / `10MUSUME-101026_01` / `TOKYOHOT-kb1650`）。
		// 裸号送过去在四家共用的编号上分不出是哪一部，只会拿到「番号不唯一」。
		// 为 null 时调用方按 fh 走（普通番号不受影响）。
		let fhQuery = null;
		if (type=="fc2"){
			// 支持：
			// - FC2PPV-3281892 / FC2-PPV-3281892 / FC2 PPV 3281892
			// - 无 PPV 格式：FC2-745325 / FC2-745325-C
			// - 可带分段：FC2PPV-4679178-3 / FC2-PPV-4679178_4
			// - 可带字幕标记：...-C（中文字幕语义，不作为分段）
			// - FC 简写格式：FC4871181（引流站常见，自动补全为 FC2-PPV）

			// 先尝试匹配 FC + 5-8 位数字的简写格式（如 fc4871181）
			if (!t) {
				let mFcShort = title.match(/(?:^|[^A-Z0-9])FC[\-_ ]?(\d{5,8})(?:[\-_ ]?([0-9]{1,2}|[A-Z]))?(?:[\-_ ]?(C))?(?=$|[^A-Z0-9])/i);
				if (mFcShort) {
					let num = mFcShort[1];
					let partCandidate = mFcShort[2];
					let cFlag = mFcShort[3];
					t = "FC2-PPV-" + num;
					if (partCandidate && !part) {
						part = partCandidate;
					}
					if (cFlag) t += "-" + cFlag;
				}
			}

			// PPV 是可选的，匹配模式：FC2 后可选 PPV，然后是数字，可选分段，可选-C
			if (!t) {
				let m = title.match(/(?:^|[^A-Z0-9])(FC2)(?:[\-_ ]{0,2}(PPV))?[\-_ ]{0,2}(\d{5,8})(?:[\-_ ]{0,2}([0-9]{1,2}|[A-Z]))?(?:[\-_ ]{0,2}(C))?(?=$|[^A-Z0-9])/);
				if (m) {
					let num = m[3];
					let partCandidate = m[4];
					let cFlag = m[5];
					t = "FC2-PPV-" + num;
					// 如果存在分段且当前还没识别到 part，则记录下来（C 不是分段）
					if (partCandidate && !part) {
						part = partCandidate;
					}
					if (cFlag) t += "-" + cFlag;
					// FC2 已命中就别再掉进后面的通用规则里乱匹配
				}
			}

		}else {
			t = title.match(/T28[\-_]\d{3,4}/);
			// 一本道（序号固定 3 位）
			if (!t) {
				let m1p = title.match(/1PON(?:DO)?[\-_ ]?(\d{6})[\-_](\d{1,4})(?!\d)/);
				if (m1p) {
					// fh 仍是裸号（JavBus / JavDB 认它，保持老行为不变）；
					// JavMeta 库里存的是带站点前缀的键，走 fhQuery。
					// 序号要补到站点惯例的宽度：服务端 `1PONDO-101026-1` 是
					// notfound，`1PONDO-101026-001` 才命中。
					let seq = m1p[2].replace(/^0+(?=\d)/, "").padStart(3, "0");
					t = m1p[1] + "-" + seq;
					fhQuery = "1PONDO-" + m1p[1] + "-" + seq;
				}
			}if (!t) {
				//10MUSUME（序号固定 2 位）
				let m10mu = title.match(/10MU(?:SUME)?[\-_ ]?(\d{6})[\-_](\d{1,4})(?!\d)/);
				if (m10mu) {
					// 原来这里先 replace("10MUSUME","") 再 replace("10MUSUME-","")：
					// 第一条就把前缀连分隔符一起去掉了，剩下 `-101026_01`——
					// 带前导横线的「番号」服务端形状门直接判非法（queued:false），
					// 永远查不到。改成整段一起摘。
					let seq = m10mu[2].replace(/^0+(?=\d)/, "").padStart(2, "0");
					t = m10mu[1] + "-" + seq;
					fhQuery = "10MUSUME-" + m10mu[1] + "-" + seq;
				}
			}
			if (!t) {
				// PACOPACOMAMA（パコパコママ，序号 3 位）。**必须排在通用正则之前**：
				// 它的前缀长 12 个字母，通用那条 `[A-Z]{2,10}` 从第 3 个字符开始吃，
				// 得到 `COPACOMAMA-091726` —— 前缀残了、后面的序号也丢了，
				// 服务端只能当垃圾号记进待补队列。
				let mPaco = title.match(/PACOPACO(?:MAMA)?[\-_ ]?(\d{5,6})[\-_](\d{1,3})(?!\d)/);
				if (mPaco) {
					// 5 位的日期（`91726` = 091726）是老库里的另一种写法，补回 6 位
					let date = mPaco[1].padStart(6, "0");
					let seq = mPaco[2].padStart(3, "0");
					t = date + "-" + seq;
					fhQuery = "PACOPACOMAMA-" + date + "-" + seq;
				}
			}
			if (!t) {
				t = title.match(/HEYZO[\-_]{0,1}\d{4}/);
			}
			if (!t) {
				// Caribbeancom PR（javu 库里的前缀是 CARIBPR-；必须在 CARIB 之前）
				let mCaribPr = title.match(/CARIBPR[\-_ ]?(\d{6})[\-_]?(\d{1,3})(?!\d)/);
				if (mCaribPr) {
					let seq = mCaribPr[2].padStart(3, "0");
					t = mCaribPr[1] + "-" + seq;
					fhQuery = "CARIBPR-" + mCaribPr[1] + "-" + seq;
				}
			}
			if (!t) {
				// 加勒比（序号 3 位）
				let mCarib = title.match(/CARIB[\-_ ]?(\d{6})[\-_](\d{1,3})(?!\d)/);
				if (mCarib) {
					let seq = mCarib[2].padStart(3, "0");
					t = mCarib[1] + "-" + seq;
					fhQuery = "CARIB-" + mCarib[1] + "-" + seq;
				}
			}if (!t) {
				// 加勒比（CARIBBEAN / CARIBBEANCOM 是站点名，库里的番号前缀是
				// CARIB-；服务端只认 CARIB，`CARIBBEAN-101026-001` 实测 notfound）
				let mCaribbean = title.match(/CARIBBEAN(?:COM)?[\-_ ]?(\d{6})[\-_]?(\d{1,3})(?!\d)/);
				if (mCaribbean) {
					let seq = mCaribbean[2].padStart(3, "0");
					t = mCaribbean[1] + "-" + seq;
					fhQuery = "CARIB-" + mCaribbean[1] + "-" + seq;
				}
			}
			if (!t) {
				// 东京热（N 前必须是边界，否则会误匹配 MAAN-1190 内部的 N-1190）
				let mTokyo = title.match(/(?:^|[^A-Z0-9])(N[-_]\d{4})/);
				if (mTokyo) t = mTokyo[1];
			}
			if (!t) {
				// 东京热用商品 id（kb1650 / k0001 / n1234）。**这个 id 不可逆**：
				// 走通用正则会变成 KB-1650 / K-1，服务端只认 `TOKYOHOT-<product id>`，
				// 所以文件名里带 TOKYOHOT / 東京熱 标记时保留原始 id。
				let mTh = title.match(/(?:TOKYO[\-_ ]?HOT|東京熱)[\s\-_\[\]【】]*([A-Z]{0,2}\d{3,5})/i);
				if (mTh) {
					t = mTh[1];
					fhQuery = "TOKYOHOT-" + mTh[1].toLowerCase();
				}
			}
			if (!t) {
				// Jukujo-Club | 熟女俱乐部
				t = title.match(/JUKUJO[\-_]\d{4}/);
			}

			// 通用
			if (!t) {
				// 允许末尾 1 个字母分段（如 STAR-590B）
				// 放宽字母数量限制到 2-10 个（支持 DANDYA-013 等长字母番号）
				// 放宽数字部分到 2-6 位（支持 LAFBD-41 等短数字番号）
				t = title.match(/[A-Z]{2,10}[\-_]{0,1}\d{2,6}[A-Z]?/);
			}
			if (!t) {
				t = title.match(/\d{6}[\-_]\d{2,4}/);
			}
			if (!t) {
				t = title.match(/[A-Z]+\d{3,5}/);
			}
			if (!t) {
				t = title.match(/[A-Za-z]+[\-_]{0,1}\d+/);
			}
			if (!t) {
				t = title.match(/\d+[\-_]{0,1}\d+/);
			}
		}

        if (!t) {
            return false;
        }
        if (t) {
            let tStr = t.toString();

            // 先把番号里的 _ 统一成 -，避免后面处理分段时漏判
            tStr = tStr.replace(/_/g, "-");

            // 从"番号本身"里识别并剥离尾部分段（避免误把日期 2015-03-19 的 -19 当分段）
            // 1) 数字分段：FC2-PPV-4679178-3 / FC2-PPV-4679178_4
            // 2) 字母分段：STAR-590A
            // 注意：-C 是中文字幕标记，不是分段，要排除

            // 先检查是否是 FC2-xxxxxx-C 格式，如果是，先把 -C 临时去掉，避免误判为分段
            let tempC = "";
            if (/FC2[-_ ]?(?:PPV[-_ ]?)?\d{5,8}[-_ ]C$/i.test(tStr)) {
                tempC = "C";
                tStr = tStr.replace(/[-_ ]C$/i, "");
            }

            // 区分真正的分段（CD1/HD2 等）和番号中的数字（LAFBD-41 中的 41）
            if (!part) {
                let mNum = tStr.match(/^(.*?)-(\d{1,2})$/);
                if (mNum) {
                    let prefix = mNum[1];
                    let suffix = mNum[2];
                    // 只有当前缀是传统分段标识时才分割
                    if (prefix.match(/^(CD|HD|FHD|HHB|DISC|PART)$/i)) {
                        tStr = prefix;
                        part = suffix;
                    } else {
                        // 数字是番号一部分，保留完整番号
                    }
                }
            }
            if (!part) {
                let mLetter = tStr.match(/^(.+?)([A-Z])$/);
                if (mLetter && /[0-9][A-Z]$/.test(tStr)) {
                    tStr = mLetter[1];
                    part = mLetter[2];
                }
            }

            // 把临时移除的 -C 标记记录到 fc2CFlag，让后续逻辑处理
            if (tempC && !fc2CFlag) {
                fc2CFlag = true;
            }

            return{
                fh: tStr,
                part: part,
                // FC2-C 字幕标记：如果之前移除了 -C，这里告诉调用者这是中文字幕版本
                fc2C: fc2CFlag || undefined,
                // 查 JavMeta 用的写法（带站点前缀的無碼号 / 东京热商品 id）；
                // 普通番号是 null，调用方自己按 fh 走
                fhQuery: fhQuery || undefined,
            };
        }
    }

})();
