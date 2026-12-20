import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { t } from '../data/i18n';
import type { ChatChannel, ChatMessage, Lang, PlayerProfile } from '../types/game';

interface ChatPanelProps {
  lang: Lang;
  player: PlayerProfile;
  channel: ChatChannel;
  factionMessages: ChatMessage[];
  allianceMessages: ChatMessage[];
  sending: boolean;
  loadFailed: boolean;
  onChangeChannel: (channel: ChatChannel) => void;
  onSend: (text: string) => void;
}

function formatChatTime(ts: ChatMessage['createdAt']): string {
  if (!ts) return '';
  let date: Date;
  if (typeof ts === 'number') {
    date = new Date(ts);
  } else if (typeof ts === 'object' && 'toDate' in ts && typeof ts.toDate === 'function') {
    date = ts.toDate();
  } else {
    return '';
  }
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  lang,
  player,
  channel,
  factionMessages,
  allianceMessages,
  sending,
  loadFailed,
  onChangeChannel,
  onSend,
}) => {
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const inAlliance = Boolean(player.allianceId);
  const messages = channel === 'alliance' ? allianceMessages : factionMessages;
  const allianceBlocked = channel === 'alliance' && !inAlliance;

  useEffect(() => {
    const node = listRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [messages, channel]);

  const submit = () => {
    const text = draft.trim();
    if (!text || sending || allianceBlocked) return;
    onSend(text);
    setDraft('');
  };

  return (
    <div className="h-full flex flex-col bg-[#0B1420]">
      <div className="px-4 sm:px-6 py-4 border-b border-slate-800/90 space-y-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-amber-400" />
          <h2 className="text-base font-semibold text-white">{t(lang, 'chatTitle')}</h2>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">{t(lang, 'chatDesc')}</p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChangeChannel('faction')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              channel === 'faction' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
            }`}
          >
            {t(lang, 'chatFaction')}
          </button>
          <button
            type="button"
            onClick={() => onChangeChannel('alliance')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              channel === 'alliance' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
            }`}
          >
            {t(lang, 'chatAlliance')}
            {player.allianceTag ? ` [${player.allianceTag}]` : ''}
          </button>
        </div>
      </div>

      <div ref={listRef} className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-3">
        {loadFailed && (
          <p className="text-sm text-amber-200 bg-amber-950/40 border border-amber-500/30 rounded-lg px-3 py-2">
            {t(lang, 'chatLoadFailed')}
          </p>
        )}
        {allianceBlocked ? (
          <p className="text-sm text-slate-400">{t(lang, 'chatNeedAlliance')}</p>
        ) : messages.length === 0 && !loadFailed ? (
          <p className="text-sm text-slate-400">{t(lang, 'chatEmpty')}</p>
        ) : (
          messages.map((message) => {
            const mine = message.senderUid === player.uid;
            return (
              <div key={message.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 ${
                    mine ? 'bg-amber-500/15 border border-amber-500/30' : 'bg-slate-800/90 border border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <span className="font-semibold text-slate-200">
                      {message.allianceTag ? `[${message.allianceTag}] ` : ''}
                      {message.senderName}
                    </span>
                    <span>{formatChatTime(message.createdAt)}</span>
                  </div>
                  <p className="text-sm text-slate-100 whitespace-pre-wrap break-words mt-1">{message.text}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      <form
        className="px-4 sm:px-6 py-3 border-t border-slate-800 flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <input
          value={draft}
          maxLength={160}
          disabled={allianceBlocked || sending}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t(lang, 'chatPlaceholder')}
          className="flex-1 bg-[#111B29] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder:text-slate-500 outline-none focus:border-amber-500/70 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={allianceBlocked || sending || !draft.trim()}
          className="px-3 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          <Send className="w-3.5 h-3.5" />
          {t(lang, 'chatSend')}
        </button>
      </form>
    </div>
  );
};
