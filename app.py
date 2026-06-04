import pandas as pd
from flask import Flask, jsonify, send_from_directory
from flask_cors import CORS
import os
import time
import random
from collections import deque
from anomaly_detector import AnomalyDetector
import logging

app = Flask(__name__, static_folder='static')
CORS(app)

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Load dataset
DATASET_PATH = "combined_network_dataset.csv"
try:
    dataset = pd.read_csv(DATASET_PATH)
    dataset.fillna(0, inplace=True)
except Exception as e:
    logger.error(f"Error loading dataset: {e}")
    dataset = None

# Initialize anomaly detector
anomaly_detector = AnomalyDetector(dataset_path=DATASET_PATH)

METRICS_HISTORY = deque(maxlen=100)
ALERTS_HISTORY = deque(maxlen=50)


def load_dataset_metrics():
    """Load metrics from dataset and simulate real-time processing"""
    global METRICS_HISTORY, ALERTS_HISTORY

    if dataset is None:
        return

    for _, row in dataset.iterrows():
        bandwidth = row.get('bandwidth', random.uniform(1, 100))  # Ensure bandwidth is non-zero
        packet_loss = row.get('packet_loss', random.uniform(0, 5))  # Simulated packet loss
        latency = row.get('latency', random.uniform(10, 100))  # Simulated latency
        packets_per_sec = row.get('packets_per_sec', random.randint(50, 500))

        metrics = {
            'timestamp': time.strftime('%H:%M:%S'),
            'bandwidth': round(bandwidth, 2),
            'packet_loss': round(packet_loss, 2),
            'latency': round(latency, 2),
            'packets_per_sec': packets_per_sec
        }

        # Detect anomalies
        anomaly_score = anomaly_detector.detect(metrics)
        metrics['anomaly_score'] = round(anomaly_score, 2)

        METRICS_HISTORY.append(metrics)

        # Generate alerts based on threshold
        if anomaly_score > 7:
            ALERTS_HISTORY.append({
                'timestamp': metrics['timestamp'],
                'message': '⚠️ High anomaly detected!',
                'severity': 'high'
            })
            logger.warning(f"High anomaly detected: {metrics}")

        elif packet_loss > 3:
            ALERTS_HISTORY.append({
                'timestamp': metrics['timestamp'],
                'message': '⚠️ Elevated packet loss detected!',
                'severity': 'medium'
            })
            logger.info(f"Packet loss alert: {metrics}")

        elif bandwidth < 5:
            ALERTS_HISTORY.append({
                'timestamp': metrics['timestamp'],
                'message': '⚠️ Low bandwidth detected!',
                'severity': 'low'
            })
            logger.info(f"Low bandwidth alert: {metrics}")

        time.sleep(2)  # Simulate real-time delay


# Serve the frontend (index.html)
@app.route('/')
def serve_frontend():
    return send_from_directory('static', 'index.html')


@app.route('/api/metrics/current')
def get_current_metrics():
    """Get the most recent metrics"""
    if METRICS_HISTORY:
        return jsonify(METRICS_HISTORY[-1])
    return jsonify({})


@app.route('/api/traffic-data')
def get_traffic_data():
    """Return traffic data from metrics history"""
    if len(METRICS_HISTORY) > 0:
        timestamps = [metric['timestamp'] for metric in METRICS_HISTORY]
        values = [metric['bandwidth'] for metric in METRICS_HISTORY]
        return jsonify({
            "timestamps": timestamps[-10:],
            "values": values[-10:]
        })
    return jsonify({
        "timestamps": [],
        "values": []
    })

@app.route('/api/alerts')
def get_alerts():
    """Return alerts from history"""
    return jsonify(list(ALERTS_HISTORY))

@app.route('/api/alerts/clear', methods=['POST'])
def clear_alerts():
    """Clear all alerts"""
    ALERTS_HISTORY.clear()
    return jsonify({'status': 'success'})

@app.route('/api/reset-all', methods=['POST'])
def reset_all():
    """Reset all metrics, alerts, and detector state"""
    global METRICS_HISTORY, ALERTS_HISTORY, anomaly_detector

    # Clear all histories
    METRICS_HISTORY.clear()
    ALERTS_HISTORY.clear()

    # Reset anomaly detector
    anomaly_detector = AnomalyDetector(dataset_path=DATASET_PATH)

    return jsonify({
        'status': 'success',
        'message': 'All metrics, alerts, and history have been reset'
    })

@app.route('/api/protocol-anomalies')
def get_protocol_anomalies():
    """Return protocol anomalies"""
    protocols = [
        {"name": "HTTP", "anomalies": random.randint(0, 7)},
        {"name": "DNS", "anomalies": random.randint(0, 5)},
        {"name": "TCP", "anomalies": random.randint(0, 8)},
        {"name": "UDP", "anomalies": random.randint(0, 3)},
        {"name": "ICMP", "anomalies": random.randint(0, 2)}
    ]
    return jsonify({"protocols": protocols})

if __name__ == '__main__':
    from threading import Thread

    Thread(target=load_dataset_metrics, daemon=True).start()
    app.run(debug=True, port=5000)