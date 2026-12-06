import { FEATURES } from './config/features.config.js';

const viewport = document.getElementById('app-viewport');
const backBtn = document.getElementById('back-to-hub-btn');
const modal = document.getElementById('construction-modal');
const modalTitle = document.getElementById('modal-feature-title');
const closeModalBtn = document.getElementById('close-modal-btn');

function renderStartScreen() {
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

async function handleFeatureClick(feature) {
  if (!feature.ready) {
    modalTitle.textContent = feature.label;
    modal.showModal();
    return;
  }

  // Open external links in a new tab
  if (feature.url) {
    window.open(feature.url, '_blank', 'noopener,noreferrer');
    return;
  }

  try {
    viewport.innerHTML = `<p>Loading ${feature.label}...</p>`;
    backBtn.classList.remove('hidden');

    const module = await import(feature.modulePath);
    viewport.innerHTML = '';
    await module.render(viewport);
  } catch (error) {
    console.error(`Failed to load module "${feature.label}":`, error);
    viewport.innerHTML = `
      <p>Unable to load <strong>${feature.label}</strong>. Check the console for details.</p>
    `;
  }
}

backBtn.addEventListener('click', renderStartScreen);
closeModalBtn.addEventListener('click', () => modal.close());
modal.addEventListener('click', (e) => {
  if (e.target === modal) modal.close();
});

renderStartScreen();
