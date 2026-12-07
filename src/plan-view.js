import {localZone, shareText} from './appointments.js?v=release3';
import {escape, longDate} from './view.js?v=release3';

export function appointmentPanel(slot, options, locked) {
  const {source, date, meeting} = slot;
  const {edit, share} = options;
  return `<div class="appointment-panel">
    ${meeting ? `<p class="muted">${longDate(date)} · ${escape(meeting.time)} <span class="time-zone">(${escape(meeting.zone)})</span>${meeting.place ? ' · ' + escape(meeting.place) : ''}</p>` : ''}
    ${source !== date ? `<p class="muted">Перенос с ${longDate(source)}</p>` : ''}
    <div class="entry-actions">
      ${!locked ? `<button class="soft-button" type="button" data-action="edit-appointment" data-value="${source}">${meeting ? 'Изменить дату и время' : 'Назначить дату и время'}</button>` : ''}
      ${meeting ? `<button class="soft-button" type="button" data-action="share-plan" data-value="${source}">Поделиться планом</button>` : ''}
    </div>
    ${edit === source && !locked ? `<form class="diary-form" data-form="appointment" data-value="${source}">
      <div class="entry-fields">
        <label>Дата занятия<input type="date" name="date" required value="${date}"></label>
        <label>Время занятия<input type="time" name="time" required value="${meeting?.time ?? ''}"></label>
      </div>
      <p class="muted">Часовой пояс · ${escape(meeting?.zone ?? localZone())}</p>
      <label>Напоминание в календаре<select name="reminder">
        <option value="0">Без напоминания</option>
        ${[5, 15, 30, 60].map((minutes) => `<option value="${minutes}" ${meeting?.reminder === minutes ? 'selected' : ''}>За ${minutes} мин</option>`).join('')}
      </select></label>
      <label>Место, необязательно<input name="place" maxlength="160" value="${escape(meeting?.place)}"></label>
      <div class="entry-actions"><button type="submit" class="soft-button diary-submit">Сохранить занятие</button>
        <button type="button" class="soft-button" data-action="close-appointment">Отмена</button>
        ${meeting ? `<button type="button" class="soft-button" data-action="reset-appointment" data-value="${source}">Вернуть в цикл</button>` : ''}
      </div>
    </form>` : ''}
    ${share === source && meeting ? `<section class="plan-preview" aria-label="Карточка для отправки">
      <h3>Карточка для отправки</h3>
      <textarea data-share-text aria-label="Текст плана" rows="${meeting.place ? 3 : 2}" readonly>${escape(shareText(slot))}</textarea>
      <div class="entry-actions"><button type="button" class="soft-button diary-submit" data-action="copy-plan" data-value="${source}">Скопировать текст</button>
        <button type="button" class="soft-button" data-action="download-plan" data-value="${source}">Скачать .ics</button>
        <button type="button" class="soft-button" data-action="close-appointment">Закрыть</button></div>
    </section>` : ''}
  </div>`;
}
