import unittest
import json
from app import app

class SaleForecastingTestCase(unittest.TestCase):
    
    def setUp(self):
        # Set up Flask testing client
        self.app = app.test_client()
        self.app.testing = True

    def test_index_route(self):
        """Test that the index route loads the main HTML page."""
        response = self.app.get('/')
        self.assertEqual(response.status_code, 200)
        self.assertIn(b'<!DOCTYPE html>', response.data)
        self.assertIn(b'HelixSales', response.data)

    def test_model_info_api(self):
        """Test the GET /api/model_info endpoint."""
        response = self.app.get('/api/model_info')
        self.assertEqual(response.status_code, 200)
        
        data = json.loads(response.data)
        self.assertIn('model_name', data)
        self.assertIn('growth', data)
        self.assertIn('seasonalities', data)
        self.assertIn('history_date_range', data)
        self.assertIn('total_training_records', data)
        self.assertIn('dow_average_orders', data)
        
        self.assertEqual(data['growth'], 'linear')
        self.assertEqual(data['history_date_range']['start'], '2015-01-03')
        self.assertEqual(data['history_date_range']['end'], '2018-12-30')

    def test_history_api(self):
        """Test the GET /api/history endpoint with different granularities."""
        # Test default (monthly)
        response = self.app.get('/api/history')
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.data)
        self.assertIn('stats', data)
        self.assertIn('history', data)
        self.assertEqual(data['granularity'], 'monthly')
        self.assertTrue(len(data['history']) > 0)
        
        # Verify columns of a history record
        record = data['history'][0]
        self.assertIn('ds', record)
        self.assertIn('sales', record)
        self.assertIn('orders', record)
        self.assertIn('avg_order', record)

        # Test weekly
        response_weekly = self.app.get('/api/history?granularity=weekly')
        self.assertEqual(response_weekly.status_code, 200)
        data_weekly = json.loads(response_weekly.data)
        self.assertEqual(data_weekly['granularity'], 'weekly')
        self.assertTrue(len(data_weekly['history']) > 0)

        # Test daily
        response_daily = self.app.get('/api/history?granularity=daily')
        self.assertEqual(response_daily.status_code, 200)
        data_daily = json.loads(response_daily.data)
        self.assertEqual(data_daily['granularity'], 'daily')
        self.assertTrue(len(data_daily['history']) > 0)

    def test_forecast_api(self):
        """Test the POST /api/forecast endpoint."""
        payload = {
            "periods": 30,
            "granularity": "daily"
        }
        response = self.app.post('/api/forecast', 
                                 data=json.dumps(payload), 
                                 content_type='application/json')
        self.assertEqual(response.status_code, 200)
        
        data = json.loads(response.data)
        self.assertIn('forecast', data)
        self.assertIn('summary', data)
        
        # Verify forecast records
        self.assertEqual(len(data['forecast']), 30)
        record = data['forecast'][0]
        self.assertIn('ds', record)
        self.assertIn('sales', record)
        self.assertIn('sales_lower', record)
        self.assertIn('sales_upper', record)
        self.assertIn('orders', record)
        self.assertIn('yhat', record)

        # Verify summary stats
        self.assertIn('forecast_sales', data['summary'])
        self.assertIn('forecast_orders', data['summary'])
        self.assertIn('avg_order_value', data['summary'])
        self.assertEqual(data['summary']['horizon_days'], 30)

    def test_simulate_api(self):
        """Test the POST /api/simulate endpoint."""
        payload = {
            "start_date": "2019-01-01",
            "end_date": "2019-01-10",
            "value_boost": 10.0,
            "custom_daily_orders": 5
        }
        response = self.app.post('/api/simulate',
                                 data=json.dumps(payload),
                                 content_type='application/json')
        self.assertEqual(response.status_code, 200)
        
        data = json.loads(response.data)
        self.assertIn('simulation', data)
        self.assertIn('summary', data)
        
        # Check simulation length
        self.assertEqual(len(data['simulation']), 10)
        self.assertEqual(data['summary']['days_simulated'], 10)
        self.assertEqual(data['summary']['value_boost_applied'], 10.0)
        
        # Check that average orders in simulation match custom orders parameter
        record = data['simulation'][0]
        self.assertEqual(record['orders'], 5.0)

    def test_insights_api(self):
        """Test the GET /api/insights endpoint."""
        response = self.app.get('/api/insights')
        self.assertEqual(response.status_code, 200)
        
        data = json.loads(response.data)
        self.assertIn('weekly_seasonality', data)
        self.assertIn('yearly_seasonality', data)
        self.assertIn('trend', data)
        
        self.assertEqual(len(data['weekly_seasonality']), 7)
        self.assertEqual(len(data['yearly_seasonality']), 12)
        self.assertEqual(len(data['trend']), 20)

if __name__ == '__main__':
    unittest.main()
