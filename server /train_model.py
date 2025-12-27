# server/train_model.py

import pandas as pd
import numpy as np
import joblib
import os
from sklearn.naive_bayes import GaussianNB
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier, VotingClassifier

# Paths
INPUT_PATH = "Expanded_Dataset.csv"   # existing uploaded dataset
OUT_DATASET = "Expanded_Dataset_with_common.csv"
MODEL_OUT = "model.joblib"

if not os.path.exists(INPUT_PATH):
    raise FileNotFoundError(f"Input dataset not found at {INPUT_PATH}")

print(" Loading dataset...")
df = pd.read_csv(INPUT_PATH)

df = df.drop(columns=[c for c in df.columns if "Unnamed" in c], errors="ignore")

cols = df.columns.tolist()
if "diseases" not in cols:
    raise ValueError("Dataset must contain a 'diseases' column.")
symptom_cols = [c for c in cols if c != "diseases"]
print(f"✔ Found {len(symptom_cols)} symptom columns.")

sym_lower_map = {c.lower(): c for c in symptom_cols}

def match_symptoms(keywords):
    matched = []
    for kw in keywords:
        k = kw.lower().replace("-", " ").replace("_", " ").strip()
    
        if k in sym_lower_map:
            matched.append(sym_lower_map[k])
            continue
        found = None
        for col in symptom_cols:
            if k in col.lower() or col.lower() in k:
                found = col
                break
        if found:
            matched.append(found)
    
        k2 = k.replace(" ", "_")
        if k2 in sym_lower_map and sym_lower_map[k2] not in matched:
            matched.append(sym_lower_map[k2])
    
    matched = list(dict.fromkeys(matched))
    return matched

COMMON_DISEASES = {
    "Common Cold": ["cough", "sneezing", "sore throat", "nasal congestion", "headache", "fatigue", "coryza"],
    "Flu": ["fever", "cough", "sore throat", "body ache", "fatigue", "chills", "headache"],
    "Viral Fever": ["fever", "weakness", "headache", "chills", "malaise"],
    "Food Poisoning": ["vomiting", "diarrhea", "abdominal pain", "nausea", "dehydration"],
    "Gastroenteritis": ["vomiting", "diarrhea", "abdominal pain", "nausea"],
    "Sinusitis": ["nasal congestion", "facial pain", "headache", "postnasal drip"],
    "Tonsillitis": ["sore throat", "difficulty in swallowing", "fever", "swollen lymph nodes"],
    "Bronchitis": ["cough", "wheezing", "shortness of breath", "chest tightness", "fever"],
    "Conjunctivitis": ["eye redness", "watery eyes", "eye discharge", "itchiness of eye"],
    "Urinary Tract Infection": ["painful urination", "frequent urination", "lower abdominal pain", "fever"],
    "Allergic Rhinitis": ["sneezing", "runny nose", "itchiness of eye", "nasal congestion"],
    "Migraine": ["headache", "nausea", "vomiting", "sensitivity to light", "disturbance of memory"],
    "Dehydration": ["thirst", "dry mouth", "weakness", "dizziness"],
    "Mild Acne / Skin Rash": ["skin rash", "itching of skin", "acne or pimples"],
    "Mild Back Strain": ["back pain", "muscle pain", "ache all over"],
    "Mild Joint Pain": ["joint pain", "muscle stiffness or tightness", "joint stiffness or tightness"]
}

frames = []
total_added = 0
print("✨ Building synthetic rows for common diseases...")
for disease_name, keywords in COMMON_DISEASES.items():
    matched = match_symptoms(keywords)
    if len(matched) == 0:
        print(f"  ⚠ Warning: couldn't match keywords for '{disease_name}'. Skipping.")
        continue
    
    n_samples = max(40, min(300, int(len(df) * 0.005)))
    samples = []
    for _ in range(n_samples):
        row = dict.fromkeys(symptom_cols, 0)
        
        for s in matched:
            row[s] = 1
        
        noise_count = max(1, int(len(symptom_cols) * 0.002)) 
        noise_cols = np.random.choice(symptom_cols, size=noise_count, replace=False)
        for nc in noise_cols:
            if np.random.rand() < 0.04: 
                row[nc] = 1
        row["diseases"] = disease_name
        samples.append(row)
    df_new = pd.DataFrame(samples)
    frames.append(df_new)
    total_added += len(df_new)
    print(f"  + {len(df_new)} samples for '{disease_name}' (matched symptoms: {matched})")

if len(frames) == 0:
    raise RuntimeError("No synthetic frames created — check your symptom columns.")

df_synth = pd.concat(frames, ignore_index=True)


print(f"\n Original rows: {len(df)}")
print(f" Synthetic rows to add: {len(df_synth)}")
df_combined = pd.concat([df, df_synth], ignore_index=True)

df_combined = df_combined.sample(frac=1, random_state=42).reset_index(drop=True)

print(" Saving augmented dataset...")
df_combined.to_csv(OUT_DATASET, index=False)
print(f"✔ Augmented dataset saved to {OUT_DATASET}")


print("\n Training memory-safe ensemble (GaussianNB + DecisionTree + RandomForest)...")
X = df_combined[symptom_cols].astype("uint8")
y = df_combined["diseases"]

nb = GaussianNB()
dt = DecisionTreeClassifier(max_depth=12, random_state=42)
rf = RandomForestClassifier(n_estimators=80, max_depth=15, n_jobs=-1, random_state=42)

nb.fit(X, y)
print("  ✔ Naive Bayes trained")
dt.fit(X, y)
print("  ✔ Decision Tree trained")
rf.fit(X, y)
print("  ✔ Random Forest trained")

ensemble = VotingClassifier(
    estimators=[("nb", nb), ("dt", dt), ("rf", rf)],
    voting="soft"
)
ensemble.fit(X, y)
print("  ✔ Ensemble trained")

# Save model
joblib.dump(ensemble, MODEL_OUT)
print(f"\n Ensemble saved to {MODEL_OUT}")
print(" All done.")
