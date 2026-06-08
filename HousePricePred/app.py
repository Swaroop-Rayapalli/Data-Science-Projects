import joblib
import pandas as pd
import warnings
from flask import Flask, request, render_template

# Suppress sklearn/joblib unpickling and model warnings
warnings.filterwarnings("ignore")

app = Flask(__name__)

model = joblib.load("house_price_model.pkl")

# Dataset column order expected by the original model
FEATURE_NAMES = [
    'area', 'bedrooms', 'bathrooms', 'floors', 'age', 'distance',
    'garage', 'parking', 'garden', 'security', 'school_nearby',
    'hospital_nearby', 'shopping_mall_nearby', 'public_transport',
    'crime_rate', 'population_density', 'location', 'income_level'
]

# Default values computed from dataset medians/modes for un-inputted features
DEFAULTS = {
    'floors': 2.0,
    'age': 20.0,
    'distance': 15.0,
    'garage': 1.0,
    'parking': 0.0,
    'garden': 1.0,
    'security': 0.0,
    'school_nearby': 1.0,
    'hospital_nearby': 0.0,
    'shopping_mall_nearby': 0.0,
    'public_transport': 1.0,
    'crime_rate': 5.022946110697763,
    'population_density': 5060.5,
    'location': 1,       # 'medium'
    'income_level': 2    # 'mid'
}

@app.route("/", methods=["GET", "POST"])
def home():
    if request.method == "POST":
        try:
            area = float(request.form["area"])
            rooms = int(request.form["rooms"])
            bathrooms = int(request.form["bathrooms"])

            # Construct row with the full 18 features (using user inputs + dataset defaults)
            feature_values = [[
                area, rooms, bathrooms,
                DEFAULTS['floors'], DEFAULTS['age'], DEFAULTS['distance'],
                DEFAULTS['garage'], DEFAULTS['parking'], DEFAULTS['garden'],
                DEFAULTS['security'], DEFAULTS['school_nearby'], DEFAULTS['hospital_nearby'],
                DEFAULTS['shopping_mall_nearby'], DEFAULTS['public_transport'],
                DEFAULTS['crime_rate'], DEFAULTS['population_density'],
                DEFAULTS['location'], DEFAULTS['income_level']
            ]]

            # Convert to DataFrame with columns matching the model training features
            X_pred = pd.DataFrame(feature_values, columns=FEATURE_NAMES)

            # Predict using the original model
            prediction = model.predict(X_pred)[0]

            # Format prediction as currency (Rupees)
            formatted_prediction = f"₹{prediction:,.2f}"

            return render_template(
                "index.html",
                prediction=formatted_prediction,
                area=area,
                rooms=rooms,
                bathrooms=bathrooms
            )
        except Exception as e:
            return render_template(
                "index.html",
                error=str(e)
            )

    return render_template("index.html")

if __name__ == "__main__":
    app.run(debug=True)