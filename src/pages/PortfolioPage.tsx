import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowRight,
  Award,
  CheckCircle2,
  GraduationCap,
  History,
  Printer,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { SportsDatabase } from '../types.ts';
import {
  buildCurrentYearArchive,
  buildStudentPortfolio,
  computeNextClassForStudent,
  executeAcademicYearPromotion,
  getNextMeetTitle,
  getNextSchoolYear,
  getStudentPermanentId,
  type PromotionOverride,
} from '../engine/sportsEngine.ts';
import { createServerBackup } from '../api.ts';

interface PortfolioPageProps {
  db: SportsDatabase;
  onUpdateDb: (updater: (prev: SportsDatabase) => SportsDatabase) => void;
  onRefreshServerInfo: () => void;
  onNotify: (msg: string) => void;
}

export const PortfolioPage: React.FC<PortfolioPageProps> = ({
  db,
  onUpdateDb,
  onRefreshServerInfo,
  onNotify,
}) => {
  const [tab, setTab] = useState<'portfolio' | 'promotion'>('portfolio');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'GRADUATED'>('ACTIVE');
  const [search, setSearch] = useState('');

  // 預設選取一位六年級學生方便直接檢視多年成長檔案
  const defaultStudent = useMemo(
    () =>
      db.students.find((s) => (s.status || 'ACTIVE') === 'ACTIVE' && s.clsLvl === 'P6') ||
      db.students[0] ||
      null,
    [db.students]
  );
  const [selectedStudentId, setSelectedStudentId] = useState<string>(defaultStudent?.id || '');

  // 自動升班設定狀態
  const [nextYear, setNextYear] = useState(() => getNextSchoolYear(db.config.schoolYear));
  const [nextTitle, setNextTitle] = useState(() => getNextMeetTitle(db.config.meetTitle));
  const [keepProgramme, setKeepProgramme] = useState(true);
  const [promoSearch, setPromoSearch] = useState('');
  const [overrides, setOverrides] = useState<Record<string, PromotionOverride>>({});

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.students
      .filter((s) => {
        const st = s.status || 'ACTIVE';
        if (statusFilter === 'ACTIVE' && st !== 'ACTIVE') return false;
        if (statusFilter === 'GRADUATED' && st !== 'GRADUATED') return false;
        if (!q) return true;
        return (
          s.cname.toLowerCase().includes(q) ||
          s.ename.toLowerCase().includes(q) ||
          s.className.toLowerCase().includes(q) ||
          getStudentPermanentId(s).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const stA = a.status === 'GRADUATED' ? 1 : 0;
        const stB = b.status === 'GRADUATED' ? 1 : 0;
        return stA - stB || b.clsLvl.localeCompare(a.clsLvl) || a.className.localeCompare(b.className) || a.classNo - b.classNo;
      });
  }, [db.students, statusFilter, search]);

  const selectedStudent = useMemo(
    () => db.students.find((s) => s.id === selectedStudentId) || filteredStudents[0] || null,
    [db.students, selectedStudentId, filteredStudents]
  );

  const portfolio = useMemo(
    () => (selectedStudent ? buildStudentPortfolio(db, selectedStudent) : null),
    [db, selectedStudent]
  );

  // 升班人數預覽統計
  const activeStudents = useMemo(
    () => db.students.filter((s) => (s.status || 'ACTIVE') === 'ACTIVE'),
    [db.students]
  );

  const promotionSummary = useMemo(() => {
    const byLevel = new Map<string, { from: string; to: string; count: number; isGrad: boolean }>();
    let retainCount = 0;
    let leftCount = 0;

    for (const s of activeStudents) {
      const ov = overrides[s.id];
      if (ov?.action === 'LEFT') {
        leftCount++;
        continue;
      }
      if (ov?.action === 'RETAIN') {
        retainCount++;
        continue;
      }
      const next = computeNextClassForStudent(s);
      const key = s.clsLvl || '其他';
      if (!byLevel.has(key)) {
        byLevel.set(key, {
          from: key,
          to: next.isGraduating ? '畢業校友 (永久存檔)' : next.nextClsLvl,
          count: 0,
          isGrad: next.isGraduating,
        });
      }
      byLevel.get(key)!.count++;
    }
    return {
      levels: [...byLevel.values()].sort((a, b) => a.from.localeCompare(b.from)),
      retainCount,
      leftCount,
    };
  }, [activeStudents, overrides]);

  const promoFilteredStudents = useMemo(() => {
    const q = promoSearch.trim().toLowerCase();
    return activeStudents
      .filter((s) => {
        if (!q) return true;
        return (
          s.cname.toLowerCase().includes(q) ||
          s.className.toLowerCase().includes(q) ||
          s.clsLvl.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.clsLvl.localeCompare(a.clsLvl) || a.className.localeCompare(b.className) || a.classNo - b.classNo);
  }, [activeStudents, promoSearch]);

  const handleArchiveOnly = () => {
    const arch = buildCurrentYearArchive(db);
    onUpdateDb((prev) => ({
      ...prev,
      archives: [
        ...(prev.archives || []).filter((a) => a.schoolYear !== arch.schoolYear),
        arch,
      ].sort((a, b) => a.schoolYear.localeCompare(b.schoolYear)),
    }));
    onNotify(`已封存 ${arch.schoolYear} 學年共 ${arch.studentRecords.length} 筆學生成績紀錄！`);
  };

  const handleRunPromotion = async () => {
    if (!nextYear.trim()) {
      onNotify('請輸入新學年名稱（例：2026-2027）');
      return;
    }
    if (
      !window.confirm(
        `確定要執行「${db.config.schoolYear} → ${nextYear}」學年結算與自動升班嗎？\n\n系統將會：\n1. 先自動建立一份伺服器完整備份\n2. 永久封存 ${db.config.schoolYear} 學年全部學生比賽成績\n3. P1~P5 自動升一級並更新組別與編號；P6 自動歸入畢業校友庫（永久保留六年紀錄）\n4. 清空新一屆報名表與線道成績（保留全部比賽項目與歷屆大會紀錄）`
      )
    ) {
      return;
    }

    await createServerBackup();
    onRefreshServerInfo();

    const { nextDb, stats } = executeAcademicYearPromotion(db, {
      nextSchoolYear: nextYear.trim(),
      nextMeetTitle: nextTitle.trim() || db.config.meetTitle,
      overrides,
      keepProgrammeTemplate: keepProgramme,
    });

    onUpdateDb(() => nextDb);
    setOverrides({});
    setNextYear(getNextSchoolYear(nextYear.trim()));
    setNextTitle(getNextMeetTitle(nextTitle.trim() || db.config.meetTitle));
    onNotify(
      `自動升班完成！已封存 ${stats.archivedRecords} 筆成績；升班 ${stats.promoted} 人、畢業存檔 ${stats.graduated} 人、留級 ${stats.retained} 人。`
    );
  };

  return (
    <div className="space-y-5">
      {/* 頂部標題與切換（列印時隱藏） */}
      <div className="no-print space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">學生六年成長檔案與學年自動升班</h1>
            <p className="text-sm text-slate-500">
              跨學年永久保存每位學生由小一至小六的運動會成績與進步軌跡，支援一鍵學年結算與自動升班
            </p>
          </div>
          {tab === 'portfolio' && portfolio && (
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              <Printer className="h-4 w-4" /> 列印 A4 個人六年運動檔案
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          <button
            onClick={() => setTab('portfolio')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === 'portfolio'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <History className="h-4 w-4" /> 個人全小學運動成長檔案
          </button>
          <button
            onClick={() => setTab('promotion')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === 'promotion'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <GraduationCap className="h-4 w-4" /> 學年結算與自動升班系統
          </button>
        </div>
      </div>

      {/* 分頁一：個人六年運動檔案 */}
      {tab === 'portfolio' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* 左側學生搜尋與列表（列印時隱藏） */}
          <div className="no-print space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-4">
            <div className="flex gap-1.5">
              {(
                [
                  { id: 'ACTIVE', label: `在校生 (${db.students.filter((s) => (s.status || 'ACTIVE') === 'ACTIVE').length})` },
                  { id: 'GRADUATED', label: `畢業校友 (${db.students.filter((s) => s.status === 'GRADUATED').length})` },
                  { id: 'ALL', label: '全部' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  onClick={() => setStatusFilter(st.id)}
                  className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                    statusFilter === st.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                placeholder="搜尋姓名、班別或永久編號..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="max-h-[540px] space-y-1 overflow-auto">
              {filteredStudents.map((s) => {
                const isSel = selectedStudent?.id === s.id;
                const isGrad = s.status === 'GRADUATED';
                return (
                  <button
                    key={s.id}
                    onClick={() => setSelectedStudentId(s.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                      isSel ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div>
                      <div className="font-bold">
                        {s.cname}{' '}
                        <span className={`font-normal ${isSel ? 'text-blue-100' : 'text-slate-400'}`}>
                          {s.ename}
                        </span>
                      </div>
                      <div className={`text-[11px] ${isSel ? 'text-blue-100' : 'text-slate-500'}`}>
                        {isGrad ? `畢業校友 (${s.graduationYear})` : `${s.className} 班 (${s.classNo}號)`} ·{' '}
                        {getStudentPermanentId(s)}
                      </div>
                    </div>
                    {isGrad && (
                      <GraduationCap className={`h-4 w-4 ${isSel ? 'text-amber-300' : 'text-emerald-600'}`} />
                    )}
                  </button>
                );
              })}
              {filteredStudents.length === 0 && (
                <div className="py-10 text-center text-xs text-slate-400">未找到符合條件的學生</div>
              )}
            </div>
          </div>

          {/* 右側：個人小學六年運動檔案（支援直接列印 A4） */}
          <div className="lg:col-span-8">
            {portfolio ? (
              <div className="print-sheet space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                {/* 檔案表頭 */}
                <div className="border-b-2 border-slate-900 pb-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold tracking-wider text-blue-700">
                        {db.config.schoolName} · 小學體育科個人成長檔案
                      </div>
                      <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
                        {portfolio.student.cname}{' '}
                        <span className="text-base font-medium text-slate-500">
                          {portfolio.student.ename}
                        </span>
                      </h2>
                      <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-slate-600">
                        <span>
                          永久學籍編號：<strong className="font-mono">{portfolio.permanentId}</strong>
                        </span>
                        <span>
                          現況：
                          <strong>
                            {portfolio.student.status === 'GRADUATED'
                              ? `已畢業 (${portfolio.student.graduationYear} 屆)`
                              : `${portfolio.student.className} 班 (${portfolio.student.classNo} 號)`}
                          </strong>
                        </span>
                        <span>性別：{portfolio.student.sex === 'M' ? '男' : '女'}</span>
                        {portfolio.student.house && <span>社別：{portfolio.student.house}</span>}
                      </div>
                    </div>
                    <div className="rounded-xl bg-blue-50 px-3.5 py-2 text-right">
                      <div className="text-[11px] font-semibold text-blue-700">累積參賽學年</div>
                      <div className="text-2xl font-black text-blue-900">{portfolio.yearsCount} 屆</div>
                    </div>
                  </div>

                  {/* 升班履歷時間軸 */}
                  {portfolio.student.classHistory && portfolio.student.classHistory.length > 0 && (
                    <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-semibold text-slate-500">升班歷程：</span>
                      {portfolio.student.classHistory.map((h, i) => (
                        <React.Fragment key={h.schoolYear}>
                          <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                            {h.schoolYear} · <strong>{h.className}</strong>
                          </span>
                          {i < (portfolio.student.classHistory?.length || 0) - 1 && (
                            <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                          )}
                        </React.Fragment>
                      ))}
                      {portfolio.student.status === 'GRADUATED' && (
                        <>
                          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                          <span className="rounded-lg bg-emerald-100 px-2.5 py-1 font-bold text-emerald-800">
                            🎓 小學畢業
                          </span>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* 生涯榮譽總覽 */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <div className="text-xs text-slate-500">小學累積總分</div>
                    <div className="mt-1 text-2xl font-black text-blue-700">{portfolio.totalScore}</div>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                    <div className="text-xs text-amber-800">累積獎牌</div>
                    <div className="mt-1 text-lg font-extrabold text-slate-900">
                      🥇{portfolio.gold} 🥈{portfolio.silver} 🥉{portfolio.bronze}
                    </div>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                    <div className="text-xs text-emerald-800">總有效完賽項目</div>
                    <div className="mt-1 text-2xl font-black text-emerald-700">
                      {portfolio.records.length}
                    </div>
                  </div>
                  <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5">
                    <div className="text-xs text-rose-800">破大會紀錄次數</div>
                    <div className="mt-1 text-2xl font-black text-rose-600">
                      {portfolio.newRecords}
                    </div>
                  </div>
                </div>

                {/* 歷年進步軌跡卡片 */}
                {portfolio.progressions.length > 0 && (
                  <div>
                    <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-800">
                      <TrendingUp className="h-4 w-4 text-blue-600" />
                      各單項歷年成績進步軌跡（PB 個人最佳）
                    </h3>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {portfolio.progressions.map((prog) => {
                        const first = prog.entries[0];
                        const last = prog.entries[prog.entries.length - 1];
                        let deltaText = '';
                        if (
                          prog.entries.length >= 2 &&
                          first.numeric !== null &&
                          last.numeric !== null
                        ) {
                          const diff =
                            prog.type === 'T'
                              ? first.numeric - last.numeric
                              : last.numeric - first.numeric;
                          if (diff > 0.005) {
                            deltaText =
                              prog.type === 'T'
                                ? `累計進步快了 ${diff.toFixed(2)} 秒！`
                                : `累計進步遠了 ${diff.toFixed(2)} 米！`;
                          }
                        }
                        return (
                          <div
                            key={prog.category}
                            className="avoid-break rounded-xl border border-slate-200 p-3.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-900">{prog.category}</span>
                              {deltaText && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                                  <Sparkles className="h-3 w-3" /> {deltaText}
                                </span>
                              )}
                            </div>
                            <div className="mt-2.5 space-y-1.5">
                              {prog.entries.map((e) => (
                                <div
                                  key={e.schoolYear}
                                  className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs"
                                >
                                  <span className="text-slate-600">
                                    {e.schoolYear} ({e.className})
                                  </span>
                                  <span className="font-mono font-bold text-blue-700">
                                    {e.record}
                                    {e.finalPos ? ` · 第${e.finalPos}名` : ''}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 完整歷年參賽明細表 */}
                <div>
                  <h3 className="mb-2.5 flex items-center gap-1.5 text-sm font-bold text-slate-800">
                    <Award className="h-4 w-4 text-amber-600" />
                    小學歷屆陸運會完整成績明細
                  </h3>
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700">
                        <th className="border border-slate-300 px-2.5 py-2">學年</th>
                        <th className="border border-slate-300 px-2 py-2 text-center">當時班別</th>
                        <th className="border border-slate-300 px-2.5 py-2">比賽項目</th>
                        <th className="border border-slate-300 px-2 py-2 text-center">成績</th>
                        <th className="border border-slate-300 px-2 py-2 text-center">名次</th>
                        <th className="border border-slate-300 px-2 py-2 text-right">得分</th>
                        <th className="border border-slate-300 px-2.5 py-2">榮譽 / 備註</th>
                      </tr>
                    </thead>
                    <tbody>
                      {portfolio.records.map((r) => (
                        <tr key={r.id}>
                          <td className="border border-slate-200 px-2.5 py-2 font-mono">{r.schoolYear}</td>
                          <td className="border border-slate-200 px-2 py-2 text-center font-semibold">
                            {r.className}
                          </td>
                          <td className="border border-slate-200 px-2.5 py-2 font-medium">{r.eventName}</td>
                          <td className="border border-slate-200 px-2 py-2 text-center font-mono font-bold text-blue-700">
                            {r.record}
                          </td>
                          <td className="border border-slate-200 px-2 py-2 text-center font-bold">
                            {r.finalPos ? `第 ${r.finalPos} 名` : '—'}
                          </td>
                          <td className="border border-slate-200 px-2 py-2 text-right font-mono">
                            {r.totalScore}
                          </td>
                          <td className="border border-slate-200 px-2.5 py-2 text-amber-700">
                            {r.isNewRecord ? '🔥 破大會紀錄' : r.remarks || '—'}
                          </td>
                        </tr>
                      ))}
                      {portfolio.records.length === 0 && (
                        <tr>
                          <td
                            colSpan={7}
                            className="border border-slate-200 px-4 py-8 text-center text-slate-400"
                          >
                            此學生暫無已完賽的歷年成績紀錄。
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-slate-400">
                請從左側選擇一位學生以查看其全小學運動成長檔案。
              </div>
            )}
          </div>
        </div>
      )}

      {/* 分頁二：學年結算與自動升班 */}
      {tab === 'promotion' && (
        <div className="space-y-6">
          {/* 升班控制卡片 */}
          <section className="rounded-2xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-bold text-emerald-800">
                  目前學年：{db.config.schoolYear} · {db.config.meetTitle}
                </div>
                <h2 className="mt-2 text-xl font-extrabold text-slate-900">
                  學年結算與自動升班精靈
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  每年陸運會結束後按一下，系統自動封存本年度所有學生成績、將 P1–P5 學生自動升一級、小六學生歸檔為畢業校友，並自動建立備份。
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleArchiveOnly}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Archive className="h-4 w-4" /> 僅封存本學年成績（暫不升班）
                </button>
                <button
                  type="button"
                  onClick={handleRunPromotion}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
                >
                  <GraduationCap className="h-4 w-4" /> 封存並執行自動升班
                </button>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">新學年名稱</label>
                <input
                  value={nextYear}
                  onChange={(e) => setNextYear(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">新一屆運動會名稱</label>
                <input
                  value={nextTitle}
                  onChange={(e) => setNextTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={keepProgramme}
                    onChange={(e) => setKeepProgramme(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                  />
                  保留原有賽程時間表架構（方便下年微調）
                </label>
              </div>
            </div>

            {/* 各年級升班預覽 */}
            <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5">
              {promotionSummary.levels.map((lv) => (
                <div
                  key={lv.from}
                  className={`rounded-xl border p-3 ${
                    lv.isGrad ? 'border-amber-200 bg-amber-50' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                    <span>{lv.from}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                    <span className={lv.isGrad ? 'text-amber-700' : 'text-emerald-700'}>{lv.to}</span>
                  </div>
                  <div className="mt-1 text-xl font-black text-slate-900">{lv.count} 人</div>
                </div>
              ))}
              {(promotionSummary.retainCount > 0 || promotionSummary.leftCount > 0) && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                  <div>留級：{promotionSummary.retainCount} 人</div>
                  <div className="mt-1">離校：{promotionSummary.leftCount} 人</div>
                </div>
              )}
            </div>
          </section>

          {/* 個別學生升班例外設定（留級 / 離校 / 改班別） */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-800">
                  個別學生例外設定（選填：留級、轉校離校或升班改班別）
                </h3>
                <p className="text-xs text-slate-500">
                  如貴校升班後會重新分班，也可先執行自動升班，再到「學生資料」匯入新學年 WebSAMS CSV 並勾選「智慧配對延續舊生檔案」。
                </p>
              </div>
              <input
                placeholder="搜尋學生姓名或班別..."
                value={promoSearch}
                onChange={(e) => setPromoSearch(e.target.value)}
                className="w-56 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>

            <div className="max-h-72 overflow-auto rounded-xl border border-slate-100">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-100 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">現有班別</th>
                    <th className="px-3 py-2">姓名</th>
                    <th className="px-3 py-2">預設升班去向</th>
                    <th className="px-3 py-2">升班處理方式</th>
                    <th className="px-3 py-2">自訂新班別（選填）</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {promoFilteredStudents.slice(0, 80).map((s) => {
                    const next = computeNextClassForStudent(s);
                    const ov = overrides[s.id] || { action: 'PROMOTE' as const };
                    return (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-semibold">{s.className}</td>
                        <td className="px-3 py-2 font-medium text-slate-900">{s.cname}</td>
                        <td className="px-3 py-2 text-slate-600">
                          {next.isGraduating ? '🎓 小六畢業存檔' : `${next.nextClsLvl} (${next.nextClassName})`}
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={ov.action}
                            onChange={(e) =>
                              setOverrides((prev) => ({
                                ...prev,
                                [s.id]: {
                                  ...ov,
                                  action: e.target.value as PromotionOverride['action'],
                                },
                              }))
                            }
                            className="rounded border border-slate-300 px-2 py-1 text-xs"
                          >
                            <option value="PROMOTE">
                              {next.isGraduating ? '正常畢業存檔' : '正常自動升班'}
                            </option>
                            <option value="RETAIN">留級（保留原年級）</option>
                            <option value="LEFT">轉校／離校（封存檔案）</option>
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            disabled={ov.action === 'LEFT' || (ov.action === 'PROMOTE' && next.isGraduating)}
                            placeholder={ov.action === 'RETAIN' ? s.className : next.nextClassName}
                            value={ov.customClassName || ''}
                            onChange={(e) =>
                              setOverrides((prev) => ({
                                ...prev,
                                [s.id]: { ...ov, customClassName: e.target.value.toUpperCase() },
                              }))
                            }
                            className="w-24 rounded border border-slate-300 px-2 py-1 text-xs disabled:bg-slate-100"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* 歷屆運動會封存清單 */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              歷屆運動會永久封存庫 ({(db.archives || []).length} 屆)
            </h3>
            {(db.archives || []).length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">尚未有已封存的歷屆運動會紀錄。</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {(db.archives || [])
                  .slice()
                  .reverse()
                  .map((a) => (
                    <div
                      key={a.schoolYear}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs"
                    >
                      <div className="font-mono text-xs font-bold text-blue-700">{a.schoolYear}</div>
                      <div className="mt-0.5 text-sm font-bold text-slate-900">{a.meetTitle}</div>
                      <div className="mt-2 space-y-1 text-slate-600">
                        <div>封存個人成績：{a.studentRecords.length} 筆</div>
                        <div>參賽學生人數：{a.totalParticipants} 人</div>
                        {a.championClass && (
                          <div className="font-semibold text-amber-700">
                            🏆 班際總冠軍：{a.championClass} 班 ({a.championScore} 分)
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
