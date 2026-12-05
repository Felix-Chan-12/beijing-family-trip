function enableBoardZoom() {
  const viewport = document.querySelector('.schedule-scroll');
  const stage = document.querySelector('.schedule-stage');
  const table = document.querySelector('.schedule-table');
  const controls = document.getElementById('board-zoom');
  const output = document.getElementById('zoom-value');
  const smaller = document.getElementById('zoom-out');
  const larger = document.getElementById('zoom-in');
  const mobile = matchMedia('(max-width: 1024px)');
  const tableWidth = 860;
  const maxScale = 1.5;
  let scale = 1;
  let fit = true;
  let frame;
  let gesture;
  let ignoreClick = false;

  const fitScale = () => Math.min(1, viewport.clientWidth / tableWidth);

  function update() {
    controls.hidden = !mobile.matches;
    if (!mobile.matches) {
      stage.removeAttribute('style');
      return;
    }
    const minimum = fitScale();
    scale = fit ? minimum : Math.max(minimum, Math.min(maxScale, scale));
    stage.style.setProperty('--board-scale', scale);
    stage.style.width = Math.floor(tableWidth * scale) + 'px';
    stage.style.height = Math.ceil(table.offsetHeight * scale) + 'px';
    output.value = Math.round(scale * 100) + '%';
    smaller.disabled = scale <= minimum + .001;
    larger.disabled = scale >= maxScale - .001;
    if (fit) viewport.scrollLeft = 0;
  }

  function schedule() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(update);
  }

  function zoom(next, point) {
    const previous = scale;
    const rect = viewport.getBoundingClientRect();
    const x = point ? point.x - rect.left : viewport.clientWidth / 2;
    const y = point ? point.y - rect.top : null;
    const contentX = viewport.scrollLeft + x;
    fit = next <= fitScale() + .001;
    scale = next;
    update();
    viewport.scrollLeft = contentX * scale / previous - x;
    if (y !== null) window.scrollBy(0, y * (scale / previous - 1));
  }

  smaller.onclick = () => zoom(scale / 1.2);
  larger.onclick = () => zoom(scale * 1.2);
  document.getElementById('zoom-fit').onclick = () => {
    fit = true;
    update();
  };

  function touchPair(event) {
    const [first, second] = event.touches;
    return {
      distance: Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY),
      x: (first.clientX + second.clientX) / 2,
      y: (first.clientY + second.clientY) / 2,
    };
  }

  viewport.addEventListener('touchstart', event => {
    if (!mobile.matches || event.touches.length !== 2) return;
    event.preventDefault();
    gesture = { ...touchPair(event), scale };
    ignoreClick = true;
  }, { passive: false });
  viewport.addEventListener('touchmove', event => {
    if (!gesture || event.touches.length !== 2) return;
    event.preventDefault();
    const point = touchPair(event);
    zoom(gesture.scale * point.distance / Math.max(1, gesture.distance), point);
  }, { passive: false });
  viewport.addEventListener('touchend', event => {
    if (event.touches.length < 2) gesture = null;
  });
  viewport.addEventListener('touchcancel', () => { gesture = null; });
  viewport.addEventListener('click', event => {
    if (!ignoreClick) return;
    ignoreClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  viewport.addEventListener('touchstart', event => {
    if (event.touches.length === 1 && !gesture) ignoreClick = false;
  });

  const observer = new ResizeObserver(schedule);
  observer.observe(viewport);
  observer.observe(table);
  mobile.addEventListener('change', () => {
    fit = true;
    schedule();
  });
  window.addEventListener('resize', schedule);
  update();
}
