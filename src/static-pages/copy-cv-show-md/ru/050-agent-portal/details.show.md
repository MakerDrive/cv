---
id: agent-portal-details
lang: ru-RU
showmd: v1
chat: Подробная ветка: Agent Portal.
---

## [agent-portal-details | mode=read] agent-portal-details
@audio ../../../copy-cv-show-audio/barzana-2/28e4b6f981c84e043c5bcdac434df78016e91cd38305cf80961a1e6eb8ad5bcd/clips/20-detail-agent-portal-details-878d2cb23365.opus
@align ../../../copy-cv-show-audio/barzana-2/28e4b6f981c84e043c5bcdac434df78016e91cd38305cf80961a1e6eb8ad5bcd/aligned/20-detail-agent-portal-details.json

<!-- @do article.agent-portal.workspace-gallery click safe:open-readonly-kanban-gallery -->В центре Agent Portal находится исполняемая канбан доска.
<!-- @show article.agent-portal.kanban-board -->Карточка здесь не просто запись о задаче.
Она является частью реального процесса.
<!-- @do article.agent-portal.column-settings click safe:open-readonly-settings policy:optional -->Каждая колонка может запускать свой этап.
Для неё можно задать действия, роли и пул специализированных агентов.
Поэтому доска фактически становится визуальным описанием процесса исполнения.
<!-- @show article.agent-portal.process-diagram -->Для задач с кодом система может создать отдельную рабочую копию и отдельную ветку.
Один агент выполняет задачу.
После этого другой агент независимо проверяет результат.
Если аудит проходит успешно, задача может двигаться дальше к публикации.
Если агенты не согласны или появляется конфликт, карточка переводится к решению человека.
Ещё одна часть архитектуры это управление ресурсами.
<!-- @show article.agent-portal.resource-groups -->Модели, аккаунты и подписки можно объединять в группы.
Тогда конкретный этап получает исполнителя, у которого есть нужные возможности и доступный лимит.
Это позволяет отделить логику процесса от конкретного провайдера или конкретной модели.
Для меня Agent Portal стал практической лабораторией управляемой агентной разработки.
