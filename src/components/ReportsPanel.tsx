import React, { useState } from 'react';
import { Flame, MapPin, Shield, Swords } from 'lucide-react';
import { t } from '../data/i18n';
import type { BattleReport, Lang } from '../types/game';

interface ReportsPanelProps {
  lang: Lang;
  reports: BattleReport[];
  onLocateTerritory: (territoryId: string) => void;
}

function formatReportTime(ts: BattleReport['createdAt']): string {
  if (!ts) return '';
  let date: Date;
  if (typeof ts === 'number') {
    date = new Date(ts);
  } else if (typeof ts === 'object' && 'toDate' in ts && typeof ts.toDate === 'function') {
    date = ts.toDate();
  } else {
    return '';
  }
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export const ReportsPanel: React.FC<ReportsPanelProps> = ({
  lang,
  reports,
  onLocateTerritory,
}) => {
  const [filter, setFilter] = useState<'all' | 'capture' | 'campaign' | 'defense'>('all');

  const filtered = reports.filter((r) => {
    if (filter === 'all') return true;
    if (filter === 'capture') return r.captured || r.type === 'capture';
    if (filter === 'campaign') return r.type === 'campaign';
    if (filter === 'defense') return r.type === 'defense';
    return true;
  });

  return (
    <div className="max-w-5xl mx-auto w-full p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">{t(lang, 'reportsTitle')}</h1>
          <p className="text-sm text-slate-400 mt-1">
            {lang === 'zh-TW'
              ? '全服即時同步戰情紀錄，包含領土易手、聯盟總攻與駐軍防禦結果。'
              : '全服实时同步战情记录，包含领土易手、联盟总攻与驻军防御结果。'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#121C2B] border border-slate-800 rounded-lg">
          {(
            [
              { id: 'all', key: 'filterAll' },
              { id: 'capture', key: 'filterCapture' },
              { id: 'campaign', key: 'filterCampaign' },
              { id: 'defense', key: 'filterDefense' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                filter === tab.id
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t(lang, tab.key)}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 rounded-xl bg-[#121C2B] border border-slate-800 text-center text-sm text-slate-400">
          {t(lang, 'noReports')}
        </div>
      ) : (
        <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-xl bg-[#121C2B]">
          {filtered.map((rep) => {
            const regionName = lang === 'zh-TW' ? rep.territoryNameTw : rep.territoryNameCn;
            const timeStr = formatReportTime(rep.createdAt);
            const factionText =
              rep.attackerFaction === 'TW' ? t(lang, 'factionTWShort') : t(lang, 'factionCNShort');

            return (
              <div
                key={rep.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-800/30 transition-colors"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    {rep.type === 'campaign' ? (
                      <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    ) : rep.type === 'defense' ? (
                      <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <Swords className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                    )}
                    <span
                      className={
                        rep.attackerFaction === 'TW'
                          ? 'text-blue-400 font-semibold'
                          : 'text-red-400 font-semibold'
                      }
                    >
                      {factionText}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-200 font-medium">
                      {rep.allianceTag ? `[${rep.allianceTag}] ` : ''}
                      {rep.attackerName}
                    </span>
                    {timeStr && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num text-slate-500">{timeStr}</span>
                      </>
                    )}
                  </div>

                  <p className="text-sm text-slate-100">
                    {rep.type === 'defense' ? (
                      rep.captured ? (
                        <span className="text-rose-300">
                          {lang === 'zh-TW'
                            ? `敵軍反撲攻破 ${regionName} 防線，造成 ${rep.damage} 傷害並奪取控制權。`
                            : `敌军反扑攻破 ${regionName} 防线，造成 ${rep.damage} 伤害并夺取控制权。`}
                        </span>
                      ) : (
                        <span className="text-emerald-300">
                          {lang === 'zh-TW'
                            ? `${regionName} 駐軍成功抵禦敵軍反撲，承受 ${rep.damage} 傷害（剩餘控制度 ${rep.remainingHp}）。`
                            : `${regionName} 驻军成功抵御敌军反扑，承受 ${rep.damage} 伤害（剩余控制度 ${rep.remainingHp}）。`}
                        </span>
                      )
                    ) : rep.captured ? (
                      <span className="text-amber-300 font-medium">
                        {lang === 'zh-TW'
                          ? `${rep.type === 'campaign' ? '聯盟聯合總攻' : '攻城突擊'}擊潰守軍（-${rep.damage}），成功佔領 ${regionName}！`
                          : `${rep.type === 'campaign' ? '联盟联合总攻' : '攻城突击'}击溃守军（-${rep.damage}），成功占领 ${regionName}！`}
                      </span>
                    ) : (
                      <span>
                        {lang === 'zh-TW'
                          ? `對 ${regionName} 發動${rep.type === 'campaign' ? '聯合總攻' : '突擊'}，造成 ${rep.damage} 傷害（剩餘控制度 ${rep.remainingHp}）。`
                          : `对 ${regionName} 发动${rep.type === 'campaign' ? '联合总攻' : '突击'}，造成 ${rep.damage} 伤害（剩余控制度 ${rep.remainingHp}）。`}
                      </span>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onLocateTerritory(rep.territoryId)}
                  className="self-start sm:self-center px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 rounded-md inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  {t(lang, 'locateOnMap')}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
