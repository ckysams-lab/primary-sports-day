import assert from 'node:assert/strict';
import {
  advanceHeatsToFinal,
  buildStudentPortfolio,
  computeStandings,
  detectScheduleConflicts,
  evaluateRecordStatus,
  executeAcademicYearPromotion,
  generateHeatsForEvent,
  getBestFieldAttempt,
  mergeImportedStudentsPreservingHistory,
  parsePerformance,
  recalculateEventResults,
  smartFormatPerformance,
  validateStudentEntries,
} from '../src/engine/sportsEngine.ts';
import { createDemoDatabase, DEFAULT_CONFIG, DEFAULT_EVENTS } from '../src/data/demoSeed.ts';

// 1. 成績解析
assert.equal(parsePerformance('14.25', 'T'), 14.25);
assert.equal(parsePerformance('01:04.37', 'T'), 64.37);
assert.equal(parsePerformance('3.52m', 'F'), 3.52);
assert.equal(parsePerformance('350cm', 'F'), 3.5);
assert.equal(getBestFieldAttempt(['3.10', 'X', '3.45']), '3.45m');

// 2. 破紀錄與達標判定
const boy6Sprint = DEFAULT_EVENTS.find((e) => e.code === '男六100(決)')!;
assert.deepEqual(evaluateRecordStatus('13.10', boy6Sprint), {
  isNewRecord: true,
  isEqualRecord: false,
  isStandard: true,
});
assert.deepEqual(evaluateRecordStatus('13.23', boy6Sprint), {
  isNewRecord: false,
  isEqualRecord: true,
  isStandard: true,
});
const boy6Jump = DEFAULT_EVENTS.find((e) => e.code === '男六跳')!;
assert.deepEqual(evaluateRecordStatus('4.05m', boy6Jump), {
  isNewRecord: true,
  isEqualRecord: false,
  isStandard: true,
});

// 3. 示範資料庫與冠軍榜統計
const db = createDemoDatabase();
assert.ok(db.students.length === 128, `預期 128 名示範學生，實際 ${db.students.length}`);
const standings = computeStandings(db);
assert.ok(standings.classStandings.length > 0, '應有班際總榜');
assert.ok(standings.individualStandings.length > 0, '應有個人總榜');
assert.ok(standings.newRecordResults.length >= 1, '示範資料應包含破紀錄項目');

// 4. 分組編道與晉級決賽
const heatEv = DEFAULT_EVENTS.find((e) => e.code === '男六100(初)')!;
const heats = generateHeatsForEvent(heatEv, db.entries, db.students, DEFAULT_CONFIG);
assert.ok(heats.length > 0, '初賽應成功產生線道');
const scoredHeats = recalculateEventResults(
  heatEv,
  heats.map((h, i) => ({ ...h, record: (13.5 + i * 0.2).toFixed(2), status: 'OK' })),
  DEFAULT_CONFIG
);
const finalLanes = advanceHeatsToFinal(heatEv, boy6Sprint, scoredHeats, DEFAULT_CONFIG);
assert.equal(finalLanes.length, Math.min(8, scoredHeats.length));
// 第一種子應被編配至第 3 線道 (SYSLANE 預設第 1 名 = 第 3 道)
const seed1 = finalLanes.find((r) => r.studentId === scoredHeats[0].studentId);
assert.equal(seed1?.laneNo, 3, '初賽第一名應晉級決賽第 3 線道');

// 5. 報名規則檢查
const stu6A1 = db.students.find((s) => s.className === '6A' && s.classNo === 1)!;
const checkOk = validateStudentEntries(stu6A1, ['男六100(初)', '男六跳', '男六擲'], DEFAULT_EVENTS, DEFAULT_CONFIG);
assert.equal(checkOk.valid, true);
const checkBadSex = validateStudentEntries(stu6A1, ['女六100(初)'], DEFAULT_EVENTS, DEFAULT_CONFIG);
assert.equal(checkBadSex.valid, false);

// 6. 極速輸入自動格式化
assert.equal(smartFormatPerformance('1452', 'T'), '14.52');
assert.equal(smartFormatPerformance('978', 'T'), '9.78');
assert.equal(smartFormatPerformance('10437', 'T'), '01:04.37');
assert.equal(smartFormatPerformance('325', 'F'), '3.25');
assert.equal(smartFormatPerformance('2607', 'F'), '26.07');
assert.equal(smartFormatPerformance('x', 'F'), 'X');

// 7. 賽程時間衝突自動偵測
const conflicts = detectScheduleConflicts(db, 10);
assert.ok(Array.isArray(conflicts), '衝突偵測應回傳陣列');
assert.ok(conflicts.length > 0, '示範資料 09:20 同時有四年級100米及跳遠/擲木球，應偵測出撞期學生');

// 8. 學生六年運動成長檔案 (Portfolio)
const portfolio6A1 = buildStudentPortfolio(db, stu6A1);
assert.ok(portfolio6A1.yearsCount >= 2, '小六示範學生應包含多學年歷史成績');
assert.ok(portfolio6A1.progressions.length >= 1, '應產生跨年單項進步軌跡');

// 9. 學年結算與自動升班 (P3->P4, P4->P5, P5->P6, P6->GRADUATED + 留級例外)
const stu3A1 = db.students.find((s) => s.className === '3A' && s.classNo === 1)!;
const { nextDb, stats } = executeAcademicYearPromotion(db, {
  nextSchoolYear: '2026-2027',
  nextMeetTitle: '第 21 屆周年陸運會',
  overrides: { [stu3A1.id]: { action: 'RETAIN' } },
  keepProgrammeTemplate: true,
});
assert.equal(nextDb.config.schoolYear, '2026-2027');
assert.equal(nextDb.config.meetTitle, '第 21 屆周年陸運會');
assert.equal(stats.graduated, 32, '32 名小六學生應自動轉為畢業校友');
assert.equal(stats.retained, 1, '應有 1 名留級學生');
assert.equal(stats.promoted, 95, '其餘 95 名 P3-P5 學生應自動升一級');
assert.equal(nextDb.entries.length, 0, '新學年報名表應清空');
assert.equal(nextDb.laneResults.length, 0, '新學年線道成績應清空');
assert.ok((nextDb.archives || []).some((a) => a.schoolYear === '2025-2026'), '2025-2026 學年成績應已永久封存');

// 確認小六畢業生在升班後依然完整保留歷年成績檔案
const grad6A1 = nextDb.students.find((s) => s.id === stu6A1.id)!;
assert.equal(grad6A1.status, 'GRADUATED');
assert.equal(grad6A1.graduationYear, '2025-2026');
const gradPortfolio = buildStudentPortfolio(nextDb, grad6A1);
assert.ok(gradPortfolio.records.length >= portfolio6A1.records.length, '畢業後應完整保留全部歷年成績');

// 10. 重新分班智慧配對保留歷年紀錄
const stu5A1 = nextDb.students.find((s) => s.clsLvl === 'P6' && s.status === 'ACTIVE')!;
const reshuffledImport = [
  { ...stu5A1, id: 'new_import_id_1', className: '6C', classNo: 12, athleteNo: '6C12' },
];
const merged = mergeImportedStudentsPreservingHistory(nextDb.students, reshuffledImport, '2026-2027');
assert.equal(merged.matchedCount, 1, '重新分班至 6C 後應自動配對承接既有永久學籍編號');
assert.equal(merged.merged.find((s) => s.className === '6C')?.permanentId, stu5A1.permanentId);

console.log('ALL ENGINE TESTS PASSED! (Conflicts:', conflicts.length, '| Promoted:', stats.promoted, '| Graduated:', stats.graduated, ')');
