document.addEventListener('DOMContentLoaded', () => {
    // Input Fields
    const gender = document.getElementById('gender');
    const seniorCitizen = document.getElementById('SeniorCitizen');
    const partner = document.getElementById('Partner');
    const dependents = document.getElementById('Dependents');
    const phoneService = document.getElementById('PhoneService');
    const multipleLines = document.getElementById('MultipleLines');
    const internetService = document.getElementById('InternetService');
    const onlineSecurity = document.getElementById('OnlineSecurity');
    const onlineBackup = document.getElementById('OnlineBackup');
    const deviceProtection = document.getElementById('DeviceProtection');
    const techSupport = document.getElementById('TechSupport');
    const streamingTV = document.getElementById('StreamingTV');
    const streamingMovies = document.getElementById('StreamingMovies');
    const contract = document.getElementById('Contract');
    const paperlessBilling = document.getElementById('PaperlessBilling');
    const paymentMethod = document.getElementById('PaymentMethod');
    
    // Sliders & Value Badges
    const tenureSlider = document.getElementById('tenure');
    const monthlySlider = document.getElementById('MonthlyCharges');
    const totalSlider = document.getElementById('TotalCharges');
    
    const tenureVal = document.getElementById('tenure-val');
    const monthlyVal = document.getElementById('MonthlyCharges-val');
    const totalVal = document.getElementById('TotalCharges-val');
    
    // Auto-calc Lock Button
    const lockBtn = document.getElementById('lock-total-btn');
    let totalLocked = true; // Auto-calc by default

    // Prediction Output Elements
    const resultsPanel = document.getElementById('results-panel');
    const scoreDisplay = document.getElementById('result-score');
    const badgeDisplay = document.getElementById('result-badge');
    const gaugeFill = document.getElementById('gauge-fill');
    const insightText = document.getElementById('insight-text');

    // Factor Breakdown Elements
    const weightContract = document.getElementById('weight-contract');
    const weightCharges = document.getElementById('weight-charges');
    const weightTenure = document.getElementById('weight-tenure');
    
    const impactContract = document.getElementById('impact-contract');
    const impactCharges = document.getElementById('impact-charges');
    const impactTenure = document.getElementById('impact-tenure');

    // Toggle TotalCharges lock state
    lockBtn.addEventListener('click', () => {
        totalLocked = !totalLocked;
        if (totalLocked) {
            lockBtn.innerText = 'Auto-calc 🔒';
            lockBtn.classList.remove('btn-outline-warning');
            lockBtn.classList.add('btn-outline-info');
            totalSlider.disabled = true;
            syncTotalCharges();
        } else {
            lockBtn.innerText = 'Manual 🔓';
            lockBtn.classList.remove('btn-outline-info');
            lockBtn.classList.add('btn-outline-warning');
            totalSlider.disabled = false;
        }
        fetchPrediction();
    });

    // Helper to calculate total charges based on monthly charges and tenure
    function syncTotalCharges() {
        if (totalLocked) {
            const tenure = parseInt(tenureSlider.value);
            const monthly = parseFloat(monthlySlider.value);
            const calculatedTotal = tenure * monthly;
            totalSlider.value = calculatedTotal.toFixed(0);
        }
    }

    // Update Slider Labels
    function updateLabels() {
        tenureVal.innerText = `${tenureSlider.value} ${tenureSlider.value == 1 ? 'month' : 'months'}`;
        monthlyVal.innerText = `₹${parseFloat(monthlySlider.value).toFixed(2)}`;
        totalVal.innerText = `₹${parseFloat(totalSlider.value).toFixed(2)}`;
    }

    // Main API Call
    async function fetchPrediction() {
        if (resultsPanel) {
            resultsPanel.classList.add('shimmer');
        }

        // Package all 19 columns
        const payload = {
            gender: gender.value,
            SeniorCitizen: parseInt(seniorCitizen.value),
            Partner: partner.value,
            Dependents: dependents.value,
            tenure: parseInt(tenureSlider.value),
            PhoneService: phoneService.value,
            MultipleLines: multipleLines.value,
            InternetService: internetService.value,
            OnlineSecurity: onlineSecurity.value,
            OnlineBackup: onlineBackup.value,
            DeviceProtection: deviceProtection.value,
            TechSupport: techSupport.value,
            StreamingTV: streamingTV.value,
            StreamingMovies: streamingMovies.value,
            Contract: contract.value,
            PaperlessBilling: paperlessBilling.value,
            PaymentMethod: paymentMethod.value,
            MonthlyCharges: parseFloat(monthlySlider.value),
            TotalCharges: parseFloat(totalSlider.value)
        };

        try {
            const response = await fetch('/predict', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                throw new Error('API request failed');
            }

            const data = await response.json();
            if (data.success) {
                updateUI(data.churn_probability, payload);
            }
        } catch (error) {
            console.error('Error fetching prediction:', error);
            insightText.innerText = "Error contacting prediction server. Verify app.py is running on localhost.";
        } finally {
            if (resultsPanel) {
                resultsPanel.classList.remove('shimmer');
            }
        }
    }

    // Update frontend charts and texts
    function updateUI(probability, inputs) {
        // 1. Animate Probability score text
        const startScore = parseFloat(scoreDisplay.innerText) || 0;
        const endScore = probability;
        const duration = 500; // ms
        const startTime = performance.now();

        function animateScore(now) {
            const elapsed = now - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const currentScore = startScore + (endScore - startScore) * progress;
            scoreDisplay.innerText = `${currentScore.toFixed(1)}%`;

            if (progress < 1) {
                requestAnimationFrame(animateScore);
            } else {
                scoreDisplay.innerText = `${endScore.toFixed(1)}%`;
            }
        }
        requestAnimationFrame(animateScore);

        // 2. Animate Circular SVG Gauge
        const radius = 90;
        const circumference = 2 * Math.PI * radius; // 565.48
        const percent = probability / 100;
        const offset = circumference - (percent * circumference);
        gaugeFill.style.strokeDashoffset = offset;

        // 3. Update Risk Category Badges
        badgeDisplay.className = 'badge';
        if (probability >= 75) {
            badgeDisplay.innerText = 'Critical Risk';
            badgeDisplay.classList.add('badge-critical');
        } else if (probability >= 50) {
            badgeDisplay.innerText = 'High Risk';
            badgeDisplay.classList.add('badge-high');
        } else if (probability >= 25) {
            badgeDisplay.innerText = 'Medium Risk';
            badgeDisplay.classList.add('badge-medium');
        } else {
            badgeDisplay.innerText = 'Low Risk';
            badgeDisplay.classList.add('badge-low');
        }

        // 4. Update Key Factor Visual Bars
        // Factor A: Contract stability
        if (inputs.Contract === 'Month-to-month') {
            weightContract.innerText = 'High Churn Driver (Month-to-month)';
            impactContract.style.width = '90%';
            impactContract.style.background = 'linear-gradient(90deg, #f43f5e, #ef4444)';
        } else if (inputs.Contract === 'One year') {
            weightContract.innerText = 'Medium Stable (1 year)';
            impactContract.style.width = '45%';
            impactContract.style.background = 'linear-gradient(90deg, #eab308, #f97316)';
        } else {
            weightContract.innerText = 'Highly Stable (2 year)';
            impactContract.style.width = '10%';
            impactContract.style.background = 'linear-gradient(90deg, #10b981, #059669)';
        }

        // Factor B: Charges
        const chargeValue = inputs.MonthlyCharges;
        weightCharges.innerText = `₹${chargeValue.toFixed(2)} / month`;
        if (chargeValue >= 85) {
            impactCharges.style.width = '85%';
            impactCharges.style.background = 'linear-gradient(90deg, #f43f5e, #f97316)';
        } else if (chargeValue >= 45) {
            impactCharges.style.width = '50%';
            impactCharges.style.background = 'linear-gradient(90deg, #eab308, #f59e0b)';
        } else {
            impactCharges.style.width = '20%';
            impactCharges.style.background = 'linear-gradient(90deg, #10b981, #10b981)';
        }

        // Factor C: Tenure loyalty
        const tenureValue = inputs.tenure;
        weightTenure.innerText = `${tenureValue} ${tenureValue == 1 ? 'month' : 'months'}`;
        if (tenureValue <= 12) {
            impactTenure.style.width = '85%'; // High churn contribution because low tenure
            impactTenure.style.background = 'linear-gradient(90deg, #f43f5e, #ef4444)';
        } else if (tenureValue <= 48) {
            impactTenure.style.width = '45%';
            impactTenure.style.background = 'linear-gradient(90deg, #eab308, #f97316)';
        } else {
            impactTenure.style.width = '10%'; // Low churn contribution
            impactTenure.style.background = 'linear-gradient(90deg, #10b981, #059669)';
        }

        // 5. Generate Contextual Business Retention Advice
        let advice = "";
        if (inputs.Contract === 'Month-to-month' && probability >= 40) {
            advice = "⚠️ Contract alert! Month-to-month contracts are the strongest churn triggers. Offer a 15% discount if they commit to a 1-year contract.";
        } else if (inputs.InternetService === 'Fiber optic' && inputs.OnlineSecurity === 'No' && inputs.TechSupport === 'No') {
            advice = "🔧 High-speed Fiber customers without Tech Support or Online Security report higher setups frustrations. Bundle 3 months of free security services.";
        } else if (inputs.tenure <= 6 && inputs.PaymentMethod === 'Electronic check') {
            advice = "💳 Early-stage customers paying via Electronic Check have high transaction friction. Pitch credit card Auto-pay for a ₹400 monthly bill credit.";
        } else if (probability >= 70) {
            advice = "🚨 Critical retention intervention required! Customer is showing severe churn indicators. Escalate to the loyalty team to offer a special bundle deal.";
        } else if (probability < 20) {
            advice = "✅ Loyal profile! Highly stable tenure and low risk. Target this customer for a premium multi-line upgrade or add-on movie package promotion.";
        } else {
            advice = "📊 Stable status. Regularly monitor monthly charge adjustments. Pitch paperless billing automatic notifications for billing convenience.";
        }
        insightText.innerText = advice;
    }

    // Attach Event Listeners to ALL Input Controls
    const inputsList = [
        gender, seniorCitizen, partner, dependents, phoneService, multipleLines,
        internetService, onlineSecurity, onlineBackup, deviceProtection, techSupport,
        streamingTV, streamingMovies, contract, paperlessBilling, paymentMethod
    ];
    
    inputsList.forEach(input => {
        input.addEventListener('change', fetchPrediction);
    });

    // Special handlers for range sliders
    tenureSlider.addEventListener('input', () => {
        syncTotalCharges();
        updateLabels();
    });
    tenureSlider.addEventListener('change', fetchPrediction);

    monthlySlider.addEventListener('input', () => {
        syncTotalCharges();
        updateLabels();
    });
    monthlySlider.addEventListener('change', fetchPrediction);

    totalSlider.addEventListener('input', updateLabels);
    totalSlider.addEventListener('change', fetchPrediction);

    // Initial Trigger on page load
    syncTotalCharges();
    updateLabels();
    fetchPrediction();
});
