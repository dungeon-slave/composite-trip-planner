# Composite Trip Planner

Минималистичный визуальный конструктор и планировщик многосегментных маршрутов с динамическим SVG-графом стыковок, хранением данных в браузере (`localStorage`) и экспортом/импортом в `.json`.

## Архитектура проекта (ES Modules, Zero-Build)

```text
composite-trip-planner/
├── .nojekyll                   # Быстрый статический деплой на GitHub Pages без Jekyll
├── index.html                  # Каркас страницы, Empty State, модальные окна
├── styles/
│   └── main.css                # Типографика, стили графа, карточек и скроллбаров
└── src/
    ├── main.js                 # Точка входа: связывает TripStore, GraphView и UI-модули
    ├── domain/
    │   ├── enums.js            # Справочники Currency, TransportType, HubType, ConnectionType, WarningTag
    │   └── validators.js       # Валидация и нормализация JSON при импорте файлов
    ├── store/
    │   └── TripStore.js        # Единый источник правды (state + localStorage + pub/sub)
    ├── graph/
    │   ├── graphLayout.js      # Топологическая раскладка колонок, зоны СТАРТ/ФИНИШ, кривые Безье
    │   ├── labelPlacer.js      # Кандидатный алгоритм расстановки плашек со штрафной функцией
    │   └── GraphView.js        # Статичный SVG-рендер, ResizeObserver, карточка сегмента по клику
    ├── ui/
    │   ├── HeaderView.js       # Управление поездками, Empty State, импорт/экспорт JSON и Markdown
    │   ├── ToolbarView.js      # Сортировка, фильтр по узлу, глобальный тумблер «Все: Туда / Обратно»
    │   ├── RouteCardView.js    # Карточки маршрутов с Segmented Control и in-place переключением
    │   └── RouteModalView.js   # Упрощенный конструктор плеч с автоопределением типов узлов
    └── io/
        ├── jsonPorter.js       # Скачивание и загрузка .json файлов
        └── markdownExport.js   # Формирование Markdown-таблицы в буфер обмена
```

## Локальный запуск

```bash
cd composite-trip-planner
python3 -m http.server 8080
# Откройте http://localhost:8080
```
