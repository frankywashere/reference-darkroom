// Panel preferences belong to the workspace, independent of the photo or catalog.
(() => {
  const main = $('main');
  const gutter = 6;
  const minimumPreview = 340;
  function makePanel(name, min, initial) {
    const key = 'darkroom' + name;
    const id = name.toLowerCase();
    const saved = Number(localStorage.getItem(key + 'Width'));
    const divider = $('#' + id + 'Divider');
    divider.title = 'Drag to resize · Double-click to reset · Enter to collapse';
    divider.setAttribute('aria-valuemin', min);
    return {
      id, name, key, min, initial, divider, button: $('#toggle' + name),
      width: Math.min(440, Math.max(min, saved || initial)),
      collapsed: localStorage.getItem(key + 'Collapsed') === 'true'
    };
  }
  const library = makePanel('Library', 190, 254);
  const inspector = makePanel('Inspector', 286, 324);
  const panels = [library, inspector];
  let preferred = localStorage.getItem('darkroomPreferredPanel') === 'library' ? library : inspector;
  let drag = null;

  function layout() {
    const available = main.clientWidth - minimumPreview;
    // In narrow windows use a single panel, then an overlay for very small windows.
    const single = available < library.min + inspector.min + gutter * 2;
    const overlay = available < inspector.min + gutter;
    main.classList.toggle('overlayPanels', overlay);
    const other = preferred === library ? inspector : library;
    const visible = [preferred, other].filter(p => !p.collapsed);
    if (single) visible.splice(1);
    let remaining = available - visible.length * gutter;
    for (const p of visible) {
      const reserved = p === preferred && visible.length === 2 ? other.min : 0;
      p.actual = overlay ? Math.min(main.clientWidth, p.width) : Math.min(p.width, remaining - reserved);
      remaining -= p.actual;
    }
    for (const p of panels) {
      const open = visible.includes(p);
      document.body.classList.toggle(p.id + '-collapsed', !open);
      p.button.setAttribute('aria-expanded', String(open));
      const action = (open ? 'Hide ' : 'Show ') + p.name;
      p.button.setAttribute('aria-label', action);
      p.button.title = action;
      if (!open) continue;
      const sibling = p === library ? inspector : library;
      p.max = Math.min(440, available - visible.length * gutter - (visible.includes(sibling) ? sibling.min : 0));
      main.style.setProperty('--' + p.id + '-width', p.actual + 'px');
      p.divider.setAttribute('aria-valuenow', p.actual);
      p.divider.setAttribute('aria-valuemax', Math.max(p.actual, p.max));
    }
  }
  function show(p, open) {
    p.collapsed = !open;
    if (open) {
      preferred = p;
      localStorage.setItem('darkroomPreferredPanel', p.id);
    }
    localStorage.setItem(p.key + 'Collapsed', String(p.collapsed));
    layout();
    if (open && p === library) $('.thumb.selected')?.scrollIntoView({block:'nearest'});
  }
  function resize(p, width) {
    preferred = p;
    p.width = Math.max(p.min, Math.min(p.max, Math.round(width)));
    layout();
  }
  function saveWidth(p) {
    localStorage.setItem(p.key + 'Width', p.width);
    localStorage.setItem('darkroomPreferredPanel', preferred.id);
  }
  function finish() {
    if (!drag) return;
    saveWidth(drag.panel);
    drag = null;
    main.classList.remove('resizing');
  }
  for (const p of panels) {
    const {divider, button} = p;
    const direction = p === library ? 1 : -1;
    button.onclick = () => show(p, button.getAttribute('aria-expanded') === 'false');
    divider.onpointerdown = event => {
      if (event.button !== 0 || drag) return;
      event.preventDefault();
      divider.setPointerCapture(event.pointerId);
      drag = {panel:p, pointer:event.pointerId, x:event.clientX, width:p.actual};
      main.classList.add('resizing');
    };
    divider.onpointermove = event => {
      if (drag?.pointer !== event.pointerId || drag.panel !== p) return;
      if (!(event.buttons & 1)) return finish();
      resize(p, drag.width + direction * (event.clientX - drag.x));
    };
    divider.onpointerup = divider.onpointercancel = divider.onlostpointercapture = finish;
    divider.ondblclick = () => {
      preferred = p;
      p.width = p.initial;
      layout();
      saveWidth(p);
    };
    divider.onkeydown = event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        show(p, false);
        button.focus();
      } else if (['ArrowLeft','ArrowRight'].includes(event.key)) {
        event.preventDefault();
        resize(p, p.actual + direction * (event.key === 'ArrowRight' ? 10 : -10));
        saveWidth(p);
      }
    };
  }
  window.addEventListener('blur', finish);
  new ResizeObserver(layout).observe(main);
  layout();

  for (const button of $$('[data-tool]')) {
    button.onclick = () => {
      const tool = button.dataset.tool;
      if (state.tool === tool && inspector.button.getAttribute('aria-expanded') === 'true') {
        setTool('edit');
        return;
      }
      show(inspector, true);
      setTool(tool);
      if (tool === 'crop') {
        const section = $('#cropSection');
        section.open = true;
        section.scrollIntoView({block:'start'});
      }
    };
  }
})();
