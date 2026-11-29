---
id: mobile-smm-details
lang: ru-RU
showmd: v1
chat: Подробная ветка: Мобильная SMM-платформа.
---

## [mobile-smm-details | mode=read] mobile-smm-details
@audio ../../../copy-cv-show-audio/barzana-2/28e4b6f981c84e043c5bcdac434df78016e91cd38305cf80961a1e6eb8ad5bcd/clips/26-detail-mobile-smm-details-ce4311f6dafe.opus
@align ../../../copy-cv-show-audio/barzana-2/28e4b6f981c84e043c5bcdac434df78016e91cd38305cf80961a1e6eb8ad5bcd/aligned/26-detail-mobile-smm-details.json

<!-- @show article.mobile-smm-platform.media-gallery until:turn-end -->В центре системы находится модель профилей, аккаунтов, медиаматериалов и публикаций.
<!-- @show article.mobile-smm-platform.schedule -->Сервер управляет расписанием, очередью и подключёнными Андроид устройствами.
Для стабильных участков процесса используется заранее <!-- @show article.mobile-smm-platform.queue -->подготовленный сценарий в формате джейсон.
Он выполняет известный путь и записывает результат в журнал.
Это дешевле и надёжнее, чем просить модель заново рассуждать на каждом обычном шаге.
Но мобильный интерфейс может измениться.
Если <!-- @do article.mobile-smm-platform.ui-change-demo click safe:stop-analyze-propose-for-review -->структура экрана больше не соответствует ожидаемому сценарию, исполнитель не должен продолжать нажимать вслепую.
Он останавливается в безопасной точке.
После этого агент анализирует новое состояние интерфейса и готовит обновлённый вариант сценария.
<!-- @do article.mobile-smm-platform.local-demo click safe:draft-test-target-approval-dry-run -->Этот вариант сначала передаётся на проверку.
Исходящие действия проходят через <!-- @show article.mobile-smm-platform.approval-log -->лимиты, устойчивую дедупликацию и подтверждение.
Поэтому повторный запуск процесса не должен случайно дублировать уже выполненное действие.
Здесь я соединяю детерминированную автоматизацию там, где она работает хорошо, и агентную адаптацию там, где действительно появляется неопределённость.
