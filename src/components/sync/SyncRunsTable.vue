<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import type { SyncRunView } from './syncStatusModel'

interface Props {
  runs: SyncRunView[]
}

const props = defineProps<Props>()

const COLLAPSED_LIMIT = 6

const expanded: Ref<boolean> = ref<boolean>(false)

const visibleRuns: ComputedRef<SyncRunView[]> = computed<SyncRunView[]>(() =>
  expanded.value ? props.runs : props.runs.slice(0, COLLAPSED_LIMIT),
)

const hasMore: ComputedRef<boolean> = computed<boolean>(
  () => props.runs.length > COLLAPSED_LIMIT,
)
</script>

<template>
  <div
    class="overflow-hidden rounded-xl border border-border bg-card"
    data-slot="sync-runs"
  >
    <div class="flex items-center justify-between border-b border-border px-4 py-3">
      <div class="flex items-baseline gap-2">
        <h2 class="text-sm font-semibold">
          Последние запуски
        </h2>
        <span class="text-xs text-muted-foreground">
          {{ props.runs.length }} {{ props.runs.length === 1 ? 'запуск' : 'запусков' }}
        </span>
      </div>
      <Button
        v-if="hasMore"
        variant="ghost"
        size="sm"
        @click="expanded = !expanded"
      >
        {{ expanded ? 'Свернуть' : `Показать все (${props.runs.length})` }}
      </Button>
    </div>
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Начало</TableHead>
          <TableHead>Маркетплейс</TableHead>
          <TableHead>Поток</TableHead>
          <TableHead>Статус</TableHead>
          <TableHead class="text-right">
            Длительность
          </TableHead>
          <TableHead class="text-right">
            Создано
          </TableHead>
          <TableHead class="text-right">
            Обновлено
          </TableHead>
          <TableHead class="text-right">
            Ошибок
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow
          v-for="run in visibleRuns"
          :key="run.id"
          :class="run.rowClass"
        >
          <TableCell class="whitespace-nowrap tabular-nums">
            {{ run.startedLabel }}
          </TableCell>
          <TableCell>
            <Badge
              :variant="run.channelVariant"
              class="whitespace-nowrap"
            >
              {{ run.templateDisplayName }}
            </Badge>
          </TableCell>
          <TableCell class="whitespace-nowrap">
            {{ run.jobLabel }}
          </TableCell>
          <TableCell>
            <TooltipProvider v-if="run.error">
              <Tooltip>
                <TooltipTrigger as-child>
                  <span class="cursor-help">
                    <Badge
                      :variant="run.statusTone"
                      class="whitespace-nowrap"
                    >
                      {{ run.statusLabel }}
                    </Badge>
                  </span>
                </TooltipTrigger>
                <TooltipContent>{{ run.error }}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <Badge
              v-else
              :variant="run.statusTone"
              class="whitespace-nowrap"
            >
              {{ run.statusLabel }}
            </Badge>
          </TableCell>
          <TableCell class="whitespace-nowrap text-right tabular-nums">
            {{ run.durationLabel }}
          </TableCell>
          <TableCell class="text-right tabular-nums">
            {{ run.recordsCreated }}
          </TableCell>
          <TableCell class="text-right tabular-nums">
            {{ run.recordsUpdated }}
          </TableCell>
          <TableCell
            class="text-right tabular-nums"
            :class="{ 'font-medium text-destructive': run.recordsFailed > 0 }"
          >
            {{ run.recordsFailed }}
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  </div>
</template>
