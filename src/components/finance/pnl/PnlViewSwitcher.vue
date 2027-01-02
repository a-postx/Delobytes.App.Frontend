<script setup lang="ts">
import { computed } from 'vue'
import type { ComputedRef, Component } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import type { RouteLocationRaw } from 'vue-router'
import { ChartLine, FileText } from 'lucide-vue-next'
import { pickQuery } from '@/utils/routeQuery'

type PnlViewTab = 'statement' | 'periods'

interface TabItem {
  id: PnlViewTab
  label: string
  icon: Component
  routeName: 'finance-pnl' | 'finance-pnl-periods'
}

interface Props {
  active: PnlViewTab
}

const props = defineProps<Props>()
const route = useRoute()

const tabs: TabItem[] = [
  { id: 'statement', label: 'Ведомость', icon: FileText, routeName: 'finance-pnl' },
  { id: 'periods', label: 'По периодам', icon: ChartLine, routeName: 'finance-pnl-periods' },
]

/** Каждая вкладка переносит только параметры, которые её страница читает. */
const TAB_QUERY_KEYS: Record<PnlViewTab, readonly string[]> = {
  statement: ['period', 'from', 'to', 'channel', 'compare', 'compareFrom', 'compareTo'],
  periods: ['period', 'from', 'to', 'channel', 'granularity', 'display'],
}

const tabQueries: ComputedRef<Record<PnlViewTab, Record<string, string>>> = computed<
  Record<PnlViewTab, Record<string, string>>
>(() => ({
  statement: pickQuery(route.query, { only: TAB_QUERY_KEYS.statement }),
  periods: pickQuery(route.query, { only: TAB_QUERY_KEYS.periods }),
}))

function tabLink(tab: TabItem): RouteLocationRaw {
  return { name: tab.routeName, query: tabQueries.value[tab.id] }
}
</script>

<template>
  <nav
    class="inline-flex w-fit max-w-full items-center gap-0.5 rounded-lg border border-border bg-muted/40 p-0.5"
    aria-label="Вид отчёта ОПиУ"
    data-slot="pnl-view-tabs"
  >
    <RouterLink
      v-for="tab in tabs"
      :key="tab.id"
      :to="tabLink(tab)"
      :aria-current="tab.id === props.active ? 'page' : undefined"
      class="inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      :class="
        tab.id === props.active
          ? 'bg-card text-foreground shadow-sm ring-1 ring-border'
          : 'text-muted-foreground hover:text-foreground'
      "
      :data-slot="`pnl-view-tab-${tab.id}`"
    >
      <component
        :is="tab.icon"
        class="size-4 shrink-0"
        aria-hidden="true"
      />
      {{ tab.label }}
    </RouterLink>
  </nav>
</template>
