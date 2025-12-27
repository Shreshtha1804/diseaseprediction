# server/app.py
from flask import Flask, request, jsonify
from flask_cors import CORS
import pandas as pd
import numpy as np
import joblib
import os

app = Flask(__name__)
CORS(app)

AUG_PATH = "Expanded_Dataset_with_common.csv"
FALLBACK_PATH = "Expanded_Dataset.csv"
MODEL_PATH = "model.joblib"

data_path = AUG_PATH if os.path.exists(AUG_PATH) else FALLBACK_PATH
if not os.path.exists(data_path):
    raise FileNotFoundError(f"Dataset not found at {data_path}")

print(f"Loading dataset from {data_path} ...")
df = pd.read_csv(data_path)
df = df.drop(columns=[c for c in df.columns if "Unnamed" in c], errors="ignore")

if "diseases" not in df.columns:
    raise ValueError("Dataset must contain 'diseases' column")

SYMPTOMS = [c for c in df.columns if c != "diseases"]
print(f"✔ {len(SYMPTOMS)} symptom columns loaded.")

if not os.path.exists(MODEL_PATH):
    raise FileNotFoundError(f"Model not found at {MODEL_PATH}. Run train_model.py first.")

model = joblib.load(MODEL_PATH)
print("✔ Model loaded.")

@app.route("/symptoms", methods=["GET"])
def get_symptoms():

    return jsonify({"symptoms": SYMPTOMS})

@app.route("/predict", methods=["POST"])
def predict():
    payload = request.get_json(force=True)
    selected = payload.get("symptoms") or []
    if not isinstance(selected, list):
        return jsonify({"error": "symptoms must be a list"}), 400


    vec = np.zeros(len(SYMPTOMS), dtype=int)
    for i, col in enumerate(SYMPTOMS):
        if col in selected:
            vec[i] = 1

    vec = vec.reshape(1, -1)
    probs = model.predict_proba(vec)[0]

    idxs = np.argsort(probs)[-3:][::-1]
    top3 = [{"name": model.classes_[i], "prob": float(probs[i])} for i in idxs]
    return jsonify({"predictions": top3})

@app.route("/")
def home():
    return "Backend running"

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5001, debug=True)
