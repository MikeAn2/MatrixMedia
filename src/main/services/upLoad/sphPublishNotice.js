/**
 * 仅用于视频号直接发表。由 page.evaluateHandle 在首次点击前创建，
 * 保留原表单按钮及地址的引用；不往页面写入状态，不重新寻找替代按钮。
 * 返回的函数每次只推进一步，绝不把关窗或补点本身当成发布成功。
 */
export function createSphNoticeCheckInPage(selector) {
  const app = document.querySelector("wujie-app.wujie_iframe");
  const root = app && app.shadowRoot;
  const button = root && root.querySelector(selector);
  const initialUrl = location.href;
  const label = (el) => String(el.innerText || "").replace(/\s+/g, "");
  const visible = (el) => {
    if (!el.isConnected || el.closest('[hidden], [aria-hidden="true"], [inert]')) return false;
    if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 &&
      rect.left < innerWidth && rect.top < innerHeight;
  };
  const enabled = (el) => !el.matches(
    ':disabled, [aria-disabled="true"], [aria-busy="true"], .weui-desktop-btn_disabled, .is-loading'
  ) && getComputedStyle(el).pointerEvents !== "none";
  const uncovered = (el) => {
    const rect = el.getBoundingClientRect();
    const x = rect.x + rect.width / 2;
    const y = rect.y + rect.height / 2;
    return document.elementFromPoint(x, y) === app && el.contains(root.elementFromPoint(x, y));
  };
  const dialogs = () => Array.from(root.querySelectorAll(
    '.weui-desktop-dialog, [role="dialog"], [role="alertdialog"], .ant-modal'
  )).filter(visible);
  const receiptSelector = [
    '[role="status"]', '[role="alert"]', '[aria-live]', '[class*="toast" i]',
    '[class*="message" i]', '[class*="tips" i]', '[class*="result" i]',
  ].join(", ");
  const receiptText = /已提交|提交成功|发布成功|发表成功|已发表|已发布|已送审|审核中|提交中|发表中|发布中|失败|错误/;
  const hasReceipt = () => [root, document].some((scope) =>
    Array.from(scope.querySelectorAll(receiptSelector)).some((el) => visible(el) && receiptText.test(label(el)))
  );
  const originalLabel = button && label(button);
  if (!button || !/^(发表|发布)$/.test(originalLabel) || dialogs().length || hasReceipt()) {
    return () => "skip";
  }

  let notice = null;
  let clearSince = null;
  let finished = false;
  // 从首击开始记录。用户手动补点、两轮轮询之间出现回执，都不能继续自动点击。
  let clicks = 0;
  const observer = new MutationObserver((records) => {
    if (!clicks || finished) return;
    if (hasReceipt()) { finished = true; return; }
    // 同一轮脚本内被移除的提示，不会再出现在页面查询结果中。
    for (const change of records) {
      for (const el of change.removedNodes) {
        if (el.nodeType === 1 && el.matches(receiptSelector) &&
            receiptText.test((el.textContent || "").replace(/\s+/g, ""))) {
          finished = true;
          return;
        }
      }
    }
  });
  const options = { childList: true, subtree: true, characterData: true, attributes: true };
  const trackClick = () => {
    clicks += 1;
    if (clicks !== 1) { finished = true; return; }
    observer.observe(root, options);
    observer.observe(document.body, options);
  };
  button.addEventListener("click", trackClick, true);
  const cleanup = () => {
    observer.disconnect();
    button.removeEventListener("click", trackClick, true);
  };
  return (dispose = false) => {
    if (dispose) {
      cleanup();
      return "disposed";
    }
    if (finished || clicks !== 1 || location.href !== initialUrl || !button.isConnected ||
        root.querySelector(selector) !== button || label(button) !== originalLabel ||
        !visible(button) || !enabled(button) || hasReceipt()) return "stop";
    const open = dialogs();
    if (!notice) {
      if (!open.length) return "watch";
      if (open.length !== 1) return "stop";
      const dialog = open[0];
      const content = label(dialog);
      // 只识别真人出镜的告知，不能代替用户同意协议、作出声明或处理风控。
      if (!/事项注意|注意事项/.test(content) || !content.includes("真人出镜") ||
          /协议|授权|同意|声明|身份验证|验证码|违规|风险|确认发布|确认发表|(?:非|没有|无|不含|不涉及)真人出镜/.test(content) ||
          dialog.querySelector('input, textarea, select, [role="checkbox"], [contenteditable="true"]')) return "stop";
      const actions = Array.from(dialog.querySelectorAll(
        'button, [role="button"], .weui-desktop-btn, a[href], [role="link"]'
      )).filter(visible);
      if (actions.length !== 1 || actions[0].matches('a[href], [role="link"]') ||
          label(actions[0]) !== "我知道了" ||
          !enabled(actions[0]) || !uncovered(actions[0])) return "stop";
      notice = dialog;
      actions[0].click();
      return "acknowledged";
    }
    if (open.length) {
      if (clearSince !== null || open.length !== 1 || open[0] !== notice) return "stop";
      return "closing";
    }
    // 留出关闭动画和异步回执到达的时间；补点前同轮再检查原按钮及遮挡。
    if (clearSince === null) clearSince = performance.now();
    if (performance.now() - clearSince < 400) return "settling";
    if (!uncovered(button)) return "stop";
    finished = true;
    cleanup();
    button.click();
    return "retried";
  };
}

export async function clickWithSphNotice(page, selector, firstClick) {
  const check = await page.evaluateHandle(createSphNoticeCheckInPage, selector).catch(() => null);
  try {
    await firstClick();
    if (!check) return;
    // 首次点击后观察约两秒。弹窗消失后最多补点一次，绝不重放整次上传。
    let acknowledged = false;
    for (let i = 0; i < 18; i++) {
      const state = await check.evaluate((step) => step()).catch(() => "stop");
      if (state === "skip" || state === "stop") break;
      if (state === "acknowledged") {
        acknowledged = true;
        console.log("[sph] 已确认真人出镜事项注意，等待弹窗关闭");
      }
      if (state === "retried") {
        console.log("[sph] 原表单补点一次发表，等待作品列表核验");
        break;
      }
      if (!acknowledged && i >= 10) break;
      await page.waitForTimeout(200).catch(() => {});
    }
  } finally {
    if (check) {
      await check.evaluate((step) => step(true)).catch(() => {});
      await check.dispose().catch(() => {});
    }
  }
}
