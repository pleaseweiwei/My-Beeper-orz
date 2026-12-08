/* =========================================
   AI 回复思考区：解析 reasoning / thinking，渲染折叠栏
   依赖：SETTINGS_KEY（apps.js 全局常量，调用时已加载）
   ========================================= */

function splitAIResponseReasoning(content, responseMessage) {
    const reasoningParts = [];
    const nativeReasoning = responseMessage && (responseMessage.reasoning_content ?? responseMessage.reasoning ?? responseMessage.thinking);
    if (typeof nativeReasoning === 'string' && nativeReasoning.trim()) reasoningParts.push(nativeReasoning.trim());

    let cleanContent = '';
    if (Array.isArray(content)) {
        // 兼容 Anthropic 风格 content 数组：text 与 thinking 块分开收集
        cleanContent = content.map(part => {
            if (!part || typeof part !== 'object') return typeof part === 'string' ? part : '';
            if (part.type === 'thinking') {
                if (typeof part.thinking === 'string' && part.thinking.trim()) reasoningParts.push(part.thinking.trim());
                return '';
            }
            if (part.type === 'redacted_thinking') return '';
            if (typeof part.text === 'string') return part.text;
            if (typeof part.content === 'string') return part.content;
            return '';
        }).filter(Boolean).join('\n');
    } else {
        cleanContent = String(content ?? '');
    }
    cleanContent = cleanContent.replace(/<think\b[^>]*>([\s\S]*?)(?:<\/think\s*>|$)/gi, (_, reasoning) => {
        if (reasoning.trim()) reasoningParts.push(reasoning.trim());
        return '';
    });
    return {
        content: cleanContent.trim(),
        reasoning: [...new Set(reasoningParts)].join('\n\n').trim()
    };
}

function isReasoningHidden() {
    try {
        const key = typeof SETTINGS_KEY !== 'undefined' ? SETTINGS_KEY : 'myCoolPhone_aiSettings';
        const settings = JSON.parse(localStorage.getItem(key) || '{}');
        return settings && settings.hideReasoning === true;
    } catch (e) {
        return false;
    }
}

function createReasoningDetails(reasoning) {
    const rawText = String(reasoning || '').trim();
    if (!rawText) return null;
    // 全局隐藏思考胶囊：用户要求去掉思维链显示。
    // 数据照常解析、落入历史、参与上下文，仅不渲染 UI；
    // 想恢复时在某处设置 window.__ENABLE_REASONING_PILL = true 即可。
    if (!window.__ENABLE_REASONING_PILL) return null;
    if (isReasoningHidden()) return null;
    // 展示层才执行 markdownOnly 思考脚本，原始 reasoning 仍会写入历史
    const text = typeof applyMarkdownOnlyRegexForDisplay === 'function'
        ? String(applyMarkdownOnlyRegexForDisplay(rawText, 'think') || '').trim()
        : rawText;
    if (!text) return null;
    const details = document.createElement('details');
    details.className = 'message-reasoning';
    details.dataset.reasoning = rawText;

    const summary = document.createElement('summary');
    summary.innerHTML = '<span class="message-reasoning-pill"><i class="fas fa-circle"></i><span>思考</span></span>';

    const body = document.createElement('div');
    body.className = 'message-reasoning-content';
    body.textContent = text;
    details.append(summary, body);
    return details;
}

// 同一次生成拆出的多条气泡，只在第一条上显示思考胶囊。
// 判断当前消息是否与容器内最后一条已渲染的 received 消息属于同一次生成：
// 同一发送者 + 时间戳相差小于 5 秒（一次生成内的消息渲染间隔远小于此）。
function isDuplicateBatchReasoning(container, senderName, msgTs) {
    if (!container || !senderName) return false;
    const rows = container.querySelectorAll('.chat-row.received');
    const last = rows[rows.length - 1];
    if (!last || !last.dataset.reasoning) return false;
    if ((last.dataset.msgSender || '') !== String(senderName)) return false;
    const lastTs = parseInt(last.dataset.msgTs || '0', 10);
    const curTs = parseInt(msgTs || '0', 10);
    return lastTs > 0 && curTs > 0 && (curTs - lastTs) < 5000;
}

window.splitAIResponseReasoning = splitAIResponseReasoning;
window.isReasoningHidden = isReasoningHidden;
window.createReasoningDetails = createReasoningDetails;
window.isDuplicateBatchReasoning = isDuplicateBatchReasoning;
