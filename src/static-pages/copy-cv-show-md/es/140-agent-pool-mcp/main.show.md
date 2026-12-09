---
id: agent-pool-mcp
lang: es-AR
showmd: v1
speechWait: explicit
title: Agent Pool MCP
period: 2025–2026
projectId: projects/agent-pool-mcp
chat: Muestro Agent Pool MCP: reparto de tareas entre agentes y modelos, y revisión cruzada entre modelos.
---

## [agent-pool-mcp | mode=read] Agent Pool MCP
@audio ../../../copy-cv-show-audio/barzana-2/275507133dc09253cfdf39540e438dc65ac4fead92fb12eacd031f9ebd0dfa8d/clips/14-short-agent-pool-mcp-f05c188c0780.opus
@align ../../../copy-cv-show-audio/barzana-2/275507133dc09253cfdf39540e438dc65ac4fead92fb12eacd031f9ebd0dfa8d/aligned/14-short-agent-pool-mcp.json

<!-- @go projects/agent-pool-mcp -->Cuando en un trabajo participan varios modelos y suscripciones distintas, manejarlos a mano se vuelve imposible muy rápido.
<!-- @show article.agent-pool-mcp.intro -->Agent Pool MCP es una capa de ejecución independiente que reparte tareas entre agentes según los modelos, las cuentas y los límites disponibles.
Acá en el <!-- @show media/agent-pool-mcp/image/process-illustration -->esquema se ve la lógica del pool: el sistema lanza workers en segundo plano, sigue el estado de los procesos y permite separar la ejecución de una <!-- @select article.agent-pool-mcp.review-branch text:"consenso entre modelos" -->revisión independiente con otro modelo.<!-- /select -->
Al final, los modelos más potentes se concentran en <!-- @mark article.agent-pool-mcp.result marker:underline series:agent-pool-result -->las decisiones y los rápidos se encargan de la rutina.
Y este mismo pool pasa a ser la base de ejecución de Agent Portal.
