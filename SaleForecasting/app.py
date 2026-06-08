import os
import pickle
import numpy as np
import pandas as pd
from flask import Flask, request, jsonify

app = Flask(__name__, static_folder='static', static_url_path='')

MODEL_PATH = os.path.join(os.path.dirname(__file__), 'trained_model', 'prophet_model.pkl')
model = None

# Global caches for historical data & scaling stats
dow_avg_counts = {}
history_daily = None
history_weekly = None
history_monthly = None
history_stats = {}

def load_model_and_prepare_data():
    global model, dow_avg_counts, history_daily, history_weekly, history_monthly, history_stats
    try:
        print(f"Loading Prophet model from: {MODEL_PATH}")
        with open(MODEL_PATH, 'rb') as f:
            model = pickle.load(f)
        print("Prophet model loaded successfully!")

        # 1. Process History
        history = model.history.copy()
        
        # Calculate daily aggregates
        daily = history.groupby('ds').agg(
            sales=('y', 'sum'),
            orders=('y', 'count'),
            avg_order=('y', 'mean')
        ).reset_index()
        daily['day_of_week'] = daily['ds'].dt.dayofweek

        # 2. Pre-calculate Day-of-Week scaling factors for order counts
        # (Mon=0, Sun=6)
        dow_counts = daily.groupby('day_of_week')['orders'].mean().to_dict()
        # Fallback values if some days are missing
        for i in range(7):
            dow_avg_counts[i] = float(dow_counts.get(i, 8.0))
        
        # 3. Create Resampled historical dataframes
        # Weekly
        weekly = daily.resample('W', on='ds').agg({
            'sales': 'sum',
            'orders': 'sum',
            'avg_order': 'mean'
        }).reset_index()
        
        # Monthly (Using 'ME' for month-end resampling in Pandas 3.0+)
        monthly = daily.resample('ME', on='ds').agg({
            'sales': 'sum',
            'orders': 'sum',
            'avg_order': 'mean'
        }).reset_index()

        # Cache them formatted as strings
        history_daily = daily.copy()
        history_daily['ds'] = history_daily['ds'].dt.strftime('%Y-%m-%d')
        
        history_weekly = weekly.copy()
        history_weekly['ds'] = history_weekly['ds'].dt.strftime('%Y-%m-%d')
        
        history_monthly = monthly.copy()
        history_monthly['ds'] = history_monthly['ds'].dt.strftime('%Y-%m-%d')

        # 4. Pre-calculate global stats for dashboard KPIs
        total_sales = float(history['y'].sum())
        total_orders = int(len(history))
        avg_order_value = float(history['y'].mean())
        active_days = int(len(daily))
        avg_daily_sales = float(daily['sales'].mean())
        
        history_stats = {
            "total_sales": round(total_sales, 2),
            "total_orders": total_orders,
            "avg_order_value": round(avg_order_value, 2),
            "active_days": active_days,
            "avg_daily_sales": round(avg_daily_sales, 2),
            "min_date": history['ds'].min().strftime('%Y-%m-%d'),
            "max_date": history['ds'].max().strftime('%Y-%m-%d')
        }
        print("Data structures pre-calculated and cached successfully!")

    except Exception as e:
        print(f"Error loading model or preparing data: {e}")
        import traceback
        traceback.print_exc()

# Load at start
load_model_and_prepare_data()

@app.route('/')
def index():
    return app.send_static_file('index.html')

@app.route('/api/model_info', methods=['GET'])
def get_model_info():
    if model is None:
        return jsonify({"error": "Prophet model not loaded"}), 500
    
    return jsonify({
        "model_name": "Meta Prophet Time-Series Forecaster",
        "growth": getattr(model, 'growth', 'linear'),
        "seasonalities": list(getattr(model, 'seasonalities', {}).keys()),
        "component_modes": {
            "additive": model.component_modes.get('additive', []),
            "multiplicative": model.component_modes.get('multiplicative', [])
        },
        "history_date_range": {
            "start": history_stats.get("min_date"),
            "end": history_stats.get("max_date")
        },
        "total_training_records": history_stats.get("total_orders"),
        "dow_average_orders": {
            "Monday": round(dow_avg_counts[0], 2),
            "Tuesday": round(dow_avg_counts[1], 2),
            "Wednesday": round(dow_avg_counts[2], 2),
            "Thursday": round(dow_avg_counts[3], 2),
            "Friday": round(dow_avg_counts[4], 2),
            "Saturday": round(dow_avg_counts[5], 2),
            "Sunday": round(dow_avg_counts[6], 2)
        }
    })

@app.route('/api/history', methods=['GET'])
def get_history():
    if model is None or history_daily is None:
        return jsonify({"error": "Data not loaded"}), 500
    
    granularity = request.args.get('granularity', 'monthly').lower()
    
    if granularity == 'daily':
        data_records = history_daily.to_dict(orient='records')
    elif granularity == 'weekly':
        data_records = history_weekly.to_dict(orient='records')
    else:  # default monthly
        data_records = history_monthly.to_dict(orient='records')
        
    return jsonify({
        "stats": history_stats,
        "granularity": granularity,
        "history": data_records
    })

@app.route('/api/forecast', methods=['POST'])
def run_forecast():
    if model is None:
        return jsonify({"error": "Model not loaded"}), 500
        
    try:
        data = request.get_json(silent=True) or {}
        periods = int(data.get('periods', 90))
        granularity = data.get('granularity', 'daily').lower()
        
        if periods <= 0 or periods > 730:
            return jsonify({"error": "Periods must be between 1 and 730 days."}), 400

        # Generate future dataframe spanning from max date
        future = model.make_future_dataframe(periods=periods, freq='D')
        
        # Predict
        forecast = model.predict(future)
        
        # Filter to only keep future forecasted dates
        max_history_date = pd.to_datetime(history_stats["max_date"])
        forecast_only = forecast[forecast['ds'] > max_history_date].copy()
        
        # Scale predictions to total sales using day-of-week transaction multipliers
        forecast_only['day_of_week'] = forecast_only['ds'].dt.dayofweek
        forecast_only['orders'] = forecast_only['day_of_week'].map(dow_avg_counts)
        
        # Calculate expected total sales and uncertainty bands
        forecast_only['sales'] = forecast_only['yhat'] * forecast_only['orders']
        forecast_only['sales_lower'] = forecast_only['yhat_lower'] * forecast_only['orders']
        forecast_only['sales_upper'] = forecast_only['yhat_upper'] * forecast_only['orders']
        
        # Prepare response based on granularity
        if granularity == 'weekly':
            resampled = forecast_only.resample('W', on='ds').agg({
                'sales': 'sum',
                'sales_lower': 'sum',
                'sales_upper': 'sum',
                'orders': 'sum',
                'yhat': 'mean',
                'trend': 'mean'
            }).reset_index()
            resampled['ds'] = resampled['ds'].dt.strftime('%Y-%m-%d')
            forecast_records = resampled.to_dict(orient='records')
            
        elif granularity == 'monthly':
            resampled = forecast_only.resample('ME', on='ds').agg({
                'sales': 'sum',
                'sales_lower': 'sum',
                'sales_upper': 'sum',
                'orders': 'sum',
                'yhat': 'mean',
                'trend': 'mean'
            }).reset_index()
            resampled['ds'] = resampled['ds'].dt.strftime('%Y-%m-%d')
            forecast_records = resampled.to_dict(orient='records')
            
        else:  # daily
            forecast_only['ds_str'] = forecast_only['ds'].dt.strftime('%Y-%m-%d')
            # Select key columns to minimize payload size
            columns_to_send = ['ds_str', 'sales', 'sales_lower', 'sales_upper', 'orders', 'yhat', 'trend']
            forecast_records = (
                forecast_only[columns_to_send]
                .rename(columns={'ds_str': 'ds'})
                .to_dict(orient='records')
            )
            
        # Summary of the forecast period
        total_forecast_sales = float(forecast_only['sales'].sum())
        total_forecast_orders = int(forecast_only['orders'].sum())
        avg_forecast_order_value = float(forecast_only['yhat'].mean())
        
        # Compute growth vs last historical period of same length
        hist_days = len(history_daily)
        compare_len = min(periods, hist_days)
        last_hist_sales = float(history_daily.tail(compare_len)['sales'].sum())
        
        growth_rate = 0.0
        if last_hist_sales > 0:
            growth_rate = round(((total_forecast_sales - last_hist_sales) / last_hist_sales) * 100, 2)
            
        return jsonify({
            "forecast": forecast_records,
            "granularity": granularity,
            "summary": {
                "forecast_sales": round(total_forecast_sales, 2),
                "forecast_orders": total_forecast_orders,
                "avg_order_value": round(avg_forecast_order_value, 2),
                "horizon_days": periods,
                "compared_to_past_sales": round(last_hist_sales, 2),
                "growth_rate_pct": growth_rate
            }
        })
        
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"error": f"Forecasting engine failure: {str(e)}"}), 500

@app.route('/api/simulate', methods=['POST'])
def run_simulation():
    if model is None:
        return jsonify({"error": "Model not loaded"}), 500
        
    try:
        data = request.get_json(silent=True) or {}
        start_date_str = data.get('start_date')
        end_date_str = data.get('end_date')
        custom_daily_orders = data.get('custom_daily_orders') # Option to set fixed number of orders/day
        value_boost = float(data.get('value_boost', 0.0))  # Percentage boost to transaction values (-100 to +200)
        
        if not start_date_str or not end_date_str:
            return jsonify({"error": "Missing start_date or end_date parameter."}), 400
            
        start_date = pd.to_datetime(start_date_str)
        end_date = pd.to_datetime(end_date_str)
        
        if start_date > end_date:
            return jsonify({"error": "Start date must be before or equal to end date."}), 400
            
        days_diff = (end_date - start_date).days + 1
        if days_diff > 366:
            return jsonify({"error": "Simulation range is capped at 1 year (366 days) to prevent timeouts."}), 400
            
        # Create dates index
        dates = pd.date_range(start=start_date, end=end_date, freq='D')
        future = pd.DataFrame({'ds': dates})
        
        # Predict
        forecast = model.predict(future)
        
        # Calculate scaling order counts
        forecast['day_of_week'] = forecast['ds'].dt.dayofweek
        if custom_daily_orders is not None:
            forecast['orders'] = float(custom_daily_orders)
        else:
            forecast['orders'] = forecast['day_of_week'].map(dow_avg_counts)
            
        # Apply valuation boost multiplier
        boost_multiplier = 1.0 + (value_boost / 100.0)
        
        # Apply scale & boost
        forecast['avg_order'] = forecast['yhat'] * boost_multiplier
        forecast['sales'] = forecast['avg_order'] * forecast['orders']
        
        forecast['sales_lower'] = forecast['yhat_lower'] * boost_multiplier * forecast['orders']
        forecast['sales_upper'] = forecast['yhat_upper'] * boost_multiplier * forecast['orders']
        
        # Prepare response
        forecast['ds_str'] = forecast['ds'].dt.strftime('%Y-%m-%d')
        sim_records = (
            forecast[['ds_str', 'sales', 'sales_lower', 'sales_upper', 'orders', 'avg_order']]
            .rename(columns={'ds_str': 'ds'})
            .to_dict(orient='records')
        )
        
        total_sim_sales = float(forecast['sales'].sum())
        total_sim_orders = int(forecast['orders'].sum())
        avg_sim_order_value = float(forecast['avg_order'].mean())
        
        return jsonify({
            "simulation": sim_records,
            "summary": {
                "total_sales": round(total_sim_sales, 2),
                "total_orders": total_sim_orders,
                "avg_order_value": round(avg_sim_order_value, 2),
                "days_simulated": days_diff,
                "value_boost_applied": value_boost
            }
        })
        
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"error": f"Simulation failure: {str(e)}"}), 500

@app.route('/api/insights', methods=['GET'])
def get_insights():
    if model is None:
        return jsonify({"error": "Model not loaded"}), 500
        
    try:
        # Extract components to understand weekly and yearly trends
        # Let's create a representative sample of dates to evaluate components:
        # A day range spanning one week for weekly seasonality:
        weekly_dates = pd.date_range(start='2018-01-01', periods=7, freq='D') # Jan 1, 2018 is a Monday
        weekly_df = pd.DataFrame({'ds': weekly_dates})
        weekly_forecast = model.predict(weekly_df)
        weekly_seasonality = [
            {"day": date.strftime('%A'), "weekly_effect": float(val)}
            for date, val in zip(weekly_dates, weekly_forecast['weekly'])
        ]
        
        # A day range spanning one year (12 months) for yearly seasonality:
        monthly_dates = pd.date_range(start='2018-01-15', periods=12, freq='ME')
        monthly_df = pd.DataFrame({'ds': monthly_dates})
        monthly_forecast = model.predict(monthly_df)
        yearly_seasonality = [
            {"month": date.strftime('%B'), "yearly_effect": float(val)}
            for date, val in zip(monthly_dates, monthly_forecast['yearly'])
        ]
        
        # Trend over the training period
        history_start = pd.to_datetime(history_stats["min_date"])
        history_end = pd.to_datetime(history_stats["max_date"])
        trend_dates = pd.date_range(start=history_start, end=history_end, periods=20)
        trend_df = pd.DataFrame({'ds': trend_dates})
        trend_forecast = model.predict(trend_df)
        trend_values = [
            {"ds": date.strftime('%Y-%m-%d'), "trend": float(val)}
            for date, val in zip(trend_dates, trend_forecast['trend'])
        ]
        
        return jsonify({
            "weekly_seasonality": weekly_seasonality,
            "yearly_seasonality": yearly_seasonality,
            "trend": trend_values
        })
        
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"error": f"Insights engine failure: {str(e)}"}), 500

if __name__ == '__main__':
    # Run Flask application on port 5003
    app.run(host='127.0.0.1', port=5003, debug=True)
