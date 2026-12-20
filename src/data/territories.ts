import { geoMercator } from 'd3-geo';
import type { AttackEligibility, Faction, TerritoryMeta, TerritoryState } from '../types/game';
import mapGeometries from './mapGeometries.json';

export const MAP_WIDTH = mapGeometries.width;
export const MAP_HEIGHT = mapGeometries.height;

const mapProjection = geoMercator()
  .center(mapGeometries.projection.center as [number, number])
  .scale(mapGeometries.projection.scale)
  .translate(mapGeometries.projection.translate as [number, number]);

export function lonLatToSvg(lon: number, lat: number): [number, number] {
  const projected = mapProjection([lon, lat]);
  if (!projected) return [MAP_WIDTH / 2, MAP_HEIGHT / 2];
  return [Math.round(projected[0] * 10) / 10, Math.round(projected[1] * 10) / 10];
}

export function polygonToPath(coords: [number, number][]): string {
  if (!coords.length) return '';
  return (
    coords
      .map(([lon, lat], idx) => {
        const [x, y] = lonLatToSvg(lon, lat);
        return `${idx === 0 ? 'M' : 'L'}${x},${y}`;
      })
      .join(' ') + ' Z'
  );
}

/**
 * 55 Administrative Regions across Taiwan (22 counties/cities + townships)
 * and Mainland China (33 provincial-level divisions: 16 coastal/core + 17 inland unlockable).
 */
export const TERRITORIES: TerritoryMeta[] = [
  // ==================== TAIWAN (22 COUNTIES / CITIES) ====================
  {
    id: 'tw_keelung',
    nameTw: '基隆市',
    nameCn: '基隆市',
    townshipsTw: ['仁愛區', '中正港區', '七堵區'],
    townshipsCn: ['仁爱区', '中正港区', '七堵区'],
    originalFaction: 'TW',
    tier: 'port',
    baseMaxHp: 220,
    baseGoldPerMin: 24,
    baseSteelPerMin: 18,
    baseSupplyPerMin: 20,
    center: [121.74, 25.13],
    polygon: [
      [121.66, 25.17],
      [121.78, 25.18],
      [121.82, 25.12],
      [121.75, 25.07],
      [121.67, 25.09],
    ],
  },
  {
    id: 'tw_new_taipei',
    nameTw: '新北市',
    nameCn: '新北市',
    townshipsTw: ['板橋區', '淡水區', '汐止區', '林口區'],
    townshipsCn: ['板桥区', '淡水区', '汐止区', '林口区'],
    originalFaction: 'TW',
    tier: 'hub',
    baseMaxHp: 320,
    baseGoldPerMin: 36,
    baseSteelPerMin: 28,
    baseSupplyPerMin: 26,
    center: [121.46, 24.92],
    polygon: [
      [121.35, 25.14],
      [121.55, 25.29],
      [121.66, 25.17],
      [121.82, 25.12],
      [121.99, 25.01],
      [121.80, 24.88],
      [121.55, 24.71],
      [121.32, 24.85],
      [121.28, 25.05],
    ],
  },
  {
    id: 'tw_taipei',
    nameTw: '臺北市',
    nameCn: '台北市',
    townshipsTw: ['信義區', '中正區', '內湖區', '士林區'],
    townshipsCn: ['信义区', '中正区', '内湖区', '士林区'],
    originalFaction: 'TW',
    tier: 'capital',
    baseMaxHp: 420,
    baseGoldPerMin: 55,
    baseSteelPerMin: 30,
    baseSupplyPerMin: 32,
    center: [121.55, 25.06],
    polygon: [
      [121.47, 25.16],
      [121.61, 25.18],
      [121.65, 25.05],
      [121.58, 24.97],
      [121.47, 25.02],
    ],
  },
  {
    id: 'tw_taoyuan',
    nameTw: '桃園市',
    nameCn: '桃园市',
    townshipsTw: ['中壢區', '大園航港', '蘆竹區', '龍潭區'],
    townshipsCn: ['中坜区', '大园航港', '芦竹区', '龙潭区'],
    originalFaction: 'TW',
    tier: 'port',
    baseMaxHp: 280,
    baseGoldPerMin: 34,
    baseSteelPerMin: 32,
    baseSupplyPerMin: 28,
    center: [121.23, 24.93],
    polygon: [
      [121.02, 25.04],
      [121.28, 25.12],
      [121.43, 24.95],
      [121.46, 24.68],
      [121.25, 24.70],
      [121.05, 24.87],
    ],
  },
  {
    id: 'tw_hsinchu_county',
    nameTw: '新竹縣',
    nameCn: '新竹县',
    townshipsTw: ['竹北市', '新豐鄉', '湖口鄉', '竹東鎮'],
    townshipsCn: ['竹北市', '新丰乡', '湖口乡', '竹东镇'],
    originalFaction: 'TW',
    tier: 'district',
    baseMaxHp: 210,
    baseGoldPerMin: 26,
    baseSteelPerMin: 24,
    baseSupplyPerMin: 20,
    center: [121.14, 24.67],
    polygon: [
      [120.98, 24.93],
      [121.25, 24.78],
      [121.38, 24.53],
      [121.14, 24.48],
      [120.99, 24.68],
    ],
  },
  {
    id: 'tw_hsinchu_city',
    nameTw: '新竹市',
    nameCn: '新竹市',
    townshipsTw: ['東區竹科', '北區南寮', '香山區'],
    townshipsCn: ['东区竹科', '北区南寮', '香山区'],
    originalFaction: 'TW',
    tier: 'hub',
    baseMaxHp: 250,
    baseGoldPerMin: 42,
    baseSteelPerMin: 28,
    baseSupplyPerMin: 18,
    center: [120.95, 24.80],
    polygon: [
      [120.88, 24.86],
      [121.02, 24.86],
      [121.02, 24.73],
      [120.89, 24.74],
    ],
  },
  {
    id: 'tw_miaoli',
    nameTw: '苗栗縣',
    nameCn: '苗栗县',
    townshipsTw: ['竹南鎮', '頭份市', '苗栗市', '通霄鎮'],
    townshipsCn: ['竹南镇', '头份市', '苗栗市', '通霄镇'],
    originalFaction: 'TW',
    tier: 'district',
    baseMaxHp: 200,
    baseGoldPerMin: 20,
    baseSteelPerMin: 22,
    baseSupplyPerMin: 22,
    center: [120.86, 24.49],
    polygon: [
      [120.66, 24.67],
      [120.99, 24.71],
      [121.22, 24.45],
      [120.98, 24.30],
      [120.62, 24.38],
    ],
  },
  {
    id: 'tw_taichung',
    nameTw: '臺中市',
    nameCn: '台中市',
    townshipsTw: ['西屯區', '清水港區', '豐原區', '沙鹿區'],
    townshipsCn: ['西屯区', '清水港区', '丰原区', '沙鹿区'],
    originalFaction: 'TW',
    tier: 'hub',
    baseMaxHp: 330,
    baseGoldPerMin: 40,
    baseSteelPerMin: 36,
    baseSupplyPerMin: 30,
    center: [120.78, 24.19],
    polygon: [
      [120.48, 24.36],
      [120.98, 24.34],
      [121.38, 24.38],
      [121.26, 24.11],
      [120.74, 24.02],
      [120.47, 24.14],
    ],
  },
  {
    id: 'tw_changhua',
    nameTw: '彰化縣',
    nameCn: '彰化县',
    townshipsTw: ['鹿港鎮', '彰化市', '員林市', '二林鎮'],
    townshipsCn: ['鹿港镇', '彰化市', '员林市', '二林镇'],
    originalFaction: 'TW',
    tier: 'district',
    baseMaxHp: 210,
    baseGoldPerMin: 24,
    baseSteelPerMin: 22,
    baseSupplyPerMin: 28,
    center: [120.46, 23.97],
    polygon: [
      [120.42, 24.16],
      [120.66, 24.06],
      [120.64, 23.81],
      [120.28, 23.83],
      [120.32, 24.04],
    ],
  },
  {
    id: 'tw_nantou',
    nameTw: '南投縣',
    nameCn: '南投县',
    townshipsTw: ['埔里鎮', '草屯鎮', '南投市', '信義鄉'],
    townshipsCn: ['埔里镇', '草屯镇', '南投市', '信义乡'],
    originalFaction: 'TW',
    tier: 'district',
    baseMaxHp: 230,
    baseGoldPerMin: 18,
    baseSteelPerMin: 24,
    baseSupplyPerMin: 26,
    center: [120.92, 23.83],
    polygon: [
      [120.66, 24.04],
      [121.24, 24.12],
      [121.22, 23.62],
      [120.92, 23.47],
      [120.64, 23.76],
    ],
  },
  {
    id: 'tw_yunlin',
    nameTw: '雲林縣',
    nameCn: '云林县',
    townshipsTw: ['斗六市', '麥寮港區', '虎尾鎮', '北港鎮'],
    townshipsCn: ['斗六市', '麦寮港区', '虎尾镇', '北港镇'],
    originalFaction: 'TW',
    tier: 'district',
    baseMaxHp: 200,
    baseGoldPerMin: 22,
    baseSteelPerMin: 24,
    baseSupplyPerMin: 32,
    center: [120.38, 23.68],
    polygon: [
      [120.20, 23.83],
      [120.65, 23.81],
      [120.67, 23.56],
      [120.15, 23.54],
    ],
  },
  {
    id: 'tw_chiayi_county',
    nameTw: '嘉義縣',
    nameCn: '嘉義县',
    townshipsTw: ['布袋港', '太保市', '民雄鄉', '阿里山'],
    townshipsCn: ['布袋港', '太保市', '民雄乡', '阿里山'],
    originalFaction: 'TW',
    tier: 'district',
    baseMaxHp: 200,
    baseGoldPerMin: 20,
    baseSteelPerMin: 18,
    baseSupplyPerMin: 28,
    center: [120.52, 23.43],
    polygon: [
      [120.14, 23.54],
      [120.68, 23.56],
      [120.92, 23.47],
      [120.84, 23.25],
      [120.15, 23.30],
    ],
  },
  {
    id: 'tw_chiayi_city',
    nameTw: '嘉義市',
    nameCn: '嘉义市',
    townshipsTw: ['東區', '西區'],
    townshipsCn: ['东区', '西区'],
    originalFaction: 'TW',
    tier: 'district',
    baseMaxHp: 190,
    baseGoldPerMin: 24,
    baseSteelPerMin: 16,
    baseSupplyPerMin: 20,
    center: [120.45, 23.48],
    polygon: [
      [120.39, 23.52],
      [120.51, 23.52],
      [120.51, 23.44],
      [120.39, 23.44],
    ],
  },
  {
    id: 'tw_tainan',
    nameTw: '臺南市',
    nameCn: '台南市',
    townshipsTw: ['安平區', '善化南科', '新營區', '歸仁區'],
    townshipsCn: ['安平区', '善化南科', '新营区', '归仁区'],
    originalFaction: 'TW',
    tier: 'hub',
    baseMaxHp: 290,
    baseGoldPerMin: 36,
    baseSteelPerMin: 26,
    baseSupplyPerMin: 30,
    center: [120.28, 23.12],
    polygon: [
      [120.06, 23.30],
      [120.58, 23.29],
      [120.56, 22.92],
      [120.17, 22.90],
      [120.04, 23.08],
    ],
  },
  {
    id: 'tw_kaohsiung',
    nameTw: '高雄市',
    nameCn: '高雄市',
    townshipsTw: ['左營軍港', '前鎮港區', '岡山區', '鳳山區'],
    townshipsCn: ['左营军港', '前镇港区', '冈山区', '凤山区'],
    originalFaction: 'TW',
    tier: 'port',
    baseMaxHp: 350,
    baseGoldPerMin: 42,
    baseSteelPerMin: 40,
    baseSupplyPerMin: 32,
    center: [120.48, 22.78],
    polygon: [
      [120.18, 22.91],
      [120.57, 22.93],
      [120.92, 23.34],
      [121.02, 23.16],
      [120.73, 22.84],
      [120.43, 22.49],
      [120.24, 22.62],
    ],
  },
  {
    id: 'tw_pingtung',
    nameTw: '屏東縣',
    nameCn: '屏东县',
    townshipsTw: ['屏東市', '東港鎮', '恆春鎮', '枋寮鄉'],
    townshipsCn: ['屏东市', '东港镇', '恒春镇', '枋寮乡'],
    originalFaction: 'TW',
    tier: 'port',
    baseMaxHp: 240,
    baseGoldPerMin: 22,
    baseSteelPerMin: 20,
    baseSupplyPerMin: 30,
    center: [120.64, 22.44],
    polygon: [
      [120.43, 22.82],
      [120.75, 22.84],
      [120.89, 22.26],
      [120.84, 21.91],
      [120.70, 21.92],
      [120.58, 22.28],
      [120.41, 22.50],
    ],
  },
  {
    id: 'tw_yilan',
    nameTw: '宜蘭縣',
    nameCn: '宜兰县',
    townshipsTw: ['蘇澳軍港', '羅東鎮', '宜蘭市', '頭城鎮'],
    townshipsCn: ['苏澳军港', '罗东镇', '宜兰市', '头城镇'],
    originalFaction: 'TW',
    tier: 'port',
    baseMaxHp: 230,
    baseGoldPerMin: 22,
    baseSteelPerMin: 22,
    baseSupplyPerMin: 26,
    center: [121.66, 24.64],
    polygon: [
      [121.55, 24.71],
      [121.84, 24.94],
      [121.88, 24.55],
      [121.74, 24.33],
      [121.35, 24.38],
      [121.39, 24.62],
    ],
  },
  {
    id: 'tw_hualien',
    nameTw: '花蓮縣',
    nameCn: '花莲县',
    townshipsTw: ['花蓮市', '新城空軍基地', '玉里鎮', '瑞穗鄉'],
    townshipsCn: ['花莲市', '新城空军基地', '玉里镇', '瑞穗乡'],
    originalFaction: 'TW',
    tier: 'hub',
    baseMaxHp: 260,
    baseGoldPerMin: 24,
    baseSteelPerMin: 30,
    baseSupplyPerMin: 24,
    center: [121.38, 23.78],
    polygon: [
      [121.25, 24.35],
      [121.72, 24.33],
      [121.62, 23.95],
      [121.48, 23.22],
      [121.18, 23.16],
      [121.02, 23.48],
      [121.22, 24.08],
    ],
  },
  {
    id: 'tw_taitung',
    nameTw: '臺東縣',
    nameCn: '台东县',
    townshipsTw: ['臺東市', '成功鎮', '太麻里鄉', '關山鎮'],
    townshipsCn: ['台东市', '成功镇', '太麻里乡', '关山镇'],
    originalFaction: 'TW',
    tier: 'district',
    baseMaxHp: 220,
    baseGoldPerMin: 20,
    baseSteelPerMin: 20,
    baseSupplyPerMin: 24,
    center: [121.08, 22.84],
    polygon: [
      [121.02, 23.32],
      [121.46, 23.26],
      [121.32, 22.85],
      [120.92, 22.30],
      [120.76, 22.58],
      [120.86, 23.02],
    ],
  },
  {
    id: 'tw_penghu',
    nameTw: '澎湖縣',
    nameCn: '澎湖县',
    townshipsTw: ['馬公市', '西嶼鄉', '白沙鄉', '湖西鄉'],
    townshipsCn: ['马公市', '西屿乡', '白沙乡', '湖西乡'],
    originalFaction: 'TW',
    tier: 'port',
    baseMaxHp: 240,
    baseGoldPerMin: 26,
    baseSteelPerMin: 22,
    baseSupplyPerMin: 24,
    center: [119.58, 23.56],
    polygon: [
      [119.38, 23.72],
      [119.72, 23.74],
      [119.76, 23.42],
      [119.42, 23.36],
    ],
  },
  {
    id: 'tw_kinmen',
    nameTw: '金門縣',
    nameCn: '金门县',
    townshipsTw: ['金城鎮', '金湖鎮', '烈嶼鄉', '金沙鎮'],
    townshipsCn: ['金城镇', '金湖镇', '烈屿乡', '金沙镇'],
    originalFaction: 'TW',
    tier: 'port',
    baseMaxHp: 250,
    baseGoldPerMin: 28,
    baseSteelPerMin: 24,
    baseSupplyPerMin: 22,
    center: [118.42, 24.44],
    polygon: [
      [118.24, 24.53],
      [118.58, 24.55],
      [118.60, 24.33],
      [118.26, 24.33],
    ],
  },
  {
    id: 'tw_matsu',
    nameTw: '連江縣 (馬祖)',
    nameCn: '连江县 (马祖)',
    townshipsTw: ['南竿鄉', '北竿鄉', '東引鄉', '莒光鄉'],
    townshipsCn: ['南竿乡', '北竿乡', '东引乡', '莒光乡'],
    originalFaction: 'TW',
    tier: 'port',
    baseMaxHp: 210,
    baseGoldPerMin: 22,
    baseSteelPerMin: 20,
    baseSupplyPerMin: 20,
    center: [120.05, 26.15],
    polygon: [
      [119.86, 26.28],
      [120.22, 26.28],
      [120.22, 25.98],
      [119.86, 25.98],
    ],
  },

  // ==================== CHINA (16 ACTIVE COASTAL & CORE PROVINCES / MUNICIPALITIES / SARS) ====================
  {
    id: 'cn_fujian',
    nameTw: '福建省',
    nameCn: '福建省',
    townshipsTw: ['福州市', '廈門市', '泉州市', '漳州市', '寧德市'],
    townshipsCn: ['福州市', '厦门市', '泉州市', '漳州市', '宁德市'],
    originalFaction: 'CN',
    tier: 'port',
    baseMaxHp: 380,
    baseGoldPerMin: 44,
    baseSteelPerMin: 38,
    baseSupplyPerMin: 36,
    center: [118.1, 26.0],
    polygon: [],
  },
  {
    id: 'cn_guangdong',
    nameTw: '廣東省',
    nameCn: '广东省',
    townshipsTw: ['廣州市', '深圳市', '汕頭市', '湛江軍港', '珠海市'],
    townshipsCn: ['广州市', '深圳市', '汕头市', '湛江军港', '珠海市'],
    originalFaction: 'CN',
    tier: 'hub',
    baseMaxHp: 420,
    baseGoldPerMin: 56,
    baseSteelPerMin: 42,
    baseSupplyPerMin: 38,
    center: [113.4, 23.4],
    polygon: [],
  },
  {
    id: 'cn_hongkong',
    nameTw: '香港特區',
    nameCn: '香港特区',
    townshipsTw: ['中環', '九龍', '維多利亞港', '大嶼山'],
    townshipsCn: ['中环', '九龙', '维多利亚港', '大屿山'],
    originalFaction: 'CN',
    tier: 'port',
    baseMaxHp: 300,
    baseGoldPerMin: 50,
    baseSteelPerMin: 24,
    baseSupplyPerMin: 22,
    center: [114.18, 22.28],
    polygon: [],
  },
  {
    id: 'cn_macau',
    nameTw: '澳門特區',
    nameCn: '澳门特区',
    townshipsTw: ['澳門半島', '氹仔', '路環'],
    townshipsCn: ['澳门半岛', '氹仔', '路环'],
    originalFaction: 'CN',
    tier: 'port',
    baseMaxHp: 210,
    baseGoldPerMin: 38,
    baseSteelPerMin: 18,
    baseSupplyPerMin: 18,
    center: [113.52, 22.15],
    polygon: [],
  },
  {
    id: 'cn_hainan',
    nameTw: '海南省',
    nameCn: '海南省',
    townshipsTw: ['海口市', '三亞軍港', '文昌航天港', '瓊海市'],
    townshipsCn: ['海口市', '三亚军港', '文昌航天港', '琼海市'],
    originalFaction: 'CN',
    tier: 'port',
    baseMaxHp: 280,
    baseGoldPerMin: 28,
    baseSteelPerMin: 26,
    baseSupplyPerMin: 28,
    center: [109.85, 19.22],
    polygon: [],
  },
  {
    id: 'cn_zhejiang',
    nameTw: '浙江省',
    nameCn: '浙江省',
    townshipsTw: ['杭州市', '寧波舟山港', '溫州市', '台州市'],
    townshipsCn: ['杭州市', '宁波舟山港', '温州市', '台州市'],
    originalFaction: 'CN',
    tier: 'port',
    baseMaxHp: 360,
    baseGoldPerMin: 48,
    baseSteelPerMin: 36,
    baseSupplyPerMin: 32,
    center: [120.1, 29.1],
    polygon: [],
  },
  {
    id: 'cn_shanghai',
    nameTw: '上海市',
    nameCn: '上海市',
    townshipsTw: ['浦東新區', '黃浦區', '洋山深水港', '崇明島'],
    townshipsCn: ['浦东新区', '黄浦区', '洋山深水港', '崇明岛'],
    originalFaction: 'CN',
    tier: 'capital',
    baseMaxHp: 420,
    baseGoldPerMin: 58,
    baseSteelPerMin: 38,
    baseSupplyPerMin: 30,
    center: [121.48, 31.22],
    polygon: [],
  },
  {
    id: 'cn_jiangsu',
    nameTw: '江蘇省',
    nameCn: '江苏省',
    townshipsTw: ['南京市', '蘇州市', '無錫市', '連雲港'],
    townshipsCn: ['南京市', '苏州市', '无锡市', '连云港'],
    originalFaction: 'CN',
    tier: 'hub',
    baseMaxHp: 360,
    baseGoldPerMin: 46,
    baseSteelPerMin: 38,
    baseSupplyPerMin: 34,
    center: [119.4, 33.0],
    polygon: [],
  },
  {
    id: 'cn_jiangxi',
    nameTw: '江西省',
    nameCn: '江西省',
    townshipsTw: ['南昌市', '贛州市', '九江市', '景德鎮'],
    townshipsCn: ['南昌市', '赣州市', '九江市', '景德镇'],
    originalFaction: 'CN',
    tier: 'district',
    baseMaxHp: 280,
    baseGoldPerMin: 26,
    baseSteelPerMin: 32,
    baseSupplyPerMin: 34,
    center: [115.85, 27.38],
    polygon: [],
  },
  {
    id: 'cn_anhui',
    nameTw: '安徽省',
    nameCn: '安徽省',
    townshipsTw: ['合肥市', '蕪湖市', '蚌埠市', '黃山市'],
    townshipsCn: ['合肥市', '芜湖市', '蚌埠市', '黄山市'],
    originalFaction: 'CN',
    tier: 'district',
    baseMaxHp: 280,
    baseGoldPerMin: 28,
    baseSteelPerMin: 34,
    baseSupplyPerMin: 34,
    center: [117.15, 32.02],
    polygon: [],
  },
  {
    id: 'cn_hunan',
    nameTw: '湖南省',
    nameCn: '湖南省',
    townshipsTw: ['長沙市', '岳陽市', '衡陽市', '株洲市'],
    townshipsCn: ['长沙市', '岳阳市', '衡阳市', '株洲市'],
    originalFaction: 'CN',
    tier: 'hub',
    baseMaxHp: 300,
    baseGoldPerMin: 30,
    baseSteelPerMin: 34,
    baseSupplyPerMin: 36,
    center: [111.75, 27.45],
    polygon: [],
  },
  {
    id: 'cn_hubei',
    nameTw: '湖北省',
    nameCn: '湖北省',
    townshipsTw: ['武漢市', '宜昌市', '襄陽市', '荊州市'],
    townshipsCn: ['武汉市', '宜昌市', '襄阳市', '荆州市'],
    originalFaction: 'CN',
    tier: 'hub',
    baseMaxHp: 320,
    baseGoldPerMin: 34,
    baseSteelPerMin: 38,
    baseSupplyPerMin: 34,
    center: [112.45, 31.18],
    polygon: [],
  },
  {
    id: 'cn_shandong',
    nameTw: '山東省',
    nameCn: '山东省',
    townshipsTw: ['青島軍港', '濟南市', '煙台市', '威海市'],
    townshipsCn: ['青岛军港', '济南市', '烟台市', '威海市'],
    originalFaction: 'CN',
    tier: 'port',
    baseMaxHp: 350,
    baseGoldPerMin: 38,
    baseSteelPerMin: 42,
    baseSupplyPerMin: 36,
    center: [118.45, 36.45],
    polygon: [],
  },
  {
    id: 'cn_hebei',
    nameTw: '河北省',
    nameCn: '河北省',
    townshipsTw: ['石家莊市', '唐山港', '秦皇島', '雄安新區'],
    townshipsCn: ['石家庄市', '唐山港', '秦皇岛', '雄安新区'],
    originalFaction: 'CN',
    tier: 'hub',
    baseMaxHp: 330,
    baseGoldPerMin: 32,
    baseSteelPerMin: 46,
    baseSupplyPerMin: 36,
    center: [115.5, 38.6],
    polygon: [],
  },
  {
    id: 'cn_tianjin',
    nameTw: '天津市',
    nameCn: '天津市',
    townshipsTw: ['濱海新區', '天津港', '和平區', '塘沽區'],
    townshipsCn: ['滨海新区', '天津港', '和平区', '塘沽区'],
    originalFaction: 'CN',
    tier: 'port',
    baseMaxHp: 310,
    baseGoldPerMin: 40,
    baseSteelPerMin: 36,
    baseSupplyPerMin: 28,
    center: [117.35, 39.2],
    polygon: [],
  },
  {
    id: 'cn_beijing',
    nameTw: '北京市',
    nameCn: '北京市',
    townshipsTw: ['東城區', '西城區', '朝陽區', '海淀區'],
    townshipsCn: ['东城区', '西城区', '朝阳区', '海淀区'],
    originalFaction: 'CN',
    tier: 'capital',
    baseMaxHp: 460,
    baseGoldPerMin: 60,
    baseSteelPerMin: 42,
    baseSupplyPerMin: 36,
    center: [116.4, 40.1],
    polygon: [],
  },

  // ==================== CHINA INLAND FRONTLINE-UNLOCKABLE PROVINCES (17) ====================
  {
    id: 'cn_guangxi',
    nameTw: '廣西自治區',
    nameCn: '广西自治区',
    townshipsTw: ['南寧市', '桂林市', '北海港', '柳州市'],
    townshipsCn: ['南宁市', '桂林市', '北海港', '柳州市'],
    originalFaction: 'CN',
    tier: 'hub',
    baseMaxHp: 280,
    baseGoldPerMin: 26,
    baseSteelPerMin: 28,
    baseSupplyPerMin: 34,
    center: [108.3, 23.8],
    polygon: [],
    inlandLocked: true,
    neighbors: ['cn_guangdong', 'cn_hunan', 'cn_guizhou', 'cn_yunnan'],
  },
  {
    id: 'cn_guizhou',
    nameTw: '貴州省',
    nameCn: '贵州省',
    townshipsTw: ['貴陽市', '遵義市', '六盤水', '安順市'],
    townshipsCn: ['贵阳市', '遵义市', '六盘水', '安顺市'],
    originalFaction: 'CN',
    tier: 'district',
    baseMaxHp: 260,
    baseGoldPerMin: 22,
    baseSteelPerMin: 30,
    baseSupplyPerMin: 28,
    center: [106.7, 26.8],
    polygon: [],
    inlandLocked: true,
    neighbors: ['cn_hunan', 'cn_guangxi', 'cn_chongqing', 'cn_sichuan', 'cn_yunnan'],
  },
  {
    id: 'cn_yunnan',
    nameTw: '雲南省',
    nameCn: '云南省',
    townshipsTw: ['昆明市', '大理市', '曲靖市', '麗江市'],
    townshipsCn: ['昆明市', '大理市', '曲靖市', '丽江市'],
    originalFaction: 'CN',
    tier: 'hub',
    baseMaxHp: 280,
    baseGoldPerMin: 24,
    baseSteelPerMin: 28,
    baseSupplyPerMin: 32,
    center: [101.5, 25.0],
    polygon: [],
    inlandLocked: true,
    neighbors: ['cn_guangxi', 'cn_guizhou', 'cn_sichuan', 'cn_xizang'],
  },
  {
    id: 'cn_chongqing',
    nameTw: '重慶市',
    nameCn: '重庆市',
    townshipsTw: ['渝中區', '萬州區', '涪陵區', '江北區'],
    townshipsCn: ['渝中区', '万州区', '涪陵区', '江北区'],
    originalFaction: 'CN',
    tier: 'hub',
    baseMaxHp: 320,
    baseGoldPerMin: 38,
    baseSteelPerMin: 36,
    baseSupplyPerMin: 32,
    center: [107.7, 30.0],
    polygon: [],
    inlandLocked: true,
    neighbors: ['cn_hubei', 'cn_hunan', 'cn_guizhou', 'cn_sichuan', 'cn_shaanxi'],
  },
  {
    id: 'cn_sichuan',
    nameTw: '四川省',
    nameCn: '四川省',
    townshipsTw: ['成都市', '綿陽市', '宜賓市', '西昌基地'],
    townshipsCn: ['成都市', '绵阳市', '宜宾市', '西昌基地'],
    originalFaction: 'CN',
    tier: 'capital',
    baseMaxHp: 360,
    baseGoldPerMin: 40,
    baseSteelPerMin: 42,
    baseSupplyPerMin: 40,
    center: [102.9, 30.6],
    polygon: [],
    inlandLocked: true,
    neighbors: ['cn_chongqing', 'cn_guizhou', 'cn_yunnan', 'cn_shaanxi', 'cn_gansu', 'cn_qinghai', 'cn_xizang'],
  },
  {
    id: 'cn_henan',
    nameTw: '河南省',
    nameCn: '河南省',
    townshipsTw: ['鄭州市', '洛陽市', '開封市', '南陽市'],
    townshipsCn: ['郑州市', '洛阳市', '开封市', '南阳市'],
    originalFaction: 'CN',
    tier: 'hub',
    baseMaxHp: 310,
    baseGoldPerMin: 32,
    baseSteelPerMin: 34,
    baseSupplyPerMin: 42,
    center: [113.6, 33.9],
    polygon: [],
    inlandLocked: true,
    neighbors: ['cn_hebei', 'cn_shandong', 'cn_anhui', 'cn_hubei', 'cn_shanxi', 'cn_shaanxi'],
  },
  {
    id: 'cn_shanxi',
    nameTw: '山西省',
    nameCn: '山西省',
    townshipsTw: ['太原市', '大同市', '運城市', '長治市'],
    townshipsCn: ['太原市', '大同市', '运城市', '长治市'],
    originalFaction: 'CN',
    tier: 'district',
    baseMaxHp: 280,
    baseGoldPerMin: 26,
    baseSteelPerMin: 44,
    baseSupplyPerMin: 26,
    center: [112.3, 37.6],
    polygon: [],
    inlandLocked: true,
    neighbors: ['cn_hebei', 'cn_henan', 'cn_shaanxi', 'cn_neimenggu'],
  },
  {
    id: 'cn_shaanxi',
    nameTw: '陝西省',
    nameCn: '陕西省',
    townshipsTw: ['西安市', '寶雞市', '延安市', '咸陽市'],
    townshipsCn: ['西安市', '宝鸡市', '延安市', '咸阳市'],
    originalFaction: 'CN',
    tier: 'hub',
    baseMaxHp: 320,
    baseGoldPerMin: 34,
    baseSteelPerMin: 38,
    baseSupplyPerMin: 32,
    center: [108.9, 35.2],
    polygon: [],
    inlandLocked: true,
    neighbors: ['cn_hubei', 'cn_henan', 'cn_shanxi', 'cn_chongqing', 'cn_sichuan', 'cn_gansu', 'cn_ningxia', 'cn_neimenggu'],
  },
  {
    id: 'cn_liaoning',
    nameTw: '遼寧省',
    nameCn: '辽宁省',
    townshipsTw: ['瀋陽市', '大連軍港', '鞍山鋼鐵', '錦州市'],
    townshipsCn: ['沈阳市', '大连军港', '鞍山钢铁', '锦州市'],
    originalFaction: 'CN',
    tier: 'port',
    baseMaxHp: 340,
    baseGoldPerMin: 34,
    baseSteelPerMin: 46,
    baseSupplyPerMin: 32,
    center: [122.6, 41.3],
    polygon: [],
    inlandLocked: true,
    neighbors: ['cn_hebei', 'cn_neimenggu', 'cn_jilin'],
  },
  {
    id: 'cn_jilin',
    nameTw: '吉林省',
    nameCn: '吉林省',
    townshipsTw: ['長春市', '吉林市', '延邊州', '四平市'],
    townshipsCn: ['长春市', '吉林市', '延边州', '四平市'],
    originalFaction: 'CN',
    tier: 'district',
    baseMaxHp: 280,
    baseGoldPerMin: 26,
    baseSteelPerMin: 36,
    baseSupplyPerMin: 36,
    center: [126.2, 43.7],
    polygon: [],
    inlandLocked: true,
    neighbors: ['cn_liaoning', 'cn_neimenggu', 'cn_heilongjiang'],
  },
  {
    id: 'cn_heilongjiang',
    nameTw: '黑龍江省',
    nameCn: '黑龙江省',
    townshipsTw: ['哈爾濱市', '大慶油田', '齊齊哈爾', '牡丹江'],
    townshipsCn: ['哈尔滨市', '大庆油田', '齐齐哈尔', '牡丹江'],
    originalFaction: 'CN',
    tier: 'hub',
    baseMaxHp: 300,
    baseGoldPerMin: 30,
    baseSteelPerMin: 38,
    baseSupplyPerMin: 44,
    center: [127.8, 47.8],
    polygon: [],
    inlandLocked: true,
    neighbors: ['cn_jilin', 'cn_neimenggu'],
  },
  {
    id: 'cn_neimenggu',
    nameTw: '內蒙古自治區',
    nameCn: '内蒙古自治区',
    townshipsTw: ['呼和浩特', '包頭重工', '鄂爾多斯', '呼倫貝爾'],
    townshipsCn: ['呼和浩特', '包头重工', '鄂尔多斯', '呼伦贝尔'],
    originalFaction: 'CN',
    tier: 'hub',
    baseMaxHp: 310,
    baseGoldPerMin: 28,
    baseSteelPerMin: 44,
    baseSupplyPerMin: 34,
    center: [113.5, 43.2],
    polygon: [],
    inlandLocked: true,
    neighbors: ['cn_hebei', 'cn_liaoning', 'cn_jilin', 'cn_heilongjiang', 'cn_shanxi', 'cn_shaanxi', 'cn_ningxia', 'cn_gansu'],
  },
  {
    id: 'cn_ningxia',
    nameTw: '寧夏自治區',
    nameCn: '宁夏自治区',
    townshipsTw: ['銀川市', '石嘴山', '吳忠市', '中衛市'],
    townshipsCn: ['银川市', '石嘴山', '吴忠市', '中卫市'],
    originalFaction: 'CN',
    tier: 'district',
    baseMaxHp: 240,
    baseGoldPerMin: 22,
    baseSteelPerMin: 28,
    baseSupplyPerMin: 26,
    center: [106.2, 37.3],
    polygon: [],
    inlandLocked: true,
    neighbors: ['cn_shaanxi', 'cn_neimenggu', 'cn_gansu'],
  },
  {
    id: 'cn_gansu',
    nameTw: '甘肅省',
    nameCn: '甘肃省',
    townshipsTw: ['蘭州市', '酒泉基地', '天水市', '敦煌市'],
    townshipsCn: ['兰州市', '酒泉基地', '天水市', '敦煌市'],
    originalFaction: 'CN',
    tier: 'hub',
    baseMaxHp: 290,
    baseGoldPerMin: 24,
    baseSteelPerMin: 36,
    baseSupplyPerMin: 28,
    center: [103.8, 36.2],
    polygon: [],
    inlandLocked: true,
    neighbors: ['cn_shaanxi', 'cn_sichuan', 'cn_ningxia', 'cn_neimenggu', 'cn_qinghai', 'cn_xinjiang'],
  },
  {
    id: 'cn_qinghai',
    nameTw: '青海省',
    nameCn: '青海省',
    townshipsTw: ['西寧市', '格爾木', '海東市', '玉樹州'],
    townshipsCn: ['西宁市', '格尔木', '海东市', '玉树州'],
    originalFaction: 'CN',
    tier: 'district',
    baseMaxHp: 270,
    baseGoldPerMin: 22,
    baseSteelPerMin: 34,
    baseSupplyPerMin: 24,
    center: [96.2, 35.4],
    polygon: [],
    inlandLocked: true,
    neighbors: ['cn_sichuan', 'cn_gansu', 'cn_xizang', 'cn_xinjiang'],
  },
  {
    id: 'cn_xizang',
    nameTw: '西藏自治區',
    nameCn: '西藏自治区',
    townshipsTw: ['拉薩市', '日喀則', '林芝市', '昌都市'],
    townshipsCn: ['拉萨市', '日喀则', '林芝市', '昌都市'],
    originalFaction: 'CN',
    tier: 'hub',
    baseMaxHp: 300,
    baseGoldPerMin: 24,
    baseSteelPerMin: 30,
    baseSupplyPerMin: 24,
    center: [88.8, 31.5],
    polygon: [],
    inlandLocked: true,
    neighbors: ['cn_sichuan', 'cn_yunnan', 'cn_qinghai', 'cn_xinjiang'],
  },
  {
    id: 'cn_xinjiang',
    nameTw: '新疆自治區',
    nameCn: '新疆自治区',
    townshipsTw: ['烏魯木齊', '喀什市', '克拉瑪依', '吐魯番'],
    townshipsCn: ['乌鲁木齐', '喀什市', '克拉玛依', '吐鲁番'],
    originalFaction: 'CN',
    tier: 'hub',
    baseMaxHp: 340,
    baseGoldPerMin: 32,
    baseSteelPerMin: 44,
    baseSupplyPerMin: 30,
    center: [85.2, 41.2],
    polygon: [],
    inlandLocked: true,
    neighbors: ['cn_gansu', 'cn_qinghai', 'cn_xizang'],
  },
];

export const TERRITORY_META_MAP: Record<string, TerritoryMeta> = Object.fromEntries(
  TERRITORIES.map((item) => [item.id, item])
);

/**
 * Landlocked regions (no direct ocean coastline / naval port).
 * Cannot launch or receive direct cross-strait amphibious attacks;
 * must be reached or counterattacked overland via adjacent territories.
 */
const LANDLOCKED_TERRITORY_IDS = new Set<string>([
  // Taiwan landlocked counties/cities
  'tw_taipei',
  'tw_nantou',
  'tw_chiayi_city',
  // China active eastern/central landlocked provinces & capital
  'cn_beijing',
  'cn_jiangxi',
  'cn_anhui',
  'cn_hunan',
  'cn_hubei',
  // China deep inland provinces (all except coastal Guangxi & Liaoning)
  'cn_guizhou',
  'cn_yunnan',
  'cn_chongqing',
  'cn_sichuan',
  'cn_henan',
  'cn_shanxi',
  'cn_shaanxi',
  'cn_jilin',
  'cn_heilongjiang',
  'cn_neimenggu',
  'cn_ningxia',
  'cn_gansu',
  'cn_qinghai',
  'cn_xizang',
  'cn_xinjiang',
]);

export function isCoastalTerritory(id: string): boolean {
  return !!TERRITORY_META_MAP[id] && !LANDLOCKED_TERRITORY_IDS.has(id);
}

/**
 * Undirected land border edges across Taiwan (22) and Mainland China (33 provinces).
 * Combined symmetrically with inland province `neighbors` to form TERRITORY_ADJACENCY.
 */
const CORE_LAND_EDGES: [string, string][] = [
  // Taiwan mainland counties/cities (islands Penghu, Kinmen, Matsu have sea access only)
  ['tw_keelung', 'tw_new_taipei'],
  ['tw_taipei', 'tw_new_taipei'],
  ['tw_new_taipei', 'tw_taoyuan'],
  ['tw_new_taipei', 'tw_yilan'],
  ['tw_taoyuan', 'tw_hsinchu_county'],
  ['tw_taoyuan', 'tw_yilan'],
  ['tw_hsinchu_county', 'tw_hsinchu_city'],
  ['tw_hsinchu_county', 'tw_miaoli'],
  ['tw_hsinchu_county', 'tw_taichung'],
  ['tw_hsinchu_county', 'tw_yilan'],
  ['tw_hsinchu_city', 'tw_miaoli'],
  ['tw_miaoli', 'tw_taichung'],
  ['tw_taichung', 'tw_yilan'],
  ['tw_taichung', 'tw_hualien'],
  ['tw_taichung', 'tw_nantou'],
  ['tw_taichung', 'tw_changhua'],
  ['tw_changhua', 'tw_nantou'],
  ['tw_changhua', 'tw_yunlin'],
  ['tw_nantou', 'tw_yunlin'],
  ['tw_nantou', 'tw_chiayi_county'],
  ['tw_nantou', 'tw_kaohsiung'],
  ['tw_nantou', 'tw_hualien'],
  ['tw_yunlin', 'tw_chiayi_county'],
  ['tw_chiayi_county', 'tw_chiayi_city'],
  ['tw_chiayi_county', 'tw_tainan'],
  ['tw_chiayi_county', 'tw_kaohsiung'],
  ['tw_tainan', 'tw_kaohsiung'],
  ['tw_kaohsiung', 'tw_hualien'],
  ['tw_kaohsiung', 'tw_taitung'],
  ['tw_kaohsiung', 'tw_pingtung'],
  ['tw_pingtung', 'tw_taitung'],
  ['tw_yilan', 'tw_hualien'],
  ['tw_hualien', 'tw_taitung'],

  // China provincial-level land borders (Hainan is an island across Qiongzhou Strait)
  ['cn_fujian', 'cn_zhejiang'],
  ['cn_fujian', 'cn_jiangxi'],
  ['cn_fujian', 'cn_guangdong'],
  ['cn_guangdong', 'cn_jiangxi'],
  ['cn_guangdong', 'cn_hunan'],
  ['cn_guangdong', 'cn_guangxi'],
  ['cn_guangdong', 'cn_hongkong'],
  ['cn_guangdong', 'cn_macau'],
  ['cn_zhejiang', 'cn_shanghai'],
  ['cn_zhejiang', 'cn_jiangsu'],
  ['cn_zhejiang', 'cn_anhui'],
  ['cn_zhejiang', 'cn_jiangxi'],
  ['cn_shanghai', 'cn_jiangsu'],
  ['cn_jiangsu', 'cn_shandong'],
  ['cn_jiangsu', 'cn_anhui'],
  ['cn_jiangxi', 'cn_anhui'],
  ['cn_jiangxi', 'cn_hubei'],
  ['cn_jiangxi', 'cn_hunan'],
  ['cn_anhui', 'cn_shandong'],
  ['cn_anhui', 'cn_hubei'],
  ['cn_hunan', 'cn_hubei'],
  ['cn_shandong', 'cn_hebei'],
  ['cn_hebei', 'cn_beijing'],
  ['cn_hebei', 'cn_tianjin'],
  ['cn_beijing', 'cn_tianjin'],
];

const TERRITORY_ADJACENCY: Record<string, string[]> = (() => {
  const sets: Record<string, Set<string>> = {};
  for (const m of TERRITORIES) {
    sets[m.id] = new Set<string>();
  }
  const addEdge = (a: string, b: string) => {
    if (!sets[a] || !sets[b] || a === b) return;
    sets[a].add(b);
    sets[b].add(a);
  };
  for (const [a, b] of CORE_LAND_EDGES) {
    addEdge(a, b);
  }
  for (const m of TERRITORIES) {
    if (m.neighbors) {
      for (const nb of m.neighbors) {
        // Hainan is an island — do not treat it as a land border with Guangxi
        if ((m.id === 'cn_guangxi' && nb === 'cn_hainan') || (m.id === 'cn_hainan' && nb === 'cn_guangxi')) {
          continue;
        }
        addEdge(m.id, nb);
      }
    }
  }
  const out: Record<string, string[]> = {};
  for (const id of Object.keys(sets)) {
    out[id] = Array.from(sets[id]);
  }
  return out;
})();

export function getTerritoryNeighbors(id: string): string[] {
  return TERRITORY_ADJACENCY[id] || [];
}

/**
 * Returns true if the territory is currently open for combat & governance.
 * Inland China provinces start dark/locked until the frontline pushes into
 * any adjacent province (captured by TW) or combat has already reached them.
 */
export function isTerritoryUnlocked(
  id: string,
  territories: Record<string, TerritoryState>
): boolean {
  const meta = TERRITORY_META_MAP[id];
  if (!meta) return false;
  if (!meta.inlandLocked) return true;
  const st = territories[id];
  if (st && (st.faction === 'TW' || st.controlHp < st.maxHp || st.ownerUid !== '')) {
    return true;
  }
  if (!meta.neighbors || meta.neighbors.length === 0) return true;
  return meta.neighbors.some((nbId) => territories[nbId]?.faction === 'TW');
}

function distSq(a: [number, number], b: [number, number]): number {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  return dx * dx + dy * dy;
}

/**
 * Determines whether `attackerFaction` can attack `targetId` under realistic
 * Land Adjacency & Coastal Port Cross-Strait rules:
 *  1. Target must be unlocked and controlled by the opposing faction.
 *  2. If attacker controls any adjacent land neighbor -> CAN ATTACK overland (`mode: 'land'`).
 *  3. Otherwise, target MUST be coastal AND attacker MUST control at least one
 *     coastal/port territory -> CAN ATTACK via cross-strait amphibious assault (`mode: 'sea'`).
 */
export function getAttackEligibility(
  targetId: string,
  attackerFaction: Faction,
  territories: Record<string, TerritoryState>
): AttackEligibility {
  const targetMeta = TERRITORY_META_MAP[targetId];
  const targetState = territories[targetId];
  if (!targetMeta || !targetState) {
    return { canAttack: false, reason: 'inland_locked' };
  }

  if (!isTerritoryUnlocked(targetId, territories)) {
    return {
      canAttack: false,
      reason: 'inland_locked',
      requiredNeighborIds: targetMeta.neighbors || getTerritoryNeighbors(targetId),
    };
  }

  if (targetState.faction === attackerFaction) {
    return { canAttack: false, reason: 'friendly' };
  }

  const neighbors = getTerritoryNeighbors(targetId);

  // 1. Overland adjacency check
  const friendlyLandNeighbors = neighbors.filter(
    (nbId) =>
      territories[nbId]?.faction === attackerFaction && isTerritoryUnlocked(nbId, territories)
  );
  if (friendlyLandNeighbors.length > 0) {
    let bestId = friendlyLandNeighbors[0];
    let bestD = Infinity;
    for (const id of friendlyLandNeighbors) {
      const m = TERRITORY_META_MAP[id];
      if (!m) continue;
      const d = distSq(m.center, targetMeta.center);
      if (d < bestD) {
        bestD = d;
        bestId = id;
      }
    }
    return { canAttack: true, mode: 'land', launchFromId: bestId };
  }

  // 2. Cross-strait amphibious assault check (only coastal targets can be hit from the sea)
  if (!isCoastalTerritory(targetId)) {
    return {
      canAttack: false,
      reason: 'need_land_adjacency',
      requiredNeighborIds: neighbors,
    };
  }

  // Attacker must control a coastal port close enough for a cross-strait assault.
  // 5.6 degrees keeps the opening fight on the strait and nearby coasts
  // (Fujian, Zhejiang, Guangdong, Hainan) and blocks distant ports such as Tianjin.
  const SEA_ATTACK_RANGE_SQ = 5.6 * 5.6;
  let nearestPortId: string | undefined;
  let bestPortD = Infinity;
  let nearestAnyPortD = Infinity;
  for (const m of TERRITORIES) {
    if (!isCoastalTerritory(m.id)) continue;
    const st = territories[m.id];
    if (!st || st.faction !== attackerFaction) continue;
    if (!isTerritoryUnlocked(m.id, territories)) continue;
    const d = distSq(m.center, targetMeta.center);
    if (d < nearestAnyPortD) nearestAnyPortD = d;
    if (d > SEA_ATTACK_RANGE_SQ) continue;
    if (d < bestPortD) {
      bestPortD = d;
      nearestPortId = m.id;
    }
  }

  if (!nearestPortId) {
    if (nearestAnyPortD < Infinity) {
      return {
        canAttack: false,
        reason: 'need_sea_range',
        requiredNeighborIds: neighbors,
      };
    }
    return {
      canAttack: false,
      reason: 'need_coastal_port',
      requiredNeighborIds: neighbors,
    };
  }

  return { canAttack: true, mode: 'sea', launchFromId: nearestPortId };
}

export function resetCapturedTerritory(
  territory: TerritoryState,
  meta: TerritoryMeta,
  controlRatio: number
): TerritoryState {
  const fresh = createDefaultTerritoryState(meta);
  const maxHp = fresh.maxHp;
  return {
    ...territory,
    maxHp,
    controlHp: Math.min(maxHp, Math.max(1, Math.round(maxHp * controlRatio))),
    bFinanceLv: fresh.bFinanceLv,
    bFoundryLv: fresh.bFoundryLv,
    bDepotLv: fresh.bDepotLv,
    bFortressLv: fresh.bFortressLv,
    buildingType: '',
    buildingCompletesAt: 0,
  };
}

export function createDefaultTerritoryState(meta: TerritoryMeta): TerritoryState {
  return {
    id: meta.id,
    faction: meta.originalFaction,
    originalFaction: meta.originalFaction,
    ownerUid: '',
    ownerName: '',
    allianceId: '',
    allianceTag: '',
    controlHp: meta.baseMaxHp,
    maxHp: meta.baseMaxHp,
    garrisonPower: meta.tier === 'capital' ? 120 : meta.tier === 'hub' ? 75 : 40,
    garrisonCount: meta.tier === 'capital' ? 40 : meta.tier === 'hub' ? 25 : 15,
    garrisonOwnerUid: '',
    garrisonOwnerName: '',
    garrisonPlayerCount: 0,
    garrisonPlayerPower: 0,
    bFinanceLv: meta.tier === 'capital' ? 2 : 1,
    bFoundryLv: meta.tier === 'capital' ? 2 : 1,
    bDepotLv: 1,
    bFortressLv: meta.tier === 'capital' ? 2 : 1,
    buildingType: '',
    buildingCompletesAt: 0,
    visibility: 'public',
    updatedAt: null,
  };
}
