import unittest
import io
import json
import os
from app import app, FEATURE_NAMES

class FraudAppTestCase(unittest.TestCase):
    def setUp(self):
        # Configure app for testing
        app.config['TESTING'] = True
        self.client = app.test_client()

    def test_static_index(self):
        """Test if home page loads successfully"""
        response = self.client.get('/')
        self.assertEqual(response.status_code, 200)
        self.assertIn(b'SentinelShield', response.data)

    def test_model_info(self):
        """Test if model information API yields valid keys"""
        response = self.client.get('/api/model_info')
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.data)
        self.assertIn('model_name', data)
        self.assertIn('features', data)
        self.assertEqual(len(data['features']), 30)

    def test_predict_single_normal(self):
        """Test single transaction prediction with typical features"""
        # Create normal looking inputs
        payload = {
            "Amount": 50.0,
            "Time": 3600
        }
        # Zero out V1-V28
        for i in range(1, 29):
            payload[f"V{i}"] = 0.0
            
        response = self.client.post(
            '/api/predict_single',
            data=json.dumps(payload),
            content_type='application/json'
        )
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.data)
        self.assertIn('is_anomaly', data)
        self.assertIn('suspicion_score', data)
        self.assertIn('decision_score', data)
        # Should be normal (false anomaly) for zero-centered baseline
        self.assertFalse(data['is_anomaly'])
        self.assertLess(data['suspicion_score'], 30.0)

    def test_predict_single_outlier(self):
        """Test single prediction with heavily distorted outlier PCA values"""
        payload = {
            "Amount": 5000.0,
            "Time": 42
        }
        # Set large outlier numbers for V1-V28
        for i in range(1, 29):
            payload[f"V{i}"] = -5.0 if i % 2 == 0 else 5.0
            
        response = self.client.post(
            '/api/predict_single',
            data=json.dumps(payload),
            content_type='application/json'
        )
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.data)
        self.assertIn('is_anomaly', data)
        self.assertIn('suspicion_score', data)
        self.assertTrue(data['is_anomaly'])
        self.assertGreater(data['suspicion_score'], 50.0)

    def test_predict_batch_csv(self):
        """Test batch upload CSV endpoint validation & prediction mapping"""
        # Create a mock CSV content with 3 rows
        # Headers matching feature name mapping
        csv_data = "TransactionID,time,amount,V1,V2\n" \
                   "TX101,100,20.0,0.1,-0.1\n" \
                   "TX102,200,5000.0,-5.0,-5.0\n" \
                   "TX103,300,10.0,0.0,0.0\n"
        
        data = {
            'file': (io.BytesIO(csv_data.encode('utf-8')), 'test.csv')
        }
        
        response = self.client.post(
            '/api/predict_batch',
            data=data,
            content_type='multipart/form-data'
        )
        self.assertEqual(response.status_code, 200)
        
        res_data = json.loads(response.data)
        self.assertIn('summary', res_data)
        self.assertIn('transactions', res_data)
        
        summary = res_data['summary']
        self.assertEqual(summary['total'], 3)
        self.assertIn('anomalies', summary)
        self.assertIn('anomaly_rate', summary)
        
        # Check if transaction list mapped correctly
        transactions = res_data['transactions']
        self.assertEqual(len(transactions), 3)
        self.assertEqual(transactions[0]['amount'], 20.0)
        # Check if meta fields from original CSV are matched (ID matches meta_TransactionID)
        self.assertIn('meta_TransactionID', transactions[0])
        self.assertEqual(transactions[0]['meta_TransactionID'], 'TX101')

if __name__ == '__main__':
    unittest.main()
