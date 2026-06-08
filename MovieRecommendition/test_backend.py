import unittest
import json
from app import app

class TestMovieRecommendationAPI(unittest.TestCase):
    
    @classmethod
    def setUpClass(cls):
        # Configure app for testing
        app.config['TESTING'] = True
        cls.client = app.test_client()

    def test_1_index_page(self):
        """Test if the main HTML landing page is successfully served."""
        response = self.client.get('/')
        self.assertEqual(response.status_code, 200)
        self.assertIn(b'CineSuggest', response.data)
        self.assertIn(b'Discover Your Next', response.data)

    def test_2_api_movies_list(self):
        """Test the list of movies for autocomplete."""
        response = self.client.get('/api/movies')
        self.assertEqual(response.status_code, 200)
        
        movies = json.loads(response.data)
        self.assertIsInstance(movies, list)
        self.assertEqual(len(movies), 9742)
        
        # Verify first movie is Toy Story
        first_movie = movies[0]
        self.assertEqual(first_movie['index'], 0)
        self.assertEqual(first_movie['movieId'], 1)
        self.assertEqual(first_movie['title'], 'Toy Story (1995)')
        self.assertIn('genres', first_movie)

    def test_3_api_stats(self):
        """Test dataset statistics endpoint."""
        response = self.client.get('/api/stats')
        self.assertEqual(response.status_code, 200)
        
        stats = json.loads(response.data)
        self.assertIn('total_movies', stats)
        self.assertEqual(stats['total_movies'], 9742)
        self.assertIn('top_genres', stats)
        self.assertIsInstance(stats['top_genres'], list)
        self.assertGreater(len(stats['top_genres']), 0)

    def test_4_recommendation_by_index(self):
        """Test recommendations by providing index (0 = Toy Story)."""
        payload = {'index': 0, 'count': 5}
        response = self.client.post(
            '/api/recommend',
            data=json.dumps(payload),
            content_type='application/json'
        )
        self.assertEqual(response.status_code, 200)
        
        data = json.loads(response.data)
        self.assertIn('selected', data)
        self.assertEqual(data['selected']['title'], 'Toy Story (1995)')
        
        self.assertIn('recommendations', data)
        recs = data['recommendations']
        self.assertEqual(len(recs), 5)
        
        # Verify recommended movies have correct keys
        for rec in recs:
            self.assertIn('index', rec)
            self.assertIn('movieId', rec)
            self.assertIn('title', rec)
            self.assertIn('genres', rec)
            self.assertIn('similarity', rec)
            self.assertGreater(rec['similarity'], 0.0)

    def test_5_recommendation_by_title(self):
        """Test recommendations by searching a title (Inception)."""
        payload = {'title': 'Inception (2010)', 'count': 3}
        response = self.client.post(
            '/api/recommend',
            data=json.dumps(payload),
            content_type='application/json'
        )
        self.assertEqual(response.status_code, 200)
        
        data = json.loads(response.data)
        self.assertIn('selected', data)
        self.assertTrue('Inception' in data['selected']['title'])
        self.assertEqual(len(data['recommendations']), 3)

    def test_6_recommendation_partial_title(self):
        """Test recommendations by searching a partial title (Matrix)."""
        payload = {'title': 'Matrix', 'count': 3}
        response = self.client.post(
            '/api/recommend',
            data=json.dumps(payload),
            content_type='application/json'
        )
        self.assertEqual(response.status_code, 200)
        
        data = json.loads(response.data)
        self.assertIn('selected', data)
        self.assertTrue('Matrix' in data['selected']['title'])

    def test_7_invalid_index_error(self):
        """Test boundary errors for invalid indices."""
        payload = {'index': 99999}
        response = self.client.post(
            '/api/recommend',
            data=json.dumps(payload),
            content_type='application/json'
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn(b'error', response.data)

    def test_8_movie_not_found_error(self):
        """Test error when movie title is not found."""
        payload = {'title': 'NonExistentMoviexyz123'}
        response = self.client.post(
            '/api/recommend',
            data=json.dumps(payload),
            content_type='application/json'
        )
        self.assertEqual(response.status_code, 404)
        self.assertIn(b'error', response.data)

if __name__ == '__main__':
    unittest.main()
