import os
import joblib
import numpy as np
import pandas as pd
from flask import Flask, request, jsonify, send_from_directory

app = Flask(__name__, static_folder='static', static_url_path='')

# Model path
MODEL_PATH = os.path.join(os.path.dirname(__file__), 'trained-models', 'fraud_model.pkl')
model = None

# Expected features
FEATURE_NAMES = [
    'Time', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8', 'V9', 'V10',
    'V11', 'V12', 'V13', 'V14', 'V15', 'V16', 'V17', 'V18', 'V19', 'V20',
    'V21', 'V22', 'V23', 'V24', 'V25', 'V26', 'V27', 'V28', 'Amount'
]

def load_model():
    global model
    try:
        print(f"Loading fraud detection model from: {MODEL_PATH}")
        model = joblib.load(MODEL_PATH)
        print("Model loaded successfully!")
    except Exception as e:
        print(f"Error loading model: {e}")

# Load model on startup
load_model()

def calculate_suspicion_score(score):
    """
    Maps the raw Isolation Forest decision score to a 0-100 Suspicion Index percentage.
    Lower decision scores are more anomalous. 
    A decision score < 0 indicates an anomaly (flagged as fraud).
    We use a calibrated sigmoid centered around 0.02 to map this.
    """
    # Calibrated sigmoid formula
    suspicion = 100.0 / (1.0 + np.exp((score - 0.02) * 18.0))
    return round(float(suspicion), 1)

@app.route('/')
def index():
    return app.send_static_file('index.html')

@app.route('/api/model_info', methods=['GET'])
def get_model_info():
    if model is None:
        return jsonify({"error": "Model not loaded"}), 500
    
    return jsonify({
        "model_name": "Isolation Forest",
        "library": "scikit-learn",
        "description": "An unsupervised anomaly detection algorithm that isolates observations by randomly selecting a feature and then randomly selecting a split value between the maximum and minimum values of the selected feature.",
        "input_features_count": len(FEATURE_NAMES),
        "features": FEATURE_NAMES,
        "parameters": {
            "n_estimators": getattr(model, "n_estimators", "N/A"),
            "contamination": getattr(model, "contamination", "N/A"),
            "max_features": getattr(model, "max_features", "N/A"),
            "max_samples": getattr(model, "max_samples", "N/A")
        }
    })

@app.route('/api/predict_single', methods=['POST'])
def predict_single():
    if model is None:
        return jsonify({"error": "Model not loaded"}), 500

    try:
        data = request.get_json(silent=True) or {}
        
        # Build features input vector
        features_dict = {}
        for feature in FEATURE_NAMES:
            # Fallback to defaults (PCA components = 0, Time/Amount = 0)
            val = data.get(feature)
            if val is None:
                val = 0.0
            else:
                try:
                    val = float(val)
                except ValueError:
                    val = 0.0
            features_dict[feature] = val

        # Prepare for prediction using DataFrame to preserve feature names
        input_df = pd.DataFrame([features_dict], columns=FEATURE_NAMES)
        
        # Predict: 1 = normal, -1 = anomaly
        pred = model.predict(input_df)[0]
        score = model.decision_function(input_df)[0]
        
        is_anomaly = bool(pred == -1)
        suspicion_score = calculate_suspicion_score(score)
        
        return jsonify({
            "is_anomaly": is_anomaly,
            "decision_score": float(score),
            "suspicion_score": suspicion_score,
            "inputs": features_dict
        })
        
    except Exception as e:
        return jsonify({"error": f"Inference failed: {str(e)}"}), 500

@app.route('/api/predict_batch', methods=['POST'])
def predict_batch():
    if model is None:
        return jsonify({"error": "Model not loaded"}), 500

    if 'file' not in request.files:
        return jsonify({"error": "No file uploaded"}), 400
        
    file = request.files['file']
    if file.filename == '':
        return jsonify({"error": "Empty filename"}), 400
        
    if not file.filename.endswith('.csv'):
        return jsonify({"error": "Invalid file format. Only CSV files are supported."}), 400

    try:
        df = pd.read_csv(file)
        
        if df.empty:
            return jsonify({"error": "The uploaded CSV file is empty"}), 400

        total_rows = len(df)
        
        # Standardize column mappings (case-insensitive, trim whitespace)
        original_cols = {col.strip().lower(): col for col in df.columns}
        
        # Prepare target dataframe
        processed_df = pd.DataFrame(index=df.index)
        
        for feature in FEATURE_NAMES:
            feat_lower = feature.lower()
            matched_col = None
            
            # Direct match
            if feat_lower in original_cols:
                matched_col = original_cols[feat_lower]
            # Partial match (e.g. "transaction amount" -> "Amount", "sec" -> "Time")
            elif feat_lower == 'amount':
                matched_col = next((original_cols[c] for c in original_cols if 'amount' in c or 'amt' in c), None)
            elif feat_lower == 'time':
                matched_col = next((original_cols[c] for c in original_cols if 'time' in c or 'sec' in c), None)
                
            if matched_col is not None:
                # Convert to numeric, replace non-numeric with 0.0
                processed_df[feature] = pd.to_numeric(df[matched_col], errors='coerce').fillna(0.0)
            else:
                # Missing feature: default to 0.0 (PCA features are zero-centered)
                processed_df[feature] = 0.0

        # Batch Predict using DataFrame to preserve feature names
        preds = model.predict(processed_df[FEATURE_NAMES])
        scores = model.decision_function(processed_df[FEATURE_NAMES])
        
        # Add predictions to original df for details response
        # Keep original columns, but add results
        df['_prediction'] = preds
        df['_score'] = scores
        df['_is_anomaly'] = (preds == -1)
        df['_suspicion'] = [calculate_suspicion_score(s) for s in scores]
        
        # Summary Stats
        num_anomalies = int(np.sum(preds == -1))
        num_normal = int(np.sum(preds == 1))
        
        # Amount metrics
        amount_col = None
        for col in df.columns:
            if 'amount' in col.lower() or 'amt' in col.lower() and col not in ['_prediction', '_score', '_is_anomaly', '_suspicion']:
                amount_col = col
                break
                
        if amount_col:
            df_amounts = pd.to_numeric(df[amount_col], errors='coerce').fillna(0.0)
            avg_amount = float(df_amounts.mean())
            avg_anomaly_amount = float(df_amounts[df['_is_anomaly']].mean()) if num_anomalies > 0 else 0.0
            avg_normal_amount = float(df_amounts[~df['_is_anomaly']].mean()) if num_normal > 0 else 0.0
        else:
            # Fallback if no Amount column in CSV
            avg_amount = 0.0
            avg_anomaly_amount = 0.0
            avg_normal_amount = 0.0
            
        # Create display sample: all anomalies (up to 500) and normal ones to make up to 1000 rows
        anomalies_df = df[df['_is_anomaly']]
        normal_df = df[~df['_is_anomaly']]
        
        sample_anomalies = anomalies_df.head(500)
        sample_normal = normal_df.head(max(0, 1000 - len(sample_anomalies)))
        
        sample_df = pd.concat([sample_anomalies, sample_normal]).sort_index()
        
        # Prepare list for JSON response
        transactions_list = []
        for index, row in sample_df.iterrows():
            item = {
                "row_index": int(index) + 1,
                "is_anomaly": bool(row['_is_anomaly']),
                "decision_score": float(row['_score']),
                "suspicion_score": float(row['_suspicion']),
                "amount": float(row[amount_col]) if amount_col else 0.0,
                "time": float(row[original_cols.get('time', '')]) if 'time' in original_cols and original_cols['time'] in row else (float(row['Time']) if 'Time' in row else 0.0)
            }
            # Add some original identifiers if present (e.g. ID, Transaction ID, Cardholder)
            id_cols = [c for c in df.columns if any(x in c.lower() for x in ['id', 'name', 'user', 'card', 'date']) and c not in ['_prediction', '_score', '_is_anomaly', '_suspicion']]
            for c in id_cols[:3]: # Keep max 3 identifier columns to avoid bloating JSON
                item[f"meta_{c}"] = str(row[c])
                
            transactions_list.append(item)
            
        return jsonify({
            "summary": {
                "total": total_rows,
                "anomalies": num_anomalies,
                "normal": num_normal,
                "anomaly_rate": round((num_anomalies / total_rows) * 100, 2) if total_rows > 0 else 0.0,
                "average_amount": round(avg_amount, 2),
                "average_anomaly_amount": round(avg_anomaly_amount, 2),
                "average_normal_amount": round(avg_normal_amount, 2),
                "has_amount_column": amount_col is not None
            },
            "transactions": transactions_list,
            "is_truncated": total_rows > len(transactions_list)
        })

    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"error": f"Failed to process CSV file: {str(e)}"}), 500

if __name__ == '__main__':
    # Run Flask application on port 5002
    app.run(host='127.0.0.1', port=5002, debug=True)
