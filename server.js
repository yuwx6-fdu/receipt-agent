const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const net = require("node:net");
const tls = require("node:tls");

const root = __dirname;
const publicDir = path.join(root, "public");
const env = loadEnv(path.join(root, ".env.local"));
const port = Number(env.PORT || process.env.PORT || 4177);
const host = process.env.HOST || env.HOST || (process.env.PORT ? "0.0.0.0" : "127.0.0.1");

const config = {
  appId: process.env.TEXTIN_APP_ID || env.TEXTIN_APP_ID || "",
  secretCode: process.env.TEXTIN_SECRET_CODE || env.TEXTIN_SECRET_CODE || "",
  endpoint:
    process.env.TEXTIN_ENDPOINT ||
    env.TEXTIN_ENDPOINT ||
    "https://api.textin.com/ai/service/v2/recognize",
  imap: {
    host: process.env.IMAP_HOST || env.IMAP_HOST || "",
    port: Number(process.env.IMAP_PORT || env.IMAP_PORT || 993),
    secure: String(process.env.IMAP_SECURE || env.IMAP_SECURE || "true") !== "false",
    user: process.env.IMAP_USER || env.IMAP_USER || "",
    password: process.env.IMAP_PASSWORD || env.IMAP_PASSWORD || "",
    mailbox: process.env.IMAP_MAILBOX || env.IMAP_MAILBOX || "INBOX",
    search: process.env.IMAP_SEARCH || env.IMAP_SEARCH || "ALL",
    limit: Number(process.env.IMAP_LIMIT || env.IMAP_LIMIT || 8),
  },
  localFolder:
    process.env.LOCAL_RECEIPT_DIR ||
    env.LOCAL_RECEIPT_DIR ||
    path.resolve(root, "../AI调研/发票文件夹/样本原图"),
};

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
};

const server = http.createServer(async (req, res) => {
  try {
    setCorsHeaders(res);
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      return res.end();
    }

    const requestUrl = new URL(req.url, `http://${req.headers.host}`);

    if (req.method === "GET" && requestUrl.pathname === "/api/config") {
      return sendJson(res, {
        hasTextInCredentials: Boolean(config.appId && config.secretCode),
        hasEmailImport: Boolean(config.imap.host && config.imap.user && config.imap.password),
        emailMailbox: config.imap.user ? maskEmail(config.imap.user) : "",
        hasLocalFolder: fs.existsSync(config.localFolder),
        localFolder: config.localFolder,
        endpoint: config.endpoint,
      });
    }

    if (req.method === "POST" && requestUrl.pathname === "/api/recognize") {
      return handleRecognize(req, res);
    }

    if (req.method === "POST" && requestUrl.pathname === "/api/email/import") {
      return handleEmailImport(req, res);
    }

    if (req.method === "POST" && requestUrl.pathname === "/api/folder/import") {
      return handleFolderImport(req, res);
    }

    if (req.method === "GET") {
      return serveStatic(requestUrl.pathname, res);
    }

    sendJson(res, { error: "Method not allowed" }, 405);
  } catch (error) {
    sendJson(res, { error: error.message || "Unexpected server error" }, 500);
  }
});

server.listen(port, host, () => {
  console.log(`Smart Receipts Demo running at http://${host}:${port}`);
});

function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "content-type,x-ti-app-id,x-ti-secret-code");
}

function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const content = fs.readFileSync(filePath, "utf8");
  return Object.fromEntries(
    content
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"))
      .map((line) => {
        const index = line.indexOf("=");
        if (index === -1) return [line, ""];
        return [line.slice(0, index), line.slice(index + 1)];
      }),
  );
}

async function handleEmailImport(req, res) {
  const body = await readJsonBody(req, 1024 * 1024);
  const limit = Math.min(Number(body.limit || config.imap.limit || 8), 20);

  if (!config.imap.host || !config.imap.user || !config.imap.password) {
    return sendJson(
      res,
      {
        error: "Forwarding mailbox is not configured.",
        setup: [
          "Create a dedicated receipt inbox.",
          "Forward receipt emails to that inbox.",
          "Add IMAP_HOST, IMAP_PORT, IMAP_USER and IMAP_PASSWORD to .env.local.",
        ],
      },
      400,
    );
  }

  const rawMessages = await fetchImapMessages({ ...config.imap, limit });
  const receipts = [];
  const mailSummaries = [];

  for (const rawMessage of rawMessages) {
    const email = parseEmail(rawMessage);
    mailSummaries.push({
      subject: email.subject,
      from: email.from,
      date: email.date,
      attachments: email.attachments.length,
    });

    const textContext = [email.subject, email.from, email.date, email.text].filter(Boolean).join("\n");
    const receiptAttachments = email.attachments.filter((attachment) => isReceiptAttachment(attachment));

    if (!receiptAttachments.length) {
      receipts.push(receiptFromEmailText(email, textContext));
      continue;
    }

    for (const attachment of receiptAttachments) {
      const fileName = attachment.fileName || `${safeSubject(email.subject)}.eml`;
      let receipt;
      if (config.appId && config.secretCode && attachment.content.length) {
        try {
          const textInResponse = await callTextIn(attachment.content, attachment.mimeType, config.endpoint);
          receipt = normalizeReceipt(textInResponse, fileName);
          receipt.rawText = [receipt.rawText, textContext].filter(Boolean).join("\n\n").slice(0, 8000);
        } catch (error) {
          receipt = receiptFromEmailText(email, textContext, fileName);
          receipt.risk = `附件识别失败：${error.message}`;
        }
      } else {
        receipt = receiptFromEmailText(email, textContext, fileName);
      }

      receipt.source = "邮箱转发";
      receipt.mimeType = attachment.mimeType;
      receipt.emailSubject = email.subject;
      receipt.emailFrom = email.from;
      receipts.push(receipt);
    }
  }

  sendJson(res, {
    receipts,
    imported: receipts.length,
    messages: mailSummaries,
    mailbox: maskEmail(config.imap.user),
  });
}

async function handleFolderImport(req, res) {
  const body = await readJsonBody(req, 1024 * 1024);
  const folder = String(body.folder || config.localFolder);
  const limit = Math.min(Number(body.limit || 12), 40);

  if (!fs.existsSync(folder)) {
    return sendJson(
      res,
      {
        error: "本地票据文件夹不存在",
        folder,
      },
      400,
    );
  }

  if (!config.appId || !config.secretCode) {
    return sendJson(
      res,
      {
        error: "缺少 TextIn 密钥，无法真实识别本地文件夹票据",
      },
      400,
    );
  }

  const files = fs
    .readdirSync(folder)
    .filter((fileName) => isReceiptFileName(fileName))
    .slice(0, limit);
  const receipts = [];
  const failures = [];

  for (const fileName of files) {
    const filePath = path.join(folder, fileName);
    try {
      const content = fs.readFileSync(filePath);
      const textInResponse = await callTextIn(content, guessMimeType(fileName), config.endpoint);
      const receipt = normalizeReceipt(textInResponse, fileName);
      receipt.source = "本地文件夹";
      receipt.originalPath = filePath;
      receipt.savedAt = new Date().toISOString();
      receipt.status = receipt.status === "failed" ? "needs_review" : receipt.status;
      receipts.push(receipt);
    } catch (error) {
      failures.push({
        fileName,
        error: error.message,
      });
    }
  }

  sendJson(res, {
    receipts,
    failures,
    imported: receipts.length,
    folder,
  });
}

async function handleRecognize(req, res) {
  const body = await readJsonBody(req, 24 * 1024 * 1024);
  const base64 = body.base64 || "";
  const fileName = String(body.fileName || "receipt");
  const mimeType = String(body.mimeType || "application/octet-stream");
  const endpoint = String(body.endpoint || config.endpoint);

  if (!config.appId || !config.secretCode) {
    return sendJson(
      res,
      {
        error: "TextIn credentials are missing. Add them to .env.local.",
      },
      400,
    );
  }

  if (!base64) {
    return sendJson(res, { error: "No file payload received." }, 400);
  }

  const fileBuffer = Buffer.from(base64, "base64");
  const textInResponse = await callTextIn(fileBuffer, mimeType, endpoint);
  const normalized = normalizeReceipt(textInResponse, fileName);

  sendJson(res, {
    receipt: normalized,
    textIn: textInResponse,
  });
}

async function callTextIn(fileBuffer, mimeType, endpoint) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "x-ti-app-id": config.appId,
      "x-ti-secret-code": config.secretCode,
      "content-type": mimeType || "application/octet-stream",
    },
    body: fileBuffer,
  });

  const text = await response.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    payload = { raw: text };
  }

  if (!response.ok) {
    const detail = typeof payload === "object" ? JSON.stringify(payload) : text;
    throw new Error(`TextIn request failed: ${response.status} ${detail}`);
  }

  if (payload && typeof payload === "object" && payload.code && Number(payload.code) !== 200) {
    throw new Error(payload.message || payload.msg || `TextIn returned code ${payload.code}`);
  }

  return payload;
}

function readJsonBody(req, limitBytes) {
  return new Promise((resolve, reject) => {
    let received = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      received += chunk.length;
      if (received > limitBytes) {
        reject(new Error("Uploaded file is too large for this demo."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch {
        reject(new Error("Invalid JSON request body."));
      }
    });
    req.on("error", reject);
  });
}

function serveStatic(urlPath, res) {
  const safePath = urlPath === "/" ? "/index.html" : decodeURIComponent(urlPath);
  const normalized = path.normalize(safePath).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(publicDir, normalized);

  if (!filePath.startsWith(publicDir)) {
    return sendJson(res, { error: "Not found" }, 404);
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      sendJson(res, { error: "Not found" }, 404);
      return;
    }
    res.writeHead(200, {
      "content-type": mimeTypes[path.extname(filePath)] || "application/octet-stream",
      "cache-control": "no-store",
    });
    res.end(content);
  });
}

function sendJson(res, payload, status = 200) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function fetchImapMessages(options) {
  return new Promise((resolve, reject) => {
    const socket = options.secure
      ? tls.connect({ host: options.host, port: options.port, servername: options.host })
      : net.connect({ host: options.host, port: options.port });
    const client = createImapClient(socket);
    const messages = [];

    socket.setTimeout(25000);
    socket.once("error", reject);
    socket.once("timeout", () => {
      socket.destroy();
      reject(new Error("IMAP connection timed out."));
    });

    (async () => {
      await client.waitGreeting();
      await client.command(`LOGIN ${imapQuote(options.user)} ${imapQuote(options.password)}`);
      await client.command(`SELECT ${imapQuote(options.mailbox || "INBOX")}`);
      const searchResult = await client.command(`UID SEARCH ${options.search || "ALL"}`);
      const uids = parseSearchUids(searchResult).slice(-Number(options.limit || 8)).reverse();

      for (const uid of uids) {
        const response = await client.command(`UID FETCH ${uid} BODY.PEEK[]`);
        const message = extractImapLiteral(response);
        if (message) messages.push(message);
      }

      await client.command("LOGOUT").catch(() => {});
      socket.end();
      resolve(messages);
    })().catch((error) => {
      socket.destroy();
      reject(error);
    });
  });
}

function createImapClient(socket) {
  let tagIndex = 1;
  let buffer = "";
  const pending = [];

  socket.setEncoding("binary");
  socket.on("data", (chunk) => {
    buffer += chunk;
    flushPending();
  });

  function flushPending() {
    for (let index = pending.length - 1; index >= 0; index -= 1) {
      const item = pending[index];
      if (item.type === "greeting") {
        const lineEnd = buffer.indexOf("\r\n");
        if (lineEnd !== -1) {
          const line = buffer.slice(0, lineEnd);
          buffer = buffer.slice(lineEnd + 2);
          pending.splice(index, 1);
          item.resolve(line);
        }
        continue;
      }

      const marker = `\r\n${item.tag} `;
      let markerIndex = buffer.indexOf(marker);
      if (buffer.startsWith(`${item.tag} `)) markerIndex = -2;
      if (markerIndex !== -1) {
        const start = markerIndex === -2 ? 0 : markerIndex + 2;
        const lineEnd = buffer.indexOf("\r\n", start);
        if (lineEnd === -1) continue;
        const response = buffer.slice(0, lineEnd + 2);
        buffer = buffer.slice(lineEnd + 2);
        pending.splice(index, 1);
        if (response.includes(`${item.tag} OK`)) {
          item.resolve(response);
        } else {
          item.reject(new Error(cleanImapError(response, item.tag)));
        }
      }
    }
  }

  return {
    waitGreeting() {
      return new Promise((resolve, reject) => {
        pending.push({ type: "greeting", resolve, reject });
        flushPending();
      });
    },
    command(commandText) {
      const tag = `A${String(tagIndex).padStart(4, "0")}`;
      tagIndex += 1;
      return new Promise((resolve, reject) => {
        pending.push({ type: "command", tag, resolve, reject });
        socket.write(`${tag} ${commandText}\r\n`, "binary");
        flushPending();
      });
    },
  };
}

function imapQuote(value) {
  return `"${String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function parseSearchUids(response) {
  const line = response
    .split(/\r?\n/)
    .find((item) => /^\* SEARCH/i.test(item));
  if (!line) return [];
  return line
    .replace(/^\* SEARCH/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function extractImapLiteral(response) {
  const match = response.match(/\{(\d+)\}\r\n/);
  if (!match) return "";
  const start = match.index + match[0].length;
  return response.slice(start, start + Number(match[1]));
}

function cleanImapError(response, tag) {
  return response
    .split(/\r?\n/)
    .find((line) => line.startsWith(tag)) ||
    "IMAP command failed.";
}

function parseEmail(rawMessage) {
  const parsed = parseMimeEntity(rawMessage);
  const headers = parsed.headers;
  const parts = flattenMimeParts(parsed);
  const textParts = parts.filter((part) => part.mimeType === "text/plain").map((part) => decodePart(part).toString("utf8"));
  const htmlParts = parts.filter((part) => part.mimeType === "text/html").map((part) => htmlToText(decodePart(part).toString("utf8")));
  const attachments = parts
    .filter((part) => part.fileName || /attachment/i.test(part.disposition || ""))
    .map((part) => ({
      fileName: part.fileName || "receipt-attachment",
      mimeType: part.mimeType || guessMimeType(part.fileName),
      content: decodePart(part),
    }));

  return {
    subject: decodeMimeWords(headers.subject || "转发票据"),
    from: decodeMimeWords(headers.from || ""),
    date: headers.date || "",
    text: [...textParts, ...htmlParts].join("\n").replace(/\n{3,}/g, "\n\n").trim(),
    attachments,
  };
}

function parseMimeEntity(raw) {
  const [headerText, ...bodyParts] = raw.split(/\r?\n\r?\n/);
  const headers = parseHeaders(headerText || "");
  const body = bodyParts.join("\r\n\r\n");
  const contentType = headers["content-type"] || "text/plain";
  const mimeType = contentType.split(";")[0].trim().toLowerCase();
  const boundary = contentType.match(/boundary="?([^";]+)"?/i)?.[1];
  const disposition = headers["content-disposition"] || "";
  const fileName =
    extractHeaderParam(disposition, "filename") ||
    extractHeaderParam(contentType, "name") ||
    "";

  if (boundary) {
    const children = splitMultipart(body, boundary).map(parseMimeEntity);
    return { headers, mimeType, disposition, fileName: decodeMimeWords(fileName), children };
  }

  return {
    headers,
    mimeType,
    disposition,
    fileName: decodeMimeWords(fileName),
    encoding: headers["content-transfer-encoding"] || "",
    body,
  };
}

function parseHeaders(headerText) {
  const unfolded = headerText.replace(/\r?\n[ \t]+/g, " ");
  return Object.fromEntries(
    unfolded
      .split(/\r?\n/)
      .map((line) => {
        const index = line.indexOf(":");
        if (index === -1) return null;
        return [line.slice(0, index).trim().toLowerCase(), line.slice(index + 1).trim()];
      })
      .filter(Boolean),
  );
}

function splitMultipart(body, boundary) {
  const marker = `--${boundary}`;
  return body
    .split(marker)
    .slice(1)
    .filter((part) => !part.startsWith("--"))
    .map((part) => part.replace(/^\r?\n/, "").replace(/\r?\n$/, ""));
}

function flattenMimeParts(entity) {
  if (entity.children) return entity.children.flatMap(flattenMimeParts);
  return [entity];
}

function decodePart(part) {
  const body = part.body || "";
  const encoding = String(part.encoding || "").toLowerCase();
  if (encoding.includes("base64")) {
    return Buffer.from(body.replace(/\s+/g, ""), "base64");
  }
  if (encoding.includes("quoted-printable")) {
    return Buffer.from(decodeQuotedPrintable(body), "utf8");
  }
  return Buffer.from(body, "utf8");
}

function decodeQuotedPrintable(value) {
  return String(value)
    .replace(/=\r?\n/g, "")
    .replace(/=([a-fA-F0-9]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function decodeMimeWords(value) {
  return String(value || "").replace(/=\?([^?]+)\?([BQ])\?([^?]+)\?=/gi, (_, charset, encoding, text) => {
    const normalized = encoding.toUpperCase() === "B"
      ? Buffer.from(text, "base64")
      : Buffer.from(decodeQuotedPrintable(text.replace(/_/g, " ")), "binary");
    return normalized.toString(/gbk|gb2312/i.test(charset) ? "latin1" : "utf8");
  });
}

function extractHeaderParam(value, name) {
  const match = String(value || "").match(new RegExp(`${name}\\*?=(?:UTF-8''|")?([^";]+)"?`, "i"));
  return match ? decodeURIComponentSafe(match[1].trim()) : "";
}

function decodeURIComponentSafe(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function htmlToText(html) {
  return String(html || "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+\n/g, "\n")
    .replace(/\n\s+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function isReceiptAttachment(attachment) {
  return /pdf|image|jpeg|png|jpg|webp/i.test(`${attachment.mimeType} ${attachment.fileName}`);
}

function isReceiptFileName(fileName = "") {
  return /\.(pdf|png|jpe?g|webp)$/i.test(fileName);
}

function receiptFromEmailText(email, textContext, fileName = "") {
  const normalized = normalizeReceipt({ text: textContext }, fileName || `${safeSubject(email.subject)}.eml`);
  normalized.source = "邮箱转发";
  normalized.fileName = fileName || `${safeSubject(email.subject)}.eml`;
  normalized.mimeType = "message/rfc822";
  normalized.rawText = textContext.slice(0, 8000);
  normalized.emailSubject = email.subject;
  normalized.emailFrom = email.from;
  normalized.notes = "从转发邮箱正文生成，建议确认原件或附件";
  return normalized;
}

function guessMimeType(fileName = "") {
  const ext = path.extname(fileName).toLowerCase();
  return {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
  }[ext] || "application/octet-stream";
}

function safeSubject(subject) {
  return stripExtension(subject || "forwarded-receipt").replace(/[^\w\u4e00-\u9fa5-]+/g, "-").slice(0, 48) || "forwarded-receipt";
}

function maskEmail(email) {
  const [name, domain] = String(email || "").split("@");
  if (!domain) return "";
  return `${name.slice(0, 2)}***@${domain}`;
}

function normalizeReceipt(raw, fileName) {
  const text = collectText(raw).join("\n");
  const fieldPairs = collectFieldPairs(raw);
  const fieldMap = buildFieldMap(fieldPairs);

  const merchant =
    firstMapped(fieldMap, ["merchant", "seller", "vendor", "shop", "title"]) ||
    guessMerchant(text) ||
    stripExtension(fileName);
  const date = normalizeReceiptDate(firstMapped(fieldMap, ["date", "time", "invoice_date"]) || guessDate(text), text);
  const total =
    bestMappedAmount(fieldMap) ||
    guessTotal(text);
  const tax = firstMapped(fieldMap, ["tax", "vat", "tax_amount"]) || guessTax(text);
  const currency = guessCurrency(`${total}\n${text}`);
  const paymentMethod =
    firstMapped(fieldMap, ["payment", "payment_method", "pay_type"]) ||
    guessPaymentMethod(text);
  const invoiceNo =
    firstMapped(fieldMap, ["invoice_no", "receipt_no", "number", "no"]) ||
    guessInvoiceNo(text);
  const category = categorize(`${merchant}\n${text}`);
  const missing = [];

  if (!merchant) missing.push("merchant");
  if (!date) missing.push("date");
  if (!total) missing.push("amount");

  return {
    id: cryptoRandomId(),
    fileName,
    merchant: cleanValue(merchant),
    date,
    amount: cleanMoney(total),
    tax: cleanMoney(tax),
    currency,
    category,
    tax_category: category,
    paymentMethod: cleanValue(paymentMethod),
    invoiceNo: cleanValue(invoiceNo),
    status: missing.length ? "needs_review" : "recognized",
    risk: missing.length ? `缺少${missing.map(missingLabel).join("、")}` : "正常",
    confidence: confidenceScore({ merchant, date, total, tax, paymentMethod }),
    rawText: text.slice(0, 8000),
    fields: fieldPairs.slice(0, 80),
    createdAt: new Date().toISOString(),
  };
}

function collectText(value, output = []) {
  if (value == null) return output;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed) output.push(trimmed);
    return output;
  }
  if (typeof value === "number") {
    return output;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectText(item, output);
    return output;
  }
  if (typeof value === "object") {
    if (Array.isArray(value.lines)) {
      for (const line of value.lines) {
        if (line && typeof line.text === "string") collectText(line.text, output);
      }
      return output;
    }

    const ignoredKeys = new Set([
      "x_request_id",
      "code",
      "message",
      "msg",
      "duration",
      "version",
      "width",
      "height",
      "position",
      "score",
      "angle",
      "direction",
      "type",
      "handwritten",
    ]);

    for (const key of ["text", "word", "words", "content", "value"]) {
      if (typeof value[key] === "string") collectText(value[key], output);
    }
    for (const [key, child] of Object.entries(value)) {
      if (!ignoredKeys.has(key)) collectText(child, output);
    }
  }
  return output;
}

function collectFieldPairs(value, output = []) {
  if (value == null || typeof value !== "object") return output;
  if (Array.isArray(value)) {
    for (const item of value) collectFieldPairs(item, output);
    return output;
  }

  const key =
    value.key ||
    value.name ||
    value.field ||
    value.field_name ||
    value.item_name ||
    value.type ||
    value.label;
  const pairValue =
    value.value ||
    value.text ||
    value.word ||
    value.content ||
    value.item_value ||
    value.result;

  if (typeof key === "string" && (typeof pairValue === "string" || typeof pairValue === "number")) {
    output.push({ key: key.trim(), value: String(pairValue).trim() });
  }

  for (const child of Object.values(value)) collectFieldPairs(child, output);
  return output;
}

function buildFieldMap(pairs) {
  const map = new Map();
  for (const pair of pairs) {
    const normalized = normalizeKey(pair.key);
    if (!map.has(normalized) && pair.value) map.set(normalized, pair.value);
  }
  return map;
}

function normalizeKey(key) {
  const lower = String(key).toLowerCase();
  if (/商户|商家|销售方|卖方|店名|company|merchant|seller|vendor|shop|title/.test(lower)) {
    return "merchant";
  }
  if (/日期|时间|开票日期|消费日期|交易日期|tanggal|tgl|fecha|datum|date|time|invoice.*date|issue.*date|transaction.*date/.test(lower)) return "date";
  if (/sub\s*total|subtotal|小计/.test(lower)) return "subtotal";
  if (/找零|找回|change|kembali|refund/.test(lower)) return "change";
  if (/总额|合计|价税合计|小写|应付|实付|总计|总金额|jumlah|total\s*pembayaran|total\s*bayar|total\s*belanja|total\s*tagihan|amount\s*due|balance\s*due|grand\s*total|total|amount|sum/.test(lower)) return "total";
  if (/税额|税金|tax|vat/.test(lower)) return "tax";
  if (/支付|付款|payment|pay/.test(lower)) return "payment";
  if (/发票号码|票据号|收据号|流水号|invoice.*no|receipt.*no|number|^no$/.test(lower)) return "invoice_no";
  return lower.replace(/[^a-z0-9_\u4e00-\u9fa5]+/g, "_");
}

function firstMapped(map, keys) {
  for (const key of keys) {
    if (map.has(key)) return map.get(key);
  }
  return "";
}

function bestMappedAmount(map) {
  for (const key of ["grand_total", "total", "amount_due", "balance_due"]) {
    if (map.has(key)) return map.get(key);
  }
  return "";
}

function guessMerchant(text) {
  const lines = text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 2 && line.length <= 60);
  const ignored = /receipt|invoice|tax|total|amount|date|发票|收据|合计|金额|日期/i;
  return lines.find((line) => !ignored.test(line)) || "";
}

const monthNames = {
  jan: 1, january: 1, januari: 1, enero: 1, janvier: 1,
  feb: 2, february: 2, februari: 2, febrero: 2, fevrier: 2, février: 2,
  mar: 3, march: 3, maret: 3, marzo: 3, mars: 3,
  apr: 4, april: 4, abril: 4, avril: 4,
  may: 5, mei: 5, mayo: 5, mai: 5,
  jun: 6, june: 6, juni: 6, junio: 6, juin: 6,
  jul: 7, july: 7, juli: 7, julio: 7, juillet: 7,
  aug: 8, august: 8, agustus: 8, agu: 8, agosto: 8, aout: 8, août: 8,
  sep: 9, sept: 9, september: 9, septembre: 9, septiembre: 9,
  oct: 10, october: 10, oktober: 10, okt: 10, octubre: 10, octobre: 10,
  nov: 11, november: 11, novembre: 11, noviembre: 11,
  dec: 12, december: 12, desember: 12, dic: 12, diciembre: 12, decembre: 12, décembre: 12,
};

function guessDate(text) {
  const source = String(text || "");
  const monthWords = Object.keys(monthNames).join("|");
  const labeled = source.match(new RegExp(`(?:开票日期|消费日期|交易日期|日期|tanggal|tgl|fecha|datum|date|time|invoice date|issue date)[^\\dA-Za-z]{0,16}((?:20|19)\\d{2}\\s*[-/.年]?\\s*\\d{1,2}\\s*[-/.月]?\\s*\\d{1,2}日?|\\d{1,2}\\s*[-/.]\\s*\\d{1,2}\\s*[-/.]\\s*(?:20|19)\\d{2}|\\d{1,2}\\s+(?:${monthWords})\\s*,?\\s*(?:20|19)\\d{2}|(?:${monthWords})\\s+\\d{1,2},?\\s+(?:20|19)\\d{2})`, "i"));
  if (labeled) return labeled[1];
  const match =
    source.match(new RegExp(`\\b\\d{1,2}\\s+(?:${monthWords})\\s*,?\\s*(?:20|19)\\d{2}\\b`, "i")) ||
    source.match(new RegExp(`\\b(?:${monthWords})\\s+\\d{1,2},?\\s+(?:20|19)\\d{2}\\b`, "i")) ||
    source.match(/\b((?:20|19)\d{2})\s*[-/.年]\s*(0?[1-9]|1[0-2])\s*[-/.月]\s*(0?[1-9]|[12]\d|3[01])日?\b/) ||
    source.match(/\b((?:20|19)\d{2})(0[1-9]|1[0-2])([0-2]\d|3[01])\b/) ||
    source.match(/\b(0?[1-9]|1[0-2])\s*[-/.]\s*(0?[1-9]|[12]\d|3[01])\s*[-/.]\s*((?:20|19)\d{2})\b/);
  return match ? match[0] : "";
}

function normalizeReceiptDate(value, context = "") {
  const text = String(value || "").trim();
  if (!text) return "";
  const monthWord = Object.keys(monthNames).join("|");
  let match = text.match(new RegExp(`(\\d{1,2})\\s+(${monthWord})\\s*,?\\s*((?:20|19)\\d{2})`, "i"));
  if (match) {
    return formatDateParts(match[3], monthNames[match[2].toLowerCase()], match[1]);
  }
  match = text.match(new RegExp(`(${monthWord})\\s+(\\d{1,2}),?\\s*((?:20|19)\\d{2})`, "i"));
  if (match) {
    return formatDateParts(match[3], monthNames[match[1].toLowerCase()], match[2]);
  }
  match = text.match(/((?:20|19)\d{2})\s*[-/.年]?\s*(0?[1-9]|1[0-2])\s*[-/.月]?\s*(0?[1-9]|[12]\d|3[01])日?/);
  if (match) {
    return formatDateParts(match[1], match[2], match[3]);
  }
  match = text.match(/\b(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*((?:20|19)\d{2})\b/);
  if (match) {
    const first = Number(match[1]);
    const second = Number(match[2]);
    const dayFirst = first > 12 || /rp\.?|idr|rupiah|tanggal|tgl|fecha|datum|印尼/i.test(context);
    const month = dayFirst ? second : first;
    const day = dayFirst ? first : second;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return formatDateParts(match[3], month, day);
  }
  return text.slice(0, 10);
}

function formatDateParts(year, month, day) {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function guessTotal(text) {
  const amountPattern = /(?:Rp\.?|IDR|[$¥￥€£])?\s?(?:\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d{1,12}(?:[.,]\d{2})?)/gi;
  const priorityLabels = [
    /total\s*pembayaran/ig,
    /total\s*bayar/ig,
    /jumlah\s*(?:bayar|pembayaran|tagihan|total)/ig,
    /amount\s*due/ig,
    /balance\s*due/ig,
    /grand\s*total/ig,
    /total/ig,
    /合计|总计|价税合计|总金额|应付|实付|小写/ig,
  ];
  for (const pattern of priorityLabels) {
    const labelMatch = pattern.exec(text);
    if (!labelMatch) continue;
    const totalIndex = labelMatch.index;
    const nearby = text.slice(totalIndex, totalIndex + 240);
    const nearbyAmounts = [...nearby.matchAll(amountPattern)]
      .map((match) => match[0])
      .filter((item) => !looksLikeDateOrId(item));
    const bestNearby = nearbyAmounts.sort((a, b) => moneyNumber(b) - moneyNumber(a))[0];
    if (bestNearby) return bestNearby;
  }

  const amounts = [...text.matchAll(amountPattern)]
    .map((match) => match[0])
    .filter((item) => !looksLikeDateOrId(item));

  return amounts.sort((a, b) => moneyNumber(b) - moneyNumber(a))[0] || "";
}

function looksLikeDateOrId(value) {
  const text = String(value || "");
  const number = moneyNumber(text);
  return /(?:19|20)\d{2}/.test(text) || (number > 10_000_000_000 && !/rp|idr/i.test(text));
}

function guessTax(text) {
  const match = text.match(/(?:tax|vat|税额|税金)[^\d$¥￥]{0,20}([$¥￥]?\s?\d+[,.]?\d*(?:[,.]\d{2})?)/i);
  return match ? match[1] : "";
}

function guessCurrency(text) {
  if (/rp\.?|idr|rupiah|印尼盾|卢比/i.test(text)) return "IDR";
  if (/[$]|usd|us dollars?/i.test(text)) return "USD";
  if (/[¥￥]|cny|rmb|人民币/i.test(text)) return "CNY";
  if (/€|eur/i.test(text)) return "EUR";
  if (/£|gbp/i.test(text)) return "GBP";
  return "CNY";
}

function guessPaymentMethod(text) {
  if (/visa/i.test(text)) return "Visa";
  if (/mastercard|master card/i.test(text)) return "Mastercard";
  if (/amex|american express/i.test(text)) return "Amex";
  if (/apple pay/i.test(text)) return "Apple Pay";
  if (/支付宝|alipay/i.test(text)) return "Alipay";
  if (/微信|wechat/i.test(text)) return "WeChat Pay";
  if (/cash|现金/i.test(text)) return "Cash";
  return "";
}

function guessInvoiceNo(text) {
  const match = text.match(/(?:invoice|receipt|no\.?|号码|编号|流水号)[^\da-zA-Z]{0,10}([a-zA-Z0-9-]{5,})/i);
  return match ? match[1] : "";
}

function categorize(text) {
  const lower = text.toLowerCase();
  const rules = [
    ["交通出行", /uber|lyft|didi|taxi|滴滴|地铁|subway|rail|parking|加油|gas|fuel/],
    ["餐饮招待", /restaurant|cafe|coffee|starbucks|mcdonald|kfc|餐饮|饭店|咖啡|茶|bar|客户招待|meal/],
    ["差旅住宿", /hotel|airline|flight|booking|marriott|hilton|hyatt|住宿|酒店|机票|航班/],
    ["软件订阅", /software|subscription|saas|cloud|apple|adobe|软件|订阅|云服务/],
    ["办公用品", /amazon|staples|office|stationery|办公|文具|打印|paper|耗材|采购/],
    ["通信网络", /internet|mobile|telecom|phone|宽带|通信|电话|网络/],
    ["专业服务", /legal|accounting|consulting|lawyer|律师|会计|咨询|专业服务/],
  ];
  const found = rules.find(([, pattern]) => pattern.test(lower));
  return found ? found[0] : "待确认";
}

function missingLabel(field) {
  return (
    {
      merchant: "商户",
      date: "日期",
      amount: "金额",
    }[field] || field
  );
}

function confidenceScore(values) {
  const filled = Object.values(values).filter(Boolean).length;
  return Math.min(96, 45 + filled * 10);
}

function cleanValue(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function cleanMoney(value) {
  const cleaned = cleanValue(value).match(/(?:Rp\.?|IDR|[$¥￥€£])?\s?\d[\d.,]*/i);
  return cleaned ? cleaned[0].replace(/\s/g, "") : cleanValue(value);
}

function moneyNumber(value) {
  let text = String(value).replace(/[^\d,.-]/g, "");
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

function stripExtension(fileName) {
  return String(fileName || "票据").replace(/\.[^.]+$/, "");
}

function cryptoRandomId() {
  return `r_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
