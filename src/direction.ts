import { options } from './joins.ts'
import { z } from 'zod'

// A style carries decisions and relative time, never a line of dialogue or a file.
export const modes = ['comedy', 'case', 'chapter', 'rush'] as const
export const roles = ['setup', 'clue', 'reaction', 'payoff'] as const
export const roleNames = { setup: '开场', clue: '线索', reaction: '反应', payoff: '揭晓' }
export const labels = { comedy: '接个梗', case: '现场笔记', chapter: '正中剧场', rush: '红黑突袭' }
export const signatures = {
  comedy: '综艺反应',
  case: '推理综艺',
  chapter: '对称喜剧',
  rush: '漫画快切',
}
export const sounds = ['pop', 'paper', 'shutter', 'swipe', 'stamp', 'tap', 'hush', 'none'] as const
export const soundNames = {
  pop: '弹出',
  paper: '翻页',
  shutter: '快门',
  swipe: '掠过',
  stamp: '落印',
  tap: '轻点',
  hush: '擦过',
  none: '静音',
}
const mode = z.enum(modes),
  role = z.enum(roles),
  unit = z.number().min(0).max(1)
export type Mode = (typeof modes)[number]
export type Role = (typeof roles)[number]
export const beatSpec = z.strictObject({
  role,
  path: z
    .array(z.tuple([z.int().nonnegative(), unit, unit]))
    .min(2)
    .max(180)
    .refine((a) => a.every((p, i) => !i || p[0] > a[i - 1][0]))
    .optional(),
  cut: z.enum(options).optional(),
  frames: z.int().min(4).max(30).optional(),
  text: z.string().max(24).default(''),
  x: unit.default(0.5),
  y: unit.default(0.5),
  offset: z.int().nonnegative().default(0),
  span: z.int().positive().optional(),
  sound: z.enum(sounds).optional(),
  hit: unit.optional(),
})
export const directionSpec = z.strictObject({
  version: z.literal(1),
  edition: z.literal(2).optional(),
  visual: mode,
  motion: z.strictObject({ kind: z.enum(['bounce', 'scan', 'still', 'slash']), amount: unit }),
  audio: z.strictObject({
    gain: unit,
    hits: z.record(role, z.strictObject({ sound: z.enum(sounds), at: unit })),
  }),
  edit: z.strictObject({
    cut: z.enum(options),
    frames: z.int().min(4).max(30).optional(),
    lengths: z.record(role, z.int().min(6).max(720)),
  }),
  story: z.strictObject({
    order: z
      .array(role)
      .length(4)
      .refine((a) => new Set(a).size === 4),
    intent: z.string().max(90),
  }),
})
export type Direction = z.infer<typeof directionSpec>
export type Beat = z.infer<typeof beatSpec>
export type Foley = (typeof sounds)[number]
export const recipes: Record<Mode, Direction> = {
  comedy: recipe(
    'comedy',
    'bounce',
    'snap',
    ['reaction', 'setup', 'clue', 'payoff'],
    [34, 36, 34, 52],
    ['tap', 'swipe', 'pop', 'stamp'],
    [0.16, 0.09, 0.24, 0.33],
    '先给反应，回看前因，最后让花字晚一拍。',
  ),
  case: recipe(
    'case',
    'scan',
    'detective',
    ['clue', 'setup', 'reaction', 'payoff'],
    [44, 57, 54, 49],
    ['paper', 'shutter', 'hush', 'stamp'],
    [0.04, 0.33, 0.48, 0.22],
    '放大疑点，翻看底片，把最后一帧留作证物。',
  ),
  chapter: recipe(
    'chapter',
    'still',
    'matinee',
    ['setup', 'reaction', 'clue', 'payoff'],
    [60, 60, 60, 72],
    ['paper', 'tap', 'none', 'tap'],
    [0.06, 0.04, 0.1, 0.65],
    '用机械翻牌、旋转和横移换景，结尾留一拍。',
  ),
  rush: recipe(
    'rush',
    'slash',
    'wedge',
    ['setup', 'clue', 'reaction', 'payoff'],
    [24, 22, 29, 45],
    ['swipe', 'shutter', 'swipe', 'stamp'],
    [0.12, 0.1, 0.15, 0.2],
    '给出目标，连续切入障碍和对手，定格结算。',
  ),
}
function recipe(
  visual: Mode,
  kind: Direction['motion']['kind'],
  cut: Direction['edit']['cut'],
  order: Role[],
  lengths: number[],
  fx: Foley[],
  hit: number[],
  intent: string,
) {
  return directionSpec.parse({
    version: 1,
    ...(visual === 'case' || visual === 'chapter' ? { edition: 2 } : {}),
    visual,
    motion: { kind, amount: 1 },
    audio: {
      gain: 0.62,
      hits: Object.fromEntries(roles.map((k, i) => [k, { sound: fx[i], at: hit[i] }])),
    },
    edit: {
      cut,
      ...(cut === 'matinee' ? { frames: 20 } : cut === 'detective' ? { frames: 16 } : {}),
      lengths: Object.fromEntries(roles.map((k, i) => [k, lengths[i]])),
    },
    story: { order, intent },
  })
}
export function roleAt(i: number, count: number): Role {
  if (count === 1) return 'setup'
  if (i === count - 1) return 'payoff'
  if (i === 0) return 'setup'
  return i % 2 ? 'clue' : 'reaction'
}
export function phase(d: Direction, beat: Beat, len: number) {
  const span = beat.span ?? len,
    offset = beat.offset
  const cue = d.audio.hits[beat.role]
  const sound = beat.sound ?? cue.sound
  const hit = Math.round((span - 1) * (beat.hit ?? cue.at)) - offset
  const end =
    hit + { pop: 6, paper: 10, shutter: 7, swipe: 8, stamp: 8, tap: 4, hush: 12, none: 0 }[sound]
  const label =
    Math.max(
      0,
      Math.min(
        span - 1,
        Math.floor(
          (d.motion.kind === 'scan' ? 0.22 : d.motion.kind === 'bounce' ? 0.18 : 0.08) * span,
        ),
      ),
    ) - offset
  return { span, offset, hit, sound, end, label }
}
