import os
import re
import joblib
import numpy as np
import pandas as pd
from flask import Flask, request, jsonify, send_from_directory

app = Flask(__name__, static_folder='static', static_url_path='')

# Global variables to hold loaded models
MODEL_PATH = os.path.join('trained-models', 'sentiment_model.pkl')
VECTORIZER_PATH = os.path.join('trained-models', 'vectorizer (1).pkl')

model = None
vectorizer = None
log_prob_diff = None
feature_names = None
vocab_dict = None

def load_models():
    global model, vectorizer, log_prob_diff, feature_names, vocab_dict
    try:
        print("Loading models...")
        model = joblib.load(MODEL_PATH)
        vectorizer = joblib.load(VECTORIZER_PATH)
        
        # Precompute weights for explaining model predictions
        # classes_ = [0, 1] where 0 is Negative and 1 is Positive
        log_prob_neg = model.feature_log_prob_[0]
        log_prob_pos = model.feature_log_prob_[1]
        log_prob_diff = log_prob_pos - log_prob_neg
        
        feature_names = vectorizer.get_feature_names_out()
        vocab_dict = vectorizer.vocabulary_
        print("Models loaded successfully!")
        print(f"Vocabulary size: {len(vocab_dict)}")
    except Exception as e:
        print(f"Error loading models: {e}")

# Load models at startup
load_models()

@app.route('/')
def index():
    return app.send_static_file('index.html')

@app.route('/api/predict', methods=['POST'])
def predict():
    if not model or not vectorizer:
        return jsonify({"error": "Model not loaded"}), 500
        
    data = request.get_json()
    if not data or 'text' not in data:
        return jsonify({"error": "No text provided"}), 400
        
    text = data['text']
    if not text.strip():
        return jsonify({
            "text": text,
            "prediction": 1,
            "label": "Neutral/Empty",
            "confidence": 1.0,
            "probabilities": {"Negative": 0.5, "Positive": 0.5},
            "weights": {}
        })
        
    try:
        # Perform prediction
        vectorized_text = vectorizer.transform([text])
        prediction_class = int(model.predict(vectorized_text)[0])
        probabilities = model.predict_proba(vectorized_text)[0]
        
        label = "Positive" if prediction_class == 1 else "Negative"
        confidence = float(probabilities[prediction_class])
        
        # Calculate weights for words in the input text
        # We split the text by whitespace and clean punctuation
        words = re.findall(r'\b\w+\b', text.lower())
        word_weights = {}
        for w in words:
            if w in vocab_dict:
                idx = vocab_dict[w]
                word_weights[w] = float(log_prob_diff[idx])
                
        return jsonify({
            "text": text,
            "prediction": prediction_class,
            "label": label,
            "confidence": confidence,
            "probabilities": {
                "Negative": float(probabilities[0]),
                "Positive": float(probabilities[1])
            },
            "weights": word_weights
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/predict_batch', methods=['POST'])
def predict_batch():
    if not model or not vectorizer:
        return jsonify({"error": "Model not loaded"}), 500
        
    if 'file' not in request.files:
        return jsonify({"error": "No file part in the request"}), 400
        
    file = request.files['file']
    if file.filename == '':
        return jsonify({"error": "No file selected"}), 400
        
    try:
        filename = file.filename.lower()
        texts = []
        
        # Parse CSV or TXT file
        if filename.endswith('.csv'):
            df = pd.read_csv(file)
            # Find the first column name that matches text, review, comment or just use the first column
            target_col = None
            text_columns = ['text', 'review', 'comment', 'sentence', 'body', 'message']
            for col in df.columns:
                if col.lower() in text_columns:
                    target_col = col
                    break
            if not target_col:
                target_col = df.columns[0]
                
            # Replace NaNs with empty string
            df[target_col] = df[target_col].fillna('')
            texts = df[target_col].tolist()
        elif filename.endswith('.txt'):
            # Read lines
            content = file.read().decode('utf-8', errors='ignore')
            texts = [line.strip() for line in content.splitlines() if line.strip()]
        else:
            return jsonify({"error": "Unsupported file format. Please upload a CSV or TXT file."}), 400
            
        if not texts:
            return jsonify({"error": "No valid text found in file"}), 400
            
        # Process in batches or direct vectorization
        vectorized_texts = vectorizer.transform(texts)
        predictions = model.predict(vectorized_texts)
        probabilities = model.predict_proba(vectorized_texts)
        
        results = []
        pos_count = 0
        neg_count = 0
        total_confidence = 0.0
        
        for idx, (text, pred, prob) in enumerate(zip(texts, predictions, probabilities)):
            pred_class = int(pred)
            conf = float(prob[pred_class])
            label = "Positive" if pred_class == 1 else "Negative"
            
            if pred_class == 1:
                pos_count += 1
            else:
                neg_count += 1
                
            total_confidence += conf
            results.append({
                "id": idx + 1,
                "text": text[:200] + '...' if len(text) > 200 else text,
                "label": label,
                "confidence": conf
            })
            
        total = len(texts)
        avg_conf = total_confidence / total if total > 0 else 0.0
        
        return jsonify({
            "total": total,
            "positive": pos_count,
            "negative": neg_count,
            "average_confidence": avg_conf,
            "results": results[:2000] # Limit results to 2000 to prevent huge JSON loads
        })
        
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/model_info', methods=['GET'])
def model_info():
    if not model or not vectorizer or log_prob_diff is None:
        return jsonify({"error": "Model not loaded"}), 500
        
    try:
        # Get top positive and negative words
        sorted_indices = np.argsort(log_prob_diff)
        
        # Filter out very short words or numbers if desired, but we can just present them as-is
        # We'll take the top 30
        top_neg_indices = sorted_indices[:30]
        top_neg_words = [{"word": str(feature_names[idx]), "weight": float(log_prob_diff[idx])} for idx in top_neg_indices]
        
        top_pos_indices = sorted_indices[-30:][::-1]
        top_pos_words = [{"word": str(feature_names[idx]), "weight": float(log_prob_diff[idx])} for idx in top_pos_indices]
        
        return jsonify({
            "model_type": "Multinomial Naive Bayes",
            "vectorizer_type": "CountVectorizer",
            "vocabulary_size": len(vocab_dict),
            "classes": ["Negative", "Positive"],
            "top_positive": top_pos_words,
            "top_negative": top_neg_words
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/vocab_search', methods=['GET'])
def vocab_search():
    if vocab_dict is None or log_prob_diff is None:
        return jsonify({"error": "Model not loaded"}), 500
        
    word = request.args.get('word', '').strip().lower()
    if not word:
        return jsonify({"error": "No word provided"}), 400
        
    if word in vocab_dict:
        idx = vocab_dict[word]
        weight = float(log_prob_diff[idx])
        sentiment = "Positive" if weight > 0 else "Negative"
        if abs(weight) < 0.1:
            sentiment = "Neutral"
        return jsonify({
            "exists": True,
            "word": word,
            "weight": weight,
            "sentiment": sentiment
        })
    else:
        return jsonify({
            "exists": False,
            "word": word,
            "weight": 0.0,
            "sentiment": "Not in Vocabulary"
        })

if __name__ == '__main__':
    # Start on localhost:5000
    app.run(host='127.0.0.1', port=5000, debug=True)
