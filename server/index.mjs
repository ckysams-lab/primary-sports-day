import express from 'express';
import cors from 'cors';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import {
  mapRowsToEvents,
  mapRowsToHouses,
  mapRowsToLaneConfig,
  mapRowsToLaneResults,
  mapRowsToProgramme,
  mapRowsToStudents,
  parseCsvBuffer,
  parseDbfBuffer,
  parseSystemMemBuffer,
} from './dbfParser.mjs';
import { createStorage } from './storage.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const storage = createStorage(ROOT_DIR);

// 雲端安全認證設定：當設定 REQUIRE_LOGIN=true 或 ADMIN_PASSWORD 時自動啟用登入保護
const AUTH_REQUIRED =
  process.env.REQUIRE_LOGIN === 'true' ||
  Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim());
const AUTH_SECRET =
  process.env.AUTH_SECRET ||
  crypto.createHash('sha256').update(`caps_secret_${process.env.ADMIN_PASSWORD || 'local'}`).digest('hex');
const COOKIE_NAME = 'caps_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 天有效

function signSessionToken(expMs) {
  const payload = String(expMs);
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const exp = Number(payload);
  if (Number.isNaN(exp) || Date.now() > exp) return false;
  const expected = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = decodeURIComponent(part.slice(idx + 1).trim());
    out[k] = v;
  }
  return out;
}

function isRequestAuthenticated(req) {
  if (!AUTH_REQUIRED) return true;
  const cookies = parseCookies(req.headers.cookie);
  if (verifySessionToken(cookies[COOKIE_NAME])) return true;
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ') && verifySessionToken(authHeader.slice(7).trim())) {
    return true;
  }
  return false;
}

async function getExpectedAdminPassword() {
  if (process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim()) {
    return process.env.ADMIN_PASSWORD.trim();
  }
  const db = await storage.readDb();
  return db?.config?.adminPassword || 'password';
}

function requireAuth(req, res, next) {
  if (isRequestAuthenticated(req)) return next();
  return res.status(401).json({ ok: false, error: '請先以老師密碼登入系統' });
}

function getLocalIps() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '25mb' }));

// 雲端平台健康檢查（不需登入）
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, storageMode: storage.mode, authRequired: AUTH_REQUIRED });
});

// 家長／觀眾公開唯讀查詢端點（免登入，嚴格過濾出生日期、密碼、學籍等私隱欄位，只回傳公開賽程、線道與成績）
app.get('/api/public/meet', async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  try {
    const db = await storage.readDb();
    if (!db) {
      return res.json({ enabled: false, ready: false });
    }
    if (db.config?.publicPortalEnabled === false) {
      return res.json({ enabled: false, ready: true, schoolName: db.config.schoolName });
    }
    const safeConfig = {
      schoolName: db.config.schoolName,
      meetTitle: db.config.meetTitle,
      schoolYear: db.config.schoolYear,
      heatsDate: db.config.heatsDate,
      finalsDate: db.config.finalsDate,
      venue: db.config.venue,
      numLanes: db.config.numLanes,
      houses: db.config.houses || [],
    };
    const safeEvents = (db.events || []).map((e) => ({
      code: e.code,
      name: e.name,
      grade: e.grade,
      type: e.type,
      sex: e.sex,
      round: e.round,
      isRelay: e.isRelay,
      classScore: e.classScore,
      houseScore: e.houseScore,
      record: e.record,
      recordHolder: e.recordHolder,
      recordYear: e.recordYear,
    }));
    const safeLanes = (db.laneResults || []).map((r) => ({
      id: r.id,
      eventCode: r.eventCode,
      heatNum: r.heatNum,
      laneNo: r.laneNo,
      className: r.className,
      classNo: r.classNo,
      cname: r.cname,
      runners: r.runners,
      sex: r.sex,
      house: r.house,
      grade: r.grade,
      record: r.record,
      status: r.status,
      checkedIn: Boolean(r.checkedIn),
      heatPos: r.heatPos,
      finalPos: r.finalPos,
      isNewRecord: Boolean(r.isNewRecord),
      totalScore: r.totalScore || 0,
      remarks: r.remarks || '',
    }));
    res.json({
      enabled: true,
      ready: true,
      updatedAt: db.updatedAt,
      config: safeConfig,
      programme: db.programme || [],
      events: safeEvents,
      laneResults: safeLanes,
    });
  } catch (err) {
    res.status(500).json({ enabled: false, error: err.message });
  }
});

// 登入狀態查詢（不需登入）
app.get('/api/auth/status', async (req, res) => {
  try {
    const db = await storage.readDb();
    res.json({
      authRequired: AUTH_REQUIRED,
      authenticated: isRequestAuthenticated(req),
      storageMode: storage.mode,
      schoolName: db?.config?.schoolName || '小學陸運會綜合管理系統',
      meetTitle: db?.config?.meetTitle || '',
    });
  } catch (err) {
    res.status(500).json({ authRequired: AUTH_REQUIRED, authenticated: false, error: err.message });
  }
});

// 老師登入
app.post('/api/auth/login', async (req, res) => {
  try {
    const input = String(req.body?.password || '').trim();
    const expected = await getExpectedAdminPassword();
    if (!input || input !== expected) {
      return res.status(401).json({ ok: false, error: '密碼不正確，請重新輸入' });
    }
    const token = signSessionToken(Date.now() + SESSION_TTL_MS);
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.setHeader(
      'Set-Cookie',
      `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(
        SESSION_TTL_MS / 1000
      )}${isHttps ? '; Secure' : ''}`
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 登出
app.post('/api/auth/logout', (_req, res) => {
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  res.json({ ok: true });
});

// 以下所有資料與匯入 API 均受 requireAuth 保護
app.get('/api/server-info', requireAuth, async (_req, res) => {
  try {
    const port = Number(process.env.PORT || 3008);
    const meta = await storage.getMeta();
    const backups = await storage.listBackups();
    res.json({
      port,
      lanIps: getLocalIps(),
      hasSavedDb: meta.exists,
      storageMode: storage.mode,
      authRequired: AUTH_REQUIRED,
      backups,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/db/meta', requireAuth, async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  try {
    const meta = await storage.getMeta();
    res.json(meta);
  } catch (err) {
    res.status(500).json({ exists: false, updatedAt: null, error: err.message });
  }
});

app.get('/api/db', requireAuth, async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  try {
    const db = await storage.readDb();
    if (!db) return res.json({ exists: false, data: null });
    return res.json({ exists: true, data: db });
  } catch (err) {
    res.status(500).json({ exists: false, data: null, error: err.message });
  }
});

app.put('/api/db', requireAuth, async (req, res) => {
  try {
    const saved = await storage.writeDb(req.body);
    res.json({ ok: true, updatedAt: saved.updatedAt });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.patch('/api/events/:eventCode/results', requireAuth, async (req, res) => {
  try {
    const eventCode = decodeURIComponent(req.params.eventCode);
    const { laneResults, operatorName } = req.body || {};
    if (!Array.isArray(laneResults)) {
      return res.status(400).json({ ok: false, error: '無效的成績資料格式' });
    }
    const headerOp = req.headers['x-teacher-name']
      ? decodeURIComponent(String(req.headers['x-teacher-name']))
      : '';
    const saved = await storage.patchEventResults(
      eventCode,
      laneResults,
      operatorName || headerOp || '未具名老師'
    );
    if (!saved) {
      return res.status(404).json({ ok: false, error: '尚未初始化資料庫' });
    }
    res.json({
      ok: true,
      updatedAt: saved.updatedAt,
      laneResults: saved._stampedRows,
      newLogs: saved._newLogs || [],
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 單一／多筆運動員行級別原子合併（即使 3 位老師同毫秒輸入同一個項目的不同學生也 100% 不互蓋！）
app.patch('/api/events/:eventCode/rows', requireAuth, async (req, res) => {
  try {
    const eventCode = decodeURIComponent(req.params.eventCode);
    const { rows, operatorName } = req.body || {};
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ ok: false, error: '無效的成績資料格式' });
    }
    const headerOp = req.headers['x-teacher-name']
      ? decodeURIComponent(String(req.headers['x-teacher-name']))
      : '';
    const saved = await storage.patchEventRows(
      eventCode,
      rows,
      operatorName || headerOp || '未具名老師'
    );
    if (!saved) {
      return res.status(404).json({ ok: false, error: '尚未初始化資料庫' });
    }
    res.json({
      ok: true,
      updatedAt: saved.updatedAt,
      laneResults: saved._stampedRows,
      newLogs: saved._newLogs || [],
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 報名系統單筆原子增刪（多位班主任同時幫不同班級報名時絕不互蓋！）
app.patch('/api/entries/mutate', requireAuth, async (req, res) => {
  try {
    const { add = [], remove = [] } = req.body || {};
    if (!Array.isArray(add) || !Array.isArray(remove)) {
      return res.status(400).json({ ok: false, error: '無效的報名變更格式' });
    }
    const saved = await storage.mutateEntries({ add, remove });
    if (!saved) {
      return res.status(404).json({ ok: false, error: '尚未初始化資料庫' });
    }
    res.json({ ok: true, updatedAt: saved.updatedAt, entries: saved.entries });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/backup', requireAuth, async (_req, res) => {
  try {
    const filename = await storage.createBackup();
    if (!filename) return res.status(404).json({ ok: false, error: '尚未有已儲存的資料庫' });
    res.json({ ok: true, filename });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/backup/restore/:filename', requireAuth, async (req, res) => {
  try {
    const saved = await storage.restoreBackup(req.params.filename);
    if (!saved) return res.status(404).json({ ok: false, error: '找不到備份檔案' });
    res.json({ ok: true, data: saved });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/import/caps-folder', requireAuth, upload.array('files', 150), (req, res) => {
  try {
    const files = req.files || [];
    if (!files.length) {
      return res.status(400).json({ ok: false, error: '未收到任何檔案，請選擇舊 CAPS 資料夾' });
    }
    const byBaseName = new Map();
    for (const f of files) {
      const base = path.basename(f.originalname).toUpperCase();
      if (!byBaseName.has(base)) byBaseName.set(base, f);
    }

    const summary = {
      schoolName: '',
      meetTitle: '',
      students: [],
      events: [],
      entries: [],
      programme: [],
      laneResults: [],
      houses: [],
      laneOrder: [],
      positionScores: [],
      detectedFiles: [],
    };

    const memFile = byBaseName.get('SYSTEM.MEM');
    if (memFile) {
      const mem = parseSystemMemBuffer(memFile.buffer);
      summary.schoolName = mem.schoolName;
      summary.meetTitle = mem.meetTitle;
      summary.detectedFiles.push('SYSTEM.MEM');
    }

    const sysCodesFile = byBaseName.get('SYSCODES.DBF');
    if (sysCodesFile) {
      summary.events = mapRowsToEvents(parseDbfBuffer(sysCodesFile.buffer, 'big5').rows);
      summary.detectedFiles.push('SYSCODES.DBF');
    }

    const sysLaneFile = byBaseName.get('SYSLANE.DBF');
    if (sysLaneFile) {
      const lc = mapRowsToLaneConfig(parseDbfBuffer(sysLaneFile.buffer, 'big5').rows);
      summary.laneOrder = lc.laneOrder;
      summary.positionScores = lc.positionScores;
      summary.detectedFiles.push('SYSLANE.DBF');
    }

    const sysHouseFile = byBaseName.get('SYSHOUSE.DBF');
    if (sysHouseFile) {
      summary.houses = mapRowsToHouses(parseDbfBuffer(sysHouseFile.buffer, 'big5').rows);
      summary.detectedFiles.push('SYSHOUSE.DBF');
    }

    const studentFile = byBaseName.get('STUDENT.DBF');
    if (studentFile) {
      summary.students = mapRowsToStudents(parseDbfBuffer(studentFile.buffer, 'big5').rows);
      summary.detectedFiles.push('STUDENT.DBF');
    }

    const entryFile = byBaseName.get('ENTRY.DBF');
    if (entryFile && summary.students.length > 0) {
      const { rows } = parseDbfBuffer(entryFile.buffer, 'big5');
      const stuLookup = new Map(summary.students.map((s) => [`${s.className}_${s.classNo}`, s]));
      for (const r of rows) {
        const className = String(r.CLASS || '').trim().toUpperCase();
        const classNo = Number(r.NO);
        const stu = stuLookup.get(`${className}_${classNo}`);
        if (!stu) continue;
        for (let i = 1; i <= 8; i++) {
          const code = String(r[`ENTRY_${i}`] || '').trim();
          if (code) {
            summary.entries.push({
              id: `ent_caps_${summary.entries.length + 1}`,
              studentId: stu.id,
              eventCode: code,
            });
          }
        }
      }
      summary.detectedFiles.push('entry.DBF');
    }

    const prgmFile = byBaseName.get('PRGMHEAT.DBF');
    if (prgmFile) {
      summary.programme = mapRowsToProgramme(parseDbfBuffer(prgmFile.buffer, 'big5').rows);
      summary.detectedFiles.push('prgmheat.DBF');
    }

    const laneHeatFile = byBaseName.get('LANEHEAT.DBF');
    const laneFnlFile = byBaseName.get('LANEFNL.DBF');
    const combinedLaneRows = [];
    if (laneHeatFile) {
      combinedLaneRows.push(...parseDbfBuffer(laneHeatFile.buffer, 'big5').rows);
      summary.detectedFiles.push('LANEHEAT.DBF');
    }
    if (laneFnlFile) {
      const fnlRows = parseDbfBuffer(laneFnlFile.buffer, 'big5').rows;
      if (fnlRows.length > 0) {
        combinedLaneRows.push(...fnlRows);
        summary.detectedFiles.push('LANEFNL.DBF');
      }
    }
    if (combinedLaneRows.length > 0) {
      summary.laneResults = mapRowsToLaneResults(
        combinedLaneRows,
        summary.events,
        summary.students,
        summary.laneOrder.length >= 4 ? summary.laneOrder : [3, 4, 5, 6, 7, 2, 1, 8]
      );
    }

    if (summary.detectedFiles.length === 0) {
      return res.status(400).json({
        ok: false,
        error: '資料夾內未找到任何 CAPS 核心檔案（如 STUDENT.DBF、SYSCODES.DBF、entry.DBF）',
      });
    }

    res.json({ ok: true, summary });
  } catch (err) {
    res.status(400).json({ ok: false, error: `解析 CAPS 資料夾失敗：${err.message}` });
  }
});

app.post('/api/import/students', requireAuth, upload.single('file'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ ok: false, error: '請上傳 CSV 或 DBF 檔案' });
    const ext = path.extname(req.file.originalname).toLowerCase();
    const rows =
      ext === '.dbf'
        ? parseDbfBuffer(req.file.buffer, 'big5').rows
        : parseCsvBuffer(req.file.buffer).rows;
    const students = mapRowsToStudents(rows);
    res.json({ ok: true, count: students.length, students });
  } catch (err) {
    res.status(400).json({ ok: false, error: `解析失敗：${err.message}` });
  }
});

app.post('/api/import/events', requireAuth, upload.single('file'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ ok: false, error: '請上傳 SYSCODES.DBF 檔案' });
    const { rows } = parseDbfBuffer(req.file.buffer, 'big5');
    const events = mapRowsToEvents(rows);
    res.json({ ok: true, count: events.length, events });
  } catch (err) {
    res.status(400).json({ ok: false, error: `解析失敗：${err.message}` });
  }
});

app.post('/api/import/entries', requireAuth, upload.single('file'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ ok: false, error: '請上傳 entry.DBF 檔案' });
    const { rows } = parseDbfBuffer(req.file.buffer, 'big5');
    const parsed = [];
    for (const r of rows) {
      const className = String(r.CLASS || '').trim().toUpperCase();
      const classNo = Number(r.NO);
      if (!className || !classNo) continue;
      for (let i = 1; i <= 8; i++) {
        const code = String(r[`ENTRY_${i}`] || '').trim();
        if (code) parsed.push({ className, classNo, eventCode: code });
      }
    }
    res.json({ ok: true, count: parsed.length, rawEntries: parsed });
  } catch (err) {
    res.status(400).json({ ok: false, error: `解析失敗：${err.message}` });
  }
});

// 獨立匯入 CAPS LANEHEAT.DBF / LANEFNL.DBF，100% 沿用原 PDF 分組與線道編排
app.post('/api/import/lanes', requireAuth, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ ok: false, error: '請上傳 LANEHEAT.DBF 或 LANEFNL.DBF 檔案' });
    const { rows } = parseDbfBuffer(req.file.buffer, 'big5');
    const db = await storage.readDb();
    const laneResults = mapRowsToLaneResults(
      rows,
      db?.events || [],
      db?.students || [],
      db?.config?.laneOrder?.length >= 4 ? db.config.laneOrder : [3, 4, 5, 6, 7, 2, 1, 8]
    );
    res.json({ ok: true, count: laneResults.length, laneResults });
  } catch (err) {
    res.status(400).json({ ok: false, error: `解析線道檔失敗：${err.message}` });
  }
});

// 提供已建置的前端靜態檔
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const PORT = Number(process.env.PORT || 3008);
storage
  .init()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`==================================================`);
      console.log(`  小學陸運會綜合管理系統 (CAPS 現代版) 已啟動`);
      console.log(`  儲存模式：${storage.mode === 'postgres' ? '雲端 PostgreSQL 資料庫' : '本機 JSON 檔案'}`);
      console.log(`  登入保護：${AUTH_REQUIRED ? '已啟用 (安全模式)' : '本機免登入模式'}`);
      console.log(`  本機瀏覽：http://localhost:${PORT}`);
      for (const ip of getLocalIps()) {
        console.log(`  區域網連線：http://${ip}:${PORT}`);
      }
      console.log(`==================================================`);
    });
  })
  .catch((err) => {
    console.error('資料庫初始化失敗:', err);
    process.exit(1);
  });
