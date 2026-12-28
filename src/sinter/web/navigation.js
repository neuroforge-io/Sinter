/** One tool catalogue powers navigation, page titles and the keyboard finder. */
import {request} from './api.js';
import {h, button, announce} from './ui.js';

export const tools = [
  {id: 'home', label: 'Overview', group: 'WORKSPACE', icon: '⌂', description: 'Start a task or try a local example', keywords: 'start home example'},
  {id: 'campaigns', label: 'Funding campaigns', group: 'WORKSPACE', icon: '◇', description: 'Keep opportunities, application answers, quotes and next actions together', keywords: 'grant campaign funding budget eligibility application quotes costs'},
  {id: 'casebooks', label: 'Community casebooks', group: 'WORKSPACE', icon: '▤', description: 'Connect notes, policies and questions in a saved project', keywords: 'knowledge project collection documents'},
  {id: 'library', label: 'My workspace', group: 'WORKSPACE', icon: '▱', description: 'Open reports you saved on this computer', keywords: 'saved library documents exports reopen report'},
  {id: 'activity', label: 'Recent activity', group: 'WORKSPACE', icon: '◷', description: 'Recover a result or check a running task', keywords: 'jobs cancel recover progress'},
  ...(globalThis.sinterBrowser ? [{id: 'search', label: 'Search the web', group: 'CREATE', icon: '⌕', description: 'Find public sources and use their snippets in a research brief', keywords: 'web internet search sources'}] : []),
  {id: 'research', label: 'Research a topic', group: 'CREATE', icon: '⌕', description: 'Find source highlights, citations and gaps to investigate', keywords: 'research evidence sources search'},
  {id: 'grants', label: 'Find funding', group: 'CREATE', icon: '◇', description: 'Discover opportunities and check requirements', keywords: 'grants money fund eligibility'},
  {id: 'brief', label: 'Briefs & letters', group: 'CREATE', icon: '↗', description: 'Prepare an enquiry, briefing or agenda item', keywords: 'enquiry email writing draft letter agenda', outputs: ['agenda', 'letter', 'brief']},
  {id: 'meeting', label: 'Meeting minutes', group: 'CREATE', icon: '≋', description: 'Review a transcript and prepare traceable minutes', keywords: 'audio speech recording transcript speakers voice transcription', outputs: ['minutes', 'transcript']},
  {id: 'comprehension', label: 'Comprehension lab', group: 'EXPLORE', icon: '✎', description: 'Teach a lesson, inspect understanding and transfer a capability', keywords: 'education lesson concept comprehension transfer capability situation'},
  {id: 'tools', label: 'Community tools', group: 'EXPLORE', icon: '⊞', description: 'Compare wording or build a plan and calendar', keywords: 'compare versions documents difference diff event volunteer action register calendar'},
  {id: 'watches', label: 'Search watches', group: 'EXPLORE', icon: '◉', description: 'Keep track of changes in repeat searches', keywords: 'monitor schedule alerts funding'},
  {id: 'explore', label: 'Explore AI', group: 'EXPLORE', icon: '✧', description: 'Chat, search or use a guided drafting template', keywords: 'chat ai model templates recipes consultation newsletter enquiry erais'},
  {id: 'atlas', label: 'Knowledge atlases', group: 'EXPLORE', icon: '⋈', description: 'Inspect cited material from an RKC atlas', keywords: 'rkc knowledge compile context'},
  {id: 'settings', label: 'Settings', group: 'PREFERENCES', icon: '⚙', description: 'Appearance, reading comfort and your API connection', keywords: 'theme light dark large text preferences font profile provider'},
  {id: 'help', label: 'Getting started', group: 'PREFERENCES', icon: '?', description: 'A practical guide to your first piece of work', keywords: 'help guide support privacy'},
];

export function buildNavigation(target) {
  let group;
  for (const tool of tools) {
    if (tool.group !== group) target.append(h('span', {class: 'nav-section'}, group = tool.group));
    target.append(h('a', {href: '#' + tool.id, class: 'nav-button'},
      h('span', {class: 'nav-icon', 'aria-hidden': 'true'}, tool.icon), h('span', {}, tool.label)));
  }
}

// Rank locally without recording searches or reading any private workspace text.
const filler = new Set('a an and are can do for from how i in into is me my of on or the to up we what where which with'.split(' '));
export function matchingTools(query) {
  const words = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])]
    .filter(word => !filler.has(word));
  if (!query.trim()) return tools;
  return tools.map(tool => {
    const title = tool.label.toLowerCase();
    const text = (tool.keywords + ' ' + tool.description).toLowerCase();
    let score = 0;
    for (const word of words) {
      if (tool.outputs?.includes(word)) score += 7;
      else if (title.split(/[^a-z]+/).includes(word)) score += 5;
      else if (tool.keywords.split(' ').includes(word)) score += 3;
      else if (title.includes(word)) score += 2;
      else if (text.includes(word)) score += 1;
    }
    return {tool, score};
  }).filter(row => row.score > 0).sort((a, b) => b.score - a.score).map(row => row.tool);
}

/** Native dialog supplies focus containment and Escape recovery without a dependency. */
export function installToolFinder(go, isBusy) {
  const input = h('input', {type: 'search', placeholder: 'Try “minutes”, “compare” or “research”…',
    'aria-label': 'Find a Sinter tool', autocomplete: 'off', maxLength: 320});
  const results = h('div', {class: 'finder-results'});
  const count = h('p', {class: 'fine', role: 'status'});
  const suggestion = h('div', {class: 'guide-answer', role: 'status'});
  let pending;
  function stop() {
    pending?.abort();
    pending = null;
    ask.disabled = !input.value.trim();
    cancel.hidden = true;
    suggestion.replaceChildren();
  }
  const cancel = button('Stop waiting', () => {
    stop();
    suggestion.textContent = 'Stopped waiting. A sent question may still be processed. Nothing was retried.';
    input.focus();
  }, 'quiet');
  const ask = button('Ask ERAIS Free', async () => {
    const question = input.value.trim();
    if (!question || pending || isBusy()) return;
    const controller = new AbortController();
    pending = controller;
    ask.disabled = true;
    cancel.hidden = false;
    suggestion.textContent = 'Checking ERAIS Free… Local tools are still available.';
    try {
      const answer = await request('/api/tool-guide', {data: {question}, signal: controller.signal});
      if (pending !== controller || !dialog.open) return;
      const extracted = Array.isArray(answer?.keywords);
      const match = extracted ? matchingTools(answer.keywords.join(' '))[0]
        : tools.find(tool => tool.id === answer?.tool);
      if (!match || answer.model !== 'neuroforge/erais:free') {
        suggestion.textContent = 'ERAIS did not identify a tool. Choose a local result or try a keyword.';
        return;
      }
      suggestion.replaceChildren(h('strong', {}, extracted
        ? 'Local match using ERAIS keywords · check before use' : 'ERAIS Free · unverified suggestion'),
        button(match.label, () => { dialog.close(); go(match.id); }, 'quiet'),
        h('small', {}, match.description));
    } catch {
      if (pending === controller) suggestion.textContent = 'No suggestion received. Nothing was retried. Local results are available below.';
    } finally {
      if (pending === controller) {
        pending = null;
        ask.disabled = false;
        cancel.hidden = true;
      }
    }
  }, 'quiet');
  const dialog = h('dialog', {class: 'tool-finder', 'aria-labelledby': 'finder-title'},
    h('div', {class: 'finder-heading'}, h('h2', {id: 'finder-title'}, 'What would you like to do?'),
      button('Close', () => dialog.close(), 'quiet')), input,
    h('div', {class: 'finder-assist'}, h('small', {}, 'Typing stays local. Ask sends this question and the tool list to NeuroForge. Leave out private details.'), ask, cancel),
    suggestion, count, results,
    h('p', {class: 'finder-hint fine'}, '↑ ↓ to move · Enter to open · Esc to close'));
  dialog.addEventListener('close', stop);
  function render() {
    stop();
    const matches = matchingTools(input.value);
    results.replaceChildren(...matches.map(tool => button(
      h('span', {}, h('strong', {}, tool.label), h('small', {}, tool.description)),
      () => { dialog.close(); go(tool.id); }, 'finder-result')));
    count.textContent = 'Local results · ' + (matches.length ? `${matches.length} ${matches.length === 1 ? 'tool' : 'tools'} available` : 'No match. Try a task such as “funding” or “meeting”.');
  }
  input.addEventListener('input', render);
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); dialog.close(); return; }
    const buttons = [...results.querySelectorAll('button')];
    const at = buttons.indexOf(document.activeElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (buttons.length) buttons[at < 0 ? (event.key === 'ArrowDown' ? 0 : buttons.length - 1) :
        (at + (event.key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length].focus();
    } else if (event.key === 'Enter' && document.activeElement === input) {
      event.preventDefault(); buttons[0]?.click();
    }
  });
  function open() {
    if (isBusy()) { announce('Finish or cancel the current task before opening another tool.'); return; }
    if (dialog.open) return;
    input.value = ''; render(); dialog.showModal(); input.focus();
  }
  document.body.append(dialog);
  document.getElementById('tool-finder-button').addEventListener('click', open);
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault(); open();
    }
  });
  return open;
}
