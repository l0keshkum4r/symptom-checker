// App.js - Main Application File
import { GoogleGenerativeAI } from "@google/generative-ai";
import * as SQLite from "expo-sqlite";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  CheckCircle,
  ChevronRight,
  Clock,
  Trash2,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

// Initialize Database
let db;

// Initialize Database Tables
const initDatabase = async () => {
  try {
    db = await SQLite.openDatabaseAsync("symptomChecker.db");

    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS symptom_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        symptoms TEXT NOT NULL,
        diagnosis TEXT NOT NULL,
        severity TEXT,
        recommendations TEXT,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    console.log("Database initialized");
  } catch (error) {
    console.log("Database error:", error);
  }
};

// Gemini AI Integration
const analyzeWithGemini = async (symptoms) => {
  try {
    // Initialize Gemini AI
    const genAI = new GoogleGenerativeAI("add your gemini API key");

    // Get the model
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

    // Create a detailed prompt for medical symptom analysis
    const prompt = `You are a medical assistant helping to analyze symptoms. 
    
User's symptoms: ${symptoms}

Please analyze these symptoms and provide a response in the following JSON format ONLY (no additional text):
{
  "condition": "Name of the most likely condition",
  "severity": "mild, moderate, or severe",
  "recommendations": [
    "First recommendation",
    "Second recommendation",
    "Third recommendation",
    "Fourth recommendation"
  ]
}

Important guidelines:
- If symptoms suggest emergency (chest pain, difficulty breathing, severe headache with confusion, etc.), mark as "severe" and recommend calling 911
- Provide 4-5 specific, actionable recommendations
- Always include when to seek medical care
- Be conservative and recommend professional consultation when uncertain`;

    // Generate content
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const text = response.text();

    console.log("Gemini Response:", text);

    // Parse the JSON response
    // Remove markdown code blocks if present
    let jsonText = text.trim();
    if (jsonText.startsWith("```json")) {
      jsonText = jsonText.replace(/```json\n?/g, "").replace(/```\n?/g, "");
    } else if (jsonText.startsWith("```")) {
      jsonText = jsonText.replace(/```\n?/g, "");
    }

    const parsedResponse = JSON.parse(jsonText);

    return parsedResponse;
  } catch (error) {
    console.error("Gemini API Error:", error);
    return null;
  }
};

// Fallback local symptom database
const fallbackDiagnosis = (symptoms) => {
  const symptomDatabase = {
    "fever, cough, fatigue": {
      condition: "Common Cold or Flu",
      severity: "mild",
      recommendations: [
        "Rest and stay hydrated",
        "Take over-the-counter fever reducers",
        "Monitor symptoms for 3-5 days",
        "See a doctor if symptoms worsen or persist beyond a week",
      ],
    },
    "fever, cough, difficulty breathing": {
      condition: "Respiratory Infection",
      severity: "moderate",
      recommendations: [
        "Seek medical attention within 24 hours",
        "Rest and stay hydrated",
        "Monitor oxygen levels if possible",
        "Avoid strenuous activities",
      ],
    },
    "chest pain, shortness of breath": {
      condition: "Potential Cardiac Issue",
      severity: "severe",
      recommendations: [
        "SEEK IMMEDIATE EMERGENCY CARE - CALL 911",
        "Do not drive yourself",
        "Chew aspirin if available and not allergic",
        "Stay calm and sit down",
      ],
    },
    "headache, fever, stiff neck": {
      condition: "Possible Meningitis",
      severity: "severe",
      recommendations: [
        "SEEK IMMEDIATE EMERGENCY CARE",
        "This could be a serious infection",
        "Do not delay medical attention",
        "Call emergency services",
      ],
    },
    "sore throat, fever, swollen glands": {
      condition: "Strep Throat or Tonsillitis",
      severity: "mild",
      recommendations: [
        "Schedule appointment with doctor",
        "May need antibiotics",
        "Gargle with warm salt water",
        "Stay hydrated and rest",
      ],
    },
    "nausea, vomiting, diarrhea": {
      condition: "Gastroenteritis (Stomach Flu)",
      severity: "mild",
      recommendations: [
        "Stay hydrated with clear fluids",
        "Rest and avoid solid foods initially",
        "See doctor if symptoms persist beyond 2 days",
        "Seek care if signs of dehydration appear",
      ],
    },
    "rash, fever, joint pain": {
      condition: "Viral Infection or Allergic Reaction",
      severity: "moderate",
      recommendations: [
        "Consult doctor within 24-48 hours",
        "Take antihistamines for itching",
        "Avoid known allergens",
        "Monitor for spreading or worsening",
      ],
    },
  };

  const normalizedInput = symptoms.toLowerCase().trim();

  for (const [key, value] of Object.entries(symptomDatabase)) {
    const keywords = key.split(", ");
    const matches = keywords.filter((keyword) =>
      normalizedInput.includes(keyword)
    );

    if (matches.length >= 2) {
      return value;
    }
  }

  return {
    condition: "Unable to Determine",
    severity: "unknown",
    recommendations: [
      "Your symptoms are not specific enough for assessment",
      "Please consult with a healthcare professional",
      "Describe your symptoms in detail to a doctor",
      "Seek immediate care if symptoms are severe",
    ],
  };
};

// Database Operations
const saveToHistory = async (symptoms, diagnosis) => {
  try {
    const result = await db.runAsync(
      "INSERT INTO symptom_history (symptoms, diagnosis, severity, recommendations) VALUES (?, ?, ?, ?)",
      [
        symptoms,
        diagnosis.condition,
        diagnosis.severity || "unknown",
        JSON.stringify(diagnosis.recommendations),
      ]
    );
    return result;
  } catch (error) {
    console.error("Error saving to history:", error);
    throw error;
  }
};

const loadHistory = async () => {
  try {
    const rows = await db.getAllAsync(
      "SELECT * FROM symptom_history ORDER BY timestamp DESC LIMIT 10"
    );
    return rows;
  } catch (error) {
    console.error("Error loading history:", error);
    throw error;
  }
};

const deleteHistoryItem = async (id) => {
  try {
    const result = await db.runAsync(
      "DELETE FROM symptom_history WHERE id = ?",
      [id]
    );
    return result;
  } catch (error) {
    console.error("Error deleting history item:", error);
    throw error;
  }
};

const clearAllHistory = async () => {
  try {
    const result = await db.runAsync("DELETE FROM symptom_history");
    return result;
  } catch (error) {
    console.error("Error clearing history:", error);
    throw error;
  }
};

// Main Component
export default function SymptomChecker() {
  const [symptoms, setSymptoms] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showDisclaimer, setShowDisclaimer] = useState(true);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState([]);
  const [selectedHistoryItem, setSelectedHistoryItem] = useState(null);

  useEffect(() => {
    initDatabase();
  }, []);

  const analyzeSymptoms = async () => {
    if (!symptoms.trim()) return;

    setLoading(true);
    setResult(null);

    try {
      // Try Gemini AI first
      let diagnosis = await analyzeWithGemini(symptoms);

      // If AI fails or returns no data, use fallback
      if (!diagnosis) {
        console.log("Gemini AI failed, using fallback diagnosis");
        diagnosis = fallbackDiagnosis(symptoms);
      }

      setResult(diagnosis);

      // Save to history
      await saveToHistory(symptoms, diagnosis);
    } catch (error) {
      console.error("Error analyzing symptoms:", error);
      // Use fallback on error
      const diagnosis = fallbackDiagnosis(symptoms);
      setResult(diagnosis);
      await saveToHistory(symptoms, diagnosis);
    } finally {
      setLoading(false);
    }
  };

  const loadHistoryData = async () => {
    try {
      const historyData = await loadHistory();
      setHistory(historyData);
      setShowHistory(true);
    } catch (error) {
      console.error("Error loading history:", error);
      Alert.alert("Error", "Failed to load history");
    }
  };

  const viewHistoryDetails = (item) => {
    setSelectedHistoryItem(item);
  };

  const deleteHistory = async (id) => {
    Alert.alert("Delete Entry", "Are you sure you want to delete this entry?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteHistoryItem(id);
            if (selectedHistoryItem && selectedHistoryItem.id === id) {
              setSelectedHistoryItem(null);
            }
            loadHistoryData();
          } catch (error) {
            console.error("Error deleting history:", error);
          }
        },
      },
    ]);
  };

  const clearHistory = async () => {
    Alert.alert(
      "Clear History",
      "Are you sure you want to clear all history?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear",
          style: "destructive",
          onPress: async () => {
            try {
              await clearAllHistory();
              setHistory([]);
              setSelectedHistoryItem(null);
              Alert.alert("Success", "History cleared");
            } catch (error) {
              Alert.alert("Error", "Failed to clear history");
            }
          },
        },
      ]
    );
  };

  const getSeverityColor = (severity) => {
    switch (severity) {
      case "mild":
        return "#10b981";
      case "moderate":
        return "#f59e0b";
      case "severe":
        return "#ef4444";
      default:
        return "#6b7280";
    }
  };

  const reset = () => {
    setSymptoms("");
    setResult(null);
  };

  if (showDisclaimer) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.disclaimerContainer}>
          <AlertCircle
            size={64}
            color="#ef4444"
            style={styles.disclaimerIcon}
          />
          <Text style={styles.disclaimerTitle}>Medical Disclaimer</Text>
          <Text style={styles.disclaimerText}>
            This app provides general information only and is NOT a substitute
            for professional medical advice, diagnosis, or treatment.
          </Text>
          <Text style={styles.disclaimerText}>
            • Always seek the advice of your physician or qualified health
            provider
          </Text>
          <Text style={styles.disclaimerText}>
            • Never disregard professional medical advice
          </Text>
          <Text style={styles.disclaimerText}>
            • In case of emergency, call 911 immediately
          </Text>
          <TouchableOpacity
            style={styles.acceptButton}
            onPress={() => setShowDisclaimer(false)}
          >
            <Text style={styles.acceptButtonText}>I Understand</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // History Detail View
  if (selectedHistoryItem) {
    const recommendations = JSON.parse(selectedHistoryItem.recommendations);
    return (
      <SafeAreaView style={styles.container}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => setSelectedHistoryItem(null)}
          >
            <ArrowLeft size={24} color="#3b82f6" />
            <Text style={styles.backButtonText}>Back to History</Text>
          </TouchableOpacity>

          <View style={styles.detailHeader}>
            <Text style={styles.detailDate}>
              {new Date(selectedHistoryItem.timestamp).toLocaleDateString(
                "en-US",
                {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                }
              )}
            </Text>
            <Text style={styles.detailTime}>
              {new Date(selectedHistoryItem.timestamp).toLocaleTimeString(
                "en-US",
                {
                  hour: "2-digit",
                  minute: "2-digit",
                }
              )}
            </Text>
          </View>

          <View style={styles.detailCard}>
            <Text style={styles.detailLabel}>Symptoms Reported:</Text>
            <Text style={styles.detailSymptoms}>
              {selectedHistoryItem.symptoms}
            </Text>
          </View>

          <View style={styles.resultContainer}>
            <View
              style={[
                styles.severityBadge,
                {
                  backgroundColor: getSeverityColor(
                    selectedHistoryItem.severity
                  ),
                },
              ]}
            >
              <Text style={styles.severityText}>
                {selectedHistoryItem.severity
                  ? selectedHistoryItem.severity.toUpperCase()
                  : "UNKNOWN"}
              </Text>
            </View>

            <Text style={styles.conditionTitle}>Possible Condition:</Text>
            <Text style={styles.conditionText}>
              {selectedHistoryItem.diagnosis}
            </Text>

            <Text style={styles.recommendationsTitle}>
              Recommended Actions:
            </Text>
            {recommendations.map((rec, index) => (
              <View key={index} style={styles.recommendationItem}>
                <CheckCircle size={20} color="#3b82f6" />
                <Text style={styles.recommendationText}>{rec}</Text>
              </View>
            ))}

            <TouchableOpacity
              style={styles.deleteDetailButton}
              onPress={() => deleteHistory(selectedHistoryItem.id)}
            >
              <Trash2 size={20} color="#ef4444" />
              <Text style={styles.deleteDetailButtonText}>Delete Entry</Text>
            </TouchableOpacity>

            <View style={styles.warningBox}>
              <AlertCircle size={20} color="#f59e0b" />
              <Text style={styles.warningText}>
                This is not a medical diagnosis. Please consult a healthcare
                professional.
              </Text>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // History List View
  if (showHistory) {
    return (
      <SafeAreaView style={styles.container}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.historyHeader}>
            <Text style={styles.historyTitle}>Symptom History</Text>
            <View style={styles.historyActions}>
              <TouchableOpacity
                style={styles.historyButton}
                onPress={() => setShowHistory(false)}
              >
                <Text style={styles.historyButtonText}>Back</Text>
              </TouchableOpacity>
              {history.length > 0 && (
                <TouchableOpacity
                  style={[styles.historyButton, styles.clearButton]}
                  onPress={clearHistory}
                >
                  <Text style={styles.historyButtonText}>Clear All</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {history.length === 0 ? (
            <View style={styles.emptyHistory}>
              <Clock size={48} color="#9ca3af" />
              <Text style={styles.emptyHistoryText}>No history yet</Text>
            </View>
          ) : (
            history.map((item) => (
              <TouchableOpacity
                key={item.id}
                style={styles.historyItem}
                onPress={() => viewHistoryDetails(item)}
                activeOpacity={0.7}
              >
                <View style={styles.historyItemContent}>
                  <View style={styles.historyItemHeader}>
                    <Text style={styles.historyDate}>
                      {new Date(item.timestamp).toLocaleDateString()}{" "}
                      {new Date(item.timestamp).toLocaleTimeString()}
                    </Text>
                    <View
                      style={[
                        styles.historySeverity,
                        { backgroundColor: getSeverityColor(item.severity) },
                      ]}
                    >
                      <Text style={styles.historySeverityText}>
                        {item.severity}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.historySymptoms} numberOfLines={2}>
                    {item.symptoms}
                  </Text>
                  <Text style={styles.historyDiagnosis} numberOfLines={1}>
                    {item.diagnosis}
                  </Text>
                </View>
                <ChevronRight size={20} color="#9ca3af" />
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <Activity size={32} color="#3b82f6" />
          <Text style={styles.title}>Symptom Checker</Text>
          <Text style={styles.subtitle}>Powered by Gemini AI</Text>

          <TouchableOpacity
            style={styles.historyLink}
            onPress={loadHistoryData}
          >
            <Clock size={20} color="#3b82f6" />
            <Text style={styles.historyLinkText}>View History</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Enter Your Symptoms:</Text>
          <TextInput
            style={styles.input}
            multiline
            numberOfLines={4}
            placeholder="e.g., fever, cough, headache, sore throat..."
            value={symptoms}
            onChangeText={setSymptoms}
            placeholderTextColor="#9ca3af"
            editable={!loading}
          />
          <Text style={styles.hint}>
            Tip: Include multiple symptoms for better results
          </Text>
        </View>

        <TouchableOpacity
          style={[
            styles.button,
            (!symptoms.trim() || loading) && styles.buttonDisabled,
          ]}
          onPress={analyzeSymptoms}
          disabled={!symptoms.trim() || loading}
        >
          {loading ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text style={styles.buttonText}>Analyze Symptoms</Text>
          )}
        </TouchableOpacity>

        {result && (
          <View style={styles.resultContainer}>
            <View
              style={[
                styles.severityBadge,
                { backgroundColor: getSeverityColor(result.severity) },
              ]}
            >
              <Text style={styles.severityText}>
                {result.severity ? result.severity.toUpperCase() : "UNKNOWN"}
              </Text>
            </View>

            <Text style={styles.conditionTitle}>Possible Condition:</Text>
            <Text style={styles.conditionText}>{result.condition}</Text>

            <Text style={styles.recommendationsTitle}>
              Recommended Actions:
            </Text>
            {result.recommendations.map((rec, index) => (
              <View key={index} style={styles.recommendationItem}>
                <CheckCircle size={20} color="#3b82f6" />
                <Text style={styles.recommendationText}>{rec}</Text>
              </View>
            ))}

            <TouchableOpacity style={styles.resetButton} onPress={reset}>
              <Text style={styles.resetButtonText}>Check New Symptoms</Text>
            </TouchableOpacity>

            <View style={styles.warningBox}>
              <AlertCircle size={20} color="#f59e0b" />
              <Text style={styles.warningText}>
                This is not a medical diagnosis. Please consult a healthcare
                professional.
              </Text>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f9fafb",
    marginTop: 30,
  },
  scrollContent: {
    padding: 20,
  },
  disclaimerContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 30,
  },
  disclaimerIcon: {
    marginBottom: 20,
  },
  disclaimerTitle: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#1f2937",
    marginBottom: 20,
    textAlign: "center",
  },
  disclaimerText: {
    fontSize: 16,
    color: "#4b5563",
    marginBottom: 12,
    textAlign: "center",
    lineHeight: 24,
  },
  acceptButton: {
    backgroundColor: "#3b82f6",
    paddingVertical: 16,
    paddingHorizontal: 48,
    borderRadius: 12,
    marginTop: 30,
  },
  acceptButtonText: {
    color: "white",
    fontSize: 18,
    fontWeight: "600",
  },
  header: {
    alignItems: "center",
    marginBottom: 30,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#1f2937",
    marginTop: 12,
  },
  subtitle: {
    fontSize: 16,
    color: "#6b7280",
    marginTop: 4,
  },
  historyLink: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 12,
    padding: 8,
  },
  historyLinkText: {
    color: "#3b82f6",
    fontSize: 16,
    marginLeft: 6,
    fontWeight: "500",
  },
  inputContainer: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 8,
  },
  input: {
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: "#1f2937",
    minHeight: 120,
    textAlignVertical: "top",
  },
  hint: {
    fontSize: 14,
    color: "#6b7280",
    marginTop: 8,
    fontStyle: "italic",
  },
  button: {
    backgroundColor: "#3b82f6",
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  buttonDisabled: {
    backgroundColor: "#9ca3af",
  },
  buttonText: {
    color: "white",
    fontSize: 18,
    fontWeight: "600",
  },
  resultContainer: {
    marginTop: 30,
    backgroundColor: "white",
    borderRadius: 16,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  severityBadge: {
    alignSelf: "flex-start",
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: 20,
    marginBottom: 16,
  },
  severityText: {
    color: "white",
    fontSize: 12,
    fontWeight: "bold",
  },
  conditionTitle: {
    fontSize: 14,
    color: "#6b7280",
    marginBottom: 4,
  },
  conditionText: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#1f2937",
    marginBottom: 24,
  },
  recommendationsTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#1f2937",
    marginBottom: 12,
  },
  recommendationItem: {
    flexDirection: "row",
    marginBottom: 12,
    alignItems: "flex-start",
  },
  recommendationText: {
    flex: 1,
    fontSize: 16,
    color: "#374151",
    marginLeft: 10,
    lineHeight: 22,
  },
  resetButton: {
    backgroundColor: "#f3f4f6",
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 20,
    marginBottom: 16,
  },
  resetButtonText: {
    color: "#3b82f6",
    fontSize: 16,
    fontWeight: "600",
  },
  warningBox: {
    flexDirection: "row",
    backgroundColor: "#fef3c7",
    padding: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  warningText: {
    flex: 1,
    fontSize: 14,
    color: "#92400e",
    marginLeft: 10,
    lineHeight: 20,
  },
  historyHeader: {
    marginBottom: 24,
  },
  historyTitle: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#1f2937",
    marginBottom: 16,
  },
  historyActions: {
    flexDirection: "row",
    gap: 12,
  },
  historyButton: {
    backgroundColor: "#3b82f6",
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  clearButton: {
    backgroundColor: "#ef4444",
  },
  historyButtonText: {
    color: "white",
    fontSize: 14,
    fontWeight: "600",
  },
  emptyHistory: {
    alignItems: "center",
    paddingVertical: 60,
  },
  emptyHistoryText: {
    fontSize: 18,
    color: "#9ca3af",
    marginTop: 16,
  },
  historyItem: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  historyItemContent: {
    flex: 1,
  },
  historyItemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  historyDate: {
    fontSize: 12,
    color: "#6b7280",
    flex: 1,
  },
  historySymptoms: {
    fontSize: 14,
    color: "#4b5563",
    marginBottom: 6,
  },
  historyDiagnosis: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1f2937",
    marginBottom: 4,
  },
  historySeverity: {
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginLeft: 8,
  },
  historySeverityText: {
    color: "white",
    fontSize: 10,
    fontWeight: "bold",
    textTransform: "uppercase",
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
    padding: 8,
  },
  backButtonText: {
    color: "#3b82f6",
    fontSize: 16,
    marginLeft: 8,
    fontWeight: "500",
  },
  detailHeader: {
    marginBottom: 20,
  },
  detailDate: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#1f2937",
    marginBottom: 4,
  },
  detailTime: {
    fontSize: 16,
    color: "#6b7280",
  },
  detailCard: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  detailLabel: {
    fontSize: 14,
    color: "#6b7280",
    marginBottom: 8,
    fontWeight: "600",
  },
  detailSymptoms: {
    fontSize: 16,
    color: "#1f2937",
    lineHeight: 24,
  },
  deleteDetailButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fef2f2",
    paddingVertical: 14,
    borderRadius: 10,
    marginTop: 20,
    marginBottom: 16,
  },
  deleteDetailButtonText: {
    color: "#ef4444",
    fontSize: 16,
    fontWeight: "600",
    marginLeft: 8,
  },
});
