import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, writeState } from './storage'
import { evaluate } from '../domain/analysis'
import { plans, seedShow } from '../domain/show'
import { validateFields } from './validation'
import type { Item, OpenMode, Parameters, Role, Side, Snapshot, State, Venue } from './types'

export function createWorkspace() {
  let current: State = readState() ?? {
    items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator', show: seedShow(),
  }
  const observers = new Set<() => void>()

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...current, role }) },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) return commit({ ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] })
      return commit({ ...current, items: current.items.map(existing => existing.id === item.id ? item : existing) })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...current, items: current.items.filter(item => item.id !== id) })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run: Snapshot = {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          scenario,
          parameters: { ...parameters },
          inputs: items.map(item => item.name + ' · ' + item.id),
          result: evaluate(items, parameters),
        }
        return commit({ ...current, runs: [run, ...current.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!current.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return commit({ ...current, handoffs })
    },
    /** 按当前开法放行；同一开法只开一次，中断后重试不会重复开场。 */
    open(mode: OpenMode) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      if (current.show.openings.some(opening => opening.mode === mode)) return '这一场已经开过场，重试不会重复开场。'
      const plan = plans(current.show).find(item => item.key === mode)
      if (!plan) return '未知的开场方式。'
      if (!plan.admitted) return plan.blockers[0] ?? '当前条件不足，不能放行。'
      const opening = {
        id: 'open-' + mode, mode, at: new Date().toISOString(),
        lit: plan.segments.map(segment => (segment.venue === 'old' ? '旧场' : '新场') + (segment.side === 'west' ? '西屏' : '东屏')).join(' + '),
        audience: plan.audience,
      }
      const cutoffAt = mode === 'old' ? current.show.cutoffAt : (current.show.cutoffAt ?? opening.at)
      return commit({ ...current, show: { ...current.show, openings: [opening, ...current.show.openings], cutoffAt } })
    },
    /** 切换某块屏的场次和亮灭。禁止制造混场：点亮前先确认另一块亮着的屏同场次。 */
    screen(side: Side, venue: Venue | null, status: 'dark' | 'lit') {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const other = side === 'west' ? 'east' : 'west'
      if (status === 'lit' && venue) {
        const sibling = current.show.screens[other]
        if (sibling.status === 'lit' && sibling.venue !== venue) {
          return `另一块亮着的屏仍在${sibling.venue === 'old' ? '旧场' : '新场'}：先熄灭它，再点亮本屏。`
        }
      }
      const screens = { ...current.show.screens, [side]: { side, venue, status } }
      const litNew = Object.values(screens).some(screen => screen.status === 'lit' && screen.venue === 'new')
      const cutoffAt = current.show.cutoffAt ?? (litNew ? new Date().toISOString() : null)
      return commit({ ...current, show: { ...current.show, screens, cutoffAt } })
    },
    /** 新西屏北窗装好并回传就绪记录；装片中记录就地转为就绪。 */
    readyNewWest() {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const at = new Date().toISOString()
      const hit = current.show.records.find(row => row.side === 'west' && row.venue === 'new')
      const records = hit
        ? current.show.records.map(row => row.side === 'west' && row.venue === 'new'
          ? { ...row, status: 'ready' as const, at, label: '新场西屏·北窗就绪' }
          : row)
        : [...current.show.records, { id: 'R-NEW-W-' + crypto.randomUUID(), side: 'west' as Side, venue: 'new' as Venue, at, status: 'ready' as const, label: '新场西屏·北窗就绪' }]
      return commit({ ...current, show: { ...current.show, records } })
    },
    /** 补录一份旧场就绪记录；若晚于新场点亮回传，将被判为迟到而拒收。 */
    lateOldReady(side: Side) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const at = new Date().toISOString()
      const record = { id: 'R-OLD-LATE-' + crypto.randomUUID(), side, venue: 'old' as Venue, at, status: 'ready' as const, label: `旧场${side === 'west' ? '西屏' : '东屏'}补录就绪` }
      return commit({ ...current, show: { ...current.show, records: [...current.show.records, record] } })
    },
  }
}

export const workspace = createWorkspace()
