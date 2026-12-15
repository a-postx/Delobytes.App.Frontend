module.exports = {
  root: true,
  env: {
    node: true,
    browser: true,
    es2021: true
  },
  extends: [
    'eslint:recommended',
    'plugin:vue/vue3-recommended',
    '@vue/eslint-config-typescript'
  ],
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module'
  },
  overrides: [
    {
      // Тестовые файлы: инлайновые стабы для mount() — это не компоненты приложения,
      // правила про один компонент в файле и типизацию пропсов к ним неприменимы.
      files: ['tests/**/*.ts'],
      rules: {
        'vue/one-component-per-file': 'off',
        'vue/require-default-prop': 'off',
        'vue/require-prop-types': 'off'
      }
    },
    {
      // Type-aware floating-promise detection. Scoped to src/**: tests/** and vite.config.ts
      // are outside tsconfig.json's `include`, and type-aware linting errors out on files
      // absent from the TS project.
      files: ['src/**/*.ts', 'src/**/*.vue'],
      parserOptions: {
        parser: '@typescript-eslint/parser',
        project: ['./tsconfig.json'],
        extraFileExtensions: ['.vue'],
        tsconfigRootDir: __dirname,
        ecmaVersion: 'latest',
        sourceType: 'module'
      },
      rules: {
        '@typescript-eslint/no-floating-promises': ['error', { ignoreVoid: true }],
        '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: { attributes: false } }],
        // `_` — намеренно отбрасываемая часть деструктуризации (`const { class: _, ...delegated }`).
        '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }]
      }
    },
    {
      // Границы API-слоя: HTTP и разбор ошибок живут только в src/services/api/**.
      // Страницы, компоненты и composables обращаются к типизированным endpoint-функциям
      // через фасад @/services/api, а ошибки разбирают через @/services/api/errors.
      files: ['src/**/*.ts', 'src/**/*.vue'],
      excludedFiles: ['src/services/api/**'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: [
              {
                name: 'axios',
                message: 'HTTP-клиент используется только в src/services/api/**; создайте endpoint и вызывайте его через @/services/api'
              },
              {
                name: '@/services/api/client',
                message: 'Модуль HTTP-клиента внутренний; импортируйте API через фасад @/services/api'
              },
              {
                name: '@/services/api',
                importNames: ['axiosInstance'],
                message: 'axiosInstance доступен только внутри src/services/api/**; используйте endpoint-функции из @/services/api'
              },
              {
                name: '@/composables/useApi',
                message: 'Legacy useApi удалён; используйте useApiCall/useAsyncResource и endpoint-функции'
              }
            ],
            patterns: [
              {
                group: ['@/services/api/endpoints/*'],
                message: 'Импортируйте API и типы через фасад @/services/api, а не из endpoint-модуля напрямую'
              }
            ]
          }
        ],
        'no-restricted-syntax': [
          'error',
          {
            selector: "CallExpression[callee.object.name='window'][callee.property.name='confirm']",
            message: 'Уход подтверждается через provideDraftRegistry(); см. usePageDraft.ts'
          },
          {
            selector: "CallExpression[callee.property.name='addEventListener'][arguments.0.value='beforeunload']",
            message: 'Единственный обработчик beforeunload живёт в usePageDraft.ts'
          },
          {
            selector: "CallExpression[callee.name='fetch']",
            message: 'Прямой fetch запрещён вне src/services/api/**; создайте endpoint и вызывайте его через @/services/api'
          },
          {
            selector: "CallExpression[callee.property.name='fetch']",
            message: 'Прямой fetch запрещён вне src/services/api/**; создайте endpoint и вызывайте его через @/services/api'
          },
          {
            selector: "CallExpression[callee.property.name='getClient']",
            message: 'Доступ к HTTP-клиенту запрещён вне src/services/api/**'
          },
          {
            selector: "MemberExpression[property.name='response']",
            message: 'Ручной разбор ответа/ошибки сервера запрещён вне src/services/api/**; используйте @/services/api/errors'
          }
        ]
      }
    },
    {
      // Реестр — единственное место, где живут подтверждение ухода и beforeunload:
      // два обработчика дают два диалога, а confirm вне реестра обходит схему.
      files: ['src/composables/usePageDraft.ts'],
      rules: {
        'no-restricted-syntax': 'off',
        'no-restricted-globals': 'off'
      }
    }
  ],
  rules: {
    'no-console': process.env.NODE_ENV === 'production' ? 'warn' : 'off',
    'no-debugger': process.env.NODE_ENV === 'production' ? 'warn' : 'off',
    'vue/multi-word-component-names': 'off',
    // Схема черновиков: подтверждение ухода и предупреждение о потере живут в реестре страницы.
    'no-restricted-globals': [
      'error',
      { name: 'confirm', message: 'Уход подтверждается через provideDraftRegistry(); см. usePageDraft.ts' },
      { name: 'alert', message: 'Сообщения показываются через toast или диалог схемы черновиков' }
    ],
    'no-restricted-syntax': [
      'error',
      {
        selector: "CallExpression[callee.object.name='window'][callee.property.name='confirm']",
        message: 'Уход подтверждается через provideDraftRegistry(); см. usePageDraft.ts'
      },
      {
        selector: "CallExpression[callee.property.name='addEventListener'][arguments.0.value='beforeunload']",
        message: 'Единственный обработчик beforeunload живёт в usePageDraft.ts'
      }
    ]
  }
}
