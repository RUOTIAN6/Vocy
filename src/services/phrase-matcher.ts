export type PhraseCategory = '常见短语' | '动词短语' | '地道俚语' | '习语表达'

export interface PhraseEntry {
  id: string
  canonical: string
  /** 可选自定义正则片段（支持不规则动词/复数变体），未填则按 canonical 词边界匹配 */
  pattern?: string
  category: PhraseCategory
  meaning: string
  usageNote?: string
  example?: string
}

export type PhraseSegment =
  | { kind: 'plain'; text: string }
  | { kind: 'phrase'; text: string; entry: PhraseEntry }

// 高覆盖高频英文短语、动词短语、习语与地道俚语词库（偏 YouTube 纪录片/播客/科技/日常对话）
export const PHRASE_ENTRIES: PhraseEntry[] = [
  // —— 纪录片 / 调查 / 诈骗 / 故事叙述高频表达 ——
  {
    id: 'when_it_comes_to',
    canonical: 'when it comes to',
    pattern: 'when it (?:comes|came) to',
    category: '常见短语',
    meaning: '当提到……；说到……；在……方面',
    usageNote: '后接名词、代词或动名词（doing）。',
    example: 'When it comes to scams, anyone can be a target. 说到诈骗，任何人都可能成为目标。',
  },
  {
    id: 'flip_the_script',
    canonical: 'flip the script',
    pattern: '(?:flip|flips|flipped|flipping) the script',
    category: '习语表达',
    meaning: '反客为主；彻底扭转局面',
    usageNote: '原指打破原有剧本套路，现常用于反转剧情或策略。',
    example: 'We decided to flip the script on the scammer. 我们决定对骗子反客为主。',
  },
  {
    id: 'romance_scam',
    canonical: 'romance scam',
    pattern: 'romance scams?',
    category: '常见短语',
    meaning: '杀猪盘；情感/婚恋诈骗',
    usageNote: '指在交友软件或社交媒体上假装恋爱进行诈骗。',
  },
  {
    id: 'black_market',
    canonical: 'black market',
    pattern: 'black markets?',
    category: '常见短语',
    meaning: '黑市；地下非法交易市场',
    example: "I've been covering black markets for years. 我从事黑市报道很多年了。",
  },
  {
    id: 'life_savings',
    canonical: 'life savings',
    category: '常见短语',
    meaning: '毕生积蓄；全部存款',
    usageNote: '通常用复数形式 savings，常搭配 wipe out / access。',
  },
  {
    id: 'con_artist',
    canonical: 'con artist',
    pattern: 'con artists?',
    category: '地道俚语',
    meaning: '诈骗犯；老千；骗术高手',
    usageNote: 'con 为 confidence 的缩略，指靠博取信任行骗的人。',
  },
  {
    id: 'rip_off',
    canonical: 'rip off',
    pattern: '(?:rip|rips|ripped|ripping) (?:someone |him |her |them |me |us )?off|rip-off',
    category: '地道俚语',
    meaning: '宰客；欺诈；敲竹杠',
    usageNote: '作名词 rip-off 指“坑人的高价货/骗局”。',
  },
  {
    id: 'fall_for',
    canonical: 'fall for',
    pattern: '(?:fall|falls|fell|fallen|falling) for',
    category: '动词短语',
    meaning: '上当受骗；信以为真；（口语）爱上某人',
    example: "Don't fall for too-good-to-be-true promises. 别相信好得不真实的承诺。",
  },
  {
    id: 'red_flag',
    canonical: 'red flag',
    pattern: 'red flags?',
    category: '地道俚语',
    meaning: '危险信号；预警；不对劲的苗头',
    usageNote: '在感情、职场、防骗话题中极高频。',
  },
  {
    id: 'too_good_to_be_true',
    canonical: 'too good to be true',
    category: '习语表达',
    meaning: '好得让人难以置信（往往有猫腻）',
  },
  {
    id: 'get_away_with',
    canonical: 'get away with',
    pattern: '(?:get|gets|got|getting) away with',
    category: '动词短语',
    meaning: '做了坏事却逃脱惩罚；蒙混过关',
  },
  {
    id: 'in_real_life',
    canonical: 'in real life',
    category: '常见短语',
    meaning: '在现实生活中；线下真人（常缩写为 IRL）',
  },
  {
    id: 'for_the_first_time',
    canonical: 'for the first time',
    category: '常见短语',
    meaning: '第一次；有史以来首次',
  },
  {
    id: 'a_little_over',
    canonical: 'a little over',
    category: '常见短语',
    meaning: '略微超过；比……多一点',
    example: 'It was a little over 24K. 大概略微超过两万四千美元。',
  },
  {
    id: 'dozens_of',
    canonical: 'dozens of',
    category: '常见短语',
    meaning: '几十个；许多；大量',
    usageNote: '常用来强调数量很多但不必精确。',
  },
  {
    id: 'hundreds_of',
    canonical: 'hundreds of',
    category: '常见短语',
    meaning: '数百个；成百上千',
  },
  {
    id: 'thousands_of',
    canonical: 'thousands of',
    category: '常见短语',
    meaning: '数千个；成千上万',
  },
  {
    id: 'millions_of',
    canonical: 'millions of',
    category: '常见短语',
    meaning: '数以百万计的',
  },
  {
    id: 'reach_out',
    canonical: 'reach out',
    pattern: '(?:reach|reaches|reached|reaching) out',
    category: '动词短语',
    meaning: '主动联系；伸出援手；接洽',
    usageNote: '商务邮件和日常口语中代替 contact 的地道表达。',
  },
  {
    id: 'access_to',
    canonical: 'access to',
    category: '常见短语',
    meaning: '接触……的机会；访问/动用……的权限',
  },
  {
    id: 'still_rolling',
    canonical: 'still rolling',
    category: '地道俚语',
    meaning: '（摄影机）还在继续录制；仍在拍摄中',
    usageNote: '影视片场常用口语。',
  },
  {
    id: 'fake_profile',
    canonical: 'fake profile',
    pattern: 'fake profiles?',
    category: '常见短语',
    meaning: '虚假账号；伪造的个人资料',
  },
  {
    id: 'go_down',
    canonical: 'go down',
    pattern: '(?:go|goes|went|going) down',
    category: '动词短语',
    meaning: '（口语）发生，进行；下降；被抓',
  },
  {
    id: 'track_down',
    canonical: 'track down',
    pattern: '(?:track|tracks|tracked|tracking) down',
    category: '动词短语',
    meaning: '追查到；顺藤摸瓜找到',
  },
  {
    id: 'hunt_down',
    canonical: 'hunt down',
    pattern: '(?:hunt|hunts|hunted|hunting) down',
    category: '动词短语',
    meaning: '搜寻并抓获；追踪到底',
  },
  {
    id: 'hand_over',
    canonical: 'hand over',
    pattern: '(?:hand|hands|handed|handing) over',
    category: '动词短语',
    meaning: '交出；移交；转交',
  },
  {
    id: 'walk_away',
    canonical: 'walk away',
    pattern: '(?:walk|walks|walked|walking) away',
    category: '动词短语',
    meaning: '抽身离开；置身事外；放弃纠缠',
  },
  {
    id: 'rip_apart',
    canonical: 'rip apart',
    pattern: '(?:rip|rips|ripped|ripping) apart',
    category: '动词短语',
    meaning: '彻底撕毁；摧毁；严厉批评',
  },
  {
    id: 'wire_transfer',
    canonical: 'wire transfer',
    pattern: 'wire transfers?',
    category: '常见短语',
    meaning: '电汇；银行跨行转账',
  },
  {
    id: 'launder_money',
    canonical: 'money laundering',
    pattern: 'money laundering|launder(?:ed|ing|s)? money',
    category: '常见短语',
    meaning: '洗钱（将非法所得合法化）',
  },

  // —— YouTube 口语 / 播客 / 评论极高频短语 ——
  {
    id: 'get_it',
    canonical: 'get it',
    pattern: '(?:get|gets|got|getting) it',
    category: '地道俚语',
    meaning: '明白；理解；懂了',
    usageNote: '非常自然的口语表达，等价于 understand it。',
  },
  {
    id: 'figure_out',
    canonical: 'figure out',
    pattern: '(?:figure|figures|figured|figuring) out',
    category: '动词短语',
    meaning: '弄清楚；想明白；解决',
  },
  {
    id: 'find_out',
    canonical: 'find out',
    pattern: '(?:find|finds|found|finding) out',
    category: '动词短语',
    meaning: '发现；查明；得知',
  },
  {
    id: 'break_down',
    canonical: 'break down',
    pattern: '(?:break|breaks|broke|broken|breaking) down',
    category: '动词短语',
    meaning: '拆解分析；分解说明；（机器）出故障；（情绪）崩溃',
  },
  {
    id: 'make_sense',
    canonical: 'make sense',
    pattern: '(?:make|makes|made|making) sense',
    category: '常见短语',
    meaning: '有道理；说得通；易于理解',
  },
  {
    id: 'end_up',
    canonical: 'end up',
    pattern: '(?:end|ends|ended|ending) up',
    category: '动词短语',
    meaning: '最终变成；结果……；落得',
    usageNote: '常接动名词 doing 或地点/状态。',
  },
  {
    id: 'turn_out',
    canonical: 'turn out',
    pattern: '(?:turn|turns|turned|turning) out',
    category: '动词短语',
    meaning: '结果是；证明是；原来',
  },
  {
    id: 'come_up_with',
    canonical: 'come up with',
    pattern: '(?:come|comes|came|coming) up with',
    category: '动词短语',
    meaning: '想出（主意/方案）；筹集（资金）',
  },
  {
    id: 'come_across',
    canonical: 'come across',
    pattern: '(?:come|comes|came|coming) across',
    category: '动词短语',
    meaning: '偶然遇到/发现；给人……印象',
  },
  {
    id: 'pull_off',
    canonical: 'pull off',
    pattern: '(?:pull|pulls|pulled|pulling) off',
    category: '动词短语',
    meaning: '成功做到（高难度的事）；顺利完成',
  },
  {
    id: 'give_up',
    canonical: 'give up',
    pattern: '(?:give|gives|gave|given|giving) up',
    category: '动词短语',
    meaning: '放弃；认输；戒掉',
  },
  {
    id: 'give_in',
    canonical: 'give in',
    pattern: '(?:give|gives|gave|giving) in',
    category: '动词短语',
    meaning: '屈服；妥协；让步',
  },
  {
    id: 'hold_on',
    canonical: 'hold on',
    pattern: '(?:hold|holds|held|holding) on',
    category: '动词短语',
    meaning: '等一下；坚持住；抓紧',
  },
  {
    id: 'hang_out',
    canonical: 'hang out',
    pattern: '(?:hang|hangs|hung|hanging) out',
    category: '地道俚语',
    meaning: '（和朋友）闲逛；待在一起；放松消遣',
  },
  {
    id: 'check_out',
    canonical: 'check out',
    pattern: '(?:check|checks|checked|checking) out',
    category: '动词短语',
    meaning: '看看；了解/体验一下；结账退房',
  },
  {
    id: 'point_out',
    canonical: 'point out',
    pattern: '(?:point|points|pointed|pointing) out',
    category: '动词短语',
    meaning: '指出；点明；提醒注意',
  },
  {
    id: 'pick_up',
    canonical: 'pick up',
    pattern: '(?:pick|picks|picked|picking) up',
    category: '动词短语',
    meaning: '学会（语言/技能）；捡起；接人；好转',
  },
  {
    id: 'put_together',
    canonical: 'put together',
    pattern: '(?:put|puts|putting) together',
    category: '动词短语',
    meaning: '组装；拼凑；整理编写',
  },
  {
    id: 'take_over',
    canonical: 'take over',
    pattern: '(?:take|takes|took|taken|taking) over',
    category: '动词短语',
    meaning: '接管；掌控；取代',
  },
  {
    id: 'take_off',
    canonical: 'take off',
    pattern: '(?:take|takes|took|taking) off',
    category: '动词短语',
    meaning: '起飞；突然走红/腾飞；脱下',
  },
  {
    id: 'take_place',
    canonical: 'take place',
    pattern: '(?:take|takes|took|taking) place',
    category: '常见短语',
    meaning: '发生；举行；进行',
  },
  {
    id: 'take_advantage_of',
    canonical: 'take advantage of',
    pattern: '(?:take|takes|took|taking) advantage of',
    category: '常见短语',
    meaning: '利用（优势或他人的信任）；占便宜',
  },
  {
    id: 'keep_in_mind',
    canonical: 'keep in mind',
    pattern: '(?:keep|keeps|kept|keeping) (?:that |this |it )?in mind',
    category: '常见短语',
    meaning: '记住；放在心上；留意',
  },
  {
    id: 'bear_in_mind',
    canonical: 'bear in mind',
    category: '常见短语',
    meaning: '牢记；考虑到',
  },
  {
    id: 'make_sure',
    canonical: 'make sure',
    pattern: '(?:make|makes|made|making) sure',
    category: '常见短语',
    meaning: '确保；确认；务必',
  },
  {
    id: 'pay_attention',
    canonical: 'pay attention',
    pattern: '(?:pay|pays|paid|paying) attention(?: to)?',
    category: '常见短语',
    meaning: '注意；留心；关注',
  },
  {
    id: 'deal_with',
    canonical: 'deal with',
    pattern: '(?:deal|deals|dealt|dealing) with',
    category: '动词短语',
    meaning: '处理；应对；与……打交道',
  },
  {
    id: 'run_into',
    canonical: 'run into',
    pattern: '(?:run|runs|ran|running) into',
    category: '动词短语',
    meaning: '偶遇；碰到（困难/问题）',
  },
  {
    id: 'run_out_of',
    canonical: 'run out of',
    pattern: '(?:run|runs|ran|running) out of',
    category: '动词短语',
    meaning: '用完；耗尽',
  },
  {
    id: 'show_up',
    canonical: 'show up',
    pattern: '(?:show|shows|showed|showing) up',
    category: '动词短语',
    meaning: '出现；露面；如约到场',
  },
  {
    id: 'set_up',
    canonical: 'set up',
    pattern: '(?:set|sets|setting) up',
    category: '动词短语',
    meaning: '搭建；设置；创立；（俚语）设局陷害',
  },
  {
    id: 'sign_up',
    canonical: 'sign up',
    pattern: '(?:sign|signs|signed|signing) up',
    category: '动词短语',
    meaning: '注册；报名参加',
  },
  {
    id: 'stand_out',
    canonical: 'stand out',
    pattern: '(?:stand|stands|stood|standing) out',
    category: '动词短语',
    meaning: '脱颖而出；显眼；突出',
  },
  {
    id: 'catch_up',
    canonical: 'catch up',
    pattern: '(?:catch|catches|caught|catching) up',
    category: '动词短语',
    meaning: '赶上；叙旧聊近况',
  },
  {
    id: 'work_out',
    canonical: 'work out',
    pattern: '(?:work|works|worked|working) out',
    category: '动词短语',
    meaning: '行得通；顺利解决；锻炼健身；算出',
  },
  {
    id: 'go_through',
    canonical: 'go through',
    pattern: '(?:go|goes|went|gone|going) through',
    category: '动词短语',
    meaning: '经历（困难/过程）；仔细查看；通过',
  },
  {
    id: 'look_forward_to',
    canonical: 'look forward to',
    pattern: '(?:look|looks|looked|looking) forward to',
    category: '常见短语',
    meaning: '期待；盼望（后接名词或动名词）',
  },
  {
    id: 'look_into',
    canonical: 'look into',
    pattern: '(?:look|looks|looked|looking) into',
    category: '动词短语',
    meaning: '调查；深入研究',
  },
  {
    id: 'carry_out',
    canonical: 'carry out',
    pattern: '(?:carry|carries|carried|carrying) out',
    category: '动词短语',
    meaning: '执行；实施；开展（调查/计划）',
  },
  {
    id: 'depend_on',
    canonical: 'depend on',
    pattern: '(?:depend|depends|depended|depending) on',
    category: '动词短语',
    meaning: '取决于；依赖；依靠',
  },
  {
    id: 'focus_on',
    canonical: 'focus on',
    pattern: '(?:focus|focuses|focused|focusing) on',
    category: '动词短语',
    meaning: '专注于；聚焦于',
  },
  {
    id: 'rely_on',
    canonical: 'rely on',
    pattern: '(?:rely|relies|relied|relying) on',
    category: '动词短语',
    meaning: '依靠；信赖',
  },
  {
    id: 'get_rid_of',
    canonical: 'get rid of',
    pattern: '(?:get|gets|got|getting) rid of',
    category: '动词短语',
    meaning: '摆脱；去除；处理掉',
  },
  {
    id: 'get_used_to',
    canonical: 'get used to',
    pattern: '(?:get|gets|got|getting|be|am|is|are|was|were) used to',
    category: '常见短语',
    meaning: '习惯于（后接名词或动名词）',
  },
  {
    id: 'used_to',
    canonical: 'used to',
    category: '常见短语',
    meaning: '过去常常；曾经是（现在已不这样）',
  },
  {
    id: 'supposed_to',
    canonical: 'supposed to',
    category: '常见短语',
    meaning: '应该；按理说应该',
  },
  {
    id: 'be_able_to',
    canonical: 'able to',
    category: '常见短语',
    meaning: '能够；有能力做某事',
  },
  {
    id: 'at_the_end_of_the_day',
    canonical: 'at the end of the day',
    category: '习语表达',
    meaning: '归根结底；说到底；最终',
    usageNote: '英文播客与访谈总结观点时最常用的表达之一。',
  },
  {
    id: 'by_the_way',
    canonical: 'by the way',
    category: '常见短语',
    meaning: '顺便说一下；对了',
  },
  {
    id: 'on_the_other_hand',
    canonical: 'on the other hand',
    category: '常见短语',
    meaning: '另一方面（引出对比观点）',
  },
  {
    id: 'in_other_words',
    canonical: 'in other words',
    category: '常见短语',
    meaning: '换句话说；也就是说',
  },
  {
    id: 'in_terms_of',
    canonical: 'in terms of',
    category: '常见短语',
    meaning: '就……而言；在……方面',
  },
  {
    id: 'as_a_result',
    canonical: 'as a result',
    category: '常见短语',
    meaning: '结果；因此',
  },
  {
    id: 'as_well_as',
    canonical: 'as well as',
    category: '常见短语',
    meaning: '以及；和……一样；除……之外还',
  },
  {
    id: 'as_long_as',
    canonical: 'as long as',
    category: '常见短语',
    meaning: '只要（表达条件）',
  },
  {
    id: 'as_soon_as',
    canonical: 'as soon as',
    category: '常见短语',
    meaning: '一……就……',
  },
  {
    id: 'at_least',
    canonical: 'at least',
    category: '常见短语',
    meaning: '至少；起码',
  },
  {
    id: 'at_all',
    canonical: 'at all',
    category: '常见短语',
    meaning: '（否定/疑问句中）根本；一点也',
  },
  {
    id: 'right_away',
    canonical: 'right away',
    category: '常见短语',
    meaning: '立刻；马上',
  },
  {
    id: 'right_now',
    canonical: 'right now',
    category: '常见短语',
    meaning: '此刻；现在；马上',
  },
  {
    id: 'all_of_a_sudden',
    canonical: 'all of a sudden',
    category: '常见短语',
    meaning: '突然间；猛然',
  },
  {
    id: 'out_of_nowhere',
    canonical: 'out of nowhere',
    category: '地道俚语',
    meaning: '凭空冒出来；毫无征兆地',
  },
  {
    id: 'out_of_control',
    canonical: 'out of control',
    category: '常见短语',
    meaning: '失控；无法控制',
  },
  {
    id: 'in_fact',
    canonical: 'in fact',
    category: '常见短语',
    meaning: '事实上；其实',
  },
  {
    id: 'of_course',
    canonical: 'of course',
    category: '常见短语',
    meaning: '当然；自然',
  },
  {
    id: 'kind_of',
    canonical: 'kind of',
    category: '地道俚语',
    meaning: '有点儿；算是；某种程度上',
    usageNote: '口语里常弱读成 kinda。',
  },
  {
    id: 'sort_of',
    canonical: 'sort of',
    category: '地道俚语',
    meaning: '有点儿；差不多；某种意义上',
    usageNote: '口语里常弱读成 sorta。',
  },
  {
    id: 'a_bunch_of',
    canonical: 'a bunch of',
    category: '地道俚语',
    meaning: '一大堆；好些；一群',
  },
  {
    id: 'a_lot_of',
    canonical: 'a lot of',
    category: '常见短语',
    meaning: '许多；大量',
  },
  {
    id: 'no_wonder',
    canonical: 'no wonder',
    category: '常见短语',
    meaning: '难怪；怪不得',
  },
  {
    id: 'no_doubt',
    canonical: 'no doubt',
    category: '常见短语',
    meaning: '毫无疑问；肯定',
  },
  {
    id: 'for_sure',
    canonical: 'for sure',
    category: '地道俚语',
    meaning: '肯定；当然；确实',
  },
  {
    id: 'you_know',
    canonical: 'you know',
    category: '地道俚语',
    meaning: '你知道吗；嗯（口语衔接/填充词）',
  },
  {
    id: 'i_mean',
    canonical: 'I mean',
    category: '地道俚语',
    meaning: '我是说；我的意思是（口语补充说明）',
  },
  {
    id: 'by_chance',
    canonical: 'by chance',
    category: '常见短语',
    meaning: '偶然；碰巧',
  },
  {
    id: 'on_purpose',
    canonical: 'on purpose',
    category: '常见短语',
    meaning: '故意地；有意地',
  },
  {
    id: 'in_charge_of',
    canonical: 'in charge of',
    category: '常见短语',
    meaning: '负责；掌管',
  },
  {
    id: 'no_idea',
    canonical: 'no idea',
    category: '地道俚语',
    meaning: '完全不知道；毫无头绪',
  },
  {
    id: 'fair_enough',
    canonical: 'fair enough',
    category: '地道俚语',
    meaning: '有道理；说得过去；行吧',
  },
  {
    id: 'big_deal',
    canonical: 'big deal',
    category: '地道俚语',
    meaning: '大事；了不起的事（否定句常表“没什么大不了”）',
  },
  {
    id: 'piece_of_cake',
    canonical: 'piece of cake',
    category: '习语表达',
    meaning: '小菜一碟；非常容易',
  },
  {
    id: 'break_the_ice',
    canonical: 'break the ice',
    pattern: '(?:break|breaks|broke|breaking) the ice',
    category: '习语表达',
    meaning: '打破僵局；缓解尴尬气氛',
  },
  {
    id: 'on_the_same_page',
    canonical: 'on the same page',
    category: '习语表达',
    meaning: '达成共识；想法一致',
  },
  {
    id: 'game_changer',
    canonical: 'game changer',
    pattern: 'game[- ]changers?',
    category: '地道俚语',
    meaning: '颠覆性事物；改变游戏规则的关键因素',
  },
  {
    id: 'deep_dive',
    canonical: 'deep dive',
    pattern: 'deep[- ]dives?',
    category: '地道俚语',
    meaning: '深度剖析；全面深入探讨',
  },
  {
    id: 'low_key',
    canonical: 'low-key',
    pattern: 'low[- ]key',
    category: '地道俚语',
    meaning: '低调的；（口语）其实有点儿，隐约',
  },
  {
    id: 'no_brainer',
    canonical: 'no-brainer',
    pattern: 'no[- ]brainers?',
    category: '地道俚语',
    meaning: '无需多想的决定；显而易见的好选择',
  },
  {
    id: 'rule_of_thumb',
    canonical: 'rule of thumb',
    category: '习语表达',
    meaning: '经验法则；粗略但实用的准则',
  },
  {
    id: 'trial_and_error',
    canonical: 'trial and error',
    category: '习语表达',
    meaning: '反复试错；摸索尝试',
  },
  {
    id: 'pros_and_cons',
    canonical: 'pros and cons',
    category: '常见短语',
    meaning: '利弊；优缺点',
  },
  {
    id: 'step_by_step',
    canonical: 'step by step',
    category: '常见短语',
    meaning: '一步一步地；循序渐进地',
  },
  {
    id: 'sooner_or_later',
    canonical: 'sooner or later',
    category: '常见短语',
    meaning: '迟早；早晚',
  },
  {
    id: 'more_or_less',
    canonical: 'more or less',
    category: '常见短语',
    meaning: '或多或少；大约；差不多',
  },
  {
    id: 'now_and_then',
    canonical: 'now and then',
    category: '常见短语',
    meaning: '时不时地；偶尔',
  },
  {
    id: 'once_in_a_while',
    canonical: 'once in a while',
    category: '常见短语',
    meaning: '偶尔；有时',
  },
  {
    id: 'in_the_long_run',
    canonical: 'in the long run',
    category: '习语表达',
    meaning: '从长远来看',
  },
  {
    id: 'in_the_meantime',
    canonical: 'in the meantime',
    category: '常见短语',
    meaning: '在此期间；与此同时',
  },
  {
    id: 'for_granted',
    canonical: 'take for granted',
    pattern: '(?:take|takes|took|taken|taking) [^,.!?]{1,20} for granted|for granted',
    category: '习语表达',
    meaning: '认为理所当然；不懂珍惜',
  },
  {
    id: 'in_trouble',
    canonical: 'in trouble',
    category: '常见短语',
    meaning: '陷入麻烦；处于困境',
  },
  {
    id: 'blown_away',
    canonical: 'blown away',
    category: '地道俚语',
    meaning: '大为震撼；惊艳到说不出话',
  },
  {
    id: 'freak_out',
    canonical: 'freak out',
    pattern: '(?:freak|freaks|freaked|freaking) out',
    category: '地道俚语',
    meaning: '崩溃；吓坏；激动失控',
  },
  {
    id: 'mess_up',
    canonical: 'mess up',
    pattern: '(?:mess|messes|messed|messing) up',
    category: '地道俚语',
    meaning: '搞砸；弄乱；犯错',
  },
  {
    id: 'screw_up',
    canonical: 'screw up',
    pattern: '(?:screw|screws|screwed|screwing) up',
    category: '地道俚语',
    meaning: '（口语）搞砸；闯祸',
  },
  {
    id: 'move_on',
    canonical: 'move on',
    pattern: '(?:move|moves|moved|moving) on',
    category: '动词短语',
    meaning: '往前看；翻篇；继续下一个话题',
  },
  {
    id: 'slow_down',
    canonical: 'slow down',
    pattern: '(?:slow|slows|slowed|slowing) down',
    category: '动词短语',
    meaning: '放慢速度；冷静下来',
  },
  {
    id: 'calm_down',
    canonical: 'calm down',
    pattern: '(?:calm|calms|calmed|calming) down',
    category: '动词短语',
    meaning: '冷静下来；平复情绪',
  },
  {
    id: 'give_it_a_try',
    canonical: 'give it a try',
    pattern: '(?:give|gives|gave|giving) (?:it|this) a (?:try|shot)',
    category: '地道俚语',
    meaning: '试一试；尝试一下',
  },
  {
    id: 'make_up',
    canonical: 'make up',
    pattern: '(?:make|makes|made|making) up',
    category: '动词短语',
    meaning: '编造（借口/故事）；和好；构成',
  },
  {
    id: 'leave_behind',
    canonical: 'leave behind',
    pattern: '(?:leave|leaves|left|leaving) behind',
    category: '动词短语',
    meaning: '留下；抛在身后；忘带',
  },
  {
    id: 'get_caught',
    canonical: 'get caught',
    pattern: '(?:get|gets|got|getting) caught',
    category: '常见短语',
    meaning: '被抓个正着；被识破',
  },
  {
    id: 'come_clean',
    canonical: 'come clean',
    pattern: '(?:come|comes|came|coming) clean',
    category: '习语表达',
    meaning: '坦白真相；和盘托出',
  },
  {
    id: 'behind_the_scenes',
    canonical: 'behind the scenes',
    category: '习语表达',
    meaning: '在幕后；背地里',
  },
  {
    id: 'head_over_heels',
    canonical: 'head over heels',
    category: '习语表达',
    meaning: '神魂颠倒；深深爱上',
  },
  {
    id: 'cut_corners',
    canonical: 'cut corners',
    pattern: '(?:cut|cuts|cutting) corners',
    category: '习语表达',
    meaning: '偷工减料；走捷径省事',
  },
  {
    id: 'in_front_of',
    canonical: 'in front of',
    category: '常见短语',
    meaning: '在……面前；在……前面',
  },
  {
    id: 'instead_of',
    canonical: 'instead of',
    category: '常见短语',
    meaning: '而不是；代替',
  },
  {
    id: 'because_of',
    canonical: 'because of',
    category: '常见短语',
    meaning: '因为；由于',
  },
  {
    id: 'a_couple_of',
    canonical: 'a couple of',
    category: '常见短语',
    meaning: '两三个；几个',
  },
  {
    id: 'more_than',
    canonical: 'more than',
    category: '常见短语',
    meaning: '超过；不止；非常',
  },
  {
    id: 'less_than',
    canonical: 'less than',
    category: '常见短语',
    meaning: '少于；不到',
  },
  {
    id: 'even_though',
    canonical: 'even though',
    category: '常见短语',
    meaning: '尽管；虽然',
  },
  {
    id: 'such_as',
    canonical: 'such as',
    category: '常见短语',
    meaning: '例如；比如',
  },
  {
    id: 'so_far',
    canonical: 'so far',
    category: '常见短语',
    meaning: '到目前为止',
  },
  {
    id: 'by_the_time',
    canonical: 'by the time',
    category: '常见短语',
    meaning: '到……的时候',
  },
  {
    id: 'at_the_same_time',
    canonical: 'at the same time',
    category: '常见短语',
    meaning: '同时；另一方面',
  },
  {
    id: 'all_the_time',
    canonical: 'all the time',
    category: '常见短语',
    meaning: '一直；总是；每时每刻',
  },
  {
    id: 'turn_into',
    canonical: 'turn into',
    pattern: '(?:turn|turns|turned|turning) into',
    category: '动词短语',
    meaning: '变成；转化为',
  },
  {
    id: 'grow_up',
    canonical: 'grow up',
    pattern: '(?:grow|grows|grew|grown|growing) up',
    category: '动词短语',
    meaning: '长大；成长',
  },
  {
    id: 'look_like',
    canonical: 'look like',
    pattern: '(?:look|looks|looked|looking) like',
    category: '常见短语',
    meaning: '看起来像；好像',
  },
  {
    id: 'feel_like',
    canonical: 'feel like',
    pattern: '(?:feel|feels|felt|feeling) like',
    category: '常见短语',
    meaning: '感觉像是；想要（做某事）',
  },
  {
    id: 'sounds_like',
    canonical: 'sounds like',
    pattern: '(?:sound|sounds|sounded) like',
    category: '常见短语',
    meaning: '听起来像；似乎',
  },
  {
    id: 'get_back',
    canonical: 'get back',
    pattern: '(?:get|gets|got|getting) back',
    category: '动词短语',
    meaning: '回来；取回；回复',
  },
  {
    id: 'go_ahead',
    canonical: 'go ahead',
    pattern: '(?:go|goes|went|going) ahead',
    category: '动词短语',
    meaning: '请便；继续进行；先走一步',
  },
  {
    id: 'keep_going',
    canonical: 'keep going',
    pattern: '(?:keep|keeps|kept|keeping) going',
    category: '常见短语',
    meaning: '继续坚持；继续下去',
  },
]

function escapeRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// 按长度降序排序并编译为单个联合正则，保障最长短语优先且一次扫描极速完成
const SORTED_ENTRIES = [...PHRASE_ENTRIES].sort(
  (a, b) => b.canonical.length - a.canonical.length,
)

const ENTRY_BY_GROUP_NAME = new Map<string, PhraseEntry>()
const patternParts = SORTED_ENTRIES.map((entry, idx) => {
  const groupName = `p${idx}`
  ENTRY_BY_GROUP_NAME.set(groupName, entry)
  const expr = entry.pattern ?? escapeRegex(entry.canonical).replace(/\s+/g, '\\s+')
  return `(?<${groupName}>${expr})`
})

const COMBINED_PHRASE_REGEX = new RegExp(`\\b(?:${patternParts.join('|')})\\b`, 'gi')

/**
 * 识别字幕文本中的常见短语与俚语，切分为 plain / phrase 片段序列
 * NOTE: 保证所有片段的 text 拼接后与原始字幕 100% 严格一致，无丢失字符或重叠。
 */
export function segmentSubtitleWithPhrases(text: string): PhraseSegment[] {
  if (!text) return []

  const segments: PhraseSegment[] = []
  let lastIndex = 0
  COMBINED_PHRASE_REGEX.lastIndex = 0

  let match = COMBINED_PHRASE_REGEX.exec(text)
  while (match !== null) {
    const matchedText = match[0]
    const groups = match.groups
    let matchedEntry: PhraseEntry | undefined

    if (groups) {
      for (const [groupName, value] of Object.entries(groups)) {
        if (value !== undefined) {
          matchedEntry = ENTRY_BY_GROUP_NAME.get(groupName)
          break
        }
      }
    }

    if (matchedEntry && matchedText) {
      if (match.index > lastIndex) {
        segments.push({ kind: 'plain', text: text.slice(lastIndex, match.index) })
      }
      segments.push({
        kind: 'phrase',
        text: matchedText,
        entry: matchedEntry,
      })
      lastIndex = match.index + matchedText.length
    }

    match = COMBINED_PHRASE_REGEX.exec(text)
  }

  if (lastIndex < text.length) {
    segments.push({ kind: 'plain', text: text.slice(lastIndex) })
  }

  return segments
}
