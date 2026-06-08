import pickle
import re
import requests
import streamlit as st
from bs4 import BeautifulSoup
import warnings

# Suppress sklearn unpickling warnings
warnings.filterwarnings('ignore')

# Load the model and vectorizer
@st.cache_resource
def load_assets():
    try:
        with open('model.pkl', 'rb') as f:
            model = pickle.load(f)
        with open('vectorizer.pkl', 'rb') as f:
            vectorizer = pickle.load(f)
        return model, vectorizer, None
    except Exception as e:
        return None, None, str(e)

# Function to get model features for global insights
@st.cache_resource
def get_model_features(model_path, vec_path):
    try:
        with open(model_path, 'rb') as f:
            m = pickle.load(f)
        with open(vec_path, 'rb') as f:
            v = pickle.load(f)
        
        coef = m.coef_[0]
        features = v.get_feature_names_out()
        
        sorted_features = sorted(zip(coef, features), key=lambda x: x[0])
        
        # Top 15 Fake (most negative coefficients)
        top_fake = sorted_features[:15]
        # Top 15 Real (most positive coefficients)
        top_real = sorted_features[-15:]
        
        return top_fake, top_real, len(features)
    except Exception:
        return [], [], 0

# Web scraper function
def scrape_article(url):
    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    }
    response = requests.get(url, headers=headers, timeout=10)
    response.raise_for_status()
    soup = BeautifulSoup(response.text, 'html.parser')
    
    # Try to find heading
    title = ""
    title_el = soup.find('h1')
    if title_el:
        title = title_el.get_text().strip()
        
    # Get paragraphs
    paragraphs = soup.find_all('p')
    body_text = "\n\n".join([p.get_text().strip() for p in paragraphs if len(p.get_text().strip()) > 35])
    
    return title, body_text

# Explainable AI logic
def explain_text(text, model, vectorizer, threshold):
    X_sparse = vectorizer.transform([text])
    X_array = X_sparse.toarray()[0]
    
    # Split text into tokens including punctuation/whitespaces to preserve layout
    tokens = re.split(r'(\W+)', text)
    
    highlighted_tokens = []
    word_contributions = {}
    
    for token in tokens:
        # Check if it's a word token
        if not token or not token.strip() or not re.match(r'^[a-zA-Z0-9]+$', token):
            highlighted_tokens.append(token)
            continue
            
        word_lower = token.lower()
        idx = vectorizer.vocabulary_.get(word_lower)
        
        if idx is not None and X_array[idx] > 0:
            coef = model.coef_[0][idx]
            score = X_array[idx]
            contribution = score * coef
            word_contributions[token] = contribution
            
            # Highlight if impact is above threshold
            if abs(contribution) >= threshold:
                if contribution > 0:
                    # Real: Greenish highlight
                    color_bg = "rgba(46, 204, 113, 0.25)"
                    color_border = "#2ecc71"
                    title_text = f"Real-associated (score: +{contribution:.3f})"
                else:
                    # Fake: Reddish highlight
                    color_bg = "rgba(231, 76, 60, 0.25)"
                    color_border = "#e74c3c"
                    title_text = f"Fake-associated (score: {contribution:.3f})"
                
                # HTML span with CSS tooltip or styling
                highlighted_tokens.append(
                    f'<span style="background-color: {color_bg}; border-bottom: 2px solid {color_border}; '
                    f'padding: 2px 4px; border-radius: 3px; cursor: help;" title="{title_text}">{token}</span>'
                )
            else:
                highlighted_tokens.append(token)
        else:
            highlighted_tokens.append(token)
            
    return "".join(highlighted_tokens), word_contributions


# Extractive Text Summarizer function
def summarize_text(text, num_sentences=3):
    # Split text into sentences (handles standard endings followed by spacing)
    sentences = re.split(r'(?<!\w\.\w.)(?<![A-Z][a-z]\.)(?<=\.|\?)\s', text)
    sentences = [s.strip() for s in sentences if len(s.strip()) > 10]
    
    if len(sentences) <= num_sentences:
        return text
        
    # Count word frequencies (excluding common English stopwords)
    words = re.findall(r'\b[a-zA-Z]{3,}\b', text.lower())
    stop_words = {
        'the', 'and', 'are', 'for', 'but', 'not', 'you', 'this', 'that', 'with', 
        'was', 'were', 'have', 'has', 'had', 'been', 'will', 'would', 'should',
        'from', 'about', 'their', 'there', 'they', 'them', 'these', 'those', 'who',
        'him', 'his', 'her', 'she', 'its', 'out', 'into', 'over', 'both', 'some'
    }
    
    word_freq = {}
    for w in words:
        if w not in stop_words:
            word_freq[w] = word_freq.get(w, 0) + 1
            
    if not word_freq:
        return " ".join(sentences[:num_sentences])
        
    # Normalize frequencies
    max_freq = max(word_freq.values())
    for w in word_freq:
        word_freq[w] = word_freq[w] / max_freq
        
    # Score sentences based on word frequency normalized by sentence length
    sentence_scores = {}
    for i, sent in enumerate(sentences):
        sent_words = re.findall(r'\b[a-zA-Z]{3,}\b', sent.lower())
        score = sum(word_freq.get(w, 0) for w in sent_words)
        # Normalize to prevent bias towards long sentences
        sentence_scores[i] = score / len(sent_words) if sent_words else 0
            
    # Select top scored sentences
    top_indices = sorted(sentence_scores, key=sentence_scores.get, reverse=True)[:num_sentences]
    top_indices.sort()  # Maintain chronological order
    
    summary = " ".join([sentences[idx] for idx in top_indices])
    return summary
