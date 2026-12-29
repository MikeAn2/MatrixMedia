"use strict";

// 仅离线 Shadow DOM 夹具。独立的临时浏览器配置，不加载真实后台、不取 Cookie、不上传视频。
// CHROME_PATH=/path/to/chrome node scripts/test-sph-publish-notice.js
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const puppeteer = require("puppeteer-core");
const { buildSync } = require("esbuild");

const root = path.resolve(__dirname, "..");
const outfile = path.join(root, "test/.cache/sphPublishNotice.cjs");
fs.mkdirSync(path.dirname(outfile), { recursive: true });
buildSync({
  entryPoints: [path.join(root, "src/main/services/upLoad/sphPublishNotice.js")],
  platform: "node", bundle: true, format: "cjs", outfile,
});
const { clickWithSphNotice } = require(outfile);
const selector = ".form-btns>div:last-child button";

// 在独立页面安装合成表单。任何再次按下发表、误点草稿和额外确认均可计数。
function fixture(mode) {
  const app = document.createElement("wujie-app");
  app.className = "wujie_iframe";
  document.body.appendChild(app);
  const root = app.attachShadow({ mode: "open" });
  root.innerHTML = '<div class="form-btns"><div><button>草稿</button></div>' +
    '<div><button id="send">发表</button></div></div>';
  const send = root.querySelector("#send");
  const clicks = { publish: 0, ack: 0, draft: 0 };
  window.counts = clicks;
  window.testWatcher = { handledCount: mode === "old-notice" ? 1 : 0 };
  root.querySelector("button").onclick = () => clicks.draft++;
  function receipt() {
    const signal = document.createElement("div");
    signal.setAttribute("role", "status");
    signal.textContent = "已提交";
    root.appendChild(signal);
    return signal;
  }
  function dialog() {
    const el = document.createElement("div");
    el.className = "weui-desktop-dialog";
    el.innerHTML = "<h2>事项注意</h2>检测到真人出镜<button>我知道了</button>";
    const ok = el.querySelector("button");
    if (mode === "hidden") el.style.display = "none";
    if (mode === "transparent") el.style.opacity = "0";
    if (mode === "offscreen") el.style.transform = "translateX(-5000px)";
    if (mode === "other") el.querySelector("h2").textContent = "声明原创";
    if (mode === "wording") el.querySelector("h2").textContent = "注意事项";
    if (mode === "new-title") el.querySelector("h2").textContent = "以下事项需注意";
    if (mode === "verify") el.childNodes[1].textContent = "真人出镜需要用出镜人形象完成验证";
    if (mode === "not-real") el.childNodes[1].textContent = "检测到不是真人出镜";
    if (mode === "consent-link") el.insertAdjacentHTML("beforeend", '<span tabindex="0" role="switch">查看明细</span>');
    if (mode === "promise") el.append("请先勾选确认");
    if (mode === "face") el.childNodes[1].textContent = "检测到真人出镜，请先刷脸";
    if (mode === "identity") el.append("请先实名认证");
    if (mode === "wrong-subject") el.childNodes[1].textContent = "版权提醒";
    if (mode === "consent") el.append("已阅读并同意协议");
    if (mode === "extra-link") el.insertAdjacentHTML("beforeend", '<a href="#else">其他操作</a>');
    if (mode === "extra-role") el.insertAdjacentHTML("beforeend", '<span role="checkbox">选项</span>');
    if (mode === "not-a-notice") el.childNodes[1].textContent = "并非真人出镜";
    if (mode === "checkbox") el.appendChild(document.createElement("input"));
    if (mode === "disabled") ok.disabled = true;
    if (mode === "aria") ok.setAttribute("aria-disabled", "true");
    if (mode === "other-action") ok.textContent = "同意并继续";
    if (mode === "two-actions") el.appendChild(ok.cloneNode(true));
    if (mode === "role") { el.className = ""; el.setAttribute("role", "dialog"); }
    root.appendChild(el);
    if (mode === "covered-ack") {
      const overlay = document.createElement("div");
      overlay.style.cssText = "position:fixed;inset:0;z-index:100";
      root.appendChild(overlay);
    }
    if (mode === "outer-covered-ack") {
      const overlay = document.createElement("div");
      overlay.style.cssText = "position:fixed;inset:0;z-index:100";
      document.body.appendChild(overlay);
    }
    ok.onclick = () => {
      clicks.ack++;
      if (mode === "stuck") return;
      if (mode === "slow-close") setTimeout(() => el.remove(), 350);
      else el.remove();
      if (mode === "replaced") send.replaceWith(send.cloneNode(true));
      if (mode === "new-root") app.remove();
      if (mode === "navigate") location.hash = "done";
      if (mode === "second-dialog") dialog();
      if (mode === "success") receipt();
      if (mode === "upstream") window.testWatcher.handledCount++;
      if (mode === "wrapped-toast") {
        const wrap = document.createElement("div");
        wrap.innerHTML = '<div role="alert">已提交</div>';
        document.body.appendChild(wrap);
        wrap.remove();
      }
      if (mode === "flash-title") {
        const msg = receipt();
        msg.firstChild.data = "";
      }
      if (mode === "flash-text") {
        const msg = receipt();
        msg.textContent = "";
      }
      if (mode === "brief-busy") {
        send.setAttribute("aria-busy", "true");
        send.removeAttribute("aria-busy");
      }
      if (mode === "flash-loading") {
        send.classList.add("is-loading");
        send.classList.remove("is-loading");
      }
      if (mode === "flash-label") {
        send.textContent = "提交中";
        send.textContent = "发表";
      }
      if (mode === "failure") {
        const error = document.createElement("span");
        error.setAttribute("role", "alert");
        error.textContent = "发布失败";
        root.appendChild(error);
      }
      if (mode === "slow-response") setTimeout(receipt, 810);
      if (mode === "brief-dialog") {
        const aside = document.createElement("div");
        aside.setAttribute("role", "dialog");
        document.body.appendChild(aside);
        aside.remove();
      }
      if (mode === "same-tick") receipt().remove();
      if (mode === "label-changed") send.textContent = "执行别的操作";
      if (mode === "flash") setTimeout(() => {
        const tip = receipt();
        setTimeout(() => tip.remove(), 50);
      }, 25);
      if (mode === "outer-success") document.body.appendChild(receipt());
      if (mode === "manual-click") setTimeout(() => send.click(), 100);
      if (mode === "late-success") setTimeout(receipt, 260);
      if (mode === "disabled-form") send.disabled = true;
      if (mode === "busy") send.setAttribute("aria-busy", "true");
      if (mode === "covered") {
        const cover = document.createElement("div");
        cover.style.cssText = "position:fixed;inset:0;z-index:999";
        root.appendChild(cover);
      }
    };
  }
  if (mode === "already-open") dialog();
  root.addEventListener("click", (e) => {
    if (e.target.id !== "send") return;
    clicks.publish++;
    if (clicks.publish > 1) {
      if (mode === "again") dialog();
      return;
    }
    if (mode === "none" || mode === "already-open") return;
    if (mode === "success-first") receipt();
    if (mode === "first-flash") {
      const tip = receipt();
      setTimeout(() => tip.remove(), 50);
      return setTimeout(dialog, 320);
    }
    if (mode === "first-manual") {
      setTimeout(() => send.click(), 50);
      return setTimeout(dialog, 320);
    }
    if (mode === "delayed") return setTimeout(dialog, 410);
    dialog();
    if (mode === "overlap") dialog();
    if (mode === "outer-overlap") {
      const outer = document.createElement("div");
      outer.setAttribute("role", "dialog");
      outer.textContent = "检查设置";
      document.body.appendChild(outer);
    }
  });
}

const retry = ["old-notice", "new-title", "normal", "delayed", "slow-close", "role", "wording", "again"];
const stop = ["not-real", "consent-link", "promise", "verify", "face", "identity", "outer-overlap", "none", "hidden", "transparent", "offscreen", "other", "wrong-subject",
  "consent", "checkbox", "disabled", "aria", "other-action", "two-actions", "already-open",
  "success-first", "first-flash", "first-manual", "extra-link", "extra-role", "not-a-notice", "overlap", "covered-ack", "outer-covered-ack"];
const ackOnly = ["flash-loading", "flash-label", "failure", "upstream", "wrapped-toast", "flash-title", "flash-text", "brief-busy", "slow-response", "brief-dialog",
  "stuck", "replaced", "new-root", "navigate", "second-dialog", "success",
  "late-success", "flash", "outer-success", "manual-click", "disabled-form", "busy", "covered", "same-tick", "label-changed"];

async function test(browser, mode) {
  const page = await browser.newPage();
  try {
    await page.setOfflineMode(true);
    await page.evaluate(fixture, mode);
    const watcher = await page.evaluateHandle(() => window.testWatcher);
    try {
      await clickWithSphNotice(page, selector, () => page.evaluate((sel) => {
        document.querySelector("wujie-app").shadowRoot.querySelector(sel).click();
      }, selector), watcher);
    } finally {
      await watcher.dispose();
    }
    const observed = await page.evaluate(() => window.counts);
    assert.deepEqual(observed, {
      publish: retry.includes(mode) || ["manual-click", "first-manual"].includes(mode) ? 2 : 1, ack: stop.includes(mode) ? 0 : 1, draft: 0,
    }, mode);
    console.log("PASS", mode, JSON.stringify(observed));
  } finally {
    await page.close();
  }
}

(async () => {
  if (!process.env.CHROME_PATH) throw new Error("请设置 CHROME_PATH 指向本机 Chrome");
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH, headless: "new",
    args: ["--disable-background-networking", "--disable-extensions", "--disable-sync"],
  });
  try {
    console.log(await browser.version());
    const cases = [...retry, ...stop, ...ackOnly];
    for (let i = 0; i < cases.length; i += 4) {
      await Promise.all(cases.slice(i, i + 4).map((mode) => test(browser, mode)));
    }
    console.log("离线检查通过", cases.length);
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
