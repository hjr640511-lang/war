import React, { useState } from 'react';
import { CheckCircle2, CreditCard, FastForward, Gem, Shield, Sparkles, X, Zap } from 'lucide-react';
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

type PaymentRail = 'card_apple' | 'line_jkopay' | 'alipay_wechat' | 'supporter_code';

export const ShopPanel: React.FC<ShopPanelProps> = ({
  lang,
  player,
  onClaimPack,
  onRecruitElite,
  onBuySpeedupPack,
}) => {
  const [checkoutPack, setCheckoutPack] = useState<RechargePack | null>(null);
  const [paymentRail, setPaymentRail] = useState<PaymentRail>('card_apple');
  const [supporterNote, setSupporterNote] = useState('');
  const [recentReceipts, setRecentReceipts] = useState<
    { id: string; packName: string; method: string; note: string; time: string }[]
  >([]);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  const paymentOptions: { id: PaymentRail; labelTw: string; labelCn: string }[] = [
    { id: 'card_apple', labelTw: '信用卡 / Apple Pay', labelCn: '信用卡 / Apple Pay' },
    { id: 'line_jkopay', labelTw: 'LINE Pay / 街口支付', labelCn: 'LINE Pay / 街口支付' },
    { id: 'alipay_wechat', labelTw: '支付寶 / 微信支付', labelCn: '支付宝 / 微信支付' },
    { id: 'supporter_code', labelTw: '贊助序號 / Claimed 憑證', labelCn: '赞助序号 / Claimed 凭证' },
  ];

  const handleConfirmCheckout = () => {
    if (!checkoutPack) return;
    const methodObj = paymentOptions.find((o) => o.id === paymentRail)!;
    const methodLabel = lang === 'zh-TW' ? methodObj.labelTw : methodObj.labelCn;
    onClaimPack(checkoutPack, methodLabel);
    setRecentReceipts((prev) => [
      {
        id: `CLM-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        packName: lang === 'zh-TW' ? checkoutPack.nameTw : checkoutPack.nameCn,
        method: methodLabel,
        note: supporterNote.trim(),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
      ...prev.slice(0, 5),
    ]);
    setSupporterNote('');
    setCheckoutPack(null);
  };

  return (
    <div className="max-w-6xl mx-auto w-full p-4 sm:p-6 space-y-8">
      {/* Header */}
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

      {/* Section 1: Claimed-style Direct Recharge & Supporter Tiers */}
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
                onClick={() => setCheckoutPack(pack)}
                className={`w-full py-2.5 px-4 rounded-lg text-sm font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-2 ${
                  pack.highlight
                    ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                    : 'bg-slate-800 text-white hover:bg-slate-700'
                }`}
              >
                <CreditCard className="w-4 h-4" />
                {t(lang, 'claimPack')}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Section 2: Recruit Special Elite Units */}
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

      {/* Section 3: Recent Claimed Supporter Receipts */}
      {recentReceipts.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-300 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-amber-400" />
            {lang === 'zh-TW' ? '近期補給憑證紀錄 (Claimed Log)' : '近期补给凭证记录 (Claimed Log)'}
          </h2>
          <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl bg-[#121C2B]">
            {recentReceipts.map((r) => (
              <div key={r.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="font-mono-num text-amber-400">{r.id}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold">{r.packName}</span>
                  {r.note && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-400">「{r.note}」</span>
                    </>
                  )}
                </div>
                <div className="text-slate-400 font-mono-num">
                  {r.method} · {r.time}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Claimed-style Checkout Modal (Simulated Sandbox — zero real billing) */}
      {checkoutPack && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-[#121C2B] border border-slate-700 rounded-xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs text-amber-400 font-medium">
                  {lang === 'zh-TW' ? 'Claimed 風格快速結帳 (演訓模擬)' : 'Claimed 风格快速结账 (演训模拟)'}
                </div>
                <h3 className="text-lg font-bold text-white mt-0.5">
                  {lang === 'zh-TW' ? checkoutPack.nameTw : checkoutPack.nameCn}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutPack(null)}
                aria-label="Close checkout"
                className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-lg bg-[#0B1420] border border-slate-800 flex items-center justify-between text-sm">
              <span className="text-slate-300">
                {checkoutPack.gems} {t(lang, 'gems')} + {checkoutPack.speedups} {t(lang, 'speedups')}
              </span>
              <span className="font-mono-num font-bold text-amber-400">
                {checkoutPack.priceLabel}
              </span>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-300">
                {lang === 'zh-TW' ? '選擇付款 / 贊助管道' : '选择付款 / 赞助渠道'}
              </div>
              <div className="grid grid-cols-1 gap-2">
                {paymentOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPaymentRail(opt.id)}
                    className={`px-3.5 py-2.5 rounded-lg text-left text-xs font-medium border transition-colors cursor-pointer ${
                      paymentRail === opt.id
                        ? 'bg-amber-500/15 border-amber-500 text-amber-200'
                        : 'bg-[#0B1420] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {lang === 'zh-TW' ? opt.labelTw : opt.labelCn}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {lang === 'zh-TW' ? '指揮官榮譽留言 (選填)' : '指挥官荣誉留言 (选填)'}
              </label>
              <input
                type="text"
                maxLength={40}
                value={supporterNote}
                onChange={(e) => setSupporterNote(e.target.value)}
                placeholder={lang === 'zh-TW' ? '例如：支援前線建築加速！' : '例如：支援前线建筑加速！'}
                className="w-full px-3 py-2 text-xs bg-[#0B1420] border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              {lang === 'zh-TW'
                ? '此為模擬儲值演訓環境，不會進行任何真實扣款，點擊確認後物資將立即匯入您的指揮部帳號。'
                : '此为模拟充值演训环境，不会进行任何真实扣款，点击确认后物资将立即汇入您的指挥部账号。'}
            </p>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleConfirmCheckout}
                className="flex-1 py-2.5 px-4 rounded-lg text-sm font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
              >
                {lang === 'zh-TW' ? '確認領取物資' : '确认领取物资'}
              </button>
              <button
                type="button"
                onClick={() => setCheckoutPack(null)}
                className="px-4 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:text-white cursor-pointer"
              >
                {lang === 'zh-TW' ? '取消' : '取消'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
