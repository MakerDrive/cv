---
id: project-graph-mcp
lang: es-AR
showmd: v1
speechWait: explicit
title: Project Graph MCP
period: 2025–2026
projectId: projects/project-graph-mcp
chat: Muestro Project Graph MCP: un mapa compacto del código y contexto comprimido para agentes.
---

## [project-graph-mcp | mode=read] Project Graph MCP
@audio ../../../copy-cv-show-audio/barzana-2/275507133dc09253cfdf39540e438dc65ac4fead92fb12eacd031f9ebd0dfa8d/clips/13-short-project-graph-mcp-2ad2b8244265.opus
@align ../../../copy-cv-show-audio/barzana-2/275507133dc09253cfdf39540e438dc65ac4fead92fb12eacd031f9ebd0dfa8d/aligned/13-short-project-graph-mcp.json

<!-- @go projects/project-graph-mcp -->Cuando trabajan con bases de código grandes, los agentes de IA gastan una cantidad enorme de tokens leyendo código fuente.
Para resolver ese problema <!-- @show article.project-graph-mcp.repository-root -->desarrollé Project Graph, un servidor MCP abierto que construye un mapa compacto del proyecto, sus componentes y sus dependencias.
En la <!-- @show media/project-graph-mcp/image/process-illustration -->ilustración se muestra cómo, en vez de cargar todo el repositorio, <!-- @select article.project-graph-mcp.compact-context text:"contexto estructurado compacto de ingeniería" -->el agente recibe solo la zona<!-- /select --> que necesita, sus conexiones y documentación estructurada.
Y en un modo compacto especial puede <!-- @select article.project-graph-mcp.focus-zone text:"reducción de 10-50x del contexto estructural del proyecto" -->leer y editar código comprimido, ahorrando bastante contexto sin perder la visión de conjunto.<!-- /select -->
