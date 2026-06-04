import numpy as np
import pandas as pd
from sklearn.preprocessing import StandardScaler
from collections import deque

class AnomalyDetector:
    def __init__(self, window_size=30, dataset_path="combined_network_dataset.csv"):
        self.window_size = window_size
        self.metrics_history = deque(maxlen=window_size)
        self.scaler = StandardScaler()

        # Load dataset
        try:
            self.dataset = pd.read_csv(dataset_path)
            self.dataset.fillna(0, inplace=True)  # Handle missing values
        except Exception as e:
            print(f"Error loading dataset: {e}")
            self.dataset = None

    def detect(self, metrics):
        """Detect anomalies using statistical analysis"""
        feature_vector = np.array([
            metrics['bandwidth'],
            metrics['packet_loss'],
            metrics['latency'],
            metrics['packets_per_sec']
        ])

        self.metrics_history.append(feature_vector)

        if len(self.metrics_history) < 2:
            return 0.0

        history_array = np.array(self.metrics_history)

        if len(self.metrics_history) >= self.window_size:
            scaled_features = self.scaler.fit_transform(history_array)
            current_scaled = scaled_features[-1]

            # Calculate Mahalanobis distance as anomaly score
            covariance = np.cov(scaled_features.T)
            try:
                inv_covariance = np.linalg.inv(covariance)
                mahalanobis_dist = np.sqrt(current_scaled.dot(inv_covariance).dot(current_scaled))

                anomaly_score = min(10, mahalanobis_dist)
            except:
                anomaly_score = np.mean(np.abs(current_scaled)) * 2

        else:
            z_scores = np.abs((feature_vector - np.mean(history_array, axis=0)) /
                              (np.std(history_array, axis=0) + 1e-10))
            anomaly_score = min(10, np.mean(z_scores) * 3)

        return anomaly_score
