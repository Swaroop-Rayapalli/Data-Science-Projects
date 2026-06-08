// CineSuggest Main JavaScript logic

// Application State
const state = {
    movies: [],
    selectedMovie: null,
    recommendationCount: 6,
    tmdbApiKey: null,
    highlightedIndex: -1
};

// DOM Elements
const elements = {
    searchInput: document.getElementById('movie-search-input'),
    searchContainer: document.getElementById('search-container'),
    clearSearchBtn: document.getElementById('btn-clear-search'),
    suggestionsList: document.getElementById('suggestions-list'),
    btnGetRecs: document.getElementById('btn-get-recommendations'),
    btnSettings: document.getElementById('btn-settings'),
    btnCloseSettings: document.getElementById('btn-close-settings'),
    btnSaveSettings: document.getElementById('btn-save-settings'),
    btnClearSettings: document.getElementById('btn-clear-settings'),
    modalSettings: document.getElementById('modal-settings'),
    tmdbKeyInput: document.getElementById('tmdb-key-input'),
    tmdbStatus: document.getElementById('tmdb-status'),
    loader: document.getElementById('loader'),
    resultsSection: document.getElementById('results-section'),
    resultsCountBadge: document.getElementById('results-count-badge'),
    recommendationsGrid: document.getElementById('recommendations-grid'),
    selectedSpotlight: document.getElementById('selected-spotlight'),
    statTotalMovies: document.getElementById('stat-total-movies'),
    genreChart: document.getElementById('genre-chart')
};

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    loadSettings();
    fetchMoviesList();
    fetchSystemStats();
    setupEventListeners();
});

// Load Config from LocalStorage
function loadSettings() {
    const savedKey = localStorage.getItem('tmdb_api_key');
    if (savedKey) {
        state.tmdbApiKey = savedKey;
        elements.tmdbKeyInput.value = savedKey;
        updateTMDBStatus(true);
    } else {
        state.tmdbApiKey = null;
        updateTMDBStatus(false);
    }
}

// Update TMDB Connection Indicator
function updateTMDBStatus(isConnected) {
    if (isConnected) {
        elements.tmdbStatus.innerHTML = `<span class="status-indicator online"></span> TMDB API Connected (High-Quality Posters Active)`;
    } else {
        elements.tmdbStatus.innerHTML = `<span class="status-indicator offline"></span> No TMDB API Key (Using Dynamic Cover Fallback)`;
    }
}

// Fetch Full Movies Database List for Autocomplete
async function fetchMoviesList() {
    try {
        const response = await fetch('/api/movies');
        if (!response.ok) throw new Error('Failed to load movie index');
        
        state.movies = await response.json();
        
        // Enable Search Input
        elements.searchInput.disabled = false;
        elements.searchInput.placeholder = "Search movies (e.g. Toy Story, Inception, Matrix...)";
        console.log(`Loaded ${state.movies.length} movies for autocomplete.`);
    } catch (error) {
        console.error('Error fetching movies:', error);
        elements.searchInput.placeholder = "Error loading movies. Please refresh.";
    }
}

// Fetch stats and render dashboard + charts
async function fetchSystemStats() {
    try {
        const response = await fetch('/api/stats');
        if (!response.ok) throw new Error('Failed to fetch statistics');
        
        const stats = await response.json();
        
        // Render Stats
        elements.statTotalMovies.textContent = stats.total_movies.toLocaleString();
        
        // Render Genre Chart
        renderGenreDistributionChart(stats.top_genres);
    } catch (error) {
        console.error('Error loading stats:', error);
        elements.genreChart.innerHTML = `<div class="chart-loading">Failed to load statistics.</div>`;
    }
}

// Render dynamic genre distribution bar chart
function renderGenreDistributionChart(genres) {
    if (!genres || genres.length === 0) return;
    
    elements.genreChart.innerHTML = '';
    const maxCount = Math.max(...genres.map(g => g.count));
    
    genres.forEach(g => {
        const percentage = (g.count / maxCount) * 100;
        
        const chartRow = document.createElement('div');
        chartRow.className = 'chart-row';
        chartRow.innerHTML = `
            <div class="chart-genre-name">${g.genre}</div>
            <div class="chart-bar-wrapper">
                <div class="chart-bar" style="width: 0%;"></div>
            </div>
            <div class="chart-value">${g.count.toLocaleString()}</div>
        `;
        
        elements.genreChart.appendChild(chartRow);
        
        // Trigger CSS animation with a slight timeout
        setTimeout(() => {
            chartRow.querySelector('.chart-bar').style.width = `${percentage}%`;
        }, 100);
    });
}

// Set up UI Event Listeners
function setupEventListeners() {
    // Autocomplete Input
    elements.searchInput.addEventListener('input', handleSearchInput);
    elements.searchInput.addEventListener('keydown', handleSearchKeyboard);
    
    // Clear button
    elements.clearSearchBtn.addEventListener('click', clearSearch);
    
    // Close suggestions list on clicking outside
    document.addEventListener('click', (e) => {
        if (!elements.searchContainer.contains(e.target)) {
            hideSuggestions();
        }
    });

    // Count selection
    const countBtns = document.querySelectorAll('.count-btn');
    countBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            countBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            state.recommendationCount = parseInt(btn.dataset.count);
        });
    });

    // Fetch recommendation actions
    elements.btnGetRecs.addEventListener('click', getRecommendations);

    // Settings Modal
    elements.btnSettings.addEventListener('click', () => {
        elements.modalSettings.classList.add('active');
    });
    
    elements.btnCloseSettings.addEventListener('click', () => {
        elements.modalSettings.classList.remove('active');
    });
    
    elements.modalSettings.addEventListener('click', (e) => {
        if (e.target === elements.modalSettings) {
            elements.modalSettings.classList.remove('active');
        }
    });

    elements.btnSaveSettings.addEventListener('click', () => {
        const key = elements.tmdbKeyInput.value.trim();
        if (key) {
            localStorage.setItem('tmdb_api_key', key);
            state.tmdbApiKey = key;
            updateTMDBStatus(true);
        } else {
            localStorage.removeItem('tmdb_api_key');
            state.tmdbApiKey = null;
            updateTMDBStatus(false);
        }
        elements.modalSettings.classList.remove('active');
        
        // If results are currently showing, reload posters
        if (elements.resultsSection.style.display !== 'none') {
            reloadAllPosters();
        }
    });

    elements.btnClearSettings.addEventListener('click', () => {
        elements.tmdbKeyInput.value = '';
        localStorage.removeItem('tmdb_api_key');
        state.tmdbApiKey = null;
        updateTMDBStatus(false);
        elements.modalSettings.classList.remove('active');
        
        // If results are currently showing, reload posters
        if (elements.resultsSection.style.display !== 'none') {
            reloadAllPosters();
        }
    });
}

// Clean movie titles (strip years like "(1995)" to improve TMDB search hits)
function cleanMovieTitle(title) {
    // Strips trailing years like "(1995)" or "(2004)"
    return title.replace(/\s*\(\d{4}\)/g, '').trim();
}

// Extract Movie Initial and Title for fallbacks
function getFallbackMetadata(title) {
    const cleaned = cleanMovieTitle(title);
    const words = cleaned.split(' ');
    let initials = cleaned.charAt(0);
    if (words.length > 1) {
        initials += words[1].charAt(0);
    }
    return {
        initials: initials.toUpperCase(),
        shortTitle: cleaned
    };
}

// Autocomplete filter matching logic
function handleSearchInput() {
    const query = elements.searchInput.value.trim().toLowerCase();
    
    if (!query) {
        clearSearch();
        return;
    }
    
    elements.clearSearchBtn.style.display = 'flex';
    state.selectedMovie = null; // Reset selection until clicked
    
    // Perform lookup
    const matches = [];
    for (let i = 0; i < state.movies.length; i++) {
        const m = state.movies[i];
        if (m.title.toLowerCase().includes(query)) {
            matches.push(m);
        }
        if (matches.length >= 8) break; // Limit suggestions
    }
    
    renderSuggestions(matches);
}

// Keyboard Navigation inside Autocomplete suggestions
function handleSearchKeyboard(e) {
    const items = elements.suggestionsList.querySelectorAll('.suggestion-item');
    if (items.length === 0) return;
    
    if (e.key === 'ArrowDown') {
        e.preventDefault();
        state.highlightedIndex = (state.highlightedIndex + 1) % items.length;
        updateHighlightedSuggestion(items);
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        state.highlightedIndex = (state.highlightedIndex - 1 + items.length) % items.length;
        updateHighlightedSuggestion(items);
    } else if (e.key === 'Enter') {
        e.preventDefault();
        if (state.highlightedIndex >= 0 && state.highlightedIndex < items.length) {
            items[state.highlightedIndex].click();
        } else if (items.length > 0) {
            items[0].click();
        }
    } else if (e.key === 'Escape') {
        hideSuggestions();
    }
}

function updateHighlightedSuggestion(items) {
    items.forEach((item, index) => {
        if (index === state.highlightedIndex) {
            item.classList.add('highlighted');
            item.scrollIntoView({ block: 'nearest' });
        } else {
            item.classList.remove('highlighted');
        }
    });
}

function renderSuggestions(matches) {
    elements.suggestionsList.innerHTML = '';
    state.highlightedIndex = -1;
    
    if (matches.length === 0) {
        elements.suggestionsList.innerHTML = `
            <div class="suggestion-item" style="cursor: default; pointer-events: none;">
                <span class="suggestion-title">No movies found</span>
                <span class="suggestion-genres">Try matching another spelling</span>
            </div>
        `;
        elements.suggestionsList.style.display = 'block';
        return;
    }
    
    matches.forEach(movie => {
        const item = document.createElement('div');
        item.className = 'suggestion-item';
        item.innerHTML = `
            <span class="suggestion-title">${movie.title}</span>
            <span class="suggestion-genres">${movie.genres.replace(/\|/g, ' &bull; ')}</span>
        `;
        
        item.addEventListener('click', () => {
            elements.searchInput.value = movie.title;
            state.selectedMovie = movie;
            hideSuggestions();
        });
        
        elements.suggestionsList.appendChild(item);
    });
    
    elements.suggestionsList.style.display = 'block';
}

function hideSuggestions() {
    elements.suggestionsList.style.display = 'none';
    elements.suggestionsList.innerHTML = '';
    state.highlightedIndex = -1;
}

function clearSearch() {
    elements.searchInput.value = '';
    elements.clearSearchBtn.style.display = 'none';
    state.selectedMovie = null;
    hideSuggestions();
}

// Core recommendations query function
async function getRecommendations() {
    const queryTitle = elements.searchInput.value.trim();
    
    if (!queryTitle) {
        alert('Please select or type a movie title first!');
        return;
    }
    
    // If the user typed something but did not select from autocomplete, look up closest match
    let requestPayload = {};
    if (state.selectedMovie && state.selectedMovie.title === queryTitle) {
        requestPayload = { index: state.selectedMovie.index, count: state.recommendationCount };
    } else {
        requestPayload = { title: queryTitle, count: state.recommendationCount };
    }
    
    hideSuggestions();
    showLoader(true);
    
    try {
        const response = await fetch('/api/recommend', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(requestPayload)
        });
        
        if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.error || 'Failed to fetch recommendations');
        }
        
        const result = await response.json();
        
        // Update selection state in case search input was partial
        state.selectedMovie = result.selected;
        elements.searchInput.value = result.selected.title;
        
        renderResults(result);
    } catch (error) {
        alert(error.message);
        console.error(error);
        showLoader(false);
    }
}

function showLoader(isLoading) {
    if (isLoading) {
        elements.loader.style.display = 'flex';
        elements.resultsSection.style.display = 'none';
    } else {
        elements.loader.style.display = 'none';
    }
}

// Render recommendations and spotlight card
function renderResults(data) {
    showLoader(false);
    elements.resultsSection.style.display = 'block';
    
    // Update count badge
    elements.resultsCountBadge.textContent = `${data.recommendations.length} Matches Found`;
    
    // Render Selected Spotlight Card
    elements.selectedSpotlight.innerHTML = `
        <div class="spotlight-info">
            <span class="spotlight-label">Now Showing Matches For</span>
            <h3 class="spotlight-title">${data.selected.title}</h3>
            <span class="spotlight-genres">${data.selected.genres.replace(/\|/g, ' &bull; ')}</span>
        </div>
        <button class="secondary-btn" id="btn-re-search" style="display: none;">Reset Search</button>
    `;
    
    // Render recommendations grid
    elements.recommendationsGrid.innerHTML = '';
    
    data.recommendations.forEach(movie => {
        const card = document.createElement('div');
        card.className = 'glass-card movie-card';
        
        // Setup card content
        const matchPercentage = Math.round(movie.similarity * 100);
        const genresList = movie.genres.split('|').slice(0, 3); // Max 3 badges
        const fallback = getFallbackMetadata(movie.title);
        
        // We set up a container with a poster wrapper and details
        // The image source will be resolved asynchronously
        card.innerHTML = `
            <span class="match-score-badge">${matchPercentage}% Match</span>
            <div class="poster-wrapper" id="poster-container-${movie.movieId}">
                <!-- Fallback cover first -->
                <div class="poster-fallback">
                    <span class="fallback-decor"></span>
                    <span class="fallback-initials">${fallback.initials}</span>
                    <div class="fallback-details">
                        <span class="fallback-genres">${movie.genres.split('|')[0] || ''}</span>
                        <h4 class="fallback-title">${fallback.shortTitle}</h4>
                    </div>
                </div>
            </div>
            <div class="card-details">
                <div class="card-title-row">
                    <h4 class="card-title" title="${movie.title}">${movie.title}</h4>
                    <div class="card-genres">
                        ${genresList.map(g => `<span class="genre-tag">${g}</span>`).join('')}
                    </div>
                </div>
                <div class="card-actions">
                    <span class="action-text">
                        Explore Matches 
                        <svg class="action-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
                    </span>
                </div>
            </div>
        `;
        
        // Add click listener: clicking on a recommended movie selects it and re-runs recommendation!
        card.addEventListener('click', () => {
            state.selectedMovie = {
                index: movie.index,
                movieId: movie.movieId,
                title: movie.title,
                genres: movie.genres
            };
            elements.searchInput.value = movie.title;
            getRecommendations();
            window.scrollTo({ top: elements.searchInput.offsetTop - 100, behavior: 'smooth' });
        });
        
        elements.recommendationsGrid.appendChild(card);
        
        // Query TMDB asynchronously for the poster
        loadMoviePoster(movie.title, movie.movieId);
    });
}

// Fetch poster image from TMDB or display fallback
async function loadMoviePoster(movieTitle, movieId) {
    const container = document.getElementById(`poster-container-${movieId}`);
    if (!container) return;
    
    if (!state.tmdbApiKey) {
        // No key saved: Keep fallback
        return;
    }
    
    try {
        const cleanedQuery = cleanMovieTitle(movieTitle);
        const tmdbUrl = `https://api.themoviedb.org/3/search/movie?api_key=${state.tmdbApiKey}&query=${encodeURIComponent(cleanedQuery)}`;
        
        const response = await fetch(tmdbUrl);
        if (!response.ok) throw new Error('TMDB request failed');
        
        const searchData = await response.json();
        if (searchData.results && searchData.results.length > 0 && searchData.results[0].poster_path) {
            const posterPath = searchData.results[0].poster_path;
            const posterUrl = `https://image.tmdb.org/t/p/w500${posterPath}`;
            
            // Create image element and load it
            const img = document.createElement('img');
            img.src = posterUrl;
            img.alt = movieTitle;
            img.className = 'poster-image';
            
            img.onload = () => {
                container.innerHTML = '';
                container.appendChild(img);
            };
        }
    } catch (e) {
        console.warn(`Could not load poster for ${movieTitle} from TMDB:`, e);
    }
}

// Reload posters across all showing recommendations (e.g. after TMDB Key change)
function reloadAllPosters() {
    const cards = elements.recommendationsGrid.querySelectorAll('.movie-card');
    if (cards.length === 0) return;
    
    // We scrape currently showing recommendations and query posters
    // This is simple since we can check container ids
    const posterWrappers = elements.recommendationsGrid.querySelectorAll('.poster-wrapper');
    posterWrappers.forEach(wrapper => {
        const id = wrapper.id.replace('poster-container-', '');
        const title = wrapper.closest('.movie-card').querySelector('.card-title').textContent;
        
        // Reset to loading state/fallback cover before loading
        const fallback = getFallbackMetadata(title);
        const genresText = wrapper.closest('.movie-card').querySelector('.genre-tag')?.textContent || '';
        
        wrapper.innerHTML = `
            <div class="poster-fallback">
                <span class="fallback-decor"></span>
                <span class="fallback-initials">${fallback.initials}</span>
                <div class="fallback-details">
                    <span class="fallback-genres">${genresText}</span>
                    <h4 class="fallback-title">${fallback.shortTitle}</h4>
                </div>
            </div>
        `;
        
        loadMoviePoster(title, parseInt(id));
    });
}
