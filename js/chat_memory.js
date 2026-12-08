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

const MEMORY_KIND_LABELS = {
    fact: '事实', preference: '偏好', event: '事件', promise: '约定',
    relationship: '关系', open_loop: '线索', mistake: '错误', manual: '手动', pending: '未完成'
};

function getMemoryKindLabel(kind) {
    return MEMORY_KIND_LABELS[kind] || '事件';
}

function memoryMatchesFilter(item, filter) {
    if (!filter || filter === 'all' || !item) return filter === 'all' || !filter;
    if (filter === 'pinned') return item.pinned === true;
    if (filter === 'pending') return item.status === 'pending';
    if (filter === 'done') return item.status === 'done';
    return item.kind === filter;
}

function normalizeMemoryText(text) {
    return String(text || '').toLowerCase()
        .replace(/[\s，。！？、,.!?;:：；""''""''（）()【】\[\]…—\-_/\\|*~`'<>]+/g, '');
}

function memoryCharJaccard(a, b) {
    if (!a || !b) return 0;
    const sa = new Set(a), sb = new Set(b);
    let inter = 0;
    for (const c of sa) if (sb.has(c)) inter++;
    const union = sa.size + sb.size - inter;
    return union ? inter / union : 0;
}

/* 合并高度重复的记忆：保留较长文本，合并 keywords；钉住的与状态不同的不合并 */
function dedupeMemories(items) {
    const list = Array.isArray(items) ? items.slice() : [];
    const removed = new Set();
    const changes = [];
    for (let i = 0; i < list.length; i++) {
        if (removed.has(i)) continue;
        const a = list[i];
        if (!a || a.pinned === true) continue;
        const na = normalizeMemoryText(a.text);
        if (na.length < 4) continue;
        for (let j = i + 1; j < list.length; j++) {
            if (removed.has(j)) continue;
            const b = list[j];
            if (!b || b.pinned === true) continue;
            if ((a.status || 'active') !== (b.status || 'active')) continue;
            const nb = normalizeMemoryText(b.text);
            if (nb.length < 4) continue;
            let isDuplicate = false;
            if (na === nb) isDuplicate = true;
            else if ((na.includes(nb) && nb.length >= 6) || (nb.includes(na) && na.length >= 6)) isDuplicate = true;
            else if (na.length >= 6 && nb.length >= 6 && memoryCharJaccard(na, nb) >= 0.85) isDuplicate = true;
            if (!isDuplicate) continue;
            const keep = a.text.length >= b.text.length ? a : b;
            const drop = keep === a ? b : a;
            const kws = new Set([].concat(keep.keywords || [], drop.keywords || []).filter(Boolean));
            keep.keywords = Array.from(kws);
            changes.push(`合并：${drop.text}`);
            removed.add(list.indexOf(drop));
        }
    }
    return { items: list.filter((_, idx) => !removed.has(idx)), changes };
}

window.tokenizeChatMemory = tokenizeChatMemory;
window.createMemoryCard = createMemoryCard;
window.inferMemoryCardState = inferMemoryCardState;
window.selectRelevantMemories = selectRelevantMemories;
window.getMemoryKindLabel = getMemoryKindLabel;
window.memoryMatchesFilter = memoryMatchesFilter;
window.dedupeMemories = dedupeMemories;
