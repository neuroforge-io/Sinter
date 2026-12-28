import {applyAppearance} from './appearance.js';
import {home} from './home.js';
import {h, button, notice, announce} from './ui.js';
import {session, request} from './api.js';
import {tools, buildNavigation, installToolFinder} from './navigation.js';
import {rememberDraft, shouldWarnBeforeExit} from './draft-state.js';
import {hasUnsavedReportDrafts, clearReportDrafts} from './report-drafts.js';
import {gardenSeed, GARDEN_PRACTICE} from './garden-practice.js';
import {confirmAction} from './confirm-action.js';

const view = document.getElementById('view');
const drafts = new Map();
const dirtyDrafts = new Set();
let busy = false, quitPending = false, appStopped = false, current = '#home', routeSequence = 0;
const routes = tools.map(({id, label}) => [id, label]);
const navigation = document.getElementById('navigation');
buildNavigation(navigation);
const openFinder = installToolFinder(go, () => busy || quitPending || appStopped);
function refreshNavigation() {
  for (const link of navigation.querySelectorAll('a')) link.setAttribute('aria-disabled', String(busy || quitPending || appStopped));
}
function setBusy(value) { busy = value; refreshNavigation(); }
function remember(kind, value, options) { rememberDraft(drafts, dirtyDrafts, kind, value, options); }
function go(route) { if (!busy && !quitPending && !appStopped) location.hash = route; }

async function openGarden(kind) {
  if (busy || quitPending || appStopped) return;
  const previous = drafts.get(kind);
  if (previous?.practice === GARDEN_PRACTICE) { go(kind); return; }
  if (dirtyDrafts.has(kind) && !confirm('Open the fictional garden example in this editor? Save or export your current project first if you need to keep its unsaved inputs. Saved projects and document drafts stay available.')) return;
  setBusy(true);
  try {
    const bundle = await request('/api/practice/garden');
    remember(kind, gardenSeed(kind, bundle), {dirty: true});
    setBusy(false); go(kind);
  } catch (error) {
    const message = error.message + ' Your current project is unchanged. Choose the example again to retry.';
    view.prepend(notice(message, 'error')); announce(message);
  }
  finally { setBusy(false); }
}

// Only load code for the selected task. Never interpolate the URL into an import.
const loadWorkbench = () => import('./workbench.js');
const loadLibrary = () => import('./library.js');
const loadPlayground = () => import('./playground.js');
const loaders = new Map([
  ['research', loadWorkbench], ['grants', loadWorkbench], ['meeting', loadWorkbench],
  ['brief', async () => {
    const [editor, letter] = await Promise.all([loadWorkbench(), import('./campaign-letter.js')]);
    return {workbench: editor.workbench, campaignLetterModelContext: letter.campaignLetterModelContext};
  }],
  ['casebooks', () => import('./casebooks.js')],
  ['campaigns', () => import('./campaigns.js')],
  ['activity', () => import('./activity.js')],
  ['library', loadLibrary], ['watches', loadLibrary],
  ['explore', loadPlayground], ['search', loadPlayground],
  ['atlas', () => import('./atlas.js')],
  ['comprehension', () => import('./comprehension.js')],
  ['tools', () => import('./community.js')],
  ['settings', () => import('./settings.js')],
  ['help', () => import('./help.js')]
]);

async function route(initialSettings) {
  if (appStopped) { history.replaceState(null, '', current); return; }
  if (busy || quitPending || appStopped) { history.replaceState(null, '', current); announce('Finish or cancel the current task before changing pages.'); return; }
  const hash = location.hash || '#home'; current = hash;
  const [id, query] = hash.slice(1).split('?');
  const name = routes.find(([key]) => key === id)?.[1] || 'Overview';
  document.getElementById('page-title').textContent = name;
  document.title = `${name} - Sinter`;
  for (const link of navigation.querySelectorAll('a')) {
    if (link.hash === '#' + id) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  }
  const sequence = ++routeSequence;
  view.firstElementChild?.dispose?.();
  view.replaceChildren(notice('Opening your workspace...'));
  try {
    const load = loaders.get(id);
    const page = load ? await load() : null;
    if (sequence !== routeSequence || appStopped) return;
    const options = {setBusy, remember, seed: drafts.get(id) || {}, onOpenGarden: openGarden, example: new URLSearchParams(query || '').get('example') === '1',
      onDraftWithModel: payload => {
        remember('explore', {mode: 'templates', template: 'enquiry-letter', signatory: payload.signatory,
          sender_role: payload.sender_role, organisation: payload.organisation, contact_details: payload.contact_details,
          variables: {recipient: payload.recipient, questions: payload.questions,
            context: page.campaignLetterModelContext(payload)}});
        go('explore');
      }};
    let content;
    if (['research', 'grants', 'brief', 'meeting'].includes(id)) content = await page.workbench(id, options);
    else if (id === 'casebooks') content = await page.casebooksPage(options);
    else if (id === 'campaigns') content = await page.campaignsPage(options);
    else if (id === 'activity') content = await page.activityPage();
    else if (id === 'library') content = await page.library({setBusy, onEditProject: payload => { remember(payload.workflow, payload, {dirty: true}); go(payload.workflow); }});
    else if (id === 'watches') content = await page.watches(options);
    else if (id === 'explore' || id === 'search') content = await page.playground({...options, pageId: id,
      seed: id === 'search' ? {...options.seed, mode: 'search'}
        : new URLSearchParams(query).get('chat') === '1' ? {mode: 'chat'} : options.seed,
      onUseSearchResults: ({query, result}) => {
        remember('research', {title: query, query, questions: query,
          notes: 'Public search snippets retrieved ' + (result.retrieved_at || 'at an unspecified time') + '. Original pages have not been verified.',
          sources: result.results.map(({title, url, content}) => ({title, url, content})), use_search: false, use_model: false}, {dirty: true});
        go('research');
      }});
    else if (id === 'atlas') content = page.atlasPage(options);
    else if (id === 'comprehension') content = page.comprehensionPage();
    else if (id === 'tools') content = page.communityPage(options);
    else if (id === 'settings') content = await page.settingsPage();
    else if (id === 'help') content = page.helpPage({go, openGarden, checkConnection: () => request('/api/health')});
    else content = home(go, drafts, initialSettings ?? (await request('/api/settings')).settings, openGarden, openFinder);
    if (sequence !== routeSequence || appStopped) { content?.dispose?.(); return; }
    view.replaceChildren(content);
    document.getElementById('content').focus({preventScroll: true});
    // A new page should never animate through the previous page’s scroll position.
    window.scrollTo({top: 0, left: 0, behavior: 'instant'});
  } catch (error) { if (sequence === routeSequence && !appStopped) view.replaceChildren(notice(error.message, 'error'), button('Try again', () => route())); }
}

const theme = document.getElementById('theme-toggle');
function applyTheme(value) {
  document.documentElement.dataset.theme = value;
  theme.textContent = value === 'dark' ? 'Light theme' : 'Dark theme';
  theme.setAttribute('aria-label', `Switch to ${value === 'dark' ? 'light' : 'dark'} theme`);
}
try { applyTheme(localStorage.getItem('sinter-theme') === 'light' ? 'light' : 'dark'); } catch { applyTheme('dark'); }
theme.addEventListener('click', () => {
  const value = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; applyTheme(value);
  try { localStorage.setItem('sinter-theme', value); } catch { /* Preferences are optional. */ }
  request('/api/settings', {data: {settings: {theme: value}}}).catch(() => announce('Theme changed for this window; saving the preference failed.'));
});
document.querySelector('.skip-link').addEventListener('click', event => {
  event.preventDefault(); document.getElementById('content').focus();
});
window.addEventListener('hashchange', () => route());
window.addEventListener('beforeunload', event => { if (!appStopped && (shouldWarnBeforeExit(dirtyDrafts, busy || quitPending) || hasUnsavedReportDrafts())) { event.preventDefault(); event.returnValue = ''; } });
session().then(value => {
  document.getElementById('version').textContent = `v${value.version} / Apache 2.0`;
  const ownerMessage = value.native_window_owner ? h('span', {}, value.session_notice) : null;
  const ownerStatus = ownerMessage ? h('p', {'aria-live': 'polite'}) : null;
  const ownerNotice = ownerMessage ? notice(ownerMessage, 'native-session') : null;
  let ownerPoll = null;
  let ownerActive = true;
  const updateOwnerState = state => {
    const messages = {
      requested: 'Quit requested. Check Sinter; inputs stay here.',
      confirming: 'Check Sinter for confirmation; inputs stay here.',
      waiting: 'Finishing local requests. Keep Sinter open.',
      cancelled: 'Quit cancelled. Both views stay open.',
      refused: 'Close refused: local work is still running. Both views stay open. Nothing was retried.',
      failed: 'Cleanup failed. Native work stays open; retry closing in Sinter.'
    };
    ownerStatus.textContent = messages[state?.state] || '';
    ownerStatus.hidden = !ownerStatus.textContent;
  };
  if (ownerNotice) {
    const about = h('details', {}, h('summary', {}, 'About this local session'), h('p', {}, value.session_details));
    ownerNotice.append(about, ownerStatus);
    document.getElementById('content').insertBefore(ownerNotice, view);
    updateOwnerState(value.native_quit);
    const poll = async () => {
      try { updateOwnerState((await request('/api/session')).native_quit); }
      catch (_) { /* A draining/stopped listener cannot answer; keep inputs and last state. */ }
      if (ownerActive) ownerPoll = window.setTimeout(poll, 1000);
    };
    ownerPoll = window.setTimeout(poll, 1000);
    window.addEventListener('pagehide', () => { ownerActive = false; window.clearTimeout(ownerPoll); });
    window.addEventListener('pageshow', () => { if (!ownerActive) { ownerActive = true; ownerPoll = window.setTimeout(poll, 1000); } });
  }
  if (value.desktop) {
    const quit = button('Quit Sinter', async () => {
      if (quitPending || appStopped) return;
      quitPending = true; quit.disabled = true; refreshNavigation();
      try {
        if ((shouldWarnBeforeExit(dirtyDrafts, busy) || hasUnsavedReportDrafts()) && !await confirmAction({
          title: 'Quit Sinter?',
          description: ownerNotice
            ? 'Save or export your browser work first. The Sinter window will ask for confirmation; your browser inputs stay here while it decides.'
            : 'Save or export your work first. Quitting stops this local app. Unsaved browser work is not saved automatically.',
          confirmLabel: ownerNotice ? 'Request quit' : 'Quit Sinter',
          cancelLabel: 'Keep working'
        })) return;
        await request('/api/desktop/quit', {data: {}});
        if (ownerNotice) {
          updateOwnerState({state: 'requested'});
          announce('Quit requested. Check Sinter; inputs stay here.'); return;
        }
        appStopped = true; ++routeSequence; busy = false;
        theme.disabled = true; document.getElementById('tool-finder-button').disabled = true; drafts.clear(); dirtyDrafts.clear(); clearReportDrafts(); view.replaceChildren(notice('Sinter has stopped. You can close this window.'));
      }
      catch (error) {
        const message = error.message + ' Quit was not confirmed. Your browser inputs are kept here. Check whether Sinter is still running before trying again.';
        view.prepend(notice(message, 'error')); announce(message);
      }
      finally {
        quitPending = false; quit.disabled = appStopped; refreshNavigation();
        if (!appStopped && quit.isConnected) quit.focus({preventScroll: true});
      }
    }, 'quiet');
    if (ownerNotice) ownerNotice.append(quit); else document.querySelector('.top-actions').append(quit);
  }
}).catch(() => {});
request('/api/settings').then(({settings}) => {
  applyAppearance(settings);
  return settings;
}).catch(() => undefined).then(settings => {
  // A hash change while preferences were loading already started navigation.
  if (!routeSequence) route(settings);
});
