import pandas as pd
import numpy as np

# Load your original dataset
df = pd.read_csv("Final_Augmented_dataset_Diseases_and_Symptoms.csv")

# Clean bad columns
df = df.drop(columns=[c for c in df.columns if "Unnamed" in c], errors="ignore")

sym_cols = [c for c in df.columns if c != "diseases"]

new_diseases = {
    "common cold": ["cough", "sneezing", "sore throat", "nasal congestion", "headache", "fatigue"],
    "viral fever": ["fever", "headache", "weakness", "body ache", "chills"],
    "migraine": ["headache", "nausea", "vomiting", "sensitivity to light", "fatigue"],
    "flu": ["fever", "cough", "sore throat", "runny nose", "body ache", "fatigue"],
    "allergy": ["sneezing", "itching", "watery eyes", "rash"],
    "stomach infection": ["vomiting", "diarrhea", "abdominal pain", "fever"],
    "food poisoning": ["vomiting", "diarrhea", "abdominal pain", "nausea"],
    "dehydration": ["thirst", "dry mouth", "weakness", "dizziness"],
    "sore throat": ["sore throat", "cough", "hoarse voice"],
}

new_rows = []

for disease, symptoms in new_diseases.items():
    row = {col: 0 for col in sym_cols}
    row["diseases"] = disease


    for sym in sym_cols:
        for keyword in symptoms:
            if keyword.lower() in sym.lower():
                row[sym] = 1
    new_rows.append(row)


new_df = pd.DataFrame(new_rows)


combined = pd.concat([df, new_df], ignore_index=True)

combined.to_csv("Expanded_Dataset.csv", index=False)

print(" Expanded_Dataset.csv created successfully!")
print("New diseases added:", list(new_diseases.keys()))
