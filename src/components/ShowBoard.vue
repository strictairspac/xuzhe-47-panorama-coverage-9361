<script setup lang="ts">
import { computed, ref } from 'vue'
import { useWorkspace, workspace } from '../store'
import type { OpenMode, Plan, Segment, Side, Venue } from '../core/types'
import {
  clock, findOpening, findingsFor, plans, recordFor, SIDE_LABEL, VENUE_META,
} from '../domain/show'

const app = useWorkspace()
const show = computed(() => app.state.show)
const board = computed(() => plans(show.value))
const findings = computed(() => findingsFor(show.value))
const readonly = computed(() => app.state.role === 'reader')
const error = ref('')

function openingOf(mode: OpenMode) {
  return findOpening(show.value, mode)
}

function activeVenue(side: Side): Venue {
  return show.value.screens[side].venue ?? 'old'
}

function toggleScreen(side: Side, venue: Venue) {
  error.value = ''
  const screen = show.value.screens[side]
  const result = screen.status === 'lit' && screen.venue === venue
    ? workspace.screen(side, venue, 'dark')
    : workspace.screen(side, venue, 'lit')
  error.value = result
}

function act(fn: () => string) {
  error.value = ''
  error.value = fn()
}

function recordStatus(side: Side, venue: Venue) {
  return recordFor(show.value, side, venue)?.status
}

function segmentPieces(segment: Segment) {
  const pieces = segment.end <= 360
    ? [{ start: segment.start, end: segment.end }]
    : [{ start: segment.start, end: 360 }, { start: 0, end: segment.end - 360 }]
  return pieces.map(piece => ({
    ...piece,
    venue: segment.venue,
    side: segment.side,
    style: { left: (piece.start / 360) * 100 + '%', width: ((piece.end - piece.start) / 360) * 100 + '%' },
  }))
}

function planPieces(plan: Plan) {
  return plan.segments.flatMap(segmentPieces)
}

/** 某开法涉及的场次接缝；无段时按开法归属推断。 */
function planVenues(plan: Plan): Venue[] {
  if (plan.segments.length) return [...new Set(plan.segments.map(segment => segment.venue))]
  return plan.key === 'old' ? ['old'] : ['new']
}

function tone(plan: Plan) {
  return plan.admitted ? 'good' : 'warn'
}
</script>

<template>
  <section class="show-board panel" aria-label="开场放行板">
    <div class="show-head">
      <div>
        <span class="chart-unit">展厅 · 取景环</span>
        <h2>能不能放环线观众进场</h2>
        <p>两屏正播旧庭院全景，新场接缝换到 {{ VENUE_META.new.seam }}°。东西屏不能混场；选一种开法，看清各亮哪段再放行。</p>
      </div>
      <StatusPill :tone="show.openings.length ? 'good' : 'neutral'">{{ show.openings.length ? '今日已开场' : '尚未开场' }}</StatusPill>
    </div>

    <div class="show-screens">
      <div v-for="side in (['west', 'east'] as Side[])" :key="side" class="screen-card" :data-testid="'screen-' + side">
        <div class="screen-card-head">
          <strong>{{ SIDE_LABEL[side] }}</strong>
          <StatusPill :tone="show.screens[side].status === 'lit' ? 'good' : 'neutral'">
            {{ show.screens[side].status === 'lit' ? '点亮' : '熄灭' }}
          </StatusPill>
        </div>
        <p class="screen-scene">
          {{ show.screens[side].status === 'lit' ? (show.screens[side].venue === 'new' ? '新场' : '旧场') + '画面' : '黑场' }}
        </p>
        <div class="screen-controls" role="group" :aria-label="SIDE_LABEL[side] + '场次控制'">
          <AppButton v-for="venue in (['old', 'new'] as Venue[])" :key="venue" :disabled="readonly"
            class="small-button" :primary="activeVenue(side) === venue && show.screens[side].status === 'lit'"
            @click="toggleScreen(side, venue)">{{ VENUE_META[venue].label }}</AppButton>
        </div>
        <ul class="screen-records">
          <li v-for="venue in (['old', 'new'] as Venue[])" :key="venue" :data-tone="recordStatus(side, venue) === 'ready' ? 'good' : recordStatus(side, venue) === 'installing' ? 'warn' : undefined">
            <span>{{ VENUE_META[venue].label }}{{ SIDE_LABEL[side] }}就绪</span>
            <small>{{ recordFor(show, side, venue) ? (recordStatus(side, venue) === 'ready' ? '就绪' : '装片中') + ' · ' + clock(recordFor(show, side, venue)!.at) : '无记录' }}</small>
          </li>
        </ul>
      </div>
    </div>

    <section v-if="findings.length" class="show-findings" aria-label="放行告警">
      <article v-for="finding in findings" :key="finding.id" class="show-finding" :data-tone="finding.tone">
        <h3>{{ finding.title }}</h3><p>{{ finding.detail }}</p><StatusPill :tone="finding.tone">{{ finding.value }}</StatusPill>
      </article>
    </section>

    <div class="plan-grid">
      <article v-for="plan in board" :key="plan.key" class="plan-card" :data-testid="'plan-' + plan.key">
        <header>
          <div>
            <h3>{{ plan.title }}</h3>
            <small>{{ plan.hint }}</small>
          </div>
          <StatusPill :tone="tone(plan)">{{ plan.admitted ? '可放行' : '不可放行' }}</StatusPill>
        </header>

        <div class="arc-wrap">
          <div class="arc-flags" aria-hidden="true">
            <span class="arc-flag" v-for="venue in planVenues(plan)" :key="venue"
              :style="{ left: VENUE_META[venue].seam / 360 * 100 + '%' }"
              :title="VENUE_META[venue].label + '接缝 ' + VENUE_META[venue].seam + '°'">缝 {{ VENUE_META[venue].seam }}°</span>
          </div>
          <div class="arc" aria-hidden="true">
            <span v-for="(segment, index) in planPieces(plan)" :key="index" class="arc-segment"
              :data-tone="segment.venue === 'new' ? 'good' : 'neutral'" :style="segment.style"
              :title="VENUE_META[segment.venue].label + SIDE_LABEL[segment.side]">
              <small>{{ VENUE_META[segment.venue].label }}{{ SIDE_LABEL[segment.side] }}</small>
            </span>
          </div>
          <div class="arc-axis" aria-hidden="true">
            <span v-for="tick in [0, 90, 180, 270, 360]" :key="tick" :style="{ left: tick / 360 * 100 + '%' }">{{ tick }}°</span>
          </div>
        </div>
        <p class="plan-lit">该开法亮起：{{ plan.segments.length ? plan.segments.map(s => VENUE_META[s.venue].label + SIDE_LABEL[s.side] + ' ' + s.start + '°–' + (s.end % 360) + '°').join(' · ') : '无' }}</p>
        <ul class="plan-steps">
          <li v-for="(step, index) in plan.steps" :key="index" :data-ok="step.ok">
            <span class="step-mark" aria-hidden="true">{{ step.ok ? '✓' : '✗' }}</span>
            <div><strong>{{ step.label }}</strong><small>{{ step.detail }}</small></div>
          </li>
        </ul>
        <footer>
          <span class="audience">{{ plan.audience }}</span>
          <AppButton v-if="!openingOf(plan.key)" primary :disabled="readonly || !plan.admitted" :data-testid="'open-' + plan.key"
            @click="act(() => workspace.open(plan.key))">放行</AppButton>
          <StatusPill v-else tone="good">已于 {{ clock(openingOf(plan.key)!.at) }} 开场</StatusPill>
        </footer>
        <p v-if="plan.blockers.length" class="feedback">{{ plan.blockers[0] }}</p>
      </article>
    </div>

    <div class="show-tools">
      <div class="actions">
        <AppButton :disabled="readonly || recordStatus('west', 'new') === 'ready'" data-testid="ready-new-west" @click="act(() => workspace.readyNewWest())">回传新西屏就绪</AppButton>
        <AppButton :disabled="readonly" data-testid="late-old-ready" @click="act(() => workspace.lateOldReady('west'))">补录旧场就绪（模拟迟到）</AppButton>
      </div>
      <p v-if="error" class="feedback" role="alert">{{ error }}</p>
      <p class="muted">迟到的旧场就绪记录会出现在上方告警并被拒收；已开场的开法不能重复开场，中断后重试也不会再记一笔。</p>
    </div>
  </section>
</template>
