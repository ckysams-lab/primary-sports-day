/**
 * 原生解析 Visual FoxPro DBF（支援 Big5 香港繁體中文）與 WebSAMS CSV 檔案
 * 零外部依賴，完全兼容舊版 CAPS 系統的 STUDENT.DBF、SYSCODES.DBF、entry.DBF 與 STUDENT_SAMPLE.CSV
 */

export function parseDbfBuffer(buffer, encoding = 'big5') {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (buf.length < 32) {
    throw new Error('無效的 DBF 檔案（檔案過短）');
  }
  const numRecords = buf.readUInt32LE(4);
  const headerLen = buf.readUInt16LE(8);
  const recordLen = buf.readUInt16LE(10);
  const decoder = new TextDecoder(encoding, { fatal: false });

  const fields = [];
  let offset = 32;
  while (offset < headerLen && buf[offset] !== 0x0d) {
    const name = buf
      .subarray(offset, offset + 11)
      .toString('ascii')
      .replace(/\0.*$/, '')
      .trim()
      .toUpperCase();
    const type = String.fromCharCode(buf[offset + 11]);
    const len = buf[offset + 16];
    fields.push({ name, type, len });
    offset += 32;
  }

  const rows = [];
  let pos = headerLen;
  for (let i = 0; i < numRecords; i++) {
    if (pos + recordLen > buf.length) break;
    const isDeleted = buf[pos] === 0x2a;
    if (!isDeleted) {
      let fpos = pos + 1;
      const row = {};
      for (const f of fields) {
        const raw = buf.subarray(fpos, fpos + f.len);
        const text = decoder.decode(raw).replace(/\0/g, '').trim();
        if (f.type === 'L') {
          row[f.name] = text === 'T' || text === 't' || text === 'Y' || text === 'y';
        } else if (f.type === 'N' || f.type === 'F') {
          row[f.name] = text === '' ? '' : Number.isNaN(Number(text)) ? text : Number(text);
        } else {
          row[f.name] = text;
        }
        fpos += f.len;
      }
      rows.push(row);
    }
    pos += recordLen;
  }
  return { fields: fields.map((f) => f.name), rows };
}

/**
 * 自動偵測 UTF-8（含 BOM）或 Big5 並解析 CSV
 */
export function parseCsvBuffer(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  let text = '';
  // 先檢查 UTF-8 BOM 或嘗試嚴格 UTF-8 解碼，失敗則回退 Big5
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    text = new TextDecoder('utf-8').decode(buf.subarray(3));
  } else {
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch {
      text = new TextDecoder('big5', { fatal: false }).decode(buf);
    }
  }

  const lines = text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);

  if (lines.length < 2) return { headers: [], rows: [] };

  const parseLine = (line) => {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = parseLine(lines[0]).map((h) => h.trim().toUpperCase());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseLine(lines[i]);
    if (cols.every((c) => c === '')) continue;
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? '';
    });
    rows.push(obj);
  }
  return { headers, rows };
}

/**
 * 將 DBF / WebSAMS CSV 轉換為標準 Student 陣列
 */
export function mapRowsToStudents(rows) {
  return rows
    .map((r, idx) => {
      const clsLvl = String(r.CLS_LVL || r.CLASSLVL || r.LEVEL || '').trim().toUpperCase();
      const className = String(r.CLASS || r.CLS_NAME || r.CLASSCODE || '').trim().toUpperCase();
      const classNo = Number(r.NO ?? r.CLASS_NO ?? r.CLASSNO ?? idx + 1) || idx + 1;
      const cname = String(r.CNAME || r.CH_NAME || r.CHNAME || r['中文姓名'] || '').trim();
      const ename = String(r.ENAME || r.EN_NAME || r.ENNAME || r['英文姓名'] || '').trim();
      if (!className && !cname && !ename) return null;

      let dob = String(r.DOB || r['出生日期'] || '').trim();
      if (/^\d{8}$/.test(dob)) {
        dob = `${dob.slice(0, 4)}-${dob.slice(4, 6)}-${dob.slice(6, 8)}`;
      }
      const rawSex = String(r.SEX || r['性別'] || 'M').trim().toUpperCase();
      const sex = rawSex === 'F' || rawSex === '女' ? 'F' : 'M';
      const house = String(r.HOUSE || r.SCHHOUSE || r['社別'] || '').trim().toUpperCase();
      let grade = String(r.GRADE || r['組別'] || '').trim().toUpperCase();
      if (!grade) {
        if (clsLvl === 'P6' || className.startsWith('6')) grade = 'A';
        else if (clsLvl === 'P5' || className.startsWith('5')) grade = 'B';
        else if (clsLvl === 'P4' || className.startsWith('4')) grade = 'C';
        else grade = 'D';
      }
      let athleteNo = String(r.IDNO || r['運動員編號'] || '').trim();
      if (!athleteNo || athleteNo === 'NO-ID') {
        athleteNo = `${className}${String(classNo).padStart(2, '0')}`;
      }
      const password = String(r.HKID || r.PASSWORD || athleteNo).trim().toLowerCase();

      return {
        id: `stu_${className}_${classNo}_${idx}`,
        clsLvl: clsLvl || (className.match(/^\d/) ? `P${className[0]}` : ''),
        className,
        classNo,
        cname: cname || ename,
        ename,
        sex,
        dob,
        house,
        grade,
        athleteNo,
        password,
        webAllow: r.WEBALLOW !== false,
      };
    })
    .filter(Boolean);
}

/**
 * 將 CAPS SYSCODES.DBF 轉換為 SportEvent 陣列
 */
export function mapRowsToEvents(rows) {
  const codes = new Set(rows.map((r) => String(r.EVENT_CODE || '').trim()));
  return rows
    .map((r) => {
      const code = String(r.EVENT_CODE || '').trim();
      if (!code) return null;
      const name = String(r.EVENT_NAME || code).trim();
      const isHeat = code.includes('(初)') || name.includes('初賽');
      const isFinal = code.includes('(決)') || name.includes('決賽');
      const isRelay = /4x1|接力|relay/i.test(code) || /4x1|接力|relay/i.test(name);
      const isInvitation = /親子|舊生|邀請|家長|教師|staff/i.test(code + name);
      const linkedFinalCode = isHeat
        ? code.replace('(初)', '(決)')
        : undefined;

      return {
        code,
        name,
        grade: String(r.GRADE || 'O').trim().toUpperCase(),
        type: String(r.TRACKFIELD || 'T').trim().toUpperCase() === 'F' ? 'F' : 'T',
        sex: ['M', 'F', 'X'].includes(String(r.EVENT_SEX || '').trim().toUpperCase())
          ? String(r.EVENT_SEX).trim().toUpperCase()
          : 'X',
        round: isHeat ? 'HEAT' : isFinal ? 'FINAL' : 'DIRECT_FINAL',
        linkedFinalCode: linkedFinalCode && codes.has(linkedFinalCode) ? linkedFinalCode : undefined,
        isRelay,
        isInvitation,
        setLane: Boolean(r.SETLANE),
        classScore: Boolean(r.CLASSSCORE),
        houseScore: Boolean(r.HOUSESCORE),
        selfScore: Boolean(r.SELFSCORE),
        doublePoints: Boolean(r.FNLDBLPTS) || isRelay,
        record: String(r.RECORD || '').trim(),
        recordHolder: String(r.HOLDER || '').trim(),
        recordHouseOrClass: String(r.HOUSE || '').trim(),
        recordYear: String(r.R_YEAR || '').trim(),
        standard: String(r.STANDARD || '').trim(),
        webAllow: Boolean(r.WEBALLOW),
      };
    })
    .filter(Boolean);
}

/**
 * 解析 Visual FoxPro SYSTEM.MEM 取得學校名稱與運動會名稱
 */
export function parseSystemMemBuffer(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const decoder = new TextDecoder('big5', { fatal: false });
  const vars = {};
  let pos = 0;
  try {
    while (pos < buf.length - 1 && buf[pos] !== 0x1a) {
      if (pos + 32 > buf.length) break;
      const shortName = buf
        .subarray(pos, pos + 11)
        .toString('ascii')
        .replace(/\0.*$/, '');
      const type = String.fromCharCode(buf[pos + 11]);
      const len = buf[pos + 16];
      pos += 32;
      let name = shortName;
      if (type === type.toLowerCase()) {
        if (pos + 2 > buf.length) break;
        const nlen = buf.readUInt16LE(pos);
        pos += 2;
        if (pos + nlen > buf.length) break;
        name = buf.subarray(pos, pos + nlen).toString('ascii');
        pos += nlen;
      }
      const T = type.toUpperCase();
      if (T === 'C') {
        if (pos + len > buf.length) break;
        vars[name] = decoder.decode(buf.subarray(pos, pos + len)).replace(/\0+$/, '').trim();
        pos += len;
      } else if (T === 'N' || T === 'D') {
        if (pos + 8 > buf.length) break;
        vars[name] = buf.readDoubleLE(pos);
        pos += 8;
      } else if (T === 'L') {
        if (pos + 1 > buf.length) break;
        vars[name] = buf[pos] !== 0;
        pos += 1;
      } else {
        break;
      }
    }
  } catch {
    // 忽略尾部陣列或非標準項目，保留已解析之校名與標題
  }
  return {
    schoolName: vars.SYS_SCHOOL || '',
    meetTitle: vars.SYS_TITLE || '',
  };
}

/**
 * 解析 SYSLANE.DBF 成為 laneOrder 與 positionScores
 */
export function mapRowsToLaneConfig(rows) {
  const sorted = [...rows].sort((a, b) => Number(a.LANEPOS || 0) - Number(b.LANEPOS || 0));
  const laneOrder = sorted.map((r) => Number(r.LANEORDER || r.LANEPOS || 1)).filter((n) => n > 0);
  const positionScores = sorted.map((r) => Number(r.POS_SCORES ?? 0));
  return { laneOrder, positionScores };
}

/**
 * 解析 SYSHOUSE.DBF 成為社別陣列
 */
export function mapRowsToHouses(rows) {
  const palette = ['#ef4444', '#eab308', '#3b82f6', '#22c55e', '#a855f7', '#f97316'];
  return rows
    .map((r, i) => {
      const code = String(r.HOUSE_CODE || '').trim().toUpperCase();
      const name = String(r.HOUSE_NAME || code).trim();
      if (!code) return null;
      return { code, name, color: palette[i % palette.length] };
    })
    .filter(Boolean);
}

/**
 * 解析 prgmheat.DBF 成為賽程表
 */
export function mapRowsToProgramme(rows) {
  return rows
    .map((r, idx) => {
      const eventCode = String(r.EVENT_CODE || '').trim();
      if (!eventCode) return null;
      return {
        id: `prg_caps_${idx + 1}`,
        eventNum: Number(r.EVENT_NUM) || idx + 1,
        time: String(r.EVENT_TIME || '09:00').trim() || '09:00',
        day: 'HEAT_DAY',
        eventCode,
        isFinal: Boolean(r.ISFINAL),
        totalHeats: Number(r.TOTHEATS) || 1,
        partBonus: Boolean(r.PARTBONUS),
        stdBonus: Boolean(r.STDBONUS),
        recBonus: Boolean(r.RECBONUS),
        bonusMultiplier: Number(r.BONUSX) || 1,
      };
    })
    .filter(Boolean);
}

/**
 * 解析 CAPS LANEHEAT.DBF / LANEFNL.DBF 完整保留原 PDF 分組與線道編排（含接力賽 4 棒歸隊）
 */
export function mapRowsToLaneResults(rows, events = [], students = [], laneOrder = [3, 4, 5, 6, 7, 2, 1, 8]) {
  const eventMap = new Map(events.map((e) => [e.code, e]));
  const stuLookup = new Map(students.map((s) => [`${s.className}_${s.classNo}`, s]));

  const individualResults = [];
  const relayGroups = new Map();

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const eventCode = String(r.EVENT_CODE || '').trim();
    if (!eventCode) continue;

    const className = String(r.CLASS || '').trim().toUpperCase();
    const classNo = r.NO !== '' && r.NO !== undefined ? Number(r.NO) : undefined;
    const cname = String(r.CNAME || '').trim();
    const ename = String(r.ENAME || '').trim();
    if (!cname && !className) continue;

    const ev = eventMap.get(eventCode);
    const isRelay = ev ? ev.isRelay : /4x1|接力|relay/i.test(eventCode);
    const isField = ev ? ev.type === 'F' : /跳|擲|推|拋/i.test(eventCode);
    const stu = className && classNo ? stuLookup.get(`${className}_${classNo}`) : undefined;
    const heatNum = Number(r.HEAT_NUM) || 1;
    const laneNo = Number(r.LANE_NO) || 1;

    if (isRelay) {
      // 在原 CAPS LANEHEAT.DBF 中，接力賽每個 HEAT_NUM 代表 1 班（內含 4 名跑手，LANE_NO 3~6）
      const groupKey = `${eventCode}__H${heatNum}__${className}`;
      if (!relayGroups.has(groupKey)) {
        relayGroups.set(groupKey, {
          eventCode,
          heatNum,
          className,
          grade: String(r.GRADE || ev?.grade || '').trim().toUpperCase(),
          sex: String(r.SEX || ev?.sex || 'X').trim().toUpperCase(),
          house: String(r.HOUSE || stu?.house || '').trim(),
          leadStudent: stu,
          runners: [],
          record: String(r.RECORD || '').trim(),
          remarks: String(r.REMARKS || '').trim(),
        });
      }
      const grp = relayGroups.get(groupKey);
      grp.runners.push({
        order: laneNo,
        studentId: stu?.id,
        cname,
        className,
        classNo,
      });
      continue;
    }

    const record = String(r.RECORD || '').trim();
    const remarks = String(r.REMARKS || '').trim();
    const status =
      /ABS/i.test(remarks)
        ? 'ABS'
        : /DQ/i.test(remarks)
          ? 'DQ'
          : /DNF/i.test(remarks)
            ? 'DNF'
            : record
              ? 'OK'
              : '';

    individualResults.push({
      id: `caps_lane_${eventCode}_H${heatNum}_L${laneNo}_${i}`,
      eventCode,
      heatNum,
      laneNo,
      studentId: stu?.id,
      className,
      classNo,
      cname,
      ename,
      athleteNo:
        String(r.IDNO || '').trim() && String(r.IDNO).trim() !== 'NO-ID'
          ? String(r.IDNO).trim()
          : stu?.athleteNo || (className && classNo ? `${className}${String(classNo).padStart(2, '0')}` : ''),
      sex: ['M', 'F', 'X'].includes(String(r.SEX || '').trim().toUpperCase())
        ? String(r.SEX).trim().toUpperCase()
        : stu?.sex || ev?.sex || 'X',
      house: String(r.HOUSE || stu?.house || '').trim(),
      grade: String(r.GRADE || stu?.grade || ev?.grade || '').trim().toUpperCase(),
      attempts: isField ? ['', '', ''] : undefined,
      record,
      status,
      heatPos: r.POSITION ? Number(r.POSITION) || undefined : undefined,
      finalPos: r.FINALPOS ? Number(r.FINALPOS) || undefined : undefined,
      posScore: Number(r.POS_SCORES) || 0,
      recScore: Number(r.REC_SCORES) || 0,
      stdScore: 0,
      partScore: 0,
      absScore: Number(r.ABS_SCORES) || 0,
      totalScore: Number(r.TOT_SCORES) || 0,
      remarks,
      locked: Boolean(r.LOCK),
    });
  }

  // 將接力賽各班轉為每班 1 條線道（HEAT_NUM 1 -> 線道三、2 -> 線道四、3 -> 線道五...）
  const relayResults = [];
  for (const grp of relayGroups.values()) {
    const assignedLane = laneOrder[grp.heatNum - 1] ?? grp.heatNum + 2;
    const sortedRunners = [...grp.runners]
      .sort((a, b) => a.order - b.order)
      .map(({ studentId, cname, className, classNo }) => ({ studentId, cname, className, classNo }));

    relayResults.push({
      id: `caps_relay_${grp.eventCode}_L${assignedLane}_${grp.className}`,
      eventCode: grp.eventCode,
      heatNum: 1,
      laneNo: assignedLane,
      studentId: grp.leadStudent?.id,
      teamLabel: `${grp.className}班代表隊`,
      runners: sortedRunners,
      className: grp.className,
      classNo: grp.leadStudent?.classNo,
      cname: `${grp.className}班代表隊`,
      ename: '',
      athleteNo: '',
      sex: ['M', 'F', 'X'].includes(grp.sex) ? grp.sex : 'X',
      house: grp.house,
      grade: grp.grade,
      record: grp.record,
      status: grp.record ? 'OK' : '',
      posScore: 0,
      recScore: 0,
      stdScore: 0,
      partScore: 0,
      absScore: 0,
      totalScore: 0,
      remarks: grp.remarks,
      locked: false,
    });
  }

  return [...individualResults, ...relayResults].sort(
    (a, b) => a.eventCode.localeCompare(b.eventCode) || a.heatNum - b.heatNum || a.laneNo - b.laneNo
  );
}
