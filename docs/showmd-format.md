# ShowMD v1: формат сцены CV Show

> **ЧЕРНОВИК v1 — НЕ УТВЕРЖДЁН.** Документ описывает предлагаемый контракт. Он не является действующим форматом.
> Действующий формат 30 боевых сцен — legacy (`cvShowMdFormat.js`), его описывает `docs/cv-show-authoring.md`.
> Утверждение владельцем обязательно до компилятора, runtime-изменений и миграции сцен.

Каждое правило ниже должно проверяться кодом. Что статически не проверяемо, помечено как **предел проверки**.

## 0. Решения (утверждены владельцем 2026-11-29)

> Утверждено владельцем. Формат v1 и раскладка каталога действуют с этой даты; разделы 1–12 описывают прежний черновик и переписываются по шагам плана.

- **Источник.** Каталог сцен — единственный источник. Presentation Project
  собирает компилятор, в git он не хранится.
- **Раскладка.** `<locale>/<NNN-id>/main.show.md` и `details.show.md`.
  Порядок задаёт префикс `NNN` (шаг 10: 010, 020, …). Файл с префиксом `_`
  или `draft: true` не собирается.
- **Ветка.** `details.show.md` в папке сцены — её подробная ветка; связь
  задаёт папка, а не поле или событие. Поведение — как в текущем плеере
  (`presentationContext.js`, `compositionTime.js`): в коротком режиме ветка
  предлагается кнопкой в чате на всё время сцены; в полном режиме играет
  сразу после сцены; возврат — после конца основной сцены, на паузе.
- **Поля сцены (frontmatter).** `id`, `lang`, `chat` (текст в чате),
  `actionLabel` (кнопка ветки), `title`, `period`, `projectId`. Длительности, хеши медиа и `subtitle` не пишутся:
  их выводит компилятор из файлов аудио и текста.
- **Время жестов.** Плееру нужны `leadMs`, `gestureDurationMs`, `settleBy`
  и зависимости у каждой ячейки. Геометрии при сборке нет, поэтому
  компилятор берёт длительности по умолчанию для намерения и проверяет
  бюджет; подстройку под геометрию делает плеер. `@show` разворачивается
  в прокрутку и рамку с зависимостью между ними. Текущие ручные `lead:`
  после миграции изменятся — нужна живая проверка.
- **Текст и клип.** Клип и Whisper-разметка переиспользуются как файлы.
  `manifest.json` (папка над `clips/`) хранит `speechSha256` — SHA-256
  текста озвучки в нормализованном виде. Для 30 текущих сцен совпадение
  проверено. Правка текста без перезаписи клипа — ошибка проверки
  (`checkSceneClip` в `scripts/cv-show-md-check-v1.js`).
- **Аудио вне сборки.** Генерация звука в рамки не входит: клип приходит
  готовым файлом (платный API или файл владельца). Компилятор читает клип,
  разметку и `manifest.json` и не зависит от релиза аудио. Привязка релиза
  к хешу проекта (`authoringProjectHash`) — легаси, удаляется в шаге 10.
  Клип не режется: один клип на сцену, время команд — по словам разметки.
- **Легаси.** Не сохраняется. Переключение и удаление — шаги 9 и 10 плана.

## 1. Область

- Один файл `*.show.md` = одна сцена: один клип озвучки (`@audio`) и его выравнивание (`@align`).
- v1 включается **объявлением во frontmatter**: `showmd: v1`. Файл без `showmd` — legacy. Значение, отличное от `v1`, — ошибка.
- Этот документ не меняет runtime, компилятор, Project и 30 сцен. Он задаёт контракт, по которому пишется чекер `npm run cv-show:check`.

## 2. Синтаксис v1

Грамматика (EBNF, терминалы в кавычках):

```ebnf
file            = frontmatter, { scene } ;
frontmatter     = "---", { line }, "---" ;          (* должна содержать showmd: v1 *)
scene           = "## [", scene-id, { "|", meta }, "]", title, eol,
                  [ "@audio ", path, eol ], [ "@align ", path, eol ],
                  { narration-line } ;
narration-line  = { text | cue | selection }, eol ;
cue             = "<!--", ws, "@", intent, ws, target, [ ws, argument ], [ ws, policy ], ws, "-->" ;
selection       = "<!--", ws, "@select", ws, target, [ ws, as-underline ], [ ws, policy ], ws, "-->",
                  phrase,
                  "<!--", ws, "/select", ws, "-->" ;
intent          = "go" | "show" | "mark" | "do" | "media" ;
target          = semantic-id | quoted-selector ;
quoted-selector = '"', { any-char-but-quote-or-space }, '"' ;
argument        = as-underline                    (* только mark и select *)
                | action                          (* только do: "click" *)
                | media-mode ;                    (* только media: SHOW_MEDIA_MODES *)
as-underline    = "as:underline" ;
policy          = "policy:", ( "required" | "optional" ) ;
phrase          = text, { text } ;                (* без вложенных cue и selection *)
```

Правила, которые грамматика не выражает:

- `@select` открывается и закрывается парой. Вложение запрещено. Закрытие без открытия и открытие без закрытия — ошибки.
- Фраза внутри `@select` остаётся в речи ровно один раз и задаёт речевой якорь: его первое слово.
- Комментарий `<!-- … -->` не попадает в речь. Он занимает позицию в тексте и разделяет слова.
- Одиночный cue привязан к **следующему произносимому слову** той же сцены. Cue без следующего слова — ошибка.
- Слова озвучки (после удаления комментариев, по пробелам) сопоставляются со словами `@align` минимальной правкой по нормализованному тексту. Числа и аббревиатуры записаны по-разному (`2022` и «две тысячи двадцать второго», `SMS` и «эс эм эс»), поэтому равенство числа слов не требуется. Нужна доля сопоставленных слов не ниже 75 %; иначе бюджет не проверяется. Непарное слово получает время следующего сопоставленного слова.
- Каждая сцена с якорями обязана иметь `@audio` и `@align`.
- Target `semantic-id` разрешается по реестру CV (см. раздел 10). Quoted-selector проверяется только по грамматике.

Пример разметки — в разделе 8.

## 3. Таблица намерений

| Намерение | Результат | Класс восстановления | Что происходит при restore |
|---|---|---|---|
| `@go цель` | Переход к маршруту, проекту или панели через зарегистрированный переход | `required` | Состояние перехода восстанавливается (без анимации) |
| `@show цель` | Цель приводится в видимую область и подсвечивается. Нужное раскрытие — отдельная операция состояния | раскрытие — `required`; подсветка — `decorative` | Применяется состояние раскрытия; подсветка пропускается |
| `@mark цель [as:underline]` | Указатель, рамка или подчёркивание (по геометрии, раздел 4) | `decorative` | Пропускается |
| `@select цель [as:underline] … /select` | Выделение диапазона текста на речевом якоре | `decorative`; `dependent`, если зависит от раскрытия или перехода | Пропускается |
| `@do цель click` | Вызов известного типизированного действия | `required`, если нужно состояние; `dependent`, если предпосылка не выполнена | Повторяется только для операций с определённым восстановлением состояния |
| `@media цель режим` | Адресация записи каталога и известного режима (`SHOW_MEDIA_MODES`) | как у существующих контроллеров | Позиция восстанавливается для уже поддерживаемых видов; зависимая команда пропускается без готовности медиа |

Класс по умолчанию задаётся таблицей. Явный `policy:` переопределяет его (раздел 11).

## 4. Выбор жеста по геометрии цели

Тип жеста выбирается по геометрии цели в момент разрешения (runtime):

| Геометрия цели | Жест |
|---|---|
| Компактная одиночная цель | Указатель или обводка |
| Крупный прямоугольный блок | Рамка |
| Текстовый Range (фраза внутри блока) | Подчёркивание по строкам |
| Интерактивная цель (контрол) | Точка нажатия из геометрии контрола |

`as:underline` — необязательный override. Он задаёт подчёркивание явно.

- Разрешён только у `@mark` и `@select`. Для других намерений — ошибка проверки.
- Для несовместимой цели (например, блок без текстового Range) runtime выдаёт диагностику. Статически это не проверяется.
- Приоритет override над автоматическим выбором и поведение для многострочного Range — **открытая точка 3**.

## 5. Бюджет жеста

Правило времени (runtime):

- Начало жеста = время речевого слова якоря − оценка времени пути курсора.
- Жест должен завершиться до следующего якоря или до конца окна сцены. Резерв на обязательный результат выделяется заранее.
- Просроченный визуальный эффект **не задерживает речь**: его пропускают (`decorative`) или применяют программно (`required`).

Статическая часть (чекер): для каждого якоря окно `W = T(следующий якорь сцены или конец сцены) − T(якорь)`, где `T` — время начала слова по `@align`. Требуется `W ≥ 800 мс`.

- `800 мс` — **предлагаемая константа** (`CV_SHOW_MD_V1_MIN_GESTURE_WINDOW_MS`), владельцем не утверждена. См. открытую точку 2.
- Два якоря на одном слове дают `W = 0` и ошибку.
- Оценка пути и фактическая длительность жеста — **предел проверки**: они зависят от геометрии в живом DOM.

## 6. Классы отказа и деградации

| Класс | Поведение при промахе или опоздании |
|---|---|
| `decorative` | Молчаливый пропуск. Пользователь не видит сообщения |
| `required` | Незавершённый жест отменяется. Программный переход применяется один раз, пока он ещё актуален |
| `dependent` | Пропуск с записью в лог и идентификатором корневого сбоя, из-за которого зависимость не выполнена |

Что **не меняется**:

- Классы восстановления аудио и жёсткой навигации — как в текущем runtime. Существующие тесты на эти классы остаются обязательными.
- Правила `dependent` для аудио и навигации не расширяются.

## 7. Открытые точки

1. **Вложение и перекрытие `@select`.** Вложение запрещено. Нужно решить, как автор выражает две цели на одной произносимой фразе. Варианты: две последовательные пары на разных словах, либо cue на той же фразе с одним `@select`.
2. **Бюджет на границе сцены.** Нужно определить preroll-окно для первого слова, предел для последнего жеста и возможность переноса обязательного результата за границу сцены. Без этого нельзя однозначно считать миграцию стартовых переходов. Константа 800 мс — предложение.
3. **`as:underline` и автоматический жест.** Нужно закрепить приоритет override и его применимость к многострочному Range и к цели, которая в другой локали разрешилась в блок. Это влияет на форму и на оценку длительности.

## 8. Примеры разметки

> **ПРЕДЛАГАЕМАЯ РАЗМЕТКА, А НЕ ДЕЙСТВУЮЩИЙ ФОРМАТ.** Ids взяты из 30 сцен, но сами файлы в v1 не переписаны.
> Соответствие legacy-политикам и проверка бюджета не выполнялись. Цель примеров — показать синтаксис.

Каждая команда ставится **перед** словом, к которому она относится. Команда в конце фразы без следующего слова — ошибка (раздел 2). Примеры взяты из реальных текстов сцен и проверены `npm run cv-show:check` на временной копии сцены.

Пример 1, `complexscan.show.md`: диапазон выделяет фразу, точка отмечает другое слово той же фразы.

```markdown
Это была <!-- @select article.complexscan.product-line as:underline -->коммерческая линия оборудования<!-- /select --> для <!-- @mark article.complexscan.product-line --> автоматизации предметной съёмки.
```

Пример 2, `positioning.show.md`: явный `policy:required` сохраняет жёсткое поведение текущей рамки.

```markdown
Я ар эн ди инженер. <!-- @show profile.experience.15-plus policy:required -->Сейчас, в две тысячи двадцать шестом году, мой основной фокус это программные платформы.
```

Пример 3, `finale.show.md`: команда перед словом, на котором срабатывает действие.

```markdown
Здесь можно подробнее посмотреть мои проекты, открыть резюме, <!-- @do chat.actions.finale click -->исходный код или связаться со мной.
```

## 9. Совместимость с текущим состоянием

- 30 сцен в `src/static-pages/copy-cv-show-md/` — **legacy**: frontmatter без `showmd`, cue-строки `@scroll`, `@focus`, `@marker`, `@navigate`, `@click`, `@select`, параметры `at:`, `lead:`, `gesture:`, `settle:`, `after:`, `policy:`, `#id`.
- Признак v1 — `showmd: v1` во frontmatter. Чекер выбирает правила по этому признаку.
- Legacy-грамматику владеет `src/static-pages/js/show-md/cvShowMdFormat.js`. Чекер использует её и не переписывает.
- v1 не меняет legacy-разбор, runtime и Project. Сцены переписываются только после утверждения формата и миграции (шаги 1 и 7 плана).
- Пересечение с Project: в `cvShowMdProject.js` (строка 18, комментарий к модулю) `policy:`, не заданный у cue, означает «нет записи директивы». В `cvShowMdFormat.js` каждый cue получает директиву. Две семантики расходятся. Это описано в разделе 11.

## 10. Статическая проверка (`npm run cv-show:check`)

Реализация: `scripts/cv-show-md-check.js` (CLI и legacy-режим), `scripts/cv-show-md-check-v1.js` (v1), `scripts/cv-show-md-check-registry.js` (реестр целей).

Проверки legacy-режима (по умолчанию для файлов без `showmd`):

- разбор через `cvShowMdFormat.js`; ошибка — `файл:строка`;
- известность cue (`CV_SHOW_MD_CUE_NAMES`, из парсера);
- существование и однозначность цели по реестру (раздел ниже);
- режим медиа: `SHOW_MEDIA_MODES` из `symbiote-ui/chat/show-runtime`;
- якорь `at:` и цитата маркера `quote:` встречаются в тексте сцены;
- файлы `@audio` и `@align` существуют.

Проверки v1 (`showmd: v1`): всё из раздела 2 и 3 (синтаксис, пары `@select`, аргументы, `policy:`), реестр целей, бюджет из раздела 5, сопоставление слов с `@align` (раздел 2, доля не ниже 75 %).

**Реестр целей** переиспользует CV-источники, а не собственный список:

- `article.<slug>.<block>` — `parsePortfolioArticleBlocks` из `src/static-pages/data/portfolioArticleMedia.js` по `src/static-pages/copy-content/projects/<slug>/{ru,en,es}.md`. Дубликаты блока в одном файле — ошибка однозначности.
  Цель разрешается **в локали сцены** (`lang: ru-RU` → `ru.md`). Каждая локаль может быть другим шоу, поэтому блок или проект, которых нет в локали сцены, — ошибка, даже если они есть в другой локали. Сцена с языком вне `ru`, `en`, `es` — ошибка на строке 1.
- `media/…` — `PORTFOLIO_MEDIA_CATALOG` из `src/static-pages/data/portfolioMediaCatalog.js` (`id` и `targetIds`). Дубликаты `id` в каталоге — ошибка реестра.
- `project-card.<slug>`, `project-preview.<slug>`, `project-link.<slug>.(github|demo)`, `projects/<slug>` — слаг должен быть проектом с `ru.md`.
- Фиксированные id (`profile.experience`, `profile.experience.15-plus`, `profile.contacts`, `profile/photo`, `projects/index`, `project-preview.grid`, `portfolio.show-stage`, `portfolio/header|workspace|viewer`) — резолвер не экспортирует список. Они продублированы в `CV_SHOW_FIXED_TARGET_IDS` с источниками `tour-player/index.js` и `targetResolution.js`. Тест `cvShowMdCheck.test.js` проверяет, что каждый id всё ещё упоминается в этих файлах.
- `chat.actions.<id>`, `chat.action.<scene>.<action>`, `portfolio.map.*` — проверяется только грамматика.

**Пределы статической проверки** (не доказываются чекером):

- видимость цели и её уникальность в живом DOM;
- существование панели, которая ещё не смонтирована или скрыта (отсутствие в DOM не доказывает отсутствие цели);
- quoted-selector (только грамматика);
- геометрия, выбор жеста и фактическая длительность;
- соответствие `as:underline` цели.

## 11. Конфликт классов с авторским `policy`

**Факт.** Текущие авторские сцены задают `policy:required` на маркерах и рамках:

- `@marker` — 24 из 24 директив;
- `@focus` — 94 из 95 директив.

Всего 118 мест (полный список — Приложение A). Например, `positioning.show.md:15` (`@marker oval`) и `positioning.show.md:17` (`@focus`). Одна `@focus` без `policy:` — `autobox-details.show.md:18`.

Требование владельца «рамка и маркер — всегда `decorative`, молчаливый пропуск» расходится с этими политиками. Поэтому правило сосуществования такое:

1. Явный авторский `policy:` **главнее** класса по умолчанию.
2. `policy:required` в v1 сохраняет жёсткое поведение (раздел 6): отмена жеста и однократный программный переход.
3. `policy:optional` переводит директиву в `decorative`.
4. Если `policy:` не задан, класс берётся из таблицы намерений (раздел 3). Для маркера и рамки это `decorative`.
5. Поведение legacy-сцен этим правилом **не меняется**. Оно относится только к v1-файлам.

Семантика legacy-Project (`policy:` не задан = нет записи директивы, `cvShowMdProject.js`, строка 18) отличается от `cvShowMdFormat.js` (директива создаётся всегда). Правила раздела 11 описаны независимо от этого выбора. Для v1 семантика `policy:` по умолчанию **не выбрана**: пока утверждается, создаётся ли директива для cue без `policy:`.

## 12. Где лежит спека и почему не в `skills/show/`

- В репозитории `cv` нет каталога `skills/`. Skills живут в Team Memory как облачные Google Docs.
- Облачная копия спеки — шаг 11 плана. В этом прогоне нет права писать в Google Docs, поэтому рабочая спека лежит здесь, в `docs/`, рядом с `cv-show-authoring.md`.
- Когда спека будет утверждена, её облачная копия станет каноничной для Team Memory. Файл в репозитории тогда ссылается на неё, а не дублирует.

## Приложение A. Авторские `policy:required` на маркере и рамке

Снимок на **2026-11-28**. Источник: `src/static-pages/copy-cv-show-md/*.show.md`.
Учитываются строки, которые начинаются с `@marker` или `@focus` и содержат `policy:required`.

**Итого: 118** (`@marker`: 24, `@focus`: 94) в 30 файлах.
Формат: `файл.show.md:строка` — номер строки в файле сцены.

### adaptive-maximo-workbench.show.md (7)

- `adaptive-maximo-workbench.show.md:16` — `@focus`
- `adaptive-maximo-workbench.show.md:18` — `@focus`
- `adaptive-maximo-workbench.show.md:20` — `@focus`
- `adaptive-maximo-workbench.show.md:22` — `@focus`
- `adaptive-maximo-workbench.show.md:24` — `@focus`
- `adaptive-maximo-workbench.show.md:26` — `@focus`
- `adaptive-maximo-workbench.show.md:28` — `@focus`

### agent-pool-details.show.md (4)

- `agent-pool-details.show.md:14` — `@focus`
- `agent-pool-details.show.md:16` — `@marker`
- `agent-pool-details.show.md:18` — `@marker`
- `agent-pool-details.show.md:20` — `@marker`

### agent-pool-mcp.show.md (2)

- `agent-pool-mcp.show.md:16` — `@focus`
- `agent-pool-mcp.show.md:18` — `@marker`

### agent-portal-details.show.md (3)

- `agent-portal-details.show.md:16` — `@focus`
- `agent-portal-details.show.md:20` — `@focus`
- `agent-portal-details.show.md:22` — `@focus`

### agent-portal.show.md (6)

- `agent-portal.show.md:16` — `@marker`
- `agent-portal.show.md:18` — `@focus`
- `agent-portal.show.md:20` — `@marker`
- `agent-portal.show.md:22` — `@focus`
- `agent-portal.show.md:24` — `@focus`
- `agent-portal.show.md:26` — `@marker`

### autobox-details.show.md (2)

- `autobox-details.show.md:14` — `@focus`
- `autobox-details.show.md:16` — `@marker`

### autobox.show.md (11)

- `autobox.show.md:16` — `@focus`
- `autobox.show.md:18` — `@focus`
- `autobox.show.md:20` — `@focus`
- `autobox.show.md:22` — `@focus`
- `autobox.show.md:24` — `@focus`
- `autobox.show.md:26` — `@focus`
- `autobox.show.md:28` — `@focus`
- `autobox.show.md:30` — `@focus`
- `autobox.show.md:32` — `@focus`
- `autobox.show.md:34` — `@focus`
- `autobox.show.md:36` — `@focus`

### complexscan-details.show.md (3)

- `complexscan-details.show.md:14` — `@focus`
- `complexscan-details.show.md:16` — `@focus`
- `complexscan-details.show.md:20` — `@marker`

### complexscan.show.md (6)

- `complexscan.show.md:16` — `@focus`
- `complexscan.show.md:18` — `@focus`
- `complexscan.show.md:20` — `@focus`
- `complexscan.show.md:22` — `@focus`
- `complexscan.show.md:28` — `@focus`
- `complexscan.show.md:32` — `@marker`

### f360-details.show.md (1)

- `f360-details.show.md:14` — `@focus`

### f360-studio.show.md (2)

- `f360-studio.show.md:16` — `@focus`
- `f360-studio.show.md:18` — `@focus`

### finale.show.md (4)

- `finale.show.md:16` — `@focus`
- `finale.show.md:18` — `@focus`
- `finale.show.md:20` — `@focus`
- `finale.show.md:24` — `@marker`

### lifecycle-messaging-platform.show.md (4)

- `lifecycle-messaging-platform.show.md:18` — `@marker`
- `lifecycle-messaging-platform.show.md:20` — `@focus`
- `lifecycle-messaging-platform.show.md:22` — `@marker`
- `lifecycle-messaging-platform.show.md:24` — `@marker`

### lifecycle-platform-details.show.md (5)

- `lifecycle-platform-details.show.md:14` — `@focus`
- `lifecycle-platform-details.show.md:16` — `@focus`
- `lifecycle-platform-details.show.md:18` — `@focus`
- `lifecycle-platform-details.show.md:20` — `@marker`
- `lifecycle-platform-details.show.md:22` — `@marker`

### maximo-workbench-details.show.md (4)

- `maximo-workbench-details.show.md:16` — `@focus`
- `maximo-workbench-details.show.md:18` — `@focus`
- `maximo-workbench-details.show.md:20` — `@focus`
- `maximo-workbench-details.show.md:22` — `@focus`

### mobile-smm-details.show.md (4)

- `mobile-smm-details.show.md:14` — `@focus`
- `mobile-smm-details.show.md:16` — `@focus`
- `mobile-smm-details.show.md:18` — `@focus`
- `mobile-smm-details.show.md:24` — `@focus`

### mobile-smm-platform.show.md (4)

- `mobile-smm-platform.show.md:16` — `@focus`
- `mobile-smm-platform.show.md:18` — `@marker`
- `mobile-smm-platform.show.md:20` — `@marker`
- `mobile-smm-platform.show.md:22` — `@focus`

### photopizza-details.show.md (2)

- `photopizza-details.show.md:16` — `@focus`
- `photopizza-details.show.md:18` — `@focus`

### photopizza.show.md (13)

- `photopizza.show.md:18` — `@focus`
- `photopizza.show.md:20` — `@focus`
- `photopizza.show.md:22` — `@focus`
- `photopizza.show.md:26` — `@focus`
- `photopizza.show.md:28` — `@focus`
- `photopizza.show.md:30` — `@focus`
- `photopizza.show.md:32` — `@focus`
- `photopizza.show.md:34` — `@focus`
- `photopizza.show.md:36` — `@focus`
- `photopizza.show.md:38` — `@focus`
- `photopizza.show.md:40` — `@focus`
- `photopizza.show.md:42` — `@focus`
- `photopizza.show.md:44` — `@focus`

### positioning.show.md (2)

- `positioning.show.md:15` — `@marker`
- `positioning.show.md:17` — `@focus`

### project-graph-details.show.md (3)

- `project-graph-details.show.md:14` — `@focus`
- `project-graph-details.show.md:16` — `@focus`
- `project-graph-details.show.md:20` — `@focus`

### project-graph-mcp.show.md (3)

- `project-graph-mcp.show.md:16` — `@focus`
- `project-graph-mcp.show.md:18` — `@focus`
- `project-graph-mcp.show.md:20` — `@focus`

### symbiote-engine-details.show.md (1)

- `symbiote-engine-details.show.md:14` — `@focus`

### symbiote-engine.show.md (3)

- `symbiote-engine.show.md:16` — `@focus`
- `symbiote-engine.show.md:18` — `@focus`
- `symbiote-engine.show.md:20` — `@marker`

### symbiote-ui-details.show.md (2)

- `symbiote-ui-details.show.md:16` — `@focus`
- `symbiote-ui-details.show.md:20` — `@marker`

### symbiote-ui.show.md (6)

- `symbiote-ui.show.md:16` — `@focus`
- `symbiote-ui.show.md:18` — `@focus`
- `symbiote-ui.show.md:20` — `@focus`
- `symbiote-ui.show.md:22` — `@focus`
- `symbiote-ui.show.md:24` — `@focus`
- `symbiote-ui.show.md:26` — `@marker`

### symbiote-video-studio.show.md (1)

- `symbiote-video-studio.show.md:16` — `@focus`

### symbiote-workspace.show.md (4)

- `symbiote-workspace.show.md:16` — `@focus`
- `symbiote-workspace.show.md:18` — `@focus`
- `symbiote-workspace.show.md:20` — `@focus`
- `symbiote-workspace.show.md:24` — `@focus`

### video-studio-details.show.md (2)

- `video-studio-details.show.md:14` — `@focus`
- `video-studio-details.show.md:16` — `@marker`

### workspace-details.show.md (4)

- `workspace-details.show.md:14` — `@focus`
- `workspace-details.show.md:16` — `@marker`
- `workspace-details.show.md:18` — `@focus`
- `workspace-details.show.md:20` — `@focus`
