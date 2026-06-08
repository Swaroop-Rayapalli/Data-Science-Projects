import numpy as np
import pandas as pd
import pickle
from sklearn.model_selection import train_test_split
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_squared_error, r2_score

df = pd.read_csv("Student_Performance.csv")
X = df.drop('Performance Index', axis=1)
y = df['Performance Index']

X['Extracurricular Activities'] = (
    X['Extracurricular Activities']
    .map({'Yes': 1, 'No': 0})
)   
X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.2,
    random_state=42
)
model = LinearRegression()
model.fit(X_train, y_train)

pred = model.predict(X_test)

with open("model.pkl", "wb") as f:
    pickle.dump(model, f)

print("Model trained and saved!")