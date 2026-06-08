import os
import pickle
import numpy as np
import pandas as pd
from flask import Flask, jsonify, request, render_template

app = Flask(__name__, template_folder='templates', static_folder='static')

# Get absolute path to the directory this file is in
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_DIR = os.path.join(BASE_DIR, 'trained-model')

MOVIES_PATH = os.path.join(MODEL_DIR, 'movies.pkl')
SIMILARITY_PATH = os.path.join(MODEL_DIR, 'similarity.pkl')

print("Loading dataset and model...")
try:
    with open(MOVIES_PATH, 'rb') as f:
        movies_df = pickle.load(f)
    
    with open(SIMILARITY_PATH, 'rb') as f:
        similarity_matrix = pickle.load(f)
    
    print(f"Dataset successfully loaded. Movies: {len(movies_df)}, Matrix shape: {similarity_matrix.shape}")
except Exception as e:
    print(f"CRITICAL ERROR LOADING MODELS: {e}")
    movies_df = None
    similarity_matrix = None

@app.route('/')
def index():
    """Serve the main landing page."""
    return render_template('index.html')

@app.route('/api/movies', methods=['GET'])
def get_movies():
    """Return a list of all movies for search autocomplete."""
    if movies_df is None:
        return jsonify({"error": "Dataset not loaded"}), 500
    
    # We return title, genres, movieId, and the row index (index)
    # The row index is directly mapped to the similarity matrix coordinates.
    movie_list = []
    for idx, row in movies_df.iterrows():
        movie_list.append({
            "index": int(idx),
            "movieId": int(row['movieId']),
            "title": str(row['title']),
            "genres": str(row['genres'])
        })
    
    return jsonify(movie_list)

@app.route('/api/recommend', methods=['POST'])
def recommend():
    """Get top movie recommendations based on a selected movie."""
    if movies_df is None or similarity_matrix is None:
        return jsonify({"error": "Models or datasets not loaded"}), 500
    
    data = request.get_json() or {}
    movie_idx = data.get('index')
    num_recommendations = data.get('count', 6)  # Default to 6 recommendations
    
    # Restrict count to sensible values [1, 20]
    num_recommendations = max(1, min(20, int(num_recommendations)))
    
    # If index is not provided, try to search by title
    if movie_idx is None:
        title = data.get('title')
        if not title:
            return jsonify({"error": "Missing movie index or title"}), 400
        
        # Try exact search
        matches = movies_df[movies_df['title'] == title]
        if matches.empty:
            # Try partial search
            matches = movies_df[movies_df['title'].str.contains(title, case=False, na=False)]
            
        if matches.empty:
            return jsonify({"error": f"Movie '{title}' not found in database"}), 404
        
        movie_idx = int(matches.index[0])
    else:
        movie_idx = int(movie_idx)
        if movie_idx < 0 or movie_idx >= len(movies_df):
            return jsonify({"error": f"Invalid movie index: {movie_idx}"}), 400

    try:
        # Get similarity distances for the selected movie
        distances = similarity_matrix[movie_idx]
        
        # Sort distances to find the top similar movies
        # We start sorting, and we exclude the 0th item since it's the movie itself (similarity is 1.0)
        # Note: We sort by similarity value descending (index 1 of tuple)
        raw_list = sorted(list(enumerate(distances)), reverse=True, key=lambda x: x[1])
        
        # Filter out the movie itself if it matches, and grab requested count
        recommended_indices = []
        for i, score in raw_list:
            if i == movie_idx:
                continue
            recommended_indices.append((i, score))
            if len(recommended_indices) >= num_recommendations:
                break
        
        # Build response objects
        recommendations = []
        for idx_match, score in recommended_indices:
            row = movies_df.iloc[idx_match]
            recommendations.append({
                "index": int(idx_match),
                "movieId": int(row['movieId']),
                "title": str(row['title']),
                "genres": str(row['genres']),
                "similarity": float(score)  # Raw similarity score (cosine sim)
            })
            
        selected_movie = movies_df.iloc[movie_idx]
        return jsonify({
            "selected": {
                "index": movie_idx,
                "movieId": int(selected_movie['movieId']),
                "title": str(selected_movie['title']),
                "genres": str(selected_movie['genres'])
            },
            "recommendations": recommendations
        })
        
    except Exception as e:
        return jsonify({"error": f"An error occurred during calculation: {str(e)}"}), 500

@app.route('/api/stats', methods=['GET'])
def get_stats():
    """Return interesting metadata statistics for dashboard."""
    if movies_df is None:
        return jsonify({"error": "Dataset not loaded"}), 500
    
    # Calculate total count and top genres
    total_movies = len(movies_df)
    
    # Explode genres and get counts
    all_genres = movies_df['genres'].str.split('|').explode()
    genre_counts = all_genres.value_counts().to_dict()
    
    # Format top genres
    top_genres = [{"genre": k, "count": int(v)} for k, v in list(genre_counts.items())[:8]]
    
    return jsonify({
        "total_movies": total_movies,
        "top_genres": top_genres
    })

if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5000, debug=True)
