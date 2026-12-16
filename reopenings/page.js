const chooser = document.getElementById('chooser');
const controls = Array.from(chooser.querySelectorAll('button'));
controls.forEach(button => button.addEventListener('click', () => {
  for (const control of controls) {
    const selected = control === button;
    control.setAttribute('aria-pressed', String(selected));
    document.getElementById(control.getAttribute('aria-controls')).hidden = !selected;
  }
}));
chooser.hidden = false;
