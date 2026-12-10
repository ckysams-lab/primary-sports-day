import React, { useMemo, useState } from 'react';
import { Award, Edit3, Plus, Trash2, Upload, X } from 'lucide-react';
import type { EventRound, EventType, Sex, SportEvent, SportsDatabase } from '../types.ts';
import { importEventsFile } from '../api.ts';

interface EventsPageProps {
  db: SportsDatabase;
  onUpdateDb: (updater: (prev: SportsDatabase) => SportsDatabase) => void;
  onNotify: (msg: string) => void;
}

const EMPTY_EVENT: SportEvent = {
  code: '',
  name: '',
  grade: 'A',
  type: 'T',
  sex: 'M',
  round: 'DIRECT_FINAL',
  isRelay: false,
  isInvitation: false,
  setLane: true,
  classScore: true,
  houseScore: true,
  selfScore: true,
  doublePoints: false,
  record: '',
  recordHolder: '',
  recordHouseOrClass: '',
  recordYear: '',
  standard: '',
  webAllow: true,
};

export const EventsPage: React.FC<EventsPageProps> = ({ db, onUpdateDb, onNotify }) => {
  const [gradeFilter, setGradeFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [editing, setEditing] = useState<SportEvent | null>(null);
  const [isNew, setIsNew] = useState(false);

  const filtered = useMemo(
    () =>
      db.events.filter((e) => {
        if (gradeFilter !== 'ALL' && e.grade !== gradeFilter) return false;
        if (typeFilter !== 'ALL' && e.type !== typeFilter) return false;
        return true;
      }),
    [db.events, gradeFilter, typeFilter]
  );

  const handleImportDbf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await importEventsFile(file);
    e.target.value = '';
    if (!res.ok || !res.events) {
      onNotify(res.error || '匯入失敗');
      return;
    }
    const replace = window.confirm(
      `成功讀取 ${res.count} 個比賽項目及大會紀錄！\n按「確定」取代現有項目表；按「取消」則合併新增。`
    );
    onUpdateDb((prev) => {
      if (replace) return { ...prev, events: res.events! };
      const existing = new Set(prev.events.map((x) => x.code));
      const added = res.events!.filter((x) => !existing.has(x.code));
      return { ...prev, events: [...prev.events, ...added] };
    });
    onNotify(`已匯入 ${res.count} 個 CAPS 比賽項目`);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.code.trim() || !editing.name.trim()) return;
    const cleaned = { ...editing, code: editing.code.trim(), name: editing.name.trim() };
    onUpdateDb((prev) => {
      if (isNew) {
        if (prev.events.some((x) => x.code === cleaned.code)) {
          onNotify('項目編號已存在！');
          return prev;
        }
        return { ...prev, events: [...prev.events, cleaned] };
      }
      return {
        ...prev,
        events: prev.events.map((x) => (x.code === cleaned.code ? cleaned : x)),
      };
    });
    setEditing(null);
    onNotify(`已儲存項目「${cleaned.name}」`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">比賽項目與大會紀錄 (SYSCODES)</h1>
          <p className="text-sm text-slate-500">管理田賽、徑賽、接力賽規則、雙倍分、初決賽聯動及歷屆大會紀錄</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            <Upload className="h-4 w-4" /> 匯入 SYSCODES.DBF
            <input type="file" accept=".dbf,.DBF" onChange={handleImportDbf} className="hidden" />
          </label>
          <button
            onClick={() => {
              setEditing({ ...EMPTY_EVENT });
              setIsNew(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> 新增比賽項目
          </button>
        </div>
      </div>

      {/* 篩選 */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <select
          value={gradeFilter}
          onChange={(e) => setGradeFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
        >
          <option value="ALL">全部組別 ({db.events.length})</option>
          <option value="A">甲組 / A組 (小六)</option>
          <option value="B">乙組 / B組 (小五)</option>
          <option value="C">丙組 / C組 (小四)</option>
          <option value="D">丁組 / D組 (小三)</option>
          <option value="O">公開組 (O)</option>
          <option value="X">特別組 (X)</option>
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
        >
          <option value="ALL">全部田/徑賽</option>
          <option value="T">徑賽 (Track)</option>
          <option value="F">田賽 (Field)</option>
        </select>
        <span className="ml-auto text-xs text-slate-500">共顯示 {filtered.length} 個項目</span>
      </div>

      {/* 項目表 */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="max-h-[580px] overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-slate-100 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">項目編號</th>
                <th className="px-4 py-3">項目名稱</th>
                <th className="px-2 py-3">組別</th>
                <th className="px-2 py-3">性別</th>
                <th className="px-2 py-3">類型</th>
                <th className="px-2 py-3">賽制</th>
                <th className="px-3 py-3">計分設定</th>
                <th className="px-3 py-3">大會紀錄</th>
                <th className="px-3 py-3">紀錄保持者</th>
                <th className="px-3 py-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((ev) => (
                <tr key={ev.code} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono text-xs font-bold text-blue-700">{ev.code}</td>
                  <td className="px-4 py-2.5 font-medium text-slate-900">
                    {ev.name}
                    {ev.doublePoints && (
                      <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-800">
                        2x分
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-2.5 font-semibold">{ev.grade}</td>
                  <td className="px-2 py-2.5">
                    {ev.sex === 'M' ? '男' : ev.sex === 'F' ? '女' : '混合'}
                  </td>
                  <td className="px-2 py-2.5">
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-medium ${
                        ev.type === 'T' ? 'bg-indigo-50 text-indigo-700' : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {ev.type === 'T' ? '徑賽' : '田賽'}
                    </span>
                  </td>
                  <td className="px-2 py-2.5 text-xs text-slate-600">
                    {ev.round === 'HEAT' ? '初賽' : ev.round === 'FINAL' ? '決賽' : '直接決賽'}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-600">
                    {[
                      ev.classScore && '班',
                      ev.houseScore && '社',
                      ev.selfScore && '個',
                    ]
                      .filter(Boolean)
                      .join(' / ') || '不計分'}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs font-semibold text-amber-700">
                    {ev.record ? (
                      <span className="inline-flex items-center gap-1">
                        <Award className="h-3.5 w-3.5" />
                        {ev.record}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-500">
                    {ev.recordHolder} {ev.recordHouseOrClass && `(${ev.recordHouseOrClass})`}{' '}
                    {ev.recordYear && `[${ev.recordYear}]`}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        onClick={() => {
                          setEditing({ ...ev });
                          setIsNew(false);
                        }}
                        className="text-slate-500 hover:text-blue-600"
                        title="編輯"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (!window.confirm(`確定刪除項目「${ev.name}」？`)) return;
                          onUpdateDb((prev) => ({
                            ...prev,
                            events: prev.events.filter((x) => x.code !== ev.code),
                          }));
                        }}
                        className="text-slate-400 hover:text-red-600"
                        title="刪除"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 編輯彈窗 */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {isNew ? '新增比賽項目' : `編輯項目：${editing.code}`}
              </h3>
              <button type="button" onClick={() => setEditing(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">項目編號 *</label>
                <input
                  required
                  disabled={!isNew}
                  value={editing.code}
                  onChange={(e) => setEditing({ ...editing, code: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:bg-slate-100"
                />
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-600">項目名稱 *</label>
                <input
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">組別</label>
                <select
                  value={editing.grade}
                  onChange={(e) => setEditing({ ...editing, grade: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                >
                  <option value="A">A (甲組/小六)</option>
                  <option value="B">B (乙組/小五)</option>
                  <option value="C">C (丙組/小四)</option>
                  <option value="D">D (丁組/小三)</option>
                  <option value="O">O (公開組)</option>
                  <option value="X">X (特別組)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">性別</label>
                <select
                  value={editing.sex}
                  onChange={(e) => setEditing({ ...editing, sex: e.target.value as Sex })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                >
                  <option value="M">男子 (M)</option>
                  <option value="F">女子 (F)</option>
                  <option value="X">混合 (X)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">項目類別</label>
                <select
                  value={editing.type}
                  onChange={(e) => setEditing({ ...editing, type: e.target.value as EventType })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                >
                  <option value="T">徑賽 (Track - 時間越短越佳)</option>
                  <option value="F">田賽 (Field - 距離越長越佳)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">賽制</label>
                <select
                  value={editing.round}
                  onChange={(e) => setEditing({ ...editing, round: e.target.value as EventRound })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                >
                  <option value="HEAT">初賽 (HEAT)</option>
                  <option value="FINAL">決賽 (FINAL)</option>
                  <option value="DIRECT_FINAL">直接決賽</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  對應決賽項目編號（僅初賽需要，用於一鍵晉級）
                </label>
                <input
                  placeholder="例：男六100(決)"
                  value={editing.linkedFinalCode || ''}
                  onChange={(e) => setEditing({ ...editing, linkedFinalCode: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">大會紀錄</label>
                <input
                  placeholder="例: 13.23 或 3.90m"
                  value={editing.record}
                  onChange={(e) => setEditing({ ...editing, record: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">紀錄保持者</label>
                <input
                  value={editing.recordHolder}
                  onChange={(e) => setEditing({ ...editing, recordHolder: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">紀錄年份 / 班社</label>
                <div className="flex gap-1.5">
                  <input
                    placeholder="班/社"
                    value={editing.recordHouseOrClass}
                    onChange={(e) => setEditing({ ...editing, recordHouseOrClass: e.target.value })}
                    className="w-1/2 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                  />
                  <input
                    placeholder="年份"
                    value={editing.recordYear}
                    onChange={(e) => setEditing({ ...editing, recordYear: e.target.value })}
                    className="w-1/2 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-4 text-sm text-slate-700">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={editing.setLane}
                  onChange={(e) => setEditing({ ...editing, setLane: e.target.checked })}
                />
                編排線道
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={editing.isRelay}
                  onChange={(e) => setEditing({ ...editing, isRelay: e.target.checked })}
                />
                接力賽
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={editing.classScore}
                  onChange={(e) => setEditing({ ...editing, classScore: e.target.checked })}
                />
                計班際分
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={editing.houseScore}
                  onChange={(e) => setEditing({ ...editing, houseScore: e.target.checked })}
                />
                計社際分
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={editing.selfScore}
                  onChange={(e) => setEditing({ ...editing, selfScore: e.target.checked })}
                />
                計個人分
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={editing.doublePoints}
                  onChange={(e) => setEditing({ ...editing, doublePoints: e.target.checked })}
                />
                雙倍積分
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={editing.webAllow}
                  onChange={(e) => setEditing({ ...editing, webAllow: e.target.checked })}
                />
                開放網上報名
              </label>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                取消
              </button>
              <button
                type="submit"
                className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                儲存項目
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
