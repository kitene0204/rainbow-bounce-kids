/**
 * Kid-friendly themes, power-up items, difficulty presets, and progressive stage builder.
 */

export const THEMES = {
  snacks: {
    id: 'snacks',
    name: '달콤 간식',
    emoji: '🍓',
    skyTop: '#bae6fd',
    skyMid: '#e0f2fe',
    skyBot: '#fef3c7',
    items: [
      { label: '딸기', emoji: '🍓', color: '#ff6b8b', rim: '#f43f5e' },
      { label: '사과', emoji: '🍎', color: '#fb7185', rim: '#e11d48' },
      { label: '바나나', emoji: '🍌', color: '#facc15', rim: '#ca8a04' },
      { label: '포도', emoji: '🍇', color: '#a78bfa', rim: '#7c3aed' },
      { label: '도넛', emoji: '🍩', color: '#f472b6', rim: '#db2777' },
      { label: '컵케이크', emoji: '🧁', color: '#fb923c', rim: '#ea580c' },
      { label: '마카롱', emoji: '🍡', color: '#34d399', rim: '#059669' },
      { label: '말랑젤리', emoji: '🍮', color: '#38bdf8', rim: '#0284c7' }
    ]
  },
  balloons: {
    id: 'balloons',
    name: '풍선 나라',
    emoji: '🎈',
    skyTop: '#bfdbfe',
    skyMid: '#ede9fe',
    skyBot: '#fae8ff',
    items: [
      { label: '빨강풍선', emoji: '🎈', color: '#fb7185', rim: '#e11d48' },
      { label: '하트풍선', emoji: '🩷', color: '#f472b6', rim: '#db2777' },
      { label: '해님풍선', emoji: '💛', color: '#facc15', rim: '#ca8a04' },
      { label: '하늘풍선', emoji: '🩵', color: '#38bdf8', rim: '#0284c7' },
      { label: '보라풍선', emoji: '💜', color: '#a78bfa', rim: '#7c3aed' },
      { label: '별풍선', emoji: '🌟', color: '#fbbf24', rim: '#d97706' },
      { label: '민트풍선', emoji: '💚', color: '#34d399', rim: '#059669' },
      { label: '구름풍선', emoji: '☁️', color: '#60a5fa', rim: '#2563eb' }
    ]
  },
  toys: {
    id: 'toys',
    name: '장난감 친구',
    emoji: '🧸',
    skyTop: '#fef08a',
    skyMid: '#e0f2fe',
    skyBot: '#dcfce7',
    items: [
      { label: '곰돌이', emoji: '🧸', color: '#f59e0b', rim: '#b45309' },
      { label: '아기오리', emoji: '🐥', color: '#facc15', rim: '#ca8a04' },
      { label: '칙칙기차', emoji: '🚂', color: '#38bdf8', rim: '#0284c7' },
      { label: '바람개비', emoji: '🪅', color: '#f472b6', rim: '#db2777' },
      { label: '별블록', emoji: '🧩', color: '#34d399', rim: '#059669' },
      { label: '무지개팽이', emoji: '🪀', color: '#a78bfa', rim: '#7c3aed' },
      { label: '로켓장난감', emoji: '🚀', color: '#fb7185', rim: '#e11d48' },
      { label: '공룡친구', emoji: '🦖', color: '#4ade80', rim: '#16a34a' }
    ]
  }
};

export const ITEM_TYPES = {
  wide: {
    id: 'wide',
    emoji: '☁️',
    label: '길어져라!',
    shortDesc: '구름이 넓어져요',
    color: '#0ea5e9',
    bg: '#e0f2fe',
    duration: 16,
    weight: 23
  },
  multi: {
    id: 'multi',
    emoji: '🌈',
    label: '공 3개!',
    shortDesc: '탱탱볼이 3개!',
    color: '#ec4899',
    bg: '#fce7f3',
    duration: 0,
    weight: 16
  },
  super: {
    id: 'super',
    emoji: '🔥',
    label: '슈퍼볼!',
    shortDesc: '멈추지 않고 뚫어요',
    color: '#f97316',
    bg: '#ffedd5',
    duration: 10,
    weight: 13
  },
  giant: {
    id: 'giant',
    emoji: '🎈',
    label: '왕구슬!',
    shortDesc: '탱탱볼이 커져요',
    color: '#8b5cf6',
    bg: '#ede9fe',
    duration: 12,
    weight: 15
  },
  bridge: {
    id: 'bridge',
    emoji: '🌉',
    label: '무지개다리!',
    shortDesc: '바닥 안전 다리',
    color: '#10b981',
    bg: '#d1fae5',
    duration: 14,
    weight: 14
  },
  slow: {
    id: 'slow',
    emoji: '🐢',
    label: '천천히!',
    shortDesc: '공이 느긋해져요',
    color: '#06b6d4',
    bg: '#cffafe',
    duration: 12,
    weight: 12
  },
  magnet: {
    id: 'magnet',
    emoji: '🧲',
    label: '자석구름!',
    shortDesc: '구름에 착 붙어요',
    color: '#6366f1',
    bg: '#e0e7ff',
    duration: 14,
    weight: 10
  },
  heart: {
    id: 'heart',
    emoji: '💖',
    label: '하트+1!',
    shortDesc: '하트 1개 회복',
    color: '#e11d48',
    bg: '#ffe4e6',
    duration: 0,
    weight: 9
  }
};

export const DIFFICULTY_PRESETS = {
  sprout: {
    id: 'sprout',
    label: '🐥 새싹반 (쉬움)',
    speedMult: 0.80,
    paddleScale: 1.22,
    ballRadius: 15,
    dropBonus: 0.10,
    startHearts: 6
  },
  berry: {
    id: 'berry',
    label: '🐰 열매반 (보통)',
    speedMult: 1.00,
    paddleScale: 1.00,
    ballRadius: 13,
    dropBonus: 0.00,
    startHearts: 5
  },
  lion: {
    id: 'lion',
    label: '🦁 형님반 (도전)',
    speedMult: 1.18,
    paddleScale: 0.88,
    ballRadius: 12,
    dropBonus: -0.04,
    startHearts: 4
  }
};

export const PRAISE_WORDS = [
  '최고야! ✨',
  '멋져! 🌟',
  '대단해! 💖',
  '통통! 🎉',
  '와아! 🌈',
  '잘했어! 👏',
  '반짝반짝! ⭐'
];

const HANDCRAFTED_STAGES = [
  // Stage 1: Sweet Strawberry Field (3 x 8)
  {
    name: '달콤 딸기밭',
    speedFactor: 1.0,
    paddleBaseRatio: 0.22,
    dropRate: 0.36,
    wobbleAmp: 0,
    slideSpeed: 0,
    grid: [
      '11111111',
      '11111111',
      '.111111.'
    ]
  },
  // Stage 2: Rainbow Stairs (4 x 9, introduces 2-hit frost)
  {
    name: '무지개 계단',
    speedFactor: 1.08,
    paddleBaseRatio: 0.205,
    dropRate: 0.34,
    wobbleAmp: 0,
    slideSpeed: 0,
    grid: [
      '2.11111.2',
      '121111121',
      '112111211',
      '.1111111.'
    ]
  },
  // Stage 3: Donut Heart Castle (5 x 9, introduces gift & star-bomb)
  {
    name: '도넛 하트 성',
    speedFactor: 1.16,
    paddleBaseRatio: 0.195,
    dropRate: 0.34,
    wobbleAmp: 0,
    slideSpeed: 0,
    grid: [
      '.11...11.',
      '12G1.1G21',
      '111B1B111',
      '.1211121.',
      '...111...'
    ]
  },
  // Stage 4: Wobbly Jelly Wave (5 x 10, gentle wave bob)
  {
    name: '출렁 젤리 파도',
    speedFactor: 1.24,
    paddleBaseRatio: 0.185,
    dropRate: 0.32,
    wobbleAmp: 4.5,
    slideSpeed: 0,
    grid: [
      '21.1221.12',
      '1G11B1B1G1',
      '1211111121',
      '.11211211.',
      '..111111..'
    ]
  },
  // Stage 5: Sky Star Kingdom (6 x 10, sliding top row + 3-hit gift)
  {
    name: '하늘별 왕국',
    speedFactor: 1.32,
    paddleBaseRatio: 0.175,
    dropRate: 0.32,
    wobbleAmp: 2.5,
    slideSpeed: 28,
    grid: [
      '.2.G..G.2.',
      '2121111212',
      '11B2112B11',
      '1211G11121',
      '.11211211.',
      '...1111...'
    ]
  },
  // Stage 6: Rainbow Grand Festival (6 x 10)
  {
    name: '무지개 대축제',
    speedFactor: 1.38,
    paddleBaseRatio: 0.17,
    dropRate: 0.31,
    wobbleAmp: 4.0,
    slideSpeed: 24,
    grid: [
      '2G21B1B1G2',
      '1212112121',
      '11G1221G11',
      '211B11B112',
      '1211111121',
      '.11122111.'
    ]
  }
];

const PROCEDURAL_PATTERNS = [
  // Butterfly
  [
    '21..11..12',
    '1G211112G1',
    '11B1221B11',
    '1211111121',
    '.11.22.11.',
    '..1....1..'
  ],
  // Smiley Sun
  [
    '..2G11G2..',
    '.11111111.',
    '12B1111B21',
    '1111221111',
    '.12111121.',
    '..112211..'
  ],
  // Rainbow Arch
  [
    '..22G2G22.',
    '.21111112.',
    '21B1221B12',
    '111....111',
    '121....121',
    '11......11'
  ],
  // Candy Checker
  [
    '21G1B1G121',
    '1212121212',
    '211B22B112',
    '1G211112G1',
    '.12122121.',
    '..111111..'
  ],
  // Rocket
  [
    '....G2....',
    '...2112...',
    '..11BB11..',
    '.21122112.',
    '11G1111G11',
    '.11....11.'
  ]
];

export function getStageMeta(stageNum, difficultyKey = 'berry') {
  const preset = DIFFICULTY_PRESETS[difficultyKey] || DIFFICULTY_PRESETS.berry;
  if (stageNum <= HANDCRAFTED_STAGES.length) {
    const def = HANDCRAFTED_STAGES[stageNum - 1];
    return {
      stageNum,
      title: `${stageNum}단계 · ${def.name}`,
      shortName: def.name,
      grid: def.grid,
      speedFactor: def.speedFactor * preset.speedMult,
      paddleBaseRatio: def.paddleBaseRatio * preset.paddleScale,
      dropRate: Math.min(0.55, Math.max(0.22, def.dropRate + preset.dropBonus)),
      wobbleAmp: def.wobbleAmp,
      slideSpeed: def.slideSpeed
    };
  }

  const extra = stageNum - HANDCRAFTED_STAGES.length;
  const pattern = PROCEDURAL_PATTERNS[(extra - 1) % PROCEDURAL_PATTERNS.length];
  const speedFactor = Math.min(1.58, 1.38 + extra * 0.04) * preset.speedMult;
  const paddleBaseRatio = Math.max(0.155, 0.17 - extra * 0.004) * preset.paddleScale;

  return {
    stageNum,
    title: `${stageNum}단계 · 무한 구름나라`,
    shortName: '무한 구름나라',
    grid: pattern,
    speedFactor,
    paddleBaseRatio,
    dropRate: Math.min(0.45, Math.max(0.24, 0.30 + preset.dropBonus)),
    wobbleAmp: 3.5 + Math.min(3.5, extra * 0.5),
    slideSpeed: extra % 2 === 1 ? Math.min(38, 22 + extra * 2) : 0
  };
}

export function layoutTargets(targets, arenaW, arenaH) {
  if (!targets.length || arenaW <= 0 || arenaH <= 0) return;
  const cols = targets[0].cols;
  const rows = targets[0].rows;

  const sidePad = Math.max(20, arenaW * 0.048);
  const topPad = Math.max(54, arenaH * 0.092);
  const gapX = Math.max(6, Math.min(13, arenaW * 0.011));
  const gapY = Math.max(6, Math.min(12, arenaH * 0.014));

  const availW = arenaW - sidePad * 2 - gapX * (cols - 1);
  const w = Math.max(38, availW / cols);
  const maxGridH = arenaH * 0.43;
  const h = Math.max(28, Math.min(54, (maxGridH - gapY * (rows - 1)) / rows));

  const totalW = cols * w + (cols - 1) * gapX;
  const startX = (arenaW - totalW) * 0.5;

  for (const t of targets) {
    t.w = w;
    t.h = h;
    t.baseX = startX + t.col * (w + gapX);
    t.baseY = topPad + t.row * (h + gapY);
    t.x = t.baseX + (t.slideOffset || 0);
    t.y = t.baseY;
  }
}

export function buildStage(stageNum, difficultyKey, arenaW, arenaH) {
  const meta = getStageMeta(stageNum, difficultyKey);
  const grid = meta.grid;
  const rows = grid.length;
  const cols = grid[0].length;
  const targets = [];

  for (let r = 0; r < rows; r++) {
    const line = grid[r];
    for (let c = 0; c < cols; c++) {
      const ch = line[c];
      if (!ch || ch === '.') continue;

      let kind = 'normal';
      let hp = 1;
      if (ch === '2') {
        kind = 'frost';
        hp = 2;
      } else if (ch === 'G') {
        kind = 'gift';
        hp = stageNum >= 5 ? 3 : 2;
      } else if (ch === 'B') {
        kind = 'bomb';
        hp = 1;
      }

      targets.push({
        id: `${stageNum}-${r}-${c}`,
        row: r,
        col: c,
        rows,
        cols,
        kind,
        hp,
        maxHp: hp,
        variantIdx: (r * 3 + c) % 8,
        baseX: 0,
        baseY: 0,
        x: 0,
        y: 0,
        w: 60,
        h: 36,
        alive: true,
        hitFlash: 0,
        wobblePhase: c * 0.65 + r * 0.45,
        slideRow: meta.slideSpeed > 0 && r === 0,
        slideOffset: 0
      });
    }
  }

  layoutTargets(targets, arenaW, arenaH);
  return { meta, targets };
}
