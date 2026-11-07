/**
 * Supabase Client for Legend Games
 * Provides connection interface to Supabase Postgres database.
 */

const SUPABASE_CONFIG = { url: null, anonKey: null };
let supabaseClient = null;
let supabaseClientPromise = null;

async function getSupabaseClient() {
  if (supabaseClient) return supabaseClient;
  if (supabaseClientPromise) return supabaseClientPromise;

  if (typeof window === 'undefined' || !window.supabase) {
    throw new Error('Supabase JS is not available on this page.');
  }

  supabaseClientPromise = fetch('/api/config')
    .then(response => {
      if (!response.ok) throw new Error(`Supabase configuration request failed (${response.status}).`);
      return response.json();
    })
    .then(config => {
      if (!config.configured || !config.url || !config.anonKey) return null;

      SUPABASE_CONFIG.url = config.url;
      SUPABASE_CONFIG.anonKey = config.anonKey;
      supabaseClient = window.supabase.createClient(config.url, config.anonKey);
      return supabaseClient;
    })
    .catch(error => {
      supabaseClientPromise = null;
      console.error('[Supabase] Unable to initialize the client.', error);
      throw error;
    });

  return supabaseClientPromise;
}

async function fetchSupabaseGames() {
  const client = await getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client.from('games').select('*');
  if (error) throw error;
  return data;
}

async function recordSupabaseOrder(orderData) {
  const client = await getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured; the quote was not saved online.');
  const { data, error } = await client.from('orders').insert([orderData]).select();
  if (error) throw error;
  return data;
}

if (typeof window !== 'undefined') {
  window.LegendSupabase = {
    CONFIG: SUPABASE_CONFIG,
    getClient: getSupabaseClient,
    fetchGames: fetchSupabaseGames,
    recordOrder: recordSupabaseOrder
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SUPABASE_CONFIG, getSupabaseClient, fetchSupabaseGames, recordSupabaseOrder };
}
