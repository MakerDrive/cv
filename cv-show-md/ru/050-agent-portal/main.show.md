---
id: agent-portal
lang: ru-RU
showmd: v1
title: Agent Portal
period: 2025–2026
projectId: projects/agent-portal
chat: Показываю Agent Portal и его исполняемый процесс.
actionLabel: Подробнее об Agent Portal
---

## [agent-portal | mode=read] Agent Portal
@audio ../../../copy-cv-show-audio/barzana-2/28e4b6f981c84e043c5bcdac434df78016e91cd38305cf80961a1e6eb8ad5bcd/clips/05-short-agent-portal-0359c0efc8bd.opus
@align ../../../copy-cv-show-audio/barzana-2/28e4b6f981c84e043c5bcdac434df78016e91cd38305cf80961a1e6eb8ad5bcd/aligned/05-short-agent-portal.json

<!-- @go projects/agent-portal -->С начала две тысячи двадцать шестого года я развиваю Agent Portal.
Сейчас я постепенно переношу его в Symbiote Workspace как одну из конфигураций.
Проект появился как мой <!-- @mark article.agent-portal.process-path marker:route series:agent-portal-process -->собственный управляющий слой над разными агентными средами.
<!-- @show media/agent-portal/image/process-illustration wait:no -->По сути это единый процесс поверх разных агентов, моделей и способов доступа к ним.
Он позволяет сохранять <!-- @mark article.agent-portal.human-decision marker:oval series:agent-portal-process -->контроль над контекстом, задачами и ресурсами и при этом менять исполнителей под конкретный этап.
Когда я начинал эту линию, я не нашёл готового решения с нужным мне сочетанием возможностей, поэтому стал развивать собственную архитектуру.
<!-- @show article.agent-portal.open-source -->Часть слоя управления мы открыли как опенсорс проект.
<!-- @show project-link.agent-portal.github -->А внутри Agent Portal есть два важных инструмента.
Agent Pool отвечает за исполнение и распределение ресурсов.
<!-- @mark project-link.agent-portal.demo marker:arrow -->Project Graph отвечает за структуру и контекст проекта.
