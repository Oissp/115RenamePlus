// ==UserScript==
// @name                115DupCheck
// @namespace           https://github.com/Oissp/115RenamePlus/
// @version             0.1.0-beta.4
// @updateURL           https://raw.githubusercontent.com/Oissp/115RenamePlus/master/115DupCheck.user.js
// @downloadURL         https://raw.githubusercontent.com/Oissp/115RenamePlus/master/115DupCheck.user.js
// @description         115 网盘目录排重：找出完全重复的文件和同番号多版本，一键移入「待核对」子目录集中核对
// @author              db117, FAN0926, LSD08KM
// @license             MIT
// @match               https://115.com/*
// @match               https://web.115.com/*
// @grant               GM_notification
// @grant               GM_xmlhttpRequest
// @grant               GM_getValue
// @grant               GM_setValue
// @grant               unsafeWindow
// @connect             webapi.115.com
// ==/UserScript==

(function () {
    'use strict';

    // 移入的目标子目录名（在当前目录下自动创建）
    const REVIEW_FOLDER = '待核对';
    // 悬浮按钮位置存储键
    const FLOAT_POS_KEY = '115dupcheck_float_pos';
    // 目录列表缓存：面板里的连续操作（定位/勾选/移入）共用
    const FOLDER_SCAN_TTL = 60 * 1000;
    let folderScanCache = { cid: null, ts: 0, files: null };
    // 最近一次扫描结果（面板操作后在这个对象上改动再重绘）
    let lastReport = null;
    let floatCleanup = null;

    const ICON_DUP = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';

    const FLOAT_STYLE = `
        [data-rp-dup-float]{position:fixed;right:20px;bottom:136px;z-index:2147483646;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;-webkit-user-select:none;user-select:none}
        html body [data-rp-dup-btn]{display:flex!important;align-items:center!important;gap:6px!important;padding:9px 16px!important;border:none!important;border-radius:999px!important;cursor:grab;background:linear-gradient(135deg,#0ea5e9,#6366f1)!important;color:#fff!important;font-size:13px!important;font-weight:600!important;line-height:1!important;box-shadow:0 4px 16px rgba(14,165,233,.35)!important;transition:transform .15s,box-shadow .15s}
        html body [data-rp-dup-btn]:hover{transform:translateY(-2px)!important;box-shadow:0 6px 22px rgba(14,165,233,.5)!important}
    `;

    /* ===================== 小工具 ===================== */

    function notify(text, title, timeout) {
        try {
            GM_notification({ text: String(text || ''), title: title || '查重', timeout: timeout || 2000 });
        } catch (e) {}
    }

    function sleep(ms) {
        return new Promise(function(resolve) { setTimeout(resolve, ms); });
    }

    function escapeHtml(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    /**
     * 去掉扩展名（与 115RenamePlus 的改名流程一致，取最后一个点之前的部分）
     */
    function stripExt(name) {
        const s = String(name || '');
        const i = s.lastIndexOf('.');
        return i > 0 ? s.substring(0, i) : s;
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
     * 115 列表接口里判断是不是文件夹：列表项带 ico（0=文件夹，1=文件），没有 ico 时看有没有 fid
     */
    function isFolderEntry(f) {
        if (!f) return true;
        const ico = f.ico === undefined || f.ico === null ? '' : String(f.ico);
        if (ico === '0' || ico === 'folder') return true;
        if (ico) return false; // 文件：接口里的 ico 是扩展名（mp4 / mkv …），不是 0/1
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

    function getCurrentCid() {
        const url = new URL(window.location.href);
        return url.searchParams.get('cid') || '0';
    }

    function isNewUI() {
        if (/\/storage\/netdisk/.test(location.href)) return true;
        return document.querySelector('.file-list-item') !== null &&
               document.querySelector('iframe[rel="wangpan"]') === null;
    }

    function isOnFilePage() {
        if (/\/storage\/netdisk/.test(location.href)) return true;
        return document.querySelector('.file-list-item') !== null
            || document.querySelector('iframe[rel="wangpan"]') !== null;
    }

    /* ===================== 115 接口 ===================== */

    /**
     * 通过 API 获取当前目录的文件列表（新版UI，支持分页）
     * @param cid        目录 id
     * @param extraQuery 附加查询参数，如 show_sha=1
     */
    async function fetchFileListByAPI(cid, extraQuery) {
        // 115 列表接口单页最多 1150 条；大目录用大页，9886 个文件只要 9 个请求
        const PAGE_SIZE = 1150;
        let allFiles = [];
        let offset = 0;

        while (true) {
            const apiUrl = 'https://webapi.115.com/files?aid=1&cid=' + cid + '&offset=' + offset + '&limit=' + PAGE_SIZE + '&type=0&show_dir=1&fc_mix=1&natsort=1&format=json' + (extraQuery ? '&' + extraQuery : '');

            const data = await new Promise(function(resolve) {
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
                    onerror: function() { resolve(null); }
                });
            });

            if (!data || !data.data) break;

            allFiles = allFiles.concat(data.data);
            if (data.data.length < PAGE_SIZE) break;
            offset += PAGE_SIZE;
        }

        return allFiles.length > 0 ? allFiles : null;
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

    function postForm(url, body) {
        return new Promise(function(resolve) {
            GM_xmlhttpRequest({
                method: 'POST',
                url: url,
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                    'Origin': 'https://115.com',
                    'Referer': 'https://115.com/'
                },
                data: body,
                withCredentials: true,
                onload: function(resp) {
                    try { resolve(JSON.parse(resp.responseText)); }
                    catch (e) { resolve(null); }
                },
                onerror: function() { resolve(null); }
            });
        });
    }

    /* ===================== 番号解析（与 115RenamePlus 同一套规则） ===================== */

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

function normCode(s) {
        if (!s) return "";
        let x = String(s).toUpperCase().replace(/[\s\-_]/g, '');
        if (x.startsWith("FC2")) x = x.replace(/PPV/g, "");
        return x.replace(/^([A-Z]+)0+(\d)/, '$1$2');
    }

function extractVideoCode(file_name, site) {
        // 「FC + 5~8 位数字」的简写（FC4871181）也要认出来——它不含 `FC2` 字样，
        // 只测 /FC2/ 会漏到通用正则里，被啃成 `FC-487118`（一个不存在的番号）。
        if (site === 'fc2' || /FC2(?:[-_ ]?PPV)?/i.test(file_name) ||
            /(?:^|[^A-Z0-9])FC[\-_ ]?\d{5,8}/i.test(file_name)) {
            return getVideoCode(file_name, 'fc2');
        }
        return getVideoCode(file_name);
    }

    /* ===================== 排重分析 ===================== */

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
     * 名字看起来像「副本」：xxx (1).mp4 / xxx（2）.mp4 / xxx 副本 / xxx - 副本 / xxx copy
     */
    function looksLikeCopy(name) {
        const base = stripExt(name).trim();
        if (/[\(（]\s*\d+\s*[\)）]\s*$/.test(base)) return true;
        if (/(?:副本|拷贝|复件|copy)\s*[\(（]?\s*\d*\s*[\)）]?\s*$/i.test(base)) return true;
        return false;
    }

    /**
     * 完全重复的一组里挑「原件」：优先名字里没有（1）/副本 这类后缀的那个
     */
    function pickKeeper(items) {
        const clean = items.filter(function(it) { return !looksLikeCopy(it.name); });
        return clean.length ? clean[0] : items[0];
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
                items: items.map(function(f) {
                    const fid = f.fid || f.cid;
                    return { fid: fid, fids: [String(fid)], name: f.n, size: fileSize(f) };
                })
            });
        });

        // 2) 同番号：归一化番号相同即同组，再看版本标签是否一致
        const byCode = new Map();
        list.forEach(function(f) {
            const code = extractVideoCode(stripExt(f.n));
            if (!code || !code.fh) return;
            const key = normCode(code.fh);
            if (!key) return;
            if (!byCode.has(key)) byCode.set(key, { key: key, fh: code.fh, items: [] });
            const vi = versionInfo(f.n, code);
            const fid = f.fid || f.cid;
            byCode.get(key).items.push({
                fid: fid,
                fids: [String(fid)],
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
                if (it.sha && seen[it.sha]) {
                    seen[it.sha].fids = seen[it.sha].fids.concat(it.fids);
                    return;
                }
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

    /* ===================== 列表定位 / 勾选 ===================== */

    function getReactFiberKey(el) {
        return Object.keys(el).find(function(k) { return k.startsWith('__reactFiber'); });
    }

    function getFileDataFromElement(el) {
        if (!el) return null;
        const fiberKey = getReactFiberKey(el);
        if (fiberKey) {
            const fiber = el[fiberKey];
            let fileData = fiber && fiber.child && fiber.child.memoizedProps && fiber.child.memoizedProps.file;
            if (!fileData) {
                fileData = fiber && fiber.return && fiber.return.memoizedProps && fiber.return.memoizedProps.file;
            }
            if (!fileData) {
                let current = fiber && fiber.return;
                for (let i = 0; i < 5 && current; i++) {
                    if (current.memoizedProps && current.memoizedProps.file) {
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

    function getItemFileData(item) {
        const fileData = getFileDataFromElement(item);
        if (fileData) return fileData;
        const dataIndex = item.getAttribute('data-index');
        if (dataIndex !== null) {
            try {
                const raw = localStorage.getItem('115life_file_list_persist');
                if (raw) {
                    const files = JSON.parse(raw).state && JSON.parse(raw).state.files;
                    if (Array.isArray(files)) return files[parseInt(dataIndex)] || null;
                }
            } catch (e) {}
        }
        return null;
    }

    /**
     * 旧版界面（iframe[rel=wangpan]）的文档；新版界面返回 null
     */
    function getWanpanDoc() {
        const fr = document.querySelector("iframe[rel='wangpan']");
        try { return fr && fr.contentDocument ? fr.contentDocument : null; } catch (e) { return null; }
    }

    function isOldUIItem(el) {
        return !!(el && el.closest && !el.classList.contains('file-list-item'));
    }

    /**
     * 在已渲染的列表项里找目标文件，依次尝试：
     * 新版界面：React Fiber 的 fid → data-index → 文件名
     * 旧版界面：iframe 里的 [file_id] → [title]
     */
    function findItemInDom(fid, name) {
        const items = document.querySelectorAll('.file-list-item');
        if (items.length > 0) {
            if (fid) {
                for (const item of items) {
                    const fd = getItemFileData(item);
                    if (fd && (String(fd.fid) === String(fid) || String(fd.cid) === String(fid))) return item;
                }
            }
            if (name) {
                for (const item of items) {
                    const el = item.querySelector('.file-name-responsive');
                    if (!el) continue;
                    const t = el.getAttribute('title') || el.textContent || '';
                    if (t.trim() === String(name).trim()) return item;
                }
            }
            return null;
        }

        // 旧版界面：列表在 iframe 里
        const doc = getWanpanDoc();
        if (!doc) return null;
        if (fid) {
            for (const el of doc.querySelectorAll('li[file_id], [file_id]')) {
                if (String(el.getAttribute('file_id')) === String(fid)) return el;
            }
        }
        if (name) {
            const target = String(name).trim();
            for (const el of doc.querySelectorAll('li[title], [title]')) {
                const t = (el.getAttribute('title') || '').trim();
                if (t === target) return el;
            }
        }
        return null;
    }

    function isItemSelected(item) {
        if (item.classList && item.classList.contains('selected')) return true;
        return item.querySelector('input[type="checkbox"]:checked') !== null
            || item.querySelector('[aria-checked="true"]') !== null
            || item.classList.contains('checked');
    }

    function findScrollContainer() {
        const first = document.querySelector('.file-list-item');
        let el = first ? first.parentElement : null;
        while (el && el !== document.body && el !== document.documentElement) {
            const style = window.getComputedStyle(el);
            if (/(auto|scroll|overlay)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 20) return el;
            el = el.parentElement;
        }
        return document.scrollingElement || document.documentElement;
    }

    /**
     * 旧版界面：点 iframe 里的「加载全部」，把整页文件都渲染出来再找
     * 文件太多（>600）时整页渲染会把标签页卡死，直接放弃
     */
    async function findInOldUIByLoadingAll(fid, name) {
        const doc = getWanpanDoc();
        if (!doc) return null;
        const btn = doc.querySelector(".page-operate a[menu='load_all_file'], .page-operate a[menu=load_all_file]");
        if (!btn) return null;
        const m = (btn.getAttribute('onclick') || '').match(/load_all_files\s*,\s*(\d+)/);
        const total = m ? parseInt(m[1], 10) : 0;
        if (total > 600) return null;
        try { btn.click(); } catch (e) { return null; }
        for (let i = 0; i < 30; i++) {
            await sleep(300);
            const item = findItemInDom(fid, name);
            if (item) return item;
        }
        return null;
    }

    /**
     * 找列表项
     * - 新版界面：目录文件多时 115 只渲染视口附近的行，找不到就从上到下滚一遍边滚边找
     * - 旧版界面：列表是 iframe 分页的；找不到时（文件少）试着点「加载全部」
     * @returns {Promise<Element|null>}
     */
    async function findItemScrolling(fid, name) {
        let item = findItemInDom(fid, name);
        if (item) return item;

        if (getWanpanDoc() && document.querySelectorAll('.file-list-item').length === 0) {
            return await findInOldUIByLoadingAll(fid, name);
        }

        const container = findScrollContainer();
        if (!container) return null;
        const prevTop = container.scrollTop;

        container.scrollTop = 0;
        await sleep(200);
        item = findItemInDom(fid, name);
        if (item) return item;

        const step = Math.max(200, Math.round((container.clientHeight || 600) * 0.8));
        for (let guard = 0; guard < 500; guard++) {
            const before = container.scrollTop;
            container.scrollTop = before + step;
            await sleep(180);
            item = findItemInDom(fid, name);
            if (item) return item;
            if (container.scrollTop === before) break; // 到底了
        }
        container.scrollTop = prevTop;
        return null;
    }

    /**
     * 在 115 列表里滚动并高亮目标文件
     */
    async function locateFileItem(fid, name) {
        const item = await findItemScrolling(fid, name);
        if (!item) {
            notify('列表里没翻到这个文件，可能目录页数太多或列表结构变了', '查重');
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
     * @returns {Promise<boolean>} 操作后是否处于选中状态
     */
    async function toggleFileSelection(fid, name) {
        const item = await findItemScrolling(fid, name);
        if (!item) return false;
        // 旧版界面：真正能切换选中的是 li 里的 div.checkbox（直接点 input 不会触发选中）
        if (isOldUIItem(item)) {
            const box = item.querySelector('.checkbox');
            if (box) { box.click(); return isItemSelected(item); }
        }
        const checkbox = item.querySelector('input[type="checkbox"]');
        if (checkbox) { checkbox.click(); return isItemSelected(item); }
        const ariaEl = item.querySelector('[aria-checked]');
        if (ariaEl) { ariaEl.click(); return isItemSelected(item); }
        // 最后兜底：点一下整行
        item.click();
        return isItemSelected(item);
    }

    /* ===================== 移入「待核对」 ===================== */

    /**
     * 确保当前目录下有「待核对」子目录，返回它的 cid
     */
    async function ensureReviewFolder(cid) {
        let files = await getFolderFiles(cid, true);
        const existing = files.find(function(f) { return isFolderEntry(f) && f.n === REVIEW_FOLDER; });
        if (existing) return existing.cid || existing.fid;

        const res = await postForm('https://webapi.115.com/files/add',
            'pid=' + encodeURIComponent(cid) + '&cname=' + encodeURIComponent(REVIEW_FOLDER));
        if (res && res.state) {
            if (res.cid || res.file_id) return String(res.cid || res.file_id);
            // 响应里没给 cid 就再查一次目录
            files = await getFolderFiles(cid, true);
            const f = files.find(function(x) { return isFolderEntry(x) && x.n === REVIEW_FOLDER; });
            if (f) return f.cid || f.fid;
        }
        return null;
    }

    function buildIdsQuery(fids) {
        return fids.map(function(fid, i) {
            return 'fid%5B' + i + '%5D=' + encodeURIComponent(fid);
        }).join('&');
    }

    function buildMoveBody(targetCid, fids) {
        return 'pid=' + encodeURIComponent(targetCid) + '&' + buildIdsQuery(fids);
    }

    /**
     * 删除文件：115 是先移进回收站（可恢复），不是永久删除
     * @returns {Promise<number>} 实际删掉的文件数
     */
    async function deleteFilesFrom115(fids) {
        const list = (fids || []).map(String).filter(Boolean);
        if (list.length === 0) return 0;
        const res = await postForm('https://webapi.115.com/rb/delete', buildIdsQuery(list));
        if (!res || !res.state) {
            const msg = res && (res.error || res.msg || res.message);
            notify('删除失败' + (msg ? '：' + msg : ''), '查重');
            return 0;
        }
        removeItemsFromReport(list);
        folderScanCache.ts = 0;
        return list.length;
    }

    /**
     * 把报告里的若干条目移进「待核对」文件夹
     * @param items 报告条目（每个带 fids 数组，或单个 fid）
     * @returns {Promise<number>} 实际移走的文件数
     */
    async function moveFilesToReview(items) {
        const fids = [];
        (items || []).forEach(function(it) {
            const arr = (it.fids && it.fids.length) ? it.fids : [it.fid];
            arr.forEach(function(f) { if (f) fids.push(String(f)); });
        });
        if (fids.length === 0) return 0;

        const cid = getCurrentCid();
        const targetCid = await ensureReviewFolder(cid);
        if (!targetCid) {
            notify('创建「' + REVIEW_FOLDER + '」文件夹失败', '查重');
            return 0;
        }

        const res = await postForm('https://webapi.115.com/files/move', buildMoveBody(targetCid, fids));
        if (!res || !res.state) {
            const msg = res && (res.error || res.msg || res.message);
            notify('移入「' + REVIEW_FOLDER + '」失败' + (msg ? '：' + msg : ''), '查重');
            return 0;
        }

        removeItemsFromReport(fids);
        folderScanCache.ts = 0; // 目录内容变了，缓存作废
        return fids.length;
    }

    function removeItemsFromReport(fids) {
        const moved = new Set(fids.map(String));
        if (!lastReport) return;

        function prune(groups) {
            for (let i = groups.length - 1; i >= 0; i--) {
                const g = groups[i];
                g.items = g.items.filter(function(it) {
                    const arr = (it.fids && it.fids.length) ? it.fids : [it.fid];
                    return !arr.some(function(f) { return moved.has(String(f)); });
                });
                if (g.items.length < 2) groups.splice(i, 1);
            }
        }
        prune(lastReport.exactGroups);
        prune(lastReport.versionGroups);
        lastReport.versionGroups.forEach(function(g) {
            g.distinctSigs = new Set(g.items.map(function(i) { return i.sig; })).size;
        });
    }

    function findReportItemByFid(fid) {
        const target = String(fid);
        if (!lastReport) return null;
        const pools = lastReport.exactGroups.concat(lastReport.versionGroups);
        for (const g of pools) {
            for (const it of g.items) {
                const arr = (it.fids && it.fids.length) ? it.fids : [it.fid];
                if (String(it.fid) === target || arr.some(function(f) { return String(f) === target; })) return it;
            }
        }
        return null;
    }

    function refreshListSoon() {
        setTimeout(function() {
            try {
                if (typeof unsafeWindow.refreshNetdiskFileList === 'function') {
                    unsafeWindow.refreshNetdiskFileList();
                }
            } catch (e) {}
        }, 400);
    }

    /* ===================== 面板 ===================== */

    function closeDupPanel() {
        const old = document.getElementById('rp-dup-overlay');
        if (old) old.remove();
    }

    function showDupPanel(report) {
        closeDupPanel();

        const btnStyle = 'border:1px solid #d1d5db;background:#fff;color:#374151;border-radius:6px;padding:1px 8px;font-size:12px;line-height:18px;cursor:pointer;margin-left:6px;white-space:nowrap';
        const chipStyle = 'display:inline-block;margin-left:4px;padding:0 5px;border-radius:5px;background:#e0e7ff;color:#3730a3;font-size:11px;line-height:16px';
        const rowBtn = function(act, it, label) {
            return '<button data-rp-dup-act="' + act + '" data-fid="' + escapeHtml(it.fid) + '" data-name="' + escapeHtml(it.name) + '" style="' + btnStyle + '">' + label + '</button>';
        };
        const makeRow = function(it) {
            const chips = (it.tags || []).map(function(t) { return '<span style="' + chipStyle + '">' + escapeHtml(t) + '</span>'; }).join('')
                + (it.fids && it.fids.length > 1 ? '<span style="' + chipStyle + '">×' + it.fids.length + ' 份</span>' : '');
            return '<div style="display:flex;align-items:center;gap:6px;padding:5px 0;border-top:1px dashed #e5e7eb">'
                + '<span style="flex:1;min-width:0;word-break:break-all;font-size:12px;color:#111827">' + escapeHtml(it.name) + chips + '</span>'
                + '<span style="flex:none;font-size:11px;color:#6b7280;white-space:nowrap">' + formatFileSize(it.size) + '</span>'
                + rowBtn('locate', it, '定位') + rowBtn('pick', it, '勾选') + rowBtn('move', it, '移入')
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
                const wasted = g.size * (g.items.length - 1);
                html += '<div style="margin-top:6px;padding:8px 10px;border:1px solid #fecaca;border-radius:8px;background:#fef2f2">'
                    + '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px">'
                    + '<span style="font-size:12px;font-weight:600;color:#991b1b">' + (g.code ? escapeHtml(g.code) + ' · ' : '') + '×' + g.items.length + ' · 每个 ' + formatFileSize(g.size) + ' · 可省 ' + formatFileSize(wasted) + '</span>'
                    + '<button data-rp-dup-act="keep-del" data-group="' + gi + '" style="' + btnStyle + '" title="保留不带（1）/副本 这类后缀的那个，其余删除（进 115 回收站，可恢复）">保留原件，其余删除</button>'
                    + '</div>'
                    + g.items.map(makeRow).join('')
                    + '</div>';
            });
        }

        if (report.versionGroups.length) {
            html += '<div style="margin-top:12px;display:flex;align-items:center;justify-content:space-between;gap:8px">'
                + '<span style="font-size:13px;font-weight:700;color:#1d4ed8">同番号 · 不同版本</span>'
                + '<button data-rp-dup-act="move-all-versions" style="' + btnStyle + '" title="把所有同番号多版本的文件都移入「' + REVIEW_FOLDER + '」">整类移入</button>'
                + '</div>';
            report.versionGroups.forEach(function(g, gi) {
                const sub = g.distinctSigs > 1
                    ? g.items.length + ' 个文件 · ' + g.distinctSigs + ' 个版本'
                    : g.items.length + ' 个文件 · 版本标记相同，但内容不同（可能不同压制）';
                html += '<div style="margin-top:6px;padding:8px 10px;border:1px solid #bfdbfe;border-radius:8px;background:#eff6ff">'
                    + '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px">'
                    + '<span style="font-size:12px;font-weight:600;color:#1e40af">' + escapeHtml(g.fh) + ' <span style="font-weight:400;color:#6b7280">' + sub + '</span></span>'
                    + '<button data-rp-dup-act="move-group" data-group="' + gi + '" style="' + btnStyle + '">整组移入</button>'
                    + '</div>'
                    + g.items.map(makeRow).join('')
                    + '</div>';
            });
        }

        if (!report.exactGroups.length && !report.versionGroups.length) {
            html += '<div style="margin-top:14px;padding:14px;text-align:center;font-size:13px;color:#059669">没有发现完全重复或同番号多版本的文件</div>';
        }
        html += '<div style="margin-top:10px;padding-top:8px;border-top:1px solid #f3f4f6;font-size:11px;color:#9ca3af">「定位」= 关掉面板并在列表里高亮该文件（文件多会自动向下翻找）；「勾选」= 勾上 115 的复选框；「移入」= 移到当前目录下的「' + REVIEW_FOLDER + '」文件夹。完全重复组的「保留原件，其余删除」会进 115 回收站，可恢复。列表没刷新的话手动刷新一下。</div>';

        const overlay = document.createElement('div');
        overlay.id = 'rp-dup-overlay';
        overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:20px;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
        const panel = document.createElement('div');
        panel.style.cssText = 'width:min(660px,100%);max-height:80vh;overflow:auto;background:#fff;border-radius:12px;box-shadow:0 20px 50px rgba(0,0,0,.3);padding:14px 16px';
        panel.innerHTML = html;
        overlay.appendChild(panel);
        document.body.appendChild(overlay);

        overlay.addEventListener('click', async function(e) {
            if (e.target === overlay) { closeDupPanel(); return; }
            const el = e.target.closest ? e.target.closest('[data-rp-dup-act]') : null;
            if (!el || el.disabled) return;
            const act = el.getAttribute('data-rp-dup-act');

            if (act === 'close') { closeDupPanel(); return; }

            if (act === 'locate') {
                el.disabled = true;
                el.textContent = '定位中…';
                const ok = await locateFileItem(el.getAttribute('data-fid'), el.getAttribute('data-name'));
                if (!ok) { el.disabled = false; el.textContent = '定位'; }
                return;
            }

            if (act === 'pick') {
                el.disabled = true;
                const sel = await toggleFileSelection(el.getAttribute('data-fid'), el.getAttribute('data-name'));
                el.disabled = false;
                if (!sel) { notify('没能在列表里找到并勾选该文件', '查重'); return; }
                el.textContent = sel ? '取消勾选' : '勾选';
                return;
            }

            if (act === 'move') {
                const it = findReportItemByFid(el.getAttribute('data-fid'));
                if (!it) return;
                el.disabled = true;
                el.textContent = '移入中…';
                const n = await moveFilesToReview([it]);
                if (n > 0) {
                    refreshListSoon();
                    showDupPanel(lastReport);
                } else {
                    el.disabled = false;
                    el.textContent = '移入';
                }
                return;
            }

            if (act === 'keep-del') {
                const g = lastReport && lastReport.exactGroups[parseInt(el.getAttribute('data-group'), 10)];
                if (!g) return;
                const keeper = pickKeeper(g.items);
                const others = g.items.filter(function(it) { return it !== keeper; });
                if (others.length === 0) return;
                const fids = [];
                others.forEach(function(it) {
                    const arr = (it.fids && it.fids.length) ? it.fids : [it.fid];
                    arr.forEach(function(f) { if (f) fids.push(String(f)); });
                });
                if (fids.length === 0) return;
                if (!window.confirm('删除 ' + fids.length + ' 个重复文件（移进 115 回收站，可恢复），保留「' + keeper.name + '」，继续？')) return;
                el.disabled = true;
                el.textContent = '删除中…';
                const n = await deleteFilesFrom115(fids);
                if (n > 0) {
                    notify('已保留「' + keeper.name + '」，删除 ' + n + ' 个重复文件（进回收站）', '查重', 5000);
                    refreshListSoon();
                    showDupPanel(lastReport);
                } else {
                    el.disabled = false;
                    el.textContent = '保留原件，其余删除';
                }
                return;
            }

            if (act === 'move-all-versions') {
                const items = [];
                (lastReport ? lastReport.versionGroups : []).forEach(function(g) {
                    g.items.forEach(function(it) { items.push(it); });
                });
                if (items.length === 0) return;
                el.disabled = true;
                el.textContent = '移入中…';
                const n = await moveFilesToReview(items);
                if (n > 0) {
                    notify(n + ' 个同番号多版本文件已移入「' + REVIEW_FOLDER + '」', '查重', 5000);
                    refreshListSoon();
                    showDupPanel(lastReport);
                } else {
                    el.disabled = false;
                    el.textContent = '整类移入';
                }
                return;
            }

            if (act === 'move-group') {
                const g = lastReport && lastReport.versionGroups[parseInt(el.getAttribute('data-group'), 10)];
                if (!g) return;
                el.disabled = true;
                el.textContent = '移入中…';
                const n = await moveFilesToReview(g.items);
                if (n > 0) {
                    notify(n + ' 个文件已移入「' + REVIEW_FOLDER + '」', '查重', 5000);
                    refreshListSoon();
                    showDupPanel(lastReport);
                } else {
                    el.disabled = false;
                    el.textContent = '整组移入';
                }
            }
        });
    }

    /* ===================== 入口 ===================== */

    let scanning = false;

    function setButtonBusy(busy) {
        const btn = document.querySelector('[data-rp-dup-btn]');
        if (!btn) return;
        const label = btn.querySelector('span');
        if (label) label.textContent = busy ? '扫描中…' : '查重';
        btn.style.opacity = busy ? '.7' : '';
        btn.style.pointerEvents = busy ? 'none' : '';
    }

    async function dupCheckAction() {
        if (scanning) return;
        scanning = true;
        setButtonBusy(true);
        try {
            const cid = getCurrentCid();
            let files = null;
            try {
                files = await getFolderFiles(cid, true);
            } catch (e) {
                console.log('[115DupCheck] 扫描目录失败:', e);
            }
            if (!files || files.length === 0) {
                notify('获取当前目录文件列表失败', '查重');
                return;
            }
            lastReport = buildDupReport(files);
            showDupPanel(lastReport);
            console.log('[115DupCheck] 扫描完成', lastReport.total, '个文件；完全重复', lastReport.exactGroups.length, '组；同番号多版本', lastReport.versionGroups.length, '组');
        } finally {
            scanning = false;
            setButtonBusy(false);
        }
    }

    /* ===================== 悬浮按钮 ===================== */

    function ensureStyle() {
        if (document.getElementById('rp-dupcheck-style')) return;
        const style = document.createElement('style');
        style.id = 'rp-dupcheck-style';
        style.textContent = FLOAT_STYLE;
        document.head.appendChild(style);
    }

    function createButton() {
        if (typeof floatCleanup === 'function') floatCleanup();
        const old = document.querySelector('[data-rp-dup-float]');
        if (old) old.remove();

        ensureStyle();
        const wrap = document.createElement('div');
        wrap.setAttribute('data-rp-dup-float', 'true');
        const btn = document.createElement('button');
        btn.setAttribute('data-rp-dup-btn', 'true');
        btn.innerHTML = ICON_DUP + '<span>查重</span>';
        wrap.appendChild(btn);
        document.body.appendChild(wrap);

        let dragging = false, moved = false, sx = 0, sy = 0, sl = 0, st = 0;

        function onDown(e) {
            if (e.button !== 0) return;
            e.preventDefault();
            dragging = true;
            moved = false;
            sx = e.clientX; sy = e.clientY;
            const rect = wrap.getBoundingClientRect();
            sl = rect.left; st = rect.top;
        }
        function onMove(e) {
            if (!dragging) return;
            if (!(e.buttons & 1)) { dragging = false; return; }
            const dx = e.clientX - sx, dy = e.clientY - sy;
            if (!moved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) moved = true;
            if (moved) {
                const maxL = Math.max(0, window.innerWidth - wrap.offsetWidth);
                const maxT = Math.max(0, window.innerHeight - wrap.offsetHeight);
                wrap.style.left = Math.max(0, Math.min(sl + dx, maxL)) + 'px';
                wrap.style.top = Math.max(0, Math.min(st + dy, maxT)) + 'px';
                wrap.style.right = 'auto';
                wrap.style.bottom = 'auto';
            }
        }
        function onUp() {
            if (!dragging) return;
            dragging = false;
            if (moved) {
                try {
                    GM_setValue(FLOAT_POS_KEY, {
                        left: parseFloat(wrap.style.left),
                        top: parseFloat(wrap.style.top)
                    });
                } catch (e) {}
            }
        }

        btn.addEventListener('mousedown', onDown);
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
        btn.addEventListener('click', function(e) {
            e.stopPropagation();
            if (moved) { moved = false; return; }
            dupCheckAction();
        });

        try {
            const pos = GM_getValue(FLOAT_POS_KEY, null);
            if (pos && typeof pos.left === 'number' && typeof pos.top === 'number') {
                wrap.style.left = pos.left + 'px';
                wrap.style.top = pos.top + 'px';
                wrap.style.right = 'auto';
                wrap.style.bottom = 'auto';
            }
        } catch (e) {}

        floatCleanup = function() {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
        };
    }

    function updateButton() {
        let wrap = document.querySelector('[data-rp-dup-float]');
        if (!isOnFilePage()) {
            if (wrap) wrap.style.display = 'none';
            return;
        }
        if (!wrap) {
            createButton();
            wrap = document.querySelector('[data-rp-dup-float]');
        }
        if (wrap) wrap.style.display = 'block';
    }

    setInterval(updateButton, 1000);

    console.log('[115DupCheck] 已加载', location.href);

    // 调试/测试用（不影响运行）
    if (typeof window !== 'undefined') {
        window.__dupCheckInternals = { buildDupReport: buildDupReport, pickKeeper: pickKeeper, looksLikeCopy: looksLikeCopy };
    }
})();
