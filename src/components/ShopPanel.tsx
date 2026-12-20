import React, { useState } from 'react';
import { CreditCard, FastForward, Gem, Shield, Zap } from 'lucide-react';
import { ELITE_UNITS, RECHARGE_PACKS, type EliteUnitPack, type RechargePack } from '../data/gameConfig';
import { t } from '../data/i18n';
import type { Lang, PlayerProfile } from '../types/game';

interface ShopPanelProps {
  lang: Lang;
  player: PlayerProfile;
  onClaimPack: (pack: RechargePack, paymentMethod: string) => void;
  onRecruitElite: (unit: EliteUnitPack) => void;
  onBuySpeedupPack: () => void;
}

export const ShopPanel: React.FC<ShopPanelProps> = ({
  lang,
  player,
  onRecruitElite,
  onBuySpeedupPack,
}) => {
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  return (
    <div className="max-w-6xl mx-auto w-full p-4 sm:p-6 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">{t(lang, 'shopTitle')}</h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">{t(lang, 'shopSubtitle')}</p>
        </div>
        <div className="flex items-center gap-4 text-sm font-mono-num">
          <div className="text-amber-400 font-semibold inline-flex items-center gap-1.5">
            <Gem className="w-4 h-4" />
            {t(lang, 'gems')} {player.gems.toLocaleString()}
          </div>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <div className="text-sky-300 font-semibold inline-flex items-center gap-1.5">
            <FastForward className="w-4 h-4" />
            {t(lang, 'speedups')} {player.speedups}
          </div>
        </div>
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-white">{t(lang, 'rechargePacks')}</h2>
          <button
            type="button"
            onClick={onBuySpeedupPack}
            className="px-3 py-1.5 text-xs font-semibold bg-[#18263A] hover:bg-[#22344E] text-sky-300 border border-sky-500/35 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            {lang === 'zh-TW' ? '用 60 晶鑽兌換 5 張建築加速卡' : '用 60 晶钻兑换 5 张建筑加速卡'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {RECHARGE_PACKS.map((pack) => (
            <div
              key={pack.id}
              className={`p-5 rounded-xl bg-[#121C2B] border flex flex-col justify-between gap-5 ${
                pack.highlight ? 'border-amber-500/70' : 'border-slate-800'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{pack.priceLabel}</span>
                  {pack.highlight && (
                    <span className="text-amber-400 font-semibold">
                      {lang === 'zh-TW' ? '熱門推薦' : '热门推荐'}
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-bold text-white">
                  {lang === 'zh-TW' ? pack.nameTw : pack.nameCn}
                </h3>
                <div className="space-y-1.5 text-sm text-slate-300 font-mono-num pt-1">
                  <div>
                    + <strong className="text-amber-400">{pack.gems.toLocaleString()}</strong>{' '}
                    {t(lang, 'gems')}
                  </div>
                  <div>
                    + <strong className="text-sky-300">{pack.speedups}</strong> {t(lang, 'speedups')}
                  </div>
                  <div>
                    + <strong className="text-emerald-300">{pack.bonusGold.toLocaleString()}</strong>{' '}
                    {t(lang, 'gold')}
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled
                className="w-full py-2.5 px-4 rounded-lg text-sm font-semibold bg-slate-800 text-slate-500 cursor-not-allowed inline-flex items-center justify-center gap-2"
              >
                <CreditCard className="w-4 h-4" />
                {lang === 'zh-TW' ? '付費儲值尚未開放' : '付费充值尚未开放'}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-white">{t(lang, 'eliteUnitsTitle')}</h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {ELITE_UNITS.map((unit) => {
            const ownedCount = player[unit.id];
            const canAfford = player.gems >= unit.gemCost && player.gold >= unit.goldCost;
            return (
              <div
                key={unit.id}
                className="rounded-xl bg-[#121C2B] border border-slate-800 overflow-hidden flex flex-col"
              >
                <div className="relative aspect-square w-full bg-[#0A1320] overflow-hidden">
                  {!imgErrors[unit.id] ? (
                    <img
                      src={unit.image}
                      alt={lang === 'zh-TW' ? unit.nameTw : unit.nameCn}
                      referrerPolicy="no-referrer"
                      onError={() => setImgErrors((prev) => ({ ...prev, [unit.id]: true }))}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 to-slate-800 text-slate-400 gap-2">
                      <Shield className="w-10 h-10 text-amber-400" />
                      <span className="text-sm font-semibold">
                        {lang === 'zh-TW' ? unit.nameTw : unit.nameCn}
                      </span>
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#121C2B] via-[#121C2B]/65 to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between">
                    <h3 className="text-lg font-bold text-white">
                      {lang === 'zh-TW' ? unit.nameTw : unit.nameCn}
                    </h3>
                    <span className="text-xs font-mono-num text-amber-300 font-semibold">
                      {t(lang, 'owned')} {ownedCount}
                    </span>
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-amber-400">
                      {lang === 'zh-TW' ? unit.roleTw : unit.roleCn}
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {lang === 'zh-TW' ? unit.descTw : unit.descCn}
                    </p>
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-slate-800/80">
                    <div className="flex items-center justify-between text-xs font-mono-num text-slate-300">
                      <span>
                        {t(lang, 'gems')} {unit.gemCost} · {t(lang, 'gold')} {unit.goldCost}
                      </span>
                      <span className="text-emerald-400">+{unit.powerGain} {t(lang, 'combatPowerUnit')}</span>
                    </div>
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onRecruitElite(unit)}
                      className={`w-full py-2.5 px-4 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                        canAfford
                          ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {t(lang, 'recruitElite')}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
