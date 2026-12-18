<script setup lang="ts">
import { AlertTriangle, HelpCircle } from 'lucide-vue-next'
import DashboardWidget from '@/components/dashboard/DashboardWidget.vue'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import type { CoverageView } from './marginDashboardModel'

interface Props {
  coverage: CoverageView | null
  loading: boolean
  error: string | null
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (event: 'retry'): void
}>()

function shareWidth(share: number): Record<string, string> {
  return { width: `${Math.min(100, Math.max(0, share))}%` }
}
</script>

<template>
  <DashboardWidget
    title-class="text-lg"
    title="Покрытие себестоимостью"
    :loading="props.loading"
    :error="props.error"
    @retry="emit('retry')"
  >
    <template #actions>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger as-child>
            <button
              type="button"
              class="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground"
              aria-label="Как считается покрытие себестоимостью"
            >
              <HelpCircle class="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent class="max-w-sm">
            Покрытие — доля выручки, для которой посчитана маржа. Маржа считается только по строкам с
            известной себестоимостью; выручка без себестоимости в неё не входит и показана отдельным
            сегментом.
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </template>

    <div
      v-if="props.coverage"
      class="grid grid-cols-1 gap-6 md:grid-cols-[minmax(180px,0.7fr)_minmax(0,2fr)] md:items-center"
    >
      <div class="flex flex-col gap-2">
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger as-child>
              <Badge
                tabindex="0"
                class="w-fit cursor-help gap-1"
                :variant="props.coverage.warn ? 'warning' : 'secondary'"
              >
                <AlertTriangle
                  v-if="props.coverage.warn"
                  class="size-3"
                />
                {{ props.coverage.badgeLabel }}
              </Badge>
            </TooltipTrigger>
            <TooltipContent class="max-w-xs">
              {{ props.coverage.badgeTooltip }}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>

      <div class="flex min-w-0 flex-col gap-2">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <span class="text-sm font-medium">Структура выручки</span>
          <span class="text-sm font-semibold tabular-nums">{{ props.coverage.revenueFormatted }}</span>
        </div>

        <div
          class="flex h-2.5 overflow-hidden rounded-full bg-muted"
          role="img"
          :aria-label="props.coverage.ariaLabel"
        >
          <span
            v-for="segment in props.coverage.segments"
            :key="segment.key"
            :class="segment.barClass"
            :style="shareWidth(segment.share)"
            :title="`${segment.label}: ${segment.valueFormatted} (${segment.percentText})`"
          />
        </div>

        <div
          v-if="props.coverage.segments.length > 0"
          class="flex flex-wrap gap-x-5 gap-y-1.5 text-xs"
        >
          <div
            v-for="segment in props.coverage.segments"
            :key="segment.key"
            class="inline-flex items-center gap-1.5"
          >
            <span
              class="size-2.5 shrink-0 rounded-sm"
              :class="segment.barClass"
            />
            <span class="text-muted-foreground">{{ segment.label }}</span>
            <span class="font-medium tabular-nums">{{ segment.valueFormatted }}</span>
            <span class="tabular-nums text-muted-foreground">{{ segment.percentText }}</span>
          </div>
        </div>
        <p
          v-else
          class="text-xs text-muted-foreground"
        >
          За выбранный период операций нет
        </p>
      </div>
    </div>
  </DashboardWidget>
</template>

