document.addEventListener('DOMContentLoaded', () => {
    // State management
    let batchData = null;
    let filteredTransactions = [];
    let currentPage = 1;
    const itemsPerPage = 10;
    let tableFilter = 'all';
    let searchQuery = '';

    // Chart instances
    let doughnutChart = null;
    let scatterChart = null;

    // DOM Elements
    const tabButtons = document.querySelectorAll('.menu-item');
    const tabContents = document.querySelectorAll('.tab-content');
    const pageTitle = document.getElementById('page-title');
    const pageSubtitle = document.getElementById('page-subtitle');
    const pcaContainer = document.getElementById('pca-sliders');
    const advancedTrigger = document.getElementById('toggle-advanced-features');
    const advancedCollapsible = document.querySelector('.advanced-collapsible');
    const simulatorForm = document.getElementById('simulator-form');
    const presetButtons = document.querySelectorAll('.btn-preset');
    
    // Result DOM Elements
    const resultPlaceholder = document.querySelector('.result-placeholder');
    const realResultDisplay = document.getElementById('real-result-display');
    const resultSuspicionValue = document.getElementById('result-suspicion-value');
    const resultGaugeFill = document.getElementById('result-gauge-fill');
    const verdictBanner = document.getElementById('verdict-banner');
    const verdictIcon = document.getElementById('verdict-icon');
    const verdictText = document.getElementById('verdict-text');
    const resultRawScore = document.getElementById('result-raw-score');
    const resultEngineEval = document.getElementById('result-engine-eval');
    const resultAmount = document.getElementById('result-amount');
    const resultTime = document.getElementById('result-time');
    
    // Batch Elements
    const dropZone = document.getElementById('csv-drop-zone');
    const fileInput = document.getElementById('csv-file-input');
    const batchLoader = document.getElementById('batch-loader');
    const batchDashboard = document.getElementById('batch-dashboard-view');
    const downloadSampleBtn = document.getElementById('btn-download-sample-csv');
    const loadDemoBtn = document.getElementById('btn-load-demo');
    
    // Stats Elements
    const statTotalCount = document.getElementById('stat-total-count');
    const statFraudCount = document.getElementById('stat-fraud-count');
    const statAnomalyRate = document.getElementById('stat-anomaly-rate');
    const statAvgFraudAmt = document.getElementById('stat-avg-fraud-amt');
    
    // Table Elements
    const tableBody = document.getElementById('table-body');
    const tableSearch = document.getElementById('table-search');
    const filterButtons = document.querySelectorAll('.btn-filter');
    const prevPageBtn = document.getElementById('prev-page');
    const nextPageBtn = document.getElementById('next-page');
    const paginationText = document.getElementById('pagination-text');
    
    // Notification Element
    const notificationArea = document.getElementById('notification-area');

    // 1. DYNAMIC PCA SLIDERS GENERATION
    // V1 to V28: standard ranges for credit card PCA are typically between -5.0 and +5.0.
    const numFeatures = 28;
    for (let i = 1; i <= numFeatures; i++) {
        const sliderGroup = document.createElement('div');
        sliderGroup.className = 'pca-slider-group';
        
        sliderGroup.innerHTML = `
            <div class="slider-header">
                <span>V${i}</span>
                <span class="slider-val" id="val-v${i}">0.00</span>
            </div>
            <input type="range" class="pca-slider" id="input-v${i}" min="-15" max="15" step="0.01" value="0">
        `;
        
        pcaContainer.appendChild(sliderGroup);
        
        // Add event listener to update value display dynamically
        const rangeInput = sliderGroup.querySelector('input');
        const valDisplay = sliderGroup.querySelector('.slider-val');
        rangeInput.addEventListener('input', (e) => {
            const val = parseFloat(e.target.value);
            valDisplay.textContent = val.toFixed(2);
            // Color feedback for sliders (highlighting non-zero indicators)
            if (Math.abs(val) > 2) {
                valDisplay.style.color = 'var(--color-danger)';
            } else if (Math.abs(val) > 0.8) {
                valDisplay.style.color = 'var(--color-warning)';
            } else {
                valDisplay.style.color = 'var(--text-secondary)';
            }
        });
    }

    // 2. TABS NAVIGATION
    const tabHeaders = {
        'simulator': { title: 'Transaction Simulator', subtitle: 'Test and evaluate individual transactions using machine learning.' },
        'batch': { title: 'Batch Transactions Dashboard', subtitle: 'Upload a CSV database to inspect bulk records and plot anomalous trends.' },
        'insights': { title: 'Model Architecture Insights', subtitle: 'Explore the isolation metrics, feature correlations, and baseline parameters.' }
    };

    tabButtons.forEach(button => {
        button.addEventListener('click', () => {
            const targetTab = button.dataset.tab;
            
            // Toggle active menu items
            tabButtons.forEach(btn => btn.classList.remove('active'));
            button.classList.add('active');
            
            // Toggle active content areas
            tabContents.forEach(content => {
                if (content.id === `tab-${targetTab}`) {
                    content.classList.add('active');
                } else {
                    content.classList.remove('active');
                }
            });

            // Update Header text
            if (tabHeaders[targetTab]) {
                pageTitle.textContent = tabHeaders[targetTab].title;
                pageSubtitle.textContent = tabHeaders[targetTab].subtitle;
            }
        });
    });

    // 3. ADVANCED COLLAPSIBLE ACCORDION
    advancedTrigger.addEventListener('click', () => {
        advancedCollapsible.classList.toggle('active');
    });

    // 4. TRANSACTION TEMPLATES / PRESETS
    // Presets values for V1-V28, Time, Amount
    const presets = {
        normal: {
            amount: 45.20,
            time: 34200,
            pca: { V1: 0.12, V2: -0.05, V3: 0.25, V4: -0.15, V5: 0.08, V6: -0.11, V7: 0.19, V8: -0.04, V9: 0.06, V10: -0.02, V11: -0.15, V12: 0.12, V13: -0.22, V14: 0.15, V15: 0.32, V16: -0.05, V17: 0.10, V18: -0.08, V19: 0.04, V20: -0.02, V21: -0.05, V22: -0.12, V23: -0.04, V24: 0.18, V25: 0.11, V26: -0.05, V27: 0.02, V28: 0.01 }
        },
        suspicious: {
            amount: 145.00,
            time: 98000,
            pca: { V1: -5.00, V2: 4.16, V3: -6.44, V4: 5.46, V5: -4.03, V6: -2.47, V7: -5.33, V8: 1.17, V9: -3.64, V10: -6.76, V11: 4.94, V12: -7.67, V13: 0.78, V14: -8.84, V15: -0.65, V16: -5.33, V17: -8.32, V18: -3.25, V19: 2.34, V20: 1.11, V21: 1.24, V22: -0.98, V23: -0.59, V24: -0.78, V25: 0.72, V26: 1.04, V27: 1.24, V28: 0.62 }
        },
        fraud: {
            amount: 1980.50,
            time: 122000,
            pca: { V1: -9.62, V2: 8.00, V3: -12.38, V4: 10.50, V5: -7.75, V6: -4.75, V7: -10.25, V8: 2.25, V9: -7.00, V10: -13.00, V11: 9.50, V12: -14.75, V13: 1.50, V14: -17.00, V15: -1.25, V16: -10.25, V17: -16.00, V18: -6.25, V19: 4.50, V20: 2.12, V21: 2.38, V22: -1.88, V23: -1.12, V24: -1.50, V25: 1.38, V26: 2.00, V27: 2.38, V28: 1.20 }
        },
        highval: {
            amount: 4500.00,
            time: 68400,
            pca: { V1: 1.25, V2: -0.40, V3: 0.95, V4: -0.35, V5: 0.60, V6: 0.45, V7: 0.30, V8: -0.15, V9: 0.40, V10: 0.22, V11: -0.25, V12: -0.10, V13: -0.15, V14: 0.18, V15: 0.50, V16: 0.25, V17: 0.15, V18: -0.05, V19: -0.15, V20: 0.12, V21: -0.05, V22: 0.10, V23: 0.08, V24: 0.25, V25: -0.10, V26: -0.15, V27: -0.02, V28: -0.01 }
        }
    };

    function applyPreset(presetName) {
        const preset = presets[presetName];
        if (!preset) return;
        
        // Update amount & time
        document.getElementById('input-amount').value = preset.amount.toFixed(2);
        document.getElementById('input-time').value = preset.time;
        
        // Update sliders
        for (let i = 1; i <= 28; i++) {
            const inputVal = preset.pca[`V${i}`] || 0.0;
            const slider = document.getElementById(`input-v${i}`);
            const valDisplay = document.getElementById(`val-v${i}`);
            
            if (slider && valDisplay) {
                slider.value = inputVal;
                valDisplay.textContent = inputVal.toFixed(2);
                
                // Color formatting
                if (Math.abs(inputVal) > 2) {
                    valDisplay.style.color = 'var(--color-danger)';
                } else if (Math.abs(inputVal) > 0.8) {
                    valDisplay.style.color = 'var(--color-warning)';
                } else {
                    valDisplay.style.color = 'var(--text-secondary)';
                }
            }
        }
    }

    presetButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            // Remove active from all
            presetButtons.forEach(p => p.classList.remove('active'));
            // Add to clicked
            btn.classList.add('active');
            
            const presetName = btn.dataset.preset;
            applyPreset(presetName);
            showToast(`Applied preset: ${btn.textContent.trim()}`, 'info');
        });
    });

    // Apply default normal preset at startup
    applyPreset('normal');

    // 5. SINGLE TRANSACTION SIMULATION FORM SUBMIT
    simulatorForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const amount = parseFloat(document.getElementById('input-amount').value);
        const time = parseFloat(document.getElementById('input-time').value);
        
        // Gather V1-V28
        const payload = {
            Amount: amount,
            Time: time
        };
        for (let i = 1; i <= 28; i++) {
            payload[`V${i}`] = parseFloat(document.getElementById(`input-v${i}`).value);
        }

        // Show loading state
        const submitBtn = document.getElementById('btn-predict-single');
        const originalBtnHtml = submitBtn.innerHTML;
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Processing...`;

        try {
            const response = await fetch('/api/predict_single', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!response.ok) throw new Error('API Request Failed');
            
            const result = await response.json();
            renderSingleResult(result);
            showToast('Transaction evaluation complete!', 'success');
        } catch (err) {
            console.error(err);
            showToast(`Error running engine: ${err.message}`, 'danger');
        } finally {
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalBtnHtml;
        }
    });

    function renderSingleResult(result) {
        // Switch display
        resultPlaceholder.classList.add('hidden');
        realResultDisplay.classList.remove('hidden');
        
        // Suspicion score percentage
        const suspicion = result.suspicion_score;
        resultSuspicionValue.textContent = `${suspicion.toFixed(1)}%`;
        
        // Anomaly score & evaluation text
        resultRawScore.textContent = result.decision_score.toFixed(4);
        resultEngineEval.textContent = result.is_anomaly ? 'Flagged Outlier' : 'Inlier';
        resultAmount.textContent = `$${parseFloat(result.inputs.Amount).toFixed(2)}`;
        resultTime.textContent = `${parseInt(result.inputs.Time).toLocaleString()}s`;
        
        // Set Gauge circumference offset
        // r=45, circumference = 2 * Math.PI * 45 = 282.743 (rounded to 283 in css)
        const circumference = 282.743;
        const offset = circumference - (circumference * suspicion / 100);
        resultGaugeFill.style.strokeDashoffset = offset;
        
        // Reset banner class
        verdictBanner.className = 'verdict-banner';
        
        // Update styling based on suspicion categories
        if (suspicion >= 65) {
            // High Risk Anomaly
            verdictBanner.classList.add('fraud');
            verdictIcon.className = 'fa-solid fa-circle-exclamation';
            verdictText.textContent = 'HIGH RISK FRAUD FLAGGED';
            resultGaugeFill.style.stroke = 'var(--color-danger)';
            resultGaugeFill.style.filter = 'drop-shadow(0 0 5px var(--color-danger))';
        } else if (suspicion >= 30) {
            // Suspicious
            verdictBanner.classList.add('suspicious');
            verdictIcon.className = 'fa-solid fa-triangle-exclamation';
            verdictText.textContent = 'SUSPICIOUS PATTERN';
            resultGaugeFill.style.stroke = 'var(--color-warning)';
            resultGaugeFill.style.filter = 'drop-shadow(0 0 5px var(--color-warning))';
        } else {
            // Safe
            verdictBanner.classList.add('safe');
            verdictIcon.className = 'fa-solid fa-circle-check';
            verdictText.textContent = 'SAFE TRANSACTION APPROVED';
            resultGaugeFill.style.stroke = 'var(--color-success)';
            resultGaugeFill.style.filter = 'drop-shadow(0 0 5px var(--color-success))';
        }
    }

    // 6. CSV BATCH UPLOAD HANDLERS
    // Setup file drag and drop area
    ['dragenter', 'dragover'].forEach(eventName => {
        dropZone.addEventListener(eventName, (e) => {
            e.preventDefault();
            dropZone.classList.add('dragover');
        }, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, (e) => {
            e.preventDefault();
            dropZone.classList.remove('dragover');
        }, false);
    });

    dropZone.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        const files = dt.files;
        if (files.length > 0) {
            handleBatchUpload(files[0]);
        }
    });

    dropZone.addEventListener('click', () => {
        fileInput.click();
    });

    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleBatchUpload(e.target.files[0]);
        }
    });

    // 6b. DEMO DATA LOADER
    loadDemoBtn.addEventListener('click', (e) => {
        e.stopPropagation(); // Stop trigger upload zone click
        
        const demoData = {
            summary: {
                total: 10,
                anomalies: 4,
                normal: 6,
                anomaly_rate: 40.0,
                average_amount: 1222.50,
                average_anomaly_amount: 1445.25,
                average_normal_amount: 1074.00,
                has_amount_column: true
            },
            transactions: [
                { row_index: 1, is_anomaly: false, decision_score: 0.3469, suspicion_score: 0.2, amount: 25.50, time: 100, meta_ID: "TX-98701" },
                { row_index: 2, is_anomaly: true, decision_score: -0.0610, suspicion_score: 81.1, amount: 1850.00, time: 540, meta_ID: "TX-98702" },
                { row_index: 3, is_anomaly: false, decision_score: 0.3469, suspicion_score: 0.2, amount: 85.00, time: 1200, meta_ID: "TX-98703" },
                { row_index: 4, is_anomaly: true, decision_score: 0.0350, suspicion_score: 43.3, amount: 145.00, time: 3600, meta_ID: "TX-98704" },
                { row_index: 5, is_anomaly: false, decision_score: 0.2598, suspicion_score: 1.0, amount: 3200.00, time: 8200, meta_ID: "TX-98705" },
                { row_index: 6, is_anomaly: false, decision_score: 0.3469, suspicion_score: 0.2, amount: 12.80, time: 12500, meta_ID: "TX-98706" },
                { row_index: 7, is_anomaly: false, decision_score: 0.3469, suspicion_score: 0.2, amount: 120.40, time: 24000, meta_ID: "TX-98707" },
                { row_index: 8, is_anomaly: true, decision_score: -0.0610, suspicion_score: 81.1, amount: 940.00, time: 38000, meta_ID: "TX-98708" },
                { row_index: 9, is_anomaly: false, decision_score: 0.3469, suspicion_score: 0.2, amount: 15.00, time: 42000, meta_ID: "TX-98709" },
                { row_index: 10, is_anomaly: true, decision_score: 0.0350, suspicion_score: 43.3, amount: 845.50, time: 51000, meta_ID: "TX-98710" }
            ],
            is_truncated: false
        };

        batchData = demoData;
        populateBatchDashboard(demoData);
        showToast('Demo dataset loaded successfully!', 'success');
    });

    async function handleBatchUpload(file) {
        if (!file.name.endsWith('.csv')) {
            showToast('Unsupported format! Please drop a CSV file.', 'danger');
            return;
        }

        // Reset views
        batchDashboard.classList.add('hidden');
        batchLoader.classList.remove('hidden');
        showToast(`Uploading and analyzing ${file.name}...`, 'info');

        const formData = new FormData();
        formData.append('file', file);

        try {
            const response = await fetch('/api/predict_batch', {
                method: 'POST',
                body: formData
            });

            if (!response.ok) {
                const errJson = await response.json();
                throw new Error(errJson.error || 'Server error during batch processing');
            }

            const data = await response.json();
            batchData = data;
            
            // Populate stats and dashboard view
            populateBatchDashboard(data);
            showToast(`Successfully analyzed ${data.summary.total} transactions!`, 'success');
        } catch (err) {
            console.error(err);
            showToast(`Batch processing failed: ${err.message}`, 'danger');
            batchDashboard.classList.add('hidden');
        } finally {
            batchLoader.classList.add('hidden');
        }
    }

    function populateBatchDashboard(data) {
        batchDashboard.classList.remove('hidden');
        
        // 1. Update Stats widgets
        statTotalCount.textContent = data.summary.total.toLocaleString();
        statFraudCount.textContent = data.summary.anomalies.toLocaleString();
        statAnomalyRate.textContent = `${data.summary.anomaly_rate}%`;
        
        if (data.summary.has_amount_column) {
            statAvgFraudAmt.textContent = `$${data.summary.average_anomaly_amount.toFixed(2)}`;
        } else {
            statAvgFraudAmt.textContent = 'N/A';
        }
        
        // 2. Initialize / Update Charts
        renderBatchCharts(data);
        
        // 3. Render Logs table
        filteredTransactions = [...data.transactions];
        currentPage = 1;
        applyTableFiltersAndSearch();
    }

    // 7. CHART.JS VISUAL RENDERING
    function renderBatchCharts(data) {
        const summary = data.summary;
        const transactions = data.transactions;
        
        // Doughnut Chart (Verdicts Distribution)
        const ctxDoughnut = document.getElementById('chart-verdicts').getContext('2d');
        if (doughnutChart) doughnutChart.destroy();
        
        doughnutChart = new Chart(ctxDoughnut, {
            type: 'doughnut',
            data: {
                labels: ['Normal Transactions', 'Flagged Anomaly'],
                datasets: [{
                    data: [summary.normal, summary.anomalies],
                    backgroundColor: ['#10b981', '#f87171'],
                    borderColor: '#0f1524',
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
                            color: '#94a3b8',
                            font: { family: 'Outfit', size: 12 }
                        }
                    }
                }
            }
        });

        // Scatter Plot (Amount vs Anomaly Score)
        const ctxScatter = document.getElementById('chart-scatter').getContext('2d');
        if (scatterChart) scatterChart.destroy();

        // Separate anomalies vs normals
        const normalPoints = transactions.filter(t => !t.is_anomaly).map(t => ({ x: t.decision_score, y: t.amount }));
        const anomalyPoints = transactions.filter(t => t.is_anomaly).map(t => ({ x: t.decision_score, y: t.amount }));

        scatterChart = new Chart(ctxScatter, {
            type: 'scatter',
            data: {
                datasets: [
                    {
                        label: 'Approved (Safe)',
                        data: normalPoints,
                        backgroundColor: 'rgba(16, 185, 129, 0.6)',
                        pointRadius: 5,
                        hoverRadius: 7
                    },
                    {
                        label: 'Flagged (Anomaly)',
                        data: anomalyPoints,
                        backgroundColor: 'rgba(239, 68, 68, 0.8)',
                        pointRadius: 6,
                        hoverRadius: 8
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    x: {
                        title: {
                            display: true,
                            text: 'Isolation Score (Lower = More Anomalous)',
                            color: '#94a3b8',
                            font: { family: 'Plus Jakarta Sans', size: 11 }
                        },
                        grid: { color: 'rgba(255, 255, 255, 0.05)' },
                        ticks: { color: '#64748b' }
                    },
                    y: {
                        title: {
                            display: true,
                            text: 'Amount ($)',
                            color: '#94a3b8',
                            font: { family: 'Plus Jakarta Sans', size: 11 }
                        },
                        grid: { color: 'rgba(255, 255, 255, 0.05)' },
                        ticks: { color: '#64748b' }
                    }
                },
                plugins: {
                    legend: {
                        position: 'top',
                        labels: {
                            color: '#94a3b8',
                            font: { family: 'Outfit', size: 11 }
                        }
                    }
                }
            }
        });
    }

    // 8. PAGINATED TABLE RENDER LOGIC
    function applyTableFiltersAndSearch() {
        if (!batchData) return;
        
        filteredTransactions = batchData.transactions.filter(t => {
            // Filter match
            const matchesFilter = 
                (tableFilter === 'all') ||
                (tableFilter === 'flagged' && t.is_anomaly) ||
                (tableFilter === 'normal' && !t.is_anomaly);
                
            // Search match (checks row index, metadata attributes, time, amount)
            const searchLower = searchQuery.toLowerCase();
            const metaId = t.meta_ID || t.meta_id || '';
            const matchesSearch = 
                searchLower === '' ||
                t.row_index.toString().includes(searchLower) ||
                t.amount.toString().includes(searchLower) ||
                metaId.toLowerCase().includes(searchLower);
                
            return matchesFilter && matchesSearch;
        });

        currentPage = 1;
        renderTableRows();
    }

    function renderTableRows() {
        tableBody.innerHTML = '';
        
        const totalItems = filteredTransactions.length;
        const totalPages = Math.ceil(totalItems / itemsPerPage) || 1;
        
        if (totalItems === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="6" style="text-align: center; color: var(--text-muted); padding: 40px;">
                        <i class="fa-solid fa-triangle-exclamation" style="font-size: 24px; margin-bottom: 10px; display: block;"></i>
                        No transaction logs match search or filter constraints
                    </td>
                </tr>
            `;
            paginationText.textContent = `Showing 0 of 0 logs`;
            prevPageBtn.disabled = true;
            nextPageBtn.disabled = true;
            return;
        }

        // Indices bounds
        const startIndex = (currentPage - 1) * itemsPerPage;
        const endIndex = Math.min(startIndex + itemsPerPage, totalItems);
        
        const pageItems = filteredTransactions.slice(startIndex, endIndex);

        pageItems.forEach(item => {
            const tr = document.createElement('tr');
            
            // Format dynamic columns
            const badgeClass = item.is_anomaly ? 'anomaly' : 'safe';
            const badgeIcon = item.is_anomaly ? 'fa-solid fa-circle-exclamation' : 'fa-solid fa-circle-check';
            const badgeText = item.is_anomaly ? 'Flagged' : 'Safe';
            
            // Meta ID check
            const metaIdCol = Object.keys(item).find(key => key.startsWith('meta_'));
            const idVal = metaIdCol ? item[metaIdCol] : `TX-${10000 + item.row_index}`;
            
            tr.innerHTML = `
                <td>#${item.row_index}</td>
                <td style="font-family: monospace; font-size: 13px;">${idVal}</td>
                <td>${item.time.toLocaleString()}s</td>
                <td style="font-weight: 500;">$${item.amount.toFixed(2)}</td>
                <td>
                    <div style="display: flex; align-items: center; gap: 8px;">
                        <div style="background-color: var(--border-color); width: 60px; height: 6px; border-radius: 3px; overflow: hidden;">
                            <div style="background: ${item.is_anomaly ? 'var(--color-danger)' : 'var(--color-success)'}; width: ${item.suspicion_score}%; height: 100%;"></div>
                        </div>
                        <span>${item.suspicion_score.toFixed(1)}%</span>
                    </div>
                </td>
                <td>
                    <span class="badge ${badgeClass}">
                        <i class="${badgeIcon}"></i> ${badgeText}
                    </span>
                </td>
            `;
            tableBody.appendChild(tr);
        });

        // Update pagination UI
        paginationText.textContent = `Showing ${startIndex + 1}-${endIndex} of ${totalItems} logs (Filtered)`;
        prevPageBtn.disabled = currentPage === 1;
        nextPageBtn.disabled = currentPage === totalPages;
    }

    // Table Pagination controls
    prevPageBtn.addEventListener('click', () => {
        if (currentPage > 1) {
            currentPage--;
            renderTableRows();
        }
    });

    nextPageBtn.addEventListener('click', () => {
        const totalPages = Math.ceil(filteredTransactions.length / itemsPerPage);
        if (currentPage < totalPages) {
            currentPage++;
            renderTableRows();
        }
    });

    // Filtering & Searching tables
    filterButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            filterButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            tableFilter = btn.dataset.filter;
            applyTableFiltersAndSearch();
        });
    });

    tableSearch.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        applyTableFiltersAndSearch();
    });

    // 9. DYNAMIC SAMPLE CSV GENERATION UTILITY
    downloadSampleBtn.addEventListener('click', () => {
        // Headers matching required features + helper identification tags
        let csvContent = 'ID,Time,Amount';
        for (let i = 1; i <= 28; i++) {
            csvContent += `,V${i}`;
        }
        csvContent += '\n';

        // Add 10 mock transactions: 6 safe, 3 anomalous, 1 high value standard
        const mockRows = [
            // Row 1: Normal standard buy
            { id: 'TX-98701', time: 100, amt: 25.50, pca: presets.normal.pca },
            // Row 2: High risk anomaly (Large amount + heavy negative PCA scores)
            { id: 'TX-98702', time: 540, amt: 1850.00, pca: presets.fraud.pca },
            // Row 3: Normal grocery buy
            { id: 'TX-98703', time: 1200, amt: 85.00, pca: presets.normal.pca },
            // Row 4: Suspicious low amount velocity shift
            { id: 'TX-98704', time: 3600, amt: 5.00, pca: presets.suspicious.pca },
            // Row 5: High value normal buy
            { id: 'TX-98705', time: 8200, amt: 3200.00, pca: presets.highval.pca },
            // Row 6: Normal microbuy
            { id: 'TX-98706', time: 12500, amt: 12.80, pca: presets.normal.pca },
            // Row 7: Normal dining charge
            { id: 'TX-98707', time: 24000, amt: 120.40, pca: presets.normal.pca },
            // Row 8: Severe fraud charge (High PCA variance)
            { id: 'TX-98708', time: 38000, amt: 940.00, pca: presets.fraud.pca },
            // Row 9: Normal subscription buy
            { id: 'TX-98709', time: 42000, amt: 15.00, pca: presets.normal.pca },
            // Row 10: Suspicious card check (Micro-charge velocity pattern)
            { id: 'TX-98710', time: 51000, amt: 1.00, pca: presets.suspicious.pca }
        ];

        mockRows.forEach(row => {
            let rowText = `${row.id},${row.time},${row.amt}`;
            for (let i = 1; i <= 28; i++) {
                const pcaVal = row.pca[`V${i}`] !== undefined ? row.pca[`V${i}`] : 0.0;
                rowText += `,${pcaVal}`;
            }
            csvContent += rowText + '\n';
        });

        // Trigger file download
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', 'sentinelshield_test_transactions.csv');
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showToast('Downloaded sample test CSV dataset!', 'success');
    });

    // 10. TOAST NOTIFICATION UTILITY
    function showToast(message, type = 'success') {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        
        let iconHtml = '<i class="fa-solid fa-circle-info"></i>';
        if (type === 'success') iconHtml = '<i class="fa-solid fa-circle-check"></i>';
        if (type === 'danger') iconHtml = '<i class="fa-solid fa-circle-exclamation"></i>';
        
        toast.innerHTML = `
            ${iconHtml}
            <span>${message}</span>
        `;
        
        notificationArea.appendChild(toast);
        
        // Slide out and remove after 4 seconds
        setTimeout(() => {
            toast.style.animation = 'slideIn 0.3s ease reverse';
            toast.addEventListener('animationend', () => {
                toast.remove();
            });
        }, 4000);
    }
});
