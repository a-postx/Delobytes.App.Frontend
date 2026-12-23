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
import type { SyncStreamView } from './syncStatusModel'

interface Props {
  streams: SyncStreamView[]
  /** Руками можно запустить только импорт карточек и только администратору. */
  canLaunchImport: boolean
}

const props = defineProps<Props>()

const ageClasses: Record<SyncStreamView['ageTone'], string> = {
  default: 'text-muted-foreground',
  warning: 'font-medium text-warning',
  destructive: 'font-medium text-destructive',
}
</script>

<template>
  <div
    class="overflow-hidden rounded-xl border border-border bg-card"
    data-slot="sync-streams"
  >
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Маркетплейс</TableHead>
          <TableHead>Поток</TableHead>
          <TableHead>Обновлено</TableHead>
          <TableHead>Статус</TableHead>
          <TableHead>Следующий запуск</TableHead>
          <TableHead class="text-right" />
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow
          v-for="stream in props.streams"
          :key="stream.key"
          :class="stream.rowClass"
        >
          <TableCell>
            <Badge :variant="stream.channelVariant">
              {{ stream.templateDisplayName }}
            </Badge>
          </TableCell>
          <TableCell class="font-medium">
            {{ stream.jobLabel }}
            <span
              v-if="!stream.canOpenImport"
              class="ml-1 text-xs text-muted-foreground"
            >· авто</span>
            <span
              v-else
              class="ml-1 text-xs text-muted-foreground"
            >· вручную</span>
          </TableCell>
          <TableCell class="whitespace-nowrap tabular-nums">
            {{ stream.updatedLabel }}
            <span
              class="ml-1.5 text-xs"
              :class="ageClasses[stream.ageTone]"
            >
              {{ stream.ageLabel }}
            </span>
          </TableCell>
          <TableCell>
            <TooltipProvider v-if="stream.lastError || stream.recordsFailedLast > 0">
              <Tooltip>
                <TooltipTrigger as-child>
                  <span class="cursor-help">
                    <Badge :variant="stream.stateTone">
                      {{ stream.stateLabel }}
                    </Badge>
                  </span>
                </TooltipTrigger>
                <TooltipContent>
                  <span v-if="stream.lastError">{{ stream.lastError }}</span>
                  <span v-if="stream.recordsFailedLast > 0">
                    Ошибок в последнем запуске: {{ stream.recordsFailedLast }}
                  </span>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <Badge
              v-else
              :variant="stream.stateTone"
            >
              {{ stream.stateLabel }}
            </Badge>
          </TableCell>
          <TableCell class="whitespace-nowrap tabular-nums text-muted-foreground">
            {{ stream.nextRunLabel }}
          </TableCell>
          <TableCell class="text-right">
            <RouterLink
              v-if="stream.canOpenImport && props.canLaunchImport"
              :to="{ name: 'product-imports' }"
              class="text-sm font-medium text-primary hover:underline hover:underline-offset-4"
            >
              Открыть импорт
            </RouterLink>
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  </div>
</template>
