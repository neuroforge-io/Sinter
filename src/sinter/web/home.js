import {h, button} from './ui.js';
import {gardenCard} from './garden-practice.js';

const tasks = [
  ['research', 'Research a topic', 'Check sources and find gaps'],
  ['grants', 'Find funding', 'Shortlist grants and criteria'],
  ['brief', 'Build a brief', 'Draft a letter or agenda'],
  ['meeting', 'Prepare minutes', 'Review a transcript']
];

const projects = [
  ['campaigns', 'Funding campaigns', 'Compare opportunities, quotes and application answers.', 'Open funding campaigns'],
  ['casebooks', 'Community casebooks', 'Bring notes and policies into a source-only report.', 'Open community casebooks'],
  ['atlas', 'Knowledge atlases', 'Look up cited material in a local RKC atlas.', 'Explore knowledge atlases'],
  ['tools', 'Community tools', 'Compare documents or build a calendar and action list.', 'Open community tools']
];

/** The overview never opens an editor, reads saved work or contacts a model itself. */
export function home(go, drafts, settings = {}, openGarden, openFinder) {
  const pending = [...drafts.entries()].filter(([, data]) =>
    !data.demo && (data.title || data.notes || data.book?.title || data.document?.title));
  return h('div', {class: 'overview'},
    h('header', {class: 'workspace-welcome'}, h('div', {},
      h('span', {class: 'eyebrow'}, settings.organisation || 'COMMUNITY WORKBENCH'),
      h('h2', {}, settings.full_name ? 'What are we working on, ' + settings.full_name.split(' ')[0] + '?' : 'Your next piece of work starts here.'),
      h('p', {}, 'Start a task or ', h('a', {href: '#library'}, 'reopen saved work'), '.'))),
    pending.length ? h('section', {class: 'resume-strip', 'aria-label': 'Continue an unsaved project'},
      h('span', {class: 'muted'}, 'Still in this session'),
      ...pending.map(([kind, data]) => button('Continue: ' + (data.title || data.book?.title || data.document?.title || kind), () => go(kind), 'quiet'))) : null,
    h('nav', {class: 'launch-grid', 'aria-label': 'Start a task'},
      tasks.map(([id, title, detail]) => h('div', {class: 'launch-item'},
        h('a', {href: '#' + id, class: 'launch-task'},
          h('span', {class: 'task-icon icon-' + id, 'aria-hidden': 'true'}),
          h('strong', {}, title), h('small', {}, detail)),
        h('a', {href: '#' + id + '?example=1', class: 'example-link', 'aria-label': title + ' with an example'}, 'See example ↗')))),
    h('div', {class: 'overview-guides'},
      openGarden ? gardenCard(openGarden) : null,
      h('section', {class: 'start-guide'}, h('span', {class: 'eyebrow'}, 'TOOL FINDER'),
        h('h3', {}, 'Where should I start?'),
        h('p', {}, 'Describe the job to find a tool on this device. You can also ask ERAIS Free for a suggestion.'),
        openFinder ? button('Help me choose', openFinder, 'quiet') : null,
        h('small', {}, 'In the finder, choose “Ask ERAIS Free” to send your question to NeuroForge.'),
        h('div', {class: 'guide-links'}, h('a', {href: '#explore?chat=1'}, 'Open AI chat ↗'),
          h('a', {href: '#activity'}, 'Recent activity ↗')))),
    h('div', {class: 'section-heading'}, h('h2', {}, 'Projects and tools')),
    h('div', {class: 'project-links'}, projects.map(([id, title, description, action]) =>
      h('article', {}, h('h3', {}, title), h('p', {}, description), button(action, () => go(id), 'quiet')))),
    h('section', {class: 'first-work-own'},
      h('h3', {}, 'Have your own notes ready?'),
      h('div', {class: 'button-row'}, button('Start a casebook', () => go('casebooks'), 'quiet'),
        button('Try an example', () => go('brief?example=1'), 'quiet'),
        button('Getting started', () => go('help'), 'quiet'),
        button(settings.full_name ? 'Personalise Sinter' : 'Set up my details', () => go('settings'), 'quiet'))),
    h('p', {class: 'first-work-storage'}, globalThis.sinterBrowser
      ? 'Save project keeps inputs; Save to My workspace keeps edited reports. Wait for Saved, then export a separate backup. Export saved workspace above includes saved work, not unsaved editor inputs.'
      : 'Save project keeps inputs; Save to My workspace keeps edited reports. Wait for Saved, then export a separate backup. Choose Quit Sinter when finished; closing this browser tab does not stop the app.'));
}
