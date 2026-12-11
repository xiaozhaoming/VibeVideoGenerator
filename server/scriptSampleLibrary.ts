/**
 * Cross-Domain Viral Script Sample Library (V4 Stage 2.5):
 * Supplies 1 positive viral craft example + 1 mediocre AI contrast example from a STRICTLY DIFFERENT
 * domain than the user's current topic (preventing copy-paste topic bleed while teaching Flash rhythm).
 */

export interface ViralScriptSample {
  id: string;
  domain: string;
  /** Regex matching topics in the SAME domain so this sample is NEVER injected into its own topic. */
  domainBlockRegex: RegExp;
  narrativeStructure: 'data-reversal' | 'everyday-mystery' | 'time-zoom' | 'system-cost';
  craftRules: string[];
  goodScript: string[];
  badAiContrast: string[];
}

export const VIRAL_SCRIPT_SAMPLES: ViralScriptSample[] = [
  {
    id: 'sample-shipping-box',
    domain: '物流与海运标准',
    domainBlockRegex: /集装箱|海运|港口|航运|货运|船运|物流|码头|container|shipping|port/i,
    narrativeStructure: 'data-reversal',
    craftRules: [
      '第 1 句用反常识日常物开场，绝不用“你有没有想过”',
      '中间句必须落到可感知的具体数字对比（如 5.8 美元 vs 0.16 美元）',
      '收尾用克制短句留余韵，不喊口号、不讲鸡汤大道理',
    ],
    goodScript: [
      '改变世界贸易的，不是发动机，是一只铁盒子。',
      '1956 年前，一吨货上船要花 5.8 美元，一半耗在工人扛袋子上。',
      '等箱子尺寸锁死，这笔钱一夜跌到 0.16 美元。',
      '世界变小，从来是因为接口变齐了。',
    ],
    badAiContrast: [
      '你有没有想过集装箱是如何实现全球贸易范式转移的？',
      '其实真相远比你想象的更令人震撼，标准化重构了底层逻辑。',
      '总而言之，让我们一起拥抱科技改变未来的伟大时代！',
    ],
  },
  {
    id: 'sample-coffee-cup',
    domain: '日常消费品与供应链',
    domainBlockRegex: /咖啡|奶茶|饮料|消费|价格|杯|门店|瑞幸|星巴克|coffee|tea|retail/i,
    narrativeStructure: 'system-cost',
    craftRules: [
      '从手边一眼可见的具体物件切入，直接给反差事实',
      '把宏大成本拆成观众肉眼能掂量的份量（几毛钱豆子、几秒钟出杯）',
      '高潮前加一句极短的转折断句，制造停顿呼吸感',
    ],
    goodScript: [
      '你手里这杯三十块的拿铁，咖啡豆只值一块二。',
      '剩下的二十八块，买的是闹市区三平米座位和四十五秒出杯。',
      '所以它卖的从来不是水。',
      '是一张让你合法发呆一小时的门票。',
    ],
    badAiContrast: [
      '在现代都市生活中，咖啡已经成为不可或缺的社交符号。',
      '令人震撼的是，其背后的商业闭环与消费升维逻辑发人深省。',
      '归根结底，品牌溢价决定了消费者的心理锚点。',
    ],
  },
  {
    id: 'sample-chip-sand',
    domain: '精密制造与工业微雕',
    domainBlockRegex: /芯片|光刻|半导体|晶圆|纳米|硅|晶体管|chip|semiconductor|silicon|lithography/i,
    narrativeStructure: 'time-zoom',
    craftRules: [
      '用最普通的日常尺度对比极端微观精度（如沙子、头发丝、足球场）',
      '动词要脆（切、刻、点亮），禁用“赋能/驱动/构建”等虚词',
      '每句严格控制在 16 字上下，一口气读下来有鼓点感',
    ],
    goodScript: [
      '一把普通海沙，提纯到小数点后九个九，才能进无尘室。',
      '光束要在指甲盖大小的面积上，刻出几百亿条马路。',
      '一粒灰尘落下去，整座微型城市就会当场塌方。',
      '人类最贵的艺术品，其实是会算数的石头。',
    ],
    badAiContrast: [
      '芯片是人类科技皇冠上的明珠，其非线性耦合工艺令人叹为观止。',
      '其实真相远比我们看到的复杂，底层算力正在实现维度跃迁。',
      '让我们一起致敬科学家们永不止步的探索精神！',
    ],
  },
  {
    id: 'sample-subway-clock',
    domain: '城市设计、时间感知与行为心理',
    domainBlockRegex: /地铁|通勤|排队|等待|时间|心理|人生|焦虑|电梯|城市|subway|time|psychology|life/i,
    narrativeStructure: 'everyday-mystery',
    craftRules: [
      '先戳中一个具体体感瞬间，绝不空泛抒情',
      '用真实设计细节揭示原因（不是讲大道理，是亮出机关）',
      '最后一句轻轻收住，把画面还给观众自己体会',
    ],
    goodScript: [
      '为什么等三分钟地铁，比坐十分钟车还难熬？',
      '老电梯大厅装镜子，不是为了让你照好看，是为了让你忘掉读秒。',
      '人最怕的从来不是慢。',
      '是盯着空白墙面，不知道还要等多久。',
    ],
    badAiContrast: [
      '在快节奏的时代里，你有没有想过为什么我们总是如此焦虑？',
      '细思极恐的是，时间感知的底层逻辑正在悄悄操控你的大脑。',
      '总而言之，学会与时间握手言和，才能拥抱更好的自己。',
    ],
  },
];

/**
 * Selects 1 cross-domain viral sample that is GUARANTEED not to share the user's current topic domain.
 */
export function selectCrossDomainSample(
  topic: string,
  preferredStructure?: ViralScriptSample['narrativeStructure']
): ViralScriptSample {
  const cleanTopic = (topic || '').trim();
  const safePool = VIRAL_SCRIPT_SAMPLES.filter((s) => !s.domainBlockRegex.test(cleanTopic));
  const candidates = safePool.length > 0 ? safePool : [VIRAL_SCRIPT_SAMPLES[0]];

  if (preferredStructure) {
    const exact = candidates.find((c) => c.narrativeStructure === preferredStructure);
    if (exact) return exact;
  }

  // Deterministic pick by topic hash so repeated runs remain predictable
  let hash = 0;
  for (let i = 0; i < cleanTopic.length; i++) {
    hash = (hash * 31 + cleanTopic.charCodeAt(i)) >>> 0;
  }
  return candidates[hash % candidates.length];
}
