const input = document.querySelector('#filter');
const items = Array.from(document.querySelectorAll('tbody tr'), row => ({
  row, text: Array.from(row.cells, cell => cell.textContent).join(' ').toLowerCase()
}));
input.parentElement.hidden = false;
input.addEventListener('input', () => {
  const words = input.value.trim().toLowerCase().split(/\s+/);
  let count = 0;
  for (const {row, text} of items) {
    row.hidden = !words.every(word => text.includes(word));
    if (!row.hidden) count++;
  }
  document.querySelector('#row-count').textContent = count + ' of ' + items.length + ' rows';
});
