import { FEATURES } from './config/features.config.js';

const viewport = document.getElementById('app-viewport');
const backBtn = document.getElementById('back-to-hub-btn');
const modal = document.getElementById('construction-modal');
const modalTitle = document.getElementById('modal-feature-title');
const closeModalBtn = document.getElementById('close-modal-btn');

// Hidden launcher shortcut: Ctrl + Shift + Alt + M
const LAUNCHER_SHORTCUT = {
  ctrl: true,
  shift: true,
  alt: true,
  code: 'KeyM'
};

let launcherModal = null;

function renderStartScreen() {
  document.body.classList.remove('is-calendar-view');
  backBtn.classList.add('hidden');
  viewport.innerHTML = '';

  const grid = document.createElement('div');
  grid.className = 'hub-grid';

  FEATURES.forEach((feature) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `hub-card ${feature.ready ? '' : 'is-construction'}`;

    const title = document.createElement('span');
    title.className = 'hub-card-title';
    title.textContent = feature.label;
    card.appendChild(title);

    if (!feature.ready) {
      const icon = document.createElement('img');
      icon.src = './construction.png';
      icon.alt = 'Under Construction';
      icon.className = 'construction-icon';
      card.appendChild(icon);
    }

    card.addEventListener('click', () => handleFeatureClick(feature));
    grid.appendChild(card);
  });

  viewport.appendChild(grid);
}

async function handleFeatureClick(feature, { bypassReadyCheck = false } = {}) {
  if (!feature.ready && !bypassReadyCheck) {
    modalTitle.textContent = feature.label;
    modal.showModal();
    return;
  }

  // Open external links in a new tab
  if (feature.url) {
    window.open(feature.url, '_blank', 'noopener,noreferrer');
    return;
  }

  const isCalendar = feature.id === 'edit-calendar';

  try {
    document.body.classList.toggle('is-calendar-view', isCalendar);
    viewport.innerHTML = `<p>Loading ${feature.label}...</p>`;
    backBtn.classList.toggle('hidden', isCalendar);

    const module = await import(feature.modulePath);
    viewport.innerHTML = '';
    await module.render(viewport, { onBack: renderStartScreen });
  } catch (error) {
    document.body.classList.remove('is-calendar-view');
    backBtn.classList.remove('hidden');
    console.error(`Failed to load module "${feature.label}":`, error);
    viewport.innerHTML = `
      <p>Unable to load <strong>${feature.label}</strong>. Check the console for details.</p>
    `;
  }
}

function openLauncherModal() {
  if (modal.open) modal.close();

  const dialog = document.createElement('dialog');
  dialog.className = 'modal dev-launcher-modal';

  const content = document.createElement('div');
  content.className = 'modal-content dev-launcher-content';

  const header = document.createElement('div');
  header.className = 'edit-modal-header';

  const heading = document.createElement('h2');
  heading.textContent = 'Module Launcher';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'icon-close-btn';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.innerHTML = '&times;';
  closeBtn.addEventListener('click', () => dialog.close());

  header.append(heading, closeBtn);

  const list = document.createElement('div');
  list.className = 'dev-launcher-list';

  FEATURES.forEach((feature) => {
    const itemBtn = document.createElement('button');
    itemBtn.type = 'button';
    itemBtn.className = 'dev-launcher-item';

    const labelSpan = document.createElement('span');
    labelSpan.className = 'dev-launcher-label';
    labelSpan.textContent = feature.label;

    const badge = document.createElement('span');
    if (!feature.ready) {
      badge.className = 'dev-launcher-badge is-locked';
      badge.textContent = 'Not Ready';
    } else if (feature.url) {
      badge.className = 'dev-launcher-badge is-external';
      badge.textContent = 'External';
    } else {
      badge.className = 'dev-launcher-badge is-ready';
      badge.textContent = 'Ready';
    }

    itemBtn.append(labelSpan, badge);
    itemBtn.addEventListener('click', () => {
      dialog.close();
      handleFeatureClick(feature, { bypassReadyCheck: true });
    });

    list.appendChild(itemBtn);
  });

  content.append(header, list);
  dialog.appendChild(content);

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });

  // Remove from DOM once dismissed
  dialog.addEventListener('close', () => {
    dialog.remove();
    launcherModal = null;
  });

  document.body.appendChild(dialog);
  launcherModal = dialog;
  dialog.showModal();
}

document.addEventListener('keydown', (e) => {
  if (e.repeat) return;

  const isMatch =
    e.ctrlKey === LAUNCHER_SHORTCUT.ctrl &&
    e.shiftKey === LAUNCHER_SHORTCUT.shift &&
    e.altKey === LAUNCHER_SHORTCUT.alt &&
    e.code === LAUNCHER_SHORTCUT.code;

  if (!isMatch) return;

  e.preventDefault();
  if (launcherModal && launcherModal.open) {
    launcherModal.close();
  } else {
    openLauncherModal();
  }
});

backBtn.addEventListener('click', renderStartScreen);
closeModalBtn.addEventListener('click', () => modal.close());
modal.addEventListener('click', (e) => {
  if (e.target === modal) modal.close();
});

renderStartScreen();
