<script setup lang="ts">
import {
  ChevronRight,
  BookOpen,
  ChevronsLeftRightEllipsis,
  Layers,
  LayoutDashboard,
  PackageOpen,
  Hammer,
  Truck,
  Gauge,
  Store,
  Factory,
  Download,
  GalleryHorizontalEnd,
  ChartLine,
  Package,
  ReceiptText,
  ShieldCheck,
  TrendingUp,
  CreditCard,
  FileText,
  Wallet,
} from 'lucide-vue-next'
import { RouterLink, useRoute } from 'vue-router'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from '@/components/ui/sidebar'

const route = useRoute()

const productionItems = [
  { to: '/catalogs/components', label: 'Компоненты', icon: PackageOpen },
  { to: '/catalogs/work-rates', label: 'Ставки работ', icon: Hammer },
  { to: '/catalogs/product-work-rates', label: 'Нормы выработки', icon: Gauge },
]

const referenceItems = [
  { to: '/catalogs/suppliers', label: 'Контрагенты', icon: Truck },
]

const financeItems = [
  { to: '/finance', label: 'Обзор', icon: ChartLine },
  { to: '/finance/pnl', label: 'ОПиУ', icon: FileText },
  { to: '/finance/margin', label: 'Маржа', icon: TrendingUp },
  { to: '/finance/products', label: 'Товары', icon: Package },
  { to: '/finance/expenses', label: 'Расходы', icon: Wallet },
  { to: '/finance/operations', label: 'Операции', icon: ReceiptText },
]

function isFinanceItemActive(to: string): boolean {
  if (to === '/finance') {
    return route.path === to
  }

  return route.path === to || route.path.startsWith(`${to}/`)
}
</script>

<template>
  <SidebarGroup>
    <SidebarGroupLabel>Панели</SidebarGroupLabel>
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          as-child
          tooltip="Главная"
        >
          <RouterLink to="/">
            <LayoutDashboard />
            <span>Главная</span>
          </RouterLink>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  </SidebarGroup>

  <SidebarGroup>
    <SidebarGroupLabel>Финансы</SidebarGroupLabel>
    <SidebarMenu>
      <SidebarMenuItem
        v-for="item in financeItems"
        :key="item.to"
      >
        <SidebarMenuButton
          as-child
          :tooltip="item.label"
          :is-active="isFinanceItemActive(item.to)"
        >
          <RouterLink
            :to="item.to"
            class="flex items-center gap-2"
          >
            <component
              :is="item.icon"
              class="size-4 shrink-0"
            />
            <span>{{ item.label }}</span>
          </RouterLink>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  </SidebarGroup>

  <SidebarGroup>
    <SidebarGroupLabel>Платформа</SidebarGroupLabel>
    <SidebarMenu>
      <!-- Товары -->
      <Collapsible
        as-child
        :default-open="true"
        class="group/collapsible"
      >
        <SidebarMenuItem>
          <CollapsibleTrigger as-child>
            <SidebarMenuButton :tooltip="'Товары'">
              <Layers />
              <span>Товары</span>
              <ChevronRight class="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
            </SidebarMenuButton>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <SidebarMenuSub>
              <SidebarMenuSubItem>
                <SidebarMenuSubButton as-child>
                  <RouterLink
                    to="/catalogs/products"
                    class="flex items-center gap-2"
                  >
                    <GalleryHorizontalEnd class="size-3.5 shrink-0" />
                    <span>Каталог</span>
                  </RouterLink>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
            </SidebarMenuSub>
          </CollapsibleContent>
        </SidebarMenuItem>
      </Collapsible>

      <!-- Производство -->
      <Collapsible
        as-child
        :default-open="true"
        class="group/collapsible"
      >
        <SidebarMenuItem>
          <CollapsibleTrigger as-child>
            <SidebarMenuButton :tooltip="'Производство'">
              <Factory />
              <span>Производство</span>
              <ChevronRight class="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
            </SidebarMenuButton>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <SidebarMenuSub>
              <SidebarMenuSubItem
                v-for="item in productionItems"
                :key="item.to"
              >
                <SidebarMenuSubButton as-child>
                  <RouterLink
                    :to="item.to"
                    class="flex items-center gap-2"
                  >
                    <component
                      :is="item.icon"
                      class="size-3.5 shrink-0"
                    />
                    <span>{{ item.label }}</span>
                  </RouterLink>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
            </SidebarMenuSub>
          </CollapsibleContent>
        </SidebarMenuItem>
      </Collapsible>

      <!-- Справочники -->
      <Collapsible
        as-child
        :default-open="true"
        class="group/collapsible"
      >
        <SidebarMenuItem>
          <CollapsibleTrigger as-child>
            <SidebarMenuButton :tooltip="'Справочники'">
              <BookOpen />
              <span>Справочники</span>
              <ChevronRight class="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
            </SidebarMenuButton>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <SidebarMenuSub>
              <SidebarMenuSubItem
                v-for="item in referenceItems"
                :key="item.to"
              >
                <SidebarMenuSubButton as-child>
                  <RouterLink
                    :to="item.to"
                    class="flex items-center gap-2"
                  >
                    <component
                      :is="item.icon"
                      class="size-3.5 shrink-0"
                    />
                    <span>{{ item.label }}</span>
                  </RouterLink>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
            </SidebarMenuSub>
          </CollapsibleContent>
        </SidebarMenuItem>
      </Collapsible>
    </SidebarMenu>
  </SidebarGroup>

  <SidebarGroup>
    <SidebarGroupLabel>Система</SidebarGroupLabel>
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          as-child
          tooltip="Биллинг и тариф"
          :is-active="route.path === '/billing'"
        >
          <RouterLink
            to="/billing"
            class="flex items-center gap-2"
          >
            <CreditCard class="size-4 shrink-0" />
            <span>Биллинг и тариф</span>
          </RouterLink>
        </SidebarMenuButton>
      </SidebarMenuItem>
      <Collapsible
        as-child
        :default-open="false"
        class="group/collapsible"
      >
        <SidebarMenuItem>
          <CollapsibleTrigger as-child>
            <SidebarMenuButton :tooltip="'Подключения'">
              <ChevronsLeftRightEllipsis />
              <span>Подключения</span>
              <ChevronRight class="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
            </SidebarMenuButton>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <SidebarMenuSub>
              <SidebarMenuSubItem>
                <SidebarMenuSubButton as-child>
                  <RouterLink
                    to="/catalogs/sales-channels"
                    class="flex items-center gap-2"
                  >
                    <Store class="size-3.5 shrink-0" />
                    <span>Каналы продаж</span>
                  </RouterLink>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
              <SidebarMenuSubItem>
                <SidebarMenuSubButton as-child>
                  <RouterLink
                    to="/catalogs/products/imports"
                    class="flex items-center gap-2"
                  >
                    <Download class="size-3.5 shrink-0" />
                    <span>Импорт товаров</span>
                  </RouterLink>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
              <SidebarMenuSubItem>
                <SidebarMenuSubButton as-child>
                  <RouterLink
                    to="/integrations/sync"
                    class="flex items-center gap-2"
                  >
                    <ShieldCheck class="size-3.5 shrink-0" />
                    <span>Синхронизация данных</span>
                  </RouterLink>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
            </SidebarMenuSub>
          </CollapsibleContent>
        </SidebarMenuItem>
      </Collapsible>
    </SidebarMenu>
  </SidebarGroup>
</template>