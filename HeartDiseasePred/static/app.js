// CardioPulse AI Dashboard Logic

document.addEventListener('DOMContentLoaded', () => {
    // -------------------------------------------------------------
    // UI Core Setup & State Management
    // -------------------------------------------------------------
    const menuItems = document.querySelectorAll('.menu-item');
    const tabContents = document.querySelectorAll('.tab-content');
    const pageTitle = document.getElementById('page-title');
    const pageSubtitle = document.getElementById('page-subtitle');
    const notificationArea = document.getElementById('notification-area');
    
    // Tab switching
    menuItems.forEach(item => {
        item.addEventListener('click', () => {
            const targetTab = item.getAttribute('data-tab');
            
            // Toggle sidebar buttons active state
            menuItems.forEach(btn => btn.classList.remove('active'));
            item.classList.add('active');
            
            // Toggle tab views
            tabContents.forEach(content => {
                content.classList.remove('active');
                if (content.id === `tab-${targetTab}`) {
                    content.classList.add('active');
                }
            });
            
            // Update Title & Subtitle dynamically
            if (targetTab === 'simulator') {
                pageTitle.innerText = 'Patient Simulator';
                pageSubtitle.innerText = 'Input patient metrics to simulate cardiovascular risk assessments.';
            } else if (targetTab === 'screener') {
                pageTitle.innerText = 'Clinical Screener';
                pageSubtitle.innerText = 'Screen multiple patient records in batch and generate analytical charts.';
            } else if (targetTab === 'insights') {
                pageTitle.innerText = 'Clinical Insights';
                pageSubtitle.innerText = 'Understand the clinical importance of patient metrics and ML classification logic.';
            }
        });
    });

    // -------------------------------------------------------------
    // Toast Notification System
    // -------------------------------------------------------------
    function showToast(message, type = 'success') {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        
        let iconClass = 'fa-circle-check';
        if (type === 'error') iconClass = 'fa-circle-exclamation';
        if (type === 'warning') iconClass = 'fa-triangle-exclamation';
        
        toast.innerHTML = `
            <i class="fa-solid ${iconClass}"></i>
            <span>${message}</span>
        `;
        
        notificationArea.appendChild(toast);
        
        // Auto remove after 4 seconds
        setTimeout(() => {
            toast.style.animation = 'slideIn 0.3s ease-out reverse';
            setTimeout(() => {
                toast.remove();
            }, 300);
        }, 4000);
    }

    // -------------------------------------------------------------
    // Simulator Presets Mapping
    // -------------------------------------------------------------
    const presets = {
        healthy: {
            age: 30, sex: 0, cp: 1, trestbps: 110, chol: 180, fbs: 0, 
            restecg: 0, thalach: 180, exang: 0, oldpeak: 0.0, slope: 1, 
            ca: 0, thal: 3
        },
        borderline: {
            age: 50, sex: 1, cp: 3, trestbps: 130, chol: 240, fbs: 0, 
            restecg: 1, thalach: 142, exang: 0, oldpeak: 1.2, slope: 2, 
            ca: 1, thal: 6
        },
        highrisk: {
            age: 67, sex: 1, cp: 4, trestbps: 160, chol: 286, fbs: 1, 
            restecg: 2, thalach: 108, exang: 1, oldpeak: 1.5, slope: 2, 
            ca: 3, thal: 7
        }
    };

    const presetButtons = document.querySelectorAll('.btn-preset');
    presetButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            presetButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            const presetType = btn.getAttribute('data-preset');
            applyPreset(presets[presetType]);
            showToast(`Applied ${presetType.toUpperCase()} patient preset values.`, 'success');
        });
    });

    function applyPreset(data) {
        document.getElementById('input-age').value = data.age;
        document.getElementById('input-sex').value = data.sex;
        document.getElementById('input-cp').value = data.cp;
        document.getElementById('input-trestbps').value = data.trestbps;
        document.getElementById('input-chol').value = data.chol;
        document.getElementById('input-fbs').value = data.fbs;
        document.getElementById('input-restecg').value = data.restecg;
        document.getElementById('input-thalach').value = data.thalach;
        document.getElementById('input-exang').value = data.exang;
        document.getElementById('input-oldpeak').value = data.oldpeak;
        document.getElementById('input-slope').value = data.slope;
        document.getElementById('input-ca').value = data.ca;
        document.getElementById('input-thal').value = data.thal;
        
        // Highlight inputs if high
        checkInputWarnings();
    }

    function checkInputWarnings() {
        const cholInput = document.getElementById('input-chol');
        const bpInput = document.getElementById('input-trestbps');
        
        if (parseFloat(cholInput.value) >= 240) {
            cholInput.classList.add('warning-limit');
        } else {
            cholInput.classList.remove('warning-limit');
        }
        
        if (parseFloat(bpInput.value) >= 140) {
            bpInput.classList.add('warning-limit');
        } else {
            bpInput.classList.remove('warning-limit');
        }
    }

    document.getElementById('input-chol').addEventListener('input', checkInputWarnings);
    document.getElementById('input-trestbps').addEventListener('input', checkInputWarnings);

    // -------------------------------------------------------------
    // Simulator Form Submission (Single Prediction)
    // -------------------------------------------------------------
    const simulatorForm = document.getElementById('simulator-form');
    const resultPlaceholder = document.querySelector('.result-placeholder');
    const realResultDisplay = document.getElementById('real-result-display');
    const resultRiskValue = document.getElementById('result-risk-value');
    const resultGaugeFill = document.getElementById('result-gauge-fill');
    const verdictBanner = document.getElementById('verdict-banner');
    const verdictIcon = document.getElementById('verdict-icon');
    const verdictText = document.getElementById('verdict-text');
    const riskFactorList = document.getElementById('risk-factor-list');
    
    // Result details labels
    const resAge = document.getElementById('result-age');
    const resChol = document.getElementById('result-chol');
    const resThalach = document.getElementById('result-thalach');
    const resCa = document.getElementById('result-ca');

    simulatorForm.addEventListener('submit', (e) => {
        e.preventDefault();
        
        const payload = {
            age: parseFloat(document.getElementById('input-age').value),
            sex: parseFloat(document.getElementById('input-sex').value),
            cp: parseFloat(document.getElementById('input-cp').value),
            trestbps: parseFloat(document.getElementById('input-trestbps').value),
            chol: parseFloat(document.getElementById('input-chol').value),
            fbs: parseFloat(document.getElementById('input-fbs').value),
            restecg: parseFloat(document.getElementById('input-restecg').value),
            thalach: parseFloat(document.getElementById('input-thalach').value),
            exang: parseFloat(document.getElementById('input-exang').value),
            oldpeak: parseFloat(document.getElementById('input-oldpeak').value),
            slope: parseFloat(document.getElementById('input-slope').value),
            ca: parseFloat(document.getElementById('input-ca').value),
            thal: parseFloat(document.getElementById('input-thal').value)
        };
        
        // Show loading state
        const evaluateBtn = document.getElementById('btn-predict-single');
        const originalBtnHtml = evaluateBtn.innerHTML;
        evaluateBtn.disabled = true;
        evaluateBtn.innerHTML = `<i class="fa-solid fa-spinner animate-spin"></i> Processing...`;
        
        fetch('/api/predict_single', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        })
        .then(response => {
            if (!response.ok) throw new Error('API request failed');
            return response.json();
        })
        .then(data => {
            evaluateBtn.disabled = false;
            evaluateBtn.innerHTML = originalBtnHtml;
            
            // Hide placeholder, display results
            resultPlaceholder.classList.add('hidden');
            realResultDisplay.classList.remove('hidden');
            
            // Update risk value text & circular gauge progress (Dashoffset math)
            const riskScore = data.risk_score;
            resultRiskValue.innerText = `${riskScore}%`;
            
            // Circunference is 283 (2 * PI * r)
            const strokeDashoffset = 283 - (283 * riskScore) / 100;
            resultGaugeFill.style.strokeDashoffset = strokeDashoffset;
            
            // Update gauge color based on risk severity
            if (riskScore < 30) {
                resultGaugeFill.style.stroke = 'var(--color-success)';
            } else if (riskScore < 60) {
                resultGaugeFill.style.stroke = 'var(--color-warning)';
            } else {
                resultGaugeFill.style.stroke = 'var(--color-danger)';
            }
            
            // Update verdict banner
            verdictBanner.className = 'verdict-banner';
            if (data.is_high_risk) {
                verdictBanner.classList.add('danger');
                verdictIcon.className = 'fa-solid fa-circle-exclamation';
                verdictText.innerText = 'High Risk of Heart Disease';
                showToast('Cardiovascular concern flagged.', 'warning');
            } else if (riskScore >= 30) {
                verdictBanner.classList.add('warning');
                verdictIcon.className = 'fa-solid fa-triangle-exclamation';
                verdictText.innerText = 'Borderline Cardiovascular Stress';
                showToast('Elevated cardiovascular risk factors.', 'warning');
            } else {
                verdictBanner.classList.add('success');
                verdictIcon.className = 'fa-solid fa-circle-check';
                verdictText.innerText = 'Normal / Low Risk Profile';
                showToast('Analysis completed. Vitals within normal limits.', 'success');
            }
            
            // Vitals breakdown
            resAge.innerText = `${payload.age} yrs`;
            resChol.innerText = `${payload.chol} mg/dl`;
            resThalach.innerText = `${payload.thalach} bpm`;
            resCa.innerText = payload.ca;
            
            // Generate Risk Factors list
            riskFactorList.innerHTML = '';
            
            // Check Chol
            if (payload.chol >= 240) {
                riskFactorList.innerHTML += `<li class="alert"><i class="fa-solid fa-triangle-exclamation"></i> High Cholesterol (>= 240 mg/dl): ${payload.chol}</li>`;
            } else if (payload.chol >= 200) {
                riskFactorList.innerHTML += `<li class="warn"><i class="fa-solid fa-circle-exclamation"></i> Borderline Cholesterol (200-239 mg/dl): ${payload.chol}</li>`;
            } else {
                riskFactorList.innerHTML += `<li class="ok"><i class="fa-solid fa-circle-check"></i> Normal Cholesterol (< 200 mg/dl)</li>`;
            }
            
            // Check Blood Pressure
            if (payload.trestbps >= 140) {
                riskFactorList.innerHTML += `<li class="alert"><i class="fa-solid fa-triangle-exclamation"></i> Stage 1+ Hypertension (>= 140 mm Hg): ${payload.trestbps}</li>`;
            } else if (payload.trestbps >= 120) {
                riskFactorList.innerHTML += `<li class="warn"><i class="fa-solid fa-circle-exclamation"></i> Elevated Blood Pressure (120-139 mm Hg): ${payload.trestbps}</li>`;
            } else {
                riskFactorList.innerHTML += `<li class="ok"><i class="fa-solid fa-circle-check"></i> Normal Blood Pressure (< 120 mm Hg)</li>`;
            }
            
            // Check Chest Pain
            if (payload.cp === 4) {
                riskFactorList.innerHTML += `<li class="alert"><i class="fa-solid fa-circle-exclamation"></i> Asymptomatic Chest Pain (Elevated Silent Risk)</li>`;
            } else if (payload.cp === 1) {
                riskFactorList.innerHTML += `<li class="ok"><i class="fa-solid fa-circle-check"></i> Typical Anginal Pain</li>`;
            }
            
            // Check Fluoroscopy ca
            if (payload.ca > 0) {
                riskFactorList.innerHTML += `<li class="alert"><i class="fa-solid fa-triangle-exclamation"></i> Calcification in Vessels: ${payload.ca} major vessel(s)</li>`;
            }
            
            // Check ST segment oldpeak
            if (payload.oldpeak >= 1.5) {
                riskFactorList.innerHTML += `<li class="alert"><i class="fa-solid fa-triangle-exclamation"></i> ST depression ischemia: ${payload.oldpeak}</li>`;
            }
        })
        .catch(err => {
            evaluateBtn.disabled = false;
            evaluateBtn.innerHTML = originalBtnHtml;
            showToast('Prediction inference failed.', 'error');
            console.error(err);
        });
    });

    // -------------------------------------------------------------
    // Batch Clinical Screener (Drag and Drop Uploads)
    // -------------------------------------------------------------
    const fileDropZone = document.getElementById('file-drop-zone');
    const patientFileInput = document.getElementById('patient-file-input');
    const screenerLoader = document.getElementById('screener-loader');
    const screenerDashboardView = document.getElementById('screener-dashboard-view');
    
    // Stats elements
    const statTotal = document.getElementById('stat-total-count');
    const statHighRisk = document.getElementById('stat-high-risk-count');
    const statRiskRate = document.getElementById('stat-risk-rate');
    const statAvgChol = document.getElementById('stat-avg-chol');
    
    // Table components
    const tableBody = document.getElementById('table-body');
    const tableSearch = document.getElementById('table-search');
    const filterButtons = document.querySelectorAll('.btn-filter');
    const paginationText = document.getElementById('pagination-text');
    const prevPageBtn = document.getElementById('prev-page');
    const nextPageBtn = document.getElementById('next-page');

    // Chart.js instances (keep track to destroy before re-render)
    let chartVerdictsInstance = null;
    let chartScatterInstance = null;

    // Interactive dataset state
    let patientRecords = [];
    let filteredRecords = [];
    let currentPage = 1;
    const rowsPerPage = 10;
    let currentFilter = 'all';
    let searchQuery = '';

    // Drag-over handlers
    fileDropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        fileDropZone.classList.add('dragover');
    });
    
    fileDropZone.addEventListener('dragleave', () => {
        fileDropZone.classList.remove('dragover');
    });
    
    fileDropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        fileDropZone.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) {
            handleUploadedFile(e.dataTransfer.files[0]);
        }
    });
    
    fileDropZone.addEventListener('click', () => {
        patientFileInput.click();
    });
    
    patientFileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleUploadedFile(e.target.files[0]);
        }
    });

    // Handle Upload File (CSV, JSON, Excel)
    function handleUploadedFile(file) {
        // Show loading screen, hide previous charts/dashboard
        screenerLoader.classList.remove('hidden');
        screenerDashboardView.classList.add('hidden');
        
        const formData = new FormData();
        formData.append('file', file);
        
        fetch('/api/predict_batch', {
            method: 'POST',
            body: formData
        })
        .then(response => {
            if (!response.ok) return response.json().then(data => { throw new Error(data.error || 'Server processing error'); });
            return response.json();
        })
        .then(data => {
            screenerLoader.classList.add('hidden');
            screenerDashboardView.classList.remove('hidden');
            showToast(`Successfully processed health records: ${file.name}`, 'success');
            
            // Bind dataset state
            patientRecords = data.patients;
            filteredRecords = [...patientRecords];
            currentPage = 1;
            
            // Populate stats cards
            statTotal.innerText = data.summary.total;
            statHighRisk.innerText = data.summary.high_risk;
            statRiskRate.innerText = `${data.summary.high_risk_rate}%`;
            statAvgChol.innerText = `${data.summary.avg_high_risk_chol} mg/dl`;
            
            // Render Chart.js visual graphics
            renderCharts(data.summary, patientRecords);
            
            // Populate data grid table
            applyFilterAndSearch();
        })
        .catch(err => {
            screenerLoader.classList.add('hidden');
            showToast(err.message, 'error');
            console.error(err);
        });
    }

    // Chart.js configuration
    function renderCharts(summary, patients) {
        // Destroy existing chart instances to prevent canvas hover bugs
        if (chartVerdictsInstance) chartVerdictsInstance.destroy();
        if (chartScatterInstance) chartScatterInstance.destroy();
        
        // 1. Verdict Distribution doughnut chart
        const ctxVerdicts = document.getElementById('chart-verdicts').getContext('2d');
        chartVerdictsInstance = new Chart(ctxVerdicts, {
            type: 'doughnut',
            data: {
                labels: ['Low Risk / Normal', 'Cardiovascular Risk'],
                datasets: [{
                    data: [summary.low_risk, summary.high_risk],
                    backgroundColor: ['#10b981', '#ef4444'],
                    borderColor: ['#1c2c54', '#1c2c54'],
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { color: '#94a3b8', font: { family: 'Plus Jakarta Sans', size: 11 } }
                    }
                }
            }
        });

        // 2. Age vs Max Heart Rate scatter plot
        const ctxScatter = document.getElementById('chart-scatter').getContext('2d');
        
        const lowRiskScatter = patients.filter(p => !p.is_high_risk).map(p => ({ x: p.age, y: p.thalach, name: p.name }));
        const highRiskScatter = patients.filter(p => p.is_high_risk).map(p => ({ x: p.age, y: p.thalach, name: p.name }));

        chartScatterInstance = new Chart(ctxScatter, {
            type: 'scatter',
            data: {
                datasets: [
                    {
                        label: 'Low Risk / Normal',
                        data: lowRiskScatter,
                        backgroundColor: '#10b981',
                        pointRadius: 6
                    },
                    {
                        label: 'High Risk (Flagged)',
                        data: highRiskScatter,
                        backgroundColor: '#ef4444',
                        pointRadius: 6
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    x: {
                        title: { display: true, text: 'Age (years)', color: '#94a3b8' },
                        ticks: { color: '#94a3b8' },
                        grid: { color: 'rgba(255, 255, 255, 0.05)' }
                    },
                    y: {
                        title: { display: true, text: 'Max Heart Rate Achieved (bpm)', color: '#94a3b8' },
                        ticks: { color: '#94a3b8' },
                        grid: { color: 'rgba(255, 255, 255, 0.05)' }
                    }
                },
                plugins: {
                    legend: {
                        position: 'top',
                        labels: { color: '#94a3b8' }
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                const pt = context.raw;
                                return `${pt.name} (Age: ${pt.x}, Max HR: ${pt.y})`;
                            }
                        }
                    }
                }
            }
        });
    }

    // -------------------------------------------------------------
    // Data Table Navigation, Filter, and Pagination
    // -------------------------------------------------------------
    function renderTable() {
        tableBody.innerHTML = '';
        
        if (filteredRecords.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted);">No records match the active criteria.</td></tr>`;
            paginationText.innerText = 'Showing 0 of 0 patient logs';
            prevPageBtn.disabled = true;
            nextPageBtn.disabled = true;
            return;
        }

        const startIndex = (currentPage - 1) * rowsPerPage;
        const endIndex = Math.min(startIndex + rowsPerPage, filteredRecords.length);
        
        const displayed = filteredRecords.slice(startIndex, endIndex);
        
        displayed.forEach(row => {
            const tr = document.createElement('tr');
            
            const badgeClass = row.is_high_risk ? 'badge-danger' : 'badge-success';
            const verdictStr = row.is_high_risk ? 'High Risk' : 'Low Risk';
            const iconClass = row.is_high_risk ? 'fa-solid fa-triangle-exclamation' : 'fa-solid fa-circle-check';
            
            tr.innerHTML = `
                <td>${row.row_index}</td>
                <td><strong>${row.name}</strong></td>
                <td>${row.age} yrs</td>
                <td>${row.chol} mg/dl</td>
                <td>${row.thalach} bpm</td>
                <td>${row.risk_score}%</td>
                <td>
                    <span class="badge ${badgeClass}">
                        <i class="${iconClass}"></i> ${verdictStr}
                    </span>
                </td>
            `;
            tableBody.appendChild(tr);
        });

        // Update Pagination controls
        paginationText.innerText = `Showing ${startIndex + 1} - ${endIndex} of ${filteredRecords.length} patient logs`;
        prevPageBtn.disabled = currentPage === 1;
        nextPageBtn.disabled = endIndex >= filteredRecords.length;
    }

    function applyFilterAndSearch() {
        filteredRecords = patientRecords.filter(p => {
            // Apply Search filter
            const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase());
            
            // Apply Class category filter
            let matchesFilter = true;
            if (currentFilter === 'highrisk') {
                matchesFilter = p.is_high_risk;
            } else if (currentFilter === 'lowrisk') {
                matchesFilter = !p.is_high_risk;
            }
            
            return matchesSearch && matchesFilter;
        });
        
        currentPage = 1;
        renderTable();
    }

    // Bind Search Input
    tableSearch.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        applyFilterAndSearch();
    });

    // Bind Class Filter Buttons
    filterButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            filterButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            currentFilter = btn.getAttribute('data-filter');
            applyFilterAndSearch();
        });
    });

    // Bind Pagination clicks
    prevPageBtn.addEventListener('click', () => {
        if (currentPage > 1) {
            currentPage--;
            renderTable();
        }
    });

    nextPageBtn.addEventListener('click', () => {
        if ((currentPage * rowsPerPage) < filteredRecords.length) {
            currentPage++;
            renderTable();
        }
    });

    // -------------------------------------------------------------
    // Demo Datasets Loading Action (Auto fetch and post)
    // -------------------------------------------------------------
    const btnLoadDemoCsv = document.getElementById('btn-load-demo-csv');
    const btnLoadDemoXlsx = document.getElementById('btn-load-demo-xlsx');
    const btnLoadDemoJson = document.getElementById('btn-load-demo-json');

    function loadAndProcessDemoFile(url, fileName, mimeType) {
        showToast(`Fetching demo file: ${fileName}`, 'success');
        
        fetch(url)
        .then(response => {
            if (!response.ok) throw new Error('Failed to retrieve demo file');
            return response.blob();
        })
        .then(blob => {
            const file = new File([blob], fileName, { type: mimeType });
            handleUploadedFile(file);
        })
        .catch(err => {
            showToast(`Demo load failed: ${err.message}`, 'error');
            console.error(err);
        });
    }

    btnLoadDemoCsv.addEventListener('click', (e) => {
        e.stopPropagation();
        loadAndProcessDemoFile('/sample_patients.csv', 'sample_patients.csv', 'text/csv');
    });

    btnLoadDemoXlsx.addEventListener('click', (e) => {
        e.stopPropagation();
        loadAndProcessDemoFile('/sample_patients.xlsx', 'sample_patients.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    });

    btnLoadDemoJson.addEventListener('click', (e) => {
        e.stopPropagation();
        loadAndProcessDemoFile('/sample_patients.json', 'sample_patients.json', 'application/json');
    });

    // -------------------------------------------------------------
    // Initial State Activation
    // -------------------------------------------------------------
    applyPreset(presets.healthy);
});
