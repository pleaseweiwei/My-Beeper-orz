/* Chat Completions / Anthropic 兼容 SSE 读取：只累加正文与思考，不负责消息解析 */
function getChatStreamText(value) {
    if (typeof value === 'string') return value;
    if (!Array.isArray(value)) return '';
    return value.map(part => {
        if (typeof part === 'string') return part;
        if (!part || typeof part !== 'object') return '';
        return typeof part.text === 'string' ? part.text : '';
    }).join('');
}

function getChatStreamPreviewText(content) {
    return String(content || '')
        .replace(/<think\b[^>]*>[\s\S]*?(?:<\/think\s*>|$)/gi, '')
        .replace(/\[STATUS_START\][\s\S]*?(?:\[STATUS_END\]|$)/gi, '')
        .replace(/<instagram>[\s\S]*?(?:<\/instagram>|$)/gi, '')
        .replace(/\[MOMENT\][\s\S]*?(?:\[\/MOMENT\]|$)/gi, '')
        .replace(/\[MOMENT_IMG\][\s\S]*?(?:\[\/MOMENT_IMG\]|$)/gi, '')
        .trimStart();
}

async function readChatCompletionStream(response, onUpdate) {
    if (!response || !response.body || typeof response.body.getReader !== 'function') {
        throw new Error('当前接口不支持流式读取');
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let content = '';
    let reasoning = '';

    const consume = raw => {
        const data = String(raw || '').trim();
        if (!data || data === '[DONE]') return;
        let event;
        try { event = JSON.parse(data); } catch (_) { return; }
        if (event && event.error) throw new Error(event.error.message || '流式接口返回错误');

        let textDelta = '';
        let reasoningDelta = '';
        if (event && event.type === 'content_block_delta' && event.delta) {
            if (event.delta.type === 'thinking_delta') reasoningDelta = getChatStreamText(event.delta.thinking);
            else if (event.delta.type === 'text_delta') textDelta = getChatStreamText(event.delta.text);
        } else {
            const choice = event && event.choices && event.choices[0];
            const delta = choice && (choice.delta || choice.message);
            if (delta) {
                textDelta = getChatStreamText(delta.content);
                reasoningDelta = getChatStreamText(delta.reasoning_content ?? delta.reasoning ?? delta.thinking);
            }
        }
        if (!textDelta && !reasoningDelta) return;
        content += textDelta;
        reasoning += reasoningDelta;
        if (typeof onUpdate === 'function') onUpdate({ content, reasoning, textDelta, reasoningDelta });
    };

    while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
        let lineEnd;
        while ((lineEnd = buffer.indexOf('\n')) >= 0) {
            const line = buffer.slice(0, lineEnd).replace(/\r$/, '');
            buffer = buffer.slice(lineEnd + 1);
            if (line.startsWith('data:')) consume(line.slice(5));
        }
        if (done) break;
    }
    if (buffer.startsWith('data:')) consume(buffer.slice(5));
    return { content, reasoning };
}

window.getChatStreamPreviewText = getChatStreamPreviewText;
window.readChatCompletionStream = readChatCompletionStream;
