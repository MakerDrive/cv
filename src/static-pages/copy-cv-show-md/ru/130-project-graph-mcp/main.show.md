---
id: project-graph-mcp
lang: ru-RU
showmd: v1
speechWait: explicit
title: Project Graph MCP
period: 2025–2026
projectId: projects/project-graph-mcp
chat: Показываю Project Graph MCP — компактную карту кодовой базы и сжатый контекст для агентов.
---

## [project-graph-mcp | mode=read] Project Graph MCP
@audio ../../../copy-cv-show-audio/barzana-2/0cbad341b9d579b4ca25dc92d3306ac695b37497d21f51e92544aa4fadb92904/clips/13-short-project-graph-mcp-3013f1a4d20e.opus
@align ../../../copy-cv-show-audio/barzana-2/0cbad341b9d579b4ca25dc92d3306ac695b37497d21f51e92544aa4fadb92904/aligned/13-short-project-graph-mcp.json

<!-- @go projects/project-graph-mcp -->При работе с большими кодовыми базами AI-агенты расходуют огромное количество токенов на чтение исходного кода.
Для решения этой проблемы я <!-- @show article.project-graph-mcp.repository-root -->разработал Project Graph — открытый MCP-сервер, который строит компактную карту проекта, его компонентов и зависимостей.
На <!-- @show media/project-graph-mcp/image/process-illustration -->иллюстрации показано, как вместо загрузки всего репозитория <!-- @select article.project-graph-mcp.compact-context text:"компактный структурированный инженерный контекст" -->агент получает только нужную зону,<!-- /select --> её связи и структурированную документацию.
А в специальном компактном режиме он умеет <!-- @select article.project-graph-mcp.focus-zone text:"сокращение структурного контекста проекта в 10-50 раз" -->читать и редактировать сжатый код, существенно экономя контекст и сохраняя общую картину.<!-- /select -->
