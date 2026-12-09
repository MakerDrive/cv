---
id: symbiote-engine
lang: es-AR
showmd: v1
speechWait: explicit
title: Symbiote Engine
period: 2025–2026
projectId: projects/symbiote-engine
chat: Muestro la capa de ejecución del lado del servidor, Symbiote Engine, y sus grafos de ejecución.
---

## [symbiote-engine | mode=read] Symbiote Engine
@audio ../../../copy-cv-show-audio/barzana-2/275507133dc09253cfdf39540e438dc65ac4fead92fb12eacd031f9ebd0dfa8d/clips/09-short-symbiote-engine-c6f9ccb544ef.opus
@align ../../../copy-cv-show-audio/barzana-2/275507133dc09253cfdf39540e438dc65ac4fead92fb12eacd031f9ebd0dfa8d/aligned/09-short-symbiote-engine.json

<!-- @go projects/symbiote-engine -->En distintos proyectos suelen repetirse las mismas tareas del lado del servidor, y para eso, junto a la capa visual, apareció Symbiote Engine.
Es una <!-- @show article.symbiote-engine.intro -->biblioteca abierta de módulos de servidor componibles, no un framework rígido.
En el <!-- @show media/symbiote-engine/image/process-illustration -->esquema se muestra su arquitectura: comandos, servicios, grafos de ejecución y almacenamiento de estado <!-- @select article.symbiote-engine.readonly-graph-demo text:"primitivas de servidor componibles" -->se arman con bloques claros.<!-- /select -->
Cualquier acción en la interfaz se puede conectar con una cadena de ejecución transparente y obtener un resultado observable.
<!-- @mark article.symbiote-engine.workspace-join marker:arrow series:engine-workspace -->Engine funciona solo o junto con Symbiote UI, y forman la base del siguiente escalón, Symbiote Workspace.
