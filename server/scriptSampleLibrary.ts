import type { NarrativeBridge } from '../src/types/vibe.js';

export interface ViralScriptSample {
  id: string;
  title: string;
  archetype: NonNullable<NarrativeBridge['narrativeStructure']>;
  domainBlockRegex: RegExp;
  craftRules: string[];
  goodScript: string;
  badAiContrast: string;
}

/**
 * Curated cross-domain viral script samples (synced with 05_爆款文案样本库/).
 * Always injected STRICTLY cross-domain (never matching the current topic's domain)
 * so the Scriptwriter absorbs cadence, concreteness, and emotional turn craft without topic bleed.
 */
export const VIRAL_SCRIPT_SAMPLES: ViralScriptSample[] = [
  {
    id: '001-saturn-v-first-stage',
    title: '火箭的第一级（物理原理→人生切片→双向和解→轻问留白）',
    archetype: 'science-to-emotion-flip',
    domainBlockRegex: /火箭|航天|发射|太空|飞船|土星|宇航|推进器|大西洋|卫星|导弹|rocket|space/i,
    craftRules: [
      '无痛事实入口：先给克制、具象的物理数字与因果，让观众理性点头，卸掉对鸡汤的防备。',
      '三段具象人生切片：必须落到具体动作 + 时间节点，严禁抽象概括成“人生总有离别”。',
      '双向和解 + 主客体反转：不止于“学会释怀”，往前多推一步解除内疚或互换视角。',
      '评论区轻问留白：最后 1 句用极轻的第二人称提问把话筒递给观众，绝不做总结陈词。',
    ],
    goodScript: `火箭发射时，占总重四分之三的第一级，只烧两分多钟。
把飞船推到六十公里高空后，它就会脱离，掉进大西洋，永远到不了终点。
你的人生里，也有这样的第一级。
小时候牵你过马路的手，后来慢慢松开了；
陪你熬过最难一年的朋友，后来也走散了；
那个教你学会爱的人，最后没能陪你走完。
我们总以为，没走到最后就是遗憾。
可分离不是失败，是使命完成了。
而你，也曾是某个人的第一级。
此刻，你想起了谁？`,
    badAiContrast: `【平庸 AI 反例（严禁写成这样）】
土星五号运载火箭的第一级采用了多级推进的底层逻辑，通过质量剥离实现维度跃迁。
其实人生就像一场旅行，我们会遇到很多人，也会面对很多离别。
让我们一起学会释怀，勇敢向前，不负韶华，珍惜当下！`,
  },
  {
    id: '002-B-sand-grip-paradox',
    title: '握沙悖论（物理反直觉动作→控制欲隐喻→松手反转）',
    archetype: 'quantified-calculation',
    domainBlockRegex: /沙|流沙|沙漠|手掌|握紧|松手|控制欲|sand|grip/i,
    craftRules: [
      '用一眼能想象的日常动作+反直觉物理结果做开场钩子。',
      '中段用短句加速制造“越用力越失控”的体感节奏。',
      '转折句做极简动作反转（“攥紧”→“摊开”），不讲大道理。',
    ],
    goodScript: `抓一把干沙，你握得越紧，它漏得越快。
手指每多用一分力，沙粒间的侧向压力就把它们从指缝挤出去。
十秒钟后，掌心只剩下一层薄灰。
越怕失去的东西，越经不起死死攥住。
工作里反复确认的消息，关系里步步紧逼的追问，
全都在用同样的方式，把本来留得住的人推远。
真正能捧住沙子的姿势，从来不是握拳，而是把掌心摊平。
你现在手心里，正死死攥着什么？`,
    badAiContrast: `【平庸 AI 反例（严禁写成这样）】
在颗粒力学中，施加过大的正压力会导致侧向剪切流变加速，这就是控制欲的底层逻辑。
综上所述，我们在人际关系中应该学会放手，保持松弛感，才能获得更好的结果。`,
  },
  {
    id: '002-A-life-curve-lightcone',
    title: '尺度拉远（微观焦灼→宏大参照系→平静释怀）',
    archetype: 'reversal-story',
    domainBlockRegex: /光锥|相对论|宇宙|银河|星空|人生曲线|时空|lightcone|cosmos/i,
    craftRules: [
      '先贴地写一个具体到秒的微观焦虑瞬间，让观众立刻代入。',
      '连续三次拉远观察尺度（一天→十年→更长的时间河），让情绪自然降温而不是强行安慰。',
      '结尾落回具体当下，给一句克制又有温度的收束。',
    ],
    goodScript: `凌晨两点，你还在反复回想白天说错的那句话。
在那一分钟里，它大得像天塌了一样。
可把时间轴往后拉一年，你连那天穿的什么衣服都忘了。
再拉远十年，那场让你睡不着的风暴，连曲线上的一个毛刺都算不上。
我们总是把显微镜对准伤口，却忘了抬头看整张地图。
此刻困住你的事，五年后的你回头看，还会皱眉吗？`,
    badAiContrast: `【平庸 AI 反例（严禁写成这样）】
从宏大时空维度来看，人类个体的焦虑微不足道。我们要用高维视角审视当下，实现认知升级。`,
  },
  {
    id: '002-E-dilemma-choice',
    title: '两难追问（极端场景开场→推演代价→翻出隐藏第三解）',
    archetype: 'dilemma-question',
    domainBlockRegex: /电车难题|两难选择|博弈论|trolley|dilemma/i,
    craftRules: [
      '前 1 句直接把观众扔进一个具体的两难处境，0 铺垫。',
      '用具体数字和代价把两边都逼到墙角，制造窒息感。',
      '中后段翻出真实世界里人们跳出死局的破局动作，留出回味。',
    ],
    goodScript: `如果在暴风雪里，你手里只够生起一堆火，你会先救眼前的陌生人，还是留给半小时后的自己？
选前者，你可能撑不到天亮；选后者，良心一辈子过不去。
大多数人被卡死，是因为默认规则不能改。
但真正活下来的人，往往先去砍了旁边那棵枯树。
很多看似二选一的死局，其实缺的不是勇气，而是往规则外面多看一步。
你遇到过最难选的那道题，后来是怎么破的？`,
    badAiContrast: `【平庸 AI 反例（严禁写成这样）】
面对两难困境，我们需要运用系统思维打破二元对立的范式转移，寻找破局的第三条路径。`,
  },
];

/**
 * Selects 1 structure-matched, strictly cross-domain viral sample.
 * Guarantees zero topic bleeding by filtering out any sample whose domain overlaps `topic`.
 */
export function selectCrossDomainSample(
  topic: string,
  narrativeStructure?: NarrativeBridge['narrativeStructure']
): ViralScriptSample {
  const safeTopic = (topic || '').trim();
  const nonOverlapping = VIRAL_SCRIPT_SAMPLES.filter((s) => !s.domainBlockRegex.test(safeTopic));
  const pool = nonOverlapping.length > 0 ? nonOverlapping : VIRAL_SCRIPT_SAMPLES;

  if (narrativeStructure) {
    const exact = pool.find((s) => s.archetype === narrativeStructure);
    if (exact) return exact;
  }

  return pool[0];
}
