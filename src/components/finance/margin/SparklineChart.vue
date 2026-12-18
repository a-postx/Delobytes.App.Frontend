<script setup lang="ts">
import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { CurveType } from '@unovis/ts'
import { VisLine, VisXYContainer } from '@unovis/vue'

interface SparkPoint {
  x: number
  y: number
}

interface Props {
  values: number[]
  color: string
  width?: number
  height?: number
  ariaLabel?: string
}

const props = withDefaults(defineProps<Props>(), {
  width: 88,
  height: 28,
  ariaLabel: undefined,
})

const points: ComputedRef<SparkPoint[]> = computed<SparkPoint[]>(() =>
  props.values.map((value: number, index: number) => ({ x: index, y: value })),
)

const xAccessor = (point: SparkPoint): number => point.x
const yAccessor = (point: SparkPoint): number => point.y
</script>

<template>
  <div
    class="shrink-0 overflow-hidden"
    role="img"
    :aria-label="props.ariaLabel ?? 'Динамика маржи'"
    :style="{ width: `${props.width}px`, height: `${props.height}px` }"
  >
    <VisXYContainer
      :data="points"
      :width="props.width"
      :height="props.height"
      :margin="{ top: 2, right: 2, bottom: 2, left: 2 }"
      :duration="0"
      :prevent-empty-domain="true"
    >
      <VisLine
        :data="points"
        :x="xAccessor"
        :y="yAccessor"
        :color="props.color"
        :curve-type="CurveType.Linear"
        :line-width="1.5"
      />
    </VisXYContainer>
  </div>
</template>
