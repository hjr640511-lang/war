import React from 'react';
import { BookOpen, X } from 'lucide-react';
import type { Lang } from '../types/game';

interface GuidePanelProps {
  lang: Lang;
  onClose: () => void;
}

const GUIDE = {
  'zh-TW': {
    title: '作戰說明',
    close: '關閉',
    lead: '兩岸行政區領土戰。單次點擊力道小，要靠同陣營一起點、一起守。己方控制全部行政區就獲勝。',
    sections: [
      {
        title: '開局',
        items: [
          '先用 Google 登入同步，再選台灣或中國。陣營選定後不能改。',
          '開局有軍費 1,200、鋼鐵 850、糧餉 900、晶鑽 240、加速卡 4 張、步兵 60、裝甲 15。',
          '先點一塊還沒有佔領者的己方土地，升級財政或補給站，讓自己成為佔領者。',
          '糧餉留給攻擊。每次點擊消耗 4 糧餉，並拿回 4 軍費。',
          '加入或建立同陣營聯盟，並跟隊友約同一塊前線。',
        ],
      },
      {
        title: '攻擊',
        items: [
          '攻擊是連續點擊同一塊敵方行政區。最多 8 次，用完後每 3 秒回復 1 次。',
          '開局每次大約造成 6 到 7 點傷害。一人打滿 8 次，打不下一座完整前線。',
          '攻下該區額外獲得 180 軍費。',
          '收復原本屬於己方的土地時，傷害乘 1.25。',
          '特戰旅提高打擊，並無視 25% 要塞減傷。匿蹤戰機提高打擊。鑄造廠只計算自己佔領的地。',
        ],
      },
      {
        title: '哪些地方打得到',
        items: [
          '陸上要先控制相鄰行政區。',
          '海上目標必須靠海，己方也要有夠近的港口。開局主要打海峽兩岸與鄰近沿海。',
          '臺北、北京、南投、嘉義市和多數內陸不能直接從海上打。',
          '中國內陸一開始封鎖。台灣陣營拿下相鄰省份後，內陸才會開放。',
        ],
      },
      {
        title: '資源與建設',
        items: [
          '自己佔領的己方土地拿 65% 產出，其他友方土地拿 14%。',
          '徵召步兵 +20：120 軍費、60 糧餉。編裝裝甲 +10：200 軍費、140 鋼鐵。',
          '鞏固防務花 25 糧餉，回復 20 控制度，之後等 8 秒。每有 1 個飛彈連再加 4。控制度已滿時不能鞏固。',
          '駐守消耗步兵。每名步兵加 4 防禦；有飛彈連時乘 1.6。',
          '只有佔領者能升級、加速或駐守。建設最高 5 級。要塞每升 1 級，控制度上限加 90。',
          '首都是臺北、上海、北京、四川。起始建設是財政 2、鑄造 2、補給站 1、要塞 2。其他地方四項都從 1 開始。',
          '被攻下後回到這些起始等級。只是被打、還沒易主時，建設維持原樣。',
        ],
      },
      {
        title: '兩邊怎麼推',
        items: [
          '台灣陣營先守沿海，再集中點福建、浙江、廣東。臺北要先守住新北。金門、馬祖、澎湖只能走海路。',
          '中國陣營從福建、浙江一帶出海，集中點台灣西岸港口。北京、四川不能從海上直接打。',
          '前線被打穿時，先鞏固控制度，再把步兵駐回失守邊緣。',
        ],
      },
      {
        title: '聯盟總攻',
        items: [
          '對可攻擊的目標發起總攻後，有 180 秒集結。',
          '發起者投入戰力，不扣糧餉。其他人響應要花 40 糧餉。',
          '集結結束後才能執行，執行再花 35 糧餉。總傷害是集結戰力乘 1.45。',
          '攻下後，執行者取得該地，並獲得 260 軍費。',
        ],
      },
      {
        title: '精銳與傳訊',
        items: [
          '兩棲特戰旅：120 晶鑽、600 軍費。神盾飛彈連：110 晶鑽、500 軍費。匿蹤戰機聯隊：180 晶鑽、900 軍費。',
          '付費儲值尚未開放，晶鑽只會減少。',
          '傳訊每次最多 160 字。電腦版看「戰場傳訊」，手機底部看「傳訊」。',
        ],
      },
    ],
  },
  'zh-CN': {
    title: '作战说明',
    close: '关闭',
    lead: '两岸行政区领土战。单次点击力道小，要靠同阵营一起点、一起守。己方控制全部行政区就获胜。',
    sections: [
      {
        title: '开局',
        items: [
          '先用 Google 登录同步，再选台湾或中国。阵营选定后不能改。',
          '开局有军费 1,200、钢铁 850、粮饷 900、晶钻 240、加速卡 4 张、步兵 60、装甲 15。',
          '先点一块还没有占领者的己方土地，升级财政或补给站，让自己成为占领者。',
          '粮饷留给攻击。每次点击消耗 4 粮饷，并拿回 4 军费。',
          '加入或建立同阵营联盟，并跟队友约同一块前线。',
        ],
      },
      {
        title: '攻击',
        items: [
          '攻击是连续点击同一块敌方行政区。最多 8 次，用完后每 3 秒回复 1 次。',
          '开局每次大约造成 6 到 7 点伤害。一人打满 8 次，打不下一座完整前线。',
          '攻下该区额外获得 180 军费。',
          '收复原本属于己方的土地时，伤害乘 1.25。',
          '特战旅提高打击，并无视 25% 要塞减伤。隐身战机提高打击。铸造厂只计算自己占领的地。',
        ],
      },
      {
        title: '哪些地方打得到',
        items: [
          '陆上要先控制相邻行政区。',
          '海上目标必须靠海，己方也要有够近的港口。开局主要打海峡两岸与邻近沿海。',
          '台北、北京、南投、嘉义市和多数内陆不能直接从海上打。',
          '中国内陆一开始封锁。台湾阵营拿下相邻省份后，内陆才会开放。',
        ],
      },
      {
        title: '资源与建设',
        items: [
          '自己占领的己方土地拿 65% 产出，其他友方土地拿 14%。',
          '征召步兵 +20：120 军费、60 粮饷。编组装甲 +10：200 军费、140 钢铁。',
          '巩固防务花 25 粮饷，回复 20 控制度，之后等 8 秒。每有 1 个导弹连再加 4。控制度已满时不能巩固。',
          '驻守消耗步兵。每名步兵加 4 防御；有导弹连时乘 1.6。',
          '只有占领者能升级、加速或驻守。建设最高 5 级。要塞每升 1 级，控制度上限加 90。',
          '首都是台北、上海、北京、四川。起始建设是财政 2、铸造 2、补给站 1、要塞 2。其他地方四项都从 1 开始。',
          '被攻下后回到这些起始等级。只是被打、还没易主时，建设维持原样。',
        ],
      },
      {
        title: '两边怎么推',
        items: [
          '台湾阵营先守沿海，再集中点福建、浙江、广东。台北要先守住新北。金门、马祖、澎湖只能走海路。',
          '中国阵营从福建、浙江一带出海，集中点台湾西岸港口。北京、四川不能从海上直接打。',
          '前线被打穿时，先巩固控制度，再把步兵驻回失守边缘。',
        ],
      },
      {
        title: '联盟总攻',
        items: [
          '对可攻击的目标发起总攻后，有 180 秒集结。',
          '发起者投入战力，不扣粮饷。其他人响应要花 40 粮饷。',
          '集结结束后才能执行，执行再花 35 粮饷。总伤害是集结战力乘 1.45。',
          '攻下后，执行者取得该地，并获得 260 军费。',
        ],
      },
      {
        title: '精锐与传讯',
        items: [
          '两栖特战旅：120 晶钻、600 军费。神盾导弹连：110 晶钻、500 军费。隐身战机联队：180 晶钻、900 军费。',
          '付费充值尚未开放，晶钻只会减少。',
          '传讯每次最多 160 字。电脑版看「战场传讯」，手机底部看「传讯」。',
        ],
      },
    ],
  },
} as const;

export const GuidePanel: React.FC<GuidePanelProps> = ({ lang, onClose }) => {
  const copy = GUIDE[lang];

  return (
    <div className="fixed inset-0 z-[60] bg-[#070E18]/92 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-2xl h-[92vh] sm:h-auto sm:max-h-[86vh] bg-[#111B29] border border-slate-700/80 sm:rounded-2xl rounded-t-2xl flex flex-col overflow-hidden">
        <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-amber-400 shrink-0" />
            <h2 className="text-base font-semibold text-white truncate">{copy.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            {copy.close}
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-5">
          <p className="text-sm text-slate-300 leading-relaxed">{copy.lead}</p>
          {copy.sections.map((section) => (
            <section key={section.title} className="space-y-2">
              <h3 className="text-sm font-semibold text-amber-300">{section.title}</h3>
              <ul className="space-y-1.5">
                {section.items.map((item) => (
                  <li key={item} className="text-sm text-slate-300 leading-relaxed pl-3 border-l border-slate-700">
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};
