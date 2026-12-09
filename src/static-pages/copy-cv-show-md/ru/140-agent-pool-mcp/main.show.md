---
id: agent-pool-mcp
lang: ru-RU
showmd: v1
speechWait: explicit
title: Agent Pool MCP
period: 2025–2026
projectId: projects/agent-pool-mcp
chat: Показываю Agent Pool MCP — распределение задач между агентами, моделями и кросс-модельную проверку.
---

## [agent-pool-mcp | mode=read] Agent Pool MCP
@audio ../../../copy-cv-show-audio/barzana-2/0cbad341b9d579b4ca25dc92d3306ac695b37497d21f51e92544aa4fadb92904/clips/14-short-agent-pool-mcp-b2c15e0d0f96.opus
@align ../../../copy-cv-show-audio/barzana-2/0cbad341b9d579b4ca25dc92d3306ac695b37497d21f51e92544aa4fadb92904/aligned/14-short-agent-pool-mcp.json

<!-- @go projects/agent-pool-mcp -->Когда в работе участвуют сразу несколько разных моделей и подписок, управлять ими вручную быстро становится невозможно.
<!-- @show article.agent-pool-mcp.intro -->Agent Pool MCP — это самостоятельный исполнительный слой, который распределяет задачи между агентами с учётом доступных моделей, аккаунтов и лимитов.
Здесь на <!-- @show media/agent-pool-mcp/image/process-illustration -->схеме видна логика пула: система запускает фоновых воркеров, отслеживает состояние процессов и позволяет разделять исполнение и <!-- @select article.agent-pool-mcp.review-branch text:"Кросс-модельный консенсус" -->независимую кросс-модельную проверку.<!-- /select --> В итоге сильные модели фокусируются на <!-- @mark article.agent-pool-mcp.result marker:underline series:agent-pool-result -->решениях, а быстрые берут на себя рутину — и этот же пул становится исполнительным фундаментом для Agent Portal.
