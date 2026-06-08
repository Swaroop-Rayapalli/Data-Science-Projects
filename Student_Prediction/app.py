from flask import Flask, render_template, request, jsonify
import pickle
import numpy as np
import pandas as pd
import os

app = Flask(__name__)

# Locate the model file relative to this script
model_path = os.path.join(os.path.dirname(__file__), "model.pkl")

# Lazy loading model helper
def load_model():
    if os.path.exists(model_path):
        try:
            with open(model_path, "rb") as file:
                return pickle.load(file)
        except Exception as e:
            print(f"Error loading model: {e}")
            return None
    return None

# Load model initially
model = load_model()

@app.route("/")
def home():
    return render_template("index.html")

@app.route("/predict", methods=["POST"])
def predict():
    global model
    
    if model is None:
        model = load_model()
        
    if model is None:
        return jsonify({
            "success": False,
            "error": "Trained model file (student_performance_model.pkl) not found. Please train the model first."
        }), 500

    try:
        # Determine format (JSON vs Form Data)
        if request.is_json:
            data = request.get_json()
            hours = float(data.get("hours", 0))
            previous_scores = float(data.get("previous_scores", 0))
            extracurricular = int(data.get("extracurricular", 0))
            sleep_hours = float(data.get("sleep_hours", 0))
            sample_papers = float(data.get("sample_papers", 0))
        else:
            hours = float(request.form.get("hours", 0))
            previous_scores = float(request.form.get("previous_scores", 0))
            extracurricular = int(request.form.get("extracurricular", 0))
            sleep_hours = float(request.form.get("sleep_hours", 0))
            sample_papers = float(request.form.get("sample_papers", 0))

        # Input constraints validation & normalization
        hours = np.clip(hours, 1.0, 9.0)
        previous_scores = np.clip(previous_scores, 40.0, 100.0)
        extracurricular = 1 if extracurricular in [1, '1', True] else 0
        sleep_hours = np.clip(sleep_hours, 4.0, 9.0)
        sample_papers = np.clip(sample_papers, 0.0, 9.0)

        # Create DataFrame with matching feature names for scikit-learn model prediction
        features = pd.DataFrame([{
            'Hours Studied': hours,
            'Previous Scores': previous_scores,
            'Extracurricular Activities': extracurricular,
            'Sleep Hours': sleep_hours,
            'Sample Question Papers Practiced': sample_papers
        }])

        prediction = model.predict(features)[0]
        # Performance index target ranges between 10 and 100
        prediction = float(np.clip(prediction, 10.0, 100.0))
        prediction_rounded = round(prediction, 2)

        # Check client preferences for response type
        if request.is_json or request.headers.get('Accept') == 'application/json':
            return jsonify({
                "success": True,
                "prediction": prediction_rounded,
                "input_features": {
                    "hours": hours,
                    "previous_scores": previous_scores,
                    "extracurricular": extracurricular,
                    "sleep_hours": sleep_hours,
                    "sample_papers": sample_papers
                }
            })
        
        # Fallback to standard HTML rendering
        return render_template(
            "index.html",
            result=prediction_rounded
        )

    except Exception as e:
        error_msg = f"Prediction error: {str(e)}"
        if request.is_json or request.headers.get('Accept') == 'application/json':
            return jsonify({"success": False, "error": error_msg}), 400
        return render_template("index.html", error=error_msg)

if __name__ == "__main__":
    app.run(debug=True)