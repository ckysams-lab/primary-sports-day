import React, { useMemo } from 'react';
import {
  ArrowRight,
  Award,
  Calendar,
  ClipboardCheck,
  Flame,
  Flag,
  Printer,
  Settings,
  Trophy,
  Users,
  Wifi,
} from 'lucide-react';
import type { SportsDatabase } from '../types.ts';
import type { ServerInfo } from '../api.ts';
import { computeStandings } from '../engine/sportsEngine.ts';

export type PageKey =
  | 'dashboard'
  | 'setup'
  | 'students'
  | 'events'
  | 'entries'
  | 'programme'
  | 'results'
  | 'championships'
  | 'portfolio'
  | 'print';

interface DashboardPageProps {
  db: SportsDatabase;
  serverInfo: ServerInfo | null;
  onNavigate: (page: PageKey) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ db, serverInfo, onNavigate }) => {
  const standings = useMemo(() => computeStandings(db), [db]);

  const completedLanes = db.laneResults.filter((r) => r.status !== '').length;
  const totalLanes = db.laneResults.length;
  const progressPct = totalLanes > 0 ? Math.round((completedLanes / totalLanes) * 100) : 0;

  const workflowSteps: Array<{
    step: number;
    title: string;
    desc: string;
    page: PageKey;
    icon: React.ElementType;
    stat: string;
  }> = [
    {
      step: 1,
      title: '系統與計分設定',
      desc: '設定學校名稱、屆數、跑道數及計分規則',
      page: 'setup',
      icon: Settings,
      stat: `${db.config.numLanes} 線道`,
    },
    {
      step: 2,
      title: '匯入學生名單',
      desc: '支援 WebSAMS CSV 或舊 CAPS STUDENT.DBF',
      page: 'students',
      icon: Users,
      stat: `${db.students.length} 名學生`,
    },
    {
      step: 3,
      title: '項目與大會紀錄',
      desc: '管理 60m/100m、跳遠、擲球、班際接力與紀錄',
      page: 'events',
      icon: Flag,
      stat: `${db.events.length} 個項目`,
    },
    {
      step: 4,
      title: '學生報名管理',
      desc: '班級矩陣勾選、自動檢查限項或開啟網上報名',
      page: 'entries',
      icon: ClipboardCheck,
      stat: `${db.entries.length} 人次報名`,
    },
    {
      step: 5,
      title: '賽程與自動分組',
      desc: '一鍵均勻分組分散同班、初賽一鍵晉級決賽',
      page: 'programme',
      icon: Calendar,
      stat: `${db.programme.length} 個賽程`,
    },
    {
      step: 6,
      title: '錄入成績與即時計分',
      desc: '支援徑賽時間、田賽三次試跳、自動破紀錄提示',
      page: 'results',
      icon: Award,
      stat: `進度 ${progressPct}%`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* 歡迎橫幅 */}
      <div className="rounded-3xl bg-gradient-to-br from-blue-700 via-blue-800 to-slate-900 p-7 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-blue-100">
              香港小學陸運會綜合管理系統 · 現代版 CAPS
            </div>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight">
              {db.config.schoolName} — {db.config.meetTitle}
            </h1>
            <p className="mt-1.5 text-sm text-blue-100/90">
              學年：{db.config.schoolYear}　｜　日期：{db.config.heatsDate}　｜　場地：{db.config.venue}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => onNavigate('championships')}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-sm hover:bg-amber-300"
            >
              <Trophy className="h-4 w-4" /> 即時冠軍榜 / 大螢幕
            </button>
            <button
              onClick={() => onNavigate('print')}
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur hover:bg-white/25"
            >
              <Printer className="h-4 w-4" /> 製作場刊與列印裁判紙
            </button>
          </div>
        </div>

        {/* 關鍵指標 */}
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="rounded-2xl bg-white/10 p-4 backdrop-blur">
            <div className="text-xs text-blue-200">全校學生人數</div>
            <div className="mt-1 text-2xl font-black">{db.students.length}</div>
          </div>
          <div className="rounded-2xl bg-white/10 p-4 backdrop-blur">
            <div className="text-xs text-blue-200">已報名人次</div>
            <div className="mt-1 text-2xl font-black">{db.entries.length}</div>
          </div>
          <div className="rounded-2xl bg-white/10 p-4 backdrop-blur">
            <div className="text-xs text-blue-200">成績錄入進度</div>
            <div className="mt-1 text-2xl font-black">
              {progressPct}% <span className="text-xs font-normal text-blue-200">({completedLanes}/{totalLanes})</span>
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 p-4 backdrop-blur">
            <div className="text-xs text-blue-200">本屆破紀錄數</div>
            <div className="mt-1 flex items-center gap-1.5 text-2xl font-black text-amber-300">
              <Flame className="h-5 w-5" /> {standings.newRecordResults.length}
            </div>
          </div>
        </div>
      </div>

      {/* 運動會 6 步工作流程 */}
      <div>
        <h2 className="mb-3 text-base font-bold text-slate-800">陸運會籌備與現場操作流程</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {workflowSteps.map((s) => {
            const Icon = s.icon;
            return (
              <button
                key={s.step}
                onClick={() => onNavigate(s.page)}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-blue-400 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700 group-hover:bg-blue-600 group-hover:text-white transition">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
                      {s.stat}
                    </span>
                  </div>
                  <h3 className="mt-3 text-base font-bold text-slate-900">
                    {s.step}. {s.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">{s.desc}</p>
                </div>
                <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-600">
                  前往操作 <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 即時班際領先 + 多機連線提示 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-800">班際總分前 5 名（即時）</h3>
            <button
              onClick={() => onNavigate('championships')}
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              查看完整榜單 →
            </button>
          </div>
          <div className="space-y-2">
            {standings.classStandings.slice(0, 5).map((c, idx) => (
              <div
                key={c.className}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5 text-sm"
              >
                <div className="flex items-center gap-3">
                  <span className="font-black text-amber-600">#{idx + 1}</span>
                  <span className="font-bold text-slate-900">{c.className} 班</span>
                  <span className="text-xs text-slate-500">
                    🥇{c.gold} 🥈{c.silver} 🥉{c.bronze}
                  </span>
                </div>
                <span className="font-mono font-extrabold text-blue-700">{c.totalScore} 分</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 shadow-sm">
          <h3 className="mb-2 flex items-center gap-2 text-base font-bold text-emerald-900">
            <Wifi className="h-5 w-5 text-emerald-600" /> 運動場多機協作（iPad / 筆電同步）
          </h3>
          <p className="text-xs leading-relaxed text-emerald-800">
            只要其他老師的電腦、平板或手機連接同一個校內或場地 Wi-Fi，在瀏覽器輸入以下網址，即可同時進行「成績錄入」、「網上報名」或投射「即時大螢幕」：
          </p>
          <div className="mt-3 space-y-1.5">
            {serverInfo && serverInfo.lanIps.length > 0 ? (
              serverInfo.lanIps.map((ip) => (
                <div
                  key={ip}
                  className="rounded-lg border border-emerald-200 bg-white px-3 py-2 font-mono text-sm font-bold text-emerald-900"
                >
                  http://{ip}:{serverInfo.port}
                </div>
              ))
            ) : (
              <div className="rounded-lg border border-emerald-200 bg-white px-3 py-2 font-mono text-sm font-bold text-emerald-900">
                http://localhost:3008
              </div>
            )}
          </div>
          <p className="mt-3 text-[11px] text-emerald-700">
            所有資料會自動即時儲存至本機 <code className="rounded bg-white px-1">data/sportsday.json</code>，無須安裝任何資料庫驅動程式。
          </p>
        </div>
      </div>
    </div>
  );
};
