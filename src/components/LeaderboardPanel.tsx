import React, { useMemo, useState } from 'react';
import { Award, Shield, Trophy } from 'lucide-react';
import { t } from '../data/i18n';
import { isTerritoryUnlocked, TERRITORIES } from '../data/territories';
import { aiDisplayName, isAiUid } from '../lib/aiCommanders';
import type { Alliance, Lang, PlayerProfile, TerritoryState } from '../types/game';

interface LeaderboardPanelProps {
  lang: Lang;
  players: PlayerProfile[];
  currentPlayer: PlayerProfile;
  alliances: Alliance[];
  territories: Record<string, TerritoryState>;
}

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({
  lang,
  players,
  currentPlayer,
  alliances,
  territories,
}) => {
  const [tab, setTab] = useState<'commanders' | 'alliances' | 'factions'>('commanders');

  const sortedPlayers = useMemo(() => {
    const map = new Map<string, PlayerProfile>();
    for (const p of players) map.set(p.uid, p);
    map.set(currentPlayer.uid, currentPlayer);
    return Array.from(map.values()).sort((a, b) => b.power - a.power);
  }, [players, currentPlayer]);

  const sortedAlliances = useMemo(() => {
    return [...alliances].sort((a, b) => b.totalPower - a.totalPower);
  }, [alliances]);

  const factionStats = useMemo(() => {
    let twTerritories = 0;
    let cnTerritories = 0;
    let twGarrison = 0;
    let cnGarrison = 0;
    let lockedCount = 0;
    for (const meta of TERRITORIES) {
      if (!isTerritoryUnlocked(meta.id, territories)) {
        lockedCount++;
        continue;
      }
      const st = territories[meta.id];
      const f = st ? st.faction : meta.originalFaction;
      const gar = st ? st.garrisonPower : 0;
      if (f === 'TW') {
        twTerritories++;
        twGarrison += gar;
      } else {
        cnTerritories++;
        cnGarrison += gar;
      }
    }
    return {
      twTerritories,
      cnTerritories,
      twGarrison,
      cnGarrison,
      total: TERRITORIES.length - lockedCount,
    };
  }, [territories]);

  return (
    <div className="max-w-5xl mx-auto w-full p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            {t(lang, 'leaderboardTitle')}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {lang === 'zh-TW'
              ? '依據指揮官兵力規模、特殊部隊、攻城佔領紀錄與聯盟總戰力即時排名。'
              : '依据指挥官兵力规模、特殊部队、攻城占领记录与联盟总战力实时排名。'}
            {' '}
            {t(lang, 'leaderboardAiHint')}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#121C2B] border border-slate-800 rounded-lg">
          {(
            [
              { id: 'commanders', key: 'lbCommanders' },
              { id: 'alliances', key: 'lbAlliances' },
              { id: 'factions', key: 'lbFactions' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                tab === item.id
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t(lang, item.key)}
            </button>
          ))}
        </div>
      </div>

      {tab === 'commanders' && (
        <div className="overflow-x-auto border border-slate-800 rounded-xl bg-[#121C2B]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-3 px-4 font-medium">{t(lang, 'rank')}</th>
                <th className="py-3 px-4 font-medium">{t(lang, 'commander')}</th>
                <th className="py-3 px-4 font-medium">{lang === 'zh-TW' ? '陣營' : '阵营'}</th>
                <th className="py-3 px-4 font-medium text-right">{t(lang, 'capturesCount')}</th>
                <th className="py-3 px-4 font-medium text-right">{t(lang, 'powerScore')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-sm">
              {sortedPlayers.map((p, idx) => {
                const isMe = p.uid === currentPlayer.uid;
                const isAi = isAiUid(p.uid);
                const displayName = isAi ? aiDisplayName(p.uid, lang, p.displayName) : p.displayName;
                return (
                  <tr
                    key={p.uid}
                    className={isMe ? 'bg-amber-500/10' : 'hover:bg-slate-800/30'}
                  >
                    <td className="py-3 px-4 font-mono-num font-bold text-slate-300">
                      {idx === 0 ? (
                        <span className="text-amber-400 inline-flex items-center gap-1">
                          <Trophy className="w-4 h-4" /> 1
                        </span>
                      ) : (
                        idx + 1
                      )}
                    </td>
                    <td className="py-3 px-4 font-semibold text-white">
                      {p.allianceTag && (
                        <span className="text-amber-400 mr-1.5">[{p.allianceTag}]</span>
                      )}
                      {displayName}
                      {isAi && (
                        <span className="ml-2 text-[10px] font-semibold tracking-wide text-sky-300 border border-sky-500/40 rounded px-1 py-0.5">
                          {t(lang, 'aiBadge')}
                        </span>
                      )}
                      {isMe && (
                        <span className="ml-2 text-xs text-amber-300 font-normal">
                          ({lang === 'zh-TW' ? '你' : '你'})
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium">
                      <span className={p.faction === 'TW' ? 'text-blue-400' : 'text-red-400'}>
                        {p.faction === 'TW' ? t(lang, 'factionTW') : t(lang, 'factionCN')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-300">
                      {p.captures}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-bold text-amber-400">
                      {p.power.toLocaleString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'alliances' && (
        <div className="overflow-x-auto border border-slate-800 rounded-xl bg-[#121C2B]">
          {sortedAlliances.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              {lang === 'zh-TW' ? '尚無聯盟上榜，前往聯盟戰役頁建立第一個聯盟。' : '尚无联盟上榜，前往联盟战役页建立第一个联盟。'}
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-3 px-4 font-medium">{t(lang, 'rank')}</th>
                  <th className="py-3 px-4 font-medium">{t(lang, 'allianceName')}</th>
                  <th className="py-3 px-4 font-medium">{lang === 'zh-TW' ? '陣營' : '阵营'}</th>
                  <th className="py-3 px-4 font-medium text-right">{t(lang, 'membersCount')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t(lang, 'totalPower')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-sm">
                {sortedAlliances.map((a, idx) => (
                  <tr key={a.id} className="hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-mono-num font-bold text-slate-300">{idx + 1}</td>
                    <td className="py-3 px-4 font-semibold text-white">
                      <span className="text-amber-400 mr-1.5">[{a.tag}]</span>
                      {a.name}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium">
                      <span className={a.faction === 'TW' ? 'text-blue-400' : 'text-red-400'}>
                        {a.faction === 'TW' ? t(lang, 'factionTW') : t(lang, 'factionCN')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-300">
                      {a.memberCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-bold text-amber-400">
                      {a.totalPower.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'factions' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-6 rounded-xl bg-[#121C2B] border border-blue-500/30 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-blue-400">{t(lang, 'factionTW')}</h2>
              <Award className="w-6 h-6 text-blue-400" />
            </div>
            <div className="grid grid-cols-2 gap-4 pt-2">
              <div>
                <div className="text-xs text-slate-400">{lang === 'zh-TW' ? '控制行政區' : '控制行政区'}</div>
                <div className="text-3xl font-bold font-mono-num text-white mt-1">
                  {factionStats.twTerritories}
                  <span className="text-sm font-normal text-slate-400"> / {factionStats.total}</span>
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">{lang === 'zh-TW' ? '防線駐軍總戰力' : '防线驻军总战力'}</div>
                <div className="text-3xl font-bold font-mono-num text-emerald-400 mt-1">
                  {factionStats.twGarrison.toLocaleString()}
                </div>
              </div>
            </div>
          </div>

          <div className="p-6 rounded-xl bg-[#121C2B] border border-red-500/30 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-red-400">{t(lang, 'factionCN')}</h2>
              <Shield className="w-6 h-6 text-red-400" />
            </div>
            <div className="grid grid-cols-2 gap-4 pt-2">
              <div>
                <div className="text-xs text-slate-400">{lang === 'zh-TW' ? '控制行政區' : '控制行政区'}</div>
                <div className="text-3xl font-bold font-mono-num text-white mt-1">
                  {factionStats.cnTerritories}
                  <span className="text-sm font-normal text-slate-400"> / {factionStats.total}</span>
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">{lang === 'zh-TW' ? '防線駐軍總戰力' : '防线驻军总战力'}</div>
                <div className="text-3xl font-bold font-mono-num text-emerald-400 mt-1">
                  {factionStats.cnGarrison.toLocaleString()}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
