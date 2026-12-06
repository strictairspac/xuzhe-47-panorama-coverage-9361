import type {
  Finding, Opening, OpenMode, Plan, PlanStep, Segment, ShowRecord, ShowState, Side, Venue,
} from '../core/types'

export const SIDES: Side[] = ['west', 'east']
export const SIDE_LABEL: Record<Side, string> = { west: '西屏', east: '东屏' }
export const VENUE_META: Record<Venue, { label: string; scene: string; seam: number }> = {
  old: { label: '旧场', scene: '旧庭院全景', seam: 0 },
  new: { label: '新场', scene: '新场两屏', seam: 9 },
}

export function clock(value: string) {
  return new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value))
}

/** 屏幕朝向对应环线上的哪一段。西屏在接缝左侧，东屏在接缝右侧，接缝随场次移动。 */
export function segmentsFor(venue: Venue, sides: Side[]): Segment[] {
  const { seam } = VENUE_META[venue]
  return sides.map(side => {
    const start = side === 'west' ? seam : seam + 180
    return { venue, side, start: ((start % 360) + 360) % 360, end: start + 180 }
  })
}

export function segmentLabel(segment: Segment) {
  const end = ((segment.end % 360) + 360) % 360
  return `${VENUE_META[segment.venue].label}${SIDE_LABEL[segment.side]} ${segment.start}°–${end}°`
}

export function isMixed(show: ShowState) {
  const west = show.screens.west
  const east = show.screens.east
  return west.status === 'lit' && east.status === 'lit' && west.venue !== east.venue
}

export function recordFor(show: ShowState, side: Side, venue: Venue): ShowRecord | undefined {
  return [...show.records].reverse().find(row => row.side === side && row.venue === venue)
}

/** 截至新场首次点亮（cutoffAt）之后才回传的旧场就绪记录属于迟到记录，不能放行。 */
export function isStale(record: ShowRecord, show: ShowState) {
  if (record.venue !== 'old' || !show.cutoffAt) return false
  return record.at >= show.cutoffAt
}

export type Readiness = { record?: ShowRecord; ok: boolean; stale: boolean; reason: string }

export function readiness(show: ShowState, side: Side, venue: Venue): Readiness {
  const record = recordFor(show, side, venue)
  if (!record) return { ok: false, stale: false, reason: `缺少${VENUE_META[venue].label}${SIDE_LABEL[side]}就绪记录。` }
  if (record.status !== 'ready') return { record, ok: false, stale: false, reason: `${record.label} 尚未就绪。` }
  if (isStale(record, show)) return { record, ok: false, stale: true, reason: `${record.label} 于 ${clock(record.at)} 回传，晚于新场点亮，属迟到记录，不能放行。` }
  return { record, ok: true, stale: false, reason: `${record.label}（${clock(record.at)}）。` }
}

function step(label: string, ok: boolean, detail: string): PlanStep {
  return { label, ok, detail }
}

/** 开法一：两屏继续放旧场，接缝停在 0°，观众可走完整一圈。 */
export function oldPlan(show: ShowState): Plan {
  const west = readiness(show, 'west', 'old')
  const east = readiness(show, 'east', 'old')
  const westScreen = show.screens.west
  const eastScreen = show.screens.east
  const sameOld = westScreen.status === 'lit' && westScreen.venue === 'old' && eastScreen.status === 'lit' && eastScreen.venue === 'old'
  const mixed = isMixed(show)
  const blockers: string[] = []
  if (!west.ok) blockers.push(west.reason)
  if (!east.ok) blockers.push(east.reason)
  if (!sameOld) blockers.push('两屏当前并不都在旧场点亮，旧场整圈走不成。')
  if (mixed) blockers.push('两屏混场：一边旧场一边新场，不能放行。')
  return {
    key: 'old',
    title: '继续放旧场',
    hint: '两屏保持旧庭院全景，接缝停在 0°，观众可走完整一圈。',
    segments: segmentsFor('old', SIDES),
    audience: '环线观众（整圈）',
    admitted: blockers.length === 0,
    blockers,
    steps: [
      step('旧场西屏就绪记录有效', west.ok, west.reason),
      step('旧场东屏就绪记录有效', east.ok, east.reason),
      step('两屏同属旧场并点亮', sameOld, sameOld ? '西屏、东屏都在旧场点亮。' : '屏幕状态不是两屏旧场全亮。'),
      step('没有混场', !mixed, mixed ? '检测到旧场与新场同时点亮。' : '两屏同一场次。'),
    ],
  }
}

/** 开法二：准点揭幕花架——先等旧西屏确认熄灭，再亮新东屏；北窗装片中，只放花架观众。 */
export function trellisPlan(show: ShowState): Plan {
  const east = readiness(show, 'east', 'new')
  const westScreen = show.screens.west
  const eastScreen = show.screens.east
  const westDark = westScreen.status === 'dark'
  const eastLit = eastScreen.status === 'lit' && eastScreen.venue === 'new'
  const westHoldsNew = westScreen.status === 'lit' && westScreen.venue === 'new'
  const mixed = isMixed(show)
  const blockers: string[] = []
  if (!east.ok) blockers.push(east.reason)
  if (!westDark) blockers.push(westHoldsNew ? '北窗屏已被点亮，花架揭幕只应亮东屏。' : '旧西屏尚未确认熄灭，不能点亮新东屏。')
  if (!eastLit) blockers.push('新东屏花架尚未点亮。')
  if (mixed) blockers.push('旧西屏仍亮而新东屏已亮新场：混场。')
  return {
    key: 'trellis',
    title: '准点揭幕花架',
    hint: '先等旧西屏确认熄灭，再亮新东屏；北窗装片中，只开东段、只放花架观众。',
    segments: segmentsFor('new', ['east']),
    audience: '仅花架观众（东段）',
    admitted: blockers.length === 0,
    blockers,
    steps: [
      step('新东屏花架就绪', east.ok, east.reason),
      step('旧西屏确认熄灭', westDark, westDark ? '西屏已黑，可以揭幕。' : '西屏仍亮，先熄灭再揭幕。'),
      step('新东屏随后点亮', eastLit, eastLit ? '东屏已切到新场花架。' : '旧西屏确认熄灭后，再点亮新东屏。'),
      step('北窗屏保持熄灭', !westHoldsNew, westHoldsNew ? '北窗屏被点亮，超出花架揭幕范围。' : '北窗仍在装片，保持熄灭。'),
    ],
  }
}

/** 开法三：新西屏北窗装好后，两屏同切新场，再开放整圈。 */
export function newLoopPlan(show: ShowState): Plan {
  const west = readiness(show, 'west', 'new')
  const east = readiness(show, 'east', 'new')
  const westScreen = show.screens.west
  const eastScreen = show.screens.east
  const bothNew = westScreen.status === 'lit' && westScreen.venue === 'new' && eastScreen.status === 'lit' && eastScreen.venue === 'new'
  const mixed = isMixed(show)
  const blockers: string[] = []
  if (!west.ok) blockers.push(west.reason)
  if (!east.ok) blockers.push(east.reason)
  if (!bothNew) blockers.push('新场两屏尚未同时点亮，环线还不完整。')
  if (mixed) blockers.push('两屏混场：不能一边旧场一边新场。')
  return {
    key: 'loop',
    title: '新西屏装好再开放环线',
    hint: '北窗装好后两屏同切新场，接缝移到 9° 再放整圈；迟到旧场记录不能顶替。',
    segments: segmentsFor('new', SIDES),
    audience: '环线观众（整圈新场）',
    admitted: blockers.length === 0,
    blockers,
    steps: [
      step('新西屏北窗装好就绪', west.ok, west.reason),
      step('新东屏花架保持就绪', east.ok, east.reason),
      step('两屏同属新场并点亮', bothNew, bothNew ? '西屏北窗、东屏花架都已亮。' : '等待新西屏装好并点亮。'),
      step('没有混场', !mixed, mixed ? '检测到两屏不同场次。' : '两屏同一场次。'),
    ],
  }
}

export function plans(show: ShowState): Plan[] {
  return [oldPlan(show), trellisPlan(show), newLoopPlan(show)]
}

export function findingsFor(show: ShowState): Finding[] {
  const out: Finding[] = []
  if (isMixed(show)) {
    out.push({ id: 'mixed', title: '两屏混场', detail: '旧场与新场同时点亮，接缝位置不同，画面会错位。', value: '禁止放行', tone: 'warn' })
  }
  for (const record of [...show.records].reverse()) {
    if (isStale(record, show) && record.status === 'ready') {
      out.push({ id: 'stale-' + record.id, title: '迟到就绪记录', detail: `${record.label}（${clock(record.at)}）晚于新场点亮，只能留档，不能放行。`, value: '拒收', tone: 'warn' })
    }
  }
  return out
}

export function findOpening(show: ShowState, mode: OpenMode): Opening | undefined {
  return show.openings.find(row => row.mode === mode)
}

export function seedShow(): ShowState {
  const now = Date.now()
  const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString()
  return {
    screens: {
      west: { side: 'west', venue: 'old', status: 'lit' },
      east: { side: 'east', venue: 'old', status: 'lit' },
    },
    records: [
      { id: 'R-OLD-W', side: 'west', venue: 'old', at: ago(80), status: 'ready', label: '旧场西屏就绪' },
      { id: 'R-OLD-E', side: 'east', venue: 'old', at: ago(80), status: 'ready', label: '旧场东屏就绪' },
      { id: 'R-NEW-E', side: 'east', venue: 'new', at: ago(20), status: 'ready', label: '新场东屏·花架就绪' },
      { id: 'R-NEW-W', side: 'west', venue: 'new', at: ago(20), status: 'installing', label: '新场西屏·北窗装片中' },
    ],
    openings: [],
    cutoffAt: null,
  }
}
