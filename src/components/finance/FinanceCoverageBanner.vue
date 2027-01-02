<script setup lang="ts">
import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { RouterLink } from 'vue-router'
import { AlertTriangle } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import type { CoverageView } from '@/components/finance/overview/overviewModel'

interface Props {
  coverage: CoverageView
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (event: 'apply-covered-period'): void
}>()

const canApply: ComputedRef<boolean> = computed<boolean>(
  () => props.coverage.coveredThrough !== null && props.coverage.coveredThroughLabel !== '',
)
</script>

<template>
  <div
    class="flex items-start gap-3 rounded-xl border border-warning/35 bg-warning/5 px-4 py-3"
    data-slot="finance-coverage-banner"
  >
    <AlertTriangle
      class="mt-0.5 size-4 shrink-0 text-warning"
      aria-hidden="true"
    />
    <div class="flex min-w-0 flex-1 flex-col gap-1">
      <p class="text-sm font-medium text-foreground">
        {{ props.coverage.title }}
      </p>
      <p
        v-for="sentence in props.coverage.sentences"
        :key="sentence"
        class="text-xs text-muted-foreground"
      >
        {{ sentence }}
      </p>
      <div class="mt-1 flex flex-wrap items-center gap-2">
        <Button
          v-if="canApply"
          size="sm"
          variant="outline"
          data-slot="finance-coverage-apply"
          @click="emit('apply-covered-period')"
        >
          Показать только полный период: {{ props.coverage.coveredThroughLabel }}
        </Button>
        <Button
          as-child
          size="sm"
          variant="ghost"
        >
          <RouterLink :to="{ name: 'integrations-sync' }">
            Ход синхронизации
          </RouterLink>
        </Button>
      </div>
    </div>
  </div>
</template>
