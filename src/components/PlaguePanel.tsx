import React from 'react';
import { Biohazard, X } from 'lucide-react';
import type { Lang } from '../types/game';
import { PLAGUE_HIT_CAP, PLAGUE_HIT_SUPPLY } from '../lib/plagueEvent';

interface PlaguePanelProps {
  lang: Lang;
  remainingLabel: string;
  infection: number;
  hits: number;
  lastReward: string;
  onHit: () => void;
  onClose: () => void;
}

const ALIENS = [0, 1, 2, 3, 4, 5, 6, 7];

export const PlaguePanel: React.FC<PlaguePanelProps> = ({
  lang,
  remainingLabel,
  infection,
  hits,
  lastReward,
  onHit,
  onClose,
}) => {
  const zh = lang === 'zh-TW';
  const infectionPct = Math.round(infection * 100);

  return (
    <div className="fixed inset-0 z-[55] bg-[#14080c]/94 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-2xl h-[92vh] sm:h-auto sm:max-h-[88vh] bg-[#1A1014] border border-rose-900/70 sm:rounded-2xl rounded-t-2xl flex flex-col overflow-hidden">
        <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-rose-900/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Biohazard className="w-4 h-4 text-rose-300 shrink-0" />
            <h2 className="text-base font-semibold text-white truncate">
              {zh ? '天空瘟疫' : '天空瘟疫'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            {zh ? '關閉' : '关闭'}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
          <p className="text-sm text-rose-100 leading-relaxed">
            {zh
              ? '瘟疫在假日同時籠罩兩岸，當天都可以迎擊異形。人類正在被感染，行政區控制度會下降。點擊異形可以奪回物資，打得越多，獲得越多。'
              : '瘟疫在假日同时笼罩两岸，当天都可以迎击异形。人类正在被感染，行政区控制度会下降。点击异形可以夺回物资，打得越多，获得越多。'}
          </p>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-[#24151a] border border-rose-900/50 px-2 py-2">
              <div className="text-[11px] text-rose-200">{zh ? '剩餘' : '剩余'}</div>
              <div className="text-sm font-semibold text-white">{remainingLabel}</div>
            </div>
            <div className="rounded-lg bg-[#24151a] border border-rose-900/50 px-2 py-2">
              <div className="text-[11px] text-rose-200">{zh ? '人類感染' : '人类感染'}</div>
              <div className="text-sm font-semibold text-white">{infectionPct}%</div>
            </div>
            <div className="rounded-lg bg-[#24151a] border border-rose-900/50 px-2 py-2">
              <div className="text-[11px] text-rose-200">{zh ? '已打擊' : '已打击'}</div>
              <div className="text-sm font-semibold text-white">
                {hits}/{PLAGUE_HIT_CAP}
              </div>
            </div>
          </div>

          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div className="h-full bg-rose-500" style={{ width: `${infectionPct}%` }} />
          </div>

          <p className="text-xs text-slate-400">
            {zh
              ? `每次打擊消耗 ${PLAGUE_HIT_SUPPLY} 糧餉。每滿 5 次，軍費獎勵再提高。`
              : `每次打击消耗 ${PLAGUE_HIT_SUPPLY} 粮饷。每满 5 次，军费奖励再提高。`}
          </p>

          <div className="grid grid-cols-4 gap-2">
            {ALIENS.map((id) => (
              <button
                key={id}
                type="button"
                onClick={onHit}
                disabled={hits >= PLAGUE_HIT_CAP}
                className="aspect-square rounded-xl bg-[#2A161C] border border-rose-800/70 text-rose-100 text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {zh ? '異形' : '异形'}
              </button>
            ))}
          </div>

          {lastReward && <p className="text-sm text-amber-200">{lastReward}</p>}
        </div>
      </div>
    </div>
  );
};
