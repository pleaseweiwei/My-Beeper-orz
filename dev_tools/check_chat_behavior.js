const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const ANDROID = path.join(ROOT, 'android/app/src/main/assets/www');
const appsSource = fs.readFileSync(path.join(ROOT, 'js/apps.js'), 'utf8');
let passed = 0;

function read(...parts) {
    return fs.readFileSync(path.join(ROOT, ...parts), 'utf8');
}

function extractFunction(source, name) {
    const match = new RegExp(`(?:async\\s+)?function\\s+${name}\\s*\\(`).exec(source);
    assert.ok(match, `找不到函数 ${name}`);
    const bodyStart = source.indexOf('{', match.index + match[0].length);
    let depth = 0;
    for (let i = bodyStart; i < source.length; i++) {
        if (source[i] === '{') depth++;
        if (source[i] === '}') depth--;
        if (depth === 0) return source.slice(match.index, i + 1);
    }
    throw new Error(`函数 ${name} 缺少结束括号`);
}

async function test(name, fn) {
    await fn();
    passed++;
    console.log(`ok ${passed} - ${name}`);
}

function createStore() {
    const values = new Map();
    return {
        getItem: key => values.has(key) ? values.get(key) : null,
        setItem: (key, value) => values.set(key, String(value)),
        removeItem: key => values.delete(key)
    };
}

async function main() {
    await test('宏展开覆盖角色卡字段、运行变量与缺省回退', () => {
        const sandbox = {
            console, Math, Date,
            window: {},
            localStorage: createStore(),
            currentChatId: 'friend',
            friendsData: {
                friend: {
                    realName: '小夏', description: '描述', personality: '性格', scenario: '场景',
                    mesExample: '示例', persona: '旧合并人设'
                }
            }
        };
        vm.createContext(sandbox);
        vm.runInContext(read('js/chat_macros.js'), sandbox);
        const context = sandbox.getChatMacroContext(sandbox.friendsData.friend, '', '我');
        const expanded = sandbox.expandChatMacros(
            '{{char}}|{{user}}|{{description}}|{{personality}}|{{scenario}}|{{mesExamples}}|{{persona}}|A{{newline}}B|{{unknown}}',
            context
        );
        assert.equal(expanded, '小夏|我|描述|性格|场景|示例|旧合并人设|A\nB|{{unknown}}');
        assert.match(sandbox.expandChatMacros('{{date}}', context), /^\d{4}-\d{2}-\d{2}$/);
        assert.match(sandbox.expandChatMacros('{{time}}', context), /^\d{2}:\d{2}$/);
        assert.ok(Number(sandbox.expandChatMacros('{{random}}', context)) >= 1);
        assert.equal(sandbox.applyPresetMacros('{{description}}', '', ''), '描述');
    });

    await test('思考解析兼容原生字段、Anthropic 块和 think 标签', () => {
        const sandbox = { console, window: {}, localStorage: createStore(), document: {} };
        vm.createContext(sandbox);
        vm.runInContext(read('js/chat_reasoning.js'), sandbox);
        const result = sandbox.splitAIResponseReasoning([
            { type: 'thinking', thinking: '块思考' },
            { type: 'text', text: '正文一' },
            { type: 'text', text: '<think>标签思考</think>正文二' },
            { type: 'redacted_thinking', data: '隐藏' }
        ], { reasoning_content: '原生思考' });
        assert.equal(result.content, '正文一\n正文二');
        assert.equal(result.reasoning, '原生思考\n\n块思考\n\n标签思考');
        sandbox.localStorage.setItem('myCoolPhone_aiSettings', JSON.stringify({ hideReasoning: true }));
        assert.equal(sandbox.isReasoningHidden(), true);
    });

    await test('SSE 累加正文、OpenAI 思考与 Anthropic 思考增量', async () => {
        const chunks = [
            'data: {"choices":[{"delta":{"reasoning_content":"思"}}]}\n\n',
            'data: {"choices":[{"delta":{"reasoning_content":"考","content":"你好"}}]}\n\n',
            'data: {"type":"content_block_delta","delta":{"type":"thinking_delta","thinking":"！"}}\n\n',
            'data: {"choices":[{"delta":{"content":"，世界"}}]}\n\ndata: [DONE]\n\n'
        ];
        const encoder = new TextEncoder();
        let index = 0;
        const response = { body: { getReader: () => ({
            read: async () => index < chunks.length
                ? { done: false, value: encoder.encode(chunks[index++]) }
                : { done: true, value: undefined }
        }) } };
        const sandbox = { console, window: {}, TextDecoder, Uint8Array };
        vm.createContext(sandbox);
        vm.runInContext(read('js/chat_stream.js'), sandbox);
        let updates = 0;
        const result = await sandbox.readChatCompletionStream(response, () => updates++);
        assert.equal(result.content, '你好，世界');
        assert.equal(result.reasoning, '思考！');
        assert.equal(updates, 4);
        assert.equal(sandbox.getChatStreamPreviewText('<think>尚未完成'), '');
        assert.equal(sandbox.getChatStreamPreviewText('正文[STATUS_START]尚未完成'), '正文');
    });

    await test('剧情记忆保留核心与最新，并按当前输入检索和截断', () => {
        const sandbox = { console, window: {} };
        vm.createContext(sandbox);
        vm.runInContext(read('js/chat_memory.js'), sandbox);
        const items = [
            { text: '我们曾经在北京看雪' },
            { text: '核心：双方始终互相信任', isCondensed: true },
            { text: '上周去了上海' },
            { text: '今天一起聊了晚饭' }
        ];
        const selected = sandbox.selectRelevantMemories(items, '还记得北京看雪吗', { limit: 4, maxChars: 300 });
        assert.deepEqual(Array.from(selected, item => item.text), ['我们曾经在北京看雪', '核心：双方始终互相信任', '今天一起聊了晚饭']);
        const latestOnly = sandbox.selectRelevantMemories(items, '', { limit: 4, maxChars: 300 });
        assert.deepEqual(Array.from(latestOnly, item => item.text), ['核心：双方始终互相信任', '今天一起聊了晚饭']);
        const capped = sandbox.selectRelevantMemories([{ text: '核'.repeat(150), isCondensed: true }, { text: '新'.repeat(150) }], '', { limit: 4, maxChars: 120 });
        assert.equal(capped.length, 2);
        assert.ok(capped.reduce((sum, item) => sum + item.text.length, 0) <= 120);
        const protectedCards = [
            { text: '普通旧事' },
            { text: '永远记住我的生日', pinned: true },
            { text: '下周去海边的约定', status: 'pending' },
            { text: '已经完成的误会', status: 'done' },
            { text: '最新剧情' }
        ];
        const required = sandbox.selectRelevantMemories(protectedCards, '', { limit: 1, maxChars: 300 });
        assert.deepEqual(Array.from(required, item => item.text), ['永远记住我的生日', '下周去海边的约定', '最新剧情']);
        assert.equal(sandbox.inferMemoryCardState('【未完成事项】：下周去海边').status, 'pending');
        assert.equal(sandbox.inferMemoryCardState('【未完成事项】：无').status, 'active');
        assert.equal(sandbox.createMemoryCard('重要原话', { pinned: true }).pinned, true);
        const keywordItems = [{ text: '我不吃香菜', keywords: ['外卖', '饮食'] }];
        const recalled = sandbox.selectRelevantMemories(keywordItems, '今天点外卖', { limit: 4, maxChars: 300 });
        assert.ok(Array.from(recalled, item => item.text).includes('我不吃香菜'));
    });

    await test('记忆管家解析并应用新增、更新、完成和删除', () => {
        const sandbox = { console, window: {} };
        vm.createContext(sandbox);
        vm.runInContext(read('js/chat_memory.js'), sandbox);
        vm.runInContext(read('js/chat_memory_manager.js'), sandbox);
        const friend = {
            summaries: [
                sandbox.createMemoryCard('喜欢咖啡'),
                sandbox.createMemoryCard('答应下周去海边', { kind: 'promise', status: 'pending' }),
                sandbox.createMemoryCard('旧错误记忆')
            ]
        };
        const operations = sandbox.parseMemoryReviewResponse('```json\n[\n  { "op": "add", "type": "preference", "text": "不吃香菜", "keywords": ["外卖", "饮食"] },\n  { "op": "update", "targetIndex": 0, "text": "最近因为影响睡眠而减少喝咖啡" },\n  { "op": "done", "targetIndex": 1 },\n  { "op": "delete", "targetIndex": 2 }\n]\n```');
        const changes = sandbox.applyMemoryOperations(friend, operations);
        assert.equal(changes.length, 4);
        assert.deepEqual(friend.summaries.map(item => item.text), ['最近因为影响睡眠而减少喝咖啡', '答应下周去海边', '不吃香菜']);
        assert.equal(friend.summaries[0].status, 'active');
        assert.equal(friend.summaries[1].status, 'done');
        assert.equal(JSON.stringify(friend.summaries[2].keywords), JSON.stringify(['外卖', '饮食']));
    });

    await test('记忆类型标签、筛选与重复合并', () => {
        const sandbox = { console, window: {} };
        vm.createContext(sandbox);
        vm.runInContext(read('js/chat_memory.js'), sandbox);
        assert.equal(sandbox.getMemoryKindLabel('preference'), '偏好');
        assert.equal(sandbox.getMemoryKindLabel('unknown'), '事件');
        const items = [
            sandbox.createMemoryCard('我不喜欢吃香菜', { kind: 'preference' }),
            sandbox.createMemoryCard('答应下周去海边', { kind: 'promise', status: 'pending' }),
            sandbox.createMemoryCard('我不喜欢吃香菜。', { kind: 'preference' }),
            sandbox.createMemoryCard('重要记忆', { pinned: true }),
            sandbox.createMemoryCard('已经解决', { status: 'done' })
        ];
        assert.ok(sandbox.memoryMatchesFilter(items[0], 'preference'));
        assert.ok(!sandbox.memoryMatchesFilter(items[0], 'pending'));
        assert.ok(sandbox.memoryMatchesFilter(items[3], 'pinned'));
        const result = sandbox.dedupeMemories(items);
        assert.equal(result.items.length, 4);
        assert.ok(result.changes.some(c => c.startsWith('合并')));
        assert.ok(result.items.some(i => i.text === '重要记忆'));
        assert.ok(result.items.some(i => i.text === '答应下周去海边'));
        assert.ok(result.items.some(i => i.text === '已经解决'));
    });

    await test('正则区分提示词阶段与 markdownOnly 展示阶段', () => {
        const localStorage = createStore();
        localStorage.setItem('myCoolPhone_aiSettings', JSON.stringify({ activePresetId: 'p' }));
        const sandbox = {
            console, window: {}, localStorage,
            SETTINGS_KEY: 'myCoolPhone_aiSettings',
            tavernPresets: [{ id: 'p', regexScripts: [
                { placement: 'ai', regex: 'A', replace: 'X', markdownOnly: true },
                { placement: 'think', regex: 'T', replace: 'R', markdownOnly: true }
            ] }]
        };
        vm.createContext(sandbox);
        vm.runInContext([
            extractFunction(appsSource, 'applyPresetRegexScripts'),
            extractFunction(appsSource, 'getActiveGenerationPreset'),
            extractFunction(appsSource, 'applyMarkdownOnlyRegexForDisplay')
        ].join('\n'), sandbox);
        const scripts = [{ placement: 'ai', regex: 'A', replace: 'X', markdownOnly: true }];
        assert.equal(sandbox.applyPresetRegexScripts('AB', scripts, 'ai', false), 'AB');
        assert.equal(sandbox.applyPresetRegexScripts('AB', scripts, 'ai', true), 'XB');
        assert.equal(sandbox.applyMarkdownOnlyRegexForDisplay('AB', 'ai'), 'XB');
        assert.equal(sandbox.applyMarkdownOnlyRegexForDisplay('AT', 'think'), 'AR');
        const legacyUser = [{ placement: 'user', regex: 'U', replace: 'V', markdownOnly: true }];
        assert.equal(sandbox.applyPresetRegexScripts('U', legacyUser, 'user', false), 'V');
        assert.equal(sandbox.applyPresetRegexScripts('A{', [{ regex: '(', replace: 'x' }], 'ai'), 'A{');
    });

    await test('正则编辑器安全转义 textarea 与属性内容', () => {
        const container = { innerHTML: '', children: [], appendChild(node) { this.children.push(node); } };
        const sandbox = {
            console,
            document: {
                getElementById: () => container,
                createElement: () => ({ style: {}, dataset: {}, className: '', innerHTML: '' })
            }
        };
        vm.createContext(sandbox);
        vm.runInContext(extractFunction(appsSource, 'renderRegexList'), sandbox);
        sandbox.renderRegexList([{ regex: '</textarea>&"', replace: '<b>"</b>' }]);
        const html = container.children[0].innerHTML;
        assert.ok(!html.includes('</textarea>&'));
        assert.ok(html.includes('&lt;/textarea&gt;&amp;&quot;'));
        assert.ok(html.includes('&lt;b&gt;&quot;&lt;/b&gt;'));
    });

    await test('在线重回同步数据库、缓存、待写入和分批渲染状态', async () => {
        const history = [
            { id: 'a', timestamp: 111 }, { id: 'b', timestamp: 222 }, { id: 'c', timestamp: 333 }
        ];
        let saved = null;
        let generated = false;
        const rowB = { id: 'b', nextElementSibling: null, removed: false, getAttribute() { return this.id; }, remove() { this.removed = true; } };
        const rowC = { id: 'c', nextElementSibling: null, removed: false, getAttribute() { return this.id; }, remove() { this.removed = true; } };
        rowB.nextElementSibling = rowC;
        const sandbox = {
            console, window: { _currentChatRenderedCount: 3 }, currentChatId: 'chat',
            chatHistoryCache: { chat: history }, chatHistorySaveTimers: { chat: setTimeout(() => {}, 10000) },
            loadChatHistory: async () => sandbox.chatHistoryCache.chat,
            scopedChatKey: key => key, confirm: () => true,
            showAiErrorModal: (title, message) => { throw new Error(`${title}: ${message}`); },
            document: { getElementById: () => null },
            IDB: { set: async (key, value) => { saved = value; } },
            sendMessageToAI: () => { generated = true; return Promise.resolve(); },
            clearTimeout
        };
        vm.createContext(sandbox);
        vm.runInContext(extractFunction(appsSource, 'performOnlineRegen'), sandbox);
        await sandbox.performOnlineRegen(rowB);
        assert.deepEqual(Array.from(saved, item => item.id), ['a']);
        assert.equal(saved[0].timestamp, 111);
        assert.equal(sandbox.chatHistoryCache.chat, saved);
        assert.equal(sandbox.window._currentChatHistory, saved);
        assert.equal(sandbox.window._currentChatRenderedCount, 1);
        assert.equal(sandbox.chatHistorySaveTimers.chat, undefined);
        assert.ok(rowB.removed && rowC.removed && generated);
    });

    await test('Android 共有资源与关键聊天逻辑保持同步', () => {
        for (const relative of ['js/ui_dialog.js', 'js/chat_macros.js', 'js/chat_reasoning.js', 'js/chat_stream.js', 'js/chat_memory.js', 'js/chat_memory_manager.js', 'js/app_groupchat.js', 'css/modules.css']) {
            assert.equal(read(relative), read('android/app/src/main/assets/www', relative), `${relative} 与 Android 不一致`);
        }
        const androidApps = read('android/app/src/main/assets/www/js/apps.js');
        for (const name of [
            'applyPresetRegexScripts', 'applyMarkdownOnlyRegexForDisplay', 'normalizeImportedRegexPlacement',
            'getActiveGenerationPreset', 'refreshVisibleReasoningUI', 'renderRegexList', 'performOnlineRegen', 'createEditableItem',
            'scheduleAutoMemoryReview', 'runAutoMemoryReview'
        ]) {
            assert.equal(extractFunction(androidApps, name), extractFunction(appsSource, name), `${name} 与 Android 不一致`);
        }
        for (const source of [appsSource, androidApps]) {
            assert.ok(source.includes('options.previewOnly === true'), '缺少 Prompt 预览模式');
            assert.ok(source.includes("if (previewOnly) return { payload, messages: finalMessages"), '预览未在请求前返回');
            assert.ok(source.includes('window.openPromptPreview = async function()'), '缺少 Prompt 预览入口');
            assert.ok(source.includes('window.rememberCurrentMessage = async function()'), '缺少手动记忆入口');
            assert.ok(source.includes("row.item.status !== 'pending'"), '自动合并未保护未完成记忆');
            assert.ok(source.includes('autoMemoryReviewInterval, 10) || 10'), '自动记忆默认轮数不是 10');
            assert.ok(source.includes('function getMemoryContainer('), '缺少记忆容器抽象');
            assert.ok(source.includes('window.setMemoryFilter ='), '缺少记忆筛选入口');
            assert.ok(source.includes('window.mergeDuplicateMemories ='), '缺少合并重复入口');
        }
        const groupSource = read('js/app_groupchat.js');
        const androidGroup = read('android/app/src/main/assets/www/js/app_groupchat.js');
        assert.equal(groupSource, androidGroup, 'app_groupchat.js 与 Android 不一致');
        assert.ok(groupSource.includes('scheduleAutoMemoryReview(targetGroupId'), '群聊未接入自动记忆调度');
        assert.ok(groupSource.includes("'group'"), '群聊调度未标记 group 类型');
        assert.ok(groupSource.includes('memoryCardsStr'), '群聊提示词未注入记忆卡片');
        assert.ok(groupSource.includes('gs-auto-memory-toggle'), '群聊设置未加载自动记忆开关');
        for (const html of [read('index.html'), read('android/app/src/main/assets/www/index.html')]) {
            const uiDialog = html.indexOf('js/ui_dialog.js');
            const macros = html.indexOf('js/chat_macros.js');
            const reasoning = html.indexOf('js/chat_reasoning.js');
            const stream = html.indexOf('js/chat_stream.js');
            const memory = html.indexOf('js/chat_memory.js');
            const manager = html.indexOf('js/chat_memory_manager.js');
            const apps = html.indexOf('js/apps.js');
            assert.ok(uiDialog >= 0 && macros > uiDialog && reasoning > macros && stream > reasoning && memory > stream && manager > memory && apps > manager, '脚本加载顺序错误');
            assert.ok(html.includes('hide-reasoning-toggle'), '缺少思考隐藏开关');
            assert.ok(html.includes('cs-memory-retrieval-toggle'), '缺少记忆检索开关');
            assert.ok(html.includes('id="promptPreviewModal"'), '缺少 Prompt 预览面板');
            assert.ok(html.includes('onclick="openPromptPreview()"'), '缺少 Prompt 预览按钮');
            assert.ok(html.includes('id="menu-btn-remember"'), '缺少“让 TA 记住”菜单');
            assert.ok(html.includes('id="cs-auto-memory-toggle"'), '缺少自动记忆开关');
            assert.ok(html.includes('id="cs-auto-memory-interval" min="1" max="20" value="10"'), '自动记忆默认输入值不是 10');
            assert.ok(html.includes('data-memory-filter="all"'), '缺少记忆筛选按钮');
            assert.ok(html.includes('onclick="mergeDuplicateMemories()"'), '缺少合并重复按钮');
            assert.ok(html.includes('id="gs-auto-memory-toggle"'), '缺少群聊自动记忆开关');
        }
    });

    console.log(`\n${passed} 项检查全部通过`);
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
