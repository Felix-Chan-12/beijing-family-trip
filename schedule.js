function createSchedule(days, entry, afterRender, text, openColor) {
  const labels = ['上午', '午饭', '下午', '晚饭', '晚上'];
  const key = 'bj-family-2027-cards-v1';
  const legacyKey = 'bj-family-2027-schedule-v1';
  const calendar = document.getElementById('calendar');
  const reserve = document.getElementById('reserve-cards');
  const scroller = calendar.parentElement;
  const undo = document.getElementById('undo-schedule');
  const status = document.getElementById('schedule-status');
  const dialog = document.getElementById('schedule-dialog');
  const target = document.getElementById('schedule-target');
  const cards = new Map();
  const swapDialog = document.getElementById('swap-days-dialog');
  const swapTarget = document.getElementById('swap-days-target');
  let swapSource = null;
  const rows = days.map((day, row) => ({
    day,
    id: row < 7 ? String(day.day) : 'return-' + (row - 7),
    variant: ['', '', '', '', '', '', '', '直接返程', '加游十三陵', '加游后返程'][row],
  }));
  const slots = new Set();
  const defaults = {};
  const extraTitles = {
    '17-4': ['取行李、入住亚朵'],
    '18-2': ['打车去亚运村'],
    '19-0': ['回亚朵吃早餐、补觉'],
    '19-2': ['海马体全家福'],
    '20-2': ['神武门出、游景山'],
    '21-0': ['登城合影'],
    '22-2': ['前往海淀四季青'],
    '23-2': ['什刹海散步', '回酒店休息、换衣'],
    'return-1-0': ['选一座陵游览'],
  };
  const splitTitles = {
    '17-4': ['北林校园散步', ''],
    '19-0': ['天安门升旗', '按预约入口入场'],
    '19-2': ['午休', '下午放空'],
    '20-2': ['午后继续游故宫', '御花园、神武门方向'],
    '21-0': ['八达岭长城', '早餐后包车出发'],
    '23-2': ['恭王府', '府邸和园子'],
    'return-1-0': ['十三陵 · 神道', '包车赴昌平'],
  };
  for (const { day, id } of rows) {
    labels.forEach((_, index) => {
      const slot = id + '-' + index;
      slots.add(slot);
      const item = day.items[index];
      defaults[slot] = item ? [slot] : [];
      if (!item) return;
      const extra = extraTitles[slot] ?? [];
      const [first, ...details] = extra.length ? item.detail.split('\n') : [item.detail];
      const [title, sub] = splitTitles[slot] ?? [item.title, item.sub];
      cards.set(slot, { item: { title, sub, detail: first }, day: day.day, index });
      extra.forEach((title, n) => {
        const id = slot + '-extra-' + n;
        cards.set(id, { item: { title, sub: '', detail: details[n] }, day: day.day, index });
        defaults[slot].push(id);
      });
    });
  }
  slots.add('reserve');
  defaults.reserve = [];
  for (const [id, value] of Object.entries({
    'reserve-empty': '把暂时不用的卡片拖到这里。',
    'move-saved': '已保存。',
    'move-unsaved': '浏览器未能保存，请导出攻略。',
    'moved': '已移动',
    'undone': '已撤销',
    'move-prefix': '移动',
    'order-imported': '已导入行程顺序',
    'order-unreadable': '无法读取已保存的顺序。',
  })) text(id, value);
  const caption = ({ day, id }) => text('date-' + id, day.day + ' 日');
  const weekday = ({ day, id }) => text('week-' + id, '周' + day.week);
  const rowVariant = ({ id, variant }) => text('variant-' + id, variant);
  function slotName(slot) {
    if (slot === 'reserve') return text('reserve-title', '暂存区');
    const row = rows.find(row => row.id === slot.slice(0, -2));
    const variant = rowVariant(row);
    const index = Number(slot.at(-1));
    return [caption(row), variant, text('column-' + index, labels[index])].filter(Boolean).join(' · ');
  }
  const copy = data => Object.fromEntries([...slots].map(slot => [slot, [...data[slot]]]));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  let layout = defaults;
  let history = [];
  let selected = null;
  let drag = null;
  let unsaved = false;

  function validate(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error();
    if (!Object.values(data).some(Array.isArray)) return migrate(data);
    const seen = new Set();
    if (!Object.hasOwn(data, 'reserve')) data = { ...data, reserve: [] };
    if (Object.keys(data).length !== slots.size) throw Error();
    for (const slot of slots) {
      if (!Array.isArray(data[slot])) throw Error();
      for (const id of data[slot]) {
        if (!cards.has(id) || seen.has(id)) throw Error();
        seen.add(id);
      }
    }
    if (seen.size !== cards.size) throw Error();
    return copy(data);
  }

  function migrate(data) {
    const next = copy(defaults);
    const periods = new Set(['am', 'pm', 'full']);
    const packages = { '18-am': [0, 1], '18-pm': [2], '19-am': [0, 1], '19-pm': [2],
      '20-full': [0, 1, 2], '21-full': [0, 1, 2], '22-am': [0, 1], '22-pm': [2],
      '23-am': [0, 1], '23-pm': [2] };
    if (Object.keys(data).length !== Object.keys(packages).length) throw Error();
    for (const [id, indexes] of Object.entries(packages)) {
      const date = id.split('-')[0];
      for (const index of indexes) next[date + '-' + index] = [];
    }
    for (const [id, indexes] of Object.entries(packages)) {
      const place = data[id];
      if (place !== null && (typeof place !== 'string' || !/^(18|19|20|21|22|23)-(am|pm|full)$/.test(place))) throw Error();
      const [date, period] = (place ?? id).split('-');
      if (!periods.has(period)) throw Error();
      for (const index of indexes) {
        const destination = index === 1 || period === 'full' ? index : period === 'am' ? 0 : 2;
        next[place === null ? 'reserve' : date + '-' + destination].push(...defaults[id.split('-')[0] + '-' + index]);
      }
    }
    return next;
  }

  try {
    const stored = localStorage.getItem(key) ?? localStorage.getItem(legacyKey);
    if (stored) layout = validate(JSON.parse(stored));
  } catch {
    status.textContent = text('order-unreadable', '无法读取已保存的顺序。');
  }

  function render() {
    calendar.replaceChildren();
    for (const [index, heading] of [...calendar.parentElement.tHead.rows[0].cells].entries()) {
      decorate(heading, 'heading-' + index, heading.querySelector('span').textContent);
    }
    for (const info of rows) {
      const { id, variant } = info;
      const row = calendar.insertRow();
      row.dataset.day = id;
      const date = document.createElement('th');
      date.scope = 'row';
      date.textContent = caption(info);
      const week = document.createElement('small');
      week.textContent = weekday(info);
      date.append(week);
      if (variant) {
        const route = document.createElement('small');
        route.textContent = rowVariant(info);
        date.append(route);
      }
      decorate(date, 'date-' + id, slotName(id + '-0').split(' · ')[0]);
      const swapButton = document.createElement('button');
      swapButton.type = 'button';
      swapButton.className = 'swap-day-button';
      swapButton.textContent = '整天互换';
      swapButton.setAttribute('aria-label', rowName(info) + '，整天互换');
      swapButton.setAttribute('aria-haspopup', 'dialog');
      swapButton.onclick = () => openDaySwap(id);
      date.append(swapButton);
      row.append(date);
      labels.forEach((_, index) => {
        const cell = row.insertCell();
        const slot = id + '-' + index;
        renderCards(cell, slot);
        decorate(cell, 'slot-' + slot, slotName(slot));
      });
    }
    reserve.replaceChildren();
    renderCards(reserve, 'reserve');
    if (!layout.reserve.length) {
      const hint = document.createElement('p');
      hint.className = 'reserve-empty';
      hint.textContent = text('reserve-empty', '把暂时不用的卡片拖到这里。');
      reserve.append(hint);
    }
    decorate(reserve, 'reserve', slotName('reserve'));
  }

  function decorate(element, key, label) {
    element.querySelector(':scope > .choose-color')?.remove();
    element.style.removeProperty('--custom-background');
    element.style.removeProperty('--custom-text');
    const id = 'color-' + key;
    setBackground(element, text(id, ''));
    addColorButton(element, id, text('choose-color-label', '设置底色') + ' · ' + label, openColor);
  }

  function renderCards(cell, slot) {
    cell.dataset.slot = slot;
    for (const card of layout[slot]) {
      const { item, day, index: originalIndex } = cards.get(card);
      const block = document.createElement('div');
      block.className = 'schedule-card';
      block.dataset.card = card;
      const important = originalIndex === 1 && day === 18 ||
        originalIndex === 3 && [17, 21, 22, 23].includes(day);
      const style = important ? 'important' : [1, 3].includes(originalIndex) ? 'ordinary'
        : originalIndex === 2 && [19, 21].includes(day) ? 'rest' : '';
      const title = text('card-' + card + '-title', item.title);
      entry(block, card, slotName(slot), item.title, item.sub, item.detail, style);
      const handle = document.createElement('button');
      handle.className = 'card-handle';
      handle.type = 'button';
      handle.textContent = '⠿';
      handle.setAttribute('aria-label', text('move-prefix', '移动') + ' ' + title);
      handle.setAttribute('aria-haspopup', 'dialog');
      handle.onclick = () => openMove(card, slot);
      handle.onpointerdown = event => startDrag(event, card, slot, block);
      block.append(handle);
      cell.append(block);
    }
  }

  function save(message) {
    render();
    afterRender();
    undo.disabled = history.length === 0;
    try {
      localStorage.setItem(key, JSON.stringify(layout));
      window.dispatchEvent(new Event('guidechange'));
      unsaved = false;
      status.textContent = message + '，' + text('move-saved', '已保存。');
      return true;
    } catch {
      unsaved = true;
      status.textContent = message + '。' + text('move-unsaved', '浏览器未能保存，请导出攻略。');
      return false;
    }
  }

  function commit(next, message) {
    if (same(layout, next)) return !unsaved || save(message);
    history.push(layout);
    layout = next;
    return save(message);
  }

  function move(card, from, to, before) {
    const next = copy(layout);
    next[from].splice(next[from].indexOf(card), 1);
    const index = before ? next[to].indexOf(before) : next[to].length;
    next[to].splice(index < 0 ? next[to].length : index, 0, card);
    commit(next, text('moved', '已移动'));
  }

  undo.onclick = () => {
    if (!history.length) return;
    layout = history.pop();
    save(text('undone', '已撤销'));
  };

  function rowName(info) {
    return [caption(info), weekday(info), rowVariant(info)].filter(Boolean).join(' · ');
  }

  function openDaySwap(id) {
    swapSource = id;
    const source = rows.find(row => row.id === id);
    document.getElementById('swap-days-title').textContent = rowName(source) + ' · 整天互换';
    swapTarget.replaceChildren(...rows.filter(row => row.id !== id).map(row => new Option(rowName(row), row.id)));
    swapDialog.showModal();
  }

  document.getElementById('swap-days-form').onsubmit = event => {
    event.preventDefault();
    const from = swapSource;
    const to = swapTarget.value;
    if (!rows.some(row => row.id === from) || !rows.some(row => row.id === to) || from === to) return;
    const next = copy(layout);
    labels.forEach((_, index) => {
      const sourceSlot = from + '-' + index;
      const targetSlot = to + '-' + index;
      [next[sourceSlot], next[targetSlot]] = [next[targetSlot], next[sourceSlot]];
    });
    swapDialog.close();
    commit(next, rowName(rows.find(row => row.id === from)) + ' 与 ' + rowName(rows.find(row => row.id === to)) + ' 已整天互换');
    calendar.querySelector('[data-day="' + from + '"] .swap-day-button')?.focus();
  };
  document.getElementById('close-swap-days').onclick = () => swapDialog.close();

  function openMove(card, from) {
    if (dialog.open) return;
    selected = { card, from };
    document.getElementById('schedule-dialog-title').textContent = text('move-prefix', '移动') + '「' + text('card-' + card + '-title', cards.get(card).item.title) + '」';
    target.replaceChildren(...[...slots].map(slot => new Option(slotName(slot), slot)));
    target.value = from;
    dialog.showModal();
  }
  document.getElementById('move-card').onclick = () => {
    dialog.close();
    move(selected.card, selected.from, target.value);
    calendar.querySelector(`[data-card="${selected.card}"] .card-handle`)?.focus();
  };
  document.getElementById('close-schedule').onclick = () => dialog.close();

  function startDrag(event, card, from, block) {
    if (!event.isPrimary || event.button !== 0 || drag) return;
    const handle = event.currentTarget;
    drag = { card, from, block, x: event.clientX, y: event.clientY, active: false };
    handle.setPointerCapture(event.pointerId);
    handle.onpointermove = event => {
      if (!drag.active && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
      if (!drag.active) {
        drag.active = true;
        block.classList.add('card-dragging');
        drag.frame = requestAnimationFrame(trackDrag);
      }
      drag.x = event.clientX;
      drag.y = event.clientY;
      showTarget();
    };
    const end = event => {
      handle.onpointermove = handle.onpointerup = handle.onlostpointercapture = null;
      const completed = drag;
      if (event.type === 'pointerup' && completed.active) {
        completed.x = event.clientX;
        completed.y = event.clientY;
        showTarget();
      }
      clearTarget();
      cancelAnimationFrame(completed.frame);
      block.classList.remove('card-dragging');
      drag = null;
      if (completed.active) {
        block.addEventListener('click', event => {
          event.stopImmediatePropagation();
          event.preventDefault();
        }, { capture: true, once: true, signal: AbortSignal.timeout(350) });
        if (event.type === 'pointerup' && completed.cell) {
          move(card, from, completed.cell.dataset.slot, completed.before?.dataset.card);
        }
      } else if (event.type === 'pointerup' && event.pointerType === 'touch') {
        openMove(card, from);
      }
    };
    handle.onpointerup = handle.onlostpointercapture = end;
  }

  function clearTarget() {
    drag.cell?.classList.remove('card-drop-cell');
    drag.before?.classList.remove('card-drop-before');
  }

  function showTarget() {
    clearTarget();
    drag.cell = document.elementFromPoint(drag.x, drag.y)?.closest('[data-slot]');
    drag.before = null;
    if (!drag.cell) return;
    const reserveTarget = drag.cell === reserve;
    drag.before = [...drag.cell.querySelectorAll('.schedule-card')].find(block => {
      if (block === drag.block) return false;
      const rect = block.getBoundingClientRect();
      return reserveTarget ? drag.x < rect.left + rect.width / 2 : drag.y < rect.top + rect.height / 2;
    });
    drag.cell.classList.add('card-drop-cell');
    drag.before?.classList.add('card-drop-before');
  }

  function trackDrag() {
    const container = drag.cell === reserve ? reserve : scroller;
    const rect = container.getBoundingClientRect();
    if (drag.x < rect.left + 35) container.scrollLeft -= 9;
    else if (drag.x > rect.right - 35) container.scrollLeft += 9;
    if (drag.y < 45) window.scrollBy(0, -10);
    else if (drag.y > innerHeight - 45) window.scrollBy(0, 10);
    showTarget();
    drag.frame = requestAnimationFrame(trackDrag);
  }

  window.addEventListener('storage', event => {
    if (document.body.classList.contains('shared-view')) return;
    if (event.key !== key || drag || unsaved) return;
    try {
      layout = event.newValue ? validate(JSON.parse(event.newValue)) : defaults;
      history = [];
      undo.disabled = true;
      if (dialog.open) dialog.close();
      if (swapDialog.open) swapDialog.close();
      render();
      afterRender();
    } catch {}
  });

  render();
  return {
    get layout() { return layout; }, validate, same, render,
    display(next) { layout = next; render(); afterRender(); },
    import: next => commit(next, text('order-imported', '已导入行程顺序')),
  };
}
