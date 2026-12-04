---
id: lifecycle-messaging-platform
lang: es-AR
showmd: v1
speechWait: explicit
title: Lifecycle Messaging Platform
period: 2020–2026
projectId: projects/lifecycle-messaging-platform
chat: Muestro Lifecycle Messaging Platform: ingeniería de sistemas, desde paneles web hasta pools de módems GSM y un Digital Twin.
---

## [lifecycle-messaging-platform | mode=read] Lifecycle Messaging Platform
@audio ../../../copy-cv-show-audio/barzana-2/275507133dc09253cfdf39540e438dc65ac4fead92fb12eacd031f9ebd0dfa8d/clips/16-short-lifecycle-messaging-platform-e9317c4358de.opus
@align ../../../copy-cv-show-audio/barzana-2/275507133dc09253cfdf39540e438dc65ac4fead92fb12eacd031f9ebd0dfa8d/aligned/16-short-lifecycle-messaging-platform.json

<!-- @go projects/lifecycle-messaging-platform -->Más allá de las herramientas para agentes, una gran parte de mi trabajo es ingeniería de sistemas, donde la interfaz web, el backend, las colas y el hardware funcionan como un solo sistema.
Un <!-- @show article.lifecycle-messaging-platform.product-scope -->buen ejemplo es Lifecycle Messaging Platform, una plataforma comercial para comunicaciones con clientes que dieron su consentimiento, campañas y envío de SMS mediante pools de módems GSM.
Acá en la <!-- @show media/lifecycle-messaging-platform/image/process-illustration -->ilustración se ve todo el recorrido: desde los paneles web, la API, PostgreSQL y la sincronización por WebSocket hasta los nodos remotos que <!-- @show article.lifecycle-messaging-platform.delivery-ops -->manejan los módems con comandos AT.
Y para probar la lógica de entrega sin depender todo el tiempo de los dispositivos físicos, hice un <!-- @select article.lifecycle-messaging-platform.digital-twin text:"Digital Twin local" -->Digital Twin local con módems virtuales<!-- /select --> y escenarios de tráfico repetibles.
