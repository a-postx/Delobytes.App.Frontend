<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { Badge } from '@/components/ui/badge'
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
</script>

<template>
  <div
    class="overflow-hidden rounded-xl border border-border bg-card"
    data-slot="sync-runs"
  >
    <div class="flex items-center justify-between border-b border-border px-4 py-3">
      <h2 class="text-sm font-semibold">
        Последние запуски
      </h2>
      <RouterLink
        :to="{ name: 'product-imports' }"
        class="text-xs font-medium text-primary hover:underline hover:underline-offset-4"
      >
        История импорта товаров
      </RouterLink>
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
          v-for="run in props.runs"
          :key="run.id"
        >
          <TableCell class="whitespace-nowrap tabular-nums">
            {{ run.startedLabel }}
          </TableCell>
          <TableCell>
            <Badge :variant="run.channelVariant">
              {{ run.templateDisplayName }}
            </Badge>
          </TableCell>
          <TableCell>
            {{ run.jobLabel }}
          </TableCell>
          <TableCell>
            <TooltipProvider v-if="run.error">
              <Tooltip>
                <TooltipTrigger as-child>
                  <span class="cursor-help">
                    <Badge :variant="run.statusTone">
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
            >
              {{ run.statusLabel }}
            </Badge>
          </TableCell>
          <TableCell class="text-right tabular-nums">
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
