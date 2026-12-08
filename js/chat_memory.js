/* 轻量剧情记忆检索：中文二字片段 + 英文/数字词，重要、未完成、核心与最新记忆优先 */
function createMemoryCard(text, extra = {}) {
    return Object.assign({
        id: 'mem_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        text: String(text || '').trim(),
        timestamp: Date.now(),
        kind: 'event',
        status: 'active',
        pinned: false
    }, extra);
}

function inferMemoryCardState(text) {
    const content = String(text || '');
    const pendingSection = content.match(/【未完成事项】[：:]\s*([^\n]*)/);
    const hasPending = pendingSection
        ? !!pendingSection[1].trim() && !/^(无|没有|暂无)[。.!！\s]*$/.test(pendingSection[1].trim())
        : /约定|答应|承诺|约好了|尚未|还没|未完成|待续|冷战|误会/.test(content);
    return hasPending ? { kind: 'pending', status: 'pending' } : { kind: 'event', status: 'active' };
}

function tokenizeChatMemory(text) {
    const tokens = new Set();
    const normalized = String(text || '').toLowerCase();
    (normalized.match(/[a-z0-9_]+/g) || []).forEach(token => tokens.add(token));
    (normalized.match(/[\u3400-\u9fff]{2,}/g) || []).forEach(run => {
        if (run.length <= 4) tokens.add(run);
        for (let i = 0; i < run.length - 1; i++) tokens.add(run.slice(i, i + 2));
    });
    return tokens;
}

function selectRelevantMemories(items, query, options = {}) {
    const entries = (Array.isArray(items) ? items : [])
        .map((item, index) => ({ item, index, text: String(item && item.text || '').trim() }))
        .filter(entry => entry.text);
    if (!entries.length) return [];
    const limit = Math.max(1, Math.min(20, parseInt(options.limit) || 4));
    const maxChars = Math.max(100, Math.min(8000, parseInt(options.maxChars) || 1200));
    const queryTokens = tokenizeChatMemory(query);
    let latestCore = null;
    let latest = entries[entries.length - 1];
    entries.forEach(entry => { if (entry.item.isCondensed) latestCore = entry; });

    const selected = new Map();
    // 用户钉住与未完成事项不受召回条数限制；后续只受总字数预算约束
    entries.forEach(entry => {
        if (entry.item.pinned === true || entry.item.status === 'pending') selected.set(entry.index, entry);
    });
    if (latestCore) selected.set(latestCore.index, latestCore);
    selected.set(latest.index, latest);

    const scored = entries.map(entry => {
        let score = 0;
        if (queryTokens.size) {
            tokenizeChatMemory([entry.text].concat(entry.item.keywords || []).join(' ')).forEach(token => { if (queryTokens.has(token)) score++; });
        }
        return { entry, score };
    }).filter(row => row.score > 0 && !selected.has(row.entry.index));
    scored.sort((a, b) => b.score - a.score || Number(b.entry.item.isCondensed) - Number(a.entry.item.isCondensed) || b.entry.index - a.entry.index);
    for (const row of scored) {
        if (selected.size >= limit) break;
        selected.set(row.entry.index, row.entry);
    }

    let remaining = maxChars;
    const prioritized = Array.from(selected.values());
    const capped = [];
    prioritized.forEach((entry, position) => {
        if (remaining <= 0) return;
        // 给后面的核心/最新/相关记忆保留预算，避免第一条长文挤掉其余条目
        const allowance = Math.max(1, Math.floor(remaining / (prioritized.length - position)));
        const text = entry.text.length > allowance ? entry.text.slice(0, Math.max(1, allowance - 1)) + '…' : entry.text;
        capped.push(Object.assign({}, entry.item, { text, __memoryIndex: entry.index }));
        remaining -= text.length;
    });
    return capped.sort((a, b) => a.__memoryIndex - b.__memoryIndex).map(item => {
        delete item.__memoryIndex;
        return item;
    });
}

window.tokenizeChatMemory = tokenizeChatMemory;
window.createMemoryCard = createMemoryCard;
window.inferMemoryCardState = inferMemoryCardState;
window.selectRelevantMemories = selectRelevantMemories;
