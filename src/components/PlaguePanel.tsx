import React from 'react';
import { Biohazard, X } from 'lucide-react';
import type { Lang } from '../types/game';
import { PLAGUE_HIT_DAMAGE, PLAGUE_HIT_SUPPLY } from '../lib/plagueEvent';

const ALIEN_IMAGE = `${import.meta.env.BASE_URL}src/assets/images/plague_giant_alien.jpg`;

interface PlaguePanelProps {
  lang: Lang;
  remainingLabel: string;
  infection: number;
  hits: number;
  hp: number;
  maxHp: number;
  lastReward: string;
  onHit: () => void;
  onClose: () => void;
}

export const PlaguePanel: React.FC<PlaguePanelProps> = ({
  lang,
  remainingLabel,
  infection,
  hits,
  hp,
  maxHp,
  lastReward,
  onHit,
  onClose,
}) => {
  const zh = lang === 'zh-TW';
  const infectionPct = Math.round(infection * 100);
  const hpPct = Math.max(0, Math.round((hp / maxHp) * 100));

  return (
    <div className="fixed inset-0 z-[55] bg-[#14080c]/94 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-3xl h-[92vh] sm:h-[92vh] bg-[#1A1014] border border-rose-900/70 sm:rounded-2xl rounded-t-2xl flex flex-col overflow-hidden">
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

        <div className="flex-1 min-h-0 flex flex-col px-4 sm:px-6 py-3 gap-2">
          <p className="shrink-0 text-sm text-rose-100 leading-relaxed">
            {zh
              ? '瘟疫在假日同時籠罩兩岸。這隻巨大異形的血量由所有人共用，每次打擊都會扣血。血量打光後，所有畫面都會顯示已擊退，各地控制度也會全部恢復正常。'
              : '瘟疫在假日同时笼罩两岸。这只巨大异形的血量由所有人共用，每次打击都会扣血。血量打光后，所有画面都会显示已击退，各地控制度也会全部恢复正常。'}
          </p>

          <div className="shrink-0 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-[#24151a] border border-rose-900/50 px-2 py-2">
              <div className="text-[11px] text-rose-200">{zh ? '剩餘' : '剩余'}</div>
              <div className="text-sm font-semibold text-white">{remainingLabel}</div>
            </div>
            <div className="rounded-lg bg-[#24151a] border border-rose-900/50 px-2 py-2">
              <div className="text-[11px] text-rose-200">{zh ? '人類感染' : '人类感染'}</div>
              <div className="text-sm font-semibold text-white">{infectionPct}%</div>
            </div>
            <div className="rounded-lg bg-[#24151a] border border-rose-900/50 px-2 py-2">
              <div className="text-[11px] text-rose-200">{zh ? '異形血量' : '异形血量'}</div>
              <div className="text-sm font-semibold text-white">
                {hp}/{maxHp}
              </div>
            </div>
          </div>

          <div className="shrink-0 h-2 rounded-full bg-slate-800 overflow-hidden">
            <div className="h-full bg-rose-500" style={{ width: `${hpPct}%` }} />
          </div>

          <p className="shrink-0 text-xs text-slate-400">
            {zh
              ? `每次打擊消耗 ${PLAGUE_HIT_SUPPLY} 糧餉，並造成 ${PLAGUE_HIT_DAMAGE} 傷害。已打擊 ${hits} 次。人類感染 ${infectionPct}%。`
              : `每次打击消耗 ${PLAGUE_HIT_SUPPLY} 粮饷，并造成 ${PLAGUE_HIT_DAMAGE} 伤害。已打击 ${hits} 次。人类感染 ${infectionPct}%。`}
          </p>

          <p className="shrink-0 min-h-5 text-sm text-amber-200">{lastReward}</p>

          <button
            type="button"
            onClick={onHit}
            disabled={hp <= 0}
            aria-label={zh ? '異形' : '异形'}
            className="relative flex-1 min-h-0 block w-full overflow-hidden rounded-2xl border border-rose-800/70 bg-[#12080b] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <img
              src={ALIEN_IMAGE}
              alt={zh ? '巨大異形' : '巨大异形'}
              className="absolute inset-0 h-full w-full object-contain object-center bg-[#12080b]"
            />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-4 py-3 text-sm font-semibold text-rose-50">
              {zh ? '點擊巨大異形' : '点击巨大异形'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
