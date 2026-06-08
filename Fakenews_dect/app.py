import os
import utils
import pandas as pd
from flask import Flask, request, jsonify, render_template

app = Flask(__name__)

# Load models at startup
model, vectorizer, error_msg = utils.load_assets()

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/predict", methods=["POST"])
def predict():
    if model is None or vectorizer is None:
        return jsonify({"success": False, "error": f"Model error: {error_msg or 'Model file not found'}"}), 500
        
    data = request.get_json() or {}
    text = data.get("text", "").strip()
    threshold = float(data.get("threshold", 0.005))
    
    if not text:
        return jsonify({"success": False, "error": "Please enter some text to analyze."}), 400
        
    if len(text.split()) < 5:
        return jsonify({"success": False, "error": "Please enter at least 5 words for a reliable scan."}), 400
        
    try:
        # Vectorize & predict
        X_vec = vectorizer.transform([text])
        prob = model.predict_proba(X_vec)[0]
        prediction = int(model.predict(X_vec)[0])
        
        prob_real = prob[1]
        prob_fake = prob[0]
        
        is_real = (prediction == 1)
        confidence = float(prob_real if is_real else prob_fake)
        
        # Summary
        summary_text = utils.summarize_text(text)
        
        # Word Level Contributions
        highlighted_html, contributions = utils.explain_text(text, model, vectorizer, threshold)
        
        # Sort contributions
        sorted_contribs = sorted(contributions.items(), key=lambda x: x[1])
        fake_contribs = [{"word": x[0], "weight": float(x[1])} for x in sorted_contribs if x[1] < 0][:10]
        real_contribs = [{"word": x[0], "weight": float(x[1])} for x in reversed(sorted_contribs) if x[1] > 0][:10]
        
        return jsonify({
            "success": True,
            "is_real": is_real,
            "prediction_label": "VERIFIED REAL" if is_real else "SUSPICIOUS / FAKE",
            "confidence": round(confidence * 100, 1),
            "summary": summary_text,
            "highlighted_html": highlighted_html,
            "real_indicators": real_contribs,
            "fake_indicators": fake_contribs
        })
        
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@app.route("/api/scrape", methods=["POST"])
def scrape():
    data = request.get_json() or {}
    url = data.get("url", "").strip()
    
    if not url:
        return jsonify({"success": False, "error": "Please enter a URL first."}), 400
        
    try:
        title, body_text = utils.scrape_article(url)
        if not body_text.strip():
            return jsonify({"success": False, "error": "Could not extract body text from the website. It might be blocked or have a different layout."}), 400
            
        return jsonify({
            "success": True,
            "title": title,
            "body_text": body_text
        })
    except Exception as e:
        return jsonify({"success": False, "error": f"Error fetching the article: {str(e)}"}), 500

@app.route("/api/model_info", methods=["GET"])
def model_info():
    try:
        top_fake_f, top_real_f, total_vocab = utils.get_model_features('model.pkl', 'vectorizer.pkl')
        
        # Format for charts
        real_indicators = [{"word": str(w), "coefficient": float(c)} for c, w in top_real_f]
        fake_indicators = [{"word": str(w), "coefficient": float(c)} for c, w in top_fake_f]
        
        return jsonify({
            "success": True,
            "total_vocab": total_vocab,
            "real_indicators": real_indicators,
            "fake_indicators": fake_indicators
        })
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

if __name__ == "__main__":
    app.run(debug=True)