document.addEventListener('DOMContentLoaded', () => {
    // Page State Management
    let modelMetadata = null;
    let historicalData = null;
    let currentOverviewGranularity = 'monthly';

    // Chart Instances
    let historyChartInstance = null;
    let forecastChartInstance = null;
    let simulationChartInstance = null;
    let trendChartInstance = null;
    let weeklyChartInstance = null;
    let yearlyChartInstance = null;

    // DOM Elements
    const tabButtons = document.querySelectorAll('.sidebar-menu .menu-item');
    const tabContents = document.querySelectorAll('.tab-content');
    const pageTitle = document.getElementById('page-title');
    const pageSubtitle = document.getElementById('page-subtitle');
    const modelStatusText = document.getElementById('model-status-text');

    // Overview Elements
    const overviewTotalSales = document.getElementById('overview-total-sales');
    const overviewTotalOrders = document.getElementById('overview-total-orders');
    const overviewAvgOrder = document.getElementById('overview-avg-order');
    const overviewAvgDaily = document.getElementById('overview-avg-daily');
    const peakDatesBody = document.getElementById('peak-dates-body');
    const granularityButtons = document.querySelectorAll('.granularity-toggle .btn-toggle');

    // Forecast Elements
    const forecasterForm = document.getElementById('forecaster-form');
    const forecastHorizon = document.getElementById('forecast-horizon');
    const forecastGranularity = document.getElementById('forecast-granularity');
    const forecastChartLoader = document.getElementById('forecast-chart-loader');
    const forecastChartCanvas = document.getElementById('chart-forecast');
    const forecastHighlightsBox = document.getElementById('forecast-highlights-box');
    const fcSales = document.getElementById('fc-highlight-sales');
    const fcOrders = document.getElementById('fc-highlight-orders');
    const fcAvgTicket = document.getElementById('fc-highlight-avg-ticket');
    const fcGrowth = document.getElementById('fc-highlight-growth');
    const fcGrowthContainer = document.getElementById('fc-growth-container');

    // Simulator Elements
    const simulatorForm = document.getElementById('simulator-form');
    const valBoostInput = document.getElementById('sim-value-boost');
    const valBoostHint = document.getElementById('val-boost-hint');
    const overrideOrdersToggle = document.getElementById('sim-override-orders-toggle');
    const ordersInputPanel = document.getElementById('sim-orders-input-panel');
    const customOrdersInput = document.getElementById('sim-custom-orders');
    const simPlaceholder = document.getElementById('sim-placeholder');
    const simResultsDisplay = document.getElementById('sim-results-display');
    const simTotalSales = document.getElementById('sim-total-sales');
    const simTotalOrders = document.getElementById('sim-total-orders');
    const simAvgTicket = document.getElementById('sim-avg-ticket');
    const simSpanDays = document.getElementById('sim-span-days');

    // Toast Container
    const notificationArea = document.getElementById('notification-area');

    // Global Chart.js styling configurations
    Chart.defaults.color = '#94a3b8';
    Chart.defaults.font.family = 'Plus Jakarta Sans';
    Chart.defaults.font.size = 11;

    // --- TAB ROUTING ---
    const tabHeaders = {
        'overview': { title: 'Sales Overview', subtitle: 'Analyze historical retail trends, transaction averages, and revenue statistics.' },
        'forecaster': { title: 'Sales Forecaster', subtitle: 'Project revenue trajectories into the future using machine learning forecasts.' },
        'simulator': { title: 'What-If Scenario Simulator', subtitle: 'Configure volume and valuation modifiers to project custom sales campaigns.' },
        'insights': { title: 'Prophet Engine Insights', subtitle: 'Decompose the machine learning model into its trend and seasonal components.' }
    };

    tabButtons.forEach(button => {
        button.addEventListener('click', () => {
            const targetTab = button.dataset.tab;
            
            tabButtons.forEach(btn => btn.classList.remove('active'));
            button.classList.add('active');
            
            tabContents.forEach(content => {
                if (content.id === `tab-${targetTab}`) {
                    content.classList.add('active');
                } else {
                    content.classList.remove('active');
                }
            });

            if (tabHeaders[targetTab]) {
                pageTitle.textContent = tabHeaders[targetTab].title;
                pageSubtitle.textContent = tabHeaders[targetTab].subtitle;
            }

            // Trigger specific page initializations if required
            if (targetTab === 'insights') {
                loadModelInsights();
            } else if (targetTab === 'forecaster') {
                // Pre-trigger forecast if not yet done
                if (!forecastChartInstance) {
                    runForecastInference();
                }
            }
        });
    });

    // --- HELPER UTILITIES ---
    function formatCurrency(val) {
        return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(val);
    }

    function formatNumber(val) {
        return new Intl.NumberFormat('en-US').format(val);
    }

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
        
        setTimeout(() => {
            toast.style.animation = 'slideIn 0.3s ease reverse';
            toast.addEventListener('animationend', () => {
                toast.remove();
            });
        }, 4000);
    }

    // --- INITIAL DATA LOAD (OVERVIEW) ---
    async function loadOverviewData() {
        try {
            // Load Model Info
            const modelInfoRes = await fetch('/api/model_info');
            if (modelInfoRes.ok) {
                modelMetadata = await modelInfoRes.json();
                modelStatusText.textContent = `Active (${modelMetadata.history_date_range.start.split('-')[0]}-${modelMetadata.history_date_range.end.split('-')[0]})`;
            }

            // Load Historical Data
            await fetchHistoryData(currentOverviewGranularity);
            showToast('Sales database loaded successfully!', 'success');
        } catch (err) {
            console.error(err);
            showToast('Failed to contact Flask model API.', 'danger');
        }
    }

    async function fetchHistoryData(granularity) {
        try {
            const historyRes = await fetch(`/api/history?granularity=${granularity}`);
            if (!historyRes.ok) throw new Error('Failed to load history');

            const data = await historyRes.json();
            historicalData = data.history;
            const stats = data.stats;

            // Update KPI cards
            overviewTotalSales.textContent = formatCurrency(stats.total_sales);
            overviewTotalOrders.textContent = formatNumber(stats.total_orders);
            overviewAvgOrder.textContent = formatCurrency(stats.avg_order_value);
            overviewAvgDaily.textContent = formatCurrency(stats.avg_daily_sales);

            // Populate Peak Sales Table (needs daily granularity, let's fetch daily records once for it)
            fetchPeakSalesTable();

            // Plot historical line
            plotHistoryChart(data.history, granularity);
        } catch (err) {
            console.error(err);
            showToast(`Error: ${err.message}`, 'danger');
        }
    }

    async function fetchPeakSalesTable() {
        try {
            const peakRes = await fetch('/api/history?granularity=daily');
            if (peakRes.ok) {
                const data = await peakRes.json();
                const sortedDaily = data.history
                    .sort((a, b) => b.sales - a.sales)
                    .slice(0, 5);

                peakDatesBody.innerHTML = '';
                sortedDaily.forEach(row => {
                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                        <td style="font-weight: 500;">${row.ds}</td>
                        <td class="text-emerald font-semibold">${formatCurrency(row.sales)}</td>
                        <td>${row.orders} orders</td>
                        <td style="color: var(--text-secondary);">${formatCurrency(row.avg_order)}</td>
                    `;
                    peakDatesBody.appendChild(tr);
                });
            }
        } catch (err) {
            console.error("Peak sales error:", err);
        }
    }

    // --- CHART PLOTTING ---
    function plotHistoryChart(historyList, granularity) {
        const ctx = document.getElementById('chart-history').getContext('2d');
        if (historyChartInstance) historyChartInstance.destroy();

        const labels = historyList.map(h => h.ds);
        const revenue = historyList.map(h => h.sales);
        const ticketSize = historyList.map(h => h.avg_order);

        historyChartInstance = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'Gross Revenue',
                        data: revenue,
                        borderColor: '#10b981',
                        backgroundColor: 'rgba(16, 185, 129, 0.05)',
                        borderWidth: 2,
                        pointRadius: granularity === 'monthly' ? 4 : 1,
                        pointHoverRadius: 6,
                        fill: true,
                        yAxisID: 'y'
                    },
                    {
                        label: 'Avg Ticket Size',
                        data: ticketSize,
                        borderColor: '#8b5cf6',
                        borderWidth: 1.5,
                        borderDash: [5, 5],
                        pointRadius: 0,
                        fill: false,
                        yAxisID: 'yAvg'
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    mode: 'index',
                    intersect: false
                },
                plugins: {
                    legend: {
                        position: 'top',
                        labels: { color: '#94a3b8' }
                    },
                    tooltip: {
                        padding: 12,
                        backgroundColor: 'rgba(15, 23, 42, 0.9)',
                        borderColor: 'rgba(255,255,255,0.08)',
                        borderWidth: 1
                    }
                },
                scales: {
                    x: {
                        grid: { color: 'rgba(255, 255, 255, 0.03)' },
                        ticks: {
                            color: '#64748b',
                            maxTicksLimit: granularity === 'monthly' ? 12 : 16
                        }
                    },
                    y: {
                        title: { display: true, text: 'Revenue (₹)', color: '#94a3b8' },
                        grid: { color: 'rgba(255, 255, 255, 0.03)' },
                        ticks: { color: '#64748b' }
                    },
                    yAvg: {
                        position: 'right',
                        title: { display: true, text: 'Ticket Size (₹)', color: '#94a3b8' },
                        grid: { drawOnChartArea: false },
                        ticks: { color: '#64748b' }
                    }
                }
            }
        });
    }

    // Bind Overview Granularity Toggles
    granularityButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            granularityButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            currentOverviewGranularity = btn.dataset.granularity;
            fetchHistoryData(currentOverviewGranularity);
        });
    });

    // --- FORECAST TAB ENGINE ---
    forecasterForm.addEventListener('submit', (e) => {
        e.preventDefault();
        runForecastInference();
    });

    async function runForecastInference() {
        const horizon = parseInt(forecastHorizon.value);
        const granularity = forecastGranularity.value;

        // Visual loading transition
        forecastChartCanvas.classList.add('hidden');
        forecastHighlightsBox.classList.add('hidden');
        forecastChartLoader.classList.remove('hidden');

        try {
            // 1. Fetch Forecast
            const fcRes = await fetch('/api/forecast', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ periods: horizon, granularity: granularity })
            });

            if (!fcRes.ok) throw new Error('Forecast API failed');
            const result = await fcRes.json();

            // 2. Fetch trailing history for visual transition
            // We fetch daily, weekly, or monthly based on target granularity to ensure continuous line charting.
            const histRes = await fetch(`/api/history?granularity=${granularity}`);
            const histResult = await histRes.json();
            
            // Slice the history to show the last 6 months of training data leading into the forecast
            let sliceLen = granularity === 'daily' ? 120 : (granularity === 'weekly' ? 24 : 12);
            const historyTail = histResult.history.slice(-sliceLen);

            // 3. Update summary metrics
            fcSales.textContent = formatCurrency(result.summary.forecast_sales);
            fcOrders.textContent = formatNumber(result.summary.forecast_orders);
            fcAvgTicket.textContent = formatCurrency(result.summary.avg_order_value);
            
            // Format growth
            const growth = result.summary.growth_rate_pct;
            if (growth > 0) {
                fcGrowth.className = 'highlight-val text-emerald';
                fcGrowth.innerHTML = `<i class="fa-solid fa-arrow-trend-up"></i> +${growth}%`;
            } else if (growth < 0) {
                fcGrowth.className = 'highlight-val text-danger';
                fcGrowth.innerHTML = `<i class="fa-solid fa-arrow-trend-down"></i> ${growth}%`;
            } else {
                fcGrowth.className = 'highlight-val text-muted';
                fcGrowth.innerHTML = `0.00%`;
            }

            // Plot forecast
            plotForecastChart(historyTail, result.forecast, granularity);

            // Display components
            forecastChartLoader.classList.add('hidden');
            forecastChartCanvas.classList.remove('hidden');
            forecastHighlightsBox.classList.remove('hidden');
            showToast('Predictive forecast generated!', 'success');

        } catch (err) {
            console.error(err);
            forecastChartLoader.innerHTML = `
                <i class="fa-solid fa-circle-exclamation text-danger" style="font-size: 28px;"></i>
                <p>Forecasting error: ${err.message}</p>
            `;
            showToast('Forecaster engine failed.', 'danger');
        }
    }

    function plotForecastChart(historyTail, forecastList, granularity) {
        const ctx = document.getElementById('chart-forecast').getContext('2d');
        if (forecastChartInstance) forecastChartInstance.destroy();

        // Stitch history dates and forecast dates together
        const histLabels = historyTail.map(h => h.ds);
        const fcLabels = forecastList.map(f => f.ds);
        const combinedLabels = [...histLabels, ...fcLabels];

        // Format historical line
        const histRevenue = historyTail.map(h => h.sales);
        const emptyForecastPadding = new Array(forecastList.length).fill(null);
        const actualDataset = [...histRevenue, ...emptyForecastPadding];

        // Format forecast line (starts with nulls for history dates, then joins forecast)
        const emptyHistoryPadding = new Array(historyTail.length).fill(null);
        // Connect the last history point to the first forecast point visually
        if (historyTail.length > 0 && forecastList.length > 0) {
            emptyHistoryPadding[emptyHistoryPadding.length - 1] = historyTail[historyTail.length - 1].sales;
        }

        const fcRevenue = forecastList.map(f => f.sales);
        const forecastDataset = [...emptyHistoryPadding, ...fcRevenue];

        // Bounds datasets
        const fcUpper = forecastList.map(f => f.sales_upper);
        const fcLower = forecastList.map(f => f.sales_lower);

        const upperDataset = [...emptyHistoryPadding, ...fcUpper];
        const lowerDataset = [...emptyHistoryPadding, ...fcLower];

        forecastChartInstance = new Chart(ctx, {
            type: 'line',
            data: {
                labels: combinedLabels,
                datasets: [
                    {
                        label: 'Historical Sales',
                        data: actualDataset,
                        borderColor: '#10b981',
                        backgroundColor: 'transparent',
                        borderWidth: 2,
                        pointRadius: 0,
                        fill: false
                    },
                    {
                        label: 'Prophet Forecast (yhat)',
                        data: forecastDataset,
                        borderColor: '#6366f1',
                        backgroundColor: 'transparent',
                        borderWidth: 2,
                        pointRadius: 0,
                        fill: false
                    },
                    {
                        label: 'Forecast Upper Bound',
                        data: upperDataset,
                        borderColor: 'transparent',
                        backgroundColor: 'transparent',
                        pointRadius: 0,
                        fill: false
                    },
                    {
                        label: 'Forecast Lower Bound (80% CI)',
                        data: lowerDataset,
                        borderColor: 'transparent',
                        backgroundColor: 'rgba(99, 102, 241, 0.1)',
                        pointRadius: 0,
                        fill: '-1' // Fills the space to the upper bound
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    mode: 'index',
                    intersect: false
                },
                plugins: {
                    legend: {
                        position: 'top',
                        labels: {
                            color: '#94a3b8',
                            // Hide bounds from legends clutter
                            filter: function(item) {
                                return item.text !== 'Forecast Upper Bound' && item.text !== 'Forecast Lower Bound (80% CI)';
                            }
                        }
                    },
                    tooltip: {
                        padding: 12,
                        backgroundColor: 'rgba(15, 23, 42, 0.9)',
                        borderColor: 'rgba(255,255,255,0.08)',
                        borderWidth: 1
                    }
                },
                scales: {
                    x: {
                        grid: { color: 'rgba(255, 255, 255, 0.02)' },
                        ticks: {
                            color: '#64748b',
                            maxTicksLimit: granularity === 'monthly' ? 12 : 16
                        }
                    },
                    y: {
                        title: { display: true, text: 'Sales Revenue (₹)', color: '#94a3b8' },
                        grid: { color: 'rgba(255, 255, 255, 0.02)' },
                        ticks: { color: '#64748b' }
                    }
                }
            }
        });
    }

    // --- WHAT-IF SIMULATOR ENGINE ---
    // Handle Valuation boost slider label hint update
    valBoostInput.addEventListener('input', (e) => {
        const val = parseInt(e.target.value);
        valBoostHint.textContent = val >= 0 ? `+${val}%` : `${val}%`;
        
        if (val > 0) {
            valBoostHint.style.color = 'var(--color-success)';
        } else if (val < 0) {
            valBoostHint.style.color = 'var(--color-danger)';
        } else {
            valBoostHint.style.color = 'var(--color-primary)';
        }
    });

    // Handle Volume constraint panel slide out
    overrideOrdersToggle.addEventListener('change', (e) => {
        if (e.target.checked) {
            ordersInputPanel.classList.remove('hidden');
        } else {
            ordersInputPanel.classList.add('hidden');
        }
    });

    simulatorForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const startDate = document.getElementById('sim-start-date').value;
        const endDate = document.getElementById('sim-end-date').value;
        const boost = parseInt(valBoostInput.value);
        const overrideVolume = overrideOrdersToggle.checked;
        const customVolumeVal = parseInt(customOrdersInput.value);

        // Form validation
        if (new Date(startDate) > new Date(endDate)) {
            showToast('Start date must precede the end date.', 'danger');
            return;
        }

        const runBtn = document.getElementById('btn-run-simulation');
        const originalHtml = runBtn.innerHTML;
        runBtn.disabled = true;
        runBtn.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin"></i> Simulating...`;

        try {
            const payload = {
                start_date: startDate,
                end_date: endDate,
                value_boost: boost
            };
            if (overrideVolume) {
                payload.custom_daily_orders = customVolumeVal;
            }

            const simRes = await fetch('/api/simulate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!simRes.ok) {
                const errData = await simRes.json();
                throw new Error(errData.error || 'Simulation failed');
            }

            const result = await simRes.json();

            // Populate metrics
            simTotalSales.textContent = formatCurrency(result.summary.total_sales);
            simTotalOrders.textContent = formatNumber(result.summary.total_orders);
            simAvgTicket.textContent = formatCurrency(result.summary.avg_order_value);
            simSpanDays.textContent = `${result.summary.days_simulated} days`;

            // Draw simulation chart
            plotSimulationChart(result.simulation);

            // Toggle layout
            simPlaceholder.classList.add('hidden');
            simResultsDisplay.classList.remove('hidden');
            showToast('Scenario simulation completed successfully!', 'success');

        } catch (err) {
            console.error(err);
            showToast(`Simulation Error: ${err.message}`, 'danger');
        } finally {
            runBtn.disabled = false;
            runBtn.innerHTML = originalHtml;
        }
    });

    function plotSimulationChart(simList) {
        const ctx = document.getElementById('chart-simulation').getContext('2d');
        if (simulationChartInstance) simulationChartInstance.destroy();

        const labels = simList.map(s => s.ds);
        const sales = simList.map(s => s.sales);
        const orders = simList.map(s => s.orders);

        simulationChartInstance = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'Projected Daily Sales',
                        data: sales,
                        borderColor: '#8b5cf6',
                        backgroundColor: 'rgba(139, 92, 246, 0.05)',
                        borderWidth: 2,
                        pointRadius: simList.length < 60 ? 3 : 0,
                        fill: true,
                        yAxisID: 'y'
                    },
                    {
                        label: 'Projected Orders Count',
                        data: orders,
                        borderColor: '#f59e0b',
                        borderWidth: 1.5,
                        borderDash: [4, 4],
                        pointRadius: 0,
                        fill: false,
                        yAxisID: 'yOrders'
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    mode: 'index',
                    intersect: false
                },
                plugins: {
                    legend: {
                        position: 'top',
                        labels: { color: '#94a3b8' }
                    }
                },
                scales: {
                    x: {
                        grid: { color: 'rgba(255, 255, 255, 0.02)' },
                        ticks: {
                            color: '#64748b',
                            maxTicksLimit: 12
                        }
                    },
                    y: {
                        title: { display: true, text: 'Daily Sales (₹)', color: '#94a3b8' },
                        grid: { color: 'rgba(255, 255, 255, 0.02)' },
                        ticks: { color: '#64748b' }
                    },
                    yOrders: {
                        position: 'right',
                        title: { display: true, text: 'Daily Orders Count', color: '#94a3b8' },
                        grid: { drawOnChartArea: false },
                        ticks: { color: '#64748b' }
                    }
                }
            }
        });
    }

    // --- MODEL INSIGHTS COMPONENTS ---
    async function loadModelInsights() {
        // Load insights if not already plotted
        if (trendChartInstance && weeklyChartInstance && yearlyChartInstance) return;

        try {
            const insightsRes = await fetch('/api/insights');
            if (!insightsRes.ok) throw new Error('Insights failed to load');
            const data = await insightsRes.json();

            plotTrendChart(data.trend);
            plotWeeklySeasonalityChart(data.weekly_seasonality);
            plotYearlySeasonalityChart(data.yearly_seasonality);
            
            showToast('Loaded model coefficients and seasonality factors!', 'success');
        } catch (err) {
            console.error(err);
            showToast('Failed to decompose model components.', 'danger');
        }
    }

    function plotTrendChart(trendList) {
        const ctx = document.getElementById('chart-insight-trend').getContext('2d');
        if (trendChartInstance) trendChartInstance.destroy();

        trendChartInstance = new Chart(ctx, {
            type: 'line',
            data: {
                labels: trendList.map(t => t.ds),
                datasets: [{
                    label: 'Trend Growth g(t)',
                    data: trendList.map(t => t.trend),
                    borderColor: '#6366f1',
                    backgroundColor: 'rgba(99, 102, 241, 0.05)',
                    borderWidth: 2.5,
                    pointRadius: 0,
                    fill: true
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: {
                        grid: { color: 'rgba(255, 255, 255, 0.02)' },
                        ticks: { color: '#64748b', maxTicksLimit: 6 }
                    },
                    y: {
                        grid: { color: 'rgba(255, 255, 255, 0.02)' },
                        ticks: { color: '#64748b' }
                    }
                }
            }
        });
    }

    function plotWeeklySeasonalityChart(weeklyList) {
        const ctx = document.getElementById('chart-insight-weekly').getContext('2d');
        if (weeklyChartInstance) weeklyChartInstance.destroy();

        // Reorder list starting from Monday
        const dowOrder = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
        const sortedWeekly = [...weeklyList].sort((a, b) => dowOrder.indexOf(a.day) - dowOrder.indexOf(b.day));

        weeklyChartInstance = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: sortedWeekly.map(w => w.day.substring(0, 3)),
                datasets: [{
                    label: 'Valuation Effect (₹)',
                    data: sortedWeekly.map(w => w.weekly_effect),
                    backgroundColor: sortedWeekly.map(w => w.weekly_effect >= 0 ? 'rgba(16, 185, 129, 0.7)' : 'rgba(239, 68, 68, 0.7)'),
                    borderColor: sortedWeekly.map(w => w.weekly_effect >= 0 ? '#10b981' : '#ef4444'),
                    borderWidth: 1.5,
                    borderRadius: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { color: '#64748b' }
                    },
                    y: {
                        grid: { color: 'rgba(255, 255, 255, 0.02)' },
                        ticks: { color: '#64748b' }
                    }
                }
            }
        });
    }

    function plotYearlySeasonalityChart(yearlyList) {
        const ctx = document.getElementById('chart-insight-yearly').getContext('2d');
        if (yearlyChartInstance) yearlyChartInstance.destroy();

        yearlyChartInstance = new Chart(ctx, {
            type: 'line',
            data: {
                labels: yearlyList.map(y => y.month.substring(0, 3)),
                datasets: [{
                    label: 'Valuation Effect (₹)',
                    data: yearlyList.map(y => y.yearly_effect),
                    borderColor: '#a855f7',
                    backgroundColor: 'rgba(168, 85, 247, 0.05)',
                    borderWidth: 2,
                    pointRadius: 4,
                    fill: true
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { color: '#64748b' }
                    },
                    y: {
                        grid: { color: 'rgba(255, 255, 255, 0.02)' },
                        ticks: { color: '#64748b' }
                    }
                }
            }
        });
    }

    // --- APPLICATION STARTUP ---
    loadOverviewData();
});
