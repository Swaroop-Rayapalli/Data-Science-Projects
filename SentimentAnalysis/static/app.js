// SentiMind Front-End Logic

document.addEventListener('DOMContentLoaded', () => {
    // State Variables
    let currentTheme = localStorage.getItem('theme') || 'dark';
    let localHistory = JSON.parse(localStorage.getItem('sentiment_history')) || [];
    let doughnutChart = null;
    let selectedFile = null;
    let batchData = null; // Holds processed batch predictions for CSV export

    // Cache DOM Elements
    const body = document.body;
    const themeToggle = document.getElementById('theme-toggle');
    const navButtons = document.querySelectorAll('.nav-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    const pageTitle = document.getElementById('page-title');
    const pageDesc = document.getElementById('page-desc');

    // Sidebar status fields
    const sbModelType = document.getElementById('sb-model-type');
    const sbVocabSize = document.getElementById('sb-vocab-size');

    // Tab 1: Single Analysis Elements
    const textInput = document.getElementById('text-input');
    const charCount = document.getElementById('char-count');
    const analyzeBtn = document.getElementById('analyze-btn');
    const analyzeSpinner = document.getElementById('analyze-spinner');
    const resultsPlaceholder = document.getElementById('results-placeholder');
    const resultsContainer = document.getElementById('results-container');
    const sentimentBadge = document.getElementById('sentiment-badge');
    const sentimentIcon = document.getElementById('sentiment-icon');
    const sentimentText = document.getElementById('sentiment-text');
    const confidencePct = document.getElementById('confidence-percentage');
    const probPosVal = document.getElementById('prob-pos-val');
    const probPosBar = document.getElementById('prob-pos-bar');
    const probNegVal = document.getElementById('prob-neg-val');
    const probNegBar = document.getElementById('prob-neg-bar');
    const highlightedText = document.getElementById('highlighted-text');
    const historyList = document.getElementById('history-list');
    const clearHistoryBtn = document.getElementById('clear-history-btn');
    const exampleChips = document.querySelectorAll('.example-chip');

    // Tab 2: Batch Analysis Elements
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('file-input');
    const fileInfoContainer = document.getElementById('file-info-container');
    const selectedFileName = document.getElementById('selected-file-name');
    const removeFileBtn = document.getElementById('remove-file-btn');
    const processBatchBtn = document.getElementById('process-batch-btn');
    const batchMetricPos = document.getElementById('batch-metric-pos');
    const batchMetricPosPct = document.getElementById('batch-metric-pos-pct');
    const batchMetricNeg = document.getElementById('batch-metric-neg');
    const batchMetricNegPct = document.getElementById('batch-metric-neg-pct');
    const batchMetricConf = document.getElementById('batch-metric-conf');
    const batchMetricTotal = document.getElementById('batch-metric-total');
    const downloadResultsBtn = document.getElementById('download-results-btn');
    const batchResultsTable = document.getElementById('batch-results-table').querySelector('tbody');

    // Tab 3: Model Insights Elements
    const insightModelType = document.getElementById('insight-model-type');
    const insightVectorizerType = document.getElementById('insight-vectorizer-type');
    const insightVocabSize = document.getElementById('insight-vocab-size');
    const vocabSearchInput = document.getElementById('vocab-search-input');
    const vocabSearchBtn = document.getElementById('vocab-search-btn');
    const vocabSearchResult = document.getElementById('vocab-search-result');
    const topPositiveList = document.getElementById('top-positive-list');
    const topNegativeList = document.getElementById('top-negative-list');

    // -------------------------------------------------------------
    // 1. Initialization & Theme & Navigation
    // -------------------------------------------------------------
    
    // Set theme
    if (currentTheme === 'light') {
        body.classList.add('light-theme');
        themeToggle.innerHTML = '<i class="fa-solid fa-sun"></i>';
    } else {
        themeToggle.innerHTML = '<i class="fa-solid fa-moon"></i>';
    }

    // Toggle theme
    themeToggle.addEventListener('click', () => {
        if (body.classList.contains('light-theme')) {
            body.classList.remove('light-theme');
            localStorage.setItem('theme', 'dark');
            themeToggle.innerHTML = '<i class="fa-solid fa-moon"></i>';
        } else {
            body.classList.add('light-theme');
            localStorage.setItem('theme', 'light');
            themeToggle.innerHTML = '<i class="fa-solid fa-sun"></i>';
        }
    });

    // Navigation Tab Switching
    navButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.getAttribute('data-tab');
            
            // Toggle buttons
            navButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            // Toggle contents
            tabContents.forEach(content => {
                if (content.id === tabId) {
                    content.classList.add('active');
                } else {
                    content.classList.remove('active');
                }
            });

            // Update top bar text based on tab
            updatePageHeader(tabId);
        });
    });

    function updatePageHeader(tabId) {
        if (tabId === 'single-analysis-tab') {
            pageTitle.innerText = "Sentiment Predictor";
            pageDesc.innerText = "Enter raw text to see real-time classification and word importance mapping.";
        } else if (tabId === 'batch-analysis-tab') {
            pageTitle.innerText = "Batch Dataset Analytics";
            pageDesc.innerText = "Upload large text datasets to classify sentiments in bulk and visualize aggregations.";
        } else if (tabId === 'model-insights-tab') {
            pageTitle.innerText = "Model & Vocab Insights";
            pageDesc.innerText = "Investigate feature weights and search vocabulary definitions under the hood.";
        }
    }

    // Load Model Metadata
    async function loadModelStats() {
        try {
            const response = await fetch('/api/model_info');
            if (!response.ok) throw new Error("Failed to load model info");
            const data = await response.json();

            // Populate Sidebar
            sbModelType.innerText = data.model_type;
            sbVocabSize.innerText = `${data.vocabulary_size.toLocaleString()} words`;

            // Populate Specifications Tab
            insightModelType.innerText = data.model_type;
            insightVectorizerType.innerText = data.vectorizer_type;
            insightVocabSize.innerText = `${data.vocabulary_size.toLocaleString()} terms`;

            // Render top signals
            renderWordSignals(topPositiveList, data.top_positive, 'positive');
            renderWordSignals(topNegativeList, data.top_negative, 'negative');

        } catch (error) {
            console.error("Error fetching model statistics:", error);
        }
    }

    function renderWordSignals(container, wordsList, type) {
        if (!wordsList || wordsList.length === 0) {
            container.innerHTML = `<div class="loading-words-placeholder">No signals loaded.</div>`;
            return;
        }

        const listClass = type === 'positive' ? 'text-success' : 'text-danger';
        const icon = type === 'positive' ? '+' : '';

        container.innerHTML = wordsList.map((item, index) => `
            <div class="word-row">
                <span class="word-cell">#${index + 1} <strong style="margin-left: 10px; color: var(--text-main); font-weight: 600;">${escapeHTML(item.word)}</strong></span>
                <span class="weight-cell ${listClass}">${icon}${item.weight.toFixed(3)}</span>
            </div>
        `).join('');
    }

    // Run Startup loads
    loadModelStats();
    renderHistory();

    // -------------------------------------------------------------
    // 2. Tab 1: Single Prediction
    // -------------------------------------------------------------

    // Text character counter
    textInput.addEventListener('input', () => {
        charCount.innerText = textInput.value.length;
    });

    // Example Chips
    exampleChips.forEach(chip => {
        chip.addEventListener('click', () => {
            textInput.value = chip.getAttribute('data-text');
            charCount.innerText = textInput.value.length;
            analyzeSentiment();
        });
    });

    // Click prediction
    analyzeBtn.addEventListener('click', () => {
        analyzeSentiment();
    });

    // Helper: HTML escaper
    function escapeHTML(str) {
        return str.replace(/&/g, '&amp;')
                  .replace(/</g, '&lt;')
                  .replace(/>/g, '&gt;')
                  .replace(/"/g, '&quot;')
                  .replace(/'/g, '&#039;');
    }

    // Build the highlighted explanation HTML
    function buildHighlightedHTML(text, weights) {
        if (!text.trim()) return '';
        
        // Tokenize using regex to separate words and non-words
        const tokens = text.split(/(\b\w+\b)/g);
        
        return tokens.map((token, index) => {
            // Even indexes are spaces/punctuation, odd are words
            const isWord = index % 2 === 1;
            if (!isWord) {
                return escapeHTML(token);
            }
            
            const lowerWord = token.toLowerCase();
            if (lowerWord in weights) {
                const weight = weights[lowerWord];
                let category = 'neutral';
                
                if (weight > 2.0) category = 'pos-strong';
                else if (weight > 0.5) category = 'pos-medium';
                else if (weight > 0.05) category = 'pos-weak';
                else if (weight < -2.0) category = 'neg-strong';
                else if (weight < -0.5) category = 'neg-medium';
                else if (weight < -0.05) category = 'neg-weak';
                
                if (category !== 'neutral') {
                    const sign = weight > 0 ? '+' : '';
                    return `<span class="word-highlight ${category}" title="Influence: ${sign}${weight.toFixed(2)}">${escapeHTML(token)}</span>`;
                }
            }
            return escapeHTML(token);
        }).join('');
    }

    // Call prediction endpoint
    async function analyzeSentiment() {
        const text = textInput.value.trim();
        if (!text) return;

        // Visual states
        analyzeSpinner.style.display = 'inline-block';
        analyzeBtn.disabled = true;

        try {
            const response = await fetch('/api/predict', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text })
            });

            if (!response.ok) throw new Error("Prediction API error");

            const data = await response.json();

            // Populate Results Panel
            resultsPlaceholder.style.display = 'none';
            resultsContainer.style.display = 'block';

            // Sentiment classification styling
            sentimentBadge.className = 'sentiment-label-badge';
            if (data.prediction === 1) {
                sentimentBadge.classList.add('positive');
                sentimentIcon.className = 'fa-solid fa-face-smile';
                sentimentText.innerText = 'POSITIVE';
            } else {
                sentimentBadge.classList.add('negative');
                sentimentIcon.className = 'fa-solid fa-face-frown';
                sentimentText.innerText = 'NEGATIVE';
            }

            // Confidence display
            confidencePct.innerText = `${(data.confidence * 100).toFixed(1)}%`;

            // Prob bars
            const posPct = data.probabilities.Positive * 100;
            const negPct = data.probabilities.Negative * 100;

            probPosVal.innerText = `${posPct.toFixed(1)}%`;
            probPosBar.style.width = `${posPct}%`;
            probNegVal.innerText = `${negPct.toFixed(1)}%`;
            probNegBar.style.width = `${negPct}%`;

            // Highlight word impact
            highlightedText.innerHTML = buildHighlightedHTML(data.text, data.weights);

            // Add to history
            addToHistory({
                text: data.text,
                label: data.label,
                confidence: data.confidence,
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            });

        } catch (error) {
            console.error("Error in single prediction:", error);
            alert("Error running sentiment prediction. Please try again.");
        } finally {
            analyzeSpinner.style.display = 'none';
            analyzeBtn.disabled = false;
        }
    }

    // History LocalStorage handlers
    function addToHistory(item) {
        // Prevent duplicate consecutive entries
        if (localHistory.length > 0 && localHistory[0].text === item.text) return;

        localHistory.unshift(item);
        // Cap history at 5 items
        if (localHistory.length > 5) localHistory.pop();

        localStorage.setItem('sentiment_history', JSON.stringify(localHistory));
        renderHistory();
    }

    function renderHistory() {
        if (localHistory.length === 0) {
            historyList.innerHTML = `<div class="no-history-text">No previous analyses in this session. Your results will appear here.</div>`;
            return;
        }

        historyList.innerHTML = localHistory.map((item, idx) => `
            <div class="history-item" data-index="${idx}">
                <span class="history-text">${escapeHTML(item.text)}</span>
                <div class="history-meta">
                    <span class="history-badge ${item.label === 'Positive' ? 'pos' : 'neg'}">${item.label}</span>
                    <span class="history-conf">${(item.confidence * 100).toFixed(0)}% confidence</span>
                </div>
            </div>
        `).join('');

        // Add history click listeners
        document.querySelectorAll('.history-item').forEach(el => {
            el.addEventListener('click', () => {
                const idx = el.getAttribute('data-index');
                const historyObj = localHistory[idx];
                textInput.value = historyObj.text;
                charCount.innerText = textInput.value.length;
                analyzeSentiment();
            });
        });
    }

    clearHistoryBtn.addEventListener('click', () => {
        localHistory = [];
        localStorage.removeItem('sentiment_history');
        renderHistory();
    });

    // -------------------------------------------------------------
    // 3. Tab 2: Batch Prediction
    // -------------------------------------------------------------

    // Drag-and-drop actions
    ['dragenter', 'dragover'].forEach(eventName => {
        dropzone.addEventListener(eventName, (e) => {
            e.preventDefault();
            dropzone.classList.add('dragover');
        }, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropzone.addEventListener(eventName, (e) => {
            e.preventDefault();
            dropzone.classList.remove('dragover');
        }, false);
    });

    dropzone.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        const files = dt.files;
        if (files.length > 0) {
            handleFileSelect(files[0]);
        }
    });

    dropzone.addEventListener('click', () => {
        fileInput.click();
    });

    fileInput.addEventListener('change', () => {
        if (fileInput.files.length > 0) {
            handleFileSelect(fileInput.files[0]);
        }
    });

    function handleFileSelect(file) {
        const ext = file.name.split('.').pop().toLowerCase();
        if (ext !== 'csv' && ext !== 'txt') {
            alert("Format unsupported. Please select a .CSV or .TXT file.");
            return;
        }

        selectedFile = file;
        selectedFileName.innerText = file.name;
        dropzone.style.display = 'none';
        fileInfoContainer.style.display = 'flex';
    }

    removeFileBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        resetBatchForm();
    });

    function resetBatchForm() {
        selectedFile = null;
        fileInput.value = '';
        dropzone.style.display = 'flex';
        fileInfoContainer.style.display = 'none';
    }

    processBatchBtn.addEventListener('click', async () => {
        if (!selectedFile) return;

        processBatchBtn.disabled = true;
        processBatchBtn.innerHTML = `<span class="spinner" style="margin-right: 10px;"></span>Processing dataset...`;

        const formData = new FormData();
        formData.append('file', selectedFile);

        try {
            const response = await fetch('/api/predict_batch', {
                method: 'POST',
                body: formData
            });

            if (!response.ok) {
                const errData = await response.json();
                throw new Error(errData.error || "Failed to process batch");
            }

            const data = await response.json();
            batchData = data; // Cache data for exporting

            // Populate dashboard metrics
            const posPct = data.total > 0 ? (data.positive / data.total * 100) : 0;
            const negPct = data.total > 0 ? (data.negative / data.total * 100) : 0;

            batchMetricPos.innerText = data.positive.toLocaleString();
            batchMetricPosPct.innerText = `${posPct.toFixed(1)}% of total`;
            batchMetricNeg.innerText = data.negative.toLocaleString();
            batchMetricNegPct.innerText = `${negPct.toFixed(1)}% of total`;
            batchMetricConf.innerText = `${(data.average_confidence * 100).toFixed(1)}%`;
            batchMetricTotal.innerText = `${data.total.toLocaleString()} entries analyzed`;

            // Draw Charts
            renderDoughnutChart(data.positive, data.negative);

            // Populate Table
            renderBatchTable(data.results);

            // Enable Download Button
            downloadResultsBtn.removeAttribute('disabled');

        } catch (error) {
            console.error("Batch processing error:", error);
            alert(`Error: ${error.message}`);
        } finally {
            processBatchBtn.disabled = false;
            processBatchBtn.innerHTML = `<i class="fa-solid fa-circle-play"></i> Process File`;
        }
    });

    function renderDoughnutChart(posCount, negCount) {
        const ctx = document.getElementById('sentiment-doughnut-chart').getContext('2d');
        
        if (doughnutChart) {
            doughnutChart.destroy();
        }

        // Detect colors based on theme
        const isLight = body.classList.contains('light-theme');
        const textCol = isLight ? '#0f172a' : '#f8fafc';
        
        doughnutChart = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: ['Positive', 'Negative'],
                datasets: [{
                    data: [posCount, negCount],
                    backgroundColor: ['#10b981', '#f43f5e'],
                    borderColor: isLight ? '#ffffff' : '#0f172a',
                    borderWidth: 2,
                    hoverOffset: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: {
                            color: textCol,
                            font: { family: 'Inter', size: 12 }
                        }
                    }
                },
                cutout: '70%'
            }
        });
    }

    function renderBatchTable(results) {
        if (!results || results.length === 0) {
            batchResultsTable.innerHTML = `<tr><td colspan="4" class="table-placeholder">No results found in file.</td></tr>`;
            return;
        }

        batchResultsTable.innerHTML = results.map(row => `
            <tr>
                <td><strong>#${row.id}</strong></td>
                <td><span class="snippet" title="${escapeHTML(row.text)}">${escapeHTML(row.text)}</span></td>
                <td>
                    <span class="tbl-badge ${row.label === 'Positive' ? 'pos' : 'neg'}">
                        ${row.label}
                    </span>
                </td>
                <td>${(row.confidence * 100).toFixed(1)}%</td>
            </tr>
        `).join('');
    }

    // Export predictions to CSV
    downloadResultsBtn.addEventListener('click', () => {
        if (!batchData || !batchData.results) return;

        // Generate CSV string
        let csvContent = "data:text/csv;charset=utf-8,ID,Text Snippet,Sentiment,Confidence\n";
        
        batchData.results.forEach(row => {
            // Clean text row by replacing double quotes with single quotes to avoid CSV corruption
            const cleanedText = row.text.replace(/"/g, "'");
            csvContent += `${row.id},"${cleanedText}",${row.label},${(row.confidence * 100).toFixed(2)}%\n`;
        });

        // Trigger browser download download
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        
        const timestamp = new Date().toISOString().slice(0, 10);
        link.setAttribute("download", `sentimind_predictions_${timestamp}.csv`);
        document.body.appendChild(link);
        
        link.click();
        document.body.removeChild(link);
    });

    // -------------------------------------------------------------
    // 4. Tab 3: Model Insights
    // -------------------------------------------------------------

    // Vocabulary Search function
    vocabSearchBtn.addEventListener('click', () => {
        performVocabSearch();
    });

    vocabSearchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            performVocabSearch();
        }
    });

    async function performVocabSearch() {
        const query = vocabSearchInput.value.trim().toLowerCase();
        if (!query) return;

        try {
            const response = await fetch(`/api/vocab_search?word=${encodeURIComponent(query)}`);
            if (!response.ok) throw new Error("Search API error");

            const data = await response.json();
            
            vocabSearchResult.style.display = 'block';
            
            if (data.exists) {
                vocabSearchResult.className = 'search-result-box found';
                const sign = data.weight > 0 ? '+' : '';
                const sentColor = data.sentiment === 'Positive' ? 'text-success' : (data.sentiment === 'Negative' ? 'text-danger' : 'var(--text-main)');
                
                vocabSearchResult.innerHTML = `
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <span>Term: <strong style="font-size: 16px; color:var(--text-main); font-family:var(--font-heading);">${escapeHTML(data.word)}</strong></span>
                        <span class="tbl-badge ${data.sentiment === 'Positive' ? 'pos' : 'neg'}">${data.sentiment}</span>
                    </div>
                    <div style="margin-top: 10px; font-size: 13px; color:var(--text-muted);">
                        Weight Log Difference: <strong style="font-size:14px; font-family:var(--font-heading);" class="${sentColor}">${sign}${data.weight.toFixed(4)}</strong>
                    </div>
                `;
            } else {
                vocabSearchResult.className = 'search-result-box not-found';
                vocabSearchResult.innerHTML = `
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <span>Term: <strong style="font-size: 16px; color:var(--text-main); font-family:var(--font-heading);">${escapeHTML(data.word)}</strong></span>
                        <span class="tbl-badge" style="background-color:var(--neutral-bg); border:1px solid var(--neutral-border); color:var(--text-muted);">NOT FOUND</span>
                    </div>
                    <div style="margin-top: 10px; font-size: 13px; color:var(--text-muted);">
                        This word was not seen during the training phase. The model treats it as neutral (0.00).
                    </div>
                `;
            }
        } catch (error) {
            console.error("Vocabulary search error:", error);
        }
    }
});
