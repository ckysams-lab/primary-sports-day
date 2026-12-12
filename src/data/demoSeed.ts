import type {
  EntryRecord,
  ProgrammeItem,
  SchoolConfig,
  SportEvent,
  SportsDatabase,
  Student,
} from '../types.ts';
import {
  advanceHeatsToFinal,
  generateHeatsForEvent,
  recalculateEventResults,
} from '../engine/sportsEngine.ts';

export const DEFAULT_CONFIG: SchoolConfig = {
  schoolName: '香港示範小學',
  meetTitle: '第 20 屆周年陸運會',
  schoolYear: '2025-2026',
  heatsDate: '2026-12-20',
  finalsDate: '2026-12-20',
  venue: '校外標準運動場',
  numLanes: 8,
  laneOrder: [3, 4, 5, 6, 7, 2, 1, 8],
  positionScores: [9, 7, 6, 5, 4, 3, 2, 1],
  newRecordBonus: 5,
  equalRecordBonus: 2,
  standardBonus: 1,
  participationBonus: 1,
  absentPenalty: 0,
  relayDoublePoints: true,
  maxEventsPerStudent: 3,
  enforceTrackFieldRule: false,
  gradeMode: 'classLevel',
  gradeDefinitions: [
    { code: 'A', label: '甲組 (小六)', classLevels: ['P6'], birthYearStart: 2013, birthYearEnd: 2015 },
    { code: 'B', label: '乙組 (小五)', classLevels: ['P5'], birthYearStart: 2015, birthYearEnd: 2016 },
    { code: 'C', label: '丙組 (小四)', classLevels: ['P4'], birthYearStart: 2016, birthYearEnd: 2017 },
    { code: 'D', label: '丁組 (小三)', classLevels: ['P3'], birthYearStart: 2017, birthYearEnd: 2018 },
    { code: 'O', label: '公開組', classLevels: ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'] },
  ],
  houses: [
    { code: 'R', name: '紅社', color: '#ef4444' },
    { code: 'Y', name: '黃社', color: '#eab308' },
    { code: 'B', name: '藍社', color: '#3b82f6' },
    { code: 'G', name: '綠社', color: '#22c55e' },
  ],
  championshipMode: 'both',
  onlineEntryEnabled: true,
  adminPassword: 'password',
};

export const DEFAULT_EVENTS: SportEvent[] = [
  // 三年級 (丁組 D)
  { code: '男三60(初)', name: '男子三年級60米(初賽)', grade: 'D', type: 'T', sex: 'M', round: 'HEAT', linkedFinalCode: '男三60(決)', isRelay: false, setLane: true, classScore: false, houseScore: false, selfScore: false, doublePoints: false, record: '09.78', recordHolder: '示範紀錄', recordHouseOrClass: '3D', recordYear: '20-21', standard: '11.50', webAllow: true },
  { code: '男三60(決)', name: '男子三年級60米(決賽)', grade: 'D', type: 'T', sex: 'M', round: 'FINAL', isRelay: false, setLane: true, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '09.78', recordHolder: '示範紀錄', recordHouseOrClass: '3D', recordYear: '20-21', standard: '11.50', webAllow: false },
  { code: '女三60(初)', name: '女子三年級60米(初賽)', grade: 'D', type: 'T', sex: 'F', round: 'HEAT', linkedFinalCode: '女三60(決)', isRelay: false, setLane: true, classScore: false, houseScore: false, selfScore: false, doublePoints: false, record: '10.32', recordHolder: '示範紀錄', recordHouseOrClass: '3B', recordYear: '21-22', standard: '12.00', webAllow: true },
  { code: '女三60(決)', name: '女子三年級60米(決賽)', grade: 'D', type: 'T', sex: 'F', round: 'FINAL', isRelay: false, setLane: true, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '10.32', recordHolder: '示範紀錄', recordHouseOrClass: '3B', recordYear: '21-22', standard: '12.00', webAllow: false },
  { code: '男三跳', name: '男子三年級跳遠', grade: 'D', type: 'F', sex: 'M', round: 'DIRECT_FINAL', isRelay: false, setLane: false, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '2.86m', recordHolder: '示範紀錄', recordHouseOrClass: '3A', recordYear: '22-23', standard: '2.10m', webAllow: true },
  { code: '女三跳', name: '女子三年級跳遠', grade: 'D', type: 'F', sex: 'F', round: 'DIRECT_FINAL', isRelay: false, setLane: false, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '2.61m', recordHolder: '示範紀錄', recordHouseOrClass: '3C', recordYear: '22-23', standard: '1.90m', webAllow: true },
  { code: '男三擲', name: '男子三年級擲木球', grade: 'D', type: 'F', sex: 'M', round: 'DIRECT_FINAL', isRelay: false, setLane: false, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '26.07m', recordHolder: '示範紀錄', recordHouseOrClass: '3C', recordYear: '23-24', standard: '16.00m', webAllow: true },
  { code: '女三擲', name: '女子三年級擲木球', grade: 'D', type: 'F', sex: 'F', round: 'DIRECT_FINAL', isRelay: false, setLane: false, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '19.76m', recordHolder: '示範紀錄', recordHouseOrClass: '3A', recordYear: '23-24', standard: '13.00m', webAllow: true },

  // 四年級 (丙組 C)
  { code: '男四100(初)', name: '男子四年級100米(初賽)', grade: 'C', type: 'T', sex: 'M', round: 'HEAT', linkedFinalCode: '男四100(決)', isRelay: false, setLane: true, classScore: false, houseScore: false, selfScore: false, doublePoints: false, record: '15.40', recordHolder: '示範紀錄', recordHouseOrClass: '4B', recordYear: '21-22', standard: '18.00', webAllow: true },
  { code: '男四100(決)', name: '男子四年級100米(決賽)', grade: 'C', type: 'T', sex: 'M', round: 'FINAL', isRelay: false, setLane: true, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '15.40', recordHolder: '示範紀錄', recordHouseOrClass: '4B', recordYear: '21-22', standard: '18.00', webAllow: false },
  { code: '女四100(初)', name: '女子四年級100米(初賽)', grade: 'C', type: 'T', sex: 'F', round: 'HEAT', linkedFinalCode: '女四100(決)', isRelay: false, setLane: true, classScore: false, houseScore: false, selfScore: false, doublePoints: false, record: '15.91', recordHolder: '示範紀錄', recordHouseOrClass: '4D', recordYear: '22-23', standard: '18.80', webAllow: true },
  { code: '女四100(決)', name: '女子四年級100米(決賽)', grade: 'C', type: 'T', sex: 'F', round: 'FINAL', isRelay: false, setLane: true, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '15.91', recordHolder: '示範紀錄', recordHouseOrClass: '4D', recordYear: '22-23', standard: '18.80', webAllow: false },
  { code: '男四跳', name: '男子四年級跳遠', grade: 'C', type: 'F', sex: 'M', round: 'DIRECT_FINAL', isRelay: false, setLane: false, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '3.09m', recordHolder: '示範紀錄', recordHouseOrClass: '4A', recordYear: '22-23', standard: '2.35m', webAllow: true },
  { code: '女四跳', name: '女子四年級跳遠', grade: 'C', type: 'F', sex: 'F', round: 'DIRECT_FINAL', isRelay: false, setLane: false, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '2.91m', recordHolder: '示範紀錄', recordHouseOrClass: '4A', recordYear: '23-24', standard: '2.15m', webAllow: true },
  { code: '男四擲', name: '男子四年級擲木球', grade: 'C', type: 'F', sex: 'M', round: 'DIRECT_FINAL', isRelay: false, setLane: false, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '34.55m', recordHolder: '示範紀錄', recordHouseOrClass: '4C', recordYear: '23-24', standard: '20.00m', webAllow: true },
  { code: '女四擲', name: '女子四年級擲木球', grade: 'C', type: 'F', sex: 'F', round: 'DIRECT_FINAL', isRelay: false, setLane: false, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '20.66m', recordHolder: '示範紀錄', recordHouseOrClass: '4A', recordYear: '22-23', standard: '14.50m', webAllow: true },

  // 五年級 (乙組 B)
  { code: '男五100(初)', name: '男子五年級100米(初賽)', grade: 'B', type: 'T', sex: 'M', round: 'HEAT', linkedFinalCode: '男五100(決)', isRelay: false, setLane: true, classScore: false, houseScore: false, selfScore: false, doublePoints: false, record: '14.26', recordHolder: '示範紀錄', recordHouseOrClass: '5D', recordYear: '22-23', standard: '16.80', webAllow: true },
  { code: '男五100(決)', name: '男子五年級100米(決賽)', grade: 'B', type: 'T', sex: 'M', round: 'FINAL', isRelay: false, setLane: true, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '14.26', recordHolder: '示範紀錄', recordHouseOrClass: '5D', recordYear: '22-23', standard: '16.80', webAllow: false },
  { code: '女五100(初)', name: '女子五年級100米(初賽)', grade: 'B', type: 'T', sex: 'F', round: 'HEAT', linkedFinalCode: '女五100(決)', isRelay: false, setLane: true, classScore: false, houseScore: false, selfScore: false, doublePoints: false, record: '15.51', recordHolder: '示範紀錄', recordHouseOrClass: '5C', recordYear: '21-22', standard: '17.80', webAllow: true },
  { code: '女五100(決)', name: '女子五年級100米(決賽)', grade: 'B', type: 'T', sex: 'F', round: 'FINAL', isRelay: false, setLane: true, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '15.51', recordHolder: '示範紀錄', recordHouseOrClass: '5C', recordYear: '21-22', standard: '17.80', webAllow: false },
  { code: '男五跳', name: '男子五年級跳遠', grade: 'B', type: 'F', sex: 'M', round: 'DIRECT_FINAL', isRelay: false, setLane: false, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '3.52m', recordHolder: '示範紀錄', recordHouseOrClass: '5B', recordYear: '22-23', standard: '2.60m', webAllow: true },
  { code: '女五跳', name: '女子五年級跳遠', grade: 'B', type: 'F', sex: 'F', round: 'DIRECT_FINAL', isRelay: false, setLane: false, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '3.01m', recordHolder: '示範紀錄', recordHouseOrClass: '5A', recordYear: '21-22', standard: '2.35m', webAllow: true },
  { code: '男五擲', name: '男子五年級擲壘球', grade: 'B', type: 'F', sex: 'M', round: 'DIRECT_FINAL', isRelay: false, setLane: false, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '42.93m', recordHolder: '示範紀錄', recordHouseOrClass: '5C', recordYear: '23-24', standard: '25.00m', webAllow: true },
  { code: '女五擲', name: '女子五年級擲壘球', grade: 'B', type: 'F', sex: 'F', round: 'DIRECT_FINAL', isRelay: false, setLane: false, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '25.67m', recordHolder: '示範紀錄', recordHouseOrClass: '5D', recordYear: '22-23', standard: '17.00m', webAllow: true },

  // 六年級 (甲組 A)
  { code: '男六100(初)', name: '男子六年級100米(初賽)', grade: 'A', type: 'T', sex: 'M', round: 'HEAT', linkedFinalCode: '男六100(決)', isRelay: false, setLane: true, classScore: false, houseScore: false, selfScore: false, doublePoints: false, record: '13.23', recordHolder: '示範紀錄', recordHouseOrClass: '6B', recordYear: '23-24', standard: '15.80', webAllow: true },
  { code: '男六100(決)', name: '男子六年級100米(決賽)', grade: 'A', type: 'T', sex: 'M', round: 'FINAL', isRelay: false, setLane: true, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '13.23', recordHolder: '示範紀錄', recordHouseOrClass: '6B', recordYear: '23-24', standard: '15.80', webAllow: false },
  { code: '女六100(初)', name: '女子六年級100米(初賽)', grade: 'A', type: 'T', sex: 'F', round: 'HEAT', linkedFinalCode: '女六100(決)', isRelay: false, setLane: true, classScore: false, houseScore: false, selfScore: false, doublePoints: false, record: '14.92', recordHolder: '示範紀錄', recordHouseOrClass: '6D', recordYear: '22-23', standard: '17.00', webAllow: true },
  { code: '女六100(決)', name: '女子六年級100米(決賽)', grade: 'A', type: 'T', sex: 'F', round: 'FINAL', isRelay: false, setLane: true, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '14.92', recordHolder: '示範紀錄', recordHouseOrClass: '6D', recordYear: '22-23', standard: '17.00', webAllow: false },
  { code: '男六跳', name: '男子六年級跳遠', grade: 'A', type: 'F', sex: 'M', round: 'DIRECT_FINAL', isRelay: false, setLane: false, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '3.90m', recordHolder: '示範紀錄', recordHouseOrClass: '6B', recordYear: '22-23', standard: '2.90m', webAllow: true },
  { code: '女六跳', name: '女子六年級跳遠', grade: 'A', type: 'F', sex: 'F', round: 'DIRECT_FINAL', isRelay: false, setLane: false, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '3.37m', recordHolder: '示範紀錄', recordHouseOrClass: '6D', recordYear: '21-22', standard: '2.55m', webAllow: true },
  { code: '男六擲', name: '男子六年級擲壘球', grade: 'A', type: 'F', sex: 'M', round: 'DIRECT_FINAL', isRelay: false, setLane: false, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '36.70m', recordHolder: '示範紀錄', recordHouseOrClass: '6C', recordYear: '23-24', standard: '27.00m', webAllow: true },
  { code: '女六擲', name: '女子六年級擲壘球', grade: 'A', type: 'F', sex: 'F', round: 'DIRECT_FINAL', isRelay: false, setLane: false, classScore: true, houseScore: true, selfScore: true, doublePoints: false, record: '37.59m', recordHolder: '示範紀錄', recordHouseOrClass: '6D', recordYear: '23-24', standard: '20.00m', webAllow: true },

  // 接力賽與特別項目
  { code: '四4x1', name: '四年級4x100m班際接力', grade: 'C', type: 'T', sex: 'X', round: 'DIRECT_FINAL', isRelay: true, setLane: true, classScore: true, houseScore: false, selfScore: false, doublePoints: true, record: '01:05.81', recordHolder: '4B班代表隊', recordHouseOrClass: '4B', recordYear: '23-24', standard: '', webAllow: false },
  { code: '五4x1', name: '五年級4x100m班際接力', grade: 'B', type: 'T', sex: 'X', round: 'DIRECT_FINAL', isRelay: true, setLane: true, classScore: true, houseScore: false, selfScore: false, doublePoints: true, record: '01:04.37', recordHolder: '5A班代表隊', recordHouseOrClass: '5A', recordYear: '23-24', standard: '', webAllow: false },
  { code: '六4x1', name: '六年級4x100m班際接力', grade: 'A', type: 'T', sex: 'X', round: 'DIRECT_FINAL', isRelay: true, setLane: true, classScore: true, houseScore: false, selfScore: false, doublePoints: true, record: '00:58.58', recordHolder: '6C班代表隊', recordHouseOrClass: '6C', recordYear: '22-23', standard: '', webAllow: false },
  { code: '親子接力', name: '親子接力賽4x100米', grade: 'O', type: 'T', sex: 'X', round: 'DIRECT_FINAL', isRelay: true, isInvitation: true, setLane: true, classScore: false, houseScore: false, selfScore: false, doublePoints: false, record: '', recordHolder: '', recordHouseOrClass: '', recordYear: '', standard: '', webAllow: false },
  { code: '舊生接力', name: '舊生接力賽4x100米', grade: 'O', type: 'T', sex: 'X', round: 'DIRECT_FINAL', isRelay: true, isInvitation: true, setLane: true, classScore: false, houseScore: false, selfScore: false, doublePoints: false, record: '', recordHolder: '', recordHouseOrClass: '', recordYear: '', standard: '', webAllow: false },
];

const SURNAMES = ['陳', '李', '張', '黃', '林', '何', '吳', '周', '梁', '鄭', '謝', '劉', '蔡', '楊', '許', '胡'];
const BOY_NAMES = ['子軒', '宇軒', '浩然', '梓朗', '柏豪', '卓謙', '俊傑', '天朗', '嘉熙', '子謙', '家豪', '志明'];
const GIRL_NAMES = ['梓晴', '凱晴', '心怡', '嘉欣', '芷珊', '樂瑤', '穎彤', '思穎', '子晴', '佩儀', '曉萱', '美琪'];
const HOUSES = ['R', 'Y', 'B', 'G'];

export function createDemoDatabase(): SportsDatabase {
  const students: Student[] = [];
  const levels = [
    { clsLvl: 'P3', num: 3, grade: 'D', birthYear: 2017 },
    { clsLvl: 'P4', num: 4, grade: 'C', birthYear: 2016 },
    { clsLvl: 'P5', num: 5, grade: 'B', birthYear: 2015 },
    { clsLvl: 'P6', num: 6, grade: 'A', birthYear: 2014 },
  ];
  const sections = ['A', 'B', 'C', 'D'];

  let idx = 0;
  for (const lvl of levels) {
    for (const sec of sections) {
      const className = `${lvl.num}${sec}`;
      for (let no = 1; no <= 8; no++) {
        const sex: 'M' | 'F' = no % 2 === 1 ? 'M' : 'F';
        const surname = SURNAMES[(idx * 3 + no) % SURNAMES.length];
        const given =
          sex === 'M'
            ? BOY_NAMES[(idx + no) % BOY_NAMES.length]
            : GIRL_NAMES[(idx + no) % GIRL_NAMES.length];
        const athleteNo = `${className}${String(no).padStart(2, '0')}`;
        const permanentId = `S${2026 - lvl.num}${sec}${String(no).padStart(2, '0')}`;
        const classHistory = [];
        for (let y = 3; y <= lvl.num; y++) {
          const offset = lvl.num - y;
          const startY = 2025 - offset;
          classHistory.push({
            schoolYear: `${startY}-${startY + 1}`,
            clsLvl: `P${y}`,
            className: `${y}${sec}`,
            classNo: no,
          });
        }
        students.push({
          id: `stu_${className}_${no}`,
          permanentId,
          status: 'ACTIVE',
          classHistory,
          clsLvl: lvl.clsLvl,
          className,
          classNo: no,
          cname: `${surname}${given}`,
          ename: `${sex === 'M' ? 'BOY' : 'GIRL'} ${className}-${no}`,
          sex,
          dob: `${lvl.birthYear}-${String(((no + idx) % 12) + 1).padStart(2, '0')}-${String(((no * 3) % 27) + 1).padStart(2, '0')}`,
          house: HOUSES[(idx + no) % HOUSES.length],
          grade: lvl.grade,
          athleteNo,
          password: athleteNo.toLowerCase(),
          webAllow: true,
        });
        idx++;
      }
    }
  }

  // 建立逼真的示範報名
  const entries: EntryRecord[] = [];
  const addEntry = (studentId: string, eventCode: string, teamLabel?: string) => {
    entries.push({ id: `ent_${entries.length + 1}`, studentId, eventCode, teamLabel });
  };

  for (const s of students) {
    const prefix = s.sex === 'M' ? '男' : '女';
    const gradeZh = s.grade === 'A' ? '六' : s.grade === 'B' ? '五' : s.grade === 'C' ? '四' : '三';
    const sprintCode = s.grade === 'D' ? `${prefix}三60(初)` : `${prefix}${gradeZh}100(初)`;
    const jumpCode = `${prefix}${gradeZh}跳`;
    const throwCode = `${prefix}${gradeZh}擲`;

    if (s.classNo <= 6) addEntry(s.id, sprintCode);
    if (s.classNo % 2 === 1) addEntry(s.id, jumpCode);
    if (s.classNo % 2 === 0 && s.classNo <= 6) addEntry(s.id, throwCode);
  }

  // 為四年級至六年級各班加上 4x100m 接力隊（每班 4 名跑手，方便場刊直接呈現 4 棒名單）
  for (const [num, code] of [
    [4, '四4x1'],
    [5, '五4x1'],
    [6, '六4x1'],
  ] as const) {
    for (const sec of sections) {
      const cls = `${num}${sec}`;
      const runners = students.filter((s) => s.className === cls).slice(0, 4);
      for (const r of runners) {
        addEntry(r.id, code, `${cls}班代表隊`);
      }
    }
  }

  // 建立賽程表 (參考 CAPS prgmheat.DBF 順序)
  const programmeOrder: Array<[string, string]> = [
    ['08:30', '男六100(初)'],
    ['08:40', '女六100(初)'],
    ['08:45', '男三跳'],
    ['08:45', '女三跳'],
    ['08:45', '男三擲'],
    ['08:45', '女三擲'],
    ['08:50', '男五100(初)'],
    ['09:00', '女五100(初)'],
    ['09:10', '男四100(初)'],
    ['09:20', '女四100(初)'],
    ['09:20', '男四跳'],
    ['09:20', '女四跳'],
    ['09:20', '男四擲'],
    ['09:20', '女四擲'],
    ['09:30', '男三60(初)'],
    ['09:40', '女三60(初)'],
    ['09:50', '男五跳'],
    ['09:50', '女五跳'],
    ['09:50', '男五擲'],
    ['09:50', '女五擲'],
    ['10:10', '男六跳'],
    ['10:10', '女六跳'],
    ['10:10', '男六擲'],
    ['10:10', '女六擲'],
    ['10:35', '男三60(決)'],
    ['10:40', '女三60(決)'],
    ['10:45', '男四100(決)'],
    ['10:50', '女四100(決)'],
    ['10:55', '男五100(決)'],
    ['11:00', '女五100(決)'],
    ['11:05', '男六100(決)'],
    ['11:10', '女六100(決)'],
    ['11:20', '四4x1'],
    ['11:30', '五4x1'],
    ['11:40', '六4x1'],
    ['11:55', '親子接力'],
    ['12:05', '舊生接力'],
  ];

  const eventMap = new Map(DEFAULT_EVENTS.map((e) => [e.code, e]));
  let laneResults = DEFAULT_EVENTS.flatMap((ev) =>
    ev.round === 'FINAL' ? [] : generateHeatsForEvent(ev, entries, students, DEFAULT_CONFIG)
  );

  // 預填部分項目的示範成績，讓使用者打開即可體驗計分、破紀錄及冠軍榜
  const fillSampleTrack = (eventCode: string, baseSec: number, step: number) => {
    const ev = eventMap.get(eventCode);
    if (!ev) return;
    const rows = laneResults.filter((r) => r.eventCode === eventCode);
    const updated = rows.map((r, i) => ({
      ...r,
      record: (baseSec + ((i * 7 + 3) % rows.length) * step).toFixed(2),
      status: 'OK' as const,
    }));
    const scored = recalculateEventResults(ev, updated, DEFAULT_CONFIG);
    laneResults = [...laneResults.filter((r) => r.eventCode !== eventCode), ...scored];
  };

  const fillSampleField = (eventCode: string, baseDist: number, step: number) => {
    const ev = eventMap.get(eventCode);
    if (!ev) return;
    const rows = laneResults.filter((r) => r.eventCode === eventCode);
    const updated = rows.map((r, i) => {
      const d1 = baseDist - ((i * 5 + 2) % rows.length) * step;
      const d2 = d1 + 0.08;
      const d3 = i === 1 ? baseDist + 0.12 : d1 - 0.05; // 讓其中一位示範破紀錄！
      return {
        ...r,
        attempts: [d1.toFixed(2), d2.toFixed(2), d3.toFixed(2)],
        record: `${Math.max(d1, d2, d3).toFixed(2)}m`,
        status: 'OK' as const,
      };
    });
    const scored = recalculateEventResults(ev, updated, DEFAULT_CONFIG);
    laneResults = [...laneResults.filter((r) => r.eventCode !== eventCode), ...scored];
  };

  fillSampleTrack('男六100(初)', 13.45, 0.24);
  fillSampleTrack('女六100(初)', 15.10, 0.26);
  fillSampleField('男六跳', 3.85, 0.14);
  fillSampleField('女六跳', 3.30, 0.12);
  fillSampleField('男五跳', 3.40, 0.13);
  fillSampleField('女三跳', 2.55, 0.10);

  // 自動示範晉級男六100(決)並填入決賽成績
  const boy6Heat = eventMap.get('男六100(初)')!;
  const boy6Final = eventMap.get('男六100(決)')!;
  const boy6FinalLanes = advanceHeatsToFinal(
    boy6Heat,
    boy6Final,
    laneResults.filter((r) => r.eventCode === '男六100(初)'),
    DEFAULT_CONFIG
  );
  const boy6FinalScored = recalculateEventResults(
    boy6Final,
    boy6FinalLanes.map((r, i) => ({
      ...r,
      record: (13.15 + i * 0.22).toFixed(2), // 13.15s 破 13.23s 大會紀錄！
      status: 'OK' as const,
    })),
    DEFAULT_CONFIG
  );
  laneResults.push(...boy6FinalScored);

  // 填入六年級 4x100m 接力示範成績
  const relay6 = eventMap.get('六4x1')!;
  const relay6Rows = laneResults.filter((r) => r.eventCode === '六4x1');
  const relay6Scored = recalculateEventResults(
    relay6,
    relay6Rows.map((r, i) => ({
      ...r,
      record: `00:${(59.2 + i * 1.35).toFixed(2)}`,
      status: 'OK' as const,
    })),
    DEFAULT_CONFIG
  );
  laneResults = [...laneResults.filter((r) => r.eventCode !== '六4x1'), ...relay6Scored];

  const programme: ProgrammeItem[] = programmeOrder.map(([time, code], i) => {
    const ev = eventMap.get(code)!;
    const heatsForEv = laneResults.filter((r) => r.eventCode === code);
    const maxHeat = heatsForEv.reduce((m, r) => Math.max(m, r.heatNum), 0);
    return {
      id: `prg_${i + 1}`,
      eventNum: i + 1,
      time,
      day: 'HEAT_DAY',
      eventCode: code,
      isFinal: ev.round !== 'HEAT',
      totalHeats: maxHeat || 1,
      partBonus: ev.round !== 'HEAT',
      stdBonus: ev.round !== 'HEAT',
      recBonus: true,
      bonusMultiplier: ev.doublePoints ? 2 : 1,
    };
  });

  // 建立 2023-2024 與 2024-2025 兩屆示範歷史封存（讓小六／小五學生立即呈現多年成長進步軌跡）
  const p6Students = students.filter((s) => s.clsLvl === 'P6');
  const p5Students = students.filter((s) => s.clsLvl === 'P5');

  const arch2023Records = p6Students.slice(0, 12).flatMap((s, i) => {
    const prevCls = `4${s.className.slice(1)}`;
    const prefix = s.sex === 'M' ? '男' : '女';
    return [
      {
        id: `arch23_${s.id}_100`,
        schoolYear: '2023-2024',
        meetTitle: '第 18 屆周年陸運會',
        permanentId: s.permanentId!,
        studentId: s.id,
        cname: s.cname,
        ename: s.ename,
        clsLvl: 'P4',
        className: prevCls,
        grade: 'C',
        sex: s.sex,
        eventCode: `${prefix}四100(決)`,
        eventName: `${prefix}子四年級100米(決賽)`,
        eventType: 'T' as const,
        isRelay: false,
        record: (15.8 + i * 0.28).toFixed(2),
        finalPos: i < 8 ? i + 1 : undefined,
        totalScore: i < 8 ? [9, 7, 6, 5, 4, 3, 2, 1][i] + 1 : 1,
        remarks: '',
      },
      {
        id: `arch23_${s.id}_lj`,
        schoolYear: '2023-2024',
        meetTitle: '第 18 屆周年陸運會',
        permanentId: s.permanentId!,
        studentId: s.id,
        cname: s.cname,
        ename: s.ename,
        clsLvl: 'P4',
        className: prevCls,
        grade: 'C',
        sex: s.sex,
        eventCode: `${prefix}四跳`,
        eventName: `${prefix}子四年級跳遠`,
        eventType: 'F' as const,
        isRelay: false,
        record: `${(2.85 - i * 0.08).toFixed(2)}m`,
        finalPos: i < 8 ? i + 1 : undefined,
        totalScore: i < 8 ? [9, 7, 6, 5, 4, 3, 2, 1][i] + 1 : 1,
        remarks: '',
      },
    ];
  });

  const arch2024Records = [...p6Students.slice(0, 12), ...p5Students.slice(0, 8)].flatMap((s, i) => {
    const isP6Now = s.clsLvl === 'P6';
    const prevNum = isP6Now ? 5 : 4;
    const prevCls = `${prevNum}${s.className.slice(1)}`;
    const prefix = s.sex === 'M' ? '男' : '女';
    const zh = isP6Now ? '五' : '四';
    return [
      {
        id: `arch24_${s.id}_100`,
        schoolYear: '2024-2025',
        meetTitle: '第 19 屆周年陸運會',
        permanentId: s.permanentId!,
        studentId: s.id,
        cname: s.cname,
        ename: s.ename,
        clsLvl: `P${prevNum}`,
        className: prevCls,
        grade: isP6Now ? 'B' : 'C',
        sex: s.sex,
        eventCode: `${prefix}${zh}100(決)`,
        eventName: `${prefix}子${zh}年級100米(決賽)`,
        eventType: 'T' as const,
        isRelay: false,
        record: (14.4 + (i % 10) * 0.25).toFixed(2),
        finalPos: (i % 8) + 1,
        totalScore: [9, 7, 6, 5, 4, 3, 2, 1][i % 8] + 1,
        remarks: '',
      },
      {
        id: `arch24_${s.id}_lj`,
        schoolYear: '2024-2025',
        meetTitle: '第 19 屆周年陸運會',
        permanentId: s.permanentId!,
        studentId: s.id,
        cname: s.cname,
        ename: s.ename,
        clsLvl: `P${prevNum}`,
        className: prevCls,
        grade: isP6Now ? 'B' : 'C',
        sex: s.sex,
        eventCode: `${prefix}${zh}跳`,
        eventName: `${prefix}子${zh}年級跳遠`,
        eventType: 'F' as const,
        isRelay: false,
        record: `${(3.38 - (i % 10) * 0.09).toFixed(2)}m`,
        finalPos: (i % 8) + 1,
        totalScore: [9, 7, 6, 5, 4, 3, 2, 1][i % 8] + 1,
        remarks: '',
      },
    ];
  });

  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    config: DEFAULT_CONFIG,
    students,
    events: DEFAULT_EVENTS,
    entries,
    programme,
    laneResults,
    brokenRecords: [],
    serviceTeams: [
      { code: 'TIME-KEEPERS', name: '計時組', classScore: true, houseScore: true, bonusScore: 1, memberIds: [] },
      { code: 'SCOUTS', name: '童軍服務', classScore: true, houseScore: true, bonusScore: 1, memberIds: [] },
      { code: 'YRC', name: '救傷服務', classScore: true, houseScore: true, bonusScore: 1, memberIds: [] },
    ],
    archives: [
      {
        schoolYear: '2023-2024',
        meetTitle: '第 18 屆周年陸運會',
        archivedAt: '2024-06-30T08:00:00.000Z',
        totalStudents: 120,
        totalParticipants: 96,
        championClass: '6A',
        championScore: 128,
        studentRecords: arch2023Records,
        brokenRecords: [],
      },
      {
        schoolYear: '2024-2025',
        meetTitle: '第 19 屆周年陸運會',
        archivedAt: '2025-06-30T08:00:00.000Z',
        totalStudents: 124,
        totalParticipants: 102,
        championClass: '6B',
        championScore: 142,
        studentRecords: arch2024Records,
        brokenRecords: [],
      },
    ],
  };
}

export function createBlankDatabase(schoolName = '香港示範小學'): SportsDatabase {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    config: { ...DEFAULT_CONFIG, schoolName },
    students: [],
    events: DEFAULT_EVENTS.map((e) => ({
      ...e,
      record: '',
      recordHolder: '',
      recordHouseOrClass: '',
      recordYear: '',
      standard: '',
    })),
    entries: [],
    programme: [],
    laneResults: [],
    brokenRecords: [],
    serviceTeams: [
      { code: 'TIME-KEEPERS', name: '計時組', classScore: true, houseScore: true, bonusScore: 1, memberIds: [] },
      { code: 'SCOUTS', name: '童軍服務', classScore: true, houseScore: true, bonusScore: 1, memberIds: [] },
      { code: 'YRC', name: '救傷服務', classScore: true, houseScore: true, bonusScore: 1, memberIds: [] },
    ],
  };
}
