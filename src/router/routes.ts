import type { RouteRecordRaw } from 'vue-router'
import { NavGroup } from '@/router/navGroups'

const AppLayout = () => import('@/layouts/AppLayout.vue')
const HomeView = () => import('@/views/HomeView.vue')
const ApiConnectionTestView = () => import('@/views/ApiConnectionTestView.vue')
const LoginView = () => import('@/views/LoginView.vue')
const RegisterView = () => import('@/views/RegisterView.vue')
const CheckEmailView = () => import('@/views/CheckEmailView.vue')
const ConfirmEmailView = () => import('@/views/ConfirmEmailView.vue')
const ForgotPasswordView = () => import('@/views/ForgotPasswordView.vue')
const ResetPasswordView = () => import('@/views/ResetPasswordView.vue')
const SetupTenantView = () => import('@/views/SetupTenantView.vue')
const SettingsView = () => import('@/views/SettingsView.vue')
const TenantSettingsView = () => import('@/views/TenantSettingsView.vue')
const BillingView = () => import('@/views/BillingView.vue')
const SalesChannelsView = () => import('@/views/SalesChannelsView.vue')
const OAuthCallbackView = () => import('@/views/OAuthCallbackView.vue')
const AcceptInvitationView = () => import('@/views/AcceptInvitationView.vue')
const ComponentsView = () => import('@/views/ComponentsView.vue')
const SuppliersView = () => import('@/views/SuppliersView.vue')
const ProductsView = () => import('@/views/ProductsView.vue')
const ProductEditView = () => import('@/views/ProductEditView.vue')
const WorkRatesView = () => import('@/views/WorkRatesView.vue')
const ProductWorkRatesView = () => import('@/views/ProductWorkRatesView.vue')
const StepperDemoView = () => import('@/views/StepperDemoView.vue')
const FinanceOverviewView = () => import('@/views/finance/FinanceOverviewView.vue')
const FinancePnlView = () => import('@/views/finance/FinancePnlView.vue')
const FinancePnlPeriodsView = () => import('@/views/finance/FinancePnlPeriodsView.vue')
const FinanceMarginView = () => import('@/views/finance/FinanceMarginView.vue')
const FinanceProductsView = () => import('@/views/finance/FinanceProductsView.vue')
const FinanceExpensesView = () => import('@/views/finance/FinanceExpensesView.vue')
const FinanceStubView = () => import('@/views/finance/FinanceStubView.vue')
const ProductImportsView = () => import('@/views/ProductImportsView.vue')
const SyncStatusView = () => import('@/views/integrations/SyncStatusView.vue')
const OfertaView = () => import('@/views/OfertaView.vue')
const PrivacyPolicyView = () => import('@/views/PrivacyPolicyView.vue')
const NotFoundView = () => import('@/views/NotFoundView.vue')

/**
 * Конфигурация маршрутов вынесена отдельно от создания роутера,
 * чтобы её можно было проверять в тестах на memory history.
 */
export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: AppLayout,
    meta: {
      requiresAuth: true,
    },
    children: [
      {
        path: '',
        name: 'home',
        component: HomeView,
        meta: {
          group: NavGroup.Panels,
          title: 'Главная',
          requiresAuth: true,
        },
      },
      {
        path: 'apitest',
        name: 'api-connection-test',
        component: ApiConnectionTestView,
        meta: {
          title: 'API Connection Test',
          requiresAuth: true,
        },
      },
      {
        path: 'settings',
        name: 'settings',
        component: SettingsView,
        meta: {
          group: NavGroup.System,
          title: 'Настройки',
          requiresAuth: true,
        },
      },
      {
        path: 'tenant-settings',
        name: 'tenant-settings',
        component: TenantSettingsView,
        meta: {
          title: 'Настройки пространства',
          requiresAuth: true,
        },
      },
      {
        path: 'billing',
        name: 'billing',
        component: BillingView,
        meta: {
          group: NavGroup.System,
          title: 'Биллинг и тариф',
          requiresAuth: true,
        },
      },
      {
        path: 'catalogs/sales-channels',
        name: 'sales-channels',
        component: SalesChannelsView,
        meta: {
          group: NavGroup.System,
          title: 'Каналы продаж',
          requiresAuth: true,
        },
      },
      {
        path: 'catalogs/components',
        name: 'components',
        component: ComponentsView,
        meta: {
          group: NavGroup.Production,
          title: 'Компоненты',
          requiresAuth: true,
        },
      },
      {
        path: 'catalogs/suppliers',
        name: 'suppliers',
        component: SuppliersView,
        meta: {
          group: NavGroup.Platform,
          title: 'Поставщики',
          requiresAuth: true,
        },
      },
      {
        path: 'catalogs/products',
        name: 'products',
        component: ProductsView,
        meta: {
          group: NavGroup.Platform,
          title: 'Каталог',
          requiresAuth: true,
        },
      },
      {
        path: 'catalogs/product/:id',
        name: 'product-edit',
        component: ProductEditView,
        meta: {
          title: 'Редактирование товара',
          requiresAuth: true,
          saveGuard: 'page',
        },
      },
      {
        path: 'catalogs/products/imports',
        name: 'product-imports',
        component: ProductImportsView,
        meta: {
          group: NavGroup.Platform,
          title: 'Импорт товаров',
          requiresAuth: true,
        },
      },
      {
        path: 'catalogs/work-rates',
        name: 'work-rates',
        component: WorkRatesView,
        meta: {
          group: NavGroup.Production,
          title: 'Ставки работ',
          requiresAuth: true,
        },
      },
      {
        path: 'catalogs/product-work-rates',
        name: 'product-work-rates',
        component: ProductWorkRatesView,
        meta: {
          group: NavGroup.Production,
          title: 'Нормы выработки',
          requiresAuth: true,
        },
      },
      {
        path: 'finance',
        name: 'finance-overview',
        component: FinanceOverviewView,
        meta: {
          group: NavGroup.Finance,
          title: 'Обзор',
          requiresAuth: true,
        },
      },
      {
        path: 'finance/pnl',
        name: 'finance-pnl',
        component: FinancePnlView,
        meta: {
          group: NavGroup.Finance,
          title: 'ОПиУ',
          requiresAuth: true,
        },
      },
      {
        path: 'finance/pnl/periods',
        name: 'finance-pnl-periods',
        component: FinancePnlPeriodsView,
        meta: {
          group: NavGroup.Finance,
          title: 'ОПиУ по периодам',
          requiresAuth: true,
        },
      },
      {
        path: 'finance/margin',
        name: 'finance-margin',
        component: FinanceMarginView,
        meta: {
          group: NavGroup.Finance,
          title: 'Маржа',
          requiresAuth: true,
        },
      },
      {
        path: 'finance/products',
        name: 'finance-products',
        component: FinanceProductsView,
        meta: {
          group: NavGroup.Finance,
          title: 'Товары',
          requiresAuth: true,
        },
      },
      {
        path: 'finance/expenses',
        name: 'finance-expenses',
        component: FinanceExpensesView,
        meta: {
          group: NavGroup.Finance,
          title: 'Расходы',
          requiresAuth: true,
        },
      },
      {
        path: 'finance/operations',
        name: 'finance-operations',
        component: FinanceStubView,
        meta: {
          group: NavGroup.Finance,
          title: 'Операции',
          requiresAuth: true,
        },
      },
      {
        path: 'integrations/sync',
        name: 'integrations-sync',
        component: SyncStatusView,
        meta: {
          group: NavGroup.System,
          title: 'Синхронизация данных',
          requiresAuth: true,
        },
      },
      {
        // Старые ссылки и закладки на «Качество данных» ведут на синхронизацию.
        path: 'finance/quality',
        name: 'finance-quality',
        redirect: { name: 'integrations-sync' },
        meta: {
          requiresAuth: true,
        },
      },
      {
        path: 'stepper-demo',
        name: 'stepper-demo',
        component: StepperDemoView,
        meta: {
          title: 'Stepper Demo',
          requiresAuth: true,
        },
      },
    ],
  },
  {
    path: '/login',
    name: 'login',
    component: LoginView,
    meta: {
      title: 'Вход',
    },
  },
  {
    path: '/register',
    name: 'register',
    component: RegisterView,
    meta: {
      title: 'Регистрация',
    },
  },
  {
    path: '/setup-tenant',
    name: 'setup-tenant',
    component: SetupTenantView,
    meta: {
      title: 'Создание пространства',
    },
  },
  {
    path: '/check-email',
    name: 'check-email',
    component: CheckEmailView,
    meta: {
      title: 'Проверьте почту',
    },
  },
  {
    // Публичный маршрут: подтвердить адрес должен уметь и вошедший пользователь,
    // который открыл ссылку из письма в том же браузере.
    path: '/confirm-email',
    name: 'confirm-email',
    component: ConfirmEmailView,
    meta: {
      title: 'Подтверждение адреса',
    },
  },
  {
    path: '/forgot-password',
    name: 'forgot-password',
    component: ForgotPasswordView,
    meta: {
      title: 'Восстановление пароля',
    },
  },
  {
    path: '/reset-password',
    name: 'reset-password',
    component: ResetPasswordView,
    meta: {
      title: 'Новый пароль',
    },
  },
  {
    path: '/auth/yandex/callback',
    name: 'yandex-callback',
    component: OAuthCallbackView,
    meta: {
      title: 'Вход через Яндекс',
      oauthProvider: 'yandex',
    },
  },
  {
    path: '/auth/google/callback',
    name: 'google-callback',
    component: OAuthCallbackView,
    meta: {
      title: 'Вход через Google',
      oauthProvider: 'google',
    },
  },
  {
    path: '/invite',
    name: 'accept-invitation',
    component: AcceptInvitationView,
    meta: {
      title: 'Принятие приглашения',
    },
  },
  {
    path: '/oferta',
    name: 'oferta',
    component: OfertaView,
    meta: {
      title: 'Пользовательское соглашение',
    },
  },
  {
    path: '/privacy-policy',
    name: 'privacy-policy',
    component: PrivacyPolicyView,
    meta: {
      title: 'Политика обработки персональных данных',
    },
  },
  {
    // Единственный catch-all: любое несовпадение отдаёт страницу «не найдено».
    // Без токена каркас приложения недоступен, поэтому страница автономна —
    // сайдбар с недоступными разделами только сбивал бы с толку.
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: NotFoundView,
    meta: {
      title: 'Страница не найдена',
    },
  },
]

export default routes