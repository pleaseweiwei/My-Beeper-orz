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
    if (!rawText || isReasoningHidden()) return null;
    // 展示层才执行 markdownOnly 思考脚本，原始 reasoning 仍会写入历史
    const text = typeof applyMarkdownOnlyRegexForDisplay === 'function'
        ? String(applyMarkdownOnlyRegexForDisplay(rawText, 'think') || '').trim()
        : rawText;
    if (!text) return null;
    const details = document.createElement('details');
    details.className = 'message-reasoning';
    details.dataset.reasoning = rawText;

    const summary = document.createElement('summary');
    summary.innerHTML = '<span class="message-reasoning-label"><i class="fas fa-lightbulb"></i> 思考过程</span><i class="fas fa-chevron-down message-reasoning-chevron"></i>';
    const preview = document.createElement('span');
    preview.className = 'message-reasoning-preview';
    preview.textContent = text.replace(/\s+/g, ' ');
    summary.insertBefore(preview, summary.lastElementChild);

    const body = document.createElement('div');
    body.className = 'message-reasoning-content';
    body.textContent = text;
    details.append(summary, body);
    return details;
}

window.splitAIResponseReasoning = splitAIResponseReasoning;
window.isReasoningHidden = isReasoningHidden;
window.createReasoningDetails = createReasoningDetails;
