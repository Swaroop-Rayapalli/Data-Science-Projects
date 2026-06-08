document.addEventListener('DOMContentLoaded', () => {
    // Navigation & Tabs
    const navButtons = document.querySelectorAll('.nav-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    const pageTitle = document.getElementById('page-title');
    const pageSubtitle = document.getElementById('page-subtitle');

    const tabMetadata = {
        'single-screen': {
            title: 'Single Resume Screening',
            subtitle: 'Upload a resume to extract key details, contacts, skills and classify the profession.'
        },
        'batch-screen': {
            title: 'Batch Resume Screening',
            subtitle: 'Upload multiple resumes at once to screen candidates and view aggregated dashboard statistics.'
        },
        'jd-match': {
            title: 'Job Description Matcher',
            subtitle: 'Paste a job description and upload candidate resumes to rank them by semantic fit.'
        },
        'model-diagnostics': {
            title: 'Classifier Core Insights',
            subtitle: 'Explore the term coefficients and mathematical foundations of our LinearSVC model.'
        }
    };

    navButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.dataset.tab;
            
            // Toggle active state of buttons
            navButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            // Toggle active state of contents
            tabContents.forEach(tc => tc.classList.remove('active'));
            document.getElementById(`${tabId}-tab`).classList.add('active');

            // Update titles
            if (tabMetadata[tabId]) {
                pageTitle.textContent = tabMetadata[tabId].title;
                pageSubtitle.textContent = tabMetadata[tabId].subtitle;
            }

            // Lazy load diagnostics if switching to that tab
            if (tabId === 'model-diagnostics' && Object.keys(modelDiagnosticsData).length === 0) {
                fetchModelDiagnostics();
            }
        });
    });

    // Toast Notification System
    function showToast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        
        let icon = 'fa-info-circle';
        if (type === 'success') icon = 'fa-check-circle';
        if (type === 'error') icon = 'fa-triangle-exclamation';

        toast.innerHTML = `
            <i class="fa-solid ${icon} toast-icon"></i>
            <span>${message}</span>
        `;
        
        container.appendChild(toast);
        
        // Remove toast after 4s
        setTimeout(() => {
            toast.style.animation = 'toastSlideIn 0.3s cubic-bezier(0.4, 0, 0.2, 1) reverse forwards';
            setTimeout(() => toast.remove(), 300);
        }, 4000);
    }

    // Drag and Drop Zone setup helper
    function setupDropzone(dropzoneId, inputId, onFilesAdded) {
        const dropzone = document.getElementById(dropzoneId);
        const input = document.getElementById(inputId);

        dropzone.addEventListener('click', () => input.click());

        dropzone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropzone.classList.add('dragover');
        });

        dropzone.addEventListener('dragleave', () => {
            dropzone.classList.remove('dragover');
        });

        dropzone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropzone.classList.remove('dragover');
            if (e.dataTransfer.files.length > 0) {
                onFilesAdded(e.dataTransfer.files);
            }
        });

        input.addEventListener('change', () => {
            if (input.files.length > 0) {
                onFilesAdded(input.files);
            }
        });
    }

    // ----------------------------------------------------
    // TAB 1: Single Screener
    // ----------------------------------------------------
    let singleFile = null;
    let singleDistributionChart = null;

    setupDropzone('single-dropzone', 'single-file-input', (files) => {
        singleFile = files[0];
        document.getElementById('single-text-input').value = ''; // Clear pasted text
        showToast(`Selected file: ${singleFile.name}`, 'info');
        
        // Visual indicator in dropzone
        const dropzoneIcon = document.querySelector('#single-dropzone .dropzone-icon');
        dropzoneIcon.className = 'fa-solid fa-file-circle-check dropzone-icon text-accent';
        document.querySelector('#single-dropzone .dropzone-text').innerHTML = `Selected: <span class="highlight">${singleFile.name}</span>`;
    });

    // Textarea input changes reset file
    document.getElementById('single-text-input').addEventListener('input', (e) => {
        if (e.target.value.trim() !== '') {
            singleFile = null;
            const dropzoneIcon = document.querySelector('#single-dropzone .dropzone-icon');
            dropzoneIcon.className = 'fa-regular fa-file-pdf dropzone-icon';
            document.querySelector('#single-dropzone .dropzone-text').innerHTML = `Drag & drop resume here or <span class="highlight">browse</span>`;
        }
    });

    document.getElementById('btn-analyze-single').addEventListener('click', () => {
        const textVal = document.getElementById('single-text-input').value.trim();
        
        if (!singleFile && !textVal) {
            showToast('Please upload a resume file or paste text content.', 'error');
            return;
        }

        const formData = new FormData();
        let isFileUpload = false;

        if (singleFile) {
            formData.append('file', singleFile);
            isFileUpload = true;
        } else {
            formData.append('text', textVal);
        }

        const button = document.getElementById('btn-analyze-single');
        button.disabled = true;
        button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Analyzing...';

        const requestConfig = isFileUpload 
            ? { method: 'POST', body: formData }
            : {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: textVal })
              };

        fetch('/api/predict', requestConfig)
            .then(res => {
                if (!res.ok) return res.json().then(err => { throw new Error(err.error || 'Server error') });
                return res.json();
            })
            .then(data => {
                showToast('Resume analyzed successfully!', 'success');
                renderSingleResults(data);
            })
            .catch(err => {
                showToast(err.message, 'error');
                console.error(err);
            })
            .finally(() => {
                button.disabled = false;
                button.innerHTML = '<i class="fa-solid fa-magnifying-glass"></i> Analyze Resume';
            });
    });

    function renderSingleResults(data) {
        // Hide empty state, show results area
        document.getElementById('single-empty-state').classList.add('hidden');
        const resultsContainer = document.getElementById('single-results');
        resultsContainer.classList.remove('hidden');

        // Scroll to results on mobile
        resultsContainer.scrollIntoView({ behavior: 'smooth' });

        // Set Category Name & Filename
        document.getElementById('result-category').textContent = data.category;
        document.getElementById('result-filename').textContent = data.filename;

        // Animate Circle Ring Match Score
        const confidencePct = Math.round(data.confidence * 100);
        document.getElementById('result-confidence').textContent = `${confidencePct}%`;
        
        const circle = document.getElementById('confidence-ring');
        const radius = circle.r.baseVal.value;
        const circumference = 2 * Math.PI * radius;
        const offset = circumference - (confidencePct / 100) * circumference;
        circle.style.strokeDashoffset = offset;

        // Set Contacts
        document.getElementById('contact-email').textContent = data.contact.email;
        document.getElementById('contact-phone').textContent = data.contact.phone;
        
        const linkedinEl = document.getElementById('contact-linkedin');
        if (data.contact.linkedin !== 'Not Found') {
            linkedinEl.href = data.contact.linkedin;
            linkedinEl.textContent = data.contact.linkedin.replace('https://', '');
            linkedinEl.classList.remove('text-muted');
        } else {
            linkedinEl.href = '#';
            linkedinEl.textContent = 'Not Found';
            linkedinEl.classList.add('text-muted');
        }

        const githubEl = document.getElementById('contact-github');
        if (data.contact.github !== 'Not Found') {
            githubEl.href = data.contact.github;
            githubEl.textContent = data.contact.github.replace('https://', '');
            githubEl.classList.remove('text-muted');
        } else {
            githubEl.href = '#';
            githubEl.textContent = 'Not Found';
            githubEl.classList.add('text-muted');
        }

        // Render Skill Tags
        const tagsContainer = document.getElementById('extracted-skills-tags');
        tagsContainer.innerHTML = '';
        const noSkillsMsg = document.getElementById('no-skills-msg');

        if (data.skills && data.skills.length > 0) {
            noSkillsMsg.classList.add('hidden');
            data.skills.forEach(skill => {
                const tag = document.createElement('span');
                tag.className = 'skill-tag';
                tag.textContent = skill;
                tagsContainer.appendChild(tag);
            });
        } else {
            noSkillsMsg.classList.remove('hidden');
        }

        // Render Explanatory Keywords
        const weightsContainer = document.getElementById('weight-bars-container');
        weightsContainer.innerHTML = '';

        if (data.word_weights && data.word_weights.length > 0) {
            // Find max impact score to scale widths relative to 100%
            const maxImpact = Math.max(...data.word_weights.map(w => w.impact));
            
            data.word_weights.forEach(w => {
                const percentage = maxImpact > 0 ? (w.impact / maxImpact) * 100 : 0;
                
                const row = document.createElement('div');
                row.className = 'weight-row';
                row.innerHTML = `
                    <span class="weight-word" title="${w.word}">${w.word}</span>
                    <div class="weight-bar-bg">
                        <div class="weight-bar" style="width: ${percentage}%"></div>
                    </div>
                    <span class="weight-value">+${w.weight.toFixed(2)}</span>
                `;
                weightsContainer.appendChild(row);
            });
        } else {
            weightsContainer.innerHTML = '<p class="subtext text-center py-20">No significant explanatory keywords mapped for this classification.</p>';
        }

        // Render Probability Chart
        renderProbabilityChart(data.probabilities);
    }

    function renderProbabilityChart(probData) {
        // Sort categories by probability value
        const sorted = Object.entries(probData)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 7); // Top 7 matching categories
            
        const labels = sorted.map(item => item[0]);
        const values = sorted.map(item => item[1] * 100);

        if (singleDistributionChart) {
            singleDistributionChart.destroy();
        }

        const ctx = document.getElementById('confidenceDistributionChart').getContext('2d');
        
        // CSS variables helper
        const purpleGrad = ctx.createLinearGradient(0, 0, 400, 0);
        purpleGrad.addColorStop(0, '#764bf3');
        purpleGrad.addColorStop(1, '#a04ef6');

        singleDistributionChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Match Confidence (%)',
                    data: values,
                    backgroundColor: purpleGrad,
                    borderColor: 'rgba(255,255,255,0.05)',
                    borderWidth: 1,
                    borderRadius: 5,
                    barThickness: 16
                }]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: '#161830',
                        titleColor: '#fff',
                        bodyColor: '#9ba0be',
                        borderColor: '#764bf3',
                        borderWidth: 1,
                        callbacks: {
                            label: function(context) {
                                return ` ${context.parsed.x.toFixed(1)}% match`;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { color: 'rgba(255, 255, 255, 0.05)', drawBorder: false },
                        ticks: { color: '#9ba0be', callback: value => `${value}%` },
                        max: 100
                    },
                    y: {
                        grid: { display: false, drawBorder: false },
                        ticks: { color: '#f1f3f9', font: { family: 'Plus Jakarta Sans', weight: '500' } }
                    }
                }
            }
        });
    }

    // ----------------------------------------------------
    // TAB 2: Batch Screening
    // ----------------------------------------------------
    let batchFilesList = [];
    let batchScreeningResults = [];
    let batchPieChart = null;

    setupDropzone('batch-dropzone', 'batch-file-input', (files) => {
        // Max 20 files limit
        const remainingCapacity = 20 - batchFilesList.length;
        const filesToProcess = Array.from(files).slice(0, remainingCapacity);
        
        if (files.length > remainingCapacity) {
            showToast('You can screen up to 20 resumes in a single batch.', 'warning');
        }

        filesToProcess.forEach(f => {
            // Avoid duplicate filenames
            if (!batchFilesList.some(bf => bf.name === f.name)) {
                batchFilesList.push(f);
            }
        });

        updateBatchFileUI();
    });

    function updateBatchFileUI() {
        const container = document.getElementById('batch-file-list');
        const screenButton = document.getElementById('btn-analyze-batch');
        container.innerHTML = '';

        if (batchFilesList.length > 0) {
            screenButton.disabled = false;
            batchFilesList.forEach((file, index) => {
                const item = document.createElement('div');
                item.className = 'file-item';
                item.innerHTML = `
                    <div class="file-info">
                        <i class="fa-regular fa-file-lines"></i>
                        <span class="file-name" title="${file.name}">${file.name}</span>
                    </div>
                    <button class="btn-remove-file" data-index="${index}">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                `;
                container.appendChild(item);
            });

            // Re-bind delete actions
            document.querySelectorAll('.btn-remove-file').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const index = parseInt(btn.dataset.index);
                    batchFilesList.splice(index, 1);
                    updateBatchFileUI();
                });
            });
        } else {
            screenButton.disabled = true;
        }
    }

    document.getElementById('btn-analyze-batch').addEventListener('click', () => {
        if (batchFilesList.length === 0) return;

        const formData = new FormData();
        batchFilesList.forEach(file => {
            formData.append('files', file);
        });

        const button = document.getElementById('btn-analyze-batch');
        button.disabled = true;
        button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Processing...';

        fetch('/api/predict_batch', {
            method: 'POST',
            body: formData
        })
        .then(res => {
            if (!res.ok) return res.json().then(err => { throw new Error(err.error || 'Server error') });
            return res.json();
        })
        .then(data => {
            showToast(`Screened ${data.total} resumes successfully!`, 'success');
            batchScreeningResults = data.results;
            
            // Render UI components
            renderBatchDashboard(data);
        })
        .catch(err => {
            showToast(err.message, 'error');
            console.error(err);
        })
        .finally(() => {
            button.disabled = false;
            button.innerHTML = '<i class="fa-users-viewfinder fa-solid"></i> Screen Candidates';
        });
    });

    function renderBatchDashboard(data) {
        // Show statistics, dashboard cards & filters
        document.getElementById('batch-dashboard-stats').classList.remove('hidden');
        document.getElementById('batch-chart-card').classList.remove('hidden');
        document.getElementById('batch-actions').classList.remove('hidden');
        
        // Update Summary Cards
        document.getElementById('batch-stat-total').textContent = data.total;
        
        const highMatches = data.results.filter(r => r.confidence >= 0.75).length;
        document.getElementById('batch-stat-high').textContent = highMatches;

        // Calculate top category
        let maxCount = 0;
        let topCat = '-';
        Object.entries(data.category_counts).forEach(([cat, val]) => {
            if (val > maxCount) {
                maxCount = val;
                topCat = cat;
            }
        });
        document.getElementById('batch-stat-top-cat').textContent = topCat;

        // Populate Table filter category selection
        const filterSelect = document.getElementById('filter-category');
        filterSelect.innerHTML = '<option value="all">All Categories</option>';
        Object.keys(data.category_counts).sort().forEach(cat => {
            const opt = document.createElement('option');
            opt.value = cat;
            opt.textContent = `${cat} (${data.category_counts[cat]})`;
            filterSelect.appendChild(opt);
        });

        // Event listener for filter
        filterSelect.onchange = () => {
            const selectedCat = filterSelect.value;
            renderBatchTable(selectedCat);
        };

        // Render initial table
        renderBatchTable('all');

        // Draw Pie Chart
        renderBatchPieChart(data.category_counts);
    }

    function renderBatchTable(filterCategory = 'all') {
        const tbody = document.getElementById('candidates-table-body');
        tbody.innerHTML = '';

        const filtered = filterCategory === 'all' 
            ? batchScreeningResults
            : batchScreeningResults.filter(r => r.category === filterCategory);

        document.getElementById('table-subtitle').textContent = `Showing ${filtered.length} candidates.`;

        if (filtered.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="text-center py-40 text-muted">No candidates found matching the filters.</td></tr>`;
            return;
        }

        filtered.forEach(cand => {
            const tr = document.createElement('tr');
            
            // Skill tags html limit to 4
            const skillTagsHtml = cand.skills.slice(0, 4).map(s => `<span class="table-skill-tag">${s}</span>`).join('');
            const remainingCount = cand.skills.length - 4;
            const extraSkills = remainingCount > 0 ? `<span class="table-skill-tag text-muted">+${remainingCount}</span>` : '';

            tr.innerHTML = `
                <td><strong>${cand.id}</strong></td>
                <td><span title="${cand.filename}">${cand.filename}</span></td>
                <td><span class="table-pill table-pill-main">${cand.category}</span></td>
                <td><strong>${Math.round(cand.confidence * 100)}%</strong></td>
                <td>
                    <div class="table-contact-info">
                        <span><i class="fa-regular fa-envelope"></i> ${cand.contact.email}</span>
                        <span><i class="fa-solid fa-phone"></i> ${cand.contact.phone}</span>
                    </div>
                </td>
                <td>
                    <div class="table-skills-wrapper">
                        ${skillTagsHtml}
                        ${extraSkills}
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });
    }

    function renderBatchPieChart(counts) {
        const labels = Object.keys(counts);
        const dataValues = Object.values(counts);

        if (batchPieChart) {
            batchPieChart.destroy();
        }

        // Color palettes mapping 24 classes
        const colors = [
            '#764bf3', '#a04ef6', '#00f2fe', '#4facfe', '#42e695', '#3bb2b8', '#ff5e62', '#ff9966',
            '#e71d36', '#ff9f1c', '#2ec4b6', '#3b82f6', '#10b981', '#ec4899', '#f59e0b', '#8b5cf6',
            '#06b6d4', '#14b8a6', '#f43f5e', '#a855f7', '#6366f1', '#10b981', '#84cc16', '#eab308'
        ];

        const ctx = document.getElementById('batchCategoryChart').getContext('2d');
        batchPieChart = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: labels,
                datasets: [{
                    data: dataValues,
                    backgroundColor: colors.slice(0, labels.length),
                    borderColor: 'rgba(15, 16, 32, 0.6)',
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'right',
                        labels: {
                            color: '#9ba0be',
                            font: { family: 'Plus Jakarta Sans', size: 11 },
                            boxWidth: 12
                        }
                    },
                    tooltip: {
                        backgroundColor: '#161830',
                        callbacks: {
                            label: function(context) {
                                return ` ${context.label}: ${context.raw} resume(s)`;
                            }
                        }
                    }
                },
                cutout: '65%'
            }
        });
    }

    // Export Table as CSV
    document.getElementById('btn-export-csv').addEventListener('click', () => {
        if (batchScreeningResults.length === 0) return;

        let csvContent = "data:text/csv;charset=utf-8,";
        csvContent += "ID,Filename,Predicted Profession,Confidence,Email,Phone,LinkedIn,GitHub,Skills\n";

        batchScreeningResults.forEach(cand => {
            const row = [
                cand.id,
                `"${cand.filename}"`,
                `"${cand.category}"`,
                `"${Math.round(cand.confidence * 100)}%"`,
                `"${cand.contact.email}"`,
                `"${cand.contact.phone}"`,
                `"${cand.contact.linkedin}"`,
                `"${cand.contact.github}"`,
                `"${cand.skills.join(', ')}"`
            ].join(',');
            csvContent += row + "\n";
        });

        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `TalentPulse_Screening_Report_${new Date().toISOString().slice(0,10)}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showToast('CSV Report Download started.', 'success');
    });

    // ----------------------------------------------------
    // TAB 3: JD Matcher
    // ----------------------------------------------------
    let jdFilesList = [];

    setupDropzone('jd-dropzone', 'jd-file-input', (files) => {
        Array.from(files).forEach(f => {
            if (!jdFilesList.some(bf => bf.name === f.name)) {
                jdFilesList.push(f);
            }
        });
        updateJDFilesUI();
    });

    function updateJDFilesUI() {
        const container = document.getElementById('jd-file-list');
        const matchButton = document.getElementById('btn-match-jd');
        container.innerHTML = '';

        if (jdFilesList.length > 0) {
            jdFilesList.forEach((file, index) => {
                const item = document.createElement('div');
                item.className = 'file-item';
                item.innerHTML = `
                    <div class="file-info">
                        <i class="fa-regular fa-file-lines text-muted"></i>
                        <span class="file-name" title="${file.name}">${file.name}</span>
                    </div>
                    <button class="btn-remove-jd-file" data-index="${index}">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                `;
                container.appendChild(item);
            });

            // Recheck state of button
            checkJDButtonState();

            document.querySelectorAll('.btn-remove-jd-file').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const index = parseInt(btn.dataset.index);
                    jdFilesList.splice(index, 1);
                    updateJDFilesUI();
                });
            });
        } else {
            matchButton.disabled = true;
        }
    }

    function checkJDButtonState() {
        const jdText = document.getElementById('jd-text-input').value.trim();
        const matchButton = document.getElementById('btn-match-jd');
        if (jdText !== '' && jdFilesList.length > 0) {
            matchButton.disabled = false;
        } else {
            matchButton.disabled = true;
        }
    }

    document.getElementById('jd-text-input').addEventListener('input', checkJDButtonState);

    document.getElementById('btn-match-jd').addEventListener('click', () => {
        const jdText = document.getElementById('jd-text-input').value.trim();
        if (jdFilesList.length === 0 || !jdText) return;

        const formData = new FormData();
        formData.append('jd_text', jdText);
        jdFilesList.forEach(file => {
            formData.append('files', file);
        });

        const button = document.getElementById('btn-match-jd');
        button.disabled = true;
        button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Processing Rankings...';

        fetch('/api/match_jd', {
            method: 'POST',
            body: formData
        })
        .then(res => {
            if (!res.ok) return res.json().then(err => { throw new Error(err.error || 'Server error') });
            return res.json();
        })
        .then(data => {
            showToast('Fit rankings computed successfully!', 'success');
            renderJDRankings(data);
        })
        .catch(err => {
            showToast(err.message, 'error');
            console.error(err);
        })
        .finally(() => {
            button.disabled = false;
            button.innerHTML = '<i class="fa-solid fa-rotate-right"></i> Compute Fit Rankings';
        });
    });

    function renderJDRankings(data) {
        document.getElementById('jd-empty-state').classList.add('hidden');
        const container = document.getElementById('jd-rankings-container');
        container.innerHTML = '';
        container.classList.remove('hidden');

        // Scroll to rankings
        container.scrollIntoView({ behavior: 'smooth' });

        data.rankings.forEach((cand, idx) => {
            const fitScore = Math.round(cand.match_score);
            let fitClass = 'low-match';
            if (fitScore >= 70) fitClass = 'high-match';
            else if (fitScore >= 40) fitClass = 'mid-match';

            const card = document.createElement('div');
            card.className = 'ranking-card';
            
            // Skill lists
            const matchedSkillsHtml = cand.matched_skills.length > 0 
                ? cand.matched_skills.map(s => `<span class="matched-skill">${s}</span>`).join('')
                : '<span class="subtext">No overlapping skills</span>';

            const missingSkillsHtml = cand.missing_skills.length > 0 
                ? cand.missing_skills.map(s => `<span class="missing-skill">${s}</span>`).join('')
                : '<span class="subtext">None</span>';

            card.innerHTML = `
                <div class="rank-card-header">
                    <div class="rank-badge">
                        <span class="rank-number">${idx + 1}</span>
                        <span class="rank-card-name" title="${cand.filename}">${cand.filename}</span>
                    </div>
                    <span class="match-percentage-badge ${fitClass}">
                        <i class="fa-solid fa-gauge-high"></i> ${fitScore}% FIT
                    </span>
                </div>
                
                <div class="rank-card-body-details">
                    <span><strong>ML Category:</strong> ${cand.category} (${Math.round(cand.confidence*100)}% conf)</span>
                    <span><strong>Email:</strong> ${cand.contact.email}</span>
                    <span><strong>Phone:</strong> ${cand.contact.phone}</span>
                </div>

                <div class="skills-matcher-analysis">
                    <div class="matcher-tag-group">
                        <span class="matcher-group-label"><i class="fa-solid fa-check text-accent"></i> Matching Skills</span>
                        ${matchedSkillsHtml}
                    </div>
                    <div class="matcher-tag-group">
                        <span class="matcher-group-label"><i class="fa-solid fa-triangle-exclamation text-danger"></i> Missing Skills</span>
                        ${missingSkillsHtml}
                    </div>
                </div>
            `;
            container.appendChild(card);
        });
    }

    // ----------------------------------------------------
    // TAB 4: Model Insights & Diagnostics
    // ----------------------------------------------------
    let modelDiagnosticsData = {};
    let diagnosticsChart = null;

    function fetchModelDiagnostics() {
        const select = document.getElementById('diag-category-select');
        select.innerHTML = '<option disabled selected>Fetching model weights...</option>';
        
        fetch('/api/model_info')
            .then(res => res.json())
            .then(data => {
                modelDiagnosticsData = data.top_words;
                
                // Populate selector dropdown
                select.innerHTML = '';
                data.classes.forEach(cls => {
                    const opt = document.createElement('option');
                    opt.value = cls;
                    opt.textContent = cls;
                    if (cls === 'Accountant') opt.selected = true; // default
                    select.appendChild(opt);
                });

                // Set change listener
                select.onchange = () => {
                    renderDiagnostics(select.value);
                };

                // Draw initial category weights
                renderDiagnostics('Accountant');
            })
            .catch(err => {
                showToast('Failed to load model diagnostics.', 'error');
                select.innerHTML = '<option disabled>Error loading data</option>';
                console.error(err);
            });
    }

    function renderDiagnostics(category) {
        const wordsData = modelDiagnosticsData[category] || [];
        
        document.getElementById('diag-chart-title').textContent = `${category} - Top Contributing Words`;

        // Render List Panel
        const listContainer = document.getElementById('diag-words-list');
        listContainer.innerHTML = '';

        if (wordsData.length === 0) {
            listContainer.innerHTML = '<p class="subtext text-center py-20">No terms mapped for this category.</p>';
            return;
        }

        wordsData.forEach(w => {
            const item = document.createElement('div');
            item.className = 'association-item';
            item.innerHTML = `
                <span class="association-word">${w.word}</span>
                <span class="association-weight-badge">+${w.weight.toFixed(4)}</span>
            `;
            listContainer.appendChild(item);
        });

        // Draw horizontal bar chart of weights
        const labels = wordsData.slice(0, 15).map(w => w.word);
        const weights = wordsData.slice(0, 15).map(w => w.weight);

        if (diagnosticsChart) {
            diagnosticsChart.destroy();
        }

        const ctx = document.getElementById('diagnosticWeightsChart').getContext('2d');
        
        const gradient = ctx.createLinearGradient(0, 0, 400, 0);
        gradient.addColorStop(0, '#00f2fe');
        gradient.addColorStop(1, '#4facfe');

        diagnosticsChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Feature Weight',
                    data: weights,
                    backgroundColor: gradient,
                    borderColor: 'rgba(255,255,255,0.05)',
                    borderWidth: 1,
                    borderRadius: 4,
                    barThickness: 12
                }]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: '#161830',
                        titleColor: '#fff',
                        bodyColor: '#9ba0be',
                        borderColor: '#00f2fe',
                        borderWidth: 1,
                        callbacks: {
                            label: function(context) {
                                return ` Weight: ${context.parsed.x.toFixed(4)}`;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { color: 'rgba(255, 255, 255, 0.05)', drawBorder: false },
                        ticks: { color: '#9ba0be' }
                    },
                    y: {
                        grid: { display: false, drawBorder: false },
                        ticks: { color: '#f1f3f9', font: { family: 'Plus Jakarta Sans', weight: '500' } }
                    }
                }
            }
        });
    }
});
