import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Globe,
  Upload,
} from 'lucide-react';
import type { EntryRecord, SportsDatabase, Student } from '../types.ts';
import { importEntriesFile } from '../api.ts';
import { validateStudentEntries } from '../engine/sportsEngine.ts';

interface EntriesPageProps {
  db: SportsDatabase;
  onUpdateDb: (updater: (prev: SportsDatabase) => SportsDatabase) => void;
  onMutateEntries: (ops: {
    add?: EntryRecord[];
    remove?: Array<{ studentId: string; eventCode: string }>;
  }) => void;
  onNotify: (msg: string) => void;
}

export const EntriesPage: React.FC<EntriesPageProps> = ({
  db,
  onUpdateDb,
  onMutateEntries,
  onNotify,
}) => {
  const [tab, setTab] = useState<'matrix' | 'stats' | 'online'>('matrix');
  const activeStudents = useMemo(
    () => db.students.filter((s) => (s.status || 'ACTIVE') === 'ACTIVE'),
    [db.students]
  );
  const allClasses = useMemo(
    () => [...new Set(activeStudents.map((s) => s.className))].sort(),
    [activeStudents]
  );
  const [selectedClass, setSelectedClass] = useState(allClasses[0] || '');

  // 網上自助報名登入狀態 (對應原 CAPS CSPORTS_ENTRY)
  const [onlineClass, setOnlineClass] = useState(allClasses[0] || '');
  const [onlineNo, setOnlineNo] = useState('1');
  const [onlinePwd, setOnlinePwd] = useState('');
  const [onlineStudentId, setOnlineStudentId] = useState<string | null>(null);
  const [onlineError, setOnlineError] = useState('');

  const activeClass = allClasses.includes(selectedClass) ? selectedClass : allClasses[0] || '';

  const classStudents = useMemo(
    () =>
      activeStudents
        .filter((s) => s.className === activeClass)
        .sort((a, b) => a.classNo - b.classNo),
    [activeStudents, activeClass]
  );

  // 可供報名之項目（排除由初賽晉級之決賽）
  const registrableEvents = useMemo(
    () => db.events.filter((e) => e.round !== 'FINAL'),
    [db.events]
  );

  // 依班別所屬組別篩選該班適用的個人項目
  const classGrade = classStudents[0]?.grade || '';
  const classEvents = useMemo(
    () =>
      registrableEvents.filter(
        (e) => !e.isRelay && (e.grade === classGrade || e.grade === 'O' || e.grade === 'X')
      ),
    [registrableEvents, classGrade]
  );
  const relayEvents = useMemo(
    () =>
      registrableEvents.filter(
        (e) => e.isRelay && (e.grade === classGrade || e.grade === 'O' || e.grade === 'X')
      ),
    [registrableEvents, classGrade]
  );

  const entrySet = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const ent of db.entries) {
      if (!map.has(ent.studentId)) map.set(ent.studentId, new Set());
      map.get(ent.studentId)!.add(ent.eventCode);
    }
    return map;
  }, [db.entries]);

  const toggleStudentEvent = (student: Student, eventCode: string, teamLabel?: string) => {
    const currentCodes = [...(entrySet.get(student.id) || [])];
    const hasIt = currentCodes.includes(eventCode);

    if (hasIt) {
      onMutateEntries({ remove: [{ studentId: student.id, eventCode }] });
      return;
    }

    const nextCodes = [...currentCodes, eventCode];
    const check = validateStudentEntries(student, nextCodes, db.events, db.config);
    if (!check.valid) {
      onNotify(`無法報名：${check.errors.join('；')}`);
      return;
    }

    const newRec: EntryRecord = {
      id: `ent_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      studentId: student.id,
      eventCode,
      teamLabel,
    };
    onMutateEntries({ add: [newRec] });
  };

  const toggleRelayRunner = (eventCode: string, student: Student, isInvitation?: boolean) => {
    const teamLabel = isInvitation
      ? `${student.cname} (${student.className})`
      : `${activeClass}班代表隊`;
    const exists = db.entries.some(
      (e) => e.eventCode === eventCode && e.studentId === student.id
    );
    if (exists) {
      onMutateEntries({ remove: [{ studentId: student.id, eventCode }] });
    } else {
      onMutateEntries({
        add: [
          {
            id: `ent_relay_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            studentId: student.id,
            eventCode,
            teamLabel,
          },
        ],
      });
    }
  };

  const clearClassRelay = (eventCode: string) => {
    const removeList = classStudents.map((s) => ({ studentId: s.id, eventCode }));
    onMutateEntries({ remove: removeList });
    onNotify(`已清空 ${activeClass} 班在「${eventCode}」的接力名單`);
  };

  const handleImportEntriesDbf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await importEntriesFile(file);
    e.target.value = '';
    if (!res.ok || !res.rawEntries) {
      onNotify(res.error || '匯入失敗');
      return;
    }
    const stuLookup = new Map(db.students.map((s) => [`${s.className}_${s.classNo}`, s]));
    const imported: EntryRecord[] = [];
    for (const r of res.rawEntries) {
      const stu = stuLookup.get(`${r.className}_${r.classNo}`);
      if (!stu) continue;
      imported.push({
        id: `ent_imp_${imported.length + 1}`,
        studentId: stu.id,
        eventCode: r.eventCode,
      });
    }
    if (imported.length === 0) {
      onNotify('未配對到任何學生，請先匯入對應的 STUDENT.DBF');
      return;
    }
    const replace = window.confirm(
      `成功配對 ${imported.length} 條報名紀錄！\n按「確定」取代現有報名表；按「取消」合併新增。`
    );
    onUpdateDb((prev) => ({
      ...prev,
      entries: replace ? imported : [...prev.entries, ...imported],
    }));
    onNotify(`已成功匯入 ${imported.length} 條報名紀錄`);
  };

  const handleOnlineLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setOnlineError('');
    const stu = db.students.find(
      (s) => s.className === onlineClass && s.classNo === Number(onlineNo)
    );
    if (!stu) {
      setOnlineError('找不到此班別及班號的學生');
      return;
    }
    const pwd = onlinePwd.trim().toLowerCase();
    if (pwd !== stu.password.toLowerCase() && pwd !== db.config.adminPassword.toLowerCase()) {
      setOnlineError(`密碼不正確（示範學生密碼為運動員編號小寫如 ${stu.password}，或老師萬用密碼 ${db.config.adminPassword}）`);
      return;
    }
    setOnlineStudentId(stu.id);
  };

  const onlineStudent = db.students.find((s) => s.id === onlineStudentId) || null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">報名管理與網上報名系統</h1>
          <p className="text-sm text-slate-500">
            支援按班別矩陣式快速勾選、規則自動檢查，以及學生／班主任自助網上報名模式
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            <Upload className="h-4 w-4" /> 匯入 CAPS entry.DBF
            <input type="file" accept=".dbf,.DBF" onChange={handleImportEntriesDbf} className="hidden" />
          </label>
        </div>
      </div>

      {/* 子分頁切換 */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          onClick={() => setTab('matrix')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ${
            tab === 'matrix' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <ClipboardCheck className="h-4 w-4" /> 班級矩陣快速報名
        </button>
        <button
          onClick={() => setTab('stats')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ${
            tab === 'stats' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <BarChart3 className="h-4 w-4" /> 報名統計總覽
        </button>
        <button
          onClick={() => setTab('online')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ${
            tab === 'online' ? 'bg-emerald-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Globe className="h-4 w-4" /> 網上自助報名入口
        </button>
      </div>

      {tab === 'matrix' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-slate-700">選擇班別：</span>
              {allClasses.map((cls) => (
                <button
                  key={cls}
                  onClick={() => setSelectedClass(cls)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                    activeClass === cls
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cls}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-500">
              每生限報個人項目：最多 <strong>{db.config.maxEventsPerStudent}</strong> 項
            </span>
          </div>

          {/* 接力賽報名區（自動區分：班際 4 棒接力 vs 親子／自由參加不限人數接力） */}
          {relayEvents.length > 0 && activeClass && (
            <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-bold text-amber-950">
                  {activeClass} 班接力及親子項目報名
                </div>
                <span className="text-xs text-amber-800">
                  班際 4×100m 建議選 4 位跑手；親子／邀請接力自由參加、不限每班人數
                </span>
              </div>
              <div className="space-y-3">
                {relayEvents.map((ev) => {
                  const isFreeRelay = Boolean(ev.isInvitation) || /親子|邀請|家長|舊生/i.test(ev.name + ev.code);
                  const clsIds = new Set(classStudents.map((s) => s.id));
                  const selectedRunners = db.entries
                    .filter((e) => e.eventCode === ev.code && clsIds.has(e.studentId))
                    .map((e) => classStudents.find((s) => s.id === e.studentId))
                    .filter((s): s is Student => Boolean(s))
                    .sort((a, b) => a.classNo - b.classNo);
                  const selectedIdSet = new Set(selectedRunners.map((s) => s.id));

                  return (
                    <div
                      key={ev.code}
                      className={`rounded-xl border bg-white p-3.5 shadow-xs ${
                        isFreeRelay ? 'border-sky-200' : 'border-amber-200'
                      }`}
                    >
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <CheckCircle2
                            className={`h-4 w-4 ${
                              isFreeRelay
                                ? selectedRunners.length > 0
                                  ? 'text-sky-600'
                                  : 'text-slate-300'
                                : selectedRunners.length >= 4
                                  ? 'text-emerald-600'
                                  : selectedRunners.length > 0
                                    ? 'text-amber-500'
                                    : 'text-slate-300'
                            }`}
                          />
                          <span className="text-sm font-bold text-slate-900">{ev.name}</span>
                          {isFreeRelay ? (
                            <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
                              自由參加・不限人數（本班已報 {selectedRunners.length} 人）
                            </span>
                          ) : (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                selectedRunners.length === 4
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : selectedRunners.length > 0
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              已選 {selectedRunners.length} / 4 人
                            </span>
                          )}
                        </div>
                        {selectedRunners.length > 0 && (
                          <button
                            type="button"
                            onClick={() => clearClassRelay(ev.code)}
                            className="text-xs font-medium text-red-600 hover:underline"
                          >
                            清空此班名單
                          </button>
                        )}
                      </div>

                      {/* 已選跑手／參加者清單 */}
                      {selectedRunners.length > 0 && (
                        <div className="mb-2.5 flex flex-wrap gap-1.5">
                          {selectedRunners.map((stu, idx) => (
                            <button
                              key={stu.id}
                              type="button"
                              onClick={() => toggleRelayRunner(ev.code, stu, isFreeRelay)}
                              title="點擊移除"
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-white ${
                                isFreeRelay
                                  ? 'bg-sky-600 hover:bg-sky-700'
                                  : 'bg-amber-500 hover:bg-amber-600'
                              }`}
                            >
                              <span>
                                {isFreeRelay
                                  ? `${stu.cname} (${stu.classNo}號)`
                                  : `第${idx + 1}棒：${stu.cname} (${stu.classNo})`}
                              </span>
                              <span className="ml-0.5 opacity-80">×</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {/* 下拉快速加入 */}
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value=""
                          onChange={(e) => {
                            const stu = classStudents.find((s) => s.id === e.target.value);
                            if (stu) toggleRelayRunner(ev.code, stu, isFreeRelay);
                          }}
                          className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
                        >
                          <option value="">
                            ＋ 從 {activeClass} 班加入{isFreeRelay ? '參加學生' : '接力跑手'}...
                          </option>
                          {classStudents
                            .filter((s) => !selectedIdSet.has(s.id))
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.classNo}號 {s.cname} ({s.sex === 'M' ? '男' : '女'})
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 個人項目勾選矩陣 */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100 text-xs font-semibold text-slate-700">
                <tr>
                  <th className="sticky left-0 bg-slate-100 px-3 py-3">號數</th>
                  <th className="sticky left-12 bg-slate-100 px-3 py-3">姓名</th>
                  <th className="px-2 py-3">性別</th>
                  <th className="px-2 py-3">已報</th>
                  {classEvents.map((ev) => (
                    <th key={ev.code} className="px-2 py-3 text-center">
                      <div className="font-bold text-slate-800">{ev.code}</div>
                      <div className="text-[11px] font-normal text-slate-500">
                        {ev.sex === 'M' ? '男' : ev.sex === 'F' ? '女' : '混'}·{ev.type === 'T' ? '徑' : '田'}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classStudents.map((stu) => {
                  const chosen = entrySet.get(stu.id) || new Set<string>();
                  const individualCount = [...chosen].filter((code) => {
                    const ev = db.events.find((e) => e.code === code);
                    return ev && !ev.isRelay && !ev.isInvitation;
                  }).length;
                  return (
                    <tr key={stu.id} className="hover:bg-slate-50">
                      <td className="sticky left-0 bg-white px-3 py-2 font-mono text-xs text-slate-500">
                        {stu.classNo}
                      </td>
                      <td className="sticky left-12 bg-white px-3 py-2 font-medium text-slate-900">
                        {stu.cname}
                      </td>
                      <td className="px-2 py-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                            stu.sex === 'M' ? 'bg-sky-100 text-sky-700' : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {stu.sex === 'M' ? '男' : '女'}
                        </span>
                      </td>
                      <td className="px-2 py-2">
                        <span
                          className={`rounded px-2 py-0.5 text-xs font-bold ${
                            individualCount >= db.config.maxEventsPerStudent
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {individualCount}/{db.config.maxEventsPerStudent}
                        </span>
                      </td>
                      {classEvents.map((ev) => {
                        const allowed = ev.sex === 'X' || ev.sex === stu.sex;
                        const checked = chosen.has(ev.code);
                        return (
                          <td key={ev.code} className="px-2 py-2 text-center">
                            {allowed ? (
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleStudentEvent(stu, ev.code)}
                                className="h-4 w-4 cursor-pointer rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                              />
                            ) : (
                              <span className="text-slate-200">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
                {classStudents.length === 0 && (
                  <tr>
                    <td colSpan={classEvents.length + 4} className="px-4 py-10 text-center text-slate-400">
                      尚未有學生資料，請先於「學生資料」匯入學生名單。
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'stats' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-base font-bold text-slate-800">各項目報名人數統計</h3>
            <div className="max-h-[480px] overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-slate-100 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">項目編號</th>
                    <th className="px-3 py-2">項目名稱</th>
                    <th className="px-3 py-2 text-right">報名人數/隊數</th>
                    <th className="px-3 py-2 text-right">預計組數</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {registrableEvents.map((ev) => {
                    const count = db.entries.filter((e) => e.eventCode === ev.code).length;
                    const heats = ev.setLane
                      ? Math.ceil(count / Math.max(1, db.config.numLanes))
                      : count > 0
                        ? 1
                        : 0;
                    return (
                      <tr key={ev.code}>
                        <td className="px-3 py-2 font-mono text-xs font-semibold text-blue-700">{ev.code}</td>
                        <td className="px-3 py-2">{ev.name}</td>
                        <td className="px-3 py-2 text-right font-bold">{count}</td>
                        <td className="px-3 py-2 text-right text-slate-500">{heats} 組</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-base font-bold text-slate-800">各班參與率統計</h3>
            <div className="max-h-[480px] overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-slate-100 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">班別</th>
                    <th className="px-3 py-2 text-right">全班人數</th>
                    <th className="px-3 py-2 text-right">已報名人數</th>
                    <th className="px-3 py-2 text-right">總報名人次</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {allClasses.map((cls) => {
                    const stus = db.students.filter((s) => s.className === cls);
                    const ids = new Set(stus.map((s) => s.id));
                    const clsEntries = db.entries.filter((e) => ids.has(e.studentId));
                    const uniqueParticipants = new Set(clsEntries.map((e) => e.studentId)).size;
                    return (
                      <tr key={cls}>
                        <td className="px-3 py-2 font-bold text-slate-800">{cls} 班</td>
                        <td className="px-3 py-2 text-right">{stus.length}</td>
                        <td className="px-3 py-2 text-right font-semibold text-emerald-700">
                          {uniqueParticipants} ({stus.length ? Math.round((uniqueParticipants / stus.length) * 100) : 0}%)
                        </td>
                        <td className="px-3 py-2 text-right">{clsEntries.length}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'online' && (
        <div className="mx-auto max-w-2xl rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm">
          {!db.config.onlineEntryEnabled ? (
            <div className="flex items-center gap-3 text-amber-700">
              <AlertTriangle className="h-5 w-5" />
              網上報名目前已關閉，請於「系統設定」中啟用。
            </div>
          ) : !onlineStudent ? (
            <form onSubmit={handleOnlineLogin} className="space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-lg font-bold text-slate-900">
                  {db.config.schoolName} — 陸運會網上自助報名
                </h2>
                <p className="text-xs text-slate-500">
                  對標原 CAPS 網上報名系統 (CSPORTS_ENTRY)，學生或老師可輸入班別、學號及密碼登入選報項目
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">班別</label>
                  <select
                    value={onlineClass}
                    onChange={(e) => setOnlineClass(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {allClasses.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">學號 (班號)</label>
                  <input
                    type="number"
                    min={1}
                    value={onlineNo}
                    onChange={(e) => setOnlineNo(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">密碼</label>
                  <input
                    type="password"
                    placeholder="學生密碼 / 老師萬用密碼"
                    value={onlinePwd}
                    onChange={(e) => setOnlinePwd(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              {onlineError && <p className="text-xs font-medium text-red-600">{onlineError}</p>}
              <button
                type="submit"
                className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                登入選擇比賽項目
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    歡迎，{onlineStudent.className} ({onlineStudent.classNo}號) {onlineStudent.cname}
                  </h2>
                  <p className="text-xs text-slate-500">
                    組別：{onlineStudent.grade}組 · 性別：{onlineStudent.sex === 'M' ? '男' : '女'} · 最多可選{' '}
                    {db.config.maxEventsPerStudent} 項個人項目
                  </p>
                </div>
                <button
                  onClick={() => {
                    setOnlineStudentId(null);
                    setOnlinePwd('');
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  登出
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {registrableEvents
                  .filter(
                    (ev) =>
                      ev.webAllow &&
                      !ev.isRelay &&
                      (ev.grade === onlineStudent.grade || ev.grade === 'O') &&
                      (ev.sex === 'X' || ev.sex === onlineStudent.sex)
                  )
                  .map((ev) => {
                    const checked = entrySet.get(onlineStudent.id)?.has(ev.code) || false;
                    return (
                      <button
                        key={ev.code}
                        onClick={() => toggleStudentEvent(onlineStudent, ev.code)}
                        className={`flex items-center justify-between rounded-xl border p-3 text-left transition ${
                          checked
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div>
                          <div className="font-semibold text-sm">{ev.name}</div>
                          <div className="text-xs text-slate-500">
                            {ev.type === 'T' ? '徑賽' : '田賽'} · 紀錄：{ev.record || '無'}
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            checked ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {checked ? '已選' : '選報'}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
