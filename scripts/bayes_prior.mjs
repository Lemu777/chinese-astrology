// bayes_prior.mjs —— 贝叶斯先验问卷引擎
// 设计哲学：
//   1. 先验不是"猜命"，而是把用户可自报的现状（身份、财务缓冲、健康作息、关系状态等）
//      转成八维的初始信念 P(该维本季偏顺)。命盘证据只是"似然"，与先验按赔率相乘得后验：
//         posterior odds = prior odds × Bayes factor
//      即  logit(P_post) = logit(P_prior) + k · logit(P_chart/100)
//   2. 问卷必须"可靠"：行为化、时间锚定、选项互斥；每题都提供「不确定/忘记」，
//      选它即 eff 为空——不更新先验（LR=1），绝不强迫用户编答案。
//   3. 每题记录 why（为什么问）与主维度，便于审计"这题到底改了什么"。
//   4. 无问卷时返回平坦先验（logit=0），不改变原有命书行为——保持向后兼容。

export const DIM_IDS = ['career', 'wealth', 'love', 'family', 'health', 'study', 'social', 'mind'];
export const DIM_NAMES = {
  career: '事业工作', wealth: '钱财进出', love: '感情婚姻', family: '家宅亲人',
  health: '身体健康', study: '学业进修', social: '人际社交', mind: '心境精神',
};

// 「不确定/忘记」统一选项：不提供任何信息，不改变先验
export const UNSURE = { key: 'unsure', label: '不确定 / 记不清（跳过，不更新先验）', f: {}, s: {} };
const unsure = (extraLabel) => ({ key: 'unsure', label: extraLabel || UNSURE.label, f: {}, s: {} });

// 便捷构造
const o = (key, label, f = {}, s = {}) => ({ key, label, f, s });

// ══════════════════════════════════════════════════════════════════════════
// 问卷：7 组 · 50 题
// f = 对"该维本季偏顺"的对数似然比增量（正=更可能顺，负=更可能不顺）
// s = 对"该维与当下人生相关度"的先验增量（salience）
// ══════════════════════════════════════════════════════════════════════════
export const SURVEY = [
  // ── A 组 · 人生坐标与时间锚（8 题）────────────────────────────────────
  {
    id: 'q01', group: 'A·人生坐标', primary: 'career',
    text: '你目前的主要身份是？',
    why: '身份决定哪一维是"主战场"——学生阶段的学业权重远高于事业，退休阶段则相反。',
    options: [
      o('student', '在校学生', { study: 0.20, career: -0.05 }, { study: 0.30, career: -0.20 }),
      o('employed', '在职受雇', { career: 0.08, wealth: 0.04 }, { career: 0.25, study: -0.05 }),
      o('self', '自主创业 / 自由职业', { career: 0.04, wealth: 0.04 }, { career: 0.25, wealth: 0.20 }),
      o('homemaker', '全职家庭照料', { family: 0.10 }, { family: 0.35, career: -0.20 }),
      o('retired', '退休 / 半退休', { health: 0.05, family: 0.04 }, { health: 0.25, career: -0.30 }),
      o('transition', '待业 / 转型中', { career: -0.12, mind: -0.06 }, { career: 0.20, mind: 0.15 }),
      o('other', '其他（请忽略此项，视为中性）', {}, { study: 0.10 }),
      unsure(),
    ],
  },
  {
    id: 'q02', group: 'A·人生坐标', primary: 'mind',
    text: '你当前这个主要身份，已经持续了多久？',
    why: '刚切换身份的人，变数与不安全感更高；长期稳定者基线更稳。',
    options: [
      o('lt6m', '不到 6 个月', { mind: -0.10, career: -0.04 }, { mind: 0.15, career: 0.10 }),
      o('m6_24', '6 个月 – 2 年', {}, { mind: 0.05 }),
      o('y2_5', '2 – 5 年', {}, {}),
      o('gt5y', '5 年以上', { mind: 0.06, wealth: 0.04 }, { career: 0.10 }),
      unsure(),
    ],
  },
  {
    id: 'q03', group: 'A·人生坐标', primary: 'career',
    text: '过去 12 个月，你经历的最大现实变动是哪一项？（单选最主要的）',
    why: '近期变动是最强的"状态延续"信号：刚换工作的人，事业维的波动会延续到本季。',
    options: [
      o('none', '没有重大变动', { mind: 0.05 }, {}),
      o('job', '换工作 / 换岗位 / 毕业入职', { career: 0.04, wealth: 0.03 }, { career: 0.30 }),
      o('move', '搬迁 / 换城市', { social: -0.05, family: -0.03 }, { social: 0.25, family: 0.15 }),
      o('love', '感情关系变化（开始/确定/分手）', { love: 0.05 }, { love: 0.35 }),
      o('family', '家庭添丁 / 长辈健康 / 家人变故', { family: 0.05 }, { family: 0.35 }),
      o('study', '升学 / 考试 / 进修', { study: 0.05 }, { study: 0.35 }),
      o('income', '收入明显变化', { wealth: 0.06 }, { wealth: 0.30 }),
      o('health', '自己或至亲的健康事件', { health: -0.08 }, { health: 0.35 }),
      o('other', '其他变动', {}, { mind: 0.10 }),
      unsure(),
    ],
  },
  {
    id: 'q04', group: 'A·人生坐标', primary: 'career',
    text: '未来 12 个月，你最想优先改善的一个维度是？',
    why: '不改变吉凶先验，但决定叙述权重——你关心什么，哪一维就值得展开。',
    config: true,
    options: [
      o('career', '事业工作', {}, { career: 0.45 }),
      o('wealth', '钱财进出', {}, { wealth: 0.45 }),
      o('love', '感情婚姻', {}, { love: 0.45 }),
      o('family', '家宅亲人', {}, { family: 0.45 }),
      o('health', '身体健康', {}, { health: 0.45 }),
      o('study', '学业进修', {}, { study: 0.45 }),
      o('social', '人际社交', {}, { social: 0.45 }),
      o('mind', '心境精神', {}, { mind: 0.45 }),
      unsure('还没想好 / 都想兼顾（不特别加权）'),
    ],
  },
  {
    id: 'q05', group: 'A·人生坐标', primary: 'social',
    text: '你目前长期生活与发展的城市类型是？',
    why: '只作弱先验：不同城市层级影响机会密度与生活成本，但绝不单独定吉凶。',
    options: [
      o('tier1', '一线 / 新一线城市', { career: 0.04, wealth: 0.02 }, { career: 0.15, wealth: 0.10 }),
      o('tier2', '二三线城市', { career: 0.02 }, { family: 0.10 }),
      o('county', '县城 / 乡镇', { family: 0.04 }, { family: 0.15, career: -0.05 }),
      o('overseas', '海外 / 境外', { social: -0.04 }, { social: 0.10, career: 0.05 }),
      unsure('不方便说'),
    ],
  },
  {
    id: 'q06', group: 'A·人生坐标', primary: 'mind',
    text: '撇开年龄，你觉得自己目前的人生阶段更接近？',
    why: '主观阶段影响叙事口吻（探索/上升/收束），是"自我定位"而非命理判断。',
    options: [
      o('explore', '探索试错期', { mind: -0.03 }, { career: 0.10, study: 0.10 }),
      o('rise', '上升冲刺期', { career: 0.05 }, { career: 0.20 }),
      o('stable', '稳定经营期', { mind: 0.04 }, { family: 0.10 }),
      o('turn', '转型调整期', { mind: -0.06 }, { mind: 0.20 }),
      o('wrap', '收束／传承期', { health: 0.03 }, { family: 0.15, health: 0.10 }),
      unsure(),
    ],
  },
  {
    id: 'q07', group: 'A·人生坐标', primary: 'mind',
    text: '过去三年，你对自己生活的整体满意度大致是？（1–5，5 为最满意）',
    why: '整体满意度是心境基线；用 1–5 的粗刻度而非具体数字，避免伪精确。',
    options: [
      o('1', '1 分 · 很不满意', { mind: -0.15 }, { mind: 0.15 }),
      o('2', '2 分 · 不太满意', { mind: -0.08 }, { mind: 0.10 }),
      o('3', '3 分 · 一般', {}, {}),
      o('4', '4 分 · 比较满意', { mind: 0.06 }, {}),
      o('5', '5 分 · 很满意', { mind: 0.12 }, {}),
      unsure(),
    ],
  },
  {
    id: 'q08', group: 'A·人生坐标', primary: 'mind',
    text: '这次查看命书，你最想得到什么？',
    why: '纯配置题（不改先验）：决定反馈偏"时间点"还是"方向建议"。',
    config: true,
    options: [
      o('timing', '想要具体时间点（哪季该做什么）', {}, {}),
      o('direction', '想要方向与策略', {}, {}),
      o('reflect', '自我反思与参考', {}, {}),
      o('curious', '只是好奇看看', {}, {}),
      unsure(),
    ],
  },

  // ── B 组 · 事业与学业（8 题）──────────────────────────────────────────
  {
    id: 'q09', group: 'B·事业学业', primary: 'career',
    text: '过去 12 个月，你的工作 / 学业是否出现过明确的"换挡"？',
    why: '升职、转岗、转行、毕业、入学等换挡，意味着旧秩序结束、新秩序未稳。',
    options: [
      o('promote', '升职 / 加薪 / 转正', { career: 0.12 }, { career: 0.20 }),
      o('switch', '换岗 / 转行 / 换专业', { career: 0.02 }, { career: 0.30 }),
      o('grad', '毕业 / 入学 / 开学', { study: 0.08 }, { study: 0.30, career: 0.15 }),
      o('none', '没有明显换挡', {}, {}),
      o('na', '暂不适用', {}, { career: -0.10 }),
      unsure(),
    ],
  },
  {
    id: 'q10', group: 'B·事业学业', primary: 'career',
    text: '目前的工作 / 学业是否处于明确的考核或结果周期？',
    why: '临近出结果的考核，会把事业/学业的"压力兑现"提前到本季。',
    options: [
      o('soon', '有，3 个月内有结果', { career: -0.04, study: -0.03 }, { career: 0.25, study: 0.25 }),
      o('half', '有，半年内出结果', {}, { career: 0.15, study: 0.15 }),
      o('none', '没有明确考核', { mind: 0.03 }, {}),
      o('na', '暂不适用', {}, {}),
      unsure(),
    ],
  },
  {
    id: 'q11', group: 'B·事业学业', primary: 'career',
    text: '你对当前工作 / 学业的方向感是？',
    why: '方向清晰度反映"事业语义"是推进还是内耗，直接影响建议的落点。',
    options: [
      o('clear', '很清楚，知道下一步', { career: 0.10, mind: 0.05 }, { career: 0.15 }),
      o('rough', '大致清楚', { career: 0.04 }, {}),
      o('vague', '比较模糊，走一步看一步', { career: -0.05, mind: -0.03 }, { career: 0.15 }),
      o('switch', '想换方向 / 正在谋划转行', { career: -0.08, mind: -0.04 }, { career: 0.25 }),
      o('na', '暂不适用', {}, { career: -0.10 }),
      unsure(),
    ],
  },
  {
    id: 'q12', group: 'B·事业学业', primary: 'career',
    text: '过去 12 个月，你是否有过一次"被明确认可"的经历（表扬 / 获奖 / 被委以重任）？',
    why: '正反馈会改变自我效能感，是事业与学业先验的正向信号。',
    options: [
      o('big', '有，且影响很大', { career: 0.12, study: 0.08, mind: 0.06 }, { career: 0.10 }),
      o('small', '有，但不影响大局', { career: 0.04 }, {}),
      o('none', '没有', {}, {}),
      unsure(),
    ],
  },
  {
    id: 'q13', group: 'B·事业学业', primary: 'career',
    text: '过去 12 个月，你是否经历过明显的职场 / 学业冲突（被否定、背锅、与上级或老师冲突）？',
    why: '未解决的冲突会持续占用注意力，是事业维的负向先验。',
    options: [
      o('big', '有，影响很大', { career: -0.14, mind: -0.08 }, { career: 0.15 }),
      o('small', '有，但已经过去', { career: -0.05 }, {}),
      o('none', '没有', { career: 0.03 }, {}),
      unsure(),
    ],
  },
  {
    id: 'q14', group: 'B·事业学业', primary: 'study',
    text: '你目前是否有系统性的学习 / 考试 / 取证计划？',
    why: '学习行为是学业维最直接的证据，比"想不想学"可靠得多。',
    options: [
      o('sprint', '有，正在冲刺', { study: -0.03 }, { study: 0.40 }),
      o('half', '有，已坚持半年以上', { study: 0.10 }, { study: 0.30 }),
      o('start', '有，刚开始', { study: 0.05 }, { study: 0.25 }),
      o('none', '没有', {}, {}),
      unsure(),
    ],
  },
  {
    id: 'q15', group: 'B·事业学业', primary: 'career',
    text: '你在当前行业 / 专业累积了多久？',
    why: '资历深浅影响"扛事能力"的先验，也决定建议是"试错"还是"深耕"。',
    options: [
      o('lt1', '不到 1 年', { career: -0.04 }, { career: 0.15 }),
      o('y1_3', '1 – 3 年', {}, { career: 0.10 }),
      o('y3_7', '3 – 7 年', { career: 0.06 }, { career: 0.15 }),
      o('gt7', '7 年以上', { career: 0.10, wealth: 0.04 }, { career: 0.15 }),
      o('na', '暂不适用', {}, {}),
      unsure(),
    ],
  },
  {
    id: 'q16', group: 'B·事业学业', primary: 'career',
    text: '你所在行业 / 专业近一年的整体景气如何？',
    why: '只作弱先验：大环境不是个人命盘，但会影响事业维的"水位"。',
    options: [
      o('up', '明显向上', { career: 0.08 }, { career: 0.10 }),
      o('flat', '基本平稳', {}, {}),
      o('down', '承压 / 收缩', { career: -0.10, wealth: -0.03 }, { career: 0.10 }),
      o('unknown', '说不太清', {}, {}),
      unsure(),
    ],
  },

  // ── C 组 · 财务与资源（6 题）──────────────────────────────────────────
  {
    id: 'q17', group: 'C·财务资源', primary: 'wealth',
    text: '如果收入突然中断，你现有的现金 / 流动资产能支撑多久？',
    why: '财务安全垫是最硬的风险承受力指标，直接影响"能否扛住本季波动"。',
    options: [
      o('lt1m', '不到 1 个月', { wealth: -0.28, mind: -0.12 }, { wealth: 0.25 }),
      o('m1_3', '1 – 3 个月', { wealth: -0.14, mind: -0.05 }, { wealth: 0.15 }),
      o('m3_6', '3 – 6 个月', {}, {}),
      o('m6_12', '6 – 12 个月', { wealth: 0.10, mind: 0.05 }, {}),
      o('gt1y', '1 年以上', { wealth: 0.18, mind: 0.08 }, {}),
      unsure('不方便回答（视为中性）'),
    ],
  },
  {
    id: 'q18', group: 'C·财务资源', primary: 'wealth',
    text: '过去 12 个月，你的收入变化如何？',
    why: '收入趋势是财富维最直接的可验证先验。',
    options: [
      o('up_big', '明显增加', { wealth: 0.14 }, { wealth: 0.20 }),
      o('up', '小幅增加', { wealth: 0.06 }, {}),
      o('flat', '基本持平', {}, {}),
      o('down', '小幅减少', { wealth: -0.07 }, {}),
      o('down_big', '明显减少', { wealth: -0.15, mind: -0.05 }, { wealth: 0.20 }),
      unsure(),
    ],
  },
  {
    id: 'q19', group: 'C·财务资源', primary: 'wealth',
    text: '过去 12 个月，是否有计划外的大额支出？',
    why: '意外支出消耗缓冲，是"本季偏紧"的先验信号。',
    options: [
      o('heavy', '有，压力很大', { wealth: -0.12 }, { wealth: 0.15 }),
      o('ok', '有，但能承受', { wealth: -0.03 }, {}),
      o('none', '没有', { wealth: 0.03 }, {}),
      unsure(),
    ],
  },
  {
    id: 'q20', group: 'C·财务资源', primary: 'wealth',
    text: '你目前是否有固定负债 / 月供压力（房贷、车贷、信用贷等）？',
    why: '固定负债决定现金流的刚性，影响财富维的容错空间。',
    options: [
      o('heavy', '有，还款压力较大', { wealth: -0.10, mind: -0.04 }, { wealth: 0.10 }),
      o('ok', '有，压力可控', {}, {}),
      o('none', '没有', { wealth: 0.06 }, {}),
      unsure(),
    ],
  },
  {
    id: 'q21', group: 'C·财务资源', primary: 'wealth',
    text: '你对自己花钱 / 投资的基本风格是？',
    why: '风险风格不是吉凶，但决定财富建议该强调"守"还是"攻"。',
    options: [
      o('safe', '本金安全第一，偏保守', { wealth: 0.03 }, {}),
      o('steady', '稳健配置，量入为出', { wealth: 0.04 }, {}),
      o('growth', '愿意承担波动换增长', { wealth: -0.02 }, { wealth: 0.10 }),
      o('impulse', '经常冲动消费或追涨杀跌', { wealth: -0.10 }, { wealth: 0.10 }),
      unsure(),
    ],
  },
  {
    id: 'q22', group: 'C·财务资源', primary: 'wealth',
    text: '过去 12 个月，你是否做过一项明确的重大财务决定（买房、大额投资、借贷、换城市）？',
    why: '重大财务决定往往伴随数季的现金流与心神占用。',
    options: [
      o('yes', '有，且金额较大', { wealth: -0.04 }, { wealth: 0.25 }),
      o('small', '有，金额不大', {}, { wealth: 0.10 }),
      o('none', '没有', {}, {}),
      unsure(),
    ],
  },

  // ── D 组 · 感情与家庭（8 题）──────────────────────────────────────────
  {
    id: 'q23', group: 'D·感情家庭', primary: 'love',
    text: '你目前的感情状态是？',
    why: '感情状态决定"感情婚姻"这一维在本季是否活跃、是否有对象可落地。',
    options: [
      o('single_no', '单身，暂无对象', {}, { love: -0.15 }),
      o('single_crush', '单身，有心仪 / 暧昧对象', { love: 0.04 }, { love: 0.30 }),
      o('dating', '恋爱中', { love: 0.08 }, { love: 0.25 }),
      o('married', '已婚 / 稳定同居', { love: 0.05, family: 0.04 }, { love: 0.15, family: 0.15 }),
      o('divorced', '离异 / 分居 / 刚结束关系', { love: -0.08, mind: -0.05 }, { love: 0.25 }),
      unsure('不想回答（视为中性）'),
    ],
  },
  {
    id: 'q24', group: 'D·感情家庭', primary: 'love',
    text: '如果你目前有伴侣，关系整体状态如何？',
    why: '关系质量而非"有没有伴"更能预测本季感情维的顺逆。',
    options: [
      o('good', '稳定满意', { love: 0.10, mind: 0.04 }, { love: 0.10 }),
      o('work', '有磨合但可控', { love: -0.02 }, { love: 0.15 }),
      o('rough', '矛盾较多，沟通困难', { love: -0.14, mind: -0.06 }, { love: 0.25 }),
      o('na', '目前没有伴侣 / 不适用', {}, { love: -0.10 }),
      unsure(),
    ],
  },
  {
    id: 'q25', group: 'D·感情家庭', primary: 'love',
    text: '过去 12 个月，感情关系是否经历关键节点？',
    why: '认识、确定、结婚、分手等节点意味着感情维进入"新状态"。',
    options: [
      o('start', '认识 / 确定关系', { love: 0.08 }, { love: 0.30 }),
      o('marry', '订婚 / 结婚 / 同居', { love: 0.10, family: 0.04 }, { love: 0.30, family: 0.15 }),
      o('crisis', '冷战 / 分手 / 危机', { love: -0.14, mind: -0.06 }, { love: 0.30 }),
      o('none', '没有明显节点', {}, {}),
      o('na', '暂不适用', {}, { love: -0.10 }),
      unsure(),
    ],
  },
  {
    id: 'q26', group: 'D·感情家庭', primary: 'love',
    text: '你对未来 2 年的婚恋 / 亲密关系的期待是？',
    why: '期待明确的人，相关维度的感受更敏锐——只调 salience，不判吉凶。',
    options: [
      o('stable', '明确希望稳定下来', {}, { love: 0.25 }),
      o('natural', '顺其自然', {}, {}),
      o('no', '暂时不想进入关系', {}, { love: -0.15 }),
      o('na', '暂不适用', {}, {}),
      unsure(),
    ],
  },
  {
    id: 'q27', group: 'D·感情家庭', primary: 'family',
    text: '你目前的家庭责任负荷（照顾老人、孩子、房贷等）如何？',
    why: '负荷重的阶段，家宅与健康维更容易被事件牵动。',
    options: [
      o('light', '很轻', { family: 0.04, mind: 0.03 }, { family: -0.05 }),
      o('mid', '中等', {}, { family: 0.10 }),
      o('heavy', '较重', { family: -0.06, mind: -0.04 }, { family: 0.25, health: 0.10 }),
      o('heavy2', '很重', { family: -0.12, mind: -0.08, health: -0.04 }, { family: 0.30, health: 0.15 }),
      unsure(),
    ],
  },
  {
    id: 'q28', group: 'D·感情家庭', primary: 'family',
    text: '过去 12 个月，家里是否发生过大事？',
    why: '家庭大事是家宅维最强的先验锚点。',
    options: [
      o('birth', '添丁 / 新成员', { family: 0.08 }, { family: 0.30 }),
      o('elder', '长辈重病 / 需要照护', { family: -0.10, health: -0.04 }, { family: 0.30, health: 0.15 }),
      o('move', '搬家 / 置业 / 装修', { family: 0.04 }, { family: 0.25, wealth: 0.10 }),
      o('loss', '亲人离世', { family: -0.12, mind: -0.10 }, { family: 0.25, mind: 0.20 }),
      o('none', '没有大事', {}, {}),
      unsure(),
    ],
  },
  {
    id: 'q29', group: 'D·感情家庭', primary: 'family',
    text: '你与父母 / 原生家庭的关系更接近？',
    why: '原生家庭关系长期影响心境与家宅维的底色。',
    options: [
      o('close', '亲密、能互相支持', { family: 0.08, mind: 0.04 }, {}),
      o('ok', '一般，各自安好', {}, {}),
      o('distant', '比较疏离', { family: -0.05, mind: -0.03 }, { family: 0.10 }),
      o('conflict', '有明显冲突或负担', { family: -0.12, mind: -0.06 }, { family: 0.20 }),
      unsure(),
    ],
  },
  {
    id: 'q30', group: 'D·感情家庭', primary: 'family',
    text: '未来 12 个月，你是否有明确的居住 / 家庭安排（买房、搬家、接家人同住等）？',
    why: '明确的计划会占用财富与家宅两维的注意力。',
    options: [
      o('plan', '有明确计划且在推进', { family: -0.03 }, { family: 0.25, wealth: 0.15 }),
      o('think', '在考虑，还没定', {}, { family: 0.15, wealth: 0.10 }),
      o('none', '没有', {}, {}),
      unsure(),
    ],
  },

  // ── E 组 · 健康与作息（8 题）──────────────────────────────────────────
  {
    id: 'q31', group: 'E·健康作息', primary: 'health',
    text: '过去 12 个月，你的整体身体健康自评是？',
    why: '健康自评对近期身体状态有相当稳定的预测力，是最基础的先验。',
    options: [
      o('great', '很好，几乎不生病', { health: 0.14, mind: 0.04 }, {}),
      o('ok', '一般，偶有小恙', {}, {}),
      o('minor', '有持续的小毛病', { health: -0.10 }, { health: 0.20 }),
      o('chronic', '有明确诊断，需长期管理', { health: -0.18 }, { health: 0.30 }),
      unsure(),
    ],
  },
  {
    id: 'q32', group: 'E·健康作息', primary: 'health',
    text: '最近 3 个月，你的睡眠质量如何？',
    why: '睡眠是身体与心境两维的共同先行指标。',
    options: [
      o('good', '入睡快、睡得沉', { health: 0.08, mind: 0.06 }, {}),
      o('wave', '偶有波动', {}, {}),
      o('late', '经常晚睡或易醒', { health: -0.08, mind: -0.05 }, { health: 0.15 }),
      o('bad', '持续失眠或依赖药物', { health: -0.16, mind: -0.10 }, { health: 0.25, mind: 0.15 }),
      unsure(),
    ],
  },
  {
    id: 'q33', group: 'E·健康作息', primary: 'mind',
    text: '最近 3 个月，你的情绪基调更接近？',
    why: '持续的情绪状态是心境维最可靠的自报先验（不追问具体事件）。',
    options: [
      o('calm', '总体平稳', { mind: 0.10 }, {}),
      o('stress', '有压力，但能自我调节', { mind: -0.03 }, { mind: 0.10 }),
      o('anxious', '经常焦虑或低落', { mind: -0.14, health: -0.04 }, { mind: 0.25 }),
      o('low', '持续低落，已影响生活或已求助', { mind: -0.20 }, { mind: 0.30 }),
      unsure(),
    ],
  },
  {
    id: 'q34', group: 'E·健康作息', primary: 'health',
    text: '最近 3 个月，你的运动频率是？',
    why: '运动是行为化的健康指标，比主观感觉更难造假。',
    options: [
      o('high', '每周 3 次以上', { health: 0.08, mind: 0.03 }, {}),
      o('mid', '每周 1–2 次', { health: 0.04 }, {}),
      o('low', '偶尔动一动', {}, {}),
      o('none', '几乎没有', { health: -0.06 }, { health: 0.10 }),
      unsure(),
    ],
  },
  {
    id: 'q35', group: 'E·健康作息', primary: 'health',
    text: '目前是否有慢性或需要长期管理的问题？',
    why: '慢性问题的"稳定/波动"状态，决定本季健康维的底色与提醒强度。',
    options: [
      o('none', '没有', { health: 0.06 }, {}),
      o('stable', '有，目前稳定', {}, { health: 0.15 }),
      o('wave', '有，近期有波动或复查', { health: -0.14 }, { health: 0.30 }),
      unsure('不想说（视为中性）'),
    ],
  },
  {
    id: 'q36', group: 'E·健康作息', primary: 'health',
    text: '最近 3 个月，你是否明显感到疲惫或精力不足？',
    why: '精力水平是健康的"体感"指标，与睡眠互补。',
    options: [
      o('rare', '很少', { health: 0.06 }, {}),
      o('some', '偶尔', {}, {}),
      o('often', '经常', { health: -0.08, mind: -0.04 }, { health: 0.15 }),
      o('daily', '几乎每天', { health: -0.16, mind: -0.08 }, { health: 0.25 }),
      unsure(),
    ],
  },
  {
    id: 'q37', group: 'E·健康作息', primary: 'health',
    text: '你的日常作息规律性如何？',
    why: '作息紊乱是很多"亚健康"问题的上游变量。',
    options: [
      o('regular', '很规律', { health: 0.06 }, {}),
      o('rough', '大致规律', {}, {}),
      o('late', '经常熬夜', { health: -0.08 }, { health: 0.10 }),
      o('flip', '昼夜颠倒 / 三班倒', { health: -0.12, mind: -0.05 }, { health: 0.15 }),
      unsure(),
    ],
  },
  {
    id: 'q38', group: 'E·健康作息', primary: 'health',
    text: '过去 12 个月，是否因健康问题影响过工作 / 学习？',
    why: '功能受影响是"健康问题严重度"的客观锚。',
    options: [
      o('none', '没有', { health: 0.06 }, {}),
      o('once', '偶尔 / 一两次', { health: -0.04 }, {}),
      o('many', '多次请假或明显影响', { health: -0.14, career: -0.04 }, { health: 0.20 }),
      unsure(),
    ],
  },

  // ── F 组 · 人际与社交（5 题）──────────────────────────────────────────
  {
    id: 'q39', group: 'F·人际社交', primary: 'social',
    text: '最近 3 个月，你的社交频率大致是？',
    why: '社交频率是人际维最直接的行为证据。',
    options: [
      o('daily', '几乎每天有交流', { social: 0.08 }, { social: 0.15 }),
      o('weekly', '每周一两次', { social: 0.04 }, {}),
      o('monthly', '每月一两次', {}, {}),
      o('rare', '几乎没有主动社交', { social: -0.08 }, {}),
      unsure(),
    ],
  },
  {
    id: 'q40', group: 'F·人际社交', primary: 'social',
    text: '你目前有几个可以放心倾诉的密友？',
    why: '高质量关系的"数量级"是支持系统的核心指标。',
    options: [
      o('0', '0 个', { social: -0.12, mind: -0.08 }, { social: 0.20 }),
      o('1_2', '1 – 2 个', {}, {}),
      o('3_5', '3 – 5 个', { social: 0.06 }, {}),
      o('5p', '5 个以上', { social: 0.10, mind: 0.03 }, {}),
      unsure(),
    ],
  },
  {
    id: 'q41', group: 'F·人际社交', primary: 'social',
    text: '过去 12 个月，是否发生过明显的人际冲突或断交？',
    why: '未修复的关系裂痕会持续占用社交与心境两维。',
    options: [
      o('big', '有，影响较大', { social: -0.12, mind: -0.06 }, { social: 0.20 }),
      o('small', '有，但影响不大', { social: -0.04 }, {}),
      o('none', '没有', { social: 0.04 }, {}),
      unsure(),
    ],
  },
  {
    id: 'q42', group: 'F·人际社交', primary: 'career',
    text: '在目前的工作 / 学习环境中，你是否有可依靠的师长或引路人？',
    why: '有"引路人"是贵人运的现实锚点，同时利好事业与社交。',
    options: [
      o('yes', '有，且关系明确', { career: 0.10, social: 0.06 }, { career: 0.10 }),
      o('some', '有，但不算深', { career: 0.04 }, {}),
      o('none', '没有', { career: -0.06 }, {}),
      o('na', '暂不适用', {}, {}),
      unsure(),
    ],
  },
  {
    id: 'q43', group: 'F·人际社交', primary: 'social',
    text: '你对主动结识新人的态度是？',
    why: '社交意愿决定机会是否会被"接住"，只作弱先验。',
    options: [
      o('eager', '很愿意，常主动破冰', { social: 0.08 }, { social: 0.15 }),
      o('case', '看情况，不排斥', {}, {}),
      o('passive', '偏被动，等人来', { social: -0.04 }, {}),
      o('avoid', '尽量回避', { social: -0.10, mind: -0.03 }, { social: 0.10 }),
      unsure(),
    ],
  },

  // ── G 组 · 心境与决策（7 题）──────────────────────────────────────────
  {
    id: 'q44', group: 'G·心境决策', primary: 'mind',
    text: '最近 3 个月，你的压力主要来自哪一项？（单选最主要的）',
    why: '压力源定位能解释"同一引动为何落在不同现实"，不直接判吉凶。',
    options: [
      o('work', '工作 / 学业', {}, { career: 0.20, study: 0.10 }),
      o('money', '财务', {}, { wealth: 0.20 }),
      o('love', '感情 / 家庭', {}, { love: 0.15, family: 0.15 }),
      o('health', '健康', {}, { health: 0.20 }),
      o('social', '人际', {}, { social: 0.20 }),
      o('none', '没有明显压力', { mind: 0.05 }, {}),
      unsure(),
    ],
  },
  {
    id: 'q45', group: 'G·心境决策', primary: 'mind',
    text: '面对重要决定时，你通常的做法是？',
    why: '决策风格影响"建议该给到哪一步"：查资料型要数据，拖延型要截止点。',
    options: [
      o('research', '先查资料、列方案再定', { mind: 0.04 }, {}),
      o('ask', '先问可信的人再定', {}, {}),
      o('gut', '凭直觉快速决定', { mind: -0.02 }, {}),
      o('delay', '能拖就拖，常错过时机', { mind: -0.08, career: -0.03 }, { mind: 0.15 }),
      unsure(),
    ],
  },
  {
    id: 'q46', group: 'G·心境决策', primary: 'wealth',
    text: '你对风险的基本态度是？',
    why: '风险偏好决定财富/事业建议的"攻守"边界。',
    options: [
      o('safe', '保守，先求不输', { wealth: 0.03 }, {}),
      o('steady', '稳健，可承受小波动', { wealth: 0.04 }, {}),
      o('grow', '进取，愿意承担较大波动', { wealth: -0.02 }, { wealth: 0.10 }),
      o('rush', '容易冲动，常事后后悔', { wealth: -0.10, mind: -0.04 }, {}),
      unsure(),
    ],
  },
  {
    id: 'q47', group: 'G·心境决策', primary: 'mind',
    text: '最近 3 个月，你是否做过一个重要决定？',
    why: '重大决定后的"后悔/不后悔"是心境维的强信号。',
    options: [
      o('good', '做过，基本不后悔', { mind: 0.08 }, { mind: 0.10 }),
      o('mixed', '做过，有些后悔', { mind: -0.06 }, { mind: 0.15 }),
      o('none', '没有做过重要决定', {}, {}),
      unsure(),
    ],
  },
  {
    id: 'q48', group: 'G·心境决策', primary: 'mind',
    text: '一天中，你的注意力被情绪或杂念干扰的程度如何？',
    why: '注意力受扰程度是"心境否影响行动"的功能性指标。',
    options: [
      o('rare', '很少，能专注', { mind: 0.08 }, {}),
      o('some', '偶尔', {}, {}),
      o('often', '经常走神或内耗', { mind: -0.10 }, { mind: 0.15 }),
      o('always', '几乎总是静不下来', { mind: -0.16, study: -0.04, career: -0.04 }, { mind: 0.25 }),
      unsure(),
    ],
  },
  {
    id: 'q49', group: 'G·心境决策', primary: 'mind',
    text: '过去 12 个月，你是否有过一件让自己明显有成就感的事？',
    why: '成就是自我效能的正向锚，与"被认可"互补（一个对内，一个对外）。',
    options: [
      o('big', '有，很明显', { mind: 0.08, career: 0.04 }, { mind: 0.05 }),
      o('small', '有，一般', { mind: 0.03 }, {}),
      o('none', '没有', { mind: -0.04 }, {}),
      unsure(),
    ],
  },
  {
    id: 'q50', group: 'G·心境决策', primary: 'mind',
    text: '你此刻的个人状态，更接近以下哪种描述？',
    why: '用一个整体"当下状态"收束全部先验（类似贝叶斯中的全局混杂因子校正）。',
    options: [
      o('energized', '精力充沛，想做事', { mind: 0.08, career: 0.04 }, {}),
      o('steady', '平稳，按部就班', { mind: 0.03 }, {}),
      o('tired', '有些疲惫，想休整', { mind: -0.06, health: -0.04 }, { health: 0.15 }),
      o('stuck', '卡住了，不知道往哪走', { mind: -0.10, career: -0.04 }, { mind: 0.15 }),
      unsure(),
    ],
  },
];

export const SURVEY_META = {
  version: '1.0',
  title: '贝叶斯先验问卷',
  total: SURVEY.length,
  groups: [
    { key: 'A·人生坐标', desc: '身份、时间锚、关注点' },
    { key: 'B·事业学业', desc: '工作与学习的行为化现状' },
    { key: 'C·财务资源', desc: '缓冲垫与现金流' },
    { key: 'D·感情家庭', desc: '亲密关系与家庭负荷' },
    { key: 'E·健康作息', desc: '身体、睡眠、情绪基线' },
    { key: 'F·人际社交', desc: '支持系统与关系事件' },
    { key: 'G·心境决策', desc: '压力源、决策风格、整体状态' },
  ],
  rules: [
    '每题均可选「不确定 / 记不清」：该选项不提供信息，不更新先验（似然比 = 1）。',
    '先验只调整「该维度本季偏顺」的基础概率与关注权重，不替代命盘证据。',
    '命盘证据作为似然，与先验按赔率相乘得到后验：logit(P_post)=logit(P_prior)+k·logit(P_chart)。',
  ],
};

// ══════════════════════════════════════════════════════════════════════════
// 贝叶斯计算
// ══════════════════════════════════════════════════════════════════════════
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const sigmoid = x => 1 / (1 + Math.exp(-x));
const logit = p => Math.log(clamp(p, 0.02, 0.98) / (1 - clamp(p, 0.02, 0.98)));

export function questionById(id) {
  return SURVEY.find(q => q.id === id);
}
export function optionOf(q, key) {
  return q.options.find(o => o.key === key);
}

/**
 * 由问卷答案计算先验。
 * @param {object} answers  { q01:'student', q02:'m2_5', ... }；缺省/unsure/未知选项一律视为无信息
 * @returns {{
 *   dims: Object<string,{logit:number,prob:number,score:number,salience:number,n:number}>,
 *   answered:number, informative:number, total:number, reliability:number,
 *   goal:string|null, mode:string|null, byQuestion:Array
 * }}
 */
export function computePrior(answers = {}) {
  const raw = Object.fromEntries(DIM_IDS.map(d => [d, 0]));
  const sal = Object.fromEntries(DIM_IDS.map(d => [d, 0]));
  const counts = Object.fromEntries(DIM_IDS.map(d => [d, 0]));
  const byQuestion = [];
  let answered = 0, informative = 0;
  let goal = null, mode = null;

  for (const q of SURVEY) {
    const key = answers[q.id];
    if (key === undefined || key === null || key === '') continue;
    const opt = optionOf(q, key);
    if (!opt) continue;
    answered++;
    if (opt.key === 'unsure') {
      byQuestion.push({ id: q.id, key, label: opt.label, informative: false, delta: {} });
      continue;
    }
    informative++;
    // 配置题：只记目标/模式，不更新概率
    if (q.config) {
      if (q.id === 'q04' && DIM_IDS.includes(key)) goal = key;
      if (q.id === 'q08') mode = key;
      // config 题的 s 仍然进 salience（q04 的加权）
      for (const [d, v] of Object.entries(opt.s || {})) sal[d] = (sal[d] || 0) + v;
      byQuestion.push({ id: q.id, key, label: opt.label, informative: true, delta: { salience: opt.s || {} } });
      continue;
    }
    const delta = {};
    for (const [d, v] of Object.entries(opt.f || {})) {
      if (!DIM_IDS.includes(d) || typeof v !== 'number') continue;
      raw[d] += v;
      counts[d]++;
      delta[d] = (delta[d] || 0) + v;
    }
    for (const [d, v] of Object.entries(opt.s || {})) {
      if (!DIM_IDS.includes(d) || typeof v !== 'number') continue;
      sal[d] += v;
    }
    byQuestion.push({ id: q.id, key, label: opt.label, informative: true, delta });
  }

  // 收缩：单维累计对数似然比压到 ±1.8（概率约 0.14–0.86），避免题量堆叠出武断先验
  const LIMIT = 1.8;
  const dims = {};
  for (const d of DIM_IDS) {
    const l = LIMIT * Math.tanh(raw[d] / LIMIT);
    // salience 基线 0.5，按增量做 tanh 压缩到 0.1–0.9，避免多题叠加后长期顶格
    const s = clamp(0.5 + 0.30 * Math.tanh(sal[d]), 0.1, 0.9);
    dims[d] = {
      logit: Number(l.toFixed(4)),
      prob: Number(sigmoid(l).toFixed(4)),
      score: Math.round(100 * sigmoid(l)),
      salience: Number(s.toFixed(3)),
      n: counts[d],
    };
  }
  const total = SURVEY.length;
  return {
    dims, answered, informative,
    total,
    unanswered: total - answered,
    skipped: answered - informative,
    reliability: Number((informative / total).toFixed(3)),
    goal, mode, byQuestion,
  };
}

/**
 * 单维后验：先验赔率 × 命盘似然（贝叶斯因子）。
 * @param {number} chartScore 引擎原始合成评分 0–100
 * @param {{logit:number}} priorDim computePrior().dims[dim]
 * @param {number} [k=0.55] 命盘似然权重（0=完全听先验，1=原始盘面权重最大）
 * @returns {{chartLogit:number,bayesFactor:number,priorProb:number,postLogit:number,postProb:number,postScore:number,shift:number}}
 */
export function posteriorFor(chartScore, priorDim, k = 0.55) {
  const chartLogit = logit(chartScore / 100);
  const priorLogit = priorDim?.logit ?? 0;
  const priorProb = sigmoid(priorLogit);
  const bf = Math.exp(k * chartLogit);
  const postLogit = priorLogit + k * chartLogit;
  const postProb = sigmoid(postLogit);
  const postScore = Math.round(100 * postProb);
  return {
    chartLogit: Number(chartLogit.toFixed(4)),
    bayesFactor: Number(bf.toFixed(3)),
    priorProb: Number(priorProb.toFixed(3)),
    postLogit: Number(postLogit.toFixed(4)),
    postProb: Number(postProb.toFixed(3)),
    postScore,
    shift: postScore - Math.round(chartScore),
  };
}

/** 无问卷时的平坦先验（保持向后兼容） */
export function flatPrior() {
  const dims = {};
  for (const d of DIM_IDS) dims[d] = { logit: 0, prob: 0.5, score: 50, salience: 0.5, n: 0 };
  return { dims, answered: 0, informative: 0, total: SURVEY.length, unanswered: SURVEY.length, skipped: 0, reliability: 0, goal: null, mode: null, byQuestion: [] };
}

export function validateAnswers(answers = {}) {
  const errs = [];
  for (const [qid, key] of Object.entries(answers)) {
    const q = questionById(qid);
    if (!q) { errs.push(`未知题号 ${qid}`); continue; }
    if (!q.options.some(o => o.key === key)) errs.push(`${qid} 无选项 "${key}"`);
  }
  return errs;
}

export function printSurveyText() {
  const out = [];
  out.push(`# ${SURVEY_META.title}（共 ${SURVEY.length} 题）`, '');
  out.push(...SURVEY_META.rules.map(r => `- ${r}`), '');
  let cur = '';
  for (const q of SURVEY) {
    if (q.group !== cur) { cur = q.group; out.push('', `## ${cur}`, ''); }
    out.push(`**${q.id}** ${q.text}`);
    out.push(`> 为什么问：${q.why}`);
    q.options.forEach((o, i) => out.push(`  ${i + 1}. ${o.label}`));
    out.push('');
  }
  return out.join('\n');
}
