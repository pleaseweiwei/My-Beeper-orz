/* =========================================
   聊天宏展开：角色卡拆分字段与运行时变量
   依赖：friendsData / currentChatId（调用时读取全局，允许未定义）
   ========================================= */

// 统一宏上下文：角色卡拆分字段与运行时变量都在这里汇总
function getChatMacroContext(friend, charName, userName) {
    const f = friend || {};
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const mesExamples = f.mesExample || f.mesExamples || '';
    return {
        char: charName || f.realName || '助手',
        user: userName || 'User',
        description: f.description || f.persona || '',
        personality: f.personality || '',
        scenario: f.scenario || '',
        mesExamples,
        persona: f.persona || '',
        date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
        time: `${pad(now.getHours())}:${pad(now.getMinutes())}`
    };
}

function expandChatMacros(text, context) {
    if (!text) return '';
    const ctx = context || getChatMacroContext(null, '', '');
    return String(text).replace(/\{\{\s*([a-zA-Z_]+)\s*\}\}/g, (whole, rawKey) => {
        const key = rawKey.toLowerCase();
        if (key === 'newline') return '\n';
        if (key === 'random') return String(Math.floor(Math.random() * 100) + 1);
        if (key === 'mes_example' || key === 'mesexamples') return String(ctx.mesExamples || '');
        return Object.prototype.hasOwnProperty.call(ctx, key) ? String(ctx[key] ?? '') : whole;
    });
}

function applyPresetMacros(text, charName, userName) {
    const friend = (typeof friendsData !== 'undefined' && typeof currentChatId !== 'undefined')
        ? friendsData[currentChatId]
        : null;
    return expandChatMacros(text, getChatMacroContext(friend, charName, userName));
}

window.getChatMacroContext = getChatMacroContext;
window.expandChatMacros = expandChatMacros;
window.applyPresetMacros = applyPresetMacros;
