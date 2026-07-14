const state = {
  receipts: [],
  files: new Map(),
  selectedId: null,
  selectedDocumentIds: new Set(),
  latestRaw: {},
  endpoint: "",
  emailImport: {
    configured: false,
    mailbox: "",
    message: "",
    setup: [],
  },
};

const els = {
  fileInput: document.querySelector("#fileInput"),
  folderInput: document.querySelector("#folderInput"),
  uploadBtn: document.querySelector("#uploadBtn"),
  dropUploadBtn: document.querySelector("#dropUploadBtn"),
  dropZone: document.querySelector("#dropZone"),
  rows: document.querySelector("#receiptRows"),
  form: document.querySelector("#detailForm"),
  preview: document.querySelector("#previewPane"),
  confidence: document.querySelector("#confidenceBadge"),
  rawText: document.querySelector("#rawText"),
  endpointInput: document.querySelector("#endpointInput"),
  connectionState: document.querySelector("#connectionState"),
  metricTotal: document.querySelector("#metricTotal"),
  metricReady: document.querySelector("#metricReady"),
  metricReview: document.querySelector("#metricReview"),
  metricStack: document.querySelector("#metricStack"),
  triageTotal: document.querySelector("#triageTotal"),
  triageIssues: document.querySelector("#triageIssues"),
  triageReady: document.querySelector("#triageReady"),
  triagePackage: document.querySelector("#triagePackage"),
  issueCount: document.querySelector("#issueCount"),
  issueList: document.querySelector("#issueList"),
  fixFirstIssueBtn: document.querySelector("#fixFirstIssueBtn"),
  categoryFilter: document.querySelector("#categoryFilter"),
  importStatus: document.querySelector("#importStatus"),
  summaryGrid: document.querySelector("#summaryGrid"),
  exportList: document.querySelector("#exportList"),
  reportMonth: document.querySelector("#reportMonth"),
  docsTaxFilter: document.querySelector("#docsTaxFilter"),
  docsTypeFilter: document.querySelector("#docsTypeFilter"),
  docsProjectFilter: document.querySelector("#docsProjectFilter"),
  docsPreviewPane: document.querySelector("#docsPreviewPane"),
  docsPreviewMeta: document.querySelector("#docsPreviewMeta"),
  footerCount: document.querySelector("#footerCount"),
  footerAmount: document.querySelector("#footerAmount"),
  docsSelectedSummary: document.querySelector("#docsSelectedSummary"),
  summaryCurrencySelect: document.querySelector("#summaryCurrencySelect"),
  reRecognizeBtn: document.querySelector("#reRecognizeBtn"),
  downloadCsvBtn: document.querySelector("#downloadCsvBtn"),
  downloadJsonBtn: document.querySelector("#downloadJsonBtn"),
  printBtn: document.querySelector("#printBtn"),
  sampleBtn: document.querySelector("#sampleBtn"),
  topEmailBtn: document.querySelector("#topEmailBtn"),
  quickUploadBtn: document.querySelector("#quickUploadBtn"),
  emailImportBtn: document.querySelector("#emailImportBtn"),
  quickSampleBtn: document.querySelector("#quickSampleBtn"),
  reviewIssuesBtn: document.querySelector("#reviewIssuesBtn"),
  archiveMonth: document.querySelector("#archiveMonth"),
  archiveFolders: document.querySelector("#archiveFolders"),
  archiveRules: document.querySelector("#archiveRules"),
  archiveEmailBtn: document.querySelector("#archiveEmailBtn"),
  archiveUploadBtn: document.querySelector("#archiveUploadBtn"),
  archiveIssuesBtn: document.querySelector("#archiveIssuesBtn"),
  viewTitle: document.querySelector("#viewTitle"),
  detailMeta: document.querySelector("#detailMeta"),
  startPanel: document.querySelector("#startPanel"),
  receiptWorkspace: document.querySelector("#receiptWorkspace"),
};

init();

async function init() {
  bindEvents();
  setCurrentMonth();
  await loadConfig();
  render();
}

function bindEvents() {
  document.querySelectorAll(".nav-item").forEach((button) => {
    button.addEventListener("click", () => setView(button.dataset.view));
  });

  bindClick(els.uploadBtn, () => els.fileInput.click());
  bindClick(els.dropUploadBtn, () => els.fileInput.click());
  els.fileInput.addEventListener("change", (event) => handleFiles(event.target.files));
  els.folderInput.addEventListener("change", (event) => handleFolderFiles(event.target.files));

  if (els.dropZone) {
    els.dropZone.addEventListener("dragover", (event) => {
      event.preventDefault();
      els.dropZone.classList.add("dragging");
    });
    els.dropZone.addEventListener("dragleave", () => els.dropZone.classList.remove("dragging"));
    els.dropZone.addEventListener("drop", (event) => {
      event.preventDefault();
      els.dropZone.classList.remove("dragging");
      handleFiles(event.dataTransfer.files);
    });
  }

  els.form.addEventListener("input", updateSelectedFromForm);
  els.categoryFilter.addEventListener("change", renderRows);
  if (els.reportMonth) els.reportMonth.addEventListener("change", renderReports);
  if (els.docsTaxFilter) els.docsTaxFilter.addEventListener("change", renderReports);
  if (els.docsTypeFilter) els.docsTypeFilter.addEventListener("change", renderReports);
  if (els.docsProjectFilter) els.docsProjectFilter.addEventListener("change", renderReports);
  if (els.summaryCurrencySelect) els.summaryCurrencySelect.addEventListener("change", render);
  bindClick(els.downloadCsvBtn, downloadCsv);
  bindClick(els.downloadJsonBtn, downloadJson);
  bindClick(els.printBtn, () => window.print());
  bindClick(els.sampleBtn, addSampleInbox);
  bindClick(els.topEmailBtn, importForwardedEmails);
  bindClick(els.quickUploadBtn, () => els.fileInput.click());
  bindClick(els.emailImportBtn, () => els.folderInput.click());
  bindClick(els.quickSampleBtn, addSampleInbox);
  bindClick(els.reviewIssuesBtn, showIssues);
  if (els.archiveMonth) els.archiveMonth.addEventListener("change", renderArchive);
  bindClick(els.archiveEmailBtn, () => els.folderInput.click());
  bindClick(els.archiveUploadBtn, () => els.fileInput.click());
  bindClick(els.archiveIssuesBtn, showIssues);
  bindClick(els.fixFirstIssueBtn, focusFirstIssue);
  bindClick(els.reRecognizeBtn, reRecognizeSelected);
  if (els.endpointInput) els.endpointInput.addEventListener("change", () => {
    state.endpoint = els.endpointInput.value.trim();
  });
}

function bindClick(element, handler) {
  if (element) element.addEventListener("click", handler);
}

async function loadConfig() {
  try {
    const response = await fetch("/api/config");
    const config = await response.json();
    state.endpoint = config.endpoint || "";
    state.emailImport.configured = Boolean(config.hasEmailImport);
    state.emailImport.mailbox = config.emailMailbox || "";
    if (els.endpointInput) els.endpointInput.value = state.endpoint;
    els.connectionState.textContent = config.hasTextInCredentials ? "TextIn 已就绪" : "缺少 TextIn 密钥";
  } catch {
    els.connectionState.textContent = "本地服务不可用";
  }
}

function setCurrentMonth() {
  if (els.reportMonth) els.reportMonth.value = "";
  if (els.archiveMonth && els.reportMonth) els.archiveMonth.value = els.reportMonth.value;
}

function setView(view) {
  document.querySelectorAll(".nav-item").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === view);
  });
  document.querySelectorAll(".view").forEach((section) => {
    section.classList.toggle("active", section.id === `${view}View`);
  });
  els.viewTitle.textContent = {
    inbox: "扫描/导入",
    archive: "所有文档",
  }[view];
}

async function handleFiles(fileList) {
  const files = [...fileList].filter((file) => file.type.startsWith("image/") || file.type === "application/pdf");
  for (const file of files) {
    const id = `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const receipt = createDraftReceipt(file, id, "本地上传");
    state.receipts.unshift(receipt);
    state.selectedId = id;
    render();
    recognizeFile(file, id);
  }
  els.fileInput.value = "";
}

async function handleFolderFiles(fileList) {
  const files = [...fileList].filter((file) => file.type.startsWith("image/") || file.type === "application/pdf");
  if (!files.length) {
    renderImportStatus("warn", "没有找到可识别文件", "请选择包含图片或 PDF 的文件夹。");
    els.folderInput.value = "";
    return;
  }

  const folderName = files[0].webkitRelativePath ? files[0].webkitRelativePath.split("/")[0] : "所选文件夹";
  const candidates = files.filter(isLikelyReceiptFile);
  const skippedBeforeOcr = files.length - candidates.length;

  if (!candidates.length) {
    renderImportStatus(
      "warn",
      `没有找到明显的票据文件`,
      `已查看 ${files.length} 个图片/PDF，文件名或路径里没有发票、收据、报销、订单、酒店、交通、采购等线索。`,
    );
    els.folderInput.value = "";
    return;
  }

  renderImportStatus(
    "loading",
    `正在筛选并识别 ${folderName}`,
    `发现 ${files.length} 个图片/PDF，先筛出 ${candidates.length} 个票据候选，跳过 ${skippedBeforeOcr} 个无关文件。`,
  );

  let keptAfterOcr = 0;
  let skippedAfterOcr = 0;
  for (const file of candidates) {
    const id = `folder_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const receipt = createDraftReceipt(file, id, "本地文件夹");
    receipt.originalPath = file.webkitRelativePath || file.name;
    state.receipts.unshift(receipt);
    state.selectedId = id;
    render();
    const recognized = await recognizeFile(file, id);
    if (recognized && !isLikelyReceiptText(recognized)) {
      state.receipts = state.receipts.filter((item) => item.id !== id);
      skippedAfterOcr += 1;
      state.selectedId = state.receipts[0]?.id || null;
      render();
    } else {
      keptAfterOcr += 1;
    }
  }

  renderImportStatus(
    "success",
    `已完成 ${folderName} 的自动识别`,
    `${keptAfterOcr} 个文件已自动归档；识别前跳过 ${skippedBeforeOcr} 个，识别后排除 ${skippedAfterOcr} 个。`,
  );
  els.folderInput.value = "";
}

function isLikelyReceiptFile(file) {
  const path = normalizeCompare(`${file.webkitRelativePath || ""} ${file.name}`);
  const positive =
    /发票|票据|收据|报销|报账|凭证|付款|支付|订单|账单|水单|receipt|invoice|reimburse|expense|bill|voucher|payment|order/.test(path) ||
    /酒店|住宿|交通|打车|机票|火车|餐饮|采购|办公|物料|培训|差旅|uber|amazon|apple|hotel|taxi|travel|meal/.test(path);
  const negative = /头像|照片|photo|自拍|壁纸|logo|截图备份|screenshotbackup|合同模板|简历|resume/.test(path);
  return positive && !negative;
}

function isLikelyReceiptText(receipt) {
  const text = normalizeCompare(
    `${receipt.rawText || ""} ${receipt.merchant || ""} ${receipt.category || ""} ${receipt.fileName || ""}`,
  );
  const evidence = [
    /发票|收据|票据|报销|报账|凭证|付款|支付|合计|金额|税额|价税|报销单/.test(text),
    /receipt|invoice|reimburse|expense|payment|total|amount|tax|vat/.test(text),
    Boolean(receipt.amount && receipt.date),
  ];
  return evidence.filter(Boolean).length >= 1;
}

function createDraftReceipt(file, id, source) {
  state.files.set(id, file);
  return {
    id,
    fileName: file.name,
    merchant: file.name.replace(/\.[^.]+$/, ""),
    date: "",
    amount: "",
    tax: "",
    currency: "USD",
    category: "其他",
    paymentMethod: "",
    invoiceNo: "",
    project: "",
    purpose: "",
    reimbursable: "可报销",
    source,
    notes: "",
    status: "processing",
    risk: "识别中",
    confidence: 0,
    previewUrl: URL.createObjectURL(file),
    mimeType: file.type,
    rawText: "",
    createdAt: new Date().toISOString(),
  };
}

function addEmailInbox() {
  const samples = [
    {
      merchant: "Uber",
      date: monthDate(4),
      amount: "23.40",
      tax: "0.00",
      currency: "USD",
      category: "交通出行",
      taxBucket: "差旅交通",
      paymentMethod: "Visa",
      invoiceNo: "UB-874221",
      project: "A 客户续约",
      purpose: "客户会议往返交通",
      source: "Gmail",
      notes: "",
      status: "recognized",
      risk: "正常",
      confidence: 88,
      fileName: "gmail-uber-receipt.pdf",
    },
    {
      merchant: "Apple",
      date: monthDate(6),
      amount: "9.99",
      tax: "",
      currency: "USD",
      category: "软件订阅",
      taxBucket: "软件与经营服务",
      paymentMethod: "Apple Pay",
      invoiceNo: "APL-2026-0706",
      project: "日常经营",
      purpose: "",
      source: "本地文件夹",
      notes: "需要确认是否为公司账号订阅",
      status: "recognized",
      risk: "正常",
      confidence: 90,
      fileName: "apple-subscription.eml",
    },
    {
      merchant: "Hilton",
      date: monthDate(9),
      amount: "386.20",
      tax: "31.40",
      currency: "USD",
      category: "差旅住宿",
      taxBucket: "差旅交通",
      paymentMethod: "Visa",
      invoiceNo: "HTL-7781",
      project: "上海出差",
      purpose: "客户现场支持住宿",
      source: "Outlook",
      notes: "",
      status: "recognized",
      risk: "正常",
      confidence: 93,
      fileName: "hotel-confirmation.pdf",
    },
    {
      merchant: "Amazon Business",
      date: monthDate(8),
      amount: "89.99",
      tax: "6.74",
      currency: "USD",
      category: "办公用品",
      taxBucket: "办公采购",
      paymentMethod: "Mastercard",
      invoiceNo: "AMZ-11293",
      project: "",
      purpose: "办公室耗材采购",
      source: "本地文件夹",
      notes: "",
      status: "recognized",
      risk: "疑似重复",
      confidence: 84,
      fileName: "amazon-business-email.eml",
    },
  ].map((sample) => ({
    ...sample,
    id: `email_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    previewUrl: "",
    mimeType: "",
    rawText: "",
    createdAt: new Date().toISOString(),
  }));

  state.receipts = [...samples, ...state.receipts];
  state.selectedId = samples[0].id;
  render();
}

async function importForwardedEmails() {
  setEmailImportBusy(true);
  state.emailImport.message = "正在读取本地票据来源...";
  state.emailImport.setup = [];
  renderImportStatus("loading", "正在读取本地票据来源", "会优先从配置的本地来源导入票据。");

  try {
    const response = await fetch("/api/email/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ limit: 8 }),
    });
    const payload = await response.json();
    if (!response.ok) {
      const error = new Error(payload.error || "自动导入失败");
      error.setup = payload.setup || [];
      throw error;
    }

    const receipts = (payload.receipts || []).map(normalizeImportedReceipt);
    state.receipts = [...receipts, ...state.receipts];
    if (receipts[0]) state.selectedId = receipts[0].id;
    state.latestRaw = payload;
    state.emailImport.message = receipts.length
      ? `已从 ${payload.mailbox || "本地来源"} 导入 ${receipts.length} 张票据`
      : "暂未发现可导入的票据";
    state.emailImport.setup = [];
    renderImportStatus("success", state.emailImport.message, "导入的票据已经自动归档。");
    render();
  } catch (error) {
    await importLocalFolderAsFallback(error);
  } finally {
    setEmailImportBusy(false);
  }
}

async function importLocalFolderAsFallback(emailError) {
  const message = emailError.message || "自动导入失败";
  state.emailImport.message = message;
  state.emailImport.setup = emailError.setup || [];
  renderImportStatus("warn", "自动导入来源未完成配置", "正在改用本地票据文件夹批量识别。");

  try {
    const response = await fetch("/api/folder/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ limit: 12 }),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "本地文件夹导入失败");
    const receipts = (payload.receipts || []).map(normalizeImportedReceipt);
    state.receipts = [...receipts, ...state.receipts];
    if (receipts[0]) state.selectedId = receipts[0].id;
    state.latestRaw = { emailImportError: message, folderImport: payload };
    renderImportStatus(
      "success",
      `已从本地文件夹识别 ${receipts.length} 张票据`,
      `来源：${payload.folder || "本地票据文件夹"}。`,
    );
    render();
  } catch (folderError) {
    state.latestRaw = { emailImportError: message, folderImportError: folderError.message };
    renderImportStatus("bad", "导入失败", `${message}；${folderError.message}`);
    if (els.rawText) els.rawText.textContent = JSON.stringify(state.latestRaw, null, 2);
  }
}

function normalizeImportedReceipt(receipt) {
  const normalized = {
    ...receipt,
    project: receipt.project || inferProject(receipt),
  };
  return {
    ...normalized,
    id: receipt.id || `email_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    source: receipt.source || "本地文件夹",
    purpose: receipt.purpose || "",
    notes: receipt.notes || "",
    previewUrl: "",
    taxBucket: receipt.taxBucket || inferTaxBucket(normalized),
    createdAt: receipt.createdAt || new Date().toISOString(),
  };
}

function setEmailImportBusy(isBusy) {
  [els.emailImportBtn, els.archiveEmailBtn, els.topEmailBtn].filter(Boolean).forEach((button) => {
    button.disabled = isBusy;
  });
  if (els.emailImportBtn) {
    els.emailImportBtn.textContent = isBusy ? "识别中..." : "本地文件夹自动识别";
  }
}

function showIssues() {
  setView("inbox");
  renderRows();
  const firstReceipt = state.receipts[0];
  if (firstReceipt) {
    state.selectedId = firstReceipt.id;
    render();
  }
}

async function recognizeFile(file, id) {
  try {
    const base64 = await fileToBase64(file);
    const response = await fetch("/api/recognize", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        base64,
        endpoint: state.endpoint,
      }),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "识别失败");

    const index = state.receipts.findIndex((item) => item.id === id);
    if (index === -1) return;
    state.receipts[index] = {
      ...state.receipts[index],
      ...payload.receipt,
      id,
      previewUrl: state.receipts[index].previewUrl,
      mimeType: file.type,
      fileName: file.name,
      status: "recognized",
      source: state.receipts[index].source || payload.receipt.source || "手动上传",
      project: state.receipts[index].project || payload.receipt.project || inferProject(payload.receipt),
      taxBucket:
        state.receipts[index].taxBucketOverridden
          ? state.receipts[index].taxBucket
          : payload.receipt.taxBucket || inferTaxBucket(payload.receipt),
      reimbursable: state.receipts[index].reimbursable || payload.receipt.reimbursable || "可报销",
      archivedAt: new Date().toISOString(),
    };
    state.latestRaw = payload.textIn || {};
    render();
    return state.receipts[index];
  } catch (error) {
    const target = state.receipts.find((item) => item.id === id);
    if (target) {
      target.status = "failed";
      target.risk = error.message;
      target.confidence = 0;
    }
    state.latestRaw = { error: error.message };
  }
  render();
  return null;
}

async function reRecognizeSelected() {
  const receipt = selectedReceipt();
  if (!receipt) return;
  const file = state.files.get(receipt.id);
  if (!file) {
    renderImportStatus("warn", "无法重新识别", "当前会话里没有保留这个原件文件，请重新上传原件。");
    return;
  }
  receipt.status = "processing";
  receipt.risk = "重新识别中";
  receipt.confidence = 0;
  render();
  await recognizeFile(file, receipt.id);
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function render() {
  applyAllStatuses();
  renderEmptyState();
  renderRows();
  renderDetail();
  renderMetrics();
  renderTriage();
  renderIssues();
  renderFilters();
  renderArchive();
  renderReports();
  renderFooterSummary();
  if (els.rawText) els.rawText.textContent = JSON.stringify(state.latestRaw, null, 2);
}

function renderRows() {
  const rows = filteredReceipts();
  els.rows.innerHTML = rows
    .map(
      (receipt) => `
        <button class="receipt-card ${receipt.id === state.selectedId ? "selected" : ""}" data-id="${receipt.id}">
          <div class="receipt-card-main">
            <strong>${escapeHtml(receipt.merchant || receipt.fileName)}</strong>
            ${archiveBadge(receipt)}
          </div>
          <div class="receipt-card-meta">
            <span>${escapeHtml(receipt.date || "待补日期")}</span>
            <span>${escapeHtml(formatAmount(receipt))}</span>
          </div>
          <div class="receipt-card-sub">
            ${escapeHtml(receipt.purpose || receipt.project || receiptIssues(receipt)[0]?.detail || displayCategory(receipt.category || "其他"))}
          </div>
        </button>
      `,
    )
    .join("");

  els.rows.querySelectorAll(".receipt-card").forEach((row) => {
    row.addEventListener("click", () => {
      state.selectedId = row.dataset.id;
      render();
    });
  });
}

function renderDetail() {
  const receipt = selectedReceipt();
  const fields = [...els.form.elements];

  if (!receipt) {
    fields.forEach((field) => {
      field.value = "";
      field.disabled = true;
    });
    els.preview.innerHTML = "<span>未选择票据</span>";
    els.confidence.textContent = "--";
    els.detailMeta.innerHTML = "";
    if (els.reRecognizeBtn) els.reRecognizeBtn.disabled = true;
    return;
  }

  fields.forEach((field) => {
    field.disabled = false;
    field.value = receipt[field.name] || "";
  });
  els.confidence.textContent = `置信度 ${receipt.confidence || 0}%`;
  if (els.reRecognizeBtn) {
    els.reRecognizeBtn.disabled = receipt.status === "processing" || !state.files.has(receipt.id);
  }
  const issues = receiptIssues(receipt);
  els.detailMeta.innerHTML = `
    <div>
      <span>建议文件名</span>
      <strong>${escapeHtml(recommendedFileName(receipt))}</strong>
    </div>
    <div>
      <span>归档状态</span>
      <strong>${receipt.status === "processing" ? "识别中" : receipt.status === "failed" ? "识别失败" : "已自动归档"}</strong>
    </div>
    <div>
      <span>归档位置</span>
      <strong>${escapeHtml(archivePath(receipt))}</strong>
    </div>
    <div>
      <span>原件</span>
      <strong>${escapeHtml(originalState(receipt))}</strong>
    </div>
  `;

  if (receipt.mimeType === "application/pdf") {
    els.preview.innerHTML = `<iframe src="${receipt.previewUrl}" title="票据预览"></iframe>`;
  } else if (receipt.previewUrl) {
    els.preview.innerHTML = `<img src="${receipt.previewUrl}" alt="票据预览" />`;
  } else {
    els.preview.innerHTML = `<span>${escapeHtml(receipt.fileName || "票据")}</span>`;
  }
}

function renderMetrics() {
  if (!els.metricTotal || !els.metricReady || !els.metricReview) return;
  els.metricStack?.classList.toggle("hidden", state.receipts.length === 0);
  const ready = state.receipts.filter((item) => item.status === "recognized").length;
  const review = state.receipts.filter((item) => item.status === "processing" || item.status === "failed").length;
  els.metricTotal.textContent = moneySummary(state.receipts);
  els.metricReady.textContent = String(ready);
  els.metricReview.textContent = String(review);
}

function renderTriage() {
  if (!els.triageTotal || !els.triageIssues || !els.triageReady || !els.triagePackage) return;
  const issues = allIssues();
  const ready = state.receipts.filter((item) => item.status === "recognized" && receiptIssues(item).length === 0).length;
  els.triageTotal.textContent = `${state.receipts.length} 张`;
  els.triageIssues.textContent = `${issues.length} 项`;
  els.triageReady.textContent = `${ready} 张`;
  els.triagePackage.textContent = receiptsForReport().length ? `${els.reportMonth.value} 月度包` : "未生成";
}

function renderEmptyState() {
  const hasReceipts = state.receipts.length > 0;
  els.receiptWorkspace?.classList.toggle("is-empty", !hasReceipts);
  els.startPanel?.classList.toggle("has-receipts", hasReceipts);
}

function renderImportStatus(tone, title, detail) {
  if (!els.importStatus) return;
  els.importStatus.className = `import-status ${tone || ""}`;
  els.importStatus.innerHTML = `
    <strong>${escapeHtml(title || "")}</strong>
    <span>${escapeHtml(detail || "")}</span>
  `;
}

function renderIssues() {
  if (!els.issueCount || !els.issueList) return;
  const issues = allIssues();
  els.issueCount.textContent = issues.length
    ? `${issues.length} 项需要确认，处理后再交给财务/会计`
    : "没有发现明显问题，可以导出清单";
  els.fixFirstIssueBtn.disabled = issues.length === 0;
  const emailNotice = state.emailImport.message
    ? `
      <div class="email-import-notice">
        <strong>${escapeHtml(state.emailImport.message)}</strong>
        ${
          state.emailImport.setup.length
            ? `<span>${state.emailImport.setup.map(escapeHtml).join(" · ")}</span>`
            : ""
        }
      </div>
    `
    : "";
  els.issueList.innerHTML =
    emailNotice +
    (issues
      .slice(0, 6)
      .map(
        (issue) => `
          <button class="issue-row ${issue.tone}" data-id="${issue.receipt.id}">
            <span>${escapeHtml(issue.label)}</span>
            <strong>${escapeHtml(issue.receipt.merchant || issue.receipt.fileName)}</strong>
            <em>${escapeHtml(issue.detail)}</em>
          </button>
        `,
      )
      .join("") || `<div class="empty-state">本月票据已补齐关键字段、项目用途和重复检查。</div>`);

  els.issueList.querySelectorAll(".issue-row").forEach((row) => {
    row.addEventListener("click", () => {
      state.selectedId = row.dataset.id;
      setView("inbox");
      render();
    });
  });
}

function renderFilters() {
  const current = els.categoryFilter.value;
  const categories = ["All", ...new Set(state.receipts.map((item) => item.taxBucket || inferTaxBucket(item)))];
  els.categoryFilter.innerHTML = categories
    .map(
      (category) =>
        `<option value="${escapeHtml(category)}">${escapeHtml(category === "All" ? "全部税务类型" : category)}</option>`,
    )
    .join("");
  els.categoryFilter.value = categories.includes(current) ? current : "All";
}

function renderReports() {
  if (!els.summaryGrid || !els.exportList) return;
  renderDocumentFilters();
  const docs = filteredDocuments();
  const selectedDocs = docs.filter((receipt) => state.selectedDocumentIds.has(receipt.id));
  const activeDocs = selectedDocs.length ? selectedDocs : docs;
  const projects = new Set(activeDocs.map((item) => item.project).filter(Boolean));
  const taxTypes = new Set(activeDocs.map((item) => item.taxBucket || inferTaxBucket(item)).filter(Boolean));

  els.summaryGrid.innerHTML = [
    [selectedDocs.length ? "已选择资料" : "当前资料", `${activeDocs.length} 份`],
    ["金额合计", moneySummary(activeDocs)],
    ["项目/客户", `${projects.size || 0} 个`],
    ["税务类型", `${taxTypes.size || 0} 类`],
  ]
    .map(
      ([label, value]) => `
        <div class="summary-item">
          <span>${label}</span>
          <strong>${value}</strong>
        </div>
      `,
    )
    .join("");

  els.exportList.innerHTML =
    docs
      .map(
        (receipt) => `
          <div class="document-row" data-id="${escapeHtml(receipt.id)}">
            <label class="doc-check nowrap">
              <input type="checkbox" ${state.selectedDocumentIds.has(receipt.id) ? "checked" : ""} data-id="${escapeHtml(receipt.id)}" />
            </label>
            <div>
              <strong>${escapeHtml(receipt.merchant || receipt.fileName)}</strong>
              <span>${escapeHtml(receipt.project || "未归属项目")} · ${escapeHtml(receipt.taxBucket || inferTaxBucket(receipt))} · ${escapeHtml(documentType(receipt))} · ${escapeHtml(receipt.reimbursable || "待确认")}</span>
            </div>
            <em>${escapeHtml(receipt.date || "待补日期")}</em>
            <em>${escapeHtml(formatAmount(receipt))}</em>
            <button class="secondary doc-original-btn" data-id="${escapeHtml(receipt.id)}">查看原件</button>
          </div>
        `,
      )
      .join("") || `<div class="empty-state">暂无文档。先到扫描/导入页上传或选择文件夹。</div>`;

  els.exportList.querySelectorAll("input[type='checkbox']").forEach((checkbox) => {
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) state.selectedDocumentIds.add(checkbox.dataset.id);
      else state.selectedDocumentIds.delete(checkbox.dataset.id);
      renderReports();
    });
  });

  els.exportList.querySelectorAll(".doc-original-btn").forEach((button) => {
    button.addEventListener("click", () => showDocumentOriginal(button.dataset.id));
  });
  renderFooterSummary();
}

function renderFooterSummary() {
  if (!els.footerCount || !els.footerAmount || !els.docsSelectedSummary) return;
  const docs = receiptsForReport();
  const categories = new Set(docs.map((receipt) => receipt.taxBucket || inferTaxBucket(receipt)).filter(Boolean));
  els.footerCount.textContent = String(docs.length);
  els.footerAmount.textContent = moneySummary(docs);
  els.docsSelectedSummary.textContent = docs.length
    ? `可打包 ${docs.length} 张，按演示汇率约算，覆盖 ${categories.size} 个税务分类。`
    : "当前没有可打包文档。";
}

function renderArchive() {
  if (!els.archiveFolders || !els.archiveRules) return;
  const receipts = receiptsForArchive();
  const byTax = groupByTaxBucket(receipts);
  const folders = Object.entries(byTax);

  els.archiveFolders.innerHTML =
    folders
      .map(([bucket, items]) => {
        const total = items.reduce((sum, item) => sum + amountNumber(item.amount), 0);
        return `
          <button class="archive-folder" data-id="${escapeHtml(items[0].id)}">
            <span>${escapeHtml(els.archiveMonth.value || "全部月份")}</span>
            <strong>${escapeHtml(bucket)}</strong>
            <em>${items.length} 张 · ${escapeHtml(money(total, dominantCurrency()))}</em>
          </button>
        `;
      })
    .join("") || `<div class="empty-state">还没有可归档的票据。先上传原件，或选择本地文件夹自动识别。</div>`;

  els.archiveFolders.querySelectorAll(".archive-folder").forEach((folder) => {
    folder.addEventListener("click", () => {
      state.selectedId = folder.dataset.id;
      setView("inbox");
      render();
    });
  });

  els.archiveRules.innerHTML =
    receipts
      .map((receipt) => {
        const issues = receiptIssues(receipt);
        return `
          <button class="archive-rule ${issues.length ? "todo" : "done"}" data-id="${escapeHtml(receipt.id)}">
            <strong>${escapeHtml(receipt.merchant || receipt.fileName)}</strong>
            <span>${escapeHtml(archivePath(receipt))}</span>
            <em>${escapeHtml(archiveReason(receipt))}</em>
          </button>
        `;
      })
      .join("") || `<div class="empty-state">暂无归档依据。</div>`;

  els.archiveRules.querySelectorAll(".archive-rule").forEach((row) => {
    row.addEventListener("click", () => {
      state.selectedId = row.dataset.id;
      setView("inbox");
      render();
    });
  });
}

function renderDocumentFilters() {
  const docs = state.receipts.filter((receipt) => receipt.status === "recognized");
  if (els.docsTaxFilter) {
    const current = els.docsTaxFilter.value;
    const taxTypes = ["All", ...new Set(docs.map((receipt) => receipt.taxBucket || inferTaxBucket(receipt)))];
    els.docsTaxFilter.innerHTML = taxTypes
      .map((type) => `<option value="${escapeHtml(type)}">${escapeHtml(type === "All" ? "全部税务类型" : type)}</option>`)
      .join("");
    els.docsTaxFilter.value = taxTypes.includes(current) ? current : "All";
  }
  if (els.docsTypeFilter) {
    const current = els.docsTypeFilter.value;
    const types = ["All", ...new Set(docs.map(documentType))];
    els.docsTypeFilter.innerHTML = types
      .map((type) => `<option value="${escapeHtml(type)}">${escapeHtml(type === "All" ? "全部文档类型" : type)}</option>`)
      .join("");
    els.docsTypeFilter.value = types.includes(current) ? current : "All";
  }
  if (els.docsProjectFilter) {
    const current = els.docsProjectFilter.value;
    const projects = ["All", ...new Set(docs.map((receipt) => receipt.project || "未归属项目"))];
    els.docsProjectFilter.innerHTML = projects
      .map((project) => `<option value="${escapeHtml(project)}">${escapeHtml(project === "All" ? "全部项目/客户" : project)}</option>`)
      .join("");
    els.docsProjectFilter.value = projects.includes(current) ? current : "All";
  }
}

function filteredDocuments() {
  return state.receipts.filter((receipt) => {
    if (receipt.status !== "recognized") return false;
    const month = els.reportMonth?.value || "";
    const taxType = els.docsTaxFilter?.value || "All";
    const type = els.docsTypeFilter?.value || "All";
    const project = els.docsProjectFilter?.value || "All";
    const monthMatch = !month || String(receipt.date || "").startsWith(month);
    const taxMatch = taxType === "All" || (receipt.taxBucket || inferTaxBucket(receipt)) === taxType;
    const typeMatch = type === "All" || documentType(receipt) === type;
    const projectMatch = project === "All" || (receipt.project || "未归属项目") === project;
    return monthMatch && taxMatch && typeMatch && projectMatch;
  });
}

function documentType(receipt) {
  const text = `${receipt.fileName || ""} ${receipt.merchant || ""} ${receipt.rawText || ""} ${receipt.category || ""}`;
  if (/报销|报账|reimburse|expense/i.test(text)) return "报销单";
  if (/发票|invoice/i.test(text)) return "发票";
  if (/收据|receipt/i.test(text)) return "收据";
  if (/订单|order/i.test(text)) return "订单";
  if (/合同|contract/i.test(text)) return "合同/附件";
  if (/pdf/i.test(receipt.mimeType || receipt.fileName || "")) return "PDF";
  return "其他";
}

function showDocumentOriginal(id) {
  const receipt = state.receipts.find((item) => item.id === id);
  if (!receipt || !els.docsPreviewPane) return;
  state.selectedId = id;
  if (els.docsPreviewMeta) {
    els.docsPreviewMeta.textContent = `${receipt.merchant || receipt.fileName} · ${formatAmount(receipt)}`;
  }
  if (receipt.mimeType === "application/pdf" && receipt.previewUrl) {
    els.docsPreviewPane.innerHTML = `<iframe src="${receipt.previewUrl}" title="原件预览"></iframe>`;
  } else if (receipt.previewUrl) {
    els.docsPreviewPane.innerHTML = `<img src="${receipt.previewUrl}" alt="原件预览" />`;
  } else {
    els.docsPreviewPane.innerHTML = `<span>${escapeHtml(receipt.originalPath || receipt.fileName || "原件已记录")}</span>`;
  }
  renderRows();
}

function updateSelectedFromForm(event) {
  const receipt = selectedReceipt();
  if (!receipt) return;
  receipt[event.target.name] = event.target.value;
  if (event.target.name === "taxBucket") {
    receipt.taxBucketOverridden = true;
  }
  if (["merchant", "category", "purpose"].includes(event.target.name) && !receipt.taxBucketOverridden) {
    receipt.taxBucket = inferTaxBucket(receipt);
  }
  applyReceiptStatus(receipt);
  renderRows();
  renderMetrics();
  renderTriage();
  renderIssues();
  renderReports();
  renderDetail();
}

function filteredReceipts() {
  return state.receipts.filter((receipt) => {
    const categoryMatch = els.categoryFilter.value === "All" || (receipt.taxBucket || inferTaxBucket(receipt)) === els.categoryFilter.value;
    return categoryMatch;
  });
}

function applyAllStatuses() {
  state.receipts.forEach(applyReceiptStatus);
}

function applyReceiptStatus(receipt) {
  if (receipt.status === "processing" || receipt.status === "failed") return;
  receipt.taxBucket = receipt.taxBucket || inferTaxBucket(receipt);
  receipt.status = "recognized";
  receipt.risk = receiptIssues(receipt).length ? receiptIssues(receipt)[0]?.label : "正常";
}

function allIssues() {
  return state.receipts.flatMap((receipt) => receiptIssues(receipt).map((issue) => ({ ...issue, receipt })));
}

function receiptIssues(receipt) {
  const issues = [];

  if (receipt.status === "failed") {
    issues.push({
      type: "failed",
      label: "识别失败",
      detail: receipt.risk || "需要重新上传或手工录入",
      tone: "bad",
    });
    return issues;
  }

  if (receipt.status === "processing") {
    issues.push({
      type: "processing",
      label: "识别中",
      detail: "等待 TextIn 返回结果",
      tone: "warn",
    });
    return issues;
  }

  const missingCore = [
    ["merchant", "商户"],
    ["date", "日期"],
    ["amount", "金额"],
  ].filter(([key]) => !String(receipt[key] || "").trim());

  if (missingCore.length) {
    issues.push({
      type: "missing_core",
      label: "缺关键字段",
      detail: `缺少${missingCore.map(([, label]) => label).join("、")}`,
      tone: "bad",
    });
  }

  if (!String(receipt.project || "").trim()) {
    issues.push({
      type: "missing_project",
      label: "缺项目/客户",
      detail: "月底交付时容易被追问这笔费用归属",
      tone: "warn",
    });
  }

  if (!String(receipt.purpose || "").trim()) {
    issues.push({
      type: "missing_purpose",
      label: "缺用途说明",
      detail: "建议补一句业务用途，避免报销/入账被退回",
      tone: "warn",
    });
  }

  if (Number(receipt.confidence || 0) > 0 && Number(receipt.confidence || 0) < 86) {
    issues.push({
      type: "low_confidence",
      label: "识别置信度偏低",
      detail: `当前置信度 ${receipt.confidence}%`,
      tone: "warn",
    });
  }

  if (hasDuplicate(receipt)) {
    issues.push({
      type: "duplicate",
      label: "疑似重复票据",
      detail: "票据号或商户+日期+金额与其他原件相同",
      tone: "warn",
    });
  }

  return issues;
}

function hasDuplicate(receipt) {
  return state.receipts.some((other) => {
    if (other.id === receipt.id) return false;
    const sameInvoice =
      receipt.invoiceNo &&
      other.invoiceNo &&
      normalizeCompare(receipt.invoiceNo) === normalizeCompare(other.invoiceNo);
    const sameTriplet =
      receipt.merchant &&
      receipt.date &&
      receipt.amount &&
      normalizeCompare(receipt.merchant) === normalizeCompare(other.merchant) &&
      String(receipt.date) === String(other.date) &&
      amountNumber(receipt.amount) === amountNumber(other.amount);
    return sameInvoice || sameTriplet;
  });
}

function focusFirstIssue() {
  const first = allIssues()[0];
  if (!first) return;
  state.selectedId = first.receipt.id;
  setView("inbox");
  render();
}

function receiptsForReport() {
  const docs = filteredDocuments();
  const selectedDocs = docs.filter((receipt) => state.selectedDocumentIds.has(receipt.id));
  return selectedDocs.length ? selectedDocs : docs;
}

function receiptsForArchive() {
  const month = els.archiveMonth.value;
  const receipts = state.receipts.filter((receipt) => receipt.status === "recognized");
  if (!month) return receipts;
  return receipts.filter((receipt) => String(receipt.date || "").startsWith(month));
}

function selectedReceipt() {
  return state.receipts.find((item) => item.id === state.selectedId);
}

function groupByCategory(receipts) {
  return receipts.reduce((acc, receipt) => {
    const category = receipt.category || "其他";
    acc[category] = (acc[category] || 0) + amountNumber(receipt.amount);
    return acc;
  }, {});
}

function groupByProject(receipts) {
  return receipts.reduce((acc, receipt) => {
    const project = receipt.project || "未归属";
    acc[project] = (acc[project] || 0) + 1;
    return acc;
  }, {});
}

function groupByTaxBucket(receipts) {
  return receipts.reduce((acc, receipt) => {
    const bucket = receipt.taxBucket || inferTaxBucket(receipt);
    if (!acc[bucket]) acc[bucket] = [];
    acc[bucket].push(receipt);
    return acc;
  }, {});
}

function checklistItem(label, done, detail) {
  return `
    <div class="check-item ${done ? "done" : "todo"}">
      <span>${done ? "OK" : "!"}</span>
      <strong>${escapeHtml(label)}</strong>
      <em>${escapeHtml(detail)}</em>
    </div>
  `;
}

function statusBadge(status) {
  const label = displayStatus(status || "needs_review");
  const tone = status === "recognized" ? "good" : status === "failed" ? "bad" : "warn";
  return `<span class="badge ${tone}">${label}</span>`;
}

function archiveBadge(receipt) {
  if (receipt.status === "processing") return `<span class="badge warn">识别中</span>`;
  if (receipt.status === "failed") return `<span class="badge bad">识别失败</span>`;
  return `<span class="badge good">已归档</span>`;
}

function displayStatus(status) {
  return (
    {
      recognized: "已整理",
      needs_review: "待补充",
      processing: "识别中",
      failed: "识别失败",
    }[status] || "待补充"
  );
}

function displayCategory(category) {
  return (
    {
      Transportation: "交通出行",
      Meals: "餐饮",
      Travel: "差旅住宿",
      Office: "办公用品",
      Utilities: "通信水电",
      Healthcare: "医疗健康",
      Other: "其他",
    }[category] ||
    category ||
    "其他"
  );
}

function recommendedFileName(receipt) {
  const date = receipt.date || "待补日期";
  const merchant = slugText(receipt.merchant || receipt.fileName || "票据");
  const amount = receipt.amount ? amountNumber(receipt.amount).toFixed(2) : "待补金额";
  const currency = receipt.currency || "USD";
  const project = receipt.project ? `_${slugText(receipt.project)}` : "";
  return `${date}_${merchant}_${amount}_${currency}${project}.pdf`;
}

function archivePath(receipt) {
  const date = receipt.date || monthDate(1);
  const [year, month] = String(date).split("-");
  const bucket = receipt.taxBucket || inferTaxBucket(receipt);
  const source = receipt.source || "未标明来源";
  return `${year || "待补年份"}/${month || "待补月份"}/${bucket}/${source}/${recommendedFileName(receipt)}`;
}

function archiveReason(receipt) {
  const parts = [
    receipt.date ? "按日期进入月度文件夹" : "日期缺失，先放待确认",
    receipt.category ? `按“${displayCategory(receipt.category)}”映射税务分类` : "分类缺失",
    receipt.invoiceNo ? "票据号用于排重" : "缺票据号时用商户+日期+金额排重",
    originalState(receipt),
  ];
  return parts.join("；");
}

function originalState(receipt) {
  if (receipt.previewUrl || receipt.fileName) return "原件已保留";
  return "缺原件";
}

function inferTaxBucket(receipt) {
  const text = `${receipt.category || ""} ${receipt.merchant || ""} ${receipt.purpose || ""}`.toLowerCase();
  if (/交通|出行|uber|taxi|滴滴|train|flight|air|差旅|住宿|hotel|hilton/.test(text)) {
    return "差旅交通";
  }
  if (/餐饮|coffee|restaurant|meal|cafe|客户|招待/.test(text)) {
    return "餐饮招待";
  }
  if (/办公|office|amazon|采购|耗材|printer|stationery/.test(text)) {
    return "办公采购";
  }
  if (/软件|订阅|apple|saas|cloud|通信|水电|utility/.test(text)) {
    return "软件与经营服务";
  }
  if (/医疗|健康|health|clinic|hospital/.test(text)) {
    return "福利或个人支出待确认";
  }
  return "其他待确认";
}

function inferProject(receipt) {
  const text = `${receipt.project || ""} ${receipt.merchant || ""} ${receipt.purpose || ""} ${receipt.fileName || ""}`.toLowerCase();
  if (/client|客户|续约|拜访|coffee|meal|restaurant|cafe|招待/.test(text)) return "客户拜访";
  if (/hotel|flight|air|uber|taxi|滴滴|train|差旅|住宿|机票|火车/.test(text)) return "差旅项目";
  if (/amazon|office|printer|stationery|采购|办公|耗材/.test(text)) return "办公采购";
  if (/apple|adobe|aws|saas|cloud|software|订阅|软件/.test(text)) return "日常经营";
  return "";
}

function formatAmount(receipt) {
  if (!receipt.amount) return "--";
  return `${receipt.currency || ""} ${receipt.amount}`.trim();
}

function amountNumber(value) {
  let text = String(value || "").replace(/[^\d,.-]/g, "");
  const match = text.match(/-?\d[\d.,]*/);
  if (!match) return 0;
  text = match[0];
  if (/,\d{1,2}$/.test(text) && /\.\d{3}/.test(text)) {
    text = text.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(?:\.\d{3})+$/.test(text)) {
    text = text.replace(/\./g, "");
  } else {
    text = text.replace(/,/g, "");
  }
  return Number(text) || 0;
}

const exchangeRatesToCny = {
  CNY: 1,
  USD: 7.25,
  CAD: 5.3,
  IDR: 0.00044,
  EUR: 7.9,
  GBP: 9.25,
  JPY: 0.049,
};

function normalizeCurrency(value) {
  const currency = String(value || "").trim().toUpperCase();
  if (["CNY", "USD", "CAD", "IDR", "EUR", "GBP", "JPY"].includes(currency)) return currency;
  if (/rp\.?|idr|rupiah|印尼盾|卢比/i.test(value)) return "IDR";
  if (/usd|\$|美元/i.test(value)) return "USD";
  if (/cad|加元/i.test(value)) return "CAD";
  if (/eur|€|欧元/i.test(value)) return "EUR";
  if (/gbp|£|英镑/i.test(value)) return "GBP";
  if (/jpy|円|日元/i.test(value)) return "JPY";
  return "CNY";
}

function money(value, currency = "CNY") {
  const normalized = normalizeCurrency(currency);
  const locale = normalized === "CNY" ? "zh-CN" : normalized === "IDR" ? "id-ID" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: normalized,
    currencyDisplay: "narrowSymbol",
  }).format(value || 0);
}

function moneySummary(receipts) {
  const targetCurrency = normalizeCurrency(els.summaryCurrencySelect?.value || "CNY");
  const targetRate = exchangeRatesToCny[targetCurrency] || 1;
  const totalCny = (receipts || []).reduce((sum, receipt) => {
    const currency = normalizeCurrency(receipt.currency || "CNY");
    const rate = exchangeRatesToCny[currency] || 1;
    return sum + amountNumber(receipt.amount) * rate;
  }, 0);
  return `约 ${money(totalCny / targetRate, targetCurrency)}`;
}

function dominantCurrency() {
  return normalizeCurrency(state.receipts.find((item) => item.currency)?.currency || "CNY");
}

function normalizeCompare(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "");
}

function slugText(value) {
  const text = String(value || "")
    .trim()
    .replace(/\.[^.]+$/, "")
    .replace(/\s+/g, "-")
    .replace(/[^\w\u4e00-\u9fa5-]+/g, "");
  return text.slice(0, 28) || "票据";
}

function downloadCsv() {
  const headers = [
    "商户",
    "日期",
    "金额",
    "税额",
    "币种",
    "分类",
    "税务分类",
    "是否可报销",
    "项目/客户",
    "用途说明",
    "来源",
    "支付方式",
    "票据号",
    "状态",
    "待确认事项",
    "建议文件名",
    "原始文件",
  ];
  const rows = receiptsForReport().map((receipt) => [
    receipt.merchant,
    receipt.date,
    receipt.amount,
    receipt.tax,
    receipt.currency,
    displayCategory(receipt.category),
    receipt.taxBucket || inferTaxBucket(receipt),
    receipt.reimbursable || "待确认",
    receipt.project,
    receipt.purpose,
    receipt.source,
    receipt.paymentMethod,
    receipt.invoiceNo,
    displayStatus(receipt.status),
    receiptIssues(receipt)
      .map((issue) => issue.label)
      .join("；"),
    recommendedFileName(receipt),
    receipt.fileName,
  ]);
  const csv = [headers, ...rows]
    .map((row) => row.map((cell) => `"${String(cell || "").replace(/"/g, '""')}"`).join(","))
    .join("\n");
  download(`票据清单-${els.reportMonth.value || "全部"}.csv`, csv, "text/csv;charset=utf-8");
}

function downloadJson() {
  download(
    `票据资料包-${els.reportMonth.value || "全部"}.json`,
    JSON.stringify({ receipts: receiptsForReport(), generatedAt: new Date().toISOString() }, null, 2),
    "application/json;charset=utf-8",
  );
}

function download(fileName, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

function addSampleInbox() {
  const samples = [
    {
      merchant: "Uber",
      date: monthDate(4),
      amount: "23.40",
      tax: "0.00",
      currency: "USD",
      category: "交通出行",
      taxBucket: "差旅交通",
      paymentMethod: "Visa",
      invoiceNo: "UB-874221",
      project: "A 客户续约",
      purpose: "客户会议往返交通",
      source: "相册截图",
      notes: "和另一份票据可能重复",
      status: "recognized",
      risk: "正常",
      confidence: 91,
      fileName: "uber-receipt.pdf",
    },
    {
      merchant: "Uber",
      date: monthDate(4),
      amount: "23.40",
      tax: "0.00",
      currency: "USD",
      category: "交通出行",
      taxBucket: "差旅交通",
      paymentMethod: "Visa",
      invoiceNo: "UB-874221",
      project: "A 客户续约",
      purpose: "客户会议往返交通",
      source: "本地文件夹",
      notes: "同一行程的另一份收据",
      status: "recognized",
      risk: "正常",
      confidence: 89,
      fileName: "gmail-uber-duplicate.pdf",
    },
    {
      merchant: "Amazon Business",
      date: monthDate(8),
      amount: "89.99",
      tax: "6.74",
      currency: "USD",
      category: "办公用品",
      taxBucket: "办公采购",
      paymentMethod: "Mastercard",
      invoiceNo: "AMZ-11293",
      project: "",
      purpose: "办公室耗材采购",
      source: "本地文件夹",
      notes: "",
      status: "recognized",
      risk: "可能重复",
      confidence: 82,
      fileName: "amazon-office.png",
    },
    {
      merchant: "Blue Bottle Coffee",
      date: monthDate(11),
      amount: "18.60",
      tax: "1.45",
      currency: "USD",
      category: "餐饮",
      taxBucket: "餐饮招待",
      paymentMethod: "Apple Pay",
      invoiceNo: "BB-3910",
      project: "A 客户续约",
      purpose: "",
      source: "本地上传",
      notes: "需要补充是否客户会议产生",
      status: "recognized",
      risk: "正常",
      confidence: 88,
      fileName: "coffee.jpg",
    },
    {
      merchant: "Hilton",
      date: monthDate(9),
      amount: "386.20",
      tax: "31.40",
      currency: "USD",
      category: "差旅住宿",
      taxBucket: "差旅交通",
      paymentMethod: "Visa",
      invoiceNo: "HTL-7781",
      project: "上海出差",
      purpose: "客户现场支持住宿",
      source: "Outlook",
      notes: "",
      status: "recognized",
      risk: "正常",
      confidence: 93,
      fileName: "hotel-confirmation.pdf",
    },
  ].map((sample) => ({
    ...sample,
    id: `sample_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    previewUrl: "",
    mimeType: "",
    rawText: "",
    createdAt: new Date().toISOString(),
  }));

  state.receipts = [...samples, ...state.receipts];
  state.selectedId = samples[0].id;
  render();
}

function monthDate(day) {
  const month = els.reportMonth.value || new Date().toISOString().slice(0, 7);
  return `${month}-${String(day).padStart(2, "0")}`;
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
