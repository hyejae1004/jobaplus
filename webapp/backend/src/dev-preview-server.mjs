import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

const args = new Map();
for (let i = 2; i < process.argv.length; i += 1) {
  if (process.argv[i].startsWith("--")) {
    args.set(process.argv[i].slice(2), process.argv[i + 1]);
    i += 1;
  }
}

const root = resolve(args.get("root") ?? process.cwd());
const port = Number(args.get("port") ?? 4173);
const host = args.get("host") ?? process.env.HOST ?? "0.0.0.0";
const dataDir = join(root, "data");
const dbPath = join(dataDir, "jobaplus.sqlite");
const storePath = join(dataDir, "local-store.json");
const seedPath = join(root, "backend", "src", "data", "local-store.seed.json");
const schemaPath = join(root, "backend", "src", "db", "schema.sql");
const apiManualPresetPath = join(root, "backend", "src", "data", "api-manual-presets.json");
const top100Path = (() => {
  const docsDir = join(root, "..", "docs");
  const exact = join(docsDir, "공공데이터상위100목록.md");
  if (existsSync(exact)) return exact;
  const fallback = readdirSync(docsDir).find((name) => name.includes("100") && name.endsWith(".md"));
  return fallback ? join(docsDir, fallback) : exact;
})();

mkdirSync(dataDir, { recursive: true });

async function readStore() {
  if (!existsSync(storePath)) {
    const seed = await readFile(seedPath, "utf8");
    await writeFile(storePath, seed, "utf8");
  }
  return JSON.parse(await readFile(storePath, "utf8"));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeJsonParse(value, fallback) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function normalizeMatcher(value) {
  return String(value ?? "").replace(/[^0-9a-zA-Z가-힣]+/g, "").toLowerCase();
}

function loadApiManualPresets() {
  if (!existsSync(apiManualPresetPath)) return [];
  return safeJsonParse(readFileSync(apiManualPresetPath, "utf8"), []);
}

const apiManualPresets = loadApiManualPresets();
const manualAliasRules = [
  { includesAll: ["시행장소"], presetTitle: "국가자격시험 시행장소 정보" },
  { includesAll: ["시험일정"], presetTitle: "[한국산업인력공단]국가자격 시험일정" },
  { includesAll: ["취득자", "현황"], presetTitle: "[한국산업인력공단]국가자격취득자 현황 조회" },
  { includesAll: ["지역별", "취득"], presetTitle: "국가기술자격_지역별 자격취득현황" },
  { includesAll: ["취득", "관련", "현황"], presetTitle: "국가기술자격_취득 관련 현황" },
  { includesAll: ["ncs", "능력단위"], presetTitle: "[한국산업인력공단]NCS 능력단위별 자격 종목 조회" },
  { includesAll: ["과정평가형", "일학습병행", "ncs"], presetTitle: "OPEN-API_과정평가형일학습병행 NCS 관련정보" },
  { includesAll: ["국가직무능력표준"], presetTitle: "OpenAPI-NCS(국가직무능력표준) 정보 조회서비스_V1.8" },
  { includesAll: ["종목", "정보"], presetTitle: "국가기술자격_종목 정보" }
];

function parseTop100Datasets() {
  if (!existsSync(top100Path)) return [];
  const content = readFileSync(top100Path, "utf8");
  const lines = content.split(/\r?\n/).filter((line) => /^\|\s*\d+\s*\|/.test(line));
  return lines.map((line) => {
    const cells = line.split("|").map((cell) => cell.trim()).filter(Boolean);
    const rank = Number(cells[0]);
    const title = cells[1] ?? "";
    const applyFlag = cells[2] ?? "";
    const applyCount = Number(cells[3] ?? 0);
    const updatedAt = cells[4] ?? "";
    const link = cells[5] ?? "";
    return {
      rank,
      title,
      applyFlag,
      applyCount,
      updatedAt,
      link,
      agencyName: inferAgencyName(title)
    };
  });
}

function inferAgencyName(title) {
  if (!title) return "-";
  if (title.startsWith("[")) {
    const closing = title.indexOf("]");
    if (closing > 1) return title.slice(1, closing);
  }
  if (title.includes("_")) return title.split("_")[0];
  return title.split(" ")[0];
}

function datasetIdFromTop100(item) {
  const match = String(item.link ?? "").match(/\/data\/(\d+)/);
  if (match) return `data_go_kr_${match[1]}`;
  return `top100_rank_${item.rank}`;
}

function matchManualPreset(values) {
  const rawValues = values.map((value) => String(value ?? ""));
  const candidates = rawValues.map(normalizeMatcher).filter(Boolean);
  if (!candidates.length) return null;
  for (const rule of manualAliasRules) {
    const matched = rule.includesAll.every((keyword) =>
      rawValues.some((value) => String(value).toLowerCase().includes(keyword.toLowerCase()))
    );
    if (matched) {
      const preset = apiManualPresets.find((item) => item.title === rule.presetTitle);
      if (preset) return preset;
    }
  }
  let best = null;
  let bestScore = 0;
  for (const preset of apiManualPresets) {
    const presetTokens = [
      normalizeMatcher(preset.title),
      normalizeMatcher(preset.serviceNameKo),
      normalizeMatcher(preset.operationNameKo),
      normalizeMatcher(preset.callbackUrl),
      ...(Array.isArray(preset.keywords) ? preset.keywords.map(normalizeMatcher) : [])
    ].filter(Boolean);
    let score = 0;
    for (const candidate of candidates) {
      for (const token of presetTokens) {
        if (!candidate || !token) continue;
        if (candidate === token) score += 6;
        else if (candidate.includes(token) || token.includes(candidate)) score += 3;
      }
    }
    if (score > bestScore) {
      best = preset;
      bestScore = score;
    }
  }
  return bestScore >= 7 ? best : null;
}

function decodeHtmlEntities(value) {
  return String(value ?? "")
    .replaceAll("&nbsp;", " ")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'");
}

function htmlToReadableTableText(html) {
  return decodeHtmlEntities(
    String(html ?? "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/t[dh]>/gi, "\t")
      .replace(/<\/tr>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.replace(/\t+/g, "\t").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

function parsePortalRequestParams(readableText) {
  const start = readableText.indexOf("요청변수(Request Parameter)");
  if (start < 0) {
    return { authParamName: "", params: [], defaultParams: {} };
  }
  const endCandidates = ["출력결과(Response Element)", "샘플코드", "응답 메시지"];
  let end = readableText.length;
  for (const marker of endCandidates) {
    const found = readableText.indexOf(marker, start + 1);
    if (found > start && found < end) end = found;
  }
  const block = readableText.slice(start, end);
  const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
  const params = [];
  let authParamName = "";
  const defaultParams = {};

  for (const line of lines) {
    if (!line.includes("\t")) continue;
    if (line.includes("항목명(국문)") || line.includes("항목명(영문)")) continue;
    const cells = line.split("\t").map((cell) => cell.trim()).filter(Boolean);
    if (cells.length < 5) continue;
    const item = {
      nameKo: cells[0] ?? "",
      nameEn: cells[1] ?? "",
      size: cells[2] ?? "",
      required: cells[3] ?? "",
      sample: cells[4] ?? "",
      description: cells[5] ?? ""
    };
    if (!item.nameEn) continue;
    params.push(item);
    const isAuth = /servicekey/i.test(item.nameEn) || item.nameKo.includes("인증키");
    if (isAuth) {
      authParamName = item.nameEn;
      continue;
    }
    const sample = item.sample;
    const sampleLooksUsable =
      sample &&
      !/인증키|서비스키|url encode|발급받은/i.test(sample) &&
      sample.length <= 80;
    if (sampleLooksUsable) {
      defaultParams[item.nameEn] = sample;
    }
  }

  return { authParamName, params, defaultParams };
}

async function fetchPortalAutoConfig(datasetId, sourceLink) {
  if (!sourceLink || !/^https?:\/\//i.test(sourceLink)) {
    return { ok: false, message: "공공데이터 상세 페이지 링크가 없습니다." };
  }
  const response = await fetch(sourceLink, { signal: AbortSignal.timeout(12000) });
  const html = await response.text();
  const readable = htmlToReadableTableText(html);
  const urlMatch = readable.match(/서비스URL\s*(https?:\/\/[^\s]+)/i);
  const serviceUrl = urlMatch?.[1] ?? "";
  const parsed = parsePortalRequestParams(readable);
  if (!serviceUrl && !parsed.authParamName && !Object.keys(parsed.defaultParams).length) {
    return { ok: false, message: "상세 페이지에서 서비스URL 또는 요청변수를 찾지 못했습니다." };
  }

  return {
    ok: true,
    datasetId,
    serviceUrl,
    authParamName: parsed.authParamName || "serviceKey",
    defaultParams: parsed.defaultParams,
    requestParams: parsed.params,
    message: "공공데이터 상세 페이지 기반 자동설정을 불러왔습니다."
  };
}

function maskKey(value) {
  if (!value) return "-";
  if (value.length <= 8) return `${value.slice(0, 2)}****${value.slice(-2)}`;
  return `${value.slice(0, 4)}****${value.slice(-4)}`;
}

function pageClass(active) {
  if (active === "/") return "page-intro";
  if (active === "/admin") return "page-admin";
  if (active === "/recommendations") return "page-user";
  if (active === "/apply") return "page-apply";
  return "page-default";
}

function send(res, status, body, type = "text/html; charset=utf-8") {
  res.writeHead(status, {
    "content-type": type,
    "cache-control": "no-store"
  });
  res.end(body);
}

function json(res, status, payload) {
  send(res, status, JSON.stringify(payload), "application/json; charset=utf-8");
}

function badge(text, tone = "neutral") {
  return `<span class="badge ${tone}">${escapeHtml(text)}</span>`;
}

function progressBar(value) {
  return `<div class="progress"><i style="width:${Math.max(4, Math.min(value, 100))}%"></i></div>`;
}

function screenTag(id, label = "") {
  return `<span class="screen-tag">화면 ${escapeHtml(id)}${label ? ` · ${escapeHtml(label)}` : ""}</span>`;
}

function shell(title, active, body, extraScripts = "") {
  const nav = [
    ["/", "인트로"],
    ["/admin", "관리자"],
    ["/recommendations", "사용자추천"],
    ["/apply", "신청/이력서"]
  ]
    .map(([href, label]) => `<a class="${active === href ? "active" : ""}" href="${href}">${label}</a>`)
    .join("");

  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="theme-color" content="#0f2747" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="default" />
  <meta name="apple-mobile-web-app-title" content="JobA!+" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <link rel="icon" href="/icons/icon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="/icons/icon.svg" />
  <title>${escapeHtml(title)} - JobA!+</title>
  <style>${baseCss}${designCss}${modalOverrideCss}</style>
</head>
<body class="${pageClass(active)}">
  <header class="topbar">
    <div>
      <span class="brand-mark">J+</span>
      <strong>JobA!+</strong>
      <span>개인정보 기반 교육·취업 추천</span>
    </div>
    <nav>${nav}</nav>
  </header>
  <main>${body}</main>
  <script>${extraScripts}${clientJs}</script>
</body>
</html>`;
}

function pwaManifest() {
  return {
    id: "/",
    name: "JobA!+",
    short_name: "JobA!+",
    description: "공공데이터 기반 자격증, 시험일정, 응시자격, 교육과정, 학습계획 연결 웹앱",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#f6f7f9",
    theme_color: "#0f2747",
    icons: [
      {
        src: "/icons/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any maskable"
      }
    ]
  };
}

function appIconSvg() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="#0f2747"/>
  <rect x="52" y="52" width="408" height="408" rx="84" fill="#10355f"/>
  <path d="M150 156h104c56 0 92 31 92 78 0 32-17 56-45 67l63 111h-73l-54-99h-24v99h-63V156zm63 52v53h36c23 0 35-10 35-27 0-17-12-26-35-26h-36z" fill="#f8fbff"/>
  <path d="M133 364h107v41H133z" fill="#20b4a0"/>
  <circle cx="362" cy="163" r="35" fill="#20b4a0"/>
</svg>`;
}

function serviceWorkerSource() {
  return `
const CACHE_NAME = 'jobaplus-pwa-v1';
const SHELL_URLS = ['/', '/admin', '/recommendations', '/apply', '/manifest.webmanifest', '/icons/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_URLS)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
`.trim();
}

const db = initDb();

function initDb() {
  const database = new DatabaseSync(dbPath);
  database.exec(readFileSync(schemaPath, "utf8"));
  database.exec(`
    CREATE TABLE IF NOT EXISTS admin_test_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      site_name TEXT NOT NULL,
      dataset_name TEXT NOT NULL,
      key_alias TEXT,
      request_url TEXT,
      result_status TEXT,
      http_status INTEGER,
      duration_ms INTEGER,
      message TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS ui_settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      setting_key TEXT NOT NULL UNIQUE,
      setting_value TEXT NOT NULL,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS interest_areas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      usage_count INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS korea_regions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sido TEXT NOT NULL,
      sigungu TEXT NOT NULL,
      region_label TEXT NOT NULL UNIQUE,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS user_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      login_id TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      gender TEXT,
      birth_year INTEGER,
      address TEXT,
      phone TEXT,
      mobile TEXT,
      email TEXT,
      desired_region TEXT,
      interest_area TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS education_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      login_id TEXT NOT NULL,
      school_level TEXT NOT NULL,
      school_name TEXT NOT NULL,
      admission_date TEXT,
      graduation_date TEXT,
      major_name TEXT,
      minor_name TEXT,
      grade_text TEXT,
      is_highest INTEGER DEFAULT 0,
      sort_order INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS user_certificates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      login_id TEXT NOT NULL,
      certificate_name TEXT NOT NULL,
      acquired_date TEXT,
      certificate_number TEXT,
      issuer_name TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS employment_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      login_id TEXT NOT NULL,
      company_name TEXT NOT NULL,
      employment_start TEXT,
      employment_end TEXT,
      insurance_acquired_date TEXT,
      insurance_lost_date TEXT,
      employment_status TEXT,
      position_title TEXT,
      job_type TEXT,
      wage_text TEXT,
      main_duties TEXT,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS resume_drafts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      login_id TEXT NOT NULL UNIQUE,
      payload_json TEXT NOT NULL,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS education_application_drafts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      login_id TEXT NOT NULL,
      course_title TEXT,
      payload_json TEXT NOT NULL,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  ensureColumn(database, "api_site_keys", "key_value", "TEXT");
  ensureColumn(database, "api_site_keys", "auth_param_name", "TEXT DEFAULT 'serviceKey'");
  ensureColumn(database, "api_site_keys", "test_url", "TEXT");
  ensureColumn(database, "api_site_keys", "test_params_json", "TEXT");
  ensureColumn(database, "api_site_keys", "notes", "TEXT");
  ensureColumn(database, "api_site_keys", "dataset_id", "TEXT");
  ensureColumn(database, "api_cache", "dataset_id", "TEXT");
  ensureColumn(database, "api_cache", "response_content_type", "TEXT");
  ensureColumn(database, "api_cache", "http_status", "INTEGER");
  ensureColumn(database, "api_cache", "analysis_json", "TEXT");
  ensureSeed(database);
  return database;
}

function ensureColumn(database, tableName, columnName, definition) {
  const columns = database.prepare(`PRAGMA table_info(${tableName})`).all();
  if (!columns.some((column) => column.name === columnName)) {
    database.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
  }
}

function ensureSeed(database) {
  const seedStore = JSON.parse(readFileSync(seedPath, "utf8"));
  const count = database.prepare("SELECT COUNT(*) AS count FROM api_site_keys").get().count;
  if (count === 0) {
    const insertKey = database.prepare(`
      INSERT INTO api_site_keys (
        site_name, agency_name, key_alias, key_value, encrypted_key_value,
        approval_status, last_called_at, last_result, auth_param_name, test_url, test_params_json, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const item of seedStore.siteKeys) {
      insertKey.run(
        item.siteName,
        item.agencyName,
        item.keyAlias,
        "",
        "",
        item.approvalStatus,
        item.lastCall === "-" ? null : item.lastCall,
        item.saved ? "seeded" : "missing",
        "serviceKey",
        "",
        JSON.stringify({}),
        ""
      );
    }
  }

  const mappingCount = database.prepare("SELECT COUNT(*) AS count FROM dataset_key_mappings").get().count;
  if (mappingCount === 0) {
    const keyLookup = database.prepare("SELECT id, key_alias FROM api_site_keys").all();
    const ids = Object.fromEntries(keyLookup.map((item) => [item.key_alias, item.id]));
    const insertMapping = database.prepare(`
      INSERT INTO dataset_key_mappings (dataset_id, api_name, site_key_id, status)
      VALUES (?, ?, ?, ?)
    `);
    const defaults = [
      ["exam_schedule", "시험일정 API", ids.qnet_key_01, "connected"],
      ["training_course", "훈련과정 API", ids.hrd_main, "connected"],
      ["employment_info", "고용정보 API", ids.work24_key, "connected"]
    ];
    for (const [datasetId, apiName, siteKeyId, status] of defaults) {
      if (siteKeyId) insertMapping.run(datasetId, apiName, siteKeyId, status);
    }
  }

  const uiCount = database.prepare("SELECT COUNT(*) AS count FROM ui_settings WHERE setting_key = ?").get("mapping_strategy").count;
  if (uiCount === 0) {
    database.prepare("INSERT INTO ui_settings (setting_key, setting_value) VALUES (?, ?)").run(
      "mapping_strategy",
      "manual"
    );
  }

  const logCount = database.prepare("SELECT COUNT(*) AS count FROM admin_test_logs").get().count;
  if (logCount === 0) {
    const insertLog = database.prepare(`
      INSERT INTO admin_test_logs (site_name, dataset_name, key_alias, request_url, result_status, http_status, duration_ms, message, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const log of seedStore.logs) {
      const status = log.result.includes("성공") ? "success" : "error";
      const httpStatus = log.result.includes("200") ? 200 : log.result.includes("401") ? 401 : null;
      insertLog.run(log.site, log.dataset, log.keyAlias, "", status, httpStatus, null, log.nextAction, log.at);
    }
  }

  const top100Datasets = parseTop100Datasets();
  if (top100Datasets.length) {
    const findDatasetKey = database.prepare("SELECT id FROM api_site_keys WHERE dataset_id = ?");
    const insertDatasetKey = database.prepare(`
      INSERT INTO api_site_keys (
        dataset_id, site_name, agency_name, key_alias, key_value, encrypted_key_value,
        approval_status, last_called_at, last_result, auth_param_name, test_url, test_params_json, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const item of top100Datasets) {
      const datasetId = datasetIdFromTop100(item);
      if (findDatasetKey.get(datasetId)?.id) continue;
      insertDatasetKey.run(
        datasetId,
        item.title,
        item.agencyName,
        `${datasetId}_key`,
        "",
        "",
        "대기",
        null,
        "",
        "serviceKey",
        "",
        JSON.stringify({}),
        item.link || ""
      );
    }

    const updateDatasetDefaults = database.prepare(`
      UPDATE api_site_keys
      SET
        site_name = COALESCE(NULLIF(site_name, ''), ?),
        agency_name = COALESCE(NULLIF(agency_name, ''), ?),
        test_url = CASE WHEN test_url IS NULL OR test_url = '' THEN ? ELSE test_url END,
        notes = CASE WHEN notes IS NULL OR notes = '' THEN ? ELSE notes END,
        updated_at = CURRENT_TIMESTAMP
      WHERE dataset_id = ?
    `);
    for (const item of top100Datasets) {
      const datasetId = datasetIdFromTop100(item);
      updateDatasetDefaults.run(
        item.title,
        item.agencyName,
        item.link || "",
        item.link || "",
        datasetId
      );
    }
  }

  const interestCount = database.prepare("SELECT COUNT(*) AS count FROM interest_areas").get().count;
  if (interestCount === 0) {
    const insertInterest = database.prepare(`
      INSERT OR IGNORE INTO interest_areas (code, label, usage_count)
      VALUES (?, ?, ?)
    `);
    [
      ["acct_admin", "회계·사무행정", 42],
      ["hr_general", "인사·총무", 31],
      ["cs_sales", "고객상담·영업지원", 36],
      ["it_support", "IT 지원·전산운영", 28],
      ["logistics", "물류·유통관리", 24],
      ["quality_prod", "품질관리·생산관리", 19],
      ["welfare", "사회복지·돌봄", 27],
      ["education", "교육운영·훈련지원", 18],
      ["design_media", "디자인·콘텐츠", 15],
      ["facility_safe", "시설관리·안전", 13],
      ["manufacturing", "제조·기계운전", 16],
      ["public_service", "공공행정·민원지원", 22]
    ].forEach(([code, label, usageCount]) => insertInterest.run(code, label, usageCount));
  }

  const regionCount = database.prepare("SELECT COUNT(*) AS count FROM korea_regions").get().count;
  if (regionCount === 0) {
    const insertRegion = database.prepare(`
      INSERT OR IGNORE INTO korea_regions (sido, sigungu, region_label)
      VALUES (?, ?, ?)
    `);
    const regionMap = {
      "서울특별시": ["강남구", "강동구", "강북구", "강서구", "관악구", "광진구", "구로구", "금천구", "노원구", "도봉구", "동대문구", "동작구", "마포구", "서대문구", "서초구", "성동구", "성북구", "송파구", "양천구", "영등포구", "용산구", "은평구", "종로구", "중구", "중랑구"],
      "부산광역시": ["강서구", "금정구", "남구", "동구", "동래구", "부산진구", "북구", "사상구", "사하구", "서구", "수영구", "연제구", "영도구", "중구", "해운대구", "기장군"],
      "대구광역시": ["남구", "달서구", "달성군", "동구", "북구", "서구", "수성구", "중구", "군위군"],
      "인천광역시": ["강화군", "계양구", "미추홀구", "남동구", "동구", "부평구", "서구", "연수구", "중구", "옹진군"],
      "광주광역시": ["광산구", "남구", "동구", "북구", "서구"],
      "대전광역시": ["대덕구", "동구", "서구", "유성구", "중구"],
      "울산광역시": ["남구", "동구", "북구", "중구", "울주군"],
      "세종특별자치시": ["세종시"],
      "경기도": ["가평군", "고양시", "과천시", "광명시", "광주시", "구리시", "군포시", "김포시", "남양주시", "동두천시", "부천시", "성남시", "수원시", "시흥시", "안산시", "안성시", "안양시", "양주시", "양평군", "여주시", "연천군", "오산시", "용인시", "의왕시", "의정부시", "이천시", "파주시", "평택시", "포천시", "하남시", "화성시"],
      "강원특별자치도": ["강릉시", "고성군", "동해시", "삼척시", "속초시", "양구군", "양양군", "영월군", "원주시", "인제군", "정선군", "철원군", "춘천시", "태백시", "평창군", "홍천군", "화천군", "횡성군"],
      "충청북도": ["괴산군", "단양군", "보은군", "영동군", "옥천군", "음성군", "제천시", "증평군", "진천군", "청주시", "충주시"],
      "충청남도": ["계룡시", "공주시", "금산군", "논산시", "당진시", "보령시", "부여군", "서산시", "서천군", "아산시", "예산군", "천안시", "청양군", "태안군", "홍성군"],
      "전북특별자치도": ["고창군", "군산시", "김제시", "남원시", "무주군", "부안군", "순창군", "완주군", "익산시", "임실군", "장수군", "전주시", "정읍시", "진안군"],
      "전라남도": ["강진군", "고흥군", "곡성군", "광양시", "구례군", "나주시", "담양군", "목포시", "무안군", "보성군", "순천시", "신안군", "여수시", "영광군", "영암군", "완도군", "장성군", "장흥군", "진도군", "함평군", "해남군", "화순군"],
      "경상북도": ["경산시", "경주시", "고령군", "구미시", "김천시", "문경시", "봉화군", "상주시", "성주군", "안동시", "영덕군", "영양군", "영주시", "영천시", "예천군", "울릉군", "울진군", "의성군", "청도군", "청송군", "칠곡군", "포항시"],
      "경상남도": ["거제시", "거창군", "고성군", "김해시", "남해군", "밀양시", "사천시", "산청군", "양산시", "의령군", "진주시", "창녕군", "창원시", "통영시", "하동군", "함안군", "함양군", "합천군"],
      "제주특별자치도": ["서귀포시", "제주시"]
    };
    Object.entries(regionMap).forEach(([sido, sigungus]) => {
      sigungus.forEach((sigungu) => insertRegion.run(sido, sigungu, `${sido} ${sigungu}`));
    });
  }

  const profileCount = database.prepare("SELECT COUNT(*) AS count FROM user_profiles").get().count;
  if (profileCount === 0) {
    const insertProfile = database.prepare(`
      INSERT OR IGNORE INTO user_profiles (
        login_id, full_name, gender, birth_year, address, phone, mobile, email, desired_region, interest_area
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    [
      ["joba01", "김서연", "여", 1992, "서울특별시 마포구 월드컵북로 112", "02-3144-2450", "010-3345-9812", "seoyeon.kim@jobaplus.local", "서울특별시 마포구", "회계·사무행정"],
      ["joba02", "이준호", "남", 1988, "경기도 성남시 분당구 판교역로 18", "031-705-1182", "010-4421-2731", "junho.lee@jobaplus.local", "경기도 성남시", "IT 지원·전산운영"]
    ].forEach((row) => insertProfile.run(...row));

    const insertEducation = database.prepare(`
      INSERT INTO education_records (
        login_id, school_level, school_name, admission_date, graduation_date,
        major_name, minor_name, grade_text, is_highest, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    [
      ["joba01", "초등학교", "서울월드초등학교", "1999-03-02", "2005-02-15", "", "", "졸업", 0, 1],
      ["joba01", "중학교", "마포여자중학교", "2005-03-02", "2008-02-15", "", "", "졸업", 0, 2],
      ["joba01", "고등학교", "서울여자상업고등학교", "2008-03-02", "2011-02-10", "", "", "졸업", 0, 3],
      ["joba01", "대학교", "숙명여자대학교", "2011-03-02", "2015-02-20", "경영학과", "경제학", "4.12 / 4.5", 1, 4],
      ["joba02", "초등학교", "분당초등학교", "1995-03-02", "2001-02-15", "", "", "졸업", 0, 1],
      ["joba02", "중학교", "서현중학교", "2001-03-02", "2004-02-14", "", "", "졸업", 0, 2],
      ["joba02", "고등학교", "분당정보산업고등학교", "2004-03-02", "2007-02-12", "", "", "졸업", 0, 3],
      ["joba02", "대학교", "한국공학대학교", "2007-03-02", "2011-02-18", "컴퓨터공학과", "정보보호학", "3.84 / 4.5", 0, 4],
      ["joba02", "대학원", "아주대학교 대학원", "2016-03-02", "2018-02-23", "정보통신공학", "데이터분석", "4.18 / 4.5", 1, 5]
    ].forEach((row) => insertEducation.run(...row));

    const insertCertificate = database.prepare(`
      INSERT INTO user_certificates (
        login_id, certificate_name, acquired_date, certificate_number, issuer_name
      ) VALUES (?, ?, ?, ?, ?)
    `);
    [
      ["joba01", "전산회계 1급", "2020-08-14", "A1-2020-884211", "한국세무사회"],
      ["joba01", "컴퓨터활용능력 1급", "2019-11-22", "C1-2019-182144", "대한상공회의소"],
      ["joba01", "ERP 정보관리사(회계)", "2021-05-07", "ERP-21-001128", "한국생산성본부"],
      ["joba02", "정보처리기사", "2014-06-20", "IT-2014-441901", "한국산업인력공단"],
      ["joba02", "리눅스마스터 2급", "2018-10-12", "LM-2018-287511", "한국정보통신진흥협회"],
      ["joba02", "네트워크관리사 2급", "2017-04-28", "NW-2017-108334", "한국정보통신자격협회"]
    ].forEach((row) => insertCertificate.run(...row));

    const insertEmployment = database.prepare(`
      INSERT INTO employment_history (
        login_id, company_name, employment_start, employment_end, insurance_acquired_date,
        insurance_lost_date, employment_status, position_title, job_type, wage_text, main_duties, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    [
      ["joba01", "주식회사 에이원경영지원", "2016-03-01", "2019-02-28", "2016-03-01", "2019-03-01", "퇴사", "사원", "경리·회계사무원", "월 245만원", "전표 입력, 부가세 신고 보조, 급여 마감 자료 정리", "더존 사용 경험, 월마감 담당"],
      ["joba01", "마포사회서비스센터", "2019-04-15", "", "2019-04-15", "", "재직중", "주임", "행정사무원", "월 292만원", "교육비 집행, 정산 문서 관리, 민원 응대, 보고서 작성", "사회서비스 바우처 정산 및 실적 관리"],
      ["joba02", "한빛네트웍스", "2012-01-02", "2016-07-31", "2012-01-02", "2016-08-01", "퇴사", "대리", "시스템 운영 관리자", "연 4,100만원", "서버 모니터링, 계정 관리, 장애 대응, 백업 운영", "리눅스 서버 80대 운영"],
      ["joba02", "판교디지털서비스", "2016-09-05", "", "2016-09-05", "", "재직중", "과장", "IT 헬프데스크 팀장", "연 5,400만원", "사내 전산 자산 관리, IT 지원, 정보보안 점검, 협력업체 조율", "ITSM 프로세스 개선 및 월간 지표 운영"]
    ].forEach((row) => insertEmployment.run(...row));
  }
}

function inferResponseFormat(contentType, rawText) {
  const lowerType = String(contentType || "").toLowerCase();
  const trimmed = String(rawText || "").trim();
  if (lowerType.includes("json") || trimmed.startsWith("{") || trimmed.startsWith("[")) return "json";
  if (lowerType.includes("xml") || trimmed.startsWith("<?xml") || trimmed.startsWith("<")) return "xml";
  if (lowerType.includes("html") || trimmed.startsWith("<!doctype html") || trimmed.startsWith("<html")) return "html";
  return "text";
}

function summarizeStructuredValue(value) {
  if (Array.isArray(value)) {
    const firstObject = value.find((item) => item && typeof item === "object" && !Array.isArray(item));
    return {
      rootType: "array",
      recordCount: value.length,
      sampleFields: firstObject ? Object.keys(firstObject).slice(0, 12) : [],
      topLevelKeys: []
    };
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value);
    const arrayEntry = entries.find(([, item]) => Array.isArray(item));
    if (arrayEntry) {
      const [key, list] = arrayEntry;
      const firstObject = list.find((item) => item && typeof item === "object" && !Array.isArray(item));
      return {
        rootType: "object",
        recordCount: list.length,
        sampleFields: firstObject ? Object.keys(firstObject).slice(0, 12) : [],
        topLevelKeys: [key, ...Object.keys(value).filter((item) => item !== key).slice(0, 11)].slice(0, 12)
      };
    }
    return {
      rootType: "object",
      recordCount: entries.length,
      sampleFields: Object.keys(value).slice(0, 12),
      topLevelKeys: Object.keys(value).slice(0, 12)
    };
  }
  return {
    rootType: typeof value,
    recordCount: 1,
    sampleFields: [],
    topLevelKeys: []
  };
}

function summarizeXml(rawText) {
  const tags = Array.from(String(rawText || "").matchAll(/<([a-zA-Z0-9_:-]+)(?:\s|>)/g)).map((match) => match[1]);
  const uniqueTags = [...new Set(tags.filter((tag) => !tag.startsWith("?") && !tag.startsWith("!")))];
  const topTags = uniqueTags.slice(0, 12);
  const itemTags = topTags.filter((tag) => ["item", "row", "list", "entry", "record", "body"].includes(tag.toLowerCase()));
  return {
    rootType: "xml",
    recordCount: itemTags.length ? Math.max(1, (rawText.match(new RegExp(`<${itemTags[0]}(?:\\s|>)`, "g")) || []).length) : Math.max(1, topTags.length),
    sampleFields: topTags,
    topLevelKeys: topTags
  };
}

function pushStructuredEntries(entries, path, value, depth = 0) {
  if (entries.length >= 160 || depth > 6) return;
  if (Array.isArray(value)) {
    entries.push({
      keyPath: path || "$",
      valueType: "array",
      preview: `length=${value.length}`
    });
    value.slice(0, 8).forEach((item, index) => {
      pushStructuredEntries(entries, `${path}[${index}]`, item, depth + 1);
    });
    return;
  }
  if (value && typeof value === "object") {
    const keys = Object.keys(value);
    entries.push({
      keyPath: path || "$",
      valueType: "object",
      preview: `keys=${keys.length}`
    });
    keys.slice(0, 16).forEach((key) => {
      const nextPath = path ? `${path}.${key}` : key;
      pushStructuredEntries(entries, nextPath, value[key], depth + 1);
    });
    return;
  }
  entries.push({
    keyPath: path || "$",
    valueType: value === null ? "null" : typeof value,
    preview: value === null ? "null" : String(value)
  });
}

function xmlStructuredEntries(rawText) {
  const entries = [];
  const matches = Array.from(String(rawText || "").matchAll(/<([a-zA-Z0-9_:-]+)[^>]*>([^<]{1,200})<\/\1>/g));
  matches.slice(0, 80).forEach((match, index) => {
    entries.push({
      keyPath: `${match[1]}#${index + 1}`,
      valueType: "xml-text",
      preview: match[2].trim()
    });
  });
  return entries;
}

function structuredEntriesFromResponse(rawText, contentType) {
  const format = inferResponseFormat(contentType, rawText);
  if (format === "json") {
    const parsed = safeJsonParse(rawText, null);
    if (parsed === null) return [];
    const entries = [];
    pushStructuredEntries(entries, "", parsed, 0);
    return entries;
  }
  if (format === "xml") {
    return xmlStructuredEntries(rawText);
  }
  return String(rawText || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 80)
    .map((line, index) => ({
      keyPath: `line.${index + 1}`,
      valueType: format,
      preview: line
    }));
}

function analyzeApiResponse(rawText, contentType, httpStatus) {
  const format = inferResponseFormat(contentType, rawText);
  const preview = String(rawText || "").slice(0, 800);
  let summary;
  let warning = "";

  if (format === "json") {
    const parsed = safeJsonParse(rawText, null);
    summary = parsed === null
      ? { rootType: "json-invalid", recordCount: 0, sampleFields: [], topLevelKeys: [] }
      : summarizeStructuredValue(parsed);
    if (parsed === null) warning = "JSON 응답처럼 보이지만 파싱에 실패했습니다.";
  } else if (format === "xml") {
    summary = summarizeXml(rawText);
  } else {
    summary = {
      rootType: format,
      recordCount: 0,
      sampleFields: [],
      topLevelKeys: []
    };
    if (format === "html") warning = "HTML 응답입니다. 공공데이터 상세 페이지 URL을 호출한 상태일 수 있습니다.";
  }

  if (httpStatus && httpStatus >= 400) {
    warning = warning || `HTTP ${httpStatus} 응답입니다. 인증키, 파라미터, 엔드포인트를 확인해야 합니다.`;
  }
  if (!httpStatus && !rawText) {
    warning = warning || "응답 본문이 없거나 네트워크 연결에 실패했습니다.";
  }

  return {
    ...summary,
    format,
    preview,
    warning
  };
}

function ensureDataSource(item) {
  const existing = db.prepare("SELECT id FROM data_sources WHERE title = ? AND link = ? LIMIT 1").get(item.title, item.link || "");
  if (existing?.id) return existing.id;
  const result = db.prepare(`
    INSERT INTO data_sources (title, link, description, provider, source_type, requires_api_key, refresh_cycle)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    item.title,
    item.link || "",
    "공공데이터 OpenAPI 수집 원본",
    item.agencyName || "",
    "openapi",
    1,
    "manual"
  );
  return Number(result.lastInsertRowid);
}

function collectedDatasetsFromDb(top100Datasets) {
  const cacheRows = db.prepare(`
    SELECT
      id,
      dataset_id AS datasetId,
      cache_key AS cacheKey,
      request_url AS requestUrl,
      response_content_type AS contentType,
      http_status AS httpStatus,
      response_json AS responseBody,
      analysis_json AS analysisJson,
      fetched_at AS fetchedAt
    FROM api_cache
    WHERE dataset_id IS NOT NULL AND dataset_id != ''
    ORDER BY fetched_at DESC
  `).all();
  const cacheByDatasetId = new Map(cacheRows.map((row) => [row.datasetId, row]));

  return top100Datasets.map((item) => {
    const datasetId = datasetIdFromTop100(item);
    const cache = cacheByDatasetId.get(datasetId);
    const analysis = safeJsonParse(cache?.analysisJson, {});
    return {
      datasetId,
      title: item.title,
      agencyName: item.agencyName,
      rank: item.rank,
      fetched: Boolean(cache),
      fetchedAt: cache?.fetchedAt ?? "",
      requestUrl: cache?.requestUrl ?? "",
      httpStatus: cache?.httpStatus ?? null,
      format: analysis.format ?? "-",
      rootType: analysis.rootType ?? "-",
      recordCount: analysis.recordCount ?? 0,
      sampleFields: Array.isArray(analysis.sampleFields) ? analysis.sampleFields : [],
      topLevelKeys: Array.isArray(analysis.topLevelKeys) ? analysis.topLevelKeys : [],
      warning: analysis.warning ?? "",
      message: analysis.message ?? "",
      preview: analysis.preview ?? "",
      cacheId: cache?.id ?? null
    };
  });
}

function getDatasetDetailFromDb(datasetId) {
  const cache = db.prepare(`
    SELECT
      dataset_id AS datasetId,
      request_url AS requestUrl,
      response_content_type AS contentType,
      http_status AS httpStatus,
      response_json AS responseBody,
      analysis_json AS analysisJson,
      fetched_at AS fetchedAt
    FROM api_cache
    WHERE dataset_id = ?
    LIMIT 1
  `).get(datasetId);
  if (!cache) return null;

  const top100Item = parseTop100Datasets().find((item) => datasetIdFromTop100(item) === datasetId);
  const analysis = safeJsonParse(cache.analysisJson, {});
  return {
    datasetId,
    title: top100Item?.title ?? datasetId,
    agencyName: top100Item?.agencyName ?? "-",
    requestUrl: cache.requestUrl ?? "",
    httpStatus: cache.httpStatus ?? null,
    fetchedAt: cache.fetchedAt ?? "",
    format: analysis.format ?? inferResponseFormat(cache.contentType, cache.responseBody),
    rootType: analysis.rootType ?? "-",
    recordCount: analysis.recordCount ?? 0,
    sampleFields: Array.isArray(analysis.sampleFields) ? analysis.sampleFields : [],
    topLevelKeys: Array.isArray(analysis.topLevelKeys) ? analysis.topLevelKeys : [],
    warning: analysis.warning ?? "",
    message: analysis.message ?? "",
    preview: analysis.preview ?? String(cache.responseBody ?? "").slice(0, 800),
    structuredEntries: structuredEntriesFromResponse(cache.responseBody ?? "", cache.contentType ?? "")
  };
}

function adminStateFromDb() {
  const top100Datasets = parseTop100Datasets();
  const openApiKeys = db.prepare(`
    SELECT
      id,
      dataset_id AS datasetId,
      site_name AS siteName,
      agency_name AS agencyName,
      key_alias AS keyAlias,
      key_value AS keyValue,
      approval_status AS approvalStatus,
      last_called_at AS lastCall,
      last_result AS lastResult,
      auth_param_name AS authParamName,
      test_url AS testUrl,
      test_params_json AS testParamsJson,
      notes
    FROM api_site_keys
    WHERE dataset_id IS NOT NULL AND dataset_id != ''
    ORDER BY agency_name, site_name
  `).all().map((item) => ({
    ...item,
    saved: Boolean(item.keyValue),
    maskedKey: maskKey(item.keyValue),
    testParams: safeJsonParse(item.testParamsJson, {})
  }));

  const keyByDatasetId = new Map(openApiKeys.map((item) => [item.datasetId, item]));
  const siteKeys = top100Datasets.map((item) => {
    const datasetId = datasetIdFromTop100(item);
    const key = keyByDatasetId.get(datasetId);
    const matchedPreset = matchManualPreset([item.title, item.agencyName, item.link]);
    const preset = matchedPreset?.callbackUrl ? matchedPreset : null;
    const sourceLink = item.link || "";
    const resolvedTestUrl = key?.testUrl || preset?.callbackUrl || sourceLink;
    const resolvedAuthParam = key?.authParamName || preset?.authParamName || "serviceKey";
    const resolvedParams = key?.testParamsJson || (preset?.defaultParams ? JSON.stringify(preset.defaultParams) : "{}");
    return {
      id: key?.id ?? `virtual:${datasetId}`,
      datasetId,
      siteName: item.title,
      apiName: item.title,
      rank: item.rank,
      applyFlag: item.applyFlag,
      applyCount: item.applyCount,
      updatedAt: item.updatedAt,
      sourceLink: item.link,
      agencyName: item.agencyName,
      keyAlias: key?.keyAlias ?? `${datasetId}_key`,
      keyValue: key?.keyValue ?? "",
      saved: Boolean(key?.keyValue),
      maskedKey: maskKey(key?.keyValue),
      approvalStatus: key?.approvalStatus ?? "대기",
      status: key?.keyValue ? "connected" : "unconnected",
      authParamName: resolvedAuthParam,
      testUrl: resolvedTestUrl,
      testParamsJson: resolvedParams,
      lastResult: key?.lastResult ?? "",
      lastCall: key?.lastCall ?? "",
      notes: key?.notes ?? "",
      sourceLink,
      manualPreset: preset ?? null
    };
  });
  const mappings = siteKeys;

  const logs = db.prepare(`
    SELECT
      id,
      site_name AS site,
      dataset_name AS dataset,
      key_alias AS keyAlias,
      result_status AS resultStatus,
      http_status AS httpStatus,
      duration_ms AS durationMs,
      message,
      created_at AS at
    FROM admin_test_logs
    ORDER BY id DESC
    LIMIT 20
  `).all().map((item) => ({
    ...item,
    result: item.resultStatus === "success" ? `성공 (${item.httpStatus ?? "-"})` : `실패 (${item.httpStatus ?? "-"})`,
    sqlite: item.resultStatus === "success" ? "반영 대기" : "미반영",
    nextAction: item.message || "-"
  }));

  const strategy = db.prepare("SELECT setting_value AS value FROM ui_settings WHERE setting_key = ?").get("mapping_strategy")?.value ?? "manual";
  const collectedDatasets = collectedDatasetsFromDb(top100Datasets);

  return { siteKeys, mappings, logs, strategy, top100Datasets, collectedDatasets };
}

function recommendationStateFromDb() {
  const interestAreas = db.prepare(`
    SELECT code, label, usage_count AS usageCount
    FROM interest_areas
    ORDER BY usage_count DESC, label
  `).all();
  const regions = db.prepare(`
    SELECT sido, sigungu, region_label AS regionLabel
    FROM korea_regions
    ORDER BY sido, sigungu
  `).all();
  const profiles = db.prepare(`
    SELECT
      login_id AS loginId,
      full_name AS fullName,
      gender,
      birth_year AS birthYear,
      address,
      phone,
      mobile,
      email,
      desired_region AS desiredRegion,
      interest_area AS interestArea
    FROM user_profiles
    ORDER BY login_id
  `).all().map((profile) => {
    const educations = db.prepare(`
      SELECT
        school_level AS schoolLevel,
        school_name AS schoolName,
        admission_date AS admissionDate,
        graduation_date AS graduationDate,
        major_name AS majorName,
        minor_name AS minorName,
        grade_text AS gradeText,
        is_highest AS isHighest
      FROM education_records
      WHERE login_id = ?
      ORDER BY sort_order, id
    `).all(profile.loginId).map((item) => ({
      ...item,
      isHighest: Boolean(item.isHighest)
    }));

    const certificates = db.prepare(`
      SELECT
        certificate_name AS certificateName,
        acquired_date AS acquiredDate,
        certificate_number AS certificateNumber,
        issuer_name AS issuerName
      FROM user_certificates
      WHERE login_id = ?
      ORDER BY acquired_date DESC, id DESC
    `).all(profile.loginId);

    const employmentHistory = db.prepare(`
      SELECT
        company_name AS companyName,
        employment_start AS employmentStart,
        employment_end AS employmentEnd,
        insurance_acquired_date AS insuranceAcquiredDate,
        insurance_lost_date AS insuranceLostDate,
        employment_status AS employmentStatus,
        position_title AS positionTitle,
        job_type AS jobType,
        wage_text AS wageText,
        main_duties AS mainDuties,
        notes
      FROM employment_history
      WHERE login_id = ?
      ORDER BY COALESCE(employment_end, '9999-12-31') DESC, employment_start DESC, id DESC
    `).all(profile.loginId).map((item) => ({
      ...item,
      employmentPeriod: [item.employmentStart, item.employmentEnd || "현재"].filter(Boolean).join(" ~ "),
      isCurrent: item.employmentStatus === "재직중"
    }));

    return {
      ...profile,
      educations,
      certificates,
      employmentHistory,
      employmentCount: employmentHistory.length
    };
  });

  return {
    interestAreas,
    regions,
    loginIds: profiles.map((item) => item.loginId),
    profiles,
    collectedDatasets: collectedDatasetsFromDb(parseTop100Datasets())
  };
}

async function viewState() {
  const store = await readStore();
  return {
    store,
    admin: adminStateFromDb(),
    recommendation: recommendationStateFromDb()
  };
}

function statusCard(label, value, state) {
  const icon = label === "인증키" ? "KEY" : label === "데이터셋" ? "DB" : label === "SQLite" ? "SQL" : "LOG";
  return `<article class="panel mini"><b>${icon}</b><span>${label}</span><strong>${escapeHtml(value)}</strong><em>${escapeHtml(state)}</em></article>`;
}

function intro(store) {
  const s = store.systemStatus;
  return shell("인트로", "/", `
    <section class="page-head panel slim">
      <div>
        ${screenTag("01", "인트로")}
        <h1>JobA!+</h1>
        <p>공공데이터와 개인 정보를 바탕으로 자격증, 시험일정, 응시자격, 교육과정, 학습계획을 연결하는 로컬 웹앱입니다.</p>
      </div>
    </section>
    <section class="split">
      <article class="panel role">
        <div class="role-head">
          <div class="role-icon admin-icon">A</div>
          <div>
            <h2>관리자</h2>
            <p>공공데이터 OpenAPI별 인증키, 호출 설정, 수집 상태와 저장 데이터를 관리합니다.</p>
          </div>
        </div>
        <ul>
          <li><span>01</span> 공공데이터 OpenAPI 인증키 설정</li>
          <li><span>02</span> 실제 API 호출 테스트 및 데이터 저장</li>
          <li><span>03</span> 수집 로그, 정규화 오류, 저장 데이터 관리</li>
        </ul>
        <a class="button" href="/admin">관리자 시작</a>
      </article>
      <article class="panel role">
        <div class="role-head">
          <div class="role-icon user-icon">U</div>
          <div>
            <h2>사용자</h2>
            <p>개인정보, 학력, 자격증, 경력사항을 바탕으로 준비할 자격증과 시험일정, 학습계획을 추천받습니다.</p>
          </div>
        </div>
        <ul>
          <li><span>01</span> 로그인 ID 기반 개인 정보 요약 확인</li>
          <li><span>02</span> AI 분석 추천 결과와 추천 근거 확인</li>
          <li><span>03</span> 시험일정, 응시자격, 학습계획까지 한 흐름으로 확인</li>
        </ul>
        <a class="button" href="/recommendations">사용자 시작</a>
      </article>
    </section>
    <section class="status-grid">
      ${statusCard("인증키", `${s.apiKeys.saved} / ${s.apiKeys.total}`, "로컬 저장")}
      ${statusCard("데이터셋", `${s.datasets.done} / ${s.datasets.total}`, "준비 상태")}
      ${statusCard("SQLite", "jobaplus.sqlite", "연결됨")}
      ${statusCard("최근 수집", s.lastCollectedAt, "로그 기준")}
    </section>
  `);
}

function datasetCard(item) {
  const tone = item.status === "완료" ? "ok" : item.status === "오류" ? "bad" : "warn";
  return `<article class="tile"><div class="row"><strong>${escapeHtml(item.name)}</strong>${badge(item.status, tone)}</div><span>${item.count} / ${item.target}건</span>${progressBar((item.count / item.target) * 100)}</article>`;
}

function keyTableRows(siteKeys) {
  const groups = new Map();
  for (const key of siteKeys) {
    const agency = key.agencyName || "-";
    if (!groups.has(agency)) groups.set(agency, []);
    groups.get(agency).push(key);
  }

  return Array.from(groups.entries()).map(([agency, items]) =>
    items.map((key, index) => `
      <tr>
        ${index === 0 ? `<td rowspan="${items.length}" class="agency-group">${escapeHtml(agency)}</td>` : ""}
        <td><a class="text-link" href="${escapeHtml(key.sourceLink || "#")}" target="_blank" rel="noreferrer">${escapeHtml(key.apiName)}</a></td>
        <td>${badge(key.saved ? "저장" : "미저장", key.saved ? "ok" : "bad")}</td>
        <td>${escapeHtml(key.keyAlias)}</td>
        <td>${escapeHtml(key.maskedKey)}</td>
        <td>${escapeHtml(key.authParamName || "serviceKey")}</td>
        <td class="break-all">${escapeHtml(key.testUrl || "-")}</td>
        <td class="break-all">${escapeHtml(key.testParamsJson || "{}")}</td>
        <td>${escapeHtml(key.lastResult || "-")}</td>
        <td>${escapeHtml(key.lastCall || "-")}</td>
        <td class="actions-cell">
          <button class="ghost compact" data-action="collect-key" data-key-id="${key.id}">데이터 저장</button>
          <button class="ghost compact" data-action="api-test-key" data-key-id="${key.id}">API 호출테스트</button>
          <button class="ghost compact" data-action="key-edit" data-key-id="${key.id}">설정</button>
          <button class="ghost compact danger" data-action="key-delete" data-key-id="${key.id}">초기화</button>
        </td>
      </tr>
    `).join("")
  ).join("");
}

function top100Rows(items) {
  return items.map((item) => `
    <tr>
      <td>${item.rank}</td>
      <td>${escapeHtml(item.title)}</td>
      <td><a class="text-link" href="${escapeHtml(item.link)}" target="_blank" rel="noreferrer">${escapeHtml(item.agencyName)}</a></td>
      <td>${escapeHtml(item.applyFlag)}</td>
      <td>${item.applyCount}</td>
      <td>${escapeHtml(item.updatedAt)}</td>
    </tr>
  `).join("");
}

function mappingRows(mappings) {
  return mappings.map((mapping) => `
    <tr>
      <td>${mapping.rank}</td>
      <td><a class="text-link" href="${escapeHtml(mapping.sourceLink || "#")}" target="_blank" rel="noreferrer">${escapeHtml(mapping.apiName)}</a></td>
      <td>${escapeHtml(mapping.agencyName || "-")}</td>
      <td>${escapeHtml(mapping.siteName || "-")}</td>
      <td>${escapeHtml(mapping.keyAlias || "-")}</td>
      <td>${badge(mapping.status === "connected" ? "연결" : "미연결", mapping.status === "connected" ? "ok" : "warn")}</td>
    </tr>
  `).join("");
}
function callSettingRows(mappings) {
  return mappings.map((mapping) => `
    <tr>
      <td>${escapeHtml(mapping.apiName)}</td>
      <td>${escapeHtml(mapping.siteName || "-")}</td>
      <td>${escapeHtml(mapping.keyAlias || "-")}</td>
      <td>${escapeHtml(mapping.authParamName || "serviceKey")}</td>
      <td class="break-all">${escapeHtml(mapping.testUrl || "-")}</td>
      <td class="break-all">${escapeHtml(mapping.testParamsJson || "{}")}</td>
      <td>${escapeHtml(mapping.lastResult || "-")}</td>
      <td><button class="ghost compact" data-action="api-test-row" data-mapping-id="${mapping.id}">테스트</button></td>
    </tr>
  `).join("");
}

function logRows(logs) {
  return logs.map((log) => `
    <tr>
      <td>${escapeHtml(log.site)}</td>
      <td>${escapeHtml(log.dataset)}</td>
      <td>${escapeHtml(log.keyAlias || "-")}</td>
      <td>${badge(log.result, log.resultStatus === "success" ? "ok" : "bad")}</td>
      <td>${escapeHtml(log.durationMs ? `${log.durationMs} ms` : "-")}</td>
      <td>${escapeHtml(log.nextAction)}</td>
      <td>${escapeHtml(log.at)}</td>
    </tr>
  `).join("");
}

function collectionSummaryCards(items) {
  const fetched = items.filter((item) => item.fetched).length;
  const jsonCount = items.filter((item) => item.format === "json").length;
  const xmlCount = items.filter((item) => item.format === "xml").length;
  const issueCount = items.filter((item) => item.warning || (item.httpStatus && item.httpStatus >= 400)).length;
  return `
    <div class="cards cards-two">
      <article class="panel mini"><b>API</b><span>저장 완료</span><strong>${fetched} / ${items.length}</strong><em>수집된 OpenAPI</em></article>
      <article class="panel mini"><b>JSON</b><span>구조형 응답</span><strong>${jsonCount}</strong><em>파싱 가능</em></article>
      <article class="panel mini"><b>XML</b><span>XML 응답</span><strong>${xmlCount}</strong><em>태그 분석</em></article>
      <article class="panel mini"><b>WARN</b><span>확인 필요</span><strong>${issueCount}</strong><em>엔드포인트/인증 점검</em></article>
    </div>
  `;
}

function collectedDatasetRows(items) {
  return items.filter((item) => item.fetched).map((item) => `
    <tr>
      <td>${escapeHtml(item.agencyName)}</td>
      <td>${escapeHtml(item.title)}</td>
      <td>${badge(item.format || "-", item.format === "json" ? "ok" : item.format === "xml" ? "warn" : "bad")}</td>
      <td>${item.httpStatus ?? "-"}</td>
      <td>${item.recordCount}</td>
      <td>${escapeHtml(item.sampleFields.slice(0, 5).join(", ") || "-")}</td>
      <td>${escapeHtml(item.fetchedAt || "-")}</td>
      <td class="actions-cell">
        <button class="ghost compact" data-action="dataset-detail" data-dataset-id="${escapeHtml(item.datasetId)}">분석 보기</button>
      </td>
    </tr>
  `).join("") || `<tr><td colspan="8" class="muted">아직 저장된 OpenAPI 데이터가 없습니다. 데이터셋 구성에서 실제 수집을 실행하세요.</td></tr>`;
}

function renderAdmin(state, store) {
  const done = Math.round((store.datasetProgress.filter((item) => item.status === "완료").length / store.datasetProgress.length) * 100);
  const failedLogs = state.logs.filter((log) => log.resultStatus !== "success");
  const adminBootstrap = JSON.stringify({
    siteKeys: state.siteKeys,
    mappings: state.mappings,
    strategy: state.strategy,
    top100Datasets: state.top100Datasets,
    collectedDatasets: state.collectedDatasets
  }).replaceAll("<", "\\u003c");

  return shell("관리자", "/admin", `
    <section class="page-head panel slim">
      <div>
        ${screenTag("02", "관리자")}
        <h1>관리자</h1>
        <p>공공데이터 OpenAPI별 인증키, 호출 설정, 테스트 이력을 관리합니다.</p>
      </div>
      <div class="badges">${badge(`인증키 ${state.siteKeys.filter((item) => item.saved).length}개 저장`, "ok")}${badge("SQLite 연결", "ok")}</div>
    </section>
    <section class="admin-grid one-panel">
      <aside class="panel side-menu">
        <button class="menu-item active" data-action="admin-section" data-section="datasets">데이터셋</button>
        <button class="menu-item" data-action="admin-section" data-section="dataset-config">데이터셋 구성</button>
        <button class="menu-item" data-action="admin-section" data-section="logs">수집 로그</button>
        <button class="menu-item" data-action="admin-section" data-section="errors">정규화 오류</button>
        <button class="menu-item" data-action="admin-section" data-section="matching">매칭 사전</button>
      </aside>
      <section class="stack admin-content">
        <article class="panel admin-section is-visible" data-section="datasets">
          ${screenTag("02-01", "데이터셋")}
          <div class="row"><h2>데이터 구성 진행률</h2><strong>${done}%</strong></div>
          ${progressBar(done)}
          <div class="cards">${store.datasetProgress.map(datasetCard).join("")}</div>
          <div class="subpanel">
            <div class="row">
              <div><h2>저장된 OpenAPI 데이터 요약</h2><p class="muted">실제 호출 후 SQLite에 저장된 응답을 형식, 레코드 수, 샘플 필드 기준으로 구조화해서 보여줍니다.</p></div>
            </div>
            ${collectionSummaryCards(state.collectedDatasets)}
          </div>
          <div class="subpanel">
            <div class="row">
              <div><h2>저장된 데이터셋 목록</h2><p class="muted">데이터셋 구성에서 수집한 OpenAPI 데이터만 표시됩니다.</p></div>
            </div>
            <table>
              <thead><tr><th>기관</th><th>공공데이터 OpenAPI</th><th>형식</th><th>HTTP 상태</th><th>레코드 수</th><th>샘플 필드</th><th>마지막 저장</th><th>액션</th></tr></thead>
              <tbody>${collectedDatasetRows(state.collectedDatasets)}</tbody>
            </table>
          </div>
        </article>

        <article class="panel admin-section" data-section="dataset-config">
          ${screenTag("02-02", "데이터셋 구성")}
          <div class="row">
            <div><h2>공공데이터 OpenAPI별 인증키 관리</h2><p class="muted">공공데이터 상위100 기준 목록의 OpenAPI마다 인증키, 호출 설정, 연결 테스트를 각각 저장하고 관리합니다.</p></div>
            <div class="button-row">
              <button data-action="collect-all">데이터 저장</button>
              <button class="ghost" data-action="api-test-all">API 호출 테스트</button>
            </div>
          </div>
          <table>
            <thead><tr><th>기관</th><th>공공데이터 OpenAPI</th><th>저장 상태</th><th>키 별칭</th><th>키 값</th><th>인증 파라미터</th><th>테스트 URL</th><th>테스트 파라미터</th><th>마지막 결과</th><th>마지막 호출</th><th>액션</th></tr></thead>
            <tbody>${keyTableRows(state.siteKeys)}</tbody>
          </table>
          <div class="subpanel">
            <div class="row">
              <div><h2>공공데이터 상위100 기준 목록</h2><p class="muted">기관 링크를 누르면 공공데이터포털 상세 페이지로 이동합니다. 각 OpenAPI의 인증키 설정은 위 표에서 직접 관리합니다.</p></div>
            </div>
            <table>
              <thead><tr><th>순위</th><th>데이터셋 제목</th><th>기관 / 인증키 요청 링크</th><th>활용신청</th><th>활용신청 수</th><th>수정일</th></tr></thead>
              <tbody>${top100Rows(state.top100Datasets)}</tbody>
            </table>
          </div>
        </article>
        <article class="panel admin-section" data-section="logs">
          ${screenTag("02-03", "수집 로그")}
          <div class="row"><h2>수집 / 테스트 로그</h2><button data-action="refresh">전체 새로고침</button></div>
          <table>
            <thead><tr><th>사이트</th><th>데이터셋</th><th>사용 키</th><th>결과</th><th>응답 시간</th><th>다음 조치</th><th>시각</th></tr></thead>
            <tbody>${logRows(state.logs)}</tbody>
          </table>
        </article>

        <article class="panel admin-section" data-section="errors">
          ${screenTag("02-04", "정규화 오류")}
          <div class="row"><h2>정규화 오류 / 호출 실패</h2><span class="muted">${failedLogs.length}건</span></div>
          ${failedLogs.length ? `
            <table>
              <thead><tr><th>사이트</th><th>데이터셋</th><th>결과</th><th>조치</th><th>시각</th></tr></thead>
              <tbody>${failedLogs.map((log) => `<tr><td>${escapeHtml(log.site)}</td><td>${escapeHtml(log.dataset)}</td><td>${badge(log.result, "bad")}</td><td>${escapeHtml(log.nextAction)}</td><td>${escapeHtml(log.at)}</td></tr>`).join("")}</tbody>
            </table>
          ` : `<p class="muted">현재 기록된 실패 로그가 없습니다.</p>`}
        </article>

        <article class="panel admin-section" data-section="matching">
          ${screenTag("02-05", "매칭 사전")}
          <div class="row"><h2>매칭 / 연결 전략</h2><button data-action="mapping-edit">전략 선택</button></div>
          <div class="strategy-grid">
            <article class="tile ${state.strategy === "manual" ? "is-selected" : ""}">
              <strong>수동 매핑</strong>
              <p>데이터셋별로 사이트 키를 명시적으로 지정합니다. 현재 기본 방식입니다.</p>
            </article>
            <article class="tile ${state.strategy === "site-first" ? "is-selected" : ""}">
              <strong>사이트 우선 자동 매핑</strong>
              <p>같은 기관 또는 사이트 계열 API는 동일한 키를 우선 연결합니다.</p>
            </article>
            <article class="tile ${state.strategy === "category" ? "is-selected" : ""}">
              <strong>카테고리 자동 매핑</strong>
              <p>시험, 교육, 고용 카테고리별로 기본 키를 연결합니다.</p>
            </article>
          </div>
          <article class="panel danger-zone inner-panel">
            <h2>데이터 초기화</h2>
            <p>로컬 DB에 저장된 캐시, 파생 프로필, 추천 관련 데이터를 실제로 초기화합니다.</p>
            <div class="button-row">
              <button data-action="reset">초기화</button>
              <button data-action="reset-recollect">초기화 후 재수집</button>
            </div>
            <small>인증키는 기본 초기화 대상에서 제외할 수 있습니다.</small>
          </article>
        </article>
      </section>
    </section>

    <div class="modal-root" id="modal-root"></div>
  `, `window.__ADMIN_STATE__=${adminBootstrap};`);
}

function summaryField(label, value) {
  return `<article class="info"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value || "-")}</strong></article>`;
}

function educationSection(item) {
  return `
    <section class="summary-card">
      <div class="row">
        <strong>${escapeHtml(item.schoolLevel)}</strong>
        ${item.isHighest ? badge("최종학력", "ok") : badge("학력", "warn")}
      </div>
      <div class="summary-grid">
        ${summaryField("학교명", item.schoolName)}
        ${summaryField("입학일", item.admissionDate)}
        ${summaryField("졸업일", item.graduationDate)}
        ${summaryField("학력/학점", item.gradeText)}
        ${summaryField("학과", item.majorName || "-")}
        ${summaryField("부전공", item.minorName || "-")}
      </div>
    </section>
  `;
}

function certificateSection(item) {
  return `
    <section class="summary-card">
      <div class="row">
        <strong>${escapeHtml(item.certificateName)}</strong>
        ${badge(item.issuerName || "-", "ok")}
      </div>
      <div class="summary-grid">
        ${summaryField("자격증명", item.certificateName)}
        ${summaryField("취득일자", item.acquiredDate)}
        ${summaryField("자격번호", item.certificateNumber)}
        ${summaryField("발급기관", item.issuerName)}
      </div>
    </section>
  `;
}

function employmentSummaryRows(items) {
  return items.map((item) => `
    <tr>
      <td>${escapeHtml(item.companyName)}</td>
      <td>${escapeHtml(item.employmentPeriod)}</td>
      <td>${escapeHtml(item.insuranceAcquiredDate || "-")}</td>
      <td>${escapeHtml(item.insuranceLostDate || "-")}</td>
      <td>${badge(item.employmentStatus || "-", item.isCurrent ? "ok" : "warn")}</td>
    </tr>
  `).join("") || `<tr><td colspan="5" class="muted">고용보험 가입 이력 기반 경력 정보가 없습니다.</td></tr>`;
}

function capabilityCards(items) {
  return items.map((item) => `
    <section class="summary-card">
      <div class="row">
        <strong>${escapeHtml(item.companyName)}</strong>
        ${badge(item.positionTitle || "-", item.isCurrent ? "ok" : "warn")}
      </div>
      <div class="summary-grid">
        ${summaryField("회사명", item.companyName)}
        ${summaryField("재직기간", item.employmentPeriod)}
        ${summaryField("직급/직책", item.positionTitle)}
        ${summaryField("재직여부", item.employmentStatus)}
        ${summaryField("직종", item.jobType)}
        ${summaryField("임금", item.wageText)}
      </div>
      <div class="test-result-message"><span>주요 직무</span><pre>${escapeHtml(item.mainDuties || "-")}</pre></div>
      <div class="test-result-message"><span>기타 사항</span><pre>${escapeHtml(item.notes || "-")}</pre></div>
    </section>
  `).join("") || `<p class="muted">보유역량 분석용 경력 카드가 아직 없습니다.</p>`;
}

function profileSummaryHtml(profile) {
  if (!profile) {
    return `
      <div class="summary-empty">
        <p class="muted">로그인 ID를 입력하면 개인정보, 학력, 자격증, 경력사항을 불러옵니다.</p>
      </div>
    `;
  }
  const personalTopGrid = `
    <div class="summary-grid summary-grid-3 compact-grid">
      ${summaryField("성명", profile.fullName)}
      ${summaryField("성별", profile.gender)}
      ${summaryField("출생년도", profile.birthYear)}
    </div>
  `;
  const personalBottomGrid = `
    <div class="summary-grid compact-grid">
      ${summaryField("주소", profile.address)}
      ${summaryField("연락처", `${profile.phone || "-"} / ${profile.mobile || "-"}`)}
      ${summaryField("이메일", profile.email)}
      ${summaryField("희망지역", profile.desiredRegion)}
    </div>
  `;
  return `
    <section class="stack">
      <details class="fold-panel" open>
        <summary><span>인적 사항</span><div class="button-row">${badge(profile.interestArea || "-", "ok")}${badge(`ID ${profile.loginId}`, "warn")}</div></summary>
        <p class="muted">로그인 ID ${escapeHtml(profile.loginId)} 기준 개인정보 연동 결과</p>
        ${personalTopGrid}
        ${personalBottomGrid}
      </details>
      <details class="fold-panel" open>
        <summary><span>학력 정보</span>${badge(`${profile.educations.length}건`, "warn")}</summary>
        <div class="stack">${profile.educations.map(educationSection).join("")}</div>
      </details>
      <details class="fold-panel" open>
        <summary><span>자격증 정보</span>${badge(`${profile.certificates.length}건`, "ok")}</summary>
        <div class="stack">${profile.certificates.map(certificateSection).join("")}</div>
      </details>
      <details class="fold-panel" open>
        <summary><span>경력 사항</span>${badge(`고용보험 이력 ${profile.employmentCount}건`, "ok")}</summary>
        <table>
          <thead><tr><th>회사명</th><th>근무기간</th><th>취득일</th><th>상실일</th><th>재직 상태</th></tr></thead>
          <tbody>${employmentSummaryRows(profile.employmentHistory)}</tbody>
        </table>
        <div class="stack">${capabilityCards(profile.employmentHistory)}</div>
      </details>
    </section>
  `;
}

function buildResumeDraft(profile) {
  if (!profile) {
    return {
      name: "",
      birthYear: "",
      contact: "",
      email: "",
      address: "",
      educationText: "",
      certificateText: "",
      careerText: "",
      coverLetter: ""
    };
  }
  const highestEducation = [...profile.educations].reverse().find((item) => item.isHighest) || profile.educations.at(-1);
  const educationText = profile.educations.map((item) =>
    `${item.schoolLevel} | ${item.schoolName} | ${item.admissionDate || "-"} ~ ${item.graduationDate || "-"}${item.majorName ? ` | ${item.majorName}` : ""}${item.minorName ? ` | 부전공 ${item.minorName}` : ""}${item.gradeText ? ` | ${item.gradeText}` : ""}`
  ).join("\n");
  const certificateText = profile.certificates.map((item) =>
    `${item.certificateName} | 취득일 ${item.acquiredDate || "-"} | 자격번호 ${item.certificateNumber || "-"} | 발급기관 ${item.issuerName || "-"}`
  ).join("\n");
  const careerText = profile.employmentHistory.map((item) =>
    `${item.companyName} | ${item.employmentPeriod} | ${item.positionTitle || "-"} | ${item.jobType || "-"} | ${item.mainDuties || "-"}`
  ).join("\n");
  const majorText = highestEducation?.majorName ? `${highestEducation.majorName}${highestEducation.minorName ? ` / 부전공 ${highestEducation.minorName}` : ""}` : "직무 관련 학습 경험";
  const topCertificates = profile.certificates.slice(0, 2).map((item) => item.certificateName).join(", ");
  const currentCareer = profile.employmentHistory[0];
  return {
    name: profile.fullName,
    birthYear: profile.birthYear,
    contact: `${profile.phone || "-"} / ${profile.mobile || "-"}`,
    email: profile.email,
    address: profile.address,
    educationText,
    certificateText,
    careerText,
    coverLetter: `${profile.fullName}입니다. ${majorText}을 중심으로 역량을 쌓아 왔고${topCertificates ? `, ${topCertificates} 자격을 갖추고` : ""} ${currentCareer ? `${currentCareer.companyName}에서 ${currentCareer.mainDuties || currentCareer.jobType || "실무 경험"}을 수행하며` : "현장 경험을 바탕으로"} 정확한 업무 처리와 꾸준한 실행력을 길렀습니다. 새로운 교육과 취업 기회에서도 빠르게 적응하며 성과를 내겠습니다.`
  };
}

function buildEducationApplicationDraft(profile, selectedTitle = "공공데이터 기반 직무역량 향상 과정") {
  return {
    applicantName: profile?.fullName || "",
    mobile: profile?.mobile || "",
    email: profile?.email || "",
    desiredRegion: profile?.desiredRegion || "",
    highestEducation: profile?.educations?.find((item) => item.isHighest)?.schoolName || profile?.educations?.at(-1)?.schoolName || "",
    courseTitle: selectedTitle,
    learningGoal: `${profile?.interestArea || "관심 직무"} 분야 취업 연계를 위해 직무 이해와 실습 경험을 강화하고자 합니다.`,
    priorExperience: profile?.employmentHistory?.[0]?.mainDuties || "관련 직무 경험을 정리 중입니다.",
    supportMemo: "목업 신청 데이터입니다. 실제 외부 신청 연동 전까지 로컬 저장 및 검토용으로 사용합니다."
  };
}

function buildResumeKeywords(profile) {
  const keywords = new Set();
  if (profile?.interestArea) keywords.add(profile.interestArea);
  (profile?.certificates || []).slice(0, 3).forEach((item) => keywords.add(item.certificateName));
  (profile?.employmentHistory || []).slice(0, 3).forEach((item) => {
    if (item.jobType) keywords.add(item.jobType);
    if (item.positionTitle) keywords.add(item.positionTitle);
  });
  (profile?.educations || []).slice(-2).forEach((item) => {
    if (item.majorName) keywords.add(item.majorName);
    if (item.minorName) keywords.add(item.minorName);
  });
  return Array.from(keywords).slice(0, 10);
}

function recommendations(store, recommendation) {
  const recs = store.recommendations;
  const firstProfile = recommendation.profiles[0] || null;
  const bootstrap = JSON.stringify(recommendation).replaceAll("<", "\\u003c");
  return shell("사용자추천", "/recommendations", `
    <section class="page-head panel slim"><div>${screenTag("03", "사용자추천")}<h1>사용자추천</h1><p>개인 정보와 공공 API 데이터를 바탕으로 추천을 실행합니다.</p></div></section>
    <section class="user-grid">
      <aside class="panel form-panel">
        ${screenTag("03-01", "입력")}
        <h2>입력</h2>
        <label>나의 로그인 ID
          <input id="login-id-input" list="login-id-list" value="${escapeHtml(firstProfile?.loginId || "")}" placeholder="예: joba01" />
          <datalist id="login-id-list">${recommendation.loginIds.map((item) => `<option value="${escapeHtml(item)}"></option>`).join("")}</datalist>
        </label>
        <label>관심 영역
          <select id="interest-area-select">
            ${recommendation.interestAreas.map((item) => `<option value="${escapeHtml(item.label)}" ${item.label === firstProfile?.interestArea ? "selected" : ""}>${escapeHtml(item.label)} (${item.usageCount})</option>`).join("")}
          </select>
        </label>
        <label>취업가능일<input type="date" value="2026-06-15" /></label>
        <label>희망지역
          <select id="desired-region-select">
            ${recommendation.regions.map((item) => `<option value="${escapeHtml(item.regionLabel)}" ${item.regionLabel === firstProfile?.desiredRegion ? "selected" : ""}>${escapeHtml(item.regionLabel)}</option>`).join("")}
          </select>
        </label>
        <button class="ghost" data-action="mock-profile">목업 데이터로 테스트</button>
      </aside>
      <section class="stack">
        <article class="panel">
          ${screenTag("03-02", "개인 정보 요약")}
          <div class="row">
            <div><h2>개인 정보 요약</h2><p class="muted">로그인 ID를 기준으로 인적 사항, 학력, 자격증, 고용보험 가입 이력을 표시합니다.</p></div>
            <div class="button-row">${badge("외부 연동/목업 겸용", "warn")}<button data-action="recommend">추천 실행</button></div>
          </div>
          <div id="profile-summary-root">${profileSummaryHtml(firstProfile)}</div>
        </article>
        <article class="panel">
          ${screenTag("03-03", "추천 결과")}
          <div class="row">
            <div><h2>추천 결과</h2><p id="recommendation-context" class="muted">${escapeHtml(firstProfile ? `${firstProfile.fullName} / ${firstProfile.interestArea} / ${firstProfile.desiredRegion} 기준 추천 대기 중` : "추천 실행 전")}</p></div>
            ${badge("자격증 / 시험일정 / 응시자격 / 학습계획", "ok")}
          </div>
          <div id="recommendation-summary-root" class="stack">
            <section class="summary-card">
              <div class="row"><strong>추천 실행 전 상태</strong>${badge("대기", "warn")}</div>
              <p class="muted">추천 실행 버튼을 누르면 AI 분석 팝업에서 학력, 자격증, 경력, 관심영역 기준으로 자격증 추천과 시험일정, 응시자격, 학습계획 흐름을 생성합니다.</p>
            </section>
          </div>
        </article>
      </section>
    </section>
  `, `window.__RECOMMENDATION_STATE__=${bootstrap};`);
}

function apply(store, recommendation, url) {
  const type = url.searchParams.get("type") || "job";
  const profileLogin = url.searchParams.get("profile") || recommendation.profiles[0]?.loginId || "";
  const selectedTitle = url.searchParams.get("title") || (type === "education" ? "공공데이터 기반 직무역량 향상 과정" : "데이터 기반 취업 연계 포지션");
  const profile = recommendation.profiles.find((item) => item.loginId === profileLogin) || recommendation.profiles[0] || null;
  const resumeDraft = buildResumeDraft(profile);
  const educationDraft = buildEducationApplicationDraft(profile, selectedTitle);
  const resumeKeywords = buildResumeKeywords(profile);
  const bootstrap = JSON.stringify({
    type,
    profileLogin,
    selectedTitle,
    resumeDraft,
    educationDraft
  }).replaceAll("<", "\\u003c");

  if (type === "education") {
    return shell("교육 신청", "/apply", `
      <section class="page-head panel slim"><div>${screenTag("04", "신청/이력서")}<h1>교육 신청</h1><p>교육 신청 사이트를 참고한 목업 신청 화면입니다. 실제 외부 신청 연동 전까지 로컬 저장 및 검토용으로 사용합니다.</p></div></section>
      <section class="apply-grid apply-grid-education">
        <aside class="panel">
          ${screenTag("04-01", "선택 항목 요약")}
          <h2>선택 항목 요약</h2>
          <div class="summary-grid compact-grid">
            ${summaryField("교육과정", selectedTitle)}
            ${summaryField("신청자", profile?.fullName || "-")}
            ${summaryField("희망지역", profile?.desiredRegion || "-")}
            ${summaryField("관심영역", profile?.interestArea || "-")}
          </div>
          <button data-action="document-refresh">신청서 갱신</button>
        </aside>
        <section class="panel resume">
          ${screenTag("04-02", "이력서 초안")}
          <h2>교육 신청서</h2>
          <div class="resume-form">
            <label>교육과정명<input id="education-course-title" value="${escapeHtml(educationDraft.courseTitle)}" /></label>
            <label>성명<input id="education-applicant-name" value="${escapeHtml(educationDraft.applicantName)}" /></label>
            <label>휴대전화<input id="education-mobile" value="${escapeHtml(educationDraft.mobile)}" /></label>
            <label>이메일<input id="education-email" value="${escapeHtml(educationDraft.email)}" /></label>
            <label>희망지역<input id="education-region" value="${escapeHtml(educationDraft.desiredRegion)}" /></label>
            <label>최종학력<input id="education-highest" value="${escapeHtml(educationDraft.highestEducation)}" /></label>
            <label>학습 목표<textarea id="education-goal">${escapeHtml(educationDraft.learningGoal)}</textarea></label>
            <label>관련 경험<textarea id="education-experience">${escapeHtml(educationDraft.priorExperience)}</textarea></label>
            <label>신청 메모<textarea id="education-memo">${escapeHtml(educationDraft.supportMemo)}</textarea></label>
          </div>
        </section>
        <aside class="panel chatbot">
          ${screenTag("04-03", "AI 챗봇")}
          <h2>AI 챗봇</h2>
          <div class="chat"><p><strong>AI</strong> 교육 신청 목적과 기대 효과를 자연스럽게 정리합니다.</p></div>
          <textarea id="ai-extra-input" placeholder="추가로 반영할 내용을 입력하세요"></textarea>
          <button data-action="generate-paragraph">신청 사유 문장 생성</button>
        </aside>
      </section>
      <div class="actionbar"><span>${screenTag("04-04", "하단 액션바")} 교육 신청 데이터 저장</span><button type="button" data-action="preview-education">미리보기</button><button type="button" data-action="save-education">저장</button><button type="button" data-action="submit-ready">신청 준비 완료</button></div>
    `, `window.__APPLY_STATE__=${bootstrap};`);
  }

  return shell("취업 신청/이력서", "/apply", `
    <section class="page-head panel slim"><div>${screenTag("04", "신청/이력서")}<h1>취업 신청 / 이력서</h1><p>지원 기관 정보 확인, 이력서 편집, 자기소개서 생성, 미리보기와 저장까지 진행할 수 있습니다.</p></div></section>
    <section class="apply-grid">
      <aside class="panel">
        ${screenTag("04-01", "선택 항목 요약")}
        <h2>선택 항목 요약</h2>
        <div class="summary-grid compact-grid">
          ${summaryField("지원 포지션", selectedTitle)}
          ${summaryField("지원자", profile?.fullName || "-")}
          ${summaryField("희망지역", profile?.desiredRegion || "-")}
          ${summaryField("관심영역", profile?.interestArea || "-")}
        </div>
        <section class="summary-card">
          <div class="row"><strong>채용 기관 정보</strong>${badge("목업", "warn")}</div>
          <div class="summary-grid compact-grid">
            ${summaryField("기관명", "공공데이터 연계 채용센터")}
            ${summaryField("근무지", profile?.desiredRegion || "서울특별시 마포구")}
            ${summaryField("모집직무", selectedTitle)}
            ${summaryField("지원상태", "서류 준비 중")}
          </div>
        </section>
      </aside>
      <section class="panel resume">
        ${screenTag("04-02", "이력서 초안")}
        <div class="resume-document">
          <div class="resume-doc-head">
            <label class="resume-subject-field">
              <span class="sr-only">이력서 제목</span>
              <input id="resume-subject" value="${escapeHtml(selectedTitle)}" />
            </label>
          </div>

          <section class="resume-profile-card">
            <div class="resume-profile-photo">PHOTO</div>
            <div class="resume-profile-main">
              <div class="resume-name-row">
                <label><span>성명</span><input id="resume-name" value="${escapeHtml(resumeDraft.name)}" /></label>
                <label><span>성별</span><input id="resume-gender" value="${escapeHtml(profile?.gender || "")}" /></label>
                <label><span>출생년도</span><input id="resume-birth-year" value="${escapeHtml(resumeDraft.birthYear)}" /></label>
              </div>
              <div class="resume-contact-grid">
                <label><span>연락처</span><input id="resume-contact" value="${escapeHtml(resumeDraft.contact)}" /></label>
                <label><span>이메일</span><input id="resume-email" value="${escapeHtml(resumeDraft.email)}" /></label>
                <label class="span-2"><span>주소</span><input id="resume-address" value="${escapeHtml(resumeDraft.address)}" /></label>
              </div>
            </div>
          </section>

          <section class="resume-summary-grid">
            <article class="resume-summary-item">
              <div class="header">학력</div>
              <div class="description">${escapeHtml(profile?.educations?.find((item) => item.isHighest)?.schoolName || profile?.educations?.at(-1)?.schoolName || "-")}</div>
              <div class="options">
                <div class="option">${escapeHtml(profile?.educations?.find((item) => item.isHighest)?.majorName || "-")}</div>
                <div class="option">${escapeHtml(profile?.educations?.find((item) => item.isHighest)?.gradeText || "-")}</div>
              </div>
            </article>
            <article class="resume-summary-item">
              <div class="header">경력</div>
              <div class="description">${escapeHtml(profile?.employmentHistory?.[0]?.companyName || "-")}</div>
              <div class="options">
                <div class="option">${escapeHtml(profile?.employmentHistory?.[0]?.employmentStatus || "-")}</div>
                <div class="option">총 ${escapeHtml(String(profile?.employmentHistory?.length || 0))}건</div>
              </div>
            </article>
            <article class="resume-summary-item">
              <div class="header">자격증</div>
              <div class="description">${escapeHtml(profile?.certificates?.[0]?.certificateName || "-")}</div>
              <div class="options">
                <div class="option">${escapeHtml(profile?.certificates?.[1]?.certificateName || "-")}</div>
                <div class="option">${escapeHtml(profile?.certificates?.length ? `총 ${profile.certificates.length}건` : "-")}</div>
              </div>
            </article>
            <article class="resume-summary-item">
              <div class="header">희망근무조건</div>
              <div class="description">${escapeHtml(profile?.desiredRegion || "-")}</div>
              <div class="options">
                <div class="option">${escapeHtml(profile?.interestArea || "-")}</div>
                <div class="option">서류 준비 중</div>
              </div>
            </article>
          </section>

          <section class="resume-keyword-block">
            <div class="resume-section-title">핵심 역량 키워드</div>
            <div class="resume-keywords">
              ${resumeKeywords.map((item) => `<span class="resume-keyword">${escapeHtml(item)}</span>`).join("")}
            </div>
          </section>

          <section class="resume-section">
            <h3 class="resume-section-title">학력</h3>
            <div class="resume-timeline">
              ${(profile?.educations || []).map((item, index) => `
                <article class="resume-timeline-item">
                  <div class="resume-timeline-date">
                    <input id="resume-education-term-${index}" value="${escapeHtml(`${item.admissionDate || "-"} ~ ${item.graduationDate || "-"}`)}" />
                    <input id="resume-education-status-${index}" value="${escapeHtml(item.isHighest ? "최종학력" : "학력")}" />
                  </div>
                  <div class="resume-timeline-content">
                    <label><span>학교명</span><input id="resume-education-school-${index}" value="${escapeHtml(item.schoolName)}" /></label>
                    <label><span>전공/부전공</span><input id="resume-education-major-${index}" value="${escapeHtml(`${item.majorName || "-"} / ${item.minorName || "-"}`)}" /></label>
                    <label><span>학점</span><input id="resume-education-grade-${index}" value="${escapeHtml(item.gradeText || "-")}" /></label>
                  </div>
                </article>
              `).join("")}
            </div>
            <label><span class="sr-only">학력 정보 텍스트</span><textarea id="resume-education">${escapeHtml(resumeDraft.educationText)}</textarea></label>
          </section>

          <section class="resume-section">
            <div class="resume-section-head">
              <h3 class="resume-section-title">경력</h3>
              <div class="resume-total-term">총 ${escapeHtml(String(profile?.employmentHistory?.length || 0))}건</div>
            </div>
            <div class="resume-timeline">
              ${(profile?.employmentHistory || []).map((item, index) => `
                <article class="resume-timeline-item">
                  <div class="resume-timeline-date">
                    <input id="resume-career-term-${index}" value="${escapeHtml(item.employmentPeriod || "-")}" />
                    <input id="resume-career-status-${index}" value="${escapeHtml(item.employmentStatus || "-")}" />
                  </div>
                  <div class="resume-timeline-content">
                    <label><span>회사명</span><input id="resume-career-company-${index}" value="${escapeHtml(item.companyName)}" /></label>
                    <label><span>직급/직책</span><input id="resume-career-position-${index}" value="${escapeHtml(item.positionTitle || "-")}" /></label>
                    <label><span>주요 직무</span><input id="resume-career-jobtype-${index}" value="${escapeHtml(item.jobType || "-")}" /></label>
                    <label><span>상세 경력기술</span><textarea id="resume-career-description-${index}">${escapeHtml(item.mainDuties || "-")}</textarea></label>
                  </div>
                </article>
              `).join("")}
            </div>
            <label><span class="sr-only">경력 정보 텍스트</span><textarea id="resume-career">${escapeHtml(resumeDraft.careerText)}</textarea></label>
          </section>

          <section class="resume-section">
            <h3 class="resume-section-title">자격증</h3>
            <div class="resume-simple-list">
              ${(profile?.certificates || []).map((item, index) => `
                <article class="resume-list-row">
                  <label><span>자격증명</span><input id="resume-certificate-name-${index}" value="${escapeHtml(item.certificateName)}" /></label>
                  <label><span>취득일</span><input id="resume-certificate-date-${index}" value="${escapeHtml(item.acquiredDate || "-")}" /></label>
                  <label><span>자격번호</span><input id="resume-certificate-number-${index}" value="${escapeHtml(item.certificateNumber || "-")}" /></label>
                </article>
              `).join("")}
            </div>
            <label><span class="sr-only">자격증 정보 텍스트</span><textarea id="resume-certificates">${escapeHtml(resumeDraft.certificateText)}</textarea></label>
          </section>

          <section class="resume-section">
            <h3 class="resume-section-title">자기소개서</h3>
            <label><span class="sr-only">자기소개서 본문</span><textarea id="resume-cover-letter" class="resume-cover-letter">${escapeHtml(resumeDraft.coverLetter)}</textarea></label>
          </section>

          <section class="resume-section">
            <h3 class="resume-section-title">희망근무조건</h3>
            <table class="resume-hope-table">
              <tbody>
                <tr><th>희망근무형태</th><td><input id="resume-hope-type" value="정규직" /></td></tr>
                <tr><th>희망근무지</th><td><input id="resume-hope-region" value="${escapeHtml(profile?.desiredRegion || "-")}" /></td></tr>
                <tr><th>희망연봉</th><td><input id="resume-hope-salary" value="회사 내규에 따름 / 협의 가능" /></td></tr>
                <tr><th>희망직무</th><td><textarea id="resume-hope-role">${escapeHtml(profile?.interestArea || "-")}</textarea></td></tr>
              </tbody>
            </table>
          </section>
        </div>
      </section>
      <aside class="panel chatbot">
        ${screenTag("04-03", "AI 챗봇")}
        <h2>AI 챗봇</h2>
        <div class="chat"><p><strong>AI</strong> 기본 자기소개서를 바탕으로 강점, 어려움 극복, 업무 태도를 보강하는 목업 응답을 제공합니다.</p></div>
        <textarea id="ai-extra-input" placeholder="예: 고객 응대 경험과 강점을 더 넣어주세요"></textarea>
        <button data-action="generate-paragraph">자기소개서 보강</button>
      </aside>
    </section>
    <div class="actionbar"><span>${screenTag("04-04", "하단 액션바")} 로컬 이력서 저장</span><button type="button" data-action="preview-resume">미리보기</button><button type="button" data-action="save-draft">저장</button><button type="button" data-action="submit-ready">지원 준비 완료</button></div>
  `, `window.__APPLY_STATE__=${bootstrap};`);
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function updateStoreStatus() {
  const store = JSON.parse(readFileSync(storePath, "utf8"));
  const keySavedCount = db.prepare("SELECT COUNT(*) AS count FROM api_site_keys WHERE key_value IS NOT NULL AND key_value != ''").get().count;
  const log = db.prepare("SELECT created_at AS at FROM admin_test_logs ORDER BY id DESC LIMIT 1").get();
  const collectedCount = db.prepare("SELECT COUNT(*) AS count FROM api_cache WHERE dataset_id IS NOT NULL AND dataset_id != ''").get().count;
  store.systemStatus.apiKeys.saved = keySavedCount;
  store.systemStatus.datasets.done = collectedCount;
  store.systemStatus.datasets.total = parseTop100Datasets().length || store.systemStatus.datasets.total;
  store.systemStatus.lastCollectedAt = log?.at ?? store.systemStatus.lastCollectedAt;
  writeFile(storePath, JSON.stringify(store, null, 2), "utf8");
}

async function saveKey(payload) {
  const values = {
    id: payload.id ? Number(payload.id) : null,
    datasetId: String(payload.datasetId ?? "").trim(),
    siteName: String(payload.siteName ?? "").trim(),
    agencyName: String(payload.agencyName ?? "").trim(),
    keyAlias: String(payload.keyAlias ?? "").trim(),
    keyValue: String(payload.keyValue ?? "").trim(),
    approvalStatus: String(payload.approvalStatus ?? "").trim() || "대기",
    authParamName: String(payload.authParamName ?? "").trim() || "serviceKey",
    testUrl: String(payload.testUrl ?? "").trim(),
    testParamsJson: JSON.stringify(safeJsonParse(payload.testParamsJson, {})),
    notes: String(payload.notes ?? "").trim()
  };

  if (!values.datasetId || !values.siteName || !values.keyAlias) {
    throw new Error("공공데이터 OpenAPI와 키 별칭은 필수입니다.");
  }

  const matchedPreset = matchManualPreset([values.siteName, values.agencyName]);
  const preset = matchedPreset?.callbackUrl ? matchedPreset : null;
  if (!values.testUrl) {
    const matchedDataset = parseTop100Datasets().find((item) => datasetIdFromTop100(item) === values.datasetId);
    values.testUrl = preset?.callbackUrl || matchedDataset?.link || "";
  }
  if (!String(payload.authParamName ?? "").trim() && preset?.authParamName) {
    values.authParamName = preset.authParamName;
  }
  if (String(payload.testParamsJson ?? "").trim() === "" && preset?.defaultParams) {
    values.testParamsJson = JSON.stringify(preset.defaultParams);
  }

  if (values.id) {
    db.prepare(`
      UPDATE api_site_keys
      SET dataset_id = ?, site_name = ?, agency_name = ?, key_alias = ?, key_value = ?, encrypted_key_value = ?,
          approval_status = ?, auth_param_name = ?, test_url = ?, test_params_json = ?, notes = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      values.datasetId,
      values.siteName,
      values.agencyName,
      values.keyAlias,
      values.keyValue,
      values.keyValue,
      values.approvalStatus,
      values.authParamName,
      values.testUrl,
      values.testParamsJson,
      values.notes,
      values.id
    );
    updateStoreStatus();
    return { ok: true, id: values.id };
  } else {
    const result = db.prepare(`
      INSERT INTO api_site_keys (
        dataset_id, site_name, agency_name, key_alias, key_value, encrypted_key_value, approval_status,
        auth_param_name, test_url, test_params_json, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      values.datasetId,
      values.siteName,
      values.agencyName,
      values.keyAlias,
      values.keyValue,
      values.keyValue,
      values.approvalStatus,
      values.authParamName,
      values.testUrl,
      values.testParamsJson,
      values.notes
    );
    updateStoreStatus();
    return { ok: true, id: Number(result.lastInsertRowid) };
  }
}

async function deleteKey(id) {
  db.prepare(`
    UPDATE api_site_keys
    SET key_value = '', encrypted_key_value = '', approval_status = '대기',
        last_called_at = NULL, last_result = '', auth_param_name = 'serviceKey',
        test_url = '', test_params_json = '{}', notes = '', updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(id);
  updateStoreStatus();
}

async function saveMappings(payload) {
  const strategy = String(payload.strategy ?? "manual");
  const mappings = Array.isArray(payload.mappings) ? payload.mappings : [];
  db.prepare("UPDATE ui_settings SET setting_value = ?, updated_at = CURRENT_TIMESTAMP WHERE setting_key = ?").run(strategy, "mapping_strategy");
  for (const item of mappings) {
    const siteKeyId = Number(item.siteKeyId);
    const status = item.status ?? "connected";
    if (!siteKeyId) continue;
    if (String(item.id).startsWith("virtual:")) {
      const datasetId = String(item.datasetId ?? String(item.id).slice("virtual:".length));
      const apiName = String(item.apiName ?? datasetId);
      const existing = db.prepare("SELECT id FROM dataset_key_mappings WHERE dataset_id = ?").get(datasetId);
      if (existing?.id) {
        db.prepare("UPDATE dataset_key_mappings SET api_name = ?, site_key_id = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(
          apiName,
          siteKeyId,
          status,
          existing.id
        );
      } else {
        db.prepare("INSERT INTO dataset_key_mappings (dataset_id, api_name, site_key_id, status) VALUES (?, ?, ?, ?)").run(
          datasetId,
          apiName,
          siteKeyId,
          status
        );
      }
    } else {
      const id = Number(item.id);
      db.prepare("UPDATE dataset_key_mappings SET site_key_id = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(siteKeyId, status, id);
    }
  }
}

async function autofillKeyFromPortal(payload) {
  const keyId = Number(payload.keyId);
  const keyRecord = db.prepare("SELECT * FROM api_site_keys WHERE id = ?").get(keyId);
  if (!keyRecord) throw new Error("자동설정 대상 OpenAPI를 찾지 못했습니다.");

  const top100Item = parseTop100Datasets().find((item) => datasetIdFromTop100(item) === keyRecord.dataset_id);
  const sourceLink = top100Item?.link ?? "";
  const result = await fetchPortalAutoConfig(keyRecord.dataset_id, sourceLink);
  if (!result.ok) return result;

  const nextTestUrl = result.serviceUrl || keyRecord.test_url || sourceLink;
  const nextAuthParamName = result.authParamName || keyRecord.auth_param_name || "serviceKey";
  const nextParams = Object.keys(result.defaultParams || {}).length
    ? JSON.stringify(result.defaultParams)
    : (keyRecord.test_params_json || "{}");

  db.prepare(`
    UPDATE api_site_keys
    SET test_url = ?, auth_param_name = ?, test_params_json = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(nextTestUrl, nextAuthParamName, nextParams, keyId);

  updateStoreStatus();
  return {
    ok: true,
    keyId,
    datasetId: keyRecord.dataset_id,
    serviceUrl: nextTestUrl,
    authParamName: nextAuthParamName,
    testParamsJson: nextParams,
    requestParams: result.requestParams,
    message: result.message
  };
}

async function collectOpenApiData(payload) {
  const keyId = Number(payload.keyId);
  const keyRecord = db.prepare("SELECT * FROM api_site_keys WHERE id = ?").get(keyId);
  if (!keyRecord) throw new Error("수집 대상 OpenAPI 설정을 찾지 못했습니다.");
  if (!keyRecord.dataset_id) throw new Error("dataset_id가 비어 있습니다.");
  if (!keyRecord.test_url) throw new Error("수집용 URL이 등록되어 있지 않습니다.");
  if (!keyRecord.key_value) throw new Error("실제 인증키 값이 등록되어 있지 않습니다.");

  const top100Item = parseTop100Datasets().find((item) => datasetIdFromTop100(item) === keyRecord.dataset_id);
  const datasetMeta = top100Item ?? {
    title: keyRecord.site_name,
    link: keyRecord.test_url,
    agencyName: keyRecord.agency_name,
    rank: 0
  };
  const sourceId = ensureDataSource(datasetMeta);
  const requestUrl = new URL(keyRecord.test_url);
  const params = safeJsonParse(keyRecord.test_params_json, {});
  for (const [key, value] of Object.entries(params)) {
    requestUrl.searchParams.set(key, String(value));
  }
  requestUrl.searchParams.set(keyRecord.auth_param_name || "serviceKey", keyRecord.key_value);

  const startedAt = Date.now();
  let httpStatus = null;
  let contentType = "";
  let rawText = "";
  let message = "";
  let resultStatus = "error";

  try {
    const response = await fetch(requestUrl, { signal: AbortSignal.timeout(12000) });
    httpStatus = response.status;
    contentType = response.headers.get("content-type") || "";
    rawText = await response.text();
    resultStatus = response.ok ? "success" : "error";
    message = response.ok ? "실제 데이터 수집 성공" : `실제 데이터 수집 실패: ${response.status}`;
  } catch (error) {
    message = `실제 데이터 수집 실패: ${error.message}`;
  }

  const analysis = analyzeApiResponse(rawText, contentType, httpStatus);
  analysis.message = message;
  const responseHash = createHash("sha256").update(rawText || message).digest("hex");
  const cacheKey = keyRecord.dataset_id;

  db.prepare(`
    INSERT INTO api_cache (
      source_id, cache_key, dataset_id, request_url, request_params_json, response_json, response_hash,
      response_content_type, http_status, analysis_json, fetched_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(cache_key) DO UPDATE SET
      source_id = excluded.source_id,
      dataset_id = excluded.dataset_id,
      request_url = excluded.request_url,
      request_params_json = excluded.request_params_json,
      response_json = excluded.response_json,
      response_hash = excluded.response_hash,
      response_content_type = excluded.response_content_type,
      http_status = excluded.http_status,
      analysis_json = excluded.analysis_json,
      fetched_at = CURRENT_TIMESTAMP
  `).run(
    sourceId,
    cacheKey,
    keyRecord.dataset_id,
    requestUrl.toString(),
    JSON.stringify(params),
    rawText || message,
    responseHash,
    contentType,
    httpStatus,
    JSON.stringify(analysis)
  );

  db.prepare("UPDATE api_site_keys SET last_called_at = CURRENT_TIMESTAMP, last_result = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(
    message || analysis.warning || "수집 완료",
    keyRecord.id
  );
  db.prepare(`
    INSERT INTO admin_test_logs (site_name, dataset_name, key_alias, request_url, result_status, http_status, duration_ms, message)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    keyRecord.site_name,
    keyRecord.site_name,
    keyRecord.key_alias,
    requestUrl.toString(),
    resultStatus,
    httpStatus,
    Date.now() - startedAt,
    analysis.warning ? `${message} / ${analysis.warning}` : message
  );

  updateStoreStatus();
  return {
    ok: resultStatus === "success",
    datasetId: keyRecord.dataset_id,
    datasetName: keyRecord.site_name,
    requestUrl: requestUrl.toString(),
    httpStatus,
    durationMs: Date.now() - startedAt,
    format: analysis.format,
    recordCount: analysis.recordCount,
    sampleFields: analysis.sampleFields,
    warning: analysis.warning,
    preview: analysis.preview,
    message: analysis.warning ? `${message} / ${analysis.warning}` : message
  };
}

async function runActualApiTest(payload) {
  const mappingId = payload.mappingId ? Number(payload.mappingId) : null;
  let keyRecord;
  let datasetName = "직접 테스트";

  if (mappingId) {
    const mapping = db.prepare(`
      SELECT m.api_name AS apiName, k.*
      FROM dataset_key_mappings m
      JOIN api_site_keys k ON m.site_key_id = k.id
      WHERE m.id = ?
    `).get(mappingId);
    if (!mapping) throw new Error("연결된 데이터셋 키를 찾지 못했습니다.");
    keyRecord = mapping;
    datasetName = mapping.apiName;
  } else if (payload.keyId) {
    keyRecord = db.prepare("SELECT * FROM api_site_keys WHERE id = ?").get(Number(payload.keyId));
  } else {
    const mapping = db.prepare(`
      SELECT m.api_name AS apiName, k.*
      FROM dataset_key_mappings m
      JOIN api_site_keys k ON m.site_key_id = k.id
      ORDER BY m.id
      LIMIT 1
    `).get();
    if (!mapping) throw new Error("테스트할 데이터셋 연결이 없습니다.");
    keyRecord = mapping;
    datasetName = mapping.apiName;
  }

  if (!keyRecord?.test_url) {
    throw new Error("테스트 URL이 등록되어 있지 않습니다.");
  }
  if (!keyRecord?.key_value) {
    throw new Error("실제 인증키 값이 등록되어 있지 않습니다.");
  }

  const url = new URL(keyRecord.test_url);
  const params = safeJsonParse(keyRecord.test_params_json, {});
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value));
  }
  url.searchParams.set(keyRecord.auth_param_name || "serviceKey", keyRecord.key_value);

  const startedAt = Date.now();
  let resultStatus = "error";
  let httpStatus = null;
  let message = "";
  let contentType = "";
  let bodyPreview = "";
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    httpStatus = response.status;
    contentType = response.headers.get("content-type") || "";
    const rawText = await response.text();
    bodyPreview = rawText.slice(0, 600);
    message = response.ok ? "실제 테스트 성공" : `실제 테스트 실패: ${response.status}`;
    resultStatus = response.ok ? "success" : "error";
    db.prepare("UPDATE api_site_keys SET last_called_at = CURRENT_TIMESTAMP, last_result = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(message, keyRecord.id);
  } catch (error) {
    message = `실제 테스트 실패: ${error.message}`;
    db.prepare("UPDATE api_site_keys SET last_called_at = CURRENT_TIMESTAMP, last_result = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(message, keyRecord.id);
  }

  db.prepare(`
    INSERT INTO admin_test_logs (site_name, dataset_name, key_alias, request_url, result_status, http_status, duration_ms, message)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    keyRecord.site_name,
    datasetName,
    keyRecord.key_alias,
    url.toString(),
    resultStatus,
    httpStatus,
    Date.now() - startedAt,
    message
  );
  updateStoreStatus();
  return {
    ok: resultStatus === "success",
    httpStatus,
    message,
    requestUrl: url.toString(),
    durationMs: Date.now() - startedAt,
    datasetName,
    keyAlias: keyRecord.key_alias,
    contentType,
    bodyPreview
  };
}

async function resetActualData(payload) {
  const scopes = Array.isArray(payload.scopes) && payload.scopes.length
    ? payload.scopes
    : ["api_cache", "mock_profiles", "derived_profiles", "test_logs"];

  const notes = [];
  if (scopes.includes("api_cache")) {
    db.prepare("DELETE FROM api_cache").run();
    notes.push("API cache");
  }
  if (scopes.includes("mock_profiles")) {
    db.prepare("DELETE FROM mock_personal_profiles").run();
    notes.push("mock profiles");
  }
  if (scopes.includes("derived_profiles")) {
    db.prepare("DELETE FROM derived_user_profiles").run();
    notes.push("derived profiles");
  }
  if (scopes.includes("test_logs")) {
    db.prepare("DELETE FROM admin_test_logs").run();
    notes.push("test logs");
  }
  if (scopes.includes("mappings")) {
    db.prepare("DELETE FROM dataset_key_mappings").run();
    notes.push("mappings");
  }
  if (scopes.includes("site_keys")) {
    db.prepare("DELETE FROM api_site_keys").run();
    notes.push("site keys");
  }
  db.prepare("INSERT INTO reset_logs (reset_scope, reset_result, notes) VALUES (?, ?, ?)").run(
    scopes.join(","),
    "success",
    notes.join(", ")
  );
  if (payload.recollect) ensureSeed(db);
  updateStoreStatus();
  return { ok: true, scopes };
}

async function saveResumeDraft(payload) {
  const loginId = String(payload.loginId ?? "").trim();
  const draftType = String(payload.type ?? "job");
  const body = typeof payload.body === "object" && payload.body ? payload.body : {};
  if (!loginId) throw new Error("저장할 로그인 ID가 없습니다.");

  if (draftType === "education") {
    db.prepare(`
      INSERT INTO education_application_drafts (login_id, course_title, payload_json, updated_at)
      VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    `).run(loginId, String(body.courseTitle ?? ""), JSON.stringify(body));
    return { ok: true, type: "education", message: "교육 신청 데이터를 로컬 DB에 저장했습니다." };
  }

  db.prepare(`
    INSERT INTO resume_drafts (login_id, payload_json, updated_at)
    VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(login_id) DO UPDATE SET
      payload_json = excluded.payload_json,
      updated_at = CURRENT_TIMESTAMP
  `).run(loginId, JSON.stringify(body));
  return { ok: true, type: "job", message: "이력서 데이터를 로컬 DB에 저장했습니다." };
}

async function api(req, res, url) {
  if (url.pathname === "/api/health") return json(res, 200, { ok: true, localOnly: true, sqlite: true });
  if (url.pathname === "/api/admin/status") {
    const state = await viewState();
    return json(res, 200, {
      systemStatus: state.store.systemStatus,
      datasetProgress: state.store.datasetProgress,
      siteKeys: state.admin.siteKeys,
      mappings: state.admin.mappings,
      logs: state.admin.logs,
      strategy: state.admin.strategy,
      top100Datasets: state.admin.top100Datasets,
      collectedDatasets: state.admin.collectedDatasets
    });
  }
  if (url.pathname === "/api/admin/dataset-detail" && req.method === "GET") {
    const datasetId = String(url.searchParams.get("datasetId") ?? "");
    const detail = getDatasetDetailFromDb(datasetId);
    if (!detail) return json(res, 404, { error: "dataset_not_found" });
    return json(res, 200, detail);
  }
  if (url.pathname === "/api/recommendations") return json(res, 200, (await readStore()).recommendations);
  if (url.pathname === "/api/profile/mock") return json(res, 200, (await readStore()).profile);
  if (url.pathname === "/api/applications/draft") return json(res, 200, (await readStore()).applicationDraft);
  if (url.pathname === "/api/resume/save" && req.method === "POST") {
    return json(res, 200, await saveResumeDraft(await readJsonBody(req)));
  }

  if (url.pathname === "/api/admin/key" && req.method === "POST") {
    return json(res, 200, await saveKey(await readJsonBody(req)));
  }
  if (url.pathname === "/api/admin/key" && req.method === "DELETE") {
    await deleteKey(Number(url.searchParams.get("id")));
    return json(res, 200, { ok: true });
  }
  if (url.pathname === "/api/admin/mapping" && req.method === "POST") {
    await saveMappings(await readJsonBody(req));
    return json(res, 200, { ok: true });
  }
  if (url.pathname === "/api/admin/test" && req.method === "POST") {
    return json(res, 200, await runActualApiTest(await readJsonBody(req)));
  }
  if (url.pathname === "/api/admin/autofill" && req.method === "POST") {
    return json(res, 200, await autofillKeyFromPortal(await readJsonBody(req)));
  }
  if (url.pathname === "/api/admin/collect" && req.method === "POST") {
    return json(res, 200, await collectOpenApiData(await readJsonBody(req)));
  }
  if (url.pathname === "/api/admin/reset" && req.method === "POST") {
    return json(res, 200, await resetActualData(await readJsonBody(req)));
  }

  return json(res, 404, { error: "not_found" });
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
    if (url.pathname.startsWith("/api/")) return await api(req, res, url);
    if (url.pathname === "/manifest.webmanifest") return send(res, 200, JSON.stringify(pwaManifest()), "application/manifest+json; charset=utf-8");
    if (url.pathname === "/sw.js") return send(res, 200, serviceWorkerSource(), "application/javascript; charset=utf-8");
    if (url.pathname === "/icons/icon.svg") return send(res, 200, appIconSvg(), "image/svg+xml; charset=utf-8");
    const state = await viewState();
    if (url.pathname === "/") return send(res, 200, intro(state.store));
    if (url.pathname === "/admin") return send(res, 200, renderAdmin(state.admin, state.store));
    if (url.pathname === "/recommendations" || url.pathname === "/user") return send(res, 200, recommendations(state.store, state.recommendation));
    if (url.pathname === "/apply" || url.pathname.startsWith("/apply/")) return send(res, 200, apply(state.store, state.recommendation, url));
    return send(res, 404, shell("404", "", "<section class='panel'><h1>페이지를 찾을 수 없습니다.</h1><a class='button' href='/'>인트로로 이동</a></section>"));
  } catch (error) {
    send(res, 500, `<pre>${escapeHtml(String(error?.stack ?? error))}</pre>`);
  }
});

server.listen(port, host, () => {
  console.log(`JobA!+ preview server listening on http://${host}:${port}`);
});

setInterval(() => {}, 60_000);

const baseCss = `
*{box-sizing:border-box}body{margin:0;font-family:Arial,'Malgun Gothic',sans-serif;background:#f6f7f9;color:#17202a}a{color:inherit;text-decoration:none}button,.button{border:0;background:#1f6feb;color:white;border-radius:8px;padding:10px 14px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}.secondary{background:#0f766e}.ghost{background:#eef2f7;color:#17202a}.topbar{position:sticky;top:0;z-index:10;background:white;border-bottom:1px solid #dde3ea;padding:14px 28px;display:flex;justify-content:space-between;gap:16px;align-items:center}.topbar strong{font-size:22px;margin-right:10px}.topbar span{color:#667085}.topbar nav{display:flex;gap:8px}.topbar a{padding:8px 11px;border-radius:8px;color:#475467}.topbar a.active,.topbar a:hover{background:#e9f2ff;color:#1f6feb}main{padding:28px;max-width:1480px;margin:0 auto}.hero{min-height:260px;display:flex;align-items:center;background:linear-gradient(120deg,#e8f3ee,#eff5ff 55%,#fff4e6);border-radius:0;padding:44px 34px;margin-bottom:22px}.hero h1{font-size:56px;margin:6px 0}.hero p{font-size:18px;max-width:720px;line-height:1.6}.eyebrow{font-weight:700;color:#0f766e}.badges,.button-row{display:flex;gap:8px;flex-wrap:wrap}.badge{display:inline-flex;border-radius:999px;padding:5px 9px;font-size:12px;font-weight:700;background:#eef2f7;color:#475467}.badge.ok{background:#dcfce7;color:#166534}.badge.warn{background:#fff7d6;color:#9a5b00}.badge.bad{background:#fee2e2;color:#b42318}.screen-tag{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:#edf4ff;color:#0b63d8;border:1px solid #bfd4fb;font-size:12px;font-weight:800;margin-bottom:10px}.split{display:grid;grid-template-columns:1fr 1fr;gap:18px}.panel{background:white;border:1px solid #dde3ea;border-radius:8px;padding:18px;box-shadow:0 1px 2px rgba(16,24,40,.04)}.role h2,.panel h2{margin:0 0 10px}.role p{color:#667085;line-height:1.5}.role ul{line-height:1.9;margin:16px 0}.status-grid,.cards,.tiles,.profile-grid,.strategy-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}.mini span,.info span{display:block;color:#667085;font-size:13px}.mini strong{display:block;font-size:22px;margin:8px 0}.mini em{font-style:normal;color:#475467}.local-note{color:#667085}.page-head{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;margin-bottom:18px}.page-head h1{margin:0 0 6px;font-size:32px}.page-head p{margin:0;color:#667085}.admin-grid{display:grid;grid-template-columns:190px 1fr 390px;gap:16px}.user-grid{display:grid;grid-template-columns:280px 1fr 330px;gap:16px}.apply-grid{display:grid;grid-template-columns:280px 1fr 340px;gap:16px}.stack{display:flex;flex-direction:column;gap:16px}.side-menu{display:flex;flex-direction:column;gap:8px}.side-menu .menu-item{padding:10px;border-radius:8px;background:#f6f7f9;text-align:left}.row{display:flex;align-items:center;justify-content:space-between;gap:12px}.progress{height:9px;background:#eef2f7;border-radius:999px;overflow:hidden;margin:10px 0}.progress i{display:block;height:100%;background:#1f6feb}.tile,.rec-tile{border:1px solid #e5e7eb;border-radius:8px;padding:12px;background:#fbfcfe}.rec-tile.selected,.tile.is-selected{border-color:#1f6feb;box-shadow:0 0 0 3px #dbeafe}.tile span{color:#667085}.mapping,.resume-block{display:flex;justify-content:space-between;gap:12px;align-items:center;border-top:1px solid #eef2f7;padding:11px 0}.compact{min-height:30px;padding:6px 10px;font-size:12px}.danger{color:#b42318}.danger-zone{border-color:#fecaca}.actions-cell{display:flex;gap:6px;flex-wrap:wrap}.admin-section{display:none}.admin-section.is-visible{display:block}.cards-two{grid-template-columns:1fr 1fr}.subpanel{margin-top:18px}.break-all{word-break:break-all}.text-link{color:#0b63d8;text-decoration:underline}table{width:100%;border-collapse:collapse;font-size:13px}th,td{border-bottom:1px solid #eef2f7;text-align:left;padding:9px;vertical-align:top}th{color:#667085}.form-panel label{display:flex;flex-direction:column;gap:6px;font-weight:700;margin-bottom:10px}.form-panel input,.form-panel select,textarea{width:100%;border:1px solid #d0d5dd;border-radius:8px;padding:10px;background:white}.form-panel button{width:100%;margin-top:8px}.form-panel ol{padding-left:22px;line-height:1.8}.info strong{display:block;margin-top:5px;line-height:1.4}.rec-groups{display:flex;flex-direction:column;gap:16px}.rec-tile{display:block}.rec-tile span{font-size:12px;color:#1f6feb;font-weight:700}.rec-tile strong{display:block;margin:6px 0}.rec-tile em{font-style:normal;font-weight:700;color:#0f766e}.detail ul,.checklist{line-height:1.8;padding-left:20px}.detail .button{width:100%;margin-top:8px}.tabs{display:flex;gap:8px;margin-bottom:14px}.tabs button{background:#eef2f7;color:#17202a}.tabs button.active{background:#1f6feb;color:white}.resume-block p{margin:4px 0 0;line-height:1.5}.chat{background:#f6f7f9;border-radius:8px;padding:12px;line-height:1.5;margin-bottom:10px}.chatbot textarea{height:90px;margin-bottom:10px}.actionbar{position:sticky;bottom:0;background:white;border:1px solid #dde3ea;border-radius:8px;margin-top:16px;padding:12px;display:flex;justify-content:flex-end;align-items:center;gap:10px}.actionbar span{margin-right:auto;color:#0f766e;font-weight:700;display:flex;align-items:center;gap:8px;flex-wrap:wrap}.toast{position:fixed;right:24px;bottom:24px;background:#17202a;color:white;border-radius:8px;padding:12px 14px;box-shadow:0 12px 32px rgba(16,24,40,.22);opacity:0;transform:translateY(10px);transition:.18s;z-index:50;max-width:360px}.toast.show{opacity:1;transform:translateY(0)}.modal-root{position:fixed;inset:0;pointer-events:none}.modal{position:fixed;inset:0;background:rgba(7,21,47,.42);display:flex;align-items:center;justify-content:center;z-index:60;padding:24px;overflow:auto}.modal-card{background:#fff;border-radius:10px;padding:20px;box-shadow:0 24px 60px rgba(10,26,53,.26);width:min(760px,calc(100vw - 48px));max-height:calc(100dvh - 48px);overflow:auto;margin:auto}.modal-card>.row:first-child{position:sticky;top:-20px;background:#fff;padding:0 0 12px;margin:0 0 14px;border-bottom:1px solid #eef2f7;z-index:2}.modal-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.modal-card label{display:flex;flex-direction:column;gap:6px;font-weight:700;margin-bottom:10px}.modal-card input,.modal-card select,.modal-card textarea{border:1px solid #d0d5dd;border-radius:8px;padding:10px}.modal-card textarea{min-height:92px}.modal-card h3{margin:0}.modal-card .footer{display:flex;justify-content:flex-end;gap:8px;margin-top:10px;position:sticky;bottom:-20px;background:#fff;padding-top:12px;border-top:1px solid #eef2f7}.inner-panel{margin-top:16px}.api-test-modal{display:grid;gap:14px}.api-test-summary{display:flex;gap:8px;flex-wrap:wrap}.api-test-log{display:grid;gap:8px;max-height:320px;overflow:auto;padding-right:2px}.api-test-item{border:1px solid #e5e7eb;border-radius:8px;padding:12px;background:#fbfcfe}.api-test-item strong{display:block;margin-bottom:4px}.api-test-item p{margin:0;color:#475467;line-height:1.45}.api-test-item.pending{border-color:#bfdbfe;background:#eff6ff}.api-test-item.running{border-color:#93c5fd;background:#dbeafe}.api-test-item.success{border-color:#86efac;background:#ecfdf3}.api-test-item.error{border-color:#fecaca;background:#fef2f2}.test-result-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}.test-result-grid span,.test-result-message span{display:block;font-size:12px;color:#667085;margin-bottom:4px}.test-result-grid code,.test-result-message pre{display:block;margin:0;border:1px solid #e5e7eb;border-radius:8px;background:#f8fafc;padding:10px;white-space:pre-wrap;word-break:break-all;font-family:Consolas,'Courier New',monospace;font-size:12px;line-height:1.5}.structured-table-wrap{margin-top:12px;border:1px solid #e5e7eb;border-radius:8px;overflow:auto;max-height:360px}.structured-table{width:100%;border-collapse:collapse;font-size:12px}.structured-table th,.structured-table td{padding:8px;border-bottom:1px solid #eef2f7;text-align:left;vertical-align:top}.structured-table th{position:sticky;top:0;background:#f8fafc;z-index:1}.structured-table code{display:block;white-space:pre-wrap;word-break:break-all;font-family:Consolas,'Courier New',monospace}.test-result-message{margin-top:10px}.summary-card{border:1px solid #e5e7eb;border-radius:8px;padding:14px;background:#fbfcfe}.summary-card h3{margin:0}.summary-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:12px}.summary-empty{padding:24px 0}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}@media(max-width:1100px){.admin-grid,.user-grid,.apply-grid,.split,.modal-grid,.test-result-grid,.summary-grid{grid-template-columns:1fr}.topbar{align-items:flex-start;flex-direction:column}.hero h1{font-size:40px}main{padding:16px}.modal{padding:12px}.modal-card{width:min(760px,calc(100vw - 24px));max-height:calc(100dvh - 24px)}.modal-card>.row:first-child{top:-20px}.modal-card .footer{bottom:-20px}}`;

const modalOverrideCss = `
.modal{align-items:flex-start;padding:72px 24px 24px}
.modal-card{max-height:calc(100dvh - 96px);margin:0 auto}
@media(max-width:1100px){.modal{padding:48px 12px 12px}.modal-card{max-height:calc(100dvh - 60px)}}
`;

const designCss = `
:root{--navy:#071d3b;--navy2:#082b55;--blue:#0b63d8;--teal:#079889;--line:#d8e0eb;--soft:#f7f9fc;--text:#07152f;--muted:#5b6678}
body{background:#f3f6fb;color:var(--text);font-size:15px}.muted{color:var(--muted)}
.topbar{height:72px;padding:0 28px;border-color:#d7dfeb;box-shadow:0 1px 8px rgba(15,35,65,.06)}.topbar>div{display:flex;align-items:center;gap:14px}.brand-mark{width:42px;height:42px;border-radius:6px;background:linear-gradient(145deg,#0e65d8,#079889);color:#fff!important;display:inline-flex!important;align-items:center;justify-content:center;font-weight:900;font-size:22px}.topbar strong{font-size:28px;letter-spacing:0;color:#07152f}.topbar nav a{border:1px solid #cfd9e8;background:#fff;font-weight:700}.topbar nav a.active{background:#0b63d8;color:#fff;border-color:#0b63d8}
.panel{border-color:#d9e1ed;box-shadow:0 8px 24px rgba(11,31,61,.06);border-radius:8px}.badge{border:1px solid currentColor;background:#fff}.button,button{min-height:38px;box-shadow:0 3px 8px rgba(11,99,216,.12)}.secondary{background:#059669}
body.page-intro{background:#f8fbff}.page-intro main{max-width:none;padding:36px 72px 26px}.page-intro .hero{display:none}.page-intro .split{grid-template-columns:1fr 1fr;gap:48px}.role{min-height:610px;padding:32px 34px;border-color:#a9d7d2;background:linear-gradient(135deg,#f5fffd,#fff)}.role:nth-child(2){border-color:#9cc5fb;background:linear-gradient(135deg,#f8fbff,#fff)}.role-head{display:flex;gap:28px;align-items:center;border-bottom:1px solid #cfd9e8;padding-bottom:24px;margin-bottom:20px}.role-icon{width:110px;height:110px;border-radius:999px;display:flex;align-items:center;justify-content:center;color:#fff;font-size:60px;font-weight:900}.admin-icon{background:linear-gradient(145deg,#089688,#047a72)}.user-icon{background:linear-gradient(145deg,#0b63d8,#0757bd)}.role h2{font-size:54px;color:#079083;margin:0}.role:nth-child(2) h2{color:#0b63d8}.role p{font-size:21px;color:#27364c}.role ul{list-style:none;padding:0;margin:22px 0 70px}.role li{display:flex;align-items:center;gap:22px;font-size:24px;font-weight:800;margin:18px 0}.role li span{width:58px;height:58px;border:1px solid #a7d1d0;border-radius:10px;display:flex;align-items:center;justify-content:center;color:#078d84;background:#f7ffff}.role:nth-child(2) li span{border-color:#a9c8f5;color:#0b63d8;background:#f8fbff}.role .button{width:100%;height:68px;font-size:26px;background:linear-gradient(90deg,#079889,#06847e)}.role:nth-child(2) .button{background:linear-gradient(90deg,#0b63d8,#0a55c9)}.status-grid{margin:24px 0 12px;grid-template-columns:1.2fr repeat(4,1fr);align-items:stretch}.mini{display:grid;grid-template-columns:54px 1fr;column-gap:12px;align-items:center;min-height:126px}.mini b{grid-row:1/4;font-size:48px;color:#078d84}.mini strong{font-size:18px}.mini em{display:inline-flex;width:max-content;padding:5px 12px;border-radius:8px;background:#eef3f8}.local-note{text-align:center;font-size:17px}
body.page-admin .topbar{background:linear-gradient(90deg,#071d3b,#04152c);color:#fff;border:0}.page-admin .topbar strong,.page-admin .topbar span{color:#fff}.page-admin .brand-mark{background:transparent;font-size:28px}.page-admin .topbar nav a{background:#fff;color:#0b3972}.page-admin main{max-width:none;padding:0}.page-admin .page-head{background:#fff;margin:0;padding:20px 28px;border-bottom:1px solid var(--line)}.page-admin .admin-grid{grid-template-columns:236px minmax(0,1fr);gap:0}.page-admin .side-menu{background:linear-gradient(180deg,#071d3b,#082b55);border:0;border-radius:0;min-height:calc(100vh - 72px);padding:22px 14px}.page-admin .side-menu .menu-item{background:transparent;color:#e8f1ff;font-size:17px;font-weight:800;padding:15px 18px;border:0;box-shadow:none}.page-admin .side-menu .menu-item.active{background:#17539b;border-radius:8px}.page-admin .admin-content{padding:18px;gap:18px}.page-admin .cards{grid-template-columns:repeat(4,minmax(0,1fr))}.page-admin .tile{min-height:170px}.page-admin .panel h2{font-size:20px}.page-admin table{font-size:13px;background:#fff}.page-admin th{background:#f7f9fc;color:#1d3358}.page-admin .progress i{background:#079889}.danger-zone{background:#fffdfd}
body.page-user main,body.page-apply main{max-width:none;padding:14px}.page-user .topbar,.page-apply .topbar{height:64px}.page-user .user-grid{grid-template-columns:300px minmax(0,1fr)}.page-user .page-head,.page-apply .page-head{background:#fff;border:1px solid var(--line);border-radius:8px;padding:16px 18px}.page-user .form-panel{position:sticky;top:84px;align-self:start}.page-user .profile-grid{grid-template-columns:repeat(4,1fr)}.info{min-height:78px;border:1px solid var(--line);border-radius:8px;padding:12px;background:#fff}.compact-grid .info{min-height:66px;padding:10px 12px}.summary-grid-3{grid-template-columns:repeat(3,minmax(0,1fr))}.rec-groups .panel{box-shadow:none}.rec-groups .tiles{grid-template-columns:repeat(3,1fr)}.rec-tile{min-height:146px;background:linear-gradient(135deg,#f6fffb,#fff);border-color:#bfe4d5}.rec-tile:nth-child(3n){border-color:#0b63d8;box-shadow:inset 0 0 0 1px #0b63d8}.rec-tile em{float:right;font-size:22px;color:#078d3b}.fold-panel{border:1px solid var(--line);border-radius:8px;background:#fff;padding:0 14px 14px}.fold-panel summary{display:flex;justify-content:space-between;align-items:center;cursor:pointer;list-style:none;padding:14px 0;font-size:18px;font-weight:800}.fold-panel summary::-webkit-details-marker{display:none}.fold-panel[open] summary{border-bottom:1px solid #eef2f7;margin-bottom:12px}.recommend-flow{display:grid;gap:12px}.result-card{border:1px solid var(--line);border-radius:8px;padding:14px;background:linear-gradient(135deg,#f9fbff,#fff)}.result-card h3{margin:0 0 8px;font-size:18px}.result-card .meta{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}.result-card .actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.flow-line{display:grid;grid-template-columns:36px 1fr;gap:12px;align-items:start}.flow-step{width:36px;height:36px;border-radius:999px;background:#0b63d8;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:900}.smart-box{border:1px dashed #a9bddc;border-radius:8px;padding:12px;background:#f8fbff}.spinner-wrap{display:grid;place-items:center;gap:14px;padding:30px 0}.spinner{width:54px;height:54px;border:4px solid #d8e6fb;border-top-color:#0b63d8;border-radius:999px;animation:spin 1s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}.page-apply .apply-grid{grid-template-columns:330px minmax(0,1fr) 420px}.page-apply .apply-grid-education{grid-template-columns:320px minmax(0,1fr) 360px}.page-apply .resume-block{align-items:flex-start;border:1px solid var(--line);border-radius:8px;margin:10px 0;padding:18px}.page-apply .resume-block span{font-size:18px;font-weight:900;color:#10264d}.page-apply .chatbot{background:#f7fbff}.chat{background:#fff;border:1px solid var(--line)}.resume-form{display:grid;gap:12px}.resume-form label{display:flex;flex-direction:column;gap:6px;font-weight:700}.resume-form input,.resume-form textarea{border:1px solid #d0d5dd;border-radius:8px;padding:10px;background:#fff}.resume-form textarea{min-height:90px}.resume-document{display:grid;gap:18px}.resume-doc-head{border-bottom:2px solid #d7e0ec;padding-bottom:12px}.resume-subject-field input{width:100%;border:0;background:transparent;font-size:28px;font-weight:900;color:#10264d;padding:0}.resume-profile-card{display:grid;grid-template-columns:120px minmax(0,1fr);gap:18px;border:1px solid var(--line);padding:18px;border-radius:8px;background:#fbfcff}.resume-profile-photo{width:120px;height:150px;border:1px dashed #b8c5d8;display:grid;place-items:center;font-size:13px;font-weight:800;color:#617289;background:#fff}.resume-profile-main{display:grid;gap:12px}.resume-name-row,.resume-contact-grid{display:grid;gap:10px}.resume-name-row{grid-template-columns:2fr 1fr 1fr}.resume-contact-grid{grid-template-columns:1fr 1fr;}.resume-contact-grid .span-2{grid-column:1 / -1}.resume-profile-main label,.resume-timeline-content label,.resume-section label{display:flex;flex-direction:column;gap:6px;font-weight:700}.resume-profile-main input,.resume-timeline-content input,.resume-timeline-content textarea,.resume-section input,.resume-section textarea,.resume-hope-table input,.resume-hope-table textarea{width:100%;border:1px solid #ccd6e4;border-radius:6px;padding:10px;background:#fff}.resume-summary-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.resume-summary-item{border:1px solid var(--line);background:#fafcff;border-radius:8px;padding:14px}.resume-summary-item .header{font-size:12px;font-weight:800;color:#4d6078;margin-bottom:8px}.resume-summary-item .description{font-size:16px;font-weight:800;color:#10264d;line-height:1.4;min-height:44px}.resume-summary-item .options{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.resume-summary-item .option{font-size:12px;color:#43556d;border:1px solid #d6deea;padding:4px 8px;background:#fff}.resume-keyword-block{border:1px solid var(--line);border-radius:8px;padding:14px;background:#fbfcff}.resume-keywords{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.resume-keyword{display:inline-flex;align-items:center;padding:5px 9px;border:1px solid #cad6e7;background:#fff;color:#173251;font-size:12px;font-weight:700}.resume-section{border:1px solid var(--line);border-radius:8px;padding:16px;background:#fff}.resume-section-head{display:flex;justify-content:space-between;align-items:center;gap:12px}.resume-section-title{margin:0 0 12px;font-size:20px;color:#10264d}.resume-total-term{font-size:13px;font-weight:800;color:#0b63d8}.resume-timeline{display:grid;gap:14px}.resume-timeline-item{display:grid;grid-template-columns:180px minmax(0,1fr);gap:14px;padding-top:14px;border-top:1px solid #eef2f7}.resume-timeline-item:first-child{border-top:0;padding-top:0}.resume-timeline-date{display:grid;gap:8px}.resume-timeline-content{display:grid;gap:10px}.resume-simple-list{display:grid;gap:10px}.resume-list-row{display:grid;grid-template-columns:2fr 1fr 1.4fr;gap:10px}.resume-cover-letter{min-height:220px!important}.resume-hope-table{width:100%;border-collapse:collapse}.resume-hope-table th,.resume-hope-table td{border-bottom:1px solid #eef2f7;padding:10px;vertical-align:top}.resume-hope-table th{width:180px;background:#f8fafc;color:#42526b;font-weight:800;text-align:left}.actionbar{height:72px;box-shadow:0 -6px 18px rgba(15,35,65,.08)}
@media(max-width:1180px){.page-intro main{padding:20px}.page-intro .split,.page-user .user-grid,.page-apply .apply-grid,.page-apply .apply-grid-education,.page-admin .admin-grid,.page-admin .cards,.rec-groups .tiles,.page-user .profile-grid,.status-grid,.resume-summary-grid,.resume-name-row,.resume-contact-grid,.resume-list-row,.resume-timeline-item{grid-template-columns:1fr}.page-admin .side-menu{min-height:auto}.role{min-height:auto}.role h2{font-size:38px}.role-icon{width:82px;height:82px;font-size:44px}.resume-profile-card{grid-template-columns:1fr}.resume-profile-photo{width:100%;max-width:160px;height:180px}}
`;

const clientJs = `
function escapeClientHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function toast(message) {
  let box = document.querySelector('.toast');
  if (!box) {
    box = document.createElement('div');
    box.className = 'toast';
    document.body.appendChild(box);
  }
  box.textContent = message;
  box.classList.add('show');
  setTimeout(() => box.classList.remove('show'), 2200);
}

function openModal(html) {
  let root = document.getElementById('modal-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'modal-root';
    root.className = 'modal-root';
    document.body.appendChild(root);
  }
  root.innerHTML = '<div class="modal">' + html + '</div>';
  root.style.pointerEvents = 'auto';
}

function closeModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = '';
  root.style.pointerEvents = 'none';
}

function showApiTestModal(title, items) {
  const rows = items.map((item, index) =>
    '<article class="api-test-item pending" data-test-item="' + index + '">' +
      '<strong>' + item.label + '</strong>' +
      '<p>대기 중</p>' +
    '</article>'
  ).join('');
  openModal(
    '<div class="modal-card api-test-modal">' +
      '<div class="row">' +
        '<h3>' + title + '</h3>' +
        '<button class="ghost compact" data-action="modal-close">닫기</button>' +
      '</div>' +
      '<div class="api-test-summary">' +
        '<span class="badge warn" id="api-test-status">준비중</span>' +
        '<span class="badge" id="api-test-count">0 / ' + items.length + '</span>' +
      '</div>' +
      '<div class="api-test-log" id="api-test-log">' + rows + '</div>' +
    '</div>'
  );
}

function updateApiTestItem(index, status, message) {
  const item = document.querySelector('[data-test-item="' + index + '"]');
  if (!item) return;
  item.className = 'api-test-item ' + status;
  const paragraph = item.querySelector('p');
  if (paragraph) paragraph.textContent = message;
}

function updateApiTestSummary(done, total, mode) {
  const count = document.getElementById('api-test-count');
  const status = document.getElementById('api-test-status');
  if (count) count.textContent = done + ' / ' + total;
  if (status) {
    status.textContent = mode;
    status.className = 'badge ' + (mode === '완료' ? 'ok' : mode === '진행중' ? 'warn' : 'neutral');
  }
}

async function runApiTests(items) {
  let success = 0;
  let failed = 0;
  updateApiTestSummary(0, items.length, '진행중');
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    updateApiTestItem(index, 'running', 'API 호출을 진행하고 있습니다...');
    try {
      const response = await fetch('/api/admin/test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(item.payload)
      });
      const result = await response.json();
      if (result.ok) {
        success += 1;
        updateApiTestItem(index, 'success', result.message || '실제 테스트 성공');
      } else {
        failed += 1;
        updateApiTestItem(index, 'error', result.message || '실제 테스트 실패');
      }
    } catch (error) {
      failed += 1;
      updateApiTestItem(index, 'error', '실제 테스트 실패: ' + error.message);
    }
    updateApiTestSummary(index + 1, items.length, index + 1 === items.length ? '완료' : '진행중');
  }
  return { success, failed };
}

function adminState() {
  return window.__ADMIN_STATE__ || { siteKeys: [], mappings: [], strategy: 'manual', top100Datasets: [], collectedDatasets: [] };
}

function setAdminSection(section) {
  try {
    sessionStorage.setItem('jobaplus-admin-section', section);
  } catch {}
  document.querySelectorAll('.admin-section').forEach((panel) => panel.classList.toggle('is-visible', panel.dataset.section === section));
  document.querySelectorAll('.menu-item').forEach((item) => item.classList.toggle('active', item.dataset.section === section));
}

function showKeyModal(keyId) {
  const state = adminState();
  const key = state.siteKeys.find((item) => String(item.id) === String(keyId)) || {
    id: '',
    datasetId: '',
    siteName: '',
    agencyName: '',
    keyAlias: '',
    keyValue: '',
    approvalStatus: '대기',
    authParamName: 'serviceKey',
    testUrl: '',
    testParamsJson: '{}',
    notes: ''
  };
  const preset = key.manualPreset || null;
  const presetInfo = preset
    ? '<section class="panel inner-panel">' +
        '<div class="row"><strong>매뉴얼 자동 프리셋</strong><span class="badge ok">적용 가능</span></div>' +
        '<p class="muted">' + escapeClientHtml(preset.title || '-') + '</p>' +
        '<div class="test-result-grid">' +
          '<div><span>Call Back URL</span><code>' + escapeClientHtml(preset.callbackUrl || '-') + '</code></div>' +
          '<div><span>인증 파라미터</span><code>' + escapeClientHtml(preset.authParamName || 'serviceKey') + '</code></div>' +
        '</div>' +
        '<div class="test-result-message"><span>기본 파라미터</span><pre>' + escapeClientHtml(JSON.stringify(preset.defaultParams || {}, null, 2)) + '</pre></div>' +
        '<div class="test-result-message"><span>요청 파라미터 목록</span><pre>' + escapeClientHtml((preset.requestParams || []).map((item) => item.nameEn + ' (' + item.nameKo + ') [required=' + item.required + '] sample=' + item.sample).join('\\n') || '-') + '</pre></div>' +
      '</section>'
    : '<section class="panel inner-panel"><div class="row"><strong>매뉴얼 자동 프리셋</strong><span class="badge warn">미매칭</span></div><p class="muted">현재 이 OpenAPI와 매칭된 수동 매뉴얼 프리셋이 없습니다.</p></section>';
  openModal(\`
    <div class="modal-card">
      <div class="row"><h3>공공데이터 OpenAPI 인증키 설정</h3><button class="ghost compact" data-action="modal-close">닫기</button></div>
      <form id="key-form">
        <input type="hidden" name="id" value="\${key.id || ''}" />
        <input type="hidden" name="datasetId" value="\${key.datasetId || ''}" />
        <div class="modal-grid">
          <label>기관명<input name="agencyName" value="\${key.agencyName || ''}" readonly /></label>
          <label>공공데이터 OpenAPI<input name="siteName" value="\${key.siteName || ''}" readonly required /></label>
          <label>키 별칭<input name="keyAlias" value="\${key.keyAlias || ''}" required /></label>
          <label>승인 상태<input name="approvalStatus" value="\${key.approvalStatus || '대기'}" /></label>
          <label>실제 인증키 값<input name="keyValue" value="\${key.keyValue || ''}" placeholder="실제 테스트용 키" /></label>
          <label>인증 파라미터명<input name="authParamName" value="\${key.authParamName || 'serviceKey'}" /></label>
          <label>데이터셋 ID<input value="\${key.datasetId || ''}" readonly /></label>
        </div>
        <label>테스트 URL<input name="testUrl" value="\${key.testUrl || ''}" placeholder="https://..." /></label>
        <div class="button-row">
          <button type="button" class="ghost compact" data-action="key-autofill" data-key-id="\${key.id || ''}">포털 페이지 자동설정</button>
        </div>
        <p class="muted">기본값은 공공데이터 OpenAPI 상세 URL이며, 실제 호출용 엔드포인트가 다를 경우 해당 URL로 수정합니다.</p>
        <label>테스트 파라미터 JSON<textarea name="testParamsJson">\${key.testParamsJson || '{}'}<\/textarea></label>
        <label>메모<textarea name="notes">\${key.notes || ''}<\/textarea></label>
        \${presetInfo}
        <section class="panel inner-panel test-result-panel" id="key-test-result">
          <div class="row">
            <strong>호출 테스트 결과</strong>
            <span class="badge">대기</span>
          </div>
          <div class="test-result-grid">
            <div><span>요청 URL</span><code id="key-test-url">-</code></div>
            <div><span>HTTP 상태</span><code id="key-test-status">-</code></div>
            <div><span>응답 시간</span><code id="key-test-duration">-</code></div>
            <div><span>응답 형식</span><code id="key-test-content-type">-</code></div>
          </div>
          <div class="test-result-message">
            <span>진단 메시지</span>
            <pre id="key-test-message">아직 테스트를 실행하지 않았습니다.</pre>
          </div>
          <div class="test-result-message">
            <span>응답 미리보기</span>
            <pre id="key-test-preview">-</pre>
          </div>
        </section>
        <div class="footer">
          <button type="button" class="ghost" data-action="modal-close">취소</button>
          <button type="button" class="ghost" data-action="key-save-test">저장 후 테스트</button>
          <button type="submit">저장</button>
        </div>
      </form>
    </div>
  \`);
  if (key.id && key.keyValue && (!key.testUrl || key.testUrl === key.sourceLink || key.testParamsJson === '{}')) {
    setTimeout(() => applyPortalAutoConfig(key.id, true), 0);
  }
}

function showMappingModal() {
  const state = adminState();
  const options = state.siteKeys.map((key) => '<option value="' + key.id + '">' + key.siteName + ' / ' + key.keyAlias + '</option>').join('');
  openModal(\`
    <div class="modal-card">
      <div class="row"><h3>데이터셋별 키 연결 관리</h3><button class="ghost compact" data-action="modal-close">닫기</button></div>
      <p class="muted">공공데이터 상위100 기준 목록의 OpenAPI만 대상으로 연결을 관리합니다. 각 데이터셋별로 사용할 사이트 키를 선택해 저장하세요.</p>
      <label>현재 전략
        <select id="mapping-strategy">
          <option value="manual" \${state.strategy === 'manual' ? 'selected' : ''}>수동 매핑</option>
          <option value="site-first" \${state.strategy === 'site-first' ? 'selected' : ''}>사이트 우선 자동</option>
          <option value="category" \${state.strategy === 'category' ? 'selected' : ''}>카테고리 자동</option>
        </select>
      </label>
      <div id="mapping-editor">\${state.mappings.map((mapping) => \`
        <div class="mapping">
          <div>
            <strong>\${mapping.rank}. \${mapping.apiName}</strong>
            <div class="muted">\${mapping.agencyName} / \${mapping.datasetId}</div>
          </div>
          <select data-mapping-id="\${mapping.id}" data-dataset-id="\${mapping.datasetId}" data-api-name="\${mapping.apiName.replaceAll('"', '&quot;')}">
            <option value="">미연결</option>
            \${options.replace('value="' + mapping.siteKeyId + '"', 'value="' + mapping.siteKeyId + '" selected')}
          </select>
        </div>
      \`).join('')}</div>
      <div class="footer">
        <button type="button" class="ghost" data-action="modal-close">취소</button>
        <button type="button" data-action="mapping-save">연결 저장</button>
      </div>
    </div>
  \`);
}

function showResetModal(recollect) {
  openModal(\`
    <div class="modal-card">
      <div class="row"><h3>\${recollect ? '초기화 후 재수집' : '데이터 초기화'}</h3><button class="ghost compact" data-action="modal-close">닫기</button></div>
      <form id="reset-form">
        <label><input type="checkbox" name="scope" value="api_cache" checked /> API 캐시</label>
        <label><input type="checkbox" name="scope" value="mock_profiles" checked /> 목업 개인정보 데이터</label>
        <label><input type="checkbox" name="scope" value="derived_profiles" checked /> 파생 프로필</label>
        <label><input type="checkbox" name="scope" value="test_logs" checked /> 테스트 로그</label>
        <label><input type="checkbox" name="scope" value="mappings" /> 데이터셋별 키 연결</label>
        <label><input type="checkbox" name="scope" value="site_keys" /> 인증키</label>
        <input type="hidden" name="recollect" value="\${recollect ? 'true' : 'false'}" />
        <div class="footer">
          <button type="button" class="ghost" data-action="modal-close">취소</button>
          <button type="submit">\${recollect ? '재수집 실행' : '초기화 실행'}</button>
        </div>
      </form>
    </div>
  \`);
}

function renderStructuredEntries(entries) {
  if (!entries || !entries.length) {
    return '<p class="muted">구조화해서 보여줄 수 있는 키-값 데이터가 없습니다.</p>';
  }
  const rows = entries.map((entry) =>
    '<tr>' +
      '<td><code>' + escapeClientHtml(entry.keyPath || '-') + '</code></td>' +
      '<td>' + escapeClientHtml(entry.valueType || '-') + '</td>' +
      '<td><code>' + escapeClientHtml(entry.preview || '-') + '</code></td>' +
    '</tr>'
  ).join('');
  return '<div class="structured-table-wrap"><table class="structured-table"><thead><tr><th>키 경로</th><th>값 형식</th><th>값 미리보기</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
}

function renderDatasetDetail(detail) {
  return '<div class="stack">' +
    '<article class="panel inner-panel">' +
      '<div class="row"><strong>' + escapeClientHtml(detail.title) + '</strong>' + '<span class="badge ' + (detail.warning ? 'bad' : 'ok') + '">' + escapeClientHtml(detail.format || '-') + '</span></div>' +
      '<p class="muted">' + escapeClientHtml(detail.agencyName) + '</p>' +
      '<div class="test-result-grid">' +
        '<div><span>요청 URL</span><code>' + escapeClientHtml(detail.requestUrl || '-') + '</code></div>' +
        '<div><span>HTTP 상태</span><code>' + (detail.httpStatus ?? '-') + '</code></div>' +
        '<div><span>레코드 수</span><code>' + (detail.recordCount ?? 0) + '</code></div>' +
        '<div><span>루트 타입</span><code>' + escapeClientHtml(detail.rootType || '-') + '</code></div>' +
      '</div>' +
      '<div class="test-result-message"><span>샘플 필드</span><pre>' + escapeClientHtml((detail.sampleFields || []).join(', ') || '-') + '</pre></div>' +
      '<div class="test-result-message"><span>상위 키</span><pre>' + escapeClientHtml((detail.topLevelKeys || []).join(', ') || '-') + '</pre></div>' +
      '<div class="test-result-message"><span>수집 메시지</span><pre>' + escapeClientHtml(detail.message || '-') + '</pre></div>' +
      '<div class="test-result-message"><span>경고/진단</span><pre>' + escapeClientHtml(detail.warning || '특이사항 없음') + '</pre></div>' +
      '<div class="test-result-message"><span>응답 미리보기</span><pre>' + escapeClientHtml(detail.preview || '-') + '</pre></div>' +
      '<div class="test-result-message"><span>실제 데이터 구성</span>' + renderStructuredEntries(detail.structuredEntries || []) + '</div>' +
    '</article>' +
  '</div>';
}

async function showDatasetDetailModal(datasetId) {
  openModal(
    '<div class="modal-card">' +
      '<div class="row"><h3>저장 데이터 분석</h3><button class="ghost compact" data-action="modal-close">닫기</button></div>' +
      '<div id="dataset-detail-body" class="stack"><article class="panel inner-panel"><p class="muted">저장된 데이터를 불러오고 있습니다.</p></article></div>' +
    '</div>'
  );
  try {
    const response = await fetch('/api/admin/dataset-detail?datasetId=' + encodeURIComponent(datasetId));
    if (!response.ok) throw new Error('저장된 데이터 상세를 불러오지 못했습니다.');
    const detail = await response.json();
    const body = document.getElementById('dataset-detail-body');
    if (body) body.innerHTML = renderDatasetDetail(detail);
  } catch (error) {
    const body = document.getElementById('dataset-detail-body');
    if (body) {
      body.innerHTML = '<article class="panel inner-panel"><p class="muted">' + escapeClientHtml(error.message) + '</p></article>';
    }
  }
}

function setKeyTestResult(result, pending) {
  const panel = document.getElementById('key-test-result');
  if (!panel) return;
  const badge = panel.querySelector('.badge');
  const url = document.getElementById('key-test-url');
  const status = document.getElementById('key-test-status');
  const duration = document.getElementById('key-test-duration');
  const contentType = document.getElementById('key-test-content-type');
  const message = document.getElementById('key-test-message');
  const preview = document.getElementById('key-test-preview');

  if (pending) {
    badge.textContent = '진행중';
    badge.className = 'badge warn';
    url.textContent = '-';
    status.textContent = '-';
    duration.textContent = '-';
    contentType.textContent = '-';
    message.textContent = '저장 후 API 호출 테스트를 진행하고 있습니다.';
    preview.textContent = '-';
    return;
  }

  badge.textContent = result.ok ? '성공' : '실패';
  badge.className = 'badge ' + (result.ok ? 'ok' : 'bad');
  url.textContent = result.requestUrl || '-';
  status.textContent = result.httpStatus ?? '-';
  duration.textContent = result.durationMs ? result.durationMs + ' ms' : '-';
  contentType.textContent = result.contentType || '-';
  message.textContent = result.message || '-';
  preview.textContent = result.bodyPreview || '-';
}

async function applyPortalAutoConfig(keyId, silent) {
  if (!keyId) return null;
  const response = await fetch('/api/admin/autofill', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ keyId })
  });
  const result = await response.json();
  if (!result.ok) {
    if (!silent) toast(result.message || '포털 자동설정에 실패했습니다.');
    return result;
  }
  const form = document.getElementById('key-form');
  if (form) {
    const testUrl = form.querySelector('[name="testUrl"]');
    const authParamName = form.querySelector('[name="authParamName"]');
    const testParamsJson = form.querySelector('[name="testParamsJson"]');
    if (testUrl) testUrl.value = result.serviceUrl || '';
    if (authParamName) authParamName.value = result.authParamName || 'serviceKey';
    if (testParamsJson) testParamsJson.value = result.testParamsJson || '{}';
  }
  await refreshAdminState();
  if (!silent) toast(result.message || '포털 페이지 자동설정을 적용했습니다.');
  return result;
}

async function saveKeyForm(testAfterSave) {
  const form = document.getElementById('key-form');
  if (!form) return null;
  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());
  const response = await fetch('/api/admin/key', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const result = await response.json();
  if (!result.ok) throw new Error(result.error || '저장에 실패했습니다.');

  if (!testAfterSave) {
    toast('공공데이터 OpenAPI 인증키를 저장했습니다.');
    closeModal();
    setTimeout(() => location.reload(), 400);
    return result;
  }

  setKeyTestResult({}, true);
  const testResponse = await fetch('/api/admin/test', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ keyId: result.id })
  });
  const testResult = await testResponse.json();
  setKeyTestResult(testResult, false);
  await refreshAdminState();
  toast(testResult.ok ? '저장 후 테스트 성공' : '저장 후 테스트 실패');
  return { save: result, test: testResult };
}

async function refreshAdminState() {
  const response = await fetch('/api/admin/status');
  const next = await response.json();
  window.__ADMIN_STATE__ = {
    siteKeys: next.siteKeys,
    mappings: next.mappings,
    strategy: next.strategy,
    top100Datasets: next.top100Datasets || [],
    collectedDatasets: next.collectedDatasets || []
  };
}

function recommendationState() {
  return window.__RECOMMENDATION_STATE__ || { profiles: [], interestAreas: [], regions: [], loginIds: [], collectedDatasets: [] };
}

function profileSummaryMarkup(profile) {
  if (!profile) {
    return '<div class="summary-empty"><p class="muted">일치하는 로그인 ID가 없습니다. 등록된 ID를 선택하거나 목업 데이터를 불러와 주세요.</p></div>';
  }
  const fieldCard = (label, value) =>
    '<article class="info"><span>' + escapeClientHtml(label) + '</span><strong>' + escapeClientHtml(value || '-') + '</strong></article>';
  const topPersonal = [
    ['성명', profile.fullName],
    ['성별', profile.gender],
    ['출생년도', profile.birthYear]
  ];
  const bottomPersonal = [
    ['주소', profile.address],
    ['연락처', (profile.phone || '-') + ' / ' + (profile.mobile || '-')],
    ['이메일', profile.email],
    ['희망지역', profile.desiredRegion]
  ];
  const educationCards = (profile.educations || []).map((item) =>
    '<section class="summary-card">' +
      '<div class="row"><strong>' + escapeClientHtml(item.schoolLevel) + '</strong><span class="badge ' + (item.isHighest ? 'ok' : 'warn') + '">' + (item.isHighest ? '최종학력' : '학력') + '</span></div>' +
      '<div class="summary-grid compact-grid">' +
        fieldCard('학교명', item.schoolName) +
        fieldCard('입학일', item.admissionDate) +
        fieldCard('졸업일', item.graduationDate) +
        fieldCard('학력/학점', item.gradeText) +
        fieldCard('학과', item.majorName || '-') +
        fieldCard('부전공', item.minorName || '-') +
      '</div>' +
    '</section>'
  ).join('') || '<p class="muted">학력 정보가 없습니다.</p>';
  const certificateCards = (profile.certificates || []).map((item) =>
    '<section class="summary-card">' +
      '<div class="row"><strong>' + escapeClientHtml(item.certificateName) + '</strong><span class="badge ok">' + escapeClientHtml(item.issuerName || '-') + '</span></div>' +
      '<div class="summary-grid compact-grid">' +
        fieldCard('자격증명', item.certificateName) +
        fieldCard('취득일자', item.acquiredDate) +
        fieldCard('자격번호', item.certificateNumber) +
        fieldCard('발급기관', item.issuerName) +
      '</div>' +
    '</section>'
  ).join('') || '<p class="muted">자격증 정보가 없습니다.</p>';
  const employmentRows = (profile.employmentHistory || []).map((item) =>
    '<tr>' +
      '<td>' + escapeClientHtml(item.companyName) + '</td>' +
      '<td>' + escapeClientHtml(item.employmentPeriod || '-') + '</td>' +
      '<td>' + escapeClientHtml(item.insuranceAcquiredDate || '-') + '</td>' +
      '<td>' + escapeClientHtml(item.insuranceLostDate || '-') + '</td>' +
      '<td><span class="badge ' + (item.isCurrent ? 'ok' : 'warn') + '">' + escapeClientHtml(item.employmentStatus || '-') + '</span></td>' +
    '</tr>'
  ).join('') || '<tr><td colspan="5" class="muted">경력 사항이 없습니다.</td></tr>';
  const capabilityCards = (profile.employmentHistory || []).map((item) =>
    '<section class="summary-card">' +
      '<div class="row"><strong>' + escapeClientHtml(item.companyName) + '</strong><span class="badge ' + (item.isCurrent ? 'ok' : 'warn') + '">' + escapeClientHtml(item.positionTitle || '-') + '</span></div>' +
      '<div class="summary-grid compact-grid">' +
        fieldCard('회사명', item.companyName) +
        fieldCard('재직기간', item.employmentPeriod || '-') +
        fieldCard('직급/직책', item.positionTitle || '-') +
        fieldCard('재직여부', item.employmentStatus || '-') +
        fieldCard('직종', item.jobType || '-') +
        fieldCard('임금', item.wageText || '-') +
      '</div>' +
      '<div class="test-result-message"><span>주요 직무</span><pre>' + escapeClientHtml(item.mainDuties || '-') + '</pre></div>' +
      '<div class="test-result-message"><span>기타 사항</span><pre>' + escapeClientHtml(item.notes || '-') + '</pre></div>' +
    '</section>'
  ).join('') || '<p class="muted">보유 역량 참고용 경력 카드가 없습니다.</p>';

  return '<section class="stack">' +
    '<details class="fold-panel" open>' +
      '<summary><span>인적 사항</span><div class="button-row"><span class="badge ok">' + escapeClientHtml(profile.interestArea || '-') + '</span><span class="badge warn">ID ' + escapeClientHtml(profile.loginId) + '</span></div></summary>' +
      '<p class="muted">로그인 ID ' + escapeClientHtml(profile.loginId) + ' 기준 개인정보 연동 결과</p>' +
      '<div class="summary-grid summary-grid-3 compact-grid">' + topPersonal.map(([label, value]) => fieldCard(label, value)).join('') + '</div>' +
      '<div class="summary-grid compact-grid">' + bottomPersonal.map(([label, value]) => fieldCard(label, value)).join('') + '</div>' +
    '</details>' +
    '<details class="fold-panel" open><summary><span>학력 정보</span><span class="badge warn">' + ((profile.educations || []).length) + '건</span></summary><div class="stack">' + educationCards + '</div></details>' +
    '<details class="fold-panel" open><summary><span>자격증 정보</span><span class="badge ok">' + ((profile.certificates || []).length) + '건</span></summary><div class="stack">' + certificateCards + '</div></details>' +
    '<details class="fold-panel" open><summary><span>경력 사항</span><span class="badge ok">고용보험 이력 ' + ((profile.employmentHistory || []).length) + '건</span></summary><table><thead><tr><th>회사명</th><th>근무기간</th><th>취득일</th><th>상실일</th><th>재직 상태</th></tr></thead><tbody>' + employmentRows + '</tbody></table><div class="stack">' + capabilityCards + '</div></details>' +
  '</section>';
}

function findProfileByLoginId(loginId) {
  const value = String(loginId || '').trim();
  return recommendationState().profiles.find((item) => item.loginId === value) || null;
}

function syncProfileSummary(profile) {
  const root = document.getElementById('profile-summary-root');
  if (root) root.innerHTML = profileSummaryMarkup(profile);
  const context = document.getElementById('recommendation-context');
  if (context) {
    context.textContent = profile
      ? (profile.fullName + ' / ' + (profile.interestArea || '-') + ' / ' + (profile.desiredRegion || '-') + ' 기준 추천 대기 중')
      : '추천 실행 전';
  }
}

function syncProfileFromInput() {
  const input = document.getElementById('login-id-input');
  if (!input) return null;
  const profile = findProfileByLoginId(input.value);
  if (profile) {
    const interestSelect = document.getElementById('interest-area-select');
    const regionSelect = document.getElementById('desired-region-select');
    if (interestSelect && profile.interestArea) interestSelect.value = profile.interestArea;
    if (regionSelect && profile.desiredRegion) regionSelect.value = profile.desiredRegion;
  }
  syncProfileSummary(profile);
  return profile;
}

function applyState() {
  return window.__APPLY_STATE__ || { type: 'job', profileLogin: '', selectedTitle: '' };
}

function buildRecommendationResult(profile, interest, region) {
  const datasets = recommendationState().collectedDatasets || [];
  const evidenceTitles = datasets.filter((item) => item.fetched).slice(0, 4).map((item) => item.title);
  const highestEducation = (profile?.educations || []).find((item) => item.isHighest) || (profile?.educations || []).slice(-1)[0];
  const topCertificate = profile?.certificates?.[0];
  const currentCareer = profile?.employmentHistory?.[0];
  const certificateTracks = [
    {
      keywords: ["회계", "경영", "사무", "재무"],
      certificate: "전산회계 2급",
      examWindow: "다음 회차 필기 접수 예상 2~4주 이내",
      eligibility: "학력 제한 없이 응시 가능",
      course: "회계 기초 + 전산회계 실습 과정",
      studyPlan: "4주 학습계획: 회계원리 -> 분개 연습 -> 기출 풀이 -> 실전 모의고사"
    },
    {
      keywords: ["IT", "개발", "데이터", "디지털", "AI"],
      certificate: "정보처리기능사",
      examWindow: "다음 회차 필기 일정 확인 필요",
      eligibility: "일반적으로 응시 가능, 세부 회차 공고 확인 필요",
      course: "기초 프로그래밍 + 데이터베이스 입문 과정",
      studyPlan: "6주 학습계획: 컴퓨터 일반 -> SQL 기초 -> 알고리즘 기초 -> 기출 정리"
    },
    {
      keywords: ["디자인", "콘텐츠", "영상", "편집"],
      certificate: "컴퓨터그래픽스운용기능사",
      examWindow: "실기 포함 연간 회차 운영",
      eligibility: "응시 제한이 낮아 입문자 준비 가능",
      course: "포토샵/일러스트 실무 + 포트폴리오 기초 과정",
      studyPlan: "5주 학습계획: 디자인 툴 기본 -> 실습 과제 -> 공개문제 풀이 -> 실기 준비"
    },
    {
      keywords: ["기계", "설비", "생산", "전기", "시설"],
      certificate: "전기기능사",
      examWindow: "정기 기능사 회차 기준 접수 일정 확인 필요",
      eligibility: "기능사 등급은 보통 응시 제한이 낮음",
      course: "전기이론 + 배선 실습 과정",
      studyPlan: "8주 학습계획: 전기이론 -> 회로 계산 -> 실습 안전교육 -> 기출/모의"
    },
    {
      keywords: ["요리", "외식", "조리", "식품"],
      certificate: "한식조리기능사",
      examWindow: "상시/정기 회차 확인 필요",
      eligibility: "입문자도 응시 가능",
      course: "조리기초 + 위생관리 + 실기 과정",
      studyPlan: "4주 학습계획: 위생/재료 -> 조리순서 암기 -> 품목별 실습 -> 실전 점검"
    }
  ];
  const interestText = ((interest || "") + " " + (profile?.interestArea || "")).trim();
  const track = certificateTracks.find((item) => item.keywords.some((keyword) => interestText.includes(keyword))) || certificateTracks[0];
  const recommendedCertificate = track.certificate;
  const eligibilityHint = highestEducation?.schoolName
    ? (highestEducation.schoolName + (highestEducation.majorName ? " " + highestEducation.majorName : "") + " 기준으로 세부 응시자격을 확인합니다.")
    : "학력 정보가 부족해 세부 응시자격은 추가 확인이 필요합니다.";
  const studyTimeHint = profile?.employmentHistory?.some((item) => item.employmentStatus === "재직중")
    ? "재직 중 상태를 반영해 퇴근 후 학습 가능한 단기 계획을 우선 제안합니다."
    : "학습 가능 시간을 넓게 활용할 수 있는 집중형 계획을 우선 제안합니다.";
  return {
    profileName: profile?.fullName || '선택 사용자',
    flow: [
      '개인정보 요약에서 학력, 자격증, 경력사항을 정리했습니다.',
      '수집된 공공데이터 OpenAPI 결과에서 자격증, 시험일정, 응시자격 데이터를 우선 참고했습니다.',
      '희망지역과 관심영역을 반영해 추천 자격증과 학습계획 우선순위를 계산했습니다.'
    ],
    evidenceTitles,
    cards: [
      {
        type: 'certificate',
        title: recommendedCertificate + ' 추천',
        reason: '관심영역, 보유 자격증, 학력, 경력 정보를 바탕으로 지금 준비하기 가장 적합한 자격증을 우선 추천했습니다.',
        bullets: [
          '관심영역 기준: ' + (interest || profile?.interestArea || '-'),
          '학력 기준: ' + (highestEducation?.schoolName || '-') + (highestEducation?.majorName ? ' / ' + highestEducation.majorName : ''),
          '보유 자격증 기준: ' + (topCertificate?.certificateName || '신규 준비 가능'),
          '연계 공공데이터: ' + (evidenceTitles[0] || '국가자격 / 종목 목록 데이터')
        ],
        action: 'certificate-open',
        actionLabel: '자격증 상세 보기'
      },
      {
        type: 'exam',
        title: recommendedCertificate + ' 시험일정',
        reason: '추천 자격증의 시험/접수 일정을 먼저 확인해야 학습계획을 현실적으로 세울 수 있습니다.',
        bullets: [
          '예상 일정: ' + track.examWindow,
          '희망지역 반영: ' + (region || '-'),
          '연계 공공데이터: ' + (evidenceTitles[1] || '국가자격 시험일정 조회 서비스')
        ],
        action: 'exam-open',
        actionLabel: '시험일정 보기'
      },
      {
        type: 'eligibility',
        title: recommendedCertificate + ' 응시자격',
        reason: '학력과 경력 정보를 기준으로 응시 가능 여부와 추가 확인이 필요한 항목을 먼저 판단합니다.',
        bullets: [
          '응시자격 요약: ' + track.eligibility,
          eligibilityHint,
          '연계 공공데이터: ' + (evidenceTitles[2] || '응시자격 항목 정보')
        ],
        action: 'eligibility-open',
        actionLabel: '응시자격 확인'
      },
      {
        type: 'study',
        title: recommendedCertificate + ' 학습계획',
        reason: '시험일정과 현재 이력 정보를 기준으로 바로 실행할 수 있는 학습 흐름을 제안합니다.',
        bullets: [
          '학습 흐름: ' + track.studyPlan,
          studyTimeHint,
          '연계 교육과정: ' + track.course
        ],
        action: 'study-open',
        actionLabel: '학습계획 보기'
      }
    ]
  };
}

function recommendationSummaryMarkup(result) {
  const flow = result.flow.map((text, index) =>
    '<div class="flow-line"><div class="flow-step">' + (index + 1) + '</div><div class="smart-box">' + escapeClientHtml(text) + '</div></div>'
  ).join('');
  const actionClassMap = {
    'certificate-open': 'ok',
    'exam-open': 'info',
    'eligibility-open': 'warn',
    'study-open': 'ok',
    'course-open': 'info'
  };
  const cards = result.cards.map((card, index) =>
    '<section class="result-card">' +
      '<div class="row"><h3>' + escapeClientHtml((index + 1) + '. ' + card.title) + '</h3><span class="badge ' + (actionClassMap[card.action] || 'warn') + '">' + escapeClientHtml(card.actionLabel) + '</span></div>' +
      '<p class="muted">' + escapeClientHtml(card.reason) + '</p>' +
      '<div class="meta">' + card.bullets.map((item) => '<span class="badge">' + escapeClientHtml(item) + '</span>').join('') + '</div>' +
      '<div class="actions">' +
        '<button class="' + (card.action === 'certificate-open' || card.action === 'study-open' ? '' : 'secondary') + '" data-action="' + escapeClientHtml(card.action) + '" data-title="' + escapeClientHtml(card.title) + '" data-profile-login="' + escapeClientHtml(document.getElementById('login-id-input')?.value || '') + '">' + escapeClientHtml(card.actionLabel) + '</button>' +
      '</div>' +
    '</section>'
  ).join('');
  return '<section class="summary-card"><div class="row"><strong>추천 과정 흐름</strong><span class="badge ok">근거 표시</span></div><div class="recommend-flow">' + flow + '</div></section>' +
    '<section class="summary-card"><div class="row"><strong>추천에 사용한 공공데이터 근거</strong><span class="badge warn">' + result.evidenceTitles.length + '건</span></div><div class="meta">' + (result.evidenceTitles.length ? result.evidenceTitles.map((item) => '<span class="badge">' + escapeClientHtml(item) + '</span>').join('') : '<span class="muted">아직 실제 수집된 데이터가 없습니다.</span>') + '</div></section>' +
    '<div class="stack">' + cards + '</div>';
}

function showRecommendationLoadingModal() {
  openModal(
    '<div class="modal-card">' +
      '<div><span class="screen-tag">화면 03-03 · 추천 결과 팝업</span></div>' +
      '<div class="row"><h3>추천 실행</h3><button class="ghost compact" data-action="modal-close">닫기</button></div>' +
      '<div id="recommendation-modal-body" class="spinner-wrap">' +
        '<div class="spinner"></div>' +
        '<strong>추천 실행을 위한 AI 분석을 진행 중입니다.</strong>' +
        '<p class="muted">학력, 자격증, 경력, 관심영역과 수집된 공공데이터를 기반으로 자격증 추천과 학습 흐름을 분석하고 있습니다. 잠시만 기다려 주세요.</p>' +
      '</div>' +
    '</div>'
  );
}

function showRecommendationResultModal(result) {
  const body = document.getElementById('recommendation-modal-body');
  if (!body) return;
  body.className = 'stack';
  body.innerHTML = recommendationSummaryMarkup(result);
}

function showCertificatePopup(title, profileLogin) {
  openModal(
    '<div class="modal-card">' +
      '<div class="row"><h3>추천 자격증 상세</h3><button class="ghost compact" data-action="modal-close">닫기</button></div>' +
      '<section class="summary-card">' +
        '<div class="row"><strong>' + escapeClientHtml(title) + '</strong><span class="badge ok">1순위 추천</span></div>' +
        '<p class="muted">현재 프로필 기준으로 가장 먼저 검토할 자격증입니다. 시험일정, 응시자격, 연계 교육과정, 학습계획을 이어서 확인하는 흐름을 권장합니다.</p>' +
        '<div class="summary-grid compact-grid">' +
          '<article class="info"><span>추천 기준</span><strong>관심영역 + 학력 + 보유 자격증</strong></article>' +
          '<article class="info"><span>다음 단계</span><strong>시험일정 확인</strong></article>' +
          '<article class="info"><span>응시 검토</span><strong>응시자격 조건 체크</strong></article>' +
          '<article class="info"><span>준비 흐름</span><strong>학습계획 생성</strong></article>' +
        '</div>' +
        '<div class="actions"><button data-action="exam-open" data-title="' + escapeClientHtml(title) + '" data-profile-login="' + escapeClientHtml(profileLogin || '') + '">시험일정 이어서 보기</button></div>' +
      '</section>' +
    '</div>'
  );
}

function showExamPopup(title) {
  openModal(
    '<div class="modal-card">' +
      '<div class="row"><h3>시험일정 안내</h3><button class="ghost compact" data-action="modal-close">닫기</button></div>' +
      '<section class="summary-card">' +
        '<div class="row"><strong>' + escapeClientHtml(title) + '</strong><span class="badge info">시험일정 확인</span></div>' +
        '<p class="muted">수집된 공공데이터 기준으로 접수일, 시험일, 합격자 발표일을 연결해 확인해야 합니다. 아직 세부 일정 데이터가 없는 경우 최근 수집 상태와 함께 표시합니다.</p>' +
        '<div class="summary-grid compact-grid">' +
          '<article class="info"><span>확인 항목</span><strong>접수일 / 시험일 / 발표일</strong></article>' +
          '<article class="info"><span>권장 행동</span><strong>목표 시험 회차 선택</strong></article>' +
          '<article class="info"><span>지역 반영</span><strong>희망지역 시험장 확인</strong></article>' +
          '<article class="info"><span>후속 단계</span><strong>응시자격 확인</strong></article>' +
        '</div>' +
      '</section>' +
    '</div>'
  );
}

function showEligibilityPopup(title) {
  openModal(
    '<div class="modal-card">' +
      '<div class="row"><h3>응시자격 확인</h3><button class="ghost compact" data-action="modal-close">닫기</button></div>' +
      '<section class="summary-card">' +
        '<div class="row"><strong>' + escapeClientHtml(title) + '</strong><span class="badge warn">조건 점검</span></div>' +
        '<p class="muted">학력, 관련학과, 경력기간, 예외 규정을 함께 확인해야 합니다. 현재 프로필의 학력과 경력은 반영했지만 실제 공고 회차의 상세조건은 공식 데이터를 다시 확인해야 합니다.</p>' +
        '<div class="summary-grid compact-grid">' +
          '<article class="info"><span>학력 기준</span><strong>프로필 학력 데이터 반영</strong></article>' +
          '<article class="info"><span>경력 기준</span><strong>고용보험 이력 반영</strong></article>' +
          '<article class="info"><span>확인 필요</span><strong>회차별 예외 조건</strong></article>' +
          '<article class="info"><span>후속 단계</span><strong>학습계획 생성</strong></article>' +
        '</div>' +
      '</section>' +
    '</div>'
  );
}

function showStudyPlanPopup(title) {
  openModal(
    '<div class="modal-card">' +
      '<div class="row"><h3>학습계획 안내</h3><button class="ghost compact" data-action="modal-close">닫기</button></div>' +
      '<section class="summary-card">' +
        '<div class="row"><strong>' + escapeClientHtml(title) + '</strong><span class="badge ok">학습계획</span></div>' +
        '<p class="muted">추천 자격증의 시험일정과 현재 프로필을 기준으로 주차별 학습계획을 생성하는 화면으로 이어질 수 있도록 설계된 영역입니다. 현재는 목업 흐름으로 학습계획 구조를 우선 제공합니다.</p>' +
        '<div class="summary-grid compact-grid">' +
          '<article class="info"><span>1주차</span><strong>기초 개념 정리</strong></article>' +
          '<article class="info"><span>2주차</span><strong>핵심 문제 유형 학습</strong></article>' +
          '<article class="info"><span>3주차</span><strong>기출/공개문제 풀이</strong></article>' +
          '<article class="info"><span>4주차</span><strong>약점 복습 및 모의 점검</strong></article>' +
        '</div>' +
      '</section>' +
    '</div>'
  );
}

function showEducationPopup(title, profileLogin) {
  openModal(
    '<div class="modal-card">' +
      '<div class="row"><h3>교육 신청 사이트 안내</h3><button class="ghost compact" data-action="modal-close">닫기</button></div>' +
      '<section class="summary-card"><div class="row"><strong>' + escapeClientHtml(title) + '</strong><span class="badge ok">목업 신청</span></div><p class="muted">교육 신청 사이트 형태를 참고한 팝업입니다. 아래 버튼으로 교육 신청 화면으로 이동할 수 있습니다.</p><div class="summary-grid compact-grid"><article class="info"><span>신청방식</span><strong>로컬 신청서 작성</strong></article><article class="info"><span>연계상태</span><strong>외부 사이트 미연동</strong></article><article class="info"><span>준비서류</span><strong>기본 프로필, 학력, 경력</strong></article><article class="info"><span>다음 단계</span><strong>교육 신청서 확인</strong></article></div><div class="actions"><a class="button" href="/apply?type=education&profile=' + encodeURIComponent(profileLogin || '') + '&title=' + encodeURIComponent(title) + '">교육 신청 화면 열기</a></div></section>' +
    '</div>'
  );
}

function showJobPopup(title, profileLogin) {
  openModal(
    '<div class="modal-card">' +
      '<div class="row"><h3>취업 신청 안내</h3><button class="ghost compact" data-action="modal-close">닫기</button></div>' +
      '<section class="summary-card"><div class="row"><strong>' + escapeClientHtml(title) + '</strong><span class="badge warn">목업 지원</span></div><p class="muted">지원 기관 정보 확인 후 이력서를 작성하고 최종 지원 준비를 진행할 수 있습니다.</p><div class="summary-grid compact-grid"><article class="info"><span>기관명</span><strong>공공데이터 연계 채용센터</strong></article><article class="info"><span>지원방식</span><strong>로컬 이력서 작성</strong></article><article class="info"><span>필수준비</span><strong>이력서, 자기소개서</strong></article><article class="info"><span>다음 단계</span><strong>취업 신청 화면 이동</strong></article></div><div class="actions"><a class="button secondary" href="/apply?type=job&profile=' + encodeURIComponent(profileLogin || '') + '&title=' + encodeURIComponent(title) + '">취업 신청 화면 열기</a></div></section>' +
    '</div>'
  );
}

function collectResumePayload() {
  const type = applyState().type || 'job';
  if (type === 'education') {
    return {
      courseTitle: document.getElementById('education-course-title')?.value || '',
      applicantName: document.getElementById('education-applicant-name')?.value || '',
      mobile: document.getElementById('education-mobile')?.value || '',
      email: document.getElementById('education-email')?.value || '',
      desiredRegion: document.getElementById('education-region')?.value || '',
      highestEducation: document.getElementById('education-highest')?.value || '',
      learningGoal: document.getElementById('education-goal')?.value || '',
      priorExperience: document.getElementById('education-experience')?.value || '',
      supportMemo: document.getElementById('education-memo')?.value || ''
    };
  }
  return {
    subject: document.getElementById('resume-subject')?.value || '',
    name: document.getElementById('resume-name')?.value || '',
    gender: document.getElementById('resume-gender')?.value || '',
    birthYear: document.getElementById('resume-birth-year')?.value || '',
    contact: document.getElementById('resume-contact')?.value || '',
    email: document.getElementById('resume-email')?.value || '',
    address: document.getElementById('resume-address')?.value || '',
    educationText: document.getElementById('resume-education')?.value || '',
    certificateText: document.getElementById('resume-certificates')?.value || '',
    careerText: document.getElementById('resume-career')?.value || '',
    coverLetter: document.getElementById('resume-cover-letter')?.value || '',
    hopeType: document.getElementById('resume-hope-type')?.value || '',
    hopeRegion: document.getElementById('resume-hope-region')?.value || '',
    hopeSalary: document.getElementById('resume-hope-salary')?.value || '',
    hopeRole: document.getElementById('resume-hope-role')?.value || ''
  };
}

function showResumePreview(type) {
  const payload = collectResumePayload();
  const title = type === 'education' ? '교육 신청서 미리보기' : '이력서 미리보기';
  const lines = Object.entries(payload).map(([key, value]) => '<div class="test-result-message"><span>' + escapeClientHtml(key) + '</span><pre>' + escapeClientHtml(String(value || '-')) + '</pre></div>').join('');
  openModal('<div class="modal-card"><div class="row"><h3>' + title + '</h3><button class="ghost compact" data-action="modal-close">닫기</button></div><div class="stack">' + lines + '</div></div>');
}

function showSaveResultModal(message, payload) {
  const lines = Object.entries(payload).slice(0, 6).map(([key, value]) =>
    '<div class="test-result-message"><span>' + escapeClientHtml(key) + '</span><pre>' + escapeClientHtml(String(value || '-')) + '</pre></div>'
  ).join('');
  openModal(
    '<div class="modal-card">' +
      '<div class="row"><h3>저장 완료</h3><button class="ghost compact" data-action="modal-close">닫기</button></div>' +
      '<section class="summary-card"><div class="row"><strong>로컬 저장 결과</strong><span class="badge ok">완료</span></div><p class="muted">' + escapeClientHtml(message) + '</p>' + lines + '</section>' +
    '</div>'
  );
}

function showSubmitReadyModal(type) {
  const title = type === 'education' ? '교육 신청 준비 완료' : '취업 지원 준비 완료';
  const checks = type === 'education'
    ? ['신청자 정보 확인', '교육과정명 확인', '학습 목표 작성', '관련 경험 보강', '신청 메모 검토']
    : ['지원자 정보 확인', '학력/경력/자격증 검토', '자기소개서 보강', '희망근무조건 확인', '이력서 최종 저장'];
  openModal(
    '<div class="modal-card">' +
      '<div class="row"><h3>' + title + '</h3><button class="ghost compact" data-action="modal-close">닫기</button></div>' +
      '<section class="summary-card"><div class="row"><strong>최종 제출 전 체크리스트</strong><span class="badge warn">검토</span></div><div class="stack">' +
        checks.map((item, index) => '<div class="flow-line"><div class="flow-step">' + (index + 1) + '</div><div class="smart-box">' + escapeClientHtml(item) + '</div></div>').join('') +
      '</div></section>' +
    '</div>'
  );
}

async function saveApplyDraft(type) {
  const state = applyState();
  const payload = collectResumePayload();
  const response = await fetch('/api/resume/save', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      type,
      loginId: state.profileLogin || (document.getElementById('login-id-input')?.value || ''),
      body: payload
    })
  });
  const result = await response.json();
  toast(result.message || '저장했습니다.');
  showSaveResultModal(result.message || '저장했습니다.', payload);
}

document.addEventListener('DOMContentLoaded', () => {
  try {
    const savedSection = sessionStorage.getItem('jobaplus-admin-section');
    if (savedSection) setAdminSection(savedSection);
  } catch {}
  syncProfileFromInput();
});

document.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;

  if (action === 'modal-close') return closeModal();
  if (action === 'refresh') return location.reload();
  if (action === 'admin-section') return setAdminSection(target.dataset.section);
  if (action === 'dataset-detail') return showDatasetDetailModal(target.dataset.datasetId);
  if (action === 'key-edit') return showKeyModal(target.dataset.keyId);
  if (action === 'key-autofill') {
    try {
      await applyPortalAutoConfig(target.dataset.keyId, false);
    } catch (error) {
      toast(error.message || '포털 자동설정에 실패했습니다.');
    }
    return;
  }
  if (action === 'key-save-test') {
    try {
      await saveKeyForm(true);
    } catch (error) {
      setKeyTestResult({ ok: false, message: error.message }, false);
      toast('저장 후 테스트 실패');
    }
    return;
  }
  if (action === 'reset') return showResetModal(false);
  if (action === 'reset-recollect') return showResetModal(true);

  if (action === 'key-delete') {
    if (!confirm('선택한 OpenAPI 행의 인증키와 호출 설정을 초기화할까요?')) return;
    const response = await fetch('/api/admin/key?id=' + target.dataset.keyId, { method: 'DELETE' });
    const result = await response.json();
    if (result.ok) location.reload();
    return;
  }

  if (action === 'api-test-all') {
    const state = adminState();
    const candidates = state.siteKeys.filter((item) => item.keyValue && item.testUrl);
    if (!candidates.length) return toast('공공데이터 OpenAPI별 인증키 값과 테스트 URL이 설정된 대상이 없습니다.');
    const items = candidates.map((key) => ({
      label: key.agencyName + ' / ' + key.siteName,
      payload: { keyId: key.id }
    }));
    showApiTestModal('전체 API 호출 테스트', items);
    const { success, failed } = await runApiTests(items);
    await refreshAdminState();
    toast('API 호출 전체 테스트 완료: 성공 ' + success + '건, 실패 ' + failed + '건');
    return;
  }
  if (action === 'collect-all') {
    const state = adminState();
    const candidates = state.siteKeys.filter((item) => item.keyValue && item.testUrl);
    if (!candidates.length) return toast('실제 수집 가능한 OpenAPI 설정이 없습니다.');
    const items = candidates.map((key) => ({
      label: key.agencyName + ' / ' + key.siteName,
      payload: { keyId: key.id }
    }));
    showApiTestModal('전체 OpenAPI 데이터 저장', items);
    let success = 0;
    let failed = 0;
    updateApiTestSummary(0, items.length, '진행중');
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      updateApiTestItem(index, 'running', '실제 데이터를 수집하고 SQLite에 저장하고 있습니다...');
      try {
        const response = await fetch('/api/admin/collect', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(item.payload)
        });
        const result = await response.json();
        if (result.ok) {
          success += 1;
          updateApiTestItem(index, 'success', (result.message || '저장 성공') + ' / 형식: ' + (result.format || '-') + ' / 레코드: ' + (result.recordCount ?? 0));
        } else {
          failed += 1;
          updateApiTestItem(index, 'error', result.message || '저장 실패');
        }
      } catch (error) {
        failed += 1;
        updateApiTestItem(index, 'error', '저장 실패: ' + error.message);
      }
      updateApiTestSummary(index + 1, items.length, index + 1 === items.length ? '완료' : '진행중');
    }
    await refreshAdminState();
    toast('전체 데이터 저장 완료: 성공 ' + success + '건, 실패 ' + failed + '건');
    return;
  }
  if (action === 'collect-key') {
    const row = target.closest('tr');
    const label = row ? Array.from(row.querySelectorAll('td')).slice(0, 2).map((cell) => cell.textContent.trim()).join(' / ') : '선택한 OpenAPI';
    showApiTestModal('단건 OpenAPI 데이터 저장', [{ label, payload: { keyId: target.dataset.keyId } }]);
    updateApiTestItem(0, 'running', '실제 데이터를 수집하고 SQLite에 저장하고 있습니다...');
    try {
      const response = await fetch('/api/admin/collect', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ keyId: target.dataset.keyId })
      });
      const result = await response.json();
      updateApiTestItem(0, result.ok ? 'success' : 'error', (result.message || '-') + ' / 형식: ' + (result.format || '-') + ' / 레코드: ' + (result.recordCount ?? 0));
      updateApiTestSummary(1, 1, '완료');
      await refreshAdminState();
      toast(result.ok ? '데이터 저장 완료' : '데이터 저장 실패');
    } catch (error) {
      updateApiTestItem(0, 'error', '데이터 저장 실패: ' + error.message);
      updateApiTestSummary(1, 1, '완료');
      toast('데이터 저장 실패');
    }
    return;
  }
  if (action === 'api-test-key') {
    const row = target.closest('tr');
    const label = row ? Array.from(row.querySelectorAll('td')).slice(0, 2).map((cell) => cell.textContent.trim()).join(' / ') : '선택한 OpenAPI';
    const items = [{ label, payload: { keyId: target.dataset.keyId } }];
    showApiTestModal('단건 API 호출 테스트', items);
    const result = await runApiTests(items);
    await refreshAdminState();
    toast(result.failed ? '실제 테스트 실패' : '실제 테스트 성공');
    return;
  }

  if (action === 'mapping-save') {
    const mappings = Array.from(document.querySelectorAll('#mapping-editor select')).map((select) => ({
      id: select.dataset.mappingId,
      datasetId: select.dataset.datasetId,
      apiName: select.dataset.apiName,
      siteKeyId: select.value,
      status: select.value ? 'connected' : 'unconnected'
    })).filter((item) => item.siteKeyId || String(item.id).startsWith('virtual:') === false);
    const strategy = document.getElementById('mapping-strategy').value;
    const response = await fetch('/api/admin/mapping', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ strategy, mappings })
    });
    const result = await response.json();
    if (result.ok) {
      toast('데이터셋별 키 연결을 저장했습니다.');
      closeModal();
      setTimeout(() => location.reload(), 400);
    }
    return;
  }

  if (action === 'recommend') {
    const profile = syncProfileFromInput();
    const interest = document.getElementById('interest-area-select')?.value || '-';
    const region = document.getElementById('desired-region-select')?.value || '-';
    const summaryRoot = document.getElementById('recommendation-summary-root');
    showRecommendationLoadingModal();
    const result = buildRecommendationResult(profile, interest, region);
    await new Promise((resolve) => setTimeout(resolve, 1200));
    showRecommendationResultModal(result);
    if (summaryRoot) summaryRoot.innerHTML = recommendationSummaryMarkup(result);
    const context = document.getElementById('recommendation-context');
    if (context) {
      context.textContent = (profile ? profile.fullName : '선택 사용자') + ' / ' + interest + ' / ' + region + ' 기준으로 추천 결과를 생성했습니다.';
    }
    return toast('추천을 실행했습니다. 자격증, 시험일정, 응시자격, 학습계획 순서로 갱신했습니다.');
  }
  if (action === 'mock-profile') {
    const state = recommendationState();
    const input = document.getElementById('login-id-input');
    if (input && state.loginIds.length) input.value = state.loginIds[0];
    syncProfileFromInput();
    return toast('목업 개인정보 연동 상태로 전환했습니다.');
  }
  if (action === 'certificate-open') return showCertificatePopup(target.dataset.title || '추천 자격증', target.dataset.profileLogin || '');
  if (action === 'exam-open') return showExamPopup(target.dataset.title || '추천 자격증 시험일정');
  if (action === 'eligibility-open') return showEligibilityPopup(target.dataset.title || '추천 자격증 응시자격');
  if (action === 'study-open') return showStudyPlanPopup(target.dataset.title || '추천 자격증 학습계획');
  if (action === 'education-open') return showEducationPopup(target.dataset.title || '추천 교육과정', target.dataset.profileLogin || '');
  if (action === 'job-open') return showJobPopup(target.dataset.title || '추천 취업정보', target.dataset.profileLogin || '');
  if (action === 'document-refresh') return toast('개인정보와 선택 항목 기준으로 신청 서류를 갱신했습니다.');
  if (action === 'tab-education' || action === 'tab-job') {
    document.querySelectorAll('.tabs button').forEach((button) => button.classList.remove('active'));
    target.classList.add('active');
    return toast(action === 'tab-education' ? '교육과정 신청 화면으로 전환했습니다.' : '취업 신청 화면으로 전환했습니다.');
  }
  if (action === 'generate-paragraph') {
    const extra = document.getElementById('ai-extra-input')?.value || '';
    const educationGoal = document.getElementById('education-goal');
    const coverLetter = document.getElementById('resume-cover-letter');
    if (educationGoal) {
      educationGoal.value = educationGoal.value + '\\n추가 반영: 실무 프로젝트 참여와 취업 연계 지원을 통해 빠르게 현장 적응력을 높이고자 합니다.' + (extra ? '\\n사용자 추가 내용: ' + extra : '');
      return toast('AI 목업 문장을 교육 신청 사유에 반영했습니다.');
    }
    if (coverLetter) {
      coverLetter.value = coverLetter.value + '\\n\\n추가 보강: 고객 응대와 문서 정리 과정에서 문제를 끝까지 추적해 해결한 경험을 바탕으로 맡은 업무를 안정적으로 수행하겠습니다.' + (extra ? '\\n추가 반영 내용: ' + extra : '');
      return toast('챗봇 답변을 자기소개서 문단으로 반영했습니다.');
    }
    return toast('반영할 자기소개서 또는 신청 사유 입력 영역을 찾지 못했습니다.');
  }
  if (action === 'preview-resume') return showResumePreview('job');
  if (action === 'preview-education') return showResumePreview('education');
  if (action === 'save-draft') return saveApplyDraft('job');
  if (action === 'save-education') return saveApplyDraft('education');
  if (action === 'submit-ready') return showSubmitReadyModal(applyState().type || 'job');
});

document.addEventListener('submit', async (event) => {
  if (event.target.id === 'key-form') {
    event.preventDefault();
    try {
      await saveKeyForm(false);
    } catch (error) {
      toast(error.message || '저장에 실패했습니다.');
    }
  }

  if (event.target.id === 'reset-form') {
    event.preventDefault();
    const formData = new FormData(event.target);
    const scopes = formData.getAll('scope');
    const recollect = formData.get('recollect') === 'true';
    const response = await fetch('/api/admin/reset', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scopes, recollect })
    });
    const result = await response.json();
    if (result.ok) {
      toast(recollect ? '선택한 로컬 데이터를 초기화하고 다시 시드 데이터를 반영했습니다.' : '선택한 로컬 데이터를 초기화했습니다.');
      closeModal();
      setTimeout(() => location.reload(), 500);
    }
  }
});

document.addEventListener('change', (event) => {
  if (event.target?.id === 'login-id-input') syncProfileFromInput();
});

document.addEventListener('blur', (event) => {
  if (event.target?.id === 'login-id-input') syncProfileFromInput();
}, true);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
`;
