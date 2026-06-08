from flask import Flask, render_template, request, jsonify
import pickle
import numpy as np
import pandas as pd
import os

app = Flask(__name__)

# Define paths
base_dir = os.path.dirname(os.path.abspath(__file__))
model_path = os.path.join(base_dir, "trained-model", "churn_model.pkl")

# Categories ordering matching alphabetical pandas categorical conversion
TELCO_CATEGORIES = {
    'gender': ['Female', 'Male'],
    'Partner': ['No', 'Yes'],
    'Dependents': ['No', 'Yes'],
    'PhoneService': ['No', 'Yes'],
    'MultipleLines': ['No', 'No phone service', 'Yes'],
    'InternetService': ['DSL', 'Fiber optic', 'No'],
    'OnlineSecurity': ['No', 'No internet service', 'Yes'],
    'OnlineBackup': ['No', 'No internet service', 'Yes'],
    'DeviceProtection': ['No', 'No internet service', 'Yes'],
    'TechSupport': ['No', 'No internet service', 'Yes'],
    'StreamingTV': ['No', 'No internet service', 'Yes'],
    'StreamingMovies': ['No', 'No internet service', 'Yes'],
    'Contract': ['Month-to-month', 'One year', 'Two year'],
    'PaperlessBilling': ['No', 'Yes'],
    'PaymentMethod': ['Bank transfer (automatic)', 'Credit card (automatic)', 'Electronic check', 'Mailed check']
}

def load_model():
    if os.path.exists(model_path):
        try:
            with open(model_path, "rb") as file:
                return pickle.load(file)
        except Exception as e:
            print(f"Error loading model: {e}")
            return None
    return None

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
            "error": "Trained churn model file (churn_model.pkl) not found. Please verify paths."
        }), 500

    try:
        # Determine format (JSON vs Form Data)
        if request.is_json:
            data = request.get_json()
        else:
            data = request.form

        # Extract numerical features
        try:
            senior_citizen = int(data.get("SeniorCitizen", 0))
            tenure = int(float(data.get("tenure", 0)))
            monthly_charges = float(data.get("MonthlyCharges", 0.0))
            total_charges = float(data.get("TotalCharges", 0.0))
        except (ValueError, TypeError) as e:
            return jsonify({"success": False, "error": f"Invalid numeric input: {str(e)}"}), 400

        # Validate/Clip numerical ranges (based on standard Kaggle Telco ranges)
        senior_citizen = 1 if senior_citizen in [1, '1', True] else 0
        tenure = int(np.clip(tenure, 0, 72))
        monthly_charges = float(np.clip(monthly_charges, 18.0, 120.0))
        
        # If total charges is 0 and tenure > 0, default it
        if total_charges <= 0.0 and tenure > 0:
            total_charges = monthly_charges * tenure
        total_charges = float(np.clip(total_charges, 0.0, 9000.0))

        # Create row dict
        row = {
            'gender': data.get('gender', 'Female'),
            'SeniorCitizen': senior_citizen,
            'Partner': data.get('Partner', 'No'),
            'Dependents': data.get('Dependents', 'No'),
            'tenure': tenure,
            'PhoneService': data.get('PhoneService', 'Yes'),
            'MultipleLines': data.get('MultipleLines', 'No'),
            'InternetService': data.get('InternetService', 'DSL'),
            'OnlineSecurity': data.get('OnlineSecurity', 'No'),
            'OnlineBackup': data.get('OnlineBackup', 'No'),
            'DeviceProtection': data.get('DeviceProtection', 'No'),
            'TechSupport': data.get('TechSupport', 'No'),
            'StreamingTV': data.get('StreamingTV', 'No'),
            'StreamingMovies': data.get('StreamingMovies', 'No'),
            'Contract': data.get('Contract', 'Month-to-month'),
            'PaperlessBilling': data.get('PaperlessBilling', 'Yes'),
            'PaymentMethod': data.get('PaymentMethod', 'Electronic check'),
            'MonthlyCharges': monthly_charges,
            'TotalCharges': total_charges
        }

        # Convert to DataFrame
        df = pd.DataFrame([row])

        # Convert categorical columns to pandas Categorical type with pre-defined alphabetical categories
        for col, categories in TELCO_CATEGORIES.items():
            # Validate input categories. If passed category is not in list, fallback to first category
            val = df.at[0, col]
            if val not in categories:
                # Basic string match fallback or first category
                matches = [c for c in categories if c.lower() == str(val).lower()]
                df.at[0, col] = matches[0] if matches else categories[0]
            
            df[col] = pd.Categorical(df[col], categories=categories)

        # Reorder columns matching what model expects
        columns_expected = [
            'gender', 'SeniorCitizen', 'Partner', 'Dependents', 'tenure', 'PhoneService',
            'MultipleLines', 'InternetService', 'OnlineSecurity', 'OnlineBackup',
            'DeviceProtection', 'TechSupport', 'StreamingTV', 'StreamingMovies',
            'Contract', 'PaperlessBilling', 'PaymentMethod', 'MonthlyCharges', 'TotalCharges'
        ]
        df = df[columns_expected]

        # Prediction
        churn_prob = float(model.predict_proba(df)[0][1])
        churn_pred = int(model.predict(df)[0])
        churn_prob_rounded = round(churn_prob * 100, 2)

        # Return JSON response if requested
        if request.is_json or request.headers.get('Accept') == 'application/json':
            return jsonify({
                "success": True,
                "churn_probability": churn_prob_rounded,
                "churn_prediction": churn_pred,
                "input_features": row
            })
            
        return render_template("index.html", result=churn_prob_rounded)

    except Exception as e:
        import traceback
        error_msg = f"Prediction error: {str(e)}"
        print(error_msg)
        traceback.print_exc()
        if request.is_json or request.headers.get('Accept') == 'application/json':
            return jsonify({"success": False, "error": error_msg}), 400
        return render_template("index.html", error=error_msg)

if __name__ == "__main__":
    app.run(debug=True, port=5000)
