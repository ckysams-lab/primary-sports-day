import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

function parsePerfServer(raw, type) {
  if (!raw) return null;
  const cleaned = String(raw).trim().replace(/\s+/g, '');
  if (!cleaned) return null;
  if (type === 'T') {
    if (cleaned.includes(':')) {
      const parts = cleaned.split(':').map(Number);
      if (parts.some(Number.isNaN)) return null;
      if (parts.length === 2) return parts[0] * 60 + parts[1];
      if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
      return null;
    }
    const val = Number(cleaned.replace(/s$/i, ''));
    return Number.isNaN(val) || val <= 0 ? null : val;
  } else {
    if (/cm$/i.test(cleaned)) {
      const val = Number(cleaned.replace(/cm$/i, ''));
      return Number.isNaN(val) || val <= 0 ? null : val / 100;
    }
    const val = Number(cleaned.replace(/m$/i, ''));
    return Number.isNaN(val) || val <= 0 ? null : val;
  }
}

function bestFieldAttemptServer(attempts) {
  if (!Array.isArray(attempts) || attempts.length === 0) return '';
  let best = null;
  for (const a of attempts) {
    const v = parsePerfServer(a, 'F');
    if (v !== null && (best === null || v > best)) best = v;
  }
  return best !== null ? `${best.toFixed(2)}m` : '';
}

/**
 * 後端獨立重算單一項目的名次、破紀錄與得分（確保多人併發寫入同一項目後排名與分數永遠精確）
 */
function recalculateEventOnServer(event, rows, config) {
  if (!event) return rows;
  const isFinalScoring = event.round === 'FINAL' || event.round === 'DIRECT_FINAL';
  const multiplier = event.doublePoints || (event.isRelay && config?.relayDoublePoints) ? 2 : 1;
  const cmp = (a, b) => (event.type === 'T' ? a - b : b - a);
  const existingRec = parsePerfServer(event.record, event.type);
  const stdRec = parsePerfServer(event.standard, event.type);
  const posScores = Array.isArray(config?.positionScores)
    ? config.positionScores
    : [9, 7, 6, 5, 4, 3, 2, 1];

  const prepared = rows.map((row) => {
    let record = row.record || '';
    if (event.type === 'F' && Array.isArray(row.attempts) && row.attempts.some((a) => String(a || '').trim() !== '')) {
      const best = bestFieldAttemptServer(row.attempts);
      if (best) record = best;
    }
    const perf = parsePerfServer(record, event.type);
    const status =
      row.status === 'ABS' || row.status === 'DQ' || row.status === 'DNF' || row.status === 'DNS'
        ? row.status
        : perf !== null
          ? 'OK'
          : row.status || '';
    return { ...row, record, status, _perf: perf };
  });

  // 1. 分組名次
  const heats = new Map();
  for (const r of prepared) {
    if (!heats.has(r.heatNum)) heats.set(r.heatNum, []);
    heats.get(r.heatNum).push(r);
  }
  for (const group of heats.values()) {
    const valid = group
      .filter((r) => r.status === 'OK' && r._perf !== null)
      .sort((a, b) => cmp(a._perf, b._perf));
    let rank = 1;
    for (let i = 0; i < valid.length; i++) {
      if (i > 0 && Math.abs(valid[i]._perf - valid[i - 1]._perf) > 1e-6) rank = i + 1;
      valid[i].heatPos = rank;
    }
    for (const r of group) {
      if (r.status !== 'OK' || r._perf === null) r.heatPos = undefined;
    }
  }

  // 2. 全項總名次
  const allValid = prepared
    .filter((r) => r.status === 'OK' && r._perf !== null)
    .sort((a, b) => cmp(a._perf, b._perf));
  let overallRank = 1;
  for (let i = 0; i < allValid.length; i++) {
    if (i > 0 && Math.abs(allValid[i]._perf - allValid[i - 1]._perf) > 1e-6) overallRank = i + 1;
    allValid[i].finalPos = overallRank;
  }
  for (const r of prepared) {
    if (r.status !== 'OK' || r._perf === null) r.finalPos = undefined;
  }

  const rankCounts = new Map();
  for (const r of allValid) {
    if (r.finalPos) rankCounts.set(r.finalPos, (rankCounts.get(r.finalPos) || 0) + 1);
  }

  const countsForScore = event.classScore || event.houseScore || event.selfScore;

  return prepared.map(({ _perf, ...r }) => {
    let isNewRecord = false;
    let isEqualRecord = false;
    let isStandard = false;
    if (r.status === 'OK' && _perf !== null) {
      if (existingRec !== null) {
        const diff = cmp(_perf, existingRec);
        if (diff < -1e-6) isNewRecord = true;
        else if (Math.abs(diff) <= 1e-6) isEqualRecord = true;
      }
      if (stdRec !== null && cmp(_perf, stdRec) <= 1e-6) {
        isStandard = true;
      }
    }

    let posScore = 0;
    let recScore = 0;
    let stdScore = 0;
    let partScore = 0;
    let absScore = 0;

    if (countsForScore) {
      if (r.status === 'ABS' || r.status === 'DNS') {
        absScore = Number(config?.absentPenalty) || 0;
      } else if (r.status === 'OK') {
        partScore = Number(config?.participationBonus) || 0;
        if (isFinalScoring && r.finalPos) {
          const tied = rankCounts.get(r.finalPos) || 1;
          let sum = 0;
          for (let k = 0; k < tied; k++) sum += Number(posScores[r.finalPos - 1 + k]) || 0;
          posScore = Number(((sum / tied) * multiplier).toFixed(2));
        }
        if (isNewRecord) recScore = Number(config?.newRecordBonus) || 0;
        else if (isEqualRecord) recScore = Number(config?.equalRecordBonus) || 0;
        if (isStandard) stdScore = Number(config?.standardBonus) || 0;
      }
    }

    const totalScore = Number((posScore + recScore + stdScore + partScore + absScore).toFixed(2));
    const remarkParts = [];
    if (isNewRecord) remarkParts.push('破紀錄');
    else if (isEqualRecord) remarkParts.push('平紀錄');
    if (isStandard) remarkParts.push('達標');
    if (r.status === 'ABS') remarkParts.push('缺席');
    if (r.status === 'DQ') remarkParts.push('取消資格');
    if (r.status === 'DNF') remarkParts.push('未完成');

    const autoRemarks = ['破紀錄', '平紀錄', '達標', '缺席', '取消資格', '未完成'];
    const remarks =
      r.remarks && !autoRemarks.includes(r.remarks) && !r.remarks.includes(' / ')
        ? r.remarks
        : remarkParts.join(' / ');

    return {
      ...r,
      isNewRecord,
      isEqualRecord,
      isStandard,
      posScore,
      recScore,
      stdScore,
      partScore,
      absScore,
      totalScore,
      remarks,
    };
  });
}

/**
 * 單筆運動員行級別原子合併（patchRows）：
 * - 只更新 incomingRows 指定的 row.id，完全保留該項目中其他老師剛改好的其他學生！
 * - 合併後在伺服器端即時重算全項目排名與得分，並寫入精確審計日誌。
 */
function mergePartialEventRowsWithAudit(db, eventCode, changedRows, operatorName) {
  const teacher = (operatorName || '').trim() || '未具名老師';
  const nowIso = new Date().toISOString();
  const prevRows = (db.laneResults || []).filter((r) => r.eventCode === eventCode);
  const prevMap = new Map(prevRows.map((r) => [r.id, r]));
  const ev = (db.events || []).find((e) => e.code === eventCode);
  const eventName = ev?.name || eventCode;

  const newLogs = [];
  let lockChanged = null;

  for (const patch of changedRows) {
    const prev = prevMap.get(patch.id);
    if (!prev) {
      prevMap.set(patch.id, { ...patch, updatedBy: teacher, updatedAt: nowIso });
      continue;
    }

    const merged = { ...prev, ...patch };
    const prevRec = String(prev.record || '');
    const nextRec = String(merged.record || '');
    const prevStatus = String(prev.status || '');
    const nextStatus = String(merged.status || '');
    const prevAttempts = JSON.stringify(prev.attempts || []);
    const nextAttempts = JSON.stringify(merged.attempts || []);
    const prevChecked = Boolean(prev.checkedIn);
    const nextChecked = Boolean(merged.checkedIn);
    const prevLocked = Boolean(prev.locked);
    const nextLocked = Boolean(merged.locked);

    if (prevLocked !== nextLocked) {
      lockChanged = nextLocked ? 'LOCK' : 'UNLOCK';
    }

    const changes = [];
    if (prevRec !== nextRec) {
      changes.push(`成績「${prevRec || '空白'}」→「${nextRec || '空白'}」`);
    }
    if (prevAttempts !== nextAttempts && merged.attempts) {
      changes.push(`試跳/擲 [${(merged.attempts || []).map((a) => a || '-').join(', ')}]`);
    }
    if (prevStatus !== nextStatus && !(prevRec !== nextRec && nextStatus === 'OK')) {
      changes.push(`狀態「${prevStatus || '未定'}」→「${nextStatus || '清除'}」`);
    }
    if (prevChecked !== nextChecked) {
      changes.push(nextChecked ? '檢錄報到 ✓' : '取消報到');
    }

    if (changes.length > 0) {
      const targetLabel = `${merged.className || ''}${merged.classNo ? `(${merged.classNo})` : ''} ${merged.cname || ''}`.trim();
      const action =
        prevRec !== nextRec || prevAttempts !== nextAttempts
          ? 'RESULT_EDIT'
          : prevStatus !== nextStatus
            ? 'STATUS_CHANGE'
            : 'MARSHALLING';
      newLogs.push({
        id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowIso,
        teacher,
        action,
        eventCode,
        eventName,
        targetLabel,
        detail: changes.join('；'),
      });
      prevMap.set(patch.id, { ...merged, updatedBy: teacher, updatedAt: nowIso });
    } else if (prevLocked !== nextLocked) {
      prevMap.set(patch.id, merged);
    }
  }

  if (lockChanged) {
    newLogs.push({
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      teacher,
      action: lockChanged,
      eventCode,
      eventName,
      targetLabel: '整個項目',
      detail: lockChanged === 'LOCK' ? '鎖定此項目成績（防止修改）' : '解鎖此項目成績（允許修改）',
    });
  }

  const recalculatedRows = recalculateEventOnServer(ev, [...prevMap.values()], db.config);
  const others = (db.laneResults || []).filter((r) => r.eventCode !== eventCode);
  const existingLogs = Array.isArray(db.auditLogs) ? db.auditLogs : [];
  const nextAuditLogs = [...newLogs, ...existingLogs].slice(0, 1000);

  return {
    payload: {
      ...db,
      laneResults: [...others, ...recalculatedRows],
      auditLogs: nextAuditLogs,
      updatedAt: nowIso,
    },
    stampedRows: recalculatedRows,
    newLogs,
  };
}

/**
 * 在儲存單一項目成績時，自動比對舊值與新值：
 * 1. 只為有變動的運動員更新 updatedBy 與 updatedAt（未變動者保留原本錄入老師）
 * 2. 自動產生精確的「舊值 → 新值」審計日誌（保留最近 1000 筆）
 */
function mergeEventResultsWithAudit(db, eventCode, incomingRows, operatorName) {
  const teacher = (operatorName || '').trim() || '未具名老師';
  const nowIso = new Date().toISOString();
  const prevRows = (db.laneResults || []).filter((r) => r.eventCode === eventCode);
  const prevMap = new Map(prevRows.map((r) => [r.id, r]));
  const ev = (db.events || []).find((e) => e.code === eventCode);
  const eventName = ev?.name || eventCode;

  const newLogs = [];
  let lockChanged = null;

  const stampedRows = incomingRows.map((next) => {
    const prev = prevMap.get(next.id);
    if (!prev) {
      return { ...next, updatedBy: next.updatedBy || teacher, updatedAt: next.updatedAt || nowIso };
    }

    const prevRec = String(prev.record || '');
    const nextRec = String(next.record || '');
    const prevStatus = String(prev.status || '');
    const nextStatus = String(next.status || '');
    const prevAttempts = JSON.stringify(prev.attempts || []);
    const nextAttempts = JSON.stringify(next.attempts || []);
    const prevChecked = Boolean(prev.checkedIn);
    const nextChecked = Boolean(next.checkedIn);
    const prevLocked = Boolean(prev.locked);
    const nextLocked = Boolean(next.locked);

    if (prevLocked !== nextLocked) {
      lockChanged = nextLocked ? 'LOCK' : 'UNLOCK';
    }

    const changes = [];
    if (prevRec !== nextRec) {
      changes.push(`成績「${prevRec || '空白'}」→「${nextRec || '空白'}」`);
    }
    if (prevAttempts !== nextAttempts && next.attempts) {
      changes.push(`試跳/擲 [${(next.attempts || []).map((a) => a || '-').join(', ')}]`);
    }
    if (prevStatus !== nextStatus && !(prevRec !== nextRec && nextStatus === 'OK')) {
      changes.push(`狀態「${prevStatus || '未定'}」→「${nextStatus || '清除'}」`);
    }
    if (prevChecked !== nextChecked) {
      changes.push(nextChecked ? '檢錄報到 ✓' : '取消報到');
    }

    if (changes.length > 0) {
      const targetLabel = `${next.className || ''}${next.classNo ? `(${next.classNo})` : ''} ${next.cname || ''}`.trim();
      const action =
        prevRec !== nextRec || prevAttempts !== nextAttempts
          ? 'RESULT_EDIT'
          : prevStatus !== nextStatus
            ? 'STATUS_CHANGE'
            : 'MARSHALLING';

      newLogs.push({
        id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowIso,
        teacher,
        action,
        eventCode,
        eventName,
        targetLabel,
        detail: changes.join('；'),
      });

      return { ...next, updatedBy: teacher, updatedAt: nowIso };
    }

    return {
      ...next,
      updatedBy: prev.updatedBy || next.updatedBy,
      updatedAt: prev.updatedAt || next.updatedAt,
    };
  });

  if (lockChanged) {
    newLogs.push({
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      teacher,
      action: lockChanged,
      eventCode,
      eventName,
      targetLabel: '整個項目',
      detail: lockChanged === 'LOCK' ? '鎖定此項目成績（防止修改）' : '解鎖此項目成績（允許修改）',
    });
  }

  const others = (db.laneResults || []).filter((r) => r.eventCode !== eventCode);
  const existingLogs = Array.isArray(db.auditLogs) ? db.auditLogs : [];
  const nextAuditLogs = [...newLogs, ...existingLogs].slice(0, 1000);

  return {
    payload: {
      ...db,
      laneResults: [...others, ...stampedRows],
      auditLogs: nextAuditLogs,
      updatedAt: nowIso,
    },
    stampedRows,
    newLogs,
  };
}

/**
 * 雙引擎資料儲存層：
 * - 雲端模式：設定環境變數 DATABASE_URL 時，自動使用 PostgreSQL（支援 Render / Railway / Supabase / Neon），
 *   即使免費雲端容器重啟，學生六年檔案與備份也永不遺失。
 * - 本機 / Volume 模式：未設定 DATABASE_URL 時，使用本機 JSON 檔案（支援 DATA_DIR 掛載雲端硬碟）。
 */
export function createStorage(rootDir) {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const dataDir = process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.join(rootDir, 'data');
  const backupDir = path.join(dataDir, 'backups');
  const dbFile = path.join(dataDir, 'sportsday.json');

  if (databaseUrl) {
    const useSsl =
      !/localhost|127\.0\.0\.1/i.test(databaseUrl) &&
      process.env.PGSSLMODE !== 'disable';

    const pool = new Pool({
      connectionString: databaseUrl,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
      max: 15,
      idleTimeoutMillis: 25000,
      connectionTimeoutMillis: 15000,
    });

    // 防止 Neon / 雲端 PostgreSQL 閒置休眠斷線造成未捕獲例外令伺服器當機
    pool.on('error', (err) => {
      console.error('[PG Pool] 偵測到閒置連線中斷，系統將自動重連:', err.message);
    });

    const withPgRetry = async (fn, retries = 2) => {
      let lastErr;
      for (let attempt = 0; attempt <= retries; attempt++) {
        try {
          return await fn();
        } catch (err) {
          lastErr = err;
          const msg = String(err?.message || '');
          const retryable =
            err?.code === 'ECONNRESET' ||
            err?.code === '57P01' ||
            err?.code === '08006' ||
            /terminating connection|Connection terminated|ECONNRESET|timeout/i.test(msg);
          if (!retryable || attempt === retries) throw err;
          await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
        }
      }
      throw lastErr;
    };

    const initPromise = withPgRetry(async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS sports_state (
          id TEXT PRIMARY KEY,
          data JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS sports_backups (
          filename TEXT PRIMARY KEY,
          data JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    });

    return {
      mode: 'postgres',
      async init() {
        await initPromise;
      },
      async getMeta() {
        await initPromise;
        return withPgRetry(async () => {
          const { rows } = await pool.query(
            `SELECT data->>'updatedAt' AS updated_at FROM sports_state WHERE id = 'main'`
          );
          if (rows.length === 0) return { exists: false, updatedAt: null };
          return { exists: true, updatedAt: rows[0].updated_at || null };
        });
      },
      async readDb() {
        await initPromise;
        return withPgRetry(async () => {
          const { rows } = await pool.query(`SELECT data FROM sports_state WHERE id = 'main'`);
          return rows.length ? rows[0].data : null;
        });
      },
      async writeDb(data) {
        await initPromise;
        return withPgRetry(async () => {
          const payload = { ...data, updatedAt: new Date().toISOString() };
          await pool.query(
            `INSERT INTO sports_state (id, data, updated_at)
             VALUES ('main', $1::jsonb, NOW())
             ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
            [JSON.stringify(payload)]
          );
          return payload;
        });
      },
      async patchEventResults(eventCode, laneResults, operatorName) {
        await initPromise;
        return withPgRetry(async () => {
          const client = await pool.connect();
          try {
            await client.query('BEGIN');
            const { rows } = await client.query(
              `SELECT data FROM sports_state WHERE id = 'main' FOR UPDATE`
            );
            if (rows.length === 0) {
              await client.query('ROLLBACK');
              return null;
            }
            const db = rows[0].data;
            const { payload, stampedRows, newLogs } = mergeEventResultsWithAudit(
              db,
              eventCode,
              laneResults,
              operatorName
            );
            await client.query(
              `UPDATE sports_state SET data = $1::jsonb, updated_at = NOW() WHERE id = 'main'`,
              [JSON.stringify(payload)]
            );
            await client.query('COMMIT');
            return { ...payload, _stampedRows: stampedRows, _newLogs: newLogs };
          } catch (err) {
            await client.query('ROLLBACK').catch(() => {});
            throw err;
          } finally {
            client.release();
          }
        });
      },
      async patchEventRows(eventCode, changedRows, operatorName) {
        await initPromise;
        return withPgRetry(async () => {
          const client = await pool.connect();
          try {
            await client.query('BEGIN');
            const { rows } = await client.query(
              `SELECT data FROM sports_state WHERE id = 'main' FOR UPDATE`
            );
            if (rows.length === 0) {
              await client.query('ROLLBACK');
              return null;
            }
            const db = rows[0].data;
            const { payload, stampedRows, newLogs } = mergePartialEventRowsWithAudit(
              db,
              eventCode,
              changedRows,
              operatorName
            );
            await client.query(
              `UPDATE sports_state SET data = $1::jsonb, updated_at = NOW() WHERE id = 'main'`,
              [JSON.stringify(payload)]
            );
            await client.query('COMMIT');
            return { ...payload, _stampedRows: stampedRows, _newLogs: newLogs };
          } catch (err) {
            await client.query('ROLLBACK').catch(() => {});
            throw err;
          } finally {
            client.release();
          }
        });
      },
      async mutateEntries({ add = [], remove = [] }) {
        await initPromise;
        return withPgRetry(async () => {
          const client = await pool.connect();
          try {
            await client.query('BEGIN');
            const { rows } = await client.query(
              `SELECT data FROM sports_state WHERE id = 'main' FOR UPDATE`
            );
            if (rows.length === 0) {
              await client.query('ROLLBACK');
              return null;
            }
            const db = rows[0].data;
            const removeSet = new Set(remove.map((r) => `${r.studentId}__${r.eventCode}`));
            const kept = (db.entries || []).filter(
              (e) => !removeSet.has(`${e.studentId}__${e.eventCode}`)
            );
            const existingKeys = new Set(kept.map((e) => `${e.studentId}__${e.eventCode}`));
            const toAdd = add.filter((a) => !existingKeys.has(`${a.studentId}__${a.eventCode}`));
            const nextEntries = [...kept, ...toAdd];
            const payload = {
              ...db,
              entries: nextEntries,
              updatedAt: new Date().toISOString(),
            };
            await client.query(
              `UPDATE sports_state SET data = $1::jsonb, updated_at = NOW() WHERE id = 'main'`,
              [JSON.stringify(payload)]
            );
            await client.query('COMMIT');
            return payload;
          } catch (err) {
            await client.query('ROLLBACK').catch(() => {});
            throw err;
          } finally {
            client.release();
          }
        });
      },
      async listBackups() {
        await initPromise;
        const { rows } = await pool.query(
          `SELECT filename FROM sports_backups ORDER BY created_at DESC LIMIT 20`
        );
        return rows.map((r) => r.filename);
      },
      async createBackup() {
        await initPromise;
        const db = await this.readDb();
        if (!db) return null;
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const filename = `sportsday-backup-${stamp}.json`;
        await pool.query(
          `INSERT INTO sports_backups (filename, data, created_at) VALUES ($1, $2::jsonb, NOW())`,
          [filename, JSON.stringify(db)]
        );
        return filename;
      },
      async restoreBackup(filename) {
        await initPromise;
        const { rows } = await pool.query(
          `SELECT data FROM sports_backups WHERE filename = $1`,
          [filename]
        );
        if (rows.length === 0) return null;
        return await this.writeDb(rows[0].data);
      },
    };
  }

  // 本機 JSON 檔案模式（亦適用雲端掛載硬碟 DATA_DIR），加上 Promise 寫入隊列防止併發讀寫互相覆蓋
  fs.mkdirSync(backupDir, { recursive: true });
  let fileWriteQueue = Promise.resolve();
  const enqueueFileWrite = (fn) => {
    const next = fileWriteQueue.then(fn, fn);
    fileWriteQueue = next.catch(() => {});
    return next;
  };

  return {
    mode: 'file',
    async init() {},
    async getMeta() {
      const db = await this.readDb();
      if (!db) return { exists: false, updatedAt: null };
      return { exists: true, updatedAt: db.updatedAt || null };
    },
    async readDb() {
      if (!fs.existsSync(dbFile)) return null;
      try {
        return JSON.parse(fs.readFileSync(dbFile, 'utf-8'));
      } catch (err) {
        console.error('讀取資料庫失敗:', err);
        return null;
      }
    },
    async writeDb(data) {
      const payload = { ...data, updatedAt: new Date().toISOString() };
      const tmpFile = `${dbFile}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), 'utf-8');
      fs.renameSync(tmpFile, dbFile);
      return payload;
    },
    async patchEventResults(eventCode, laneResults, operatorName) {
      return enqueueFileWrite(async () => {
        const db = await this.readDb();
        if (!db) return null;
        const { payload, stampedRows, newLogs } = mergeEventResultsWithAudit(
          db,
          eventCode,
          laneResults,
          operatorName
        );
        const saved = await this.writeDb(payload);
        return { ...saved, _stampedRows: stampedRows, _newLogs: newLogs };
      });
    },
    async patchEventRows(eventCode, changedRows, operatorName) {
      return enqueueFileWrite(async () => {
        const db = await this.readDb();
        if (!db) return null;
        const { payload, stampedRows, newLogs } = mergePartialEventRowsWithAudit(
          db,
          eventCode,
          changedRows,
          operatorName
        );
        const saved = await this.writeDb(payload);
        return { ...saved, _stampedRows: stampedRows, _newLogs: newLogs };
      });
    },
    async mutateEntries({ add = [], remove = [] }) {
      return enqueueFileWrite(async () => {
        const db = await this.readDb();
        if (!db) return null;
        const removeSet = new Set(remove.map((r) => `${r.studentId}__${r.eventCode}`));
        const kept = (db.entries || []).filter(
          (e) => !removeSet.has(`${e.studentId}__${e.eventCode}`)
        );
        const existingKeys = new Set(kept.map((e) => `${e.studentId}__${e.eventCode}`));
        const toAdd = add.filter((a) => !existingKeys.has(`${a.studentId}__${a.eventCode}`));
        return await this.writeDb({ ...db, entries: [...kept, ...toAdd] });
      });
    },
    async listBackups() {
      if (!fs.existsSync(backupDir)) return [];
      return fs
        .readdirSync(backupDir)
        .filter((f) => f.endsWith('.json'))
        .sort()
        .reverse()
        .slice(0, 20);
    },
    async createBackup() {
      const db = await this.readDb();
      if (!db) return null;
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const filename = `sportsday-backup-${stamp}.json`;
      fs.writeFileSync(path.join(backupDir, filename), JSON.stringify(db, null, 2), 'utf-8');
      return filename;
    },
    async restoreBackup(filename) {
      const safeName = path.basename(filename);
      const full = path.join(backupDir, safeName);
      if (!fs.existsSync(full)) return null;
      const data = JSON.parse(fs.readFileSync(full, 'utf-8'));
      return await this.writeDb(data);
    },
  };
}
