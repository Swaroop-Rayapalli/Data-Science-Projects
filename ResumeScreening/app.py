import os
import re
import joblib
import numpy as np
import pandas as pd
from flask import Flask, request, jsonify, send_from_directory
from pypdf import PdfReader
import docx

app = Flask(__name__, static_folder='static', static_url_path='')

# Global variables for models
MODEL_PATH = os.path.join('trained-model', 'resume_model.pkl')
model = None
tfidf_vectorizer = None
classifier = None
feature_names = None

CATEGORIES = {
    0: "Accountant",
    1: "Advocate",
    2: "Agriculture",
    3: "Apparel",
    4: "Arts",
    5: "Automobile",
    6: "Aviation",
    7: "Banking",
    8: "BPO",
    9: "Business Development",
    10: "Chef",
    11: "Construction",
    12: "Consultant",
    13: "Designer",
    14: "Digital Media",
    15: "Engineering",
    16: "Finance",
    17: "Fitness",
    18: "Healthcare",
    19: "HR",
    20: "Information Technology",
    21: "Public Relations",
    22: "Sales",
    23: "Teacher"
}

# Extensive skill pool to extract from resumes
SKILLS_POOL = [
    # Tech / IT / Data Science
    "python", "java", "c++", "c#", "javascript", "typescript", "html", "css", "sql", "nosql", "mongodb",
    "mysql", "postgresql", "oracle", "git", "github", "docker", "kubernetes", "aws", "azure", "gcp",
    "machine learning", "deep learning", "nlp", "computer vision", "tensorflow", "pytorch", "keras",
    "scikit-learn", "pandas", "numpy", "matplotlib", "seaborn", "flask", "django", "fastapi", "react",
    "angular", "vue", "node.js", "express", "spring boot", "php", "ruby", "rust", "go", "scala", "hadoop",
    "spark", "tableau", "power bi", "excel", "linux", "unix", "devops", "ci/cd", "agile", "scrum",
    "cybersecurity", "networking", "cloud computing", "sap", "abap", "salesforce", "jira",
    # Finance / Accounting
    "accounting", "finance", "auditing", "taxation", "payroll", "ledger", "bookkeeping", "invoice",
    "financial analysis", "budgeting", "forecasting", "risk management", "quickbooks", "tally",
    # HR / Business / Management
    "recruitment", "onboarding", "employee relations", "talent acquisition", "performance management",
    "hr policies", "operations", "project management", "business analysis", "strategy", "marketing",
    "sales", "business development", "crm", "customer service", "negotiation", "leadership", "public relations",
    # Engineering / Construction
    "autocad", "solidworks", "matlab", "ansys", "civil engineering", "mechanical engineering",
    "electrical engineering", "estimation", "construction management", "site supervision", "safety management",
    # Chef / Culinary
    "cooking", "baking", "food safety", "menu planning", "culinary", "kitchen management", "recipe creation",
    # Others
    "teaching", "curriculum development", "lesson planning", "classroom management", "translation",
    "copywriting", "graphic design", "photoshop", "illustrator", "indesign", "figma", "video editing",
    "social media marketing", "seo", "sem", "content creation"
]

def load_model():
    global model, tfidf_vectorizer, classifier, feature_names
    try:
        print("Loading resume model...")
        model = joblib.load(MODEL_PATH)
        tfidf_vectorizer = model.named_steps['tfidf']
        classifier = model.named_steps['clf']
        feature_names = np.array(tfidf_vectorizer.get_feature_names_out())
        print("Model loaded successfully!")
    except Exception as e:
        print(f"Error loading model: {e}")

# Load model at startup
load_model()

def clean_text(text):
    # Standard text cleaning for TF-IDF matching
    text = text.lower()
    text = re.sub(r'http\S+\s*', ' ', text)  # remove URLs
    text = re.sub(r'RT|cc', ' ', text)  # remove RT and cc
    text = re.sub(r'#\S+', ' ', text)  # remove hashtags
    text = re.sub(r'@\S+', ' ', text)  # remove mentions
    text = re.sub(r'[!"#$%&\'()*+,-./:;<=>?@[\\\]^_`{|}~]', ' ', text)  # remove punctuations
    text = re.sub(r'[^\x00-\x7f]', r' ', text)  # remove non-ASCII chars
    text = re.sub(r'\s+', ' ', text)  # remove extra whitespace
    return text.strip()

def parse_pdf(file):
    try:
        reader = PdfReader(file)
        text = ""
        for page in reader.pages:
            extracted_text = page.extract_text()
            if extracted_text:
                text += extracted_text + "\n"
        return text
    except Exception as e:
        print(f"Error parsing PDF: {e}")
        return ""

def parse_docx(file):
    try:
        doc = docx.Document(file)
        text = []
        for paragraph in doc.paragraphs:
            text.append(paragraph.text)
        return "\n".join(text)
    except Exception as e:
        print(f"Error parsing DOCX: {e}")
        return ""

def extract_contact_info(text):
    # Email regex
    email_matches = re.findall(r'[\w\.-]+@[\w\.-]+\.\w+', text)
    email = email_matches[0].lower() if email_matches else "Not Found"
    
    # Phone regex (handles various formats: +1-234-567-8900, (234) 567 8900, etc.)
    phone_matches = re.findall(r'(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}', text)
    phone = phone_matches[0] if phone_matches else "Not Found"
    
    # LinkedIn and GitHub links
    linkedin_matches = re.findall(r'(?:linkedin\.com/in/|linkedin\.com/pub/)[a-zA-Z0-9_-]+', text, re.IGNORECASE)
    linkedin = f"https://{linkedin_matches[0]}" if linkedin_matches else "Not Found"
    
    github_matches = re.findall(r'github\.com/[a-zA-Z0-9_-]+', text, re.IGNORECASE)
    github = f"https://{github_matches[0]}" if github_matches else "Not Found"
    
    return {
        "email": email,
        "phone": phone,
        "linkedin": linkedin,
        "github": github
    }

def extract_skills(text):
    # Find matching skills from our pool in the text
    text_lower = text.lower()
    extracted = []
    for skill in SKILLS_POOL:
        # Match word boundaries or special character padding (like C++)
        pattern = r'\b' + re.escape(skill) + r'\b'
        if skill in ["c++", "c#", "node.js", "ci/cd"]:
            # Custom boundary check for special chars
            pattern = r'(?:^|[\s,;:\.])' + re.escape(skill) + r'(?:$|[\s,;:\.])'
            
        if re.search(pattern, text_lower):
            # Capitalize nicely for display
            if skill in ["c++", "c#", "html", "css", "sql", "nosql", "aws", "gcp", "nlp", "seo", "sem", "crm", "hr", "it"]:
                extracted.append(skill.upper())
            elif skill in ["javascript", "typescript", "mongodb", "mysql", "postgresql", "tensorflow", "pytorch", "scikit-learn", "fastapi", "react", "angular", "vue", "node.js", "power bi", "agile", "scrum", "cybersecurity", "autocad", "solidworks", "matlab", "ansys"]:
                # Title case but preserve specific capitals
                cap_map = {
                    "javascript": "JavaScript", "typescript": "TypeScript", "mongodb": "MongoDB", "mysql": "MySQL", 
                    "postgresql": "PostgreSQL", "tensorflow": "TensorFlow", "pytorch": "PyTorch", "scikit-learn": "Scikit-Learn",
                    "fastapi": "FastAPI", "react": "React", "angular": "Angular", "vue": "Vue.js", "node.js": "Node.js",
                    "power bi": "Power BI", "agile": "Agile", "scrum": "Scrum", "cybersecurity": "Cybersecurity",
                    "autocad": "AutoCAD", "solidworks": "SolidWorks", "matlab": "MATLAB", "ansys": "ANSYS", "github": "GitHub"
                }
                extracted.append(cap_map.get(skill, skill.title()))
            else:
                extracted.append(skill.title())
    return sorted(list(set(extracted)))

def softmax(x):
    e_x = np.exp(x - np.max(x))
    return e_x / e_x.sum(axis=0)

def predict_category_and_confidence(text):
    cleaned = clean_text(text)
    if not cleaned:
        return 0, "Unknown", 0.0, {}
    
    # Vectorize
    vec = tfidf_vectorizer.transform([cleaned])
    
    # Predict class
    pred_class_idx = int(classifier.predict(vec)[0])
    pred_category = CATEGORIES.get(pred_class_idx, "Unknown")
    
    # Get decision function scores
    dec_scores = classifier.decision_function(vec)[0]
    
    # Compute pseudo-probabilities using softmax
    probabilities = softmax(dec_scores)
    confidence = float(probabilities[pred_class_idx])
    
    # Map decision scores to categories for visualization
    prob_distribution = {CATEGORIES[i]: float(probabilities[i]) for i in range(len(CATEGORIES))}
    
    # Calculate keyword explanations
    # Find which features in the input text had the highest weights for the predicted class
    # Get indices of active features in the vectorized representation
    active_indices = vec.nonzero()[1]
    
    word_weights = []
    if len(active_indices) > 0:
        coefs = classifier.coef_[pred_class_idx]
        for idx in active_indices:
            # We scale the tfidf value by the model weight
            val = float(vec[0, idx])
            weight = float(coefs[idx])
            score = val * weight
            word = feature_names[idx]
            if score > 0: # Only return terms that positively contributed
                word_weights.append({"word": word, "weight": weight, "impact": score})
                
        # Sort by impact
        word_weights = sorted(word_weights, key=lambda x: x["impact"], reverse=True)[:15]

    return pred_class_idx, pred_category, confidence, prob_distribution, word_weights

@app.route('/')
def index():
    return app.send_static_file('index.html')

@app.route('/api/predict', methods=['POST'])
def api_predict():
    if model is None:
        return jsonify({"error": "Model not loaded"}), 500
        
    text = ""
    filename = "Pasted Text"
    
    # Check if file upload or pasted text
    if 'file' in request.files:
        file = request.files['file']
        if file.filename != '':
            filename = file.filename
            file_ext = os.path.splitext(filename)[1].lower()
            
            if file_ext == '.pdf':
                text = parse_pdf(file)
            elif file_ext == '.docx':
                text = parse_docx(file)
            elif file_ext == '.txt':
                try:
                    text = file.read().decode('utf-8', errors='ignore')
                except Exception as e:
                    return jsonify({"error": f"Error reading text file: {e}"}), 400
            else:
                return jsonify({"error": "Unsupported file format. Please upload PDF, DOCX, or TXT."}), 400
    else:
        # Check for JSON input
        data = request.get_json(silent=True)
        if data and 'text' in data:
            text = data['text']
            
    if not text.strip():
        return jsonify({"error": "No resume text content found"}), 400
        
    try:
        class_idx, category, confidence, prob_dist, word_weights = predict_category_and_confidence(text)
        contact = extract_contact_info(text)
        skills = extract_skills(text)
        
        # Clean preview text
        preview = text[:500] + '...' if len(text) > 500 else text
        
        return jsonify({
            "filename": filename,
            "category": category,
            "confidence": confidence,
            "contact": contact,
            "skills": skills,
            "preview": preview,
            "word_weights": word_weights,
            "probabilities": prob_dist
        })
    except Exception as e:
        return jsonify({"error": f"Failed to analyze resume: {str(e)}"}), 500

@app.route('/api/predict_batch', methods=['POST'])
def api_predict_batch():
    if model is None:
        return jsonify({"error": "Model not loaded"}), 500
        
    files = request.files.getlist('files')
    if not files or len(files) == 0 or (len(files) == 1 and files[0].filename == ''):
        return jsonify({"error": "No files uploaded"}), 400
        
    results = []
    category_counts = {}
    
    for idx, file in enumerate(files):
        filename = file.filename
        file_ext = os.path.splitext(filename)[1].lower()
        
        text = ""
        if file_ext == '.pdf':
            text = parse_pdf(file)
        elif file_ext == '.docx':
            text = parse_docx(file)
        elif file_ext == '.txt':
            try:
                # Seek to start since it could have been read
                file.seek(0)
                text = file.read().decode('utf-8', errors='ignore')
            except Exception as e:
                print(f"Error reading {filename}: {e}")
                
        if not text.strip():
            continue
            
        try:
            class_idx, category, confidence, prob_dist, word_weights = predict_category_and_confidence(text)
            contact = extract_contact_info(text)
            skills = extract_skills(text)
            
            # Count category
            category_counts[category] = category_counts.get(category, 0) + 1
            
            results.append({
                "id": idx + 1,
                "filename": filename,
                "category": category,
                "confidence": confidence,
                "contact": contact,
                "skills": skills,
                # Store full text temporarily for matcher if needed, but we don't return it
                "text_len": len(text)
            })
        except Exception as e:
            print(f"Error predicting file {filename}: {e}")
            
    if not results:
        return jsonify({"error": "No text could be extracted from any of the files"}), 400
        
    return jsonify({
        "total": len(results),
        "category_counts": category_counts,
        "results": results
    })

@app.route('/api/match_jd', methods=['POST'])
def api_match_jd():
    if model is None:
        return jsonify({"error": "Model not loaded"}), 500
        
    jd_text = request.form.get('jd_text', '').strip()
    if not jd_text:
        return jsonify({"error": "Job description cannot be empty"}), 400
        
    files = request.files.getlist('files')
    if not files or len(files) == 0 or (len(files) == 1 and files[0].filename == ''):
        return jsonify({"error": "No resumes uploaded"}), 400
        
    try:
        # Fit a local tfidf vectorizer for matching vocabulary of JD and resumes to be precise
        # This will be more accurate than the classification tf-idf which contains specific 2-gram structures
        from sklearn.feature_extraction.text import TfidfVectorizer
        from sklearn.metrics.pairwise import cosine_similarity
        
        # We will extract texts and build lists
        resumes_info = []
        corpus = [jd_text]
        
        for file in files:
            filename = file.filename
            file_ext = os.path.splitext(filename)[1].lower()
            
            text = ""
            if file_ext == '.pdf':
                text = parse_pdf(file)
            elif file_ext == '.docx':
                text = parse_docx(file)
            elif file_ext == '.txt':
                file.seek(0)
                text = file.read().decode('utf-8', errors='ignore')
                
            if not text.strip():
                continue
                
            corpus.append(text)
            
            # Predict classification info using our ML model
            class_idx, category, confidence, _, _ = predict_category_and_confidence(text)
            contact = extract_contact_info(text)
            skills = extract_skills(text)
            
            resumes_info.append({
                "filename": filename,
                "category": category,
                "confidence": confidence,
                "contact": contact,
                "skills": skills,
                "text": text
            })
            
        if len(corpus) <= 1:
            return jsonify({"error": "No text could be extracted from the uploaded resumes"}), 400
            
        # Fit vectorizer
        local_vectorizer = TfidfVectorizer(stop_words='english')
        tfidf_matrix = local_vectorizer.fit_transform(corpus)
        
        # Calculate cosine similarities (JD is index 0)
        jd_vector = tfidf_matrix[0]
        resume_vectors = tfidf_matrix[1:]
        
        similarities = cosine_similarity(resume_vectors, jd_vector).flatten()
        
        # Extract keywords matching
        jd_skills = extract_skills(jd_text)
        jd_words = set(clean_text(jd_text).split())
        
        ranked_results = []
        for idx, resume in enumerate(resumes_info):
            score = float(similarities[idx] * 100)
            
            # Find matching and missing skills
            matched_skills = [s for s in resume["skills"] if s.lower() in [js.lower() for js in jd_skills]]
            missing_skills = [s for s in jd_skills if s.lower() not in [rs.lower() for rs in resume["skills"]]]
            
            ranked_results.append({
                "filename": resume["filename"],
                "category": resume["category"],
                "confidence": resume["confidence"],
                "match_score": score,
                "contact": resume["contact"],
                "skills": resume["skills"],
                "matched_skills": matched_skills,
                "missing_skills": missing_skills[:10] # Top 10 missing
            })
            
        # Sort by score descending
        ranked_results = sorted(ranked_results, key=lambda x: x["match_score"], reverse=True)
        
        return jsonify({
            "jd_extracted_skills": jd_skills,
            "rankings": ranked_results
        })
        
    except Exception as e:
        return jsonify({"error": f"Failed to match JDs: {str(e)}"}), 500

@app.route('/api/model_info', methods=['GET'])
def api_model_info():
    if model is None or classifier is None or feature_names is None:
        return jsonify({"error": "Model not loaded"}), 500
        
    try:
        coef = classifier.coef_
        top_words_by_category = {}
        
        for class_idx, category_name in CATEGORIES.items():
            # Get top 20 terms for each category
            top_indices = np.argsort(coef[class_idx])[-20:][::-1]
            top_words = []
            for idx in top_indices:
                weight = float(coef[class_idx][idx])
                if weight > 0.1: # Only include positive contributors
                    top_words.append({
                        "word": str(feature_names[idx]),
                        "weight": weight
                    })
            top_words_by_category[category_name] = top_words
            
        return jsonify({
            "model_type": "Linear Support Vector Classifier (LinearSVC)",
            "vectorizer": "TfidfVectorizer",
            "vocabulary_size": len(feature_names),
            "classes": list(CATEGORIES.values()),
            "top_words": top_words_by_category
        })
    except Exception as e:
        return jsonify({"error": f"Failed to fetch model info: {str(e)}"}), 500

if __name__ == '__main__':
    # Running on 127.0.0.1:5001 to avoid conflicts with 5000 if another app runs
    app.run(host='127.0.0.1', port=5001, debug=True)
