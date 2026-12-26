/**
 * Legend Games / NaijaPlay — Storefront JavaScript Engine
 * Handles Hero Carousel, 24-Hour Daily Drop PRNG, Dual-Format Card Toggling,
 * Live Storage Calculator, Instant Search/Filter/Sort, Modal, and WhatsApp Flow.
 */

// =========================================================================
// 1. STATE MANAGEMENT
// =========================================================================
const StoreState = {
  allGames: [],
  filteredGames: [],
  displayedCount: 12,
  activeTab: 'featured',
  activeCategory: 'all',
  activeSort: 'default',
  searchQuery: '',
  targetDriveCapacityGB: 500,
  cardFormats: {}, // gameId -> 'disc' | 'modded'
  currentHeroIndex: 0,
  heroTimer: null,
  heroGames: [],
  currentModalGame: null,
  selectedModalFormat: 'disc'
};

const HomeSetupState = {
  driveId: null,
  wrapId: null
};

// =========================================================================
// 2. INITIALIZATION
// =========================================================================
document.addEventListener('DOMContentLoaded', () => {
  initStorefront();
});

function initStorefront() {
  // 1. Load games data from window.GAMES_CATALOG, window.GAMES_DATABASE, or window.games
  let rawGames = [];
  if (typeof GAMES_CATALOG !== 'undefined' && Array.isArray(GAMES_CATALOG)) {
    rawGames = GAMES_CATALOG;
    console.log('✅ Games loaded from GAMES_CATALOG:', rawGames.length);
  } else if (typeof GAMES_DATABASE !== 'undefined' && Array.isArray(GAMES_DATABASE)) {
    rawGames = GAMES_DATABASE;
    console.log('✅ Games loaded from GAMES_DATABASE:', rawGames.length);
  } else if (typeof games !== 'undefined' && Array.isArray(games)) {
    rawGames = games;
    console.log('✅ Games loaded from games:', rawGames.length);
  } else {
    console.error('❌ No games data found! Available globals:', Object.keys(window).filter(k => k.includes('GAME') || k.includes('game')));
  }

  // Normalize game objects
  StoreState.allGames = rawGames.map(g => ({
    ...g,
    price: g.price || g.cdPrice || 18000,
    cdPrice: g.cdPrice || g.price || 18000,
    moddedPrice: g.moddedPrice || 2000,
    ps4Size: g.ps4Size || g.ps4SizeGB || 45,
    pcSize: g.pcSize || g.pcSizeGB || 0,
    coverImage: g.cover || g.coverImage || `../shared/assets/covers/${g.id}.jpg`
  }));

  // Initialize default card format state for each game
  StoreState.allGames.forEach(game => {
    StoreState.cardFormats[game.id] = 'disc';
  });

  console.log('🎮 Total games after normalization:', StoreState.allGames.length);

  // 2. Init Hero Carousel
  initHeroCarousel();

  // 3. Init 24-Hour Daily Countdown
  initDailyCountdown();

  // 4. Initial Catalog Render (8 Featured Daily Drop games)
  applyCatalogFilters();
  initHomeSetupOptions();
  initReferenceScrollMotion();
  updateHomeSetupSummary();

  // 5. Update Storage Calculator & Bottom Floating Deck
  updateStorageWidget();
  updateFloatingLoadoutDeck();
  updateCartHeaderBadge();

  // 6. Listen for Cart and Wishlist Updates
  window.addEventListener('legend-cart-updated', () => {
    updateStorageWidget();
    updateFloatingLoadoutDeck();
    updateCartHeaderBadge();
    updateHomeSetupSummary();
  });

  window.addEventListener('legend-tradein-updated', () => {
    updateCartHeaderBadge();
  });

  window.addEventListener('legend-wishlist-updated', () => {
    syncWishlistButtons();
  });

  // 7. Init Search Input Controls (Keyboard navigation, Focus, Click Outside)
  initSearchInputControls();

  // 8. Close Modal on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeGameModal();
    }
  });

  updateCartHeaderBadge();
}

function initHomeSetupOptions() {
  const driveContainer = document.getElementById('home-drive-options');
  const wrapContainer = document.getElementById('home-wrap-options');
  const capacities = window.DISKS_DATA?.capacities?.filter(drive => drive.capacityTB >= 1 && drive.capacityTB <= 3) || [];
  const savedItems = typeof LegendCart !== 'undefined' ? LegendCart.getItems() : [];
  const savedConsole = savedItems.find(item => item.source === 'home-setup' && item.type === 'console');
  if (savedConsole) {
    HomeConfig.platform = savedConsole.platform || HomeConfig.platform;
    HomeConfig.variant = savedConsole.variant === 'Standard (Fat)'
      ? 'fat'
      : savedConsole.variant?.toLowerCase().includes('pro')
        ? 'pro'
        : 'slim';
    HomeConfig.mode = savedConsole.mode === 'modded' && HomeConfig.platform === 'ps4' ? 'modded' : 'stock';
  }
  HomeSetupState.driveId = savedItems.find(item => item.source === 'home-setup' && item.type === 'drive')?.id || null;
  HomeSetupState.wrapId = savedItems.find(item => item.source === 'home-setup' && item.type === 'wrap')?.id || null;

  if (!driveContainer || !wrapContainer) return;
  if (!capacities.length) {
    console.error('[Home setup] No compatible drive capacities are available.');
  } else {
    const noDriveButton = document.createElement('button');
    noDriveButton.type = 'button';
    noDriveButton.className = 'home-choice-card';
    noDriveButton.setAttribute('aria-pressed', String(!HomeSetupState.driveId));
    noDriveButton.innerHTML = '<span class="home-choice-title">No extra drive</span><span class="home-choice-detail">Keep your current storage</span><strong>₦0</strong>';
    noDriveButton.addEventListener('click', () => selectHomeDrive(null));
    driveContainer.appendChild(noDriveButton);

    capacities.forEach(drive => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'home-choice-card';
      button.setAttribute('aria-pressed', String(HomeSetupState.driveId === drive.id));
      button.innerHTML = `<span class="home-choice-title">${drive.capacityTB} TB</span><span class="home-choice-detail">${drive.usableGB.toLocaleString()} GB usable</span><strong>${formatNaira(drive.ps4Price)}</strong>`;
      button.addEventListener('click', () => selectHomeDrive(drive.id));
      driveContainer.appendChild(button);
    });
  }

  renderHomeWrapOptions();
  document.querySelectorAll('#home-config-platforms .platform-seg-btn').forEach(button => {
    button.classList.toggle('active', button.dataset.platform === HomeConfig.platform);
  });
  document.querySelectorAll('#home-config-variants .variant-card').forEach(button => {
    button.classList.toggle('active', button.dataset.variant === HomeConfig.variant);
  });
  document.getElementById('mode-stock-card').classList.toggle('active', HomeConfig.mode === 'stock');
  document.getElementById('mode-modded-card').classList.toggle('active', HomeConfig.mode === 'modded');
  document.getElementById('mode-modded-card').disabled = HomeConfig.platform !== 'ps4';
  document.getElementById('mode-modded-card').setAttribute('aria-disabled', String(HomeConfig.platform !== 'ps4'));
  updateHomeGameModeAvailability();
  updateHomeConfigPrice();
  updateHomeControllerOffer();
  updateHomeStoragePreview();
}

function renderHomeWrapOptions() {
  const wrapContainer = document.getElementById('home-wrap-options');
  if (!wrapContainer) return;
  wrapContainer.replaceChildren();

  const noWrapButton = document.createElement('button');
  noWrapButton.type = 'button';
  noWrapButton.className = 'home-choice-card';
  noWrapButton.innerHTML = '<span class="home-choice-title">Original finish</span><span class="home-choice-detail">No wrap added</span><strong>₦0</strong>';

  const platformName = { ps4: 'PS4', ps5: 'PS5', xbox: 'Xbox', ps3: 'PS3' };
  const supportedWraps = (window.WRAPS_DATA || []).filter(wrap =>
    wrap.supportedPlatforms.some(name => name.toLowerCase().includes(platformName[HomeConfig.platform].toLowerCase()))
  );
  if (HomeSetupState.wrapId && !supportedWraps.some(wrap => wrap.id === HomeSetupState.wrapId)) {
    HomeSetupState.wrapId = null;
  }
  noWrapButton.setAttribute('aria-pressed', String(!HomeSetupState.wrapId));
  noWrapButton.addEventListener('click', () => selectHomeWrap(null));
  wrapContainer.appendChild(noWrapButton);

  supportedWraps.forEach(wrap => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'home-choice-card';
    button.setAttribute('aria-pressed', String(HomeSetupState.wrapId === wrap.id));
    button.innerHTML = `<span class="home-choice-title">${wrap.name.split(':')[0]}</span><span class="home-choice-detail">${wrap.theme}</span><strong>${formatNaira(wrap.addonPrice)}</strong>`;
    button.addEventListener('click', () => selectHomeWrap(wrap.id));
    wrapContainer.appendChild(button);
  });
}

function updateHomeGameModeAvailability() {
  const canChooseModded = HomeConfig.platform === 'ps4' && HomeConfig.mode === 'modded';
  document.querySelectorAll('.card-format-pill[id^="pill-mod-"]').forEach(button => {
    button.disabled = !canChooseModded;
    button.setAttribute('aria-disabled', String(!canChooseModded));
    button.title = canChooseModded
      ? 'Offline only — connecting to PSN will disable installed games.'
      : 'Choose Offline-Modded on an eligible PS4 to enable this option.';
  });
}

function resetUnaddedModdedFormats() {
  StoreState.allGames.forEach(game => {
    if (StoreState.cardFormats[game.id] === 'modded') {
      toggleCardFormat(game.id, 'disc');
    }
  });
}

function initReferenceScrollMotion() {
  if (!('IntersectionObserver' in window)) return;
  const revealItems = document.querySelectorAll(
    '.hero-spotlight-arena, .home-proof-strip, .setup-builder-steps > section, .setup-summary-sidebar, .meetup-hubs-section, .home-related-strip, .site-footer'
  );
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-revealed');
        observer.unobserve(entry.target);
      }
    });
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.1 });

  revealItems.forEach(item => {
    item.classList.add('scroll-reveal');
    observer.observe(item);
  });
}

function selectHomeDrive(driveId) {
  HomeSetupState.driveId = driveId;
  const buttons = document.querySelectorAll('#home-drive-options .home-choice-card');
  buttons.forEach(button => button.setAttribute('aria-pressed', String(
    driveId ? button.querySelector('.home-choice-title')?.textContent === `${window.DISKS_DATA.capacities.find(drive => drive.id === driveId)?.capacityTB} TB` : button.querySelector('.home-choice-title')?.textContent === 'No extra drive'
  )));
  updateHomeStoragePreview();
  updateHomeSetupSummary();
}

function selectHomeWrap(wrapId) {
  HomeSetupState.wrapId = wrapId;
  const selectedWrap = window.WRAPS_DATA.find(wrap => wrap.id === wrapId);
  const buttons = document.querySelectorAll('#home-wrap-options .home-choice-card');
  buttons.forEach(button => button.setAttribute('aria-pressed', String(
    selectedWrap ? button.querySelector('.home-choice-title')?.textContent === selectedWrap.name.split(':')[0] : button.querySelector('.home-choice-title')?.textContent === 'Original finish'
  )));
  updateHomeSetupSummary();
}

function updateHomeStoragePreview() {
  const capacity = window.DISKS_DATA?.capacities.find(drive => drive.id === HomeSetupState.driveId);
  const gameItems = (typeof LegendCart !== 'undefined' ? LegendCart.getItems() : []).filter(item =>
    item.type === 'game_disc' || item.type === 'game_modded'
  );
  const usedGB = gameItems.reduce((total, item) => total + (Number(item.ps4Size) || 0) * (item.quantity || 1), 0);
  const fill = document.getElementById('home-storage-fill');
  const label = document.getElementById('home-storage-label');
  const note = document.getElementById('home-drive-platform-note');
  const usedStat = document.getElementById('storage-used-stat');

  if (usedStat) usedStat.textContent = `${usedGB.toLocaleString()} GB`;

  if (label) {
    label.textContent = capacity
      ? `${Math.max(0, capacity.usableGB - usedGB).toLocaleString()} GB free of ${capacity.usableGB.toLocaleString()} GB`
      : 'Choose a drive to see available space';
  }
  if (fill) {
    fill.style.width = capacity ? `${Math.min(100, Math.round(usedGB / capacity.usableGB * 100))}%` : '0%';
    fill.classList.toggle('is-over-capacity', Boolean(capacity && usedGB > capacity.usableGB));
  }
  if (note) {
    note.textContent = HomeConfig.platform === 'ps5'
      ? 'PS5 games can be archived on an external drive; move them back to console storage to play.'
      : HomeConfig.platform === 'xbox'
        ? 'Xbox Series X|S optimized games may need internal storage or an expansion card to play.'
        : '';
  }
}

function addHomeController() {
  const platformNames = { ps4: 'PS4', ps5: 'PS5', xbox: 'Xbox', ps3: 'PS3' };
  const platform = platformNames[HomeConfig.platform];
  const controller = window.ACCESSORIES_DATA?.find(item =>
    item.category === 'Controllers' && item.platform.toLowerCase().includes(platform.toLowerCase())
  );

  if (!controller) {
    console.error(`[Home setup] No controller listing is available for ${platform}.`);
    if (window.showToast) showToast(`No ${platform} controller is listed right now.`);
    return;
  }

  upsertHomeSetupItem({
    source: 'home-setup-addon',
    id: controller.id,
    type: 'accessory',
    platform: HomeConfig.platform,
    title: controller.name,
    name: controller.name,
    price: controller.price,
    totalPrice: controller.price,
    quantity: 1,
    coverImage: controller.image
  });
  if (window.showToast) showToast('Controller added to your setup.');
  updateHomeControllerOffer();
}

function updateHomeControllerOffer() {
  const button = document.getElementById('home-controller-add');
  const platformNames = { ps4: 'PS4', ps5: 'PS5', xbox: 'Xbox', ps3: 'PS3' };
  const platform = platformNames[HomeConfig.platform];
  const controller = window.ACCESSORIES_DATA?.find(item =>
    item.category === 'Controllers' && item.platform.toLowerCase().includes(platform.toLowerCase())
  );
  if (button) button.textContent = controller ? `Add controller · ${formatNaira(controller.price)}` : 'Controller unavailable';
  if (button) button.disabled = !controller;
}

function upsertHomeSetupItem(itemData) {
  const items = LegendCart.getItems();
  const existing = items.find(item =>
    item.source === itemData.source && item.type === itemData.type
  );
  if (existing) {
    LegendCart.updateItem(existing.cartId, itemData);
  } else {
    const newItem = {
      ...itemData,
      cartId: itemData.cartId || `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      quantity: itemData.quantity || 1
    };
    LegendCart.saveItems([...items, newItem]);
  }
}

function removeHomeSetupItem(type, source = 'home-setup') {
  const items = LegendCart.getItems();
  const remainingItems = items.filter(item => item.source !== source || item.type !== type);
  if (remainingItems.length !== items.length) LegendCart.saveItems(remainingItems);
}

function updateHomeSetupSummary() {
  const lineContainer = document.getElementById('home-summary-lines');
  const totalElement = document.getElementById('home-summary-total');
  if (!lineContainer || !totalElement || !window.HomeConfig || typeof LegendCart === 'undefined') return;

  const items = LegendCart.getItems();
  const gameItems = items.filter(item => item.type === 'game_disc' || item.type === 'game_modded');
  const moddedItems = gameItems.filter(item => item.type === 'game_modded');
  const selectedDrive = window.DISKS_DATA?.capacities.find(drive => drive.id === HomeSetupState.driveId);
  const selectedWrap = window.WRAPS_DATA.find(wrap => wrap.id === HomeSetupState.wrapId);
  const extraItems = items.filter(item => item.source !== 'home-setup' && item.type !== 'game_disc' && item.type !== 'game_modded');
  const gameTotal = gameItems.reduce((sum, item) => sum + Number(item.totalPrice || item.price || 0) * (item.quantity || 1), 0);
  const extrasTotal = extraItems.reduce((sum, item) => sum + Number(item.totalPrice || item.price || 0) * (item.quantity || 1), 0);
  const total = HomeConfig.basePrice + gameTotal + (selectedDrive?.ps4Price || 0) + (selectedWrap?.addonPrice || 0) + extrasTotal;
  const summaryLines = [];
  const addSummaryLine = (label, amount, detail = '') => {
    const row = document.createElement('div');
    row.className = 'home-summary-line';
    const name = document.createElement('span');
    name.textContent = detail ? `${label} · ${detail}` : label;
    const price = document.createElement('strong');
    price.textContent = formatNaira(amount);
    row.append(name, price);
    summaryLines.push(row);
  };

  if (HomeConfig.platform === 'ps4' || HomeConfig.platform === 'ps5') {
    addSummaryLine('Current FC edition', 0, 'Included');
  }
  if (gameItems.length) {
    const count = gameItems.reduce((sum, item) => sum + (item.quantity || 1), 0);
    addSummaryLine('Selected games', gameTotal, `${count} title${count === 1 ? '' : 's'}`);
  } else {
    addSummaryLine('Selected games', 0, 'None yet');
  }
  if (selectedDrive) addSummaryLine(`${selectedDrive.capacityTB} TB external drive`, selectedDrive.ps4Price);
  if (selectedWrap) addSummaryLine('Custom wrap', selectedWrap.addonPrice);
  extraItems.forEach(item => addSummaryLine(item.title || item.name || 'Request item', Number(item.totalPrice || item.price || 0) * (item.quantity || 1), `×${item.quantity || 1}`));

  lineContainer.replaceChildren(...summaryLines);

  // Sync mini game covers in sidebar
  const miniCoversContainer = document.getElementById('summary-mini-covers');
  if (miniCoversContainer) {
    if (gameItems.length) {
      miniCoversContainer.innerHTML = gameItems.slice(0, 4).map(item => `
        <img src="${item.cover || item.coverImage || '../shared/assets/covers/' + item.id + '.jpg'}" alt="${item.title || 'Game'}" class="summary-mini-cover" onerror="this.src='../shared/assets/covers/placeholder.jpg'">
      `).join('');
    } else {
      miniCoversContainer.innerHTML = `
        <img src="../shared/assets/covers/gta-v.jpg" alt="GTA V" class="summary-mini-cover" onerror="this.style.display='none'">
        <img src="../shared/assets/covers/god-of-war-2018.jpg" alt="God of War" class="summary-mini-cover" onerror="this.style.display='none'">
        <img src="../shared/assets/covers/rdr2.jpg" alt="Red Dead 2" class="summary-mini-cover" onerror="this.style.display='none'">
        <img src="../shared/assets/covers/ea-sports-fc-26.jpg" alt="FC 26" class="summary-mini-cover" onerror="this.style.display='none'">
      `;
    }
  }

  // Sync games counter badge
  const counterBadge = document.getElementById('games-selected-counter');
  if (counterBadge) {
    const count = gameItems.reduce((sum, item) => sum + (item.quantity || 1), 0);
    counterBadge.textContent = `${count} GAME${count === 1 ? '' : 'S'} SELECTED`;
    counterBadge.setAttribute('aria-label', `${count} game${count === 1 ? '' : 's'} selected`);
  }

  const psnWarning = document.getElementById('home-summary-psn-warning');
  const quoteButton = document.querySelector('.summary-add-btn');
  const invalidModdedSetup = moddedItems.length > 0 && (HomeConfig.platform !== 'ps4' || HomeConfig.mode !== 'modded');
  if (psnWarning) {
    psnWarning.hidden = moddedItems.length === 0 && HomeConfig.mode !== 'modded';
    psnWarning.textContent = invalidModdedSetup
      ? 'Offline-modified games require an eligible PS4 in Offline-Modded mode. Adjust this setup before sending the quote.'
      : 'Offline only — connecting to PSN will disable installed games.';
  }
  if (quoteButton) {
    quoteButton.disabled = invalidModdedSetup;
    quoteButton.setAttribute('aria-disabled', String(invalidModdedSetup));
  }
  totalElement.textContent = formatNaira(total);
  updateHomeStoragePreview();
}

function addHomeSetupToBasket() {
  const hasModdedGames = LegendCart.getItems().some(item => item.type === 'game_modded');
  if (hasModdedGames && (HomeConfig.platform !== 'ps4' || HomeConfig.mode !== 'modded')) {
    if (window.showToast) showToast('Choose an eligible PS4 in Offline-Modded mode for the offline games in this request.');
    return;
  }
  addHomeConfigToBasket(true);
  const drive = window.DISKS_DATA?.capacities.find(item => item.id === HomeSetupState.driveId);
  if (drive) {
    upsertHomeSetupItem({
      source: 'home-setup',
      id: drive.id,
      type: 'drive',
      title: drive.label,
      name: drive.label,
      price: drive.ps4Price,
      totalPrice: drive.ps4Price,
      capacityGB: drive.capacityGB,
      usableGB: drive.usableGB
    });
  } else {
    removeHomeSetupItem('drive');
  }

  const wrap = window.WRAPS_DATA.find(item => item.id === HomeSetupState.wrapId);
  if (wrap) {
    upsertHomeSetupItem({
      source: 'home-setup',
      id: wrap.id,
      type: 'wrap',
      title: wrap.name,
      name: wrap.name,
      price: wrap.addonPrice,
      totalPrice: wrap.addonPrice,
      coverImage: wrap.image
    });
  } else {
    removeHomeSetupItem('wrap');
  }

  updateHomeSetupSummary();
  const items = LegendCart.getItems();
  const games = items.filter(item => item.type === 'game_disc' || item.type === 'game_modded');
  const itemLines = [
    `- ${homePlatformNames[HomeConfig.platform]} ${homeVariantNames[HomeConfig.variant]} (${HomeConfig.mode === 'modded' ? 'offline-modified' : 'original'}) — ${formatNaira(HomeConfig.basePrice)}`
  ];
  if (HomeConfig.platform === 'ps4' || HomeConfig.platform === 'ps5') {
    itemLines.push('- Current EA Sports FC edition — included');
  }
  if (HomeConfig.mode === 'modded' || games.some(item => item.type === 'game_modded')) {
    itemLines.push('- OFFLINE ONLY — connecting to PSN will disable installed games.');
  }
  games.forEach(item => itemLines.push(`- ${item.title || item.name} ×${item.quantity || 1} — ${formatNaira(Number(item.totalPrice || item.price || 0) * (item.quantity || 1))}`));
  if (drive) itemLines.push(`- ${drive.label} — ${formatNaira(drive.ps4Price)}`);
  if (wrap) itemLines.push(`- ${wrap.name} — ${formatNaira(wrap.addonPrice)}`);
  items.filter(item => item.source !== 'home-setup' && item.type !== 'game_disc' && item.type !== 'game_modded').forEach(item =>
    itemLines.push(`- ${item.title || item.name} ×${item.quantity || 1} — ${formatNaira(Number(item.totalPrice || item.price || 0) * (item.quantity || 1))}`)
  );
  const message = [
    'Hi Legend Games, please confirm stock and the final quote for my setup:',
    ...itemLines,
    `Estimated total: ${totalElementText()}`,
    'I understand final availability and a safe public handover in Ogbate, Enugu are confirmed with you before payment.'
  ].join('\n');

  if (typeof openWhatsApp === 'function') {
    openWhatsApp(message);
    if (window.showToast) showToast('Your setup is saved. Finalize the quote with us on WhatsApp.');
  } else {
    console.error('[Home setup] WhatsApp request could not be opened.');
    if (window.showToast) showToast('Your setup is saved, but WhatsApp could not be opened.');
  }
}

function totalElementText() {
  return document.getElementById('home-summary-total')?.textContent || formatNaira(HomeConfig.basePrice);
}

window.updateHomeSetupSummary = updateHomeSetupSummary;

function updateCartHeaderBadge() {
  const countBadge = document.getElementById('g2a-cart-count');
  const priceDisplay = document.getElementById('g2a-cart-total-price');

  if (typeof LegendCart !== 'undefined') {
    const count = LegendCart.getCount();
    const total = LegendCart.getNetTotal ? LegendCart.getNetTotal() : LegendCart.getTotal();

    if (countBadge) {
      countBadge.textContent = count;
      countBadge.style.display = count > 0 ? 'flex' : 'none';
    }
    if (priceDisplay) {
      priceDisplay.textContent = formatNaira(total);
    }
  }
}


// =========================================================================
// 3. HERO SPOTLIGHT CAROUSEL
// =========================================================================
function initHeroCarousel() {
  if (!StoreState.allGames.length) return;

  // Curate 6 top headline spotlight titles
  const spotlightIds = ['ea-sports-fc-26', 'gow-ragnarok', 'gta-v', 'spiderman-ps4', 'ghost-of-tsushima', 'elden-ring', 'tlou-1'];
  StoreState.heroGames = StoreState.allGames.filter(g => spotlightIds.includes(g.id));
  if (StoreState.heroGames.length === 0) {
    StoreState.heroGames = StoreState.allGames.slice(0, 6);
  }

  // Render hero navigation thumbnails
  const thumbsContainer = document.getElementById('hero-nav-thumbs');
  if (thumbsContainer) {
    thumbsContainer.innerHTML = StoreState.heroGames.map((g, idx) => `
      <div class="hero-thumb-item ${idx === 0 ? 'active' : ''}" onclick="setHeroSlide(${idx})">
        <img src="${getGameCoverPath(g)}" alt="${g.title}" loading="lazy" onerror="handleGameCoverError(this, '${escapeQuotes(g.title)}', '${escapeQuotes(g.genre || '')}', 'PS4 · PS5')">
      </div>
    `).join('');
  }

  // Display initial hero slide
  renderHeroSlide(0);

  // Auto rotate every 6 seconds
  startHeroTimer();

  const heroCard = document.getElementById('hero-spotlight-card');
  if (heroCard) {
    heroCard.addEventListener('mouseenter', () => clearInterval(StoreState.heroTimer));
    heroCard.addEventListener('mouseleave', () => startHeroTimer());
  }
}

function startHeroTimer() {
  clearInterval(StoreState.heroTimer);
  StoreState.heroTimer = setInterval(() => {
    StoreState.currentHeroIndex = (StoreState.currentHeroIndex + 1) % StoreState.heroGames.length;
    renderHeroSlide(StoreState.currentHeroIndex);
  }, 6000);
}

function setHeroSlide(index) {
  StoreState.currentHeroIndex = index;
  renderHeroSlide(index);
  startHeroTimer();
}

function renderHeroSlide(index) {
  const game = StoreState.heroGames[index];
  if (!game) return;

  const titleEl = document.getElementById('hero-game-title');
  const descEl = document.getElementById('hero-game-desc');
  const discPriceEl = document.getElementById('hero-disc-price');
  const modPriceEl = document.getElementById('hero-mod-price');
  const sizeEl = document.getElementById('hero-game-size');
  const coverImg = document.getElementById('hero-cover-img');
  const backdropEl = document.querySelector('.hero-backdrop-layer');

  if (titleEl) titleEl.textContent = game.title;
  if (descEl) descEl.textContent = game.description || `${game.genre || 'Action'} blockbuster with verified physical disc and digital packages.`;
  if (discPriceEl) discPriceEl.textContent = formatNaira(game.price || 18000);
  if (modPriceEl) modPriceEl.textContent = formatNaira(game.moddedPrice || 2000);
  if (sizeEl) sizeEl.textContent = `${game.ps4Size || 50} GB`;

  const coverUrl = getGameCoverPath(game);
  if (coverImg) {
    coverImg.src = coverUrl;
    coverImg.alt = game.title;
  }
  if (backdropEl) {
    backdropEl.style.backgroundImage = `url('${coverUrl}')`;
  }

  // Update active thumbnail
  const thumbBtns = document.querySelectorAll('.hero-thumb-item, .hero-thumb-btn');
  thumbBtns.forEach((btn, idx) => {
    btn.classList.toggle('active', idx === index);
  });
}

function addHeroGameToCart() {
  const game = StoreState.heroGames[StoreState.currentHeroIndex];
  if (!game) return;

  if (typeof LegendCart !== 'undefined') {
    LegendCart.addItem({
      id: game.id,
      title: game.title,
      price: game.price || 18000,
      totalPrice: game.price || 18000,
      variant: 'Physical Boxed Disc',
      type: 'game_disc',
      ps4Size: game.ps4Size || 45,
      coverImage: getGameCoverPath(game)
    });
  }
}

// Trade-In Estimator
const TRADE_IN_VALUATIONS = {
  'ps4-pro': 160000,
  'ps4-slim-1tb': 135000,
  'ps4-slim-500gb': 120000,
  'ps4-fat': 95000,
  'ps5-disc': 420000,
  'ps5-digital': 360000,
  'xbox-series-x': 380000,
  'xbox-series-s': 190000,
  'switch-oled': 180000
};

function updateTradeInEstimate(consoleKey) {
  const valDisplay = document.getElementById('tradein-val-display');
  const amount = TRADE_IN_VALUATIONS[consoleKey] || 160000;
  if (valDisplay) {
    valDisplay.textContent = formatNaira(amount);
  }
}

function executeTradeInEstimate() {
  const select = document.getElementById('tradein-console-select');
  const consoleName = select ? select.options[select.selectedIndex].text : 'Console';
  const valDisplay = document.getElementById('tradein-val-display');
  const estimate = valDisplay ? valDisplay.textContent : '₦160,000';
  
  const msg = encodeURIComponent(`Hello Legend Games, I want to trade in my ${consoleName}. The estimated swap value is ${estimate}. How do we proceed with physical inspection in Ogbate, Enugu?`);
  window.open(`https://wa.me/2348012345678?text=${msg}`, '_blank');
}

// Trailer Modal
const GAME_TRAILERS = {
  'tlou-1': 'https://www.youtube.com/embed/W01L70IGBgE?autoplay=1',
  'gow-ragnarok': 'https://www.youtube.com/embed/hfJ4Km46A-0?autoplay=1',
  'spiderman-ps4': 'https://www.youtube.com/embed/q4GoY46ctMg?autoplay=1',
  'ea-sports-fc-26': 'https://www.youtube.com/embed/pBm2URpnh-s?autoplay=1',
  'gta-v': 'https://www.youtube.com/embed/QkkoHAzjnUs?autoplay=1',
  'ghost-of-tsushima': 'https://www.youtube.com/embed/iqysmI3-Gk8?autoplay=1',
  'elden-ring': 'https://www.youtube.com/embed/E3Huy2cdih0?autoplay=1'
};

function openTrailerModal() {
  const game = StoreState.heroGames[StoreState.currentHeroIndex];
  const modal = document.getElementById('modal-trailer-player');
  const iframe = document.getElementById('trailer-iframe');
  const titleEl = document.getElementById('trailer-title-text');

  if (game && titleEl) {
    titleEl.textContent = `${game.title} — Official Gameplay Trailer`;
  }
  if (iframe) {
    const trailerUrl = (game && GAME_TRAILERS[game.id]) || 'https://www.youtube.com/embed/W01L70IGBgE?autoplay=1';
    iframe.src = trailerUrl;
  }
  if (modal) {
    modal.classList.add('active');
  }
}

function closeTrailerModal(e) {
  if (e && e.target && e.target !== e.currentTarget && !e.target.classList.contains('trailer-close-btn')) {
    return;
  }
  const modal = document.getElementById('modal-trailer-player');
  const iframe = document.getElementById('trailer-iframe');
  if (iframe) {
    iframe.src = '';
  }
  if (modal) {
    modal.classList.remove('active');
  }
}

// =========================================================================
// 4. 24-HOUR DAILY DROP PRNG & COUNTDOWN ENGINE
// =========================================================================
/**
 * Mulberry32 seeded Pseudo-Random Number Generator.
 * Guarantees identical 8-game selection for everyone for the entire 24h day.
 */
function mulberry32(seed) {
  return function() {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getDailySeed() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const dateStr = `${year}${month}${day}`;
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) {
    hash = ((hash << 5) - hash) + dateStr.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function getDailyDropGames(allGames, count = 8) {
  if (!allGames || allGames.length <= count) return allGames || [];
  const seed = getDailySeed();
  const random = mulberry32(seed);

  const shuffled = [...allGames];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, count);
}
const getDailyRandomGames = getDailyDropGames;

function initDailyCountdown() {
  const timerDigits = document.getElementById('daily-countdown-val');
  if (!timerDigits) return;

  function update() {
    const now = new Date();
    // Midnight next day
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
    const diffMs = tomorrow - now;

    if (diffMs <= 0) {
      timerDigits.textContent = '24h 00m 00s';
      // Trigger reshuffle
      applyCatalogFilters();
      return;
    }

    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diffMs % (1000 * 60)) / 1000);

    timerDigits.textContent = `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
  }

  update();
  setInterval(update, 1000);
}

// =========================================================================
// 5. CATALOG FILTERING, SORTING & PAGINATION
// =========================================================================
function filterGamesByTab(tabKey, btnElement) {
  StoreState.activeTab = tabKey;
  StoreState.displayedCount = 12; // Reset pagination slice

  // Update active tab button style
  if (btnElement) {
    if (btnElement.classList.contains('sidebar-nav-item')) {
      document.querySelectorAll('.sidebar-nav-item').forEach(b => b.classList.remove('active'));
      btnElement.classList.add('active');
    } else {
      document.querySelectorAll('.v-tab-btn').forEach(b => b.classList.remove('active'));
      btnElement.classList.add('active');
    }
  }

  applyCatalogFilters();
}

function filterGamesByCategory(categoryKey) {
  StoreState.activeCategory = categoryKey;
  StoreState.displayedCount = 12;
  applyCatalogFilters();
}

function handleCatalogSort(sortKey) {
  StoreState.activeSort = sortKey;
  applyCatalogFilters();
}

// =========================================================================
// 4.1 INTELLIGENT GAME SEARCH ENGINE
// =========================================================================
function normalizeSearchText(text) {
  if (window.LegendSearch) return window.LegendSearch.normalize(text);
  if (!text) return '';
  return text.toLowerCase().replace(/['’]/g, '').replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function matchGameQuery(game, query) {
  if (window.LegendSearch) return window.LegendSearch.matchGame(game, query);
  if (!query || !query.trim()) return true;
  const q = query.toLowerCase().trim();
  return (game.title || '').toLowerCase().includes(q) || (game.genre || '').toLowerCase().includes(q);
}

// -------------------------------------------------------------
// 5. CATALOG FILTERING & RENDER ENGINE
// -------------------------------------------------------------
function applyCatalogFilters() {
  let list = [...StoreState.allGames];

  // 1. Tab Filtering
  if (StoreState.activeTab === 'featured') {
    list = [...StoreState.allGames];
  } else if (StoreState.activeTab === 'bestsellers') {
    list = list.filter(g => (g.rating || 0) >= 9.2);
  } else if (StoreState.activeTab === 'modded_budget') {
    list = list.filter(g => (g.moddedPrice || 0) <= 2000);
  } else if (StoreState.activeTab === 'goty') {
    list = list.filter(g => (g.badge || '').toLowerCase().includes('goty') || (g.rating || 0) >= 9.5);
  } else if (StoreState.activeTab === 'sports') {
    list = list.filter(g => {
      const genre = (g.genre || '').toLowerCase();
      return genre.includes('sport') || genre.includes('football') || genre.includes('racing');
    });
  } else if (StoreState.activeTab === 'coop') {
    list = list.filter(g => {
      const genre = (g.genre || '').toLowerCase();
      return genre.includes('co-op') || genre.includes('multiplayer') || genre.includes('party') || genre.includes('action');
    });
  } else if (StoreState.activeTab === 'pc') {
    list = list.filter(g => (g.pcSize || 0) > 0 || (g.platforms || []).includes('PC'));
  }

  // 2. Search Bar Category Filter
  if (StoreState.activeCategory === 'ps4') {
    list = list.filter(g => (g.ps4Size || 0) > 0 || (g.platforms || []).includes('PS4') || (g.platforms || []).includes('ps4'));
  } else if (StoreState.activeCategory === 'ps5') {
    list = list.filter(g => (g.platforms || []).includes('PS5') || (g.platforms || []).includes('ps5') || (g.year || 0) >= 2021);
  } else if (StoreState.activeCategory === 'pc') {
    list = list.filter(g => (g.pcSize || 0) > 0 || (g.platforms || []).includes('PC') || (g.platforms || []).includes('pc'));
  } else if (StoreState.activeCategory === 'coop') {
    list = list.filter(g => (g.genre || '').toLowerCase().includes('co-op') || (g.genre || '').toLowerCase().includes('action'));
  }

  // 3. Search Query Text Filter (Intelligent Alias & Fuzzy Match)
  if (StoreState.searchQuery.trim()) {
    list = list.filter(g => matchGameQuery(g, StoreState.searchQuery));
  }

  // 4. Sorting
  if (StoreState.activeSort === 'rating_desc') {
    list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
  } else if (StoreState.activeSort === 'disc_price_asc') {
    list.sort((a, b) => (a.price || 0) - (b.price || 0));
  } else if (StoreState.activeSort === 'disc_price_desc') {
    list.sort((a, b) => (b.price || 0) - (a.price || 0));
  } else if (StoreState.activeSort === 'mod_price_asc') {
    list.sort((a, b) => (a.moddedPrice || 0) - (b.moddedPrice || 0));
  } else if (StoreState.activeSort === 'size_asc') {
    list.sort((a, b) => (a.ps4Size || 0) - (b.ps4Size || 0));
  } else if (StoreState.activeSort === 'size_desc') {
    list.sort((a, b) => (b.ps4Size || 0) - (a.ps4Size || 0));
  } else if (StoreState.activeSort === 'year_desc') {
    list.sort((a, b) => (b.year || 0) - (a.year || 0));
  } else if (StoreState.activeSort === 'title_asc') {
    list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
  }

  StoreState.filteredGames = list;
  renderCatalogGrid();
}

function loadMoreGames() {
  StoreState.displayedCount += 12;
  renderCatalogGrid();
}

// =========================================================================
// 6. DUAL-FORMAT GAME CARD RENDERING & TOGGLING
// =========================================================================
function renderCatalogGrid() {
  const gridContainer = document.getElementById('g2a-games-grid');
  const countBadge = document.getElementById('catalog-count-badge');
  const emptyNotice = document.getElementById('no-games-found');
  const footerActions = document.getElementById('catalog-footer-actions');
  const loadMoreBtn = document.getElementById('load-more-games-btn');

  if (!gridContainer) return;

  const total = StoreState.filteredGames.length;
  const displayed = StoreState.filteredGames.slice(0, StoreState.displayedCount);

  // Update counts
  if (countBadge) {
    countBadge.textContent = `Showing ${displayed.length} of ${total} titles`;
  }

  // Handle empty search results
  if (total === 0) {
    gridContainer.innerHTML = '';
    if (emptyNotice) emptyNotice.style.display = 'block';
    if (footerActions) footerActions.style.display = 'none';
    return;
  }

  if (emptyNotice) emptyNotice.style.display = 'none';
  if (footerActions) footerActions.style.display = 'flex';

  // Toggle "Load More" button visibility and keep its label honest
  if (loadMoreBtn) {
    const remaining = total - displayed.length;
    loadMoreBtn.style.display = remaining > 0 ? 'inline-flex' : 'none';
    const label = loadMoreBtn.querySelector('span');
    if (label) label.textContent = remaining > 0 ? `Load more games — ${remaining} left ↓` : '';
  }

  // Render cards
  gridContainer.innerHTML = displayed.map(game => createGameCardMarkup(game)).join('');

  // Sync wishlist hearts
  syncWishlistButtons();
  updateHomeGameModeAvailability();
}

function createGameCardMarkup(game) {
  const isFC = game.id === 'ea-sports-fc-26' || (game.title || '').includes('FC 26');
  const currentFormat = StoreState.cardFormats[game.id] || 'disc';
  const discPrice = game.price || 18000;
  const moddedPrice = game.moddedPrice || 2000;
  const activePrice = isFC ? 0 : (currentFormat === 'disc' ? discPrice : moddedPrice);
  const activePriceType = isFC ? 'Free Bundle' : (currentFormat === 'disc' ? 'Physical Disc' : 'HEN Modded');
  const coverUrl = getGameCoverPath(game);
  const isSaved = LegendWishlist.has(game.id);

  return `
    <article class="legend-game-card ${isFC ? 'is-fc-bundle' : ''}" data-game-id="${game.id}" onclick="openGameModal('${game.id}')">
      <!-- 3:4 Box Art Poster -->
      <div class="g2a-card-media">
        <img src="${coverUrl}" alt="${game.title} Poster" class="g2a-card-cover" loading="lazy" onerror="handleGameCoverError(this, '${escapeQuotes(game.title)}', '${escapeQuotes(game.genre || '')}', '${escapeQuotes((game.platforms || ['PS4']).join('/'))}')">
        
        <div class="g2a-card-badge-row">
          ${isFC ? '<span class="g2a-card-badge hot">FREE BUNDLE</span>' : (game.badge ? `<span class="g2a-card-badge ${game.badge === 'HOT' ? 'hot' : ''}">${game.badge}</span>` : '<span></span>')}
          <button class="g2a-wishlist-toggle ${isSaved ? 'active' : ''}" 
                  data-wishlist-id="${game.id}" 
                  onclick="handleWishlistClick(event, '${game.id}', '${escapeQuotes(game.title)}')" 
                  title="Save to Wishlist" aria-label="Save ${escapeQuotes(game.title)} to your wishlist">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.4-9A5.4 5.4 0 0 1 12 6.3 5.4 5.4 0 0 1 21.4 12c-1.9 4.4-9.4 9-9.4 9z"></path></svg>
          </button>
        </div>

        <div class="g2a-card-spec-bar">
          <span class="g2a-card-platform-tag">${(game.platforms || ['PS4', 'PS5']).join(' · ')}</span>
          <span class="g2a-card-size-tag" id="card-size-${game.id}">${game.ps4Size || 45} GB</span>
        </div>
      </div>

      <!-- Card Metadata & Interactive Controls -->
      <div class="g2a-card-body">
        <div class="g2a-card-top-meta">
          <span class="g2a-card-genre">${isFC ? 'Annual Free Bundle' : (game.genre || 'Action / Adventure')}</span>
          <span class="g2a-card-score">★ ${game.rating || '9.5'}</span>
        </div>

        <h3 class="g2a-card-title" title="${game.title}">${game.title}</h3>

        <!-- Dual Format On-Card Selector -->
        <div class="g2a-card-format-selector" onclick="event.stopPropagation()">
          <button class="card-format-pill ${currentFormat === 'disc' ? 'active' : ''}" 
                  id="pill-disc-${game.id}"
                  onclick="toggleCardFormat('${game.id}', 'disc', event)">
            Disc
          </button>
          <button class="card-format-pill ${currentFormat === 'modded' ? 'active' : ''}" 
                  id="pill-mod-${game.id}"
                  onclick="toggleCardFormat('${game.id}', 'modded', event)">
            HEN ₦2k
          </button>
        </div>

        <!-- Dynamic Price and Cart Action -->
        <div class="g2a-card-action-strip">
          <div class="g2a-card-price-block">
            <span class="g2a-active-price-type" id="card-price-type-${game.id}">${activePriceType}</span>
            <span class="g2a-active-price-val ${currentFormat === 'modded' ? 'modded' : ''}" id="card-price-val-${game.id}">
              ${isFC ? 'INCLUDED FREE' : formatNaira(activePrice)}
            </span>
          </div>
          <button class="g2a-card-add-btn" 
                  id="card-add-btn-${game.id}"
                  onclick="handleCardAddClick(event, '${game.id}')" 
                  title="Add to Request Loadout">
            ${isFC ? '✓ Included' : '+ Add'}
          </button>
        </div>
      </div>
    </article>
  `;
}

function toggleCardFormat(gameId, format, event) {
  if (event) event.stopPropagation();
  if (format === 'modded' && !(HomeConfig.platform === 'ps4' && HomeConfig.mode === 'modded')) {
    if (window.showToast) showToast('Choose Offline-Modded on an eligible PS4 to select offline installs.');
    return;
  }

  StoreState.cardFormats[gameId] = format;
  const game = StoreState.allGames.find(g => g.id === gameId);
  if (!game) return;

  const discPill = document.getElementById(`pill-disc-${gameId}`);
  const modPill = document.getElementById(`pill-mod-${gameId}`);
  const priceType = document.getElementById(`card-price-type-${gameId}`);
  const priceVal = document.getElementById(`card-price-val-${gameId}`);
  const sizeTag = document.getElementById(`card-size-${gameId}`);

  if (discPill && modPill) {
    discPill.classList.toggle('active', format === 'disc');
    modPill.classList.toggle('active', format === 'modded');
  }

  if (priceType) {
    priceType.textContent = format === 'disc' ? 'Physical Disc' : 'HEN Modded';
  }

  if (priceVal) {
    const price = format === 'disc' ? (game.price || 18000) : (game.moddedPrice || 2000);
    priceVal.textContent = formatNaira(price);
    priceVal.classList.toggle('modded', format === 'modded');
  }

  if (sizeTag) {
    sizeTag.textContent = `${game.ps4Size || 45} GB`;
  }
}

function handleCardAddClick(event, gameId) {
  if (event) event.stopPropagation();

  const game = StoreState.allGames.find(g => g.id === gameId);
  if (!game) return;

  const format = StoreState.cardFormats[gameId] || 'disc';
  if (format === 'modded' && !(HomeConfig.platform === 'ps4' && HomeConfig.mode === 'modded')) {
    if (window.showToast) showToast('Offline-modified games require an eligible PS4 in Offline-Modded mode.');
    return;
  }
  const price = format === 'disc' ? (game.price || 18000) : (game.moddedPrice || 2000);
  const variant = format === 'disc' ? 'Physical Boxed Disc' : 'HEN Modded Offline Install';

  LegendCart.addItem({
    id: game.id,
    title: game.title,
    price: price,
    totalPrice: price,
    variant: variant,
    type: format === 'disc' ? 'game_disc' : 'game_modded',
    mode: format === 'disc' ? 'original' : 'modded',
    ps4Size: game.ps4Size || 45,
    coverImage: getGameCoverPath(game)
  });
}

function handleWishlistClick(event, gameId, title) {
  if (event) event.stopPropagation();
  LegendWishlist.toggleItem(gameId, title);
}

function syncWishlistButtons() {
  const savedItems = LegendWishlist.getItems();
  document.querySelectorAll('.g2a-wishlist-toggle').forEach(btn => {
    const id = btn.getAttribute('data-wishlist-id');
    btn.classList.toggle('active', savedItems.includes(id));
  });
}

// =========================================================================
// 7. LIVE STORAGE SPACE & DRIVE FIT CALCULATOR
// =========================================================================
function setStorageCapacity(gb, btnElement) {
  StoreState.targetDriveCapacityGB = gb;

  // Update button active state
  document.querySelectorAll('.cap-chip').forEach(b => b.classList.remove('active'));
  if (btnElement) btnElement.classList.add('active');

  updateStorageWidget();
  updateFloatingLoadoutDeck();
}

function updateStorageWidget() {
  const cartItems = LegendCart.getItems();
  const totalUsedGB = cartItems.reduce((sum, item) => sum + (Number(item.ps4Size) || 40), 0);
  const capacityGB = StoreState.targetDriveCapacityGB;
  const freeGB = Math.max(0, capacityGB - totalUsedGB);
  const pct = Math.min(100, Math.round((totalUsedGB / capacityGB) * 100));

  const meterFill = document.getElementById('storage-meter-fill');
  const countLabel = document.getElementById('storage-selected-count');
  const usedStat = document.getElementById('storage-used-stat');
  const freeStat = document.getElementById('storage-free-stat');
  const statusStat = document.getElementById('storage-status-stat');

  if (meterFill) {
    meterFill.style.width = `${pct}%`;
    if (pct > 95) {
      meterFill.style.background = 'linear-gradient(90deg, #ff5500, #ff1744)';
    } else if (pct > 75) {
      meterFill.style.background = 'linear-gradient(90deg, #00f0ff, #ffaa00)';
    } else {
      meterFill.style.background = 'linear-gradient(90deg, #00ff88, #00f0ff)';
    }
  }

  if (countLabel) {
    countLabel.textContent = `${cartItems.length} game${cartItems.length === 1 ? '' : 's'} in request basket`;
  }

  if (usedStat) {
    usedStat.textContent = `${totalUsedGB.toLocaleString()} GB`;
  }

  if (freeStat) {
    const freePct = Math.max(0, 100 - pct);
    freeStat.innerHTML = `Available: <strong>${freeGB} GB Free</strong> (${freePct}%)`;
  }

  if (statusStat) {
    if (totalUsedGB > capacityGB) {
      statusStat.className = 'tele-item overload';
      statusStat.textContent = `⚠ Over capacity by ${totalUsedGB - capacityGB} GB!`;
    } else {
      statusStat.className = 'tele-item safe';
      statusStat.textContent = `✓ Fits comfortably`;
    }
  }
}

// =========================================================================
// 8. FLOATING LIVE LOADOUT DECK & WHATSAPP
// =========================================================================
function updateFloatingLoadoutDeck() {
  const floatingDeck = document.getElementById('floating-loadout-deck');
  const countText = document.getElementById('loadout-count-text');
  const driveName = document.getElementById('loadout-drive-name');
  const driveGB = document.getElementById('loadout-drive-gb');
  const miniFill = document.getElementById('loadout-mini-fill');
  const priceVal = document.getElementById('loadout-price-val');

  const cartItems = LegendCart.getItems();
  const totalCount = LegendCart.getCount();
  const totalPrice = LegendCart.getTotal();

  if (floatingDeck) {
    if (totalCount > 0) {
      floatingDeck.classList.add('visible');
    } else {
      floatingDeck.classList.remove('visible');
    }
  }

  if (countText) {
    countText.textContent = `${totalCount} item${totalCount === 1 ? '' : 's'} in loadout`;
  }

  const totalUsedGB = cartItems.reduce((sum, item) => sum + (Number(item.ps4Size) || 40), 0);
  const cap = StoreState.targetDriveCapacityGB;
  const pct = Math.min(100, Math.round((totalUsedGB / cap) * 100));

  if (driveName) {
    driveName.textContent = cap >= 1000 ? `${cap / 1000}TB Drive:` : `${cap}GB Drive:`;
  }

  if (driveGB) {
    driveGB.textContent = `${totalUsedGB} GB / ${cap} GB (${pct}%)`;
  }

  if (miniFill) {
    miniFill.style.width = `${pct}%`;
  }

  if (priceVal) {
    priceVal.textContent = formatNaira(totalPrice);
  }
}

function updateCartHeaderBadge() {
  const count = LegendCart.getCount();
  const total = LegendCart.getTotal();

  const countBadge = document.getElementById('g2a-cart-count');
  const priceBadge = document.getElementById('g2a-cart-total-price');

  if (countBadge) countBadge.textContent = count;
  if (priceBadge) priceBadge.textContent = formatNaira(total);
}

function sendWhatsAppQuoteDirect() {
  const cartItems = LegendCart.getItems();
  if (cartItems.length === 0) {
    openWhatsApp('Hi Legend Games! I am in Ogbate, Enugu and want to check availability and request a quote for PlayStation consoles and games.');
    return;
  }

  const { text } = LegendCart.buildWhatsAppMessage({
    meetupArea: 'Ogbate, Enugu (exact safe public meetup point confirmed on WhatsApp)'
  });

  openWhatsApp(text);
}

// =========================================================================
// 9. INSTANT SEARCH & AUTOCOMPLETE (POWERED BY ALIAS & FUZZY MATCH ENGINE)
// =========================================================================
let activeAutocompleteIndex = -1;

function initSearchInputControls() {
  const searchInput = document.getElementById('g2a-search-input');
  const autoDrawer = document.getElementById('g2a-autocomplete-results');
  if (!searchInput) return;

  // Keydown listener: Enter, Escape, ArrowUp, ArrowDown
  searchInput.addEventListener('keydown', (e) => {
    const isDrawerOpen = autoDrawer && autoDrawer.style.display !== 'none';
    const items = isDrawerOpen ? autoDrawer.querySelectorAll('.search-auto-item') : [];

    if (e.key === 'ArrowDown') {
      if (!isDrawerOpen || items.length === 0) return;
      e.preventDefault();
      activeAutocompleteIndex = (activeAutocompleteIndex + 1) % items.length;
      updateAutocompleteHighlight(items);
    } else if (e.key === 'ArrowUp') {
      if (!isDrawerOpen || items.length === 0) return;
      e.preventDefault();
      activeAutocompleteIndex = (activeAutocompleteIndex - 1 + items.length) % items.length;
      updateAutocompleteHighlight(items);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (isDrawerOpen && activeAutocompleteIndex >= 0 && items[activeAutocompleteIndex]) {
        items[activeAutocompleteIndex].click();
      } else {
        executeSearch();
      }
    } else if (e.key === 'Escape') {
      if (autoDrawer) autoDrawer.style.display = 'none';
      searchInput.blur();
    }
  });

  // Focus: re-open autocomplete if input has text
  searchInput.addEventListener('focus', () => {
    if (searchInput.value.trim()) {
      handleG2ASearch(searchInput.value);
    }
  });

  // Click outside: close autocomplete drawer
  document.addEventListener('click', (e) => {
    const searchCenter = document.querySelector('.header-search-center');
    if (searchCenter && !searchCenter.contains(e.target) && autoDrawer) {
      autoDrawer.style.display = 'none';
    }
  });
}

function updateAutocompleteHighlight(items) {
  items.forEach((item, idx) => {
    if (idx === activeAutocompleteIndex) {
      item.classList.add('active');
      item.scrollIntoView({ block: 'nearest' });
    } else {
      item.classList.remove('active');
    }
  });
}

function handleG2ASearch(query) {
  StoreState.searchQuery = query || '';
  const autoDrawer = document.getElementById('g2a-autocomplete-results');
  const clearBtn = document.getElementById('search-clear-btn');
  activeAutocompleteIndex = -1;

  if (clearBtn) {
    clearBtn.style.display = query && query.length > 0 ? 'flex' : 'none';
  }

  if (!query || !query.trim()) {
    if (autoDrawer) autoDrawer.style.display = 'none';
    applyCatalogFilters();
    return;
  }

  const cleanQ = query.trim();
  const matches = StoreState.allGames.filter(g => matchGameQuery(g, cleanQ)).slice(0, 8);

  if (autoDrawer) {
    if (matches.length > 0) {
      autoDrawer.innerHTML = matches.map((g, idx) => `
        <div class="search-auto-item" data-index="${idx}" onclick="selectAutocompleteGame('${g.id}')">
          <img src="${getGameCoverPath(g)}" alt="${escapeQuotes(g.title)}" class="auto-item-thumb" onerror="this.src='../shared/assets/covers/placeholder.jpg'">
          <div class="auto-item-info">
            <span class="auto-item-title">${escapeQuotes(g.title)}</span>
            <span class="auto-item-sub">${escapeQuotes(g.genre || 'Action')} · ${(g.platforms || []).join(', ').toUpperCase()}</span>
          </div>
          <div class="auto-item-price">
            <strong>${formatNaira(g.price || 18000)}</strong>
            <small>HEN: ${formatNaira(g.moddedPrice || 2500)}</small>
          </div>
        </div>
      `).join('') + `
        <div class="search-auto-footer-action" onclick="requestCustomGameWhatsApp('${escapeQuotes(cleanQ)}')">
          <span class="req-icon">💬</span>
          <span>Looking for another edition? <strong>Request "${escapeQuotes(cleanQ)}" on WhatsApp →</strong></span>
        </div>
      `;
      autoDrawer.style.display = 'block';
    } else {
      autoDrawer.innerHTML = `
        <div class="search-auto-empty">
          <span>No exact database match found for "<strong>${escapeQuotes(cleanQ)}</strong>"</span>
          <button type="button" class="btn-request-unlisted" onclick="requestCustomGameWhatsApp('${escapeQuotes(cleanQ)}')">
            💬 Request "${escapeQuotes(cleanQ)}" directly on WhatsApp
          </button>
        </div>
      `;
      autoDrawer.style.display = 'block';
    }
  }

  applyCatalogFilters();
}

function handleG2ASearchMobile(query) {
  StoreState.searchQuery = query || '';
  const autoDrawer = document.getElementById('g2a-autocomplete-results-mobile');
  activeAutocompleteIndex = -1;

  if (!query || !query.trim()) {
    if (autoDrawer) autoDrawer.style.display = 'none';
    applyCatalogFilters();
    return;
  }

  const cleanQ = query.trim();
  const matches = StoreState.allGames.filter(g => matchGameQuery(g, cleanQ)).slice(0, 6);

  if (autoDrawer) {
    if (matches.length > 0) {
      autoDrawer.innerHTML = matches.map((g, idx) => `
        <div class="search-auto-item" data-index="${idx}" onclick="selectAutocompleteGame('${g.id}')">
          <img src="${getGameCoverPath(g)}" alt="${escapeQuotes(g.title)}" class="auto-item-thumb" onerror="this.src='../shared/assets/covers/placeholder.jpg'">
          <div class="auto-item-info">
            <span class="auto-item-title">${escapeQuotes(g.title)}</span>
            <span class="auto-item-sub">${escapeQuotes(g.genre || 'Action')} · ${(g.platforms || []).join(', ').toUpperCase()}</span>
          </div>
          <div class="auto-item-price">
            <strong>${formatNaira(g.price || 18000)}</strong>
            <small>HEN: ${formatNaira(g.moddedPrice || 2500)}</small>
          </div>
        </div>
      `).join('') + `
        <div class="search-auto-footer-action" onclick="requestCustomGameWhatsApp('${escapeQuotes(cleanQ)}')">
          <span class="req-icon">💬</span>
          <span>Looking for another edition? <strong>Request "${escapeQuotes(cleanQ)}" on WhatsApp →</strong></span>
        </div>
      `;
      autoDrawer.style.display = 'block';
    } else {
      autoDrawer.innerHTML = `
        <div class="search-auto-empty">
          <span>No exact database match found for "<strong>${escapeQuotes(cleanQ)}</strong>"</span>
          <button type="button" class="btn-request-unlisted" onclick="requestCustomGameWhatsApp('${escapeQuotes(cleanQ)}')">
            💬 Request "${escapeQuotes(cleanQ)}" directly on WhatsApp
          </button>
        </div>
      `;
      autoDrawer.style.display = 'block';
    }
  }

  applyCatalogFilters();
}

function clearSearchInput() {
  const searchInput = document.getElementById('g2a-search-input');
  const searchInputMobile = document.getElementById('g2a-search-input-mobile');
  const clearBtn = document.getElementById('search-clear-btn');
  // "View all games" must also drop the tab filter, not only the text
  StoreState.activeTab = 'featured';
  StoreState.activeCategory = null;
  StoreState.displayedCount = 12;
  document.querySelectorAll('.v-tab-btn').forEach((btn, index) => btn.classList.toggle('active', index === 0));
  if (searchInput) {
    searchInput.value = '';
    searchInput.focus();
  }
  if (searchInputMobile) {
    searchInputMobile.value = '';
  }
  if (clearBtn) clearBtn.style.display = 'none';
  handleG2ASearch('');
  handleG2ASearchMobile('');
}

function selectAutocompleteGame(gameId) {
  const autoDrawer = document.getElementById('g2a-autocomplete-results');
  const autoDrawerMobile = document.getElementById('g2a-autocomplete-results-mobile');
  if (autoDrawer) autoDrawer.style.display = 'none';
  if (autoDrawerMobile) autoDrawerMobile.style.display = 'none';
  openGameModal(gameId);
}

function executeSearch() {
  const searchInput = document.getElementById('g2a-search-input');
  const searchInputMobile = document.getElementById('g2a-search-input-mobile');
  if (searchInput && searchInput.value) {
    handleG2ASearch(searchInput.value);
  } else if (searchInputMobile && searchInputMobile.value) {
    handleG2ASearchMobile(searchInputMobile.value);
  }
  const autoDrawer = document.getElementById('g2a-autocomplete-results');
  const autoDrawerMobile = document.getElementById('g2a-autocomplete-results-mobile');
  if (autoDrawer) autoDrawer.style.display = 'none';
  if (autoDrawerMobile) autoDrawerMobile.style.display = 'none';

  // Smooth scroll to vault catalog section
  const catalogSection = document.getElementById('catalog-section') || 
                         document.getElementById('vault') || 
                         document.querySelector('.legend-master-store-catalog');
  if (catalogSection) {
    catalogSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function requestCustomGameWhatsApp(gameTitle) {
  const cleanTitle = (gameTitle || 'a custom game title').trim();
  const text = `Hi Legend Games! I am in Ogbate, Enugu. Is "${cleanTitle}" available on disc or for offline installation?`;
  openWhatsApp(text);
}

// =========================================================================
// 10. QUICK VIEW / GAME DETAILS MODAL
// =========================================================================
function openGameModal(gameId) {
  const game = StoreState.allGames.find(g => g.id === gameId);
  if (!game) return;

  StoreState.currentModalGame = game;
  StoreState.selectedModalFormat = 'disc';

  const modal = document.getElementById('modal-game-detail');
  const coverEl = document.getElementById('modal-game-cover');
  const platformsEl = document.getElementById('modal-game-platforms');
  const badgeEl = document.getElementById('modal-game-badge');
  const ratingEl = document.getElementById('modal-game-rating');
  const titleEl = document.getElementById('modal-game-title');
  const genreEl = document.getElementById('modal-game-genre');
  const descEl = document.getElementById('modal-game-desc');
  const ps4SizeEl = document.getElementById('modal-ps4-size');
  const pcSizeEl = document.getElementById('modal-pc-size');
  const yearEl = document.getElementById('modal-game-year');
  const discPriceEl = document.getElementById('modal-disc-price');
  const moddedPriceEl = document.getElementById('modal-modded-price');

  if (coverEl) {
    coverEl.dataset.fallbackApplied = '';
    coverEl.onerror = () => handleGameCoverError(coverEl, game.title, game.genre, (game.platforms || ['PS4', 'PS5']).join('/'));
    coverEl.src = getGameCoverPath(game);
  }
  if (platformsEl) platformsEl.textContent = (game.platforms || ['PS4', 'PS5']).join(' · ');
  if (badgeEl) badgeEl.textContent = game.badge || 'Verified Title';
  if (ratingEl) ratingEl.textContent = `★ ${game.rating || '9.5'}`;
  if (titleEl) titleEl.textContent = game.title;
  if (genreEl) genreEl.textContent = game.genre || 'Action / Adventure';
  if (descEl) descEl.textContent = game.description || 'Experience high-fidelity gaming with a safe public handover point confirmed on WhatsApp.';
  if (ps4SizeEl) ps4SizeEl.textContent = `${game.ps4Size || 45} GB`;
  if (pcSizeEl) pcSizeEl.textContent = `${game.pcSize || 50} GB`;
  if (yearEl) yearEl.textContent = game.year || '2023';
  if (discPriceEl) discPriceEl.textContent = formatNaira(game.price || 18000);
  if (moddedPriceEl) moddedPriceEl.textContent = formatNaira(game.moddedPrice || 2000);
  const modalSizeEl = document.getElementById('modal-game-size');
  if (modalSizeEl) modalSizeEl.textContent = `${game.ps4Size || 45} GB`;

  selectModalOption('disc');

  if (modal) {
    modal.classList.add('is-open', 'active');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }
}

function selectModalOption(format) {
  if (format === 'modded' && !(HomeConfig.platform === 'ps4' && HomeConfig.mode === 'modded')) {
    if (window.showToast) showToast('Offline-modified games require an eligible PS4 in Offline-Modded mode.');
    format = 'disc';
  }
  StoreState.selectedModalFormat = format;

  const optDisc = document.getElementById('opt-disc');
  const optModded = document.getElementById('opt-modded');

  if (optDisc && optModded) {
    optDisc.classList.toggle('selected', format === 'disc');
    optModded.classList.toggle('selected', format === 'modded');

    const discRadio = optDisc.querySelector('input[type="radio"]');
    const modRadio = optModded.querySelector('input[type="radio"]');
    if (discRadio) discRadio.checked = format === 'disc';
    if (modRadio) modRadio.checked = format === 'modded';
  }
}

function addModalGameToCart() {
  const game = StoreState.currentModalGame;
  if (!game) return;

  const format = StoreState.selectedModalFormat;
  if (format === 'modded' && !(HomeConfig.platform === 'ps4' && HomeConfig.mode === 'modded')) {
    if (window.showToast) showToast('Offline-modified games require an eligible PS4 in Offline-Modded mode.');
    return;
  }
  const price = format === 'disc' ? (game.price || 18000) : (game.moddedPrice || 2000);
  const variant = format === 'disc' ? 'Physical Boxed Disc' : 'HEN Modded Offline Install';

  LegendCart.addItem({
    id: game.id,
    title: game.title,
    price: price,
    totalPrice: price,
    variant: variant,
    type: format === 'disc' ? 'game_disc' : 'game_modded',
    mode: format === 'disc' ? 'original' : 'modded',
    ps4Size: game.ps4Size || 45,
    coverImage: getGameCoverPath(game)
  });

  closeGameModal();
}

function closeGameModal(event) {
  if (event && event.target && event.target.id !== 'modal-game-detail' && !event.target.classList.contains('modal-close-trigger')) {
    return;
  }
  const modal = document.getElementById('modal-game-detail');
  if (modal) {
    modal.classList.remove('is-open', 'active');
    modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }
  StoreState.currentModalGame = null;
}

function requestCustomGameModal() {
  openWhatsApp('Hi Legend Games! I am in Ogbate, Enugu and am looking for a game not listed on your storefront. Can you source it for me?');
}

// =========================================================================
// 11. HELPER UTILITIES
// =========================================================================
function getGameCoverPath(game) {
  if (!game) return '../shared/assets/covers/ea-sports-fc-26.jpg';
  if (game.cover) {
    if (game.cover.startsWith('http') || game.cover.startsWith('../') || game.cover.startsWith('./')) {
      return game.cover;
    }
    return `../shared/assets/covers/${game.cover}`;
  }
  if (game.coverImage) {
    if (game.coverImage.startsWith('http') || game.coverImage.startsWith('../') || game.coverImage.startsWith('./')) {
      return game.coverImage;
    }
    return `../shared/assets/covers/${game.coverImage}`;
  }
  return `../shared/assets/covers/${game.id}.jpg`;
}

function escapeQuotes(str) {
  if (!str) return '';
  return str.replace(/'/g, "\\'").replace(/"/g, '&quot;');
}

// =========================================================================
// 12. FEATURED COMBO & CONDITION TRADE-IN HANDLERS
// =========================================================================
function addFeaturedBundleToCart() {
  LegendCart.addItem({
    id: 'bundle-ps4-champion',
    title: 'PS4 Slim Ultimate Gamer Combo (1TB + 2 Pads + FC26 + 10 Games)',
    price: 245000,
    totalPrice: 245000,
    variant: 'Full Hardware Combo Deal',
    type: 'bundle',
    mode: 'offline-modded',
    ps4Size: 250,
    coverImage: 'https://images.unsplash.com/photo-1507457379470-08b800bebc67?auto=format&fit=crop&w=600&q=80'
  });
}

function selectConditionGrade(condition, btnElement) {
  const chips = document.querySelectorAll('.condition-chip');
  chips.forEach(c => c.classList.remove('active'));
  if (btnElement) btnElement.classList.add('active');

  const notesMap = {
    'like-new': 'Mint PS4 and PS5 units receive top cash payouts on the spot at our safe meetup locations.',
    'good': 'Tested 100% functional consoles with light cosmetic wear get payouts up to 75% market value.',
    'fair': 'Consoles with scuffs or scratches accepted. Inspected and paid on the spot.',
    'for-parts': 'Loud fan, disk drive issues, or unbootable hardware accepted for parts scrap valuation.'
  };

  const textMap = {
    'like-new': 'Like New (10/10)',
    'good': 'Good Condition (8/10)',
    'fair': 'Fair / Heavy Use (6/10)',
    'for-parts': 'For Parts / Faulty (3/10)'
  };

  const noteEl = document.getElementById('condition-summary-note');
  const btnEl = document.getElementById('tradein-whatsapp-btn');

  if (noteEl && notesMap[condition]) {
    noteEl.textContent = notesMap[condition];
  }

  if (btnEl && textMap[condition]) {
    btnEl.href = `https://wa.me/2348012345678?text=${encodeURIComponent(`Hello Legend Games, I want to sell/trade-in my console. Condition: ${textMap[condition]}`)}`;
  }
}

// =========================================================================
// 13. MOBILE SLIDE-OUT NAVIGATION DRAWER CONTROLLER
// =========================================================================
function toggleMobileNav() {
  const overlay = document.getElementById('drawer-overlay');
  const drawer = document.getElementById('drawer-content');
  if (overlay) overlay.classList.toggle('open');
  if (drawer) drawer.classList.toggle('open');
}

function closeMobileNav(e) {
  const overlay = document.getElementById('drawer-overlay');
  const drawer = document.getElementById('drawer-content');
  if (overlay) overlay.classList.remove('open');
  if (drawer) drawer.classList.remove('open');
}
