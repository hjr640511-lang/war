import React, { useState } from 'react';
import { Compass, LogIn, Shield } from 'lucide-react';
import { ASSETS } from '../data/gameConfig';
import { t } from '../data/i18n';
import type { Faction, Lang } from '../types/game';

interface FactionSetupModalProps {
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  defaultName: string;
  isSignedIn: boolean;
  onSignInGoogle: () => void;
  onComplete: (faction: Faction, displayName: string) => void;
}

export const FactionSetupModal: React.FC<FactionSetupModalProps> = ({
  lang,
  onChangeLang,
  defaultName,
  isSignedIn,
  onSignInGoogle,
  onComplete,
}) => {
  const [faction, setFaction] = useState<Faction>('TW');
  const [displayName, setDisplayName] = useState(defaultName);
  const [imgErr, setImgErr] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = displayName.trim().slice(0, 16) || (faction === 'TW' ? '台灣指揮官' : '海峡指挥官');
    onComplete(faction, cleaned);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#070E18]/92 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="max-w-xl w-full bg-[#111B29] border border-slate-700/80 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl">
        {/* Language Toggle & Crest */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-xl overflow-hidden border border-amber-500/40 bg-[#0B1420] shrink-0">
              {!imgErr ? (
                <img
                  src={ASSETS.emblem}
                  alt={t(lang, 'appName')}
                  referrerPolicy="no-referrer"
                  onError={() => setImgErr(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-amber-400">
                  <Compass className="w-7 h-7" />
                </div>
              )}
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white tracking-tight">{t(lang, 'appName')}</h1>
              <p className="text-xs text-slate-400 mt-0.5">{t(lang, 'appSubtitle')}</p>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#0B1420] border border-slate-800 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => onChangeLang('zh-TW')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                lang === 'zh-TW' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              繁體
            </button>
            <button
              type="button"
              onClick={() => onChangeLang('zh-CN')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                lang === 'zh-CN' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              简体
            </button>
          </div>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed">{t(lang, 'selectFactionDesc')}</p>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Faction Cards */}
          <div className="grid grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={() => setFaction('TW')}
              className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                faction === 'TW'
                  ? 'bg-blue-600/20 border-blue-400 ring-1 ring-blue-400/50'
                  : 'bg-[#0B1420] border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-base font-bold text-blue-400">{t(lang, 'factionTW')}</span>
                <Shield className="w-4 h-4 text-blue-400" />
              </div>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                {lang === 'zh-TW'
                  ? '初始掌握台灣 22 縣市與金馬澎前線，進軍大陸沿海重鎮。'
                  : '初始掌握台湾 22 县市与金马澎前线，进军大陆沿海重镇。'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setFaction('CN')}
              className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                faction === 'CN'
                  ? 'bg-red-600/20 border-red-400 ring-1 ring-red-400/50'
                  : 'bg-[#0B1420] border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-base font-bold text-red-400">{t(lang, 'factionCN')}</span>
                <Shield className="w-4 h-4 text-red-400" />
              </div>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                {lang === 'zh-TW'
                  ? '初始掌握海峽西岸閩粵滬浙與京津重鎮，跨海爭奪台灣縣市。'
                  : '初始掌握海峡西岸闽粤沪浙与京津重镇，跨海争夺台湾县市。'}
              </p>
            </button>
          </div>

          {/* Commander Codename */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              {t(lang, 'commanderNameLabel')}
            </label>
            <input
              type="text"
              required
              minLength={1}
              maxLength={16}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t(lang, 'commanderNamePlaceholder')}
              className="w-full px-3.5 py-2.5 text-sm bg-[#0B1420] border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="submit"
              className="flex-1 py-3 px-5 rounded-lg text-sm font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
            >
              {t(lang, 'enterBattlefield')}
            </button>
            {!isSignedIn && (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="py-3 px-4 rounded-lg text-sm font-medium bg-slate-800 text-slate-100 hover:bg-slate-700 border border-slate-700 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                {t(lang, 'signIn')}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
