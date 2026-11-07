window.LegendSearch = (function() {
  class TrieNode {
    constructor() {
      this.children = {};
      this.word = null;
      this.games = [];
    }
  }

  const root = new TrieNode();

  function insert(word, game) {
    let node = root;
    for (let i = 0; i < word.length; i++) {
      const char = word[i];
      if (!node.children[char]) {
        node.children[char] = new TrieNode();
      }
      node = node.children[char];
    }
    node.word = word;
    if (!node.games.includes(game.id)) {
      node.games.push(game.id);
    }
  }

  function buildTrie(games) {
    for (const game of games) {
      const text = (game.title + " " + (game.genre || '')).toLowerCase().replace(/[^a-z0-9\s]/g, '');
      const words = text.split(/\s+/);
      for (const word of words) {
        if (word) insert(word, game);
      }
    }
  }

  function searchRecursive(node, letter, word, previousRow, results, maxCost) {
    const columns = word.length + 1;
    const currentRow = [previousRow[0] + 1];

    for (let c = 1; c < columns; c++) {
      const insertCost = currentRow[c - 1] + 1;
      const deleteCost = previousRow[c] + 1;
      let replaceCost = previousRow[c - 1];
      if (word[c - 1] !== letter) {
        replaceCost += 1;
      }
      currentRow.push(Math.min(insertCost, deleteCost, replaceCost));
    }

    if (currentRow[currentRow.length - 1] <= maxCost && node.word !== null) {
      results.push({ word: node.word, cost: currentRow[currentRow.length - 1], games: node.games });
    }

    if (Math.min(...currentRow) <= maxCost) {
      for (const [nextLetter, childNode] of Object.entries(node.children)) {
        searchRecursive(childNode, nextLetter, word, currentRow, results, maxCost);
      }
    }
  }

  function searchFuzzy(queryWord, maxCost = 2) {
    const currentRow = Array.from({ length: queryWord.length + 1 }, (_, i) => i);
    const results = [];
    
    for (const [letter, childNode] of Object.entries(root.children)) {
      searchRecursive(childNode, letter, queryWord, currentRow, results, maxCost);
    }
    return results;
  }

  let initialized = false;

  return {
    init: function(games) {
      if (initialized) return;
      buildTrie(games);
      initialized = true;
    },
    normalize: function(text) {
      if (!text) return '';
      return text.toLowerCase().replace(/['’]/g, '').replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
    },
    matchGame: function(game, query) {
      if (!query || !query.trim()) return true;
      const q = this.normalize(query);
      const queryWords = q.split(/\s+/);
      
      if (this.lastQuery !== query) {
        this.lastQuery = query;
        this.matchedGameIds = new Set();
        
        let gameScores = {};
        for (const word of queryWords) {
          const maxCost = word.length <= 3 ? 0 : (word.length <= 5 ? 1 : 2);
          const fuzzyResults = searchFuzzy(word, maxCost);
          
          let wordMatchedGames = new Set();
          for (const res of fuzzyResults) {
            for (const gid of res.games) {
              wordMatchedGames.add(gid);
            }
          }
          
          for (const gid of wordMatchedGames) {
            gameScores[gid] = (gameScores[gid] || 0) + 1;
          }
        }
        
        for (const [gid, score] of Object.entries(gameScores)) {
          if (score === queryWords.length) {
            this.matchedGameIds.add(gid);
          }
        }
        
        for (const g of (window.GAMES_CATALOG || [])) {
           const text = (g.title + " " + (g.genre || '')).toLowerCase();
           if (text.includes(q)) {
             this.matchedGameIds.add(g.id);
           }
        }
      }
      
      return this.matchedGameIds.has(game.id);
    }
  };
})();

// Auto-initialize if GAMES_CATALOG is available
if (typeof window !== 'undefined' && window.GAMES_CATALOG) {
  window.LegendSearch.init(window.GAMES_CATALOG);
}
