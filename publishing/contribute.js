(() => {
  const el = id => document.getElementById(id);
  const form = el('pitch');
  if (!form) return;
  const subject = el('topic');
  const prompts = {};
  document.querySelectorAll('[data-topic]').forEach(link => {
    const key = link.dataset.topic;
    prompts[key] = link.parentNode.querySelector('p').textContent;
    link.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      subject.value = key;
      update();
      document.getElementById('contribute').scrollIntoView();
      subject.focus({preventScroll:true});
    });
  });
  const experiment = () => form.elements.kind.value === 'experiment';
  const value = id => el(id).value.trim();
  function update() {
    const done = experiment();
    el('question-label').textContent = done ? 'What question did you test?' : 'What are you curious about?';
    el('test-label').textContent = done ? 'What did you do?' : 'How could we test it? (optional)';
    el('test').required = done;
    el('test').placeholder = done ? 'Describe the comparison and what you measured.' : 'What could we compare or measure?';
    el('outcome').hidden = !done;
    el('result').disabled = !done;
    el('prompt').hidden = !prompts[subject.value];
    el('prompt').textContent = prompts[subject.value] ? 'One open question — ' + prompts[subject.value] : '';
    el('review').hidden = true;
    el('draft').value = '';
    el('feedback').textContent = '';
    el('compose').href = 'mailto:harshilshah@vogro.org';
    for (const id of ['question','test']) {
      el(id).setCustomValidity(el(id).required && el(id).value && !value(id) ? 'Please add a short description.' : '');
    }
  }
  form.addEventListener('input', update);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const done = experiment();
    const topic = subject.selectedOptions[0].textContent;
    const title = 'VoGro Labs · '+(done ? 'Experiment' : 'Idea')+' · '+topic;
    const message = ['Hello VoGro Labs,', topic, value('question')];
    if (value('test')) message.push((done?'What I did':'How I would test it')+'\n'+value('test'));
    if (done && value('result')) message.push('What I found\n'+value('result'));
    if (value('link')) message.push(value('link'));
    const body = message.join('\n\n');
    el('draft').value = body;
    const href = 'mailto:harshilshah@vogro.org?subject='+encodeURIComponent(title)+'&body='+encodeURIComponent(body);
    el('compose').href = href.length <= 1900 ? href : href.split('&body=')[0];
    el('review').hidden = false;
    el('feedback').textContent = href.length <= 1900 ? 'Nothing has been sent. Review and send from your email app.' : 'This draft is long. Copy it first, then paste it into your email app.';
    el('draft').focus();
  });
  el('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(el('draft').value);
      el('feedback').textContent = 'Message copied. Paste it into an email to harshilshah@vogro.org.';
    } catch {
      el('draft').focus();
      el('draft').select();
      el('feedback').textContent = 'The message is selected. Use Copy, then paste it into your email app.';
    }
  };
  const requested = new URLSearchParams(location.search).get('topic');
  if (requested && Array.from(subject.options).some(option => option.value === requested)) subject.value = requested;
  if (new URLSearchParams(location.search).get('kind') === 'experiment') form.elements.kind.value = 'experiment';
  form.hidden = false;
  update();
})();
