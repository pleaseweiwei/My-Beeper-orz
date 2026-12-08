/**
 * ui_dialog.js —— 统一的美化弹窗（alert / confirm / prompt）
 *
 * 用应用自己的主题样式替换浏览器默认的「系统弹窗」，让提示框不再是
 * 光秃秃的系统样式。
 *
 * 用法：
 *   appAlert('保存成功')                          // 普通提示
 *   appAlert('出错了', { type: 'error' })         // 错误提示
 *   const ok = await appConfirm('确定删除？')      // 确认框（异步，返回 boolean）
 *   const val = await appPrompt('请输入名字', '默认值')  // 输入框（异步，返回 string|null）
 *
 * 本文件加载后会立刻接管 window.alert，
 * 所以所有现存的 alert(...) 调用都会自动变成美化弹窗，无需逐行修改。
 *
 * 注意：confirm / prompt 需要拿到返回值，浏览器里自定义弹窗无法像系统弹窗
 * 那样同步阻塞，因此它们的调用点需要改成 await appConfirm(...) / await appPrompt(...)。
 */
(function (global) {
    'use strict';

    // ===== 队列：多个弹窗按顺序一个个显示，避免重叠 =====
    var queue = [];
    var current = null;      // 当前正在显示的 { opts, resolve, overlay }
    var keyHandler = null;   // 当前弹窗的键盘监听

    function typeMeta(type) {
        switch (type) {
            case 'success': return { icon: 'fa-circle-check', color: '#34c759', title: '提示' };
            case 'error':   return { icon: 'fa-circle-xmark', color: '#ff3b30', title: '出错了' };
            case 'warn':    return { icon: 'fa-triangle-exclamation', color: '#ff9500', title: '注意' };
            case 'question':return { icon: 'fa-circle-question', color: '#007aff', title: '请确认' };
            case 'info':
            default:        return { icon: 'fa-circle-info', color: '#007aff', title: '提示' };
        }
    }

    function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }

    function mountOverlay(overlay) {
        var host = document.body || document.documentElement;
        host.appendChild(overlay);
        // 触发过渡动画
        requestAnimationFrame(function () { overlay.classList.add('app-dialog--show'); });
    }

    function buildDialog(opts) {
        var meta = typeMeta(opts.type);
        var mode = opts.mode; // 'alert' | 'confirm' | 'prompt'

        var overlay = el('div', 'app-dialog-overlay');
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');

        var box = el('div', 'app-dialog');
        box.style.setProperty('--ad-accent', meta.color);

        var head = el('div', 'app-dialog__head');
        var iconWrap = el('div', 'app-dialog__icon');
        var icon = el('i', 'fa-solid ' + meta.icon);
        iconWrap.appendChild(icon);
        head.appendChild(iconWrap);
        var title = el('div', 'app-dialog__title', opts.title || meta.title);
        head.appendChild(title);
        box.appendChild(head);

        var body = el('div', 'app-dialog__body');
        var msg = el('div', 'app-dialog__msg');
        msg.textContent = opts.message == null ? '' : String(opts.message);
        body.appendChild(msg);

        var input = null;
        if (mode === 'prompt') {
            input = document.createElement('input');
            input.type = opts.inputType || 'text';
            input.className = 'app-dialog__input';
            input.value = opts.defaultValue != null ? String(opts.defaultValue) : '';
            if (opts.placeholder) input.placeholder = String(opts.placeholder);
            body.appendChild(input);
        }
        box.appendChild(body);

        var foot = el('div', 'app-dialog__foot');
        if (mode !== 'alert') {
            var cancelBtn = el('button', 'app-dialog__btn app-dialog__btn--cancel', opts.cancelText || '取消');
            cancelBtn.type = 'button';
            foot.appendChild(cancelBtn);
        }
        var okBtn = el('button', 'app-dialog__btn app-dialog__btn--ok', opts.okText || '确定');
        okBtn.type = 'button';
        foot.appendChild(okBtn);
        box.appendChild(foot);

        overlay.appendChild(box);

        return { overlay: overlay, okBtn: okBtn, cancelBtn: foot.querySelector('.app-dialog__btn--cancel'), input: input, box: box };
    }

    function finish(result) {
        if (!current) return;
        var item = current;
        current = null;
        if (keyHandler) {
            document.removeEventListener('keydown', keyHandler);
            keyHandler = null;
        }
        var overlay = item.overlay;
        if (overlay) {
            overlay.classList.remove('app-dialog--show');
            // 等淡出动画结束再移除节点
            setTimeout(function () {
                if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
            }, 180);
        }
        item.resolve(result);
        // 处理队列里的下一个
        setTimeout(pump, 0);
    }

    function pump() {
        if (current || queue.length === 0) return;
        var item = queue.shift();
        var opts = item.opts;

        var built = buildDialog(opts);
        current = { opts: opts, resolve: item.resolve, overlay: built.overlay };

        keyHandler = function (e) {
            if (e.key === 'Escape') {
                e.preventDefault();
                finish(opts.mode === 'confirm' ? false : (opts.mode === 'prompt' ? null : undefined));
            } else if (e.key === 'Enter' && !e.shiftKey) {
                // prompt 里回车 = 确定；confirm/alert 回车 = 确定
                e.preventDefault();
                if (opts.mode === 'prompt') {
                    finish(built.input ? built.input.value : '');
                } else if (opts.mode === 'confirm') {
                    finish(true);
                } else {
                    finish(undefined);
                }
            }
        };
        document.addEventListener('keydown', keyHandler);

        built.okBtn.addEventListener('click', function () {
            if (opts.mode === 'prompt') finish(built.input ? built.input.value : '');
            else if (opts.mode === 'confirm') finish(true);
            else finish(undefined);
        });
        if (built.cancelBtn) {
            built.cancelBtn.addEventListener('click', function () {
                finish(opts.mode === 'confirm' ? false : null);
            });
        }
        // 点遮罩空白处：alert 关闭，confirm/prompt 视为取消
        built.overlay.addEventListener('click', function (e) {
            if (e.target === built.overlay) {
                if (opts.mode === 'confirm') finish(false);
                else if (opts.mode === 'prompt') finish(null);
                else finish(undefined);
            }
        });

        mountOverlay(built.overlay);

        // 自动聚焦：prompt 聚焦输入框并选中文字，否则聚焦确定按钮
        setTimeout(function () {
            if (built.input) {
                try { built.input.focus(); built.input.select(); } catch (err) { /* ignore */ }
            } else if (built.okBtn) {
                try { built.okBtn.focus(); } catch (err) { /* ignore */ }
            }
        }, 30);
    }

    function show(opts) {
        return new Promise(function (resolve) {
            queue.push({ opts: opts, resolve: resolve });
            pump();
        });
    }

    // ===== 对外 API =====
    function appAlert(message, opts) {
        opts = opts || {};
        return show({
            mode: 'alert',
            message: message,
            title: opts.title,
            type: opts.type || 'info',
            okText: opts.okText
        });
    }

    function appConfirm(message, opts) {
        opts = opts || {};
        return show({
            mode: 'confirm',
            message: message,
            title: opts.title,
            type: opts.type || 'question',
            okText: opts.okText,
            cancelText: opts.cancelText
        });
    }

    function appPrompt(message, defaultValue, opts) {
        opts = opts || {};
        return show({
            mode: 'prompt',
            message: message,
            title: opts.title,
            type: opts.type || 'question',
            defaultValue: defaultValue,
            placeholder: opts.placeholder,
            inputType: opts.inputType,
            okText: opts.okText,
            cancelText: opts.cancelText
        });
    }

    global.appAlert = appAlert;
    global.appConfirm = appConfirm;
    global.appPrompt = appPrompt;

    // 判断一条 alert 是否属于「不需要用户点确认」的纯成功/通知提示。
    // 这类消息走顶部一闪而过的 toast，不弹模态框；错误/需要决策的仍弹美化弹窗。
    function isSilentSuccess(str) {
        if (!str) return false;
        if (str.indexOf('\n') !== -1) return false; // 多行可能含重要信息，保留弹窗
        var ok = /成功|已保存|已加入|已删除|已清空|已停止|已启用|已取消|已应用|已更新|已拉黑|已复制|已导入|已导出|同步完成|洗礼完成|融合成功|导入完毕|导出完毕|恭喜|完成！|已处理|已开启|已关闭/.test(str);
        var bad = /失败|错误|无法|请先|请输入|请选择|请填写|找不到|未找到|不支持|解析失败|格式错误|空间不足|权限失败|已过期|不存在|条件未满足|拒绝|异常|注意|警告/.test(str);
        return ok && !bad;
    }

    // ===== 接管 window.alert：成功通知静默 toast，其余走美化弹窗 =====
    // 保存原始引用，万一需要（例如本文件自身异常兜底）还能用。
    var nativeAlert = global.alert;
    global.alert = function (message) {
        try {
            var str = message == null ? '' : String(message);
            if (isSilentSuccess(str) && typeof global.showToast === 'function') {
                global.showToast(str);
                return;
            }
            appAlert(str);
        } catch (err) {
            // 极端情况（如 DOM 尚未就绪）回退到系统弹窗，保证不丢提示
            if (nativeAlert) nativeAlert(message);
        }
    };
})(typeof window !== 'undefined' ? window : this);
