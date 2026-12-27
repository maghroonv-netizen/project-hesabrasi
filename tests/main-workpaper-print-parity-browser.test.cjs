"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright-core");

const html = fs.readFileSync(
  path.join(__dirname, "..", "audit-google-auto-redesigned.html"),
  "utf8",
);
const appHtml = process.env.MAIN_WORKPAPER_HTML
  ? fs.readFileSync(process.env.MAIN_WORKPAPER_HTML, "utf8")
  : html;
const helperStart = html.indexOf("function copyMainWorkpaperPreviewLayout(");
const helperEnd = html.indexOf("\nfunction printPaper()", helperStart);
assert(helperStart >= 0 && helperEnd > helperStart, "print layout snapshot helper is present immediately before printPaper");
const layoutHelper = html.slice(helperStart, helperEnd);
const printFunctionEnd = html.indexOf("\nfunction previewTools()", helperEnd);
const printFunction = html.slice(helperEnd, printFunctionEnd);
assert.match(printFunction, /copyMainWorkpaperPreviewLayout\(p,clone\)/, "the actual print path snapshots layout from each preview page");
const executablePath = process.env.CHROMIUM_PATH;

test(
  "printed main workpaper keeps the confirmed preview page, columns, row heights, and typography",
  { skip: !executablePath && "Set CHROMIUM_PATH" },
  async () => {
    const browser = await chromium.launch({
      executablePath,
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      await page.setContent(`
        <style>
          #auditShellContent button:not(.mw-detail-open){min-height:33px!important}
          .mw-paper{box-sizing:border-box;width:297mm;height:209.6mm;padding:9.5mm;background:#fff;transform:scale(.5);transform-origin:top right}
          .mw-paper-table{width:100%;table-layout:fixed;border-collapse:collapse}
          .mw-paper-table td{height:2.5mm;font:7pt/.9 sans-serif;border:1px solid #334155}
          .mw-detail-open{display:inline-block;max-width:100%;min-height:0!important;overflow:hidden;white-space:nowrap;font:inherit;padding:0;border:0}
          @media print{#printHost .mw-paper-table td{font-size:16pt!important}#printHost .mw-detail-open{min-height:48px!important;font-size:14pt!important}}
        </style>
        <div id="auditShellContent"><div id="mwPreview"><div class="mw-paper"><table class="mw-paper-table"><colgroup><col style="width:150mm"><col style="width:100mm"></colgroup><tbody><tr><td><button class="mw-detail-open">عنوان حساب نمونه</button></td><td>۱۲۳۴۵۶</td></tr></tbody></table></div></div></div>
        <div id="printHost"></div>
      `);
      await page.addScriptTag({ content: layoutHelper });
      const preview = await page.evaluate(() => {
        const sheet = document.querySelector("#mwPreview .mw-paper");
        const cell = sheet.querySelector("td");
        const title = sheet.querySelector(".mw-detail-open");
        return {
          width: getComputedStyle(sheet).width,
          height: getComputedStyle(sheet).height,
          rowHeight: getComputedStyle(cell).height,
          firstColumn: getComputedStyle(sheet.querySelector("col")).width,
          titleFont: getComputedStyle(title).fontSize,
          titleLineHeight: getComputedStyle(title).lineHeight,
        };
      });
      await page.evaluate(() => {
        const source = document.querySelector("#mwPreview .mw-paper");
        const clone = source.cloneNode(true);
        copyMainWorkpaperPreviewLayout(source, clone);
        clone.style.removeProperty("transform");
        clone.style.removeProperty("transform-origin");
        document.querySelector("#printHost").append(clone);
      });
      await page.emulateMedia({ media: "print" });
      const printed = await page.evaluate(() => {
        const sheet = document.querySelector("#printHost .mw-paper");
        const cell = sheet.querySelector("td");
        const title = sheet.querySelector(".mw-detail-open");
        return {
          width: getComputedStyle(sheet).width,
          height: getComputedStyle(sheet).height,
          rowHeight: getComputedStyle(cell).height,
          firstColumn: getComputedStyle(sheet.querySelector("col")).width,
          titleFont: getComputedStyle(title).fontSize,
          titleLineHeight: getComputedStyle(title).lineHeight,
        };
      });
      assert.equal(printed.width, preview.width);
      assert.equal(printed.height, preview.height);
      assert.equal(printed.firstColumn, preview.firstColumn);
      assert.equal(printed.titleFont, preview.titleFont);
      assert.equal(printed.titleLineHeight, preview.titleLineHeight);
      assert(
        Math.abs(parseFloat(printed.rowHeight) - parseFloat(preview.rowHeight)) < 0.05,
        `row height differs by less than one twentieth of a CSS pixel (${preview.rowHeight} vs ${printed.rowHeight})`,
      );
    } finally {
      await browser.close();
    }
  },
);

test(
  "real main-workpaper preview rows render at 2.5 mm and keep the same size in print",
  { skip: !executablePath && "Set CHROMIUM_PATH" },
  async () => {
    const browser = await chromium.launch({
      executablePath,
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    try {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await context.newPage();
      await page.route("https://workpaper.test/**", (route) =>
        route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: appHtml }),
      );
      await page.addInitScript(() => {
        window.alert = () => {};
        window.confirm = () => true;
        window.print = () => {};
      });
      await page.goto("https://workpaper.test/");
      await page.locator("#auditLoginForm").evaluate((form) => {
        form.elements.username.value = "preview-print-test";
        form.requestSubmit();
      });
      await page.waitForTimeout(80);
      await page.evaluate(() => {
        FULL_ROWS = ACCOUNT_ROWS = [
          { "شماره سند": "1", "نوع سند": "سند جاری", "کد حساب کل": "01", "عنوان حساب کل": "موجودی نقد", "کد حساب معین": "01", "عنوان حساب معین": "بانک", بدهکار: "100000", بستانکار: "0" },
          { "شماره سند": "2", "نوع سند": "سند جاری", "کد حساب کل": "02", "عنوان حساب کل": "درآمد عملیاتی", "کد حساب معین": "01", "عنوان حساب معین": "فروش", بدهکار: "0", بستانکار: "100000" },
        ];
        CLOSING_REVIEW = { source: FULL_ROWS, decisions: new Map(), suggestions: new Map() };
        renderAccountStep(FULL_ROWS);
        ENTRY.phase = "ready";
        CUR_MODULE = "home";
        renderModuleHome();
        paint();
        gotoModule("mainWorkpaper");
      });
      await page.waitForTimeout(80);
      for (let i = 0; i < 4 && await page.locator("#mwMapSave").count(); i++) {
        await page.evaluate(() => {
          const select = document.querySelector("#mwMapDestination");
          select.value = [...select.options].find((option) => option.value)?.value || "";
          document.querySelector("#mwMapSave").onclick();
        });
        await page.waitForTimeout(5);
      }
      await page.evaluate(() => document.querySelector("#mwMapFinish").onclick());
      await page.waitForTimeout(100);
      // The test enters through the app shell's inner module router directly;
      // reveal that same module wrapper before measuring its actual preview.
      await page.evaluate(() => {
        const wrapper = document.querySelector("#auditShellContent > .wrap");
        wrapper?.removeAttribute("hidden");
        if (wrapper) wrapper.style.display = "block";
        window.dispatchEvent(new Event("resize"));
      });
      await page.waitForFunction(() => {
        const paper = document.querySelector("#mwPreview .mw-paper");
        return paper && paper.getBoundingClientRect().width > 0;
      });
      const capturePreview = () => page.evaluate(() => {
        const paper = document.querySelector("#mwPreview .mw-paper");
        const scale = Number(paper.dataset.mwPreviewScale) || 1;
        const rows = [...paper.querySelectorAll(".mw-paper-table tbody tr")];
        return {
          width: getComputedStyle(paper).width,
          height: getComputedStyle(paper).height,
          pagePadding: getComputedStyle(paper).padding,
          tableWidth: getComputedStyle(paper.querySelector(".mw-paper-table")).width,
          columns: [...paper.querySelectorAll(".mw-paper-table colgroup col")].map((col) => getComputedStyle(col).width),
          columnRules: [...paper.querySelectorAll(".mw-paper-table colgroup col")].map((col) => col.style.width || ""),
          rowHeights: rows.map((row) => row.getBoundingClientRect().height / scale),
          rowMillimetres: rows.map((row) => row.getBoundingClientRect().height / scale * 25.4 / 96),
        };
      });
      let preview = await capturePreview();
      assert(preview.rowMillimetres.length >= 2);
      for (const millimetres of preview.rowMillimetres) {
        assert(Math.abs(millimetres - 2.5) < 0.03, `preview row should be 2.5 mm, got ${millimetres.toFixed(3)} mm`);
      }
      const titleHandle = page.locator("#mwPreview .mw-row-resize[data-mw-row-resize='title']").first();
      await titleHandle.focus();
      await titleHandle.press("ArrowUp");
      await page.waitForTimeout(40);
      assert.match(await page.locator("#mwPreview .mw-paper").getAttribute("style"), /--mw-user-title-row:\s*2\.5mm/);
      preview = await capturePreview();
      assert(preview.rowMillimetres.every((millimetres) => Math.abs(millimetres - 2.5) < 0.03));
      await page.locator("#mwPrint").click({ force: true });
      await page.emulateMedia({ media: "print" });
      const printed = await page.evaluate(() => {
        const paper = document.querySelector("#printHost .mw-paper");
        return {
          width: getComputedStyle(paper).width,
          height: getComputedStyle(paper).height,
          pagePadding: getComputedStyle(paper).padding,
          tableWidth: getComputedStyle(paper.querySelector(".mw-paper-table")).width,
          columns: [...paper.querySelectorAll(".mw-paper-table colgroup col")].map((col) => getComputedStyle(col).width),
          columnRules: [...paper.querySelectorAll(".mw-paper-table colgroup col")].map((col) => col.style.width || ""),
          rowHeights: [...paper.querySelectorAll(".mw-paper-table tbody tr")].map((row) => row.getBoundingClientRect().height),
        };
      });
      assert.equal(printed.width, preview.width);
      assert.equal(printed.height, preview.height);
      assert.equal(printed.pagePadding, preview.pagePadding);
      assert.equal(printed.tableWidth, preview.tableWidth);
      assert.deepEqual(printed.columnRules, preview.columnRules);
      assert.equal(printed.columns.length, preview.columns.length);
      printed.columns.forEach((width, index) => {
        assert(Math.abs(parseFloat(width) - parseFloat(preview.columns[index])) < 0.5, `column ${index + 1} must retain its preview width to within half a CSS pixel`);
      });
      assert.equal(printed.rowHeights.length, preview.rowHeights.length);
      printed.rowHeights.forEach((height, index) => {
        assert(Math.abs(height - preview.rowHeights[index]) < 0.05, `print row ${index + 1} must match its preview height`);
      });
      await context.close();
    } finally {
      await browser.close();
    }
  },
);
