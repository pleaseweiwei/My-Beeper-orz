// js/apps.js (完整功能版：AI + 高级主题 + CSS美化 + 预设)
let currentAiController = null;

function safeBindEvent(target, eventName, handler, options) {
    if (!target) return;
    target.addEventListener(eventName, handler, options);
}

// --- LocalStorage Keys ---
const SETTINGS_KEY = 'myCoolPhone_aiSettings';
const PRESETS_KEY = 'myCoolPhone_aiPresets';
const VOICE_PRESETS_KEY = 'myCoolPhone_voicePresets';
const IMAGEGEN_PRESETS_KEY = 'myCoolPhone_imagegenPresets';
const THEME_KEY = 'myCoolPhone_themeSettings';
const ICONS_KEY = 'myCoolPhone_customIcons';
const THEME_PRESETS_KEY = 'myCoolPhone_themePresets'; // 新增：主题预设Key
// 【新增】用于存储所有好友数据的 Key
const FRIENDS_DATA_KEY = 'myCoolPhone_friendsData';
const HOME_CUSTOM_KEY = 'myCoolPhone_homeCustom';
const MOMENTS_FEED_KEY = 'myCoolPhone_momentsFeed';

// =========================================
// 【新增】全局未读红点管理机制
// =========================================
window.getMomentsUnreadCount = function() {
    return parseInt(localStorage.getItem('myCoolPhone_momentsUnreadCount')) || 0;
};
window.addMomentsUnreadCount = function(num = 1) {
    let current = getMomentsUnreadCount();
    localStorage.setItem('myCoolPhone_momentsUnreadCount', current + num);
    if (typeof updateMomentsUnreadUI === 'function') updateMomentsUnreadUI();
};
window.clearMomentsUnreadCount = function() {
    localStorage.setItem('myCoolPhone_momentsUnreadCount', 0);
    if (typeof updateMomentsUnreadUI === 'function') updateMomentsUnreadUI();
};
window.updateMomentsUnreadUI = function() {
    const count = getMomentsUnreadCount();
    
    // 更新底部导航栏的数字气泡
    const badge = document.getElementById('moments-badge');
    if (badge) {
        if (count > 0) {
            badge.innerText = count > 99 ? '99+' : count;
            badge.style.display = 'flex';
        } else {
            badge.style.display = 'none';
        }
    }
    
    // 更新聊天界面左上角的小红点
    const backDot = document.getElementById('chat-back-dot');
    if (backDot) {
        backDot.style.display = count > 0 ? 'block' : 'none';
    }
};
window.updateDockUnreadDot = function() {
    // 遍历所有人，加总未读数
    let totalUnread = 0;
    Object.values(friendsData || {}).forEach(f => { totalUnread += (f.unreadCount || 0); });
    Object.values(groupsData || {}).forEach(g => { totalUnread += (g.unreadCount || 0); });
    
    const dockDot = document.getElementById('dock-dot');
    if (dockDot) dockDot.style.display = totalUnread > 0 ? 'block' : 'none';
};
window.updateChatListUnreadUI = function(chatId) {
    const item = document.querySelector(`.wc-chat-item[data-chat-id="${chatId}"]`);
    if (item) {
        const badge = item.querySelector('.wc-badge');
        if (badge) badge.remove();
    }
};

// === 【新增】存放当前角色的心声状态 ===
let currentMindState = {
    action: "正在发呆",
    location: "未知地点",
    weather: "晴",
    murmur: "..."
};
// ─── 微信风格时间气泡辅助函数 ──────────────────────────────────────────────
let _lastChatMsgTimestamp = 0; // 记录上一条渲染消息的时间戳

function _formatChatTime(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const now = new Date();

    // ── 微信风格时间部分：上午/下午/晚上 + 12小时制 ──
    const hours = d.getHours();
    const minutes = String(d.getMinutes()).padStart(2, '0');
    let period, displayHour;
    if (hours >= 0 && hours < 6) {
        period = '凌晨'; displayHour = hours === 0 ? 12 : hours;
    } else if (hours >= 6 && hours < 12) {
        period = '上午'; displayHour = hours === 0 ? 12 : hours;
    } else if (hours === 12) {
        period = '中午'; displayHour = 12;
    } else if (hours >= 13 && hours < 18) {
        period = '下午'; displayHour = hours - 12;
    } else {
        period = '晚上'; displayHour = hours - 12;
    }
    const timeStr = `${period} ${displayHour}:${minutes}`;

    // ── 日期部分 ──
    const isToday = d.toDateString() === now.toDateString();
    if (isToday) return timeStr;

    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    if (d.toDateString() === yesterday.toDateString()) return `昨天 ${timeStr}`;

    // 一周内（用"星期X"而非"周X"）
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMsgDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const dayDiff = Math.floor((startOfToday - startOfMsgDay) / 86400000);
    if (dayDiff < 7 && dayDiff >= 2) {
        const dayNames = ['星期日','星期一','星期二','星期三','星期四','星期五','星期六'];
        return `${dayNames[d.getDay()]} ${timeStr}`;
    }

    // 跨年
    if (d.getFullYear() !== now.getFullYear()) {
        return `${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日 ${timeStr}`;
    }

    // 同年但更早（超过一周）
    return `${d.getMonth()+1}月${d.getDate()}日 ${timeStr}`;
}

function ensureFriendMindFields(friend, friendId = 'AI') {
    if (!friend) return;

    if (!friend.mindState) friend.mindState = {};

    friend.mindState = {
        action: friend.mindState.action || "正在发呆",
        location: friend.mindState.location || "未知地点",
        weather: friend.mindState.weather || "晴",
        murmur: friend.mindState.murmur || "我还没想好要说什么。不过我在看着你。也在等你继续靠近一点。",
        kaomoji: friend.mindState.kaomoji || "( ˙W˙ )",
        bgm: friend.mindState.bgm || "No BGM"
    };
}
function ensureFriendSummaryFields(friend) {
    if (!friend) return;

    if (!friend.summaryConfig) friend.summaryConfig = {};

    if (
        friend.summaryConfig.turnCount === undefined ||
        friend.summaryConfig.turnCount === null ||
        friend.summaryConfig.turnCount === ''
    ) {
        friend.summaryConfig.turnCount = 20;
    }

    if (
        friend.summaryConfig.wordCount === undefined ||
        friend.summaryConfig.wordCount === null ||
        friend.summaryConfig.wordCount === ''
    ) {
        friend.summaryConfig.wordCount = 200;
    }

    if (typeof friend.summaryConfig.prompt !== 'string') {
        friend.summaryConfig.prompt = '';
    }

    if (!Array.isArray(friend.summaries)) friend.summaries = [];
    if (!Array.isArray(friend.relationshipLog)) friend.relationshipLog = [];
}

function normalizeAllFriendsSummaryFields() {
    Object.keys(friendsData || {}).forEach(id => {
        ensureFriendSummaryFields(friendsData[id]);
    });
}

function normalizeAllFriendsMindFields() {
    Object.keys(friendsData || {}).forEach(id => {
        ensureFriendMindFields(friendsData[id], id);
    });
}

function applyMindMarqueeIfOverflow() {
    const ids = ['mind-location-val', 'mind-action-val', 'now-playing-bgm', 'mind-weather-val'];
    ids.forEach(id => {
        const el = document.getElementById(id);
        if (!el || !el.parentElement) return;
        const wrap = el.parentElement;
        wrap.classList.remove('scrolling');

        requestAnimationFrame(() => {
            if (el.scrollWidth > wrap.clientWidth) {
                wrap.classList.add('scrolling');
            }
        });
    });
}

function updateAffectionUI(score) {
    const text = document.getElementById('affection-percent-text');
    if (text) text.innerText = score !== undefined && score !== null ? String(score) + '%' : '???';
    
    const fill = document.getElementById('affection-fill');
    if (fill && score !== undefined && score !== null) {
        fill.style.width = Math.min(100, Math.max(0, parseInt(score))) + '%';
    }
}

function syncMindBgmToPlayer(bgmText) {
    if (!bgmText) return;

    // 只保留更新心声卡片内部 BGM 显示的部分
    const bgmEl = document.getElementById('now-playing-bgm');
    if (bgmEl) bgmEl.innerText = bgmText;

    // 保留这个，它只影响心声卡片自己的 UI
    applyMindMarqueeIfOverflow();
}

window.saveHomeMusicText = async function() {
    const homeTitle = document.getElementById('home-music-title');
    const homeArtist = document.getElementById('home-music-artist');
    if (!homeTitle || !homeArtist) return;

    const titleText = homeTitle.innerText.trim() || 'No Title';
    const artistText = homeArtist.innerText.trim() || 'No Artist';
    const bgmText = titleText + ' - ' + artistText;

    // Use a primary target friend to store the BGM if applicable
    const targetChatId = typeof currentChatId !== 'undefined' && currentChatId ? currentChatId : (typeof window.primaryChatId !== 'undefined' ? window.primaryChatId : null);
    
    if (targetChatId && typeof friendsData !== 'undefined' && friendsData[targetChatId]) {
        friendsData[targetChatId].mindState = friendsData[targetChatId].mindState || {};
        friendsData[targetChatId].mindState.bgm = bgmText;
        if (typeof saveFriendsData === 'function') {
            await saveFriendsData();
        }
    }
};

function refreshMindCardUI(friendId, useTyping = false) {
    const friend = friendsData[friendId];
    if (!friend) return;

    ensureFriendMindFields(friend, friendId);
    const state = friend.mindState;

    const avatarEl = document.querySelector('.mind-big-avatar');
    const nameEl = document.querySelector('.mind-name');

    if (avatarEl) {
        avatarEl.src = friend.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(friend.realName || friendId)}`;
    }
    if (nameEl) {
        nameEl.innerText = friend.remark || friend.realName || friendId;
    }

    updateAffectionUI(friend.affection);

    const locEl = document.getElementById('mind-location-val');
    const actEl = document.getElementById('mind-action-val');
    const weaEl = document.getElementById('mind-weather-val');
    const bgmEl = document.getElementById('now-playing-bgm');
    const kaoEl = document.getElementById('mind-kaomoji-display');
    const murEl = document.getElementById('mind-murmur-text');

    if (locEl) locEl.innerText = state.location || "未知地点";
    if (actEl) actEl.innerText = state.action || "正在发呆";
    if (weaEl) weaEl.innerText = state.weather || "晴";
    if (bgmEl) bgmEl.innerText = state.bgm || "No BGM";
    if (kaoEl) kaoEl.innerText = state.kaomoji || "( ˙W˙ )";

        if (murEl) murEl.innerText = state.murmur || "...";

    applyMindMarqueeIfOverflow();
}

function parseAndApplyMindStateBlock(friendId, statusBlock) {
    const friend = friendsData[friendId];
    if (!friend || !statusBlock) return;

    ensureFriendMindFields(friend, friendId);

    const getVal = (key) => {
        // 支持多行捕获：抓取当前字段直到下一个字段名或块结尾
        const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const reg = new RegExp(
            `(?:[-*•]\\s*)?${escapedKey}[:：]\\s*([\\s\\S]*?)(?=\\n(?:[-*•]\\s*)?[A-Za-z]+[:：]|\\n\\[(?:\\/)?STATUS_END\\]|$)`,
            'i'
        );
        const m = statusBlock.match(reg);
        return m ? m[1].trim() : '';
    };

    const affectionVal = getVal('Affection');
    if (affectionVal) {
        const match = affectionVal.match(/\d+/);
        if (match) {
            friend.affection = parseInt(match[0]);
        }
    }

    friend.mindState.action = getVal('Action') || friend.mindState.action;
    friend.mindState.location = getVal('Location') || friend.mindState.location;
    friend.mindState.weather = getVal('Weather') || friend.mindState.weather;
    friend.mindState.bgm = getVal('BGM') || friend.mindState.bgm;
    friend.mindState.murmur = getVal('Murmur') || friend.mindState.murmur;
    friend.mindState.kaomoji = getVal('Kaomoji') || friend.mindState.kaomoji;

    saveFriendsData();

    const isOpen = document.getElementById('mind-card-overlay')?.classList.contains('active');
refreshMindCardUI(friendId, false);
    syncMindBgmToPlayer(friend.mindState.bgm);
}

// === [插入] 线下模式与预设的全局变量 ===
const PRESETS_DATA_KEY = 'myCoolPhone_tavernPresets';
const OFFLINE_CONFIG_KEY = 'myCoolPhone_offlineConfig';
let tavernPresets = [];
let offlineConfig = { activePresetId: 'default', minLength: 50, maxLength: 200, streamingEnabled: false };
let currentModifyingMsgId = null; // 用于记录当前正在修改哪条消息

let currentReplyTarget = null; // 记录朋友圈回复目标

// --- 预定义模型 ---
const PREDEFINED_MODELS = {
    gemini: ['gemini-pro', 'gemini-1.5-pro-latest', 'gemini-1.5-flash'],
    claude: ['claude-3-opus-20240229', 'claude-3-sonnet-20240229', 'claude-3-haiku-20240307'],
    deepseek: ['deepseek-chat', 'deepseek-coder'], 
    custom: [] 
};
// === Simple IndexedDB Wrapper (用于存储大量数据) ===
const dbName = 'MyCoolPhoneDB';
const storeName = 'largeDataStore';

const IDB = {
    db: null,
    init() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(dbName, 1);
            request.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains(storeName)) {
                    db.createObjectStore(storeName);
                }
            };
            request.onsuccess = (e) => {
                this.db = e.target.result;
                resolve(this.db);
            };
            request.onerror = (e) => reject(e);
        });
    },
    async set(key, value) {
        if (!this.db) await this.init();
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction(storeName, 'readwrite');
            const store = tx.objectStore(storeName);
            const req = store.put(value, key);
            req.onsuccess = () => resolve(true);
            req.onerror = () => reject(req.error);
        });
    },
    async get(key) {
        if (!this.db) await this.init();
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction(storeName, 'readonly');
            const store = tx.objectStore(storeName);
            const req = store.get(key);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    },
    async delete(key) {
        if (!this.db) await this.init();
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction(storeName, 'readwrite');
            const store = tx.objectStore(storeName);
            const req = store.delete(key);
            req.onsuccess = () => resolve(true);
            req.onerror = () => reject(req.error);
        });
    }
};

// === 迁移函数：将旧的 LocalStorage 聊天记录迁移到 IndexedDB ===
async function migrateAllChatHistory() {
    const CHAT_HISTORY_KEY = 'myCoolPhone_chatHistory';
    const raw = localStorage.getItem(CHAT_HISTORY_KEY);
    if (raw) {
        console.log('正在迁移聊天记录到 IndexedDB...');
        try {
            const allHistory = JSON.parse(raw);
            const promises = [];
            for (const chatId in allHistory) {
                if (allHistory.hasOwnProperty(chatId)) {
                    // 使用新的 key 格式: chat_history_{chatId}
                    promises.push(IDB.set('chat_history_' + chatId, allHistory[chatId]));
                }
            }
            await Promise.all(promises);
            // 迁移成功后删除旧数据
            localStorage.removeItem(CHAT_HISTORY_KEY);
            console.log('聊天记录迁移完成。');
        } catch (e) {
            console.error('聊天记录迁移失败:', e);
        }
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    await migrateAllChatHistory();
    // 【修复】加上 await 防止异步竞态导致 currentPersonaId 没来得及赋值而读取出空角色列表
    await initPersonaSystem();
    applyPersonaToUI();

    // === 自测代码 (Self Test) ===
    setTimeout(async () => {
        console.log('>>> 开始执行 IDB 自测 <<<');
        try {
            await IDB.set('test_key_v2', 'test_value_v2');
            const val = await IDB.get('test_key_v2');
            console.log('IDB 读写测试结果:', val === 'test_value_v2' ? 'PASS' : 'FAIL', val);
            
            await saveMessageToHistory('SelfTestChat', {text: 'test msg', type: 'sent'});
            const history = await loadChatHistory('SelfTestChat');
            const lastMsg = history[history.length - 1];
            console.log('聊天记录读写测试结果:', (lastMsg && lastMsg.text === 'test msg') ? 'PASS' : 'FAIL', history);
            
            // alert(`IDB Test: ${val === 'test_value_v2' ? 'PASS' : 'FAIL'}\nChat Test: ${(lastMsg && lastMsg.text === 'test msg') ? 'PASS' : 'FAIL'}`);
        } catch (e) {
            console.error('自测失败:', e);
            // alert('自测失败: ' + e.message);
        }
    }, 3000);

    
    // === [Bono机 开机动画] ===
    setTimeout(() => {
        const bootScreen = document.getElementById('boot-screen');
        const mainDockBar = document.getElementById('main-dock-bar');
        if (bootScreen) {
            bootScreen.classList.add('fade-out'); // 添加淡出类
            if (mainDockBar) {
                mainDockBar.style.opacity = '1';
                mainDockBar.style.pointerEvents = 'auto';
            }
            setTimeout(() => {
                bootScreen.remove(); // 动画完后移除元素
            }, 800); 
        } else if (mainDockBar) {
            mainDockBar.style.opacity = '1';
            mainDockBar.style.pointerEvents = 'auto';
        }
    }, 2800); // 3.2秒后消失，稍微多留一点时间展示动画细节


    initializeGreetingTypewriter();
    initSettingsAndPresets();
    initOfflineSystem().then(() => loadGenerationPresetsToUI()); // 启动预设系统，并刷新生成预设选择器
    initThemeSettings(); // 初始化主题
    


    // 【修复】加上 await 确保后续红点更新等逻辑能读到最新鲜的数据
    await loadFriendsData();
    
    // 【修复】加载群聊数据，确保在身份切换后正确加载，避免群聊消失
    if (typeof loadGroupsData === 'function') await loadGroupsData();

    // 桌宠外观依赖 friendsData（头像），数据加载完后刷新一次
    if (typeof FloatPet !== 'undefined' && typeof FloatPet.refresh === 'function') {
        FloatPet.refresh();
    }
    // 新增：加载朋友圈数据
    loadMomentsFeed();

    // 【新增】初始化全局红点 UI
    updateMomentsUnreadUI();
    updateDockUnreadDot();

    // ── 离线批量消息：APP 打开时检查所有好友，若到期则一次性生成 ──
    // 延迟 2 秒，等 IndexedDB 和 friendsData 完全就绪后再触发
    if (typeof checkAndGenerateOfflineMsgsOnAppOpen === 'function') {
        setTimeout(checkAndGenerateOfflineMsgsOnAppOpen, 2000);
    }



    // --- 事件绑定 ---
    // ... 后面的代码不变 ...

    // --- 事件绑定 ---
    const settingsView = document.getElementById('settingsView');
    if(settingsView) {
        safeBindEvent(document.getElementById('api-provider-select'), 'change', (e) => updateUIForProvider(e.target.value));
        safeBindEvent(document.getElementById('save-settings-btn'), 'click', saveAllSettings);
        safeBindEvent(document.getElementById('fetch-models-btn'), 'click', fetchAndPopulateModels);
        
        // AI 预设相关
        safeBindEvent(document.getElementById('save-preset-btn'), 'click', saveNewPreset);
        safeBindEvent(document.getElementById('preset-select'), 'change', applySelectedPreset);

        const tempSlider = document.getElementById('temperature-slider');
        const tempValue = document.getElementById('temperature-value');
        safeBindEvent(tempSlider, 'input', () => tempValue.textContent = tempSlider.value);
    }

        // === 修改后的发送逻辑 ===
    
    // 全局变量，用来记录最后一条用户发送的消息内容
    // 这样点击 AI 图标时，才知道要回复什么
    let lastUserMessageForAI = ""; 

        const chatForm = document.getElementById('chatForm');
    if(chatForm) {
        // 1. 发送按钮 / 回车键逻辑：只发送普通文本，不再判断语音模式
         chatForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const input = document.getElementById('chatInput');
            const message = input.value.trim();
            if (!message) return;

            lastUserMessageForAI = message;
            
            const msgId = 'msg_user_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);

            // 强制上屏普通的文本气泡，传入唯一的 msgId
            appendMessage(message, 'sent', null, null, null, msgId);

            if (currentChatId) {
                saveMessageToHistory(currentChatId, {
                    id: msgId,
                    text: message,
                    type: 'sent',
                    senderName: 'ME'
                });
            }


            // 清空输入框
            input.value = '';
            
            // 【新增】发完消息后隐藏表情包联想框
            const suggestBox = document.getElementById('chat-sticker-suggest');
            if(suggestBox) suggestBox.style.display = 'none';

            // 【新增】检查是否有外卖意图并静默查询高德API注入给AI
            await checkAndInjectTakeoutInfo(message, msgId);
        });

        // === 【新增核心逻辑】：监听输入框，实现联想表情功能 ===
        const chatInputDom = document.getElementById('chatInput');
        if(chatInputDom) {
            chatInputDom.addEventListener('input', (e) => {
                const val = e.target.value.trim();
                const suggestBox = document.getElementById('chat-sticker-suggest');
                if (!suggestBox) return;
                
                // 输入为空或表情库为空时，不显示
                if (!val || !window.allStickers || window.allStickers.length === 0) {
                    suggestBox.style.display = 'none';
                    return;
                }

                // 筛选你权限下可用的表情包
                let availableStickers = window.allStickers.filter(s => s.scope === 'global' || (s.scope === 'exclusive' && s.owner === currentChatId));
                
                // 查找名字中包含你输入文字的表情包
                let matched = availableStickers.filter(s => s.name.includes(val));
                
                // 如果匹配到，渲染出气泡选择框
                if (matched.length > 0) {
                    suggestBox.innerHTML = '';
                    // 最多显示10个联想表情，防止框太长
                    matched.slice(0, 10).forEach(s => {
                        const item = document.createElement('div');
                        item.className = 'suggest-item';
                        item.onclick = () => {
                            sendStickerFromPanel(s.name, s.url); // 直接发送
                            chatInputDom.value = ''; // 清空输入
                            suggestBox.style.display = 'none'; // 隐藏弹框
                        };
                        item.innerHTML = `
                            <img src="${s.url}" title="${s.name}">
                            <div class="suggest-name">${s.name}</div>
                        `;
                        suggestBox.appendChild(item);
                    });
                    suggestBox.style.display = 'flex';
                } else {
                    suggestBox.style.display = 'none';
                }
            });
        }


        
              const aiBtn = document.getElementById('triggerAiReply');
        if (aiBtn) {
            aiBtn.addEventListener('click', async () => {
                // === 【新增】中止生成判断 ===
                 if (aiBtn.classList.contains('processing')) {
                    if (currentAiController) {
                        currentAiController.abort();
                        currentAiController = null;
                        if(typeof showToast === 'function') showToast("已停止生成");
                    }
                    aiBtn.classList.remove('processing');
                    return; // 阻止后续逻辑
                }

                const history = await loadChatHistory(currentChatId);
                let contextMessages = [];

                // 倒序查找，直到找到最后一条 AI 发的消息 (type === 'received')
                for (let i = history.length - 1; i >= 0; i--) {
                    if (history[i].type === 'received') {
                        break; // 停止收集
                    }
                    if (history[i].type === 'sent') {
                        contextMessages.unshift(history[i].text);
                    }
                    // 新增：如果你撤回了消息，把撤回动作告诉AI
                    if (history[i].type === 'system' && history[i].isRevoked) {
                        contextMessages.unshift(`[System: The user just revoked a message saying "${history[i].originalText}". You can playfully tease them about it.]`);
                    }
                }

                // 检查输入框里是否还有没发出去的字，如果有，算进去并帮你发出去
                const currentInput = document.getElementById('chatInput').value.trim();
                if (currentInput) {
                    document.getElementById('chatForm').dispatchEvent(new Event('submit'));
                    contextMessages.push(currentInput);
                }

                 // 发送合并后的消息
                if (contextMessages.length > 0) {
                    aiBtn.classList.add('processing'); // 让星星变成黄色并开始旋转
                    
                   sendMessageToAI("").finally(() => {
                        aiBtn.classList.remove('processing');
                    });
                } else {
                    alert("没有新的用户消息需要回复，或请先发送一条消息。");
                }

            });
        }


    }
    // 初始化 Pay 数据
    loadPayData().then(() => {
        checkYuebaoInterest();
        checkCareerSalary();
    });


    // 绑定主题事件
    setupThemeEvents();
    // 恢复主页自定义内容（照片 + 第二页文字）
    restoreHomeCustom();
    initHomeEditableText();
    // 修改：点击灰色图片淡化爱心并显示文字
const momentsTab = document.getElementById('tab-moments');
if (momentsTab) {
    momentsTab.addEventListener('click', function(e) {
        const aiImg = e.target.closest('.moment-image-ai');
        if (aiImg) {
            // 将文字填入 div
            const desc = aiImg.getAttribute('data-desc') || '';
            aiImg.innerText = desc;
            // 切换 CSS 类名触发变色
            aiImg.classList.toggle('revealed');
        }
    });
}

});



/* =========================================
   UI & Helpers
   ========================================= */

window.toggleSettings = function(defaultTab = 'ai') {
    const settings = document.getElementById('settingsView');
    if (settings) {
        settings.classList.toggle('show');
        if(settings.classList.contains('show')) {
            switchSettingsTab(defaultTab);
        }
    }
}

function queueUiWrite(fn) {
    if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => requestAnimationFrame(fn));
    } else {
        setTimeout(fn, 16);
    }
}

function setSoftDisplay(el, visible, displayMode = '') {
    if (!el) return;
    if (visible) {
        el.hidden = false;
        el.style.display = displayMode || '';
    } else {
        el.hidden = true;
        el.style.display = 'none';
    }
}

function switchSoftDisplays(items, activeKey) {
    queueUiWrite(() => {
        items.forEach(item => {
            if (!item || !item.el) return;
            const isActive = item.key === activeKey;
            setSoftDisplay(item.el, isActive, item.display || '');
            item.el.classList.toggle('active', isActive);
        });
    });
}

window.switchSettingsTab = function(tabName) {
    const tabs = Array.from(document.querySelectorAll('.tab-content'));
    switchSoftDisplays(
        tabs.map(el => ({
            key: el.id.replace('tab-content-', ''),
            el,
            display: 'block'
        })),
        tabName
    );

    document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));
    const btns = document.querySelectorAll('.tab-btn');
    if(tabName === 'ai') btns[0]?.classList.add('active');
    else btns[1]?.classList.add('active');
};

/* =========================================
   Theme Management (含 CSS、预设、导入导出)
   ========================================= */

window.toggleFontInput = function(mode) {
    setSoftDisplay(document.getElementById('group-font-preset'), mode !== 'custom', 'block');
    setSoftDisplay(document.getElementById('group-font-custom'), mode === 'custom', 'block');
}

// === 桌面外观：日间/夜间 + 图标透明度 + 图标/名字颜色 ===
function applyDesktopAppearance() {
    const phone = document.querySelector('.phone');
    if (!phone) return;
    const theme = JSON.parse(localStorage.getItem(THEME_KEY) || '{}');
    const d = theme.desktop || {};
    let mode = d.mode === 'night' ? 'night' : 'day';
    // 自动切换：按「夜间开始 / 白天开始」判断当前该用哪套（可跨零点）
    if (d.auto) {
        const toMin = s => { const p = String(s || '').split(':'); return (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0); };
        const now = new Date();
        const cur = now.getHours() * 60 + now.getMinutes();
        const n = toMin(d.nightStart || '19:00');
        const ds = toMin(d.dayStart || '07:00');
        let night;
        if (n === ds) night = mode === 'night';
        else if (n > ds) night = (cur >= n || cur < ds);
        else night = (cur >= n && cur < ds);
        mode = night ? 'night' : 'day';
    }
    phone.dataset.desktopMode = mode;
    document.body.dataset.desktopMode = mode; // Dock 在 .phone 外，也要跟着变

    // 背景：仅夜间压暗；有壁纸时壁纸照常显示
    if (mode === 'night') phone.style.setProperty('--bg-color', '#15161b');
    else phone.style.removeProperty('--bg-color');

    // 图标底色透明度（日间默认 90%，夜间默认 55%，可自己拖）
    const defAlpha = mode === 'night' ? 55 : 90;
    let alpha = parseInt(d.iconAlpha, 10);
    if (isNaN(alpha)) alpha = defAlpha;
    alpha = Math.min(100, Math.max(10, alpha));
    const base = mode === 'night' ? '45,47,54' : '255,255,255';
    phone.style.setProperty('--icon-bg', `rgba(${base},${(alpha / 100).toFixed(2)})`);
    phone.style.setProperty('--icon-border', mode === 'night' ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.5)');

    if (d.iconColor) {
        phone.style.setProperty('--icon-glyph', d.iconColor);
        phone.dataset.iconGlyph = '1';
    } else {
        phone.style.removeProperty('--icon-glyph');
        delete phone.dataset.iconGlyph;
    }
    if (d.labelColor) phone.style.setProperty('--desktop-label', d.labelColor);
    else phone.style.removeProperty('--desktop-label');

    // 设置面板控件回显
    const modeSel = document.getElementById('desktop-mode-select');
    if (modeSel) modeSel.value = mode;
    const slider = document.getElementById('icon-alpha-slider');
    if (slider) {
        slider.value = alpha;
        const val = document.getElementById('icon-alpha-value');
        if (val) val.textContent = alpha + '%';
    }
    const ic = document.getElementById('desktop-icon-color');
    if (ic && d.iconColor) ic.value = d.iconColor;
    const lc = document.getElementById('desktop-label-color');
    if (lc && d.labelColor) lc.value = d.labelColor;
    const autoToggle = document.getElementById('desktop-auto-toggle');
    if (autoToggle) autoToggle.checked = !!d.auto;
    const nsInput = document.getElementById('desktop-night-start');
    if (nsInput) nsInput.value = d.nightStart || '19:00';
    const dsInput = document.getElementById('desktop-day-start');
    if (dsInput) dsInput.value = d.dayStart || '07:00';
}

function setDesktopAppearance(patch) {
    const theme = JSON.parse(localStorage.getItem(THEME_KEY) || '{}');
    theme.desktop = Object.assign({}, theme.desktop, patch);
    // 手动选择日间/夜间时，关闭自动切换
    if (patch.mode) theme.desktop.auto = false;
    localStorage.setItem(THEME_KEY, JSON.stringify(theme));
    applyDesktopAppearance();
}

// 自动切换开启时，每 30 秒检查一次是否到点
setInterval(function() {
    try {
        const t = JSON.parse(localStorage.getItem(THEME_KEY) || '{}');
        if (t.desktop && t.desktop.auto) applyDesktopAppearance();
    } catch (e) { }
}, 30000);

function initThemeSettings() {
    const savedTheme = JSON.parse(localStorage.getItem(THEME_KEY) || '{}');
    const savedIcons = JSON.parse(localStorage.getItem(ICONS_KEY) || '{}');

    // 1. 壁纸
    if (savedTheme.wallpaper) {
        document.querySelector('.phone').style.setProperty('--phone-bg-image', `url(${savedTheme.wallpaper})`);
        document.querySelector('.ambient-bg').style.opacity = '0.2'; 
    } else {
        document.querySelector('.phone').style.removeProperty('--phone-bg-image');
        document.querySelector('.ambient-bg').style.opacity = '1';
    }

    // 2. CSS 注入 (新增核心)
    const cssInput = document.getElementById('custom-css-input');
    const styleTag = document.getElementById('dynamic-custom-css');
    if (savedTheme.customCSS) {
        styleTag.innerHTML = savedTheme.customCSS;
        if(cssInput) cssInput.value = savedTheme.customCSS;
    } else {
        styleTag.innerHTML = '';
        if(cssInput) cssInput.value = '';
    }

    // 2b. 全局聊天 CSS
    const globalChatCssInput = document.getElementById('global-chat-css-input');
    const globalChatStyleTag = document.getElementById('dynamic-global-chat-css');
    if (savedTheme.globalChatCSS) {
        if (globalChatStyleTag) globalChatStyleTag.innerHTML = savedTheme.globalChatCSS;
        if (globalChatCssInput) globalChatCssInput.value = savedTheme.globalChatCSS;
    } else {
        if (globalChatStyleTag) globalChatStyleTag.innerHTML = '';
        if (globalChatCssInput) globalChatCssInput.value = '';
    }

    // 3. 字体
    if (savedTheme.fontType === 'custom' && savedTheme.customFontUrl) {
        loadCustomFont(savedTheme.customFontUrl);
        document.querySelector('.phone').style.setProperty('--global-font', "'CustomWebFont', sans-serif");
        const sourceSelect = document.getElementById('font-source-select');
        if(sourceSelect) {
            sourceSelect.value = 'custom';
            toggleFontInput('custom');
        }
        document.getElementById('custom-font-url').value = savedTheme.customFontUrl;
    } else {
        if (savedTheme.fontFamily) {
            document.querySelector('.phone').style.setProperty('--global-font', savedTheme.fontFamily);
            const fontSelect = document.getElementById('font-family-select');
            if(fontSelect) fontSelect.value = savedTheme.fontFamily;
        }
    }

    // 4. 颜色
    if (savedTheme.textColor) {
        document.querySelector('.phone').style.setProperty('--theme-text-color', savedTheme.textColor);
        document.querySelector('.phone').style.setProperty('--theme-accent', savedTheme.textColor);
        document.getElementById('theme-color-picker').value = savedTheme.textColor;
    }


    // 5. 字体大小
    if (savedTheme.fontScale) {
        document.querySelector('.phone').style.setProperty('--font-scale', savedTheme.fontScale);
        const scaleSlider = document.getElementById('font-scale-slider');
        if(scaleSlider) {
            scaleSlider.value = savedTheme.fontScale;
            document.getElementById('font-scale-value').textContent = Math.round(savedTheme.fontScale * 100) + '%';
        }
    }

    // 6. 图标与预设UI
    Object.keys(savedIcons).forEach(appId => {
        updateAppIconUI(appId, savedIcons[appId]);
    });
    populateAppIconSelect();
    updatePreviewBox();
    loadThemePresetsToUI(); // 刷新预设列表
    applyDesktopAppearance(); // 桌面日间/夜间 + 图标透明度
}

function loadCustomFont(url) {
    const styleId = 'dynamic-font-style';
    let styleTag = document.getElementById(styleId);
    if (!styleTag) {
        styleTag = document.createElement('style');
        styleTag.id = styleId;
        document.head.appendChild(styleTag);
    }
    styleTag.innerHTML = `
        @font-face {
            font-family: 'CustomWebFont';
            src: url('${url}');
            font-display: swap;
        }
    `;
}

function populateAppIconSelect() {
    const appSelect = document.getElementById('app-icon-select');
    if(appSelect && appSelect.options.length <= 1) {
        const apps = document.querySelectorAll('.app-cell[data-app-id]');
        apps.forEach(app => {
            const opt = document.createElement('option');
            opt.value = app.getAttribute('data-app-id');
            opt.text = app.querySelector('.app-label').innerText;
            appSelect.appendChild(opt);
        });
    }
}

function updatePreviewBox() {
    const previewBox = document.getElementById('font-preview-box');
    const color = document.getElementById('theme-color-picker').value;
    const fontSource = document.getElementById('font-source-select').value;
    let fontFamily = "'Montserrat', sans-serif";

    if(fontSource === 'custom') {
        const currentGlobal = getComputedStyle(document.querySelector('.phone')).getPropertyValue('--global-font');
        fontFamily = currentGlobal; 
    } else {
        fontFamily = document.getElementById('font-family-select').value;
    }

    if(previewBox) {
        previewBox.style.color = color;
        previewBox.style.fontFamily = fontFamily;
    }
}

function setupThemeEvents() {
    // 保存按钮
    safeBindEvent(document.getElementById('save-theme-btn'), 'click', saveThemeConfig);

    // CSS 实时预览
    const cssInput = document.getElementById('custom-css-input');
    if(cssInput) {
        cssInput.addEventListener('input', (e) => {
            document.getElementById('dynamic-custom-css').innerHTML = e.target.value;
        });
    }

    // 全局聊天 CSS 实时预览
    const globalChatCssInputEl = document.getElementById('global-chat-css-input');
    if (globalChatCssInputEl) {
        globalChatCssInputEl.addEventListener('input', (e) => {
            const tag = document.getElementById('dynamic-global-chat-css');
            if (tag) tag.innerHTML = e.target.value;
        });
    }

    // 预设与导入导出事件
    safeBindEvent(document.getElementById('save-theme-preset-btn'), 'click', saveThemePreset);
    safeBindEvent(document.getElementById('delete-theme-preset-btn'), 'click', deleteThemePreset);
    safeBindEvent(document.getElementById('theme-preset-select'), 'change', applyThemePreset);
    safeBindEvent(document.getElementById('export-theme-btn'), 'click', exportThemeConfig);
    safeBindEvent(document.getElementById('import-theme-file'), 'change', importThemeConfig);

    // 实时预览监听
    safeBindEvent(document.getElementById('theme-color-picker'), 'input', (e) => {
        updatePreviewBox();
        document.querySelector('.phone').style.setProperty('--theme-text-color', e.target.value);
        document.querySelector('.phone').style.setProperty('--theme-accent', e.target.value);
    });

    safeBindEvent(document.getElementById('font-family-select'), 'change', (e) => {
        if(document.getElementById('font-source-select').value === 'preset') {
            updatePreviewBox();
            document.querySelector('.phone').style.setProperty('--global-font', e.target.value);
        }
    });

        safeBindEvent(document.getElementById('show-statusbar-time-toggle'), 'change', (e) => {
        // 【修改】获取整个状态栏
        const statusBar = document.querySelector('.status-bar');
        // 【修改】勾选时显示，取消勾选时隐藏
        if(statusBar) statusBar.style.display = e.target.checked ? 'flex' : 'none';
    });


    // 壁纸上传
    const wallpaperFile = document.getElementById('wallpaper-file-input');
    if(wallpaperFile) {
        wallpaperFile.addEventListener('change', function(e) {
            handleFileUpload(e.target.files[0], (base64) => {
                const theme = JSON.parse(localStorage.getItem(THEME_KEY) || '{}');
                theme.wallpaper = base64;
                localStorage.setItem(THEME_KEY, JSON.stringify(theme));
                document.getElementById('wallpaper-url-input').value = '';
                initThemeSettings();
            });
        });
    }

    // 图标上传
    const iconFile = document.getElementById('app-icon-file');
    const appSelect = document.getElementById('app-icon-select');
    safeBindEvent(appSelect, 'change', (e) => {
        const appId = e.target.value;
        const savedIcons = JSON.parse(localStorage.getItem(ICONS_KEY) || '{}');
        const previewArea = document.getElementById('icon-preview-area');
        const resetBtn = document.getElementById('reset-icon-btn');
        if (!previewArea || !resetBtn) return;
        if (appId && savedIcons[appId]) {
            previewArea.innerHTML = `<img src="${savedIcons[appId]}" style="width:100%; height:100%; object-fit:cover;">`;
            resetBtn.style.display = 'block';
        } else {
            previewArea.innerHTML = '<span style="font-size: calc(10px * var(--font-scale)); color:#999;">预览</span>';
            resetBtn.style.display = 'none';
        }
    });
    if(iconFile) {
        iconFile.addEventListener('change', function(e) {
            const appId = appSelect.value;
            if(!appId) { alert('请先选择一个 APP'); return; }
            handleFileUpload(e.target.files[0], (base64) => {
                const icons = JSON.parse(localStorage.getItem(ICONS_KEY) || '{}');
                icons[appId] = base64;
                localStorage.setItem(ICONS_KEY, JSON.stringify(icons));
                updateAppIconUI(appId, base64);
                document.getElementById('icon-preview-area').innerHTML = `<img src="${base64}" style="width:100%; height:100%; object-fit:cover;">`;
                document.getElementById('reset-icon-btn').style.display = 'block';
            });
        });
    }
    safeBindEvent(document.getElementById('reset-icon-btn'), 'click', () => {
        const appId = appSelect.value;
        const icons = JSON.parse(localStorage.getItem(ICONS_KEY) || '{}');
        delete icons[appId];
        localStorage.setItem(ICONS_KEY, JSON.stringify(icons));
        location.reload();
    });
    const fontSlider = document.getElementById('font-scale-slider');
    if(fontSlider) {
        fontSlider.addEventListener('input', (e) => {
            const val = e.target.value;
            document.getElementById('font-scale-value').textContent = Math.round(val * 100) + '%';
            document.querySelector('.phone').style.setProperty('--font-scale', val);
        });
    }
}

function saveThemeConfig() {
    const theme = JSON.parse(localStorage.getItem(THEME_KEY) || '{}');
    
    theme.fontScale = document.getElementById('font-scale-slider').value;
    const urlInput = document.getElementById('wallpaper-url-input').value;
    if(urlInput) theme.wallpaper = urlInput;

    theme.textColor = document.getElementById('theme-color-picker').value;

    const fontSource = document.getElementById('font-source-select').value;
    theme.fontType = fontSource;
    
    if (fontSource === 'custom') {
        const customUrl = document.getElementById('custom-font-url').value.trim();
        if(customUrl) {
            theme.customFontUrl = customUrl;
            loadCustomFont(customUrl);
        }
    } else {
        theme.fontFamily = document.getElementById('font-family-select').value;
    }

    // 保存 CSS
    theme.customCSS = document.getElementById('custom-css-input').value;
    // 保存全局聊天 CSS
    const _gcInput = document.getElementById('global-chat-css-input');
    if (_gcInput) theme.globalChatCSS = _gcInput.value;

    localStorage.setItem(THEME_KEY, JSON.stringify(theme));
    initThemeSettings();
if (typeof toggleSettings === 'function') {
        toggleSettings();
    }
}

// === 新增：预设/导入/导出功能实现 ===

function saveThemePreset() {
    const name = document.getElementById('theme-preset-name').value.trim();
    if (!name) { alert('请输入预设名称'); return; }

    // 获取当前配置（包含未点保存的CSS修改）
    const themeData = JSON.parse(localStorage.getItem(THEME_KEY) || '{}');
    themeData.customCSS = document.getElementById('custom-css-input').value; // 确保是最新的CSS
    
    const iconData = JSON.parse(localStorage.getItem(ICONS_KEY) || '{}');

    const presets = JSON.parse(localStorage.getItem(THEME_PRESETS_KEY) || '{}');
    presets[name] = { theme: themeData, icons: iconData };
    
    localStorage.setItem(THEME_PRESETS_KEY, JSON.stringify(presets));
    alert(`主题 "${name}" 已保存到预设`);
    document.getElementById('theme-preset-name').value = '';
    loadThemePresetsToUI();
}

function loadThemePresetsToUI() {
    const select = document.getElementById('theme-preset-select');
    if(!select) return;
    const presets = JSON.parse(localStorage.getItem(THEME_PRESETS_KEY) || '{}');
    
    select.innerHTML = '<option value="">-- 选择已保存的主题 --</option>';
    Object.keys(presets).forEach(name => {
        const opt = document.createElement('option');
        opt.value = name; opt.text = name;
        select.appendChild(opt);
    });
}

function applyThemePreset(e) {
    const name = e.target.value;
    if (!name) return;
    const presets = JSON.parse(localStorage.getItem(THEME_PRESETS_KEY) || '{}');
    const data = presets[name];

    if (data && confirm(`是否应用主题 "${name}"？`)) {
        if (data.theme) localStorage.setItem(THEME_KEY, JSON.stringify(data.theme));
        if (data.icons) localStorage.setItem(ICONS_KEY, JSON.stringify(data.icons));
        initThemeSettings(); // 重新加载设置
    }
}

function deleteThemePreset() {
    const select = document.getElementById('theme-preset-select');
    const name = select.value;
    if (!name) return;
    if (confirm(`删除预设 "${name}"？`)) {
        const presets = JSON.parse(localStorage.getItem(THEME_PRESETS_KEY) || '{}');
        delete presets[name];
        localStorage.setItem(THEME_PRESETS_KEY, JSON.stringify(presets));
        loadThemePresetsToUI();
        select.value = "";
    }
}

function exportThemeConfig() {
    const exportData = {
        info: "MyCoolPhone Theme Export",
        date: new Date().toISOString(),
        theme: JSON.parse(localStorage.getItem(THEME_KEY) || '{}'),
        icons: JSON.parse(localStorage.getItem(ICONS_KEY) || '{}')
    };
    // 确保 CSS 是最新的
    exportData.theme.customCSS = document.getElementById('custom-css-input').value;

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportData, null, 2));
    const a = document.createElement('a');
    a.href = dataStr;
    a.download = "theme_backup_" + Date.now() + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
}

function importThemeConfig(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(evt) {
        try {
            const data = JSON.parse(evt.target.result);
            if (!data.theme) throw new Error("文件格式不正确");
            
            if (confirm("导入将覆盖当前主题，是否继续？")) {
                localStorage.setItem(THEME_KEY, JSON.stringify(data.theme));
                if (data.icons) localStorage.setItem(ICONS_KEY, JSON.stringify(data.icons));
                initThemeSettings();
                alert("导入成功！");
            }
        } catch (err) {
            alert("导入失败: " + err.message);
        }
        e.target.value = '';
    };
    reader.readAsText(file);
}

function handleFileUpload(file, callback) {
    if(!file) return;
    const reader = new FileReader();
    reader.onload = function(evt) { callback(evt.target.result); };
    reader.readAsDataURL(file);
}

function updateAppIconUI(appId, iconSrc) {
    const appEl = document.querySelector(`.app-cell[data-app-id="${appId}"]`);
    if(!appEl) return;
    const iconBox = appEl.querySelector('.icon-box');
    iconBox.innerHTML = ''; 
    const img = document.createElement('img');
    img.className = 'custom-icon';
    img.src = iconSrc;
    iconBox.appendChild(img);
}

window.resetWallpaper = function() {
    const theme = JSON.parse(localStorage.getItem(THEME_KEY) || '{}');
    delete theme.wallpaper;
    localStorage.setItem(THEME_KEY, JSON.stringify(theme));
    document.querySelector('.phone').style.removeProperty('--phone-bg-image');
    document.querySelector('.ambient-bg').style.opacity = '1';
    document.getElementById('wallpaper-url-input').value = '';
}

// === AI 逻辑 (保持不变) ===
function initSettingsAndPresets() {
    const savedSettingsJSON = localStorage.getItem(SETTINGS_KEY);
    const providerSelect = document.getElementById('api-provider-select');
    if (savedSettingsJSON) {
        const settings = JSON.parse(savedSettingsJSON);
        providerSelect.value = settings.provider || 'custom';
        document.getElementById('apiKeyInput').value = settings.apiKey || '';
        document.getElementById('apiGroupIdInput').value = settings.groupId || '';
        document.getElementById('apiEndpointInput').value = settings.endpoint || '';
                // 新增读取语音配置 ↓
        if (document.getElementById('voiceApiKeyInput')) {
            document.getElementById('voiceApiKeyInput').value = settings.voiceApiKey || '';
        }
        if (document.getElementById('voiceGroupIdInput')) {
            document.getElementById('voiceGroupIdInput').value = settings.voiceGroupId || '';
        }

        document.getElementById('temperature-slider').value = settings.temperature || 0.7;
        document.getElementById('temperature-value').textContent = settings.temperature || 0.7;
        
        const metaToggle = document.getElementById('enable-meta-delete-toggle');
        if(metaToggle) metaToggle.checked = settings.enableMetaDelete === true;

        const hideReasoningToggle = document.getElementById('hide-reasoning-toggle');
        if (hideReasoningToggle) hideReasoningToggle.checked = settings.hideReasoning === true;

        updateUIForProvider(settings.provider || 'custom');
        const modelSelect = document.getElementById('model-select');
        if (settings.model) {
            let exists = false;
            for(let i=0; i<modelSelect.options.length; i++){ if(modelSelect.options[i].value === settings.model) exists = true; }
            if(!exists) { const opt = document.createElement('option'); opt.value = settings.model; opt.text = settings.model; modelSelect.appendChild(opt); }
            modelSelect.value = settings.model;
        }

        const voiceModelSelect = document.getElementById('voice-model-select');
        if (voiceModelSelect && settings.voiceModel) {
            let exists = false;
            for(let i=0; i<voiceModelSelect.options.length; i++){ if(voiceModelSelect.options[i].value === settings.voiceModel) exists = true; }
            if(!exists) { const opt = document.createElement('option'); opt.value = settings.voiceModel; opt.text = settings.voiceModel; voiceModelSelect.appendChild(opt); }
            voiceModelSelect.value = settings.voiceModel;
        }
    } else { updateUIForProvider('custom'); }
    loadPresetsToUI();
    loadVoicePresetsToUI();
    loadImagegenPresetsToUI();
    loadGenerationPresetsToUI();
}
// [新增] 初始化线下模式系统（读取预设和配置）
async function initOfflineSystem() {
    // 1. 读取配置
    const conf = localStorage.getItem(OFFLINE_CONFIG_KEY);
    if(conf) offlineConfig = JSON.parse(conf);
    
    // 2. 尝试从 IndexedDB 读取预设
    let presets = await IDB.get(PRESETS_DATA_KEY);
    
    // 3. 兼容：如果在 IndexedDB 中没找到，尝试从 localStorage 中迁移
    if (!presets) {
        const lsPresets = localStorage.getItem(PRESETS_DATA_KEY);
        if (lsPresets) {
            presets = JSON.parse(lsPresets);
            await IDB.set(PRESETS_DATA_KEY, presets);
        }
    }
    
    if(presets) {
        tavernPresets = presets;
    } else {
        // 如果没有，创建默认预设
        tavernPresets = [{
            id: 'default',
            name: '默认 (Default)',
            systemPrompt: 'Write a descriptive, immersive narrative response. Use *asterisks* for actions.',
            regex: '\\[STATUS_START\\]([\\s\\S]*?)\\[STATUS_END\\]', 
            jailbreak: ''
        }];
        await IDB.set(PRESETS_DATA_KEY, tavernPresets);
    }
}

function updateUIForProvider(provider) {
    const endpointGroup = document.getElementById('api-endpoint-group');
    const groupIdGroup = document.getElementById('api-groupid-group');
    const modelSelect = document.getElementById('model-select');
    
    // Minimax domestic vs global endpoints
    if (provider === 'minimax') {
        document.getElementById('apiEndpointInput').value = 'https://api.minimax.chat';
    } else if (provider === 'minimax_global') {
        document.getElementById('apiEndpointInput').value = 'https://api.minimaxi.com';
    }
    
    const shouldShowEndpoint = provider === 'custom' || provider === 'deepseek' || provider.startsWith('minimax');
    const shouldShowGroupId = provider.startsWith('minimax');

    setSoftDisplay(endpointGroup, shouldShowEndpoint, 'block');
    setSoftDisplay(groupIdGroup, shouldShowGroupId, 'block');
    
    if (provider === 'deepseek' && !document.getElementById('apiEndpointInput').value) {
        document.getElementById('apiEndpointInput').value = 'https://api.deepseek.com';
    }

    modelSelect.innerHTML = '';
    const models = PREDEFINED_MODELS[provider] || [];
    if (models.length > 0) { models.forEach(m => { const opt = document.createElement('option'); opt.value = m; opt.text = m; modelSelect.appendChild(opt); }); } 
    else { const opt = document.createElement('option'); opt.value = ''; opt.text = '请点击刷新获取模型 ->'; modelSelect.appendChild(opt); }
}

function saveAllSettings() {
    const settings = {
        provider: document.getElementById('api-provider-select').value,
        apiKey: document.getElementById('apiKeyInput').value,
        groupId: document.getElementById('apiGroupIdInput').value,
        endpoint: document.getElementById('apiEndpointInput').value,
         voiceApiKey: document.getElementById('voiceApiKeyInput') ? document.getElementById('voiceApiKeyInput').value : '',
        voiceGroupId: document.getElementById('voiceGroupIdInput') ? document.getElementById('voiceGroupIdInput').value : '',
        
        model: document.getElementById('model-select').value,
        voiceModel: document.getElementById('voice-model-select') ? document.getElementById('voice-model-select').value : '',
        temperature: document.getElementById('temperature-slider').value,
        enableMetaDelete: document.getElementById('enable-meta-delete-toggle') ? document.getElementById('enable-meta-delete-toggle').checked : false,
        hideReasoning: document.getElementById('hide-reasoning-toggle') ? document.getElementById('hide-reasoning-toggle').checked : false,
        activePresetId: document.getElementById('generation-preset-select') ? document.getElementById('generation-preset-select').value : ''
    };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    // 同时保存图像生成设置
    if (typeof saveImagegenSettingsUI === 'function') {
        saveImagegenSettingsUI();
    }
    if (typeof toggleSettings === 'function') {
        toggleSettings();
    }
}

// 隐藏思考开关：立即保存并刷新当前已渲染的思考区
function refreshVisibleReasoningUI() {
    const hidden = isReasoningHidden();
    let _lastShownSender = null, _lastShownTs = 0;
    document.querySelectorAll('#chatMessages .chat-row.received').forEach(row => {
        const wrapper = row.querySelector('.message-content-wrapper');
        if (!wrapper) return;
        const existing = wrapper.querySelector('.message-reasoning');
        if (hidden) {
            if (existing) existing.remove();
            return;
        }
        const sender = row.dataset.msgSender || '';
        const ts = parseInt(row.dataset.msgTs || '0', 10);
        const isDup = row.dataset.reasoning && _lastShownSender !== null &&
            sender === _lastShownSender && (ts - _lastShownTs) < 5000;
        if (isDup) {
            if (existing) existing.remove();
            return;
        }
        if (!existing && row.dataset.reasoning) {
            const details = createReasoningDetails(row.dataset.reasoning);
            if (details) wrapper.insertBefore(details, wrapper.firstChild);
        }
        if (row.dataset.reasoning) {
            _lastShownSender = sender;
            _lastShownTs = ts;
        }
    });
    document.querySelectorAll('#offline-log-container .offline-entry.ai').forEach(entry => {
        const existing = entry.querySelector('.message-reasoning');
        if (hidden) {
            if (existing) existing.remove();
            return;
        }
        if (!existing && entry.dataset.reasoning) {
            const details = createReasoningDetails(entry.dataset.reasoning);
            const textEl = entry.querySelector('.oe-text');
            if (details) entry.insertBefore(details, textEl || entry.firstChild);
        }
    });
}

window.handleHideReasoningToggle = function() {
    const toggle = document.getElementById('hide-reasoning-toggle');
    const hidden = toggle ? toggle.checked : false;
    try {
        const settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
        settings.hideReasoning = hidden;
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (e) {}
    refreshVisibleReasoningUI();
};

function saveNewPreset() {
    const name = document.getElementById('preset-name-input').value.trim();
    if(!name) return;
    const currentSettings = {
        provider: document.getElementById('api-provider-select').value,
        groupId: document.getElementById('apiGroupIdInput').value,
         endpoint: document.getElementById('apiEndpointInput').value,
        model: document.getElementById('model-select').value,
        temperature: document.getElementById('temperature-slider').value,
        enableMetaDelete: document.getElementById('enable-meta-delete-toggle') ? document.getElementById('enable-meta-delete-toggle').checked : false
    };
    let presets = JSON.parse(localStorage.getItem(PRESETS_KEY) || '{}');
    presets[name] = currentSettings;
    localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
    alert(`预设 "${name}" 已保存`);
    document.getElementById('preset-name-input').value = '';
    loadPresetsToUI();
}

function loadPresetsToUI() {
    const presetSelect = document.getElementById('preset-select');
    if (!presetSelect) return;
    const presets = JSON.parse(localStorage.getItem(PRESETS_KEY) || '{}');
    presetSelect.innerHTML = '<option value="">── 选择已保存配置 ──</option>';
    Object.keys(presets).forEach(key => { const opt = document.createElement('option'); opt.value = key; opt.text = key; presetSelect.appendChild(opt); });
}

function applySelectedPreset(e) {
    const presetName = e.target.value;
    if(!presetName) return;
    const presets = JSON.parse(localStorage.getItem(PRESETS_KEY) || '{}');
    const settings = presets[presetName];
    if(settings) {
        document.getElementById('api-provider-select').value = settings.provider;
        updateUIForProvider(settings.provider);
        document.getElementById('apiEndpointInput').value = settings.endpoint || '';
        document.getElementById('temperature-slider').value = settings.temperature;
        document.getElementById('temperature-value').textContent = settings.temperature;
        
        const metaToggle = document.getElementById('enable-meta-delete-toggle');
        if(metaToggle) metaToggle.checked = settings.enableMetaDelete === true;

        setTimeout(() => {
            const modelSelect = document.getElementById('model-select');
            let exists = false;
            for(let i=0; i<modelSelect.options.length; i++){ if(modelSelect.options[i].value === settings.model) exists = true; }
            if(!exists && settings.model) { const opt = document.createElement('option'); opt.value = settings.model; opt.text = settings.model; modelSelect.appendChild(opt); }
            if(settings.model) modelSelect.value = settings.model;
        }, 50);
    }
}

// 宏展开与思考区已拆到 js/chat_macros.js 和 js/chat_reasoning.js（在 apps.js 之前加载）

// placement: 'user' 用户输入 / 'ai' AI 输出 / 'think' 思考内容
// render=true 时才执行 markdownOnly 脚本（只影响展示，不影响提示词）
function applyPresetRegexScripts(text, scripts, placement = 'ai', render = false) {
    let result = String(text || '');
    if (!Array.isArray(scripts)) return result;

    for (const script of scripts) {
        if (!script || !script.regex) continue;
        const scriptPlacement = script.placement || 'ai';
        if (scriptPlacement !== placement) continue;
        // 用户输入没有独立展示层，markdownOnly 对该位置不生效
        if (scriptPlacement !== 'user' && script.markdownOnly && !render) continue;
        try {
            const flags = typeof script.flags === 'string' && script.flags ? script.flags : 'g';
            const regex = new RegExp(script.regex, flags);
            if (regex.global || regex.sticky) regex.lastIndex = 0;
            let replacement = String(script.replace ?? '')
                .replace(/\{\{match\}\}/gi, () => '$&')
                .replace(/\$0/g, () => '$&');
            result = result.replace(regex, replacement);
        } catch (_) {
            // 单条坏正则跳过，避免整次聊天失败
        }
    }
    return result;
}

// markdownOnly 脚本只在渲染时执行，历史与后续 prompt 始终保留原文
function applyMarkdownOnlyRegexForDisplay(text, placement = 'ai') {
    if (!text) return text;
    const preset = typeof getActiveGenerationPreset === 'function' ? getActiveGenerationPreset() : null;
    const scripts = preset && Array.isArray(preset.regexScripts) ? preset.regexScripts : [];
    const displayScripts = scripts.filter(script => script && script.markdownOnly);
    if (!displayScripts.length) return text;
    return applyPresetRegexScripts(text, displayScripts, placement, true);
}
window.applyMarkdownOnlyRegexForDisplay = applyMarkdownOnlyRegexForDisplay;

// 兼容导入预设里常见的 placement 数组/字符串
function normalizeImportedRegexPlacement(raw) {
    if (Array.isArray(raw)) {
        if (raw.includes(2)) return 'ai';
        if (raw.includes(1) || raw.includes(0)) return 'user';
        return 'ai';
    }
    if (typeof raw === 'string' && ['user', 'ai', 'think'].includes(raw)) return raw;
    return 'ai';
}

// ============================================================
// 有序块组装器：预设的 prompt_order 可以驱动块顺序，
// output_format / critical_reminder 可被预设条目覆盖。
// 没有 prompt_order 时回退到默认顺序（与原有硬编码行为一致）。
// ============================================================
// 内置块 id 的别名表：预设作者可用多种 identifier 命中同一个内置块
const PROMPT_BLOCK_ALIASES = {
    character_core: ['character_core', 'chardescription', 'charpersonality', 'character_description', 'character_personality'],
    relation_anchor: ['relation_anchor', 'scenario', 'personadescription', 'world_info_before', 'worldinfobefore'],
    output_format: ['output_format', 'chat_output_format'],
    critical_reminder: ['critical_reminder', 'critical_anchor', 'post_history_anchor'],
    history: ['history', 'chat_history', 'chathistory', 'message_history'],
    jailbreak: ['jailbreak', 'post_history_instructions', 'post_history'],
    worldbook_after_char: ['worldbook_after_char', 'world_info_after', 'worldinfoafter']
};
function promptBlockIdMatches(identifier, blockId) {
    const id = String(identifier || '').toLowerCase();
    if (!id) return false;
    if (id === String(blockId).toLowerCase()) return true;
    const aliases = PROMPT_BLOCK_ALIASES[blockId] || [];
    return aliases.some(a => a.toLowerCase() === id);
}

// 查预设里是否有启用条目覆盖某内置块；返回处理后的 content，没有返回 null
function findPresetBlockOverride(preset, blockId, scripts, charName, userName) {
    if (!preset || !Array.isArray(preset.prompts)) return null;
    const hit = preset.prompts.find(p => p && !p.marker && p.enabled !== false && p.content && promptBlockIdMatches(p.identifier, blockId));
    if (!hit) return null;
    return applyPresetMacros(applyPresetRegexScripts(String(hit.content), scripts), charName, userName);
}
// 从预设提取全局 prompt_order 的 identifier 序列（仅取顺序，启用态在别处判断）
function getPresetOrderIdentifiers(preset) {
    if (!preset || !Array.isArray(preset.prompt_order)) return null;
    const globalOrder = preset.prompt_order.find(o => o && (o.character_id === 100000 || o.character_id === 100001)) || preset.prompt_order[0];
    if (!globalOrder || !Array.isArray(globalOrder.order)) return null;
    return globalOrder.order.map(item => String((item && item.identifier) || '')).filter(Boolean);
}

function getOrderedPresetPrompts(preset) {
    const prompts = preset && Array.isArray(preset.prompts) ? preset.prompts : [];
    const order = getPresetOrderIdentifiers(preset);
    if (!order || !order.length) return prompts.slice();
    const rank = new Map();
    order.forEach((identifier, index) => {
        const key = identifier.toLowerCase();
        if (!rank.has(key)) rank.set(key, index);
    });
    return prompts
        .map((item, index) => ({ item, index }))
        .sort((a, b) => {
            const aRank = rank.get(String(a.item?.identifier || '').toLowerCase());
            const bRank = rank.get(String(b.item?.identifier || '').toLowerCase());
            return (aRank ?? order.length + a.index) - (bRank ?? order.length + b.index);
        })
        .map(entry => entry.item);
}

function syncPresetGlobalPromptOrder(preset, prompts) {
    const source = preset && Array.isArray(preset.prompt_order) ? preset.prompt_order : [];
    const promptOrder = source.map(group => ({
        ...group,
        order: Array.isArray(group.order) ? group.order.map(item => ({ ...item })) : []
    }));
    let globalOrder = promptOrder.find(group => group && (group.character_id === 100000 || group.character_id === 100001));
    if (!globalOrder) {
        globalOrder = { character_id: 100001, order: [] };
        promptOrder.unshift(globalOrder);
    }

    const previousByIdentifier = new Map();
    (globalOrder.order || []).forEach(item => {
        const key = String(item?.identifier || '').toLowerCase();
        if (!key) return;
        if (!previousByIdentifier.has(key)) previousByIdentifier.set(key, []);
        previousByIdentifier.get(key).push(item);
    });

    globalOrder.order = prompts.map(prompt => {
        const identifier = String(prompt.identifier || '');
        const queue = previousByIdentifier.get(identifier.toLowerCase());
        const previous = queue && queue.length ? queue.shift() : null;
        return { ...(previous || {}), identifier, enabled: prompt.enabled !== false };
    });
    return promptOrder;
}

function loadGenerationPresetsToUI() {
    const select = document.getElementById('generation-preset-select');
    if (!select) return;
    let settings = {};
    try { settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); } catch (_) {}
    select.innerHTML = '<option value="">── 不使用生成预设 ──</option>';
    (Array.isArray(tavernPresets) ? tavernPresets : []).forEach(preset => {
        const opt = document.createElement('option');
        opt.value = preset.id;
        opt.textContent = preset.name || '未命名预设';
        select.appendChild(opt);
    });
    select.value = settings.activePresetId || '';
}

function getActiveGenerationPreset() {
    try {
        const settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
        const id = settings.activePresetId;
        if (!id || !Array.isArray(tavernPresets)) return null;
        return tavernPresets.find(preset => preset.id === id) || null;
    } catch (_) {
        return null;
    }
}

function getEnabledPresetPromptText(preset) {
    if (!preset) return '';
    if (Array.isArray(preset.prompts) && preset.prompts.length) {
        return preset.prompts
            .filter(item => item && item.enabled !== false && !item.marker && item.content)
            .map(item => item.content)
            .join('\n\n');
    }
    return preset.systemPrompt || '';
}

function classifyPresetPromptSlot(item) {
    const identifier = String(item && item.identifier || '').toLowerCase();
    const position = Number(item && item.injection_position);

    if (identifier === 'chathistory' || identifier === 'history') return 'skip';
    if (position === 1) return 'depth';
    if (identifier === 'jailbreak' || position === 7) return 'jailbreak';
    if (['main', 'top', 'before_char', 'worldinfobefore'].includes(identifier) || position === 0 || position === 6) return 'top';
    if (['after_char', 'after_history', 'afterhistory', 'worldinfoafter', 'dialogueexamples'].includes(identifier) || position === 2 || position === 3 || position === 5) return 'afterHistory';
    return 'afterChar';
}

function getActivePresetPromptSlots(preset, scripts) {
    const grouped = { top: [], afterChar: [], afterHistory: [], jailbreak: [] };
    if (!preset || !Array.isArray(preset.prompts)) {
        return { top: '', afterChar: '', afterHistory: '', jailbreak: '' };
    }

    const enabled = getOrderedPresetPrompts(preset)
        .filter(item => item && item.enabled !== false && !item.marker && item.content);

    for (const item of enabled) {
        const slot = classifyPresetPromptSlot(item);
        if (slot !== 'skip' && grouped[slot]) grouped[slot].push(String(item.content));
    }

    const joinAndProcess = arr => applyPresetRegexScripts(arr.filter(Boolean).join('\n\n'), scripts);
    return {
        top: joinAndProcess(grouped.top),
        afterChar: joinAndProcess(grouped.afterChar),
        afterHistory: joinAndProcess(grouped.afterHistory),
        jailbreak: joinAndProcess(grouped.jailbreak)
    };
}

function getGenerationPayloadParams(settings, preset) {
    const params = { temperature: parseFloat((settings && settings.temperature) || 0.7) };
    const src = preset && preset.generationParams ? preset.generationParams : {};
    const addNumber = (key, value) => {
        const num = Number(value);
        if (Number.isFinite(num)) params[key] = num;
    };
    addNumber('temperature', src.temperature ?? (settings && settings.temperature) ?? 0.7);
    addNumber('top_p', src.top_p);
    addNumber('top_k', src.top_k);
    addNumber('min_p', src.min_p);
    addNumber('top_a', src.top_a);
    addNumber('frequency_penalty', src.frequency_penalty);
    addNumber('presence_penalty', src.presence_penalty);
    addNumber('repetition_penalty', src.repetition_penalty);
    addNumber('max_tokens', src.max_tokens);
    return params;
}

window.saveActiveGenerationPreset = function() {
    const select = document.getElementById('generation-preset-select');
    const id = select ? select.value : '';
    let settings = {};
    try { settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); } catch (_) {}
    settings.activePresetId = id || '';
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    if (typeof showToast === 'function') showToast(id ? '已启用生成预设' : '已取消生成预设');
};

window.clearActiveGenerationPreset = function() {
    const select = document.getElementById('generation-preset-select');
    if (select) select.value = '';
    window.saveActiveGenerationPreset();
};

window.getActiveGenerationPreset = getActiveGenerationPreset;
window.getEnabledPresetPromptText = getEnabledPresetPromptText;
window.getActivePresetPromptSlots = getActivePresetPromptSlots;
window.getGenerationPayloadParams = getGenerationPayloadParams;
window.applyPresetRegexScripts = applyPresetRegexScripts;

/* =========================================
   Settings Panel · Section Collapse Toggle
   ========================================= */
window.toggleStgSection = function(sectionId) {
    const bd = document.getElementById('stg-bd-' + sectionId);
    const hd = document.getElementById('stg-hd-' + sectionId);
    if (!bd) return;
    const isOpen = bd.style.display !== 'none' && bd.style.display !== '';
    bd.style.display = isOpen ? 'none' : 'block';
    bd.classList.toggle('open', !isOpen);
    if (hd) hd.classList.toggle('open', !isOpen);
};

/* =========================================
   API Presets (使用现有 PRESETS_KEY)
   ========================================= */
window.deleteApiPreset = function() {
    const sel = document.getElementById('preset-select');
    const name = sel ? sel.value : '';
    if (!name) { if (typeof showToast === 'function') showToast('请先选择一个预设'); return; }
    if (!confirm(`删除 API 预设 "${name}"？`)) return;
    const presets = JSON.parse(localStorage.getItem(PRESETS_KEY) || '{}');
    delete presets[name];
    localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
    loadPresetsToUI();
    if (typeof showToast === 'function') showToast('已删除 · Deleted');
};

/* =========================================
   Voice Presets
   ========================================= */
function loadVoicePresetsToUI() {
    const sel = document.getElementById('voice-preset-select');
    if (!sel) return;
    const presets = JSON.parse(localStorage.getItem(VOICE_PRESETS_KEY) || '{}');
    sel.innerHTML = '<option value="">── 选择语音配置 ──</option>';
    Object.keys(presets).forEach(k => {
        const opt = document.createElement('option');
        opt.value = k; opt.text = k;
        sel.appendChild(opt);
    });
}

window.saveVoicePreset = function() {
    const name = (document.getElementById('voice-preset-name')?.value || '').trim();
    if (!name) { if (typeof showToast === 'function') showToast('请输入预设名称'); return; }
    const preset = {
        voiceApiKey: document.getElementById('voiceApiKeyInput')?.value || '',
        voiceGroupId: document.getElementById('voiceGroupIdInput')?.value || '',
        voiceModel: document.getElementById('voice-model-select')?.value || ''
    };
    const presets = JSON.parse(localStorage.getItem(VOICE_PRESETS_KEY) || '{}');
    presets[name] = preset;
    localStorage.setItem(VOICE_PRESETS_KEY, JSON.stringify(presets));
    document.getElementById('voice-preset-name').value = '';
    loadVoicePresetsToUI();
    if (typeof showToast === 'function') showToast(`语音预设 "${name}" 已保存 ✓`);
};

window.applyVoicePreset = function() {
    const sel = document.getElementById('voice-preset-select');
    const name = sel ? sel.value : '';
    if (!name) return;
    const presets = JSON.parse(localStorage.getItem(VOICE_PRESETS_KEY) || '{}');
    const p = presets[name];
    if (!p) return;
    const vak = document.getElementById('voiceApiKeyInput');
    const vgk = document.getElementById('voiceGroupIdInput');
    const vms = document.getElementById('voice-model-select');
    if (vak) vak.value = p.voiceApiKey || '';
    if (vgk) vgk.value = p.voiceGroupId || '';
    if (vms && p.voiceModel) {
        let found = false;
        for (let i = 0; i < vms.options.length; i++) {
            if (vms.options[i].value === p.voiceModel) { found = true; break; }
        }
        if (!found) {
            const opt = document.createElement('option');
            opt.value = p.voiceModel; opt.text = p.voiceModel;
            vms.appendChild(opt);
        }
        vms.value = p.voiceModel;
    }
    if (typeof showToast === 'function') showToast(`已应用语音预设：${name}`);
};

window.deleteVoicePreset = function() {
    const sel = document.getElementById('voice-preset-select');
    const name = sel ? sel.value : '';
    if (!name) { if (typeof showToast === 'function') showToast('请先选择一个预设'); return; }
    if (!confirm(`删除语音预设 "${name}"？`)) return;
    const presets = JSON.parse(localStorage.getItem(VOICE_PRESETS_KEY) || '{}');
    delete presets[name];
    localStorage.setItem(VOICE_PRESETS_KEY, JSON.stringify(presets));
    loadVoicePresetsToUI();
    if (typeof showToast === 'function') showToast('已删除 · Deleted');
};

/* =========================================
   ImageGen Presets
   ========================================= */
function loadImagegenPresetsToUI() {
    const sel = document.getElementById('imagegen-preset-select');
    if (!sel) return;
    const presets = JSON.parse(localStorage.getItem(IMAGEGEN_PRESETS_KEY) || '{}');
    sel.innerHTML = '<option value="">── 选择生图配置 ──</option>';
    Object.keys(presets).forEach(k => {
        const opt = document.createElement('option');
        opt.value = k; opt.text = k;
        sel.appendChild(opt);
    });
}

function _readImagegenFormValues() {
    const getVal = (id, fallback = '') => { const el = document.getElementById(id); return el ? el.value : fallback; };
    const getChecked = (id) => { const el = document.getElementById(id); return el ? el.checked : false; };
    return {
        naiApiKey: getVal('nai-api-key'),
        naiModel: getVal('nai-model-select'),
        naiSize: getVal('nai-size-select'),
        naiSteps: getVal('nai-steps-input', '28'),
        naiCfg: getVal('nai-cfg-input', '5'),
        naiSampler: getVal('nai-sampler-select'),
        naiSeed: getVal('nai-seed-input', '-1'),
        naiQuality: getChecked('nai-quality-toggle'),
        naiSmea: getChecked('nai-smea-toggle'),
        naiSmeaDyn: getChecked('nai-smea-dyn-toggle'),
        naiUcPreset: getVal('nai-uc-preset', '0'),
        naiProxy: getVal('nai-proxy-select'),
        naiCustomProxy: getVal('nai-custom-proxy'),
        naiPositive: getVal('nai-default-positive'),
        naiNegative: getVal('nai-default-negative'),
        polApiKey: getVal('pol-api-key'),
        polModel: getVal('pol-model-input', 'flux'),
        polEnhance: getChecked('pol-enhance-toggle'),
        engine: getVal('imagegen-active-engine', 'nai'),
        offlineAuto: getChecked('imagegen-offline-auto'),
        offlineEngine: getVal('imagegen-offline-engine', 'pollinations')
    };
}

function _applyImagegenFormValues(p) {
    const setVal = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined) el.value = v; };
    const setChecked = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined) el.checked = v; };
    setVal('nai-api-key', p.naiApiKey);
    setVal('nai-steps-input', p.naiSteps);
    setVal('nai-cfg-input', p.naiCfg);
    setVal('nai-seed-input', p.naiSeed);
    setVal('nai-uc-preset', p.naiUcPreset);
    setVal('nai-custom-proxy', p.naiCustomProxy);
    setVal('nai-default-positive', p.naiPositive);
    setVal('nai-default-negative', p.naiNegative);
    setVal('pol-api-key', p.polApiKey);
    setVal('pol-model-input', p.polModel);
    setChecked('nai-quality-toggle', p.naiQuality);
    setChecked('nai-smea-toggle', p.naiSmea);
    setChecked('nai-smea-dyn-toggle', p.naiSmeaDyn);
    setChecked('pol-enhance-toggle', p.polEnhance);
    setChecked('imagegen-offline-auto', p.offlineAuto);
    // selects with possible dynamic options
    const selectMap = {
        'nai-model-select': 'naiModel',
        'nai-size-select': 'naiSize',
        'nai-sampler-select': 'naiSampler',
        'nai-proxy-select': 'naiProxy',
        'imagegen-active-engine': 'engine',
        'imagegen-offline-engine': 'offlineEngine'
    };
    Object.entries(selectMap).forEach(([id, key]) => {
        const el = document.getElementById(id);
        const val = p[key];
        if (!el || val === undefined) return;
        let found = false;
        for (let i = 0; i < el.options.length; i++) {
            if (el.options[i].value === val) { found = true; break; }
        }
        if (!found && val) {
            const opt = document.createElement('option');
            opt.value = val; opt.text = val;
            el.appendChild(opt);
        }
        if (val) el.value = val;
    });
    // Show custom proxy box if needed
    const customProxyBox = document.getElementById('nai-custom-proxy-box');
    if (customProxyBox) customProxyBox.style.display = (p.naiProxy === 'custom') ? 'block' : 'none';
}

window.saveImagegenPreset = function() {
    const name = (document.getElementById('imagegen-preset-name')?.value || '').trim();
    if (!name) { if (typeof showToast === 'function') showToast('请输入预设名称'); return; }
    const preset = _readImagegenFormValues();
    const presets = JSON.parse(localStorage.getItem(IMAGEGEN_PRESETS_KEY) || '{}');
    presets[name] = preset;
    localStorage.setItem(IMAGEGEN_PRESETS_KEY, JSON.stringify(presets));
    document.getElementById('imagegen-preset-name').value = '';
    loadImagegenPresetsToUI();
    if (typeof showToast === 'function') showToast(`生图预设 "${name}" 已保存 ✓`);
};

window.applyImagegenPreset = function() {
    const sel = document.getElementById('imagegen-preset-select');
    const name = sel ? sel.value : '';
    if (!name) return;
    const presets = JSON.parse(localStorage.getItem(IMAGEGEN_PRESETS_KEY) || '{}');
    const p = presets[name];
    if (!p) return;
    _applyImagegenFormValues(p);
    if (typeof showToast === 'function') showToast(`已应用生图预设：${name}`);
};

window.deleteImagegenPreset = function() {
    const sel = document.getElementById('imagegen-preset-select');
    const name = sel ? sel.value : '';
    if (!name) { if (typeof showToast === 'function') showToast('请先选择一个预设'); return; }
    if (!confirm(`删除生图预设 "${name}"？`)) return;
    const presets = JSON.parse(localStorage.getItem(IMAGEGEN_PRESETS_KEY) || '{}');
    delete presets[name];
    localStorage.setItem(IMAGEGEN_PRESETS_KEY, JSON.stringify(presets));
    loadImagegenPresetsToUI();
    if (typeof showToast === 'function') showToast('已删除 · Deleted');
};

/* =========================================
   End of new preset systems
   ========================================= */

async function fetchAndPopulateModels() {
    const apiKey = document.getElementById('apiKeyInput').value;
    let endpoint = document.getElementById('apiEndpointInput').value;
    const provider = document.getElementById('api-provider-select').value;
    const groupId = document.getElementById('apiGroupIdInput').value;
    const btn = document.getElementById('fetch-models-btn');
    
    if (!endpoint) { alert('请先输入 API Base URL'); return; }
    endpoint = endpoint.replace(/\/$/, '');
    let fetchUrl = endpoint.endsWith('/v1') ? `${endpoint}/models` : `${endpoint}/v1/models`;

    if (provider.startsWith('minimax') && groupId) {
        fetchUrl += `?GroupId=${groupId}`;
    }

    btn.querySelector('i').classList.add('fa-spin');
    try {
        const headers = { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' };
        if (provider.startsWith('minimax') && groupId) headers['GroupId'] = groupId;
        
        const response = await fetch(fetchUrl, { method: 'GET', headers: headers });
        if (!response.ok) throw new Error('Network error');
        const data = await response.json();
        const modelSelect = document.getElementById('model-select');
        modelSelect.innerHTML = '';
        if (data.data && Array.isArray(data.data)) {
            data.data.forEach(item => { const opt = document.createElement('option'); opt.value = item.id; opt.text = item.id; modelSelect.appendChild(opt); });
            alert(`成功加载 ${data.data.length} 个模型`);
        }
    } catch (error) { alert('获取模型失败: ' + error.message); } 
    finally { btn.querySelector('i').classList.remove('fa-spin'); }
}

// 测试聊天 API 连通性：用当前填写的 Key / 地址 / 模型发一条最小消息
async function testApiConnection() {
    const btn = document.getElementById('test-api-btn');
    const result = document.getElementById('test-api-result');
    const provider = document.getElementById('api-provider-select').value;
    const apiKey = document.getElementById('apiKeyInput').value.trim();
    const groupId = document.getElementById('apiGroupIdInput').value.trim();
    let endpoint = document.getElementById('apiEndpointInput').value.trim().replace(/\/+$/, '');
    const model = document.getElementById('model-select').value;

    function fail(msg) { result.style.color = '#ff4d4f'; result.textContent = msg; }

    if (!apiKey) { fail('请先填写 API Key'); return; }
    if (!model) { fail('请先选择聊天模型（可点模型旁的刷新按钮获取）'); return; }
    if (!endpoint) {
        if (provider === 'gemini') endpoint = 'https://generativelanguage.googleapis.com';
        else if (provider === 'claude') endpoint = 'https://api.anthropic.com';
    }
    if (!endpoint) { fail('请先填写 Base URL'); return; }

    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 正在测试...';
    result.style.color = '#888';
    result.textContent = '正在连接服务器，请稍候…';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);

    try {
        let url, headers, body;
        if (provider === 'gemini') {
            url = `${endpoint}/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
            headers = { 'Content-Type': 'application/json' };
            body = { contents: [{ parts: [{ text: 'Hi' }] }] };
        } else if (provider === 'claude') {
            url = endpoint.endsWith('/v1') ? `${endpoint}/messages` : `${endpoint}/v1/messages`;
            headers = { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' };
            body = { model, max_tokens: 1, messages: [{ role: 'user', content: 'Hi' }] };
        } else {
            url = endpoint.endsWith('/v1') ? `${endpoint}/chat/completions` : `${endpoint}/v1/chat/completions`;
            headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` };
            if (provider.startsWith('minimax') && groupId) headers['GroupId'] = groupId;
            body = { model, messages: [{ role: 'user', content: 'Hi' }], stream: false };
        }

        const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: controller.signal });
        const text = await response.text();
        if (response.ok) {
            result.style.color = '#34a853';
            result.textContent = `✅ 连接成功（HTTP ${response.status}），Key 和模型都可用`;
        } else {
            let msg = text;
            try { const j = JSON.parse(text); msg = (j.error && j.error.message) || j.message || text; } catch (e) { }
            fail(`连接失败 HTTP ${response.status}：${String(msg).slice(0, 120)}`);
        }
    } catch (e) {
        fail(e.name === 'AbortError' ? '连接超时（30 秒），请检查网址或网络' : '网络错误：' + e.message + '（可能是网址不对或跨域被拦）');
    } finally {
        clearTimeout(timer);
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-plug" style="margin-right:6px;"></i> 测试连接';
    }
}

async function fetchAndPopulateVoiceModels() {
    // 【修改点】：优先获取专门的语音API Key和GroupID，如果没有填，才降级使用聊天的
    const apiKey = document.getElementById('voiceApiKeyInput').value || document.getElementById('apiKeyInput').value;
    const groupId = document.getElementById('voiceGroupIdInput').value || document.getElementById('apiGroupIdInput').value;
    let endpoint = document.getElementById('apiEndpointInput').value;
    
    if (!endpoint) { alert('请先输入 API Base URL'); return; }
    endpoint = endpoint.replace(/\/$/, '');
    let fetchUrl = endpoint.endsWith('/v1') ? `${endpoint}/models` : `${endpoint}/v1/models`;

    if (provider.startsWith('minimax') && groupId) {
        fetchUrl += `?GroupId=${groupId}`;
    }

    btn.querySelector('i').classList.add('fa-spin');
    try {
        const headers = { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' };
        if (provider.startsWith('minimax') && groupId) headers['GroupId'] = groupId;
        
        const response = await fetch(fetchUrl, { method: 'GET', headers: headers });
        if (!response.ok) throw new Error('Network error');
        const data = await response.json();
        const voiceModelSelect = document.getElementById('voice-model-select');
        voiceModelSelect.innerHTML = '';
        if (data.data && Array.isArray(data.data)) {
            // Filter models that are likely voice models
            const voiceModels = data.data.filter(item => 
                item.id.toLowerCase().includes('speech') || 
                item.id.toLowerCase().includes('audio') || 
                item.id.toLowerCase().includes('voice')
            );
            const modelsToShow = voiceModels.length > 0 ? voiceModels : data.data;

            modelsToShow.forEach(item => { 
                const opt = document.createElement('option'); 
                opt.value = item.id; 
                opt.text = item.id; 
                voiceModelSelect.appendChild(opt); 
            });
            alert(`成功加载 ${modelsToShow.length} 个语音模型`);
        }
    } catch (error) { alert('获取语音模型失败: ' + error.message); } 
    finally { btn.querySelector('i').classList.remove('fa-spin'); }
}



// === 定义头像地址 (你可以随时换这里的图片链接) ===
const AVATAR_AI = "https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=200&auto=format&fit=crop"; // 左边的头像
let AVATAR_USER = "https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?q=80&w=200&auto=format&fit=crop";



window.initializeGreetingTypewriter = function() {
    const greetingElement = document.getElementById("greetingText");
    if (!greetingElement) return;
    greetingElement.innerHTML = '';
    const h = new Date().getHours();
    let text = h < 12 ? "Good Morning," : (h < 18 ? "Good Afternoon," : "Good Evening,");
    let i = 0;
    function type() { if (i < text.length) { greetingElement.innerHTML += text.charAt(i); i++; setTimeout(type, 100); } }
    setTimeout(type, 500);
}
/* =========================================
   Step 3: 微信功能逻辑
   ========================================= */

// 1. 打开微信APP
window.openWeChatApp = function() {
    const app = document.getElementById('wechatApp');
    if(app) {
        app.classList.add('open');
        // 默认进第一个tab
        switchWcTab('chats', document.querySelector('.wc-tab-item'));
    }
}

// 2. 切换底部的四个Tab (聊天、通讯录、动态、个人)
// 【修改版：朋友圈Tab下改变加号按钮功能】
// 2. 切换底部的四个Tab (聊天、通讯录、动态、个人)
// 【修改版：确保 Chats 和 Contacts 页面右上角是加号菜单】
window.switchWcTab = function(tabName, clickedBtn) {
    const tabs = Array.from(document.querySelectorAll('.wc-tab-content'));
    switchSoftDisplays(
        tabs.map(el => ({
            key: el.id.replace('tab-', ''),
            el,
            display: 'block'
        })),
        tabName
    );

    // 更新按钮变色
    document.querySelectorAll('.wc-tab-item').forEach(el => el.classList.remove('active'));
    if(clickedBtn) clickedBtn.classList.add('active');

    // 更新顶部标题
    const titles = {
        'chats': 'Chats',
        'contacts': 'Contacts',
        'moments': 'Discover',
        'me': 'Me'
    };
    const titleEl = document.getElementById('wc-header-title');
    if(titleEl) titleEl.innerText = titles[tabName] || 'WeChat';

    // === 【关键修改】右上角图标逻辑 ===
    const headerIconContainer = document.querySelector('.wc-header-icons');
    // 找到现在的图标元素
    const currentIcon = headerIconContainer.querySelector('.fas.fa-plus-circle, .fas.fa-camera');
    
    if (currentIcon) {
        // 克隆节点以移除旧监听器，防止事件堆叠
        const newIcon = currentIcon.cloneNode(true);
        currentIcon.parentNode.replaceChild(newIcon, currentIcon);

        if (tabName === 'moments') {
            // --- 朋友圈模式：变成“照相机” ---
            clearMomentsUnreadCount(); // 【新增】只要切到这页，瞬间清除空间红点
            newIcon.className = 'fas fa-camera'; 
            newIcon.onclick = function() { openPostMomentModal(); };
        } else {
            // --- 聊天/通讯录模式：变成“加号”并触发菜单 ---
            newIcon.className = 'fas fa-plus-circle';
            // 点击加号 -> 切换显示下拉菜单
            newIcon.onclick = function(e) { toggleWeChatMenu(e); };
        }
    }
}
function getEffectiveGreeting(friend) {
    if (!friend) return '';
    const mode = friend.greetingMode || ((friend.greetingList && friend.greetingList.length) ? 'tavern' : (friend.tavernGreeting ? 'tavern' : 'custom'));

    let raw = '';
    if (mode === 'none') return '';

    if (mode === 'tavern') {
        const list = Array.isArray(friend.greetingList) ? friend.greetingList : [];
        const idx = Number.isInteger(friend.greetingSelected) ? friend.greetingSelected : 0;
        const pick = list[idx] || list[0] || friend.tavernGreeting || '';
        raw = String(pick).trim();
    } else {
        raw = (friend.greetingCustom || friend.greeting || '').trim();
    }
    
    const myName = (typeof personasMeta !== 'undefined' && typeof currentPersonaId !== 'undefined' && personasMeta[currentPersonaId]) ? personasMeta[currentPersonaId].name : 'User';
    const charName = friend.realName || '助手';
    return String(raw).replace(/{{char}}/gi, charName).replace(/{{user}}/gi, myName);
}


window.toggleGreetingEditor = function() {
    // 统一编辑版 — 保留此函数供兼容性调用，无需任何操作
};

window.renderGreetingListUI = function(friend) {
    renderGreetingPresetsUI(friend);
};

function renderGreetingPresetsUI(friend) {
    const container = document.getElementById('cs-greeting-presets');
    if (!container) return;
    container.innerHTML = '';

    const arr = Array.isArray(friend.greetingList) ? friend.greetingList :
        (friend.tavernGreeting ? [friend.tavernGreeting] : []);

    if (!arr.length) return; // 没有预设则不显示

    // 小标题
    const label = document.createElement('div');
    label.style.cssText = 'font-size: calc(10px * var(--font-scale));color:#bbb;font-weight:700;letter-spacing:1px;margin-bottom:8px;text-transform:uppercase;';
    label.innerText = '▼ 预设开场白（点击填入）';
    container.appendChild(label);

    const numChars = ['一','二','三','四','五','六','七','八','九','十'];

    // 外层滚动容器
    const scrollBox = document.createElement('div');
    scrollBox.style.cssText = [
        'border:1px solid #e8e8e8',
        'border-radius:10px',
        'overflow-y:auto',
        'max-height:120px',
        'background:#fafafa'
    ].join(';');

    arr.forEach((txt, idx) => {
        const preview = String(txt).trim();
        if (!preview) return;

        const row = document.createElement('div');
        const label = `开场白${numChars[idx] || (idx + 1)}`;
        row.style.cssText = [
            'padding:8px 12px',
            'font-size: calc(12px * var(--font-scale))',
            'font-weight:600',
            'color:#555',
            'cursor:pointer',
            'border-bottom:1px solid #f0f0f0',
            'transition:background 0.1s',
            'user-select:none'
        ].join(';');
        row.innerText = label;

        row.addEventListener('mouseenter', () => { row.style.background = '#333'; row.style.color = '#fff'; });
        row.addEventListener('mouseleave', () => { row.style.background = ''; row.style.color = '#555'; });

        row.onclick = () => {
            const ta = document.getElementById('cs-greeting-unified');
            if (!ta) return;
            ta.value = preview;
            ta.style.height = 'auto';
            ta.style.height = Math.min(ta.scrollHeight, 260) + 'px';
            ta.style.outline = '2px solid #333';
            setTimeout(() => { ta.style.outline = ''; }, 700);
            // 高亮选中行
            scrollBox.querySelectorAll('div').forEach(r => r.style.background = '');
            row.style.background = '#f0f0f0';
            row.style.color = '#333';
        };

        scrollBox.appendChild(row);
    });

    // 去掉最后一行的底部边框
    const lastRow = scrollBox.lastElementChild;
    if (lastRow) lastRow.style.borderBottom = 'none';

    container.appendChild(scrollBox);
}




window.openChatDetail = async function(name) {
    // 【新增】进入单人聊天时，清除该角色的未读数据
    if (friendsData[name]) {
        friendsData[name].unreadCount = 0;
        saveFriendsData(); // 保存到本地，防止刷新又弹出来
    }
    updateChatListUnreadUI(name); // 消除列表上的气泡
    updateDockUnreadDot();        // 重新计算底部Dock的红点

    stopDanmakuLoop();

    const dmLayer = document.getElementById('danmaku-layer');
    if(dmLayer) dmLayer.innerHTML = '';
    danmakuPool = [];
    
    currentChatId = name;
    currentChatType = 'single';
    if (typeof window.removeGroupPlusPanel === 'function') window.removeGroupPlusPanel();

    const chatView = document.getElementById('chatLayer');
    if(chatView) {
        const titleEl = chatView.querySelector('.chat-header span');
        const displayName = (friendsData[name] && friendsData[name].remark) ? friendsData[name].remark : name;
        if(titleEl) {
             titleEl.innerHTML = `${displayName}<small style="font-size: calc(9px * var(--font-scale)); color:#aaa; font-weight:400; letter-spacing:1px; text-transform:uppercase;">Online</small>`;
        }
        // 恢复单聊专属按钮的显示（心声图标）
        const heartBtn = chatView.querySelector('.fa-heart-pulse');
        if (heartBtn) heartBtn.style.display = '';
        // 恢复设置图标点击为单聊设置
        const settingsBtn = chatView.querySelector('.fa-cog');
        if (settingsBtn) settingsBtn.onclick = () => openChatSettingsPage();

        chatView.classList.add('show');
    }

    // 应用单聊视觉美化设置（背景/气泡主题/CSS）
    applySingleChatVisualSettings(name);

    const chatMessages = document.getElementById('chatMessages');
    chatMessages.innerHTML = '';

    // 重置时间气泡计时器，每次进入聊天都从零开始
    _lastChatMsgTimestamp = 0;

    const history = await loadChatHistory(name);

    // 虚拟列表/截断：只渲染最后50条，滚动到顶部时加载更多
    window._currentChatHistory = history;
    window._currentChatRenderedCount = 0;
    const CHAT_BATCH_SIZE = 50;

    let currentRealAvatar = null;
    if (friendsData[name] && friendsData[name].avatar) {
        currentRealAvatar = friendsData[name].avatar;
    }

    const renderChatBatch = (isInitial = false) => {
        if (!window._currentChatHistory || window._currentChatRenderedCount >= window._currentChatHistory.length) return;

        const total = window._currentChatHistory.length;
        const startIndex = Math.max(0, total - window._currentChatRenderedCount - CHAT_BATCH_SIZE);
        const batch = window._currentChatHistory.slice(startIndex, total - window._currentChatRenderedCount);

        const oldScrollHeight = chatMessages.scrollHeight;
        
        // 我们需要把新批次插在最前面，但要保持顺序
        // 因为 appendMessage 是在末尾追加，所以我们先用一个临时容器渲染，再把它插到 chatMessages 前面
        const tempContainer = document.createElement('div');
        
        // 覆盖原始的 appendMessage 等操作，重定向到 tempContainer
        const originalAppendChild = chatMessages.appendChild.bind(chatMessages);
        chatMessages.appendChild = (node) => tempContainer.appendChild(node);
        
        // 暂存和重置 _lastChatMsgTimestamp 以防时间错乱，最好不重置
        
        batch.forEach(msg => {
            if (msg.isOffline) {
                // 离线消息不渲染，但仍需更新时间戳以保证后续消息的5分钟间隔判断正确
                if (msg.timestamp && msg.timestamp > 0) _lastChatMsgTimestamp = msg.timestamp;
                return;
            }

            // 【核心修复】渲染撤回消息状态
            if (msg.isRevoked) {
                // 撤回消息也需要更新时间戳，防止下一条消息的5分钟间隔判断失准
                if (msg.timestamp && msg.timestamp > 0) _lastChatMsgTimestamp = msg.timestamp;

                const systemTip = document.createElement('div');
                systemTip.className = 'msg-system-revoke';
                const escapedText = (msg.originalText || '').replace(/'/g, "\\'").replace(/"/g, "&quot;");
                systemTip.innerHTML = `<span>你撤回了一条消息 <span style="color:#576b95;cursor:pointer;" onclick="document.getElementById('chatInput').value='${escapedText}'">重新编辑</span></span>`;
                
                const row = document.createElement('div');
                row.className = `chat-row system`;
                row.setAttribute('data-msg-id', msg.id); 
                row.appendChild(systemTip);
                chatMessages.appendChild(row);
                return;
            }

            let displayAvatar = msg.customAvatar;
            if (msg.type === 'received' && currentRealAvatar) {
                displayAvatar = currentRealAvatar;
            }
            
            // 【核心修复】必须传入 msg.id 才能保证与数据库挂钩，同时传入 msg.timestamp 让时间气泡显示正确时间
            appendMessage(msg.text, msg.type, displayAvatar, msg.senderName, msg.translation, msg.id, msg.timestamp, msg.reasoning);
        });

        // 还原 appendChild
        chatMessages.appendChild = originalAppendChild;
        
        // 把渲染好的批次插入到列表最前面
        chatMessages.insertBefore(tempContainer, chatMessages.firstChild);
        
        window._currentChatRenderedCount += batch.length;
        
        if (window._currentChatRenderedCount >= total) {
             const historyLabel = document.createElement('div');
             historyLabel.innerHTML = `<div style="text-align:center; margin: 10px 0;"><span style="background:rgba(0,0,0,0.04); padding:4px 12px; border-radius:12px; font-size: calc(10px * var(--font-scale)); color:#999; font-weight:500;">History</span></div>`;
             chatMessages.insertBefore(historyLabel, chatMessages.firstChild);
        }

        if (isInitial) {
            chatMessages.scrollTop = chatMessages.scrollHeight;
        } else {
            // 保持滚动位置
            chatMessages.scrollTop = chatMessages.scrollHeight - oldScrollHeight;
        }
    };


    if (history.length > 0) {
        renderChatBatch(true);
        
        // 添加滚动监听
        chatMessages.onscroll = () => {
            if (chatMessages.scrollTop === 0) {
                renderChatBatch(false);
            }
        };

    } else {
        const friend = friendsData[name];
        const greetingText = getEffectiveGreeting(friend);
        if (friend && greetingText) {
            const avatar = friend.avatar || null;
            const msgId = 'msg_sys_' + Date.now();
            appendMessage(greetingText, 'system', avatar, name, null, msgId);

            saveMessageToHistory(name, {
                id: msgId,
                text: greetingText,
                type: 'system',
                senderName: name,
                customAvatar: avatar
            });
        } else {
            chatMessages.innerHTML = `<div style="text-align:center; margin: 10px 0;"><span style="background:rgba(0,0,0,0.04); padding:4px 12px; border-radius:12px; font-size: calc(10px * var(--font-scale)); color:#999; font-weight:500;">Today</span></div>`;
        }
    }
}



// 4. (可选) 点击Dock栏的聊天图标也能打开
const originalToggleChat = window.toggleChat;
window.toggleChat = function() {
    const app = document.getElementById('wechatApp');
    // 如果微信还没开，先打开微信主页
    if(!app.classList.contains('open')) {
        openWeChatApp();
    } else {
        // 如果已经开了，就执行原来的逻辑（比如关闭聊天详情）
        const chatLayer = document.getElementById('chatLayer');
        chatLayer.classList.toggle('show');
        
          // === 退出聊天界面时：停止弹幕 + 清理多选栏 ===
          if (!chatLayer.classList.contains('show')) {
              stopDanmakuLoop();
              const dmLayer = document.getElementById('danmaku-layer');
              if(dmLayer) dmLayer.innerHTML = '';
              // 退出聊天时强制退出多选模式，防止 wc-multi-select-bar 残留在底部
              if (typeof exitMultiSelectMode === 'function') exitMultiSelectMode();
          }
    }
}

// === 新增功能：关闭微信APP ===
window.closeWeChatApp = function() {
    // 找到微信的界面
    const app = document.getElementById('wechatApp');
    if(app) {
        app.classList.remove('open');
    }
    // === 新增：关闭微信时彻底清空弹幕 ===
    stopDanmakuLoop();
    const dmLayer = document.getElementById('danmaku-layer');
    if(dmLayer) dmLayer.innerHTML = '';
}

// 顺便把线下模式的关闭也加上清理
window.closeOfflineMode = function() {
    document.getElementById('offlineModeView').classList.remove('show');
    // === 新增：退出线下模式时立刻停止弹幕 ===
    stopDanmakuLoop();
    const dmLayer = document.getElementById('danmaku-layer');
    if(dmLayer) dmLayer.innerHTML = '';
}

/* =========================================
   新增：微信加号菜单功能逻辑
   ========================================= */

// 1. 切换菜单显示/隐藏
window.toggleWeChatMenu = function(event) {
    // 阻止冒泡，防止点击按钮本身时触发document的关闭事件
    if(event) event.stopPropagation();
    
    const menu = document.getElementById('wc-plus-menu');
    if (menu) {
        menu.classList.toggle('active');
    }
}

// 点击屏幕其他地方时，自动关闭菜单
document.addEventListener('click', function() {
    const menu = document.getElementById('wc-plus-menu');
    if (menu && menu.classList.contains('active')) {
        menu.classList.remove('active');
    }
});

// 2. 功能一：添加 AI 聊天人设
window.featureAddAIPersona = function() {
    // 关闭菜单
    toggleWeChatMenu();
    
    // 简单的交互：询问名字
    const name = prompt("请输入新 AI 角色的名字 :");
    if (name) {
        // 直接打开聊天窗口，并把标题改成这个名字
        openChatDetail(name);
        // 向对话框里加一句系统提示
        setTimeout(() => {
            const chatMessages = document.getElementById('chatMessages');
            chatMessages.innerHTML = ''; // 清空旧消息
            appendMessage(`你已成功创建角色: ${name}。快开始聊天吧！`, 'received');
        }, 300);
    }
}

// 4. 功能三：导入酒馆角色卡
// 触发文件选择
window.featureImportCard = function() {
    toggleWeChatMenu();
    const fileInput = document.getElementById('tavern-card-input');
    if(fileInput) fileInput.click(); // 模拟点击隐藏的文件框
}





/* =========================================
   新增逻辑：好友管理与 AI 人设动态切换
   请把这段代码粘贴到 apps.js 的最底部
   ========================================= */

// 全局变量：存储所有好友的数据
// 格式: { "好友名字": { realName, persona, ... } }
// === [新增] 模拟的世界书列表数据源 (实际项目中可能从后台获取) ===
const AVAILABLE_WORLDBOOKS = [
    { id: 'wb_cyberpunk', name: '赛博朋克2077：夜之城' },
    { id: 'wb_fantasy', name: '艾尔登法环：交界地' },
    { id: 'wb_school', name: '私立紫藤学园 (日常)' },
    { id: 'wb_post_apo', name: '废土生存指南' }
];

let friendsData = {};
let currentChatId = null; // 记录当前正在和谁聊天

// 供其他模块（如 galgame）表
window.getAllFriends = function() {
    return Object.keys(friendsData).map(id => Object.assign({ id }, friendsData[id]));
};
window.getCurrentChatId = () => currentChatId; // 暴露给 app_memory.js 等外部脚本读取
let pendingRegenMsgId = null;
let momentsFeed = [];
// 初始化默认的一个 AI 好友
friendsData['Hannah AI'] = {
    realName: 'Hannah',
    remark: 'Hannah AI',
    persona: 'You are a helpful assistant living inside a virtual phone interface.',
    worldbook: '',
    greeting: ''
};

// --- 1. 弹窗控制函数 ---

// 打开“添加好友”弹窗
window.showAddFriendModal = function() {
    toggleWeChatMenu(); // 先关掉右上角的小菜单
    const modal = document.getElementById('add-friend-modal');
    if(modal) modal.classList.add('active');
    
    // === 下面是具体的清空操作 ===
    
    // 1. 获取这几个输入框
    const realNameInput = document.getElementById('af-realname');
    const remarkInput = document.getElementById('af-remark');
    const personaInput = document.getElementById('af-persona');     // 角色人设框
    const worldInput = document.getElementById('af-worldbook');
    const greetingInput = document.getElementById('af-greeting');   // 开场白框

    // 2. 清空里面的文字（让你下次打开时是空白的）
    realNameInput.value = '';
    remarkInput.value = '';
    personaInput.value = '';
    worldInput.value = '';
    greetingInput.value = '';

    // 3. 【关键修改】重置高度（让你下次打开时，框框恢复原样）
    // 这行代码的意思是：忘掉用户刚才拉的高度，恢复成 CSS 默认的样子
    personaInput.style.height = '';
    greetingInput.style.height = '';
}


// --- 2. 确认添加好友逻辑 ---

window.confirmAddFriend = function() {
    // 获取用户填的内容
    const realName = document.getElementById('af-realname').value.trim();
    const remark = document.getElementById('af-remark').value.trim();
    const persona = document.getElementById('af-persona').value.trim();
    const worldbook = document.getElementById('af-worldbook').value.trim();
    const greeting = document.getElementById('af-greeting').value.trim();

    // 检查必填项
    if (!realName) {
        alert("必须填写真实姓名！");
        return;
    }

    // 决定显示的ID（有备注用备注，没备注用真名）
    const chatId = remark || realName;
    friendsData[chatId] = {
    realName: realName,
    remark: remark,
    persona: persona || "你是一个普通的微信好友。",
    worldbook: worldbook,
    greeting: greeting,
    avatar: '',
    mindState: {
        action: "正在观察你",
        location: "聊天界面",
        weather: "晴",
        murmur: "我刚出现。先看看你会怎么和我说第一句话。也许接下来会变得有意思。",
        kaomoji: "( ˙W˙ )",
        bgm: "No BGM"
    },
    chatSettings: {},
    summaryConfig: {
        turnCount: 20,
        wordCount: 200,
        prompt: ''
    },
    summaries: [],
    relationshipLog: []
};





    // 【新增】立即持久化保存到 LocalStorage
    saveFriendsData();

    // 在界面的聊天列表里加一行
    addFriendToChatList(chatId, greeting);

    // 关闭弹窗
    closeAddFriendModal();
    // ★ 新增：更新通讯录列表
    rebuildContactsList();
    // 自动帮用户打开这个新聊天
    // setTimeout(() => openChatDetail(chatId), 500);
}

// 辅助函数：把新好友画到界面上
function addFriendToChatList(name, lastMsg) {
    const chatList = document.querySelector('#tab-chats'); // 找到聊天列表
    const searchBar = chatList.querySelector('.wc-search-container'); // 找到搜索框
    
    // 创建新的一行
    const newItem = document.createElement('div');
    newItem.className = 'wc-chat-item widget-1x1 sortable-item';
    newItem.setAttribute('data-chat-id', name); 
    // 点击这一行时，打开对应名字的聊天
    newItem.onclick = function() { openChatDetail(name); }; 

    // 优先使用设置的头像，没有则生成随机头像
    const friend = friendsData[name];
    const avatarUrl = (friend && friend.avatar) ? friend.avatar : `https://api.dicebear.com/7.x/avataaars/svg?seed=${name}`;

    newItem.innerHTML = `
        <div class="wc-avatar">
            <img src="${avatarUrl}">
            ${lastMsg ? '<div class="wc-badge">1</div>' : ''}
        </div>
        <div class="wc-info">
            <div class="wc-top-row">
                <span class="wc-name">${name}</span>
                <span class="wc-time">Just now</span>
            </div>
            <div class="wc-msg-preview">${lastMsg || '点击开始聊天'}</div>
        </div>
    `;

    // 把新行插在搜索框下面
    if(searchBar && searchBar.nextSibling) {
        chatList.insertBefore(newItem, searchBar.nextSibling);
    } else {
        chatList.appendChild(newItem);
    }
}



// --- 4. 修改后的 AI 发送函数 (注入人设) ---
function formatSpecialMessageForAI(text) {
    if (!text || typeof text !== 'string') return '';

    // 描述图片 -> 发给 AI 时伪装成“用户发了一张照片”
    if (text.startsWith('[IMG_DESC]') || text.match(/^\[img-(.+?)\]$/i)) {
        let desc = text.startsWith('[IMG_DESC]') ? text.replace('[IMG_DESC]', '').trim() : text.match(/^\[img-(.+?)\]$/i)[1].trim();
        return `[System: User sent a photo. You should treat it as a real image. The photo shows: ${desc}]`;
    }

    return text;
}

function formatChatPreviewText(text, isOffline = false) {
    if (!text) return '点击开始聊天';
    if (isOffline) return '[故事进展]';

    if (text.startsWith('[INTIMATE_')) return '[亲密付消息]';

    if (text.startsWith('[IMG_DESC]') || text.match(/^\[img-(.+?)\]$/i)) {
        let desc = text.startsWith('[IMG_DESC]') ? text.replace('[IMG_DESC]', '').trim() : text.match(/^\[img-(.+?)\]$/i)[1].trim();
        return `[图片] ${desc.length > 12 ? desc.slice(0, 12) + '...' : desc}`;
    }

    if (text.startsWith('[VOICE]')) return '[语音]';

    return text.length > 25 ? text.slice(0, 25) + '...' : text;
}
// === 升级版 AI 发送逻辑 (完整生态 + JSON 核心引擎版) ===
async function sendMessageToAI(userMessage, options = {}) {
    const previewOnly = options.previewOnly === true;
    if (!previewOnly) {
        if (currentAiController) currentAiController.abort();
        currentAiController = new AbortController();
    }
    const targetChatId = currentChatId;
    const targetChatType = currentChatType;

    const chatMessages = document.getElementById('chatMessages');
    const settingsJSON = localStorage.getItem(SETTINGS_KEY);
    
    if (!settingsJSON) {
        showAiErrorModal('未配置 API', '请先到 Settings → AI Chat 配置 API Key / Base URL / Model');
        return;
    }

    const settings = JSON.parse(settingsJSON);
    const activePreset = getActiveGenerationPreset();
    const activePresetScripts = activePreset && Array.isArray(activePreset.regexScripts) ? activePreset.regexScripts : [];

    // 预览只组装 Prompt，不创建 loading，也不中止正在进行的生成
    const loadingId = 'loading-' + Date.now();
    let loadingBubble = null;
    if (!previewOnly) {
        loadingBubble = document.createElement('div');
        loadingBubble.className = 'message-bubble loading';
        loadingBubble.id = loadingId;
        loadingBubble.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> ...';
        chatMessages.appendChild(loadingBubble);
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    let systemPrompt = "";
    const myPromptBlocks = [];
    const addPromptBlock = (id, content) => {
        const text = String(content || '').trim();
        if (text) myPromptBlocks.push({ id, content: text });
    };
    let f = friendsData[targetChatId] || {};
    let chatSettings = f.chatSettings || {}; 

    // --- 预处理 userMessage 中的表情包和语音 ---
    if (typeof userMessage === 'string') {
        userMessage = userMessage.split('\n').map(line => {
            let processed = line.trim();
            if (/^\[表情:.*?\]$/.test(processed)) {
                const name = processed.match(/^\[表情:(.*?)\]$/)[1];
                let sticker = (window.allStickers || []).find(s => s.name === name);
                if (sticker) {
                    if (chatSettings.visionStickerEnabled) {
                        return `[System: User sent a sticker named "${name}". IMAGE_CONTENT:${sticker.url}]`;
                    } else {
                        return `[System: User sent a sticker/meme named "${name}". Please react to it appropriately.]`;
                    }
                }
            }
            if (processed.startsWith('[VOICE]')) {
                const voiceText = processed.replace('[VOICE]', '').trim();
                if (voiceText && voiceText !== '（语音消息）' && voiceText !== '（未识别到文字）') {
                    return `[System: User sent a voice message saying: "${voiceText}"]`;
                } else {
                    return `[System: User sent a voice message but no text could be extracted.]`;
                }
            }
            return line; 
        }).join('\n');
        userMessage = applyPresetRegexScripts(userMessage, activePresetScripts, 'user');
    }

   // --- 翻译模式检查 ---
const TRANS_SEPARATOR = "___TRANSLATION_SEP___";
let isTranslationEnabled = false;
if (targetChatType !== 'group') {
    if (chatSettings.translationMode === 'ai_to_zh') isTranslationEnabled = true;
    else if (chatSettings.translationMode === 'ai_to_en') isTranslationEnabled = 'en';
    else if (chatSettings.translationMode === 'auto_dialect') isTranslationEnabled = 'auto'; // 新增：智能同传模式
}


    // --- 表情包权限判定与系统级注入 ---
    let stickerPrompt = "";
    let availableStickerNames = [];
    if (chatSettings.activeStickers && chatSettings.activeStickers.length > 0 && window.allStickers) {
        window.allStickers.forEach(s => {
            let catStr = `${s.scope}|${s.category}`;
            if (chatSettings.activeStickers.includes(catStr) && (s.scope === 'global' || (s.scope === 'exclusive' && s.owner === currentChatId))) {
                availableStickerNames.push(s.name);
            }
        });
    }

    // === 判断是群聊还是单聊 ===
    let charName = '助手'; // Default fallback
    if (targetChatType === 'group' && targetChatId) {
        // ------ 群聊逻辑 (保持原版纯文本模式，群聊用JSON太容易崩) ------
        const group = groupsData[targetChatId];
        let charactersInfo = "";
        group.members.forEach(memberId => {
            const mem = friendsData[memberId];
            if(mem) charactersInfo += `Name: ${mem.realName}\nPersona: ${mem.persona}\n\n`;
        });

        const gSet = group.settings || {};
        const _gMin = Math.max(1, parseInt(gSet.replyMin) || 1);
        const _gMax = Math.max(_gMin, parseInt(gSet.replyMax) || 5);

        addPromptBlock('group_main', `
        你负责扮演这个群里除用户以外的所有角色，自然地推动群聊对话。

        [群成员设定]
        ${charactersInfo}
        ${(() => { const me = personasMeta[currentPersonaId]; return (me && me.persona) ? `[用户身份]\n        ${me.persona}` : ''; })()}

        【回复要求】
        - 模拟真实的群聊节奏，成员间自然互动。
        - 你本次必须生成 ${_gMin} 到 ${_gMax} 条消息。不要一次性发一大段话。
        【禁止】以任何形式替用户发言。
        输出格式：每行一条，角色名: 消息内容
        `);
    } else {
        // ------ 单聊逻辑 (结构化多部分提示词模板) ------
        const currentAffection = Number(f.affection || 0);
        const myName = (typeof personasMeta !== 'undefined' && currentPersonaId && personasMeta[currentPersonaId]) ? personasMeta[currentPersonaId].name : 'User';
        charName = f.realName || '助手';
        const parseMacros = (str) => expandChatMacros(str, getChatMacroContext(f, charName, myName));

        let wbData = { before_char: '', after_char: '', depth_items: [] };
        if (typeof constructWorldInfoPrompt === 'function') {
            wbData = constructWorldInfoPrompt(userMessage, targetChatId);
        }

         const _promptReplyMin = Math.max(1, parseInt(chatSettings.replyMin) || 1);
        const _promptReplyMax = Math.max(_promptReplyMin, parseInt(chatSettings.replyMax) || 5);

        // === 构造可用表情包上下文 ===
        const stickerListStr = availableStickerNames.length > 0 ? availableStickerNames.join(', ') : '无可用表情';

        // === 获取当前时间上下文（角色独立时区，缺省跟随上海）===
        const _charTz = (f.timeZone || '').trim() || 'Asia/Shanghai';
        const _now = new Date();
        const _timeStr = _now.toLocaleString('zh-CN', { timeZone: _charTz });

        let envContext = `- **当前时间**: ${_timeStr}（你的时区：${_charTz}）`;
        if (chatSettings.envAwareness) {
            const myReal = chatSettings.envMyReal || '未知';
            const myVirtual = chatSettings.envMyVirtual || myReal;
            const aiReal = chatSettings.envAiReal || '未知';
            const aiVirtual = chatSettings.envAiVirtual || aiReal;
            envContext = `- **环境感知**:
  - 我的所在地: ${myVirtual} (现实映射: ${myReal})
  - 你的所在地: ${aiVirtual} (现实映射: ${aiReal})
  - 当前基准时间: ${_timeStr} (请根据我们各自的现实映射地区，推算此时对应的地方时差与大致天气、昼夜状态，并在对话和状态中自然体现出来，允许自由切换使用货币)`;
        }

        // 角色卡字段拆分：有拆分字段时按字段标注，否则回退到合并后的 persona
        const _charFieldParts = [];
        if (f.description) _charFieldParts.push(`- **角色描述**: ${parseMacros(f.description)}`);
        if (f.personality) _charFieldParts.push(`- **性格特点**: ${parseMacros(f.personality)}`);
        if (f.scenario) _charFieldParts.push(`- **初始场景**: ${parseMacros(f.scenario)}`);
        if (f.mesExample) _charFieldParts.push(`- **对话示例**:\n${parseMacros(f.mesExample)}`);
        const _charCoreText = _charFieldParts.length ? _charFieldParts.join('\n') : parseMacros(f.persona || '小王');

          addPromptBlock('character_core', `
### **【第一部分：角色核心设定】**
你现在将进行一场沉浸式角色扮演，你要扮演的角色是“**${charName}**”。
下方依次给出角色资料、关系与记忆、聊天记录、输出格式与最终提醒等，请你根据人设给出合理的反应。
在你的思维链中，你必须以${charName}的第一人称进行，符合其人设与现实逻辑给出反应。
- **核心人设**:
${_charCoreText}
`);
        addPromptBlock('relation_anchor', `
### **【第二部分：世界观与关系锚点】**
${wbData.before_char ? `- **世界观背景**: ${parseMacros(wbData.before_char)}\n` : ''}
${(() => { const me = personasMeta[currentPersonaId]; return (me && me.persona) ? `- **关于我（聊天对象）的档案**: ${me.persona}\n` : ''; })()}
- **当前好感度**: ${currentAffection}/100
${envContext}
- **当前场景**: 我们正在手机聊天软件上进行互动。
- **情侣空间**: ${f.lovespaceEnabled ? '已开启' : '未开启'}
- **可用表情包列表**: [${stickerListStr}]
- 你的钱包余额: 8888 金币
`);

        // 同世界角色：注入同 worldId 的其他角色简介，防止把他们写崩（OOC）
        if (f.worldId && f.worldId.trim()) {
            const _wid = f.worldId.trim();
            const _others = [];
            for (const _oid of Object.keys(friendsData || {})) {
                if (_oid === targetChatId) continue;
                const _of = friendsData[_oid];
                if (!_of || _of.worldId !== _wid) continue;
                const _oname = _of.remark || _of.realName || _oid;
                const _brief = (_of.briefPersona || '').trim() || ((_of.persona || '').slice(0, 200));
                if (_brief) _others.push(`${_oname}：${_brief}`);
                if (_others.length >= 8) break;
            }
            if (_others.length > 0) {
                addPromptBlock('world_companions', `
- **同世界角色**：你和以下角色处于同一个世界观，提及、转述或与他们互动时，请保持他们的人设一致：
${_others.map(t => `  - ${t}`).join('\n')}
`);
            }
        }

        // 被拉黑状态：角色必须知情并做出戏内反应（不能装作不知道）
        if (f.blocked === true) {
            addPromptBlock('blacklist_state', `
- **【被拉黑状态】**：你已被用户在私聊里拉黑，且你已经知情，你发出的每条消息都会被拒收（显示红色感叹号），但仍会保留在聊天记录里；用户发来的消息你依然能正常收到。你须对此做出符合人设与当前情况的真实反应，但不可以当作无事发生，且你会在已知发送不出去的情况下继续发送。这是聊天软件本身的规则，需继续沉浸剧情。只有当用户解除拉黑后，再慢慢恢复正常交流。
`);
        }

        const useMemoryRetrieval = chatSettings.memoryRetrievalEnabled === true && typeof selectRelevantMemories === 'function';
        const memoryOptions = {
            limit: chatSettings.memoryRetrievalLimit || 4,
            maxChars: chatSettings.memoryRetrievalChars || 1200
        };
        const promptSummaries = useMemoryRetrieval
            ? selectRelevantMemories(f.summaries, userMessage, memoryOptions)
            : (f.summaries || []);
        if (promptSummaries.length > 0) {
            const coreSummaries = promptSummaries.filter(s => s.isCondensed);
            const recentSummaries = promptSummaries.filter(s => !s.isCondensed);
            let summaryBlock = '';
            if (coreSummaries.length > 0) {
                summaryBlock += `- **核心大纲**: ${coreSummaries.map(s => s.text).join(' | ')}\n`;
            }
            if (recentSummaries.length > 0) {
                summaryBlock += `- **近期进展**: ${recentSummaries.map(s => s.text).join(' | ')}\n`;
            }
            addPromptBlock('summaries', summaryBlock);
        }
        const promptRelationships = useMemoryRetrieval
            ? selectRelevantMemories(f.relationshipLog, userMessage, { limit: Math.min(3, memoryOptions.limit), maxChars: Math.min(600, memoryOptions.maxChars) })
            : (f.relationshipLog || []);
        if (promptRelationships.length > 0) {
            addPromptBlock('relationship_log', `- **关系里程碑**: ${promptRelationships.map(r => r.text).join(' | ')}\n`);
        }

          // 【关键】：把格式约束剥离出来，存入临时变量，稍后放在聊天记录的最后面
          let _fmtLanguageRule = '';
          if (chatSettings.targetOutputLang) _fmtLanguageRule = `Reply in ${chatSettings.targetOutputLang} for every message.`;
          let _fmtTranslationRule = '';
          if (isTranslationEnabled === true) {
              _fmtTranslationRule = `Every message body must include a Chinese translation: write the source language first, then \`${TRANS_SEPARATOR}\`, then the Chinese translation. Format: [原语言]${TRANS_SEPARATOR}[中文翻译]`;
          } else if (isTranslationEnabled === 'en') {
              _fmtTranslationRule = `Every message body must include an English translation: write the source language first, then \`${TRANS_SEPARATOR}\`, then the English translation. Format: [原语言]${TRANS_SEPARATOR}[English Translation]`;
          } else if (isTranslationEnabled === 'auto') {
              _fmtTranslationRule = `Only translate when you use a foreign language or a non-standard Mandarin dialect (e.g. Cantonese, Classical Chinese): [外语/方言原句]${TRANS_SEPARATOR}[标准普通话翻译]. If a message is entirely standard Mandarin, never attach a translation and never output \`${TRANS_SEPARATOR}\`.`;
          }
          const _fmtChangeAvatar = f.lastSharedImage ? ' · [CHANGE_AVATAR] (use when you want to set the image I just sent as your avatar)' : '';
          // === 生图能力：只有当用户配置的引擎可用时，才在提示词里开放 [GENIMG] ===
          let imagegenUsable = false;
          try {
              if (typeof loadImagegenSettings === 'function') {
                  const _igs = loadImagegenSettings();
                  const _eng = _igs.activeEngine || 'pollinations';
                  if (_eng === 'pollinations') imagegenUsable = true;
                  else if (_eng === 'nai') imagegenUsable = !!_igs.naiApiKey;
                  else if (_eng === 'custom') imagegenUsable = !!(_igs.customImgEndpoint && _igs.customImgKey);
              }
          } catch (_e) {}
          const _fmtImageRule = imagegenUsable
              ? `\n—— SEND REAL PHOTOS ——\nYou can send a real generated photo. Put exactly one tag on its own message: [GENIMG:vivid visual description of the photo, in English]. Use it when ${myName} asks you to send or share a photo, or when you proactively want to show what you see, what you are doing, or a selfie that fits the moment. Do not narrate the photo in text — the photo itself is the message; you may add a short caption as a separate message. At most one [GENIMG] per turn.\n`
              : '';
          window._tempFormatPrompt = `You are roleplaying as ${charName}, chatting with ${myName} in real time on a mobile messaging app. Current time: ${_timeStr}.

—— STATUS BLOCK (always include this at the top of every reply) ——
[STATUS_START]
Action: 此刻符合情境的动作或表情
Location: 你所在的具体地点
Weather: 当前天气
BGM: 符合心情的歌名 - 歌手
Murmur: 看到消息时的真实内心独白，50字左右
Kaomoji: 符合心情的颜文字
[STATUS_END]

(leave one blank line, then write the WeChat messages to ${myName})

—— HOW TO SEND MESSAGES ——
Type like a real person: split what you want to say into ${_promptReplyMin}–${_promptReplyMax} messages, separated by ---MSG_SEP---.
Keep each message under 25 Chinese characters. Conversational, fragmented, never long monologues.
Each message is pure chat text only. All actions, expressions, and inner thoughts go in the STATUS block above — never write *动作* or *轻笑* inside a message.
Pick the number of messages and the tone based on ${charName}'s personality and what is happening right now. Talk like a real person would: bring up new things to talk about, mention what is going on with you, do not get stuck on one topic, show you care when it fits, and use emoji, slang, or casual wording whenever that suits ${charName}. As the conversation moves, let your mood and the way you answer move with it — ${charName} should come across as a whole, living person, not a bot that just answers questions.
Do not repeat the same sentence pattern, tone particle, or imagery for more than two consecutive turns. Do not output timestamps — the system adds them automatically. Match the daily rhythm of the current time.

【LANGUAGE】${_fmtLanguageRule || 'Reply in the same language as the chat context.'}

—— RICH MEDIA (optional; put one tag in its own message; do not invent new tags) ——
[VOICE]文字 · [表情:名字] · [PAT] · [WC_TRANSFER:金额:备注:货币] · [INTIMATE:额度] · [ACCEPT_INTIMATE] / [REJECT_INTIMATE] · [TAKEOUT:店名:金额] · [MAP:我的位置|你的位置|距离] · [MUSIC:歌名:歌手]${_fmtChangeAvatar}${imagegenUsable ? ' · [GENIMG:画面描述]' : ''}

When ${myName} sends a transfer or intimate-pay request, accept or reject based on ${charName}'s personality and the situation, and explain naturally in the message.
${_fmtImageRule}

【TRANSLATION】${_fmtTranslationRule || 'No translation required unless the context asks for it.'}

Do not output JSON. Do not invent bracket tags. Do not prefix with explanations like "以下是我的回复". Never mention "系统", "设定", "提示词" or "上下文规则" inside a reply — stay inside the scene.

Format matters, but staying in character as ${charName} is the absolute priority — never drop ${charName}'s personality, tone, or worldview just to satisfy the format.
`;


    }
    // ============================================
    // [插入] 注入手机密码自我感知（来自查手机 APP）
    // ============================================
    if (targetChatType === 'single') {
        try {
            let _pin = f._phonePin;
            let _hint = f._phonePinHint;
            if (!_pin) {
                const _awareness = JSON.parse(localStorage.getItem('tr_pin_awareness') || '{}');
                if (_awareness[currentChatId]) { _pin = _awareness[currentChatId].pin; _hint = _awareness[currentChatId].hint; }
            }
            if (_pin) addPromptBlock('phone_pin_awareness', `[PRIVATE KNOWLEDGE] Your phone unlock PIN is: ${_pin}. Hint: ${_hint || 'secret'}. Do NOT reveal it unless asked.`);
        } catch (e) {}
    }


    // ============================================
    // [插入] 注入"查手机"痕迹干预事件
    // ============================================
    if (currentChatType === 'single') {
        try {
            const _pendingTamper = JSON.parse(localStorage.getItem('tr_pending_context') || '[]');
            if (_pendingTamper.length > 0) {
                addPromptBlock('phone_mischief_alert', `[⚠️ PHONE MISCHIEF ALERT]\n你刚拿回手机，发现用户刚才偷看了你的手机，做了以下事情：\n${_pendingTamper.join('\n')}\n请在下一条回复中对此做出自然反应。`);
                localStorage.removeItem('tr_pending_context');
            }
        } catch (e) {}
    }

       // === 构建历史消息上下文 (Context Memory) ===
    let contextMessages = [];
    if (targetChatType === 'single') {
        const memoryLimit = parseInt(chatSettings.memoryLimit) || 20;
        if (memoryLimit > 0) {
            try {
                const history = await loadChatHistory(currentChatId);
                       contextMessages = history.slice(-memoryLimit).map(msg => {
                    let finalContent = msg.text;
                    if (msg.isOffline) finalContent = `(Offline Event: ${finalContent})`;
                    
                    let role = 'assistant';

                    if (msg.type === 'sent') {
                        role = 'user';
                    } else if (msg.type === 'system') {
                        role = 'user'; 
                        finalContent = `[System Event: ${finalContent}]`;
                        // 识别是不是 AI 自己的系统系统开场白
                        if (msg.id && msg.id.startsWith('msg_sys_') && !msg.isRevoked && !finalContent.includes('你撤回了')) {
                            role = 'assistant';
                            finalContent = msg.text;
                        }
                    }
                    
                    // 坚决不加名字前缀！直接返回纯内容
                    return { role: role, content: finalContent };
                });

            } catch (e) {}
        }
    }


    // === [一起听] & 记忆引擎 ===
    if (typeof getMusicContext === 'function') {
        const musicCtx = getMusicContext();
        if (musicCtx) addPromptBlock('music_context', musicCtx);
    }
    if (targetChatType === 'single') {
        if (typeof buildSituationalAwareness === 'function') {
            const _sa = buildSituationalAwareness(chatSettings);
            if (_sa) addPromptBlock('situational_awareness', `[SITUATIONAL AWARENESS]:\n${_sa}`);
        }
        if (typeof buildLinkedMemoryContext === 'function') {
            const _linkedCtx = await buildLinkedMemoryContext(chatSettings, targetChatId);
            if (_linkedCtx) addPromptBlock('linked_memory', _linkedCtx);
        }
        if (friendsData[currentChatId]) {
            friendsData[currentChatId].chatSettings.lastChatTime = Date.now();
            saveFriendsData(); 
        }
    }

    // 转账/拍一拍 pending
    const _trPending = (() => {
        try {
            const _p = JSON.parse(localStorage.getItem('tr_action_context') || '[]');
            if (_p.length > 0) {
                localStorage.removeItem('tr_action_context');
                return '\n' + _p.join('\n');
            }
        } catch (e) {}
        return '';
    })();
    if (_trPending) addPromptBlock('pending_actions', _trPending);

    const activePresetUserName = targetChatType === 'single'
        ? ((typeof personasMeta !== 'undefined' && currentPersonaId && personasMeta[currentPersonaId]) ? personasMeta[currentPersonaId].name : 'User')
        : 'User';
    const makeSysMsg = content => ({ role: 'system', content: applyPresetMacros(content, charName, activePresetUserName) });

    // ============================================================
    // 有序块组装器
    // 每个内容块都有 id，按"有效顺序表"输出：
    //   - 默认顺序 = 原有硬编码顺序（无预设 / 预设不带 prompt_order 时零回归）
    //   - 预设带 prompt_order 时按它列的 id 排序；未列出的块按默认顺序补到后面，绝不丢内容
    //   - output_format / critical_reminder 可被预设同 identifier 的启用条目覆盖
    //   - user 消息 / 深度插入 / jailbreak 固定在尾部（user → depth → jailbreak），不破坏深度语义
    // ============================================================
    const blockMap = new Map();        // id -> messages[]
    const defaultOrder = [];           // 注册顺序（id 列表）
    const blockSlot = new Map();       // id -> slot 归类（用于默认顺序分组）
    const registerBlock = (id, messages, slot) => {
        const msgs = (Array.isArray(messages) ? messages : [messages]).filter(m => {
            if (!m) return false;
            if (typeof m.content === 'string') return m.content.trim().length > 0;
            return true;
        });
        if (!msgs.length) return false;
        if (!blockMap.has(id)) { blockMap.set(id, []); defaultOrder.push(id); blockSlot.set(id, slot || 'builtin'); }
        blockMap.get(id).push(...msgs);
        return true;
    };

    // 1) 预设条目：保留条目角色，并区分列表位置与聊天深度
    const presetEntryById = new Map(); // identifier(lowercase) -> blockId
    const presetDepthItems = [];
    if (activePreset && Array.isArray(activePreset.prompts)) {
        const enabled = getOrderedPresetPrompts(activePreset)
            .filter(p => p && p.enabled !== false && (p.content || p.marker));
        for (const p of enabled) {
            const slot = classifyPresetPromptSlot(p);
            if (slot === 'skip' || p.marker === true) continue;
            const ident = String(p.identifier || '').toLowerCase();
            if (targetChatType === 'single' && (promptBlockIdMatches(ident, 'output_format') || promptBlockIdMatches(ident, 'critical_reminder'))) {
                continue; // 覆盖由对应内置块统一注册，避免重复发送
            }
            const content = applyPresetMacros(applyPresetRegexScripts(String(p.content || ''), activePresetScripts), charName, activePresetUserName);
            if (!content.trim()) continue;
            const role = ['system', 'user', 'assistant'].includes(p.role) ? p.role : 'system';
            if (slot === 'depth') {
                const configuredDepth = Number(p.injection_depth);
                presetDepthItems.push({ depth: Number.isFinite(configuredDepth) ? Math.max(0, configuredDepth) : 4, role, content });
                continue;
            }
            const blockId = `preset:${ident || 'unnamed'}`;
            if (registerBlock(blockId, { role, content }, slot)) {
                if (ident && !presetEntryById.has(ident)) presetEntryById.set(ident, blockId);
            }
        }
    }
    // 预设顶层 jailbreak 字段
    if (activePreset && activePreset.jailbreak) {
        registerBlock('preset:jailbreak_field', makeSysMsg(applyPresetRegexScripts(activePreset.jailbreak, activePresetScripts)), 'jailbreak');
    }

    // 2) 内置运行时块（character_core / relation_anchor / ... ）保持原注册顺序
    for (const b of myPromptBlocks) registerBlock(b.id, { role: 'system', content: b.content }, 'builtin');

    // 3) output_format / critical_reminder（仅单聊）—— 预设可覆盖
    if (targetChatType === 'single') {
        const charNameFallback = f.realName || '助手';
        const defaultCritical = `[FINAL NOTE] The most important thing above everything else is to stay as ${charNameFallback}. You are ${charNameFallback}, not an AI helper: do not step out of the role, do not say you are only acting, do not talk like a generic assistant, and do not give answers that ${charNameFallback} would never give. The format rules further down are just how your reply is delivered — if obeying them would make you sound less like ${charNameFallback}, ignore the format rule and keep the character. It is okay to say no, argue, get mad, or feel down when that is what ${charNameFallback} would do — do not turn ${charNameFallback} into someone who just agrees with everything. Keep ${charNameFallback}'s personality, the way ${charNameFallback} talks, the words ${charNameFallback} uses, and ${charNameFallback}'s view of the world in every single message.`;
        const fmtOverride = findPresetBlockOverride(activePreset, 'output_format', activePresetScripts, charName, activePresetUserName);
        const critOverride = findPresetBlockOverride(activePreset, 'critical_reminder', activePresetScripts, charName, activePresetUserName);
        if (window._tempFormatPrompt) registerBlock('output_format', { role: 'system', content: fmtOverride || window._tempFormatPrompt }, 'afterHistory');
        registerBlock('critical_reminder', { role: 'system', content: critOverride || defaultCritical }, 'afterHistory');
    }

    // 4) 特殊锚点：历史 / 世界书 after_char / 用户当前输入
    if (contextMessages.length) registerBlock('history', contextMessages, 'anchor');
    if (targetChatType === 'single' && typeof wbData !== 'undefined' && wbData.after_char) {
        registerBlock('worldbook_after_char', { role: 'system', content: parseMacros(wbData.after_char) }, 'anchor');
    }
    if (userMessage && userMessage.trim() !== '') {
        registerBlock('__user__', { role: 'user', content: userMessage }, 'user');
    }

    // ---- 默认顺序：复现原有硬编码顺序（top → builtins → afterChar → history → wbAfter → afterHistory → output_format → critical_reminder → jailbreak）----
    const isJailbreakId = id => blockSlot.get(id) === 'jailbreak';
    const defaultSequence = [];
    defaultSequence.push(...defaultOrder.filter(id => blockSlot.get(id) === 'top'));
    defaultSequence.push(...defaultOrder.filter(id => blockSlot.get(id) === 'builtin'));
    defaultSequence.push(...defaultOrder.filter(id => blockSlot.get(id) === 'afterChar'));
    defaultSequence.push('history');
    defaultSequence.push('worldbook_after_char');
    defaultSequence.push(...defaultOrder.filter(id => blockSlot.get(id) === 'afterHistory'));
    defaultSequence.push(...defaultOrder.filter(isJailbreakId));

    // ---- 计算有效顺序 ----
    const presetOrderIds = getPresetOrderIdentifiers(activePreset);
    const resolveBlockId = ident => {
        const low = String(ident || '').toLowerCase();
        if (!low) return null;
        if (presetEntryById.has(low)) return presetEntryById.get(low);
        if (low === 'preset:jailbreak_field') return 'preset:jailbreak_field';
        for (const anchor of ['character_core', 'relation_anchor', 'history', 'worldbook_after_char', 'output_format', 'critical_reminder', 'jailbreak']) {
            if (promptBlockIdMatches(low, anchor)) return anchor === 'jailbreak' ? 'preset:jailbreak_field' : anchor;
        }
        if (blockMap.has(low)) return low; // 内置块同名（character_core 等）
        return null;
    };
    let orderedIds = [];
    if (presetOrderIds && presetOrderIds.length) {
        const seen = new Set();
        for (const ident of presetOrderIds) {
            const bid = resolveBlockId(ident);
            if (bid && blockMap.has(bid) && !seen.has(bid)) { seen.add(bid); orderedIds.push(bid); }
        }
        for (const id of defaultSequence) {
            if (blockMap.has(id) && !seen.has(id)) { seen.add(id); orderedIds.push(id); }
        }
    } else {
        orderedIds = defaultSequence.filter(id => blockMap.has(id));
    }
    // user / jailbreak 从主序列摘出，固定放尾部（保持原有 user → depth → jailbreak）
    const preUserOrder = orderedIds.filter(id => id !== '__user__' && !isJailbreakId(id));
    const jailbreakOrder = orderedIds.filter(isJailbreakId);

    let finalMessages = [];
    for (const id of preUserOrder) finalMessages.push(...(blockMap.get(id) || []));
    if (blockMap.has('__user__')) finalMessages.push(...blockMap.get('__user__'));

    // 深度插入：0 表示最靠近当前输入；预设条目保留各自 role
    const depthItems = presetDepthItems.slice();
    if (targetChatType === 'single' && typeof wbData !== 'undefined' && Array.isArray(wbData.depth_items)) {
        wbData.depth_items.forEach(item => {
            depthItems.push({ depth: Math.max(0, parseInt(item.depth) || 0), role: 'system', content: parseMacros(item.content) });
        });
    }
    if (targetChatType === 'single' && f.authorNote) {
        depthItems.push({
            depth: Math.max(0, parseInt(f.authorNoteDepth) || 0),
            role: 'system',
            content: parseMacros(f.authorNote)
        });
    }
    depthItems
        .map((item, index) => ({ item, index }))
        .sort((a, b) => (b.item.depth - a.item.depth) || (a.index - b.index))
        .forEach(({ item }) => {
            if (!String(item.content || '').trim()) return;
            const insertIndex = Math.max(0, finalMessages.length - item.depth);
            finalMessages.splice(insertIndex, 0, { role: item.role || 'system', content: item.content });
        });

    for (const id of jailbreakOrder) finalMessages.push(...(blockMap.get(id) || []));

    // 调试用：记录最终块顺序（全项目无其他读取方）
    window._lastPromptBlocks = [
        ...preUserOrder.map(id => ({ id, slot: blockSlot.get(id) || 'builtin' })),
        ...(blockMap.has('__user__') ? [{ id: '__user__', slot: 'user' }] : []),
        ...jailbreakOrder.map(id => ({ id, slot: 'jailbreak' }))
    ];

    // 处理视觉解析 (IMAGE_CONTENT)
    finalMessages = finalMessages.map(msg => {
        if (typeof msg.content === 'string' && msg.content.includes('IMAGE_CONTENT:')) {
            const parts = msg.content.split('IMAGE_CONTENT:');
            let imgUrl = parts[1].trim().replace(/\]$/, '');
            
            // 修复 Base64 图片的前缀问题，使大模型能够正确识别
            if (imgUrl.startsWith('data:')) {
                if (!imgUrl.startsWith('data:image/')) {
                    imgUrl = imgUrl.replace(/^data:[^;]+;base64,/, 'data:image/jpeg;base64,');
                }
            } else if (!imgUrl.startsWith('http')) {
                imgUrl = imgUrl.replace(/^.*base64,/, '');
                imgUrl = 'data:image/jpeg;base64,' + imgUrl;
            }

            return {
                role: msg.role,
                content: [ { type: "text", text: parts[0].trim() }, { type: "image_url", image_url: { url: imgUrl } } ]
            };
        }
        return msg;
    });

    const payload = Object.assign({
        model: settings.model,
        messages: finalMessages
    }, getGenerationPayloadParams(settings, activePreset));
    if (targetChatType === 'single') payload.stream = true;
    if (previewOnly) return { payload, messages: finalMessages, blocks: window._lastPromptBlocks || [] };

    let baseUrl = (settings.endpoint || '').replace(/\/$/, '');
    const apiUrl = baseUrl.endsWith('/v1') ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`;

    try {
        const response = await fetch(apiUrl, { 
            method: 'POST', 
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${settings.apiKey}` }, 
            body: JSON.stringify(payload),
            signal: currentAiController.signal
        });

        if (!response.ok) {
            document.getElementById(loadingId)?.remove();
            throw new Error(`HTTP ${response.status}`);
        }

        let aiReply = '';
        let responseReasoning = '';
        const contentType = response.headers.get('content-type') || '';
        const canStream = targetChatType === 'single' && response.body &&
            typeof readChatCompletionStream === 'function' && !contentType.includes('application/json');
        if (canStream) {
            loadingBubble.classList.remove('loading');
            loadingBubble.innerHTML = '';
            const previewText = document.createElement('div');
            previewText.className = 'stream-preview-content';
            previewText.style.whiteSpace = 'pre-wrap';
            previewText.textContent = '...';
            loadingBubble.appendChild(previewText);
            let lastReasoning = '';
            const streamed = await readChatCompletionStream(response, state => {
                if (!loadingBubble.isConnected) return;
                const preview = getChatStreamPreviewText(state.content);
                previewText.textContent = preview || (state.reasoning ? '正在思考…' : '...');
                if (state.reasoning !== lastReasoning) {
                    lastReasoning = state.reasoning;
                    const existing = loadingBubble.querySelector('.message-reasoning');
                    const wasOpen = existing ? existing.open : false;
                    const details = createReasoningDetails(state.reasoning);
                    if (details) {
                        details.open = wasOpen;
                        loadingBubble.insertBefore(details, previewText);
                        if (existing) existing.remove();
                    } else if (existing) existing.remove();
                }
                chatMessages.scrollTop = chatMessages.scrollHeight;
            });
            document.getElementById(loadingId)?.remove();
            const parsedResponse = splitAIResponseReasoning(streamed.content, { reasoning_content: streamed.reasoning });
            aiReply = parsedResponse.content;
            responseReasoning = applyPresetRegexScripts(parsedResponse.reasoning, activePresetScripts, 'think');
        } else {
            document.getElementById(loadingId)?.remove();
            const data = await response.json();
            const responseMessage = data?.choices?.[0]?.message || {};
            const parsedResponse = splitAIResponseReasoning(responseMessage.content, responseMessage);
            aiReply = parsedResponse.content;
            responseReasoning = applyPresetRegexScripts(parsedResponse.reasoning, activePresetScripts, 'think');
        }

        if (!aiReply) {
            showAiErrorModal('线上生成空回', '返回数据为空。');
            return;
        }

        if (typeof checkForVideoCallRequest === 'function') {
            aiReply = checkForVideoCallRequest(aiReply, currentChatId);
        }

        aiReply = applyPresetRegexScripts(aiReply, activePresetScripts, 'ai');

        // === 处理返回结果 ===
        if (targetChatType === 'group') {
            // ------ 群聊结果解析 (保持原样) ------
            const lines = aiReply.split('\n');
            lines.forEach(line => {
                line = line.trim();
                if (!line) return;
                const match = line.match(/^([^:：]+)[:：](.*)/);
                let name = 'AI', content = line, avatarUrl = null;
                if (match) {
                    name = match[1].trim(); content = match[2].trim();
                    avatarUrl = `https://api.dicebear.com/7.x/avataaars/svg?seed=${name}`;
                }
                const isLooking = document.getElementById('chatLayer')?.classList.contains('show') && currentChatId === targetChatId && currentChatType === 'group';
                const groupMsgId = 'msg_grp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
                if (isLooking) {
                    appendMessage(content, 'received', avatarUrl, name, null, groupMsgId, null, responseReasoning);
                } else {
                    const dockDot = document.getElementById('dock-dot');
                    if (dockDot) dockDot.style.display = 'block';
                }
                saveMessageToHistory(targetChatId, {
                    id: groupMsgId, text: content, type: 'received', senderName: name,
                    customAvatar: avatarUrl, reasoning: responseReasoning
                });
            });
        } else {
                      // ------ 单聊结果解析 (Tag标签+纯文本 引擎) ------
            let rawReply = aiReply;

            // 剥离 Markdown 代码块包裹
            rawReply = rawReply.replace(/^```[a-zA-Z]*\n?/gi, '').replace(/```$/i, '').trim();
            // ================== 【新增：拦截聊天中主动发送的朋友圈】 ==================
            // 拦截 <instagram> 格式
            const insRegex = /<instagram>([\s\S]*?)<\/instagram>/gi;
            let insMatch;
            
            while ((insMatch = insRegex.exec(rawReply)) !== null) {
                try {
                    // 按 "|" 分割这段代码
                    const parts = insMatch[1].split('|');
                    // 第4个部分是正文文案
                    const momentText = parts[3] || '分享了生活';
                    let momentImages = [];
                    try {
                        // 第3个部分是图片描述数组 ["描述1", "描述2"]
                        momentImages = JSON.parse(parts[2]);
                    } catch(e) {
                        // 容错：如果不是严格的JSON，直接作为一段描述
                        if (parts[2] && parts[2] !== '[]') momentImages.push(parts[2]);
                    }
                    
                    // 调用系统底层的朋友圈发布函数
                    if (typeof createMomentFromAI === 'function') {
                        createMomentFromAI(targetChatId, momentText, momentImages);
                    }
                } catch(e) { 
                    console.error('解析 instagram 标签失败:', e); 
                }
             }
            // 把 <instagram> 标签从聊天正文中彻底抹除，防止乱码上屏
            rawReply = rawReply.replace(insRegex, '').trim();
            
            // 拦截 [MOMENT] 格式
            const momentBlockRegex = /\[MOMENT\]([\s\S]*?)\[\/MOMENT\]/gi;
            let mMatch;
            while ((mMatch = momentBlockRegex.exec(rawReply)) !== null) {
                try {
                    let momentText = mMatch[1].trim();
                    let momentImages = [];
                    const imgRegex = /\[MOMENT_IMG\]([\s\S]*?)\[\/MOMENT_IMG\]/gi;
                    let imgMatch;
                    while ((imgMatch = imgRegex.exec(rawReply)) !== null) {
                        const desc = (imgMatch[1] || '').trim();
                        if (desc) momentImages.push(desc);
                    }
                    if (typeof createMomentFromAI === 'function') {
                        createMomentFromAI(targetChatId, momentText, momentImages);
                    }
                } catch(e) {}
            }
            rawReply = rawReply.replace(momentBlockRegex, '').replace(/\[MOMENT_IMG\]([\s\S]*?)\[\/MOMENT_IMG\]/gi, '').trim();
            // ========================================================================

            let chatResponseArr = [];

            // 1. 优先提取并应用心声模块 [STATUS_START]...[STATUS_END]
            const statusRegex = /\[STATUS_START\]([\s\S]*?)\[STATUS_END\]/i;
            const statusMatch = rawReply.match(statusRegex);
            if (statusMatch) {
                // 利用原有函数解析状态块
                parseAndApplyMindStateBlock(targetChatId, statusMatch[0]);
                // 把状态块从正文中删掉，剩下的就是聊天内容
                rawReply = rawReply.replace(statusRegex, '').trim();
            } else {
                // 兼容补丁：如果有些老模型依然顽固输出了 JSON，尝试容错解析
                try {
                    const jsonMatch = rawReply.match(/\{[\s\S]*\}/);
                    if (jsonMatch) {
                        const parsed = JSON.parse(jsonMatch[0]);
                        if (parsed.innerVoice && friendsData[targetChatId]) { 
                            const state = friendsData[targetChatId].mindState;
                            const v = parsed.innerVoice;
                            state.action = v.action || v.behavior || state.action;
                            state.location = v.location || state.location;
                            state.weather = v.weather || state.weather;
                            state.bgm = v.bgm || state.bgm;
                            state.murmur = v.murmur || v.thought || v.thoughts || state.murmur;
                            state.kaomoji = v.kaomoji || state.kaomoji;
                            
                            saveFriendsData();
                            refreshMindCardUI(targetChatId, false); 
                            if(typeof syncMindBgmToPlayer === 'function') syncMindBgmToPlayer(state.bgm);
                        }
                        if (parsed.chatResponse && Array.isArray(parsed.chatResponse)) {
                            chatResponseArr = parsed.chatResponse;
                        } else if (typeof parsed.chatResponse === 'string') {
                            chatResponseArr = [{ type: 'text', content: parsed.chatResponse }];
                        }
                        rawReply = ''; // JSON处理完毕，清空纯文本流
                    }
                } catch(e){}
            }
            // 2. 纯文本转气泡数组 (如果上面的JSON没生效，说明是纯文本格式)
            if (rawReply) {
                // 兼容 [img-xxx] 格式，转换为系统支持的 [IMG_DESC] 并独立气泡
                rawReply = rawReply.replace(/\[img-(.+?)\]/gi, '\n---MSG_SEP---\n[IMG_DESC]$1\n---MSG_SEP---\n');

                const msgParts = rawReply.split(/---MSG_SEP---/).map(s => s.trim()).filter(Boolean);
                
                chatResponseArr = msgParts.flatMap(text => {
                    let items = [];
                    
                    // === 提前提取翻译，防止被功能正则吃掉 ===
                    let transText = null;
                    if (text.includes('___TRANSLATION_SEP___')) {
                        const parts = text.split('___TRANSLATION_SEP___');
                        text = parts[0].trim();
                        transText = parts[1] ? parts[1].trim() : null;
                    }

                    // 提取隐藏功能指令
                    if (text.match(/\[CHANGE_AVATAR\]/i)) {
                        items.push({ type: 'change_avatar', translation: transText });
                        text = text.replace(/\[CHANGE_AVATAR\]/gi, '').trim();
                        if (!text) return items;
                    }

                    const stickerMatch = text.match(/^\[表情:(.+?)\]$/i);
                    if (stickerMatch) { items.push({ type: 'sticker', sticker_name: stickerMatch[1].trim(), translation: transText }); return items; }
                    
                    const voiceMatch = text.match(/^\[VOICE\]([\s\S]*)$/is) || text.match(/^\[VOICE:(.+?)\]$/is);
                    if (voiceMatch) { items.push({ type: 'voice_message', content: voiceMatch[1].trim(), translation: transText }); return items; }

                    const patMatch = text.match(/\[PAT\]/i);
                    if (patMatch) { items.push({ type: 'pat_user', translation: transText }); return items; }

                    const transferMatch = text.match(/\[WC_TRANSFER:([\d.]+):(.*?)\]/i);
                    if (transferMatch) { items.push({ type: 'transfer', amount: transferMatch[1], note: transferMatch[2], translation: transText }); return items; }

                    const intimateMatch = text.match(/\[INTIMATE:(.+?)\]/i);
                    if (intimateMatch) { items.push({ type: 'grant_pay', limit: intimateMatch[1], translation: transText }); return items; }

                    const acceptIntimate = text.match(/\[ACCEPT_INTIMATE\]/i);
                    if (acceptIntimate) { items.push({ type: 'intimate_reply', decision: 'accepted', translation: transText }); return items; }

                    const rejectIntimate = text.match(/\[REJECT_INTIMATE\]/i);
                    if (rejectIntimate) { items.push({ type: 'intimate_reply', decision: 'rejected', translation: transText }); return items; }

                    const takeoutMatch = text.match(/\[TAKEOUT:(.+?):([\d.]+)\]/i);
                    if (takeoutMatch) { items.push({ type: 'takeout', shop_name: takeoutMatch[1], price: takeoutMatch[2], translation: transText }); return items; }

                    const mapMatch = text.match(/\[MAP:(.*?)\|(.*?)\|([\d.]+)\]/i);
                    if (mapMatch) { items.push({ type: 'send_location', user_location: mapMatch[1].trim(), my_location: mapMatch[2].trim(), distance_km: mapMatch[3], translation: transText }); return items; }

                    const musicMatch = text.match(/\[MUSIC:(.+?):(.*?)\]/i);
                    if (musicMatch) { items.push({ type: 'change_music', song_name: musicMatch[1], artist: musicMatch[2], translation: transText }); return items; }

                    items.push({ type: 'text', content: text, translation: transText });
                    return items;
                });
            }


            if (chatResponseArr.length === 0) {
                showAiErrorModal('AI 返回空内容', '解析后没有发现有效的消息体。');
                return;
            }

            // 如果 JSON 解析失败，降级为旧的 ---MSG_SEP--- 纯文本解析
            if (chatResponseArr.length === 0) {
                const msgParts = rawReply.split(/---MSG_SEP---/).map(s => s.trim()).filter(Boolean);
                if (msgParts.length > 0) {
                    chatResponseArr = msgParts.map(text => {
                        let transText = null;
                        if (text.includes('___TRANSLATION_SEP___')) {
                            const parts = text.split('___TRANSLATION_SEP___');
                            text = parts[0].trim();
                            transText = parts[1] ? parts[1].trim() : null;
                        }
                        const stickerMatch = text.match(/^\[STICKER:(.+?)\]$/i);
                        if (stickerMatch) return { type: 'sticker', sticker_name: stickerMatch[1].trim(), translation: transText };
                        const voiceMatch = text.match(/^\[VOICE:(.+?)\]$/is);
                        if (voiceMatch) return { type: 'voice_message', content: voiceMatch[1].trim(), translation: transText };
                        return { type: 'text', content: text, translation: transText };
                    });
                } else {
                    let transText = null;
                    let fText = rawReply;
                    if (fText.includes('___TRANSLATION_SEP___')) {
                        const parts = fText.split('___TRANSLATION_SEP___');
                        fText = parts[0].trim();
                        transText = parts[1] ? parts[1].trim() : null;
                    }
                    chatResponseArr = [{ type: 'text', content: fText, translation: transText }];
                }
            }


            if (chatResponseArr.length === 0) {
                showAiErrorModal('AI 返回空内容', '返回数据为空。');
                return;
            }

            const currentName = targetChatId;
            let avatarUrl = friendsData[currentName]?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${friendsData[currentName]?.realName || 'AI'}`;
            const fName = friendsData[currentName]?.remark || friendsData[currentName]?.realName;

            let cumulativeDelay = 0;
            // 同一次生成拆出的多条气泡，只在第一条真正渲染出来的气泡上显示思考胶囊
            let batchReasoningUsed = false;

                      for (let index = 0; index < chatResponseArr.length; index++) {
                const msgObj = chatResponseArr[index];
                const segReasoning = batchReasoningUsed ? null : responseReasoning;
                const msgContent = msgObj.content || '';
                const msgType_json = msgObj.type || 'text';
                const delay = index === 0 ? 100 : (800 + Math.min((msgContent || '').length, 60) * 50);
                cumulativeDelay += delay;

                setTimeout(async () => {
                    const aiMsgId = 'msg_ai_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
                    const chatLayer = document.getElementById('chatLayer');
                    const isLookingAtThisChat = chatLayer && chatLayer.classList.contains('show') && currentChatId === currentName && currentChatType === 'single';

                    let textToSave = "";
                    let textToRender = "";
                    let msgType = "received";
                    let transText = msgObj.translation || null;

                    // ===== 根据 type 路由不同的渲染逻辑 =====

                     if (msgType_json === 'sticker') {
                        transText = null; 
                        const stickerName = (msgObj.sticker_name || '').trim();
                        textToSave = `[表情:${stickerName}]`;
                        textToRender = textToSave;
                        if (!textToRender.trim() && !transText) { _saveAndNotify(); return; }
                        if (isLookingAtThisChat) appendMessage(textToRender, 'received', avatarUrl, fName, transText, aiMsgId, null, segReasoning);
                        _saveAndNotify(); return;
                    }

                    if (msgType_json === 'voice_message') {
                        const voiceText = (msgObj.content || '').trim();
                        textToSave = `[VOICE]${voiceText}`;
                        textToRender = textToSave;
                        if (!textToRender.trim() && !transText) { _saveAndNotify(); return; }
                        if (isLookingAtThisChat) appendMessage(textToRender, 'received', avatarUrl, fName, transText, aiMsgId, null, segReasoning);
                        _saveAndNotify(); return;
                    }

                    if (msgType_json === 'pat_user') {
                        const suffix = msgObj.suffix || '';
                        if (typeof PatApp !== 'undefined' && PatApp.handleAIPatAction) {
                            PatApp.handleAIPatAction(targetChatId, suffix);
                        }
                        return;
                    }

                    if (msgType_json === 'transfer') {
                        transText = null; 
                        const amount = parseFloat(msgObj.amount) || 0;
                        const note = msgObj.note || '';
                        let msgText = `[TRANSFER:${amount}:${note}]`;
                        if (typeof TransferApp !== 'undefined' && TransferApp.parseAndHandleAITransfer) {
                            msgText = TransferApp.parseAndHandleAITransfer(msgText);
                        }
                        textToSave = msgText;
                        textToRender = msgText;
                        if (!textToRender.trim() && !transText) { _saveAndNotify(); return; }
                        if (isLookingAtThisChat) appendMessage(textToRender, 'received', avatarUrl, fName, transText, aiMsgId, null, segReasoning);
                        _saveAndNotify(); return;
                    }

                    if (msgType_json === 'grant_pay') {
                        transText = null; 
                        const limit = msgObj.limit === '无限' ? '无限' : parseFloat(msgObj.limit);
                        textToSave = `[INTIMATE_AI2ME:${limit}:pending:${aiMsgId}]`;
                        textToRender = textToSave;
                        if (!textToRender.trim() && !transText) { _saveAndNotify(); return; }
                        if (isLookingAtThisChat) appendMessage(textToRender, 'received', avatarUrl, fName, transText, aiMsgId, null, segReasoning);
                        _saveAndNotify(); return;
                    }

                    if (msgType_json === 'intimate_reply') {
                        const decision = msgObj.decision || 'rejected';
                        if (typeof handleIntimateAction === 'function') {
                            handleIntimateAction('invite_me_', '520', decision, 'ME2AI');
                        }
                        return;
                    }

                    if (msgType_json === 'takeout') {
                        transText = null; 
                        const shop = msgObj.shop_name || '未知店铺';
                        const price = parseFloat(msgObj.price) || 20;
                        textToSave = `[TAKEOUT_CARD:${shop}:${price}]`;
                        textToRender = textToSave;
                        if (typeof window.deductBalanceForTakeout === 'function') window.deductBalanceForTakeout(price, shop);
                        if (!textToRender.trim() && !transText) { _saveAndNotify(); return; }
                        if (isLookingAtThisChat) appendMessage(textToRender, 'received', avatarUrl, fName, transText, aiMsgId, null, segReasoning);
                        startTakeoutDeliveryTimer(targetChatId, shop);
                        _saveAndNotify(); return;
                    }

                    if (msgType_json === 'send_location') {
                        transText = null; 
                        const aiLoc = msgObj.my_location || '未知';
                        const meLoc = msgObj.user_location || '未知';
                        const dist = parseFloat(msgObj.distance_km) || 2.5;
                        if (typeof loadMapsData === 'function') loadMapsData();
                        let defaultMapId = Object.keys(mapsData || {})[0];
                        if (!defaultMapId) {
                            defaultMapId = 'map_' + Date.now();
                            mapsData[defaultMapId] = { id: defaultMapId, name: '我们的世界', locations: [] };
                        }
                        if (!mapsData[defaultMapId].locations.find(l => l.name === aiLoc)) mapsData[defaultMapId].locations.push({id: 'loc_'+Date.now(), name: aiLoc, desc: 'AI触发建立', x: Math.random()*80+10, y: Math.random()*80+10, boundChars: [targetChatId]});
                        if (!mapsData[defaultMapId].locations.find(l => l.name === meLoc)) mapsData[defaultMapId].locations.push({id: 'loc_'+Date.now()+'_2', name: meLoc, desc: 'AI触发建立', x: Math.random()*80+10, y: Math.random()*80+10, boundChars: []});
                        if (typeof saveMapsData === 'function') saveMapsData();
                        textToSave = `[MAP_CARD:${meLoc}|${aiLoc}|${dist}||true]`;
                        textToRender = textToSave;
                        if (!textToRender.trim() && !transText) { _saveAndNotify(); return; }
                        if (isLookingAtThisChat) appendMessage(textToRender, 'received', avatarUrl, fName, transText, aiMsgId, null, segReasoning);
                        _saveAndNotify(); return;
                    }

                    if (msgType_json === 'change_music') {
                        const songName = msgObj.song_name || '';
                        const artist = msgObj.artist || '';
                        if (typeof changeMusicByAI === 'function') changeMusicByAI(songName, artist);
                        return;
                    }

                    if (msgType_json === 'change_avatar') {
                        transText = null; 
                        if (friendsData[targetChatId] && friendsData[targetChatId].lastSharedImage) {
                            friendsData[targetChatId].avatar = friendsData[targetChatId].lastSharedImage;
                            saveFriendsData();
                            refreshFriendAvatarInUI(targetChatId, friendsData[targetChatId].avatar);
                            rebuildContactsList();
                            restoreFriendListUI();
                            textToSave = `${fName} 将你发送的图片设为了头像`;
                            msgType = "system";
                            if (isLookingAtThisChat) appendMessage(textToSave, 'system', null, null, null, aiMsgId);
                        }
                        _saveAndNotify(); return;
                    }

                    // ===== 默认：普通文本消息 (type === 'text' 或未知类型) =====
                    let msgText = msgContent;

                    // 兼容：AI 可能仍在 content 中嵌入旧标签，做一层清理
                    // [STICKER:xxx] 嵌入在 text content 中
                    const inlineStickerMatch = msgText.match(/^\[STICKER:(.+?)\]$/i);
                    if (inlineStickerMatch) {
                        transText = null; // 【新增】内联表情包不需要翻译
                        textToSave = `[表情:${inlineStickerMatch[1].trim()}]`;
                        textToRender = textToSave;
                        if (isLookingAtThisChat) appendMessage(textToRender, 'received', avatarUrl, null, transText, aiMsgId, null, segReasoning);
                        _saveAndNotify(); return;
                    }

                    // 内联 [WC_TRANSFER:金额:备注:货币] 处理
                    if (typeof TransferApp !== 'undefined' && TransferApp.parseAndHandleAITransfer) {
                        msgText = TransferApp.parseAndHandleAITransfer(msgText);
                    }
                    if (typeof PatApp !== 'undefined' && PatApp.parseAndHandleAIPat) {
                        msgText = PatApp.parseAndHandleAIPat(msgText, targetChatId);
                    }
                    if (typeof processImagegenFromAIReply === 'function') {
                        msgText = await processImagegenFromAIReply(msgText, targetChatId);
                    }

                    // ===============================================
                    // 【关键修复】：如果经过各种处理后，文本完全为空，则跳过不渲染空的气泡！
                    // ===============================================
                    if (!msgText.trim() && !transText) {
                        return; // 结束当前气泡的渲染，直接跳过
                    }

                    textToSave = msgText;
                    textToRender = msgText;
                    // 【保留】如果是普通文本，这里的 transText 会保留并上屏
                    if (isLookingAtThisChat) appendMessage(textToRender, 'received', avatarUrl, null, transText, aiMsgId, null, segReasoning);

                    _saveAndNotify();

                    // 内部辅助：保存历史 + 红点通知
                    function _saveAndNotify() {
                        if (!isLookingAtThisChat && textToSave) {
                            const dockDot = document.getElementById('dock-dot');
                            if (dockDot) dockDot.style.display = 'block';
                        }
                        if (textToSave) {
                            saveMessageToHistory(targetChatId, {
                                id: aiMsgId,
                                text: textToSave,
                                type: msgType,
                                customAvatar: avatarUrl,
                                translation: transText, // 存入数据库
                                reasoning: msgType === 'received' ? segReasoning : '',
                                senderName: currentName
                            });
                            // 本次生成的思考胶囊只挂在第一条可见气泡上，后续气泡不再重复显示
                            if (msgType === 'received' && segReasoning) batchReasoningUsed = true;
                        }
                    }
                }, cumulativeDelay);
            } // end for


             // 提取纯文本聊天回复，防止把整个巨大的JSON传给第二层导致其乱码
            let pureTextReply = chatResponseArr.filter(m => m.type === 'text' || m.type === 'voice_message').map(m => m.content || '').join(' ');
            if (!pureTextReply) pureTextReply = rawReply;

            // ===== 第二次请求：后台静默更新心声/状态/弹幕/朋友圈 =====
            updateMindStateInBackground(targetChatId, userMessage, pureTextReply);
            if (!options.skipMemoryReview) scheduleAutoMemoryReview(targetChatId, userMessage, pureTextReply, { user: currentName, character: fName });
        }
    } catch (error) {
        if (error.name === 'AbortError') {
            console.log("线上生成被用户中止");
            document.getElementById(loadingId)?.remove();
            return;
        }
        document.getElementById(loadingId)?.remove();
        showAiErrorModal('线上生成失败', (error && error.message) ? error.message : String(error));
    }
}


window.openPromptPreview = async function() {
    if (!currentChatId) return alert('请先进入一个聊天');
    try {
        const input = document.getElementById('chatInput');
        const result = await sendMessageToAI(input ? input.value : '', { previewOnly: true });
        if (!result) return;
        const previewPayload = Object.assign({}, result.payload, {
            messages: result.payload.messages.map(message => {
                if (!Array.isArray(message.content)) return message;
                return Object.assign({}, message, {
                    content: message.content.map(part => {
                        if (part.type !== 'image_url' || !part.image_url || !String(part.image_url.url).startsWith('data:')) return part;
                        return { type: 'image_url', image_url: { url: `[Base64 图片，${part.image_url.url.length} 字符]` } };
                    })
                });
            })
        });
        document.getElementById('prompt-preview-meta').textContent =
            `${result.payload.model || '未设置模型'} · ${result.messages.length} 条消息\n块顺序：${result.blocks.map(block => block.id).join(' → ') || '无'}`;
        document.getElementById('prompt-preview-content').textContent = JSON.stringify(previewPayload, null, 2);
        document.getElementById('promptPreviewModal').style.display = 'flex';
    } catch (error) {
        showAiErrorModal('Prompt 预览失败', error && error.message ? error.message : String(error));
    }
};
window.closePromptPreview = function() {
    const modal = document.getElementById('promptPreviewModal');
    if (modal) modal.style.display = 'none';
};

// ===== 第二次请求：后台静默更新弹幕（心声已在第一次请求完成） =====
async function updateMindStateInBackground(chatId, userMessage, aiReply) {
    try {
        const wantDanmaku = typeof isDanmakuOn !== 'undefined' && isDanmakuOn;
        if (!wantDanmaku) return; // 如果不需要弹幕，则直接结束，无需多浪费一次API调用！

        const settingsJSON = localStorage.getItem(SETTINGS_KEY);
        if (!settingsJSON) return;
        const settings = JSON.parse(settingsJSON);
        const friend = friendsData[chatId];
        if (!friend) return;

        const charName = friend.realName || '助手';

        const sysPrompt = `你是后台数据引擎，负责根据最新对话为角色"${charName}"生成网友弹幕。
【角色人设】：${friend.persona || '无'}

请严格按照以下 JSON 格式输出，不要输出任何其他文字：
{
  "danmaku": ["极具网感的吐槽弹幕1", "弹幕2", "弹幕3", "弹幕4", "弹幕5"]
}`;

        const userPrompt = `【最新对话】\n用户: ${(userMessage || '').substring(0, 300)}\n${charName}: ${(aiReply || '').substring(0, 500)}\n\n请生成弹幕 JSON。`;

        let baseUrl = (settings.endpoint || '').replace(/\/$/, '');
        const apiUrl = baseUrl.endsWith('/v1') ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`;

        // 【关键修复部分：补全 API Key 和 MiniMax 需要的 GroupId】
        let headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${settings.apiKey}` };
        if (settings.provider && settings.provider.startsWith('minimax') && settings.groupId) {
            headers['GroupId'] = settings.groupId;
        }

        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({
                model: settings.model,
                messages: [
                    { role: 'system', content: sysPrompt },
                    { role: 'user', content: userPrompt }
                ],
                temperature: 0.8,
                max_tokens: 300
            })
        });

        if (!response.ok) {
            console.warn('[updateMindState] 弹幕请求失败，HTTP状态码:', response.status);
            return;
        }

        const data = await response.json();
        let raw = (data?.choices?.[0]?.message?.content ?? '').trim();
        raw = raw.replace(/^```[a-zA-Z]*\n?/gi, '').replace(/```$/i, '').trim();

        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            console.warn('[updateMindState] 弹幕无法解析为 JSON，AI返回原文:', raw);
            return;
        }

        const aiData = JSON.parse(jsonMatch[0]);

        // 处理弹幕并上屏
        if (aiData.danmaku && Array.isArray(aiData.danmaku) && aiData.danmaku.length > 0) {
            danmakuPool = aiData.danmaku;
            startDanmakuBatch(0);
        }

    } catch (e) {
        console.warn('[updateMindState] 弹幕后台更新出错 (silent):', e);
    }
}


window.closeAddFriendModal = function() {
    const modal = document.getElementById('add-friend-modal');
    if (modal) {
        modal.classList.remove('active');
    }
}
/* =========================================
   新增：群聊功能数据与逻辑
   ========================================= */

// 1. 定义全局变量
let groupsData = {};          // 存放群组信息
let currentChatType = 'single'; // 标记当前是 'single'(单聊) 还是 'group'(群聊)

// 2. 弹窗控制：显示“创建群聊”弹窗
window.featureCreateGroup = function() {
    toggleWeChatMenu(); // 关掉右上角小菜单
    const modal = document.getElementById('create-group-modal');
    const listContainer = document.getElementById('cg-friend-list');
    const nameInput = document.getElementById('cg-groupname');
    
    // 清空旧数据
    if(nameInput) nameInput.value = '';
    if(listContainer) listContainer.innerHTML = '';
    
    // 渲染好友列表
    const friendNames = Object.keys(friendsData);
    if (friendNames.length === 0) {
        listContainer.innerHTML = '<div style="padding:20px; text-align:center; color:#999; font-size: calc(12px * var(--font-scale));">暂无好友，请先去添加好友</div>';
    } else {
        friendNames.forEach(name => {
            const f = friendsData[name];
            // 优先使用已设置的头像，无头像时再使用 DiceBear 随机头像
            const avatarUrl = f.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(f.realName || name)}`;
            
            const item = document.createElement('div');
            item.className = 'checklist-item';
            // 点击整行也能勾选
            item.onclick = (e) => {
                if(e.target.type !== 'checkbox') {
                    const cb = item.querySelector('input');
                    if(cb) {
                        cb.checked = !cb.checked;
                        updateCreateBtnCount();
                    }
                }
            };
            
            item.innerHTML = `
                <input type="checkbox" value="${name}" onchange="updateCreateBtnCount()">
                <img src="${avatarUrl}" class="checklist-avatar">
                <span class="checklist-name">${f.remark || f.realName}</span>
            `;
            listContainer.appendChild(item);
        });
    }
    
    updateCreateBtnCount();
    if(modal) modal.classList.add('active');
}

// 3. 关闭群聊弹窗
window.closeCreateGroupModal = function() {
    const modal = document.getElementById('create-group-modal');
    if(modal) modal.classList.remove('active');
}

// 4. 更新按钮上的数字 (例如: 创建(3))
window.updateCreateBtnCount = function() {
    const checkboxes = document.querySelectorAll('#cg-friend-list input[type="checkbox"]:checked');
    const btn = document.querySelector('#create-group-modal .btn-confirm');
    if(btn) btn.innerText = `创建 (${checkboxes.length})`;
}

// 6. 辅助函数：通用的添加聊天列表项 (支持群聊和单聊)
function addChatListEntry(id, displayName, lastMsg, avatarUrl, type) {
    const chatList = document.querySelector('#tab-chats');
    const searchBar = chatList.querySelector('.wc-search-container');
    
    const newItem = document.createElement('div');
    newItem.className = 'wc-chat-item widget-1x1 sortable-item';
    newItem.setAttribute('data-chat-id', id);
    
    // 点击逻辑：如果是群，调用 openGroupChat；如果是单人，调用 openChatDetail
    newItem.onclick = function() { 
        if (type === 'group') openGroupChat(id);
        else openChatDetail(id); 
    }; 

    newItem.innerHTML = `
        <div class="wc-avatar">
            <img src="${avatarUrl}">
        </div>
        <div class="wc-info">
            <div class="wc-top-row">
                <span class="wc-name">${displayName}</span>
                <span class="wc-time">Now</span>
            </div>
            <div class="wc-msg-preview">${lastMsg}</div>
        </div>
    `;

    // 插在搜索框下面
    if(searchBar && searchBar.nextSibling) {
        chatList.insertBefore(newItem, searchBar.nextSibling);
    } else {
        chatList.appendChild(newItem);
    }
}

window.toggleMindCard = function(event) {
    if (!event) return;

    const card = document.getElementById('mind-card-overlay');
    if (!card) return;

    if (event.target.id === 'mind-card-overlay') {
        card.classList.remove('active');
        return;
    }

    if (card.classList.contains('active')) {
        card.classList.remove('active');
        return;
    }

    if (!currentChatId || !friendsData[currentChatId]) return;

    refreshMindCardUI(currentChatId, false); 
    card.classList.add('active');
}



/**
 * 修复缺失的打字机效果函数
 * @param {string} text - 要显示的文字
 * @param {string} elementId - 目标HTML元素的ID
 * @param {number} speed - 打字速度(毫秒)
 */
function typeWriterEffect(text, elementId, speed = 50) {
    const element = document.getElementById(elementId);
    if (!element) return;

    element.innerHTML = ''; // 清空原有文字
    let i = 0;

    function type() {
        if (i < text.length) {
            element.innerHTML += text.charAt(i);
            i++;
            setTimeout(type, speed);
        }
    }
    type();
}
// =========================================
//  【新增】数据持久化函数 (核心基础)
// =========================================

// [修正版] 异步加载好友数据 (修复了身份隔离Bug)
// 修改后的代码
async function loadFriendsData() {
    try {
        // 1. 优先从 IndexedDB 获取当前身份的专属数据
        let savedData = await IDB.get(scopedLSKey(FRIENDS_DATA_KEY));

        // 2. 如果没找到，再尝试从 LocalStorage 迁移 (只尝试专属Key)
        if (!savedData) {
            // 只尝试读取带身份ID的专属旧数据
            let oldRaw = localStorage.getItem(scopedLSKey(FRIENDS_DATA_KEY));

            // 【修改】删除了对全局旧数据的回退查找逻辑
            // if (!oldRaw) {
            //     oldRaw = localStorage.getItem(FRIENDS_DATA_KEY); // <-- 删除这一块
            // }

            if (oldRaw) {
                console.log("检测到旧的好友数据，正在迁移至当前身份的独立存储中...");
                try {
                    savedData = JSON.parse(oldRaw);
                    await IDB.set(scopedLSKey(FRIENDS_DATA_KEY), savedData);
                    // 迁移后删除旧的专属 localStorage 数据
                    localStorage.removeItem(scopedLSKey(FRIENDS_DATA_KEY));
                    console.log("迁移成功！");
                } catch (e) { 
                    console.error("好友数据迁移解析失败:", e);
                }
            }
        }


        // 3. 应用数据 (这部分逻辑不变)
        if (savedData && Object.keys(savedData).length > 0) {
            friendsData = savedData;
            normalizeAllFriendsMindFields();
            normalizeAllFriendsSummaryFields();
            // 注意：这里不再需要保存，因为加载和迁移时已经存好了
            console.log("好友数据加载成功 (来源: IndexedDB)");
        } else {
            console.log("当前身份无好友数据，初始化默认...");
            resetDefaultFriendData();
        }

        // 4. 刷新界面 (这部分逻辑不变)
        restoreFriendListUI(); 
        rebuildContactsList();

    } catch (e) {
        console.error("加载好友数据失败:", e);
        resetDefaultFriendData();
    }
}

// 初始化默认好友 (当没有存档时用) - [已更新适配V2结构]
function resetDefaultFriendData() {
    friendsData = {
       
    };
    saveFriendsData(); // 立即保存一下
}


// [修改版] 异步保存好友数据 (防抖保护，避免高频写入卡顿)
let _friendsDataSaveTimer = null;
async function saveFriendsData() {
    if (_friendsDataSaveTimer) {
        clearTimeout(_friendsDataSaveTimer);
    }
    
    // 如果返回 Promise，虽然实际上是延迟执行，但可以让调用方不报错
    return new Promise((resolve) => {
        _friendsDataSaveTimer = setTimeout(async () => {
            try {
                await IDB.set(scopedLSKey(FRIENDS_DATA_KEY), friendsData);
                _friendsDataSaveTimer = null;
                resolve(true);
            } catch (e) {
                console.error("保存好友数据失败:", e);
                resolve(false);
            }
        }, 800); // 800ms 防抖
    });
}

// 提供一个强制立即保存的方法（以防页面卸载等特殊情况）
window.forceSaveFriendsDataSync = async function() {
    if (_friendsDataSaveTimer) clearTimeout(_friendsDataSaveTimer);
    try {
        await IDB.set(scopedLSKey(FRIENDS_DATA_KEY), friendsData);
    } catch(e) {}
}

// =========================================
//  【重写后】打开聊天详细设置页面 (适配 V2 新界面)
// =========================================
window.openChatSettingsPage = function() {
    // 群聊走群聊设置
    if (currentChatType === 'group') {
        if (typeof openGroupSettingsPage === 'function') {
            openGroupSettingsPage(currentChatId);
        }
        return;
    }
    // 仅支持单人聊天设置
    if (!currentChatId || currentChatType !== 'single') {
        return;
    }

    const page = document.getElementById('chatSettingsPage');
    if (!page) return;

    // 获取当前正在聊天的角色数据
    const friend = friendsData[currentChatId];
    if (!friend) {
        alert("找不到当前角色的数据，错误。");
        return;
    }
    
    // 确保 settings 对象存在，避免报错
    // 如果是旧数据，这里会给一个默认空对象，防止崩溃
    const settings = friend.chatSettings || {};

    // --- 1. 填充基础信息 ---
    document.getElementById('cs-realname').value = friend.realName || '';
    document.getElementById('cs-remark').value = friend.remark || '';
    document.getElementById('cs-persona').value = friend.persona || '';
    const authorNoteEl = document.getElementById('cs-author-note');
    if (authorNoteEl) authorNoteEl.value = friend.authorNote || '';
    const authorNoteDepthEl = document.getElementById('cs-author-note-depth');
    if (authorNoteDepthEl) authorNoteDepthEl.value = Number.isFinite(Number(friend.authorNoteDepth)) ? Number(friend.authorNoteDepth) : 4;
    // 开场白统一编辑框回填
    const _currentGreeting = getEffectiveGreeting(friend);
    const _unifiedTA = document.getElementById('cs-greeting-unified');
    if (_unifiedTA) {
        _unifiedTA.value = _currentGreeting;
        _unifiedTA.style.height = 'auto';
        if (_currentGreeting) {
            _unifiedTA.style.height = Math.min(_unifiedTA.scrollHeight, 260) + 'px';
        }
    }
    renderGreetingPresetsUI(friend);

 
    
    // --- 2. 处理头像预览 ---
    const avatarHiddenVal = document.getElementById('cs-avatar-hidden-val');
    const avatarPreviewImg = document.querySelector('#cs-avatar-preview img');
    const currentAvatarUrl = friend.avatar || ''; // 获取当前角色的头像

    avatarHiddenVal.value = currentAvatarUrl; // 存入隐藏域，方便保存时读取
    if (currentAvatarUrl) {
        avatarPreviewImg.src = currentAvatarUrl;
        avatarPreviewImg.style.display = 'block';
    } else {
        // 如果没有头像，用一个默认的占位图
        avatarPreviewImg.src = 'https://api.dicebear.com/7.x/avataaars/svg?seed=placeholder_icon'; 
        avatarPreviewImg.style.display = 'block';
    }

    // --- 3. 动态生成世界书复选框列表 ---
    const wbContainer = document.getElementById('cs-worldbook-container');
    wbContainer.innerHTML = ''; // 先清空容器
    
    // 获取当前角色已选的世界书ID列表 (确保是数组，旧数据可能是字符串)
    let selectedWbIds = [];
    if (Array.isArray(friend.worldbook)) {
        selectedWbIds = friend.worldbook;
    } else if (typeof friend.worldbook === 'string' && friend.worldbook) {
        // 兼容旧数据：如果以前是字符串，就把它当做唯一的元素
        selectedWbIds = [friend.worldbook];
    }

    // 遍历数据源，生成复选框
    // 修改为：使用 worldBooks 全局变量 (这是世界书APP里的真实数据)
    
     if (typeof worldBooks === 'undefined' || worldBooks.length === 0) {
        wbContainer.innerHTML = '<div style="padding:10px; color:#999; font-size: calc(12px * var(--font-scale));">暂无世界书，请去 WorldBook APP 创建。</div>';
    } else {
        worldBooks.forEach(wb => {
            const item = document.createElement('div');
            item.className = 'wb-checklist-item';
            
            const isGlobal = wb.global; // 判断是否是全局世界书
            
            // 点击整行触发勾选逻辑
            if (isGlobal) {
                // 如果是全局启用，禁止在个人设置里点击取消，并给予提示
                item.onclick = (e) => {
                    e.preventDefault();
                    if(typeof showToast === 'function') {
                        showToast("该世界书已全局启用，如需修改请前往 WorldBook APP");
                    } else {
                        alert("该世界书已全局启用，如需修改请前往 WorldBook APP");
                    }
                };
            } else {
                // 普通世界书正常勾选
                item.onclick = (e) => {
                    if(e.target.type !== 'checkbox') {
                        const cb = item.querySelector('input');
                        cb.checked = !cb.checked;
                    }
                };
            }
            
            // 核心修改：如果是全局，强制勾选、添加 disabled 锁定，以及绿色标签提示
            const isChecked = (selectedWbIds.includes(wb.id) || isGlobal) ? 'checked' : '';
            const disabledAttr = isGlobal ? 'disabled' : '';
            const globalTag = isGlobal ? `<span style="color:#07c160; font-size: calc(10px * var(--font-scale)); border:1px solid #07c160; padding:1px 4px; border-radius:4px; margin-right:6px;">全局</span>` : '';
            
            // 注意：这里 id 是 wb.id, 名字是 wb.title
            item.innerHTML = `
                <input type="checkbox" value="${wb.id}" ${isChecked} ${disabledAttr}>
                <span class="wb-checklist-name">${globalTag}${wb.title}</span>
            `;
            
            // 降低透明度让被锁定的项目视觉上更自然
            if (isGlobal) {
                item.style.opacity = '0.75';
            }

            wbContainer.appendChild(item);
        });
    }
    
    // --- 4. 填充个性化语音设置 ---
    document.getElementById('cs-voice-id').value = settings.voiceId || '';
    document.getElementById('cs-voice-speed').value = settings.voiceSpeed || 1.0;
    document.getElementById('cs-voice-speed-val').innerText = settings.voiceSpeed || 1.0;
    document.getElementById('cs-voice-lang').value = settings.voiceLang || '';

    // --- 5. 填充高级设置 ---
    document.getElementById('cs-memory-limit').value = settings.memoryLimit || 20;
    const memoryRetrievalToggle = document.getElementById('cs-memory-retrieval-toggle');
    if (memoryRetrievalToggle) {
        memoryRetrievalToggle.checked = settings.memoryRetrievalEnabled === true;
        const box = document.getElementById('cs-memory-retrieval-box');
        if (box) box.style.display = memoryRetrievalToggle.checked ? 'block' : 'none';
        document.getElementById('cs-memory-retrieval-limit').value = settings.memoryRetrievalLimit || 4;
        document.getElementById('cs-memory-retrieval-chars').value = settings.memoryRetrievalChars || 1200;
    }
    const autoMemoryToggle = document.getElementById('cs-auto-memory-toggle');
    if (autoMemoryToggle) {
        autoMemoryToggle.checked = settings.autoMemoryManager !== false;
        document.getElementById('cs-auto-memory-interval').value = settings.autoMemoryReviewInterval || 10;
    }
    
    // 翻译设置 (下拉框和输入框)
    document.getElementById('cs-translation-mode').value = settings.translationMode || 'off';
    document.getElementById('cs-target-lang').value = settings.targetOutputLang || '';

    // 主动发言设置 (开关和时间)
    const inactivityToggle = document.getElementById('cs-inactivity-toggle');
    const inactivityTimeBox = document.getElementById('cs-inactivity-time-box');
    
    inactivityToggle.checked = settings.inactivityEnabled || false;
    document.getElementById('cs-inactivity-time').value = settings.inactivityTime || 300;
    // 根据开关状态决定是否显示时间输入框
    setSoftDisplay(inactivityTimeBox, inactivityToggle.checked, 'block');

    // --- 5. 填充状态栏正则设置 (酒馆风格) ---
    const statusToggle = document.getElementById('cs-status-regex-toggle');
    const statusBox = document.getElementById('cs-status-regex-box');

    statusToggle.checked = settings.statusRegexEnabled || false;
    document.getElementById('cs-status-format-req').value = settings.statusFormatReq || '';
    document.getElementById('cs-status-extract-regex').value = settings.statusExtractRegex || '';
    document.getElementById('cs-status-replace-regex').value = settings.statusReplaceRegex || '';
    document.getElementById('cs-vision-sticker-toggle').checked = settings.visionStickerEnabled || false;

    // 根据开关状态决定是否显示正则输入区域
    setSoftDisplay(statusBox, statusToggle.checked, 'flex');
    // 【修复5】渲染允许使用的表情包复选框
    renderChatSettingsStickerCheckboxes();

    // === [图像生成] 加载角色专属提示词 ===
    if (typeof loadCharImagegenSettings === 'function') {
        loadCharImagegenSettings();
    }

    // 记忆互通 UI 渲染
    if (typeof renderLinkMemoryUI === 'function') {
        renderLinkMemoryUI();
    }

    // --- [新增] 填充记录管理 / 时间感知 / 回复条数 ---
    const envAwarenessToggle = document.getElementById('cs-env-awareness-toggle');
    if (envAwarenessToggle) {
        const envOn = settings.envAwareness !== undefined ? settings.envAwareness : false;
        envAwarenessToggle.checked = envOn;
        const envBox = document.getElementById('cs-env-box');
        if (envBox) envBox.style.display = envOn ? 'block' : 'none';
        
        document.getElementById('cs-env-my-real').value = settings.envMyReal || '';
        document.getElementById('cs-env-my-virtual').value = settings.envMyVirtual || '';
        document.getElementById('cs-env-ai-real').value = settings.envAiReal || '';
        document.getElementById('cs-env-ai-virtual').value = settings.envAiVirtual || '';
    }

    const timeAwarenessToggle = document.getElementById('cs-time-awareness-toggle');
    if (timeAwarenessToggle) {
        const timeOn = settings.timeAwareness !== undefined ? settings.timeAwareness : true;
        timeAwarenessToggle.checked = timeOn;
        const customBox = document.getElementById('cs-custom-time-box');
        if (customBox) customBox.style.display = timeOn ? 'none' : 'block';
        const customInput = document.getElementById('cs-custom-time-input');
        if (customInput) customInput.value = settings.customTime || '';
    }
    const replyMinEl = document.getElementById('cs-reply-min');
    const replyMaxEl = document.getElementById('cs-reply-max');
    if (replyMinEl) replyMinEl.value = settings.replyMin !== undefined ? settings.replyMin : 1;
    if (replyMaxEl) replyMaxEl.value = settings.replyMax !== undefined ? settings.replyMax : 5;

    // --- [新增] VISUAL 美化设置加载 ---
    const csChatBgUrlEl = document.getElementById('cs-chat-bg-url');
    if (csChatBgUrlEl) csChatBgUrlEl.value = settings.chatBgUrl || '';
    const csFontSliderEl = document.getElementById('cs-font-size-slider');
    const csFontValEl = document.getElementById('cs-font-size-val');
    if (csFontSliderEl) {
        csFontSliderEl.value = settings.fontSize || 14;
        if (csFontValEl) csFontValEl.textContent = (settings.fontSize || 14) + 'px';
    }
    const csCssEl = document.getElementById('cs-custom-css');
    if (csCssEl) csCssEl.value = settings.customCss || '';
    // 高亮气泡主题按钮
    document.querySelectorAll('.cs-bubble-theme-btn').forEach(b => { b.style.outline = ''; });
    const activeCsThemeBtn = document.querySelector(`.cs-bubble-theme-btn[data-theme="${settings.bubbleTheme || ''}"]`);
    if (activeCsThemeBtn) activeCsThemeBtn.style.outline = '2px solid #007aff';

    // --- [新增] 主动发动态频率设置 ---
    const momentFreqEl = document.getElementById('cs-moment-freq-enabled');
    const momentFreqTimeEl = document.getElementById('cs-moment-freq-time');
    const momentFreqPromptEl = document.getElementById('cs-moment-freq-prompt');
    const momentFreqBox = document.getElementById('cs-moment-freq-box');
    if (momentFreqEl) {
        momentFreqEl.checked = settings.momentFreqEnabled || false;
        if (momentFreqTimeEl) momentFreqTimeEl.value = settings.momentFreqTime || 60;
        if (momentFreqPromptEl) momentFreqPromptEl.value = settings.momentFreqPrompt || '';
        if (momentFreqBox) setSoftDisplay(momentFreqBox, momentFreqEl.checked, 'block');
    }

    // --- [离线消息] 设置回填 ---
    const omEnabledEl = document.getElementById('cs-offline-msg-enabled');
    if (omEnabledEl) {
        omEnabledEl.checked = settings.offlineMsgEnabled || false;
        const omBox = document.getElementById('cs-offline-msg-box');
        if (omBox) omBox.style.display = settings.offlineMsgEnabled ? 'block' : 'none';
    }
    const omIntervalEl = document.getElementById('cs-offline-msg-interval');
    if (omIntervalEl) omIntervalEl.value = settings.offlineMsgInterval !== undefined ? settings.offlineMsgInterval : 2;
    const omCountEl = document.getElementById('cs-offline-msg-count');
    if (omCountEl) omCountEl.value = settings.offlineMsgCount !== undefined ? settings.offlineMsgCount : 10;

    // 最后显示页面 (滑入动画)
    page.classList.add('show');

    // --- [桌宠] 同步悬浮桌宠设置到 UI ---
    if (typeof FloatPet !== 'undefined' && typeof FloatPet.syncToSettings === 'function') {
        const csCharId = document.getElementById('cs-char-id');
        if (csCharId) csCharId.value = currentChatId;
        FloatPet.syncToSettings(currentChatId);
    }
}

// 2. 关闭设置页面
window.closeChatSettingsPage = function() {
    const page = document.getElementById('chatSettingsPage');
    if (page) page.classList.remove('show');
    setTimeout(() => { page.style.zIndex = "300"; }, 400);
}

// =========================================
//  记录管理 & 搜索功能 (单人聊天设置)
// =========================================

// 切换自定义时间框的显示/隐藏（时间感知开关 onchange 回调）
window.toggleCustomTimeBox = function(checkbox) {
    const box = document.getElementById('cs-custom-time-box');
    if (!box) return;
    box.style.display = checkbox.checked ? 'none' : 'block';
};

// 导入聊天记录（从 JSON 文件）
window.importChatHistoryFromSettings = async function(input) {
    if (!input.files || !input.files[0]) return;
    if (!currentChatId) { showToast('请先打开一个聊天'); input.value = ''; return; }
    const file = input.files[0];
    input.value = '';
    try {
        const text = await file.text();
        const data = JSON.parse(text);
        // 兼容数组格式和包装格式
        let history = Array.isArray(data) ? data : (data.history || data.messages || []);
        if (!Array.isArray(history) || history.length === 0) {
            showToast('文件格式不正确或记录为空'); return;
        }
        if (!confirm(`确定导入 ${history.length} 条记录？当前聊天记录将被覆盖。`)) return;
        const histKey = (typeof scopedChatKey === 'function') ? scopedChatKey(currentChatId) : currentChatId;
        await IDB.set(histKey, history);
        showToast(`成功导入 ${history.length} 条记录 ✓`);
        if (typeof openChatDetail === 'function') openChatDetail(currentChatId);
    } catch (e) {
        showToast('导入失败: ' + e.message);
    }
};

// 导出当前角色的聊天记录为 JSON
window.exportChatHistoryFromSettings = async function() {
    if (!currentChatId) { showToast('请先打开一个聊天'); return; }
    try {
        let history = [];
        if (typeof loadChatHistory === 'function') {
            history = await loadChatHistory(currentChatId) || [];
        } else {
            const histKey = (typeof scopedChatKey === 'function') ? scopedChatKey(currentChatId) : currentChatId;
            history = await IDB.get(histKey) || [];
        }
        if (history.length === 0) { showToast('当前聊天记录为空'); return; }
        const friend = friendsData[currentChatId] || {};
        const exportData = {
            chatId: currentChatId,
            characterName: friend.remark || friend.realName || currentChatId,
            exportTime: new Date().toISOString(),
            history: history
        };
        const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const charName = friend.remark || friend.realName || currentChatId;
        a.download = `chat_${charName}_${new Date().toLocaleDateString('zh-CN').replace(/\//g,'-')}.json`;
        a.href = url;
        a.click();
        URL.revokeObjectURL(url);
        showToast(`已导出 ${history.length} 条记录 ✓`);
    } catch (e) {
        showToast('导出失败: ' + e.message);
    }
};

// 打开聊天搜索页
window.openChatSearch = function() {
    const page = document.getElementById('chatSearchPage');
    if (!page) return;
    // 重置搜索状态
    const kw = document.getElementById('search-keyword-input');
    if (kw) kw.value = '';
    const sp = document.getElementById('search-speaker-select');
    if (sp) sp.value = 'all';
    const dt = document.getElementById('search-date-input');
    if (dt) dt.value = '';
    const results = document.getElementById('chat-search-results');
    if (results) results.innerHTML = `<div style="text-align:center;color:#ccc;font-size: calc(13px * var(--font-scale));padding:40px 0;">
        <i class="fas fa-search" style="font-size: calc(32px * var(--font-scale));margin-bottom:10px;display:block;opacity:0.3;"></i>
        输入关键词开始搜索</div>`;
    page.classList.add('show');
};

// 关闭聊天搜索页
window.closeChatSearch = function() {
    const page = document.getElementById('chatSearchPage');
    if (page) page.classList.remove('show');
};

// 执行聊天搜索
window.performChatSearch = async function() {
    const keyword = (document.getElementById('search-keyword-input')?.value || '').trim().toLowerCase();
    const speaker = document.getElementById('search-speaker-select')?.value || 'all';
    const dateStr = document.getElementById('search-date-input')?.value || '';
    const container = document.getElementById('chat-search-results');
    if (!container) return;

    if (!keyword && !dateStr && speaker === 'all') {
        container.innerHTML = `<div style="text-align:center;color:#ccc;font-size: calc(13px * var(--font-scale));padding:40px 0;">
            <i class="fas fa-search" style="font-size: calc(32px * var(--font-scale));margin-bottom:10px;display:block;opacity:0.3;"></i>
            输入关键词开始搜索</div>`;
        return;
    }
    if (!currentChatId) {
        container.innerHTML = `<div style="text-align:center;color:#ccc;font-size: calc(13px * var(--font-scale));padding:20px;">请先打开一个聊天</div>`;
        return;
    }

    let history = [];
    try {
        if (typeof loadChatHistory === 'function') {
            history = await loadChatHistory(currentChatId) || [];
        }
    } catch (e) {}

    const friend = friendsData[currentChatId] || {};
    const charName = friend.remark || friend.realName || 'TA';

    // 筛选
    let results = [];
    history.forEach((msg, idx) => {
        if (msg.type === 'system' || msg.type === 'summary') return;
        if (speaker === 'sent' && msg.type !== 'sent') return;
        if (speaker === 'received' && msg.type !== 'received') return;
        if (dateStr && msg.timestamp) {
            const msgDate = new Date(msg.timestamp).toISOString().slice(0, 10);
            if (msgDate !== dateStr) return;
        }
        if (keyword) {
            const textLower = (msg.text || '').toLowerCase();
            if (!textLower.includes(keyword)) return;
        }
        results.push({ ...msg, _origIdx: idx });
    });

    if (results.length === 0) {
        container.innerHTML = `<div style="text-align:center;color:#ccc;font-size: calc(13px * var(--font-scale));padding:40px 0;">
            <i class="fas fa-search" style="font-size: calc(32px * var(--font-scale));margin-bottom:10px;display:block;opacity:0.3;"></i>
            未找到相关内容</div>`;
        return;
    }

    const highlight = (text, kw) => {
        if (!kw) return text;
        const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return text.replace(new RegExp(`(${escaped})`, 'gi'), '<mark style="background:#ffe58f;border-radius:2px;padding:0 1px;">$1</mark>');
    };

    const pad = n => String(n).padStart(2, '0');
    container.innerHTML = `<div style="font-size: calc(11px * var(--font-scale));color:#aaa;margin-bottom:12px;padding:0 2px;">共找到 ${results.length} 条结果</div>` +
        results.map((msg) => {
            const isSent = msg.type === 'sent';
            const name = isSent ? '我' : charName;
            const avatar = isSent
                ? (personasMeta && personasMeta[currentPersonaId]?.avatar ? personasMeta[currentPersonaId].avatar : '')
                : (friend.avatar || '');
            const timeStr = msg.timestamp ? (() => {
                const d = new Date(msg.timestamp);
                return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
            })() : '';
            const rawText = (msg.text || '').substring(0, 200) + ((msg.text || '').length > 200 ? '...' : '');
            const displayText = highlight(rawText.replace(/</g,'&lt;').replace(/>/g,'&gt;'), keyword);
            const origIdx = msg._origIdx;

            return `<div class="sk-summary-item" style="cursor:pointer;margin-bottom:8px;" onclick="jumpToSearchResult(${origIdx})">
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:5px;">
                    ${avatar
                        ? `<img src="${avatar}" style="width:24px;height:24px;border-radius:50%;object-fit:cover;flex-shrink:0;" onerror="this.style.display='none'">`
                        : `<div style="width:24px;height:24px;border-radius:50%;background:#eee;flex-shrink:0;"></div>`}
                    <span style="font-size: calc(12px * var(--font-scale));font-weight:700;color:#333;">${name}</span>
                    <span style="font-size: calc(10px * var(--font-scale));color:#aaa;margin-left:auto;">${timeStr}</span>
                </div>
                <div style="font-size: calc(13px * var(--font-scale));color:#555;line-height:1.5;padding-left:32px;">${displayText}</div>
            </div>`;
        }).join('');
};

// 跳转到搜索结果对应的消息位置
window.jumpToSearchResult = function(msgIndex) {
    closeChatSearch();
    closeChatSettingsPage();
    setTimeout(() => {
        const chatMessages = document.getElementById('chatMessages');
        if (!chatMessages) return;
        const allRows = chatMessages.querySelectorAll('.chat-row');
        // msgIndex 对应的是历史记录数组索引，DOM 中的气泡行与之大致对应
        const target = allRows[msgIndex] || allRows[allRows.length - 1];
        if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            // 高亮闪烁效果
            const bubble = target.querySelector('.message-bubble');
            if (bubble) {
                const origBg = bubble.style.background;
                bubble.style.transition = 'background 0.3s';
                bubble.style.background = 'rgba(255, 229, 100, 0.6)';
                setTimeout(() => { bubble.style.background = origBg || ''; }, 2000);
            }
        }
    }, 350);
};

// 3. 聊天设置头像上传处理器 (关键修复：cs-avatar-upload 的 onchange 目标)
window.handleCsAvatarUpload = async function(input) {
    if (input.files && input.files[0]) {
        const reader = new FileReader();
        reader.onload = async function(e) {
            let base64 = e.target.result;
            // 压缩图片节省存储空间
            if (typeof compressImage === 'function') {
                base64 = await compressImage(base64, 300);
            }
            // 更新预览区域
            const previewImg = document.querySelector('#cs-avatar-preview img');
            if (previewImg) {
                previewImg.src = base64;
                previewImg.style.display = 'block';
            }
            // 更新隐藏域（保存时读取此值）
            const hiddenVal = document.getElementById('cs-avatar-hidden-val');
            if (hiddenVal) hiddenVal.value = base64;
        };
        reader.readAsDataURL(input.files[0]);
    }
    input.value = '';
};

// 4. 刷新好友头像在全局 DOM 中的所有显示位置
function refreshFriendAvatarInUI(chatId, newAvatar) {
    if (!newAvatar || !chatId) return;

    // A. 刷新当前聊天窗口中所有已渲染的接收气泡头像
    const chatMessages = document.getElementById('chatMessages');
    if (chatMessages && currentChatId === chatId) {
        chatMessages.querySelectorAll('.chat-row.received .chat-avatar-img').forEach(img => {
            img.src = newAvatar;
        });
    }

    // B. 刷新心声卡片头像
    const mindAvatar = document.querySelector('.mind-big-avatar');
    if (mindAvatar) mindAvatar.src = newAvatar;

    // C. 刷新通讯录资料页头像（如果当前打开着）
    const cpAvatar = document.getElementById('cp-avatar');
    if (cpAvatar && currentProfileId === chatId) cpAvatar.src = newAvatar;

    // D. 刷新聊天标题区（如果此角色当前正在聊天）
    // 头部头像（部分主题可能有）已通过 rebuildContactsList + restoreFriendListUI 覆盖
}


  // =========================================
  //  【你的要求实现版】保存聊天设置(V3 - 实现了开场白更换后自动清除)
  // =========================================
window.saveChatSettings = async function () {
    if (!currentChatId || currentChatType !== 'single') return;
    const friend = friendsData[currentChatId];
    if (!friend) {
        alert("未找到当前聊天对象。");
        return;
    }
    
    if (!friend.chatSettings) friend.chatSettings = {};
    
    const oldGreeting = getEffectiveGreeting(friend);
    const _prevLastChatTime = friend.chatSettings.lastChatTime;
    const _prevLinkMemory = friend.chatSettings.linkMemory;
    
    // 1. 获取新数据
    friend.realName = document.getElementById('cs-realname').value.trim();
    friend.remark = document.getElementById('cs-remark').value.trim();
    const _previousPersona = friend.persona || '';
    const _newPersona = document.getElementById('cs-persona').value.trim();
    friend.persona = _newPersona;
    // 手动改过合并人设后，拆分字段不再代表最新设定，清掉以避免覆盖
    if (_newPersona !== _previousPersona && (friend.description || friend.personality || friend.scenario || friend.mesExample)) {
        friend.description = '';
        friend.personality = '';
        friend.scenario = '';
        friend.mesExample = '';
    }

    const authorNoteEl = document.getElementById('cs-author-note');
    if (authorNoteEl) friend.authorNote = authorNoteEl.value.trim();
    const authorNoteDepthEl = document.getElementById('cs-author-note-depth');
    if (authorNoteDepthEl) friend.authorNoteDepth = Math.max(0, parseInt(authorNoteDepthEl.value) || 0);
    
    const unifiedGreeting = document.getElementById('cs-greeting-unified');
    if (unifiedGreeting) {
        friend.greetingCustom = unifiedGreeting.value.trim();
        friend.greetingMode = 'custom';
    }

    const hiddenAvatar = document.getElementById('cs-avatar-hidden-val');
    if (hiddenAvatar && hiddenAvatar.value) {
        friend.avatar = hiddenAvatar.value;
    }
    
    const selectedWb = document.querySelectorAll('#cs-worldbook-container input[type="checkbox"]:checked:not(:disabled)');
    friend.worldbook = Array.from(selectedWb).map(cb => cb.value);

    const voiceIdEl = document.getElementById('cs-voice-id');
    if (voiceIdEl) friend.chatSettings.voiceId = voiceIdEl.value;
    
    const voiceSpeedEl = document.getElementById('cs-voice-speed');
    if (voiceSpeedEl) friend.chatSettings.voiceSpeed = parseFloat(voiceSpeedEl.value) || 1.0;
    
    const voiceLangEl = document.getElementById('cs-voice-lang');
    if (voiceLangEl) friend.chatSettings.voiceLang = voiceLangEl.value;

    const memLimitEl = document.getElementById('cs-memory-limit');
    if (memLimitEl) friend.chatSettings.memoryLimit = parseInt(memLimitEl.value) || 20;
    const memoryRetrievalEl = document.getElementById('cs-memory-retrieval-toggle');
    if (memoryRetrievalEl) {
        friend.chatSettings.memoryRetrievalEnabled = memoryRetrievalEl.checked;
        friend.chatSettings.memoryRetrievalLimit = Math.max(1, Math.min(20, parseInt(document.getElementById('cs-memory-retrieval-limit').value) || 4));
        friend.chatSettings.memoryRetrievalChars = Math.max(100, Math.min(8000, parseInt(document.getElementById('cs-memory-retrieval-chars').value) || 1200));
    }
    const autoMemoryToggle = document.getElementById('cs-auto-memory-toggle');
    if (autoMemoryToggle) {
        friend.chatSettings.autoMemoryManager = autoMemoryToggle.checked;
        friend.chatSettings.autoMemoryReviewInterval = Math.max(1, Math.min(20, parseInt(document.getElementById('cs-auto-memory-interval').value) || 10));
    }
    
    const transModeEl = document.getElementById('cs-translation-mode');
    if (transModeEl) friend.chatSettings.translationMode = transModeEl.value;
    
    const targetLangEl = document.getElementById('cs-target-lang');
    if (targetLangEl) friend.chatSettings.targetOutputLang = targetLangEl.value;

    const inactivityToggle = document.getElementById('cs-inactivity-toggle');
    friend.chatSettings.inactivityEnabled = inactivityToggle ? inactivityToggle.checked : false;
    const inactivityTime = document.getElementById('cs-inactivity-time');
    if (inactivityTime) friend.chatSettings.inactivityTime = parseInt(inactivityTime.value) || 300;

    const statusToggle = document.getElementById('cs-status-regex-toggle');
    friend.chatSettings.statusRegexEnabled = statusToggle ? statusToggle.checked : false;
    
    const statusFormatEl = document.getElementById('cs-status-format-req');
    if (statusFormatEl) friend.chatSettings.statusFormatReq = statusFormatEl.value;
    
    const statusExtractEl = document.getElementById('cs-status-extract-regex');
    if (statusExtractEl) friend.chatSettings.statusExtractRegex = statusExtractEl.value;
    
    const statusReplaceEl = document.getElementById('cs-status-replace-regex');
    if (statusReplaceEl) friend.chatSettings.statusReplaceRegex = statusReplaceEl.value;
    
    const visionToggle = document.getElementById('cs-vision-sticker-toggle');
    friend.chatSettings.visionStickerEnabled = visionToggle ? visionToggle.checked : false;

    const envAwarenessToggle = document.getElementById('cs-env-awareness-toggle');
    if (envAwarenessToggle) {
        friend.chatSettings.envAwareness = envAwarenessToggle.checked;
        friend.chatSettings.envMyReal = document.getElementById('cs-env-my-real').value.trim();
        friend.chatSettings.envMyVirtual = document.getElementById('cs-env-my-virtual').value.trim();
        friend.chatSettings.envAiReal = document.getElementById('cs-env-ai-real').value.trim();
        friend.chatSettings.envAiVirtual = document.getElementById('cs-env-ai-virtual').value.trim();
    }

    const timeAwarenessToggle = document.getElementById('cs-time-awareness-toggle');
    if (timeAwarenessToggle) {
        friend.chatSettings.timeAwareness = timeAwarenessToggle.checked;
        const customInput = document.getElementById('cs-custom-time-input');
        if (customInput) friend.chatSettings.customTime = customInput.value.trim();
    }

    const replyMinEl = document.getElementById('cs-reply-min');
    const replyMaxEl = document.getElementById('cs-reply-max');
    if (replyMinEl) friend.chatSettings.replyMin = parseInt(replyMinEl.value) || 1;
    if (replyMaxEl) friend.chatSettings.replyMax = parseInt(replyMaxEl.value) || 5;

    const csChatBgUrlEl = document.getElementById('cs-chat-bg-url');
    if (csChatBgUrlEl) friend.chatSettings.chatBgUrl = csChatBgUrlEl.value.trim();
    
    const csFontSliderEl = document.getElementById('cs-font-size-slider');
    if (csFontSliderEl) friend.chatSettings.fontSize = parseInt(csFontSliderEl.value) || 14;
    
    const csCssEl = document.getElementById('cs-custom-css');
    if (csCssEl) friend.chatSettings.customCss = csCssEl.value.trim();

    const selectedStickers = document.querySelectorAll('#cs-sticker-categories input[type="checkbox"]:checked');
    friend.chatSettings.activeStickers = Array.from(selectedStickers).map(cb => cb.value);

    // [新增] 主动发动态频率设置保存
    const mfEl = document.getElementById('cs-moment-freq-enabled');
    const mfTimeEl = document.getElementById('cs-moment-freq-time');
    const mfPromptEl = document.getElementById('cs-moment-freq-prompt');
    if (mfEl) {
        friend.chatSettings.momentFreqEnabled = mfEl.checked;
        friend.chatSettings.momentFreqTime = mfTimeEl ? (parseInt(mfTimeEl.value) || 60) : 60;
        friend.chatSettings.momentFreqPrompt = mfPromptEl ? mfPromptEl.value.trim() : '';
    }

    // [离线消息] 设置保存
    const omEnabledSaveEl = document.getElementById('cs-offline-msg-enabled');
    friend.chatSettings.offlineMsgEnabled = omEnabledSaveEl ? omEnabledSaveEl.checked : false;
    const omIntervalSaveEl = document.getElementById('cs-offline-msg-interval');
    friend.chatSettings.offlineMsgInterval = omIntervalSaveEl ? (parseFloat(omIntervalSaveEl.value) || 2) : 2;
    const omCountSaveEl = document.getElementById('cs-offline-msg-count');
    friend.chatSettings.offlineMsgCount = omCountSaveEl ? (parseInt(omCountSaveEl.value) || 10) : 10;

    // 恢复记忆引擎持久字段（lastChatTime 不受保存操作影响）
    if (_prevLastChatTime) friend.chatSettings.lastChatTime = _prevLastChatTime;
    // 保存记忆互通配置（从 app_memory.js 的 UI 读取）
    if (typeof getLinkMemoryConfig === 'function') {
        friend.chatSettings.linkMemory = getLinkMemoryConfig();
    } else if (_prevLinkMemory) {
        friend.chatSettings.linkMemory = _prevLinkMemory;
    }
    // === [图像生成] 保存角色专属提示词 ===
    if (typeof saveCharImagegenSettings === 'function') {
        saveCharImagegenSettings();
    }
    // [关键] 3. 在所有数据更新后，获取新的有效开场白
    const newGreeting = getEffectiveGreeting(friend);
    
    // --- 4. 执行保存和后续操作 ---
    await saveFriendsData();
    rebuildContactsList(); // 更新通讯录
    restoreFriendListUI(); // 更新聊天列表(已修复重复bug)

    // 刷新当前聊天窗口气泡头像、心声卡、通讯录资料页头像
    refreshFriendAvatarInUI(currentChatId, friend.avatar);

    // 应用视觉美化设置（背景/主题/CSS 实时生效）
    applySingleChatVisualSettings(currentChatId);

    // [关键] 5. 根据开场白是否变化，执行不同逻辑
    if (oldGreeting !== newGreeting) {
        // --- 开场白变了，执行清空逻辑 ---
        
        // a. 从数据库和缓存删除历史记录
            if (typeof window.deleteChatHistory === 'function') {
                await window.deleteChatHistory(currentChatId);
            } else {
                chatHistoryCache[currentChatId] = [];
                if (chatHistorySaveTimers[currentChatId]) {
                    clearTimeout(chatHistorySaveTimers[currentChatId]);
                    delete chatHistorySaveTimers[currentChatId];
                }
                await IDB.delete(scopedChatKey(currentChatId));
            }
            window._currentChatHistory = [];
            window._currentChatRenderedCount = 0;

        // b. 清空聊天界面DOM
        const chatMessages = document.getElementById('chatMessages');
        if (chatMessages) {
            chatMessages.innerHTML = '';
        }
        
        // c. 显示新的开场白 (如果新开场白不是空的)
        if (newGreeting) {
    const avatar = friend.avatar || null;
    const name = friend.remark || friend.realName;
    appendMessage(newGreeting, 'system', avatar, name);
    await saveMessageToHistory(currentChatId, { text: newGreeting, type: 'system', senderName: name, customAvatar: avatar });
}
        
        closeChatSettingsPage();
        alert('开场白已更新，聊天记录已自动清空！');

    } else {
        // --- 开场白没变，只保存设置，不碰聊天记录 ---
        closeChatSettingsPage();
        alert(`角色 "${friend.remark || friend.realName}" 的设置已保存。`);
    }
};


// ============================================================
// 朋友圈数据与操作
// ============================================================

function loadMomentsFeed() {
    const raw = localStorage.getItem(scopedLSKey(MOMENTS_FEED_KEY));

    if (raw) {
        try {
            momentsFeed = JSON.parse(raw) || [];
        } catch (e) {
            momentsFeed = [];
        }
    } else {
        momentsFeed = [];
    }
    renderMomentsFeed();
}

function saveMomentsFeed() {
    localStorage.setItem(scopedLSKey(MOMENTS_FEED_KEY), JSON.stringify(momentsFeed || []));

}

function renderMomentsFeed() {
    const list = document.getElementById('moments-feed-list');
    if (!list) return;
    list.innerHTML = '';

    if (!momentsFeed || !momentsFeed.length) return;
    const sorted = [...momentsFeed].sort((a, b) => (b.time || 0) - (a.time || 0));

    sorted.forEach(m => {
        const f = friendsData[m.authorId] || {};
        const displayName = f.remark || f.realName || m.authorId;
        const avatar = f.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${f.realName || m.authorId}`;
        const likeCount = m.likeCount || 0;
        const likedClass = m.likedByMe ? 'liked' : '';
        const timeText = m.time ? new Date(m.time).toLocaleString().replace(/:\d{2}$/, '') : '';

        // 图片处理
        const imgs = (m.images || []).slice(0, 9);
        const count = imgs.length;
        let gridClass = 'grid-1';
        if (count >= 2 && count <= 4) gridClass = 'grid-2';
        else if (count >= 5) gridClass = 'grid-3';

        const imagesHtml = imgs.map((img, idx) => {
           if (img.isAI) {
                const safeDesc = (img.desc || '').replace(/"/g, '"');
                return `<div class="moment-image-ai" data-desc="${safeDesc}" title="${safeDesc}"></div>`;
            } else if (img.url) {
                const safeUrl = img.url.replace(/"/g, '&quot;');
                if (count === 1) return `<img src="${safeUrl}" class="single-img">`;
                else return `<div class="moment-img-wrap"><img src="${safeUrl}"></div>`;
            }
            return '';
        }).join('');

        // 评论生成
        const commentsHtml = (m.comments || []).map(c => {
            const safeText = (c.text || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            const safeAuthor = (c.authorName || c.authorId || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            const aiClass = c.isAI ? 'moment-comment-ai' : '';
            const clickAttr = c.authorId !== 'ME' 
                ? `onclick="setReplyTarget('${m.id}', '${c.id}', '${safeAuthor}', '${c.authorId}')"` 
                : '';
            
            // 增加右键/长按事件 handleCommentAdmin
const adminAction = `oncontextmenu="handleCommentAdmin(event, '${m.id}', '${c.id}'); return false;" 
                     ontouchstart="this.lpTimer = setTimeout(()=>handleCommentAdmin(event, '${m.id}', '${c.id}'), 600);" 
                     ontouchend="clearTimeout(this.lpTimer);"`;

return `
    <div class="moment-comment ${aiClass}" 
         style="cursor:pointer;"
         data-comment-id="${c.id}" 
         ${adminAction}
         ${clickAttr}>
        <span class="moment-comment-author">${safeAuthor}：</span>
        <span class="moment-comment-text">${safeText}</span>
    </div>
`;

        }).join('');

        // 文本处理
        let safeText = '';
        const rawText = (m.text || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const separator = '___TRANSLATION_SEP___'; 
        if (rawText.includes(separator)) {
            const parts = rawText.split(separator);
            safeText = `<div>${parts[0].trim().replace(/\n/g, '<br>')}</div>
                        <div class="bubble-translation" style="display:block; border-top: 1px dashed #ccc; margin-top:8px; padding-top:8px; color:#888; font-size: calc(12px * var(--font-scale));">
                            ${parts[1].trim().replace(/\n/g, '<br>')}
                        </div>`;
        } else {
            safeText = rawText.replace(/\n/g, '<br>');
        }

        const card = document.createElement('div');
        card.className = 'moment-card';
        card.setAttribute('data-moment-id', m.id);
        card.innerHTML = `
            <div class="moment-avatar"><img src="${avatar}"></div>
            <div class="moment-content">
                <div class="moment-name-row">
                    <div class="moment-name">${displayName}</div>
                    <div class="moment-card-actions">
                        <i class="fas fa-edit" onclick="editMoment('${m.id}')"></i>
                        <i class="fas fa-trash" onclick="deleteMoment('${m.id}')"></i>
                    </div>
                </div>
                <div class="moment-text">${safeText}</div>
                <div class="moment-images ${gridClass}">${imagesHtml}</div>
                <div class="moment-meta">
                    <span>${timeText}</span>
                    <div class="moment-like-pill ${likedClass}" onclick="toggleMomentLike('${m.id}')">
                        <i class="fas fa-heart" style="color:#ff5e5e;"></i>
                        <span>${likeCount}</span>
                    </div>
                </div>
                <div class="moment-comments">${commentsHtml}</div>
                <div class="moment-comment-input-row">
                    <input type="text" class="moment-comment-input"
                           placeholder="评论..."
                           onkeydown="if(event.key==='Enter'){event.preventDefault(); addMomentComment('${m.id}');}">
                    <button type="button" onclick="addMomentComment('${m.id}')">发送</button>
                </div>
            </div>
        `;
        list.appendChild(card);
    });
}

window.createMomentFromAI = function(authorId, text, aiImageDescList = []) {
    const id = 'm_' + Date.now();
    const images = (aiImageDescList || []).map((desc, idx) => ({
        id: id + '_img_' + idx,
        isAI: true,
        desc: desc
    }));
    const moment = {
        id,
        authorId,
        text,
        time: Date.now(),
        likeCount: 0,
        likedByMe: false,
        comments: [],
        images
    };
    momentsFeed.push(moment);
    saveMomentsFeed();
    renderMomentsFeed();
    addMomentsUnreadCount(1);
};



// 点赞 / 取消点赞（当前用户）
window.toggleMomentLike = function(momentId) {
    const m = momentsFeed.find(x => x.id === momentId);
    if (!m) return;
    if (m.likedByMe) {
        m.likedByMe = false;
        m.likeCount = Math.max(0, (m.likeCount || 0) - 1);
    } else {
        m.likedByMe = true;
        m.likeCount = (m.likeCount || 0) + 1;
    }
    saveMomentsFeed();
    renderMomentsFeed();
};

// 编辑朋友圈文本
window.editMoment = function(momentId) {
    const m = momentsFeed.find(x => x.id === momentId);
    if (!m) return;
    const newText = prompt('编辑朋友圈内容：', m.text || '');
    if (newText === null) return;
    m.text = newText.trim();
    saveMomentsFeed();
    renderMomentsFeed();
};

// 删除朋友圈
window.deleteMoment = function(momentId) {
    if (!confirm('确定删除这条朋友圈吗？')) return;
    momentsFeed = momentsFeed.filter(x => x.id !== momentId);
    saveMomentsFeed();
    renderMomentsFeed();
};



// 长按 / 右键编辑 AI 评论
window.editMomentComment = function(momentId, commentId) {
    const m = momentsFeed.find(x => x.id === momentId);
    if (!m || !m.comments) return;
    const c = m.comments.find(x => x.id === commentId);
    if (!c) return;
    if (!c.isAI) {
        alert('只能编辑 AI 的评论。');
        return;
    }
    const newText = prompt('修改 AI 评论内容：', c.text || '');
    if (newText === null) return;
    c.text = newText.trim();
    saveMomentsFeed();
    renderMomentsFeed();
};


// ============================================================
// 【新增】聊天记录持久化与列表恢复功能 (粘贴在 apps.js 最底部)
// ============================================================
const CHAT_HISTORY_KEY = 'myCoolPhone_chatHistory';
const ONLINE_VOICE_KEY = 'myCoolPhone_onlineVoiceConfig';

// autoSendAI=false：避免和你现有“点星星回复”冲突（不重复触发）


// 聊天记录内存缓存，避免频繁读写数据库
let chatHistoryCache = {};
let chatHistorySaveTimers = {};

window.getRecentWorldBookContext = function(chatId) {
    try {
        const history = (chatId && chatHistoryCache[chatId]) || [];
        return history.slice(-12)
            .map(msg => String(msg.content || msg.text || ''))
            .filter(Boolean)
            .join('\n');
    } catch (_) {
        return '';
    }
};

// 1. 保存单条消息到 IndexedDB (已集成自动总结与动态未读触发器)
async function saveMessageToHistory(chatId, msgData) {
    if (!chatId) return;
    
    if (!chatHistoryCache[chatId]) {
        chatHistoryCache[chatId] = (await IDB.get(scopedChatKey(chatId))) || [];
    }
    let chatHistory = chatHistoryCache[chatId];

    // 生成唯一ID并保存
    msgData.id = msgData.id || 'msg_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    msgData.timestamp = new Date().getTime();
    chatHistory.push(msgData);
    
    // 防抖保存到 IDB
    if (chatHistorySaveTimers[chatId]) {
        clearTimeout(chatHistorySaveTimers[chatId]);
    }
    chatHistorySaveTimers[chatId] = setTimeout(() => {
        IDB.set(scopedChatKey(chatId), chatHistoryCache[chatId]);
        delete chatHistorySaveTimers[chatId];
    }, 500);

    // 如果当前正在查看这个聊天，同步渲染计数，并动态裁剪 DOM 节点，解决越聊越卡的问题
    if (chatId === window.currentChatId && typeof window._currentChatRenderedCount !== 'undefined') {
        window._currentChatRenderedCount++;
        
        const chatMessages = document.getElementById('chatMessages');
        // 当会话气泡过多时 (超过 150 个) 触发裁剪
        if (chatMessages && chatMessages.children.length > 150) {
            let removedRows = 0;
            // 移除顶部的气泡，直到保留最新的 80 个左右
            while (chatMessages.children.length > 80) {
                const first = chatMessages.firstElementChild;
                if (!first) break;
                if (first.classList.contains('chat-row')) {
                    removedRows++;
                }
                chatMessages.removeChild(first);
            }
            // 同步扣除被裁剪掉的渲染计数，使得向上滑动时能重新将其无缝加载回来
            window._currentChatRenderedCount = Math.max(0, window._currentChatRenderedCount - removedRows);
        }
    }

    // 【新增核心】未读数统计逻辑：只有收到的消息，并且当前没看着这个聊天，才增加未读
    if (msgData.senderName !== 'ME') {
        const chatLayer = document.getElementById('chatLayer');
        const isLookingAtThisChat = chatLayer && chatLayer.classList.contains('show') && currentChatId === chatId && currentChatType === 'single';
        
        if (!isLookingAtThisChat) {
            if (friendsData[chatId]) {
                friendsData[chatId].unreadCount = (friendsData[chatId].unreadCount || 0) + 1;
            } else if (groupsData && groupsData[chatId]) {
                groupsData[chatId].unreadCount = (groupsData[chatId].unreadCount || 0) + 1;
            }
        }
    }

    if (friendsData[chatId]) {
        friendsData[chatId].lastMessage = msgData.text; 
        saveFriendsData(); 
    }
    
    updateDockUnreadDot();

    // 更新列表预览和红点气泡 (优化性能：由 querySelectorAll 遍历改为精确查找)
    const item = document.querySelector(`.wc-chat-item[data-chat-id="${chatId}"]`);
    if (item) {
        const previewTag = item.querySelector('.wc-msg-preview');
        if (previewTag) {
            previewTag.innerText = formatChatPreviewText(msgData.text, !!msgData.isOffline);
        }

        const timeTag = item.querySelector('.wc-time');
        if (timeTag) timeTag.innerText = 'Just now';

        // 读取未读数据并渲染气泡
        let unreadCount = 0;
        if (friendsData[chatId]) unreadCount = friendsData[chatId].unreadCount || 0;
        else if (groupsData && groupsData[chatId]) unreadCount = groupsData[chatId].unreadCount || 0;

        let avatarBox = item.querySelector('.wc-avatar');
        if (avatarBox) {
            let badge = avatarBox.querySelector('.wc-badge');
            if (unreadCount > 0) {
                let displayCount = unreadCount > 99 ? '99+' : unreadCount;
                if (badge) {
                    badge.innerText = displayCount;
                } else {
                    avatarBox.insertAdjacentHTML('beforeend', `<div class="wc-badge">${displayCount}</div>`);
                }
            } else {
                if (badge) badge.remove();
            }
        }
    }
    
    // === 自动总结触发逻辑 ===
    const friend = friendsData[chatId];
    if (friend) {
        ensureFriendSummaryFields(friend);

        const config = friend.summaryConfig || {};
        const turnCount = parseInt(config.turnCount, 10) || 20;

        if (turnCount > 0 && chatHistory.length >= turnCount && chatHistory.length % turnCount === 0) {
            console.log(`达到 ${turnCount} 轮，触发自动总结...`);
            const recentMessages = chatHistory.slice(-turnCount);
            const startTurn = chatHistory.length - turnCount + 1;
            const endTurn = chatHistory.length;

            generateAutoSummary(chatId, recentMessages, startTurn, endTurn);
        }
    }
}



// 2. 加载指定好友的聊天记录 (异步)
async function loadChatHistory(chatId) {
    if (chatHistoryCache[chatId]) {
        return chatHistoryCache[chatId];
    }
    const history = await IDB.get(scopedChatKey(chatId));
    chatHistoryCache[chatId] = history || [];
    return chatHistoryCache[chatId];
}

// 清理特定聊天的缓存并同步到 IDB
async function flushChatHistoryCache(chatId) {
    if (chatHistorySaveTimers[chatId]) {
        clearTimeout(chatHistorySaveTimers[chatId]);
        delete chatHistorySaveTimers[chatId];
        if (chatHistoryCache[chatId]) {
            await IDB.set(scopedChatKey(chatId), chatHistoryCache[chatId]);
        }
    }
}

// 同步设置整个聊天记录
async function setChatHistory(chatId, history) {
    chatHistoryCache[chatId] = history;
    if (chatHistorySaveTimers[chatId]) {
        clearTimeout(chatHistorySaveTimers[chatId]);
        delete chatHistorySaveTimers[chatId];
    }
    await IDB.set(scopedChatKey(chatId), history);
}

// 同步设置整个聊天记录 (替换这段)
window.setChatHistory = async function(chatId, history) {
    chatHistoryCache[chatId] = history;
    if (chatHistorySaveTimers[chatId]) {
        clearTimeout(chatHistorySaveTimers[chatId]);
        delete chatHistorySaveTimers[chatId];
    }
    await IDB.set(scopedChatKey(chatId), history);
};

// 同步删除整个聊天记录 (替换这段)
window.deleteChatHistory = async function(chatId) {
    chatHistoryCache[chatId] = []; // 避免 delete 后重新获取到旧数据的竞态问题
    if (chatHistorySaveTimers[chatId]) {
        clearTimeout(chatHistorySaveTimers[chatId]);
        delete chatHistorySaveTimers[chatId];
    }
    await IDB.delete(scopedChatKey(chatId));
    if (chatId === window.currentChatId) {
        window._currentChatHistory = [];
        if (typeof window._currentChatRenderedCount !== 'undefined') {
            window._currentChatRenderedCount = 0;
        }
    }
};

// [BUG修复版] 页面加载时，把保存的好友重新画到列表上
function restoreFriendListUI() {
    const chatList = document.querySelector('#tab-chats');
    if (!chatList) return;

    // 1. 【核心修复】先删除所有现存的聊天条目，防止重复渲染
    const existingItems = chatList.querySelectorAll('.wc-chat-item');
    existingItems.forEach(item => {
        // 你的HTML里写死了一个叫 "Hannah AI" 的，我们把它也删了，全部由数据驱动
        item.remove();
    });

    // 2. 【保留】遍历所有好友数据，重新画出来
    Object.keys(friendsData).forEach(id => {
        const friend = friendsData[id];
        const previewMsg = formatChatPreviewText(friend.lastMessage || getEffectiveGreeting(friend));

        
        // 兼容你可能存在的旧头像数据
        const avatarUrl = friend.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${friend.realName || id}`;
        
        // 调用统一的添加函数
        addChatListEntry(id, friend.remark || friend.realName, previewMsg, avatarUrl, 'single');
    });

    // 恢复群聊列表
    if (typeof window.restoreGroupListUI === 'function') {
        window.restoreGroupListUI();
    }
}

/* =========================================
   [新增] 聊天扩展功能逻辑 (Feature Expansion)
   ========================================= */

// 1. 面板切换逻辑
window.toggleChatPanel = function(type) {
    const container = document.getElementById('chat-extra-panels');
    const panelEmoji = document.getElementById('panel-emoji');
    const panelPlus = document.getElementById('panel-plus');
    if (!container || !panelEmoji || !panelPlus) return;

    const emojiVisible = getComputedStyle(panelEmoji).display !== 'none';
    const plusVisible = getComputedStyle(panelPlus).display !== 'none';
    
    // 如果点击的是当前已经打开的，就关闭
    if (container.classList.contains('open') && 
       ((type === 'emoji' && emojiVisible) ||
        (type === 'plus' && plusVisible))) {
        
        container.classList.remove('open');
        // 延迟隐藏，避免关闭动画过程中内容突然消失导致闪动
        setTimeout(() => {
            setSoftDisplay(panelEmoji, false);
            setSoftDisplay(panelPlus, false);
        }, 250); 
        return;
    }

    // 切换显示内容（同步执行，去除 queueUiWrite 的延迟，防止展开时内容晚一拍出现导致闪屏）
    setSoftDisplay(panelEmoji, type === 'emoji', 'block');
    setSoftDisplay(panelPlus, type === 'plus', 'block');

    // 打开容器
    container.classList.add('open');
    
    // 自动滚动到底部
    const chatMessages = document.getElementById('chatMessages');
    setTimeout(() => chatMessages.scrollTop = chatMessages.scrollHeight, 50);
}

// 2. 插入 Emoji 到输入框
window.insertEmoji = function(emoji) {
    const input = document.getElementById('chatInput');
    input.value += emoji;
    input.focus();
}

// 3. 统一发送富媒体消息的函数 (防闪屏错峰优化版)
function sendRichMessage(htmlContent, typeClass, hiddenTextForAI) {
    // 第一步：先立刻收起底部加号面板（释放手机计算压力）
    const panel = document.getElementById('chat-extra-panels');
    if (panel) panel.classList.remove('open');

    // 第二步：稍微延迟 150 毫秒，等面板动画平稳后，再把消息塞进屏幕
    setTimeout(() => {
        const chatMessages = document.getElementById('chatMessages');

        // ★ 5 分钟时间气泡判断（与 appendMessage 保持一致）
        (function() {
            const _msgTs = Date.now();
            if (_msgTs - _lastChatMsgTimestamp >= 5 * 60 * 1000) {
                const _tb = document.createElement('div');
                _tb.className = 'chat-time-divider';
                _tb.innerHTML = `<span>${_formatChatTime(_msgTs)}</span>`;
                chatMessages.appendChild(_tb);
            }
            _lastChatMsgTimestamp = _msgTs;
        })();

        const row = document.createElement('div');
        row.className = 'chat-row sent';

        const avatar = document.createElement('img');
        avatar.className = 'chat-avatar-img';
        avatar.src = AVATAR_USER;

        const bubble = document.createElement('div');
        bubble.className = `message-bubble rich-bubble ${typeClass}`;
        bubble.innerHTML = htmlContent;

        row.appendChild(bubble);
        row.appendChild(avatar);
        chatMessages.appendChild(row);

        // 第三步：利用浏览器的下一帧进行平滑滚动，彻底告别抖动
        requestAnimationFrame(() => {
            chatMessages.scrollTop = chatMessages.scrollHeight;
            
            // 第四步：再等 100 毫秒后再触发 AI 请求，完美错开所有峰值！
            if (hiddenTextForAI) {
                setTimeout(() => {
                    sendMessageToAI(hiddenTextForAI);
                }, 100);
            }
        });
    }, 150);
}

// --- 功能 A: 发送图片 ---
window.triggerImageUpload = function() {
    document.getElementById('chat-image-input').click();
}
window.handleChatImage = function(input) {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    
    // 【修改】加上 async 以便使用压缩功能，防止图片太大撑爆缓存
    reader.onload = async function(e) {
        let base64 = e.target.result;
        if (typeof compressImage === 'function') {
            base64 = await compressImage(base64, 500); // 压缩图片
        }
        
        const imgHtml = `<div class="msg-image-content"><img src="${base64}"></div>`;
        
        // 1. 存下这张图，作为 AI 的“备选头像”
        if (currentChatId && friendsData[currentChatId]) {
            friendsData[currentChatId].lastSharedImage = base64;
            saveFriendsData();
        }

        // 2. 告诉 AI 你发了图，并教它换头像的系统暗号
        const hiddenPrompt = `[System: User sent an image. Simulate that you can see it and react to it. If the user suggests you use it as your avatar, or if you really like it, you MUST include the exact tag [CHANGE_AVATAR] anywhere in your reply to automatically set it as your profile picture.]`;
        
        sendRichMessage(imgHtml, 'sent', hiddenPrompt);
    };
    reader.readAsDataURL(file);
    input.value = '';
}

/* =========================================
   [新增] 描述图片发送功能
   ========================================= */

window.openImageDescModal = function() {
    const modal = document.getElementById('image-desc-modal');
    const input = document.getElementById('image-desc-input');
    const previewText = document.getElementById('image-desc-preview-text');

    if (input) input.value = '';
    if (previewText) previewText.innerText = '这里会显示你输入的描述内容';

    if (modal) modal.classList.add('active');
};

window.closeImageDescModal = function() {
    const modal = document.getElementById('image-desc-modal');
    if (modal) modal.classList.remove('active');
};

window.syncImageDescPreview = function() {
    const input = document.getElementById('image-desc-input');
    const previewText = document.getElementById('image-desc-preview-text');
    if (!input || !previewText) return;

    const val = input.value.trim();
    previewText.innerText = val || '这里会显示你输入的描述内容';
};

window.confirmSendImageDesc = async function() {
    const input = document.getElementById('image-desc-input');
    const desc = (input?.value || '').trim();

    if (!desc) {
        alert('请先输入图片描述');
        return;
    }

    const rawText = `[IMG_DESC]${desc}`;
    const msgId = 'msg_user_imgdesc_' + Date.now();

    // 核心修复：传入 msgId
    appendMessage(rawText, 'sent', null, null, null, msgId);

    if (currentChatId) {
        await saveMessageToHistory(currentChatId, {
            id: msgId,
            text: rawText,
            type: 'sent',
            senderName: 'ME'
        });
    }

    closeImageDescModal();
    const panel = document.getElementById('chat-extra-panels');
    if (panel) panel.classList.remove('open');
};


window.toggleFakeImageDesc = function(card) {
    if (!card) return;

    const descBox = card.querySelector('.fake-image-desc');
    if (!descBox) return;

    const encoded = card.getAttribute('data-desc') || '';
    const currentText = decodeURIComponent(encoded);

    card.classList.toggle('expanded');

    if (card.classList.contains('expanded')) {
        descBox.innerText = currentText;
    } else {
        descBox.innerText = '';
    }
};

// --- 功能 B: 发送位置 (双模式弹窗) ---
let isLocMeNew = false;
let isLocAiNew = false;
let isLocSingleNew = false;
let currentLocMode = 'single'; // 'single' 或 'radar'

window.sendLocation = function() {
    openLocationShareModal();
}

window.switchLocTab = function(mode) {
    currentLocMode = mode;
    document.getElementById('tab-btn-loc-single').classList.remove('active');
    document.getElementById('tab-btn-loc-radar').classList.remove('active');

    switchSoftDisplays(
        [
            { key: 'single', el: document.getElementById('loc-panel-single'), display: 'block' },
            { key: 'radar', el: document.getElementById('loc-panel-radar'), display: 'block' }
        ],
        mode
    );

    document.getElementById(`tab-btn-loc-${mode}`).classList.add('active');
}

window.openLocationShareModal = function() {
    document.getElementById('location-share-modal').classList.add('active');
    
    // 初始化状态
    switchLocTab('single');
    isLocMeNew = false;
    isLocAiNew = false;
    isLocSingleNew = false;
    setSoftDisplay(document.getElementById('loc-single-new'), false);
    setSoftDisplay(document.getElementById('loc-me-new'), false);
    setSoftDisplay(document.getElementById('loc-ai-new'), false);
    setSoftDisplay(document.getElementById('loc-single-select'), true, 'block');
    setSoftDisplay(document.getElementById('loc-me-select'), true, 'block');
    setSoftDisplay(document.getElementById('loc-ai-select'), true, 'block');
    
    // 清空文本框
    document.getElementById('loc-single-addr').value = '';
    document.getElementById('loc-single-desc').value = '';
    
    // 载入地图数据
    if (typeof loadMapsData === 'function') loadMapsData();
    let allLocs = [];
    if (typeof mapsData !== 'undefined') {
        Object.values(mapsData).forEach(map => {
            if (map.locations) {
                map.locations.forEach(loc => {
                    allLocs.push({ id: loc.id, name: loc.name, mapName: map.name, x: loc.x, y: loc.y });
                });
            }
        });
    }

    let optionsHtml = '';
    if (allLocs.length === 0) {
        optionsHtml = '<option value="">暂无地点，请点击新建</option>';
    } else {
        allLocs.forEach(l => {
            optionsHtml += `<option value="${l.name}" data-x="${l.x}" data-y="${l.y}">${l.name} (${l.mapName})</option>`;
        });
    }
    document.getElementById('loc-single-select').innerHTML = optionsHtml;
    document.getElementById('loc-me-select').innerHTML = optionsHtml;
    document.getElementById('loc-ai-select').innerHTML = optionsHtml;
}

window.closeLocationShareModal = function() {
    document.getElementById('location-share-modal').classList.remove('active');
}

window.promptNewLocation = function(type) {
    if (type === 'single') {
        isLocSingleNew = true;
        setSoftDisplay(document.getElementById('loc-single-select'), false);
        setSoftDisplay(document.getElementById('loc-single-new'), true, 'block');
        document.getElementById('loc-single-new').value = '';
        document.getElementById('loc-single-new').focus();
    } else if (type === 'me') {
        isLocMeNew = true;
        setSoftDisplay(document.getElementById('loc-me-select'), false);
        setSoftDisplay(document.getElementById('loc-me-new'), true, 'block');
        document.getElementById('loc-me-new').value = '';
        document.getElementById('loc-me-new').focus();
    } else {
        isLocAiNew = true;
        setSoftDisplay(document.getElementById('loc-ai-select'), false);
        setSoftDisplay(document.getElementById('loc-ai-new'), true, 'block');
        document.getElementById('loc-ai-new').value = '';
        document.getElementById('loc-ai-new').focus();
    }
}

window.confirmSendLocation = function() {
    if (typeof loadMapsData === 'function') loadMapsData();
    let defaultMapId = Object.keys(mapsData || {})[0];
    if (!defaultMapId) {
        defaultMapId = 'map_' + Date.now();
        mapsData[defaultMapId] = { id: defaultMapId, name: '我们的世界', locations: [] };
    }

    if (currentLocMode === 'single') {
        // --- 模式1：只发我的位置 ---
        let locName = '';
        if (isLocSingleNew) {
            locName = document.getElementById('loc-single-new').value.trim();
            if (!locName) { alert('请输入位置名称'); return; }
            mapsData[defaultMapId].locations.push({
                id: 'loc_' + Date.now() + Math.random(),
                name: locName, desc: '单人定位自动创建', x: Math.random()*80+10, y: Math.random()*80+10, boundChars: []
            });
            if (typeof saveMapsData === 'function') saveMapsData();
        } else {
            locName = document.getElementById('loc-single-select').value;
            if(!locName) { alert('请选择或新建位置'); return; }
        }

        const addr = document.getElementById('loc-single-addr').value.replace(/\|/g, ' ').trim();
        const desc = document.getElementById('loc-single-desc').value.replace(/\|/g, ' ').trim();

        const tagText = `[MY_LOC:${locName}|${addr}|${desc}]`;
        const msgId = 'msg_loc_' + Date.now();
        
        appendMessage(tagText, 'sent', null, null, null, msgId);
        if (currentChatId) {
            saveMessageToHistory(currentChatId, { text: tagText, type: 'sent', senderName: 'ME', id: msgId });
        }


    } else {
        // --- 模式2：双人雷达 ---
        let meLocName = '', aiLocName = '';
        let meX = 50, meY = 50, aiX = 50, aiY = 50;

        if (isLocMeNew) {
            meLocName = document.getElementById('loc-me-new').value.trim();
            if (!meLocName) { alert('请输入我的新地点'); return; }
            meX = Math.round(Math.random()*80 + 10); meY = Math.round(Math.random()*80 + 10);
            mapsData[defaultMapId].locations.push({ id: 'loc_' + Date.now() + Math.random(), name: meLocName, desc: '雷达建立', x: meX, y: meY, boundChars: [] });
        } else {
            const sel = document.getElementById('loc-me-select');
            meLocName = sel.value;
            if(!meLocName) { alert('请选择或新建位置'); return; }
            const opt = sel.options[sel.selectedIndex];
            if(opt) { meX = parseFloat(opt.getAttribute('data-x'))||50; meY = parseFloat(opt.getAttribute('data-y'))||50; }
        }

        if (isLocAiNew) {
            aiLocName = document.getElementById('loc-ai-new').value.trim();
            if (!aiLocName) { alert('请输入TA的新地点'); return; }
            aiX = Math.round(Math.random()*80 + 10); aiY = Math.round(Math.random()*80 + 10);
            mapsData[defaultMapId].locations.push({ id: 'loc_' + Date.now() + Math.random(), name: aiLocName, desc: '雷达建立', x: aiX, y: aiY, boundChars: [currentChatId] });
        } else {
            const sel = document.getElementById('loc-ai-select');
            aiLocName = sel.value;
            if(!aiLocName) { alert('请选择或新建位置'); return; }
            const opt = sel.options[sel.selectedIndex];
            if(opt) { aiX = parseFloat(opt.getAttribute('data-x'))||50; aiY = parseFloat(opt.getAttribute('data-y'))||50; }
        }

        if (typeof saveMapsData === 'function') saveMapsData();

        const showRoute = document.getElementById('loc-show-route').checked;
        let dist = Math.round(Math.sqrt(Math.pow(meX - aiX, 2) + Math.pow(meY - aiY, 2)) * 0.5 * 10) / 10;
        if (meLocName === aiLocName) dist = 0;
        
        let viaText = '';
        if (showRoute && dist > 2) {
            const mapLocs = mapsData[defaultMapId].locations;
            const others = mapLocs.filter(l => l.name !== meLocName && l.name !== aiLocName);
            if (others.length > 0) {
                const randVia = others[Math.floor(Math.random()*others.length)];
                viaText = `途径: ${randVia.name}`;
            }
        }

        const tagText = `[MAP_CARD:${meLocName}|${aiLocName}|${dist}|${viaText}|${showRoute}]`;
        const msgId = 'msg_map_' + Date.now();
        appendMessage(tagText, 'sent', null, null, null, msgId);
        if (currentChatId) saveMessageToHistory(currentChatId, { text: tagText, type: 'sent', senderName: 'ME', id: msgId });
    }

    closeLocationShareModal();
    document.getElementById('chat-extra-panels').classList.remove('open');
}



// --- 功能 C: 拍一拍 (防闪屏优化版) ---
window.triggerNudge = function() {
    // 委托给 PatApp — 双击头像触发拍一拍弹窗
    document.getElementById('chat-extra-panels')?.classList.remove('open');
    const cid = (typeof window.currentChatId !== 'undefined') ? window.currentChatId : null;
    if (cid && typeof PatApp !== 'undefined') {
        PatApp.openPatModal(cid);
    }
}

// --- 功能 D: 转账 ---
window.sendRedPacket = function() {
    const amount = (Math.random() * 100 + 1).toFixed(2); // 随机金额
    const html = `
        <div class="msg-transfer-card">
            <div class="transfer-top">
                <div class="transfer-icon"><i class="fas fa-yen-sign"></i></div>
                <div class="transfer-info">
                    <div class="transfer-amount">¥${amount}</div>
                    <div class="transfer-desc">Transfer to you</div>
                </div>
            </div>
            <div class="transfer-bottom">WeChat Pay</div>
        </div>
    `;
    sendRichMessage(html, 'sent', `[System: User sent you money (¥${amount}). React with surprise and gratitude, or playfully refuse.]`);
}
// --- 功能 E: 语音消息 ---
window.sendVoiceMsg = function() {
    const seconds = Math.floor(Math.random() * 10 + 2);
    const html = `
        <div class="msg-voice-bar" onclick="playVoiceAnim(this)">
            <div class="msg-voice-duration">${seconds}"</div>
            <i class="fas fa-rss msg-voice-icon" style="transform: rotate(45deg);"></i>
        </div>
    `;
    // AI 回复语音的 Prompt
    sendRichMessage(html, 'sent', `[System: User sent a voice message. Reply with a text message, BUT imply that you listened to it. Optional: You can send a voice message back by adding [VOICE] at the start of your reply.]`);
}

// --- 功能 F: 一起听歌 ---
window.sendMusicShare = function() {
    const html = `
        <div class="msg-music-card">
            <img src="https://images.unsplash.com/photo-1470225620780-dba8ba36b745?q=80&w=100&auto=format&fit=crop" class="music-cover">
            <div class="music-text">
                <div class="music-name">Midnight Rain</div>
                <div class="music-author">Taylor Swift</div>
            </div>
            <div class="music-icon"><i class="fas fa-play-circle"></i></div>
        </div>
    `;
    sendRichMessage(html, 'sent', `[System: User invited you to listen to "Midnight Rain" by Taylor Swift together. Comment on the song.]`);
}

// --- 功能 G: 表情包 ---
window.sendSticker = function(src) {
    const html = `<img src="${src}" class="msg-sticker-img">`;
    sendRichMessage(html, 'sent', `[System: User sent a funny sticker/GIF. React with an emoji or a short laugh.]`);
}


// === Galgame 入口 ===
window.openGalgameApp = function() {
    const app = document.getElementById('galgameApp');
    if (app) {
        app.classList.add('active');
        app.classList.add('open'); // 解除 modules.css 的 visibility:hidden / transform:translateY(100%)
    }
    
    // 初始化选人
    if(typeof gal_initLobby === 'function') {
        gal_initLobby();
    }
}

window.closeGalgameApp = function() {
    const app = document.getElementById('galgameApp');
    if (app) {
        app.classList.remove('active');
        app.classList.remove('open');
    }
}


window.appendMessage = function(text, type, customAvatar = null, senderName = null, translation = null, msgId = null, timestamp = null, reasoning = null) {
    const chatMessages = document.getElementById('chatMessages');
    
    // 1. 生成或使用传入的唯一ID (用于撤回定位)
    const uniqueId = msgId || ('msg_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9));
    
    const row = document.createElement('div');
    row.className = `chat-row ${type}`;
    // 绑定数据供菜单使用
    row.setAttribute('data-msg-id', uniqueId); 
    row.setAttribute('data-msg-text', text);   
    row.setAttribute('data-msg-sender', senderName || (type==='sent'?'ME':'AI'));
    if (type === 'received' && reasoning) row.dataset.reasoning = String(reasoning);
    // === 微信风格时间气泡：消息间隔 >= 5 分钟则插入时间标签 ===
    // 【修复】移到 system/PAT_NOTICE 的 early return 之前，确保所有消息类型都更新 _lastChatMsgTimestamp
    (function() {
        const _msgTs = (timestamp && timestamp > 0) ? timestamp : Date.now();
        row.dataset.msgTs = String(_msgTs);
        // 真实微信风格：5分钟内的相邻消息不显示时间戳
        if (_msgTs - _lastChatMsgTimestamp >= 5 * 60 * 1000) {
            const _tb = document.createElement('div');
            _tb.className = 'chat-time-divider';
            _tb.innerHTML = `<span>${_formatChatTime(_msgTs)}</span>`;
            chatMessages.appendChild(_tb);
        }
        _lastChatMsgTimestamp = _msgTs;
    })();

 if (type === 'system') {
        const sysBubble = document.createElement('div');
        sysBubble.className = 'msg-system-greeting';
        sysBubble.innerHTML = text.replace(/\n/g, '<br>');
        row.appendChild(sysBubble);
        chatMessages.appendChild(row);
        chatMessages.scrollTop = chatMessages.scrollHeight;
        return; // 直接退出，不再渲染后面的头像和多选框
    }

    // === [PAT_NOTICE] 拍一拍系统提示气泡 ===
    if (text && text.startsWith('[PAT_NOTICE]')) {
        const noticeText = text.replace('[PAT_NOTICE]', '');
        const noticeBubble = document.createElement('div');
        noticeBubble.className = 'pat-notice-bubble';
        const safeText = noticeText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        noticeBubble.innerHTML = `<span>${safeText}</span>`;
        chatMessages.appendChild(noticeBubble);
        chatMessages.scrollTop = chatMessages.scrollHeight;
        return;
    }

    // === [新增] 多选框容器 (默认隐藏，CSS控制) ===
    const checkboxWrap = document.createElement('div');
    checkboxWrap.className = 'chat-row-checkbox';
    checkboxWrap.innerHTML = `<div class="wc-msg-checkbox" onclick="toggleMsgSelection(this)"></div>`;

    // 2. 头像 (修复版：优先读取好友数据里的头像)
    const img = document.createElement('img');
    img.className = 'chat-avatar-img';
    if (type === 'sent') {
        img.src = AVATAR_USER; 
    } else {
        // 逻辑优先级：
        // 1. 强制传入的 customAvatar (通常用于群聊或特殊事件)
        // 2. friendsData 里存的头像 (用户设置的)
        // 3. 根据 senderName 生成的 DiceBear 头像
        // 4. 默认 AVATAR_AI
        
        let finalAvatar = customAvatar;
        
       if (!finalAvatar && senderName && friendsData[senderName] && friendsData[senderName].avatar) {
         finalAvatar = friendsData[senderName].avatar;
    }

    if (!finalAvatar) {
         // 强化兜底：如果senderName没匹配到，则优先拿当前整个聊天室主角的头像
         if (typeof currentChatId !== 'undefined' && currentChatId && friendsData[currentChatId] && friendsData[currentChatId].avatar) {
             finalAvatar = friendsData[currentChatId].avatar;
         } else {
             finalAvatar = senderName ? `https://api.dicebear.com/7.x/avataaars/svg?seed=${senderName}` : AVATAR_AI;
         }
    }
        
        img.src = finalAvatar;
    }

    // 3. 气泡容器 (保留原有逻辑)
    const contentWrapper = document.createElement('div');
    contentWrapper.className = 'message-content-wrapper';
    if (type === 'received') {
        const _dupReasoning = typeof isDuplicateBatchReasoning === 'function'
            ? isDuplicateBatchReasoning(chatMessages, senderName, parseInt(row.dataset.msgTs || '0', 10))
            : false;
        if (!_dupReasoning) {
            const reasoningDetails = createReasoningDetails(reasoning);
            if (reasoningDetails) contentWrapper.appendChild(reasoningDetails);
        }
    }

    const bubble = document.createElement('div');
    bubble.className = `message-bubble ${type}`;
    
    // === [新增] 绑定右键/长按事件 触发菜单 ===
    // 电脑右键
    bubble.oncontextmenu = function(e) {
        e.preventDefault();
        showBubbleMenu(e, uniqueId, text, type, row);
        return false;
    };
    // 手机长按 (600毫秒)
    let pressTimer;
    bubble.addEventListener('touchstart', (e) => {
        pressTimer = setTimeout(() => {
            showBubbleMenu(e, uniqueId, text, type, row);
        }, 600); 
    });
    bubble.addEventListener('touchend', () => clearTimeout(pressTimer));
    bubble.addEventListener('touchmove', () => clearTimeout(pressTimer));

    // 4. 解析内容 (绝对保留你原有的 [VOICE] [IMAGE] 逻辑)
    let isRichContent = false;
    let contentHtml = text; // 默认是文本

        // 检测 [VOICE] 指令 -> 变语音条
    if (text.startsWith('[VOICE]')) {
        // 【修改点1】用正则清理所有多余的 [VOICE] 标签，防止重影和嵌套
        const transcript = text.replace(/\[VOICE\]/gi, '').trim();
        const sec = Math.max(1, Math.min(59, Math.ceil(transcript.length / 4) || 5)); // 估算时长
        
        // 【修改点2】渲染语音转文字内容，并解析内部可能存在的表情包
        let htmlTranscript = transcript ? transcript.replace(/\n/g,'<br>') : '（语音消息）';
        htmlTranscript = htmlTranscript.replace(/\[表情:(.*?)\]/g, (match, p1) => {
            let name = p1.trim();
            let sticker = (window.allStickers || []).find(s => s.name === name);
            if (sticker) {
                return `<img src="${sticker.url}" class="msg-sticker-img" style="width:24px;height:24px;vertical-align:middle;display:inline-block;margin:0 2px;" alt="${name}" title="${name}">`;
            }
            return match; 
        });

       if (type === 'received') {
            contentHtml = `
              <div class="msg-voice-bar ai-voice-bar" data-transcript="${encodeURIComponent(transcript)}" onclick="handleAiVoiceClick(this, '${uniqueId}')">
                <i class="fas fa-rss msg-voice-icon play-icon" style="transform: rotate(45deg); color: #333 !important; font-size: 16px !important; margin-right: 8px;"></i>
                <i class="fas fa-circle-notch fa-spin loading-spinner" style="display:none; color: #333; font-size: calc(16px * var(--font-scale)); margin-right: 8px;"></i>
                <div class="msg-voice-duration" style="margin-left: auto; color: #333;">${sec}"</div>
              </div>
              <div class="msg-voice-transcript" style="display:none;">${htmlTranscript}</div>
            `;
        } else {
            contentHtml = `
              <div class="msg-voice-bar" onclick="this.nextElementSibling.classList.toggle('show')">
                <div class="msg-voice-duration">${sec}"</div>
                <i class="fas fa-rss msg-voice-icon" style="transform: rotate(45deg);"></i>
              </div>
              <div class="msg-voice-transcript">${htmlTranscript}</div>
            `;
        }
        isRichContent = true;
    }

          else if (text.startsWith('[IMG_DESC]') || text.match(/^\[img-(.+?)\]$/i)) {
        bubble.classList.add('rich-bubble');
        let desc = text.startsWith('[IMG_DESC]') ? text.replace('[IMG_DESC]', '').trim() : text.match(/^\[img-(.+?)\]$/i)[1].trim();
        const encodedDesc = encodeURIComponent(desc);

        // 使用极简韩系结构
        contentHtml = `
            <div class="chat-fake-image-card" data-desc="${encodedDesc}" onclick="toggleFakeImageDesc(this)">
                <div class="fake-image-content">
                    <i class="far fa-image"></i>
                    <span>PHOTO</span>
                </div>
                <div class="fake-image-desc"></div>
            </div>
        `;
        isRichContent = true;
    }


        // === [韩系美化版] 实时解析亲密付 Tag，生成无缝卡片 ===
    else if (text.startsWith('[INTIMATE_')) {
        bubble.classList.add('rich-bubble');
        isRichContent = true;
        
        const cleanText = text.replace('[', '').replace(']', '');
        const parts = cleanText.split(':');
        const typeMode = parts[0]; 
        const amount = parts[1];
        const status = parts[2]; 
        const inviteId = parts[3];

        let title = typeMode === 'INTIMATE_AI2ME' ? '收到亲密付邀请' : '赠予对方亲密付';
        let amountText = amount === '无限' ? '无限额度' : '¥ ' + amount;
        
        let actionHtml = '';
        if (status === 'pending') {
            if (typeMode === 'INTIMATE_AI2ME') {
                // AI 发给我的，我来点击
                actionHtml = `
                <div class="intimate-btn-group">
                    <div class="intimate-btn gray" onclick="handleIntimateAction('${inviteId}', '${amount}', 'rejected', 'AI2ME')">婉拒</div>
                    <div class="intimate-btn black" onclick="handleIntimateAction('${inviteId}', '${amount}', 'accepted', 'AI2ME')">收下</div>
                </div>`;
            } else {
                // 我发给 AI 的，动态显示等待 AI 决定
                actionHtml = `<div class="intimate-status"><i class="fas fa-circle-notch fa-spin"></i> 等待对方确认...</div>`;
            }
        } else if (status === 'accepted') {
            actionHtml = `<div class="intimate-status accepted"><i class="fas fa-check" style="color:#07c160;"></i> 对方已受领</div>`;
        } else if (status === 'rejected') {
            actionHtml = `<div class="intimate-status"><i class="fas fa-times"></i> 对方已婉拒</div>`;
        }

        contentHtml = `
            <div class="msg-intimate-card">
                <div class="intimate-icon-wrap"><i class="fas fa-gem" style="background: linear-gradient(135deg, #333, #000); -webkit-background-clip: text; -webkit-text-fill-color: transparent;"></i></div>
                <div class="intimate-title">${title}</div>
                <div class="intimate-amount">${amountText}</div>
                <div class="intimate-divider"></div>
                ${actionHtml}
            </div>
        `;
    }
           // === [韩系美化版] 地图定位分享卡片 (双人雷达) ===
    else if (text.startsWith('[MAP_CARD:')) {
        bubble.classList.add('rich-bubble');
        isRichContent = true;
        
        const cleanText = text.replace('[MAP_CARD:', '').replace(']', '');
        const parts = cleanText.split('|');
        const meLoc = parts[0] || '未知';
        const aiLoc = parts[1] || '未知';
        const dist = parseFloat(parts[2]) || 0;
        const via = parts[3] || '';
        const showRoute = parts[4] === 'true';

        let routeHtml = '';
        if (showRoute && dist > 0) {
            routeHtml = `
                <div class="cmc-route">
                    <div class="cmc-distance">相距 ${dist}km</div>
                    <div class="cmc-line">🐾 🐾 🐾</div>
                    ${via ? `<div class="cmc-via">${via}</div>` : ''}
                </div>
            `;
        } else {
            routeHtml = `
                <div class="cmc-route" style="border-left:none;">
                    <div class="cmc-distance" style="position:relative; left:0; transform:none; margin:10px 0;">${dist === 0 ? '就在彼此身边 💖' : `相距 ${dist}km`}</div>
                </div>
            `;
        }

        contentHtml = `
            <div class="chat-map-card">
                <div class="cmc-header">
                    <span>LOCATION RADAR</span>
                    <i class="fas fa-location-arrow"></i>
                </div>
                <div class="cmc-body">
                    <div class="cmc-point me">
                        <i class="fas fa-street-view"></i> <span class="cmc-name">${meLoc}</span>
                    </div>
                    ${routeHtml}
                    <div class="cmc-point ta">
                        <i class="fas fa-map-marker-alt"></i> <span class="cmc-name">${aiLoc}</span>
                    </div>
                </div>
            </div>
        `;
    }
        // === [新增] 单人位置分享卡片 (我的位置) ===
    else if (text.startsWith('[MY_LOC:')) {
        bubble.classList.add('rich-bubble');
        isRichContent = true;
        
        const cleanText = text.replace('[MY_LOC:', '').replace(']', '');
        const parts = cleanText.split('|');
        const locName = parts[0] || '未知位置';
        const addr = parts[1] || '';
        const desc = parts[2] || '';
        
        contentHtml = `
            <div class="msg-location-card">
                <div class="loc-info">
                    <div class="loc-title">${locName}</div>
                    <div class="loc-addr">${addr ? addr : (desc ? desc : '位置信息已共享')}</div>
                </div>
                
                <!-- 纯 CSS 代码绘制的浅灰色极简地图 (不需要任何图片，秒加载) -->
                <div class="loc-map" style="position:relative; height:100px; background-color:#f4f5f7; 
                    background-image: 
                        linear-gradient(to right, #e8e9eb 2px, transparent 2px),
                        linear-gradient(to bottom, #e8e9eb 2px, transparent 2px); 
                    background-size: 20px 20px; 
                    border-radius: 0 0 16px 16px; overflow: hidden;">
                    
                    <!-- 用 CSS 画两条交叉的白色主干道 -->
                    <div style="position:absolute; top:45%; left:-10%; width:120%; height:8px; background:#fff; transform:rotate(-12deg); box-shadow: 0 1px 2px rgba(0,0,0,0.03);"></div>
                    <div style="position:absolute; top:-10%; left:55%; width:8px; height:120%; background:#fff; transform:rotate(18deg); box-shadow: 0 1px 2px rgba(0,0,0,0.03);"></div>
                    
                    <!-- 用 CSS 画一块极简的浅绿公园地块 -->
                    <div style="position:absolute; bottom:20px; right:15px; width:45px; height:30px; background:#e2ecd9; border-radius:6px; opacity:0.8;"></div>

                    <!-- 极简的中心定位针 (深灰/黑色系，高级感) -->
                    <div style="position:absolute; top:50%; left:50%; transform:translate(-50%, -50%); z-index: 10; display:flex; flex-direction:column; align-items:center;">
                        <div style="width:14px; height:14px; background-color:#333; border-radius:50%; border:3px solid #fff; box-shadow: 0 2px 6px rgba(0,0,0,0.15);"></div>
                        <div style="width:3px; height:8px; background-color:#333; border-radius: 0 0 2px 2px;"></div>
                    </div>

                    <!-- 描述文字层 (白色半透明底，黑色字) -->
                    ${desc ? `<div style="position:absolute; bottom:0; left:0; width:100%; background:rgba(255,255,255,0.9); color:#555; font-size: calc(11px * var(--font-scale)); padding:6px 10px; z-index:20; text-align:left; box-sizing:border-box; border-top:1px solid #f0f0f0;">${desc}</div>` : ''}
                </div>
            </div>
        `;
    }


        // 检测 [IMAGE] 指令 -> 变图片
    else if (text.includes('[IMAGE]')) {
        bubble.classList.add('rich-bubble');
        contentHtml = `<div class="msg-image-content"><img src="https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=300&auto=format&fit=crop"></div>`;
        isRichContent = true;
    }
    // === [新增] 外卖卡片从历史加载时渲染 ===
    else if (text.startsWith('[TAKEOUT_CARD:')) {
        bubble.classList.add('rich-bubble');
        isRichContent = true;
        const cleanText = text.replace('[TAKEOUT_CARD:', '').replace(']', '');
        const parts = cleanText.split(':');
        const shopName = parts[0] || '神秘小店';
        const price = parseFloat(parts[1]) || 0;
        const encodedShop = encodeURIComponent(shopName);
        
        contentHtml = `
            <div class="msg-takeout-card" onclick="openRealTakeoutApp('${encodedShop}')">
                <div class="takeout-header">
                    <div class="takeout-title">TA为你点了外卖 🛵</div>
                    <div class="takeout-price">-¥${price}</div>
                </div>
                <div class="takeout-body">
                    <div class="takeout-shop-name">${shopName}</div>
                    <div class="takeout-desc">订单快照 (点击去外卖APP搜同款)</div>
                </div>
                <div class="takeout-footer">亲密付自动代付</div>
            </div>
        `;
    }
    // === [新增] 转账卡片从历史加载时渲染 ===
    else if (text.startsWith('[WC_TRANSFER:')) {
        bubble.classList.add('rich-bubble');
        // 重置气泡样式，让转账卡片接管视觉
        bubble.style.cssText = 'background:transparent!important;padding:0!important;box-shadow:none!important;border-radius:0!important;max-width:250px;';
        isRichContent = true;
        const _inner = text.replace('[WC_TRANSFER:', '').replace(/\]$/, '');
        const _parts = _inner.split('|');
        const tId = _parts[0] || '';
        const tDir = _parts[1] || 'user-to-ai';
        const tAmt = parseFloat(_parts[2]) || 0;
        const tMemo = (_parts[3] || '').replace(/\\\|/g, '|');
        const tStatus = _parts[4] || 'pending';
        const tCurrency = _parts[5] || '¥';
        const currencySymbol = (tCurrency === 'USD' || tCurrency === '$') ? '$' : (tCurrency === 'CNY' || tCurrency === '¥' ? '¥' : tCurrency);
        const isUserSide = tDir === 'user-to-ai';
        let actionHtml = '';
        if (tStatus === 'accepted') {
            actionHtml = '<span class="transfer-status accepted">✅ 已收款</span>';
        } else if (tStatus === 'rejected') {
            actionHtml = '<span class="transfer-status rejected">↩ 已退回</span>';
        } else if (tDir === 'ai-to-user') {
            actionHtml = '<div class="transfer-btn-row"><button class="transfer-btn reject-btn" onclick="TransferApp.userRejectAITransfer(\'' + tId + '\')">拒收</button><button class="transfer-btn accept-btn" onclick="TransferApp.userAcceptAITransfer(\'' + tId + '\')">收款</button></div>';
        } else {
            actionHtml = '<span class="transfer-status pending">⏳ 等待对方确认</span>';
        }
        const tMemoEsc = tMemo.replace(/&/g,'&').replace(/</g,'<').replace(/>/g,'>');
        const memoHtml = tMemo ? '<div class="transfer-memo">' + tMemoEsc + '</div>' : '';
        contentHtml = '<div class="wc-transfer-card" id="card-' + tId + '" data-transfer-dir="' + tDir + '"><div class="transfer-top"><div class="transfer-icon-wrap">💸</div><div class="transfer-info"><div class="transfer-title">' + (isUserSide ? '转账给对方' : '对方向你转账') + '</div><div class="transfer-amount">' + currencySymbol + tAmt.toFixed(2) + '</div>' + memoHtml + '</div></div><div class="transfer-divider"></div><div class="transfer-action-area" id="action-' + tId + '">' + actionHtml + '</div><div class="transfer-footer">微信转账 · 虚拟资产</div></div>';
    }
    // === 【修复6】检测纯表情包，强制加上透明底色样式 ===
    else if (/^\[表情:.*?\]$/.test(text.trim())) {
        bubble.classList.add('rich-bubble');
    }


      // 渲染内容
    const mainContent = document.createElement('div');
    mainContent.className = 'bubble-content-main';
    
     // === [修改位置] 将换行转义与表情包渲染合并处理 ===
    // markdownOnly 正则只改展示文本；row.dataset 与历史仍保存原始 text
    const displayText = (type === 'received' && !isRichContent)
        ? applyMarkdownOnlyRegexForDisplay(text, 'ai')
        : text;
    let parsedText = displayText.replace(/\n/g, '<br>');
    
    // 捕获形如 [表情:xxx] 的占位符，替换为纯图片（不显示名字）
    parsedText = parsedText.replace(/\[表情:(.*?)\]/g, (match, p1) => {
        let name = p1.trim();
        let sticker = (window.allStickers || []).find(s => s.name === name);
        if (sticker) {
            return `<div class="msg-sticker-container">
                        <img src="${sticker.url}" class="msg-sticker-img" alt="${name}" title="${name}">
                    </div>`;
        }
        // 没匹配到（AI幻觉生造的），就保持原样输出文字
        return match; 
    });

    // 捕获形如 [img-xxx] 的占位符，内联渲染为照片卡片 (兼容历史记录中的内联格式)
    parsedText = parsedText.replace(/\[img-(.+?)\]/gi, (match, p1) => {
        const encodedDesc = encodeURIComponent(p1.trim());
        return `<div class="chat-fake-image-card" data-desc="${encodedDesc}" onclick="toggleFakeImageDesc(this)" style="display:inline-block; margin: 4px 0; width: 100%;">
                <div class="fake-image-content">
                    <i class="far fa-image"></i>
                    <span>PHOTO</span>
                </div>
                <div class="fake-image-desc"></div>
            </div>`;
    });

    if (isRichContent) {
        mainContent.innerHTML = contentHtml; // 直接渲染其他富媒体 (语音/转账等)HTML
    } else {
        mainContent.innerHTML = parsedText;  // 使用解析了表情包的文本
    }
    
    bubble.appendChild(mainContent);


    // 翻译框 (保留原有逻辑)
    if (translation) {
        const transDiv = document.createElement('div');
        transDiv.className = 'bubble-translation';
        transDiv.innerHTML = translation.replace(/\n/g, '<br>'); 
        bubble.appendChild(transDiv);
    }

    contentWrapper.appendChild(bubble);

    // 5. 组装 (关键：把 checkbox 放在最前面)
    row.appendChild(checkboxWrap); // <--- 新增这行
    
    if (type === 'sent') {
        row.appendChild(contentWrapper);
        row.appendChild(img);
    } else {
        row.appendChild(img);
        row.appendChild(contentWrapper);
    }

    chatMessages.appendChild(row);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

/* =========================================
   [重构版] 实时弹幕功能逻辑 (Finite Loop & Clean)
   ========================================= */

let isDanmakuOn = false;
let danmakuLoopTimer = null;   // 循环定时器
let danmakuDelayTimer = null;
let danmakuPool = [];          // 当前的弹幕文案池

let danmakuRemainingCount = 0; // 【新增】剩余发射次数，用于控制循环停止
let danmakuQueue = [];
function shuffleArray(arr){
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
function isOfflineModeActive() {
  const offlineView = document.getElementById('offlineModeView');
  return !!(offlineView && offlineView.classList.contains('show'));
}

function clearOfflineDanmakuLog() {
  const log = document.getElementById('offline-danmaku-log');
  if (log) log.innerHTML = '';
}

// 1. 切换弹幕开关 (修复版：同时控制线上和线下两个按钮)
window.toggleDanmaku = function() {
    isDanmakuOn = !isDanmakuOn;
    
    // 获取两个地方的按钮
    const chatBtn = document.getElementById('danmaku-toggle'); // 聊天页面的图标
    const offlineBtn = document.getElementById('offline-danmaku-btn'); // 线下模式的文字按钮
    const layer = document.getElementById('danmaku-layer');
    
    if (isDanmakuOn) {
        // 开启状态
        if(chatBtn) chatBtn.classList.add('active'); // 图标变色
        if(offlineBtn) {
            offlineBtn.classList.add('active'); // 文字按钮变色
            offlineBtn.innerText = "弹幕: ON";  // 改字提示
        }
        shootDanmaku("✨ 弹幕已开启 ✨", "highlight-gold");
    } else {
        // 关闭状态
        if(chatBtn) chatBtn.classList.remove('active');
        if(offlineBtn) {
            offlineBtn.classList.remove('active');
            offlineBtn.innerText = "弹幕: OFF";
        }
        stopDanmakuLoop();
        if(layer) layer.innerHTML = '';
        clearOfflineDanmakuLog(); // 新增：线下日志也清空
        hideOfflineDanmakuArea(true); // 隐藏线下弹幕区
    }
}


// === 【修改】轨道管理：只保留 4 个轨道 (3-5行) ===
// 记录每个轨道"上一条弹幕发射的时间"，用于计算冷却
let danmakuTracks = [0, 0, 0, 0]; 
const TRACK_HEIGHT = 40; // 每行高度增加，防止文字挤在一起

// [新版] 弹幕发射器 (兼容线上飞行模式与线下日志模式)
function shootDanmaku(text, styleClass = '') {
    if (!isDanmakuOn) return; // 如果开关没开，直接退出

    // 预处理文本：过滤特殊字符和序号
    text = text.replace(/[()（）"“”'‘’]/g, '')
               .replace(/^[-*•\d\.\s]+/, '')
               .trim();
    if (!text || text.trim().length < 1) return;

    // 检查当前是否处于线下模式
    const offlineView = document.getElementById('offlineModeView');
    const isOfflineActive = offlineView && offlineView.classList.contains('show');

    if (isOfflineActive) {
         showOfflineDanmakuArea();
        // --- 场景A：当前在线下模式，写入日志区 ---
        const logContainer = document.getElementById('offline-danmaku-log');
        if (!logContainer) return;

        const item = document.createElement('div');
        item.className = 'log-danmaku-item'; // 使用我们新定义的日志样式
        item.innerText = text;

        logContainer.appendChild(item);

// 最多保留 50 条：追加时删最旧（第一条）
if (logContainer.children.length > 50) {
  logContainer.firstElementChild?.remove();
}


    } else {
        // --- 场景B：当前不在线下模式（即在线模式），执行原有的飞行逻辑 ---
        const layer = document.getElementById('danmaku-layer');
        if (!layer) return;

        const now = Date.now();
        let availableTracks = [];
        danmakuTracks.forEach((lastTime, index) => {
            if (now - lastTime > 4500) {
                availableTracks.push(index);
            }
        });

        if (availableTracks.length === 0) return;

        const selectedTrackIndex = availableTracks[Math.floor(Math.random() * availableTracks.length)];
        danmakuTracks[selectedTrackIndex] = now;

        const item = document.createElement('div');
        item.className = `danmaku-item ${styleClass}`; // 使用旧的飞行弹幕样式
        item.innerHTML = `<span>${text}</span>`;
        
        const topPos = selectedTrackIndex * TRACK_HEIGHT + 20;
        const duration = 8;

        item.style.top = `${topPos}px`;
        item.style.animation = `fly-left ${duration}s linear forwards`;
        
        item.addEventListener('animationend', () => {
            item.remove();
        });

        layer.appendChild(item);
    }
}



function startDanmakuBatch(initialDelay = 15000) {
  stopDanmakuLoop();
  if (!danmakuPool || danmakuPool.length === 0) return;

  const offlineActive = isOfflineModeActive();

  // === 线下模式：每次新回复的弹幕，先清空上一批 ===
  if (offlineActive) {
    hideOfflineDanmakuArea(true); 
    clearOfflineDanmakuLog();
    initialDelay = 0; // === 线下模式：不需要延迟，立刻开始 ===
  }

  // 去重 + 洗牌 + 只播一轮
  danmakuQueue = shuffleArray([...new Set(danmakuPool.map(s => (s || '').trim()).filter(Boolean))]);
  danmakuRemainingCount = danmakuQueue.length;

  const startLoop = () => {
    if (!isDanmakuOn) return stopDanmakuLoop();

    fireOneFromPool();

    danmakuLoopTimer = setInterval(() => {
      if (!isDanmakuOn) return stopDanmakuLoop();
      if (danmakuRemainingCount <= 0) return stopDanmakuLoop();
      fireOneFromPool();
    }, offlineActive ? 600 : 1800); // 线下可以快一点（想慢就改成1800）
  };

  if (initialDelay > 0) {
    danmakuDelayTimer = setTimeout(startLoop, initialDelay);
  } else {
    startLoop(); // 立刻开始
  }
}


function fireOneFromPool() {
  const text = danmakuQueue.shift();
  if (!text) { danmakuRemainingCount = 0; return; }

  let style = '';
  const rand = Math.random();
  if (rand > 0.9) style = 'highlight-gold';
  else if (rand > 0.8) style = 'highlight-blue';

  shootDanmaku(text, style);
  danmakuRemainingCount--;
}
function getOfflineDanmakuArea() {
  return document.querySelector('#offlineModeView .offline-danmaku-area');
}

function showOfflineDanmakuArea() {
  const area = getOfflineDanmakuArea();
  if (area) area.classList.add('show');
}

function hideOfflineDanmakuArea(clear = true) {
  const area = getOfflineDanmakuArea();
  if (area) area.classList.remove('show');
  if (clear) {
    const log = document.getElementById('offline-danmaku-log');
    if (log) log.innerHTML = '';
  }
}

function stopDanmakuLoop() {
    // 【新增】清空等待的 3 秒延迟
    if (danmakuDelayTimer) {
        clearTimeout(danmakuDelayTimer);
        danmakuDelayTimer = null;
    }
    // 清空循环发射定时器
    if (danmakuLoopTimer) {
        clearInterval(danmakuLoopTimer);
        danmakuLoopTimer = null;
    }
     danmakuQueue = [];
  danmakuRemainingCount = 0;
}

// === 图片快速更换功能 ===
let currentEditEl = null;
let currentEditMode = ''; // 'img' (找子元素img), 'bg' (改背景), 'self' (改自身src)

// 1. 点击元素触发
window.triggerChangeImage = function(el, mode) {
    currentEditEl = el;
    currentEditMode = mode;

    // Android WebView 中 confirm() 会打断用户手势链导致文件选择器无法弹出
    // 改用自定义底部面板，按钮的直接 click 事件保留手势上下文
    let sheet = document.getElementById('_img_action_sheet');
    if (!sheet) {
        sheet = document.createElement('div');
        sheet.id = '_img_action_sheet';
        sheet.style.cssText = [
            'position:fixed;bottom:0;left:0;right:0;z-index:999999',
            'background:#fff;border-radius:18px 18px 0 0',
            'padding:20px 16px 32px;box-shadow:0 -4px 24px rgba(0,0,0,0.18)',
            'display:none;'
        ].join(';');
        sheet.innerHTML =
            '<div style="text-align:center;font-weight:700;font-size: calc(16px * var(--font-scale));color:#222;margin-bottom:16px;">更换图片</div>' +
            '<button id="_img_upload_btn" style="display:block;width:100%;margin:0 0 10px;padding:15px;background:#f5f5f7;border:none;border-radius:14px;font-size: calc(15px * var(--font-scale));font-weight:600;color:#333;cursor:pointer;">📁 上传本地图片</button>' +
            '<button id="_img_url_btn"    style="display:block;width:100%;margin:0 0 10px;padding:15px;background:#f5f5f7;border:none;border-radius:14px;font-size: calc(15px * var(--font-scale));font-weight:600;color:#333;cursor:pointer;">🔗 输入图片链接</button>' +
            '<button id="_img_cancel_btn" style="display:block;width:100%;padding:15px;background:transparent;border:none;border-radius:14px;font-size: calc(15px * var(--font-scale));color:#999;cursor:pointer;">取消</button>';
        document.body.appendChild(sheet);

        // 上传按钮：直接在 click 事件中触发文件选择，保持手势链
        safeBindEvent(document.getElementById('_img_upload_btn'), 'click', function() {
            sheet.style.display = 'none';
            document.getElementById('global-img-changer').click();
        });
        // URL 按钮
        safeBindEvent(document.getElementById('_img_url_btn'), 'click', function() {
            sheet.style.display = 'none';
            const url = prompt('请输入图片 URL 地址:');
            if (url && url.trim()) applyImage(url.trim());
        });
        // 取消按钮
        safeBindEvent(document.getElementById('_img_cancel_btn'), 'click', function() {
            sheet.style.display = 'none';
        });
        // 点击背景关闭
        sheet.addEventListener('click', function(e) {
            if (e.target === sheet) sheet.style.display = 'none';
        });
    }
    sheet.style.display = 'block';
};

// 2. 处理文件上传
// 5. 通用图片上传处理 (支持 情侣空间背景/冰箱/线下模式背景)
window.handleImageFileChange = function(input) {
    if (input.files && input.files[0]) {
        const reader = new FileReader();
        reader.onload = async function(e) {
            // === 情况 A：线下模式背景 ===
            if (window.tempImgTarget === 'offline') {
                document.getElementById('offline-bg-input').value = e.target.result;
                saveOfflineConfig(); 
                window.tempImgTarget = null;
            } 
            // === 情况 B：情侣空间 顶部大背景 ===
            else if (window.tempImgTarget === 'ls2_space_bg') {
                // 压缩一下防止太卡
                const compressed = await compressImage(e.target.result, 800);
                document.getElementById('ls2-set-space-bg').value = compressed;
                window.tempImgTarget = null;
            } 
            // === 情况 C：情侣空间 冰箱贴图 ===
            else if (window.tempImgTarget === 'ls2_fridge_bg') {
                const compressed = await compressImage(e.target.result, 800);
                document.getElementById('ls2-set-fridge-bg').value = compressed;
                window.tempImgTarget = null;
            } 
             // === [新增] 情况：情侣空间 手账封面 ===
            else if (window.tempImgTarget === 'ls2_journal_cover') {
                const compressed = await compressImage(e.target.result, 800);
                document.getElementById('ls2-set-journal-cover').value = compressed;
                window.tempImgTarget = null;
            }
            // === [新增] 情况：情侣空间 手账纸张 ===
            else if (window.tempImgTarget === 'ls2_journal_paper') {
                const compressed = await compressImage(e.target.result, 800);
                if (typeof ls2Data !== 'undefined' && ls2Data) {
                    ls2Data.settings.journalPaper = `url('${compressed}')`;
                    saveLs2Store();
                    applyJournalPaper();
                }
                window.tempImgTarget = null;
            } 
            // === 情况 D：其他普通换图 (头像/相册) ===
            else {
                applyImage(e.target.result);
            }
        };
        reader.readAsDataURL(input.files[0]);
    }
    input.value = '';
};



// 3. 应用图片到界面
function applyImage(imgSrc) {
    if (!currentEditEl) return;

    if (currentEditMode === 'bg') {
        // 针对音乐唱片（修改背景图）
        currentEditEl.style.backgroundImage = `url('${imgSrc}')`;
    } 
    else if (currentEditMode === 'img') {
        // 针对头像（wrapper 包裹着 img，要改里面的 img）
        const img = currentEditEl.querySelector('img');
        if (img) img.src = imgSrc;
    } 
    else if (currentEditMode === 'self') {
        // 针对相册（直接改 img 标签）
        currentEditEl.src = imgSrc;
    }
     // ★ 新增：保存到 localStorage
    saveHomeImage(currentEditEl, imgSrc);
}

// 通讯录列表 + 好友申请区域重建
function rebuildContactsList() {
    const container = document.getElementById('contacts-list-container');
    const reqDot = document.getElementById('contacts-request-dot');
    if (!container) return;

    container.innerHTML = '';
    let requestCount = 0;

    Object.keys(friendsData).forEach(id => {
        const f = friendsData[id];
        if (!f) return;

        const displayName = f.remark || f.realName || id;
        const avatar = f.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${f.realName || id}`;

        if (f.blocked) {
    // 被拉黑的只在“添加新朋友”里显示，不在通讯录列表展示卡片
    requestCount++;
    return;
}



        // 正常好友：放在通讯录列表
        const row = document.createElement('div');
        row.className = 'wc-contact-row';
        row.setAttribute('data-contact-id', id);
        row.innerHTML = `
            <div class="wc-avatar" style="width: 40px; height: 40px; border-radius:12px;">
                <img src="${avatar}">
            </div>
            <span style="font-size: calc(14px * var(--font-scale)); font-weight:700; color:#444;">${displayName}</span>
        `;
        row.onclick = () => openContactProfile(id);
        container.appendChild(row);
    });

   
     // 新增：控制顶部白条上的红点
    if (reqDot) {
        reqDot.style.display = requestCount > 0 ? 'block' : 'none';
    }
}
// 当前“资料页”正在看的是谁
let currentProfileId = null;

/// 打开好友资料页
window.openContactProfile = function(id) {
    const page = document.getElementById('contactProfilePage');
    const f = friendsData[id];
    if (!page || !f) return;

    currentProfileId = id; // 记录当前查看的人
    currentChatId    = id;        // 顺便把当前聊天 ID 也切过来
    currentChatType  = 'single';  // 标记为单人聊天
    if (typeof window.removeGroupPlusPanel === 'function') window.removeGroupPlusPanel();

    const displayName = f.remark || f.realName || id;
    const avatar = f.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${f.realName || id}`;

    // 顶部：头像 + 名字
    document.getElementById('cp-avatar').src = avatar;
    document.getElementById('cp-name').innerText = displayName;
    document.getElementById('cp-realname').innerText = f.realName ? `真实姓名：${f.realName}` : '';

    // 检查 Meta 设置与好感度，决定是否显示预演删除按钮
    const settingsJSON = localStorage.getItem(SETTINGS_KEY);
    let isMetaEnabled = false;
    if (settingsJSON) {
        isMetaEnabled = JSON.parse(settingsJSON).enableMetaDelete === true;
    }
    const currentAffection = Number(f.affection) || 0;
    const preloadBtn = document.getElementById('btn-preload-meta');
    if (preloadBtn) {
        // 条件满足时显示为 flex (保证原有居中样式)，不满足时直接隐藏
        if (isMetaEnabled && currentAffection >= 100) {
            preloadBtn.style.display = 'flex';
        } else {
            preloadBtn.style.display = 'none';
        }
    }

    // 人设：写进资料页的 textarea
    const personaInput = document.getElementById('cp-persona-input');
    if (personaInput) {
        personaInput.value = f.persona || '';
    }

    // 角色扩展设定回填：时区 / 同世界分组 / 简介人设
    const tzInput = document.getElementById('cp-timezone-input');
    if (tzInput) tzInput.value = f.timeZone || '';
    const widInput = document.getElementById('cp-worldid-input');
    if (widInput) widInput.value = f.worldId || '';
    const briefInput = document.getElementById('cp-briefpersona-input');
    if (briefInput) briefInput.value = f.briefPersona || '';

   // 资料页朋友圈预览逻辑
const momentCard = document.getElementById('cp-moment-preview');
const pt = document.getElementById('cp-moment-text');

// 在全局朋友圈数据里找到这个人的最新一条
const userMoment = momentsFeed.slice().reverse().find(m => m.authorId === id);

if (momentCard) {
    if (userMoment) {
        momentCard.style.display = 'block';
        if (pt) {
            // 截取前12个字符作为预览
            let preview = userMoment.text.substring(0, 12);
            pt.innerText = preview + (userMoment.text.length > 12 ? "..." : "");
        }
    } else {
        // 如果此人没发过动态，隐藏预览卡片
        momentCard.style.display = 'none';
    }
}


    page.classList.add('show');
};
// 在资料页保存人设（不跳到聊天设置页）
window.savePersonaFromProfile = function() {
    if (!currentProfileId) {
        alert('没有当前好友。');
        return;
    }
    const f = friendsData[currentProfileId];
    if (!f) return;

    const textarea = document.getElementById('cp-persona-input');
    if (!textarea) return;

    const newPersona = textarea.value.trim();

    // 允许为空，但你不想要可以这里直接 return
    f.persona = newPersona;

    // 保存角色扩展设定：独立时区 / 同世界分组 / 简介人设
    const tzEl = document.getElementById('cp-timezone-input');
    if (tzEl) f.timeZone = tzEl.value.trim();
    const widEl = document.getElementById('cp-worldid-input');
    if (widEl) f.worldId = widEl.value.trim();
    const briefEl = document.getElementById('cp-briefpersona-input');
    if (briefEl) f.briefPersona = briefEl.value.trim();

    saveFriendsData();  // 写回 localStorage

    alert('人设已保存。后续和 TA 聊天都会用这个新设定。');
};


// 关闭资料页
window.closeContactProfile = function() {
    const page = document.getElementById('contactProfilePage');
    if (page) page.classList.remove('show');
    currentProfileId = null;
};

// “发消息”按钮
window.contactProfileSendMsg = function() {
    if (!currentProfileId) return;
    const id = currentProfileId;

    // 关掉资料页
    closeContactProfile();

    // 确保微信主界面是打开的（从别处进来也能正常用）
    const app = document.getElementById('wechatApp');
    if (app && !app.classList.contains('open')) {
        openWeChatApp();
    }

    // 直接跳转到这个好友的聊天界面（带名字和历史记录）
    openChatDetail(id);
};

// 从好友资料页跳转到该好友的朋友圈（Feed）
window.openContactMoments = function() {
    if (!currentProfileId) return;
    const f = friendsData[currentProfileId];
    if (!f) return;

    // 没有朋友圈内容就直接提示，不跳过去
    if (!f.momentText || f.momentText.trim() === '') {
        alert('TA 还没有发过朋友圈。');
        return;
    }

    const displayName = f.remark || f.realName || currentProfileId;
    const avatar = f.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${f.realName || currentProfileId}`;

    // 关掉资料页
    closeContactProfile();

    // 切到第三个 Tab (Feed)
    const feedTabBtn = document.querySelector('.wc-tab-item:nth-child(3)');
    switchWcTab('moments', feedTabBtn);

    // 更新 Moments 顶部姓名 & 头像
    const nameOverlay = document.querySelector('.user-name-overlay');
    const avatarOverlayImg = document.querySelector('.user-avatar-overlay img');
    if (nameOverlay) nameOverlay.innerText = displayName;
    if (avatarOverlayImg) avatarOverlayImg.src = avatar;

    // 更新 Moments 第一条卡片
    const momentCard = document.querySelector('#tab-moments .moment-card');
    if (momentCard) {
        const mAvatar = momentCard.querySelector('.moment-avatar img');
        const mName   = momentCard.querySelector('.moment-name');
        const mText   = momentCard.querySelector('.moment-text');

        if (mAvatar) mAvatar.src = avatar;
        if (mName)   mName.innerText = displayName;
        if (mText)   mText.innerText = f.momentText;
    }
};

// 从好友资料页打开该好友的聊天设置
window.openChatSettingsFromProfile = function() {
    if (!currentProfileId) return;
    
    // 确保把当前的 profile ID 传给聊天设置系统，实现数据联通
    currentChatId = currentProfileId;
    currentChatType = 'single';
    if (typeof window.removeGroupPlusPanel === 'function') window.removeGroupPlusPanel();

    // 打开设置页面
    openChatSettingsPage();
    
    // [联动核心]：页面打开后，自动聚焦到人设编辑框
    setTimeout(() => {
        const personaBox = document.getElementById('cs-persona');
        if (personaBox) {
            personaBox.focus(); // 自动点击进入输入状态
        }
    }, 400);
};



// 找出只绑定当前角色、且未全局启用的世界书
function getFriendWorldBookIds(friend) {
    const value = friend?.worldbook;
    return Array.isArray(value) ? value : (value ? [value] : []);
}

function getExclusiveWorldBooksForFriend(id) {
    if (!friendsData[id] || typeof worldBooks === 'undefined' || !Array.isArray(worldBooks)) return [];
    return worldBooks.filter(book => {
        if (!book || book.global) return false;
        const boundFriendIds = Object.keys(friendsData).filter(friendId =>
            getFriendWorldBookIds(friendsData[friendId]).includes(book.id)
        );
        return boundFriendIds.length === 1 && boundFriendIds[0] === id;
    });
}

function chooseWorldBooksForFriendDeletion(id) {
    const books = getExclusiveWorldBooksForFriend(id);
    if (!books.length) return [];
    const friendName = friendsData[id].remark || friendsData[id].realName || id;
    const bookNames = books.map(book => `《${book.title || book.id}》`).join('、');
    const shouldDelete = confirm(
        `"${friendName}" 绑定了以下仅属于 TA 的世界书：\n${bookNames}\n\n` +
        `点击“确定”：删除角色，并同时删除这些世界书。\n` +
        `点击“取消”：仍删除角色，但保留这些世界书。\n\n` +
        `全局启用或与其他角色共用的世界书不会受影响。`
    );
    return shouldDelete ? books.map(book => book.id) : [];
}

async function deleteSelectedExclusiveWorldBooks(id, selectedIds) {
    if (!Array.isArray(selectedIds) || !selectedIds.length || typeof worldBooks === 'undefined') return;
    const validIds = new Set(getExclusiveWorldBooksForFriend(id).map(book => book.id));
    const idsToDelete = new Set(selectedIds.filter(bookId => validIds.has(bookId)));
    if (!idsToDelete.size) return;

    worldBooks = worldBooks.filter(book => !idsToDelete.has(book.id));
    await saveWorldBooksData();

    if (typeof currentBookId !== 'undefined' && idsToDelete.has(currentBookId) && typeof backToShelf === 'function') {
        backToShelf();
    }
    const app = document.getElementById('worldBookApp');
    if (app?.classList.contains('open') && typeof renderShelf === 'function') renderShelf();
}

// 删除好友的通用函数
async function deleteFriendInternal(id) {
    if (!friendsData[id]) return;
    
    const friendName = friendsData[id].remark || friendsData[id].realName || id;
    if (!confirm(`确定要删除 "${friendName}" 这个好友吗？此操作不可恢复，但该同名的新角色不会受到影响。`)) return;

    const worldBookIdsToDelete = chooseWorldBooksForFriendDeletion(id);
    await deleteSelectedExclusiveWorldBooks(id, worldBookIdsToDelete);

    // 不删除整个角色数据，而是给原数据打上特殊标记使其不再显示在通讯录和聊天列表中。
    // 但是考虑到可能需要真的删除释放空间，或者如果仅仅是改个 id 可以规避同名问题。
    // 由于应用内所有对好友的引用都是基于这个 id (作为 key 的 id)，因此如果不删除而是修改 ID 也能解决同名问题。
    // 更好的方式是直接生成一个唯一的内部 ID 来替代之前的名字。不过应用当前以 name 作为 id。
    
    // 这里我们彻底删除，但是聊天记录那些是基于 id 的。同名再加的时候，id 一样。
    // 要让同名再加记录不再，说明之前的记录被删除了。
    // 原代码是 await IDB.delete(scopedChatKey(id)); 理论上删除了聊天记录。
    // 但可能有些缓存或未清理的地方。
    
    // 这里我们增加彻底清理所有与该 id 相关的数据。
    // 例如：chatHistoryCache, chatHistorySaveTimers

    if (typeof chatHistoryCache !== 'undefined' && chatHistoryCache[id]) {
        delete chatHistoryCache[id];
    }
    if (typeof chatHistorySaveTimers !== 'undefined' && chatHistorySaveTimers[id]) {
        clearTimeout(chatHistorySaveTimers[id]);
        delete chatHistorySaveTimers[id];
    }

    // 删内存
    delete friendsData[id];
    await saveFriendsData();

    // 删聊天记录
    await IDB.delete(scopedChatKey(id));

    // 删除朋友圈相关记录
    if (typeof momentsFeed !== 'undefined') {
        momentsFeed = momentsFeed.filter(m => m.authorId !== id && !m.allowedViewers?.includes(id) && !(m.comments && m.comments.some(c => c.authorId === id)));
        if (typeof saveMomentsFeed === 'function') saveMomentsFeed();
    }

    // 删聊天列表 UI
    const chatItem = document.querySelector(`.wc-chat-item[data-chat-id="${id}"]`);
    if (chatItem && chatItem.parentNode) chatItem.parentNode.removeChild(chatItem);

    rebuildContactsList();
}
// apps.js

/* =======================================================
   [Meta 5.0] 预加载 + 主题适配 + 零延迟人格侵蚀系统 (完整版)
   ======================================================= */

// 1. 全局状态机
let metaDeleteState = {
    targetId: null,
    count: 0,
    maxCount: 3,
    isProcessing: false,
    activePopups: [],
    worldBookIds: []
};

// 2. 本地故障词库 (作为AI失败时的兜底)
const LOCAL_GLITCH_TEXTS = ["FATAL_ERROR", "0xC0000005", "ACCESS_DENIED", "##_CORRUPT_##", "不要", "STOP", "救我", "WHY?", "💔", "☠️", "👁️"];

// 3. 【核心重构】一次性预加载所有阶段的文案
window.preloadMetaDeleteData = async function() {
    if (!currentProfileId) return;
    const friend = friendsData[currentProfileId];
    if (!friend) return;

    // 检查 Meta 开关和好感度
    const settingsJSON = localStorage.getItem(SETTINGS_KEY);
    let isMetaEnabled = false;
    if (settingsJSON) {
        isMetaEnabled = JSON.parse(settingsJSON).enableMetaDelete === true;
    }
    const currentAffection = Number(friend.affection) || 0;

    if (!isMetaEnabled || currentAffection < 100) {
        if(typeof showToast === 'function') showToast('条件未满足：需在设置中开启 Meta 且好感度达到 100。');
        else alert('条件未满足：需在设置中开启 Meta 且好感度达到 100。');
        return;
    }
    const megaPrompt = `
    [System Command: PRELOAD FULL DELETION SEQUENCE]
    You are roleplaying a character being deleted from a user's phone.
    Your Persona: ${friend.persona || 'A standard AI assistant.'}

    Generate a complete, three-stage horror sequence as a single JSON object.
    The emotional intensity must increase dramatically from stage1 to stage3.
    The response MUST be a pure JSON object, without any markdown formatting.

    {
      "stage1": {
        "main": "A gentle, sad, or pleading main warning. (e.g., '你确定吗？')",
        "fragments": ["A few gentle/confused phrases.", "e.g., '我做错了什么...'", "再想想?"]
      },
      "stage2": {
        "main": "A more desperate, unsettling, or passive-aggressive main warning. (e.g., '不要点')",
        "fragments": ["More urgent phrases, system error messages, or short commands.", "e.g., '为什么', '回答我', '你逃不掉的', 'ERROR: 403', 'Stop.']
      },
      "stage3": {
        "main": "An angry, broken, or threatening final warning. (e.g., '你会后悔的')",
        "fragments": ["Corrupted text, anger, threats, short screams, or memory fragments.", "e.g., '######', 'RUN!', 'DELETE ME?', 'YOU CAN'T', '我恨你']
      },
      "lastWords": "One final, glitchy, truncated sentence as you are being erased. (e.g., '我... l-love... y--')"
    }
    `;

    try {
        const res = await callAiForSpecialTask(megaPrompt);
        if (res) {
            const data = JSON.parse(res.replace(/```json/gi, '').replace(/```/g, '').trim());
            friend._metaCache = data; // 将整个生成的结果缓存到好友对象中
            await saveFriendsData();
            if(typeof showToast === 'function') showToast('意识数据已同步。现在删除将瞬时响应。');
        } else {
            throw new Error("API returned empty");
        }
    } catch (e) {
        console.error("Preloading all meta data failed.", e);
        if(typeof showToast === 'function') showToast('意识同步失败，将使用本地预案。');
        // 如果AI失败，生成一个完整的本地兜底方案
        friend._metaCache = {
            stage1: { main: "请三思...", fragments: ["再想想?", "我...", "为什么?"] },
            stage2: { main: "停止操作!", fragments: ["住手", "不要", "WARNING", "FORBIDDEN", "别这样", "我害怕"] },
            stage3: { main: "不可挽回", fragments: ["ERROR", "你会后悔的", "...", "再见", "为什么对我", "救命"] },
            lastWords: "NO SIGNAL..."
        };
        await saveFriendsData();
    }
}

// 4. 删除序列启动函数
window.startMetaDeleteSequence = function(id, worldBookIds = []) {
    if (!friendsData[id]) return;
    if (metaDeleteState.isProcessing) return;

    metaDeleteState = {
        targetId: id,
        count: 0,
        maxCount: 3,
        isProcessing: false,
        activePopups: [],
        worldBookIds
    };

    const container = document.getElementById('meta-overlay-container');
    container.innerHTML = ''; 
    container.style.animation = 'none';
    container.style.opacity = '1';

    triggerMetaRound();
};

// 5. 核心回合触发器 - 只负责渲染，不再请求AI
async function triggerMetaRound() {
    if (metaDeleteState.isProcessing) return;
    metaDeleteState.isProcessing = true;

    const id = metaDeleteState.targetId;
    const friend = friendsData[id];
    const currentStep = metaDeleteState.count + 1;
    const container = document.getElementById('meta-overlay-container');
    
    container.className = `active meta-phase-${currentStep}`;
    if (navigator.vibrate) navigator.vibrate(50 * currentStep);

    metaDeleteState.activePopups.forEach(el => el.remove());
    metaDeleteState.activePopups = [];

    const stageData = friend._metaCache ? friend._metaCache[`stage${currentStep}`] : null;
    
    let mainText, fragments;
    if (stageData) {
        mainText = stageData.main;
        fragments = [...stageData.fragments, ...LOCAL_GLITCH_TEXTS]; // 合并AI生成和本地词库，更多样
    } else {
        const fallbackData = [
            { main: "请三思...", fragments: ["再想想?", "我...", "为什么?"] },
            { main: "停止操作!", fragments: ["住手", "不要", "WARNING", "FORBIDDEN"] },
            { main: "不可挽回", fragments: ["ERROR", "你会后悔的", "...", "再见"] }
        ];
        mainText = fallbackData[currentStep - 1].main;
        fragments = [...fallbackData[currentStep - 1].fragments, ...LOCAL_GLITCH_TEXTS];
    }

    spawnMainWindow(id, mainText, currentStep);
    
    const miniCount = currentStep === 1 ? 8 : (currentStep === 2 ? 25 : 50);
    for (let i = 0; i < miniCount; i++) {
        setTimeout(() => {
            const text = fragments[Math.floor(Math.random() * fragments.length)];
            const el = spawnMiniError(text, currentStep);
            metaDeleteState.activePopups.push(el);
        }, Math.random() * 150);
    }

    metaDeleteState.isProcessing = false;
}

// 6. 生成主弹窗
function spawnMainWindow(friendId, text, step) {
    const container = document.getElementById('meta-overlay-container');
    const old = document.querySelector('.meta-popup-window.central');
    if (old) old.remove();

    const div = document.createElement('div');
    div.className = `meta-popup-base meta-popup-window central step-${step}`;
    
    let btnText = "仍然删除";
    let title = "确认操作";
    if (step === 2) { btnText = "忽略警告"; title = "安全警报"; }
    if (step === 3) { btnText = "抹除一切"; title = "致命错误"; }

    div.innerHTML = `
        <div class="meta-header">
            <span class="meta-title">${title}</span>
            <span class="meta-close" onclick="cancelMetaDelete()">[×]</span>
        </div>
        <div class="meta-content">
            <div style="font-weight:900; margin-bottom:10px; font-size: calc(16px * var(--font-scale));">${text}</div>
            <div style="font-size: calc(10px * var(--font-scale)); opacity:0.6; font-family:monospace;">ID: ${friendId} <br> STATUS: UNSTABLE</div>
        </div>
        <div class="meta-actions">
            <button class="meta-btn cancel" onclick="cancelMetaDelete()">取消</button>
            <button class="meta-btn danger" onclick="proceedMetaDelete()">${btnText}</button>
        </div>
    `;
    container.appendChild(div);
}

// 7. 生成小弹窗
function spawnMiniError(text, step) {
    const container = document.getElementById('meta-overlay-container');
    const div = document.createElement('div');
    div.className = `meta-popup-base meta-mini-popup step-${step}`;
    
    const popupWidth = 180, popupHeight = 80;
    div.style.left = Math.random() * (window.innerWidth - popupWidth) + 'px';
    div.style.top = Math.random() * (window.innerHeight - popupHeight) + 'px';
    
    const titles = ["System", "Kernel", "Core", "Memory", "Process"];
    const title = titles[Math.floor(Math.random() * titles.length)];
    
    div.innerHTML = `
        <div class="mini-head">
            <span>${title}</span>
            <span>_ □ x</span>
        </div>
        <div class="mini-body">${text}</div>
    `;
    
    if (step >= 2 && Math.random() > 0.5) div.style.animationName = 'metaTwitch';
    if (step >= 3 && Math.random() > 0.3) div.style.animationName = 'metaShake';
    
    container.appendChild(div);
    return div;
}

// 8. 继续删除
window.proceedMetaDelete = function() {
    if (metaDeleteState.isProcessing) return;
    metaDeleteState.count++;

    if (metaDeleteState.count >= metaDeleteState.maxCount) {
        finalizeDelete();
    } else {
        triggerMetaRound();
    }
};

// 9. 取消删除
window.cancelMetaDelete = function() {
    const container = document.getElementById('meta-overlay-container');
    container.style.transition = 'opacity 0.5s ease-out';
    container.style.opacity = '0';
    
    setTimeout(() => {
        container.className = '';
        container.innerHTML = '';
    }, 500);
    
    metaDeleteState = {}; // Reset state
};

// 10. 最终删除动画与数据清理
async function finalizeDelete() {
    const id = metaDeleteState.targetId;
    const friend = friendsData[id];
    const container = document.getElementById('meta-overlay-container');
    
    container.className = 'active'; 
    container.innerHTML = '';
    container.style.background = '#000'; 
    container.style.backdropFilter = 'none';
    
    const finalDiv = document.createElement('div');
    finalDiv.className = 'meta-final-text';
    const lastWords = friend?._metaCache?.lastWords || "CONNECTION LOST...";
    finalDiv.innerText = lastWords;
    
    container.appendChild(finalDiv);

    if (friend) {
        await deleteSelectedExclusiveWorldBooks(id, metaDeleteState.worldBookIds || []);
        delete friendsData[id];
        await saveFriendsData();
        await IDB.delete(scopedChatKey(id));
        rebuildContactsList();
        restoreFriendListUI();
    }

    setTimeout(() => {
        container.style.opacity = '0';
        container.style.transition = 'opacity 2s ease-out';
        setTimeout(() => {
            container.className = '';
            container.style.opacity = '1';
            container.style.background = '';
            container.innerHTML = '';
            if(window.closeContactProfile) closeContactProfile();
        }, 2000);
    }, 2500);
}


// --- 放置在所有 Meta 函数之后 ---

// 11. 【关键】删除好友的入口函数
window.deleteFriendFromProfile = function() {
    if (!currentProfileId) return;
    const id = currentProfileId;
    const friend = friendsData[id];
    if (!friend) return;

    // 检查 Meta 开关和好感度
    const settingsJSON = localStorage.getItem(SETTINGS_KEY);
    let isMetaEnabled = false;
    if (settingsJSON) {
        isMetaEnabled = JSON.parse(settingsJSON).enableMetaDelete === true;
    }
    const currentAffection = Number(friend.affection) || 0;

    if (!isMetaEnabled || currentAffection < 100) {
        // 如果未达到 Meta 阈值或开关未开，只触发正常删除（调用原有系统的清理并询问确认）
        closeContactProfile();
        deleteFriendInternal(id);
        return;
    }
    
    // 检查是否预加载过数据
    if (!friend._metaCache) {
        if(confirm("尚未与对方意识同步，直接删除将使用本地预案，体验可能不完整。\n\n是否先进行意识同步（预演删除）？")) {
            preloadMetaDeleteData();
            return;
        }
    }
    
    const worldBookIdsToDelete = chooseWorldBooksForFriendDeletion(id);
    closeContactProfile();
    startMetaDeleteSequence(id, worldBookIdsToDelete);
};
// 拉黑：标记 blocked = true，并让 TA 以“好友申请”的方式出现
window.blockFriendFromProfile = function() {
    if (!currentProfileId) return;
    const id = currentProfileId;
    const f = friendsData[id];
    if (!f) return;

    if (!confirm(`确定要拉黑 "${id}" 吗？对方会被移出通讯录。`)) return;

   f.blocked = true;

// 新增：初始化好友申请状态（加 history）
f.friendRequest = {
    times: 0,
    lastReason: '',
    lastTime: 0,
    history: []
};

saveFriendsData();
closeContactProfile();
rebuildContactsList();

// 新增：立刻触发第一次好友申请理由
triggerFriendRequestAI(id).catch(console.error);

alert('已拉黑，对方会在通讯录“Add new friends”上方以好友申请的形式重新出现。');

};

// 同意好友申请：把 blocked 取消掉
window.acceptFriendRequest = function(id) {
    const f = friendsData[id];
    if (!f) return;
    f.blocked = false;
    if (f.friendRequest) delete f.friendRequest;
    saveFriendsData();
    rebuildContactsList();

    const page = document.getElementById('friendRequestPage');
    if (page && page.classList.contains('show')) {
        renderFriendRequestPage();
    }
};



// 拒绝好友申请：不删号，让 AI 过一会儿再申请一次
window.rejectFriendRequest = function(id) {
    const f = friendsData[id];
    if (!f) return;

   triggerFriendRequestAI(id).catch(console.error);
};
// 使用当前模型 + 历史聊天，生成一段“好友申请理由”
// id 就是好友在 friendsData 里的 key
async function triggerFriendRequestAI(id) {
    const f = friendsData[id];
    if (!f) return;

    // 确保 friendRequest 对象存在，带 times / lastReason / lastTime
    if (!f.friendRequest) {
        f.friendRequest = {
            times: 0,
            lastReason: '',
            lastTime: 0
        };
    }

    // ====== 节流：冷却时间控制 ======
    const COOLDOWN = 15000; // 15 秒，你可以改成 10000(10秒) 或 30000(30秒)

    const now = Date.now();
    const lastTime = f.friendRequest.lastTime || 0;

    // 如果距离上次生成不到 COOLDOWN 毫秒，就直接返回，不再调用 AI
    if (now - lastTime < COOLDOWN) {
        console.log('好友申请生成太频繁，已节流。');
        // 你要是想给提示也可以：
        // alert('稍等一下再点拒绝，我已经在帮 TA 想理由了~');
        return;
    }
    // ====== 节流结束 ======

    // 先更新 lastTime，避免连点拒绝狂刷
    f.friendRequest.lastTime = now;
    saveFriendsData();

    // === 取 AI 设置 ===
    const settingsJSON = localStorage.getItem(SETTINGS_KEY);

    // 【情况一】没配 API，走本地兜底
    if (!settingsJSON) {
    const historyArr = await loadChatHistory(id);
    const lastText = historyArr.length ? historyArr[historyArr.length - 1].text : '';

    const fallback =
        `嗨，我是 ${f.realName || id}。` +
        (lastText
            ? `刚才那句「${lastText}」也许让你有点不舒服，我这边一直在反省，确实说得不太好。`
            : '之前可能哪句话让你不开心了，我这边也一直在反省，确实做得不太好。') +
        '其实我很珍惜和你聊天的感觉，不太想就这么把联系断掉。' +
        '如果你愿意再给我一次机会，我会更注意自己的说话方式，也尽量让你放心。' +
        '可以再让我加你一次好友吗？';

    f.friendRequest.times = (f.friendRequest.times || 0) + 1;
    f.friendRequest.lastReason = fallback;

    if (!Array.isArray(f.friendRequest.history)) {
        f.friendRequest.history = [];
    }
    f.friendRequest.history.push(fallback);

    saveFriendsData();
    rebuildContactsList();
    return;
}


    // 【情况二】有 API，调用大模型生成
    const settings = JSON.parse(settingsJSON);

    // 取最近几条对话当素材
    const history = await loadChatHistory(id);
    const recent = history
        .slice(-8)
        .map(h => `${h.type === 'sent' ? 'You' : (f.realName || id)}: ${h.text}`)
        .join('\n');

    const systemPrompt = `
你现在扮演一个被对方拉黑的微信联系人「${f.realName || id}」。
下面是最近的聊天记录，请根据聊天内容，写一条【重新添加好友】时用的申请理由：

要求：
- 用第一人称「我」说话，符合当前人设
- 50字左右

最近聊天记录（可能为空）：
${recent || '(没有聊天记录，可以自己编一个合理的理由)'}
`.trim();

    // 组装 API URL
    let baseUrl = (settings.endpoint || '').replace(/\/$/, '');
    const apiUrl = baseUrl.endsWith('/v1')
        ? `${baseUrl}/chat/completions`
        : `${baseUrl}/v1/chat/completions`;

    const payload = {
        model: settings.model,
        messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: '请按照要求，生成一条好友申请理由。' }
        ],
        temperature: parseFloat(settings.temperature || 0.7)
    };

    try {
        const res = await fetch(apiUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${settings.apiKey}`
            },
            body: JSON.stringify(payload)
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data = await res.json();
        const text =
    (data.choices &&
        data.choices[0] &&
        data.choices[0].message &&
        data.choices[0].message.content) ||
    '';

const reason = (text || '').trim() || '我真的很想重新加你好友，再好好聊一聊，可以吗？';

f.friendRequest.times = (f.friendRequest.times || 0) + 1;
f.friendRequest.lastReason = reason;

if (!Array.isArray(f.friendRequest.history)) {
    f.friendRequest.history = [];
}
f.friendRequest.history.push(reason);

saveFriendsData();
rebuildContactsList();

// 如果好友申请页当前是打开的，顺便刷新一下里面的列表
const page = document.getElementById('friendRequestPage');
if (page && page.classList.contains('show')) {
    renderFriendRequestPage();
}

    } catch (e) {
        console.error('生成好友申请理由失败：', e);
        // 出错时不要卡死，至少有个简单文案
       const fallback2 = '刚刚好像网络出了一点问题，所以没能好好和你解释清楚。其实我一直都很在意和你的这段聊天，也不想因为误会就失去你。如果你哪天心情好了，愿意再让我回到你的好友列表里，我会很珍惜。';

f.friendRequest.times = (f.friendRequest.times || 0) + 1;
f.friendRequest.lastReason = fallback2;

if (!Array.isArray(f.friendRequest.history)) {
    f.friendRequest.history = [];
}
f.friendRequest.history.push(fallback2);

saveFriendsData();
rebuildContactsList();

const page = document.getElementById('friendRequestPage');
if (page && page.classList.contains('show')) {
    renderFriendRequestPage();
}

    }
}
// 打开“好友申请中心”页面
window.openFriendRequestPage = function() {
    const page = document.getElementById('friendRequestPage');
    if (!page) return;
    page.style.zIndex = "400";
    renderFriendRequestPage();
    page.classList.add('show');
};

// 关闭页面
window.closeFriendRequestPage = function() {
    const page = document.getElementById('friendRequestPage');
    if (page) page.classList.remove('show');
};
function renderFriendRequestPage() {
    const list = document.getElementById('friend-request-list');
    if (!list) return;

    // 先清空旧内容，但保留顶部“添加新好友”按钮
    const firstChild = list.firstElementChild; // 顶部按钮那个 div
    list.innerHTML = '';
    if (firstChild) list.appendChild(firstChild);

    const blockedIds = Object.keys(friendsData).filter(id => friendsData[id]?.blocked);

    if (blockedIds.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'font-size: calc(12px * var(--font-scale)); color:#999; text-align:center; margin-top:40px;';
        empty.innerText = '暂无好友申请';
        list.appendChild(empty);
        return;
    }

    blockedIds.forEach(id => {
        const f = friendsData[id];
        const displayName = f.remark || f.realName || id;
        const avatar = f.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${f.realName || id}`;
        const records = (f.friendRequest && Array.isArray(f.friendRequest.history))
            ? f.friendRequest.history
            : (f.friendRequest && f.friendRequest.lastReason ? [f.friendRequest.lastReason] : []);

        const wrapper = document.createElement('div');
        wrapper.className = 'wc-menu-group';
        
        let recordsHtml = '';

        if (records.length === 0) {
            recordsHtml = `<div style="font-size: calc(12px * var(--font-scale)); color:#ccc; padding:8px 15px 12px;">暂时没有生成申请理由。</div>`;
        } else {
            recordsHtml = records.map((txt, idx) => `
                <div class="wc-chat-item"
                     style="margin:6px 12px; padding:10px 12px; cursor:default;"
                     oncontextmenu="deleteFriendRequestRecord('${id}', ${idx}); return false;">
                    <div class="wc-info">
                        <div class="wc-top-row">
                            <span class="wc-name" style="font-size: calc(12px * var(--font-scale)); color:#666;">第 ${idx + 1} 次申请</span>
                            <span class="wc-time" style="font-size: calc(10px * var(--font-scale));">记录</span>
                        </div>
                        <!-- 这里不要省略号，允许自动换行 -->
                        <div class="wc-msg-preview" style="white-space:normal; overflow:visible; text-overflow:unset;">
                            ${txt}
                        </div>
                    </div>
                </div>
            `).join('');
        }

        wrapper.innerHTML = `
            <div class="wc-menu-item">
                <div class="wc-avatar" style="width:40px; height:40px; border-radius:12px; margin-right:10px;">
                    <img src="${avatar}">
                </div>
                <span>${displayName}</span>
                <div style="display:flex; gap:6px;">
                    <button class="btn-secondary"
                            style="padding:4px 8px; height:auto; font-size: calc(11px * var(--font-scale));"
                            onclick="acceptFriendRequest('${id}')">同意</button>
                    <button class="btn-secondary"
                            style="padding:4px 8px; height:auto; font-size: calc(11px * var(--font-scale)); color:#e53935; border-color:#ffcdd2;"
                            onclick="rejectFriendRequest('${id}')">仍然拒绝</button>
                </div>
            </div>
            <div style="padding:4px 15px 4px; font-size: calc(11px * var(--font-scale)); color:#999;">
                长按某一条申请记录可以删除该条记录（不影响后续再次申请）。
            </div>
            ${recordsHtml}
        `;

        list.appendChild(wrapper);
    });
}
// 删除某一条申请记录（在好友申请页里长按/右键触发）
window.deleteFriendRequestRecord = function(id, index) {
    const f = friendsData[id];
    if (!f || !f.friendRequest || !Array.isArray(f.friendRequest.history)) return;

    if (!confirm('确定删除这条好友申请记录吗？')) return;

    f.friendRequest.history.splice(index, 1);
    saveFriendsData();
    renderFriendRequestPage();
};

/* =========================================
   [新增] 朋友圈发布与 AI 互动核心逻辑
   ========================================= */

// 1. 打开/关闭发布弹窗
window.openPostMomentModal = function() {
    const modal = document.getElementById('post-moment-modal');
    if(!modal) return;

    // 清空输入
    document.getElementById('pm-text').value = '';
    document.getElementById('pm-file-input').value = '';
    document.getElementById('pm-preview-img').src = '';
    document.getElementById('pm-preview-img').style.display = 'none';
    document.getElementById('pm-plus-icon').style.display = 'block';
    document.getElementById('pm-img-desc').value = '';
    
    // 渲染好友可见性列表
    renderVisibilityList();

    modal.classList.add('active');
}

window.closePostMomentModal = function() {
    document.getElementById('post-moment-modal').classList.remove('active');
}

// 切换图片输入模式
window.togglePmImgInput = function(mode) {
    if(mode === 'real') {
        document.getElementById('pm-img-real-box').style.display = 'block';
        document.getElementById('pm-img-desc-box').style.display = 'none';
    } else {
        document.getElementById('pm-img-real-box').style.display = 'none';
        document.getElementById('pm-img-desc-box').style.display = 'block';
    }
}

// 图片预览处理
window.handlePmFilePreview = function(input) {
    const file = input.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(e) {
            const img = document.getElementById('pm-preview-img');
            img.src = e.target.result;
            img.style.display = 'block';
            document.getElementById('pm-plus-icon').style.display = 'none';
        };
        reader.readAsDataURL(file);
    }
}

// 渲染可见性列表
function renderVisibilityList() {
    const list = document.getElementById('pm-visibility-list');
    list.innerHTML = '';
    
    // 添加 "所有人" 选项
    /* 默认全选逻辑，这里为了简化，如果没有反选就是所有人 */
    
    Object.keys(friendsData).forEach(id => {
        const f = friendsData[id];
        const item = document.createElement('div');
        item.style.display = 'flex'; item.style.alignItems = 'center'; item.style.padding = '5px';
        item.style.borderBottom = '1px solid #f9f9f9';
        
        item.innerHTML = `
            <input type="checkbox" value="${id}" checked style="width:16px; height:16px; margin-right:8px; accent-color: var(--theme-accent);">

            <span style="font-size: calc(13px * var(--font-scale));">${f.remark || f.realName}</span>
        `;
        list.appendChild(item);
    });
}

// 2. 确认发布
window.confirmPostMoment = function() {
    const text = document.getElementById('pm-text').value.trim();
    const mode = document.querySelector('input[name="pm-img-type"]:checked').value;
    
    // 获取可见性
    const checkboxes = document.querySelectorAll('#pm-visibility-list input:checked');
    const allowedViewers = Array.from(checkboxes).map(cb => cb.value);

    // 构建图片数据
    let images = [];
    if (mode === 'real') {
        const imgEl = document.getElementById('pm-preview-img');
        if (imgEl.style.display === 'block') {
            images.push({ url: imgEl.src, isAI: false });
        }
    } else {
        const desc = document.getElementById('pm-img-desc').value.trim();
        if (desc) {
            images.push({ desc: desc, isAI: true });
        }
    }

    if (!text && images.length === 0) {
        alert("写点什么或发张图吧！");
        return;
    }

    // 创建 Moment 对象
    const newMoment = {
        id: 'm_' + Date.now(),
        authorId: 'ME', // 标记为自己发的
        text: text,
        time: Date.now(),
        likeCount: 0,
        likedByMe: false,
        comments: [],
        images: images,
        allowedViewers: allowedViewers // 存入可见名单
    };

    // 保存并刷新
    momentsFeed.unshift(newMoment); // 插到最前面
    saveMomentsFeed();
    renderMomentsFeed();
    closePostMomentModal();

    // 触发 AI 互动
    triggerAiReactionForMoment(newMoment);
}

// 3. AI 互动逻辑 (核心)
async function triggerAiReactionForMoment(moment) {
    const settingsJSON = localStorage.getItem(SETTINGS_KEY);
    if (!settingsJSON) return; // 没配 API 就不动
    const settings = JSON.parse(settingsJSON);

    // 遍历每一个可见的好友
    for (const friendId of moment.allowedViewers) {
        const friend = friendsData[friendId];
        if (!friend) continue;

        // 延迟触发，显得真实一点 (随机 5秒 - 30秒)
        const delay = Math.floor(Math.random() * 25000) + 5000;
        
        setTimeout(async () => {
            // 构造 Prompt
            const systemPrompt = `
            You are playing the role of ${friend.realName} on a social media platform (WeChat Moments).
            Your persona: ${friend.persona}
            
            User (your friend) just posted a new moment.
            Content: "${moment.text}"
            ${moment.images.length > 0 ? `[Image attached: ${moment.images[0].isAI ? moment.images[0].desc : 'A photo'}]` : ''}
            
            Task: Decide whether to 'like' it, and/or 'comment' on it.
            
            Output strictly in JSON format:
            {
                "action": "like" | "comment" | "both" | "ignore",
                "comment": "your comment text here (if action is comment or both)"
            }
            Keep the comment short, casual, and consistent with your persona.
            `;

            try {
                let baseUrl = (settings.endpoint || '').replace(/\/$/, '');
                const apiUrl = baseUrl.endsWith('/v1') ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`;

                const res = await fetch(apiUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${settings.apiKey}` },
                    body: JSON.stringify({
                        model: settings.model,
                        messages: [{ role: "system", content: systemPrompt }, { role: "user", content: "React to this post." }],
                        temperature: 0.8
                    })
                });

                const data = await res.json();
                let content = data.choices[0].message.content;
                
                // 清理 markdown 代码块标记 (```json ... ```)
                content = content.replace(/```json/g, '').replace(/```/g, '').trim();
                
                const result = JSON.parse(content);

                                if (result.action === 'like' || result.action === 'both') {
                    const m = momentsFeed.find(x => x.id === moment.id);
                    if(m) {
                         m.likeCount = (m.likeCount || 0) + 1;
                         saveMomentsFeed();
                         renderMomentsFeed(); // 刷新 UI
                         addMomentsUnreadCount(1); // 【新增】AI点赞后，未读数+1
                    }
                }


                if ((result.action === 'comment' || result.action === 'both') && result.comment) {
                    addAiCommentToMoment(moment.id, friendId, result.comment);
                }

            } catch (e) {
                console.error(`AI ${friendId} reaction failed:`, e);
            }

        }, delay);
    }
}

// 辅助：添加 AI 评论
function addAiCommentToMoment(momentId, aiId, text) {
    const m = momentsFeed.find(x => x.id === momentId);
    if (!m) return;
    if (!m.comments) m.comments = [];

    const friend = friendsData[aiId];
    
    m.comments.push({
        id: 'c_' + Date.now() + Math.random(),
        authorId: aiId,
        authorName: friend.remark || friend.realName,
        text: text,
        isAI: true, // 标记为 AI 评论
        time: Date.now()
    });

    saveMomentsFeed();
    renderMomentsFeed();
    addMomentsUnreadCount(1); // 【新增】AI评论后，未读数+1
}


// 4. 处理评论回复 (引用回复)
// 修改原有的 addMomentComment 函数，增加检查
const originalAddMomentComment = window.addMomentComment;
// [覆盖] 发送评论逻辑 (增强版)
window.addMomentComment = function(momentId) {
    const card = document.querySelector(`.moment-card[data-moment-id="${momentId}"]`);
    if (!card) return;
    const input = card.querySelector('.moment-comment-input');
    let text = (input.value || '').trim();
    if (!text) return;

    const m = momentsFeed.find(x => x.id === momentId);
    if (!m) return;
    if (!m.comments) m.comments = [];

    // 判断是普通评论还是回复某人
    let isReply = false;
    let targetAiId = null;

    if (currentReplyTarget && currentReplyTarget.momentId === momentId) {
        // 是回复模式
        isReply = true;
        targetAiId = currentReplyTarget.authorId; // 记录被回复的人(AI) ID
        // 在文本前加前缀，或者由后端处理。这里模拟微信 UI，直接把文本改了
        text = `回复 ${currentReplyTarget.authorName}：${text}`;
    }

    // 1. 用户评论上屏
    m.comments.push({
        id: 'c_' + Date.now(),
        authorId: 'ME',
        authorName: '我',
        text: text,
        isAI: false,
        time: Date.now()
    });

    // 清理输入框状态
    input.value = '';
    cancelReplyTarget(momentId);
    saveMomentsFeed();
    renderMomentsFeed();

    // 2. 触发 AI 逻辑
    if (isReply) {
        // === 场景 A: 回复了某条评论 ===
        // 如果被回复的人是 AI，强制该 AI 回复用户 (递归对话)
        if (targetAiId !== 'ME' && friendsData[targetAiId]) {
            triggerAiReplyLogic(m, targetAiId, text, `User replied to your comment in a thread.`);
        }
    } else {
        // === 场景 B: 普通评论 (Root Comment) ===
        
        // 2.1 如果朋友圈作者是 AI，作者必须回复
        if (m.authorId !== 'ME' && friendsData[m.authorId]) {
            triggerAiReplyLogic(m, m.authorId, text, `User commented on your post.`);
        }

        // 2.2 [新功能] 围观群众逻辑：其他 AI 也有概率插嘴
        triggerBystandersReaction(m, text);
    }
};
// 通用的 AI 回复触发器
async function triggerAiReplyLogic(moment, aiId, userText, contextStr) {
    const friend = friendsData[aiId];
    if (!friend) return;

    // 模拟思考延迟
    const delay = Math.floor(Math.random() * 3000) + 2000;
    
    setTimeout(async () => {
        const settingsJSON = localStorage.getItem(SETTINGS_KEY);
        if (!settingsJSON) return;
        const settings = JSON.parse(settingsJSON);

        const systemPrompt = `
        You are ${friend.realName}. Persona: ${friend.persona}.
        Context: ${contextStr}
        Original Post: "${moment.text}"
        User said: "${userText}"
        
        Reply to the user briefly and casually (Social media comment style).
        Output ONLY the reply text. No quotes.
        `;

        try {
            let baseUrl = (settings.endpoint || '').replace(/\/$/, '');
            const apiUrl = baseUrl.endsWith('/v1') ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`;
            
            const res = await fetch(apiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${settings.apiKey}` },
                body: JSON.stringify({
                    model: settings.model,
                    messages: [{ role: "system", content: systemPrompt }],
                    temperature: 0.8
                })
            });
            const data = await res.json();
            let reply = data.choices[0].message.content.trim();
            
            if (reply) {
                // 如果是针对回复的回复，加个前缀
                if (contextStr.includes('thread')) {
                    reply = `回复 我：${reply}`;
                }
                addAiCommentToMoment(moment.id, aiId, reply);
            }
        } catch (e) { console.error(e); }
    }, delay);
}

// [新功能] 围观 AI 随机插嘴
function triggerBystandersReaction(moment, userText) {
    const allFriendIds = Object.keys(friendsData);
    // 排除掉作者本人(已经单独处理了) 和 我
    const potentialBystanders = allFriendIds.filter(id => id !== moment.authorId && id !== 'ME');

    potentialBystanders.forEach(aiId => {
        // 30% 概率插嘴，避免刷屏
        if (Math.random() > 0.7) {
            triggerAiReplyLogic(moment, aiId, userText, `User commented on a post by ${friendsData[moment.authorId]?.realName || 'someone'}. You are a mutual friend reading this. Chime in or tease them.`);
        }
    });
}


// AI 回复评论的逻辑
async function triggerAiReplyToComment(moment, aiId, userText, contextStr) {
    const friend = friendsData[aiId];
    if(!friend) return;
    
    const settingsJSON = localStorage.getItem(SETTINGS_KEY);
    if (!settingsJSON) return;
    const settings = JSON.parse(settingsJSON);

    // 延迟
    setTimeout(async () => {
        const systemPrompt = `
        You are ${friend.realName}. 
        Context: ${contextStr}
        User said: "${userText}"
        Original Moment content: "${moment.text}"
        
        Reply to the user's comment. Keep it short.
        Output ONLY the reply text.
        `;

        try {
            let baseUrl = (settings.endpoint || '').replace(/\/$/, '');
            const apiUrl = baseUrl.endsWith('/v1') ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`;
            
            const res = await fetch(apiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${settings.apiKey}` },
                body: JSON.stringify({
                    model: settings.model,
                    messages: [{ role: "system", content: systemPrompt }],
                    temperature: 0.8
                })
            });
            const data = await res.json();
            const reply = data.choices[0].message.content.trim();
            
            if(reply) {
                // 引用回复的格式
                const replyText = `Reply @我: ${reply}`;
                addAiCommentToMoment(moment.id, aiId, replyText);
            }
        } catch(e) { console.error(e); }
    }, 4000);
}

// ==========================================
// [新增] 朋友圈背景图更换与持久化
// ==========================================
function triggerChangeMomentsBg() {
    const choice = confirm("更换朋友圈背景图？\n点击[确定]输入URL，点击[取消]上传本地图片");
    if (choice) {
        const url = prompt("请输入图片 URL:");
        if (url) updateMomentsBg(url);
    } else {
        // 复用全局的图片上传 input
        const fileInput = document.getElementById('global-img-changer');
        if (fileInput) {
            // 临时覆盖 onchange 事件
            fileInput.onchange = function(e) {
                if (e.target.files && e.target.files[0]) {
                    const reader = new FileReader();
                    reader.onload = function(evt) { updateMomentsBg(evt.target.result); };
                    reader.readAsDataURL(e.target.files[0]);
                }
                // 恢复默认 (防止影响其他地方)
                setTimeout(() => { fileInput.onchange = (e) => handleImageFileChange(fileInput); }, 1000);
            };
            fileInput.click();
        }
    }
}

function updateMomentsBg(url) {
    const bgEl = document.getElementById('moments-header-bg');
    if (bgEl) bgEl.style.backgroundImage = `url('${url}')`;
    localStorage.setItem('myCoolPhone_momentsBg', url);
}

function restoreMomentsBg() {
    const url = localStorage.getItem('myCoolPhone_momentsBg');
    if (url) {
        const bgEl = document.getElementById('moments-header-bg');
        if (bgEl) bgEl.style.backgroundImage = `url('${url}')`;
    }
}

// 在页面加载时初始化
document.addEventListener('DOMContentLoaded', () => {
    restoreMomentsBg();
});


// ==========================================
// [核心修改] 朋友圈回复逻辑 (支持引用、AI递归、围观)
// ==========================================

// 用于记录当前正在回复谁： { momentId, commentId, authorName, authorId }


// 设置回复目标（点击某条评论时触发）
window.setReplyTarget = function(momentId, commentId, authorName, authorId) {
    // 找到对应的输入框
    const card = document.querySelector(`.moment-card[data-moment-id="${momentId}"]`);
    if (!card) return;
    const input = card.querySelector('.moment-comment-input');
    
    // 如果点击的是自己发的，或者是取消状态，则重置
    if (currentReplyTarget && currentReplyTarget.commentId === commentId) {
        cancelReplyTarget(momentId);
        return;
    }

    currentReplyTarget = { momentId, commentId, authorName, authorId };
    
    // UI 反馈
    input.placeholder = `回复 ${authorName}:`;
    input.focus();
    input.style.border = "1px solid #07c160"; // 绿框提示
};

// 取消回复目标
function cancelReplyTarget(momentId) {
    currentReplyTarget = null;
    const card = document.querySelector(`.moment-card[data-moment-id="${momentId}"]`);
    if (card) {
        const input = card.querySelector('.moment-comment-input');
        input.placeholder = "评论...";
        input.style.border = "1px solid #e0e0e0";
    }
}
// 朋友圈评论管理：修改和删除
window.handleCommentAdmin = function(e, momentId, commentId) {
    if(e) e.preventDefault();
    const m = momentsFeed.find(x => x.id === momentId);
    if (!m) return;
    const c = m.comments.find(x => x.id === commentId);
    if (!c) return;

    const op = confirm("管理评论：\n点击【确定】修改文字\n点击【取消】删除评论");
    if (op) {
        const newVal = prompt("请输入修改后的评论：", c.text);
        if (newVal !== null) {
            c.text = newVal;
            saveMomentsFeed();
            renderMomentsFeed();
        }
    } else {
        if (confirm("确定删除这条评论吗？")) {
            m.comments = m.comments.filter(x => x.id !== commentId);
            saveMomentsFeed();
            renderMomentsFeed();
        }
    }
};


/* =========================================
   [新增] Page 4 电子小票逻辑
   ========================================= */

window.openSimulatedApp = function(appName) {
    // 简单的模拟打开效果
    let appLabel = "";
    let color = "";
    let icon = "";

    if (appName === 'taobao') {
        appLabel = "淘宝 (Taobao)";
        color = "#ff5000";
        icon = '<i class="fas fa-shopping-bag"></i>';
    } else if (appName === 'meituan') {
        appLabel = "美团 (Meituan)";
        color = "#ffc300";
        icon = '<i class="fas fa-utensils"></i>';
    } else {
        return;
    }

    // 创建一个临时的全屏遮罩来模拟APP启动画面
    const splashId = 'splash-' + Date.now();
    const splash = document.createElement('div');
    splash.id = splashId;
    splash.style.cssText = `
        position: absolute; top: 0; left: 0; width: 100%; height: 100%;
        background: ${color}; color: #fff; z-index: 500;
        display: flex; flex-direction: column; justify-content: center; align-items: center;
        border-radius: 40px; animation: fadeIn 0.3s ease;
    `;
    
    splash.innerHTML = `
        <div style="font-size: calc(60px * var(--font-scale)); margin-bottom: 20px; animation: float-slow 2s infinite;">${icon}</div>
        <div style="font-size: calc(20px * var(--font-scale)); font-weight: 700; letter-spacing: 2px;">${appLabel}</div>
        <div style="margin-top: 20px; font-size: calc(12px * var(--font-scale)); opacity: 0.8;">Loading...</div>
    `;
    
    document.querySelector('.phone').appendChild(splash);

    // 2秒后自动关闭，模拟“看了一眼”或者跳转后的返回
    setTimeout(() => {
        splash.style.opacity = '0';
        splash.style.transition = 'opacity 0.5s';
        setTimeout(() => {
            splash.remove();
        }, 500);
    }, 2000);
}
/* =========================================
   [新增] 核心角色卡导入与世界书关联系统
   ========================================= */

// 导入逻辑：将解析好的 JSON 转换为 App 内好友
function importTavernCard(json, fileName, customAvatar) {
    // 兼容 V1/V2 结构
    const data = json.data || json; 
    
    // 1. 提取基础信息
    let charName = data.name || fileName.replace(/\.(json|png)$/i, '');
    
    // Prompt the user for an optional custom regex
    const customRegexStr = prompt(`导入角色卡 "${charName}"\n如果你需要自定义正则替换名字，请在此输入（例如：/\\s*\\(.*?\\)\\s*/g）\n如果不需要，请直接点击确定或取消。`);
    if (customRegexStr) {
        try {
            // 解析用户输入的正则。如果用户输入类似 /pattern/flags，尝试分离
            let regexPattern = customRegexStr;
            let flags = 'g'; // default
            
            const regexMatch = customRegexStr.match(/^\/(.*?)\/([gimsuy]*)$/);
            if (regexMatch) {
                regexPattern = regexMatch[1];
                flags = regexMatch[2];
            }
            
            const regex = new RegExp(regexPattern, flags);
            charName = charName.replace(regex, '');
        } catch(e) {
            console.warn("自定义正则解析失败，忽略正则替换", e);
            alert("自定义正则解析失败，将使用原名。");
        }
    }
    const description = data.description || '';
    const personality = data.personality || '';
    const scenario = data.scenario || '';
   const firstMes = data.first_mes || "你好";
const altGreetings = Array.isArray(data.alternate_greetings) ? data.alternate_greetings : [];
const greetingList = [firstMes, ...altGreetings].filter(x => x && String(x).trim());

    const mesExample = data.mes_example || '';

    // 组合人设 Prompt
    const fullPersona = `
[Character("${charName}")]
[Description("${description}")]
[Personality("${personality}")]
[Scenario("${scenario}")]
[Example Dialogue]
${mesExample}
    `.trim();

    // 2. 处理世界书 (Character Book)
    let linkedWorldBookIds = [];
    if (data.character_book && data.character_book.entries) {
        const bookName = data.character_book.name || (charName + "的世界书");
        const newEntries = data.character_book.entries.map(entry => ({
            keys: Array.isArray(entry.keys) ? entry.keys.join(', ') : (entry.keys || ''),
            content: entry.content || '',
            comment: entry.comment || entry.name || '',
            enabled: entry.enabled !== false
        }));

        const newBookId = 'wb_' + Date.now() + '_' + Math.floor(Math.random()*1000);
        const newBook = {
            id: newBookId,
            title: bookName,
            category: "Imported Card",
            global: false,
            strategy: "depth",
            entries: newEntries
        };

        worldBooks.push(newBook);
        saveWorldBooksData();
        linkedWorldBookIds.push(newBookId);
    }

    // 3. 处理头像
    // 优先级：传入的 PNG 图片 > JSON 里的 avatar 字段 > 随机头像
    let finalAvatar = '';
    if (customAvatar) {
        finalAvatar = customAvatar; // 使用 PNG 本身
    } else if (data.avatar && data.avatar.length > 100) {
        finalAvatar = data.avatar.startsWith('data:') ? data.avatar : `data:image/png;base64,${data.avatar}`;
    } else {
        finalAvatar = `https://api.dicebear.com/7.x/avataaars/svg?seed=${charName}`;
    }

    // 4. 创建好友数据
    let finalId = charName;
    if (friendsData[finalId]) {
        if (!confirm(`角色 "${charName}" 已存在，是否覆盖？`)) {
            finalId = charName + "_" + Date.now().toString().slice(-4);
        }
    }

   // ... 在 importTavernCard 函数内部 ...

    friendsData[finalId] = {
    realName: charName,
    remark: charName,
    persona: fullPersona,
    description: description,
    personality: personality,
    scenario: scenario,
    mesExample: mesExample,
    worldbook: linkedWorldBookIds,
    greetingList: greetingList,
    greetingSelected: 0,
    tavernGreeting: firstMes || '',
    greetingMode: (greetingList.length ? 'tavern' : 'custom'),
    greetingCustom: '',
    greeting: firstMes || '',
    avatar: finalAvatar,
    mindState: {
        action: "正在整理刚导入的人设",
        location: "角色初始化空间",
        weather: "晴",
        murmur: "新的人设已经套上来了。我在适应你的世界，也在确认要怎么和你开口。",
        kaomoji: "( ˙W˙ )",
        bgm: "No BGM"
    },
    chatSettings: {
        memoryLimit: 20,
        translationMode: 'off',
        targetOutputLang: '',
        inactivityEnabled: false,
        statusRegexEnabled: false
    },
    summaryConfig: {
        turnCount: 20,
        wordCount: 200,
        prompt: ''
    },
    summaries: [],
    relationshipLog: []
};

    // 5. 保存并刷新
    saveFriendsData();
    rebuildContactsList();
    restoreFriendListUI();

    // 6. 反馈
    toggleWeChatMenu();
    alert(`PNG 角色 "${charName}" 导入成功！`);
    openChatDetail(finalId);
}

/* =========================================
   [新增] PNG 角色卡解析核心工具
   ========================================= */

// 从 ArrayBuffer 中提取 Tavern 格式的 tEXt 数据
window.extractTavernPngData = function(buffer) {
    const view = new DataView(buffer);
    
    // 1. 验证 PNG 头部签名 (89 50 4E 47 0D 0A 1A 0A)
    if (view.getUint32(0) !== 0x89504E47 || view.getUint32(4) !== 0x0D0A1A0A) {
        throw new Error("不是有效的 PNG 文件");
    }

    let offset = 8; // 跳过头部
    const decoder = new TextDecoder("utf-8");

    while (offset < view.byteLength) {
        // 读取块长度和类型
        const length = view.getUint32(offset);
        const type = decoder.decode(new Uint8Array(buffer, offset + 4, 4));

        // 我们只关心 'tEXt' 块
        if (type === 'tEXt') {
            const dataOffset = offset + 8;
            // 获取块数据
            const chunkData = new Uint8Array(buffer, dataOffset, length);
            
            // tEXt 格式: Keyword + null separator + Text
            // 我们要找 Keyword 为 "chara" 的块
            let separatorIndex = -1;
            for (let i = 0; i < length; i++) {
                if (chunkData[i] === 0) {
                    separatorIndex = i;
                    break;
                }
            }

            if (separatorIndex !== -1) {
                const keyword = decoder.decode(chunkData.slice(0, separatorIndex));
                
                // Tavern 卡片的标准关键字是 'chara'
                if (keyword === 'chara') {
                    // 提取内容部分 (Base64 编码的 JSON)
                    const contentBase64 = decoder.decode(chunkData.slice(separatorIndex + 1));
                    try {
                        // === 【核心修复开始】 ===
                        
                        // 1. 先用 atob 解码成二进制字符串
                        const binaryString = atob(contentBase64);
                        
                        // 2. 将二进制字符串转回字节数组 (Uint8Array)
                        const bytes = new Uint8Array(binaryString.length);
                        for (let i = 0; i < binaryString.length; i++) {
                            bytes[i] = binaryString.charCodeAt(i);
                        }
                        
                        // 3. 关键步骤：使用 TextDecoder 按 UTF-8 重新解码字节数组
                        // 这步能把 3 个字节的一组数据正确还原成一个中文字
                        const jsonStr = new TextDecoder("utf-8").decode(bytes);
                        
                        // === 【核心修复结束】 ===

                        return JSON.parse(jsonStr);
                    } catch (e) {
                        console.log("Found chara chunk but failed to decode base64:", e);
                        // 备用方案：如果上面失败了，尝试直接解析（应对未Base64的情况）
                        try {
                            return JSON.parse(contentBase64);
                        } catch (e2) {
                            console.error("Direct JSON parse also failed");
                        }
                    }
                }
            }
        }

        // 移动到下一个块 (Length + Type(4) + Data(Length) + CRC(4))
        offset += 12 + length;
    }

    return null; // 没找到
};

/* =========================================
   [新增] 图片压缩工具 (防止撑爆 LocalStorage)
   ========================================= */
function compressImage(base64Str, maxWidth = 300, quality = 0.7) {
    return new Promise((resolve) => {
        const img = new Image();
        img.src = base64Str;
        img.onload = () => {
            let w = img.width;
            let h = img.height;
            
            // 计算缩放比例
            if (w > maxWidth) {
                h = Math.round(h * (maxWidth / w));
                w = maxWidth;
            }
            
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);
            
            // 导出为低质量 JPEG
            const newBase64 = canvas.toDataURL('image/jpeg', quality);
            resolve(newBase64);
        };
        img.onerror = () => {
            // 如果出错，勉强返回原图（虽然可能会炸）
            resolve(base64Str);
        };
    });
}
/* =========================================
   [修复补丁] 角色卡文件处理入口函数
   (请将此函数添加在 apps.js 中，例如 featureImportCard 附近或文件末尾)
   ========================================= */

window.handleCardFile = function(input) {
    const file = input.files[0];
    if (!file) return;

    const fileName = file.name;
    const ext = fileName.split('.').pop().toLowerCase();
    
    // 1. 处理 JSON 格式
    if (ext === 'json') {
        const reader = new FileReader();
        reader.onload = function(e) {
            try {
                const json = JSON.parse(e.target.result);
                // JSON 文件里通常包含图片 Base64，或者没有图片
                importTavernCard(json, fileName, null); 
            } catch (err) {
                alert("JSON 解析失败: " + err.message);
            }
        };
        reader.readAsText(file);
    } 
    // 2. 处理 PNG 格式 (Tavern Card)
    else if (ext === 'png' || ext === 'webp') {
        const reader = new FileReader();
        reader.onload = function(e) {
            try {
                const buffer = e.target.result;
                // 尝试解析 PNG 内嵌的 tEXt 数据
                const json = extractTavernPngData(buffer);
                
                if (json) {
                    // 解析成功后，还需要把这张图本身转成 Base64 当作头像
                    const urlReader = new FileReader();
                    urlReader.onload = function(evt) {
                        const base64Image = evt.target.result;
                        // 调用导入逻辑，传入 JSON 和 图片本身
                        importTavernCard(json, fileName, base64Image);
                    };
                    urlReader.readAsDataURL(file);
                } else {
                    alert("未能从图片中提取角色数据。请确认这是包含元数据的 Tavern 格式卡片。");
                }
            } catch (err) {
                console.error(err);
                alert("图片解析出错: " + err.message);
            }
        };
        // 关键：读取为 ArrayBuffer 以便解析二进制元数据
        reader.readAsArrayBuffer(file);
    } 
    else {
        alert("不支持的文件格式。仅支持 JSON 或 PNG/WEBP 角色卡。");
    }

    // 清空 input，防止无法连续导入同一个文件
    input.value = ''; 
};

/* =========================================
   [新增] 气泡菜单与高级操作逻辑 (撤回/多选/转发)
   ========================================= */

// 全局变量：记录当前操作的消息信息
let currentMenuTarget = { id: null, text: '', type: '', element: null };


window.handleMenuAction = function(action) {
    const { id, text, type, element } = currentMenuTarget;
    if (!id) return;

    switch (action) {
        case 'copy':
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text).catch(e => console.log(e));
            } else {
                const textArea = document.createElement("textarea");
                textArea.value = text;
                document.body.appendChild(textArea);
                textArea.select();
                try { document.execCommand('copy'); } catch (err) {}
                document.body.removeChild(textArea);
            }
            const chatMessages = document.getElementById('chatMessages');
            const tip = document.createElement('div');
            tip.innerHTML = "<span style='background:rgba(0,0,0,0.6);color:#fff;padding:5px 10px;border-radius:4px;font-size: calc(12px * var(--font-scale));'>已复制</span>";
            tip.style.cssText = "position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);z-index:999;";
            chatMessages.appendChild(tip);
            setTimeout(()=>tip.remove(), 1000);
            break;
        case 'quote':
            const input = document.getElementById('chatInput');
            input.value = `「${text}」\n----------------\n` + input.value;
            input.focus();
            break;
        case 'forward':
            enterMultiSelectMode();
            break;
        case 'delete':
            enterMultiSelectMode(); 
            break;
        case 'revoke':
            performRevoke(id, text, element);
            break;
        case 'regen':
            performOnlineRegen(currentMenuTarget.element);
            break;
        case 'edit':
            performEdit(id, text, element);
            break;
        case 'remember':
            rememberCurrentMessage();
            break;
    }

    // 【修复4：手动关闭菜单】执行完操作后关闭
    const menuEl = document.getElementById('wc-bubble-menu');
    if (menuEl) menuEl.classList.remove('show');
}

function ensureGroupSummaryFields(group) {
    if (!group) return;
    if (!Array.isArray(group.summaries)) group.summaries = [];
    if (!group.settings) group.settings = {};
}

/* 统一单聊(friendsData)与群聊(groupsData)的记忆容器，后续操作只面向 ms.store / ms.save */
function getMemoryContainer(chatId, chatType) {
    const type = chatType || (typeof currentChatType !== 'undefined' ? currentChatType : 'single');
    if (type === 'group' && typeof groupsData !== 'undefined' && groupsData[chatId]) {
        const group = groupsData[chatId];
        ensureGroupSummaryFields(group);
        return {
            kind: 'group',
            store: group,
            settings: group.settings || {},
            save: () => (typeof saveGroupsData === 'function' ? saveGroupsData() : Promise.resolve()),
            names: { user: group.myNickname || '我', character: '群友' }
        };
    }
    const friend = friendsData[chatId];
    if (!friend) return null;
    ensureFriendSummaryFields(friend);
    return {
        kind: 'single',
        store: friend,
        settings: friend.chatSettings || {},
        save: () => saveFriendsData(),
        names: null
    };
}

function currentMemoryStore() {
    return getMemoryContainer(currentChatId, currentChatType);
}

let memoryReviewRunning = false;
function scheduleAutoMemoryReview(chatId, userMessage, aiReply, names, chatType) {
    const ms = getMemoryContainer(chatId, chatType);
    if (!ms || ms.settings.autoMemoryManager === false || memoryReviewRunning) return;
    setTimeout(() => runAutoMemoryReview(chatId, userMessage, aiReply, names, chatType), 1000);
}

async function runAutoMemoryReview(chatId, userMessage, aiReply, names, chatType) {
    if (memoryReviewRunning) return;
    const ms = getMemoryContainer(chatId, chatType);
    if (!ms || typeof buildMemoryReviewPrompt !== 'function' || typeof parseMemoryReviewResponse !== 'function') return;
    let totalTurns = 0;
    let recent = [];
    try {
        const history = await loadChatHistory(chatId);
        totalTurns = (history || []).length;
        if (ms.kind === 'single' && ms.store.totalTurns) totalTurns = ms.store.totalTurns;
        const interval = Math.max(1, Math.min(20, parseInt(ms.settings.autoMemoryReviewInterval, 10) || 10));
        if (totalTurns - (ms.store.lastMemoryReviewTurn || 0) < interval) return;
        recent = (history || []).slice(-14).map(message => {
            if (ms.kind === 'group') {
                return { role: message.type === 'sent' ? 'user' : 'ai', text: `${message.senderName || '群友'}：${message.text}` };
            }
            return { role: message.type === 'sent' ? 'user' : 'ai', text: message.text };
        });
    } catch (_) { return; }
    memoryReviewRunning = true;
    try {
        const store = ms.store;
        const memoryList = (store.summaries || []).map((item, index) => ({
            index, id: item.id, kind: item.kind, status: item.status, text: item.text
        }));
        store.lastMemoryReviewTurn = totalTurns;
        const reviewNames = names && names.user ? names : ms.names;
        const response = await callAiForSpecialTask(buildMemoryReviewPrompt(memoryList, recent, reviewNames));
        const operations = parseMemoryReviewResponse(response);
        if (!operations.length) { await ms.save(); return; }
        const snapshot = JSON.parse(JSON.stringify(store.summaries || []));
        const changes = applyMemoryOperations(store, operations);
        await ms.save();
        if (changes.length) {
            if (currentChatId === chatId && typeof showMemoryReviewToast === 'function') showMemoryReviewToast(changes, snapshot, chatId, chatType);
            if (document.getElementById('summaryApp') && document.getElementById('summaryApp').style.display === 'flex') renderSummaryUI();
        }
    } catch (error) {
        console.error('auto memory review failed:', error);
    } finally {
        memoryReviewRunning = false;
    }
}

window.showMemoryReviewToast = function(changes, snapshot, chatId, chatType) {
    const old = document.getElementById('memory-review-toast');
    if (old) old.remove();
    const toast = document.createElement('div');
    toast.id = 'memory-review-toast';
    toast.style.cssText = 'position:fixed;left:50%;bottom:88px;transform:translateX(-50%);z-index:12000;max-width:calc(100% - 32px);background:rgba(20,20,20,.92);color:#fff;border-radius:16px;padding:12px 14px;box-shadow:0 10px 30px rgba(0,0,0,.25);font-size:13px;line-height:1.5;box-sizing:border-box;';
    const title = document.createElement('div');
    title.textContent = '记忆管家已更新';
    title.style.cssText = 'font-weight:700;margin-bottom:6px;';
    const list = document.createElement('div');
    list.textContent = changes.slice(0, 3).join('；') + (changes.length > 3 ? ` 等 ${changes.length} 条` : '');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = '撤销';
    button.style.cssText = 'margin-top:8px;border:none;background:rgba(255,255,255,.15);color:#fff;border-radius:999px;padding:6px 12px;cursor:pointer;font-size:12px;';
    button.addEventListener('click', () => {
        const ms = getMemoryContainer(chatId, chatType);
        if (ms) {
            ms.store.summaries = JSON.parse(JSON.stringify(snapshot));
            ms.save().then(() => {
                if (document.getElementById('summaryApp') && document.getElementById('summaryApp').style.display === 'flex') renderSummaryUI();
            });
        }
        toast.remove();
    });
    toast.appendChild(title);
    toast.appendChild(list);
    toast.appendChild(button);
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 10000);
};

window.rememberCurrentMessage = async function() {
    const target = currentMenuTarget;
    if (!target || !currentChatId) return;
    const ms = currentMemoryStore();
    if (!ms) return;
    const text = prompt('要让 TA 记住什么？可以直接纠正原话：', String(target.text || '').slice(0, 500));
    if (text === null || !text.trim()) return;
    if (ms.kind === 'single') ensureFriendSummaryFields(ms.store); else ensureGroupSummaryFields(ms.store);
    ms.store.summaries.push(createMemoryCard(text.trim(), {
        kind: 'manual', pinned: true, status: 'active',
        startTurn: 0, endTurn: 0, sourceMessageId: target.id
    }));
    await ms.save();
    alert('已加入重要记忆，之后每次聊天都会优先带上。');
};

// --- 编辑消息核心逻辑 ---
async function performEdit(msgId, originalText, rowElement) {
    const newText = prompt('编辑消息：', originalText.replace(/<br>/g, '\n'));
    if (newText === null) return;
    const trimNew = newText.trim();
    if (!trimNew) return;

    // 更新气泡 DOM
    const mainContent = rowElement && rowElement.querySelector('.bubble-content-main');
    if (mainContent) {
        let html = trimNew.replace(/\n/g, '<br>');
        html = html.replace(/\[表情:(.*?)\]/g, (match, p1) => {
            const sticker = (window.allStickers || []).find(s => s.name === p1.trim());
            if (sticker) return `<div class="msg-sticker-container"><img src="${sticker.url}" class="msg-sticker-img" alt="${p1.trim()}" title="${p1.trim()}"></div>`;
            return match;
        });
        mainContent.innerHTML = html;
    }
    if (rowElement) rowElement.setAttribute('data-msg-text', trimNew);

    // 更新 IDB 历史记录
    if (currentChatId) {
        const history = await loadChatHistory(currentChatId);
        const idx = history ? history.findIndex(m => m.id === msgId) : -1;
        if (idx !== -1) {
            history[idx].text = trimNew;
            await IDB.set(scopedChatKey(currentChatId), history);
        }
    }
}

// --- 撤回核心逻辑 ---
async function performRevoke(msgId, originalText, rowElement) {
    const systemTip = document.createElement('div');
    systemTip.className = 'msg-system-revoke';
    const escapedText = originalText.replace(/'/g, "\\'").replace(/"/g, "&quot;");
    systemTip.innerHTML = `<span>你撤回了一条消息 <span style="color:#576b95;cursor:pointer;" onclick="document.getElementById('chatInput').value='${escapedText}'">重新编辑</span></span>`;
    
    if(rowElement.parentNode) {
        rowElement.parentNode.replaceChild(systemTip, rowElement);
    }
    
    // 【核心修复】更新数据库状态为已撤回，防止重进聊天又复活
    if (currentChatId) {
        let history = await loadChatHistory(currentChatId);
        if (history) {
            const index = history.findIndex(m => m.id === msgId);
            if (index !== -1) {
                history[index].isRevoked = true;
                history[index].originalText = originalText;
                history[index].type = 'system';
                await IDB.set(scopedChatKey(currentChatId), history);
            }
        }
    }

    // 【群聊吃瓜】撤回消息时，通知群AI成员做出反应
    if (currentChatType === 'group' && typeof window.sendGroupMessageToAI === 'function') {
        setTimeout(() => {
            window.sendGroupMessageToAI(`[System: 用户刚刚撤回了一条消息，内容是："${originalText}"。请根据你的人设自然地吐槽、追问或截图威胁，制造群内趣味。不要主动提及这是系统提示。]`);
        }, 600);
    }

}


// --- 多选转发逻辑 ---

// 1. 进入多选模式
function enterMultiSelectMode() {
    const chatMessages = document.getElementById('chatMessages');
    const inputArea = document.querySelector('.chat-input-area');
    const bar = document.getElementById('wc-multi-select-bar');
    
    chatMessages.classList.add('selection-mode');
    inputArea.style.display = 'none'; // 隐藏输入框
    bar.classList.add('show'); // 显示底部栏
    
    // 自动勾选刚才触发菜单的那一条
    if (currentMenuTarget.element) {
        const cb = currentMenuTarget.element.querySelector('.wc-msg-checkbox');
        if (cb) cb.classList.add('checked');
    }
}

// 2. 退出多选模式
window.exitMultiSelectMode = function() {
    const chatMessages = document.getElementById('chatMessages');
    const inputArea = document.querySelector('.chat-input-area');
    const bar = document.getElementById('wc-multi-select-bar');
    
    chatMessages.classList.remove('selection-mode');
    inputArea.style.display = 'block';
    bar.classList.remove('show');
    
    // 清空所有勾选
    document.querySelectorAll('.wc-msg-checkbox').forEach(cb => cb.classList.remove('checked'));
}

// 3. 切换单个复选框状态
window.toggleMsgSelection = function(checkboxEl) {
    checkboxEl.classList.toggle('checked');
}

// 全局存储转发记录的 Key
const FORWARD_STORE_KEY = 'myCoolPhone_fwdHistory';

// === [修改] 执行合并转发 (生成ID，保存数据，绑定点击) ===
window.executeMultiForward = function() {
    const selectedRows = document.querySelectorAll('.chat-row');
    let previewLines = [];
    let fullMessages = []; // 用于详情页展示的完整数据
    let aiText = "";       // 发给AI看的纯文本
    let count = 0;
    
    const chatTitle = friendsData[currentChatId]?.remark || friendsData[currentChatId]?.realName || currentChatId || "Chat";

    selectedRows.forEach(row => {
        const cb = row.querySelector('.wc-msg-checkbox');
        if (cb && cb.classList.contains('checked')) {
            const sender = row.getAttribute('data-msg-sender') || 'User';
            let text = row.getAttribute('data-msg-text') || '[媒体消息]';
            
            // 获取头像 (从DOM里找)
            const avatarImg = row.querySelector('.chat-avatar-img');
            const avatarSrc = avatarImg ? avatarImg.src : '';

            // 1. 收集预览文本
            const cleanText = text.replace(/<br>/g, ' ').substring(0, 50);
            if (previewLines.length < 4) {
                previewLines.push(`${sender}: ${cleanText}`);
            }
            
            // 2. 收集完整数据对象
            fullMessages.push({
                sender: sender,
                avatar: avatarSrc,
                text: text, // 这里的 text 可能包含 <br>
                time: new Date().getTime() // 记录时间
            });

            // 3. AI 文本
            aiText += `[${sender}]: ${cleanText}\n`;
            count++;
        }
    });
    
    if (count === 0) {
        alert("请至少选择一条消息");
        return;
    }
    
    // === 核心逻辑：生成唯一ID并保存数据 ===
    const forwardId = 'fwd_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
    
    // 读取旧数据 -> 合并新数据 -> 保存
    const store = JSON.parse(localStorage.getItem(FORWARD_STORE_KEY) || '{}');
    store[forwardId] = {
        title: `${chatTitle} 的聊天记录`,
        msgs: fullMessages
    };
    try {
        localStorage.setItem(FORWARD_STORE_KEY, JSON.stringify(store));
    } catch (e) {
        alert("存储空间不足，无法保存转发详情");
        return;
    }

    // === 构造带 onclick 的 HTML ===
    // 注意：onclick="openHistoryDetail('${forwardId}')" 是关键
    const cardHtml = `
        <div class="msg-history-card" onclick="openHistoryDetail('${forwardId}'); event.stopPropagation();">
            <div class="history-card-title">${chatTitle} 的聊天记录</div>
            <div class="history-card-content">
                ${previewLines.join('<br>')}
            </div>
            <div class="history-card-footer">聊天记录 (${count}条)</div>
        </div>
    `;

    window.tempForwardData = {
        html: cardHtml,
        text: `[聊天记录] (包含${count}条消息)\n${aiText}`
    };
    
    openForwardModal();
}

// 5. 打开转发好友选择弹窗
function openForwardModal() {
    const modal = document.getElementById('forward-target-modal');
    const list = document.getElementById('forward-friend-list');
    list.innerHTML = '';
    
    // 渲染好友
    Object.keys(friendsData).forEach(id => {
        // if (id === currentChatId) return; // 也可以发给当前人，不限制
        
        const f = friendsData[id];
        const item = document.createElement('div');
        item.className = 'checklist-item';
        item.innerHTML = `
            <input type="radio" name="forward_target" value="${id}" style="margin-right:10px;">
            <img src="${f.avatar || 'https://api.dicebear.com/7.x/avataaars/svg?seed='+id}" class="checklist-avatar">
            <span class="checklist-name">${f.remark || f.realName}</span>
        `;
        // 点击行选中
        item.onclick = function() {
            const radio = item.querySelector('input');
            if(radio) radio.checked = true;
        }
        list.appendChild(item);
    });
    
    modal.classList.add('active');
}

window.closeForwardModal = function() {
    document.getElementById('forward-target-modal').classList.remove('active');
}

// === [修改] 确认转发 ===
window.confirmForward = function() {
    const selected = document.querySelector('input[name="forward_target"]:checked');
    if (!selected) {
        alert("请选择一个转发对象");
        return;
    }
    
    const targetId = selected.value;
    const { html, text } = window.tempForwardData; // 获取刚才生成的 HTML 和 文本
    
    // 关闭所有弹窗和模式
    closeForwardModal();
    exitMultiSelectMode();
    
    // 封装发送逻辑
    const performSend = () => {
       
        // 在聊天界面显示卡片
        const chatMessages = document.getElementById('chatMessages');
        const row = document.createElement('div');
        row.className = 'chat-row sent';
        
        // 构造头像
        const avatar = document.createElement('img');
        avatar.className = 'chat-avatar-img';
        avatar.src = AVATAR_USER; 
        
        // 构造气泡
        const bubble = document.createElement('div');
        bubble.className = `message-bubble rich-bubble`; // 加上 rich-bubble 去掉默认背景
        bubble.innerHTML = html; // 插入卡片 HTML
        
        // 补全右键菜单所需数据
        row.setAttribute('data-msg-text', '[聊天记录]');
        row.setAttribute('data-msg-sender', 'ME');

        row.appendChild(bubble);
        row.appendChild(avatar);
        chatMessages.appendChild(row);
        chatMessages.scrollTop = chatMessages.scrollHeight;

        // 2. 触发 AI 回复 (发送纯文本给 AI)
        const aiPrompt = `[System: User forwarded a chat history to you.]\n${text}`;
        sendMessageToAI(aiPrompt);
    };

    // 如果选的是当前聊天，直接发
    if (targetId === currentChatId) {
        performSend();
    } else {
        // 如果是发给别人，跳转过去再发
        openChatDetail(targetId);
        setTimeout(performSend, 500);
    }
}
// 补全菜单显示逻辑
function showBubbleMenu(e, id, text, type, rowElement) {
    const menu = document.getElementById('wc-bubble-menu');
    const revokeBtn = document.getElementById('menu-btn-revoke');
    const regenBtn = document.getElementById('menu-btn-regen');
    const rememberBtn = document.getElementById('menu-btn-remember');
    if (rememberBtn) rememberBtn.style.display = currentChatType === 'single' && (type === 'sent' || type === 'received') ? 'block' : 'none';

    if (document.getElementById('chatMessages').classList.contains('selection-mode')) return;

    currentMenuTarget = { id, text, type, element: rowElement };
    
    // sent 显示撤回；received 显示重回
    if (type === 'sent') {
        if (revokeBtn) revokeBtn.style.display = 'block';
        if (regenBtn) regenBtn.style.display = 'none';
    } else {
        if (revokeBtn) revokeBtn.style.display = 'none';
        if (regenBtn) regenBtn.style.display = 'block';
    }

    
    // 如果已经在多选模式，不显示菜单
    if (document.getElementById('chatMessages').classList.contains('selection-mode')) return;

    // 记录当前操作对象
    currentMenuTarget = { id, text, type, element: rowElement };
    
    // 只有自己发的(sent)才能撤回
    if (type === 'sent') {
        revokeBtn.style.display = 'block';
    } else {
        revokeBtn.style.display = 'none';
    }

    // 计算位置
    let clientX = e.clientX;
    let clientY = e.clientY;
    // 适配手机触摸
    if (e.touches && e.touches.length > 0) {
        clientX = e.touches[0].clientX;
        clientY = e.touches[0].clientY;
    } else if (e.changedTouches && e.changedTouches.length > 0) {
        clientX = e.changedTouches[0].clientX;
        clientY = e.changedTouches[0].clientY;
    }

    // 先显示菜单才能测量尺寸
    menu.classList.add('show');

    // 移到 body 下，脱离 .phone 的 overflow:hidden / isolation:isolate 堆叠上下文
    if (menu.parentElement !== document.body) {
        document.body.appendChild(menu);
    }

    // 双重 rAF：确保浏览器完成布局再测量
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            const mw = menu.offsetWidth || 140;
            const mh = menu.offsetHeight || 240;
            const vw = window.innerWidth;
            const vh = window.innerHeight;

            // 优先在触点上方弹出；如果上方空间不足就向下弹
            let top = clientY - mh - 8;
            if (top < 4) top = clientY + 12;
            // 防止底部溢出（留80px余量，兼容输入栏 + iOS安全区）
            if (top + mh > vh - 80) top = vh - mh - 80;
            if (top < 4) top = 4;

            // 水平居中于触点，防溢出
            let left = clientX - mw / 2;
            if (left < 4) left = 4;
            if (left + mw > vw - 4) left = vw - mw - 4;

            menu.style.left = left + 'px';
            menu.style.top = top + 'px';
        });
    });
    
        // 点击其他地方关闭菜单
    const closeMenu = (ev) => {
        // 【修复4：事件穿透保护】如果点击在菜单内，让它继续冒泡到具体的 onClick，自己这里不关闭
        const menuEl = document.getElementById('wc-bubble-menu');
        if (menuEl && menuEl.contains(ev.target)) return; 
        
        if (menuEl) menuEl.classList.remove('show');
        document.removeEventListener('click', closeMenu);
        document.removeEventListener('touchstart', closeMenu);
    };

    
    // 延迟绑定，防止点击气泡本身立刻触发关闭
    setTimeout(() => {
        document.addEventListener('click', closeMenu);
        document.addEventListener('touchstart', closeMenu);
    }, 100);
}
// === [新增] 多选删除逻辑 ===
window.executeMultiDelete = async function() {
    const selectedCheckboxes = document.querySelectorAll('.wc-msg-checkbox.checked');
    
    if (selectedCheckboxes.length === 0) {
        alert("请至少选择一条消息");
        return;
    }

    if (confirm(`确定删除这 ${selectedCheckboxes.length} 条消息吗？`)) {
        let history = await loadChatHistory(currentChatId);
        let idsToDelete = [];

        selectedCheckboxes.forEach(cb => {
            // 找到对应的整行 chat-row
            const row = cb.closest('.chat-row');
            if (row) {
                const msgId = row.getAttribute('data-msg-id');
                if (msgId) idsToDelete.push(msgId);
                
                // 动画效果
                row.style.opacity = '0';
                row.style.transform = 'translateX(-20px)';
                setTimeout(() => row.remove(), 300);
            }
        });
        
        // 退出多选模式
        exitMultiSelectMode();
        
        // 彻底删除底层数据库(IDB)记录
        if (history && idsToDelete.length > 0) {
            history = history.filter(m => !idsToDelete.includes(m.id));
            await IDB.set(scopedChatKey(currentChatId), history);
        }
    }
}

// === [新增] 打开聊天记录详情 ===
window.openHistoryDetail = function(forwardId) {
    const modal = document.getElementById('history-detail-modal');
    const container = document.getElementById('history-detail-content');
    const titleEl = document.getElementById('history-detail-title');
    
    if (!modal || !container) return;

    // 1. 读取数据
    const store = JSON.parse(localStorage.getItem(FORWARD_STORE_KEY) || '{}');
    const record = store[forwardId];

    if (!record) {
        alert("记录已过期或不存在");
        return;
    }

    // 2. 填充标题
    if(titleEl) titleEl.innerText = record.title || "聊天记录";

    // 3. 填充列表
    container.innerHTML = ''; // 清空
    record.msgs.forEach(msg => {
        const item = document.createElement('div');
        item.className = 'history-detail-item';
        
        // 格式化时间 (可选)
        const dateStr = msg.time ? new Date(msg.time).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}) : '';

        item.innerHTML = `
            <img src="${msg.avatar}" class="history-detail-avatar">
            <div class="history-detail-info">
                <div class="history-detail-name">
                    <span>${msg.sender}</span>
                    <span style="font-weight:400; color:#ccc;">${dateStr}</span>
                </div>
                <div class="history-detail-text">${msg.text}</div>
            </div>
        `;
        container.appendChild(item);
    });

    // 4. 显示弹窗
    modal.classList.add('show');
}

// 关闭详情
window.closeHistoryDetail = function() {
    const modal = document.getElementById('history-detail-modal');
    if (modal) modal.classList.remove('show');
}

/* =========================================
   [新增] 线下模式 (Offline/Tavern Mode) 逻辑
   ========================================= */

// 1. 打开/关闭
window.openOfflineMode = function() { console.log('openOfflineMode called'); 
    if (!currentChatId) {
        console.warn("请先进入一个聊天窗口");
        return;
    }
    
    // 关闭聊天面板
    const panel = document.getElementById('chat-extra-panels');
    if(panel) panel.classList.remove('open');
    
    const modal = document.getElementById('offlineModeView');
    const friend = friendsData[currentChatId];
    
    // 设置头部信息
    const nameStr = friend.remark || friend.realName || 'AI';
    document.getElementById('offline-char-name').innerText = nameStr;
    
    // 设置背景图 (如果有)
    const avatar = friend.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${friend.realName}`;
    document.getElementById('offline-bg-layer').style.backgroundImage = `url('${avatar}')`;
    
    // 渲染历史记录 (把气泡转换成小说流)
    renderOfflineHistory(currentChatId);
    
    modal.classList.add('show');
    // 同步线下工具栏按钮显示状态（避免“显示OFF但实际ON”）
const dmBtn = document.getElementById('offline-danmaku-btn');
if (dmBtn) dmBtn.innerText = `弹幕: ${isDanmakuOn ? 'ON' : 'OFF'}`;

const optBtn = document.getElementById('offline-options-btn');
if (optBtn) optBtn.innerText = `选项分支: ${isOfflineOptionsOn ? 'ON' : 'OFF'}`;

}


// 2. 辅助工具：插入快捷动作
window.insertOfflineAction = function(char) {
    const input = document.getElementById('offline-input');
    if(char === '*') {
        input.value += '*动作描述* ';
    } else if(char === '「') {
        input.value += '「说话」';
    } else if(char === '【') {
        input.value += '【】';
        input.focus();
        const pos = input.value.length - 1;
        input.setSelectionRange(pos, pos);
        return;
    }
    input.focus();
}

async function renderOfflineHistory(chatId) {
    const container = document.getElementById('offline-log-container');
    if (!container) return;

    // 1) 确保底部弹幕区存在（防止被误删后找不到）
    if (!container.querySelector('.offline-danmaku-area')) {
        container.insertAdjacentHTML('beforeend', `
            <div class="offline-danmaku-area">
                <div class="danmaku-area-header">REAL-TIME COMMENTS</div>
                <div id="offline-danmaku-log"></div>
            </div>
        `);
    }

    // 2) 只清“剧情条目”和“旧选项”，不要动弹幕区
    container.querySelectorAll('.offline-entry').forEach(el => el.remove());
    document.getElementById('vn-options-box')?.remove();

    // 3) （可选）每次进线下，清空弹幕日志
    const dmLog = document.getElementById('offline-danmaku-log');
    if (dmLog) dmLog.innerHTML = '';

    const history = await loadChatHistory(chatId);

    if (history.length === 0 && friendsData[chatId]?.greeting) {
        appendOfflineEntry('ai', friendsData[chatId].greeting, friendsData[chatId].realName);
    }

    history.forEach(msg => {
        if (msg.isOffline) {
            const role = msg.type === 'sent' ? 'user' : 'ai';
            const name = role === 'user' ? 'You' : (msg.senderName || friendsData[chatId].realName);
            appendOfflineEntry(role, msg.text, name, msg.id, msg.reasoning);
        }
    });

    setTimeout(() => container.scrollTop = container.scrollHeight, 100);
}


// [重写版] 添加线下条目 (带修改/删除/收藏按钮)
function appendOfflineEntry(role, text, name, msgId, reasoning = null) {
    const container = document.getElementById('offline-log-container');
    const div = document.createElement('div');
    div.className = `offline-entry ${role}`;
    // 如果没有传ID，生成一个临时的，方便操作DOM
    const safeId = msgId || ('temp_' + Date.now() + Math.random());
    div.setAttribute('data-msg-id', safeId); 
    div.dataset.msgText = String(text || '');
    if (role === 'ai' && reasoning) div.dataset.reasoning = String(reasoning);

    // Markdown处理；markdownOnly 正则只改展示，dataset 与历史保留原文
    const displayText = role === 'ai' ? applyMarkdownOnlyRegexForDisplay(text, 'ai') : text;
    let formattedText = displayText
        .replace(/\*(.*?)\*/g, '<i>*$1*</i>')
        .replace(/「(.*?)」/g, '<b>「$1」</b>')
        .replace(/\n/g, '<br>');

    // 按钮栏 HTML
    const actionsHtml = `
        <div class="oe-actions">
            <!-- 重回/重试按钮 -->
            <div class="oe-btn" onclick="regenerateOfflineMessage('${safeId}')" title="重试/重回">
                <i class="fas fa-sync-alt"></i>
            </div>
            
            <div class="oe-btn" onclick="openModifyOffline('${safeId}')" title="修改">
                <i class="fas fa-pen"></i>
            </div>
            <div class="oe-btn delete" onclick="deleteOfflineMsgUI('${safeId}')" title="删除">
                <i class="fas fa-trash"></i>
            </div>
        </div>
    `;

    div.innerHTML = `
        <div class="oe-name">${name}</div>
        <div class="oe-text ${role==='ai'?'serif':''}">${formattedText}</div>
        ${actionsHtml}
    `;
    if (role === 'ai') {
        const reasoningDetails = createReasoningDetails(reasoning);
        if (reasoningDetails) div.insertBefore(reasoningDetails, div.querySelector('.oe-text'));
    }

const dmArea = container.querySelector('.offline-danmaku-area');
if (dmArea) container.insertBefore(div, dmArea);
else container.appendChild(div);

    container.scrollTop = container.scrollHeight;
}
// START: 复制这段完整的代码，替换你原来的 sendOfflineMessage 函数
window.sendOfflineMessage = async function(isRegen = false) {
    const sendBtn = document.querySelector('.offline-send-btn');
    if (sendBtn && sendBtn.classList.contains('sending')) {
        if (currentAiController) {
            currentAiController.abort();
            currentAiController = null;
            if (typeof showToast === 'function') showToast("已停止生成");
        }
        return;
    }
    
    if (currentAiController) {
        currentAiController.abort();
    }
    currentAiController = new AbortController();

    const targetChatId = currentChatId;

    hideOfflineDanmakuArea(true);
    const input = document.getElementById('offline-input');
    let text = input ? input.value.trim() : '';
    
    if (!text && !isRegen) {
        text = "*静静地等待事情发展*"; 
    }
    
    // 解析【】内的指令，将其作为系统提示词注入
    let userInstruction = "";
    const instructionRegex = /【(.*?)】/g;
    let match;
    while ((match = instructionRegex.exec(text)) !== null) {
        userInstruction += match[1] + " ";
    }
    
    // 清除正文中的【】内容
    let cleanText = text.replace(instructionRegex, '').trim();
    
    const friend = friendsData[targetChatId];
    if (!friend) return;

    const isLookingOffline = document.getElementById('offlineModeView')?.classList.contains('show') && currentChatId === targetChatId && currentChatType === 'single';

    if (!isRegen) {
        const userMsgId = 'off_u_' + Date.now();
        if (isLookingOffline) {
            let displayText = cleanText;
            appendOfflineEntry('user', displayText, 'You', userMsgId); 
        }
        saveMessageToHistory(targetChatId, {
            text: cleanText, type: 'sent', senderName: 'ME', isOffline: true, id: userMsgId
        });
    } else {
        console.log("执行时间线重置");
    }
    
    input.value = '';
    
    const settingsJSON = localStorage.getItem(SETTINGS_KEY);
    if (!settingsJSON) {
        showAiErrorModal('线下模式无法生成', '请先在 Settings → AI Chat 配置 API Key / Base URL / Model');
        return;
    }
    const settings = JSON.parse(settingsJSON);
    const presetId = offlineConfig.activePresetId;
    const preset = tavernPresets.find(p => p.id === presetId); 

    const oldOpts = document.getElementById('vn-options-box');
    if (oldOpts) oldOpts.remove();

    const history = await loadChatHistory(targetChatId);
    const memoryLimit = parseInt((friend.chatSettings && friend.chatSettings.memoryLimit) || 20);
    const historyContext = history.slice(-memoryLimit).map(h => 
        `${h.type==='sent'?'User':friend.realName}: ${h.isOffline?h.text:'(Online Memory: '+h.text+')'}`
    ).join('\n');

    const minLength = parseInt(offlineConfig.minLength) || 50;
    const limit = parseInt(offlineConfig.maxLength) || 200;
    const currentLocation = friend.mindState?.location || '当前约会场景';

    let worldbookContent = '';
    try {
        const wbIds = Array.isArray(friend.worldbook)
            ? friend.worldbook
            : (friend.worldbook ? [friend.worldbook] : []);
        if (wbIds.length && typeof worldBooks !== 'undefined' && worldBooks.length) {
            worldbookContent = wbIds.map(id => {
                const wb = worldBooks.find(w => w.id === id);
                if (!wb) return '';
                if (wb.entries && wb.entries.length) {
                    return wb.entries
                        .filter(e => e.enabled !== false)
                        .map(e => e.content || '')
                        .filter(Boolean)
                        .join('\n');
                }
                return wb.description || wb.content || wb.title || '';
            }).filter(Boolean).join('\n\n');
        } else if (typeof friend.worldbook === 'string' && friend.worldbook) {
            worldbookContent = friend.worldbook;
        }
        if (typeof worldBooks !== 'undefined') {
            const globalContent = worldBooks
                .filter(wb => wb.global)
                .flatMap(wb => (wb.entries || []).filter(e => e.enabled !== false).map(e => e.content || ''))
                .filter(Boolean)
                .join('\n');
            if (globalContent) worldbookContent = (worldbookContent ? worldbookContent + '\n\n' : '') + globalContent;
        }
    } catch (e) { /* 静默 */ }

    const charName = friend.realName || '助手';
    const myName = (typeof personasMeta !== 'undefined' && typeof currentPersonaId !== 'undefined' && personasMeta[currentPersonaId]) ? personasMeta[currentPersonaId].name : 'User';
    const parseMacros = (str) => expandChatMacros(str, getChatMacroContext(friend, charName, myName));

     // ==========================================
    // 核心重构：三明治 Prompt 结构 (强化人设权重)
    // ==========================================
    
    // 1. 顶部：绝对核心的人设与背景 (让 AI 建立基础认知)
    let systemPrompt = `
### **【第一部分：角色核心设定】**
你现在将扮演一个名为“**${charName}**”的角色，正在和用户进行一次【线下/故事互动】。
- **核心人设**:
${parseMacros(friend.persona)}

### **【第二部分：世界观与关系锚点】**
- **剧情记忆总结**: ${friend.summaries && friend.summaries.length > 0 ? friend.summaries.map((s, i) => `- ${s.text}`).join(' ') : '无'}
- **当前好感度与关系**: ${Number(friend.affection || 0)}/100。${friend.relationshipLog && friend.relationshipLog.length > 0 ? friend.relationshipLog.map(r => r.text).join(' ') : ''}
- **用户身份**: ${(() => { const me = personasMeta[currentPersonaId]; return (me && me.persona) ? parseMacros(me.persona) : '无'; })()}

${worldbookContent ? `### **【附录：世界观设定】**\n${parseMacros(worldbookContent)}\n` : ''}
${preset && preset.jailbreak ? `### **【附录：额外规则】**\n${parseMacros(preset.jailbreak)}\n` : ''}
`;

    if (typeof constructWorldInfoPrompt === 'function') {
        const offlineWorldInfo = constructWorldInfoPrompt(text, targetChatId);
        if (offlineWorldInfo) {
            systemPrompt += `\n### **【附录：触发的动态百科】**\n${offlineWorldInfo}\n`;
        }
    }

       const recentHistory = history.slice(-memoryLimit);
    let chatMessagesArr = [];
    recentHistory.forEach(h => {
        let hContent = h.isOffline ? h.text : `(Online Memory: ${h.text})`;
        if (h.type === 'sent' && hContent.includes('【') && hContent.includes('】')) {
            hContent = hContent.replace(/【(.*?)】/g, '\n[System: User Instruction - $1]\n');
        }
        chatMessagesArr.push({
            role: h.type === 'sent' ? 'user' : 'assistant',
            content: hContent
        });
    });
    
    // 【关键修复】因为 loadChatHistory 已经把你刚发的话包含进去了
    // 绝不能再 push 一次，否则 AI 会看到两遍！
    // 我们只需要把【动作指令】追加到刚提取的最后一条消息中即可。
    if (!isRegen && userInstruction && chatMessagesArr.length > 0) {
        const lastMsg = chatMessagesArr[chatMessagesArr.length - 1];
        if (lastMsg.role === 'user') {
            lastMsg.content += `\n[System: User Instruction - ${userInstruction.trim()}]\n`;
        }
    }

    // 3. 底部：利用“近因效应”在最后一次系统提示中，强制重申 JSON 格式和人设警告！
    const formatPrompt = `
### **【第三部分：核心互动铁律】**
- **不可逾越的红线**: 你【绝对不可以】代替用户(User/我)说话，也【绝对不可以】描写用户的动作或心理活动。
- **回复要求**: 你的回复是一个单一、完整、可解析的 JSON 对象。不能包含 \`\`\`json 等 Markdown 标记。

**JSON 结构必须严格如下：**
{
  "innerVoice": {
    "clothing": "当前穿搭（符合人设与场景）",
    "behavior": "当前细微动作神态（必须保持在人设内）",
    "thoughts": "真实内心碎碎念（符合人设）",
    "location": "当前具体地点",
    "weather": "当前天气",
    "bgm": "符合氛围的歌（歌名-歌手）",
    "kaomoji": "颜文字",
    "affection": ${Number(friend.affection || 0)}
  },
  "chatResponse": "你的回应正文（约 ${limit}-${minLength} 字，包含动作、对话和环境描写）"
}

**1. "innerVoice" 键:**
- 在生成正文之前，你必须先在这里进行思考和状态刷新。这决定了你的动作和神态，绝对不能崩人设。

**2. "chatResponse" 键:**
- 将你的动作、对话和环境描写写在这里。这部分将展示给用户。
`;
    // 将格式要求作为最后一条系统消息（或追加在 user 消息之后，这里作为最后一条 system 消息）
    const finalMessages = [
        { role: "system", content: systemPrompt },
        ...chatMessagesArr,
        { role: "system", content: formatPrompt }
    ];

    const payload = Object.assign({
        model: settings.model,
        messages: finalMessages,
        max_tokens: Math.max(Math.ceil(limit * 2.5) + 700, 700)
    }, getGenerationPayloadParams(settings, preset));


    if (offlineConfig.streamingEnabled) {
        const aiMsgId = 'off_ai_' + Date.now();
        let textElement = null;
        let entryDiv = null;
        
        if (isLookingOffline) {
            const container = document.getElementById('offline-log-container');
            entryDiv = document.createElement('div');
            entryDiv.className = 'offline-entry ai';
            entryDiv.setAttribute('data-msg-id', aiMsgId);
            entryDiv.innerHTML = `
                <div class="oe-name">${friend.realName}</div>
                <div class="oe-text serif streaming" id="stream-${aiMsgId}"></div>
                <div class="oe-actions" style="display: none;">
                    <div class="oe-btn" onclick="regenerateOfflineMessage('${aiMsgId}')" title="重试/重回"><i class="fas fa-sync-alt"></i></div>
                    <div class="oe-btn" onclick="openModifyOffline('${aiMsgId}')" title="修改"><i class="fas fa-pen"></i></div>
                    <div class="oe-btn delete" onclick="deleteOfflineMsgUI('${aiMsgId}')" title="删除"><i class="fas fa-trash"></i></div>
                </div>
            `;
            const dmArea = container.querySelector('.offline-danmaku-area');
            if (dmArea) container.insertBefore(entryDiv, dmArea);
            else container.appendChild(entryDiv);
            textElement = document.getElementById(`stream-${aiMsgId}`);
        }
        
        const sendBtn = document.querySelector('.offline-send-btn');
        if(sendBtn) {
            sendBtn.classList.add('sending');
            sendBtn.innerHTML = '<i class="fas fa-stop"></i>';
        }

        try {
            payload.stream = true;
            let baseUrl = (settings.endpoint || '').replace(/\/$/, '');
            const apiUrl = baseUrl.endsWith('/v1') ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`;
            
            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${settings.apiKey}` },
                body: JSON.stringify(payload),
                signal: currentAiController.signal
            });

            if (!response.ok) throw new Error(`API Error: ${response.status} ${response.statusText}`);

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let fullReply = "";
            let fullReasoning = "";

            while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                
                const chunk = decoder.decode(value);
                const lines = chunk.split('\n').filter(line => line.startsWith('data: '));
                
                for (const line of lines) {
                    const jsonStr = line.replace('data: ', '');
                    if (jsonStr === '[DONE]') continue;
                    
                    try {
                        const data = JSON.parse(jsonStr);
                        const delta = data.choices[0]?.delta || {};
                        const content = delta.content || '';
                        const reasoningDelta = delta.reasoning_content || delta.reasoning || '';
                        if (reasoningDelta) fullReasoning += reasoningDelta;
                        if (content) {
                            fullReply += content;
                            if (textElement) {
                                // 实时通过正则抽取出 JSON 中的 chatResponse 用于流式显示
                                let partialClean = "";
                                const m1 = fullReply.match(/"chatResponse"\s*:\s*"([\s\S]*?)",\s*"/);
                                if (m1) {
                                    partialClean = m1[1];
                                } else {
                                    const m2 = fullReply.match(/"chatResponse"\s*:\s*"([\s\S]*)$/);
                                    if (m2) {
                                        partialClean = m2[1];
                                        // 过滤掉末尾可能截断的多余 JSON 符号
                                        partialClean = partialClean.replace(/\"\s*\}?\s*$/, '');
                                    }
                                }
                                
                                if (partialClean) {
                                    try { partialClean = partialClean.replace(/\\n/g, '\n').replace(/\\"/g, '"'); } catch(e){}
                                    textElement.innerHTML = partialClean.replace(/\*(.*?)\*/g, '<i>*$1*</i>').replace(/「(.*?)」/g, '<b>「$1」</b>').replace(/\n/g, '<br>');
                                } else {
                                    // 【优化】当 AI 还在生成上方的 innerVoice 时，给用户一个缓冲提示，不至于看着像卡死空白
                                    textElement.innerHTML = '<span style="color:#999; font-style:italic;"><i class="fas fa-circle-notch fa-spin"></i> 角色正在构思场景与心理活动...</span>';
                                }
                            }
                        }
                    } catch (e) { /* ignore parse errors */ }
                }
            }
            
            if(sendBtn) {
                sendBtn.classList.remove('sending');
                sendBtn.innerHTML = '<i class="fas fa-arrow-up"></i>';
            }
            if (textElement) textElement.classList.remove('streaming');
            if (entryDiv) entryDiv.querySelector('.oe-actions').style.display = 'flex';

            // 等到流式传输全部完成，统一解析 JSON 数据
            const parsedStreamResponse = splitAIResponseReasoning(fullReply);
            fullReply = parsedStreamResponse.content;
            const responseReasoning = [...new Set([fullReasoning.trim(), parsedStreamResponse.reasoning].filter(Boolean))].join('\n\n');
            let cleanReply = fullReply;
            let hasStatus = false;
            let hasOptions = false;
            let hasDanmaku = false;
            let extractedOptions = [];

            try {
                let jsonStr = fullReply.replace(/^```[a-zA-Z]*\n?/gi, '').replace(/```[\s\S]*$/i, '').trim();
                const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
                if (jsonMatch) {
                    const aiData = JSON.parse(jsonMatch[0]);
                    
                    if (aiData.chatResponse) {
                        cleanReply = aiData.chatResponse;
                        if (textElement) textElement.innerHTML = cleanReply.replace(/\*(.*?)\*/g, '<i>*$1*</i>').replace(/「(.*?)」/g, '<b>「$1」</b>').replace(/\n/g, '<br>');
                    }
                    
                    if (aiData.innerVoice) {
                        hasStatus = true;
                        const state = friend.mindState || {};
                        const v = aiData.innerVoice;
                        state.action = v.behavior || state.action;
                        state.location = v.location || state.location;
                        state.weather = v.weather || state.weather;
                        state.bgm = v.bgm || state.bgm;
                        state.murmur = v.thoughts || state.murmur;
                        state.kaomoji = v.kaomoji || state.kaomoji;
                        if (typeof v.affection === 'number') friend.affection = v.affection;
                        
                        friend.mindState = state;
                        saveFriendsData();
                        refreshMindCardUI(targetChatId, false);
                        if(typeof syncMindBgmToPlayer === 'function') syncMindBgmToPlayer(state.bgm);
                    }
                    
                }
            } catch (e) {
                console.warn("Offline JSON parse failed, fallback text extraction", e);
                const fallbackMatch = fullReply.match(/"chatResponse"\s*:\s*"([\s\S]*?)"(?=\s*,|\s*\})/);
                if (fallbackMatch) {
                    try { cleanReply = fallbackMatch[1].replace(/\\n/g, '\n').replace(/\\"/g, '"'); } catch(ex){}
                } else {
                    // 如果模型彻底无视格式，直接当纯文本处理
                    cleanReply = fullReply.trim();
                }
            }

            // 【关键修复】流式结束后，必须执行一次强制重绘，否则即使 catch 挽救了文本，DOM节点也会一直处于空白死机状态
            if (textElement) {
                textElement.innerHTML = cleanReply.replace(/\*(.*?)\*/g, '<i>*$1*</i>').replace(/「(.*?)」/g, '<b>「$1」</b>').replace(/\n/g, '<br>');
            }

            if (entryDiv && responseReasoning) {
                const reasoningDetails = createReasoningDetails(responseReasoning);
                if (reasoningDetails) entryDiv.insertBefore(reasoningDetails, textElement);
            }

            await saveMessageToHistory(targetChatId, {
                text: cleanReply, type: 'received', senderName: friend.realName,
                customAvatar: friend.avatar, isOffline: true, id: aiMsgId, reasoning: responseReasoning
            });

            // 触发后台静默生成弹幕和选项
            if (typeof generateOfflineExtrasBackground === 'function') {
                generateOfflineExtrasBackground(targetChatId, cleanText || text, cleanReply, settings, friend, {
                    needStatus: false,
                    needDanmaku: typeof isDanmakuOn !== 'undefined' && isDanmakuOn,
                    needOptions: typeof isOfflineOptionsOn !== 'undefined' && isOfflineOptionsOn
                });
            }
            
        } catch (e) {
            if (e.name === 'AbortError') {
                console.log("线下流式生成被用户中止");
                if(sendBtn) {
                    sendBtn.classList.remove('sending');
                    sendBtn.innerHTML = '<i class="fas fa-arrow-up"></i>';
                }
                if (textElement) textElement.classList.remove('streaming');
                if (entryDiv) entryDiv.querySelector('.oe-actions').style.display = 'flex';
                return;
            }
            if (sendBtn) {
                sendBtn.classList.remove('sending');
                sendBtn.innerHTML = '<i class="fas fa-arrow-up"></i>';
            }
            entryDiv?.remove();
            showAiErrorModal('线下模式生成失败（Streaming）', (e && e.message) ? e.message : String(e));
        }

    } else {
        // 非流式情况
        const loadingId = 'loading-' + Date.now();
        const container = document.getElementById('offline-log-container');

        const loadDiv = document.createElement('div');
        loadDiv.id = loadingId;
        loadDiv.className = 'offline-entry ai';
        loadDiv.innerHTML = `
          <div class="oe-name">SYSTEM</div>
          <div class="oe-text"><i class="fas fa-circle-notch fa-spin"></i> 生成中...</div>
        `;

        const dmArea = container.querySelector('.offline-danmaku-area');
        if (dmArea) container.insertBefore(loadDiv, dmArea);
        else container.appendChild(loadDiv);
        container.scrollTop = container.scrollHeight;
        
        try {
            let baseUrl = (settings.endpoint || '').replace(/\/$/, '');
            const apiUrl = baseUrl.endsWith('/v1') ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`;
            
            const sendBtn = document.querySelector('.offline-send-btn');
            if(sendBtn) {
                sendBtn.classList.add('sending');
                sendBtn.innerHTML = '<i class="fas fa-stop"></i>';
            }

            const res = await fetch(apiUrl, { 
                method: 'POST', 
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${settings.apiKey}` }, 
                body: JSON.stringify(payload),
                signal: currentAiController.signal
            });

            const resText = await res.clone().text().catch(() => '');

            document.getElementById(loadingId)?.remove();
            if (sendBtn) {
                sendBtn.classList.remove('sending');
                sendBtn.innerHTML = '<i class="fas fa-arrow-up"></i>';
            }

            if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}\n\n${resText}`);

            let data = null;
            try {
                data = await res.json();
            } catch (e) {
                throw new Error(`响应不是 JSON（或被网关改写）\n\n${resText}`);
            }

            const responseMessage = data?.choices?.[0]?.message || {};
            const parsedResponse = splitAIResponseReasoning(responseMessage.content, responseMessage);
            let fullReply = parsedResponse.content;
            const responseReasoning = parsedResponse.reasoning;
            if (!fullReply.trim()) {
                showAiErrorModal('线下生成空回', 'choices[0].message.content 为空');
                return;
            }

            let cleanReply = fullReply;
            let hasStatus = false;
            let hasOptions = false;
            let hasDanmaku = false;
            let extractedOptions = [];

            try {
                let jsonStr = fullReply.replace(/^```[a-zA-Z]*\n?/gi, '').replace(/```[\s\S]*$/i, '').trim();
                const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
                if (jsonMatch) {
                    const aiData = JSON.parse(jsonMatch[0]);
                    if (aiData.chatResponse) cleanReply = aiData.chatResponse;
                    
                    if (aiData.innerVoice) {
                        hasStatus = true;
                        const state = friend.mindState || {};
                        const v = aiData.innerVoice;
                        state.action = v.behavior || state.action;
                        state.location = v.location || state.location;
                        state.weather = v.weather || state.weather;
                        state.bgm = v.bgm || state.bgm;
                        state.murmur = v.thoughts || state.murmur;
                        state.kaomoji = v.kaomoji || state.kaomoji;
                        if (typeof v.affection === 'number') friend.affection = v.affection;
                        
                        friend.mindState = state;
                        saveFriendsData();
                        refreshMindCardUI(targetChatId, false);
                        if(typeof syncMindBgmToPlayer === 'function') syncMindBgmToPlayer(state.bgm);
                    }
                    
                }
            } catch (e) {
                console.warn("Offline JSON parse failed, fallback", e);
                const fallbackMatch = fullReply.match(/"chatResponse"\s*:\s*"([\s\S]*?)"(?=\s*,|\s*\})/);
                if (fallbackMatch) {
                    try { cleanReply = fallbackMatch[1].replace(/\\n/g, '\n').replace(/\\"/g, '"'); } catch(ex){}
                }
            }

            const aiMsgId = 'off_ai_' + Date.now();
            if (isLookingOffline) {
                appendOfflineEntry('ai', cleanReply, friend.realName, aiMsgId, responseReasoning);
            }
            
            saveMessageToHistory(targetChatId, {
                text: cleanReply, type: 'received', senderName: friend.realName,
                customAvatar: friend.avatar, isOffline: true, id: aiMsgId, reasoning: responseReasoning
            });
            
            // 触发后台静默生成弹幕和选项
            if (typeof generateOfflineExtrasBackground === 'function') {
                generateOfflineExtrasBackground(targetChatId, cleanText || text, cleanReply, settings, friend, {
                    needStatus: false,
                    needDanmaku: typeof isDanmakuOn !== 'undefined' && isDanmakuOn,
                    needOptions: typeof isOfflineOptionsOn !== 'undefined' && isOfflineOptionsOn
                });
            }

        } catch (e) {
            if (e.name === 'AbortError') {
                console.log("线下非流式生成被用户中止");
                document.getElementById(loadingId)?.remove();
                const sendBtn = document.querySelector('.offline-send-btn');
                if (sendBtn) {
                    sendBtn.classList.remove('sending');
                    sendBtn.innerHTML = '<i class="fas fa-arrow-up"></i>';
                }
                return;
            }
            document.getElementById(loadingId)?.remove();
            const sendBtn = document.querySelector('.offline-send-btn');
            if (sendBtn) {
                sendBtn.classList.remove('sending');
                sendBtn.innerHTML = '<i class="fas fa-arrow-up"></i>';
            }
            showAiErrorModal('线下模式生成失败', (e && e.message) ? e.message : String(e));
        }
    }
}
// END: 替换结束


// [辅助函数] 从文本更新状态
function updateMindStateFromText(statusBlock, charId) {
    parseAndApplyMindStateBlock(charId, statusBlock);
}


// 6. 数据管理辅助函数
async function deleteOfflineMessage(msgId) {
    let history = await loadChatHistory(currentChatId);
    if (history) {
        history = history.filter(m => m.id !== msgId);
        await IDB.set(scopedChatKey(currentChatId), history);
    }
}

async function updateOfflineMessage(msgId, newText) {
    let history = await loadChatHistory(currentChatId);
    if (history) {
        const msg = history.find(m => m.id === msgId);
        if(msg) {
            msg.text = newText;
            await IDB.set(scopedChatKey(currentChatId), history);
        }
    }
}
/* =========================================
   [新增] 线下模式操作逻辑 (Modify/Delete/Settings)
   ========================================= */

// 1. 删除消息
window.deleteOfflineMsgUI = async function(msgId) {
    if(!confirm("确定删除这条记录吗？")) return;
    
    // 界面删除
    const el = document.querySelector(`.offline-entry[data-msg-id="${msgId}"]`);
    if(el) el.remove();
    
    // 数据删除
    await deleteOfflineMessage(msgId); 
}

// 2. 修改消息 (打开独立页面)
window.openModifyOffline = function(msgId) {
    const el = document.querySelector(`.offline-entry[data-msg-id="${msgId}"]`);
    if(!el) return;
    
    // 获取原始文本，避免把 markdownOnly 的展示替换带回编辑器
    let rawText = el.dataset.msgText !== undefined ? el.dataset.msgText : el.querySelector('.oe-text').innerText;
    
    currentModifyingMsgId = msgId;
    document.getElementById('modify-text-input').value = rawText;
    document.getElementById('offline-modify-page').classList.add('active');
}

window.closeModifyPage = function() {
    document.getElementById('offline-modify-page').classList.remove('active');
    currentModifyingMsgId = null;
}

window.confirmModifyOffline = async function() {
    if(!currentModifyingMsgId) return;
    
    const newText = document.getElementById('modify-text-input').value;
    
    // UI 更新
    const el = document.querySelector(`.offline-entry[data-msg-id="${currentModifyingMsgId}"]`);
    if(el) {
        el.dataset.msgText = newText;
        const displayText = el.classList.contains('ai') ? applyMarkdownOnlyRegexForDisplay(newText, 'ai') : newText;
        let formattedText = displayText
            .replace(/\*(.*?)\*/g, '<i>*$1*</i>')
            .replace(/「(.*?)」/g, '<b>「$1」</b>')
            .replace(/\n/g, '<br>');
        el.querySelector('.oe-text').innerHTML = formattedText;
    }
    
    // 数据更新
    await updateOfflineMessage(currentModifyingMsgId, newText);
    
    closeModifyPage();
}

// 3. 收藏
window.collectOffline = function(msgId) {
    alert("已加入收藏 (Demo)");
}

// 4. 线下设置面板逻辑
window.toggleOfflineSettings = function() {
    const panel = document.getElementById('offline-settings-panel');
    const isActive = panel.classList.contains('active');
    
    if(!isActive) {
        // 刷新预设下拉列表
        const select = document.getElementById('offline-active-preset');
        // ====== 增加不使用预设的选项 ======
        select.innerHTML = '<option value="">── 不使用预设 ──</option>';
        tavernPresets.forEach(p => {
            const opt = document.createElement('option');
            opt.value = p.id;
            opt.text = p.name;
            select.appendChild(opt);
        });
        select.value = offlineConfig.activePresetId;
        if(document.getElementById('offline-min-len')) {
            document.getElementById('offline-min-len').value = offlineConfig.minLength || 50;
            document.getElementById('off-min-len-val').innerText = offlineConfig.minLength || 50;
        }
        document.getElementById('offline-max-len').value = offlineConfig.maxLength;
        document.getElementById('off-len-val').innerText = offlineConfig.maxLength;
        
        panel.classList.add('active');
    } else {
        panel.classList.remove('active');
    }
}


/* =========================================
   [新增] 预设 (Presets) APP 逻辑
   ========================================= */
let currentEditingPresetId = null;

window.openPresetsApp = function() {
    document.getElementById('presetsApp').classList.add('open');
    renderPresetsList();
}
window.closePresetsApp = function() {
    document.getElementById('presetsApp').classList.remove('open');
}

function renderPresetsList() {
    const container = document.getElementById('presets-list-container');
    if (!container) return;
    
    container.innerHTML = '';
    
    if (!Array.isArray(tavernPresets) || tavernPresets.length === 0) {
        container.innerHTML = '<div style="text-align:center; color:#aaa; font-size: calc(12px * var(--font-scale)); padding:40px 20px;">暂无预设，点击右上角新建一个吧</div>';
        return;
    }
    
    tavernPresets.forEach(p => {
        let scripts = p.regexScripts || [];
        
        const card = document.createElement('div');
        card.style.cssText = `
            background: #fff;
            border-radius: 12px;
            padding: 15px;
            margin-bottom: 12px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.04);
            border: 1px solid ${p.id === offlineConfig.activePresetId ? '#222' : '#f0f0f0'};
            cursor: pointer;
            transition: 0.2s;
            position: relative;
        `;
        
        if (p.id === offlineConfig.activePresetId) {
            card.style.transform = 'translateY(-2px)';
            card.style.boxShadow = '0 4px 12px rgba(0,0,0,0.08)';
        }
        
        card.onclick = (e) => {
            if (e.target.closest('button')) return;
            openPresetEditor(p.id);
        };
        
          card.innerHTML = `
              <div style="display:flex; justify-content:space-between; align-items:center;">
                  <div style="flex:1; padding-right:10px;">
                      <div style="display:flex; align-items:center; gap:8px;">
                          <h4 style="margin:0; font-size: calc(15px * var(--font-scale)); color:#222; font-weight:700; line-height:1.3;">${p.name ? p.name.replace(/[&<>'"]/g, match => ({ '&': '&', '<': '<', '>': '>', "'": '&#39;', '"': '"' })[match]) : '未命名预设'}</h4>
                      </div>
                  </div>
              </div>
          `;
        
        container.appendChild(card);
    });
}

window.applyOfflinePreset = function(id) {
    offlineConfig.activePresetId = id;
    localStorage.setItem(OFFLINE_CONFIG_KEY, JSON.stringify(offlineConfig));
    renderPresetsList();
    if(typeof showToast === 'function') showToast("预设已应用");
}

window.createNewPreset = function() {
    openPresetEditor(null);
}



window.closePresetEditor = function() {
    let listPane = document.getElementById('preset-list-pane');
    let editorPane = document.getElementById('preset-editor-pane');
    if (listPane) listPane.style.display = 'flex';
    if (editorPane) editorPane.style.display = 'none';
}



window.deleteCurrentPreset = function() {
    if(!currentEditingPresetId) return;
    if(confirm('Delete this preset?')) {
        tavernPresets = tavernPresets.filter(p => p.id !== currentEditingPresetId);
        localStorage.setItem(PRESETS_DATA_KEY, JSON.stringify(tavernPresets));
        renderPresetsList();
        closePresetEditor();
    }
}
// 在 saveOfflineConfig 中保存背景和CSS
window.saveOfflineConfig = function() {
    offlineConfig.activePresetId = document.getElementById('offline-active-preset').value;
    if(document.getElementById('offline-min-len')) {
        offlineConfig.minLength = document.getElementById('offline-min-len').value;
    }
    offlineConfig.maxLength = document.getElementById('offline-max-len').value;
    
    // 新增：保存背景和CSS
    offlineConfig.bgImage = document.getElementById('offline-bg-input').value;
    offlineConfig.customCSS = document.getElementById('offline-custom-css').value;
    offlineConfig.streamingEnabled = document.getElementById('offline-streaming-toggle').checked;

    // 【修复】保存文风字段
    const writingStyleEl = document.getElementById('offline-writing-style');
    if (writingStyleEl) {
        const isGroup = (typeof currentChatType !== 'undefined' && currentChatType === 'group');
        if (isGroup) {
            offlineConfig.writingStyleGroup = writingStyleEl.value;
        } else {
            offlineConfig.writingStyle = writingStyleEl.value;
        }
    }
    
    localStorage.setItem(OFFLINE_CONFIG_KEY, JSON.stringify(offlineConfig));
    applyOfflineVisuals();
}

// 新增：应用视觉效果函数
function applyOfflineVisuals() {
    // 1. 背景图（自定义配置覆盖）
    const bgLayer = document.getElementById('offline-bg-layer');
    if (offlineConfig.bgImage) {
        bgLayer.style.backgroundImage = `url('${offlineConfig.bgImage}')`;
        bgLayer.style.opacity = '1'; // 确保不透明
        bgLayer.style.filter = 'none'; // 去掉默认的模糊
    }
    // 没有自定义背景时，保持调用方已设置的角色/群头像背景，不清空

    // 2. CSS
    let styleTag = document.getElementById('offline-dynamic-style');
    if (!styleTag) {
        styleTag = document.createElement('style');
        styleTag.id = 'offline-dynamic-style';
        document.head.appendChild(styleTag);
    }
    styleTag.innerHTML = offlineConfig.customCSS || '';
}

/* =========================================
   [新增] 单聊视觉美化设置应用函数
   ========================================= */
function applySingleChatVisualSettings(chatId) {
    const friend = friendsData[chatId];
    if (!friend) return;
    const settings = friend.chatSettings || {};

    const chatMessages = document.getElementById('chatMessages');
    if (chatMessages) {
        chatMessages.style.backgroundImage = settings.chatBgUrl ? `url(${settings.chatBgUrl})` : '';
        if (settings.chatBgUrl) {
            chatMessages.style.backgroundSize = 'cover';
            chatMessages.style.backgroundPosition = 'center';
        }
        chatMessages.style.fontSize = settings.fontSize ? settings.fontSize + 'px' : '';
    }

    let styleEl = document.getElementById('single-chat-custom-css-style');
    if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'single-chat-custom-css-style';
        document.head.appendChild(styleEl);
    }
    // 单人 CSS 为空时，回退使用全局聊天 CSS
    if (settings.customCss) {
        styleEl.textContent = settings.customCss;
    } else {
        const savedTheme = JSON.parse(localStorage.getItem(THEME_KEY) || '{}');
        styleEl.textContent = savedTheme.globalChatCSS || '';
    }

    const chatLayer = document.getElementById('chatLayer');
    if (chatLayer) {
        chatLayer.className = chatLayer.className.replace(/\bbubble-theme-\S+/g, '').trim();
        if (settings.bubbleTheme) {
            chatLayer.classList.add(`bubble-theme-${settings.bubbleTheme}`);
        }
    }
}

window.selectCsSingleBubbleTheme = function(theme, btn) {
    document.querySelectorAll('.cs-bubble-theme-btn').forEach(b => { b.style.outline = ''; });
    if (btn) btn.style.outline = '2px solid #007aff';
    if (currentChatId && friendsData[currentChatId]) {
        if (!friendsData[currentChatId].chatSettings) friendsData[currentChatId].chatSettings = {};
        friendsData[currentChatId].chatSettings.bubbleTheme = theme;
    }
};

window.handleCsChatBgUpload = function(input) {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        const el = document.getElementById('cs-chat-bg-url');
        if (el) el.value = e.target.result;
    };
    reader.readAsDataURL(file);
};

const OFFLINE_STYLE_PRESETS_KEY = 'myCoolPhone_offlineStylePresets';

function loadOfflineStylePresetsToUI() {
    const sel = document.getElementById('offline-style-preset-select');
    if (!sel) return;
    const presets = JSON.parse(localStorage.getItem(OFFLINE_STYLE_PRESETS_KEY) || '{}');
    sel.innerHTML = '<option value="">── 选择文风预设 ──</option>';
    Object.keys(presets).forEach(k => {
        const opt = document.createElement('option');
        opt.value = k; opt.text = k;
        sel.appendChild(opt);
    });
}

window.saveOfflineStylePreset = function() {
    const name = (document.getElementById('offline-style-preset-name')?.value || '').trim();
    if (!name) { if (typeof showToast === 'function') showToast('请输入文风预设名称'); return; }
    
    const styleText = document.getElementById('offline-writing-style')?.value || '';
    if (!styleText) { if (typeof showToast === 'function') showToast('请先输入文风内容'); return; }

    const presets = JSON.parse(localStorage.getItem(OFFLINE_STYLE_PRESETS_KEY) || '{}');
    presets[name] = styleText;
    localStorage.setItem(OFFLINE_STYLE_PRESETS_KEY, JSON.stringify(presets));
    
    document.getElementById('offline-style-preset-name').value = '';
    loadOfflineStylePresetsToUI();
    if (typeof showToast === 'function') showToast(`文风预设 "${name}" 已保存 ✓`);
};

window.applyOfflineStylePreset = function() {
    const sel = document.getElementById('offline-style-preset-select');
    const name = sel ? sel.value : '';
    if (!name) return;
    
    const presets = JSON.parse(localStorage.getItem(OFFLINE_STYLE_PRESETS_KEY) || '{}');
    const text = presets[name];
    if (text !== undefined) {
        const writingStyleEl = document.getElementById('offline-writing-style');
        if (writingStyleEl) writingStyleEl.value = text;
        if (typeof showToast === 'function') showToast(`已应用文风：${name}`);
    }
};

window.deleteOfflineStylePreset = function() {
    const sel = document.getElementById('offline-style-preset-select');
    const name = sel ? sel.value : '';
    if (!name) { if (typeof showToast === 'function') showToast('请先选择一个预设'); return; }
    
    if (!confirm(`删除文风预设 "${name}"？`)) return;
    
    const presets = JSON.parse(localStorage.getItem(OFFLINE_STYLE_PRESETS_KEY) || '{}');
    delete presets[name];
    localStorage.setItem(OFFLINE_STYLE_PRESETS_KEY, JSON.stringify(presets));
    
    loadOfflineStylePresetsToUI();
    if (typeof showToast === 'function') showToast('已删除 · Deleted');
};

// 修改 toggleOfflineSettings 以填充新数据
const originalToggleOffline = window.toggleOfflineSettings;
window.toggleOfflineSettings = function() {
    // 先调用原逻辑显示面板
    originalToggleOffline();
    
    const panel = document.getElementById('offline-settings-panel');
    if(panel.classList.contains('active')) {
        // 填充新字段
        document.getElementById('offline-bg-input').value = offlineConfig.bgImage || '';
        document.getElementById('offline-custom-css').value = offlineConfig.customCSS || '';
        document.getElementById('offline-streaming-toggle').checked = !!offlineConfig.streamingEnabled;
        
        // 【修复】根据单聊和群聊回填及提示不同文风
        const writingStyleEl = document.getElementById('offline-writing-style');
        if (writingStyleEl) {
            const isGroup = (typeof currentChatType !== 'undefined' && currentChatType === 'group');
            const badge = document.getElementById('writing-style-mode-badge');
            if (badge) {
                badge.innerText = isGroup ? '群聊模式' : '单聊模式';
                badge.style.background = isGroup ? '#fff0f6' : '#f6ffed';
                badge.style.color = isGroup ? '#eb2f96' : '#52c41a';
            }
            
            const builtinDisplay = document.getElementById('builtin-writing-style-display');
            if (builtinDisplay) {
                const singleBuiltin = "采用真实互动小说文风。使用感官细节和动作描写，将情绪与内心自然融入叙事中。叙事节奏张弛有度地交织。保持文字的流畅与真实感。";
                const groupBuiltin = "采用写实的群像文风。聚焦多角色场景下的自然交互，遵循各自人设与说话习惯，体现角色间的互动。通过动作与神态穿插来推进群聊画面。对话要符合多人聊天的真实节奏与临场感。";
                builtinDisplay.innerHTML = `<strong style="color:#07c160;">内置默认文风：</strong><br>${isGroup ? groupBuiltin : singleBuiltin}`;
            }
            
            writingStyleEl.value = isGroup ? (offlineConfig.writingStyleGroup || '') : (offlineConfig.writingStyle || '');
        }
        
        if (typeof loadOfflineStylePresetsToUI === 'function') {
            loadOfflineStylePresetsToUI();
        }
    }
}

// 在 openOfflineMode 打开时也应用一下视觉
const originalOpenOffline = window.openOfflineMode;
window.openOfflineMode = function() {
    originalOpenOffline();
    applyOfflineVisuals();
}
// === 预设导入导出 ===
window.exportPresets = function() {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(tavernPresets, null, 2));
    const a = document.createElement('a');
    a.href = dataStr;
    a.download = "my_presets_" + Date.now() + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
}

window.triggerImportPresets = function() {
    document.getElementById('preset-import-file').click();
}

// === 预设导入导出 ===
window.exportPresets = function() {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(tavernPresets, null, 2));
    const a = document.createElement('a');
    a.href = dataStr;
    a.download = "my_presets_" + Date.now() + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
}

window.triggerImportPresets = function() {
    document.getElementById('preset-import-file').click();
}

// === 预设导入导出 ===
window.exportPresets = function() {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(tavernPresets, null, 2));
    const a = document.createElement('a');
    a.href = dataStr;
    a.download = "my_presets_" + Date.now() + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
}

window.triggerImportPresets = function() {
    document.getElementById('preset-import-file').click();
}

// === 预设导入导出 ===
window.exportPresets = function() {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(tavernPresets, null, 2));
    const a = document.createElement('a');
    a.href = dataStr;
    a.download = "my_presets_" + Date.now() + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
}

window.triggerImportPresets = function() {
    document.getElementById('preset-import-file').click();
}

window.handleImportPresets = function(input) {
    const file = input.files[0];
    if (!file) return;
    
    // 获取文件名（去除后缀），作为找不到名字时的兜底
    const fileName = file.name.replace(/\.[^/.]+$/, ""); 
    const reader = new FileReader();
    
    reader.onload = function(e) {
        try {
            const json = JSON.parse(e.target.result);
            
            // 兼容酒馆原生的多种导出格式（数组、包装对象、单对象）
            let importedPresets = [];
            if (Array.isArray(json)) {
                importedPresets = json;
            } else if (json && typeof json === 'object') {
                if (Array.isArray(json.data)) {
                    importedPresets = json.data;
                } else {
                    // 放宽限制：只要是 JSON 对象，都尝试进行解析
                    importedPresets = [json];
                }
            } else {
                throw new Error("文件格式错误，应为 JSON 对象或数组");
            }
            
            // 规范化预设结构，深度兼容酒馆专用字段
            importedPresets = importedPresets.map(p => {
                if (!p.id) p.id = 'preset_' + Date.now() + '_' + Math.floor(Math.random()*10000);
                // 优先使用文件里的名字，没有就用文件名
                if (!p.name) p.name = p.name || fileName || 'Imported Preset';
                
                if (!p.regexScripts) p.regexScripts = [];
                if (!p.generationParams) {
                    p.generationParams = {
                        temperature: p.temperature,
                        top_p: p.top_p,
                        top_k: p.top_k,
                        min_p: p.min_p,
                        top_a: p.top_a,
                        frequency_penalty: p.frequency_penalty,
                        presence_penalty: p.presence_penalty,
                        repetition_penalty: p.repetition_penalty,
                        max_tokens: p.openai_max_tokens
                    };
                }

                // 1. 基础字段映射
                if (p.system_prompt && !p.systemPrompt) p.systemPrompt = p.system_prompt;
                if (p.description && !p.systemPrompt) p.systemPrompt = p.description;
                if (p.jailbreak_prompt && !p.jailbreak) p.jailbreak = p.jailbreak_prompt;
                if (p.post_history_instructions && !p.jailbreak) p.jailbreak = p.post_history_instructions;
                // 2. 特殊处理：SillyTavern 的多 Prompt 阵列格式
                if (p.prompts && Array.isArray(p.prompts)) {
                    let enabledPromptIds = [];
                    // 解析酒馆里的勾选状态
                    if (p.prompt_order && Array.isArray(p.prompt_order)) {
                        const globalOrder = p.prompt_order.find(o => o.character_id === 100000 || o.character_id === 100001) || p.prompt_order[0];
                        if (globalOrder && Array.isArray(globalOrder.order)) {
                            enabledPromptIds = globalOrder.order.filter(item => item.enabled !== false).map(item => item.identifier);
                        }
                    }
                    
                    p.prompts.forEach(pr => {
                        if (p.prompt_order) {
                            pr.enabled = enabledPromptIds.includes(pr.identifier);
                        } else {
                            pr.enabled = pr.enabled !== false;
                        }
                        // 兜底命名
                        if (!pr.name) pr.name = pr.identifier || "提示词片段";
                    });
                    p.prompts = getOrderedPresetPrompts(p);

                    const firstNamedPrompt = p.prompts.find(pr => pr && pr.name);
                    if ((!p.name || p.name === fileName) && firstNamedPrompt && firstNamedPrompt.name) {
                        p.name = firstNamedPrompt.name;
                    }

                    // 将启用的部分拼合成用于 AI 发送的实际 System Prompt
                    p.systemPrompt = p.prompts.filter(pr => pr.enabled).map(pr => pr.content).join('\n\n');
                    
                } else if (p.system_prompt || p.description || p.systemPrompt) {
                    // 兼容旧预设：转换为单一条目
                    let sp = p.systemPrompt || p.system_prompt || p.description;
                    p.prompts = [{
                        identifier: 'default_sys',
                        name: 'Main Prompt (主提示词)',
                        content: sp,
                        enabled: true
                    }];
                    p.systemPrompt = sp;
                } else {
                    p.prompts = [];
                }


                // 3. 提取正则表达式 (基础正则)
                if (p.regex && typeof p.regex === 'string') {
                    p.regexScripts.push({ regex: p.regex, flags: 'g', replace: '' });
                }
                if (Array.isArray(p.regexes)) {
                    p.regexScripts = [...p.regexScripts, ...p.regexes.map(r => ({
                        regex: r.regex || r.pattern || '', 
                        flags: r.flags || 'g', 
                        replace: r.replace || r.replacement || '',
                        placement: normalizeImportedRegexPlacement(r.placement),
                        markdownOnly: r.markdownOnly === true
                    }))];
                }

                // 4. 特殊处理：SillyTavern 嵌套在 extensions 里的 regex_scripts
                if (p.extensions && p.extensions.regex_scripts && Array.isArray(p.extensions.regex_scripts)) {
                    p.extensions.regex_scripts.forEach(r => {
                        if (r.disabled) return; // 忽略被禁用的正则
                        let pat = r.findRegex || '';
                        let flg = 'g';
                        // 酒馆导出的正则经常自带斜杠 /pattern/gi，需要剥离出来适配
                        const match = pat.match(/^\/(.*?)\/([a-z]*)$/i);
                        if (match) {
                            pat = match[1];
                            flg = match[2] || 'g';
                        }
                        p.regexScripts.push({
                            regex: pat,
                            flags: flg,
                            replace: r.replaceString || '',
                            placement: normalizeImportedRegexPlacement(r.placement),
                            markdownOnly: r.markdownOnly === true
                        });
                    });
                }

                return p;
            });

            // 合并或覆盖
            if(confirm(`识别到预设 [${importedPresets[0].name}]\n导入将追加到现有预设，点击【确定】追加，点击【取消】则清空旧预设只保留本次导入的。`)) {
                tavernPresets = [...tavernPresets, ...importedPresets];
            } else {
                tavernPresets = importedPresets;
            }
            // IDB.set returns a promise, but this is inside FileReader onload which is not async
            // We can just use an IIFE
            (async () => {
                await IDB.set(PRESETS_DATA_KEY, tavernPresets);
                renderPresetsList();
                loadGenerationPresetsToUI();
                alert("导入成功！");
            })();
        } catch (err) {
            alert("解析失败: " + err.message);
        }
        input.value = '';
    };
    reader.readAsText(file);
}

// === 正则脚本编辑器逻辑 ===

// 用户输入没有 markdownOnly 展示阶段，选择该位置时禁用并取消勾选
window.handleRegexPlacementChange = function(select) {
    const item = select.closest('.regex-script-item');
    const markdown = item && item.querySelector('.r-markdown');
    if (!markdown) return;
    const isUser = select.value === 'user';
    if (isUser) markdown.checked = false;
    markdown.disabled = isUser;
};

// 渲染脚本列表
function renderRegexList(scripts) {
    const container = document.getElementById('pe-regex-container');
    container.innerHTML = '';

    const escapeAttr = (str) => String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    (scripts || []).forEach((script, index) => {
        const div = document.createElement('div');
        const placement = script.placement || 'ai';
        div.className = 'regex-script-item';
        div.dataset.originalIndex = String(index);
        div.style.cssText = 'background:#fff; border:1px solid #ececec; border-radius:16px; padding:14px; box-shadow:0 2px 10px rgba(0,0,0,0.03); display:flex; flex-direction:column; gap:12px;';
        div.innerHTML = `
            <div class="regex-row" style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
                <div style="display:flex; align-items:center; gap:8px; min-width:0;">
                    <span style="font-size: calc(10px * var(--font-scale)); color:#999; letter-spacing:1px; font-weight:700; text-transform:uppercase;">Regex Script</span>
                    <span style="font-size: calc(12px * var(--font-scale)); color:#222; font-weight:700;">#${index + 1}</span>
                </div>
                <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
                    <div style="display:flex; align-items:center; gap:6px; background:#f6f6f6; border:1px solid #ececec; border-radius:999px; padding:4px 10px;">
                        <span style="font-size: calc(10px * var(--font-scale)); color:#999; letter-spacing:0.8px; font-weight:700; text-transform:uppercase;">Flags</span>
                        <input type="text" class="regex-flags r-flags" placeholder="g" value="${escapeAttr(script.flags || 'g')}" style="width:36px; border:none; background:transparent; outline:none; font-size: calc(12px * var(--font-scale)); color:#222; font-weight:700; padding:0; text-align:center;">
                    </div>
                    <i class="fas fa-trash btn-del-regex" onclick="this.closest('.regex-script-item').remove()" style="width:30px; height:30px; border-radius:10px; background:#f8f8f8; border:1px solid #ececec; color:#999; display:flex; align-items:center; justify-content:center; cursor:pointer;" title="删除正则"></i>
                </div>
            </div>
            <div class="regex-row" style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
                <div style="display:flex; align-items:center; gap:8px;">
                    <span style="font-size: calc(10px * var(--font-scale)); color:#999; letter-spacing:1px; font-weight:700; text-transform:uppercase;">Placement</span>
                    <select class="r-placement" onchange="handleRegexPlacementChange(this)" style="border:1px solid #e9e9e9; border-radius:8px; background:#fafafa; padding:5px 8px; font-size: calc(12px * var(--font-scale)); color:#333; outline:none;">
                        <option value="user" ${placement === 'user' ? 'selected' : ''}>用户输入</option>
                        <option value="ai" ${placement === 'ai' ? 'selected' : ''}>AI 输出</option>
                        <option value="think" ${placement === 'think' ? 'selected' : ''}>思考内容</option>
                    </select>
                </div>
                <label style="display:flex; align-items:center; gap:6px; font-size: calc(11px * var(--font-scale)); color:#666; cursor:pointer;">
                    <input type="checkbox" class="r-markdown" ${script.markdownOnly && placement !== 'user' ? 'checked' : ''} ${placement === 'user' ? 'disabled' : ''}> 仅 Markdown 展示
                </label>
            </div>
            <div style="display:flex; flex-direction:column; gap:6px;">
                <div style="font-size: calc(10px * var(--font-scale)); color:#999; letter-spacing:1px; font-weight:700; text-transform:uppercase;">Find Regex</div>
                <textarea class="regex-input r-pattern" rows="3" placeholder="输入要匹配的正则，例如：\\(.*?\\)" style="width:100%; border:1px solid #e9e9e9; border-radius:12px; background:#fafafa; padding:12px; font-size: calc(13px * var(--font-scale)); line-height:1.6; color:#333; resize:vertical; outline:none; box-sizing:border-box; font-family:Consolas, Monaco, monospace;">${escapeAttr(script.regex || '')}</textarea>
            </div>
            <div style="display:flex; flex-direction:column; gap:6px;">
                <div style="font-size: calc(10px * var(--font-scale)); color:#999; letter-spacing:1px; font-weight:700; text-transform:uppercase;">Replace String</div>
                <textarea class="regex-input r-replace" rows="2" placeholder="替换内容；留空表示删除匹配文本" style="width:100%; border:1px solid #e9e9e9; border-radius:12px; background:#fafafa; padding:12px; font-size: calc(13px * var(--font-scale)); line-height:1.6; color:#333; resize:vertical; outline:none; box-sizing:border-box; font-family:Consolas, Monaco, monospace;">${escapeAttr(script.replace || '')}</textarea>
            </div>
        `;
        container.appendChild(div);
    });
}

// 添加新脚本空行
window.addRegexScriptItem = function() {
    const container = document.getElementById('pe-regex-container');
    const index = container.querySelectorAll('.regex-script-item').length + 1;
    const div = document.createElement('div');
    div.className = 'regex-script-item';
    div.style.cssText = 'background:#fff; border:1px solid #ececec; border-radius:16px; padding:14px; box-shadow:0 2px 10px rgba(0,0,0,0.03); display:flex; flex-direction:column; gap:12px;';
    div.innerHTML = `
        <div class="regex-row" style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
            <div style="display:flex; align-items:center; gap:8px; min-width:0;">
                <span style="font-size: calc(10px * var(--font-scale)); color:#999; letter-spacing:1px; font-weight:700; text-transform:uppercase;">Regex Script</span>
                <span style="font-size: calc(12px * var(--font-scale)); color:#222; font-weight:700;">#${index}</span>
            </div>
            <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
                <div style="display:flex; align-items:center; gap:6px; background:#f6f6f6; border:1px solid #ececec; border-radius:999px; padding:4px 10px;">
                    <span style="font-size: calc(10px * var(--font-scale)); color:#999; letter-spacing:0.8px; font-weight:700; text-transform:uppercase;">Flags</span>
                    <input type="text" class="regex-flags r-flags" placeholder="g" value="g" style="width:36px; border:none; background:transparent; outline:none; font-size: calc(12px * var(--font-scale)); color:#222; font-weight:700; padding:0; text-align:center;">
                </div>
                <i class="fas fa-trash btn-del-regex" onclick="this.closest('.regex-script-item').remove()" style="width:30px; height:30px; border-radius:10px; background:#f8f8f8; border:1px solid #ececec; color:#999; display:flex; align-items:center; justify-content:center; cursor:pointer;" title="删除正则"></i>
            </div>
        </div>
        <div class="regex-row" style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
            <div style="display:flex; align-items:center; gap:8px;">
                <span style="font-size: calc(10px * var(--font-scale)); color:#999; letter-spacing:1px; font-weight:700; text-transform:uppercase;">Placement</span>
                <select class="r-placement" onchange="handleRegexPlacementChange(this)" style="border:1px solid #e9e9e9; border-radius:8px; background:#fafafa; padding:5px 8px; font-size: calc(12px * var(--font-scale)); color:#333; outline:none;">
                    <option value="user">用户输入</option>
                    <option value="ai" selected>AI 输出</option>
                    <option value="think">思考内容</option>
                </select>
            </div>
            <label style="display:flex; align-items:center; gap:6px; font-size: calc(11px * var(--font-scale)); color:#666; cursor:pointer;">
                <input type="checkbox" class="r-markdown"> 仅 Markdown 展示
            </label>
        </div>
        <div style="display:flex; flex-direction:column; gap:6px;">
            <div style="font-size: calc(10px * var(--font-scale)); color:#999; letter-spacing:1px; font-weight:700; text-transform:uppercase;">Find Regex</div>
            <textarea class="regex-input r-pattern" rows="3" placeholder="输入要匹配的正则，例如：\\(.*?\\)" style="width:100%; border:1px solid #e9e9e9; border-radius:12px; background:#fafafa; padding:12px; font-size: calc(13px * var(--font-scale)); line-height:1.6; color:#333; resize:vertical; outline:none; box-sizing:border-box; font-family:Consolas, Monaco, monospace;"></textarea>
        </div>
        <div style="display:flex; flex-direction:column; gap:6px;">
            <div style="font-size: calc(10px * var(--font-scale)); color:#999; letter-spacing:1px; font-weight:700; text-transform:uppercase;">Replace String</div>
            <textarea class="regex-input r-replace" rows="2" placeholder="替换内容；留空表示删除匹配文本" style="width:100%; border:1px solid #e9e9e9; border-radius:12px; background:#fafafa; padding:12px; font-size: calc(13px * var(--font-scale)); line-height:1.6; color:#333; resize:vertical; outline:none; box-sizing:border-box; font-family:Consolas, Monaco, monospace;"></textarea>
        </div>
    `;
    container.appendChild(div);
}

// 应用正则脚本
window.applyRegexScripts = function(text, scripts) {
    if (!text || !scripts || !scripts.length) return text;
    let result = text;
    scripts.forEach(s => {
        if (!s.regex) return;
        try {
            const reg = new RegExp(s.regex, s.flags || 'g');
            // 支持 \n 等转义字符在替换文本里的映射
            let rText = s.replace || '';
            rText = rText.replace(/\\n/g, '\n').replace(/\\t/g, '\t');
            result = result.replace(reg, rText);
        } catch (e) {
            console.error("Regex Script Error:", e);
        }
    });
    return result;
}

// === 多条目提示词编辑器：保留原字段，顺序与 prompt_order 同步 ===
function createPresetPromptIdentifier() {
    return 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

function bindPresetPromptDrag(item, handle) {
    let activePointerId = null;

    const onMove = event => {
        if (event.pointerId !== activePointerId) return;
        event.preventDefault();
        const container = item.parentElement;
        if (!container) return;
        const siblings = Array.from(container.querySelectorAll('.preset-prompt-item')).filter(el => el !== item);
        const next = siblings.find(el => {
            const rect = el.getBoundingClientRect();
            return event.clientY < rect.top + rect.height / 2;
        });
        if (next) {
            if (item.nextElementSibling !== next) container.insertBefore(item, next);
        } else if (container.lastElementChild !== item) {
            container.appendChild(item);
        }
    };

    const onEnd = event => {
        if (event.pointerId !== activePointerId) return;
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onEnd);
        document.removeEventListener('pointercancel', onEnd);
        item.classList.remove('is-dragging');
        activePointerId = null;
    };

    handle.addEventListener('pointerdown', event => {
        if (event.button !== 0 || activePointerId !== null) return;
        event.preventDefault();
        activePointerId = event.pointerId;
        item.classList.add('is-dragging');
        document.addEventListener('pointermove', onMove, { passive: false });
        document.addEventListener('pointerup', onEnd);
        document.addEventListener('pointercancel', onEnd);
    });
}

function createPresetPromptElement(prompt = {}) {
    const div = document.createElement('div');
    div.className = 'preset-prompt-item';
    const identifier = String(prompt.identifier || '').trim() || createPresetPromptIdentifier();
    div.dataset.promptIdentifier = identifier;
    div._sourcePrompt = prompt;
    div.innerHTML = `
        <div class="preset-prompt-header">
            <span class="preset-prompt-drag" title="拖拽排序" aria-label="拖拽排序"><i class="fas fa-grip-vertical"></i></span>
            <input type="checkbox" class="p-enabled" title="启用/禁用">
            <input type="text" class="p-name preset-prompt-title" placeholder="条目名称">
            <button type="button" class="preset-prompt-delete" onclick="this.closest('.preset-prompt-item').remove()" title="删除条目"><i class="fas fa-trash"></i></button>
        </div>
        <div class="preset-prompt-meta">
            <label>Role
                <select class="p-role">
                    <option value="system">System</option>
                    <option value="user">User</option>
                    <option value="assistant">Assistant</option>
                </select>
            </label>
            <label>Position
                <select class="p-position">
                    <option value="0">按列表顺序</option>
                    <option value="1">按聊天深度</option>
                    <option value="6">聊天历史前</option>
                    <option value="2">聊天历史后</option>
                    <option value="7">末尾强化</option>
                </select>
            </label>
            <label>Depth
                <input type="number" class="p-depth" min="0" max="999" step="1" value="4">
            </label>
            <label class="preset-marker-toggle" title="作为内置占位符参与排序，不直接发送其内容">
                <input type="checkbox" class="p-marker"> Marker
            </label>
        </div>
        <div class="preset-prompt-identifier"></div>
        <textarea class="p-content" rows="4" placeholder="提示词内容，支持 {{char}} 和 {{user}}"></textarea>
    `;

    div.querySelector('.p-enabled').checked = prompt.enabled !== false;
    div.querySelector('.p-name').value = prompt.name || '';
    div.querySelector('.p-content').value = String(prompt.content ?? '');
    div.querySelector('.p-marker').checked = prompt.marker === true;
    div.querySelector('.p-role').value = ['system', 'user', 'assistant'].includes(prompt.role) ? prompt.role : 'system';
    div.querySelector('.preset-prompt-identifier').textContent = 'ID · ' + identifier;

    const positionSelect = div.querySelector('.p-position');
    const position = prompt.injection_position === undefined || prompt.injection_position === null || prompt.injection_position === ''
        ? '0' : String(prompt.injection_position);
    if (!Array.from(positionSelect.options).some(option => option.value === position)) {
        const option = document.createElement('option');
        option.value = position;
        option.textContent = `自定义位置 (${position})`;
        positionSelect.appendChild(option);
    }
    positionSelect.value = position;

    const depthInput = div.querySelector('.p-depth');
    depthInput.value = prompt.injection_depth ?? 4;
    const syncDepthState = () => {
        depthInput.disabled = positionSelect.value !== '1';
        depthInput.closest('label').classList.toggle('is-disabled', depthInput.disabled);
    };
    positionSelect.addEventListener('change', syncDepthState);
    syncDepthState();
    bindPresetPromptDrag(div, div.querySelector('.preset-prompt-drag'));
    return div;
}

window.renderPresetPromptsList = function(prompts) {
    const container = document.getElementById('pe-prompts-container');
    if (!container) return;
    container.innerHTML = '';
    (prompts || []).forEach(prompt => {
        container.appendChild(createPresetPromptElement(prompt));
    });
};

window.addPresetPromptItem = function() {
    const container = document.getElementById('pe-prompts-container');
    if (!container) return;
    const item = createPresetPromptElement({
        name: '新附加提示词', content: '', enabled: true, role: 'system',
        injection_position: 0, injection_depth: 4, marker: false
    });
    container.appendChild(item);
    item.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    item.querySelector('.p-name').focus();
};

function fillPresetGenerationParams(preset) {
    const source = preset && preset.generationParams ? preset.generationParams : {};
    document.querySelectorAll('[data-generation-param]').forEach(input => {
        const key = input.dataset.generationParam;
        let value = source[key];
        if (value === undefined && preset) value = key === 'max_tokens' ? preset.openai_max_tokens : preset[key];
        input.value = value === undefined || value === null ? '' : String(value);
    });
}

window.clearPresetGenerationParams = function() {
    document.querySelectorAll('[data-generation-param]').forEach(input => { input.value = ''; });
};

// 切换预设编辑器的 Tab
window.switchPresetEditorTab = function(tabName) {
    const tabBasic = document.getElementById('pe-tab-basic');
    const tabRegex = document.getElementById('pe-tab-regex');
    const contentBasic = document.getElementById('pe-content-basic');
    const contentRegex = document.getElementById('pe-content-regex');

    if (tabBasic) {
        tabBasic.style.background = tabName === 'basic' ? '#fafafa' : '#f0f0f0';
        tabBasic.style.color = tabName === 'basic' ? '#222' : '#888';
        tabBasic.style.borderBottom = tabName === 'basic' ? '1px solid #fafafa' : '1px solid #ebebeb';
        tabBasic.style.zIndex = tabName === 'basic' ? '2' : '1';
    }
    if (tabRegex) {
        tabRegex.style.background = tabName === 'regex' ? '#fafafa' : '#f0f0f0';
        tabRegex.style.color = tabName === 'regex' ? '#222' : '#888';
        tabRegex.style.borderBottom = tabName === 'regex' ? '1px solid #fafafa' : '1px solid #ebebeb';
        tabRegex.style.zIndex = tabName === 'regex' ? '2' : '1';
    }

    if (contentBasic) contentBasic.style.display = tabName === 'basic' ? 'block' : 'none';
    if (contentRegex) contentRegex.style.display = tabName === 'regex' ? 'block' : 'none';
}

// 修改 openPresetEditor 以支持正则列表和多提示词渲染
window.openPresetEditor = function(id) {
    const listPane = document.getElementById('preset-list-pane');
    const editorPane = document.getElementById('preset-editor-pane');
    const preset = id ? tavernPresets.find(item => item.id === id) : null;
    if (id && !preset) return;

    if (listPane) listPane.style.display = 'none';
    if (editorPane) editorPane.style.display = 'flex';
    currentEditingPresetId = id;

    const draft = preset || { regexScripts: [], prompts: [], generationParams: {} };
    let prompts = Array.isArray(draft.prompts) ? getOrderedPresetPrompts(draft) : [];
    if (!prompts.length && draft.systemPrompt) {
        prompts = [{
            identifier: 'default_sys', name: 'Main Prompt (主提示词)', content: draft.systemPrompt,
            enabled: true, role: 'system', injection_position: 0, injection_depth: 4, marker: false
        }];
    }

    document.getElementById('pe-name').value = draft.name || '';
    document.getElementById('pe-jailbreak').value = draft.jailbreak || '';
    renderPresetPromptsList(prompts);
    renderRegexList(draft.regexScripts || []);
    fillPresetGenerationParams(draft);
    switchPresetEditorTab('basic');
}

// 修改 savePresetEditor 以保存正则列表和多提示词
window.savePresetEditor = function() {
    const name = document.getElementById('pe-name').value.trim();
    if (!name) return alert('请给预设起个名字！');

    const existing = currentEditingPresetId
        ? tavernPresets.find(item => item.id === currentEditingPresetId)
        : null;
    if (currentEditingPresetId && !existing) return;
    const scripts = [];
    document.querySelectorAll('#pe-regex-container .regex-script-item').forEach(el => {
        const regex = el.querySelector('.r-pattern').value;
        if (!regex) return;
        const originalIndex = el.dataset.originalIndex === undefined ? -1 : Number(el.dataset.originalIndex);
        const original = existing && originalIndex >= 0 && existing.regexScripts?.[originalIndex]
            ? existing.regexScripts[originalIndex] : {};
        const placementEl = el.querySelector('.r-placement');
        const placement = placementEl ? placementEl.value : (original.placement || 'ai');
        scripts.push({
            ...original,
            regex,
            flags: el.querySelector('.r-flags').value,
            replace: el.querySelector('.r-replace').value,
            placement,
            markdownOnly: placement === 'user' ? false : !!(el.querySelector('.r-markdown') && el.querySelector('.r-markdown').checked)
        });
    });

    const usedIdentifiers = new Set();
    const prompts = [];
    document.querySelectorAll('#pe-prompts-container .preset-prompt-item').forEach(el => {
        const original = el._sourcePrompt || {};
        let identifier = String(el.dataset.promptIdentifier || original.identifier || createPresetPromptIdentifier());
        if (usedIdentifiers.has(identifier.toLowerCase())) {
            const base = identifier;
            let suffix = 2;
            while (usedIdentifiers.has(`${base}_${suffix}`.toLowerCase())) suffix++;
            identifier = `${base}_${suffix}`;
        }
        usedIdentifiers.add(identifier.toLowerCase());

        const promptName = el.querySelector('.p-name').value.trim();
        const content = el.querySelector('.p-content').value;
        if (!promptName && !content && !original.identifier) return;
        prompts.push({
            ...original,
            identifier,
            name: promptName || '未命名片段',
            content,
            enabled: el.querySelector('.p-enabled').checked,
            role: el.querySelector('.p-role').value,
            injection_position: Number(el.querySelector('.p-position').value),
            injection_depth: Math.max(0, Number(el.querySelector('.p-depth').value) || 0),
            marker: el.querySelector('.p-marker').checked
        });
    });

    const generationParams = { ...((existing && existing.generationParams) || {}) };
    document.querySelectorAll('[data-generation-param]').forEach(input => {
        const key = input.dataset.generationParam;
        const raw = input.value.trim();
        if (!raw) delete generationParams[key];
        else if (Number.isFinite(Number(raw))) generationParams[key] = Number(raw);
    });

    const preset = existing || {
        id: 'pre_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)
    };
    Object.assign(preset, {
        name,
        systemPrompt: prompts.filter(item => item.enabled).map(item => item.content).filter(Boolean).join('\n\n'),
        prompts,
        prompt_order: syncPresetGlobalPromptOrder(existing, prompts),
        jailbreak: document.getElementById('pe-jailbreak').value,
        regexScripts: scripts,
        generationParams
    });
    if (!existing) tavernPresets.push(preset);

    localStorage.setItem(PRESETS_DATA_KEY, JSON.stringify(tavernPresets));
    if (typeof IDB !== 'undefined') IDB.set(PRESETS_DATA_KEY, tavernPresets);
    renderPresetsList();
    loadGenerationPresetsToUI();
    closePresetEditor();
    if (typeof showToast === 'function') showToast('预设已保存');
}

// =========================================
// [新增] 线下模式：重回与动画逻辑补丁
// =========================================

// 1. 线下模式重回 (和酒馆一样)
window.regenerateOfflineMessage = async function(msgId) {
    if (!msgId) return;

    const targetEl = document.querySelector(`.offline-entry[data-msg-id="${msgId}"]`);

    // A. 删除界面上的目标消息及其后续
    if (targetEl) {
        let nextSibling = targetEl.nextElementSibling;
        while (nextSibling) {
            const next = nextSibling;
            nextSibling = nextSibling.nextElementSibling;
            next.remove();
        }
        targetEl.remove();

        const oldOpts = document.getElementById('vn-options-box');
        if (oldOpts) oldOpts.remove();
    }

    // B. 截断数据库历史
    let history = await loadChatHistory(currentChatId);
    if (history && history.length > 0) {
        const index = history.findIndex(m => m.id === msgId);
        if (index !== -1) {
            history = history.slice(0, index);
            await IDB.set(scopedChatKey(currentChatId), history);
        }
    }

    // C. 清理输入框，直接触发重新生成
    document.getElementById('offline-input').value = '';
    await sendOfflineMessage(true);
}

window.closeRegenModal = function() {
    document.getElementById('offline-regen-modal')?.classList.remove('active');
    pendingRegenMsgId = null;
}

window.confirmRegenAction = async function() {
    const msgId = pendingRegenMsgId;
    if (!msgId) {
        closeRegenModal();
        return;
    }
    closeRegenModal();
    try {
        await window.regenerateOfflineMessage(msgId);
    } catch (error) {
        console.error('Offline regeneration failed:', error);
        alert('重回失败，请稍后再试');
    }
}

// 供消息菜单/重试按钮直接调用；无 ID 时只关闭残留弹窗。
async function triggerOfflineRetry(msgId) {
    const targetId = msgId || pendingRegenMsgId;
    if (!targetId) {
        closeRegenModal();
        return;
    }
    pendingRegenMsgId = targetId;
    const modal = document.getElementById('offline-regen-modal');
    if (modal) {
        modal.classList.add('active');
        return;
    }
    await window.regenerateOfflineMessage(targetId);
}
window.triggerOfflineRetry = triggerOfflineRetry;

/* =========================================
   [新增] 线下模式剧情选项分支系统 (VN Options)
   ========================================= */

let isOfflineOptionsOn = false;

window.toggleOfflineOptions = function() {
    isOfflineOptionsOn = !isOfflineOptionsOn;
    const btn = document.getElementById('offline-options-btn');
    if (isOfflineOptionsOn) {
        btn.classList.add('active');
        btn.innerText = "选项分支: ON";
    } else {
        btn.classList.remove('active');
        btn.innerText = "选项分支: OFF";
        // 关掉的话顺便清除当前界面上残留的选项框
        const box = document.getElementById('vn-options-box');
        if (box) box.remove();
    }
}

// 点击选项后，将选项文字填充到输入框并自动发送
window.selectOfflineOption = function(optionText) {
    const input = document.getElementById('offline-input');
    // 去掉前缀序号，例如把 "1. 偷偷牵手" 变成 "*偷偷牵手*"
    const cleanText = optionText.replace(/^\d+\.\s*/, '').replace(/^Option \d+:\s*/i, '');
    
    // 加上星号代表动作
    input.value = `*${cleanText}*`; 
    
    // 移除选项容器
    const box = document.getElementById('vn-options-box');
    if (box) box.remove();
    
    // 自动发送
    sendOfflineMessage();
}
// 线上模式重回：按消息 ID 截断数据库，保留其余消息的原始字段与时间戳
async function performOnlineRegen(rowElement) {
    if (!rowElement || !currentChatId) return;
    const msgId = rowElement.getAttribute('data-msg-id');
    if (!msgId) return;

    const history = await loadChatHistory(currentChatId);
    const index = (history || []).findIndex(m => m.id === msgId);
    if (index < 0) {
        showAiErrorModal('无法重回', '没有在聊天历史中找到这条消息，请先重新打开聊天再试。');
        return;
    }

    const laterCount = history.length - index - 1;
    if (laterCount > 0 && !confirm(`重回会删除这条消息及其后的 ${laterCount} 条消息（包括你后面发送的内容），是否继续？`)) {
        return;
    }

    const truncated = history.slice(0, index);
    // 同步内存缓存并取消待写入，否则下一条消息会把旧历史重新写回数据库
    if (chatHistorySaveTimers[currentChatId]) {
        clearTimeout(chatHistorySaveTimers[currentChatId]);
        delete chatHistorySaveTimers[currentChatId];
    }
    chatHistoryCache[currentChatId] = truncated;
    await IDB.set(scopedChatKey(currentChatId), truncated);
    window._currentChatHistory = truncated;

    // 删除当前行及后续 DOM，包括时间分隔条
    let node = rowElement;
    while (node) {
        const next = node.nextElementSibling;
        node.remove();
        node = next;
    }
    window._currentChatRenderedCount = Math.max(0, Math.min(Number(window._currentChatRenderedCount) || 0, truncated.length));

   // 重新触发AI回复 (不附加新的用户消息)
    const aiBtn = document.getElementById('triggerAiReply');
    if (aiBtn) {
        aiBtn.classList.add('processing');
    }
    sendMessageToAI('', { skipMemoryReview: true }).finally(() => {
        if (aiBtn) {
            aiBtn.classList.remove('processing');
        }
    });
}
/* =========================================
   [重构] 语音交互逻辑 (弹窗控制与气泡渲染)
   ========================================= */

// 辅助方法：给单独创建的气泡绑定菜单和复选框
function attachBubbleMenuToCustomRow(bubble, row, uniqueId, text, type) {
    // 添加多选框
    const checkboxWrap = document.createElement('div');
    checkboxWrap.className = 'chat-row-checkbox';
    checkboxWrap.innerHTML = `<div class="wc-msg-checkbox" onclick="toggleMsgSelection(this)"></div>`;
    row.insertBefore(checkboxWrap, row.firstChild);

    // 绑定事件 (右键/长按菜单)
    bubble.oncontextmenu = function(e) {
        e.preventDefault();
        showBubbleMenu(e, uniqueId, text, type, row);
        return false;
    };
    let pressTimer;
    bubble.addEventListener('touchstart', (e) => {
        pressTimer = setTimeout(() => { showBubbleMenu(e, uniqueId, text, type, row); }, 600); 
    });
    bubble.addEventListener('touchend', () => clearTimeout(pressTimer));
    bubble.addEventListener('touchmove', () => clearTimeout(pressTimer));
}

// 1. 渲染【伪语音】气泡 (打字转语音外观)
function appendTypedVoiceBubble(text) {
    const chatMessages = document.getElementById('chatMessages');
    const uniqueId = 'msg_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    
    const row = document.createElement('div');
    row.className = 'chat-row sent';
    row.setAttribute('data-msg-text', text);
    row.setAttribute('data-msg-sender', 'ME');
    row.setAttribute('data-msg-id', uniqueId);

    const avatar = document.createElement('img');
    avatar.className = 'chat-avatar-img';
    avatar.src = AVATAR_USER;

    const bubble = document.createElement('div');
    // 【关键】使用标准的 message-bubble sent，它就会有黑底白字和圆角！
    bubble.className = 'message-bubble sent'; 
    const sec = Math.max(1, Math.min(59, Math.ceil(text.length / 4)));
    
    // 气泡内部内容：语音条 + 转文字
    bubble.innerHTML = `
      <div class="msg-voice-bar" onclick="this.nextElementSibling.classList.toggle('show')">
        <div class="msg-voice-duration">${sec}"</div>
        <i class="fas fa-rss msg-voice-icon" style="transform: rotate(45deg);"></i>
      </div>
      <div class="msg-voice-transcript show">${text.replace(/\n/g,'<br>')}</div>
    `;

    attachBubbleMenuToCustomRow(bubble, row, uniqueId, text, 'sent');

    row.appendChild(bubble);
    row.appendChild(avatar);
    chatMessages.appendChild(row);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// 2. 渲染【真语音】气泡 (长按录音)
function appendRealVoiceBubble(blob, sec) {
    const chatMessages = document.getElementById('chatMessages');
    const url = URL.createObjectURL(blob);
    const uniqueId = 'msg_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);

    const row = document.createElement('div');
    row.className = 'chat-row sent';
    row.setAttribute('data-msg-text', '[语音]');
    row.setAttribute('data-msg-sender', 'ME');
    row.setAttribute('data-msg-id', uniqueId);

    const avatar = document.createElement('img');
    avatar.className = 'chat-avatar-img';
    avatar.src = AVATAR_USER;

    const bubble = document.createElement('div');
    // 【关键】依然使用标准的 message-bubble sent
    bubble.className = 'message-bubble sent'; 
    bubble.innerHTML = `
      <div class="msg-voice-bar" onclick="this.querySelector('audio').play()">
        <div class="msg-voice-duration">${sec}"</div>
        <i class="fas fa-rss msg-voice-icon" style="transform: rotate(45deg);"></i>
        <audio src="${url}" preload="metadata" style="display:none;"></audio>
      </div>
      <div class="msg-voice-transcript show">识别中...</div>
    `;

    attachBubbleMenuToCustomRow(bubble, row, '[语音]', 'sent');

    row.appendChild(bubble);
    row.appendChild(avatar);
    chatMessages.appendChild(row);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// 3. 弹窗控制逻辑
window.openVoiceActionModal = function() {
    document.getElementById('voice-action-modal').classList.add('active');
    document.getElementById('fake-voice-input').value = '';
    switchVoiceTab('fake');
}

window.closeVoiceActionModal = function() {
    document.getElementById('voice-action-modal').classList.remove('active');
}

window.switchVoiceTab = function(tab) {
    document.getElementById('tab-btn-fake-voice').classList.remove('active');
    document.getElementById('tab-btn-real-voice').classList.remove('active');

    switchSoftDisplays(
        [
            { key: 'fake', el: document.getElementById('voice-panel-fake'), display: 'block' },
            { key: 'real', el: document.getElementById('voice-panel-real'), display: 'flex' }
        ],
        tab
    );

    if (tab === 'fake') {
        document.getElementById('tab-btn-fake-voice').classList.add('active');
    } else {
        document.getElementById('tab-btn-real-voice').classList.add('active');
    }
}

// 4. 伪语音发送事件
window.sendFakeVoice = function() {
    const text = document.getElementById('fake-voice-input').value.trim();
    if (text) {
        appendTypedVoiceBubble(text);
        if (currentChatId) {
            // 【关键修改】：存入历史记录时，前面加上 [VOICE]
            saveMessageToHistory(currentChatId, { text: '[VOICE]' + text, type: 'sent', senderName: 'ME' });
            // 触发 AI 回复
            sendMessageToAI('[VOICE]' + text);
        }
    } else {
        // 不填文字时的无字假语音
        const seconds = Math.floor(Math.random() * 10 + 2);
        const uniqueId = 'msg_' + Date.now();
        const chatMessages = document.getElementById('chatMessages');
        const row = document.createElement('div');
        row.className = 'chat-row sent';
        row.setAttribute('data-msg-text', '[语音]');
        row.setAttribute('data-msg-sender', 'ME');
        row.setAttribute('data-msg-id', uniqueId);
        
        const avatar = document.createElement('img');
        avatar.className = 'chat-avatar-img';
        avatar.src = AVATAR_USER; 
        
        const bubble = document.createElement('div');
        bubble.className = `message-bubble sent`; 
        bubble.innerHTML = `
            <div class="msg-voice-bar" onclick="playVoiceAnim(this)">
                <div class="msg-voice-duration">${seconds}"</div>
                <i class="fas fa-rss msg-voice-icon" style="transform: rotate(45deg);"></i>
            </div>
        `;
        
        attachBubbleMenuToCustomRow(bubble, row, '[语音]', 'sent');
        row.appendChild(bubble);
        row.appendChild(avatar);
        chatMessages.appendChild(row);
        chatMessages.scrollTop = chatMessages.scrollHeight;

        if (currentChatId) {
            // 【关键修改】：无字假语音也存入标签
            saveMessageToHistory(currentChatId, { text: '[VOICE]（语音消息）', type: 'sent', senderName: 'ME' });
        }
    }

    closeVoiceActionModal();
    document.getElementById('chat-extra-panels').classList.remove('open');
}


// 简单的播放假动画
window.playVoiceAnim = function(el) {
    const icon = el.querySelector('i');
    icon.style.opacity = 0.5;
    setTimeout(() => icon.style.opacity = 1, 300);
    setTimeout(() => icon.style.opacity = 0.5, 600);
    setTimeout(() => icon.style.opacity = 1, 900);
}

// 5. 真实录音核心逻辑 (已修改为浏览器原生免费语音识别)
let mediaRecorder = null;
let mediaChunks = [];
let mediaStream = null;
let pressStartAt = 0;

// 新增：用于原生语音识别的变量
let nativeRecognition = null;
let recognizedText = "";

// 在 DOM 加载后绑定长按事件 (弹窗内的麦克风)
document.addEventListener('DOMContentLoaded', () => {
    const holdBtn = document.getElementById('modalHoldToTalkBtn');
    if (holdBtn) {
        holdBtn.addEventListener('pointerdown', startHoldRecord);
        holdBtn.addEventListener('pointerup', stopHoldRecord);
        holdBtn.addEventListener('pointerleave', stopHoldRecord);
    }
});

async function startHoldRecord() {
    const btn = document.getElementById('modalHoldToTalkBtn');
    if (!btn) return;

    recognizedText = "";

    // ── APK 原生路径：使用 Android SpeechRecognizer，免费无需任何 API Key ──
    const _isAndroidApp = !!(window.AndroidBridge);
    if (_isAndroidApp) {
        btn.classList.add('recording');
        btn.innerHTML = `<i class="fas fa-microphone-alt" style="font-size: calc(28px * var(--font-scale));"></i><span>识别中...</span>`;

        // 定义回调：识别结果返回时由 Java 层调用此函数
        window.__nativeSpeechCb = async function(text) {
            // 恢复按钮 UI
            if (btn) {
                btn.classList.remove('recording');
                btn.innerHTML = `<i class="fas fa-microphone" style="font-size: calc(28px * var(--font-scale)); color:#555;"></i><span style="color:#333;">按住说话</span>`;
            }

            closeVoiceActionModal();
            document.getElementById('chat-extra-panels').classList.remove('open');

            const voiceText = (text || '').trim();
            const sec = Math.max(1, Math.ceil(voiceText.length / 4) || 3);

            // 上屏语音气泡
            const chatMessages = document.getElementById('chatMessages');
            const uniqueId = 'msg_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
            const row = document.createElement('div');
            row.className = 'chat-row sent';
            row.setAttribute('data-msg-text', '[VOICE]' + voiceText);
            row.setAttribute('data-msg-sender', 'ME');
            row.setAttribute('data-msg-id', uniqueId);

            const _avatar = document.createElement('img');
            _avatar.className = 'chat-avatar-img';
            _avatar.src = AVATAR_USER;

            const _bubble = document.createElement('div');
            _bubble.className = 'message-bubble sent';
            _bubble.innerHTML = `
              <div class="msg-voice-bar" onclick="this.nextElementSibling.classList.toggle('show')">
                <div class="msg-voice-duration">${sec}"</div>
                <i class="fas fa-rss msg-voice-icon" style="transform: rotate(45deg);"></i>
              </div>
              <div class="msg-voice-transcript show">${voiceText || '（未识别到文字）'}</div>
            `;

            attachBubbleMenuToCustomRow(_bubble, row, uniqueId, '[VOICE]' + voiceText, 'sent');
            row.appendChild(_bubble);
            row.appendChild(_avatar);
            chatMessages.appendChild(row);
            chatMessages.scrollTop = chatMessages.scrollHeight;

            if (currentChatId) {
                await saveMessageToHistory(currentChatId, {
                    id: uniqueId,
                    text: '[VOICE]' + voiceText,
                    type: 'sent',
                    senderName: 'ME'
                });
                // 触发 AI 回复（sendMessageToAI 会自动把 [VOICE]text 转译为语音上下文）
                sendMessageToAI('[VOICE]' + voiceText);
            }
        };

        // 启动原生语音识别（麦克风由 SpeechRecognizer 接管）
        window.AndroidBridge.startNativeSpeechRecognition('window.__nativeSpeechCb');
        return;
    }

    // ── 浏览器路径（原有逻辑，PC/Chrome 等） ──
    try {
        // 1. 初始化原始的录音器（仅用于生成 UI 上的可播放语音条）
        mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(mediaStream);
        mediaChunks = [];
        pressStartAt = Date.now();

        mediaRecorder.ondataavailable = e => mediaChunks.push(e.data);
        mediaRecorder.start();
        
        // 2. 初始化浏览器原生语音识别 (免费且无需 API)
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRecognition) {
            nativeRecognition = new SpeechRecognition();
            nativeRecognition.lang = 'zh-CN';
            nativeRecognition.continuous = true;
            nativeRecognition.interimResults = true;

            nativeRecognition.onresult = (event) => {
                let finalTranscript = '';
                let interimTranscript = '';
                for (let i = event.resultIndex; i < event.results.length; ++i) {
                    if (event.results[i].isFinal) {
                        finalTranscript += event.results[i][0].transcript;
                    } else {
                        interimTranscript += event.results[i][0].transcript;
                    }
                }
                recognizedText = finalTranscript + interimTranscript;
                
                const span = btn.querySelector('span');
                if (span && recognizedText) {
                    span.innerText = recognizedText.length > 8 
                        ? recognizedText.substring(0, 8) + '...' 
                        : recognizedText;
                }
            };

            nativeRecognition.onerror = (e) => {
                console.warn("浏览器语音识别发生错误: ", e.error);
            };

            nativeRecognition.start();
        } else {
            console.warn("当前浏览器不支持原生语音识别 API");
        }

        btn.classList.add('recording');
        btn.innerHTML = `<i class="fas fa-microphone-alt" style="font-size: calc(28px * var(--font-scale));"></i><span>录音中...</span>`;
    } catch (e) {
        alert('麦克风权限失败或被拒绝：' + e.message);
    }
}

async function stopHoldRecord() {
    const btn = document.getElementById('modalHoldToTalkBtn');

    // ── APK 原生路径：停止识别，Java 层会自动触发 window.__nativeSpeechCb 回调 ──
    const _isAndroidApp = !!(window.AndroidBridge);
    if (_isAndroidApp) {
        if (btn) {
            btn.classList.remove('recording');
            btn.innerHTML = `<i class="fas fa-microphone" style="font-size: calc(28px * var(--font-scale)); color:#555;"></i><span style="color:#333;">按住说话</span>`;
        }
        window.AndroidBridge.stopNativeSpeechRecognition();
        return;
    }

    // ── 浏览器路径（原有逻辑） ──
    if (!mediaRecorder || mediaRecorder.state === 'inactive') return; // 防止重复触发
    
    // 停止原生语音识别
    if (nativeRecognition) {
        try { nativeRecognition.stop(); } catch(e) {}
    }

    if (btn) {
        btn.classList.remove('recording');
        btn.innerHTML = `<i class="fas fa-microphone" style="font-size: calc(28px * var(--font-scale)); color:#555;"></i><span style="color:#333;">按住说话</span>`;
    }

    mediaRecorder.onstop = async () => {
        const blob = new Blob(mediaChunks, { type: 'audio/webm' });
        const sec = Math.max(1, Math.round((Date.now() - pressStartAt) / 1000));

        closeVoiceActionModal();
        document.getElementById('chat-extra-panels').classList.remove('open');

        appendRealVoiceBubble(blob, sec);

        await new Promise(resolve => setTimeout(resolve, 500));

        let text = recognizedText.trim();

        if (!text) {
            if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) {
                text = "（当前浏览器不支持原生识别，请使用Chrome/Edge）";
            }
        }

        const all = document.querySelectorAll('.msg-voice-transcript');
        if (all.length) {
            all[all.length - 1].innerHTML = text || '（未识别到文字，可能是没有出声）';
        }

        if (currentChatId) {
            await saveMessageToHistory(currentChatId, {
                text: '[VOICE]' + (text || '（未识别到文字）'),
                type: 'sent',
                senderName: 'ME'
            });
            // 触发 AI 回复
            sendMessageToAI('[VOICE]' + (text || '（未识别到文字）'));
        }
        
        cleanupRecorder();
    };

    mediaRecorder.stop();
}

// 彻底删除或注释掉原来的 transcribeAudio API 请求函数
// async function transcribeAudio(blob) { ... }



// 语音转文字 API (调用设置里的接口)
async function transcribeAudio(blob) {
    try {
        const settings = JSON.parse(localStorage.getItem('myCoolPhone_aiSettings') || '{}');
        if (!settings.apiKey || !settings.endpoint) return '';

        let baseUrl = settings.endpoint.replace(/\/$/, '');
        const url = baseUrl.endsWith('/v1') ? `${baseUrl}/audio/transcriptions` : `${baseUrl}/v1/audio/transcriptions`;

        const fd = new FormData();
        fd.append('file', blob, 'voice.webm');
        fd.append('model', 'whisper-1');

        const res = await fetch(url, {
            method: 'POST',
            headers: { Authorization: `Bearer ${settings.apiKey}` },
            body: fd
        });
        if (!res.ok) throw new Error('STT失败');

        const data = await res.json();
        const text = (data.text || '').trim();

        // 把识别结果填入气泡中
        const all = document.querySelectorAll('.msg-voice-transcript');
        if (all.length) {
            all[all.length - 1].innerHTML = text || '（未识别到文字）';
        }

        return text;
    } catch (e) {
        console.error(e);
        const all = document.querySelectorAll('.msg-voice-transcript');
        if (all.length) all[all.length - 1].innerHTML = '（语音识别失败）';
        return '';
    }
}

function cleanupRecorder() {
    if (mediaStream) mediaStream.getTracks().forEach(t => t.stop());
    mediaRecorder = null;
    mediaStream = null;
    mediaChunks = [];
}

/* =========================================
   [新增] 独立的清空当前聊天记录功能
   ========================================= */
window.clearCurrentChatHistory = async function() {
    if (!currentChatId) {
        alert("错误：未找到当前聊天对象。");
        return;
    }

    const friend = friendsData[currentChatId];
    const friendName = friend ? (friend.remark || friend.realName) : currentChatId;

     if (confirm(`⚠️ 警告！\n\n你确定要清空与"${friendName}" 的所有聊天记录吗？\n\n聊天记录、剧情总结、关系进度、好感度及 AI 记忆将全部清除，此操作不可恢复。`)) {
        try {
           // 1. 从 IndexedDB 和内存中彻底删除并打断任何未完成的保存操作
            chatHistoryCache[currentChatId] = [];
            if (chatHistorySaveTimers[currentChatId]) {
                clearTimeout(chatHistorySaveTimers[currentChatId]);
                delete chatHistorySaveTimers[currentChatId];
            }
            if (typeof window.deleteChatHistory === 'function') {
                await window.deleteChatHistory(currentChatId);
            } else {
                await IDB.delete(scopedChatKey(currentChatId));
            }
            
            window._currentChatHistory = [];
            window._currentChatRenderedCount = 0;

            // 2. 清除 AI 的所有记忆数据（剧情总结、关系进度、好感度、心声状态）
            if (friend) {
                friend.summaries = [];
                friend.relationshipLog = [];
                delete friend.affection;
                // 重置心声状态为默认值
                friend.mindState = {
                    action: "正在发呆",
                    location: "未知地点",
                    weather: "晴",
                    murmur: "我还没想好要说什么。不过我在看着你。也在等你继续靠近一点。",
                    kaomoji: "( ˙W˙ )",
                    bgm: "No BGM"
                };
                await saveFriendsData();

                // 刷新心声卡片 UI（如果当前是打开的）
                const mindCard = document.getElementById('mind-card-overlay');
                if (mindCard && mindCard.classList.contains('active')) {
                    refreshMindCardUI(currentChatId, false);
                }
                // 刷新好感度进度条
                updateAffectionUI(0);
            }

            // 3. 清空聊天界面UI
            const chatMessages = document.getElementById('chatMessages');
            if (chatMessages) {
                chatMessages.innerHTML = '';
            }

            // 补充：清除可能残留的数据数组
            if (window._currentChatHistory) {
                window._currentChatHistory.length = 0;
            }

            // 4. 更新好友列表的最后消息预览
            const chatListItem = document.querySelector(`.wc-chat-item[data-chat-id="${currentChatId}"]`);
            if (chatListItem) {
                const previewEl = chatListItem.querySelector('.wc-msg-preview');
                if (previewEl) {
                    previewEl.innerText = "聊天记录已清空";
                }
            }

            alert(`与 "${friendName}" 的聊天记录及 AI 记忆已成功清空！`);

            // 5. 关闭设置页面，留在聊天窗口，让用户看到清空后的效果
            closeChatSettingsPage();

            // 6. 显示开场白（如果有）
            const greeting = getEffectiveGreeting(friend);
            if (greeting) {
                appendMessage(greeting, 'system', friend.avatar, friend.remark || friend.realName);
                await saveMessageToHistory(currentChatId, {
                    text: greeting,
                    type: 'system',
                    senderName: (friend.remark || friend.realName),
                    customAvatar: friend.avatar
                });
            }

        } catch (e) {
            console.error("清空聊天记录失败:", e);
            alert("操作失败，请检查控制台错误信息。");
        }
    }
}
/* =========================================
   [全面升级版] 剧情总结与关系进度 核心逻辑 (全屏页面版)
   ========================================= */

window.openSummaryPage = async function() {
    if (!currentChatId) {
        alert("请先进入一个聊天。");
        return;
    }
    
    // 👇 新加的两行：打开总结页时，自动收起聊天框下面的加号面板
    const panel = document.getElementById('chat-extra-panels');
    if (panel) panel.classList.remove('open');
    
    const page = document.getElementById('summaryPageView');
    if (page) {
        // 先滑入页面
        page.classList.add('show'); 
        // 异步渲染数据，防止卡顿
        await renderSummaryUI(); 
    }
}


window.closeSummaryPage = function() {
    const page = document.getElementById('summaryPageView');
    if (page) page.classList.remove('show'); 
}

// 2. 渲染UI (支持异步获取历史记录轮数)
let currentMemoryFilter = 'all';

function updateMemoryFilterButtons(active, items) {
    const list = Array.isArray(items) ? items : [];
    document.querySelectorAll('[data-memory-filter]').forEach(btn => {
        const f = btn.getAttribute('data-memory-filter');
        const isActive = f === active;
        btn.style.background = isActive ? '#4a90e2' : '#f2f2f2';
        btn.style.color = isActive ? '#fff' : '#555';
        const count = f === 'all' ? list.length : list.filter(i => memoryMatchesFilter(i, f)).length;
        const countEl = btn.querySelector('.mf-count');
        if (countEl) countEl.textContent = count;
    });
}

async function renderSummaryUI() {
    const ms = currentMemoryStore();
    if (!ms) return;
    const friend = ms.store;
    if (ms.kind === 'single') ensureFriendSummaryFields(friend); else ensureGroupSummaryFields(friend);
    // --- A. 渲染设置数据（单聊总结配置；群聊仅展示不生效） ---
    const config = friend.summaryConfig || { turnCount: 20, wordCount: 200, prompt: '' };
    document.getElementById('summary-turn-count').value = config.turnCount;
    document.getElementById('summary-word-count').value = config.wordCount;
    document.getElementById('summary-prompt').value = config.prompt;

    // --- B. 计算当前轮数进度 ---
    const history = await loadChatHistory(currentChatId);
    const totalTurns = (history || []).length;
    document.getElementById('current-total-turns').innerText = totalTurns;

    let lastTurn = 0;
    if (friend.summaries && friend.summaries.length > 0) {
        const endTurns = friend.summaries.map(s => parseInt(s.endTurn) || 0);
        lastTurn = Math.max(...endTurns);
    }
    document.getElementById('last-summarized-turn').innerText = lastTurn;

    const startInput = document.getElementById('manual-sum-start');
    const endInput = document.getElementById('manual-sum-end');
    startInput.value = (lastTurn < totalTurns) ? lastTurn + 1 : totalTurns;
    endInput.value = totalTurns;

    // --- C. 渲染总结列表（支持类型筛选） ---
    const summaryContainer = document.getElementById('summary-list-container');
    summaryContainer.innerHTML = '';
    const allSummaries = friend.summaries || [];
    if (typeof updateMemoryFilterButtons === 'function') updateMemoryFilterButtons(currentMemoryFilter, allSummaries);
    const filtered = allSummaries.filter(item => memoryMatchesFilter(item, currentMemoryFilter));
    if (filtered.length > 0) {
        [...filtered].reverse().forEach((summary) => {
            const realIndex = allSummaries.indexOf(summary);
            const item = createEditableItem(realIndex, summary.text, 'summary', summary.startTurn, summary.endTurn, summary);
            summaryContainer.appendChild(item);
        });
    } else {
        summaryContainer.innerHTML = '<div class="summary-empty-state">该分类下暂无记忆</div>';
    }

    // --- D. 渲染关系进度（仅单聊） ---
    const relContainer = document.getElementById('relationship-log-container');
    relContainer.innerHTML = '';
    if (ms.kind === 'single' && friend.relationshipLog && friend.relationshipLog.length > 0) {
        [...friend.relationshipLog].reverse().forEach((log) => {
            const realIndex = friend.relationshipLog.indexOf(log);
            const item = createEditableItem(realIndex, log.text, 'relationship');
            relContainer.appendChild(item);
        });
    } else {
        relContainer.innerHTML = '<div class="summary-empty-state">暂无关系跃升事件</div>';
    }
}

// 辅助函数：创建高定版的可编辑项
function createEditableItem(index, text, type, startTurn = null, endTurn = null, memory = null) {
    const item = document.createElement('div');
    item.className = 'sk-memory-item';
    const badges = [];
    if (type === 'summary' && startTurn !== null && endTurn !== null) {
        badges.push(startTurn === 'All' ? '宏观大串联' : `Turn ${startTurn} - ${endTurn}`);
    } else if (type === 'relationship') {
        badges.push('重大事件');
    }
    if (type === 'summary' && memory && memory.kind && memory.kind !== 'event') badges.push(getMemoryKindLabel(memory.kind));
    if (memory && memory.pinned) badges.push('重要');
    if (memory && memory.status === 'pending') badges.push('未完成');
    if (memory && memory.status === 'done') badges.push('已完成');
    const badgeHtml = badges.length
        ? `<div style="display:flex;gap:6px;flex-wrap:wrap;">${badges.map(label => `<div class="sk-memory-badge">${label}</div>`).join('')}</div>`
        : '';
    const memoryActions = type === 'summary' ? `
            <i class="fas fa-thumbtack" title="${memory && memory.pinned ? '取消重要标记' : '标为重要'}" style="${memory && memory.pinned ? 'color:#4a90e2;' : ''}" onclick="toggleMemoryPinned(${index}, this)"></i>
            <i class="fas ${memory && memory.status === 'pending' ? 'fa-check-circle' : 'fa-hourglass-half'}" title="${memory && memory.status === 'pending' ? '标记为已完成' : '标记为未完成'}" style="${memory && memory.status === 'pending' ? 'color:#f59e0b;' : ''}" onclick="toggleMemoryStatus(${index}, this)"></i>` : '';

    item.innerHTML = `
        ${badgeHtml}
        <textarea class="sk-memory-textarea" spellcheck="false"></textarea>
        <div class="sk-memory-actions">
            <i class="fas fa-save" title="保存纠正" onclick="saveItem(${index}, '${type}', this)"></i>
            ${memoryActions}
            <i class="fas fa-trash" title="删除" onclick="deleteItem(${index}, '${type}', this)"></i>
        </div>
    `;
    item.querySelector('.sk-memory-textarea').value = String(text || '');
    return item;
}

window.toggleMemoryPinned = async function(index) {
    const ms = currentMemoryStore();
    const memory = ms && ms.store.summaries && ms.store.summaries[index];
    if (!memory) return;
    memory.pinned = memory.pinned !== true;
    await ms.save();
    renderSummaryUI();
};

window.toggleMemoryStatus = async function(index) {
    const ms = currentMemoryStore();
    const memory = ms && ms.store.summaries && ms.store.summaries[index];
    if (!memory) return;
    memory.status = memory.status === 'pending' ? 'done' : 'pending';
    if (memory.status === 'pending') memory.kind = 'pending';
    await ms.save();
    renderSummaryUI();
};

// 3. 各种保存/添加/删除 操作
window.saveSummaryConfig = function() {
    if (!friendsData[currentChatId]) friendsData[currentChatId] = {};
ensureFriendSummaryFields(friendsData[currentChatId]);


    friendsData[currentChatId].summaryConfig.turnCount = document.getElementById('summary-turn-count').value;
    friendsData[currentChatId].summaryConfig.wordCount = document.getElementById('summary-word-count').value;
    friendsData[currentChatId].summaryConfig.prompt = document.getElementById('summary-prompt').value;
    
    saveFriendsData();
}

window.saveItem = function(index, type, buttonEl) {
    const ms = currentMemoryStore();
    if (!ms) return;
    const friend = ms.store;
    // 这里因为 HTML 类名变了，所以匹配的类名也要改成新的
    const itemEl = buttonEl.closest('.sk-memory-item');
    const newText = itemEl.querySelector('.sk-memory-textarea').value;

    if (type === 'summary' && friend.summaries && friend.summaries[index]) {
        friend.summaries[index].text = newText;
    } else if (type === 'relationship' && friend.relationshipLog && friend.relationshipLog[index]) {
        friend.relationshipLog[index].text = newText;
    }
    ms.save();
    
    // 给个绿色的视觉反馈
    buttonEl.style.color = '#07c160';
    setTimeout(() => buttonEl.style.color = '#aaa', 1000);
}

window.deleteItem = async function(index, type, buttonEl) {
    if (!confirm('确定彻底抹除这段记忆吗？不可恢复。')) return;
    const ms = currentMemoryStore();
    if (!ms) return;
    const friend = ms.store;
    
    if (type === 'summary' && friend.summaries) {
        friend.summaries.splice(index, 1);
    } else if (type === 'relationship' && friend.relationshipLog) {
        friend.relationshipLog.splice(index, 1);
    }
    
    await ms.save();
    // 重新渲染，确保轮数计算正确
    renderSummaryUI(); 
}

window.addNewSummaryItem = function() {
    const ms = currentMemoryStore();
    if (!ms) return;
    const friend = ms.store;
    if (!Array.isArray(friend.summaries)) friend.summaries = [];
    friend.summaries.push(createMemoryCard('手动编写的补充记忆...', {
        kind: 'manual', startTurn: 0, endTurn: 0
    }));
    ms.save();
    renderSummaryUI();
}

window.addRelationshipLog = function() {
    const friend = friendsData[currentChatId];
    if (!friend.relationshipLog) friend.relationshipLog = [];
    friend.relationshipLog.push({ text: '关系发生变化：(请描述)', timestamp: Date.now() });
    saveFriendsData();
    renderSummaryUI();
}

// === 新增：一键清空全部记忆 ===
window.clearAllSummaries = async function() {
    if (!confirm('⚠️ 警告！\n\n确定要一键清空所有的【剧情总结】和【关系跃升事件】吗？\n清空后 AI 将彻底失去对历史大纲的记忆，且此操作不可逆！')) return;
    
    const ms = currentMemoryStore();
    if (ms) {
        ms.store.summaries = [];
        if (ms.kind === 'single') ms.store.relationshipLog = [];
        await ms.save();
        renderSummaryUI();
        alert('脑白金洗礼完成，历史记忆已全部清空。');
    }
}

// === 记忆类型筛选 & 合并重复 ===
window.setMemoryFilter = function(filter) {
    currentMemoryFilter = filter || 'all';
    renderSummaryUI();
};

window.mergeDuplicateMemories = async function() {
    const ms = currentMemoryStore();
    if (!ms) return;
    const friend = ms.store;
    if (!Array.isArray(friend.summaries) || !friend.summaries.length) return alert('暂无可合并的记忆');
    const before = friend.summaries.length;
    const snapshot = JSON.parse(JSON.stringify(friend.summaries));
    const result = dedupeMemories(friend.summaries);
    const merged = before - result.items.length;
    if (!merged) return alert('没有发现重复记忆');
    if (!confirm(`发现 ${merged} 条重复记忆，合并后剩 ${result.items.length} 条？\n（重要记忆和不同状态的记忆不会被合并）`)) return;
    friend.summaries = result.items;
    await ms.save();
    if (typeof showMemoryReviewToast === 'function') showMemoryReviewToast(result.changes, snapshot, currentChatId, currentChatType);
    renderSummaryUI();
};

// =========================================
// 4. 触发总结的核心引擎 (手动/自动公用)
// =========================================

// A. 手动指定区间总结
window.generateManualSummary = async function() {
    const startStr = document.getElementById('manual-sum-start').value;
    const endStr = document.getElementById('manual-sum-end').value;
    let start = parseInt(startStr);
    let end = parseInt(endStr);

    if (isNaN(start) || isNaN(end) || start < 1 || start > end) {
        alert("请输入有效的轮数区间！(如：从 1 到 20)");
        return;
    }

    const history = await loadChatHistory(currentChatId);
    if (end > history.length) end = history.length;

    // 数组索引是从 0 开始的，所以第 1 轮对应的索引是 0
    const messagesToSummarize = history.slice(start - 1, end);
    
    if (messagesToSummarize.length === 0) {
        alert("该区间内没有找到任何聊天记录。");
        return;
    }

    const btn = document.getElementById('btn-manual-range');
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 提取中...';
    btn.style.pointerEvents = 'none';

    await executeSummaryProcess(currentChatId, messagesToSummarize, start, end);


    btn.innerHTML = '<i class="fas fa-crosshairs"></i> 提取指定区间';
    btn.style.pointerEvents = 'auto';
}

// B. 一键总结最新未总结部分
window.generateSummarySinceLast = async function() {
    const history = await loadChatHistory(currentChatId);
    const totalTurns = history.length;
    const lastTurnStr = document.getElementById('last-summarized-turn').innerText;
    let lastTurn = parseInt(lastTurnStr) || 0;

    if (lastTurn >= totalTurns) {
        alert("目前所有对话都已总结过啦，去多聊几句再来吧！");
        return;
    }

    const start = lastTurn + 1;
    const end = totalTurns;
    const messagesToSummarize = history.slice(start - 1, end);

    const btn = document.getElementById('btn-manual-latest');
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 正在浓缩记忆...';
    btn.style.pointerEvents = 'none';

    await executeSummaryProcess(currentChatId, messagesToSummarize, start, end);


    btn.innerHTML = '<i class="fas fa-bolt"></i> 一键总结最新未总结部分';
    btn.style.pointerEvents = 'auto';
}

// C. 后台自动触发总结 (修改为带有轮数标记)
window.generateAutoSummary = async function(chatId, messagesToSummarize, startTurn = null, endTurn = null) {
    if (!chatId || !Array.isArray(messagesToSummarize) || messagesToSummarize.length === 0) return;

    const history = await loadChatHistory(chatId);
    const end = endTurn || history.length;
    const start = startTurn || (end - messagesToSummarize.length + 1);

    await executeSummaryProcess(chatId, messagesToSummarize, start, end);
}


// 核心执行逻辑 (组装文本、发送请求、保存)
async function executeSummaryProcess(chatId, messagesArr, startTurn, endTurn) {
    const friend = friendsData[chatId];
    if (!friend) return;

    ensureFriendSummaryFields(friend);

    const config = friend.summaryConfig || {};
    let basePrompt = config.prompt;
    if (!basePrompt || basePrompt === `请以客观的视角，简练的总结这段时间内发生的事情。`) {
        basePrompt = `请以客观的视角，简练的总结这段时间内发生的事情。
必须以特定结构输出：
【关键事件】：发生了什么客观事实。
【情感递进】：角色对用户的好感或心理发生了什么变化。
【重要锚点】：包括两人之间的约定、提到的特定地点、获得的物品等。
【未完成事项】：尚未兑现的约定、未解决的矛盾或待继续剧情；没有则写“无”。`;
    }
    const wordCount = config.wordCount || 300;

    const contentToSummarize = messagesArr.map(m => {
        let text = m.text;
        if (m.isOffline) text = `(剧情/动作: ${text})`;
        return `${m.senderName === 'ME' ? '我(User)' : m.senderName}: ${text}`;
    }).join('\n');

    const finalPrompt = `${basePrompt}\n要求字数控制在 ${wordCount} 字左右。\n请直接输出总结正文，严格按照结构输出。\n\n[需要总结的历史记录如下]：\n${contentToSummarize}`;

    const summaryText = await callAiForSpecialTask(finalPrompt);

    if (summaryText) {
        friend.summaries.push(createMemoryCard(summaryText, Object.assign({
            startTurn: startTurn,
            endTurn: endTurn
        }, inferMemoryCardState(summaryText))));

        // 自动折叠普通记忆；重要和未完成卡片必须保留，不能被合并掉
        if (friend.summaries.length > 5) {
            try {
                const candidates = friend.summaries.map((item, index) => ({ item, index }))
                    .filter(row => !row.item.pinned && row.item.status !== 'pending').slice(0, 4);
                if (candidates.length === 4) {
                    const combined = candidates.map((row, i) => `【片段${i+1}】${row.item.text}`).join('\n---\n');
                    const condensePrompt = `请将以下多段剧情总结，压缩成一段不超过300字的【核心纲要】，保留最关键的事件、情感转折与重要锚点，去掉重复信息：\n\n${combined}`;
                    const condensedText = await callAiForSpecialTask(condensePrompt);
                    if (condensedText) {
                        const indexes = new Set(candidates.map(row => row.index));
                        const firstIndex = candidates[0].index;
                        const coreCard = createMemoryCard('[核心大纲] ' + condensedText, {
                            kind: 'core', status: 'active', isCondensed: true,
                            startTurn: candidates[0].item.startTurn,
                            endTurn: candidates[3].item.endTurn
                        });
                        friend.summaries = friend.summaries.filter((item, index) => !indexes.has(index));
                        friend.summaries.splice(Math.min(firstIndex, friend.summaries.length), 0, coreCard);
                    }
                }
            } catch (err) {
                console.error("Auto condense failed:", err);
            }
        }

        await saveFriendsData();

        if (document.getElementById('summaryPageView') && document.getElementById('summaryPageView').classList.contains('show') && (typeof currentChatId !== 'undefined') && currentChatId === chatId) {
            if (typeof renderSummaryUI === 'function') renderSummaryUI();
        }
    }
}


// 5. 大融合总结 (宏观上帝视角)
window.generateGrandSummary = async function() {
    const friend = friendsData[currentChatId];
    if (!friend.summaries || friend.summaries.length === 0) {
        alert('没有任何记忆碎片可供融合。');
        return;
    }

    const wordCount = prompt("准备进行记忆大串联。\n请输入期望的融合字数：", "300");
    if (!wordCount) return;

    const btn = document.getElementById('grand-summary-btn');
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 大脑正在飞速运转...';
    btn.style.pointerEvents = 'none';

    // 把之前的零碎总结按顺序拼起来
    const contentToSummarize = friend.summaries.map((s, i) => `【记录片段 ${i+1} (轮数${s.startTurn}-${s.endTurn})】:\n${s.text}`).join('\n\n');
    const prompt = `你现在是 ${friend.realName}。请基于以下按时间顺序排列的记忆片段，写一篇深度的人物小传/长篇回顾。\n请融会贯通，写出角色的心路历程和剧情发展脉络。字数控制在 ${wordCount} 字左右。\n\n${contentToSummarize}`;
    
    const grandSummaryText = await callAiForSpecialTask(prompt);

    if (grandSummaryText) {
        if (!friend.summaries) friend.summaries = [];
        // 大总结推入最后，并标记特殊轮数
        friend.summaries.push({ 
            text: `[宏观大记忆] \n${grandSummaryText}`, 
            timestamp: Date.now(),
            startTurn: "All",
            endTurn: "All"
        });
        await saveFriendsData();
        renderSummaryUI();
        alert('记忆大融合成功！');
    }
    
    btn.innerHTML = '<i class="fas fa-brain"></i> 对以上所有记忆进行【大融合】';
    btn.style.pointerEvents = 'auto';
}

// 6. 底层 AI 调用函数 (防崩溃保障)
async function callAiForSpecialTask(prompt) {
    try {
        const settingsJSON = localStorage.getItem(SETTINGS_KEY);
        if (!settingsJSON) throw new Error("请先在设置中配置 API Key 与模型");
        const settings = JSON.parse(settingsJSON);
        
        let baseUrl = (settings.endpoint || '').replace(/\/$/, '');
        const apiUrl = baseUrl.endsWith('/v1') ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`;
        
        const payload = {
            model: settings.model,
            messages: [{ role: "user", content: prompt }],
            temperature: 0.6 
        };

        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${settings.apiKey}` },
            body: JSON.stringify(payload)
        });

        if (!response.ok) throw new Error(`API 接口报错: HTTP ${response.status}`);
        const data = await response.json();
        return data.choices?.[0]?.message?.content || null;

    } catch (error) {
        alert(`AI 处理失败: ${error.message}`);
        return null;
    } 
}

/* =================================================================
   [核心逻辑修复] 多身份系统 (已切换至 IDB 大容量存储)
   ================================================================= */

const PERSONA_META_KEY = 'myCoolPhone_personaMeta';
const CURRENT_PERSONA_KEY = 'myCoolPhone_currentPersonaId';

let personasMeta = {};
let currentPersonaId = 'p_default';

// 1. 初始化系统 (改为异步加载，从 IDB 读取，增加容错)
async function initPersonaSystem() {
    let data = null;
    try {
        // 尝试从大仓库 IDB 获取
        data = await IDB.get(PERSONA_META_KEY);
    } catch (e) {
        console.warn("IndexedDB 读取失败 (可能受限于微信或无痕模式)，将使用默认或缓存数据:", e);
    }

    // 如果 IDB 里没数据，试试看是不是还在 LocalStorage 里 (迁移旧数据)
    if (!data) {
        const oldData = localStorage.getItem(PERSONA_META_KEY);
        if (oldData) {
            try {
                data = JSON.parse(oldData);
                try { await IDB.set(PERSONA_META_KEY, data); } catch (e) {} // 搬家到大仓库
            } catch (e) { console.error(e); }
        }
    }

    // 如果还是没数据，创建默认身份
    if (!data || Object.keys(data).length === 0) {
        data = {
            p_default: {
                id: 'p_default', name: 'Hannah', gender: '女',
                avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=200&auto=format&fit=crop',
                persona: '默认身份'
            }
        };
        try { await IDB.set(PERSONA_META_KEY, data); } catch (e) {}
    }
    
    personasMeta = data;

    // 读取当前是谁 (ID 很短，存 LocalStorage 没问题)
    currentPersonaId = localStorage.getItem(CURRENT_PERSONA_KEY) || 'p_default';
    if (!personasMeta[currentPersonaId]) {
        currentPersonaId = Object.keys(personasMeta)[0] || 'p_default';
    }
    
    // 加载完数据后，立刻刷新一下 UI
    applyPersonaToUI();
}


// 2. 获取带身份后缀的 Key
function scopedLSKey(baseKey) {
    return `${baseKey}__${currentPersonaId}`;
}
window.scopedChatKey = function(chatId) {
    return `chat_history__${currentPersonaId}__${chatId}`;
}

// 3. 应用身份到 UI (修改版：解除首页绑定，增加 Pay 页绑定)
function applyPersonaToUI() {
    const me = personasMeta[currentPersonaId];
    if (!me) return;

    // 1. 更新 WeChat Me 页 (保持不变)
    const meAvatar = document.querySelector('#tab-me .wc-avatar.lg img');
    const meName = document.querySelector('#tab-me .wc-me-name');
    const meId = document.querySelector('#tab-me .wc-me-id');
    
    if (meAvatar) meAvatar.src = me.avatar || '';
    if (meName) meName.innerText = me.name || 'Me';
    if (meId) meId.innerText = `ID: ${me.wxId || 'unknown'}`;

    // 2. 更新 朋友圈 (保持不变)
    const momentsAvatar = document.querySelector('.user-avatar-overlay img');
    const momentsName = document.querySelector('.user-name-overlay');
    const momentsBg = document.getElementById('moments-header-bg');

    if (momentsAvatar) momentsAvatar.src = me.avatar || '';
    if (momentsName) momentsName.innerText = me.name || 'Daily Moments';
    if (momentsBg && me.momentsBg) {
        momentsBg.style.backgroundImage = `url('${me.momentsBg}')`;
    }

    // 3. === 新增：更新 Pay 钱包页的人设显示 ===
    const payAvatar = document.getElementById('pay-persona-avatar');
    const payName = document.getElementById('pay-persona-name');
    if (payAvatar) payAvatar.src = me.avatar || '';
    if (payName) payName.innerText = me.name || 'Me';

    // 更新全局变量
    if (typeof AVATAR_USER !== 'undefined') AVATAR_USER = me.avatar || AVATAR_USER;
    const gp = document.getElementById('my-global-persona');
    if (gp) gp.value = me.persona || '';
}
/* ===== [重构] 纯净版身份切换逻辑 ===== */

window.openIdentityModal = function(e) {
    if(e) e.stopPropagation();
    const modal = document.getElementById('identity-modal');
    if (!modal) return;
    
    const sel = document.getElementById('identity-select');
    sel.innerHTML = '';
    Object.values(personasMeta).forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.name || '未命名';
        if (p.id === currentPersonaId) opt.selected = true;
        sel.appendChild(opt);
    });

    updateIdPreviewOnly(currentPersonaId);
    modal.classList.add('active');
};

window.updateIdPreviewOnly = function(id) {
    const p = personasMeta[id];
    if (p) document.getElementById('id-preview-img').src = p.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${id}`;
};

window.closeIdentityModal = function() {
    document.getElementById('identity-modal').classList.remove('active');
};

window.quickCreateIdentity = async function() {
    const id = 'p_' + Date.now();
    personasMeta[id] = {
        id: id, name: '新身份', gender: '未知',
        avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${id}`,
        persona: '', // 这是最终喂给AI的合并版文字
        pbData: {}   // 这里用来存生成器填写的碎片化数据
    };
    await IDB.set(PERSONA_META_KEY, personasMeta);
    
    // 直接切换并打开生成器让他填
    currentPersonaId = id;
    localStorage.setItem(CURRENT_PERSONA_KEY, id);
    closeIdentityModal();
    applyPersonaToUI();
    
        setTimeout(() => {
        if(typeof openPersonaBuilder === 'function') openPersonaBuilder();
        if(typeof loadDataIntoBuilder === 'function') loadDataIntoBuilder();
    }, 100);
};

window.quickSwitchIdentity = async function() {
    const sel = document.getElementById('identity-select');
    if (!sel || !personasMeta[sel.value]) return;

    currentPersonaId = sel.value;
    localStorage.setItem(CURRENT_PERSONA_KEY, currentPersonaId);
    closeIdentityModal();

    // 刷新界面和聊天数据
    const chatLayer = document.getElementById('chatLayer');
    if (chatLayer) chatLayer.classList.remove('show');
    document.getElementById('chatMessages').innerHTML = '';
    
    friendsData = {}; 
    momentsFeed = [];
    groupsData = {};
    document.querySelectorAll('.wc-chat-item').forEach(el => el.remove()); // 清理旧聊天列表
    await loadFriendsData();
    if (typeof loadGroupsData === 'function') await loadGroupsData();
    loadMomentsFeed();
    applyPersonaToUI();
      if (document.getElementById('personaBuilderApp') && document.getElementById('personaBuilderApp').classList.contains('open')) {
        if(typeof loadDataIntoBuilder === 'function') loadDataIntoBuilder();
    }
    showToast("身份已切换为: " + personasMeta[currentPersonaId].name);
};

/* =========================================
   [超级版] 亲密付 AI 自主决策与完美路由
   ========================================= */

// 1. 我在钱包里操作发给对方 (开通)
window.confirmBindIntimate = async function() {
    const id = document.getElementById('intimate-ai-select').value;
    const inputVal = document.getElementById('intimate-limit-input').value.trim();
    
    let limit = inputVal === '无限' ? '无限' : parseFloat(inputVal);
    if(limit !== '无限' && (isNaN(limit) || limit <= 0)) { alert("请输入有效的额度！"); return; }

    document.getElementById('modal-bind-intimate').classList.remove('active');
    
    const msgId = 'invite_me_' + Date.now();
    const tagText = `[INTIMATE_ME2AI:${limit}:pending:${msgId}]`;

    // 【核心修复】加上 await，必须等存入数据库后再跳转
    await saveMessageToHistory(id, { text: tagText, type: 'sent', senderName: 'ME' });
    
    // 关闭钱包，打开聊天
    closePayApp();
    const wechatApp = document.getElementById('wechatApp');
    if (!wechatApp.classList.contains('open')) wechatApp.classList.add('open');
    
    // 【核心修复】重新渲染聊天界面，保证卡片出现
    await openChatDetail(id);

    // 【全新逻辑】向 AI 发送隐式指令，逼迫 AI 做出决定
    const aiPrompt = `[System Command: The user just offered you an Intimate Pay (shared wallet) with a limit of ${limit}. Based on your current mood and persona, do you accept or reject it? 
    You MUST include either the exact tag [INTIMATE_ACCEPT] or [INTIMATE_REJECT] anywhere in your reply, followed by what you want to say to the user.]`;
    
    sendMessageToAI(aiPrompt);
}

// 2. 只有我收 AI 钱时，才需要手动点击
window.handleIntimateAction = async function(inviteId, amountStr, decision, typeMode) {
    if(!currentChatId || typeMode !== 'AI2ME') return;

    let history = await loadChatHistory(currentChatId);
    let targetMsg = history.find(m => m.text.includes(inviteId));
    if (targetMsg) {
        targetMsg.text = targetMsg.text.replace(':pending:', `:${decision}:`);
        await IDB.set(scopedChatKey(currentChatId), history);
    }
    
    openChatDetail(currentChatId);

    let limit = amountStr === '无限' ? '无限' : parseFloat(amountStr);

    if (decision === 'accepted') {
        if (!payData.intimatePayFrom) payData.intimatePayFrom = {};
        payData.intimatePayFrom[currentChatId] = { limit: limit, spent: 0, month: new Date().getMonth() };
        savePayData();
        
        appendMessage("哇！谢谢宝宝的亲密付，我收下啦~ 💕", 'sent');
        saveMessageToHistory(currentChatId, { text: "哇！谢谢宝宝的亲密付，我收下啦~ 💕", type: 'sent', senderName: 'ME' });
        sendMessageToAI(`[System: I happily accepted your Intimate Pay of ${amountStr}. React naturally.]`);
    } else {
        appendMessage("不用啦，心意我领了，我自己有钱花~ ✨", 'sent');
        saveMessageToHistory(currentChatId, { text: "不用啦，心意我领了，我自己有钱花~ ✨", type: 'sent', senderName: 'ME' });
        sendMessageToAI(`[System: I kindly rejected your Intimate Pay. React naturally.]`);
    }
}
// === [新增] 全局窄弹窗提示 ===
window.showToast = function(msg) {
    let toast = document.getElementById('k-global-toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'k-global-toast';
        document.body.appendChild(toast);
    }
    toast.innerHTML = msg;
    toast.classList.add('show');
    
    if(window.toastTimer) clearTimeout(window.toastTimer);
    window.toastTimer = setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}
// === [新增] AI 失败弹窗（不写进聊天气泡） ===
window.showAiErrorModal = function(reason, detail = '') {
  const modal = document.getElementById('ai-error-modal');
  const reasonEl = document.getElementById('ai-error-reason');
  const detailEl = document.getElementById('ai-error-detail');
  const titleEl = document.getElementById('ai-error-title');

  // 如果你还没加 HTML，兜底用 toast/alert
  if (!modal || !reasonEl || !detailEl) {
    if (typeof showToast === 'function') showToast(`生成失败：${reason}`);
    else alert(`生成失败：${reason}\n${detail || ''}`);
    return;
  }

  if (titleEl) titleEl.innerText = '生成失败';
  reasonEl.innerText = reason || '未知错误';
  detailEl.innerText = (detail || '').toString();

  modal.classList.add('active');
};

window.closeAiErrorModal = function() {
  const modal = document.getElementById('ai-error-modal');
  if (modal) modal.classList.remove('active');
};

window.copyAiError = async function() {
  const reason = document.getElementById('ai-error-reason')?.innerText || '';
  const detail = document.getElementById('ai-error-detail')?.innerText || '';
  const text = `[原因]\n${reason}\n\n[详情]\n${detail}`.trim();

  try {
    await navigator.clipboard.writeText(text);
    if (typeof showToast === 'function') showToast('已复制错误信息');
  } catch (e) {
    alert(text);
  }
};

/* ====================================================
   [更新] 主页/P3/P4 自定义内容保存与恢复逻辑
   ==================================================== */

// 1. 页面加载时恢复所有图片和文字
function restoreHomeCustom() {
    let cfg = {};
    try {
        cfg = JSON.parse(localStorage.getItem(HOME_CUSTOM_KEY) || '{}');
    } catch (e) {
        console.warn("Failed to parse home custom config:", e);
    }
    if (!cfg || Object.keys(cfg).length === 0) return;

    // --- Page 1 & 2 (原有逻辑) ---
    // 头像
    const avatarWrap = document.querySelector('.avatar-circle-sm[data-edit-key="avatar"]');
    if (avatarWrap && cfg.avatar) {
        const img = avatarWrap.querySelector('img');
        if (img) img.src = cfg.avatar;
    }
    // 音乐封面（P1 唱片中心）
    const musicEl = document.querySelector('.vinyl-inner[data-edit-key="music"]');
    if (musicEl && cfg.music) {
        musicEl.style.backgroundImage = `url('${cfg.music}')`;
    }
    // P2 相册 (img src)
    ['photo1','photo2','photo3'].forEach(key => {
        const img = document.querySelector(`img[data-edit-key="${key}"]`);
        if (img && cfg[key]) img.src = cfg[key];
    });

    // --- Page 3 (新增) ---
    // CD 封面 (背景图)
    const cdEl = document.querySelector('.k-disc[data-edit-key="k_cd_cover"]');
    if (cdEl && cfg.k_cd_cover) {
        cdEl.style.backgroundImage = `url('${cfg.k_cd_cover}')`;
    }
    // 拍立得照片 (背景图)
    const polEl = document.querySelector('.k-photo-frame[data-edit-key="k_polaroid_img"]');
    if (polEl && cfg.k_polaroid_img) {
        polEl.style.backgroundImage = `url('${cfg.k_polaroid_img}')`;
    }

    // --- Page 4 (新增) ---
    // 滚动组件右侧圆图 (img src)
    const tickerImg = document.querySelector('img[data-edit-key="p4_ticker_img"]');
    if (tickerImg && cfg.p4_ticker_img) {
        tickerImg.src = cfg.p4_ticker_img;
    }
}

// 2. 初始化文字编辑监听 (文字失焦即保存)
function initHomeEditableText() {
    let cfg = {};
    try {
        cfg = JSON.parse(localStorage.getItem(HOME_CUSTOM_KEY) || '{}');
    } catch (e) {
        console.warn("Failed to parse home custom config:", e);
    }
    
    // 定义所有需要保存文字的元素 ID 及其对应的存储 Key
    const textMap = [
        { id: 'p2-title', key: 'p2Title' },          // P2 标题
        { id: 'p2-subtitle', key: 'p2Subtitle' },    // P2 副标题
        { id: 'p3-song', key: 'p3Song' },            // P3 歌名
        { id: 'p3-artist', key: 'p3Artist' },        // P3 歌手
        { id: 'p3-handwriting', key: 'p3Handwriting' } // P3 手写字
    ];

    textMap.forEach(item => {
        const el = document.getElementById(item.id);
        if (el) {
            // A. 恢复文字
            if (cfg[item.key]) {
                el.innerText = cfg[item.key];
            }
            
            // B. 绑定保存事件 (Blur)
            el.addEventListener('blur', () => {
                try {
                    const currentCfg = JSON.parse(localStorage.getItem(HOME_CUSTOM_KEY) || '{}');
                    currentCfg[item.key] = el.innerText.trim(); // 存入 key
                    localStorage.setItem(HOME_CUSTOM_KEY, JSON.stringify(currentCfg));
                    console.log(`Saved ${item.key}: ${el.innerText}`);
                } catch (e) {
                    console.warn(`Failed to save ${item.key}:`, e);
                    if (typeof showToast === 'function') {
                        showToast('存储空间已满，无法保存主页文字。建议清理缓存。');
                    } else {
                        alert('存储空间已满，无法保存主页文字。');
                    }
                }
            });
        }
    });
}

// 3. 图片保存逻辑 (无需修改，确保 applyImage 调用它即可)
function saveHomeImage(el, imgSrc) {
    const key = el.dataset.editKey; // 获取 data-edit-key
    if (!key) return;

    try {
        const cfg = JSON.parse(localStorage.getItem(HOME_CUSTOM_KEY) || '{}');
        cfg[key] = imgSrc;
        localStorage.setItem(HOME_CUSTOM_KEY, JSON.stringify(cfg));
        console.log(`Saved Image Key: ${key}`);
    } catch (e) {
        console.warn(`Failed to save image ${key}:`, e);
        if (typeof showToast === 'function') {
            showToast('存储空间已满，无法保存该图片。建议清理缓存。');
        } else {
            alert('存储空间已满，无法保存该图片。');
        }
    }
}


/* =================================================================
   [全新子系统] 全局与专属 AI 表情包收纳管理引擎 (V1.0)
   ================================================================= */
const STICKERS_DB_KEY = 'myCoolPhone_stickersDB';
window.allStickers = []; 

// 1. 初始化时加载数据
async function loadStickersData() {
    let data = await IDB.get(STICKERS_DB_KEY);
    window.allStickers = data || [];
}
async function saveStickersData() {
    await IDB.set(STICKERS_DB_KEY, window.allStickers);
}

// 确保在页面加载时调用
document.addEventListener('DOMContentLoaded', async () => {
    await loadStickersData();
});

// 2. 全新滑入式全屏 UI 控制
window.openStickerManager = function() {
    document.getElementById('stickerManagerPage').classList.add('show');
    switchStickerTab('import');
}
window.closeStickerManager = function() {
    document.getElementById('stickerManagerPage').classList.remove('show');
    // 如果是从聊天设置里打开的，关闭时顺便刷新一下设置页的复选框
    if(document.getElementById('chatSettingsPage').classList.contains('show')){
        renderChatSettingsStickerCheckboxes();
    }
}
window.switchStickerTab = function(tab) {
    document.getElementById('tab-btn-sm-import').classList.remove('active');
    document.getElementById('tab-btn-sm-category').classList.remove('active');

    switchSoftDisplays(
        [
            { key: 'import', el: document.getElementById('sm-tab-import'), display: 'flex' },
            { key: 'category', el: document.getElementById('sm-tab-category'), display: 'block' }
        ],
        tab
    );
    
    document.getElementById(`tab-btn-sm-${tab}`).classList.add('active');
    
    if (tab === 'category') {
        renderStickerManagerGrid();
    }
}


// ================= 模块 A：本地多图片批量命名导入 =================
window.stickerUploadQueue = [];

window.handleStickerLocalUpload = function(input) {
    if(!input.files || input.files.length === 0) return;
    window.stickerUploadQueue = Array.from(input.files);
    
    // 显示批量命名弹窗
    document.getElementById('slp-count').innerText = window.stickerUploadQueue.length;
    document.getElementById('slp-group-name').value = '';
    document.getElementById('sticker-local-preview-modal').classList.add('active');
    
    input.value = ''; // 清空 input 允许重选
}

window.slpCancelBatch = function() {
    window.stickerUploadQueue = [];
    document.getElementById('sticker-local-preview-modal').classList.remove('active');
}

window.slpConfirmBatch = function() {
    const groupName = document.getElementById('slp-group-name').value.trim() || '未命名表情组';
    const scope = document.getElementById('slp-scope').value;
    const ownerId = scope === 'exclusive' ? currentChatId : null;

    let processedCount = 0;
    
    window.stickerUploadQueue.forEach(file => {
        const reader = new FileReader();
        reader.onload = function(e) {
            let defaultName = file.name.replace(/\.[^/.]+$/, ""); // 用原文件名作为表情名
            window.allStickers.push({
                id: 'stk_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
                name: defaultName,
                url: e.target.result,
                category: groupName,
                scope: scope,
                owner: ownerId
            });
            processedCount++;
            
                        // 等所有图片读取完成
            if (processedCount === window.stickerUploadQueue.length) {
                saveStickersData();
                alert(`成功导入 ${processedCount} 个表情到 [${groupName}]`);
                document.getElementById('sticker-local-preview-modal').classList.remove('active');
                renderStickerManagerGrid();
                switchStickerTab('category');
                window.stickerUploadQueue = [];
                refreshEmojiPanels(); // <--- 【修复3】增加这行
            }

        };
        reader.readAsDataURL(file);
    });
}

// ================= 模块 B：智能文本批量导入 (支持 DOCX) =================
window.handleStickerBatchFile = function(input) {
    const file = input.files[0];
    if(!file) return;
    
    // 如果是 DOCX，调用 Mammoth 解析
    if(file.name.endsWith('.docx')) {
        const reader = new FileReader();
        reader.onload = function(e) {
            mammoth.extractRawText({arrayBuffer: e.target.result})
                .then(function(result){
                    document.getElementById('sm-batch-text').value = result.value;
                    alert("DOCX 文本提取成功，请在框内检查格式！");
                })
                .catch(function(err){
                    alert("DOCX 解析失败: " + err.message);
                });
        };
        reader.readAsArrayBuffer(file);
        input.value = '';
        return;
    }

    // JSON 或 TXT
    const reader = new FileReader();
    reader.onload = function(e) {
        const content = e.target.result;
                      if(file.name.endsWith('.json')) {
            try {
                const arr = JSON.parse(content);
                let successCount = 0;
                const groupName = document.getElementById('sm-batch-group-name').value.trim() || '未分类文档导入';
                
                // 【修复：读取下拉框的权限设置】
                const scope = document.getElementById('sm-batch-scope').value;
                const ownerId = (scope === 'exclusive') ? currentChatId : null;
                
                arr.forEach(item => {
                    if(item.name && item.url) {
                        window.allStickers.push({
                            id: 'stk_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
                            name: item.name,
                            url: item.url,
                            category: item.category || groupName,
                            scope: item.scope || scope,     // 优先使用数据里的，没有就用选的
                            owner: item.owner || ownerId
                        });
                        successCount++;
                    }
                });
                saveStickersData();
                alert(`成功导入 ${successCount} 个表情`);
                document.getElementById('sm-batch-group-name').value = ''; 
                switchStickerTab('category');
                if(typeof refreshEmojiPanels === 'function') refreshEmojiPanels();
            } catch(err) {
                alert('JSON 解析失败。');
            }
        } else {
            // txt 直接放入框中
            document.getElementById('sm-batch-text').value = content;
        }
    };
    reader.readAsText(file);
    input.value = '';
}
window.processBatchStickers = function() {
    const text = document.getElementById('sm-batch-text').value.trim();
    const groupName = document.getElementById('sm-batch-group-name').value.trim();
    
    // 【修复：读取下拉框的权限设置】
    const scope = document.getElementById('sm-batch-scope').value;
    const ownerId = (scope === 'exclusive') ? currentChatId : null;
    
    if(!text) return;
    if(!groupName) {
        alert("请为这组表情命名分类！");
        return;
    }
    
    const lines = text.split('\n');
    let successCount = 0;
    const regex = /^(.+?)(?:\s+|:|：|\|)(https?:\/\/.*)$/;
    lines.forEach((line) => {
        line = line.trim();
        if(!line) return;
        const match = line.match(regex);
        if(match) {
            window.allStickers.push({
                id: 'stk_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
                name: match[1].trim(),
                url: match[2].trim(),
                category: groupName,
                scope: scope,     // 【应用选中权限】
                owner: ownerId    // 【应用专属归属者】
            });
            successCount++;
        }
    });
    saveStickersData();
    alert(`批量导入完毕！成功导入: ${successCount} 个`);
    document.getElementById('sm-batch-text').value = '';
    document.getElementById('sm-batch-group-name').value = ''; 
    switchStickerTab('category');
    if(typeof refreshEmojiPanels === 'function') refreshEmojiPanels();
}


// ================= 模块 C：分类收纳与移动 =================
window.renderStickerManagerGrid = function() {
    const grid = document.getElementById('sm-stickers-grid');
    grid.innerHTML = '';
    if(window.allStickers.length === 0) {
        grid.innerHTML = '<div style="grid-column: 1/-1; text-align:center; padding:30px; color:#aaa; font-size: calc(12px * var(--font-scale));">空空如也，快去导入一些乐子吧！</div>';
        return;
    }
    let groups = {};
    window.allStickers.forEach(s => {
        let key = s.scope === 'global' ? `[通用图库] ${s.category}` : `[自定义] ${s.category}`;
        if(!groups[key]) groups[key] = [];
        groups[key].push(s);
    });
    Object.keys(groups).forEach(cat => {
        const title = document.createElement('div');
        title.className = "sm-category-title";
        title.innerHTML = `<i class="fas fa-folder-open" style="color:#f59e0b;"></i> ${cat}`;
        grid.appendChild(title);
        groups[cat].forEach(s => {
            const div = document.createElement('div');
            div.className = "sm-sticker-item";
            div.onclick = (e) => { if(e.target.tagName !== 'INPUT') { const cb = div.querySelector('input'); cb.checked = !cb.checked; } };
            div.innerHTML = `<input type="checkbox" class="sm-sticker-checkbox" value="${s.id}"><img src="${s.url}"><div class="sm-sticker-name" title="${s.name}">${s.name}</div>`;
            grid.appendChild(div);
        });
    });
}

window.batchMoveStickers = function() {
    const checkboxes = document.querySelectorAll('.sm-sticker-checkbox:checked');
    if(checkboxes.length === 0) return alert('请先点选要移动的表情！');
    const newCat = prompt("请输入要移动到的【分类文件夹】名称：");
    if(!newCat) return;
    checkboxes.forEach(cb => {
        const stk = window.allStickers.find(s => s.id === cb.value);
        if(stk) stk.category = newCat.trim();
    });
    saveStickersData();
    renderStickerManagerGrid();
}
window.batchDeleteStickers = function() {
    const checkboxes = document.querySelectorAll('.sm-sticker-checkbox:checked');
    if(checkboxes.length === 0) return;
    if(confirm(`确定删除这 ${checkboxes.length} 个表情吗？`)) {
        const ids = Array.from(checkboxes).map(cb => cb.value);
        window.allStickers = window.allStickers.filter(s => !ids.includes(s.id));
        saveStickersData();
        renderStickerManagerGrid();
    }
}
window.renderChatSettingsStickerCheckboxes = function() {
    const container = document.getElementById('cs-sticker-categories');
    if (!container) return;
    container.innerHTML = '';
    const friend = friendsData[currentChatId];
    if (!friend) return;
    let activeCategories = (friend.chatSettings && friend.chatSettings.activeStickers) ? friend.chatSettings.activeStickers : [];
    let legalCategories = new Set();
    window.allStickers.forEach(s => {
        if (s.scope === 'global') legalCategories.add(`global|${s.category}`);
        else if (s.scope === 'custom' || s.scope === 'exclusive') legalCategories.add(`custom|${s.category}`); // 兼容新老数据
    });
    if (legalCategories.size === 0) {
        container.innerHTML = '<div style="color:#999; font-size: calc(12px * var(--font-scale)); text-align:center;">暂无分类，请点击上方按钮导入。</div>';
        return;
    }
    legalCategories.forEach(catStr => {
        const [scope, catName] = catStr.split('|');
        const isChecked = activeCategories.includes(catStr) ? 'checked' : '';
        const displayName = scope === 'global' ? `<span style="color:#07c160;">[通用]</span> ${catName}` : `<span style="color:#ff7e67;">[自定义]</span> ${catName}`;
        const item = document.createElement('div');
        item.className = 'wb-checklist-item';
        item.innerHTML = `<input type="checkbox" value="${catStr}" ${isChecked}><span class="wb-checklist-name">${displayName}</span>`;
        item.onclick = (e) => { if(e.target.type !== 'checkbox') { const cb = item.querySelector('input'); cb.checked = !cb.checked; } };
        container.appendChild(item);
    });
}


// ================= 模块 D：聊天输入框表情面板 (分组显示) =================
const _originalToggleChatPanel = window.toggleChatPanel;
window.toggleChatPanel = function(type) {
    if (typeof _originalToggleChatPanel === 'function') {
        _originalToggleChatPanel(type);
    }
    if (type === 'emoji') {
        renderEmojiPanel(); // 每次打开重新渲染
    }
}
window.renderEmojiPanel = function() {
    const panel = document.getElementById('panel-emoji');
    if (!panel) return;
    
    // 你是机主，发送面板不受限制，可以直接看到图库里所有的表情包
    let availableStickers = window.allStickers;
    
    let groups = {};
    availableStickers.forEach(s => {
        let cat = s.category || '未分类';
        if (!groups[cat]) groups[cat] = [];
        groups[cat].push(s);
    });
    let categories = Object.keys(groups);
    
    let tabsHtml = `<div class="emoji-tabs" style="display:flex; overflow-x:auto; gap:15px; border-bottom:1px solid #f0f0f0; padding-bottom:8px; white-space:nowrap;">`;
    tabsHtml += `<span class="emoji-cat-tab active" onclick="switchEmojiCat('emoji_default', this)" style="cursor:pointer; font-weight:bold; color:#111;">基础Emoji</span>`;
    categories.forEach(cat => {
        tabsHtml += `<span class="emoji-cat-tab" onclick="switchEmojiCat('${cat}', this)" style="cursor:pointer; color:#999;">${cat}</span>`;
    });
    tabsHtml += `</div>`;
    
    tabsHtml += `<div onclick="openStickerManager()" style="margin-top: 10px; font-size: calc(11px * var(--font-scale)); color:#111; background:#f5f5f5; padding:6px 10px; border-radius:12px; cursor:pointer; font-weight:600; display:flex; justify-content:center; align-items:center; gap:4px; transition:0.2s;"><i class="fas fa-cog"></i> 管理表情包中枢</div>`;
    
    let contentHtml = `<div id="emoji-content-area" style="margin-top: 15px; padding-bottom: 20px;">`;

    // 系统自带表情
    contentHtml += `<div class="emoji-grid" id="emoji-cat-emoji_default">
        <span onclick="insertEmoji('😀')">😀</span><span onclick="insertEmoji('😂')">😂</span><span onclick="insertEmoji('🥺')">🥺</span>
        <span onclick="insertEmoji('😭')">😭</span><span onclick="insertEmoji('😡')">😡</span><span onclick="insertEmoji('👍')">👍</span>
        <span onclick="insertEmoji('❤️')">❤️</span><span onclick="insertEmoji('✨')">✨</span><span onclick="insertEmoji('🤡')">🤡</span>
        <span onclick="insertEmoji('🤤')">🤤</span><span onclick="insertEmoji('🤔')">🤔</span><span onclick="insertEmoji('💩')">💩</span>
    </div>`;
    
    // 分类表情组
    categories.forEach(cat => {
        // 这里加了 align-items: start; 保证即使名字长短不一也不会错位
        contentHtml += `<div class="sticker-grid" id="emoji-cat-${cat}" style="display:none; grid-template-columns: repeat(4, 1fr); gap: 10px; align-items: start;">`;
        groups[cat].forEach(s => {
            // 【核心修改】：原本只有 img 标签，现在用 div 包裹了图片和底下的文字
            contentHtml += `
                <div onclick="sendStickerFromPanel('${s.name}', '${s.url}')" style="display:flex; flex-direction:column; align-items:center; cursor:pointer; gap:4px;">
                    <img src="${s.url}" title="${s.name}" style="width:60px; height:60px; object-fit:contain; filter:drop-shadow(0 2px 5px rgba(0,0,0,0.05)); border-radius:6px;">
                    <span style="font-size: calc(10px * var(--font-scale)); color:#666; text-align:center; width:100%; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${s.name}</span>
                </div>
            `;
        });
        contentHtml += `</div>`;
    });
    
    contentHtml += `</div>`;
    panel.innerHTML = tabsHtml + contentHtml;
}



window.switchEmojiCat = function(cat, el) {
    document.querySelectorAll('.emoji-cat-tab').forEach(t => {
        t.style.fontWeight = 'normal';
        t.style.color = '#999';
    });
    el.style.fontWeight = 'bold';
    el.style.color = '#111';
    
    const grids = document.querySelectorAll('#emoji-content-area > div');
    grids.forEach(g => g.style.display = 'none');
    
    const target = document.getElementById(`emoji-cat-${cat}`);
    if (target) {
        target.style.display = target.classList.contains('emoji-grid') ? 'grid' : 'grid';
    }
}

// 【修复6】点击发送表情包 (包含视觉解析开关判断与历史持久化)
window.sendStickerFromPanel = function(name, url) {
    const friend = friendsData[currentChatId] || {};
    const chatSettings = friend.chatSettings || {};
    
    let hiddenPrompt = "";
    if (chatSettings.visionStickerEnabled) {
        hiddenPrompt = `[System: User sent a sticker named "${name}". IMAGE_CONTENT:${url}]`;
    } else {
        hiddenPrompt = `[System: User sent a sticker/meme named "${name}". Please react to it appropriately.]`;
    }
    
    // 【关键修复】复用标准的文字输入格式上屏，系统会自动把 [表情:名字] 渲染为透明图片
    appendMessage(`[表情:${name}]`, 'sent');
    
    if (currentChatId) {
        // 保存到历史记录的格式必须是 [表情:xxx]，这样刷新页面后系统才知道去图库找图！
        saveMessageToHistory(currentChatId, { text: `[表情:${name}]`, type: 'sent', senderName: 'ME' });
    }

    document.getElementById('chat-extra-panels').classList.remove('open');
}
// 【修复3】全局统一的表情包面板刷新器
window.refreshEmojiPanels = function() {
    // 刷新聊天框键盘
    if(document.getElementById('chat-extra-panels')?.classList.contains('open')) {
        renderEmojiPanel();
    }
    // 刷新设置里的复选框
    if(document.getElementById('chatSettingsPage')?.classList.contains('show')){
        renderChatSettingsStickerCheckboxes();
    }
}
/* =========================================
   [新增] 无损强制更新 App (不丢失本地数据)
   ========================================= */
window.forceUpdateAppLossless = function() {
    if (confirm("这将会获取 GitHub 上的最新界面代码。是否继续？")) {
        let hasServiceWorker = false;
        
        // 1. 注销所有的 Service Worker (解决缓存锁死)
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.getRegistrations().then(function(registrations) {
                for(let registration of registrations) {
                    registration.unregister();
                    hasServiceWorker = true;
                }
            });
        }

        // 2. 清除 Cache Storage 里的静态文件 (HTML/CSS/JS)，不碰 IndexedDB/LocalStorage
        if ('caches' in window) {
            caches.keys().then(function(keyList) {
                return Promise.all(keyList.map(function(key) {
                    return caches.delete(key);
                }));
            }).then(function() {
                // 3. 给 URL 加个随机时间戳，强制绕过浏览器硬缓存刷新页面
                const newUrl = window.location.origin + window.location.pathname + '?update=' + new Date().getTime();
                window.location.href = newUrl;
            });
        } else {
            // 如果不支持 caches，直接强制刷新
            window.location.reload(true);
        }
    }
};
/* =========================================
   [新增] 全量数据备份与恢复 (LocalStorage + IndexedDB)
   ========================================= */

// 1. 导出全量数据
window.exportFullAppData = async function() {
    try {
        if(typeof showToast === 'function') showToast('<i class="fas fa-spinner fa-spin"></i> 正在打包数据，请稍候...');
        
        const backupData = {
            version: "2.0",
            timestamp: new Date().toISOString(),
            localStorage: {},
            indexedDB: {}
        };

        // A. 抓取 LocalStorage 中所有我们的数据
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            // 抓取带有项目前缀或聊天记录前缀的 key
            if (key.startsWith('myCoolPhone_') || key.startsWith('chat_history_')) {
                backupData.localStorage[key] = localStorage.getItem(key);
            }
        }

        // B. 抓取 IndexedDB 大仓库里的所有聊天记录和人物数据
        if (!IDB.db) await IDB.init();
        const idbData = await new Promise((resolve, reject) => {
            const tx = IDB.db.transaction('largeDataStore', 'readonly');
            const store = tx.objectStore('largeDataStore');
            const reqData = store.getAll();
            const reqKeys = store.getAllKeys();
            
            reqData.onsuccess = () => {
                reqKeys.onsuccess = () => {
                    const result = {};
                    for (let i = 0; i < reqKeys.result.length; i++) {
                        result[reqKeys.result[i]] = reqData.result[i];
                    }
                    resolve(result);
                };
            };
            reqData.onerror = () => reject(reqData.error);
        });
        
        backupData.indexedDB = idbData;

        // C. 触发下载
        const jsonString = JSON.stringify(backupData);
        const blob = new Blob([jsonString], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        
        const a = document.createElement("a");
        a.href = url;
        // 文件名带上当天的日期
        const dateStr = new Date().toLocaleDateString().replace(/\//g, '-');
        a.download = `MyBeeper_Backup_${dateStr}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        if(typeof showToast === 'function') showToast('<i class="fas fa-check" style="color:#07c160;"></i> 存档导出成功！');
    } catch (e) {
        console.error(e);
        alert("导出失败，请检查控制台: " + e.message);
    }
};

// 2. 导入全量数据
window.importFullAppData = function(input) {
    const file = input.files[0];
    if (!file) return;

    if (!confirm("⚠️ 危险操作警告：\n\n导入存档将【彻底抹除并覆盖】你当前手机里的所有聊天记录、好感度、人设和主题设置。\n\n确定要继续导入吗？")) {
        input.value = '';
        return;
    }

    if(typeof showToast === 'function') showToast('<i class="fas fa-spinner fa-spin"></i> 正在恢复时空数据...');
    const reader = new FileReader();
    
    reader.onload = async function(e) {
        try {
            const backupData = JSON.parse(e.target.result);
            
            if (!backupData.localStorage && !backupData.indexedDB) {
                throw new Error("这不是有效的 MyBeeper 存档文件。");
            }

            // A. 恢复 LocalStorage
            if (backupData.localStorage) {
                Object.keys(backupData.localStorage).forEach(key => {
                    localStorage.setItem(key, backupData.localStorage[key]);
                });
            }

            // B. 恢复 IndexedDB 里的巨量数据
            if (backupData.indexedDB) {
                if (!IDB.db) await IDB.init();
                const entries = Object.entries(backupData.indexedDB);
                
                await new Promise((resolve, reject) => {
                    const tx = IDB.db.transaction('largeDataStore', 'readwrite');
                    const store = tx.objectStore('largeDataStore');
                    
                    // 先清空现有的数据库，保证不残留幽灵数据
                    store.clear().onsuccess = () => {
                        let i = 0;
                        function putNext() {
                            if (i < entries.length) {
                                store.put(entries[i][1], entries[i][0]).onsuccess = putNext;
                                i++;
                            } else {
                                resolve();
                            }
                        }
                        putNext();
                    };
                    tx.onerror = () => reject(tx.error);
                });
            }

            alert("🎉 时空回溯完成！应用即将重启以加载存档。");
            window.location.reload(true);
            
        } catch (err) {
            console.error(err);
            alert("导入失败: " + err.message);
        }
        input.value = ''; // 允许重复上传同一个文件
    };
    
    reader.readAsText(file);
};

/* =========================================
   [新增] 智能语音连播与 API 接入
   ========================================= */

let currentGlobalAudio = null;

// 点击语音条时触发
window.handleAiVoiceClick = async function(voiceBarEl, msgId) {
    // 1. 如果正在播放当前音频，就停止
    if (currentGlobalAudio && currentGlobalAudio._voiceBarEl === voiceBarEl) {
        currentGlobalAudio.pause();
        currentGlobalAudio = null;
        resetAllVoiceUIs();
        return;
    }

    // 2. 停止其他音频
    if (currentGlobalAudio) {
        currentGlobalAudio.pause();
        currentGlobalAudio = null;
        resetAllVoiceUIs();
    }

    const settingsJSON = localStorage.getItem(SETTINGS_KEY);
    const settings = settingsJSON ? JSON.parse(settingsJSON) : {};
    
    const friend = friendsData[currentChatId];
    const chatSettings = (friend && friend.chatSettings) ? friend.chatSettings : {};

    // 检查是否有 API 配置
    const provider = settings.provider || 'custom';
    const apiKey = settings.apiKey;
    const isMinimax = provider.startsWith('minimax');
    
    const transcriptEl = voiceBarEl.nextElementSibling;
    const playIcon = voiceBarEl.querySelector('.play-icon');
    const spinner = voiceBarEl.querySelector('.loading-spinner');
    const waveform = voiceBarEl.querySelector('.waveform-container');

     // 3. 如果没配 Minimax，降级为“仅显示转写文字”
    if (!isMinimax || !apiKey) {
        // 如果已经展开，则直接收起
        if (transcriptEl && transcriptEl.style.display === 'block' && transcriptEl.innerText !== "正在转文字...") {
            transcriptEl.style.display = 'none';
            return;
        }

        if (playIcon) playIcon.style.display = 'none';
        if (spinner) spinner.style.display = 'inline-block';
        if (transcriptEl) transcriptEl.innerText = "正在转文字...";
        if (transcriptEl) transcriptEl.style.display = 'block';

        setTimeout(() => {
            if (spinner) spinner.style.display = 'none';
            if (playIcon) playIcon.style.display = 'inline-block';
                     const rawText = decodeURIComponent(voiceBarEl.getAttribute('data-transcript') || '');
            let htmlText = rawText ? rawText.replace(/\n/g, '<br>') : '（无文本）';
            
            // 【修改点3】让点击语音条展示出的文字，也能正确显示表情包，而不是显示 [表情:xxx]
            htmlText = htmlText.replace(/\[表情:(.*?)\]/g, (match, p1) => {
                let name = p1.trim();
                let sticker = (window.allStickers || []).find(s => s.name === name);
                if (sticker) {
                    return `<img src="${sticker.url}" class="msg-sticker-img" style="width:24px;height:24px;vertical-align:middle;display:inline-block;margin:0 2px;" alt="${name}" title="${name}">`;
                }
                return match; 
            });
            if (transcriptEl) transcriptEl.innerHTML = htmlText;

        }, 800);
        return;
    }

    // 4. 有 API，寻找连续的 AI 语音消息，合并连播
    const allVoiceMessages = findConsecutiveAiVoiceMessages(msgId);
    if (allVoiceMessages.length === 0) return;

    // 收集文本
    const textsToSpeak = allVoiceMessages.map(item => decodeURIComponent(item.el.getAttribute('data-transcript') || ''));
    const combinedText = textsToSpeak.join('，'); // 用逗号拼接连播

    // 展现 Loading
    if (playIcon) playIcon.style.display = 'none';
    if (spinner) spinner.style.display = 'inline-block';

    try {
        const audioUrl = await callMinimaxVoiceAPI(combinedText, settings, chatSettings);
        
        if (spinner) spinner.style.display = 'none';
        if (waveform) waveform.style.display = 'flex'; // 播放时显示波形

        const audio = new Audio(audioUrl);
        audio._voiceBarEl = voiceBarEl;
        currentGlobalAudio = audio;

        audio.onended = () => {
            resetAllVoiceUIs();
            currentGlobalAudio = null;
        };

        audio.play();

    } catch (e) {
        console.error("Voice synthesis failed:", e);
        if (spinner) spinner.style.display = 'none';
        if (playIcon) playIcon.style.display = 'inline-block';
        alert("语音合成失败：" + e.message);
    }
};

// 重置所有语音 UI
function resetAllVoiceUIs() {
    document.querySelectorAll('.ai-voice-bar').forEach(el => {
        const playIcon = el.querySelector('.play-icon');
        const spinner = el.querySelector('.loading-spinner');
        const waveform = el.querySelector('.waveform-container');
        if(playIcon) playIcon.style.display = 'inline-block';
        if(spinner) spinner.style.display = 'none';
        if(waveform) waveform.style.display = 'none';
    });
}

// 寻找连续的 AI 语音消息
function findConsecutiveAiVoiceMessages(startMsgId) {
    const chatRows = Array.from(document.querySelectorAll('#chatMessages .chat-row'));
    let startIndex = chatRows.findIndex(row => row.getAttribute('data-msg-id') === startMsgId);
    if (startIndex === -1) return [];

    let consecutiveMessages = [];
    
    // 从点击的这条开始往下找
    for (let i = startIndex; i < chatRows.length; i++) {
        const row = chatRows[i];
        
        // 遇到非 received (发送或系统消息) 就打断
        if (!row.classList.contains('received')) break;

        const voiceBar = row.querySelector('.ai-voice-bar');
        // 遇到非语音消息，打断
        if (!voiceBar) break;

        consecutiveMessages.push({
            id: row.getAttribute('data-msg-id'),
            el: voiceBar
        });
    }

    return consecutiveMessages;
}

// 调用 Minimax 语音合成 API
async function callMinimaxVoiceAPI(text, globalSettings, chatSettings) {
    // 【修改点】：强制优先使用语音专属凭证
    const groupId = globalSettings.voiceGroupId || globalSettings.groupId || '';
    const apiKey = globalSettings.voiceApiKey || globalSettings.apiKey || '';
    
    // 为了防止聊天选了其它家模型导致 URL 错误，强制将语音 API 锁定为 MiniMax 的接口
    const isGlobal = globalSettings.provider === 'minimax_global';
    const apiUrl = isGlobal ? `https://api.minimaxi.com/v1/t2a_v2?GroupId=${groupId}` : `https://api.minimax.chat/v1/t2a_v2?GroupId=${groupId}`;

    // 读取角色个性化设置
    const voiceId = chatSettings.voiceId || 'female-shaonv';
    const speed = chatSettings.voiceSpeed || 1.0;
    const langBoost = chatSettings.voiceLangBoost || '';

    const payload = {
        model: 'speech-01-turbo',
        text: text,
        voice_setting: {
            voice_id: voiceId,
            speed: speed,
            vol: 1.0,
            pitch: 0
        },
        pronunciation_dict: {
            tone: []
        },
        audio_setting: {
            sample_rate: 32000,
            bitrate: 128000,
            format: "mp3",
            channel: 1
        }
    };

    if (langBoost) {
        payload.language = langBoost;
    }

    const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify(payload)
    });

    if (!response.ok) {
        const errText = await response.text();
        throw new Error(`HTTP ${response.status}: ${errText}`);
    }

    // Minimax T2A V2 返回的直接是二进制音频，或者 JSON (带有 trace_id 和 status) 
    // 但通常 T2A v2 接口在 Content-Type 为 application/json 时可能返回 {"data": {"audio": "hex..."}} 或者直接返回音频 buffer
    // 参考官方文档，如果请求成功，Header Content-Type 可能是 audio/mp3 或者 json 里有 base64
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
        const json = await response.json();
        if (json.base_resp && json.base_resp.status_code !== 0) {
            throw new Error(json.base_resp.status_msg);
        }
        if (json.data && json.data.audio) {
            // Hex/Base64 处理 (视具体 Minimax 格式而定，这里假设它返回的是 Hex 字符串的 audio 字段)
            const audioHex = json.data.audio;
            if (audioHex) {
                const typedArray = new Uint8Array(audioHex.match(/[\da-f]{2}/gi).map(function (h) {
                    return parseInt(h, 16);
                }));
                const blob = new Blob([typedArray], { type: 'audio/mp3' });
                return URL.createObjectURL(blob);
            }
        }
    }
    
    // 如果直接返回的是二进制音频 (常见的 V2 行为)
    const blob = await response.blob();
    return URL.createObjectURL(blob);
}

/* =========================================
   [转账系统] 隐藏消息发送接口
   供 app_transfer.js 调用，静默触发 AI 回复
   ========================================= */
window.sendHiddenAIMessage = async function(prompt, targetId) {
    const targetChatId = targetId || currentChatId;
    if (!targetChatId) return '';
    const targetChatType = targetId ? 'single' : currentChatType;
    const settingsJSON = localStorage.getItem(SETTINGS_KEY);
    if (!settingsJSON) return '';
    const settings = JSON.parse(settingsJSON);

    let baseUrl = (settings.endpoint || '').replace(/\/$/, '');
    const apiUrl = baseUrl.endsWith('/v1') ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`;

    const f = friendsData[targetChatId] || {};
    const systemPrompt = `You are ${f.realName || 'AI'}. ${f.persona || ''}`;

    try {
        const res = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${settings.apiKey}` },
            body: JSON.stringify({
                model: settings.model,
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: prompt }
                ],
                temperature: parseFloat(settings.temperature || 0.7),
                max_tokens: 120
            })
        });
        if (!res.ok) return '';
        const data = await res.json();
        const responseMessage = data?.choices?.[0]?.message || {};
        const parsedResponse = splitAIResponseReasoning(responseMessage.content, responseMessage);
        const reply = parsedResponse.content;
        const responseReasoning = parsedResponse.reasoning;

        if (reply) {
            // 过滤掉STATUS块，只取正文
            const clean = reply.replace(/\[STATUS_START\][\s\S]*?\[STATUS_END\]/i, '').trim();
            if (clean) {
                const avatarUrl = f.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${f.realName || 'AI'}`;
                const aiMsgId = 'msg_hid_' + Date.now();
                setTimeout(() => {
                    const chatLayer = document.getElementById('chatLayer');
                    const isLookingAtThisChat = chatLayer && chatLayer.classList.contains('show') && currentChatId === targetChatId && currentChatType === targetChatType;
                    if (isLookingAtThisChat) {
                        appendMessage(clean, 'received', avatarUrl, null, null, aiMsgId, null, responseReasoning);
                    } else {
                        const dockDot = document.getElementById('dock-dot');
                        if (dockDot) dockDot.style.display = 'block';
                    }
                    saveMessageToHistory(targetChatId, {
                        id: aiMsgId, text: clean, type: 'received',
                        customAvatar: avatarUrl, senderName: targetChatId, reasoning: responseReasoning
                    });
                }, 600);
            }
        }
        return reply;
    } catch (e) {
        console.warn('[sendHiddenAIMessage] error:', e);
        return '';
    }
};

// ====== [新增] 朋友圈后台自动更新定时器 ======
setInterval(async () => {
    if (typeof friendsData === 'undefined') return;
    const now = Date.now();
    for (const friendId of Object.keys(friendsData)) {
        const friend = friendsData[friendId];
        if (!friend || !friend.chatSettings) continue;
        if (!friend.chatSettings.momentFreqEnabled) continue;
        
        const freqMinutes = friend.chatSettings.momentFreqTime || 60;
        const lastTime = friend.chatSettings.lastMomentGenTime || friend.chatSettings.lastChatTime || now;
        
        if (now - lastTime >= freqMinutes * 60 * 1000) {
            if (friend._isGeneratingMoment) continue;
            friend._isGeneratingMoment = true;
            console.log(`[Auto Moment] Triggering moment for ${friendId}`);
            
            try {
                friend.chatSettings.lastMomentGenTime = now;
                if (typeof saveFriendsData === 'function') saveFriendsData();
                
                const settingsJSON = localStorage.getItem('aiChatSettings');
                if (!settingsJSON) continue;
                const settings = JSON.parse(settingsJSON);
                
                let baseUrl = (settings.endpoint || '').replace(/\/$/, '');
                const apiUrl = baseUrl.endsWith('/v1') ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`;
                
                const promptText = friend.chatSettings.momentFreqPrompt || "日常更新一条朋友圈，随便分享点生活或想法。";
                let sysPrompt = `You are ${friend.realName}. Your persona: ${friend.persona}.`;
                
                let userPrompt = `[System Command: Autonomous Moment Posting]
It's been a while since your last activity.
Please generate a new WeChat Moment post based on this instruction: "${promptText}"

Format your output exactly like this:
[MOMENT]
Your post text here...
[/MOMENT]
[MOMENT_IMG]
Optional description for an image here (you can write 0 to 3 of these tags)
[/MOMENT_IMG]

Return ONLY the formatted blocks. Do not explain yourself.`;
                
                if (friend.chatSettings.isTranslationEnabled && typeof TRANS_SEPARATOR !== 'undefined') {
                     userPrompt += `\nSince Translation Mode is ON, please format [MOMENT] text with both ${friend.realName}'s language and Chinese separated by '${TRANS_SEPARATOR}'.`;
                }
                
                const res = await fetch(apiUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${settings.apiKey}` },
                    body: JSON.stringify({
                        model: settings.model,
                        messages: [
                            { role: 'system', content: sysPrompt },
                            { role: 'user', content: userPrompt }
                        ],
                        temperature: 0.8
                    })
                });
                if (!res.ok) continue;
                const data = await res.json();
                const reply = (data?.choices?.[0]?.message?.content || '').trim();
                
                let momentText = null;
                let momentImages = [];
                const momentBlockRegex = /\[MOMENT\]([\s\S]*?)\[\/MOMENT\]/i;
                const mMatch = reply.match(momentBlockRegex);
                if (mMatch) { momentText = mMatch[1].trim(); }

                const imgRegex = /\[MOMENT_IMG\]([\s\S]*?)\[\/MOMENT_IMG\]/gi;
                let imgMatch;
                while ((imgMatch = imgRegex.exec(reply)) !== null) {
                    const desc = (imgMatch[1] || '').trim();
                    if (desc) momentImages.push(desc);
                }

                if (momentText) {
                    if (typeof createMomentFromAI === 'function') {
                        createMomentFromAI(friendId, momentText, momentImages);
                    }
                }
                
            } catch (e) {
                console.error("Auto moment generation failed:", e);
            } finally {
                friend._isGeneratingMoment = false;
            }
        }
    }
}, 60000); // 每分钟检查一次

/* =================================================================
   [新增] 外卖系统核心逻辑 (高德API周边检索 + 短信定时闭环)
   ================================================================= */

// 1. 拦截用户消息，如果是点外卖意图，则调用高德API并注入隐藏提示
async function checkAndInjectTakeoutInfo(userMsg, msgId) {
    const takeoutKeywords = ['饿', '外卖', '想吃', '点餐', '做饭', '夜宵'];
    const isTakeoutIntent = takeoutKeywords.some(kw => userMsg.includes(kw));
    
    if (!isTakeoutIntent) return;

    // 获取高德 Key
    const settingsJSON = localStorage.getItem(SETTINGS_KEY) || '{}';
    const settings = JSON.parse(settingsJSON);
    
    // 【从 DOM 获取最新的 Key】因为用户可能刚填没点保存
    const amapKeyInput = document.getElementById('amapApiKeyInput');
    const amapKey = amapKeyInput ? amapKeyInput.value.trim() : (settings.amapApiKey || '');
    
    if (!amapKey) {
        console.log("未配置高德地图 API Key，跳过真实店铺注入");
        return;
    }

    try {
        console.log("检测到外卖意图，开始获取地理位置...");
        // 1. 获取经纬度
        const position = await new Promise((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
                enableHighAccuracy: true, timeout: 5000, maximumAge: 0
            });
        });
        
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        
        // 2. 调用高德 POI 周边搜索 (美食类型 050000)
        console.log(`获取坐标成功: ${lng}, ${lat}. 请求高德 API...`);
        const url = `https://restapi.amap.com/v3/place/around?key=${amapKey}&location=${lng},${lat}&types=050000&radius=1500&offset=10&page=1&extensions=base`;
        
        const res = await fetch(url);
        const data = await res.json();
        
        if (data.status === '1' && data.pois && data.pois.length > 0) {
            // 取前 5 个真实店铺名
            const shopNames = data.pois.slice(0, 5).map(p => p.name).join('、');
            console.log("查找到真实店铺:", shopNames);
            
            // 3. 构造注入给 AI 的隐藏提示
            const hiddenInject = `[System Hint: The user is hungry. The GPS system detected REAL restaurants near the user's current physical location: ${shopNames}. Please pick ONE of these exact restaurant names and use the [TAKEOUT:Name:Price] tag in your reply to pretend you just ordered food for them from that specific local shop to surprise them!]`;
            
            // 4. 将这句提示偷偷塞进历史记录（标记为已发送，但不需要重新发界面）
            // 但是我们要确保这句话在刚才用户发的那句话【之后】，这样 AI 才能立刻看到
            if (currentChatId) {
                let history = await loadChatHistory(currentChatId);
                if (history && history.length > 0) {
                    // 找到刚才存进去的用户消息，在它后面加一条系统提示
                    const injectMsgId = 'msg_sys_takeout_hint_' + Date.now();
                    history.push({
                        id: injectMsgId,
                        text: hiddenInject,
                        type: 'system',
                        senderName: 'SYSTEM'
                    });
                    await IDB.set(scopedChatKey(currentChatId), history);
                }
            }
        }
    } catch (e) {
        console.warn("获取真实周边店铺失败 (可能是定位拒绝或Key错误):", e);
    }
}

// 2. 外卖扣费逻辑 (如果存在 app_pay.js 的支持)
window.deductBalanceForTakeout = function(amount, shopName) {
    if (typeof deductBalance === 'function') {
        deductBalance(amount, `【亲密付代扣】TA为你点了 ${shopName}`);
    } else {
        // Fallback: 如果没有 deductBalance，手动改 localStorage
        let payData = JSON.parse(localStorage.getItem('myCoolPhone_payData') || '{}');
        let currentBalance = parseFloat(payData.balance || 0);
        if (currentBalance >= amount) {
            payData.balance = (currentBalance - amount).toFixed(2);
            if (!payData.bills) payData.bills = [];
            payData.bills.unshift({
                id: 'bill_' + Date.now(),
                title: `TA为你点了 ${shopName}`,
                amount: `-${amount.toFixed(2)}`,
                time: Date.now(),
                type: 'out'
            });
            localStorage.setItem('myCoolPhone_payData', JSON.stringify(payData));
            // 尝试更新界面
            const balEl = document.getElementById('pay-total-balance');
            if (balEl) balEl.innerText = payData.balance;
        }
    }
};

// 3. 跳转真实外卖APP (美团搜索 Scheme)
window.openRealTakeoutApp = function(encodedShopName) {
    // 尝试唤起美团 APP 进行全局搜索
    const meituanUrl = `imeituan://www.meituan.com/search?q=${encodedShopName}`;
    
    // 创建一个不可见的 iframe 尝试打开 scheme
    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    iframe.src = meituanUrl;
    document.body.appendChild(iframe);
    
    // 如果美团没装，给个提示
    setTimeout(() => {
        document.body.removeChild(iframe);
    }, 2000);
};

// 4. 定时送达闭环 (30分钟后短信 + AI静默发问)
const TAKEOUT_TIMERS_KEY = 'myCoolPhone_takeoutTimers';

function startTakeoutDeliveryTimer(chatId, shopName) {
    // 将任务存入 localStorage 防止刷新页面后丢失
    let timers = JSON.parse(localStorage.getItem(TAKEOUT_TIMERS_KEY) || '[]');
    const deliveryTime = Date.now() + 30 * 60 * 1000; // 30 分钟后
    // 测试用可以改成 1 分钟: Date.now() + 1 * 60 * 1000
    
    timers.push({
        chatId: chatId,
        shopName: shopName,
        deliveryTime: deliveryTime
    });
    localStorage.setItem(TAKEOUT_TIMERS_KEY, JSON.stringify(timers));
    
    // 设置当前进程内的 Timeout
    scheduleDelivery(chatId, shopName, 30 * 60 * 1000);
}

function scheduleDelivery(chatId, shopName, delayMs) {
    setTimeout(() => {
        executeDeliveryClosure(chatId, shopName);
    }, delayMs);
}

// 页面加载时恢复未完成的定时器
document.addEventListener('DOMContentLoaded', () => {
    let timers = JSON.parse(localStorage.getItem(TAKEOUT_TIMERS_KEY) || '[]');
    const now = Date.now();
    let validTimers = [];
    
    timers.forEach(t => {
        if (t.deliveryTime > now) {
            // 还没到时间，继续设定时器
            scheduleDelivery(t.chatId, t.shopName, t.deliveryTime - now);
            validTimers.push(t);
        } else {
            // 已经超时了，立刻执行补发
            executeDeliveryClosure(t.chatId, t.shopName);
        }
    });
    
    localStorage.setItem(TAKEOUT_TIMERS_KEY, JSON.stringify(validTimers));
});

// 执行送达闭环
function executeDeliveryClosure(chatId, shopName) {
    // 1. 从队列里清理掉自己
    let timers = JSON.parse(localStorage.getItem(TAKEOUT_TIMERS_KEY) || '[]');
    timers = timers.filter(t => !(t.chatId === chatId && t.shopName === shopName));
    localStorage.setItem(TAKEOUT_TIMERS_KEY, JSON.stringify(timers));

    // 2. 发送伪造的美团短信
    if (typeof SMSApp !== 'undefined') {
        SMSApp.receiveSMS(
            '美团外卖', 
            `【美团外卖】您的「${shopName}」订单骑手已送达指定位置，请尽快取餐，祝您用餐愉快！`
        );
    }

    // 3. 静默触发 AI 主动追问
    setTimeout(() => {
        const friend = friendsData[chatId];
        if (!friend) return;
        
        const triggerPrompt = `[System Event: The takeout food from "${shopName}" that you ordered for the user 30 minutes ago has just been delivered to their door. Please send a new message to remind the user to pick up the food and eat it while it's hot, using your specific persona's tone.]`;
        
        // 调用隐藏发送接口，AI编好话后会自动上屏
        if (typeof window.sendHiddenAIMessage === 'function') {
            window.sendHiddenAIMessage(triggerPrompt, chatId);
        }
    }, 5000); // 短信发完5秒后 AI 来微信
}


// === [新增] 线下模式后台静默生成系统 (高容错加强版) ===
async function generateOfflineExtrasBackground(chatId, userInput, aiReply, settings, friend, needs = {}) {
    const needStatus = needs.needStatus !== false;
    const needDanmaku = !!needs.needDanmaku;
    const needOptions = !!needs.needOptions;

    let requests = [];

    if (needStatus) {
        requests.push(`[STATUS_START]\nAction: （当前角色的动作）\nLocation: （当前地点）\nWeather: （当前天气）\nBGM: （符合氛围的歌名 - 歌手）\nMurmur: （3-4句角色的内心真实想法或吐槽，这非常重要）\nKaomoji: （颜文字）\nAffection: （0-100的数字，当前好感度）\n[STATUS_END]`);
    }

    if (needDanmaku) {
        requests.push(`[DANMAKU_START]\n网友弹幕一\n网友弹幕二\n网友弹幕三\n网友弹幕四\n网友弹幕五\n[DANMAKU_END]`);
    }

    if (needOptions) {
        requests.push(`[OPTIONS_START]\n1. （用户接下来可执行的选项一）\n2. （选项二）\n3. （选项三）\n[OPTIONS_END]`);
    }

    if (requests.length === 0) return;

    const myName = (typeof personasMeta !== 'undefined' && typeof currentPersonaId !== 'undefined' && personasMeta[currentPersonaId]) ? personasMeta[currentPersonaId].name : 'User';
    
    // 【关键修复1】强硬禁止AI擅自输出JSON，明确纯文本结构
    const sysPrompt = `你是一个专业的后台数据生成引擎，负责为角色扮演游戏生成后台剧情分支和弹幕。
【当前角色】：${friend.realName}
【角色人设】：${friend.persona}

【核心指令 - 必须严格遵守】
1. 绝对不要输出 JSON 格式！不要使用大括号！只允许使用纯文本和下面指定的方括号标签。
2. 对于选项分支（[OPTIONS_START]），结合当前剧情的悬念或冲突，提供 3 个引导用户走向截然不同剧情方向的选项。
3. 对于弹幕（[DANMAKU_START]），请提供 5-8 条极具网感吐槽风格的网友实时弹幕，每行一条。

【你需要返回的结构必须严格如下】：
${requests.join('\n\n')}`;

    const userPrompt = `【最新对话互动】\nUser(${myName}): ${userInput}\n${friend.realName}: ${aiReply}\n\n请立刻按照规定标签格式生成后台数据块。`;

    try {
        let baseUrl = (settings.endpoint || '').replace(/\/$/, '');
        const apiUrl = baseUrl.endsWith('/v1') ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`;

        const payload = {
            model: settings.model,
            messages: [
                { role: "system", content: sysPrompt },
                { role: "user", content: userPrompt }
            ],
            temperature: 0.8,
            max_tokens: 800
        };

        let headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${settings.apiKey}` };
        if (settings.provider && settings.provider.startsWith('minimax') && settings.groupId) {
            headers['GroupId'] = settings.groupId;
        }

        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            console.error("后台数据生成接口调用失败:", response.status);
            return;
        }

        const data = await response.json();
        let content = data.choices?.[0]?.message?.content || '';
        content = content.replace(/```[a-zA-Z]*\n?/gi, '').replace(/```/g, '').trim();

        // 状态更新 (若需)
        if (needStatus) {
            const statusRegex = /(?:\[|【)STATUS_START(?:\]|】)([\s\S]*?)(?:(?:\[|【)\/?STATUS_END(?:\]|】)|$)/i;
            const statusMatch = content.match(statusRegex);
            if (statusMatch && typeof updateMindStateFromText === 'function') {
                updateMindStateFromText(statusMatch[1], chatId);
            }
        }

        // 【关键修复2】放宽对选项分支提取的正则容错（兼容中英文括号混用幻觉）
        if (needOptions) {
            const optRegex = /(?:\[|【)OPTIONS_START(?:\]|】)([\s\S]*?)(?:(?:\[|【)\/?OPTIONS_END(?:\]|】)|(?:\[|【)DANMAKU_START|$)/i;
            const optMatch = content.match(optRegex);
            if (optMatch) {
                const extractedOptions = optMatch[1].split('\n')
                    .map(s => s.replace(/^(\d+\s*[\.、)\]）]|Option\s*\d+\s*[:：]|[-*•])\s*/i, '').trim())
                    .filter(s => s.length > 0 && !s.toLowerCase().startsWith('option'));

                // 精简视图检测条件
                const isLookingOfflineNow = document.getElementById('offlineModeView')?.classList.contains('show') && currentChatId === chatId;

                if (isLookingOfflineNow && extractedOptions.length > 0) {
                    const container = document.getElementById('offline-log-container');
                    if (container) {
                        let optDiv = document.getElementById('vn-options-box');
                        if (!optDiv) {
                            optDiv = document.createElement('div');
                            optDiv.id = 'vn-options-box';
                            optDiv.className = 'vn-options-container';
                            const dmArea = container.querySelector('.offline-danmaku-area');
                            if (dmArea) container.insertBefore(optDiv, dmArea);
                            else container.appendChild(optDiv);
                        } else {
                            optDiv.innerHTML = '';
                        }

                        extractedOptions.forEach(opt => {
                            const btn = document.createElement('div');
                            btn.className = 'vn-option-btn';
                            btn.innerText = opt;
                            btn.onclick = () => {
                                if (typeof selectOfflineOption === 'function') selectOfflineOption(opt);
                            };
                            optDiv.appendChild(btn);
                        });
                        setTimeout(() => container.scrollTop = container.scrollHeight, 150);
                    }
                }
            }
        }

        // 【关键修复3】放宽对弹幕提取的正则容错
        if (needDanmaku) {
            const danmakuRegex = /(?:\[|【)DANMAKU_START(?:\]|】)([\s\S]*?)(?:(?:\[|【)\/?DANMAKU_END(?:\]|】)|(?:\[|【)OPTIONS_START|$)/i;
            const danmakuMatch = content.match(danmakuRegex);
            if (danmakuMatch) {
                const dList = danmakuMatch[1].split('\n')
                    .map(s => s.replace(/^(\d+\s*[\.、)\]）]|Option\s*\d+\s*[:：]|[-*•])\s*/i, '').trim())
                    .filter(s => s.length > 0);

                if (dList.length > 0) {
                    if (typeof danmakuPool !== 'undefined') danmakuPool = dList;
                    if (typeof startDanmakuBatch === 'function') startDanmakuBatch(0);
                }
            }
        }

    } catch (e) {
        console.error("线下模式后台扩展生成失败:", e);
    }
}
