/* 后台记忆管家：只负责提示词构造、JSON 解析和卡片应用，不发起请求 */
function normalizeMemoryKind(type) {
    const valid = new Set(['fact', 'preference', 'event', 'promise', 'relationship', 'open_loop', 'mistake']);
    return valid.has(type) ? type : 'event';
}

function buildMemoryReviewPrompt(memoryList, recentConversation, names = {}) {
    const user = names.user || '我';
    const character = names.character || '对方';
    const memories = (Array.isArray(memoryList) ? memoryList : []).map((item, index) => {
        const state = item.status === 'pending' ? '未完成' : item.status === 'done' ? '已完成' : '普通';
        return `${index}. [${item.kind || 'event'} / ${state}] ${item.text}`;
    }).join('\n');
    const lines = (Array.isArray(recentConversation) ? recentConversation : []).map(message => {
        const speaker = message.role === 'user' ? user : character;
        return `${speaker}：${message.text}`;
    }).join('\n');
    return `你是这个聊天的记忆管家。只输出 JSON 数组，不要解释、不要 Markdown。

目标：把最近对话整理成长期有价值的记忆。普通寒暄不要记；事实、偏好、事件、约定、关系变化、未完成事项才记。
规则：
1. add：新增一条记忆，字段 op/type/text，可选 keywords 和 importance。
2. update：用 targetIndex 或 id 指向现有记忆，用 text 替换为更新后的完整事实，不要保留矛盾内容。
3. done：未完成事项已经解决。
4. delete：错误或已完全过时的记忆。
5. ignore：没有值得记录的内容时输出空数组 []。
6. 避免重复；偏好、约定、关系变化优先更新旧记忆，而不是新增。
7. type 只能是 fact / preference / event / promise / relationship / open_loop / mistake。
8. keywords 写便于以后召回的词，可包含场景、地点、人物、品类。
9. importance 只能在极少数真正长期重要时写 "important"。

现有记忆：
${memories || '（暂无）'}

最近对话：
${lines || '（暂无）'}

请只返回 JSON 数组。`;
}

function parseMemoryReviewResponse(text) {
    if (!text) return [];
    const direct = String(text).trim();
    const candidates = [direct];
    const arrayMatch = direct.match(/\[[\s\S]*\]/);
    if (arrayMatch) candidates.push(arrayMatch[0]);
    const fenceMatch = direct.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch) candidates.push(fenceMatch[1].trim());
    for (const candidate of candidates) {
        try {
            const parsed = JSON.parse(candidate);
            return Array.isArray(parsed) ? parsed : (parsed && parsed.operations ? parsed.operations : []);
        } catch (_) {}
    }
    return [];
}

function applyMemoryOperations(friend, operations) {
    if (!friend || !Array.isArray(friend.summaries) || !Array.isArray(operations)) return [];
    const changes = [];
    const deletes = [];
    operations.forEach(operation => {
        if (!operation || !operation.op) return;
        if (operation.op === 'ignore') return;
        const targetIndex = Number.isInteger(operation.targetIndex) ? operation.targetIndex : Number.parseInt(operation.index, 10);
        const existing = friend.summaries[targetIndex];
        if ((operation.op === 'update' || operation.op === 'done' || operation.op === 'delete') && !existing) return;
        const text = String(operation.text || '').trim();
        if (operation.op === 'add') {
            if (!text) return;
            const card = createMemoryCard(text, {
                kind: normalizeMemoryKind(operation.type),
                status: operation.type === 'promise' || operation.type === 'open_loop' ? 'pending' : 'active',
                pinned: operation.importance === 'important',
                keywords: Array.isArray(operation.keywords) ? operation.keywords.map(k => String(k)).filter(Boolean) : []
            });
            friend.summaries.push(card);
            changes.push(`新增：${card.text}`);
        } else if (operation.op === 'update' && existing && text) {
            existing.text = text;
            existing.kind = normalizeMemoryKind(operation.type || existing.kind);
            if (operation.keywords) existing.keywords = operation.keywords.map(k => String(k)).filter(Boolean);
            if (operation.importance === 'important') existing.pinned = true;
            existing.status = existing.kind === 'promise' || existing.kind === 'open_loop' ? 'pending' : 'active';
            changes.push(`更新：${existing.text}`);
        } else if (operation.op === 'done' && existing) {
            existing.status = 'done';
            changes.push(`已完成：${existing.text}`);
        } else if (operation.op === 'delete' && existing) {
            deletes.push({ id: existing.id, fallbackIndex: targetIndex, text: existing.text });
        }
    });
    const withId = deletes.filter(target => target.id);
    const withoutId = deletes.filter(target => !target.id).sort((a, b) => b.fallbackIndex - a.fallbackIndex);
    withId.forEach(target => {
        const index = friend.summaries.findIndex(item => item.id === target.id);
        if (index >= 0) friend.summaries.splice(index, 1);
        changes.push(`删除：${target.text}`);
    });
    withoutId.forEach(target => {
        if (friend.summaries[target.fallbackIndex]) friend.summaries.splice(target.fallbackIndex, 1);
        changes.push(`删除：${target.text}`);
    });
    return changes;
}

window.buildMemoryReviewPrompt = buildMemoryReviewPrompt;
window.parseMemoryReviewResponse = parseMemoryReviewResponse;
window.applyMemoryOperations = applyMemoryOperations;
