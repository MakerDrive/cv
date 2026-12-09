---
id: agent-portal
lang: es-AR
showmd: v1
speechWait: explicit
title: Agent Portal
period: 2025–2026
projectId: projects/agent-portal
chat: Muestro Agent Portal: Kanban ejecutable, grupos de recursos y galería de la interfaz en funcionamiento.
---

## [agent-portal | mode=read] Agent Portal
@audio ../../../copy-cv-show-audio/barzana-2/275507133dc09253cfdf39540e438dc65ac4fead92fb12eacd031f9ebd0dfa8d/clips/15-short-agent-portal-c4bab77c2b1b.opus
@align ../../../copy-cv-show-audio/barzana-2/275507133dc09253cfdf39540e438dc65ac4fead92fb12eacd031f9ebd0dfa8d/aligned/15-short-agent-portal.json

<!-- @go projects/agent-portal -->Cuando empecé Agent Portal todavía no había una solución adecuada para orquestar distintos harnesses de agentes en un mismo proceso.
Así apareció un proyecto abierto, un «harness de harnesses», que reúne Project Graph, Agent Pool y memoria de largo plazo en un <!-- @show article.agent-portal.workspace -->único circuito de trabajo.
En el centro del sistema hay un <!-- @select article.agent-portal.kanban-board text:"tablero Kanban ejecutable" -->Kanban ejecutable:<!-- /select --> cada columna está asociada a su propio agente, modelo, skills y harness.
A medida que avanza la tarea, el sistema cambia de ejecutor automáticamente y aprovecha de forma flexible las suscripciones disponibles.
En este <!-- @show media/agent-portal/image/process-illustration -->esquema se muestra el ciclo completo: una rama de código aislada, la revisión por otro agente y el <!-- @select article.agent-portal.human-decision text:"Un conflicto devuelve la tarjeta a una decisión humana" -->pase a una persona cuando hay una duda.<!-- /select -->
Y en la <!-- @do media/agent-portal/ims/gallery click final:3 hold:1000 frames:1,2,3 mode:short-muted-montage safe:agent-portal-three-frame-gallery-sequence -->galería de la interfaz se ven pantallas reales del portal: la configuración de recursos, las columnas y el movimiento de las tarjetas.
De a poco, el portal está pasando al formato de configuración de Symbiote Workspace.
