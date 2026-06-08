document.addEventListener('DOMContentLoaded', () => {
    const hoursSlider = document.getElementById('hours');
    const scoresSlider = document.getElementById('previous_scores');
    const sleepSlider = document.getElementById('sleep_hours');
    const papersSlider = document.getElementById('sample_papers');
    const extracurricularToggle = document.getElementById('extracurricular');

    const hoursVal = document.getElementById('hours-val');
    const scoresVal = document.getElementById('previous_scores-val');
    const sleepVal = document.getElementById('sleep_hours-val');
    const papersVal = document.getElementById('sample_papers-val');

    const scoreDisplay = document.getElementById('result-score');
    const badgeDisplay = document.getElementById('result-badge');
    const gaugeFill = document.getElementById('gauge-fill');
    const insightText = document.getElementById('insight-text');

    // Impact Bars
    const impactStudy = document.getElementById('impact-study');
    const impactScores = document.getElementById('impact-scores');
    const weightStudy = document.getElementById('weight-study');
    const weightScores = document.getElementById('weight-scores');

    // Update Labels
    function updateLabels() {
        if (!hoursSlider) return;
        hoursVal.innerText = `${parseFloat(hoursSlider.value).toFixed(1)} hrs`;
        scoresVal.innerText = `${scoresSlider.value}%`;
        sleepVal.innerText = `${parseFloat(sleepSlider.value).toFixed(1)} hrs`;
        papersVal.innerText = `${papersSlider.value} ${papersSlider.value == 1 ? 'paper' : 'papers'}`;
    }

    // Send AJAX request for prediction
    async function fetchPrediction() {
        const resultsPanel = document.getElementById('results-panel');
        if (resultsPanel) {
            resultsPanel.classList.add('shimmer');
        }

        const payload = {
            hours: parseFloat(hoursSlider.value),
            previous_scores: parseFloat(scoresSlider.value),
            extracurricular: extracurricularToggle.checked ? 1 : 0,
            sleep_hours: parseFloat(sleepSlider.value),
            sample_papers: parseFloat(papersSlider.value)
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
                throw new Error('Prediction API failed');
            }

            const data = await response.json();
            if (data.success) {
                updateUI(data.prediction, payload);
            }
        } catch (error) {
            console.error('Error fetching prediction:', error);
            insightText.innerText = "Error contacting server. Please verify Flask backend is running.";
        } finally {
            if (resultsPanel) {
                resultsPanel.classList.remove('shimmer');
            }
        }
    }

    // Update Gauge & Badge
    function updateUI(prediction, inputs) {
        // Count up animation for score
        const startScore = parseFloat(scoreDisplay.innerText) || 0;
        const endScore = prediction;
        const duration = 400; // ms
        const startTime = performance.now();

        function animateScore(now) {
            const elapsed = now - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const currentScore = startScore + (endScore - startScore) * progress;
            scoreDisplay.innerText = currentScore.toFixed(1);

            if (progress < 1) {
                requestAnimationFrame(animateScore);
            } else {
                scoreDisplay.innerText = endScore.toFixed(1);
            }
        }
        requestAnimationFrame(animateScore);

        // Update gauge circle offset (max value = 100, min = 0, but prediction is clipped to 10..100)
        const radius = 90;
        const circumference = 2 * Math.PI * radius; // 565.48
        // Map 0-100 to stroke-dashoffset
        const percent = prediction / 100;
        const offset = circumference - (percent * circumference);
        gaugeFill.style.strokeDashoffset = offset;

        // Badges & Colors based on prediction range
        badgeDisplay.className = 'badge';
        if (prediction >= 85) {
            badgeDisplay.innerText = 'Outstanding';
            badgeDisplay.classList.add('badge-outstanding');
        } else if (prediction >= 70) {
            badgeDisplay.innerText = 'Above Average';
            badgeDisplay.classList.add('badge-above-average');
        } else if (prediction >= 50) {
            badgeDisplay.innerText = 'Average';
            badgeDisplay.classList.add('badge-average');
        } else {
            badgeDisplay.innerText = 'Support Needed';
            badgeDisplay.classList.add('badge-support');
        }

        // Approximate linear regression coefficient weightings visual representation:
        // Hours Studied (~2.85 coeff) and Previous Scores (~1.02 coeff) are the primary drivers.
        const studyContribution = inputs.hours * 2.85;
        const scoreContribution = inputs.previous_scores * 1.02;
        const totalDriverContribution = 9.0 * 2.85 + 100.0 * 1.02; // max possible

        const studyPercent = (studyContribution / totalDriverContribution) * 100;
        const scorePercent = (scoreContribution / totalDriverContribution) * 100;

        impactStudy.style.width = `${Math.min(studyPercent * 3.5, 100)}%`;
        impactScores.style.width = `${Math.min(scorePercent * 1.1, 100)}%`;

        weightStudy.innerText = `+${studyContribution.toFixed(1)}`;
        weightScores.innerText = `+${scoreContribution.toFixed(1)}`;

        // Generate contextual academic advice
        let insight = "";
        if (inputs.hours < 4 && inputs.previous_scores < 70) {
            insight = "Increasing study time to at least 6 hours/day is highly recommended. Focus on core concepts to raise the foundation score.";
        } else if (inputs.sleep_hours < 6.5) {
            insight = "Sleep is crucial for memory consolidation. Increasing sleep to 7.5+ hours can optimize learning efficiency and cognitive performance.";
        } else if (inputs.sample_papers < 3) {
            insight = "Practicing 2-3 more sample question papers will help build exam stamina and raise index score significantly.";
        } else if (prediction >= 85) {
            insight = "Superb habits! Maintaining this study routine and ensuring proper sleep ensures a highly successful outcome.";
        } else {
            insight = "Balanced routine. Boost scores by spending slightly more time on focused revisions and practice exams.";
        }
        insightText.innerText = insight;
    }

    // Add event listeners to all sliders
    const controls = [hoursSlider, scoresSlider, sleepSlider, papersSlider, extracurricularToggle];
    controls.forEach(control => {
        control.addEventListener('input', () => {
            updateLabels();
            fetchPrediction();
        });
        control.addEventListener('change', () => {
            updateLabels();
            fetchPrediction();
        });
    });

    // Initial setup
    updateLabels();
    fetchPrediction();
});
