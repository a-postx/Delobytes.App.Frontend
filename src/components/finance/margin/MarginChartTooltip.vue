<script setup lang="ts">
interface TooltipRow {
  key: string
  label: string
  value: string
  color?: string
  negative?: boolean
  warning?: boolean
}

interface Props {
  title: string
  value: string
  subtitle?: string
  negative?: boolean
  rows: TooltipRow[]
  notes?: string[]
}

const props = withDefaults(defineProps<Props>(), {
  subtitle: undefined,
  negative: false,
  notes: () => [],
})
</script>

<template>
  <div class="grid min-w-[12rem] max-w-[16rem] gap-1.5 rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-md">
    <p class="font-medium text-foreground">
      {{ props.title }}
    </p>
    <p
      class="text-base font-semibold tabular-nums"
      :class="props.negative ? 'text-destructive' : 'text-foreground'"
    >
      {{ props.value }}
    </p>
    <p
      v-if="props.subtitle"
      class="-mt-1 text-muted-foreground"
    >
      {{ props.subtitle }}
    </p>
    <div
      v-if="props.rows.length > 0"
      class="grid gap-1"
    >
      <div
        v-for="row in props.rows"
        :key="row.key"
        class="flex w-full items-center gap-2"
      >
        <span
          v-if="row.color"
          class="size-2.5 shrink-0 rounded-[2px]"
          :style="{ backgroundColor: row.color }"
        />
        <span class="text-muted-foreground">{{ row.label }}</span>
        <span
          class="ml-auto font-mono font-medium tabular-nums"
          :class="[
            row.negative ? 'text-destructive' : 'text-foreground',
            row.warning ? 'text-warning' : '',
          ]"
        >
          {{ row.value }}
        </span>
      </div>
    </div>
    <p
      v-for="note in props.notes"
      :key="note"
      class="text-[11px] text-muted-foreground"
    >
      {{ note }}
    </p>
  </div>
</template>
