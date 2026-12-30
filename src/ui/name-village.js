import { DEFAULT_VILLAGE, VILLAGE_LIMIT, villageDraft } from '../core/village-name.js';

// Keep the terrarium in view while writing its label. Nothing persists until
// the player confirms the next screen, including when returning via Back.
export function nameVillage(ui, title, initial = '') {
  return new Promise(resolve => {
    const form = document.createElement('form');
    form.className = 'village-name';
    form.innerHTML = `
      <div class="vn-kicker">A village under glass</div>
      <h1><label for="vn-input">Name your village</label></h1>
      <p>What shall we engrave on the brass plate?</p>
      <div class="vn-sign"><input id="vn-input" placeholder="${DEFAULT_VILLAGE}" dir="auto"
        autocomplete="off" spellcheck="false" enterkeyhint="next" aria-describedby="vn-note"></div>
      <div id="vn-note" aria-live="polite"></div>
      <div class="vn-actions"><button type="button">Back</button><button type="submit">Next <span aria-hidden="true">→</span></button></div>`;
    const field = form.querySelector('input'), note = form.querySelector('#vn-note');
    const update = () => {
      const { name, count, trimmed } = villageDraft(field.value);
      ui.previewVillageName = name;
      note.textContent = trimmed ? 'The sign fits up to ' + VILLAGE_LIMIT + ' characters. Please shorten the name.'
        : count ? count + ' / ' + VILLAGE_LIMIT : 'Leave blank to keep ' + DEFAULT_VILLAGE + '.';
      field.setAttribute('aria-invalid', String(trimmed));
      return !trimmed;
    };
    function finish(value) {
      window.removeEventListener('keydown', key, true);
      title.classList.remove('naming');
      form.remove();
      ui.previewVillageName = null;
      resolve(value);
    }
    function key(e) {
      if (e.isComposing) return;
      if (e.key === 'Escape') { e.preventDefault(); finish(null); }
      e.stopImmediatePropagation();
    }
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (update()) finish(ui.previewVillageName);
      else field.focus();
    });
    form.querySelector('button').onclick = () => finish(null);
    field.oninput = update;
    field.value = initial;
    title.classList.add('naming');
    title.append(form);
    window.addEventListener('keydown', key, true);
    update();
    field.focus({preventScroll:true});
    field.select();
  });
}
