import React, { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import type { SportsDatabase } from '../types.ts';
import { computeStandings } from '../engine/sportsEngine.ts';

interface PrintCenterPageProps {
  db: SportsDatabase;
}

type ReportKind =
  | 'programme'
  | 'track_sheet'
  | 'field_sheet'
  | 'id_tags'
  | 'class_entries'
  | 'absentees'
  | 'winners'
  | 'overall';

export const PrintCenterPage: React.FC<PrintCenterPageProps> = ({ db }) => {
  const [report, setReport] = useState<ReportKind>('programme');
  const [filterCode, setFilterCode] = useState('ALL');
  const [filterClass, setFilterClass] = useState('ALL');

  const eventMap = useMemo(() => new Map(db.events.map((e) => [e.code, e])), [db.events]);
  const sortedProgramme = useMemo(
    () => [...db.programme].sort((a, b) => a.eventNum - b.eventNum),
    [db.programme]
  );
  const allClasses = useMemo(
    () => [...new Set(db.students.map((s) => s.className))].sort(),
    [db.students]
  );
  const standings = useMemo(() => computeStandings(db), [db]);

  const trackEvents = useMemo(
    () => db.events.filter((e) => e.type === 'T'),
    [db.events]
  );
  const fieldEvents = useMemo(
    () => db.events.filter((e) => e.type === 'F'),
    [db.events]
  );

  const absentees = useMemo(
    () =>
      db.laneResults
        .filter((r) => r.status === 'ABS' || r.status === 'DNS')
        .sort((a, b) => a.className.localeCompare(b.className) || a.eventCode.localeCompare(b.eventCode)),
    [db.laneResults]
  );

  const printHeader = (subtitle: string) => (
    <div className="mb-4 border-b-2 border-slate-900 pb-2 text-center">
      <div className="text-lg font-extrabold tracking-wide">{db.config.schoolName}</div>
      <div className="text-base font-bold">
        {db.config.schoolYear} {db.config.meetTitle} — {subtitle}
      </div>
      <div className="mt-1 text-xs text-slate-600">
        日期：{db.config.heatsDate}　｜　地點：{db.config.venue}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* 控制列（列印時隱藏） */}
      <div className="no-print space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">A4 報表列印中心 (REPORTS)</h1>
            <p className="text-sm text-slate-500">
              對標原 CAPS 全部常用場地表格與報表，已優化 A4 排版，可直接列印或另存 PDF
            </p>
          </div>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <Printer className="h-4 w-4" /> 列印 / 另存 PDF
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'programme', label: '1. 秩序冊 / 賽程總表' },
            { id: 'track_sheet', label: '2. 徑賽裁判記錄紙' },
            { id: 'field_sheet', label: '3. 田賽裁判記錄紙' },
            { id: 'id_tags', label: '4. 運動員號碼布 / 參賽證' },
            { id: 'class_entries', label: '5. 各班報名核對表' },
            { id: 'absentees', label: '6. 缺席名單' },
            { id: 'winners', label: '7. 獲獎名單' },
            { id: 'overall', label: '8. 班際及個人總成績' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setReport(item.id as ReportKind);
                setFilterCode('ALL');
              }}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                report === item.id
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* 依報表類型提供篩選 */}
        {(report === 'track_sheet' || report === 'field_sheet') && (
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
            <span className="text-xs font-semibold text-slate-600">選擇列印項目：</span>
            <select
              value={filterCode}
              onChange={(e) => setFilterCode(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            >
              <option value="ALL">全部項目（每組獨立分頁）</option>
              {(report === 'track_sheet' ? trackEvents : fieldEvents).map((ev) => (
                <option key={ev.code} value={ev.code}>
                  {ev.code} - {ev.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {(report === 'id_tags' || report === 'class_entries') && (
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
            <span className="text-xs font-semibold text-slate-600">選擇列印班別：</span>
            <select
              value={filterClass}
              onChange={(e) => setFilterClass(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            >
              <option value="ALL">全部班別 ({allClasses.length})</option>
              {allClasses.map((c) => (
                <option key={c} value={c}>
                  {c} 班
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* 可列印 A4 預覽區 */}
      <div className="print-sheet mx-auto max-w-[210mm] rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        {/* 1. 秩序冊 */}
        {report === 'programme' && (
          <div>
            {printHeader('賽程秩序總表')}
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 px-2 py-1.5 text-center">項次</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-center">時間</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-left">項目編號</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-left">比賽項目名稱</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-center">賽制</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-center">組數</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-center">大會紀錄</th>
                </tr>
              </thead>
              <tbody>
                {sortedProgramme.map((p) => {
                  const ev = eventMap.get(p.eventCode);
                  return (
                    <tr key={p.id}>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-bold">{p.eventNum}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">{p.time}</td>
                      <td className="border border-slate-300 px-2 py-1.5 font-mono">{p.eventCode}</td>
                      <td className="border border-slate-300 px-2 py-1.5 font-semibold">{ev?.name || p.eventCode}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">
                        {ev?.round === 'HEAT' ? '初賽' : '決賽'}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">{p.totalHeats}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">
                        {ev?.record || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* 2. 徑賽裁判記錄紙 (RECSHEET_TRACK) */}
        {report === 'track_sheet' && (
          <div className="space-y-8">
            {trackEvents
              .filter((ev) => filterCode === 'ALL' || ev.code === filterCode)
              .map((ev) => {
                const rows = db.laneResults
                  .filter((r) => r.eventCode === ev.code)
                  .sort((a, b) => a.heatNum - b.heatNum || a.laneNo - b.laneNo);
                if (rows.length === 0) return null;
                const heats = new Map<number, typeof rows>();
                rows.forEach((r) => {
                  if (!heats.has(r.heatNum)) heats.set(r.heatNum, []);
                  heats.get(r.heatNum)!.push(r);
                });
                return [...heats.entries()].map(([hNum, hRows]) => (
                  <div key={`${ev.code}_${hNum}`} className="print-page-break">
                    {printHeader('徑賽成績記錄表')}
                    <div className="mb-3 flex flex-wrap justify-between rounded border border-slate-400 bg-slate-50 px-3 py-2 text-xs">
                      <span>
                        <strong>項目：</strong>
                        {ev.name} ({ev.code})
                      </span>
                      <span>
                        <strong>組別：</strong>第 {hNum} 組 / 共 {heats.size} 組
                      </span>
                      <span>
                        <strong>大會紀錄：</strong>
                        {ev.record || '無'} {ev.recordHolder && `(${ev.recordHolder})`}
                      </span>
                    </div>
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-100">
                          <th className="w-14 border border-slate-400 px-2 py-2 text-center">線道</th>
                          <th className="w-20 border border-slate-400 px-2 py-2 text-center">編號</th>
                          <th className="w-16 border border-slate-400 px-2 py-2 text-center">班別</th>
                          <th className="border border-slate-400 px-2 py-2 text-left">運動員姓名 / 隊伍</th>
                          <th className="w-28 border border-slate-400 px-2 py-2 text-center">計時成績</th>
                          <th className="w-16 border border-slate-400 px-2 py-2 text-center">名次</th>
                          <th className="w-24 border border-slate-400 px-2 py-2 text-center">備註 (ABS/DQ)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {hRows.map((r) => (
                          <tr key={r.id}>
                            <td className="border border-slate-400 px-2 py-3 text-center text-sm font-bold">
                              {r.laneNo}
                            </td>
                            <td className="border border-slate-400 px-2 py-3 text-center font-mono">
                              {r.athleteNo}
                            </td>
                            <td className="border border-slate-400 px-2 py-3 text-center font-semibold">
                              {r.className}
                            </td>
                            <td className="border border-slate-400 px-2 py-3 font-medium">
                              {r.cname} {r.ename && <span className="text-slate-500">({r.ename})</span>}
                            </td>
                            <td className="border border-slate-400 px-2 py-3 text-center font-mono">
                              {r.record}
                            </td>
                            <td className="border border-slate-400 px-2 py-3 text-center font-bold">
                              {r.heatPos || ''}
                            </td>
                            <td className="border border-slate-400 px-2 py-3 text-center">{r.remarks}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="mt-8 flex justify-between text-xs text-slate-700">
                      <span>終點裁判簽署：______________________</span>
                      <span>主計時員簽署：______________________</span>
                      <span>輸入員核對：______________________</span>
                    </div>
                  </div>
                ));
              })}
          </div>
        )}

        {/* 3. 田賽裁判記錄紙 (RECSHEET_FIELD) */}
        {report === 'field_sheet' && (
          <div className="space-y-8">
            {fieldEvents
              .filter((ev) => filterCode === 'ALL' || ev.code === filterCode)
              .map((ev) => {
                const rows = db.laneResults
                  .filter((r) => r.eventCode === ev.code)
                  .sort((a, b) => a.laneNo - b.laneNo);
                if (rows.length === 0) return null;
                return (
                  <div key={ev.code} className="print-page-break">
                    {printHeader('田賽成績記錄表')}
                    <div className="mb-3 flex flex-wrap justify-between rounded border border-slate-400 bg-slate-50 px-3 py-2 text-xs">
                      <span>
                        <strong>項目：</strong>
                        {ev.name} ({ev.code})
                      </span>
                      <span>
                        <strong>參賽人數：</strong>
                        {rows.length} 人
                      </span>
                      <span>
                        <strong>大會紀錄：</strong>
                        {ev.record || '無'} {ev.recordHolder && `(${ev.recordHolder})`}
                      </span>
                    </div>
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-100">
                          <th className="w-10 border border-slate-400 px-1.5 py-2 text-center">序</th>
                          <th className="w-16 border border-slate-400 px-1.5 py-2 text-center">班別</th>
                          <th className="border border-slate-400 px-2 py-2 text-left">姓名 (編號)</th>
                          <th className="w-20 border border-slate-400 px-1.5 py-2 text-center">第一次</th>
                          <th className="w-20 border border-slate-400 px-1.5 py-2 text-center">第二次</th>
                          <th className="w-20 border border-slate-400 px-1.5 py-2 text-center">第三次</th>
                          <th className="w-20 border border-slate-400 px-1.5 py-2 text-center">最佳成績</th>
                          <th className="w-12 border border-slate-400 px-1.5 py-2 text-center">名次</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.id}>
                            <td className="border border-slate-400 px-1.5 py-2.5 text-center font-bold">
                              {r.laneNo}
                            </td>
                            <td className="border border-slate-400 px-1.5 py-2.5 text-center font-semibold">
                              {r.className}
                            </td>
                            <td className="border border-slate-400 px-2 py-2.5 font-medium">
                              {r.cname} <span className="font-mono text-[10px] text-slate-500">{r.athleteNo}</span>
                            </td>
                            <td className="border border-slate-400 px-1.5 py-2.5 text-center font-mono">
                              {r.attempts?.[0] || ''}
                            </td>
                            <td className="border border-slate-400 px-1.5 py-2.5 text-center font-mono">
                              {r.attempts?.[1] || ''}
                            </td>
                            <td className="border border-slate-400 px-1.5 py-2.5 text-center font-mono">
                              {r.attempts?.[2] || ''}
                            </td>
                            <td className="border border-slate-400 px-1.5 py-2.5 text-center font-mono font-bold">
                              {r.record}
                            </td>
                            <td className="border border-slate-400 px-1.5 py-2.5 text-center font-bold">
                              {r.finalPos || ''}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="mt-8 flex justify-between text-xs text-slate-700">
                      <span>田賽主裁判簽署：______________________</span>
                      <span>記錄員簽署：______________________</span>
                    </div>
                  </div>
                );
              })}
          </div>
        )}

        {/* 4. 運動員號碼布 / 參賽證 (IDTAG) */}
        {report === 'id_tags' && (
          <div>
            <div className="grid grid-cols-2 gap-4">
              {db.students
                .filter((s) => filterClass === 'ALL' || s.className === filterClass)
                .sort((a, b) => a.className.localeCompare(b.className) || a.classNo - b.classNo)
                .map((s) => {
                  const stuEntries = db.entries.filter((e) => e.studentId === s.id);
                  return (
                    <div
                      key={s.id}
                      className="avoid-break rounded-xl border-2 border-slate-900 p-4 text-center"
                    >
                      <div className="text-[11px] font-bold text-slate-600">
                        {db.config.schoolName} · {db.config.meetTitle}
                      </div>
                      <div className="my-2 font-mono text-4xl font-black tracking-widest text-slate-950">
                        {s.athleteNo}
                      </div>
                      <div className="text-lg font-extrabold text-slate-900">
                        {s.className} ({s.classNo}號) {s.cname}
                      </div>
                      <div className="mt-1 text-xs text-slate-600">
                        組別：{s.grade}組 · {s.sex === 'M' ? '男子' : '女子'}
                        {s.house && ` · 社別：${s.house}`}
                      </div>
                      <div className="mt-2 border-t border-dashed border-slate-300 pt-1.5 text-[11px] text-slate-700">
                        參賽項目：{stuEntries.map((e) => e.eventCode).join('、') || '（暫未報名）'}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {/* 5. 各班報名核對表 */}
        {report === 'class_entries' && (
          <div className="space-y-8">
            {allClasses
              .filter((c) => filterClass === 'ALL' || c === filterClass)
              .map((cls) => {
                const stus = db.students
                  .filter((s) => s.className === cls)
                  .sort((a, b) => a.classNo - b.classNo);
                return (
                  <div key={cls} className="print-page-break">
                    {printHeader(`${cls} 班學生報名核對表`)}
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-100">
                          <th className="w-12 border border-slate-400 px-2 py-1.5 text-center">號數</th>
                          <th className="w-20 border border-slate-400 px-2 py-1.5 text-center">編號</th>
                          <th className="w-24 border border-slate-400 px-2 py-1.5 text-left">姓名</th>
                          <th className="w-12 border border-slate-400 px-2 py-1.5 text-center">性別</th>
                          <th className="border border-slate-400 px-2 py-1.5 text-left">已報項目</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stus.map((s) => {
                          const ents = db.entries.filter((e) => e.studentId === s.id);
                          return (
                            <tr key={s.id}>
                              <td className="border border-slate-300 px-2 py-1.5 text-center">{s.classNo}</td>
                              <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">
                                {s.athleteNo}
                              </td>
                              <td className="border border-slate-300 px-2 py-1.5 font-semibold">{s.cname}</td>
                              <td className="border border-slate-300 px-2 py-1.5 text-center">
                                {s.sex === 'M' ? '男' : '女'}
                              </td>
                              <td className="border border-slate-300 px-2 py-1.5">
                                {ents.map((e) => e.eventCode).join('、') || '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              })}
          </div>
        )}

        {/* 6. 缺席名單 */}
        {report === 'absentees' && (
          <div>
            {printHeader('運動員缺席名單 (ABSENTEELIST)')}
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 px-2 py-1.5">班別</th>
                  <th className="border border-slate-400 px-2 py-1.5">編號</th>
                  <th className="border border-slate-400 px-2 py-1.5">姓名</th>
                  <th className="border border-slate-400 px-2 py-1.5">缺席項目</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-right">扣分</th>
                </tr>
              </thead>
              <tbody>
                {absentees.map((a) => (
                  <tr key={a.id}>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold">{a.className}</td>
                    <td className="border border-slate-300 px-2 py-1.5 font-mono">{a.athleteNo}</td>
                    <td className="border border-slate-300 px-2 py-1.5">{a.cname}</td>
                    <td className="border border-slate-300 px-2 py-1.5">{a.eventCode}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">{a.absScore}</td>
                  </tr>
                ))}
                {absentees.length === 0 && (
                  <tr>
                    <td colSpan={5} className="border border-slate-300 px-4 py-8 text-center text-slate-500">
                      目前沒有任何缺席記錄。
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 7. 獲獎名單 */}
        {report === 'winners' && (
          <div>
            {printHeader('各項決賽前三名獲獎名單')}
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 px-2 py-1.5 text-left">比賽項目</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-center">名次</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-center">班別</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-left">得獎學生 / 隊伍</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-center">成績</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-left">備註</th>
                </tr>
              </thead>
              <tbody>
                {standings.winnersList.map((w) => (
                  <tr key={w.id}>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold">{w.eventName}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-bold">
                      第 {w.finalPos} 名
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">{w.className}</td>
                    <td className="border border-slate-300 px-2 py-1.5 font-medium">{w.cname}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">{w.record}</td>
                    <td className="border border-slate-300 px-2 py-1.5">{w.remarks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 8. 總成績報告 */}
        {report === 'overall' && (
          <div className="space-y-6">
            {printHeader('班際與個人全場總成績報告')}
            <div>
              <h3 className="mb-2 text-sm font-bold">一、全校班際總成績排名</h3>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-400 px-2 py-1.5 text-center">排名</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-center">班別</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-center">冠軍數</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-center">亞軍數</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-center">季軍數</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-right">總分</th>
                  </tr>
                </thead>
                <tbody>
                  {standings.classStandings.map((c, idx) => (
                    <tr key={c.className}>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-bold">{idx + 1}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-semibold">
                        {c.className} 班
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">{c.gold}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">{c.silver}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">{c.bronze}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right font-mono font-bold">
                        {c.totalScore}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-bold">二、個人積分前 15 名</h3>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-400 px-2 py-1.5 text-center">排名</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-center">班別</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">姓名</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-center">組別/性別</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-right">個人總分</th>
                  </tr>
                </thead>
                <tbody>
                  {standings.individualStandings.slice(0, 15).map((ind, idx) => (
                    <tr key={ind.studentId}>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-bold">{idx + 1}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">{ind.className}</td>
                      <td className="border border-slate-300 px-2 py-1.5 font-semibold">{ind.cname}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">
                        {ind.grade}組 / {ind.sex === 'M' ? '男' : '女'}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right font-mono font-bold">
                        {ind.totalScore}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
