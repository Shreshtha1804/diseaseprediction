import { useState, useEffect } from "react";

export default function App() {
  const [symptoms, setSymptoms] = useState([]);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState([]);
  const [result, setResult] = useState([]);

  useEffect(() => {
    fetch("http://127.0.0.1:5001/symptoms")
      .then(res => res.json())
      .then(data => {
        console.log("Loaded symptoms:", data); // debug
        setSymptoms(data);
      })
      .catch(err => console.error("ERROR loading symptoms:", err));
  }, []);

  const toggleSymptom = (symptom) => {
    setSelected(prev =>
      prev.includes(symptom)
        ? prev.filter(s => s !== symptom)
        : [...prev, symptom]
    );
  };

  const predict = () => {
    fetch("http://127.0.0.1:5001/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ symptoms: selected }),
    })
      .then(res => res.json())
      .then(data => setResult(data.predictions));
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold text-center mb-6">
        Disease Predictor
      </h1>

      {/* Search Bar */}
      <input
        type="text"
        className="w-full p-3 border rounded mb-4"
        placeholder="Search symptoms..."
        value={search}
        onChange={e => setSearch(e.target.value)}
      />

      {/* Symptoms List */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 max-h-80 overflow-y-scroll border p-4 rounded">
        {symptoms
          .filter(s => s.toLowerCase().includes(search.toLowerCase()))
          .map((symptom, idx) => (
            <label key={idx} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={selected.includes(symptom)}
                onChange={() => toggleSymptom(symptom)}
              />
              {symptom}
            </label>
          ))}
      </div>

      {/* Predict Button */}
      <button
        onClick={predict}
        className="mt-6 w-full p-3 bg-blue-600 text-white text-lg rounded"
      >
        Predict Disease
      </button>

      {/* Results */}
      {result.length > 0 && (
        <div className="mt-6 p-4 border rounded bg-gray-50">
          <h2 className="text-xl font-bold mb-3">Top Predictions</h2>
          {result.map((r, i) => (
            <p key={i}>
              {i + 1}. <b>{r.disease}</b> — {(r.probability * 100).toFixed(2)}%
            </p>
          ))}
        </div>
      )}
    </div>
  );
}