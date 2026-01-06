# Smart Traffic Control System - Backend
# Flask + Machine Learning Implementation

from flask import Flask, render_template, jsonify, request
from flask_cors import CORS
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import StandardScaler
import joblib
from datetime import datetime
import json
import os

app = Flask(__name__)
CORS(app)

# ========================================
# ML MODEL CONFIGURATION
# ========================================

class TrafficMLController:
    """
    Machine Learning Traffic Controller
    Uses Random Forest Classifier for signal timing decisions
    """
    
    def __init__(self):
        self.model = None
        self.scaler = StandardScaler()
        self.training_data = []
        self.trained = False
        
        # Load pre-trained model if exists
        if os.path.exists('traffic_model.pkl'):
            self.load_model()
        else:
            self.train_initial_model()
    
    def train_initial_model(self):
        """
        Train initial Random Forest model with synthetic traffic data
        Features: [queue_length, avg_wait_time, recent_demand, time_since_service]
        Target: priority_score (0-10)
        """
        print("Training initial ML model...")
        
        # Generate synthetic training data
        np.random.seed(42)
        n_samples = 1000
        
        # Features: queue_length, avg_wait_time, recent_demand, time_since_service
        X = np.random.rand(n_samples, 4)
        X[:, 0] *= 20  # queue_length: 0-20
        X[:, 1] *= 60  # avg_wait_time: 0-60 seconds
        X[:, 2] *= 5   # recent_demand: 0-5 vehicles/tick
        X[:, 3] *= 30  # time_since_service: 0-30 ticks
        
        # Generate target (priority score) based on weighted features
        y = (
            0.5 * X[:, 0] +      # Queue length (high weight)
            0.2 * X[:, 1] +      # Wait time
            0.15 * X[:, 2] +     # Recent demand
            0.15 * X[:, 3]       # Fairness (time since service)
        )
        
        # Normalize to 0-10 scale
        y = (y - y.min()) / (y.max() - y.min()) * 10
        
        # Scale features
        X_scaled = self.scaler.fit_transform(X)
        
        # Train Random Forest
        self.model = RandomForestClassifier(
            n_estimators=100,
            max_depth=10,
            random_state=42
        )
        
        # Convert to classification problem (0-10 bins)
        y_binned = np.digitize(y, bins=np.arange(0, 11, 1)) - 1
        
        self.model.fit(X_scaled, y_binned)
        self.trained = True
        
        # Save model
        self.save_model()
        print("✓ Initial model trained successfully")
    
    def predict_priority(self, queue_length, avg_wait_time, recent_demand, time_since_service):
        """
        Predict priority score for a direction
        """
        if not self.trained:
            return 5.0  # Default priority
        
        # Prepare features
        features = np.array([[queue_length, avg_wait_time, recent_demand, time_since_service]])
        features_scaled = self.scaler.transform(features)
        
        # Predict
        prediction = self.model.predict(features_scaled)[0]
        
        # Get probability distribution for confidence
        probabilities = self.model.predict_proba(features_scaled)[0]
        confidence = np.max(probabilities)
        
        return float(prediction), float(confidence)
    
    def calculate_adaptive_green_time(self, queue_length, predicted_priority):
        """
        Calculate adaptive green time based on queue and priority
        """
        base_time = 3
        max_time = 10
        
        # Adaptive extension based on queue
        if queue_length > 5:
            extension = min(queue_length // 2, max_time - base_time)
            green_time = base_time + extension
        else:
            green_time = base_time
        
        # Additional extension based on priority
        if predicted_priority > 7:
            green_time += 1
        
        return min(green_time, max_time)
    
    def save_model(self):
        """Save trained model to disk"""
        joblib.dump({
            'model': self.model,
            'scaler': self.scaler
        }, 'traffic_model.pkl')
    
    def load_model(self):
        """Load pre-trained model from disk"""
        try:
            data = joblib.load('traffic_model.pkl')
            self.model = data['model']
            self.scaler = data['scaler']
            self.trained = True
            print("✓ Pre-trained model loaded")
        except Exception as e:
            print(f"Error loading model: {e}")
            self.train_initial_model()

# Initialize ML controller
ml_controller = TrafficMLController()

# ========================================
# TRAFFIC DATA STORAGE
# ========================================

traffic_state = {
    'north': {'queue': 0, 'passed': 0, 'wait_time': 0, 'demand_history': []},
    'south': {'queue': 0, 'passed': 0, 'wait_time': 0, 'demand_history': []},
    'east': {'queue': 0, 'passed': 0, 'wait_time': 0, 'demand_history': []},
    'west': {'queue': 0, 'passed': 0, 'wait_time': 0, 'demand_history': []}
}

# ========================================
# API ROUTES
# ========================================

@app.route('/')
def index():
    """Serve main page"""
    return render_template('index.html')

@app.route('/favicon.ico')
def favicon():
    """Return empty response for favicon to prevent 404 errors"""
    return '', 204

@app.route('/api/predict-priority', methods=['POST'])
def predict_priority():
    """
    API endpoint for ML priority prediction
    
    Expected JSON:
    {
        "direction": "north",
        "queue_length": 10,
        "avg_wait_time": 25,
        "recent_demand": 2.5,
        "time_since_service": 15
    }
    """
    try:
        data = request.json
        
        direction = data.get('direction')
        queue_length = data.get('queue_length', 0)
        avg_wait_time = data.get('avg_wait_time', 0)
        recent_demand = data.get('recent_demand', 0)
        time_since_service = data.get('time_since_service', 0)
        
        # Get ML prediction
        priority, confidence = ml_controller.predict_priority(
            queue_length, avg_wait_time, recent_demand, time_since_service
        )
        
        # Calculate adaptive green time
        green_time = ml_controller.calculate_adaptive_green_time(queue_length, priority)
        
        response = {
            'direction': direction,
            'priority_score': priority,
            'confidence': confidence,
            'recommended_green_time': green_time,
            'timestamp': datetime.now().isoformat()
        }
        
        return jsonify(response)
    
    except Exception as e:
        return jsonify({'error': str(e)}), 400

@app.route('/api/predict-all', methods=['POST'])
def predict_all_directions():
    """
    Predict priorities for all directions and select optimal
    
    Expected JSON:
    {
        "directions": {
            "north": {"queue": 5, "wait": 20, "demand": 2, "service": 10},
            "south": {"queue": 8, "wait": 30, "demand": 3, "service": 5},
            "east": {"queue": 3, "wait": 10, "demand": 1.5, "service": 20},
            "west": {"queue": 6, "wait": 25, "demand": 2.5, "service": 12}
        }
    }
    """
    try:
        data = request.json
        directions_data = data.get('directions', {})
        
        results = {}
        max_priority = -1
        selected_direction = None
        
        for direction, metrics in directions_data.items():
            priority, confidence = ml_controller.predict_priority(
                metrics.get('queue', 0),
                metrics.get('wait', 0),
                metrics.get('demand', 0),
                metrics.get('service', 0)
            )
            
            green_time = ml_controller.calculate_adaptive_green_time(
                metrics.get('queue', 0), priority
            )
            
            results[direction] = {
                'priority': priority,
                'confidence': confidence,
                'green_time': green_time
            }
            
            if priority > max_priority:
                max_priority = priority
                selected_direction = direction
        
        return jsonify({
            'results': results,
            'selected_direction': selected_direction,
            'selected_priority': max_priority,
            'selected_green_time': results[selected_direction]['green_time'] if selected_direction else 0,
            'timestamp': datetime.now().isoformat()
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 400

@app.route('/api/update-traffic', methods=['POST'])
def update_traffic():
    """Update traffic state"""
    try:
        data = request.json
        direction = data.get('direction')
        
        if direction in traffic_state:
            traffic_state[direction].update({
                'queue': data.get('queue', 0),
                'passed': data.get('passed', 0),
                'wait_time': data.get('wait_time', 0)
            })
            
            # Update demand history
            if 'sensor_reading' in data:
                traffic_state[direction]['demand_history'].append(data['sensor_reading'])
                if len(traffic_state[direction]['demand_history']) > 10:
                    traffic_state[direction]['demand_history'].pop(0)
        
        return jsonify({'status': 'updated', 'traffic_state': traffic_state})
    
    except Exception as e:
        return jsonify({'error': str(e)}), 400

@app.route('/api/traffic-state', methods=['GET'])
def get_traffic_state():
    """Get current traffic state"""
    return jsonify(traffic_state)

@app.route('/api/model-info', methods=['GET'])
def model_info():
    """Get ML model information"""
    return jsonify({
        'model_type': 'RandomForestClassifier',
        'n_estimators': 100,
        'features': ['queue_length', 'avg_wait_time', 'recent_demand', 'time_since_service'],
        'trained': ml_controller.trained,
        'framework': 'scikit-learn'
    })

@app.route('/api/retrain', methods=['POST'])
def retrain_model():
    """Retrain model with new data"""
    try:
        ml_controller.train_initial_model()
        return jsonify({
            'status': 'success',
            'message': 'Model retrained successfully',
            'timestamp': datetime.now().isoformat()
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 400

# ========================================
# MAIN
# ========================================

if __name__ == '__main__':
    print("\n" + "="*50)
    print("🚦 SMART TRAFFIC CONTROL SYSTEM - ML Backend")
    print("="*50)
    print(f"✓ Flask server initialized")
    print(f"✓ ML model loaded: RandomForestClassifier")
    print(f"✓ API endpoints ready")
    print(f"\n🌐 Server running on http://localhost:5000")
    print("="*50 + "\n")
    
    app.run(debug=True, host='0.0.0.0', port=5000)
