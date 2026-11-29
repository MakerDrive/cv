---
id: project-graph-details
lang: ru-RU
showmd: v1
chat: Подробная ветка: Project Graph MCP.
---

## [project-graph-details | mode=read] project-graph-details
@audio ../../../copy-cv-show-audio/barzana-2/28e4b6f981c84e043c5bcdac434df78016e91cd38305cf80961a1e6eb8ad5bcd/clips/24-detail-project-graph-details-b3c5466b2fd6.opus
@align ../../../copy-cv-show-audio/barzana-2/28e4b6f981c84e043c5bcdac434df78016e91cd38305cf80961a1e6eb8ad5bcd/aligned/24-detail-project-graph-details.json

<!-- @show article.project-graph-mcp.repository-root until:turn-end -->Project Graph анализирует структуру репозитория и готовит несколько представлений одного проекта.
Это зависимости, <!-- @show article.project-graph-mcp.compact-skeleton -->скелеты кода, компактная карта и проверяемые факты.
Цель здесь не в том, чтобы загрузить весь репозиторий в контекст модели.
Наоборот.
Сначала строится компактная структура.
После этого сильная модель получает только тот участок, который действительно нужен для конкретной задачи.
Отдельно система может хранить <!-- @select article.project-graph-mcp.browser-fact text:"проверяемые браузерные факты" -->факты браузерной или другой внешней проверки.<!-- /select -->
То есть модель получает не только пересказ кода, но и структурированный контекст с происхождением конкретной информации.
Более быстрая и дешёвая модель может заниматься построением карты.
А более сильная модель использовать <!-- @show article.project-graph-mcp.focus-zone -->уже сфокусированный контекст для решения сложной задачи.
Я рассматриваю этот слой как практический context engineering.
То есть как управление тем, какую структуру проекта модель видит, в каком объёме и с какими связями.
