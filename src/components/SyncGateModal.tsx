import React from 'react';
import { Compass, LogIn } from 'lucide-react';
import { ASSETS } from '../data/gameConfig';
import { t } from '../data/i18n';
import { isLineBrowser, lineExternalBrowserUrl, openGameOutsideLine } from '../lib/lineBrowser';
import type { Lang } from '../types/game';

interface SyncGateModalProps {
  lang: Lang;
  checking: boolean;
  notice?: string;
  noticeTitle?: string;
  onChangeLang: (lang: Lang) => void;
  onSignInGoogle: () => void;
  onOpenGuide: () => void;
}

export const SyncGateModal: React.FC<SyncGateModalProps> = ({
  lang,
  checking,
  notice,
  noticeTitle,
  onChangeLang,
  onSignInGoogle,
  onOpenGuide,
}) => {
  const [imgErr, setImgErr] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const lineBrowser = isLineBrowser();
  const externalUrl = typeof window === 'undefined' ? '' : lineExternalBrowserUrl();

  const copyExternalUrl = async () => {
    try {
      await navigator.clipboard.writeText(externalUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#070E18]/94 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="max-w-lg w-full bg-[#111B29] border border-slate-700/80 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl">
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

        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-white">
            {notice
              ? noticeTitle || t(lang, 'sessionTakenTitle')
              : lang === 'zh-TW'
                ? '進入戰場前請先同步'
                : '进入战场前请先同步'}
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            {notice ||
              (lang === 'zh-TW'
                ? '本局需要登入 Google 帳號，進度才會寫入全服戰局。同步完成後，才能選擇陣營並開始作戰。同一帳號同時只能在一台裝置上使用。'
                : '本局需要登录 Google 账号，进度才会写入全服战局。同步完成后，才能选择阵营并开始作战。同一账号同时只能在一台装置上使用。')}
          </p>
        </div>

        {lineBrowser ? (
          <div className="space-y-3">
            <p className="text-sm text-amber-100 leading-relaxed">
              {lang === 'zh-TW'
                ? 'LINE 裡無法完成 Google 同步。選帳號時畫面會空白。請改用 Chrome 或 Safari 開啟這個頁面，再登入。'
                : 'LINE 里无法完成 Google 同步。选账号时画面会空白。请改用 Chrome 或 Safari 打开这个页面，再登录。'}
            </p>
            <button
              type="button"
              onClick={openGameOutsideLine}
              className="w-full py-3 px-5 rounded-lg text-sm font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              {lang === 'zh-TW' ? '用瀏覽器開啟' : '用浏览器打开'}
            </button>
            <button
              type="button"
              onClick={() => void copyExternalUrl()}
              className="w-full py-2.5 px-5 rounded-lg text-sm font-semibold bg-slate-800 text-slate-100 hover:bg-slate-700 cursor-pointer"
            >
              {copied
                ? lang === 'zh-TW'
                  ? '已複製網址'
                  : '已复制网址'
                : lang === 'zh-TW'
                  ? '複製網址'
                  : '复制网址'}
            </button>
            <p className="text-xs text-slate-400 break-all">{externalUrl}</p>
          </div>
        ) : (
          <button
            type="button"
            disabled={checking}
            onClick={onSignInGoogle}
            className={`w-full py-3 px-5 rounded-lg text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 ${
              checking
                ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                : 'bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer'
            }`}
          >
            <LogIn className="w-4 h-4" />
            {checking
              ? lang === 'zh-TW'
                ? '正在確認同步狀態…'
                : '正在确认同步状态…'
              : t(lang, 'signIn')}
          </button>
        )}

        <button
          type="button"
          onClick={onOpenGuide}
          className="w-full py-2.5 px-5 rounded-lg text-sm font-semibold bg-slate-800 text-slate-100 hover:bg-slate-700 cursor-pointer"
        >
          {lang === 'zh-TW' ? '作戰說明' : '作战说明'}
        </button>
      </div>
    </div>
  );
};
