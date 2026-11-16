function setBackground(element, color) {
  if (!color) return;
  const channels = color.slice(1).match(/../g).map(byte => parseInt(byte, 16) / 255)
    .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  const luminance = .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
  element.style.setProperty('--custom-background', color);
  element.style.setProperty('--custom-text', luminance > .179 ? '#000' : '#fff');
  element.style.setProperty('--custom-status',
    luminance > .179 ? 'color-mix(in srgb, ' + color + ' 42%, #000)'
      : 'color-mix(in srgb, ' + color + ' 20%, #fff)');
}

function backgroundHex(element) {
  const channels = getComputedStyle(element).backgroundColor.match(/\d+/g).slice(0, 3);
  return '#' + channels.map(channel => Number(channel).toString(16).padStart(2, '0')).join('');
}

function enableDialogMove(dialog, grip) {
  let x = 0, y = 0, drag;
  function move(dx, dy) {
    const rect = dialog.getBoundingClientRect();
    x += Math.min(innerWidth - rect.right - 4, Math.max(4 - rect.left, dx));
    y += Math.min(innerHeight - rect.bottom - 4, Math.max(4 - rect.top, dy));
    dialog.style.translate = `${x}px ${y}px`;
  }
  function reset() {
    x = y = 0;
    dialog.style.translate = '';
  }
  grip.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drag) return;
    drag = { x: event.clientX, y: event.clientY };
    grip.setPointerCapture(event.pointerId);
  });
  grip.addEventListener('pointermove', event => {
    if (!drag || !grip.hasPointerCapture(event.pointerId)) return;
    move(event.clientX - drag.x, event.clientY - drag.y);
    drag = { x: event.clientX, y: event.clientY };
  });
  grip.addEventListener('lostpointercapture', () => { drag = null; });
  grip.addEventListener('keydown', event => {
    const step = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[event.key];
    if (!step) return;
    event.preventDefault();
    move(...step);
  });
  dialog.addEventListener('close', reset);
  window.addEventListener('resize', () => { if (!drag) reset(); });
}

function addColorButton(parent, id, name, open) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'choose-color';
  button.textContent = '◩';
  button.setAttribute('aria-label', name);
  button.title = name;
  button.onclick = () => open(id, parent, name);
  parent.append(button);
}
