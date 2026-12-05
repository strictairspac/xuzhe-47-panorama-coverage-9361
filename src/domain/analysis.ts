import type { Finding, Item, Parameters, PlotBlock, Result } from '../core/types'

type Interval = { start: number; end: number }
const normalize = (degrees: number) => ((degrees % 360) + 360) % 360
const length = ({ start, end }: Interval) => end - start
const angle = (degrees: number) => `${Number(degrees.toFixed(1))}°`
const epsilon = 1e-8

function splitArc(center: number, width: number): Interval[] {
  const start = normalize(center - width / 2)
  const end = start + width
  return end <= 360 ? [{ start, end }] : [{ start, end: 360 }, { start: 0, end: end - 360 }]
}

function mergeArcs(arcs: Interval[]): Interval[] {
  const result: Interval[] = []
  for (const current of [...arcs].sort((a, b) => a.start - b.start)) {
    const previous = result.at(-1)
    if (previous && current.start <= previous.end + epsilon) previous.end = Math.max(current.end, previous.end)
    else result.push({ ...current })
  }
  return result
}

export function evaluate(items: Item[], p: Parameters): Result {
  const trim = Number(p.trim)
  const threshold = Number(p.overlap)
  const selected = items.filter(item => p.set === '纳入候补' || item.values.status === '已选取')
  const active = selected.map(item => ({
    item, center: normalize(Number(item.values.azimuth)), width: Number(item.values.angle) - trim,
  })).filter(frame => frame.width > 0 && frame.width < 180 && Number.isFinite(frame.center))
    .map(frame => ({ ...frame, arcs: splitArc(frame.center, frame.width) }))
    .sort((a, b) => a.center - b.center || a.item.id.localeCompare(b.item.id))
  const available = new Set(active.map(frame => frame.item.id))
  const issues: Finding[] = selected.filter(item => !available.has(item.id)).map(item => ({
    id: item.id, title: item.name, value: '无可用取景', detail: '复核光轴或裁边后剩余视角。', tone: 'warn',
  }))
  const merge = mergeArcs(active.flatMap(frame => frame.arcs))
  const covered = merge.reduce((total, arc) => total + length(arc), 0)
  const missing: Interval[] = []
  if (!merge.length) missing.push({ start: 0, end: 360 })
  for (const [index, arc] of merge.entries()) {
    const next = merge[index + 1]
    const end = next?.start ?? (merge[0]?.start ?? 0) + 360
    if (end - arc.end > epsilon) missing.push({ start: arc.end, end })
  }

  const joins: { label: string; overlap: number }[] = []
  let weak = 0
  if (active.length > 1) {
    for (const [index, frame] of active.entries()) {
      const next = active[(index + 1) % active.length]
      if (!next) continue
      const intersection = frame.arcs.reduce((sum, a) => sum + next.arcs.reduce((across, b) =>
        across + Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start)), 0), 0)
      const overlap = intersection / Math.min(frame.width, next.width) * 100
      const eligible = overlap + epsilon >= threshold
      const label = `${frame.item.name} → ${next.item.name}`
      if (!eligible) weak++
      joins.push({ label, overlap })
      issues.push({
        id: `join-${frame.item.id}`, title: label, value: `${overlap.toFixed(1)}%`,
        detail: `${index === active.length - 1 ? '跨零点校核。' : ''}两幅公共视角 ${angle(intersection)}，较窄视角 ${angle(Math.min(frame.width, next.width))}。`,
        tone: eligible ? 'good' : 'warn',
      })
    }
  }

  const gapFindings: Finding[] = missing.map((gap, index) => ({
    id: `gap-${index + 1}`, title: `缺口 ${index + 1}`, value: angle(length(gap)),
    detail: `顺时针从 ${angle(normalize(gap.start))} 至 ${angle(normalize(gap.end))}${gap.end > 360 ? '，跨零点' : ''}。可从 ${angle(normalize((gap.start + gap.end) / 2))} 检查补拍。`,
    tone: 'warn',
  }))
  const blocks: PlotBlock[] = active.flatMap((frame, index) => frame.arcs.map(arc => ({
    x: arc.start, y: index * 14 + 2, width: length(arc), height: 11, label: frame.item.name, tone: 'good',
  })))
  for (const gap of missing) {
    const gapArcs = gap.end <= 360 ? [gap] : [{ start: gap.start, end: 360 }, { start: 0, end: gap.end - 360 }]
    for (const arc of gapArcs) {
      if (length(arc) > epsilon) blocks.push({ x: arc.start, y: active.length * 14 + 2, width: length(arc), height: 11, label: '缺口', tone: 'warn' })
    }
  }

  return {
    headline: !active.length ? '没有有效取景可复核' : missing.length ? `发现 ${missing.length} 处覆盖缺口` : weak ? '整圈覆盖，部分接缝需补拍' : '全景覆盖与接缝达标',
    summary: `以 0° 顺时针展开取景，彩条显示各幅实际视角，最末行保留缺口。接缝重叠下限 ${threshold}%。`,
    metrics: [
      { label: '有效覆盖', value: angle(covered), detail: '取区间并集，重叠处只计一次' },
      { label: '最大缺口', value: angle(Math.max(0, ...missing.map(length))), detail: '按一圈处理，跨零点的连续缺口计为一处' },
      { label: '偏弱接缝', value: `${weak} / ${joins.length}`, detail: '覆盖连通后仍需复核相邻取景' },
    ],
    findings: [...gapFindings, ...issues],
    plot: {
      title: '360° 方位展开', unit: '°', variant: 'range',
      marks: active.map(frame => ({ label: frame.item.name, value: frame.width, limit: Number(frame.item.values.angle) })),
      layout: { width: 360, height: (active.length + 1) * 14, blocks },
    },
  }
}
