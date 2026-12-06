export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type PlotBlock = { x: number; y: number; width: number; height: number; label?: string; tone?: Tone }
export type PlotPath = { points: [number, number][]; tone?: Tone }
export type PlotLayout = { width: number; height: number; blocks?: PlotBlock[]; paths?: PlotPath[] }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack'; layout?: PlotLayout }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'
export type Snapshot = { id: string; at: string; scenario: string; parameters: Parameters; inputs: string[]; result: Result }
export type Handoff = { runId: string; at: string; note: string }

export type Side = 'west' | 'east'
export type Venue = 'old' | 'new'
export type OpenMode = 'old' | 'trellis' | 'loop'
export type ScreenStatus = 'dark' | 'lit'
export type ReadinessStatus = 'ready' | 'installing' | 'fault'
export type ShowScreen = { side: Side; venue: Venue | null; status: ScreenStatus }
export type ShowRecord = { id: string; side: Side; venue: Venue; at: string; status: ReadinessStatus; label: string }
export type Segment = { venue: Venue; side: Side; start: number; end: number }
export type PlanStep = { label: string; ok: boolean; detail: string }
export type Plan = { key: OpenMode; title: string; hint: string; steps: PlanStep[]; segments: Segment[]; audience: string; admitted: boolean; blockers: string[] }
export type Opening = { id: string; mode: OpenMode; at: string; lit: string; audience: string }
export type ShowState = { screens: Record<Side, ShowScreen>; records: ShowRecord[]; openings: Opening[]; cutoffAt: string | null }
export type State = { items: Item[]; runs: Snapshot[]; handoffs: Handoff[]; role: Role; show: ShowState }

export const OPENING_TITLE: Record<OpenMode, string> = {
  old: '继续放旧场',
  trellis: '准点揭幕花架',
  loop: '新西屏装好再开放环线',
}
