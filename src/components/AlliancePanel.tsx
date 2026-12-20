import React, { useState } from 'react';
import { Flame, LogOut, MapPin, Plus, Shield, Swords, Users } from 'lucide-react';
import { t } from '../data/i18n';
import type { Alliance, JointCampaign, Lang, PlayerProfile } from '../types/game';
import { campaignClosesAt, isCampaignOpen } from '../lib/campaignWindow';

interface AlliancePanelProps {
  lang: Lang;
  player: PlayerProfile;
  alliances: Alliance[];
  campaigns: JointCampaign[];
  nowMs: number;
  onCreateAlliance: (name: string, tag: string, manifesto: string) => void;
  onJoinAlliance: (alliance: Alliance) => void;
  onLeaveAlliance: () => void;
  onPledgeCampaign: (campaign: JointCampaign) => void;
  onExecuteCampaign: (campaign: JointCampaign) => void;
  onLocateTerritory: (territoryId: string) => void;
  pledgedCampaignIds: string[];
}

export const AlliancePanel: React.FC<AlliancePanelProps> = ({
  lang,
  player,
  alliances,
  campaigns,
  nowMs,
  onCreateAlliance,
  onJoinAlliance,
  onLeaveAlliance,
  onPledgeCampaign,
  onExecuteCampaign,
  onLocateTerritory,
  pledgedCampaignIds,
}) => {
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [manifesto, setManifesto] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const myAlliance = alliances.find((a) => a.id === player.allianceId) || null;
  const sameFactionAlliances = alliances.filter((a) => a.faction === player.faction);
  const activeCampaigns = campaigns.filter((c) => isCampaignOpen(c, nowMs));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanTag = tag.trim().toUpperCase();
    if (cleanName.length < 2 || cleanTag.length < 1) return;
    onCreateAlliance(cleanName.slice(0, 24), cleanTag.slice(0, 6), manifesto.trim().slice(0, 120));
    setName('');
    setTag('');
    setManifesto('');
    setShowCreate(false);
  };

  return (
    <div className="max-w-6xl mx-auto w-full p-4 sm:p-6 space-y-8">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">{t(lang, 'allianceTitle')}</h1>
          <p className="text-sm text-slate-400 mt-1">
            {lang === 'zh-TW'
              ? '與同陣營戰友締結聯盟，發動具備 +45% 協同加成的跨海大型聯合戰役。'
              : '与同阵营战友缔结联盟，发动具备 +45% 协同加成的跨海大型联合战役。'}
          </p>
        </div>

        {!myAlliance && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="px-4 py-2 text-sm font-semibold bg-amber-500 text-slate-950 rounded-lg hover:bg-amber-400 transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {t(lang, 'createAlliance')}
          </button>
        )}
      </div>

      {/* Create Alliance Form */}
      {showCreate && !myAlliance && (
        <form
          onSubmit={handleSubmit}
          className="p-5 rounded-xl bg-[#121C2B] border border-slate-700/70 space-y-4 max-w-2xl"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {t(lang, 'allianceName')}
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={24}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={lang === 'zh-TW' ? '例如：海峽聯合艦隊' : '例如：海峡联合舰队'}
                className="w-full px-3 py-2 text-sm bg-[#0B1420] border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {t(lang, 'allianceTag')}
              </label>
              <input
                type="text"
                required
                minLength={1}
                maxLength={6}
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="TW01"
                className="w-full px-3 py-2 text-sm bg-[#0B1420] border border-slate-700 rounded-lg text-white font-mono uppercase focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              {t(lang, 'allianceManifesto')}
            </label>
            <input
              type="text"
              maxLength={120}
              value={manifesto}
              onChange={(e) => setManifesto(e.target.value)}
              placeholder={lang === 'zh-TW' ? '輸入聯盟集結目標與作戰方針...' : '输入联盟集结目标与作战方针...'}
              className="w-full px-3 py-2 text-sm bg-[#0B1420] border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold bg-amber-500 text-slate-950 rounded-lg hover:bg-amber-400 transition-colors cursor-pointer"
            >
              {t(lang, 'createAlliance')}
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white cursor-pointer"
            >
              {lang === 'zh-TW' ? '取消' : '取消'}
            </button>
          </div>
        </form>
      )}

      {/* Main 2-Column Split: Active Joint Campaigns + My Alliance / Directory */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: Active Joint Campaigns */}
        <section className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <Flame className="w-5 h-5 text-amber-400" />
              {t(lang, 'jointCampaigns')}
            </h2>
            <span className="text-xs text-amber-400 font-medium">{t(lang, 'campaignSynergy')}</span>
          </div>

          {activeCampaigns.length === 0 ? (
            <div className="p-6 rounded-xl bg-[#121C2B] border border-slate-800 text-sm text-slate-400 leading-relaxed">
              {t(lang, 'noCampaigns')}
            </div>
          ) : (
            <div className="space-y-3">
              {activeCampaigns.map((camp) => {
                const rallyRemainSec = Math.max(0, Math.ceil((camp.rallyEndsAt - nowMs) / 1000));
                const closeRemainSec = Math.max(0, Math.ceil((campaignClosesAt(camp) - nowMs) / 1000));
                const remainSec = rallyRemainSec;
                const isSameAlliance = camp.allianceId === player.allianceId;
                const alreadyPledged =
                  camp.launcherUid === player.uid || pledgedCampaignIds.includes(camp.id);
                const targetName = lang === 'zh-TW' ? camp.targetNameTw : camp.targetNameCn;
                return (
                  <div
                    key={camp.id}
                    className="p-4 rounded-xl bg-[#121C2B] border border-slate-700/70 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 text-xs text-slate-400">
                          <span className="text-amber-400 font-semibold">[{camp.allianceTag}]</span>
                          <span>{camp.allianceName}</span>
                          <span aria-hidden="true">·</span>
                          <span className={camp.faction === 'TW' ? 'text-blue-400' : 'text-red-400'}>
                            {camp.faction === 'TW' ? t(lang, 'factionTW') : t(lang, 'factionCN')}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-white mt-1">
                          {lang === 'zh-TW' ? `總攻目標：${targetName}` : `总攻目标：${targetName}`}
                        </h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => onLocateTerritory(camp.targetTerritoryId)}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 rounded-md inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        {t(lang, 'locateOnMap')}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 font-mono-num">
                      <span>
                        {t(lang, 'rallyPower')}:{' '}
                        <strong className="text-amber-400">{camp.rallyPower}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {t(lang, 'participants')}: <strong>{camp.participantCount}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {rallyRemainSec > 0
                          ? lang === 'zh-TW'
                            ? '集結倒數'
                            : '集结倒数'
                          : lang === 'zh-TW'
                            ? '總攻剩餘'
                            : '总攻剩余'}
                        :{' '}
                        <strong>{rallyRemainSec > 0 ? rallyRemainSec : closeRemainSec}s</strong>
                      </span>
                    </div>

                    {isSameAlliance && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={alreadyPledged}
                          onClick={() => onPledgeCampaign(camp)}
                          className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 ${
                            alreadyPledged
                              ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              : 'bg-blue-600 hover:bg-blue-500 text-white cursor-pointer'
                          }`}
                        >
                          <Users className="w-3.5 h-3.5" />
                          {alreadyPledged
                            ? lang === 'zh-TW'
                              ? '已響應集結'
                              : '已响应集结'
                            : t(lang, 'pledgeRally')}
                        </button>
                        <button
                          type="button"
                          disabled={remainSec > 0}
                          onClick={() => onExecuteCampaign(camp)}
                          className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 ${
                            remainSec > 0
                              ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              : 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                          }`}
                        >
                          <Swords className="w-3.5 h-3.5" />
                          {remainSec > 0
                            ? lang === 'zh-TW'
                              ? `集結中 (${remainSec}s)`
                              : `集结中 (${remainSec}s)`
                            : t(lang, 'executeStrike')}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right 5 cols: My Alliance & Faction Alliance Roster */}
        <section className="lg:col-span-5 space-y-4">
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            <Shield className="w-5 h-5 text-blue-400" />
            {t(lang, 'myAlliance')}
          </h2>

          {myAlliance ? (
            <div className="p-5 rounded-xl bg-[#121C2B] border border-slate-700/70 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-amber-400 font-semibold">[{myAlliance.tag}]</div>
                  <h3 className="text-xl font-bold text-white mt-0.5">{myAlliance.name}</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    {myAlliance.manifesto || (lang === 'zh-TW' ? '跨海協同作戰聯盟' : '跨海协同作战联盟')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onLeaveAlliance}
                  className="px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:text-rose-200 bg-rose-500/10 border border-rose-500/30 rounded-md inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  {t(lang, 'leaveAlliance')}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800">
                <div>
                  <div className="text-xs text-slate-400">{t(lang, 'membersCount')}</div>
                  <div className="text-lg font-bold font-mono-num text-white mt-0.5">
                    {myAlliance.memberCount}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">{t(lang, 'totalPower')}</div>
                  <div className="text-lg font-bold font-mono-num text-amber-400 mt-0.5">
                    {myAlliance.totalPower.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-[#121C2B] border border-slate-800 text-xs text-slate-400 leading-relaxed">
              {t(lang, 'noAllianceYet')}
            </div>
          )}

          {/* Available Alliances in Player's Faction */}
          <div className="space-y-2.5 pt-2">
            <h3 className="text-sm font-semibold text-slate-300">
              {lang === 'zh-TW' ? '同陣營聯盟列表' : '同阵营联盟列表'} ({sameFactionAlliances.length})
            </h3>
            {sameFactionAlliances.length === 0 ? (
              <p className="text-xs text-slate-500">
                {lang === 'zh-TW' ? '目前尚無聯盟，成為第一位建立者！' : '目前尚无联盟，成为第一位建立者！'}
              </p>
            ) : (
              <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-xl bg-[#121C2B]">
                {sameFactionAlliances.map((al) => (
                  <div key={al.id} className="p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        <span className="text-amber-400 mr-1.5">[{al.tag}]</span>
                        {al.name}
                      </div>
                      <div className="text-xs text-slate-400 font-mono-num mt-0.5">
                        {t(lang, 'membersCount')} {al.memberCount} · {t(lang, 'totalPower')}{' '}
                        {al.totalPower.toLocaleString()}
                      </div>
                    </div>
                    {!myAlliance && (
                      <button
                        type="button"
                        onClick={() => onJoinAlliance(al)}
                        className="px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {t(lang, 'joinAlliance')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
