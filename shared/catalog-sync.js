try {
  const response = await fetch('/api/games', {
    headers: { Accept: 'application/json' },
    cache: 'no-store'
  });
  if (!response.ok) throw new Error(`Catalog request returned HTTP ${response.status}`);

  const payload = await response.json();
  if (!payload.success || !Array.isArray(payload.data) || !Array.isArray(window.GAMES_CATALOG)) {
    throw new Error('Catalog response is missing expected data.');
  }

  let hasLocalAdminCatalog = false;
  try {
    hasLocalAdminCatalog = Boolean(localStorage.getItem('legend_admin_games'));
  } catch (error) {
    console.warn('[Catalog] Could not inspect the local admin catalog.', error);
  }

  if (payload.source !== 'supabase' && hasLocalAdminCatalog) {
    console.info('[Catalog] Keeping the locally managed catalog while Supabase is unavailable.');
  } else {
    const existingGames = new Map(window.GAMES_CATALOG.map(game => [game.id, game]));
    const catalog = payload.data.map(game => {
      const existing = existingGames.get(game.id);
      const year = Number(game.year ?? game.release_year) || 0;
      const cdPrice = Number(game.cdPrice ?? game.cd_price) || 0;
      return {
        ...existing,
        ...(existing && Object.prototype.hasOwnProperty.call(existing, 'price') ? { price: cdPrice } : {}),
        id: game.id,
        title: game.title,
        genre: game.genre || 'Action',
        rating: Number(game.rating) || 0,
        year,
        releaseYear: year,
        badge: game.badge || '',
        platforms: Array.isArray(game.platforms) ? game.platforms.map(platform => String(platform).toLowerCase()) : [],
        ps4SizeGB: Number(game.ps4SizeGB ?? game.ps4_size_gb) || 0,
        pcSizeGB: Number(game.pcSizeGB ?? game.pc_size_gb) || 0,
        cdPrice,
        onlinePrice: Number(game.onlinePrice ?? game.online_price) || 0,
        moddedPrice: Number(game.moddedPrice ?? game.modded_price) || 0,
        cover: game.cover || game.cover_path || '',
        description: game.description || ''
      };
    });

    window.GAMES_CATALOG.splice(0, window.GAMES_CATALOG.length, ...catalog);
    window.dispatchEvent(new CustomEvent('legend-catalog-updated', {
      detail: { source: payload.source, count: catalog.length }
    }));
    console.info(`[Catalog] Loaded ${catalog.length} games from ${payload.source}.`);
  }
} catch (error) {
  console.error('[Catalog] Unable to refresh the bundled catalog from the server.', error);
}
